"""blender -b --python render.py -- jobs=main/boat,main/sky:def scale=1 spp=96     renders each light on its own, so brightness is mixed afterwards
Needs LOOKTMP (scratch folder) and LOOKLOCK (the shared graphics card lock folder)."""
import sys,os,json,time,math; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); sys.dont_write_bytecode=True
import bpy, numpy as np
from mathutils import Matrix, Vector
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]); SC=float(A.get('scale',1)); SPP=int(A.get('spp',96)); TMP=os.environ['LOOKTMP']; LOCK=os.environ['LOOKLOCK']; RD=os.path.join(TMP,A.get('set','full')); os.makedirs(RD,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
from lib import *; import build as B, scenes as SN, OpenImageIO as oiio
LAY={l['id']:l for l in json.load(open(os.path.join(HERE,'..','..','..','layouts.json')))['layouts']}
W,H=int(round(1290*SC/2)*2),int(round(540*SC/2)*2); S=bpy.context.scene
S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
c=S.cycles; c.device='GPU'; c.samples=SPP; c.use_adaptive_sampling=False; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True
c.max_bounces=5; c.diffuse_bounces=1; c.glossy_bounces=2; c.transmission_bounces=4; c.transparent_max_bounces=6; c.sample_clamp_indirect=3; c.sample_clamp_direct=30; c.caustics_reflective=False; c.caustics_refractive=False
S.render.resolution_x=W; S.render.resolution_y=H; S.render.film_transparent=True; S.render.use_persistent_data=True; S.view_layers[0].use_pass_z=True
im=S.render.image_settings
try: im.media_type='MULTI_LAYER_IMAGE'
except Exception: pass
im.file_format='OPEN_EXR_MULTILAYER'; im.color_depth='32'
B.make_mats()
wd=bpy.data.worlds.new('w'); S.world=wd
try: wd.use_nodes=True
except Exception: pass
nt=wd.node_tree; nt.nodes.clear(); wo=nt.nodes.new('ShaderNodeOutputWorld'); wb=nt.nodes.new('ShaderNodeBackground'); we=nt.nodes.new('ShaderNodeTexEnvironment'); nt.links.new(we.outputs[0],wb.inputs[0]); nt.links.new(wb.outputs[0],wo.inputs[0])
def light(kind,name,pos,dirv=None,**k):
    l=bpy.data.lights.new(name,kind)
    for a,v in k.items(): setattr(l,a,v)
    o=bpy.data.objects.new(name,l); B.coll('lights').objects.link(o); m=Matrix.Translation(Vector(pos))
    o.matrix_world=m@Vector(dirv).to_track_quat('-Z','Y').to_matrix().to_4x4() if dirv is not None else m; return o
camd=bpy.data.cameras.new('cam'); camo=bpy.data.objects.new('cam',camd); S.collection.objects.link(camo); S.camera=camo; camd.sensor_width=36; camd.clip_start=.03; camd.clip_end=60000
def basis(h): d=bearing(h)[:2]; return np.array([[d[0],-d[1]],[d[1],d[0]]])   # boat x forward, y port
HELD=[0.]
def lock():
    if HELD[0] and time.time()-HELD[0]>240: unlock(); time.sleep(4)
    while not HELD[0]:
        try: os.mkdir(LOCK); HELD[0]=time.time()
        except FileExistsError: time.sleep(3)
def unlock():
    if HELD[0]: os.rmdir(LOCK); HELD[0]=0.
G={}
def geometry(name):
    """sea, boat, cliff and camera for one scene; saves what the final pictures need"""
    g=SN.GEO[name]; L=LAY['A']; G.setdefault('land',None) or G.update(land=B.Land(L)); land=G['land']; b=g['boat']; cam=g.get('cam',SN.CAM); gust=g['gust']; bp=np.array(b['pos'],float); hd=b['hdg']; sea=Sea(origin=bp,**g['sea'])
    Bm=basis(hd); gx,gy=np.meshgrid(np.linspace(-10.5,10.5,9),np.linspace(-3,3,4)); P=np.stack([gx.ravel(),gy.ravel()],1)@Bm.T+bp; z=sea.height(P[:,0],P[:,1]); C=np.linalg.lstsq(np.stack([gx.ravel(),gy.ravel(),np.ones(36)],1),z,rcond=None)[0]
    pit=math.atan(C[0])*.92+math.radians(b.get('pitch',0)); rol=math.atan(C[1])*.75; bz=C[2]-.15
    Mt=Matrix.Translation((bp[0],bp[1],bz))@Matrix(((Bm[0,0],Bm[0,1],0),(Bm[1,0],Bm[1,1],0),(0,0,1))).to_4x4()@Matrix.Rotation(-pit,4,'Y')@Matrix.Rotation(rol,4,'X'); Mn=np.array(Mt)
    if 'R' not in G: G['R']=B.boat(False,1.)
    G['R'].matrix_world=Mt; w2_=lambda q:(Mn@np.r_[np.array(q,float),1])[:3]
    pos=np.array(cam['pos'],float) if 'pos' in cam else np.array([*(Bm@np.array([-cam['rel'][0],cam['rel'][1]])+bp),bz+cam['rel'][2]]); hw=sea.height(pos[0:1],pos[1:2])[0]; pos[2]=max(pos[2],hw+2.2)
    fw=bearing(*cam['dir']) if 'dir' in cam else w2_(cam['at'])-pos; fw=fw/np.linalg.norm(fw); rt=np.cross(fw,[0,0,1.]); rt/=np.linalg.norm(rt); u2=np.cross(rt,fw); Rm=np.stack([rt,u2,-fw],1); camd.lens=cam['lens']; mw=np.eye(4); mw[:3,:3]=Rm; mw[:3,3]=pos; camo.matrix_world=Matrix(mw.tolist()); K=Cam(pos,Rm,cam['lens'],W,H)
    B.clear('water'); hc=max(pos[2],3.); fa=math.atan2(fw[1],fw[0]); half=min(math.atan(18/cam['lens'])*1.05+.45,2.2); a=np.linspace(-half,half,int(1700*max(SC,.6))); nr=int(1900*max(SC,.6)); cs=np.linspace(0,1,nr); hh=hc*.55+1.
    k=math.log(9500/hh+1); r=hh*(np.exp(cs*k)-1)+.25; c0=sea.rest(pos[0:1],pos[1:2]); RR,AA=np.meshgrid(r,a,indexing='ij'); X=c0[0][0]+RR*np.cos(fa+AA); Y=c0[1][0]+RR*np.sin(fa+AA)
    px,py,pz,f1,f2,cr=sea.eval(X,Y,RR); d=land.shore(px,py); far=(np.abs(px)>1490)|(py>1490)|(py<-890); d=np.where(far,900,d)
    sf=smooth(55,3,d+9*samp(N('fbm'),px/160,py/160)); shoal=smooth(120,10,d); pz=pz*(1-.30*sf)+1.1*sf*samp(N('fbm'),px/110,py/110)
    al=X*WIND[0]+Y*WIND[1]; ac=X*WPERP[0]+Y*WPERP[1]
    # gusts: broad fingers of rough dark water, long across the wind front
    gp=smooth(-.35,.45,samp(N('low'),al/900+.1,ac/1500+.35)+.45*samp(N('fbm'),al/700,ac/420)+.35*samp(N('low2'),al/330,ac/500))*gust
    foam=.31+.14*samp(N('low2'),X/700,Y/700)+.42*f1+.20*f2+.60*cr+.70*sf+.22*shoal*samp(N('fbm'),px/110,py/110)+.09*samp(N('rough'),X/1370,Y/1370)
    sk=samp(N('fbm'),al/900,ac/95); st2=samp(N('rough'),al/2300,ac/70+.3*samp(N('fbm'),al/900,ac/700)); foam=foam+.17*sk+gust*(.13+.42*np.clip(st2,-.7,2)+.16*np.clip(sk,-.5,2))*(.55+.75*gp/max(gust,.01))-.05*gp
    lx=(px-bp[0])*Bm[0,0]+(py-bp[1])*Bm[1,0]; ly=(px-bp[0])*Bm[0,1]+(py-bp[1])*Bm[1,1]; hb=halfb_(lx)
    ins=smooth(.02,.5,hb-np.abs(ly))*(np.abs(lx)<11.6); pz=pz-ins*np.maximum(pz-(bz-2.2+lx*math.tan(pit)),0); od=np.maximum(np.abs(ly)-hb,0)+np.maximum(np.abs(lx)-11,0); foam=foam+.55*np.exp(-od/2.2); ak=np.clip(-lx-9,0,None); foam=foam+.42*(lx<-9)*np.exp(-(ly/(2.6+.10*ak))**4)*np.exp(-ak/45)
    B.mesh('sea',np.stack([px,py,pz],-1),B.gridq(nr,len(a)),B.MATS['water'],'water',True,{'foam':np.clip(foam,0,1.0),'far':smooth(60,2500,RR),'crest':.6*smooth(.25,.9,cr+f1),'gust':gp},{'uvw':np.stack([al,ac,0*al],-1)})
    # ---- spray, positions only; colour is worked out per picture
    parts=[]; rg=np.random.default_rng(77); area=RR*np.gradient(r)[:,None]*(a[1]-a[0]); w0=(smooth(.45,1.,cr)*1.1+smooth(.5,1,f1)*.5)*np.minimum(area,30)*(RR<1100)*smooth(14,48,RR); wgt=(w0/np.maximum(RR,45)).ravel(); tot=wgt.sum(); dr=.55+3.4*gust
    if tot>1:
        n=int(min(4200000,tot*16000*(1+2.5*gust))*max(SC,.5)); idx=np.minimum(np.searchsorted(np.cumsum(wgt)/tot,rg.random(n)),X.size-1); P=np.stack([px.ravel()[idx],py.ravel()[idx],pz.ravel()[idx]],1); q=rg.random(n)**(1.9-.6*gust); g_=np.clip(.55+.75*samp(N('rough'),P[:,0]/55,P[:,1]/55),.04,2.2)
        P[:,:2]+=WIND*(q*(13+20*gust)*g_)[:,None]; P[:,2]+=.05+(rg.random(n)*(1.8+1.2*gust)*np.sqrt(q)+.4*q)*g_-1.1*q; P+=turb(P,18,.45)+turb(P,4.,.12); V=np.zeros((n,3)); V[:,:2]=WIND*(17+8*gust); rr=(.0115-.0035*gust)*np.exp(rg.normal(size=n)*.6)*np.sqrt(np.clip(RR.ravel()[idx],25,900)/60)/math.sqrt(max(SC,.5)); parts.append((P,V,rr,.42*dr*(1-q),.05))
    for fx in g['fx']:
        if fx['k']=='bow':
            s_=fx['s']
            for sgn in(1,-1):   # water thrown off the bow: torn strings of drops, each string leaving the hull at its own speed
                rq=np.random.default_rng(31+sgn); k_=int(1500*fx['n']); un=.34+.64*rq.random(k_)**.62; h_=hullz(un); p0=np.stack([h_[:,0],h_[:,1]*sgn,np.full(k_,.5+1.1*fx.get('over',0))],1); fin=np.clip(.80+.34*samp(N('rough'),un*1.9+sgn*.2,0*un+.3)+.22*rq.normal(size=k_),.2,1.75)
                v0=np.stack([.55*(un-.3)*6+1.2*rq.normal(size=k_),sgn*(5.2+4.*(1-un))+1.0*rq.normal(size=k_),2.4+5.4*np.sin(PI*np.clip((un-.1)/.95,0,1))+.7*rq.normal(size=k_)],1)*(s_*fin)[:,None]
                pw=(np.c_[p0,np.ones(k_)]@Mn.T)[:,:3]; vw=v0@Mn[:3,:3].T+np.r_[Bm[:,0]*3.,0]; tm=2.*np.clip(vw[:,2],1,None)/9.81*.95; age=tm*rq.random(k_)**.8; m=int(620*max(SC,.45)); q=rq.random((k_,m)); t=np.clip(age[:,None]-q*(.10+.16*s_),0,None); wd=16+8*gust
                Pq=pw[:,None]+vw[:,None]*t[...,None]; Pq[...,2]-=.5*9.81*t**2; Pq[...,:2]+=WIND*(.5*wd*t**2*.42)[...,None]; jt=(.035+.17*t)*(1+3.*(rq.random((k_,m))<.13)); Pq+=rq.normal(size=Pq.shape)*jt[...,None]; Vq=np.repeat(vw[:,None],m,1); Vq[...,2]-=9.81*t; Vq[...,:2]+=WIND*(wd*.42*t)[...,None]
                Pq=Pq.reshape(-1,3); Pq+=turb(Pq,5.,.28)+turb(Pq,1.3,.09); hole=samp(N('rough'),Pq[:,0]/9+Pq[:,1]/12,Pq[:,2]/8+.2*sgn)>-.15+.5*rq.normal(size=len(Pq))*.5; wq=np.repeat(np.exp(.9*rq.normal(size=k_)-.4),m); rd=np.exp(rq.normal(size=len(Pq))*.7)*.0125/math.sqrt(max(SC,.45)); parts.append((Pq[hole],Vq.reshape(-1,3)[hole],rd[hole],.085*wq[hole],.0))
        if fx['k']=='cliff':
            pts=land.allc; nn=np.vstack(land.nrm); vd=pts-pos[:2]; dd=np.linalg.norm(vd,axis=1); fd=(vd@(fw[:2]/np.linalg.norm(fw[:2])))/dd; ok=np.flatnonzero((fd>math.cos(half))&(dd<950)&(dd>45)&((nn@-WIND)>-.55)&((nn*vd).sum(1)<20)); r2=np.random.default_rng(3)
            for j in range(fx['n'] if len(ok) else 0):
                i=ok[r2.integers(len(ok))]; hgt=fx['H']*r2.uniform(.35,1.)**1.3*(1.25 if j==0 else 1); m=int(np.clip(9e8/dd[i]**1.05/fx['n'],50000,1500000)*max(SC,.45)*.9); q=plume((*(pts[i]+nn[i]*7),0.),nn[i],hgt,m,j+150,width=r2.uniform(8,20)+hgt*.25)
                kk=np.clip(1.3*samp(N('rough'),q[0][:,0]/26+q[0][:,1]/31,q[0][:,2]/42)+.75,.03,3); parts.append((q[0],q[1],q[2]*math.sqrt(hgt*1.5*(12+hgt*.3)/m)*6.8,fx['d']*kk,.10))
    w2=lambda q:(Mn@np.r_[np.array(q,float),1])[:3]; fl=np.array([w2(np.array(q)+np.array(dd)*.6) for q,dd in B.FLOODS]); lampq=np.array([w2(q) for q,_ in B.FLOODS]+[w2((1.12,0,11.55)),w2((3.6,2.68,5.95)),w2((3.6,-2.68,5.95))])
    sv={f'{t}{i}':np.asarray(x if np.ndim(x) else np.full(len(p_[0]),x),np.float32) for i,p_ in enumerate(parts) for t,x in zip('PVRDM',p_)}
    np.savez(os.path.join(RD,f'geo-{name}.npz'),n=len(parts),pos=pos,Rm=Rm,lens=cam['lens'],W=W,H=H,floods=fl,lampq=lampq,lamp=land.lamp,Mn=Mn,wave=np.array([float(np.abs(pz).sum()),float(pz.max()),float(pz.min())]),boatpos=np.array([*bp,hd]),**sv); G['name']=name; G['new']=True
    print(f'GEO {name} boat z {bz:.1f} pitch {math.degrees(pit):.0f} roll {math.degrees(rol):.0f} cam {pos.round(1)} water under {hw:.1f} foam {foam.mean():.2f} z {pz.min():.1f}..{pz.max():.1f} parts {[len(p_[0]) for p_ in parts]}',flush=True)
def emit(on):
    for k,(sock,v) in B.EM.items(): sock.default_value=v if (on=='beam' and k in('lens','cot')) or (on.startswith('boat') and k not in('lens','cot')) else 0.
def layer(name,l):
    kind,*ar=l.split(':'); land=G['land']; emit(kind)
    if kind=='boat':
        q=SN.LOOKS[ar[0]]
        for i,w in enumerate(q['watt']): B.EM[f'lamp{i}'][0].default_value=13.*(w/190)**.5 if w else 0.; nd=B.EM[f'lamp{i}'][0].node; nd.inputs[0].default_value=(*[min(1,c*1.0+.10) for c in q['col']],1)
        B.EM['wingl'][0].default_value=.05*q['win']; B.EM['red'][0].default_value*=q['nav']**.5; B.EM['green'][0].default_value*=q['nav']**.5
        for o in B.coll('boat').objects:
            if o.type!='LIGHT': continue
            n=o.name; d=o.data
            if n.startswith('fl'): i=int(n[2]); d.energy=q['watt'][i]; d.color=q['col']; d.shadow_soft_size=q['size']; d.spot_blend=q['blend']
            if n.startswith('win'): d.energy=1.5*q['win']
            if n.startswith('nav'): e=G.setdefault('nav',{}); e.setdefault(n,d.energy); d.energy=e[n]*(q['nav'] if d.color[2]<.6 else .5)
    B.clear('lights'); wb.inputs[1].default_value=0.
    for o in B.coll('boat').objects:
        if o.type=='LIGHT': o.hide_render=kind!='boat'
    if kind in('sky','flash'):
        z=np.load(os.path.join(TMP,f'env-{ar[0] if kind=="sky" else "flash-"+ar[0]}.npz'))['env']; h,w=z.shape[:2]; im=bpy.data.images.new('env'+l,w,h,float_buffer=True,is_data=True); e=np.ones((h,w,4),np.float32); e[...,:3]=z; im.pixels.foreach_set(e.ravel()); im.update(); im.pack(); we.image=im; wb.inputs[1].default_value=1.
    if kind=='moon': light('SUN','moon',(0,0,500),-bearing(float(ar[0]),float(ar[1])),energy=.31,angle=.0092,color=(.965,.985,1.))
    if kind=='beam':
        for i in(0,1,2):   # the landward beam is left off the ground (it made a hard white slash on the headland)
            q=bearing(SN.BEAMAZ+90*i,-6.); o=light('SPOT','beam',land.lamp+q*2.6,q,energy=2.0e7,spot_size=math.radians(34),spot_blend=1.,shadow_soft_size=.3,color=(1,.965,.88)); o.matrix_world=o.matrix_world@Matrix.Diagonal((.13,1,1,1))
        light('POINT','lantern',land.lamp+np.array([0,0,1.6]),energy=1800,shadow_soft_size=.6,color=(1,.95,.85)); light('POINT','spill',land.lamp+np.array([0,0,-3.2])+bearing(150)*4.6,energy=500,shadow_soft_size=1.,color=(1,.95,.85))
    fn=os.path.join(RD,'tmp.exr'); S.render.filepath=fn; lock(); t=time.time(); bpy.ops.render.render(write_still=True); t=time.time()-t; ii=oiio.ImageInput.open(fn); chan={}; k=0
    while ii.seek_subimage(k,0):
        sp=ii.spec(); q=np.asarray(ii.read_image(k,0,0,sp.nchannels,'float')).reshape(H,W,-1)
        for i,n in enumerate(sp.channelnames): chan[n.split('.',1)[1]]=q[...,i]
        k+=1
    ii.close(); np.savez(os.path.join(RD,f'L-{name}-{l.replace(":","_")}.npz'),rgb=np.nan_to_num(np.stack([chan['Combined.'+q] for q in 'RGB'],-1)).astype(np.float16 if False else np.float32),a=chan['Combined.A'],z=chan['Depth.Z']); print(f'LAYER {name} {l} {t:.1f}s mean {chan["Combined.G"].mean():.4f}',flush=True)
def halfb_(lx): return B.halfb(lx/10.8)*.93
def hullz(u): return B.hullpt(u,np.full(len(u),.55))
jobs=[j.split('/',1) for j in A['jobs'].split(',')] if A['jobs']!='all' else SN.LAYERS
try:
    for g,l in jobs:
        if G.get('name')!=g: unlock(); geometry(g)
        layer(g,l)
finally: unlock()
