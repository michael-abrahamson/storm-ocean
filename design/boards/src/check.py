"""python check.py  -> proves 44 pictures of 1290x540 and 44 matching entries"""
import json,os,struct,sys
B=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); J=json.load(open(os.path.join(B,'frames.json'),encoding='utf8')); bad=[]
want=[f'{s}{i}' for s in 'abcs' for i in range(1,9)]+[f'v{l}-{d}' for l in 'abc' for d in 'nsew']
def size(p):
    d=open(p,'rb').read(); i=2
    while True:
        m,l=d[i+1],struct.unpack('>H',d[i+2:i+4])[0]
        if 0xC0<=m<=0xC3: h,w=struct.unpack('>HH',d[i+5:i+9]); return w,h
        i+=2+l
ids=[x['id'] for x in J]; keys={'id','set','n','title','seconds','camera','lens','light','weather','sound','happens'}
if sorted(ids)!=sorted(want): bad.append('ids differ')
for x in J:
    if set(x)!=keys or any(x[k] in('',None) for k in keys): bad.append(x['id']+' fields')
    if '\u2014' in json.dumps(x,ensure_ascii=False): bad.append(x['id']+' dash')
for i in want:
    p=os.path.join(B,i+'.jpg')
    if not os.path.exists(p) or size(p)!=(1290,540): bad.append(i+' picture')
jp=[f for f in os.listdir(B) if f.endswith('.jpg')]
if len(jp)!=44: bad.append(f'{len(jp)} jpgs')
print('FAIL',bad) if bad else print('PASS 44 pictures at 1290x540, 44 matching entries'); sys.exit(bool(bad))
