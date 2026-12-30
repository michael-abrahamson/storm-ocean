"""Boat F: the ready-made red trawler (A) reworked in Blender. Saves work/F.blend."""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np,bmesh
import paint as P,kit as Kt,mats as Mt
bpy.ops.wm.open_mainfile(filepath=WORK+'A.blend'); s=bpy.context.scene
AFB=(.095,.024,.017); RED=(.235,.021,.016); WH=(.60,.58,.53)
# ---------- 1. throw away: signs, tiny hidden parts, black panels, toy rings, bow machine, trailing net wire
def islands(bm):
    seen=set()
    for f in bm.faces:
        if f in seen: continue
        st=[f]; seen.add(f); I=[]
        while st:
            g=st.pop(); I.append(g)
            for v in g.verts:
                for h in v.link_faces:
                    if h not in seen: seen.add(h); st.append(h)
        yield I
kill={'acmat_15','acmat_19','acmat_46','acmat_47','acmat_42','acmat_44'}; n0=0; windows=None
for o in [o for o in s.objects if o.type=='MESH']:
    m=o.data.materials[0].name
    if m=='acmat_47': windows=o.data.copy()
    if m in kill: bpy.data.objects.remove(o); continue
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=.0004)
    if m=='acmat_35': bmesh.ops.delete(b,geom=[v for v in b.verts if v.co.x<-17.75],context='VERTS')
    dead=[]
    for I in islands(b):
        v=[w.co for f in I for w in f.verts]; lo=[min(c[i] for c in v) for i in range(3)]; hi=[max(c[i] for c in v) for i in range(3)]
        if lo[0]>7.3 and hi[0]<9.3 and lo[1]>-1.3 and hi[1]<1.35 and lo[2]>3.15 and hi[2]<5.0: dead+=I
        if m=='acmat_8' : dead+=[f for f in I]
    n0+=len(dead); bmesh.ops.delete(b,geom=dead,context='FACES'); b.to_mesh(o.data); b.free()
    if not len(o.data.polygons): bpy.data.objects.remove(o)
print('removed faces',n0)
# ---------- 2. rust runs start at real places: freeing slots, portholes, anchors, windows, roof edge
px=lambda p:-(.11+(p-406)*.01478)*2.186
slots=[(158,180),(182,207),(232,262),(420,445),(452,485),(487,512),(600,625),(642,672),(675,695),(730,750)]; ports=[188,268,440,540]; g=np.random.default_rng(4); src=[]
for ch in(0,1):
    for a,b in slots:
        x0,x1=sorted((px(a),px(b)))
        for x in (x0,x1): src.append((ch,x+g.normal()*.03,3.30,g.uniform(.6,1.5),g.uniform(.03,.08),g.uniform(.7,1.)))
        for _ in range(4): src.append((ch,g.uniform(x0,x1),3.28,g.uniform(.3,1.6),g.uniform(.012,.04),g.uniform(.3,.8)))
    for p in ports:
        for d in(-.13,.0,.13): src.append((ch,px(p)+d,2.2,g.uniform(.5,1.6),g.uniform(.02,.05),g.uniform(.5,.95)))
    for d in np.linspace(-.35,.35,7): src.append((ch,9.0+d,1.9,g.uniform(.6,1.7),g.uniform(.03,.10),g.uniform(.6,1.)))
    src+=P.scatter(20+ch,ch,(-11.9,9.5),(2.2,3.05),46,(.4,1.9),(.010,.05),(.25,.8))+P.scatter(30+ch,ch,(-11.9,10.5),(3.6,4.9),44,(.2,.9),(.008,.035),(.25,.75))+P.scatter(40+ch,ch,(-11.5,9.),(.5,1.2),30,(.3,.8),(.01,.04),(.2,.6))
    for x in (.48,1.05,1.27,1.76,2.89,3.46,3.67,4.23,4.44,4.98): src.append((ch,x,5.45,g.uniform(.4,1.7),g.uniform(.015,.045),g.uniform(.4,.9)))
    src+=P.scatter(50+ch,ch,(0,5.2),(4.6,6.3),20,(.3,1.2),(.008,.03),(.25,.7))+P.scatter(60+ch,ch,(-.5,6),(6.9,7.4),16,(.2,.6),(.01,.04),(.3,.8))
for y in (-2.38,-.95,-.8,-.16,.06,.7,.95,2.38): src.append((2,y,5.45,g.uniform(.5,1.8),g.uniform(.015,.045),g.uniform(.4,.9)))
src+=P.scatter(70,2,(-3.4,3.4),(1.6,4.6),60,(.4,1.9),(.012,.06),(.3,.9))+P.scatter(71,2,(-2.6,2.6),(5.4,7.4),24,(.2,.8),(.008,.03),(.3,.7))
P.RUNS[0]=P.runs_image('runs-F',src)
src2=0
M=Mt.common(RED,[(-9,AFB),(.10,(.02,.02,.02)),(.30,RED),(.90,WH),(1.04,RED),(3.02,WH)],(.085,.105,.092),(.22,.024,.018),(.20,.026,.02),WH)
mp={39:'hull',3:'white',40:'white',9:'roof',1:'white',2:'grey',12:'gear',18:'yellow',13:'yellow',7:'redpaint',10:'anchor',11:'white',14:'grey',16:'grey',15:'grey',36:'steel',37:'grey',20:'boot',21:'black',27:'grey',29:'boot',32:'boot',33:'grey',35:'wire',4:'brass',43:'steel',48:'white',6:'steel',17:'navred',34:'navgreen',19:'grey',41:'deck',0:'boot'}
for o in [o for o in s.objects if o.type=='MESH']:
    k=int(o.data.materials[0].name.split('_')[1]); mn=mp.get(k,'grey'); o.data.materials.clear(); o.data.materials.append(M[mn]); o['part']=mn
    if k==0:
        o.data.materials.append(M['hull'])
        for p in o.data.polygons: p.material_index=1 if p.center.z<.3 else 0
    if k in(3,2,41):
        o.data.materials.append(M['deck'])
        for p in o.data.polygons:
            if p.normal.z>.9 and 2.7<p.center.z<3.55 and p.area>.002: p.material_index=1
    o.name={'hull':'hull','brass':'propeller'}.get(mn,o.name); 
    if k==0 and max(v.co.z for v in o.data.vertices)<.4: o.name='rudder and keel'
dg=bpy.context.evaluated_depsgraph_get()
def down(x,y,z=30): bpy.context.view_layer.update(); ok,p,*_=s.ray_cast(bpy.context.evaluated_depsgraph_get(),Vector((x,y,z)),Vector((0,0,-1))); return p.z if ok else 3.2
D=3.2
for q in [(8.4,0),(-9.4,0),(-10.1,0),(-10.1,2.4),(-5.7,0),(-7.6,0),(-7.6,-2.3),(-.55,.9),(-4.6,2.4),(2,2.9),(9.5,1.2),(-11.3,-2)]: print('down',q,round(down(*q),2))
# ---------- 3. glass: the old black panels had real holes behind them
b=bmesh.new(); b.from_mesh(windows); bmesh.ops.remove_doubles(b,verts=b.verts,dist=.001); K=Kt.Kit()
for I in islands(b):
    v=[w.co for w in {w for f in I for w in f.verts}]; c=sum(v,Vector())/len(v); n=I[0].normal; n=n if (c-Vector((2.6,0,c.z))).dot(n)>0 else -n
    K.add('glass','glass',[tuple(w.co-n*.012) for f in I for w in f.verts],[[k*len(I[0].verts)+j for j in range(len(f.verts))] for k,f in enumerate(I)])
    lo=min(v,key=lambda q:q.z).z; hi=max(v,key=lambda q:q.z).z; t=n.cross(Vector((0,0,1))).normalized(); w=[q.dot(t) for q in v]; w0,w1=min(w),max(w); up=t.cross(n); up=up if up.z>0 else -up
    def at(a,h,o=.012): base=c+t*(a-c.dot(t)); return np.array(base+up*((h-c.z)/up.z)+n*o)
    q=[at(w0,lo),at(w1,lo),at(w1,hi),at(w0,hi)]; q=np.array([p for i in range(4) for p in (q[i],q[i]*.93+q[(i+1)%4]*.07)]); K.tube('window_seals','rubber',q,.022,6,True)
    if n.x>.5: Kt.windowwiper(K,at((w0+w1)/2,lo,0),at((w0+w1)/2,hi,0),np.array(n),.52,.55 if c.y>0 else -.55)
# ---------- 4. the inside of the wheelhouse
Kt.interior(K,5.12,2.0,2.32,4.42,5.47,6.30)
K.box('wheelhouse_inside','lino',(.95,0,4.40),(2.1,2.9,.04)); K.box('wheelhouse_inside','panel',(-.02,0,4.95),(.03,2.8,1.0)); K.box('wheelhouse_inside','ceil',(.95,0,6.31),(2.1,2.9,.03)); K.box('wheelhouse_inside','woodtrim',(.42,.95,4.86),(.8,.9,.05)); K.box('wheelhouse_inside','seat',(.42,-.95,4.72),(.75,.95,.16),None,.05)
Kt.light('cabin',(3.2,.3,6.1),16,None,.10); Kt.light('cabin',(1.0,0,6.1),9,None,.10); Kt.light('instruments',(4.35,.1,5.75),1.6,None,.25,col=(.55,.75,.6))
# ---------- 5. gear
zd=lambda x,y:down(x,y,4.6)
bpy.ops.import_scene.gltf(filepath=MOD+'ship_windlass_winch/scene.gltf'); w=[o for o in bpy.context.selected_objects if o.type=='MESH']
wm=[n.image for n in w[0].data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE' and 'diff' in n.image.name.lower()] or [n.image for n in w[0].data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE']
for o in w: mw=o.matrix_world.copy(); o.parent=None; o.data.transform(mw); o.matrix_world=Matrix()
bpy.context.view_layer.objects.active=w[0]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in w]; bpy.ops.object.join(); w=bpy.context.object
dm=w.modifiers.new('d','DECIMATE'); dm.ratio=.20; bpy.ops.object.modifier_apply(modifier='d'); w.data.transform(Matrix.Translation((8.55,0,3.22+.312*.78))@Matrix.Rotation(-math.pi/2,4,'Z')@Matrix.Scale(.78,4)); w.name='windlass'; w.data.materials.clear(); w.data.materials.append(P.steel('windlass paint',(1,1,1),.45,0,.3,.45,uv=wm[0]))
for o in [o for o in bpy.data.objects if o.type=='EMPTY']: bpy.data.objects.remove(o)
Kt.lifebuoys([((3.4,-2.58,4.55),(-.05,-1,0)),((3.4,2.50,4.55),(-.05,1,0)),((.6,-1.62,4.5),(0,-1,0)),((-9.0,-3.2,4.75),(0,-1,0))])
for y in(-1,1):
    for x in(-7.6,-3.4,.9): Kt.tyre(K,(x,y*3.76,2.05),(0,1,.0),.40,.115,(x,y*3.55,3.75))
    # trawl doors hung on the stern quarters
    R=np.array(Matrix.Rotation(.10*y,3,'X')); c=np.array((-12.16,y*2.35,2.0)); K.box('trawl_doors','green',c,(.05,1.55,1.95),None,.02)
    for z in(-.6,0,.6): K.box('trawl_doors','green',c+(-.05,0,z),(.06,1.5,.07))
    K.box('trawl_doors','steel',c+(0,0,-1.0),(.12,1.62,.12)); K.tube('trawl_doors','wire',[c+(-.05,.5,.7),c+(-.42,0,.55),c+(-.05,-.5,.7)],.02,6); K.tube('warps','wire',Kt.cat(c+(-.3,0,.65),(-9.2,y*2.2,5.75),-.0,6),.012,6)
top=6.23; PX=-9.0
for y in(-1,1): K.rev('gantry_blocks','steel',(PX,y*2.2,top-.62),[(.02,-.06),(.17,-.06),(.13,0),(.17,.06),(.02,.06)],(0,1,0),20); K.box('gantry_blocks','yellow',(PX,y*2.2,top-.50),(.10,.17,.46)); K.tube('warps','wire',Kt.cat((PX,y*2.2,top-.47),(-5.35,-.45+y*.35,4.75),.12,16),.012,6)
for a,b_,sg in [((1.7,0,12.3),(11.55,0,5.35),.25),((1.55,.1,12.0),(PX,2.6,top),.35),((1.55,-.1,12.0),(PX,-2.6,top),.35),((1.6,.8,10.35),(4.6,2.7,7.5),.02),((1.6,-.8,10.35),(4.6,-2.7,7.5),.02)]: K.tube('rigging','wire',Kt.cat(a,b_,sg,18),.011,6)
# net drum in front of the portal, as on the Brittany stern trawler photo
c=(-7.75,.05,4.62); Kt.drum(K,c,(0,1,0),2.5,.22,.98,'net',.80,'net_drum','gear'); Kt.netroll(K,(c[0],c[1]-.62,c[2]),(0,1,0),1.2,.80,3); Kt.netroll(K,(c[0],c[1]+.62,c[2]),(0,1,0),1.2,.76,6,'net2'); K.cyl('net_drum','steel',(c[0],-1.55,c[2]),(c[0],1.65,c[2]),.07,14)
for y in(-1.42,1.52):
    for dx in(-.55,.55): K.box('net_drum','gear',(c[0]+dx/2,y,(3.5+c[2])/2),(.12,.10,1.28),np.array(Matrix.Rotation(-math.atan2(dx,1.1),3,'Y')))
    K.box('net_drum','gear',(c[0],y,3.52),(1.35,.16,.10)); K.box('net_drum','steel',(c[0],y,c[2]),(.24,.16,.24))
Kt.netpile(K,(-10.35,.35,3.24),.75,1.2,.5,5,'net',16)
for i,(x,y,k_) in enumerate([(-.62,.95,3),(-.62,-.55,2)]):
    for j in range(k_): Kt.fishbox(K,(x+g.normal()*.015,y+g.normal()*.015,zd(x,y)+.275*j),g.normal()*.05+math.pi/2,('boxblue','boxgrey')[(i+j)%2])
Kt.coil(K,(9.9,-.85,zd(9.9,-.85)),.34,6,3,'rope',.02,1); Kt.coil(K,(9.9,.85,zd(9.9,.85)),.32,5,4,'rope2',.02,2); Kt.coil(K,(-4.4,2.5,zd(-4.4,2.5)),.38,6,3,'rope',.022,3); Kt.coil(K,(-11.0,-2.2,zd(-11,-2.2)),.36,6,2,'rope2',.02,4)
g2=np.random.default_rng(8); q=[(-4.4+.38*0,2.1,D+.03)]; 
for i in range(26): q.append((-4.2+i*.17,2.45+.18*math.sin(i*.55)+.05*g2.normal(),D+.035))
K.tube('ropes','boot',q,.022,7)
# ---------- 6. lamps, the same places as the chosen look
L=Kt.flood
for y in(-1,1):
    L(K,(-.12,y*1.15,7.95),(-.75,.10*y,-1),430,post=(.05,y*1.15,7.3)); L(K,(PX+.15,y*1.5,top+.22),(.62,-.12*y,-1),300,post=(PX,y*1.5,top)); L(K,(5.55,y*1.55,7.95),(.95,.20*y,-.62),260,post=(5.3,y*1.55,7.35)); L(K,(1.6,y*1.95,7.75),(.02,y*.95,-1),300,post=(1.6,y*1.7,7.3))
L(K,(1.15,-.32,11.1),(-.55,-.12,-1),560,post=(1.45,-.1,11.1)); L(K,(1.15,.32,11.1),(-.55,.12,-1),360,post=(1.45,.1,11.1))
Kt.light('nav red',(4.3,3.35,7.46),7,None,.04,col=(1,.03,.02)); Kt.light('nav green',(4.3,-3.35,7.46),6,None,.04,col=(.02,1,.35))
K.rev('nav_lamps','navwhite',(1.95,0,13.1),[(0,-.07),(.055,-.06),(.055,.06),(0,.07)],(0,0,1),14); Kt.light('masthead',(2.1,0,13.1),9,None,.05,col=(1,.86,.66)); K.rev('nav_lamps','navwhite',(-12.12,0,4.55),[(0,-.06),(.05,-.05),(.05,.05),(0,.06)],(0,0,1),14); Kt.light('stern light',(-12.3,0,4.55),5,None,.05,col=(1,.86,.66))
K.make(M)
s['inside_cam']=(2.35,.70,6.02,6.0,-.42,5.22,21,1.5)
import finish; finish.finish('F')
