"""What each storyboard frame shows. Bearings in degrees, metres, boat frame = back, port, up."""
import math
FRAMES={}
def f(id,lay='A',**k): FRAMES[id]=dict(lay=lay,**k)
def sea(ph=0,a=5.5,L=190,hs=6.,hs2=3.,t=0,**k):
    tr={x:k.pop(x) for x in list(k) if x in('boost','lean','q','spill','wob','var')}
    return dict(hs=hs,hs2=hs2,t=t,trains=[dict(L=L,a=a,ph=ph,**tr)],**k)
def crest0(bp,L): return 2*math.pi/L*(bp[0]*.866+bp[1]*.5)     # phase at the boat that puts a crest at 0,0
def chase(back,port,up,look,lens,**k): return dict(mode='chase',pos=(back,port,up),look=look,lens=lens,**k)
def world(pos,look,lens,**k): return dict(mode='world',pos=pos,look=look,lens=lens,**k)
def inside(pos,look,lens,**k): return dict(mode='in',pos=pos,look=look,lens=lens,**k)
def D(b,a): return dict(dir=(b,a))
def T(*p): return dict(boat=p)
def P(*p): return dict(at=p)
def B(x=0,y=0,h=290,**k): return dict(pos=(x,y),hdg=h,**k)
BROKEN=dict(cover=.42,thick=1.5,veil=.55,vis=1.,seed=1)
DARK=dict(cover=.62,thick=2.,veil=.6,vis=.55,seed=2)
HID=dict(cover=.85,thick=2.6,veil=.7,vis=.015,seed=3)
WORST=dict(cover=.72,thick=2.2,veil=.6,vis=.42,seed=4)
CLEARING=dict(cover=.26,thick=1.3,veil=.45,vis=1.1,seed=6)
big=dict(a=9.5,L=165,hs=5.,lean=.3)
bow=lambda s=.6,**k:dict(k='bow',s=s,**k); cl=lambda n=10,H=28,**k:dict(k='cliff',n=n,H=H,**k)
# opening A: one rising shot from the trough to the crest
f('a1',sea=sea(ph=2.75,t=0,**big),boat=B(h=268),cam=chase(66,5,1,T(0,11,8.5),40,clear=1.3),sky=DARK,beam=40,beamI=.0001,ev=2.2)
f('a2',sea=sea(ph=2.45,t=2,**big),boat=B(h=268),cam=chase(38,5,2.6,T(0,0,5.5),50),sky=DARK,beam=60,fx=[bow(.4)])
f('a3',sea=sea(ph=1.95,t=4.5,**big),boat=B(h=272),cam=chase(20,17,2.4,T(1,0,4.5),32),sky=DARK,beam=85,fx=[bow(.6)])
f('a4',sea=sea(ph=1.30,t=7,**big),boat=B(h=278),cam=chase(27,-4,-3,T(2,0,6),30),sky=BROKEN,beam=111,beamtilt=-1.,fx=[bow(.5)])
f('a5',sea=sea(ph=.70,t=9,**big),boat=B(h=284),cam=chase(30,-6,1,T(4,0,7),28,roll=-2),sky=BROKEN,beam=128,beamtilt=-1.,fx=[bow(.8)])
f('a6',sea=sea(ph=.22,t=11,**big),boat=B(h=290),cam=chase(34,-9,6.8,D(291,3.),33),sky=BROKEN,beam=62,fx=[bow(.7),cl(12,30)])
f('a7',sea=sea(ph=.12,t=13,**big),boat=B(h=290),cam=chase(46,-13,12.5,D(290,1.8),22),sky=BROKEN,beam=76,fx=[bow(.6),cl(14,32)])
f('a8',sea=sea(ph=-.55,t=16,**big),boat=B(h=292),cam=chase(46,-9,9.5,D(294,.5),30),sky=BROKEN,beam=95+90,fx=[bow(.9),cl(14,30)])
# opening B: one hand held shot inside
f('b1',sea=sea(ph=2.9,a=6.5,t=0),boat=B(h=290,wip=-20,drops=1.6),cam=inside((3.0,-.25,5.12),(4.6,.28,4.72),38),sky=DARK,beam=40,cab=4.,ev=2.2)
f('b2',sea=sea(ph=2.3,a=8,L=165,t=2),boat=B(h=282,wip=30,drops=1.4),cam=inside((.85,-1.0,5.5),(5,.25,5.05),20,roll=3),sky=DARK,beam=60,cab=7.,ev=2.2)
f('b3',sea=sea(ph=1.2,a=6.5,t=5),boat=B(h=286,wip=-34,drops=1.6),cam=inside((3.2,-.3,5.42),(5,-.42,5.42),30,roll=-3),sky=BROKEN,beam=70,cab=1.2,fx=[cl(10,30)])
f('b4',sea=sea(ph=.6,a=6.5,t=8),boat=B(h=290,wip=5,drops=1.5),cam=inside((1.3,1.5,5.45),(4.8,-.55,5.12),24,roll=2),sky=BROKEN,beam=117,beamtilt=-5.,cab=2.,beamI=.45)
f('b5',sea=sea(ph=.3,a=6.5,t=10),boat=B(h=300,wip=38,drops=1.4,roll=-7),cam=inside((2.3,.9,5.4),(5,1.35,5.35),28,roll=-6),sky=BROKEN,beam=150,cab=1.4,fx=[cl(8,26)])
f('b6',sea=sea(ph=1.0,a=9.5,L=165,t=12),boat=B(h=276,wip=-10,drops=1.3,pitch=5),cam=inside((1.9,0,5.42),(5,0,5.45),24),sky=BROKEN,beam=60,cab=1.4,fx=[bow(.7)])
f('b7',sea=sea(ph=-1.0,a=9.5,L=165,t=15),boat=B(h=258,wip=20,drops=1.3,pitch=-5),cam=inside((2.4,.1,5.5),(5,.1,5.1),24,roll=2),sky=BROKEN,beam=75,cab=1.4)
f('b8',sea=sea(ph=2.9,a=9.5,L=165,t=18),boat=B(h=262,wip=-38,drops=2.6,pitch=-9),cam=inside((3.1,.1,5.42),(5,.1,5.3),26,roll=-4),sky=BROKEN,beam=90,cab=1.6,fx=[bow(1.25,z=1.5,d=.2,wind=24,u0=.4)])
# opening C: from above the cloud down to the stern
CL=dict(base=430,top=800,cov=.52)
f('c1',sea=sea(ph=1,a=3.5,hs=8.5,wob=1.6,t=0),boat=B(),cam=world((-1150,430,960),D(281,4.2),21),sky=CLEARING,beam=30,cloud=CL,rain=0,fog=.5,ev=1.9)
f('c2',sea=sea(ph=1,a=3.5,hs=8.5,wob=1.6,t=2),boat=B(),cam=world((-1050,420,770),D(288,3),24),sky=CLEARING,beam=40,cloud=CL,rain=0,fog=.5,ev=2.2)
f('c3',sea=sea(foam=.65,ph=1,a=3.5,hs=8.5,wob=1.6,t=4),boat=B(),cam=world((-830,450,600),P(-350,160,20),32,roll=-6),sky=BROKEN,beam=18,cloud=dict(base=370,top=540,cov=.50,k=.05),rain=.2,fog=.7,haze=.16,ev=2.4,fx=[cl(16,30,rmax=1500)])
f('c4',sea=sea(foam=.65,ph=1,a=3.5,hs=8.5,wob=1.6,t=7),boat=B(),cam=world((-640,330,210),P(-280,140,20),30,roll=-4),sky=BROKEN,beam=58,rain=.4,haze=.14,ev=2.3,fx=[cl(16,34,rmax=1500)])
f('c5',sea=sea(ph=.8,a=3.5,hs=8.5,wob=1.6,t=10),boat=B(),cam=world((-432,243,60),P(-240,95,28),28,roll=3),sky=BROKEN,beam=150,rain=.5,haze=.10,ev=2.2,fx=[cl(8,30)])
f('c6',sea=sea(ph=.4,t=13),boat=B(),cam=world((-175,55,26),T(0,0,4),40,roll=5),sky=BROKEN,beam=125,rain=.6,ev=2.2,fx=[bow(.8)])
f('c7',sea=sea(ph=.1,t=16),boat=B(),cam=chase(10,40,13,T(2,0,4),28,roll=3),sky=BROKEN,beam=80,ev=2.1,fx=[bow(.8),cl(12,34)])
f('c8',sea=sea(ph=.0,t=19),boat=B(),cam=chase(46,16,10,D(292,1.5),24),sky=BROKEN,beam=64,fx=[bow(.6),cl(14,32)])
# steering
f('s1',sea=sea(ph=.2,a=2.6,hs=4.2,hs2=2.4,t=30,foam=.6),boat=B(h=304,roll=5),cam=chase(38,12,8.5,D(299,1.5),24),sky=CLEARING,beam=64,rain=.2,drift=.5,way=2.2,fx=[bow(.4),cl(12,24)])
f('s2',sea=sea(ph=2.9,a=7.5,L=150,t=60,var=.15),boat=B(h=262),cam=chase(48,10,9,T(20,0,6),35),sky=BROKEN,beam=40,fx=[bow(.6)])
f('s3',sea=sea(ph=2.35,a=6.2,L=235,t=90,boost=(1.75,-90,120,260),lean=.75,spill=.5,hs=5.),boat=B(h=246),cam=chase(104,-10,3,T(8,0,9),62),sky=BROKEN,beam=20,ev=2.2,fx=[bow(.5)])
f('s4',sea=sea(ph=3.6,a=8,L=150,t=120),boat=B(h=250,pitch=-13),cam=chase(-19,-25,4.2,T(4,0,3),32,roll=-3),sky=BROKEN,beam=140,ev=1.7,fx=[bow(1.6,d=.17,t=1.7,u0=.35),dict(k='deckwash',s=.35)])
f('s5',sea=sea(ph=.4,a=4,hs=5,t=150),boat=B(-160,292,h=282,roll=4),cam=chase(36,16,6,D(303,9),24),sky=BROKEN,beam=70,ev=2.4,fill=4.,fx=[cl(9,40,rmax=420,seed=5),bow(.6)])
f('s6',sea=sea(ph=.3,a=6.5,t=180),boat=B(h=290),cam=chase(40,10,9,D(293,2),28),sky=HID,beam=66,ev=2.5,haze=.13,fx=[bow(.8),cl(12,30)])
f('s7',sea=sea(ph=.55,a=9.5,L=175,hs=8.5,hs2=4,t=240,spill=.6),boat=B(h=262,roll=-9),cam=chase(34,-12,5,T(3,0,6),26,roll=-5),sky=WORST,beam=112,ev=2.3,rain=1.8,fog=2.6,foam=.10,drift=2.6,fx=[bow(1.35,d=.10,t=1.5),dict(k='deckwash'),cl(12,42)])
f('s8',sea=sea(ph=.0,a=4,hs=4.5,t=290,foam=.8),boat=B(h=284),cam=chase(56,-14,11,D(286,5.5),24),sky=CLEARING,beam=52,rain=0,fog=.7,drift=.4,fx=[cl(12,24)])
# four views from the same spot and height for each layout
for lay in 'ABC':
    for w,brg,bp,alt in(('n',0,(-20,86),4),('s',180,(-34,-120),1),('e',90,(80,14),2),('w',280,(-128,8),4)):
        f(f'v{lay.lower()}-{w}',lay,sea=sea(ph=crest0(bp,205),L=205,a=7.2,hs=7.5,hs2=4.5,t=40+dict(n=0,s=9,e=20,w=31)[w]),boat=B(*bp,h={'n':318,'s':215}.get(w,290)),cam=world((0,0,9),D(brg,alt),24,rel=1),sky=BROKEN,beam={'A':64,'B':38,'C':50}[lay],ev=dict(n=2.6,s=2.5,e=2.7,w=1.9)[w],fill=1.6 if w in 'nes' else 1.,foam=.05,fx=[cl(14,36),bow(.7)])
