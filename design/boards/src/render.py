"""blender -b --python render.py -- ids=a1,a2 scale=1 spp=64 out=DIR   (ids=all for everything)"""
import sys,os,json,time,math; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); sys.dont_write_bytecode=True
import bpy, numpy as np
from mathutils import Matrix, Vector
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]); SC=float(A.get('scale',1)); SPP=int(A.get('spp',72)); OUT=A.get('out',os.path.join(HERE,'..')); TMP=A['tmp']
bpy.ops.wm.read_factory_settings(use_empty=True)
from lib import *; import build as B, frames as FR, OpenImageIO as oiio
LAY={l['id']:l for l in json.load(open(os.path.join(HERE,'..','..','layouts.json')))['layouts']}
W,H=int(round(1290*SC/2)*2),int(round(540*SC/2)*2); S=bpy.context.scene
S.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
c=S.cycles; c.device='GPU'; c.samples=SPP; c.use_adaptive_sampling=False; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True
c.max_bounces=5; c.diffuse_bounces=1; c.glossy_bounces=2; c.transmission_bounces=4; c.transparent_max_bounces=6; c.sample_clamp_indirect=3; c.sample_clamp_direct=30; c.caustics_reflective=False; c.caustics_refractive=False
S.render.resolution_x=W; S.render.resolution_y=H; S.render.film_transparent=True; S.render.use_persistent_data=False; S.view_layers[0].use_pass_z=True
im=S.render.image_settings
try: im.media_type='MULTI_LAYER_IMAGE'
except Exception: pass
im.file_format='OPEN_EXR_MULTILAYER'; im.color_depth='32'
B.make_mats()
wd=bpy.data.worlds.new('w'); S.world=wd
try: wd.use_nodes=True
except Exception: pass
nt=wd.node_tree; nt.nodes.clear(); wo=nt.nodes.new('ShaderNodeOutputWorld'); wb=nt.nodes.new('ShaderNodeBackground'); we=nt.nodes.new('ShaderNodeTexEnvironment'); nt.links.new(we.outputs[0],wb.inputs[0]); nt.links.new(wb.outputs[0],wo.inputs[0])
EH=512; env=bpy.data.images.new('env',2*EH,EH,float_buffer=True,is_data=True); we.image=env
y,x=np.mgrid[0:EH,0:2*EH]; el=(y+.5)/EH*PI-PI/2; az=(x+.5)/(2*EH)*2*PI-PI      # u=.5 looks along -y in Blender
ED=np.stack([np.cos(el)*np.sin(-az)*-1*-1,-np.cos(el)*np.cos(az),np.sin(el)],-1); ED[...,0]=-np.cos(el)*np.sin(az)
def light(kind,name,pos,dirv=None,**k):
    l=bpy.data.lights.new(name,kind)
    for a,v in k.items(): setattr(l,a,v)
    o=bpy.data.objects.new(name,l); B.coll('lights').objects.link(o); m=Matrix.Translation(Vector(pos))
    o.matrix_world=m@Vector(dirv).to_track_quat('-Z','Y').to_matrix().to_4x4() if dirv is not None else m; return o
camd=bpy.data.cameras.new('cam'); camo=bpy.data.objects.new('cam',camd); S.collection.objects.link(camo); S.camera=camo; camd.sensor_width=36; camd.clip_start=.03; camd.clip_end=60000
STATE={'lay':None,'boat':None}
def basis(h): d=bearing(h)[:2]; return np.array([[d[0],-d[1]],[d[1],d[0]]])   # boat x forward, y port
def run(id):
    t0=time.time(); F=FR.FRAMES[id]; L=LAY[F['lay']]
    if STATE['lay']!=F['lay']: STATE['land']=B.Land(L); STATE['lay']=F['lay']
    land=STATE['land']; b=F['boat']; bp=np.array(b['pos'],float); hd=b['hdg']
    sea=Sea(origin=bp,**F['sea'])
    # float the boat: best plane through the water under the hull
    Bm=basis(hd); gx,gy=np.meshgrid(np.linspace(-10.5,10.5,9),np.linspace(-3,3,4)); P=np.stack([gx.ravel(),gy.ravel()],1)@Bm.T+bp; z=sea.height(P[:,0],P[:,1]); C=np.linalg.lstsq(np.stack([gx.ravel(),gy.ravel(),np.ones(36)],1),z,rcond=None)[0]
    pit=math.atan(C[0])*.92+math.radians(b.get('pitch',0)); rol=math.atan(C[1])*.75+math.radians(b.get('roll',0)); bz=C[2]+b.get('dz',-.15)
    M=Matrix.Translation((bp[0],bp[1],bz))@Matrix(((Bm[0,0],Bm[0,1],0),(Bm[1,0],Bm[1,1],0),(0,0,1))).to_4x4()@Matrix.Rotation(-pit,4,'Y')@Matrix.Rotation(rol,4,'X'); Mn=np.array(M); Mi=np.linalg.inv(Mn)
    inn=F['cam']['mode']=='in'; key=(inn,b.get('floods',1.),b.get('wip'),b.get('drops'))
    if STATE['boat']!=key:
        R=B.boat(inn,b.get('floods',1.)); STATE['R']=R; STATE['boat']=key
        if inn: B.glassdrops(R,b.get('wip',0),107+int(b.get('wip',0)),b.get('drops',1.))
    STATE['R'].matrix_world=M
    # camera
    cam=F['cam']; w2=lambda q:(Mn@np.r_[np.array(q,float),1])[:3]
    if cam['mode']=='in': pos=w2(cam['pos']); up=Mn[:3,:3]@np.array([0,0,1.])*.75+np.array([0,0,.25]); fw=w2(cam['look'])-pos
    else:
        if cam['mode']=='chase': q=np.array(cam['pos'],float); xy=Bm@np.array([-q[0],q[1]])+bp; pos=np.array([*xy,bz+q[2]])
        else:
            pos=np.array(cam['pos'],float)
            if cam.get('rel'): pos[2]+=float(sea.height(pos[0:1],pos[1:2])[0])
        if pos[2]<60: gg=np.array([0,1.5,3,-1.5]); hw=sea.height(pos[0]+gg,pos[1]+gg[::-1]).max(); pos[2]=max(pos[2],hw+cam.get('clear',1.5))
        up=np.array([0,0,1.]); lk=cam['look']
        fw=bearing(lk['dir'][0],lk['dir'][1]) if 'dir' in lk else ((w2(lk['boat']) if 'boat' in lk else np.array(lk['at'],float))-pos)
    fw=fw/np.linalg.norm(fw); rt=np.cross(fw,up); rt/=np.linalg.norm(rt); u2=np.cross(rt,fw); ro=math.radians(cam.get('roll',0)); rt,u2=rt*math.cos(ro)+u2*math.sin(ro),u2*math.cos(ro)-rt*math.sin(ro); Rm=np.stack([rt,u2,-fw],1)
    camd.lens=cam['lens']; mw=np.eye(4); mw[:3,:3]=Rm; mw[:3,3]=pos; camo.matrix_world=Matrix(mw.tolist()); K=Cam(pos,Rm,cam['lens'],W,H)
    # water: fan of rows round the point under the camera
    B.clear('water'); hc=max(pos[2]-0,3.); fa=math.atan2(fw[1],fw[0]); half=min(math.atan(18/cam['lens'])*1.05+.55+(.25 if hc>40 else 0)+(.9 if hc>100 else 0),2.2); a=np.linspace(-half,half,int(1500*max(SC,.6))) ; nr=int(1750*max(SC,.6)); cs=np.linspace(0,1,nr); hh=min(hc,400)*.55+1.
    k=math.log(9500/hh+1); r=hh*(np.exp(cs*k)-1)+.25; c0=sea.rest(pos[0:1],pos[1:2]); RR,AA=np.meshgrid(r,a,indexing='ij'); X=c0[0][0]+RR*np.cos(fa+AA); Y=c0[1][0]+RR*np.sin(fa+AA)
    px,py,pz,f1,f2,cr=sea.eval(X,Y,RR); st=F['sky']
    d=land.shore(px,py); far=(np.abs(px)>1490)|(py>1490)|(py<-890); d=np.where(far,900,d)
    sf=smooth(55,3,d+9*samp(N('fbm'),px/160,py/160)); shoal=smooth(120,10,d); pz=pz*(1-.30*sf)+1.1*sf*samp(N('fbm'),px/110,py/110)
    foam=.23+.10*samp(N('low2'),X/700,Y/700)+.42*f1*sea.foam+.22*f2+.62*cr*sea.foam+.70*sf+.22*shoal*samp(N('fbm'),px/110,py/110)+F.get('foam',0)
    foam=foam+.10*samp(N('rough'),X/1370,Y/1370)*sea.foam; sk=samp(N('fbm'),(X*WIND[0]+Y*WIND[1])/900,(X*WPERP[0]+Y*WPERP[1])/95); foam=foam+.17*sk*sea.foam
    if b.get('show',1):
        lx=(px-bp[0])*Bm[0,0]+(py-bp[1])*Bm[1,0]; ly=(px-bp[0])*Bm[0,1]+(py-bp[1])*Bm[1,1]; hb=halfb_(lx)
        ins=smooth(.02,.5,hb-np.abs(ly))*(np.abs(lx)<11.6); pz=pz-ins*np.maximum(pz-(bz-2.2+lx*math.tan(pit)),0)
        od=np.maximum(np.abs(ly)-hb,0)+np.maximum(np.abs(lx)-11,0); foam=foam+.62*np.exp(-od/(1.3+.9*F.get('way',1)))
        ak=np.clip(-lx-9,0,None); ww=2.6+.10*ak; foam=foam+.55*F.get('way',1)*(lx<-9)*np.exp(-(ly/ww)**4)*np.exp(-ak/45)
    al=X*WIND[0]+Y*WIND[1]; ac=X*WPERP[0]+Y*WPERP[1]
    B.mesh('sea',np.stack([px,py,pz],-1),B.gridq(nr,len(a)),B.MATS['water'],'water',True,{'foam':np.clip(foam,0,1.0),'far':smooth(60,2500,RR),'crest':smooth(.5,6,pz-np.roll(pz,6,0)+0*pz)*0+.6*smooth(.25,.9,cr+f1)},{'uvw':np.stack([al,ac,0*al],-1)})
    # light
    B.clear('lights'); es,_=sky(ED,st); e4=np.ones((EH,2*EH,4),np.float32); e4[...,:3]=es; e4[:EH//2-2,:,:3]=.002; env.pixels.foreach_set(e4.ravel()); env.update()
    vis=st.get('vis',1.); moonE=F.get('moonE',.85)*vis
    if moonE>.01: light('SUN','moon',(0,0,500),-MOON,energy=moonE,angle=.0092,color=(.955,.98,1.))
    if vis>.02: light('SUN','cloudfill',(0,0,500),-bearing(215,42),energy=(.17*vis+.02)*F.get('fill',1.),angle=1.2,color=(.95,.98,1.))
    bm={'pos':land.lamp,'dirs':[bearing(F['beam']+90*i,F.get('beamtilt',-2.2)) for i in range(4)],'tan':math.tan(math.radians(F.get('bw',1.15))),'I':F.get('beamI',1.),'haze':F.get('haze',.10),'reach':F.get('reach',520)}
    for q in bm['dirs']: light('SPOT','beam',land.lamp+q*2.6,q,energy=4.2e6*F.get('beamI',1.),spot_size=math.radians(5.6),spot_blend=1.,shadow_soft_size=.3,color=(1,.965,.88))
    if inn: ll=light('POINT','cab',w2((2.2,.2,5.75)),energy=F.get('cab',.5),shadow_soft_size=.3,color=(1,.55,.28))
    light('POINT','lantern',land.lamp+np.array([0,0,1.6]),energy=1800,shadow_soft_size=.6,color=(1,.95,.85)); light('POINT','spill',land.lamp+np.array([0,0,-3.2])+bearing(150)*4.6,energy=500,shadow_soft_size=1.,color=(1,.95,.85))
    t1=time.time(); fn=os.path.join(TMP,id+'.exr'); S.render.filepath=fn; bpy.ops.render.render(write_still=True); t2=time.time()
    ii=oiio.ImageInput.open(fn); chan={}; k=0
    while ii.seek_subimage(k,0):
        sp=ii.spec(); q=np.asarray(ii.read_image(k,0,0,sp.nchannels,'float')).reshape(H,W,-1)
        for i,n in enumerate(sp.channelnames): chan[n.split('.',1)[1]]=q[...,i]
        k+=1
    ii.close(); img=np.stack([chan['Combined.'+q] for q in 'RGBA'],-1); Z=chan['Depth.Z']
    dep=np.where(Z>5e4,1e5,Z/K.cosz); al_=np.clip(img[...,3:],0,1); C3=np.nan_to_num(img[...,:3])
    # haze: thin everywhere, thicker low over the sea
    fs=F.get('fog',1.); D=np.minimum(dep,30000); z0=pos[2]; dzz=K.d[...,2]*D; hs=16.; e0=np.exp(-max(z0,-8)/hs); lowp=np.where(np.abs(dzz)<.01,D*e0,D*hs*(e0-np.exp(-np.maximum(z0+dzz,-8)/hs))/np.where(np.abs(dzz)<.01,1,dzz)); sg=(D/F.get('visr',5200)+lowp/1500*.9)*fs; T=np.exp(-np.clip(sg,0,30))
    fc=fogcol(K.d,st); skc,disc=sky(K.d,st); skc=skc+disc[...,None]*np.array([1.,.985,.95])*F.get('disc',26.); skc=skc*np.exp(-F.get('skyfog',0)); inn_=(dep<3.2)&inn
    T=np.where(inn_,1,T)[...,None]; c=C3*T+al_*fc*(1-T)+(1-al_)*skc
    bl=beams(K,np.where(inn_,0,np.minimum(dep,1e4)),bm,st); c=c+bl
    if inn: pass
    # drops
    lamps=[(w2(np.array(q)+np.array(dd)*.6),(1,.85,.66),v) for (q,dd),v in zip(B.FLOODS,[2.4,2.4,2,2,1.2,1.2])] if b.get('floods',1)>0 and b.get('show',1) else []
    lamps=[(q,cc,v*b.get('floods',1)) for q,cc,v in lamps]; Ls={'moon':.17*vis*F.get('moonE',.85),'amb':.003+.007*vis,'lamps':lamps,'beams':bm}; parts=[]; rg=np.random.default_rng(abs(hash_(id)))
    area=RR*np.gradient(r)[:,None]*(a[1]-a[0]); wgt=(smooth(.45,1.,cr)*1.1+smooth(.5,1,f1)*.5)*np.minimum(area,30)*(RR<1100)*smooth(12,45,RR)*F.get('drift',1.); wgt=(wgt/np.maximum(RR,45)**1.0).ravel(); tot=wgt.sum()
    if tot>1:
        n=int(min(2200000*SC,tot*16000)); idx=np.searchsorted(np.cumsum(wgt)/tot,rg.random(n)); idx=np.minimum(idx,X.size-1); P=np.stack([px.ravel()[idx],py.ravel()[idx],pz.ravel()[idx]],1); q=rg.random(n)**1.7; g=np.clip(.6+.6*samp(N('rough'),P[:,0]/70,P[:,1]/70),.05,2)
        P[:,:2]+=WIND*(q*15*g)[:,None]; P[:,2]+=.1+(rg.random(n)*2.6*np.sqrt(q)+.5*q)*g-1.2*q; P+=turb(P,22,.6); V=np.zeros((n,3)); V[:,:2]=WIND*18; rr=.0145*np.exp(rg.normal(size=n)*.55)*np.sqrt(np.clip(RR.ravel()[idx],25,900)/60); parts.append((P,V,rr,.55*(1-q)))
    for fx in F.get('fx',[]):
        k=fx['k']
        if k=='bow':
            sd=fx.get('side',(1,-1)); s_=fx.get('s',1.)
            for sgn in sd:
                u=np.linspace(fx.get('u0',.25),.97,14); h_=hullz(u); y_=h_[:,1]*sgn; pt=np.stack([h_[:,0],y_,np.full(14,fx.get('z',.4))],1); out=np.stack([.55*(u-.3)*6,sgn*(6.+4.*(1-u))*np.ones(14),(2.6+4.6*np.sin(PI*np.clip((u-.1)/.95,0,1)))],1)*s_
                pw=(np.c_[pt,np.ones(14)]@Mn.T)[:,:3]; vw=out@Mn[:3,:3].T+np.r_[Bm[:,0]*3.,0]; parts.append((*sheet(pw,vw,int(fx.get('n',1700000)*max(SC,.4)),fx.get('seed',1)+(sgn>0),fx.get('t',1.25),fx.get('wind',15),.11,fx.get('rad',.0085)),fx.get('d',.05)))
        if k=='deckwash':
            n=int(420000*fx.get('s',1)); q=np.stack([rg.uniform(-10,11,n),rg.uniform(-3.4,3.4,n),2+rg.random(n)**2*7,np.ones(n)],1); P=(q@Mn.T)[:,:3]; P+=turb(P,7,1.); V=np.zeros((n,3)); V[:,:2]=WIND*20; V[:,2]=-3; kd=samp(N('rough'),P[:,0]/25,P[:,2]/18+P[:,1]/40)>.2; parts.append((P[kd],V[kd],np.full(kd.sum(),.006),fx.get('d',.22)))
        if k=='cliff':
            pts=land.allc; nn=np.vstack(land.nrm); vd=pts-pos[:2]; dd=np.linalg.norm(vd,axis=1); fd=(vd@(fw[:2]/np.linalg.norm(fw[:2])))/dd; ok=np.flatnonzero((fd>math.cos(half))&(dd<fx.get('rmax',950))&(dd>fx.get('rmin',45))&((nn@-WIND)>-.55)&((nn*vd).sum(1)<20)); r2=np.random.default_rng(fx.get('seed',3)); 
            if len(ok)==0: continue
            for j in range(fx.get('n',9)):
                i=ok[r2.integers(len(ok))]; hgt=fx.get('H',26)*r2.uniform(.35,1.)**1.3*(1.25 if j==0 else 1); m=int(np.clip(9e8/dd[i]**1.05/ fx.get('n',9),50000,1500000)*max(SC,.45)*.9); q=plume((*(pts[i]+nn[i]*7),0.),nn[i],hgt,m,j+fx.get('seed',3)*50,width=r2.uniform(8,20)+hgt*.25)
                parts.append((q[0],q[1],q[2]*math.sqrt(hgt*1.5*(12+hgt*.3)/m)*3.1*2.2,fx.get('d',.17)))
        if k=='plume':
            q=plume((*fx['at'],fx.get('z',0)),np.array(fx['out'])/np.linalg.norm(fx['out']),fx['H'],int(fx.get('n',420000)*max(SC,.4)),fx.get('seed',1),fx.get('w',16),age=fx.get('age',.9)); parts.append((*q,fx.get('d',.8)))
    rn=F.get('rain',.5)
    if rn>0 and not inn:
        n=int(26000*rn); dist=2.5+45*rg.random(n)**.7; xx=(rg.random(n)*W*1.3-.15*W); yy=(rg.random(n)*H*1.4-.2*H); dl=np.stack([(xx-W/2)/K.f,-(yy-H/2)/K.f,-np.ones(n)],-1)@Rm.T; P=pos+dl*dist[:,None]; V=np.zeros((n,3)); V[:,:2]=WIND*17+rg.normal(size=(n,2))*1.6; V[:,2]=-9.5; parts.append((P,V,np.full(n,.0026)*np.sqrt(dist/6),.55))
    if parts and not inn:
        aa,cc=splat(K,dep,parts,Ls,F.get('shutter',1/45)); ft=np.exp(-np.clip(np.minimum(dep,900)/5200*fs,0,3))[...,None]; c=c*(1-aa[...,None])+cc*aa[...,None]*ft+fc*aa[...,None]*(1-ft)
    elif inn and parts:
        parts=[(P[g],V[g],r_[g],np.broadcast_to(d_,g.shape)[g]) for P,V,r_,d_ in parts for g in [np.linalg.norm(P-pos,axis=1)>6]]
        aa,cc=splat(K,np.where(dep<3.2,.1,dep),parts,Ls); c=c*(1-aa[...,None])+cc*aa[...,None]
    if 'cloud' in F:
        q=F['cloud']; TT,CC=clouds(K,np.minimum(dep,1e4),q['base'],q['top'],q['cov'],vis,q.get('k',.028)); c=c*TT[...,None]+CC
    # glare, grade, grain
    hi=np.minimum(c,40.); s_=W/1290; br=np.maximum(hi-.55,0); g=.055*gblur(br,2.2*s_)+.030*gblur(br,8*s_)+.016*gblur(br,28*s_)+.006*gblur(br,90*s_); c=c+g*F.get('glare',1.)
    yy,xx=np.mgrid[0:H,0:W]; vg=1-.16*(((xx/W-.5)*2)**2*.7+((yy/H-.5)*2)**2*.3); o=tonemap(c*vg[...,None],F.get('ev',2.15)); gr=gblur(rg.normal(size=(H,W)).astype(np.float32),.6)*.011; o=np.clip(o+gr[...,None]*(1-.5*o),0,1)
    ou=os.path.join(OUT,id+'.jpg'); os.makedirs(OUT,exist_ok=True); sp=oiio.ImageSpec(W,H,3,'uint8'); sp.attribute('Compression','jpeg:88'); wr=oiio.ImageOutput.create(ou); wr.open(ou,sp); wr.write_image((o*255+.5).astype(np.uint8)); wr.close(); os.remove(fn)
    LK=bpy.data.lights
    print(f'DONE {id} build {t1-t0:.1f} render {t2-t1:.1f} post {time.time()-t2:.1f} | boat z {bz:.1f} pitch {math.degrees(pit):.0f} roll {math.degrees(rol):.0f} cam {pos.round(1)} | mean {o.mean():.3f} p50 {np.median(o):.3f} p99 {np.percentile(o,99):.2f} foam {foam.mean():.2f} z {pz.min():.1f}..{pz.max():.1f}',flush=True)
def halfb_(lx): return B.halfb(lx/10.8)*.93
def hullz(u): return B.hullpt(u,np.full(len(u),.55))
def hash_(s): return sum(ord(ch)*31**i for i,ch in enumerate(s))
ids=list(FR.FRAMES) if A['ids']=='all' else A['ids'].split(',')
for i in ids:
    try: run(i)
    except Exception: import traceback; traceback.print_exc(); print('FAIL',i,flush=True)
