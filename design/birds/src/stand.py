"""The stand: same dark grey surround, soft light and 50 mm lens as sitting 3, scaled to bird size. python args: which views quality"""
import bpy,sys,os,math,time,atexit; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import birdgeo as g; from mathutils import Vector,Matrix,Euler
LOCK='C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/gpu.lock'; GPU=os.environ.get('BIRD_GPU')=='1'; _h=[0]
def lock():
    if not GPU: return
    while not _h[0]:
        try: os.mkdir(LOCK); _h[0]=time.time()
        except FileExistsError: time.sleep(1.5)
def unlock():
    if _h[0]: _h[0]=0; os.rmdir(LOCK)
atexit.register(unlock)
def engine(w,h,spp,exposure=0.,threads=6,bounces=6):
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=bounces; c.sample_clamp_indirect=4; c.caustics_reflective=c.caustics_refractive=False
    if GPU:
        p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
        for d in p.devices: d.use=d.type=='OPTIX'
        c.device='GPU'
        try: c.denoising_use_gpu=True
        except Exception: pass
    else: c.device='CPU'; s.render.threads_mode='FIXED'; s.render.threads=threads
    r=s.render; r.resolution_x=w; r.resolution_y=h; r.resolution_percentage=100; r.use_persistent_data=True; r.image_settings.file_format='JPEG'; r.image_settings.quality=88; s.view_settings.view_transform='AgX'; s.view_settings.look='None'; s.view_settings.exposure=exposure
def cam(pos,to,lens=50,roll=0.):
    s=bpy.context.scene; c=s.camera
    if c is None: c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera=c
    c.data.lens=lens; c.data.clip_start=.01; c.data.clip_end=9000; q=(Vector(to)-Vector(pos)).to_track_quat('-Z','Y'); c.matrix_world=Matrix.Translation(pos)@q.to_matrix().to_4x4()@Matrix.Rotation(roll,4,'Z'); return c
def area(loc,to,size,power,col=(1,1,1)):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new('a',l); o.matrix_world=Matrix.Translation(loc)@(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_matrix().to_4x4(); bpy.context.scene.collection.objects.link(o); return o
def world(col,st=1.):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*col,1); b.inputs[1].default_value=st
K27=(1.,.52,.19); K41=(1.,.83,.66)
def grey():
    world((.0194,.0222,.0232)); f=1/16.   # sitting 3 lights, scaled from a 24 m boat to a 1.4 m bird
    for p,s,e in (((26,-30,26),22,24000),((-32,-22,14),22,11500),((-10,34,24),20,14000),((6,-20,-22),22,9000),((-6,20,-20),22,6000)): area(Vector(p)*f,(0,0,0),s*f,e*f*f)
def lamp(p,to,w,size=.09,col=K27):
    l=bpy.data.lights.new('lamp','SPOT'); l.energy=w; l.color=col; l.spot_size=math.radians(150); l.spot_blend=.5; l.shadow_soft_size=size; o=bpy.data.objects.new('lamp',l); o.matrix_world=Matrix.Translation(p)@(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_matrix().to_4x4(); bpy.context.scene.collection.objects.link(o)
def night():
    world((.55,.60,.66),.0016); l=bpy.data.lights.new('moon','SUN'); l.energy=.007; l.angle=.012; l.color=K41; o=bpy.data.objects.new('moon',l); o.rotation_euler=(Vector((0,0,0))-Vector((.6,.72,.36))).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    lamp((-1.2,-1.6,-3.2),(0,0,0),110); lamp((2.4,-.6,-3.6),(0,0,0),38)
def R(a): return math.radians(a)
def pose(arm,which,up=0.,fore=0.,hand=0.,tip=0.,flex=0.,twist=0.,head=(0,0,0),tail=(0,0),asym=0.,scale=None,bone=None):
    """angles in degrees. up, fore, hand, tip: raise each part of the wing. flex 0..1 folds the wing back. twist: leading edge up"""
    b=arm.pose.bones; M={}
    for s,k in ((1,'.L'),(-1,'.R')):
        f=max(0,min(1,flex+asym*s)); rest=lambda n:arm.data.bones[n+k].matrix_local.to_3x3()
        for n,lift,sweep,tw in (('wing_upper',up,-24*f,twist*.4),('wing_fore',fore,38*f,twist*.3),('wing_hand',hand,-46*f,twist*.2),('wing_tip',tip,-12*f,0)):
            r=rest(n); q=Matrix.Rotation(R(lift)*s,3,'X')@Matrix.Rotation(R(-sweep)*s,3,'Z')@Matrix.Rotation(R(-tw),3,'Y'); b[n+k].rotation_mode='QUATERNION'; b[n+k].rotation_quaternion=(r.inverted()@q@r).to_quaternion()
    def e(n,rx,ry,rz): r=arm.data.bones[n].matrix_local.to_3x3(); q=Euler((R(rx),R(ry),R(rz))).to_matrix(); b[n].rotation_mode='QUATERNION'; b[n].rotation_quaternion=(r.inverted()@q@r).to_quaternion()
    e('neck',head[0]*.4,head[1]*.4,head[2]*.4); e('head',head[0]*.6,head[1]*.6,head[2]*.6); e('tail',tail[1],tail[0],0)
GLIDE=dict(gull=dict(up=11,fore=-7,hand=-9,tip=5,flex=.12,twist=3),fulmar=dict(up=3,fore=-2,hand=-4,tip=2,flex=.03,twist=2))
VIEWS=dict( # camera from, to, lens, size, extra pose, body rotation (roll, pitch, yaw)
 side=((0,-1.62,.10),(-.01,0,.135),50,(1000,750),dict(up=34,fore=6,hand=-4,tip=8),(0,0,0)),
 top=((-.01,0,2.5),(-.01,0,0),50,(1000,750),{},(0,0,0)),
 below=((-.01,0,-2.5),(-.01,0,0),50,(1000,750),{},(0,0,0)),
 front=((2.4,-.42,.12),(0,0,.02),50,(1000,750),{},(0,0,0)),
 head=((.42,-.46,.09),(.185,0,.018),85,(1000,750),{},(0,0,0)),
 bank=((1.2,-1.6,-.4),(0,0,.0),50,(1000,750),{},(-28,-4,8)),
 sit=((.40,-1.0,.16),(-.02,0,.045),50,(1000,750),{},(0,0,0)),
 sitfront=((.72,-.62,.22),(0,0,.05),50,(1000,750),{},(0,0,0)),
 sittop=((-.25,-.75,.65),(-.03,0,.03),50,(1000,750),{},(0,0,0)),
 night=((1.05,-1.36,-1.05),(0,0,.0),50,(1000,750),{},(-10,-4,12)))
if __name__=='__main__':
    a=sys.argv[sys.argv.index('--')+1:]; which=a[0]; views=a[1].split(','); spp=int(a[2]); fresh='fresh' in a; lod=int(os.environ.get('LOD','0')); out=os.environ.get('OUT',g.WORK); q=float(os.environ.get('SCALE','1'))
    bpy.ops.wm.read_factory_settings(use_empty=True); m=g.mats(which,fresh); arm,o,B=(g.makesit if views[0].startswith('sit') else g.make)(which,lod,m); print('TRIS',which,lod,g.tris(o),flush=True); k=g.SPEC[which]['half']/.70
    from collections import Counter; c=Counter()
    for f,p in zip(B.f,B.part): c[p]+=len(f)-2
    print(dict(c))
    lights=None
    for v in views:
        p,t,lens,(w,h),ex,rot=VIEWS[v]; mode='night' if v=='night' else 'grey'
        if mode!=lights:
            for x in [x for x in bpy.data.objects if x.type=='LIGHT']: bpy.data.objects.remove(x)
            (night if mode=='night' else grey)(); lights=mode
        engine(int(w*q),int(h*q),spp,-.4 if mode=='grey' else 0.)
        P=dict(GLIDE[which]); 
        if which=='fulmar' and v=='side': ex=dict(up=30,fore=2,hand=2,tip=4)
        P.update(ex); 
        if not v.startswith('sit'): pose(arm,which,**P)
        arm.rotation_euler=Euler(tuple(map(R,rot))); kk=k*1.04 if v!='head' and not v.startswith('sit') else 1.
        if v=='head': b=g.SPEC[which]['body']; d=b[3][0]-.186; p=(p[0]+d,p[1],p[2]-.008); t=(t[0]+d+.012,t[1],b[3][1]-.004)
        else: p=tuple(x*kk for x in p)
        cam(p,t,lens,roll=0); c=bpy.context.scene.camera
        if v in('top','below'): z=1 if v=='top' else -1; c.matrix_world=Matrix.Translation(p)@Matrix((Vector((0,-z,0)),Vector((1,0,0)),Vector((0,0,z)))).transposed().to_4x4()
        bpy.context.scene.render.filepath=out+('%s-%s%s.jpg'%(which,v,'' if lod==0 else '-lod%d'%lod)); lock(); s=time.time(); bpy.ops.render.render(write_still=True); print('SHOT',v,round(time.time()-s,1),flush=True)
    unlock()
