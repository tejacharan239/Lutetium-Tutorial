// Road cross-sections, the cut-up of arterials between junctions, junction shapes. Shared by ground mesh and street dressing. Pure maths.
import {hyp} from './poly.js';
import {net,onRoad,roadCoord,HS} from './plan.js';
import {hash} from '../core/rng.js';
// Surface types of the ground shader. Block pieces use BLK + inner type: pavement along the edge, `type` inside.
export const S_ASPHALT=0,S_ONEWAY=1,S_STREET=2,S_PAVING=3,S_GREEN=4,S_LOT=5,S_COBBLE=6,S_QUAY=7,S_TERRAIN=8,S_YARD=9,S_GARDEN=10,S_GRAVE=11,S_GOLF=12,S_SPORT=13,S_PARK=14,S_PARKING=15,S_DIRT=16,S_COURT=17,S_CROP=18,S_PASTURE=19,S_WOOD=20,S_TRACK=21,S_CANOPY=22,S_ALLOT=23,BLK=32;
// one side: [u0,u1,y,type,lane centre,half width]; mirrored on the other side. null: one two-way carriageway over the whole width.
export const SECTION={
 A:[[0,3,.17,S_GREEN],[3,21,0,S_ONEWAY,12,9],[21,28,.17,S_GREEN],[28,39,0,S_STREET,33.5,5.5]],
 B:[[0,2,.17,S_GREEN],[2,20,0,S_ONEWAY,11,9],[20,26,.15,S_PAVING]],
 P:[[0,2,.17,S_GREEN],[2,20,0,S_ONEWAY,11,9],[20,28,.15,S_PAVING]],
 F:[[0,9,.17,S_LOT],[9,24,0,S_ONEWAY,16.5,7.5],[24,30,.15,S_GREEN]],
 R:[[0,16,.12,S_LOT]],C:null,S:null,L:null,N:null,T:null};
export const LAMP={A:[34,24.5],B:[34,22.6],P:[34,23],F:[34,26.5],C:[38,12.4],S:[38,7]}; // [spacing, lateral]
// Edges of the arterial net with the stretch where the full width exists (f0..f1) and the marked pieces in it.
let DONE=false;
export function arterials(){const M=net();if(DONE)return M;DONE=true;
  for(const e of M.edges){if(e.R.cls==='X')continue;const R=e.R,L=e.h[0].in,Q=e.h[1].in,a=[L[0],Q[Q.length-1]],b=[L[L.length-1],Q[0]],hw=R.hs;const s=q=>roadCoord(R,q[0],q[1])[0];
    e.f0=Math.max(e.S[0],s(a[0]),s(a[1]))+.6;e.f1=Math.min(e.S[e.S.length-1],s(b[0]),s(b[1]))-.6;e.pieces=[];if(e.f1-e.f0<12){e.f1=e.f0=-1;continue}
    const big='ABP'.includes(R.cls),A=e.f0+(big?4:1),B=e.f1-(big?4:1);if(B-A>14){const n=big?Math.max(1,Math.round((B-A)/270)):1,l=(B-A)/n;for(let i=0;i<n;i++)e.pieces.push([A+l*i+(i?7:0),A+l*(i+1)-(i<n-1?7:0)])}}
  for(const n of M.nodes){n.ring=n.out.map(h=>h.in[0]);let r=1e9;for(const q of n.ring)r=Math.min(r,hyp(q[0]-n.x,q[1]-n.z));for(let i=0;i<n.ring.length;i++){const a=n.ring[i],b=n.ring[(i+1)%n.ring.length],ex=b[0]-a[0],ez=b[1]-a[1],l=hyp(ex,ez)||1;r=Math.min(r,Math.abs((n.x-a[0])*ez-(n.z-a[1])*ex)/l+7)}
    const c=n.out.map(h=>h.e.R.cls);n.rb=n.out.length>2&&!c.some(k=>'FRXP'.includes(k))&&r>13&&(hash(n.id,5)%100<62)&&!(Math.abs(n.x)<40&&n.z>-3000)?Math.min(17,r*.5):0}
  return M}
