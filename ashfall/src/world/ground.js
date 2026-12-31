// Ground meshes: 2 km regions in map coordinates (streets, blocks, fields, hills, beaches, woods), built and dropped as the jet moves.
import * as THREE from 'three';
import {net,facesIn,fillFace,land,beach,height,WATER_Y,DIST,power,typeAt,onRoad,headAt,heading,RES_Y,FRAME} from './plan.js';
import {arterials,SECTION,LAMP,BLK,S_ASPHALT,S_STREET,S_PAVING,S_LOT,S_GREEN,S_COBBLE,S_QUAY,S_TERRAIN,S_YARD,S_GARDEN,S_GRAVE,S_GOLF,S_SPORT,S_PARK,S_PARKING,S_DIRT,S_COURT,S_CROP,S_PASTURE,S_WOOD,S_TRACK,S_CANOPY,S_ALLOT} from './roads.js';
import {hyp,cut,ears,area,centroid} from './poly.js';
import {hash} from '../core/rng.js';
export const REG=2000;
const CAN={core:120,west:95,mid:36,old:17,ruin:58,port:12,ind:13,row:12,res:18,det:6,vil:7,farm:3,wood:3,hill:3};
// Growing typed arrays: finishing a region is a copy, not a conversion. Kerb faces go to the end of the index so that distant regions can leave them out.
class Buf{constructor(T,n){this.a=new T(n);this.n=0}
  /** Room for l more; returns where they go. */
  room(l){const n=this.n;if(n+l>this.a.length){const o=this.a;this.a=new o.constructor(Math.max(o.length*2,n+l));this.a.set(o)}this.n=n+l;return n}
  push(a,b,c,d,e,f){const six=d!==undefined,n=this.room(six?6:3),A=this.a;A[n]=a;A[n+1]=b;A[n+2]=c;if(six){A[n+3]=d;A[n+4]=e;A[n+5]=f}}}
class Surf{constructor(ox,oz){this.ox=ox;this.oz=oz;this.p=new Buf(Float32Array,36000);this.nn=new Buf(Int8Array,48000);this.a=new Buf(Float32Array,144000);this.i=new Buf(Uint32Array,48000);this.w=new Buf(Uint32Array,24000);this.v=0}
  vert(x,y,z,nx,ny,nz,t){let n=this.p.room(3),A=this.p.a;A[n]=x-this.ox;A[n+1]=y;A[n+2]=z-this.oz;n=this.nn.room(4);A=this.nn.a;A[n]=nx*127;A[n+1]=ny*127;A[n+2]=nz*127;A[n+3]=0;n=this.a.room(12);A=this.a.a;for(let k=0;k<12;k++)A[n+k]=t[k];return this.v++}
  mesh(mat){if(!this.v)return null;const v=this.v,g=new THREE.BufferGeometry(),A=new THREE.InterleavedBuffer(this.a.a.slice(0,v*12),12);g.setAttribute('position',new THREE.BufferAttribute(this.p.a.slice(0,v*3),3));g.setAttribute('normal',new THREE.BufferAttribute(this.nn.a.slice(0,v*4),4,true));
    g.setAttribute('aA',new THREE.InterleavedBufferAttribute(A,4,0));g.setAttribute('aB',new THREE.InterleavedBufferAttribute(A,4,4));g.setAttribute('aC',new THREE.InterleavedBufferAttribute(A,4,8));const n=this.i.n+this.w.n,I=v>65535?new Uint32Array(n):new Uint16Array(n);I.set(this.i.a.subarray(0,this.i.n));I.set(this.w.a.subarray(0,this.w.n),this.i.n);g.setIndex(new THREE.BufferAttribute(I,1));
    g.computeBoundingSphere();A.onUpload(free);for(const k of['position','normal'])g.attributes[k].onUpload(free);g.index.onUpload(free);const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.userData={ox:this.ox,oz:this.oz,top:this.i.n,all:n};return m}}
function free(){this.array=new this.array.constructor(0)}
const t12=new Float64Array(12);
const INNER={park:S_PARK,green:S_PARK,commons:S_PARK,square:S_COBBLE,island:S_GREEN,yard:S_YARD,tanks:S_YARD,stadium:S_PARKING,station:S_PAVING,cathedral:S_COBBLE,meridian:S_PAVING,wheel:S_PAVING,cemetery:S_GRAVE,golf:S_GOLF,sport:S_SPORT,retail:S_PARKING,hospital:S_PARK,campus:S_PARK,constr:S_DIRT,allot:S_ALLOT,copse:S_WOOD,wood:S_WOOD,heath:S_TERRAIN,crop:S_CROP,pasture:S_PASTURE,farmyard:S_DIRT};
const BY={core:S_PAVING,west:S_PAVING,mid:S_COURT,old:S_COBBLE,ruin:S_LOT,port:S_YARD,ind:S_LOT,row:S_GARDEN,res:S_COURT,det:S_GARDEN,vil:S_GARDEN};
// Generator: yields between small pieces of work so that the caller can spread it over frames.
export function* buildRegion(ix,iz,mat){const M=arterials(),x0=ix*REG,z0=iz*REG,x1=x0+REG,z1=z0+REG,S=new Surf(x0+REG/2,z0+REG/2),own=(x,z)=>x>=x0&&x<x1&&z>=z0&&z<z1,free0=(x,z)=>land(x,z)-beach(x,z);
  const wall=(ax,az,bx,bz,ya,yb,nx,nz,ty=S_QUAY,kerb)=>{t12.fill(0);t12[3]=1;t12[4]=ty;t12[6]=1e3;const l=hyp(bx-ax,bz-az),v=S.v;t12[1]=0;S.vert(ax,ya,az,nx,0,nz,t12);t12[1]=l;S.vert(bx,ya,bz,nx,0,nz,t12);S.vert(bx,yb,bz,nx,0,nz,t12);t12[1]=0;S.vert(ax,yb,az,nx,0,nz,t12);const I=kerb?S.w:S.i;if(-(bz-az)*nx+(bx-ax)*nz>0)I.push(v,v+1,v+2,v,v+2,v+3);else I.push(v,v+2,v+1,v,v+3,v+2)};
  const tri=(a,b,c,I=S.i)=>{const p=S.p.a,ux=p[b*3]-p[a*3],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vz=p[c*3+2]-p[a*3+2];if(uz*vx-ux*vz>0)I.push(a,b,c);else I.push(a,c,b)};
  // polygon at height y; f(i|-1,x,z,t) fills the attributes, vertices are [x,z]. Pieces near a shore are cut along it and get a quay wall.
  function emit(p,y,f,fast){const n=p.length;let mn=1e9;if(!fast)for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n],l=hyp(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.ceil(l/40));for(let j=0;j<k;j++)mn=Math.min(mn,free0(a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k)-22)}
    const T=n===3?[[0,1,2]]:n===4&&!fast?[[0,1,2],[0,2,3]]:n===4?[[0,1,2],[0,2,3]]:ears(p);
    if(fast||mn>0){const b=S.v;for(const q of p){f(q[0],q[1],t12);S.vert(q[0],y,q[1],0,1,0,t12)}for(const q of T)tri(b+q[0],b+q[1],b+q[2]);return}
    for(const q of T)shore(p[q[0]],p[q[1]],p[q[2]],y,f,0)}
  function shore(a,b,c,y,f,d){const la=hyp(b[0]-a[0],b[1]-a[1]),lb=hyp(c[0]-b[0],c[1]-b[1]),lc=hyp(a[0]-c[0],a[1]-c[1]),L=Math.max(la,lb,lc),fa=free0(a[0],a[1]),fb=free0(b[0],b[1]),fc=free0(c[0],c[1]),mn=Math.min(fa,fb,fc),mx=Math.max(fa,fb,fc);if(mx<-L*1.2)return;
    if(mn<L&&L>17&&d<16){const m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];if(la===L){const q=m(a,b);shore(a,q,c,y,f,d+1);shore(q,b,c,y,f,d+1)}else if(lb===L){const q=m(b,c);shore(a,b,q,y,f,d+1);shore(a,q,c,y,f,d+1)}else{const q=m(c,a);shore(a,b,q,y,f,d+1);shore(q,b,c,y,f,d+1)}return}
    if(mx<=0)return;const P=[a,b,c],F=[fa,fb,fc],o=[],ct=[];for(let i=0;i<3;i++){const j=(i+1)%3;if(F[i]>0)o.push(P[i]);if(F[i]>0!==F[j]>0){const t=F[i]/(F[i]-F[j]),q=[P[i][0]+(P[j][0]-P[i][0])*t,P[i][1]+(P[j][1]-P[i][1])*t];o.push(q);ct.push(q)}}
    const s=S.v;for(const q of o){f(q[0],q[1],t12);S.vert(q[0],y,q[1],0,1,0,t12)}for(let i=1;i<o.length-1;i++)tri(s,s+i,s+i+1);
    if(ct.length===2){const[p,q]=ct,l=hyp(q[0]-p[0],q[1]-p[1]);if(l>.05){let nx=(q[1]-p[1])/l,nz=-(q[0]-p[0])/l;const k=F[0]>0===(F[1]>0)?2:F[1]>0===(F[2]>0)?0:1,m=P[k],s=F[k]>0?-1:1;if(((m[0]-p[0])*nx+(m[1]-p[1])*nz)*s<0){nx=-nx;nz=-nz}wall(p[0],p[1],q[0],q[1],beach(p[0],p[1])>6?-1.4:-7,y,nx,nz)}}}
  // ---- arterials
  const inReg=(e)=>{for(const q of e.P)if(q[0]>x0-200&&q[0]<x1+200&&q[1]>z0-200&&q[1]<z1+200)return true;return false};
  for(const e of M.edges){const R=e.R,cls=R.cls;if(cls==='X'||!inReg(e))continue;yield;const sec=SECTION[cls],hs=R.hs,lp=LAMP[cls],fac=hs+(R.sw||6),mid=onRoad(R,(e.f0+e.f1)/2),tp=typeAt(mid[0],mid[1]),H0=CAN[tp]*(power(mid[0],mid[1])?1:-1);
    const env=s=>{if(!R.main)return H0;const p=onRoad(R,s);return CAN[typeAt(p[0],p[1])]*(power(p[0],p[1])?1:-1)};
    const quad=(c,d,v0,v1,y,ty,lc,W,a,b,hd,H)=>{const P=[onRoad(R,c,v0),onRoad(R,d,v0),onRoad(R,d,v1),onRoad(R,c,v1)],Q=[[c,v0],[d,v0],[d,v1],[c,v1]],m=lp?Math.floor(a/(2*lp[0]))*2*lp[0]:0,sp=lp?(cls==='C'?-lp[0]:lp[0]):0,lu=lp?(cls==='A'?21.6:cls==='F'?23:cls==='C'?9:lp[1]-3):0,ax=P[1][0]-P[0][0],az=P[1][1]-P[0][1],L2=ax*ax+az*az||1,bx=P[3][0]-P[0][0],bz=P[3][1]-P[0][1],B2=bx*bx+bz*bz||1;
      emit(P,y,(x,z,t)=>{const dx=x-P[0][0],dz=z-P[0][1];let s=0,v=0,hit=-1;for(let i=0;i<4;i++)if(Math.abs(x-P[i][0])+Math.abs(z-P[i][1])<1e-6)hit=i;if(hit>=0){s=Q[hit][0];v=Q[hit][1]}else{s=c+(d-c)*(dx*ax+dz*az)/L2;v=v0+(v1-v0)*(dx*bx+dz*bz)/B2}t[0]=v-lc;t[1]=s-a;t[2]=b-s;t[3]=W;t[4]=ty;t[5]=v;t[6]=fac;t[7]=H;t[8]=hd;t[9]=s-m;t[10]=sp;t[11]=lu})};
    // split [a,b] at the bends of the centre line
    const spans=(a,b)=>{const o=[a];for(const s of R.ss)if(s>a+3&&s<b-3)o.push(s);o.push(b);return o};
    const plainT=cls==='R'?S_LOT:S_ASPHALT;
    const flat=(a,b)=>{if(b-a<.05)return;const s=spans(a,b);for(let i=0;i<s.length-1;i++){const m=onRoad(R,(s[i]+s[i+1])/2);if(own(m[0],m[1]))quad(s[i],s[i+1],-hs,hs,0,plainT,0,60,a,b,headAt(R,(s[i]+s[i+1])/2),env(s[i]))}};
    // caps between the junction corners and the full-width stretch
    if(own(e.a.x,e.a.z)||own(e.b.x,e.b.z)||own(mid[0],mid[1])){const L=e.h[0].in,Q=e.h[1].in.slice().reverse(),hd=headAt(R,e.f0),f=(x,z,t)=>{t.fill(0);t[3]=60;t[4]=plainT;t[6]=fac;t[7]=H0;t[8]=hd;t[1]=t[2]=30;const p=e.a;t[5]=0};const S0=e.S;
      if(e.f1<0){if(own(mid[0],mid[1])||own(e.a.x,e.a.z))emit([...L,...Q.slice().reverse()].map(q=>q.slice()),0,f)}
      else for(const end of[0,1]){const n=end?e.b:e.a;if(!own(n.x,n.z))continue;const s=end?e.f1:e.f0,idx=S0.map((v,i)=>i).filter(i=>i>0&&i<S0.length-1&&(end?S0[i]>s:S0[i]<s)),A=onRoad(R,s,hs),B=onRoad(R,s,-hs);const l=end?[A,...idx.map(i=>L[i]),L[L.length-1]]:[A,...idx.reverse().map(i=>L[i]),L[0]],r=end?[Q[Q.length-1],...idx.slice().reverse().map(i=>Q[i]),B]:[Q[0],...idx.slice().reverse().map(i=>Q[i]),B];emit([...l,...r],0,f)}}
    if(e.f1<0)continue;let u=e.f0;
    for(const[a,b]of e.pieces){flat(u,a);u=b;const s=spans(a,b);for(let i=0;i<s.length-1;i++){const c=s[i],d=s[i+1],m=onRoad(R,(c+d)/2);if(!own(m[0],m[1]))continue;const hd=headAt(R,(c+d)/2),H=env(c);if(!sec){quad(c,d,-hs,hs,0,S_STREET,0,hs,a,b,hd,H);continue}
        for(const k of[-1,1])for(const[v0,v1,y,ty,lc,W]of sec){const mid=v0===0&&!lc,mm=mid?0:k*(lc??(v0+v1)/2),h=mid?v1:W??(v1-v0)/2;quad(c,d,k*v0,k*v1,y,ty,mm,h,a,b,hd,H);if(y>0&&free0(m[0],m[1])>hs+8){const E=[[c,k*v1,d,k*v1,k]];if(v0>0)E.push([c,k*v0,d,k*v0,-k]);const nx=-Math.sin(hd-Math.PI/2),nz=-Math.cos(hd-Math.PI/2);for(const[p,q,g,h2,w]of E){const A=onRoad(R,p,q),B=onRoad(R,g,h2);wall(A[0],A[1],B[0],B[1],0,y,nx*w,nz*w,S_PAVING,1)}
              for(const[en,sg]of[[c===a,-1],[d===b,1]])if(en){const s=sg<0?c:d,A=onRoad(R,s,k*v0),B=onRoad(R,s,k*v1);wall(A[0],A[1],B[0],B[1],0,y,-Math.sin(hd)*sg,-Math.cos(hd)*sg,S_PAVING,1)}}}}
      if(s.length>6)yield}
    flat(u,e.f1)}
  // ---- junctions
  for(const n of M.nodes){if(!own(n.x,n.z)||n.ring.length<3)continue;const c=n.out[0].e.R.cls;if(n.out.every(h=>h.e.R.cls==='X'))continue;const H=CAN[typeAt(n.x,n.z)]*(power(n.x,n.z)?1:-1);emit(n.ring.map(q=>q.slice()),0,(x,z,t)=>{t.fill(0);t[1]=t[2]=30;t[3]=60;t[6]=45;t[7]=H});
    if(n.rb){const P=[];for(let i=0;i<14;i++)P.push([n.x+Math.cos(i/14*6.2832)*n.rb,n.z+Math.sin(i/14*6.2832)*n.rb]);for(let i=0;i<14;i++){const A=P[i],B=P[(i+1)%14];emit([A,B,[n.x,n.z]],.2,(x,z,t)=>{t.fill(0);t[0]=n.rb-hyp(x-n.x,z-n.z);t[1]=i*3;t[2]=99;t[3]=.35;t[4]=BLK+S_GREEN;t[6]=1e3;t[7]=H});const mx=(A[0]+B[0])/2-n.x,mz=(A[1]+B[1])/2-n.z,l=hyp(mx,mz);wall(A[0],A[1],B[0],B[1],0,.2,mx/l,mz/l,S_PAVING)}}}
  yield;
  // ---- faces
  for(const F of facesIn(x0,z0,x1,z1)){const D=F.data||(yield* fillFace(F));let tick=0;
    for(const s of D.strips){const b=s.bb;if(b[1]<x0||b[0]>x1||b[3]<z0||b[2]>z1||!own(s.c[0],s.c[1]))continue;if(++tick%5===0)yield;const R=s.road,cls=R.cls,hs=R.hs,H=CAN[s.t]*(power(s.c[0],s.c[1])?1:-1);
      if(cls==='T'){track(s);continue}
      const lp=LAMP[cls],uvp=s.uvp||=s.uv.map((q,i)=>[q[0],q[1],s.p[i][0],s.p[i][1]]);const mk=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t],e0=uvp.map(()=>null);
      const put=(Q,ty,W,a,b)=>{const P=Q.p.map(q=>[q[2],q[3]]),hd=headAt(R,(a+b)/2),m=lp?Math.floor(a/(2*lp[0]))*2*lp[0]:0;
        // plan coordinates at an arbitrary point: exact at the corners, nearest corner frame elsewhere
        const co=Math.cos(hd),si=Math.sin(hd);emit(P,0,(x,z,t)=>{let u=0,v=0,b0=1e9;for(let i=0;i<P.length;i++){const dx=x-P[i][0],dz=z-P[i][1],d=dx*dx+dz*dz;if(d<b0){b0=d;const f=-dx*si-dz*co,r=dx*co-dz*si;u=Q.p[i][0]+f;v=Q.p[i][1]+r;if(d<1e-8)break}}t[0]=v;t[1]=u-a;t[2]=b-u;t[3]=W;t[4]=ty;t[5]=v;t[6]=hs+6;t[7]=H;t[8]=hd;t[9]=u-m;t[10]=lp?-lp[0]:0;t[11]=cls==='S'?4.2:9})};
      let rest=[{p:uvp,e:e0}];const iv=[];if(cls==='L'||R.cob||!s.pieces.length)iv.push([s.s1+9,cls==='L'||R.cob?S_COBBLE:S_ASPHALT]);else{for(const[a,b]of s.pieces){iv.push([a,S_ASPHALT]);iv.push([b,S_STREET])}iv.push([s.s1+9,S_ASPHALT])}
      let a=s.s0;for(const[b,ty]of iv){const lo=[],hi=[];for(const Q of rest){const[p,q]=cut(Q,1,0,b,null,mk);lo.push(...p);hi.push(...q)}for(const Q of lo)if(Q.p.length>2)put(Q,ty,ty===S_STREET?hs:ty===S_COBBLE?hs:60,a,b);rest=hi;a=b;if(!rest.length)break}}
    for(const b of D.blocks){const dr=b.rural||b.A>1.5e5&&b.kind!=='tanks'&&b.kind!=='stadium';if(!own(b.c[0],b.c[1])){if(!dr)continue;let a=1e9,c=-1e9,d=1e9,e=-1e9;for(const q of b.p){a=Math.min(a,q[0]);c=Math.max(c,q[0]);d=Math.min(d,q[1]);e=Math.max(e,q[1])}if(c<x0||a>x1||e<z0||d>z1)continue}if(++tick%4===0||b.shore||b.rural)yield;const inner=INNER[b.kind]??BY[b.t]??S_GREEN;if(dr){yield* drape(b,inner);continue}
      const n=b.p.length,H=CAN[b.t]*(b.pw?1:-1),K=DIST[b.t],[cx,cz]=b.c;let star=true;for(let i=0;i<n&&star;i++){const p=b.p[i],q=b.p[(i+1)%n];if((q[0]-p[0])*(cz-p[1])-(q[1]-p[1])*(cx-p[0])<=0)star=false}
      const far=!b.shore;if(!star)emit(b.p.map(q=>[q[0],q[1]]),.15,(x,z,t)=>{t.fill(0);t[0]=30;t[1]=x*.7+z*.7;t[2]=99;t[3]=3;t[4]=BLK+inner;t[6]=1e3;t[7]=H;t[11]=b.seed%97},far);
      for(let i=0;i<n;i++){const A=b.p[i],B=b.p[(i+1)%n],ex=B[0]-A[0],ez=B[1]-A[1],l=hyp(ex,ez);if(l<.05)continue;const dx=ex/l,dz=ez/l,R=b.e[i],sw=R?Math.max(R.sw||0,K.sw||2):.3;
        if(star)emit([A,B,b.c],.15,(x,z,t)=>{t[0]=-(x-A[0])*dz+(z-A[1])*dx;t[1]=(x-A[0])*dx+(z-A[1])*dz+(i*37%60);t[2]=99;t[3]=sw;t[4]=BLK+inner;t[5]=0;t[6]=1e3;t[7]=H;t[8]=t[9]=t[10]=0;t[11]=b.seed%97},far);
        if(far||land(A[0],A[1])>beach(A[0],A[1])&&land(B[0],B[1])>beach(B[0],B[1]))wall(A[0],A[1],B[0],B[1],0,.15,dz,-dx,S_PAVING,1)}}}
  // farm track following the terrain, with short skirts
  function track(s){const R=s.road,n=Math.max(1,Math.ceil(s.s1/40));for(let i=0;i<n;i++){const a=s.s1*i/n,b=s.s1*(i+1)/n,P=[onRoad(R,a,-2.3),onRoad(R,b,-2.3),onRoad(R,b,2.3),onRoad(R,a,2.3)],v=S.v;if(free0(P[0][0],P[0][1])<6||free0(P[1][0],P[1][1])<6)continue;P.forEach((q,k)=>{t12.fill(0);t12[0]=k<2?-2.3:2.3;t12[1]=k===1||k===2?b:a;t12[2]=99;t12[3]=2.3;t12[4]=S_TRACK;t12[6]=1e3;S.vert(q[0],height(q[0],q[1])+.09,q[1],0,1,0,t12)});tri(v,v+1,v+2);tri(v,v+2,v+3)}}
  // anything that lies on the terrain: clipped to a 50 m grid (100 m where the land is flat)
  function* drape(b,inner){let C=50;const bb=[1e9,-1e9,1e9,-1e9];let hm=0;for(const q of b.p){bb[0]=Math.min(bb[0],q[0]);bb[1]=Math.max(bb[1],q[0]);bb[2]=Math.min(bb[2],q[1]);bb[3]=Math.max(bb[3],q[1]);hm=Math.max(hm,Math.abs(height(q[0],q[1])))}if(hm<.02&&!b.shore&&Math.abs(height(b.c[0],b.c[1]))<.02&&b.kind!=='wood'&&b.A<1.2e5)C=2000;
    const tall=b.kind==='wood'||b.kind==='copse'&&b.A>4e3,ang=(b.seed%314)/100,e=20,P0=b.p.map(q=>[q[0],q[1]]),nor=(x,z)=>{const dx=(height(x+e,z)-height(x-e,z))/(2*e),dz=(height(x,z+e)-height(x,z-e))/(2*e),l=1/Math.hypot(dx,1,dz);return[-dx*l,l,-dz*l]};
    const at=(x,z,ty)=>{t12.fill(0);t12[0]=20;t12[1]=x;t12[3]=.1;t12[4]=ty;t12[5]=b.seed%97;t12[6]=1e3;t12[7]=-3;t12[8]=ang};
    const i0=Math.floor(Math.max(bb[0],x0)/C),i1=Math.floor((Math.min(bb[1],x1)-1e-3)/C),j0=Math.floor(Math.max(bb[2],z0)/C),j1=Math.floor((Math.min(bb[3],z1)-1e-3)/C),grid=new Map();
    const clip=(P,a,c,d)=>{const o=[];for(let i=0,n=P.length;i<n;i++){const p=P[i],q=P[(i+1)%n],s=(p[a]-c)*d,t=(q[a]-c)*d;if(s>=0)o.push(p);if(s>=0!==t>=0){const k=s/(s-t);o.push([p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k])}}return o};
    const vtx=(x,z,h,ty)=>{const k=(Math.round(x*16)*1048576+Math.round(z*16))*2+(h?1:0);let v=grid.get(k);if(v===undefined){const y=height(x,z),N=nor(x,z);at(x,z,ty);let up=h;if(h){t12[9]=y;t12[10]=h}v=S.vert(x,y+(h||0),z,N[0],N[1],N[2],t12);grid.set(k,v)}return v};
    const cell=(P,h,ty)=>{for(const q of P.length<4?[[0,1,2]]:ears(P)){const T=q.map(i=>vtx(P[i][0],P[i][1],h,ty));tri(T[0],T[1],T[2])}};
    if(C>=2000){if(own(b.c[0],b.c[1]))cell(P0,0,inner);return}
    const col=[];for(let i=i0;i<=i1;i++){let Q=clip(P0,0,i*C,1);if(Q.length>2)Q=clip(Q,0,(i+1)*C,-1);if(Q.length<3)continue;yield;for(let j=j0;j<=j1;j++){let R=clip(Q,1,j*C,1);if(R.length>2)R=clip(R,1,(j+1)*C,-1);if(R.length<3||Math.abs(area(R))<.4)continue;const m=centroid(R);if(b.shore&&height(m[0],m[1])<-7.5&&land(m[0],m[1])<-C)continue;cell(R,0,inner);if(tall&&land(m[0],m[1])>25)cell(R,9+(b.seed%5),S_CANOPY)}}
    // woodland edge
    if(tall)for(let i=0,n=P0.length;i<n;i++){const A=P0[i],B=P0[(i+1)%n],l=hyp(B[0]-A[0],B[1]-A[1]),m=Math.max(1,Math.ceil(l/50)),nx=(B[1]-A[1])/l,nz=-(B[0]-A[0])/l;for(let k=0;k<m;k++){const p=[A[0]+(B[0]-A[0])*k/m,A[1]+(B[1]-A[1])*k/m],q=[A[0]+(B[0]-A[0])*(k+1)/m,A[1]+(B[1]-A[1])*(k+1)/m];if(!own((p[0]+q[0])/2,(p[1]+q[1])/2)||land(p[0],p[1])<25)continue;const v=S.v,hh=9+(b.seed%5);for(const[c,h]of[[p,0],[q,0],[q,hh],[p,hh]]){const y=height(c[0],c[1]);at(c[0],c[1],S_CANOPY);t12[9]=y;t12[10]=h;S.vert(c[0],y+h,c[1],nx,.25,nz,t12)}if(-(q[1]-p[1])*nx+(q[0]-p[0])*nz>0)S.i.push(v,v+1,v+2,v,v+2,v+3);else S.i.push(v,v+2,v+1,v,v+3,v+2)}}}
  // ---- beaches: from the land edge into the water
  {const C=25,N=REG/C,F=new Float32Array((N+1)*(N+1));let any=false;for(let j=0;j<=N;j++){if(j%8===0)yield;for(let i=0;i<=N;i++){const x=x0+i*C,z=z0+j*C,l=land(x,z),b=beach(x,z);F[j*(N+1)+i]=b<4||l<-75?-1e3:b-l;if(l<b&&b>=4&&l>-75)any=true}}
    if(any){const V=new Map(),vx=(x,z)=>{const k=Math.round(x*8)*262144+Math.round(z*8);let v=V.get(k);if(v===undefined){t12.fill(0);t12[3]=1;t12[4]=S_TERRAIN;t12[6]=1e3;t12[7]=-3;v=S.vert(x,Math.min(.12,height(x,z)),z,0,1,0,t12);V.set(k,v)}return v};
      for(let j=0;j<N;j++){if(j%4===0)yield;for(let i=0;i<N;i++){const k=j*(N+1)+i,f=[F[k],F[k+1],F[k+N+2],F[k+N+1]];if(f.every(v=>v<=0))continue;const X=x0+i*C,Z=z0+j*C,q=[[X,Z],[X+C,Z],[X+C,Z+C],[X,Z+C]],m=f.map(v=>v<-900?-30:v),t=typeAt(X,Z);for(const T of[[0,2,1],[0,3,2]]){const o=[];for(let a=0;a<3;a++){const A=T[a],B=T[(a+1)%3];if(m[A]>-4)o.push(q[A]);if(m[A]>-4!==m[B]>-4){const t=(m[A]+4)/(m[A]-m[B]);o.push([q[A][0]+(q[B][0]-q[A][0])*t,q[A][1]+(q[B][1]-q[A][1])*t])}}if(o.length<3)continue;const v=o.map(p=>vx(p[0],p[1]));for(let a=1;a<v.length-1;a++)tri(v[0],v[a],v[a+1])}}}}}
  yield;return S.mesh(mat)}
