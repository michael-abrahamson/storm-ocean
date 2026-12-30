"""Shared stand helpers for every land asset. blender -b --python X.py -- key=value ..."""
import bpy,sys,os,math,json,numpy as np
from mathutils import Vector,Matrix
ROOT='C:/Users/Michael/Documents/storm-ocean'; LAND=ROOT+'/design/land'; WORK=LAND+'/work'; TEX=ROOT+'/design/assets/textures'; MOD=ROOT+'/design/assets/models'
S='C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/land'
def args(**d):
    for a in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []):
        k,_,v=a.partition('='); t=type(d.get(k,'')); d[k]=t(v) if t in(int,float) else v
    return d
CPU=os.environ.get('LAND_CPU')=='1'      # LAND_CPU=1: render on the processor, no graphics card and no lock
def reset():
    _im.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; return sc
def gpu(sc,w,h,spp,scale=1.,bounces=6):
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    sc.render.engine='CYCLES'; c=sc.cycles; c.device='GPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=True; c.max_bounces=bounces; c.transparent_max_bounces=24; c.caustics_reflective=c.caustics_refractive=False; c.sample_clamp_indirect=4
    if CPU: c.device='CPU'; c.samples=min(spp,36); c.denoising_use_gpu=False; sc.render.threads_mode='FIXED'; sc.render.threads=8
    r=sc.render; r.resolution_x=int(w*scale); r.resolution_y=int(h*scale); r.resolution_percentage=100; r.use_persistent_data=False
LOCK='C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/gpu.lock'
def lockdir():
    """shared GPU lock, held only while a picture renders"""
    import time
    while not CPU:
        try: os.mkdir(LOCK); return
        except FileExistsError: time.sleep(.5)
def out(sc,path,ev=0,look='AgX - Medium High Contrast',vt='AgX'):
    sc.view_settings.view_transform=vt
    try: sc.view_settings.look=look
    except Exception as e: print('look',e)
    sc.view_settings.exposure=ev; i=sc.render.image_settings; i.file_format='JPEG'; i.quality=88; sc.render.filepath=path; sc.render.use_file_extension=False
    lockdir()
    try: bpy.ops.render.render(write_still=True)
    finally: CPU or os.rmdir(LOCK)
    print('WROTE',path)
def cam(sc,pos,look,lens,clip=6000,roll=0):
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); sc.collection.objects.link(o); o.location=pos; o.rotation_euler=(Vector(look)-Vector(pos)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; c.clip_end=clip; c.clip_start=.02; sc.camera=o; return o
def mesh_np(name,co,faces,uv=None,mat=None,smooth=True,attrs=None):
    """co (n,3); faces (m,3|4); uv per vertex or per corner; attrs per vertex floats"""
    faces=np.asarray(faces,np.int32); m=bpy.data.meshes.new(name); k=faces.shape[1]; n=len(faces)
    m.vertices.add(len(co)); m.vertices.foreach_set('co',np.asarray(co,np.float32).ravel()); m.loops.add(n*k); m.loops.foreach_set('vertex_index',faces.ravel()); m.polygons.add(n); m.polygons.foreach_set('loop_start',np.arange(0,n*k,k,dtype=np.int32))
    if uv is not None:
        l=m.uv_layers.new(name='UVMap'); u=np.asarray(uv,np.float32); u=u[faces.ravel()] if len(u)==len(co) and len(u)!=n*k else u; l.data.foreach_set('uv',u.ravel())
    m.update(calc_edges=True); m.polygons.foreach_set('use_smooth',np.full(n,smooth))
    for a,v in (attrs or {}).items(): m.attributes.new(a,'FLOAT','POINT').data.foreach_set('value',np.asarray(v,np.float32))
    o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o
def tris(o,dg=None):
    m=o.data; return len(m.loops)-2*len(m.polygons)
_im={}
def img(path,data=False):
    if path not in _im: _im[path]=bpy.data.images.load(path); _im[path].colorspace_settings.name='Non-Color' if data else 'sRGB'
    return _im[path]
class NT:
    """tiny node helper: n=NT(mat); n('MULTIPLY',a,b) maths; n.mix(f,a,b); sockets or numbers"""
    def __init__(s,t): s.t=t; t.nodes.clear()
    def node(s,ty,**k):
        n=s.t.nodes.new(ty)
        for a,b in k.items(): setattr(n,a,b)
        return n
    def set(s,sock,v):
        if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,sock)
        elif v is not None:
            if sock.type=='RGBA' and not hasattr(v,'__len__'): v=(v,v,v,1)
            elif sock.type=='RGBA' and len(v)==3: v=(*v,1)
            sock.default_value=v
    def __call__(s,op,*a,clamp=False):
        n=s.node('ShaderNodeMath',operation=op,use_clamp=clamp)
        for i,v in enumerate(a): s.set(n.inputs[i],v)
        return n.outputs[0]
    def ss(s,a,b,x):
        n=s.node('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP'); s.set(n.inputs[0],x)
        if a>b: n.inputs[1].default_value=b;n.inputs[2].default_value=a;n.inputs[3].default_value=1;n.inputs[4].default_value=0
        else: n.inputs[1].default_value=a;n.inputs[2].default_value=b
        return n.outputs[0]
    def mix(s,f,a,b,mode='MIX'):
        n=s.node('ShaderNodeMix',data_type='RGBA',blend_type=mode); n.clamp_factor=True; s.set(n.inputs[0],f); s.set(n.inputs[6],a); s.set(n.inputs[7],b); return n.outputs[2]
    def noise(s,vec,scale,detail=4,rough=.55,out=0):
        n=s.node('ShaderNodeTexNoise'); s.set(n.inputs['Vector'],vec); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough; return n.outputs[out]
    def vscale(s,vec,x,y,z):
        n=s.node('ShaderNodeVectorMath',operation='MULTIPLY'); s.set(n.inputs[0],vec); n.inputs[1].default_value=(x,y,z); return n.outputs[0]
    def box(s,path,vec,data=False,blend=.25):
        n=s.node('ShaderNodeTexImage',projection='BOX',projection_blend=blend); n.image=img(path,data); s.set(n.inputs[0],vec); return n.outputs[0]
    def tex(s,path,vec=None,data=False):
        n=s.node('ShaderNodeTexImage'); n.image=img(path,data); s.set(n.inputs[0],vec); return n.outputs[0]
    def sep(s,v):
        n=s.node('ShaderNodeSeparateXYZ'); s.set(n.inputs[0],v); return n.outputs
    def attr(s,name,o=2):
        n=s.node('ShaderNodeAttribute',attribute_name=name); return n.outputs[o]
def material(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; return m,NT(m.node_tree)
def finish(n,**k):
    b=n.node('ShaderNodeBsdfPrincipled'); o=n.node('ShaderNodeOutputMaterial')
    for a,v in k.items(): n.set(b.inputs[a.replace('_',' ')],v)
    n.t.links.new(b.outputs[0],o.inputs[0]); return b
def plain(name,col,rough=.5,metal=0,**k):
    m,n=material(name); finish(n,Base_Color=col,Roughness=rough,Metallic=metal,**k); return m
def scan(id):
    """load one glTF scan as object; new model = one line in SCANS or its folder name"""
    before=set(bpy.data.objects); d=f'{MOD}/{id}'; f=[x for x in os.listdir(d) if x.lower().endswith(('.gltf','.glb'))][0]; bpy.ops.import_scene.gltf(filepath=d+'/'+f)
    o=[x for x in bpy.data.objects if x not in before and x.type=='MESH']
    if len(o)>1:
        with bpy.context.temp_override(active_object=o[0],selected_editable_objects=o,selected_objects=o): bpy.ops.object.join()
    o=o[0]; mw=o.matrix_world.copy(); o.parent=None; o.data.transform(mw); o.matrix_world=Matrix(); return o
def studio(sc,strength=1.):
    """fair neutral grey stand light: soft even light with a gentle key"""
    n=NT(sc.world.node_tree); bg=n.node('ShaderNodeBackground'); o=n.node('ShaderNodeOutputWorld'); lp=n.node('ShaderNodeLightPath')
    g=n.sep(n.node('ShaderNodeTexCoord').outputs['Generated'])[2]; sky=n('ADD',n('MULTIPLY',n.ss(-.2,1,g),.7*strength),.25*strength)
    n.set(bg.inputs[0],n.mix(lp.outputs[0],(1,1,1),(.0194,.0222,.0232))); n.set(bg.inputs[1],n('ADD',n('MULTIPLY',sky,n('SUBTRACT',1,lp.outputs[0])),lp.outputs[0])); n.t.links.new(bg.outputs[0],o.inputs[0])
def sun(sc,frm,energy,angle=10,col=(1,1,1)):
    l=bpy.data.lights.new('sun','SUN'); l.energy=energy; l.angle=math.radians(angle); l.color=col; o=bpy.data.objects.new('sun',l); o.rotation_euler=Vector(frm).to_track_quat('Z','Y').to_euler(); sc.collection.objects.link(o); return o
