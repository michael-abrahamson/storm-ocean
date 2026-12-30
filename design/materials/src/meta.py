"""python meta.py : writes ../materials.json from the file sizes and the notes below, then checks everything."""
import json,os,glob,struct
R="C:/Users/Michael/Documents/storm-ocean/"; O=R+"design/materials/"; T=R+"design/assets/textures/"
from sets import S,CLOSE
from notes import NOTES,REC,LIQ
MB=2048*2048/1048576   # one 2K map at 1 byte a pixel
def gpu(id,wide=1.):
    has=lambda *k: any(glob.glob(T+id+'/'+x) for x in k); m=2+1   # colour (BC7, opacity in its alpha), normal (BC5), one packed picture of shade, roughness and metal (BC7)
    return round(m*MB*1.3333*wide,1)
def maps(id):
    n={'colour':('Diffuse*','*_Color*'),'normal':('nor_gl*','*NormalGL*'),'roughness':('Rough.*','*Roughness*'),'height':('Displacement*','*_Displacement*'),'ambient occlusion':('AO.*','*AmbientOcc*'),'metalness':('Metal.*','*Metalness*'),'opacity':('*Opacity*',)}
    a=[k for k,v in n.items() if any(glob.glob(T+id+'/'+x) for x in v)]; need=['ambient occlusion','metalness']+(['opacity'] if id.startswith('Net') else [])
    return a,[x for x in need if x not in a]
out=[]
for s,l in S.items():
    for i,q in enumerate(l):
        L='ABCD'[i]; id=q['id']; key=f'{s}-{L}' if s!='hull-mix' else s; seen,good,bad=NOTES[id]; e=dict(surface=s,letter=L,id=id,name=q['name'],picture=key+'.jpg')
        if s in CLOSE: e['closePicture']=key+'-close.jpg'
        if q['src']=='own': 
            e.update(source='Made by us in Blender',source_url=None,licence='Ours',maps=['none, worked out by code'],missing=[],realSizeM=None,realSizeIsGuess=False,pixelsPerMetre=None,fileMB=0,gpuMB={'hull-mix':37.3}.get(s,0),gpuHow='No picture files. '+('Uses the blue plate set and the coarse rust set (16 MB each) and one 2K mask picture (5.3 MB).' if s=='hull-mix' else 'The live scene may bake one 1K mask, about 1.3 MB.'))
        else:
            ph=q['src']=='ph'; inc,mis=maps(id); w=.5 if q.get('geo')=='rope' else 1.
            f=[p for p in glob.glob(T+id+'/*') if not any(k in p for k in ('NormalDX',id+'.png','arm.jpg','Metal.jpg' if ph and False else '\0'))]
            sz=q['size']; e.update(source='Poly Haven' if ph else 'ambientCG',source_url=('https://polyhaven.com/a/' if ph else 'https://ambientcg.com/view?id=')+id,licence='CC0',maps=inc,missing=mis,realSizeM=sz,realSizeIsGuess=bool(q.get('guess')),pixelsPerMetre=round(2048/sz),fileMB=round(sum(os.path.getsize(p) for p in f)/1048576,1),gpuMB=gpu(id,w),gpuHow='Estimate: colour, normal and one packed picture at 2K, 1 byte a pixel (BC7 and BC5), plus a third for smaller copies. Height is not counted.')
        e.update(seen=seen,good=good,bad=bad,recommended=key in REC); out.append(e)
for k,(name,surf,letter,seen,good,bad) in LIQ.items():
    out.append(dict(surface=surf,letter=letter,id=k,name=name,picture=k+'.jpg',source='Made by us in Blender and numpy',source_url=None,licence='Ours',maps=['none, worked out by code'],missing=[],realSizeM=32 if surf=='foam' else None,realSizeIsGuess=False,pixelsPerMetre=128 if surf=='foam' else None,fileMB=0,gpuMB={'foam':5.3,'spray':1.3,'water':0}[surf],gpuHow={'foam':'Estimate: one 2K two-channel foam picture, or the same made live.','spray':'Estimate: one small sheet of torn water shapes. The moving points are extra.','water':'No pictures. The wave maps belong to the sea budget.'}[surf],seen=seen,good=good,bad=bad,recommended=k in REC))
json.dump(out,open(O+'materials.json','w',encoding='utf8'),indent=1,ensure_ascii=False)
# ---------- checks ----------
def size(p):
    d=open(p,'rb').read(); i=2
    while i<len(d):
        if d[i]!=0xFF: i+=1; continue
        m=d[i+1]
        if 0xC0<=m<=0xCF and m not in(0xC4,0xC8,0xCC): h,w=struct.unpack('>HH',d[i+5:i+9]); return w,h
        i+=2+struct.unpack('>H',d[i+2:i+4])[0]
bad=[]; want=set()
for e in out:
    exp=(1290,540) if e['surface'] in('water','foam','spray') else (1290,860)
    for k in('picture','closePicture'):
        if k in e:
            want.add(e[k]); p=O+e[k]
            if not os.path.exists(p): bad.append('missing '+e[k])
            elif size(p)!=exp: bad.append(f'{e[k]} is {size(p)}')
    for k in('seen','good','bad','name'):
        if '\u2014' in e[k] or '\u2013' in e[k] or not e[k]: bad.append('text '+e['id'])
bad+=['not in json '+os.path.basename(p) for p in glob.glob(O+'*.jpg') if os.path.basename(p) not in want]
for s in {e['surface'] for e in out}:
    n=sum(e['recommended'] for e in out if e['surface']==s)
    if n!=1: bad.append(f'{s} has {n} recommended')
tot={e['id']:e['gpuMB'] for e in out if e['recommended'] and e['surface']!='hull-mix'}
print('entries',len(out),'pictures',len(want),'problems',bad or 'none'); print('recommended set MB',round(sum(tot.values())+5.3,1),tot)
