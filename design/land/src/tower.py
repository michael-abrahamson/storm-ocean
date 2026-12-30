"""Lighthouse A: copied from Galley Head, County Cork, 21 m high (photos research/photos/lighthouse-tower/01..03-galley-head*.jpg, size from irishlights.ie).
Origin = middle of the tower at ground level. q = detail 0 (full), 1, 2."""
from cliffscene import *
LAMPZ=16.9; TIER=1.38; DECK=11.9; TOPW=11.3; RB=3.4; RT=3.18; RL=2.4     # lamps at LAMPZ-TIER and LAMPZ+TIER
def rad(z): t=np.clip(z/TOPW,0,1); return RB+(RT-RB)*(1-(1-t)**1.25)
class Kit:
    """collects faces per material and part"""
    def __init__(s): s.d={}
    def add(s,mat,V,F):
        v,f,n=s.d.setdefault(mat,([],[],[0])); V=np.asarray(V,np.float32).reshape(-1,3); v.append(V); f+= [tuple(i+n[0] for i in q) for q in F]; n[0]+=len(V)
    def box(s,mat,c,sz,rot=0.,M=None):
        x,y,z=np.array(sz)/2; V=np.array([[a*x,b*y,g*z] for a in(-1,1) for b in(-1,1) for g in(-1,1)]); ca,sa=math.cos(rot),math.sin(rot); V=V@np.array([[ca,sa,0],[-sa,ca,0],[0,0,1]])+np.array(c); s.add(mat,V,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)])
    def lathe(s,mat,prof,n,a0=0.,a1=2*math.pi,close=None,c=(0,0,0)):
        full=abs(a1-a0-2*math.pi)<1e-6; m=n if full else n+1; a=a0+(a1-a0)*np.arange(m)/n; P=np.array(prof,float); V=np.stack([np.outer(np.cos(a),P[:,0]),np.outer(np.sin(a),P[:,0]),np.broadcast_to(P[:,1],(m,len(P)))],-1).reshape(-1,3)+np.array(c); k=len(P); F=[(i*k+j,((i+1)%m)*k+j,((i+1)%m)*k+j+1,i*k+j+1) for i in range(n) for j in range(k-1)]; s.add(mat,V,F)
    def tube(s,mat,path,r,n=6,closed=False):
        p=np.array(path,float); k=len(p); t=np.roll(p,-1,0)-np.roll(p,1,0) if closed else np.gradient(p,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); up=np.where(np.abs(t[:,2:3])>.95,np.array([[1.,0,0]]),np.array([[0,0,1.]])); u=np.cross(t,up); u/=np.linalg.norm(u,axis=1,keepdims=True); w=np.cross(t,u); a=2*math.pi*(np.arange(n)+.5)/n; V=(p[:,None]+r*(np.cos(a)[None,:,None]*u[:,None]+np.sin(a)[None,:,None]*w[:,None])).reshape(-1,3); F=[(i*n+j,i*n+(j+1)%n,((i+1)%k)*n+(j+1)%n,((i+1)%k)*n+j) for i in range(k if closed else k-1) for j in range(n)]
        if not closed: F+=[tuple(range(n))[::-1],tuple((k-1)*n+j for j in range(n))]
        s.add(mat,V,F)
    def ring(s,mat,R,z,r,seg,n=6): a=2*math.pi*np.arange(seg)/seg; s.tube(mat,np.stack([R*np.cos(a),R*np.sin(a),np.full(seg,z)],1),r,n,True)
    def build(s,mats,pre='t_',sharp=32):
        out={}
        for k,(v,f,_) in s.d.items():
            m=bpy.data.meshes.new(pre+k); m.from_pydata(np.concatenate(v).tolist(),[],f); m.validate(); 
            import bmesh; b=bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(m); b.free(); m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool)); m.set_sharp_from_angle(angle=math.radians(sharp)); o=bpy.data.objects.new(pre+k,m); bpy.context.scene.collection.objects.link(o); m.materials.append(mats[k]); out[k]=o
        return out
WIN=[(math.radians(-112),4.6),(math.radians(-20),7.4),(math.radians(-112),1.9),(math.radians(150),8.2)]; WW,WH=.78,1.18; DOOR=(math.radians(-168),1.35)     # angle, middle height
def wall(q):
    """tower wall with real window and door holes, sunk .45 m; UV = unrolled (angle, height)"""
    n=[176,72,28][q]; dz=[.24,.9,2.8][q]; a=np.linspace(-math.pi,math.pi,n+1); z=np.arange(0,TOPW+.01,dz); eps=.012
    op=[(w,h,WW,WH) for w,h in WIN]+[(DOOR[0],DOOR[1],1.15,2.5)]
    if q<2:
        for w,h,ww,hh in op:
            da=ww/2/rad(h)
            for s in(-1,1): a=np.concatenate([a,[w+s*da-eps*.5*s*0,w+s*(da+eps)]]); z=np.concatenate([z,[h+s*hh/2,h+s*(hh/2+eps)]])
    a=np.unique(np.round(a,5)); z=np.unique(np.round(np.clip(z,0,TOPW),4)); A,Z=np.meshgrid(a,z); R=rad(Z)
    if q==0: R=R+.010*C.noise(A*.45,Z/18,60,1.5)
    sunk=np.zeros(A.shape)
    if q<2:
        for w,h,ww,hh in op: da=ww/2/rad(h); sunk[(np.abs(A-w)<=da+1e-4)&(np.abs(Z-h)<=hh/2+1e-3)]=1
    R=R-.45*sunk; P=np.stack([R*np.cos(A),R*np.sin(A),Z],-1); r,c=P.shape[:2]; uv=np.stack([(A+math.pi)/(2*math.pi),Z/TOPW],-1); o=mesh_np('t_wall',P.reshape(-1,3),C.quads(r,c),uv=uv.reshape(-1,2)); o.data.set_sharp_from_angle(angle=math.radians(40)); return o
def kit(q=0,lens=True):
    K=Kit(); S=[96,40,16][q]; T=[6,4,3][q]
    K.lathe('white',[(RB+.02,-.6),(RB+.16,-.6),(RB+.16,.30),(RB+.12,.36),(RB,.38)],S)      # plinth
    K.lathe('white',[(RT-.1,TOPW-.5),(RT+.05,TOPW-.38),(RT+.05,TOPW-.26),(RT,TOPW-.22)],S); K.lathe('black',[(RT-.1,TOPW-.2),(RT+.04,TOPW-.02),(RT+.10,TOPW+.05),(RT+.26,TOPW+.16),(RT+.42,TOPW+.34),(RT+.44,TOPW+.40)],S)
    K.lathe('stone',[(RT+.40,TOPW+.39),(RT+.52,TOPW+.40),(RT+.52,DECK-.03),(RT+.49,DECK),(RL,DECK)],S)
    n=[32,32,16][q]; R=RT+.42
    for i in range(n):
        a=2*math.pi*i/n; K.tube('red',[(R*math.cos(a),R*math.sin(a),DECK),(R*math.cos(a),R*math.sin(a),DECK+1.2)],.028 if q<2 else .045,T)
        if q==0: K.lathe('red',[(.0,.05),(.06,.05),(.07,.0)],8,c=(R*math.cos(a),R*math.sin(a),DECK)); K.lathe('red',[(.0,.05),(.03,.035),(.043,0),(.03,-.035),(0,-.05)],8,c=(R*math.cos(a),R*math.sin(a),DECK+1.24))
        if q==0:
            for j in range(1,6): t=a+2*math.pi/n*j/6; K.tube('red',[(R*math.cos(t),R*math.sin(t),DECK+.12),(R*math.cos(t),R*math.sin(t),DECK+1.2)],.008,3)
    if q: K.lathe('redbars',[(R,DECK+.12),(R,DECK+1.2)],S)       # far versions: bars drawn on a thin band
    for h,r in((.12,.016),(.66,.012),(1.2,.032)): K.ring('red',R,DECK+h,r if q<2 else .035,S,T)
    # tall two-storey lantern: iron base, two rows of panes with a walkway between, low cone roof. Landward half is blanked off as on the real one
    g0=DECK+2.25; gm=LAMPZ; g1=LAMPZ+2.72; NS=16; aa=lambda i:2*math.pi*(i+.5)/NS
    K.lathe('white',[(RL,DECK),(RL+.07,DECK),(RL+.07,DECK+.16),(RL,DECK+.18),(RL,g0-.08),(RL+.05,g0-.06)],S)
    for z in(g0-.05,gm):
        K.lathe('white',[(RL-.06,z-.05),(RL+.42,z-.03),(RL+.46,z-.03),(RL+.46,z+.03),(RL-.06,z+.04)],S)
        if q<2:
            K.ring('white',RL+.42,z+.98,.016,S,T)
            for i in range(NS): a=aa(i); K.tube('white',[((RL+.42)*math.cos(a),(RL+.42)*math.sin(a),z),((RL+.42)*math.cos(a),(RL+.42)*math.sin(a),z+.98)],.013,T); K.tube('white',[((RL+.40)*math.cos(a),(RL+.40)*math.sin(a),z-.03),(RL*math.cos(a),RL*math.sin(a),z-.42)],.018,T)
    land=lambda i:math.sin(aa(i)+math.pi/NS)>.42           # north side
    for i in range(NS):
        a=aa(i); c_,s_=math.cos(a),math.sin(a); b=aa(i+1); K.box('white',(RL*c_,RL*s_,(g0+g1)/2),(.10,.045,g1-g0),a); p=lambda u,z:(RL*(c_*(1-u)+math.cos(b)*u),RL*(s_*(1-u)+math.sin(b)*u),z); mid=(a+b)/2; RM=RL*math.cos(math.pi/NS); wd=2*RL*math.sin(math.pi/NS)
        if q<2: K.box('white',(RM*math.cos(mid),RM*math.sin(mid),(g0+g1)/2),(.06,.03,g1-g0),mid)
        for z0,z1 in((g0,gm-.05),(gm+.05,g1)):
            if q<2: K.box('white',(RM*math.cos(mid),RM*math.sin(mid),(z0+z1)/2),(.06,wd,.032),mid)
            K.add('white' if land(i) else 'glass',[p(0,z0),p(1,z0),p(1,z1),p(0,z1)],[(0,1,2,3)])
        if q==0:
            for h in(.5,1.0,1.5,2.0): K.lathe('white',[(0,.014),(.016,.009),(.02,0)],6,c=((RL+.02)*c_,(RL+.02)*s_,DECK+h))
            K.box('white',((RL+.012)*c_,(RL+.012)*s_,DECK+1.15),(.03,.06,1.8),a)
    K.lathe('white',[(RL-.06,g1-.02),(RL+.12,g1),(RL+.24,g1+.05),(RL+.24,g1+.20),(RL+.17,g1+.20),(RL+.12,g1+.14)],S); zc=g1+.16
    dome=[(RL+.13,zc)]+[(RL*1.02*(1-t)+.34*t,zc+.03+1.12*t**1.18) for t in np.linspace(0,1,[9,5,3][q])]; K.lathe('white',dome,S); top=dome[-1][1]
    if q<2:
        for i in range(NS): a=aa(i); K.tube('white',[(r*math.cos(a),r*math.sin(a),z+.012) for r,z in dome[1:]],.018,4)
    K.lathe('white',[(.30,top-.05),(.30,top+.26),(.36,top+.28),(.36,top+.33),(.22,top+.44),(.10,top+.50)]+[(.10+.15*math.sin(t),top+.64-.15*math.cos(t)) for t in np.linspace(.4,3.0,[8,5,3][q])],[32,16,8][q]); K.tube('iron',[(0,0,top+.7),(0,0,top+1.5)],.02,T); TOP=top+1.5
    # windows and door
    for w,h in WIN:
        d=np.array([math.cos(w),math.sin(w),0]); s=np.array([-math.sin(w),math.cos(w),0]); r=rad(h); f=lambda u,v,o:tuple(d*(r+o)+s*u+np.array([0,0,h+v]))
        bs=[.30,.44]; 
        if q<2:
            K.box('slate',f(0,-WH/2-.05,.02),(.34,WW+.22,.10),w)
            for u in(-WW/2+.04,0,WW/2-.04): K.box('white',f(u,0,-.30),(.05,.07 if u else .035,WH),w)
            for v in(-WH/2+.04,-WH/6,WH/6,WH/2-.04): K.box('white',f(0,v,-.30),(.05,WW,.05),w)
            K.box('dark',f(0,0,-.34),(.02,WW,WH),w)
        else: K.box('dark',f(0,0,-.03),(.10,WW,WH),w)
    w,h=DOOR; d=np.array([math.cos(w),math.sin(w),0]); s=np.array([-math.sin(w),math.cos(w),0]); r=rad(h); f=lambda u,v,o:tuple(d*(r+o)+s*u+np.array([0,0,h+v])); K.box('door',f(0,0,-.3 if q<2 else 0),(.08,1.15,2.5),w)
    if q<2:
        for u in(-.29,.29):
            for v in(-.75,.35): K.box('door',f(u,v,-.25),(.04,.42,.85),w)
        for sd in(-1,1):
            for j in range(8): bw=[.3,.44][j%2]; K.box('white',f(sd*(.575+.1),-1.25+(j+.5)*2.5/8,.03),(.2,.2,2.5/8),w)
        K.box('white',f(0,1.40,.08),(.40,1.75,.22),w); K.box('stone',f(0,-1.3,.55),(1.1,1.7,.2),w); K.box('stone',f(0,-1.4,.95),(1.2,2.1,.2),w); K.lathe('iron',[(0,.03),(.03,.02),(.035,0)],10,c=f(.42,-.05,-.2))
        K.tube('iron',[(rad(z)*math.cos(-1.72)+.07*math.cos(-1.72),rad(z)*math.sin(-1.72)+.07*math.sin(-1.72),z) for z in np.linspace(.2,TOPW,12)],.05,T)     # downpipe
        for z in np.arange(1.5,TOPW,2.4): K.box('iron',((rad(z)+.05)*math.cos(-1.72),(rad(z)+.05)*math.sin(-1.72),z),(.08,.18,.05),-1.72)
        K.tube('iron',[((RT+.55)*math.cos(1.9),(RT+.55)*math.sin(1.9),DECK),((RT+.55)*math.cos(1.9),(RT+.55)*math.sin(1.9),DECK+3.2)],.022,T)      # aerial
        K.box('iron',f(1.15,1.35,.16),(.28,.16,.2),w); K.box('lampglass',f(1.15,1.24,.22),(.16,.12,.06),w)
    # keeper's store joined to the tower, small walled yard
    # flat-roofed corridor with a round end, then the first gabled building
    cs=[(-1.5,-1.75),(-1.5,1.75)]; n_=[20,10,5][q]; x_=[(1.6*math.cos(t)-2.7,-2.2+1.6*math.sin(t)) for t in np.linspace(math.pi,2*math.pi,n_)]; ol=[(-4.3,14.5)]+x_+[(-1.1,14.5)]; k_=len(ol); hh=3.55
    V=np.array([(x,y,-.6) for x,y in ol]+[(x,y,hh) for x,y in ol]); K.add('render',V,[(i,(i+1)%k_,k_+(i+1)%k_,k_+i) for i in range(k_)]+[tuple(range(k_,2*k_))]); K.tube('stone',[(x,y,hh+.02) for x,y in ol],.11 if q<2 else .14,4)
    if q<2:
        for y in(1.5,5.5,9.5): K.box('dark',(-4.3,y,1.75),(.06,.72,1.05)); K.box('white',(-4.32,y,1.75),(.06,.05,1.05)); K.box('white',(-4.32,y,1.75),(.06,.72,.04)); K.box('slate',(-4.34,y,1.19),(.2,.95,.09))
    gx,gy=1.4,14.6; L_,W_,H_=11.,5.2,3.0; K.box('render',(gx,gy,H_/2-.3),(L_,W_,H_+.6)); r0=W_/2+.22; rh=1.75
    for sd in(-1,1):
        n_=[14,1,1][q]
        for j in range(n_):
            t0,t1=j/n_,(j+1)/n_; a=np.array([-L_/2-.2,sd*r0*(1-t0),H_+rh*t0-.12+.03]); b=np.array([-L_/2-.2,sd*r0*(1-t1),H_+rh*t1-.12]); e=np.array([L_+.4,0,0]); th=np.array([0,0,.05]); V=np.array([a,b,b+e,a+e,a-th,b-th,b+e-th,a+e-th])+np.array([gx,gy,0]); K.add('slate',V,[(0,1,2,3),(4,7,6,5),(0,3,7,4),(1,5,6,2),(0,4,5,1),(3,2,6,7)])
        K.add('render',np.array([[sd*L_/2,-W_/2,H_],[sd*L_/2,W_/2,H_],[sd*L_/2,0,H_+rh-.1]])+np.array([gx,gy,0]),[(0,1,2)])
    K.box('slate',(gx,gy,H_+rh-.06),(L_+.4,.24,.1)); K.box('render',(gx+3.3,gy,H_+rh+.35),(.6,.85,1.3)); K.box('stone',(gx+3.3,gy,H_+rh+1.03),(.74,1.0,.12)); K.lathe('pot',[(.13,0),(.14,.5),(.11,.52)],[14,8,5][q],c=(gx+3.3,gy,H_+rh+1.08))
    if q<2:
        for sx in(-1,):
            for v in(-.9,1.0): K.box('dark',(gx+sx*(L_/2+.005),gy+v,1.45),(.04,.8,1.1)); K.box('white',(gx+sx*(L_/2+.02),gy+v,1.45),(.05,.05,1.1)); K.box('white',(gx+sx*(L_/2+.02),gy+v,1.45),(.05,.8,.05)); K.box('quoin',(gx+sx*(L_/2+.03),gy+v,.84),(.18,1.0,.12))
        K.box('door',(gx+L_/2+.01,gy-.6,1.0),(.05,.95,2.05))
    Y=[(-7.0,-7.2),(5.8,-7.0),(8.4,2.),(8.4,19.),(-8.2,19.),(-8.8,2.)]
    for i in range(6):
        a,b=np.array(Y[i],float),np.array(Y[(i+1)%6],float); 
        segs=[(0,1)] if i!=2 else [(0,.34),(.52,1)]
        for u0,u1 in segs:
            p,q_=a+(b-a)*u0,a+(b-a)*u1; m_=(p+q_)/2; L=np.linalg.norm(q_-p); ro=math.atan2(*(q_-p)[::-1]); K.box('washed',(*m_,.55),(L+.4,.46,1.9),ro); 
            nn=max(1,int(L/.62)) if q==0 else 1
            for j in range(nn): c_=p+(q_-p)*(j+.5)/nn; K.box('stone',(*c_,1.56+(.012*((j*7)%5-2) if q==0 else 0)),(L/nn-(.015 if q==0 else -.4),.6,.13),ro)
    return K
def zonewet(n,col,ro,wet):
    k=n('SUBTRACT',1,n('MULTIPLY',wet,.42)); c=n.node('ShaderNodeCombineColor'); [n.set(c.inputs[i],k) for i in range(3)]; return n.mix(1.,col,c.outputs[0],'MULTIPLY'),n('ADD',n('MULTIPLY',ro,n('SUBTRACT',1,wet)),n('MULTIPLY',wet,.24))
def mats(wet=0.):
    M={}
    def paint(name,base,run,dirty=1.,joint=True,scale=.35,extra=None):
        m,n=material(name); P=n.node('ShaderNodeNewGeometry').outputs['Position']; P=n.node('ShaderNodeTexCoord').outputs['Object']; xyz=n.sep(P); ang=n('ARCTAN2',xyz[1],xyz[0]); u=n('MULTIPLY',ang,3.5); cy=n.node('ShaderNodeCombineXYZ'); n.set(cy.inputs[0],u); n.set(cy.inputs[1],xyz[2]); cv=cy.outputs[0]
        t=n.tex(TEX+'/painted_plaster_wall/Diffuse.jpg',n.vscale(cv,scale,scale,1)) if joint else n.box(TEX+'/painted_plaster_wall/Diffuse.jpg',n.vscale(P,scale,scale,scale)); col=n.mix(1.,t,base,'MULTIPLY')
        big=n.noise(P,.35,6,.6); fine=n.noise(P,3.,6,.7); st=n.noise(n.vscale(cv,2.6,.10,1),1.,7,.65) if joint else n.noise(n.vscale(P,2.,2.,.15),1.,6,.65)
        alg=n.mix(1.,n.tex(TEX+'/white_plaster_rough_01/Diffuse.jpg',n.vscale(cv,.24,.24,1)) if joint else n.box(TEX+'/white_plaster_rough_01/Diffuse.jpg',n.vscale(P,.24,.24,.24)),(1.35,1.42,1.36),'MULTIPLY'); low=n.ss(6.,.4,n('ADD',xyz[2],n('MULTIPLY',n('SUBTRACT',big,.5),7.))); runs=n.ss(.52,.72,st)
        col=n.mix(n('MULTIPLY',n('MAXIMUM',n('MULTIPLY',low,.75),n('MULTIPLY',runs,.6)),dirty),col,alg); chip=n.ss(.63,.67,n('ADD',fine,n('MULTIPLY',low,.05))); col=n.mix(n('MULTIPLY',chip,dirty),col,(.20,.185,.16))
        h=n('ADD',n('MULTIPLY',fine,.012),n('MULTIPLY',chip,-.012))
        if joint:     # stone courses showing faintly through many coats of paint
            br=n.node('ShaderNodeTexBrick'); n.set(br.inputs['Vector'],cv); br.inputs['Scale'].default_value=1.; br.inputs['Brick Width'].default_value=.85; br.inputs['Row Height'].default_value=.405; br.inputs['Mortar Size'].default_value=.012; br.inputs['Mortar Smooth'].default_value=1.; h=n('SUBTRACT',h,n('MULTIPLY',br.outputs['Fac'] if 'Fac' in br.outputs else br.outputs[1],.0015)); col=n.mix(n('MULTIPLY',br.outputs['Fac'] if 'Fac' in br.outputs else br.outputs[1],.02),col,(.25,.24,.2))
            rust=n('MULTIPLY',n.ss(.60,.74,n.noise(n.vscale(cv,4.5,.12,1),1.,6,.6)),n.ss(6.5,11.2,xyz[2])); col=n.mix(n('MULTIPLY',rust,.6),col,(.20,.075,.022))
        ro=n('ADD',.58,n('MULTIPLY',fine,.25)); w=n('MULTIPLY',n.ss(.25,.55,n('ADD',big,.12)),wet) ; col,ro=zonewet(n,col,ro,w); bp=n.node('ShaderNodeBump'); bp.inputs['Strength'].default_value=1.; bp.inputs['Distance'].default_value=1.; n.set(bp.inputs['Height'],h); finish(n,Base_Color=col,Roughness=ro,Normal=bp.outputs[0]); return m
    M['wall']=paint('wall',(1.18,1.18,1.13),1); M['white']=paint('white',(1.12,1.12,1.08),0,.45,False,.8); M['render']=paint('render',(1.12,1.11,1.05),0,1.,False)
    def stone(name,base,tex,scale,rel,brick=None):
        m,n=material(name); P=n.node('ShaderNodeTexCoord').outputs['Object']; f=n.noise(P,2.2,6,.65); col=n.mix(1.,n.box(f'{TEX}/{tex}/Diffuse.jpg',n.vscale(P,scale,scale,scale)),base,'MULTIPLY'); lic=n.ss(.58,.68,n.noise(P,5.,8,.7)); col=n.mix(n('MULTIPLY',lic,.5),col,(.36,.37,.31)); h=n('ADD',n('MULTIPLY',n.box(f'{TEX}/{tex}/Displacement.png',n.vscale(P,scale,scale,scale),True),rel),n('MULTIPLY',f,rel*.5))
        if brick:   # rubble stones: warped cells
            v=n.node('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); sc_=n.vscale(P,2.0,2.0,3.6); n.set(v.inputs['Vector'],n.mix(.10,sc_,n.noise(P,2.5,3,.5,1),'ADD')); v.inputs['Scale'].default_value=1.; v2=n.node('ShaderNodeTexVoronoi'); n.set(v2.inputs['Vector'],n.mix(.10,sc_,n.noise(P,2.5,3,.5,1),'ADD')); v2.inputs['Scale'].default_value=1.; e=n.ss(.02,.12,v.outputs[0]); h=n('ADD',h,n('MULTIPLY',e,.07)); s=n.node('ShaderNodeSeparateColor'); n.set(s.inputs[0],v2.outputs['Color']); g=n('ADD',.55,n('MULTIPLY',s.outputs[0],.75)); c=n.node('ShaderNodeCombineColor'); [n.set(c.inputs[i],g) for i in range(3)]; col=n.mix(1.,col,c.outputs[0],'MULTIPLY'); col=n.mix(n('SUBTRACT',1,e),col,(.15,.14,.12))
        col,ro=zonewet(n,col,.82,wet*.9); bp=n.node('ShaderNodeBump'); bp.inputs['Strength'].default_value=1.; bp.inputs['Distance'].default_value=1.; n.set(bp.inputs['Height'],h); finish(n,Base_Color=col,Roughness=ro,Normal=bp.outputs[0]); return m
    M['black']=plain('black',(.012,.012,.012),.35); M['washed']=paint('washed',(1.05,1.05,1.0),0,.7,False,.5); M['stone']=stone('stone',(1.55,1.6,1.55),'seaside_rock',.5,.03); M['quoin']=stone('quoin',(1.0,1.,.95),'seaside_rock',.7,.02); M['rubble']=stone('rubble',(.62,.60,.54),'marble_cliff_05',.4,.04,True); M['slate']=stone('slate',(1.7,1.8,1.9),'dark_rock',.6,.01)
    m,n=material('red'); P=n.node('ShaderNodeTexCoord').outputs['Object']; r=n.ss(.56,.66,n.noise(P,6.,7,.7)); c,ro=zonewet(n,n.mix(r,(.30,.022,.014),n.mix(1.,n.box(TEX+'/rust_coarse_01/Diffuse.jpg',P),(.8,.8,.8),'MULTIPLY')),n('ADD',.35,n('MULTIPLY',r,.45)),wet*.8); finish(n,Base_Color=c,Roughness=ro); M['red']=m
    m,n=material('redbars'); P=n.node('ShaderNodeTexCoord').outputs['Object']; q3=n.sep(P); an=n('FRACT',n('MULTIPLY',n('ARCTAN2',q3[1],q3[0]),192/(2*math.pi))); a_=n.node('ShaderNodeBsdfTransparent'); b_=n.node('ShaderNodeBsdfPrincipled'); b_.inputs['Base Color'].default_value=(.30,.022,.014,1); b_.inputs['Roughness'].default_value=.4; x=n.node('ShaderNodeMixShader'); n.set(x.inputs[0],n('LESS_THAN',an,.13)); n.t.links.new(a_.outputs[0],x.inputs[1]); n.t.links.new(b_.outputs[0],x.inputs[2]); o=n.node('ShaderNodeOutputMaterial'); n.t.links.new(x.outputs[0],o.inputs[0]); M['redbars']=m
    M['iron']=plain('iron',(.045,.045,.043),.45,.3); M['door']=plain('door',(.10,.012,.010),.35); M['dark']=plain('dark',(.006,.007,.007),.05); M['pot']=plain('pot',(.25,.10,.05),.7); M['lampglass']=plain('lampglass',(.6,.55,.45),.3)
    m,n=material('glass'); a=n.node('ShaderNodeBsdfTransparent'); b=n.node('ShaderNodeBsdfGlossy'); b.inputs['Roughness'].default_value=.03; x=n.node('ShaderNodeMixShader'); fr=n.node('ShaderNodeFresnel'); fr.inputs[0].default_value=1.5; drops=n.ss(.60,.70,n.noise(n.node('ShaderNodeTexCoord').outputs['Object'],14.,3,.6)); lp=n.node('ShaderNodeLightPath'); fa=n('MULTIPLY',n('ADD',fr.outputs[0],n('MULTIPLY',drops,.12)),n('SUBTRACT',1,lp.outputs['Is Shadow Ray'])); n.set(x.inputs[0],fa); n.t.links.new(a.outputs[0],x.inputs[1]); n.t.links.new(b.outputs[0],x.inputs[2]); o=n.node('ShaderNodeOutputMaterial'); n.t.links.new(x.outputs[0],o.inputs[0]); M['glass']=m
    return M
def tower(q=0,wet=0.,M=None):
    M=M or mats(wet); w=wall(q); w.data.materials.append(M['wall']); o=kit(q).build(M); o['wall']=w; return o,M
def group(objs,name,loc=(0,0,0),rot=0.):
    e=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(e); 
    for o in objs: o.parent=e
    e.location=loc; e.rotation_euler=(0,0,rot); return e
