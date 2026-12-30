"""Ready-made boats A to E: turn, scale to 24 m, move so that the waterline centre is the origin. Nothing else is changed."""
import sys;sys.path.insert(0,__file__.rsplit('\\',1)[0].rsplit('/',1)[0])
from stand import *
import bmesh
# id: folder, bow (hull end) y, stern y, waterline z, bow direction in y
D={'A':('smal_fishing_trawler_ii',-13.6,-2.62,1.86,-1),'B':('smal_fishing_trawler',-7.37,6.9,1.58,-1),
   'C':('agios_spyridon_trawler',-10.9,10.52,-1.0,-1),'D':('malpas_trawler',-5.65,5.92,.32,-1),'E':('portuguese_fishing_trawler',-3.55,5.35,-.27,1)}
def load(id):
    f,y0,y1,wz,d=D[id]; bpy.ops.import_scene.gltf(filepath=MOD+f+'/scene.gltf'); s=24/(y1-y0)
    M=Matrix.Rotation(math.pi/2 if d<0 else -math.pi/2,4,'Z')@Matrix.Translation((0,-(y0+y1)/2,-wz)); M=Matrix.Scale(s,4)@M
    ob=[]
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        w=o.matrix_world.copy(); o.parent=None; o.data.transform(M@w); o.matrix_world=Matrix(); ob.append(o)
        if o.data.shape_keys is None and (M@w).determinant()<0: o.data.flip_normals()
    for o in [o for o in bpy.data.objects if o.type!='MESH']: bpy.data.objects.remove(o)
    if id=='E':  # cut the slipway away, or the boat cannot sit in water
        for o in ob:
            b=bmesh.new(); b.from_mesh(o.data)
            kill=[v for v in b.verts if abs(v.co.x)>12.3 or abs(v.co.y)>5.6 or v.co.z<-2.05+.0*v.co.x]
            bmesh.ops.delete(b,geom=kill,context='VERTS'); b.to_mesh(o.data); b.free()
        ob=[o for o in ob if len(o.data.polygons)]
    # pictures marked 'unlit' would glow at night: use them as plain paint colour
    for m in bpy.data.materials:
        t=m.node_tree; im=[n for n in t.nodes if n.type=='TEX_IMAGE'] if t else []
        if t and im and not any(n.type=='BSDF_PRINCIPLED' for n in t.nodes):
            b=t.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value=.7; t.links.new(im[0].outputs[0],b.inputs[0]); ot=[n for n in t.nodes if n.type=='OUTPUT_MATERIAL'][0]; t.links.new(b.outputs[0],ot.inputs[0]); print('unlit',m.name)
    # centre on the hull sideways
    lo,hi=fit([o for o in ob if o.data.materials]); 
    zs=[v.co for o in ob for v in o.data.vertices if -1.2<v.co.z<.3 and abs(v.co.x)<4]; ys=[c.y for c in zs]; cy=(min(ys)+max(ys))/2 if id in 'AB' else {'C':-.24,'D':.59,'E':0}[id]
    for o in ob: o.data.transform(Matrix.Translation((0,-cy,0)))
    print(id,'scale',round(s,3),'cy',round(cy,3),[round(v,2) for v in (*lo,*hi)],'beam at waterline',round(max(ys)-min(ys),2)); return ob
if __name__=='__main__':
    for id in D:
        reset(); load(id); bpy.ops.file.make_paths_relative if 0 else None; bpy.ops.wm.save_as_mainfile(filepath=WORK+id+'.blend',compress=True)
