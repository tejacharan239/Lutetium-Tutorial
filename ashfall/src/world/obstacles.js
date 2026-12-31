// Obstacle catalogue (pure, no three.js). plan() decides size, hint and the promised gap; build() emits members + colliders through a Rig.
// Local frame: x right of the course, y up, z backwards. FLOOR = lowest gap edge: everything on the street is below it.
import {hyp} from './poly.js';
import {lerp} from '../core/rng.js';
import {CONC,STEEL,RUST,GLOW,GLASS,DARK,BLINK,BLACK} from './rig.js';
export const FLOOR=12.5;
export const cConc=[.27,.255,.235],cConcD=[.17,.16,.15],cRed=[.9,.05,.02],cWarm=[1,.55,.22],cWhite=[.8,.9,1];
export const paint=r=>r.pick([[.07,.115,.105],[.16,.045,.03],[.08,.095,.115],[.19,.19,.18],[.05,.075,.12]]);

// Warren truss bridge box along x from x0 to x1: deck underside at y, two side frames H high, width D.
export function trussSpan(g,x0,x1,y,D,H,col,st=STEEL,panel=8){
  const n=Math.max(2,Math.round((x1-x0)/panel)),p=(x1-x0)/n,z=D/2,y0=y+1.3,y1=y+H;
  g.box((x0+x1)/2,y+.75,0,x1-x0,.5,D-.8,CONC,cConcD);
  for(const k of[-1,1]){g.beam(x0,y0,k*z,x1,y0,k*z,.55,.8,st,col);g.beam(x0+p*.5,y1,k*z,x1-p*.5,y1,k*z,.55,.7,st,col);
    g.beam(x0,y0,k*z,x0+p*.5,y1,k*z,.5,.55,st,col);g.beam(x1,y0,k*z,x1-p*.5,y1,k*z,.5,.55,st,col);
    g.beam(x0,y0+1.5,k*(z-.4),x1,y0+1.5,k*(z-.4),.09,.09,st,col);
    for(let i=0;i<n;i++){const a=x0+p*i,m=a+p*.5;if(i>0)g.beam(a,y0,k*z,m,y1,k*z,.34,.4,st,col);if(i<n-1){g.beam(m,y1,k*z,a+p,y0,k*z,.34,.4,st,col);g.beam(a+p,y0,k*z,a+p,y1,k*z,.2,.22,st,col)}
      g.box(m,y1,k*z,1.1,1,.62,st,col);g.box(a,y0,k*z,1.2,1.2,.62,st,col)}}
  for(let i=0;i<n;i++){const m=x0+p*(i+.5);g.beam(m,y1,-z,m,y1,z,.3,.4,st,col);g.box(m,y+.25,0,.35,.8,D,st,col);g.box(m-p/2,y+.25,0,.35,.8,D,st,col);
    if(i<n-1){g.beam(m,y1,-z,m+p,y1,z,.16,.16,st,col);g.beam(m,y1,z,m+p,y1,-z,.16,.16,st,col)}}
  g.solid((x0+x1)/2,y+H/2+.1,0,x1-x0,H+.5,D+.6)}
// Plain girder viaduct deck, parapets, optional rails.
export function deck(g,x0,x1,y,D,o={}){const c=(x0+x1)/2,l=x1-x0;g.box(c,y+1.35,0,l,.5,D,CONC,cConc);for(const k of[-1,1]){g.box(c,y+.55,k*D*.3,l,1.1,.9,CONC,cConcD);g.box(c,y+2.05,k*(D/2-.15),l,.9,.3,CONC,cConc)}
  if(o.rail)for(const k of[-3.2,-1.77,1.77,3.2])g.box(c,y+1.75,k,l,.17,.12,RUST,[.1,.07,.05]);
  if(o.road)g.box(c,y+1.63,0,l,.08,D-1,DARK,[.035,.035,.037]);
  g.solid(c,y+1.25,0,l,2.5,D)}
export function pier(g,x,top,D,r){g.box(x,top-.9,0,2.6,1.8,D*.92,CONC,cConc,true);for(const k of[-1,1])g.cyl(x,0,k*D*.27,1.05,top-1.6,CONC,cConc);g.solid(x,(top-1.8)/2,0,2,top-1.8,D*.54+2);g.box(x,.5,0,3.2,1,D*.54+3.4,CONC,cConcD)}
export function lattice(g,x,y0,y1,z,w,col,st=STEEL,sec=.22,step=0){const h=w/2,n=Math.max(1,Math.round((y1-y0)/(step||w*1.15))),d=(y1-y0)/n;
  for(const a of[-1,1])for(const b of[-1,1])g.beam(x+a*h,y0,z+b*h,x+a*h,y1,z+b*h,sec,sec,st,col);
  for(let i=0;i<n;i++){const y=y0+d*i,f=i&1?1:-1;for(const k of[-1,1]){g.beam(x-h*f,y,z+k*h,x+h*f,y+d,z+k*h,sec*.55,sec*.55,st,col);g.beam(x+k*h,y,z-h*f,x+k*h,y+d,z+h*f,sec*.55,sec*.55,st,col);
      g.beam(x-h,y+d,z+k*h,x+h,y+d,z+k*h,sec*.5,sec*.5,st,col);g.beam(x+k*h,y+d,z-h,x+k*h,y+d,z+h,sec*.5,sec*.5,st,col)}}}
// Horizontal triangular boom along x
export function boom(g,x0,x1,y,w,h,col,sec=.2){const n=Math.round(Math.abs(x1-x0)/(w*1.3)),p=(x1-x0)/n;for(const k of[-1,1])g.beam(x0,y,k*w/2,x1,y,k*w/2,sec,sec,STEEL,col);g.beam(x0,y+h,0,x1,y+h,0,sec*1.15,sec*1.15,STEEL,col);
  for(let i=0;i<n;i++){const a=x0+p*i;for(const k of[-1,1]){g.beam(a,y,k*w/2,a+p/2,y+h,0,sec*.55,sec*.55,STEEL,col);g.beam(a+p/2,y+h,0,a+p,y,k*w/2,sec*.55,sec*.55,STEEL,col)}g.beam(a,y,-w/2,a,y,w/2,sec*.5,sec*.5,STEEL,col)}}
export const hazard=(g,x,y,z,s=.7)=>g.box(x,y,z,s,s*.8,s,BLINK,cRed);
export function train(g,r,x0,n,y,z,off){for(let i=0;i<n;i++){const x=x0+i*20.6,burnt=r.chance(.35);g.put('traincar',x,y,z,Math.PI/2+(off&&i===n-1?.12:0),1,1,1,[.35,.36,.38],burnt?1:(r.chance(.4)?2:0));g.solid(x,y+1.9,z,20,3.8,3);if(burnt&&r.chance(.6))g.fire(x,y+3.4,z,r.range(4,8),r.chance(.5))}}

export const KINDS={
 truss:{at:'cross',plan(r,e){const low=r.chance(.5),H=r.range(9,12),D=13;
    if(low){const y=r.range(14.5,20);return{hint:'climb',y,H,D,gap:{u:0,y:y+H+4+28,w:64,h:56},bb:[0,y+H]}}
    const y=FLOOR+e.gh+2+r.range(0,9);return{hint:'dive',y,H,D,gap:{u:0,y:(FLOOR+y-1.5)/2,w:Math.min(78,2*e.hw-32),h:y-1.5-FLOOR},bb:[y-1,y+H]}},
  build(g,o,r,e){const col=paint(r),P=e.hw-11;trussSpan(g,-P,P,o.y,o.D,o.H,col,r.chance(.3)?RUST:STEEL);
    for(const k of[-1,1]){pier(g,k*P,o.y,o.D,r);for(let i=0;i<5;i++){const a=P+i*32,b=a+32;deck(g,Math.min(k*a,k*b),Math.max(k*a,k*b),o.y-1.2,o.D,{rail:true});pier(g,k*b,o.y-1.2,o.D,r)}}
    for(let i=0;i<4;i++)hazard(g,lerp(-P,P,(i+.5)/4),o.y+o.H+.7,0);
    for(let i=0;i<6;i++)g.box(lerp(-P,P,(i+.5)/6),o.y-.35,o.D/2-.4,.9,.25,.4,GLOW,cWarm);
    if(r.chance(.5))train(g,r,-P*r.range(.2,.9),r.int(2,4),o.y+.9,2.5,false);
    if(r.chance(.35))g.fire(r.range(-P,P)*.7,o.y+1.4,0,r.range(5,10),true)}},

 suspension:{at:'cross',plan(r,e){const y=FLOOR+e.gh+3.6+r.range(2,12),T=y+r.range(55,72);return{hint:'dive',y,T,D:18,gap:{u:0,y:(FLOOR+y-1.6)/2,w:2*(e.hw-10)-12,h:y-1.6-FLOOR},bb:[y-1,T]}},
  build(g,o,r,e){const P=e.hw-9,{y,T,D}=o,col=paint(r),z=D/2-.6,sagY=y+7,end=P+100;
    // stiffened deck
    g.box(0,y+3.1,0,2*end,.5,D-1,CONC,cConcD);g.box(0,y+3.4,0,2*end,.08,D-3,DARK,[.035,.035,.037]);g.solid(0,y+1.8,0,2*end,4.4,D);
    const n=Math.round(2*end/7),p=2*end/n;for(const k of[-1,1]){g.beam(-end,y+3.2,k*z,end,y+3.2,k*z,.5,.6,STEEL,col);g.beam(-end,y,k*z,end,y,k*z,.5,.6,STEEL,col);g.beam(-end,y+4.6,k*z,end,y+4.6,k*z,.1,.1,STEEL,col);
      for(let i=0;i<n;i++){const a=-end+p*i;g.beam(a,y,k*z,a+p/2,y+3.2,k*z,.25,.28,STEEL,col);g.beam(a+p/2,y+3.2,k*z,a+p,y,k*z,.25,.28,STEEL,col)}}
    for(let i=0;i<=n;i++)g.box(-end+p*i,y,0,.3,.5,D-1.2,STEEL,col);
    // towers
    for(const k of[-1,1]){for(const q of[-1,1]){g.beam(k*P,0,q*(z+1.2),k*P,T,q*z,3.4,2.6,STEEL,col);g.solid(k*P,T/2,q*(z+.5),2.7,T,3.6)}
      for(const h of[y-4,y+22,T-4]){g.box(k*P,h,0,2.2,3,D,STEEL,col);if(h>y||h<y)g.solid(k*P,h,0,2.2,3,D)}
      for(const q of[-1,1])g.beam(k*P,y+5,q*z,k*P,y+20,-q*z,.9,.9,STEEL,col);
      g.box(k*P,2,0,7,4,D+8,CONC,cConc,true);hazard(g,k*P,T+.8,z,1);hazard(g,k*P,T+.8,-z,1)}
    // main cables + hangers. The hanger curtain (7 m pitch) is impassable: thin panels.
    for(const q of[-1,1]){const zq=q*z,N=18;let px=-P,py=T;for(let i=1;i<=N;i++){const x=lerp(-P,P,i/N),h=sagY+(T-sagY)*(x/P)**2;g.beam(px,py,zq,x,h,zq,.42,.42,DARK,[.05,.055,.055],true);
        if(i<N){g.beam(x,y+3.2,zq,x,h,zq,.1,.1,DARK,[.05,.055,.055],false,'cable');if(i%2)g.box(x,h+.5,zq,.35,.35,.35,GLOW,cWhite)}
        g.solid((px+x)/2,(y+4+Math.min(h,py))/2,zq,Math.abs(x-px),Math.max(.5,Math.min(h,py)-y-4),.3);px=x;py=h}
      for(const k of[-1,1])g.beam(k*P,T,zq,k*end,y+3.5,zq,.42,.42,DARK,[.05,.055,.055],true)}
    for(let i=0;i<9;i++){const x=r.range(-P,P),b=r.chance(.5);g.put(r.pick(['sedan','suv','van','bus']),x,y+3.45,r.pick([-5,-2,2,5]),Math.PI/2+r.range(-.2,.2)+(b?0:Math.PI),1,1,1,[.3,.3,.32],b?1:0)}
    if(r.chance(.6))g.fire(r.range(-P,P)*.7,y+4,r.range(-4,4),r.range(6,11),true)}},

 viaduct:{at:'cross',plan(r,e){const D=11,hi=r.chance(.35);if(hi){const y=FLOOR+e.gh+3+r.range(0,6);return{hint:'dive',y,D,gap:{u:0,y:(FLOOR+y-2)/2,w:43,h:y-2-FLOOR},bb:[y,y+7]}}
    const y=r.range(13.4,17);return{hint:'climb',y,D,gap:{u:0,y:y+12+26,w:70,h:52},bb:[0,y+11]}},
  build(g,o,r,e){const E=e.hw+216;for(let x=-E;x<E;x+=E/6)deck(g,x,x+E/6,o.y,o.D,{rail:true});
    const xs=[24.5,e.hw-9];for(let x=e.hw+28;x<E;x+=34)xs.push(x);if(o.y<20&&!e.water)pier(g,0,o.y+.1,o.D,r);for(const x of xs)for(const k of[-1,1])pier(g,k*x,o.y+.1,o.D,r);
    train(g,r,-r.range(20,70),r.int(5,7),o.y+1.8,2.5,true);
    for(let x=-E+20;x<E;x+=40){g.beam(x,o.y+1.6,-5.2,x,o.y+8.4,-5.2,.22,.22,STEEL,[.1,.11,.11]);g.beam(x,o.y+8,-5.2,x,o.y+8,4,.14,.14,STEEL,[.1,.11,.11])}
    for(const z of[-2.5,2.5])g.cable(-e.hw,o.y+7.6,z,e.hw,o.y+7.6,z,.3,.025,6);
    g.solid(0,o.y+7.9,-.6,2*E,.6,9.6);
    if(o.y<20&&r.chance(.6)){ // a carriage hanging off the deck
      const k=r.sign(),x=k*13;g.box(x,8,o.D/2+1.4,2.9,18,3.3,DARK,[.06,.06,.065],true,0,.18,k*.12);g.fire(x,2,o.D/2+3,r.range(5,8),true)}}},

 skybridge:{at:'mid',plan(r,e){const lv=[];let hint,gy,h=e.gh+r.range(2,9);const w=2*e.hw-14;
    if(r.chance(.5)){hint='dive';gy=FLOOR+h/2;lv.push(FLOOR+h+1);if(r.chance(.6))lv.push(FLOOR+h+1+r.range(24,40))}
    else{hint='climb';const b=r.range(24,34);lv.push(b);gy=b+8.5+h/2;lv.push(b+8.5+h+1);if(r.chance(.4))lv.push(b+8.5+h+1+r.range(22,34))}
    const top=lv[lv.length-1]+8;return{hint,lv,D:9,gap:{u:0,y:gy,w,h},bb:[lv[0],top],req:{towers:top+r.range(14,60)}}},
  build(g,o,r,e){const E=e.hw+1.2;o.lv.forEach((y,i)=>{const col=paint(r),H=7;
      g.box(0,y+.4,0,2*E,.8,o.D,CONC,cConcD);g.box(0,y+H,0,2*E,.6,o.D+.3,STEEL,col);g.box(0,y+H/2+.2,0,2*E,H-1.4,o.D-.7,GLASS,[.1,.12,.13]);
      const n=Math.round(2*E/6),p=2*E/n;for(const k of[-1,1])for(let j=0;j<n;j++){const a=-E+p*j,z=k*o.D/2;g.box(a,y+H/2,z,.3,H,.3,STEEL,col);g.beam(a,j&1?y+.5:y+H,z,a+p,j&1?y+H:y+.5,z,.24,.28,STEEL,col)}
      g.solid(0,y+H/2+.1,0,2*E,H+.8,o.D+.5);for(const x of[-E*.5,E*.5])hazard(g,x,y+H+.8,0,.6);
      if(r.chance(.45)){g.fire(r.range(-.6,.6)*E,y+2,o.D/2,r.range(5,9),r.chance(.6))}})}},

 crane:{at:'mid',plan(r,e){const k=e.side??r.sign(),y=r.range(62,86),lx=k*r.range(13,17),ly=r.range(15,30);const a=-(e.hw-8),b=8,w=b-a;
    return{hint:k>0?'left':'right',k,y,lx,ly,D:4,gap:{u:-k*(-(a+b)/2),y:(FLOOR+y-3)/2,w,h:Math.min(52,y-3-FLOOR)},bb:[0,y+10],clear:[k*24.5]}},
  build(g,o,r,e){const{k,y}=o,col=r.pick([[.5,.27,.02],[.42,.06,.03],[.5,.5,.48]]),m=k*24.5,q=o.D; // everything mirrored by k
    const G=r=>r*k;g.box(m,.9,0,7.5,1.8,7.5,CONC,cConc,true);lattice(g,m,1.8,y,0,2.3,col);g.solid(m,y/2,0,2.6,y,2.6);
    g.box(m,y+.4,0,3.2,1.2,3.2,STEEL,[.2,.2,.2]);g.box(m-G(2.4),y+1.7,1.5,1.8,2.4,1.8,GLASS,[.1,.12,.13]);
    const tip=-(e.hw-3)*k,back=m+G(17);boom(g,m,tip,y+1.4,1.5,1.7,col);boom(g,m,back,y+1.4,1.5,1.2,col);
    lattice(g,m,y+1,y+10,0,1.4,col);g.beam(m,y+10,0,m+(tip-m)*.62,y+3.1,0,.12,.12,DARK,BLACK);g.beam(m,y+10,0,back,y+2.6,0,.12,.12,DARK,BLACK);g.box(back,y+.4,0,4.4,2.6,1.9,CONC,cConcD);
    g.solid((tip+back)/2,y+2.2,0,Math.abs(tip-back),2.6,2);g.solid(m,y+5.5,0,2,10,2);
    g.box(o.lx,y+1,0,1.8,.8,1.8,STEEL,[.2,.2,.2]);for(const z of[-.35,.35])g.beam(o.lx,y+.6,z,o.lx,o.ly+5,z,.07,.07,DARK,BLACK,false,'cable');g.solid(o.lx,(y+o.ly+5)/2,0,.6,y-o.ly-5,.9);
    for(const a of[-1,1])for(const b of[-1,1])g.beam(o.lx,o.ly+5,0,o.lx+a*1.1,o.ly+2.6,b*5,.05,.05,DARK,BLACK,false,'cable');g.put('container',o.lx,o.ly,0,0,1,1,1,[.24,.05,.03],0);g.solid(o.lx,o.ly+1.3,0,2.5,2.7,12.3);
    hazard(g,tip,y+2.4,0,.8);hazard(g,m,y+10.6,0,.9);hazard(g,m-G(20),y+3.6,0,.6)}},

 toppled:{at:'mid',plan(r,e){const k=e.side??r.sign(),T=r.range(23,28),D=r.range(28,34),al=r.range(.86,.98),ub=e.hw+15,L=(2*e.hw+17)/Math.sin(al),need=FLOOR+e.gh+r.range(1,4);
    // underside height at u (mirrored so the base is at +ub): (ub-u)/tan - T/2/sin
    const ue=Math.min(ub-(need+T/2/Math.sin(al))*Math.tan(al)-1,20),a=-(e.hw-7),w=ue-a;if(w<e.gw)return null;const top=L*Math.cos(al)+T/2*Math.sin(al);
    return{hint:k>0?'left':'right',k,T,D,al,ub,L,gap:{u:k*(ue+a)/2,y:(FLOOR+need)/2,w,h:need-FLOOR},bb:[0,top],req:{empty:k,tower:-k,h:top+r.range(16,50)}}},
  build(g,o,r,e){const{k,T,D,al,ub,L}=o,style=r.pick(['glass','concrete','glass']);
    // drawn by the buildings module (same facades as the standing towers), leaning about its base
    g.o.lean.push({x:g.wx(k*ub,0),z:g.wz(k*ub,0),yaw:g.yaw,row:0,style,damage:r.range(.75,.95),lit:r.range(.02,.08),lean:k*al,obstacle:true,tiers:[{y0:0,y1:L,w:T,d:D,ox:0,oz:0}],ref:g.ref});
    g.kind='prop';const B=(x,z,s,sy)=>{g.put('rubbleA',x,0,z,r()*6.3,s,sy,s,null,0);g.solid(x,sy*.22,z,s*1.1,sy*.45,s*1.1)};
    B(k*(ub-8),4,17,22);B(k*(ub-14),-13,13,14);B(k*(ub+6),16,15,18);B(k*(ub-20),10,10,9);B(k*(ub+4),-20,14,16);
    B(-k*(e.hw-5),6,9,9);B(-k*(e.hw-9),-9,7,6);
    for(let i=0;i<10;i++)g.beam(k*(ub-r.range(4,22)),r.range(1,5),r.range(-18,18),k*(ub-r.range(4,26)),r.range(3,14),r.range(-18,18),.35,.45,RUST,[.11,.07,.05]);
    g.fire(k*(ub-10),4,8,r.range(9,14),true);g.fire(-k*(e.hw-1),L*Math.cos(al)*.9,o.D/2,r.range(7,12),true)}},

 gate:{at:'mid',plan(r,e){const w=e.gw+r.range(0,3),top=r.range(74,96),u=r.range(-9,9);return{hint:'roll',D:24,wg:w,top,u,roof:top+r.range(18,30),gap:{u,y:(FLOOR+top-1)/2,w:w-1,h:top-1-FLOOR},bb:[0,top+30],req:{towers:top+40}}},
  build(g,o,r,e){const st=r.pick(['concrete','glass','deco']),h=e.hw-1.4,dm=r.range(.45,.8);
    for(const k of[-1,1]){const a=o.u+k*o.wg/2,b=k*h,w=Math.abs(b-a);g.o.lean.push({x:g.wx((a+b)/2,0),z:g.wz((a+b)/2,0),yaw:g.yaw,row:0,style:st,damage:dm,lit:.12,obstacle:true,tiers:[{y0:0,y1:o.top,w,d:o.D,ox:0,oz:0}],ref:g.ref});
      for(let i=0;i<5;i++)g.box(a,o.top*(i+.6)/5,o.D/2+.5,.8,.8,.8,i&1?BLINK:GLOW,i&1?cRed:cWarm)}
    g.o.lean.push({x:g.wx(0,0),z:g.wz(0,0),yaw:g.yaw,row:0,style:st,damage:dm,lit:.2,obstacle:true,tiers:[{y0:o.top,y1:o.roof,w:2*h,d:o.D,ox:0,oz:0}],ref:g.ref});
    g.box(o.u,o.top-.5,0,o.wg,1,o.D-.6,CONC,cConcD);
    g.fire(o.u+(r.chance(.5)?1:-1)*(o.wg/2+9),o.top*.7,o.D/2,r.range(7,12),true)}},

 gantry:{at:'mid',plan(r,e){const y=FLOOR+e.gh+8+r.range(0,6),k=r.sign(),low=r.chance(.5);const g={u:0,y:(FLOOR+y-6.5)/2,w:52,h:y-6.5-FLOOR};let hint='dive',ly=y-6;
    if(low){ly=r.range(9,17);g.w=e.gw+4;g.u=-k*(26-g.w/2);hint=k>0?'left':'right'}return{hint,y,k,ly,lx:k*r.range(15,18),D:22,gap:g,bb:[0,y+24]}},
  build(g,o,r,e){const col=r.pick([[.06,.13,.26],[.42,.16,.03],[.38,.37,.34],[.3,.04,.03]]),{y}=o,X=33,z=9;
    for(const a of[-1,1]){for(const b of[-1,1]){g.beam(a*X,1.4,b*z,a*X,y+1,b*z,1.7,1.7,STEEL,col,true);g.box(a*X,.8,b*z,2.2,1.6,6,DARK,[.03,.03,.03])}
      g.beam(a*X,8,-z,a*X,8,z,1,1.3,STEEL,col,true);g.beam(a*X,8,-z,a*X,y,z,.6,.6,STEEL,col);g.beam(a*X,y*.62,-z,a*X,y*.62,z,.7,.9,STEEL,col);
      g.beam(a*X,y,0,o.k*8,y+23,0,.5,.5,STEEL,col)}
    const E0=-(e.hw-4),E1=e.hw-4;for(const b of[-1,1]){g.beam(E0,y+1.4,b*3.4,E1,y+1.4,b*3.4,1.5,2.8,STEEL,col);g.beam(E0,y+3.9,b*3.4,E1,y+3.9,b*3.4,.08,.08,STEEL,col)}
    for(let x=E0;x<=E1;x+=(E1-E0)/9)g.box(x,y+1,0,.6,1,6.6,STEEL,col);g.beam(-X,y+1,-z,-X,y+1,z,1.3,1.8,STEEL,col);g.beam(X,y+1,-z,X,y+1,z,1.3,1.8,STEEL,col);
    g.solid(0,y+1.4,0,E1-E0,3,8.4);for(const a of[-1,1])g.solid(a*X,y+1,0,1.6,2.2,2*z+2);
    lattice(g,o.k*8,y+3,y+23,0,2.4,col);g.solid(o.k*8,y+13,0,2.6,20,2.6);for(const a of[-1,1])g.beam(o.k*8,y+23,0,a*(e.hw-6),y+3,0,.22,.22,STEEL,col);
    g.box(o.k*22,y+4.8,0,9,4.2,6,STEEL,col,true);g.box(o.lx,y-.6,0,5,1.4,7,STEEL,[.13,.13,.13]);
    for(const a of[-1,1])for(const b of[-1,1])g.beam(o.lx+a*1,y-1,b*2.5,o.lx+a*1,o.ly+3.4,b*2.5,.08,.08,DARK,BLACK,false,'cable');g.box(o.lx,o.ly+3.1,0,2.4,.6,12,STEEL,[.45,.3,.02]);
    g.put('container',o.lx,o.ly,0,0,1,1,1,r.pick([[.05,.12,.25],[.3,.06,.03],[.06,.18,.1]]),0);g.solid(o.lx,(o.ly+y)/2,0,2.6,y-o.ly,12.3);
    for(const x of[E0,E1])hazard(g,x,y+4.4,0,.9);hazard(g,o.k*8,y+23.8,0,.9);for(let x=E0+6;x<E1;x+=14)g.box(x,y-.4,3.4,.8,.3,1.1,GLOW,cWhite)}},

 pylons:{at:'mid',plan(r,e){const y=FLOOR+e.gh+3+r.range(0,7);return{hint:'dive',y,D:16,gap:{u:0,y:(FLOOR+y-1)/2,w:42,h:y-1-FLOOR},bb:[y-1,y+22],clear:[24.5,-24.5]}},
  build(g,o,r,e){const col=[.2,.21,.21],sag=5,Y=o.y+sag;for(const k of[-1,1]){const x=k*(24.5+3);const top=Y+20;
      for(const a of[-1,1])for(const b of[-1,1])g.beam(x+a*2.6,0,b*2.6,x+a*.7,Y-2,b*.7,.28,.28,STEEL,col);
      for(let i=0;i<6;i++){const f=i/6,f2=(i+1)/6,w=lerp(2.6,.7,f),w2=lerp(2.6,.7,f2),y0=(Y-2)*f,y1=(Y-2)*f2,q=i&1?1:-1;for(const b of[-1,1]){g.beam(x-w*q,y0,b*w,x+w2*q,y1,b*w2,.14,.14,STEEL,col);g.beam(x+b*w,y0,-w*q,x+b*w2,y1,w2*q,.14,.14,STEEL,col);g.beam(x-w2,y1,b*w2,x+w2,y1,b*w2,.12,.12,STEEL,col)}}
      lattice(g,x,Y-2,top,0,1.4,col,STEEL,.2);g.solid(x,top/2,0,2.6,top,2.6);g.solid(x,6,0,5,12,5);
      for(let l=0;l<3;l++){const yy=Y+1+l*7;for(const b of[-1,1]){g.beam(x,yy+.9,0,x,yy,b*7,.2,.2,STEEL,col);g.beam(x,yy-.4,0,x,yy,b*7,.16,.16,STEEL,col);g.beam(x,yy,b*6.8,x,yy-1.6,b*6.8,.18,.18,DARK,[.1,.05,.03])}g.solid(x,yy+.2,0,.6,1.4,14)}hazard(g,x,top+.6,0,.7)}
    for(let l=0;l<3;l++)for(const b of[-1,1]){const yy=Y-.6+l*7,z=b*6.8,X=27.5;if(l===1&&b>0&&r.chance(.6)){g.cable(-X,yy,z,-X+6,FLOOR-9,z+3,0,.05,4);g.cable(X,yy,z,X-5,FLOOR-8,z-2,0,.05,4);continue}
      g.cable(-X,yy,z,X,yy,z,sag,.05,14,true);}
    if(r.chance(.5))g.fire(27.5*r.sign(),3,3,r.range(5,8),true)}},

 overpass:{at:'cross',plan(r,e){const y=r.range(14.8,20),k=r.sign(),D=22;return{hint:'climb',y,k,D,gap:{u:0,y:y+10+26,w:66,h:52},bb:[0,y+8]}},
  build(g,o,r,e){const E=e.hw+216,{y,D,k}=o,q=[[-E,-E/2],[-E/2,-24.5],[24.5,E/2],[E/2,E]];for(const[a,b]of q)deck(g,a,b,y,D,{road:true});
    // centre span: broken in the middle, one half drooping to the street
    const m=k*4;deck(g,k>0?-24.5:m,k>0?m:24.5,y,D,{road:true});
    const x0=k*24.5,x1=m+k*3,ang=Math.atan2(y-3,Math.abs(x0-x1)-2);const cx=(x0+x1)/2,l=hyp(y-1,x0-x1)-1;
    g.box(cx,(y+3)/2+.6,0,l,.6,D*.92,CONC,cConc,true,0,0,k*ang);g.box(cx,(y+3)/2+1,0,l,.08,D*.84,DARK,[.035,.035,.037],false,0,0,k*ang);for(const b of[-1,1])g.box(cx,(y+3)/2+1.2,b*D*.45,l,.9,.3,CONC,cConc,false,0,0,k*ang);
    for(let i=0;i<14;i++){const z=r.range(-D/2,D/2);g.beam(m,y+1.3,z,m+k*r.range(1,3.5),y+r.range(-.8,1.6),z+r.range(-.6,.6),.06,.06,RUST,[.12,.06,.03])}
    g.put('rubbleA',x1,0,0,1,11,8,11);g.solid(x1,1.6,0,12,3.2,12);
    const xs=[24.5,e.hw-9];for(let x=e.hw+28;x<E;x+=34)xs.push(x);for(const x of xs)for(const s of[-1,1])pier(g,s*x,y+.1,D,r);
    const N=r.int(12,18);for(let i=0;i<N;i++){const x=r.range(-e.hw,e.hw);if(x*k>0&&Math.abs(x)<30)continue;const t=r.pick(['sedan','suv','truck','bus','van']),z=r.pick([-8,-4.5,4.5,8]),b=r.chance(.3);g.put(t,x,y+1.7,z,Math.PI/2*(z>0?1:-1)+r.range(-.08,.08),1,1,1,r.pick(CARCOL),b?1:r.chance(.3)?2:0);if(t==='truck'||t==='bus')g.solid(x,y+3.4,z,12,3.4,2.6)}
    for(const x of[-e.hw+6,e.hw-6])for(const z of[-D/2,D/2]){g.beam(x,y+1.6,z,x,y+9.5,z,.18,.18,STEEL,[.15,.16,.16]);g.beam(x,y+9.5,z,x,y+9.3,z*.7,.12,.12,STEEL,[.15,.16,.16])}
    g.fire(m+k*8,3,r.range(-4,4),r.range(6,10),true)}},

 airship:{at:'mid',plan(r,e){const R=r.range(13,16),y=FLOOR+e.gh+4+R+r.range(0,6),t=r.range(-.09,.09);return{hint:'dive',R,y,t,D:2*R,gap:{u:0,y:(FLOOR+y-R-7)/2+1,w:62,h:y-R-7-FLOOR+2},bb:[y-R,y+R],req:{roofs:y-R*.35}}},
  build(g,o,r,e){const{R,y,t}=o,H=e.hw+24,col=[.085,.075,.07],S=18,N=30,rad=a=>R*Math.pow(Math.max(0,1-Math.pow(Math.abs(a),2.6)),.6),sq=x=>1-.12*Math.max(0,1-Math.abs(x)*1.5); // sagged in the middle
    const P=(i,j)=>{const a=-1+2*i/N,rr=Math.max(.4,rad(a)),th=j/S*6.2832,x=a*H;return[x,y+Math.sin(th)*rr*sq(a)+x*t-3*(1-a*a),Math.cos(th)*rr]};
    for(let i=0;i<=N;i++)for(let j=0;j<S;j++){const a=P(i,j),b=P(i,j+1);if(r.chance(.93))g.beam(...a,...b,.3,.3,RUST,col);if(i<N&&r.chance(.95)){const c=P(i+1,j);g.beam(...a,...c,j%2?.22:.36,j%2?.22:.36,RUST,col)}
        if(i<N){const n=Math.sin(i*1.7+j*.9+o.R)*.5+Math.sin(j*.63-i*.6)*.6;if(n+r.range(-.12,.12)>.34){const c=P(i+1,j),d=P(i+1,j+1),mx=(a[0]+b[0]+c[0]+d[0])/4,my=(a[1]+b[1]+c[1]+d[1])/4,mz=(a[2]+b[2]+c[2]+d[2])/4,A=Math.atan2(b[1]-a[1],b[2]-a[2]);
          g.box(mx,my,mz,Math.abs(c[0]-a[0])+.2,.08,hyp(b[1]-a[1],b[2]-a[2]),DARK,[.2,.19,.175].map(v=>v*(1-.55*Math.abs(Math.sin(i*.31)))*r.range(.9,1.1)),false,r.range(-.05,.05),-A+r.range(-.12,.12),0)}}}
    for(let i=0;i<8;i++){const a=-1+2*(i+.5)/8,rr=rad(a);g.solid(a*H,y+a*H*t-3*(1-a*a),0,H/4+.5,rr*1.72,rr*1.72,0,0,Math.atan(t));}
    g.box(4,y-R-3.6,0,14,2.6,3,DARK,[.12,.12,.12],true);
    for(const k of[-1,1])for(const b of[-1,1])g.cable(k*H*.6,y-R*.6,b*4,k*(e.hw-2),2,b*20,-1,.05,8);
    g.fire(-H*.35,y+R*.4,0,r.range(9,14),true);g.fire(H*.3,y-R*.3,4,r.range(5,9),false)}},

 airliner:{at:'mid',plan(r,e){const k=r.sign();return{hint:'climb',k,D:40,gap:{u:0,y:22+26,w:70,h:52},bb:[0,20],clearAll:true}},
  build(g,o,r,e){const k=o.k,a=k*.42;g.put('tail',k*3,2.6,0,a,1,1,1,null,0);
    const c=Math.cos(a),s=Math.sin(a),W=(x,z)=>[k*3+x*c+z*s,-x*s+z*c];let q=W(0,-8);g.solid(q[0],3,q[1],5.8,6.2,26,a);q=W(0,10);g.solid(q[0],12,q[1],.8,14,7,a,-.35);q=W(0,12);g.solid(q[0],6.2,q[1],20,.7,5,a);
    q=W(r.range(-22,-14),-26);g.beam(q[0],1.4,q[1],q[0]+17,5.5,q[1]+9,6,.7,STEEL,[.4,.41,.42],true);q=W(16,-34);g.cyl(q[0],0,q[1],1.6,4.4,DARK,[.2,.2,.21],true);
    for(let i=0;i<9;i++){g.put('rubbleB',r.range(-34,34),0,r.range(-30,30),r()*6,r.range(2,5),r.range(2,4),r.range(2,5))}
    for(let i=0;i<7;i++)g.put('scorch',r.range(-26,26),.05,r.range(-34,34),r()*6,r.range(9,22),1,r.range(9,22),null,.9);
    q=W(0,-23);g.fire(q[0],2,q[1],r.range(9,13),true);g.fire(k*-18,1,-20,r.range(5,8),false);g.fire(k*14,1,14,r.range(4,7),false)}}
};
export const CARCOL=[[.42,.43,.44],[.42,.43,.44],[.03,.03,.033],[.03,.03,.033],[.16,.165,.17],[.16,.165,.17],[.62,.62,.6],[.62,.62,.6],[.22,.02,.018],[.03,.06,.16],[.12,.1,.075],[.55,.33,.02],[.04,.09,.07]];
