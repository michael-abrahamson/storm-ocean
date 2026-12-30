"""Sitting 2 final looks: five moments of one squall plus a close view, each lit in three ways. Bearings in degrees, metres."""
import numpy as np
from lib import bearing
BEAMAZ=101.; BEAM=dict(az=1.15,tilt=0.,down=8.5); EV0=2.0; SKYGAIN=8.; BOATGAIN=1.8
CAM=dict(pos=-bearing(274)*95+np.array([0,0,11.5]),dir=(290,4.2),lens=24)
def sea(ph,a,L,hs,t,**k): return dict(hs=hs,hs2=3.,t=t,trains=[dict(L=L,a=a,ph=ph,**dict(dict(lean=.35,wob=.35,spill=.3),**k))])
def bow(**k): return dict(k='bow',**k)
CL=dict(k='cliff',n=12,H=28,d=.05)
GEO={
 'm1':dict(gust=.15,sea=sea(1.35,5.5,190,3.8,11),boat=dict(pos=(0,0),hdg=246),fx=[bow(s=.55,n=.5),CL]),
 'm2':dict(gust=.5,sea=sea(1.75,8.2,200,4.6,31),boat=dict(pos=(0,0),hdg=246),fx=[bow(s=.75,n=.8),CL]),
 'm3':dict(gust=1.,sea=sea(.75,8.5,190,5.2,52),boat=dict(pos=(0,0),hdg=244),fx=[bow(s=1.0,n=1.2),CL]),
 'm4':dict(gust=1.,sea=sea(.80,12.0,185,5.4,71,lean=.5,spill=.75),boat=dict(pos=(0,0),hdg=243,pitch=3),fx=[bow(s=1.55,n=2.2,over=1),CL]),
 'm5':dict(gust=.35,sea=sea(1.2,7.6,205,4.6,95),boat=dict(pos=(0,0),hdg=250),fx=[bow(s=.6,n=.6),CL]),
 'm6':dict(gust=.15,sea=sea(1.35,5.5,190,3.8,11),boat=dict(pos=(0,0),hdg=246),fx=[bow(s=.55,n=.5),CL],cam=dict(rel=(21.,14.5,8.6),at=(-3.8,1.6,2.1),lens=35))}
def S(**k): return dict(dict(cover=.45,base=900.,top=1850.,off=(900.,300.),veil=.30,moon=1.,moonB=280,moonA=20,gap=4.5,patch=.26,k=.013),**k)
SKY={'calm':S(),
 'coming':S(cover=.44,bk=.011,back=.0100,front=.0007,top_=.0010,side=(330,14),banks=[
   dict(r=2700,dr=800,sc=520.,off=300.,top=[(225,1250),(252,1080),(262,930),(271,640),(279,430),(287,300),(291,250),(360,0)],base=[(225,430),(252,440),(270,360),(287,260),(291,245),(360,0)])],
   rainwall=dict(b1=284.,b0=263.,lean=.55,top=10.5,tau=6.5,lum=.0022,foot=.004,gap=.0125)),
 'over':S(cover=1.06,patch=.10,gap=0,moon=.02,veil=.9,top=2600.,base=600.,amb=.0085,k=.012),
 'worst':S(cover=1.06,patch=.12,gap=0,moon=.02,veil=.9,top=2800.,base=600.,amb=.0085,k=.012,off=(3300.,800.)),
 'after':S(cover=.42,off=(4100.,2300.),gap=5.5,patch=.30)}
CURT={}
FLASH={'strike':dict(p=np.array([*(bearing(268)[:2]*6500),950.]),I=.20,reach=1000.,bolt=(268,6500.))}
# ---------- the lamps. order: 2 gantry, 2 wheelhouse aft, 2 forward, mast, shaded deck lamp ----------
LAMPS=[((-9.35,2.2,6.75),(.55,-.15,-1)),((-9.35,-2.2,6.75),(.55,.15,-1)),((-.35,1.9,6.15),(-.75,.1,-1)),((-.35,-1.9,6.15),(-.75,-.1,-1)),((5.55,1.5,6.3),(1,.12,-.62)),((5.55,-1.5,6.3),(1,-.12,-.62)),((.55,0,9.2),(-.75,.12,-1)),((-1.62,1.15,3.42),(-.45,.12,-1))]
LOOKS={
 'look1':dict(kelvin=2700,col=(1.,.60,.27),watt=[190,190,190,190,150,150,170,40],size=.14,blend=.75,win=6.,nav=1.,beam=2.0),
 'look2':dict(kelvin=5500,col=(1.,.945,.875),watt=[330,330,330,330,260,260,380,60],size=.025,blend=.22,win=6.,nav=1.,beam=2.0),
 'look3':dict(kelvin=2700,col=(1.,.62,.29),watt=[0,0,0,0,0,0,0,120],size=.10,blend=.8,win=17.,nav=2.5,beam=3.5)}
def P(**k): return dict(dict(moon=.30,skyw=.45,boat=1.9,vis=1.5,rain=.35,ev=0.,look='eye'),**k)
MOM={1:P(geo='m1',sky='calm',vis=3.,rain=.30,wind=.15),2:P(geo='m2',sky='coming',vis=1.5,rain=.5,wind=.5,under=(283.,900.)),
 3:P(geo='m3',sky='over',vis=.7,rain=2.8,rtype='sheets',wind=1.),4:P(geo='m4',sky='worst',vis=.9,rain=2.4,rtype='sheets',wind=1.,flash='strike'),
 5:P(geo='m5',sky='after',vis=3.,rain=0.,wind=.35),6:P(geo='m6',sky='calm',vis=3.,rain=.30,wind=.15,ev=-.8)}
PICS={f'{l}-{m}':dict(p,lk=l,beam=LOOKS[l]['beam']) for l in LOOKS for m,p in MOM.items()}
IDS=list(PICS); LAYERS=[(p['geo'],x) for m,p in MOM.items() for x in ['boat:look1','boat:look2','boat:look3','beam','sky:'+p['sky']]+([] if m in(3,4) else ['moon:280:20'])+(['flash:strike'] if m==4 else [])]
def moonof(s): return bearing(SKY[s]['moonB'],SKY[s]['moonA'])
