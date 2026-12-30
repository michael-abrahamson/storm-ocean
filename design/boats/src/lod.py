"""Three detail levels of the baked boat: up to 300k, 100k and 30k triangles. Writes .glb, pictures and wireframes."""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np,bmesh,json
ID=sys.argv[sys.argv.index('--')+1]; BUD=[300000,100000,30000]; DIST=[40,120]; N_='lod-boat' if ID=='G' else 'lod-boat'+ID   # the chosen boat owns the plain names
def tris(): 
    n=0
    for o in bpy.context.scene.objects:
        if o.type=='MESH': o.data.calc_loop_triangles(); n+=len(o.data.loop_triangles)
    return n
def small(limit):
    """drop loose bits smaller than limit (metres across)"""
    for o in [o for o in bpy.context.scene.objects if o.type=='MESH' and not o.get('hold')]:
        keepnav=o.data.materials[0].name in('port light','starboard light','white light','lamp glass')
        b=bmesh.new(); b.from_mesh(o.data); seen=set(); dead=[]
        for f in b.faces:
            if f in seen: continue
            st=[f]; seen.add(f); I=[]
            while st:
                g=st.pop(); I.append(g)
                for v in g.verts:
                    for h in v.link_faces:
                        if h not in seen: seen.add(h); st.append(h)
            v=np.array([w.co for g in I for w in g.verts]); 
            if np.linalg.norm(np.ptp(v,axis=0))<limit and not keepnav: dead+=I
        bmesh.ops.delete(b,geom=dead,context='FACES'); b.to_mesh(o.data); b.free()
        if not len(o.data.polygons): bpy.data.objects.remove(o)
def farnets(L):
    """from 40 m a net strand is thinner than a pixel: use the drawn net on the drum instead, keep the hanging end for one level more"""
    k=0
    for o in [o for o in bpy.context.scene.objects if o.type=='MESH']:
        if o.get('net'):
            if L==1 and o.name.startswith('net end'): k+=len(o.data.polygons)*2; o['hold']=1
            else: bpy.data.objects.remove(o)
        elif o.get('netcore'):
            me=o.data; vi=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',vi); v=vi%(18*41); a=v//41; b=v%41; me.uv_layers['atlas'].data.foreach_set('uv',np.stack([.632+.364*b/40,.938+.056*a/17],1).ravel().astype(np.float32))
    return k
def decimate(bud):
    ob=[o for o in bpy.context.scene.objects if o.type=='MESH' and not o.get('hold')]
    for o in ob: # weld so that decimation does not open cracks
        b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=.0005); b.to_mesh(o.data); b.free()
    A=[]
    for o in ob: o.data.calc_loop_triangles(); n=len(o.data.loop_triangles); ar=sum(p.area for p in o.data.polygons); lo,hi=fit([o]); A.append((o,n,ar,(hi-lo).length))
    # give each part triangles by its surface and size, never more than it has
    w=np.array([a**.5*(s**.35) for o,n,a,s in A]); n=np.array([n for o,n,*_ in A]); k=bud/w.sum()
    for _ in range(60):
        t=np.minimum(n,np.maximum(8,w*k)); k*=(bud/t.sum())**.8
    for (o,c,ar,sz),q in zip(A,t):
        if q<c*.98: m=o.modifiers.new('d','DECIMATE'); m.ratio=max(q/c,.004); bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
def wiremat():
    import paint as P
    t=P.NT('wire'); w=t.n('Wireframe',{0:.8},use_pixel_size=True).outputs[0]; return t.done(t.n('Emission',{0:t.mix(w,(.03,.035,.037,1),(.85,.83,.72,1)),1:1.}).outputs[0])
info=[]
for L in range(3):
    bpy.ops.wm.open_mainfile(filepath=WORK+ID+'-baked.blend'); s=bpy.context.scene
    if L: h=farnets(L); small([0,.05,.16][L]); decimate(BUD[L]*[1,.985,.86][L]-h)
    n=tris(); r=(n<=BUD[L]); print('LOD',L,n,'objects',len([o for o in s.objects if o.type=='MESH']),flush=True); assert r
    info.append(dict(level=L,triangles=n,budget=BUD[L],objects=len([o for o in s.objects if o.type=='MESH']),changeAtM=[40,120,None][L]))
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in s.objects if o.type=='MESH']; bpy.ops.export_scene.gltf(filepath=WORK+f'boat-{ID}-lod{L}.glb',use_selection=True,export_image_format='JPEG',export_jpeg_quality=88); info[-1]['glbMB']=round(os.path.getsize(WORK+f'boat-{ID}-lod{L}.glb')/1e6,1)
    cycles(); s.camera=None
    for o in s.objects:
        if o.type=='LIGHT': o.hide_render=True
    grey(-3.2 if ID=='G' else -3.9); d=Vector((23.4,-37.4,5.6)).normalized(); T=Vector((-.6,0,4.2)); lens=36*1280/1000   # same pixels per metre as a 24 mm lens on a 1920 wide screen
    at=lambda m:T+d*m
    if L<2: shot(TMP+f'lp-40-{L}.png',1000,750,at(40),T,lens,192,.6)
    if L<2 and ID=='G': shot(TMP+f'ls-40-{L}.png',1000,750,T+Vector((-32,-20,9)).normalized()*40,T,lens,192,.6)
    if L>0: shot(TMP+f'lp-120-{L}.png',1000,750,at(120),T,lens,192,.6)
    shot(OUT+f'{N_}-{L}.jpg',1000,750,at([40,40,120][L]),T,lens,192,.6)
    for m in bpy.data.materials:
        if m.name in('lamp glass','port light','starboard light','white light'): pass
    s.view_layers[0].material_override=wiremat(); s.cycles.use_denoising=False
    shot(OUT+f'{N_}-{L}-wire.jpg',1000,750,at([40,40,120][L]),T,lens,64,0); 
    if L==2: shot(OUT+N_+'-2-wire-near.jpg',1000,750,at(40),T,lens,64,0)
json.dump(info,open(WORK+f'lod-{ID}.json','w'),indent=1)
# pairs: left the finer level, right the coarser one, same distance; far pair is cropped and doubled
def rd(p):
    im=bpy.data.images.load(p); w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,4)
def wr(p,a):
    im=bpy.data.images.new('o',a.shape[1],a.shape[0]); im.pixels.foreach_set(a.astype(np.float32).ravel()); im.filepath_raw=p; im.file_format='JPEG'; bpy.context.scene.render.image_settings.quality=90; im.save()
res={}
for dist,a,b in((40,0,1),(120,1,2)):
    A,B=rd(TMP+f'lp-{dist}-{a}.png'),rd(TMP+f'lp-{dist}-{b}.png'); D=np.abs(A-B)[...,:3].max(-1); m=np.abs(A[...,:3]-A[-3:,:3,:3].mean((0,1))).max(-1)>.03; res[dist]=dict(meanDiff=round(float(D[m].mean()),4),over10pc=round(float((D[m]>.10).mean()),4))
    if dist==120: A,B=[np.repeat(np.repeat(q[187:562,250:750],2,0),2,1) for q in(A,B)]
    g=np.ones((A.shape[0],12,4),np.float32)*.6; wr(OUT+f'{N_}-pair-{dist}m.jpg',np.concatenate([A,g,B],1))
if ID=='G': A,B=rd(TMP+'ls-40-0.png'),rd(TMP+'ls-40-1.png'); wr(OUT+N_+'-pair-stern-40m.jpg',np.concatenate([A,np.ones((750,12,4),np.float32)*.6,B],1))
print('PAIRS',res); info.append(dict(pairs=res)); json.dump(info,open(WORK+f'lod-{ID}.json','w'),indent=1)
