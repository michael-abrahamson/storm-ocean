"""Checks design/boats: sizes, json against files, triangle budgets, physics hull. Plain Python, no packages."""
import json,os,struct
R='C:/Users/Michael/Documents/storm-ocean/design/boats/'; W=R+'work/'; bad=[]; n=0
def size(p):
    d=open(p,'rb').read(); i=2
    while i<len(d):
        m,l=d[i+1],struct.unpack('>H',d[i+2:i+4])[0]
        if m in(0xC0,0xC1,0xC2): h,w=struct.unpack('>HH',d[i+5:i+9]); return w,h
        i+=2+l
def want(f,s=None):
    global n; n+=1
    if not os.path.exists(R+f): bad.append('missing '+f); return
    z=size(R+f)
    if s and z!=s: bad.append(f'{f} is {z}, want {s}')
    if os.path.getsize(R+f)<6000: bad.append(f+' looks empty')
def glb(p):
    d=open(p,'rb').read(); l=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+l]); return j,d[28+l:]
def tris(j): return sum(j['accessors'][q['indices']]['count']//3 for nd in j['nodes'] if 'mesh' in nd for q in j['meshes'][nd['mesh']]['primitives'])
for k in 'ABCDEFG':
    for w,s in(('side',(1000,750)),('deck',(1000,750)),('under',(1000,750)),('night',(1290,540))): want(f'{k}-{w}.jpg',s)
    for t in range(24): want(f'{k}-turn-{t:02d}.jpg',(640,480))
for k in 'FG': want(k+'-inside.jpg',(1000,750))
for b in('lod-boat','lod-boatF'):   # plain names: G, the chosen boat
    for l in range(3): want(f'{b}-{l}.jpg',(1000,750)); want(f'{b}-{l}-wire.jpg',(1000,750))
    for f in('2-wire-near','pair-40m','pair-120m'): want(f'{b}-{f}.jpg')
want('hull-physics.jpg'); want('lod-boat-pair-stern-40m.jpg')
g=next(b for b in json.load(open(R+'boats.json',encoding='utf8')) if b['letter']=='G'); a=tris(glb(W+'boat-G-lod0.glb')[0])
if abs(a-g['triangles'])>50: bad.append(f"G json says {g['triangles']}, model has {a}")
J=json.load(open(R+'boats.json',encoding='utf8'))
if [b['letter'] for b in J]!=list('ABCDEFG'): bad.append('letters')
if sum(b['recommended'] for b in J)!=1: bad.append('recommended count')
K='letter name route source source_url author licence lengthM beamM triangles textureMB separateParts hullBelowWater wheelhouseInside seen good bad workLeft scores recommended'.split()
S={'shape','closeup','textures','parts','hull','inside','licence','work'}
for b in J:
    for k in K:
        if k not in b or b[k]=='' and k!='source_url': bad.append(f"{b['letter']} {k} empty")
    if set(b['scores'])!=S or not all(type(v)==int and 0<=v<=5 for v in b['scores'].values()): bad.append(b['letter']+' scores')
if '\u2014' in json.dumps(J,ensure_ascii=False) or '\u2013' in json.dumps(J,ensure_ascii=False): bad.append('dash')
for b in 'FG':
    for l,bud in enumerate((300000,100000,30000)):
        t=tris(glb(W+f'boat-{b}-lod{l}.glb')[0]); print(b,'lod',l,t,'of',bud)
        if t>bud: bad.append(f'{b} lod{l} {t}')
for k in 'FG':
    j,B=glb(W+f'physics-{k}.glb'); E={}; V=0.; T=0
    for m in j['meshes']:
        for q in m['primitives']:
            def acc(i):
                a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); c={'SCALAR':1,'VEC3':3}[a['type']]; f={5123:'H',5125:'I',5126:'f'}[a['componentType']]; return struct.unpack_from('<%d%s'%(a['count']*c,f),B,o)
            p=acc(q['attributes']['POSITION']); P=[tuple(round(x,4) for x in p[i:i+3]) for i in range(0,len(p),3)]; I=acc(q['indices'])
            for i in range(0,len(I),3):
                a,b,c=[P[x] for x in I[i:i+3]]; T+=1; V+=(a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6
                for e in((a,b),(b,c),(c,a)): E[e]=E.get(e,0)+1
    o=sum(1 for (a,b),c in E.items() if c!=1 or E.get((b,a),0)!=1); print('physics',k,T,'triangles, bad edges',o,'volume',round(V,1))
    if T>=500 or o or V<=0: bad.append('physics '+k)
print(n,'pictures;','PASS' if not bad else 'FAIL'); [print(' ',b) for b in bad]
