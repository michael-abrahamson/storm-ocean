"""Puts "How it looks now" at the top of design/board/index.html. Run last, and again whenever design/final-image changes."""
import os,shutil,html,re
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));O=R+"/design/board"
e=lambda s:html.escape(str(s),quote=True)
LIVE="https://michael-abrahamson.github.io/storm-ocean/"
os.makedirs(O+"/now",exist_ok=True)
def put(f):shutil.copy(f"{R}/design/final-image/{f}",f"{O}/now/{f}");return "now/"+f
def pic(f,alt,cap,cls=""):return f'<figure class="view"><button class="pic {cls}" type="button" data-grp="now" data-cap="{e(cap)}" aria-label="Enlarge: {e(alt)}"><img src="{put(f)}" alt="{e(alt)}" loading="lazy" decoding="async"></button><figcaption>{e(cap)}</figcaption></figure>'
views=[("00-thunderstorm.jpg","The trawler in very heavy rain with a lightning strike behind her","The opening: a thunderstorm, very heavy rain and drops on the camera."),
("00-sky-opens.jpg","The sky clears behind the boat and the lighthouse shows","After 40 seconds the rain gets thinner and the clouds slowly open."),
("01-calm-start.jpg","Trawler, cliff and lighthouse under a full moon","The calm after it: full moon, long swell, the lighthouse on its headland."),
("03-chase-moon.jpg","Seen from behind the boat, moonlight on the waves","Behind the boat, with the moon on the water."),
("04-chase-rain.jpg","Seen from behind the boat in the rain","The same view in the squall."),
("05-wheelhouse.jpg","Inside the wheelhouse, screens and wet windows","In the wheelhouse: working wipers, chart and radar."),
("08-deck-rain.jpg","On deck, looking at the bow and the lighthouse","On deck, looking over the bow."),
("06-from-the-sea.jpg","The boat from the side in a lighthouse beam","From the sea, as a beam passes behind the boat.")]
facts=["Real wave maths on the graphics card, and a boat that floats by its own weight and shape.","Our own boat, cliff, lighthouse and birds.","Waves, foam, spray, rain, clouds, mist, lamps and moon shadows.","Sound made for headphones: sea, wind, rigging, engine, hull, cliff, birds and thunder.","Your own slider values are the start values."]
left=["Your ears: does the sound feel right with headphones?","Boat lamps light the hull and sea a little less than in the approved pictures.","The far lighthouse beam is softer than in the approved pictures."]
li=lambda a:"".join(f"<li>{e(x)}</li>" for x in a)
sec=f'''<section class="band sea" id="now"><h2>How it looks now</h2><p>These pictures come straight from the running scene, 30 December 2026. It is nearly the final version. Press a picture to enlarge it.</p><p><a href="{LIVE}">Open the storm</a> in Chrome or Edge on a computer with a good graphics card.</p>
<div class="views">{"".join(pic(*v) for v in views)}</div>
<h3 style="margin-top:44px">Lightning beside real photos</h3><p>Ours on the left, real photos on the right.</p>{pic("lightning-photos.png","Our lightning on the left, real lightning over the sea on the right","Photos: Magica, CC BY 3.0; Vanni Lazzari, CC BY-SA 4.0. Cropped.","whole")}
<h3 style="margin-top:44px">Beside the pictures you approved</h3><p>Ours on the left, the approved ones on the right. Made before your own slider values, so ours is darker now.</p>{pic("beside-targets.png","Our scene on the left, the approved pictures on the right","Calm start above, squall below.","whole")}
<h3 style="margin-top:44px">More real photos</h3><p>Ours on the left, real photos on the right. Also made before your own slider values.</p>{pic("beside-photos.png","Our scene on the left, real photos on the right","Photos: Janus Y, public domain; U.S. Navy (USS Cole), public domain; Vyacheslav Argenberg, CC BY 4.0. Cropped.","whole")}
<div class="cols"><div><h3>What is in it</h3><ul>{li(facts)}</ul></div><div><h3>What is left</h3><ul>{li(left)}</ul></div></div></section>'''
P=open(O+"/index.html",encoding="utf-8").read()
P=re.sub(r'<section class="band sea" id="now">.*?</section>',"",P,flags=re.S).replace('<a href="#now">Now</a>',"")
P=re.sub(r"<header>.*?</header>",lambda m:f'<header><img src="now/01-calm-start.jpg" alt="The trawler, cliff and lighthouse under a full moon"><div class="band"><h1>Storm ocean design board</h1><p class="lead">First how the storm looks now, then every choice that led to it.</p></div></header>',P,flags=re.S)
P,n=re.subn(r'(<nav aria-label="Sections">)(.*?</nav>)',lambda m:m[1]+'<a href="#now">Now</a>'+m[2],P,count=1,flags=re.S);assert n==1
i=P.index('<section class="band sea" id="sound"');P=P[:i]+sec+P[i:]
css=".pic.whole img{aspect-ratio:auto;height:auto;object-fit:contain}"
if css not in P:P=P.replace("</style>",css+"</style>",1)
open(O+"/index.html","w",encoding="utf-8").write(P)
