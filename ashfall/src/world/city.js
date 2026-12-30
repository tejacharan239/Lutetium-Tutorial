// The fixed city, generated face by face on demand: structures first, then streets and buildings around them, sorted into 400 m tiles. Pure maths.
import {HALF,TILE,inAirport} from '../core/map.js';
import {net,facesNear,facesIn,faceAt,fillFace,fillNow,ground,land,height,onRoad,roadCoord,typeAt,DIST,FRAME} from './plan.js';
import {inside,edgeDist} from './poly.js';
import {blockBuildings,colliders} from './massing.js';
import {buildStructures,tileKey} from './structures.js';
import {overlap,axes} from './rig.js';
import {arterials} from './roads.js';
let CITY=null;
const PARKS={park:1,green:1,island:1,copse:1,commons:1,campus:1,cemetery:1,hospital:1,quay:1},GRASS={golf:1,sport:1,allot:1,heath:1,pasture:1};
export function city(){if(CITY)return CITY;const M=arterials(),S=buildStructures(),tiles=new Map();
  // hash grid of everything a building must not touch: structure colliders and the flight corridors through the gates
  const G=64,H=new Map(),keep=(q)=>{const a=axes(q),e=[0,2].map(i=>q.hx*Math.abs(a[0][i])+q.hy*Math.abs(a[1][i])+q.hz*Math.abs(a[2][i])),R={q,s:0};for(let i=Math.floor((q.x-e[0])/G);i<=Math.floor((q.x+e[0])/G);i++)for(let j=Math.floor((q.z-e[1])/G);j<=Math.floor((q.z+e[1])/G);j++){const k=i*4096+j;let l=H.get(k);if(!l)H.set(k,l=[]);l.push(R)}};
  for(const t of S.tiles.values()){for(const c of t.colliders)if(c.kind==='obstacle')keep(c);for(const b of t.buildings)if(b.obstacle)for(const c of colliders(b))keep(c)}
  for(const g of S.gates)keep({x:g.X,y:g.y,z:g.Z,hx:g.w/2+1,hy:g.h/2,hz:255,yaw:g.heading});
  let stamp=0;const hit=b=>{let cs=null;stamp++;const r=b.r+1;for(let i=Math.floor((b.x-r)/G);i<=Math.floor((b.x+r)/G);i++)for(let j=Math.floor((b.z-r)/G);j<=Math.floor((b.z+r)/G);j++){const l=H.get(i*4096+j);if(l)for(const R of l){if(R.s===stamp)continue;R.s=stamp;const q=R.q;if(q.y-q.hy-Math.hypot(q.hx,q.hz)*(q.pitch||q.roll?1:0)>b.top+1)continue;cs||=colliders(b);for(const c of cs)if(overlap(c,q,-.6))return true}}return false};
  const forced=new Map();for(const b of S.forced)for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const k=(Math.floor(b.x/260)+i)*4096+Math.floor(b.z/260)+j;(forced.get(k)||forced.set(k,[]).get(k)).push(b)}
  // streets, blocks and buildings of one face, bucketed by tile. Generator.
  function* build(f){if(f.city)return f.city;const D=f.data||(yield* fillFace(f)),T=new Map();let n=0,k=0;for(const b of D.blocks){if(++n%4===0)yield;for(const e of blockBuildings(b,forced.get(Math.floor(b.c[0]/260)*4096+Math.floor(b.c[1]/260)))){if(++k%25===0)yield;if(hit(e)||DIST[b.t].rural&&Math.abs(height(e.x,e.z))>1.2||Math.abs(e.x)>HALF||Math.abs(e.z)>HALF)continue;const q=tileKey(e.x,e.z);let l=T.get(q);if(!l)T.set(q,l=[]);l.push(e)}}
    for(const s of D.strips)s.bb||=[-1e9,1e9,-1e9,1e9];return f.city=T}
  const drive=g=>{let r;do r=g.next();while(!r.done);return r.value};
  const faces=(ix,iz)=>facesIn(ix*TILE,iz*TILE,(ix+1)*TILE,(iz+1)*TILE);
  const edgesOf=new Map();for(const e of M.edges){if(e.R.cls==='X')continue;const s=new Set(),w=e.R.hs+20;for(let u=e.S[0];u<=e.S[e.S.length-1]+30;u+=60)for(const k of[-w,0,w]){const p=onRoad(e.R,Math.min(u,e.S[e.S.length-1]),k);s.add(tileKey(p[0],p[1]))}for(const k of s)(edgesOf.get(k)||edgesOf.set(k,[]).get(k)).push(e)}
  const nodesOf=new Map();for(const n of M.nodes){const k=tileKey(n.x,n.z);(nodesOf.get(k)||nodesOf.set(k,[]).get(k)).push(n)}
  // everything of one tile; generates the faces it needs
  function* tileSteps(ix,iz){const key=ix+','+iz;let t=tiles.get(key);if(t)return t;const F=faces(ix,iz);for(const f of F)yield* build(f);const st=S.tiles.get(key)||null,x0=ix*TILE-1,z0=iz*TILE-1,x1=x0+TILE+2,z1=z0+TILE+2;t={buildings:[],st,blocks:[],strips:[],edges:edgesOf.get(key)||[],nodes:nodesOf.get(key)||[]};
    for(const f of F){t.buildings.push(...(f.city.get(key)||[]));for(const s of f.data.strips){const b=s.bb;if(b[1]>x0&&b[0]<x1&&b[3]>z0&&b[2]<z1)t.strips.push(s)}for(const b of f.data.blocks){const q=b.bb||=(()=>{let a=1e9,c=-1e9,d=1e9,e=-1e9;for(const p of b.p){a=Math.min(a,p[0]);c=Math.max(c,p[0]);d=Math.min(d,p[1]);e=Math.max(e,p[1])}return[a,c,d,e]})();if(q[1]>x0&&q[0]<x1&&q[3]>z0&&q[2]<z1)t.blocks.push(b)}}
    if(st)t.buildings.push(...st.buildings);tiles.set(key,t);return t}
  // forget faces and tiles far from a point (they regenerate identically)
  function prune(X,Z,R){for(const k of tiles.keys()){const[i,j]=k.split(',').map(Number);if(Math.hypot((i+.5)*TILE-X,(j+.5)*TILE-Z)>R)tiles.delete(k)}for(const f of M.faces)if(f.city||f.data){const b=f.bb;if(Math.hypot(Math.max(0,b[0]-X,X-b[1]),Math.max(0,b[2]-Z,Z-b[3]))>R+400){f.city=null;f.data=null}}}
  // {y, kind: road plaza park grass field forest sand hill building water runway}: what a vehicle at this point stands on
  let last=null;const surface=(X,Z,o={})=>{ground(X,Z,o);if(o.kind!=='road')return o;const f=last&&X>=last.bb[0]&&X<=last.bb[1]&&Z>=last.bb[2]&&Z<=last.bb[3]&&inside(last.p,X,Z)?last:facesNear(X,Z).find(f=>X>=f.bb[0]&&X<=f.bb[1]&&Z>=f.bb[2]&&Z<=f.bb[3]&&inside(f.p,X,Z));if(!f)return o;last=f;if(!f.city){const m=C.map;const k=m?m.kindAt(X,Z):null;if(k){o.kind=k;return o}drive(build(f))}
    const key=tileKey(X,Z);for(const b of f.data.blocks){const q=b.bb||=null;if(q&&(X<q[0]||X>q[1]||Z<q[2]||Z>q[3])||!inside(b.p,X,Z))continue;const i=Math.floor(X/TILE),j=Math.floor(Z/TILE),lx=X-i*TILE,lz=Z-j*TILE;
      for(let a=-1;a<2;a++)for(let c=-1;c<2;c++){if(a<0&&lx>60||a>0&&lx<340||c<0&&lz>60||c>0&&lz<340)continue;const L=f.city.get((i+a)+','+(j+c));if(L)for(const e of L){const dx=X-e.x,dz=Z-e.z;if(dx*dx+dz*dz>e.r*e.r)continue;const co=Math.cos(e.yaw),s=Math.sin(e.yaw),u=dx*co-dz*s,v=dx*s+dz*co;for(const q of e.tiers)if(q.y0<2&&Math.abs(u-q.ox)<q.w/2+1&&Math.abs(v-q.oz)<q.d/2+1){o.kind='building';return o}}}
      const st=S.tiles.get(key);if(st)for(const e of st.buildings){if(Math.abs(e.lean||0)>.3)continue;const dx=X-e.x,dz=Z-e.z,co=Math.cos(e.yaw),s=Math.sin(e.yaw),q=e.tiers[0];if(q.y0<2&&Math.abs(dx*co-dz*s)<q.w/2&&Math.abs(dx*s+dz*co)<q.d/2){o.kind='building';return o}}
      o.kind=kindOf(b,X,Z,o.y);return o}
    return o};
  const kindOf=(b,X,Z,y)=>b.kind==='crop'?'field':b.kind==='wood'||b.kind==='copse'?'forest':PARKS[b.kind]?'park':b.kind==='heath'||b.kind==='pasture'?(y>4?'hill':'grass'):GRASS[b.kind]?'grass':b.kind==='farmyard'?'plaza':['det','vil','row','res'].includes(b.t)&&b.kind==='built'&&edgeDist(b.p,X,Z)>3.5?'grass':'plaza';
  const C={net:M,S,gates:S.gates,landmarks:S.landmarks,noTraffic:S.noTraffic,ground:surface,build,tileSteps,tile:(i,j)=>tiles.get(i+','+j)||drive(tileSteps(i,j)),tiles,faces:M.faces,prune,kindOf,drive,map:null};return CITY=C}
