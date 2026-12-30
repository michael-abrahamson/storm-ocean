"""Sea rocks: a real scan wrapped over a low dome, so every bump is measured rock. New scan = one line in ROCKS.
 id: (scan, x centre, z centre, half patch x, half patch z on the scan, world size a,b,c (half length, half width, height), relief gain, outline seed)"""
from cliffscene import *
ROCKS=dict(A=('namaqualand_cliff_02',.6,3.0,8.6,3.6,(9.,5.6,3.8),1.45,3),B=('coastal_cliff_02',-3.,5.2,11.,5.2,(7.2,5.6,5.6),1.1,8),C=('beach_cliff_rock_face',.3,4.6,6.4,4.0,(11.,6.5,4.0),1.3,5))
GAIN=dict(namaqualand_cliff_02=(.8,.84,.84),coastal_cliff_02=(1.0,.95,.85),coastal_cliff_04=(1.1,1.0,.86),coastal_cliff_01=(.8,.74,.64),beach_cliff_rock_face=(.50,.48,.43))
def rock(k,wet=0.,mat=True):
    id,xc,zc,u0,v0,(a,b,c),g,seed=ROCKS[k]; o=scan(id); m=o.data; n=len(m.vertices); P=np.empty(n*3,np.float32); m.vertices.foreach_get('co',P); P=P.reshape(-1,3)
    if id=='beach_cliff_rock_face': P=P*np.array([-1,-1,1.]); P[:,2]-=P[:,2].min(); P[:,1]-=.018*P[:,0]**2*0
    u=(P[:,0]-xc)/u0; v=(P[:,2]-zc)/v0; h=P[:,1]; r=np.sqrt(np.sqrt(u**4+v**4)*.5+.5*(u*u+v*v)); inside=r<1.02; h0=np.median(h[inside]); ph=np.arctan2(v,u); th=np.clip(r,0,1.2)*math.radians(100); q=.86+.16*C.noise(np.cos(ph)*.13+.3,np.sin(ph)*.13+seed*.13,50+seed); s=np.sin(th)*q
    N=np.stack([np.sin(th)*np.cos(ph)/a,np.sin(th)*np.sin(ph)/b,np.cos(th)/c],1); N/=np.linalg.norm(N,axis=1,keepdims=True)
    hh=np.clip(h-h0,-3.5,3.5); rim=1-C.ss(.8,1.02,r)*.7; sc=(a+b)/(u0+v0)*g; W=np.stack([a*s*np.cos(ph),b*s*np.sin(ph),c*np.cos(th)],1)+N*(hh*rim*sc)[:,None]; m.vertices.foreach_set('co',W.astype(np.float32).ravel())
    import bmesh; bm=bmesh.new(); bm.from_mesh(m); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.where(~inside)[0]],context='VERTS'); bm.to_mesh(m); bm.free()
    if m.has_custom_normals:
        with bpy.context.temp_override(object=o,active_object=o): bpy.ops.mesh.customdata_custom_splitnormals_clear()
    m.update(); o.name='rock'+k
    # outward facing?
    f=m.polygons[len(m.polygons)//2]; nn=np.empty(len(m.polygons)*3,np.float32); m.polygons.foreach_get('normal',nn); 
    if nn.reshape(-1,3)[:,2].mean()<0: m.flip_normals()
    if mat: scanmat(o,id,wet,GAIN[id],.35,.25)
    return o
if __name__=='__main__':
    a=args(ids='ABC',scale=.5,spp=64,out=S+'/rocks')
    for k in a['ids']:
        for mode in('grey','night'):
            ZS[0]=2.6
            ZW[0]=0. if mode=='grey' else 1.; sc=reset(); gpu(sc,645,540,a['spp'],a['scale']); o=rock(k,1. if mode=='night' else 0.); A,B,H=ROCKS[k][5]; print('TRIS',k,tris(o),flush=True)
            if mode=='grey':
                mesh_np('floor',[[-300,-300,0.4],[300,-300,0.4],[300,300,0.4],[-300,300,0.4]],[[0,1,2,3]],mat=plain('f',(.0194,.0222,.0232),.9)); light(sc,'day'); cam(sc,(-A*.9,-A*3.3,H*1.5),(0,0,H*.38),50)
            else:
                import cliffshape
                old=C.coasty; C.coasty=lambda x:np.where(np.abs(x)<A*1.25,0-B*1.1*np.sqrt(np.clip(1-(x/A/1.25)**2,0,1)),60.); s=sea(False,.42,2.4); C.coasty=old; s.location.z=.3; cam(sc,(-A*.9,-A*3.3,H*1.5),(0,0,H*.38),50)
                light(sc,'night',moon=.06,boat=((-A*2.4,-A*2.6,7),700,(0,0,2.5)))
                l=bpy.data.lights.new('b','SPOT'); l.energy=3.5e4; l.spot_size=.5; l.color=(1,.965,.88); l.shadow_soft_size=.2; ob=bpy.data.objects.new('b',l); ob.location=(70,45,34); ob.rotation_euler=(Vector((0,0,2))-ob.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(ob)
            out(sc,f"{a['out']}-{k}-{mode}.jpg",ev=.3 if mode=='grey' else 3.4)
