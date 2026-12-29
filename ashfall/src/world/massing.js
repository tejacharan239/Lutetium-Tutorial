// Buildings of a block: lots inside the convex block polygon, stacked-box massing. Pure maths, absolute coordinates.
import {rng,hash,lerp,clamp} from '../core/rng.js';
import {SEED,DIST,land,clip,centroid,area,inside,power,vnoise,BEACH} from './plan.js';

export function pickStyle(r,m){let q=r();for(const k in m){q-=m[k];if(q<=0)return k}return Object.keys(m)[0]}
// Stacked boxes. w = local x, d = local z.
export function tiersFor(style,h,w,d,r,lm){const t=[],add=(y0,y1,w,d,ox=0,oz=0)=>t.push({y0,y1,w,d,ox,oz});
  if(lm==='flat'||h<13){add(0,h,w,d);if(lm!=='flat'&&h>8&&r.chance(.35)&&w>16&&d>16)add(h,h+r.range(2.2,3.6),w*.3,d*.25,0,d*.2);return t}
  if(style==='deco'&&h>45){const n=h>130?r.int(4,5):r.int(2,4);let y=0,W=w,D=d;for(let i=0;i<n;i++){const y1=i===n-1?h:y+(h-y)*r.range(.42,.62);add(y,y1,W,D);y=y1;W*=r.range(.68,.86);D*=r.range(.68,.86)}if(h>110)add(h,h+r.range(12,h*.16),W*.35,D*.35);return t}
  if(style==='glass'&&h>60){const ph=r.range(12,24),ins=r.range(.7,.9),z=r.range(-.5,.5);
    if(r.chance(.6)){add(0,ph,w,d);const W=w*ins,D=d*ins,oz=(d-D)*z*.9;if(r.chance(.5)){const m=h*r.range(.55,.85);add(ph,m,W,D,0,oz);add(m,h,W*r.range(.6,.85),D*r.range(.6,.85),0,oz)}else add(ph,h,W,D,0,oz)}
    else{add(0,h*.94,w,d);add(h*.94,h,w*.8,d*.8)}if(h>150&&r.chance(.5)){const l=t[t.length-1];add(h,h+r.range(8,22),l.w*.3,l.d*.3,0,l.oz)}return t}
  if(style==='concrete'&&h>38){if(r.chance(.35)&&d>34){const m=h*r.range(.5,.85);add(0,m,w,d);add(m,h,w,d*.5,0,d*.25*r.sign())}else add(0,h,w,d);const l=t[t.length-1];add(h,h+r.range(3.5,7),l.w*.4,l.d*.35,0,l.oz);return t}
  add(0,h,w,d);if(r.chance(.5))add(h,h+r.range(2.8,4.5),w*.3,d*.24,w*r.range(-.2,.2),d*r.range(-.3,.3));return t}
export function building(x,z,yaw,o){const top=o.tiers[o.tiers.length-1].y1,b={id:o.id,seed:o.id&0x3fffffff,x,z,yaw,row:o.row??1,style:o.style,damage:o.damage||0,lit:o.lit||0,tiers:o.tiers,top};if(o.lean)b.lean=o.lean;if(o.obstacle)b.obstacle=true;
  if(b.damage>.62&&top>26&&!o.obstacle)b.ruin={y:top-Math.min(16,top*(.08+.12*(o.id%97)/97)),seed:o.id%1000003};let R=0;for(const t of b.tiers)R=Math.max(R,Math.hypot(t.w/2+Math.abs(t.ox),t.d/2+Math.abs(t.oz)));b.r=R;return b}
// Colliders of a building (lean turns the whole stack about the local z axis through its foot)
export function colliders(b,out=[],ref=b){const c=Math.cos(b.yaw),s=Math.sin(b.yaw),l=b.lean||0,cl=Math.cos(l),sl=Math.sin(l);for(const t of b.tiers){const y=(t.y0+t.y1)/2,lx=t.ox*cl-y*sl,ly=t.ox*sl+y*cl;
    out.push({x:b.x+lx*c+t.oz*s,y:ly,z:b.z-lx*s+t.oz*c,hx:t.w/2,hy:(t.y1-t.y0)/2,hz:t.d/2,yaw:b.yaw,pitch:0,roll:l,kind:b.obstacle?'obstacle':'building',ref})}return out}

const G=(x,z,a,b,s)=>Math.exp(-((x-a)**2+(z-b)**2)/(s*s));
export function blockBuildings(B,forced){const out=[];if(B.kind!=='built'&&B.kind!=='quay'&&B.kind!=='yard'&&B.kind!=='gap')return out;const K=DIST[B.t],r=rng(B.seed),[cx,cz]=B.c;
  // buildable zone: every edge moved in by its pavement
  let Z={p:B.p,e:B.e},n=B.p.length,best=-1,D=null,main=false;
  for(let i=0;i<n;i++){const a=B.p[i],b=B.p[(i+1)%n],ex=b[0]-a[0],ez=b[1]-a[1],l=Math.hypot(ex,ez);if(l<1e-3)continue;const R=B.e[i],sw=R?.sw||K.sw,nx=ez/l,nz=-ex/l;Z=Z&&clip(Z,nx,nz,a[0]*nx+a[1]*nz-sw,R);const v=l*(R?.cls==='A'?4:R?.main?2.6:1);if(R?.main&&l>25)main=true;if(v>best){best=v;D=[ex/l,ez/l]}}
  if(!Z||Math.abs(area(Z.p))<260)return out;
  const[dx,dz]=D,nx=-dz,nz=dx;let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;for(const q of Z.p){const u=q[0]*dx+q[1]*dz,v=q[0]*nx+q[1]*nz;a0=Math.min(a0,u);a1=Math.max(a1,u);b0=Math.min(b0,v);b1=Math.max(b1,v)}
  const LU=a1-a0,LV=b1-b0,yaw=Math.atan2(dx,dz),slabs=(B.t==='res'||B.t==='sub')&&LV>42; // local z = along D, local x = across
  const lot=r.range(...K.lot);let nu=Math.max(1,Math.round(LU/lot)),nv=Math.max(1,Math.round(LV/(slabs?LV/2:lot)));if(B.kind==='yard'){nu=Math.min(nu,2);nv=1}
  const pw=B.pw,cl=vnoise(cx/260,cz/260);
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const u0=a0+LU*i/nu,u1=a0+LU*(i+1)/nu,v0=b0+LV*j/nv,v1=b0+LV*(j+1)/nv,k=r(),rr=rng(hash(B.seed,i,j));
    if(B.kind==='yard'&&rr.chance(.62)||B.kind==='gap'&&(i+j)%2===0||rr.chance(B.t==='core'?.03:B.t==='ruin'?.16:.07))continue;
    let g=B.t==='old'?.35:rr.range(.8,3.2),w=v1-v0-2*g,d=u1-u0-2*g,u=(u0+u1)/2,v=(v0+v1)/2;
    if(slabs){w=Math.min(w,B.t==='sub'?rr.range(9,12):rr.range(12,16));v=j?v1-g-w/2:v0+g+w/2}else if(B.t!=='port'&&B.t!=='ind'){const W=w,dd=d;if(rr.chance(.5))w=Math.max(w*rr.range(.72,1),Math.min(w,20));if(rr.chance(.4))d=Math.max(d*rr.range(.75,1),Math.min(d,20));if(j===0)v=v0+g+w/2;else if(j===nv-1)v=v1-g-w/2;else v+=(W-w)*rr.range(-.5,.5);u+=(dd-d)*rr.range(-.45,.45)}
    const fits=(u,v,w,d)=>{for(const p of[-1,1])for(const q of[-1,1]){const a=u+p*d/2,b=v+q*w/2;if(!inside(Z.p,dx*a+nx*b,dz*a+nz*b,-.01))return false}return true};
    if(!fits(u,v,w,d)){const c=[[dx*u0+nx*v0,dz*u0+nz*v0],[dx*u1+nx*v0,dz*u1+nz*v0],[dx*u1+nx*v1,dz*u1+nz*v1],[dx*u0+nx*v1,dz*u0+nz*v1]];let C={p:Z.p,e:Z.e};C=clip(C,dx,dz,u1,null);C=C&&clip(C,-dx,-dz,-u0,null);C=C&&clip(C,nx,nz,v1,null);C=C&&clip(C,-nx,-nz,-v0,null);if(!C||Math.abs(area(C.p))<220)continue;const q=centroid(C.p);u=q[0]*dx+q[1]*dz;v=q[0]*nx+q[1]*nz;
      let ok=false;for(const f of[.92,.8,.68,.56,.45]){if(fits(u,v,w*f,d*f)){w*=f;d*=f;ok=true;break}}if(!ok)continue}
    if(w<8||d<8)continue;const x=dx*u+nx*v,z=dz*u+nz*v;
    let h=lerp(K.h[0],K.h[1],Math.pow(rr(),1.5)),style=pickStyle(rr,K.style);
    if(B.t==='core'){const q=G(x,z,40,-180,520);h=h*(.75+.5*cl)+q*(60+240*Math.pow(rr(),1.4));if(rr.chance(.14))h*=.45}
    else if(B.t==='west'){h=h*(.75+.5*cl)+G(x,z,-3350,350,380)*(40+170*Math.pow(rr(),1.5))}
    else if(B.t==='mid')h=h*(.6+.75*cl)+(rr.chance(.05)?rr.range(25,70):0);else if(B.t==='res'){if(rr.chance(.03))h=rr.range(34,58)}
    else if(B.t==='ruin'){h*=rr.chance(.35)?.5:1}if(B.kind==='quay')h=Math.min(h,60);
    h=Math.min(h,Math.min(w,d)*9.5);
    if(h>70&&Math.min(w,d)<20)h=70;
    let lm=slabs||B.t==='port'||B.t==='ind'?'flat':null;if(slabs&&h>20)lm=null;
    let wet=false;for(const p of[-1,1])for(const q of[-1,1])if(land(x+dx*p*d/2+nx*q*w/2,z+dz*p*d/2+nz*q*w/2)<(z<BEACH.z?BEACH.w+8:9))wet=true;if(wet)continue;
    const dam=rr()<K.dam?rr.range(.35,1):rr.range(0,.14),e=building(x,z,yaw,{id:hash(B.seed,i,j,5),row:main?0:1,style,damage:dam,lit:pw?rr.range(...K.lit)*(dam>.5?.35:1)*(rr.chance(.15)?.1:1):rr.chance(.12)?.02:0,tiers:tiersFor(style,h,w,d,rr,lm)});
    if(dam>.8&&h>40&&rr.chance(.4)&&!main)e.lean=rr.sign()*rr.range(.006,.022);
    if(forced&&forced.some(f=>Math.hypot(f.x-x,f.z-z)<f.r+e.r&&obb(f,e)))continue;out.push(e)}
  return out}
// 2D footprint overlap of two buildings
export function obb(a,b,m=.5){const f=q=>{const t=q.tiers.reduce((o,t)=>[Math.max(o[0],t.w/2+Math.abs(t.ox)),Math.max(o[1],t.d/2+Math.abs(t.oz))],[0,0]),c=Math.cos(q.yaw),s=Math.sin(q.yaw);return{x:q.x,z:q.z,h:t,a:[[c,-s],[s,c]]}},A=f(a),B=f(b),dx=B.x-A.x,dz=B.z-A.z;
  for(const[x,z]of[...A.a,...B.a]){let r=m;for(let i=0;i<2;i++)r+=A.h[i]*Math.abs(A.a[i][0]*x+A.a[i][1]*z)+B.h[i]*Math.abs(B.a[i][0]*x+B.a[i][1]*z);if(Math.abs(dx*x+dz*z)>r)return false}return true}
