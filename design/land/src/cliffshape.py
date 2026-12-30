"""Our own cliff as a sheet: outward distance D(x,z) made of beds, joints, gullies, caves. World axes = layout A (x east, y north). Pure numpy."""
import numpy as np,json
f4=np.float32
LAY=[l for l in json.load(open('C:/Users/Michael/Documents/storm-ocean/design/layouts.json'))['layouts'] if l['id']=='A'][0]
COAST=np.array(LAY['cliffs'][0]['line'],float); X0,X1=-190.,50.
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def spec(n,beta,seed,lo=1,hi=None):
    r=np.random.default_rng(seed); k=np.fft.fftfreq(n)*n; kx,ky=np.meshgrid(k,k); kk=np.hypot(kx,ky); kk[0,0]=1; a=kk**-beta; a[kk<lo]=0
    if hi: a[kk>hi]=0
    q=np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(n,n)))*a)); return ((q-q.mean())/q.std()).astype(f4)
_n={}
def noise(u,v,seed=1,beta=1.8):
    """tile = 1 unit; roughly unit variance"""
    t=_n.setdefault((seed,beta),None)
    if t is None: t=_n[(seed,beta)]=spec(1024,beta,seed)
    u=np.asarray(u)*1024; v=np.asarray(v)*1024; i=np.floor(u); j=np.floor(v); fu=(u-i).astype(f4); fv=(v-j).astype(f4); i=i.astype(int)%1024; j=j.astype(int)%1024; i1=(i+1)%1024; j1=(j+1)%1024
    return (t[j,i]*(1-fu)+t[j,i1]*fu)*(1-fv)+(t[j1,i]*(1-fu)+t[j1,i1]*fu)*fv
def coasty(x):
    s=np.linspace(-1000,1000,4001); y=np.interp(s,COAST[:,0],COAST[:,1]); k=np.exp(-np.linspace(-3,3,121)**2/2); k/=k.sum(); y=np.convolve(np.pad(y,60,mode='edge'),k,'valid'); return np.interp(x,s,y)
def edges(rng,lo,hi,fn):
    e=[lo]
    while e[-1]<hi: e.append(e[-1]+fn(rng))
    return np.array(e)
class Beds:
    """beds: (thickness maker), blocks between vertical joints inside each bed"""
    def __init__(s,seed,fn,wid,sig,slope,miss,shale=0.,crack=0.):
        s.r=np.random.default_rng(seed); s.e=edges(s.r,-420,420,fn); s.seed=seed; s.wid=wid; s.sig=sig; s.slope=slope; s.miss=miss; s.shale=shale; s.crack=crack
    def at(s,x,b,crisp=1.):
        i=np.clip(np.searchsorted(s.e,b)-1,0,len(s.e)-2); D=np.zeros(x.shape,f4); tint=np.zeros(x.shape,f4); dj=np.full(x.shape,9.,f4); order=np.argsort(i.ravel(),kind='stable'); ii=i.ravel()[order]; cut=np.searchsorted(ii,np.arange(len(s.e))); xr=x.ravel(); br=b.ravel(); Dr=D.ravel(); tr=tint.ravel(); jr=dj.ravel(); prev=False
        for p in range(len(s.e)-1):
            m=order[cut[p]:cut[p+1] if p+1<len(cut) else None]
            r=np.random.default_rng((s.seed,p)); th=s.e[p+1]-s.e[p]; sh=r.random()<s.shale and not prev; prev=sh; t=r.normal()
            if len(m)==0: continue
            q=xr[m]; h=br[m]-s.e[p]; w=s.wid(th)*(np.exp(r.normal()*.55) if s.shale else 1.)
            if sh: Dr[m]=-r.uniform(.25,.8)*min(1.,th)+.12*noise(q/14,br[m]/9,5); tr[m]=-1.6; continue
            J=edges(r,-420,320,lambda g:w*np.exp(g.normal()*.45)); k=np.clip(np.searchsorted(J,q)-1,0,len(J)-2); n=len(J); off=r.normal(size=n)*s.sig(th); off-=(r.random(n)<s.miss)*s.sig(th)*r.uniform(1.5,3.2,n); sl=r.normal(size=n)*s.slope; vs=r.normal(size=n)*.10
            a=q-J[k]; c=J[k+1]-q; d=np.minimum(a,c); lim=(J[k+1]-J[k])
            Dr[m]=off[k]+sl[k]*np.clip(q-(J[k]+J[k+1])/2,-6,6)+vs[k]*(h-th/2)*.5; ch=np.minimum(.10*th,.22)*crisp; top=th-h
            Dr[m]-=np.maximum(0,ch-top)*1.2+np.maximum(0,ch-d)*.6; cr=(r.random(n)<s.crack)*r.uniform(.3,1.,n); Dr[m]-=cr[k]*np.exp(-(a/.16)**2)*min(1.2,.5*th+.2)
            tr[m]=t+.5*r.normal(size=n)[k]; jr[m]=d
        return D,tint,dj
L1=Beds(21,lambda g:g.uniform(26,48),lambda t:19.,lambda t:2.7,.30,.10)
L2=Beds(22,lambda g:g.uniform(2.5,9),lambda t:1.1*t+3.,lambda t:.13*t+.25,.12,.12,crack=.35)
L3=Beds(23,lambda g:np.clip(np.exp(g.normal()*.8-.25),.18,2.6),lambda t:1.3*t+1.0,lambda t:.13*t**.6+.03,.08,.09,shale=.28,crack=.25)
L4=Beds(24,lambda g:g.uniform(.14,.95),lambda t:2.4*t+.8,lambda t:.10*t+.035,.13,.14,shale=.12,crack=.12)      # small blocks, only for the near patch
FAULT=[(-128,3.5,.06),(-41,-4.,-.10),(12,2.2,.05)]      # x at sea level, throw, lean: gullies follow these
GUL=[(-150,11,17,.36),(-47,13,23,.10),(6,9,13,-.05),(-104,6,7,.38),(-182,6,8,.36),(-230,13,18,.04),(85,12,17,-.05),(140,8,9,.04)]   # x, half width, depth, lean
CAVE=[(-150,5.,11,13),(-46,7.5,15,17),(-112,4.,5.5,8),(-15,3.2,4.5,7),(26,4.5,6.5,9)]   # x, half width, height, depth
def top(x):
    """height of the turf edge, layout A: 70 m"""
    return 70+1.6*noise(x/300,.31,7)+.5*noise(x/60,.7,8)-2.4*np.exp(-((x+41)/14)**2)-1.6*np.exp(-((x+114)/11)**2)
def turf(x):
    """lower edge of the turf, its thickness (1 to 3 m), how far it has slumped down the face"""
    th=np.clip(1.9+.7*noise(x/70,.3,50)+.35*noise(x/16,.6,51,1.4),1.,3.2); sl=11*ss(.55,1.7,noise(x/95,.45,52))
    for xg,h in((-128,9),(-41,13),(12,7),(-86,5)): sl=np.maximum(sl,h*np.exp(-((x-xg-3.*noise(x/40,.8,54))/6.5)**4))
    return top(x)-th-sl-.45*noise(x/6,.2,55,1.3)*(.4+.12*sl),th,sl
_xs=np.linspace(-700,600,5201)
def _dip(x):
    """slope of the beds along the cliff: folded Old Red Sandstone, mostly 55 to 75 degrees, one tight arch near x=-30"""
    s=.92+.20*noise(x/400,.13,9); return s-1.75*np.exp(-((x+22)/21)**2)
_F=np.cumsum(_dip(_xs))*(_xs[1]-_xs[0]); _F-=np.interp(-60,_xs,_F); CZ=.40
def bedcoord(x,z,near=False):
    """b = across the beds, a = along the beds (cross joints)"""
    X=x+4*noise(z/150,x/600,36,1.8 if not near else 3.)-.10*(z-40); b=CZ*z-np.interp(X,_xs,_F)+.9*noise(x/75,z/75,9,1.8 if not near else 3.)+(0 if near else .10)*noise(x/18,z/18,10); d=np.interp(X,_xs,_dip(_xs)); n=np.hypot(d,CZ); a=.90*z+.43*X; return b,a
def face(x,z,H=None,gul=1.,near=False):
    """outward distance from the coast line, bed tint"""
    wx=x+(.7 if not near else .5)*noise(x/60,z/60,11,1.8 if not near else 3.)+(0 if near else .16)*noise(x/11,z/11,12,1.5); wz=z+(0 if near else .17)*noise(x/14,z/14,13,1.5); b,al=bedcoord(wx,wz,near); b0=wz-.10*(wx+60)+2.2*noise(x/420,.13,9)+8*noise(x/75,z/75,38); H=top(x) if H is None else H
    c_=.25 if near else 1.; a1,_,_=L1.at(wx-.25*wz,b0,c_); a2,t2,_=L2.at(al,b,c_); a3,t3,_=L3.at(al,b,c_); D=a1+a2+a3+3.2*noise(x/190,z/330,33,1.8 if not near else 3.)+1.1*noise(x/60,z/80,34,1.8 if not near else 3.)
    D-=.075*z; low=1-ss(6,30,z)
    for lv,dep in((20,2.0),(44,2.4)):       # big benches
        D-=dep*np.clip(.65+.6*noise(x/170,lv*.13,14),0,1.6)*ss(-6,6,b0-lv+9*noise(x/50,z/50,37))
    _,th,sl=turf(x); D-=np.maximum(0,z-(H-th-1.25*sl-1.5))*(.18+.75*ss(0,7,sl))          # brow: steep up to the turf, laid back where it slumped
    for xg,w,d,le in GUL:
        c=np.abs(wx-xg-le*z+1.2*noise(x/70,z/45,17,1.8 if not near else 3.))/(w*(.55+.55*np.clip(z/65,0,1)+.12*noise(z/60,xg*.1,18))); D-=gul*d*np.clip(1-c,0,1)**.75*(1-.35*np.clip(z/70,0,1))
    D+=L4.at(al,b,.3)[0] if near else .10*noise(x/9,z/9,19,1.5)+.02*noise(x/2.3,z/2.3,20,1.3)      # near: only flat planes, no lumpy noise
    D-=np.exp(-((z-2.6)/2.1)**2)*np.clip(.9+.9*noise(x/90,.4,24),0,2.5)                     # wave notch
    for xc,w,h,d in CAVE:
        q=((wx-xc-.25*z+.5*noise(x/25,z/25,25))/w)**2+(np.maximum(z+1,0)/h)**2; D-=gul*d*np.sqrt(np.clip(1-q,0,1))
    r=np.random.default_rng(77); J=edges(r,-420,320,lambda g:g.uniform(2.5,9)); k=np.clip(np.searchsorted(J,wx)-1,0,len(J)-1); hh=r.uniform(-2.4,1.9,len(J))[k]; ww=r.uniform(2,8,len(J))[k]   # broken shelf at the waterline
    D+=ww*(z<hh+.10*(x-J[k])); D+=np.maximum(0,-z-1)*.6
    return D,.6*t3+.4*t2,(b,al)
def blur(D,sx,sz):
    """gaussian along both axes, sigma in cells"""
    for ax,sg in((0,sz),(1,sx)):
        n=int(max(1,round(3*sg))); k=np.exp(-np.arange(-n,n+1)**2/(2*sg*sg)); k/=k.sum(); q=np.pad(D,[(n,n) if i==ax else (0,0) for i in(0,1)],mode='edge'); r=np.zeros(D.shape,f4)
        for i,w in enumerate(k): r+=w*(q[i:i+D.shape[0]] if ax==0 else q[:,i:i+D.shape[1]])
        D=r
    return D
HT=80.      # rows are spread over this height
def sheet(res=.15,topn=110,zlo=-10,win=None,wide=True,push=None,lip=0.,near=False):
    """grid of points P(rows,cols,3), attrs. wide adds coarse coast on both sides; win=(x0,x1,zmax,res) is a fine patch for close views"""
    x=np.arange(X0,X1+1e-6,res); zs=np.arange(0,1+1e-9,res/HT)
    if win:
        a,b,zm,rf=win; x=np.concatenate([np.arange(X0,a,res),np.arange(a,b,rf),np.arange(b,X1+1e-6,res)]); zs=np.concatenate([np.arange(0,(zm-zlo)/HT,rf/HT),np.arange((zm-zlo)/HT,1+1e-9,res/HT)])
    if wide: x=np.concatenate([np.arange(-290,X0-.01,max(.3,res)),x,np.arange(X1+max(.3,res),230,max(.3,res))])
    zs[-1]=1.; H=top(x); z=zlo+zs[:,None]*(H-zlo); xx=np.broadcast_to(x,z.shape).copy(); D,tint,b=face(xx,z,near=near); y0=coasty(x)
    rf=win[3] if win else res; cell=.24/rf; D=np.minimum(D,blur(D,cell*(.55 if rf>.1 else .3),cell*(.55 if rf>.1 else .3))+.05)if not near else blur(D,1.1,1.1)      # wear convex corners, keep cracks sharp
    if push is not None: D=D-push(xx,z)
    B=blur(D,1.6/rf,1.6/rf); hollow=np.clip((B-D)/1.2,-1,1); D=D+(0 if near else .010)*noise(xx/1.7,z/1.7,35,1.2)
    zt,th,sl=turf(x); tf=z>zt; q=np.maximum(z-zt,0); Ds=blur(D,1.3/rf,1.3/rf); R=np.minimum(1.7,th*.85); rr=np.clip((z-(H-R))/R,0,1); ov=.45+.22*noise(x/22,.9,56)+.35*noise(x/5,.4,57,1.3)*.5
    lump=.16*noise(xx/7,z/7,53,1.2)+(.10*noise(xx/1.9,z/1.9,60,1.1) if near else 0); D=np.where(tf,Ds+np.maximum(ov,.15)*np.sqrt(np.clip(q/.6,0,1))+lip-1.15*R*(1-np.sqrt(1-rr**2))+lump,D); tint=np.where(tf,0,tint); hollow=np.where(tf,0,hollow)      # turf lip: thick roll of grass hanging over the rock
    P=np.stack([xx,y0-D,z],-1); u=(np.linspace(0,1,topn+1)[1:]**2.2*85)[:,None]; xt=np.broadcast_to(x,(topn,len(x))); ye=P[-1,:,1]; n_=int(round(3.5/float(np.median(np.diff(x))))); w_=np.exp(-np.linspace(-3,3,2*n_+1)**2/2); w_/=w_.sum(); ys=np.convolve(np.pad(ye,n_,mode='edge'),w_,'valid'); yt=ye+u+(ys-ye)*(1-np.exp(-u/.9)); g_=np.linspace(x[0],x[-1],900); k_=np.exp(-np.linspace(-3,3,151)**2/2); k_/=k_.sum(); yb=np.interp(x,g_,np.convolve(np.pad(np.interp(g_,x,ye),75,mode='edge'),k_,'valid')); uu=np.maximum(yt-yb+4,0)      # the hill behind follows the smooth coast, not every corner
    k=np.minimum(u/6,1); zt=H+k*(.35*noise(xt/28,yt/28,30)+.6*noise(xt/110,yt/110,31))+k*(12+4*noise(xt/130,.15,58))*(1-np.exp(-uu/24))+(.17*noise(xt/6.3,yt/6.3,59,1.3)+.16*noise(xt/21,yt/21,60,1.2))*k
    P=np.concatenate([P,np.stack([xt,yt,zt],-1)]).astype(f4); z0=np.zeros((topn,len(x)),f4); return P,dict(tint=np.concatenate([tint,z0]),top=np.concatenate([tf.astype(f4),z0+1]),hollow=np.concatenate([hollow,z0]),ba=np.concatenate([b[1],z0]).astype(f4),bb=np.concatenate([b[0],z0]).astype(f4)),x
def quads(r,c):
    i=np.arange((r-1)*c).reshape(r-1,c)[:,:-1].ravel(); return np.stack([i,i+1,i+c+1,i+c],1)

def headland(res=.2,topn=70,zlo=-10,G=31.1):
    """low headland of layout A, wrapped round its tip; tower stands at (-380,197) on ground G m up"""
    pts=COAST[(COAST[:,0]>=-460)&(COAST[:,0]<=-275)]; seg=np.r_[0,np.cumsum(np.hypot(*np.diff(pts,axis=0).T))]; t=np.linspace(0,seg[-1],2000); q=np.stack([np.interp(t,seg,pts[:,i]) for i in(0,1)],1); n=160; k=np.exp(-np.linspace(-3,3,2*n+1)**2/2); k/=k.sum()
    q=np.stack([np.convolve(np.pad(q[:,i],n,mode='reflect',reflect_type='odd'),k,'valid') for i in(0,1)],1); s=np.arange(0,seg[-1],res); q=np.stack([np.interp(s,t,q[:,i]) for i in(0,1)],1); d=np.gradient(q,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True); N=np.stack([d[:,1],-d[:,0]],1)
    H=G-1.5+42*ss(262,372,q[:,1])+.8*noise(s/90,.2,44); zs=np.linspace(0,1,int(42/res))[:,None]; z=zlo+zs*(H-zlo); X=-215+s*.62; xx=np.broadcast_to(X,z.shape).copy(); D,tint,b=face(xx,z,H+5,.3); D=D*.8-1.; c=.24/res; D=np.minimum(D,blur(D,c,c)+.05); B=blur(D,1.6/res,1.6/res); hol=np.clip((B-D)/1.2,-1,1)
    P=np.concatenate([q[None]+N[None]*D[...,None],z[...,None]],-1); e=P[-1]; sp=np.stack([-380+.0*e[:,0],np.clip(e[:,1],197,345)],1); u=(np.linspace(0,1,topn+1)[1:]**1.5)[:,None]; T=e[None,:,:2]*(1-u[...,None])+sp[None]*u[...,None]; r=np.hypot(T[...,0]+380,T[...,1]-203); dst=u*np.hypot(*(e[:,:2]-sp).T); zt=e[:,2]+(G+42*ss(262,372,T[...,1])-e[:,2]+2.5*ss(0,1,u)*ss(22,36,r))*ss(0,5,dst)+.35*noise(T[...,0]/30,T[...,1]/30,45)*ss(13,21,r)*ss(0,3,dst); zt=zt*ss(13,21,r)+G*(1-ss(13,21,r))
    P=np.concatenate([P,np.concatenate([T,zt[...,None]],-1)]).astype(f4); z0=np.zeros((topn,len(s)),f4); return P,dict(tint=np.concatenate([tint,z0]),top=np.concatenate([np.zeros_like(tint),z0+1]),hollow=np.concatenate([hol,z0]),ba=np.concatenate([b[1],z0]).astype(f4),bb=np.concatenate([b[0],z0]).astype(f4))
def block(seed,rough=.05):
    """one fallen block: a box cut by random planes, then worn. unit size"""
    r=np.random.default_rng(seed); n=26; u=np.linspace(-1,1,n); F=[]; V=[]
    for ax in range(3):
        for sg in(-1,1):
            a,b=np.meshgrid(u,u); p=np.zeros((n*n,3)); p[:,ax]=sg; p[:,(ax+1)%3]=a.ravel()*sg; p[:,(ax+2)%3]=b.ravel(); F.append(quads(n,n)+len(V)*n*n); V.append(p)
    V=np.concatenate(V); V/=np.linalg.norm(V,axis=1,keepdims=True); dim=np.array([1,r.uniform(.5,.85),r.uniform(.3,.6)]); N=[np.eye(3)[i]*s for i in range(3) for s in(-1,1)]; h=[dim[i//2]*r.uniform(.85,1.05) for i in range(6)]
    for i in range(7): v=r.normal(size=3); v/=np.linalg.norm(v); N.append(v); h.append(np.abs(v*dim).sum()*r.uniform(.70,.92))
    N=np.array(N)+r.normal(size=(13,3))*.06; h=np.array(h); c=(V@N.T)/h; p=16.; R=1/(np.sum(np.clip(c,0,None)**p,1)**(1/p)); P=V*R[:,None]; k=P*.6; R=1+rough*noise(k[:,0]+k[:,2]*.7+seed*.1,k[:,1]-k[:,2]*.4,70,1.5); return P*R[:,None],np.concatenate(F)
