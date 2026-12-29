#!/usr/bin/env node
// node src/world/selftest.mjs [km=60]   Proves the layout rules on the pure layout (no rendering).
import {Layout,course,curvature,project,crossS,jAt,districtAt,DISTRICTS,SPEED} from './layout.js';
import {overlap,axes} from './rig.js';
import {FLOOR} from './obstacles.js';
const KM=+(process.argv[2]||60),END=KM*1000,t0=Date.now();let fails=0;const errs={};
const bad=(k,m)=>{fails++;(errs[k]??=[]).push(m)};const at={x:0,heading:0},P={s:0,u:0};

// 1. course
let R=1e9,X=0;for(let s=-500;s<END;s+=5){R=Math.min(R,1/Math.abs(curvature(s)));const c=course(s);X=Math.max(X,Math.abs(c.x));const d=(course(s+.5).x-course(s-.5).x);if(Math.abs(Math.atan(-d)-c.heading)>1e-5)bad('heading',s)}
if(R<1500)bad('radius',R);if(X>500)bad('x',X);

const corners=b=>{const a=axes(b),o=[];for(const i of[-1,1])for(const j of[-1,1])for(const k of[-1,1])o.push([0,1,2].map(n=>[b.x,b.y,b.z][n]+i*b.hx*a[0][n]+j*b.hy*a[1][n]+k*b.hz*a[2][n]));return o};
function run(start,end){
  const l=new Layout(start);l.plan(end+800);const S=l.sites.filter(o=>o.s<end);
  // 2. pacing
  if(S[0].s-start<830||S[0].s-start>970)bad('first',S[0].s-start);
  let minGap=1e9,maxGap=0,minW=1e9,minH=1e9;
  S.forEach((o,i)=>{const g=l.gapSize(o.s);if(o.gap.w<g.gw-1.1||o.gap.h<g.gh-.1||o.gap.w<20||o.gap.h<15)bad('gapsize',`${o.kind}@${o.s|0} ${o.gap.w}x${o.gap.h}`);if(o.s<6000&&(o.gap.w<29||o.gap.h<22))bad('earlygap',`${o.kind}@${o.s|0} ${o.gap.w}x${o.gap.h}`);
    minW=Math.min(minW,o.gap.w);minH=Math.min(minH,o.gap.h);
    if(!i)return;const p=S[i-1],d=o.s-p.s;minGap=Math.min(minGap,d);maxGap=Math.max(maxGap,d);if(d<350||d>600)bad('spacing',d);
    const op={climb:'dive',dive:'climb',left:'right',right:'left'};if(op[p.hint]===o.hint&&d<2*SPEED)bad('opposite',`${p.hint}->${o.hint} ${d}`)});
  // 3. gaps, corridor, overlaps
  let nB=0,nC=0,nF=0,maxF=0;const j0=jAt(start)-3,j1=jAt(end)+1;
  for(let j=j0;j<j1;j++){const b=l.block(j),near=[];for(let k=-3;k<=3;k++)near.push(l.block(j+k));const cols=near.flatMap(n=>n.out.colliders);nB+=b.buildings.length;nC+=b.out.colliders.length;nF+=b.out.fires.length;maxF=Math.max(maxF,b.out.fires.length);
    for(const o of b.obstacles||[]){const c=Math.cos(o.yaw),s=Math.sin(o.yaw),u=o.gap.u,box={x:o.x+u*c,y:o.gap.y,z:-o.s-u*s,hx:o.gap.w/2,hy:o.gap.h/2,hz:o.d/2+22,yaw:o.yaw};
      for(const q of cols)if(overlap(box,q,.05))bad('blocked gap',`${o.kind}@${o.s|0} by ${q.kind} ${q.ref?.kind||''} at u=${project(q.x,q.z,P).u.toFixed(1)} y=${q.y.toFixed(1)} h=${(q.hx*2).toFixed(1)},${(q.hy*2).toFixed(1)},${(q.hz*2).toFixed(1)}`)}
    const mine=b.out.colliders.filter(q=>q.kind==='building'),others=near.slice(3).flatMap(n=>n.out.colliders.filter(q=>q.kind==='building')),obs=cols.filter(q=>q.kind==='obstacle');
    for(const q of mine){for(const p of corners(q)){project(p[0],p[2],P);if(Math.abs(P.u)<b.hw-.6)bad('corridor',`block ${j} ${b.type} u=${P.u.toFixed(2)} hw=${b.hw}`);if(!q.roll&&(P.s<b.sa-.5||P.s>b.sb+.5))bad('street',`block ${j} s=${P.s.toFixed(1)} ${b.sa.toFixed(1)}..${b.sb.toFixed(1)}`)}
      for(const o of others)if(o.ref!==q.ref&&overlap(q,o,.05)&&!(mine.includes(o)&&mine.indexOf(o)<mine.indexOf(q)))bad('building overlap',`block ${j} ${b.type} rows ${q.ref.row},${o.ref.row}`);
      for(const o of obs)if(!['skybridge','toppled','airship','gate','suspension'].includes(o.ref?.kind)&&overlap(q,o,.05))bad('obstacle in building',`${o.ref?.kind||'rail'} block ${j} row ${q.ref.row}`)}}
  // 4. fly it: smooth path through all gap centres, a 15 x 6 m box must be clear all the way
  let from={s:start,u:0,y:60},hit=0;for(const o of S){let ty=o.gap.y;if(o.hint==='climb')ty=o.gap.y-o.gap.h/2+14;const cache=[];for(let j=jAt(from.s)-3;j<=jAt(o.s)+3;j++)cache.push(...l.block(j).out.colliders);
    for(let s=from.s;s<=o.s;s+=8){const t=(s-from.s)/(o.s-from.s),k=t*t*(3-2*t),u=from.u+(o.gap.u-from.u)*k,y=from.y+(ty-from.y)*k;course(s,at);const box={x:at.x+u*Math.cos(at.heading),y,z:-s-u*Math.sin(at.heading),hx:7.5,hy:3,hz:5,yaw:at.heading};
      for(const q of cache)if(overlap(box,q)){hit++;bad('path blocked',`s=${s|0} u=${u|0} y=${y|0} -> ${o.kind} by ${q.kind} ${q.ref?.kind||''}`);break}}
    from={s:o.s,u:o.gap.u,y:ty}}
  return{S,minGap,maxGap,minW,minH,nB,nC,nF,maxF,blocks:j1-j0,l}}
const a=run(0,END);for(const s of[1234,5000,17777])run(s,s+4000);
// 5. determinism: another instance, asked in another order
const digest=b=>JSON.stringify([b.buildings,b.out.colliders.map(c=>[c.x,c.y,c.z,c.hx,c.yaw,c.pitch,c.roll]),b.out.fires,[...b.out.bag.t].map(([k,e])=>[k,e.m,e.c])]);
const A=new Layout(0),B=new Layout(0),js=[];for(let j=-3;j<120;j++)js.push(j);const dA=new Map(js.map(j=>[j,digest(A.block(j))]));for(const j of[...js].reverse())if(digest(B.block(j))!==dA.get(j))bad('determinism',j);

for(const k in errs)console.log(`FAIL ${k}: ${errs[k].length}`,errs[k].slice(0,6).join(' | '));
const kinds={},hints={};for(const o of a.S){kinds[o.kind]=(kinds[o.kind]||0)+1;hints[o.hint]=(hints[o.hint]||0)+1}
console.log(`course: min radius ${R|0} m, max |x| ${X|0} m`);console.log(`${KM} km: ${a.S.length} obstacles, spacing ${a.minGap|0}-${a.maxGap|0} m, smallest gap ${a.minW.toFixed(1)} wide / ${a.minH.toFixed(1)} high`,kinds,hints);
console.log(`${a.nB} buildings, ${a.nC} colliders, ${(a.nF/a.blocks/110*200).toFixed(1)} fires per 200 m (max ${a.maxF} per block)`);
for(let s=0,o='';s<END;){const d=districtAt(s);o+=`${DISTRICTS[d.type].name} ${Math.max(0,d.s0)}-${d.s1}; `;s=d.s1+1;if(s>=Math.min(END,24000)){console.log(o);break}}
console.log(fails?`${fails} FAILURES`:'ALL PASS',`in ${Date.now()-t0} ms`);process.exit(fails?1:0);
