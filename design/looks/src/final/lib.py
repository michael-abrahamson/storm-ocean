"""Storyboard stand-in maths: noise, sea, sky, spray, haze, grading. Throwaway, not scene code."""
import numpy as np
PI=np.pi; f4=np.float32
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def bearing(b,alt=0):
    b=np.radians(b); a=np.radians(alt); return np.array([np.sin(b)*np.cos(a),np.cos(b)*np.cos(a),np.sin(a)])
WIND=bearing(60)[:2]; WPERP=np.array([-WIND[1],WIND[0]])

# ---------- tiling noise ----------
def spec_noise(n,beta,seed,lo=1,hi=None):
    r=np.random.default_rng(seed); k=np.fft.fftfreq(n)*n; kx,ky=np.meshgrid(k,k); kk=np.hypot(kx,ky); kk[0,0]=1
    amp=kk**(-beta); amp[kk<lo]=0
    if hi: amp[kk>hi]=0
    a=np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(n,n)))*amp)); return ((a-a.mean())/a.std()).astype(f4)
def samp(t,u,v):
    """bilinear, wrapping; u,v in tile units (0..1 = one tile)"""
    n,m=t.shape[:2]; u=np.asarray(u)*m; v=np.asarray(v)*n
    i=np.floor(u); j=np.floor(v); fu=(u-i).astype(f4); fv=(v-j).astype(f4)
    i=i.astype(np.int64)%m; j=j.astype(np.int64)%n; i1=(i+1)%m; j1=(j+1)%n
    return (t[j,i]*(1-fu)+t[j,i1]*fu)*(1-fv)+(t[j1,i]*(1-fu)+t[j1,i1]*fu)*fv
_N={}
def N(name):
    if name not in _N:
        _N[name]={'fbm':lambda:spec_noise(1024,1.7,1),'fbm2':lambda:spec_noise(1024,1.6,2),'rough':lambda:spec_noise(1024,1.25,3),
                  'low':lambda:spec_noise(256,2.2,4,1,12),'low2':lambda:spec_noise(256,2.2,5,1,12),'cloud':lambda:spec_noise(2048,1.62,6,2)}[name]()
    return _N[name]

# ---------- sea ----------
G=9.81
class Tile:
    def __init__(s,L,n,systems,seed,lmin,lmax,chop):
        s.L=L; s.n=n; r=np.random.default_rng(seed); k=2*PI*np.fft.fftfreq(n,L/n); s.kx,s.ky=np.meshgrid(k,k)
        kk=np.hypot(s.kx,s.ky); kk[0,0]=1e-6; s.kk=kk; w=np.sqrt(G*kk); s.w=w; s.h=np.zeros((n,n),complex)
        for (to,Hs,Tp,spread) in systems:
            wp=2*PI/Tp; d=bearing(to)[:2]; c=(s.kx*d[0]+s.ky*d[1])/kk
            S=w**-5*np.exp(-1.25*(wp/w)**4)*3.3**np.exp(-(w-wp)**2/(2*(.08*wp)**2))*np.clip(c,0,1)**spread*(.5*G/w)/kk
            S[(kk>2*PI/lmin)|(kk<2*PI/lmax)]=0
            a=np.sqrt(S)*(r.normal(size=(n,n))+1j*r.normal(size=(n,n)))
            sd=np.real(np.fft.ifft2(a)).std(); s.h+=a*(Hs/4/sd)
        s.chop=chop
    def at(s,t):
        h=s.h*np.exp(-1j*s.w*t); F=lambda a:np.real(np.fft.ifft2(a)).astype(f4)
        z=F(h); dx=F(1j*s.kx/s.kk*h)*s.chop; dy=F(1j*s.ky/s.kk*h)*s.chop
        # crest: x moves toward crest => D = +i k/|k| h with e^{ikx}; grad gives the Jacobian
        jx=F(-s.kx**2/s.kk*h)*s.chop; jy=F(-s.ky**2/s.kk*h)*s.chop; jz=F(-s.kx*s.ky/s.kk*h)*s.chop
        return z,dx,dy,(1+jx)*(1+jy)-jz*jz
class Sea:
    """two broad seas (240 and 190), fine wind sea, plus art-directed giant wave trains"""
    def __init__(s,hs=6.5,hs2=3.,t=0,trains=(),seed=11,origin=(0,0),shift=(0,0),fine=1.,foam=1.):
        s.tr=trains; s.o=np.array(origin,float); s.sh=shift; s.fine=fine; s.foam=foam
        s.T1=Tile(1400,1024,[(60,hs,11.5,6),(10,hs2,9.5,8)],seed,9,330,1.15); s.T2=Tile(167,1024,[(60,2.1,5.2,3)],seed+1,.9,17,1.05)
        s.a=s.T1.at(t); s.b=s.T2.at(t); acc=np.zeros((1024,1024),f4)
        for i in range(9):   # foam left behind by past breaking
            J=s.T1.at(t-1.3*i)[3]; acc=np.maximum(acc,smooth(.62,.12,J)*np.exp(-i*.22))
        s.f1=acc.astype(f4); s.f2=smooth(.5,.0,s.b[3]).astype(f4)
    def train(s,x,y,tr):
        d=bearing(tr.get('to',60))[:2]; p=np.array([-d[1],d[0]]); k=2*PI/tr['L']; X=x-s.o[0]; Y=y-s.o[1]
        lo=N('low'); lo2=N('low2'); w0=samp(lo,s.o[0]/2600+.13,s.o[1]/2600); u=X*d[0]+Y*d[1]; v=X*p[0]+Y*p[1]
        wob=(tr.get('wob',.55)+1.6*smooth(150,800,np.hypot(X,Y)))*(samp(lo,x/2600+.13,y/2600)-w0); th=k*u+tr['ph']+wob
        A=tr['a']*(1+tr.get('var',.28)*samp(lo2,x/2100,y/2100+.3)*smooth(40,260,np.hypot(X,Y)))*(1-.68*smooth(200,700,np.hypot(X,Y)))
        if 'boost' in tr:
            b,u0,wu,wv=tr['boost']; A=A*(1+(b-1)*np.exp(-((u-u0)/wu)**2-(v/wv)**2))
        q=tr.get('q',.72); c=np.cos(th); sn=np.sin(th); z=A*c
        amp=np.minimum(A,q/k*1.05)
        h=-min(q/k,2.1*tr['a']*tr.get('boost',[1])[0])*sn*(A/np.maximum(tr['a']*tr.get('boost',[1])[0],.1)); lean=tr.get('lean',.35)*A*np.clip(c,0,1)**3
        cr=np.clip(c,0,1)**(14)*smooth(.75,1.45,A/tr['a']+.42*samp(N('fbm'),x/760,y/760))
        front=np.exp(-((((th+PI)%(2*PI))-PI-.35)/.42)**2)   # whitewater spilling down the front
        return z,(h+lean)*d[0],(h+lean)*d[1],np.maximum(cr,front*tr.get('spill',.35)*smooth(-.2,.9,samp(N('fbm2'),x/210,y/210)))
    def eval(s,x,y,r=None,full=True):
        """x,y rest coords -> displaced pos, foam, crestness"""
        L=1400; u=x/L+s.sh[0]; v=y/L+s.sh[1]; z=samp(s.a[0],u,v); dx=samp(s.a[1],u,v); dy=samp(s.a[2],u,v); crest=np.zeros_like(z)
        if s.tr: k_=1+.6*smooth(200,700,np.hypot(x-s.o[0],y-s.o[1])); z=z*k_; dx=dx*k_; dy=dy*k_
        for tr in s.tr:
            a,b,c,cr=s.train(x,y,tr); z=z+a; dx=dx+b; dy=dy+c; crest=np.maximum(crest,cr)
        if not full: return x+dx,y+dy,z
        f1=samp(s.f1,u,v)
        ca,sa=np.cos(.6),np.sin(.6); L=167; u=(x*1+y*0)/L; v=y/L
        fade=s.fine*(1 if r is None else smooth(1500,250,r))*(.65+.35*smooth(-1,1.2,samp(N('low'),x/900,y/900)))
        z=z+samp(s.b[0],u,v)*fade; dx=dx+samp(s.b[1],u,v)*fade; dy=dy+samp(s.b[2],u,v)*fade
        return x+dx,y+dy,z,f1,samp(s.f2,u,v)*fade,crest
    def rest(s,x,y):
        x=np.asarray(x,float); y=np.asarray(y,float); a,b=x.copy(),y.copy()
        for i in range(24):
            X,Y,_=s.eval(a,b,full=False); a+=.6*(x-X); b+=.6*(y-Y)
        return a,b
    def height(s,x,y):
        a,b=s.rest(x,y); return s.eval(a,b,full=False)[2]

# ---------- spray as thousands of tiny drops with motion ----------
def turb(p,sc,amp):
    a=N('fbm'); b=N('fbm2'); q=p/sc
    return np.stack([samp(a,q[:,0]+q[:,2]*.37,q[:,1]+q[:,2]*.61),samp(b,q[:,0]-q[:,2]*.53,q[:,1]+q[:,2]*.29),samp(a,q[:,1]+.5+q[:,2]*.2,q[:,0]+q[:,2]*.71)],1)*amp
def plume(p0,out,H,n,seed,width=14,wind=12.,age=.9):
    """water thrown up a rock face"""
    r=np.random.default_rng(seed); k=max(5,int(width/1.6)); jet=r.integers(0,k,n); jh=r.uniform(.25,1,k)**1.1; jh[k//2]=1; jx=r.normal(size=k)*.45
    tang=np.array([-out[1],out[0]]); fr=r.random(n)**.55; vz=np.sqrt(2*G*H*jh[jet])*fr
    tt=r.random(n)**.7*age*np.sqrt(2*H/G)*1.25; s0=jx[jet]*width+r.normal(size=n)*width*.07
    vs=r.normal(size=n)*2.2+jx[jet]*4; vo=np.abs(r.normal(size=n))*3.6+1.; drag=1/(1+.25*tt)
    p=np.zeros((n,3)); p[:,:2]=np.array(p0[:2])+tang*(s0+vs*tt)[:,None]+out[None]*(vo*tt)[:,None]+WIND[None]*(.5*wind*tt**2*.16)[:,None]
    p[:,2]=p0[2]+vz*tt*drag**.3-.5*G*tt**2*.8; v=np.zeros((n,3)); v[:,:2]=tang*vs[:,None]+out[None]*vo[:,None]+WIND[None]*(wind*.3*tt)[:,None]; v[:,2]=vz-G*tt
    p+=turb(p,38,1.7)+turb(p,9,.55); m=p[:,2]>p0[2]-3; rad=np.exp(r.normal(size=n)*.7)*.05*(1+.5*tt); return p[m],v[m],rad[m]
def sheet(pts,vel,n,seed,tmax=1.3,wind=16,spread=.10,rad=.022):
    """thin torn sheet leaving a line of points pts(k,3) with velocities vel(k,3)"""
    r=np.random.default_rng(seed); k=len(pts); u=r.random(n)*(k-1); i=u.astype(int); f=(u-i)[:,None]; i1=np.minimum(i+1,k-1)
    p0=pts[i]*(1-f)+pts[i1]*f; v=vel[i]*(1-f)+vel[i1]*f; finger=1+.34*samp(N('rough'),u/(k-1)*.35+seed*.31,np.full(n,seed*.17))+.16*samp(N('rough'),u/(k-1)*1.7,np.full(n,.4))
    t=(r.random(n)**.62)*tmax; v=v*np.maximum(finger,.15)[:,None]*(1+spread*r.normal(size=(n,3)))
    p=p0+v*t[:,None]; p[:,2]-=.5*G*t**2; p[:,:2]+=WIND*(.5*wind*t**2*.55)[:,None]; v=v.copy(); v[:,2]-=G*t; v[:,:2]+=WIND*(wind*.5*t)[:,None]
    p+=turb(p,14,.30)*np.minimum(t,1)[:,None]+turb(p,3.,.10)*np.minimum(t*1.5,1)[:,None]
    # holes: the sheet tears as it ages
    keep=samp(N('rough'),u/(k-1)*2.1+.2,t*.9+seed*.7)>-1.2+1.5*t/tmax-r.random(n)*.8
    return p[keep],v[keep],(np.exp(r.normal(size=n)*.6)*rad*(1+.6*t)*np.sqrt(np.clip(t/(.38*tmax),.04,1)))[keep]

# ---------- image helpers ----------
def gblur(img,s):
    if s<.35: return img
    h,w=img.shape[:2]; pad=int(min(3*s,400))+1; q=np.pad(img,((pad,pad),(pad,pad))+((0,0),)*(img.ndim-2),mode='constant')
    fy=np.fft.fftfreq(q.shape[0])[:,None]; fx=np.fft.rfftfreq(q.shape[1])[None]; g=np.exp(-2*PI**2*s*s*(fx*fx+fy*fy))
    if img.ndim==3: g=g[...,None]
    return np.fft.irfft2(np.fft.rfft2(q,axes=(0,1))*g,s=q.shape[:2],axes=(0,1))[pad:pad+h,pad:pad+w].astype(f4)
class Cam:
    def __init__(s,pos,R,lens,w,h):  # R columns right, up, back
        s.p=np.array(pos,float); s.R=np.array(R,float); s.f=lens/36*w; s.w=w; s.h=h
        y,x=np.mgrid[0:h,0:w]; d=np.stack([(x+.5-w/2)/s.f,-(y+.5-h/2)/s.f,-np.ones((h,w))],-1); s.cosz=1/np.linalg.norm(d,axis=-1)
        s.d=(d*s.cosz[...,None])@s.R.T
    def proj(s,P):
        c=(P-s.p)@s.R; z=-c[:,2]; zz=np.maximum(z,1e-3); return s.w/2+c[:,0]/zz*s.f,s.h/2-c[:,1]/zz*s.f,z
def beamprof(el,B):
    """brightness of a beam by angle above the horizontal: hard above, soft and long below"""
    e=np.degrees(el)-B['tilt']; return np.where(e>0,np.exp(-(e/1.1)**2),.72*np.exp(-(np.abs(e)/B['down'])**1.5)+.28*np.exp(-(e/1.6)**2))
def light_at(P,cam,L,M):
    """rgb light on drops: moon, sky, lamps, beams"""
    v=P-cam.p; r=np.linalg.norm(v,axis=1,keepdims=True); v=v/np.maximum(r,1e-3); c=v@M; g=.62
    ph=(1-g*g)/(1+g*g-2*g*c)**1.5*.30+.10; out=(L['moon']*ph)[:,None]*np.array([.97,.99,1.02])+L['amb']
    for q,col,I,dr in L['lamps']:
        e=P-q; r2=np.sum(e*e,1); sp=1. if dr is None else smooth(.30,.62,(e@dr)/np.sqrt(r2+.01)); out=out+(I*sp/(5.0+r2))[:,None]*np.array(col)
    B=L['beams']; e=P-B['pos']
    for h in B['dirs']:
        s_=e@h; n=np.array([-h[1],h[0],0]); w=.7+np.maximum(s_,0)*B['tan']; out=out+((s_>1)*np.exp(-((e@n)/w)**2)*beamprof(np.arctan2(e[:,2],np.maximum(s_,1)),B)*B['drop']/np.maximum(s_,40)**2*np.exp(-B['sig']*s_))[:,None]*np.array(B['col'])
    return out
def splat(cam,depth,parts,L,M,shutter=1/45,gain=1.):
    """accumulate drops into an alpha and colour layer; depth = distance along the ray"""
    h,w=cam.h,cam.w; sig=[.5,1.0,2.4,5.5,12.]; tau=[np.zeros(h*w) for _ in sig]; col=[np.zeros((h*w,3)) for _ in sig]; D=depth.ravel()
    for P,V,rad,dn,mist in parts:
        if len(P)==0: continue
        x,y,z=cam.proj(P); m=(z>.35)&(x>-60)&(x<w+60)&(y>-60)&(y<h+60); dn=np.broadcast_to(dn,m.shape)[m]; P=P[m];V=V[m];rad=rad[m]; z=z[m]
        if len(P)==0: continue
        C=light_at(P,cam,L,M); px=rad*cam.f/z; cl=np.searchsorted([.9,2.2,5.5],px); cl=np.where(np.random.default_rng(len(P)).random(len(P))<mist,4,cl); wt=np.minimum(PI*px**2,PI*16**2)*dn*gain
        x0,y0,_=cam.proj(P); x1,y1,_=cam.proj(P+V*shutter); ln=np.hypot(x1-x0,y1-y0); K=int(np.clip(np.percentile(ln,97)*.9+1,2,48))
        for k in range(K):
            q=P+V*shutter*((k+.5)/K-.5); xx,yy,zz=cam.proj(q); i=np.floor(xx).astype(int); j=np.floor(yy).astype(int); ok=(i>=0)&(i<w)&(j>=0)&(j<h)&(zz>.3)
            ix=(j*w+i)[ok]; r=np.linalg.norm(q[ok]-cam.p,axis=1); vis=r<D[ix]+.25; ix=ix[vis]; ww=(wt/K)[ok][vis]; cc=C[ok][vis]; kk=cl[ok][vis]
            for c in range(5):
                s_=kk==c
                if s_.any():
                    a=ix[s_]; b=ww[s_]; tau[c]+=np.bincount(a,b,h*w)
                    for ch in range(3): col[c][:,ch]+=np.bincount(a,b*cc[s_,ch],h*w)
    T=np.zeros((h,w)); Cc=np.zeros((h,w,3))
    for c in range(5):
        if tau[c].any(): f=sig[c]*(1 if c==0 else w/1290); T+=gblur(tau[c].reshape(h,w),f); Cc+=gblur(col[c].reshape(h,w,3),f)
    T=np.maximum(T,0); return 1-np.exp(-T),np.maximum(Cc,0)/np.maximum(T,1e-6)[...,None]
def beams(cam,depth,B):
    """light scattered to the eye by tall thin beams: narrow sideways, spread downwards, fading with distance by haze"""
    out=np.zeros(depth.shape); d=cam.d; O=cam.p-B['pos']; sg=B['sig']
    for h in B['dirs']:
        n=np.array([-h[1],h[0],0]); dn=d@n; on=O@n; t=-on/np.where(np.abs(dn)<1e-5,1e-5,dn); t=np.where(t>0,t,1e6); Px=O+d*t[...,None]; s=Px@h; ok=(s>.5)&(t<2e4); s=np.where(ok,s,1.); el=np.arctan2(Px[...,2],s); w=.45+s*B['tan']
        sl=np.sqrt(dn*dn+(w/(s+60))**2); seg=np.minimum(w/sl*1.77,900); u=Px/np.maximum(np.linalg.norm(Px,axis=-1,keepdims=True),1); c=-(u*d).sum(-1); g=.68; ph=(1-g*g)/(1+g*g-2*g*c)**1.5*.6+.35
        hz=np.clip(1+.16*samp(N('fbm'),s/900+h[0],el*3+h[1])+.07*samp(N('rough'),s/500+h[1],el*6),.5,1.6); fr=smooth(-1.,1.,(depth-t)/np.maximum(w/sl*.6,1.))
        out+=ok*beamprof(el,B)*seg/(w*(s+9.))*ph*hz*fr*np.exp(-sg*(s+t))*np.exp(-s/B['reach'])*smooth(.5,5,s)
    return out[...,None]*np.array(B['col'])*B['air']
def pointglow(cam,depth,q,I,sig):
    """haze lit by a lamp, exact sum along each ray"""
    e=q-cam.p; tp=cam.d@e; h=np.sqrt(np.maximum((e@e)-tp**2,.09)); return sig*I/12.57/h*(np.arctan((depth-tp)/h)+np.arctan(tp/h))*np.exp(-sig*(np.maximum(tp,0)+h))
def tonemap(x,ev):
    x=np.maximum(x*2**ev,0); lum=x@np.array([.2126,.7152,.0722]); y=x*.72+(lum*.28)[...,None] if False else x
    s=np.clip((y*(2.51*y+.03))/(y*(2.43*y+.59)+.14),0,1); m=np.max(y,-1,keepdims=True); des=smooth(1.2,9,m)*.75; s=s*(1-des)+np.max(s,-1,keepdims=True)*des
    return np.where(s<.0031308,s*12.92,1.055*np.maximum(s,1e-9)**(1/2.4)-.055)

