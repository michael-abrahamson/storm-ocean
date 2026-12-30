"""python check.py : proves 36 pictures at 1290x540, 36 matching entries, and that the exposure trio is one stop apart before tone mapping"""
import json,os,struct,sys,hashlib,numpy as np
import scenes as SN
B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); J=json.load(open(os.path.join(B,'looks.json'),encoding='utf8')); bad=[]; T=os.environ['LOOKTMP']
want='mood-a mood-b mood-c mood-d moonh-10 moonh-25 moonh-45 moond-front moond-side moond-behind cliffmoon-dec cliffmoon-south ratio-moon ratio-even ratio-lamps expo-minus1 expo-normal expo-plus1 real-a real-b real-c storm-a storm-b storm-c rain-a rain-b rain-c mist-05 mist-15 mist-50 light-a light-b light-c gust-a gust-b halo'.split()
def size(p):
    d=open(p,'rb').read(); i=2
    while True:
        m,l=d[i+1],struct.unpack('>H',d[i+2:i+4])[0]
        if 0xC0<=m<=0xC3: h,w=struct.unpack('>HH',d[i+5:i+9]); return w,h
        i+=2+l
keys={'id','group','letter','name','feeling','seen','good','bad','cost','settings'}
if sorted(x['id'] for x in J)!=sorted(want): bad.append('ids differ')
if sorted(f[:-4] for f in os.listdir(B) if f.endswith('.jpg'))!=sorted(want): bad.append('files differ')
for x in J:
    if set(x)!=keys or any(x[k] in('',None,{}) for k in keys): bad.append(x['id']+' fields')
    if '\u2014' in json.dumps(x,ensure_ascii=False) or '\u2013' in json.dumps(x,ensure_ascii=False): bad.append(x['id']+' dash')
h={}
for i in want:
    p=os.path.join(B,i+'.jpg')
    if not os.path.exists(p) or size(p)!=(1290,540): bad.append(i+' picture'); continue
    h.setdefault(hashlib.md5(open(p,'rb').read()).hexdigest(),[]).append(i)
print('same picture, on purpose:',[v for v in h.values() if len(v)>1])
a,b,c=[np.load(f'{T}/pre-expo-{k}.npy') for k in('minus1','normal','plus1')]; m=b>1e-6
for n,q in(('normal/minus1',b[m]/a[m]),('plus1/normal',c[m]/b[m])):
    s=np.log2(q); print(f'stops {n}: min {s.min():.4f} max {s.max():.4f}')
    if abs(s-1).max()>1e-3: bad.append('exposure '+n)
print('FAIL',bad) if bad else print('PASS 36 pictures at 1290x540, 36 matching entries, exposures exactly one stop apart'); sys.exit(bool(bad))
