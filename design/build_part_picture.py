# Sitting 5. Run by build_sitting4.py, which provides h, nav, pic, pick, gb, q, e, has, load, put.
strip=lambda p,d="rendering":(lambda q:q if has(q) else f"{d}/{q}")(p[7:] if p.startswith("design/") else p)
g5=""
target=lambda x:f'<h4 class="pick"><b>{e(x["name"])}</b><i>To compare with, not a choice</i></h4>' if x["group"]=="reflect" and x["letter"]=="D" else ""
if has("rendering/rendering.json"):
    V=load("rendering/rendering.json");V=V if isinstance(V,list) else next(v for v in V.values() if isinstance(v,list))
    lead={"tone":"How very bright and very dark light is fitted onto your screen. Look at the lamps and the dark waves.","hdr":"Your screens can show HDR, but it is switched off in Windows on both. To try it: turn HDR on in Windows, then open the test page on your computer, design/rendering/hdr-check.html, in Chrome.","reflect":"What the water mirrors besides the sky.","baked":"Light worked out once in advance, for things that never move."}
    for g in dict.fromkeys(x["group"] for x in V):
        c=""
        for x in (x for x in V if x["group"]==g):
            L=x["letter"];f=strip(x["picture"]) if x.get("picture") else "";more=x.get("pictures") or [];more=list(more.values()) if isinstance(more,dict) else more
            t="".join(pic(strip(m),f'{L}. {x["name"]}, picture {i+2}',f"{g}-{i}") for i,m in enumerate(m for m in more if strip(m)!=f and has(strip(m))))
            c+='<div class="card">'+(pic(f,f"{L}. "+x["name"],"r-"+g,"panel") if f and has(f) else "")+(f'<div class="thumbs">{t}</div>' if t else "")+f'{target(x) or pick("r-"+g,L,x["name"],x.get("recommended"))}<p>{e(x["seen"])}</p>{gb(x,(("Good","good"),("Bad","bad"),("Cost","cost"),("Why","reason")))}</div>'
        g5+=q("r-"+g,x.get("groupName") or g,lead.get(g,""),c)
def plain(n,title,lead,opts): return q(n,title,lead,"".join(f'<div class="card">{pick(n,L,name,rec)}<p>{e(t)}</p></div>' for L,name,t,rec in opts))
g5+=plain("beams","Lighthouse beams","We drew four. The real Galley Head light flashes five times every 20 seconds.",(("A","Five beams, like the real light","One passes every 4 seconds.",True),("B","Four beams","One passes every 5 seconds, as in the pictures so far.",False)))
g5+=plain("wave","The wave in the opening","The storyboard shows one slow climb of 25 seconds. Real waves this big pass every 10 to 13 seconds.",(("A","True waves","You ride a few waves, and the biggest lifts you as the lighthouse appears. This is in the grey version now.",True),("B","One slow giant","As drawn, but the water would move about half as fast as it should.",False)))
h+=f'<section class="band" id="picture"><h2>The final picture</h2><p>These are the last choices before the full build.</p>{g5}</section>'
K=load("tests/risk/risk.json");b=K["budget"]
c="".join(f'<div class="card">{pic(strip(x["picture"]),x["name"]+" test","risk","panel")}<h4 class="pick"><b>{e(x["name"])}: {x["ms1080"]:.1f} ms</b></h4><p>{e(x["verdict"])}</p><details><summary>What is not good yet</summary><ul class="who">{"".join(f"<li>{e(f)}</li>" for f in x["faults"])}</ul></details></div>' for x in K["tests"])
t="".join(f'<tr><td>{e(r["part"])}</td><td>{r["ms"]}</td><td>{"measured" if r["measured"] else "guess"}</td></tr>' for r in sorted(b["rows"],key=lambda r:-r["ms"]))
u="".join(f'<li><b>{e(x["what"])}</b>, saves about {x["saves"]} ms. {e(x["why"])}</li>' for x in K["giveUpFirst"])
h+=f'''<section class="band rock" id="speed"><h2>Will it run at 60 pictures a second?</h2><p>One picture may take {b["limitMs"]} ms on your RTX 4050. I tested the four hardest parts by themselves. They are plain tests, not the final look.</p><div class="cards">{c}</div>
<p><b>All parts together: about {b["totalMs"]} ms.</b> Only {b["measuredMs"]} ms of that is measured, and {b["guessedMs"]} ms is still a guess. If the guesses are too low it can reach {b["carefulTotalMs"]} ms, which is too slow. So I measure every part as it is built.</p>
<h3>What I would give up first if it is too slow</h3><ol>{u}</ol><details><summary>Show the time of every part</summary><div class="scroll"><table><thead><tr><th>Part</th><th>ms</th><th>From</th></tr></thead><tbody>{t}</tbody></table></div></details></section>'''
nav+=[("picture","Final picture"),("speed","Speed")]
if has("panel/mockup.html"):
    h+=f'''<section class="band" id="panel"><h2>Performance view and tuning panel</h2><p>This is a working copy with all 238 values. The performance numbers in it are examples, and only Brightness changes the picture. In the grey version the same panel changes the real scene.</p>{pic("panel/night-1920.jpg","The performance view on the left and the tuning panel on the right","","full")}<p><button class="act play" type="button" data-src="{put("panel/mockup.html")}" data-name="Tuning panel, working copy" style="margin-top:14px">Open the panel</button></p></section>'''
    nav.append(("panel","Panel"))
gp="".join(f'<figure>{pic(f"grey/{f}.jpg",t,"grey","panel")}<figcaption>{e(t)}</figcaption></figure>' for f,t in (("opening-3","Beside the boat"),("opening-7","The reveal"),("camera-4","Under the cliff"),("levels","Detail levels shown in colour: green is fine, orange is middle, red is far")))
h+=f'<section class="band sea" id="grey"><h2>The grey version</h2><p>This already runs on your computer: true-speed waves, a boat that floats and steers, the storm, detail levels and object pooling. All colours, foam, clouds and real light come in the full build.</p><div class="lods">{gp}</div></section>'
nav.append(("grey","Grey version"))
