"""Writes gear.json from the numbers saved by gear.py, then checks pictures and budgets. Plain Python."""
import json,os,struct
G='C:/Users/Michael/Documents/storm-ocean/design/gear/'; I=lambda k:json.load(open(G+'work/'+k+'.json'))
sc=lambda *v:dict(zip(('shape','closeup','textures','parts','licence','work'),v)); TX='Rope, net, rubber, wood and rust pictures from Poly Haven and ambientCG (CC0)'
L=[('winch','A','Ship windlass, as it is','Ship Windlass Winch on Sketchfab','https://sketchfab.com/3d-models/ship-windlass-winch-c16e5ae35a0249b882f9c18904cd40a6','Gerhald','CC BY 4.0, credit needed','A steel anchor winch with chains, gears and hand wheels.','Very fine shapes and good metal pictures.','It hauls anchor chain, not trawl wire, so it is the wrong machine for the working deck. One single mesh, nothing can turn. Far too many triangles.','Heavy: 177,000 triangles and two large pictures.','Cut to 30,000 triangles and split the turning parts. Could serve on the bow.',sc(3,5,4,1,4,2),False),
('winch','B','Our own trawl winch','Our own work. '+TX,'','Storm ocean project','Ours, with CC0 parts','A blue split trawl winch: two drums of real wound wire, brake bands with red hand wheels, gear case, oil motor, warping heads.','The right machine, like the trawl winches in our deck photos. Each turn of wire is real. Drums, brakes and levers are separate parts.','Edges are cleaner than on a real old winch. No maker drawing was used, sizes come from photos.','Inside the 30,000 budget.','Bake its paint with the boat. Make the drums turn.',sc(4,4,4,5,5,4),True),
('net-drum','A','Our own net drum','Our own work. '+TX,'','Storm ocean project','Ours, with CC0 parts','A 2 m drum with a green net made of real strands, a loose end, floats, ropes, one rusty and one white flange.','The net is real strands, so light and rain pass through it. Close to the Irish deck photos.','The net is tidier than a real one and has one colour. The hoses are simple.','Inside the 40,000 budget. Far levels use a drawn net.','More tangle and a second net colour. Make the drum turn.',sc(5,4,4,5,5,4),True),
('safety','A','Life ring and life jacket, worn','Lifebuoy and Life Jacket from Poly Haven, aged by us','https://polyhaven.com/a/lifebuoy','Poly Haven','CC0, free for anything','A faded red ring and an orange jacket on a white steel panel.','Real looking cloth and straps. Salt and grime added.','The old place name on the ring was painted out by us. The jacket is a simple old type.','Cheap after we cut the triangles.','Reflective tape and a light on the ring.',sc(4,4,4,3,5,5),True),
('loose','A','Loose things on deck','Our own work. '+TX,'','Storm ocean project','Ours, with CC0 parts','Three fish boxes, a rope coil, four floats and a tyre with its rope.','Real sizes, simple closed shapes, ready to slide and roll.','The boxes and floats are clean, and the rope end bends in corners.','Cheap.','Dirt and scratches. Simple physics shapes and weights.',sc(4,3,3,5,5,4),True)]
J=[]
for g,l,n,s,u,a,lic,seen,good,bad,cost,wl,sco,rec in L: i=I(f'{g}-{l}'); J.append(dict(group=g,letter=l,name=n,source=s,source_url=u,author=a,licence=lic,triangles=i['triangles'],sizeM=i['size'],textureMB=i['textureMB'],seen=seen,good=good,bad=bad,cost=cost,workLeft=wl,scores=sco,recommended=rec))
json.dump(J,open(G+'gear.json','w',encoding='utf8'),indent=1); bad=[]
def size(p):
    d=open(p,'rb').read(); i=2
    while True:
        m,l=d[i+1],struct.unpack('>H',d[i+2:i+4])[0]
        if m in(0xC0,0xC1,0xC2): h,w=struct.unpack('>HH',d[i+5:i+9]); return w,h
        i+=2+l
for j in J:
    for e,s in(('',(1000,750)),('-night',(1290,540))):
        p=G+f"{j['group']}-{j['letter']}{e}.jpg"
        if not os.path.exists(p) or size(p)!=s: bad.append(p)
T={j['group']+j['letter']:j['triangles'] for j in J}; print(T,[(j['group'],j['textureMB'],j['sizeM']) for j in J])
if T['winchB']>30000 or T['net-drumA']>40000 or T['safetyA']+T['looseA']>15000: bad.append('budget')
for g in {j['group'] for j in J}:
    if sum(j['recommended'] for j in J if j['group']==g)!=1: bad.append(g)
if any(c in json.dumps(J,ensure_ascii=False) for c in '\u2014\u2013'): bad.append('dash')
print('gear','PASS' if not bad else bad)
