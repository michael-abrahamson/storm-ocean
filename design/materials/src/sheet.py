# contact sheet, run with blender -b --python sheet.py -- out.jpg cols cellw cellh files...
import sys, numpy as np, OpenImageIO as oiio
a=sys.argv[sys.argv.index('--')+1:]
out,cols,cw,ch=a[0],int(a[1]),int(a[2]),int(a[3]); fs=a[4:]
rows=-(-len(fs)//cols)
S=np.zeros((rows*ch,cols*cw,3),np.float32)
for i,f in enumerate(fs):
    b=oiio.ImageBuf(f)
    if b.has_error: print('ERR',f,b.geterror()); continue
    sp=b.spec(); k=min((cw-6)/sp.width,(ch-6)/sp.height); w,h=int(sp.width*k),int(sp.height*k)
    b=oiio.ImageBufAlgo.resize(b,roi=oiio.ROI(0,w,0,h,0,1,0,sp.nchannels))
    p=b.get_pixels(oiio.FLOAT); p=np.repeat(p,3,2) if p.shape[2]<3 else p[...,:3]
    y,x=(i//cols)*ch,(i%cols)*cw; S[y:y+h,x:x+w]=p[:, :, :3]
o=oiio.ImageBuf(oiio.ImageSpec(S.shape[1],S.shape[0],3,oiio.UINT8)); o.set_pixels(oiio.ROI(0,S.shape[1],0,S.shape[0],0,1,0,3),S)
o.specmod().attribute('CompressionQuality',88); o.write(out)
