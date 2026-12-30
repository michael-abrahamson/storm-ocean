from common import *
a=args(ids='coastal_cliff_01,coastal_cliff_02,coastal_cliff_04,namaqualand_cliff_02'); sc=reset(); gpu(sc,1290,540,32,.75); studio(sc); sun(sc,(-.6,-1,1),2.5)
y=0
for i in a['ids'].split(','):
    for o in [x for x in sc.objects if x.type in('MESH','CAMERA')]: bpy.data.objects.remove(o)
    o=scan(i); b=np.array(o.bound_box); lo,hi=b.min(0),b.max(0); print(i,lo,hi,len(o.data.polygons)); c=(lo+hi)/2
    for s,n in((-1,'f'),(1,'b')): cam(sc,(c[0],c[1]+s*(hi[0]-lo[0])*.95,c[2]+8),c,35); out(sc,f'{S}/scan-{i}-{n}.jpg')
