# Birds part of sitting 4. Run by build_sitting4.py, which provides h, nav, pic, pick, gb, q, e, has, load, put.
if has("birds/birds.json"):
    B=load("birds/birds.json");B=B if isinstance(B,list) else next(v for v in B.values() if isinstance(v,list))
    refs=json.load(open(R+"/research/refs-e.json",encoding="utf-8"));refs=refs if isinstance(refs,list) else next(v for v in refs.values() if isinstance(v,list))
    strip=lambda p,d="birds":(lambda q:q if has(q) else f"{d}/{q}")(p[7:] if p.startswith("design/") else p)
    c={"bird":"","when":""}
    for x in B:
        L=x["letter"];p=x.get("pictures") or {};p=p if isinstance(p,dict) else {str(i):f for i,f in enumerate(p)}
        t="".join(pic(strip(f),f'{x["name"]}, {k}',"birds-"+k) for k,f in p.items() if f and f!=x["picture"] and has(strip(f)))
        v=f'<video controls loop muted playsinline preload="none" src="{put(strip(x["clip"]))}" aria-label="{e(x["name"])} flying"></video>'+('<p class="cap">Mostly dark on purpose. Wait for the beam to pass.</p>' if "ledge" in x["clip"] else "") if x.get("clip") and has(strip(x["clip"])) else ""
        G=x["group"];head=pick("birds",L,x["name"],x.get("recommended")) if G=="when" else f'<h4 class="pick"><b>{e(x["name"])}</b></h4>'
        c[G]+=f'<div class="card">{pic(strip(x["picture"]),x["name"],"birds-"+G,"panel")}<div class="thumbs">{t}</div>{v}{head}<p>{e(x["seen"])}</p>{gb(x,(("Birds","species"),("Good","good"),("Bad","bad"),("Cost","cost"),("Why","reason"),("Rules","rules")))}</div>'
    def photo(r):
        os.makedirs(O+"/s4",exist_ok=True);dst="s4/p-"+r["file"][len("research/photos/"):].replace("/","-");shutil.copy(R+"/"+r["file"],O+"/"+dst)
        l=f'<a href="{e(r["licence_url"])}">{e(r["licence"])}</a>' if r.get("licence_url") else e(r["licence"])
        return f'<figure class="ref"><button class="pic" type="button" data-grp="p-{e(r["subject"])}" data-cap="Real photo: {e(r["title"])}" aria-label="Enlarge real photo"><img src="{dst}" alt="{e(r["title"])}" loading="lazy" decoding="async"></button><figcaption>{e(r.get("note",""))}<small><a href="{e(r["source_url"])}">{e(r["title"])}</a>, {e(r["author"])}, {l}</small></figcaption></figure>'
    ph="".join(f'<section class="sub"><h3>Real photos: {e(s.replace("-"," "))}</h3><div class="refs">{"".join(photo(r) for r in refs if r["subject"]==s)}</div></section>' for s in dict.fromkeys(r["subject"] for r in refs))
    h+=f'<section class="band rock" id="birdlife"><h2>Birds</h2><p>Few birds fly in a storm this strong, so a few in the right place look more real than a flock. Both models are our own, made from the photos below.</p>{q("birds","Which birds you see","Fulmars and herring gulls really live on this coast in December.",c["when"])}<section class="sub"><h3>Our two birds</h3><div class="cards">{c["bird"]}</div></section>{ph}</section>'
    nav.append(("birdlife","Birds"))
