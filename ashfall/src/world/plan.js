// The map: coast, river, avenues, blocks, districts, terrain. Pure maths in absolute metres, no three.js. Everything here is fixed data + hashes.
// Method: one big convex polygon is split by avenue strips, then each piece by its own street grid. The result is an exact partition of the
// city into convex strips (roads) and convex blocks, so nothing overlaps and nothing z-fights.
import {rng,hash,clamp,lerp,smooth} from '../core/rng.js';
import {AIRPORT,inAirport} from '../core/map.js';
export const SEED=4711,WATER_Y=-2.4,RES_Y=52; // sea/river level, reservoir level

// ---------------------------------------------------------------- polygons {p:[[x,z],...], e:[road|null per edge i->i+1]}, counter-clockwise or not, convex
export function area(p){let a=0;for(let i=0,n=p.length;i<n;i++){const q=p[(i+1)%n];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a/2}
export function centroid(p){let x=0,z=0,A=0;for(let i=0,n=p.length;i<n;i++){const a=p[i],b=p[(i+1)%n],k=a[0]*b[1]-b[0]*a[1];A+=k;x+=(a[0]+b[0])*k;z+=(a[1]+b[1])*k}if(Math.abs(A)<1e-6)return p[0].slice();return[x/(3*A),z/(3*A)]}
// keep the side n.x <= d ; the new edge gets `road`
export function clip(P,nx,nz,d,road){const o={p:[],e:[]},n=P.p.length;for(let i=0;i<n;i++){const a=P.p[i],b=P.p[(i+1)%n],da=a[0]*nx+a[1]*nz-d,db=b[0]*nx+b[1]*nz-d;
    if(da<=1e-7){o.p.push(a);if(db<=1e-7)o.e.push(P.e[i]);else if(da>-1e-7){o.e.push(road)}else{o.e.push(P.e[i]);const t=da/(da-db);o.p.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);o.e.push(road)}}
    else if(db<-1e-7){const t=da/(da-db);o.p.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);o.e.push(P.e[i])}}
  if(o.p.length<3||Math.abs(area(o.p))<.5)return null;return o}
// split by the strip |n.x-d|<h : [low side, strip, high side]
export const split=(P,nx,nz,d,h,road)=>{const s=clip(P,nx,nz,d+h,null);return[clip(P,nx,nz,d-h,road),s&&clip(s,-nx,-nz,-(d-h),null),clip(P,-nx,-nz,-(d+h),road)]};
export function inside(p,x,z,m=0){let s=area(p)>0?1:-1;for(let i=0,n=p.length;i<n;i++){const a=p[i],b=p[(i+1)%n],ex=b[0]-a[0],ez=b[1]-a[1],l=Math.hypot(ex,ez)||1;if(s*(ex*(z-a[1])-ez*(x-a[0]))/l<m)return false}return true}

// ---------------------------------------------------------------- water
function spline(P,step){const o=[];for(let i=1;i<P.length-2;i++){const[a,b,c,d]=[P[i-1],P[i],P[i+1],P[i+2]],n=Math.max(1,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/step));for(let k=0;k<n;k++){const t=k/n,f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);o.push([f(0),f(1),b.length>2?f(2):0])}}o.push(P[P.length-2].slice());return o}
// sea lies on the left of this line (north / east side)
const COAST=spline([[-30000,-10500],[-20000,-9800],[-9000,-8500],[-5200,-7500],[-2600,-6900],[-400,-6100],[1200,-5000],[2300,-3900],[3000,-2800],[3700,-1900],[4500,-950],[5200,-300],[5400,900],[5300,2200],[5000,3400],[5300,4800],[5900,6400],[6300,8000],[7500,12000],[9000,20000],[9500,26000]],170);
// x, z, half width
export const RIVER=spline([[-8200,-2700,60],[-7300,-2600,60],[-6500,-2450,70],[-5600,-2100,80],[-4600,-1350,85],[-3500,-1500,90],[-2500,-2050,92],[-1500,-1900,95],[-600,-1380,95],[400,-1250,98],[1300,-1560,102],[2200,-1500,110],[3100,-1150,125],[3900,-1400,170],[5200,-1900,240],[6500,-2300,300]],110);
export const DOCKS=[[4900,250,650,80],[4900,840,650,80]]; // cx cz hx hz
function near(L,x,z,o){let best=1e18,s=0;for(let i=0;i<L.length-1;i++){const a=L[i],b=L[i+1],ex=b[0]-a[0],ez=b[1]-a[1],t=clamp(((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez)),dx=x-a[0]-ex*t,dz=z-a[1]-ez*t,d=dx*dx+dz*dz;if(d<best){best=d;s=ex*dz-ez*dx;o.i=i;o.t=t}}o.d=Math.sqrt(best);o.s=s;return o}
const N={d:0,s:0,i:0,t:0};
function landExact(x,z){near(COAST,x,z,N);let v=N.s>0?N.d:-N.d;near(RIVER,x,z,N);v=Math.min(v,N.d-lerp(RIVER[N.i][2],RIVER[N.i+1][2],N.t));for(const[a,b,h,k]of DOCKS){const dx=Math.abs(x-a)-h,dz=Math.abs(z-b)-k;v=Math.min(v,dx>0&&dz>0?Math.hypot(dx,dz):Math.max(dx,dz))}return v}
// metres inland (> 0) or offshore (< 0): 100 m grid when far from a shore, exact close to it
const GN=185,G0=-9200,GC=100;let GRID=null;
export function land(x,z){if(!GRID){GRID=new Float32Array(GN*GN);for(let j=0;j<GN;j++)for(let i=0;i<GN;i++)GRID[j*GN+i]=landExact(G0+i*GC,G0+j*GC)}
  const u=(x-G0)/GC,v=(z-G0)/GC,i=Math.floor(u),j=Math.floor(v);if(i<0||j<0||i>=GN-1||j>=GN-1)return landExact(x,z);const f=u-i,g=v-j,k=j*GN+i,r=(GRID[k]*(1-f)+GRID[k+1]*f)*(1-g)+(GRID[k+GN]*(1-f)+GRID[k+GN+1]*f)*g;return Math.abs(r)>160?r:landNear(x,z)}
// exact distance from the few segments that can matter in this 200 m bucket
const BK=new Map();
function bucket(L,x,z){const o=[];for(let i=0;i<L.length-1;i++){const a=L[i],b=L[i+1],ex=b[0]-a[0],ez=b[1]-a[1],t=clamp(((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez)),w=a[2]||0;if(Math.hypot(x-a[0]-ex*t,z-a[1]-ez*t)<490+Math.max(w,b[2]||0))o.push(i)}return o}
function landNear(x,z){const i=Math.floor(x/200),j=Math.floor(z/200),k=i*4096+j;let B=BK.get(k);if(!B){const X=i*200+100,Z=j*200+100;BK.set(k,B={c:bucket(COAST,X,Z),r:bucket(RIVER,X,Z)})}let v=1e9,best=1e18,s=0;
  for(const n of B.c){const a=COAST[n],b=COAST[n+1],ex=b[0]-a[0],ez=b[1]-a[1];let t=((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez);t=t<0?0:t>1?1:t;const dx=x-a[0]-ex*t,dz=z-a[1]-ez*t,d=dx*dx+dz*dz;if(d<best){best=d;s=ex*dz-ez*dx}}if(best<1e17)v=s>0?Math.sqrt(best):-Math.sqrt(best);
  best=1e18;let w=0;for(const n of B.r){const a=RIVER[n],b=RIVER[n+1],ex=b[0]-a[0],ez=b[1]-a[1];let t=((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez);t=t<0?0:t>1?1:t;const dx=x-a[0]-ex*t,dz=z-a[1]-ez*t,d=dx*dx+dz*dz;if(d<best){best=d;w=a[2]+(b[2]-a[2])*t}}if(best<1e17)v=Math.min(v,Math.sqrt(best)-w);
  if(x>4000)for(const[a,b,h,k]of DOCKS){const dx=Math.abs(x-a)-h,dz=Math.abs(z-b)-k;v=Math.min(v,dx>0&&dz>0?Math.hypot(dx,dz):Math.max(dx,dz))}return v}
export function riverAt(x,z,o={}){near(RIVER,x,z,N);const a=RIVER[N.i],b=RIVER[N.i+1];o.d=N.d;o.half=lerp(a[2],b[2],N.t);o.x=lerp(a[0],b[0],N.t);o.z=lerp(a[1],b[1],N.t);const l=Math.hypot(b[0]-a[0],b[1]-a[1]);o.dx=(b[0]-a[0])/l;o.dz=(b[1]-a[1])/l;return o}

// ---------------------------------------------------------------- terrain outside the built city (hills in the west, dunes and suburbs elsewhere)
export const CITY={p:[[-5900,-6950],[-2600,-7850],[7000,-7850],[7000,7900],[-5900,7900]],e:[null,null,null,null,null]};
const h2=(i,j)=>hash(i,j,91)/4294967296;
export function vnoise(x,z){const i=Math.floor(x),j=Math.floor(z);let f=x-i,g=z-j;f=f*f*(3-2*f);g=g*g*(3-2*g);return lerp(lerp(h2(i,j),h2(i+1,j),f),lerp(h2(i,j+1),h2(i+1,j+1),f),g)}
const fbm=(x,z)=>vnoise(x,z)*.52+vnoise(x*2.1+9,z*2.1)*.27+vnoise(x*4.3,z*4.3+5)*.14+vnoise(x*9,z*9)*.07;
function outDist(x,z){let d=-1e9;const p=CITY.p;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],ex=b[0]-a[0],ez=b[1]-a[1],l=Math.hypot(ex,ez);d=Math.max(d,-(ex*(z-a[1])-ez*(x-a[0]))/l)}return d} // > 0 outside
export const DAM={X:-6650,Z:-2480,h:58,half:190};
export const BEACH={z:-3700,w:75}; // north of this line the shore is a beach: the city stops 75 m short of the water
const beachy=(x,z)=>z<BEACH.z&&x>-6000;
export function height(x,z){const o=outDist(x,z),l=land(x,z);
  if(o<=0){if(beachy(x,z)&&l<BEACH.w)return Math.max(-9,-.35+(l-BEACH.w)*.042);return l<0?WATER_Y-3:0}
  const w=smooth(0,2100,-5900-x),k=smooth(0,260,o);let h=0;
  if(w>0){const n=fbm(x/900,z/900),rg=1-Math.abs(2*fbm(x/1500+7,z/1500)-1);h=w*(70+rg*rg*330+n*110)*k;
    const zr=-2480+(x+6650)*.09,v=Math.abs(z-zr),up=smooth(-6500,-6900,x);const floor=lerp(-7,14,up);h=lerp(floor,h,smooth(up>0?150:75,up>.5?760:620,v))}
  else h=k*(3+14*fbm(x/700,z/700));
  const c=land(x,z);if(Math.abs(z+2480)>900||x>-5900)h=Math.min(h,Math.max(-9,(c-10)*.045+Math.max(0,c)**2*.00016)); // slopes into the sea
  const dx=x-6900,dz=z+6300,q=Math.hypot(dx,dz*1.5)/1500;if(q<1)h=Math.max(h,-8+(1-q*q)*150*(.6+.7*fbm(x/500,z/500))); // headland across the bay
  return h}

// ---------------------------------------------------------------- districts
export const DIST={
 core:{name:'Downtown',cell:[104,132],lot:[44,58],h:[46,130],style:{glass:.6,concrete:.24,deco:.16},dam:.2,lit:[.16,.42],sw:7},
 west:{name:'Westend',cell:[108,140],lot:[44,58],h:[40,110],style:{glass:.66,concrete:.24,deco:.1},dam:.22,lit:[.14,.4],sw:7},
 mid: {name:'Midtown',cell:[104,146],lot:[36,54],h:[20,62],style:{concrete:.42,brick:.26,deco:.18,glass:.14},dam:.24,lit:[.12,.34],sw:6},
 old: {name:'Old Town',cell:[66,92],lot:[28,40],h:[12,24],style:{brick:.55,deco:.45},dam:.32,lit:[.1,.3],sw:4},
 ruin:{name:'Northbank Ruins',cell:[104,140],lot:[42,56],h:[26,118],style:{concrete:.52,glass:.28,deco:.1,brick:.1},dam:.86,lit:[0,.03],sw:6},
 port:{name:'Port',cell:[130,170],lot:[56,86],h:[9,17],style:{concrete:.7,brick:.3},dam:.28,lit:[.05,.2],sw:5},
 ind: {name:'Works',cell:[124,165],lot:[50,78],h:[9,22],style:{concrete:.55,brick:.45},dam:.3,lit:[.03,.18],sw:5},
 res: {name:'Residential',cell:[92,150],lot:[56,84],h:[10,27],style:{brick:.52,concrete:.42,deco:.06},dam:.16,lit:[.1,.32],sw:5},
 sub: {name:'Suburbs',cell:[84,152],lot:[62,92],h:[6,10],style:{brick:.7,concrete:.3},dam:.12,lit:[.1,.3],sw:4}};
const jag=(x,z)=>(vnoise(x/420+3,z/420)-.5)*420;
export function districtType(x,z){const j=jag(x,z),d=(a,b)=>Math.hypot(x-a,z-b);
  if(d(60,-120)<1010+j*.4)return'core';if(d(-3350,350)<640+j*.4)return'west';if(Math.hypot((x-1750)*.95,z+2950)<960+j*.6)return'ruin';if(Math.hypot((x+800)*.8,z+2850)<930+j*.4)return'old';
  if(x>3560+j*.3&&z>-1050&&z<3300)return'port';if(Math.abs(z-(2250-.08*x))<330+j*.5||x>2900&&z>3300&&z<4700)return'ind';if(d(0,0)<2500+j||d(-3350,350)<1500+j)return'mid';
  return z>5600+j||z<-5600+j||x<-5000+j?'sub':'res'}
const NAMES=[['Westbank',-4600,-3600],['Ridge Park',-5000,2600],['Southfields',-3200,5400],['Eastmoor',2300,5400],['Bayside',300,-4700],['Harbour Flats',2500,300],['Kings Cross',-1900,-500]];
export function district(x,z){if(land(x,z)<0)return{type:'water',name:Math.abs(riverAt(x,z).d)<260&&x<3900?'River Aske':'Meridian Bay'};if(inAirport(x,z))return{type:'airport',name:'Ashfall Air Base'};if(outDist(x,z)>0)return{type:'hills',name:x<-5900?'Western Ridge':'Outskirts'};
  const t=districtType(x,z);let name=DIST[t].name;if(t==='res'||t==='sub'||t==='mid'){let b=1e9;for(const[n,a,c]of NAMES){const d=Math.hypot(x-a,z-c);if(d<b){b=d;name=n}}}return{type:t,name}}
// Parts of the city still have electricity.
export function power(x,z){const t=districtType(x,z),v=vnoise(x/780+31,z/780+11);return t==='ruin'?0:v>(t==='core'?.26:t==='west'||t==='port'?.34:.47)?1:0}

// ---------------------------------------------------------------- avenues. class: A 78 m of roadway (108 between facades), B 52 (68), F elevated freeway, R railway, C collector, S street, L lane
const line=(x,z,dx,dz)=>{const l=Math.hypot(dx,dz);return{x,z,dx:dx/l,dz:dz/l}};
export const HS={A:39,B:26,F:30,R:16,P:28,C:13,S:7.5,L:5},SW={A:14,B:8,F:7,R:6,P:8,C:6,S:0,L:0};
const north=c=>c[1]<3340;
export const AVENUES=[
 {id:'PN',name:'Airport Boulevard',cls:'P',...line(0,3372,1,0),when:()=>true},
 {id:'PS',name:'South Fence Road',cls:'B',...line(0,6826,1,0),when:c=>c[1]>3400},
 {id:'PW',name:'West Gate',cls:'B',...line(-1026,5000,0,-1),when:c=>c[1]>3400&&c[1]<6800},
 {id:'PE',name:'East Gate',cls:'B',...line(626,5000,0,-1),when:c=>c[1]>3400&&c[1]<6800&&c[0]>-1000},
 {id:'A1',name:'Meridian Avenue',cls:'A',...line(0,0,0,-1),when:north,bridge:'truss'},
 {id:'F1',name:'Ring Freeway',cls:'F',...line(0,2250,1,-.08),when:north},
 {id:'F2',name:'Harbour Freeway',cls:'F',...line(3250,2000,-.08,-1),when:c=>c[0]>700,bridge:'freeway'},
 {id:'A2',name:'Harbour Diagonal',cls:'A',...line(0,-500,4400,1250),when:c=>c[0]>0&&c[1]<2200},
 {id:'A3',name:'Westend Avenue',cls:'A',...line(0,-500,-5900,1750),when:c=>c[0]<0&&c[1]<2300},
 {id:'A7',name:'Bridge Street',cls:'A',...line(1650,0,.1,-1),when:c=>c[0]>0&&c[0]<3100&&c[1]<2200,bridge:'suspension'},
 {id:'A4',name:'Bay Avenue',cls:'A',...line(0,-2350,1700,-2050),when:c=>c[0]>0&&c[1]<-1400},
 {id:'R1',name:'Eastern Railway',cls:'R',...line(0,1250,1,.05),when:c=>c[1]>-1200&&c[1]<2300},
 {id:'A6',name:'Foundry Road',cls:'B',...line(-2250,0,.12,-1),when:c=>c[0]<0&&north(c),bridge:'truss'},
 {id:'A8',name:'Ridge Road',cls:'B',...line(-4300,0,-.06,-1),when:c=>c[0]<-2300&&north(c),bridge:'arch'},
 {id:'A5',name:'Cathedral Street',cls:'B',...line(0,-3700,1,.12),when:c=>c[0]<0&&c[1]<-1300},
 {id:'A9',name:'Southfields Road',cls:'B',...line(0,5150,1,.1),when:c=>c[1]>3400},
 {id:'AA',name:'Kiln Lane',cls:'B',...line(-3300,5000,.05,-1),when:c=>c[1]>3400&&c[0]<-1000},
 {id:'AB',name:'Moor Road',cls:'B',...line(1950,5000,-.05,-1),when:c=>c[1]>3400&&c[0]>600&&c[0]<3300}];
AVENUES.forEach((a,i)=>{a.i=i;a.hs=HS[a.cls];a.nx=-a.dz;a.nz=a.dx;a.sw=SW[a.cls];a.main=a.cls==='A'||a.cls==='B'||a.cls==='F'||a.cls==='P'});
export const heading=(dx,dz)=>Math.atan2(-dx,-dz); // three.js yaw of a direction
// Rectangles kept free of the street grid: [tag, x, z, along, across, angle(rad, direction of 'along')]
export const SITES=[['park',-1150,1745,1560,840,-.02],['stadium',1250,2740,430,430,0],['station',-660,1118,420,140,.05],['cathedral',-650,-2720,190,150,.1],['meridian',109,-240,140,140,0],['tanks',4430,2620,760,560,-.02],['wheel',2560,-3300,150,90,1.0]];

const ang=e=>e.dx!==undefined;
let PLAN=null;
export function plan(){if(PLAN)return PLAN;let pieces=[{...CITY,p:CITY.p.map(q=>q.slice()),tag:null}];const strips=[],blocks=[],sites={};
  const cut=(list,road,nx,nz,d,h,when,lvl)=>{const o=[];for(const P of list){if(P.tag||!when(centroid(P.p))){o.push(P);continue}const[a,s,b]=split(P,nx,nz,d,h,road);if(!s||(!a&&!b)){o.push(P);continue}s.road=road;s.lvl=lvl;strips.push(s);if(a){a.tag=null;o.push(a)}if(b){b.tag=null;o.push(b)}}return o};
  for(const a of AVENUES){pieces=cut(pieces,a,a.nx,a.nz,a.x*a.nx+a.z*a.nz,a.hs,a.when,0);if(a.id==='PE')for(const P of pieces){const c=centroid(P.p);if(inAirport(c[0],c[1])&&Math.abs(area(P.p))<5.5e6)P.tag='airport'}}
  const street=(cls,dx,dz,cob)=>({cls,hs:HS[cls],sw:SW[cls],dx,dz,nx:-dz,nz:dx,main:false,cob});
  for(const[tag,x,z,l,w,an]of SITES){const dx=Math.cos(an),dz=Math.sin(an),i=pieces.findIndex(P=>!P.tag&&inside(P.p,x,z));if(i<0)throw Error('site '+tag);let P=pieces.splice(i,1)[0];
    for(const[nx,nz,h]of[[dx,dz,l/2],[-dx,-dz,l/2],[-dz,dx,w/2],[dz,-dx,w/2]]){const rd=street('C',-nz,nx),hs=rd.hs;const[a,s,b]=split(P,nx,nz,x*nx+z*nz+h+hs,hs,rd);if(s){s.road=rd;s.lvl=1;strips.push(s)}if(b){b.tag=null;pieces.push(b)}P=a}
    P.tag=tag;sites[tag]=P;P.site=[x,z,l,w,an];pieces.push(P)}
  // street grids
  let sid=0;for(const P of pieces){sid++;if(P.tag){if(P.tag!=='airport')blocks.push(P);continue}const c=centroid(P.p);let all=true;for(const q of P.p)if(land(q[0],q[1])>-60)all=false;if(all&&land(c[0],c[1])<-60&&P.p.length<5&&Math.abs(area(P.p))<4e5)continue;
    const r=rng(hash(SEED,Math.round(c[0]),Math.round(c[1])));let best=0,D=[1,0];P.p.forEach((a,i)=>{const b=P.p[(i+1)%P.p.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])*(P.e[i]?.main?(P.e[i].cls==='A'?3:1.4):.5);if(l>best){best=l;D=[(b[0]-a[0]),(b[1]-a[1])]}});const L=Math.hypot(...D);D=[D[0]/L,D[1]/L];
    grid(P,D[0],D[1],r,0)}
  function ext(P,nx,nz){let a=1e9,b=-1e9;for(const q of P.p){const d=q[0]*nx+q[1]*nz;a=Math.min(a,d);b=Math.max(b,d)}return[a,b]}
  function grid(P,dx,dz,r){const c=centroid(P.p),t=districtType(c[0],c[1]),big=Math.abs(area(P.p))>9e5;
    if(big&&t!=='old'){ // collectors first: they quarter large pieces so that each part can follow its own district
      const[a,b]=ext(P,dx,dz),[e,f]=ext(P,-dz,dx),lng=b-a>f-e,n=lng?[dx,dz]:[-dz,dx],[lo,hi]=lng?[a,b]:[e,f],d=lerp(lo,hi,r.range(.42,.58)),rd=street('C',-n[1],n[0]);const[A,s,B]=split(P,n[0],n[1],d,rd.hs,rd);if(s){s.road=rd;s.lvl=1;strips.push(s)}for(const Q of[A,B])if(Q)grid(Q,dx,dz,rng(hash(SEED,Math.round(centroid(Q.p)[0]),Math.round(centroid(Q.p)[1]))));return}
    if(t==='old'){old(P,dx,dz,r,0);return}
    const K=DIST[t],[a,b]=ext(P,-dz,dx),nv=Math.max(1,Math.round((b-a)/(K.cell[0]+15))),pv=(b-a)/nv;let rest=P;
    for(let i=1;i<=nv;i++){let slab=rest;if(i<nv){const rd=street('S',dx,dz);const[A,s,B]=split(rest,-dz,dx,a+pv*i+r.range(-.08,.08)*pv,rd.hs,rd);if(s){s.road=rd;s.lvl=2;strips.push(s)}slab=A;rest=B}if(!slab){if(!rest)break;continue}
      const[e,f]=ext(slab,dx,dz),nu=Math.max(1,Math.round((f-e)/(K.cell[1]+15))),pu=(f-e)/nu;let R=slab;const base=e;for(let k=1;k<=nu;k++){let B=R;if(k<nu){const rd=street('S',-dz,dx);const[A,s,C]=split(R,dx,dz,base+pu*k,rd.hs,rd);if(s){s.road=rd;s.lvl=3;strips.push(s)}B=A;R=C}if(B)block(B);if(!R)break}
      if(!rest)break}}
  function old(P,dx,dz,r,dep){const A=Math.abs(area(P.p));if(A<7600||dep>12){block(P);return}const[a,b]=ext(P,dx,dz),[e,f]=ext(P,-dz,dx),lng=b-a>f-e,an=r.range(-.17,.17),n0=lng?[dx,dz]:[-dz,dx],n=[n0[0]*Math.cos(an)-n0[1]*Math.sin(an),n0[0]*Math.sin(an)+n0[1]*Math.cos(an)],cc=centroid(P.p),w=(lng?b-a:f-e),d=cc[0]*n[0]+cc[1]*n[1]+r.range(-.1,.1)*w,rd=street(dep<3?'S':'L',-n[1],n[0],true);
    const[Q,s,T]=split(P,n[0],n[1],d,rd.hs,rd);if(!Q||!T){block(P);return}if(s){s.road=rd;s.lvl=2+dep;strips.push(s)}old(Q,dx,dz,r,dep+1);old(T,dx,dz,r,dep+1)}
  function block(P){P.tag=null;blocks.push(P)}
  // finish blocks: drop open water, classify
  const out=[];for(const P of blocks){const c=centroid(P.p);let mn=land(c[0],c[1]),mx=mn;for(const q of P.p){const l=land(q[0],q[1]);mn=Math.min(mn,l);mx=Math.max(mx,l)}const lim=c[1]<BEACH.z?BEACH.w:0;if(mx<lim+1)continue;const A=Math.abs(area(P.p));
    if(area(P.p)<0){P.p.reverse();P.e.reverse();P.e.push(P.e.shift())}
    const t=districtType(c[0],c[1]),r=rng(hash(SEED,7,Math.round(c[0]*4),Math.round(c[1]*4)));let kind=P.tag||'built';
    if(kind==='built'){const f=r();if(A<1500)kind='island';else if(mn<14+lim)kind=t==='port'?'yard':'quay';else if(f<({core:.05,west:.05,mid:.05,old:.05,res:.06,sub:.05}[t]||0))kind='park';else if(f<({core:.1,west:.1,mid:.09,old:.09,ruin:.2,ind:.2,res:.08}[t]||0))kind='gap';else if(t==='port'&&f<.55)kind='yard'}
    out.push({id:out.length,p:P.p,e:P.e,c,A,t,kind,shore:mn<lim+25,pw:power(c[0],c[1]),seed:hash(SEED,9,Math.round(c[0]*4),Math.round(c[1]*4)),site:P.site})}
  const st=[];for(const s of strips){let mx=-1e9;const c=centroid(s.p);for(const q of[...s.p,c]){mx=Math.max(mx,land(q[0],q[1])-(q[1]<BEACH.z?BEACH.w:0))}const R=s.road;let a=1e9,b=-1e9;const o=R.x!==undefined?R.x*R.dx+R.z*R.dz:0;for(const q of s.p){const u=q[0]*R.dx+q[1]*R.dz-o;a=Math.min(a,u);b=Math.max(b,u)}
    if(R.x!==undefined&&mx<1)for(let u=a;u<b;u+=60)mx=Math.max(mx,land(R.x+R.dx*u,R.z+R.dz*u));if(mx<1)continue;if(R.x===undefined){let e=1e9,f=-1e9;for(const q of s.p){const v=q[0]*R.nx+q[1]*R.nz;e=Math.min(e,v);f=Math.max(f,v)}R.x=R.dx*0+R.nx*(e+f)/2;R.z=R.nz*(e+f)/2;/* centre line through the foot of the origin */}
    if(area(s.p)<0){s.p.reverse()}st.push({id:st.length,p:s.p,road:R,lvl:s.lvl,s0:a,s1:b,t:districtType(c[0],c[1]),c})}
  return PLAN={blocks:out,strips:st,sites}}
// Position of (along, lateral) on a road
export const onRoad=(R,s,u)=>[R.x+R.dx*s+R.nx*u,R.z+R.dz*s+R.nz*u];
export const roadCoord=(R,x,z)=>[(x-R.x)*R.dx+(z-R.z)*R.dz,(x-R.x)*R.nx+(z-R.z)*R.nz];

export function ground(X,Z,o={}){if(inAirport(X,Z)){o.y=0;o.kind='runway';return o}const l=land(X,Z),c=outDist(X,Z)>0;
  if(c||l<BEACH.w&&beachy(X,Z)){const h=height(X,Z);if(X<DAM.X&&h<RES_Y&&c&&Math.abs(Z-DAM.Z)<1500){o.y=RES_Y;o.kind='water';return o}if(h<WATER_Y){o.y=WATER_Y;o.kind='water'}else{o.y=h;o.kind=c?(h>.5?'hill':'grass'):'sand'}return o}
  if(l<0){o.y=WATER_Y;o.kind='water';return o}o.y=0;const s=SITES[0];o.kind=Math.abs(X-s[1])<s[3]/2&&Math.abs(Z-s[2])<s[4]/2?'park':'road';return o}
