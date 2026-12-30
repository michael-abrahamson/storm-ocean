"""Three 10-minute storm plans. Designed curves, not measurements. Writes storm.json (one value each 5 s)."""
import json,math,random,os
N=121
def sm(a,b,x): x=max(0,min(1,(x-a)/(b-a)));return x*x*(3-2*x)
def bump(t,c,w): return math.exp(-((t-c)/w)**2)
def noise(seed,step):
    r=random.Random(seed);v=[r.uniform(-1,1) for _ in range(400)]
    def f(t): x=t/step;i=int(x);u=x-i;u=u*u*(3-2*u);return v[i]*(1-u)+v[i+1]*u
    return f
def squall(t,t0,L,rise=.35): return sm(t0,t0+rise,t)*(1-sm(t0+L-.6,t0+L,t))
def make(k):
    n1,n2,n3=noise(k+"g",.28),noise(k+"c",.5),noise(k+"r",.35);o=[]
    for i in range(N):
        t=i/12
        if k=="A":
            env=sm(.5,7,t)*(1-.55*sm(8,9.8,t));mean=23+8*env;gust=mean+3.5+4*max(0,n1(t))*(.6+env)
            showers=bump(t,2.6,.3)*7+bump(t,4.6,.35)*10+bump(t,7,.75)*18+bump(t,8.9,.25)*4
            rain=max(0,showers*(1+.25*n3(t)));cloud=min(1,.55+.18*n2(t)+.3*bump(t,7,.8)+.02*showers)
        elif k=="B":
            q=max(squall(t,1.6,1.1),squall(t,4,1.2),1.15*squall(t,6.4,1.7),.5*squall(t,8.9,.6));mean=19+11.5*q;gust=mean+2.5+9*q*(.7+.3*n1(t))
            rain=max(0,q*42*(1+.2*n3(t))+.3);cloud=min(1,.42+.13*n2(t)+.6*q)
        else:
            env=sm(.2,6.5,t)*(1-.35*sm(8,10,t));mean=25+6.5*env;gust=mean+3+3.5*abs(n1(t))
            rain=8+13*env+2.5*n3(t);cloud=min(1,.95+.04*n2(t)-.4*bump(t,3.2,.14)-.45*bump(t,9.4,.2))
        waves={"A":9+3.4*sm(0,7.5,t)-.5*sm(8.5,10,t),"B":9.5+2.3*sm(0,8,t),"C":10+2.8*sm(0,7,t)}[k]
        moon=max(0,min(1,1.35*(1-cloud)**.8 if cloud<.97 else 0))
        o.append([round(t,3),round(mean,1),round(gust,1),round(rain,1),round(cloud,2),round(moon,2),round(waves,1)])
    return o
E=dict(A=[[.7,"You take the wheel"],[2.6,"First shower"],[4.6,"Rogue wave"],[7,"Worst of the storm"],[9.3,"Moon returns"]],
B=[[.7,"You take the wheel"],[1.6,"First squall"],[4,"Second squall"],[6.6,"Worst squall"],[8.3,"Moon returns"]],
C=[[.7,"You take the wheel"],[3.2,"One glimpse of moon"],[6.6,"Worst of the storm"],[9.4,"Last glimpse"]])
D=os.path.dirname(os.path.abspath(__file__))
json.dump(dict(cols=["min","wind","gust","rain","cloud","moon","waves"],data={k:make(k) for k in "ABC"},events=E),open(D+"/storm.json","w"),separators=(",",":"))
for k in "ABC":
    d=make(k);print(k,"wind max",max(r[1] for r in d),"gust",max(r[2] for r in d),"rain max",max(r[3] for r in d),"mean moon",round(sum(r[5] for r in d)/N,2),"moon>0.3 share",round(sum(r[5]>.3 for r in d)/N,2))
