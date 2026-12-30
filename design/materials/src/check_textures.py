# read-only texture check: size, seams, baked shadow, tiling, normal direction
import OpenImageIO as oiio, numpy as np, os, glob
R="C:/Users/Michael/Documents/storm-ocean/design/assets/textures/"
def L(f,n=512):
    b=oiio.ImageBuf(f); s=b.spec(); h=int(n*s.height/s.width)
    b2=oiio.ImageBufAlgo.resize(b,roi=oiio.ROI(0,n,0,h,0,1,0,s.nchannels)); return b2.get_pixels(oiio.FLOAT)[...,:3],(s.width,s.height,s.nchannels,str(s.format))
def pick(d,*k):
    for x in k:
        g=glob.glob(R+d+'/*'+x+'*'); g=[q for q in g]
        if g: return g[0]
def g(a): return a.mean(2) if a.ndim==3 else a
def cc(a,b): a=a-a.mean();b=b-b.mean(); return float((a*b).mean()/(a.std()*b.std()+1e-9))
for d in sorted(os.listdir(R)):
    if not os.path.isdir(R+d): continue
    c,sc=L(pick(d,'Diffuse','_Color')); l=g(c)
    n,sn=L(pick(d,'nor_gl','NormalGL')); H,sh=L(pick(d,'Displacement')); H=g(H); r,_=L(pick(d,'Rough')); 
    ao=pick(d,'AmbientOcc','AO.'); aoc=cc(l,g(L(ao)[0])) if ao else float('nan')
    m=pick(d,'Metalness','Metal.'); mm=g(L(m)[0]).mean() if m else None
    # normal GL: green ~ -dH/drow (row down)
    gy=np.gradient(H,axis=0); gx=np.gradient(H,axis=1)
    N=n[...,1]-.5; NX=n[...,0]-.5
    # shadow: colour correlates with slope toward one side
    sx,sy=cc(l,NX),cc(l,N)
    seam=(abs(l[0]-l[-1]).mean()/abs(l[0]-l[1]).mean(), abs(l[:,0]-l[:,-1]).mean()/abs(l[:,0]-l[:,1]).mean())
    k=32; lo=l[:l.shape[0]//k*k,:l.shape[1]//k*k].reshape(l.shape[0]//k,k,-1,k).mean((1,3))
    print(f"{d:24s} {sc} nrm{sn[:2]} H{sh[3]} mean{c.mean((0,1)).round(2)} rough{g(r).mean():.2f}+-{g(r).std():.2f} metal{mm} ccH{cc(l,H):+.2f} ccAO{aoc:+.2f} slope{sx:+.2f},{sy:+.2f} NvsH x{cc(NX,-gx):+.2f} y{cc(N,gy):+.2f} seam{seam[0]:.1f},{seam[1]:.1f} blot{lo.std()/l.mean():.2f} Hstd{H.std():.3f}")
