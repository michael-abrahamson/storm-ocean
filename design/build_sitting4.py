"""Adds sittings 4 and 5 to the top of design/board/index.html and folds sitting 3 away. Run after build_sitting3."""
import json,os,shutil,html,re
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));O=R+"/design/board"
has=lambda p:os.path.exists(f"{R}/design/{p}")
load=lambda p:json.load(open(f"{R}/design/{p}",encoding="utf-8"));e=lambda s:html.escape(str(s),quote=True)
T=load("sitting4-text.json");S=load("sound/sound.json");P=open(O+"/index.html",encoding="utf-8").read()
def put(src):
    dst="s4/"+src.replace("/","-");os.makedirs(O+"/s4",exist_ok=True);shutil.copy(f"{R}/design/{src}",f"{O}/{dst}");return dst
def pic(src,alt,grp,cls=""):
    return f'<button class="pic {cls}" type="button" data-grp="{e(grp)}" data-cap="{e(alt)}" aria-label="Enlarge: {e(alt)}"><img src="{put(src)}" alt="{e(alt)}" loading="lazy" decoding="async"></button>'
def pick(n,L,label,rec):
    return f'<label class="pick"><input type="radio" id="{n}-{L}" name="{n}" value="{L}" {"checked" if rec else ""}><span><b>{L}. {e(label)}</b>{"<i>Recommended</i>" if rec else ""}</span></label>'
gb=lambda x,ks:"<dl>"+"".join(f"<dt>{a}</dt><dd>{e(x[b])}</dd>" for a,b in ks if x.get(b))+"</dl>"
def q(n,title,lead,cards,cls=""):
    return f'<section class="sub q" id="{n}" data-q="{e(title)}" data-n="{n}"><h3>{e(title)}</h3><p>{e(lead)}</p><div class="cards n3 {cls}">{cards}</div></section>'
play=lambda f,label:f'<audio controls preload="none" src="{put("sound/"+f)}" aria-label="{e(label)}"></audio>'
def sound(g):
    title,lead=T["groups"][g];c=""
    for x in (x for x in S if x["group"]==g):
        L=x["option"];who="".join(f'<li><a href="{e(r["url"])}">{e(r["title"])}</a> by {e(r["author"])}, {e(r["licence"])}</li>' for r in x.get("recordings",[]))
        c+=f'<div class="card">{play(x["file"],title+", "+L+". "+x["name"])}{pick("s-"+g,L,x["name"],x["recommended"])}<p>{e(x["what"])}</p>{gb(x,(("Good","good"),("Weak","weak"),("Made","made"),("Why","reason")))}'+(f'<details><summary>Recordings used</summary><ul class="who">{who}</ul></details>' if who else "")+"</div>"
    return q("s-"+g,title,lead,c)
best=next(x for x in S if x["group"]=="mood" and x["recommended"])
h=f'''<section class="band sea" id="sound"><h2>Sound</h2><p>{e(T["sound"])}</p><div class="first"><h3>Listen to this first</h3><p>{e(T["first"])}</p>{play(best["file"],"Full mix")}
<ol class="times">{"".join(f"<li><b>{e(a)}</b> {e(b)}</li>" for a,b in T["times"])}</ol></div>{"".join(map(sound,T["mixes"]))}</section>
<section class="band" id="layers"><h2>Each sound on its own</h2><p>Change one only if something in the full mix sounds wrong to you.</p>{"".join(sound(g) for g in T["groups"] if g not in T["mixes"])}</section>'''
nav=[("sound","Sound"),("layers","Each sound")]
for part in("birds","picture"):
    f=f"{R}/design/build_part_{part}.py"
    if os.path.exists(f): exec(compile(open(f,encoding="utf-8").read(),f,"exec"))
h+='<section class="band sea" id="choices4"><h2>Your choices for sittings 4 and 5</h2><p>Copy them and paste them in our chat, or just tell me what you want to change.</p><button class="act" id="copy2" type="button">Copy my choices</button><textarea id="out2" readonly aria-label="Your choices as text"></textarea></section>'
nav+=[("choices4","Your choices"),("sitting3","Earlier sittings")]
a=P.index('<section class="band" id="boat"');b=P.index('<section class="band sea" id="choices3">');c=P.index("</section>",b)+len("</section>")
old3=P[a:b];lines=json.loads(re.search(r"const show=\(\)=>\$\('#out2'\)\.value=(\".*?\");\n",P)[1]).split("\n")[1:]
done='<section class="band rock" id="sitting3"><h2>Sitting 3, already decided</h2><ul class="plain">'+"".join(f"<li><b>{e(k)}:</b> {e(v)}</li>" for k,v in(l.split(": ",1) for l in lines))+"</ul></section>"
P=P[:a]+h+done+'<details class="old"><summary>Show the boat, cliff, lighthouse and surfaces</summary>'+old3+"</details>"+P[c:]
P=re.sub(r"<header>.*?</header>",lambda m:f'<header><img src="{put(T["hero"])}" alt="{e(T["heroAlt"])}"><div class="band"><h1>Storm ocean design board</h1><p class="lead">{e(T["intro"])}</p></div></header>',P,flags=re.S)
P=re.sub(r'<nav aria-label="Sections">.*?</nav>',lambda m:'<nav aria-label="Sections">'+"".join(f'<a href="#{i}">{e(n)}</a>' for i,n in nav)+"</nav>",P,flags=re.S)
P=re.sub(r'(<meta name="claude:search" content=")[^"]*',lambda m:m[1]+T["meta"],P)
P=re.sub(r"const show=\(\)=>\$\('#out2'\)\.value=\".*?\";\n",lambda m:"const show=()=>$('#out2').value='My choices for sittings 4 and 5:\\n'+sec.map(s=>s.dataset.q+': '+val(s).nextElementSibling.querySelector('b').textContent).join('\\n');\n",P)
assert P.count("'storm-board-s3'")==1;P=P.replace("'storm-board-s3'","'storm-board-s45'")
P=P.replace("</style>","""audio{width:100%;height:44px;display:block;color-scheme:dark}.card:has(input:checked) audio{outline:3px solid var(--red);outline-offset:2px;border-radius:24px}.first{max-width:760px;margin-top:28px}.times{list-style:none;padding:0;margin:18px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:6px 28px}.times b{display:inline-block;min-width:4em;color:var(--red)}ul.who{columns:auto;font-size:14.5px;overflow-wrap:anywhere}.card details{margin-top:8px}#out2{height:420px}.pic.full img{aspect-ratio:16/9}
.card video{width:100%;display:block;margin-top:8px}
</style>""",1)
P=P.replace("</body>","<script>addEventListener('play',e=>{for(const a of document.querySelectorAll('audio'))if(a!==e.target)a.pause()},true)</script></body>",1)
# One version online may hold 512 files. The sitting 1 photos travel in one file, loaded when you scroll near them.
import base64
old=sorted(set(re.findall(r'<img src="(p/[^"]+)"',P)));pack={f:base64.b64encode(open(f"{O}/{f}","rb").read()).decode() for f in old}
open(O+"/s4/photos1.js","w").write("window.PHOTOS1="+json.dumps(pack));P=re.sub(r'<img src="(p/[^"]+)"',r'<img data-pack="\1"',P)
P=P.replace("</body>","""<script>{const im=[...document.querySelectorAll('[data-pack]')];let ready;const get=()=>ready??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='s4/photos1.js';s.onload=ok;s.onerror=no;document.head.append(s)});
const io=new IntersectionObserver(l=>{for(const x of l)if(x.isIntersecting){io.unobserve(x.target);get().then(()=>x.target.src='data:image/jpeg;base64,'+PHOTOS1[x.target.dataset.pack])}},{rootMargin:'600px'});im.forEach(i=>io.observe(i))}</script></body>""",1)
open(O+"/index.html","w",encoding="utf-8").write(P)
fs=[f"{O}/s4/{f}" for f in os.listdir(O+"/s4")];print("choices",h.count('data-n="'),"s4 files",len(fs),"MB",round(sum(map(os.path.getsize,fs))/1e6,1))
