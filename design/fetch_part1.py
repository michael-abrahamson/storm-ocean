"""Downloads part 1 of download-list.md (approved by Michael, 29 December 2026) into design/assets/. Skips files already there."""
import json,urllib.request,urllib.parse,os,hashlib,io,zipfile
from concurrent.futures import ThreadPoolExecutor
O=os.path.dirname(os.path.abspath(__file__))+"/assets";UA={'User-Agent':'asset-reference-tool/1.0'}
MODELS='coastal_cliff_01 coastal_cliff_02 coastal_cliff_04 namaqualand_cliff_02 lifebuoy life_jacket'.split()
TEX='dark_rock marble_cliff_05 seaside_rock low_tide_rocks rusty_painted_metal blue_metal_plate green_metal_rust rusty_metal_04 rust_coarse_01 metal_plate_02 weathered_planks worn_plaster_wall white_plaster_rough_01 painted_plaster_wall aerial_grass_rock withered_grass'.split()
ACG='PaintedMetal006 PaintedMetal012 DiamondPlate008C DiamondPlate009 Rope001 Rope002 Net001A Net004A Rubber004'.split()
OKEXT=('.jpg','.png','.gltf','.bin','.exr','.usdc','.mtlx','.blend','.tres','.usda')
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read()
def save(url,dst,md5=None,size=None):
    if os.path.exists(dst) and (not md5 or hashlib.md5(open(dst,'rb').read()).hexdigest()==md5): return os.path.getsize(dst)
    assert url.startswith('https://dl.polyhaven.org/'),url
    b=get(url)
    if md5: assert hashlib.md5(b).hexdigest()==md5,'checksum '+dst
    os.makedirs(os.path.dirname(dst),exist_ok=True);open(dst,'wb').write(b);return len(b)
def inside(base,p):
    d=os.path.abspath(os.path.join(base,p));assert d.startswith(os.path.abspath(base)+os.sep),p;return d
def ph(k):
    f=json.loads(get('https://api.polyhaven.com/files/'+k));n=0
    if k in MODELS:
        b=f"{O}/models/{k}";g=f['gltf']['2k']['gltf'];n+=save(g['url'],f"{b}/{k}.gltf",g['md5'])
        for p,x in g['include'].items(): n+=save(x['url'],inside(b,p),x['md5'])
    else:
        for m in('Diffuse','nor_gl','Rough','Displacement','AO','Metal','arm'):
            q=f.get(m,{}).get('2k')
            if q:
                e='png' if m=='Displacement' and 'png' in q else 'jpg';x=q[e];n+=save(x['url'],f"{O}/textures/{k}/{m}.{e}",x['md5'])
    return k,n
def acg(k):
    b=f"{O}/textures/{k}"
    if os.path.isdir(b): return k,sum(os.path.getsize(b+'/'+x) for x in os.listdir(b))
    d=get('https://ambientcg.com/get?file='+k+'_2K-JPG.zip');z=zipfile.ZipFile(io.BytesIO(d));assert z.testzip() is None
    os.makedirs(b);n=0
    for i in z.infolist():
        nm=os.path.basename(i.filename)
        if nm.lower().endswith(('.jpg','.png')): open(b+'/'+nm,'wb').write(z.read(i));n+=i.file_size
    return k,n
def safe(j):
    try: return (*j[0](j[1]),'ok')
    except Exception as e: return j[1],0,'FAILED '+repr(e)[:150]
if __name__=='__main__':
    with ThreadPoolExecutor(4) as x: r=list(x.map(safe,[(ph,k) for k in MODELS+TEX]+[(acg,k) for k in ACG]))
    for k,n,s in r: print(k,round(n/1e6,1),s)
    print('files ok',sum(s=='ok' for *_,s in r),'of',len(r),'MB',round(sum(n for _,n,_ in r)/1e6,1))
