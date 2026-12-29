// Collision world: oriented boxes streamed per tile, fixed sets (airport, vehicles), a few moving boxes, and the terrain.
// Pure maths (no DOM/WebGL), no allocation in queries.
//
// Boxes and the grid live in ABSOLUTE map coordinates; queries take and return scene coordinates (absolute = scene + this.o),
// so a floating-origin shift costs nothing here.
import {Vector3} from 'three';

const CELL=32,INF=Infinity,GTOP=560; // no ground is higher than GTOP (the map's hills reach about 475 m)
export const GROUND={kind:'ground',ref:null,x:0,y:0,z:0,hx:INF,hy:0,hz:INF,yaw:0},WATER={...GROUND,kind:'water'};
const key=(ix,iz)=>((ix&1023)<<20)|(iz&0xfffff);

export class Box{
  constructor(collider,chunk){this.collider=collider;this.chunk=chunk;/* the tile, or null */this.stamp=0;this.used=0;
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

export class Hit{constructor(){this.point=new Vector3();this.normal=new Vector3();this.dist=0;this.depth=0;this.collider=null;this.chunk=null;this.box=null;this.inside=false;this.surface=null}
  copy(h){this.point.copy(h.point);this.normal.copy(h.normal);this.dist=h.dist;this.depth=h.depth;this.collider=h.collider;this.chunk=h.chunk;this.box=h.box;this.inside=h.inside;this.surface=h.surface;return this}
  get tile(){return this.chunk}}

export class CollisionWorld{
  // origin: live {x,z}. ground(X,Z,out)->{y,kind}: terrain in absolute coordinates.
  constructor(origin={x:0,z:0},ground=null){this.cells=new Map();this.sets=new Map();this.recs=[];this.dyn=[];this.o=origin;this.ground=ground||((X,Z,o)=>{o.y=0;o.kind='road';return o});this.stamp=1;this.count=0;this.turn=0;
    this.ring=Array.from({length:64},()=>new Hit());this.ri=0;this.list=[];this.g={y:0,kind:'road'};this.gn=[0,1,0]}

  // ---- building the world. A set is anything with {X,Z,colliders[]}, colliders relative to X,Z.
  addSet(set,tile=set){const old=this.sets.get(set),C=set.colliders||[];if(old)this.removeSet(set);
    const rec={set,tile,arr:set.colliders,src:C.length,boxes:[],keys:[]},X=set.X||0,Z=set.Z||0;this.sets.set(set,rec);this.recs.push(rec);
    for(const c of C){const b=new Box(c,tile);b.x=c.x+X;b.y=c.y;b.z=c.z+Z;b.hx=Math.abs(c.hx);b.hy=Math.abs(c.hy);b.hz=Math.abs(c.hz);
      if(!(b.hx+b.hy+b.hz+Math.abs(b.x+b.y+b.z)<INF)){console.warn('physics: bad collider skipped',c);continue}
      b.setEuler(c.yaw||0,c.pitch||0,c.roll||0);rec.boxes.push(b);this.insert(b,rec)}
    this.count+=rec.boxes.length;return rec}
  insert(b,rec){const x0=Math.floor((b.x-b.ex)/CELL),x1=Math.floor((b.x+b.ex)/CELL),z0=Math.floor((b.z-b.ez)/CELL),z1=Math.floor((b.z+b.ez)/CELL);
    for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){const k=key(ix,iz);let a=this.cells.get(k);if(!a)this.cells.set(k,a=[]);a.push(b);rec.keys.push(k)}}
  removeSet(set){const rec=this.sets.get(set);if(!rec)return;this.sets.delete(set);this.recs.splice(this.recs.indexOf(rec),1);this.count-=rec.boxes.length;const st=++this.stamp;for(const b of rec.boxes)b.stamp=st;
    for(const k of rec.keys){const a=this.cells.get(k);if(!a)continue;let n=0;for(let i=0;i<a.length;i++)if(a[i].stamp!==st)a[n++]=a[i];a.length=n;if(!n)this.cells.delete(k)}}
  // A few sets per call: any whose collider list was replaced, filled late or emptied is read again.
  verify(){const n=this.recs.length;for(let i=Math.min(4,n);i>0;i--){const r=this.recs[this.turn=(this.turn+1)%n];if(r&&(r.arr!==r.set.colliders||r.src!==(r.set.colliders?.length||0))){this.addSet(r.set,r.tile);return}}}
  // Moving boxes in absolute coordinates. Kept out of the grid, tested by AABB.
  addDyn(collider,tile){const b=new Box(collider,tile);this.dyn.push(b);return b}
  removeDyn(b){const i=this.dyn.indexOf(b);if(i>=0){this.dyn[i]=this.dyn[this.dyn.length-1];this.dyn.pop()}}

  // ---- terrain (scene coordinates in, height out; this.g.kind = surface)
  height(x,z){return this.ground(x+this.o.x,z+this.o.z,this.g).y}
  slope(x,z){const y=this.height(x,z),k=this.g.kind,e=1.5,a=this.height(x+e,z)-this.height(x-e,z),c=this.height(x,z+e)-this.height(x,z-e);this.g.y=y;this.g.kind=k; // quay walls are steps, not slopes
    const N=this.gn,gx=Math.abs(a)>6?0:-a/(2*e),gz=Math.abs(c)>6?0:-c/(2*e),l=1/Math.sqrt(1+gx*gx+gz*gz);N[0]=gx*l;N[1]=l;N[2]=gz*l;return N}
  // Ray (minus r) against the height field: distance or -1. Steps are bounded by the clearance, assuming slopes under 50 degrees.
  castGround(ox,oy,oz,dx,dy,dz,max,r){let t=0,y=oy-r,g=y-this.height(ox,oz);if(g<=0)return 0;if(dy>=0&&y>GTOP)return -1;const hz=Math.sqrt(dx*dx+dz*dz),rate=Math.max(1e-3,hz*1.2-dy);
    for(let i=0;i<260;i++){if(t>=max)return -1;let s=Math.max(g/rate,Math.min(3,max));if(oy-r>GTOP&&dy<0)s=Math.max(s,(GTOP-y)/dy);let u=Math.min(max,t+s);
      const yb=oy+dy*u-r,gb=yb-this.height(ox+dx*u,oz+dz*u);
      if(gb<=0){let a=t,b=u;for(let k=0;k<14&&b-a>.002;k++){const m=(a+b)*.5;if(oy+dy*m-r-this.height(ox+dx*m,oz+dz*m)>0)a=m;else b=m}return b}
      t=u;y=yb;g=gb;if(dy>=0&&y>GTOP)return -1}
    return -1}

  // ---- queries (world-space scalars)
  // Boxes whose AABB touches the given AABB. Result in out[], returns the number.
  gather(x,y,z,rx,ry,rz,out=this.list,dyn=true){x+=this.o.x;z+=this.o.z;const s=++this.stamp;let n=0;
    const x0=Math.floor((x-rx)/CELL),x1=Math.floor((x+rx)/CELL),z0=Math.floor((z-rz)/CELL),z1=Math.floor((z+rz)/CELL);
    for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){const a=this.cells.get(key(ix,iz));if(a===undefined)continue;
      for(let i=0;i<a.length;i++){const b=a[i];if(b.stamp===s)continue;b.stamp=s;
        if(Math.abs(b.y-y)>b.ey+ry||Math.abs(b.x-x)>b.ex+rx||Math.abs(b.z-z)>b.ez+rz)continue;out[n++]=b}}
    if(dyn)for(let i=0;i<this.dyn.length;i++){const b=this.dyn[i];if(Math.abs(b.y-y)>b.ey+ry||Math.abs(b.x-x)>b.ex+rx||Math.abs(b.z-z)>b.ez+rz)continue;out[n++]=b}
    return n}

  next(){return this.ring[this.ri=(this.ri+1)&63]}
  write(h,b,x,y,z,t,r,depth){ // x,y,z = scene position of the sphere centre at contact, nX.. = local normal
    if(b){h.normal.set(b.ux*nX+b.vx*nY+b.wx*nZ,b.uy*nX+b.vy*nY+b.wy*nZ,b.uz*nX+b.vz*nY+b.wz*nZ);h.collider=b.collider;h.chunk=b.chunk;h.surface=null}
    else{const N=this.slope(x,z);h.normal.set(N[0],N[1],N[2]);h.surface=this.g.kind;h.collider=h.surface==='water'?WATER:GROUND;h.chunk=null}
    h.box=b;h.dist=t;h.depth=depth;h.point.set(x,y,z).addScaledVector(h.normal,-(r-depth));return h}

  // First contact of a sphere (r may be 0) from o along unit d, up to max. list/n: restrict to pre-gathered boxes. skip: a collider, or 'ground'.
  cast(h,ox,oy,oz,dx,dy,dz,max,r,list,n,skip){
    let best=max,bb=null,bx=0,by=0,bz=0,ins=false,ground=false;const xf=ox+this.o.x,zf=oz+this.o.z;
    if(skip!=='ground'){const t=this.castGround(ox,oy,oz,dx,dy,dz,max,r);if(t>=0){best=t;ground=true;ins=t===0}}
    if(list!==undefined&&list!==null){for(let i=0;i<n;i++){const b=list[i];if(b.collider===skip)continue;const t=castBox(b,xf,oy,zf,dx,dy,dz,best,r);if(t>=0&&(t<best||bb===null&&!ground)){best=t;bb=b;ground=false;bx=nX;by=nY;bz=nZ;ins=startIn}}}
    else{const s=++this.stamp;
      for(let i=0;i<this.dyn.length;i++){const b=this.dyn[i];if(b.collider===skip)continue;const ex=b.x-xf,ey=b.y-oy,ez=b.z-zf,al=ex*dx+ey*dy+ez*dz,rr=b.ex+b.ey+b.ez+r;if(al<-rr||al>best+rr||ex*ex+ey*ey+ez*ez-al*al>rr*rr)continue;const t=castBox(b,xf,oy,zf,dx,dy,dz,best,r);if(t>=0&&(t<best||bb===null&&!ground)){best=t;bb=b;ground=false;bx=nX;by=nY;bz=nZ;ins=startIn}}
      // Walk the segment in cell-sized pieces, stop at the first piece that already contains the best hit.
      for(let a=0;a<=best;a+=CELL){const c=Math.min(best,a+CELL);
        const xa=xf+dx*a,xb=xf+dx*c,za=zf+dz*a,zb=zf+dz*c;
        const x0=Math.floor((Math.min(xa,xb)-r)/CELL),x1=Math.floor((Math.max(xa,xb)+r)/CELL),z0=Math.floor((Math.min(za,zb)-r)/CELL),z1=Math.floor((Math.max(za,zb)+r)/CELL);
        for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){const l=this.cells.get(key(ix,iz));if(l===undefined)continue;
          for(let i=0;i<l.length;i++){const b=l[i];if(b.stamp===s)continue;b.stamp=s;if(b.collider===skip)continue;
            const t=castBox(b,xf,oy,zf,dx,dy,dz,best,r);if(t>=0&&(t<best||bb===null&&!ground)){best=t;bb=b;ground=false;bx=nX;by=nY;bz=nZ;ins=startIn}}}}}
    if(!bb&&!ground)return null;
    nX=bx;nY=by;nZ=bz;const px=ox+dx*best,py=oy+dy*best,pz=oz+dz*best;let depth=0;
    if(ins)depth=bb?r-sdBox(bb,px+this.o.x,py,pz+this.o.z):r-py+this.height(px,pz);if(bb){nX=bx;nY=by;nZ=bz}
    this.write(h,bb,px,py,pz,best,r,depth);h.inside=ins;return h}

  // Deepest overlap of a sphere.
  overlap(h,x,y,z,r,skip){let best=skip==='ground'?-1:r-y+this.height(x,z),bb=null,bx=0,by=1,bz=0,hit=best>0;const n=this.gather(x,y,z,r,r,r),xf=x+this.o.x,zf=z+this.o.z;
    for(let i=0;i<n;i++){const b=this.list[i];if(b.collider===skip)continue;const d=r-sdBox(b,xf,y,zf);if(d>0&&(!hit||d>best)){best=d;bb=b;bx=nX;by=nY;bz=nZ;hit=true}}
    if(!hit)return null;nX=bx;nY=by;nZ=bz;this.write(h,bb,x,y,z,0,r,best);h.inside=best>=r;return h}

  // Public forms, scene coordinates. Without `out` the result comes from a ring of 64: copy it if you keep it longer than a frame.
  raycast(o,d,max=1e4,out){const l=Math.hypot(d.x,d.y,d.z);if(!(l>0))return null;return this.cast(out||this.next(),o.x,o.y,o.z,d.x/l,d.y/l,d.z/l,max,0)}
  sphere(p,r,out){return this.overlap(out||this.next(),p.x,p.y,p.z,r)}
  sweep(a,b,r=0,out){const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz);const h=out||this.next();
    if(l<1e-9)return this.overlap(h,a.x,a.y,a.z,r);return this.cast(h,a.x,a.y,a.z,dx/l,dy/l,dz/l,l,r)}
}
