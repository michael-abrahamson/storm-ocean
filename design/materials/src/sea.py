"""blender -b --python sea.py -- jobs=water-A,foam-B,spray-C scale=1 spp=96 out=folder
One long steep crest about 17 m away, seen from the rail 3.3 m up. Same camera and lights in all nine pictures: two warm boat lamps out of frame,
a weak moon ahead 20 degrees high, dim cloud light from behind the viewer, and the lighthouse beam. Spray is many moving points added after the render."""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]); SC=float(A.get('scale',1)); SPP=int(A.get('spp',64)); OD=A.get('out',TMP+'test/'); os.makedirs(OD,exist_ok=True)
W,H=int(645*SC)*2,int(270*SC)*2; f4=np.float32; PI=np.pi; AMB=np.array([1.,.765,.56]); EV=float(A.get('ev',.25))   # 2700 K lamps seen by a camera balanced for them, as in the chosen look
WD=np.array([-.714,-.70]); WP=np.array([.70,-.714])   # the one wind, for foam streaks, mist and drops: from the right, towards us
MW=np.array([-.17,-.9854]); MP=np.array([.9854,-.17])   # the big wave comes almost straight at us, so its crest runs across the frame
POS=np.array([0,0,3.3]); AIM=np.array([.6,14.,1.45]); LENS=34
LP=[np.array([-6.5,5.5,6.]),np.array([4.5,-3.,6.5])]; LW=[9500.,4200.]; MD=np.array([.22,.915,.342]); MD/=np.linalg.norm(MD); BD=np.array([.62,.78,.16]); BD/=np.linalg.norm(BD); BE,ME=3.2,1.5; SW3=np.r_[WD,0]
fw=AIM-POS; fw/=np.linalg.norm(fw); rt=np.cross(fw,[0,0,1.]); rt/=np.linalg.norm(rt); up=np.cross(rt,fw); RM=np.stack([rt,up,-fw],1); CAM=Cam(POS,RM,LENS,W,H)
NO={}
def nz(k,*a):
    if k not in NO: NO[k]=spec_noise(*a)
    return NO[k]
def beamslot(P): # soft edged stripe of beam light, 0..1
    n=np.array([BD[1],-BD[0],0]); n/=np.linalg.norm(n[:2]); s=P@n; return smooth(1.2,2.4,s)*smooth(9.5,7.5,s)
# ---------- sea shape ----------
T1=Tile(83,1024,[(206.8,1.35,4.6,3),(235,.5,3.6,2)],5,.55,40,1.15); T2=Tile(11.3,512,[(206.8,.21,1.2,1.2),(240,.10,.8,1)],6,.14,1.6,1.0); T3=Tile(27.7,512,[(206.8,.40,2.1,1.6),(250,.24,1.8,1.)],15,.30,7,1.2); a1=T1.at(3.); a2=T2.at(1.); a3=T3.at(2.)
def surf(x,y):
    """rest position -> moved position, crest strength (0..1), phase of the main wave"""
    al=x*WD[0]+y*WD[1]; ac=x*WP[0]+y*WP[1]; u,v=x/83,y/83; z=samp(a1[0],u,v); dx=samp(a1[1],u,v); dy=samp(a1[2],u,v); u,v=x/11.3+.3,y/11.3; q=.65+.35*samp(nz('low',256,2.2,4,1,12),x/40,y/40); z=z+samp(a2[0],u,v)*q; dx=dx+samp(a2[1],u,v)*q*.55; dy=dy+samp(a2[2],u,v)*q*.55
    u,v=x/27.7+.1,y/27.7+.6; q3=q*1.25; z=z+samp(a3[0],u,v)*q3; dx=dx+samp(a3[1],u,v)*q3*.7; dy=dy+samp(a3[2],u,v)*q3*.7
    L=28.; k=2*PI/L; am_=x*MW[0]+y*MW[1]; cm=x*MP[0]+y*MP[1]; wob=.42*samp(nz('low2',256,2.2,5,1,12),x/90+.2,y/90)+.13*samp(nz('sm1',256,2.0,81,3,14),cm/60,am_/120); th=k*(am_+16.5)+wob; env=1.06+.26*np.exp(-((cm+.5)/12.)**2); A_=1.58*env*(1+.13*samp(nz('sm2',256,1.9,82,2,14),cm/60,am_/120)); c=np.cos(th); s=np.sin(th); cp=np.clip(c,0,1)
    lip=smooth(1.35,2.0,A_)*(1+.28*samp(nz('sm3',256,1.7,83,3,24),cm/50,cm*0+.3)); hz=-np.minimum(A_,.80/k)*s*1.05+.40*A_*cp**4+3.2*lip*cp**14   # the top runs ahead of the foot and just folds over
    calm=1-.42*smooth(.25,.95,c)*smooth(1.,1.8,A_); z,dx,dy=z*calm,dx*calm,dy*calm   # small chop eases off where the lip stretches
    z=z+A_*(c+.36*np.cos(2*th)+.17*np.cos(3*th)+.08*np.cos(4*th))-.42*lip*np.exp(-(((th+PI)%(2*PI)-PI-.27)/.13)**2); dx=dx+hz*MW[0]; dy=dy+hz*MW[1]; return x+dx,y+dy,z,cp**6*smooth(.9,1.8,A_),(th+PI)%(2*PI)-PI,A_
# ---------- foam pictures: webs of holes in holes, carried and stretched by a swirling flow; never thresholded noise ----------
FL=32.   # metres covered by the foam picture
def worley(u,v,seed):
    r=np.random.default_rng(seed); N_=256; ox,oy,rr=r.random((N_,N_)),r.random((N_,N_)),r.random((N_,N_)); i=np.floor(u).astype(np.int32); j=np.floor(v).astype(np.int32); f1=np.full(u.shape,9.,f4); f2=f1.copy(); id_=np.zeros(u.shape,f4)
    for dj in(-1,0,1):
        for di in(-1,0,1):
            a,b=(i+di)&255,(j+dj)&255; w=.55*rr[b,a]; d=np.sqrt((i+di+ox[b,a]-u)**2+(j+dj+oy[b,a]-v)**2)-w*.5; m=d<f1; f2=np.where(m,f1,np.minimum(f2,d)); id_=np.where(m,rr[b,a],id_); f1=np.where(m,d,f1)
    return (f2-f1).astype(f4),id_.astype(f4)
def carry(x,y,amp,steps=10,sd=0):
    """follow a swirling flow backwards, so round holes become stretched and curled"""
    p=nz(f'psi{sd}',1024,2.25,50+sd,2,60); gy=(np.roll(p,-1,0)-np.roll(p,1,0))*8; gx=(np.roll(p,-1,1)-np.roll(p,1,1))*8
    for i in range(steps): u,v=x/FL,y/FL; x,y=x+amp*samp(gy,u,v),y-amp*samp(gx,u,v)
    return x,y
def web(x,y,cell,dens,seed,st=1.):
    f,i=worley(x/cell/st+71,y/cell+37,seed); w=np.clip(dens*1.25-.12+.25*(i-.5),0,1.3); return smooth(w+.10,w-.10,f),f
def thr(x,y,cell,seed,st,w):
    """soft threads along the edges of cells, w = thread width as a part of the cell"""
    f,_=worley(x/cell/st+71,y/cell+37,seed); return np.exp(-(np.maximum(f,0)/w)**1.25)
def foampic(kind,n):
    """opacity (many levels, soft edges) and height, in the frame x=along wind, y=across wind, metres, centred"""
    g=(np.arange(n)+.5)/n*FL; X,Y=np.meshgrid(g.astype(f4),g.astype(f4)); S1=lambda k,u,v:samp(nz(*k),u,v); F=('f1',1024,1.7,1); R=('f3',1024,1.2,3); un=lambda *a:1-np.prod([1-q for q in a],0)
    sp=.5+.5*np.tanh(1.1*S1(('sp',2048,1.0,70,20),X/FL,Y/FL)); md=.5+.5*np.tanh(1.2*S1(('md',1024,1.3,71,5,120),X/FL,Y/FL*1.0))
    if kind=='lace':
        x,y=carry(X,Y,.060,16,1); d=smooth(-.7,1.8,.85*S1(F,x/46,y/27)+.55*S1(R,x/40+.3,y/19)); t4=thr(x,y,.075,5,1.3,.16+.30*d)
        t0=thr(x,y,3.1,8,2.2,.020+.035*d)*smooth(.30,.85,md*.6+sp*.5); t1=thr(x,y,1.25,1,1.9,.035+.09*d)*smooth(.15,.8,d+.45*md)*(.35+.65*sp); t2=thr(x,y,.46,2,1.7,.05+.15*d)*smooth(.25,.95,d+.35*md); t3=thr(x,y,.17,3,1.4,.08+.24*d)*smooth(.45,1.05,d+.3*md)
        m=un(.90*t0*(.35+.65*t4),.88*t1*(.30+.70*t4),.72*t2*(.30+.70*t4),.55*t3*(.45+.55*t4),.24*smooth(.35,.9,d)*(.3+.7*sp)); m=m*(.40+.60*smooth(.15,.75,sp*.6+md*.4)); h=m
    if kind=='streak':
        x,y=carry(X,Y,.026,12,2); y=y+.45*samp(nz('low',256,2.2,4,1,12),x/64,y/40); band=np.zeros_like(X); rr=np.random.default_rng(8)
        for i in range(120):   # long lines of foam that start, fray and stop
            y0=rr.uniform(0,FL); w=np.exp(rr.normal(-3.0,.85)); x0,l=rr.uniform(0,FL),rr.uniform(5,30); k=np.where(np.abs((g-y0+FL/2)%FL-FL/2)<3.)[0]; xk,yk=x[k],y[k]; dy=(yk-y0-.4*np.sin(xk/5+i)+FL/2)%FL-FL/2; dx=(xk-x0+FL/2)%FL-FL/2; wv=w*(1+.6*samp(nz(*F),xk/22+i*.17,yk*0+i*.31)); band[k]=un(band[k],np.exp(-np.abs(dy/np.maximum(wv,.02))**1.3)*smooth(l/2,l/6,np.abs(dx))*rr.uniform(.25,1.))   # only the rows near this line
        fib=.5+.5*np.tanh(1.3*samp(nz('fib',2048,1.05,21,6),x/70,y/3.2)); fib2=samp(nz('fib2',2048,.95,22,20),x/60,y/4.); t4=thr(x,y,.075,5,2.4,.35); t3=thr(x,y,.28,4,4.,.22); m=band*(.18+.82*fib)*(.30+.70*un(t4,.7*t3))*(.45+.55*md); m=un(m,.34*smooth(.5,2.2,fib2)*smooth(.35,.8,fib)*(.4+.6*t4),.5*thr(x,y,1.9,6,5.,.025)*fib*t4); h=m
    if kind=='fresh':
        x,y=carry(X,Y,.050,12,3); w1=.5+.5*np.tanh(S1(F,x/22,y/20)); m=.20+.34*thr(x,y,.62,9,1.8,.30)+.22*thr(x,y,.20,10,1.4,.34)+.16*thr(x,y,.065,11,1.1,.4)+.22*(w1-.5)+.22*(sp-.5); h=np.zeros_like(X)
        for i,(lo,am_) in enumerate(((9,.60),(28,.34),(85,.20),(230,.12))): h+=am_*(1-np.minimum(np.abs(samp(nz(f'b{i}n',2048,1.0,61+i,lo,lo*2.6),x/FL,y/FL))*.9,1.6))
    return np.clip(m,0,1).astype(f4),h.astype(f4)
def imgn(name,a):
    n=a.shape[0]; e=np.ones((n,a.shape[1],4),f4); e[...,:a.shape[2]]=a; i=bpy.data.images.new(name,a.shape[1],n,float_buffer=True,is_data=True); i.pixels.foreach_set(e.ravel()); i.update(); i.pack(); return i
PICS={}
def getpic(k):
    n=3072 if SC>=.7 else 2048; fn=f'{TMP}foamv3-{k}-{n}.npz'
    if k not in PICS:
        if not os.path.exists(fn) or A.get('fresh'): m,h=foampic(k,n); np.savez(fn,m=m,h=h)
        z=np.load(fn); PICS[k]=(z['m'],z['h'])
    return PICS[k]
# ---------- water look ----------
WATER={'A':dict(body=(.0016,.0020,.0020),thin=(.012,.020,.018),k=.30,milk=0.,rough=.022),
       'B':dict(body=(.0022,.0042,.0036),thin=(.075,.120,.095),k=.95,milk=0.,rough=.035),
       'C':dict(body=(.0050,.0072,.0078),thin=(.060,.090,.080),k=.6,milk=1.,rough=.07)}
def watermat(w,foams):
    m,t=newmat('sea'); q=WATER[w]; at=lambda k:t.n('Attribute',attribute_name=k).outputs[2]; uv=t.n('UVMap').outputs[0]; geo=t.n('TexCoord').outputs['Object']
    st=t.n('Mapping',{0:uv,3:(1.,.55,1.)}).outputs[0]; rip=t.m('ADD',t.m('MULTIPLY',.45,t.n('TexNoise',{'Vector':st,'Scale':8.*FL,'Detail':5.,'Roughness':.66}).outputs[0]),t.m('MULTIPLY',t.n('TexNoise',{'Vector':st,'Scale':2.6*FL,'Detail':3.}).outputs[0],1.6)); N=t.n('Bump',{'Strength':1.,'Distance':.030,'Height':rip}).outputs[0]
    body=q['body']; mk=None
    if q['milk']:   # clouds of bubbles hanging under the surface
        c1=t.n('TexNoise',{'Vector':t.n('Mapping',{0:uv,3:(1.,1.9,1.)}).outputs[0],'Scale':.35*FL,'Detail':7.,'Roughness':.6,'Distortion':1.1}).outputs[0]; mk=t.m('MULTIPLY',at('air'),t.rng(c1,.30,.70,.35,1.)); body=t.mix(mk,q['body'],(.024,.033,.039))
    pb=t.n('BsdfPrincipled',{'Roughness':q['rough'],'IOR':1.333,'Normal':N}); t.put(pb.inputs['Base Color'],body); tl=t.n('BsdfTranslucent',{0:(*q['thin'],1)}); th=t.m('MULTIPLY',at('thin'),q['k']); fr=t.n('Fresnel',{'IOR':1.333,'Normal':N}).outputs[0]
    o=t.n('MixShader',{0:t.m('MULTIPLY',th,t.m('SUBTRACT',1.,fr)),1:pb.outputs[0],2:tl.outputs[0]}).outputs[0]
    for i,k in enumerate(foams):
        im=t.n('TexImage',{0:uv},image=IM[k],interpolation='Cubic'); s=t.n('SeparateColor',{0:im.outputs[0]}); am=at('f_'+k); bub=t.n('TexVoronoi',{'Vector':uv,'Scale':40.*FL,'Randomness':1.}).outputs[0]
        # the web gets thinner and then breaks as the amount falls
        cov=t.m('MULTIPLY',t.m('SUBTRACT',s.outputs[0],t.m('MAXIMUM',t.m('SUBTRACT',1.04,am),.03)),t.m('MULTIPLY',t.m('MAXIMUM',am,1.),1.35),clamp=True); fine=t.m('SUBTRACT',1.,t.m('MULTIPLY',t.rng(bub,.25,.6),t.m('SUBTRACT',.75,t.m('MULTIPLY',cov,.5)))); cov=t.m('MULTIPLY',cov,t.m('MAXIMUM',fine,t.rng(cov,.8,1.)),clamp=True)
        hh=t.m('ADD',t.m('MULTIPLY',s.outputs[1],1.),t.m('MULTIPLY',bub,-.10)); Nf=t.n('Bump',{'Strength':1.,'Distance':.024 if k=='fresh' else .012,'Height':hh}).outputs[0]
        fo=t.n('BsdfPrincipled',{'Base Color':(.80,.82,.82,1),'Roughness':.55,'Normal':Nf,'Subsurface Weight':0.}); tr=t.n('BsdfTranslucent',{0:(.66,.70,.69,1)}); fm=t.n('MixShader',{0:.25,1:fo.outputs[0],2:tr.outputs[0]}).outputs[0]; o=t.n('MixShader',{0:cov,1:o,2:fm}).outputs[0]
    t.n('OutputMaterial',{0:o}); return m
IM={}
def scene(job):
    kind,l=job.split('-'); S=setup(W,H,SPP,5); S.render.film_transparent=False
    im=S.render.image_settings
    try: im.media_type='MULTI_LAYER_IMAGE'
    except Exception: pass
    im.file_format='OPEN_EXR_MULTILAYER'; im.color_depth='32'
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); S.camera=o; c.sensor_width=36; c.lens=LENS; mw=np.eye(4); mw[:3,:3]=RM; mw[:3,3]=POS; o.matrix_world=Matrix(mw.tolist())
    ha=math.atan(18/LENS)+.16; fa=math.atan2(fw[1],fw[0]); na,nr=1050,1890; an=np.linspace(fa+ha,fa-ha,na); rl=np.linspace(math.log(1.6),math.log(900),6000); rw=np.cumsum(1+3.*np.exp(-((np.exp(rl)-15.5)/4.5)**2)); r=np.exp(np.interp(np.linspace(rw[0],rw[-1],nr),rw,rl)); RR,AA=np.meshgrid(r,an,indexing='ij'); X=RR*np.cos(AA); Y=RR*np.sin(AA); x,y,z,cr,th,am=surf(X,Y); far=smooth(200,60,RR); z=z*(.35+.65*far)
    al=X*WD[0]+Y*WD[1]; ac=X*WP[0]+Y*WP[1]; uv=np.stack([al/FL+.5,ac/FL+.5],-1)
    # how much water the lamp and beam light must cross to come out here
    thin=np.zeros_like(z)
    for LD in ('l','b'):
        t_=np.full(z.shape,4.,f4); done=np.zeros(z.shape,bool)
        for s in (.04,.08,.14,.22,.32,.45,.6,.8,1.05,1.4,1.9,2.5):
            d=np.broadcast_to(MD if LD=='l' else BD,(*z.shape,3)); d=d/np.linalg.norm(d,axis=-1,keepdims=True); d2=d*.75+np.array([0,0,.10]); zz=surf(X+d2[...,0]*s,Y+d2[...,1]*s)[2]; out=(zz<z+d2[...,2]*s-.01)&~done; t_[out]=s; done|=out
        thin=np.maximum(thin,np.exp(-t_/.42)*(t_>.05))
    thin=thin*smooth(.45,1.15,z/np.maximum(am,.4))*np.exp(-(th/.55)**2)*smooth(1.,1.8,am); thin=gblur(thin,5*max(SC,.6))
    face=np.exp(-((th+.55)/.75)**2); back=np.exp(-((th-.55)/.6)**2); top=np.exp(-(th/.22)**2)*smooth(1.0,2.0,am); lw=samp(nz('low',256,2.2,4,1,12),al/60,ac/60); pat=samp(nz('f1',1024,1.7,1),al/70+.3,ac/34)
    fam={'water':[('lace',.62+.10*pat+.34*top)],
         'foam-A':[('lace',1.0+.13*pat+.20*top)],
         'foam-B':[('streak',.68+.14*lw+.16*np.clip(samp(nz('f3',1024,1.2,3),al/26,ac/9+.4),-1.6,1.6)),('lace',.50+.45*top)],
         'foam-C':[('lace',.80+.10*pat+.34*np.exp(-((th-.6)/.8)**2)*smooth(.9,1.8,am)),('fresh',None)],
         'spray':[('lace',.80+.12*pat+.36*top)]}[job if kind=='foam' else kind]
    at={'crest':cr,'thin':thin,'air':np.clip(np.exp(-(np.minimum(th,0)/.45)**2)*np.exp(-(np.maximum(th,0)/.38)**2)*smooth(.9,1.9,am)*(1+.12*pat),0,1)}
    for i,(k,a) in enumerate(fam):
        if k=='fresh':   # water tumbling down the front of the crest and a trail left behind it
            n1=samp(nz('f1',1024,1.7,1),al/24,ac/24); n2=samp(nz('f3',1024,1.2,3),al/16,ac/11); bk=smooth(-.55,.75,samp(nz('f1',1024,1.7,1),ac/26+.4,ac*0+.2)+.35*n2+.25); reach=(.24+.66*bk+.20*n2)   # how far the white water has tumbled down the face
            fr=smooth(1.15,.15,th/np.maximum(reach,.05))*smooth(-.24,-.04,th)*smooth(1.1,1.8,am); a=fr*(1.28+.20*n1)*(.60+.40*bk); lump=smooth(.35,1.,a)
            p=getpic('fresh'); h=samp(gblur(p[1],4*p[1].shape[0]/4096),uv[...,0],uv[...,1]); d=lump*(.02+.24*np.clip(h-.35,0,1.2)); x=x+.75*MW[0]*d; y=y+.75*MW[1]*d; z=z+.75*d
        fam[i]=(k,np.clip(a,0,1.3)*smooth(260,70,RR)); at['f_'+k]=fam[i][1]
    for k,_ in fam: m_,h_=getpic(k); h_=gblur(h_,3*h_.shape[0]/4096) if k=='fresh' else h_; IM[k]=imgn(k,np.stack([m_,h_],-1))
    w=l if kind=='water' else 'B'; P=np.stack([x,y,z],-1); mesh('sea',P,gridf(nr,na),uv,watermat(w,[k for k,_ in fam]),True,at)
    # lights
    def lt(ty,pos,d,**k):
        q=bpy.data.lights.new(ty,ty); [setattr(q,a_,v) for a_,v in k.items()]; o=bpy.data.objects.new(ty,q); S.collection.objects.link(o); o.matrix_world=Matrix.Translation(Vector(pos))@Vector(d).to_track_quat('-Z','Y').to_matrix().to_4x4()
    for p,wt in zip(LP,LW): lt('POINT',p,(0,0,-1),energy=wt,shadow_soft_size=.16,color=tuple(AMB))
    lt('SUN',(0,0,50),-MD,energy=ME,angle=.03,color=(1,.98,.94))
    n=np.array([BD[1],-BD[0],0]); n/=np.linalg.norm(n); bk,t=newmat('gobo'); t.n('OutputMaterial',{0:t.n('BsdfDiffuse',{0:(0,0,0,1)}).outputs[0]}); lt('SUN',(0,0,50),-BD,energy=BE,angle=.012,color=(1,.965,.88))
    for a,b in((-300,1.8),(8.5,300)):
        c_=BD*90; o=mesh('gobo',[c_+n*s+np.array([0,0,z_]) for s,z_ in((a,-80),(b,-80),(b,80),(a,80))],[[0,1,2,3]],mat=bk); o.visible_camera=o.visible_glossy=o.visible_diffuse=o.visible_transmission=False
    # moon light must not be blocked by the slot: it comes from elsewhere, so nothing to do. Sky: dark cloud, faint glow by the moon and at the horizon
    t=NT(S.world.node_tree); t.t.nodes.clear(); g=t.n('TexCoord').outputs['Generated']; sz=t.n('SeparateXYZ',{0:g}).outputs[2]; md=t.n('VectorMath',{0:g,1:tuple(MD)},operation='DOT_PRODUCT').outputs[1]; cl=t.n('TexNoise',{'Vector':t.n('Mapping',{0:g,3:(1,1,3.2)}).outputs[0],'Scale':2.6,'Detail':8.,'Distortion':.5}).outputs[0]
    e=t.m('ADD',t.m('MULTIPLY',t.rng(cl,.34,.70,.35,1.7),t.m('ADD',.014,t.m('MULTIPLY',t.rng(sz,.30,-.02),.008))),t.m('MULTIPLY',t.m('POWER',t.m('MAXIMUM',md,0.),22.),t.m('MULTIPLY',cl,.5))); bh=t.n('VectorMath',{0:g,1:(-.33,-.55,.77)},operation='DOT_PRODUCT').outputs[1]; e=t.m('ADD',e,t.m('MULTIPLY',t.rng(bh,-.1,1.),t.rng(cl,.36,.66,  .08,.80)))   # moonlit cloud behind the viewer: gives the wave faces their dim grey sheen
    e=t.m('MULTIPLY',e,t.rng(sz,-.05,-.005))
    t.n('OutputWorld',{0:t.n('Background',{0:(1,.99,.97,1),1:e}).outputs[0]})
    return kind,l,dict(X=X,Y=Y,x=x,y=y,z=z,th=th,am=am,cr=cr,al=al,ac=ac)
def shoot():
    S=bpy.context.scene; fn=TMP+f'sea{os.getpid()}.exr'; S.render.filepath=fn; lock(); bpy.ops.render.render(write_still=True); ii=oiio.ImageInput.open(fn); ch={}; k=0
    while ii.seek_subimage(k,0):
        sp=ii.spec(); q=np.asarray(ii.read_image(k,0,0,sp.nchannels,'float')).reshape(H,W,-1); [ch.__setitem__(n.split('.',1)[1],q[...,i]) for i,n in enumerate(sp.channelnames)]; k+=1
    ii.close(); return np.nan_to_num(np.stack([ch['Combined.'+c] for c in 'RGB'],-1)).astype(f4),ch['Depth.Z']
# ---------- spray ----------
def lit(P):
    """light scattered to the eye by drops at P: they glow most when the light is behind them"""
    v=P-POS; v=v/np.linalg.norm(v,axis=1,keepdims=True); ph=lambda c,g=.70:(1-g*g)/(1+g*g-2*g*c)**1.5*.42+.22; out=np.zeros((len(P),3))+.010
    for p,w in zip(LP,LW): d=P-p; r2=(d**2).sum(1); out+=(w/(39.5*(r2+1.))*ph(np.einsum('ij,ij->i',d,v)/np.sqrt(r2)))[:,None]*AMB
    out+=(ME*.4/PI*ph(-(v@MD)))[:,None]*np.array([1,.98,.94])+(BE/PI*beamslot(P)*ph(-(v@BD)))[:,None]*np.array([1,.965,.88]); return out
def flow(P,sc,amp,sd=0):
    a,b=nz('f1',1024,1.7,1),nz('f2',1024,1.6,2); q=P/sc+sd*.37; return np.stack([samp(a,q[:,0]+q[:,2]*.37,q[:,1]+q[:,2]*.61),samp(b,q[:,0]-q[:,2]*.53,q[:,1]+q[:,2]*.29),samp(a,q[:,1]+.5+q[:,2]*.2,q[:,0]+q[:,2]*.71)],1)*amp
class Splat:
    """adds points with real size, motion during a 1/60 s shutter, and depth hiding; three softness layers"""
    def __init__(s,depth): s.rg=np.random.default_rng(1); s.D=depth.ravel(); s.sig=[.42,1.1,3.2,8.]; s.T=[np.zeros(H*W) for _ in s.sig]; s.C=[np.zeros((H*W,3)) for _ in s.sig]
    def add(s,P,V,rad,cls,w=1.,shut=1/60,gain=1.,ink=None):
        x,y,z=CAM.proj(P); m=(z>4.5)&(x>-80)&(x<W+80)&(y>-80)&(y<H+80); P,V=P[m],V[m]; g=lambda a:np.broadcast_to(a,m.shape)[m]; rad,w,cls=g(rad),g(w),g(cls); 
        if not len(P): return
        C=lit(P)*gain; 
        if ink is not None: C=C*g(ink)[:,None]
        px=rad*CAM.f/z[m]; wt=PI*px**2*w; e0=CAM.proj(P-V*shut/2); e1=CAM.proj(P+V*shut/2); ln=np.hypot(e1[0]-e0[0],e1[1]-e0[1]); KK=np.array([2,5,12,30,75,180])[np.searchsorted([1.5,4,10,25,60],ln)]; ALL=(e0,e1,wt,C,cls)
        for K,k in [(K,k) for K in np.unique(KK) for k in range(K)]:
            if k==0: g_=KK==K; e0=[q[g_] for q in ALL[0]]; e1=[q[g_] for q in ALL[1]]; wt,C,cls=ALL[2][g_],ALL[3][g_],ALL[4][g_]; j0=s.rg.random(g_.sum())
            f=(k+j0)/K; xx=e0[0]*(1-f)+e1[0]*f; yy=e0[1]*(1-f)+e1[1]*f; zz=e0[2]*(1-f)+e1[2]*f; i=np.floor(xx).astype(int); j=np.floor(yy).astype(int); ok=(i>=0)&(i<W)&(j>=0)&(j<H); ix=np.where(ok,j*W+i,0); ok&=zz<s.D[ix]+.12
            for c in range(len(s.sig)):
                q=ok&(cls==c)
                if q.any(): b=wt[q]/K; s.T[c]+=np.bincount(ix[q],b,H*W); [s.C[c].__setitem__((slice(None),h),s.C[c][:,h]+np.bincount(ix[q],b*C[q,h],H*W)) for h in range(3)]
    def over(s,img,tmax=1.):
        T=np.zeros((H,W)); C=np.zeros((H,W,3))
        for c,sg in enumerate(s.sig): sg=sg*max(W/1290,.5); T+=gblur(s.T[c].reshape(H,W),sg); C+=gblur(s.C[c].reshape(H,W,3),sg)
        T=np.maximum(T,0); a=(1-np.exp(-T))[...,None]*tmax; return img*(1-a)+a*np.maximum(C,0)/np.maximum(T,1e-7)[...,None]
def crestline(G,n,rg,lo=1.0):
    """random points along the main breaking crest"""
    z,am,th=G['z'],G['am'],G['th']; R=np.hypot(G['X'],G['Y']); w=np.exp(-((th-.02)/.10)**2)*smooth(lo,1.75,am)*(R<48)*(R>6)*(R**1.); c=np.cumsum(w.ravel()); i=np.searchsorted(c,rg.random(n)*c[-1]); i=np.minimum(i,c.size-1); return np.stack([G[k].ravel()[i] for k in 'xyz'],1),G['ac'].ravel()[i]
WD3=np.r_[WD,0]
def spray(l,G,img,depth):
    rg=np.random.default_rng(9); s=Splat(depth); q=max(SC,.5)**1.0; F1=nz('f1',1024,1.7,1); F3=nz('f3',1024,1.2,3)
    def mist(n,amt,rise,reach,rad=.0045,sd=0,lo=1.0):
        """water dust torn off the crest: long threads along the wind, thick at the lip, gone after a few metres"""
        P,ac=crestline(G,n,rg,lo); t=rg.random(n)**1.6*reach; gust=smooth(-.3,1.5,samp(F1,ac/23+sd*.3,t*.10+.1)+.55*samp(F3,ac/10+sd,t*.18)); u=rg.random(n); lift=rise*(.25+.75*gust)*(t/reach+.03)**.6*u**1.3; go=13.*(t-(1-np.exp(-t*2.6))/2.6*.8)
        thread=smooth(-.2,1.5,samp(F3,ac/2.6+sd*.21+u*.35,t*.30+u*.5)+.6*samp(F3,ac/.9+u*.9,t*.45+.3)); P=P+SW3*go[:,None]; P[:,2]+=lift-.45*t**2+.02; P+=flow(P,6.,.30,sd)*np.minimum(t*1.4,1)[:,None]+flow(P,1.7,.12,sd)*np.minimum(t*2.2,1)[:,None]; V=np.tile(SW3*11,(n,1)); V[:,2]=.5-t
        w=amt*(.06+.94*gust)*(.10+.90*thread)*np.exp(-(t/reach)*2.6)*(1-t/reach); k=rg.random(n); s.add(P,V,rad*(1+1.6*t),np.where(k<.45,1,np.where(k<.85,2,3)),w,1/50)
    def drops(n,vh,vup,tmax,mu,sg,gain=1.5,lo=1.05,sd=0,wind=3.2,clump=.4):
        """single drops thrown up in bursts: size spread is wide, big ones fly far, small ones are caught by the wind"""
        P,ac=crestline(G,n,rg,lo); g=samp(F1,ac/11+sd*.31,ac*0+.4)+.8*samp(F3,ac/7,ac*0+.2+sd*.17); ok=g+rg.normal(size=n)*clump>.35; P,ac,g=P[ok],ac[ok],g[ok]; n=len(P); jet=samp(F3,ac/2.2+.3,ac*0+.6+sd*.1); t=rg.random(n)**.9*tmax; rad=np.exp(rg.normal(mu,sg,n)); light=np.clip(.0035/rad,.25,2.2)
        v=SW3*(rg.uniform(.55,1,n)*vh)[:,None]+np.r_[WP,0]*(rg.normal(size=n)*.25)[:,None]; v[:,2]=vup*np.clip(.55+.30*g+.30*jet,.1,1.6)*rg.random(n)**.6; a=wind*light; P=P+v*t[:,None]+SW3*(.5*a*t**2)[:,None]; P[:,2]-=4.9*t**2*np.clip(1.25-.3*light,.35,1); v=v+SW3*(a*t)[:,None]; v[:,2]-=9.81*t*np.clip(1.25-.3*light,.35,1)
        s.add(P,v,rad,0,1.,1/100,gain,np.exp(rg.normal(-.2,.5,n)))
    if l=='A': mist(int(3.8e6*q),.050/q,1.5,.95,.0045,0,.9); mist(int(2.2e6*q),.030/q,2.6,1.5,.006,1,1.); drops(9000,5,2.6,.5,-6.6,.5,1.2)
    if l=='F': mist(int(1.6e6*q),.040/q,.8,.6,.0045,2); drops(26000,4,3.2,.55,-6.2,.6,1.5)
    if l=='B':
        mist(int(2.4e6*q),.050/q,1.1,.7,.0045,2); drops(170000,8.,3.4,.45,-6.9,.50,.8,clump=.16); drops(22000,7.,4.2,.55,-5.9,.50,.95,clump=.12); drops(1500,6.,4.4,.6,-5.0,.35,1.,clump=.2)
    if l=='C':
        SH=G['sheets']; mist(int(1.2e6*q),.022/q,.9,.8,.0045,3)
        for (P0,V0,u,fin) in SH:
            n=int(30000); i=rg.integers(0,len(P0)-1,n); f=rg.random(n)[:,None]; p=P0[i]*(1-f)+P0[i+1]*f; v=(V0[i]*(1-f)+V0[i+1]*f)*rg.uniform(.94,1.10,n)[:,None]+rg.normal(size=(n,3))*.30; t0=fin[i]; back=rg.random(n)**2.2*.45; kn=samp(F3,u[i]*2.6,back*.5)+.6*samp(F3,u[i]*9,back*.8); ok=kn+rg.normal(size=n)*.5>.1; p,v,t0,back=p[ok],v[ok],t0[ok],back[ok]; n=len(p); t=t0*(1.02-back); rad=np.exp(rg.normal(-6.3,.65,n))
            P=p+v*t[:,None]*1.03+SW3*(1.5*t**2)[:,None]; P[:,2]-=4.9*t**2; P+=flow(P,1.2,.09)*smooth(.1,.7,t)[:,None]+rg.normal(size=(n,3))*.03; v=v+SW3*(3.*t)[:,None]; v[:,2]-=9.81*t; s.add(P,v,rad,0,1.,1/150,1.4,np.exp(rg.normal(-.2,.5,n)))
    return s.over(img)
def sheets(G):
    """three thin sheets of water thrown up from the crest; holes open in them, the rims tear into strings"""
    out=[]; F1=nz('f1',1024,1.7,1); F3=nz('f3',1024,1.2,3); mt,t=newmat('sheet'); at=lambda k:t.n('Attribute',attribute_name=k).outputs[2]; uv=t.n('UVMap').outputs[0]
    im=t.n('TexImage',{0:uv},image=imgn('swe',SW()),interpolation='Cubic'); s=t.n('SeparateColor',{0:im.outputs[0]}); o_=at('open'); th=t.rng(t.m('ADD',s.outputs[0],t.m('MULTIPLY',t.m('SUBTRACT',.5,o_),2.)),.42,.58); N=t.n('Bump',{'Strength':1.,'Distance':.014,'Height':t.m('ADD',s.outputs[1],t.m('MULTIPLY',t.n('TexNoise',{'Vector':t.n('Mapping',{0:uv,3:(1.,.28,1.)}).outputs[0],'Scale':26.,'Detail':4.}).outputs[0],1.2))}).outputs[0]
    gl=t.n('BsdfPrincipled',{'Base Color':(.46,.47,.47,1),'Roughness':.10,'IOR':1.333,'Normal':N,'Transmission Weight':.0}); tl=t.n('BsdfTranslucent',{0:(.80,.81,.80,1),'Normal':N}); tp=t.n('BsdfTransparent',{0:(.86,.90,.88,1)}); a=t.n('MixShader',{0:.55,1:gl.outputs[0],2:tl.outputs[0]}).outputs[0]; strk=t.n('TexNoise',{'Vector':t.n('Mapping',{0:uv,3:(1.,.10,1.)}).outputs[0],'Scale':17.,'Detail':6.}).outputs[0]; milk=t.m('ADD',t.rng(strk,.36,.70,.30,.82),t.m('MULTIPLY',t.m('ADD',o_,s.outputs[1]),.22),clamp=True); b=t.n('MixShader',{0:milk,1:tp.outputs[0],2:a}).outputs[0]; t.n('OutputMaterial',{0:t.n('MixShader',{0:th,1:t.n('BsdfTransparent').outputs[0],2:b}).outputs[0]})
    th_=G['th']; R=np.hypot(G['X'],G['Y'])
    for j,(c0,wid,vz,vx,dl) in enumerate([(-2.2,6.6,4.9,2.4,.0),(1.2,4.2,3.7,1.6,.05)]):
        n=520; m=300; ac=np.linspace(c0-wid/2,c0+wid/2,n); lo=np.linspace(-26,-6,600); 
        A_=np.repeat(ac[:,None],600,1); L_=np.repeat(lo[None],n,0); xx=L_*MW[0]+A_*MP[0]; yy=L_*MW[1]+A_*MP[1]; sx,sy,sz,_,th,_=surf(xx,yy); k=np.argmin(np.abs(th-.12)+9*(np.abs(L_+16.5)>6),1); i=np.arange(n); P0=np.stack([sx[i,k],sy[i,k],sz[i,k]-.12],1); P0=np.stack([gblur(P0[:,c][None],8)[0] if False else np.convolve(np.pad(P0[:,c],12,'edge'),np.ones(25)/25,'valid') for c in range(3)],1)
        u=np.linspace(0,1,n); env=np.sin(PI*u)**.55; hgt=env*(.78+.30*samp(F1,u*.55+j*.21,u*0+.3)+.10*samp(F3,u*.9+j*.3,u*0+.7)); V0=SW3*(vx*(.6+.5*hgt))[:,None]+np.r_[MW,0]*.9+np.r_[MP,0]*((u-.5)*2.6)[:,None]; V0[:,2]=1.15*vz*hgt; fin=(.62+dl)*np.clip(.72+.22*samp(F3,u*1.3+j*.2,u*0+.1)+.12*samp(F3,u*5,u*0+.5),.30,1.15)
        tt=np.linspace(0,1,m)[None]*fin[:,None]; P=P0[:,None]+V0[:,None]*tt[...,None]+SW3*(1.5*tt**2)[...,None]; P[...,2]-=4.9*tt**2; q=P.reshape(-1,3); P=(q+flow(q,1.2,.09)*smooth(.1,.7,tt).reshape(-1)[:,None]+flow(q,.5,.020)*smooth(.05,.4,tt).reshape(-1)[:,None]).reshape(P.shape)
        q_=tt/fin[:,None]; U_=np.repeat(u[:,None],m,1); op=np.clip(.0+1.0*q_**2.4*(.80+.25*samp(F1,U_*.9+j*.4,tt*.8))+.17*np.clip(q_*1.4-.25,0,1)*samp(F3,U_*wid*.42+j*.3,tt*.05+j*.1)+.55*(1-env[:,None])**2,0,1.2); mesh(f'sheet{j}',P,gridf(n,m),np.stack([np.repeat(ac[:,None],m,1)/3.,tt*2.3/3.+j*.27],-1),mt,True,{'open':op}); out.append((P0,V0,u,fin))
    G['sheets']=out
_SW=[None]
def SW():
    if _SW[0] is None:
        n=1024; g=(np.arange(n)+.5)/n*3.; X,Y=np.meshgrid(g.astype(f4),g.astype(f4)); p=nz('psi9',1024,2.0,59,2,40); x=X+.10*samp(p,X/3,Y/3); y=Y+.10*samp(np.roll(p,300),X/3,Y/3); a,_=worley(x/.42+9,y/.42/1.5+9,21); b,_=worley(x/.16+9,y/.16/1.6+9,22); m=1-np.minimum(1,np.maximum(np.minimum(a*1.1,1),.62*np.minimum(b,1))); _SW[0]=np.stack([m,np.clip(m,0,1)**2],-1)
    return _SW[0]
def finish(job,img):
    glow=gblur(np.minimum(img,6),W*.010)*.022+gblur(np.minimum(img,6),W*.05)*.018; a=tonemap(img*.96+glow,EV); writejpg(OD+job+'.jpg',resize(a,1290,540))
if __name__=='__main__' and A['jobs']=='foams':
    for k in ('lace','streak','fresh'): m=getpic(k)[0]; q=m.shape[0]//2; writejpg(TMP+f'pv-{k}.jpg',np.repeat((.02+.8*np.clip((m[:q,:q]-.10)/.5,0,1))[...,None]**.45,3,2)); print(k,(m>.3).mean())
elif __name__=='__main__':
    try:
        for job in A['jobs'].split(','):
            t0=time.time(); kind,l,G=scene(job)
            if job=='spray-C': sheets(G)
            t1=time.time(); img,d=shoot(); unlock()
            if kind=='spray' or job=='foam-C': img=spray(l if kind=='spray' else 'F',G,img,d)
            finish(job,img); print(f'SEA {job} build {t1-t0:.0f}s total {time.time()-t0:.0f}s',flush=True)
    finally: unlock()
