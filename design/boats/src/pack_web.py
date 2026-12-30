"""Packs the pictures of bake_web.py and the chosen close-up surfaces into small files in public/boat. Run: blender -b -P pack_web.py"""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import numpy as np
WEB=WORK+'web/'; OUTP=R+'../public/boat/'
def load(p,raw=True):
    im=bpy.data.images.load(p); 
    if raw: im.colorspace_settings.name='Non-Color'
    w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h,w,4)[...,:3]
def half(a): return (a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4
def save(a,name,q=90):
    h,w=a.shape[:2]; im=bpy.data.images.new(name,w,h,alpha=False); im.colorspace_settings.name='Non-Color'; p=np.ones((h,w,4),np.float32); p[...,:3]=np.clip(a,0,1); im.pixels.foreach_set(p.ravel()); s=bpy.context.scene; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=q; s.view_settings.view_transform='Raw'; im.save_render(OUTP+name+'.jpg',scene=s,quality=q); print(name,w,round(os.path.getsize(OUTP+name+'.jpg')/1e6,2),'MB',flush=True); bpy.data.images.remove(im)
if 'light' not in sys.argv:
  for n,q in(('paint',90),('wear',93),('normal',93)): a=load(WEB+n+'.png'); save(a if n=='paint' else half(a),n,q)   # the page adds its own fine grain, so only the paint needs the full size
g=lambda n:np.load(WEB+n+'.npy').astype(np.float32)
sf=half(load(WEB+'surface.png')); sf[...,0]=g('sky').mean(2); save(sf,'surface',92)
save(np.sqrt(np.clip(g('lamps')/4,0,1)),'lamps',97)
c=half(g('cabin')); c=c.mean(2)/np.percentile(c.mean(2),99.9); save(np.repeat(np.sqrt(np.clip(c,0,1))[...,None],3,2),'cabin',90)
T=TEX
for n,col,nor,rough in(('plate','blue_metal_plate/Diffuse.jpg','blue_metal_plate/nor_gl.jpg','blue_metal_plate/Rough.jpg'),('rust','rust_coarse_01/Diffuse.jpg','rust_coarse_01/nor_gl.jpg','rust_coarse_01/Rough.jpg'),('tread','DiamondPlate008C/DiamondPlate008C_2K-JPG_Color.jpg','DiamondPlate008C/DiamondPlate008C_2K-JPG_NormalGL.jpg','DiamondPlate008C/DiamondPlate008C_2K-JPG_Roughness.jpg'),('rubber','Rubber004/Rubber004_2K-JPG_Color.jpg','Rubber004/Rubber004_2K-JPG_NormalGL.jpg','Rubber004/Rubber004_2K-JPG_Roughness.jpg')):
    c=half(load(T+col)); m=half(load(T+nor)); m[...,2]=half(load(T+rough))[...,0]; print(n,'mean colour',c.mean((0,1)),'mean rough',m[...,2].mean()); save(c,n+'-colour',88); save(m,n+'-shape',90)
# the four instrument screens side by side, two by two
bpy.ops.wm.open_mainfile(filepath=WORK+'G.blend'); S=np.zeros((512,512,3),np.float32)
for i,n in enumerate(('radar','plotter','sounder','radio')):
    im=bpy.data.images['screen '+n]; a=np.empty(256*256*4,np.float32); im.pixels.foreach_get(a); S[(i//2)*256:(i//2+1)*256,(i%2)*256:(i%2+1)*256]=a.reshape(256,256,4)[...,:3]
save(S,'screens',90)
