from lens import *
a=args(scale=.5,spp=128,lit=0,out=S+'/lens-A',q=0); sc=reset(); gpu(sc,1290,540,a['spp'],a['scale'],24); sc.cycles.transmission_bounces=24
e,o=lens(a['q'],math.radians(33),1. if a['lit'] else 0.); print('TRIS',sum(tris(x) for x in o.values()),flush=True); e.location=(0,0,0)
if a['lit']:
    e.rotation_euler.z=math.radians(1.2); studio(sc,.05)
else: studio(sc,1.3); sun(sc,(-1,-1,.9),2.5,20)
sc.world.node_tree.nodes['Background']
for x,y,w in((-3,-2.4,1.6),(3.2,-1.5,1.0)):   # softboxes so the glass has something to show
    l=bpy.data.lights.new('s','AREA'); l.energy=(160 if not a['lit'] else 5)*w; l.size=1.2; l.size_y=2.4; l.shape='RECTANGLE'; ob=bpy.data.objects.new('s',l); ob.location=(x,y,.8); ob.rotation_euler=(Vector((0,0,0))-ob.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(ob)
mesh_np('floor',[[-30,-30,-2.05],[30,-30,-2.05],[30,30,-2.05],[-30,30,-2.05]],[[0,1,2,3]],mat=plain('f',(.0194,.0222,.0232),.6)); cam(sc,*(((0,-9.6,.9),(0,0,-.30),45) if not a['lit'] else ((0,-14,0.03),(0,0,-.26),66))); out(sc,a['out']+('-lit' if a['lit'] else '')+'.jpg',ev=0)
