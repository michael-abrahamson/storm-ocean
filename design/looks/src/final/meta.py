"""writes final.json (colours are real pixels of each look's own pictures) and checks the set"""
import os,json,numpy as np,OpenImageIO as oiio, scenes as SN
F='../../final/'; rd=lambda n:oiio.ImageBuf(F+n+'.jpg').get_pixels(oiio.UINT8)[...,:3].astype(float)
def pick(a,lo,hi):
    a=a.reshape(-1,3); y=a@[.2126,.7152,.0722]; l,h=np.percentile(y,[lo,hi]); g=a[(y>=l)&(y<=h)]; m=np.median(g,0); v=g[np.argmin(((g-m)**2).sum(1))]; return '#%02x%02x%02x'%tuple(int(q) for q in v)
def cols(l):
    a,b=rd(l+'-1'),rd(l+'-6'); lamp=b[20:58,395:490] if l=='look3' else b[165:250,530:555]
    lampc=pick(b[20:58,565:606],40,60) if l=='look3' else pick(b[170:260,610:735],40,60)
    return [pick(a[400:535,560:1000],8,20),pick(a[400:535,560:1000],93,97),lampc,pick(a[40:240,20:330],35,65),pick(b[130:215,275:360],60,90)]
MO={1:('Calm start','Broken heavy cloud, weak moon, light rain, clear to 3 km.'),2:('Squall coming','A dark shelf of cloud and a rain curtain close in from the left. The wind is rising.'),3:('Squall hits','Driving rain, 700 m visibility, the moon is gone.'),4:('Worst moment','The biggest wave. The bow climbs, spray blows over the boat, one far lightning strike glows through the rain.'),5:('Moon returns','The rain has passed. The moon lights the water again and the wet boat shines.'),6:('Close view','35 mm view from beside the aft deck, in calm start weather.')}
LK={'look1':dict(name='Amber deck',feeling='An old working boat. Warm, tired and safe against a black sea.',good='The boat is easy to find in every moment. The amber pool on the water is the strongest colour contrast.',bad='All the paint turns yellow, so the boat loses its own colours. In heavy rain the glow turns to brown haze.',cost='Eight lamps. Medium work for the graphics card.',
  add={1:'An amber pool lies on the water beside the hull.',2:'The amber pool stands out as the left side goes dark.',3:'The lamps turn the rain round the boat amber.',4:'The spray over the bow glows amber.',5:'Amber on the hull, cold moon glitter behind it.',6:'Warm light on the deck, net drum and nearby water.'}),
 'look2':dict(name='White work lights',feeling='A modern boat at work. Hard, clear and exposed.',good='Shows the most detail: wet steel, net, rails, foam and rain. Paint keeps its true colours.',bad='White lamps, white foam and white moon look alike, so there is little colour. Rain and spray wash out the wheelhouse in the squall.',cost='Eight lamps with sharp shadows. The heaviest of the three.',
  add={1:'White light on the water close to the hull. Only the windows are warm.',2:'White foam stands out hard against the dark squall.',3:'The lamps turn the rain round the boat white.',4:'The spray over the bow is lit bright white.',5:'White deck light and moon glitter look close in colour.',6:'Sharp shadows, bright wet surfaces, green net and warm windows.'}),
 'look3':dict(name='Lantern in the dark',feeling='Small and alone. The lighthouse is the only strong thing out there.',good='The most night-like. The lighthouse beam leads the eye and the windows feel lived in.',bad='Most of the deck is hidden. The boat is hard to read in the squall. The green light is on the far side and cannot be seen from this camera.',cost='One deck lamp, the windows and the small lights. The lightest of the three.',
  add={1:'Warm windows and a red side light. The beam is the strongest light.',2:'The boat is a small warm spot under the dark squall.',3:'Only the windows and one lamp show through the rain.',4:'The boat is nearly lost against the wave.',5:'The hull stays dark against moon glitter.',6:'One pool of light by the door. The rest of the deck is dark.'})}
REC='Amber deck. It keeps the boat readable in all five moments and gives the clearest contrast with the black sea. Use the stronger lighthouse beam from Lantern in the dark with it. That mix has not been drawn yet.'
if __name__=='__main__':
    out=[]
    for l,d in LK.items():
        q=SN.LOOKS[l]; fr=[]
        for m,(t,s) in MO.items():
            p=SN.PICS[f'{l}-{m}']; st=SN.SKY[p['sky']]; sea=SN.GEO[p['geo']]['sea']
            fr.append(dict(id=f'{l}-{m}',moment=t,seen=s+' '+d['add'][m],settings=dict(visibilityKm=p['vis'],moonBearing=280,moonHeight=20,moonStrength=round(p['moon']*st['moon'],3),lampKelvin=q['kelvin'],lampMix=p['boat'],lampPower=q['watt'],beam=p['beam'],rain=p['rain'],gust=SN.GEO[p['geo']]['gust'],mainWaveHeightM=2*sea['trains'][0]['a'],lightning=p.get('flash') is not None,exposureShift=p['ev'],lensMm=35 if m==6 else 24)))
        out.append(dict(id=l,name=d['name'],feeling=d['feeling'],seen=' '.join([{'look1':'Warm 2700 K lamps on the wheelhouse, deck and mast.','look2':'White 5500 K LED floodlights on the wheelhouse, deck and mast, with warm windows.','look3':'Bright warm windows, one shaded 2700 K deck lamp and the red side light.'}[l]]),good=d['good'],bad=d['bad'],cost=d['cost'],colours=cols(l),frames=fr))
    json.dump(dict(looks=out,recommendation=REC),open(F+'final.json','w',encoding='utf8'),indent=1)
    J=json.load(open(F+'final.json',encoding='utf8')); ids=sorted(f['id'] for l in J['looks'] for f in l['frames']); fs=sorted(f[:-4] for f in os.listdir(F) if f.endswith('.jpg')); assert ids==fs and len(fs)==18
    for f in fs: s=oiio.ImageBuf(F+f+'.jpg').spec(); assert (s.width,s.height)==(1290,540),f
    R=os.environ['LOOKTMP']+'/full/'
    for m in range(1,7): z=[np.load(f'{R}L-m{m}-boat_look{k}.npz')['z'] for k in(1,2,3)]; assert np.array_equal(z[0],z[1],equal_nan=True) and np.array_equal(z[0],z[2],equal_nan=True),m
    t=open(F+'final.json',encoding='utf8').read(); assert '\u2014' not in t and '\\u2014' not in t
    print('PASS'); [print(l['id'],l['colours']) for l in J['looks']]
