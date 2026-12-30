"""Night scenes for the birds: our own simple sea, boat G, cliff B, and wind driven flight.
blender -b --factory-startup -P scenes.py -- SCENE first last step spp     SCENE: loop1 loop2 loop3 stillA stillB stillC1 stillC2"""
import bpy,sys,os,math,time; sys.dont_write_bytecode=True; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np, birdgeo as g, stand as st; from mathutils import Vector,Matrix,Euler
ROOT='C:/Users/Michael/Documents/storm-ocean/design/'; FPS=25; LEN=8.; PI=math.pi; G=9.81
WF=Vector((math.cos(math.radians(50)),math.sin(math.radians(50)),0))      # where the wind comes from, boat frame
K27=(1.,.60,.27); K41=(1.,.86,.70); D=math.radians; ss=g.ss
def R3(b,p,y): return Matrix.Rotation(y,3,'Z')@Matrix.Rotation(-p,3,'Y')@Matrix.Rotation(b,3,'X')      # bank right side down +, nose up +, heading
# ------------------------------------------------------------ sea: sum of wave trains, evaluated in numpy
class Sea:
    def __init__(s,hs,tp,frm,n=64,seed=3,loop=0.):
        r=np.random.default_rng(seed); f=np.concatenate([np.linspace(.75,1.7,24)/tp,np.geomspace(1.8/tp,.62,n-24)]); w=2*PI*f
        if loop: w=np.maximum(1,np.round(w*loop/(2*PI)))*2*PI/loop
        x=f*tp; S=x**-5.*np.exp(-1.25*x**-4)*3.3**np.exp(-(x-1)**2/(2*.08**2)); df=np.gradient(f); a=np.sqrt(2*S*df); a*=hs/4/np.sqrt((a**2).sum()/2); s.a=a; s.w=w; s.k=w*w/G; th=math.atan2(-frm.y,-frm.x)+r.normal(0,1,n)*(.16+.38*ss(1,4,x)); s.dx=np.cos(th); s.dy=np.sin(th); s.ph=r.uniform(0,2*PI,n); s.q=.82
    def ev(s,x,y,t,fold=False):
        x=np.asarray(x,np.float32); y=np.asarray(y,np.float32); z=np.zeros_like(x); X=x.copy(); Y=y.copy(); J=np.zeros_like(x)
        for a,k,w,dx,dy,p in zip(s.a,s.k,s.w,s.dx,s.dy,s.ph):
            th=(k*dx)*x+(k*dy)*y+(p-w*t); c=np.cos(th).astype(np.float32); n=np.sin(th).astype(np.float32); z+=a*c; X-=s.q*a*dx*n; Y-=s.q*a*dy*n
            if fold: J+=s.q*a*k*c
        return X,Y,z,J
    def h(s,x,y,t):
        u,v=x,y
        for _ in range(5): X,Y,z,_j=s.ev(np.array([u]),np.array([v]),t); u+=x-float(X[0]); v+=y-float(Y[0])
        return float(z[0])
def water():
    m=bpy.data.materials.new('water'); m.use_nodes=True; t=m.node_tree; N=t.nodes; L=t.links; b=N['Principled BSDF']; b.inputs['Base Color'].default_value=(.0035,.0060,.0050,1); b.inputs['Roughness'].default_value=.11; b.inputs['IOR'].default_value=1.33
    uv=N.new('ShaderNodeUVMap'); uv.uv_map='rest'; at=N.new('ShaderNodeAttribute'); at.attribute_name='foam'
    def mp(sx,sy): q=N.new('ShaderNodeMapping'); q.inputs['Rotation'].default_value=(0,0,-D(50)); q.inputs['Scale'].default_value=(sx,sy,1); q.vector_type='TEXTURE'; L.new(uv.outputs[0],q.inputs[0]); return q.outputs[0]
    def nz(v,s,d=6,r=.6): k=N.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value=s; k.inputs['Detail'].default_value=d; k.inputs['Roughness'].default_value=r; L.new(v,k.inputs['Vector']); return k.outputs[0]
    def M(op,a,b=0.):
        k=N.new('ShaderNodeMath'); k.operation=op
        for i,v in enumerate((a,b)):
            if hasattr(v,'node'): L.new(v,k.inputs[i])
            else: k.inputs[i].default_value=v
        return k.outputs[0]
    A=mp(1,2.2); S=mp(7.,1.); bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.9; bp.inputs['Distance'].default_value=.30; L.new(nz(A,1.5,9,.62),bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    lace=nz(A,1.1,8,.72); streak=nz(S,.9,5,.6); fine=nz(A,5.,6,.7); f=M('ADD',M('MULTIPLY',at.outputs[2],.62),M('ADD',M('MULTIPLY',lace,1.5),M('ADD',M('MULTIPLY',streak,1.0),M('MULTIPLY',fine,.9)))); mr=N.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=2.06; mr.inputs[2].default_value=2.42; L.new(f,mr.inputs[0])
    d=N.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(.52,.53,.52,1); L.new(bp.outputs[0],d.inputs['Normal']); mx=N.new('ShaderNodeMixShader'); L.new(mr.outputs[0],mx.inputs[0]); L.new(b.outputs[0],mx.inputs[1]); L.new(d.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],N['Material Output'].inputs[0]); return m
class SeaMesh:
    def __init__(s,sea,c=(0,0),n=620,fine=60,far=900):
        s.sea=sea; u=np.linspace(-1,1,n); q=u*fine+np.sign(u)*np.abs(u)**6*far; s.x,s.y=[a.astype(np.float32) for a in np.meshgrid(q+c[0],q+c[1])]; i=np.arange(n*n).reshape(n,n); f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4).astype(np.int32)
        me=bpy.data.meshes.new('sea'); me.vertices.add(n*n); me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,4,dtype=np.int32)); me.update(calc_edges=True); me.shade_smooth(); a=me.attributes.new('foam','FLOAT','POINT'); uv=me.uv_layers.new(name='rest'); uv.data.foreach_set('uv',np.stack([s.x.ravel(),s.y.ravel()],-1)[f.ravel()].ravel()); s.me=me; s.o=bpy.data.objects.new('sea',me); bpy.context.scene.collection.objects.link(s.o); me.materials.append(water()); J=sea.ev(s.x[::3,::3],s.y[::3,::3],0.,True)[3]; w=np.hypot(s.x[::3,::3]-c[0],s.y[::3,::3]-c[1])<fine*1.5; s.lim=np.percentile(J[w],[80,99.3])
    def set(s,t,z0=0.):
        X,Y,Z,J=s.sea.ev(s.x,s.y,t,True); fo=ss(s.lim[0],s.lim[1],J); s.me.vertices.foreach_set('co',np.stack([X,Y,Z+z0],-1).astype(np.float32).ravel()); s.me.attributes['foam'].data.foreach_set('value',fo.astype(np.float32).ravel()); s.me.update()
def sky(moonfrom,moon=.007,amb=1.):
    s=bpy.context.scene; w=bpy.data.worlds.new('night'); s.world=w; w.use_nodes=True; t=w.node_tree; N=t.nodes; L=t.links; tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,2.6); L.new(tc.outputs['Generated'],mp.inputs[0]); nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=2.1; nz.inputs['Detail'].default_value=8; L.new(mp.outputs[0],nz.inputs['Vector'])
    cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=.38; cr.color_ramp.elements[0].color=(.0020*amb,)*3+(1,); cr.color_ramp.elements[1].position=.72; cr.color_ramp.elements[1].color=(.0080*amb,.0079*amb,.0077*amb,1); L.new(nz.outputs[0],cr.inputs[0]); L.new(cr.outputs[0],N['Background'].inputs[0])
    l=bpy.data.lights.new('moon','SUN'); l.energy=moon; l.angle=.012; l.color=K41; o=bpy.data.objects.new('moon',l); s.collection.objects.link(o); a=D(moonfrom); o.rotation_euler=Vector((math.cos(a)*.94,math.sin(a)*.94,.342)).to_track_quat('Z','Y').to_euler(); return o
def spot(p,to,w,ang=140,size=.09,col=K27,bulb=True):
    l=bpy.data.lights.new('lamp','SPOT'); l.energy=w; l.color=col; l.spot_size=D(ang); l.spot_blend=.7; l.shadow_soft_size=size; o=bpy.data.objects.new('lamp',l); o.matrix_world=Matrix.Translation(p)@(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_matrix().to_4x4(); bpy.context.scene.collection.objects.link(o)
    if bulb:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=size*.9,location=p); b=bpy.context.object; m=bpy.data.materials.new('bulb'); m.use_nodes=True; q=m.node_tree.nodes['Principled BSDF']; q.inputs['Emission Color'].default_value=(*col,1); q.inputs['Emission Strength'].default_value=50; b.data.materials.append(m); b.visible_shadow=False; b.visible_diffuse=False
    return o
def glb(path): 
    old=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); return [o for o in bpy.data.objects if o not in old]
def boat(lod=1): return glb(ROOT+'boats/work/boat-G-lod%d.glb'%lod)
def decklamps(k=1.):   # the real lamp places of boat G: aft gantry and foremast
    for y in (-2.45,2.45): spot((-7.95,y,6.75),(-15,y*1.3,4.6),190*k)
    spot((4.35,-2.45,8.15),(9,-4,2),200*k); spot((3.6,2.45,8.15),(-1,3,2),120*k)
class Drops:
    """flying spray and rain: thin streaks carried by the wind through a box"""
    def __init__(s,c,size,n,vel,seed=1,w=.0013,shut=.013,wrap=True):
        r=np.random.default_rng(seed); s.sz=np.array(size,float); s.c=np.array(c,float); s.p=r.random((n,3)); v=np.array(vel)[None]*(1+.18*r.normal(0,1,(n,1)))+r.normal(0,1.2,(n,3))
        if wrap: v=np.round(v*LEN/s.sz)*s.sz/LEN
        s.v=v; s.L=v*shut*r.uniform(.5,1.2,(n,1)); q=np.cross(s.L,r.normal(0,1,(n,3))); s.q=q/np.linalg.norm(q,axis=1,keepdims=True)*w*r.uniform(.5,1.6,(n,1)); me=bpy.data.meshes.new('drops'); s.me=me; i=np.arange(n)*4; me.from_pydata([(0,0,0)]*(4*n),[],[(a,a+1,a+2,a+3) for a in i]); o=bpy.data.objects.new('drops',me); bpy.context.scene.collection.objects.link(o); o.visible_shadow=False
        m=bpy.data.materials.new('drops'); m.use_nodes=True; t=m.node_tree; N=t.nodes; d=N.new('ShaderNodeBsdfTranslucent'); d.inputs[0].default_value=(.9,.9,.9,1); e=N.new('ShaderNodeBsdfDiffuse'); e.inputs[0].default_value=(.9,.9,.9,1); a=N.new('ShaderNodeMixShader'); t.links.new(d.outputs[0],a.inputs[1]); t.links.new(e.outputs[0],a.inputs[2]); tr=N.new('ShaderNodeBsdfTransparent'); b=N.new('ShaderNodeMixShader'); b.inputs[0].default_value=.22; t.links.new(tr.outputs[0],b.inputs[1]); t.links.new(a.outputs[0],b.inputs[2]); t.links.new(b.outputs[0],N['Material Output'].inputs[0]); me.materials.append(m)
    def set(s,t):
        p=((s.p+s.v*t/s.sz)%1-.5)*s.sz+s.c; s.me.vertices.foreach_set('co',np.stack([p-s.L-s.q,p-s.L+s.q,p+s.q,p-s.q],1).astype(np.float32).ravel()); s.me.update()
# ------------------------------------------------------------ flight
def pspline(ts,vs,t,period=LEN):   # smooth closed curve through the keys
    ts=np.array(ts,float); vs=np.array(vs,float); n=len(ts); j=int(np.searchsorted(ts,t%period,side='right'))-1; T=lambda i:ts[i%n]+period*(i//n); m=lambda i:(vs[(i+1)%n]-vs[(i-1)%n])/(T(i+1)-T(i-1)); h=T(j+1)-T(j); u=(t%period-T(j))/h; return vs[j]*(2*u**3-3*u*u+1)+h*m(j)*(u**3-2*u*u+u)+vs[(j+1)%n]*(3*u*u-2*u**3)+h*m(j+1)*(u**3-u*u)
def wings(which,amp,ph,load=0.,flex=0.,asym=0.,twist=0.,jit=0.):
    """wing angles: a glide pose, bent up a little by the load, plus a flap where the hand lags behind the arm and the wing folds on the way up"""
    P=dict(st.GLIDE[which]); A=(30 if which=='gull' else 21)*amp; s=math.sin(ph); up=math.cos(ph)>0
    P['up']+=A*s+2.5*load+jit; P['fore']+=A*.30*math.sin(ph-.5)+load; P['hand']+=A*.62*math.sin(ph-1.0)+1.5*load; P['tip']+=A*.40*math.sin(ph-1.35)+2*load; P['flex']+=flex+amp*(.30 if which=='gull' else .14)*max(0,math.cos(ph)); P['twist']+=twist-7*amp*math.cos(ph)*-1; P['asym']=asym; return P
def key(arm,f):
    arm.keyframe_insert('location',frame=f); arm.keyframe_insert('rotation_quaternion',frame=f)
    for b in arm.pose.bones:
        if b.rotation_mode=='QUATERNION': b.keyframe_insert('rotation_quaternion',frame=f)
def setbird(arm,which,p,M,P,head=(0,0,0),tail=(0,0),f=None):
    arm.rotation_mode='QUATERNION'; arm.location=p; q=M.to_quaternion(); q0=arm.get('_q'); 
    if q0 is not None and sum(a*b for a,b in zip(q0,q))<0: q=-q
    arm['_q']=tuple(q); arm.rotation_quaternion=q; st.pose(arm,which,head=head,tail=tail,**P)
    if f is not None: key(arm,f)
def hold(pos,t,seed=0,face=None,which='gull',flapenv=None,hz=3.25,gain=1.6):
    """a bird holding its place in the wind. pos(t) is its path; bank, pitch and wing work follow from how it has to move"""
    e=.04; p=pos(t); a=(pos(t+.16+e)-2*pos(t+.16)+pos(t+.16-e))/(e*e); v=(pos(t+e)-pos(t-e))/(2*e); w=face or WF; lat=Vector((-w.y,w.x,0)); al=a.dot(lat); bank=-math.atan2(al*gain,G+a.z); bank=max(-.85,min(.85,bank)); fw=v.dot(w); pitch=D(3)+.035*v.z-.045*a.dot(w)*0+.030*fw; yaw=math.atan2(w.y,w.x)+.05*v.dot(lat); amp=flapenv(t) if flapenv else 0.
    u=2*PI/LEN; j=lambda n,k:math.sin(n*u*t+seed*2.1+k); load=max(-1,min(1.6,a.z/4)); P=wings(which,amp,2*PI*hz*t+seed,load,flex=.10+.07*j(3,0)+.05*j(7,1)+.10*max(0,-load),asym=.10*j(5,2)-.35*bank*.4,twist=1.5*j(9,.4),jit=1.6*j(4,.7)+.9*j(11,2)); hd=(math.degrees(bank)*-.75,-math.degrees(pitch)*.6+2*j(3,1),14*j(1,seed)+6*j(2,1.3)); return p,R3(-bank*-1,pitch,yaw),P,hd,(math.degrees(bank)*.35+3*j(5,.2),4*j(4,1)-10*amp)
def setup(w,h,spp,exposure):
    st.GPU=os.environ.get('BIRD_GPU','1')=='1'; st.engine(w,h,spp,exposure,bounces=4); s=bpy.context.scene; s.render.fps=FPS; s.render.use_motion_blur=True; s.render.motion_blur_shutter=.45; s.cycles.sample_clamp_direct=8; s.cycles.adaptive_threshold=.03; s.view_layers[0].cycles.use_denoising=True
def newbird(which,lod=0,name=None):
    m=[bpy.data.materials.get(which+'_body'),bpy.data.materials.get(which+'_feather')]
    if not m[0]: m=g.mats(which)
    return g.make(which,lod,m,name)[0]
# ------------------------------------------------------------ boat motion seen from the boat: the world tilts and rises the other way
def boatmo(t): u=2*PI/LEN; return D(6.5)*math.sin(u*t+.6)+D(1.6)*math.sin(3*u*t),D(4.)*math.sin(u*t+2.1)+D(1.)*math.sin(2*u*t+.4),1.1*math.sin(u*t+.2)
def worldtilt(t,k=1.): r,p,h=boatmo(t); return Matrix.Rotation(-r*k,4,'X')@Matrix.Rotation(-p*k,4,'Y')@Matrix.Translation((0,0,-h*k))
def gulls(n):
    """places around the stern lamps, each with its own slow wandering and one real event"""
    base=[Vector(v) for v in ((-12.6,-4.3,7.9),(-18.5,-6.8,9.7),(-15.5,-9.0,6.9),(-21,-4.2,6.9),(-25,-10,11.5),(-13.5,-9.6,10.2))][:n]; out=[]
    lat=Vector((-WF.y,WF.x,0))
    for i,b in enumerate(base):
        def pos(t,b=b,i=i):
            u=2*PI/LEN; o=i*1.9; T=t+o*1.3
            # one gust: slides back and sideways while it sinks, then works its way up again
            sl=pspline([0,1.6,2.5,3.3,4.3,5.6,6.8],[0,.05,-.15,-1.05,-1.25,-.55,-.08],T); bk=pspline([0,1.8,2.7,3.5,4.6,6.0,7.0],[0,.05,-.45,-1.0,-.75,-.2,.04],T); dz=pspline([0,1.7,2.4,3.2,4.2,5.4,6.7],[0,.10,.32,-.55,-.62,.10,.10],T)
            q=b+lat*(sl*.8+.10*math.sin(2*u*t+o)+.05*math.sin(5*u*t+2*o))+WF*(bk+.12*math.sin(3*u*t+o*2))+Vector((0,0,dz+.09*math.sin(3*u*t+o)+.05*math.sin(6*u*t+1+o))); return (worldtilt(t,.27)@q.to_4d()).to_3d()
        def env(t,i=i):
            T=(t+i*1.9*1.3)%LEN; return float(ss(3.35,3.65,T)*ss(5.0,4.6,T))*.95+float(ss(6.35,6.5,T)*ss(7.0,6.8,T))*.45
        out.append((pos,env))
    return out
def boatscene(n,t0,cam,to,lens,frames,moon=.007,only=None):
    boat(1); decklamps(); mo=sky(150,moon,.32); sea=SeaMesh(Sea(7.,8.,WF,loop=LEN),(-30,0),fine=70); dr=Drops((-15,0,8),(26,26,14),6500,-WF*26+Vector((0,0,-3))); G_=gulls(n); birds=[newbird('gull',0 if i<4 else 1,'g%d'%i) for i in range(n)]; st.cam(cam,to,lens)
    m0=mo.matrix_world.copy()
    for f in range(frames[0]-1,frames[1]+2):
        t=f/FPS+t0
        for i,b in enumerate(birds): p,M,P,h,tl=hold(G_[i][0],t,i,flapenv=G_[i][1]); setbird(b,'gull',p,M,P,h,tl,f)
    def upd(f): t=f/FPS+t0; sea.set(t); sea.o.matrix_world=worldtilt(t); dr.set(t)
    return upd
# ------------------------------------------------------------ fulmar over the waves: the bank comes first, the turn is worked out from it
def soar(sea,dur,start,head,keysb,keysh,burst,V=12.5,wind=26.):
    dt=1/200.; n=int((dur+1)/dt); x,y=start; psi=head; out=[]; base=None; bk=0.; z=None; vz=0.
    for i in range(n):
        t=i*dt; want=float(np.interp(t,*keysb)); bk+=(want-bk)*dt/.16; psi+=G*math.tan(D(bk))/V*dt; spd=V+2.5*math.sin(t*.9); x+=spd*.66*math.cos(psi)*dt; y+=spd*.66*math.sin(psi)*dt
        if i%4==0: hw=max(sea.h(x,y,t),sea.h(x+3*math.cos(psi),y+3*math.sin(psi),t+.2)-.15)
        tgt=hw+float(np.interp(t,*keysh)); 
        if z is None: z=tgt
        acc=max(-7.,min(9.,9.*(tgt-z)-5.2*vz)); vz+=acc*dt; z+=vz*dt; out.append((t,x,y,z,psi,bk,vz,acc,burst(t)))
    return np.array(out)
def rec(S,t): i=min(len(S)-1,max(0,t*200)); a=int(i); b=min(a+1,len(S)-1); return S[a]+(S[b]-S[a])*(i-a)
def fly(arm,S,t,f,which='fulmar',seed=0.,hz=4.6):
    _,x,y,z,psi,bk,vz,acc,am=rec(S,t); pitch=math.atan2(vz,12.5)*.8+D(2.5); P=wings(which,am,2*PI*hz*t+seed,max(-1,min(1.5,acc/5+(1/math.cos(D(bk))-1)*2)),flex=.03+.03*math.sin(2.7*t+seed),asym=.05*math.sin(3.7*t),twist=1.2*math.sin(5.1*t),jit=.8*math.sin(6.3*t+seed)); setbird(arm,which,(x,y,z),R3(-D(bk),pitch,psi),P,(D(0)+bk*.75,-math.degrees(pitch)*.5,-bk*.18),(-bk*.25,2*math.sin(2*t)),f)
def waves(frames):
    sea=Sea(8.5,13.,Vector((.35,.94,0)),seed=8); sm=SeaMesh(sea,(0,16),n=700,fine=75); sky(75,.006,2.3); bpy.data.lights['moon'].angle=.10; cam0=None
    S=soar(sea,8.4,(-30,24),D(-22),([0,.9,1.5,2.6,3.2,4.3,4.9,5.7,6.2,7.4,8.5],[6,4,24,28,-4,-34,-38,-6,16,30,26]),([0,1.4,2.6,3.6,4.4,5.4,6.4,7.4,9],[.75,.55,.7,1.9,3.4,2.4,.8,.55,1.2]),lambda t:float(ss(.25,.4,t)*ss(1.15,.95,t)+ss(3.0,3.15,t)*ss(3.95,3.75,t)+ss(6.9,7.05,t)*ss(7.7,7.5,t))*.85)
    q=rec(S,3.9); cx,cy=q[1]+11*math.sin(q[4]),q[2]-11*math.cos(q[4]); cam0=Vector((cx,cy,2.0+max(sea.h(cx,cy,k*.25) for k in range(33)))); print('PATH',[tuple(round(float(v),1) for v in rec(S,t)[1:6]) for t in range(0,9)],'CAM',cam0,flush=True); bird=newbird('fulmar'); aim=None; dr=Drops((cam0.x,cam0.y+25,3.5),(80,34,11),6000,Vector((-.35,-.94,0))*26+Vector((0,0,-2.5)),wrap=False,w=.0013)
    for q,w in ((cam0+Vector((-4,.5,1.4)),900),(cam0+Vector((4,.5,1.4)),900)): spot(q,(q.x+(q.x-cam0.x)*4,cam0.y+22,1),w*1.1,150,.12,bulb=False)
    c=st.cam(cam0,(0,0,0),112); c.rotation_mode='QUATERNION'; r=None; lo,hi=frames
    for f in range(-20,hi+2):
        t=max(0,f/FPS); s=rec(S,min(t+.10,8.8)); T=Vector(s[1:4])+Vector((0,0,-.35)); aim=T if aim is None else aim.lerp(T,.32)      # the watcher's pan lags a little
        if f>=lo-1: q=(aim-cam0).to_track_quat('-Z','Y'); w=Euler((.004*math.sin(f*.31),.004*math.sin(f*.23+1),.006*math.sin(f*.17))).to_quaternion(); c.location=cam0; c.rotation_quaternion=q@w; c.keyframe_insert('rotation_quaternion',frame=f); fly(bird,S,t,f)
    def upd(f): sm.set(f/FPS); dr.set(f/FPS)
    return upd
# ------------------------------------------------------------ the cliff
LAMP=Vector((-380.,195.,48.))
def cliffwin(win,box,soft):
    """the project's own cliff B at full detail in a window, the way its close picture is made (read only)"""
    sys.path.insert(0,ROOT+'land/src'); import cliffscene as cs
    cs.cliffmesh(.3,wet=1.,win=win); o=max((q for q in bpy.data.objects if q.type=='MESH' and q.name.startswith('cliff')),key=lambda q:len(q.data.polygons)); m=o.modifiers.new('worn','SMOOTH'); m.factor=.5; m.iterations=soft; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='worn'); print('CLIFF',len(o.data.polygons),flush=True); return o
def cliff():
    o=[q for q in glb(ROOT+'land/work/cliff_lod0.glb') if q.type=='MESH'][0]
    for m in o.data.materials:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED': n.inputs['Specular IOR Level'].default_value=.45
    return o
def ledges(o,cam,box,seed=2,need=.16):
    """flat steps big enough for a bird, with free air above and in sight of the camera"""
    from mathutils.bvhtree import BVHTree
    me=o.data; mw=o.matrix_world; V=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',V); V=V.reshape(-1,3)@np.array(mw.to_3x3()).T+np.array(mw.translation); n=len(me.polygons); lv=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv); F=lv.reshape(n,-1); keep=((V[F[:,0]]>np.array(box[0])-3)&(V[F[:,0]]<np.array(box[1])+3)).all(1); F=F[keep]; T=F.tolist(); bv=BVHTree.FromPolygons(V.tolist(),T); N=np.empty(n*3,np.float32); me.polygons.foreach_get('normal',N); N=N.reshape(-1,3)[keep]@np.array(mw.to_3x3()).T; C=V[F].mean(1); lo,hi=np.array(box[0]),np.array(box[1]); ix=np.where((N[:,2]>.55)&(C>lo).all(1)&(C<hi).all(1))[0]; r=np.random.default_rng(seed); r.shuffle(ix); out=[]; up=Vector((0,0,1))
    for i in ix:
        c=Vector(C[i])+up*.3; hs=[]; ok=True
        for dx,dy in ((0,0),(need,0),(-need,0),(0,-.10),(0,.10)):
            h=bv.ray_cast(c+Vector((dx,dy,0)),-up,1.); 
            if h[0] is None: ok=False; break
            hs.append(h[0].z)
        if not ok or max(hs)-min(hs)>.13: continue
        z=max(hs)-.01; p=Vector((c.x,c.y,z)); q=p+up*.14
        if bv.ray_cast(q,up,.35)[0] or any(bv.ray_cast(q,Vector((a,0,0)),.24)[0] for a in (1,-1)): continue
        d=(Vector(cam)-q); h=bv.ray_cast(q,d.normalized(),d.length)
        if h[0] is not None: continue
        h=bv.ray_cast(q,(LAMP-q).normalized(),400.); out.append((p,h[0] is None,float(np.ptp(hs))))
    return out,bv
def beam(w=2.4e6):
    l=bpy.data.lights.new('beam','SPOT'); l.energy=w; l.spot_size=D(40); l.spot_blend=1.; l.shadow_soft_size=.25; l.color=(1,.965,.88); o=bpy.data.objects.new('beam',l); bpy.context.scene.collection.objects.link(o); return o
def aimbeam(o,P,off):
    q=(Vector(P)-LAMP); q=Matrix.Rotation(off,3,'Z')@q; o.matrix_world=Matrix.Translation(LAMP)@q.to_track_quat('-Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((.15,1,1,1))
def sitter(i,p,yaw,mats,lod=0,**kw):
    a,o,B=g.makesit('fulmar',lod,mats,'sit%d'%i,**kw); low=min(v[2] for v in B.v); a.location=p-Vector((0,0,low+.012)); a.rotation_mode='QUATERNION'; a.rotation_quaternion=Matrix.Rotation(yaw,3,'Z').to_quaternion(); a['z']=a.location.z; return a
def shuffle(a,p0,yaw,t,seed,f):
    """sits, looks about in quick head turns, now and then a small shuffle on its belly"""
    r=np.random.default_rng(seed); u=t/LEN; ks=np.sort(r.uniform(.3,7.6,5)); vs=np.concatenate([[0],r.uniform(-48,48,4),[0]]); hv=0.; hn=0.; vn=np.concatenate([[0],r.uniform(-12,14,4),[0]])
    for k in range(5): s=float(ss(ks[k],ks[k]+.22,t)); hv+=(vs[k+1]-vs[k])*s; hn+=(vn[k+1]-vn[k])*s
    t1=r.uniform(1.2,3.4); t2=t1+r.uniform(2.4,3.); d=.045*(float(ss(t1,t1+.7,t))-float(ss(t2,t2+.7,t))); act=float(ss(t1,t1+.1,t)*ss(t1+.8,t1+.65,t)+ss(t2,t2+.1,t)*ss(t2+.8,t2+.65,t)); w=math.sin(2*PI*3.*t)*act
    M=Matrix.Rotation(yaw,3,'Z'); a.location=Vector(p0)+M@Vector((d,.004*w,.007*abs(w)))+Vector((0,0,.0015*math.sin(2*PI*5*u))); a.rotation_quaternion=(M@Matrix.Rotation(D(5)*w,3,'X')@Matrix.Rotation(D(-1.5)*act,3,'Y')).to_quaternion(); a.keyframe_insert('location',frame=f); a.keyframe_insert('rotation_quaternion',frame=f)
    b=a.pose.bones; dat=a.data.bones
    for n,e in (('neck',(0,-hn*.4-6*act,hv*.45)),('head',(0,-hn*.6,hv*.55)),('tail',(3*w,0,0))): R=dat[n].matrix_local.to_3x3(); q=Euler(tuple(map(D,e))).to_matrix(); b[n].rotation_mode='QUATERNION'; b[n].rotation_quaternion=(R.inverted()@q@R).to_quaternion(); b[n].keyframe_insert('rotation_quaternion',frame=f)
def beamtimes(t):   # the lamp shows groups of quick flashes (Galley Head: five in 20 s). offsets in radians for the two passes in our 8 s
    return min((t-1.6,t-5.6),key=abs)
def cliffbase(cam,to,lens,win,box,frame_moon=.03):
    o=cliffwin(win,box,9 if win[3]<.03 else 3); sky(170,frame_moon,.7); l=bpy.data.objects['moon']; b=D(280); a=D(20); l.rotation_euler=Vector((math.sin(b)*math.cos(a),math.cos(b)*math.cos(a),math.sin(a))).to_track_quat('Z','Y').to_euler(); st.cam(cam,to,lens); return o
def pickledges(o,cam,box,n,gap,spread=9.,seed=2):
    c,bv=ledges(o,cam,box,seed); c=[q for q in c if q[1]]; print('LEDGES',len(c),flush=True); best=[]
    for i in range(min(len(c),400)):      # the group of n that sits closest together without touching
        p0=c[i][0]; near=sorted((q[0] for q in c if (q[0]-p0).length<spread),key=lambda p:(p-p0).length); got=[]
        for p in near:
            if all((p-q).length>gap for q in got): got.append(p)
            if len(got)==n: break
        if len(got)==n:
            s=sum((p-p0).length for p in got)
            if not best or s<best[0]: best=(s,got)
    return best[1],c,bv
if __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:]; name=a[0]; f0,f1,step,spp=map(int,a[1:5]); q=float(os.environ.get('SCALE','1')); bpy.ops.wm.read_factory_settings(use_empty=True); W,H,EX=960,540,3.4; ext=''
    fr=(f0,f1)
    if name=='loop1': upd=boatscene(1,0,(-4.9,-3.3,5.6),(-13.0,-3.75,7.75),46,fr)
    elif name=='loop2': upd=waves(fr); EX=3.2
    elif name in('loop3','stillA','stillC1'):
        box=((-112,335,14),(-94,420,25)) if name=='loop3' else ((-114,335,20),(-88,420,40)); cam=Vector((-92,325,20)) if name=='loop3' else Vector((-84,285,12)); o=cliffbase(cam,(-66,356,25),50,(-109.5,-99.5,22.5,.021) if name=='loop3' else (-114,-90,42,.045),box); n=5 if name=='loop3' else 9; P,cs,bv=pickledges(o,cam,box,n,.62 if name=='loop3' else .9,6 if name=='loop3' else 14); mid=sum(P,Vector())/len(P); print('SPOTS',[tuple(round(v,1) for v in p) for p in P],flush=True); ms=g.mats('fulmar'); r=np.random.default_rng(5); S=[]
        for i,p in enumerate(P):
            fd=(cam-p); yaw=math.atan2(fd.y,fd.x)+r.choice([-1,1])*r.uniform(.5,1.25); s=sitter(i,p,yaw,ms,0,body=float(r.uniform(12,20)),neck=float(r.uniform(56,74)),headup=float(r.uniform(-8,4))); S.append((s,Vector((p.x,p.y,s.location.z)),yaw,i*7+3))
        if name=='loop3': cam=mid+(cam-mid).normalized()*8.; c=st.cam(cam+Vector((0,0,.15)),mid+Vector((0,0,.05)),98)
        else: W,H=(1290,540) if name=='stillA' else (642,540); cam=mid+(cam-mid).normalized()*40.; st.cam(cam,mid+Vector((0,0,.5 if name=='stillA' else .2)),150 if name=='stillA' else 130)
        be=beam(); [be.keyframe_insert(k,frame=0) for k in()] ; fl=[]
        for f in range(f0-1,f1+2):
            for s,p,y,sd in S: shuffle(s,p,y,f/FPS,sd,f)
        if name!='loop3':
            to=(cam-mid).normalized(); rt=Vector((0,0,1)).cross(to).normalized(); up=to.cross(rt); k=1. if name=='stillA' else .6
            for i,(a_,b_,c_,b,h) in enumerate(((-2.6,.9,7,-32,2.6),(2.7,1.1,5,24,.5),(-1.3,-.75,9,-16,3.4))[:3 if name=='stillA' else 1]):      # right, up, towards us, bank, heading
                w=newbird('fulmar',0,'w%d'%i); setbird(w,'fulmar',mid+rt*a_*k+up*(b_+.4)*k+to*c_,R3(D(b),D(4),h),wings('fulmar',(0,.6,0)[i],1.2,.5,twist=2),(b*-.7,0,8),(0,3))
        def upd(f):
            t=f/FPS if name=='loop3' else 1.6; k=beamtimes(t); aimbeam(be,mid,k*.17); be.data.energy=2.4e6
        EX=2.5
    elif name in('stillB','stillC2'):
        W,H=(1290,540) if name=='stillB' else (642,540); upd=boatscene(6 if name=='stillB' else 4,2.4,(-5.6,-3.4,5.7),(-13.0,-4.5,8.3),28 if name=='stillB' else 34,fr)
    setup(int(W*q),int(H*q),spp,EX); s=bpy.context.scene; out=g.WORK+'frames/'+name+'/'; os.makedirs(out,exist_ok=True); t0=time.time()
    for f in range(f0,f1+1,step):
        s.frame_set(f); upd(f); s.render.filepath=out+'%04d.jpg'%f; s.render.image_settings.quality=94
        if st.GPU:
            if st._h[0] and time.time()-st._h[0]>45: st.unlock(); time.sleep(5)
            st.lock()
        bpy.ops.render.render(write_still=True)
    st.unlock(); print('DONE',name,round((time.time()-t0)/max(1,len(range(f0,f1+1,step))),2),'s a frame',flush=True)
