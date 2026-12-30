from cliffscene import *
a=args(res=.3,view='day',scale=.5,spp=64,out=S+'/b',fine=.1,mist=.0011,ev=0.); sc=reset(); v=a['view']; night=v!='day'
gpu(sc,1290,540,a['spp'],a['scale']); sc.cycles.volume_bounces=0
o=cliffmesh(a['res'],wet=1. if night else 0.,win=(-105,-25,42,a['fine']) if v=='close' else None); sea(not night); print('TRIS',tris(o))
p,l,f=VIEWS[v]; cam(sc,p,l,f)
if v=='day': light(sc,'day')
elif v=='night': light(sc,'night',beamat=(-75,350),boat=((-60,212,9),14000,(-70,350,16)),moon=.06); mist(sc,a['mist'])
else: light(sc,'night',beamat=(-60,352),boat=((-52,322,8),2600,(-66,356,11)),moon=.06,beam=.6)
out(sc,f"{a['out']}-{v}.jpg",ev=a['ev'] or (3. if night else 0.))
