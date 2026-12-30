"""glb files with pictures sized to the distance: close 2048, middle 1024 (sitting 512), far 256 and colour only. JPEG inside"""
import bpy,sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import birdgeo as g, lods
SZ={0:(2048,1024,512),1:(1024,512,256),2:(256,0,0)}
for w,sit in (('gull',0),('fulmar',0),('fulmar',1)):
    for lod in (0,1,2):
        bpy.ops.wm.read_factory_settings(use_empty=True); m=lods.farmat(w) if lod==2 and not sit else g.mats(w); f=g.WORK+'%s%s-lod%d.glb'%(w,'-sit' if sit else '',lod); arm,o,B=(g.makesit if sit else g.make)(w,lod,m)
        for x in set(m):
            nt=x.node_tree; b=nt.nodes['Principled BSDF']; out=nt.nodes['Material Output']; nt.links.new(b.outputs[0],out.inputs[0])
            if lod==2:
                for k in ('Normal','Roughness'):
                    for l in list(b.inputs[k].links): nt.links.remove(l)
                b.inputs['Roughness'].default_value=.6
        for i in bpy.data.images:
            if not i.name.startswith(w): continue
            z=SZ[lod][1 if i.name.endswith('normal') else 2 if i.name.endswith('rough') else 0]
            if z and i.size[0]>z: i.scale(z,z); i.pack()
        bpy.ops.export_scene.gltf(filepath=f,export_format='GLB',export_yup=True,export_image_format='JPEG',export_image_quality=88)
        # read it back
        n=g.tris(o); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f); q=[o for o in bpy.data.objects if o.type=='MESH' and o.vertex_groups]; print('GLB',os.path.basename(f),n,'back',sum(g.tris(o) for o in q),os.path.getsize(f)//1024,'KB',[(i.name,tuple(i.size)) for i in bpy.data.images if i.size[0]],flush=True)
