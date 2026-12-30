"""Shared world layouts. Metres. x = east, y = north, z = up from mean sea level. Start point of the boat = (0,0).
Bearings are compass degrees. Invented coast; sizes follow the brief."""
import json,os
common=dict(
 moon=dict(bearing=280,altitude=20,note="Full moon setting in the west about 06:15 in late December at 51.6 N; still fully dark. Height is a sitting 2 choice."),
 wind=dict(fromBearing=240,speed=30), swell1=dict(fromBearing=240,Hs=12,period=13), swell2=dict(fromBearing=190,Hs=4,period=10),
 current=dict(towardsBearing=75,speed=0.7), boat=dict(length=24,beam=7.5,start=[0,0],headingBearing=290))
A=dict(id="A",name="Open cliff",
 cliffs=[dict(name="Main cliff",height=70,line=[[-1000,560],[-820,520],[-640,470],[-520,440],[-455,400],[-440,300],[-425,215],[-385,165],[-340,170],[-318,225],[-310,300],[-280,365],[-180,385],[-60,352],[60,372],[170,350],[300,385],[430,360],[560,400],[720,375],[860,420],[1000,400]],landSide="north")],
 spur=dict(note="Headland steps down from 70 m to a 25 m shelf at its tip, where the tower stands",tipHeight=25,fromY=330,toY=165),
 lighthouse=dict(pos=[-380,195],groundHeight=25,towerHeight=25,lampHeight=48),
 stacks=[],reefs=[dict(pos=[-395,105],r=22,top=-1)],
 depth=[dict(offCliff=0,depth=12),dict(offCliff=60,depth=28),dict(offCliff=150,depth=42),dict(offCliff=350,depth=60),dict(offCliff=900,depth=80)])
B=dict(id="B",name="Bay with sea stacks",
 cliffs=[dict(name="Bay cliff",height=70,line=[[-1000,430],[-800,400],[-620,370],[-520,300],[-440,190],[-385,95],[-335,75],[-300,110],[-305,200],[-290,310],[-230,410],[-120,470],[20,490],[160,470],[290,420],[370,330],[400,210],[395,90],[430,0],[500,-60],[600,-50],[760,20],[1000,60]],landSide="north")],
 spur=dict(note="West arm steps down to a 25 m shelf",tipHeight=25,fromY=220,toY=75),
 lighthouse=dict(pos=[-345,110],groundHeight=25,towerHeight=25,lampHeight=48),
 stacks=[dict(pos=[-120,190],r=20,height=48),dict(pos=[70,265],r=28,height=62),dict(pos=[205,130],r=16,height=36),dict(pos=[-30,345],r=13,height=24)],
 reefs=[dict(pos=[-60,120],r=18,top=-1),dict(pos=[150,235],r=24,top=0)],
 depth=[dict(offCliff=0,depth=8),dict(offCliff=60,depth=18),dict(offCliff=150,depth=28),dict(offCliff=350,depth=45),dict(offCliff=900,depth=75)])
C=dict(id="C",name="Lone rock",
 cliffs=[dict(name="Main cliff behind",height=70,line=[[-1000,700],[-820,660],[-640,675],[-450,630],[-250,650],[-50,615],[140,640],[330,600],[520,635],[720,605],[1000,650]],landSide="north")],
 rock=dict(pos=[-300,180],outline=[[-352,172],[-338,204],[-300,216],[-262,206],[-246,180],[-258,152],[-296,142],[-334,148]],height=20),
 lighthouse=dict(pos=[-300,182],groundHeight=20,towerHeight=25,lampHeight=43),
 stacks=[],reefs=[dict(pos=[-215,205],r=16,top=0),dict(pos=[-370,135],r=20,top=-1)],
 depth=[dict(offCliff=0,depth=12),dict(offCliff=100,depth=35),dict(offCliff=350,depth=52),dict(offCliff=650,depth=62),dict(offCliff=1200,depth=80)])
cams=[dict(n=1,name="Wide shot",pos=[230,-170,16],look=[-300,200,25]),dict(n=2,name="Boat deck",pos=[-3,1,6],look="boat heading"),dict(n=3,name="Water level",pos=[45,-35,2],look="boat"),
]
A["cameras"]=cams+[dict(n=4,name="Cliff base",pos=[-230,330,8],look=[-60,352,20]),dict(n=5,name="Looking up at lighthouse",pos=[-335,110,4],look=[-380,195,48])]
B["cameras"]=cams+[dict(n=4,name="Cliff base",pos=[-60,430,8],look=[60,480,25]),dict(n=5,name="Looking up at lighthouse",pos=[-290,45,4],look=[-345,110,48])]
C["cameras"]=cams+[dict(n=4,name="Rock base",pos=[-225,125,6],look=[-270,165,12]),dict(n=5,name="Looking up at lighthouse",pos=[-260,95,4],look=[-300,182,43])]
json.dump(dict(common=common,layouts=[A,B,C]),open(os.path.join(os.path.dirname(__file__),"layouts.json"),"w"),indent=1)
