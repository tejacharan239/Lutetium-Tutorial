// Pure helpers (no three.js, runs in node): instance bags, local frames, oriented colliders.
// Absolute layout coordinates: x = world x, y up, z = -s (true course distance, never shifted). Chunks convert to local on creation.

// type -> {m:[16 floats per instance], c:[r,g,b,state per instance]}
export class Bag{constructor(){this.t=new Map()}
  add(type,x,y,z,yaw,pitch,roll,sx,sy,sz,r=1,g=1,b=1,w=0){let e=this.t.get(type);if(!e)this.t.set(type,e={m:[],c:[]});
    const a=Math.cos(pitch),p=Math.sin(pitch),c=Math.cos(yaw),d=Math.sin(yaw),q=Math.cos(roll),f=Math.sin(roll);
    e.m.push((c*q+d*f*p)*sx,a*f*sx,(c*f*p-d*q)*sx,0,(d*q*p-c*f)*sy,a*q*sy,(d*f+c*q*p)*sy,0,a*d*sz,-p*sz,a*c*sz,0,x,y,z,1);e.c.push(r,g,b,w)}}

// Material styles understood by the structure shader
export const CONC=0,STEEL=1,RUST=2,GLOW=3,GLASS=4,DARK=5,BLINK=6;

// Everything is placed relative to a frame: local x = right of course, y up, local z = backwards along the course.
export class Rig{
  constructor(out){this.o=out;this.X=0;this.Z=0;this.yaw=0;this.c=1;this.s=0;this.ref=null;this.kind='prop'}
  frame(x,z,yaw){this.X=x;this.Z=z;this.yaw=yaw;this.c=Math.cos(yaw);this.s=Math.sin(yaw);return this}
  wx(x,z){return this.X+x*this.c+z*this.s}
  wz(x,z){return this.Z-x*this.s+z*this.c}
  put(type,x,y,z,yaw=0,sx=1,sy=sx,sz=sx,col=null,w=0,pitch=0,roll=0){
    this.o.bag.add(type,this.wx(x,z),y,this.wz(x,z),this.yaw+yaw,pitch,roll,sx,sy,sz,col?col[0]:1,col?col[1]:1,col?col[2]:1,w)}
  solid(x,y,z,sx,sy,sz,yaw=0,pitch=0,roll=0){
    this.o.colliders.push({x:this.wx(x,z),y,z:this.wz(x,z),hx:sx/2,hy:sy/2,hz:sz/2,yaw:this.yaw+yaw,pitch,roll,kind:this.kind,ref:this.ref})}
  box(x,y,z,sx,sy,sz,st,col,solid=false,yaw=0,pitch=0,roll=0){this.put('box',x,y,z,yaw,sx,sy,sz,col,st,pitch,roll);if(solid)this.solid(x,y,z,sx,sy,sz,yaw,pitch,roll)}
  // Straight member from a to b, section w (horizontal) x h.
  beam(ax,ay,az,bx,by,bz,w,h,st,col,solid=false,type='box'){const dx=bx-ax,dy=by-ay,dz=bz-az,l=Math.hypot(dx,dy,dz);if(l<1e-3)return;
    const yaw=Math.atan2(dx,dz),pitch=-Math.asin(Math.max(-1,Math.min(1,dy/l))),x=(ax+bx)/2,y=(ay+by)/2,z=(az+bz)/2;
    this.put(type,x,y,z,yaw,w,h,l,col,st,pitch,0);if(solid)this.solid(x,y,z,w,h,l,yaw,pitch,0)}
  cyl(x,y0,z,r,h,st,col,solid=false){this.put('cyl',x,y0+h/2,z,0,r*2,h,r*2,col,st);if(solid)this.solid(x,y0+h/2,z,r*1.8,h,r*1.8)}
  // Sagging cable, n segments. Colliders are thin boxes (15 cm margin).
  cable(ax,ay,az,bx,by,bz,sag,r,n=10,solid=false,col=BLACK){let px=ax,py=ay,pz=az;for(let i=1;i<=n;i++){const t=i/n,k=4*t*(1-t)*sag,x=ax+(bx-ax)*t,y=ay+(by-ay)*t-k,z=az+(bz-az)*t;
      this.beam(px,py,pz,x,y,z,r*2,r*2,DARK,col,false,'cable');
      if(solid){const dx=x-px,dy=y-py,dz=z-pz,l=Math.hypot(dx,dy,dz);this.solid((x+px)/2,(y+py)/2,(z+pz)/2,r*2+.3,r*2+.3,l,Math.atan2(dx,dz),-Math.asin(dy/l),0)}
      px=x;py=y;pz=z}}
  fire(x,y,z,size,smoke){this.o.fires.push({x:this.wx(x,z),y,z:this.wz(x,z),size,smoke})}
}
export const BLACK=[.012,.012,.013];

// Oriented box overlap (separating axis). Boxes: collider-like {x,y,z,hx,hy,hz,yaw,pitch,roll}. eps>0 tolerates touching.
export function axes(b){const p=b.pitch||0,l=b.roll||0,a=Math.cos(p),B=Math.sin(p),c=Math.cos(b.yaw||0),d=Math.sin(b.yaw||0),e=Math.cos(l),f=Math.sin(l);
  return[[c*e+d*f*B,a*f,c*f*B-d*e],[d*e*B-c*f,a*e,d*f+c*e*B],[a*d,-B,a*c]]}
export function overlap(A,B,eps=0){const R=Math.hypot(A.hx,A.hy,A.hz)+Math.hypot(B.hx,B.hy,B.hz),dx=B.x-A.x,dy=B.y-A.y,dz=B.z-A.z;if(dx*dx+dy*dy+dz*dz>R*R)return false;
  const a=axes(A),b=axes(B),ha=[A.hx,A.hy,A.hz],hb=[B.hx,B.hy,B.hz];
  const test=(x,y,z)=>{const n=Math.hypot(x,y,z);if(n<1e-6)return false;let r=0;for(let i=0;i<3;i++)r+=ha[i]*Math.abs(a[i][0]*x+a[i][1]*y+a[i][2]*z)+hb[i]*Math.abs(b[i][0]*x+b[i][1]*y+b[i][2]*z);
    return Math.abs(dx*x+dy*y+dz*z)>r-eps*n};
  for(let i=0;i<3;i++){if(test(...a[i])||test(...b[i]))return false}
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){const p=a[i],q=b[j];if(test(p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]))return false}
  return true}
