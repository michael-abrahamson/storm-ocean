"""Every material on the board. size = metres covered by one tile. amp = metres of real displacement on the panel."""
def PH(id,name,size,**k): return dict(dict(id=id,name=name,size=size,src='ph',por=.0,amp=0.,zoom=1.),**k)
def AC(id,name,size,**k): return dict(PH(id,name,size,**k),src='ac',guess=True)
def OWN(id,name,**k): return dict(dict(id=id,name=name,size=None,src='own',por=0.,amp=0.,zoom=1.),**k)
S={
 'hull-paint':[AC('PaintedMetal006','Green paint, chipped to rust',1.5,por=.12,amp=.006),AC('PaintedMetal012','White paint, chipped to grey primer',1.5,por=.08,amp=.004),PH('blue_metal_plate','Blue painted steel plates',2.5,por=.08,amp=.004),PH('rusty_painted_metal','Red painted cargo container',2.2,por=.2,amp=.05)],
 'rust':[PH('rusty_metal_04','Rust with old pale paint left on it',2.,por=.5,amp=.006),PH('rust_coarse_01','Even orange-brown rust',2.2,por=.55,amp=.006),PH('green_metal_rust','Green paint with rust runs',1.,por=.1,amp=.002)],
 'deck':[AC('DiamondPlate008C','Large pattern steel tread plate',.45,por=0.,amp=.0),AC('DiamondPlate009','Small pattern dirty tread plate',.85,por=.25,amp=.0),PH('metal_plate_02','Worn steel plates',2.,por=.3,amp=.004),PH('weathered_planks','Weathered wood planks',2.,por=.7,amp=.02)],
 'tower-wall':[PH('worn_plaster_wall','White render falling off',1.8,por=.55,amp=.03),PH('white_plaster_rough_01','Rough stained plaster',1.,por=.55,amp=.01),PH('painted_plaster_wall','Smooth painted plaster',2.,por=.4,amp=.01)],
 'rock':[PH('dark_rock','Dark cracked rock in beds',2.42,por=.45,amp=.16,gain=4.,sat=.35,ors=True),PH('marble_cliff_05','Cliff face, tinted dark',20.,por=.5,amp=1.6,tint=(.27,.285,.27),sat=.5),PH('seaside_rock','Fine grained sea rock',2.,por=.55,amp=.14),PH('low_tide_rocks','Beach gravel',2.17,por=.5,amp=.05)],
 'cliff-top':[PH('aerial_grass_rock','Grass, moss and stones from above',15.,por=.4,amp=.3,sat=.62,tint=(.80,.80,.95)),PH('withered_grass','Dry winter grass',2.,por=.55,amp=.05,tint=(.70,.72,.66))],
 'rope':[AC('Rope001','Tan natural rope',.251,por=.6,amp=0.,geo='rope'),AC('Rope002','Steel wire rope',.251,por=.05,amp=0.,geo='rope')],
 'net':[AC('Net001A','Thin green twine net',.8,por=.35,amp=0.,geo='net',gain=2.4),AC('Net004A','Thick dark twine net',.72,por=.35,amp=0.,geo='net',gain=2.2)],
 'rubber':[AC('Rubber004','Dark grained rubber',.5,por=.1,amp=0.)],
 'glass':[OWN('own-glass','Wheelhouse window glass',geo='glass')],
 'brass':[OWN('own-brass','Old lamp brass',geo='brass')],
 'lens-glass':[OWN('own-lens-glass','Lighthouse lens glass',geo='lens')],
 'seaweed':[OWN('own-seaweed','Bladder wrack on wet rock',geo='weed',por=.3)],
 'plastic-float':[OWN('own-plastic-float','Orange plastic float',geo='float')],
 'primer':[OWN('own-primer','Red-brown anti-rust primer',geo='primer')],
 'bare-steel':[OWN('own-bare-steel','Scraped working steel with light rust',geo='steel')],
 'hull-mix':[OWN('own-hull-mix','Paint, rust, salt and water by masks',geo='mix')],
}
# wet: brightness kept when wet, wr: how smooth the water film is (research/facts-assets.json, starting values)
WET={'hull-paint':(.95,.07),'rust':(.62,.14),'deck':(.90,.10),'tower-wall':(.70,.28),'rock':(.60,.12),'cliff-top':(.62,.25),'rope':(.60,.36),'net':(.60,.36),'rubber':(.95,.12)}
for s_,l_ in S.items():
    for q_ in l_: q_['wet'],q_['wr']=WET.get(s_,(.95,.05))
for q_ in S['deck']:
    if q_['id']=='weathered_planks': q_.update(wet=.62,wr=.18,wetc=(1.2,.95,.75))
    if q_['id']=='DiamondPlate008C': q_['wet']=1.
S['rope'][1].update(wet=1.,wr=.12)
CLOSE=['hull-paint','deck','rope','net','rubber','glass']   # these also get a 4 times closer picture
JOBS={f'{s}-{"ABCD"[i]}' if s!='hull-mix' else s:(s,q) for s,l in S.items() for i,q in enumerate(l)}
