// Small mesh builder: smooth-shaded parametric grids, creases wherever two grids meet.
import * as THREE from 'three';
export const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
/** Smooth curve through [[x,y],...] (monotone cubic, no overshoot). */
export function curve(k){const n=k.length,m=[];const d=i=>(k[i+1][1]-k[i][1])/(k[i+1][0]-k[i][0]);
  for(let i=0;i<n;i++){if(i===0)m.push(d(0));else if(i===n-1)m.push(d(n-2));else{const a=d(i-1),b=d(i);if(a*b<=0)m.push(0);else{const h0=k[i][0]-k[i-1][0],h1=k[i+1][0]-k[i][0],w1=2*h1+h0,w2=h1+2*h0;m.push((w1+w2)/(w1/a+w2/b))}}}
  return x=>{if(x<=k[0][0])return k[0][1];if(x>=k[n-1][0])return k[n-1][1];let i=0;while(x>k[i+1][0])i++;const h=k[i+1][0]-k[i][0],t=(x-k[i][0])/h,t2=t*t,t3=t2*t;
    return(2*t3-3*t2+1)*k[i][1]+(t3-2*t2+t)*h*m[i]+(-2*t3+3*t2)*k[i+1][1]+(t3-t2)*h*m[i+1]}}
/** Resample a polyline of [x,y] to n points by arc length (optionally weighted). */
export function resample(p,n){const L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const T=L[L.length-1]||1e-9,o=[];let j=0;
  for(let i=0;i<n;i++){const s=T*i/(n-1);while(j<p.length-2&&L[j+1]<s)j++;const f=clamp((s-L[j])/(L[j+1]-L[j]||1));o.push([lerp(p[j][0],p[j+1][0],f),lerp(p[j][1],p[j+1][1],f)])}return o}

const M4=new THREE.Matrix4(),v=new THREE.Vector3();
/** Accumulates vertices. `attr` = 'uv' (painted parts) or 'detail' (per-vertex colour, roughness, metalness, heat). */
export class Builder{
  constructor(kind,k=1){this.kind=kind;this.k=k;this.bone=0;this.b=[];this.p=[];this.n=[];this.uv=[];this.c=[];this.r=[];this.idx=[];this.d=null}
  get count(){return this.p.length/3}
  /** fn(i,j)->[x,y,z]; i in 0..nu, j in 0..nv. o: {wrapU, wrapV, seamV:[j] (columns j and j+1 coincide: texture seam, smooth normal), mirror, matrix, out:centre|fn(i,j)->centre, inward, uv(p,n,i,j)->[u,v], mat:{c,r,m,h}|fn(i,j,p)->mat, morph(i,j)->[x,y,z]} */
  grid(nu,nv,fn,o={}){
    const N=(nu+1)*(nv+1),P=new Float32Array(N*3),Q=new Float32Array(N*3),id=(i,j)=>i*(nv+1)+j,mt=o.matrix;let flip=false,D=null;if(o.morph)D=new Float32Array(N*3);
    const put=(A,k,q)=>{if(mt){v.set(q[0],q[1],q[2]).applyMatrix4(mt);q=[v.x,v.y,v.z]}A[k]=o.mirror?-q[0]:q[0];A[k+1]=q[1];A[k+2]=q[2]};
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){put(P,id(i,j)*3,fn(i,j));if(D)put(D,id(i,j)*3,o.morph(i,j))}
    // Orientation: pick the winding whose normals point away from the centre out(i,j) (towards it with inward:true).
    {let s=0;const C=new Float32Array(3),oc=typeof o.out==='function'?o.out:()=>o.out;for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=id(i,j)*3,b=id(i+1,j)*3,c=id(i+1,j+1)*3,d=id(i,j+1)*3;put(C,0,oc(i+.5,j+.5));
      const ax=P[c]-P[a],ay=P[c+1]-P[a+1],az=P[c+2]-P[a+2],bx=P[d]-P[b],by=P[d+1]-P[b+1],bz=P[d+2]-P[b+2];
      s+=(ay*bz-az*by)*((P[a]+P[c])/2-C[0])+(az*bx-ax*bz)*((P[a+1]+P[c+1])/2-C[1])+(ax*by-ay*bx)*((P[a+2]+P[c+2])/2-C[2])}flip=(s<0)!==!!o.inward}
    const nor=(P,Q)=>{const add=(a,b,c)=>{const ax=P[b*3]-P[a*3],ay=P[b*3+1]-P[a*3+1],az=P[b*3+2]-P[a*3+2],bx=P[c*3]-P[a*3],by=P[c*3+1]-P[a*3+1],bz=P[c*3+2]-P[a*3+2],x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;for(const k of[a,b,c]){Q[k*3]+=x;Q[k*3+1]+=y;Q[k*3+2]+=z}};
      for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=id(i,j),b=id(i+1,j),c=id(i+1,j+1),d=id(i,j+1);if(flip){add(a,c,b);add(a,d,c)}else{add(a,b,c);add(a,c,d)}}
      const join=(a,b)=>{for(let k=0;k<3;k++){const s=Q[a*3+k]+Q[b*3+k];Q[a*3+k]=Q[b*3+k]=s}};
      if(o.wrapU)for(let j=0;j<=nv;j++)join(id(0,j),id(nu,j));if(o.wrapV)for(let i=0;i<=nu;i++)join(id(i,0),id(i,nv));for(const j of o.seamV||[])for(let i=0;i<=nu;i++)join(id(i,j),id(i,j+1));
      // poles: share one normal across collapsed rows
      for(const i of[0,nu]){let sx=0,sy=0,sz=0,same=true;for(let j=0;j<=nv;j++){const a=id(i,j)*3,b=id(i,0)*3;if(Math.abs(P[a]-P[b])+Math.abs(P[a+1]-P[b+1])+Math.abs(P[a+2]-P[b+2])>1e-5)same=false;sx+=Q[a];sy+=Q[a+1];sz+=Q[a+2]}if(same)for(let j=0;j<=nv;j++){const a=id(i,j)*3;Q[a]=sx;Q[a+1]=sy;Q[a+2]=sz}}
      for(let k=0;k<N;k++){const l=Math.hypot(Q[k*3],Q[k*3+1],Q[k*3+2])||1;Q[k*3]/=l;Q[k*3+1]/=l;Q[k*3+2]/=l}};
    nor(P,Q);let QD;if(D){QD=new Float32Array(N*3);nor(D,QD)}
    const base=this.count;
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const k=id(i,j)*3,q=[P[k],P[k+1],P[k+2]],m=[Q[k],Q[k+1],Q[k+2]];this.p.push(...q);this.n.push(...m);this.b.push(this.bone);
      if(this.kind==='uv')this.uv.push(...o.uv(q,m,i,j));else{const a=typeof o.mat==='function'?o.mat(i,j,q):o.mat;this.c.push(...a.c);this.r.push(a.r,a.m,a.h||0)}
      if(this.d||D){this.d??={p:[],n:[]};const e=this.d;while(e.p.length<this.p.length-3)e.p.push(0),e.n.push(0);if(D)e.p.push(D[k]-q[0],D[k+1]-q[1],D[k+2]-q[2]),e.n.push(QD[k]-m[0],QD[k+1]-m[1],QD[k+2]-m[2]);else e.p.push(0,0,0),e.n.push(0,0,0)}}
    const same=(a,b)=>Math.abs(P[a*3]-P[b*3])+Math.abs(P[a*3+1]-P[b*3+1])+Math.abs(P[a*3+2]-P[b*3+2])<1e-6;
    const tri=(a,b,c)=>{if(same(a,b)||same(b,c)||same(a,c))return;this.idx.push(base+a,base+b,base+c)};
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=id(i,j),b=id(i+1,j),c=id(i+1,j+1),d=id(i,j+1);if(flip){tri(a,c,b);tri(a,d,c)}else{tri(a,b,c);tri(a,c,d)}}
    return this}
  /** Surface of revolution about z: prof = [[z,r],...]. */
  lathe(prof,seg,o={}){seg=Math.max(6,Math.round(seg*this.k));const cx=o.x||0,cy=o.y||0,n=prof.length-1;return this.grid(n,seg,(i,j)=>{const a=j/seg*Math.PI*2;return[cx+Math.sin(a)*prof[i][1],cy+Math.cos(a)*prof[i][1],prof[i][0]]},{wrapV:true,out:i=>{const k=Math.floor(i);return[cx,cy,(prof[k][0]+prof[k+1][0])/2]},...o})}
  ellipsoid(c,r,nu,nv,o={}){nu=Math.max(4,Math.round(nu*this.k));nv=Math.max(6,Math.round(nv*this.k));return this.grid(nu,nv,(i,j)=>{const a=i/nu*Math.PI,b=j/nv*Math.PI*2;return[c[0]+r[0]*Math.sin(a)*Math.cos(b),c[1]+r[1]*Math.cos(a),c[2]+r[2]*Math.sin(a)*Math.sin(b)]},{wrapV:true,out:c,...o})}
  /** Box with tiny bevel-free creases. c centre, h half size. */
  box(c,h,o={}){const F=[[0,1,2],[1,2,0],[2,0,1]];for(const[a,b,k]of F)for(const s of[-1,1])this.grid(1,1,(i,j)=>{const q=[0,0,0];q[k]=c[k]+s*h[k];q[a]=c[a]+(i*2-1)*h[a];q[b]=c[b]+(j*2-1)*h[b];if(o.shape)o.shape(q);return q},{out:c,...o});return this}
  /** Round tube through points. */
  tube(pts,r,seg,o={}){seg=Math.max(4,Math.round(seg*this.k));const T=pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];return new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()});const up=new THREE.Vector3(...(o.up||[0,1,0])),A=new THREE.Vector3(),B=new THREE.Vector3();
    return this.grid(pts.length-1,seg,(i,j)=>{A.crossVectors(T[i],up).normalize();B.crossVectors(A,T[i]);const a=j/seg*Math.PI*2,R=typeof r==='function'?r(i):r,c=Math.cos(a)*R,s=Math.sin(a)*R*(o.flat||1);return[pts[i][0]+A.x*c+B.x*s,pts[i][1]+A.y*c+B.y*s,pts[i][2]+A.z*c+B.z*s]},{wrapV:true,out:i=>{const k=Math.floor(i),f=i-k;return[0,1,2].map(n=>lerp(pts[k][n],pts[k+1][n],f))},...o})}
  build(origin,skin){const g=new THREE.BufferGeometry(),P=new Float32Array(this.p);if(origin)for(let i=0;i<P.length;i+=3){P[i]-=origin[0];P[i+1]-=origin[1];P[i+2]-=origin[2]}
    g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    if(this.kind==='uv')g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));else{g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setAttribute('aRmh',new THREE.Float32BufferAttribute(this.r,3))}
    if(this.d){const e=this.d;while(e.p.length<this.p.length)e.p.push(0),e.n.push(0);g.morphTargetsRelative=true;g.morphAttributes.position=[new THREE.Float32BufferAttribute(e.p,3)];g.morphAttributes.normal=[new THREE.Float32BufferAttribute(e.n,3)]}
    if(skin){const n=this.count,I=new Uint8Array(n*4),W=new Uint8Array(n*4);for(let i=0;i<n;i++){I[i*4]=this.b[i];W[i*4]=255}g.setAttribute('skinIndex',new THREE.BufferAttribute(I,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(W,4,true))}
    g.setIndex(this.count>65535?new THREE.Uint32BufferAttribute(this.idx,1):new THREE.Uint16BufferAttribute(this.idx,1));g.computeBoundingSphere();return g}
}
