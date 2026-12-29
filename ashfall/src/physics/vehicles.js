// Military vehicles and the hostile drone. Metres, ground at y=0, front toward -z. `fine` false = phone tier.
// Roughness exactly .63 marks camouflage paint for the material (pattern, mud, wear); anything else keeps its vertex colour.
import * as THREE from 'three';
import {Mesher} from './geometry.js';
import {rng} from '../core/rng.js';

const PAINT=[.135,.14,.085],SAND=[.23,.2,.135],RUB=[.022,.021,.02],DARK=[.035,.035,.036],STEEL=[.2,.2,.21],GLASS=[.02,.028,.03],CAN=[.17,.17,.12],P=.63;
const H=Math.PI/2;
class Rig extends Mesher{
  constructor(fine){super();this.fine=fine}
  b(x,y,z,sx,sy,sz,col=PAINT,r=P,m=.05){this.slab([[z-sz/2,y-sy/2],[z+sz/2,y-sy/2],[z+sz/2,y+sy/2],[z-sz/2,y+sy/2]],x-sx/2,x+sx/2,col,r,m,Math.min(sx,sy,sz)*.12)}
  plain(x,y,z,sx,sy,sz,col=DARK,r=.6,m=.2){this.box(x,y,z,sx/2,sy/2,sz/2,col,r,m)}
  // Cylinder between z0 and z1 along the local z axis.
  cyl(x,y,z0,z1,rad,col=PAINT,r=P,m=.05,sides=this.fine?16:10,cap=true){const p=[];if(cap)p.push([z0,.001]);p.push([z0,rad*.97],[z0+Math.min(.03,(z1-z0)*.1),rad],[z1-Math.min(.03,(z1-z0)*.1),rad],[z1,rad*.97]);if(cap)p.push([z1,.001]);this.lathe(p,sides,col,r,m,x,y)}
  // Tyre with tread shoulders and a dished hub, axle along x. s = +1 right side, -1 left side.
  wheel(x,z,R,w,s,hub=PAINT){this.at(x,R,z,0,s>0?H:-H,0,()=>{const f=this.fine,n=f?14:10;this.lathe(f?[[-w/2,R*.6],[-w*.42,R*.96],[-w*.2,R],[w*.2,R],[w*.42,R*.96],[w*.46,R*.58]]:[[-w/2,R*.55],[-w*.4,R*.97],[w*.4,R*.97],[w*.46,R*.58]],n,RUB,.9,0);
      this.lathe(f?[[w*.46,R*.58],[w*.12,R*.34],[w*.34,R*.2],[w*.42,.001]]:[[w*.46,R*.58],[w*.12,R*.3],[w*.4,.001]],f?10:8,hub,P,.05)})}
  // Rows of thin bars / louvres on a face up.
  louvre(x,y,z,sx,sz,n){for(let i=0;i<n;i++)this.plain(x,y,z-sz/2+sz*(i+.5)/n,sx,.03,sz/n*.5,DARK,.7,.3)}
}
// Cab-over military truck front: raked screen, side windows, bumper, lights, mirrors, steps.
function cab(M,z0,len,w,y0,h,col=PAINT){const z1=z0+len,x=w/2;M.slab([[z0+.06,y0],[z1,y0],[z1,y0+h],[z0+.62,y0+h],[z0+.12,y0+h*.52],[z0,y0+h*.46]],-x,x,col,P,.05,.07);
  for(const s of[-1,1]){M.at(s*(x*.5),y0+h*.755,z0+.345,-.56,0,0,()=>M.plain(0,0,0,x*.86,h*.4,.03,GLASS,.08,0));M.plain(s*(x+.006),y0+h*.72,z0+len*.52,.02,h*.36,len*.42,GLASS,.08,0);M.plain(s*(x+.012),y0+h*.34,z0+len*.52,.02,h*.56,len*.5,col,P,.05);
    M.plain(s*(x-.32),y0+.24,z0-.02,.34,.2,.08,[.5,.5,.46],.15,.3);if(M.fine){M.plain(s*(x+.24),y0+h*.78,z0+.2,.16,.42,.04,DARK,.4,.2);M.plain(s*(x+.12),y0+h*.95,z0+.2,.26,.03,.03,DARK,.6,.4);M.plain(s*(x-.1),y0-.28,z0+len*.5,.3,.05,.5,STEEL,.6,.6);M.plain(s*(x-.1),y0-.6,z0+len*.5,.3,.05,.5,STEEL,.6,.6)}}
  M.b(0,y0-.06,z0-.1,w*.98,.34,.22,DARK,.7,.3);M.plain(0,y0+h*.27,z0-.01,w*.5,h*.26,.04,DARK,.7,.3);if(M.fine)for(let i=0;i<5;i++)M.plain(0,y0+h*(.17+.05*i),z0-.04,w*.5,.02,.04,col,P,.05)}
function chassis(M,z0,z1,axles,R,w,track){M.b(-.45,R+.18,(z0+z1)/2,.16,.3,z1-z0,DARK,.75,.3);M.b(.45,R+.18,(z0+z1)/2,.16,.3,z1-z0,DARK,.75,.3);for(const z of axles){M.plain(0,R,z,track,.22,.24,DARK,.8,.3);for(const s of[-1,1]){M.wheel(s*track/2,z,R,w,s);}}}

function samBody(f){const M=new Rig(f),R=.66,ax=[-4.35,-2.6,1.45,3.2];chassis(M,-5.6,5.5,ax,R,.52,2.45);cab(M,-6.1,2.35,2.95,1.02,1.75);
  M.b(0,1.72,-2.35,2.7,1.35,1.9);if(f){M.louvre(0,2.42,-2.35,1.7,1.4,6);M.plain(1.36,1.8,-2.35,.03,.7,1.2,DARK,.7,.3)} // engine housing
  M.at(1.15,2.4,-1.2,-H,0,0,()=>M.cyl(0,0,0,.9,.09,DARK,.7,.6));
  M.b(0,1.36,2.1,2.7,.2,6.9);for(const s of[-1,1]){M.b(s*1.22,1.02,-.65,.5,.62,1.9);M.b(s*1.24,1.02,4.7,.48,.5,1);if(f){M.plain(s*1.475,1.02,-.65,.02,.5,.04,DARK);M.b(s*1.36,1.56,2.4,.06,.18,6)}
    // stabiliser jacks, feet on the ground
    for(const z of[-1.75,5.2]){M.b(s*1.42,.86,z,.2,1.3,.2,STEEL,.45,.7);M.at(s*1.42,.06,z,-H,0,0,()=>M.cyl(0,0,-.06,.05,.3,DARK,.8,.3,10))}
    for(let i=0;i<4;i++)M.plain(s*1.3,1.46,ax[i],.56,.05,1.4,PAINT,P,.05)}
  M.b(-.55,2.0,-.75,1.3,1.05,1.1);M.b(.75,1.85,-.75,1,.8,1.1);if(f)M.plain(-.55,2.0,-.18,.9,.7,.03,DARK);
  M.b(0,1.72,4.5,1.9,.5,.7,STEEL,.6,.5);for(const s of[-1,1])M.b(s*.95,1.95,4.55,.16,.95,.5);// cradle bearings
  for(const s of[-1,1])M.at(s*.6,1.6,1.6,-.95,0,0,()=>{M.cyl(0,0,-2.6,0,.11,STEEL,.35,.8,8)}); // lifting rams
  if(f){M.at(.2,2.75,-4.8,0,0,0,()=>{M.b(0,.12,0,1.3,.1,1.2);M.at(-.5,.1,.3,-H,0,0,()=>M.cyl(0,0,0,.1,.3,PAINT,P,.05,12))});M.tube([[-1.2,2.7,-4],[-1.22,4,-3.9],[-1.3,5.4,-3.7]],.018,DARK,.6,.4,4)}
  return M.build()}
// Four canisters; origin at the cradle bearing, lying forward along -z.
function samTubes(f){const M=new Rig(f),r=.5,L=7.4;for(const x of[-1,1])for(const y of[0,1]){const X=x*.56,Y=.62+y*1.08;M.lathe([[-L,.001],[-L,r*.93],[-L+.05,r*1.06],[-L+.28,r*1.06],[-L+.3,r],...(f?[2.4,4.8].flatMap(k=>[[-L+k,r],[-L+k+.02,r*1.05],[-L+k+.16,r*1.05],[-L+k+.18,r]]):[]),[-.32,r],[-.3,r*1.07],[-.02,r*1.07],[0,r*.93],[0,.001]],f?14:10,CAN,P,.05,X,Y);
      if(f){M.plain(X+x*(r+.03),Y,-3.6,.07,.09,6.4,DARK,.7,.4);M.lathe([[-L-.03,.001],[-L-.03,.33],[-L,.36]],12,[.3,.11,.05],.6,.1,X,Y)}}
  for(const z of[-6.4,-4.2,-2,-.3]){M.b(0,.08,z,2.3,.14,.2,STEEL,.6,.5);M.b(0,1.16,z,2.2,.1,.16,STEEL,.6,.5);if(f)M.b(0,2.26,z,2.1,.1,.16,STEEL,.6,.5);for(const s of[-1,1])M.b(s*1.12,1.15,z,.1,2.2,.16,STEEL,.6,.5)}
  for(const s of[-1,1])M.b(s*.5,.02,-3.2,.16,.2,6.6,STEEL,.6,.5);return M.build()}

function radarBody(f){const M=new Rig(f),R=.62;chassis(M,-4.3,4.4,[-3.15,1.55,3.05],R,.46,2.2);cab(M,-4.9,1.95,2.6,1.0,1.7);M.b(0,1.36,1.35,2.6,.18,6.2);
  M.b(0,2.45,-.55,2.55,2,2.7);if(f){for(const s of[-1,1]){M.plain(s*1.29,2.4,-.1,.03,1.5,.75,PAINT,P,.05);M.plain(s*1.3,2.5,-.42,.03,.08,.05,STEEL,.4,.7);M.plain(s*1.29,2.9,-1.3,.03,.45,.6,DARK,.7,.3)}for(let i=0;i<4;i++)M.b(0,3.47,-1.6+i*.7,2.4,.06,.08)}
  M.b(.55,3.62,-1,.95,.3,.8,CAN);M.b(0,1.75,3.6,2.2,.6,1.4);if(f)M.louvre(0,2.07,3.6,1.6,1,5);
  for(const s of[-1,1])for(const z of[.75,4.25]){M.b(s*1.32,.8,z,.18,1.1,.18,STEEL,.45,.7);M.at(s*1.32,.06,z,-H,0,0,()=>M.cyl(0,0,-.06,.05,.26,DARK,.8,.3,10))}
  M.at(0,1.45,2,-H,0,0,()=>{M.cyl(0,0,0,1.6,.42);M.cyl(0,0,1.6,2.9,.24,STEEL,.5,.6)});return M.build()}
// Antenna on its bearing: a curved, slatted reflector with feed boom, and an IFF bar on top.
function radarDish(f){const M=new Rig(f),n=f?14:8,W=2.75,hh=1.05;M.b(0,.12,0,.7,.35,.7,STEEL,.55,.6);M.b(0,.62,.18,.36,.9,.3,PAINT);M.at(0,1.7,.1,-.12,0,0,()=>{const pt=(i,y)=>{const u=i/n*2-1;return[u*W,y*hh*(1-.28*u*u),-.62*u*u-.18*y*y]};
    const rows=f?9:5;for(let k=0;k<rows;k++){const y=k/(rows-1)*2-1;for(let i=0;i<n;i++){const a=pt(i,y),b=pt(i+1,y),t=.045;M.quad([a[0],a[1]-t,a[2]],[b[0],b[1]-t,b[2]],[b[0],b[1]+t,b[2]],[a[0],a[1]+t,a[2]],CAN,.55,.2)}}
    for(let i=0;i<=n;i+=1){const p=[];for(let k=0;k<=4;k++){const q=pt(i,k/2-1);p.push([q[0],q[1],q[2]+.05])}M.tube(p,i%2?.025:.045,CAN,.55,.3,4)}
    for(const y of[-.55,.55]){const p=[];for(let i=0;i<=n;i++){const q=pt(i,y);p.push([q[0],q[1],q[2]+.12])}M.tube(p,.06,CAN,.55,.3,5)}
    M.tube([[0,-.9,.1],[0,-.8,-1.1],[0,-.25,-1.75]],.05,STEEL,.5,.6,5);M.b(0,-.1,-1.8,.42,.36,.26,DARK,.5,.3);M.tube([[-1.3,.1,.1],[0,.1,.75],[1.3,.1,.1]],.05,STEEL,.5,.6,5);M.b(0,1.25,.02,3.1,.16,.2,DARK,.5,.2)});return M.build()}

function aaaBase(f){const M=new Rig(f),R=rng(9);for(let k=0;k<4;k++)M.at(0,0,0,0,k*H+.78,0,()=>{M.b(0,.24,-1.35,.2,.2,2.3,PAINT);M.at(0,.05,-2.45,-H,0,0,()=>M.cyl(0,0,-.05,.06,.27,DARK,.8,.3,10))});
  M.at(0,.1,0,-H,0,0,()=>{M.cyl(0,0,0,.42,.62);M.cyl(0,0,.42,.52,.72,STEEL,.5,.6)});
  // sandbag ring, open at the back, two and a half courses
  const bag=(x,y,z,a)=>{const l=.33+R()*.04,sh=.8+R()*.35,c=SAND.map(v=>v*sh);M.at(x,y,z,(R()-.5)*.12,a,(R()-.5)*.14,()=>M.at(0,0,0,0,H,0,()=>M.lathe([[-l,.05],[-l*.72,.15],[l*.72,.15],[l,.05]],f?6:4,c,.95,0)))};
  for(let k=0;k<(f?4:3);k++){const n=f?26:18;for(let i=0;i<n;i++){const a=(i+(k%2)*.5)/n*6.283;if(Math.abs(a-3.14)>2.72)continue;if(k===3&&R()<.4)continue;bag(Math.sin(a)*3.05,.13+k*.23,-Math.cos(a)*3.05,-a)}}
  for(let i=0;i<5;i++)M.b(-1.9+R()*.3+(i%2)*.5,.17+(i>2?.3:0),1.7+i%3*.42,.42,.28,.3,CAN);return M.build()}
function aaaMount(f){const M=new Rig(f);M.b(0,.18,0,1.1,.2,1.2,STEEL,.6,.5);for(const s of[-1,1]){M.slab([[-.45,.2],[.55,.2],[.3,1.15],[-.18,1.15]],s*.42-.05,s*.42+.05,PAINT);M.b(s*.95,.95,-.05,.42,.62,.75,CAN);M.b(s*.78,.32,1.15,.42,.08,.4,DARK,.8,.1);M.b(s*.78,.62,1.38,.42,.5,.07,DARK,.8,.1);M.tube([[s*.78,.25,.4],[s*.78,.3,1.2]],.04,STEEL,.5,.6,5)}
  M.at(0,1.25,.62,.12,0,0,()=>{M.plain(0,0,0,.24,.3,.32,DARK,.4,.4)});if(f)for(const s of[-1,1])M.tube([[s*.3,.85,.7],[s*.45,.85,.82],[s*.3,.75,.84]],.02,DARK,.5,.6,5);return M.build()}
// Twin 23 mm, origin at the trunnion.
function aaaGuns(f){const M=new Rig(f);M.b(0,0,0,.9,.18,.3,STEEL,.5,.6);for(const s of[-1,1]){const x=s*.24;M.b(x,0,.1,.2,.26,1.25,DARK,.42,.6);M.lathe([[-2.72,.02],[-2.72,.075],[-2.45,.05],[-2.44,.034],[-1.5,.036],[-1.48,.05],[-.5,.055],[-.48,.07],[0,.07]],f?12:7,DARK,.35,.75,x,0);if(f){for(let i=0;i<9;i++)M.lathe([[-1.42+i*.1,.05],[-1.4+i*.1,.066],[-1.38+i*.1,.05]],10,DARK,.4,.7,x,0)}M.plain(x+s*.2,.02,.05,.2,.16,.4,CAN)}return M.build()}

function truck(f){const M=new Rig(f),R=.6;chassis(M,-3.6,3.7,[-2.65,1.35,2.75],R,.42,2.05);cab(M,-4.2,1.75,2.45,.98,1.62);
  M.b(0,1.33,1.3,2.5,.16,4.7);for(const s of[-1,1]){M.b(s*1.24,1.68,1.3,.07,.55,4.7);if(f)for(let i=0;i<5;i++)M.plain(s*1.29,1.68,-.8+i*1.05,.05,.55,.07,DARK,.7,.3);M.b(s*.95,.95,-.55,.5,.5,1)}M.b(0,1.68,3.65,2.45,.55,.07);
  // canvas over bows, sagging between them
  const n=f?12:6,m=f?9:6,col=[.13,.135,.1];const pt=(i,k)=>{const a=k/m*Math.PI,z=-1+i/n*4.65,sag=(i%2?.05:0)*(.4+Math.sin(a));const c=Math.cos(a),s=Math.sin(a);return[Math.sign(c)*Math.pow(Math.abs(c),.45)*(1.26-sag*.6),1.75+Math.pow(s,.6)*(1.45-sag),z]};
  for(let i=0;i<n;i++)for(let k=0;k<m;k++)M.quad(pt(i,k),pt(i+1,k),pt(i+1,k+1),pt(i,k+1),col,.95,0);for(const i of[0,n])for(let k=0;k<m;k++){const a=pt(i,k),b=pt(i,k+1);i?M.tri([0,1.8,a[2]-.05],b,a,[.05,.05,.045],.95,0):M.tri([0,1.8,a[2]],a,b,col,.95,0)}
  M.at(-.9,1.6,-2.3,-H,0,0,()=>M.cyl(0,0,0,1.3,.08,DARK,.7,.6,8));return M.build()}

function tankHull(f){const M=new Rig(f);M.slab([[-3.35,.95],[-3.05,.55],[2.9,.5],[3.35,.8],[3.3,1.42],[-1.75,1.42],[-3.35,1.02]],-1.08,1.08,PAINT,P,.05,.05); // tub and glacis
  for(const s of[-1,1]){const X=s*1.42;M.slab([[-3.4,1.12],[3.45,1.12],[3.45,1.36],[2,1.46],[-2.6,1.46],[-3.4,1.25]],X-.36,X+.36,PAINT,P,.05,.04);
    // track: a closed belt round the wheels
    const loop=[],n=f?40:22;for(let i=0;i<n;i++){const a=i/n*6.283,c=Math.cos(a),q=Math.sin(a);let z=Math.sign(c)*Math.pow(Math.abs(c),.35)*3.12,y=.56+Math.sign(q)*Math.pow(Math.abs(q),.6)*.5;if(q<0){y=Math.max(.06,.56-(.5)*Math.min(1,Math.abs(q)*1.6));z*=1-.12*Math.min(1,-q*1.2)}loop.push([z,y])}
    for(let i=0;i<n;i++){const a=loop[i],b=loop[(i+1)%n],k=(p,g)=>{const l=Math.hypot(p[0]/3.1,(p[1]-.56)/.5)||1;return[p[0]-p[0]/3.1/l*g,p[1]-(p[1]-.56)/.5/l*g]},ai=k(a,.07),bi=k(b,.07);const v=(p,x)=>[x,p[1],p[0]];const c=i%2?[.055,.05,.045]:[.03,.028,.026];M.quad(v(a,X-.27),v(b,X-.27),v(b,X+.27),v(a,X+.27),c,.7,.5);M.quad(v(ai,X+.27),v(bi,X+.27),v(bi,X-.27),v(ai,X-.27),c,.8,.4);for(const w of[-1,1]){const x=X+w*.27;M.quad(v(a,x),v(b,x),v(bi,x),v(ai,x),c,.8,.4)}}
    for(let i=0;i<6;i++)M.at(X+s*.02,.46,-2.15+i*.86,0,s*H,0,()=>M.lathe([[-.16,.36],[.14,.375],[.15,.3],[.06,.2],[.1,.001]],f?14:8,[.11,.115,.07],.7,.1));
    for(const z of[-2.95,2.95])M.at(X,.66,z,0,s*H,0,()=>M.lathe([[-.14,.28],[.14,.28],[.12,.12],[.18,.001]],f?12:8,PAINT,P,.05));
    for(let i=0;i<4;i++)M.b(s*1.79,.98,-2.35+i*1.02,.05,.5,.96); // side skirts
    M.b(X,1.6,1.9,.56,.26,1.7,CAN);M.b(X,1.58,-1.1,.5,.2,1.2,PAINT);if(f)M.at(s*.72,1.3,3.75,0,H,0,()=>M.cyl(0,0,-.55,.55,.27,CAN));
    M.plain(s*.82,1.14,-3.12,.2,.16,.14,[.4,.4,.36],.15,.3)}
  if(f){for(let x=0;x<5;x++)for(let y=0;y<2;y++)M.at(-.8+x*.4,1.13+y*.15,-2.95+y*.52,.24,0,0,()=>M.b(0,.05,0,.36,.09,.46));M.louvre(0,1.45,2.4,1.7,1.3,8)}return M.build()}
// Low cast turret with the 125 mm gun; origin on the turret ring, gun along -z.
function tankTurret(f){const M=new Rig(f),n=f?22:12,ring=[[1.12,0],[1.3,.12],[1.22,.38],[.86,.62],[.4,.68],[0,.69]],pt=(k,[r,y])=>{const a=k/n*6.283,c=Math.cos(a),s=Math.sin(a);return[s*r*1.04,y,-c*r*(c>0?1.18:1.02)]};
  const nm=(k,i)=>{const a=pt(k,ring[i]),b=pt(k,ring[Math.min(i+1,ring.length-1)]),q=pt(k,ring[Math.max(i-1,0)]),dy=b[1]-q[1],dr=Math.hypot(b[0],b[2])-Math.hypot(q[0],q[2]),an=k/n*6.283,l=Math.hypot(dy,dr)||1;return[Math.sin(an)*dy/l,-dr/l,-Math.cos(an)*dy/l]};
  for(let i=0;i<ring.length-1;i++)for(let k=0;k<n;k++){const a=pt(k,ring[i]),b=pt(k+1,ring[i]),c=pt(k+1,ring[i+1]),d=pt(k,ring[i+1]);M.tri(a,c,b,PAINT,P,.05,[nm(k,i),nm(k+1,i+1),nm(k+1,i)]);if(i<ring.length-2)M.tri(a,d,c,PAINT,P,.05,[nm(k,i),nm(k,i+1),nm(k+1,i+1)])}
  M.at(0,.33,0,-.03,0,0,()=>{M.b(0,0,-1.35,.62,.42,.6,DARK,.8,.1);M.lathe([[-6.1,.03],[-6.1,.085],[-5.7,.085],[-5.68,.072],[-4.1,.078],[-4.08,.12],[-3.4,.12],[-3.38,.085],[-2.6,.1],[-1.5,.115]],f?14:8,PAINT,P,.1)});
  if(f)for(let k=0;k<9;k++){const a=-1.15+k*.29;if(Math.abs(a)<.2)continue;M.at(Math.sin(a)*1.38,.27,-Math.cos(a)*1.58,.5,-a,0,()=>M.b(0,0,0,.36,.3,.1))}
  M.at(.42,.66,.15,-H,0,0,()=>{M.cyl(0,0,0,.16,.36);M.cyl(0,0,.16,.2,.28,DARK,.6,.3)});M.at(-.42,.64,.1,-H,0,0,()=>M.cyl(0,0,0,.1,.3));
  M.b(.42,1.02,-.2,.12,.14,.85,DARK,.45,.6);M.tube([[.42,1.03,-.6],[.42,1.05,-1.35]],.025,DARK,.4,.7,6);M.b(0,.42,1.35,1.9,.36,.4,CAN);if(f){M.tube([[-.75,.55,.7],[-.8,1.6,.85],[-.9,2.9,1.1]],.014,DARK,.6,.4,4);for(const s of[-1,1])for(let i=0;i<4;i++)M.at(s*(1.05+i*.03),.45,-.75+i*.16,-.5,s*-.5,0,()=>M.cyl(0,0,-.32,0,.045,DARK,.6,.4,7))}return M.build()}

// Flying-wing UCAV, 14.6 m span: blended body, saw-tooth trailing edge, dorsal intake, flat exhaust slot.
export function droneGeometry(f){const M=new Rig(f),S=7.3,ns=f?20:11,nc=f?13:8,C=[.045,.047,.052],LT=[.085,.088,.094];
  const le=u=>-4.9+7.1*Math.pow(u,.94),te=u=>u<.36?4.35-u/.36*1.75:u<.62?2.6+(u-.36)/.26*.95:3.55-(u-.62)/.38*.35;
  const thick=u=>1.05*Math.exp(-((u/.17)**2))+.36*(1-u)+.05,pt=(u,k,top)=>{const x=u*S,a=le(u),b=Math.max(te(u),a+.32),t=k/nc,c=t*t*(1.6-.6*t),z=a+(b-a)*c,p=Math.sqrt(Math.max(0,c))*(1-c)*2.1,h=thick(u)*p*(top?1:-.62)*(b-a>3?1:(b-a)/3*.6+.4);return[x,h+.04*u*S*.3,z]};
  for(const s of[-1,1])for(const top of[true,false]){const g=[];for(let i=0;i<=ns;i++){const u=Math.pow(i/ns,1.15),r=[];for(let k=0;k<=nc;k++){const p=pt(u,k,top);p[0]*=s;r.push(p)}g.push(r)}
    const nr=(i,k)=>{const a=g[Math.min(ns,i+1)][k],b=g[Math.max(0,i-1)][k].slice(),c=g[i][Math.min(nc,k+1)],d=g[i][Math.max(0,k-1)];if(i===0){b[0]=-a[0];b[1]=a[1];b[2]=a[2]}const n=new THREE.Vector3(a[0]-b[0],a[1]-b[1],a[2]-b[2]).cross(new THREE.Vector3(c[0]-d[0],c[1]-d[1],c[2]-d[2]));if(n.lengthSq()<1e-9)n.set(0,1,0);n.normalize();if(n.y<0===top)n.negate();return n.toArray()};
    for(let i=0;i<ns;i++)for(let k=0;k<nc;k++){const q=[[i,k],[i+1,k],[i+1,k+1],[i,k+1]],v=q.map(e=>g[e[0]][e[1]]),n=q.map(e=>nr(...e)),col=k===0?LT:k>=nc-1&&i>ns*.3?[C[0]*.8,C[1]*.8,C[2]*.8]:C,fl=(s>0)===top;const t=(a,b,c)=>fl?M.tri(v[a],v[c],v[b],col,.5,.08,[n[a],n[c],n[b]]):M.tri(v[a],v[b],v[c],col,.5,.08,[n[a],n[b],n[c]]);t(0,1,2);t(0,2,3)}}
  // dorsal intake: lip, dark throat, fairing running back
  const arch=(z,w,h,y)=>{const r=[];for(let k=0;k<=8;k++){const a=k/8*Math.PI;r.push([Math.cos(a)*w,y+Math.pow(Math.sin(a),.7)*h,z])}return r},A=[arch(-2.35,.72,.34,.72),arch(-1.6,.86,.44,.78),arch(0,.84,.38,.72),arch(2.2,.6,.12,.36)];
  for(let i=0;i<3;i++)for(let k=0;k<8;k++)M.quad(A[i][k],A[i][k+1],A[i+1][k+1],A[i+1][k],i?C:LT,.5,.08);for(let k=0;k<8;k++){M.tri([0,.74,-2.1],A[0][k+1],A[0][k],[.004,.004,.004],.95,0)}
  M.b(0,.22,3.55,1.9,.3,1.1,DARK,.5,.5);M.plain(0,.23,4.12,1.55,.16,.04,[.01,.01,.01],.9,0);
  // panel and hinge lines, bay doors, sensor window, probes
  const ln=(x,y,z,a,l)=>M.at(x,y,z,0,a,0,()=>M.plain(0,0,0,.025,.012,l,[.012,.012,.013],.8,0));for(const s of[-1,1]){if(f){ln(s*.62,-.5,-.3,0,3.4);ln(s*1.5,-.36,-.1,0,3);M.at(s*1.06,-.47,1.6,0,s*H,0,()=>M.plain(0,0,0,.025,.02,.9,[.012,.012,.013],.8,0));M.at(s*1.06,-.46,-2,0,s*H,0,()=>M.plain(0,0,0,.025,.02,.9,[.012,.012,.013],.8,0))}
    M.plain(s*5.6,.165,2.8,1.8,.05,.03,[.012,.012,.013],.8,0);M.plain(s*5.6,.02,2.8,1.8,.05,.03,[.012,.012,.013],.8,0)}
  M.at(0,-.36,-3.4,.3,0,0,()=>M.b(0,0,0,.55,.2,.6,GLASS,.08,0));M.tube([[0,-.02,-4.7],[0,-.02,-5.5]],.02,STEEL,.4,.7,5);return M.build()}

export const PARTS={samBody,samTubes,radarBody,radarDish,aaaBase,aaaMount,aaaGuns,truck,tankHull,tankTurret};
