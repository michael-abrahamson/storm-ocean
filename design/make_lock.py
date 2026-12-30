"""Writes design-lock.md from the project files. While DRAFT is True the plan is not approved."""
import json,os,re,glob
DRAFT=False
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
J=lambda p,d=None:json.load(open(f"{R}/{p}",encoding="utf-8")) if os.path.exists(f"{R}/{p}") else d
rows=lambda d:d if isinstance(d,list) else next(v for v in d.values() if isinstance(v,list))
mats=rows(J("design/materials/materials.json"));tech=J("design/techniques.json");risk=J("design/tests/risk/risk.json");sound=J("design/sound/sound.json")
render=J("design/rendering/rendering.json",[]);render=render if isinstance(render,list) else rows(render)
o=[]
a=o.append
def table(head,body):
    a("| "+" | ".join(head)+" |");a("|"+"---|"*len(head))
    for r in body: a("| "+" | ".join(str(c).replace("|","/").replace("\n"," ") for c in r)+" |")
    a("")
a("# Design lock"+(" (DRAFT)" if DRAFT else ""));a("")
if DRAFT: a("**Every choice is made, but Michael has not approved the plan as a whole yet.** The full build starts when Michael says the design is locked. The grey layout (Phase 2) was allowed early by Michael.");a("")
if not DRAFT: a("**Locked by Michael on 30 December 2026.** Michael's words: \"Locked, start building\".");a("")
a("Made by `design/make_lock.py`. After approval, every change goes in here first.");a("")
a("## What we are making");a("")
a("A night storm in the North Atlantic off West Cork, in a browser. It is late December, 6 am. You start behind a 24 m trawler, a wave lifts the boat, and you see the lighthouse. Then you steer. The storm lasts 10 minutes, and after that you can stay. It must look and sound real, with no effects that a human eye would not see.");a("")
a("## Choices");a("")
P="design/"
C=[("Map","A, open cliff. Lamp 48 m up, 427 m from the start",P+"layouts.json","Clear sea to steer in, and the light is always easy to find"),
("Opening","A, the reveal",P+"boards/a1.jpg to a8.jpg","The lighthouse appears as the wave lifts you"),
("Mood","Working boat: small, warm and human in a cold sea",P+"looks/final/look1-1.jpg","Michael's choice"),
("Complete look","A, amber deck. Lamps about 2700 K, neutral black sea",P+"looks/final/look1-1.jpg","The warm boat stands out in the dark"),
("Realism","Natural eye, no lens effects","","Michael's choice"),
("Moon","Full, 20 degrees high, bearing 280","research/facts-light.json","The true December moon"),
("Brightness","Normal. Lamps strong, moon weak (about 1 to 0.15)",P+"looks/final/final.json","Dark, but wave shapes stay readable"),
("Storm","Passing squalls, 10 minutes",P+"storm/storm.json","Changes often and still builds up"),
("Clouds","Volumetric",P+"tests/risk/clouds-settled.jpg","The moon really shines through them"),
("Rain and mist","A far squall curtain that becomes driving rain. Mist 1.5 km","","You see weather coming"),
("Lightning","One rare strike, far away","","A single far strike is more real than many"),
("Lighthouse beam","Tall and thin, sweeping sea and deck. Five beams in one group, one turn in 20 seconds","src/scene/tower.ts","The real Galley Head gives five flashes, then dark, every 20 seconds. The 2.5 seconds between flashes is our guess: no source gives it"),
("Opening wave","A, true waves, one every 10 to 13 seconds. The biggest one lifts the boat as the lighthouse appears","src/ocean/waves.ts","Real sea timing, not one slow climb"),
("Loading screen","C, out of the dark",P+"loading/","Goes into the opening with no jump"),
("Hitting things","Small hits hurt. A hard hit or capsize ends it, then the opening starts again","","Danger without a game screen"),
("Trawler","G, our own 24 m steel boat",P+"boats/G-side.jpg","Made by us in Blender, so no licence limits"),
("Cliff","B, our own West Cork cliff, 70 m",P+"land/cliff-B.jpg","Made by us to fit the real coast"),
("Lighthouse","A, Galley Head",P+"land/lighthouse-A.jpg","A real tower on this coast"),
("Winch","B, our own trawl winch",P+"gear/","Fits our own boat")]
for s,l in (("hull-paint","C"),("rust","A"),("deck","A"),("tower-wall","C"),("rock","A"),("cliff-top","A"),("rope","A"),("net","A"),("water","B"),("foam","C"),("spray","B")):
    m=next((x for x in mats if x["surface"] in(s,"cliff-"+s) and x["letter"]==l),None)
    if m: C.append((m["surface"].replace("-"," ").capitalize(),f"{l}, {m['name']}",P+"materials/"+(m.get("picture") or f"{s}-{l}.jpg"),f"Source: {m.get('source','ours')}, {m.get('licence','')}"))
table(("What","Chosen","Picture or file","Why, or source"),[(x[0],x[1],f"`{x[2]}`" if x[2] else "",x[3]) for x in C])
# Sittings 4 and 5, chosen by Michael on 30 December 2026
CHOSEN={"placing":"B","listen":"A","mood":"B","sea":"B","break":"B","hull":"B","cliff":"B","wind":"B","rain":"B","boat":"B","light":"B","birds":"A","thunder":"B"}
PICTURE={"tone":"A","hdr":"A","reflect":"C","baked":"B"}
names=J("design/sitting4-text.json")["groups"]
a("### Sound");a("")
table(("What","Chosen","Clip","What you hear"),[(names[x["group"]][0],f"{x['option']}, {x['name']}",f"`design/sound/{x['file']}`",x["what"]) for x in sound if CHOSEN.get(x["group"])==x["option"]])
a("The whole chosen mix together (3D, outside, filmic): `design/sound/clips/mix-final-chosen.mp3`. The place you listen from follows the camera. Outside is the main one.");a("")
a("### Birds and final picture");a("")
bd=[x for x in rows(J("design/birds/birds.json")) if x.get("group")=="when" and x["letter"]=="C"]
body=[("Which birds you see",f"{x['letter']}, {x['name']}",f"`design/birds/{x['picture']}`",x["seen"]) for x in bd]+[(r["groupName"],f"{r['letter']}, {r['name']}",f"`design/{r['picture']}`",r["seen"]) for r in render if PICTURE.get(r["group"])==r["letter"]]
assert len(body)==5 and sum(CHOSEN.get(x["group"])==x["option"] for x in sound)==13,len(body)
table(("What","Chosen","Picture","What you see"),body)
a("");a("## Models and files in the scene");a("")
def size(p): return f"{os.path.getsize(p)/1e6:.1f} MB"
import struct
def tris(p):
    b=open(p,"rb").read();n=struct.unpack_from("<I",b,12)[0];g=json.loads(b[20:20+n]);return sum(g["accessors"][q["indices"]]["count"]//3 if "indices" in q else g["accessors"][q["attributes"]["POSITION"]]["count"]//3 for m in g["meshes"] for q in m["primitives"])
who={"boat":"Boat G, ours","cliff":"Cliff B, ours","tower":"Lighthouse A, ours, from photos of Galley Head","rock":"Sea rock, see credits.md","gull":"Herring gull, ours","fulmar":"Fulmar, ours"}
body=[]
for k,w in who.items():
    fs=[f"{R}/public/models/{k}{i}.glb" for i in range(3)]
    if all(map(os.path.exists,fs)): body.append((w,f"`public/models/{k}0.glb` to `{k}2.glb`"," / ".join(f"{tris(f):,}" for f in fs)," / ".join(map(size,fs))))
table(("Model","Files (grey version)","Triangles: near / middle / far","Size"),body)
a("Every photo, texture, model, sound and program with its author and licence is in `credits.md`. Only CC0 and CC BY, or our own work, goes into the scene.");a("")
a("## Detail levels");a("")
table(("Thing","Changes at"),[("Boat","40 m and 120 m"),("Cliff","250 m and 600 m"),("Lighthouse","130 m and 420 m"),("Sea rock","70 m and 200 m"),("Sea","Pieces get larger with distance and blend into each other")])
a("A change fades over half a second, and at once on a camera cut. Spray, birds, sea pieces, splashes and sound players come from fixed pools and are used again, so nothing new is made while the storm runs.");a("")
b=risk["budget"];a("## Frame time budget");a("")
a(f"Target: 60 pictures a second at about 1920 x 1080 drawn dots, so {b['limitMs']} ms on the RTX 4050. Measured parts: {b['measuredMs']} ms. Guessed parts: {b['guessedMs']} ms. Together: {b['totalMs']} ms. A careful total with extra room is {b['carefulTotalMs']} ms, which does not fit, so we measure each part as it is built and give things up in the order below.");a("")
table(("Part","ms","Measured?"),[(r["part"],r["ms"],"yes" if r["measured"] else "guess") for r in b["rows"]])
a("**Give up first, in this order:**");a("")
for i,g in enumerate(risk["giveUpFirst"],1): a(f"{i}. {g['what']}: saves about {g['saves']} ms. {g['why']}")
a("");a("## Loading order");a("")
for i,x in enumerate(("The black loading screen with faint rain, under one second.","What the opening needs: boat, sea, sky, lighthouse, the near cliff.","Shaders are built and a few hidden frames are drawn.","\"Press any key\". The key also starts the sound. Then a fade into the opening.","The rest, quietly: finer cliff, birds, more sounds.","Files are kept, so the second visit is faster."),1): a(f"{i}. {x}")
a("");a("## Values you can tune");a("")
s=open(R+"/src/settings/settings.ts",encoding="utf-8").read();n=len(re.findall(r"^\s+(?:num|onOff|pick|colour)\('",s,re.M))
a(f"The panel holds {n} values in 15 groups. Each has a name, a plain explanation, a range and a start value. The list is `src/settings/settings.ts`. Many start values are guesses and say so.");a("")
a("## Techniques");a("")
for dec,title in (("use","We use"),("test","We test first")):
    L=[x for x in tech["planned"] if x["decision"]==dec]
    if L: a(f"### {title} ({len(L)})");a("");table(("Technique","What you see","Cost"),[(x["name"],x["see"],x["cost"]) for x in L])
rest=[x for x in tech["planned"] if x["decision"] not in("use","test")]
a("## Left out");a("")
for x in rest: a(f"- **{x['name']}:** {x['why']}")
for x in tech["leftOut"]:
    if x["notable"]: a(f"- **{x['name']}:** {x['reason']}")
a(f"- The full list of {len(tech['leftOut'])} left-out techniques, with reasons, is in `design/techniques.json`.");a("")
a("## Changes after the lock");a("")
for x in ("**30 December 2026, wave layers.** The widest wave layer is 1913 m instead of about 1000 m, and the next is 317 m instead of 230 m. The storm waves are 260 m long, so only four fitted in 1000 m and the pattern would repeat. Still four layers, same speed.",
"**30 December 2026, small waves.** Short waves carry a little more energy than plain JONSWAP gives. The slope of the water is then 0.159. About 0.156 is measured at sea in a 30 m/s wind (Cox and Munk).",
"**30 December 2026, sharp crests.** The value is 1, not 0.8. One is how real water moves, and the water still does not fold.",
"**30 December 2026, foam start point.** Crests break at 0.65, not 0.35. At 0.35 no foam formed at all.",
"**30 December 2026, foam brightness and reach.** Foam brightness is 0.75, not 0.6, to match the approved picture. Foam is remembered out to 1000 m, not 400 m.",
"**30 December 2026, balance point.** The centre of weight is 0.25 m above the waterline, not 0.3 m below. The boat then rolls in 6.7 seconds. At -0.3 m it was 4.6 seconds, too quick for a trawler.",
"**30 December 2026, short waves.** The boat ignores waves shorter than 8 m, not 3 m. Waves that short are only about 25 cm high and do not move 242 tonnes.",
"**30 December 2026, squalls have a side.** A squall is a cell that passes with its open side towards the moon, and covers the moon only when it arrives. Before, one squall hid the moon for the first five minutes. The moon now shows in 58% of the storm.",
"**30 December 2026, sound balance.** Seen from behind the boat, wind, wires and hits on the hull are a little louder than in the chosen clip, and the steady sea is softer. In a storm that goes on you could not hear gusts arrive otherwise. The wheelhouse is about 7 dB softer than the deck.",
"**30 December 2026, glow in the rain.** The rain and mist round the deck lamps and the lighthouse lens now light up. The approved pictures had this and the scene did not. It is light from the real lamps, not a hidden light.",
"**30 December 2026, drops on their own layer.** Rain and spray are drawn after the edges are smoothed, so they stay sharp and never smear.",
"**30 December 2026, dark corners.** Darkness in corners is baked into the boat and the rock. The screen effect that was first on the list is not needed, so it costs nothing and leaves no halos.",
"**30 December 2026, moon shadows.** The cliff and the boat now throw moon shadows on the sea.",
"**30 December 2026, current.** The current of 0.7 m/s carries the boat, but only starts after the opening. The opening needs the boat in one exact place.",
"**30 December 2026, fewer sliders.** Eight sliders are gone, because the locked choices made them pointless: HDR screen, HDR brightness, drops on the lens, length of the opening, wave map size, wave layers, largest texture and physics steps. Every slider that is left works. \"Biggest single wave\" is now \"Big wave of the opening\".",
"**30 December 2026, loading order.** The sea, wind and rain sounds are waited for. The other sounds arrive while the shaders are built. The finer cliff and the birds still load before the start: loading them later would make the picture stop for a moment, and the birds are only half a megabyte.",
"**30 December 2026, everything is drawn once while loading.** Every view and every shape is drawn hidden before \"Press any key\". Without this the picture stopped for up to a quarter of a second when something came into view for the first time.",
"**30 December 2026, no quality given up for speed.** Every camera is well inside the limit, so nothing on the \"give up first\" list was used.",
"**30 December 2026, wheelhouse screens.** The chart and the radio screen lay partly on top of the next screen and flickered. They are now cut off where the next one starts.",
"**30 December 2026, Michael's start values.** Michael tuned 21 values with the sliders and they are now the built-in ones (`design/michael-settings.json`). The biggest changes: higher and more mixed waves, a 10 m second swell, much more spray, a camera farther back, half the brightness, and a sharper picture. The tone curve is Neutral, not AgX. A few lie outside the range marked as realistic, by Michael's choice.",
"**30 December 2026, the opening is a thunderstorm.** Michael: \"I want us to begin in a thunder storm, there should be very heavy rain, water drops on the camera, thunder crackling and we should be able to see lightning in the distance, and 20 seconds in it should open up the sky and calm down\". This replaces the light shower of the opening. Its back edge passes over you from 20 seconds on, so the sky opens from the moon's side and the lighthouse still appears on the big wave.",
"**30 December 2026, lightning you can see.** The storm of the opening has eight strikes, 1 to 5 km away: two behind you and six in view, with a real channel between cloud and sea. Thunder comes later by distance, and near strikes crackle. The one far strike later in the storm stays.",
"**30 December 2026, drops on the camera.** Only in the thunderstorm of the opening. This is the one exception to \"no lens effects\". They dry in the seconds after the rain stops.",
"**30 December 2026, a calm after the opening.** Wind and storm waves ease for about a minute and a half after the sky opens. The first squall comes at 2.3 minutes, not 1.6.",
"**30 December 2026, longer thunderstorm, slow clearing.** Michael asked for \"a smoother transition from the very stormy to it being calm\", and to extend the first 20 seconds. The thunderstorm now lasts 40 seconds with 17 strikes and three more camera shots. Then the sky opens over 34 seconds: the rain gets thinner, you see farther, the clouds break up, and the sea calms down last. The reveal comes at 67 seconds, not 33. The first squall comes at 2.6 minutes and the second at 4.3.",
"**30 December 2026, rain that lands.** Michael asked to see the rain hit the water and the boat near her, and affect the water a bit. Rain now also falls all round the boat, not only near the camera. Drops splash on the deck and on the sea around her, make rings, and roughen the water.",
"**30 December 2026, loading screen as agreed.** The real first picture now comes up in parts while it loads, an early key press turns on soft rain, and the picture melts into the moving scene. The letters use a font of the computer, because Barlow is not downloaded.",
"**30 December 2026, mouse pointer.** Michael found that the white mouse pointer stands out too much. It is now a small dim ring that hides when it lies still for about two seconds."): a("- "+x)
a("")
open(R+"/design-lock.md","w",encoding="utf-8",newline="\n").write("\n".join(o));print(len(o),"lines",len(C),"choices",len(body),"models",n,"values",len(rest),"dropped")
