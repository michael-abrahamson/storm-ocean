"""bakes the small far picture, counts triangles, saves glb files and one picture of the three sizes and of extreme wing poses"""
import bpy,sys,os,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np, stand as st, birdgeo as g; from mathutils import Vector,Matrix,Euler
def farimage(which):
    p=g.WORK+which+'_far.png'
    if os.path.exists(p) and 'fresh' not in sys.argv: i=bpy.data.images.load(p); i.name=which+'_far'; return i
    raise SystemExit('bake first')
def farmat(which):
    m=bpy.data.materials.new(which+'_farmat'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=farimage(which); m.node_tree.links.new(t.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.6; return [m,m]
def bake(which):
    bpy.ops.wm.read_factory_settings(use_empty=True); m=g.mats(which); im=bpy.data.images[which+'_color']; e=bpy.data.materials.new('e'); e.use_nodes=True; N=e.node_tree.nodes; L=e.node_tree.links; t=N.new('ShaderNodeTexImage'); t.image=im; k=N.new('ShaderNodeEmission'); L.new(t.outputs[0],k.inputs[0]); L.new(k.outputs[0],N['Material Output'].inputs[0])
    arm,o,B=g.make(which,0,[e,e]); s=bpy.context.scene; st.world((0,0,0)); st.engine(1024,1024,8); s.cycles.use_denoising=False; s.view_settings.view_transform='Standard'; s.view_settings.exposure=0; s.render.film_transparent=True; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    st.cam((0,0,1),(0,0,0)); c=s.camera; c.data.type='ORTHO'; W=.74/.96; c.data.ortho_scale=W; out=np.zeros((512,512,4),np.float32); H=.70/.46*.5
    for top in (1,0):
        z=1 if top else -1; x0=-.36-.02*.70/.46; cx=x0+W/2; cy=-.02*W+W/2; c.matrix_world=Matrix.Translation((cx,cy,z))@Matrix((Vector((0,-z,0)),Vector((1,0,0)),Vector((0,0,z)))).transposed().to_4x4(); q=g.WORK+'_bake.png'; s.render.filepath=q; bpy.ops.render.render(write_still=True)
        i=bpy.data.images.load(q,check_existing=False); a=np.empty(1024*1024*4,np.float32); i.pixels.foreach_get(a); a=a.reshape(1024,1024,4); bpy.data.images.remove(i)
        if top: a=a[:,::-1]
        r=((np.arange(256)+.5)/256*H/W*1024).astype(int); r=np.clip(r,0,1023); a[...,:3]*=1; b=(a[r]+a[np.clip(r+1,0,1023)])/2; b=(b[:,::2]+b[:,1::2])/2; y=0 if top else 256; out[y:y+256]=b
    os.remove(g.WORK+'_bake.png'); rgb=out[...,:3]/np.maximum(out[...,3:],1e-3); ok=out[...,3]>.5
    for _ in range(60):   # spread the colours outwards so edges stay clean
        if ok.all(): break
        for ax,d in ((0,1),(0,-1),(1,1),(1,-1)):
            n=np.roll(ok,d,ax)&~ok; rgb[n]=np.roll(rgb,d,ax)[n]; ok=ok|n
    im=bpy.data.images.new(which+'_far',512,512); im.pixels.foreach_set(np.concatenate([np.clip(rgb,0,1),np.ones((512,512,1))],-1).astype(np.float32).ravel()); im.filepath_raw=g.WORK+which+'_far.png'; im.file_format='PNG'; im.save()
if __name__=='__main__':
    for w in ('gull','fulmar'): bake(w)
    info={}
    for w,sit in (('gull',0),('fulmar',0),('fulmar',1)):
        for lod in (0,1,2):
            bpy.ops.wm.read_factory_settings(use_empty=True); m=farmat(w) if lod==2 and not sit else g.mats(w); arm,o,B=(g.makesit if sit else g.make)(w,lod,m); n='%s%s-lod%d'%(w,'-sit' if sit else '',lod); info[n]=g.tris(o); f=g.WORK+n+'.glb'; bpy.ops.export_scene.gltf(filepath=f,export_format='GLB',export_yup=True); print('GLB',n,info[n],os.path.getsize(f)//1024,'KB',[b.name for b in arm.data.bones] if lod==0 else '',flush=True)
    json.dump(info,open(g.WORK+'lods.json','w'),indent=1)
    # three sizes side by side, and four hard poses
    bpy.ops.wm.read_factory_settings(use_empty=True); st.grey(); 
    for r,w in enumerate(('gull','fulmar')):
        for lod in (0,1,2):
            a,o,B=g.make(w,lod,farmat(w) if lod==2 else g.mats(w)); st.pose(a,w,**st.GLIDE[w]); a.rotation_euler=Euler((.5,.1,-.5)); a.location=((lod-1)*1.35,0,.42-.84*r)
    st.engine(1290,540,24,.0); st.cam((0,-5.4,0),(0,0,0),50); s=bpy.context.scene; s.render.filepath=g.WORK+'lods.jpg'; bpy.ops.render.render(write_still=True)
    bpy.ops.wm.read_factory_settings(use_empty=True); st.grey()
    for i,(w,p) in enumerate((('gull',dict(up=48,fore=12,hand=6,tip=6,flex=.1)),('gull',dict(up=-24,fore=-14,hand=-16,tip=-8)),('gull',dict(up=22,fore=-20,hand=-14,tip=0,flex=.85)),('fulmar',dict(up=26,fore=4,hand=4,tip=6)),('fulmar',dict(up=-18,fore=-8,hand=-10,tip=-6)),('fulmar',dict(up=8,fore=-8,hand=-8,flex=.6)))):
        a,o,B=g.make(w,0,g.mats(w)); st.pose(a,w,**p); a.rotation_euler=Euler((0,0,-.9)); a.location=((i%3-1)*1.35,0,.42-.84*(i//3))
    st.engine(1290,540,24,.0); st.cam((0,-5.4,.0),(0,0,0),50); bpy.context.scene.render.filepath=g.WORK+'poses.jpg'; bpy.ops.render.render(write_still=True)
