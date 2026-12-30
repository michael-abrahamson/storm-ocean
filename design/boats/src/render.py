"""render.py -- <id> <scale> <what,what> ; what = side deck under turn night inside"""
import sys; sys.path.insert(0,__file__.replace('\\','/').rsplit('/',1)[0])
from stand import *
import night as NI
a=sys.argv[sys.argv.index('--')+1:]; id=a[0]; sc=float(a[1]); what=a[2].split(','); dst=OUT if sc>=1 else TMP
# ready-made boats: (height of the roof edge, mid x of the wheelhouse, half width, mast x, mast lamp height)
LAMPS={'A':(6.9,3.6,1.5,1.7,10.6),'B':(5.2,5.4,1.5,3.9,10.0),'C':(5.5,-5,1.1,5.6,8.6),'D':(5.2,-7,1.0,7.6,9.4),'E':(7.6,5,1.4,4.2,11.5)}
def lampspots(id):
    """find real steel to hang the lamps on, so none floats"""
    zr,xm,hw,mx,mz=LAMPS[id]; s=bpy.context.scene; dg=bpy.context.evaluated_depsgraph_get(); out=[]; aft=-1 if id in 'ABE' else 1
    for d in (aft,-aft):
        for y in (hw,-hw):
            best=None
            for z in (zr,zr-.3,zr+.3,zr-.6,zr+.6,zr-1):
                # start at the middle of the house and step outwards: last wall hit from outside
                ok,p,*_=s.ray_cast(dg,Vector((xm+d*7,y,z)),Vector((-d,0,0)),distance=7)
                if ok and (best is None or (p.x-best[0])*d>0): best=(p.x,z)
            x,z=best or (xm,zr); out.append(((x+d*.18,y,z),(.8*d,.55*(1 if y>0 else -1),-1),420 if d==aft else 300))
    ok,p,*_=s.ray_cast(dg,Vector((mx-3,0,mz)),Vector((1,0,0)),distance=6); out.append(((p.x-.2 if ok else mx,0,mz),((-.55 if id in 'ABE' else -.45),-.35,-1),700))
    return out
DECK={'G':((5.2,-9.8,8.6),(-3.6,.1,3.9)),'C':((8.5,-9.5,8.2),(-3.2,.2,2.6)),'D':((6.5,-9.5,8.6),(-4.2,.2,3.2)),'B':((-7.5,-10,8.0),(2.6,.2,3.3)),'E':((-8.5,-11,10.5),(1.5,.2,4.4))}
GLOW={'G':float(os.environ.get('GLOW','40'))}   # G: 40 W, a stand-in for light scattered by spray
def go():
    for w in what:
        reset(); bpy.ops.wm.open_mainfile(filepath=WORK+id+'.blend'); cycles(); s=bpy.context.scene; s.camera=None
        ob=[o for o in s.objects if o.type=='MESH']; lo,hi=fit(ob)
        def val(g,v):
            if g in bpy.data.node_groups: bpy.data.node_groups[g].nodes['v'].outputs[0].default_value=v
        val('wetness',1 if w in('night','inside') else 0)
        if w!='night' and w!='inside':
            for m in bpy.data.materials:
                if m.name in('lamp glass','port light','starboard light','white light','cabin light'):
                    for n in m.node_tree.nodes:
                        if n.type=='EMISSION': n.inputs[1].default_value=.8
            for o in list(s.objects):
                if o.type=='LIGHT': o.hide_render=True
        kz=lo.z if id!='A' else -3.9
        if w=='night':
            sp=lampspots(id) if id in LAMPS else []
            NI.sea(); NI.nightlight(GLOW.get(id,135))
            if id in LAMPS:
                NI.wetten()
                for p,a_,w_ in sp: NI.lamp(p,a_,w_)
            shot(dst+f'{id}-night.jpg',1290,540,NI.NCAM[0],NI.NCAM[1],NI.NCAM[2],160,3.4,sc)
        elif w=='inside':
            NI.sea(); NI.nightlight(GLOW.get(id,135))
            c=s['inside_cam']; shot(dst+f'{id}-inside.jpg',1000,750,c[:3],c[3:6],c[6],220,c[7],sc)
        elif w=='under':
            grey(kz,False); shot(dst+f'{id}-under.jpg',1000,750,(19,-29,-13.5),(0,0,-.2),50,96,.6,sc)
        elif w=='deck':
            grey(kz); c=DECK.get(id,((-8.5,-10,9.8),(2.2,.2,4.6))); shot(dst+f'{id}-deck.jpg',1000,750,c[0],c[1],32,128,.6,sc)
        elif w=='side':
            grey(kz); shot(dst+f'{id}-side.jpg',1000,750,*SIDE,50,128,.6,sc)
        elif w=='turn':
            grey(kz); piv=bpy.data.objects.new('p',None); s.collection.objects.link(piv)
            n=24
            for k in range(n):
                # the camera and lights stay, the boat turns
                an=math.radians(-360/n*k)
                piv.rotation_euler=(0,0,an)
                if k==0:
                    for o in ob+[b for b in s.objects if b.name.split('.')[0]=='block']:
                        if o.parent is None: o.parent=piv
                shot(dst+f'{id}-turn-{k:02d}.jpg',640,480,*SIDE,50,64,.6,sc)
go()
