"""Lighthouse options on one stand. opt=A..D view=day|night|close. New tower = one line in OTHER."""
from lens import *
import cliffs as K
a=args(scale=.5,spp=64,view='day',opt='A',out=S+'/lighthouse',q=0,ev=0.) if __name__=='__main__' else {}
# folder, scale to metres, tower centre and foot in the file, height of the lamp above the foot (m), parts left out, turn (deg), how the scale was judged
OTHER=dict(B=('old_lighthouse',3.0,(0,0,0),16.4,(),-60,'door 0.70 units taken as 2.1 m'),C=('lighthouse',.0346,(0,0,240.),17.3,('clouds','bird','Rock.001','Material.001','grass','Shells'),20,'no true size exists, set to 21 m'),D=('reykjanes_lighthouse',2.2,(0,-21.9,13.95),21.6,(),150,'real tower is 26 m by visitreykjanes.is, 31 m by other lists'))
POS=(-380.,197.,48.-LAMPZ)     # real tower size, so the shelf is 31 m up and the lamp stays at 48 m
def head(wet,res=.2):
    P,A=C.headland(res); r,c=P.shape[:2]; o=mesh_np('headland',P.reshape(-1,3),C.quads(r,c),mat=rockmat(wet,'headrock'),attrs={k:v.ravel() for k,v in A.items()}); o.data.set_sharp_from_angle(angle=math.radians(38)); return o
def other(k,wet):
    id,sc_,c,lz,drop,turn,_=OTHER[k]; old=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{MOD}/{id}/scene.gltf'); new=[o for o in bpy.data.objects if o not in old and o.type=='MESH']; R=[]
    X=Matrix.Rotation(math.radians(turn),4,'Z')@Matrix.Diagonal((sc_,sc_,sc_,1))@Matrix.Translation(-Vector(c))
    for o in new:
        if o.data.materials and o.data.materials[0].name.rsplit('.',1)[0] in drop or o.data.materials[0].name in drop: bpy.data.objects.remove(o); continue
        mw=o.matrix_world.copy(); o.parent=None; o.data=o.data.copy(); o.data.transform(X@mw); o.matrix_world=Matrix(); R.append(o)
        if k=='D':       # keep the tower and a small round piece of ground
            import bmesh; b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[v for v in b.verts if math.hypot(v.co.x,v.co.y)>9.5],context='VERTS'); b.to_mesh(o.data); b.free()
        if wet:
            for m in o.data.materials:
                for n in m.node_tree.nodes:
                    if n.type=='BSDF_PRINCIPLED' and not n.inputs['Roughness'].is_linked: n.inputs['Roughness'].default_value=min(n.inputs['Roughness'].default_value,.35)
    return R,lz
def beams(turn,power=1.,off=2.4,lz=LAMPZ):
    for i in range(4):
        b=turn+i*math.pi/2
        if math.sin(b)>.5: continue      # the landward beam is screened, as at the real station
        q=Vector((math.cos(b),math.sin(b),-math.tan(math.radians(5)))).normalized(); l=bpy.data.lights.new('beam','SPOT'); l.energy=2.4e6*power; l.spot_size=math.radians(36); l.spot_blend=1.; l.shadow_soft_size=.3; l.color=(1,.965,.88); ob=bpy.data.objects.new('beam',l); bpy.context.scene.collection.objects.link(ob); ob.matrix_world=Matrix.Translation(Vector(POS)+Vector((0,0,lz))+q*off+Vector((0,0,0)))@q.to_track_quat('-Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((.10,1,1,1))
def grey_floor(): mesh_np('floor',[[-300,-300,-.02],[300,-300,-.02],[300,300,-.02],[-300,300,-.02]],[[0,1,2,3]],mat=plain('f',(.0194,.0222,.0232),.9))
if __name__=='__main__':
    sc=reset(); v=a['view']; night=v!='day'; gpu(sc,1290,540,a['spp'],a['scale'],10); sc.cycles.volume_bounces=0; wet=1. if night else 0.; T=math.radians(-38)
    A_=a['opt']=='A'; lamp=LAMPZ
    if A_: o,M=tower(a['q'],wet); obs=list(o.values())
    else: obs,lamp=other(a['opt'],wet)
    e2,l=biform(a['q'],T,.25 if night else 0.) if A_ else (bpy.data.objects.new('none',None),{}); print('TRIS tower',sum(tris(x) for x in obs),'lens',sum(tris(x) for x in l.values()),{x.name:tris(x) for x in obs},flush=True); e=group(obs+[e2],'tower')
    if v=='day': grey_floor(); light(sc,'day'); h=dict(A=21.5,B=21.5,C=22.,D=26.5)[a['opt']]; cam(sc,(-38,-60,9),(-1 if A_ else 0,4 if A_ else 0,h*.47),(45 if A_ else 50)*21.5/h*(1. if A_ else .96)); out(sc,f"{a['out']}-{a['opt']}.jpg",ev=.1); sys.exit()
    e.location=POS; head(1.); s=sea(False); s.location=(-300,-155,0)
    light(sc,'night',moon=.2,amb=2.2); beams(T,.8 if v=='night' else .2,2.4,lamp); mist(sc,.0007).location=(-300,200,100)
    g=bpy.data.lights.new('glow','POINT'); g.energy=260 if v=='night' else 45; g.shadow_soft_size=.2; g.color=(1,.9,.74); go=bpy.data.objects.new('glow',g); go.location=(POS[0],POS[1],POS[2]+lamp); sc.collection.objects.link(go)      # stray light inside the lantern
    dl=bpy.data.lights.new('yard','SPOT'); dl.energy=60; dl.color=kelvin(2700); dl.spot_size=2.4; dl.shadow_soft_size=.08; dg=bpy.data.objects.new('yard',dl); w=DOOR[0]; r=rad(2.7)+.45; dg.location=(POS[0]+r*math.cos(w+.30),POS[1]+r*math.sin(w+.30),POS[2]+2.7); sc.collection.objects.link(dg)
    if A_: M['dark'].node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(1,.56,.22,1)
    for z,y,x in() if not A_ else((1.75,5.5,-4.36),(1.45,13.7,-4.2)):      # two lit windows in the keepers' houses
        o_=mesh_np('lit',np.array([[x,y-.34,z-.5],[x,y+.34,z-.5],[x,y+.34,z+.5],[x,y-.34,z+.5]])+np.array(POS),[[0,1,2,3]],mat=plain('litw',(.0,.0,.0),1.,Emission_Color=(1,.60,.27),Emission_Strength=.6))
    if v=='night': cam(sc,(-352,60,6),(-381,197,34),34); out(sc,f"{a['out']}-{a['opt']}-night.jpg",ev=3.)
    else: cam(sc,(POS[0]-11,POS[1]-27,POS[2]+lamp-8.4),(POS[0],POS[1],POS[2]+lamp-3.3),33); out(sc,f"{a['out']}-{a['opt']}-close.jpg",ev=2.2)
