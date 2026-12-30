"""Detail levels. step=make (reduce + bake, saves work/*.blend and *.glb), step=pic (finished, wire, pairs)."""
import cliffs as K
from lens import *
a=args(step='make',what='cliff',tris='250000,60000,15000',scale=1.,spp=96,res=.1,only=-1)
CD=(110,250,600); TD=(60,130,420); RD=(30,70,200); FP=1280/1290*36      # lens that gives the pixel size of a 1920 wide game picture
def bakeimg(name,w,h,data): i=bpy.data.images.new(name,w,h,alpha=False,float_buffer=False); i.colorspace_settings.name='Non-Color' if data else 'sRGB'; return i
def low_mat(name,maps,detail=.0):
    m,n=material(name); P=n.node('ShaderNodeNewGeometry').outputs['Position']
    def t(i): q=n.node('ShaderNodeTexImage'); q.image=i; return q.outputs[0]
    nm=n.node('ShaderNodeNormalMap'); n.set(nm.inputs['Color'],t(maps['normal'])); no=nm.outputs[0]
    if detail: b=n.node('ShaderNodeBump'); b.inputs['Strength'].default_value=.8; n.set(b.inputs['Height'],n('MULTIPLY',n.box(TEX+'/marble_cliff_05/Displacement.png',n.vscale(P,.19,.19,.19),True),detail)); n.set(b.inputs['Normal'],no); no=b.outputs[0]
    finish(n,Base_Color=t(maps['color']),Roughness=t(maps['rough']),Normal=no); return m
def bake(sc,high,low,w,h,name,ray=1.2,ext=.6):
    """bake normal, colour and roughness of the full version on the reduced one"""
    sc.render.engine='CYCLES'; sc.cycles.samples=4; sc.cycles.use_denoising=False; maps={}
    for kind in('normal','color','rough'):
        i=bakeimg(f'{name}_{kind}',w,h,kind!='color'); m=bpy.data.materials.new('bk'); m.use_nodes=True; q=m.node_tree.nodes.new('ShaderNodeTexImage'); q.image=i; m.node_tree.nodes.active=q; low.data.materials.clear(); low.data.materials.append(m)
        for o in sc.objects: o.select_set(o in(high,low))
        bpy.context.view_layer.objects.active=low; b=sc.render.bake; b.use_selected_to_active=True; b.cage_extrusion=ext; b.max_ray_distance=ray*2; b.margin=6; b.use_pass_direct=b.use_pass_indirect=False; b.use_pass_color=True
        bpy.ops.object.bake(type={'normal':'NORMAL','color':'DIFFUSE','rough':'ROUGHNESS'}[kind]); i.filepath_raw=f'{WORK}/{name}_{kind}.jpg'; i.file_format='JPEG'; i.save(quality=92); maps[kind]=i
    return maps
def decimate(o,n,name,weld=0):
    d=o.data.copy()
    if weld:      # folded spots with points on top of each other stop the reducer
        import bmesh; b=bmesh.new(); b.from_mesh(d); bmesh.ops.remove_doubles(b,verts=b.verts,dist=weld); bmesh.ops.dissolve_degenerate(b,edges=b.edges,dist=.01); b.to_mesh(d); b.free()
    q=bpy.data.objects.new(name,d); bpy.context.scene.collection.objects.link(q); t=tris(q); md=q.modifiers.new('d','DECIMATE'); md.ratio=min(1,n*.985/t); md.use_collapse_triangulate=True
    for o_ in bpy.context.scene.objects: o_.select_set(o_ is q)
    bpy.context.view_layer.objects.active=q; q.hide_render=False; bpy.ops.object.modifier_apply(modifier='d'); 
    for at in list(q.data.attributes):
        if at.name in('sharp_edge','sharp_face'): q.data.attributes.remove(at)
    q.data.polygons.foreach_set('use_smooth',np.ones(len(q.data.polygons),bool)); print('LOD',name,tris(q),flush=True); return q
def export(o,path,maps=None):
    """glb with plain standard maps, Y up"""
    for x in bpy.context.scene.objects: x.select_set(x in o)
    bpy.ops.export_scene.gltf(filepath=path,use_selection=True,export_format='GLB',export_yup=True,export_image_format='JPEG',export_jpeg_quality=88)
def make_cliff():
    sc=reset(); gpu(sc,64,64,4); sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=10; P,A,x=C.sheet(a['res'],180,wide=False,near=True); r,c=P.shape[:2]; u=(P[...,0]-C.X0)/(C.X1-C.X0); L=np.concatenate([np.zeros((1,c)),np.cumsum(np.maximum(np.linalg.norm(np.diff(P[...,1:],axis=0),axis=-1).clip(0,.6),.02),0)]); v=L/L[-1:]
    mat=rockmat(0.); sh=mesh_np('sheet',P.reshape(-1,3),C.quads(r,c),uv=np.stack([u,v],-1).reshape(-1,2),mat=mat,attrs={k:v_.ravel() for k,v_ in A.items()}); sh.data.set_sharp_from_angle(angle=math.radians(38)); hi=sh; print('LOD full',tris(hi),flush=True)
    for i,n in enumerate(map(int,a['tris'].split(','))):
        if a['only'] not in(-1,i): continue
        lo=decimate(sh,n,f'cliff_lod{i}'); w=[4096,4096,2048][i]; mp=bake(sc,hi,lo,w,w//2,f'cliff_lod{i}',ray=[1.5,3,5][i],ext=[.9,1.6,2.5][i]); lo.data.materials.clear(); lo.data.materials.append(low_mat(f'cliff_lod{i}',mp)); export([lo],f'{WORK}/cliff_lod{i}.glb')
    bpy.data.objects.remove(hi)
    if a['only']!=-1:
        with bpy.data.libraries.load(WORK+'/cliff_lods.blend') as (f,t): t.objects=[f'cliff_lod{i}' for i in range(3) if i!=a['only']]
        for o in t.objects: sc.collection.objects.link(o)
    bpy.ops.outliner.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=WORK+'/t.blend',compress=True); bpy.ops.wm.read_factory_settings(); os.replace(WORK+'/t.blend',WORK+'/cliff_lods.blend')
def make_tower():
    sc=reset(); gpu(sc,64,64,4); sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=10; M=mats(0.); hi,_=tower(0,0.,M); hw=hi['wall']
    for i in range(3):
        o={k:v for k,v in (hi if i==0 else kit(i).build(M,f't{i}_')).items() if k!='wall'}; w=wall(i); w.name=f'tower_lod{i}_wall'
        mp=bake(sc,hw,w,[2048,2048,1024][i],[2048,2048,1024][i],f'tower_lod{i}',.3,.12); w.data.materials.clear(); w.data.materials.append(low_mat(f'tower_wall{i}',mp)); e2,l=biform([1,2,3][i],math.radians(-38),0.); obs=list(o.values())+[w]; t=sum(tris(q) for q in obs)+sum(tris(q) for q in l.values()); print('LOD tower',i,'body',t-sum(tris(q) for q in l.values()),'total with lens',t,flush=True)
        g=group(obs+[e2],f'tower_lod{i}'); 
        for q in [x for x in sc.objects if x.name.startswith('biform_')]: q.name=f'lod{i}_'+q.name
        kids=[x for x in g.children_recursive]; export([g]+kids,f'{WORK}/tower_lod{i}.glb'); g['tris']=t
    bpy.data.objects.remove(hw); bpy.ops.outliner.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=WORK+'/tower_lods.blend',compress=True)
def make_rock():
    from rocks import rock,ZS,ZW
    ZS[0]=2.6
    sc=reset(); gpu(sc,64,64,4); sc.cycles.device='CPU'; sc.render.threads_mode='FIXED'; sc.render.threads=10; hi=rock('A',0.); hi.name='full'; print('LOD full',tris(hi),flush=True)
    q=hi.copy(); q.data=hi.data.copy(); q.name='skin'; sc.collection.objects.link(q); m=q.modifiers.new('s','SOLIDIFY'); m.thickness=.5; m.offset=-1; m=q.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.095; bpy.context.view_layer.objects.active=q      # one clean outer skin: the scan has folds that would show their back
    for k in('s','r'): bpy.ops.object.modifier_apply(modifier=k)
    import bmesh; from mathutils.bvhtree import BVHTree; b=bmesh.new(); b.from_mesh(q.data); t=BVHTree.FromBMesh(b); g=np.random.default_rng(3).normal(size=(90,3)); g[:,2]=abs(g[:,2])-.05*(np.arange(90)%2); dirs=[Vector(k).normalized() for k in g]
    keep={v for v in b.verts if v.co.z>-1.2 and any(v.normal.dot(d)>0 and t.ray_cast(v.co+v.normal*.01+d*.01,d)[0] is None for d in dirs)}      # keep what can be seen from outside, plus a rim
    for _ in range(4): keep|={e.other_vert(v) for v in list(keep) for e in v.link_edges}
    bmesh.ops.delete(b,geom=[v for v in b.verts if v not in keep or v.co.z<-1.2],context='VERTS'); b.to_mesh(q.data); b.free(); print('LOD skin',tris(q),flush=True)
    for i,n in enumerate((60000,15000,3000)):
        lo=decimate(q,n,f'rock_lod{i}')
        for l in list(lo.data.uv_layers): lo.data.uv_layers.remove(l)
        lo.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.003); bpy.ops.object.mode_set(mode='OBJECT'); w=[2048,2048,1024][i]; mp=bake(sc,hi,lo,w,w,f'rock_lod{i}',ray=[.6,1,2][i],ext=[.25,.4,.8][i]); lo.data.materials.clear(); lo.data.materials.append(low_mat(f'rock_lod{i}',mp)); export([lo],f'{WORK}/rock_lod{i}.glb')
    bpy.data.objects.remove(q)
    bpy.data.objects.remove(hi); bpy.ops.outliner.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=WORK+'/rock_lods.blend',compress=True)
def wiremat():
    m,n=material('wire'); w=n.node('ShaderNodeWireframe',use_pixel_size=True); w.inputs[0].default_value=.55; e=n.node('ShaderNodeBsdfDiffuse'); n.set(e.inputs[0],n.mix(w.outputs[0],(.33,.35,.35),(.01,.01,.01))); o=n.node('ShaderNodeOutputMaterial'); n.t.links.new(e.outputs[0],o.inputs[0]); return m
def pics(what):
    bpy.ops.wm.open_mainfile(filepath=f'{WORK}/{what}_lods.blend'); sc=bpy.context.scene; sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; gpu(sc,1290,540,a['spp'],a['scale'],10); light(sc,'day'); wm=wiremat(); DS=dict(cliff=CD,tower=TD,rock=RD)[what]; J=[]
    root=[next(o for o in sc.objects if o.name==f'{what}_lod{i}') for i in range(3)]; fam=[[r]+list(r.children_recursive) for r in root]
    ev=.35 if what=='cliff' else .1
    def show(i,wire=False):
        for j,f in enumerate(fam):
            for o in f: o.hide_render=j!=i or (wire and (o.name.split('.')[0].endswith('glass') or o.name.startswith('l_')) )
        bpy.context.view_layer.material_override=wm if wire else None
    def aim(d,lens=FP):
        if what=='cliff': cy=float(C.coasty(np.array([-70.]))[0]); cam(sc,(-70+.10*d,cy-d,9+.05*d),(-70,cy,33 if d>200 else 27),lens)
        elif what=='rock': cam(sc,(-.27*d,-.96*d,4+.03*d),(0,0,1.6),lens)
        else: cam(sc,(-.55*d,-.83*d,6),(0,3,9.5),lens)
    if what!='cliff': z_=-.4 if what=='tower' else .4; mesh_np('floor',[[-900,-900,z_],[900,-900,z_],[900,900,z_],[-900,900,z_]],[[0,1,2,3]],mat=plain('f',(.0194,.0222,.0232),.9))
    nm=what
    for i in range(3):
        aim(DS[i]); show(i); out(sc,f'{S}/lod-{nm}-{i}.jpg',ev=ev)
        if i: show(i-1); out(sc,f'{S}/lod-{nm}-{i-1}-at{i}.jpg',ev=ev)
        aim(DS[0] if what!='cliff' else 150, FP); show(i,True); out(sc,f'{S}/lod-{nm}-{i}-wire.jpg',ev=.2)
if __name__=='__main__':
    if a['step']=='make': dict(cliff=make_cliff,tower=make_tower,rock=make_rock)[a['what']]()
    else: pics(a['what'])
