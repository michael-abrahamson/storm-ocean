from common import *
a=args(ids='cliffs_of_moher,sea_cliff_rock_face,beach_cliff_rock_face,old_lighthouse,lighthouse,reykjanes_lighthouse')
for i in a['ids'].split(','):
    sc=reset(); gpu(sc,900,600,32,.7); studio(sc,2); o=scan(i); P=np.empty(len(o.data.vertices)*3,np.float32); o.data.vertices.foreach_get('co',P); P=P.reshape(-1,3); lo,hi=P.min(0),P.max(0); q=np.percentile(P,[1,99],axis=0); print('BOX',i,lo.round(2),hi.round(2),q.round(2).tolist(),tris(o),flush=True); c=(q[0]+q[1])/2; d=float(np.linalg.norm(q[1]-q[0]))
    for n,v in dict(f=(0,-1,.25),r=(1,0,.25),b=(0,1,.25),l=(-1,0,.25),t=(.01,-.3,1)).items(): v=np.array(v); cm=cam(sc,c+v/np.linalg.norm(v)*d*1.15,c,42); cm.data.clip_start=d/1000; cm.data.clip_end=d*50; out(sc,f'{S}/sk-{i}-{n}.jpg')
