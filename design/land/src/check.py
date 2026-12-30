"""Checks: sizes, json against files, triangle budgets, plain text."""
import json,os,glob,OpenImageIO as o
L='C:/Users/Michael/Documents/storm-ocean/design/land/'; R=json.load(open(L+'land.json',encoding='utf8')); bad=[]
need=[f'{n}-{q}{v}.jpg' for n in('cliff','lighthouse') for q in 'ABCD' for v in('','-night','-close')]+['lens-A.jpg','lens-A-lit.jpg']+[f'rocks-{q}.jpg' for q in 'ABC']+[f'lod-{n}-{i}{w}.jpg' for n in('cliff','tower','rock') for i in range(3) for w in('','-wire')]+[f'lod-{n}-pair{i}.jpg' for n in('cliff','tower') for i in(1,2)]+['lod-rock-pair1.jpg']
have={os.path.basename(f) for f in glob.glob(L+'*.jpg')}
bad+=[f'missing {f}' for f in need if f not in have]+[f'extra {f}' for f in have-set(need)]
for f in have:
    s=o.ImageBuf(L+f).spec()
    if (s.width,s.height)!=(1290,540): bad.append(f'{f} is {s.width}x{s.height}')
K='group letter name source source_url licence triangles textureMB seen good bad cost workLeft scores recommended'.split(); pre={'cliff':'cliff','lighthouse':'lighthouse','lens':'lens','rocks':'rocks','lod-cliff':'lod-cliff','lod-tower':'lod-tower','lod-rock':'lod-rock'}; seen=set()
B={'lod-cliff':[250000,60000,15000],'lod-tower':[80000,25000,6000],'lod-rock':[60000,15000,3000]}
for r in R:
    n=f"{r['group']}-{r['letter']}"
    if list(r)!=K: bad.append(n+' fields')
    if pre[r['group']]+'-'+r['letter']+'.jpg' not in have: bad.append(n+' no picture')
    if n in seen: bad.append(n+' twice')
    seen.add(n)
    if set(r['scores'])!=set('shape closeup textures parts licence work'.split()) or not all(0<=v<=5 for v in r['scores'].values()): bad.append(n+' scores')
    if any(c in json.dumps(r,ensure_ascii=False) for c in '\u2014\u2013'): bad.append(n+' dash')
    if r['group'] in B:
        b=B[r['group']][int(r['letter'])]; print(n,r['triangles'],'of',b)
        if r['triangles']>b: bad.append(n+' over budget')
for g in('cliff','lighthouse','lens','rocks'):
    if sum(r['recommended'] for r in R if r['group']==g)!=1: bad.append(g+' needs one recommendation')
print(len(have),'pictures,',len(R),'entries:', 'PASS' if not bad else bad)
