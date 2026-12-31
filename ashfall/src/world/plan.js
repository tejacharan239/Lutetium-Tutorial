// The map: coast, rivers, hand-drawn arterials, the faces between them and how each face is filled. Pure maths in absolute metres, no three.js.
// Method: curved arterials form a planar graph. Every face of the graph is inset by the half widths of its roads; the junction corners it shares
// with its neighbours make roads, crossings and faces an exact partition of the map. A face is then cut by its own street pattern in a warped
// plane, so streets bend, and different faces have different grain. Faces are generated on demand (fillFace is a generator).
import {rng,hash,clamp,lerp,smooth} from '../core/rng.js';
import {AIRPORT,HALF,inAirport} from '../core/map.js';
import {hyp,area,centroid,inside,edgeDist,bbox,cut,strip} from './poly.js';
export {area,centroid,inside};
export const SEED=4711,WATER_Y=-2.4,RES_Y=52,FRAME=HALF+900;

// ---------------------------------------------------------------- noise
// hash(i,j,91) of core/rng.js written out: called millions of times while the map grows, so no argument arrays
const h2=(i,j)=>{let h=Math.imul(2166136261^i,16777619);h^=h>>>13;h=Math.imul(h^j,16777619);h^=h>>>13;h=Math.imul(h^91,16777619);h^=h>>>13;return(h>>>0)/4294967296};
export function vnoise(x,z){const i=Math.floor(x),j=Math.floor(z);let f=x-i,g=z-j;f=f*f*(3-2*f);g=g*g*(3-2*g);const a=h2(i,j),b=h2(i,j+1),p=a+(h2(i+1,j)-a)*f;return p+(b+(h2(i+1,j+1)-b)*f-p)*g}
const fbm=(x,z)=>vnoise(x,z)*.52+vnoise(x*2.1+9,z*2.1)*.27+vnoise(x*4.3,z*4.3+5)*.14+vnoise(x*9,z*9)*.07;

// ---------------------------------------------------------------- water
function spline(P,step){P=[P[0],...P,P[P.length-1]];const o=[];for(let i=1;i<P.length-2;i++){const[a,b,c,d]=[P[i-1],P[i],P[i+1],P[i+2]],n=Math.max(1,Math.ceil(hyp(c[0]-b[0],c[1]-b[1])/step));for(let k=0;k<n;k++){const t=k/n,f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);o.push([f(0),f(1),b.length>2?f(2):0])}}o.push(P[P.length-2].slice());return o}
const COAST=spline([[-30000,-9000],[-20000,-9300],[-15000,-8700],[-12800,-8900],[-11600,-8200],[-10700,-8650],[-9700,-8300],[-8900,-7500],[-8100,-7750],[-7000,-7950],[-5800,-7350],[-4700,-7600],[-3700,-7000],[-2700,-7150],[-1700,-6450],[-700,-6250],[300,-5650],[1000,-5000],[1750,-4500],[2250,-3850],[2750,-3250],[3050,-2550],[3700,-1950],[4450,-1050],[5200,-350],[5420,700],[5300,1900],[5050,2900],[5200,3900],[5700,4700],[5550,5700],[6000,6700],[6500,7700],[6200,8700],[6900,9700],[7500,10700],[7300,11800],[8000,13000],[8800,15500],[9500,20000],[9500,26000]],120);
// x, z, half width
export const RIVER=spline([[-8200,-2700,60],[-7300,-2600,60],[-6500,-2450,70],[-5600,-2100,80],[-4600,-1350,85],[-3500,-1500,90],[-2500,-2050,92],[-1500,-1900,95],[-600,-1380,95],[400,-1250,98],[1300,-1560,102],[2200,-1500,110],[3100,-1150,125],[3900,-1400,170],[5200,-1900,240],[6500,-2300,300]],110);
export const RIVER2=spline([[-14500,9300,14],[-11000,9500,16],[-9000,8900,18],[-7000,9100,22],[-5000,8700,25],[-3500,9000,27],[-1800,8500,30],[0,8750,33],[1800,8200,36],[3500,8500,42],[5000,8100,52],[6300,8150,80],[7500,8000,130]],110);
export const DOCKS=[[4900,250,650,80],[4900,840,650,80]]; // cx cz hx hz
// centre, radii, wobble phase
export const ISLES=[[8500,3700,1550,1080,.4],[7700,-3700,420,270,2],[10300,-700,560,380,1],[7600,-7300,1700,950,3]],LAKES=[[-8300,3600,950,520,1.3],[-1250,1800,250,115,.2]];
const blob=(e,x,z)=>{const a=e[2],b=e[3],p=e[4],m=a<b?a:b,dx=(x-e[0])/a,dz=(z-e[1])/b;if(dx*dx+dz*dz>9.001)return-2*m; // far outside, by far the most common case
  const d=hyp(dx,dz);if(d>3)return-2*m;const t=Math.atan2(dz,dx),r=1+.13*Math.sin(3*t+p)+.08*Math.sin(5*t+p*2.3)+.04*Math.sin(9*t+p);return(1-d/r)*m*(.8+.2*d)};
// segment table of a line, seven numbers each: start, direction, squared length, half width at the start and its change
const flat=L=>{if(L.f)return L.f;const f=L.f=new Float64Array(L.length*7);for(let i=0;i<L.length-1;i++){const a=L[i],b=L[i+1],ex=b[0]-a[0],ez=b[1]-a[1],k=i*7;f[k]=a[0];f[k+1]=a[1];f[k+2]=ex;f[k+3]=ez;f[k+4]=ex*ex+ez*ez;f[k+5]=a[2];f[k+6]=b[2]-a[2]}return f};
function segs(L,ids,x,z,o){const F=L.f||flat(L);let best=1e18,s=0,w=0,bi=0,bt=0;for(let n=0;n<ids.length;n++){const i=ids[n],k=i*7,X=x-F[k],Z=z-F[k+1],ex=F[k+2],ez=F[k+3];let t=(X*ex+Z*ez)/F[k+4];t=t<0?0:t>1?1:t;const dx=X-ex*t,dz=Z-ez*t,d=dx*dx+dz*dz;if(d<best){best=d;s=ex*dz-ez*dx;w=F[k+5]+F[k+6]*t;bi=i;bt=t}}if(best<1e18){o.i=bi;o.t=bt}o.d=Math.sqrt(best);o.s=s;o.w=w;return o}
const all=L=>[...Array(L.length-1).keys()],dec=L=>L.filter((_,i)=>i%5===0||i===L.length-1),DC=dec(COAST),DR=dec(RIVER),DQ=dec(RIVER2),aC=all(COAST),aR=all(RIVER),aQ=all(RIVER2),N={d:0,s:0,i:0,t:0,w:0};
function combine(v,r,q,x,z){for(let i=0;i<ISLES.length;i++)v=Math.max(v,blob(ISLES[i],x,z));v=Math.min(v,r,q);for(let i=0;i<LAKES.length;i++)v=Math.min(v,-blob(LAKES[i],x,z));if(x>4000&&x<6000&&z>0&&z<1200)for(const[a,b,h,k]of DOCKS){const dx=Math.abs(x-a)-h,dz=Math.abs(z-b)-k;v=Math.min(v,dx>0&&dz>0?hyp(dx,dz):Math.max(dx,dz))}return v}
// metres inland (> 0) or offshore (< 0): 200 m grid when far from a shore, nearby segments only when close
const GC=200,GN=151,G0=-15000;let GRID=null;const BK=new Map();
function bucket(L,ids,x,z,m){const o=[];for(const i of ids){const a=L[i],b=L[i+1],ex=b[0]-a[0],ez=b[1]-a[1],R=m+Math.max(a[2],b[2])+Math.abs(ex)+Math.abs(ez)+1;if(Math.abs(x-a[0])>R||Math.abs(z-a[1])>R)continue;const t=clamp(((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez));if(hyp(x-a[0]-ex*t,z-a[1]-ez*t)<m+Math.max(a[2],b[2]))o.push(i)}return o}
function exact(x,z,c,r,q,far,C=COAST,R=RIVER,Q=RIVER2){let v=far;if(c.length){segs(C,c,x,z,N);v=N.s>0?N.d:-N.d}let a=1e9,b=1e9;if(r.length){segs(R,r,x,z,N);a=N.d-N.w}if(q.length){segs(Q,q,x,z,N);b=N.d-N.w}return combine(v,a,b,x,z)}
let LX=NaN,LZ=NaN,LV=0; // the same point is often asked for several times in a row (height, beach, free ground)
export function land(x,z){if(x===LX&&z===LZ)return LV;const v=land0(x,z);LX=x;LZ=z;return LV=v}
function land0(x,z){if(!GRID){GRID=new Float32Array(GN*GN);const c=all(DC),r=all(DR),q=all(DQ);for(let j=0;j<GN;j++)for(let i=0;i<GN;i++)GRID[j*GN+i]=exact(G0+i*GC,G0+j*GC,c,r,q,0,DC,DR,DQ)}
  const u=(x-G0)/GC,v=(z-G0)/GC,i=Math.floor(u),j=Math.floor(v);if(i<0||j<0||i>=GN-1||j>=GN-1)return exact(x,z,aC,aR,aQ,0);const f=u-i,g=v-j,k=j*GN+i,r=(GRID[k]*(1-f)+GRID[k+1]*f)*(1-g)+(GRID[k+GN]*(1-f)+GRID[k+GN+1]*f)*g;if(Math.abs(r)>300)return r;
  const e=j*GN+i;let B=BK.get(e);if(!B){const X=G0+(i+.5)*GC,Z=G0+(j+.5)*GC;segs(COAST,aC,X,Z,N);BK.set(e,B={c:bucket(COAST,aC,X,Z,620),r:bucket(RIVER,aR,X,Z,620),q:bucket(RIVER2,aQ,X,Z,620),far:N.s>0?620:-620})}return exact(x,z,B.c,B.r,B.q,B.far)}
export function riverAt(x,z,o={},L=RIVER){segs(L,L===RIVER?aR:aQ,x,z,N);const a=L[N.i],b=L[N.i+1];o.d=N.d;o.half=N.w;o.x=lerp(a[0],b[0],N.t);o.z=lerp(a[1],b[1],N.t);const l=hyp(b[0]-a[0],b[1]-a[1]);o.dx=(b[0]-a[0])/l;o.dz=(b[1]-a[1])/l;return o}
// Width of the sloping beach between the land edge of the city and the water; 0 = quay wall.
export function beach(x,z){if(x>4000&&z>-1500&&z<3700||Math.abs(z+1600)<900&&x>-6000&&x<4300)return 0;const n=z<-3300?-3300-z:z>3900?z-3900:x<-6500?-6500-x:0;return 62*smooth(0,500,n)*(hyp((x+1250),(z-1800))<500?0:1)}

// ---------------------------------------------------------------- roads. class: A 78 m of roadway, B 52, P 56, F elevated freeway, R railway, C collector, N country road, S street, L lane, T farm track
export const HS={A:39,B:26,F:30,R:16,P:28,C:13,N:5.5,S:7.5,L:4,T:2.2,X:0},SW={A:14,B:8,F:7,R:5,P:8,C:6,N:2,S:0,L:0,T:0,X:0};
const offs=(L,d,a,b)=>{const o=[];for(let i=a;i<=b;i+=1){const p=L[i],q=L[Math.min(L.length-1,i+1)],r=L[Math.max(0,i-1)],ex=q[0]-r[0],ez=q[1]-r[1],l=hyp(ex,ez);o.push([p[0]-ez/l*(d+(p[2]||0)*Math.sign(d)),p[1]+ex/l*(d+(p[2]||0)*Math.sign(d))])}return o.filter((_,i)=>i%4===0||i===o.length-1)};
const ix=(L,x,z)=>segs(L,all(L),x,z,N).i;
const F=FRAME+100;
const R0=[
 ['A1','Meridian Avenue','A',[[0,3372],[0,2400],[0,1200],[0,0],[0,-1200],[0,-2600],[-60,-3700],[-260,-4800],[-560,-5700],[-640,-6010]],{bridge:'truss'}],
 ['PN','Airport Boulevard','P',[[-1028,3372],[628,3372]],{straight:1}],['PE','East Gate','B',[[628,3372],[628,6828]],{straight:1}],['PS','South Fence Road','B',[[628,6828],[-1028,6828]],{straight:1}],['PW','West Gate','B',[[-1028,6828],[-1028,3372]],{straight:1}],
 ['F1','Ring Freeway','F',[[-F,4900],[-11000,4950],[-9900,3900],[-9400,2700],[-8000,2550],[-6200,2750],[-4200,2560],[-2100,2390],[0,2250],[1700,2140],[3250,2000],[3560,1950],[3890,1880]]],
 ['F2','Harbour Freeway','F',[[6900,F],[6350,11500],[5700,10200],[5000,8900],[4650,7600],[4150,6300],[3650,4900],[3370,3372],[3250,2000],[3120,700],[3000,-1130],[2800,-2000],[2560,-2700],[2400,-3150]],{bridge:'freeway'}],
 ['A2','Harbour Diagonal','A',[[0,-500],[700,-330],[1650,-40],[2500,230],[3300,420],[4180,560]]],
 ['A3','Westend Avenue','A',[[0,-500],[-800,-330],[-1700,-120],[-2500,130],[-3300,290],[-4300,420],[-5300,760],[-5750,850]]],
 ['A7','Bridge Street','A',[[1700,2140],[1660,1300],[1590,500],[1650,-300],[1750,-1000],[1810,-1566],[1860,-2200],[1980,-3000],[2120,-3560]],{bridge:'suspension'}],
 ['A4','Bay Avenue','A',[[0,-2350],[560,-2850],[1080,-3420],[1480,-3960],[1590,-4260]]],
 ['A6','Foundry Road','B',[[-2230,3420],[-2110,2390],[-2230,1150],[-2230,100],[-2090,-1000],[-2005,-2043],[-1960,-2900],[-2080,-3800],[-2420,-4800],[-2500,-5700],[-2650,-6800]],{bridge:'truss'}],
 ['A8','Ridge Road','B',[[-4500,3270],[-4330,2570],[-4080,1500],[-4260,430],[-4420,-500],[-4379,-1316],[-4250,-2200],[-4600,-3300],[-4720,-3950],[-4500,-5200],[-4750,-6300],[-4700,-7270]],{bridge:'arch'}],
 ['A5','Cathedral Street','B',[[-60,-3700],[-900,-3560],[-1980,-3700],[-3200,-4050],[-4720,-3950],[-5950,-4150]]],
 ['A5x','Upland Road','N',[[-5950,-4150],[-7400,-4500],[-8900,-4300],[-10400,-5000],[-F,-5400]]],
 ['R1','Eastern Railway','R',[[-F,1500],[-10800,1350],[-9000,1650],[-7200,1350],[-5800,1500],[-4080,1290],[-2250,1137],[-660,1217],[900,1295],[2100,1400],[3150,1470],[3990,1480]]],
 ['WR','Westmere Road','B',[[-1028,3372],[-2230,3420],[-3400,3180],[-4500,3270],[-5850,3380]]],['WRx','Lake Road','N',[[-5850,3380],[-6800,4000],[-7600,4650],[-9000,4600],[-10160,4540]]],
 ['ER','Eastshore Road','B',[[628,3372],[1900,3440],[3370,3372],[4300,3480],[4880,3640]]],
 ['A9','Southfields Road','B',[[-1028,5100],[-2100,4980],[-3260,5150],[-4600,4850],[-5900,5050]]],['A9x','Holt Road','N',[[-5900,5050],[-7400,5700],[-9000,6050],[-10700,6500],[-F,6300]]],
 ['AE','Moorgate','B',[[628,5150],[1300,5230],[1960,5120],[2900,5320],[3780,5200],[4700,5270],[5330,5280]]],
 ['AA','Kiln Lane','B',[[-3400,3180],[-3330,4100],[-3260,5150],[-3500,6100],[-3400,7050]]],['AAx','Thornbury Road','N',[[-3400,7050],[-3700,8100],[-3560,9000],[-3250,10200],[-3500,11600],[-3400,F]]],
 ['AB','Moor Road','B',[[1900,3440],[2050,4300],[1960,5120],[1780,6100],[2000,7020]]],['ABx','Fenwick Road','N',[[2000,7020],[1750,8200],[2050,9300],[1850,10300],[2250,11700],[2100,F]]],
 ['SW','Southern Ring','B',[[-1028,6828],[-2200,6950],[-3400,7050],[-4700,7150]]],['SWx','Mill Road','N',[[-4700,7150],[-6100,7500],[-7800,7300],[-9600,7950],[-F,8000]]],['SE','Southern Ring East','B',[[628,6828],[2000,7020],[3300,7150],[4470,7130],[5300,7060],[5950,7060]]],
 ['A0','Saltway','N',[[-200,6828],[-120,7800],[-300,8740],[-150,9700],[180,10900],[0,F]]],
 ['XS','Downs Road','N',[[-F,10900],[-10800,10700],[-9000,10500],[-7000,10700],[-5000,10250],[-3250,10200],[-1500,10050],[180,10300],[1850,10300],[3500,10550],[5850,10500],[7000,10350]]],
 ['WF','Ridge Foot Road','C',[[-6100,-7100],[-6000,-5800],[-5950,-4150],[-5650,-3000],[-5480,-2060],[-5450,-900],[-5750,850],[-5800,1500],[-5900,2720],[-5850,3380],[-5900,5050],[-5700,6200],[-6100,7500]]],['WFx','Combe Road','N',[[-6100,7500],[-6400,8700],[-6000,9700],[-7000,10700],[-6700,F]]],
 ['WX','High Moor Road','N',[[-9100,-7650],[-9500,-6400],[-8900,-4300],[-9500,-3000],[-10100,-1300],[-9700,200],[-9300,1600],[-9900,3000],[-10300,4950],[-9700,6200],[-9600,7950],[-9200,9000],[-9000,10500],[-9500,F]]],
 ['WM','West Road','N',[[-5750,850],[-7000,650],[-8300,250],[-9700,200],[-11400,-300],[-F,-200]]],
 ['NM','Northmoor Road','N',[[-F,-3000],[-11300,-3300],[-9500,-3000]]],
 ['EN','North Embankment','C',offs(RIVER,-175,ix(RIVER,-5480,-2060),ix(RIVER,3000,-1200)),{raw:1}],['ES','South Embankment','C',offs(RIVER,175,ix(RIVER,-5480,-2060),ix(RIVER,3260,-1180)),{raw:1}],
 ['CN','Bay Shore Drive','C',offs(COAST,250,ix(COAST,-6100,-7450),ix(COAST,2700,-3300)),{raw:1}],['CNx','Cliff Road','N',offs(COAST,270,ix(COAST,-12950,-8900),ix(COAST,-6100,-7450)),{raw:1}],
 ['CE','East Shore Road','C',offs(COAST,260,ix(COAST,5150,3650),ix(COAST,6900,9700)),{raw:1}],['CEx','Saltmarsh Road','N',offs(COAST,280,ix(COAST,6900,9700),ix(COAST,8000,13000)),{raw:1}],
 ['HQ','Dock Road','C',[[4300,3480],[3920,3080],[3820,2300],[3930,1500],[4130,1050],[4190,540],[4080,-200],[3680,-700],[3010,-985]]],
 ['Q1','Mid Ring East','C',[[0,1850],[800,1760],[1640,1750]]],['Q2','Eastgate','C',[[1590,560],[2300,900],[3140,980]]],['Q3','Canal Street','C',[[-2230,560],[-3300,820],[-4150,860]]],['Q4','Kings Way','C',[[-2230,-500],[-1300,-780],[-640,-1190]]],['Q5','Northgate','C',[[-1960,-2880],[-900,-3050],[0,-2950]]],
 ['Q6','Westbank Road','C',[[-2060,-3500],[-3100,-2900],[-4300,-2700],[-5650,-3000]]],['Q7','Larch Road','C',[[-2480,-5400],[-3500,-5250],[-4500,-5200],[-6000,-5400]]],['Q8','Bayside','C',[[-370,-5150],[-1300,-4900],[-2350,-4600]]],['Q9','Eastmoor','C',[[1880,4350],[2900,4250],[3580,4400]]],['QA','Southgate','C',[[-3400,6500],[-2300,6050],[-1028,6100]]],['QB','Weavers','C',[[628,6050],[1200,6100],[1780,6100]]],['QC','Harbour Lane','C',[[3680,4500],[4500,4400],[5270,4450]]],['QD','Ferry Lane','C',[[4060,6100],[4900,6250],[5560,6300]]],['QE','Orchard Road','C',[[-3300,4300],[-4400,4150],[-5870,4200]]],['QF','Willow Road','C',[[-3500,6100],[-4700,6000],[-5700,6200]]],['QG','Priory Road','C',[[-150,-4250],[700,-4080],[1480,-3960]]],['QH','Station Road','C',[[-5470,-300],[-4900,-150],[-4400,-350]]],['QI','Abbey Road','C',[[-2090,-900],[-3100,-650],[-4400,-650]]],
 ['IB','Gannet Bridge','B',[[4880,3640],[5600,3560],[6500,3500],[7250,3560],[7900,3620]],{isle:1}],['I1','Isle Ring','C',[[7900,3620],[8300,3150],[9000,3150],[9450,3650],[9100,4200],[8300,4280],[7900,3620]]],['I2','Isle Road','C',[[7900,3620],[8700,3640],[9450,3650]]]];
// centre line with running length and mitred normals. n points to the right of travel... (dx,dz) -> (-dz,dx)
export function mkRoad(o,pts){const n=pts.length,S=[0],nx=[],nz=[];for(let i=1;i<n;i++)S.push(S[i-1]+hyp(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));for(let i=0;i<n;i++){const a=pts[Math.max(0,i-1)],b=pts[i],c=pts[Math.min(n-1,i+1)];let ux=b[0]-a[0],uz=b[1]-a[1],vx=c[0]-b[0],vz=c[1]-b[1];const l=hyp(ux,uz),m=hyp(vx,vz);if(l){ux/=l;uz/=l}if(m){vx/=m;vz/=m}if(!l){ux=vx;uz=vz}if(!m){vx=ux;vz=uz}let x=-(uz+vz),z=ux+vx;const k=hyp(x,z)||1;x/=k;z/=k;const q=1/Math.max(.5,x*-uz+z*ux);nx.push(x*q);nz.push(z*q)}
  return Object.assign(o,{pts,ss:S,mx:nx,mz:nz,len:S[n-1]})}
function seg(R,s){const S=R.ss;let a=0,b=S.length-2;if(s<=S[0])return 0;while(a<b){const m=(a+b+1)>>1;if(S[m]<=s)a=m;else b=m-1}return a}
export const onRoad=(R,s,u=0)=>{const i=seg(R,s),j=i+1,t=(s-R.ss[i])/(R.ss[j]-R.ss[i]),p=R.pts[i],q=R.pts[j];return[p[0]+(q[0]-p[0])*t+(R.mx[i]+(R.mx[j]-R.mx[i])*t)*u,p[1]+(q[1]-p[1])*t+(R.mz[i]+(R.mz[j]-R.mz[i])*t)*u]};
export const dirAt=(R,s)=>{const i=seg(R,s),j=i+1,t=clamp((s-R.ss[i])/(R.ss[j]-R.ss[i])),x=R.mx[i]+(R.mx[j]-R.mx[i])*t,z=R.mz[i]+(R.mz[j]-R.mz[i])*t,l=hyp(x,z);return[z/l,-x/l]};
export const heading=(dx,dz)=>Math.atan2(-dx,-dz),headAt=(R,s)=>{const d=dirAt(R,s);return heading(d[0],d[1])};
// nearest point of a road: [s, lateral, distance]
export function roadCoord(R,x,z){let b=1e18,s=0,v=0;for(let i=0;i<R.pts.length-1;i++){const p=R.pts[i],q=R.pts[i+1],ex=q[0]-p[0],ez=q[1]-p[1],L=ex*ex+ez*ez;let t=((x-p[0])*ex+(z-p[1])*ez)/L;t=t<0?0:t>1?1:t;const dx=x-p[0]-ex*t,dz=z-p[1]-ez*t,d=dx*dx+dz*dz;if(d<b){b=d;const l=Math.sqrt(L);s=R.ss[i]+t*(R.ss[i+1]-R.ss[i]);v=(-ez*dx+ex*dz)/l}}return[s,v,Math.sqrt(b)]}

// Rectangles kept free of the street pattern: [tag, x, z, along, across, angle of 'along']
export const SITES=[['stadium',1050,2760,430,430,0],['station',-660,1118,420,140,.05],['cathedral',-650,-2620,190,150,.1],['meridian',109,-240,140,140,0],['tanks',4330,2620,700,520,-.02],['wheel',2560,-3300,150,90,.88]];
export const PARK=[-1150,1720];

let NET=null;
export function net(){if(NET)return NET;const roads=[],by={};
  R0.forEach(([id,name,cls,P,o={}],i)=>{let pts=o.straight?P:o.raw?spline(P.map(q=>[q[0],q[1]]),42):spline(P,42);if(o.straight){const[a,b]=pts,n=Math.ceil(hyp(b[0]-a[0],b[1]-a[1])/80);pts=Array.from({length:n+1},(_,k)=>[lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)])}
    if(id==='A1')for(const q of pts)if(q[1]>-2600)q[0]=0;pts=pts.map(q=>[q[0],q[1]]);const R=mkRoad({i,id,name,cls,hs:HS[cls],sw:SW[cls],main:!'CNX'.includes(cls)&&cls!=='R',art:true,bridge:o.bridge},pts);roads.push(R);by[id]=R});
  for(const[a,b,c,d]of[[-F,-F,F,-F],[F,-F,F,F],[F,F,-F,F],[-F,F,-F,-F]]){const k=(F-100)/F;roads.push(mkRoad({i:roads.length,id:'X'+roads.length,cls:'X',hs:0,sw:0,art:true},Array.from({length:9},(_,i)=>[lerp(a,c,i/8)*k,lerp(b,d,i/8)*k])))}
  // ---- crossings
  const nodes=[],node=(x,z,tol)=>{for(const n of nodes)if(Math.abs(n.x-x)<tol&&Math.abs(n.z-z)<tol&&hyp(n.x-x,n.z-z)<tol)return n;const n={id:nodes.length,x,z,out:[]};nodes.push(n);return n};
  const cuts=roads.map(()=>[]);for(let a=0;a<roads.length;a++)for(let b=a+1;b<roads.length;b++){const A=roads[a],B=roads[b],X=A.bb||=bbox(A.pts),Y=B.bb||=bbox(B.pts);if(X[1]+90<Y[0]||Y[1]+90<X[0]||X[3]+90<Y[2]||Y[3]+90<X[2])continue;
      const big=A.cls==='X'||B.cls==='X';for(let i=0;i<A.pts.length-1;i++){const p=A.pts[i],q=A.pts[i+1];if(!big&&(p[0]<Y[0]-160||p[0]>Y[1]+160||p[1]<Y[2]-160||p[1]>Y[3]+160))continue;for(let j=0;j<B.pts.length-1;j++){const r=B.pts[j],s=B.pts[j+1];if(!big){const m=Math.max(Math.abs(p[0]-r[0]),Math.abs(p[1]-r[1]));if(m>240){j+=Math.floor((m-240)/110);continue}}const e=q[0]-p[0],f=q[1]-p[1],g=s[0]-r[0],h=s[1]-r[1],d=e*h-f*g;if(Math.abs(d)<1e-6)continue;const t=((r[0]-p[0])*h-(r[1]-p[1])*g)/d,u=((r[0]-p[0])*f-(r[1]-p[1])*e)/d;if(t<0||t>1||u<0||u>1)continue;const n=node(p[0]+e*t,p[1]+f*t,45);cuts[a].push([lerp(A.ss[i],A.ss[i+1],t),n]);cuts[b].push([lerp(B.ss[j],B.ss[j+1],u),n])}}}
  roads.forEach((A,a)=>{if(A.cls==='X')for(const e of[0,A.pts.length-1])cuts[a].push([A.ss[e],node(A.pts[e][0],A.pts[e][1],45)])});
  // loose ends reach for the nearest road or end
  roads.forEach((A,a)=>{if(A.cls==='X')return;for(const e of[0,A.pts.length-1]){const p=A.pts[e],s=A.ss[e];if(cuts[a].some(c=>Math.abs(c[0]-s)<145))continue;let best=null,bd=130;roads.forEach((B,b)=>{if(b===a||B.cls==='X')return;const q=roadCoord(B,p[0],p[1]);if(q[2]<bd){bd=q[2];best=[b,q[0]]}});if(best){const c=onRoad(roads[best[0]],best[1],0),n=node(c[0],c[1],45);cuts[a].push([s,n]);cuts[best[0]].push([best[1],n])}else{const n=nodes.find(n=>hyp(n.x-p[0],n.z-p[1])<130);if(n)cuts[a].push([s,n])}}});
  // ---- edges between crossings, half edges, faces
  const edges=[];roads.forEach((A,a)=>{const c=cuts[a].sort((p,q)=>p[0]-q[0]).filter((p,i,l)=>!i||p[1]!==l[i-1][1]);for(let i=0;i<c.length-1;i++){const[s0,n0]=c[i],[s1,n1]=c[i+1];if(n0===n1||s1-s0<8)continue;const P=[[n0.x,n0.z]],S=[s0];for(let k=0;k<A.pts.length;k++)if(A.ss[k]>s0+14&&A.ss[k]<s1-14){P.push(A.pts[k]);S.push(A.ss[k])}P.push([n1.x,n1.z]);S.push(s1);edges.push({id:edges.length,R:A,a:n0,b:n1,P,S})}});
  let live=edges;for(;;){const d=new Map();for(const e of live){d.set(e.a,(d.get(e.a)||0)+1);d.set(e.b,(d.get(e.b)||0)+1)}const l=live.filter(e=>d.get(e.a)>1&&d.get(e.b)>1);if(l.length===live.length)break;live=l}
  for(const e of live){e.h=[{e,f:1,n:e.a},{e,f:-1,n:e.b}];e.h[0].t=e.h[1];e.h[1].t=e.h[0];for(const h of e.h){const P=h.f>0?e.P:e.P.slice().reverse();h.P=P;h.an=Math.atan2(P[1][1]-P[0][1],P[1][0]-P[0][0]);h.n.out.push(h)}}
  for(const n of nodes)n.out.sort((a,b)=>a.an-b.an);
  const faces=[];for(const e of live)for(const h0 of e.h){if(h0.face)continue;const H=[];let h=h0;do{H.push(h);h.face=1;const o=h.t.n.out,i=o.indexOf(h.t);h=o[(i+o.length-1)%o.length]}while(h!==h0&&H.length<400);
      // outline: for every vertex the road offset on this side
      const V=[];for(const q of H)for(let k=0;k<q.P.length-1;k++)V.push({p:q.P[k],q:q.P[k+1],o:q.e.R.hs,h:q,k});const p=V.map(v=>v.p),A=area(p);const f={id:faces.length,H,V};for(const q of H)q.face=f;if(A<=0||A>1.2e9){f.outer=true;continue}
      const n=V.length,in_=[];for(let i=0;i<n;i++){const a=V[(i+n-1)%n],b=V[i],ax=a.q[0]-a.p[0],az=a.q[1]-a.p[1],bx=b.q[0]-b.p[0],bz=b.q[1]-b.p[1],la=hyp(ax,az),lb=hyp(bx,bz),ux=ax/la,uz=az/la,vx=bx/lb,vz=bz/lb,cr=ux*vz-uz*vx,dt=ux*vx+uz*vz;let x,z; // inward normal of a counter-clockwise (z down) outline is (-uz,ux)
        if(Math.abs(cr)<.12&&dt>0){let mx=-(uz+vz),mz=ux+vx;const l=hyp(mx,mz),o=(a.o+b.o)/2;x=b.p[0]+mx/l*o;z=b.p[1]+mz/l*o}
        else{const k=(a.o*dt-b.o)/cr;x=b.p[0]-uz*a.o+ux*k;z=b.p[1]+ux*a.o+uz*k;const dx=x-b.p[0],dz=z-b.p[1],l=hyp(dx,dz),m=3.2*Math.max(a.o,b.o,1);if(l>m){x=b.p[0]+dx/l*m;z=b.p[1]+dz/l*m}}
        in_.push([x,z]);b.in=in_[i];b.pre=a}
      f.p=in_;f.e=V.map(v=>v.h.e.R);f.A=area(in_);f.c=centroid(in_);f.bb=bbox(in_);f.ok=f.A>2500;faces.push(f)}
  // corner points of the roadway of an edge, per side
  for(const e of live)for(const h of e.h){const f=h.face;if(f.outer){h.in=h.P.map(q=>q.slice());continue}const i=f.V.findIndex(v=>v.h===h),n=f.V.length;h.in=h.P.map((_,k)=>f.V[(i+k)%n].in)}
  NET={roads,by,nodes:nodes.filter(n=>n.out.length>1),edges:live,faces};index(NET);return NET}

// ---------------------------------------------------------------- land use
export const TOWNS=[[8600,3700,900,'Gannet'],[-7300,1050,560,'Westmere'],[-8900,-7050,620,'Dunmore'],[-9700,250,430,'Upper Aske'],[-9650,7900,470,'Holt'],[-3300,10200,820,'Thornbury'],[1900,10250,560,'Fenwick'],[6500,10350,760,'Saltmarsh'],[-10350,4900,400,'Meregate'],[-8900,-4300,380,'High Combe'],[-9100,10500,380,'Downs End'],[-6950,10650,330,'Combe'],[-9500,-3000,260,'Moor Cross'],[-120,7850,330,'Saltway Green'],[180,10300,300,'Mill Cross'],[-7600,4650,300,'Lakeside'],[-6100,7500,430,'Millbrook'],[-7900,7350,260,'Ashby'],[1950,8400,280,'Weir'],[-11300,-3300,240,'Farthing']];
const jag=(x,z,k)=>(vnoise(x/520+k,z/520+k*2)-.5)*620+(vnoise(x/170+k,z/170)-.5)*170;
export const DIST={
 core:{name:'Downtown',cell:[112,140],lot:[42,58],h:[50,140],style:{glass:.56,concrete:.26,deco:.18},dam:.2,lit:[.16,.42],sw:7,warp:0,grid:1},
 west:{name:'Westend',cell:[108,150],lot:[42,58],h:[40,115],style:{glass:.62,concrete:.26,deco:.12},dam:.22,lit:[.14,.4],sw:7,warp:14,grid:1},
 mid: {name:'Midtown',cell:[92,150],lot:[30,48],h:[18,52],style:{concrete:.36,brick:.32,deco:.22,glass:.1},dam:.22,lit:[.12,.34],sw:5,warp:26,grid:1},
 old: {name:'Old Town',cell:[58,92],lot:[13,24],h:[10,19],style:{brick:.55,deco:.45},dam:.28,lit:[.1,.3],sw:2.4,warp:34},
 ruin:{name:'Northbank Ruins',cell:[104,150],lot:[36,54],h:[24,112],style:{concrete:.52,glass:.28,deco:.1,brick:.1},dam:.86,lit:[0,.03],sw:6,warp:20,grid:1},
 port:{name:'Port',cell:[150,230],lot:[50,96],h:[9,18],style:{concrete:.7,brick:.3},dam:.26,lit:[.05,.2],sw:4,warp:0,grid:1},
 ind: {name:'Works',cell:[130,210],lot:[40,84],h:[8,17],style:{concrete:.5,brick:.5},dam:.28,lit:[.03,.18],sw:4,warp:12,grid:1},
 row: {name:'Terraces',cell:[62,150],lot:[34,62],h:[8.5,13],style:{brick:.8,deco:.12,concrete:.08},dam:.15,lit:[.12,.34],sw:3.4,warp:44},
 res: {name:'Residential',cell:[105,170],lot:[44,72],h:[13,30],style:{concrete:.5,brick:.44,deco:.06},dam:.15,lit:[.1,.32],sw:5,warp:40},
 det: {name:'Suburbs',cell:[78,190],lot:[17,27],h:[5.2,7.2],style:{brick:.62,concrete:.38},dam:.08,lit:[.12,.34],sw:3,warp:74},
 vil: {name:'Village',cell:[74,130],lot:[17,26],h:[5,8.5],style:{brick:.6,concrete:.25,deco:.15},dam:.07,lit:[.12,.3],sw:2,warp:60},
 farm:{name:'Farmland',rural:1,warp:70},wood:{name:'Woodland',rural:1,warp:90},hill:{name:'Uplands',rural:1,warp:0}};
export const URBAN=t=>!DIST[t].rural;
export function typeAt(X,Z){const x=X+jag(X,Z,3),z=Z+jag(Z,X,8),d=(a,b)=>hyp(x-a,z-b),dd=(a,b)=>hyp(X-a,Z-b);
  if(dd(8600,3700)<1900)return d(8500,3700)<620?'vil':d(8600,3700)<1250?'det':'wood';
  if(X<5900){if(dd(60,-160)<860+(d(60,-160)-dd(60,-160))*.35)return'core';if(d(-3350,350)<690)return'west';if(d(2350,420)<430)return'west';if(hyp((x-1750)*.95,z+2950)<980)return'ruin';if(hyp((x+780)*.78,z+2780)<850)return'old';
    if(X>3420&&Z>-1050&&Z<3340)return'port';if(X>-6500&&X<5000){const f=2560-(X+4200)*.075;if(Math.abs(Z-f)<230+jag(X,Z,5)*.5||Math.abs(Z-1330)<170&&X<-600)return'ind'}}
  if(X<-6050&&X>-9400&&Math.abs(Z+2480)<1250+jag(X,Z,2)*.5)return vnoise(X/500,Z/500)>.55?'wood':'hill';
  for(const[a,b,r]of TOWNS){const q=d(a,b)*.55+dd(a,b)*.45;if(q<r*.42)return'vil';if(q<r)return'det'}
  const cx=x+350,cz=z-900,an=Math.atan2(cz,cx),R=5900+700*Math.sin(2*an+.6)+560*Math.sin(3*an+2)+450*Math.sin(5*an),t=hyp(cx,cz*.9)/R,n=vnoise(X/900+20,Z/900);
  if(t<.38)return'mid';if(t<.66)return n<.45?'row':n<.72?'mid':'res';if(t<.92)return n<.36?'row':n<.58?'res':'det';if(t<1.12)return'det';if(t<1.27&&vnoise(X/260,Z/260+4)>.52)return'det';
  if(amp(X,Z)>95)return vnoise(X/1300+9,Z/1300)>.56?'wood':'hill';return vnoise(X/1000+2,Z/1000+6)>.63?'wood':'farm'}
export const districtType=typeAt;
const NAMES=[['Westbank',-3600,-3000],['Ridge Park',-5000,1900],['Southfields',-2700,5700],['Eastmoor',2300,5700],['Bayside',-600,-4700],['Harbour Flats',2500,1000],['Kings Cross',-1900,-600],['Northcliff',-4600,-6000],['Lakeside West',-5200,4200],['Shoreham',4900,5200],['Parkgate',1300,4300]];
export function district(x,z){if(land(x,z)<0)return{type:'water',name:riverAt(x,z).d<260&&x<3900&&x>-6500?'River Aske':x<-6000&&z>2500&&z<5000?'Mere Lake':riverAt(x,z,{},RIVER2).d<140&&x<6000?'Little Aske':x<-6600&&Math.abs(z+2500)<700?'Kessler Reservoir':'Meridian Bay'};if(inAirport(x,z))return{type:'airport',name:'Ashfall Air Base'};
  const t=typeAt(x,z);let name=DIST[t].name;for(const[a,b,r,n]of TOWNS)if(hyp(x-a,z-b)<r*1.1)return{type:t,name:n};if(t==='wood')name=x<-5000?'Western Woods':'Woodland';if(t==='hill')name=x<-6000?'Western Ridge':'Uplands';if(['res','row','det','mid'].includes(t)){let b=1e9;for(const[n,a,c]of NAMES){const d=hyp(x-a,z-c);if(d<b){b=d;name=n}}}return{type:t,name}}
export function power(x,z){const t=typeAt(x,z),v=vnoise(x/780+31,z/780+11);return t==='ruin'?0:DIST[t].rural?0:v>(t==='core'?.26:t==='west'||t==='port'?.34:.45)?1:0}

// the uplands are wooded, with open moor in between, on the wind farm and around the reservoir
const woody=(x,z)=>vnoise(x/1100+3,z/1100+8)>.40&&hyp(x+10900,z+6500)>1700&&hyp((x+8000)/1.25,z+2480)>1250;
// ---------------------------------------------------------------- terrain. Flat (0) under towns and along roads, hills beyond.
const amp=(x,z)=>330*smooth(-6700,-10200,x)*(.55+.45*smooth(-8500,-5000,z))*(1-.55*smooth(2500,6000,z))+70*smooth(8800,11500,z)*(1-smooth(2000,6000,x))+60*smooth(-4200,-7000,x)+190*Math.exp(-(((x+7600)/1500)**2)-(((z+2480)/1700)**2))+(x>6500?120*Math.max(0,1-hyp((x-7600)/1500,(z+7300)/900)):0)+45*Math.max(0,1-hyp((x-10300)/520,(z+700)/360));
export const DAM={X:-6650,Z:-2480,h:58,half:190};
const FC=160,FN=Math.ceil(2*FRAME/FC)+1;let FLAT=null;
function flatness(x,z){if(!FLAT){const D=FLAT=new Float32Array(FN*FN).fill(1e5),set=(x,z)=>{const i=Math.round((x+FRAME)/FC),j=Math.round((z+FRAME)/FC);if(i>=0&&j>=0&&i<FN&&j<FN)D[j*FN+i]=0};
    for(const R of net().roads){if(R.cls==='X')continue;const n=Math.ceil(R.len/90);for(let k=0;k<=n;k++){const p=onRoad(R,R.len*k/n,0);set(p[0],p[1])}}
    for(let j=0;j<FN;j++)for(let i=0;i<FN;i++)if(D[j*FN+i]&&URBAN(typeAt(i*FC-FRAME,j*FC-FRAME)))D[j*FN+i]=0;
    const a=FC,b=FC*1.414;for(let j=0;j<FN;j++)for(let i=0;i<FN;i++){const k=j*FN+i;let v=D[k];if(i)v=Math.min(v,D[k-1]+a);if(j){v=Math.min(v,D[k-FN]+a);if(i)v=Math.min(v,D[k-FN-1]+b);if(i<FN-1)v=Math.min(v,D[k-FN+1]+b)}D[k]=v}for(let j=FN-1;j>=0;j--)for(let i=FN-1;i>=0;i--){const k=j*FN+i;let v=D[k];if(i<FN-1)v=Math.min(v,D[k+1]+a);if(j<FN-1){v=Math.min(v,D[k+FN]+a);if(i<FN-1)v=Math.min(v,D[k+FN+1]+b);if(i)v=Math.min(v,D[k+FN-1]+b)}D[k]=v}}
  const u=clamp((x+FRAME)/FC,0,FN-1.001),v=clamp((z+FRAME)/FC,0,FN-1.001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*FN+i;const d=(FLAT[k]*(1-f)+FLAT[k+1]*f)*(1-g)+(FLAT[k+FN]*(1-f)+FLAT[k+FN+1]*f)*g;if(d<=290)return 0;const n=vnoise(x/640+40,z/640+7),m=vnoise(x/260+3,z/260+17);return smooth(0,1,(d-290)/(520+1500*n*n+500*m))*(.55+.45*smooth(.2,.7,vnoise(x/1300+5,z/1300)))}
export function height(x,z){const l=land(x,z),b=beach(x,z);let h=0;const k=flatness(x,z);
  if(k>0){const a=amp(x,z),n=fbm(x/900,z/900),rg=1-Math.abs(2*fbm(x/1700+7,z/1700)-1);h=k*(a*(.25+.95*rg*rg*n*1.7)+(4+9*n));
    if(x<-5700&&x>-10200&&Math.abs(z+2480)<1700){const zr=-2480+(x+6650)*.09,v=Math.abs(z-zr),up=smooth(-6500,-6900,x),fl=lerp(lerp(-7,14,up),110,smooth(-7900,-8900,x));h=lerp(fl,Math.max(h,lerp(0,88,up)*smooth(170,330,v)*(1-smooth(620,1300,v)*(1-k))),smooth(up>0?130:75,up>.5?380:620,v))}
    if(!(x<-6560&&Math.abs(z+2500)<900&&x>-9500))h=Math.min(h,Math.max(-9,(l-8)*.06+Math.max(0,l)**2*.0011))}
  if(l<b)h=Math.min(h,Math.max(-9,-.35+(l-b)*.045));else if(l<0)h=Math.min(h,l>-14?l*.6:-9);return h}

// ---------------------------------------------------------------- finding faces
const IC=400,IN=Math.ceil(2*FRAME/IC);
// A cell lists every face that covers one of its 25 test points (100 m apart) or has a corner in it. The points of a row share the crossings of the outline
// with that row, found once, instead of 25 full point-in-polygon tests per cell.
function index(M){const g=M.grid=Array.from({length:IN*IN},()=>[]),S=IC/4,X=[];for(const f of M.faces){const p=f.p,n=p.length,i0=Math.max(0,Math.floor((f.bb[0]+FRAME)/IC)),i1=Math.min(IN-1,Math.floor((f.bb[1]+FRAME)/IC)),j0=Math.max(0,Math.floor((f.bb[2]+FRAME)/IC)),j1=Math.min(IN-1,Math.floor((f.bb[3]+FRAME)/IC)),w=i1-i0+1,hit=new Uint8Array(w*(j1-j0+1));if(w<1||j1<j0)continue;
    for(let r=j0*4;r<=j1*4+4;r++){const z=r*S-FRAME;X.length=0;for(let i=0,k=n-1;i<n;k=i++){const a=p[i],b=p[k];if(a[1]>z!==b[1]>z)X.push((b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])}if(!X.length)continue;const j=r>>2;
      for(let q=i0*4;q<=i1*4+4;q++){const x=q*S-FRAME;let c=false;for(let k=0;k<X.length;k++)if(x<X[k])c=!c;if(!c)continue;const i=q>>2;for(let dj=r&3?0:-1;dj<=0;dj++)for(let di=q&3?0:-1;di<=0;di++){const I=i+di,J=j+dj;if(I>=i0&&I<=i1&&J>=j0&&J<=j1)hit[(J-j0)*w+I-i0]=1}}}
    for(const q of p)for(let I=Math.ceil((q[0]+FRAME)/IC)-1;I<=Math.floor((q[0]+FRAME)/IC);I++)for(let J=Math.ceil((q[1]+FRAME)/IC)-1;J<=Math.floor((q[1]+FRAME)/IC);J++)if(I>=i0&&I<=i1&&J>=j0&&J<=j1)hit[(J-j0)*w+I-i0]=1;
    for(let i=0;i<w;i++)for(let j=0;j<=j1-j0;j++)if(hit[j*w+i])g[(j+j0)*IN+i+i0].push(f)}}
export const facesNear=(x,z)=>{const i=Math.floor((x+FRAME)/IC),j=Math.floor((z+FRAME)/IC);return i<0||j<0||i>=IN||j>=IN?[]:net().grid[j*IN+i]};
export const faceAt=(x,z)=>facesNear(x,z).find(f=>inside(f.p,x,z))||null;
export function facesIn(x0,z0,x1,z1){const s=new Set();for(let x=x0+1;x<x1+IC;x+=IC)for(let z=z0+1;z<z1+IC;z+=IC)for(const f of facesNear(Math.min(x,x1-1),Math.min(z,z1-1)))s.add(f);return[...s]}

// ---------------------------------------------------------------- filling a face: {blocks, strips}
const SPECIAL=[['cemetery',2.2e4,9e4],['campus',3e4,1.6e5],['hospital',2e4,7e4],['retail',2.4e4,1e5],['allot',1.2e4,5e4],['sport',1.5e4,6e4],['golf',1.2e5,5e5],['copse',1e4,1.2e5],['constr',8e3,4e4],['commons',1.2e4,1.2e5]];
export function* fillFace(f){if(f.data)return f.data;const blocks=[],strips=[],D={blocks,strips};let am=0;const c=f.c,seed=hash(SEED,Math.round(c[0]),Math.round(c[1])),sites=SITES.filter(s=>inside(f.p,s[1],s[2])),park=inside(f.p,PARK[0],PARK[1]);
  if(inAirport(c[0],c[1])||!f.ok){if(!f.ok&&f.A>50)addBlock({p:f.p.map(q=>[q[0],q[1],q[0],q[1]]),e:f.e},'island');return f.data=D}
  let dry=false;for(const q of f.p)if(land(q[0],q[1])>0){dry=true;break}if(!dry&&land(c[0],c[1])<0){let any=false;for(let x=f.bb[0];x<f.bb[1]&&!any;x+=300)for(let z=f.bb[2];z<f.bb[3];z+=300)if(land(x,z)>0&&inside(f.p,x,z)){any=true;break}if(!any)return f.data=D}
  const r=rng(seed),t0=typeAt(c[0],c[1]);
  // plan space: a smooth warp makes straight cuts bend
  am=sites.length||park?0:DIST[t0].warp||0;const LW=DIST[t0].rural?700:t0==='old'?260:460,ox=r()*50,oz=r()*50,wx=(x,z)=>(vnoise(x/LW+ox,z/LW+oz)-.5)*2*am,wz=(x,z)=>(vnoise(x/LW+oz+30,z/LW+ox+70)-.5)*2*am;
  const W=(x,z)=>am?[x,z,x+wx(x,z),z+wz(x,z)]:[x,z,x,z],inv=(X,Z)=>{let x=X,z=Z;if(am)for(let i=0;i<7;i++){const a=wx(x,z),b=wz(x,z);x=X-a;z=Z-b}return[x,z,X,Z]};
  const mk=(a,b,t,e)=>{const x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;return e?.art||e===undefined?[x,z,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t]:W(x,z)};
  const P0={p:f.p.map(q=>inv(q[0],q[1])),e:f.e};if(park){addBlock(P0,'park');return f.data=D}
  let main=[1,0],bl=0;{const acc=new Map();for(let i=0;i<P0.p.length;i++){const a=P0.p[i],b=P0.p[(i+1)%P0.p.length],l=hyp(b[0]-a[0],b[1]-a[1]),R=P0.e[i];if(l<1)continue;let an=Math.atan2(b[1]-a[1],b[0]-a[0]);an=((an%(Math.PI/2))+Math.PI/2)%(Math.PI/2);const k=Math.round(an/.1309)%12,o=acc.get(k)||[0,0,0];const w=l*({A:3,B:2,P:2,F:1.2,C:1.2,R:.8}[R.cls]||.5);o[0]+=w;o[1]+=Math.cos(an*4)*w;o[2]+=Math.sin(an*4)*w;acc.set(k,o);}for(const o of acc.values())if(o[0]>bl){bl=o[0];const a=Math.atan2(o[2],o[1])/4;main=[Math.cos(a),Math.sin(a)]}}
  const street=(cls,dx,dz)=>({cls,hs:HS[cls],sw:SW[cls],dx,dz,main:false,cob:t0==='old',loc:true});
  const ext=(P,nx,nz)=>{let a=1e9,b=-1e9;for(const q of P.p){const d=q[0]*nx+q[1]*nz;if(d<a)a=d;if(d>b)b=d}return[a,b]};
  const lay=(L,cls,nx,nz,d,lvl)=>{const rd=street(cls,-nz,nx),[a,m,b]=strip(L,nx,nz,d,rd.hs,rd,mk);for(const s of m)addStrip(s,rd,d,nx,nz,lvl);return[a,b]};
  let todo=[P0];
  for(const[tag,x,z,l,w,an]of sites){const dx=Math.cos(an),dz=Math.sin(an);for(const[nx,nz,h]of[[dx,dz,l/2],[-dx,-dz,l/2],[-dz,dx,w/2],[dz,-dx,w/2]]){const i=todo.findIndex(P=>inside(P.p,x,z)),P=todo.splice(i,1)[0],[a,b]=lay([P],'C',nx,nz,x*nx+z*nz+h+HS.C,1);todo.push(...a,...b)}const i=todo.findIndex(P=>inside(P.p,x,z)),P=todo.splice(i,1)[0];addBlock(P,tag,[x,z,l,w,an])}
  yield;
  for(const P of todo){const cc=centroid(P.p),w=W(cc[0],cc[1]),K=DIST[t0];if(K.rural)yield* rural(P,0,r);else if(K.grid&&typeAt(w[2],w[3])!=='det')yield* grid(P,main,r,0);else yield* tree(P,main,r,0)}
  finish();return f.data=D;

  // regular grain: two families of streets, first one continuous
  function* grid(P,D,r,dep){const A=area(P.p),cc=centroid(P.p),w=W(cc[0],cc[1]),t=typeAt(w[2],w[3]),K=DIST[t];if(K.rural||!K.cell){yield* rural(P,1,r);return}
    if(A>4.2e5&&dep<6){const u=ext(P,D[0],D[1]),v=ext(P,-D[1],D[0]),lng=u[1]-u[0]>v[1]-v[0],n=lng?D:[-D[1],D[0]],[lo,hi]=lng?u:v;const[a,b]=lay([P],'C',n[0],n[1],lerp(lo,hi,r.range(.4,.6)),1);yield;for(const Q of[...a,...b]){const an=r.chance(.45)?r.pick([-.45,-.26,.3,.5]):0,q=[D[0]*Math.cos(an)-D[1]*Math.sin(an),D[0]*Math.sin(an)+D[1]*Math.cos(an)];yield* grid(Q,q,rng(hash(seed,Math.round(centroid(Q.p)[0]),Math.round(centroid(Q.p)[1]))),dep+1)}return}
    const sp=special(P,t,r,A);if(sp){addBlock(P,sp);return}
    if(!K.grid){yield* tree(P,D,r,dep);return}
    const[a,b]=ext(P,-D[1],D[0]),nv=Math.max(1,Math.round((b-a)/(K.cell[0]*r.range(.85,1.2)+15)));let rest=[P];const slabs=[];let at=a;const ws=[];let sum=0;for(let i=0;i<nv;i++){const q=r.range(.75,1.3);ws.push(q);sum+=q}
    for(let i=0;i<nv-1;i++){at+=(b-a)*ws[i]/sum;const[lo,hi]=lay(rest,'S',-D[1],D[0],at,2);slabs.push(...lo);rest=hi}slabs.push(...rest);yield;
    for(const Q of slabs){const[e,g]=ext(Q,D[0],D[1]),nu=Math.max(1,Math.round((g-e)/(K.cell[1]*r.range(.8,1.25)+15)));let L=[Q];const off=r.range(-.12,.12);for(let k=1;k<nu;k++){const[lo,hi]=lay(L,'S',D[0],D[1],lerp(e,g,(k+off)/nu),3);for(const B of lo)addBlock(B);L=hi}for(const B of L)addBlock(B);yield}}
  // grown grain: recursive cuts across the longer side, T junctions, lanes at the bottom
  function* tree(P,D,r,dep){const A=area(P.p),cc=centroid(P.p),w=W(cc[0],cc[1]),t=typeAt(w[2],w[3]),K=DIST[t];if(K.rural||!K.cell){yield* rural(P,1,r);return}
    if(K.grid&&A>3e4&&A<4e5){yield* grid(P,D,r,6);return}
    const sp=special(P,t,r,A);if(sp){addBlock(P,sp);return}
    // axis: that of the longest side now and then, so that patches turn
    let ax=D;if(r.chance(t==='old'?.8:.35)){let b=0;P.p.forEach((a,i)=>{const q=P.p[(i+1)%P.p.length],l=hyp(q[0]-a[0],q[1]-a[1]);if(l>b){b=l;ax=[(q[0]-a[0])/l,(q[1]-a[1])/l]}})}
    const u=ext(P,ax[0],ax[1]),v=ext(P,-ax[1],ax[0]),lu=u[1]-u[0],lv=v[1]-v[0],lng=lu>=lv,L=Math.max(lu,lv),S=Math.min(lu,lv),[c0,c1]=K.cell;
    if(dep>16||L<c1*1.45&&S<c0*1.5||A<c0*c0*.75){addBlock(P);return}
    const byS=S>c0*1.5&&L<c1*1.45,along=byS?!lng:lng,n0=along?ax:[-ax[1],ax[0]],[lo,hi]=along?u:v,ln=hi-lo,k=Math.max(2,Math.round(ln/(byS?c0:c1))),q=k%2?Math.floor(k/2)/k:.5,an=(t==='old'?.2:.07)*(r()*2-1),n=[n0[0]*Math.cos(an)-n0[1]*Math.sin(an),n0[0]*Math.sin(an)+n0[1]*Math.cos(an)],[l2,h2]=ext(P,n[0],n[1]);
    const cls=A>3.4e5?'C':t==='old'?(A>3e4?'S':'L'):'S',[a,b]=lay([P],cls,n[0],n[1],lerp(l2,h2,q+r.range(-.07,.07)),2+dep);if(!a.length||!b.length){addBlock(P);return}if(dep<4||dep%3===0)yield;for(const Q of[...a,...b])yield* tree(Q,ax,r,dep+1)}
  function special(P,t,r,A){if(sites.length&&A>3e4)return null;const w=centroid(P.p),q=W(w[0],w[1]);if(land(q[2],q[3])<60)return null;const pr={core:0,west:.02,mid:.045,old:.02,ruin:.04,port:0,ind:.08,row:.05,res:.075,det:.06,vil:.05}[t]||0;if(r()>pr*(A>8e4?1.6:1))return null;const l=SPECIAL.filter(s=>A>=s[1]&&A<=s[2]&&!(s[0]==='golf'&&t!=='det')&&!(s[0]==='retail'&&!['res','det','ind','mid'].includes(t))&&!(t==='ind'&&!['retail','constr','copse'].includes(s[0]))&&!(s[0]==='allot'&&t==='mid'));return l.length?r.pick(l)[0]:null}
  // countryside: fields between hedges, tracks, copses, farmsteads; big pieces on the hills
  function* rural(P,dep,r){const A=area(P.p),cc=centroid(P.p),w=W(cc[0],cc[1]),t=typeAt(w[2],w[3]);if(!DIST[t].rural&&A>1.4e4&&dep<14&&A<3e5){yield* tree(P,main,r,3);return}const lim=t==='hill'?6e5:t==='wood'?1.6e5:r.range(2.6e4,8e4);
    if(A<lim||dep>13){addBlock(P,t==='hill'?(woody(w[2],w[3])?'wood':'heath'):t==='wood'?'wood':r.chance(.1)?'copse':r.chance(.045)&&A<5e4?'farmyard':r.chance(.3)?'pasture':'crop');return}
    let ax=main,b=0;P.p.forEach((a,i)=>{const q=P.p[(i+1)%P.p.length],l=hyp(q[0]-a[0],q[1]-a[1]);if(l>b){b=l;ax=[(q[0]-a[0])/l,(q[1]-a[1])/l]}});const u=ext(P,ax[0],ax[1]),v=ext(P,-ax[1],ax[0]),lng=u[1]-u[0]>=v[1]-v[0],n0=lng?ax:[-ax[1],ax[0]],an=r.range(-.16,.16),n=[n0[0]*Math.cos(an)-n0[1]*Math.sin(an),n0[0]*Math.sin(an)+n0[1]*Math.cos(an)],[lo,hi]=ext(P,n[0],n[1]),d=lerp(lo,hi,r.range(.38,.62));
    let a,c;if(A>1.5e5&&t!=='hill'&&dep<7)[a,c]=lay([P],'T',n[0],n[1],d,4);else[a,c]=cut(P,n[0],n[1],d,null,mk);if(!a.length||!c.length){addBlock(P,'pasture');return}yield;for(const Q of[...a,...c])yield* rural(Q,dep+1,r)}

  // extra vertices on long straight cuts so that they follow the warp; the same ones from both sides
  function world(P){const p=[],e=[],n=P.p.length;for(let i=0;i<n;i++){const a=P.p[i],b=P.p[(i+1)%n],R=P.e[i];p.push([a[2],a[3],a[0],a[1]]);e.push(R);if(!am||R?.art)continue;let dx=b[0]-a[0],dz=b[1]-a[1];const l=hyp(dx,dz);if(l<50)continue;dx/=l;dz/=l;const st=l>600?60:44,sg=Math.abs(dx)>Math.abs(dz)?Math.sign(dx):Math.sign(dz),k0=(a[0]*dx+a[1]*dz)*sg,k1=k0+l*sg,lo=Math.min(k0,k1),hi=Math.max(k0,k1),ks=[];for(let k=Math.ceil((lo+9)/st)*st;k<hi-9;k+=st)ks.push(k);if(sg<0)ks.reverse();for(const k of ks){const s=(k-k0)*sg,w=W(a[0]+dx*s,a[1]+dz*s);p.push([w[2],w[3],w[0],w[1]]);e.push(R)}}return{p,e}}
  function addStrip(P,rd,d,nx,nz,lvl){const G=world(P);let a=1e9,b=-1e9;const uv=G.p.map(q=>{const u=q[2]*-nz+q[3]*nx,v=q[2]*nx+q[3]*nz-d;if(u<a)a=u;if(u>b)b=u;return[u,v]});if(b-a<3)return;const n=Math.max(1,Math.ceil((b-a)/(am?34:200))),pts=[],ss=[];for(let i=0;i<=n;i++){const u=lerp(a,b,i/n),w=W(-nz*u+nx*d,nx*u+nz*d);pts.push([w[2],w[3]])}const R=mkRoad({...rd},pts);R.ss=pts.map((_,i)=>(b-a)*i/n);R.len=b-a;for(const q of uv)q[0]-=a;
    let any=false;for(const q of G.p)if(land(q[0],q[1])>beach(q[0],q[1]))any=true;if(!any){const m=onRoad(R,R.len/2);if(land(m[0],m[1])<=0)return}const m=onRoad(R,R.len/2);strips.push({id:hash(seed,strips.length),p:G.p,uv,road:R,lvl,c:m,t:typeAt(m[0],m[1]),s0:0,s1:b-a})}
  function addBlock(P,tag,site){const A=area(P.p);if(A<12)return;const G=world(P),p=G.p,c=centroid(p);let mn=1e9,mx=-1e9;for(const q of[...p,c]){const l=land(q[0],q[1])-beach(q[0],q[1]);if(l<mn)mn=l;if(l>mx)mx=l}if(mx<-60||mx<=0&&A<4e5)return;
    const t=typeAt(c[0],c[1]),s=hash(SEED,9,Math.round(c[0]*4),Math.round(c[1]*4)),q=rng(s);let kind=tag||'built';if(kind==='built'){const x=q();if(DIST[t].rural)kind=A<3e4?'copse':'pasture';else if(A<900)kind='island';else if(x<({core:.04,west:.04,mid:.05,old:.07,row:.035,res:.05,det:.03,vil:.09}[t]||0))kind=t==='old'||t==='vil'?'square':'green';else if(x<({core:.075,west:.08,mid:.09,old:.09,ruin:.2,ind:.16,row:.05,res:.08}[t]||0))kind='gap';else if(t==='port'&&(x<.5||mn<30))kind='yard';else if(mn<16&&t!=='port')kind=mn<-4?'quay':'built'}
    blocks.push({id:s,p,e:G.e,c,A:area(p),t,kind,shore:mn<30,pw:power(c[0],c[1]),seed:s,site,face:f.id,rural:['crop','pasture','wood','heath','copse','farmyard'].includes(kind)&&!URBAN(t)})}
  // where streets meet: intervals without markings, and the pieces between them
  function finish(){for(const s of strips){let l0=1e9,l1=-1e9,r0=1e9,r1=-1e9;const h=s.road.hs;for(const[u,v]of s.uv){if(v<-h+.05){l0=Math.min(l0,u);l1=Math.max(l1,u)}if(v>h-.05){r0=Math.min(r0,u);r1=Math.max(r1,u)}}s.f0=Math.max(l0,r0);s.f1=Math.min(l1,r1);if(!(s.f1>s.f0))s.f1=-1e9;s.cuts=[];s.bb=bbox(s.p)}
    for(const s of strips){if(s.road.cls==='T')continue;for(const e of[-1,1]){const d=dirAt(s.road,e<0?0:s.s1),q=onRoad(s.road,e<0?0:s.s1),x=q[0]+d[0]*e*2.5,z=q[1]+d[1]*e*2.5;for(const o of strips){const b=o.bb;if(o===s||x<b[0]||x>b[1]||z<b[2]||z>b[3]||!inside(o.p,x,z))continue;const k=roadCoord(o.road,x,z)[0];o.cuts.push([k-s.road.hs-1.5,k+s.road.hs+1.5]);break}}}
    for(const s of strips){s.pieces=[];if(s.f1<s.f0+16)continue;let u=s.f0+1;const add=(a,b)=>{if(b-a>12)s.pieces.push([a,b])};for(const[a,b]of s.cuts.sort((a,b)=>a[0]-b[0])){if(a>u)add(u,Math.min(a,s.f1));u=Math.max(u,b)}add(u,s.f1-1)}}
}
export function fillNow(f){if(f.data)return f.data;const g=fillFace(f);let r;do r=g.next();while(!r.done);return f.data}

export function ground(X,Z,o={}){if(inAirport(X,Z)){o.y=0;o.kind='runway';return o}const l=land(X,Z);if(X<DAM.X&&X>-9400&&Math.abs(Z-DAM.Z)<900){const h=height(X,Z);if(h<RES_Y){o.y=RES_Y;o.kind='water';return o}}
  if(l<0){o.y=WATER_Y;o.kind='water';return o}if(l<beach(X,Z)){const h=height(X,Z);o.y=Math.max(h,WATER_Y);o.kind=h<WATER_Y?'water':'sand';return o}
  const h=height(X,Z);if(h<WATER_Y){o.y=WATER_Y;o.kind='water';return o}o.y=h;o.kind='road';return o}
