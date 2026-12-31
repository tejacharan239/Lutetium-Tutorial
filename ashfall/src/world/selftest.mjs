#!/usr/bin/env node
// node src/world/selftest.mjs   Proves the layout rules on the whole map (no rendering).
import {city} from './city.js';
import {land,beach,height,onRoad,headAt,roadCoord,typeAt,DIST,TOWNS,fillNow} from './plan.js';
import {colliders} from './massing.js';import {dressTile,tileFires} from './dress.js';import {overlap,axes} from './rig.js';import {inside,area} from './poly.js';
import {inAirport,TILE,HALF} from '../core/map.js';import {rng} from '../core/rng.js';
import {hyp} from './poly.js';
let fails=0;const errs={},bad=(k,m)=>{fails++;(errs[k]??=[]).push(m)},f0=v=>v.toFixed(0),cell=(x,z)=>Math.floor(x/64)*4096+Math.floor(z/64);
{const r=rng(5);let n=0;for(let i=0;i<4e5;i++){const e=10**r.range(-3,5),x=r.range(-e,e),y=r.range(-1,1)*(i&1?e:1);if(hyp(x,y)!==Math.hypot(x,y))n++}if(n)bad('hyp is not Math.hypot',n)}
let t=performance.now();const C=city(),tPlan=performance.now()-t;t=performance.now();for(const f of C.faces)C.drive(C.build(f));const tAll=performance.now()-t;
const all=[...C.S.forced];for(const f of C.faces)for(const l of f.city.values())all.push(...l);
const foot=b=>{if(Math.abs(b.lean||0)>.2)return[];const c=Math.cos(b.yaw),s=Math.sin(b.yaw),o=[];for(const t of b.tiers)if(t.y0<2)for(const p of[-1,1])for(const q of[-1,1]){const x=t.ox+p*t.w/2,z=t.oz+q*t.d/2;o.push([b.x+x*c+z*s,b.z-x*s+z*c])}return o};
// 1. every face is an honest polygon, roads keep their width
for(const f of C.faces)if(!f.ok&&f.A>0)bad('sliver face',f.c.map(f0)+' '+f0(f.A));
// 2. buildings: water, airport, roads, terrain, each other
const G=new Map();all.forEach((b,i)=>{b._i=i;b._c=colliders(b);const r=b.r+1;for(let i=Math.floor((b.x-r)/64);i<=Math.floor((b.x+r)/64);i++)for(let j=Math.floor((b.z-r)/64);j<=Math.floor((b.z+r)/64);j++){const k=i*4096+j;(G.get(k)||G.set(k,[]).get(k)).push(b)}});
let slope=0;for(const b of all){for(const p of foot(b)){if(land(p[0],p[1])<beach(p[0],p[1])+3)bad('in water',`${f0(b.x)},${f0(b.z)}`);if(inAirport(p[0],p[1],2))bad('in airport',`${f0(b.x)},${f0(b.z)}`)}if(Math.abs(height(b.x,b.z))>2.5)slope++;
  const seen=new Set();for(let i=Math.floor((b.x-b.r)/64);i<=Math.floor((b.x+b.r)/64);i++)for(let j=Math.floor((b.z-b.r)/64);j<=Math.floor((b.z+b.r)/64);j++)for(const o of G.get(i*4096+j)||[]){if(o._i<=b._i||seen.has(o)||b.obstacle||o.obstacle)continue;seen.add(o);if(Math.hypot(b.x-o.x,b.z-o.z)<b.r+o.r&&b._c.some(p=>o._c.some(q=>overlap(p,q,.05))))bad('buildings overlap',`${f0(b.x)},${f0(b.z)} / ${f0(o.x)},${f0(o.z)}`)}}
for(const e of C.net.edges)if(e.R.cls!=='X')for(let s=e.S[0];s<=e.S[e.S.length-1];s+=24){const c=onRoad(e.R,s),done=new Set();for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const b of G.get(cell(c[0]+i*64,c[1]+j*64))||[]){if(b.obstacle||done.has(b))continue;done.add(b);for(const p of foot(b)){const q=roadCoord(e.R,p[0],p[1]);if(q[0]>e.S[0]&&q[0]<e.S[e.S.length-1]&&Math.abs(q[1])<e.R.hs-.3&&q[2]<e.R.hs-.3)bad('in arterial',`${e.R.id} ${f0(b.x)},${f0(b.z)} lat ${q[1].toFixed(1)}`)}}}
for(const f of C.faces)for(const s of f.data.strips)for(let u=0;u<s.s1;u+=30){const c=onRoad(s.road,u);for(const b of G.get(cell(c[0],c[1]))||[])if(!b.obstacle&&!C.S.forced.includes(b))for(const p of foot(b))if(inside(s.p,p[0],p[1])&&Math.abs(roadCoord(s.road,p[0],p[1])[1])<s.road.hs-.5)bad('in street',`${f0(b.x)},${f0(b.z)}`)}
// 3. every tile: dressing time, colliders, fires
const props=[],times=[];let nT=0,mxB=0,mxC=0,mxF=0,fires=0,smoke=0,cars=0,trees=0;const N=HALF/TILE;for(let ix=-N;ix<N;ix++)for(let iz=-N;iz<N;iz++){const T=C.tile(ix,iz);if(!T.buildings.length&&!T.blocks.length&&!T.edges.length&&!T.st)continue;const a=performance.now(),d=dressTile(C,ix,iz);times.push(performance.now()-a);nT++;for(const c of d.colliders)props.push(c);for(const n of['sedan','suv','van','bus','truck'])cars+=(d.bag.t.get(n)?.m.length||0)/16;for(const n of['treeA','treeB','oak','fir'])trees+=(d.bag.t.get(n)?.m.length||0)/16;
  mxB=Math.max(mxB,T.buildings.length);mxC=Math.max(mxC,T.buildings.reduce((s,b)=>s+b._c.length,0)+d.colliders.length+(T.st?.colliders.length||0));mxF=Math.max(mxF,d.fires.length);fires+=d.fires.length;smoke+=d.fires.filter(f=>f.smoke).length}times.sort((a,b)=>a-b);
// 4. gates: size and a clear approach of 250 m on both sides
const obs=[...C.S.tiles.values()].flatMap(t=>t.colliders),bc=all.flatMap(b=>b._c),per={};
for(const g of C.gates){const dt=typeAt(g.X,g.Z);(per[land(g.X,g.Z)<0?'on the water':DIST[dt].name]??=[]).push(`${g.kind}@${f0(g.X)},${f0(g.Z)}`);if(g.w<30||g.h<20)bad('gate size',`${g.kind} ${g.w.toFixed(1)}x${g.h.toFixed(1)}`);const box={x:g.X,y:g.y,z:g.Z,hx:g.w/2,hy:g.h/2,hz:250,yaw:g.heading};
  for(let e=-250;e<=250;e+=25)if(height(g.X-Math.sin(g.heading)*e,g.Z-Math.cos(g.heading)*e)>g.y-g.h/2)bad('gate in hill',`${g.kind}@${f0(g.X)},${f0(g.Z)}`);
  for(const[n,L]of[['structure',obs],['building',bc],['prop',props]])for(const q of L)if(Math.abs(q.x-g.X)+Math.abs(q.z-g.Z)<900&&overlap(box,q,.05)){const a=axes(box),dx=q.x-g.X,dz=q.z-g.Z;bad('gate blocked',`#${g.id} ${g.kind}@${f0(g.X)},${f0(g.Z)} by ${n} ${q.ref?.kind||''} along ${f0(dx*a[2][0]+dz*a[2][2])} lat ${f0(dx*a[0][0]+dz*a[0][2])} y ${f0(q.y)} half ${f0(q.hx)},${f0(q.hy)},${f0(q.hz)}`);break}}
for(const q of obs)if(inAirport(q.x,q.z))bad('structure in airport',q.ref?.kind);
if(C.gates.length<40)bad('gates',C.gates.length);for(const d of['core','west','mid','ruin','port','det','farm'])if(!per[DIST[d].name])bad('no gate in',DIST[d].name);
// 5. determinism: forget a face and make it again
{const f=C.faces.find(f=>inside(f.p,-3000,-900)),dig=()=>JSON.stringify([[...f.city],f.data.strips.map(s=>s.p),f.data.blocks.map(b=>[b.p,b.kind])],(k,v)=>k[0]==='_'||k==='bb'?undefined:v),a=dig();f.city=f.data=null;C.drive(C.build(f));if(dig()!==a)bad('determinism',f.id)}
// 6. surface kinds
{const n={};for(const e of C.net.edges)if('ABPC'.includes(e.R.cls))for(let u=e.S[0]+30;u<e.S[e.S.length-1]-30;u+=97){const p=onRoad(e.R,u,2);if(land(p[0],p[1])<beach(p[0],p[1])+3)continue;const k=C.ground(p[0],p[1]).kind;n[k]=(n[k]||0)+1;if(k!=='road')bad('surface on arterial',`${e.R.id} ${f0(p[0])},${f0(p[1])} ${k}`)}
 let q=0;for(const b of all)if(!b.obstacle&&++q%7===0){const t=b.tiers[0],c=Math.cos(b.yaw),s=Math.sin(b.yaw);const k=C.ground(b.x+t.ox*c+t.oz*s,b.z-t.ox*s+t.oz*c).kind;if(k!=='building')bad('surface under building',`${f0(b.x)},${f0(b.z)} ${k}`)}
 const o={},a=performance.now();for(let i=0;i<1e5;i++){const k=C.ground((i*137)%20000-10000,(i*253)%20000-10000).kind;o[k]=(o[k]||0)+1}console.log('ground()',((performance.now()-a)/100).toFixed(2),'us',JSON.stringify(o))}
for(const k in errs)console.log(`FAIL ${k}: ${errs[k].length}\n   `+errs[k].slice(0,8).join('\n   '));
const ty={};for(const b of all)ty[typeAt(b.x,b.z)]=(ty[typeAt(b.x,b.z)]||0)+1;let nb=0,ns=0;for(const f of C.faces){nb+=f.data.blocks.length;ns+=f.data.strips.length}
console.log(`${2*HALF/1000} km map. At load ${f0(tPlan)} ms, all ${C.faces.length} faces ${f0(tAll)} ms (done in slices). ${C.net.roads.length-4} arterials, ${ns} streets, ${nb} blocks, ${all.length} buildings`,JSON.stringify(ty),slope,'on uneven ground');
console.log(`per tile: ${mxB} buildings max, ${mxC} colliders max, ${mxF} fires max; whole map ${fires} fires, ${smoke} smoking, ${cars} vehicles, ${trees} trees; dressing median ${times[times.length>>1].toFixed(2)} ms, p95 ${times[times.length*.95|0].toFixed(2)}`);
console.log(C.gates.length,'gates',JSON.stringify(Object.fromEntries(Object.entries(per).map(([k,v])=>[k,v.length]))));console.log(C.landmarks.length,'landmarks',C.landmarks.map(l=>`${l.name} ${f0(l.X)},${f0(l.Z)}`).join('; '));
console.log(fails?fails+' FAILURES':'ALL PASS');process.exit(fails?1:0);
