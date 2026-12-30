"""Simple closed hull for physics, sampled from the finished boat. physics.py -- F (or G)"""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np,bmesh,json
def build(id,save=True):
    bpy.ops.wm.open_mainfile(filepath=WORK+id+'.blend'); s=bpy.context.scene
    H=[o for o in s.objects if o.type=='MESH' and any(m and m.name=='hull' for m in o.data.materials) and o.name.split('.')[0] not in('rudder','keel','nozzle','bilge_keels','rudder and keel')]
    for o in s.objects: o.hide_viewport=o.type=='MESH' and o not in H
    if id=='F':
        for o in s.objects:
            if o.type=='MESH' and o.data.materials[0].name in('white paint','black paint','deck'): o.hide_viewport=False
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
    top=3.05 if id=='F' else 2.3   # up to the deck edge
    def half(x,z):
        # a ray can slip through a freeing port or window, so look at a few spots round the point and keep the widest
        return max(half1(x+a,z+b) for a in((0,) if z<1 or x<-11 or x>10 else (-.45,0,.45)) for b in((0,-.22) if z>1 else (0,)))
    def half1(x,z):
        r=[]
        for sd in(-1,1):
            ok,p,*_=s.ray_cast(dg,Vector((x,sd*9,z)),Vector((0,-sd,0)),distance=9); r.append(p.y*sd if ok else 0.)
        return max(0.,float(np.mean(r)))
    def bottom(x):
        zz=[]
        for y in(.35,-.35):
            ok,p,*_=s.ray_cast(dg,Vector((x,y,-9)),Vector((0,0,1))); zz.append(p.z if ok else 1.)
        return float(np.mean(zz))
    X=[-11.85,-10.8,-9.6,-8.2,-6.,-3.4,-.6,2.2,4.8,6.8,8.4,9.6,10.6]; L=7; rings=[]
    if id=='G': X=[-11.7,-10.8,-9.6,-8.2,-6.,-3.4,-.6,2.2,4.8,6.8,8.3,9.5,10.5]
    for x in X:
        zb=min(bottom(x),1.2); zt=top+(.9*max(0,x/12)**2 if id=='G' else .5*max(0,x/12)**2); q=(np.arange(L)/(L-1))**1.35; zs=zb+(zt-zb)*q; ys=[half(x,z+(.06 if i==0 else 0)) for i,z in enumerate(zs)]; ys[0]=max(.04,min(ys[0],ys[1]*.85)); ys=[max(y,.05) for y in ys]; rings.append((x,zs,ys))
    dent=[(x,k,round(ys[k],2),round(ys[k+1],2)) for x,zs,ys in rings for k in range(L-1) if ys[k+1]<ys[k]*.93]; print('DENTS',dent)
    b=bmesh.new(); V_=[]
    for x,zs,ys in rings: V_.append([b.verts.new((x,-y,z)) for y,z in zip(ys[::-1],zs[::-1])]+[b.verts.new((x,y,z)) for y,z in zip(ys,zs)])
    xt=12.0 if id=='F' else 12.0; n=len(V_[0])
    for a,c in zip(V_[:-1],V_[1:]):
        for k in range(n): j=(k+1)%n; b.faces.new((a[k],a[j],c[j],c[k]))
    b.faces.new(V_[0]); 
    # stem: close the last ring to an edge
    lx,lz,_=rings[-1]; t0=b.verts.new((11.55,0,lz[-1])); t1=b.verts.new((lx+.15,0,lz[0]+.02)); R=V_[-1]; h=n//2
    mid=[t0]+[None]*(h-2)+[t1]
    for k in range(1,h-1): f=k/(h-1); mid[k]=b.verts.new((11.55*(1-f)+(lx+.15)*f,0,lz[::-1][k]))
    for k in range(h-1): b.faces.new((R[k],R[k+1],mid[k+1],mid[k])); b.faces.new((R[n-1-k-1],R[n-1-k],mid[k],mid[k+1]))
    b.faces.new((R[n-1],R[0],mid[0])); b.faces.new((R[h-1],R[h],mid[h-1]))
    bmesh.ops.triangulate(b,faces=b.faces); bmesh.ops.recalc_face_normals(b,faces=b.faces)
    if b.calc_volume(signed=True)<0: bmesh.ops.reverse_faces(b,faces=b.faces)
    open_e=sum(1 for e in b.edges if len(e.link_faces)!=2); tris=len(b.faces); vol=b.calc_volume()
    c=b.copy(); r=bmesh.ops.bisect_plane(c,geom=c.verts[:]+c.edges[:]+c.faces[:],plane_co=(0,0,0),plane_no=(0,0,1),clear_outer=True); bmesh.ops.holes_fill(c,edges=[e for e in c.edges if len(e.link_faces)==1]); bmesh.ops.triangulate(c,faces=c.faces); under=abs(c.calc_volume())
    cx=0.;tot=0.
    for f in c.faces: p,q_,r_=[v.co for v in f.verts]; v=p.dot(q_.cross(r_))/6; tot+=v; cx+=v*(p.x+q_.x+r_.x)/4
    info=dict(boat=id,triangles=tris,openEdges=open_e,watertight=open_e==0,dents=len(dent),wholeVolumeM3=round(vol,1),underwaterVolumeM3=round(under,1),displacementT=round(under*1.025,1),draughtM=round(-min(v.co.z for v in b.verts),2),beamM=round(2*max(v.co.y for v in b.verts),2),centreOfBuoyancyX=round(cx/tot,2),realBoat="No measured displacement was found. Our estimate for a boat like Searcher is about 260 t at 3.0 to 3.3 m draught.")
    me=bpy.data.meshes.new('physics_hull'); b.to_mesh(me); print('PHYS',json.dumps(info)); return me,info
if __name__=='__main__':
    for id in 'FG':
        me,info=build(id); json.dump(info,open(WORK+f'physics-{id}.json','w'),indent=1)
        V=[tuple(v.co) for v in me.vertices]; F=[tuple(p.vertices) for p in me.polygons]; reset(); m2=bpy.data.meshes.new('physics_hull'); m2.from_pydata(V,[],F); o=bpy.data.objects.new('physics_hull',m2); bpy.context.scene.collection.objects.link(o)
        o.select_set(True); bpy.ops.export_scene.gltf(filepath=WORK+f'physics-{id}.glb',use_selection=True)
    # picture (F): left the closed hull with its triangles, right the same hull over the boat
    if '--pic' in sys.argv:
        bpy.ops.wm.open_mainfile(filepath=WORK+'G.blend'); cycles(); s=bpy.context.scene; s.camera=None
        info=json.load(open(WORK+'physics-G.json'))
        for l in [o for o in s.objects if o.type=='LIGHT']: l.hide_render=True
        me2=bpy.data.meshes.new('ph'); me2.from_pydata(V,[],F); 
        grey(-3.2,True)
        import paint as P
        t=P.NT('phys'); w=t.n('Wireframe',{0:.035}).outputs[0]; sp=t.n('SeparateXYZ',{0:t.n('TexCoord').outputs['Object']}).outputs[2]; body=t.mix(t.step(sp,-.01,.01),(.06,.20,.26,1),(.50,.40,.22,1)); d=t.n('BsdfDiffuse',{0:t.mix(w,body,(.85,.85,.8,1))}).outputs[0]; mm=t.done(d)
        o=bpy.data.objects.new('ph',me2); s.collection.objects.link(o); me2.materials.append(mm)
        boat=[q for q in s.objects if q.type=='MESH' and q not in(o,) and q.name not in('stand','floor') and q.name.split('.')[0]!='block']
        for q in boat: q.hide_render=True
        shot(OUT+'hull-physics.jpg',1000,750,*SIDE,50,96,.6,1)
