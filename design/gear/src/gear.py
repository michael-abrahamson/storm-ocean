"""Deck gear board. gear.py -- <winch-A,...|all> <scale>: builds, checks triangles, saves work/<id>.blend, renders stand and night picture."""
import sys; sys.path.insert(0,'C:/Users/Michael/Documents/storm-ocean/design/gear/src')
from pieces import *
import json,mats as MT
G=R+'gear/'; GW=G+'work/'
a_=sys.argv[sys.argv.index('--')+1:]; SC=float(a_[1]); DST=G if SC>=1 else TMP+'g-'
BUD={'winch-A':10**9,'winch-B':30000,'net-drum-A':40000,'safety-A':8200,'loose-A':6800}
def imported(folder,tris,name):
    bpy.ops.object.select_all(action='DESELECT'); f=[x for x in os.listdir(MOD+folder) if x.endswith('.gltf')][0]; bpy.ops.import_scene.gltf(filepath=MOD+folder+'/'+f); ob=[o for o in bpy.context.selected_objects if o.type=='MESH']
    for o in ob: mw=o.matrix_world.copy(); o.parent=None; o.data.transform(mw); o.matrix_world=Matrix()
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ob]; bpy.context.view_layer.objects.active=ob[0]
    if len(ob)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=name
    for e in [e for e in bpy.data.objects if e.type=='EMPTY']: bpy.data.objects.remove(e)
    [setattr(n,'image',bpy.data.images.load(MOD.replace('assets/models/','gear/work/')+'lifebuoy_no_name.jpg',check_existing=True)) for m in o.data.materials for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and 'lifebuoy_diff' in n.image.name]
    n=count([o])
    if tris and n>tris: m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; bpy.ops.object.modifier_apply(modifier='d')
    return o
def bbox(o): v=np.array([q.co for q in o.data.vertices]); return v.min(0),v.max(0)
def worn(o,k):
    """salt, grime and rust stain over the maker's pictures, and the shared wet rule"""
    for m in o.data.materials:
        t=P.NT.__new__(P.NT); t.m=m; t.t=m.node_tree; b=[n for n in t.t.nodes if n.type=='BSDF_PRINCIPLED'][0]; O=t.n('TexCoord').outputs['Object']; W=P.wet(t); c=b.inputs['Base Color'].links[0].from_socket
        n=t.noise(O,5.,7,.62); nv=t.noise(t.scale(O,(9,9,1.1)),1.6,6,.6); ao=t.n('AmbientOcclusion',{'Distance':.08},samples=6).outputs[1]
        c=t.mix(t.mul(t.step(n,.45,.75),.40*k),c,(.42,.38,.31,1)); c=t.mix(t.mul(t.step(nv,.50,.72),.60*k),c,(.10,.060,.032,1)); c=t.mix(t.mul(t.step(ao,.85,.25),.70*k),c,(.035,.028,.02,1)); c=t.mix(t.mul(W,.30),c,(0,0,0,1)); t.set(b.inputs['Base Color'],c)
        q=b.inputs['Roughness']; r=q.links[0].from_socket if q.is_linked else q.default_value; t.set(q,t.lerp(W,t.add(t.mul(r,.8),.15),.17)); t.set(b.inputs['Coat Weight'],t.mul(W,.6)); b.inputs['Coat Roughness'].default_value=.08
def winch_a(K):
    o=imported('ship_windlass_winch',0,'windlass'); lo,hi=bbox(o); o.data.transform(Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])))
    # the file uses an old kind of shine picture that Blender does not wire up; the pictures are the maker's own
    t=P.NT('windlass maker'); uv=t.n('UVMap').outputs[0]; d=MOD+'ship_windlass_winch/textures/'; c=t.n('TexImage',{0:uv},image=bpy.data.images.load(d+'windlass_diffuse.png')).outputs[0]; sg=t.n('TexImage',{0:uv},image=bpy.data.images.load(d+'windlass_specularGlossiness.png')); sp=t.n('SeparateColor',{0:sg.outputs[0]}).outputs[0]; W=P.wet(t); me=t.step(sp,.08,.35); col=t.mix(t.mul(W,.3),t.mix(me,c,sg.outputs[0]),(0,0,0,1)); rr=t.M('SUBTRACT',1.,sg.outputs[1]); m=t.done(t.n('BsdfPrincipled',{'Base Color':col,'Metallic':me,'Roughness':t.lerp(W,rr,t.mul(rr,.4)),'Coat Weight':t.mul(W,.4)}).outputs[0]); o.data.materials.clear(); o.data.materials.append(m); return [o]
def safety(K):
    safety_wall(K); out=[]
    for f,n,x,z,a in(('lifebuoy',4000,-.47,.93,9),('life_jacket',3700,.47,.92,-4)): o=imported(f,n,f); lo,hi=bbox(o); o.data.transform(Matrix.Translation((x,.18,z))@Matrix.Rotation(math.radians(a),4,'Y')@Matrix.Translation(-Vector((lo+hi)/2))); worn(o,1.5 if f=='life_jacket' else .9); out.append(o)
    return out
def scalebar(M,at):
    K=Kt.Kit(); [K.box('scale','sb%d'%(i%2),(at[0]+.05+.1*i,at[1],.006),(.1,.035,.012),None,.001) for i in range(10)]; M['sb0']=P.plain('scale white',(.6,.6,.58),.6); M['sb1']=P.plain('scale black',(.02,.02,.02),.6); K.make(M)
def stand(k):
    """the boats' grey stand and lights, k times the size (power goes with the square)"""
    world((.0194,.0222,.0232),1.0); m=bpy.data.materials.new('stand'); m.use_nodes=True; t=m.node_tree; N=t.nodes; L=t.links; b=N['Principled BSDF']; b.inputs['Base Color'].default_value=(.0194,.0222,.0232,1); b.inputs['Roughness'].default_value=.75
    ln=N.new('ShaderNodeVectorMath'); ln.operation='LENGTH'; gm=N.new('ShaderNodeNewGeometry'); mr=N.new('ShaderNodeMapRange'); mr.interpolation_type='SMOOTHSTEP'; mr.inputs[1].default_value=15*k; mr.inputs[2].default_value=48*k; em=N.new('ShaderNodeEmission'); em.inputs[0].default_value=(.0194,.0222,.0232,1); mx=N.new('ShaderNodeMixShader')
    L.new(gm.outputs['Position'],ln.inputs[0]); L.new(ln.outputs['Value'],mr.inputs[0]); L.new(mr.outputs[0],mx.inputs[0]); L.new(b.outputs[0],mx.inputs[1]); L.new(em.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],N['Material Output'].inputs[0])
    bpy.ops.mesh.primitive_cylinder_add(vertices=128,radius=14*k,depth=.06,location=(0,0,-.03)); bpy.context.object.data.materials.append(m); bpy.ops.mesh.primitive_plane_add(size=900*k,location=(0,0,-.07)); bpy.context.object.data.materials.append(m)
    for n,p,q,s,w in(('key',(26,-30,26),(0,0,2),22,24000),('fill',(-32,-22,14),(0,0,2),22,11500),('back',(-10,34,24),(0,0,3),20,14000)): area(n,tuple(v*k for v in p),tuple(v*k for v in q),s*k,w*k*k)
def night(M):
    """a wet piece of steel deck with a bulwark behind, two amber deck lamps, weak moon, fine rain"""
    K=Kt.Kit(); K.grid('deck','deck',lambda u,v:V(-9+18*u,-9+13*v,.006*math.sin(7*u)*math.sin(5*v)-.004),30,24); K.box('bulwark','white',(0,3.4,.55),(18,.03,1.1)); K.box('bulwark','grey',(0,3.36,1.12),(18,.18,.05))
    for x in np.arange(-8.4,8.5,1.2): prism(K,'bulwark','white',[(0,0),(-.45,0),(-.12,1.08),(0,1.08)],(x,3.38,0),(0,1,0),(0,0,1),.02)
    K.make(M); w=bpy.data.worlds.new('n'); bpy.context.scene.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.0030,.0031,.0032,1)
    Kt.light('lamp a',(-3.0,-2.6,4.6),520,(.55,.45,-1),.10,140); Kt.light('lamp b',(3.4,2.6,4.2),300,(-.6,-.5,-1),.10,140)
    l=bpy.data.lights.new('moon','SUN'); l.energy=.012; l.angle=.012; l.color=kelvin(4100); o=bpy.data.objects.new('moon',l); bpy.context.scene.collection.objects.link(o); o.rotation_euler=Vector((-.4,.8,.5)).to_track_quat('Z','Y').to_euler()
    g=np.random.default_rng(3); v=[];f=[]
    for i in range(1500): p=V(g.uniform(-4.5,4.5),g.uniform(-3.0,3.2),g.uniform(0,3.6)); d=V(.030,.004,-.075)*g.uniform(.6,1.3); s=V(.0011,-.0005,.0004)*g.uniform(.6,1.4); n=len(v); v+=[p,p+s,p+d+s,p+d]; f.append((n,n+1,n+2,n+3))
    me=bpy.data.meshes.new('rain'); me.from_pydata([tuple(q) for q in v],[],f); t=P.NT('rain'); me.materials.append(t.done(t.n('MixShader',{0:.55,1:t.n('BsdfTransparent').outputs[0],2:t.n('BsdfTranslucent',{0:(.9,.9,.9)}).outputs[0]}).outputs[0])); bpy.context.scene.collection.objects.link(bpy.data.objects.new('rain',me))
SET={'winch-A':(winch_a,.13,None,None),'winch-B':(winch_b,.17,(6.7,(0,-.12,.62)),(6.4,(0,-.1,.76))),'net-drum-A':(net_drum,.17,(6.9,(.10,0,1.02)),(8.0,(.1,0,1.08))),'safety-A':(safety,.13,(4.8,(0,.1,.72)),(5.0,(0,.1,.80))),'loose-A':(loose,.13,(4.6,(0,-.15,.22)),(4.5,(0,-.15,.30)))}
D=Vector((.52,-.80,.42)).normalized(); DN=Vector((.46,-.84,.27)).normalized()
def count(ob):
    n=0
    for o in ob: o.data.calc_loop_triangles(); n+=len(o.data.loop_triangles)
    return n
def go(id):
    fn,k,cs,cn=SET[id]; reset(); M=MT.common((.02,.08,.2),None,(.060,.034,.028),(.02,.08,.2),(.10,.13,.16)); M.update(paints()); K=Kt.Kit(); extra=fn(K) or []; ob=K.make(M)+extra; n=count(ob); parts={}
    for o in ob: q=o.name.split('.')[0]; parts[q]=parts.get(q,0)+count([o])
    lo,hi=fit(ob); size=[round(v,2) for v in(hi-lo)]; print('GEAR',id,n,'of',BUD[id],'size',size,parts,flush=True); assert n<=BUD[id],'over budget'
    if cs is None: h=max(size[0],size[1]); cs=(2.05*h+.6,(0,0,size[2]*.45)); cn=(2.15*h+.6,(0,0,size[2]*.47))
    im={}
    for o in ob:
        for m in o.data.materials:
            for q in m.node_tree.nodes:
                if q.type=='TEX_IMAGE' and q.image: im[q.image.name]=q.image.size[0]*q.image.size[1]
    json.dump(dict(id=id,triangles=n,size=size,textureMB=round(sum(im.values())*4/3/1e6,1),parts=parts),open(GW+id+'.json','w'),indent=1)
    cycles(); s=bpy.context.scene; s.camera=None
    if SC>=1: bpy.ops.wm.save_as_mainfile(filepath=GW+id+'.blend',compress=True)
    keep={o.name for o in s.objects}; stand(k); T=Vector(cs[1]); scalebar(M,(-.5,lo.y-.18))
    def wetv(v):
        for g in bpy.data.node_groups:
            if g.name=='wetness': g.nodes['v'].outputs[0].default_value=v
    wetv(0); shot(DST+id+'.jpg',1000,750,T+D*cs[0],T,50,160,.6,SC)
    for o in [o for o in s.objects if o.name not in keep and o.type!='CAMERA']: bpy.data.objects.remove(o)
    night(M); wetv(1); T=Vector(cn[1]); shot(DST+id+'-night.jpg',1290,540,T+DN*cn[0],T,50,220,3.4,SC); unlock()
if __name__=='__main__':
    for id in(SET if a_[0]=='all' else a_[0].split(',')): go(id)
