"""Storyboard stand-in maths: noise, sea, sky, spray, haze, grading. Throwaway, not scene code."""
import numpy as np
PI=np.pi; f4=np.float32
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def bearing(b,alt=0):
    b=np.radians(b); a=np.radians(alt); return np.array([np.sin(b)*np.cos(a),np.cos(b)*np.cos(a),np.sin(a)])
MOON=bearing(280,20); WIND=bearing(60)[:2]; WPERP=np.array([-WIND[1],WIND[0]])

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

# ---------- sky ----------
def sky(d,st):
    """radiance for unit directions d (...,3). st: cover, thick, vis (moon 0..1), seed"""
    z=np.maximum(d[...,2],0); cosm=np.clip(d@MOON,-1,1); ang=np.degrees(np.arccos(cosm)); q=st.get('seed',0)*.137
    px=d[...,0]/(z+.10); py=d[...,1]/(z+.10); U=px*WIND[0]+py*WIND[1]; V=px*WPERP[0]+py*WPERP[1]
    n=N('cloud'); w=samp(n,U/60+q,V/60+.4); lowres=smooth(.0,.16,z)
    big=samp(n,U/34+q+w*.012,V/22+q*2+w*.012); fine=samp(N('rough'),U/9+w*.03,V/5.5+q); f3=samp(N('rough'),U/3.1+w*.05,V/2.2+q)
    c=st.get('cover',.5); D=big+.33*fine*lowres+.13*f3*lowres
    lift=st.get('clear',1.)*(1.5*np.exp(-(ang/5.)**2)+.7*np.exp(-(ang/15.)**2))        # opening round the moon
    if st.get('vis',1)<.3: lift=-1.6*np.exp(-(ang/13.)**2)
    t1=np.maximum(D+(c-.5)*3.2-lift,0)**1.25*st.get('thick',1.5)
    t2=np.clip(.55+.38*samp(n,U/19+.3+w*.03,V/14+q)+.2*f3*lowres,.12,3)*st.get('veil',.55)
    vis=st.get('vis',1.); vg=.05+.95*vis
    glow=vg*(.42*np.exp(-ang/1.2)+.20*np.exp(-ang/3.8)+.060*np.exp(-ang/13)+.013*np.exp(-ang/42))+.0050
    ring=vg*.055*np.exp(-((ang-2.6)/.9)**2)
    T1=np.exp(-t1); T2=np.exp(-t2)
    L=(.0012+.01*vg*np.exp(-ang/10))*T1*T2+(glow+ring)*(1-T2)*1.05*T1+glow*1.5*t1*np.exp(-1.05*t1)+.0022*(1-T1)*(1+.5*np.tanh(D))
    col=L[...,None]*np.array([.955,.985,1.03],f4)
    col=col+ring[...,None]*(1-T2[...,None])*T1[...,None]*np.array([.25,.08,-.08],f4)
    disc=smooth(.285,.245,ang)*(T1*T2)**.6*vis
    hz=smooth(.17,.0,d[...,2])[...,None]*st.get('haze',.85); col=col*(1-hz)+fogcol(d,st)*hz
    return col.astype(f4),disc.astype(f4)
def fogcol(d,st):
    ang=np.degrees(np.arccos(np.clip(d@MOON,-1,1))); vg=.10+.90*st.get('vis',1)
    return ((.0030+vg*(.020*np.exp(-ang/16)+.0085*np.exp(-ang/50)))[...,None]*np.array([.97,.99,1.02])).astype(f4)
def moondisc(ang2):  # unused detail hook
    return 1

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
def light_at(P,cam,L):
    """rgb light on drops: moon, sky, lamps, beams"""
    v=P-cam.p; r=np.linalg.norm(v,axis=1,keepdims=True); v=v/np.maximum(r,1e-3); c=v@MOON; g=.62
    hg=(1-g*g)/(1+g*g-2*g*c)**1.5*.30+.10
    out=(L['moon']*hg)[:,None]*np.array([.95,.98,1.03])+L['amb']
    for q,col,I in L['lamps']:
        e=P-q; out=out+(I/(2.0+np.sum(e*e,1)))[:,None]*np.array(col)
    if L['beams']:
        for b in L['beams']['dirs']:
            e=P-L['beams']['pos']; s_=e@b; ra=np.linalg.norm(e-s_[:,None]*b,axis=1); w=1.0+np.maximum(s_,0)*L['beams']['tan']
            out=out+((s_>0)*np.exp(-(ra/w)**2)*L['beams']['I']*60/(w*w+20)*np.exp(-s_/900))[:,None]*np.array([1.,.97,.9])
    return out
def splat(cam,depth,parts,L,shutter=1/40,gain=1.):
    """accumulate drops into an alpha and colour layer; depth = distance along the ray"""
    h,w=cam.h,cam.w; sig=[.55,1.3,3.2,8.,15.]; tau=[np.zeros(h*w) for _ in sig]; col=[np.zeros((h*w,3)) for _ in sig]; D=depth.ravel()
    for P,V,rad,dens in parts:
        if len(P)==0: continue
        x,y,z=cam.proj(P); m=(z>.35)&(x>-60)&(x<w+60)&(y>-60)&(y<h+60); dens=np.broadcast_to(dens,m.shape)[m]; P=P[m];V=V[m];rad=rad[m]; z=z[m]
        if len(P)==0: continue
        C=light_at(P,cam,L); px=rad*cam.f/z; cl=np.searchsorted([.9,2.2,5.5],px); cl=np.where(np.random.default_rng(len(P)).random(len(P))<.30,4,cl); wt=np.minimum(PI*(rad*cam.f/z)**2,PI*20**2)*dens*gain
        x0,y0,_=cam.proj(P); x1,y1,_=cam.proj(P+V*shutter); ln=np.hypot(x1-x0,y1-y0); K=int(np.clip(np.percentile(ln,97)*.9+1,2,48))
        for k in range(K):
            q=P+V*shutter*((k+.5)/K-.5); xx,yy,zz=cam.proj(q); i=np.floor(xx).astype(int); j=np.floor(yy).astype(int); ok=(i>=0)&(i<w)&(j>=0)&(j<h)&(zz>.3)
            ix=(j*w+i)[ok]; r=np.linalg.norm(q[ok]-cam.p,axis=1); vis=r<D[ix]+.25; ix=ix[vis]
            ww=(wt/K)[ok][vis]; cc=C[ok][vis]; kk=cl[ok][vis]
            for c in range(5):
                s_=kk==c
                if s_.any():
                    a=ix[s_]; b=ww[s_]; tau[c]+=np.bincount(a,b,h*w)
                    for ch in range(3): col[c][:,ch]+=np.bincount(a,b*cc[s_,ch],h*w)
    T=np.zeros((h,w)); Cc=np.zeros((h,w,3))
    for c in range(5):
        if tau[c].any(): T+=gblur(tau[c].reshape(h,w),sig[c]*(1 if c==0 else w/1290)); Cc+=gblur(col[c].reshape(h,w,3),sig[c]*(1 if c==0 else w/1290))
    T=np.maximum(T,0); a=1-np.exp(-T); return a,np.maximum(Cc,0)/np.maximum(T,1e-6)[...,None]
def beams(cam,depth,B,st):
    """closed form light along each ray crossing a soft round beam in haze"""
    out=np.zeros(depth.shape+(3,)); d=cam.d; O=cam.p-B['pos']
    for b in B['dirs']:
        c=d@b; den=np.maximum(1-c*c,4e-3); od=d@O; ob=O@b; t=(c*ob-od)/den; s=(ob-c*od)/den
        t=np.maximum(t,0); s=np.maximum(t*c+ob,0)
        P=O+d*t[...,None]-b*s[...,None]; dist2=np.sum(P*P,-1); w=.55+s*B['tan']; sin=np.sqrt(np.maximum(den,(w/np.maximum(s+30,30))**2))
        q=cam.p+d*t[...,None]; haze=np.clip(1+.34*samp(N('fbm'),s/700+b[0],P[...,2]/900+b[1])+.20*samp(N('rough'),s/420+b[1],P[...,2]/300),.3,2.2); haze=1+(haze-1)*np.clip((sin-.12)*2.5,0,1)
        front=smooth(-1.5,1.5,(depth-t)/np.maximum(w,1)); g=.72; ph=(1-g*g)/(1+g*g+2*g*c)**1.5*.5+.42
        core=np.exp(-dist2/(w*w))+.22*np.exp(-dist2/(w*w*7))
        out+=(core/w/sin*haze*front*ph*np.exp(-s/B['reach'])*smooth(.2,3,s+t*0))[...,None]*np.array([1.,.975,.92])
    return out*B['I']*B['haze']
def tonemap(x,ev):
    x=np.maximum(x*2**ev,0); lum=x@np.array([.2126,.7152,.0722]); y=x*.72+(lum*.28)[...,None] if False else x
    s=np.clip((y*(2.51*y+.03))/(y*(2.43*y+.59)+.14),0,1); m=np.max(y,-1,keepdims=True); des=smooth(1.2,9,m)*.75; s=s*(1-des)+np.max(s,-1,keepdims=True)*des
    return np.where(s<.0031308,s*12.92,1.055*np.maximum(s,1e-9)**(1/2.4)-.055)

# ---------- cloud deck you can fly through ----------
def noise3(n,beta,seed):
    r=np.random.default_rng(seed); k=np.fft.fftfreq(n)*n; a,b,c=np.meshgrid(k,k,k,indexing='ij'); kk=np.sqrt(a*a+b*b+c*c); kk[0,0,0]=1; am=kk**-beta; am[kk<2]=0
    v=np.real(np.fft.ifftn(np.fft.fftn(r.normal(size=(n,)*3))*am)); return (v/v.std()).astype(f4)
_V={}
def s3(p,sc):
    if 'v' not in _V: _V['v']=noise3(96,2.35,8)
    t=_V['v']; n=96; q=p/sc*n; i=np.floor(q); f=(q-i).astype(f4); i=i.astype(int)%n; j=(i+1)%n; x,y,z=i.T; X,Y,Z=j.T; a,b,c=f.T
    return ((t[x,y,z]*(1-a)+t[X,y,z]*a)*(1-b)+(t[x,Y,z]*(1-a)+t[X,Y,z]*a)*b)*(1-c)+((t[x,y,Z]*(1-a)+t[X,y,Z]*a)*(1-b)+(t[x,Y,Z]*(1-a)+t[X,Y,Z]*a)*b)*c
def cdens(p,base,top,cov,fine=True):
    h=(p[:,2]-base)/(top-base); env=smooth(0,.22,h)*smooth(1,.45,h); q=p.copy(); q[:,2]*=1.6
    d=1.25*s3(q,1300.)+.55*s3(q+31,370.)
    if fine: d=d+.26*s3(q+77,95.)
    return np.maximum(d+cov*2.4-1.2-(1-env)*2.6,0)*env
def clouds(cam,depth,base,top,cov,vis,k=.028,steps=110,ds=2):
    h,w=cam.h//ds,cam.w//ds; d=cam.d[ds//2::ds,ds//2::ds][:h,:w].reshape(-1,3); D=depth[ds//2::ds,ds//2::ds][:h,:w].ravel(); o=cam.p
    dz=np.where(np.abs(d[:,2])<1e-4,1e-4,d[:,2]); a=(base-o[2])/dz; b=(top-o[2])/dz; t0=np.maximum(np.minimum(a,b),0); t1=np.minimum(np.minimum(np.maximum(a,b),D),5200); n=len(d)
    T=np.ones(n); C=np.zeros(n); r=np.random.default_rng(3).random(n); c=d@MOON; g=.4; ph=(1-g*g)/(1+g*g-2*g*c)**1.5*.55+.35
    for i in range(steps):
        u0=((i)/steps)**2; u1=((i+1)/steps)**2; L=t1-t0; t=t0+L*(u0+(u1-u0)*r); dt=L*(u1-u0); m=(L>0)&(T>.01)
        if not m.any(): break
        p=o+d[m]*t[m,None]; q=cdens(p,base,top,cov); on=q>0; mi=np.flatnonzero(m)[on]
        if len(mi)==0: continue
        p=p[on]; q=q[on]; od=np.zeros(len(p))
        for s_ in (18,55,120): od+=cdens(p+MOON*s_,base,top,cov,False)*(24,48,85)[(18,55,120).index(s_)]
        od*=k; li=vis*(np.exp(-od)*.8+.2*np.exp(-od*.22))*ph[mi]*.034+.0016+.002*smooth(base,top,p[:,2]); a_=1-np.exp(-q*k*dt[mi]); C[mi]+=T[mi]*a_*li; T[mi]*=1-a_
    up=lambda q:np.kron(q.reshape(h,w),np.ones((ds,ds)))
    def fit(q):
        q=gblur(q.reshape(h,w).astype(f4),.8); yy=(np.arange(cam.h)+.5)/ds-.5; xx=(np.arange(cam.w)+.5)/ds-.5; y0=np.clip(np.floor(yy).astype(int),0,h-2); x0=np.clip(np.floor(xx).astype(int),0,w-2); fy=np.clip(yy-y0,0,1)[:,None]; fx=np.clip(xx-x0,0,1)[None]
        return (q[y0][:,x0]*(1-fx)+q[y0][:,x0+1]*fx)*(1-fy)+(q[y0+1][:,x0]*(1-fx)+q[y0+1][:,x0+1]*fx)*fy
    return fit(T),fit(C)[...,None]*np.array([.96,.985,1.03])
