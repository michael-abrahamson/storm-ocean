"""Material list shared by F and G."""
import bpy
import paint as P
from stand import TEX,kelvin
A=kelvin(2700)
def common(hull,bands,deckcol,roof,gear,trim=(.62,.60,.55),plates=1.):
    S=P.steel; T=TEX
    M=dict(hull=S('hull',hull,.56,1.5,.5,.36,plates,bands,dirt=.6,edge=1.),
     white=S('white paint',trim,.62,1.35,.35,.40,.22,dirt=.75,edge=1.3),deck=S('deck',deckcol,.62,0.,.5,.62,0,deck=True,dirt=.8),roof=S('roof paint',roof,.58,1.1,.4,.45),gear=S('gear paint',gear,.62,.0,.4,.45),green=S('winch paint',(.05,.13,.085),.68,.0,.3,.45),yellow=S('yellow paint',(.60,.33,.03),.55,0,.3,.42),grey=S('grey paint',(.20,.20,.19),.68,0,.3,.45),
     steel=S('bare steel',(.36,.35,.34),.5,0,.15,.34,metal=.9),redpaint=S('red paint',(.35,.035,.025),.35,0,.3,.4),anchor=S('anchor',(.045,.042,.04),.8,0,.2,.55),boot=S('black paint',(.02,.02,.02),.4,.6,.6,.45),
     wire=P.plain('wire',(.12,.105,.09),.5,.6),rubber=P.pic('rubber',T and 'Rubber004',1.2,(.55,.55,.55),.75,True),rope=P.pic('rope','Rope001',1.,(.75,.66,.5),.85,True),rope2=P.pic('rope blue','Rope001',1.,(.12,.28,.36),.8,True),
     net=P.pic('net','Net004A',1.,(.045,.20,.125),.8,True,2.5),net2=P.pic('net orange','Net001A',1.,(.52,.17,.035),.8,True,2.5),float=P.plain('float',(.62,.17,.03),.35),boxblue=P.plain('fish box blue',(.03,.10,.22),.42),boxgrey=P.plain('fish box white',(.50,.50,.47),.42),
     glass=P.glass(),brass=P.plain('bronze',(.42,.26,.10),.35,.9),wood=P.pic('wood','weathered_planks',.8,(.8,.75,.68),.7),
     bulb=P.bulb('lamp glass',A,26.),navred=P.bulb('port light',(1,.02,.01),14.),navgreen=P.bulb('starboard light',(.01,1,.30),9.),navwhite=P.bulb('white light',(1,.86,.66),22.),
     lino=P.plain('floor',(.05,.06,.055),.5),ceil=P.plain('ceiling',(.50,.46,.38),.6),panel=P.plain('console',(.16,.12,.08),.45),woodtrim=P.plain('varnished wood',(.17,.065,.022),.25),dash=P.plain('dash',(.035,.035,.035),.5),black=P.plain('black plastic',(.018,.018,.018),.38,wetd=.1),knob=P.plain('knobs',(.09,.09,.09),.3),seat=P.plain('seat',(.028,.024,.022),.42),paper=P.plain('chart',(.50,.47,.38),.8),mug=P.plain('mug',(.45,.43,.38),.25),redled2=P.plain('red knob',(.4,.02,.02),.3))
    M.update(radar=screen('radar',0),plotter=screen('plotter',1),sounder=screen('sounder',2),radio=screen('radio',3),redled=P.bulb('red led',(1,.05,.02),3.),greenled=P.bulb('green led',(.1,1,.3),2.),amberled=P.bulb('amber led',(1,.45,.08),3.),warmpanel=P.bulb('cabin light',A,2.2))
    return M
def screen(name,kind):
    """dim instrument pictures drawn with simple maths: radar, chart plotter, fish finder, radio"""
    import numpy as np; n=256; y,x=np.mgrid[0:n,0:n]/(n-1.); r=np.random.default_rng(kind+5); k=np.fft.fftfreq(n)*n; kk=np.hypot(*np.meshgrid(k,k)); kk[0,0]=1; ns=np.real(np.fft.ifft2(np.fft.fft2(r.normal(size=(n,n)))*kk**-1.9)); ns=(ns-ns.mean())/ns.std(); I=np.zeros((n,n,3))
    def put(m,c): I[:]=I*(1-m[...,None])+np.array(c)*m[...,None]
    ln=lambda d,w:np.clip(1.5-np.abs(d)/w,0,1)
    if kind==0:
        R=np.hypot(x-.42,y-.5); I[:]=(.002,.010,.012); ins=(R<.46)*1.
        for q in(.115,.23,.345,.46): put(ln(R-q,.003)*.6,(.02,.20,.12))
        an=np.arctan2(y-.5,x-.42); put(ins*np.clip((ns+2.2*(x-.55)-.6)*3,0,1)*(R>.2),(.75,.55,.03)); put(ins*np.clip((np.random.default_rng(2).random((n,n))-.93)*14,0,1)*np.exp(-(R/.12)**2),(.6,.45,.03)); put(ins*ln(y-.5,.003)*(x>.42),(.3,.5,.3)); put(ins*np.clip(1-((an-.9)%6.283)/.5,0,1)*.35,(.05,.35,.12))
        for i in range(9): put(((x>.88)&(x<.97)&(np.abs(y-.1-i*.1)<.018))*(.6),(.05,.30,.22))
    elif kind==1:
        d=ns+3.2*(x-.62); I[:]=(.012,.055,.10); put((d>-.9)*1.,(.02,.09,.14)); put((d>.1)*1.,(.04,.15,.19)); put((d>.9)*1.,(.30,.24,.09))
        for q in(-1.6,-.9,-.3,.1): put(ln(d-q,.03)*.5,(.005,.03,.06))
        tx=.12+.5*y+.05*np.sin(9*y); put(ln(x-tx,.004)*(y<.62),(.65,.05,.03)); put((np.hypot(x-.47,y-.62)<.02)*1.,(.8,.75,.6)); put((y>.93)*1.,(.02,.02,.02)); put((y>.945)*(y<.985)*(np.sin(x*150)>.1)*(x<.7),(.5,.5,.42))
    elif kind==2:
        b=.32+.07*np.sin(5*x+1)+.03*ns[128]; I[:]=(.003,.010,.045); put(np.clip((b-y)/.05,0,1)*np.exp(-np.clip(b-y,0,1)/.13),(.75,.16,.02)); put(ln(y-b,.010),(.8,.6,.08)); put(np.clip(ns-1.5,0,1)*(y>b+.05)*(y<.8),(.1,.45,.35)); put((y>.965)*1.,(.7,.3,.05)); put(np.clip(ns+.2-(1-y)*22,0,1),(.55,.35,.05))
    else:
        I[:]=(.10,.045,.006); put((y>.45)*(y<.80)*(np.floor(x*9)%1<1)*((np.abs((x*7)%1-.5)<.27)&(np.abs((y-.45)/.35-.5)<.42))*(x>.12)*(x<.72)*1.,(.012,.006,.002)); put((np.abs(y-.2)<.03)*(np.sin(x*120)>0)*(x<.8),(.012,.006,.002))
    im=bpy.data.images.new('screen '+name,n,n); P_=np.ones((n,n,4),np.float32); P_[...,:3]=np.where(I<.0031308,I*12.92,1.055*np.maximum(I,1e-6)**(1/2.4)-.055); im.pixels.foreach_set(P_.ravel()); im.pack(); t=P.NT('screen '+name); return t.done(t.n('Emission',{0:t.n('TexImage',{'Vector':t.n('UVMap').outputs[0]},image=im).outputs[0],1:.9}).outputs[0])
