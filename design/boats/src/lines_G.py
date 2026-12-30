# Hull lines of boat G, metres. x forward from midships, z from the waterline. Uses numpy as np.
XA,XF=-12.,12.; HB=3.75; BUL=1.0; PZ=4.02; PX1=-1.2
def sheer(x):
    u=np.clip(x/12,-1,1); return 2.42+.42*max(0,-u)**2+2.6*max(0,u)**2.1
def xst(z): # raked, slightly curved stem
    return float(np.interp(z,[-3.4,-2.4,-1.6,-.8,0,1,2.2,3.6,5.2],[8.1,8.75,9.25,9.62,9.92,10.35,10.88,11.45,12.0]))
def xaf(z): return float(np.interp(z,[-1.,.0,1.,3.4],[-11.62,-11.72,-11.86,-12.05]))
def zb(t): # bottom of the skin along the boat (keel line)
    x=XA+t*(XF-XA); return float(np.interp(x,[-12,-11,-10,-9,-8,-7,-6,-4.5,-3,0,3,6,8,9.2,10.4,12],[-.42,-.50,-.62,-.84,-1.34,-1.80,-2.20,-2.60,-2.80,-2.90,-2.90,-2.86,-2.80,-2.74,-2.66,-2.6]))
def deckhalf(t):
    x=XA+t*(XF-XA); 
    if x<-3: d=np.clip((-11.3-x)/.7,0,1); return HB*(1-.09*((-3-x)/9)**2.)-.7*(1-float(np.sqrt(1-d*d)))
    if x<1.5: return HB
    q=(x-1.5)/(12-1.5); return HB*max(0,1-q**2.75)**.80
def hull(t,z):
    """point on the starboard-or-port half skin (y positive) at length t and height z"""
    x=XA+t*(XF-XA); zs=sheer(x); lo=zb(t); q=np.clip((z-lo)/(zs-lo),0,1); b=np.interp(x,[-12,-9,-6,-1,3,6,9,12],[3.6,3.9,5.4,7.8,6.4,3.6,1.95,1.4]); m=np.interp(x,[-12,-8,-5,-1,3,6,9,12],[.42,.44,.43,.41,.47,.67,1.06,1.45])
    S=(1-(1-q)**b)**m; y=deckhalf(t)*S; f=np.clip((t-.45)/.55,0,1)**1.5; g=np.clip(1-t/.25,0,1)
    X=xaf(z)+t*(12-(-12)) if t<.25 else x; X=x+g*(xaf(z)+12)+f*(xst(z)-12); return np.array([X,float(y),float(z)])
