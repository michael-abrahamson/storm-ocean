"""Deck gear, lamps, ropes and the wheelhouse inside. Shared by boats F and G. Made by script in Blender."""
import bpy,bmesh,numpy as np,math
from mathutils import Vector,Matrix
import paint as P
from stand import kelvin,MOD,R
V=lambda *a:np.array(a,float)
def cat(a,b,sag,n=14):
    a,b=np.array(a,float),np.array(b,float); t=np.linspace(0,1,n)[:,None]; p=a*(1-t)+b*t; p[:,2]-=sag*4*(t*(1-t))[:,0]; return p
def frame(d,up=(0,0,1)):
    d=np.array(d,float); d/=np.linalg.norm(d); u=np.array(up,float)
    if abs(d@u)>.95: u=V(1,0,0)
    s=np.cross(u,d); s/=np.linalg.norm(s); return np.stack([d,s,np.cross(d,s)],1)
class Kit:
    def __init__(s): s.d={}
    def add(s,part,mat,v,f,uv=None,smooth=False):
        q=s.d.setdefault((part,mat,smooth),[[],[],[],0]); v=np.asarray(v,float); q[0].append(v); q[1]+=[[i+q[3] for i in g] for g in f]; q[2].append(np.zeros((len(v),2)) if uv is None else np.asarray(uv,float)); q[3]+=len(v)
    def box(s,part,mat,c,d,R=None,bev=.012):
        """box with small chamfers so that edges catch the light"""
        d=np.array(d,float)/2; b=min(bev,d.min()*.45); v=[]; key={}
        for sx in(-1,1):
            for sy in(-1,1):
                for sz in(-1,1):
                    for ax in range(3):
                        q=d*V(sx,sy,sz); 
                        for o in range(3):
                            if o!=ax: q[o]-=b*(sx,sy,sz)[o]
                        key[sx,sy,sz,ax]=len(v); v.append(q)
        f=[]
        for ax in range(3):
            a,b_=[i for i in range(3) if i!=ax]
            for sg in(-1,1):
                def k(p,q,ax=ax,a=a,b_=b_,sg=sg): t=[0,0,0]; t[ax]=sg; t[a]=p; t[b_]=q; return key[(*t,ax)]
                f.append([k(-1,-1),k(1,-1),k(1,1),k(-1,1)])
        for ax in range(3): # edges parallel to ax
            a,b_=[i for i in range(3) if i!=ax]
            for p in(-1,1):
                for q in(-1,1):
                    def k(e,w,ax=ax,a=a,b_=b_,p=p,q=q): t=[0,0,0]; t[ax]=e; t[a]=p; t[b_]=q; return key[(*t,w)]
                    f.append([k(-1,a),k(1,a),k(1,b_),k(-1,b_)])
        for sx in(-1,1):
            for sy in(-1,1):
                for sz in(-1,1): f.append([key[sx,sy,sz,i] for i in range(3)])
        v=np.array(v)
        if R is not None: v=v@np.asarray(R).T
        g=[]
        for q in f: # outward faces
            p=v[q]; n=np.cross(p[1]-p[0],p[2]-p[0]); g.append(q if n@p.mean(0)>0 else q[::-1])
        s.add(part,mat,v+np.array(c),g)
    def tube(s,part,mat,pts,r,n=8,closed=False,cap=True,uvk=None):
        p=np.asarray(pts,float); m=len(p); r=np.broadcast_to(r,(m,)); T=np.gradient(p,axis=0) if not closed else np.roll(p,-1,0)-np.roll(p,1,0); T/=np.maximum(np.linalg.norm(T,axis=1,keepdims=True),1e-9)
        u=V(0,0,1) if abs(T[0,2])<.9 else V(1,0,0); fr=[]
        for t in T: u=u-t*(u@t); u/=np.linalg.norm(u); fr.append((u.copy(),np.cross(t,u)))
        L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; a=np.linspace(0,2*math.pi,n,endpoint=False); k=n+1; v=[];uv=[]
        for i in range(m):
            for j in range(k): c=a[j%n]; v.append(p[i]+r[i]*(math.cos(c)*fr[i][0]+math.sin(c)*fr[i][1])); uv.append((L[i]*(uvk or 1),j/n))
        f=[[i*k+j,((i+1)%m)*k+j,((i+1)%m)*k+j+1,i*k+j+1][::-1] for i in range(m if closed else m-1) for j in range(n)]
        s.add(part,mat,v,f,uv,True)
        if cap and not closed: s.add(part,mat,[v[j] for j in range(n)],[list(range(n))]); s.add(part,mat,[v[(m-1)*k+j] for j in range(n)],[list(range(n))[::-1]])
    def cyl(s,part,mat,a,b,r,n=20,r2=None): s.tube(part,mat,[a,b],[r,r2 or r],n)
    def rev(s,part,mat,c,prof,axis=(0,0,1),n=28):
        """turned part: prof is [(radius, along)]"""
        F=frame(axis); c=np.array(c,float); v=[];k=n+1; uv=[]
        for i,(r,h) in enumerate(prof):
            for j in range(k): a=2*math.pi*(j%n)/n; v.append(c+F[:,0]*h+r*(math.cos(a)*F[:,1]+math.sin(a)*F[:,2])); uv.append((i,j/n))
        s.add(part,mat,v,[[i*k+j,i*k+j+1,(i+1)*k+j+1,(i+1)*k+j] for i in range(len(prof)-1) for j in range(n)],uv,True)
    def grid(s,part,mat,f,nu,nv,smooth=True,uvs=(1,1),flip=False):
        v=[f(i/(nu-1),j/(nv-1)) for i in range(nu) for j in range(nv)]; q=[[i*nv+j,(i+1)*nv+j,(i+1)*nv+j+1,i*nv+j+1] for i in range(nu-1) for j in range(nv-1)]; s.add(part,mat,v,[g[::-1] for g in q] if flip else q,[(i/(nu-1)*uvs[0],j/(nv-1)*uvs[1]) for i in range(nu) for j in range(nv)],smooth)
    def make(s,mats):
        out=[]
        for (part,mat,sm),(v,f,uv,_) in s.d.items():
            me=bpy.data.meshes.new(part); v=np.concatenate(v); me.from_pydata(v.tolist(),[],f); u=np.concatenate(uv); l=me.uv_layers.new(name='UVMap'); vi=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',vi); l.data.foreach_set('uv',u[vi].ravel().astype(np.float32))
            if sm: me.shade_smooth()
            me.materials.append(mats[mat]); o=bpy.data.objects.new(part,me); bpy.context.scene.collection.objects.link(o); out.append(o)
            if sm: # weld tube seams for smooth light but keep the texture seam
                pass
        s.d={}; return out
def cushion(K,m,c,d,R=None,e=.35):
    c=np.array(c,float); d=np.array(d,float)/2; R=np.eye(3) if R is None else np.asarray(R); sg=lambda x:math.copysign(abs(x)**e,x)
    def f(u,v): a=2*math.pi*u; b=math.pi*(v-.5); return c+R@(d*V(sg(math.cos(b))*sg(math.cos(a)),sg(math.cos(b))*sg(math.sin(a)),sg(math.sin(b))))
    K.grid('wheelhouse_inside',m,f,33,17)
def light(name,p,w,aim=None,size=.10,ang=150,k=2700,col=None):
    l=bpy.data.lights.new(name,'SPOT' if aim is not None else 'POINT'); l.energy=w; l.color=col or kelvin(k); l.shadow_soft_size=size; o=bpy.data.objects.new(name,l); o.location=p; bpy.context.scene.collection.objects.link(o)
    if aim is not None: l.spot_size=math.radians(ang); l.spot_blend=.7; o.rotation_euler=(-Vector(aim)).to_track_quat('Z','Y').to_euler()
    return o
def flood(K,p,aim,w,k=2700,post=None):
    """working floodlight: housing, hood, bracket, glass and the lamp itself"""
    p=np.array(p,float); F=frame(aim); K.box('lamp_housing','grey',p-F[:,0]*.09,(.16,.34,.26),F); 
    K.box('lamp_glass','bulb',p,(.012,.30,.21),F,.004)
    for y in(-.16,.16): K.box('lamp_housing','grey',p+F[:,1]*y+F[:,0]*.03,(.10,.012,.25),F,.003)
    K.box('lamp_housing','grey',p+F[:,2]*.125+F[:,0]*.03,(.12,.34,.012),F,.003)
    if post is not None: K.cyl('lamp_housing','grey',p-F[:,0]*.1,post,.022,8)
    light('decklamp',p+F[:,0]*.07,w,F[:,0],.12,155,k)
def coil(K,c,r,n=5,h=3,m='rope',th=.018,seed=0):
    g=np.random.default_rng(seed); q=[]; N=26
    for l in range(h):
        for t in range(n):
            R=r-t*th*2.05 if l%2==0 else r-(n-1-t)*th*2.05
            for i in range(N): a=2*math.pi*i/N; q.append(V(c[0]+(R+g.normal()*.004)*math.cos(a),c[1]+(R+g.normal()*.004)*math.sin(a),c[2]+th+l*th*1.75+g.normal()*.003))
    K.tube('ropes',m,q,th,6,uvk=4)
def tyre(K,c,ax,R=.42,r=.12,hang=None):
    F=frame(ax); a=np.linspace(0,2*math.pi,25)[:-1]; K.tube('fenders','rubber',[np.array(c)+R*(math.cos(t)*F[:,1]+math.sin(t)*F[:,2]) for t in a],r,10,True,uvk=1)
    if hang is not None: K.tube('fenders','rope',[np.array(c)+V(0,0,R),np.array(c)+V(0,0,R+.2),hang],.014,6,uvk=4)
def drum(K,c,ax,w,rc,rf,rope='wire',fill=.8,part='winch',body='green'):
    """winch drum with wound wire"""
    F=frame(ax); c=np.array(c,float)
    for s_ in(-1,1): K.rev(part,body,c+F[:,0]*s_*w/2,[(0,-.02),(rf,-.02),(rf,.02),(0,.02)],F[:,0],32); K.rev(part,body,c+F[:,0]*s_*w/2,[(rf,-.035),(rf+.02,-.035),(rf+.02,.035),(rf,.035)],F[:,0],32)
    n=int(w/.036); R=rc+(rf-rc)*fill; K.rev(part,rope,c,[(R+(.012 if i%2 else 0),-w/2+w*i/(2*n)) for i in range(2*n+1)],F[:,0],28)
def netroll(K,c,ax,w,r,seed=3,mat='net'):
    F=frame(ax); c=np.array(c,float); g=np.random.default_rng(seed); ph=g.uniform(0,6.28,(14,)); 
    def f(u,v):
        a=v*2*math.pi; R=r*(1+.09*math.sin(3*a+ph[0]+5*u)+.06*math.sin(7*a+ph[1]-9*u)+.04*math.sin(13*a+23*u+ph[2])+.05*math.sin(17*u+ph[3]+2*a))*(1-.35*abs(2*u-1)**6); return c+F[:,0]*(u-.5)*w+R*(math.cos(a)*F[:,1]+math.sin(a)*F[:,2])
    K.grid('net',mat,f,44,64,uvs=(w/1.2,6.28*r/1.2))
def netpile(K,c,rx,ry,h,seed=5,mat='net',floats=14):
    g=np.random.default_rng(seed); ph=g.uniform(0,6.28,20); c=np.array(c,float)
    def z(x,y): q=max(0,1-(x*x+y*y)); return h*q**.6*(1+.16*math.sin(5*x+ph[0]+3*y)+.13*math.sin(7*y-4*x+ph[1])+.08*math.sin(15*x+ph[2])*math.sin(13*y+ph[3])+.05*math.sin(27*x+9*y))
    def f(u,v): x=(2*u-1);y=(2*v-1); r=math.hypot(x,y); m=max(abs(x),abs(y),1e-6); k=m/max(r,1e-6); x*=k;y*=k; e=1+.12*math.sin(4*math.atan2(y,x)+ph[4]); return c+V(x*rx*e,y*ry*e,z(x,y))
    K.grid('net',mat,f,54,54,uvs=(rx*1.7,ry*1.7))
    pts=[]
    for i in range(floats):
        a=i/floats*5.2+ph[5]; q=.35+.45*(i/floats); x,y=q*math.cos(a),q*math.sin(a); p=c+V(x*rx,y*ry,z(x,y)+.06); K.rev('net','float',p,[(0,-.1),(.06,-.085),(.1,0),(.06,.085),(0,.1)],(g.normal(),g.normal(),.3),14); pts.append(p-V(0,0,.04))
    K.tube('net','rope2',pts,.014,6,uvk=4)
def fishbox(K,c,yaw=0,m='boxblue'):
    R=np.array(Matrix.Rotation(yaw,3,'Z')); c=np.array(c,float); L,Wd,H,t=.78,.46,.27,.02
    K.box('fish_boxes',m,c+V(0,0,t/2),(L,Wd,t),R)
    for q,d in((V(L/2,0,H/2),(t,Wd,H)),(V(-L/2,0,H/2),(t,Wd,H)),(V(0,Wd/2,H/2),(L,t,H)),(V(0,-Wd/2,H/2),(L,t,H))): K.box('fish_boxes',m,c+R@q,d,R,.004)
    for y in(-1,1): K.box('fish_boxes',m,c+R@V(0,y*(Wd/2+.015),H-.02),(L+.05,.03,.04),R,.004)
def lifebuoys(places,mat=None):
    """places: [(position, outward direction)]; the CC0 Poly Haven life ring"""
    bpy.ops.import_scene.gltf(filepath=MOD+'lifebuoy/lifebuoy.gltf'); src=[o for o in bpy.context.selected_objects if o.type=='MESH'][0]; w=src.matrix_world.copy(); src.parent=None; src.data.transform(w); src.matrix_world=Matrix()
    [setattr(n,'image',bpy.data.images.load(MOD.replace('assets/models/','gear/work/')+'lifebuoy_no_name.jpg',check_existing=True)) for m in src.data.materials for n in m.node_tree.nodes if n.type=='TEX_IMAGE' and 'lifebuoy_diff' in n.image.name]
    d=src.modifiers.new('d','DECIMATE'); d.ratio=.32; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(src.evaluated_get(dg)); c=sum((v.co for v in me.vertices),Vector())/len(me.vertices); me.transform(Matrix.Translation(-c)); out=[]
    for p,n in places:
        m=me.copy(); R=Vector(n).to_track_quat('Y','Z').to_matrix().to_4x4(); m.transform(Matrix.Translation(Vector(p)+Vector(n).normalized()*.09)@R); o=bpy.data.objects.new('lifebuoy',m); bpy.context.scene.collection.objects.link(o); out.append(o)
    bpy.data.objects.remove(src); return out
def interior(K,xf,xb,hw,zf,zs,zc,seat=True,cw=None):
    """simple believable wheelhouse: xf front wall at sill height, xb back wall, hw half width, zf floor, zs sill, zc ceiling"""
    HW=hw; hw=cw or hw; d=.62; top=zs-.02; xm=xf-d/2-.06
    K.box('wheelhouse_inside','lino',((xf+xb)/2-(xf-xb)*.08*(cw is not None),0,zf-.02),((xf-xb)*(1 if cw is None else .84),2*HW,.04)); K.box('wheelhouse_inside','ceil',((xf+xb)/2-(xf-xb)*.08*(cw is not None),0,zc+.02),((xf-xb)*(1 if cw is None else .84)-.05,2*HW-.05,.03))
    K.box('wheelhouse_inside','panel',(xm,0,(zf+top)/2),(d,2*hw-.5,top-zf-.02)); K.box('wheelhouse_inside','woodtrim',(xm-d/2-.01,0,top),(.05,2*hw-.46,.05))
    # sloped instrument face
    a=math.radians(28); R=np.array(Matrix.Rotation(-a,3,'Y')); K.box('wheelhouse_inside','dash',(xm+.03,0,top+.07),(d*.86,2*hw-.55,.05),R)
    R2=np.array(Matrix.Rotation(-math.radians(68),3,'Y')); y0=-hw+.62
    for i,(y,w,h,m) in enumerate(((-1.18,.52,.36,'radar'),(-.55,.44,.32,'plotter'),(.62,.46,.33,'sounder'),(1.22,.36,.27,'radio'))):
        if abs(y)+w/2>hw-.25: y=math.copysign(hw-.3-w/2,y)
        p=V(xm+.05,y,top+.27); K.box('wheelhouse_inside','black',p,(h,w,.09),R2); q=p+R2@V(0,0,.049); K.add('screens',m,[q+R2@V(-h*.40,w*.43,0),q+R2@V(-h*.40,-w*.43,0),q+R2@V(h*.40,-w*.43,0),q+R2@V(h*.40,w*.43,0)][::1],[[3,2,1,0]],[(0,0),(1,0),(1,1),(0,1)]); K.box('wheelhouse_inside','black',p-V(0,0,.2),(.05,.12,.2))
        for j in range(5): K.box('wheelhouse_inside','knob',p+R2@V(-h*.45,(j-2)*w*.17,.05),(.018,.03,.014),R2,.003)
    g=np.random.default_rng(1)
    for i in range(26): q=V(-.22+.4*g.random(),(g.random()-.5)*(2*hw-.9),.034); K.cyl('wheelhouse_inside','knob',V(xm+.03,0,top+.07)+R@q,V(xm+.03,0,top+.07)+R@(q+V(0,0,.022)),.011,8)
    for i in range(5): q=V(.12,-.25+i*.07,.03); K.box('screens',('redled','greenled','amberled')[i%3],V(xm+.03,0,top+.07)+R@q,(.012,.012,.012),R,.002)
    # wheel, throttle, compass, radio handset
    c=V(xm-d/2-.13,0,top+.02); ax=V(-1,0,.35); F=frame(ax); K.tube('wheelhouse_inside','black',[c+.24*(math.cos(t)*F[:,1]+math.sin(t)*F[:,2]) for t in np.linspace(0,2*math.pi,33)[:-1]],.016,8,True)
    for t in(.5,2.6,4.7): K.cyl('wheelhouse_inside','steel',c,c+.23*(math.cos(t)*F[:,1]+math.sin(t)*F[:,2]),.009,8)
    K.cyl('wheelhouse_inside','steel',c,c-F[:,0]*.18,.03,12); K.rev('wheelhouse_inside','black',V(xm+.12,0,top+.17),[(0,-.06),(.09,-.06),(.095,.0),(.06,.07),(0,.09)],(0,0,1),18)
    for y in(.34,.41): K.cyl('wheelhouse_inside','steel',V(xm-.1,y,top+.06),V(xm-.16,y,top+.24),.008,8); K.rev('wheelhouse_inside','redled2',V(xm-.16,y,top+.25),[(0,-.025),(.024,0),(0,.025)],(0,0,1),12)
    K.box('wheelhouse_inside','black',(xf-.22,.95,zc-.12),(.17,.30,.09)); K.box('wheelhouse_inside','black',(xf-.25,-.95,zc-.12),(.17,.26,.08)); K.box('screens','amberled',(xf-.305,.90,zc-.11),(.004,.10,.02),None,.001)
    cb=[V(xf-.3,1.04,zc-.17)+V(-.02*math.sin(t*2.2),.03*math.sin(t*7),-.30*math.sin(t/12*math.pi/1.0)*1) for t in np.linspace(0,12,60)]; K.tube('wheelhouse_inside','black',cb,.006,5)
    if seat:
        s=V(xf-1.55,-.05,zf); K.cyl('wheelhouse_inside','steel',s,s+V(0,0,.55),.05,14); K.rev('wheelhouse_inside','steel',s,[(.24,0),(.22,.03),(.05,.05)],(0,0,1),18); cushion(K,'seat',s+V(0,0,.62),(.54,.54,.15)); cushion(K,'seat',s+V(-.27,0,.98),(.14,.50,.66),np.array(Matrix.Rotation(-.14,3,'Y'))); cushion(K,'seat',s+V(-.33,0,1.40),(.10,.30,.18),np.array(Matrix.Rotation(-.14,3,'Y')))
        for y in(-.29,.29): cushion(K,'black',s+V(-.02,y,.83),(.38,.07,.06))
    # overhead grab rail, side shelf with charts, mug, coat hooks, fire extinguisher
    K.cyl('wheelhouse_inside','steel',(xf-.75,-hw+.2,zc-.10),(xf-.75,hw-.2,zc-.10),.016,10)
    K.box('wheelhouse_inside','woodtrim',(xb+.55,HW-.30,zs-.16),(.95,.50,.04)); K.box('wheelhouse_inside','paper',(xb+.55,HW-.30,zs-.135),(.62,.40,.006),np.array(Matrix.Rotation(.08,3,'Z')),.001)
    K.rev('wheelhouse_inside','mug',(xm-.24,-.42,top+.035),[(0,0),(.04,0),(.042,.09),(.036,.09),(.034,.01)],(0,0,1),16)
    K.cyl('wheelhouse_inside','redpaint',(xb+.14,-HW+.22,zf+.12),(xb+.14,-HW+.22,zf+.55),.075,16); K.cyl('wheelhouse_inside','black',(xb+.14,-HW+.22,zf+.55),(xb+.14,-HW+.22,zf+.66),.03,10)
    K.box('screens','warmpanel',(xb+(xf-xb)*.38,0,zc-.015),(.34,.16,.03)); 
def windowwiper(K,a,b,out,L=.5,ang=.5):
    """a,b: bottom and top centre of the pane; out: outward normal"""
    a,b,o=np.array(a,float),np.array(b,float),np.array(out,float); up=(b-a)/np.linalg.norm(b-a); s=np.cross(up,o); p=b+o*.05+up*.06; d=-up*math.cos(ang)+s*math.sin(ang); K.box('wipers','black',p,(.10,.07,.06),frame(o)); e=p+d*L*.62; K.cyl('wipers','black',p,e,.008,6); K.box('wipers','black',e-o*.028,(L*.8,.012,.022),frame(d,o),.003)
