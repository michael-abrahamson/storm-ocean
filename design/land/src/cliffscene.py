"""Stand, sea stand-in, rock material and cameras for the cliff options."""
from common import *
import cliffshape as C
T=lambda i,f='Diffuse.jpg':f'{TEX}/{i}/{f}'
ZS=[1.]     # squeezes the tide bands on low rocks
ZW=[1.]     # how much the splash zone wets a dry picture
def zones(n,col,rough,grass,wet,nearcol=None,detail=True,z=None,tint=None):
    """turn a dry rock colour into our coast: tide weed, black lichen band, orange and grey lichen, seep streaks, grass, wet. Same for every option"""
    g=n.node('ShaderNodeNewGeometry'); P=g.outputs['Position']; z=n('MULTIPLY',n.sep(P)[2],ZS[0]); nz=n.sep(g.outputs['Normal'])[2]
    big=n.noise(P,.045,5,.55); mid=n.noise(P,.35,6,.62); fine=n.noise(P,2.6,6,.68); zz=n('ADD',z,n('MULTIPLY',n('SUBTRACT',mid,.5),7.))
    st=n.noise(n.vscale(P,.55,.55,.035),1.,5,.6); streak=n.ss(.56,.72,st)
    col=n.mix(n('MULTIPLY',streak,.55),col,n.mix(1.,col,(.42,.36,.30),'MULTIPLY')); col=n.mix(n('MULTIPLY',n('MULTIPLY',n.ss(.50,.66,big),n.ss(.40,.62,mid)),.8),col,n.mix(1.,col,(1.45,.82,.42),'MULTIPLY'))
    grey=n('MULTIPLY',n.ss(.57,.66,n.noise(P,1.7,8,.72)),n.ss(12,30,zz)); col=n.mix(n('MULTIPLY',grey,.55),col,(.30,.31,.27))
    org=n('MULTIPLY',n.ss(.60,.68,n.noise(n.vscale(P,1.3,1.3,1.3),1.,8,.7)),n('MULTIPLY',n.ss(6,10,zz),n.ss(30,14,zz))); col=n.mix(n('MULTIPLY',org,.6),col,(.30,.17,.045))
    blk=n('MULTIPLY',n.ss(10.5,8.,n('ADD',z,n('MULTIPLY',n('SUBTRACT',mid,.5),9.))),.90); col=n.mix(blk,col,n.mix(1.,col,(.13,.13,.135),'MULTIPLY'))
    weed=n('MULTIPLY',n.ss(4.6,3.7,n('ADD',z,n('MULTIPLY',n('SUBTRACT',mid,.5),4.))),n.ss(.24,.40,fine)); col=n.mix(n('MULTIPLY',weed,.95),col,n.mix(n.ss(.35,.65,fine),(.040,.026,.010),(.190,.122,.042)))
    gr=n('MULTIPLY',grass,1.) if grass is not None else None
    slope=n.ss(.42,.62,n('ADD',nz,n('MULTIPLY',n('SUBTRACT',fine,.5),.5))); hi=n.ss(30,48,n('ADD',z,n('MULTIPLY',n('SUBTRACT',big,.5),50.))); gm=n('MULTIPLY',slope,hi)
    if gr is not None: gm=n('MAXIMUM',gm,n('MULTIPLY',gr,n.ss(-.55,-.15,nz)))
    gt=n.box(T('withered_grass'),n.vscale(P,.4,.4,.4)); gcol=n.mix(n.ss(.35,.65,n.noise(P,.22,5)),n.mix(1.,gt,(.42,.44,.29),'MULTIPLY'),n.mix(1.,gt,(.22,.29,.145),'MULTIPLY')); col=n.mix(gm,col,gcol)
    w=n('MAXIMUM',wet,n('MULTIPLY',n.ss(13,5,zz),.95*ZW[0])); w=n('MULTIPLY',w,n('SUBTRACT',1,n('MULTIPLY',gm,.6)))
    dark=n('SUBTRACT',1,n('MULTIPLY',w,.55)); d=n.node('ShaderNodeCombineColor'); [n.set(d.inputs[i],dark) for i in range(3)]; col=n.mix(1.,col,d.outputs[0],'MULTIPLY')
    run=n.noise(n.vscale(P,1.5,1.5,.10),1.,5,.55); film=n('MAXIMUM',n('MULTIPLY',n.ss(.58,.70,run),.8),n.ss(.25,.7,n.attr('hollow'))); film=n('MULTIPLY',film,w); wr=n('SUBTRACT',n('ADD',.56,n('MULTIPLY',mid,.12)),n('MULTIPLY',film,.32)); ro=n('ADD',n('MULTIPLY',rough,n('SUBTRACT',1,w)),n('MULTIPLY',wr,w)); ro=n('ADD',n('MULTIPLY',ro,n('SUBTRACT',1,gm)),n('MULTIPLY',gm,.8))
    return col,ro,P,mid,fine,gm,n('MULTIPLY',n('ADD',w,film),.5)
def facets(n):
    """flat broken faces: box shaped cells laid along the beds, each a plane with its own tilt"""
    y=n.sep(n.node('ShaderNodeNewGeometry').outputs['Position'])[1]; a,b=n.attr('ba'),n.attr('bb'); tot=None
    for (sa,sb,sy),amp in(((1.9,.55,1.6),.09),((.62,.17,.55),.008)):
        c=n.node('ShaderNodeCombineXYZ'); n.set(c.inputs[0],n('DIVIDE',a,sa)); n.set(c.inputs[1],n('DIVIDE',b,sb)); n.set(c.inputs[2],n('DIVIDE',y,sy)); v=n.node('ShaderNodeTexVoronoi',voronoi_dimensions='3D',distance='CHEBYCHEV',feature='F1'); v.inputs['Scale'].default_value=1.; v.inputs['Randomness'].default_value=.75; n.set(v.inputs['Vector'],c.outputs[0])
        d=n.node('ShaderNodeVectorMath',operation='SUBTRACT'); n.set(d.inputs[0],c.outputs[0]); n.set(d.inputs[1],v.outputs['Position']); r=n.node('ShaderNodeVectorMath',operation='SUBTRACT'); n.set(r.inputs[0],v.outputs['Color']); r.inputs[1].default_value=(.5,.5,.5); q=n.node('ShaderNodeVectorMath',operation='DOT_PRODUCT'); n.set(q.inputs[0],d.outputs[0]); n.set(q.inputs[1],r.outputs[0]); h=n('MULTIPLY',q.outputs['Value'],amp*2); tot=h if tot is None else n('ADD',tot,h)
    return tot
def rockmat(wet=0.,name='rock'):
    m,n=material(name); g=n.node('ShaderNodeNewGeometry'); P=g.outputs['Position']; t=n.attr('tint'); big=n.noise(P,.06,4)
    a=n.box(T('marble_cliff_05'),n.vscale(P,.19,.19,.19)); a=n.mix(.75,a,n.mix(1.,a,(.44,.45,.40),'MULTIPLY')); b=n.box(T('dark_rock'),n.vscale(P,.31,.31,.31)); b=n.mix(1.,b,(3.7,3.8,3.4),'MULTIPLY'); c=n.box(T('seaside_rock'),n.vscale(P,.42,.42,.42)); c=n.mix(1.,c,(1.35,1.4,1.25),'MULTIPLY')
    f=n.ss(-.9,.9,n('ADD',t,n('MULTIPLY',n('SUBTRACT',big,.5),3.))); col=n.mix(n('MULTIPLY',f,.75),n.mix(.45,b,c),a); k=n.node('ShaderNodeCombineColor'); v=n('ADD',.42,n('MULTIPLY',n.ss(-1.8,1.6,t),.80)); [n.set(k.inputs[i],n('MULTIPLY',v,q)) for i,q in enumerate((1,.985,.92))]; col=n.mix(1.,col,k.outputs[0],'MULTIPLY'); col=n.mix(n('MULTIPLY',n.ss(.35,1.3,n('ADD',t,n('MULTIPLY',n('SUBTRACT',big,.5),2.))),.7),col,n.mix(1.,col,(1.02,.80,.80),'MULTIPLY')); hol=n.attr('hollow'); col=n.mix(n('MULTIPLY',n.ss(.05,.7,hol),.6),col,n.mix(1.,col,(.45,.42,.38),'MULTIPLY')); col=n.mix(n('MULTIPLY',n.ss(-.05,-.6,hol),.3),col,n.mix(1.,col,(1.35,1.33,1.28),'MULTIPLY'))
    col,ro,P,mid,fine,gm,w=zones(n,col,.86,n.attr('top'),wet)
    h=n('ADD',n('MULTIPLY',n.box(T('marble_cliff_05','Displacement.png'),n.vscale(P,.19,.19,.19),True),.07),n('ADD',n('MULTIPLY',n.box(T('dark_rock','Displacement.png'),n.vscale(P,.31,.31,.31),True),.045),n('MULTIPLY',fine,.010)))
    h=n('MULTIPLY',h,n('SUBTRACT',1,n('MULTIPLY',w,.7))); h=n('MULTIPLY',n('ADD',h,facets(n)),n('SUBTRACT',1,gm))
    h=n('ADD',h,n('MULTIPLY',n.box(T('withered_grass','Displacement.png'),n.vscale(P,.4,.4,.4),True),n('MULTIPLY',gm,.30))); bp=n.node('ShaderNodeBump'); bp.inputs['Strength'].default_value=.9; bp.inputs['Distance'].default_value=1.; n.set(bp.inputs['Height'],h)
    finish(n,Base_Color=col,Roughness=ro,Normal=bp.outputs[0]); return m
def scanmat(o,id,wet=0.,gain=(1,1,1),sat=.35,bump=1.):
    """scan keeps its own maps; colour is pulled to our dark sandstone and then gets the same zones"""
    for sl in range(len(o.data.materials)):
        nt=o.data.materials[sl].node_tree; ims=[i.image for i in nt.nodes if i.type=='TEX_IMAGE' and i.image]; pick=lambda *k:next((i for i in ims if any(q in i.name.lower() for q in k)),None); dif=pick('diff','color','albedo'); nor=pick('nor'); arm=pick('arm','rough')
        m,n=material('scan_%s_%d'%(id,sl))
        def tx(i,data=True): i.colorspace_settings.name='Non-Color' if data else 'sRGB'; q=n.node('ShaderNodeTexImage'); q.image=i; return q.outputs[0]
        hs=n.node('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value=sat; n.set(hs.inputs['Color'],tx(dif,False) if dif else (.2,.2,.2)); col=n.mix(1.,hs.outputs[0],gain,'MULTIPLY'); ro=.82
        if arm: s=n.node('ShaderNodeSeparateColor'); n.set(s.inputs[0],tx(arm)); ro=s.outputs[1]
        col,ro,P,mid,fine,gm,w=zones(n,col,ro,None,wet); bp=n.node('ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; n.set(bp.inputs['Height'],n('MULTIPLY',n('ADD',n('MULTIPLY',fine,.02),n('MULTIPLY',n.box(T('marble_cliff_05','Displacement.png'),n.vscale(P,.3,.3,.3),True),.12)),bump))
        if nor: nm=n.node('ShaderNodeNormalMap'); n.set(nm.inputs['Color'],tx(nor)); n.set(bp.inputs['Normal'],nm.outputs[0])
        finish(n,Base_Color=col,Roughness=ro,Normal=bp.outputs[0]); o.data.materials[sl]=m
_tx={}
def texh(id,u,v,size):
    """height of a scan texture, metres per tile = size, roughly -1..1"""
    if id not in _tx:
        import OpenImageIO as o; q=np.asarray(o.ImageBuf(T(id,'Displacement.png')).get_pixels('float'))[...,0]; q=sum(np.roll(q,(a_,b_),(0,1)) for a_ in range(-9,10,3) for b_ in range(-9,10,3))/49; lo,hi=np.percentile(q,[2,98]); _tx[id]=((q-lo)/(hi-lo)*2-1).astype(np.float32)
    t=_tx[id]; n,m=t.shape; u=u/size*m; v=v/size*n; i=np.floor(u).astype(int); j=np.floor(v).astype(int); fu=(u-i).astype(np.float32); fv=(v-j).astype(np.float32); i%=m; j%=n; i1=(i+1)%m; j1=(j+1)%n; return (t[j,i]*(1-fu)+t[j,i1]*fu)*(1-fv)+(t[j1,i]*(1-fu)+t[j1,i1]*fu)*fv
def triplanar(id,P,N,size):
    w=np.abs(N)**4; w/=w.sum(1,keepdims=True); return w[:,0]*texh(id,P[:,1]+3.1,P[:,2],size)+w[:,1]*texh(id,P[:,0],P[:,2],size)+w[:,2]*texh(id,P[:,0],P[:,1]+7.7,size)
def chips(P,size,seed=5):
    """broken faces: every small slab between cracks is a flat facet with its own height and tilt, long along the beds and thin across them"""
    b,al=C.bedcoord(P[:,0],P[:,2]); q=np.stack([al/size[0],b/size[1],P[:,1]/size[2]],1).astype(np.float32); r=np.random.default_rng(seed); tab=r.random((4096,7)).astype(np.float32); out=np.zeros(len(P),np.float32)
    for s in range(0,len(P),400000):
        v=q[s:s+400000]; c=np.floor(v).astype(np.int64); best=np.full(len(v),9e9,np.float32); hid=np.zeros(len(v),np.int64); off=np.zeros_like(v)
        for i in(-1,0,1):
            for j in(-1,0,1):
                for k in(-1,0,1):
                    n=c+np.array([i,j,k]); h=(n[:,0]*73856093^n[:,1]*19349663^n[:,2]*83492791)&4095; d=v-(n+.15+.7*tab[h,:3]); e=np.abs(d).max(1); m=e<best; best[m]=e[m]; hid[m]=h[m]; off[m]=d[m]
        t=tab[hid]; out[s:s+400000]=(t[:,3]-.5)*.9+((t[:,4:7]-.5)*off).sum(1)*1.6
    return out
def solid(P,A,voxel,mat,name,amp=1.):
    """close the sheet into a solid, rebuild it with even small faces (so block sides get real relief too), then push the scan textures' height into it"""
    r,c=P.shape[:2]; F=C.quads(r,c); V=P.reshape(-1,3); rim=np.concatenate([np.arange(c),np.arange(1,r)*c+c-1,(r-1)*c+np.arange(c-2,-1,-1),np.arange(r-2,0,-1)*c]); k=len(V); mid=np.array([[V[:,0].mean(),V[:,1].max()+25,P[...,2].mean()]]); me=bpy.data.meshes.new(name); f3=np.stack([np.roll(rim,-1),rim,np.full(len(rim),k)],1)
    nl=len(F)*4+len(f3)*3; me.vertices.add(k+1); me.vertices.foreach_set('co',np.concatenate([V,mid]).astype(np.float32).ravel()); me.loops.add(nl); me.loops.foreach_set('vertex_index',np.concatenate([F.ravel(),f3.ravel()]).astype(np.int32)); me.polygons.add(len(F)+len(f3)); me.polygons.foreach_set('loop_start',np.concatenate([np.arange(len(F))*4,len(F)*4+np.arange(len(f3))*3]).astype(np.int32)); me.update(calc_edges=True)
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); md=o.modifiers.new('r','REMESH'); md.mode='VOXEL'; md.voxel_size=voxel; dg=bpy.context.evaluated_depsgraph_get(); ev=o.evaluated_get(dg); m2=ev.to_mesh(); n=len(m2.vertices); Q=np.empty(n*3,np.float32); m2.vertices.foreach_get('co',Q); Q=Q.reshape(-1,3); L=np.empty(len(m2.loops),np.int32); m2.loops.foreach_get('vertex_index',L); nv=np.empty(n*3,np.float32); m2.vertices.foreach_get('normal',nv); nv=nv.reshape(-1,3); fq=L.reshape(-1,4); ev.to_mesh_clear(); bpy.data.objects.remove(o)
    # where on the sheet is each point
    xs=P[0,:,0]; j=np.clip(np.searchsorted(xs,Q[:,0]),0,c-1); nf=int((A['top'][:,0]<.5).sum()); H=P[nf-1,:,2][j]; z0=P[0,0,2]; zc=P[:nf,c//2,2]; t=(zc-zc[0])/(zc[-1]-zc[0]); i=np.clip(np.searchsorted(t,(Q[:,2]-z0)/(H-z0)),0,nf-1); ye=P[nf-1,:,1][j]; ontop=(Q[:,1]>ye+.05)&(Q[:,2]>H-2.5); tuf=ontop|(Q[:,2]>C.turf(Q[:,0])[0]-.05); at={q:np.where(tuf,0,A[q][i,j]) for q in('tint','hollow')}; at['top']=tuf.astype(np.float32); bb,ba=C.bedcoord(Q[:,0],Q[:,2]); at['ba']=ba.astype(np.float32); at['bb']=bb.astype(np.float32)
    Y=P[:nf,:,1]; g=max(2,int(1.2/max(xs[c//2+1]-xs[c//2],.05))); 
    for ax in(0,1):
        q=np.pad(Y,[(g,g) if k_==ax else (0,0) for k_ in(0,1)],mode='edge'); Y=np.max([q[k_:k_+Y.shape[0]] if ax==0 else q[:,k_:k_+Y.shape[1]] for k_ in range(0,2*g+1,max(1,g//4))],0)
    back=(Q[:,1]>P[...,1].max()+.3)|(Q[:,2]<z0+.3)|(Q[:,0]<xs[0]+voxel*1.5)|(Q[:,0]>xs[-1]-voxel*1.5)|((Q[:,1]>Y[i,j]+1.)&(Q[:,2]<H-2.5)&~ontop); 
    f_=voxel<.12; d=(.05 if f_ else .10)*triplanar('marble_cliff_05',Q,nv,8.3)+(0 if f_ else .03*triplanar('dark_rock',Q,nv,2.9))+.26*chips(Q,(3.2,.8,2.6))*(1+1.3*np.abs(nv[:,0]))+(.10*chips(Q,(2.1,.62,1.7),9) if f_ else 0); d*=amp; d=np.where(tuf,.17*C.noise(Q[:,0]/6.3,(Q[:,1]+Q[:,2])/6.3,59,1.3)+.09*C.noise(Q[:,0]/1.9,(Q[:,1]+Q[:,2])/1.9,60,1.1),d); Q=Q+nv*d[:,None]
    fk=~back[fq].any(1); fq=fq[fk]; used=np.zeros(n,bool); used[fq]=True; ix=np.cumsum(used)-1; o=mesh_np(name,Q[used],ix[fq],mat=mat,attrs={q:v[used] for q,v in at.items()}); nn=np.empty(len(fq)*3,np.float32); o.data.polygons.foreach_get('normal',nn); nn=nn.reshape(-1,3)
    if nn[:,1].mean()>0: o.data.flip_normals()
    o.data.set_sharp_from_angle(angle=math.radians(35)); return o
CRISP=.08
def cliffmesh(res=.15,wet=0.,mat=None,win=None,topn=110,push=None,voxel=.17,lip=0.):
    """whole cliff: middle 240 m rebuilt as a solid, plain sheet on both sides. win=(x0,x1,zmax,voxel): very fine patch for close pictures"""
    mat=mat or rockmat(wet)
    if not win and CRISP:      # whole cliff from the same flat bed and joint planes as the near patch
        P,A,x=C.sheet(CRISP,300,push=push,lip=lip,near=True); o=mesh_np('cliff',P.reshape(-1,3),C.quads(*P.shape[:2]),mat=mat,attrs={k:v.ravel() for k,v in A.items()}); o.data.set_sharp_from_angle(angle=math.radians(38)); return o
    P,A,x=C.sheet(res,topn,push=push,lip=lip); cut=lambda s,rr=slice(None):(P[rr][:,s],{k:v[rr][:,s] for k,v in A.items()})
    def raw(s,rr=slice(None)):
        p,at=cut(s,rr); r,c=p.shape[:2]; o=mesh_np('side',p.reshape(-1,3),C.quads(r,c),mat=mat,attrs={k:v.ravel() for k,v in at.items()}); o.data.set_sharp_from_angle(angle=math.radians(38)); return o
    i0,i1=np.searchsorted(x,[C.X0-(0 if win else 45),C.X1+(0 if win else 30)]); raw(slice(0,i0+3)); raw(slice(i1-3,None))
    if not win: return solid(*cut(slice(i0,i1+1)),voxel,mat,'cliff')
    a,b,zm,vf=win; ja,jb=np.searchsorted(x,[a,b]); k=int(np.searchsorted(P[:,ja,2],zm)); raw(slice(i0,ja+1)); raw(slice(jb,i1+1)); raw(slice(ja,jb+1),slice(k,None))
    P2,A2,x2=C.sheet(.3,topn,win=(a-1,b+1,zm+2,vf),push=push,near=True); ja,jb=np.searchsorted(x2,[a-.3,b+.3]); k=int(np.searchsorted(P2[:,ja,2],zm+.6)); p=P2[:k,ja:jb]      # flat planes straight from the beds and joints: no remesh
    o=mesh_np('cliff',p.reshape(-1,3),C.quads(*p.shape[:2]),mat=mat,attrs={q:v[:k,ja:jb].ravel() for q,v in A2.items()}); o.data.set_sharp_from_angle(angle=math.radians(38)); return o
def land_beyond(sc,mat):
    """plain far land each side so the piece does not end in the air: the same generator, coarse"""
def sea(day=True,fk=1.,hs=5.):
    """stand-in sea, not a proposal"""
    import importlib.util as u; sp=u.spec_from_file_location('looklib',ROOT+'/design/looks/src/lib.py'); L=u.module_from_spec(sp); sp.loader.exec_module(L)
    s=L.Sea(hs=2.2 if day else hs,hs2=1. if day else 2.,seed=5,fine=.6 if day else 1.); r=np.concatenate([np.arange(-420,-150,2.),np.arange(-150,110,.4),np.arange(110,400,2.)]); q=np.concatenate([np.arange(-900,90,6.),np.arange(90,250,.9),np.arange(250,400,.4)]); x,y=np.meshgrid(r,q); X,Y,Z,f1,f2,cr=s.eval(x,y); cy=C.coasty(x); d=cy-y; near=np.exp(-np.maximum(d-6,0)/11.); n=C.noise; foam=np.clip(.65*f1+.35*f2,0,1)*(.5 if day else fk)+near*1.25*fk*np.clip(.55+.5*n(x/40,y/40,40,1.5)+.3*n(x/9,y/9,41,1.4),0,1.3); Z=Z*(1-.35*near)+near*1.1*n(x/22,y/22,42)
    m,k=material('sea'); fa=k.attr('foam'); P=k.node('ShaderNodeNewGeometry').outputs['Position']; br=k.noise(P,.9,8,.7); f=k('MULTIPLY',k.ss(.42,.75,k('ADD',fa,k('MULTIPLY',k('SUBTRACT',br,.5),1.1))),1.); bp=k.node('ShaderNodeBump'); bp.inputs['Distance'].default_value=.22; bp.inputs['Strength'].default_value=.7; k.set(bp.inputs['Height'],k('ADD',k.noise(P,.8,7,.62),k('MULTIPLY',f,.3)))
    finish(k,Base_Color=k.mix(f,(.006,.007,.007),(.55,.55,.54)),Roughness=k('ADD',.12,k('MULTIPLY',f,.6)),IOR=1.33,Normal=bp.outputs[0]); return mesh_np('sea',np.stack([X,Y,Z],-1).reshape(-1,3),C.quads(*x.shape),mat=m,attrs=dict(foam=foam.ravel()))
LAMP=np.array([-380.,195.,48.])
def kelvin(k):
    return {2700:(1.,.60,.27),4100:(1.,.86,.70)}[k]
def mist(sc,dens=.0011):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(-150,100,100)); o=bpy.context.object; o.scale=(900,640,230); m=bpy.data.materials.new('mist'); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); v=t.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Density'].default_value=dens; v.inputs['Anisotropy'].default_value=.55; q=t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(v.outputs[0],q.inputs['Volume']); o.data.materials.append(m); return o
def light(sc,mode,boat=None,beamat=None,moon=.03,beam=1.,amb=1.):
    if mode=='day': studio(sc,1.5); sun(sc,(-.75,-1.,.95),5.,12); return
    n=NT(sc.world.node_tree); bg=n.node('ShaderNodeBackground'); o=n.node('ShaderNodeOutputWorld'); g=n.node('ShaderNodeTexCoord').outputs['Generated']; z=n.sep(g)[2]; cl=n.noise(n.vscale(g,2.2,2.2,6),1.,6,.6); n.set(bg.inputs[0],(1,.985,.965)); n.set(bg.inputs[1],n('MULTIPLY',n('ADD',.0022*amb,n('MULTIPLY',cl,.0035)),n('ADD',.55,n('MULTIPLY',n.ss(0,.5,z),.6)))); n.t.links.new(bg.outputs[0],o.inputs[0])
    b=math.radians(280); a=math.radians(20); sun(sc,(math.sin(b)*math.cos(a),math.cos(b)*math.cos(a),math.sin(a)),moon,.5,kelvin(4100))
    if beamat is not None:      # one of the four beams: narrow sideways, spread downwards
        q=Vector((*(np.array(beamat[:2])-LAMP[:2]),0)).normalized(); q.z=-math.tan(math.radians(5)) ; l=bpy.data.lights.new('beam','SPOT'); l.energy=2.4e6*beam; l.spot_size=math.radians(40); l.spot_blend=1.; l.shadow_soft_size=.25; l.color=(1,.965,.88); ob=bpy.data.objects.new('beam',l); sc.collection.objects.link(ob); ob.matrix_world=Matrix.Translation(Vector(LAMP))@q.to_track_quat('-Z','Y').to_matrix().to_4x4()@Matrix.Diagonal((.15,1,1,1))
    if boat is not None:        # warm deck lamps of our boat, aimed forward and up
        for dx in(-2.2,2.2):
            l=bpy.data.lights.new('deck','SPOT'); l.energy=boat[1]; l.spot_size=math.radians(95); l.spot_blend=.8; l.shadow_soft_size=.15; l.color=kelvin(2700); ob=bpy.data.objects.new('deck',l); ob.location=(boat[0][0]+dx,boat[0][1],boat[0][2]); t=Vector(boat[2]); ob.rotation_euler=(t-ob.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(ob)
VIEWS=dict(day=((-55,190,27),(-72,350,33.5),29),night=((-60,203,6),(-75,350,29),29),close=((-52,318,5.5),(-66,356,12),24))
