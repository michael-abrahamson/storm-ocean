import json,os
T={}
T["hero"]="a6"
T["intro"]="Sitting 1 of 5. Pick a map, an opening and answer eight short questions. Everything below helps you choose. Nothing has been built yet."
c=[]
def q(id,short,ques,why,rec,*o): c.append(dict(id=id,short=short,q=ques,why=why,rec=rec,options=o))
q("map","Map","Which map?","This decides the coast, the views and how much rock we must build.","A",
 ("A","Open cliff","Every direction looks different. You reach the cliff in a few minutes. Safest to build well."),
 ("B","Bay with sea stacks","Most dramatic and hardest. Waves bounce from two sides, and there is little room to escape."),
 ("C","Lone rock","The lighthouse stands in the waves, with light on every side. The big cliff is far away."),
 ("D","A plus two sea stacks","Map A, with two of the stacks from B added near the cliff. A little more work than A."))
q("open","Opening","Which opening?","All three end with you holding the wheel.","A",
 ("A","The reveal","Up out of a black trough to see the lighthouse. Uses only things we build anyway."),
 ("B","In the wheelhouse","Close and human. Needs a detailed cabin, wet glass and wipers."),
 ("C","From the sky","Grand, but needs clouds good enough to fly through. That is the most expensive effect here."))
q("ears","Listening","Headphones or speakers?","I can see monitor and laptop speakers on your PC, but not what you normally use.","A",
 ("A","Headphones","Best for hearing where the cliff and the breaking waves are."),
 ("B","Speakers","Wide stereo. Direction is weaker, and deep sounds depend on the speakers."),
 ("C","Both","One switch between two mixes. Some extra work in the sound phase."))
q("public","Who it is for","Who will use it?","This changes which licences are safe and how much we test on other computers.","B",
 ("A","Only me","Trawler A stays possible, after you read its licence."),
 ("B","Me now, maybe public later","We use only CC0 and CC BY from the start, so nothing has to be replaced."),
 ("C","Public or sold","Same licences as B, plus tests on other computers and phones."))
q("hdr","HDR screen","May we use your screen's HDR later?","Both your screens support HDR, but it is switched off in Windows. HDR makes the moon and lamps truly brighter.","A",
 ("A","Test it in sitting 5","You switch HDR on for the test. The normal picture stays the main one."),
 ("B","No HDR","Less to test. The moon and lamps are limited to normal white."))
q("screen","Picture shape","Which picture size should we aim for?","Your main screen is a wide 3440 x 1440. That is 2.4 times the pixels of the 1920 x 1080 in the brief.","A",
 ("A","Fill the wide screen","Draw about 1920 x 1080 worth of pixels, then sharpen up to fill it. The storyboards use this shape."),
 ("B","Normal 16:9 window","Simplest and matches the brief exactly. Black space at the sides in full screen."))
q("beam","Lighthouse beam","How should the beam reach the boat?","A real beam is level. It would pass far above your deck when you are this close.","B",
 ("A","Real and level","Correct, but the beams stay overhead. They would hardly ever light you or the waves."),
 ("B","Tall and thin","Narrow from side to side, but spread downwards, so it sweeps the sea, the deck and the spray."),
 ("C","Tilted down 6 degrees","Lights the sea about 400 m away, but looks wrong from a distance."))
q("season","Season and birds","Which time of year?","The moon, the darkness and the birds must agree with each other.","A",
 ("A","December, 6 am","SEASON_A"),
 ("B","April, before dawn","SEASON_B"),
 ("C","October night","SEASON_C"))
q("fail","Hitting things","What happens if you hit the cliff or capsize?","Both can really happen in these waves.","B",
 ("A","The boat always survives","It is pushed off or rolls back up. Forgiving, but less frightening."),
 ("B","Small hits hurt, big ones end it","A scrape groans and dents. A hard hit or capsize goes under water, dark and muffled, then the opening starts again."),
 ("C","You cannot get that close","The current always pushes you away. Safe, but it can feel fake."))
q("away","Sailing away","What if you sail away from the coast?","The sea can go on for ever, but there is nothing built out there.","A",
 ("A","Endless sea","The cliff fades into the mist, then only the light is left, then nothing. You can turn back."),
 ("B","The storm turns you","Wind and current slowly bring you back to the coast."))
q("long","Visit length","How long should it stay interesting?","This decides how much the storm changes over time.","B",
 ("A","2 minutes","One perfect short storm. Quickest to finish."),
 ("B","10 minutes","One full storm, from a calm gap to its worst and back. Matches the 10-minute graph in the brief."),
 ("C","20 minutes or more","Needs more events and more sounds before it repeats."))
T["choices"]=c
T["intro"]=f"Sitting 1 of 5. Pick a map and an opening, and answer {['','','','','','','','seven','eight','nine','ten'][len(c)-2]} short questions. Everything below helps you choose. Nothing has been built yet."
T["findings"]=[
 ("A real beam would miss the boat","The lamp is about 48 m up and the boat is about 400 m away. The beam would have to point 6 degrees down to reach the deck. Real beams point level, so we must bend the truth a little."),
 ("The lighthouse must stand low","On top of the 70 m cliff, the lamp would be 95 m up and the beam would be lost in cloud. All three maps put the tower on a low shelf or rock. Many real lighthouses do the same."),
 ("A December moon leaves the cliff dark","On these maps the cliff faces south, but the low December moon sits just north of west. It lights the sea beautifully and never touches the rock face. Only the beam and the white water would show it. In sitting 2 I will show you this next to a moon moved about 25 degrees south."),
 ("The picture only just fits","My guess for all the chosen effects is 16.2 ms a frame, out of 16.6. That is too tight. We would first give up exact reflections in the water, which saves about 1.3 ms. Real tests come in sitting 5."),
 ("Clouds you can fly through do not fit yet","They cost about 2.5 ms more. That counts against opening C, unless we use them only during the opening."),
 ("Your main screen is wider than we thought","Windows reports 3440 x 1440, not 3840 x 2160. A wide picture suits this scene very well, but it has 2.4 times the pixels of the target in the brief."),
 ("Waves change near the cliff","These waves are about 240 m long. A 20 m wave breaks where the sea is less than about 26 m deep. So the start point is 45 to 62 m deep, and the big breaking happens close to the rock."),
 ("Chrome will probably use the slower Intel graphics","A web page cannot choose the RTX card on Windows. You can set Chrome to High performance under Settings, System, Display, Graphics. We need this before the speed tests, not today."),
 ("Trawler A may not be safe for a public page","Its licence seems to forbid visitors being able to copy the file, and a web page always sends the file. I could not read the full licence, so this is not certain. The other boats are CC BY."),
 ("BIRDS_T","BIRDS_B"),
 ("The wave sizes in the brief are real","A 26 m wave was measured off Kinsale in October 2017, and a 32 m wave far off the west coast in 2020. Our 20 m giant is believable there. Fastnet lighthouse also flashes once every 5 seconds, just like yours."),
 ("There are free oceans to learn from","Poseidon, Web Ocean 3D and Swash are free (MIT) three.js oceans for WebGPU. We can study them before we write our own. I have read about them, but not run them."),
]
T["edge"]="You never see an edge. The sea repeats in every direction and fades into mist. The cliff continues as simple shapes for about 3 km each way, then disappears into the dark. No other land is in sight."
T["maps"]=dict(
A=dict(name="Open cliff",lead="A long wall of rock, with the lighthouse low on a headland to the west.",
 good=["The moon, the lighthouse and the cliff fit in one picture from the start","Each direction has its own mood","You can reach the cliff in about 4 minutes in the storm","Plenty of open sea for long, clean waves"],
 bad=["The wall can look repetitive if the rock is not varied","Waves come back from one side only"],
 cost="Medium. One long cliff and one headland. The main risk is making 2 km of rock look natural."),
B=dict(name="Bay with sea stacks",lead="A deep bay with four rock towers to steer between.",
 good=["The most to look at, and real danger while steering","Crossing waves from two sides","Spray from many rocks at once"],
 bad=["Bounced waves from two sides are hard to get right","Many rocks need close-up detail","Easy to be wrecked in the first minutes","The bay hides much of the open sea"],
 cost="High. The most rock, spray and wave work. Highest risk of slow frames."),
C=dict(name="Lone rock",lead="The lighthouse stands alone in the sea, with the main cliff far behind.",
 good=["You can sail right round the lighthouse","Beams can be seen from every side","Waves can explode over the rock","A free scan of a real lone lighthouse rock exists"],
 bad=["The cliff is about 620 m from the start, so a close pass comes late","Less wall to echo the sound","The rock is seen from all sides, so nothing can be hidden"],
 cost="Medium. Less rock in total, but the one rock must be excellent."))
T["openings"]=dict(
A=dict(name="The reveal",lead="We start low in a trough behind the boat. Then the sea lifts us, and the coast appears.",gb="Good: slow build of fear, no extra models, ends in the steering view. Bad: the wave must be timed exactly. Cost: low."),
B=dict(name="In the wheelhouse",lead="We start inside, warm and muffled, and look out at what is coming.",gb="Good: human, great sound, hides far detail. Bad: needs a full cabin, wet glass, wipers and a way out to the chase view. Cost: high."),
C=dict(name="From the sky",lead="We fall through moonlit cloud, pass the lighthouse and settle behind the boat.",gb="Good: shows the whole place. Bad: feels like a film, not like being there, and needs the most costly clouds. Cost: highest."))
T["sketch"]="These are quick sketches made in Blender, so you can judge the light, the mood and the framing. The boat, the rock and the water are stand-ins. They are not our final models. Spray, rain, mist and beams were painted on afterwards, and the beams are tilted down a little so they are easy to see. Sound can only start after you press a key, so each opening begins with the key press on the loading screen."
T["steer"]="This uses map A. Nothing on the screen tells you that you are in control. The boat simply starts to answer your hands."
T["subjects"]=[dict(id=a,name=b,lead=d) for a,b,d in [
 ("storm-waves","Storm waves at sea","Long, heavy hills of water with smaller waves on top. No two are the same size."),
 ("moonlight-water","Moonlight on rough water","A broken strip of bright points. It widens towards us and never has a clean edge."),
 ("breaking-crests","Breaking crests","The top tears first, then falls down the front."),
 ("foam-streaks","Foam streaks","Long thin lines that follow the wind, with lace between them."),
 ("waves-cliff","Waves hitting a cliff","A fast, tall sheet, then a slow fall, then water pouring back down the ledges."),
 ("wet-rock-night","Wet rock at night","Almost black, with small hard highlights where it is wet."),
 ("moonlit-clouds","Storm clouds lit by the moon","Bright edges near the moon and dark, heavy middles."),
 ("lighthouse-beam","A lighthouse beam in the air","Bright at the lamp and soft at the edges. It fades with distance."),
 ("trawler-heavy-sea","A trawler in heavy seas","The hull disappears behind waves. Water runs off the deck."),
 ("deck-lights-spray","Deck lights in spray","A warm bubble of light that ends quickly in the dark."),
 ("storm-seabirds","Seabirds in high wind","Stiff wings, long glides and very little flapping."),
 ("real-lighthouses","Real lighthouses to base ours on","Towers that stand low on a headland or alone on a rock.")]]
T["gap"]=[
 ["Trawler","Five free models found. All still exist","A model checked for hull, wheelhouse and separate parts","Rework B, C, D or E in Blender, or make our own","B to E: CC BY. A: Sketchfab Free Standard","Free. Many hours in Blender","A may not be allowed on a public page. Real sizes are unknown until we open the files"],
 ["Cliff","Three Poly Haven scans and one Moher drone scan","Rock 70 m high. The best scans are 7 to 11 m high","Stack scans, shape our own in Blender, or use Moher for the big form","CC0 or CC BY","Free. Heavy files","Repeats may show. Coastal cliffs 02 and 04 have no displacement map"],
 ["Lighthouse and lens","One storybook tower, one lens and one rock with a tower","A realistic tower with a full lamp room","Make our own from a real tower, or rework the free one","Ours, or CC BY","Free. Medium work","Low. The shape is simple"],
 ["Wheelhouse inside","Nothing","Console, wheel, screens, windows and wipers","Make it in Blender, or check which boats have an inside","Ours","Free. High work if you pick opening B","High for opening B, low for A and C"],
 ["Seabirds","A simple gull, a very simple gull and a still petrel scan","A detailed bird with good flight movement","Make and animate our own, using the scan for shape","Ours, or CC0 and CC BY","Free. Medium work","No good free storm bird was found"],
 ["Rock and metal textures","Nine Poly Haven sets checked","Wet hull paint, rope, net, deck, glass and seaweed","Poly Haven, ambientCG, or make them in Blender","CC0","Free","Low"],
 ["Skies and moon","Four night sky photos and NASA's moon map","A moving storm sky","Build the clouds ourselves. Use sky photos only for soft light","CC0. NASA: check the credit rule","Free. High graphics cost","Four tests needed in sitting 2"],
 ["Sounds","Titles of about 12 free recordings","Hull slams, water on deck, seabirds at night and a trawler in heavy sea","Layer other impacts, make some live, or record our own","CC0 so far","Free","Nobody has listened to them yet. No real trawler storm recording was found"],
 ["Animation","One moving gull","Birds, flags, ropes, nets and wipers","Blender, or movement from the wind in code","Ours","Free","Low"],
 ["Blender","5.3.1 works. I tested an RTX render and a glTF export","Nothing","None needed","Free software","Free","Large scans may fill the 6 GB card"],
 ["three.js","r188 is the newest version. The parts we need are in it","A ready storm ocean and lighthouse beams","Write our own, and learn from free MIT examples","MIT","Free","WebGPU is still changing, so we stay on r188"],
 ["Graphics card","RTX 4050 with 6 GB. About 1.1 GB is in use now","Speed to spare","Keep textures under 2 GB. Upscale to fill the wide screen","","Nothing","High. The guess is already near the limit"],
 ["Screens","A wide 3440 x 1440 Dell at 120 Hz, and a 2560 x 1440 laptop screen at 165 Hz","HDR is switched off","Switch it on only for tests","","Nothing","The laptop screen runs on the Intel graphics"],
 ["Ray tracing","None in the browser. Two proposals opened in October 2026","RTX hardware support on web pages","Screen reflections, baked light and Blender target pictures","","Nothing","Low. We do not depend on it"],
 ["Wave and wind facts","The brief's wave sizes","Lamp brightness, moon brightness and mist values with sources","Research before sitting 2","","Free","Medium. Wrong light values make night look like day"],
 ["Skills","Blender scripting, shaders and web graphics","A trained ear and a sculptor's eye","You judge sound and shape. The critic compares with photos","","Your time","I cannot hear sound, so your ears decide"]]
T["techlead"]="Ranked by how much they change what you see, hear or feel for their cost. The top five are the waves themselves, because nothing else looks right without them. Every cost is my guess for 1920 x 1080 on your RTX 4050, until we measure it. The ones marked Use add up to 16.2 ms. The limit is 16.6 ms, so treat that as too much."
D=os.path.dirname(os.path.abspath(__file__))
S=json.load(open(D+"/season.json",encoding="utf-8"))
s=json.dumps(T,ensure_ascii=False,indent=1)
for k,v in S.items(): s=s.replace('"'+k+'"',json.dumps(v,ensure_ascii=False))
open(D+"/board-text.json","w",encoding="utf-8").write(s)
