"""Our own second-order Fresnel lens, 700 mm focal length, four panels = four beams. Every ring is computed so light from the lamp leaves level."""
from tower import *
FO=.70; NG=1.52
def rings():
    """list of closed cross sections [(axial, radial)...] seen from the lamp at 0,0; axial = beam direction"""
    R=[]; e=np.concatenate([[0,.13],.13+np.cumsum(np.linspace(.052,.036,9))]); th=.016
    for k in range(len(e)-1):
        r0,r1=e[k],e[k+1]-.0015; n=7 if k==0 else 3; r=np.linspace(r0,r1,n); t=np.arctan2(r,FO); t1=np.arcsin(np.sin(t)/NG); s=NG*np.sin(t1)/(NG*np.cos(t1)-1); z=np.zeros(n)      # slope of outer face
        for i in range(n-2,-1,-1): z[i]=z[i+1]+(s[i]+s[i+1])/2*(r[i+1]-r[i])
        R.append(('d',[(FO,r0)]+[(FO+th+z[i],r[i]) for i in range(n)]+[(FO,r1)]))
    t=math.atan2(e[-1],FO)+.045
    while t<math.radians(76):    # total reflection prisms above and below
        w=.052; dist=min(FO/math.cos(t),.98+.10*(t-.7)); p=np.array([math.cos(t),math.sin(t)])*dist; ent=np.array([math.sin(t),-math.cos(t)]); mir=np.array([math.cos(t/2),math.sin(t/2)])
        a=p-ent*w/2; b=p+ent*w/2       # entry face a(top)..b(bottom); mirror face runs from a along half the angle; exit face is upright through b
        k=(b[0]-a[0])/mir[0]; c=a+mir*k if k>0 else a+mir*.05
        if k<=0.004: c=np.array([b[0],a[1]+mir[1]*.05])
        R.append(('c',[tuple(a),tuple(b),tuple(c)])); t+=(w+.006)/dist
    return R
def panel(K,R,n,sub=1.):
    """rings turned round the beam axis (+x) and cut at the panel edges |y|<=x"""
    for kind,P in R:
        P=np.array(P); ym=(P[:,0].min()-.022); r=P[:,1].max(); spans=[(0,2*math.pi)] if r<=ym else [(math.acos(ym/r),math.pi-math.acos(ym/r)),(math.pi+math.acos(ym/r),2*math.pi-math.acos(ym/r))]
        for a0,a1 in spans:
            full=a1-a0>6.28; m=max(4,int(n*(a1-a0)/(2*math.pi))); a=a0+(a1-a0)*np.arange(m if full else m+1)/m; k=len(P); V=np.stack([np.broadcast_to(P[:,0],(len(a),k)),np.outer(np.cos(a),P[:,1]),np.outer(np.sin(a),P[:,1])],-1).reshape(-1,3); L=len(a)
            F=[(i*k+j,((i+1)%L)*k+j,((i+1)%L)*k+(j+1)%k,i*k+(j+1)%k) for i in range(m) for j in range(k)]
            if not full: F+=[tuple(range(k)),tuple((L-1)*k+j for j in range(k))[::-1]]
            K.add('prism',V,F)
SC=.92/.70       # first-order size (920 mm), as the real Galley Head optic
def barrel():
    """far version: a plain glass barrel for each lens"""
    K=Kit(); [K.lathe('lensfar',[(.30,z-1.2),(.86,z-.95),(.95,z-.5),(.95,z+.5),(.86,z+.95),(.30,z+1.2)],12) for z in(LAMPZ-TIER,LAMPZ+TIER)]; o=K.build(dict(lensfar=plain('lensfar',(.42,.44,.40),.12,.0)),'l_'); return group(o.values(),'optic'),o
def biform(q=0,turn=0.,lit=1.):
    if q==3: return barrel()

    """two lenses, one above the other, as at Galley Head since 1907"""
    e,o=lens(q,0.,lit); T=[]; al=dict(o)
    for s_,nm in((-1,'lo'),(1,'hi')):
        r=bpy.data.objects.new('biform_'+nm,None); bpy.context.scene.collection.objects.link(r); r.scale=(SC,)*3; r.location=(0,0,LAMPZ+s_*TIER); r.rotation_euler=(0,0,turn); T.append(r)
        for k,x in o.items():
            if s_<0: x.parent=r
            elif k!='iron': y=bpy.data.objects.new(x.name+'_hi',x.data); bpy.context.scene.collection.objects.link(y); y.parent=r; al[k+'_hi']=y
    bpy.data.objects.remove(e); return group(T,'optic'),al
def lens(q=0,turn=0.,lit=1.):
    n=[120,17,16][q]; G=Kit(); B=Kit(); R=rings(); R=R if q<2 else R[::3]; W=FO-.02
    panel(G,R,n); V,F,_=G.d['prism']; V=np.concatenate(V); zt=V[:,2].max(); A=[]
    for k in range(4): c,s=math.cos(k*math.pi/2),math.sin(k*math.pi/2); A.append(V@np.array([[c,s,0],[-s,c,0],[0,0,1]]))
    G.d['prism']=([np.concatenate(A)],[tuple(i+k*len(V) for i in f) for k in range(4) for f in F],[0]); rd=max(p[1] for kd,P in R if kd=='d' for p in P)+.02
    for k in range(4):    # gunmetal frame: corner posts follow the lens, bars above and below the middle belt
        a=math.pi/4+k*math.pi/2; d=np.array([math.cos(a),math.sin(a)]); r2=math.sqrt(2); path=[(W*r2*d[0],W*r2*d[1],z) for z in(-rd,rd)]
        prof=[(min(p[0] for p in P)-.02,(min(p[1] for p in P)+max(p[1] for p in P))/2) for kd,P in R if kd=='c']; prof=[(max(x,.12),z) for x,z in prof]
        up=[(x*r2*d[0]*.985,x*r2*d[1]*.985,math.sqrt(max(z*z-min(x,z*.7)**2*.0,0))) for x,z in prof]
        for sg in(1,-1): B.tube('brass',[(W*r2*d[0],W*r2*d[1],0),(W*r2*d[0],W*r2*d[1],sg*rd)]+[(x,y,sg*z) for x,y,z in up],.017,6 if q==0 else 4)
        b=a+math.pi/2; e=np.array([math.cos(b),math.sin(b)])
        for sg in(1,-1): B.tube('brass',[(W*r2*d[0],W*r2*d[1],sg*rd),(W*r2*e[0],W*r2*e[1],sg*rd)],.014,4)
    top=prof[-1][1]; rt=prof[-1][0]*1.45
    B.lathe('brass',[(rt-.05,top),(rt+.03,top),(rt+.03,top+.03),(rt-.05,top+.03),(rt-.05,top)],[64,24,10][q]); B.lathe('brass',[(rt,top+.03),(rt*.7,top+.1),(.06,top+.14),(.03,top+.22),(.045,top+.26),(0,top+.30)],[48,20,8][q])
    B.lathe('brass',[(rt-.08,-top),(.86,-top-.02),(.90,-top-.05),(.90,-top-.11),(.80,-top-.13),(.5,-top-.13)],[96,32,12][q]); b0=-top-.13
    B.lathe('iron',[(.72,b0),(.72,b0-.10),(.60,b0-.12),(.42,b0-.20),(.34,b0-.32),(.34,b0-.75),(.46,b0-.82),(.50,b0-1.)],[64,24,10][q])
    if q==0:
        for i in range(24): a=2*math.pi*i/24; B.lathe('brass',[(0,.012),(.016,.008),(.02,0)],8,c=(.845*math.cos(a),.845*math.sin(a),-top-.035))
        for i in range(180): a=2*math.pi*i/180; B.box('brass',(.735*math.cos(a),.735*math.sin(a),b0-.05),(.03,.012,.05),a)     # turning gear teeth
        B.box('iron',(.95,0,b0-.3),(.28,.3,.45)); B.tube('brass',[(.80,0,b0-.05),(.95,0,b0-.05)],.05,16); B.tube('iron',[(.95,0,b0-.55),(.95,0,b0-1.)],.05,12)
        for z in(-.42,-.36): B.lathe('brass',[(.10,z),(.11,z+.015),(.10,z+.03)],24)
    B.lathe('brass',[(.05,-top-.1),(.05,-.32),(.085,-.30),(.085,-.2),(.045,-.17),(.045,-.12)],[24,12,6][q]); B.lathe('bulbglass',[(.045,-.12),(.075,-.05),(.09,.02),(.075,.09),(.04,.13),(0,.14)],[28,12,6][q]); B.lathe('fil',[(0,-.075),(.042,-.07),(.042,.07),(0,.075)],20)
    m,n_=material('prism'); g=n_.node('ShaderNodeBsdfGlass'); g.inputs['Color'].default_value=(.965,.985,.972,1); g.inputs['IOR'].default_value=NG; g.inputs['Roughness'].default_value=.0; t=n_.node('ShaderNodeBsdfTransparent'); x=n_.node('ShaderNodeMixShader'); lp=n_.node('ShaderNodeLightPath'); n_.set(x.inputs[0],n_('MAXIMUM',lp.outputs['Is Shadow Ray'],lp.outputs['Is Diffuse Ray'])); n_.t.links.new(g.outputs[0],x.inputs[1]); n_.t.links.new(t.outputs[0],x.inputs[2]); o=n_.node('ShaderNodeOutputMaterial'); n_.t.links.new(x.outputs[0],o.inputs[0])
    m2,n_=material('brass'); P=n_.node('ShaderNodeTexCoord').outputs['Object']; f=n_.noise(P,7.,6,.65); tar=n_.ss(.48,.68,f); finish(n_,Base_Color=n_.mix(tar,(.78,.52,.20),(.16,.10,.045)),Metallic=1.,Roughness=n_('ADD',.20,n_('MULTIPLY',tar,.3)))
    m3,n_=material('fil'); finish(n_,Base_Color=(1,1,1),Emission_Color=(1,.90,.74),Emission_Strength=9000.*lit); m4,n_=material('bulbglass'); g=n_.node('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.02; t=n_.node('ShaderNodeBsdfTransparent'); x=n_.node('ShaderNodeMixShader'); fr=n_.node('ShaderNodeLayerWeight'); fr.inputs[0].default_value=.15; n_.set(x.inputs[0],n_('MULTIPLY',fr.outputs[0],.5)); n_.t.links.new(t.outputs[0],x.inputs[1]); n_.t.links.new(g.outputs[0],x.inputs[2]); o=n_.node('ShaderNodeOutputMaterial'); n_.t.links.new(x.outputs[0],o.inputs[0])
    M=dict(prism=m,brass=m2,fil=m3,bulbglass=m4,iron=plain('lensiron',(.07,.10,.08),.4,.2)); a=G.build(M,'l_',20); b=B.build(M,'l_'); a.update(b); return group(a.values(),'lens',(0,0,0),turn),a
