// Collision world: oriented boxes streamed per chunk + a few moving boxes + the ground plane y=0.
// Pure maths (no DOM/WebGL), no allocation in queries.
//
// Static boxes are stored in a "frame" z = worldZ - this.oz so a floating-origin shift is one addition and grid keys stay valid.
import {Vector3} from 'three';

const CELL=32,INF=Infinity;
export const GROUND={kind:'ground',ref:null,x:0,y:0,z:0,hx:INF,hy:0,hz:INF,yaw:0};
const key=(ix,iz)=>((ix&1023)<<20)|(iz&0xfffff);

export class Box{
  constructor(collider,chunk){this.collider=collider;this.chunk=chunk;this.stamp=0;this.used=0;
    this.x=this.y=this.z=0;this.hx=this.hy=this.hz=0;
    this.ux=1;this.uy=0;this.uz=0;this.vx=0;this.vy=1;this.vz=0;this.wx=0;this.wy=0;this.wz=1; // columns of the rotation
    this.ex=this.ey=this.ez=0;                                                                // world AABB half extents
    this.thin=0}
  setEuler(yaw,pitch,roll){const a=Math.cos(pitch),b=Math.sin(pitch),c=Math.cos(yaw),d=Math.sin(yaw),e=Math.cos(roll),f=Math.sin(roll);
    this.ux=c*e+d*f*b;this.uy=a*f;this.uz=c*f*b-d*e;this.vx=d*e*b-c*f;this.vy=a*e;this.vz=d*f+c*e*b;this.wx=a*d;this.wy=-b;this.wz=a*c;this.bound()}
  setQuat(x,y,z,w){this.ux=1-2*(y*y+z*z);this.uy=2*(x*y+w*z);this.uz=2*(x*z-w*y);this.vx=2*(x*y-w*z);this.vy=1-2*(x*x+z*z);this.vz=2*(y*z+w*x);
    this.wx=2*(x*z+w*y);this.wy=2*(y*z-w*x);this.wz=1-2*(x*x+y*y);this.bound()}
  bound(){const A=Math.abs,{hx,hy,hz}=this;this.ex=A(this.ux)*hx+A(this.vx)*hy+A(this.wx)*hz;this.ey=A(this.uy)*hx+A(this.vy)*hy+A(this.wy)*hz;
    this.ez=A(this.uz)*hx+A(this.vz)*hy+A(this.wz)*hz;this.thin=Math.min(hx,hy,hz)}
}

// Scratch result of the box routines: local-space normal.
let nX=0,nY=0,nZ=0,startIn=false;

// Signed distance from a local point to a box, sets the outward local normal.
function sdLocal(b,x,y,z){const qx=Math.abs(x)-b.hx,qy=Math.abs(y)-b.hy,qz=Math.abs(z)-b.hz;
  if(qx<=0&&qy<=0&&qz<=0){nX=nY=nZ=0;if(qx>=qy&&qx>=qz){nX=x<0?-1:1;return qx}if(qy>=qz){nY=y<0?-1:1;return qy}nZ=z<0?-1:1;return qz}
  const mx=qx>0?qx:0,my=qy>0?qy:0,mz=qz>0?qz:0,d=Math.sqrt(mx*mx+my*my+mz*mz);
  nX=x<0?-mx/d:mx/d;nY=y<0?-my/d:my/d;nZ=z<0?-mz/d:mz/d;return d}

export function sdBox(b,x,y,z){const dx=x-b.x,dy=y-b.y,dz=z-b.z;
  return sdLocal(b,dx*b.ux+dy*b.uy+dz*b.uz,dx*b.vx+dy*b.vy+dz*b.vz,dx*b.wx+dy*b.wy+dz*b.wz)}

// Sphere of radius r moving along the unit direction d: distance to first touch, or -1. Exact for rounded edges and corners.
function castBox(b,ox,oy,oz,dx,dy,dz,tmax,r){
  const px=ox-b.x,py=oy-b.y,pz=oz-b.z;
  const lx=px*b.ux+py*b.uy+pz*b.uz,ly=px*b.vx+py*b.vy+pz*b.vz,lz=px*b.wx+py*b.wy+pz*b.wz;
  const kx=dx*b.ux+dy*b.uy+dz*b.uz,ky=dx*b.vx+dy*b.vy+dz*b.vz,kz=dx*b.wx+dy*b.wy+dz*b.wz;
  let t0=0,t1=tmax,ax=-1;const hx=b.hx+r,hy=b.hy+r,hz=b.hz+r;
  if(Math.abs(kx)<1e-12){if(Math.abs(lx)>hx)return -1}else{const i=1/kx;let a=(-hx-lx)*i,c=(hx-lx)*i;if(a>c){const q=a;a=c;c=q}if(a>t0){t0=a;ax=0}if(c<t1)t1=c;if(t0>t1)return -1}
  if(Math.abs(ky)<1e-12){if(Math.abs(ly)>hy)return -1}else{const i=1/ky;let a=(-hy-ly)*i,c=(hy-ly)*i;if(a>c){const q=a;a=c;c=q}if(a>t0){t0=a;ax=1}if(c<t1)t1=c;if(t0>t1)return -1}
  if(Math.abs(kz)<1e-12){if(Math.abs(lz)>hz)return -1}else{const i=1/kz;let a=(-hz-lz)*i,c=(hz-lz)*i;if(a>c){const q=a;a=c;c=q}if(a>t0){t0=a;ax=2}if(c<t1)t1=c;if(t0>t1)return -1}
  startIn=false;
  if(r===0){if(ax<0){sdLocal(b,lx,ly,lz);startIn=true;return 0}
    nX=nY=nZ=0;if(ax===0)nX=kx>0?-1:1;else if(ax===1)nY=ky>0?-1:1;else nZ=kz>0?-1:1;return t0}
  // The inflated box over-estimates at edges: march the true distance field from there (safe steps, cannot skip a hit).
  let t=t0,g=0;
  for(let i=0;i<40;i++){g=sdLocal(b,lx+kx*t,ly+ky*t,lz+kz*t)-r;if(g<1e-4){startIn=t===0;return t}t+=g;if(t>t1)return -1}
  return g<.01?t:-1}

export class Hit{constructor(){this.point=new Vector3();this.normal=new Vector3();this.dist=0;this.depth=0;this.collider=null;this.chunk=null;this.box=null;this.inside=false}
  copy(h){this.point.copy(h.point);this.normal.copy(h.normal);this.dist=h.dist;this.depth=h.depth;this.collider=h.collider;this.chunk=h.chunk;this.box=h.box;this.inside=h.inside;return this}}

export class CollisionWorld{
  constructor(){this.cells=new Map();this.chunks=new Map();this.dyn=[];this.oz=0;this.stamp=1;this.count=0;
    this.ring=Array.from({length:64},()=>new Hit());this.ri=0;this.list=[]}

  // ---- building the world
  addChunk(chunk){if(this.chunks.has(chunk))this.removeChunk(chunk);
    const gz=chunk.group.position.z,rec={gz:gz-this.oz,boxes:[],keys:[],src:(chunk.colliders||[]).length};this.chunks.set(chunk,rec);
    for(const c of chunk.colliders||[]){const b=new Box(c,chunk);b.x=c.x;b.y=c.y;b.z=c.z+gz-this.oz;b.hx=Math.abs(c.hx);b.hy=Math.abs(c.hy);b.hz=Math.abs(c.hz);
      if(!(b.hx+b.hy+b.hz+b.x+b.y+b.z<INF)){console.warn('physics: bad collider skipped',c);continue}
      b.setEuler(c.yaw||0,c.pitch||0,c.roll||0);rec.boxes.push(b);this.insert(b,rec)}
    this.count+=rec.boxes.length;return rec}
  insert(b,rec){const x0=Math.floor((b.x-b.ex)/CELL),x1=Math.floor((b.x+b.ex)/CELL),z0=Math.floor((b.z-b.ez)/CELL),z1=Math.floor((b.z+b.ez)/CELL);
    for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){const k=key(ix,iz);let a=this.cells.get(k);if(!a)this.cells.set(k,a=[]);a.push(b);rec.keys.push(k)}}
  removeChunk(chunk){const rec=this.chunks.get(chunk);if(!rec)return;this.chunks.delete(chunk);this.count-=rec.boxes.length;
    for(const k of new Set(rec.keys)){const a=this.cells.get(k);if(!a)continue;let n=0;for(let i=0;i<a.length;i++)if(a[i].chunk!==chunk)a[n++]=a[i];a.length=n;if(!n)this.cells.delete(k)}}
  // Chunks whose colliders changed or whose group was moved by anything but shift() are re-read.
  verify(){for(const[c,r]of this.chunks)if(Math.abs(c.group.position.z-this.oz-r.gz)>.01||c.colliders.length!==r.src){this.addChunk(c);return}}
  shift(d){this.oz+=d}
  // Moving boxes: b.z is in frame space like every box. Kept out of the grid, tested by AABB.
  addDyn(collider,chunk){const b=new Box(collider,chunk);this.dyn.push(b);return b}
  removeDyn(b){const i=this.dyn.indexOf(b);if(i>=0){this.dyn[i]=this.dyn[this.dyn.length-1];this.dyn.pop()}}

  // ---- queries (world-space scalars)
  // Boxes whose AABB touches the given AABB. Result in out[], returns the number.
  gather(x,y,z,rx,ry,rz,out=this.list,dyn=true){z-=this.oz;const s=++this.stamp;let n=0;
    const x0=Math.floor((x-rx)/CELL),x1=Math.floor((x+rx)/CELL),z0=Math.floor((z-rz)/CELL),z1=Math.floor((z+rz)/CELL);
    for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){const a=this.cells.get(key(ix,iz));if(a===undefined)continue;
      for(let i=0;i<a.length;i++){const b=a[i];if(b.stamp===s)continue;b.stamp=s;
        if(Math.abs(b.y-y)>b.ey+ry||Math.abs(b.x-x)>b.ex+rx||Math.abs(b.z-z)>b.ez+rz)continue;out[n++]=b}}
    if(dyn)for(let i=0;i<this.dyn.length;i++){const b=this.dyn[i];if(Math.abs(b.y-y)>b.ey+ry||Math.abs(b.x-x)>b.ex+rx||Math.abs(b.z-z)>b.ez+rz)continue;out[n++]=b}
    return n}

  next(){return this.ring[this.ri=(this.ri+1)&63]}
  write(h,b,x,y,z,t,r,depth){ // x,y,z = world position of the sphere centre at contact, nX.. = local normal
    if(b){h.normal.set(b.ux*nX+b.vx*nY+b.wx*nZ,b.uy*nX+b.vy*nY+b.wy*nZ,b.uz*nX+b.vz*nY+b.wz*nZ);h.collider=b.collider;h.chunk=b.chunk}
    else{h.normal.set(0,1,0);h.collider=GROUND;h.chunk=null}
    h.box=b;h.dist=t;h.depth=depth;h.point.set(x,y,z).addScaledVector(h.normal,-(r-depth));return h}

  // First contact of a sphere (r may be 0) from o along unit d, up to max. list/n: restrict to pre-gathered boxes.
  cast(h,ox,oy,oz,dx,dy,dz,max,r,list,n,skip){
    let best=max,bb=null,bx=0,by=0,bz=0,ins=false,ground=false;const zf=oz-this.oz;
    if(oy-r<=0){best=0;ground=true;ins=true}else if(dy<0){const t=(oy-r)/-dy;if(t<=best){best=t;ground=true}}
    if(list!==undefined&&list!==null){for(let i=0;i<n;i++){const b=list[i];if(b.collider===skip)continue;const t=castBox(b,ox,oy,zf,dx,dy,dz,best,r);if(t>=0&&(t<best||bb===null&&!ground)){best=t;bb=b;ground=false;bx=nX;by=nY;bz=nZ;ins=startIn}}}
    else{const s=++this.stamp;
      for(let i=0;i<this.dyn.length;i++){const b=this.dyn[i];if(b.collider===skip)continue;const t=castBox(b,ox,oy,zf,dx,dy,dz,best,r);if(t>=0&&(t<best||bb===null&&!ground)){best=t;bb=b;ground=false;bx=nX;by=nY;bz=nZ;ins=startIn}}
      // Walk the segment in cell-sized pieces, stop at the first piece that already contains the best hit.
      for(let a=0;a<=best;a+=CELL){const c=Math.min(best,a+CELL);
        const xa=ox+dx*a,xb=ox+dx*c,za=zf+dz*a,zb=zf+dz*c;
        const x0=Math.floor((Math.min(xa,xb)-r)/CELL),x1=Math.floor((Math.max(xa,xb)+r)/CELL),z0=Math.floor((Math.min(za,zb)-r)/CELL),z1=Math.floor((Math.max(za,zb)+r)/CELL);
        for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){const l=this.cells.get(key(ix,iz));if(l===undefined)continue;
          for(let i=0;i<l.length;i++){const b=l[i];if(b.stamp===s)continue;b.stamp=s;if(b.collider===skip)continue;
            const t=castBox(b,ox,oy,zf,dx,dy,dz,best,r);if(t>=0&&(t<best||bb===null&&!ground)){best=t;bb=b;ground=false;bx=nX;by=nY;bz=nZ;ins=startIn}}}}}
    if(!bb&&!ground)return null;
    nX=bx;nY=by;nZ=bz;const px=ox+dx*best,py=oy+dy*best,pz=oz+dz*best;let depth=0;
    if(ins)depth=bb?r-sdBox(bb,px,py,pz-this.oz):r-py;
    this.write(h,bb,px,py,pz,best,r,depth);h.inside=ins;return h}

  // Deepest overlap of a sphere.
  overlap(h,x,y,z,r,skip){let best=r-y,bb=null,bx=0,by=1,bz=0,hit=best>0;const n=this.gather(x,y,z,r,r,r),zf=z-this.oz;
    for(let i=0;i<n;i++){const b=this.list[i];if(b.collider===skip)continue;const d=r-sdBox(b,x,y,zf);if(d>0&&(!hit||d>best)){best=d;bb=b;bx=nX;by=nY;bz=nZ;hit=true}}
    if(!hit)return null;nX=bx;nY=by;nZ=bz;this.write(h,bb,x,y,z,0,r,best);h.inside=best>=r;return h}

  // Public forms. Without `out` the result comes from a ring of 64: copy it if you keep it longer than a frame.
  raycast(o,d,max=1e4,out){const l=Math.hypot(d.x,d.y,d.z);if(!(l>0))return null;return this.cast(out||this.next(),o.x,o.y,o.z,d.x/l,d.y/l,d.z/l,max,0)}
  sphere(p,r,out){return this.overlap(out||this.next(),p.x,p.y,p.z,r)}
  sweep(a,b,r=0,out){const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz);const h=out||this.next();
    if(l<1e-9)return this.overlap(h,a.x,a.y,a.z,r);return this.cast(h,a.x,a.y,a.z,dx/l,dy/l,dz/l,l,r)}
}
