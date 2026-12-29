// Rigid bodies for debris, wreckage and falling hazards. Structure of arrays, boxes with 8 contact corners.
// Angular state is the angular MOMENTUM L (world): free tumbling keeps L exactly, so gyroscopic motion cannot blow up.
import {sdBox,Hit} from './collide.js';
export const G=9.81;
const AIR=.6;// half air density

export class Bodies{
  constructor(world,max=600,rand=Math.random){this.w=world;this.max=max;this.rand=rand;const f=n=>new Float64Array(max*n);
    this.p=f(3);this.v=f(3);this.q=f(4);this.L=f(3);this.o=f(3);      // position, velocity, orientation, momentum, angular velocity (world)
    this.h=f(3);this.im=f(1);this.ii=f(3);this.kd=f(3);this.rad=f(1); // half extents, 1/mass, 1/inertia (body axes), drag per axis, bounding radius
    this.s=f(3);this.e=f(1);this.mu=f(1);this.age=f(1);this.life=f(1);this.still=f(1);this.heat=f(1);this.seed=f(1);this.tint=f(1);
    this.type=new Uint8Array(max);this.state=new Uint8Array(max);     // state: 0 free, 1 awake, 2 asleep, 3 kinematic (posed from outside)
    this.pin=new Uint8Array(max);this.hits=new Uint16Array(max);      // pin: never recycled / expired
    this.free=new Int32Array(max);this.nf=max;for(let i=0;i<max;i++)this.free[i]=max-1-i;
    this.act=new Int32Array(max);this.at=new Int32Array(max);this.n=0;this.rest=new Array(max).fill(null);
    this.gh=f(1);this.gx=f(1);this.gz=f(1);this.gax=f(1);this.gaz=f(1);this.gk=new Uint8Array(max); // cached terrain plane under the body: height, slope, where sampled, 1 = water, 2 = not sampled
    this.list=[];this.hit=new Hit();this.onHit=null;this.wind={x:0,y:0,z:0};this.fade=1.1}

  spawn(o){ // {x,y,z,vx,vy,vz, hx,hy,hz (collision half extents), sx,sy,sz (visual scale), density, type, life, e, mu, heat, tint, pin, spin | wx,wy,wz, qx..qw}
    let i;if(this.nf)i=this.free[--this.nf];else{i=this.victim();if(i<0)return -1;this.kill(i);i=this.free[--this.nf]}
    const a=i*3,b=i*4,R=this.rand,hx=o.hx,hy=o.hy,hz=o.hz;
    this.p[a]=o.x;this.p[a+1]=o.y;this.p[a+2]=o.z;this.v[a]=o.vx||0;this.v[a+1]=o.vy||0;this.v[a+2]=o.vz||0;
    if(o.qw!==undefined){this.q[b]=o.qx;this.q[b+1]=o.qy;this.q[b+2]=o.qz;this.q[b+3]=o.qw}
    else{let x=R()-.5,y=R()-.5,z=R()-.5,w=R()-.5,l=1/Math.sqrt(x*x+y*y+z*z+w*w+1e-9);this.q[b]=x*l;this.q[b+1]=y*l;this.q[b+2]=z*l;this.q[b+3]=w*l}
    this.h[a]=hx;this.h[a+1]=hy;this.h[a+2]=hz;this.s[a]=o.sx??hx;this.s[a+1]=o.sy??hy;this.s[a+2]=o.sz??hz;
    const m=(o.density??2400)*8*hx*hy*hz,im=1/m;this.im[i]=im;this.ii[a]=3*im/(hy*hy+hz*hz);this.ii[a+1]=3*im/(hx*hx+hz*hz);this.ii[a+2]=3*im/(hx*hx+hy*hy);
    const k=AIR*1.15*4*im;this.kd[a]=k*hy*hz;this.kd[a+1]=k*hx*hz;this.kd[a+2]=k*hx*hy;this.rad[i]=Math.sqrt(hx*hx+hy*hy+hz*hz);
    let wx=o.wx,wy=o.wy,wz=o.wz;if(wx===undefined){const s=o.spin??6;wx=(R()-.5)*2*s;wy=(R()-.5)*2*s;wz=(R()-.5)*2*s}this.setOmega(i,wx,wy,wz);
    this.e[i]=o.e??.28;this.mu[i]=o.mu??.6;this.age[i]=0;this.life[i]=o.life??12;this.still[i]=0;this.heat[i]=o.heat||0;this.tint[i]=o.tint||0;this.seed[i]=R();
    this.type[i]=o.type||0;this.state[i]=o.kinematic?3:1;this.pin[i]=o.pin?1:0;this.hits[i]=0;this.gk[i]=2;this.rest[i]=null;this.at[i]=this.n;this.act[this.n++]=i;return i}
  victim(){let b=-1,s=-1;for(let k=0;k<this.n;k++){const i=this.act[k];if(this.pin[i])continue;const v=this.age[i]/this.life[i]+(this.state[i]===2?.5:0)+(this.rad[i]<.3?.2:0);if(v>s){s=v;b=i}}return b}
  kill(i){if(!this.state[i])return;this.state[i]=0;this.rest[i]=null;const k=this.at[i],l=this.act[--this.n];this.act[k]=l;this.at[l]=k;this.free[this.nf++]=i}
  clear(){while(this.n)this.kill(this.act[this.n-1])}
  shift(dx,dz){for(let k=0;k<this.n;k++){const i=this.act[k];this.p[i*3]+=dx;this.p[i*3+2]+=dz;this.gax[i]+=dx;this.gaz[i]+=dz}}
  // Terrain under the body, sampled again only after it moved: far less often while it is high up.
  terrain(i){const a=i*3,x=this.p[a],z=this.p[a+2],dx=x-this.gax[i],dz=z-this.gaz[i],up=this.p[a+1]-this.gh[i]-this.rad[i],lim=Math.max(1.2,up*.5);if(this.gk[i]!==2&&dx*dx+dz*dz<lim*lim)return;
    if(up>12&&this.gk[i]!==2){this.gh[i]=this.w.height(x,z);this.gx[i]=this.gz[i]=0}else{const N=this.w.slope(x,z);this.gh[i]=this.w.g.y;this.gx[i]=-N[0]/N[1];this.gz[i]=-N[2]/N[1]}
    this.gk[i]=this.w.g.kind==='water'?1:0;this.gax[i]=x;this.gaz[i]=z}
  wake(i){if(this.state[i]===2){this.state[i]=1;this.still[i]=0;this.rest[i]=null}}

  // R^T * v, times diag(ii), times R: applies the world inverse inertia. Result in this.tx..tz
  invI(i,x,y,z){const b=i*4,a=i*3,Q=this.q,X=Q[b],Y=Q[b+1],Z=Q[b+2],W=Q[b+3];
    const m0=1-2*(Y*Y+Z*Z),m1=2*(X*Y+W*Z),m2=2*(X*Z-W*Y),m3=2*(X*Y-W*Z),m4=1-2*(X*X+Z*Z),m5=2*(Y*Z+W*X),m6=2*(X*Z+W*Y),m7=2*(Y*Z-W*X),m8=1-2*(X*X+Y*Y);
    const u=(m0*x+m1*y+m2*z)*this.ii[a],v=(m3*x+m4*y+m5*z)*this.ii[a+1],w=(m6*x+m7*y+m8*z)*this.ii[a+2];
    this.tx=m0*u+m3*v+m6*w;this.ty=m1*u+m4*v+m7*w;this.tz=m2*u+m5*v+m8*w}
  setOmega(i,x,y,z){const b=i*4,a=i*3,Q=this.q,X=Q[b],Y=Q[b+1],Z=Q[b+2],W=Q[b+3];
    const m0=1-2*(Y*Y+Z*Z),m1=2*(X*Y+W*Z),m2=2*(X*Z-W*Y),m3=2*(X*Y-W*Z),m4=1-2*(X*X+Z*Z),m5=2*(Y*Z+W*X),m6=2*(X*Z+W*Y),m7=2*(Y*Z-W*X),m8=1-2*(X*X+Y*Y);
    const u=(m0*x+m1*y+m2*z)/this.ii[a],v=(m3*x+m4*y+m5*z)/this.ii[a+1],w=(m6*x+m7*y+m8*z)/this.ii[a+2];
    this.L[a]=m0*u+m3*v+m6*w;this.L[a+1]=m1*u+m4*v+m7*w;this.L[a+2]=m2*u+m5*v+m8*w;this.o[a]=x;this.o[a+1]=y;this.o[a+2]=z}
  impulse(i,jx,jy,jz,rx=0,ry=0,rz=0){ // world impulse at offset r from the centre of mass
    const a=i*3,m=this.im[i],v=this.v,L=this.L,o=this.o;v[a]+=jx*m;v[a+1]+=jy*m;v[a+2]+=jz*m;
    const x=ry*jz-rz*jy,y=rz*jx-rx*jz,z=rx*jy-ry*jx;L[a]+=x;L[a+1]+=y;L[a+2]+=z;this.invI(i,x,y,z);o[a]+=this.tx;o[a+1]+=this.ty;o[a+2]+=this.tz}
  energy(i){const a=i*3,v=this.v,m=1/this.im[i];return .5*m*(v[a]**2+v[a+1]**2+v[a+2]**2)+.5*(this.L[a]*this.o[a]+this.L[a+1]*this.o[a+1]+this.L[a+2]*this.o[a+2])+m*G*this.p[a+1]}

  // One contact: normal impulse with restitution, then Coulomb friction. Each impulse alone removes energy.
  contact(i,rx,ry,rz,nx,ny,nz){const a=i*3,v=this.v,o=this.o,im=this.im[i];
    let x=v[a]+o[a+1]*rz-o[a+2]*ry,y=v[a+1]+o[a+2]*rx-o[a]*rz,z=v[a+2]+o[a]*ry-o[a+1]*rx;const vn=x*nx+y*ny+z*nz;if(vn>=0)return 0;
    let cx=ry*nz-rz*ny,cy=rz*nx-rx*nz,cz=rx*ny-ry*nx;this.invI(i,cx,cy,cz);
    const k=im+cx*this.tx+cy*this.ty+cz*this.tz,j=-(1+(vn<-1.2?this.e[i]:0))*vn/k;this.impulse(i,nx*j,ny*j,nz*j,rx,ry,rz);
    x=v[a]+o[a+1]*rz-o[a+2]*ry;y=v[a+1]+o[a+2]*rx-o[a]*rz;z=v[a+2]+o[a]*ry-o[a+1]*rx;const w=x*nx+y*ny+z*nz;x-=w*nx;y-=w*ny;z-=w*nz;
    const s=Math.sqrt(x*x+y*y+z*z);if(s>1e-4){x/=-s;y/=-s;z/=-s;cx=ry*z-rz*y;cy=rz*x-rx*z;cz=rx*y-ry*x;this.invI(i,cx,cy,cz);
      const f=Math.min(s/(im+cx*this.tx+cy*this.ty+cz*this.tz),this.mu[i]*j);this.impulse(i,x*f,y*f,z*f,rx,ry,rz)}
    return -vn}

  // Rotation with the momentum held fixed: midpoint rule, second order, so spin energy does not drift.
  turn(i,dt){const a=i*3,b=i*4,Q=this.q,o=this.o,L=this.L,x=Q[b],y=Q[b+1],z=Q[b+2],w=Q[b+3];let p=o[a],q=o[a+1],r=o[a+2],h=dt*.25;
    if(p*p+q*q+r*r>.25){this.rot(b,x,y,z,w,p*h,q*h,r*h);this.invI(i,L[a],L[a+1],L[a+2]);p=this.tx;q=this.ty;r=this.tz}
    h=dt*.5;this.rot(b,x,y,z,w,p*h,q*h,r*h);this.invI(i,L[a],L[a+1],L[a+2]);o[a]=this.tx;o[a+1]=this.ty;o[a+2]=this.tz}
  rot(b,x,y,z,w,p,q,r){const Q=this.q,X=x+p*w+q*z-r*y,Y=y+q*w+r*x-p*z,Z=z+r*w+p*y-q*x,W=w-p*x-q*y-r*z,l=1/Math.sqrt(X*X+Y*Y+Z*Z+W*W);Q[b]=X*l;Q[b+1]=Y*l;Q[b+2]=Z*l;Q[b+3]=W*l}

  step(dt){for(let k=this.n-1;k>=0;k--){const i=this.act[k];this.age[i]+=dt;if(this.heat[i]>0)this.heat[i]*=1-.45*dt;
    if(this.age[i]>this.life[i]+this.fade&&!this.pin[i]){this.kill(i);continue}if(this.state[i]===1)this.body(i,dt)}}

  body(i,dt){const a=i*3,p=this.p,v=this.v,o=this.o,L=this.L,h=this.h,Q=this.q,b=i*4,W=this.w,rad=this.rad[i];
    // drag resolved on the body axes: flat pieces glide edge-on and brake face-on. Implicit, never reverses the flow.
    let X=Q[b],Y=Q[b+1],Z=Q[b+2],q=Q[b+3];
    const m0=1-2*(Y*Y+Z*Z),m1=2*(X*Y+q*Z),m2=2*(X*Z-q*Y),m3=2*(X*Y-q*Z),m4=1-2*(X*X+Z*Z),m5=2*(Y*Z+q*X),m6=2*(X*Z+q*Y),m7=2*(Y*Z-q*X),m8=1-2*(X*X+Y*Y);
    const ax=v[a]-this.wind.x,ay=v[a+1]-this.wind.y,az=v[a+2]-this.wind.z;
    let s0=m0*ax+m1*ay+m2*az,s1=m3*ax+m4*ay+m5*az,s2=m6*ax+m7*ay+m8*az;
    s0*=1/(1+this.kd[a]*Math.abs(s0)*dt)-1;s1*=1/(1+this.kd[a+1]*Math.abs(s1)*dt)-1;s2*=1/(1+this.kd[a+2]*Math.abs(s2)*dt)-1;
    v[a]+=m0*s0+m3*s1+m6*s2;v[a+1]+=m1*s0+m4*s1+m7*s2-G*dt;v[a+2]+=m2*s0+m5*s1+m8*s2;
    const sp=Math.sqrt(v[a]**2+v[a+1]**2+v[a+2]**2),mv=sp*dt;let n=0,big=0,bx=0,by=0,bz=0,bn=null;
    n=W.gather(p[a]+v[a]*dt*.5,p[a+1]+v[a+1]*dt*.5,p[a+2]+v[a+2]*dt*.5,rad+Math.abs(v[a])*dt*.5,rad+Math.abs(v[a+1])*dt*.5,rad+Math.abs(v[a+2])*dt*.5,this.list,false);
    if(n&&mv>rad*.35){ // fast: continuous test of a core sphere, so nothing passes through a thin deck
      const c=rad*.3,H=W.cast(this.hit,p[a],p[a+1],p[a+2],v[a]/sp,v[a+1]/sp,v[a+2]/sp,mv,c,this.list,n,'ground');
      if(H&&!H.inside&&H.box){const t=H.dist/sp,N=H.normal;p[a]+=v[a]*t;p[a+1]+=v[a+1]*t;p[a+2]+=v[a+2]*t;big=this.contact(i,-N.x*c,-N.y*c,-N.z*c,N.x,N.y,N.z);bx=H.point.x;by=H.point.y;bz=H.point.z;bn=H.box;this.cnx=N.x;this.cny=N.y;this.cnz=N.z;
        p[a]+=v[a]*(dt-t);p[a+1]+=v[a+1]*(dt-t);p[a+2]+=v[a+2]*(dt-t)}
      else{p[a]+=v[a]*dt;p[a+1]+=v[a+1]*dt;p[a+2]+=v[a+2]*dt}
    }else{p[a]+=v[a]*dt;p[a+1]+=v[a+1]*dt;p[a+2]+=v[a+2]*dt}
    const wd=1-.08*dt;L[a]*=wd;L[a+1]*=wd;L[a+2]*=wd;this.turn(i,dt);
    this.terrain(i);const sx0=this.gx[i],sz0=this.gz[i],G0=this.gh[i]+sx0*(p[a]-this.gax[i])+sz0*(p[a+2]-this.gaz[i]),ny0=1/Math.sqrt(1+sx0*sx0+sz0*sz0),gnd=(p[a+1]-G0)*ny0<rad;
    if(gnd&&this.gk[i]===1){if(p[a+1]<G0-rad*.2){ // into the water: a splash, then it slows and goes down
        if(this.hits[i]!==60000){this.onSplash?.(i,sp,p[a],G0,p[a+2]);this.hits[i]=60000;this.age[i]=Math.max(this.age[i],this.life[i]-.8)}const k=1-Math.min(.9,4*dt);v[a]*=k;v[a+1]=v[a+1]*k+G*.75*dt;v[a+2]*=k;L[a]*=k;L[a+1]*=k;L[a+2]*=k}return}
    if(!gnd&&!n){this.still[i]=0;if(big)this.report(i,big,bx,by,bz,bn);return}
    X=Q[b];Y=Q[b+1];Z=Q[b+2];q=Q[b+3];const hx=h[a],hy=h[a+1],hz=h[a+2];
    const ux=(1-2*(Y*Y+Z*Z))*hx,uy=2*(X*Y+q*Z)*hx,uz=2*(X*Z-q*Y)*hx,vx=2*(X*Y-q*Z)*hy,vy=(1-2*(X*X+Z*Z))*hy,vz=2*(Y*Z+q*X)*hy,wx=2*(X*Z+q*Y)*hz,wy=2*(Y*Z-q*X)*hz,wz=(1-2*(X*X+Y*Y))*hz;
    let touch=false,push=0,off=i&7;
    if(gnd){for(let c0=0;c0<8;c0++){const c=c0^off,sx=c&1?1:-1,sy=c&2?1:-1,sz=c&4?1:-1,rx=ux*sx+vx*sy+wx*sz,ry=uy*sx+vy*sy+wy*sz,rz=uz*sx+vz*sy+wz*sz,d=(G0+sx0*rx+sz0*rz-p[a+1]-ry)*ny0;if(d<=0)continue;
        const f=this.contact(i,rx,ry,rz,-sx0*ny0,ny0,-sz0*ny0);touch=true;if(d>push)push=d;if(f>big){big=f;bx=p[a]+rx;by=p[a+1]+ry;bz=p[a+2]+rz;bn=null;this.cnx=-sx0*ny0;this.cnz=-sz0*ny0;this.cny=ny0}}
      if(push>.004){const m=push-.004;p[a]-=sx0*ny0*m;p[a+1]+=ny0*m;p[a+2]-=sz0*ny0*m}}
    for(let k=0;k<n;k++){const B=this.list[k],xf=p[a]+W.o.x,zf=p[a+2]+W.o.z;
      const cx=xf-B.x,cy=p[a+1]-B.y,cz=zf-B.z,lx=cx*B.ux+cy*B.uy+cz*B.uz,ly=cx*B.vx+cy*B.vy+cz*B.vz,lz=cx*B.wx+cy*B.wy+cz*B.wz; // body centre in box space
      if(sdBox(B,xf,p[a+1],zf)>rad)continue;
      // Push out through the face the body is on, never through the far side of a thin deck.
      const fx=Math.abs(lx)-B.hx,fy=Math.abs(ly)-B.hy,fz=Math.abs(lz)-B.hz;const out=fx>0||fy>0||fz>0;let mx=0,ms=0,mNx=0,mNy=0,mNz=0;
      for(let c0=0;c0<8;c0++){const c=c0^off,sx=c&1?1:-1,sy=c&2?1:-1,sz=c&4?1:-1,rx=ux*sx+vx*sy+wx*sz,ry=uy*sx+vy*sy+wy*sz,rz=uz*sx+vz*sy+wz*sz;
        const X1=cx+rx,Y1=cy+ry,Z1=cz+rz,qx=X1*B.ux+Y1*B.uy+Z1*B.uz,qy=X1*B.vx+Y1*B.vy+Z1*B.vz,qz=X1*B.wx+Y1*B.wy+Z1*B.wz;
        if(Math.abs(qx)>B.hx||Math.abs(qy)>B.hy||Math.abs(qz)>B.hz)continue;
        let d=1e9,ax=0;const dx=lx<0?B.hx+qx:B.hx-qx,dy=ly<0?B.hy+qy:B.hy-qy,dz=lz<0?B.hz+qz:B.hz-qz;
        if(!out||fx>0){d=dx;ax=0}if((!out||fy>0)&&dy<d){d=dy;ax=1}if((!out||fz>0)&&dz<d){d=dz;ax=2}
        const s=ax===0?(lx<0?-1:1):ax===1?(ly<0?-1:1):(lz<0?-1:1),nx=(ax===0?B.ux:ax===1?B.vx:B.wx)*s,ny=(ax===0?B.uy:ax===1?B.vy:B.wy)*s,nz=(ax===0?B.uz:ax===1?B.vz:B.wz)*s;
        const f=this.contact(i,rx,ry,rz,nx,ny,nz);touch=true;if(d>mx){mx=d;mNx=nx;mNy=ny;mNz=nz}if(f>big){big=f;bx=p[a]+rx;by=p[a+1]+ry;bz=p[a+2]+rz;bn=B;this.cnx=nx;this.cny=ny;this.cnz=nz}}
      if(mx>.004){const m=Math.min(mx-.004,.5);p[a]+=mNx*m;p[a+1]+=mNy*m;p[a+2]+=mNz*m;if(mNy>.5)this.rest[i]=B.chunk}}
    if(big>2.5)this.report(i,big,bx,by,bz,bn);
    if(touch){const f=1-Math.min(.5,1.6*dt);L[a]*=f;L[a+1]*=f;L[a+2]*=f;o[a]*=f;o[a+1]*=f;o[a+2]*=f; // rolling resistance
      const e=v[a]**2+v[a+1]**2+v[a+2]**2+(o[a]**2+o[a+1]**2+o[a+2]**2)*rad*rad;
      if(e<.1){if((this.still[i]+=dt)>.4){this.state[i]=2;v[a]=v[a+1]=v[a+2]=L[a]=L[a+1]=L[a+2]=o[a]=o[a+1]=o[a+2]=0}}else this.still[i]=0}
    else this.still[i]=0}
  report(i,speed,x,y,z,box){this.hits[i]++;if(this.onHit)this.onHit(i,speed,x,y,z,this.cnx,this.cny,this.cnz,box)}
}
