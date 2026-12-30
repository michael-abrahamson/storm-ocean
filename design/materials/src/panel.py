"""blender -b --python panel.py -- jobs=rock-A,rock-B|all scale=1 spp=64 out=folder zoom=1
One panel (2 x 2 m) and one ball (1 m), dry above, wet below, moon / deck lamp / passing beam. zoom=4 shows the same thing 4 times closer."""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *; from sets import JOBS,CLOSE; import glob
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]); SC=float(A.get('scale',1)); SPP=int(A.get('spp',64)); ZOOM=float(A.get('zoom',1)); OD=A.get('out',TMP+'test/'); os.makedirs(OD,exist_ok=True)
CELL=int(860*SC); LAMP=(1.,.62,.29); EV=float(A.get('ev',0)); ONLY=A.get('cells')
def f(id,*k):
    for x in k:
        g=glob.glob(TEX+id+'/'+x)
        if g: return g[0].replace('\\','/')
MC={}
def maps(q):
    i=q['id']
    if i not in MC: MC[i]=dict(c=f(i,'Diffuse*','*_Color*'),n=f(i,'nor_gl*','*NormalGL*'),r=f(i,'Rough.*','*Roughness*'),h=f(i,'Displacement*','*_Displacement*'),m=f(i,'Metal.*','*Metalness*'),o=f(i,'*Opacity*'))
    return MC[i]
HC={}
def height(p):
    if p not in HC:
        b=oiio.ImageBuf(p); s=b.spec(); b=oiio.ImageBufAlgo.resize(b,roi=oiio.ROI(0,1024,0,int(1024*s.height/s.width),0,1,0,s.nchannels)); h=b.get_pixels(oiio.FLOAT)[...,0][::-1]; h=gblur(np.tile(h,(3,3)),1.2)[h.shape[0]:2*h.shape[0],h.shape[1]:2*h.shape[1]]; HC[p]=h-np.median(h)
    return HC[p]
# ---------- node pieces ----------
def img(t,p,vec,linear): 
    i=bpy.data.images.load(p,check_existing=True); i.colorspace_settings.name='Non-Color' if linear else 'sRGB'; return t.n('TexImage',{0:vec},image=i,interpolation='Cubic')
def film(t,uvm,wet,bump_from,strength,porous,hgt=None,k=1.):
    """water film: patchy, thicker in the low places; runs and drops on hard paint"""
    nz=t.n('TexNoise',{'Vector':uvm,'Scale':2.3,'Detail':5.}).outputs[0]; w=t.rng(nz,.30,.58,.45,1.)
    if hgt is not None: w=t.m('MAXIMUM',w,t.rng(hgt,.55,.40,0.,1.))
    st=t.n('Mapping',{0:uvm,3:(30.,2.2,1.)}).outputs[0]; runs=t.n('TexNoise',{'Vector':st,'Scale':1.,'Detail':3.,'Distortion':.6}).outputs[0]
    vo=t.n('TexVoronoi',{'Vector':uvm,'Scale':70.,'Randomness':1.},feature='F1'); rad=t.m('MULTIPLY',t.n('SeparateColor',{0:vo.outputs[1]}).outputs[0],.42); drop=t.m('MULTIPLY',t.m('SQRT',t.m('MAXIMUM',t.m('SUBTRACT',rad,vo.outputs[0]),0.)),.35)
    hh=t.m('ADD',t.m('MULTIPLY',t.rng(runs,.52,.72),.9),drop) if porous<.3 else t.m('MULTIPLY',nz,.5)
    b=t.n('Bump',{'Strength':1.,'Distance':(.0022 if porous<.3 else .004)*k*ZOOM,'Height':hh})
    if bump_from is not None: t.t.links.new(bump_from,b.inputs['Normal'])
    return w,b.outputs[0]
def texmat(q,wet):
    M=maps(q); m,t=newmat(q['id']+str(wet)); uv=t.n('UVMap').outputs[0]; sz=q['size']; mp=t.n('Mapping',{0:uv,3:(1/sz,1/sz*(2 if q.get('geo')=='rope' else 1),1.)}).outputs[0]
    c=img(t,M['c'],mp,False).outputs[0]; r=img(t,M['r'],mp,True).outputs[0]; nm=img(t,M['n'],mp,True).outputs[0]
    if 'sat' in q: c=t.n('HueSaturation',{'Saturation':q['sat'],'Color':c}).outputs[0]
    g=np.array(q.get('tint',(1,1,1)))*q.get('gain',1.)
    if not np.allclose(g,1): c=t.mix(1.,c,tuple(float(x) for x in g),'MULTIPLY')
    if q.get('ors'): c=t.mix(1.,c,t.mix(t.rng(t.n('TexNoise',{'Vector':uv,'Scale':1.1,'Detail':5.,'Distortion':.6}).outputs[0],.42,.66),(.92,1.01,.95),(1.05,.94,1.0)),'MULTIPLY')
    me=img(t,M['m'],mp,True).outputs[0] if M['m'] else 0.
    if q['id']=='green_metal_rust': pass
    H=img(t,M['h'],mp,True).outputs[0]
    N=t.n('NormalMap',{0:1.,1:nm}).outputs[0]; pb=t.n('BsdfPrincipled')
    if wet:
        Nf=t.n('NormalMap',{0:.38,1:nm}).outputs[0]; w,cn=film(t,uv,1,Nf,1,q['por'],H if q['por']>.3 else None)
        k=q['por']; dk=q['wet']; wc=t.mix(1.,t.n('HueSaturation',{'Saturation':1+.25*k,'Color':c}).outputs[0],tuple(x*dk for x in q.get('wetc',(1.,1.,1.))),'MULTIPLY'); c=t.mix(w,c,wc); r=t.mixf(w,r,t.m('MULTIPLY',r,.72))
        for a,v in (('Coat Weight',w),('Coat Roughness',q['wr']),('Coat IOR',1.33),('Coat Normal',cn)): t.put(pb.inputs[a],v)
    for a,v in (('Base Color',c),('Roughness',r),('Metallic',me),('Normal',N)): t.put(pb.inputs[a],v)
    o=pb.outputs[0]
    if M['o']:
        a=img(t,M['o'],mp,True).outputs[0]; o=t.n('MixShader',{0:t.rng(a,.35,.65),1:t.n('BsdfTransparent').outputs[0],2:o}).outputs[0]
    t.n('OutputMaterial',{0:o}); return m
def simple(name,col,rough,metal=0.,**k):
    m,t=newmat(name); t.n('OutputMaterial',{0:t.n('BsdfPrincipled',{'Base Color':(*col,1),'Roughness':rough,'Metallic':metal,**k}).outputs[0]}); return m
def ownmat(kind,wet):
    m,t=newmat(kind+str(wet)); uv=t.n('UVMap').outputs[0]; T=lambda s,d=4.,dist=0.,sc=(1,1,1): t.n('TexNoise',{'Vector':t.n('Mapping',{0:uv,3:tuple(map(float,sc))}).outputs[0],'Scale':s,'Detail':d,'Distortion':dist}).outputs[0]; pb=t.n('BsdfPrincipled'); P=lambda k,v: t.put(pb.inputs[k],v)
    if kind=='brass':
        a=T(3.,8.); b=T(22.,6.); tar=t.rng(t.m('ADD',t.m('MULTIPLY',a,.7),t.m('MULTIPLY',b,.3)),.42,.60); gr=t.m('MULTIPLY',tar,t.rng(T(16.,12.,.3),.52,.74)); scr=T(1.,2.,0.,(6,160,1)); fine=T(140.,2.)
        c=t.mix(tar,(.74,.50,.21),(.24,.135,.052)); c=t.mix(t.m('MULTIPLY',gr,.45),c,(.030,.060,.044)); P('Base Color',c); P('Metallic',t.mixf(t.m('MULTIPLY',gr,.3),1.,0.)); P('Roughness',t.mixf(gr,t.mixf(tar,t.m('ADD',.16,t.m('MULTIPLY',scr,.16)),.46),.8)); N=t.n('Bump',{'Strength':.35,'Distance':.0012,'Height':t.m('ADD',t.m('ADD',scr,fine),b)}).outputs[0]; P('Normal',N); por=.1
    elif kind=='float':
        a=T(2.2,6.); scuff=t.rng(T(1.,7.,.3,(5,46,1)),.60,.74); gr=t.rng(T(5.,10.),.50,.75); sea=t.rng(t.m('ABSOLUTE',t.m('SUBTRACT',t.n('SeparateXYZ',{0:uv}).outputs[1],.0)),.010,.003)
        c=t.mix(t.rng(a,.3,.7),(.72,.115,.012),(.60,.15,.035)); c=t.mix(t.m('MULTIPLY',scuff,.35),c,(.66,.34,.20)); c=t.mix(t.m('MULTIPLY',gr,.55),c,(.10,.075,.03)); P('Base Color',c); P('Roughness',t.mixf(scuff,.36,.62)); P('Subsurface Weight',.12); P('Subsurface Radius',(.03,.01,.004)); N=t.n('Bump',{'Strength':.6,'Distance':.006,'Height':t.m('ADD',t.m('MULTIPLY',T(60.,3.),.12),t.m('ADD',sea,t.m('MULTIPLY',scuff,-.12)))}).outputs[0]; P('Normal',N); por=.05
    elif kind=='primer':   # flat oxide primer: uneven coats, thin worn spots to steel, chalky bloom, small rust points
        cl=t.rng(T(1.3,6.),.32,.68); roll=T(1.,4.,.2,(34,3.,1)); chalk=t.rng(T(4.,9.,.4),.50,.80); wear=t.m('MULTIPLY',t.rng(T(7.,12.,.3),.60,.66),t.rng(T(1.7,3.),.46,.62)); pts=t.rng(T(38.,3.),.70,.76); halo=t.m('MULTIPLY',t.rng(T(7.,12.,.3),.54,.62),t.rng(T(1.7,3.),.42,.60))
        c=t.mix(cl,(.072,.026,.018),(.108,.040,.028)); c=t.mix(t.m('MULTIPLY',t.rng(roll,.35,.70),.22),c,(.050,.020,.015)); c=t.mix(t.m('MULTIPLY',chalk,.30),c,(.17,.095,.075)); c=t.mix(t.m('MULTIPLY',halo,.55),c,(.11,.042,.014)); c=t.mix(wear,c,(.20,.19,.175)); c=t.mix(t.m('MULTIPLY',pts,.8),c,(.24,.085,.018))
        if wet: c=t.mix(1.,c,(.74,.70,.68),'MULTIPLY')
        P('Base Color',c); P('Metallic',t.m('MULTIPLY',wear,.8)); P('Roughness',t.mixf(wear,.50 if wet else .72,.42)); N=t.n('Bump',{'Strength':.7,'Distance':.0016,'Height':t.m('ADD',t.m('ADD',t.m('MULTIPLY',roll,.7),t.m('MULTIPLY',T(120.,3.),.35)),t.m('MULTIPLY',wear,-.9))}).outputs[0]; P('Normal',N); por=.1
    elif kind=='steel':   # scraped steel: scratches both ways, dark old scale, thin rust that starts in patches and pits
        Q=lambda a,x,y: t.n('TexNoise',{'Vector':t.n('Mapping',{0:t.n('Mapping',{0:uv,2:(0.,0.,a)}).outputs[0],3:(x,y,1.)}).outputs[0],'Scale':1.,'Detail':3.}).outputs[0]; sc1=Q(.22,3.,150.); sc2=Q(-.75,4.,190.); scr=t.m('MAXIMUM',t.rng(sc1,.52,.74),t.m('MULTIPLY',t.rng(sc2,.60,.78),.7)); scale=t.rng(t.m('ADD',t.m('MULTIPLY',T(2.4,10.,.4),.8),t.m('MULTIPLY',sc1,.2)),.50,.60); a=T(2.9,12.,.5); ru=t.rng(t.m('ADD',t.m('MULTIPLY',a,.62),t.m('MULTIPLY',T(30.,9.),.38)),.525,.60); pit=t.rng(T(55.,4.),.67,.74); ru=t.m('MAXIMUM',ru,t.m('MULTIPLY',pit,.75)); ru=t.m('MULTIPLY',ru,t.m('SUBTRACT',1.,t.m('MULTIPLY',scr,.55)))
        c=t.mix(scale,(.50,.485,.46),(.17,.165,.16)); c=t.mix(t.m('MULTIPLY',scr,.5),c,(.66,.65,.62)); rc=t.mix(t.rng(T(17.,6.),.35,.65),(.055,.020,.009),(.17,.062,.018))
        if wet: rc=t.mix(1.,rc,(.62,.60,.58),'MULTIPLY')
        c=t.mix(t.m('POWER',ru,.35),c,rc); P('Base Color',c); P('Metallic',t.mixf(t.rng(ru,.05,.35),1.,0.)); c=t.mix(1.,c,(.80,.80,.80) if wet else (1.,1.,1.),'MULTIPLY'); P('Base Color',c); P('Roughness',t.mixf(ru,t.mixf(scale,t.mixf(scr,.40,.30),.52),.82)); N=t.n('Bump',{'Strength':.8,'Distance':.0011,'Height':t.m('ADD',t.m('ADD',t.m('MULTIPLY',scr,-.7),t.m('MULTIPLY',T(90.,4.),.35)),t.m('MULTIPLY',ru,.6))}).outputs[0]; P('Normal',N); por=.1
    elif kind in('glass','lens'):
        P('Base Color',(.95,1.,.965) if kind=='lens' else (.97,1.,.985)); P('Roughness',.0); P('IOR',1.52); P('Transmission Weight',1.); por=0.; N=None
        salt=t.m('ADD',t.m('MULTIPLY',t.rng(T(1.,8.,.2,(26,2.2,1)),.42,.80),t.rng(T(2.,4.),.35,.7)),t.rng(T(55.,6.),.60,.82)); smear=t.m('MULTIPLY',salt,(.085 if not wet else .015) if kind=='glass' else .012); d=t.n('BsdfDiffuse',{0:(.55,.55,.53,1)}).outputs[0]
        if wet:
            w,cn=film(t,t.n('Mapping',{0:uv,3:(.55,.55,.55)}).outputs[0],1,None,1,0.,k=3.); P('Normal',cn)
        tr=t.n('BsdfTransparent',{0:(.90,.94,.92,1)}).outputs[0]; sh=t.n('LightPath').outputs['Is Shadow Ray']; o=t.n('MixShader',{0:smear,1:pb.outputs[0],2:d}).outputs[0]; o=t.n('MixShader',{0:sh,1:o,2:tr}).outputs[0]; t.n('OutputMaterial',{0:o}); return m
    elif kind=='weed':
        rnd=t.n('Attribute',attribute_name='rnd').outputs[2]; al=t.n('Attribute',attribute_name='along').outputs[2]; c=t.mix(rnd,(.020,.016,.0055),(.062,.046,.013)); c=t.mix(t.m('MULTIPLY',al,.7),c,(.095,.068,.016)); c=t.mix(t.rng(rnd,.95,.97),c,(.018,.030,.007)); P('Base Color',c); P('Roughness',.30 if wet else .48); P('Subsurface Weight',.0); N=t.n('Bump',{'Strength':.4,'Distance':.002,'Height':T(90.,3.)}).outputs[0]; P('Normal',N); tl=t.n('BsdfTranslucent',{0:t.mix(.5,c,(.10,.065,.012))}).outputs[0]
        if wet: P('Coat Weight',1.); P('Coat Roughness',.06); P('Coat IOR',1.34)
        t.n('OutputMaterial',{0:t.n('MixShader',{0:.22,1:pb.outputs[0],2:tl}).outputs[0]}); return m
    if wet:
        w,cn=film(t,uv,1,N,1,por); P('Coat Weight',w); P('Coat Roughness',.04); P('Coat IOR',1.33); P('Coat Normal',cn)
    t.n('OutputMaterial',{0:pb.outputs[0]}); return m
def hullmix(wet):
    """paint + coarse rust + salt + water, each placed by its own mask (rust under scars, streaks running down, salt where spray dried)"""
    m,t=newmat('mix'+str(wet)); uv=t.n('UVMap').outputs[0]; mp=lambda s:t.n('Mapping',{0:uv,3:(1/s,1/s,1.)}).outputs[0]; P,R=TEX+'blue_metal_plate/',TEX+'rust_coarse_01/'; at=lambda k:t.n('Attribute',attribute_name=k).outputs[2]
    pc=img(t,P+'Diffuse.jpg',mp(2.5),False).outputs[0]; pr=img(t,P+'Rough.jpg',mp(2.5),True).outputs[0]; rc=img(t,R+'Diffuse.jpg',mp(2.2),False).outputs[0]; rr=img(t,R+'Rough.jpg',mp(2.2),True).outputs[0]
    mk=t.n('TexImage',{0:t.n('Mapping',{0:uv,1:(.5,.5,0.),3:(1/4.,1/4.,1.)}).outputs[0]},image=MASK['mask'],interpolation='Cubic'); s=t.n('SeparateColor',{0:mk.outputs[0]}); ru,st,sa=s.outputs[0],s.outputs[1],s.outputs[2]; edge=t.m('SUBTRACT',t.rng(ru,.25,.42),t.rng(ru,.46,.62))
    c=t.mix(t.m('MULTIPLY',edge,.55),pc,(.30,.27,.235)); c=t.mix(t.m('MULTIPLY',st,.82),c,t.mix(.45,rc,(.17,.062,.020))); rk=t.rng(ru,.42,.55); c=t.mix(rk,c,t.mix(.35,rc,(.10,.035,.014))); rough=t.mixf(t.m('MAXIMUM',rk,t.m('MULTIPLY',st,.7)),pr,rr)
    salt=t.m('MULTIPLY',sa,.05 if wet else .26); c=t.mix(salt,c,(.60,.60,.58)); rough=t.mixf(salt,rough,.9)
    H=t.m('ADD',t.m('MULTIPLY',rk,-1.),t.m('MULTIPLY',t.m('MULTIPLY',rk,img(t,R+'Displacement.png',mp(.7),True).outputs[0]),2.2)); N=t.n('Bump',{'Strength':1.,'Distance':.0035,'Height':H,'Normal':t.n('NormalMap',{0:1.,1:img(t,P+'nor_gl.jpg',mp(2.5),True).outputs[0]}).outputs[0]}).outputs[0]; pb=t.n('BsdfPrincipled'); S_=lambda k,v:t.put(pb.inputs[k],v)
    if wet:
        w,cn=film(t,uv,1,N,1,.0); po=t.m('MAXIMUM',rk,t.m('MULTIPLY',st,.6)); wc=t.mix(1.,c,(.58,.55,.52),'MULTIPLY'); c=t.mix(t.m('MULTIPLY',po,w),t.mix(w,c,t.mix(1.,c,(.93,.93,.93),'MULTIPLY')),wc); rough=t.mixf(w,rough,t.m('MULTIPLY',rough,.75)); S_('Coat Weight',w); S_('Coat Roughness',.04); S_('Coat IOR',1.33); S_('Coat Normal',cn)
    S_('Base Color',c); S_('Roughness',rough); S_('Normal',N); t.n('OutputMaterial',{0:pb.outputs[0]}); return m
MASK={}
def makemasks(n=2048,L=4.):
    """R rust scars, G rust streaks that run down from them, B salt. 4 m tile, saved as one packed picture"""
    r=np.random.default_rng(4); a=spec_noise(n,1.55,31,2); b=spec_noise(n,1.0,32,20); y=np.linspace(0,1,n,endpoint=False)[:,None]*np.ones((1,n)); x=y.T   # y up
    X=x*L; Y=y*L; seams=np.maximum(np.exp(-(((X-.35)%2.5-1.0)/.03)**2),.0); hs=np.exp(-((Y%1.25-.62)/.028)**2); sc=np.zeros((n,n))
    for i in range(90):   # small scars and rub marks
        cx,cy=r.random(2)*L; w,h=np.exp(r.normal(-3.35,.55)),np.exp(r.normal(-3.5,.5)); dx=(X-cx+L/2)%L-L/2; dy=(Y-cy+L/2)%L-L/2; sc=np.maximum(sc,np.exp(-(dx/w)**2-(dy/h)**2)*r.uniform(.7,1.2))
    ru=np.clip(.50*sc+.26*hs*smooth(.2,1.8,a)+.26*seams*smooth(.2,1.6,np.roll(a,300))+.09*a+.13*b-.02,0,1)
    src=smooth(.42,.6,ru)*1.; st=np.zeros(n); G=np.zeros((n,n)); lat=spec_noise(n,1.2,35,8,300)
    for pas in range(2):
        for j in range(n-1,-1,-1):   # let rust water run down the plate
            st=np.maximum(st*(1-.0036),src[j]*1.)*1.; sh=int(round(.55*lat[j,0])) if j%9==0 else 0; st=np.roll(st,sh) if sh else st; G[j]=st
            if j%5==0: st=st*.92+.04*(np.roll(st,1)+np.roll(st,-1))
    col=sum(w_*samp(spec_noise(1024,.9,40+i_,4,k_),x*1.+i_*.1,y*.035+.3) for i_,(w_,k_) in enumerate(((.7,60),(.6,200),(.4,500)))); G=np.clip(G*smooth(-.35,1.25,col)*(.6+.4*smooth(-1,1.2,spec_noise(n,1.1,36,30))),0,1); 
    sa=smooth(-.2,2.6,.75*np.roll(a,(500,900),(0,1))+.35*b+.6*samp(spec_noise(512,1.2,38,6),x*6,y*.6))**1.3; im=np.stack([ru,G**.8,sa,np.ones((n,n))],-1).astype(np.float32)
    i=bpy.data.images.new('mask',n,n,float_buffer=True,is_data=True); i.pixels.foreach_set(im.ravel()); i.update(); i.pack(); MASK['mask']=i; return im
# ---------- shapes ----------
PC=np.array([-.12,0,1.03]); BC=np.array([.70,-.62,.5]); LEAN=math.radians(6)
def plane_pts(U,V,D=0.):   # U,V metres from the panel middle; D out of the face
    y=np.sin(LEAN)*V-np.cos(LEAN)*D; z=np.cos(LEAN)*V+np.sin(LEAN)*D; return np.stack([PC[0]+U,PC[1]+y,PC[2]+z],-1)
def hs(q,U,V):
    M=maps(q); s=q['size']; h=height(M['h']); return samp(h,U/s,V/s)*q['amp']/ZOOM*ZOOM
def panel(mat,q,off=0.,ridge=None,n=None):
    n=n or (700 if q['amp']>.03 else 260 if q['amp'] else 2); a=np.linspace(-1,1,n); U,V=np.meshgrid(a,a); D=off+(hs(q,U/ZOOM,V/ZOOM)*ZOOM if q['amp'] else 0.)
    if ridge is not None: D=D+ridge(V)
    return mesh('panel',plane_pts(U,V,D),gridf(n,n),np.stack([U,V],-1)/ZOOM,mat)
def ballgrid(q=None,nt=420,np_=760,R=.5,ridge=None,rim=.985):
    th=np.linspace(1e-4,PI_*rim,nt)[:,None]; ph=np.linspace(0,2*PI_,np_)[None]; U=.5*th*np.cos(ph); V=.5*th*np.sin(ph); D=np.zeros_like(U)
    if q and q['amp']: D=hs(q,U/ZOOM,V/ZOOM)*ZOOM
    d=np.stack([np.sin(th)*np.cos(ph),-np.cos(th)*np.ones_like(ph),np.sin(th)*np.sin(ph)],-1)
    if ridge is not None: D=D+ridge(np.arcsin(np.clip(d[...,2],-1,1))*.5)
    return BC+d*(R+D)[...,None],U,V
PI_=np.pi
def ball(mat,q=None,**k):
    P,U,V=ballgrid(q,**k); return mesh('ball',P,gridf(*U.shape),np.stack([U,V],-1)/ZOOM,mat)
def tube(P,T,N,r,seg,u0=0.):
    """tube along points P with tangents T, normal N; uv u along, v round"""
    B=np.cross(T,N); a=np.linspace(0,2*PI_,seg+1); X=P[:,None]+r*(np.cos(a)[None,:,None]*N[:,None]+np.sin(a)[None,:,None]*B[:,None]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]+u0; U=np.repeat(L[:,None],seg+1,1); V=np.repeat((a*r)[None],len(P),0); return X,np.stack([U,V],-1)
def many(name,tubes,mat):
    PP,UU,FF=[],[],[]; k=0
    for X,uv in tubes: PP.append(X.reshape(-1,3)); UU.append(uv.reshape(-1,2)); FF.append(gridf(*X.shape[:2])+k); k+=X.shape[0]*X.shape[1]
    return mesh(name,np.concatenate(PP),np.concatenate(FF)[:,::-1],np.concatenate(UU),mat)
def rope(mat,q):
    D=.04*ZOOM; r=D/2*.98; tb=[]; rg=np.random.default_rng(2); nx=np.array([0,-1.,0])
    for i,x in enumerate(np.arange(-1+D/2,1,D)):
        v=np.linspace(-1,1,90); wob=.10*D*np.sin(v*3+rg.random()*6)+.05*D*rg.normal(); P=plane_pts(x+wob,v,r); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); N=nx-(T@nx)[:,None]*T; N/=np.linalg.norm(N,axis=1,keepdims=True); X,uv=tube(P,T,N,r,20,rg.random()); tb.append((X,uv/ZOOM))
    many('panel',tb,mat); tb=[]
    for k in np.arange(-PI_/2+D,PI_/2,D/.5):
        a=np.linspace(0,2*PI_,220); R=.5*math.cos(k); d=np.stack([np.cos(a),np.sin(a),0*a],-1); P=BC+d*(R)+np.array([0,0,.5*math.sin(k)]); T=np.stack([-np.sin(a),np.cos(a),0*a],-1); X,uv=tube(P,T,d,r,20,rg.random()); tb.append((X,uv/ZOOM))
    many('ball',tb,mat); mesh('core',*sph(BC,.47),mat=simple('core',(.02,.018,.015),.9)); mesh('back',plane_pts(*np.meshgrid([-1.,1.],[-1.,1.]),0.),gridf(2,2),mat=simple('bk',(.03,.028,.025),.9))
def sph(c,R,n=48):
    th=np.linspace(0,PI_,n)[:,None]; ph=np.linspace(0,2*PI_,2*n)[None]; P=c+R*np.stack([np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph),np.cos(th)*np.ones_like(ph)],-1); return P,gridf(n,2*n)[:,::-1]
def frond(rg,L,W):
    """one forked strap of wrack lying in its own flat plane: x along, y side. returns strips"""
    out=[]
    def go(p,a,l,w,dep,s0):
        n=9; t=np.linspace(0,1,n); ang=a+np.cumsum(rg.normal(size=n)*.13); c=p+np.cumsum(np.stack([np.cos(ang),np.sin(ang)],1)*l/n,0); wd=w*(1-.25*t)*(1+.12*np.sin(t*9+rg.random()*6)); 
        if dep==0: wd=wd*np.sqrt(np.clip(1.04-t**3,0,1))
        out.append((c,ang,wd,s0+t*(1-s0)*(1. if dep==0 else .4)))
        if dep: sp=rg.uniform(.22,.42); go(c[-1],ang[-1]+sp,l*rg.uniform(.7,1.),w*.85,dep-1,s0+.4*(1-s0)); go(c[-1],ang[-1]-sp,l*rg.uniform(.7,1.),w*.85,dep-1,s0+.4*(1-s0))
    go(np.zeros(2),0.,L*.27,W,3,0.); return out
WC=[]
def weed(mat,rock,wet):
    rk=JOBS['rock-A'][1]; panel(rock,rk); ball(rock,rk); rg=np.random.default_rng(5)
    if WC: mesh('weed',*WC[0],mat,True,WC[1]); return
    PP,FF,RR,AA,UU=[],[],[],[],[]; k=0; low=spec_noise(256,1.9,77,1,14)
    def add(org,down,side,nor,Lm):
        nonlocal k
        fr=frond(rg,Lm,rg.uniform(.0055,.0105)); a0=rg.normal()*.30; rn=rg.random(); lift=rg.uniform(.012,.05); cur=rg.normal()*.9
        for c,ang,wd,s in fr:
            x=c[:,0]*math.cos(a0)-c[:,1]*math.sin(a0); y=c[:,0]*math.sin(a0)+c[:,1]*math.cos(a0); q=ang+a0; n=len(x); nx,ny=-np.sin(q),np.cos(q); rad=np.hypot(x,y); tw=np.sin(rad*22+rn*9)*.4+cur*rad
            for e in (-1,0,1): 
                xx=x+nx*wd*e; yy=y+ny*wd*e; zz=lift*np.sin(np.clip(rad/Lm,0,1)*2.6)+tw*wd*e+.010+.0018*(e==0)+.008*rn+.010*np.sin(rad*35+rn*20); PP.append(org(xx,yy,zz)); AA.append(s); RR.append(np.full(n,rn)); UU.append(np.stack([xx,yy],-1)+rn)
            i=np.arange(n-1); 
            for e in (0,1): a=k+e*n; FF.append(np.stack([a+i,a+i+1,a+n+i+1,a+n+i],-1))
            k+=3*n
    M=9000
    h=lambda u,v:hs(rk,np.asarray(u)/ZOOM,np.asarray(v)/ZOOM)*ZOOM
    cnt=0; order=[]
    while cnt<1500:
        u,v=rg.uniform(-1,1,2)
        if samp(low,u/3+.5,v/3+.5)+.55*(-v)<rg.normal()*.25-.05: continue
        cnt+=1; add(lambda x,y,z,u=u,v=v: plane_pts(np.clip(u+y,-1.02,1.02),v-x,z+h(u+y,v-x)*.8+.01),0,0,0,rg.uniform(.35,.75))
    cnt=0
    while cnt<1000:
        th=np.arccos(rg.uniform(-.2,1)); ph=rg.uniform(0,2*PI_); u,v=.5*th*np.cos(ph),.5*th*np.sin(ph)
        if samp(low,u/2+.1,v/2+.2)+.9<rg.normal()*.4+.5*(v<-.35): continue
        cnt+=1
        def og(x,y,z,u=u,v=v):
            U=u+y; V=v-x; r=np.minimum(np.hypot(U,V),1.45); s=r/np.maximum(np.hypot(U,V),1e-6); U,V=U*s,V*s; t=r/.5; p=np.arctan2(V,U); d=np.stack([np.sin(t)*np.cos(p),-np.cos(t),np.sin(t)*np.sin(p)],-1); return BC+d*(.5+z+.8*h(U,V)+.01)[:,None]
        add(og,0,0,0,rg.uniform(.30,.60))
    WC[:]=[(np.concatenate(PP),np.concatenate(FF),np.concatenate(UU)),{'rnd':np.concatenate(RR),'along':np.concatenate(AA)}]; mesh('weed',*WC[0],mat,True,WC[1])
def build(q,wet):
    g=q.get('geo'); fl=simple('floor',(.022,.022,.022),.16 if wet else .55); mesh('floor',[[-30,-30,0],[30,-30,0],[30,30,0],[-30,30,0]],[[0,1,2,3]],mat=fl)
    if g=='rope': return rope(texmat(q,wet),q)
    if g=='net':
        m=texmat(q,wet); a=np.linspace(-1,1,60); U,V=np.meshgrid(a,a); sag=.05*np.sin(U*2.3+1)*np.cos(V*1.7)+.03*np.sin(U*5+V*3); mesh('panel',plane_pts(U,V,.10+sag),gridf(60,60),np.stack([U,V],-1)/ZOOM,m); mesh('back',plane_pts(*np.meshgrid([-1.,1.],[-1.,1.]),-.06),gridf(2,2),mat=simple('bk',(.010,.010,.010),.5 if wet else .8)); ball(m,None,R=.5); mesh('core',*sph(BC,.485),mat=simple('core',(.009,.009,.009),.5 if wet else .85)); return
    if g in('glass','lens'):
        m=ownmat(g,wet); 
        if g=='glass':
            panel(m,q,.10); panel(m,q,.10-.02).scale=(1,1,1); bk=simple('in',(.16,.13,.10),.6); mesh('back',plane_pts(*np.meshgrid([-1.,1.],[-1.,1.]),-.35),gridf(2,2),mat=bk)
            for y in(-.45,.35): box((-1,1),(y-.03,y+.03),(-.33,-.27),simple('bar',(.30,.27,.22),.5))
            fr=simple('fr',(.10,.10,.10),.45); [box(a,b,(-.36,.13),fr) for a,b in(((-1.04,-.98),(-1.04,1.04)),((.98,1.04),(-1.04,1.04)),((-1.04,1.04),(-1.04,-.98)),((-1.04,1.04),(.98,1.04)))]; ball(m)
        else:   # thick prism rings, as in a lighthouse lens
            p=.16; saw=lambda V:.075*(np.where(np.abs(V)<.24,.9*(1-(V/.24)**2)+.1,((np.sign(V)*(V)-.24)%p)/p*-1.+1.)); panel(m,q,.02,saw,n=900); panel(m,q,-.03); mesh('back',plane_pts(*np.meshgrid([-1.,1.],[-1.,1.]),-.40),gridf(2,2),mat=simple('in',(.035,.034,.032),.6)); br=simple('br',(.34,.33,.30),.5); [mesh('bar',plane_pts(np.array([x+sg*1.-.04,x+sg*1.+.04,x-sg*1.+.04,x-sg*1.-.04]),np.array([-1.,-1.,1.,1.]),np.full(4,-.31)),[[0,1,2,3]],mat=br,smoothf=False) for x in(-.5,0.,.5) for sg in(.5,-.5)]; [box((-1,1),(y-.03,y+.03),(-.36,-.30),br) for y in(-.5,.5)]; s2=lambda V:saw(V*2)*.55; ball(m,None,nt=900,np_=500,R=.46,ridge=s2)
        return
    if g=='weed': return weed(ownmat('weed',wet),texmat(JOBS['rock-A'][1],wet),wet)
    if g=='float':
        m=ownmat('float',wet); panel(m,q); ball(m); 
        for s in(1,): X=[]; a=np.linspace(0,2*PI_,40); c=BC+np.array([0,0,.56]); d=np.stack([np.cos(a),0*a,np.sin(a)],-1); T=np.stack([-np.sin(a),0*a,np.cos(a)],-1); X,uv=tube(c+d*.075,T,d,.034,16); many('ear',[(X,uv)],m)
        return
    if g in('brass','primer','steel'): m=ownmat(g,wet); panel(m,q); ball(m); return
    if g=='mix': makemasks() if not MASK or MASK['mask'].name not in bpy.data.images else None; m=hullmix(wet); panel(m,q); ball(m); return
    m=texmat(q,wet); panel(m,q); ball(m,q)
def box(u,v,d,mat):
    c=np.array([plane_pts(np.array(a),np.array(b),np.array(e)) for a in u for b in v for e in d]); mesh('box',c,[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]],mat=mat,smoothf=False)
# ---------- light ----------
def light(kind,name,pos,d,**k):
    l=bpy.data.lights.new(name,kind); [setattr(l,a,v) for a,v in k.items()]; o=bpy.data.objects.new(name,l); bpy.context.scene.collection.objects.link(o); o.matrix_world=Matrix.Translation(Vector(pos))@Vector(d).to_track_quat('-Z','Y').to_matrix().to_4x4(); return o
MOON=np.array([-.72,-.62,.36]); BEAM=np.array([-.88,-.50,.10])
def lights(k):
    for o in list(bpy.context.scene.objects):
        if o.type=='LIGHT' or o.name.startswith('gobo'): bpy.data.objects.remove(o)
    W=bpy.context.scene.world.node_tree; W.nodes.clear(); t=NT(W); g=t.n('TexCoord').outputs['Generated']; s=t.n('SeparateXYZ',{0:g}).outputs[2]; md=t.n('VectorMath',{0:g,1:tuple(MOON/np.linalg.norm(MOON))},operation='DOT_PRODUCT').outputs[1]
    cl=t.n('TexNoise',{'Vector':g,'Scale':2.2,'Detail':5.}).outputs[0]; glow=t.m('POWER',t.m('MAXIMUM',md,0.),14.); sky=t.m('MULTIPLY',t.rng(s,-.02,.35,.25,1.),t.rng(cl,.35,.7,.35,1.6)); e=t.m('ADD',t.m('MULTIPLY',sky,.034),t.m('MULTIPLY',glow,.22 if k=='moon' else .08)); t.n('OutputWorld',{0:t.n('Background',{0:(1.,.985,.96,1),1:e}).outputs[0]})
    if k=='moon': light('SUN','moon',(0,0,5),-MOON,energy=.85,angle=.0092,color=(1.,.975,.93))
    if k=='lamp': light('AREA','lamp',(1.75,-2.35,2.75),(-1.75,2.2,-1.75),energy=118,shape='DISK',size=.22,color=LAMP)
    if k=='beam':
        light('SUN','beam',(0,0,5),-BEAM,energy=4.4,angle=.02,color=(1,.965,.88)); d=BEAM/np.linalg.norm(BEAM); n=np.array([.50,-.88,0]); n/=np.linalg.norm(n); bk=simple('gobo',(0,0,0),1.)
        for a,b in((-9,-.2),(1.2,9)):
            c=d*9; P=[c+n*s+np.array([0,0,z]) for s,z in((a,-6),(b,-6),(b,8),(a,8))]; o=mesh('gobo',P,[[0,1,2,3]],mat=bk); o.visible_camera=o.visible_glossy=o.visible_diffuse=o.visible_transmission=False
def camera():
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S=bpy.context.scene; S.collection.objects.link(o); S.camera=o; c.sensor_width=36; c.lens=59; p=np.array([.07,-4.55,1.28]); d=np.array([.08,0,.985])-p; o.matrix_world=Matrix.Translation(Vector(p))@Vector(d).to_track_quat('-Z','Y').to_matrix().to_4x4()
def picture(job,q):
    t0=time.time(); pic=np.zeros((860,1290,3),np.float32); cw=[(0,429),(431,859),(861,1290)]; ch=[(0,429),(431,860)]
    for wet in(0,1):
        (unlock() if q.get('geo') in('weed','mix') or (HELD[0] and time.time()-HELD[0]>120) else None); MASK.clear(); setup(CELL,CELL,SPP); camera(); build(q,wet)
        for i,k in enumerate(('moon','lamp','beam')):
            if ONLY and f'{wet}{i}' not in ONLY: continue
            lights(k); a=render(TMP+f'cell{os.getpid()}.exr'); a=np.nan_to_num(a); bl=gblur(np.minimum(a,12),CELL*.012)*.02; a=tonemap(a*.985+bl,EV); x0,x1=cw[i]; y0,y1=ch[wet]; pic[y0:y1,x0:x1]=resize(a,x1-x0,y1-y0)
    fn=OD+job+('-close' if ZOOM>1 else '')+'.jpg'; writejpg(fn,pic); os.remove(TMP+f'cell{os.getpid()}.exr'); print(f'PIC {fn} {time.time()-t0:.0f}s',flush=True)
if __name__=='__main__':
    js=list(JOBS) if A['jobs']=='all' else [j for j in JOBS if JOBS[j][0] in CLOSE] if A['jobs']=='close' else A['jobs'].split(',')
    try:
        for j in js: picture(j,JOBS[j][1])
    finally: unlock()
