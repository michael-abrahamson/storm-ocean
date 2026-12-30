"""blender -b --python reflect_scene.py -- out=DIR mode=export|render spp=1024
One scene for the reflection comparison: our boat G, our cliff, the frozen sea from the ocean test.
export: bakes the light on boat and cliff into their corners and writes triangles.  render: the path traced target."""
import bpy,sys,math,json,time,numpy as np
from mathutils import Matrix,Vector
A=dict(a.split('=',1) for a in sys.argv[sys.argv.index('--')+1:]);OUT=A['out'];D='C:/Users/Michael/Documents/storm-ocean/design/'
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;S.render.engine='CYCLES'
p=bpy.context.preferences.addons['cycles'].preferences;p.compute_device_type='OPTIX';p.get_devices()
for d in p.devices: d.use=d.type=='OPTIX'
S.cycles.device='GPU';S.cycles.max_bounces=6;S.cycles.sample_clamp_indirect=6;S.cycles.caustics_reflective=False;S.cycles.caustics_refractive=False
T2B=lambda v:np.stack([v[...,0],-v[...,2],v[...,1]],-1)   # three.js axes to Blender axes
# ---- water
w=np.fromfile(OUT+'/water.bin',np.float32).reshape(1000,1600,2,4);P=w[:,:,0,:3];N=w[:,:,1,:3];foam=np.stack([w[:,:,0,3],w[:,:,1,3]],-1)
nr,na=1000,1600;i=np.arange((nr-1)*na).reshape(nr-1,na)[:,:-1].ravel();quads=np.stack([i,i+1,i+na+1,i+na],1)
me=bpy.data.meshes.new('water');me.vertices.add(nr*na);me.vertices.foreach_set('co',T2B(P).ravel());me.loops.add(quads.size);me.loops.foreach_set('vertex_index',quads.ravel());me.polygons.add(len(quads));me.polygons.foreach_set('loop_start',np.arange(len(quads))*4);me.update();me.validate()
me.polygons.foreach_set('use_smooth',np.ones(len(quads),bool));me.normals_split_custom_set_from_vertices(T2B(N).reshape(-1,3).tolist())
at=me.attributes.new('foam','FLOAT','POINT');at.data.foreach_set('value',np.clip(foam[...,0]*1.0+foam[...,1]*.35,0,1).ravel().astype(np.float32));W=bpy.data.objects.new('water',me);S.collection.objects.link(W)
m=bpy.data.materials.new('water');m.use_nodes=True;t=m.node_tree;t.nodes.clear();mk=lambda k:t.nodes.new('ShaderNode'+k)
o=mk('OutputMaterial');f=mk('Fresnel');f.inputs[0].default_value=1.333;g=mk('BsdfAnisotropic');g.distribution='GGX';g.inputs['Color'].default_value=(1,1,1,1);g.inputs['Roughness'].default_value=.10;d=mk('BsdfDiffuse');d.inputs[0].default_value=(.0012,.0042,.0034,1);x=mk('MixShader');fd=mk('BsdfDiffuse');fd.inputs[0].default_value=(.72,.74,.73,1);y=mk('MixShader');a=mk('Attribute');a.attribute_name='foam'
L=t.links.new;L(f.outputs[0],x.inputs[0]);L(d.outputs[0],x.inputs[1]);L(g.outputs[0],x.inputs[2]);L(a.outputs['Fac'],y.inputs[0]);L(x.outputs[0],y.inputs[1]);L(fd.outputs[0],y.inputs[2]);L(y.outputs[0],o.inputs[0]);me.materials.append(m)
# ---- sky, the same formula as in the live page
wd=bpy.data.worlds.new('w');S.world=wd;wd.use_nodes=True;t=wd.node_tree;t.nodes.clear();mk=lambda k:t.nodes.new('ShaderNode'+k);L=t.links.new
tc=mk('TexCoord');sp=mk('SeparateXYZ');mx=mk('Math');mx.operation='MAXIMUM';mx.inputs[1].default_value=0;mu=mk('Math');mu.operation='MULTIPLY';mu.inputs[1].default_value=-6;ex=mk('Math');ex.operation='EXPONENT';sc=mk('VectorMath');sc.operation='SCALE';sc.inputs[0].default_value=(.018,.0187,.0193);ad=mk('VectorMath');ad.inputs[1].default_value=(.006,.0066,.0072);bg=mk('Background');wo=mk('OutputWorld')
L(tc.outputs['Generated'],sp.inputs[0]);L(sp.outputs[2],mx.inputs[0]);L(mx.outputs[0],mu.inputs[0]);L(mu.outputs[0],ex.inputs[0]);L(ex.outputs[0],sc.inputs['Scale']);L(sc.outputs[0],ad.inputs[0]);L(ad.outputs[0],bg.inputs[0]);L(bg.outputs[0],wo.inputs[0])
# ---- boat, set on the water by fitting a plane
def join(path,name):
    before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=path);new=[o for o in bpy.data.objects if o not in before];ms=[o for o in new if o.type=='MESH'];em=[o.name for o in new if o.type=='EMPTY']
    for o in ms: M=o.matrix_world.copy();o.parent=None;o.matrix_world=M
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0];bpy.ops.object.join();o=bpy.context.view_layer.objects.active;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.name=name
    for q in em: bpy.data.objects.remove(bpy.data.objects[q])
    return o
boat=join(D+'boats/work/boat-G-lod%s.glb'%A.get('lod','2'),'boat');cliff=join(D+'land/work/cliff_lod2.glb','cliff')
B=np.array([-70.,285.]);yaw=math.radians(12);c,s=math.cos(yaw),math.sin(yaw);V=T2B(P).reshape(-1,3);r=(V[:,:2]-B)@np.array([[c,-s],[s,c]]);k=(np.abs(r[:,0])<11)&(np.abs(r[:,1])<3.5);q=np.linalg.lstsq(np.c_[r[k],np.ones(k.sum())],V[k,2],rcond=None)[0]
boat.matrix_world=Matrix.Translation((B[0],B[1],q[2]))@Matrix.Rotation(yaw,4,'Z')@Matrix.Rotation(-math.atan(q[0])*.9,4,'Y')@Matrix.Rotation(math.atan(q[1])*.75,4,'X');bpy.context.view_layer.update()
# ---- lamps: one warm spot in front of every lamp glass on the boat
import bmesh
bm=bmesh.new();bm.from_mesh(boat.data);ix=[i for i,m in enumerate(boat.data.materials) if m and m.name.startswith('lamp glass')];fs={f for f in bm.faces if f.material_index in ix};isl=[]
# corners are split in glTF files, so group faces by distance instead of by shared edges
cent=[(f.calc_center_median(),f.normal.copy(),f.calc_area()) for f in fs]
for ce,no,ar in cent:
    for g in isl:
        if (g[0][0]-ce).length<.4: g.append((ce,no,ar));break
    else: isl.append([(ce,no,ar)])
bm.free();lamps=[];MW=boat.matrix_world
for g in isl:
    b=max(g,key=lambda z:z[2]);n=b[1] if b[1].z<=0.15 else -b[1];pos=MW@(b[0]+n*.12);nw=(MW.to_3x3()@n).normalized();l=bpy.data.lights.new('lamp','SPOT');l.energy=150;l.color=(1,.60,.27);l.spot_size=math.radians(155);l.spot_blend=.75;l.shadow_soft_size=.12;o=bpy.data.objects.new('lamp',l);S.collection.objects.link(o);o.matrix_world=Matrix.Translation(pos)@nw.to_track_quat('-Z','Y').to_matrix().to_4x4();lamps.append((pos,nw))
print('LAMPS',len(lamps),[([round(v,1) for v in p],[round(v,2) for v in n]) for p,n in lamps],flush=True);print('BOAT height',round(q[2],2),'slope',q[:2],flush=True)
for mm in boat.data.materials:
    if mm and mm.name.startswith(('lamp glass','port light','starboard','white light')):
        for n in mm.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED': n.inputs['Emission Strength'].default_value=min(8,max(4,n.inputs['Emission Strength'].default_value))
boat.visible_shadow=True
l=bpy.data.lights.new('moon','SUN');l.energy=.055*math.pi;l.angle=.0092;l.color=(1,.985,.95);o=bpy.data.objects.new('moon',l);S.collection.objects.link(o);br=math.radians(280);el=math.radians(20);md=Vector((math.sin(br)*math.cos(el),math.cos(br)*math.cos(el),math.sin(el)));o.matrix_world=md.to_track_quat('Z','Y').to_matrix().to_4x4()
eye=Vector((-78,249,.70+5));at=Vector((-70,285,q[2]+2.2));cd=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cd);S.collection.objects.link(co);S.camera=co;cd.sensor_fit='VERTICAL';cd.angle=math.radians(40);cd.clip_end=5000;co.matrix_world=Matrix.Translation(eye)@(at-eye).to_track_quat('-Z','Y').to_matrix().to_4x4()
b2t=lambda v:[v[0],v[2],-v[1]]
if A['mode']=='render':
    S.render.resolution_x=int(A.get('w',1920));S.render.resolution_y=int(A.get('h',1080));S.cycles.samples=int(A.get('spp',1024));S.cycles.use_denoising=True;S.cycles.denoiser='OPENIMAGEDENOISE';S.view_settings.view_transform='Raw';S.render.image_settings.file_format='OPEN_EXR';S.render.image_settings.color_depth='32';S.render.filepath=OUT+'/cycles.exr'
    t0=time.time();bpy.ops.render.render(write_still=True);print('RENDER s',time.time()-t0,flush=True);im=bpy.data.images.load(OUT+'/cycles.exr');a=np.empty(im.size[0]*im.size[1]*4,np.float32);im.pixels.foreach_get(a);a.reshape(im.size[1],im.size[0],4)[::-1].tofile(OUT+'/cycles.bin')
else:
    tri=[];meta={'lamps':[b2t(p)+b2t(n) for p,n in lamps],'eye':b2t(eye),'at':b2t(at),'moon':b2t(md)}
    for ob,edge in((boat,float(A.get('edge',.45))),(cliff,5.)):
        bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.triangulate(bm,faces=bm.faces)
        for _ in range(7):
            e=[e for e in bm.edges if e.calc_length()>edge]
            if not e: break
            bmesh.ops.subdivide_edges(bm,edges=e,cuts=1,use_grid_fill=False);bmesh.ops.triangulate(bm,faces=bm.faces)
        bm.to_mesh(ob.data);bm.free();me=ob.data
        ca=me.color_attributes.new('bake','FLOAT_COLOR','CORNER');me.color_attributes.active_color=ca;S.cycles.samples=int(A.get('spp',256));S.render.bake.target='VERTEX_COLORS';S.render.bake.use_pass_direct=True;S.render.bake.use_pass_indirect=True;S.render.bake.use_pass_color=True
        t0=time.time();bpy.ops.object.bake(type='DIFFUSE');print('BAKE',ob.name,len(me.polygons),round(time.time()-t0,1),'s',flush=True)
        col=np.empty(len(me.loops)*4,np.float32);ca.data.foreach_get('color',col);col=col.reshape(-1,4)[:,:3];co_=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get('co',co_);co_=co_.reshape(-1,3);M=np.array(ob.matrix_world);co_=co_@M[:3,:3].T+M[:3,3];li=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',li);mi=np.empty(len(me.polygons),np.int32);me.polygons.foreach_get('material_index',mi)
        for i,mm in enumerate(me.materials):
            if mm is None: continue
            k=np.repeat(mi==i,3);nm=mm.name
            if nm.startswith('lamp glass'): col[k]=(8*1.,8*.60,8*.27)
            elif nm.startswith('white light'): col[k]=(6,5,4)
            elif nm.startswith('port light'): col[k]=(4,.08,.04)
            elif nm.startswith('starboard'): col[k]=(.04,4,1.2)
            elif nm.startswith('glass'): col[k]=(.012,.009,.006)   # dim wheelhouse behind the glass, as in the target
        # smooth the noise of the bake between corners that share a place
        key=np.round(co_[li]*200).astype(np.int64);h=key[:,0]*73856093^key[:,1]*19349663^key[:,2]*83492791;nrm=np.zeros(1)
        v=co_[li];out=np.concatenate([np.stack([v[:,0],v[:,2],-v[:,1]],1),col],1).astype(np.float32);tri.append(out.reshape(-1,3,6));print('TRIS',ob.name,len(out)//3,'mean light',col.mean(0),flush=True)
    a=np.concatenate(tri);a.tofile(OUT+'/tris.bin');meta['tris']=len(a);meta['boatTris']=len(tri[0]);json.dump(meta,open(OUT+'/scene.json','w'))
