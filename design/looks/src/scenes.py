"""What each comparison picture is made of. One scene, one camera, one wave moment. Bearings in degrees, metres."""
import numpy as np
from lib import bearing
def crestphase(p,L): return 2*np.pi/L*(p[0]*.866+p[1]*.5)
# ---------- the test scene ----------
BOAT=dict(pos=(0,0),hdg=246)
SEA=dict(hs=5.,hs2=3.,t=11,trains=[dict(L=200,a=9.5,ph=1.75,lean=.35,wob=.35,spill=.3)])
CAM=dict(pos=-bearing(274)*95+np.array([0,0,11.5]),dir=(290,4.2),lens=24)
CLIFFCAM=dict(pos=np.array([75,20,12.]),dir=(347,5.),lens=24)
CLIFFBOAT=dict(pos=(28,125),hdg=292)
FX=[dict(k='bow',s=.70,d=.011),dict(k='cliff',n=12,H=28,d=.05)]
GEO={'main':dict(gust=0.),'gusta':dict(gust=.45),'gustb':dict(gust=1.),'cliff':dict(gust=0.,cam=CLIFFCAM,boat=CLIFFBOAT)}
BEAMAZ=101.; BEAM=dict(az=1.15,tilt=0.,down=8.5)
# ---------- skies ----------
def S(**k): return dict(dict(cover=.43,base=900.,top=1750.,off=(900.,300.),veil=.30,moon=1.,moonB=280,moonA=20,gap=4.5),**k)
SKY={'def':S(),'h10':S(moonA=10),'h25':S(moonA=25),'h45':S(moonA=45),'side':S(moonA=25,moonB=205),'behind':S(moonA=25,moonB=110),
 'south':S(moonB=255),
 'silver':S(cover=.34,veil=.55,gap=8.,patch=.12),'black':S(cover=.98,moon=.012,gap=0,amb=.0007,k=.018),'broken':S(cover=.60,patch=.34,k=.02,veil=.16,gap=5.,Lm=.015,scale=6400.),
 'gale':S(cover=.50,patch=.30,scale=3600.,veil=.18,gap=5.5),
 'squall':S(cover=.40,bk=.011,back=.0100,front=.0007,top_=.0010,side=(330,14),banks=[
   dict(r=2700,dr=800,sc=520.,off=300.,top=[(225,1250),(252,1080),(262,930),(271,640),(279,430),(287,300),(291,250),(360,0)],base=[(225,430),(252,440),(270,360),(287,260),(291,245),(360,0)])],
   rainwall=dict(b1=283.,lean=1.15,top=9.5,tau=3.2,lum=.0062,foot=.016)),
 'front':S(cover=.30,moon=.10,gap=0,veil=.9,glow=5.,Lm=.10,amb=.0030,bk=.010,back=.030,front=.0085,top_=.0060,side=(75,16),banks=[
   dict(r=3000,dr=850,sc=560.,off=0.,top=[(0,1150),(240,1050),(256,1250),(273,760),(288,900),(306,1250),(330,1100),(360,1150)],base=[(0,420),(240,400),(275,370),(308,430),(360,420)]),
   dict(r=6300,dr=1500,sc=1000.,off=700.,top=[(0,2300),(240,1500),(262,1750),(276,1950),(290,2350),(305,1900),(325,2300),(360,2300)],base=[(0,650),(360,650)]),
   dict(r=11500,dr=3000,sc=2100.,off=1500.,hard=3.,top=[(0,7000),(240,2600),(262,2900),(271,3600),(276,6000),(290,8200),(330,7000),(360,7000)],base=[(0,800),(360,800)])],
   rainwall=dict(b1=420.,lean=1.0,top=6.5,tau=1.6,lum=.0058,foot=.002)),
 'curtain':S(cover=.50,heavy=(-4900,-700,1100,1500,.9,263)),
 'halo':S(cover=.31,patch=.24,veil=.62,gap=4.6,gapd=.50,ring=1.5,glow=.33,scale=2900.,ds=430.,ds2=150.,w1=.55,edge=.19,top=1500.,k=.021,Lm=.019,amb=.0042)}
CURT={'curtain':dict(bearing=264,dist=4900,depth=600,width=800,ext=.0026,lum=.0085)}
FLASH={'glow':dict(p=np.array([*(bearing(268)[:2]*6200),1250.]),I=.36,reach=1300.),'strike':dict(p=np.array([*(bearing(266)[:2]*6800),950.]),I=.26,reach=900.,bolt=(266,6800.))}
# ---------- lighting renders needed: geometry -> list of layers ----------
LAYERS=[('main','boat'),('main','beam'),('main','moon:280:20'),('main','sky:def')]+[('main',f'moon:{b}:{a}') for b,a in((280,10),(280,25),(280,45),(205,25),(110,25))]+\
 [('main','sky:'+s) for s in('h10','h25','h45','side','behind','silver','black','broken','gale','squall','front','curtain')]+[('main','flash:glow'),('main','flash:strike')]+\
 [(g,l) for g in('gusta','gustb') for l in('boat','beam','moon:280:20','sky:def')]+[('cliff',l) for l in('boat','beam','moon:280:20','moon:255:20','sky:def','sky:south')]
# ---------- the pictures: light multipliers and weather. EV 0 change = normal ----------
def P(**k): return dict(dict(geo='main',sky='def',moon=1.,skyw=1.,boat=1.,beam=1.,vis=5.,rain=.35,ev=0.,look='plain'),**k)
PICS={'default':P(),
 'mood-a':P(sky='silver',moon=1.45,skyw=1.35,boat=.30,beam=.45),'mood-b':P(sky='black',moon=0.,skyw=.55,boat=.22,beam=3.0,beamcol=(1.,.91,.74)),
 'mood-c':P(sky='broken',moon=1.5,skyw=1.,boat=.55,beam=.8,contrast=1.6),'mood-d':P(moon=.38,skyw=.50,boat=4.0,beam=.55),
 'moonh-10':P(sky='h10'),'moonh-25':P(sky='h25'),'moonh-45':P(sky='h45'),
 'moond-front':P(sky='h25'),'moond-side':P(sky='side'),'moond-behind':P(sky='behind'),
 'cliffmoon-dec':P(geo='cliff',noshadow=1),'cliffmoon-south':P(geo='cliff',sky='south',noshadow=1),
 'ratio-moon':P(moon=1.6,skyw=1.5,boat=.30,beam=.35),'ratio-even':P(),'ratio-lamps':P(moon=.30,skyw=.45,boat=1.9,beam=2.2),
 'expo-minus1':P(ev=-1.),'expo-normal':P(),'expo-plus1':P(ev=1.),
 'real-a':P(look='doc'),'real-b':P(look='film'),'real-c':P(look='eye'),
 'storm-a':P(sky='gale',rain=.45),'storm-b':P(sky='squall',rain=.8,under=(283.,900.)),'storm-c':P(sky='front',rain=2.2,vis=2.8,rtype='steady'),
 'rain-a':P(rain=.8,rtype='drizzle',vis=2.5),'rain-b':P(rain=3.2,rtype='sheets',vis=1.6),'rain-c':P(sky='curtain',rain=0.,curt='curtain'),
 'mist-05':P(vis=.5),'mist-15':P(vis=1.5),'mist-50':P(vis=5.),
 'light-a':P(),'light-b':P(flash='glow'),'light-c':P(flash='strike'),
 'gust-a':P(geo='gusta',wind=.35),'gust-b':P(geo='gustb',wind=1.),'halo':P(sky='halo',halo=1,ev=-.05)}
IDS=[i for i in PICS if i!='default']
EV0=2.0
SKYGAIN=8.     # clouds light the sea 5 times more than the picture of them suggests (a cheat that stands in for a darkness-adapted eye)
BOATGAIN=1.8
def moonof(sky): s=SKY[sky]; return bearing(s['moonB'],s['moonA'])
