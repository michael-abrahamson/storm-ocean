"""Deck gear shapes and paint, shared by the gear board and boat G. +X along the winch or drum shaft, -Y is the front, Z up, metres, standing on z=0."""
import sys; sys.path.insert(0,'C:/Users/Michael/Documents/storm-ocean/design/boats/src')
from stand import *
import numpy as np
import paint as P, kit as Kt
from kit import V,cat,frame
pi=math.pi
def prism(K,part,mat,poly,o,e1,e2,th):
    """flat plate: poly in the plane e1,e2 through o, thickness th"""
    o,e1,e2=V(*o),V(*e1),V(*e2); n=np.cross(e1,e2); q=[tuple(p) for p in poly]; ar=sum(q[i][0]*q[(i+1)%len(q)][1]-q[(i+1)%len(q)][0]*q[i][1] for i in range(len(q)))
    if ar<0: q=q[::-1]
    m=len(q); A=[o+e1*x+e2*y+n*th/2 for x,y in q]; B=[p-n*th for p in A]
    K.add(part,mat,A+B,[list(range(m)),list(range(2*m-1,m-1,-1))]+[[i,i+m,(i+1)%m+m,(i+1)%m] for i in range(m)])
def bolt(K,c,ax,r=.016,h=.016,m='steel',part='bolts'):
    F=frame(ax); c=np.array(c,float); a=[c+r*(math.cos(q)*F[:,1]+math.sin(q)*F[:,2]) for q in [2*pi*i/6 for i in range(6)]]; b=[p+F[:,0]*h for p in a]
    K.add(part,m,a+b,[[i,(i+1)%6,(i+1)%6+6,i+6] for i in range(6)]+[list(range(6,12))])
def ringbolts(K,c,ax,R_,n,r=.016,m='steel',ph=0):
    F=frame(ax)
    for i in range(n): t=2*pi*i/n+ph; bolt(K,V(*c)+R_*(math.cos(t)*F[:,1]+math.sin(t)*F[:,2]),ax,r,r,m)
def hose(K,a,b,sag,m='black',r=.017,seed=0,n=11):
    g=np.random.default_rng(seed); p=cat(a,b,sag,n); w=np.sin(np.linspace(0,pi,n)); p[:,1]-=w*g.uniform(.04,.16); p[:,0]+=w*g.uniform(-.05,.05); K.tube('hoses',m,p,r,6)
    for q,d in((p[0],p[0]-p[1]),(p[-1],p[-1]-p[-2])): d=d/np.linalg.norm(d); K.cyl('hoses','steel',q-d*.05,q+d*.02,r*1.45,6)
def smooth(p,k=5):
    """rounded path through the points"""
    p=np.array(p,float); q=np.concatenate([[2*p[0]-p[1]],p,[2*p[-1]-p[-2]]]); o=[]
    for i in range(1,len(q)-2):
        for t in np.linspace(0,1,k,endpoint=False): a,b,c,d=q[i-1:i+3]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(o+[p[-1]])
def wirewound():
    t=P.NT('wound wire'); O=t.n('TexCoord').outputs['Object']; uv=t.n('SeparateXYZ',{0:t.n('UVMap').outputs[0]}).outputs; W=P.wet(t); n=t.noise(O,3.,6,.6); n2=t.noise(O,40,4)
    lay=t.M('ABSOLUTE',t.M('SINE',t.mul(t.add(t.mul(uv[0],9.),t.mul(uv[1],3.)),pi)))
    c=t.mix(t.step(n,.42,.62),(.105,.095,.08,1),(.20,.085,.032,1)); c=t.mix(t.step(n2,.55,.75),c,(.30,.28,.25,1)); c=t.mix(t.step(lay,.45,.05),c,(.012,.010,.008,1)); c=t.mix(t.mul(W,.35),c,(0,0,0,1))
    return t.done(t.n('BsdfPrincipled',{'Base Color':c,'Roughness':t.lerp(W,t.lerp(n,.30,.62),.20),'Metallic':.35,'Normal':t.n('Bump',{'Height':lay,'Distance':.005}).outputs[0]}).outputs[0])
def twine(name,c1,c2,old):
    """braided net twine: colour changes from mesh to mesh, faded and dirty in patches"""
    t=P.NT(name); O=t.n('TexCoord').outputs['Object']; W=P.wet(t); n=t.noise(O,2.3,6,.6); m=t.noise(O,19,3); uv=t.n('SeparateXYZ',{0:t.n('UVMap').outputs[0]}).outputs
    br=t.M('ABSOLUTE',t.M('SINE',t.mul(t.add(t.mul(uv[0],110.),t.mul(uv[1],2.)),pi))); c=t.mix(t.step(m,.35,.65),(*c1,1),(*c2,1)); c=t.mix(t.mul(t.step(n,.48,.72),.65),c,(*old,1)); ao=t.n('AmbientOcclusion',{'Distance':.05},samples=6).outputs[1]; c=t.mix(t.mul(t.step(ao,.75,.15),.8),c,(.012,.016,.012,1)); c=t.mix(t.mul(W,.42),c,(0,0,0,1))
    return t.done(t.n('BsdfPrincipled',{'Base Color':c,'Roughness':t.lerp(W,.75,.26),'Normal':t.n('Bump',{'Height':br,'Distance':.002}).outputs[0]}).outputs[0])
def paints():
    S=P.steel; keep=P.RUNS[0]; P.RUNS[0]=None
    M=dict(blue=S('winch blue',(.035,.085,.155),1.0,0,.5,.45,dirt=1.1,edge=1.8,fade=.9),blue2=S('winch blue dark',(.026,.06,.11),1.1,0,.3,.45,dirt=1.,edge=1.6),rusty=S('rusty steel',(.16,.09,.055),1.05,0,.25,.6,dirt=.9,edge=1.6),flange=S('flange paint',(.36,.36,.33),1.0,0,.35,.5,dirt=.95,edge=1.6),
      grease=P.plain('grease',(.028,.018,.009),.16,wetd=.1),lining=P.plain('brake lining',(.11,.075,.045),.85),wirew=wirewound(),
      twine=twine('net twine',(.022,.21,.115),(.05,.30,.19),(.20,.27,.20)),core=twine('net under layers',(.008,.055,.034),(.018,.10,.062),(.05,.08,.055)),
      ropew=P.pic('rope white','Rope001',1.,(.95,.93,.85),.85,True),floaty=P.plain('float yellow',(.62,.36,.03),.35),red=S('red paint2',(.33,.035,.022),.7,0,.3,.42,dirt=.9))
    P.RUNS[0]=keep; return M
def winch_b(K,fair=True):
    ax=(1,0,0); z=.78; w=.62; X=.92      # drums at x=+-X on one shaft, gear case between
    for y in(-.42,.42):
        K.box('frame','blue2',(0,y,.075),(3.0,.022,.15))
        for h in(.012,.140): K.box('frame','blue2',(0,y,h),(3.0,.13,.02))
        for x in np.linspace(-1.42,1.42,7): bolt(K,(x,y-.047,.022),(0,0,1),.018,.02,'rusty')
    for x in(-1.40,-.42,.42,1.40): K.box('frame','blue2',(x,0,.085),(.12,.84,.12))
    K.box('frame','rusty',(0,0,.02),(2.9,.80,.012)); K.cyl('shaft','steel',(-1.72,0,z),(1.72,0,z),.055,16)
    for x in(-1.40,-.44,.44,1.40):
        prism(K,'frame','blue',[(-.36,.15),(.36,.15),(.15,z-.05),(-.15,z-.05)],(x,0,0),(0,1,0),(0,0,1),.03)
        s=(1 if x>0 else -1)*(1 if abs(x)>1 else -1)
        for y in(-.17,.17): prism(K,'frame','blue',[(0,.15),(.12*s,.15),(0,.52)],(x+.015*s,y,0),(1,0,0),(0,0,1),.018)
        K.box('bearings','blue2',(x,0,z-.055),(.13,.34,.07)); K.rev('bearings','blue2',(x,0,z),[(.055,-.075),(.115,-.075),(.125,-.05),(.125,.05),(.115,.075),(.055,.075)],ax,20)
        for q in(-1,1): K.rev('grease','grease',(x+q*.078,0,z),[(.055,-.012),(.088,-.006),(.082,.010),(.055,.016)],ax,14)
        for y in(-.145,.145): bolt(K,(x,y,z-.02),(0,0,1),.02,.05)
        K.cyl('bolts','steel',(x,0,z+.12),(x,0,z+.155),.010,6)
    for sd in(-1,1):
        c=sd*X; rf=.50; rc=.17
        for q in(-1,1):
            f=q*w/2; K.rev('drums','blue',(c+f,0,z),[(.06,-.016),(rf-.02,-.016),(rf-.008,-.024),(rf+.012,-.018),(rf+.012,.018),(rf-.008,.024),(rf-.02,.016),(.06,.016)],ax,40)
            for k in range(6): t=2*pi*k/6+.3; prism(K,'drums','blue',[(.13,0),(rf-.05,0),(rf-.05,.018),(.13,.06)],V(c+f+q*.016,0,z),V(0,math.cos(t),math.sin(t)),V(q,0,0),.016)
            K.rev('drums','blue2',(c+f+q*.05,0,z),[(.06,-.05),(.13,-.05),(.13,.03),(.10,.045),(.06,.045)],ax,20)
        K.rev('drums','rusty',(c,0,z),[(rc,-w/2),(rc,w/2)],ax,24)
        # wound wire: solid bundle, one full layer of real turns, part of a second one, and the lead going off
        wr=.0145; fill=.345 if sd<0 else .30; st=2*wr*1.03; n=int((w-.05)/st); K.rev('wire','wirew',(c,0,z),[(rc,-w/2+.02),(fill-.006,-w/2+.02),(fill-.006,w/2-.02),(rc,w/2-.02)],ax,24)
        def helix(R0,x0,turns,step,ph,seg=22): return [V(x0+step*(i/seg+.08*math.sin(5.1*i/seg)),(R0+.004*math.sin(9*i/seg+ph))*math.cos(2*pi*i/seg+ph),z+(R0+.004*math.sin(9*i/seg+ph))*math.sin(2*pi*i/seg+ph)) for i in range(int(turns*seg)+1)]
        K.tube('wire','wirew',helix(fill+wr*.6,c-w/2+.03,n,st,0),wr,5); h=helix(fill+wr*2.4,c-w/2+.05 if sd<0 else c+.02,[7.,5.][sd>0],2*wr*1.12,-pi/2)
        if fair:   # from the underside of the drum forward to a roller
            e=h[-1]; ld=V(e[0]+.03,-1.02,.30); h+=[e*(1-t)+ld*t+V(0,0,-.03*math.sin(pi*t)) for t in(.12,.3,.5,.7,.88,1)]
            K.box('fairlead','blue',(ld[0],-1.02,.03),(.44,.20,.05))
            for x in(-.17,.17): K.box('fairlead','blue',(ld[0]+x,-1.02,.19),(.03,.16,.30)); bolt(K,(ld[0]+x+.015*np.sign(x),-1.02,.24),(np.sign(x),0,0),.03,.02,'rusty')
            K.rev('fairlead','steel',(ld[0],-1.02,.24),[(.02,-.155),(.055,-.155),(.045,-.08),(.040,0),(.045,.08),(.055,.155),(.02,.155)],ax,16); h+=list(smooth([ld+V(*q) for q in((0,-.04,-.02),(.01,-.16,-.17),(.04,-.36,-.275),(.14,-.62,-.285),(.40,-.78,-.285),(.72,-.72,-.285))],4))
        K.tube('wire','wirew',h,wr,5)
        # brake: drum, lining, steel band with a gap, lugs, screw and hand wheel
        bx=c-sd*(w/2+.115); br=.36; K.rev('brakes','steel',(bx,0,z),[(.06,-.03),(br,-.03),(br,.03),(.06,.03)],ax,32); an=np.linspace(-2.45,2.95,25)-pi/2+.35
        for rr,hh,mt in((br+.004,.030,'lining'),(br+.016,.034,'rusty')):
            v=[];f=[]
            for t in an:
                for x,q in((-hh,0),(hh,0),(hh,.012),(-hh,.012)): v.append((bx+x,(rr+q)*math.cos(t),z+(rr+q)*math.sin(t)))
            for i in range(len(an)-1): f+=[[4*i+k,4*i+4+k,4*i+4+(k+1)%4,4*i+(k+1)%4][::-1] for k in range(4)]
            K.add('brakes',mt,v,f)
        for t in(an[0],an[-1]): d=V(0,math.cos(t),math.sin(t)); K.box('brakes','rusty',V(bx,0,z)+d*(br+.06),(.03,.10,.06),frame(d,(1,0,0)))
        c0=V(bx,-.52,z+.34); c1=V(bx,-.40,.16); F=frame(c0-c1); K.cyl('brakes','steel',c1,c0,.014,8); K.box('brakes','blue',(bx,-.44,.30),(.06,.04,.34)); K.tube('brakes','red',[c0+.15*(math.cos(t)*F[:,1]+math.sin(t)*F[:,2]) for t in np.linspace(0,2*pi,21)[:-1]],.012,6,True)
        for t in(.4,.4+pi/2,.4+pi,.4+1.5*pi): K.cyl('brakes','red',c0,c0+.15*(math.cos(t)*F[:,1]+math.sin(t)*F[:,2]),.008,5)
        # warping head, worn bright
        K.rev('warping heads','steel',(sd*1.62,0,z),[(.0,-.13),(.21,-.13),(.225,-.115),(.20,-.09),(.150,-.03),(.142,.03),(.155,.08),(.20,.125),(.205,.14),(.18,.15),(.0,.15)],ax,26)
        for k in range(6): t=2*pi*k/6; d=V(0,math.cos(t),math.sin(t)); K.box('warping heads','steel',V(sd*1.62,0,z)+.150*d,(.016,.035,.14),np.stack([d,np.cross(V(1,0,0),d),V(1,0,0)],1),.005)
        bolt(K,(sd*1.77,0,z),(sd,0,0),.035,.03,'rusty')
    # gear case: split housing, round gear cover, inspection lid, breather, oil leak
    K.box('gear case','blue',(0,.02,.40),(.50,.62,.50),None,.03); K.rev('gear case','blue',(0,0,z),[(0,-.20),(.33,-.20),(.35,-.18),(.35,.18),(.33,.20),(0,.20)],ax,36); K.box('gear case','blue2',(0,0,z-.13),(.54,.84,.03))
    for y in(-.39,.39):
        for x in(-.22,-.07,.07,.22): bolt(K,(x,y,z-.115),(0,0,1),.015,.02)
    for q in(-1,1): ringbolts(K,(q*.20,0,z),(q,0,0),.29,10,.013,'steel',.2)
    K.box('gear case','blue2',(0,-.30,.40),(.30,.02,.26),None,.006)
    for x in(-.12,0,.12):
        for q in(.30,.50): bolt(K,(x,-.31,q),(0,-1,0),.012,.012)
    K.rev('gear case','rusty',(0,0,z+.35),[(.03,-.01),(.03,.05),(.045,.05),(.045,.085),(0,.095)],(0,0,1),12); K.rev('grease','grease',(.02,-.34,.153),[(0,.012),(.10,.008),(.15,0)],(0,0,1),12)
    K.rev('motor','blue2',(0,.50,.46),[(0,-.12),(.13,-.12),(.13,.02),(.10,.04),(.10,.20),(.075,.24),(0,.24)],(0,1,0),20); K.box('motor','grey',(.0,-.40,z+.30),(.34,.10,.10)); K.box('motor','blue',(0,-.40,z+.08),(.06,.05,.42))
    for i,x in enumerate((-.10,-.03,.04,.11)): y=-.44-.05*(i==1); K.cyl('motor','steel',(x,-.42,z+.35),(x,y,z+.52),.008,6); K.rev('motor','red',(x,y,z+.53),[(0,-.022),(.02,0),(0,.022)],(0,0,1),8)
    for i,x in enumerate((-.12,-.05,.05,.12)): p=[V(x,-.37,z+.33),V(x,-.30,z+.42),V(x*1.1,-.02,z+.47+.015*(i%2)),V(x*1.3,.30,z+.36),V(x*1.2,.52,z+.08),V(x*.6,.60,.60)]; K.tube('hoses','black',smooth(p,3),.015,6)
    for x in(-1.40,1.40): K.cyl('guard','rusty',(x,.30,.15),(x,.30,1.42),.022,8)
    K.tube('guard','rusty',[(-1.40,.30,1.40),(-.5,.30,1.415),(.5,.30,1.41),(1.40,.30,1.40)],.022,8)
def lump(u,t): return .045*math.sin(3*t+4*u+.7)+.030*math.sin(7*t-9*u+2.)+.05*math.sin(6.5*u+1.2*math.sin(t+.4))
def net_drum(K,z=1.18,stand=True,motor=True,light=1,seed=0):
    """light>1 makes a coarser net for use on the boat"""
    w=1.55; rf=1.0; R0=.74; ax=(1,0,0)
    def S(u,t,off=0.): r=(R0+lump(u+seed*1.7,t+seed*2.1))*(1-.30*abs(2*u-1)**7)+off; return V((u-.5)*(w-.10),r*math.cos(t),z+r*math.sin(t))
    K.grid('net','core',lambda u,v:S(u,2*pi*v,-.022),18,41,uvs=(8,30),flip=True)
    g=np.random.default_rng(7+seed); NA=int(94/light)//2*2; NW=int(21/light); ph=g.uniform(0,6.28,8); N=np.zeros((NA+1,NW,3)); th=.0068*light**.5
    def jit(i,j): return .10*math.sin(i*.31+j*.9+ph[0])+.12*math.sin(i*.83-j*.37+ph[1])+g.normal()*.09
    for i in range(NA):
        for j in range(NW): u=(j+.25+.5*(i%2)+jit(i,j)*.7)/NW; t=2*pi*(i+jit(j,i)*.8+.9*math.sin(j*.55+ph[2]))/NA; N[i,j]=S(min(max(u,.012),.988),t,g.uniform(-.004,.016))
    N[NA]=N[0]
    def strands(P_,rows,part='net'):
        for i in range(rows):
            for j in range(NW):
                for k in((j,j-1) if i%2==0 else (j,j+1)):
                    if 0<=k<NW: K.tube(part,'twine',[P_[i,j],P_[i+1,k]],th,3,cap=False)
    strands(N,NA)
    H=int(17/light); L=np.zeros((H+1,NW,3))   # loose end hanging off the front, with its border rope
    for i in range(H+1):
        for j in range(NW): u=(j+.25+.5*(i%2)+g.normal()*.05)/NW; s=i/H; p=S(u,pi+.10,.012); xx=(u-.40)*(1-.45*s)-.10; L[i,j]=V(xx*(w-.12)+.03*math.sin(5*s+j),p[1]-.02-.05*math.sin(2.5*s)-.05*math.sin(j*.9+3*s)*s,z-.07-s*(.86-.16*math.sin(u*3.1+.3))*min(1,z/1.18))
    strands(L,H,'net end'); K.tube('ropes','ropew',L[H]+V(0,-.004,0),.013,5,uvk=4)
    def onr(pts,m,r,off,n=5): K.tube('ropes',m,[S(u,t,off) for u,t in pts],r,n,uvk=4)
    onr([(.955-.012*t+.012*math.sin(3*t),t+2.2) for t in np.linspace(0,2*pi*1.55,64)],'ropew',.017,.028); onr([(.05+.035*t+.02*math.sin(2*t),t+2.6) for t in np.linspace(0,2*pi*1.1,46)],'ropew',.014,.026)
    for i in range(7): t=2.15+i*.24; K.rev('floats','floaty' if i in(2,5) else 'float',S(.30+.055*i+.02*math.sin(i*4),t,.085),[(0,-.092),(.055,-.076),(.092,-.02),(.092,.02),(.055,.076),(0,.092)],V(.2*math.sin(i)+1,math.cos(t)*.2,math.sin(t)*.2),14)
    onr([(.30+.055*(t-2.15)/.24,t) for t in np.linspace(1.9,3.75,18)],'rope',.012,.022)
    for x,l,s in((.60,.95,1),(-.66,.70,2),(.66,.55,3)):
        q=S(x/(w-.10)+.5,pi+.05,.03); l=min(l,z-.22); K.tube('ropes','ropew' if s!=2 else 'rope',[q+V(.03*math.sin(s+7*t),-.03-.02*math.sin(5*t+s),-l*t) for t in np.linspace(0,1,9)],.013,5,uvk=4)
    for q in(-1,1):
        fm='rusty' if q<0 else 'flange'; K.rev('flanges',fm,(q*w/2,0,z),[(.05,-.010),(rf-.01,-.010),(rf+.014,-.020),(rf+.022,0),(rf+.014,.020),(rf-.01,.010),(.05,.010)],ax,52 if light==1 else 40)
        for k in range(8): t=2*pi*k/8+.2; prism(K,'flanges',fm,[(.14,0),(rf-.03,0),(rf-.03,.022),(.14,.075)],V(q*(w/2+.010),0,z),V(0,math.cos(t),math.sin(t)),V(q,0,0),.012)
        K.rev('flanges','rusty',(q*(w/2+.055),0,z),[(.05,-.05),(.16,-.05),(.16,.02),(.13,.045),(.05,.045)],ax,20); ringbolts(K,(q*(w/2+.075),0,z),(q,0,0),.145,8,.012,'rusty')
    if stand:
        K.cyl('shaft','steel',(-w/2-.36,0,z),(w/2+.36,0,z),.06,14)
        for q in(-1,1):
            x=q*(w/2+.26); prism(K,'frame','flange',[(-.42,.05),(.42,.05),(.17,z+.05),(.10,z+.15),(-.10,z+.15),(-.17,z+.05)],(x,0,0),(0,1,0),(0,0,1),.13); K.box('frame','rusty',(x,0,.025),(.30,1.05,.05)); K.rev('frame','rusty',(x,0,z),[(.06,-.10),(.13,-.10),(.13,.10),(.06,.10)],ax,20); K.rev('grease','grease',(x+q*.104,0,z),[(.055,-.01),(.10,0),(.055,.012)],ax,12)
            for y in(-.46,.46): [bolt(K,(x+e,y,.05),(0,0,1),.02,.02,'rusty') for e in(-.10,.10)]
        for y in(-.40,.40): K.box('frame','rusty',(0,y,.05),(w+.36,.10,.10))
    if motor:
        mx=w/2+.36; K.rev('motor','red',(mx,0,z),[(0,-.03),(.15,-.03),(.15,.05),(.115,.07),(.115,.20),(.085,.235),(0,.235)],ax,20); ringbolts(K,(mx+.05,0,z),ax,.132,6,.012); K.box('motor','rusty',(mx+.10,-.12,z+.10),(.12,.09,.09))
        for i,(dy,dz) in enumerate(((-.17,.12),(-.17,.07),(-.05,.15),(.06,.14))): p=np.array([V(mx+.10+.03*i,dy,z+dz),V(mx+.22+.03*i,dy-.10,z+dz+.06),V(mx+.27+.02*i,dy-.12,z-.25),V(mx+.20,dy-.05+.03*i,z-.65),V(mx+.10+.03*i,-.12+.07*i,.22),V(mx+.02,-.1+.07*i,.07)]); u=np.linspace(0,5,16); K.tube('hoses','black',np.stack([np.interp(u,range(6),np.convolve(np.pad(p[:,k],1,'edge'),[.2,.6,.2],'valid')) for k in range(3)],1),.016,6)
def fishbox(K,c,m,Rm):
    """plastic fish box, 78 x 46 x 27 cm, with rim, ribs and hand holes"""
    c=np.array(c,float); L,W_,H,t=.78,.46,.27,.016; q=lambda p,d,mm=m,b=.004: K.box('fish boxes',mm,c+Rm@V(*p),d,Rm,b); q((0,0,t/2),(L-.02,W_-.02,t))
    for s in(-1,1):
        q((s*L/2,0,H/2),(t,W_,H)); q((0,s*W_/2,H/2),(L,t,H)); q((s*(L/2+.012),0,H-.015),(.036,W_+.06,.03)); q((0,s*(W_/2+.012),H-.015),(L+.06,.036,.03)); q((s*(L/2+.009),0,H-.075),(.004,.13,.038),'black',.001)
        for x in(-.24,0,.24): q((x,s*(W_/2+.012),H/2-.015),(.022,.014,H-.05))
def safety_wall(K):
    K.box('panel','white',(0,.30,.80),(1.95,.03,1.30),None,.01)
    for x in(-.90,.90): K.box('panel','white',(x,.33,.75),(.06,.06,1.5)); K.box('panel','grey',(x,.30,.012),(.22,.34,.024)); [bolt(K,(x+e,.18,.024),(0,0,1),.014,.014,'rusty') for e in(-.07,.07)]
    for x,z in((-.47,1.27),(.47,1.40)): K.tube('hooks','rusty',[(x,.29,z+.02),(x,.17,z+.01),(x,.10,z+.03),(x,.085,z+.08)],.011,6); K.box('hooks','rusty',(x,.28,z+.02),(.07,.012,.10))
def loose(K):
    E=lambda *r:np.array(Euler(r).to_matrix()); fishbox(K,(-.62,.20,0),'boxblue',E(0,0,.12)); fishbox(K,(-.60,.22,.275),'boxgrey',E(0,0,-.10)); fishbox(K,(.0,-.55,.235),'boxblue',E(math.radians(100),0,-.35))
    g=np.random.default_rng(2); q=[]; th=.017; n0=17   # rope coil, last turn falling off
    for l in range(3):
        for t in range(4):
            r=.30-(t if l%2==0 else 3-t)*th*2.1
            for i in range(n0): a=2*pi*i/n0; r2=r+g.normal()*.006; q.append(V(.72+r2*math.cos(a),-.42+r2*math.sin(a),th+l*th*1.7+g.normal()*.004))
    K.tube('rope','ropew',q+[V(1.06,-.36,.03),V(1.13,-.50,th),V(1.12,-.74,th),V(.90,-.92,th),V(.62,-.90,th)],th,5,uvk=4); pts=[]
    for i,(x,y) in enumerate(((-.72,-.62),(-.50,-.84),(-.90,-.88),(-1.12,-.58))): K.rev('floats','floaty' if i==1 else 'float',(x,y,.10),[(.018,-.108),(.05,-.09),(.088,-.05),(.10,0),(.088,.05),(.05,.09),(.018,.108)],(math.cos(i*1.7),math.sin(i*1.7),.25*(i%2)),13); pts.append(V(x,y,.10))
    K.tube('rope','rope2',[pts[1]+V(.32,0,-.09),pts[1]+V(.12,-.02,-.05),pts[1],pts[0]+V(.02,-.1,-.06),pts[0],pts[3]+V(.2,.06,-.08),pts[3],pts[3]+V(0,-.2,-.09),pts[2],pts[2]+V(-.12,-.14,-.09)],.009,5,uvk=4)
    tp=[(.20,-.075),(.215,-.10),(.27,-.115),(.33,-.105),(.36,-.082),(.368,-.03),(.368,.03),(.36,.082),(.33,.105),(.27,.115),(.215,.10),(.20,.075),(.235,.08),(.30,.088),(.335,0),(.30,-.088),(.235,-.08),(.20,-.075)]; ax=V(-.25,-.80,.55); ax/=np.linalg.norm(ax); c=V(.55,.42,.355); K.rev('tyre','rubber',c,tp,ax,40)
    F=frame(ax); d=F[:,2] if F[2,2]>0 else -F[:,2]; m=c+d*.285; K.tube('rope','rope',[m+d*math.cos(t)*.115+ax*math.sin(t)*.15 for t in np.linspace(0,2*pi,12)[:-1]],.013,5,True,uvk=4); K.tube('rope','rope',[m+d*.115,m+d*.20+V(.05,.08,-.02),V(c[0]+.32,c[1]+.40,.16),V(c[0]+.42,c[1]+.20,.013),V(c[0]+.55,c[1]-.05,.013)],.013,5,uvk=4)
    K.box('chock','wood',c+V(.05,.30,-.29),(.5,.12,.13),E(0,0,.3))
