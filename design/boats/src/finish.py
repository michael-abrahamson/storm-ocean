import bpy
from stand import WORK
def finish(id):
    for o in bpy.data.objects:
        if o.type=='MESH' and o.data.materials and o.data.materials[0].name in('lamp glass','port light','starboard light','white light'): o.visible_diffuse=False; o.visible_shadow=False
    for m in list(bpy.data.materials):
        if m.users==0: bpy.data.materials.remove(m)
    t=0
    for o in bpy.data.objects:
        if o.type=='MESH': o.data.calc_loop_triangles(); t+=len(o.data.loop_triangles)
    print(id,'TRIANGLES',t,'objects',len(bpy.data.objects)); bpy.context.scene['triangles']=t; bpy.ops.wm.save_as_mainfile(filepath=WORK+id+'.blend',compress=True)
