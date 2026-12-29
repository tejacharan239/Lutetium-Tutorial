// Aircraft: lofted fuselages with burnt-through skin, frames, floors; wings, engines, tails; fighters.
import {L,noise3,fbm3} from './geo.js';
import {clamp,lerp,smooth,rng} from '../core/rng.js';
const PI=Math.PI,TAU=PI*2;
export const burnt=(b,k=1)=>b.mat(L.RUST,.92,.0).col(.085*k,.062*k,.050*k);
export const soot=b=>b.mat(L.RUST,.95).col(.030,.028,.027);
const steel=(b,k=1)=>b.mat(L.PANEL,.5,.7).col(.30*k,.30*k,.30*k);

/** Fuselage profile: radius and centre height at t (0 nose, 1 tail) */
function prof(p,t){const r=p.r;let R=r,y=0;if(t<p.nl){const k=t/p.nl;R=r*Math.pow(1-(1-k)**2.1,.56);y=-((1-k)**1.6)*r*.34}else if(t>p.tl){const k=(t-p.tl)/(1-p.tl);R=r*(1-(1-p.te)*Math.pow(k,1.25));y=(r-R)*p.up}return[Math.max(R,.03),y]}

/** p {len,r,seed,from,to,burn:[{t,a,s,w}],top,belly,band:{c,v0,v1},crush,det,floor,ribs}  a: angle from crown. Axis y=0, nose at -len/2. */
export function fuselage(b,o){const p={nl:.13,tl:.66,te:.10,up:.82,from:0,to:1,burn:[],det:1,seed:1,top:[.62,.62,.61],belly:[.33,.34,.35],...o},{len,r}=p,z=t=>(t-.5)*len;
  const nu=Math.max(6,Math.round((p.to-p.from)*len/(.62/p.det))),nv=p.det>.7?30:20,M=b.mark();
  const heat=(t,a)=>{let h=0;for(const f of p.burn){const dt=(t-f.t)/f.s;let da=Math.abs(a-(f.a||0));if(da>PI)da=TAU-da;h=Math.max(h,(f.k??1)*Math.exp(-dt*dt*1.4-(da/(f.w||1.3))**2))}return h};
  const N=(t,a,f)=>fbm3(z(t)*f+p.seed*9,Math.cos(a)*r*f,Math.sin(a)*r*f);
  const cut=(i,j)=>{const t=lerp(p.from,p.to,(i+.5)/nu),a=((j+.5)/nv*TAU+PI)%TAU,h=heat(t,a);const e=p.jag?Math.min(p.from>0?i:99,p.to<1?nu-1-i:99):99;return h*.75+N(t,a,.8)*.62>.86||e<3&&N(t,a,1.4)>.36+e*.09};
  const top=p.top,be=p.belly;
  b.mat(L.SKIN,.42,.0);const f=(i,j,u,v)=>{const t=lerp(p.from,p.to,u),a=v*TAU+PI,[R,yc]=prof(p,t),h=heat(t,a);// a: 0 crown, PI belly
    const n=N(t,a,.8);let q=R*(1-.05*clamp(h*n*2)-(p.crush?p.crush(t,a)*.5:0));let y=yc+Math.cos(a)*q;const w=1-Math.abs(v*2-1); // 0 belly .. 1 crown
    y-=clamp((h-.45)*2)*n*.5*Math.max(0,Math.cos(a));
    const s=clamp(h*1.25+(n-.5)*.9),so=smooth(.22,.55,s),ash=smooth(.62,.8,s)*.5;let c=w<.36?be:top;if(p.band&&w>p.band.v0&&w<p.band.v1)c=p.band.c;const k=1-.93*so;
    const m=[c[0]*k+ash*.13,c[1]*k+ash*.12,c[2]*k+ash*.11];col[i*(nv+1)+j]=m;return[Math.sin(a)*q,y,z(t),z(t),w,lerp(.45,1,smooth(-1.1,-.3,Math.cos(a)*-1)*0+1),1]};
  const col=[];b.sheet(nu,nv,f,cut,false,true);
  for(let i=0,k=M.v;k<b.v;i++,k++){const c=col[i];for(let e=0;e<3;e++)b.C[k*4+e]=255*Math.sqrt(clamp(c[e]));const s=c[0]/top[0];if(s<.4){b.A[k*4+1]=225}}
  // frames and stringers where the skin is gone, floor and burnt seats
  if(p.ribs!==false){soot(b);b.col(.07,.055,.045);const st=p.det>.7?1:2;for(let i=0;i<=nu;i+=st){const t=lerp(p.from,p.to,i/nu);let on=0;for(let j=0;j<nv;j++)if(cut(Math.min(i,nu-1),j)||cut(Math.max(0,i-1),j))on++;if(on<2)continue;const[R,yc]=prof(p,t);if(R<r*.35)continue;let prev=null;
      for(let j=0;j<=nv;j++){const a=j/nv*TAU,h=heat(t,a),bend=h>.8?(noise3(i*3.1,j*.5,p.seed)-.35)*.9*Math.max(0,Math.cos(a)):0,q=R*.965-bend*.6,P=[Math.sin(a)*q,yc+Math.cos(a)*q-bend,z(t)+bend*.5];if(prev&&(cut(Math.min(i,nu-1),j%nv)||cut(Math.max(0,i-1),j%nv)||cut(Math.min(i,nu-1),(j+nv-1)%nv))&&noise3(i*7.7,j*.9,p.seed+5)<.9)b.beam(prev,P,.05,.13);prev=P}}
    for(let j=0;j<nv;j+=2){const a=(j/nv*TAU+PI)%TAU;let s0=null;for(let i=0;i<=nu;i+=2){const c=i<nu&&cut(i,j)&&noise3(i*.7,j*3.3,p.seed+9)<.72,t=lerp(p.from,p.to,i/nu),[R,yc]=prof(p,t),P=[Math.sin(a)*R*.955,yc+Math.cos(a)*R*.955,z(t)];if(s0)b.beam(s0,P,.035,.05);s0=c?P:null}}}
  if(p.floor!==false){const t0=Math.max(p.from,.1),t1=Math.min(p.to,.8);if(t1>t0){soot(b);b.box(0,-r*.28,(z(t0)+z(t1))/2,r*1.86,.08,z(t1)-z(t0));if(p.det>.6){const R=rng(p.seed*77+3);for(let zz=z(t0)+4;zz<z(t1)-1;zz+=.82){if(R()<.25)continue;for(const s of[-1,1]){b.box(s*r*.5,-r*.28+.08,zz,r*.62,.42,.42,{ry:R.range(-.05,.05)});b.box(s*r*.5,-r*.28+.45,zz+.2,r*.62,.6*R.range(.5,1),.07,{rx:R.range(-.25,.15)})}}}}
    for(const e of[p.from>0?p.from:0,p.to<1?p.to:0])if(e&&p.jag){const[R,yc]=prof(p,e),R2=rng(p.seed+e*100);steel(b,.5);for(let k=0;k<(p.det>.6?40:16);k++){const a=R2()*TAU,q=R*R2.range(.8,.99),s=e===p.to?1:-1,l=R2.range(.3,1.5);b.beam([Math.sin(a)*q,yc+Math.cos(a)*q,z(e)],[Math.sin(a)*q+R2.range(-.5,.5),yc+Math.cos(a)*q+R2.range(-.7,.3),z(e)+s*l],R2.range(.02,.09),.02)}}}
  return{z:t=>z(t),prof:t=>prof(p,t)}}

/** Wing or tail surface. root (x,y,z) leading edge; span along +x (or -x with s=-1; vertical when up). o {span,cr,ct,sweep(z at tip),dih,th,from,to,c,le} */
export function wing(b,x,y,z,s,o){const n=o.det>.7?12:7,m=10,f0=o.from||0,f1=o.to??1,mk=b.mark();const pr=[[1,0],[.7,.045],[.35,.066],[.12,.052],[.02,.022],[0,0],[.02,-.018],[.12,-.036],[.35,-.044],[.7,-.026],[1,0]];
  const at=(k,q)=>{const c=lerp(o.cr,o.ct,k)*(o.kink&&k<o.kink?lerp(o.kc||1.25,1,k/o.kink):1),zz=z+o.sweep*k+q[0]*c,tt=q[1]*c*(o.th||1),sp=k*o.span;return o.up?[x+tt,y+sp,zz]:[x+s*sp,y+(o.dih||0)*sp+(o.bend||0)*k*k*o.span+tt,zz]};
  b.sheet(n,m,(i,j,u)=>{const k=lerp(f0,f1,u),jag=(u===1&&f1<1||u===0&&f0>0)?(noise3(j*1.9,o.seed||1,2)-.5)*.07:0,P=at(k+jag,pr[j]);return[P[0],P[1],P[2],k*o.span,pr[j][0]*lerp(o.cr,o.ct,k),1,j>5?.72:1]},null,(s<0)!==!!o.up);
  const cap=k=>{b.need(m+1,m*3);const v0=b.v;for(let j=0;j<=m;j++){const P=at(k,pr[j]);b.vert(P[0],P[1],P[2],o.up?0:(k>.5?s:-s),o.up?1:0,0,pr[j][0]*2,pr[j][1]*2,.5,.35)}for(let j=1;j<m-1;j++)b.tri(v0,v0+j,v0+j+1)};cap(f1);if(f0>0)cap(f0);
  if(o.flaps&&!o.up){const c=b.c.slice();b.col(c[0]*.55,c[1]*.55,c[2]*.55);for(const[k0,k1]of[[.12,.36],[.38,.68]]){if(k1>f1||k0<f0)continue;const A=at(k0,[.93,0]),B=at(k1,[.93,0]),C=at(k1,[1.13,-.09]),D=at(k0,[1.12,-.09]);b.quad(A,B,C,D);}b.col(...c)}
  return{at:(k,f=.4,h=0)=>at(k,[f,h])}}

/** Turbofan nacelle, axis along z, intake at -z. o {r,l,c,burn,open} origin at centre */
export function turbofan(b,o){const{r,l}=o,n=o.det>.7?24:14,c=o.c||[.5,.5,.5],sh=[[-.5,.90],[-.47,.98],[-.36,1.04],[-.1,1.06],[.2,.98],[.42,.82]],M=b.mark();
  if(o.burn)burnt(b,1.2);else b.mat(L.PANEL,.35,.25).col(...c);
  b.sheet(sh.length-1,n,(i,j,u,v)=>{const a=v*TAU,q=sh[i][1]*r;return[Math.sin(a)*q,Math.cos(a)*q,sh[i][0]*l,a*r,sh[i][0]*l,1,i===0?1.25:1]},o.burn?(i,j)=>noise3(i*1.3,j*.7,o.seed||1)>.72:null,false,true);
  if(!o.burn)b.mat(L.PANEL,.22,.95).col(.62);b.sheet(3,n,(i,j,u,v)=>{const a=v*TAU,q=[.90,.86,.84,.84][i]*r;return[Math.sin(a)*q,Math.cos(a)*q,(-.5+u*.28)*l,a*r,u,1-u*.6,1-u*.5]},null,true,true);
  soot(b).col(.05,.05,.055);b.cyl(0,0,0,.01,.01,.01,{n:3});b.push().at(0,0,-.24*l,0,PI/2);b.cyl(0,-.02,0,r*.84,r*.84,.02,{n,cap:3});b.pop();
  const bl=o.det>.7?22:12;b.mat(L.PANEL,.35,.8).col(.17);for(let i=0;i<bl;i++){const a=i/bl*TAU,e=a+.16;b.quad([Math.sin(a)*r*.25,Math.cos(a)*r*.25,-.27*l],[Math.sin(a)*r*.82,Math.cos(a)*r*.82,-.30*l],[Math.sin(e+.03)*r*.82,Math.cos(e+.03)*r*.82,-.255*l],[Math.sin(e+.1)*r*.25,Math.cos(e+.1)*r*.25,-.25*l])}
  b.col(.10).push().at(0,0,-.24*l,0,-PI/2);b.cyl(0,0,0,r*.27,r*.02,r*.5,{n:12,cap:0});b.pop();
  b.mat(L.PANEL,.5,.8).col(.16,.14,.12).push().at(0,0,.18*l,0,PI/2);b.cyl(0,0,0,r*.72,r*.42,l*.42,{n:14,cap:2});b.cyl(0,l*.42,0,r*.3,r*.05,l*.22,{n:12,cap:0});b.pop();return M}

export function wheel(b,x,y,z,r,w,flat){b.push().at(x,y,z,0,0,PI/2);b.mat(L.CLOTH,.9).col(flat?.05:.022,flat?.035:.022,flat?.03:.023);b.cyl(0,-w/2,0,r,r,w,{n:14});b.mat(L.PANEL,.5,.5).col(flat?.09:.22);b.cyl(0,-w/2-.01,0,r*.55,r*.55,w+.02,{n:10});b.pop()}

/** Narrow-body airliner in one or two pieces. Axis height is the caller's: origin on the fuselage axis. */
export function airliner(b,o){const p={len:38,r:2.02,seed:1,det:1,parts:[0,1],burn:[],wings:[1,1],engines:[1,1],tail:true,top:[.62,.62,.61],tailc:[.05,.10,.24],...o};const F=fuselage(b,{...p,from:p.parts[0],to:p.parts[1],jag:p.parts[0]>0||p.parts[1]<1}),z=F.z,r=p.r,has=t=>t>=p.parts[0]&&t<=p.parts[1];
  if(has(.03)){ // cockpit glazing
    b.mat(L.GLASS,.08).col(.018,.022,.026);const t=.052,[R,y]=F.prof(t);for(let i=-3;i<3;i++){const a0=i*.36+.02,a1=(i+1)*.36-.02;const q=(a,t2,h)=>{const[Q,Y]=F.prof(t2);const e=1.012;return[Math.sin(a)*Q*e,Y+Math.cos(a*.62+.55*0)*Q*e*h,z(t2)]};b.quad(q(a0,.036,.80),q(a1,.036,.80),q(a1,.063,.96),q(a0,.063,.96))}}
  if(p.nosegear&&has(.13)){b.mat(L.PANEL,.4,.8).col(.4);b.beam([0,-r*.8,z(.13)],[0,-r-1.5,z(.13)],.09,.09,{n:8});wheel(b,-.25,-r-1.55,z(.13),.42,.25);wheel(b,.25,-r-1.55,z(.13),.42,.25)}
  if(has(.43)){const cw=p.top;for(const s of[-1,1]){const w=p.wings[s<0?0:1];if(!w)continue;const W=typeof w==='object'?w:{};b.mat(L.PANEL,.42,.15).col(.36,.37,.38);
      const g=wing(b,s*r*.55,-r*.52,z(.33),s,{span:p.span||16.5,cr:p.len*.165,ct:p.len*.042,sweep:p.len*.21,dih:.085,det:p.det,seed:p.seed+s,flaps:1,...W});p.wingAt=g;
      const e=p.engines[s<0?0:1];if(e){const q=g.at(.33,.0);b.push().at(q[0],q[1]-1.55,q[2]-.6);turbofan(b,{r:1.12,l:4.2,c:p.tailc,det:p.det,seed:p.seed+s*2,burn:e===2});b.pop();b.mat(L.PANEL,.5,.2).col(.4);b.beam([q[0],q[1]-.75,q[2]-.4],[q[0],q[1]-.05,q[2]+2.6],.28,.6)}
      if(p.gear){b.mat(L.PANEL,.4,.8).col(.35);const y=-r*.52-2.6;b.beam([s*3.4,-r*.6,z(.5)],[s*3.6,y+.2,z(.5)],.13,.13,{n:8});wheel(b,s*3.6-.35,y,z(.5),.56,.4);wheel(b,s*3.6+.35,y,z(.5),.56,.4)}}
    b.mat(L.PANEL,.5).col(cw[0]*.75,cw[1]*.75,cw[2]*.76);b.sheet(8,8,(i,j,u,v)=>{const a=(v-.5)*2.5,k=Math.sin(u*PI)**.6;return[Math.sin(a)*r*.98*k,-r*.45-Math.cos(a)*r*.66*k,z(.30+u*.26),u*9,a*2]})}
  if(p.tail&&has(.93)){const[R,y]=F.prof(.86);b.mat(L.PANEL,.4).col(...p.tailc);wing(b,0,y+R*.55,z(.795),1,{up:1,span:p.fin||6.1,cr:p.len*.155,ct:p.len*.055,sweep:p.len*.115,th:1.2,det:p.det,to:p.finTo||1,seed:p.seed});
    b.mat(L.PANEL,.42,.1).col(.42,.43,.44);const[R2,y2]=F.prof(.9);for(const s of[-1,1])if(p.stabs?.[s<0?0:1]!==0)wing(b,s*R2*.6,y2+R2*.2,z(.865),s,{span:5.4,cr:p.len*.095,ct:p.len*.035,sweep:p.len*.09,dih:.1,det:p.det,seed:p.seed+3})}
  return F}

/** Four-engined high-wing cargo aircraft. */
export function freighter(b,o){const p={len:43,r:2.65,seed:4,det:1,parts:[0,1],burn:[],top:[.23,.245,.25],belly:[.30,.31,.315],wings:[1,1],...o};const F=fuselage(b,{...p,nl:.10,tl:.58,te:.16,up:.96,from:p.parts[0],to:p.parts[1],jag:true}),z=F.z,r=p.r,has=t=>t>=p.parts[0]&&t<=p.parts[1],g3=[.21,.225,.23];
  if(has(.45)){b.mat(L.PANEL,.55,.05).col(...g3);b.sheet(10,8,(i,j,u,v)=>{const a=(v-.5)*2.6,k=Math.sin(u*PI)**.5;return[Math.sin(a)*r*.8*k,r*.62+Math.cos(a)*r*.62*k,z(.29+u*.27),u*9,a*2]},null,true);
    for(const s of[-1,1]){const w=p.wings[s<0?0:1];if(!w)continue;const W=typeof w==='object'?w:{};b.mat(L.PANEL,.5,.05).col(...g3);const g=wing(b,s*.6,r*1.12,z(.33),s,{span:21.5,cr:5.4,ct:2.3,sweep:1.6,dih:-.035,th:1.35,det:p.det,flaps:1,seed:p.seed+s,...W});for(const k of[.26,.52])if(k<(W.to??1)&&k>(W.from||0)){const q=g.at(k,0,-.03);turboprop(b,q[0],q[1]-.25,q[2],p.det,W.dead,p.seed+k*9+s)}}
    b.mat(L.PANEL,.6).col(...g3);for(const s of[-1,1])b.sheet(8,6,(i,j,u,v)=>{const a=v*PI,k=Math.sin(u*PI)**.5;return[s*(r*.86+Math.sin(a)*.95*k),-r*.55-Math.cos(a)*1.0*k-.1,z(.36+u*.24),u*9,a]},null,s<0)}
  if(has(.93)){const[R,y]=F.prof(.85);b.mat(L.PANEL,.5).col(...g3);wing(b,0,y+R*.4,z(.77),1,{up:1,span:8.3,cr:8.2,ct:4.2,sweep:4.4,th:1.2,det:p.det,seed:p.seed});b.col(.30,.31,.32);for(const s of[-1,1])wing(b,0,y+R*.4+8.1,z(.77)+4.6,s,{span:7.4,cr:4.1,ct:2,sweep:2.1,dih:-.03,det:p.det,seed:p.seed+7})}
  return F}
function turboprop(b,x,y,z,det,dead,sd){b.push().at(x,y,z);b.mat(L.PANEL,.55,.1).col(.19,.20,.205);b.sheet(6,12,(i,j,u,v)=>{const a=v*TAU,q=[.42,.62,.68,.66,.5,.18][Math.min(5,i)]*(i===6?.05:1);return[Math.sin(a)*q,Math.cos(a)*q*1.15,-1.9+u*5.4,a,u*5]},null,false,true);b.mat(L.PANEL,.35,.6).col(.10).push().at(0,0,-1.85,0,-PI/2);b.cyl(0,0,0,.4,.06,.8,{n:12,cap:0});b.pop();
  b.mat(L.PANEL,.5,.2).col(.06);for(let i=0;i<4;i++){const a=i*PI/2+sd,bend=dead&&Math.cos(a)<.1?-.7:0,c=Math.cos(a),s=Math.sin(a);let p=[s*.3,c*.3,-2.2];for(let k=1;k<=4;k++){const q=.3+k*.46,n=[s*q,c*q,-2.2+bend*(k/4)**2*1.3];b.beam(p,n,.24,.05,{r:a});p=n}}b.pop()}

/** Twin-tail fighter, about 17 m, on its gear; for hangars and shelters. Origin on the ground. */
export function fighter(b,o={}){const c=o.burn?[.05,.045,.04]:[.17,.185,.20],y=2.0;b.mat(o.burn?L.RUST:L.PANEL,.5,.1).col(...c);
  const S=[[-9,.05,.05,0],[-7.6,.36,.40,.0],[-6,.62,.75,.12],[-4.4,.75,1.0,.30],[-2.4,1.25,.85,.12],[0,1.75,.72,0],[3,1.7,.66,0],[6,1.45,.6,0],[7.6,1.2,.5,0]];
  b.sheet(8,14,(i,j,u,v)=>{const a=v*TAU,s=S[i],q=Math.pow(Math.abs(Math.sin(a)),.75)*Math.sign(Math.sin(a)),e=Math.pow(Math.abs(Math.cos(a)),.85)*Math.sign(Math.cos(a));return[q*s[1],y+s[3]+e*s[2],s[0],s[0],a]},null,false,true);
  b.mat(L.GLASS,.08).col(.02);b.sheet(6,6,(i,j,u,v)=>{const a=(v-.5)*2.6,k=Math.sin(u*PI)**.6;return[Math.sin(a)*.44*k,y+.75+Math.cos(a)*.72*k,-6.3+u*3.8]},null,true);
  b.mat(o.burn?L.RUST:L.PANEL,.5,.1).col(...c);for(const s of[-1,1]){wing(b,s*1.3,y,-1.2,s,{span:5.2,cr:6.2,ct:1.6,sweep:3.9,dih:-.01,th:.7,det:.5});wing(b,s*1.2,y-.05,5.2,s,{span:2.9,cr:2.9,ct:1.1,sweep:2.1,th:.7,det:.5});b.push().at(s*1.15,y+.4,3.9,0,0,-s*.28);wing(b,0,0,0,1,{up:1,span:3.1,cr:3.2,ct:1.3,sweep:2.2,th:.7,det:.5});b.pop();
    b.mat(L.PANEL,.5,.7).col(.09).push().at(s*.62,y,7.5,0,PI/2);b.cyl(0,0,0,.56,.44,1.1,{n:12,cap:0});b.pop();b.mat(L.PANEL,.5,.1).col(.4);b.beam([s*1.2,y-.5,1.3],[s*1.5,.4,1.3],.08,.08);wheel(b,s*1.5,.4,1.3,.4,.24);b.mat(L.PANEL,.5,.1).col(...c)}
  b.col(.4);b.beam([0,y-.4,-4.6],[0,.32,-4.6],.07,.07);wheel(b,0,.32,-4.6,.32,.18)}
