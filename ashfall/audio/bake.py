#!/usr/bin/env python3
"""Makes the game's sounds (audio/sfx/*.mp3) out of public domain recordings. Only needed to change them. Sources: CREDITS.md.
  python3 bake.py <folder with the recordings as mono 44.1 kHz wav>      needs numpy and ffmpeg
Loops are written with PAD seconds of themselves before and after, because mp3 adds silence at both ends: play them from PAD to PAD+length (audio.js)."""
import sys,os,wave,subprocess,numpy as np
SRC=sys.argv[1];OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'sfx');os.makedirs(OUT,exist_ok=True);R=44100;PAD=.12;rng=np.random.default_rng(7)
def rd(n):
    w=wave.open(os.path.join(SRC,n+'.wav'));return np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)/32768
def rate(x,k): # like a tape: k<1 lower and longer
    n=int(len(x)/k);return np.interp(np.arange(n)*k,np.arange(len(x)),x)
def eq(x,pts): # gain curve in dB over frequency, zero phase
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/R);lf=np.log2(np.maximum(f,10));g=np.interp(lf,np.log2([p[0] for p in pts]),[p[1] for p in pts]);return np.fft.irfft(X*10**(g/20),len(x))
def noise(n):return rng.standard_normal(n)
def rms(x):return np.sqrt((x**2).mean())+1e-9
def lev(x,db):return x*10**(db/20)/rms(x)
def peak(x,p):return x*p/np.abs(x).max()
def soft(x,d=1.):return np.tanh(x*d)/np.tanh(d)
def fade(x,a=.002,b=.05):
    x=x.copy();n=int(a*R);m=int(b*R);x[:n]*=np.linspace(0,1,n);x[-m:]*=np.linspace(1,0,m)**2;return x
def loop(x,sec,xf=1.0): # seamless: the end is mixed into the beginning with equal power
    n=int(sec*R);k=int(xf*R);assert len(x)>=n+k,(len(x)/R,sec);y=x[:n].copy();t=np.linspace(0,np.pi/2,k);y[:k]=y[:k]*np.sin(t)+x[n:n+k]*np.cos(t);return y
def slow(n,hz,depth): # slow random swelling, periodic over n
    k=max(2,int(n/R*hz));X=np.zeros(n//2+1,complex);X[1:k]=rng.standard_normal(k-1)+1j*rng.standard_normal(k-1);y=np.fft.irfft(X,n);return 10**(depth*y/np.abs(y).max()/20)
def lp(x,f0,f1=None,order=2): # low-pass that may sweep
    f=np.geomspace(f0,f1 or f0,len(x));y=x
    for _ in range(order):
        a=1-np.exp(-2*np.pi*f/R);o=np.empty_like(y);s=0.
        for i in range(len(y)):s+=a[i]*(y[i]-s);o[i]=s
        y=o
    return y
def put(y,x,at,g=1.):
    i=int(at*R);n=min(len(x),len(y)-i)
    if n>0:y[i:i+n]+=x[:n]*g
def save(name,x,kb=80,lp_=True,looped=False):
    if looped:k=int(PAD*R);x=np.concatenate([x[-k:],x,x[:k]])
    x=np.clip(x,-.985,.985);p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(R),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',f'{kb}k',os.path.join(OUT,name+'.mp3')],stdin=subprocess.PIPE);p.communicate((x*32767).astype('<i2').tobytes());print(f"{name:10} {len(x)/R:5.2f}s rms {20*np.log10(rms(x)):.1f} peak {np.abs(x).max():.2f} {os.path.getsize(os.path.join(OUT,name+'.mp3'))//1024} KB")
def shots(names,thr=.25,ln=.11): # single reports, cut from the recordings at their onsets
    o=[]
    for n in names:
        x=rd(n);i=0
        while i<len(x)-int(ln*R):
            if abs(x[i])>thr:s=max(0,i-int(.0015*R));o.append(peak(fade(x[s:s+int(ln*R)],.0005,.04),1));i+=int(.16*R)
            else:i+=1
    return o
# ---- engine: two recorded aircraft, one a little slower than the other, with the upper part of the exhaust that the recordings lost
L=9.;n=int((L+1)*R);a1,a2=rd('airplane-1'),rd('airplane-2');a=lev(a1[:n],-16)+lev(rate(a2,.93)[:n],-20)
hiss=eq(noise(n),[(20,-60),(200,-22),(500,-9),(1200,-6),(3000,-10),(7000,-19),(16000,-36)])*slow(n,5,1.6);m=rd('Wind-Gust-Corridor');wx=eq(rate(m,1.5)[:n],[(20,-20),(150,0),(3000,2),(12000,-8)])
save('engine',peak(loop(eq(a,[(20,-14),(45,-3),(90,0),(300,3),(900,5),(4000,4),(16000,0)])+lev(hiss,-21)+lev(wx,-29),L),.72),88,looped=True)
# ---- afterburner: the same aircraft at two thirds of the speed, thunder underneath, and crackle: steep shocks with slow tails, which is what a fighter at full power sounds like
n=int((L+1)*R);b=lev(rate(a1,.62)[:n],-15);r=rd('Thunder-Distant-Rumble');b+=lev(rate(r[int(6*R):],.9)[:n],-20)
tear=eq(noise(n),[(20,-60),(70,-10),(160,0),(400,-2),(1200,-7),(4000,-15),(14000,-34)])*slow(n,9,2.6)
ck=np.zeros(n);t=0.;K=int(.016*R);z=np.arange(K)/R
while t<(L+1)-.03:
    w=rng.uniform(.0012,.0042);p=(1-z/w)*np.exp(-z/w*1.1);put(ck,p*rng.pareto(3.2)*.5+p*.25,t);t+=rng.exponential(1/130)
cs=rd('Thunder-Close-Strike')[:int(.35*R)];ck=eq(ck,[(20,-30),(90,-6),(300,0),(1500,2),(5000,-2),(14000,-14)])
save('burner',peak(soft(loop(b+lev(tear,-19)+lev(ck,-20),L),1.5),.86),88,looped=True)
# ---- turbine: blade tones that wander a little, and the air around them
L=4.;n=int(L*R);t=np.arange(n)/R;w=np.zeros(n)
for f,g in((2350,1.),(2356,.7),(3120,.35),(4700,.28),(1175,.25),(3525,.16)):f=round(f*L)/L;w+=g*np.sin(2*np.pi*f*t+3*(slow(n,3,1)-1)+rng.uniform(0,6))*slow(n,4,3)
band=np.fft.rfft(noise(n));f=np.fft.rfftfreq(n,1/R);band=np.fft.irfft(band*(np.exp(-((f-2400)/190)**2)+.5*np.exp(-((f-4750)/380)**2)),n);save('turbine',peak(lev(w,-20)+lev(band,-19),.5),64,looped=True)
# ---- gun: recorded reports at 80 a second, none like the other, through the body of the jet
S=shots(['gunshot-1','gunshot-2','gunshot-3','gunshot-4']);print('reports',len(S));RATE=80;N=160;L=N/RATE;n=int(L*R);g=np.zeros(n+R)
low=[lev(eq(rate(s,.42),[(20,-20),(60,0),(180,0),(500,-14),(3000,-40)]),-14) for s in S];mid=[rate(s,.72) for s in S]
for i in range(N):
    at=(i+rng.uniform(-.07,.07)+.1)/RATE;j=rng.integers(len(S));put(g,mid[j],at,rng.uniform(.75,1.05)*.5);put(g,low[j],at,rng.uniform(.8,1.1)*.9);put(g,S[rng.integers(len(S))],at+.0012,.16)
g[:R]+=g[n:n+R];g=g[:n];save('gun',peak(soft(eq(g,[(20,-20),(55,-2),(120,2),(400,3),(1500,8),(4000,8),(9000,2),(15000,-8)]),.9*1.4/np.abs(g).max()*1.6),.92),96,looped=True)
# the echo of a burst over open country, when the trigger is let go
n=int(2.6*R);e=np.zeros(n);src=np.zeros(int(.16*R))
for i in range(9):put(src,mid[i%len(mid)],i/RATE,.5)
th=rd('Thunder-Mid-Crack-Rumble');imp=noise(n)*np.exp(-np.arange(n)/R/.42);X=np.fft.irfft(np.fft.rfft(src,2*n)*np.fft.rfft(imp,2*n))[:n];X=eq(X,[(20,-20),(70,0),(500,-2),(1500,-10),(5000,-26)]);put(e,lev(X,-22),.02)
for d,q in((.13,.5),(.29,.3),(.47,.2)):put(e,eq(mid[int(d*100)%len(mid)],[(20,0),(500,-4),(3000,-26)]),d,q)
save('guntail',fade(peak(e*np.exp(-np.arange(n)/R/.8),.55),.004,.6),64)
# ---- missile: the charge, then the motor: loud and tearing, then only its low part as it gets away
fw=rd('firework-1');n=int(4.2*R);x=np.zeros(n);put(x,peak(fade(rate(fw[:int(.5*R)],.55),.001,.3),1),0,.75);put(x,peak(rate(S[0],.3),1),0,.6)
ro=rate(a1,1.25)[:n]*0+lev(eq(noise(n),[(20,-50),(80,-4),(250,0),(900,-1),(2500,-3),(6000,-8),(15000,-20)]),-13)*slow(n,16,3.2);ro+=lev(eq(rate(rd('whoosh-3'),.8)[:n] if len(rate(rd('whoosh-3'),.8))>=n else np.resize(rate(rd('whoosh-3'),.8),n),[(20,0),(3000,0),(12000,-10)]),-17)
t=np.arange(n)/R;env=np.clip(t/.05,0,1)*(np.exp(-t/.75)+.16*np.exp(-t/1.9));ro=lp(ro,13000,420,2)*env;k2=np.zeros(n)
tt=.03
while tt<1.6:w=rng.uniform(.001,.003);put(k2,(1-z/w)*np.exp(-z/w),tt,rng.pareto(3)*.5*np.exp(-tt/.6));tt+=rng.exponential(1/150)
save('missile',fade(peak(soft(x*.8+ro*3.2+k2*.35,1.3),.95),.0008,.8),96)
# ---- explosions: thunder that struck close by, slowed down, a deep blow under it, and what falls afterwards
cl,bo,ru,mi=rd('Thunder-Close-Strike'),rd('Boom-Low-Distant'),rd('Rubble-Debris-Crash'),rd('Thunder-Mid-Crack-Rumble')
BITE=[(20,-6),(60,0),(300,0),(900,4),(3000,7),(8000,4),(15000,-6)] # small speakers play nothing below 300 Hz
on=lambda x,t=.3:x[max(0,int(np.argmax(np.abs(x)>t*np.abs(x).max()))-int(.004*R)):]
n=int(4.2*R);x=np.zeros(n);put(x,lev(rate(on(cl),.72)[:n],-15),0);put(x,peak(rate(on(bo),.85),1),0,.75);put(x,lev(rate(on(ru),.8),-20),.16);put(x,peak(rate(S[2],.22),1),0,.5);save('blast1',fade(peak(soft(eq(x,BITE),1.7),.97),.0005,1.2),88)
n=int(4.4*R);x=np.zeros(n);put(x,lev(rate(on(mi,.5),.66)[:n],-16),0);put(x,peak(rate(on(bo),.7),1),0,.8);put(x,lev(rate(on(rd('firework-3')),.5),-19),.0);put(x,lev(on(ru),-22),.3);save('blast2',fade(peak(soft(eq(x,BITE),1.7),.97),.0005,1.3),88)
n=int(4.6*R);x=np.zeros(n);put(x,peak(rate(on(bo),.75),1),0,.7);put(x,lev(eq(rate(on(mi,.5),.6)[:n],[(20,0),(200,0),(700,-12),(3000,-40)]),-17),.02);save('far',fade(peak(x,.9),.004,1.5),56)
# ---- sonic boom: the two blows from nose and tail
n=int(3.*R);x=np.zeros(n);d=rate(on(bo),1.25);put(x,peak(d,1),0,.8);put(x,peak(d,1),.105,.8);put(x,peak(rate(S[1],.3),1),0,.5);put(x,peak(rate(S[3],.3),1),.105,.5);put(x,lev(rate(on(cl),.9)[int(.2*R):int(3.1*R)],-27),.15);save('sonic',fade(peak(soft(x,1.4),.97),.0005,1.),80)
# ---- the rest: thunder, wind, rain, metal, steps, flares, doors
tame=lambda x,db:soft(lev(x,db),1.)
save('thunder',fade(peak(tame(on(mi,.12)[:int(8*R)],-15),.9),.002,2.),64);save('thunder2',fade(peak(tame(on(rd('thunder-1'),.3),-14),.9),.002,1.),56)
w=rd('Wind-Gust-Corridor')[int(3.6*R):];w=w/np.maximum(.3,np.convolve(np.abs(w),np.ones(R)/R,'same')/np.abs(w).mean());save('wind',peak(loop(eq(w,[(20,-16),(120,-3),(500,2),(2500,6),(9000,3)]),8.),.7),72,looped=True)
save('rain',peak(tame(loop(eq(rd('Mid-Rain-Steady-Close')[int(2*R):],[(20,-30),(300,-8),(1500,0),(9000,3)]),7.),-15),.6),64,looped=True)
mh=on(rd('Metal-Hit'));save('metal',fade(peak(tame(rate(mh,.8)[:int(.5*R)],-16),.9),.0005,.25),72);save('slam',fade(peak(on(rd('Door-Metal-Slam'))[:int(.8*R)],.9),.0005,.3),64)
f3=on(rd('firework-3'));save('flare',fade(peak(f3[:int(.9*R)]+np.pad(rate(on(rd('firework-4')),1.1)[:int(.6*R)],(int(.07*R),0))[:int(.9*R)].copy() if False else f3[:int(.9*R)],.85),.0008,.4),72)
st=rd('steps');i=0;k=0
while i<len(st)-int(.3*R) and k<4:
    if abs(st[i])>.2:save(f'step{k+1}',fade(peak(tame(st[max(0,i-60):i+int(.24*R)],-17),.8),.001,.12),56);k+=1;i+=int(.4*R)
    else:i+=1
