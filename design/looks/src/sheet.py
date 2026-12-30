"""blender -b --python sheet.py -- out.jpg cols width height a.jpg ...   contact sheet for checking (crops or pads to height)"""
import sys,numpy as np,OpenImageIO as o
a=sys.argv[sys.argv.index('--')+1:]; c,w,H=map(int,a[1:4]); ims=[]
for f in a[4:]:
    b=o.ImageBuf(f); s=b.spec(); h=int(round(w*s.height/s.width)); q=np.asarray(o.ImageBufAlgo.resize(b,roi=o.ROI(0,w,0,h)).get_pixels('uint8'))
    q=q[...,:3] if q.shape[2]>=3 else np.repeat(q[...,:1],3,2); z=np.zeros((H,w,3),np.uint8); k=max((h-H)//2,0); q=q[k:k+H]; z[:len(q)]=q; ims.append(z)
while len(ims)%c: ims.append(np.zeros_like(ims[0]))
r=np.vstack([np.hstack([np.pad(q,((0,4),(0,4),(0,0)))for q in ims[i:i+c]]) for i in range(0,len(ims),c)]); sp=o.ImageSpec(r.shape[1],r.shape[0],3,'uint8'); sp.attribute('Compression','jpeg:88'); q=o.ImageOutput.create(a[0]); q.open(a[0],sp); q.write_image(np.ascontiguousarray(r)); q.close()
