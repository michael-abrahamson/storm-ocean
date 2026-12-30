"""Copy finals from scratch to design/land, join the rock pairs, make the detail level pairs. Runs in Blender's own python."""
import os,sys,shutil,numpy as np,OpenImageIO as o
S=os.environ['S']; L='C:/Users/Michael/Documents/storm-ocean/design/land/'
rd=lambda p:np.asarray(o.ImageBuf(p).get_pixels('uint8'))[...,:3]
def wr(p,a): a=np.ascontiguousarray(a); s=o.ImageSpec(a.shape[1],a.shape[0],3,'uint8'); s.attribute('CompressionQuality',88); s.attribute('jpeg:subsampling','4:4:4'); b=o.ImageBuf(s); b.set_pixels(o.ROI(0,a.shape[1],0,a.shape[0]),a); assert b.write(p),b.geterror()
for q in 'ABCD':
    for v in('','-night','-close'):
        for n in('cliff','lighthouse'): shutil.copy(f'{S}/f/{n}-{q}{v}.jpg',L)
for n in('lens-A','lens-A-lit'): shutil.copy(f'{S}/f/{n}.jpg',L)
for q in 'ABC': wr(f'{L}rocks-{q}.jpg',np.concatenate([rd(f'{S}/f/rocks-{q}-{m}.jpg') for m in('grey','night')],1))
for n in('cliff','tower','rock'):
    for i in range(3):
        for w in('','-wire'): shutil.copy(f'{S}/lod-{n}-{i}{w}.jpg',L)
    for i in((1,2) if n!='rock' else (1,)):
        a,b=rd(f'{S}/lod-{n}-{i-1}-at{i}.jpg'),rd(f'{S}/lod-{n}-{i}.jpg'); d=np.abs(a.astype(int)-b).mean(2); m=d>0; x0=323; box=(slice(225,315),slice(590,700)) if n=='tower' else slice(None)
        print('PAIR',n,i,'mean difference of 255:',round(float(d.mean()),2),'on the object only:',round(float(d[box].mean()),2),'95%:',round(float(np.percentile(d,95)),1))
        h=[a[:,x0:x0+644].copy(),b[:,x0:x0+644].copy()]
        if n=='tower' and i==2:
            for q in h: c=np.repeat(np.repeat(q[232:302,280:380],3,0),3,1); q[318:528,322:622]=c; q[318:528,320:322]=q[318:528,622:624]=q[316:318,320:624]=q[528:530,320:624]=150
        out=np.concatenate(h,1)[:,:1290]; out=np.pad(out,((0,0),(0,1290-out.shape[1]),(0,0)),mode='edge'); out[:,643:645]=200; wr(f'{L}lod-{n}-pair{i}.jpg',out)
