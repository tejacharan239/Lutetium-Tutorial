// Road cross-sections and junctions, shared by the ground mesh and the street dressing. Pure maths.
import {HS,AVENUES,inside,roadCoord,onRoad} from './plan.js';
// Ground surface types (ground shader). Blocks use type + 10: pavement along the edge, `type` inside.
export const S_ASPHALT=0,S_ONEWAY=1,S_STREET=2,S_PAVING=3,S_GREEN=4,S_LOT=5,S_COBBLE=6,S_QUAY=7,S_TERRAIN=8,S_YARD=9;
// one side: [u0,u1,y,type,lane centre,half width]; mirrored on the other side. `full`: strip used once across the whole width.
export const SECTION={
 A:[[0,3,.17,S_GREEN],[3,21,0,S_ONEWAY,12,9],[21,28,.17,S_GREEN],[28,39,0,S_STREET,33.5,5.5]],
 B:[[0,2,.17,S_PAVING],[2,20,0,S_ONEWAY,11,9],[20,26,.15,S_PAVING]],
 P:[[0,2,.17,S_PAVING],[2,20,0,S_ONEWAY,11,9],[20,28,.15,S_PAVING]],
 F:[[0,9,.17,S_LOT],[9,24,0,S_ONEWAY,16.5,7.5],[24,30,.15,S_PAVING]],
 R:[[0,16,.12,S_LOT]],C:null,S:null,L:null};
export const LAMP={A:[34,24.5],B:[34,22.6],P:[34,23],F:[34,26.5],C:[38,12.4],S:[38,7]}; // [spacing, lateral]
const C=200;
export function junctions(strips){if(strips.done)return;strips.done=true;const bins=new Map();
  for(const s of strips){let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const q of s.p){a=Math.min(a,q[0]);b=Math.max(b,q[0]);c=Math.min(c,q[1]);d=Math.max(d,q[1])}s.bb=[a,b,c,d];const thin=s.road,long=(b-a>1200||d-c>1200);for(let i=Math.floor(a/C);i<=Math.floor(b/C);i++)for(let j=Math.floor(c/C);j<=Math.floor(d/C);j++){if(long){const v=((i+.5)*C-thin.x)*thin.nx+((j+.5)*C-thin.z)*thin.nz;if(Math.abs(v)>thin.hs+C*.75)continue}const k=i*1000+j;(bins.get(k)||bins.set(k,[]).get(k)).push(s)}
    // range of s with the full width available
    const R=s.road;let l0=1e9,l1=-1e9,r0=1e9,r1=-1e9,vm=1e9,vM=-1e9;const uv=s.p.map(q=>roadCoord(R,q[0],q[1]));for(const q of uv){vm=Math.min(vm,q[1]);vM=Math.max(vM,q[1])}for(const q of uv){if(q[1]<vm+.05){l0=Math.min(l0,q[0]);l1=Math.max(l1,q[0])}if(q[1]>vM-.05){r0=Math.min(r0,q[0]);r1=Math.max(r1,q[0])}}
    s.f0=Math.max(l0,r0);s.f1=vM-vm>2*R.hs-.2?Math.min(l1,r1):-1e9;s.cuts=[]}
  const at=(x,z,not)=>(bins.get(Math.floor(x/C)*1000+Math.floor(z/C))||[]).find(s=>s!==not&&inside(s.p,x,z));
  for(const s of strips)for(const e of[-1,1]){if(s.road.cls==='L')continue;const u=e<0?s.s0-2:s.s1+2,p=onRoad(s.road,u,0),o=at(p[0],p[1],s);if(!o)continue;const R=o.road,q=roadCoord(R,p[0],p[1]),sn=Math.abs(R.dx*s.road.dz-R.dz*s.road.dx),h=(s.road.hs+R.hs*Math.sqrt(1-sn*sn)*.5)/Math.max(.35,sn)+1.5;o.cuts.push([q[0]-h,q[0]+h,s.road.main])}
  for(const s of strips){s.pieces=[];if(s.f1<s.f0+16)continue;const m=s.cuts.sort((a,b)=>a[0]-b[0]),big=s.road.main;let u=s.f0+(big?4:1);const add=(a,b)=>{if(b-a<14)return;const n=big&&s.road.cls!=='F'?Math.max(1,Math.round((b-a)/270)):Math.max(1,Math.ceil((b-a)/600)),g=n>1?big&&s.road.cls!=='F'?7:0:0,l=(b-a)/n;for(let i=0;i<n;i++)s.pieces.push([a+l*i+(i?g:0),a+l*(i+1)-(i<n-1?g:0)])};
    for(const[a,b]of m){if(a>u)add(u,Math.min(a,s.f1));u=Math.max(u,b)}add(u,s.f1-(big?4:1))}}
