"""Writes credits.md from the research files."""
import json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));L=lambda p:json.load(open(R+"/"+p,encoding="utf-8"))
rows=lambda p:(lambda d:d if isinstance(d,list) else next(v for v in d.values() if isinstance(v,list)))(L(p))
o=["# Credits and licences","","Made by `design/make_credits.py`. Do not edit by hand.","","## Reference photos","","For the design board only. None of them is used in the scene. Resized copies, otherwise unchanged.",""]
s=None
for r in L("research/refs-a.json")+L("research/refs-b.json")+L("research/refs-c.json")+rows("research/refs-d.json")+rows("research/refs-e.json"):
    if r["subject"]!=s: s=r["subject"];o+=["",f"### {s}",""]
    lic=f"[{r['licence']}]({r['licence_url']})" if r.get("licence_url") else r["licence"]
    o.append(f"- `{r['file']}`: [{r['title'].replace('[','(').replace(']',')')}]({r['source_url'].replace('(','%28').replace(')','%29')}), {r['author']}, {lic}")
o+=["","## Storyboards, maps, looks, clouds and loading screens","","Made for this project in Blender 5.3.1, Python and WebGPU. No outside pictures or models were used. The pages use the Barlow fonts from Google Fonts ([SIL Open Font License 1.1](https://openfontlicense.org)).","","## Models, textures and sounds","","Downloaded on 29 December 2026 for comparing in sitting 3, with Michael's permission. Nothing is in the scene yet. The files are in `design/assets/`, which is not in git.",""]
import glob,re
sys_=sorted(os.listdir(R+"/design/assets/models"))
o+=["### Models",""]
for m in sys_:
    f=f"{R}/design/assets/models/{m}/scene.gltf"
    if os.path.exists(f):
        x=json.load(open(f,encoding="utf-8"))["asset"]["extras"];a=re.match(r"(.*?) \((http.*)\)",x["author"]);l=re.match(r"(.*?) \((http.*)\)",x["license"])
        o.append(f"- `{m}`: [{x['title']}]({x['source']}) by [{a[1]}]({a[2]}), [{l[1]}]({l[2]}). Changed by us where the board says so.")
    else: o.append(f"- `{m}`: [Poly Haven](https://polyhaven.com/a/{m}), [CC0](https://creativecommons.org/publicdomain/zero/1.0/)")
o+=["","### Textures",""]
for m in sorted(os.listdir(R+"/design/assets/textures")):
    u=("https://ambientcg.com/view?id=" if m[0].isupper() else "https://polyhaven.com/a/")+m
    o.append(f"- `{m}`: [{'ambientCG' if m[0].isupper() else 'Poly Haven'}]({u}), [CC0](https://creativecommons.org/publicdomain/zero/1.0/)")
o+=["","### Sounds","","From Freesound. Downloaded for the sound options in sitting 4; only the ones in the chosen options go into the scene. Cut, filtered and mixed by us.",""]
seen={}
for x in json.load(open(R+"/design/sound/sound.json",encoding="utf-8")):
    for r in x.get("recordings",[]): seen[r["id"]]=r
url={"CC0 1.0":"publicdomain/zero/1.0/","CC BY 4.0":"licenses/by/4.0/","CC BY 3.0":"licenses/by/3.0/"}
for r in seen.values(): o.append(f"- `{r['id']}`: [{r['title'].replace('[','(').replace(']',')')}]({r['url']}) by {r['author']}, [{r['licence']}](https://creativecommons.org/{url[r['licence']]})")
o+=["","## Programs the page is built with","","Three.js is part of the page. The others are only used on this computer to build it.",""]
for n in ("three","vite","typescript","@types/three","@webgpu/types"):
    d=json.load(open(f"{R}/node_modules/{n}/package.json",encoding="utf-8"));o.append(f"- `{n}` {d['version']}: {d['license']}")
o.append("")
open(R+"/credits.md","w",encoding="utf-8").write("\n".join(o));print(sum(x.startswith("- `") for x in o),"credits")
