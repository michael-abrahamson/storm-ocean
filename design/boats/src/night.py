"""Night storm-sea patch shared by all boats. The sea shape comes from the sitting 2 look files."""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np
sys.path.append(R+'looks/src/final')
import lib as LK
def sea(hole=None):
    S=LK.Sea(hs=3.6,hs2=1.6,t=11,trains=[dict(L=150,a=2.6,ph=1.9,to=60,wob=.4,spill=.3)],seed=11,origin=(0,0))
    # grid: fine near the boat and towards the camera, wide far away
    n=900; u=np.linspace(-1,1,n); g=np.sign(u)*(np.abs(u)*46+np.abs(u)**6*650); x,y=np.meshgrid(g+3,g-6)
    r=np.hypot(x,y); X,Y,Z,f1,f2,cr=S.eval(x,y,r)
    # let the water lie on the hull: blend to the boat's own floating level close in
    e=np.hypot(X/15.5,Y/6.8); w=LK.smooth(2.6,.9,e); near=Z[(e<1.05)]; hx=X[e<1.05]; hy=Y[e<1.05]
    A=np.c_[hx,hy,np.ones_like(hx)]; c,_,_,_=np.linalg.lstsq(A,near,rcond=None); plane=c[0]*X+c[1]*Y+c[2]; res=Z-plane
    Z=res*(1-.72*w)-0*w; # boat stays level at z=0, sea is given in the boat's frame
    Z=np.where(True,Z,Z); sl=(1-LK.smooth(60,14,np.hypot(X,Y))); Z=Z+(plane-c[2])*sl*.8
    foam=np.clip(.55*f1+.8*f2+.55*cr,0,1); hullfoam=LK.smooth(1.22,.98,np.hypot(X/12.6,Y/4.4)); wake=LK.smooth(-6,-13,X)*LK.smooth(4.5,2.2,np.abs(Y))*LK.smooth(-45,-13,X)
    foam=np.clip(foam+.42*hullfoam+.5*wake,0,1)
    co=np.stack([X,Y,Z],-1).reshape(-1,3).astype(np.float32); i=np.arange(n*n).reshape(n,n); q=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
    me=bpy.data.meshes.new('sea'); me.vertices.add(len(co)); me.vertices.foreach_set('co',co.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index',q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype=np.int32)); me.update(calc_edges=True)
    a=me.attributes.new('foam','FLOAT','POINT'); a.data.foreach_set('value',foam.ravel().astype(np.float32)); me.shade_smooth()
    o=bpy.data.objects.new('sea',me); bpy.context.scene.collection.objects.link(o)
    m=bpy.data.materials.new('water'); m.use_nodes=True; t=m.node_tree; N=t.nodes; L=t.links; b=N['Principled BSDF']; b.inputs['Base Color'].default_value=(.004,.0045,.0045,1); b.inputs['Roughness'].default_value=.09; b.inputs['IOR'].default_value=1.33
    tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,.52); mp.inputs['Scale'].default_value=(1,.45,1); L.new(tc.outputs['Object'],mp.inputs[0])
    def nz(sc,det): k=N.new('ShaderNodeTexNoise'); k.inputs['Scale'].default_value=sc; k.inputs['Detail'].default_value=det; L.new(mp.outputs[0],k.inputs['Vector']); return k.outputs[0]
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.55; bp.inputs['Distance'].default_value=.22; L.new(nz(1.4,7),bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
    at=N.new('ShaderNodeAttribute'); at.attribute_name='foam'; vo=N.new('ShaderNodeTexVoronoi'); vo.feature='DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value=.9
    wn=N.new('ShaderNodeVectorMath'); wn.operation='ADD'; nn=N.new('ShaderNodeTexNoise'); nn.inputs['Scale'].default_value=.8; nn.inputs['Detail'].default_value=5; L.new(tc.outputs['Object'],nn.inputs['Vector']); sm=N.new('ShaderNodeVectorMath'); sm.operation='SCALE'; sm.inputs['Scale'].default_value=2.2; L.new(nn.outputs[1],sm.inputs[0]); L.new(mp.outputs[0],wn.inputs[0]); L.new(sm.outputs[0],wn.inputs[1]); L.new(wn.outputs[0],vo.inputs['Vector'])
    def M(op,a,b=0.,c=0.):
        k=N.new('ShaderNodeMath'); k.operation=op
        for i,v in enumerate((a,b,c)):
            if hasattr(v,'node'): L.new(v,k.inputs[i])
            else: k.inputs[i].default_value=v
        return k.outputs[0]
    lace=M('SUBTRACT',1.,M('MULTIPLY',vo.outputs[0],3.2)); pat=M('ADD',M('MULTIPLY',lace,.5),M('MULTIPLY',nz(3.1,8),.6)); f=M('ADD',M('MULTIPLY',at.outputs[2],1.25),M('SUBTRACT',pat,1.12)); mr=N.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=0; mr.inputs[2].default_value=.45; L.new(f,mr.inputs[0])
    d=N.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(.55,.56,.55,1); L.new(bp.outputs[0],d.inputs['Normal']); mx=N.new('ShaderNodeMixShader'); L.new(mr.outputs[0],mx.inputs[0]); L.new(b.outputs[0],mx.inputs[1]); L.new(d.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],N['Material Output'].inputs[0]); me.materials.append(m); return o
def lamp(p,aim,w,k=2700,size=.09,ang=150,vis=True):
    l=bpy.data.lights.new('deck','SPOT'); l.energy=w; l.color=kelvin(k); l.spot_size=math.radians(ang); l.spot_blend=.7; l.shadow_soft_size=size; o=bpy.data.objects.new('decklamp',l); o.location=p
    o.rotation_euler=(-Vector(aim)).to_track_quat('Z','Y').to_euler(); bpy.context.scene.collection.objects.link(o)
    if vis:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,radius=size*.9,location=Vector(p)-Vector(aim).normalized()*-.0); s=bpy.context.object; s.name='bulb'
        m=bpy.data.materials.new('bulb'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(*kelvin(k),1); b.inputs['Emission Strength'].default_value=60; s.data.materials.append(m); s.visible_shadow=False; s.visible_diffuse=False
    return o
def nightlight(power=135):
    if power: glow(power)
    s=bpy.context.scene; w=bpy.data.worlds.new('night'); s.world=w; w.use_nodes=True; t=w.node_tree; N=t.nodes; L=t.links
    tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,1,2.6); L.new(tc.outputs['Generated'],mp.inputs[0]); nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=2.1; nz.inputs['Detail'].default_value=8; nz.inputs['Roughness'].default_value=.55; L.new(mp.outputs[0],nz.inputs['Vector'])
    cr=N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position=.38; cr.color_ramp.elements[0].color=(.0018,.0018,.0018,1); cr.color_ramp.elements[1].position=.72; cr.color_ramp.elements[1].color=(.0070,.0069,.0067,1); L.new(nz.outputs[0],cr.inputs[0]); L.new(cr.outputs[0],N['Background'].inputs[0])
    l=bpy.data.lights.new('moon','SUN'); l.energy=.007; l.angle=.012; l.color=kelvin(4100); o=bpy.data.objects.new('moon',l); s.collection.objects.link(o)
    d=Vector((-.30,.95,0)).normalized()*math.cos(math.radians(20))+Vector((0,0,math.sin(math.radians(20)))); o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
def glow(power=135):
    """the soft amber light that lit rain and spray throw back on the near side of any boat (a cheat, the same for all)"""
    o=area('spray glow',(4,-17,9),(0,0,1.5),12,power,kelvin(2700)); o.visible_glossy=False; o.data.cycles.use_multiple_importance_sampling=False
def wetten():
    """shared wet rule for ready-made materials: smoother, a little darker"""
    for m in bpy.data.materials:
        if not m.node_tree or m.name in('water','bulb'): continue
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                i=n.inputs['Roughness']
                if not i.is_linked: i.default_value=max(.12,i.default_value*.4)
                n.inputs['Coat Weight'].default_value=.6; n.inputs['Coat Roughness'].default_value=.12
NCAM=((19,-33,5.4),(.4,0,4.6),34)
