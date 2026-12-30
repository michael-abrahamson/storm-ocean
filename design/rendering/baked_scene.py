"""blender -b --python baked_scene.py -- out=DIR   Lamp light with and without the bounced part that a light bake would store.
off = lamps reach a surface once, plus one flat dim fill (what a live lamp with shadows gives); on = all bounces followed."""
import bpy,sys,math,numpy as np
from mathutils import Vector
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]);OUT=A['out'];D='C:/Users/Michael/Documents/storm-ocean/design/'
def setup():
    S=bpy.context.scene;S.render.engine='CYCLES';p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='OPTIX';p.get_devices()
    for d in p.devices: d.use=d.type=='OPTIX'
    c=S.cycles;c.device='GPU';c.samples=384;c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.sample_clamp_indirect=5;S.render.resolution_x=1600;S.render.resolution_y=900;S.render.resolution_percentage=100;S.view_settings.view_transform='Raw';S.render.image_settings.file_format='OPEN_EXR';S.render.image_settings.color_depth='32'
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;return S,next(n for n in w.node_tree.nodes if n.type=='BACKGROUND')
def cam(S,e,t,f):
    c=bpy.data.cameras.new('q');o=bpy.data.objects.new('q',c);S.collection.objects.link(o);S.camera=o;c.angle=math.radians(f);c.clip_start=.03;e=Vector(e);o.location=e;o.rotation_euler=(Vector(t)-e).to_track_quat('-Z','Y').to_euler()
def shoot(S,bg,name):
    import OpenImageIO as oiio
    S.render.image_settings.media_type='MULTI_LAYER_IMAGE';S.render.image_settings.file_format='OPEN_EXR_MULTILAYER';bpy.context.view_layer.use_pass_diffuse_color=True;R={}
    for v in('off','on'):
        b=0 if v=='off' else 8;S.cycles.diffuse_bounces=b;S.cycles.max_bounces=max(b,4);S.cycles.glossy_bounces=1 if v=='off' else 4;S.cycles.transmission_bounces=4;bg.inputs[0].default_value=(.018,.0187,.0193,1);bg.inputs[1].default_value=1
        f=OUT+'/%s-%s.exr'%(name,v);S.render.filepath=f;bpy.ops.render.render(write_still=True);i=oiio.ImageInput.open(f);m=0;G={}
        while i.seek_subimage(m,0): G[i.spec().channelnames[0].split('.')[1]]=np.array(i.read_image(m,0,0,3,oiio.FLOAT)).reshape(900,1600,3);m+=1
        i.close();R[v]=G['Combined'];R['alb']=np.clip(G['Diffuse Color'],0,1)
    k=np.maximum(R['on']-R['off'],0).reshape(-1,3).mean(0)/R['alb'].reshape(-1,3).mean(0);fill=R['off']+R['alb']*k;print('OK',name,'fill',k,'mean on',R['on'].mean(),'mean off with fill',fill.mean(),flush=True)
    for v,im in(('none',R['off']),('off',fill),('on',R['on'])): np.concatenate([im,np.ones((900,1600,1))],-1).astype(np.float32).tofile(OUT+'/%s-%s.bin'%(name,v))
def area(obs): return sum(p.area*abs(o.matrix_world.determinant())**(2/3) for o in obs for p in o.data.polygons)
bpy.ops.wm.open_mainfile(filepath=D+'boats/work/G-baked.blend');S,bg=setup();ins=[o for o in bpy.data.objects if o.type=='MESH' and (o.name.startswith('wheelhouse_inside') or o.name in('wheelhouse','wheelhouse.001'))];print('AREA wheelhouse',round(area(ins),1),'m2',flush=True)
cam(S,(-6.35,1.15,6.45),(-3.0,-.55,5.75),72);shoot(S,bg,'wheelhouse')
bpy.ops.wm.read_factory_settings(use_empty=True);S,bg=setup();bpy.ops.import_scene.gltf(filepath=D+'land/work/tower_lod0.glb');ms=[o for o in bpy.data.objects if o.type=='MESH'];
print('AREA tower',round(area(ms),1),'m2',[o.name for o in ms][:20],flush=True)
def L(p,e,k,spot=None,size=.08):
    l=bpy.data.lights.new('l','SPOT' if spot else 'POINT');l.energy=e;l.color=k;l.shadow_soft_size=size;o=bpy.data.objects.new('l',l);S.collection.objects.link(o);o.location=p
    if spot:l.spot_size=2.4;l.spot_blend=.8;o.rotation_euler=Vector(spot).to_track_quat('-Z','Y').to_euler()
L((0,0,16.9),110,(1,.9,.74),size=.2)
cam(S,(-5.5,-14,14.2),(0,0,16.1),36);shoot(S,bg,'tower')
