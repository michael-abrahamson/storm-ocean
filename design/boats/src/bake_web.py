"""Bakes boat G for the web page, on the same sheet layout as bake.py. The original files are only read.
Pictures in work/web: paint (clean paint, no rust), wear (chips, rust runs, sharp edges), surface (open sky, roughness, metal),
normal, lamps (deck lamps with shadows and bounced light, stored as a square root of light / 4), cabin (wheelhouse light).
Run: blender -b -P bake_web.py -- paint wear surface normal   or   -- light"""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np
WANT=sys.argv[sys.argv.index('--')+1:]; WEB=WORK+'web/'; LIGHTS={'port light','starboard light','white light','lamp glass','cabin light','red led','green led','amber led','screen radar','screen plotter','screen sounder','screen radio'}
bpy.ops.wm.open_mainfile(filepath=WORK+'G.blend'); s=bpy.context.scene; cycles(16); s.render.use_persistent_data=False; s.cycles.use_denoising=False; s.cycles.use_adaptive_sampling=False
ob=[o for o in s.objects if o.type=='MESH' and o.data.materials[0].name not in LIGHTS|{'glass'} and len(o.data.polygons)]
before={o.name for o in s.objects}
with bpy.data.libraries.load(WORK+'G-baked.blend') as (a,b): b.objects=[n for n in a.objects if n in before]; names=list(b.objects)
baked=dict(zip(names,b.objects))
for o in ob:
    if o.data.users>1: o.data=o.data.copy()
    src=baked[o.name].data; assert len(src.loops)==len(o.data.loops),o.name
    u=np.empty(len(src.loops)*2,np.float32); src.uv_layers['atlas'].data.foreach_get('uv',u)
    if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    l0=[l.name for l in o.data.uv_layers if l.active_render][0]
    n=o.data.uv_layers.new(name='atlas'); n.data.foreach_set('uv',u); o.data.uv_layers.active=o.data.uv_layers['atlas']; o.data.uv_layers[l0].active_render=True; o['l0']=l0
def frm(sock): return sock.links[0].from_socket if sock.is_linked else None
def cut(t,sock):
    for l in list(sock.links):
        to=l.to_socket; t.links.remove(l)
        try: to.default_value=0.
        except TypeError: to.default_value=(0,0,0,1)
INFO={}
def split(m):
    """finds the masks inside a paint made by paint.steel, then switches rust and chips off in it"""
    t=m.node_tree; b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; c=frm(b.inputs['Base Color']); ch=[]
    while c and c.node.type=='MIX' and len(ch)<8: ch.append(c.node); c=frm(c.node.inputs[6])
    bev=[n for n in t.nodes if n.type=='BEVEL']
    if not bev: return
    f=lambda k:frm(ch[k].inputs[0]); r=f(3); has=f(5).node.type=='MATH' and f(5).node.operation=='MINIMUM'; run=frm(f(5).node.inputs[0]).node.inputs[0].links[0].from_socket if has else None
    us=f(6 if has else 5).node.inputs[0].links[0].from_socket; cf=us.node.inputs[0].links[0].from_socket; rust=(.655-us.node.inputs[1].default_value)/.09
    e=bev[0].outputs[0]
    while e.node.type!='MAP_RANGE': e=e.links[0].to_node.outputs[1 if e.links[0].to_node.type=='VECT_MATH' else 0]
    def M(op,a,b):
        n=t.nodes.new('ShaderNodeMath'); n.operation=op
        for i,v in enumerate((a,b)):
            if hasattr(v,'node'): t.links.new(v,n.inputs[i])
            else: n.inputs[i].default_value=v
        return n.outputs[0]
    fld=M('SUBTRACT',cf,.70-.13*rust)
    if m.name=='deck':
        wr=[n for n in t.nodes if n.type=='MAP_RANGE' and abs(n.inputs[1].default_value-(.60-.14*rust))<1e-4]; print('deck wear',len(wr)); fld=M('MAXIMUM',fld,M('SUBTRACT',frm(wr[0].inputs[0]),.64-.12*rust))
    if m.name=='deck':
        for n in t.nodes:   # the drawn tread pattern goes: the page adds the real tread plate
            if n.type=='MATH' and n.operation=='MULTIPLY' and abs(n.inputs[1].default_value-.0014)<1e-6: n.inputs[1].default_value=0
    halo=f(4); c_=t.nodes.new('ShaderNodeCombineColor'); t.links.new(M('MULTIPLY',M('ADD',fld,.25),2.),c_.inputs[0]); t.links.new(e,c_.inputs[2])
    if run: t.links.new(run,c_.inputs[1])
    INFO[m.name]=(c_.outputs[0],round(rust,2)); cut(t,r); cut(t,us); cut(t,halo)
    if run: cut(t,f(5)); 
mats={m for o in ob for m in o.data.materials if m}
for m in mats: split(m)
print('SPLIT',{k:v[1] for k,v in INFO.items()},'PLAIN',[m.name for m in mats if m.name not in INFO],flush=True)
cp=[]
for o in ob: c=o.copy(); c.data=o.data.copy(); s.collection.objects.link(c); cp.append(c); o.hide_render=True
# all old layouts must carry one name before joining
for c in cp:
    c.data.uv_layers[c['l0']].name='UVMap'
bpy.ops.object.select_all(action='DESELECT'); [c.select_set(True) for c in cp]; s.view_layers[0].objects.active=cp[0]; bpy.ops.object.join(); J=s.view_layers[0].objects.active; J.data.uv_layers.active=J.data.uv_layers['atlas']; J.data.uv_layers['UVMap'].active_render=True
def save(im,name,q=93):
    im.filepath_raw=WEB+name+'.png'; im.file_format='PNG'; im.save()
def run(kind,sz=4096):
    im=bpy.data.images.new(kind,sz,sz,alpha=False)
    if kind!='paint': im.colorspace_settings.name='Non-Color'
    for m in mats:
        t=m.node_tree; b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; out=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]
        tx=t.nodes.get('BK') or t.nodes.new('ShaderNodeTexImage'); tx.name='BK'; tx.image=im; t.nodes.active=tx
        if kind=='normal': t.links.new(b.outputs[0],out.inputs[0]); continue
        e=t.nodes.get('BE') or t.nodes.new('ShaderNodeEmission'); e.name='BE'; i=e.inputs[0]
        for l in list(i.links): t.links.remove(l)
        def put(src,to):
            if src.is_linked: t.links.new(src.links[0].from_socket,to)
            else: to.default_value=src.default_value
        if kind=='paint': put(b.inputs['Base Color'],i)
        elif kind=='wear':
            if m.name in INFO: t.links.new(INFO[m.name][0],i)
            else: i.default_value=(0,0,0,1)
        else: c=t.nodes.get('BC') or t.nodes.new('ShaderNodeCombineColor'); c.name='BC'; put(b.inputs['Roughness'],c.inputs[1]); put(b.inputs['Metallic'],c.inputs[2]); c.inputs[0].default_value=1; t.links.new(c.outputs[0],i)
        t.links.new(e.outputs[0],out.inputs[0])
    lock(); t0=time.time(); bpy.ops.object.bake(type='NORMAL' if kind=='normal' else 'EMIT',margin=6); unlock(); print('BAKE',kind,round(time.time()-t0,1),flush=True); save(im,kind)
s.render.bake.margin=6; s.render.bake.use_clear=True
for k in('paint','wear','surface','normal'):
    if k in WANT: run(k)
if 'light' in WANT:
    m=bpy.data.materials.new('all'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); d=t.nodes.new('ShaderNodeBsdfDiffuse'); o_=t.nodes.new('ShaderNodeOutputMaterial'); c=t.nodes.new('ShaderNodeTexImage'); c.image=bpy.data.images.load(WORK+'G-color.png'); uv=t.nodes.new('ShaderNodeUVMap'); uv.uv_map='atlas'; t.links.new(uv.outputs[0],c.inputs[0]); t.links.new(c.outputs[0],d.inputs[0]); t.links.new(d.outputs[0],o_.inputs[0]); tx=t.nodes.new('ShaderNodeTexImage'); t.nodes.active=tx
    J.data.materials.clear(); J.data.materials.append(m); J.data.polygons.foreach_set('material_index',[0]*len(J.data.polygons))
    for o in s.objects:
        if o.type=='MESH' and o is not J: o.hide_render=True
    s.view_settings.view_transform='Standard'; s.cycles.sample_clamp_indirect=0; b=s.render.bake; b.use_pass_color=False; b.use_pass_direct=True; b.use_pass_indirect=True
    if not s.world: s.world=bpy.data.worlds.new('w')
    s.world.use_nodes=True; bg=[n for n in s.world.node_tree.nodes if n.type=='BACKGROUND'] or [s.world.node_tree.nodes.new('ShaderNodeBackground')]; bg=bg[0]; wo=[n for n in s.world.node_tree.nodes if n.type=='OUTPUT_WORLD'] or [s.world.node_tree.nodes.new('ShaderNodeOutputWorld')]; s.world.node_tree.links.new(bg.outputs[0],wo[0].inputs[0])
    for l in list(bg.inputs[0].links): s.world.node_tree.links.remove(l)
    bg.inputs[0].default_value=(1,1,1,1); L=[o for o in s.objects if o.type=='LIGHT']
    for o in L: print('L',o.name,o.data.energy,tuple(round(v,3) for v in o.data.color),getattr(o.data,'spot_size',0),getattr(o.data,'spot_blend',0),tuple(round(v,3) for v in o.matrix_world.to_quaternion()@Vector((0,0,-1))))
    # some plates of the model face inward, so their light would land on the hidden side: turn every face that sees far more sky from its back
    def quick():
        bg.inputs[1].default_value=1.; s.cycles.samples=12
        for o in L: o.hide_render=True
        im=bpy.data.images.new('q',2048,2048,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'; tx.image=im; lock(); bpy.ops.object.bake(type='DIFFUSE',margin=2); unlock(); p=np.empty(2048*2048*4,np.float32); im.pixels.foreach_get(p); return p.reshape(2048,2048,4)[...,0]
    me=J.data; nf=len(me.polygons); st=np.empty(nf,int); me.polygons.foreach_get('loop_start',st); tot=np.empty(nf,int); me.polygons.foreach_get('loop_total',tot); fi=np.repeat(np.arange(nf),tot)
    def seen(p):
        u=np.empty(len(me.loops)*2,np.float32); me.uv_layers['atlas'].data.foreach_get('uv',u); u=u.reshape(-1,2); c=np.stack([np.bincount(fi,u[:,k],nf)/tot for k in(0,1)],1); u=c[fi]+(u-c[fi])*.5; q=np.clip((u*2048).astype(int),0,2047); return np.bincount(fi,p[q[:,1],q[:,0]],nf)/tot
    a=seen(quick()); me.flip_normals(); b=seen(quick()); me.flip_normals(); turn=np.nonzero((a<.03)&(b>.12))[0]; ar=np.empty(nf,np.float32); me.polygons.foreach_get('area',ar); print('BAKE turned',len(turn),'faces',round(float(ar[turn].sum()),1),'m2',flush=True)
    for i in turn: me.polygons[int(i)].flip()
    for name,sz,spp,on,sky in(('sky',2048,48,(),1.),('lamps',2048,1024,('decklamp',),0.),('cabin',2048,96,('cabin','instruments'),0.)):
        bg.inputs[1].default_value=sky; s.cycles.samples=spp
        for o in L:
            o.hide_render=not o.name.startswith(on) if on else True
            if o.name.startswith('decklamp'): o.data.energy=150; o.data.color=(1,1,1); o.data.shadow_soft_size=.16
        im=bpy.data.images.new(name,sz,sz,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'; tx.image=im; lock(); t0=time.time(); bpy.ops.object.bake(type='DIFFUSE',margin=4); unlock(); print('BAKE',name,round(time.time()-t0,1),flush=True)
        p=np.empty(sz*sz*4,np.float32); im.pixels.foreach_get(p); p=p.reshape(-1,4)[:,:3]; print(name,'mean',p.mean(0),'top',np.percentile(p[::17],[50,90,99,99.9]),flush=True); np.save(WEB+name+'.npy',p.astype(np.float16).reshape(sz,sz,3))
