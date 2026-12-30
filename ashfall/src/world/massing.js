// Buildings of a block: lots inside the convex block polygon, stacked-box massing. Pure maths, absolute coordinates.
import {rng,hash,lerp,clamp} from '../core/rng.js';
import {DIST,land,beach,vnoise} from './plan.js';
import {inside,edgeDist} from './poly.js';

export function pickStyle(r,m){let q=r();for(const k in m){q-=m[k];if(q<=0)return k}return Object.keys(m)[0]}
// Stacked boxes. w = local x, d = local z.
export function tiersFor(style,h,w,d,r,lm){const t=[],add=(y0,y1,w,d,ox=0,oz=0)=>t.push({y0,y1,w,d,ox,oz});
  if(lm==='flat'||h<13){add(0,h,w,d);if(lm!=='flat'&&h>8&&r.chance(.35)&&w>16&&d>16)add(h,h+r.range(2.2,3.6),w*.3,d*.25,0,d*.2);return t}
  if(style==='deco'&&h>45){const n=h>130?r.int(4,5):r.int(2,4);let y=0,W=w,D=d;for(let i=0;i<n;i++){const y1=i===n-1?h:y+(h-y)*r.range(.42,.62);add(y,y1,W,D);y=y1;W*=r.range(.68,.86);D*=r.range(.68,.86)}if(h>110)add(h,h+r.range(12,h*.16),W*.35,D*.35);return t}
  if(h>95&&style!=='deco'&&r.chance(.3)){const k=r.int(0,2); // silhouettes: twin slabs, tapering steps, sail
    if(k===0){const q=w*.46,h2=h*r.range(.72,.9);add(0,r.range(9,18),w,d);add(t[0].y1,h,q,d*.86,-w*.24);add(t[0].y1,h2,q,d*.86,w*.24);add(h,h+r.range(5,12),q*.5,d*.4,-w*.24);return t}
    if(k===1){const n=r.int(4,6);let y=0,W=w,D=d;for(let i=0;i<n;i++){const y1=h*Math.pow((i+1)/n,.8);add(y,y1,W,D);y=y1;W*=.87;D*=.87}add(h,h+h*.12,W*.22,D*.22);return t}
    const n=4;add(0,h*.62,w,d);for(let i=0;i<n;i++)add(h*(.62+.095*i),h*(.62+.095*(i+1)),w,d*(1-.2*(i+1)),0,-d*.1*(i+1));return t}
  if(style==='glass'&&h>60){const ph=r.range(12,24),ins=r.range(.7,.9),z=r.range(-.5,.5);
    if(r.chance(.6)){add(0,ph,w,d);const W=w*ins,D=d*ins,oz=(d-D)*z*.9;if(r.chance(.5)){const m=h*r.range(.55,.85);add(ph,m,W,D,0,oz);add(m,h,W*r.range(.6,.85),D*r.range(.6,.85),0,oz)}else add(ph,h,W,D,0,oz)}
    else{add(0,h*.94,w,d);add(h*.94,h,w*.8,d*.8)}if(h>150&&r.chance(.5)){const l=t[t.length-1];add(h,h+r.range(8,22),l.w*.3,l.d*.3,0,l.oz)}return t}
  if(style==='concrete'&&h>38){if(r.chance(.35)&&d>34){const m=h*r.range(.5,.85);add(0,m,w,d);add(m,h,w,d*.5,0,d*.25*r.sign())}else add(0,h,w,d);const l=t[t.length-1];add(h,h+r.range(3.5,7),l.w*.4,l.d*.35,0,l.oz);return t}
  add(0,h,w,d);if(r.chance(.5))add(h,h+r.range(2.8,4.5),w*.3,d*.24,w*r.range(-.2,.2),d*r.range(-.3,.3));return t}
export function building(x,z,yaw,o){const top=o.tiers[o.tiers.length-1].y1,b={id:o.id,seed:o.id&0x3fffffff,x,z,yaw,row:o.row??1,style:o.style,damage:o.damage||0,lit:o.lit||0,tiers:o.tiers,top};if(o.lean)b.lean=o.lean;if(o.obstacle)b.obstacle=true;
  if(b.damage>.62&&top>26&&!o.obstacle)b.ruin={y:top-Math.min(16,top*(.08+.12*(o.id%97)/97)),seed:o.id%1000003};let R=0;for(const t of b.tiers)if(t.r)b.top=Math.max(b.top,t.y1+t.r[1]);for(const t of b.tiers)R=Math.max(R,Math.hypot(t.w/2+Math.abs(t.ox),t.d/2+Math.abs(t.oz)));b.r=R;return b}
// Colliders of a building (lean turns the whole stack about the local z axis through its foot)
export function colliders(b,out=[],ref=b){const c=Math.cos(b.yaw),s=Math.sin(b.yaw),l=b.lean||0,cl=Math.cos(l),sl=Math.sin(l);for(const t of b.tiers){const y=(t.y0+t.y1)/2,lx=t.ox*cl-y*sl,ly=t.ox*sl+y*cl;
    out.push({x:b.x+lx*c+t.oz*s,y:ly,z:b.z-lx*s+t.oz*c,hx:t.w/2,hy:(t.y1-t.y0)/2,hz:t.d/2,yaw:b.yaw,pitch:0,roll:l,kind:b.obstacle?'obstacle':'building',ref});
    if(t.r&&t.r[0]<2){const k=t.r[2],h=t.r[1]*.62,q=out[out.length-1];out.push({...q,y:t.y1+h/2,hy:h/2,hx:t.w/2*(k?t.r[0]?.7:1:.5),hz:t.d/2*(k?.5:t.r[0]?.7:1)})}}return out}


const G=(x,z,a,b,s)=>Math.exp(-((x-a)**2+(z-b)**2)/(s*s));
// tier roof r: [kind 0 gable 1 hip 2 saw-tooth, height, ridge axis 0 = along d, 1 = along w]
const T=(y1,w,d,ox=0,oz=0,r)=>r?{y0:0,y1,w,d,ox,oz,r}:{y0:0,y1,w,d,ox,oz};
const pitched=(r,w,d,k,s)=>{const ax=w>d?1:0;return[k??(r.chance(.36)?1:0),Math.min(6.5,Math.min(w,d)*(s??r.range(.26,.42))),ax]};
export function blockBuildings(B,forced){const out=[],K=DIST[B.t],r=rng(B.seed),p=B.p,[cx,cz]=B.c,kind=B.kind;
  if(['park','green','square','island','copse','wood','heath','crop','pasture','commons','allot','stadium','station','cathedral','meridian','tanks','wheel'].includes(kind)&&!(kind==='square'&&B.A>1500))return out;
  // frontage: edge list with lengths, pavement widths and the importance of the road
  const n=p.length,E=[];let per=0,best=-1,D=[1,0],main=false;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1]),R=B.e[i],dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l;if(l<.05)continue;E.push({a,l,s:per,dx,dz,R});per+=l;if(R?.main&&l>20)main=true}
  {const acc=[];for(const e of E){const w=e.l*(e.R?.cls==='A'?4:e.R?.main?2.6:e.R?1:.6),an=Math.atan2(e.dz,e.dx);let o=acc.find(o=>Math.abs(Math.sin(o.an-an))<.12);if(!o)acc.push(o={an,w:0,x:0,z:0});const sg=Math.cos(o.an-an)<0?-1:1;o.w+=w;o.x+=e.dx*w*sg;o.z+=e.dz*w*sg}for(const o of acc)if(o.w>best){best=o.w;const l=Math.hypot(o.x,o.z);D=[o.x/l,o.z/l]}}
  const sw=e=>Math.max(e.R?.sw||0,K.sw||2);
  // every corner inside the block and clear of the pavement; near any water nothing
  const minSW=Math.min(...E.map(sw)),clear=(x,z,m)=>{if(!inside(p,x,z))return false;for(const e of E){const ux=x-e.a[0],uz=z-e.a[1],t=ux*e.dx+uz*e.dz;if(t<-1||t>e.l+1)continue;const d=Math.abs(-e.dz*ux+e.dx*uz);if(d<sw(e)+m-.02)return false}return!(B.shore&&land(x,z)<beach(x,z)+9)};
  const fits=(x,z,yaw,w,d,m)=>{const c=Math.cos(yaw),s=Math.sin(yaw);for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1],[0,-1],[0,1],[-1,0],[1,0]]){const u=a*w/2,v=b*d/2;if(!clear(x+u*c+v*s,z-u*s+v*c,m))return false}return true};
  const pw=B.pw,cl=vnoise(cx/260,cz/260),hood=vnoise(cx/420+7,cz/420);let id=0;
  const push=(x,z,yaw,style,tiers,o={})=>{const q=rng(hash(B.seed,id,7)),dam=o.dam??(q()<K.dam?q.range(.35,1):q.range(0,.14)),e=building(x,z,yaw,{id:hash(B.seed,id++,5),row:o.row??1,style,damage:dam,lit:pw?q.range(...K.lit)*(dam>.5?.35:1)*(q.chance(.15)?.1:1):q.chance(.12)?.02:0,tiers});
    for(const f of out)if(Math.hypot(f.x-x,f.z-z)<f.r+e.r&&obb(f,e,o.gap??.5))return null;if(forced)for(const f of forced)if(Math.hypot(f.x-x,f.z-z)<f.r+e.r&&obb(f,e))return null;if(o.lean)e.lean=o.lean;out.push(e);return e};
  const st=()=>pickStyle(r,K.style);
  // walk along the outline: f(s) -> {w: depth, d: frontage, back: set-back, make(tiers..)}
  const walk=(f,m0=0)=>{let s=r.range(0,8);for(let g=0;g<400&&s<per;g++){const q=f();if(!q)break;const mid=s+q.d/2;if(mid>=per)break;let e=E[0];for(const k of E)if(k.s<=mid)e=k;if(q.skip||!e.R&&!q.any||e.R&&e.R.cls==='R'){s+=q.d+(q.gap||0);continue}const t=mid-e.s,b=sw(e)+q.back+q.w/2,x=e.a[0]+e.dx*t-e.dz*b,z=e.a[1]+e.dz*t+e.dx*b,yaw=Math.atan2(e.dx,e.dz); // local z along the street, local x across
      if(fits(x,z,yaw,q.w,q.d,Math.min(q.back,.3)+m0)){const o=q.make(x,z,yaw,e);if(o){s+=q.d+(q.gap||0);continue}}s+=Math.min(6,q.d*.5)}};
  // largest upright rectangle around the centre along D
  const yawD=Math.atan2(D[0],D[1]),rect=(wm,dm,m=1)=>{for(const k of[1,.9,.8,.7,.6,.5])for(const[a,b]of[[k,k],[k,k*.75],[k*.75,k]])if(fits(cx,cz,yawD,wm*a,dm*b,m))return[wm*a,dm*b];return null};
  const span=()=>{let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;for(const q of p){const u=(q[0]-cx)*D[0]+(q[1]-cz)*D[1],v=(q[0]-cx)*-D[1]+(q[1]-cz)*D[0];a0=Math.min(a0,u);a1=Math.max(a1,u);b0=Math.min(b0,v);b1=Math.max(b1,v)}return[a0,a1,b0,b1]};
  const house=(sc=1)=>()=>{const d=r.range(9,13.5)*sc,w=r.range(8,10.5)*sc;return{w,d,back:r.range(4,8),gap:r.range(3.5,9),skip:r.chance(.05),make:(x,z,y)=>{const h=r.range(...K.h),t=[T(h,w,d,0,0,pitched(r,w,d))];if(r.chance(.3)){const a=w*.55,b=d*.42,k=r.sign(),q=r.sign(),ox=(w+a)/2*q,oz=k*(d-b)/2,c=Math.cos(y),n=Math.sin(y);if(fits(x+ox*c+oz*n,z-ox*n+oz*c,y,a,b,.3))t.push(T(h*.98,a,b,ox,oz,[0,a*.3,1]))}return push(x,z,y,st(),t,{gap:1.2})}}};
  const terrace=()=>{const d=r.range(...K.lot),w=r.range(9.5,12),h=lerp(K.h[0],K.h[1],hood)+r.range(-.8,.8);return{w,d,back:r.range(.6,3),gap:r.range(1.5,4),skip:r.chance(.04),make:(x,z,y)=>push(x,z,y,st(),[T(h,w,d,0,0,r.chance(.82)?[0,w*r.range(.27,.36),0]:undefined)])}};
  const townhouse=()=>{const d=r.range(8.5,19),w=r.range(11,15.5),h=lerp(K.h[0],K.h[1],r());return{w,d,back:0,gap:r.chance(.12)?3.5:.35,skip:r.chance(.05),make:(x,z,y)=>push(x,z,y,st(),[T(h,w,d,0,0,r.chance(.9)?[r.chance(.4)?1:0,Math.min(w,d)*r.range(.34,.52),w>d?1:0]:undefined)],{gap:.1,row:main?0:1})}};
  const perim=(h0,back=0)=>()=>{const d=r.range(...K.lot)*.86,w=r.range(13.5,18),h=Math.max(9,h0*r.range(.82,1.14)+(r.chance(.08)?r.range(8,22):0));return{w,d,back,gap:r.chance(.2)?r.range(3,7):.6,skip:r.chance(.05),make:(x,z,y)=>{const s=st();return push(x,z,y,s,h<30&&s!=='glass'&&r.chance(.45)?[T(h,w,d,0,0,[r.chance(.6)?1:0,Math.min(5,w*.24),0])]:tiersFor(s,h,w,d,r),{row:main?0:1,gap:.2})}}};
  // four wings around a court, L and U shapes: one descriptor, exact boxes
  const court=(h,w,d,open,s,hip)=>{const q=Math.min(15,Math.min(w,d)*.3),R=a=>hip?[0,Math.min(4.6,q*.32),a]:undefined,t=[T(h,q,d,-(w-q)/2,0,R(0))];if(open<3)t.push(T(h*(open?.9:1),q,d,(w-q)/2,0,R(0)));t.push(T(h,w-2*q-.02,q,0,-(d-q)/2,R(1)));if(open===0)t.push(T(h*.94,w-2*q-.02,q,0,(d-q)/2,R(1)));if(open===3){t.pop();t.push(T(h*.92,w-q-.02,q,q/2,-(d-q)/2,R(1)))}return push(cx,cz,yawD,s,t,{row:main?0:1})};
  const slabs=(h0,h1,thick,g0)=>{const[a0,a1,b0,b1]=span(),L=a1-a0,W=b1-b0,nr=Math.max(1,Math.round(W/(thick+g0))),al=r.chance(.6);for(let j=0;j<nr;j++){const v=b0+(j+.5)*W/nr;let u=a0+r.range(4,12);while(u<a1-12){const d=r.range(...K.lot)*(al?1:.8),h=r.range(h0,h1);for(const f of[1,.75,.55]){const m=u+d*f/2;const x=cx+D[0]*m-D[1]*v,z=cz+D[1]*m+D[0]*v;if(fits(x,z,yawD,thick,d*f,1.5)){push(x,z,yawD,st(),h>20?tiersFor('concrete',h,thick,d*f,r):[T(h,thick,d*f,0,0,r.chance(.4)?[1,3,0]:undefined)],{gap:3});break}}u+=d+r.range(8,16)}}};
  const sheds=(roofs)=>{const[a0,a1,b0,b1]=span(),nu=Math.max(1,Math.round((a1-a0)/r.range(...K.lot))),nv=Math.max(1,Math.round((b1-b0)/r.range(...K.lot)));for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){if(r.chance(.13))continue;const u=lerp(a0,a1,(i+.5)/nu),v=lerp(b0,b1,(j+.5)/nv),h=r.range(...K.h);let w=(b1-b0)/nv-r.range(7,16),d=(a1-a0)/nu-r.range(6,14);const x=cx+D[0]*u-D[1]*v,z=cz+D[1]*u+D[0]*v;for(const f of[1,.82,.66,.5])if(w*f>11&&d*f>11&&fits(x,z,yawD,w*f,d*f,1)){w*=f;d*=f;const k=r();push(x,z,yawD,st(),[T(h,w,d,0,0,!roofs||k<.3?undefined:k<.62?[2,Math.min(4.5,h*.36),w>d?1:0]:[0,Math.min(5,Math.min(w,d)*.13),w>d?0:1])],{row:main?0:1});break}}};
  const towers=()=>{const[a0,a1,b0,b1]=span(),lot=r.range(...K.lot),nu=Math.max(1,Math.round((a1-a0)/lot)),nv=Math.max(1,Math.round((b1-b0)/lot));for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const rr=rng(hash(B.seed,i,j));if(rr.chance(B.t==='ruin'?.14:.05)||kind==='gap'&&(i+j)%2===0)continue;const g=rr.range(.8,3);let w=(b1-b0)/nv-2*g,d=(a1-a0)/nu-2*g,u=lerp(a0,a1,(i+.5)/nu),v=lerp(b0,b1,(j+.5)/nv);if(rr.chance(.5))w*=rr.range(.75,1);if(rr.chance(.4))d*=rr.range(.78,1);
      let ok=false,x,z;for(const f of[1,.9,.78,.64,.5]){for(const[q,k]of[[0,0],[.5,0],[-.5,0],[0,.5],[0,-.5]]){const U=u+q*(a1-a0)/nu*(1-f),V=v+k*(b1-b0)/nv*(1-f);x=cx+D[0]*U-D[1]*V;z=cz+D[1]*U+D[0]*V;if(w*f>13&&d*f>13&&fits(x,z,yawD,w*f,d*f,0)){w*=f;d*=f;ok=true;break}}if(ok)break}if(!ok)continue;
      let h=lerp(K.h[0],K.h[1],Math.pow(rr(),1.5));const s=pickStyle(rr,K.style);
      if(B.t==='core'){const q=G(x,z,40,-180,520);h=h*(.75+.5*cl)+q*(60+250*Math.pow(rr(),1.4));if(rr.chance(.16))h*=.42}else if(B.t==='west'){h=h*(.75+.5*cl)+Math.max(G(x,z,-3350,350,380),.75*G(x,z,2350,420,300))*(40+170*Math.pow(rr(),1.5))}else if(B.t==='ruin')h*=rr.chance(.35)?.5:1;
      if(kind==='quay')h=Math.min(h,60);h=Math.min(h,Math.min(w,d)*9.5);if(h>70&&Math.min(w,d)<20)h=70;const e=push(x,z,yawD,s,tiersFor(s,h,w,d,rr),{row:main?0:1,gap:.3});if(e&&e.damage>.8&&h>40&&rr.chance(.4)&&!main)e.lean=rr.sign()*rr.range(.006,.022)}};
  const bar=(x,z,yaw,w,d,h,s,roof)=>fits(x,z,yaw,w,d,2)&&push(x,z,yaw,s,[T(h,w,d,0,0,roof)],{gap:4});
  // church: nave with a pitched roof, square tower, both exact
  const church=(x,z,yaw)=>{for(const f of[1,.75,.55]){const L=30*f,W=11*f;if(fits(x,z,yaw,W+4,L+10*f,1)){const t=[T(9*f,W,L,0,2*f,[0,7*f,0]),T(26*f,7.5*f,7.5*f,0,-(L/2+1.6*f),[1,13*f,0])];return push(x,z,yaw,'deco',t,{gap:3})}}return null};
  if(kind==='square'){if(r.chance(.75))church(cx,cz,yawD+(r.chance(.5)?Math.PI/2:0));return out}
  if(kind==='cemetery'){church(cx,cz,yawD);return out}
  if(kind==='golf'||kind==='sport'||kind==='constr'){for(let i=0;i<9&&!out.length;i++){const a=r()*6.28,q=Math.sqrt(B.A)*.3,x=cx+Math.cos(a)*q,z=cz+Math.sin(a)*q;if(kind==='constr'){const w=r.range(18,30),d=r.range(20,38);if(fits(x,z,yawD,w,d,2))push(x,z,yawD,'concrete',[T(r.range(9,34),w,d)],{dam:.95})}else bar(x,z,yawD,12,26,5,'brick',[1,3.4,0])}return out}
  if(kind==='farmyard'){const a=yawD,X=(u,v)=>[cx+D[0]*u-D[1]*v,cz+D[1]*u+D[0]*v];for(const[u,v,w,d,h,q]of[[-22,-14,9,13,6,3.4],[10,-16,13,30,6.5,4.5],[14,15,16,34,6,4.6],[-24,16,10,18,4.5,3]]){const c=X(u,v);if(r.chance(.85))bar(c[0],c[1],a+(u<0&&r.chance(.5)?1.57:0),w,d,h,r.chance(.6)?'brick':'concrete',[0,q,0])}return out}
  if(kind==='retail'){const q=rect(70,110,3);if(q){const[a0,a1,b0,b1]=span(),v=(b1-b0)*.17;for(const k of[1,.8,.6]){const x=cx-D[1]*v,z=cz+D[0]*v;if(fits(x,z,yawD,q[0]*k*.6,q[1]*k,3)){push(x,z,yawD,'concrete',[T(r.range(7,10),q[0]*k*.6,q[1]*k),{y0:0,y1:12.5,w:5,d:q[1]*k*.2,ox:-q[0]*k*.3-2.2,oz:0}]);break}}}return out}
  if(kind==='hospital'){const q=rect(78,92,2);if(q){const[w,d]=q,h=r.range(18,34);push(cx,cz,yawD,'concrete',[T(h,16,d),T(h*.8,(w-16)/2-.02,15,-(w+16)/4,-d*.3),T(h*.8,(w-16)/2-.02,15,(w+16)/4,-d*.3),T(h*.8,(w-16)/2-.02,15,-(w+16)/4,d*.3),T(h*.8,(w-16)/2-.02,15,(w+16)/4,d*.3),{y0:h,y1:h+4.5,w:10,d:d*.4,ox:0,oz:0}])}return out}
  if(kind==='campus'){for(let i=0;i<Math.min(16,B.A/5200+2);i++){const a=r()*6.28,q=Math.sqrt(r())*Math.sqrt(B.A)*.62,x=cx+Math.cos(a)*q,z=cz+Math.sin(a)*q,w=r.range(13,17),d=r.range(30,58),yaw=yawD+(r.chance(.5)?Math.PI/2:0),h=r.range(9,21);if(fits(x,z,yaw,w,d,4)){const s=r.pick(['brick','deco','concrete','glass']),t=[T(h,w,d,0,0,r.chance(.5)?[1,3.6,0]:undefined)];push(x,z,yaw,s,t,{gap:9})}}return out}
  if(kind==='yard'){if(r.chance(.4))sheds(false);return out}
  switch(B.t){
   case'core':case'west':case'ruin':towers();break;
   case'port':case'ind':sheds(B.t==='ind');break;
   case'mid':{const h0=lerp(K.h[0],K.h[1],Math.pow(cl*.6+hood*.4,1.3))*(kind==='quay'?.8:1),q=r.chance(.3)&&kind==='built'?rect(...(()=>{const[a,b,c,d]=span();return[d-c-12,b-a-12]})(),0):null;if(q&&q[0]>36&&q[1]>36&&court(h0,q[0],q[1],r.pick([0,0,1,3]),st(),r.chance(.4))){}else{walk(perim(h0));if(r.chance(.5)&&B.A>9000){const d=r.range(16,26);bar(cx,cz,yawD,r.range(12,16),d,h0*.6,'brick',[0,3,0])}}
     if(r.chance(.07)&&B.A>6000&&!out.some(e=>e.r>24)){const w=r.range(20,26);if(fits(cx,cz,yawD,w,w,3))push(cx,cz,yawD,'concrete',tiersFor('concrete',r.range(48,84),w,w,r))}break}
   case'old':walk(townhouse);if(B.A>4200)walk(()=>({...townhouse(),back:17,any:true}));break;
   case'row':walk(terrace);break;
   case'res':{const k=r();if(k<.24){const[a,b,c,d]=span(),q=rect(Math.min(76,d-c-16),Math.min(90,b-a-16),2);if(q&&q[0]>38&&q[1]>38&&court(r.range(13,24),q[0],q[1],r.pick([0,1,1,3]),st(),r.chance(.55)))break}if(k<.62)slabs(12,26,r.range(12,15),r.range(26,38));else if(k<.76){for(let i=0;i<7;i++){const a=r()*6.28,q=Math.sqrt(r())*Math.sqrt(B.A)*.45,x=cx+Math.cos(a)*q,z=cz+Math.sin(a)*q,w=r.range(17,23);if(fits(x,z,yawD,w,w,4))push(x,z,yawD,'concrete',tiersFor('concrete',r.range(30,56),w,w,r),{gap:16})}}else walk(perim(r.range(12,20),2.5));break}
   case'vil':walk(()=>r.chance(.35)?{...townhouse(),back:r.range(0,2),gap:r.range(1,5)}:house(1)());break;
   case'det':walk(house(r.range(.92,1.12)));break}
  return out}
// 2D footprint overlap of two buildings
export function obb(a,b,m=.5){const f=q=>{const t=q.tiers.reduce((o,t)=>[Math.max(o[0],t.w/2+Math.abs(t.ox)),Math.max(o[1],t.d/2+Math.abs(t.oz))],[0,0]),c=Math.cos(q.yaw),s=Math.sin(q.yaw);return{x:q.x,z:q.z,h:t,a:[[c,-s],[s,c]]}},A=f(a),B=f(b),dx=B.x-A.x,dz=B.z-A.z;
  for(const[x,z]of[...A.a,...B.a]){let r=m;for(let i=0;i<2;i++)r+=A.h[i]*Math.abs(A.a[i][0]*x+A.a[i][1]*z)+B.h[i]*Math.abs(B.a[i][0]*x+B.a[i][1]*z);if(Math.abs(dx*x+dz*z)>r)return false}return true}
