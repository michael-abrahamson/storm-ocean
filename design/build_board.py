"""Builds design/board/ (index.html plus pictures) from the project's data files."""
import json,os,shutil,html,re
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));O=R+"/design/board"
load=lambda p:json.load(open(R+"/"+p,encoding="utf-8"))
e=lambda s:html.escape(str(s),quote=True)
svg=lambda n:open(f"{R}/design/maps/{n}.svg",encoding="utf-8").read()
T=load("design/board-text.json");frames={f["id"]:f for f in load("design/boards/frames.json")}
refs=load("research/refs-a.json")+load("research/refs-b.json");tech=load("design/techniques.json")
os.makedirs(O+"/f",exist_ok=True);os.makedirs(O+"/p",exist_ok=True)
def img(src,dst,alt,cls=""):
    shutil.copy(f"{R}/{src}",f"{O}/{dst}");return f'<button class="pic {cls}" type="button" aria-label="Enlarge: {e(alt)}"><img src="{dst}" alt="{e(alt)}" loading="lazy" decoding="async"></button>'
def frame(id,full=True):
    f=frames[id];pic=img(f"design/boards/{id}.jpg",f"f/{id}.jpg",f"{f['title']}. {f['happens']}")
    if not full:return f'<figure class="view">{pic}<figcaption><b>{e(f["title"])}</b> {e(f["happens"])}</figcaption></figure>'
    rows="".join(f"<dt>{k}</dt><dd>{e(f[v])}</dd>" for k,v in(("Camera","camera"),("Lens","lens"),("Light","light"),("Weather","weather"),("Sound","sound")))
    lens=str(f["lens"]);rows=rows.replace(f"<dd>{e(lens)}</dd>",f"<dd>{e(lens if 'mm' in lens else lens+' mm')}</dd>")
    return f'<figure class="shot">{pic}<figcaption><h4>{f["n"]}. {e(f["title"])} <span>{e(f["seconds"])}</span></h4><p>{e(f["happens"])}</p><dl>{rows}</dl></figcaption></figure>'
def choice(q):
    opts="".join(f'<label><input type="radio" id="{q["id"]}-{o[0]}" name="{q["id"]}" value="{o[0]}" {"checked" if o[0]==q["rec"] else ""}><span><b>{o[0]}. {e(o[1])}</b>{"<i>Recommended</i>" if o[0]==q["rec"] else ""}<small>{e(o[2])}</small></span></label>' for o in q["options"])
    return f'<fieldset data-q="{e(q["short"])}"><legend>{e(q["q"])}</legend><p>{e(q["why"])}</p><div class="opts">{opts}</div></fieldset>'
def mapsec(k):
    m=T["maps"][k];li=lambda a:"".join(f"<li>{e(x)}</li>" for x in a)
    views="".join(frame(f"v{k.lower()}-{d}",False) for d in "nesw")
    return f'''<article class="lay" id="map-{k.lower()}"><h3>Map {k}: {e(m["name"])}</h3><p class="lead">{e(m["lead"])}</p>
<div class="scroll"><div class="map">{svg("map-"+k)}</div></div><p class="cap">Side view from the east, looking west. Heights and distances use the same scale.</p><div class="scroll"><div class="side">{svg("side-"+k)}</div></div>
<div class="cols"><div><h4>Good</h4><ul>{li(m["good"])}</ul></div><div><h4>Bad</h4><ul>{li(m["bad"])}</ul></div><div><h4>Cost and risk</h4><p>{e(m["cost"])}</p></div></div>
<h4>Looking north, east, south and west from the start</h4><div class="views">{views}</div></article>'''
def refsec(s):
    rs=[r for r in refs if r["subject"]==s["id"]];h=""
    for i,r in enumerate(rs):
        dst=f'p/{s["id"]}-{i+1}.jpg'
        lic=f'<a href="{e(r["licence_url"])}">{e(r["licence"])}</a>' if r.get("licence_url") else e(r["licence"])
        h+=f'<figure class="ref">{img(r["file"],dst,r["title"])}<figcaption><b>Copy the {e(", ".join(r["copy"]))}.</b> {e(r["note"])}<small><a href="{e(r["source_url"])}">{e(re.sub(r"^File:|\.(jpe?g|png|tiff?)$","",r["title"],flags=re.I))}</a>, {e(r["author"])}, {lic}</small></figcaption></figure>'
    return f'<section class="sub" id="ref-{s["id"]}"><h3>{e(s["name"])}</h3><p class="lead">{e(s["lead"])}</p><div class="refs">{h}</div></section>',len(rs)
NAMES={t["id"]:t["name"] for t in tech["planned"]}
plain=lambda s:re.sub(r"\b[A-Z]{1,2}\d{1,2}\b",lambda m:NAMES.get(m[0],m[0]),re.sub(r"([A-Z]{1,2}\d{1,2}), (?=[A-Z]{1,2}\d)",r"\1; ",str(s)))
def techrow(t):
    f="".join(f"<dt>{k}</dt><dd>{e(plain(t[v]))}</dd>" for k,v in(("How it works","how"),("Without it","without"),("Cheaper","cheaper"),("Better","better"),("Cost","cost"),("Needs","needs"),("Clashes with","clash"),("Why","why")) if t.get(v))
    return f'<li data-g="{e(t["group"])}" data-d="{e(t["decision"])}"><span class="rk">{t["rank"]}</span><div><h4>{e(t["name"])}</h4><p>{e(t["see"])}</p><p class="meta"><b class="d-{e(t["decision"]).replace(" ","")}">{e(t["decision"]).capitalize()}</b> <span>{e(t["group"]).capitalize()}</span> <span>Effect {t["effect"]} of 5</span> <span>Cost {t["costScore"]} of 5</span></p><dl>{f}</dl></div></li>'
pl=sorted(tech["planned"],key=lambda t:t["rank"]);groups=list(dict.fromkeys(t["group"] for t in pl))
nota=[t for t in tech["leftOut"] if t.get("notable")];rest=[t for t in tech["leftOut"] if not t.get("notable")]
bysec={}
for t in rest:bysec.setdefault(t["section"],[]).append(t)
RS=[refsec(s) for s in T["subjects"]]
gap="".join("<tr>"+"".join(f"<td>{e(c)}</td>" for c in r)+"</tr>" for r in T["gap"])
P=open(R+"/design/board-template.html",encoding="utf-8").read()
S={"HERO":T["hero"],"HEROALT":e(frames[T["hero"]]["happens"]),"INTRO":e(T["intro"]),"CHOICES":"".join(map(choice,T["choices"])),
"FINDINGS":"".join(f'<li><h3>{e(a)}</h3><p>{e(b)}</p></li>' for a,b in T["findings"]),
"MAPS":"".join(map(mapsec,"ABC")),"EDGE":e(T["edge"]),
"OPEN":"".join(f'<section class="sub" id="opening-{k.lower()}"><h3>Opening {k}: {e(T["openings"][k]["name"])}</h3><p class="lead">{e(T["openings"][k]["lead"])}</p><p class="cap">{e(T["openings"][k]["gb"])}</p><div class="shots">{"".join(frame(f"{k.lower()}{i}") for i in range(1,9))}</div></section>' for k in "ABC"),
"STEERLEAD":e(T["steer"]),"STEER":"".join(frame(f"s{i}") for i in range(1,9)),"SKETCH":e(T["sketch"]),
"REFNAV":"".join(f'<a href="#ref-{s["id"]}">{e(s["name"])}</a>' for s in T["subjects"]),"REFS":"".join(r[0] for r in RS),"NREF":str(len(refs)),
"GAP":gap,"FACTS":"".join(f'<li><b>{e(f["question"])}</b> {e(f["answer"])} <a href="{e(f["source_url"])}">{e(f["source_title"])}</a> <small>{e(f["confidence"])}</small></li>' for f in load("research/facts-tech.json")+load("research/facts-b.json") if f.get("source_url","").startswith("http")),
"TECHLEAD":e(T["techlead"]),"TECH":"".join(map(techrow,pl)),"GROUPS":"".join(f'<option value="{e(g)}">{e(g).capitalize()}</option>' for g in groups),
"NOTABLE":"".join(f'<li><b>{e(t["name"])}</b> {e(t["reason"])}</li>' for t in nota),"NNOT":str(len(nota)),"NPL":str(len(pl)),"NREST":str(len(rest)),
"REST":"".join(f'<h4>{e(k)}</h4><ul>{"".join(f"<li><b>{e(t["name"])}</b> {e(t["reason"])}</li>" for t in v)}</ul>' for k,v in bysec.items())}
for k,v in S.items():P=P.replace("{{"+k+"}}",v)
assert "{{" not in P,re.findall(r"\{\{\w+",P)
open(O+"/index.html","w",encoding="utf-8").write(P)
print("photos",len(refs),{s["id"]:r[1] for s,r in zip(T["subjects"],RS)},"tech",len(pl),"MB",round(sum(os.path.getsize(os.path.join(d,f)) for d,_,fs in os.walk(O) for f in fs)/1e6,1))
