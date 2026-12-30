"""Unpacks the approved Sketchfab zips (part 2 of download-list.md) from a folder into design/assets/models/<id>.
Usage: python -I design/unpack_part2.py C:/Users/<you>/Downloads   Only picture, .bin, .gltf and licence files come out."""
import sys,os,json,zipfile,struct
SRC=sys.argv[1];O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'assets','models')
WANT={'smal_fishing_trawler_ii':11.1,'smal_fishing_trawler':10.0,'malpas_trawler':60.1,'agios_spyridon_trawler':121.7,'portuguese_fishing_trawler':85.9,
'sea_cliff_rock_face':79.5,'beach_cliff_rock_face':80.6,'cliffs_of_moher':216.5,'old_lighthouse':11.0,'lighthouse':54.5,'reykjanes_lighthouse':19.1,'ship_windlass_winch':42.6}
OK=('.gltf','.bin','.png','.jpg','.jpeg','.txt');bad=0
for k,mb in WANT.items():
    p=os.path.join(SRC,k+'.zip');d=os.path.join(O,k)
    if not os.path.exists(p): print(k,'NOT THERE YET');bad+=1;continue
    got=os.path.getsize(p)/1e6;z=zipfile.ZipFile(p);t=z.testzip();n=0
    if t or abs(got-mb)>mb*.05+.5: print(k,'WRONG',t,round(got,1),'expected',mb);bad+=1;continue
    for i in z.infolist():
        if i.is_dir(): continue
        q=os.path.abspath(os.path.join(d,i.filename));assert q.startswith(os.path.abspath(d)+os.sep),i.filename
        if not i.filename.lower().endswith(OK): print('  left out',i.filename);continue
        os.makedirs(os.path.dirname(q),exist_ok=True);n+=1
        if not(os.path.exists(q) and os.path.getsize(q)==i.file_size): open(q,'wb').write(z.read(i))
    g=json.load(open(os.path.join(d,'scene.gltf'),encoding='utf-8'));A=g['accessors']
    tri=sum((A[r['indices']]['count'] if 'indices' in r else A[r['attributes']['POSITION']]['count'])//3 for m in g['meshes'] for r in m['primitives'] if r.get('mode',4)==4)
    x=g['asset'].get('extras',{})
    print(k,round(got,1),'MB',n,'files',tri,'triangles',len(g['meshes']),'meshes',len(g.get('materials',[])),'materials',len(g.get('images',[])),'pictures |',x.get('license','NO LICENCE LINE'),'|',x.get('author'))
print('problems:',bad)
