"""python comp.py ids=a,b set=full out=DIR q=1    mixes the separately rendered lights, then adds air, beams, spray, rain and camera"""
import sys,os,json,time,hashlib,numpy as np,OpenImageIO as oiio
from lib import *; from sky import *; import scenes as SN; from prep import boltlum
A=dict(a.split('=',1) for a in sys.argv[1:]); TMP=os.environ['LOOKTMP']; RD=os.path.join(TMP,A.get('set','full')); OUT=A['out']; HALF=int(A.get('q',1))
def up2(q,H,W,ds):
    h,w=q.shape[:2]; yy=(np.arange(H)+.5)/ds-.5; xx=(np.arange(W)+.5)/ds-.5; y0=np.clip(np.floor(yy).astype(int),0,h-2); x0=np.clip(np.floor(xx).astype(int),0,w-2); fy=np.clip(yy-y0,0,1)[:,None]; fx=np.clip(xx-x0,0,1)[None]
    if q.ndim==3: fy=fy[...,None]; fx=fx[...,None]
    return ((q[y0][:,x0]*(1-fx)+q[y0][:,x0+1]*fx)*(1-fy)+(q[y0+1][:,x0]*(1-fx)+q[y0+1][:,x0+1]*fx)*fy).astype(f4)
def key(*a): return hashlib.md5(repr(a).encode()).hexdigest()[:12]
def layer(g,l): z=np.load(f'{RD}/L-{g}-{l.replace(":","_")}.npz'); return z['rgb']
def halo_cam(W,H):
    fw=bearing(281,21.5); rt=np.cross(fw,[0,0,1.]); rt/=np.linalg.norm(rt); u=np.cross(rt,fw); return Cam((0,0,12.),np.stack([rt,u,-fw],1),46,W,H)
def skyimg(name,K,tag,flash=None):
    f=f'{RD}/sky-{name}-{tag}-{flash}-{HALF}-{key(sorted(SN.SKY[name].items(),key=str),str(SN.FLASH.get(flash)))}.npz'
    if not os.path.exists(f):
        st=SN.SKY[name]; M=SN.moonof(name); d=K.d[HALF//2::HALF,HALF//2::HALF].reshape(-1,3); s=K.d[HALF//2::HALF,HALF//2::HALF].shape[:2]; c,T,F=sky(d,st,M,SN.FLASH[flash] if flash else None,steps=150 if 'ring' in st else 72)
        a=[c.reshape(*s,3),T.reshape(s),F.reshape(s)]; a=[gblur(q.astype(f4),.55) if HALF==1 else q for q in a]; a=[up2(q,K.h,K.w,HALF) if HALF>1 else q for q in a]; np.savez(f,c=a[0],T=a[1],F=a[2])
    z=np.load(f); return z['c'],z['T'],z['F']
def rainparts(K,p,G,rg):
    out=[]; r=p['rain']; ty=p.get('rtype','plain')
    if r<=0: return out
    n0,rad,w,vz,dn={'plain':(26000,.0032,17,-9,.5),'steady':(26000,.0040,15,-10,.55),'drizzle':(160000,.0019,11,-3.2,.55),'sheets':(26000,.0056,34,-13,.50)}[ty]; n=int(n0*r)
    dist=2.5+60*rg.random(n)**.6; xx=rg.random(n)*K.w*1.3-.15*K.w; yy=rg.random(n)*K.h*1.4-.2*K.h; dl=np.stack([(xx-K.w/2)/K.f,-(yy-K.h/2)/K.f,-np.ones(n)],-1)@K.R.T; P=K.p+dl*dist[:,None]
    c=G['Mn'][:3,3]+[0,0,5.]; n2=int(80000*min(r,1.6)*(1.8 if ty=='sheets' else 1)); P2=c+rg.normal(size=(n2,3))*np.array([9,9,5.])        # rain close to the lamps
    P=np.concatenate([P,P2]); d2=np.r_[dist,np.full(n2,40.)]; V=np.zeros((len(P),3)); V[:,:2]=WIND*w+rg.normal(size=(len(P),2))*1.5; V[:,2]=vz; d=np.full(len(P),dn)
    if ty=='sheets':
        u=P[:,:2]@WPERP+.5*P[:,2]; v=P[:,:2]@WIND-2.2*P[:,2]; d=d*np.clip(.75+.95*samp(N('low'),u/210,v/260)+.35*samp(N('fbm'),u/60,v/190),.04,2.6)
    out.append((P,V,np.full(len(P),rad)*np.sqrt(d2/6),d,0.)); return out
def sheets(c,K,dep,fc,sc):
    """curtains of rain blown past at three distances"""
    H,W=dep.shape; yy,xx=np.mgrid[0:H,0:W]/W; a=np.radians(58); u=xx*np.cos(a)-yy*np.sin(a); v=xx*np.sin(a)+yy*np.cos(a)
    for i,(dist,al,s) in enumerate(((420,.34,.9),(170,.24,1.6),(75,.13,2.8))):
        n=.34*samp(N('fbm'),u*1.5/s+.31*i,v*.28/s+.2)+.10*samp(N('rough'),u*2.3/s+.4*i,v*.10/s+.5); t=al*np.clip(.55+n,0,2.2)*smooth(dist*.75,dist*1.3,dep); c=c*(1-t[...,None])+(fc*1.25+.004)*t[...,None]
    return c
def scene(id,p):
    """linear light of the whole picture, before any camera"""
    q={k:v for k,v in p.items() if k not in('ev','look')}; f=f'{RD}/lin-{HALF}-{key(sorted(q.items()),SN.SKY[p["sky"]].items(),open(__file__).read(),os.path.getmtime(f'{RD}/L-{p["geo"]}-boat_{p["lk"]}.npz'),str(SN.FLASH),str(SN.CURT.get(p['sky'])),os.path.getmtime(f'{TMP}/env-{p["sky"]}.npz'))}.npy'
    if os.path.exists(f): return np.load(f)
    G=np.load(f'{RD}/geo-{p["geo"]}.npz'); W,H=int(G['W']),int(G['H']); st=SN.SKY[p['sky']]; M=SN.moonof(p['sky']); e=np.load(f'{TMP}/env-{p["sky"]}.npz'); sh=(e['shadow'],float(e['R'])); lit=float(e['lit']); sig=3.912/(p['vis']*1000)
    if p.get('halo'):
        K=halo_cam(W,H); c,T,_=skyimg(p['sky'],K,'halo'); ang=np.degrees(np.arccos(np.clip(K.d@M,-1,1))); s=c+(smooth(.275,.245,ang)*np.clip(T,0,1)**.8*14.)[...,None]*np.array([1.,.985,.95])*(1-.16*np.clip(samp(N('fbm'),K.d[...,0]*32,K.d[...,2]*32),0,2))[...,None]; np.save(f,s); return s
    K=Cam(G['pos'],G['Rm'],float(G['lens']),W,H); z=np.load(f'{RD}/L-{p["geo"]}-boat_{p["lk"]}.npz'); al=np.clip(z['a'],0,1)[...,None]; Z=z['z']; dep=np.where(Z>5e4,1e5,Z/K.cosz); X=K.p+K.d*np.minimum(dep,2e4)[...,None]
    s_=np.ones((H,W)); mk=f'moon:{st["moonB"]}:{st["moonA"]}'; bcol=np.array(p.get('beamcol',(1.,.985,.95))); C=np.zeros((H,W,3)); mL=C.copy()
    if p['moon']*st['moon']>.02: 
        s_=shadowat(sh,X[...,0]-0*X[...,2],X[...,1]); r=np.linalg.norm(X[...,:2],axis=-1); s_=.05+.95*np.clip(s_,0,1)**(p.get('contrast',1.)); nr=smooth(260,60,r)*(.35 if 'contrast' in p else .5); s_=s_*(1-nr)+nr; s_=np.ones_like(s_) if p.get('noshadow') else s_; s_=s_*(np.exp(-sig*MISTH/M[2])+.10*(1-np.exp(-sig*MISTH/M[2])))/.77; C+=layer(p['geo'],mk)*s_[...,None]*p['moon']*st['moon']; mL=C.copy()
    C+=layer(p['geo'],'sky:'+p['sky'])*p['skyw']*SN.SKYGAIN+layer(p['geo'],'boat:'+p['lk'])*p['boat']*SN.BOATGAIN+layer(p['geo'],'beam')*p['beam']*bcol
    if 'under' in p:   # the squall also darkens the sea below it
        bb=np.degrees(np.arctan2(X[...,0],X[...,1]))%360; C=C*(1-.80*smooth(p['under'][0]+6,p['under'][0]-6,bb+3*samp(N('fbm'),X[...,0]/900,X[...,1]/900))*(X[...,0]<0)*smooth(90,p['under'][1]*.5,np.linalg.norm(X[...,:2],axis=-1)))[...,None]
    if 'wind' in p: import front; C,_=front.windmarks(C,mL,layer(p['geo'],'sky:'+p['sky'])*p['skyw']*SN.SKYGAIN,X,K,p['wind'],p['moon']*st['moon']*1.6+p['skyw']*float(e['env'].mean())/.0018*.8,tuple(G['boatpos']))
    if 'flash' in p: C+=layer(p['geo'],'flash:'+p['flash'])*SN.SKYGAIN
    mw=p['moon']*.5+p['skyw']*.5; LQ=SN.LOOKS[p['lk']]; Mn=G['Mn']; w2=lambda q:(Mn@np.r_[np.array(q,float),1])[:3]; fc=fogcol(K.d,st,M,lit)*mw; D=np.minimum(dep,3e4); hs=MISTH; dz=K.d[...,2]*D; path=np.where(dz>hs-K.p[2],D*(hs-K.p[2])/np.maximum(dz,1e-3),D); T=np.exp(-sig*path)[...,None]
    sc,Td,F=skyimg(p['sky'],K,p['geo'],p.get('flash')); ang=np.degrees(np.arccos(np.clip(K.d@M,-1,1))); vm=p['moon']*st['moon']; sc=sc*(p['skyw'] if vm<.02 else .5*p['skyw']+.5*p['moon'])
    disc=smooth(.285,.245,ang)*np.clip(Td,0,1)**.6*24.*vm*hazesky(K.d,p['vis'])*1.35; hT=hazesky(K.d,p['vis'])[...,None]; hS=hT
    if 'under' in p:   # little moonlit haze in front of the squall
        vb=np.degrees(np.arctan2(K.d[...,0],K.d[...,1]))%360; hS=1-(1-hT)*(1-.85*smooth(292,276,vb))[...,None]
    sk=(sc+disc[...,None]*np.array([1.,.985,.95]))*hS+fc*(1-hT)*(hS<=hT)+fc*(1-hS)*(hS>hT)
    # thick mist spreads the moon into a soft glow
    ms=1-np.exp(-sig*MISTH/max(M[2],.1)); sk=sk+(vm*np.exp(-sig*MISTH/max(M[2],.1)*.5)*ms*(.16*np.exp(-ang/3.)+.05*np.exp(-ang/9)))[...,None]*(.4+.6*lit)
    if 'flash' in p:
        fl=SN.FLASH[p['flash']]; sk=sk+(gblur(F.astype(f4),22*W/1290)[...,None]*.45+(gblur(boltlum(K.d.reshape(-1,3),fl,.00045).reshape(H,W).astype(f4),.6*W/1290)[...,None]*.40 if 'bolt' in fl else 0)+gblur(boltlum(K.d.reshape(-1,3),fl,.003).reshape(H,W).astype(f4),30*W/1290)[...,None]*.6)*hT**.18*np.array([.95,.98,1.05])
    c=C*T+al*fc*(1-T)+(1-al)*sk
    if p.get('curt'):
        ct,cc=curtain(K.p,K.d.reshape(-1,3),np.minimum(dep,2e4).ravel(),SN.CURT[p['curt']],st,M,64); c=c*gblur(ct.reshape(H,W),1.2)[...,None]+gblur(cc.reshape(H,W,3).astype(f4),1.2)*mw
    B={'pos':G['lamp'],'dirs':[bearing(SN.BEAMAZ+90*i) for i in range(4)],'tan':np.tan(np.radians(SN.BEAM['az'])),'tilt':SN.BEAM['tilt'],'down':SN.BEAM['down'],'col':bcol*p['beam'],'sig':sig,'air':sig*850.,'drop':6.0e4,'reach':900.}
    c=c+beams(K,np.minimum(dep,1e4),B); lamps=[]
    for (q,dr),w_ in zip(SN.LAMPS,LQ['watt']):
        if w_: dn=Mn[:3,:3]@(np.array(dr,float)/np.linalg.norm(dr)); q=w2(np.array(q)+np.array(dr)*.3); lamps.append((q,LQ['col'],w_/190*3.4*p['boat'],dn)); c=c+pointglow(K,np.minimum(dep,5e3),q,9.*w_/190*p['boat'],sig)[...,None]*np.array(LQ['col'])
    for q,I,col in(((1.12,0,11.55),5.,(1,.96,.88)),((3.6,2.8,5.95),.35*LQ['nav'],(1,.04,.02)),((3.6,-2.8,5.95),.25*LQ['nav'],(.03,1,.35)),((2.7,2.6,5.2),.35*LQ['win'],(1,.60,.30)),((2.7,-2.6,5.2),.35*LQ['win'],(1,.60,.30))): q=w2(q); lamps.append((q,col,.10*I*p['boat'],None)); c=c+pointglow(K,np.minimum(dep,5e3),q,I*p['boat'],sig)[...,None]*np.array(col)
    c=c+pointglow(K,np.minimum(dep,5e3)+3,G['lamp'],2600.*p['beam'],sig)[...,None]*bcol
    vis=st['moon']*p['moon']; Ls={'moon':.125*vis*(.35+.65*lit),'amb':.0018+.0045*p['skyw']*(.2+.8*st['moon'])*(.4+lit),'lamps':lamps,'beams':B}; rg=np.random.default_rng(123); Ls['amb']=max(Ls['amb'],1.1*float(np.median(lum(sk[int(H*.54):int(H*.6),:W//2])))) if vis<.02 else Ls['amb']
    parts=[tuple(G[t+str(i)] for t in 'PVRDM') for i in range(int(G['n']))]; parts=[(a,b,r,d,float(m[0])) for a,b,r,d,m in parts]
    aa,cc=splat(K,dep,parts,Ls,M); ft=np.exp(-sig*np.minimum(dep,700))[...,None]; aa=aa[...,None]; c=c*(1-aa)+(cc*ft+fc*(1-ft))*aa
    if p.get('rtype')=='sheets': c=sheets(c,K,dep,fc,sc)
    rp=rainparts(K,p,G,rg)
    if rp:   # a drop is a tiny lens: it carries the average light of the sky round it
        Lr=dict(Ls,lamps=[(q,cc,I*(.75 if p['lk']=='look2' else 1.35),dr) for q,cc,I,dr in lamps],amb=.0085*mw*(.3+.7*st['moon'])+.0015); aa,cc=splat(K,dep,rp,Lr,M,1/30); c=c*(1-aa[...,None])+cc*aa[...,None]
    c=np.maximum(c,0).astype(f4); np.save(f,c); return c
def bloom(c,k,s_,th=.6):
    br=np.maximum(np.minimum(c,40.)-th,0); return c+k*(.055*gblur(br,2.2*s_)+.030*gblur(br,8*s_)+.016*gblur(br,28*s_)+.006*gblur(br,90*s_))
def lum(x): return x@np.array([.2126,.7152,.0722])
def camera(c,p):
    H,W=c.shape[:2]; s_=W/1290; yy,xx=np.mgrid[0:H,0:W]; e=EV=SN.EV0+p['ev']; lk=p['look']; rg=np.random.default_rng(9)
    if lk=='plain': return tonemap(bloom(c,.75,s_),e)
    if lk=='eye':   # both the lamps and the dark water stay readable, no lens
        L=np.maximum(lum(c),1e-5); lg=np.log2(L); b=lg
        for sg,rr in((34*s_,1.6),): # edge keeping base: blur in brightness slices
            lo,hi=lg.min(),min(lg.max(),6.); nb=14; lv=np.linspace(lo,hi,nb); num=np.zeros((H,W)); den=num.copy(); st=(hi-lo)/(nb-1)
            J=[(lambda w:gblur((w*lg).astype(f4),sg)/np.maximum(gblur(w.astype(f4),sg),1e-5))(np.exp(-((lg-v)/rr)**2)) for v in lv]
            i=np.clip((np.minimum(lg,hi)-lo)/st,0,nb-1.001); a=i.astype(int); J=np.stack(J); b=np.take_along_axis(J,a[None],0)[0]*(1-(i-a))+np.take_along_axis(J,a[None]+1,0)[0]*(i-a)
        mid=-5.; nb_=mid+(b-mid)*.74; o=c*(2**(nb_-b))[...,None]; dk=smooth(.05,.004,lum(o))[...,None]*.55; o=o*(1-dk)+lum(o)[...,None]*dk*np.array([.97,1.,1.03]); return tonemap(o,e-.15)
    if lk=='film':
        o=bloom(c,2.1,s_,.35); wide=gblur(np.minimum(o,6.),60*s_); o=o*.96+wide*.045; v=1-.42*smooth(.45,1.25,np.hypot((xx/W-.5)*2*.85,(yy/H-.5)*2*.75)); o=o*v[...,None]; y=lum(o)[...,None]; cool=smooth(.10,.0,y); o=o*(cool*np.array([.97,1.,1.035])+(1-cool)*np.array([1.04,1.,.94]))
        t=tonemap(o,e+.10); t=.012+.978*t; g=gblur(rg.normal(size=(H,W)).astype(f4),.8*s_)*.020; return t+g[...,None]*(.4+1.2*np.sqrt(np.clip(t,0,1))*(1-t))
    # documentary: held by hand on another boat
    a=np.radians(-3.4); z=1/1.09; X=(xx+.5-W/2)*z; Y=(yy+.5-H/2)*z; sx=X*np.cos(a)-Y*np.sin(a)+W/2+6*s_; sy=X*np.sin(a)+Y*np.cos(a)+H/2-9*s_; o=bloom(c,2.4,s_,.4)
    def take(im,sx,sy): x0=np.clip(np.floor(sx).astype(int),0,W-2); y0=np.clip(np.floor(sy).astype(int),0,H-2); fx=np.clip(sx-x0,0,1)[...,None]; fy=np.clip(sy-y0,0,1)[...,None]; return (im[y0,x0]*(1-fx)+im[y0,x0+1]*fx)*(1-fy)+(im[y0+1,x0]*(1-fx)+im[y0+1,x0+1]*fx)*fy
    o=sum(take(o,sx+k*1.5*s_,sy+k*.8*s_) for k in(-1,-.5,0,.5,1))/5; far=gblur(np.minimum(o,5.),7*s_).astype(f4); rr=np.random.default_rng(21)
    for i in range(17):
        x,y=rr.random()*W,rr.random()*H; R=s_*rr.uniform(9,20)*(2.2 if i<4 else 1); m=np.hypot((xx-x)/R*(1+.12*np.sin(yy/R*1.3+i)),(yy-y)/R/(1.15 if i%2 else 1.35)); ins=smooth(1.05,.82,m)
        if not ins.any(): continue
        bx=x+(x-xx)*5.5; by=y+(y-yy)*4.; w=np.asarray(take(far,np.abs(np.mod(bx+W-1,2*W-2)-(W-1)),np.abs(np.mod(by+H-1,2*H-2)-(H-1)))); w=w*1.5*(.80+.55*smooth(.55,.95,m)*(yy<y))[...,None]*(1-.45*smooth(.8,1.02,m))[...,None]; o=o*(1-ins[...,None]*.88)+w*ins[...,None]*.88
    o=o*2**e*np.array([1.03,1.0,.93]); o=o*.985+.006; sg=np.sqrt(np.maximum(o,0)*.0022+.00012); n1=gblur(rg.normal(size=(H,W,3)).astype(f4),.55)*1.7; n2=gblur(rg.normal(size=(H,W,3)).astype(f4),1.8*s_)*3.; o=o+(n1.mean(-1,keepdims=True)*1.25+.45*n1+.55*n2)*sg[...,None].mean(-2 if sg.ndim==4 else -1).reshape(H,W,-1)[...,:1]*.8 if False else o+(gblur(rg.normal(size=(H,W,1)).astype(f4),.55)*1.7+.22*n1+.22*n2)*sg*.85
    o=np.clip(o*1.18-.012,0,1.25); y=np.clip(o/.92,0,1); t=np.where(y<.0031308,y*12.92,1.055*np.maximum(y,1e-9)**(1/2.4)-.055); return t**1.06
def save(o,f):
    H,W=o.shape[:2]; o=o+(np.random.default_rng(1).random((H,W,1))-.5)/255; sp=oiio.ImageSpec(W,H,3,'uint8'); sp.attribute('Compression','jpeg:88'); w=oiio.ImageOutput.create(f); w.open(f,sp); w.write_image(np.ascontiguousarray((np.clip(o,0,1)*255+.5).astype(np.uint8))); w.close()
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for id in (SN.IDS if A['ids']=='all' else A['ids'].split(',')):
        t=time.time(); p=SN.PICS[id]; c=scene(id,p)
        if id.startswith('expo'): np.save(f'{TMP}/pre-{id}.npy',c*2.**p['ev'])
        o=camera(c,p); save(o,f'{OUT}/{id}.jpg'); print(f'PIC {id} {time.time()-t:.0f}s mean {o.mean():.3f} p50 {np.median(o):.3f} p99 {np.percentile(o,99):.2f}',flush=True)
