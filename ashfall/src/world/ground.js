// Ground of one block: extrudes the cross-section along the curved course, plus the crossing in front of it. One mesh for land, one for water.
import * as THREE from 'three';
import {section,S_ASPHALT,S_STREET,S_WATER,S_PAVING,S_QUAY,WATER_Y,FAR_U} from './dress.js';
import {point,course} from './layout.js';

export class Surf{constructor(){this.p=[];this.n=[];this.a=[];this.b=[];this.q=[];this.i=[];this.v=0}
  vert(x,y,z,nx,ny,nz,a0,a1,a2,a3,b0,b1,b2,b3,h){this.p.push(x,y,z);this.n.push(nx,ny,nz);this.a.push(a0,a1,a2,a3);this.b.push(b0,b1,b2,b3);this.q.push(x,z,h);return this.v++}
  quad(a,b,c,d){this.i.push(a,b,c,a,c,d)}
  // zWrap: added to local z for the noise coordinate (true z, wrapped)
  pack(zWrap){const q=new Float32Array(this.q);for(let i=1;i<q.length;i+=3)q[i]+=zWrap;return{v:this.v,p:new Float32Array(this.p),n:new Float32Array(this.n),a:new Float32Array(this.a),b:new Float32Array(this.b),q,i:new Uint16Array(this.i)}}
}
// Merge packed blocks into one mesh (or null).
export function surfMesh(list,mat){list=list.filter(s=>s.v);if(!list.length)return null;const g=new THREE.BufferGeometry(),cat=(k,T)=>{const o=new T(list.reduce((a,s)=>a+s[k].length,0));let n=0;for(const s of list){o.set(s[k],n);n+=s[k].length}return o};
  for(const[name,k,n]of[['position','p',3],['normal','n',3],['aA','a',4],['aB','b',4],['aP','q',3]])g.setAttribute(name,new THREE.BufferAttribute(cat(k,Float32Array),n));
  const ix=cat('i',Uint16Array);let v=0,n=0;for(const s of list){if(v)for(let k=n;k<n+s.i.length;k++)ix[k]+=v;n+=s.i.length;v+=s.v}g.setIndex(new THREE.BufferAttribute(ix,1));
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;return m}
const T={x:0,heading:0},P=[0,0];

export function groundBlock(b,z0,land,water){ // z0: true z of the chunk origin (= -s0)
  const at=(s,u)=>{point(s,u,P);P[1]-=z0;return P},can=b.canyon,hw=b.hw,len=b.sb-b.sa,N=Math.max(2,Math.ceil(len/13));
  // vertical face from (s0,u0) to (s1,u1) between heights ya<yb, facing (nx,nz)
  const wall=(s0,u0,s1,u1,ya,yb,nx,nz,uu)=>{if(yb-ya<.02)return;const v=[];for(const[s,u,y]of[[s0,u0,ya],[s1,u1,ya],[s1,u1,yb],[s0,u0,yb]]){at(s,u);v.push(land.vert(P[0],y,P[1],nx,0,nz,0,s-b.sa,99,1,S_QUAY,uu??u,hw,can,course(s,T).heading))}
    const o=land.p,a=v[0]*3,c=v[1]*3,d=v[2]*3,ex=o[c]-o[a],ez=o[c+2]-o[a+2],fy=o[d+1]-o[c+1];// n = e x f with f=(0,fy,0): (-ez*fy, 0, ex*fy)
    if(-ez*fy*nx+ex*fy*nz>0)land.quad(...v);else land.quad(v[0],v[3],v[2],v[1])};
  const strip=(S,k,[u0,u1,y,ty,lc,hwd],s0,s1,n,A0=0)=>{const mid=lc??(u0+u1)/2,W=hwd??(u1-u0)/2,L=s1-s0;let p=-1;for(let i=0;i<=n;i++){const s=s0+L*i/n,h=course(s,T).heading;at(s,k*u0);const a=S.vert(P[0],y,P[1],0,1,0,k*(u0-mid),i/n*L,L-i/n*L,W,ty,k*u0,hw,can,h);at(s,k*u1);const c=S.vert(P[0],y,P[1],0,1,0,k*(u1-mid),i/n*L,L-i/n*L,W,ty,k*u1,hw,can,h);
      if(p>=0){if(k>0)S.quad(p,p+1,c,a);else S.quad(p,a,c,p+1)}p=a}};
  for(const k of[-1,1]){const sec=section(b,k);let prev=null;
    for(const q of sec){const[u0,u1,y,ty]=q,n=u0>=hw+100?Math.ceil(N/2):N;strip(ty===S_WATER?water:land,k,q,b.sa,b.sb,n);
      if(prev&&Math.abs(prev[2]-y)>.02){const lo=Math.min(prev[2],y),hi=Math.max(prev[2],y),dir=prev[2]>y?1:-1;for(let i=0;i<N;i++){const s0=b.sa+len*i/N,s1=b.sa+len*(i+1)/N;course((s0+s1)/2,T);wall(s0,k*u0,s1,k*u0,lo,hi,dir*k*Math.cos(T.heading),-dir*k*Math.sin(T.heading))}}
      if(Math.abs(y)>.02&&u0<hw+200)for(const e of[0,1]){const s=e?b.sb:b.sa;course(s,T);const dir=(e?-1:1)*(y>0?1:-1),nx=dir*Math.sin(T.heading),nz=dir*Math.cos(T.heading);wall(s,k*u0,s,k*u1,Math.min(0,y),Math.max(0,y),nx,nz)}
      prev=q}}
  // crossing: [c0-w0, c0+w0]
  const w=b.w0,s0=b.c0-w,s1=b.c0+w,can2=can*.8,h0=()=>course(b.c0,T).heading;
  const pad=(S,u0,u1,y,ty)=>{const q=[[s0,u0],[s0,u1],[s1,u1],[s1,u0]].map(([s,u])=>{at(s,u);const h=course(s,T).heading;return ty===S_STREET?S.vert(P[0],y,P[1],0,1,0,s-b.c0,Math.abs(u)-39,1200-Math.abs(u),w,ty,u,Math.max(hw,1),can2,h):S.vert(P[0],y,P[1],0,1,0,u,s-s0,s1-s,60,ty,u,hw,can2,h)});S.quad(q[0],q[1],q[2],q[3])};
  if(b.water&&b.waterPrev){pad(water,-27,27,WATER_Y,S_WATER);if(b.bridge)pad(land,-27,27,0,S_ASPHALT);else for(const k of[-1,1]){course(b.c0,T);wall(s0,k*27,s1,k*27,WATER_Y,0,-k*Math.cos(T.heading),k*Math.sin(T.heading))}pad(land,-39,-27,0,S_ASPHALT);pad(land,27,39,0,S_ASPHALT)}else pad(land,-39,39,0,S_ASPHALT);
  for(const k of[-1,1]){let u=39;for(const e of[hw,hw+60,hw+220,FAR_U]){pad(land,Math.min(k*u,k*e),Math.max(k*u,k*e),0,S_STREET);u=e}}}
