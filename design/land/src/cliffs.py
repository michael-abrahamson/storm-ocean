"""All cliff options on the same stand. opt=A|B|C|D view=day|night|close. A new scan = one line in PIECES_* or SHAPE."""
from cliffscene import *
from rocks import rock,GAIN,ROCKS
a=args(opt='B',view='day',scale=.5,spp=64,res=.3,fine=.07,out=S+'/cliff',save='') if __name__=='__main__' else {}
GAIN.update(namaqualand_cliff_02=(1.15,1.15,1.1),coastal_cliff_02=(1.35,1.24,1.07),coastal_cliff_04=(1.35,1.2,1.0),coastal_cliff_01=(1.2,1.1,.95),sea_cliff_rock_face=(.6,.56,.49),beach_cliff_rock_face=(.55,.50,.43),cliffs_of_moher=(.30,.29,.265))
# scan, x, base z, scale, yaw (deg from facing the sea), out from our face (m), mirror
STACK=[]      # rows lean back with the cliff and overlap the row below by about a third
for r_,(z_,row) in enumerate([(-5,[('coastal_cliff_04',-78,2.0,0),('coastal_cliff_02',-196,2.5,1),('coastal_cliff_02',52,2.6,0),('namaqualand_cliff_02',-140,3.6,0),('namaqualand_cliff_02',0,3.5,1),('coastal_cliff_02',150,2.6,1),('coastal_cliff_02',-290,2.6,0)]),
 (12,[('coastal_cliff_02',-165,2.9,0),('coastal_cliff_02',-58,2.8,1),('namaqualand_cliff_02',-108,3.9,1),('coastal_cliff_02',40,2.7,0),('coastal_cliff_04',160,2.6,1),('coastal_cliff_04',-290,2.6,0)]),
 (31,[('coastal_cliff_04',-120,2.5,1),('coastal_cliff_02',-22,2.9,0),('coastal_cliff_02',72,2.6,1),('namaqualand_cliff_02',-178,3.9,0),('coastal_cliff_01',-300,2.6,1),('coastal_cliff_01',200,2.6,0)]),
 (None,[('coastal_cliff_02',-150,2.3,1),('coastal_cliff_02',-70,2.2,0),('namaqualand_cliff_02',-14,3.2,0),('coastal_cliff_02',58,2.2,0),('coastal_cliff_02',-196,2.2,0),('coastal_cliff_02',-110,2.2,1),('coastal_cliff_02',20,2.1,1),('coastal_cliff_04',190,2.5,0),('coastal_cliff_04',-300,2.5,1),('coastal_cliff_02',110,2.4,0),('coastal_cliff_02',-245,2.4,0)])]):
    for i_,(id_,x_,s_,m_) in enumerate(row): STACK.append((id_,x_,z_ if z_ is None else z_+((i_*37+r_*11)%7-3)*.8,s_,((i_*53+r_*29)%11)-5,1.2,m_,9))
FOOT=[('coastal_cliff_02',-68,-4,2.3,2,1.6,0,5),('namaqualand_cliff_02',-109,-8,3.6,-10,2.4,0,8),('coastal_cliff_02',-158,-4,2.0,4,1.8,1,5),('coastal_cliff_02',2,-5,2.2,3,1.8,1,5),('namaqualand_cliff_02',40,-7,3.3,8,2.4,1,8),('beach_cliff_rock_face',-24,-8,2.4,0,1.2,0,0),('coastal_cliff_02',-218,-4,2.2,3,1.8,0,5),('coastal_cliff_02',90,-4,2.2,3,1.8,0,5)]
SHAPE=dict(id='cliffs_of_moher',x=(16.05,17.95),scale=152.)
_c={}
def scan_oriented(id):
    if id not in _c:
        o=scan(id); m=o.data; P=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',P); P=P.reshape(-1,3)
        if id=='beach_cliff_rock_face': P=P*np.array([1,1,1.]); P[:,2]-=P[:,2].min(); P[:,1]*=-1; P[:,0]*=-1
        P[:,2]-=np.percentile(P[:,2],.5); P[:,1]-=np.median(P[:,1]); P[:,0]-=(P[:,0].min()+P[:,0].max())/2; m.vertices.foreach_set('co',P.astype(np.float32).ravel()); m.update()
        if id.startswith('coastal'):    # drop the flat ground behind the face
            import bmesh; b=bmesh.new(); b.from_mesh(m); b.verts.ensure_lookup_table(); bmesh.ops.delete(b,geom=[b.verts[i] for i in np.where(P[:,1]<-2.2)[0]],context='VERTS'); b.to_mesh(m); b.free()
        scanmat(o,id,WET,GAIN.get(id,(.8,.8,.8))); bpy.context.scene.collection.objects.unlink(o); _c[id]=(m,P)
    return _c[id]
def facey(x,z0,z1):
    xs=np.linspace(*x,40); zz=np.linspace(z0,z1,20)[:,None]; D,_,_=C.face(np.broadcast_to(xs,(20,40)).copy(),np.broadcast_to(zz,(20,40)).copy()); return (C.coasty(xs)-D)
ROLL=dict(namaqualand_cliff_02=-12,beach_cliff_rock_face=-10)      # turn blocky scans so their cracks follow our tilted beds
def place(L,roll=False):
    out=[]
    for id,x,z,s,yaw,o_,mir,lean in L:
        m,P=scan_oriented(id); w=(P[:,0].max()-P[:,0].min())*s*.42; h=np.percentile(P[:,2],97)*s; z=float(C.turf(np.array([float(x)]))[0][0])-1.6-h*.985 if z is None else z; y=np.median(facey((x-w,x+w),max(z,1),max(z,1)+4)); ob=bpy.data.objects.new('piece_'+id,m); bpy.context.scene.collection.objects.link(ob); ob.location=(x,y-o_-(1.8 if roll else 0),z); ob.scale=((-s if mir else s),s,s); ob.rotation_euler=(Matrix.Rotation(math.radians(180+yaw),4,'Z')@Matrix.Rotation(math.radians(lean),4,'X')@Matrix.Rotation(math.radians((ROLL.get(id,0) if roll else 0)*(-1 if mir else 1)),4,'Y')).to_euler(); out.append((ob,x,z,w,h))
    return out
def blocks(n,seed,mat,scans=None,xr=(-190,50)):
    r=np.random.default_rng(seed); V=[C.block(i) for i in range(7)]; ms=[]
    if scans: ms=scans
    else:
        for i,(v,f) in enumerate(V): o=mesh_np('blk%d'%i,v,f,mat=mat,attrs=dict(tint=np.full(len(v),(i-3)*.5),top=np.zeros(len(v)),hollow=np.zeros(len(v)))); o.data.set_sharp_from_angle(angle=.6); ms.append((o.data,1.)); bpy.data.objects.remove(o)
    cen=np.array([-128,-41,12,-88,-150,-70,30]); 
    for i in range(n):
        c=cen[r.integers(len(cen))]; x=c+r.normal()*11 if r.random()<.75 else r.uniform(*xr); s=np.clip(np.exp(r.normal()*.55+.35),.6,4.2); y=C.coasty(x)-C.face(np.array([[x]]),np.array([[3.]]))[0][0,0]-r.uniform(-1.5,3.5)-s*.5; m,k=ms[r.integers(len(ms))]; o=bpy.data.objects.new('block',m); bpy.context.scene.collection.objects.link(o); o.location=(x,y,r.uniform(-1.2,.6)+.25*s); o.scale=(s*k,)*3; o.rotation_euler=(r.uniform(-.5,.5),r.uniform(-.5,.5),r.uniform(0,6.28)) if not scans else (r.uniform(-.15,.15),r.uniform(-.15,.15),r.uniform(0,6.28))
def moher():
    o=scan(SHAPE['id']); m=o.data; import bmesh; b=bmesh.new(); b.from_mesh(m); x0,x1=SHAPE['x']; bmesh.ops.delete(b,geom=[v for v in b.verts if not x0-.7<v.co.x<x1+.7],context='VERTS'); b.to_mesh(m); b.free(); P=np.empty(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',P); P=P.reshape(-1,3); s=SHAPE['scale']; lo=P[P[:,2]<.25]; cx=np.array([(x0+x1)/2,np.median(lo[:,1]),0.005]); P=(P-cx)*s; P[:,0]+=-70; P[:,2]-=30; P[:,1]+=C.coasty(np.array([-70.]))[0]-4; m.vertices.foreach_set('co',P.astype(np.float32).ravel()); m.update(); scanmat(o,SHAPE['id'],WET,GAIN[SHAPE['id']],.45,1.6)
    n=int(((P[:,0]>-190)&(P[:,0]<50)).sum()); print('MOHER verts in section',n,'height',P[:,2].max()); return o
def build(opt,res=.3,win=None,wet=0.):
    global WET; WET=wet; mat=rockmat(wet); ob=None
    if opt=='A':
        ob=cliffmesh(res,wet,mat,win=win,push=lambda x,z:3.5*C.ss(1.,-3.,z-C.turf(x)[0]),lip=3.6); place(STACK); sc_=[(rock(k,wet),.16) for k in 'AB']; [bpy.context.scene.collection.objects.unlink(o) for o,_ in sc_]; blocks(90,4,mat,[(o.data,k) for o,k in sc_])
    elif opt=='B': ob=cliffmesh(res,wet,mat,win=win); blocks(150,3,mat)
    elif opt=='C':
        for k in GAIN: GAIN[k]=tuple(1.6*v for v in GAIN[k])
        P=place(FOOT,True)
        def push(x,z):
            p=0*x
            for o,xc,z0,w,h in P: p=np.maximum(p,1.6*C.ss(1.18,.85,np.abs(x-xc)/(w/.84))*C.ss(z0+h+1.,z0+h-3.5,z))
            return p
        ob=cliffmesh(res,wet,mat,win=win,push=push); sc_=[(rock(k,wet),.17) for k in 'AB']; [bpy.context.scene.collection.objects.unlink(o) for o,_ in sc_]; blocks(80,3,mat,[(o.data,k) for o,k in sc_]); blocks(60,9,mat)
    elif opt=='D': ob=moher()
    return ob
if __name__=='__main__':
    sc=reset(); v=a['view']; night=not v.startswith('day'); gpu(sc,1290,540,a['spp'],a['scale']); sc.cycles.volume_bounces=0
    build(a['opt'],a['res'],(-112,-32,34,a['fine']) if 'close' in v else None,1. if night else 0.); sea(not night); dg=sum(tris(o) for o in sc.objects if o.type=='MESH' and o.name!='sea'); print('TRIS',a['opt'],dg,flush=True)
    p,l,f=VIEWS[v.replace('day-','')]; cam(sc,p,l,f)
    if not night: light(sc,'day')
    elif v=='night': light(sc,'night',beamat=(-78,352),boat=((-60,194,9),16000,(-64,232,0)),moon=.22,beam=9.,amb=1.6); mist(sc,.0004)
    else: light(sc,'night',beamat=(-62,350),boat=((-50,316,8.5),6500,(-66,354,10)),moon=.30,beam=.9,amb=4.)
    out(sc,f"{a['out']}-{a['opt']}{'' if v=='day' else '-'+v}.jpg",ev={'day':.4,'night':3.1,'close':3.3,'day-close':.4}[v])
