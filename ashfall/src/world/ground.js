// Ground meshes: 2 km regions in map coordinates (city streets + blocks + beach + hills), built on demand; plus the coarse land beyond the map.
import * as THREE from 'three';
import {plan,land,height,CITY,BEACH,WATER_Y,DIST,power,districtType,roadCoord,clip,HS,heading,RES_Y,DAM} from './plan.js';
import {SECTION,LAMP,S_ASPHALT,S_STREET,S_LOT,S_GREEN,S_PAVING,S_COBBLE,S_QUAY,S_TERRAIN,S_YARD} from './roads.js';
export const REG=2000;
const CAN={core:120,west:95,mid:40,old:19,ruin:58,port:12,ind:15,res:16,sub:7};
// Growing typed arrays: finishing a region is a copy, not a conversion.
class Surf{constructor(ox,oz){this.ox=ox;this.oz=oz;this.cap=8192;this.p=new Float32Array(this.cap*3);this.n=new Int8Array(this.cap*4);this.a=new Float32Array(this.cap*12);this.ix=new Uint16Array(24576);this.ni=0;this.v=0;const S=this;this.i={push(){let n=S.ni;const l=arguments.length;if(n+l>S.ix.length){const o=S.ix;S.ix=new o.constructor(o.length*2);S.ix.set(o)}for(let k=0;k<l;k++)S.ix[n++]=arguments[k];S.ni=n}}}
  vert(x,y,z,nx,ny,nz,t){const v=this.v;if(v===this.cap){this.cap*=2;for(const[k,m]of[['p',3],['n',4],['a',12]]){const o=this[k];this[k]=new o.constructor(this.cap*m);this[k].set(o)}}if(v===65535&&this.ix instanceof Uint16Array)this.ix=new Uint32Array(this.ix);
    let k=v*3;this.p[k]=x-this.ox;this.p[k+1]=y;this.p[k+2]=z-this.oz;k=v*4;this.n[k]=nx*127;this.n[k+1]=ny*127;this.n[k+2]=nz*127;k=v*12;for(let i=0;i<12;i++)this.a[k+i]=t[i];return this.v++}
  mesh(mat){if(!this.v)return null;const v=this.v,g=new THREE.BufferGeometry(),A=new THREE.InterleavedBuffer(this.a.slice(0,v*12),12);g.setAttribute('position',new THREE.BufferAttribute(this.p.slice(0,v*3),3));g.setAttribute('normal',new THREE.BufferAttribute(this.n.slice(0,v*4),4,true));
    g.setAttribute('aA',new THREE.InterleavedBufferAttribute(A,4,0));g.setAttribute('aB',new THREE.InterleavedBufferAttribute(A,4,4));g.setAttribute('aC',new THREE.InterleavedBufferAttribute(A,4,8));g.setIndex(new THREE.BufferAttribute(this.ix.slice(0,this.ni),1));g.computeBoundingSphere();A.onUpload(free);for(const k of['position','normal'])g.attributes[k].onUpload(free);g.index.onUpload(free);const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.userData.ox=this.ox;m.userData.oz=this.oz;return m}}
function free(){this.array=new this.array.constructor(0)}
const t12=new Float64Array(12);
// Generator: yields between small pieces of work so that the caller can spread it over frames.
export function* buildRegion(ix,iz,mat){const pl=plan(),x0=ix*REG,z0=iz*REG,x1=x0+REG,z1=z0+REG,S=new Surf(x0+REG/2,z0+REG/2),lim=z=>z<BEACH.z?BEACH.w:0;
  const own=(x,z)=>x>=x0&&x<x1&&z>=z0&&z<z1;
  const wall=(ax,az,bx,bz,ya,yb,nx,nz,ty=S_QUAY)=>{t12.fill(0);t12[3]=1;t12[0]=0;t12[4]=ty;t12[6]=1e3;const l=Math.hypot(bx-ax,bz-az),v=[];for(const[x,y,z,s]of[[ax,ya,az,0],[bx,ya,bz,l],[bx,yb,bz,l],[ax,yb,az,0]]){t12[1]=s;v.push(S.vert(x,y,z,nx,0,nz,t12))}
    if((-(bz-az))*nx+(bx-ax)*nz>0)S.i.push(v[0],v[1],v[2],v[0],v[2],v[3]);else S.i.push(v[0],v[2],v[1],v[0],v[3],v[2])};
  // convex polygon at height y; f(x,z,t) fills the attributes. Pieces near a shore are cut along it and get a quay wall.
  function emit(p,y,f){let mn=1e9;const n=p.length;for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.ceil(l/34));for(let j=0;j<k;j++){const x=a[0]+(b[0]-a[0])*j/k,z=a[1]+(b[1]-a[1])*j/k;mn=Math.min(mn,land(x,z)-lim(z)-18)}}
    if(mn>0){const b=S.v;for(const q of p){f(q[0],q[1],t12);S.vert(q[0],y,q[1],0,1,0,t12)}for(let i=1;i<n-1;i++)tri(b,b+i,b+i+1);return}
    for(let i=1;i<n-1;i++)shore(p[0],p[i],p[i+1],y,f,0)}
  const tri=(a,b,c)=>{const p=S.p,ux=p[b*3]-p[a*3],uz=p[b*3+2]-p[a*3+2],vx=p[c*3]-p[a*3],vz=p[c*3+2]-p[a*3+2];if(uz*vx-ux*vz>0)S.i.push(a,b,c);else S.i.push(a,c,b)};
  function shore(a,b,c,y,f,d){const la=Math.hypot(b[0]-a[0],b[1]-a[1]),lb=Math.hypot(c[0]-b[0],c[1]-b[1]),lc=Math.hypot(a[0]-c[0],a[1]-c[1]),L=Math.max(la,lb,lc),fa=land(a[0],a[1])-lim(a[1]),fb=land(b[0],b[1])-lim(b[1]),fc=land(c[0],c[1])-lim(c[1]),mn=Math.min(fa,fb,fc),mx=Math.max(fa,fb,fc);if(mx<-L)return;
    if(mn<L&&L>17&&d<14){const m=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];if(la===L){const q=m(a,b);shore(a,q,c,y,f,d+1);shore(q,b,c,y,f,d+1)}else if(lb===L){const q=m(b,c);shore(a,b,q,y,f,d+1);shore(a,q,c,y,f,d+1)}else{const q=m(c,a);shore(a,b,q,y,f,d+1);shore(q,b,c,y,f,d+1)}return}
    if(mx<=0)return;const P=[a,b,c],F=[fa,fb,fc],o=[],cut=[];for(let i=0;i<3;i++){const j=(i+1)%3;if(F[i]>0)o.push(P[i]);if(F[i]>0!==F[j]>0){const t=F[i]/(F[i]-F[j]),q=[P[i][0]+(P[j][0]-P[i][0])*t,P[i][1]+(P[j][1]-P[i][1])*t];o.push(q);cut.push(q)}}
    const s=S.v;for(const q of o){f(q[0],q[1],t12);S.vert(q[0],y,q[1],0,1,0,t12)}for(let i=1;i<o.length-1;i++)tri(s,s+i,s+i+1);
    if(cut.length===2){const[p,q]=cut,l=Math.hypot(q[0]-p[0],q[1]-p[1]);if(l>.05){let nx=(q[1]-p[1])/l,nz=-(q[0]-p[0])/l;const k=F[0]>0===(F[1]>0)?2:F[1]>0===(F[2]>0)?0:1,m=P[k],s=F[k]>0?-1:1;if(((m[0]-p[0])*nx+(m[1]-p[1])*nz)*s<0){nx=-nx;nz=-nz}wall(p[0],p[1],q[0],q[1],lim(p[1])?-1.2:-7,y,nx,nz)}}}
  // ---- roads
  let tick=0;for(const s of pl.strips){if(!own(s.c[0],s.c[1])&&!(s.s1-s.s0>900))continue;if(++tick%6===0||s.s1-s.s0>900)yield;const long=s.s1-s.s0>900,R=s.road,cls=R.cls,hd=heading(R.dx,R.dz),off=R.x*R.dx+R.z*R.dz,sec=SECTION[cls],hs=R.hs,lp=LAMP[cls],fac=hs+(R.sw||6);
    // long avenues are divided among the regions they cross
    const bit=(a,b)=>{const p=[R.x+R.dx*(a+b)/2,R.z+R.dz*(a+b)/2];return!long||own(p[0],p[1])},sub=(a,b)=>{const o=[];const n=long?Math.max(1,Math.ceil((b-a)/300)):1;for(let i=0;i<n;i++){const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n;if(bit(u,v))o.push([u,v])}return o};
    const env=(a,b)=>{const x=R.x+R.dx*(a+b)/2,z=R.z+R.dz*(a+b)/2;return[CAN[R.main?districtType(x,z):s.t],R.main?power(x,z):power(s.c[0],s.c[1])]};
    const attr=(ty,k,lc,W,a,b,e)=>{const m=lp?Math.floor(a/(2*lp[0]))*2*lp[0]:0,H=(e[0])*(e[1]?1:-1),sp=lp?(cls==='S'||cls==='C'?-lp[0]:lp[0]):0,lu=lp?(cls==='A'?21.6:cls==='F'?23:cls==='S'?4.2:cls==='C'?9:lp[1]-3):0;return(x,z,t)=>{const u=(x-R.x)*R.dx+(z-R.z)*R.dz,v=(x-R.x)*R.nx+(z-R.z)*R.nz;t[0]=v-k*lc;t[1]=u-a;t[2]=b-u;t[3]=W;t[4]=ty;t[5]=v;t[6]=fac;t[7]=H;t[8]=hd;t[9]=u-m;t[10]=sp;t[11]=lu}};
    const cutS=(a,b)=>{let Q={p:s.p,e:s.p};Q=clip(Q,R.dx,R.dz,off+b,null);return Q&&clip(Q,-R.dx,-R.dz,-(off+a),null)};
    let u=s.s0-1;const plain=(a,b)=>{if(b-a<.02)return;for(const[c,d]of sub(a,b)){const Q=cutS(c,d);if(Q)emit(Q.p,0,attr(cls==='R'?S_LOT:cls==='L'?S_COBBLE:S_ASPHALT,1,0,60,c,d,env(c,d)))}};
    if(cls==='L'||s.t==='old'&&!R.main&&R.cob){for(const[c,d]of sub(s.s0-1,s.s1+1)){const Q=cutS(c,d);if(Q)emit(Q.p,0,attr(S_COBBLE,1,0,hs,c,d,env(c,d)))}continue}
    for(const[a,b]of s.pieces||[]){if(long)yield;plain(u,a);u=b;for(const[c,d]of sub(a,b)){const e=env(a,b),rect=(v0,v1)=>[[c,v0],[d,v0],[d,v1],[c,v1]].map(q=>[R.x+R.dx*q[0]+R.nx*q[1],R.z+R.dz*q[0]+R.nz*q[1]]);
        if(!sec){const f=attr(S_STREET,1,0,hs,a,b,e);emit(rect(-hs,hs),0,f);continue}
        for(const k of[-1,1])for(const[v0,v1,y,ty,lc,W]of sec){const mid=v0===0&&!lc,m=mid?0:lc??(v0+v1)/2,h=mid?v1:W??(v1-v0)/2;emit(rect(k*v0,k*v1),y,attr(ty,k,m,h,a,b,e));
          if(y>0){const P=q=>[R.x+R.dx*q[0]+R.nx*q[1],R.z+R.dz*q[0]+R.nz*q[1]],dry=[[c,v0],[d,v0],[(c+d)/2,v0]].every(q=>{const p=P([q[0],k*q[1]]);return land(p[0],p[1])>lim(p[1])+3});if(dry){const E=[[c,k*v1,d,k*v1,k*R.nx,k*R.nz]];if(v0>0)E.push([c,k*v0,d,k*v0,-k*R.nx,-k*R.nz]);if(c===a)E.push([c,k*v0,c,k*v1,-R.dx,-R.dz]);if(d===b)E.push([d,k*v0,d,k*v1,R.dx,R.dz]);for(const[s0,q0,s1,q1,nx,nz]of E){const A=P([s0,q0]),B=P([s1,q1]);wall(A[0],A[1],B[0],B[1],0,y,nx,nz,S_PAVING)}}}}}}
    plain(u,s.s1+1)}
  // ---- blocks: a fan whose first attribute is the exact distance to the block's own edge
  for(const b of pl.blocks){if(!own(b.c[0],b.c[1]))continue;if(++tick%5===0||b.shore)yield;const K=DIST[b.t],ty=10+(b.kind==='park'||b.kind==='island'?S_GREEN:b.kind==='yard'?S_YARD:b.kind==='stadium'||b.kind==='station'||b.kind==='meridian'||b.kind==='cathedral'||b.kind==='wheel'?S_PAVING:b.kind==='tanks'?S_YARD:b.t==='old'?S_COBBLE:b.kind==='built'&&(b.t==='res'||b.t==='sub')?S_GREEN:b.t==='core'||b.t==='west'?S_PAVING:S_LOT),n=b.p.length,H=CAN[b.t]*(b.pw?1:-1);
    for(let i=0;i<n;i++){const A=b.p[i],B=b.p[(i+1)%n],ex=B[0]-A[0],ez=B[1]-A[1],l=Math.hypot(ex,ez);if(l<.05)continue;const dx=ex/l,dz=ez/l,ix=-dz,iz=dx,sg=(b.c[0]-A[0])*ix+(b.c[1]-A[1])*iz>0?1:-1,R=b.e[i],sw=Math.max(R?.sw||0,K.sw);
      emit([A,B,b.c],.15,(x,z,t)=>{t[0]=((x-A[0])*ix+(z-A[1])*iz)*sg;t[1]=(x-A[0])*dx+(z-A[1])*dz;t[2]=99;t[3]=sw;t[4]=ty;t[5]=0;t[6]=1e3;t[7]=H;t[8]=0;t[9]=t[10]=t[11]=0});
      if(!b.shore)wall(A[0],A[1],B[0],B[1],0,.15,-ix*sg,-iz*sg,S_PAVING);else if(land(A[0],A[1])>lim(A[1])&&land(B[0],B[1])>lim(B[1]))wall(A[0],A[1],B[0],B[1],0,.15,-ix*sg,-iz*sg,S_PAVING)}}
  yield;yield* terrain(S,x0,z0,x1,z1,x1<=-5900||x0<-5900?50:100,true);const m=S.mesh(mat);return m}
// land outside the city polygon and the beach strip: a height field clipped to the area the streets do not cover
const outD=(x,z)=>{let d=-1e9;const p=CITY.p;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],ex=b[0]-a[0],ez=b[1]-a[1];d=Math.max(d,-(ex*(z-a[1])-ez*(x-a[0]))/Math.hypot(ex,ez))}return d};
function* terrain(S,x0,z0,x1,z1,C,beach){const cov=(x,z)=>{const o=outD(x,z);if(!beach||z>BEACH.z)return o;return Math.max(o,BEACH.w-land(x,z))};
  const N=Math.round((x1-x0)/C),M=Math.round((z1-z0)/C),F=[],Y=[];for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){const x=x0+i*C,z=z0+j*C;F.push(cov(x,z));Y.push(null)}yield;const y=(k,x,z)=>Y[k]??=height(x,z);const cache=new Map();
  const vert=(x,z)=>{const key=Math.round(x*8)*262144+Math.round(z*8);let v=cache.get(key);if(v!==undefined)return v;const h=height(x,z),e=C*.5,dx=(height(x+e,z)-height(x-e,z))/(2*e),dz=(height(x,z+e)-height(x,z-e))/(2*e),l=1/Math.hypot(dx,1,dz);t12.fill(0);t12[3]=1;t12[4]=S_TERRAIN;t12[5]=land(x,z)>400?1:0;t12[6]=1e3;v=S.vert(x,h,z,-dx*l,l,-dz*l,t12);cache.set(key,v);return v};
  for(let j=0;j<M;j++)for(let i=0;i<N;i++){if(i%20===0)yield;const k=j*(N+1)+i,f=[F[k],F[k+1],F[k+N+2],F[k+N+1]];if(f.every(v=>v<=0))continue;const X=x0+i*C,Z=z0+j*C;if(y(k,X,Z)<-7.5&&y(k+1,X+C,Z)<-7.5&&y(k+N+1,X,Z+C)<-7.5&&y(k+N+2,X+C,Z+C)<-7.5)continue;const q=[[X,Z],[X+C,Z],[X+C,Z+C],[X,Z+C]];
    for(const T of[[0,2,1],[0,3,2]]){const o=[];for(let a=0;a<3;a++){const A=T[a],B=T[(a+1)%3];if(f[A]>0)o.push(q[A]);if(f[A]>0!==f[B]>0){const t=f[A]/(f[A]-f[B]);o.push([q[A][0]+(q[B][0]-q[A][0])*t,q[A][1]+(q[B][1]-q[A][1])*t])}}if(o.length<3)continue;const v=o.map(p=>vert(p[0],p[1]));for(let a=1;a<v.length-1;a++)S.i.push(v[0],v[a],v[a+1])}}}
// coarse land from the map edge to the horizon
export function farLand(mat){const S=new Surf(0,0);const E=18000,I=8000;for(const a of[[-E,-E,-I,E],[I,-E,E,E],[-I,-E,I,-I],[-I,I,I,E]])for(const _ of terrain(S,...a,500,false));const m=S.mesh(mat);if(m)m.name='far-land';return m}
