# pack.py name in.f32 W H cols rows gap quality  [frame indices...]   -> ../<name>{A,B,C,M}.bin + meta.json
# Grey WebP pictures of three stacked planes (alpha,right,left / top,bottom,front / back,temperature,-); rows are stored bottom first.
import numpy as np,sys,json,io,os
from PIL import Image
name,fn,W,H,cols,rows,gap,Q=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6]),float(sys.argv[7]),int(sys.argv[8])
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');a=np.memmap(fn,np.float32,mode='r').reshape(-1,10,H,W)
fr=[int(x) for x in sys.argv[9:]] or list(range(cols*rows));per=name=='plume'
def down(x):return (x[0::2,0::2]+x[1::2,0::2]+x[0::2,1::2]+x[1::2,1::2])/4
def fill(p,al):# replace what is invisible by its smooth surroundings: compresses well and never bleeds
    w=np.clip(al*4,0,1)**2+1e-6;lv=[(p*w,w)]
    while min(lv[-1][0].shape)>=8 and lv[-1][0].shape[0]%2==0 and lv[-1][0].shape[1]%2==0:lv.append((down(lv[-1][0]),down(lv[-1][1])))
    c=lv[-1][0]/lv[-1][1]
    for q,w2 in lv[-2::-1]:
        c=np.repeat(np.repeat(c,2,0),2,1);k=np.clip(w2*1.0,0,1);c=(q/w2)*k+c*(1-k)
    return c
sheet=np.zeros((8,rows*H,cols*W),np.float32);mw,mh=W//8,H//8;mv=np.zeros((rows*mh,cols*mw,2),np.float32)
for n,k in enumerate(fr):
    f=np.array(a[k]);al=np.clip((f[0]-.012)/.985,0,1);r,c=divmod(n,cols)
    if not per:# nothing may touch the frame
        e=np.minimum(np.minimum(np.arange(W),np.arange(W)[::-1])[None,:]/W,np.minimum(np.arange(H),np.arange(H)[::-1])[:,None]/H);al=al*np.clip(e/.045,0,1)
    P=[al]+[fill(f[i],al) for i in (1,2,3,4,5,6,7)]
    for i,p in enumerate(P):sheet[i,r*H:(r+1)*H,c*W:(c+1)*W]=p[::-1]
    for i in (0,1):
        m=fill(f[8+i],al).reshape(mh,8,mw,8).mean((1,3));mv[r*mh:(r+1)*mh,c*mw:(c+1)*mw,i]=m[::-1]
scale=1.5 if per else float(np.percentile(np.abs(mv),99.7)*gap*2.2);
if per:enc=mv/1.5/2
else:mv[...,1]*=W/H;enc=mv*gap/scale
np.clip(np.rint((enc+.50196)*255),0,255).astype('uint8').tofile(f'{out}/{name}M.bin')
u8=lambda x:np.clip(np.rint(x*255),0,255).astype('uint8');sz=[]
for s,ids in(('A',(0,1,2)),('B',(3,4,5)),('C',(6,7))):
    st=[u8(sheet[i]) for i in ids]
    while len(st)<3:st.append(np.zeros_like(st[0]))
    b=io.BytesIO();Image.fromarray(np.concatenate(st,0)).convert('RGB').save(b,'WEBP',quality=Q,method=6);open(f'{out}/{name}{s}.bin','wb').write(b.getvalue());sz.append(len(b.getvalue())//1024)
mj=f'{out}/meta.json';M=json.load(open(mj)) if os.path.exists(mj) else {}
M[name]=dict(cols=cols,rows=rows,frames=len(fr),gap=gap,mvScale=round(scale,4),mw=cols*mw,mh=rows*mh);json.dump(M,open(mj,'w'));print(name,sz,'KB mv',os.path.getsize(f'{out}/{name}M.bin')//1024,M[name],sheet.shape)
