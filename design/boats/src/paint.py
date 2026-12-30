"""Old boat paint: colour, rust runs, chips, salt, dirt and wetness from masks. Shared by boats F and G. Coordinates are boat metres."""
import bpy,numpy as np
from stand import TEX,WORK
X0,X1,Z0,Z1=-13.,13.,-4.5,8.5; IW,IH=4096,2048; Y0,Y1=-13.,13.
def runs_image(name,sources,seed=1):
    """sources: list of (channel 0 starboard 1 port 2 front/back, across m, z m, length m, width m, strength). Paints wandering rust runs."""
    r=np.random.default_rng(seed); A=np.zeros((IH,IW,3),np.float32); pm=IW/(X1-X0); pz=IH/(Z1-Z0); cols=np.arange(IW)
    for ch,a,z,ln,wd,st in sources:
        n=max(4,int(ln*pz)); x=(a-X0)*pm; row=(z-Z0)*pz; w0=max(.7,wd*pm/2); wob=np.cumsum(r.normal(size=n))*.10; fl=np.interp(np.arange(n),np.arange(0,n+40,20),r.uniform(.55,1.1,len(np.arange(0,n+40,20))))
        for i in range(n):
            t=i/n; k=int(row-i)
            if k<0 or k>=IH: continue
            w=w0*(1-.65*t)+.5; c=x+wob[i]; lo,hi=int(max(0,c-7*w)),int(min(IW,c+7*w+1))
            if hi<=lo: continue
            q=((cols[lo:hi]-c)/w)**2; A[k,lo:hi,ch]=np.maximum(A[k,lo:hi,ch],st*fl[i]*(1-t)**.7*min(1,(i+2)/6)*(.72*np.exp(-q)+.34*np.exp(-q/9)))
    im=bpy.data.images.new(name,IW,IH,alpha=False); im.colorspace_settings.name='Non-Color'; P=np.ones((IH,IW,4),np.float32); P[...,:3]=np.clip(A,0,1); im.pixels.foreach_set(P.ravel()); im.filepath_raw=WORK+name+'.png'; im.file_format='PNG'; im.save(); im.source='FILE'; return im
def scatter(seed,ch,arange,zrange,n,ln=(.3,1.4),wd=(.01,.05),st=(.3,.9)):
    r=np.random.default_rng(seed); return [(ch,r.uniform(*arange),r.uniform(*zrange),r.uniform(*ln),r.uniform(*wd),r.uniform(*st)) for _ in range(n)]
class NT:
    def __init__(s,name):
        s.m=bpy.data.materials.get(name) or bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.t.nodes.clear(); s.out=s.n('OutputMaterial')
    def n(s,k,inp={},**kw):
        q=s.t.nodes.new('ShaderNode'+k)
        for a,b in kw.items(): setattr(q,a,b)
        for a,b in inp.items(): s.set(q.inputs[a],b)
        return q
    def set(s,sock,v):
        if hasattr(v,'node'): s.t.links.new(v,sock)
        else:
            if sock.type=='RGBA' and len(v)==3: v=(*v,1)
            sock.default_value=v
    def M(s,op,a,b=0.,c=0.,clamp=False): return s.n('Math',{0:a,1:b,2:c},operation=op,use_clamp=clamp).outputs[0]
    def add(s,a,b): return s.M('ADD',a,b)
    def mul(s,a,b): return s.M('MULTIPLY',a,b)
    def step(s,x,a,b): return s.n('MapRange',{0:x,1:a,2:b},interpolation_type='SMOOTHSTEP').outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        q=s.t.nodes.new('ShaderNodeMix'); q.data_type='RGBA'; q.blend_type=mode; s.set(q.inputs[0],f); s.set(q.inputs[6],a); s.set(q.inputs[7],b); return q.outputs[2]
    def lerp(s,f,a,b): return s.n('Mix',{0:f,2:a,3:b}).outputs[0]
    def noise(s,v,sc,det=4,ro=.55): return s.n('TexNoise',{'Vector':v,'Scale':sc,'Detail':det,'Roughness':ro}).outputs[0]
    def scale(s,v,xyz): return s.n('VectorMath',{0:v,1:xyz},operation='MULTIPLY').outputs[0]
    def img(s,path,v,sc=1.,box=True,col=True):
        im=bpy.data.images.load(path,check_existing=True)
        if not col: im.colorspace_settings.name='Non-Color'
        q=s.n('TexImage',{'Vector':s.scale(v,(sc,)*3)},image=im,projection='BOX' if box else 'FLAT')
        if box: q.projection_blend=.25
        return q.outputs[0]
    def done(s,sh): s.t.links.new(sh,s.out.inputs[0]); return s.m
def wet(t):
    g=bpy.data.node_groups.get('wetness')
    if not g:
        g=bpy.data.node_groups.new('wetness','ShaderNodeTree'); g.interface.new_socket('v',in_out='OUTPUT',socket_type='NodeSocketFloat'); v=g.nodes.new('ShaderNodeValue'); v.name='v'; v.outputs[0].default_value=0; o=g.nodes.new('NodeGroupOutput'); g.links.new(v.outputs[0],o.inputs[0])
    q=t.t.nodes.new('ShaderNodeGroup'); q.node_tree=g; return q.outputs[0]
RUNS=[None]
RUST=TEX+'rust_coarse_01/'; import os
def _f(d,*keys):
    for f in sorted(os.listdir(TEX+d)):
        if all(k.lower() in f.lower() for k in keys): return TEX+d+'/'+f
    raise SystemExit(f'no {keys} in {d}: {os.listdir(TEX+d)}')
def steel(name,base,rust=.45,runs=1.,salt=.5,rough=.42,plates=0.,bands=None,deck=False,uv=None,metal=0.,fade=.5,dirt=.6,edge=1.,wsalt=.06):
    """base colour; rust 0..1 amount of chips; runs strength of painted rust runs; bands: [(z,colour)...] colours from the keel up"""
    t=NT(name); O=t.n('TexCoord').outputs['Object']; sp=t.n('SeparateXYZ',{0:O}); x,y,z=sp.outputs; geo=t.n('NewGeometry')
    N=t.n('TexCoord').outputs['Normal']; ns=t.n('SeparateXYZ',{0:N}); nx,ny,nz=ns.outputs; W=wet(t)
    n1=t.noise(O,1.1,6,.6); n2=t.noise(O,6.5,8,.62); n3=t.noise(O,34,5,.6); nv=t.noise(t.scale(O,(5,5,.42)),1.6,6,.6)
    col=t.n('RGB').outputs[0]; col.node.outputs[0].default_value=(*base,1)
    if bands:
        zz=t.add(z,t.mul(t.add(n2,-.5),.02)); col=None
        for i,(zb,c) in enumerate(bands):
            col=(*c,1) if col is None else t.mix(t.step(zz,zb-.012,zb+.012),col,(*c,1))
    if uv: col=t.mix(1.,col,t.n('TexImage',image=uv).outputs[0],'MULTIPLY')
    # sun-faded patches and repainted squares of a slightly different age
    rp=t.n('TexVoronoi',{'Vector':t.scale(O,(.55,.55,.8)),'Scale':1.},distance='CHEBYCHEV').outputs[1]; rps=t.n('SeparateColor',{0:rp}).outputs[0]
    f=t.add(t.mul(t.step(n1,.35,.7),.55*fade),t.mul(t.step(rps,.72,.74),.30*fade)); fadec=t.mix(.5,col,(.55,.54,.50)); col=t.mix(t.mul(f,.34),col,fadec)
    # old paint layer under the top coat
    ch=t.add(t.mul(n2,.62),t.mul(n1,.38)); under=t.step(ch,.655-.09*rust,.665-.09*rust); col=t.mix(t.mul(under,.75),col,t.mix(.35,t.mix(.5,col,(.10,.05,.035)),(.12,.075,.05)))
    # rust: chips, worn edges, runs
    bev=t.n('Bevel',{0:.035},samples=6).outputs[0]; dp=t.n('VectorMath',{0:bev,1:geo.outputs['Normal']},operation='DOT_PRODUCT').outputs[1]; ed=t.step(t.M('SUBTRACT',1.,dp),.015,.16)
    chip=t.step(ch,.70-.13*rust,.725-.13*rust); ew=t.mul(ed,t.step(n2,.62-.22*rust*edge,.72-.18*rust*edge)); r=t.M('MAXIMUM',chip,ew)
    if deck: wear=t.step(t.add(t.mul(n1,.8),t.mul(n3,.25)),.60-.14*rust,.70-.10*rust); r=t.M('MAXIMUM',r,t.mul(wear,t.step(n3,.38,.6)))
    run=0.
    if runs and RUNS[0]:
        def lk(u,ch_):
            c=t.n('CombineXYZ',{0:t.mul(t.add(u,-X0),1/(X1-X0)),1:t.mul(t.add(z,-Z0),1/(Z1-Z0))}).outputs[0]; q=t.n('TexImage',{'Vector':c},image=RUNS[0],extension='CLIP'); return t.n('SeparateColor',{0:q.outputs[0]}).outputs[ch_]
        front=t.step(t.M('ABSOLUTE',nx),.70,.80); port=t.step(ny,-.02,.02); side=t.lerp(port,lk(x,0),lk(x,1)); run=t.lerp(front,side,lk(y,2)); run=t.mul(t.mul(run,runs),t.step(nz,.75,.45)); r=t.M('MAXIMUM',r,t.step(t.add(run,t.mul(t.add(n2,-.5),.5)),.62,.85))
    rc=t.img(_f('rust_coarse_01','diff'),O,.7); rc=t.mix(.45,rc,t.mix(n2,(.13,.045,.018),(.42,.17,.055))); 
    if runs and RUNS[0]: col=t.mix(t.M('MINIMUM',t.mul(run,1.05),.92),col,t.mix(n2,(.30,.115,.032),(.16,.052,.018)))
    # halo of stain round chips
    halo=t.step(ch,.60-.13*rust,.74-.13*rust); col=t.mix(t.mul(halo,.30*min(1,rust*2)),col,(.34,.17,.075)); col=t.mix(r,col,rc)
    ao=t.n('AmbientOcclusion',{'Distance':.45},samples=6).outputs[1]; dm=t.add(t.mul(t.step(ao,.92,.35),.75),t.mul(t.step(nv,.52,.72),.38)); dm=t.mul(dm,dirt); col=t.mix(t.M('MINIMUM',dm,.85),col,t.mix(.80,col,(.045,.038,.028)))
    sl=t.mul(t.mul(t.step(t.add(t.mul(nv,.5),t.mul(n2,.5)),.40,.75),t.step(n1,.42,.70)),t.mul(t.lerp(W,.34,wsalt),salt)); col=t.mix(sl,col,(.60,.60,.57))
    # wet: porous rust and dirt go darker, all go smoother
    por=t.M('MAXIMUM',r,t.mul(dm,.6)); col=t.mix(t.mul(W,t.add(.18,t.mul(por,.45))),col,(.0,.0,.0))
    rr=t.add(t.lerp(r,t.add(rough-.08,t.mul(n2,.2)),.86),t.mul(sl,.2)); film=t.step(t.add(t.mul(nv,.7),t.mul(n1,.3)),.38,.62); rr=t.lerp(t.mul(W,t.lerp(film,.72,.94)),rr,.10); 
    # small shapes: paint edge, rust grain, dents between frames, plate welds, drops
    h=t.add(t.mul(r,t.add(-.0015,t.mul(n3,.005))),t.mul(under,-.0006)); h=t.add(h,t.mul(n3,.0006))
    if plates:
        fr=t.M('ABSOLUTE',t.M('SINE',t.mul(x,np.pi/.55))); dn=t.noise(t.scale(O,(1.8,1.8,.75)),1.,2); h=t.add(h,t.mul(t.mul(t.M('POWER',fr,3.),t.step(dn,.40,.72)),-.0055*plates)); h=t.add(h,t.mul(dn,.016*plates))
        for q,per in((x,3.3),(z,1.45)): e=t.M('ABSOLUTE',t.M('SUBTRACT',t.M('FRACT',t.mul(q,1/per)),.5)); h=t.add(h,t.mul(t.step(e,.012/per,.002/per),.006*plates))
    if deck: tp=t.M('MULTIPLY',t.M('SINE',t.mul(t.add(x,y),70.)),t.M('SINE',t.mul(t.M('SUBTRACT',x,y),70.))); h=t.add(h,t.mul(t.step(tp,.3,.8),.0014))
    dr=t.step(t.n('TexVoronoi',{'Vector':O,'Scale':38.}).outputs[0],.34,.12); h=t.add(h,t.mul(t.mul(dr,W),.0022))
    bp=t.n('Bump',{'Height':h,'Distance':1.,'Strength':1.}).outputs[0]
    b=t.n('BsdfPrincipled',{'Base Color':col,'Roughness':rr,'Metallic':t.mul(t.M('SUBTRACT',1.,r),metal) if metal else 0.,'Normal':bp,'Coat Weight':t.mul(W,.5),'Coat Roughness':.07,'Coat IOR':1.33}); return t.done(b.outputs[0])
def plain(name,col,rough=.5,metal=0.,emit=None,noise_=.25,wetd=.35,sss=0):
    t=NT(name); O=t.n('TexCoord').outputs['Object']; W=wet(t); n=t.noise(O,9,6,.6); c=t.mix(t.mul(t.step(n,.4,.75),noise_),(*col,1),tuple(.35*v for v in col)+(1,)); c=t.mix(t.mul(W,wetd),c,(0,0,0)); i={'Base Color':c,'Roughness':t.lerp(W,rough,min(rough,.16)),'Metallic':metal,'Normal':t.n('Bump',{'Height':t.noise(O,60,3),'Distance':.0015}).outputs[0]}
    if emit: i.update({'Emission Color':(*emit[0],1),'Emission Strength':emit[1]})
    return t.done(t.n('BsdfPrincipled',i).outputs[0])
def pic(name,folder,sc,tint=(1,1,1),rough=.8,uv=False,bump=1.,wetd=.45,alpha=False):
    """picture-based material: rope, net, rubber, wood"""
    t=NT(name); O=t.n('UVMap').outputs[0] if uv else t.n('TexCoord').outputs['Object']; W=wet(t); d=folder
    def g(*k):
        try: return _f(d,*k)
        except SystemExit: return None
    c=t.img(g('color') or g('diff'),O,sc,not uv); c=t.mix(1.,c,(*tint,1),'MULTIPLY') if not g('opacity') else t.mix(t.mul(t.step(t.img(g('opacity'),O,sc,not uv,False),.15,.6),t.add(.55,t.mul(t.noise(O,14.,5),.9))),tuple(.10*v for v in tint)+(1,),(*tint,1)); c=t.mix(t.mul(W,wetd),c,(0,0,0)); hp=g('displacement') or g('disp'); i={'Base Color':c,'Roughness':t.lerp(W,rough,.28)}
    if hp: i['Normal']=t.n('Bump',{'Height':t.img(hp,O,sc,not uv,False),'Distance':.012*bump}).outputs[0]
    if alpha and g('opacity'): i['Alpha']=t.img(g('opacity'),O,sc,not uv,False)
    return t.done(t.n('BsdfPrincipled',i).outputs[0])
def glass(name='glass',tint=(.86,.93,.90)):
    t=NT(name); O=t.n('TexCoord').outputs['Object']; W=wet(t); dr=t.step(t.n('TexVoronoi',{'Vector':t.scale(O,(1,1,.75)),'Scale':52.}).outputs[0],.36,.08); nv=t.noise(t.scale(O,(9,9,.8)),1.6,5); h=t.add(t.mul(dr,.004),t.mul(t.step(nv,.5,.62),.003)); bp=t.n('Bump',{'Height':t.mul(h,W),'Distance':1.}).outputs[0]
    fr=t.n('Fresnel',{'IOR':1.5,'Normal':bp}).outputs[0]; dirt=t.mul(t.step(t.noise(O,3.,6),.45,.8),.16); a=t.n('MixShader',{0:fr,1:t.n('BsdfTransparent',{0:tint}).outputs[0],2:t.n('BsdfGlossy',{'Roughness':.03,'Normal':bp}).outputs[0]}).outputs[0]
    rf=t.n('BsdfRefraction',{'Roughness':.0,'IOR':1.33,'Normal':bp}).outputs[0]; a=t.n('MixShader',{0:t.mul(t.mul(dr,W),.55),1:a,2:rf}).outputs[0]
    return t.done(t.n('MixShader',{0:dirt,1:a,2:t.n('BsdfDiffuse',{0:(.4,.4,.37)}).outputs[0]}).outputs[0])
def bulb(name,col,st): t=NT(name); return t.done(t.n('Emission',{0:col,1:st}).outputs[0])
