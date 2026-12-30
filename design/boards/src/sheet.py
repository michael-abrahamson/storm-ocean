"""blender -b --python sheet.py -- out.jpg cols width a.jpg b.jpg ...   contact sheet for checking"""
import sys,numpy as np,OpenImageIO as o
a=sys.argv[sys.argv.index('--')+1:]; c=int(a[1]); w=int(a[2]); ims=[]
for f in a[3:]:
    b=o.ImageBuf(f); s=b.spec(); h=int(round(w*s.height/s.width)); ims.append(np.asarray(o.ImageBufAlgo.resize(b,roi=o.ROI(0,w,0,h)).get_pixels('uint8'))[...,:3])
while len(ims)%c: ims.append(np.zeros_like(ims[0]))
r=np.vstack([np.hstack([np.pad(q,((0,4),(0,4),(0,0)))for q in ims[i:i+c]]) for i in range(0,len(ims),c)]); sp=o.ImageSpec(r.shape[1],r.shape[0],3,'uint8'); sp.attribute('Compression','jpeg:88'); q=o.ImageOutput.create(a[0]); q.open(a[0],sp); q.write_image(np.ascontiguousarray(r)); q.close()
