"""Bakes the F paint into one set of 4K pictures (colour, roughness+metal, normal), so the boat works outside Blender. Saves work/F-baked.blend"""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np
ID=sys.argv[sys.argv.index('--')+1]; SZ=int(sys.argv[sys.argv.index('--')+2])
bpy.ops.wm.open_mainfile(filepath=WORK+ID+'.blend'); s=bpy.context.scene; cycles(16); s.render.use_persistent_data=False
KEEP={'glass','lamp glass','port light','starboard light','white light','screen radar','screen plotter','screen sounder','screen radio','red led','green led','amber led','cabin light'}
ALL=[o for o in s.objects if o.type=='MESH' and o.data.materials[0].name not in KEEP and len(o.data.polygons)]; NETS=[o for o in ALL if o.data.materials[0].name=='net twine']; ob=[o for o in ALL if o not in NETS]
for o in ALL:
    if o.data.users>1: o.data=o.data.copy()
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    for l in o.data.uv_layers:
        if l.active_render: l0=l.name
    n=o.data.uv_layers.new(name='atlas'); o.data.uv_layers.active=n; o.data.uv_layers[l0].active_render=True
# explicit names for materials that read the old layout
for m in bpy.data.materials:
    if m.node_tree:
        for n in m.node_tree.nodes:
            if n.type=='UVMAP' and not n.uv_map: n['dflt']=1
TOP=.93   # the top strip of the sheet is kept for the nets
def shrink_and_nets():
    """thousands of net strands share 1536 small cells, so they do not eat the sheet; a drawn piece of net for the far levels sits beside them"""
    for o in ob:
        l=o.data.uv_layers['atlas'].data; u=np.empty(len(l)*2,np.float32); l.foreach_get('uv',u); u=u.reshape(-1,2); u*=(1,TOP); l.foreach_set('uv',u.ravel())
    for o in NETS:
        me=o.data; vi=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',vi); st=(vi//8)*7919%1536; c=st%96; r_=st//96; a=(vi%8)//4; j=vi%4   # each strand is 8 points: 2 rings of 4
        U=(c+.12+.76*a)/96*.62; W=TOP+.006+(r_+.10+.80*j/3)/16*(1-TOP-.010); me.uv_layers['atlas'].data.foreach_set('uv',np.stack([U,W],1).ravel().astype(np.float32))
    import paint as P,bmesh
    t=P.NT('net drawn'); q=t.n('SeparateXYZ',{0:t.n('UVMap').outputs[0]}).outputs; x,y=t.mul(q[0],47.),t.mul(q[1],21.); w=t.mul(t.add(t.noise(t.n('UVMap').outputs[0],14.,3),-.5),.5); x=t.add(x,w)
    ln=lambda v:t.M('ABSOLUTE',t.M('SUBTRACT',t.M('FRACT',v),.5)); d=t.M('MAXIMUM',ln(t.add(x,y)),ln(t.M('SUBTRACT',x,y))); k=t.step(d,.36,.42); n=t.noise(t.n('UVMap').outputs[0],5.,5)
    m=t.done(t.n('BsdfPrincipled',{'Base Color':t.mix(k,(.008,.045,.028,1),t.mix(n,(.026,.19,.11,1),(.07,.25,.17,1))),'Roughness':.75}).outputs[0])
    me=bpy.data.meshes.new('net far patch'); me.from_pydata([(0,40,0),(4.7,40,0),(4.7,40,1.5),(0,40,1.5)],[],[(0,1,2,3)]); u=me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv',[0,0,1,0,1,1,0,1]); u2=me.uv_layers.new(name='atlas'); u2.data.foreach_set('uv',[.63,TOP+.006,.998,TOP+.006,.998,.996,.63,.996]); me.materials.append(m); o=bpy.data.objects.new('net far patch',me); s.collection.objects.link(o); NETS.append(o)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ob]; s.view_layers[0].objects.active=ob[0]
t=time.time(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=0.0004,area_weight=0.,correct_aspect=False,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.00025,shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
if NETS: shrink_and_nets()
print('UV',round(time.time()-t,1),flush=True)
def used():
    a=0.; w=0.
    for o in ob:
        u=np.empty(len(o.data.loops)*2,np.float32); o.data.uv_layers['atlas'].data.foreach_get('uv',u); u=u.reshape(-1,2); o.data.calc_loop_triangles(); k=np.empty(len(o.data.loop_triangles)*3,np.int32); o.data.loop_triangles.foreach_get('loops',k); p=u[k].reshape(-1,3,2); d1=p[:,1]-p[:,0]; d2=p[:,2]-p[:,0]; a+=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum()/2; v=np.empty(len(o.data.loop_triangles),np.float32); o.data.loop_triangles.foreach_get('area',v); w+=v.sum()
    return a,w
a,w=used(); print('atlas used',round(float(a),3),'surface m2',round(float(w)),'pixels per metre',round(float((a*SZ*SZ/w)**.5)),flush=True)
ob=ob+NETS
mats={m for o in ob for m in o.data.materials if m}
im={k:bpy.data.images.new(f'{ID}-{k}',SZ,SZ,alpha=False) for k in('color','orm','normal')}
for k in('orm','normal'): im[k].colorspace_settings.name='Non-Color'
s.render.bake.margin=6; s.render.bake.use_clear=True
# bake one joined copy: baking part by part loads the whole scene again for every part and takes over ten minutes
cp=[]
for o in ob:
    c=o.copy(); c.data=o.data.copy(); s.collection.objects.link(c); cp.append(c); o.hide_render=True
bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in cp]; s.view_layers[0].objects.active=cp[0]; bpy.ops.object.join(); J=s.view_layers[0].objects.active; J.data.uv_layers.active=J.data.uv_layers['atlas']; J.data.uv_layers[l0].active_render=True; print('joined',len(J.data.polygons),flush=True)
def run(kind):
    for m in mats:
        t=m.node_tree; b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; out=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]
        tx=t.nodes.get('BK') or t.nodes.new('ShaderNodeTexImage'); tx.name='BK'; tx.image=im[kind]; t.nodes.active=tx
        if kind!='normal':
            e=t.nodes.get('BE') or t.nodes.new('ShaderNodeEmission'); e.name='BE'
            def src(i,node,k):
                q=b.inputs[i]
                if q.is_linked: t.links.new(q.links[0].from_socket,node.inputs[k])
                else: node.inputs[k].default_value=q.default_value
            if kind=='color': src('Base Color',e,0)
            else:
                c=t.nodes.get('BC') or t.nodes.new('ShaderNodeCombineColor'); c.name='BC'; c.inputs[0].default_value=1; src('Roughness',c,1); src('Metallic',c,2); t.links.new(c.outputs[0],e.inputs[0])
            t.links.new(e.outputs[0],out.inputs[0])
        else: t.links.new(b.outputs[0],out.inputs[0])
    lock(); t0=time.time(); bpy.ops.object.bake(type='EMIT' if kind!='normal' else 'NORMAL',margin=6); unlock(); print('BAKE',kind,round(time.time()-t0,1),flush=True); i=im[kind]; i.filepath_raw=WORK+f'{ID}-{kind}.png'; i.file_format='PNG'; i.save()
for k in('color','orm','normal'): run(k); time.sleep(3)
bpy.data.objects.remove(J)
for o in ob: o.hide_render=False
for o in [o for o in ob if o.name.startswith('net far patch')]: ob.remove(o); bpy.data.objects.remove(o)
B=bpy.data.materials.new('boat baked'); B.use_nodes=True; t=B.node_tree; b=t.nodes['Principled BSDF']; 
def tex(k): n=t.nodes.new('ShaderNodeTexImage'); n.image=im[k]; return n
t.links.new(tex('color').outputs[0],b.inputs['Base Color']); q=t.nodes.new('ShaderNodeSeparateColor'); t.links.new(tex('orm').outputs[0],q.inputs[0]); t.links.new(q.outputs[1],b.inputs['Roughness']); t.links.new(q.outputs[2],b.inputs['Metallic']); nm=t.nodes.new('ShaderNodeNormalMap'); t.links.new(tex('normal').outputs[0],nm.inputs[1]); t.links.new(nm.outputs[0],b.inputs['Normal'])
for o in NETS[:-1]: o['net']=1
for o in ob:
    if o.data.materials[0].name=='net under layers': o['netcore']=1
    o.data.materials.clear(); o.data.materials.append(B); o.data.polygons.foreach_set('material_index',[0]*len(o.data.polygons))
    for l in [l.name for l in o.data.uv_layers if l.name!='atlas']: o.data.uv_layers.remove(o.data.uv_layers[l])
# simple forms of glass and lights that glTF understands
for m in bpy.data.materials:
    if m.name in KEEP:
        em=[n for n in m.node_tree.nodes if n.type=='EMISSION']; t=m.node_tree
        if m.name=='glass':
            t.nodes.clear(); b=t.nodes.new('ShaderNodeBsdfPrincipled'); o_=t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(b.outputs[0],o_.inputs[0]); b.inputs['Base Color'].default_value=(.03,.04,.04,1); b.inputs['Roughness'].default_value=.04; b.inputs['Alpha'].default_value=.22; m.surface_render_method='BLENDED'
for m in list(bpy.data.materials):
    if m.users==0: bpy.data.materials.remove(m)
s['atlas_px_per_m']=float((a*SZ*SZ/w)**.5); bpy.ops.wm.save_as_mainfile(filepath=WORK+f'{ID}-baked.blend',compress=True); print('saved')
