"""Draws design/maps/map-X.svg (top-down) and side-X.svg from layouts.json. True scale: 1 unit = 1 metre."""
import json,math,os,random
D=os.path.dirname(os.path.abspath(__file__)); J=json.load(open(D+"/layouts.json")); C=J["common"]
os.makedirs(D+"/maps",exist_ok=True)
INK="#e9ece8";DIM="#a9b3b1";RED="#ff7a5c";MOON="#fff7d6";LAND="#3b3a33";EDGE="#8d8873"
def vec(b): return math.sin(math.radians(b)),math.cos(math.radians(b))
def P(x,y): return f"{x:.0f},{-y:.0f}"
def text(x,y,s,size=27,fill=INK,a="start",w=500): return f'<text x="{x:.0f}" y="{-y:.0f}" font-size="{size}" fill="{fill}" text-anchor="{a}" font-weight="{w}" paint-order="stroke" stroke="#0a1112" stroke-width="7" stroke-linejoin="round">{s}</text>'
def rough(line,seed,amp=7,step=16):
    r=random.Random(seed);out=[]
    for (x0,y0),(x1,y1) in zip(line,line[1:]):
        n=max(1,int(math.hypot(x1-x0,y1-y0)/step))
        for i in range(n):
            t=i/n;out.append((x0+(x1-x0)*t+(r.uniform(-amp,amp) if i else 0),y0+(y1-y0)*t+(r.uniform(-amp,amp) if i else 0)))
    out.append(tuple(line[-1]));return out
def arrow(x,y,towards,L,col,w=5,dash=""):
    dx,dy=vec(towards);x2,y2=x+dx*L,y+dy*L;h=[]
    for s in(150,-150):
        a,b=vec(towards+s);h.append(P(x2+a*24,y2+b*24))
    return f'<path d="M{P(x,y)} L{P(x2,y2)} M{h[0]} L{P(x2,y2)} L{h[1]}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {dash}/>'
def boat(s=1): return f'<path d="M0,{-12*s} C{4*s},{-7*s} {3.8*s},{6*s} {3.2*s},{12*s} L{-3.2*s},{12*s} C{-3.8*s},{6*s} {-4*s},{-7*s} 0,{-12*s}Z" fill="{RED}" stroke="{INK}" stroke-width="1.5"/>'
for L in J["layouts"]:
    k=L["id"];coast=rough(L["cliffs"][0]["line"],k);lx,ly=L["lighthouse"]["pos"]
    land="M"+" L".join(P(*p) for p in coast)+f" L1000,-860 L-1000,-860Z"
    s=[f'<svg viewBox="-1000 -800 2000 1300" role="img" aria-label="Top-down map of layout {k}, {L["name"]}" xmlns="http://www.w3.org/2000/svg" font-family="Barlow,Arial,sans-serif">',
       f'<clipPath id="c{k}"><rect x="-1000" y="-800" width="2000" height="1300"/></clipPath><g clip-path="url(#c{k})"><rect x="-1000" y="-800" width="2000" height="1300" fill="#0b1719"/>']
    line="M"+" L".join(P(*p) for p in coast)
    # depth bands: strokes round the coast, widest first
    cols=["#10252a","#17343a","#20474d"]
    bands=[d for d in L["depth"] if 0<d["offCliff"]<800][::-1][:3]
    rock=L.get("rock")
    for d,c in zip(bands,cols):
        s.append(f'<path d="{line}" fill="none" stroke="{c}" stroke-width="{2*d["offCliff"]}" stroke-linejoin="round" stroke-linecap="square"/>')
        if rock: s.append(f'<circle cx="{lx}" cy="{-ly}" r="{40+d["offCliff"]*.55:.0f}" fill="{c}"/>')
    for g in range(-1000,1001,250): s.append(f'<path d="M{g},-800 V500 M-1000,{g} H1000" stroke="#ffffff" stroke-opacity=".06" stroke-width="2"/>')
    # beams
    for b in(20,110,200,290):
        a1,b1=vec(b-1.6);a2,b2=vec(b+1.6);s.append(f'<path d="M{P(lx,ly)} L{P(lx+a1*900,ly+b1*900)} L{P(lx+a2*900,ly+b2*900)}Z" fill="{MOON}" opacity=".13"/>')
    s.append(f'<path d="{land}" fill="{LAND}" stroke="{EDGE}" stroke-width="7"/>')
    s.append(f'<path d="{line}" transform="translate(0,-14)" fill="none" stroke="{EDGE}" stroke-width="16" stroke-dasharray="3 9" opacity=".6"/>')
    if rock:
        o=rough(rock["outline"]+[rock["outline"][0]],k+"r",3,9);s.append(f'<path d="M{" L".join(P(*p) for p in o)}Z" fill="{LAND}" stroke="{EDGE}" stroke-width="6"/>')
    for i,t in enumerate(L["stacks"]):
        x,y=t["pos"];n=11;r=random.Random(i);pts=[P(x+t["r"]*r.uniform(.8,1.15)*math.cos(6.283*j/n),y+t["r"]*r.uniform(.8,1.15)*math.sin(6.283*j/n)) for j in range(n)]
        s.append(f'<path d="M{" L".join(pts)}Z" fill="{LAND}" stroke="{EDGE}" stroke-width="5"/>');s.append(text(x+t["r"]+9,y-8,f'{t["height"]} m',24,DIM))
    for t in L["reefs"]:
        x,y=t["pos"];s.append(f'<circle cx="{x}" cy="{-y}" r="{t["r"]}" fill="none" stroke="{INK}" stroke-width="3" stroke-dasharray="4 7"/><path d="M{x-9},{-y} h18 M{x},{-y-9} v18" stroke="{INK}" stroke-width="3"/>')
    x,y=L["reefs"][0]["pos"];s.append(text(x-L["reefs"][0]["r"]-8,y-12,"reef",24,DIM,"end"))
    s.append(f'<circle cx="{lx}" cy="{-ly}" r="13" fill="{MOON}" stroke="{RED}" stroke-width="6"/>')
    s.append(text(lx-30,ly+8 if k!="C" else ly+48,f'Lighthouse, lamp {L["lighthouse"]["lampHeight"]} m up',27,INK,"end",600))
    # boat and distance
    dist=math.hypot(lx,ly);s.append(f'<path d="M0,0 L{P(lx,ly)}" stroke="{RED}" stroke-width="3" stroke-dasharray="12 10"/>')
    s.append(text(lx*.42,ly*.42-46,f'{dist:.0f} m',27,RED,"end",600))
    s.append(f'<g transform="rotate({C["boat"]["headingBearing"]})">{boat(2.4)}</g>');s.append(text(34,-34,"Start (boat drawn 2.4x)",25,INK))
    # wind, waves, moon, current
    ux,uy=vec(240);tx,ty=vec(60)
    for j in range(3):
        cx,cy=-800+tx*j*242,-330+ty*j*242;px,py=uy,-ux
        s.append(f'<path d="M{P(cx-px*105,cy-py*105)} Q{P(cx+tx*24,cy+ty*24)} {P(cx+px*105,cy+py*105)}" fill="none" stroke="{INK}" stroke-width="5" opacity=".75"/>')
    s.append(arrow(-880,-376,60,400,INK,6));s.append(text(-960,-455,"Wind and main waves, 12 m high, 240 m apart",27,INK,"start",600))
    for d in L["depth"][1:-1]:
        if d["offCliff"]<(500 if k!="C" else 700): s.append(text(850,430-d["offCliff"]-0 if k=="A" else (0-d["offCliff"] if k=="B" else 640-d["offCliff"]),f'{d["depth"]} m deep',24,"#a8cfd2","middle"))
    s.append(arrow(60,-420,10,170,DIM,5));s.append(text(100,-400,"Second swell, 4 m",26,DIM))
    s.append(arrow(560,-300,75,170,"#8fb9bd",4,'stroke-dasharray="14 12"'));s.append(text(560,-345,"Current, 0.7 m/s",26,"#8fb9bd"))
    s.append(f'<circle cx="-930" cy="-70" r="24" fill="{MOON}"/>');s.append(arrow(-890,62,100,110,MOON,4));s.append(text(-968,5,"Moon, low in the west",26,MOON))
    # cameras
    for c in L["cameras"]:
        x,y=c["pos"][:2]
        if c["n"]==2: x,y=-26,28
        if c["n"]==3: x,y=70,-58+60
        s.append(f'<circle cx="{x}" cy="{-y}" r="19" fill="#0a1112" stroke="{INK}" stroke-width="3"/><text x="{x}" y="{-y+9}" font-size="26" text-anchor="middle" fill="{INK}" font-weight="700">{c["n"]}</text>')
    ty0=720;s.append(text(0,ty0,f'{L["cliffs"][0]["name"]}, 70 m high',29,INK,"middle",600))
    s.append(f'<path d="M690,440 h250 M690,428 v24 M940,428 v24" stroke="{INK}" stroke-width="4"/>');s.append(text(815,-420+0,"250 m",26,INK,"middle"))
    s.append(f'<path d="M930,-690 v-70 m-14,22 l14,-24 l14,24" stroke="{INK}" stroke-width="5" fill="none"/>');s.append(text(930,650,"N",30,INK,"middle",700))
    s.append("</g></svg>");open(f"{D}/maps/map-{k}.svg","w",encoding="utf-8").write("\n".join(s))
    # side view: looking west. horizontal = north-south metres
    x0,x1,zt,zb=-300,760,125,-92
    def T(x,z,t,size=17,fill=INK,a="start",w=500): return text(x,z,t,size,fill,a,w).replace('stroke-width="7"','stroke-width="4"')
    q=[f'<svg viewBox="{x0} {-zt} {x1-x0} {zt-zb}" role="img" aria-label="Side view of layout {k} to scale, looking west" xmlns="http://www.w3.org/2000/svg" font-family="Barlow,Arial,sans-serif"><rect x="{x0}" y="{-zt}" width="{x1-x0}" height="{zt-zb}" fill="#0a1112"/>']
    cy=[p for p in L["cliffs"][0]["line"]];face=next(a[1]+(b[1]-a[1])*(0-a[0])/(b[0]-a[0]) for a,b in zip(cy,cy[1:]) if a[0]<=0<b[0])
    wave=lambda y:6*math.sin(2*math.pi*y/528+.9)+1.4*math.sin(2*math.pi*y/61)+.7*math.sin(2*math.pi*y/23)
    # headland / rock behind
    if k=="C": o=[(142,-14),(147,4),(156,12),(163,19),(200,20),(207,11),(214,5),(219,-14)]
    else:
        t=L["spur"];o=[(t["toY"]-6,-15),(t["toY"],5),(t["toY"]+6,22),(t["toY"]+14,25),(ly+28,25),(ly+40,36),(ly+62,41),(t["fromY"]-18,63),(t["fromY"],70),(face+20,70),(face+20,-15)]
    q.append(f'<path d="M{" L".join(P(*p) for p in o)}Z" fill="#2b2b27" stroke="{EDGE}" stroke-width="1.5"/>')
    g=L["lighthouse"]["groundHeight"];q.append(f'<path d="M{ly-3.6},{-g} L{ly-2.3},{-g-20} h-1.2 v-1.4 h7 v1.4 h-1.2 L{ly+3.6},{-g}Z" fill="{INK}"/><rect x="{ly-1.8}" y="{-g-24}" width="3.6" height="3.4" fill="{MOON}"/><path d="M{ly-2.2},{-g-24} L{ly},{-g-26} L{ly+2.2},{-g-24}Z" fill="{INK}"/>')
    for t in L["stacks"]:
        y=t["pos"][1];r=t["r"];h=t["height"];q.append(f'<path d="M{y-r*1.15},14 L{y-r},{-h*.4} L{y-r*.72},{-h*.9} L{y-r*.2},{-h} L{y+r*.5},{-h*.95} L{y+r*.85},{-h*.5} L{y+r*1.15},14Z" fill="#33322c" stroke="{EDGE}" stroke-width="1.2"/>')
    rr=random.Random(k);f=[(face+rr.uniform(-5,4)-(8 if z<8 else 0),z) for z in range(-18,71,8)]
    q.append(f'<path d="M{" L".join(P(*p) for p in f)} L{P(face+2,70)} L{P(x1,72)} L{P(x1,zb)} L{P(face-8,zb)}Z" fill="{LAND}" stroke="{EDGE}" stroke-width="2"/>')
    dep=L["depth"];bed=[(face-d["offCliff"],-d["depth"]) for d in dep];bed=[(x,z) for x,z in bed if x>x0-700];bed.sort()
    w=[(y,wave(y)) for y in range(x0,int(face)-4,4)]
    q.append(f'<path d="M{" L".join(f"{y},{-z:.1f}" for y,z in w)} L{face-6:.0f},{dep[0]["depth"]} {" ".join(f"L{x:.0f},{-z}" for x,z in bed[::-1])} Z" fill="#1b4148" fill-opacity=".8" stroke="{INK}" stroke-width="1.6"/>')
    q.append(f'<path d="M{" L".join(f"{x:.0f},{-z}" for x,z in bed)} L{face-6:.0f},{-zb} L{x0},{-zb}Z" fill="#26251f"/>')
    q.append(f'<path d="M{x0},0 H{face-6:.0f}" stroke="{INK}" stroke-width=".8" stroke-dasharray="5 6" opacity=".6"/>')
    z=wave(0);q.append(f'<g transform="translate(0,{-z:.1f}) rotate(-3)"><path d="M-12,-3.2 L12,-5.6 L9.5,2.6 L-11,2.6Z" fill="{RED}"/><path d="M-3,-3.8 v-5 h7 v4.4Z" fill="{INK}"/><path d="M0,-8 v-8" stroke="{INK}" stroke-width=".9"/></g>')
    q.append(T(0,27,"Trawler, 24 m",17,RED,"middle",600))
    q.append(T(ly-8 if k!="C" else ly,L["lighthouse"]["lampHeight"]+15,f'Lamp {L["lighthouse"]["lampHeight"]} m',17,INK,"middle",600))
    q.append(T(min(face+16,x1-150),84,"Cliff 70 m",17,INK,"start",600))
    # rogue wave height bar
    q.append(f'<path d="M-235,-10 V10 M-241,-10 h12 M-241,10 h12" stroke="{INK}" stroke-width="2"/>');q.append(T(-224,16,"Largest wave, 20 m",16,INK))
    dd=[d for d in dep if d["offCliff"]<=face+200]
    for d in dd[1:]:
        x=face-d["offCliff"]
        if x0+20<x<face-100: q.append(T(x,-d["depth"]+5,f'{d["depth"]} m deep',15,"#a8cfd2","middle"))
    q.append(f'<path d="M620,-104 h100 m0,-5 v10 M620,-109 v10" stroke="{INK}" stroke-width="1.6"/>');q.append(T(670,109,"100 m",15,INK,"middle"))
    q.append(T(x0+10,108,"South, open sea",15,DIM));q.append("</svg>");open(f"{D}/maps/side-{k}.svg","w",encoding="utf-8").write("\n".join(q))
    ang=math.degrees(math.atan2(L["lighthouse"]["lampHeight"]-6,dist));print(k,"boat-lamp",round(dist),"angle to deck",round(ang,1),"cliff face at x=0:",round(face))
# wave facts
g=9.81;w=2*math.pi/13
for h in(12,28,42,60,1e4):
    kk=w*w/g
    for _ in range(200): kk=.5*kk+.5*w*w/(g*math.tanh(kk*h))
    print("depth",h,"wavelength",round(2*math.pi/kk),"speed",round(w/kk,1))
