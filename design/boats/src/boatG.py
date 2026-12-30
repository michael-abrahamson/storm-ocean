"""Boat G: our own 24 m steel stern trawler, a Blender model made by this script. Saves work/G.blend."""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np
import paint as P,kit as Kt,mats as Mt
sys.path.insert(0,R+'gear/src'); import pieces as G2
PP=[]; reset(); s=bpy.context.scene; V=Kt.V
exec(open(__file__.replace('\\','/').rsplit('/',1)[0]+'/lines_G.py').read())   # the hull lines: B2, sheer, zb, xst, hull(t,z)
K=Kt.Kit(); HULLC=(.020,.052,.070); WH=(.62,.60,.54); RD=(.20,.030,.022)
dz=lambda x:sheer(x)-BUL   # deck height
# ---------- hull skin with real freeing ports
T=np.r_[(.7*(np.linspace(0,1,9)[:-1]**2))/24,np.linspace(.7/24,.55,54)[:-1],np.linspace(.55,1,64)]; nq=34; Q=np.linspace(0,1,nq)**.8
PORTS=[(-.7,.3),(1.1,2.1),(2.9,3.9),(4.7,5.6)]
def xt(t): return XA+t*(XF-XA)
pt=sorted({round((x-XA)/(XF-XA),6) for a in PORTS for x in a}); T=np.array(sorted(set([t for t in T if min(abs(t-p) for p in pt)>.004])|set(pt)))
def rows(t):
    zs=sheer(xt(t)); zd_=zs-BUL; lo=zb(t); z=lo+(zd_-lo)*Q; return np.r_[z,zd_+.06,zd_+.34,zd_+.62,zd_+.86,zs]
def isport(i,j): m=xt((T[i]+T[i+1])/2); return j==nq and any(a<m<b for a,b in PORTS)
G_=np.array([[hull(t,z) for z in rows(t)] for t in T]); nr=G_.shape[1]
for sd in(-1,1):
    v=G_.copy(); v[...,1]*=sd; f=[]
    for i in range(len(T)-1):
        for j in range(nr-1):
            if isport(i,j): continue
            q=[i*nr+j,(i+1)*nr+j,(i+1)*nr+j+1,i*nr+j+1]; f.append(q if sd<0 else q[::-1])
    K.add('hull','hull',v.reshape(-1,3),f,None,True)
    # inner bulwark skin, frames and port rims
    I_=v[:,nq-1:].copy(); I_[...,1]-=sd*.07; I_[...,1]=np.where(np.abs(v[:,nq-1:,1])<.07,0,I_[...,1]); n2=I_.shape[1]; f=[]
    for i in range(len(T)-1):
        for j in range(n2-1):
            if isport(i,j+nq-1): continue
            q=[i*n2+j,(i+1)*n2+j,(i+1)*n2+j+1,i*n2+j+1]; f.append(q[::-1] if sd<0 else q)
    K.add('bulwark','white',I_.reshape(-1,3),f,None,True)
    for a,b in PORTS:
        ia,ib=[int(np.argmin(abs(xt(T)-x))) for x in(a,b)]; r=[v[i,nq] for i in range(ia,ib+1)]+[v[i,nq+1] for i in range(ib,ia-1,-1)]; K.tube('freeing_ports','hull2',np.array(r)-(0,sd*.035,0),.042,6,True)
        for q in(.33,.66): p=v[int(ia+(ib-ia)*q),nq]; K.cyl('freeing_ports','steel',p+(0,-sd*.03,-.02),p+(0,-sd*.03,.30),.012,6)
    rail=v[:,-1]-np.array([0,sd*.03,0]); K.tube('cap_rail','rail',rail[::2],.075,10)
    # rub strakes: heavy half pipes, as on the old stern photos
    for h,r in((BUL+.10,.085),(BUL+.95,.07)):
        q=[hull(t,sheer(xt(t))-h)*V(1,sd,1) for t in T if xt(t)<(9.6 if h<1.5 else 6.5)]; K.tube('rub_strakes','rail',np.array(q)[::2],r,8)
    for x in np.arange(PX1+.2,7.2,.62):
        if any(a-.05<x<b+.05 for a,b in PORTS): continue
        t=(x-XA)/(XF-XA); a=hull(t,dz(x)+.02); b=hull(t,sheer(x)-.06); 
        K.add('bulwark','white',[a*V(1,sd,1)+(o,-sd*.07,0) for o in(-.008,.008)]+[a*V(1,sd,1)+(o,-sd*.34,0) for o in(-.008,.008)]+[b*V(1,sd,1)+(o,-sd*.13,0) for o in(-.008,.008)]+[b*V(1,sd,1)+(o,-sd*.07,0) for o in(-.008,.008)],[[0,2,4,6],[1,7,5,3],[2,3,5,4]])
# transom
a=G_[0]; n=len(a); w=9; v=[]; f=[]
for p in a:
    for k in range(w): u=-1+2*k/(w-1); v.append((p[0]-.10*(1-u*u),p[1]*u,p[2]))
K.add('transom','hull',v,[[i*w+k,(i+1)*w+k,(i+1)*w+k+1,i*w+k+1][::-1] for i in range(n-1) for k in range(w-1)],None,True)
K.tube('rub_strakes','rail',[(a[nq-1][0]-.10*(1-u*u),a[nq-1][1]*u,a[nq-1][2]-.10) for u in np.linspace(-1,1,17)],.085,8)
# raised after house over the full width (the white part of the Girvan boat), with its own deck on top
tp=[t for t in T if xt(t)<=PX1+1e-6]; tp.append((PX1-XA)/(XF-XA)); tp=sorted(set(tp)); nv_=7
def poop(t,v_): p=hull(t,sheer(xt(t))); z=p[2]+(PZ-p[2])*v_; return V(p[0]+.05*v_*max(0,1-t*18),p[1]*(1-.035*v_),z)
for sd in(-1,1):
    v=[poop(t,k/(nv_-1))*V(1,sd,1) for t in tp for k in range(nv_)]; q=[[i*nv_+k,(i+1)*nv_+k,(i+1)*nv_+k+1,i*nv_+k+1] for i in range(len(tp)-1) for k in range(nv_-1)]; K.add('after_house','white',v,q if sd<0 else [c[::-1] for c in q],None,True)
    K.tube('cap_rail','rail',[poop(t,1)*V(1,sd,1) for t in tp][::2],.06,10)
    for x in(-3.0,-4.9,-6.8): 
        p=poop((x-XA)/(XF-XA),.55); PP.append((p*V(1,sd,1),(0,sd,.1)))
v=[(poop(0,k/(nv_-1))[0]-.10*(1-u*u),poop(0,k/(nv_-1))[1]*u,poop(0,k/(nv_-1))[2]) for k in range(nv_) for u in np.linspace(-1,1,9)]; K.add('after_house','white',v,[[i*9+k,(i+1)*9+k,(i+1)*9+k+1,i*9+k+1][::-1] for i in range(nv_-1) for k in range(8)],None,True)
e=poop(0,1); K.tube('cap_rail','rail',[(e[0]-.10*(1-u*u),e[1]*u,e[2]) for u in np.linspace(-1,1,17)],.06,10); PP+=[(V(e[0]-.09,y,PZ-.55),(-1,0,0)) for y in(-1.5,1.5)]
v=[]; 
for t in tp:
    p=poop(t,1)
    for k in range(15): u=-1+2*k/14; v.append((p[0],p[1]*u,p[2]+.05*(1-u*u)))
K.add('after_deck','deck',v,[[i*15+k,(i+1)*15+k,(i+1)*15+k+1,i*15+k+1] for i in range(len(tp)-1) for k in range(14)],None,True)
e=poop(tp[-1],1); K.add('after_house','white',[(e[0],-e[1],e[2]),(e[0],e[1],e[2]),(e[0],e[1]+.09,sheer(PX1)),(e[0],e[1]+.09,sheer(PX1)-BUL),(e[0],-e[1]-.09,sheer(PX1)-BUL),(e[0],-e[1]-.09,sheer(PX1))],[[0,5,4,3,2,1]])
for sd in(-1,1):   # scupper pipes of the after deck
    for x in(-2.45,-5.35,-8.05,-10.75): p=poop((x-XA)/(XF-XA),.90)*V(1,sd,1); K.cyl('scuppers','steel',p-V(0,sd*.05,0),p+V(0,sd*.07,-.03),.045,10)
# deck with camber
ts=[t for t in T if PX1-.3<xt(t)<11.3]; w=15; v=[]
for t in ts:
    p=hull(t,dz(xt(t)))
    for k in range(w): u=-1+2*k/(w-1); v.append((p[0],(p[1]-.02)*u,p[2]+.07*(1-u*u)))
K.add('deck','deck',v,[[i*w+k,(i+1)*w+k,(i+1)*w+k+1,i*w+k+1] for i in range(len(ts)-1) for k in range(w-1)],None,True)
# whaleback: raised, rounded fore deck joining the bulwark top
WX=6.6; ts=[t for t in T if xt(t)>=WX-.05]; w=17; v=[]
for t in ts:
    p=hull(t,sheer(xt(t)))
    for k in range(w): u=-1+2*k/(w-1); v.append((p[0],(p[1]-.02)*u,p[2]+.02+.26*(1-abs(u)**2.4)*min(1,p[1]/1.2)))
q=[[i*w+k,(i+1)*w+k,(i+1)*w+k+1,i*w+k+1] for i in range(len(ts)-1) for k in range(w-1)]; K.add('whaleback','deck',v,q,None,True)
p0=hull(ts[0],sheer(WX)); b0=v[:w]; bv=b0+[(x,y,dz(WX)) for x,y,z in b0]; K.add('whaleback','white',bv,[[k,k+1,w+k+1,w+k] for k in range(w-1)])
K.box('doors','grey',(WX-.05,1.75,dz(WX)+.72),(.05,.62,1.25),None,.02)
# ---------- keel, skeg, propeller, rudder
def bar(part,mat,pts,th): # vertical plate with outline pts (x,z)
    p=np.array(pts,float); n=len(p); v=[(x,y,z) for y in(-th/2,th/2) for x,z in p]; K.add(part,mat,v,[list(range(n)),[i+n for i in range(n)][::-1]]+[[i,i+n,(i+1)%n+n,(i+1)%n][::-1] for i in range(n)])
xk=np.linspace(-8.4,8.3,40); bot=[-3.02-.018*(x+8.4)*(x<0)-.15*(x>=0) for x in xk]; topk=[zb((x-XA)/(XF-XA))+.12 for x in xk]
bar('keel','hull',[(x,z) for x,z in zip(xk,bot)]+[(x,z) for x,z in zip(xk[::-1],topk[::-1])],.26)
bar('keel','hull',[(-11.35,-3.06),(-8.3,-3.0),(-8.3,-2.80),(-11.35,-2.92)],.20)   # sole piece under the propeller
K.tube('keel','hull',[(-9.3,0,-1.83),(-7.6,0,-1.83),(-6.6,0,-1.83)],[.17,.27,.12],14)
c=V(-9.72,0,-1.83); K.rev('propeller','brass',c,[(0,-.34),(.10,-.28),(.17,-.1),(.17,.17),(.12,.20)],(1,0,0),20); K.cyl('propeller_shaft','steel',c,c+V(.6,0,0),.07,14)
for b in range(4):
    a0=b*math.pi/2+.4
    def bl(u,v_,a0=a0):
        r=.14+.84*u; ch=.62*math.sin(math.pi*(.14+.80*u))**.7*(1 if u<.99 else .4); pit=math.atan2(.95,2*math.pi*max(r,.2))*1.; q=(v_-.5)*ch; sk=.22*u*u; ang=a0+q*math.cos(pit)/r+sk; return c+V(-q*math.sin(pit)*1.+.05*u,r*math.cos(ang),r*math.sin(ang))
    K.grid('propeller','brass',bl,14,9); K.grid('propeller','brass',lambda u,v_,bl=bl:bl(u,v_)+V(.022*(1-u)+.004,0,0),14,9,flip=True)
def rud(u,v_): # foil section
    z=-2.86+2.0*v_; ch=1.12+.06*v_; a=2*math.pi*u; x=.5+.5*math.cos(a); th=.62*(.2969*math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1015*x**4)*.9; return V(-10.38-ch*x,th*ch*(1 if a<math.pi else -1),z)
K.rev('nozzle','hull',c,[(1.01,-.42),(1.00,-.1),(1.03,.15),(1.12,.44),(1.17,.45),(1.18,.36),(1.15,-.1),(1.06,-.44),(1.01,-.42)],(1,0,0),48)
for sd in(-1,1): bar_=[(-9.95,-1.0),(-9.3,-1.0),(-9.3,-.60),(-9.95,-.45)]; K.box('nozzle','hull',(-9.7,sd*.55,-.72),(.55,.07,.55),np.array(Matrix.Rotation(sd*.45,3,'X')))
K.box('nozzle','hull',(-9.62,0,-2.95),(.7,.24,.16)); K.box('nozzle','hull',(-9.62,0,-.62),(.7,.10,.36))
K.grid('rudder','hull',rud,41,8); K.add('rudder','hull',[rud(i/40,1) for i in range(40)],[list(range(40))]); K.add('rudder','hull',[rud(i/40,0) for i in range(40)],[list(range(40))[::-1]]); K.cyl('rudder','steel',(-10.66,0,-3.0),(-10.66,0,-.3),.075,14)
for sd in(-1,1): # bilge keels and zinc anodes
    q=[hull(t,zb(t)+.42)*V(1,sd,1) for t in T if -5.5<xt(t)<4]; q=np.array(q)[::3]; K.add('bilge_keels','hull',np.r_[q,q+V(0,sd*.24,-.20)],[[i,i+1,i+1+len(q),i+len(q)] for i in range(len(q)-1)]+[[i,i+len(q),i+1+len(q),i+1] for i in range(len(q)-1)])
    for x in(-7.6,-6.4): p=hull((x-XA)/(XF-XA),-.9 if x<-7 else -1.2)*V(1,sd,1); K.box('anodes','steel',p,(.34,.07,.12))
# ---------- houses: plates with real window holes
def wall(part,mat,a,b,h,wins,th=.06,lean=(0,0,0),glass=True,wip=False,seal=.028):
    """a,b: bottom corners seen from outside, left to right. h height. wins: (from,to,low,high) in metres along the wall"""
    a,b=np.array(a,float),np.array(b,float); L=np.linalg.norm(b-a); d=(b-a)/L; up=V(0,0,h)+np.array(lean,float); H=np.linalg.norm(up); up/=H; nn=np.cross(d,up); X=sorted({0,L,*[q for w_ in wins for q in w_[:2]]}); Z=sorted({0,H,*[q for w_ in wins for q in w_[2:4]]})
    at=lambda x,z,o=0.:a+d*x+up*z+nn*o; hole=lambda x,z:any(w_[0]<x<w_[1] and w_[2]<z<w_[3] for w_ in wins)
    for o,fl in((0,False),(-th,True)):
        v=[at(x,z,o) for x in X for z in Z]; nz_=len(Z); f=[]
        for i in range(len(X)-1):
            for j in range(nz_-1):
                if not hole((X[i]+X[i+1])/2,(Z[j]+Z[j+1])/2): q=[i*nz_+j,(i+1)*nz_+j,(i+1)*nz_+j+1,i*nz_+j+1]; f.append(q[::-1] if fl else q)
        K.add(part,mat if not fl else 'ceil',v,f)
    for w0,w1,z0,z1 in wins:
        c_=[(w0,z0),(w1,z0),(w1,z1),(w0,z1)]; v=[at(*q,o) for q in c_ for o in(0,-th)]; K.add(part,mat,v,[[2*i,2*i+1,(2*i+3)%8,(2*i+2)%8] for i in range(4)])
        if glass:
            K.add('glass','glass',[at(*q,-th*.5) for q in c_],[[0,1,2,3]]); r=.09; R_=[]
            for (cx,cz,a0) in((w1-r,z0+r,-90),(w1-r,z1-r,0),(w0+r,z1-r,90),(w0+r,z0+r,180)):
                for k in range(5): q=math.radians(a0+k*22.5); R_.append(at(cx+r*math.cos(q),cz+r*math.sin(q),.004))
            K.tube('window_seals','rubber',R_,seal,6,True)
            if wip: Kt.windowwiper(K,at((w0+w1)/2,z0),at((w0+w1)/2,z1),nn,min(.55,(w1-w0)*.8),.5)
    return at
HX0,HX1,HY=-6.6,-1.9,2.2; z1=PZ+.03; z2=z1+2.92
WB,WF=-6.3,-2.2; WY=2.12; wh=z2-z1; sl=1.50; sh=2.44
def ws(L,n,m=.16,g=.13): w=(L-2*m-g*(n-1))/n; return [(m+i*(w+g),m+i*(w+g)+w,sl,sh) for i in range(n)]
FL=.42 # windows lean out at the top
wall('wheelhouse','white',(WB,-WY,z1),(WF-.75,-WY,z1),wh,ws(WF-.75-WB,4),wip=False)
wall('wheelhouse','white',(WF-.75,WY,z1),(WB,WY,z1),wh,ws(WF-.75-WB,4))
wall('wheelhouse','white',(WB,WY,z1),(WB,-WY,z1),wh,[(.35,1.15,sl,sh),(3.1,3.9,sl,sh)])
f0,f1=V(WF-.75,-WY,z1),V(WF,-1.25,z1); u0,u1=V(WF-.75,-WY,z2),V(WF+FL,-1.25,z2)
# front: three planes, top edge pushed forward
def quadwall(a,b,at_,bt,wins,wip=True):
    """plate between bottom a-b and top at_-bt"""
    a,b,at_,bt=[np.array(q,float) for q in(a,b,at_,bt)]; ip=lambda u,v_,o=0.:(a*(1-u)+b*u)*(1-v_)+(at_*(1-u)+bt*u)*v_+nn*o; nn=np.cross(b-a,at_-a); nn/=np.linalg.norm(nn)
    U=sorted({0,1,*[q for w_ in wins for q in w_[:2]]}); Z=sorted({0,1,*[q for w_ in wins for q in w_[2:4]]}); hole=lambda x,z:any(w_[0]<x<w_[1] and w_[2]<z<w_[3] for w_ in wins)
    for o,fl in((0,False),(-.06,True)):
        nz_=len(Z); v=[ip(x,z,o) for x in U for z in Z]; f=[]
        for i in range(len(U)-1):
            for j in range(nz_-1):
                if not hole((U[i]+U[i+1])/2,(Z[j]+Z[j+1])/2): q=[i*nz_+j,(i+1)*nz_+j,(i+1)*nz_+j+1,i*nz_+j+1]; f.append(q[::-1] if fl else q)
        K.add('wheelhouse','white' if not fl else 'ceil',v,f)
    for w0,w1,z0_,z1_ in wins:
        c_=[(w0,z0_),(w1,z0_),(w1,z1_),(w0,z1_)]; v=[ip(*q,o) for q in c_ for o in(0,-.06)]; K.add('wheelhouse','white',v,[[2*i,2*i+1,(2*i+3)%8,(2*i+2)%8] for i in range(4)]); K.add('glass','glass',[ip(*q,-.03) for q in c_],[[0,1,2,3]])
        c3=[ip(*q,.004) for q in c_]; r_=[]
        for i in range(4):
            p,q,pr=c3[i],c3[(i+1)%4],c3[i-1]
            for k in range(4): m=k/3; A=p+(pr-p)/np.linalg.norm(pr-p)*.09; B=p+(q-p)/np.linalg.norm(q-p)*.09; r_.append((A*(1-m)+B*m)*(1-.35*math.sin(math.pi*m))+p*.35*math.sin(math.pi*m))
        K.tube('window_seals','rubber',r_,.028,6,True)
        if wip: Kt.windowwiper(K,ip((w0+w1)/2,z0_),ip((w0+w1)/2,z1_),nn,.52,.55)
va,vb=sl/wh,sh/wh
quadwall(f0,f1,u0,u1,[(.12,.88,va,vb)]); quadwall(f1,f1*V(1,-1,1),u1,u1*V(1,-1,1),[(.035,.31,va,vb),(.362,.638,va,vb),(.69,.965,va,vb)]); quadwall(f1*V(1,-1,1),f0*V(1,-1,1),u1*V(1,-1,1),u0*V(1,-1,1),[(.12,.88,va,vb)])
# decks and roofs of the houses, with a visor
def slab(part,mat,out,z,th):
    n=len(out); v=[(x,y,z) for x,y in out]+[(x,y,z+th) for x,y in out]; K.add(part,mat,v,[list(range(n))[::-1],[i+n for i in range(n)]]+[[i,(i+1)%n,(i+1)%n+n,i+n] for i in range(n)])
ro=[(WB-.55,-WY-.22),(WF-.55,-WY-.22),(WF+FL+.42,-1.35),(WF+FL+.42,1.35),(WF-.55,WY+.22),(WB-.55,WY+.22)]; slab('wheelhouse_roof','roof',ro,z2,.10)
rr=ro+[ro[0]]; K.tube('wheelhouse_roof','roof',[(x,y,z2+.10) for x,y in ro],.045,8,True)
for i in range(6): # sloped band above the windows
    (x0,y0),(x1_,y1)=ro[i],ro[(i+1)%6]; c0=V(x0,y0,z2+.02); c1=V(x1_,y1,z2+.02); s0=V(WB+.9+(x0-WB-.9)*.86,y0*.90,z2+.42); s1=V(WB+.9+(x1_-WB-.9)*.86,y1*.90,z2+.42); K.add('wheelhouse_roof','roof',[c0,c1,s1,s0],[[0,1,2,3]])
top_=[(WB+.9+(x-WB-.9)*.86,y*.90) for x,y in ro]; slab('wheelhouse_roof','roof',top_,z2+.38,.05); RT=z2+.43
def door(c,out,w=.68,h=1.72,mat='grey'):
    F=np.stack([np.cross(V(0,0,1),out),np.array(out,float),V(0,0,1)],1); c=np.array(c,float); K.box('doors',mat,c+F@V(0,.03,h/2),(w,.05,h),F,.02); K.tube('doors','rubber',[c+F@V(x,.02,z) for x,z in((-w/2-.03,.0),(w/2+.03,.0),(w/2+.03,h+.03),(-w/2-.03,h+.03))],.025,6,True)
    for z in(.3,.86,1.42): K.box('doors','steel',c+F@V(w/2-.03,.075,z),(.16,.035,.035),F); K.box('doors','steel',c+F@V(-w/2,.05,z),(.10,.05,.07),F)
    K.rev('doors','steel',c+F@V(0,.05,1.32),[(.0,0),(.13,0),(.15,.02),(.13,.035),(.115,.03)],out,20); K.rev('doors','black',c+F@V(0,.062,1.32),[(0,.0),(.115,.0)],out,20)
door((WB,0,z1+.04),(-1,0,0),.68,1.85); [door((PX1+.02,y,dz(PX1)+.12),(1,0,0),.68,1.72) for y in(-1.6,1.6)]; K.tube('ventilators','white2',[(PX1+.25,0,dz(-1)+.1),(PX1+.25,0,dz(-1)+1.3),(PX1+.35,0,dz(-1)+1.5),(PX1+.6,0,dz(-1)+1.5)],[.13,.13,.15,.18],16)
# portholes in the hull and in the lower house
def port(p,n_,r=.17): K.rev('portholes','steel',p,[(r*.0,.012),(r,.012)],n_,20); K.rev('portholes','rail',p,[(r,.0),(r+.05,.0),(r+.05,.03),(r,.035),(r-.02,.01)],n_,20); K.rev('portholes','black',p,[(0,.016),(r,.016)],n_,20)
PH=[-9.2,-7.4,-5.6,6.9,8.3]
for p,n_ in PP: port(p,n_,.15)
for sd in(-1,1):
    for x in PH:
        z=dz(x)-.25 if x>0 else .95; t=(x-XA)/(XF-XA); p=hull(t,z); e=hull(t+.004,z)-p; u=hull(t,z+.05)-p; n_=np.cross(e,u); n_=n_/np.linalg.norm(n_); n_=n_ if n_[1]>0 else -n_; port(p*V(1,sd,1),n_*V(1,sd,1))
# ---------- rails, ladders
def rails(path,h=1.0,n=3,post=1.1,mat='white2',r=.021):
    p=np.array(path,float); 
    for k in range(1,n+1): K.tube('rails',mat,p+V(0,0,h*k/n),r if k<n else r*1.25,8)
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    for q in np.linspace(0,d[-1],max(2,int(d[-1]/post)+1)): b=V(*[np.interp(q,d,p[:,i]) for i in range(3)]); K.cyl('rails',mat,b,b+V(0,0,h),r,8)
bw=[hull(t,sheer(xt(t))) for t in T if 6.7<xt(t)<11.6]; 
P_=[(q[0],-q[1]+.12,q[2]+.06) for q in bw]+[(hull(1,sheer(12))[0]-.12,0,sheer(12)+.06)]+[(q[0],q[1]-.12,q[2]+.06) for q in bw[::-1]]; rails(P_[::3]+[P_[-1]],.95,3,1.25)
for sd in(-1,1):
    q=[hull(t,sheer(xt(t)))*V(1,sd,1)-V(0,sd*.03,0) for t in T if PX1+.1<xt(t)<6.4]; rails(q[::4]+[q[-1]],.55,2,1.4); rails([(WB+.2,sd*1.72,RT),(WF-.4,sd*1.72,RT)],.75,2,1.2)
    q=[poop(t,1)*V(1,sd,1)-V(0,sd*.05,0) for t in tp if xt(t)<-8.9]; rails(q[::3]+[q[-1]],1.0,3,.8,'boot',.03); q=[poop(t,1)*V(1,sd,1)-V(0,sd*.05,0) for t in tp if xt(t)>-8.9]; rails(q[::4]+[q[-1]],.95,3,1.2)
e=poop(0,1); rails([(e[0]+.03-.10*(1-u*u),(e[1]-.02)*u,PZ+.03) for u in np.linspace(-1,1,9)],1.0,3,.8,'boot',.03); rails([(PX1-.06,-3.3,PZ+.04),(PX1-.06,3.3,PZ+.04)],.95,3,1.1)
for y in(2.55,2.95): K.cyl('rails','white2',(PX1+.10,y,dz(0)),(PX1+.10,y,PZ+.95),.022,8)
for i in range(8): z=dz(0)+.3+i*.3; K.cyl('rails','white2',(PX1+.10,2.55,z),(PX1+.10,2.95,z),.016,8) if z<PZ else None
# ---------- mast, radar, aerials, funnel
MX=3.9; top=11.6; GX=-7.35; gz=8.35   # fore mast; portal behind the wheelhouse
zd=dz(MX)
for sd in(-1,1): K.tube('mast','mast',[(MX,sd*1.05,zd),(MX,sd*.62,zd+4.6),(MX,sd*.30,zd+6.6)],[.13,.11,.09],14)
K.box('mast','mast',(MX,0,zd+4.6),(.16,1.5,.16)); K.box('mast','mast',(MX,0,zd+6.6),(.34,1.7,.12)); K.tube('mast','mast',[(MX,0,zd+6.6),(MX,0,top)],[.075,.045],12); K.cyl('mast','mast',(MX,-.5,top-.9),(MX,.5,top-.9),.025,8)
for i in range(16): z=zd+.5+i*.32; y=1.05-(z-zd)*.43/4.6; K.cyl('mast','mast',(MX+.12,-y-.02,z),(MX+.12,-y+.34,z),.014,6)
K.cyl('mast','mast',(MX+.12,-.71,zd+.3),(MX+.12,-.28,zd+5.5),.018,6)
K.tube('boom','mast',[(MX-.15,0,zd+1.5),(MX-2.2,.15,zd+4.4),(MX-3.7,.25,zd+6.3)],[.10,.10,.06],12); K.tube('rigging','wire',Kt.cat((MX,0,zd+6.6),(MX-3.65,.25,zd+6.35),.05),.012,6); K.rev('blocks','steel',(MX-3.65,.25,zd+6.02),[(.02,-.05),(.14,-.05),(.10,0),(.14,.05),(.02,.05)],(0,1,0),18); K.tube('rigging','wire',Kt.cat((MX-3.65,.25,zd+5.9),(MX-3.0,.8,dz(1)+1.0),.12),.012,6)
def radar(p,L,a): p=np.array(p,float); K.rev('radar','white2',p,[(0,0),(.17,0),(.19,.05),(.16,.24),(.06,.30),(0,.30)],(0,0,1),20); K.box('radar','white2',p+V(0,0,.36),(L,.10,.12),np.array(Matrix.Rotation(a,3,'Z')),.03)
# portal: thick plated legs leaning in, a rail platform, radome, whip aerials, as on the Girvan boat
for sd in(-1,1):
    def leg(u,v_,sd=sd):
        z=PZ+(gz-PZ)*v_; c=V(GX+.35*(1-v_),sd*(2.75-1.0*max(0,v_-.25)/.75*(1 if v_>.25 else 0)),z); a=2*math.pi*u+math.pi/4; w_=.44-.14*v_; q=1/max(abs(math.cos(a)),abs(math.sin(a))); return c+V(w_*.75*math.cos(a)*q,.62*w_*math.sin(a)*q*sd,0)
    K.grid('gantry','gantry',leg,33,17,smooth=False,flip=sd<0); K.box('gantry','boot',(GX+.05,sd*2.02,PZ+3.3),(.42,.30,.8),np.array(Matrix.Rotation(sd*.27,3,'X')),.03)
K.box('gantry','boot',(GX,0,gz),(.50,3.9,.32),None,.04); K.box('gantry','boot',(GX,0,gz+.95),(.06,3.4,.05)); rails([(GX-.45,-1.8,gz+.16),(GX-.45,1.8,gz+.16)],1.0,3,.9,'boot',.028); rails([(GX+.45,-1.8,gz+.16),(GX+.45,1.8,gz+.16)],1.0,3,.9,'boot',.028); K.box('gantry','boot',(GX,0,gz+.17),(.95,3.7,.05))
K.rev('radar','white2',(GX,1.45,gz+.2),[(.12,0),(.12,.55),(.33,.65),(.37,.90),(.36,1.15),(.24,1.40),(0,1.48)],(0,0,1),28); K.tube('aerials','boot',[(GX,-1.5,gz+.2),(GX,-1.5,gz+2.0)],.035,8); K.rev('aerials','boot',(GX,-1.5,gz+2.0),[(0,0),(.25,.02),(.25,.06),(0,.08)],(0,0,1),18)
K.tube('mast','white2',[(GX,0,gz+.2),(GX,0,gz+2.9)],[.075,.05],12); K.rev('radar','white2',(GX,0,gz+2.9),[(.05,0),(.18,.06),(.19,.24),(.10,.36),(0,.38)],(0,0,1),18); K.cyl('mast','white2',(GX,-.7,gz+2.2),(GX,.7,gz+2.2),.03,8)
for y in(-.65,.65): K.tube('aerials','white2',[(GX,y,gz+2.2),(GX,y,gz+3.9)],[.012,.005],6)
radar((WF-.9,0,RT+.55),1.9,1.1); K.tube('radar','white2',[(WF-.9,0,RT),(WF-.9,0,RT+.55)],[.12,.09],12); radar((WB+1.0,-.9,RT),1.3,.5); K.rev('radar','white2',(WB+1.1,1.0,RT),[(.10,0),(.10,.15),(.22,.22),(.24,.40),(.16,.55),(0,.60)],(0,0,1),22)
for x,y,h in((WF-.6,1.3,2.2),(WF-.6,-1.35,2.6),(WB+.4,-1.5,3.2)): K.tube('aerials','white2',[(x,y,RT),(x-.02,y,RT+h*.5),(x-.12,y,RT+h)],[.018,.012,.005],6); K.cyl('aerials','steel',(x,y,RT),(x,y,RT+.22),.03,8)
K.tube('funnel','boot',[(WB-.35,-1.55,z1),(WB-.35,-1.55,z1+3.2),(WB-.45,-1.55,z1+3.55),(WB-.75,-1.55,z1+3.75)],.15,16); K.tube('funnel','boot',[(WB-.35,-1.55,z1),(WB-.35,-1.55,z1+1.9)],.21,16); K.tube('funnel','white2',[(WB-.45,1.55,z1),(WB-.45,1.55,z1+.9),(WB-.55,1.55,z1+1.12),(WB-.8,1.55,z1+1.15)],[.16,.16,.18,.22],16)
# split net drums on the after deck: 2 m flanges
def put(fn,loc,yaw,name):
    """build a deck gear piece and set it down on the boat, turned by yaw"""
    k=Kt.Kit(); fn(k); Rz=np.array(Matrix.Rotation(yaw,3,'Z'))
    for (part,mat,sm),(v,f,uv,n) in k.d.items():
        q=K.d.setdefault((part if part in('net','net end') else name+' '+part,mat,sm),[[],[],[],0]); v=np.concatenate(v)@Rz.T+np.array(loc,float); q[0].append(v); q[1]+=[[i+q[3] for i in g_] for g_ in f]; q[2].append(np.concatenate(uv)); q[3]+=n
for y in(-1.06,1.06): put(lambda k,y=y:G2.net_drum(k,1.22,False,y<0,1,int(y>0)*3),(-9.35,y,PZ+.05),-math.pi/2,'net drum')
K.cyl('net_drum','steel',(-9.35,-2.2,PZ+1.27),(-9.35,2.2,PZ+1.27),.06,14)
for y in(-2.12,0,2.12):
    G2.prism(K,'net_drum','flange',[(-.40,.05),(.40,.05),(.15,1.27),(.09,1.37),(-.09,1.37),(-.15,1.27)],(-9.35,y,PZ),(1,0,0),(0,0,1),.11); K.box('net_drum','rusty',(-9.35,y,PZ+.05),(1.0,.24,.05)); K.rev('net_drum','rusty',(-9.35,y,PZ+1.27),[(.06,-.08),(.12,-.08),(.12,.08),(.06,.08)],(0,1,0),18)
K.rev('floats','redpaint',(-10.9,-1.0,PZ+.42),[(0,-.33),(.2,-.26),(.33,0),(.26,.2),(.08,.36),(.05,.44),(0,.44)],(0,0,1),24); K.rev('floats','float',(-10.8,1.7,PZ+.38),[(0,-.3),(.18,-.24),(.3,0),(.24,.18),(.07,.33),(0,.4)],(.2,.1,1),24)
for sd in(-1,1): # trawl doors on gallows at the stern quarters; warps run from the winch over the portal blocks
    gx=-11.55; K.tube('gallows','gantry',[(gx,sd*2.75,PZ),(gx,sd*2.85,PZ+1.9),(gx-.25,sd*2.85,PZ+2.25),(gx-.85,sd*2.80,PZ+2.3)],[.12,.11,.10,.09],14); K.tube('gallows','gantry',[(gx+1.0,sd*2.75,PZ),(gx,sd*2.85,PZ+1.7)],.06,10)
    K.rev('blocks','steel',(gx-.80,sd*2.8,PZ+1.95),[(.02,-.07),(.20,-.07),(.15,0),(.20,.07),(.02,.07)],(0,1,0),24); K.box('blocks','yellow',(gx-.80,sd*2.8,PZ+2.12),(.12,.20,.5))
    c=V(-12.42,sd*2.45,3.35); K.box('trawl_doors','gear',c,(.06,1.45,1.95),None,.02); K.box('trawl_doors','steel',c-V(0,0,1.0),(.13,1.52,.13))
    for z in(-.62,0,.62): K.box('trawl_doors','gear',c+V(-.05,0,z),(.07,1.38,.08))
    K.tube('trawl_doors','wire',[c+V(-.05,.5,.75),c+V(-.30,0,.92),c+V(-.05,-.5,.75)],.024,6); K.tube('warps','wire',[c+V(-.25,0,.95),(gx-.88,sd*2.8,PZ+1.78)],.014,6)
    K.rev('blocks','steel',(GX,sd*2.45,PZ+2.55),[(.02,-.06),(.17,-.06),(.13,0),(.17,.06),(.02,.06)],(0,1,0),20); K.tube('warps','wire',Kt.cat((gx-.75,sd*2.8,PZ+2.14),(GX,sd*2.45,PZ+2.71),.06,10),.014,6); sv=V(PX1+.22,sd*2.45,PZ+.30); K.rev('blocks','steel',sv,[(.02,-.06),(.17,-.06),(.13,0),(.17,.06),(.02,.06)],(0,1,0),20); [K.box('blocks','yellow',sv+V(-.16,q,-.10),(.42,.02,.24)) for q in(-.08,.08)]; K.tube('warps','wire',Kt.cat((GX,sd*2.45,PZ+2.71),sv+V(0,0,.14),.10,22),.014,6); K.tube('warps','wire',[sv+V(0,0,.14),sv+V(.10,0,.10),sv+V(.14,0,0),(.62,sd*1.0,dz(.7)+1.20)],.014,6)
WX_=.75
put(lambda k:G2.winch_b(k,False),(WX_,0,dz(WX_)+.07),math.pi/2,'winch')
# hatch, sorting table, boxes, ropes, bollards, anchor, lifraft
K.box('hatch','gear',(2.6,0,dz(2.6)+.28),(1.9,1.9,.5),None,.03); K.box('hatch','gear',(2.6,0,dz(2.6)+.57),(2.0,2.0,.08),None,.02)
for a in(-1,1):
    for b in(-1,1): K.cyl('hatch','steel',(2.6+a*.92,b*.75,dz(2.6)+.58),(2.6+a*.92,b*.75,dz(2.6)+.68),.04,8)
g=np.random.default_rng(3)
for i,(x,y,k_) in enumerate([(4.3,-2.3,3),(5.15,-2.15,2),(4.4,2.3,3),(-.75,-2.75,2)]):
    for j in range(k_): G2.fishbox(K,(x+g.normal()*.02,y+g.normal()*.015,dz(x)+.05+.275*j),('boxblue','boxgrey')[(i+j)%2],np.array(Matrix.Rotation(g.normal()*.05,3,'Z')))
Kt.netpile(K,(5.5,.2,dz(5.5)+.05),.8,1.2,.6,5); Kt.coil(K,(2.6,-2.4,dz(2.6)+.05),.40,7,3,'rope',.022,1); Kt.coil(K,(-10.7,.4,PZ+.06),.42,7,3,'rope2',.022,4); Kt.coil(K,(2.4,2.5,dz(2.4)+.05),.36,6,3,'rope2',.02,6)
wz=lambda x,y:sheer(x)+.28
Kt.coil(K,(8.4,-1.1,wz(8.4,0)-.02),.36,6,3,'rope',.02,2)
for sd in(-1,1):
    for x,z in((9.7,sheer(9.7)+.16),(7.6,sheer(7.6)+.14)):
        y=sd*(hull((x-XA)/(XF-XA),sheer(x))[1]-.55)
        for dx in(-.17,.17): K.rev('bollards','boot',(x+dx,y,z),[(.07,0),(.07,.30),(.095,.31),(.095,.36),(0,.37)],(0,0,1),16)
    x=9.35; z=sheer(x)-1.55; t=(x-XA)/(XF-XA); p=hull(t,z)*V(1,sd,1)+V(.05,sd*.10,0); K.rev('anchor','hull2',p-V(0,sd*.06,0),[(.0,.0),(.34,.0),(.40,.05),(.36,.09),(.30,.06)],(.45,sd,-.3),24)
    K.tube('anchor','anchor',[p+V(0,sd*.05,.25),p+V(-.08,sd*.08,-.62)],.055,10); K.tube('anchor','anchor',[p+V(.34,sd*.10,-.16),p+V(.26,sd*.12,-.5),p+V(-.08,sd*.11,-.68),p+V(-.40,sd*.10,-.46),p+V(-.45,sd*.09,-.10)],[.02,.06,.075,.06,.02],10)
    for x in(-8.6,-4.0,1.6): q=hull((x-XA)/(XF-XA),1.05)*V(1,sd,1); Kt.tyre(K,q+V(0,sd*.17,0),(0,1,0),.40,.115,hull((x-XA)/(XF-XA),sheer(x))*V(1,sd,1)+V(0,0,.04))
c=V(WB-1.0,0,z1+.40) if False else V(-3.4,-3.0,PZ+.42); R_=np.array(Matrix.Rotation(math.pi/2,3,'Z'))
for sd in(-1,1): c=V(-4.4,sd*2.85,PZ+.45); K.tube('liferaft','white2',[c+V(-.62,0,0),c+V(-.58,0,0),c+V(.58,0,0),c+V(.62,0,0)],[.24,.29,.29,.24],20); [K.tube('liferaft','boot',[c+V(x,0,0),c+V(x+.04,0,0)],.296,20) for x in(-.35,0,.32)]; K.box('liferaft','grey',c-V(0,0,.32),(1.0,.5,.10))
# windlass on the fore deck
zf=sheer(8.7)+.27; K.box('windlass','green',(8.75,.0,zf+.22),(.6,.62,.42),None,.04); K.box('windlass','green',(8.75,0,zf+.02),(1.0,1.7,.06)); [ (K.rev('windlass','steel',(8.75,y*.42,zf+.36),[(.10,0),(.21,.03),(.13,.12),(.13,.22),(.20,.31),(0,.32)],(0,y,0),20)) for y in(-1,1)]; K.tube('windlass','anchor',Kt.cat((8.95,.42,zf+.30),(10.3,.75,sheer(10.3)+.18),.05),.03,6)
# stays
for a,b,sg in[((MX,0,top-.9),(11.6,0,sheer(11.6)+.12),.15),((MX,.6,dz(MX)+6.65),(GX+.1,1.7,gz+.17),.35),((MX,-.6,dz(MX)+6.65),(GX+.1,-1.7,gz+.17),.35),((MX,.65,dz(MX)+6.5),(6.7,2.6,sheer(6.7)),.03),((MX,-.65,dz(MX)+6.5),(6.7,-2.6,sheer(6.7)),.03)]: K.tube('rigging','wire',Kt.cat(a,b,sg,20),.012,6)
# ---------- wheelhouse inside and lamps
Kt.interior(K,WF-.05,WB+.06,WY-.10,z1+.55,z1+sl,z2-.05,cw=1.42)
Kt.light('cabin',(WF-2.2,.3,z2-.25),16,None,.10); Kt.light('instruments',(WF-.8,.1,z1+1.8),1.6,None,.25,col=(.55,.75,.6))
L=Kt.flood
for y in(-1,1):
    L(K,(GX-.35,y*1.25,gz-.28),(-.75,.10*y,-1),430,post=(GX-.2,y*1.25,gz-.1)); L(K,(WF+.80,y*1.0,z2+.42),(.95,.20*y,-.62),330,post=(WF+.55,y*1.0,z2+.12)); L(K,(MX-.25,y*.65,dz(MX)+6.45),(-.75,.12*y,-1),330,post=(MX,y*.65,dz(MX)+6.55)); L(K,(-4.6,y*2.42,z2-.12),(.02,y*.95,-1),300,post=(-4.6,y*2.2,z2))
L(K,(MX+.25,.3,dz(MX)+6.45),(.6,.0,-1),260,post=(MX,.3,dz(MX)+6.55)); L(K,(GX+.35,-.5,gz-.28),(.5,-.1,-1),200,post=(GX+.2,-.5,gz-.1))
for sd,m,c in((1,'navred',(1,.03,.02)),(-1,'navgreen',(.02,1,.35))):
    p=V(-3.4,sd*2.0,RT+.18); K.box('nav_lamps','boot',p-V(0,sd*.10,0),(.55,.03,.34)); K.box('nav_lamps','boot',p-V(.24,0,0),(.03,.2,.34)); K.rev('nav_lamps',m,p-V(0,0,.09),[(0,0),(.06,0),(.06,.16),(0,.18)],(0,0,1),14); Kt.light('nav',p+V(.02,sd*.14,0),6.5,None,.04,col=c)
wl=[(0,-.07),(.055,-.06),(.055,.06),(0,.07)]; K.rev('nav_lamps','navwhite',(MX+.09,0,top-.05),wl,(0,0,1),14); Kt.light('masthead',(MX+.25,0,top-.05),9,None,.05,col=(1,.86,.66)); K.rev('nav_lamps','navwhite',(-12.0,0,PZ+1.15),wl,(0,0,1),14); Kt.light('stern light',(-12.2,0,PZ+1.15),5,None,.05,col=(1,.86,.66))
# ---------- rust runs from the real openings
r=np.random.default_rng(7); src=[]
for ch in(0,1):
    for a,b in PORTS:
        for x in(a,b): src.append((ch,x,dz(x)+.05,r.uniform(.7,1.5),r.uniform(.03,.08),r.uniform(.7,1.)))
        for _ in range(5): x=r.uniform(a,b); src.append((ch,x,dz(x)+.03,r.uniform(.3,1.7),r.uniform(.012,.045),r.uniform(.3,.85)))
    for x in PH: src+=[(ch,x+d,(dz(x)-.40 if x>0 else .80),r.uniform(.5,1.4),r.uniform(.02,.05),r.uniform(.5,.95)) for d in(-.14,0,.13)]
    src+=[(ch,9.35+d,sheer(9.3)-1.9,r.uniform(.6,1.9),r.uniform(.03,.10),r.uniform(.6,1.)) for d in np.linspace(-.4,.35,8)]
    for _ in range(80): x=r.uniform(-11.9,10.5); src.append((ch,x,sheer(x)-r.choice([.08,BUL+.18,BUL+1.0]),r.uniform(.25,1.8),r.uniform(.010,.05),r.uniform(.25,.85)))
    src+=P.scatter(110+ch,ch,(-11.9,11),(2.0,2.9),26,(.4,1.4),(.02,.07),(.4,1.))
def seep(ch,x,z,n,spread,lo,hi,w,st):
    """a few runs of very different length from one leaking spot: one long, the rest short"""
    for k in range(n): L_=lo+(hi-lo)*r.random()**(.45 if k==0 else 2.6); src.append((ch,x+r.normal()*spread,z,L_,r.uniform(.4,1.)*w,r.uniform(.45,1.)*st))
SC_=(-2.45,-5.35,-8.05,-10.75)   # scuppers of the after deck
for ch in(0,1):
    for i,x in enumerate(SC_): seep(ch,x,PZ-.20,(5,2,6,3)[(i+ch)%4],.045,.25,(1.7,.7,1.9,1.1)[(i+ch)%4],.075,1.)
    for x in(-3.7,-7.1,-9.6): seep(ch,x,PZ-r.uniform(.12,.5),2,.02,.15,.9,.022,.75)                  # welds between plates
    for x in(-3.,-4.9,-6.8): seep(ch,x+.03,PZ-.86,3,.09,.12,r.uniform(.35,1.1),.035,.9)              # portholes
    for w0 in np.linspace(WB+.16,WF-.92,5)[:4]:                                                       # lower window corners
        if r.random()<.75: seep(ch,w0+.03,z1+sl-.03,2,.02,.12,r.uniform(.3,1.1),.026,.9)
        if r.random()<.5: seep(ch,w0+.78,z1+sl-.03,1,.01,.10,.6,.020,.8)
    seep(ch,-4.6,z2-.10,2,.05,.15,.6,.03,.8); seep(ch,-3.6,z1+1.15,2,.03,.2,.7,.02,.7)                # lamp bracket, life ring hook
for y in(-1.96,-1.26,1.26,1.96): seep(2,y,dz(PX1)+1.62,2,.02,.15,1.2,.030,.95)                         # door hinges
for y in(-3.0,-.35,.62,2.75): seep(2,y,PZ-.06,3,.06,.15,r.uniform(.5,1.5),.045,.95)                   # deck edge and brackets
for y in(-1.18,-.42,.45,1.20): seep(2,y,z1+sl-.03,2,.03,.12,r.uniform(.3,1.0),.026,.9)                # front window corners
for y in(-1.62,1.38,-2.6,2.6): seep(2,y,PZ-.70,3,.08,.2,1.3,.035,.95)                                 # stern portholes and gallows feet
src+=P.scatter(19,2,(-2,2),(6.3,7.0),6,(.15,.6),(.008,.025),(.3,.7))
P.RUNS[0]=P.runs_image('runs-G',src,3)
M=Mt.common(HULLC,None,(.17,.060,.042),(.045,.105,.13),(.075,.10,.105),WH); M.update(G2.paints())
M['white']=P.steel('white paint',WH,.44,1.5,.35,.40,.22,dirt=.62,edge=1.3)
S=P.steel; M['hull']=S('hull',HULLC,.55,1.3,.55,.36,.8,[(-9,(.115,.030,.020)),(.14,(.70,.69,.64)),(.34,HULLC),(1.40,(.70,.69,.64)),(1.53,HULLC)],dirt=.45,edge=.8); M['hull2']=S('hull trim',HULLC,.6,0,.4,.42); M['rail']=S('rail paint',(.62,.60,.54),.85,.3,.4,.42); M['white2']=S('white gear',WH,.6,0,.3,.42); M['mast']=S('mast paint',(.55,.42,.20),.72,0,.3,.42); M['gantry']=S('gantry paint',WH,.78,.9,.3,.42)
K.make(M); lb=Kt.lifebuoys([((-3.6,-WY,z1+.85),(0,-1,0)),((-3.6,WY,z1+.85),(0,1,0)),((PX1+.02,.75,dz(-1)+1.7),(1,0,0))])
s['inside_cam']=(WF-2.95,.72,z1+2.36,WF+.9,-.42,z1+1.52,21,1.5)
import finish; finish.finish('G')
