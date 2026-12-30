"""Night sky for the comparison pictures: real 3D cloud layer lit by the moon, high thin veil, cloud shadows, rain curtains, lightning.
The same clouds make the picture, the light on the sea (environment map) and the moving moon patches. Throwaway, not scene code."""
import os,sys,numpy as np
from lib import *
CACHE=os.environ.get('LOOKTMP','.')
def _worley3(n,c,seed):
    r=np.random.default_rng(seed); P=r.random((c,c,c,3)); g=(np.arange(n)+.5)/n*c; x,y,z=np.meshgrid(g,g,g,indexing='ij'); X=np.stack([x,y,z],-1); I=np.floor(X).astype(int); m=np.full((n,n,n),9.)
    for a in(-1,0,1):
        for b in(-1,0,1):
            for e in(-1,0,1):
                J=I+[a,b,e]; q=P[J[...,0]%c,J[...,1]%c,J[...,2]%c]+J; m=np.minimum(m,((q-X)**2).sum(-1))
    return 1-np.sqrt(m)
def _rank(v): return (np.argsort(np.argsort(v.ravel(),kind='stable'),kind='stable').reshape(v.shape)/v.size).astype(f4)
def _spec3(n,beta,seed,lo):
    r=np.random.default_rng(seed); k=np.fft.fftfreq(n)*n; a,b,c=np.meshgrid(k,k,k,indexing='ij'); kk=np.sqrt(a*a+b*b+c*c); kk[0,0,0]=1; am=kk**-beta; am[kk<lo]=0
    v=np.real(np.fft.ifftn(np.fft.fftn(r.normal(size=(n,)*3))*am)); return v/v.std()
_V={}
def vol(k):
    if k not in _V:
        f=os.path.join(CACHE,f'vol{k}.npy')
        if not os.path.exists(f):
            n=112
            if k=='A': v=_spec3(n,2.1,8,3)*.55+(_worley3(n,5,1)*1.+_worley3(n,11,2)*.55+_worley3(n,23,3)*.3)*1.5
            else: v=_worley3(n,6,4)+.55*_worley3(n,13,5)+.3*_worley3(n,28,6)+.18*_spec3(n,1.8,9,4)
            np.save(f,_rank(v))
        _V[k]=np.load(f)
    return _V[k]
def tri(t,p,sc):
    n=t.shape[0]; q=p/sc*n; i=np.floor(q); f=(q-i).astype(f4); i=i.astype(np.int64)%n; j=(i+1)%n; fl=t.ravel(); x,y,z=i[:,0]*n*n,i[:,1]*n,i[:,2]; X,Y,Z=j[:,0]*n*n,j[:,1]*n,j[:,2]; a,b,c=f[:,0],f[:,1],f[:,2]
    lo=(fl[x+y+z]*(1-a)+fl[X+y+z]*a)*(1-b)+(fl[x+Y+z]*(1-a)+fl[X+Y+z]*a)*b; hi=(fl[x+y+Z]*(1-a)+fl[X+y+Z]*a)*(1-b)+(fl[x+Y+Z]*(1-a)+fl[X+Y+Z]*a)*b
    return lo*(1-c)+hi*c
W3=np.array([WIND[0],WIND[1],0.]); P3=np.array([WPERP[0],WPERP[1],0.])
def dens(p,st,M,fine=True):
    """cloud density 0..1 at points p (metres)"""
    b,t=st['base'],st['top']; zz=p[:,2]
    if 'lump' in st: zz=zz-st['lump']*(samp(N('fbm'),(p@W3)/5200+.3,(p@P3)/3300+.1)+.5*samp(N('fbm2'),(p@W3)/2100,(p@P3)/1300))
    h=(zz-b)/(t-b); ok=(h>0)&(h<1); out=np.zeros(len(p),f4)
    if not ok.any(): return out
    p=p[ok]; h=h[ok]; u=p@W3-.6*(p[:,2]-b); v=p@P3; q=np.stack([u/1.5+st['off'][0],v+st['off'][1],p[:,2]*1.15],1)
    env=smooth(0,.12,h)*smooth(1.,.35,h); c=st['cover']+st.get('patch',.22)*samp(N('low'),u/21000+.2,v/16000+st['off'][0]/9e4)
    if 'heavy' in st:   # a thicker, darker mass of cloud over a squall
        q2=st['heavy']; e=np.array([p[:,0]-q2[0],p[:,1]-q2[1]]).T; c=c+q2[4]*np.exp(-((e@bearing(q2[5])[:2])/q2[2])**2-((e@bearing(q2[5]+90)[:2])/q2[3])**2)
    gp=st.get('gap',5.)
    if gp>0: s=p@M; r=np.linalg.norm(p-s[:,None]*M,axis=1)/np.maximum(s,1); c=c-st.get('gapd',.9)*np.exp(-(np.degrees(r)/gp)**2)-.18*np.exp(-(np.degrees(r)/(3.2*gp))**2)
    d=(tri(vol('A'),q,st.get('scale',5200.))-(1-c*env))/st.get('edge',.30)
    if fine:
        m=d>-.05; e=tri(vol('B'),np.stack([u[m]/1.35,v[m],p[m,2]*1.3],1)+st['off'][0],st.get('ds',1050.));
        if 'ds2' in st: e=st.get('w1',.68)*e+(1-st.get('w1',.68))*tri(vol('B'),np.stack([u[m]/1.2,v[m],p[m,2]*1.2],1)+77.,st['ds2'])
        d[m]=d[m]-(1-e)*.55*np.clip(1.25-d[m],.25,1)
    else: d=d-.16
    out[ok]=np.clip(d,0,1); return out
def hg(c,g): return (1-g*g)/np.maximum(1+g*g-2*g*c,1e-4)**1.5
def veil(d,st):
    z=np.maximum(d[:,2],.03); x=d@W3/z*6000+st['off'][1]; y=d@P3/z*6000; n=samp(N('fbm'),x/26000,y/15000); f=samp(N('rough'),x/9000,y/3600) if 'ring' not in st else 1.2*samp(N('fbm2'),x/7000,y/4600)
    return np.clip(.55+.42*n+.16*f,.03,2.5)*st.get('veil',.35)*smooth(.02,.12,d[:,2])
def sky(d,st,M,flash=None,steps=56,o=np.zeros(3)):
    """d (n,3) unit. returns radiance rgb, transmittance for the moon disc, flash radiance (single channel). No haze in it."""
    n=len(d); up=d[:,2]>.012; cosm=np.clip(d@M,-1,1); ang=np.degrees(np.arccos(cosm)); vis=st.get('moon',1.); T=np.ones(n,f4); C=np.zeros(n,f4); F=np.zeros(n,f4)
    I=np.flatnonzero(up); D=d[I]; dz=D[:,2]; t0=(st['base']-o[2])/dz; t1=(st['top']-o[2])/dz; lim=30000.; t1=np.minimum(t1,lim); r=np.random.default_rng(3).random(len(I)); pc=cosm[I]
    ph1=.30*np.minimum(hg(pc,.83),30)+.70*hg(pc,.12); ph2=.8*hg(pc,.45)+.2; ds=((25,70),(110,110),(260,200),(540,360),(1000,560)); k=st.get('k',.011)
    for i in range(steps):
        dt=(t1-t0)/steps; t=t0+(i+r)*dt; m=np.flatnonzero((dt>0)&(T[I]>.012))
        if len(m)==0: break
        p=o+D[m]*t[m,None]; q=dens(p,st,M); on=q>.004
        if not on.any(): continue
        m=m[on]; p=p[on]; q=q[on]; od=np.zeros(len(p),f4); a=1-np.exp(-q*k*dt[m])
        if vis>0:
            for s,w in ds: od+=dens(p+M*s,st,M,s<150)*w
        od*=k*1.15; hh=np.clip((p[:,2]-st['base'])/(st['top']-st['base']),0,1)
        ab=1.
        if 'ao' in st: ab=st['ao']*np.exp(-k*.9*(dens(p+[0,0,60.],st,M,False)*90+dens(p+[0,0,220.],st,M,False)*220+dens(p+[0,0,600.],st,M,False)*400))+.12
        li=vis*st.get('Lm',.0125)*(np.exp(-od)*ph1[m]+.30*np.exp(-.28*od)*ph2[m]+.10*np.exp(-.07*od))+st.get('amb',.0016)*(.35+.65*hh)*ab
        Tm=T[I[m]]; far=np.exp(-t[m]/26000); C[I[m]]+=Tm*a*(li*far+.0022*(1-far)*(.1+vis)); 
        if flash is not None:
            e=p-flash['p']; r2=(e*e).sum(1); F[I[m]]+=Tm*a*flash['I']*1e6/(r2+350.**2)*np.exp(-np.sqrt(r2)/flash['reach'])*(.35+.65*np.exp(-1.6*q))
        T[I[m]]=Tm*(1-a)
    tv=veil(d,st); Tv=np.exp(-tv); glow=vis*(.42*np.exp(-ang/1.2)+.20*np.exp(-ang/3.6)+.050*np.exp(-ang/12)+.008*np.exp(-ang/42))
    glow=glow*st.get('glow',1.)
    base=(.0011+.006*vis*np.exp(-ang/12)+.0007)*Tv+glow*(1-Tv)*1.25
    col=(base*T+C)[:,None]*np.array([.965,.99,1.02],f4)
    if st.get('ring',0): # corona: small coloured rings from thin cloud droplets
        a_=(vis*st['ring']*(1-Tv)*T)[:,None]; g=lambda c,w: np.exp(-((ang-c)/w)**2)[:,None]
        col=col+a_*(g(0,1.15)*np.array([.17,.18,.19])+g(1.95,.26)*np.array([.050,.050,.050])+g(2.38,.22)*np.array([.030,.021,.014]))
    if 'banks' in st:
        import front; q=st['banks']; Tb,Cb=front.banks(d,M,st,q); tint=np.array([.97,.99,1.015],f4)
        if 'rainwall' in st:
            Tr,Cr,ft=front.shafts(d,st['rainwall']); eg=np.degrees(np.arcsin(np.clip(d[:,2],-1,1))); bg=np.degrees(np.arctan2(d[:,0],d[:,1]))%360; col=col+(st['rainwall']['gap']*smooth(9.,.5,eg)*smooth(296,280,bg))[:,None]*tint; lo=smooth(.0,.5,np.degrees(np.arcsin(np.clip(d[:,2],-1,1)))+.6); Tr=np.where(lo>0,Tr,1); Cr=Cr*lo; col=col*Tr[:,None]+Cr[:,None]*tint+(ft*lo)[:,None]*tint; T=T*Tr
        col=col*Tb[:,None]+Cb[:,None]*tint; T=T*Tb
    return col.astype(f4),(np.where(T<.02,0,T)*Tv*up).astype(f4),F
def moonshadow(st,M,R=5000.,n=200,steps=26):
    """how much direct moon reaches the sea at each spot, seen through the same clouds"""
    g=np.linspace(-R,R,n); X,Y=np.meshgrid(g,g,indexing='ij'); O=np.stack([X.ravel(),Y.ravel(),0*X.ravel()],1); t0=st['base']/M[2]; t1=st['top']/M[2]; od=np.zeros(len(O),f4)
    for i in range(steps): od+=dens(O+M*(t0+(i+.5)/steps*(t1-t0)),st,M)*(t1-t0)/steps
    return gblur(np.exp(-od*st.get('k',.011)*.75).reshape(n,n).astype(f4),.7),R
def shadowat(sh,x,y):
    g,R=sh; n=len(g); i=np.clip((x+R)/(2*R)*(n-1),0,n-1.01); j=np.clip((y+R)/(2*R)*(n-1),0,n-1.01); a=i.astype(int); b=j.astype(int); f=i-a; h=j-b
    return (g[a,b]*(1-f)+g[a+1,b]*f)*(1-h)+(g[a,b+1]*(1-f)+g[a+1,b+1]*f)*h
# ---------- rain curtains: grey shafts hanging under a cloud, slanted by the wind ----------
def curtain(o,d,dep,cu,st,M,steps=44):
    """cu: bearing,dist,depth,width,ext(1/m),lum. returns transmittance and light added along each ray"""
    f=bearing(cu['bearing'])[:2]; s=np.array([-f[1],f[0]]); c0=f*cu['dist']; T=np.ones(len(d),f4); C=np.zeros(len(d),f4); hd=np.maximum(np.linalg.norm(d[:,:2],axis=1),1e-3); df=d[:,:2]@f; r=np.random.default_rng(5).random(len(d))
    a=(cu['dist']-2.2*cu['depth']); a=np.maximum(a,20)/np.maximum(df,.12); b=(cu['dist']+2.2*cu['depth'])/np.maximum(df,.12); b=np.minimum(b,dep); m=np.flatnonzero((df>.12)&(b>a)); cosm=np.clip(d@M,-1,1); ph=(.25*np.minimum(hg(cosm,.75),12)+.75)*st.get('moon',1.)
    for i in range(steps):
        t=a[m]+(i+r[m])/steps*(b[m]-a[m]); dt=(b[m]-a[m])/steps; p=o+d[m]*t[:,None]; z=np.maximum(p[:,2],0); q=p[:,:2]-WIND*(-z*.42)[:,None]; u=(q-c0)@f; v=(q-c0)@s
        e=np.exp(-(u/cu['depth'])**4)*smooth(-cu['width']*1.12,-cu['width']*.88,v+.30*cu['width']*samp(N('low'),v/3000,u/3000))*smooth(cu['width']*1.12,cu['width']*.88,v+.30*cu['width']*samp(N('low2'),v/3000,u/3000))
        k=.70+.40*samp(N('fbm'),v/3600+.3,z/6000+u/7000)+.09*samp(N('rough'),v/1500,z/5000+u/2500)+1.1*np.exp(-z/22); g=np.clip(e*np.clip(k,.12,2.4)*smooth(st['base']*1.25,st['base']*.8,p[:,2]),0,2)*cu['ext']
        al=1-np.exp(-g*dt); C[m]+=T[m]*al*cu['lum']*ph[m]*(.55+.45*smooth(0,st['base'],p[:,2])); T[m]*=1-al
    return T,C[:,None]*np.array([.96,.99,1.02],f4)
# ---------- a branching strike ----------
def boltpts(brg,dist,base,seed=4):
    r=np.random.default_rng(seed); f=bearing(brg)[:2]; s=np.array([f[1],-f[0]]); S=[]
    def go(x,z,z1,sp,w,dep):
        P=[(x,z)]; dr=r.normal()*.25
        while z>z1:
            st=r.uniform(6,30); z-=st; x+=st*(dr+r.normal()*.55)*sp; dr=.8*dr+.2*r.normal(); P.append((x,z))
            if dep<2 and r.random()<(.10 if dep==0 else .05): go(x,z,max(z-r.uniform(120,420),40),1.25,w*.32,dep+1)
        S.append((np.array(P),w))
    go(0.,base+60.,0.,1.,1.,0); return [(np.stack([f[0]*dist+s[0]*P[:,0],f[1]*dist+s[1]*P[:,0],P[:,1]],1),w) for P,w in S]
# ---------- haze that joins sea, sky and picture ----------
MISTH=130.   # depth of the misty air over the sea, metres
def fogcol(d,st,M,lit=.7):
    ang=np.degrees(np.arccos(np.clip(d@M,-1,1))); vg=st.get('moon',1.)*lit; return ((.0022*(.25+.75*min(1,st.get('moon',1.)+.3))+vg*(.018*np.exp(-ang/15)+.0085*np.exp(-ang/50)))[...,None]*np.array([.975,.99,1.01])).astype(f4)
def hazesky(d,vis): return np.exp(-3.912/(vis*1000)*np.minimum(MISTH/np.maximum(d[...,2],.004),3e4))
