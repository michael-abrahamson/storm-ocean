"""Seen from the sea, does any ray hit the back of a triangle first? Prints the share per detail level."""
from common import *
from mathutils.bvhtree import BVHTree
def seen(o,views,X,Y,Z,n=90):
    t=BVHTree.FromPolygons([v.co[:] for v in o.data.vertices],[p.vertices[:] for p in o.data.polygons]); hit=bad=0
    for c in views:
        c=Vector(c)
        for x in np.linspace(*X,n):
            for z in np.linspace(*Z,n//2):
                p=Vector((x,Y,z)); d=(p-c).normalized(); q=t.ray_cast(c,d)
                if q[0] is None: continue
                hit+=1; bad+=o.data.polygons[q[2]].normal.dot(d)>0
    return hit,bad
if __name__=='__main__':
    for w in args(what='cliff,rock')['what'].split(','):
        bpy.ops.wm.open_mainfile(filepath=f'{WORK}/{w}_lods.blend')
        for i in range(3):
            o=bpy.data.objects[f'{w}_lod{i}']; h,b=seen(o,[(-60,203,6),(-55,190,27),(0,200,5),(-150,200,5)],(-170,30),350.,(1,85)) if w=='cliff' else seen(o,[(-8,-30,4),(0,-60,3),(25,-20,5),(-25,20,5)],(-8,8),0.,(.5,3.5)); print('BACK',w,i,h,b,f'{100*b/max(h,1):.2f}%',flush=True)
