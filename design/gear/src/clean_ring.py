"""Takes the faded place name and number off a copy of the Poly Haven life ring picture. The download is not changed."""
import sys; sys.path.insert(0,'C:/Users/Michael/Documents/storm-ocean/design/boats/src')
from stand import *
import numpy as np
im=bpy.data.images.load(MOD+'lifebuoy/textures/lifebuoy_diff_2k.jpg'); n=im.size[0]; a=np.empty(n*n*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(n,n,4)[::-1].copy()
g=np.random.default_rng(1)
for x0,y0,x1,y1 in((1600,350,1965,800),(1255,1385,1570,1860),(690,700,800,860)):
    r=a[y0:y1,x0:x1]; m=np.minimum(r[...,1],r[...,2])>.27
    for _ in range(5): m=m|np.roll(m,1,0)|np.roll(m,-1,0)|np.roll(m,1,1)|np.roll(m,-1,1)
    red=(a[...,0]>.45)&(np.minimum(a[...,1],a[...,2])<.24); S=a[900:1120,1700:1900]; ok=S[red[900:1120,1700:1900]]   # clean red cloth from the same picture
    h,w=m.shape; yy,xx=np.mgrid[0:h,0:w]; f=S[yy%220,xx%200]; bad=np.minimum(f[...,1],f[...,2])>.27; f=f.copy(); f[bad]=ok[g.integers(0,len(ok),bad.sum())]; r[m]=f[m]
o=bpy.data.images.new('c',n,n); o.pixels.foreach_set(a[::-1].ravel()); o.filepath_raw=R+'gear/work/lifebuoy_no_name.jpg'; o.file_format='JPEG'; o.save()
