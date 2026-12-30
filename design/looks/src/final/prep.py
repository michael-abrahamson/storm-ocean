"""python prep.py eh=256 : light map of each sky, moon shadow map, saved for Blender and the final pictures"""
import sys,os,numpy as np
from lib import *; from sky import *; import scenes as SC
A=dict(a.split('=',1) for a in sys.argv[1:]); T=os.environ['LOOKTMP']; EH=int(A.get('eh',256)); 
def envdirs():
    y,x=np.mgrid[0:EH,0:2*EH]; el=(y+.5)/EH*PI-PI/2; az=(x+.5)/(2*EH)*2*PI-PI; return np.stack([-np.cos(el)*np.sin(az),-np.cos(el)*np.cos(az),np.sin(el)],-1)
def boltlum(d,fl,width):
    """thin bright line of a strike seen in direction d (n,3); width in radians"""
    out=np.zeros(len(d)); 
    for P,w in boltpts(*fl['bolt'],1150.):
        u=P/np.linalg.norm(P,axis=1,keepdims=True); lo=u.min(0)-.08; hi=u.max(0)+.08; m=np.flatnonzero(((d>lo)&(d<hi)).all(1)); q=d[m]; best=np.full(len(m),9.)
        for a,b in zip(u[:-1],u[1:]):
            e=b-a; t=np.clip(((q-a)@e)/(e@e),0,1); best=np.minimum(best,np.linalg.norm(q-a-t[:,None]*e,axis=1))
        ww=width*max(w,.45)**.5; out[m]=np.maximum(out[m],w*np.exp(-(best/ww)**2))
    return out
if __name__=='__main__':
    D=envdirs().reshape(-1,3); up=np.flatnonzero(D[:,2]>-.02)
    for s in A['ids'].split(','):
        if s.startswith('flash'):
            fl=SC.FLASH[s.split('-')[1]]; st=SC.SKY['worst']; M=SC.moonof('worst'); _,T1,F=sky(D[up],st,M,fl,steps=48); L=F*hazesky(D[up],5.)
            if 'bolt' in fl: L=L+boltlum(D[up],fl,.006)*.45*hazesky(D[up],5.)**.3
            e=np.zeros((len(D),3),f4); e[up]=L[:,None]*np.array([.93,.97,1.08]); np.savez(f'{T}/env-{s}.npz',env=e.reshape(EH,2*EH,3)); print('env',s,e.max(),e.mean(),flush=True); continue
        st=SC.SKY[s]; M=SC.moonof(s); c,Td,_=sky(D[up],st,M,steps=48); sh=moonshadow(st,M); lit=float(np.mean(sh[0])); fc=fogcol(D[up],st,M,lit); h=hazesky(D[up],5.)[:,None]; c=c*h+fc*(1-h)
        if s in SC.CURT: tc,cc=curtain(np.array([0,0,10.]),D[up],np.full(len(up),1e5),SC.CURT[s],st,M); c=c*tc[:,None]+cc
        e=np.full((len(D),3),.0015,f4); e[up]=c; np.savez(f'{T}/env-{s}.npz',env=e.reshape(EH,2*EH,3),shadow=sh[0],R=sh[1],lit=lit); print('env',s,'lit %.2f boat %.2f mean %.4f'%(lit,shadowat(sh,np.array([0.]),np.array([0.]))[0],c.mean()),flush=True)
