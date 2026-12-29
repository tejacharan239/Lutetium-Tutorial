// Puts the map together once at start: structures, then buildings around them, all sorted into 400 m tiles. Pure maths.
import {HALF,TILE,inAirport} from '../core/map.js';
import {plan,centroid} from './plan.js';
import {blockBuildings,colliders} from './massing.js';
import {buildStructures,tileKey} from './structures.js';
import {overlap,axes} from './rig.js';
import {junctions} from './roads.js';
let CITY=null;
export function city(){if(CITY)return CITY;const pl=plan(),S=buildStructures(),tiles=new Map();
  const T=k=>{let t=tiles.get(k);if(!t)tiles.set(k,t={buildings:[],st:S.tiles.get(k)||null,blocks:[],strips:[]});return t};for(const k of S.tiles.keys())T(k);
  // hash grid of everything a building must not touch: structure colliders and the flight corridors through the gates
  const C=64,H=new Map(),keep=(q,x)=>{const a=axes(q),e=[0,2].map(i=>q.hx*Math.abs(a[0][i])+q.hy*Math.abs(a[1][i])+q.hz*Math.abs(a[2][i])),R={q,s:0,air:x};for(let i=Math.floor((q.x-e[0])/C);i<=Math.floor((q.x+e[0])/C);i++)for(let j=Math.floor((q.z-e[1])/C);j<=Math.floor((q.z+e[1])/C);j++){const k=i*4096+j;let l=H.get(k);if(!l)H.set(k,l=[]);l.push(R)}};
  const list=[];for(const t of S.tiles.values()){for(const c of t.colliders)if(c.kind==='obstacle'){keep(c);list.push(c)}for(const b of t.buildings)if(b.obstacle)for(const c of colliders(b)){keep(c)}}
  for(const g of S.gates)keep({x:g.X,y:g.y,z:g.Z,hx:g.w/2+1,hy:g.h/2,hz:255,yaw:g.heading},true);
  let stamp=0,dropped=0;const hit=b=>{const cs=colliders(b);stamp++;const r=b.r+1;for(let i=Math.floor((b.x-r)/C);i<=Math.floor((b.x+r)/C);i++)for(let j=Math.floor((b.z-r)/C);j<=Math.floor((b.z+r)/C);j++){const l=H.get(i*4096+j);if(l)for(const R of l){if(R.s===stamp)continue;R.s=stamp;const q=R.q;if(q.y-q.hy-Math.hypot(q.hx,q.hz)*(q.pitch||q.roll?1:0)>b.top+1)continue;for(const c of cs)if(overlap(c,q,-.6))return true}}return false};
  const near=(b)=>S.forced.filter(f=>Math.abs(f.x-b.c[0])<260&&Math.abs(f.z-b.c[1])<260);let count=0;
  for(const b of pl.blocks){const key=tileKey(...b.c);T(key).blocks.push(b);const f=near(b),L=blockBuildings(b,f.length?f:null);for(const e of L){if(hit(e)){dropped++;continue}T(tileKey(e.x,e.z)).buildings.push(e);count++}}
  for(const t of S.tiles.keys())for(const b of S.tiles.get(t).buildings){T(tileKey(b.x,b.z)).buildings.push(b);count++}
  for(const s of pl.strips){let a=1e9,c=-1e9,d=1e9,e=-1e9;for(const q of s.p){a=Math.min(a,q[0]);c=Math.max(c,q[0]);d=Math.min(d,q[1]);e=Math.max(e,q[1])}for(let i=Math.floor(a/TILE);i<=Math.floor(c/TILE);i++)for(let j=Math.floor(d/TILE);j<=Math.floor(e/TILE);j++)if(Math.abs(i+.5)*TILE<HALF&&Math.abs(j+.5)*TILE<HALF){if(s.p.length&&!touches(s,i,j))continue;T(i+','+j).strips.push(s)}}
  junctions(pl.strips);
  return CITY={tiles,plan:pl,S,gates:S.gates,landmarks:S.landmarks,noTraffic:S.noTraffic,count,dropped}}
// does the strip come near tile (i,j)? distance of the tile centre to the strip's centre line
function touches(s,i,j){const R=s.road,x=(i+.5)*TILE-R.x,z=(j+.5)*TILE-R.z,v=Math.abs(x*R.nx+z*R.nz);return v<R.hs+TILE*.5*(Math.abs(R.nx)+Math.abs(R.nz))+2}
