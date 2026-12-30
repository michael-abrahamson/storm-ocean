"""Adds sitting 2 to the top of design/board/index.html. Run after build_board.py."""
import json,os,shutil,html,re
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));O=R+"/design/board"
load=lambda p:json.load(open(R+"/"+p,encoding="utf-8"));rd=lambda p:open(R+"/"+p,encoding="utf-8").read();e=lambda s:html.escape(str(s),quote=True)
T=load("design/sitting2-text.json");looks={x["id"]:x for x in load("design/looks/looks.json")};clouds=load("design/tests/clouds/clouds.json");loading=load("design/loading/loading.json")
P=rd("design/board/index.html")
for d in("s2","loading"):os.makedirs(f"{O}/{d}",exist_ok=True)
def pic(src,dst,alt,grp):
    shutil.copy(f"{R}/{src}",f"{O}/{dst}");return f'<button class="pic" type="button" data-grp="{grp}" data-cap="{e(alt)}" aria-label="Enlarge: {e(alt)}"><img src="{dst}" alt="{e(alt)}" loading="lazy" decoding="async"></button>'
def opt(g,L,name,seen,good,bad,cost,media):
    dec=T.get("sitting2",{}).get(g["id"]);rec=L==g["rec"];gb="".join(f"<dt>{a}</dt><dd>{e(b)}</dd>" for a,b in(("Good",good),("Bad",bad),("Cost",cost)) if b)
    if dec: return f'<div class="card{" chosen" if L==dec else ""}">{media}<h4 class="pick"><span><b>{L}. {e(name)}</b>{"<i>Your choice</i>" if L==dec else ""}</span></h4><p>{e(seen)}</p><dl>{gb}</dl></div>'
    return f'<div class="card">{media}<label class="pick"><input type="radio" form="f2" id="{g["id"]}-{L}" name="{g["id"]}" value="{L}" {"checked" if rec else ""}><span><b>{L}. {e(name)}</b>{"<i>Recommended</i>" if rec else ""}</span></label><p>{e(seen)}</p><dl>{gb}</dl></div>'
def group(g):
    cards=""
    if g["kind"]=="look":
        for L,i in zip("ABCD",g["ids"],strict=False):
            x={**looks[i],**g.get("over",{}).get(i,{})};n=x["name"];cards+=opt(g,L,n,x["seen"],x.get("good",""),x.get("bad",""),x.get("cost",""),pic(f"design/looks/{i}.jpg",f"s2/{i}.jpg",f"{L}. {n}",g["id"]))
    elif g["kind"]=="cloud":
        for c in clouds["clouds"]:
            l=c["letter"].lower();shutil.copy(f"{R}/design/tests/clouds/cloud-{l}.mp4",f"{O}/s2/cloud-{l}.mp4")
            film=f'<video controls muted playsinline preload="none" poster="s2/cloud-{l}.jpg" src="s2/cloud-{l}.mp4" aria-label="Six second film of {e(c["name"])}"></video><p class="cap">Six second film</p>'
            cards+=opt(g,c["letter"],c["name"],c["how"]+" "+c["seen"],c["good"],c["bad"],f'{c["ms"]["1920x1080"]:.2f} ms measured at 1920 x 1080, {c["ms"]["3440x1440"]:.2f} ms at 3440 x 1440.',pic(f"design/tests/clouds/cloud-{l}.jpg",f"s2/cloud-{l}.jpg",f'{c["letter"]}. {c["name"]}',g["id"])+film)
    elif g["kind"]=="load":
        for c in loading["designs"] if isinstance(loading,dict) else [c for c in loading if "letter" in c]:
            l=c["letter"].lower();cards+=opt(g,c["letter"],c["name"],c["seen"],c["good"],c["bad"],c["cost"],pic(f"design/loading/{l}.jpg",f"s2/load-{l}.jpg",f'{c["letter"]}. {c["name"]}',g["id"])+f'<button class="act play" type="button" data-src="loading/{l}.html" data-name="{e(c["name"])}">Play it</button>')
    if g["id"]=="clouds": g=dict(g,after=g["after"]);halo=f'<div class="card wide">{pic("design/looks/halo.jpg","s2/halo.jpg","Moon in cloud","")}<p><b>Looking up.</b> {e(looks["halo"]["seen"])} We get this with any moving cloud choice.</p></div>'
    else: halo=""
    ex=halo+"".join(f"<p>{e(x)}</p>" for x in g.get("after",[]))
    storm='<div class="storms">'+"".join(f'<div><h4>{k}. {n}</h4><div class="storm" data-k="{k}"></div></div>' for k,n in zip("ABC",g["storms"]))+"</div>" if g.get("storms") else ""
    return f'<section class="sub{"" if T.get("sitting2") else " q"}" id="q-{g["id"]}" data-q="{e(g["short"])}" data-n="{g["id"]}"><h3>{e(g["q"])}</h3><p class="lead">{e(g["why"])}</p><div class="cards n{len(g.get("ids","ABCD" if g["kind"]=="cloud" else "ABC"))}">{cards}</div>{ex}{storm}</section>'
secs="".join(f'<section class="band {s.get("c","")}" id="{s["id"]}"><h2>{e(s["h"])}</h2><p>{e(s["p"])}</p>{"".join(map(group,s["groups"]))}{s.get("html","")}</section>' for s in T["sections"])
# loading demo files
# one self-contained file each, so they also run inside a sandboxed frame
import base64
img=base64.b64encode(open(R+"/design/loading/img/first-frame.jpg","rb").read()).decode();css0=rd("design/loading/shared.css");js0=rd("design/loading/shared.js")
for l in "abc":
    h=rd(f"design/loading/{l}.html").replace('<link rel="stylesheet" href="shared.css">',"<style>"+css0+"</style>").replace('src="img/first-frame.jpg"',"data-first")
    h=h.replace('<script src="shared.js"></script>',f"<script>{{const s='data:image/jpeg;base64,{img}';for(const i of document.querySelectorAll('[data-first]'))i.src=s}}</script><script>{js0}</script>")
    assert "shared." not in h.replace(js0,"").replace(css0,"") and "img/first" not in h
    open(f"{O}/loading/{l}.html","w",encoding="utf-8").write(h)
# weather photos
refs=load("research/refs-c.json");h=""
for s in T["subjects"]:
    c=""
    for i,r in enumerate([r for r in refs if r["subject"]==s["id"]]):
        lic=f'<a href="{e(r["licence_url"])}">{e(r["licence"])}</a>' if r.get("licence_url") else e(r["licence"]);dst=f's2/{s["id"]}-{i+1}.jpg'
        c+=f'<figure class="ref">{pic(r["file"],dst,r["title"],"r-"+s["id"])}<figcaption><b>Copy the {e(", ".join(r["copy"]))}.</b> {e(r["note"])}<small><a href="{e(r["source_url"])}">{e(r["title"])}</a>, {e(r["author"])}, {lic}</small></figcaption></figure>'
    h+=f'<section class="sub" id="ref-{s["id"]}"><h3>{e(s["name"])}</h3><p class="lead">{e(s["lead"])}</p><div class="refs">{c}</div></section>'
facts="".join(f'<tr><td>{e(f["question"])}</td><td>{e(f["value"])}</td><td>{e(f["answer"])}</td><td>'+(f'<a href="{e(f["source_url"])}">{e(f["source_title"])}</a> ' if str(f.get("source_url","")).startswith("http") else "")+f'<small>{e(f["confidence"])}</small></td></tr>' for f in load("research/facts-light.json"))
F=load("design/looks/final/final.json");looksec=""
for n,k in enumerate(F["looks"],1):
    L="ABC"[n-1];rec=k["id"]==T["final"]["pick"];fr="".join(f'<figure>{pic(f"design/looks/final/{x["id"]}.jpg",f"s2/{x["id"]}.jpg",f"Look {L}, {e(k["name"])}: {x["moment"]}","look"+x["id"][-1])}<figcaption><b>{e(x["moment"])}.</b> {e(x["seen"])}</figcaption></figure>' for x in k["frames"])
    sw="".join(f'<li style="background:{e(c)}"><span>{e(c)}</span></li>' for c in k["colours"])
    gb="".join(f"<dt>{a}</dt><dd>{e(k[b])}</dd>" for a,b in(("Good","good"),("Bad","bad"),("Cost","cost")))
    looksec+=f'<div class="look"><label class="pick"><input type="radio" id="final-{L}" name="final" value="{L}" {"checked" if rec else ""}><span><b>{L}. {e(k["name"])}</b>{"<i>Recommended</i>" if rec else ""}</span></label><p class="lead">{e(k["feeling"])} {e(k["seen"])}</p><ul class="sw" aria-label="Colours of this look">{sw}</ul><div class="script">{fr}</div><dl>{gb}</dl></div>'
heads="".join(f'<li><h3>{e(a)}</h3><p>{e(b)}</p></li>' for a,b in T["findings"])
top=f'''<section class="band q" id="looks" data-q="Complete look" data-n="final"><h2>{e(T["final"]["h"])}</h2><p>{e(T["final"]["p"])}</p>{looksec}</section>
<section class="band sea" id="choices2"><h2>Your last choice for sitting 2</h2><p>Copy it and paste it in our chat, or just tell me the letter.</p><button class="act" id="copy2" type="button">Copy my choice</button><textarea id="out2" readonly aria-label="Your choice as text"></textarea></section>'''
dec2="".join(f'<li><b>{e(g["short"])}:</b> {e(T["sitting2names"][g["id"]])}</li>' for s in T["sections"] for g in s["groups"])
top+=f'''<section class="band" id="sitting2"><h2>Sitting 2, already decided</h2><ul class="plain">{dec2}</ul></section><details class="old" id="old2"><summary>Show all the sitting 2 options, weather photos and numbers</summary><section class="band"><h2>What I found in sitting 2</h2><ul class="find">{heads}</ul></section>{secs}
<section class="band" id="photos2"><h2>Real weather to copy from</h2><p>All are free to use, with the author and licence under each one.</p>{h}</section>
<section class="band rock" id="numbers"><h2>Real light and weather numbers</h2><p>These keep the scene honest. We will use them as starting values, and you can change them all in the tuning panel.</p><details><summary>Show all the numbers</summary><table class="stack"><thead><tr><th>What</th><th>Value</th><th>Meaning</th><th>Source</th></tr></thead><tbody>{facts}</tbody></table></details></section></details>'''
s1=load("design/board-text.json");dec=T["sitting1"]
decided="".join(f"<li><b>{e(q['short'])}:</b> {e(next(o[1] for o in q['options'] if o[0]==dec[q['id']]))}</li>" for q in s1["choices"])
a=P.index('<section class="band sea" id="choices">');b=P.index('<section class="band" id="findings">')
P=P[:a]+top+f'<section class="band sea" id="sitting1"><h2>Sitting 1, already decided</h2><ul class="plain">{decided}</ul><p>The maps, storyboards, photos, gap report and technique list from sitting 1 are here if you want them.</p></section><details class="old" id="old"><summary>Show everything from sitting 1</summary>'+P[b:].replace('</main>','</details></main>',1)
P=re.sub(r'<header>.*?</header>',lambda m:f'<header><img src="s2/{T["hero"]}.jpg" alt="The trawler at night in the storm, with its lamps lit"><div class="band"><h1>Storm ocean design board</h1><p class="lead">{e(T["intro"])}</p></div></header>',P,flags=re.S)
P=re.sub(r'<nav aria-label="Sections">.*?</nav>',lambda m:'<nav aria-label="Sections">'+"".join(f'<a href="#{i}">{e(n)}</a>' for i,n in T["nav"])+"</nav>",P,flags=re.S)
P=P.replace("What I found that changes the design","Sitting 1: what I found that changes the design")
P=re.sub(r'(<meta name="claude:search" content=")[^"]*',lambda m:m[1]+T["meta"],P)
css=rd("design/storm/storm.css")+'''
.cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:34px 26px;margin:18px 0}.cards.n3{grid-template-columns:repeat(3,minmax(0,1fr))}.card:has(input:checked) .pic,.card.chosen .pic{outline:4px solid var(--red)}
.pick{display:flex;gap:12px;padding:12px 0 6px;cursor:pointer;min-height:44px}.pick input{accent-color:var(--red);width:22px;height:22px;margin:2px 0 0;flex:none}.pick b{font-size:19px}.pick i{font-style:normal;color:var(--red);font-weight:600;font-size:14.5px;margin-left:10px}.card p{margin-bottom:8px}
.look{margin:46px 0 0;padding-top:26px;border-top:1px solid #34484b}.look .pick b{font-size:26px}.sw{display:flex;list-style:none;padding:0;margin:14px 0;max-width:640px}.sw li{flex:1;height:58px;display:flex;align-items:flex-end}.sw span{font-size:13px;background:#0c1213;padding:1px 5px}.script{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 18px;margin:18px 0}.script figure{margin:0}.script figcaption{padding-top:7px}h4.pick{margin:0;cursor:default}.card.wide{max-width:860px;margin:10px 0 24px}.storms{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:34px;margin-top:28px}.card .play{margin-top:10px}.card video{width:100%;display:block;margin-top:8px}
#out2{display:block;width:min(100%,640px);height:110px;margin-top:18px;background:var(--bg);color:inherit;border:1px solid #4a5c5e;padding:14px;font:16px/1.5 Barlow,Arial,sans-serif;resize:vertical}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:600}.old>summary{font-size:20px;padding:22px max(20px,calc(50vw - 600px))}.stack small{font-size:14px}nav{scrollbar-width:none}html:has(dialog[open]){overflow:hidden}#demo iframe{width:100vw;height:100dvh;border:0}#demo img{display:none}#demo button{top:12px;bottom:auto}#big p{position:absolute;left:16px;bottom:8px;margin:0;font-weight:600;max-width:60vw}
@media(max-width:1000px){.cards.n3{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.script,.cards,.cards.n3{grid-template-columns:minmax(0,1fr)}}
</style>'''
P=P.replace("</style>",css,1)
js=f'''<dialog id="demo" aria-label="Loading screen example"><iframe sandbox="allow-scripts" title="Loading screen example"></iframe><button class="act" type="button">Close</button></dialog>
<script>const STORM={rd("design/storm/storm.json")};</script><script>{rd("design/storm/storm.js")}</script><script>{{'''+'''
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],K='storm-board-s2-final',sec=$$('.q');
const val=s=>s.querySelector('input:checked');
const show=()=>$('#out2').value='My last choice for sitting 2:\\n'+sec.map(s=>s.dataset.q+': '+val(s).parentNode.querySelector('b').textContent).join('\\n');
try{for(const [n,v] of Object.entries(JSON.parse(localStorage.getItem(K)||'{}'))){const i=document.getElementById(n+'-'+v);if(i)i.checked=true}}catch{}
show();for(const i of $$('.q input'))i.addEventListener('change',()=>{show();try{localStorage.setItem(K,JSON.stringify(Object.fromEntries(sec.map(s=>[s.dataset.n,val(s).value]))))}catch{}});
$('#copy2').addEventListener('click',async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText($('#out2').value);b.textContent='Copied'}catch{$('#out2').select();b.textContent='Press Ctrl+C to copy'}setTimeout(()=>b.textContent='Copy my choice',2500)});
const d=$('#big'),cap=document.createElement('p');d.append(cap);let cur;const put=b=>{cur=b;const i=b.firstElementChild;d.firstElementChild.src=i.src;d.firstElementChild.alt=i.alt;cap.textContent=b.dataset.cap?b.dataset.cap+(b.dataset.grp?'. Use the left and right arrow keys to compare.':''):''};
for(const b of $$('.pic'))b.addEventListener('click',()=>put(b));
d.addEventListener('keydown',e=>{const s={ArrowLeft:-1,ArrowRight:1}[e.key];if(!s||!cur?.dataset.grp)return;const a=$$(`.pic[data-grp="${cur.dataset.grp}"]`);e.preventDefault();put(a[(a.indexOf(cur)+s+a.length)%a.length])});
$('#old').addEventListener('toggle',()=>{for(const m of $$('.map'))m.parentNode.scrollLeft=m.offsetWidth*.42-m.parentNode.clientWidth/2});
const m=$('#demo'),f=m.querySelector('iframe');for(const b of $$('.play'))b.addEventListener('click',()=>{f.src=b.dataset.src;f.title=b.dataset.name;m.showModal();f.focus()});m.querySelector('button').addEventListener('click',()=>m.close());m.addEventListener('close',()=>f.src='about:blank');
}</script></body>'''
P=P.replace("</body>",js,1)
open(O+"/index.html","w",encoding="utf-8").write(P)
print("groups",sum(len(s["groups"]) for s in T["sections"]),"files",sum(len(f) for _,_,f in os.walk(O)),"MB",round(sum(os.path.getsize(os.path.join(d,f)) for d,_,fs in os.walk(O) for f in fs)/1e6,1))
