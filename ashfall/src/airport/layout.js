// Where everything is. Absolute metres (X right, Z back). Pure data plus the exact ground classification.
import {RUNWAY as R,AIRPORT as B} from '../core/map.js';
export const PIV={X:-200,Z:5100}; // local frame of the airport group; keeps vertex numbers small
export const HW=R.width/2,TX=-118,TH=11.5; // half runway, parallel taxiway centre and half width
// paved strips: [ax,az,bx,bz,half width, kind] kind 0 asphalt, 1 concrete, 2 road
export const STRIPS=[
 [0,6400,0,3800,HW+7,0],[0,6400,0,6462,HW,0],[0,3800,0,3740,HW,0],
 [TX,6376,TX,3824,TH,0],[TX,6376,0,6376,TH,0],[TX,3824,0,3824,TH,0],
 [TX,5650,170,5650,TH,0],[TX,5010,-8,5190,TH,0],[TX,4500,0,4500,TH,0],
 [-160,5820,TX,5820,TH,0],[-160,4900,TX,4900,TH,0],
 [310,5650,310,4900,5,2],[310,4900,365,4860,5,2],[365,4860,365,4560,5,2],[150,5750,120,5806,5,2],[120,5806,60,5806,4,2],[310,5650,420,5720,5,2],[420,5720,560,5720,5,2],
 [-520,6100,-520,4500,9,2],[-520,5650,-985,5650,9,2],[-520,5000,-985,5000,9,2],[-420,6060,-520,6060,6,2],
 [-972,6772,572,6772,3.2,2],[-972,3428,572,3428,3.2,2],[-972,6772,-972,3428,3.2,2],[572,6772,572,3428,3.2,2],[TX,6376,TX,6772,3.2,2],[250,6150,250,6772,3.2,2],[250,6150,120,6110,3.2,2]];
// paved areas: [x0,x1,z0,z1,kind]
export const AREAS=[[-430,-160,4660,5960,1],[150,340,5130,5760,1],[-560,-430,4800,5900,1],[-900,-545,5080,5600,0],[340,460,4590,4850,1],[96,150,5776,5836,0],[-232,-106,6250,6303,1]];
// painted taxi lines: polylines
/** Where the jet stands at the alert base beside the runway, and the way from there to the take-off position. */
export const STAND={X:-165,Z:6281,y:0,heading:-Math.PI/2,speed:0,ground:true},DOOR={X:-200,Z:6261.2};
const arc=(cx,cz,r,a0,a1,n=5)=>Array.from({length:n+1},(_,i)=>{const a=a0+(a1-a0)*i/n;return[cx+Math.cos(a)*r,cz+Math.sin(a)*r]}),PI=Math.PI;
export const TAXI=[[-160,6281],[-148,6281],...arc(-148,6311,30,-PI/2,0,6).slice(1),[TX,6346],...arc(TX+30,6346,30,PI,PI/2,6).slice(1),[-34,6376],...arc(-34,6342,34,PI/2,0,6).slice(1),[0,6318]];
export const LINES=[
 [[-182,6281],[-148,6281],...arc(-148,6311,30,-PI/2,0)],
 [[TX,3824],...arc(TX+30,6346,30,PI,PI/2),[-34,6376],...arc(-34,6342,34,PI/2,0),[0,6300]],
 [[TX,5620],...arc(TX+30,5620,30,PI,PI/2).map(([x,z])=>[x,z]),[-34,5650],[170,5650],[240,5650]],
 [[TX,4990],[-100,5022],[-8,5172],[0,5190]],[[TX,4470],...arc(TX+30,4470,30,PI,PI/2),[0,4500]],
 [[TX,5790],...arc(TX-30,5790,30,0,PI/2),[-200,5820],[-215,5790],[-215,4920],[-200,4900],[-148,4900],...arc(-148,4870,30,PI/2,0)],
 [[-215,5560],[-292,5560]],[[-215,5420],[-292,5420]],[[-215,5180],[-292,5180]],[[-215,5040],[-292,5040]],[[240,5650],[240,5200]],[[240,5570],[300,5570]],[[240,5400],[300,5400]],[[240,5230],[300,5230]]];
// craters in the ground mesh: x, z, radius, depth (whole craters outside |x| < 14)
export const CRATERS=[[-44,6190,3.4,1.3],[39,6068,5.4,2],[-20.5,5958,2.1,.7],[46,5700,6.8,2.6],[-60,5742,5,1.9],[-37,5478,7,2.7],[21.5,5405,2.6,.9],[62,5320,6,2.2],[-90,5210,5,1.9],[36,5012,7.5,2.9],[-31,4780,5.5,2.1],[27,4590,4,1.5],[-130,5905,5.6,2.1],[-190,5700,4.4,1.6],[-250,5330,6.2,2.3],[210,5520,6,2.3],[190,5290,4.6,1.7],[-330,5480,4.5,1.5],[-70,6090,4,1.5],[90,5905,4.4,1.7]];
const seg=(x,z,s)=>{const dx=s[2]-s[0],dz=s[3]-s[1],t=Math.max(0,Math.min(1,((x-s[0])*dx+(z-s[1])*dz)/(dx*dx+dz*dz)));return Math.hypot(x-s[0]-dx*t,z-s[1]-dz*t)-s[4]};
export const inside=(X,Z)=>X>=B.x0&&X<=B.x1&&Z>=B.z0&&Z<=B.z1;
/** what the wheels roll on. null outside the airport */
export function surface(X,Z){if(!inside(X,Z))return null;const ax=Math.abs(X-R.X);if(ax<HW&&Z<=R.Z0&&Z>=R.Z1)return'runway';
  for(const a of AREAS)if(X>a[0]&&X<a[1]&&Z>a[2]&&Z<a[3])return'apron';
  if(ax<HW+7&&Z<=6462&&Z>=3740)return'taxiway';
  for(let i=3;i<STRIPS.length;i++)if(seg(X,Z,STRIPS[i])<0)return STRIPS[i][5]===2?'road':'taxiway';
  return'grass'}
