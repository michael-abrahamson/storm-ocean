"""Stand-in geometry and materials for the storyboard renders. Throwaway, not final assets."""
import bpy, bmesh, math, numpy as np
from mathutils import Matrix, Vector
from lib import *
COL={}
def coll(name):
    if name not in COL:
        c=bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c); COL[name]=c
    return COL[name]
def clear(name):
    c=coll(name)
    for o in list(c.objects):
        d=o.data; bpy.data.objects.remove(o)
        if d is not None and d.users==0:
            (bpy.data.meshes if isinstance(d,bpy.types.Mesh) else bpy.data.lights).remove(d)
def mesh(name,v,quads,mats,c,smoothit=False,attrs={},vec={},parent=None):
    v=np.asarray(v,dtype=np.float32).reshape(-1,3); q=np.asarray(quads,dtype=np.int32); k=q.shape[1]; n=len(q); m=bpy.data.meshes.new(name)
    m.vertices.add(len(v)); m.vertices.foreach_set('co',v.ravel()); m.loops.add(n*k); m.loops.foreach_set('vertex_index',q.ravel()); m.polygons.add(n)
    m.polygons.foreach_set('loop_start',np.arange(0,n*k,k,dtype=np.int32))
    m.polygons.foreach_set('use_smooth',np.full(n,smoothit))
    for a,x in attrs.items(): at=m.attributes.new(a,'FLOAT','POINT'); at.data.foreach_set('value',np.asarray(x,np.float32).ravel())
    for a,x in vec.items(): at=m.attributes.new(a,'FLOAT_VECTOR','POINT'); at.data.foreach_set('vector',np.asarray(x,np.float32).ravel())
    m.update(calc_edges=True); m.validate() if n<50000 else None
    for mt in (mats if isinstance(mats,list) else [mats]): m.materials.append(mt)
    o=bpy.data.objects.new(name,m); coll(c).objects.link(o)
    if parent: o.parent=parent
    return o
def gridq(nu,nv,off=0,wrap=False):
    i,j=np.meshgrid(np.arange(nu if wrap else nu-1),np.arange(nv-1),indexing='ij'); i=i.ravel(); j=j.ravel(); i1=(i+1)%nu
    return np.stack([i*nv+j,i1*nv+j,i1*nv+j+1,i*nv+j+1],1)+off

# ---------- materials ----------
class NT:
    def __init__(s,name):
        m=bpy.data.materials.new(name)
        try: m.use_nodes=True
        except Exception: pass
        s.m=m; s.t=m.node_tree; s.t.nodes.clear(); s.out=s.n('OutputMaterial')
    def n(s,kind,inp={},**kw):
        x=s.t.nodes.new('ShaderNode'+kind)
        for k,v in kw.items(): setattr(x,k,v)
        for k,v in inp.items(): s.set(x.inputs[k],v)
        return x
    def set(s,sock,v):
        if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,sock)
        elif isinstance(v,bpy.types.Node): s.t.links.new(v.outputs[0],sock)
        else: sock.default_value=v
    def math(s,op,a,b=0.,c=0.): return s.n('Math',{0:a,1:b,2:c},operation=op).outputs[0]
    def attr(s,name,o=2): return s.n('Attribute',attribute_name=name).outputs[o]
    def surf(s,x): s.t.links.new(x.outputs[0],s.out.inputs[0]); return s.m
    def bsdf(s,**k):
        x=s.n('BsdfPrincipled')
        for a,v in k.items(): s.set(x.inputs[a.replace('_',' ')],v)
        return x
MATS={}; EM={}
def _wg(t): v=t.n('Value'); v.outputs[0].default_value=.05; EM['wingl']=(v.outputs[0],.05); return v.outputs[0]
GAIN={'wingl':_wg}
def image(name,arr):
    n,m=arr.shape[:2]; im=bpy.data.images.new(name,m,n,float_buffer=True,is_data=True); a=np.ones((n,m,4),np.float32)
    a[...,:3]=arr[...,None] if arr.ndim==2 else arr; im.pixels.foreach_set(a.ravel()); im.update(); im.pack() if False else None; return im
def worley(n,cells,seed,sx=1.):
    r=np.random.default_rng(seed); cy=cells; cx=max(2,int(cells*sx)); P=r.random((cy,cx,2)); y,x=np.mgrid[0:n,0:n]/n
    w1=N('fbm')[:n,:n] if n<=1024 else 0; w2=N('fbm2')[:n,:n]
    X=(x+.022*w1)*cx; Y=(y+.022*w2)*cy; ix=np.floor(X).astype(int); iy=np.floor(Y).astype(int); f1=np.full((n,n),9.); f2=f1.copy()
    for a in(-1,0,1):
        for b in(-1,0,1):
            q=P[(iy+b)%cy,(ix+a)%cx]; d=np.hypot(ix+a+q[...,0]-X,iy+b+q[...,1]-Y); f2=np.where(d<f1,f1,np.minimum(f2,d)); f1=np.minimum(f1,d)
    return f2-f1
def make_mats():
    M=MATS
    # lacy foam pattern: torn cell walls pulled out along the wind (u = along wind)
    big=np.exp(-worley(1024,22,1,.42)*4.2); sm=np.exp(-worley(1024,64,2,.55)*3.4); st=spec_noise(1024,1.2,9)
    k=np.fft.fftfreq(1024)*1024; kx,ky=np.meshgrid(k,k); st=np.real(np.fft.ifft2(np.fft.fft2(st)*np.exp(-(kx/9.)**2))); st=st/st.std()
    P=.42*big+.30*sm+.17*st+.10*N('rough'); P=(np.argsort(np.argsort(P.ravel())).reshape(P.shape)/P.size).astype(np.float32); foamimg=image('foam',P)
    rip=Tile(19,512,[(60,.16,1.55,2)],77,.05,3,1.); z=rip.at(0)[0]; ripimg=image('rip',z*2+.5)
    # ---- water
    t=NT('water'); uv=t.attr('uvw',1); foam=t.attr('foam'); far=t.attr('far'); cr=t.attr('crest'); gu=t.attr('gust')
    def tex(im,sc,rot=0,off=(0,0,0)):
        mp=t.n('Mapping',{'Vector':uv,'Scale':(sc[0],sc[1],1),'Rotation':(0,0,rot),'Location':off}); return t.n('TexImage',{'Vector':mp},image=im).outputs[0]
    r1=tex(ripimg,(1/19,1/19)); r2=tex(ripimg,(1/53,1/61),.5)
    hgt=t.math('ADD',t.math('MULTIPLY',r1,1.25),t.math('MULTIPLY',r2,2.)); bump=t.n('Bump',{'Height':hgt,'Strength':1.,'Distance':1.})
    p1=tex(foamimg,(1/223,1/137)); p2=tex(foamimg,(1/61,1/37),.12); p3=tex(foamimg,(1/11.3,1/7.1),-.2)
    P=t.math('ADD',t.math('ADD',t.math('MULTIPLY',p1,.50),t.math('MULTIPLY',p2,.32)),t.math('MULTIPLY',p3,.18))
    e=t.math('SUBTRACT',t.math('ADD',P,foam),1.); al=t.n('MapRange',{'Value':e,'From Min':-.10,'From Max':.22,'To Max':.93},interpolation_type='SMOOTHSTEP').outputs[0]
    fb=t.n('Bump',{'Height':t.math('MULTIPLY',P,1.),'Strength':.6,'Distance':.5,'Normal':bump})
    fcol=t.n('MixRGB',{0:t.n('MapRange',{'Value':t.math('ADD',t.math('MULTIPLY',p2,.5),t.math('MULTIPLY',p3,.5)),'From Min':.2,'From Max':.8}).outputs[0],1:(.13,.14,.14,1),2:(.60,.62,.625,1)})
    foamsh=t.n('BsdfDiffuse',{'Color':fcol.outputs[0],'Normal':fb})
    rough=t.math('ADD',t.math('ADD',.25,t.math('MULTIPLY',far,.12)),t.math('MULTIPLY',gu,.34))
    body=t.n('BsdfDiffuse',{'Color':(.0050,.0092,.0080,1),'Normal':bump})
    glow=t.n('BsdfTranslucent',{'Color':(.012,.030,.026,1),'Normal':bump}); body2=t.n('MixShader',{0:cr,1:body.outputs[0],2:glow.outputs[0]})
    gl=t.n('BsdfAnisotropic',{'Color':(1,1,1,1),'Roughness':rough,'Normal':bump}); fr=t.n('Fresnel',{'IOR':1.333,'Normal':bump})
    w=t.n('MixShader',{0:t.math('MULTIPLY',fr.outputs[0],t.math('SUBTRACT',1.,t.math('MULTIPLY',gu,.80))),1:body2.outputs[0],2:gl.outputs[0]}); M['water']=t.surf(t.n('MixShader',{0:al,1:w.outputs[0],2:foamsh.outputs[0]}))
    # ---- rock
    t=NT('rock'); tone=t.attr('tone'); wet=t.attr('wet'); gr=t.attr('grass'); co=t.n('NewGeometry').outputs[0]
    n1=t.n('TexNoise',{'Vector':co,'Scale':.55,'Detail':9.,'Roughness':.68}).outputs[0]; mp=t.n('Mapping',{'Vector':co,'Scale':(.35,.35,2.2)}); n2=t.n('TexNoise',{'Vector':mp,'Scale':.6,'Detail':7.,'Roughness':.7}).outputs[0]
    v=t.n('TexVoronoi',{'Vector':mp,'Scale':.5},feature='DISTANCE_TO_EDGE').outputs[0]; crack=t.math('MINIMUM',t.math('MULTIPLY',v,9.),1.)
    h=t.math('ADD',t.math('ADD',n1,t.math('MULTIPLY',n2,.9)),t.math('MULTIPLY',crack,.35)); b=t.n('Bump',{'Height':h,'Strength':1.,'Distance':1.1})
    k=t.math('MULTIPLY',t.math('MULTIPLY',tone,t.math('ADD',.45,n2)),t.math('ADD',.55,t.math('MULTIPLY',crack,.45)))
    c=t.n('MixRGB',{0:gr,1:t.n('CombineColor',{0:t.math('MULTIPLY',k,.155),1:t.math('MULTIPLY',k,.145),2:t.math('MULTIPLY',k,.134)}).outputs[0],2:t.n('MixRGB',{0:n1,1:(.004,.005,.003,1),2:(.021,.022,.017,1)}).outputs[0]})
    M['rock']=t.surf(t.bsdf(Base_Color=c.outputs[0],Roughness=t.math('SUBTRACT',.78,t.math('MULTIPLY',wet,.48)),Normal=b.outputs[0],Specular_IOR_Level=t.math('MULTIPLY',.5,t.math('SUBTRACT',1.,gr))))
    # ---- painted, worn steel
    def paint(name,col,rough=.38,rust=.5,metal=0,sc=1.):
        t=NT(name); co=t.n('TexCoord').outputs[3]; mp=t.n('Mapping',{'Vector':co,'Scale':(3.2*sc,3.2*sc,.45*sc)}); s_=t.n('TexNoise',{'Vector':mp,'Scale':1.,'Detail':8.,'Roughness':.7}).outputs[0]
        blot=t.n('TexNoise',{'Vector':co,'Scale':.8*sc,'Detail':6.}).outputs[0]; f=t.n('MapRange',{'Value':t.math('ADD',t.math('MULTIPLY',s_,.6),t.math('MULTIPLY',blot,.5)),'From Min':.72-.14*rust,'From Max':.82-.06*rust}).outputs[0]
        c=t.n('MixRGB',{0:t.math('MULTIPLY',f,min(1,rust*1.5)),1:(*col,1),2:(.10,.038,.016,1)}); dirt=t.n('MixRGB',{0:t.math('MULTIPLY',s_,.55),1:c.outputs[0],2:(.02,.018,.015,1)})
        M[name]=t.surf(t.bsdf(Base_Color=dirt.outputs[0],Roughness=rough,Metallic=metal))
    paint('hull',(.055,.10,.125),.2,.75); paint('boot',(.16,.022,.014),.35,.6); paint('white',(.50,.50,.47),.22,.85); paint('deck',(.075,.066,.052),.13,.5); paint('steel',(.20,.20,.19),.24,.7); paint('gear',(.24,.10,.022),.25,.6); paint('dark',(.018,.018,.02),.4,.1); paint('orange',(.75,.17,.025),.4,.1)
    paint('stone',(.50,.48,.44),.7,.12); paint('in',(.10,.085,.065),.5,.05); paint('inlight',(.17,.15,.12),.55,.03); paint('wood',(.10,.045,.018),.3,0)
    t=NT('net'); co=t.n('TexCoord').outputs[3]; v=t.n('TexVoronoi',{'Vector':co,'Scale':9.},feature='DISTANCE_TO_EDGE').outputs[0]; M['net']=t.surf(t.bsdf(Base_Color=(.018,.055,.042,1),Roughness=.45,Normal=t.n('Bump',{'Height':v,'Distance':.2}).outputs[0]))
    def emit(name,col,s_):
        t=NT(name); e=t.n('Emission',{'Color':(*col,1),'Strength':s_}); EM[name]=(e.inputs[1],s_); M[name]=t.surf(e)
    [emit(f'lamp{i}',(1,.76,.46),16) for i in range(len(FLOODS))]; emit('red',(1,.03,.015),9); emit('green',(.02,1,.35),6); emit('mast',(1,.96,.88),50); emit('lens',(1,.965,.88),150); emit('wingl',(1,.50,.22),.035); emit('cot',(1,.55,.25),1.6)
    emit('gA',(1,.42,.10),.22); emit('gG',(.12,.95,.42),.10); emit('gR',(1,.06,.03),.4); emit('gW',(.9,.8,.6),.12); emit('gB',(.45,.40,.32),.004)
    t=NT('wingl'); co=t.n('TexCoord').outputs[3]; nz=t.n('TexNoise',{'Vector':co,'Scale':1.1,'Detail':3.}).outputs[0]; sep=t.n('SeparateXYZ',{'Vector':co}).outputs[2]
    g=t.math('MULTIPLY',t.n('MapRange',{'Value':sep,'From Min':4.7,'From Max':5.7,'To Min':.25,'To Max':1.}).outputs[0],t.n('MapRange',{'Value':nz,'From Min':.38,'From Max':.66,'To Min':.08,'To Max':1.}).outputs[0])
    M['wingl']=t.surf(t.bsdf(Base_Color=(.01,.01,.011,1),Roughness=.08,Emission_Color=(1,.62,.34,1),Emission_Strength=t.math('MULTIPLY',g,GAIN['wingl'](t))))
    t=NT('drop'); M['drop']=t.surf(t.n('BsdfGlass',{'Color':(1,1,1,1),'Roughness':0.,'IOR':1.33}))
    t=NT('lglass'); M['lglass']=t.surf(t.n('MixShader',{0:.07,1:t.n('BsdfTransparent').outputs[0],2:t.n('BsdfAnisotropic',{'Roughness':.05}).outputs[0]}))

# ---------- shape kit ----------
class Kit:
    """collects boxes, tubes and lofts by material, then writes one mesh per material"""
    def __init__(s): s.d={}
    def add(s,m,v,q): 
        L=s.d.setdefault(m,[[],[],0]); v=np.asarray(v,float).reshape(-1,3); L[0].append(v); L[1].append(np.asarray(q)+L[2]); L[2]+=len(v)
    def box(s,m,c,d,R=None,taper=1.,rake=0.):
        x=np.array([[a,b,e] for e in(-1,1) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))],float); x[4:,:2]*=taper; x=x*np.array(d)/2; x[4:,0]+=rake
        if R is not None: x=x@np.array(R).T
        s.add(m,x+np.array(c),[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])
    def tube(s,m,pts,r,n=8,closed=False,cap=True):
        p=np.asarray(pts,float); k=len(p); r=np.broadcast_to(r,(k,)); t=np.gradient(p,axis=0) if not closed else np.roll(p,-1,0)-np.roll(p,1,0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9
        up=np.where(np.abs(t[:,2:])>.9,np.array([[1.,0,0]]),np.array([[0,0,1.]])); a=np.cross(t,up); a/=np.linalg.norm(a,axis=1,keepdims=True); b=np.cross(t,a); th=np.arange(n)*2*PI/n
        v=p[:,None]+r[:,None,None]*(a[:,None]*np.cos(th)[None,:,None]+b[:,None]*np.sin(th)[None,:,None]); i,j=np.meshgrid(np.arange(k if closed else k-1),np.arange(n),indexing='ij'); i=i.ravel();j=j.ravel(); i1=(i+1)%k; j1=(j+1)%n
        s.add(m,v,np.stack([i*n+j,i*n+j1,i1*n+j1,i1*n+j],1))
        if cap and not closed:
            for e in(0,k-1): s.box(m,p[e],[r[e]*1.3]*3) if r[e]>.15 and 'lamp' not in m else None
    def rev(s,m,c,prof,n=48,axis=None):
        p=np.asarray(prof,float); th=np.arange(n)*2*PI/n; v=np.stack([p[:,0][:,None]*np.cos(th),p[:,0][:,None]*np.sin(th),np.repeat(p[:,1][:,None],n,1)],-1)
        if axis is not None:
            q=Vector((0,0,1)).rotation_difference(Vector(axis)).to_matrix(); v=v@np.array(q).T
        k=len(p); i,j=np.meshgrid(np.arange(k-1),np.arange(n),indexing='ij'); i=i.ravel();j=j.ravel(); j1=(j+1)%n; s.add(m,v+np.array(c),np.stack([i*n+j,i*n+j1,(i+1)*n+j1,(i+1)*n+j],1))
    def make(s,name,c,parent=None,sm=('net',)):
        return [mesh(name+'_'+m,np.concatenate(a),np.concatenate(b),MATS[m],c,m in sm,parent=parent) for m,(a,b,_) in s.d.items()]

# ---------- trawler, x forward, y port, z up, origin midship at the waterline ----------
def sheer(u): return 2.05+.35*np.clip(-u,0,1)**2+2.35*np.clip(u,0,1)**2.1
def halfb(u):
    a=np.clip(u,-1,1); f=np.where(a<.12,1-.10*np.clip((-a-.45)/.55,0,1)**1.6,np.maximum(1-(np.maximum(a-.12,0)/.88)**2.5,0)**.80); return 3.75*f
def hullpt(u,v):
    """v 0 keel .. 1 bulwark top"""
    zk=-2.75+.55*np.clip(-u,0,1)**2+1.2*np.clip((u-.55)/.45,0,1)**2; zt=sheer(u); z=zk+(zt-zk)*v; bow=np.clip((u-.05)/.95,0,1)
    p=.17+1.05*bow**1.5; y=halfb(u)*np.clip(v,1e-4,1)**p*(1-.10*(1-bow)*(1-v)); x=u*10.6+(np.clip((u-.3)/.7,0,1)**2)*(1.5*np.clip((z+2.7)/7,0,1.1)**1.1)-.5*np.clip((-u-.6)/.4,0,1)*(1-v); return np.stack([x,y,z],-1)
def lampat(p): return np.array(p,float)
import scenes as _S
FLOODS=_S.LAMPS
def boat(interior=False,floods=1.,name='boat'):
    clear(name); R=bpy.data.objects.new('boatroot',None); coll(name).objects.link(R); K=Kit()
    nu,nv=90,26; u=np.linspace(-1,1,nu); v=np.linspace(0,1,nv)**.9; U,V=np.meshgrid(u,v,indexing='ij'); P=hullpt(U,V)
    for sgn in(1,-1):
        Q=P*np.array([1,sgn,1]); q=gridq(nu,nv); q=q if sgn<0 else q[:,::-1]; zc=Q.reshape(-1,3)[q].mean(1)[:,2]
        for m,sel in(('boot',zc<.25),('hull',zc>=.25)): K.add(m,Q,q[sel])
        # inner bulwark face, cap rail, rubbing strakes
        vi=np.linspace(.76,1,5); I=hullpt(*np.meshgrid(u,vi,indexing='ij')); I[...,1]=np.maximum(I[...,1]-.10,0); K.add('white',I*np.array([1,sgn,1]),gridq(nu,5))
        for vv,rr,mm in((1.,.085,'steel'),(.80,.10,'dark'),(.62,.07,'dark')):
            s_=hullpt(u,np.full(nu,vv)); s_[:,1]+=.03; K.tube(mm,s_*np.array([1,sgn,1]),rr,6)
        for a in np.linspace(-.85,.55,15): p=hullpt(np.array([a]),np.array([.88]))[0]; K.box('white',(p[0],sgn*(p[1]-.18),p[2]-.05),(.06,.22,.9))
        for a in(-.62,-.35,-.05,.25): # tyres
            p=hullpt(np.array([a]),np.array([.70]))[0]; th=np.linspace(0,2*PI,13)[:-1]; K.tube('dark',np.stack([p[0]+.42*np.cos(th),np.full(12,sgn*(p[1]+.12)),p[2]+.42*np.sin(th)],1),.13,6,closed=True)
    T=hullpt(np.full(nv,-1.),v); K.add('hull',np.concatenate([T,T*np.array([1,-1,1])]),[[i,i+1,nv+i+1,nv+i] for i in range(nv-1)])
    ud=np.linspace(-1,.52,40); dk=hullpt(ud,np.full(40,.78)); dk[:,2]=sheer(ud)-1.05; K.add('deck',np.concatenate([dk,dk*np.array([1,-1,1])]),[[i,40+i,41+i,i+1] for i in range(39)])
    uf=np.linspace(.50,1,30); wb=hullpt(uf,np.full(30,.97)); wb[:,2]=sheer(uf)-.12; K.add('deck',np.concatenate([wb,wb*np.array([1,-1,1])]),[[i,30+i,31+i,i+1] for i in range(29)]); zb=sheer(.5)-.12
    K.box('white',(wb[0,0],0,(zb+1.2)/2),(.08,2*wb[0,1],zb-1.2)); 
    def rail(path,h=1.,m='white',posts=1):
        p=np.asarray(path,float)
        for f in(.5,1.): K.tube(m,p+[0,0,h*f],.026,5)
        for q in p[::posts]: K.tube(m,[q,q+[0,0,h]],.028,5)
    ur=np.linspace(.52,.985,11); rp=hullpt(ur,np.full(11,.985)); rail(rp); rail(rp*np.array([1,-1,1]))
    K.tube('steel',[(8.4,-.7,3.0),(8.4,.7,3.0)],.34,12); K.box('steel',(8.4,0,2.75),(1.,1.8,.5)); K.tube('steel',[(11.2,0,3.9),(11.35,0,5.0)],.05,6)
    # deckhouse and wheelhouse
    K.box('white',(2.3,0,2.35),(7.2,5.5,2.7)); K.box('steel',(2.3,0,3.73),(7.6,5.9,.10))
    for y in(-2.76,2.76):
        for x in(-.2,1.4,3.0,4.6): K.rev('dark',(x,y,2.5),[(0,.03),(.24,.03),(.24,-.03),(0,-.03)],16,(0,1,0)); K.rev('steel',(x,y,2.5),[(.24,.05),(.30,.05),(.30,-.05),(.24,-.05)],16,(0,1,0))
    K.box('dark',(-1.32,1.4,2.05),(.05,.8,1.8))
    rail([(-1.3,2.85,3.78),(0,2.85,3.78),(1.2,2.85,3.78),(2.6,2.85,3.78),(4,2.85,3.78),(5.9,2.85,3.78)]); rail([(-1.3,-2.85,3.78),(0,-2.85,3.78),(1.2,-2.85,3.78),(2.6,-2.85,3.78),(4,-2.85,3.78),(5.9,-2.85,3.78)])
    x0,x1,hw=.4,5.0,2.3
    if not interior:
        K.box('white',((x0+x1)/2,0,4.28),(x1-x0,2*hw,1.02)); K.box('white',((x0+x1)/2+.03,0,5.83),(x1-x0+.30,2*hw+.1,.34)); K.box('wingl',((x0+x1)/2,0,5.2),(x1-x0-.5,2*hw-.5,.9))
        z0,z1=4.79,5.67; rk=.22
        for y in np.linspace(-hw+.06,hw-.06,6): K.box('white',(x1-.03,y,(z0+z1)/2),(.10,.11,z1-z0),rake=rk)
        for y in(-hw+.05,hw-.05):
            for x in np.linspace(x0+.1,x1-.1,5): K.box('white',(x,y,(z0+z1)/2),(.14,.09,z1-z0))
        for y in(-1.9,-.7,.7,1.9): K.box('white',(x0+.05,y,(z0+z1)/2),(.09,.35,z1-z0))
        K.box('dark',(3.9,.75,5.0),(.5,.5,.85)); K.box('dark',(3.75,-.55,5.05),(.35,.42,.95)) # chair, figure
        K.box('dark',(3.75,-.55,5.55),(.22,.2,.26))
    # roof, masts
    if not interior:
        K.box('white',((x0+x1)/2+.12,0,6.05),(x1-x0+.95,2*hw+.7,.12)); rail([(x0,2.3,6.1),(1.8,2.3,6.1),(3.4,2.3,6.1),(4.8,2.3,6.1),(4.8,0,6.1),(4.8,-2.3,6.1),(3.4,-2.3,6.1),(1.8,-2.3,6.1),(x0,-2.3,6.1)],.75)
        for y in(-1,1): K.tube('white',[(1.4,y*.85,6.1),(1.1,y*.12,10.4)],[.10,.07],8)
        for z in(7.2,8.3,9.4): f=(z-6.1)/4.3; K.tube('white',[(1.35-.28*f,-.85+.73*f,z),(1.35-.28*f,.85-.73*f,z)],.05,6)
        K.tube('white',[(1.1,0,10.2),(1.05,0,12.6)],[.08,.04],8); K.tube('white',[(1.08,-1.5,10.7),(1.08,1.5,10.7)],.045,6); K.box('white',(1.75,0,8.45),(1.2,.7,.08)); K.box('steel',(2.05,0,8.68),(.35,.35,.4)); K.box('white',(2.05,0,8.98),(.22,2.3,.17),Matrix.Rotation(.6,3,'Z'))
        for y,h in((-1.5,2.6),(1.5,1.9),(.8,1.4)): K.tube('dark',[(1.08,y,10.7),(1.0,y,10.7+h)],.016,4)
        K.rev('white',(2.2,-1.5,6.1),[(.0,.75),(.25,.7),(.38,.5),(.38,.25),(.1,.2),(.1,0)],16); K.tube('orange',[(.9,1.3,6.45),(2.1,1.3,6.45)],.31,12)
        for y in(-1,1): K.tube('dark',[(1.05,0,12.0),(11.3,y*.05,5.0)] if y>0 else [(1.05,0,10.9),(-9.4,0,7.3)],.018,4); K.tube('dark',[(1.1,0,10.3),(-1.2,y*2.7,3.8)],.018,4)
        K.tube('dark',[(1.05,0,12.),(-9.4,0,7.3)],.014,4)
        K.tube('white',[(-.1,1.6,3.7),(-.1,1.6,7.4),(-.35,1.6,7.8)],.26,12); K.tube('dark',[(-.1,1.6,6.6),(-.1,1.6,7.35)],.29,12)
    # stern gantry, net drum, winches, trawl doors, boom
    for y in(-1,1):
        K.box('gear',(-9.7,y*2.75,3.95),(.5,.38,6.1),taper=.8); K.box('gear',(-8.6,y*2.75,3.4),(.22,.22,5.2),Matrix.Rotation(.42,3,'Y')); K.box('steel',(-10.95,y*1.9,2.7),(.16,1.5,2.3),Matrix.Rotation(-.12,3,'Y')); K.tube('steel',[(-9.6,y*1.9,6.9),(-10.9,y*1.9,3.8)],.022,4)
        K.tube('steel',[(-9.7,y*1.2,6.7),(-9.7,y*1.2,6.2)],.16,10); K.tube('steel',[(-3.6,y*1.35-.5,1.75),(-3.6,y*1.35+.5,1.75)],.52,14); K.rev('steel',(-3.6,y*1.35-.55,1.75),[(0,.03),(.72,.03),(.72,-.03),(0,-.03)],18,(0,1,0)); K.rev('steel',(-3.6,y*1.35+.55,1.75),[(0,.03),(.72,.03),(.72,-.03),(0,-.03)],18,(0,1,0)); K.tube('steel',[(-3.6,y*1.35,2.2),(-9.7,y*1.2,6.3)],.018,4)
    K.box('gear',(-9.7,0,7.0),(.55,6.0,.42)); K.box('gear',(-9.7,0,5.6),(.25,5.3,.22)); K.tube('net',[(-7.1,-1.7,2.55),(-7.1,-.8,2.6),(-7.1,.3,2.55),(-7.1,1.7,2.6)],[.95,1.08,1.0,.9],20)
    for y in(-1.8,1.8): K.rev('steel',(-7.1,y,2.55),[(0,.05),(1.3,.05),(1.3,-.05),(0,-.05)],24,(0,1,0)); K.box('steel',(-7.1,y*1.1,1.7),(.5,.12,1.6))
    K.tube('white',[(-1.2,-1.6,3.8),(-6.4,-1.0,8.2)],[.13,.08],8); K.tube('dark',[(-6.4,-1.,8.2),(1.1,0,10.2)],.018,4); r=np.random.default_rng(2)
    for i in range(7): K.box('orange' if i%3==0 else 'steel',(-5.2+r.random()*.6-(i%2)*.1,-2.3+i*.62,1.45),(.75,.5,.42))
    # lamps
    for i,(p,d) in enumerate(FLOODS):
        if interior and p[0]>5: continue
        d=np.array(d)/np.linalg.norm(d); K.box('steel',np.array(p)-d*.09,(.28,.34,.24)); K.rev(f'lamp{i}',np.array(p)+d*.06,[(0,.02),(.12,.02),(.12,-.02)],12,d)
    K.box('dark',(3.6,2.55,5.95),(.7,.05,.35)); K.box('dark',(3.6,-2.55,5.95),(.7,.05,.35)); K.box('red',(3.6,2.68,5.95),(.17,.14,.2)); K.box('green',(3.6,-2.68,5.95),(.17,.14,.2)); K.box('mast',(1.12,0,11.55),(.17,.17,.22))
    if interior: cabin(K)
    K.make('b',name,R)
    if floods>0:
        for i,(p,d) in enumerate(FLOODS):
            l=bpy.data.lights.new(f'fl{i}','SPOT'); l.energy=(190 if p[0]<5 else (150 if not interior else 60))*floods; l.color=(1,.74,.44); l.spot_size=2.35; l.spot_blend=.7; l.shadow_soft_size=.10
            o=bpy.data.objects.new(f'fl{i}',l); coll(name).objects.link(o); o.parent=R; q=Vector(p)+Vector(d).normalized()*.16; o.matrix_local=Matrix.Translation(q)@Vector(d).to_track_quat('-Z','Y').to_matrix().to_4x4()
    for i in(1,-1):
        l=bpy.data.lights.new('win','AREA'); l.energy=1; l.color=(1,.60,.30); l.size=3.2; o=bpy.data.objects.new('win',l); coll(name).objects.link(o); o.parent=R; o.matrix_local=Matrix.Translation((2.7,i*2.42,5.25))@Vector((0,i,-.35)).to_track_quat('-Z','Y').to_matrix().to_4x4()
    for p,c,e in(((3.6,3.0,5.95),(1,.04,.02),2 if not interior else .12),((3.6,-3.0,5.95),(.03,1,.35),1.0 if not interior else .1),((1.12,0,11.9),(1,.95,.85),60)):
        l=bpy.data.lights.new('nav','POINT'); l.energy=e*(0 if interior and p[1]==0 else 1); l.color=c; l.shadow_soft_size=.08; o=bpy.data.objects.new('nav',l); coll(name).objects.link(o); o.parent=R; o.location=p
    return R
WX,WZ0,WZ1,HW=5.05,4.72,5.74,2.28   # wheelhouse window plane; raked forward at the top
PANES=np.linspace(-HW+.04,HW-.04,6)
def cabin(K):
    fl=3.80; x0=.4
    K.box('in',(2.7,0,fl-.05),(4.8,4.6,.08)); K.box('inlight',(2.7,0,6.0),(5.2,4.7,.08)); K.box('in',(x0,0,4.9),(.06,4.6,2.2)); K.box('white',(3,0,6.10),(5.9,5.2,.08))
    K.box('in',(WX,0,(fl+WZ0)/2),(.10,4.6,WZ0-fl)); K.box('in',(WX+.24,0,WZ1+.13),(.12,4.7,.30)); K.box('dark',(WX-.06,0,WZ0+.01),(.22,4.5,.05))
    for i,y in enumerate(PANES): K.box('in',(WX+.0,y,(WZ0+WZ1)/2),(.09,.115 if 0<i<5 else .2,WZ1-WZ0+.05),rake=.22)
    for y in(-HW,HW):
        K.box('in',(2.7,y,(fl+WZ0)/2),(4.7,.07,WZ0-fl)); K.box('in',(2.7,y,WZ1+.13),(4.8,.07,.30))
        for x in(.6,2.0,3.5): K.box('in',(x,y,5.2),(.16,.08,1.1))
    # console with sloped panel
    A=Matrix.Rotation(-.62,3,'Y'); K.box('in',(4.55,0,4.13),(.85,4.3,.72)); K.box('dark',(4.36,0,4.56),(.62,4.3,.05),A); An=np.array(A)
    def on(y,a,h=.03): return np.array([4.36,y,4.56])+An@np.array([a,0,h])
    r=np.random.default_rng(5)
    for y in(-.62,-.34,.34,.62,.9): # dials
        c=on(y,.06); n=An@np.array([0,0,1.]); K.rev('steel',c,[(.112,.012),(.125,.012),(.125,-.02)],24,n); K.rev('gB',c,[(0,0),(.11,0)],24,n)
        for th in np.linspace(-2.2,2.2,11): e=An@np.array([math.cos(th)*.09,math.sin(th)*.09,.004]); K.box('gA',c+e,(.007,.007,.004))
        th=r.uniform(-1.6,1.6); K.tube('gR',[c+An@np.array([0,0,.006]),c+An@np.array([math.cos(th)*.08,math.sin(th)*.08,.006])],.0032,4)
    # radar and plotter
    for y,mat,s_ in((-1.42,'gG',.155),(1.62,'gA',.2)):
        c=on(y,.02,.17); K.box('dark',c,(.44,.60,.24),A); n=An@np.array([0,0,1.]); f=on(y,.02,.296)
        if mat=='gG':
            for q in(.05,.10,.15,.145): th=np.linspace(0,2*PI,41)[:-1]; K.tube('gG',[f+An@np.array([math.cos(t)*q,math.sin(t)*q,0]) for t in th],.0022,4,closed=True)
            K.tube('gG',[f,f+An@np.array([.15,.12,0])],.004,4)
            for i in range(60): q=.07+.12*r.random(); t=.3+r.normal()*.55; K.box('gG',f+An@np.array([math.cos(t)*q,math.sin(t)*q,.001]),(.012*r.random()+.004,.016*r.random()+.004,.003),A)
        else:
            for i in range(9): K.box('gA' if i%3 else 'gW',f+An@np.array([.13-.032*i,-.04+.03*r.normal(),0]),(.006,.10+.26*r.random(),.003),A)
    for i in range(16): K.box(['gR','gA','gG','gA'][i%4],on(-.95+.0+i*.115 if i<8 else -.2+i*.12,-.20),(.018,.018,.008),A)
    # wheel, throttle, chair, handrail, compass, radio
    c=np.array([3.98,0,4.62]); ax=np.array([-.86,0,.5]); q=np.array(Vector((0,0,1)).rotation_difference(Vector(ax)).to_matrix()); th=np.linspace(0,2*PI,41)[:-1]; K.tube('wood',[c+q@np.array([math.cos(t)*.36,math.sin(t)*.36,0]) for t in th],.022,8,closed=True)
    for t in np.arange(8)*PI/4+.2: K.tube('wood',[c+q@np.array([math.cos(t)*a,math.sin(t)*a,0]) for a in(.05,.5)],[.015,.02],6)
    K.rev('steel',c,[(0,.05),(.07,.04),(.07,-.05)],16,ax); K.tube('steel',[c,(4.4,0,4.4)],.04,8)
    K.tube('steel',[(4.0,-.95,4.55),(3.95,-.95,4.85)],.014,6); K.rev('dark',(3.94,-.95,4.88),[(0,.035),(.035,.02),(.035,-.02),(0,-.035)],12)
    K.tube('steel',[(WX-.16,-2.1,4.86),(WX-.16,2.1,4.86)],.02,8); K.box('dark',(4.6,.72,5.84),(.32,.5,.16)); K.box('gA',(4.43,.72,5.85),(.005,.16,.035)); K.box('dark',(4.6,-.85,5.84),(.3,.42,.16)); K.box('gR',(4.44,-.93,5.86),(.005,.02,.02)); K.box('gG',(4.44,-.78,5.86),(.005,.12,.03))
    K.rev('dark',(4.86,0,4.86),[(0,.10),(.10,.07),(.13,0),(.13,-.12)],20); K.rev('gA',(4.80,0,4.93),[(0,.02),(.04,.0)],12)
def panept(y,h,off=0): # h 0..1 up the glass
    return np.array([WX+.22*h+off,y,WZ0+(WZ1-WZ0)*h])
def glassdrops(R,wip,seed,density=1.):
    """real refracting drops on the panes, with arcs kept clear by the wipers. wip = angle of the blade, degrees from vertical"""
    r=np.random.default_rng(seed); K=Kit(); V=[];Q=[];o=0; n=12; rings=np.array([[1,0],[.92,.32],[.68,.62],[.32,.80]])
    t=np.arange(n)*2*PI/n; blades=[]
    for i in range(5):
        a,b=PANES[i]+.06,PANES[i+1]-.06; wy=(a+b)/2; has=i in(1,2,3); N_=int(620*density)
        ys=r.uniform(a,b,N_); hs=r.uniform(0,1,N_); s=np.clip(.0035*np.exp(r.normal(size=N_)*.55),.0018,.017); st=np.ones(N_)
        k=int(16*density); ys=np.append(ys,r.uniform(a,b,k)); hs=np.append(hs,r.uniform(.2,1,k)); s=np.append(s,r.uniform(.004,.007,k)); st=np.append(st,r.uniform(5,26,k))
        ang=np.degrees(np.arctan2(ys-wy,hs*1.02+.02)); rad=np.hypot(ys-wy,hs*1.02+.02)
        if has:
            inside=(np.abs(ang)<44)&(rad>.16)&(rad<.93); fresh=np.clip((ang-wip)/50,0,1) ; keep=~inside|((r.random(len(ys))<.30*fresh)&(st<2)); s=np.where(inside,s*.6,s); ys,hs,s,st=[q[keep] for q in(ys,hs,s,st)]
            w=math.radians(wip); p0=panept(wy,-.02,.05); e=lambda q:panept(wy+math.sin(w)*q,-.02+math.cos(w)*q/1.02,.05); K.tube('dark',[p0,e(.55)],.011,6); K.tube('dark',[e(.17),e(.93)],.009,5)
        for y,h,q,l in zip(ys,hs,s,st):
            wig=0; c=panept(y,h,-.0); ey=np.array([0,1.,0]); ez=np.array([.21,0,.978]); en=np.array([-.978,0,.21]); el=1+.35*r.random()
            v=np.concatenate([c+q*(np.cos(t)[:,None]*rr*ey+np.sin(t)[:,None]*rr*el*ez*(1 if l<2 else 1)+hh*.75*en) for rr,hh in rings]+[[c+en*q*.62]])
            if l>=2: up=((v-c)@ez)>0; v=v+up[:,None]*ez*q*l
            V.append(v); f=[[a*n+j,a*n+(j+1)%n,(a+1)*n+(j+1)%n,(a+1)*n+j] for a in range(3) for j in range(n)]+[[3*n+j,3*n+(j+1)%n,4*n,4*n] for j in range(0)]
            f+=[[3*n+j,3*n+(j+1)%n,3*n+(j+2)%n,4*n] for j in range(0,n,2)]; Q.append(np.array(f)+o); o+=len(v)
    mesh('drops',np.concatenate(V),np.concatenate(Q),MATS['drop'],'boat',True,parent=R); K.make('wip','boat',R)

# ---------- cliffs ----------
def resample(line,closed,near,step=.9):
    p=np.asarray(line,float); p=np.vstack([p,p[:1]]) if closed else p; q=[]
    for a,b in zip(p[:-1],p[1:]):
        n=max(2,int(np.linalg.norm(b-a)/2)); q.append(a+(b-a)*np.linspace(0,1,n,endpoint=False)[:,None])
    q=np.vstack(q+([] if closed else [p[-1:]])); k=int(7 if closed and len(q)<120 else 11); g=np.hanning(2*k+1); g/=g.sum()
    pad=np.vstack([q[-k:],q,q[:k]]) if closed else np.vstack([np.repeat(q[:1],k,0),q,np.repeat(q[-1:],k,0)]); q=np.stack([np.convolve(pad[:,i],g,'valid') for i in(0,1)],1)
    if closed: q=np.vstack([q,q[:1]])
    d=np.linalg.norm(np.diff(q,axis=0),axis=1); w=1/(step*(1+np.maximum(np.linalg.norm((q[1:]+q[:-1])/2-near,axis=1)-600,0)/170)); c=np.r_[0,np.cumsum(d*w)]; arc=np.r_[0,np.cumsum(d)]; t=np.linspace(0,c[-1],int(c[-1])+1)
    if closed: t=t[:-1]
    P=np.stack([np.interp(t,c,q[:,i]) for i in(0,1)],1); return P,np.interp(t,c,arc)
def rockstrip(name,line,H,closed=False,out=-1,seed=0,batter=.20,amp=1.,topin=14.,cap=None):
    """layered face: beds with ledges, joints, gullies, buttresses, fallen blocks. out=+1/-1 side of the travel direction that is sea"""
    near=np.array([0,0.]); P,s=resample(line,closed,near); T=np.gradient(P,axis=0) if not closed else np.roll(P,-1,0)-np.roll(P,1,0); T/=np.linalg.norm(T,axis=1,keepdims=True); nrm=np.stack([T[:,1],-T[:,0]],1)*(1 if out<0 else -1)*1.
    Ht=H(P) if callable(H) else np.full(len(P),float(H)); s=s+seed*517.; fb,fb2,ro=N('fbm'),N('fbm2'),N('rough'); Ht=Ht*(1+.05*samp(fb,s/420,s*0+.3))+1.3*samp(fb,s/260,s*0+.7)+.5*samp(fb2,s/90,s*0+.7)
    nv=150; t=np.r_[np.linspace(-7,0,6)[:-1]/70,np.linspace(0,1,nv-5)]; h=np.where(t<0,t*70,t*Ht[:,None]); S=np.repeat(s[:,None],nv,1); hh=Ht[:,None]
    r=np.random.default_rng(40+seed); th=np.cumsum(r.choice([1.1,1.8,2.6,4.2,6.5],60)*r.uniform(.8,1.2,60)); hb=h+S*.035+3.0*samp(fb,S/520,h*0+.1)+.5*samp(ro,S/70,h/200); hb=np.mod(hb,th[-1]); i=np.searchsorted(th,hb); lo=np.r_[0,th][i]; f=(hb-lo)/(np.r_[th,th[-1]+3][i]-lo)
    pr=r.uniform(-1,1,62)[i]; ph=r.random(62)[i]; w=r.choice([5.,9.,14.,21.],62)[i]
    cell=S/w+ph*17+.35*samp(fb2,S/45,h/60); ci=np.floor(cell); cf=cell-ci; rnd=np.mod(np.sin(ci*12.9898+i*78.233+seed)*43758.5453,1); joint=np.minimum(cf,1-cf)
    gul=samp(fb,S/300,h/900+.2); gully=-np.exp(-(gul/.20)**2)*(3.5+3*samp(fb2,S/200,h/300)); butt=5.5*samp(fb2,S/330,h/1100+.6)+2.6*samp(ro,S/210,h/240)
    big=(2.3*pr+1.2*(rnd-.5)+.45*np.sin(PI*np.clip(f,0,1))-.5*smooth(.10,.0,joint)-.9*smooth(.14,0,f))
    foot=smooth(14,0,h)*(3.5+2.6*samp(fb,S/120,h/60)+1.2*np.abs(samp(fb2,S/60,h/40))); o=(hh-h)*batter*(1+.35*samp(fb,S/500,h*0+.9))+amp*(gully+butt+big+.5*samp(fb,S/40,h/40)+foot)
    o=o*smooth(1.02,.90,t)**.5 if not callable(H) and closed else o; edge=smooth(.93,1.,t); o=o-edge*1.6*(1+.6*samp(fb,S/130,h*0))
    X=P[:,None]+nrm[:,None]*o[...,None]; V=np.concatenate([X,h[...,None]],-1); tone=.75+.42*pr+.28*(rnd-.5); wet=smooth(26,4,h+5*samp(fb,S/120,h/50)); gr=smooth(.93,.985,t+.02*samp(ro,S/50,h/40))*.9
    k=6; Pi=P[:,None]-nrm[:,None]*(np.linspace(1.,topin,k)[None,:,None]) if cap is None else cap+(X[:,-1:]-cap)*np.linspace(.85,0,k)[None,:,None]
    zi=Ht[:,None]+(.8*samp(fb,Pi[...,0]/90,Pi[...,1]/90)+np.linspace(.2,1.2,k) if cap is None else 1.2*samp(fb,Pi[...,0]/70,Pi[...,1]/70)+np.linspace(.3,3.,k)); V=np.concatenate([V,np.concatenate([Pi,zi[...,None]],-1)],1); g=np.ones_like(zi)
    q=gridq(len(P),nv+k,wrap=closed); q=q if out<0 else q[:,::-1]
    mesh(name,V,q,MATS['rock'],'land',False,{'tone':np.concatenate([tone,g],1),'wet':np.concatenate([wet,g*.1],1),'grass':np.concatenate([gr,g*(.95 if cap is None else .25)],1)}); return P,nrm
def inside(poly,x,y):
    c=np.zeros(x.shape,bool); n=len(poly)
    for i in range(n):
        a,b=poly[i],poly[i-1]; m=((a[1]>y)!=(b[1]>y)); c^=m&(x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1]+1e-12)+a[0])
    return c
def segdist(P,x,y,chunk=60000):
    f=x.ravel(); g=y.ravel(); o=np.empty(len(f))
    for i in range(0,len(f),chunk): o[i:i+chunk]=np.sqrt(((f[i:i+chunk,None]-P[None,:,0])**2+(g[i:i+chunk,None]-P[None,:,1])**2).min(1))
    return o.reshape(x.shape)
class Land:
    def __init__(s,L):
        clear('land'); s.L=L; lh=L['lighthouse']; s.lamp=np.array([*lh['pos'],lh['lampHeight']],float); C=L['cliffs'][0]; line=[tuple(p) for p in C['line']]; r=np.random.default_rng(1)
        a=[(-1000-260*i,line[0][1]+90*i*.7+45*r.normal()) for i in range(14,0,-1)]; b=[(1000+260*i,line[-1][1]+60*i*.6+45*r.normal()) for i in range(1,15)]; full=a+line+b; sp=L.get('spur'); tip=lh['pos']
        def H(P):
            h=np.full(len(P),float(C['height']))
            if sp:
                k=np.clip((P[:,1]-sp['toY'])/(sp['fromY']-sp['toY']),0,1); k=np.round(k*5)/5*.22+k*.78; m=(np.abs(P[:,0]-tip[0]-(P[:,1]-tip[1])*0)<150)&(P[:,1]<sp['fromY']); g=sp['tipHeight']+(C['height']-sp['tipHeight'])*smooth(.12,1.,k); h=np.where(m,g,h)
            return h
        P,n=rockstrip('cliff',full,H,False,-1,1); s.coast=[P]; s.nrm=[n]
        # land behind the edge
        x=np.arange(-1500,1501,7.); y=np.arange(40,1500,7.); X,Y=np.meshgrid(x,y,indexing='ij'); poly=np.array(full+[(full[-1][0],3000),(full[0][0],3000)]); ins=inside(poly,X,Y); d=segdist(P[::4],X,Y); Z=H(np.stack([X.ravel(),Y.ravel()],1)).reshape(X.shape)+(3.*samp(N('fbm'),X/500,Y/500)+2.2*samp(N('fbm2'),X/210,Y/210))*smooth(5,40,d)+smooth(10,500,d)*22; Z=np.where(ins&(d>8),Z,-30)
        q=gridq(len(x),len(y)); ok=(Z.ravel()[q]>0).all(1); mesh('top',np.stack([X,Y,Z],-1),q[ok],MATS['rock'],'land',True,{'tone':np.ones(X.size),'wet':np.zeros(X.size),'grass':np.full(X.size,.95)})
        for i,k in enumerate(L['stacks']):
            th=np.linspace(0,2*PI,15)[:-1]; rr=k['r']*(1+.16*np.random.default_rng(i+3).normal(size=14)); ln=[(k['pos'][0]+a*np.cos(t)*1.0,k['pos'][1]+a*np.sin(t)*.85) for a,t in zip(rr,th)]
            A,B=rockstrip(f'stack{i}',ln,k['height'],True,-1,5+i,.17,.62,cap=np.array([k['pos']])[None]); s.coast.append(A); s.nrm.append(B)
        if 'rock' in L:
            A,B=rockstrip('lonerock',L['rock']['outline'][::-1],L['rock']['height'],True,-1,9,.42,.65,cap=np.array([L['rock']['pos']])[None]); s.coast.append(A); s.nrm.append(B)
        for i,k in enumerate(L['reefs']):
            th=np.linspace(0,2*PI,13)[:-1]; ln=[(k['pos'][0]+k['r']*.55*np.cos(t),k['pos'][1]+k['r']*.4*np.sin(t)) for t in th]; rockstrip(f'reef{i}',ln,3.2+k['top'],True,-1,20+i,.9,.35,cap=np.array([k['pos']])[None])
        s.allc=np.vstack(s.coast); gx=np.arange(-1500,1501,6.); gy=np.arange(-900,1501,6.); GX,GY=np.meshgrid(gx,gy,indexing='ij'); s.dist=segdist(s.allc[::3],GX,GY).astype(np.float32)
        s.tower(lh)
    def shore(s,x,y):
        i=np.clip((x+1500)/6,0,s.dist.shape[0]-1.01); j=np.clip((y+900)/6,0,s.dist.shape[1]-1.01); a=i.astype(int); b=j.astype(int); f=i-a; g=j-b; D=s.dist
        return (D[a,b]*(1-f)+D[a+1,b]*f)*(1-g)+(D[a,b+1]*(1-f)+D[a+1,b+1]*f)*g
    def tower(s,lh):
        g=lh['groundHeight']; K=Kit(); c=(lh['pos'][0],lh['pos'][1],g-1.); hl=lh['lampHeight']-g+1.; gal=hl-1.9; pr=[(4.6,-4),(4.6,.6),(4.2,.9)]; z=.9
        while z<gal-1.6: f=(z-.9)/(gal-2.5); rr=2.35+1.75*(1-f)**1.7; pr+=[(rr,z+.05),(rr,z+.60),(rr-.035,z+.62),(rr-.035,z+.67)]; z+=.68
        pr+=[(2.4,gal-1.5),(2.55,gal-1.1),(3.1,gal-.45),(3.35,gal-.3),(3.35,gal),(0,gal)]; K.rev('stone',c,pr,56)
        K.rev('white',c,[(1.75,gal),(1.75,gal+.75),(1.85,gal+.78)],32); top=hl+1.45
        K.rev('dark',c,[(2.05,top),(2.05,top+.18),(1.75,top+.5),(1.1,top+1.05),(.3,top+1.35),(.28,top+1.65),(.12,top+1.75),(.03,top+2.6)],32)
        for t in np.arange(12)*PI/6: p=np.array([math.cos(t),math.sin(t),0]); K.tube('dark',[np.array(c)+p*1.78+[0,0,gal+.7],np.array(c)+p*1.78+[0,0,top+.1]],.035,5)
        for zz in(.45,1.05): t=np.linspace(0,2*PI,41)[:-1]; K.tube('dark',[np.array(c)+[3.2*math.cos(a),3.2*math.sin(a),gal+zz] for a in t],.028,5,closed=True)
        for a in np.arange(20)*2*PI/20: q=np.array(c)+[3.2*math.cos(a),3.2*math.sin(a),gal]; K.tube('dark',[q,q+[0,0,1.05]],.03,5)
        for zz,a in((4.5,-1.1),(10,-1.1),(15.5,-1.1),(7.2,-.1),(13,-.1)): f=(zz-.9)/(gal-2.5); rr=2.35+1.75*(1-f)**1.7; K.box('dark',np.array(c)+[rr*math.cos(a)*.985,rr*math.sin(a)*.985,zz],(.35,.75,1.25),Matrix.Rotation(a,3,'Z'))
        K.rev('lens',np.array(c)+[0,0,hl],[(.30,-.62),(.52,-.4),(.60,0),(.52,.4),(.30,.62)],20)
        # keeper's store
        d=np.array(c)+[-9,10,0]; K.box('stone',d+[0,0,1.8],(6,9,4.4)); K.box('dark',d+[0,0,4.5],(6.4,9.4,1.2),taper=.35); K.box('cot',d+[3.02,-1.5,2.2],(.05,.8,.9)); K.make('lh','land')
