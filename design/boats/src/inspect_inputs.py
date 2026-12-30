# Lists size, parts, open edges and pictures of each ready-made model.
import bpy,sys,os,json,numpy as np
M='C:/Users/Michael/Documents/storm-ocean/design/assets/models/'
out={}
for m,f in [('smal_fishing_trawler_ii','scene'),('smal_fishing_trawler','scene'),('agios_spyridon_trawler','scene'),('malpas_trawler','scene'),('portuguese_fishing_trawler','scene'),('ship_windlass_winch','scene'),('lifebuoy','lifebuoy'),('life_jacket','life_jacket')]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=M+m+'/'+f+'.gltf')
    dg=bpy.context.evaluated_depsgraph_get()
    rows=[];tt=0;lo=np.full(3,1e9);hi=-lo
    for o in bpy.data.objects:
        if o.type!='MESH':continue
        me=o.data;n=len(me.vertices)
        co=np.empty(n*3);me.vertices.foreach_get('co',co);co=co.reshape(-1,3)
        mw=np.array(o.matrix_world);w=co@mw[:3,:3].T+mw[:3,3]
        me.calc_loop_triangles();t=len(me.loop_triangles);tt+=t
        a,b=w.min(0),w.max(0);lo=np.minimum(lo,a);hi=np.maximum(hi,b)
        rows.append((o.name,t,[x.name for x in me.materials if x],a.round(2).tolist(),b.round(2).tolist()))
    ex=json.load(open(M+m+'/'+f+'.gltf',encoding='utf8'))['asset'].get('extras')
    print('=====',m,'tris',tt,'lo',lo.round(3),'hi',hi.round(3),'size',(hi-lo).round(3),'objs',len(rows));print(ex)
    for r in rows[:70]:print(r)
    for i in bpy.data.images:print('  img',i.name,tuple(i.size),end=';')
    print()
