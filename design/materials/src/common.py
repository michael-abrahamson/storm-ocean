"""Shared helpers: graphics card lock, Cycles set-up, picture in and out, the project's own tone curve."""
import bpy, os, sys, time, math, numpy as np, OpenImageIO as oiio
from mathutils import Matrix, Vector
sys.dont_write_bytecode=True
ROOT="C:/Users/Michael/Documents/storm-ocean/"; TEX=ROOT+"design/assets/textures/"; OUT=ROOT+"design/materials/"
SP="C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/"; TMP=SP+"mat/"; LOCK=SP+"gpu.lock"
sys.path.insert(0,ROOT+"design/looks/src/final")   # read only: same noise, sea and tone curve as the chosen look
from lib import tonemap,samp,spec_noise,smooth,gblur,Tile,Cam
HELD=[0.]; CPU='dev=cpu' in sys.argv   # a processor render needs no graphics card lock
def lock():
    if CPU: return
    if HELD[0] and time.time()-HELD[0]>200: unlock(); time.sleep(5)
    while not HELD[0]:
        try: os.mkdir(LOCK); HELD[0]=time.time(); open(TMP+f'holding-{os.getpid()}','w').close()
        except FileExistsError: time.sleep(1)
def unlock():
    if HELD[0]: os.rmdir(LOCK); HELD[0]=0.; os.remove(TMP+f'holding-{os.getpid()}')
def setup(w,h,spp,bounces=6):
    bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; S.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='OPTIX'; p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    c=S.cycles; c.device='CPU' if CPU else 'GPU'; c.samples=spp; c.use_adaptive_sampling=False; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_use_gpu=not CPU
    c.max_bounces=bounces; c.diffuse_bounces=2; c.glossy_bounces=4; c.transmission_bounces=8; c.transparent_max_bounces=24; c.sample_clamp_indirect=3; c.sample_clamp_direct=20; c.caustics_reflective=False; c.caustics_refractive=False
    S.render.resolution_x=w; S.render.resolution_y=h; S.render.use_persistent_data=False; S.view_layers[0].use_pass_z=True
    S.render.image_settings.file_format='OPEN_EXR'; S.render.image_settings.color_depth='32'; S.view_settings.view_transform='Raw'
    try: S.world=bpy.data.worlds.new('w'); S.world.use_nodes=True
    except Exception: pass
    return S
def render(fn):
    S=bpy.context.scene; S.render.filepath=fn; lock(); bpy.ops.render.render(write_still=True); return readimg(fn)
def readimg(fn):
    b=oiio.ImageBuf(fn); return b.get_pixels(oiio.FLOAT)[...,:3]
def resize(a,w,h):
    a=np.ascontiguousarray(a,np.float32); b=oiio.ImageBuf(oiio.ImageSpec(a.shape[1],a.shape[0],a.shape[2],oiio.FLOAT)); b.set_pixels(oiio.ROI(0,a.shape[1],0,a.shape[0],0,1,0,a.shape[2]),a)
    return oiio.ImageBufAlgo.resize(b,'triangle',0,oiio.ROI(0,w,0,h,0,1,0,a.shape[2])).get_pixels(oiio.FLOAT)
def writejpg(fn,a):
    a=np.ascontiguousarray(np.clip(a,0,1),np.float32); o=oiio.ImageBuf(oiio.ImageSpec(a.shape[1],a.shape[0],3,oiio.UINT8)); o.set_pixels(oiio.ROI(0,a.shape[1],0,a.shape[0],0,1,0,3),a); o.specmod().attribute('Compression','jpeg:88'); o.write(fn)
def mesh(name,P,F,uv=None,mat=None,smoothf=True,attrs=None):
    me=bpy.data.meshes.new(name); P=np.asarray(P,np.float32).reshape(-1,3); F=np.asarray(F,np.int32); n=F.shape[1]
    me.vertices.add(len(P)); me.vertices.foreach_set('co',P.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,n,dtype=np.int32))
    me.update(calc_edges=True)
    if smoothf: me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if uv is not None: l=me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv',np.asarray(uv,np.float32).reshape(-1,2)[F.ravel()].ravel())
    for k,v in (attrs or {}).items(): a=me.attributes.new(k,'FLOAT','POINT'); a.data.foreach_set('value',np.asarray(v,np.float32).ravel())
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o
def gridf(nr,nc):
    i=np.arange(nr*nc).reshape(nr,nc); return np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
class NT:
    """tiny node helper: n('Type',{input:value or socket},prop=...) returns the node"""
    def __init__(s,t): s.t=t
    def n(s,ty,inp=None,**pr):
        d=s.t.nodes.new('ShaderNode'+ty)
        for k,v in pr.items(): setattr(d,k,v)
        for k,v in (inp or {}).items():
            q=d.inputs[k]
            if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,q)
            elif v is not None: q.default_value=v
        return d
    def m(s,op,a,b=None,c=None,clamp=False): return s.n('Math',{i:x for i,x in enumerate((a,b,c)) if x is not None},operation=op,use_clamp=clamp).outputs[0]
    def rng(s,x,a,b,c=0.,d=1.): return s.n('MapRange',{0:x,1:a,2:b,3:c,4:d},interpolation_type='SMOOTHSTEP').outputs[0]
    def mix(s,f,a,b,blend='MIX'): r=s.n('Mix',data_type='RGBA',blend_type=blend); [s.put(r.inputs[i],v) for i,v in ((0,f),(6,a),(7,b))]; return r.outputs[2]
    def mixf(s,f,a,b): r=s.n('Mix',data_type='FLOAT'); [s.put(r.inputs[i],v) for i,v in ((0,f),(2,a),(3,b))]; return r.outputs[0]
    def put(s,q,v):
        if isinstance(v,bpy.types.NodeSocket): s.t.links.new(v,q)
        else: q.default_value=(*v,1.) if isinstance(v,tuple) and len(v)==3 and q.type=='RGBA' else v
def newmat(name):
    m=bpy.data.materials.new(name)
    try: m.use_nodes=True
    except Exception: pass
    m.node_tree.nodes.clear(); return m,NT(m.node_tree)
