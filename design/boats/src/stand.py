"""The shared stand: same camera and light for every boat. Boats: bow +X, port +Y, Z up, metres, origin at waterline centre."""
import bpy,os,time,atexit,math,sys
from mathutils import Vector,Matrix,Euler
R='C:/Users/Michael/Documents/storm-ocean/design/'; OUT=R+'boats/'; WORK=OUT+'work/'; TEX=R+'assets/textures/'; MOD=R+'assets/models/'
SCR='C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/'; LOCK=SCR+'gpu.lock'; TMP=SCR+'boats/'
_held=[0]
CPU=os.environ.get('BOATS_CPU')=='1'   # for when the card is busy: only the 8 small processor cores, no GPU, so no lock
if CPU:
    import ctypes; k=ctypes.windll.kernel32; k.GetCurrentProcess.restype=ctypes.c_void_p; k.SetProcessAffinityMask(ctypes.c_void_p(k.GetCurrentProcess()),ctypes.c_size_t(0xFF000))
def lock():
    if CPU: return
    if _held[0]:
        if time.time()-_held[0]<200: return
        unlock(); time.sleep(4)
    while True:
        try: os.mkdir(LOCK); _held[0]=time.time(); return
        except FileExistsError: time.sleep(1.5)
def unlock():
    if _held[0]:
        _held[0]=0
        try: os.rmdir(LOCK)
        except OSError: pass
atexit.register(unlock)
def kelvin(k):
    return {2700:(1.0,.52,.19),4100:(1.0,.83,.66),6500:(1,1,1)}[k]
def cycles(samples=96):
    s=bpy.context.scene; s.render.engine='CYCLES'; p=bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    if CPU: s.render.threads_mode='FIXED'; s.render.threads=8
    c=s.cycles; c.device='CPU' if CPU else 'GPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'
    try: c.denoising_use_gpu=not CPU
    except Exception: pass
    c.max_bounces=6; c.transparent_max_bounces=16; c.sample_clamp_indirect=4; c.caustics_reflective=False; c.caustics_refractive=False
    s.render.use_persistent_data=True; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=88
def shot(path,w,h,cam,target,lens=50,samples=96,ev=0,scale=1,look='AgX'):
    s=bpy.context.scene; c=s.camera
    if c is None:
        c=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera=c
    c.data.lens=lens; c.data.clip_end=3000; c.data.clip_start=.05; c.location=cam; c.rotation_euler=(Vector(target)-Vector(cam)).to_track_quat('-Z','Y').to_euler()
    s.render.resolution_x=int(w*scale); s.render.resolution_y=int(h*scale); s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG' if path.endswith('.png') else 'JPEG'; s.view_settings.view_transform=look; s.view_settings.exposure=ev; s.cycles.samples=samples; s.render.filepath=path
    lock(); t=time.time(); bpy.ops.render.render(write_still=True); print('SHOT',os.path.basename(path),round(time.time()-t,1),flush=True)
def area(name,loc,to,size,power,col=(1,1,1)):
    l=bpy.data.lights.new(name,'AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new(name,l); o.location=loc
    o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o
def world(col,st):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*col,1); b.inputs[1].default_value=st
def grey(zmin,floor=True):
    """soft even studio light on a dark grey turntable"""
    world((.0194,.0222,.0232),1.0)   # 26292a linear
    m=bpy.data.materials.new('stand'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.0194,.0222,.0232,1); b.inputs['Roughness'].default_value=.75
    if floor:
        # the floor melts into the backdrop colour far away, so there is no horizon line
        t=m.node_tree; N=t.nodes; L=t.links; tc=N.new('ShaderNodeTexCoord'); ln=N.new('ShaderNodeVectorMath'); ln.operation='LENGTH'; mr=N.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=15; mr.inputs[2].default_value=48
        em=N.new('ShaderNodeEmission'); em.inputs[0].default_value=(.0194,.0222,.0232,1); mx=N.new('ShaderNodeMixShader'); gm=N.new('ShaderNodeNewGeometry')
        L.new(gm.outputs['Position'],ln.inputs[0]); L.new(ln.outputs['Value'],mr.inputs[0]); L.new(mr.outputs[0],mx.inputs[0]); L.new(b.outputs[0],mx.inputs[1]); L.new(em.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],N['Material Output'].inputs[0])
        dg=bpy.context.evaluated_depsgraph_get(); sc=bpy.context.scene; hits=[]
        for x in (-7.5,-2.5,2.5,6.5):
            z=[sc.ray_cast(dg,Vector((x,y,zmin-1)),Vector((0,0,1)))[:2] for y in (-.12,0,.12)]; z=[h[1].z for h in z if h[0]]
            if z: hits.append((x,min(z)))
        bpy.ops.mesh.primitive_cylinder_add(vertices=128,radius=14,depth=.3,location=(0,0,zmin-.55)); bpy.context.object.data.materials.append(m); bpy.context.object.name='stand'
        for x,z in hits:
            h=z-zmin+.4; bpy.ops.mesh.primitive_cube_add(size=1,location=(x,0,zmin-.4+h/2)); o=bpy.context.object; o.scale=(.5,1.3,h); o.data.materials.append(m); o.name='block'
        bpy.ops.mesh.primitive_plane_add(size=900,location=(0,0,zmin-.7)); bpy.context.object.data.materials.append(m); bpy.context.object.name='floor'
    area('key',(26,-30,26),(0,0,2),22,24000); area('fill',(-32,-22,14),(0,0,2),22,11500); area('back',(-10,34,24),(0,0,3),20,14000)
    if not floor: area('low',(6,-20,-22),(0,0,-1),22,12000); area('low2',(-6,20,-20),(0,0,-1),22,7000)
SIDE=((23.4,-37.4,9.6),(.2,0,4.0))
def fit(objs):
    """world min and max of objects"""
    dg=bpy.context.evaluated_depsgraph_get(); lo=Vector((1e9,)*3); hi=-lo
    for o in objs:
        if o.type!='MESH': continue
        for c in o.bound_box:
            p=o.matrix_world@Vector(c)
            for i in range(3): lo[i]=min(lo[i],p[i]); hi[i]=max(hi[i],p[i])
    return lo,hi
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
