"""Northern fulmar and herring gull, built from measured sizes and photos. Everything here is our own.
Bird space: +X forward, +Y left, +Z up, metres, origin at the shoulders. Exports to glTF with Y up."""
import bpy,numpy as np,math,os
from mathutils import Vector,Matrix
HERE='C:/Users/Michael/Documents/storm-ocean/design/birds/'; WORK=HERE+'work/'
def ss(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
def pchip(xs,ys,x):
    """smooth curve through points without overshoot"""
    xs=np.asarray(xs,float); ys=np.asarray(ys,float); x=np.asarray(x,float)
    if xs[0]>xs[-1]: xs=xs[::-1]; ys=ys[::-1]
    h=np.diff(xs); d=np.diff(ys)/h; m=np.zeros_like(ys); m[0]=d[0]; m[-1]=d[-1]
    for i in range(1,len(xs)-1):
        if d[i-1]*d[i]>0: w1=2*h[i]+h[i-1]; w2=h[i]+2*h[i-1]; m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i])
    i=np.clip(np.searchsorted(xs,x)-1,0,len(h)-1); t=np.clip((x-xs[i])/h[i],0,1)
    return ys[i]*(1+2*t)*(1-t)**2+h[i]*m[i]*t*(1-t)**2+ys[i+1]*t*t*(3-2*t)+h[i]*m[i+1]*t*t*(t-1)
def rgb(r,g,b): c=np.array([r,g,b],float)/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)

GULL=dict(name='gull',half=.70,
 # x, centre height, half width, up, down
 body=[(.242,.0222,.0066,.0098,.0082),(.234,.0230,.0112,.0128,.0108),(.224,.0240,.0172,.0178,.0152),(.206,.0265,.0240,.0250,.0205),(.186,.0275,.0285,.0290,.0255),(.166,.0255,.0305,.0295,.0295),(.146,.0205,.0330,.0300,.0325),(.120,.0130,.0385,.0335,.0385),(.090,.0040,.0490,.0400,.0460),(.055,-.0060,.0600,.0455,.0540),(.015,-.0120,.0655,.0455,.0600),(-.030,-.0140,.0640,.0425,.0580),(-.080,-.0120,.0550,.0365,.0470),(-.130,-.0070,.0420,.0280,.0330),(-.170,-.0020,.0325,.0190,.0215),(-.205,.0005,.0270,.0105,.0135),(-.238,.0010,.0235,.0042,.0075),(-.268,.0005,.0170,.0012,.0030)],
 le=[(0,.076),(.05,.080),(.12,.066),(.20,.066),(.28,.085),(.345,.102),(.385,.100),(.43,.082),(.50,.045),(.58,-.008),(.65,-.062),(.70,-.110)],
 te=[(.03,-.100),(.06,-.108),(.12,-.118),(.20,-.118),(.28,-.108),(.345,-.094),(.385,-.090)],
 ptips=[(.385,-.090),(.420,-.094),(.456,-.101),(.493,-.109),(.532,-.117),(.573,-.124),(.613,-.129),(.650,-.130),(.681,-.125),(.700,-.112)],
 proot=((.352,.048),(.492,.045)),nsec=20,ntail=12,shoulder=(.045,.030),elbow=(.155,.018),wrist=(.350,.074),digit=(.500,.038),
 tail=dict(root=-.185,tip=-.315,w=.034,spread=15,round=.004),eye=(.2085,.031,.0050),bill=dict(x0=.231,x1=.291,z=.0235,dep=.0185,wid=.0125))
FULMAR=dict(name='fulmar',half=.535,
 body=[(.190,.0148,.0072,.0100,.0092),(.185,.0152,.0130,.0160,.0128),(.178,.0160,.0190,.0225,.0165),(.160,.0185,.0265,.0285,.0230),(.142,.0190,.0305,.0295,.0280),(.122,.0160,.0330,.0305,.0325),(.097,.0100,.0385,.0335,.0385),(.067,.0015,.0470,.0375,.0445),(.032,-.0055,.0545,.0400,.0500),(-.008,-.0090,.0560,.0390,.0510),(-.048,-.0080,.0510,.0350,.0450),(-.088,-.0050,.0420,.0285,.0345),(-.123,-.0010,.0325,.0205,.0230),(-.153,.0015,.0255,.0115,.0145),(-.182,.0015,.0205,.0045,.0080),(-.206,.0008,.0150,.0012,.0030)],
 le=[(0,.060),(.04,.063),(.10,.053),(.17,.054),(.235,.064),(.275,.071),(.305,.071),(.345,.063),(.40,.043),(.46,.013),(.505,-.015),(.535,-.043)],
 te=[(.03,-.078),(.05,-.083),(.10,-.088),(.17,-.087),(.235,-.082),(.275,-.078),(.305,-.078)],
 ptips=[(.310,-.079),(.340,-.082),(.369,-.086),(.397,-.089),(.424,-.090),(.450,-.089),(.475,-.085),(.499,-.077),(.520,-.065),(.535,-.046)],
 proot=((.276,.034),(.380,.047)),nsec=20,ntail=14,shoulder=(.038,.024),elbow=(.120,.014),wrist=(.275,.052),digit=(.385,.028),
 tail=dict(root=-.140,tip=-.250,w=.028,spread=22,round=.014),eye=(.1610,.0275,.0051),bill=dict(x0=.180,x1=.2235,z=.0160,dep=.0198,wid=.0138))
SPEC=dict(gull=GULL,fulmar=FULMAR)

# ---------------------------------------------------------------- texture: one 2048 atlas per bird
S=2048; BODY=(0,0,2048,768); UP=(0,768,1024,512); UN=(1024,768,1024,512); STRIP=(1280,64,768)  # y0, width, height; strips 0..31
U_HEAD=.42   # share of body map used by the head and neck
def strip_uv(i,u,v): """u 0 root..1 tip, v -1 leading..1 trailing"""; return ((i+.5+np.asarray(v)*.44)*64/S,(1280+(.02+.96*np.asarray(u))*768)/S)
def patch_uv(i,j,a,b): """small 64 px colour tiles in strips 26..31, 12 tiles each; a,b 0..1"""; return ((i+.06+np.asarray(a)*.88)*64/S,(1280+(j+.06+np.asarray(b)*.88)*64)/S)
def body_u(sp,x):
    b=sp['body']; x0,x1=b[0][0],b[-1][0]; xn=.09 if sp['name']=='gull' else .067
    x=np.asarray(x,float); return np.where(x>xn,(x0-x)/(x0-xn)*U_HEAD,U_HEAD+(xn-x)/(xn-x1)*(1-U_HEAD))
def body_x(sp,u):
    b=sp['body']; x0,x1=b[0][0],b[-1][0]; xn=.09 if sp['name']=='gull' else .067
    u=np.asarray(u,float); return np.where(u<U_HEAD,x0-(x0-xn)*u/U_HEAD,xn-(xn-x1)*(u-U_HEAD)/(1-U_HEAD))
def smooth_noise(h,w,fy,fx,rng):
    g=rng.standard_normal((max(2,int(fy))+3,max(2,int(fx))+3)); y=np.linspace(0,g.shape[0]-1.001,h); x=np.linspace(0,g.shape[1]-1.001,w)
    yi=y.astype(int); xi=x.astype(int); fy_=ss(0,1,y-yi)[:,None]; fx_=ss(0,1,x-xi)[None]
    a=g[yi][:,xi]; b=g[yi][:,xi+1]; c=g[yi+1][:,xi]; d=g[yi+1][:,xi+1]; return (a*(1-fx_)+b*fx_)*(1-fy_)+(c*(1-fx_)+d*fx_)*fy_
def shingle(col,hgt,mx,my,length,width,rng,cover=2.2,hue=.45,fluff=0.):
    """lay small overlapping feathers over a map, from the back to the front. +column = backwards.
    mx, my: metres per pixel (arrays by column). length, width: feather size in metres by column"""
    H,W=hgt.shape; cols=[]; x=W-1.
    while x>0:
        i=int(x); cols.append(i); x-=max(2.,length[i]/mx[i]/cover)
    src=col.copy(); k=0
    for i in cols:
        L=max(5,length[i]/mx[i]); w=max(3.,width[i]/my[i]/2); n=max(3,int(H/(w*1.25))); k+=1
        for q in range(n):
            cy=(q+.5*(k%2)+rng.uniform(-.18,.18))*H/n; cx=i+rng.uniform(-.22,.22)*L; ll=L*rng.uniform(.88,1.12)
            x0=int(max(0,cx-ll*.05)); x1=int(min(W,cx+ll)); y0=int(np.floor(cy-w)); y1=int(np.ceil(cy+w))+1
            if x1-x0<2: continue
            X=(np.arange(x0,x1)-cx)/ll; Y=(np.arange(y0,y1)-cy)/w; A,B=np.meshgrid(X,Y); edge=np.sqrt(np.clip(1-np.clip((A-.45)/.55,0,1)**2,0,1))*np.clip(.6+A*2,0,1)
            jag=fluff*np.sin(A*37+q)*np.sin(B*23+i); m=np.abs(B)<edge-np.abs(jag)*.12
            if not m.any(): continue
            yy=np.arange(y0,y1)%H; ix=np.ix_(yy,np.arange(x0,x1)); c0=src[int(cy)%H,min(W-1,max(0,int(cx+ll*.55)))]
            barb=np.sin((A*ll*.55+np.abs(B)*w*.8)*1.1+q)*.5; tone=1+rng.normal(0,.022)+barb*.018-.05*np.exp(-np.abs(B)*w/1.2)*(ll>14)
            rim=np.clip((np.abs(B)/(edge+1e-6)-.8)/.2,0,1); tone=tone*(1+.05*rim)
            c=((1-hue)*src[ix]+hue*c0)*tone[...,None]; t=col[ix]; t[m]=c[m]; col[ix]=t
            h=hgt[ix]; v=.35+.65*np.clip(A,0,1)+.10*barb*.5; h[m]=v[m]; hgt[ix]=h
def feather_strip(base,tipfn,rng,lead=.32,shaft=(.85,.82,.76),dark_shaft=False,wear=.5):
    """paint one long feather: 768 rows (root to tip), 64 columns (leading edge to trailing edge)"""
    H,W=768,64; u=(np.arange(H)+.5)/H; v=((np.arange(W)+.5)/W-.5)/.44; U,V=np.meshgrid(u,v,indexing='ij'); s0=-1+2*lead
    c=np.empty((H,W,3)); c[:]=base; c=tipfn(c,U,V)
    d=np.abs(V-s0); row=U*H-d*46; r1=rng.standard_normal(4000); r2=rng.standard_normal(500); a=r1[(row*1.6).astype(int)%4000]; b=r2[(row/9).astype(int)%500]
    c*=(1+.035*a+.028*b)[...,None]; c*=(1-.10*ss(.72,1,V))[...,None]
    sh=np.exp(-((V-s0)/.045)**2)*(1-.55*U); sc=np.array(shaft)*(.25 if dark_shaft else 1); c=c*(1-sh[...,None]*.65)+sc*sh[...,None]*.65
    h=.5+.35*np.exp(-((V-s0)/.07)**2)*(1-.6*U)+.05*a-.12*np.abs(V-s0)
    for _ in range(int(3*wear)):  # small splits in the vane
        r=rng.uniform(.35,.95)*H; m=(np.abs(row-r+20)<rng.uniform(.6,1.6))&(np.sign(V-s0)==rng.choice([-1,1])); h[m]-=.35; c[m]*=.8
    return np.clip(c,0,1),h
def paint(sp,seed=3):
    rng=np.random.default_rng(seed); G=sp['name']=='gull'; col=np.full((S,S,3),.4); hgt=np.full((S,S),.5); rough=np.full((S,S),.66)
    white=rgb(236,235,230); grey=rgb(163,169,175) if G else rgb(124,128,134); dark=rgb(26,26,29) if G else rgb(82,81,82)
    # ---- body
    W,H=2048,768; u=(np.arange(W)+.5)/W; x=body_x(sp,u); v=(np.arange(H)+.5)/H; X,V=np.meshgrid(x,v); th=V*2*np.pi   # 0 = top, pi = belly, going round over the left side
    up=np.cos(th); side=np.abs(np.sin(th)); n1=smooth_noise(H,W,24,60,rng); n2=smooth_noise(H,W,70,160,rng); n1=(n1+np.roll(n1[::-1],0,0))/2
    c=np.empty((H,W,3)); c[:]=white
    if G:
        g=ss(.112,.086,X+.006*n1)*ss(-.150,-.118,X+.006*n1)*ss(.30,.52,up+.05*n1); c=c*(1-g[...,None])+grey*g[...,None]
        # winter head: brown grey streaks along the feathers, thickest on the hind neck, weak on the face and throat
        st=smooth_noise(H,W,230,64,rng)+.6*smooth_noise(H,W,120,34,rng); st=ss(.0,1.0,st+.30*n1); reg=ss(.236,.205,X)*ss(.078,.112,X)*ss(-.95,-.25,up+.12*n1)*(.55+.55*ss(.18,.13,X)); st=np.clip(st*reg*.95,0,.8)
        c=c*(1-st[...,None])+rgb(104,92,80)*st[...,None]
        e=np.exp(-(((X-.211)/.010)**2+((up-.30)/.42)**2))*ss(.2,.6,side)*.42; c=c*(1-e[...,None])+rgb(88,78,70)*e[...,None]
    else:
        cream=ss(.09,.15,X)*.5; c=c*(1-cream[...,None])+rgb(238,232,214)*cream[...,None]
        g=ss(.082,.052,X+.008*n1)*ss(.12,.42,up+.07*n1); tone=grey*(1+.05*n2)[...,None]; pale=ss(-.075,-.135,X)[...,None]*.45; tone=tone*(1-pale)+rgb(190,192,193)*pale; c=c*(1-g[...,None])+tone*g[...,None]
        ue=.34; f=np.exp(-(((X-.1705)/.0062)**2+((up-ue+.04)/.17)**2))*1.15+np.exp(-(((X-.1610)/.0072)**2+((up-ue)/.24)**2))*.75; f=np.clip(f*ss(.25,.6,side),0,.93); c=c*(1-f[...,None])+rgb(48,46,46)*f[...,None]
    b=sp['body']; bx=[q[0] for q in b]; r=pchip(bx,[(q[2]*2+q[3]+q[4])/4 for q in b],x); my=2*np.pi*r/H; mx=np.abs(np.gradient(x)); xn=.09 if G else .067
    big=ss(xn+.09,xn-.05,x); L=.0065+.021*big; Wd=.0042+.0140*big; h=np.full((H,W),.4); shingle(c,h,mx,my,L,Wd,rng,cover=2.6,hue=.16,fluff=1.)
    col[0:768]=c; hgt[0:768]=.5+(h-.5)*(.30+.40*big)[None]*(1-.45*ss(-.05,-.35,up))
    # ---- wing covers, upper and under. columns = along the span, rows = leading edge to back
    for under,(X0,Y0,w,hh) in ((False,UP),(True,UN)):
        span=np.linspace(0,sp['digit'][0]*1.09,w); ch=np.linspace(0,1,hh); SP,CH=np.meshgrid(span,ch); nn=smooth_noise(hh,w,20,60,rng)
        c=np.empty((hh,w,3))
        if not under: c[:]=grey; c*=(1+.03*nn)[...,None]
        else:
            c[:]=rgb(226,227,226) if G else rgb(228,228,225)
            k=ss(.20,.04,CH+.04*nn)*(.35 if G else .75); c=c*(1-k[...,None])+(grey if G else rgb(105,105,107))*k[...,None]
            if not G: k=ss(.30,.40,SP)*.45; c=c*(1-k[...,None])+rgb(120,120,122)*k[...,None]
        if not under and not G: k=ss(sp['wrist'][0]-.06,sp['digit'][0],SP)*.70; c=c*(1-k[...,None])+dark*k[...,None]
        c=c.transpose(1,0,2).copy(); h=np.full((w,hh),.4); shingle(c,h,np.full(hh,.085/hh),np.full(hh,span[-1]/w),np.linspace(.008,.020,hh),np.linspace(.007,.015,hh),rng,cover=2.4)
        col[Y0:Y0+hh,X0:X0+w]=c.transpose(1,0,2); hgt[Y0:Y0+hh,X0:X0+w]=h.T
    # ---- long feathers. 0-9 primaries top, 10-19 primaries below, 20 secondary top, 21 secondary below, 22 tail top, 23 tail below, 24 cover top, 25 cover below
    def put(i,c,h): col[1280:2048,i*64:i*64+64]=c; hgt[1280:2048,i*64:i*64+64]=h
    blk=[0,0,0,.02,.09,.19,.29,.39,.52,.64]   # share of the feather that is black, inner to outer (gull)
    mir=[0]*8+[(.865,.030),(.815,.066)]          # white mirror: middle and half length
    for i in range(10):
        for un in (0,1):
            def tip(c,U,V,i=i,un=un):
                if G:
                    kb=rgb(24,24,27) if not un else rgb(74,75,79); gb=grey if not un else rgb(205,208,210); c[:]=gb
                    wob=.02*np.sin(V*7+i); t=blk[i]; w=white
                    if t: 
                        lim=1-t+.10*(V>-.3)*min(1,t*3)+wob; k=ss(lim,lim+.03,U); k2=ss(lim-.045,lim-.01,U)*(1-k)*(i in(4,5,6,7)); c=c*(1-k2[...,None])+w*k2[...,None]; c=c*(1-k[...,None])+kb*k[...,None]
                    tipw=.075 if i<4 else (.028 if i<8 else .012); k=ss(1-tipw,1-tipw+.012,U-.025*(1-V*V)*0+.02*V*V); c=c*(1-k[...,None])+w*k[...,None]
                    if mir[i]: m,hw=mir[i]; k=ss(1.,.80,np.hypot((U-m+.035*V)/hw,V/(1.25 if i==9 else 1.05))); k*=ss(-.35,-.15,V) if i==8 else 1.; c=c*(1-k[...,None])+w*k[...,None]
                    return c
                a=i/9.; top=rgb(122,124,128)*(1-a)+rgb(88,86,88)*a; c[:]=top if not un else rgb(208,208,207)*(1-a)+rgb(176,176,178)*a
                k=ss(.60-.14*a,.96,U)*(.85 if not un else .62); c=c*(1-k[...,None])+rgb(60,57,58)*k[...,None]
                if not un: k=ss(.74-.22*a,.50-.22*a,U)*ss(-1.0,-.70,V)*(.97-.62*a); c=c*(1-k[...,None])+rgb(222,221,216)*k[...,None]
                k=ss(-.45,-.8,V)*.35; c=c*(1-k[...,None])+rgb(70,69,70)*k[...,None]; return c
            put(i+10*un,*feather_strip(grey,tip,rng,lead=.42-.02*i,dark_shaft=G and i>5,shaft=(.75,.72,.66) if G else (.42,.40,.38)))
    def sec(un):
        def f(c,U,V):
            if G: c[:]=grey if not un else rgb(214,216,217); k=ss(.77,.81,U+.02*V); c=c*(1-k[...,None])+white*k[...,None]; return c
            c[:]=rgb(112,115,120) if not un else rgb(214,214,213); k=ss(.72,.95,U)*(.55 if not un else .60); c=c*(1-k[...,None])+rgb(74,72,74)*k[...,None]; return c
        return f
    def tail(un):
        def f(c,U,V): c[:]=white if G else (rgb(166,169,173) if not un else rgb(205,205,203)); return c
        return f
    def cov(un):
        def f(c,U,V):
            c[:]=grey if not un else (rgb(224,226,226) if G else rgb(224,224,221)); k=ss(.86,1,U)*((.22 if G else .42) if not un else .15); return c*(1-k[...,None])+white*k[...,None]
        return f
    for i,f in ((20,sec(0)),(21,sec(1)),(22,tail(0)),(23,tail(1)),(24,cov(0)),(25,cov(1))): put(i,*feather_strip(grey,f,rng,lead=.42 if i<24 else .5,shaft=(.7,.7,.68) if i!=22 else (.6,.6,.58)))
    def dk(c,U,V): c[:]=grey*.62+dark*.25 if not G else grey; k=ss(.86,1,U)*.18; return c*(1-k[...,None])+white*k[...,None]
    put(29,*feather_strip(grey,dk,rng,lead=.5,shaft=(.5,.5,.5)))
    for i,m in ((30,.90),(31,1.07)): put(i,*feather_strip(grey,lambda c,U,V,m=m:cov(0)(c,U,V)*m,rng,lead=.5,shaft=(.55,.55,.55)))
    # ---- small tiles: 26 bill along (column of 12 tiles used as one 64x768 strip), 27 lower bill, 28 eye and flat colours
    U=(np.arange(768)+.5)/768; Vv=(np.arange(64)+.5)/64; U,Vv=np.meshgrid(U,Vv,indexing='ij'); nb=smooth_noise(768,64,40,8,rng)[...,None]
    for low in (0,1):
        c=np.empty((768,64,3))
        if G:
            c[:]=rgb(212,178,92); k=ss(.60,.0,U)*.55; c=c*(1-k[...,None])+rgb(186,164,132)*k[...,None]; k=np.exp(-(((U-.40)/.055)**2+((np.abs(Vv-.5)-.30)/.055)**2)*(1 if not low else 1e6))*.8; c=c*(1-k[...,None])+rgb(60,50,42)*k[...,None]
            if low: k=np.exp(-((U-.70)/.085)**2*2)*ss(.95,.6,np.abs(Vv*2-1)*0+.5); c=c*(1-k[...,None])+rgb(182,58,34)*k[...,None]
            k=np.exp(-((U-.80)/.055)**2)*(.55 if not low else .60); c=c*(1-k[...,None])+rgb(58,46,38)*k[...,None]; k=ss(.93,1,U)*.6; c=c*(1-k[...,None])+rgb(226,212,170)*k[...,None]
        else:
            c[:]=rgb(158,170,160); k=ss(.56,.66,U); c=c*(1-k[...,None])+rgb(204,160,84)*k[...,None]; k=ss(.45,.0,np.abs(Vv*2-1)*0+(Vv if low else Vv))*0; k=np.exp(-((np.abs(Vv-.5)-.36)/.07)**2)*.45*ss(.7,.5,U); c=c*(1-k[...,None])+rgb(196,170,110)*k[...,None]; k=ss(.55,.0,U)*ss(.25,.5,1-np.abs(Vv*2-1))*.75; c=c*(1-k[...,None])+rgb(104,116,122)*k[...,None]
            for q in (.60,): k=np.exp(-((U-q-.06*(Vv-.5))/.012)**2)*.7; c=c*(1-k[...,None])+rgb(48,44,38)*k[...,None]
        c*=1+.04*nb; put(26+low,np.clip(c,0,1),.5+.10*nb[...,0]); rough[1280:2048,(26+low)*64:(27+low)*64]=.36
    P,Q=np.meshgrid((np.arange(64)+.5)/32-1,(np.arange(64)+.5)/32-1); r=np.hypot(P,Q); a=np.arctan2(Q,P); c=np.empty((64,64,3))
    iris=rgb(222,208,142) if G else rgb(38,26,20); pup=.42 if G else .55
    c[:]=iris*(1+.12*np.sin(a*31)[...,None]*(r>pup)[...,None]); c[r<pup]=(.004,.004,.005); m=r>.90; c[m]=rgb(196,120,40) if G else rgb(20,18,18)
    x0=28*64; col[1280:1344,x0:x0+64]=c; hgt[1280:1344,x0:x0+64]=.5; rough[1280:1344,x0:x0+64]=.06
    foot=rgb(206,160,152) if G else rgb(150,158,170); tiles=[foot,foot*.72,rgb(30,28,28),rgb(150,166,176)]
    for j,t in enumerate(tiles):
        y=1280+64*(j+1); nn=smooth_noise(64,64,18,18,rng); col[y:y+64,x0:x0+64]=np.clip(t*(1+.10*nn)[...,None],0,1); hgt[y:y+64,x0:x0+64]=.5+.12*nn; rough[y:y+64,x0:x0+64]=.45
    # ---- normal map from height (OpenGL style: green up). image rows run upwards in Blender
    k=2.2; gx=(np.roll(hgt,-1,1)-np.roll(hgt,1,1))*k; gy=(np.roll(hgt,-1,0)-np.roll(hgt,1,0))*k; N=np.stack([-gx,-gy,np.ones_like(gx)],-1); N/=np.linalg.norm(N,axis=-1,keepdims=True)
    return np.clip(col,0,1),N*.5+.5,rough
def image(name,a,srgb):
    old=bpy.data.images.get(name)
    if old: bpy.data.images.remove(old)
    a=np.asarray(a); a=np.repeat(a[...,None],3,-1) if a.ndim==2 else a
    if srgb: a=np.where(a<=.0031308,a*12.92,1.055*np.clip(a,1e-9,1)**(1/2.4)-.055)
    im=bpy.data.images.new(name,a.shape[1],a.shape[0],alpha=False); im.colorspace_settings.name='sRGB' if srgb else 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a,np.ones(a.shape[:2]+(1,))],-1).astype(np.float32).ravel()); im.filepath_raw=WORK+name+'.png'; im.file_format='PNG'; im.save(); im.pack(); return im
def material(sp,thin=False,imgs=None):
    n='%s_%s'%(sp['name'],'feather' if thin else 'body'); m=bpy.data.materials.new(n); m.use_nodes=True; m.use_backface_culling=False; t=m.node_tree; N=t.nodes; L=t.links; b=N['Principled BSDF']
    q=[N.new('ShaderNodeTexImage') for _ in range(3)]
    for a,i in zip(q,imgs): a.image=i
    nm=N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value=.8 if thin else .9; L.new(q[1].outputs[0],nm.inputs['Color']); L.new(nm.outputs[0],b.inputs['Normal']); L.new(q[0].outputs[0],b.inputs['Base Color']); L.new(q[2].outputs[0],b.inputs['Roughness'])
    b.inputs['Specular IOR Level'].default_value=.32; b.inputs['Sheen Weight'].default_value=.12; b.inputs['Sheen Roughness'].default_value=.5
    if thin:   # light shines through a little
        tr=N.new('ShaderNodeBsdfTranslucent'); mx=N.new('ShaderNodeMixShader'); mx.inputs[0].default_value=.22; L.new(q[0].outputs[0],tr.inputs[0]); L.new(b.outputs[0],mx.inputs[1]); L.new(tr.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],N['Material Output'].inputs[0])
    return m

# ---------------------------------------------------------------- mesh
class Buf:
    def __init__(s): s.v=[]; s.uv=[]; s.w=[]; s.f=[]; s.m=[]; s.part=[]
    def add(s,co,uv,w,faces,mat,part=''):
        """co (n,3), uv (n,2), w: dict bone -> array(n) or number, faces: index lists"""
        o=len(s.v); n=len(co); s.v+=[tuple(map(float,p)) for p in co]; s.uv+=[tuple(map(float,p)) for p in np.asarray(uv)]
        W={k:np.broadcast_to(np.asarray(a,float),(n,)) for k,a in w.items()}; s.w+=[{k:float(a[i]) for k,a in W.items() if a[i]>.004} for i in range(n)]
        s.f+=[tuple(o+int(i) for i in f) for f in faces]; s.m+=[mat]*len(faces); s.part+=[part]*len(faces)
def grid(r,c,wrap=False,flip=False):
    f=[]
    for i in range(r-1):
        for j in range(c if wrap else c-1):
            a=i*c+j; b=i*c+(j+1)%c; q=(a,b,b+c,a+c); f.append(q[::-1] if flip else q)
    return f
def side(s): return '.L' if s>0 else '.R'
def armweights(sp,y,s,soft=.020):
    """weights by distance along the wing: body, upper arm, forearm, hand"""
    a=sp['shoulder'][0]; e=sp['elbow'][0]; w=sp['wrist'][0]; d=sp['digit'][0]; y=np.asarray(y,float)
    p=ss(a-.012,a+.030,y); q=ss(e-soft,e+soft,y); r=ss(w-soft,w+soft,y); z=ss(d-soft,d+soft*2.5,y); k=side(s)
    return {'body':1-p,'wing_upper'+k:p*(1-q),'wing_fore'+k:q*(1-r),'wing_hand'+k:r*(1-z),'wing_tip'+k:z}
def feather(B,root,tip,width,strips,w,rows=8,cols=2,lead=.4,roll=.0,bow=0.,droop=0.,point=.6,base=.45,up=Vector((0,0,1)),mat=1,part='',thick=.0006,twoside=True,cup=1.):
    """one feather as real geometry. bow bends it sideways, droop bends it down, roll tips the leading edge up"""
    root=Vector(root); tip=Vector(tip); ax=tip-root; L=ax.length; ax.normalize(); lat=up.cross(ax).normalized(); nn=ax.cross(lat).normalized()   # lat points to one side
    # leading side = forward
    if lat.x<0: lat=-lat
    lat,nn=(lat*math.cos(roll)+nn*math.sin(roll)),(nn*math.cos(roll)-lat*math.sin(roll))
    if nn.dot(up)<0: nn=-nn
    us=1-(1-np.linspace(0,1,rows+1))**1.35; us[-1]=.995
    def hw(u): return (base+(1-base)*ss(0,.35,u))*np.clip(1-np.clip((u-point)/(1-point),0,1)**2.2,0,1)**.62
    h=np.maximum(hw(us),.05); lx=[-1,0,1] if cols==2 else [-1,1]; shaft=-1+2*lead; co=[]; U=[]; V=[]
    for u,hh in zip(us,h):
        p=root+ax*(L*u)+lat*(bow*L*4*u*(1-u))-nn*(droop*L*u*u)
        for q in lx:
            vq=shaft if q==0 else q; off=-(vq-shaft)*width/2*hh; z=-cup*abs(vq-shaft)*width*.05*hh; co.append(p+lat*off+nn*z); U.append(u); V.append(shaft+(vq-shaft)*max(hh,.12))
    c=len(lx); U=np.array(U); V=np.array(V); ww=w(U) if callable(w) else w
    good=(lat.cross(ax)).dot(nn)>0
    B.add(co,np.stack(strip_uv(strips[0],U,V),-1),ww,grid(rows+1,c,flip=good),mat,part)
    if twoside: B.add([p-nn*thick for p in co],np.stack(strip_uv(strips[1],U,V),-1),ww,grid(rows+1,c,flip=not good),mat,part)
FAR=lambda x,y,top:(((abs(y)/.74)*.96+.02),((x+.36)/.70*.46+.02+(0 if top else .5)))
def farwing(B,sp,s):
    G=sp['name']=='gull'; h=sp['half']; le=np.array(sp['le']); pt=sp['ptips']; te=np.array(list(sp['te'][:-1])+[(q[0],q[1]) for q in pt]); ys=np.array([.02,.09/.7*h,.20/.7*h,sp['wrist'][0]*.93,sp['wrist'][0]*1.1,sp['digit'][0],h*.86,h*.985]); co=[]; uv=[]; yy=[]
    for top in (1,0):
        for y in ys:
            a=float(pchip(le[:,0],le[:,1],y)); b=float(pchip(te[:,0],te[:,1],y)); m=a-.28*(a-b); t=.010*(1-y/h)+.001
            for x,z in ((a,0),(m,t if top else -t*.4),(b,-.006)): co.append((x,s*y,sp['z0']+.012+z)); uv.append(FAR(x,y,top)); yy.append(y)
    n=len(ys)*3; g=grid(len(ys),3,flip=s<0); B.add(co,uv,armweights(sp,yy,s),g+[tuple(n+i for i in f)[::-1] for f in g],0,'farwing')
def wing(B,sp,s,lod,pose=None):
    if lod==2: return farwing(B,sp,s)
    G=sp['name']=='gull'; k=side(s); z0=sp['z0']; le=np.array(sp['le']); te=np.array(sp['te']); Le=lambda y:pchip(le[:,0],le[:,1],y); Te=lambda y:pchip(te[:,0],te[:,1],y)
    wx,wy=sp['wrist'][1],sp['wrist'][0]; dig=sp['digit'][0]; sc=sp['half']/.70; hi=lod==0
    # arm: a thin wing section with a rounded front edge
    ys=np.concatenate([np.linspace(.018,wy,13 if hi else 6),np.linspace(wy,dig+.42*(sp['half']-dig),9 if hi else 4)[1:]]); nu=9 if hi else 4
    def chord(y): return np.where(y<wy,.092*sc,.092*sc*(1-ss(wy,dig+.42*(sp['half']-dig),y)*.93))
    def thick(y): return np.interp(y,[0,sp['elbow'][0],wy,dig,dig+.42*(sp['half']-dig)],[.024,.0185,.0125,.0060,.0012])*sc
    camber=lambda t:.020*sc*(1-(2*t-1)**2)
    t=np.concatenate([(np.linspace(1,0,nu)**1.6),(np.linspace(0,1,nu)**1.6)[1:]]); sg=np.concatenate([np.ones(nu),-np.ones(nu-1)]); prof=lambda t:np.sqrt(np.clip(t,0,1))*(1-t)*1.9
    co=[]; uv=[]; yy=[]
    for y in ys:
        c=float(chord(y)); h=float(thick(y)); x=float(Le(y))
        for a,b in zip(t,sg):
            z=z0+camber(a*.45)+(b*.62+.12)*h*prof(a)-.0085*sc*float(ss(dig-.02,dig+.42*(sp['half']-dig),y)); co.append((x-a*c,s*y,z)); yy.append(y); r=UP if b>0 else UN; uv.append(((r[0]+2+min(1,y/(dig*1.09))*(r[2]-4))/S,(r[1]+2+a*(r[3]-4))/S))
    n=len(t); f=grid(len(ys),n,flip=s<0); f.append(tuple(range(n)) if s<0 else tuple(range(n))[::-1]); a=(len(ys)-1)*n; f.append(tuple(range(a,a+n))[::-1] if s<0 else tuple(range(a,a+n)))
    B.add(co,uv,armweights(sp,yy,s),f,0,'arm')
    zt=lambda y:z0+.012*sc
    rj=np.random.default_rng(11)
    # flight feathers. each inner feather lies on top of the next outer one
    rows=8 if hi else 3; cols=2 if hi else 1; droop=.045 if G else .040
    (ry0,rx0),(ry1,rx1)=sp['proot']; P=sp['ptips']
    for i in range(10):
        a=i/9; root=(rx0+(rx1-rx0)*a,s*(ry0+(ry1-ry0)*a),zt(0)-.0045*a*sc); y,x=P[i]; tip=(x,s*y,zt(0)-.0050*sc-.006*a*sc); r=armweights(sp,ry0+(ry1-ry0)*a,s,.012)
        def w(u,r=r,a=a):
            q=ss(.12,.95,u)*(.25+.65*a); d={n:float(v)*(1-q) for n,v in r.items()}; d['wing_tip'+k]=d['wing_tip'+k]+q; return d
        feather(B,root,tip,(.046-.006*a)*sc*(1 if G else 1.16),(i,i+10),w,rows,cols,lead=.42-.02*i,roll=.10-.03*a,bow=.02+.055*a,droop=droop*(1-.4*a),point=.80-.20*a,base=.40,part='primary')
    n=sp['nsec']; y0=sp['shoulder'][0]*.95; ya=np.linspace(wy-.004,y0,n)
    for i,y in enumerate(ya):
        ex=float(np.interp(y,[y0,sp['elbow'][0],wy],[sp['shoulder'][1]*.4,sp['elbow'][1]*.6,wx*.55])); yt=y+(.020+.012*(1-i/n))*sc; tip=(float(Te(yt)),s*yt,zt(0)-.0045*sc+.0007*sc*min(i,3))
        feather(B,(ex,s*y,zt(0)+.001*sc),tip,(.038 if G else .040)*sc,(20,21),armweights(sp,y,s,.024),rows,cols,lead=.42,roll=.08,bow=.015,droop=droop*1.3,point=.80,base=.5,part='secondary')
    # cover feathers in rows, over and under the roots
    if lod<2:
        nc=27 if hi else 13; r3=3 if hi else 1
        for un,rowsdef in ((0,((.60,.078,.0042),(.42,.056,.0068))),(1,((.60,.070,-.0060),(.36,.052,-.0085)))):
            for ri,(cf,ln,dz) in enumerate(rowsdef if hi else rowsdef[:1]):
                for i in range(nc):
                    a=(i+.5*(ri%2))/nc; y=y0*.9+(dig*.985-y0*.9)*a; hand=float(ss(wy-.02,dig,y)); c=float(chord(y)); x=float(Le(y))-cf*c; L=ln*sc*(1-.25*hand); dirv=Vector((-1,s*(.12+.75*hand),0)).normalized(); jit=rj.normal(0,1,3); L*=1+.05*jit[0]; dirv.y+=.03*jit[1]; hh=float(thick(y)); zs=z0+camber(cf*.45)+((.74 if not un else -.50)*hh*prof(cf)); r=Vector((x,s*y,zs+(-.0012 if not un else .0010)*sc)); zend=zt(0)+((.0042-.0012*ri*0+.0022*ri) if not un else (-.0056-.0010*ri))*sc*(1-.35*hand)
                    tp=r+dirv*L; tp.z=zend; feather(B,r,tp,(.032 if not un else .038) *sc*(1+.05*jit[2]) if hi else .054*sc,((29,29) if (not G and hand>.35) else ((24,30,31)[int(rj.integers(3))],24)) if not un else (25,25),armweights(sp,y,s,.022),r3,2 if hi else 1,lead=.5,roll=.05 if not un else -.02,point=.62,base=.6,droop=-.035 if not un else .03,part='cover',twoside=False,cup=1. if not un else -1.2)
def body(B,sp,lod,spine=None):
    b=sp['body']; bx=np.array([q[0] for q in b]); hi=lod==0; nr,ns=((46,28),(22,14),(8,6))[lod]
    u=np.linspace(0,1,nr); xs=body_x(sp,u); f=lambda j:pchip(bx,[q[j] for q in b],xs); zc,w,up,dn=f(1),f(2),f(3),f(4); th=np.linspace(0,2*np.pi,ns+1); co=[]; uv=[]; xx=[]
    for i in range(nr):
        for j,t in enumerate(th):
            c,sn=math.cos(t),math.sin(t); y=w[i]*np.sign(sn)*abs(sn)**.92; z=(up[i] if c>0 else dn[i])*np.sign(c)*abs(c)**.95
            if spine is None: p=(xs[i],y,zc[i]+z)
            else: (px,pz),(tx,tz),k=spine(xs[i]); p=(px-tz*z*k,y*k,pz+tx*z*k)
            co.append(p); uv.append(((2+u[i]*(BODY[2]-4))/S,(1.5+t/(2*np.pi)*(BODY[3]-3))/S)); xx.append(xs[i])
    xx=np.array(xx); n=ns+1; xh,xn=sp['neckx']; h=ss(xh-.018,xh+.014,xx); nk=ss(xn-.03,xn+.025,xx)*(1-h); tl=ss(-.12*sp['k'],-.19*sp['k'],xx)*.8; W={'head':h,'neck':nk,'tail':tl,'body':1-h-nk-tl}
    fc=grid(nr,n); fc.append(tuple(range(n-1))[::-1]); a=(nr-1)*n; fc.append(tuple(range(a,a+n-1))); B.add(co,uv,W,fc,0,'body')
def place(spine,p):
    if spine is None: return p
    (px,pz),(tx,tz),k=spine(p[0]); b=p; zc=spine.zc(p[0]); z=p[2]-zc; return (px-tz*z*k,p[1]*k,pz+tx*z*k)
def head(B,sp,lod,spine=None):
    G=sp['name']=='gull'; b=sp['bill']; hi=lod==0; nr,ns=(16,9) if hi else ((6,5) if lod==1 else (3,3)); u=1-(1-np.linspace(0,1,nr))**1.5; L=b['x1']-b['x0']; d=b['dep']; w=b['wid']; hd={'head':1.}
    # upper and lower halves of the bill
    top=pchip([0,.35,.62,.82,.94,1],[.53,.50,.48,.36,.10,-.28] if G else [.46,.38,.42,.47,.16,-.46],u)*d; cut=pchip([0,.5,.8,.93,1],[-.04,-.02,-.03,-.10,-.34] if G else [-.10,-.10,-.10,-.20,-.48],u)*d
    bot=pchip([0,.45,.70,.90,1],[-.44,-.40,-.50,-.24,-.10] if G else [-.50,-.44,-.48,-.30,-.18],u)*d; hw=pchip([0,.4,.75,.93,1],[.50,.36,.27,.15,.03] if G else [.50,.42,.36,.20,.03],u)*w
    ul=u*.94; cl=np.interp(ul,u,cut); bot=np.where(u>.97,cl-.02*d,bot); up_cut=cut
    for low in (0,1):
        co=[]; uv=[]; cut=cl if low else up_cut
        for i in range(nr):
            lx=ul[i] if low else u[i]
            for j in range(ns):
                a=j/(ns-1)*math.pi; y=hw[i]*math.cos(a)*(1. if not low else .9); hgt=(top[i]-cut[i]) if not low else (bot[i]-cut[i]+.02*d); z=cut[i]-(0 if not low else .02*d)+hgt*math.sin(a)**.8; co.append(place(spine,(b['x0']+L*lx,y,b['z']+z))); uv.append((((26+low)*64+3+58*j/(ns-1))/S,(1280+8+752*u[i])/S))
        f=grid(nr,ns,flip=not low); 
        f+=[(i*ns,(i+1)*ns,(i+1)*ns+ns-1,i*ns+ns-1)[::-1 if low else 1] for i in range(nr-1)]; B.add(co,uv,hd,f,0,'bill')
    if not G and lod<2:   # nose tube on top of the bill
        nt=7 if hi else 3; mt=9 if hi else 5; co=[]; uv=[]
        for i in range(nt):
            q=i/(nt-1); x=b['x0']+L*(-.05+.50*q); r=.0036*(1-.15*q)
            for j in range(mt):
                a=j/(mt-1)*2*math.pi; co.append(place(spine,(x,r*1.15*math.sin(a),b['z']+d*(.44-.05*q)+r*.95*math.cos(a)))); uv.append(patch_uv(28,4,q,j/(mt-1)))
        o=len(co); q=[place(spine,(b['x0']+L*.447,.0021*math.sin(j/(mt-1)*2*math.pi),b['z']+d*.40+.0021*math.cos(j/(mt-1)*2*math.pi))) for j in range(mt)]; B.add(co,uv,hd,grid(nt,mt,flip=True),0,'tube')
        B.add([p for p in co[-mt:]]+q,[patch_uv(28,4,.5,.5)]*mt+[patch_uv(28,3,.5,.5)]*mt,hd,grid(2,mt,flip=True),0,'tube'); c=place(spine,(b['x0']+L*.40,0,b['z']+d*.40)); B.add(q+[c],[patch_uv(28,3,.5,.5)]*(mt+1),hd,[(j,j+1,mt)[::-1] for j in range(mt-1)],0,'tube')
    if lod==2: return
    ex,ez,er=sp['eye']; xs=np.array([q[0] for q in sp['body']]); bw=float(pchip(xs,[q[2] for q in sp['body']],ex)); bz=float(pchip(xs,[q[1] for q in sp['body']],ex)); bu=float(pchip(xs,[q[3] for q in sp['body']],ex))
    for s in (1,-1):
        nn=6 if hi else 3; m=12 if hi else 6; yb=bw*math.sqrt(max(.05,1-((ez-bz)/bu)**2)); ax=Vector((.30,s*.94,.10)).normalized(); e1=Vector((0,0,1)).cross(ax).normalized(); e2=ax.cross(e1); c=Vector((ex,s*(yb-er*.62),ez)); co=[]; uv=[]
        for i in range(nn):
            a=i/(nn-1)*1.45
            for j in range(m+1):
                t=j/m*2*math.pi; p=c+ax*(er*math.cos(a))+(e1*math.cos(t)+e2*math.sin(t))*(er*math.sin(a)); co.append(place(spine,p)); r=min(1.,a/.95)*.5; uv.append(patch_uv(28,0,.5+r*math.cos(t),.5+r*math.sin(t)))
        B.add(co,uv,hd,grid(nn,m+1),0,'eye')
        if hi:   # eyelid ring
            co=[]; uv=[]
            for i in range(4):
                a=[.98,1.02,1.18,1.42][i]; rr=er*[1.0,1.08,1.10,.98][i]
                for j in range(m+1): t=j/m*2*math.pi; p=c+ax*(rr*math.cos(a))+(e1*math.cos(t)*1.10+e2*math.sin(t))*(rr*math.sin(a)); co.append(place(spine,p)); uv.append(patch_uv(28,0,.5+.54*math.cos(t),.5+.54*math.sin(t)) if G else patch_uv(28,3,.5,.5))
            B.add(co,uv,hd,grid(4,m+1),0,'eyelid')
def tail(B,sp,lod,spine=None,fold=0.):
    t=sp['tail']; n=sp['ntail'] if lod<2 else 3; rows=7 if lod==0 else 2
    for i in range(n):
        a=(i/(n-1)*2-1); ang=math.radians(t['spread']*a*(1-fold)); L=t['root']-t['tip']; tipx=t['tip']+t['round']*abs(a)**1.7; r=Vector((t['root'],a*.011*sp['k'],.0045-.0035*abs(a))); d=Vector((-math.cos(ang),math.sin(ang),0))
        q=r+d*((t['root']-tipx)/math.cos(ang)); q.z=.001-.006*abs(a)
        up=Vector((0,0,1)); r2=place(spine,r); q2=place(spine,q)
        feather(B,r2,q2,t['w'],(22,23),{'tail':1.},rows,2 if lod==0 else 1,lead=.5,roll=.0,point=.84,base=.45,droop=.02,part='tail')
def feet(B,sp,lod,mode='tucked',spine=None):
    if lod==2: return
    G=sp['name']=='gull'; k=sp['k']; hi=lod==0
    for s in (1,-1):
        leg='leg'+side(s); W={leg:1.}
        def tube(p,q,r0,r1,n=7 if hi else 4,part='leg'):
            p=Vector(p); q=Vector(q); a=(q-p).normalized(); e=a.orthogonal().normalized(); f=a.cross(e); m=5 if hi else 2; co=[]; uv=[]
            for i in range(m):
                h=i/(m-1); r=r0+(r1-r0)*h+.0006*math.sin(h*9)
                for j in range(n+1): t=j/n*2*math.pi; co.append(p.lerp(q,h)+(e*math.cos(t)+f*math.sin(t))*r); uv.append(patch_uv(28,1,j/n,h))
            B.add(co,uv,W,grid(m,n+1),0,part)
        x=-.108*k; z=-.0395*k; j0=(x,s*.020*k,z); j1=(x-.070*k,s*.014*k,z+.0135*k); tube(j0,j1,.0034*k,.0026*k)
        # folded toes and web, lying back under the tail
        a=Vector(j1); toes=[a+Vector((-.054*k,s*o*k,.0105*k)) for o in (-.006,.003,.011)]
        for q in toes: tube(a,q,.0021*k,.0010*k,5 if hi else 3)
        o=[a]+toes; B.add(o,[patch_uv(28,2,*q) for q in ((.5,0),(0,1),(.5,1),(1,1))],W,[(0,1,2),(0,2,3)],0,'web')
def scapulars(B,sp,lod):
    """cover the join between back and wing"""
    G=sp['name']=='gull'; k=sp['k']; hi=lod==0; z0=sp['z0']
    if lod==2: return
    b=np.array(sp['body']); bx,bz,bw,bu=b[:,0],b[:,1],b[:,2],b[:,3]; rj=np.random.default_rng(5)
    for s in (1,-1):
        for ri in range(4 if hi else 2):
            n=6 if hi else 3
            for i in range(n):
                y=(.004+.062*(i+.5*(ri%2))/n)*k; x=(.052-.036*ri)*k; q=lambda x:max(0.,1-(y/float(pchip(bx,bw,x)))**2)**.5*float(pchip(bx,bu,x))+float(pchip(bx,bz,x)); z=max(q(x),z0+(.0175-.002*ri)*k)+.0002; z2=max(q(x-.055*k),z0+.0135*k)+.0045*k; L=.062*k*(1+.10*rj.normal()); x+=.010*k*rj.uniform(-1,1); a=armweights(sp,max(y-.018,0),s); r=Vector((x,s*y,z))
                e=r+Vector((-L,s*.006*k,0)); e.z=z2; feather(B,r,e,(.032 if hi else .052)*k,((24,30,31)[int(rj.integers(3))],24),a,3 if hi else 1,2 if hi else 1,lead=.5,roll=-.18*(y/(.066*k)),point=.6,base=.6,droop=-.02,part='scapular',twoside=False)
GULL.update(z0=.012,k=1.,neckx=(.175,.115)); FULMAR.update(z0=.010,k=.80,neckx=(.128,.088))
BONES=lambda sp:{ # name: (parent, head, tail)
 'root':(None,(0,0,0),(0,0,.05)),'body':('root',(-.06*sp['k'],0,-.005),(.04*sp['k'],0,-.003)),'neck':('body',(sp['neckx'][1],0,.006),(sp['neckx'][0],0,.018)),'head':('neck',(sp['neckx'][0],0,.018),(sp['bill']['x0'],0,.022)),'tail':('body',(sp['tail']['root']+.02,0,0),(sp['tail']['tip'],0,0)),
 **{n+side(s):(p if p=='body' else p+side(s),(a[1],s*a[0],sp['z0']+.012),(b[1],s*b[0],sp['z0']+.012)) for s in (1,-1) for n,p,a,b in (('wing_upper','body',sp['shoulder'],sp['elbow']),('wing_fore','wing_upper',sp['elbow'],sp['wrist']),('wing_hand','wing_fore',sp['wrist'],sp['digit']),('wing_tip','wing_hand',sp['digit'],(sp['ptips'][9][0]*.985,sp['ptips'][9][1]*.95)))},
 **{'leg'+side(s):('body',(-.055*sp['k'],s*.022*sp['k'],-.035*sp['k']),(-.13*sp['k'],s*.018*sp['k'],-.035*sp['k'])) for s in (1,-1)}}
def armature(sp,name):
    a=bpy.data.armatures.new(name); o=bpy.data.objects.new(name,a); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT')
    for n,(p,h,t) in BONES(sp).items():
        e=a.edit_bones.new(n); e.head=h; e.tail=t; e.parent=a.edit_bones[p] if p else None
        e.align_roll(Vector((0,0,1)))
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in o.pose.bones: pb.rotation_mode='XYZ'
    return o
def tomesh(B,name,mats,arm=None):
    me=bpy.data.meshes.new(name); me.from_pydata(B.v,[],B.f); uv=me.uv_layers.new(name='UVMap'); li=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',li); uv.data.foreach_set('uv',np.array(B.uv,np.float32)[li].ravel())
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index',B.m); me.polygons.foreach_set('use_smooth',[True]*len(B.f)); me.update(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); g={}
    for i,w in enumerate(B.w):
        t=sum(w.values()) or 1
        for k,a in w.items():
            if k not in g: g[k]=o.vertex_groups.new(name=k)
            g[k].add([i],a/t,'REPLACE')
    if arm: o.parent=arm; m=o.modifiers.new('Armature','ARMATURE'); m.object=arm
    return o
def tris(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
def make(which,lod=0,mats=None,name=None):
    sp=SPEC[which]; B=Buf(); body(B,sp,lod); head(B,sp,lod); tail(B,sp,lod); feet(B,sp,lod); scapulars(B,sp,lod); nb=len(B.v)
    for s in (1,-1): wing(B,sp,s,lod)
    if lod==2: B.uv=[B.uv[i] if i>=nb else FAR(B.v[i][0],B.v[i][1],B.v[i][2]>-.005) for i in range(len(B.v))]
    arm=armature(sp,(name or which)+'_rig'); o=tomesh(B,name or '%s_lod%d'%(which,lod),mats or [None,None],arm); return arm,o,B
def textures(which,fresh=False):
    sp=SPEC[which]; n=[which+'_color',which+'_normal',which+'_rough']
    if not fresh and all(os.path.exists(WORK+q+'.png') for q in n):
        r=[]
        for q in n: i=bpy.data.images.load(WORK+q+'.png'); i.name=q; i.colorspace_settings.name='sRGB' if q.endswith('color') else 'Non-Color'; r.append(i)
        return r
    c,N,r=paint(sp); return [image(n[0],c,True),image(n[1],N,False),image(n[2],r,False)]
def mats(which,fresh=False):
    im=textures(which,fresh); sp=SPEC[which]; return [material(sp,False,im),material(sp,True,im)]

# ---------------------------------------------------------------- the sitting fulmar
def sitspine(sp,body=17,neck=66,headup=-3,look=0.):
    b=sp['body']; bx=np.array([q[0] for q in b]); zc=[q[1] for q in b]; k=sp['k']; X=np.linspace(-.40,.30,1401); n0,n1=.045*k/.8,.118*k/.8; n2=.150*k/.8
    th=body+(neck-body)*ss(n0,n0+.045,X)+(headup-neck)*ss(n1-.012,n2,X); th=th+(-14)*ss(-.10,-.20,X); ds=np.where((X>n0)&(X<n2),.86,1.); d=(X[1]-X[0])*ds; T=np.radians(th); i0=int(np.argmin(np.abs(X))); px=np.cumsum(np.cos(T)*d); pz=np.cumsum(np.sin(T)*d); px-=px[i0]; pz-=pz[i0]
    def f(x): return (float(np.interp(x,X,px)),float(np.interp(x,X,pz))),(float(np.interp(x,X,np.cos(T))),float(np.interp(x,X,np.sin(T)))),1.0+.07*float(ss(.10,.0,x)*ss(-.14,-.06,x))
    f.zc=lambda x:float(pchip(bx,zc,x)); return f
def surf(sp,spine,x,th,off):
    b=sp['body']; bx=[q[0] for q in b]; w,u,d=(float(pchip(bx,[q[j] for q in b],x)) for j in (2,3,4)); z=(u if math.cos(th)>0 else d)*math.cos(th); y=w*math.sin(th); n=Vector((0,math.sin(th)*(u if math.cos(th)>0 else d),math.cos(th)*w)).normalized()
    p=(x,y+n.y*off,spine.zc(x)+z+n.z*off); (_,_),(tx,tz),_=spine(x); return Vector(place(spine,p)),Vector((-tz*n.z,n.y,tx*n.z)).normalized()
def makesit(which='fulmar',lod=0,mats=None,name=None,**kw):
    sp=SPEC[which]; B=Buf(); sn=sitspine(sp,**kw); body(B,sp,lod,sn); head(B,sp,lod,sn); tail(B,sp,lod,sn,fold=.65); k=sp['k']/.8; rj=np.random.default_rng(4); hi=lod==0; W={'body':1.}
    for s in (1,-1):
        nx,nt=(12,9) if hi else ((6,5) if lod==1 else (4,3)); co=[]; uv=[]; bulge=lambda a,b:.013*k*(math.sin(math.pi*min(1,max(0,a)))**.6)*(math.sin(math.pi*min(1,max(0,b)))**.5)
        X=lambda a:(.060-.205*a)*k; T=lambda a,b:.10+(1.78-.95*a)*b
        for i in range(nx):
            for j in range(nt):
                a=i/(nx-1); b=j/(nt-1); p,_=surf(sp,sn,X(a),s*T(a,b),bulge(a,b)-.0012); co.append(p); uv.append(((UP[0]+20+(1-b)*400)/S,(UP[1]+10+a*480)/S))
        B.add(co,uv,W,grid(nx,nt,flip=s>0),0,'foldwing')
        if lod==2: continue
        def card(a0,b0,a1,b1,w,st,lift0,lift1,rows,part):
            p,n0=surf(sp,sn,X(a0),s*T(a0,b0),bulge(a0,b0)+lift0*k); q,n1=surf(sp,sn,X(a1),s*T(min(a1,1),b1),bulge(a1,b1)+lift1*k); n=(n0+n1).normalized(); feather(B,p,q,w*k,(st,24),W,rows,2 if hi else 1,lead=.5,point=.62,base=.55,droop=-.03,up=n,part=part,twoside=False)
        # primaries first, then secondaries, then rows of covers from the back to the front
        for i in range(6 if hi else 2):
            p,n=surf(sp,sn,(-.095+.004*i)*k,s*(.95-.07*i),.006*k); e=Vector(place(sn,((-.268+.013*i)*k,s*(.004+.0035*i)*k,.009*k+.0012*i*k))); feather(B,p,e,.030*k,(9-i,19-i),W,6 if hi else 2,2 if hi else 1,lead=.45,point=.62,base=.6,up=(n+Vector((0,0,1.2))).normalized(),part='primary')
        for i in range(8 if hi else 3): b=.12+.78*i/(7 if hi else 2); card(.40,b,1.02-.10*b,.16+.62*b,.034 if hi else .06,20,-.001,.0040,5 if hi else 2,'secondary')
        rowsn=6 if hi else 3; m=8 if hi else 4
        for ri in range(rowsn)[::-1]:
            for i in range(m):
                b=.04+.92*(i+.5*(ri%2))/m+.015*rj.normal(); a=.02+.60*ri/(rowsn-1)*(1 if hi else .8)+.015*rj.normal(); L=(.20+.13*ri/(rowsn-1)); card(a,b,min(a+L,.98),b*.97,(.026+.010*ri/(rowsn-1)) if hi else .055,(24,30,31)[int(rj.integers(3))],-.0014,.0022,3 if hi else 1,'cover')
    old=BONES(sp); arm=bpy.data.armatures.new((name or which)+'_sit_rig'); o=bpy.data.objects.new(arm.name,arm); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT')
    for n in ('root','body','neck','head','tail'):
        pr,h,t=old[n]; e=arm.edit_bones.new(n); e.head=place(sn,h) if n!='root' else (0,0,-.06); e.tail=place(sn,t) if n!='root' else (0,0,-.01); e.parent=arm.edit_bones[pr] if pr else None; e.align_roll(Vector((0,0,1)))
    bpy.ops.object.mode_set(mode='OBJECT'); m=tomesh(B,name or which+'_sit_lod%d'%lod,mats or [None,None],o); return o,m,B
