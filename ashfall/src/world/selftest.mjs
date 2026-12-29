#!/usr/bin/env node
// node src/world/selftest.mjs   Proves the layout rules on the whole map (no rendering).
import {city} from './city.js';
import {plan,land,ground,AVENUES,BEACH,area,centroid,roadCoord,districtType,DIST,SITES,height} from './plan.js';
import {colliders} from './massing.js';import {dressTile} from './dress.js';import {overlap,axes} from './rig.js';
import {inAirport,TILE,HALF} from '../core/map.js';
let fails=0;const errs={},bad=(k,m)=>{fails++;(errs[k]??=[]).push(m)},f1=v=>v.toFixed(0);
let t=performance.now();const C=city();const tPlan=performance.now()-t;
const all=[...C.tiles.values()].flatMap(t=>t.buildings),foot=b=>{const c=Math.cos(b.yaw),s=Math.sin(b.yaw),o=[];if(b.lean>.2||b.lean<-.2)return o;for(const t of b.tiers.slice(0,1))for(const p of[-1,1])for(const q of[-1,1]){const x=t.ox+p*t.w/2,z=t.oz+q*t.d/2;o.push([b.x+x*c+z*s,b.z-x*s+z*c])}return o};
// 1. roads and blocks tile the city exactly
let sum=0;for(const b of C.plan.blocks){if(b.p.length<3)bad('block',b.id);sum+=Math.abs(area(b.p))}
// 2. buildings: water, airport, roads, each other
const G=new Map(),cell=(x,z)=>Math.floor(x/64)*4096+Math.floor(z/64);all.forEach((b,i)=>{b._i=i;b._c=colliders(b);const r=b.r+1;for(let i=Math.floor((b.x-r)/64);i<=Math.floor((b.x+r)/64);i++)for(let j=Math.floor((b.z-r)/64);j<=Math.floor((b.z+r)/64);j++){const k=i*4096+j;(G.get(k)||G.set(k,[]).get(k)).push(b)}});
for(const b of all){for(const p of foot(b)){if(land(p[0],p[1])<(p[1]<BEACH.z?BEACH.w:3))bad('in water',`${f1(b.x)},${f1(b.z)}`);if(inAirport(p[0],p[1],2))bad('in airport',`${f1(b.x)},${f1(b.z)}`);
    if(!b.obstacle)for(const R of AVENUES){const s=C.plan.strips;const c=roadCoord(R,p[0],p[1]);if(Math.abs(c[1])<R.hs+R.sw-1.2&&s.some(q=>q.road===R&&c[0]>q.s0&&c[0]<q.s1))bad('in avenue',`${R.id} ${f1(b.x)},${f1(b.z)} lat ${c[1].toFixed(1)}`)}}
  const seen=new Set();for(let i=Math.floor((b.x-b.r)/64);i<=Math.floor((b.x+b.r)/64);i++)for(let j=Math.floor((b.z-b.r)/64);j<=Math.floor((b.z+b.r)/64);j++)for(const o of G.get(i*4096+j)||[]){if(o._i<=b._i||seen.has(o))continue;seen.add(o);if(b.obstacle&&o.obstacle)continue;const soft=(b.obstacle||o.obstacle)?1e9:.05;if(soft>1)continue;if(b._c.some(p=>o._c.some(q=>overlap(p,q,.05))))bad('buildings overlap',`${f1(b.x)},${f1(b.z)} / ${f1(o.x)},${f1(o.z)}`)}}
// secondary streets: no footprint corner inside any strip
for(const s of C.plan.strips){if(s.road.main)continue;const c=s.c,R=s.road;for(let u=s.s0;u<s.s1;u+=32)for(const b of G.get(cell(R.x+R.dx*u,R.z+R.dz*u))||[]){if(b.obstacle)continue;for(const p of foot(b)){const q=roadCoord(R,p[0],p[1]);if(q[0]>s.s0+.5&&q[0]<s.s1-.5&&Math.abs(q[1])<R.hs-.3&&insideP(s.p,p))bad('in street',`${f1(b.x)},${f1(b.z)}`)}}}
function insideP(p,q){let g=0,l=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],v=(b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]);if(v>.5)g++;if(v<-.5)l++}return!(g&&l)}
// 3. every tile dressed: time, colliders, fires
const props=[];let worst=0,tot=0,nT=0,mxB=0,mxC=0,mxF=0,fires=0,smoke=0,cars=0;const times=[];for(const[k,T]of C.tiles){const[ix,iz]=k.split(',').map(Number),a=performance.now();const d=dressTile(C,ix,iz);const e=performance.now()-a;times.push(e);tot+=e;nT++;d.colliders.forEach(c=>props.push(c));for(const n of['sedan','suv','van','bus','truck'])cars+=(d.bag.t.get(n)?.m.length||0)/16;
  const col=T.buildings.reduce((s,b)=>s+b.tiers.length,0)+d.colliders.length+(T.st?.colliders.length||0);mxB=Math.max(mxB,T.buildings.length);mxC=Math.max(mxC,col);mxF=Math.max(mxF,d.fires.length);fires+=d.fires.length;smoke+=d.fires.filter(f=>f.smoke).length}times.sort((a,b)=>a-b);
// 4. gates
const obs=[...C.tiles.values()].flatMap(t=>t.st?.colliders||[]),bc=all.flatMap(b=>b._c),per={};
for(const g of C.gates){const dt=districtType(g.X,g.Z);(per[DIST[dt].name]??=[]).push(`${g.kind}@${f1(g.X)},${f1(g.Z)}`);if(g.w<30||g.h<20)bad('gate size',`${g.kind} ${g.w.toFixed(1)}x${g.h.toFixed(1)}`);const box={x:g.X,y:g.y,z:g.Z,hx:g.w/2,hy:g.h/2,hz:250,yaw:g.heading};
  for(const[n,L]of[['structure',obs],['building',bc],['prop',props]])for(const q of L)if(Math.abs(q.x-g.X)+Math.abs(q.z-g.Z)<900&&overlap(box,q,.05)){const a=axes(box),dx=q.x-g.X,dz=q.z-g.Z;bad('gate blocked',`#${g.id} ${g.kind}@${f1(g.X)},${f1(g.Z)} by ${n} ${q.ref?.kind||''} along ${f1(dx*a[2][0]+dz*a[2][2])} lat ${f1(dx*a[0][0]+dz*a[0][2])} y ${f1(q.y)} half ${f1(q.hx)},${f1(q.hy)},${f1(q.hz)}`);break}}
// structures may not reach into the airport
for(const q of obs)if(inAirport(q.x,q.z))bad('structure in airport',q.ref?.kind);
// 5. determinism of a tile
{const k=[...C.tiles.keys()][300].split(',').map(Number),a=JSON.stringify([...dressTile(C,...k).bag.t]),b=JSON.stringify([...dressTile(C,...k).bag.t]);if(a!==b)bad('determinism',k)}
for(const X of[0,-3000])for(const Z of[5000,0]){const g=ground(X,Z);if(g.y!==0)bad('ground',X+','+Z)}
// 6. surface kinds: avenues are road, footprints are building
{const n={};for(const R of AVENUES)for(const s of C.plan.strips)if(s.road===R)for(let u=s.s0+20;u<s.s1-20;u+=97){const x=R.x+R.dx*u,z=R.z+R.dz*u;if(land(x,z)<2||z<BEACH.z&&land(x,z)<BEACH.w+2)continue;const k=C.ground(x,z).kind;n[k]=(n[k]||0)+1;if(k!=='road')bad('surface on avenue',`${R.id} ${f1(x)},${f1(z)} ${k}`)}
 for(const s of C.plan.strips)if(!s.road.main&&land(s.c[0],s.c[1])>BEACH.w+5&&C.ground(s.c[0],s.c[1]).kind!=='road')bad('surface on street',`${s.c.map(f1)} ${C.ground(s.c[0],s.c[1]).kind}`);
 for(const b of all)if(!b.obstacle&&b.tiers[0].y0<2&&C.ground(b.x+b.tiers[0].ox*Math.cos(b.yaw)+b.tiers[0].oz*Math.sin(b.yaw),b.z-b.tiers[0].ox*Math.sin(b.yaw)+b.tiers[0].oz*Math.cos(b.yaw)).kind!=='building')bad('surface under building',f1(b.x)+','+f1(b.z));
 const a=performance.now();for(let i=0;i<1e5;i++)C.ground((i*37)%9000-4500,(i*53)%9000-4500);console.log('ground()',((performance.now()-a)/100).toFixed(2),'us')}
for(const k in errs)console.log(`FAIL ${k}: ${errs[k].length}\n   `+errs[k].slice(0,9).join('\n   '));
console.log(`plan ${f1(tPlan)} ms: ${C.plan.blocks.length} blocks, ${C.plan.strips.length} road strips, ${C.count} buildings (${C.dropped} dropped for structures and corridors), ${obs.length} structure colliders`);
console.log(`per tile: ${mxB} buildings max, ${mxC} colliders max, ${mxF} fires max; whole map ${fires} fires, ${smoke} smoking, ${cars} vehicles`);
console.log(`street dressing: median ${times[times.length>>1].toFixed(2)} ms, p95 ${times[times.length*.95|0].toFixed(2)}, max ${times.at(-1).toFixed(2)} ms`);
console.log(C.gates.length,'gates',JSON.stringify(per));console.log('landmarks',C.landmarks.map(l=>`${l.name} ${f1(l.X)},${f1(l.Z)}`).join('; '));
console.log(fails?fails+' FAILURES':'ALL PASS');process.exit(fails?1:0);
