"""Big storm clouds for storm-b and storm-c: real 3D cloud banks standing at set distances, lit softly from the moon side and the open side.
The rain under them is painted by angle. Also the wind marks for gust-a and gust-b."""
import numpy as np
from lib import *; from sky import tri,vol,hg
def _pro(b,pts): x,y=zip(*pts); return np.interp(b,x,y)
def bankdens(p,B,fine=True):
    r=np.hypot(p[:,0],p[:,1]); b=np.degrees(np.arctan2(p[:,0],p[:,1]))%360; out=np.zeros(len(p),f4)
    for q in B:
        top=_pro(b,q['top']); base=_pro(b,q['base']); h=np.maximum(top-base,1); m=np.flatnonzero((np.abs(r-q['r'])<q['dr']*1.5)&(p[:,2]>base-.35*h)&(p[:,2]<top+.6*h)&(h>25))
        if len(m)==0: continue
        z=(p[m,2]-base[m])/h[m]; s_=q['sc']; w=p[m]+q.get('off',0.)
        s=1-np.abs((r[m]-q['r'])/q['dr'])**2.2-np.where(z>.42,((z-.42)/.58)**2,((.42-z)/.42)**4); n=tri(vol('A'),w*[1,1,1.25],s_*4.6)-.5; e=tri(vol('B'),w,s_*1.1)-.5; d=s*1.05+1.25*n+.62*e-.10
        if fine: d=d+.30*(tri(vol('B'),w+91.,s_*.27)-.5)
        out[m]=np.maximum(out[m],np.clip(d*q.get('hard',4.),0,1))
    return out
def banks(d,M,st,B,steps=130):
    """transmittance and light for the banks, front to back"""
    n=len(d); T=np.ones(n,f4); C=np.zeros(n,f4); hz=np.maximum(np.hypot(d[:,0],d[:,1]),.2); I=np.flatnonzero((d[:,2]>.004)&(d[:,2]<.75)); rn=np.random.default_rng(3).random(n); c=d@M; k=st['bk']; S2=bearing(*st['side'])
    edges=[]
    for q in sorted(B,key=lambda q:q['r']): edges.append((q['r']-1.5*q['dr'],q['r']+1.5*q['dr']))
    for (a,b) in edges:
        for i in range(steps):
            m=I[T[I]>.012]
            if len(m)==0: return T,C
            dt=(b-a)/steps/hz[m]; t=(max(a,300)+(i+rn[m])*(b-a)/steps)/hz[m]; p=d[m]*t[:,None]; q=bankdens(p,B); on=q>.01
            if not on.any(): continue
            m=m[on]; p=p[on]; q=q[on]; dt=dt[on]; al=1-np.exp(-q*k*dt); od=np.zeros(len(p)); o2=od.copy(); o3=od.copy()
            for s,w in((60,110),(200,220),(520,450),(1200,900)): od+=bankdens(p+M*s,B,s<100)*w
            for s,w in((50,90),(170,180),(450,360)): o2+=bankdens(p+S2*s,B,s<100)*w
            for s,w in((90,150),(330,330),(900,700)): o3+=bankdens(p+np.array([0,0,s]),B,False)*w
            back=st['back']*(np.exp(-k*od)*(.18*np.minimum(hg(c[m],.8),34)+.4)+.12*np.exp(-.12*k*od)); li=back+st['front']*(np.exp(-.55*k*o2)+.10)+st['top_']*(np.exp(-.4*k*o3)*.9+.05)
            C[m]+=T[m]*al*li; T[m]*=1-al
    return T,C
def shafts(d,q):
    """rain under a squall: one closed dark veil with soft, slightly leaning folds. Nothing shows through it"""
    b=np.degrees(np.arctan2(d[:,0],d[:,1]))%360; el=np.degrees(np.arcsin(np.clip(d[:,2],-1,1))); u=b+el*q['lean']; n1=samp(N('fbm'),u/95+.15,el/420+.3); n3=samp(N('fbm2'),u/60,el/300+.6)
    n4=samp(N('fbm'),u/75+.4,el/700+.1); side=smooth(q['b1']+5.,q['b1']-9.,u+2.*n1)*smooth(q['b0']-9,q['b0']+7,u+3.*n3); up=smooth(q['top']+4.,q['top']-2.5,el+1.2*n3); tau=q['tau']*side*up*np.clip(1+.25*n1+.30*n4,.5,2); T=np.exp(-np.maximum(tau,0)); foot=np.exp(-np.maximum(el,0)/.5)*side*np.clip(.7+.3*n3,.2,1.5)
    L=q['lum']*np.clip(.92+.20*n1+.12*n3,.45,1.5)*(.62+.38*np.exp(-np.maximum(el,0)/4.)); return T,L*(1-T),foot*q['foot']
def windmarks(C,moonL,skyL,X,K,g,light,boat=(0.,0.,246.)):
    """matt patches, thin foam lines along the wind, low blown spray, laid on the real wave shapes"""
    H,W=X.shape[:2]; dx=np.gradient(X,axis=1); dy=np.gradient(X,axis=0); lim=lambda v:np.clip(v,-6,6); dx,dy=lim(dx),lim(dy); r=np.linalg.norm(X-K.p,axis=-1)
    Bd=bearing(boat[2])[:2]; e=X[...,:2]-np.array(boat[:2]); lx=e@Bd; ly=e@np.array([-Bd[1],Bd[0]]); hull=smooth(1.0,1.5,np.maximum(np.abs(lx)/11.5,np.abs(ly)/4.0)); inboat=(np.abs(lx)<16)&(np.abs(ly)<8)&(X[...,2]>-3.2+0*lx); wat=(X[...,2]<13)*(r<1500)*smooth(330,300,X[...,1])*(1-((X[...,0]<-240)&(X[...,1]>125)))*np.where(inboat,0,1)*hull; wat=gblur(wat.astype(f4),.8)
    def f(P):
        al=P[...,0]*WIND[0]+P[...,1]*WIND[1]; ac=P[...,0]*WPERP[0]+P[...,1]*WPERP[1]; wob=.9*samp(N('fbm'),al/420,ac/420)
        pat=samp(N('low'),al/720+.62,ac/1050+.21)+.55*samp(N('fbm'),al/330+.1,ac/470+.4)+.22*samp(N('rough'),al/120,ac/60)
        a=ac+wob; l1=np.abs(samp(N('fbm'),al/2600+.2,a/62)); l2=np.abs(samp(N('fbm2'),al/1500+.6,a/31+.3)); brk=.5*samp(N('fbm'),al/75,ac/24)+.5*samp(N('rough'),al/28,ac/5.5); grp=samp(N('low2'),al/900,ac/210)
        ln=np.maximum(smooth(.10+.05*brk,.0,l1),.75*smooth(.12+.06*brk,.0,l2)); ln=ln*smooth(-.55+.75*(1-g),1.05,brk+.55*grp)
        sp=np.clip(.5*samp(N('fbm'),al/420+.5,a/26)+.4*samp(N('rough'),al/190,a/9)-.10,0,2)
        return pat,ln,sp
    nz=np.cross(dx,dy); nz/=np.linalg.norm(nz,axis=-1,keepdims=True)+1e-9; steep=.25+.75*smooth(.62,.90,gblur(np.abs(nz[...,2]).astype(f4),2.))
    acc=[0,0,0]
    for i in(-.33,0,.33):
        for j in(-.33,0,.33):
            for n,v in enumerate(f(X+dx*i+dy*j)): acc[n]=acc[n]+v/9
    pat=smooth(-.02+.30*(1-g),.26+.30*(1-g),acc[0])*wat; kill=(.74+.22*g)*pat; C=C-moonL*kill[...,None]-skyL*(.45*kill)[...,None]
    rel=skyL.mean(-1); rel=np.clip(gblur(rel.astype(f4),1.6)/np.maximum(gblur(rel.astype(f4),26),1e-5),.35,1.9); lit=(.012+.022*g)*rel*light
    vb=np.degrees(np.arctan2((X-K.p)[...,0],(X-K.p)[...,1]))%360; fa=(.30+.70*smooth(262,284,vb))*np.clip(steep*acc[1]*(.25+.62*g)*smooth(900,90,r),0,.95)*wat; sp=acc[2]*(.03+.26*g)*smooth(35,90,r)*smooth(1100,420,r)*wat; sp=gblur(sp.astype(f4),1.1)
    C=C*(1-fa[...,None])+(lit*fa)[...,None]*np.array([.97,1.,1.01])*1.35; return C*(1-sp[...,None])+((.010+.004*g)*sp*light)[...,None]*np.array([.97,.99,1.01]),pat
