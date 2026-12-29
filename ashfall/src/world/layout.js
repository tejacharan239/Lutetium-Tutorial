// World layout: course, districts, blocks, buildings, obstacle pacing. Pure maths, no three.js: src/world/selftest.mjs runs it in node.
import {rng,hash,clamp,lerp,smooth} from '../core/rng.js';
import {Bag,Rig} from './rig.js';
import {KINDS} from './obstacles.js';
import {dress} from './dress.js';
export const L=200,SEED=90210,SPEED=230;

// ---------------------------------------------------------------- course
// Sum of sines: C-infinity. Worst case curvature 6e-4 (radius > 1650 m), |x| < 420 m, heading within +-24 degrees.
const WAVES=[[230,1150,.0],[105,615,1.1],[26,470,2.3]],X0=WAVES.reduce((a,[A,,f])=>a+A*Math.sin(f),0);
export function course(s,o={x:0,heading:0}){let x=-X0,d=0;for(let i=0;i<3;i++){const w=WAVES[i],a=s/w[1]+w[2];x+=w[0]*Math.sin(a);d+=w[0]/w[1]*Math.cos(a)}o.x=x;o.heading=-Math.atan(d);return o}
// signed curvature, > 0 = bending right
export function curvature(s){let d=0,e=0;for(const[A,P,f]of WAVES){const a=s/P+f;d+=A/P*Math.cos(a);e-=A/P/P*Math.sin(a)}return e/Math.pow(1+d*d,1.5)}
const T={x:0,heading:0};
// Point u metres right of the course at s: absolute (x, z=-s-...)
export function point(s,u,o=[0,0]){course(s,T);o[0]=T.x+u*Math.cos(T.heading);o[1]=-s-u*Math.sin(T.heading);return o}
// Course coordinates of a point (Newton): returns {s,u}
export function project(x,z,o={s:0,u:0}){let s=-z;for(let i=0;i<4;i++){course(s,T);const c=Math.cos(T.heading),n=Math.sin(T.heading),dx=x-T.x,dz=z+s;s-=(dx*n+dz*c)*c;o.u=dx*c-dz*n}o.s=s;return o}

// ---------------------------------------------------------------- districts
// hw: avenue half width at the facades. h: height ranges for row 0 / rows 1-3. dam: share of damaged buildings. canyon: mean wall height (reflection occlusion).
export const DISTRICTS={
 core:   {name:'Financial core', hw:56,h0:[85,215],h1:[110,310],lots:[1,2],style:{glass:.62,concrete:.24,deco:.14},dam:.24,lit:[.1,.34],park:.05,gap:.06,canyon:130},
 old:    {name:'Old town',       hw:52,h0:[17,40], h1:[20,72],  lots:[2,4],style:{brick:.52,deco:.38,concrete:.1},dam:.3,lit:[.05,.25],park:.13,gap:.06,canyon:30},
 river:  {name:'Riverfront',     hw:62,h0:[42,165],h1:[70,250], lots:[1,3],style:{glass:.38,concrete:.2,brick:.18,deco:.24},dam:.2,lit:[.1,.3],park:.08,gap:.07,canyon:90},
 freeway:{name:'Elevated line',  hw:63,h0:[20,78], h1:[28,135], lots:[1,3],style:{concrete:.55,brick:.3,glass:.15},dam:.34,lit:[.05,.22],park:.07,gap:.12,canyon:45},
 port:   {name:'Port',           hw:65,h0:[9,22],  h1:[12,46],  lots:[1,2],style:{concrete:.66,brick:.34},dam:.32,lit:[.02,.12],park:0,gap:.2,canyon:16},
 ruin:   {name:'Collapsed zone', hw:57,h0:[42,150],h1:[45,190], lots:[1,2],style:{concrete:.5,glass:.3,deco:.12,brick:.08},dam:.8,lit:[0,.06],park:.06,gap:.1,canyon:80}};
const ORDER=['core','old','river','freeway','port','ruin'];
const DL=[];let lastType='ruin';
function growDistricts(s){while(!DL.length||DL[DL.length-1].s1<=s){const k=DL.length,cyc=Math.floor(k/6),i=k%6;let ord=ORDER;
    if(cyc>0){const r=rng(hash(SEED,5,cyc));ord=[...ORDER];for(let a=5;a>0;a--){const b=r.int(0,a);[ord[a],ord[b]]=[ord[b],ord[a]]}
      let prev=DL[cyc*6-1].type;if(ord[0]===prev)ord.push(ord.shift())}
    const s0=k?DL[k-1].s1:-1e9,len=1500+Math.round(rng(hash(SEED,6,k))()*18)*50;DL.push({k,type:ord[i],s0,s1:(k?s0:0)+len})}}
export function districtAt(s){growDistricts(s);let a=0,b=DL.length-1;while(a<b){const m=(a+b)>>1;if(DL[m].s1>s)b=m;else a=m+1}return DL[a]}
// Blend: weight of the neighbouring district within 240 m of a border
function neighbour(s,d){const W=240;if(s>d.s1-W){growDistricts(d.s1+1);return[DL[d.k+1],.5*smooth(d.s1-W,d.s1,s)]}if(d.k>0&&s<d.s0+W)return[DL[d.k-1],.5*(1-smooth(d.s0,d.s0+W,s))];return[d,0]}

// ---------------------------------------------------------------- streets
export const crossS=j=>j*110+14*(hash(SEED,1,j)/2147483648-1);
export const jAt=s=>Math.floor(s/110);
const ROWS=[[0,44],[58,100],[112,156],[168,214]]; // depth of building rows behind the facade line; between them back streets

export class Layout{
  constructor(start=0){this.start=start;this.sites=[];this.siteAt=new Map();this.blocks=new Map();this.pr=rng(hash(SEED,31,Math.round(start)))}

  // ------------------------------------------------ obstacle pacing
  gapSize(s){const d=clamp(s/26000);return{gw:lerp(34,22,d),gh:lerp(25.5,16.5,d)}}
  env(s){const D=districtAt(s),p=DISTRICTS[D.type],[N,w]=neighbour(s,D);return{hw:Math.round(lerp(p.hw,DISTRICTS[N.type].hw,w)),type:D.type,water:this.isWater(D,s),rail:this.railSide(D,s),...this.gapSize(s)}}
  isWater(D,s){return D.type==='river'&&s>D.s0+130&&s<D.s1-130}
  railSide(D,s){return D.type==='freeway'&&s>D.s0+60&&s<D.s1-60?(hash(SEED,8,D.k)&1?1:-1):0}
  plan(sMax){const BAG={core:['skybridge',3,'crane',2,'truss',2,'gate',2,'toppled',1,'airship',1],old:['truss',3,'viaduct',2,'airship',2,'crane',2,'toppled',1],river:['suspension',4,'truss',3,'skybridge',2,'crane',1],
      freeway:['overpass',3,'viaduct',3,'pylons',3,'crane',1,'truss',1],port:['gantry',5,'pylons',2,'truss',1,'crane',2],ruin:['toppled',5,'overpass',2,'airliner',2,'crane',1,'gate',2,'airship',1]};
    const S=this.sites,r=this.pr;
    while(!S.length||S[S.length-1].s<sMax){const p=S[S.length-1],n=S.length;
      const base=lerp(560,395,clamp(((p?.s??0)-0)/36000)),target=p?p.s+base+r.range(-45,45):this.start+900,lo=p?p.s+352:this.start+835,hi=p?p.s+598:this.start+965;
      const cand=[];for(let j=jAt(lo)-1;j<=jAt(hi)+2;j++){const a=crossS(j),b=(a+crossS(j+1))/2;if(a>=lo&&a<=hi)cand.push({s:a,j,at:'cross'});if(b>=lo&&b<=hi)cand.push({s:b,j,at:'mid'})}
      cand.sort((a,b)=>Math.abs(a.s-target)-Math.abs(b.s-target));
      let best=null;
      for(let t=0;t<120&&!best;t++){const c=cand[Math.min(cand.length-1,Math.floor(t/20*cand.length/6+r()*2))],e=this.env(c.s),bag=BAG[e.type];
        let sum=0;for(let i=1;i<bag.length;i+=2)sum+=bag[i];let q=r()*sum,kind='truss';for(let i=0;i<bag.length;i+=2){q-=bag[i+1];if(q<=0){kind=bag[i];break}}
        const K=KINDS[kind];if(K.at!==c.at)continue;if(p&&p.kind===kind&&t<80)continue;if(S.length>1&&S[n-2].kind===kind&&t<40)continue;
        if(e.water&&(kind==='airliner'||kind==='overpass'))continue;
        e.side=e.rail?-e.rail:0;if(!e.side)e.side=undefined;
        const o=K.plan(r,e);if(!o)continue;
        if(e.rail){const m=26;if(e.rail>0){const R=o.gap.u+o.gap.w/2;if(R>m&&o.gap.y-o.gap.h/2<13.5){o.gap.w-=R-m;o.gap.u-=(R-m)/2}}else{const R=-(o.gap.u-o.gap.w/2);if(R>m&&o.gap.y-o.gap.h/2<13.5){o.gap.w-=R-m;o.gap.u+=(R-m)/2}}}
        if(o.gap.w<(kind==='gate'?e.gw-1.01:e.gw)||o.gap.h<e.gh-.01)continue;
        if(p&&!Layout.fair(p,{...o,s:c.s}))continue;
        best={...o,...c,kind,env:e}}
      if(!best)throw Error('no obstacle fits at '+target);
      best.id=n;best.seed=hash(SEED,40,n,Math.round(best.s));S.push(best);this.siteAt.set(best.at+best.j,best)}
  }
  // Pacing rules between consecutive obstacles.
  static fair(a,b){const ds=b.s-a.s,op={climb:'dive',dive:'climb',left:'right',right:'left'};if(op[a.hint]===b.hint&&ds<SPEED*2+80)return false;
    return Layout.shift(a.gap,b.gap)<=11*(ds/SPEED)**2} // bang-bang manoeuvre at <= 4.5 g: d = a t^2 / 4
  static shift(g,h){const ax=(g.w+h.w)/2-14,ay=(g.h+h.h)/2-9;return Math.hypot(Math.max(0,Math.abs(g.u-h.u)-ax),Math.max(0,Math.abs(g.y-h.y)-ay))}
  crossW(j){const s=this.siteAt.get('cross'+j);return s?Math.max(13,s.D/2+3.2):7.5+3.5*(hash(SEED,2,j)/4294967296)}

  // ------------------------------------------------ blocks
  block(j){let b=this.blocks.get(j);if(b)return b;
    const c0=crossS(j),c1=crossS(j+1);this.plan(c1+700);
    b=this.make(j,c0,c1);this.blocks.set(j,b);if(this.blocks.size>90)for(const k of this.blocks.keys()){if(Math.abs(k-j)>45)this.blocks.delete(k)}
    return b}
  make(j,c0,c1){const w0=this.crossW(j),w1=this.crossW(j+1),sa=c0+w0,sb=c1-w1,sm=(sa+sb)/2,D=districtAt(sm),P=DISTRICTS[D.type],[N,nw]=neighbour(sm,D),Q=DISTRICTS[N.type],r=rng(hash(SEED,10,j));
    const hw=Math.round(lerp(P.hw,Q.hw,nw)),site=this.siteAt.get('mid'+j),cross=this.siteAt.get('cross'+j);
    const o={bag:new Bag(),colliders:[],fires:[],lean:[]},g=new Rig(o);
    const b={j,c0,c1,sa,sb,w0,w1,s:sm,D,type:D.type,hw,water:this.isWater(D,sa)&&this.isWater(D,sb),rail:this.railSide(D,sm),cobble:D.type==='old',canyon:lerp(P.canyon,Q.canyon,nw),site,cross,sides:{},buildings:[],out:o,r};
    b.waterPrev=this.isWater(D,c0-20-w0)&&b.water;
    // obstacle structures first: they own their footprint
    for(const q of[cross,site])if(q){const at=course(q.s,{x:0,heading:0});g.frame(at.x,-q.s,at.heading);g.kind='obstacle';
      const bb=q.bb,ob={id:q.id,kind:q.kind,s:q.s,x:at.x,y:(bb[0]+bb[1])/2,w:2*q.env.hw,h:bb[1]-bb[0],d:q.D,yaw:at.heading,hint:q.hint,passed:false,
        gap:{x:at.x+q.gap.u*Math.cos(at.heading),y:q.gap.y,dz:-q.gap.u*Math.sin(at.heading),w:q.gap.w,h:q.gap.h,u:q.gap.u}};
      (b.obstacles??=[]).push(ob);g.ref=ob;KINDS[q.kind].build(g,q,rng(q.seed),{...q.env,hw:q.at==='mid'?hw:q.env.hw});g.ref=null;g.kind='prop'}
    // district ends of the river open into a basin on one side: a vista across water
    const basin=b.water&&(!this.isWater(D,sa-150)?-1:!this.isWater(D,sb+150)?1:0);
    for(const k of[-1,1]){const req=site?.req;let kind='built';
      if(basin===k&&!req)kind='basin';else if(req){if(req.empty===k)kind='ruinfield'}else if(!site){const x=r();if(x<P.park)kind='park';else if(x<P.park+P.gap)kind='gap'}
      const S=b.sides[k]={kind};if(kind!=='basin')this.fill(b,k,S,P,Q,nw,req,r)}
    for(const e of o.lean){const c=[];b.buildings.push(finish(e,c,r));o.colliders.push(...c)}
    dress(b,g,r,{P,point,course,district:DISTRICTS});
    return b}

  fill(b,k,S,P,Q,nw,req,r){const{sa,sb,hw}=b,kap=curvature(b.s)*k; // > 0: this side is on the inside of the bend
    const land=Math.abs(curvature(b.s))>3.2e-4&&kap<0&&b.j%2===0,cs={x:0,heading:0};
    for(let row=0;row<4;row++){
      if(row===0&&(S.kind==='park'||S.kind==='gap'||S.kind==='ruinfield'))continue;
      if(row===1&&S.kind==='gap'&&k<0)continue; // sun side: let the light in
      const p=r()<nw?Q:P,[d0,d1]=ROWS[row],u0=hw+d0,u1=hw+d1,forced=row===0&&(req?.towers||req?.roofs||req?.tower===k);
      let n=forced?1:r.int(...p.lots);if(row>0&&n>1&&r.chance(.5))n--;
      const cuts=[0];for(let i=1;i<n;i++)cuts.push((i+r.range(-.16,.16))/n);cuts.push(1);
      for(let i=0;i<n;i++){
        if(!forced&&row>0&&r.chance(.1))continue; // courtyards and car parks
        const s0=lerp(sa,sb,cuts[i])+(i?.6:1),s1=lerp(sa,sb,cuts[i+1])-(i<n-1?.6:1),sc=(s0+s1)/2;course(sc,cs);
        const arc=(s1-s0)/Math.cos(cs.heading),front=arc*(1-kap*u0),rear=arc*(1-kap*u1);let d=Math.min(front,rear)-.5;if(d<9)continue;
        let style=pickStyle(r,p.style),h=row===0?r.range(...p.h0):r.range(...p.h1)*r.range(.75,1.1),lm=false;
        const env=.72+.5*Math.sin(b.s/310+k)*Math.sin(b.s/127+row*1.7);if(row&&p.canyon>40)h*=lerp(1,.7+env*.6,.8);
        if(row===0&&p.canyon>60&&r.chance(.16))h*=.42;
        if(p===DISTRICTS.old&&row===0&&n>=2&&i===0&&r.chance(.2)){lm='church'}
        if(row===1&&land&&!forced&&(p.canyon>60||r.chance(.3))&&i===0){h=r.range(250,350)*(p.canyon>60?1:.6);lm='tower';style=r.pick(['glass','deco'])}
        if(row===1&&S.kind==='gap')h*=.55;
        let w=d1-d0;if(row===0&&!forced)w=Math.min(w,h<30?r.range(18,34):r.range(26,42));else w=Math.min(w,r.range(26,42));
        const set=forced?0:row===0?(p.canyon>60&&r.chance(.4)?r.range(1,5):0):r.range(0,2);if(set+w>d1-d0)w=d1-d0-set;
        if(d>54&&!forced&&style!=='brick'&&row>0)d=r.range(38,54);if(h>120&&d>62)d=r.range(44,60);
        if(forced){if(req.towers)h=Math.max(h,req.towers*r.range(1,1.25));if(req.roofs)h=req.roofs;if(req.tower===k)h=Math.max(req.h,h);d=Math.min(d,Math.max(46,d*.8))}
        const pt=point(sc,k*(u0+set+w/2)),dam=r()<p.dam?r.range(.35,1):r.range(0,.16);
        const e={x:pt[0],z:pt[1],yaw:cs.heading,row,style,k,damage:dam,lit:r.range(...p.lit)*(dam>.5?.3:1)*(r.chance(.2)?0:1),tiers:tiersFor(style,h,w,d,r,k,lm,p===DISTRICTS.port,req?.roofs&&row===0)};
        if(req?.tower===k&&row===0)e.damage=.7;
        if(row===0&&dam>.78&&!forced&&h>40&&r.chance(.6))e.lean=-k*r.range(.008,.03);
        const c=[];b.buildings.push(finish(e,c,r));b.out.colliders.push(...c)
      }}}
}
function pickStyle(r,m){let q=r();for(const k in m){q-=m[k];if(q<=0)return k}return Object.keys(m)[0]}

// Stacked boxes. w = local x (depth away from the avenue), d = local z (frontage).
function tiersFor(style,h,w,d,r,k,lm,port,flat){const t=[],add=(y0,y1,w,d,ox=0,oz=0)=>t.push({y0,y1,w,d,ox,oz});
  if(flat||port&&h<30){add(0,h,w,d);if(!flat&&r.chance(.4)&&w>14&&d>14)add(h,h+r.range(2.5,5),w*.35,d*.3,0,d*.2);return t}
  if(lm==='church'){const s=Math.min(11,w*.5,d*.4),H=r.range(50,68);add(0,18,w,d*.55,0,d*.2);t.length=0; // nave behind, tower at the corner
    add(0,H*.62,s,s,-k*(w-s)/2,(d-s)/2);add(H*.62,H*.8,s*.8,s*.8,-k*(w-s)/2,(d-s)/2);add(H*.8,H*.93,s*.5,s*.5,-k*(w-s)/2,(d-s)/2);add(H*.93,H,s*.2,s*.2,-k*(w-s)/2,(d-s)/2);return t}
  if(style==='deco'&&h>45){const n=h>130?r.int(4,5):r.int(2,4);let y=0,W=w,D=d;for(let i=0;i<n;i++){const y1=i===n-1?h:y+(h-y)*r.range(.42,.62);add(y,y1,W,D);y=y1;W*=r.range(.68,.86);D*=r.range(.68,.86)}
    if(h>110)add(h,h+r.range(12,h*.16),W*.35,D*.35);return t}
  if(style==='glass'&&h>60){const ph=r.range(12,24),ins=r.range(.7,.9),z=r.range(-.5,.5);
    if(r.chance(.6)){add(0,ph,w,d);const W=w*ins,D=d*ins,oz=(d-D)*z*.9;if(r.chance(.45)){const m=h*r.range(.55,.85);add(ph,m,W,D,0,oz);add(m,h,W*r.range(.6,.85),D*r.range(.6,.85),0,oz)}else add(ph,h,W,D,0,oz)}
    else{add(0,h*.94,w,d);add(h*.94,h,w*.8,d*.8)}if(h>150&&r.chance(.5)){const l=t[t.length-1];add(h,h+r.range(8,18),l.w*.35,l.d*.35,0,l.oz)}return t}
  if(style==='concrete'&&h>38){if(r.chance(.35)&&d>34){const m=h*r.range(.5,.85);add(0,m,w,d);add(m,h,w,d*.5,0,d*.25*r.sign())}else add(0,h,w,d);const l=t[t.length-1];add(h,h+r.range(3.5,7),l.w*.4,l.d*.35,0,l.oz);return t}
  add(0,h,w,d);if(r.chance(.6))add(h,h+r.range(2.8,4.5),w*.3,d*.24,w*r.range(-.2,.2),d*r.range(-.3,.3));return t}
// Descriptor + its colliders. Lean turns the whole stack about the local z axis through (x,0,z).
function finish(e,out,r){const top=e.tiers[e.tiers.length-1].y1,b={id:0,seed:r.int(0,1e9),x:e.x,z:e.z,yaw:e.yaw,row:e.row,style:e.style,damage:e.damage,lit:e.lit,tiers:e.tiers};b.id=b.seed;
  if(e.lean)b.lean=e.lean;if(e.obstacle)b.obstacle=true;
  if(e.damage>.62&&top>26&&!e.obstacle)b.ruin={y:top-Math.min(16,top*r.range(.08,.2)),seed:r.int(0,1e6)};
  const c=Math.cos(e.yaw),s=Math.sin(e.yaw),l=e.lean||0,cl=Math.cos(l),sl=Math.sin(l);
  for(const t of e.tiers){const y=(t.y0+t.y1)/2,lx=t.ox*cl-y*sl,ly=t.ox*sl+y*cl;
    out.push({x:e.x+lx*c+t.oz*s,y:ly,z:e.z-lx*s+t.oz*c,hx:t.w/2,hy:(t.y1-t.y0)/2,hz:t.d/2,yaw:e.yaw,pitch:0,roll:l,kind:e.obstacle?'obstacle':'building',ref:e.obstacle?(e.ref||b):b,own:b})}
  return b}
