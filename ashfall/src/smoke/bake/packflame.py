# packflame.py in.f32 W H cols rows quality first xfade  -> flameA.bin: brightness (alpha) over temperature, looping
import numpy as np,sys,json,io,os
from PIL import Image
fn,W,H,cols,rows,Q,xf=sys.argv[1],*map(int,sys.argv[2:8]);out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');a=np.memmap(fn,np.float32,mode='r').reshape(-1,10,H,W);n=cols*rows
S=np.zeros((2,rows*H,cols*W),np.float32)
e=np.minimum(np.minimum(np.arange(W),np.arange(W)[::-1])[None,:]/W/.05,np.arange(H)[:,None]/H/.05);e=np.minimum(e,(np.arange(H)[::-1])[:,None]/H/.03);e=np.clip(e,0,1)
for k in range(n):
    al=np.array(a[k][0]);te=np.array(a[k][7])
    if k<xf:w=(k+.5)/xf;b=a[n+k];al2=np.array(b[0]);te=(te*al*w+np.array(b[7])*al2*(1-w))/(al*w+al2*(1-w)+1e-5);al=al*w+al2*(1-w)
    r,c=divmod(k,cols);S[0,r*H:(r+1)*H,c*W:(c+1)*W]=(al*e)[::-1];S[1,r*H:(r+1)*H,c*W:(c+1)*W]=(te*np.clip(al*3,0,1))[::-1]
b=io.BytesIO();Image.fromarray(np.clip(np.concatenate([S[0],S[1]],0)*255,0,255).astype('uint8')).convert('RGB').save(b,'WEBP',quality=Q,method=6);open(f'{out}/flameA.bin','wb').write(b.getvalue())
mj=f'{out}/meta.json';M=json.load(open(mj)) if os.path.exists(mj) else {};M['flame']=dict(cols=cols,rows=rows,frames=n,gap=0,mvScale=0);json.dump(M,open(mj,'w'));print('flame',len(b.getvalue())//1024,'KB')
