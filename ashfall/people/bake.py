#!/usr/bin/env python3
"""Makes pilot.bin: one rigged person in flight gear plus recorded walk, run and stand. Only needed to change him; the game reads pilot.bin.
  python3 bake.py <folder with ara3d-data's assets/> <ara3d's dist/index.js>      (both are read as plain data, nothing of them is run)
Body and boots: MakeHuman base data, CC0. Motion: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), free to use in products. See CREDITS.md."""
import sys,os,gzip,json,struct,re,base64,math
import numpy as np
A,JS=sys.argv[1],sys.argv[2];OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'pilot.bin')
T={'Float32Array':'<f4','Uint32Array':'<u4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1'}
def pack(f):
    d=gzip.decompress(open(os.path.join(A,f),'rb').read());n=struct.unpack('<I',d[4:8])[0];j=json.loads(d[8:8+n]);return j['meta'],{a['name']:np.frombuffer(d,T[a['type']],a['length'],8+n+a['offset']) for a in j['arrays']}
bm,ba=pack('base.pack');tm,ta=pack('targets.pack');sm,sa=pack('proxies/shoes_shoes04.pack')
P=ba['positions'].reshape(-1,3).astype(float).copy()
def target(name,w):
    o,n,s=tm['targets'][name];ix=np.cumsum(ta['idx'][o:o+n].astype(np.int64))&65535 # everything is stored as differences
    for k,a in enumerate('xyz'):
        d=(ta[a+'lo'][o:o+n].astype(np.int64)|(ta[a+'hi'][o:o+n].astype(np.int64)<<8));d=np.cumsum(d)&65535;d=np.where(d>32767,d-65536,d);np.add.at(P[:,k],ix,d*s*w)
M='macrodetails/';target(M+'caucasian-male-young',1);target(M+'universal-male-young-averagemuscle-averageweight',.55);target(M+'universal-male-young-maxmuscle-averageweight',.45)
target(M+'proportions/male-young-averagemuscle-averageweight-idealproportions',.5);target(M+'proportions/male-young-maxmuscle-averageweight-idealproportions',.4)
P0=P.copy();B=13380;k=1.80/(P[:B,1].max()-P[:B,1].min());oy=P[:B,1].min();P[:,1]-=oy;P*=k
joint=lambda n:P[bm['joints'][n]].mean(0)
# ---------------------------------------------------------------- skeleton: the 20 recorded bones
MAP={'Hips':['root','pelvis.L','pelvis.R','spine05'],'Spine':['spine04'],'Spine1':['spine03'],'Spine2':['spine02','spine01','breast.L','breast.R'],'Neck':['neck01','neck02','neck03'],'Head':['head']}
for s,S in(('L','Left'),('R','Right')):MAP.update({S+'Shoulder':[f'clavicle.{s}',f'shoulder01.{s}'],S+'Arm':[f'upperarm01.{s}',f'upperarm02.{s}'],S+'ForeArm':[f'lowerarm01.{s}',f'lowerarm02.{s}'],S+'Hand':[f'wrist.{s}'],S+'UpLeg':[f'upperleg01.{s}',f'upperleg02.{s}'],S+'Leg':[f'lowerleg01.{s}',f'lowerleg02.{s}'],S+'Foot':[f'foot.{s}']})
NAMES=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];PAR=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,0,17,18]
of={m:NAMES.index(n) for n,l in MAP.items() for m in l};par={b['name']:b['parent'] for b in bm['bones']};names=[b['name'] for b in bm['bones']]
def bid(n):
    while n not in of:n=par[n]
    return of[n]
bmap=np.array([bid(n) for n in names]);HEAD=np.array([joint(MAP[n][0]+'____head') for n in NAMES]);HEAD[0]=(HEAD[14]+HEAD[17])/2
W=np.zeros((len(P),20));off=ba['wOff']
for v in range(len(P)):
    for t in range(off[v],off[v+1]):W[v,bmap[ba['wBone'][t]]]+=ba['wVal'][t]
# ---- relaxed hands: curl the fingers in the bind pose
def rotm(ax,a):ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
def curl(s):
    sg=1 if s=='L' else -1;X={};w=joint(f'wrist.{s}____head');m=joint(f'finger3-1.{s}____head')-w;side=joint(f'finger2-1.{s}____head')-joint(f'finger5-1.{s}____head');ax=side/np.linalg.norm(side);pal=np.cross(ax,m);tip=joint(f'finger1-3.{s}____tail')-w;sgn=1 if np.dot(np.cross(ax,m),tip)>0 else -1
    for f in range(1,6):
        R=np.eye(3);t=np.zeros(3)
        for q in range(1,4):
            n=f'finger{f}-{q}.{s}';h=joint(n+'____head');a=(.30,.48,.35)[q-1]*(1 if f>1 else .45)*sgn;r=rotm(R@ax,a);c=R@h+t;R=r@R;t=c-R@h;X[names.index(n)]=(R.copy(),t.copy())
    return X
X={**curl('L'),**curl('R')};Q=P.copy()
for v in range(len(P)):
    o=np.arange(off[v],off[v+1]);h=[t for t in o if int(ba['wBone'][t]) in X]
    if h:
        q=np.zeros(3);tot=0
        for t in o:
            b=int(ba['wBone'][t]);x=ba['wVal'][t];R,tr=X.get(b,(np.eye(3),0));q+=x*(R@P[v]+tr);tot+=x
        Q[v]=q/tot
P=Q
# ---------------------------------------------------------------- mesh helpers
F=ba['faceVerts'].reshape(-1,4);F=F[(F<B).all(1)]
tris=lambda q:np.array([t for a,b,c,d in q for t in((a,b,c),(a,c,d)) if len({*t})==3])
def normals(V,I):
    n=np.zeros_like(V);f=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]])
    for c in range(3):np.add.at(n,I[:,c],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def smoothv(V,I,it,lam):
    E=np.unique(np.sort(np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]),1),axis=0);V=V.copy();d=np.zeros(len(V));np.add.at(d,E[:,0],1);np.add.at(d,E[:,1],1);d=np.maximum(d,1)[:,None]
    for _ in range(it):
        for s in(1,-1.02):  # smooth, then push back: no shrinking
            a=np.zeros_like(V);np.add.at(a,E[:,0],V[E[:,1]]);np.add.at(a,E[:,1],V[E[:,0]]);V=V+(a/d-V)*(lam*s)
    return V
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
BI=tris(F);BP,BW=P[:B].copy(),W[:B]
hand=BW[:,[9,13]].sum(1);head=BW[:,5];neck=BW[:,4];arm=BW[:,[7,8,11,12]].sum(1);leg=BW[:,[14,15,17,18]].sum(1);foot=BW[:,[16,19]].sum(1);tor=BW[:,[0,1,2,3]].sum(1)+BW[:,[6,10]].sum(1)
n0=normals(BP,BI);S1=smoothv(BP,BI,18,.55);S2=smoothv(BP,BI,9,.55);t=np.clip(tor*1.1,0,1)[:,None];SP=S1*t+S2*(1-t);keep=np.clip(hand+head*1.2+neck*.6,0,1)[:,None];SP=SP*(1-keep)+BP*keep;sn=normals(smoothv(BP,BI,8,.5),BI)
y=BP[:,1];yh,yk,ya=HEAD[14,1],HEAD[15,1],HEAD[16,1];ys=HEAD[7,1];yn=HEAD[4,1];shin=ss(ya+.10,yk,y)
loose=tor*.019+arm*(.017+.005*ss(0,.14,np.abs(BP[:,0])-abs(HEAD[8,0])+.07))+leg*(.021+.008*ss(yk+.10,yk-.12,y)*shin)+hand*.0025+foot*.010
loose*=1-np.clip(head+neck*.8,0,1);SP=SP+sn*loose[:,None]
# the seat and the crotch of a loose suit
OUTV,OUTI=[],[];PARTS=[];base=0
def emit(part,V,I,col,rough,metal=0,cloth=1,w=None,bone=None,N=None,near=None):
    """adds triangles to a part; col: rgb (linear) or per vertex"""
    global base
    I=np.asarray(I);u,inv=np.unique(I,return_inverse=True);V=np.asarray(V)[u];nn=(normals(V,inv.reshape(-1,3)) if N is None else np.asarray(N)[u]);c=np.broadcast_to(np.asarray(col,float),(len(w) if w is not None else len(np.atleast_1d(u)) if np.ndim(col)<2 else len(col),3)) if np.ndim(col)<2 else np.asarray(col)
    c=np.broadcast_to(np.asarray(col,float),(len(u),3)) if np.ndim(col)<2 else np.asarray(col)[u]
    if near is not None: # skin weights of the nearest bit of the suit
        ww=np.array([(lambda d,i:(SW[i]*(1/(d[i]+1e-3))[:,None]).sum(0))(*(lambda d:(d,np.argpartition(d,4)[:4]))(np.linalg.norm(SP_-p,axis=1))) for p in V])
    elif bone is not None:ww=np.zeros((len(u),20));ww[:,NAMES.index(bone)]=1
    else:ww=np.asarray(w)[u]
    OUTV.append(np.concatenate([V,nn,c,np.broadcast_to([rough,metal,cloth],(len(u),3)),ww],1));OUTI.append(inv.reshape(-1,3)+base);base+=len(u)
    PARTS.append([part,len(u),len(I)*3])
def clip(V,W_,I,f):
    """keeps the side f>0 of every triangle, cutting edges cleanly. returns V,W,I and the rim edges"""
    V=list(V);W_=list(W_);f=list(f);cut={};O=[];rim=[]
    def mid(a,b):
        key=(min(a,b),max(a,b))
        if key not in cut:
            t=f[a]/(f[a]-f[b]);V.append(V[a]+(V[b]-V[a])*t);W_.append(W_[a]+(W_[b]-W_[a])*t);f.append(0.);cut[key]=len(V)-1
        return cut[key]
    for tr in I:
        s=[f[i]>0 for i in tr];n=sum(s)
        if n==3:O.append(tuple(tr))
        elif n==1:
            a=s.index(True);i,j,k=tr[a],tr[(a+1)%3],tr[(a+2)%3];p,q=mid(i,j),mid(i,k);O.append((i,p,q));rim.append((p,q))
        elif n==2:
            a=s.index(False);i,j,k=tr[a],tr[(a+1)%3],tr[(a+2)%3];p,q=mid(i,j),mid(i,k);O+=[(p,j,k),(p,k,q)];rim.append((q,p))
    return np.array(V),np.array(W_),np.array(O),rim
def shell(part,f,th,col,rough=.85,src=None,metal=0,cloth=1,bulge=None):
    """a panel lying on the suit where f>0, th metres thick, with closed edges"""
    V0,W0,I0=src or(SP_,SW,SI);N0=normals(V0,I0);ff=f(V0,N0);V,w,I,rim=clip(np.concatenate([V0,N0,ff[:,None]],1),W0,I0,ff);N=V[:,3:6]/np.maximum(np.linalg.norm(V[:,3:6],axis=1,keepdims=True),1e-9);d=V[:,6];V=V[:,:3]
    h=th*(np.ones(len(V)) if bulge is None else bulge(V,d));top=V+N*h[:,None];emit(part,top,I,col,rough,metal,cloth,w=w)
    if rim:
        R=np.array(rim);n=len(V);VV=np.concatenate([V-N*.004,top]);ww=np.concatenate([w,w]);Q=[(a,b,b+n) for a,b in R]+[(a,b+n,a+n) for a,b in R];emit(part,VV,np.array(Q)[:,[0,2,1]] if False else np.array(Q),np.asarray(col)*.8,rough,metal,cloth,w=ww)
def grid(part,nu,nv,fn,col,rough,metal=0,cloth=0,out=None,flip=None,**kw):
    V=np.array([fn(i/nu,j/nv) for i in range(nu+1) for j in range(nv+1)]);id=lambda i,j:i*(nv+1)+j;I=np.array([t for i in range(nu) for j in range(nv) for t in((id(i,j),id(i+1,j),id(i+1,j+1)),(id(i,j),id(i+1,j+1),id(i,j+1)))])
    a=np.linalg.norm(np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]),axis=1);I=I[a>1e-10];c=V.mean(0) if out is None else np.asarray(out);N=np.cross(V[I[:,1]]-V[I[:,0]],V[I[:,2]]-V[I[:,0]]);s=(N*(V[I].mean(1)-c)).sum()
    if (s<0)!=bool(flip):I=I[:,[0,2,1]]
    N=normals(V,I) # join the seam
    key={}
    for i,p in enumerate(np.round(V,5)):key.setdefault(tuple(p),[]).append(i)
    for g in key.values():
        if len(g)>1:q=N[g].sum(0);l=np.linalg.norm(q);N[g]=q/l if l>.3 else N[g]
    emit(part,V,I,col,rough,metal,cloth,N=N,**kw)
def tube(part,pts,r,col,rough,metal=0,cloth=0,seg=8,flat=1,sub=4,nrm=None,**kw):
    p=np.array(pts,float);n=len(p);C=[]
    for i in range(n-1):
        a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(n-1,i+2)]
        for q in range(sub):t=q/sub;C.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    C.append(p[-1]);C=np.array(C);m=len(C)-1;tg=np.gradient(C,axis=0);tg/=np.linalg.norm(tg,axis=1,keepdims=True);UP=[]
    for i in range(m+1):
        u=(nrm(C[i]) if nrm else np.array([0,1,0]) if abs(tg[i][1])<.9 else np.array([0,0,1.]));u=u-tg[i]*np.dot(u,tg[i]);UP.append(u/np.linalg.norm(u))
    rr=r if callable(r) else(lambda t:r)
    def fn(a,b):
        i=int(round(a*m));e=1 if 0<i<m else .25;th=b*2*math.pi;s=np.cross(tg[i],UP[i]);R=rr(i/m)*e;return C[i]+s*math.cos(th)*R+UP[i]*math.sin(th)*R*flat
    V=fn;grid(part,m,seg,V,col,rough,metal,cloth,out=None if n>2 else C.mean(0),**kw)
# grid() decides orientation from the centre, wrong for long bent tubes: orient tubes by their own axis instead
def box(part,c,h,R,col,rough,metal=0,cloth=1,round_=.35,**kw):
    """a soft box (pouch): superellipsoid"""
    def sg(x,e):return math.copysign(abs(x)**e,x)
    def fn(u,v):a=(u-.5)*math.pi;b=v*2*math.pi;e=round_;return np.asarray(c)+R@np.array([h[0]*sg(math.cos(a),e)*sg(math.cos(b),e),h[1]*sg(math.sin(a),e),h[2]*sg(math.cos(a),e)*sg(math.sin(b),e)])
    grid(part,10,16,fn,col,rough,metal,cloth,out=c,**kw)
# ---------------------------------------------------------------- colours (linear)
SUIT=np.array([.090,.098,.056]);GS=np.array([.050,.058,.034]);VEST=np.array([.075,.070,.045]);WEB=np.array([.105,.100,.068]);BLK=np.array([.016,.016,.015]);GLOVE=np.array([.085,.095,.062]);SKIN=np.array([.46,.25,.17]);STEEL=np.array([.42,.42,.40]);HEL=np.array([.36,.37,.37])
# ---- suit: everything but head, hands and feet; the gloves and the face from the body itself
zone=np.where(head+neck>.5,2,np.where(hand>.5,1,0));dead=np.zeros(B,bool);dv=sa['deleteVerts'];dead[dv[dv<B]]=True
suitI=BI[(~dead[BI]).all(1)];hk=head+neck
def piece(f,src=suitI):
    V,w,I,_=clip(SP,BW,src,f);u=np.unique(I);rm=-np.ones(len(V),int);rm[u]=range(len(u));return V[u],w[u],rm[I]
coll=yn+.010+.12*(HEAD[4,2]+.01-SP[:,2])-y;fit=np.minimum(np.where(hk>.01,coll,1),.5-hand);SP_,SW,SI=piece(fit)
emit('suit',SP_,SI,SUIT,.88,w=SW);wr=ss(.0,.05,hand*0+1)
gv=piece(hand-.45);emit('glove',gv[0],gv[2],GLOVE,.72,cloth=.35,w=gv[1])
hc=BP[head>.9];hx,hy0,hy1=0,hc[:,1].min(),hc[:,1].max();HC=np.array([0,hy1-.105,(hc[:,2].max()+hc[:,2].min())/2-.006]);fc=np.where(hk>.01,-coll+.012,-1);fc=np.minimum(fc,np.maximum(HC[1]-.075-y,np.minimum(HC[1]-.03-y,BP[:,2]-HC[2]-.02)));fv=piece(fc);emit('face',fv[0],fv[2],SKIN,.55,cloth=0,w=fv[1])
for s_,h_ in((1,9),(-1,13)):shell('glove',lambda V,N,h_=h_:np.minimum(.020-np.abs(np.linalg.norm(V-HEAD[h_],axis=1)*np.sign(((V-HEAD[h_])*(HEAD[h_-1]-HEAD[h_])).sum(1))-.022),np.where(SW[:,h_-1]>.3,1,-1)),.005,GLOVE*.9,.75,cloth=.5)
# ---- boots: the library's leather shoe, and a shaft over the trouser leg
ref=sa['refs'].reshape(-1,3);sw=sa['weights'].reshape(-1,3);so=sa['offsets'].reshape(-1,3);sc=np.array([abs(P0[a,i]-P0[b,i])/d for i,(a,b,d) in enumerate(sm['scale'])]);SH=(P[ref]*sw[:,:,None]).sum(1)+so*sc*k
# scale rows are x,y,z in that order; offsets are in base units
SHW=(W[ref]*np.abs(sw)[:,:,None]).sum(1);sf=tris(sa['faceVerts'].reshape(-1,4));low=SH[:,1].min();sole=SH[:,1]<low+.022;emit('boot',SH,sf,np.where(sole[:,None],BLK*.8,np.array([.026,.022,.018])),.48,cloth=.25,w=SHW)
print('ankle',round(ya,3),'knee',round(yk,3),'hip',round(yh,3),'shoulder',round(ys,3),'neck',round(yn,3),'suit from',SP_[:,1].min().round(3),'shoe',SH[:,1].min().round(3),SH[:,1].max().round(3),'foot x',HEAD[16].round(3))
for s,b,f in(('L',15,16),('R',18,19)):
    shp=BP+sn*.013;lw_=BW[:,b]+BW[:,f];shell('boot',lambda V,N,b=b,f=f:np.minimum.reduce([(lw_-.5),ya+.215-V[:,1],V[:,1]-(ya+.028)]),.006,[.026,.022,.018],.5,cloth=.3,src=(shp,BW,BI))
    shell('suit',lambda V,N:np.minimum(np.where((SW[:,b]+SW[:,f])>.5,1,-1),.030-np.abs(V[:,1]-(ya+.215))),.010,SUIT*.95,.88)
    sx=1 if s=='L' else -1;hx=HEAD[f][0];LG=SP_[(SW[:,b]+SW[:,f])>.5];fz=lambda yy,LG=LG:LG[np.abs(LG[:,1]-yy)<.03][:,2].max()
    lo_=max(ya+.03,LG[:,1].min()+.01)
    for i in range(4):
      yy=lo_+i*.018;z=fz(yy)+.010;tube('boot',[[hx-.022,yy,z-.004],[hx,yy+.006,z+.001],[hx+.022,yy,z-.004]],.0026,BLK,.8,seg=5,sub=2,near=1)
# ---- G-suit: belly panel, thighs, calves, joined down the outside
def gs(V,N):
    lw=SW[:,[14,15,17,18]].sum(1);hipx=np.where(V[:,0]>0,HEAD[14,0],HEAD[17,0]);yy=V[:,1];cx=np.abs(V[:,0]);
    thigh=np.minimum(yy-(yk+.085),(yh-.135)-yy);calf=np.minimum(yy-(ya+.165),(yk-.085)-yy);side=np.minimum(.030-np.abs(V[:,2]-HEAD[14,2]+.005-(yh-yy)*.02),cx-(np.abs(hipx)+.045));side=np.where((yy<yh+.10)&(yy>ya+.17),side,-1)
    belly=np.minimum(np.minimum(yy-(yh+.045),(yh+.205)-yy),V[:,2]-HEAD[0,2]+.02);return np.maximum(np.maximum(np.minimum(thigh,lw-.5),np.minimum(calf,lw-.5)),np.maximum(side,np.where(lw<.5,belly,-1)))
shell('gsuit',gs,.0085,GS,.80,bulge=lambda V,d:.35+.65*ss(0,.03,d))
for sx,l in((1,14),(-1,17)): # lacing on the outside of the thigh, zip inside the calf, knee board and pocket
    c=HEAD[l]*.55+HEAD[l+1]*.45;q=SP_[SW[:,l]>.8];q=q[np.abs(q[:,1]-c[1])<.05];zf_=q[:,2].max();xs=(q[:,0]*sx).max()
    if sx<0:box('gsuit',[c[0]-.005,c[1]-.02,zf_+.012],[.052,.078,.010],rotm(np.array([1.,0,0]),-.06),[.022,.024,.018],.6,cloth=.2,round_=.25,near=1);box('gsuit',[c[0]-.005,c[1]-.015,zf_+.024],[.045,.064,.002],rotm(np.array([1.,0,0]),-.06),[.55,.54,.48],.7,cloth=0,round_=.2,near=1)
    else:box('gsuit',[sx*xs*.0+c[0]+sx*.066,c[1]-.03,c[2]+.02],[.016,.075,.050],np.eye(3),GS*1.15,.85,round_=.3,near=1)
    kq=SP_[SW[:,l+1]>.8];yy=(yk+ya)/2+.03;kq=kq[np.abs(kq[:,1]-yy)<.04];box('gsuit',[kq[:,0].mean()+sx*.02,yy,kq[:,2].max()+.006],[.040,.062,.014],np.eye(3),GS*1.15,.85,round_=.3,near=1)
# ---- survival vest over the chest, with pockets; harness webbing and buckles
cz=(SP_[(np.abs(SP_[:,1]-(ys-.10))<.03)][:,2]).mean()
def vest(V,N):
    yy=V[:,1];cx=np.abs(V[:,0]);tw=SW[:,[1,2,3,6,10,0]].sum(1);top=ys+.070-yy;arm_=.168-.055*ss(ys-.16,ys-.03,yy)-cx;nk=np.hypot(V[:,0],V[:,2]-HEAD[4,2]-.02)-(.082+.05*ss(ys+.02,ys-.06,yy)*(V[:,2]>cz));nk=np.where(yy>ys-.07,nk,1);gap=np.where((V[:,2]>cz)&(yy<ys+.02),cx-.012,1);return np.minimum.reduce([yy-(yh+.175),top,arm_+.06*ss(ys-.12,ys-.22,yy),nk,gap,np.where(tw>.5,1,-1)])
shell('vest',vest,.013,VEST,.86,bulge=lambda V,d:.5+.5*ss(0,.02,d))
def surf(x,yy,front=1,d=.0): # point on the suit straight ahead (or behind) at x, y
    q=SP_[SW[:,[0,1,2,3,6,10]].sum(1)>.5];q=q[(q[:,2]-cz)*front>0];e=np.hypot(q[:,0]-x,q[:,1]-yy);i=np.argsort(e)[:5];w_=1/(e[i]+.004);return np.array([x,yy,(q[i,2]*w_).sum()/w_.sum()+front*d])
def out(p):i=np.argsort(np.linalg.norm(SP_-p,axis=1))[:6];n=SN_[i].mean(0);return n/np.linalg.norm(n)
SN_=normals(SP_,SI)
def facing(p):n=out(p);n=n*[1,.35,1];n/=np.linalg.norm(n);r=np.cross([0,1,0],n);r/=np.linalg.norm(r);return np.stack([r,np.cross(n,r),n],1)
for x,dy,h in((.088,.225,(.036,.042,.019)),(.088,.325,(.036,.040,.017)),(-.088,.225,(.036,.042,.019)),(-.090,.322,(.030,.050,.020))):p=surf(x,yh+dy,1,.020);box('vest',p,h,facing(p),VEST*1.08,.88,round_=.28,near=1);p2=p+facing(p)@np.array([0,h[1]*.45,h[2]*.75]);box('vest',p2,(h[0]*1.03,h[1]*.50,.006),facing(p),VEST*1.25,.88,round_=.25,near=1)
p=surf(-.105,ys-.055,1,.028);tube('vest',[p+[0,-.01,0],p+[-.004,.05,.0],p+[-.010,.115,-.005]],.0035,BLK,.6,seg=6,near=1);box('vest',p,(.022,.035,.014),facing(p),BLK*1.6,.5,cloth=.1,round_=.3,near=1)
def web(part,pts,w=.020,d=.0155,col=WEB,th=.13):tube(part,[surf(x,yy,f,d) for x,yy,f in pts],w,col,.82,cloth=.9,seg=8,flat=th,sub=6,nrm=out,near=1)
for s in(1,-1):
    web('vest',[(s*.082,ys+.055,1),(s*.080,ys-.01,1),(s*.068,ys-.09,1),(s*.055,ys-.18,1),(s*.050,yh+.19,1),(s*.052,yh+.10,1)]);web('vest',[(s*.080,ys+.050,-1),(s*.060,ys-.03,-1),(s*.022,ys-.12,-1),(-s*.030,ys-.21,-1),(-s*.085,yh+.16,-1)])
    for dy in(-.045,-.2):p=surf(s*(.075 if dy>-.1 else .053),ys+dy,1,.021);box('vest',p,(.021,.016,.004),facing(p),STEEL,.32,.9,0,round_=.3,near=1)
web('vest',[(-.10,ys-.155,1),(-.04,ys-.16,1),(.04,ys-.16,1),(.10,ys-.155,1)],w=.016);p=surf(0,ys-.16,1,.024);box('vest',p,(.022,.017,.006),facing(p),STEEL,.3,.9,0,round_=.35,near=1);p=surf(0,ys-.055,-1,.014);box('vest',p,(.045,.05,.008),facing(p),WEB*.8,.85,round_=.3,near=1)
for sx,l in((1,14),(-1,17)): # leg straps, waist belt
    shell('vest',lambda V,N,sx=sx,l=l:np.minimum(.017-np.abs(V[:,1]-(yh-.095+.35*(np.abs(V[:,0])-.09))),np.where(SW[:,l]>.5,1,-1)),.0125,WEB*.9,.82)
shell('vest',lambda V,N:np.minimum(.019-np.abs(V[:,1]-(yh+.150)),np.where(SW[:,[7,8,9,11,12,13]].sum(1)<.3,1,-1)),.0155,WEB,.82)
p=surf(.0,yh+.150,1,.020);box('vest',p,(.026,.020,.006),facing(p),STEEL,.3,.9,0,round_=.3,near=1)
# life preserver: two slim cells, from the nape over the collar bones
for s in(1,-1):tube('vest',[[s*.010,ys+.072,HEAD[4,2]-.062],[s*.058,ys+.078,HEAD[4,2]-.040],[s*.086,ys+.066,HEAD[4,2]+.020],surf(s*.082,ys+.000,1,.022),surf(s*.078,ys-.075,1,.026),surf(s*.074,ys-.125,1,.020)],lambda t:.0235*(1-.35*abs(2*t-1)**4),VEST*.72,.62,cloth=.5,seg=10,sub=5,flat=.85,near=1)
# ---- name tag, shoulder patches, zip, pencil pocket, collar
p=surf(.098,ys-.062,1,.0165);box('tag',p,(.030,.011,.0016),facing(p),[.03,.025,.018],.6,cloth=.1,round_=.2,near=1);box('tag',p+facing(p)@np.array([-.004,0,.0012]),(.018,.004,.0010),facing(p),[.60,.45,.13],.5,cloth=0,round_=.2,near=1)
for s,a in((1,7),(-1,11)):
    c=HEAD[a]*.68+HEAD[a+1]*.32;axd=HEAD[a+1]-HEAD[a];axd/=np.linalg.norm(axd);o=np.array([0,1.,0]);o=o-axd*np.dot(o,axd);o/=np.linalg.norm(o);sd=np.cross(axd,o)
    def pt(V,N,r,c=c,o=o,sd=sd,a=a):e=V-c;return np.where((SW[:,a]>.5)&((N*o).sum(1)>.2),r-np.hypot((e*sd).sum(1),(e*axd).sum(1)),-1)
    shell('tag',lambda V,N:pt(V,N,.036),.0022,[.03,.045,.10],.7);shell('tag',lambda V,N:pt(V,N,.0285),.0030,[.45,.13,.025],.7);shell('tag',lambda V,N:pt(V,N,.014),.0037,[.50,.48,.40],.7)
shell('suit',lambda V,N:np.minimum.reduce([.0045-np.abs(V[:,0]),V[:,2]-cz,V[:,1]-yh]),.0022,STEEL*.5,.5,metal=.5,cloth=0)
cS=smoothv(BP,BI,10,.5)+sn*.008;shell('suit',lambda V,N:np.minimum(coll+.014,np.where(hk>.25,.030-coll,-1)),.007,SUIT*.94,.88,src=(cS,BW,suitI))
# ---- helmet: shell, edge roll, ear bulges, visor track, tinted visor, oxygen mask with hose
def H(a,e,k=1.):
    d=math.cos(e);z=-math.cos(a);x=math.sin(a);return HC+np.array([x*d*.122*k*(1-.05*max(0,-math.sin(e))),math.sin(e)*(.137 if math.sin(e)>0 else .150)*k+.004,-(z*d)*(.140 if z<0 else .139)*k-.004])
def lo(a):
    f=-math.cos(a);f=-f;c=math.cos(a) # a=0 is the face
    return -.02-.72*float(ss(.62,.18,np.array(c)))-.0*c if c>.18 else -.74-.10*float(ss(.18,-.6,np.array(c)))
def HF(a,e,k=1.):p=H(a+math.pi,e,k);return p
def shellp(u,v,k=1.):a=v*2*math.pi;l=lo(a);e=l+(math.pi/2-l)*u;q=H(a,e,k);q[2]=2*HC[2]-q[2] if False else q[2];return q
def orient(a):return a
grid('helmet',16,36,lambda u,v:shellp(u,v),HEL,.30,.0,0,out=HC,bone='Head')
grid('helmet',5,36,lambda u,v:shellp(0,v,1.-.10*u)+np.array([0,.006*u,0]),BLK,.8,0,0,out=HC,flip=True,bone='Head')
tube('helmet',[shellp(0,i/28,1.006) for i in range(29)],.0062,BLK,.7,seg=6,sub=2,bone='Head')
for s in(1,-1):
    c=H(s*1.62,-.30);box('helmet',HC+np.array([s*.101,-.040,-.002]),(.027,.050,.046),np.eye(3),HEL*.96,.32,cloth=0,round_=.8,bone='Head');box('helmet',HC+np.array([s*.122,.006,.052]),(.008,.016,.016),np.eye(3),BLK*2,.4,.3,0,round_=.5,bone='Head')
    tube('helmet',[HC+[s*.121,-.045,.040],HC+[s*.100,-.072,.088],HC+[s*.050,-.078,.118]],.0050,BLK*1.5,.6,seg=6,bone='Head')
grid('helmet',3,20,lambda u,v:H((v-.5)*2.5,.34+.30*u,1.045-.02*abs(u-.5)),HEL*.92,.28,0,0,out=HC,bone='Head') # visor housing
for e0,e1 in((.34,.34),(.64,.64)):grid('helmet',1,20,lambda u,v:H((v-.5)*2.5,e0,1.0+.040*u),HEL*.8,.4,0,0,out=HC+[0,-1 if e0>.5 else 1,0],bone='Head')
grid('visor',8,24,lambda u,v:H((v-.5)*2.35,-.34+.74*u-.10*abs(v-.5)*(1-u),1.030),[.030,.020,.010],.045,.85,0,out=HC,bone='Head')
m=HC+np.array([0,-.078,.118])
def mask(u,v):
    a=v*2*math.pi;r=[(.046,.050,-.030),(.046,.050,-.004),(.040,.043,.020),(.030,.031,.036),(.018,.018,.043),(.0,.0,.044)][int(round(u*5))];return m+np.array([r[0]*math.cos(a),r[1]*math.sin(a)*(1.1 if math.sin(a)<0 else .95),r[2]-.016*abs(math.sin(a))*(r[0]>.02)*(math.sin(a)>0)])
grid('mask',5,20,mask,[.050,.054,.048],.55,0,.1,out=m+[0,0,-.02],bone='Head');box('mask',m+[0,-.012,.046],(.017,.017,.008),np.eye(3),BLK*2.2,.4,.3,0,round_=.8,bone='Head')
C1=surf(.075,ys-.13,1,.040);hs=[m+[0,-.040,.030],m+[.010,-.085,.040],m+[.035,-.150,.035],C1+[.0,.045,.008],C1];V0=len(OUTV);tube('mask',hs,lambda t:.0125+.0016*math.sin(t*150),BLK*2.0,.7,seg=10,sub=12,near=1)
v=OUTV[V0];hw=np.clip((v[:,1]-(C1[1]+.02))/(m[1]-C1[1]-.05),0,1);v[:,12:]/=v[:,12:].sum(1,keepdims=True);v[:,12:]*=(1-hw)[:,None];v[:,12+5]+=hw
# the G-suit's hose at the left hip
p=surf(.125,yh+.10,1,.012);tube('gsuit',[p,p+[.022,-.03,.018],p+[.030,-.10,.012],p+[.028,-.165,.004]],.0105,BLK*1.8,.65,seg=8,sub=6,near=1)
# ---------------------------------------------------------------- recorded motion: world rotations relative to the recording's rest pose (+Y up, +Z ahead) -> local rotations of this skeleton
js=open(JS,errors='ignore').read()
def qm(a,b):x,y,z,w=a;X,Y,Z,W_=b;return np.array([w*X+x*W_+y*Z-z*Y,w*Y-x*Z+y*W_+z*X,w*Z+x*Y-y*X+z*W_,w*W_-x*X-y*Y-z*Z])
qc=lambda q:np.array([-q[0],-q[1],-q[2],q[3]])
def qr(q,v):t=2*np.cross(q[:3],v);return v+q[3]*t+np.cross(q[:3],t)
def arc(a,b):a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);q=np.array([*c,1+np.dot(a,b)]);return q/np.linalg.norm(q)
CH={7:8,8:9,11:12,12:13,14:15,15:16,17:18,18:19};END={9:joint('finger3-1.L____head')-HEAD[9],13:joint('finger3-1.R____head')-HEAD[13],16:joint('foot.L____tail')-HEAD[16],19:joint('foot.R____tail')-HEAD[19]}
LEG=HEAD[14,1]-low
def clipm(name):
    i=js.index(name+':{duration:');e=js.index('bias:{',i);e2=js.index('}',e);h=js[i:e2+1];g=lambda pat:re.search(pat,h).group(1);num=lambda s:[float(x) for x in s.split(',')]
    rot=np.frombuffer(base64.b64decode(g(r'rot:`([^`]+)`')),'<i2').reshape(-1,20,4).astype(float);hips=np.frombuffer(base64.b64decode(g(r'hips:`([^`]+)`')),'<i2').reshape(-1,3)/1e4;bn=re.findall(r'`(\w+)`',g(r'bones:\[([^\]]+)\]'));rot/=np.linalg.norm(rot,axis=2,keepdims=True)
    D={m[0]:np.array(num(m[1])) for m in re.findall(r'(\w+):\[([-\d.e,]+)\]',h[h.index('dir:{'):h.index('bias:{')])};BS={m[0]:np.array(num(m[1])) for m in re.findall(r'(\w+):\[([-\d.e,]+)\]',h[h.index('bias:{'):])}
    tr=re.search(r'travel:\[([^\]]+)\]',h[:400]);tr=num(tr.group(1)) if tr else [0,0,0];C={}
    for b,n in enumerate(NAMES):
        o=(HEAD[CH[b]]-HEAD[b]) if b in CH else END.get(b);q=np.array([0,0,0,1.]);
        if n in D:q=arc(o,D[n])
        q=qm(BS[n],q) if n in BS else q
        if n.endswith('Foot'):r=math.atan2(o[0],o[2]);a=max(-.07,min(.07,r))-r;q=qm(np.array([0,math.sin(a/2),0,math.cos(a/2)]),q)
        if n.endswith('Leg'):
            sg=1 if n[0]=='L' else -1;l=14 if sg>0 else 17;s=math.atan2((HEAD[l+2,0]-HEAD[l,0])*sg,HEAD[l,1]-HEAD[l+2,1]);a=sg*(s-max(.07,min(.113,s)));q=qm(np.array([0,0,math.sin(a/2),math.cos(a/2)]),q)
        C[n]=q/np.linalg.norm(q)
    nf=len(rot);L=np.zeros((nf,20,4));wp=np.zeros((nf,20,3))
    for f in range(nf):
        R=[qm(rot[f,bn.index(n)],C[n]) for n in NAMES]
        for b in range(20):
            L[f,b]=R[b] if PAR[b]<0 else qm(qc(R[PAR[b]]),R[b]);wp[f,b]=np.array([hips[f,0]*LEG,0,hips[f,2]*LEG]) if PAR[b]<0 else wp[f,PAR[b]]+qr(R[PAR[b]],HEAD[b]-HEAD[PAR[b]])
    # feet on the floor: lowest point of the two soles, then the recorded rise and fall
    y=hips[:,1]*LEG;sol=[]
    for f in range(nf):
        R=[qm(rot[f,bn.index(n)],C[n]) for n in NAMES];m_=1e9
        for b,s in((16,'L'),(19,'R')):
            for p in(joint(f'foot.{s}____tail')*[1,0,1]+[0,low,0],HEAD[b]*[1,0,1]+[0,low,-.045]):m_=min(m_,wp[f,b,1]+y[f]+qr(R[b],p-HEAD[b])[1])
        sol.append(m_)
    y=y-np.sort(sol)[max(0,int(nf*.04))];return dict(name=name,dur=float(g(r'duration:([\d.]+)')),speed=tr[2]*LEG/float(g(r'duration:([\d.]+)')),L=L,y=y,x=hips[:,0]*LEG,z=(hips[:,2]-np.linspace(0,0,nf))*LEG,wp=wp)
CL=[]
for n in('walk','run','turn_360'):
    c=clipm(n);L=c['L'];nf=len(L)
    if n=='turn_360': # he stands still before he turns: two seconds of that, there and back, is the idle
        L=L[:61];c['y']=c['y'][:61];c['x']=c['x'][:61]*0;c['dur']=1.0;nf=61;c['name']='idle';c['speed']=0
    else: # start both with the left foot furthest ahead, so that they can be mixed
        L=L[:-1];a=int(np.argmax(c['wp'][:-1,16,2]-c['wp'][:-1,0,2]));L=np.roll(L,-a,0);c['y']=np.roll(c['y'][:-1],-a);c['x']=np.roll(c['x'][:-1],-a);nf-=1
    st=2 if n!='turn_360' else 6;L=L[::st];c['y']=c['y'][::st];c['x']=c['x'][::st]
    for b in range(20):
        for f in range(1,len(L)):
            if np.dot(L[f,b],L[f-1,b])<0:L[f,b]*=-1
    c['L']=L;c['x']=c['x']-c['x'].mean();CL.append(c);print(c['name'],len(L),'frames',round(c['dur'],3),'s',round(c['speed'],2),'m/s','hips',c['y'].min().round(3),c['y'].max().round(3))
# ---------------------------------------------------------------- write
V=np.concatenate(OUTV);order={};I=np.concatenate(OUTI);names_=[];s=0;G={}
for n,_,c in PARTS:G.setdefault(n,[]).append(I.reshape(-1)[s:s+c]);s+=c
ix=[];groups={}
for n,l in G.items():a=np.concatenate(l);groups[n]=[sum(map(len,ix)),len(a)];ix.append(a)
ix=np.concatenate(ix).astype('<u2');assert len(V)<65536
w=V[:,12:];w=w/np.maximum(w.sum(1,keepdims=True),1e-9);o=np.argsort(-w,1)[:,:4];wv=np.take_along_axis(w,o,1);wv/=wv.sum(1,keepdims=True);wb=np.floor(wv*255).astype(int);wb[:,0]+=255-wb.sum(1)
c16=lambda a:np.clip(np.round(a),-32767,32767).astype('<i2');c8=lambda a:np.clip(np.round(a),-127,127).astype('i1')
secs=[('pos',c16(np.concatenate([V[:,:3]/2*32767,V[:,:1]*0],1))),('nrm',c8(np.concatenate([V[:,3:6]*127,V[:,:1]*0],1))),('col',np.round(np.sqrt(np.clip(np.concatenate([V[:,6:9],V[:,11:12]**2],1),0,1))*255).astype('u1')),('rm',np.round(np.concatenate([V[:,9:11],V[:,:2]*0],1)*255).astype('u1')),('ji',o.astype('u1')),('jw',wb.astype('u1')),('idx',ix)]
for c in CL:secs+=[(c['name'],c16(c['L']*32767)),(c['name']+'H',np.stack([c['y'],c['x']],1).astype('<f4'))]
head_={'n':len(V),'names':NAMES,'parent':PAR,'head':HEAD.round(5).tolist(),'floor':round(float(low),4),'groups':groups,'clips':{c['name']:{'frames':len(c['L']),'dur':c['dur'],'speed':round(c['speed'],3)} for c in CL},'secs':{}};b=b''
for n,a in secs:
    b+=b'\0'*(-len(b)%4);head_['secs'][n]=[len(b),int(a.size),a.dtype.str];b+=a.tobytes()
h=json.dumps(head_,separators=(',',':')).encode();h+=b' '*(-len(h)%4);raw=struct.pack('<I',len(h))+h+b;z=gzip.compress(raw,9,mtime=0);open(OUT,'wb').write(z);print('vertices',len(V),'triangles',len(ix)//3,{k:v[1]//3 for k,v in groups.items()},'bytes',len(raw),'->',len(z))
