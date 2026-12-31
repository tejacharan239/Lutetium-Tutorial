// Coarse versions of a mesh for the shadow maps, where a texel is 10 cm to 1.5 m wide: the same vertex buffers with a second, much shorter
// index list behind the first. Vertices are merged into cells of a grid; triangles that collapse, or turn up twice, are dropped.
import * as THREE from 'three';
/** Triangle list (indices into the same vertices) of `index` merged at `cell` metres. group(i): vertices are merged only within equal groups (bones). */
export function cluster(pos,index,cell,group){const V=pos.length/3,m=new Map(),rep=new Uint32Array(V).fill(0xffffffff),out=[],seen=new Set();
  const R=i=>{if(rep[i]!==0xffffffff)return rep[i];const k=((Math.round(pos[i*3]/cell)+2048)*4096+Math.round(pos[i*3+1]/cell)+2048)*4096+Math.round(pos[i*3+2]/cell)+2048,key=group?k+","+group(i):k;let v=m.get(key);if(v===undefined)m.set(key,v=i);return rep[i]=v};
  for(let i=0;i<index.length;i+=3){let a=R(index[i]),b=R(index[i+1]),c=R(index[i+2]);if(a===b||b===c||a===c)continue;while(a>b||a>c){const t=a;a=b;b=c;c=t}const k=(a*V+b)*V+c;if(seen.has(k))continue;seen.add(k);out.push(a,b,c)}return out}
/** Which shadow cascade is being drawn (0 = nearest), or -1. */
export const cascadeOf=(ctx,cam)=>{const C=ctx.buildings?.cascades;if(!C)return-1;for(let i=0;i<C.length;i++)if(C[i].shadow.camera===cam)return i;return-1};
/** Calls f(i) just before the shadow map of cascade i is drawn, in time to change who casts: cheaper than drawing nothing. */
export function onCascade(ctx,f){const C=ctx.buildings?.cascades;if(!C)return false;C.forEach((l,i)=>{const s=l.shadow,u=s.updateMatrices;s.updateMatrices=function(...a){u.apply(this,a);f(i)}});return true}
/** Index parts one behind the other; returns their [start,count]. */
export function parts(geo,...L){let n=0;for(const l of L)n+=l.length;const v=geo.attributes.position.count,I=v>65535?new Uint32Array(n):new Uint16Array(n),R=[];n=0;for(const l of L){I.set(l,n);R.push([n,l.length]);n+=l.length}geo.setIndex(new THREE.BufferAttribute(I,1));return R}
/** A big static mesh whose triangles are sorted into slices along one axis (or round its middle), so that one draw can leave out both ends that nobody sees.
 *  Index order: all triangles by slice | coarse for the nearest shadow map, by slice | coarser for the wide ones. aim() before drawing sets what the picture needs. */
export class Slices{
  constructor(ctx,mesh,{size=50,round=false,cells=[.12,.5],cast=true}={}){const g=this.g=mesh.geometry,P=g.attributes.position.array,I=g.index.array,K=[],n=I.length/3;this.ctx=ctx;let lo=1e9,hi=-1e9;g.computeBoundingBox();const c=g.boundingBox.getCenter(new THREE.Vector3());
    for(let t=0;t<n;t++){const a=I[t*3]*3,b=I[t*3+1]*3,d=I[t*3+2]*3,x=(P[a]+P[b]+P[d])/3-c.x,z=(P[a+2]+P[b+2]+P[d+2])/3-c.z,k=round?Math.floor((Math.atan2(z,x)/Math.PI+1)*24):Math.floor(z/size);K.push(k);if(k<lo)lo=k;if(k>hi)hi=k}
    const m=hi-lo+1,L=Array.from({length:m},()=>[]);for(let t=0;t<n;t++)L[K[t]-lo].push(I[t*3],I[t*3+1],I[t*3+2]);
    this.balls=L.map(l=>{const s=new THREE.Sphere();if(!l.length){s.radius=-1;return s}const b=new THREE.Box3(),v=new THREE.Vector3();for(const i of l)b.expandByPoint(v.fromArray(P,i*3));return b.getBoundingSphere(s)});
    const near=cast?L.map(l=>cluster(P,l,cells[0])):[],far=cast?cluster(P,I,cells[1]):[],all=parts(g,L.flat(),near.flat(),far);
    const run=(l,s)=>{const o=[s];for(const x of l)o.push(s+=x.length);return o};this.a=run(L,0);this.b=run(near,all[1][0]);this.far=all[2];this.main=[0,L.length];this.near=[0,L.length];
    if(cast){mesh.onBeforeShadow=(re,o,ca,sc)=>{if(cascadeOf(this.ctx,sc)>0)g.setDrawRange(this.far[0],this.far[1]);else g.setDrawRange(this.b[this.near[0]],this.b[this.near[1]]-this.b[this.near[0]])};mesh.onAfterShadow=()=>this.set()}this.set()}
  set(){const[a,b]=this.main;this.g.setDrawRange(this.a[a],this.a[b]-this.a[a])}
  /** seen(ball): is this slice in the picture? near(ball): can it throw a shadow into the nearest map? */
  aim(seen,near){let a=-1,b=-1,c=-1,d=-1;for(let i=0;i<this.balls.length;i++){const s=this.balls[i];if(s.radius<0)continue;if(seen(s)){if(a<0)a=i;b=i+1}if(near(s)){if(c<0)c=i;d=i+1}}this.main[0]=Math.max(0,a);this.main[1]=Math.max(0,b);this.near[0]=Math.max(0,c);this.near[1]=Math.max(0,d);this.set();return a>=0}
}
