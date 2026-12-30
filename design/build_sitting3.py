"""Adds sitting 3 to the top of design/board/index.html. Order: make_maps, make_text, build_board, build_sitting2, build_sitting3."""
import json,os,shutil,html,re,glob
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));O=R+"/design/board"
load=lambda p:json.load(open(R+"/"+p,encoding="utf-8"));e=lambda s:html.escape(str(s),quote=True)
def rows(p):
    d=load(p);return d if isinstance(d,list) else next(v for v in d.values() if isinstance(v,list))
T=load("design/sitting3-text.json");boats=rows("design/boats/boats.json");land=rows("design/land/land.json");mats=rows("design/materials/materials.json")
refs=rows("research/refs-d.json");facts=rows("research/facts-assets.json");P=open(O+"/index.html",encoding="utf-8").read()
def put(src):
    dst="s3/"+src.replace("/","-");os.makedirs(O+"/s3",exist_ok=True);shutil.copy(f"{R}/design/{src}",f"{O}/{dst}");return dst
def pic(src,alt,grp,cls=""):
    return f'<button class="pic {cls}" type="button" data-grp="{e(grp)}" data-cap="{e(alt)}" aria-label="Enlarge: {e(alt)}"><img src="{put(src)}" alt="{e(alt)}" loading="lazy" decoding="async"></button>'
has=lambda p:os.path.exists(f"{R}/design/{p}")
def pick(n,x,label):
    done=T.get("decided",{}).get(n)
    if done: return f'<h4 class="pick"><span><b>{x["letter"]}. {e(label)}</b>{"<i>Your choice</i>" if x["letter"]==done else ""}</span></h4>'
    rec=x.get("recommended");return f'<label class="pick"><input type="radio" id="{n}-{x["letter"]}" name="{n}" value="{x["letter"]}" {"checked" if rec else ""}><span><b>{x["letter"]}. {e(label)}</b>{"<i>Recommended</i>" if rec else ""}</span></label>'
gb=lambda x,ks:"<dl>"+"".join(f"<dt>{a}</dt><dd>{e(x[b])}</dd>" for a,b in ks if x.get(b))+"</dl>"
byfile={r["file"][len("research/photos/"):-4]:r for r in refs}
def lic(r): return f'<a href="{e(r["licence_url"])}">{e(r["licence"])}</a>' if r.get("licence_url") else e(r["licence"])
def photo(k,grp,small=False):
    r=byfile[k];dst="s3/p-"+k.replace("/","-")+".jpg";os.makedirs(O+"/s3",exist_ok=True);shutil.copy(R+"/"+r["file"],O+"/"+dst)
    return f'<figure class="ref"><button class="pic" type="button" data-grp="{e(grp)}" data-cap="Real photo: {e(r["title"])}" aria-label="Enlarge real photo"><img src="{dst}" alt="{e(r["title"])}" loading="lazy" decoding="async"></button><figcaption>{"<b>Real photo.</b>" if small else f"<b>Copy the {e(", ".join(r["copy"]))}.</b>"} {e(r["note"])}<small><a href="{e(r["source_url"])}">{e(r["title"])}</a>, {e(r["author"])}, {lic(r)}</small></figcaption></figure>'
real=lambda k,grp:'<div class="refs real">'+"".join(photo(p,grp,True) for p in T[k]["photos"])+"</div>" if T[k]["photos"] else ""
def scores(items,keys):
    h="".join(f"<th>{e(v)}</th>" for v in keys.values());b="".join(f'<tr{" class=rec" if x.get("recommended") else ""}><td>{x["letter"]}. {e(x["name"])}</td>'+"".join(f'<td>{x["scores"].get(k,"")}</td>' for k in keys)+f'<td><b>{sum(x["scores"].get(k,0) for k in keys)}</b></td></tr>' for x in items if x.get("scores"))
    return f'<div class="scroll"><table class="score"><thead><tr><th>Scores out of 5</th>{h}<th>Total</th></tr></thead><tbody>{b}</tbody></table></div>' if b else ""
def src(x):
    s=e(x.get("source",""));s=f'<a href="{e(x["source_url"])}">{s}</a>' if str(x.get("source_url","")).startswith("http") else s
    return f'<p class="cap">{s}{", by "+e(x["author"]) if x.get("author") and "ject" not in x["author"] else ""}. Licence: {e(x["licence"])}. '
# trawlers
bc=""
dec=T.get("decided",{}).get("boat")
for x in sorted(boats,key=lambda x:x["letter"]!=dec):
    L=x["letter"];n=x["name"];t=sorted(glob.glob(f"{R}/design/boats/{L}-turn-*.jpg")) if dec in(None,L) else []
    for f in t: put("boats/"+os.path.basename(f))
    more="".join(pic(f"boats/{L}-{v}.jpg",f"{L}. {n}, {w}","boat-"+v) for v,w in(("night","at night"),("deck","deck close up"),("under","from below"),("inside","inside the wheelhouse")) if has(f"boats/{L}-{v}.jpg"))
    turn=f'<label class="turn">Turn the boat<input type="range" min="0" max="{len(t)-1}" value="0" step="1" data-turn="s3/boats-{L}-turn-"></label>' if t else ''
    bc+=f'''<div class="card">{pic(f"boats/{L}-side.jpg",f"{L}. {n}","boat-side","stand")}{turn}<div class="thumbs">{more}</div>{pick("boat",x,n)}<p>{e(x["seen"])}</p>{gb(x,(("Good","good"),("Bad","bad"),("Still to do","workLeft"),("Below water","hullBelowWater"),("Inside","wheelhouseInside")))}{src(x)}{x["triangles"]:,} triangles, about {x["textureMB"]:.0f} MB of pictures.</p></div>'''
BK={"shape":"Shape","closeup":"Close up","textures":"Textures","parts":"Separate parts","hull":"Hull below water","inside":"Inside","licence":"Licence","work":"Little work left"}
h=f'<section class="band q" id="boat" data-q="Trawler" data-n="boat"><h2>{e(T["boat"]["h"])}</h2><p>{e(T["boat"]["p"])}</p><div class="cards">{bc}</div>{real("boat","rb")}{scores(boats,BK)}</section>'
# land
LK={"shape":"Shape","closeup":"Close up","textures":"Textures","parts":"Separate parts","licence":"Licence","work":"Little work left"};lh=""
for g in("cliff","lighthouse","lens","rocks"):
    it=[x for x in land if x["group"]==g];c="";choose=len(it)>1 and g in("cliff","lighthouse")
    for x in it:
        L=x["letter"];pre=next(p for p in(f"{g}-{L}",) if has(f"land/{p}.jpg"));m="".join(pic(f"land/{pre}-{v}.jpg",f'{L}. {x["name"]}, {w}',f"{g}-{v}") for v,w in(("night","at night"),("close","close up"),("lit","lit, inside the lantern")) if has(f"land/{pre}-{v}.jpg"))
        head=pick(g,x,x["name"]) if choose else f'<h4 class="pick"><b>{e(x["name"])}</b></h4>'
        c+=f'<div class="card">{pic(f"land/{pre}.jpg",f"{L}. "+x["name"],g+"-side","stand" if g=="lighthouse" else "")}<div class="thumbs">{m}</div>{head}<p>{e(x["seen"])}</p>{gb(x,(("Good","good"),("Bad","bad"),("Cost","cost"),("Still to do","workLeft")))}{src(x)}{x["triangles"]:,} triangles, about {x["textureMB"]:.0f} MB of pictures.</p></div>'
    q=f' q" data-q="{e(T[g]["h"][4:].capitalize())}" data-n="{g}' if choose else ""
    lh+=f'<section class="sub{q}" id="{g}"><h3>{e(T[g]["h"])}</h3><p class="lead">{e(T[g].get("p",""))}</p><div class="cards">{c}</div>{real(g,"r"+g)}{scores(it,LK) if choose else ""}</section>'
h+=f'<section class="band rock" id="land"><h2>Cliff and lighthouse</h2>{lh}</section>'
# deck gear
if has("gear/gear.json"):
    gh=""
    for g,n in T["gear"].items():
        it=[x for x in rows("design/gear/gear.json") if x["group"]==g];c=""
        for x in it:
            L=x["letter"];head=pick("g-"+g,x,x["name"]) if len(it)>1 else f'<h4 class="pick"><b>{e(x["name"])}</b></h4>'
            c+=f'<div class="card">{pic(f"gear/{g}-{L}.jpg",x["name"],"g-"+g,"stand")}<div class="thumbs">{pic(f"gear/{g}-{L}-night.jpg",x["name"]+", wet, at night","gn-"+g)}</div>{head}<p>{e(x["seen"])}</p>{gb(x,(("Good","good"),("Bad","bad"),("Still to do","workLeft")))}{src(x)}{x["triangles"]:,} triangles.</p></div>'
        gh+=f'<section class="sub{" q" if len(it)>1 else ""}" data-q="{e(n)}" data-n="g-{g}"><h3>{e(n)}</h3><div class="cards">{c}</div></section>'
    h+=f'<section class="band" id="gear"><h2>Deck gear</h2>{gh}</section>'
# surfaces
def surf(s):
    it=[x for x in mats if x["surface"]==s];c="";wide=s in("water","foam","spray")
    for x in it:
        f=x.get("picture") or f'{s}-{x["letter"]}.jpg';cl=x.get("closePicture") or f[:-4]+"-close.jpg"
        m=f'<div class="thumbs">{pic("materials/"+cl,x["name"]+", close up","m-"+s+"-c")}</div>' if has("materials/"+cl) else ""
        maps="" if wide else f'<details><summary>Maps, size and memory</summary><p class="cap">Maps: {e(", ".join(x.get("maps") or ["none, made by us"]))}. Missing: {e(", ".join(x.get("missing") or ["nothing"]))}. '+(f'Real size {x["realSizeM"]} m{" (a guess)" if x.get("realSizeIsGuess") else ""}, {x.get("pixelsPerMetre")} pixels per metre. ' if x.get("realSizeM") else "")+f'File {x.get("fileMB") or 0} MB, about {x.get("gpuMB") or 0} MB on the graphics card. {src(x)[15:-1]}</p></details>'
        head=pick("m-"+s,x,x["name"]) if len(it)>1 else f'<h4 class="pick"><b>{e(x["name"])}</b></h4>'
        c+=f'<div class="card">{pic("materials/"+f,x["name"],"m-"+s,"" if wide else "panel")}{m}{head}<p>{e(x["seen"])}</p>{gb(x,(("Good","good"),("Bad","bad")))}{maps}</div>'
    return it,c
one="";many="";sea=""
for s in dict.fromkeys(x["surface"] for x in mats):
    it,c=surf(s);n=e(T["names"][s]);b=f'<section class="sub q" id="m-{s}" data-q="{n}" data-n="m-{s}"><h3>{n}</h3><div class="cards n3">{c}</div></section>'
    if s in("water","foam","spray"): sea+=b
    elif len(it)>1: many+=b
    else: one+=c
h+=f'<section class="band" id="surfaces"><h2>{e(T["surfaces"]["h"])}</h2><p>{e(T["surfaces"]["p"])}</p>{many}<section class="sub"><h3>One option each, nothing to choose</h3><div class="cards n3">{one}</div></section></section>'
h+=f'<section class="band sea" id="sea3"><h2>{e(T["sea"]["h"])}</h2><p>{e(T["sea"]["p"])}</p>{sea}</section>'
# detail levels
lv=""
for lab,d,k in(("Trawler","boats","lod-boat"),("Cliff section","land","lod-cliff"),("Lighthouse","land","lod-tower"),("Sea rock","land","lod-rock")):
    fs=sorted(os.path.basename(f) for f in glob.glob(f"{R}/design/{d}/{k}-*.jpg"));pair=sorted((f for f in fs if "pair" in f),key=lambda f:int(re.findall(r"\d+",f)[-1]));full=[f for f in fs if "pair" not in f]
    cell=lambda f:f'<figure>{pic(f"{d}/{f}",f"{lab}: {f[len(k)+1:-4]}",k)}<figcaption>{e(cap(f,k))}</figcaption></figure>'
    def cap(f,k):
        s=f[len(k)+1:-4];lvl=["Closest version","Middle version","Far version"][int(s[0])] if s[0] in"012" else "";m=re.search(r"(\d+)\s*m?$",s)
        away={"lod-cliff-pair1":250,"lod-cliff-pair2":600,"lod-tower-pair1":130,"lod-tower-pair2":420,"lod-rock-pair1":70}.get(f[:-4]) or (int(m[1]) if m and int(m[1])>9 else 0)
        return "Before and after the change"+(f", {away} m away" if away else "") if "pair" in s else lvl+(", wireframe" if "wire" in s else ", at the distance where it is used")
    if fs: lv+=f'<section class="sub"><h3>{lab}</h3><div class="lods">{"".join(map(cell,pair))}</div><div class="lods three">{"".join(map(cell,full))}</div></section>'
if has("boats/hull-physics.jpg"): lv+=f'<section class="sub"><h3>Hidden hull for the physics</h3><div class="lods">{"<figure>"+pic("boats/hull-physics.jpg","Simple closed hull","")+"<figcaption>You never see this. The waves push on this simple closed shape, and the boat follows it.</figcaption></figure>"}</div></section>'
h+=f'<section class="band rock" id="levels"><h2>{e(T["levels"]["h"])}</h2><p>{e(T["levels"]["p"])}</p>{lv}</section>'
h+='<section class="band sea" id="choices3"><h2>Your choices for sitting 3</h2><p>Copy them and paste them in our chat, or just tell me what you want to change.</p><button class="act" id="copy2" type="button">Copy my choices</button><textarea id="out2" readonly aria-label="Your choices as text"></textarea></section>'
ph="".join(f'<section class="sub"><h3>{e(n)}</h3><div class="refs">{"".join(photo(k,"p-"+s) for k in byfile if k.startswith(s+"/"))}</div></section>' for s,n in T["photoNames"].items())
ft="".join(f'<tr><td>{e(f["question"])}</td><td>{e(f["answer"])}</td><td>'+(f'<a href="{e(f["source_url"])}">{e(f["source_title"])}</a> ' if str(f.get("source_url","")).startswith("http") else e(f.get("source_title",""))+" ")+f'<small>{e(f["confidence"])}</small></td></tr>' for f in facts)
h+=f'<details class="old" id="photos3"><summary>Show the {len(refs)} real photos and {len(facts)} real sizes I copied from</summary><section class="band"><h2>Real things to copy</h2><p>All are free to use, with the author and licence under each one.</p>{ph}</section><section class="band rock"><h2>Real sizes and facts</h2><table class="stack"><thead><tr><th>What</th><th>Answer</th><th>Source</th></tr></thead><tbody>{ft}</tbody></table></section></details>'
# close sitting 2: look A is chosen
a=P.index('<section class="band q" id="looks"');b=P.index('<section class="band sea" id="choices2">');c=P.index('<section class="band" id="sitting2">')
look=P[a:b].replace('class="band q"','class="band"').replace("<h2>Three complete looks</h2>","<h2>Complete look, already decided</h2>")
look=re.sub(r'<label class="pick"><input [^>]*value="(\w)"[^>]*>(.*?)</label>',lambda m:f'<h4 class="pick">{re.sub("<i>.*?</i>","",m[2]).replace("</span>","<i>Your choice</i></span>" if m[1]=="A" else "</span>")}</h4>',look,flags=re.S)
P=P[:a]+h+P[c:].replace('<ul class="plain">','<ul class="plain"><li><b>Complete look:</b> Amber deck</li>',1).replace('<details class="old" id="old2">','<details class="old"><summary>Show the three complete looks</summary>'+look+'</details><details class="old" id="old2">',1).replace('<section class="band" id="sitting2">','<section class="band" id="earlier">',1)
P=re.sub(r"<header>.*?</header>",lambda m:f'<header><img src="{put(T["hero"])}" alt="{e(T["heroAlt"])}"><div class="band"><h1>Storm ocean design board</h1><p class="lead">{e(T["intro"])}</p></div></header>',P,flags=re.S)
P=re.sub(r'<nav aria-label="Sections">.*?</nav>',lambda m:'<nav aria-label="Sections">'+"".join(f'<a href="#{i}">{e(n)}</a>' for i,n in T["nav"])+"</nav>",P,flags=re.S)
P=re.sub(r'(<meta name="claude:search" content=")[^"]*',lambda m:m[1]+T["meta"],P)
for x,y in(("'storm-board-s2-final'","'storm-board-s3'"),("My last choice for sitting 2:","My choices for sitting 3:"),("'Copy my choice'","'Copy my choices'")):
    assert P.count(x)==1,x;P=P.replace(x,y)
P=P.replace("</style>",""".pic.stand img{aspect-ratio:4/3}.pic.panel img{aspect-ratio:3/2}.thumbs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}.thumbs .pic img{aspect-ratio:3/2}.turn{display:flex;align-items:center;gap:14px;min-height:44px;font-weight:600}.turn input{flex:1;accent-color:var(--red);min-height:44px;min-width:0}.cards.n3 .thumbs{grid-template-columns:repeat(2,minmax(0,1fr))}
.real{margin:34px 0 26px}.score th,.score td{padding-right:18px}.score .rec td{color:var(--red)}.scroll{overflow-x:auto}.lods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:16px 0}.lods.three{grid-template-columns:repeat(3,minmax(0,1fr))}.lods .pic img{aspect-ratio:auto}#out2{height:420px}@media(max-width:640px){.lods,.lods.three{grid-template-columns:minmax(0,1fr)}.score{min-width:760px}}
</style>""",1)
P=P.replace("</body>","""<script>for(const r of document.querySelectorAll('[data-turn]')){const img=r.closest('.card').querySelector('.pic img'),u=n=>r.dataset.turn+String(n).padStart(2,'0')+'.jpg';let ready;const get=()=>{if(!ready){ready=[];for(let n=0;n<=r.max;n++){const i=new Image;i.src=u(n);ready.push(i)}}};r.addEventListener('pointerenter',get);r.addEventListener('focus',get);r.addEventListener('input',()=>{get();img.src=u(r.value)})}</script></body>""",1)
D=T.get('decided',{});lines=[]
for k in D:
    n=P.index(f'data-n="{k}"');i=P.rindex("<section",0,n);t=P.index(">",n)+1;tag=P[i:t];assert re.search(r'[ "]q"',tag),tag
    q=re.search(r'data-q="([^"]+)"',tag)[1];m=re.search(r'<b>([^<]+)</b><i>Your choice</i>',P[t:]);assert m[1].startswith(D[k]+"."),(k,m[1]);lines.append(html.unescape(q+": "+m[1]))
    P=P[:i]+tag.replace(' q"','"',1)+P[t:]
if len(D)>1:
    i=P.rindex("const show=()=>");j=P.index("\n",i);P=P[:i]+"const show=()=>$('#out2').value="+json.dumps('My choices for sitting 3:\n'+'\n'.join(lines),ensure_ascii=False)+";"+P[j:]
    a='Copy them and paste them in our chat, or just tell me what you want to change.';assert a in P;P=P.replace(a,'All chosen. If you want to change one, tell me in our chat.')
open(O+"/index.html","w",encoding="utf-8").write(P)
print("choices",h.count('data-n="'),"files",sum(len(f) for _,_,f in os.walk(O)),"s3 files",len(os.listdir(O+"/s3")),"MB s3",round(sum(os.path.getsize(f) for f in glob.glob(O+"/s3/*"))/1e6,1))
