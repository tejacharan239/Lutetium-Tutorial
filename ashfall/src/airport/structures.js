// Terminal, jet bridges, control tower, hangars, fuel farm, radar, fence.
import {L,noise3,fbm3} from './geo.js';
import {rng,clamp,lerp,smooth} from '../core/rng.js';
import {soot,burnt} from './aircraft.js';
import {conc,metal,rubble,scrap} from './clutter.js';
const PI=Math.PI,TAU=PI*2;
const truss=(b,p,q,h,n,w=.10)=>{const d=[(q[0]-p[0])/n,(q[1]-p[1])/n,(q[2]-p[2])/n],at=(i,y)=>[p[0]+d[0]*i,p[1]+d[1]*i+y,p[2]+d[2]*i];b.beam(p,q,w*1.4,w*1.4);b.beam(at(0,h),at(n,h),w*1.4,w*1.4);for(let i=0;i<n;i++){b.beam(at(i,i%2?h:0),at(i+1,i%2?0:h),w,w);if(i)b.beam(at(i,0),at(i,h),w*.7,w*.7)}};
/** Terminal: front glass faces +x at x=0, runs along z from 0 to -len, depth to -x. blast [{z,r,k}] in local z */
export function terminal(b,o){const D=56,bay=9,n=Math.round(o.len/bay),det=o.det,R=rng(o.seed||5),y1=5.4,y2=11.2,top=17.5;
  const hit=(x,z)=>{let h=0;for(const f of o.blast){const d=Math.hypot(z-f.z,(x+(f.x||0))*.55)/f.r;h=Math.max(h,(f.k||1)*Math.exp(-d*d*1.1))}return h};
  const roofY=(x,z)=>{const e=clamp(-x/D),base=top+Math.sin(e*PI)*3.2+(x>-1?0:0)+(1-e)*1.8,h=hit(x,z);return base-smooth(.22,.95,h)*(base-2.2)*(.72+.5*noise3(x*.09,z*.09,3))};
  for(let i=0;i<=n;i++){const z=-i*bay,h=hit(-3,z);// columns, front and middle
    metal(b,.42,.5);for(const x of[-2.2,-20,-38]){const H=hit(x,z),ry=roofY(x,z)-1.0;if(H>.72&&R()<.6){conc(b,.8);b.box(x,0,z,.8,R.range(1,4),.8);continue}b.mat(L.CONC,.8).col(.36,.355,.34);b.push().at(x,0,z,0,0,(R()-.5)*H*.5);b.cyl(0,0,0,.42,.36,Math.max(2,ry),{n:det>.6?12:7,cap:0});b.pop()}
    b.mat(L.PANEL,.5,.3).col(.40,.41,.42);if(det>.5||i%(det>.4?2:4)===0){const seg=det>.4?6:3;for(let k=0;k<seg;k++){const xa=2.5-k*D/seg,xb=xa-D/seg;if(hit((xa+xb)/2,z)>.8&&R()<.6)continue;truss(b,[xa,roofY(xa,z)-1.7,z],[xb,roofY(xb,z)-1.7,z],1.3,det>.6?4:2,.11)}}}
  // slabs of the two upper floors, broken back near the blasts
  for(const[y,x0,x1]of[[y1,-3,-D],[y2,-16,-D]])b.mat(L.CONC,.85).col(.30,.29,.27).sheet(n*2,6,(i,j,u,v)=>{const z=-u*n*bay,x=lerp(x0,x1,v),h=hit(x,z);return[x+smooth(.4,.7,h)*-3*noise3(z*.4,j,3),y-smooth(.45,.8,h)*(y-1.5)*noise3(x*.2,z*.2,8),z,x,z]},(i,j)=>hit(lerp(x0,x1,(j+.5)/6),-(i+.5)*bay/2)>.78);
  b.mat(L.CONC,.85).col(.16);for(const y of[y1,y2])for(let i=0;i<n;i++){const x=y===y1?-3:-16;if(hit(x,-(i+.5)*bay)<.5)b.box(x,y-.75,-(i+.5)*bay,.35,.75,bay)}
  // roof skin: standing seam, torn away around the hits, strips hanging
  b.mat(L.CORR,.55,.25).col(.36,.37,.375);b.sheet(n*(det>.5?3:1),det>.5?10:7,(i,j,u,v)=>{const z=-u*n*bay,x=lerp(4.5,-D-1,v),nn=(noise3(x*.35,z*.35,1)-.5)*hit(x,z)*2.4;return[x,roofY(x,z)+nn+.12,z,z,x,1,1-.75*smooth(.3,.7,hit(x,z)+(noise3(x*.3,z*.3,6)-.5)*.5)]},(i,j)=>{const z=-(i+.5)/(det>.5?3:1)*bay,x=lerp(4.5,-D-1,(j+.5)/(det>.5?10:7));return hit(x,z)+(noise3(x*.5,z*.5,9)-.5)*.75>.55},true);
  b.mat(L.PANEL,.5,.1).col(.45,.46,.46);for(let i=0;i<n;i++){const z=-(i+.5)*bay;if(hit(3,z)<.42)b.box(4.6,roofY(4.5,z)-.55,z,.25,1.1,bay)}
  // curtain wall: 6 x 1.5 m panes per bay, 5 rows of 3 m; frame first, then what glass is left
  const rows=5,ph=3.05,cols=det>.6?6:det>.4?3:2,pw=bay/cols;for(let i=0;i<n;i++)for(let c=0;c<cols;c++){const z=-(i*bay+(c+.5)*pw),h=hit(0,z),H=Math.min(rows*ph,roofY(0,z)-1.2);if(H<3)continue;const lean=smooth(.3,.7,h)*.35*(R()-.3);
    metal(b,.16,.5);if(!(h>.55&&R()<.5))b.beam([0,0,z+pw/2],[lean*H,H,z+pw/2],.08,.18);for(let r=0;r<rows;r++){const y=r*ph;if(y+ph>H+1)break;if(h<.6&&(det>.5||r%2===0))b.box(lean*y,y,z,.14,.09,pw);const g=R(),br=h*1.5+(o.shock||.28)+(noise3(z*.06,r*.6,4)-.5)*1.1;
      if(g>br){b.mat(L.GLASS,.07).col(.024,.032,.036);const t=(R()-.5)*.012;b.quad([.05+lean*y+t,y+.1,z+pw/2-.04],[.05+lean*y-t,y+.1,z-pw/2+.04],[.05+lean*(y+ph)-t,y+ph,z-pw/2+.04],[.05+lean*(y+ph)+t,y+ph,z+pw/2-.04])}
      else if(g>br-.10&&det>.6){// shard left in the frame, or a pane swinging from one corner
        b.mat(L.GLASS,.12).col(.03,.038,.04);const v0=b.v;b.need(3,3);const a=R()<.5?1:-1;b.vert(.05,y+.1,z+a*pw/2,1,0,0,0,0);b.vert(.05,y+.1+ph*R.range(.4,1),z+a*pw/2,1,0,0,0,2);b.vert(.05,y+.1,z+a*pw/2-a*pw*R.range(.3,1),1,0,0,1,0);b.tri(v0,v0+1,v0+2)}
      else if(g>br-.15&&r>1){metal(b,.2);b.push().at(.3,y+ph,z,0,0,R.range(-.5,.6));b.box(0,-ph,0,.06,ph,pw*.9);b.pop()}}}
  // inside: back wall, counters, hanging ceiling, dark signs
  b.mat(L.CONC,.9).col(.15,.145,.135);b.sheet(n,2,(i,j,u,v)=>[-D+.5,v*(roofY(-D,-u*n*bay)-1),-u*n*bay,u*n*bay,v*16],(i,j)=>hit(-D,-(i+.5)*bay)>.75);
  for(const z of[0,-n*bay]){b.mat(L.CONC,.88).col(.30,.29,.27);b.sheet(8,1,(i,j,u,v)=>[-u*D,v*(roofY(-u*D,z)-.6),z,u*D,v*16])}
  if(det>.5)for(let i=0;i<n*1.6;i++){const z=-R()*n*bay,x=-R.range(5,30);if(hit(x,z)>.8)continue;const t=R();if(t<.4){b.mat(L.PANEL,.6).col(.20,.21,.22);b.box(x,0,z,1,1.1,R.range(2,6))}else if(t<.75){metal(b,.12);b.box(x,.4,z,.8,.08,3);b.box(x-.3,.45,z,.06,.5,3)}else{b.mat(L.PANEL,.7).col(.32);b.push().at(x,y1-R.range(.6,2.5),z,0,R.range(-.5,.5),R.range(-.5,.5));b.box(0,0,0,2.4,.04,2.4);b.pop()}}
  // letters on the roof edge, some missing
  if(o.sign){b.mat(L.PANEL,.5,.1).col(.42,.43,.44);let z=o.sign.z;const G={C:'0111210101222',I:0};for(const w of o.sign.w){for(const s of w){const p=s.map(([y,zz])=>[5.1,roofY(4.5,z)+.6+y*2.8,z-zz*1.9]);for(let k=1;k<p.length;k++)b.beam(p[k-1],p[k],.35,.42)}z-=2.9}}
  for(const f of o.blast)for(const[dx,dz,k]of[[0,0,1],[-7,.32,.7],[5,-.3,.6]])rubble(b,2+dx-(f.x||0)*.5,f.z+dz*f.r,f.r*.30*k,2.3*k*(f.k||1),(f.z+dz*9)|0,{n:det>.5?80:22,e:.8});return{roofY,hit}}

/** jet bridge from the terminal (x=0) out to +x. o {len,drop,burn} */
export function jetBridge(b,o={}){const l=o.len||26,y=o.y||4.6,pit=o.drop?-Math.asin(clamp((y-.6)/l)):-.04;const paint=()=>o.burn?burnt(b,1.2):b.mat(L.PANEL,.5,.05).col(.42,.43,.43);paint();b.cyl(0,y-.5,0,2.1,2.1,3.4,{n:14});conc(b);b.cyl(0,0,0,.7,.7,y-.4,{n:12,cap:0});b.push().at(1,y,0,0,0,pit);let x=0;for(const[w,h,s]of[[2.5,2.7,.42],[2.75,2.95,.36],[3.0,3.2,.30]]){paint();const L0=l*s;const mk=b.mark();b.box(x+L0/2,-.1,0,L0,.25,w);b.box(x+L0/2,h-.1,0,L0,.2,w);for(const e of[-1,1]){b.box(x+L0/2,0,e*w/2,L0,.95,.08);if(!o.burn){b.mat(L.GLASS,.1).col(.02,.025,.03);b.box(x+L0/2,.95,e*w/2,L0,1.15,.05);paint()}b.box(x+L0/2,2.1,e*w/2,L0,h-2.1,.08);for(let k=0;k<=L0;k+=1.6)b.box(x+k,0,e*(w/2+.03),.09,h,.07)}x+=L0*.93}
  paint();b.cyl(x+1.2,-.2,0,2.0,2.0,3.4,{n:14});b.mat(L.CLOTH,.9).col(.02);b.box(x+3,-.1,0,1.2,3.3,3.3,{b:.2});b.pop();if(!o.drop){metal(b,.35);const X=l*.72;for(const s of[-1,1])b.beam([X,0.4,s*1.7],[X,y-.2,s*1.7],.25,.25);b.box(X,.45,0,.8,.35,3.8);b.mat(L.CLOTH,.9).col(.02);for(const s of[-1,1]){b.push().at(X,.5,s*1.5,0,PI/2);b.cyl(0,-.2,0,.5,.5,.4,{n:12});b.pop()}}}

/** control tower 46 m; returns cab height. Bite taken from the shaft, some panes left. */
export function tower(b,o={}){const H=38,n=20,det=o.det,R=rng(9);b.mat(L.CONC,.84).col(.37,.36,.335);const bite=(a,y)=>{let d=Math.abs(a-(o.a??2.2));if(d>PI)d=TAU-d;return Math.exp(-((d/.62)**2)-(((y-24.5)/3.6)**2))+(noise3(Math.cos(a)*3,y*.5,3)-.5)*.5};
  b.sheet(24,n,(i,j,u,v)=>{const a=v*TAU,y=u*H,r=3.1+.5*Math.exp(-y*.25)+(y>H-3?(y-H+3)*.35:0),s=1-.55*smooth(.2,.6,bite(a,y));return[Math.sin(a)*r,y,Math.cos(a)*r,a*3.1,y,1,s]},(i,j)=>bite((j+.5)/n*TAU,(i+.5)/24*H)>.52,true,true);
  // floors and bars inside the hole
  for(let y=4;y<H;y+=4){conc(b,.6);b.cyl(0,y,0,2.9,2.9,.25,{n:12})}b.mat(L.RUST,.8,.2).col(.12,.08,.055);for(let i=0;i<34;i++){const a=(o.a??2.2)+R.range(-.8,.8),y=R.range(20,29);b.beam([Math.sin(a)*3,y,Math.cos(a)*3],[Math.sin(a+R.range(-.1,.1))*R.range(2.6,4),y+R.range(-1.8,1.2),Math.cos(a)*R.range(2.7,4)],.035,.035)}
  conc(b,.95);b.cyl(0,H,0,4.3,6.2,1.5,{n:16});b.cyl(0,H+1.5,0,6.3,6.3,.9,{n:16});metal(b,.3);for(const h of[2.9,3.4])for(let i=0;i<16;i++){const a=i/16*TAU,c=(i+1)/16*TAU;if(noise3(i,h,2)<.25)continue;b.beam([Math.sin(a)*6.2,H+h,Math.cos(a)*6.2],[Math.sin(c)*6.2,H+h,Math.cos(c)*6.2],.05,.05)}
  // cab
  const y=H+2.4,m=12;for(let i=0;i<m;i++){const a=i/m*TAU,c=(i+1)/m*TAU,p=(t,r,h)=>[Math.sin(t)*r,y+h,Math.cos(t)*r];b.mat(L.PANEL,.5,.2).col(.33,.34,.34);b.beam(p(a,4.3,0),p(a,5.0,3.6),.16,.2);b.quad(p(c,4.32,0),p(a,4.32,0),p(a,4.5,1.0),p(c,4.5,1.0));b.quad(p(c,5.0,3.4),p(a,5.0,3.4),p(a,5.1,4.0),p(c,5.1,4.0));if(noise3(i*2.3,1,7)>.42){b.mat(L.GLASS,.06).col(.02,.027,.03);b.quad(p(c,4.5,1.0),p(a,4.5,1.0),p(a,4.97,3.4),p(c,4.97,3.4))}}
  b.mat(L.PANEL,.6).col(.10);b.cyl(0,y,0,4.2,4.2,.1,{n:12});for(let i=0;i<5;i++){const a=i*1.1+.3;b.box(Math.sin(a)*2.9,y,Math.cos(a)*2.9,1.8,1.1,.8,{ry:a})}b.mat(L.PANEL,.3,0,.75).col(.9,.62,.32);b.box(.6,y+3.35,-.4,.12,.08,2.4,{rz:.3});b.box(-1.8,y+3.6,.8,2.4,.06,.12);
  b.mat(L.PANEL,.6,.1).col(.30);b.cyl(0,y+4,0,5.5,5.2,.5,{n:16});metal(b,.3);for(let i=0;i<7;i++){const a=i*2.4;b.beam([Math.sin(a)*3,y+4.5,Math.cos(a)*3],[Math.sin(a)*3+R.range(-.6,.6),y+R.range(6.5,10),Math.cos(a)*3+R.range(-.6,.6)],.05,.05)}b.cyl(1,y+4.5,1,.05,.05,6,{n:5});b.cyl(-1.5,y+4.5,-.5,1.1,1.1,.5,{n:14});
  conc(b,.8);b.box(9,0,3,13,5.2,20,{b:.05});soot(b);for(let i=0;i<6;i++)b.box(2.45,1.4,-4.5+i*3,.06,1.7,1.9);return y+3}

/** arched hangar, door towards -x at x=0, along z +-w/2, depth to +x */
export function hangar(b,o={}){const w=o.w||58,d=o.d||50,h=o.h||17,e=8.5,det=o.det,n=det>.4?16:12,m=10,hit=(x,z)=>{let k=0;for(const f of o.blast||[])k=Math.max(k,(f.k||1)*Math.exp(-(((x-f.x)/f.r)**2)-(((z-f.z)/f.r)**2)));return k},Y=t=>e+(h-e)*Math.sin(t*PI)**.75,P=(x,t)=>{const z=(t-.5)*w,k=hit(x,z);return[x,Y(t)-smooth(.35,1,k)*(Y(t)-3)*(.6+.6*noise3(x*.12,z*.12,2)),z]};
  const cl=o.c||[.27,.30,.31];b.mat(L.CORR,.6,.25).col(...cl);b.sheet(m,n,(i,j,u,v)=>{const p=P(u*d,v);const nn=(noise3(p[0]*.4,p[2]*.4,5)-.5)*hit(p[0],p[2])*2;return[p[0],p[1]+nn,p[2],p[0],v*w,1,1-.8*smooth(.3,.7,hit(p[0],p[2]))]},(i,j)=>hit((i+.5)/m*d,((j+.5)/n-.5)*w)+(noise3(i*.9,j*.9,o.seed||1)-.5)*.6>.52,true);
  for(let i=0;i<=m;i+=det>.5?1:det>.4?2:5){metal(b,.20,.6);let p=null;for(let j=0;j<=n;j++){const q=P(i/m*d,j/n),lo=[q[0],q[1]-1.4,q[2]*.97];if(p){b.beam(p.q,q,.14,.14);b.beam(p.lo,lo,.12,.12);b.beam(j%2?p.q:p.lo,j%2?lo:q,.08,.08)}p={q,lo}}for(const s of[-1,1])b.box(i/m*d,0,s*(w/2-.3),.4,e,.5)}
  b.mat(L.CORR,.6,.2).col(...cl);for(const s of[-1,1]){b.sheet(m,2,(i,j,u,v)=>[u*d,v*e,s*w/2,u*d,v*e],(i,j)=>hit(i/m*d,s*w/2)>.4);}
  b.sheet(n,3,(i,j,u,v)=>[d,v*Y(u),(u-.5)*w,(u-.5)*w,v*Y(u)],(i,j)=>hit(d,((i+.5)/n-.5)*w)>.5);b.mat(L.CORR,.6,.2).col(cl[0]*.9,cl[1]*.9,cl[2]*.9);b.sheet(n,2,(i,j,u,v)=>{const y=Y(u);return[0,lerp(Math.min(y,e+1),y,v),(u-.5)*w,(u-.5)*w,v*8]});
  // sliding door leaves pushed aside, one off its rail
  const dl=w/6,D=o.doors||[0,.35,5.0,5.6];for(const k of D){const z=-w/2+dl*(k+.5);b.push().at(-.4-(k%1)*.8,0,z,0,0,k===o.fall?.22:0);b.mat(L.CORR,.6,.2).col(cl[0]*1.15,cl[1]*1.1,cl[2]*1.05);b.box(0,.05,0,.18,e+.9,dl);metal(b,.2);for(const s of[-1,1])b.box(-.02,.05,s*dl*.48,.28,e+.9,.15);b.pop()}
  b.mat(L.CONC,.8).col(.23,.225,.21);b.box(d/2,-.02,0,d,.05,w);
  if(o.lit){b.mat(L.PANEL,.3,0,.8).col(1,.80,.52);for(const x of[8,24,40])for(const z of[-14,4,18])if(noise3(x,z,1)>.35)b.box(x,h-4.2,z,.5,.12,1.4)}
  if(o.blast)for(const f of o.blast)rubble(b,f.x,f.z,f.r*.75,2.6,f.r|0,{n:det>.5?70:24});return b}

/** storage tank; k buckles a burnt shell inwards */
export function tank(b,r,h,o={}){const n=32,k=o.k||0,mk=(a,y)=>{const e=k*smooth(.25,1,y/h);return{r:r*(1-e*.35*Math.max(0,noise3(Math.cos(a)*2.3+3,Math.sin(a)*2.3,o.seed||1)*2-.7)),y:y*(1-e*.5*noise3(Math.cos(a)*1.7,Math.sin(a)*1.7+5,o.seed||1))}};
  b.mat(L.PANEL,.5,.05).col(.46,.455,.43);b.sheet(8,n,(i,j,u,v)=>{const a=v*TAU,q=mk(a,u*h),s=k?1-.9*smooth(.15,.7,u+(noise3(Math.cos(a)*3,Math.sin(a)*3,2)-.5)*.6):1;return[Math.sin(a)*q.r,q.y,Math.cos(a)*q.r,a*r,q.y,1,s]},null,true,true);if(!k){b.col(.42);b.cyl(0,h,0,r,.3,r*.12,{n,cap:0})}else{soot(b);b.cyl(0,h*.25,0,r*.93,r*.93,.1,{n})}
  metal(b,.35);const st=22;for(let i=0;i<st;i++){const a=i/st*1.7,c=(i+1)/st*1.7,q=[Math.sin(a)*(r+.6),h*i/st,Math.cos(a)*(r+.6)],p=[Math.sin(c)*(r+.6),h*(i+1)/st,Math.cos(c)*(r+.6)];b.beam(q,p,.8,.08);b.beam([q[0],q[1]+1,q[2]],[p[0],p[1]+1,p[2]],.05,.05)}for(let i=0;i<n&&!k;i++){const a=i/n*TAU,c=(i+1)/n*TAU;b.beam([Math.sin(a)*r,h+1,Math.cos(a)*r],[Math.sin(c)*r,h+1,Math.cos(c)*r],.05,.05)}}
export function berm(b,x0,x1,z0,z1,h=1.6){conc(b,.8);b.box((x0+x1)/2,0,z0,x1-x0,h,.4);b.box((x0+x1)/2,0,z1,x1-x0,h,.4);b.box(x0,0,(z0+z1)/2,.4,h,z1-z0);b.box(x1,0,(z0+z1)/2,.4,h,z1-z0)}
export function radar(b){metal(b,.3,.6);const h=16;for(const[x,z]of[[-2,-2],[2,-2],[2,2],[-2,2]])b.beam([x*1.5,0,z*1.5],[x,h,z],.18,.18);for(let i=0;i<5;i++){const s=1.5-i*.1,y=i*h/5,t=s-.1,Y=y+h/5;for(const[a,c]of[[[-2,-2],[2,-2]],[[2,-2],[2,2]],[[2,2],[-2,2]],[[-2,2],[-2,-2]]]){b.beam([a[0]*s,y,a[1]*s],[c[0]*t,Y,c[1]*t],.08,.08);b.beam([c[0]*s,y,c[1]*s],[a[0]*t,Y,a[1]*t],.08,.08);b.beam([a[0]*t,Y,a[1]*t],[c[0]*t,Y,c[1]*t],.10,.10)}}b.mat(L.PANEL,.6).col(.3);b.box(0,h,0,5.4,.3,5.4);b.box(0,h+.3,0,2.2,1.8,2.2);b.push().at(0,h+4,0,.7,0,.12);metal(b,.35);b.sheet(12,8,(i,j,u,v)=>{const x=(u-.5)*10,y=(v-.5)*4.2*Math.sqrt(1-(u-.5)**2*3);return[x,y,-(x*x+y*y)*.05,x,y]},(i,j)=>noise3(i*.8,j*.8,3)>.70);for(let i=0;i<6;i++)b.beam([-4+i*1.6,-1.7,-.8],[0,-2,1.2],.06,.06);b.beam([0,-2,0],[0,-.2,-4.2],.10,.10);b.box(0,-.4,-4.3,.6,.5,.5);b.pop()}
/** fence posts, wires, outriggers along a line; gaps knocked flat */
export function fence(b,pts,step,sd,keep){const R=rng(sd);metal(b,.24,.6);for(let i=1;i<pts.length;i++){const[a,c]=[pts[i-1],pts[i]],l=Math.hypot(c[0]-a[0],c[1]-a[1]),n=Math.round(l/step);let p=null;for(let k=0;k<=n;k++){const x=lerp(a[0],c[0],k/n),z=lerp(a[1],c[1],k/n);if(keep&&!keep(x,z)||noise3(x*.03,z*.03,sd)>.74){p=null;continue}const t=noise3(x*.08,z*.08,sd+3)>.68?R.range(-.5,.5):R.range(-.03,.03),q=[x+t*2.2,2.3*Math.cos(t),z+t],o=[q[0]+.25,q[1]+.35,q[2]+.25];b.beam([x,0,z],q,.06,.06);if(step<6)b.beam(q,o,.04,.04);if(p){b.beam(p.q,q,.04,.04);if(step<6){b.beam(p.o,o,.015,.015);b.beam([p.x,1.1,p.z],[x,1.1,z],.015,.015)}}p={x,z,q,o}}}}
