// Low-poly vehicle / street furniture geometry. Each prop is one non-indexed geometry with vertex colour + aPBR(rough, metal, emissive, tint).
import * as THREE from 'three';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {rng} from '../core/rng.js';
const m=(c,r=.6,me=0,e=0,t=0)=>({c,p:[r,me,e,t]});
const PAINT=m([1,1,1],.32,.25,0,1),GLASS=m([.018,.022,.026],.07,.2),RUB=m([.018,.018,.019],.9),HUB=m([.3,.3,.31],.35,.8),TRIM=m([.03,.03,.032],.55),CHROME=m([.4,.4,.41],.25,.9),
  HEAD=m([1,.9,.72],.2,0,9),TAIL=m([.8,.03,.015],.3,0,5),METAL=m([1,1,1],.5,.5,0,1),WOOD=m([.075,.058,.045],.95),CONC=m([.3,.285,.26],.92),RED=m([1,.06,.02],.4,0,7),AMB=m([1,.45,.05],.4,0,6);

export class Geo{
  constructor(){this.p=[];this.c=[];this.q=[];this.u=[]}
  tri(a,b,c,k){this.p.push(...a,...b,...c);for(let i=0;i<3;i++){this.c.push(...k.c);this.q.push(...k.p)}return this}
  // quad oriented away from o (or as given)
  quad(a,b,c,d,k,o){if(o){const e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],f=[d[0]-a[0],d[1]-a[1],d[2]-a[2]],g=[c[0]-b[0],c[1]-b[1],c[2]-b[2]];let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];
      if(Math.hypot(...n)<1e-7)n=[e[1]*g[2]-e[2]*g[1],e[2]*g[0]-e[0]*g[2],e[0]*g[1]-e[1]*g[0]];
      if(n[0]*((a[0]+c[0])/2-o[0])+n[1]*((a[1]+c[1])/2-o[1])+n[2]*((a[2]+c[2])/2-o[2])<0)[b,d]=[d,b]}
    const eq=(x,y)=>Math.abs(x[0]-y[0])+Math.abs(x[1]-y[1])+Math.abs(x[2]-y[2])<1e-6;if(!eq(a,b)&&!eq(b,c)&&!eq(a,c))this.tri(a,b,c,k);if(!eq(a,c)&&!eq(c,d)&&!eq(a,d))this.tri(a,c,d,k);return this}
  box(x,y,z,sx,sy,sz,k,ry=0,rx=0,rz=0){const M=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),v=[];for(const a of[-.5,.5])for(const b of[-.5,.5])for(const c of[-.5,.5]){const q=new THREE.Vector3(a*sx,b*sy,c*sz).applyMatrix4(M);v.push([q.x+x,q.y+y,q.z+z])}
    const o=[x,y,z];for(const f of[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]])this.quad(v[f[0]],v[f[1]],v[f[2]],v[f[3]],k,o);return this}
  // rings: arrays of points; consecutive rings are joined; closed loops
  loft(rings,k,{cap0=true,cap1=true,closed=true,mats}={}){const cen=r=>r.reduce((a,p)=>[a[0]+p[0]/r.length,a[1]+p[1]/r.length,a[2]+p[2]/r.length],[0,0,0]);
    for(let i=0;i<rings.length-1;i++){const A=rings[i],B=rings[i+1],a=cen(A),b=cen(B),o=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2];for(let j=0;j<A.length-(closed?0:1);j++){const n=(j+1)%A.length;this.quad(A[j],A[n],B[n],B[j],mats?mats(i,j)||k:k,o)}}
    const cap=(R,S)=>{const c=cen(R),d=cen(S);for(let j=0;j<R.length;j++){const n=(j+1)%R.length;let a=R[j],b=R[n];const e=[a[0]-c[0],a[1]-c[1],a[2]-c[2]],f=[b[0]-c[0],b[1]-c[1],b[2]-c[2]];const N=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];if(N[0]*(c[0]-d[0])+N[1]*(c[1]-d[1])+N[2]*(c[2]-d[2])<0)[a,b]=[b,a];this.tri(c,a,b,k)}};
    if(cap0)cap(rings[0],rings[1]);if(cap1)cap(rings[rings.length-1],rings[rings.length-2]);return this}
  tube(a,b,r0,r1,n,k,caps=false){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A).normalize(),x=new THREE.Vector3(Math.abs(d.y)>.9?1:0,Math.abs(d.y)>.9?0:1,0).cross(d).normalize(),y=d.clone().cross(x);
    const ring=(P,r)=>Array.from({length:n},(_,i)=>{const t=i/n*6.28319,c=Math.cos(t)*r,s=Math.sin(t)*r;return[P.x+x.x*c+y.x*s,P.y+x.y*c+y.y*s,P.z+x.z*c+y.z*s]});return this.loft([ring(A,r0),ring(B,r1)],k,{cap0:caps,cap1:caps})}
  build(crease=.6,uv=false){let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setAttribute('aPBR',new THREE.Float32BufferAttribute(this.q,4));
    if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));g=toCreasedNormals(g,crease);return g}
}
// ------------------------------------------------------------------ vehicles (nose at -z, wheels on y=0)
function wheels(g,zs,x,r,w,lo){if(lo)for(const z of zs)g.box(0,r,z,2*x+w,r*1.8,r*1.8,RUB);else for(const z of zs)for(const k of[-1,1]){g.tube([k*(x-w/2),r,z],[k*(x+w/2),r,z],r,r,12,RUB,true);g.tube([k*(x+w/2),r,z],[k*(x+w/2+.012),r,z],r*.6,r*.52,8,HUB,true)}}
function body(g,st,k,lo){const R=st.map(([z,h,y0,yt])=>{const y=lerp=>y0+(yt-y0)*lerp,half=lo?[[h,y0],[h,y(.75)],[h*.86,yt]]:[[h*.88,y0],[h*.985,y(.18)],[h,y(.45)],[h*.985,y(.78)],[h*.93,y(.93)],[h*.8,yt]];return[...half.map(p=>[p[0],p[1],z]),...half.slice().reverse().map(p=>[-p[0],p[1],z])]});g.loft(R,k)}
function car(o,lo){const g=new Geo(),{W,L,st,h,wr=.33,wz,roof=PAINT}=o,F=-L/2,B=L/2;body(g,lo?st.filter((_,i)=>o.lo.includes(i)):st,PAINT,lo);
  // glasshouse: [z,halfBase,yBase,halfTop,yTop]
  const R=h.map(([z,a,y0,b,y1])=>[[a,y0,z],[b,y1,z],[-b,y1,z],[-a,y0,z]]);g.loft(R,GLASS,{cap0:false,cap1:o.box,mats:(i,j)=>j===1&&i>=1&&i<h.length-(o.box?1:2)?roof:null});
  if(!lo){for(const k of[-1,1])for(let i=0;i<h.length;i++){const q=h[i];if(i<h.length-1){const n=h[i+1];g.tube([k*q[3],q[4]+.005,q[0]],[k*n[3],n[4]+.005,n[0]],.035,.035,4,roof)}if(i>0&&(o.box||i<h.length-1))g.tube([k*(q[1]+.005),q[2],q[0]+.05],[k*(q[3]+.005),q[4],q[0]],.045,.04,4,i===1||i===h.length-2?roof:TRIM)}
    const s=st[1];for(const k of[-1,1]){g.box(k*(s[1]-.2),o.ly,F+.09,.34,.13,.12,HEAD);g.box(k*(s[1]-.17),o.ry,B-.06,.26,.15,.1,TAIL);g.box(k*(W/2+.07),h[0][2]+.08,h[0][0]+.45,.16,.11,.09,PAINT);
        for(const z of wz)g.tube([k*(W/2-.05),wr+.02,z],[k*(W/2+.004),wr+.02,z],wr+.07,wr+.06,12,TRIM,true);g.box(k*(W/2-.01),.27,0,.04,.12,L*.5,TRIM)}
    g.box(0,o.ly-.06,F+.05,W*.5,.13,.08,TRIM);g.box(0,.33,F+.03,W*.8,.16,.12,TRIM);g.box(0,.4,B-.03,W*.8,.2,.12,TRIM);g.box(0,.55,B+.03,.5,.11,.02,CHROME)}
  else{g.box(0,o.ly,F+.06,W*.8,.13,.1,HEAD);g.box(0,o.ry,B-.03,W*.84,.14,.1,TAIL)}
  wheels(g,wz,W/2-.115,wr,.22,lo);return g.build(.7)}
const SEDAN={W:1.82,L:4.7,ly:.64,ry:.8,wz:[-1.42,1.38],lo:[0,3,6,7],
  st:[[-2.35,.66,.32,.6],[-2.2,.82,.2,.72],[-1.45,.9,.18,.85],[-.8,.91,.18,.93],[.9,.91,.18,.97],[1.7,.9,.2,.99],[2.22,.85,.26,.95],[2.35,.76,.36,.84]],
  h:[[-.95,.76,.9,.72,.93],[-.1,.8,.93,.6,1.41],[.8,.8,.95,.61,1.43],[1.72,.74,.97,.66,1]]};
const SUV={W:1.94,L:4.85,ly:.82,ry:1.05,wr:.38,wz:[-1.5,1.48],box:true,lo:[0,3,5,6],
  st:[[-2.42,.74,.4,.8],[-2.28,.9,.26,.95],[-1.5,.96,.24,1.08],[-.9,.97,.24,1.14],[1.6,.97,.24,1.16],[2.3,.94,.3,1.16],[2.42,.88,.42,1.1]],
  h:[[-1.05,.84,1.1,.8,1.13],[-.3,.88,1.12,.7,1.74],[1.9,.88,1.14,.7,1.76],[2.32,.86,1.14,.74,1.34]]};
const VAN={W:2,L:5.6,ly:.8,ry:1.1,wr:.36,wz:[-1.85,1.75],box:true,lo:[0,2,4,5],
  st:[[-2.8,.8,.36,.85],[-2.66,.94,.24,1.02],[-2.1,1,.22,1.2],[-1.6,1,.22,1.3],[2.7,1,.24,1.32],[2.8,.98,.3,1.3]],
  h:[[-2.2,.88,1.12,.86,1.16],[-1.4,.94,1.26,.84,2.2],[2.6,.96,1.28,.88,2.28],[2.76,.96,1.28,.88,2.2]]};
// Close-up car: smooth body with real wheel arches, inset glass, pillars, lamps, plates, mirrors, spoked wheels.
function carHi(o){const g=new Geo(),{W,L,st,h,wr=.33,wz}=o,F=-L/2,B=L/2,hw=W/2;
  const at=(T,z,k)=>{let i=0;while(i<T.length-2&&T[i+1][0]<z)i++;const a=T[Math.max(0,i-1)],b=T[i],c=T[i+1],d=T[Math.min(T.length-1,i+2)],t=Math.max(0,Math.min(1,(z-b[0])/(c[0]-b[0])));const m0=(c[k]-a[k])*.5,m1=(d[k]-b[k])*.5,v=(2*t**3-3*t*t+1)*b[k]+(t**3-2*t*t+t)*m0*.8+(-2*t**3+3*t*t)*c[k]+(t**3-t*t)*m1*.8;return v};
  const Z=new Set([F,F+.04,F+.12,F+.3,B-.3,B-.12,B-.04,B]);for(const z of wz)for(const d of[-.47,-.42,-.32,-.18,0,.18,.32,.42,.47])Z.add(z+d);for(let i=1;i<14;i++)Z.add(F+L*i/14);const zs=[...Z].sort((a,b)=>a-b).filter((z,i,a)=>!i||z-a[i-1]>.03),ar=wr+.09;
  const ring=z=>{const w=at(st,z,1),y0=at(st,z,2),yt=at(st,z,3);let arch=0;for(const q of wz){const d=Math.abs(z-q);if(d<ar)arch=Math.max(arch,wr+Math.sqrt(ar*ar-d*d))}const yb=Math.max(y0,arch),y=t=>yb+(yt-yb)*t;const P=[[arch?w*.62:w*.9,yb],[w*.985,yb+.005],[w*1.004,y(.12)],[w,y(.38)],[w*.992,y(.56)],[w*1.0,y(.68)],[w*.975,y(.86)],[w*.91,y(.96)],[w*.76,yt],[w*.4,yt+.025]];return[...P.map(p=>[p[0],p[1],z]),...P.slice().reverse().map(p=>[-p[0],p[1],z])]};
  g.loft(zs.map(ring),PAINT,{mats:(i,j)=>j===19?TRIM:null});g.loft([[-1,1,1,-1].map((k,i)=>[k*hw*.72,i<2?.2:.62,F+.35]),[-1,1,1,-1].map((k,i)=>[k*hw*.72,i<2?.2:.62,B-.35])],TRIM);
  // glasshouse
  const hz=[];for(let i=0;i<h.length-1;i++)for(let k=0;k<4;k++)hz.push(h[i][0]+(h[i+1][0]-h[i][0])*k/4);hz.push(h[h.length-1][0]);const gr=(z,e=0)=>{const a=at(h,z,1),y0=at(h,z,2)-.03,b=at(h,z,3),y1=at(h,z,4),m=(a+b)/2+.035;const P=[[a+e,y0],[m+e,(y0+y1)/2],[b+.03+e,y1-(y1-y0)*.12],[b*.86,y1+e],[b*.4,y1+.03+e]];return[...P.map(p=>[p[0],p[1],z]),...P.slice().reverse().map(p=>[-p[0],p[1],z])]};
  const r0=h[1][0]+.04,r1=h[h.length-2][0]-.02;g.loft(hz.map(z=>gr(z)),GLASS,{cap0:false,cap1:!!o.box});
  const rz=[];for(let i=0;i<=8;i++)rz.push(r0+(r1-r0)*i/8);for(let i=0;i<8;i++){const A=gr(rz[i],.012),C=gr(rz[i+1],.012);for(let j=2;j<7;j++)g.quad(A[j],A[j+1],C[j+1],C[j],PAINT,[0,.8,(rz[i]+rz[i+1])/2])}
  const pil=(z0,z1,w)=>{for(const k of[-1,1]){const p=(z,t)=>{const q=gr(z,.012);const a=q[0],b=q[1],c=q[2];return t<1?[k*a[0],a[1],z]:t<2?[k*b[0],b[1],z]:[k*c[0],c[1],z]};const m=(z0+z1)/2;for(const[a,b,ta,tb]of[[z0,m,0,1],[m,z1,1,2]]){const A=p(a,ta),C=p(b,tb);g.quad([A[0],A[1],A[2]-w],[A[0],A[1],A[2]+w],[C[0],C[1],C[2]+w],[C[0],C[1],C[2]-w],PAINT,[0,A[1]-.2,A[2]])}}};
  pil(h[0][0]+.06,h[1][0]+.02,.05);pil((r0+r1)/2,(r0+r1)/2,.06);pil(h[h.length-1][0]-.06,r1,.09);
  const lw=at(st,F+.12,1),bw=at(st,B-.12,1);for(const k of[-1,1]){g.box(k*(lw-.21),o.ly,F+.05,.4,.13,.16,GLASS,k*-.25);g.box(k*(lw-.2),o.ly,F+.005,.3,.075,.1,HEAD,k*-.25);g.box(k*(bw-.2),o.ry,B-.035,.38,.13,.09,TAIL,k*.2);g.box(k*(hw+.1),h[0][2]+.1,h[0][0]+.42,.2,.13,.1,PAINT);g.box(k*(hw+.1),h[0][2]+.1,h[0][0]+.475,.16,.1,.01,GLASS);
    for(const z of[r0+.42,r1-.12])g.box(k*hw*1.0,h[0][2]-.14,z,.03,.03,.17,CHROME);g.box(k*(hw-.03),.24,0,.06,.11,L*.42,TRIM);
    for(const z of wz){const x=k*(hw-.13),q=wr;g.tube([x-k*.1,q,z],[x+k*.09,q,z],q,q,18,RUB,true);g.tube([x+k*.09,q,z],[x+k*.115,q,z],q*.97,q*.72,18,RUB);g.tube([x+k*.07,q,z],[x+k*.075,q,z],q*.72,q*.7,14,TRIM,true);for(let i=0;i<5;i++){const a=i/5*6.283,c=Math.cos(a),s=Math.sin(a);g.box(x+k*.095,q+s*q*.36,z+c*q*.36,.03,.05,q*.66,HUB,0,-a)}g.tube([x+k*.08,q,z],[x+k*.115,q,z],.06,.05,8,HUB,true)}}
  g.box(0,o.ly-.03,F+.035,W*.42,.15,.06,TRIM);g.box(0,.36,F+.03,W*.6,.13,.07,TRIM);g.box(0,o.ly-.03,F+.0,.16,.09,.03,CHROME);g.box(0,.34,B-.04,W*.62,.15,.08,TRIM);for(const[z,y]of[[F-.005,.45],[B+.005,(o.ry+.36)/2+.04]])g.box(0,y,z,.5,.11,.015,m([.55,.55,.5],.5));
  return g.build(.62)}
function bus(lo){const g=new Geo(),H=3.15,L=12.2,w=1.27;const sec=(z,i)=>{const a=w-i,pts=[[a,.35],[a,1.05],[a-.02,2.45],[a-.1,H-.12-i],[a-.32,H-i]];return[...pts.map(p=>[p[0],p[1],z]),...pts.slice().reverse().map(p=>[-p[0],p[1],z])]};
  g.loft([sec(-L/2,.12),sec(-L/2+.25,0),sec(L/2-.2,0),sec(L/2,.1)],PAINT,{mats:(i,j)=>i===1&&(j===1||j===7)?GLASS:null});g.box(0,1.75,-L/2-.01,2.1,1.5,.08,GLASS);g.box(0,1.95,L/2,1.9,.9,.05,GLASS);g.box(0,2.85,-L/2-.02,1.7,.3,.07,AMB);
  for(const k of[-1,1]){g.box(k*.9,.75,-L/2-.02,.35,.2,.1,HEAD);g.box(k*1,.95,L/2,.24,.35,.08,TAIL);if(!lo)for(let i=0;i<8;i++)g.box(k*(w-.005),1.75,-4.9+i*1.4,.05,1.4,.12,TRIM)}if(!lo){g.box(0,H+.1,2.6,1.7,.28,3,TRIM);g.box(0,H+.08,-2.6,1.4,.2,1.8,PAINT)}
  wheels(g,[-3.6,3.1],w-.16,.5,.3,lo);return g.build(.6)}
function truck(lo){const g=new Geo(),TR=m([1,1,1],.5,.15,0,1),CAB=m([.24,.05,.035],.35,.2);
  g.box(0,2.45,2.1,2.5,2.75,11,TR);if(!lo){for(const k of[-1,1])for(let i=0;i<15;i++)g.box(k*1.255,2.45,-3.1+i*.74,.03,2.6,.06,TR);for(const y of[1.12,3.8])g.box(0,y,2.1,2.56,.1,11.04,TRIM);g.box(0,2.4,7.62,.05,2.5,.05,TRIM);for(const k of[-1,1])g.box(k*.5,2.4,7.64,.05,2.4,.06,CHROME)}
  g.box(0,.95,2.5,.9,.3,10.2,TRIM);const s=(z,w,y0,y1)=>[[w,y0,z],[w,y0+(y1-y0)*.5,z],[w*.9,y1,z],[-w*.9,y1,z],[-w,y0+(y1-y0)*.5,z],[-w,y0,z]];g.loft([s(-7.7,1.1,.5,1.7),s(-7.5,1.22,.45,2),s(-6.9,1.24,.45,3.1),s(-5.3,1.24,.5,3.5),s(-5.1,1.2,.5,3.5)],CAB);
  g.box(0,2.45,-7.27,2,.85,.12,GLASS,0,.5);for(const k of[-1,1]){g.box(k*1.2,2.35,-6.4,.08,.75,.9,GLASS);g.box(k*.85,.95,-7.7,.4,.22,.12,HEAD);g.box(k*1,.95,7.62,.3,.16,.08,TAIL);g.tube([k*1.1,1,-5],[k*1.1,3.9,-5],.09,.09,6,CHROME)}
  g.box(0,.62,-7.72,2.2,.3,.16,CHROME);wheels(g,lo?[-6.6,-3.9,5.8]:[-6.6,-4.3,-3.2,5.2,6.3],1.06,.5,.34,lo);return g.build(.5)}
function tank(lo){const g=new Geo(),A=m([.1,.1,.065],.75,.2),D=m([.05,.05,.045],.85,.3),r=(z,w,y0,y1)=>[[w,y0,z],[w,y1,z],[-w,y1,z],[-w,y0,z]];
  g.loft([r(-3.7,1.2,.75,.95),r(-2.3,1.75,.5,1.5),r(3.3,1.75,.5,1.55),r(3.6,1.6,.7,1.45)],A);for(const k of[-1,1]){const t=(z,y0,y1)=>[[k*1.15,y0,z],[k*1.82,y0,z],[k*1.82,y1,z],[k*1.15,y1,z]];g.loft([t(-3.75,.55,.95),t(-3.1,.05,1.12),t(3,.05,1.1),t(3.7,.5,1)],D);if(!lo){for(let i=0;i<6;i++)g.tube([k*1.7,.4,-2.7+i*1.08],[k*1.86,.4,-2.7+i*1.08],.36,.33,10,A,true);g.box(k*1.85,1.12,-.2,.06,.5,6.4,A)}}
  const s=(z,w,y0,y1)=>[[w,y0,z],[w*.86,y1,z],[-w*.86,y1,z],[-w,y0,z]];g.loft([s(-1.7,.8,1.55,2.1),s(-.9,1.5,1.52,2.35),s(1.1,1.6,1.52,2.4),s(2.3,1.3,1.6,2.3)],A);g.tube([0,1.95,-1.6],[0,2.05,-6.4],.11,.08,lo?5:9,D,true);if(!lo){g.tube([0,1.98,-3.6],[0,2.01,-4.4],.15,.15,9,D,true);g.tube([.5,2.38,.3],[.5,2.55,.3],.32,.3,9,A,true);g.box(-.5,2.5,.1,.5,.24,.6,D);g.tube([.9,2.35,1.6],[1,4.2,1.8],.012,.01,3,D)}return g.build(.6)}
function train(lo){const g=new Geo(),w=1.5,B=m([1,1,1],.35,.55,0,1),WIN=m([.9,.72,.45],.12,.1,1.1),D=m([.07,.08,.085],.5,.3);const sec=(z,i)=>{const p=[[w-i,.55],[w-i,1.35],[w-i,2.6],[w-.12-i,3.2],[w-.6,3.62],[.3,3.75]];return[...p.map(q=>[q[0],q[1],z]),...p.slice().reverse().map(q=>[-q[0],q[1],z])]};
  g.loft([sec(-9.95,.06),sec(-9.8,0),sec(9.8,0),sec(9.95,.06)],B);const n=lo?1:7;for(const k of[-1,1]){if(lo)g.box(k*w,2.05,0,.05,1,17.6,WIN);else{for(let i=0;i<n;i++){const z=-8.1+i*2.7;g.box(k*w,2.08,z,.05,1,1.75,WIN)}for(const z of[-6.75,0,6.75]){g.box(k*(w+.01),1.75,z,.05,2.2,.72,D);g.box(k*(w+.02),2.1,z,.05,.9,.4,WIN)}g.box(k*(w+.005),1.2,0,.03,.22,19.4,m([.3,.04,.03],.4,.2))}}
  for(const z of[-10,10])g.box(0,1.9,z,1,2,.08,D);for(const z of lo?[0]:[-6.8,6.8]){g.box(0,.45,z,2.5,.6,lo?16:3,TRIM);if(!lo)for(const y of[-.95,.95])for(const k of[-1,1])g.tube([k*.95,.42,z+y],[k*1.1,.42,z+y],.42,.42,10,HUB,true)}if(!lo){g.box(0,3.85,-4,1.6,.3,3.4,D);g.box(0,3.85,4,1.6,.3,3.4,D)}return g.build(.5)}
// ------------------------------------------------------------------ street furniture
function lamp(lo){const g=new Geo(),S=METAL;g.tube([0,0,0],[0,10.4,0],.13,.075,lo?4:7,S);if(!lo){g.tube([0,0,0],[0,.9,0],.2,.17,7,S,true);g.tube([0,10.4,0],[-.9,11,0],.07,.055,5,S);g.tube([-.9,11,0],[-2.6,11.2,0],.055,.05,5,S)}else g.tube([0,10.4,0],[-2.6,11.2,0],.06,.05,3,S);
  g.box(-2.95,11.2,0,1,.12,.34,S);g.box(-2.95,11.12,0,.8,.05,.26,m([1,.78,.5],.3,0,14));return g.build(.8)}
function signal(lo){const g=new Geo(),S=METAL,K=m([.02,.021,.02],.6);g.tube([0,0,0],[0,6.4,0],.13,.09,lo?4:7,S);g.tube([0,6.1,0],[-8,6.6,0],.09,.05,lo?3:6,S);for(const x of[-4.5,-7.6]){g.box(x,6.3,0,.36,1.05,.28,K);if(!lo)g.box(x,6.3,.16,.6,1.3,.03,K);for(const z of[-.17,.17]){g.box(x,6.62,z,.2,.2,.06,RED);if(!lo){g.box(x,6.3,z,.2,.2,.05,m([.08,.05,.01],.5));g.box(x,5.98,z,.2,.2,.05,m([.01,.06,.03],.5))}}}
  if(!lo){g.box(0,2.9,.2,.34,.95,.26,K);g.box(0,3.2,.35,.2,.2,.05,RED);g.box(-1.9,5.75,.02,1.7,.42,.04,m([.02,.09,.05],.5));g.box(.35,.7,0,.5,1.4,.4,S)}return g.build(.8)}
function jersey(){const g=new Geo(),r=z=>[[.3,0,z],[.3,.08,z],[.17,.33,z],[.09,.82,z],[-.09,.82,z],[-.17,.33,z],[-.3,.08,z],[-.3,0,z]];g.loft([r(-1.95),r(1.95)],CONC);return g.build(.3)}
function shelter(lo){const g=new Geo(),S=METAL;g.box(0,2.55,0,1.7,.12,5.2,S);for(const z of[-2.4,0,2.4])g.box(.7,1.28,z,.08,2.5,.08,S);g.box(.72,1.4,0,.02,1.9,4.8,GLASS);g.box(-.1,1.3,2.55,1.2,2.1,.14,S);g.box(-.1,1.35,2.64,1,1.8,.03,m([.75,.8,.9],.3,0,2.2));g.box(-.1,1.35,2.46,1,1.8,.03,m([.75,.8,.9],.3,0,2.2));if(!lo)g.box(.4,.5,-.3,.4,.07,3.4,WOOD);return g.build(.5)}
function container(lo){const g=new Geo(),C=m([1,1,1],.55,.35,0,1),W=2.44,H=2.59,L=12.19;if(lo)g.box(0,H/2,0,W,H,L,C);else{for(const k of[-1,1]){const n=26,x=i=>k*(W/2-(i%2?.05:0));for(let i=0;i<n;i++){const z=-L/2+.15+i*(L-.3)/n,z1=z+(L-.3)/n*.35,z2=z+(L-.3)/n,a=k*W/2-(i&1?k*.05:0),b=k*W/2-(i&1?0:k*.05);
        g.quad([a,.16,z],[a,H-.12,z],[a,H-.12,z2-.09],[a,.16,z2-.09],C,[0,1,z]);g.quad([a,.16,z2-.09],[a,H-.12,z2-.09],[b,H-.12,z2],[b,.16,z2],C,[0,1,z])}
      for(const y of[.08,H-.06])g.box(k*(W/2-.05),y,0,.13,.16,L,C);for(const z of[-1,1])g.box(k*(W/2-.06),H/2,z*(L/2-.07),.15,H,.15,C)}
    g.box(0,H-.05,0,W-.1,.06,L-.1,C);g.box(0,.12,0,W-.1,.08,L-.1,TRIM);for(const z of[-1,1]){g.box(0,H/2,z*(L/2-.05),W-.2,H-.2,.06,C);for(const x of[-.75,-.3,.3,.75])g.box(x,H/2,z*(L/2),.045,H-.35,.05,CHROME)}}return g.build(.3)}
function tankcyl(){const g=new Geo(),C=m([1,1,1],.5,.3,0,1),n=30,R=(y,r)=>Array.from({length:n},(_,i)=>[Math.cos(i/n*6.28319)*r,y,Math.sin(i/n*6.28319)*r]);g.loft([R(0,1),R(.33,1),R(.335,1.012),R(.35,1.012),R(.355,1),R(.66,1),R(.665,1.012),R(.68,1.012),R(.685,1),R(.97,1),R(.975,1.02),R(1,1.02),R(1.06,.05)],C,{cap0:false});for(let i=0;i<16;i++){const a=.4+i*.09;g.box(Math.cos(a)*1.05,.06+i*.058,Math.sin(a)*1.05,.09,.012,.1,TRIM,-a)}return g.build(.4)}
function boat(lo){const g=new Geo(),H=m([1,1,1],.35,.1,0,1),W=m([.55,.55,.53],.4),s=(z,w,y0,y1,b=.6)=>[[w*b,y0,z],[w,y1,z],[-w,y1,z],[-w*b,y0,z]];g.loft([s(-8,.1,1,2.1),s(-6,1.5,-.2,1.8),s(-2,2.3,-.5,1.55,.7),s(5,2.3,-.5,1.4,.8),s(7,2,-.3,1.4,.85)],H);const c=(z,w,y0,y1)=>[[w,y0,z],[w*.9,y1,z],[-w*.9,y1,z],[-w,y0,z]];
  g.loft([c(-3.2,1.4,1.5,1.7),c(-2.2,1.7,1.5,3),c(4,1.75,1.45,3.1),c(4.2,1.7,1.45,3)],W,{mats:(i,j)=>j===0||j===2?(i===1?GLASS:null):(i===0&&j===1?GLASS:null)});g.box(0,3.15,1,3.6,.1,6.6,W);g.box(0,3.9,-.2,1.9,1.3,2,W);g.box(0,4,-1.22,1.7,.6,.06,GLASS);if(!lo)g.tube([0,4.5,.5],[0,7.4,.7],.05,.03,5,CHROME);return g.build(.5)}
function barge(){const g=new Geo(),H=m([.1,.05,.035],.8,.3),s=(z,w,y0,y1)=>[[w*.95,y0,z],[w,y1,z],[-w,y1,z],[-w*.95,y0,z]];g.loft([s(-19,4,1,2.3),s(-16,4.5,-.4,2.2),s(16,4.5,-.4,2.2),s(19,4.2,1,2.3)],H);const r=rng(3);g.loft([[...Array(12)].map((_,i)=>[Math.cos(i/12*6.283)*3.7,2.2,Math.sin(i/12*6.283)*14.5]),[...Array(12)].map((_,i)=>[Math.cos(i/12*6.283)*(1.4+r()),3.6+r()*.7,Math.sin(i/12*6.283)*(9+r()*3)])],m([.05,.045,.04],.95));for(const k of[-1,1])g.box(k*4.3,2.5,0,.4,.6,34,H);g.box(0,3.6,17,4,2.8,2.6,m([.4,.4,.38],.5));g.box(0,4.2,15.68,3.4,.9,.06,GLASS);return g.build(.5)}
function ship(){const g=new Geo(),H=m([1,1,1],.5,.2,0,1),R=m([.2,.035,.025],.7,.1),D=m([.12,.05,.035],.8,.1),W=m([.55,.55,.52],.45),s=(z,w,wb,y1)=>[[wb,-1,z],[w,5,z],[w,y1,z],[-w,y1,z],[-w,5,z],[-wb,-1,z]];
  g.loft([s(-108,.6,.2,19),s(-98,8,2,17.5),s(-82,14.5,9,15),s(-50,15.2,14,14),s(80,15.2,14,14),s(100,14.6,9,15),s(107,13.5,6,15)],H,{mats:(i,j)=>j===0||j===4||j===5?R:j===2?D:null});for(const k of[-1,1])g.box(k*15,15,0,.15,1.1,150,W);
  g.box(0,24,72,27,20,11,W);g.box(0,36,71,31,4.4,9,W);g.box(0,36.6,66.4,30,1.9,.2,m([1,.75,.45],.2,0,1.6));for(let i=0;i<5;i++)g.box(0,18+i*3.6,66.4,23,.9,.1,m([1,.7,.4],.2,0,1.1));g.box(0,26,90,10,24,8,H);g.box(0,39,90,8,3,7,TRIM);g.tube([0,38,71],[0,52,71],.5,.25,6,W);g.box(0,47,71,7,.4,.4,W);for(const z of[-100,-70])g.tube([0,15,z],[0,30,z],.4,.25,6,W);return g.build(.5)}
function tail(){ // rear half of a wide-body fuselage, broken off, fin standing
  const g=new Geo(),W=m([.5,.51,.52],.38,.35),n=18,r=rng(11),R=(z,rd,y=0,jag=0)=>Array.from({length:n},(_,i)=>{const a=i/n*6.28319;return[Math.cos(a)*rd,y+Math.sin(a)*rd,z+(jag?(r()-.5)*jag:0)]});
  g.loft([R(-22,2.85,0,4.5),R(-15,2.95),R(-4,2.95),R(4,2.6,.35),R(12,1.5,1.35),R(18,.45,2.1)],W,{cap0:false});g.loft([R(-21.4,2.7,0,3),R(-14,2.7)],m([.012,.012,.012],.95),{cap0:false});
  const f=(y,z0,z1,w)=>[[0,y,z0],[w,y,z0+(z1-z0)*.3],[0,y,z1],[-w,y,z0+(z1-z0)*.3]];g.loft([f(2.2,2,13,.42),f(14.5,11.6,16.6,.18)],m([.06,.1,.2],.4,.3));for(const k of[-1,1]){const h=(x,z0,z1,w)=>[[k*x,1.9+x*.1,z0],[k*x,1.9+x*.1+w,z0+(z1-z0)*.3],[k*x,1.9+x*.1,z1],[k*x,1.9+x*.1-w,z0+(z1-z0)*.3]];g.loft([h(1,7.5,14,.3),h(9.6,13,16.2,.1)],W)}
  for(const k of[-1,1])for(let i=0;i<17;i++)g.box(k*2.92,.75,-17+i*1.1,.08,.42,.3,GLASS);g.box(0,-.3,-8,5.9,.35,22,m([.05,.09,.18],.4,.3));for(let i=0;i<14;i++){const a=r()*6.28;g.tube([Math.cos(a)*2.7,Math.sin(a)*2.7,-20],[Math.cos(a)*2.9+r()-.5,Math.sin(a)*2.9+r()-.5,-24.5-r()*2],.06,.03,4,TRIM)}return g.build(.6)}
// ------------------------------------------------------------------ rubble, craters
function rubble(seed,n,mound,lo){const g=new Geo(),r=rng(seed),A=m([.23,.215,.195],.95),B=m([.15,.14,.13],.95),C=m([.17,.085,.06],.92),R=m([.1,.05,.03],.8,.4);
  const H=(x,z)=>Math.max(0,.5*(1-Math.pow(x*x+z*z,.6))*(1+.4*Math.sin(x*5+seed)*Math.sin(z*6+seed*2)));
  if(mound){const N=lo?9:16,M=lo?3:6,P=(i,j)=>{const a=i/N*6.28319,q=j/M*(1+.12*Math.sin(a*3+seed)+.08*Math.sin(a*7)),x=Math.cos(a)*q,z=Math.sin(a)*q;return[x,j===M?-.02:H(x*.95,z*.95)+(lo?0:(Math.sin(x*23+z*17)*.02)),z]};for(let j=0;j<M;j++)for(let i=0;i<N;i++)g.quad(P(i,j),P(i,j+1),P((i+1)%N,j+1),P((i+1)%N,j),(i*7+j*3)%4?B:A,[0,-3,0])}
  for(let i=0;i<n;i++){const a=r()*6.28319,q=Math.sqrt(r())*(mound?.95:1),x=Math.cos(a)*q,z=Math.sin(a)*q,s=r.range(.05,.17)*(lo?1.8:1),sl=r.chance(.35),y=(mound?H(x,z):0)+s*.2;g.box(x,y,z,s*r.range(1,2.2),sl?s*.25:s*r.range(.6,1.1),s*r.range(1,1.8),r.pick([A,A,B,C]),r()*6,r.range(-.7,.7),r.range(-.5,.5));if(!lo&&sl&&r.chance(.4))g.tube([x,y,z],[x+r.range(-.2,.2),y+r.range(.05,.2),z+r.range(-.2,.2)],.004,.004,3,R)}return g.build(.35)}
function crater(){const g=new Geo(),N=26,A=m([.075,.065,.055],.97),B=m([.03,.027,.025],.97),pr=[[0,.03],[.25,.05],[.45,.16],[.58,.62],[.66,.72],[.78,.36],[1,-.02]],P=(i,j)=>{const a=i/N*6.28319,w=1+.1*Math.sin(a*3+1)+.06*Math.sin(a*8),k=pr[j];return[Math.cos(a)*k[0]*w,k[1]*(1+.35*Math.sin(a*5+j)*(j>2&&j<6?1:0)),Math.sin(a)*k[0]*w]};for(let j=0;j<pr.length-1;j++)for(let i=0;i<N;i++)g.quad(P(i,j),P(i,j+1),P((i+1)%N,j+1),P((i+1)%N,j),j<3?B:A,[0,-6,0]);const r=rng(5);for(let i=0;i<22;i++){const a=r()*6.283,q=r.range(.6,1.25),s=r.range(.04,.12);g.box(Math.cos(a)*q,q<.8?.55:.1,Math.sin(a)*q,s*1.6,s*2,s*1.4,m([.1,.095,.09],.95),r()*6,r(),r())}return g.build(.6)}
// ------------------------------------------------------------------ trees
function limb(g,r,a,d,l,r0,lev,max,n,tips){const b=[a[0]+d[0]*l,a[1]+d[1]*l,a[2]+d[2]*l];g.tube(a,b,r0,r0*.62,n,WOOD);if(lev>=max){tips?.push(b);return}const k=lev===0?5:3;for(let i=0;i<k;i++){const t=lev===0?r.range(.55,1):r.range(.45,1),an=i/k*6.283+r()*1.2,sp=r.range(.5,.95);let e=[d[0]*.75+Math.cos(an)*sp,d[1]*.75+r.range(.1,.5),d[2]*.75+Math.sin(an)*sp];const q=Math.hypot(...e);e=e.map(v=>v/q);limb(g,r,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],e,l*r.range(.5,.72),r0*.5,lev+1,max,Math.max(3,n-1),tips)}}
function trunk(seed,max,n,tips){const g=new Geo();limb(g,rng(seed),[0,-.1,0],[.03,1,.02],3.7,.2,0,max,n,tips);return g.build(.9)}
function leaves(n,size,seed){const p=[],u=[],nn=[],c=[],r=rng(seed),v=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),q=new THREE.Quaternion();for(let i=0;i<n;i++){const th=r()*6.283,y=r.range(-1,1),k=Math.sqrt(1-y*y),R=.55+.45*Math.cbrt(r());v.set(Math.cos(th)*k*R*2.9,5.9+y*R*2.5,Math.sin(th)*k*R*2.9);q.setFromEuler(new THREE.Euler(r()*6,r()*6,r()*6));const s=size*r.range(.75,1.25);a.set(s/2,0,0).applyQuaternion(q);b.set(0,s/2,0).applyQuaternion(q);
    const N=v.clone().sub(new THREE.Vector3(0,5,0)).normalize(),sh=.55+.45*Math.min(1,R*.9)*(.7+.3*y);const V=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];for(const[x,z]of V){p.push(v.x+a.x*x+b.x*z,v.y+a.y*x+b.y*z,v.z+a.z*x+b.z*z);u.push(x*.5+.5,z*.5+.5);nn.push(N.x,N.y,N.z);c.push(sh,sh,sh)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g}

export function buildKits(){
  const cyl=new THREE.CylinderGeometry(.5,.5,1,14,1),cab=new THREE.CylinderGeometry(.5,.5,1,5,1,true).rotateX(Math.PI/2),quad=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),panel=new THREE.PlaneGeometry(1,1);
  // type -> list of {geo, mat, lod: 'near'|'far'|'all', shadow}
  const cone=new THREE.ConeGeometry(.7071,1,4,1),grass=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),v3=(o)=>[{geo:carHi(o),mat:'prop',lod:'hi',shadow:true},{geo:car(o),mat:'prop',lod:'near',shadow:true},{geo:car(o,1),mat:'prop',lod:'far'}];
  const nf=(a,b,mat='prop')=>[{geo:a,mat,lod:'near',shadow:true},{geo:b,mat,lod:'far'}];
  return{
    box:[{geo:new THREE.BoxGeometry(),mat:'struct',lod:'all',shadow:true}],cyl:[{geo:cyl,mat:'struct',lod:'all',shadow:true}],cable:[{geo:cab,mat:'cable',lod:'all'}],
    scorch:[{geo:quad,mat:'scorch',lod:'all'}],glow:[{geo:quad.clone(),mat:'glow',lod:'all'}],panel:[{geo:panel,mat:'panel',lod:'all'}],
    fine:[{geo:new THREE.BoxGeometry(),mat:'struct',lod:'all'}],cone:[{geo:cone,mat:'struct',lod:'all',shadow:true}],fieldgrass:[{geo:grass,mat:'field',lod:'all'}],ship:[{geo:ship(),mat:'prop',lod:'all',shadow:true}],
    sedan:v3(SEDAN),suv:v3(SUV),van:v3(VAN),bus:nf(bus(),bus(1)),truck:nf(truck(),truck(1)),tank:nf(tank(),tank(1)),traincar:nf(train(),train(1)),
    lamp:nf(lamp(),lamp(1)),signal:nf(signal(),signal(1)),jersey:[{geo:jersey(),mat:'prop',lod:'all'}],shelter:nf(shelter(),shelter(1)),container:nf(container(),container(1)),tankcyl:[{geo:tankcyl(),mat:'prop',lod:'all',shadow:true}],
    boat:nf(boat(),boat(1)),barge:[{geo:barge(),mat:'prop',lod:'all',shadow:true}],tail:[{geo:tail(),mat:'prop',lod:'all',shadow:true}],
    rubbleA:nf(rubble(1,64,true),rubble(1,12,true,1)),rubbleB:nf(rubble(7,34,false),rubble(7,9,false,1)),crater:[{geo:crater(),mat:'prop',lod:'all'}],
    treeA:[{geo:trunk(4,1,6),mat:'prop',lod:'near',shadow:true},{geo:leaves(96,2.3,9),mat:'leaf',lod:'near',shadow:true},{geo:leaves(20,3.6,9),mat:'leaf',lod:'far'}],
    treeB:nf(trunk(21,3,5),trunk(21,2,3))};
}
