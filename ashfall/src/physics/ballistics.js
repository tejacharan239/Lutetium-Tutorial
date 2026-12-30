// Cannon rounds, sparks, guided missiles and flares. Pure maths; drawing is in visuals.js.
import {Vector3,Quaternion} from 'three';
import {Hit} from './collide.js';
const G=9.81;
const gauss=r=>{let a=0;for(let i=0;i<4;i++)a+=r();return(a-2)*1.73};// ~N(0,1), bounded

// First time in [0,dt] a point moving relative to a sphere centre touches it, or -1.
export function hitSphere(rx,ry,rz,vx,vy,vz,rad,dt){const c=rx*rx+ry*ry+rz*rz-rad*rad;if(c<=0)return 0;const a=vx*vx+vy*vy+vz*vz,b=rx*vx+ry*vy+rz*vz;if(b>=0||a<1e-9)return -1;
  const D=b*b-a*c;if(D<0)return -1;const t=(-b-Math.sqrt(D))/a;return t<=dt?t:-1}

// ---- cannon rounds and time-fuzed flak
export class Rounds{
  constructor(world,max=360,rand=Math.random){this.w=world;this.max=max;this.rand=rand;this.p=new Float64Array(max*3);this.v=new Float64Array(max*3);this.age=new Float32Array(max);this.hot=new Float32Array(max);this.fuse=new Float32Array(max);
    this.own=new Uint8Array(max);this.n=0;this.shot=0;this.hit=new Hit();this.targets=[];this.friends=[];/* own: 0 player, 1 hostile (hits the jet and friends), 2 a friend */this.onImpact=null;this.onTarget=null;this.testJet=null;this.onBurst=null}
  fire(x,y,z,dx,dy,dz,ix,iy,iz,own=0,muzzle=1050,sigma=.0022){if(this.n>=this.max)this.drop(0);const i=this.n++,a=i*3,R=this.rand;
    const l=1/Math.hypot(dx,dy,dz);dx=dx*l+gauss(R)*sigma;dy=dy*l+gauss(R)*sigma;dz=dz*l+gauss(R)*sigma;const u=muzzle*(1+gauss(R)*.004);
    this.p[a]=x;this.p[a+1]=y;this.p[a+2]=z;this.v[a]=dx*u+ix;this.v[a+1]=dy*u+iy;this.v[a+2]=dz*u+iz;this.age[i]=0;this.own[i]=own;this.hot[i]=this.shot++%4===0?1:0;this.fuse[i]=0;return i}
  drop(i){const l=--this.n;if(i===l)return;const a=i*3,b=l*3;for(let k=0;k<3;k++){this.p[a+k]=this.p[b+k];this.v[a+k]=this.v[b+k]}this.age[i]=this.age[l];this.hot[i]=this.hot[l];this.own[i]=this.own[l];this.fuse[i]=this.fuse[l]}
  shift(dx,dz){for(let i=0;i<this.n;i++){this.p[i*3]+=dx;this.p[i*3+2]+=dz}}
  step(dt){const p=this.p,v=this.v;for(let i=this.n-1;i>=0;i--){const a=i*3;this.age[i]+=dt;let sp=Math.sqrt(v[a]**2+v[a+1]**2+v[a+2]**2);
      if(this.fuse[i]>0){if(this.age[i]>=this.fuse[i]){this.onBurst?.(p[a],p[a+1],p[a+2]);this.drop(i);continue}}
      else if(this.age[i]>2.6||sp<90){this.drop(i);continue}
      const k=1/(1+.00062*sp*dt);v[a]*=k;v[a+1]=v[a+1]*k-G*dt;v[a+2]*=k;sp=Math.sqrt(v[a]**2+v[a+1]**2+v[a+2]**2);
      const dx=v[a]/sp,dy=v[a+1]/sp,dz=v[a+2]/sp;let L=sp*dt,tgt=null;const TT=this.own[i]===1?this.friends:this.targets;
      if(this.fuse[i]===0)for(let j=0;j<TT.length;j++){const T=TT[j];if(T.alive===false)continue;const q=T.position,w=T.velocity;const t=hitSphere(p[a]-q.x,p[a+1]-q.y,p[a+2]-q.z,v[a]-(w?w.x:0),v[a+1]-(w?w.y:0),v[a+2]-(w?w.z:0),T.radius||2,dt);if(t>=0&&t*sp<=L){L=t*sp;tgt=T}}
      if(this.own[i]===1&&this.testJet){const t=this.testJet(p[a],p[a+1],p[a+2],v[a],v[a+1],v[a+2],dt,this.fuse[i]>0);if(t>=0){if(this.fuse[i]>0)this.onBurst?.(p[a]+v[a]*t,p[a+1]+v[a+1]*t,p[a+2]+v[a+2]*t);this.drop(i);continue}}
      const H=this.w.cast(this.hit,p[a],p[a+1],p[a+2],dx,dy,dz,L,0);
      if(H){const N=H.normal,c=-(dx*N.x+dy*N.y+dz*N.z);const g=Math.asin(Math.min(1,Math.max(0,c))); // grazing angle
        const rico=g<.42&&this.rand()<.85*(1-g/.42)&&this.age[i]<2;this.onImpact?.(H,rico,sp,dx,dy,dz,this.own[i]);
        if(!rico){this.drop(i);continue}
        const s=sp*(.35+.3*this.rand()),j=.09;let X=dx+N.x*c*1.6+gauss(this.rand)*j,Y=dy+N.y*c*1.6+gauss(this.rand)*j,Z=dz+N.z*c*1.6+gauss(this.rand)*j;const o=X*N.x+Y*N.y+Z*N.z;if(o<.03){X+=N.x*(.05-o);Y+=N.y*(.05-o);Z+=N.z*(.05-o)}
        const m=s/Math.hypot(X,Y,Z);v[a]=X*m;v[a+1]=Y*m;v[a+2]=Z*m;p[a]=H.point.x+N.x*.05;p[a+1]=H.point.y+N.y*.05;p[a+2]=H.point.z+N.z*.05;this.age[i]=Math.max(this.age[i],1.9);continue}
      if(tgt){this.onTarget?.(tgt,p[a]+dx*L,p[a+1]+dy*L,p[a+2]+dz*L,this.own[i]);this.drop(i);continue}
      p[a]+=dx*L;p[a+1]+=dy*L;p[a+2]+=dz*L}}
}

// ---- hot fragments: gravity, drag, bounce on the ground height where they were made, cooling (faster in rain)
export class Sparks{
  constructor(max=520,rand=Math.random,floor=null){this.floor=floor;this.rain=0;this.y0=new Float32Array(max);this.gy=0;this.max=max;this.rand=rand;this.p=new Float32Array(max*3);this.v=new Float32Array(max*3);this.age=new Float32Array(max);this.life=new Float32Array(max);this.w=new Float32Array(max);this.n=0;this.next=0}
  add(x,y,z,vx,vy,vz,life=.8,w=.03){let i;if(this.n<this.max)i=this.n++;else i=this.next=(this.next+1)%this.max;const a=i*3;this.p[a]=x;this.p[a+1]=y;this.p[a+2]=z;this.v[a]=vx;this.v[a+1]=vy;this.v[a+2]=vz;this.age[i]=0;this.life[i]=life*(1-.45*this.rain);this.w[i]=w;this.y0[i]=this.gy}
  // Fan of n sparks around a base velocity.
  burst(n,x,y,z,bx,by,bz,spread,life=.7,w=.03){const R=this.rand;this.gy=this.floor?this.floor(x,z):0;for(let k=0;k<n;k++){const f=.35+R();this.add(x,y,z,bx*f+gauss(R)*spread,by*f+gauss(R)*spread,bz*f+gauss(R)*spread,life*(.35+R()),w*(.6+R()*.8))}}
  shift(dx,dz){for(let i=0;i<this.n;i++){this.p[i*3]+=dx;this.p[i*3+2]+=dz}}
  step(dt){const{p,v}=this;for(let i=this.n-1;i>=0;i--){if((this.age[i]+=dt)>this.life[i]){const l=--this.n;if(i!==l){const a=i*3,b=l*3;for(let k=0;k<3;k++){p[a+k]=p[b+k];v[a+k]=v[b+k]}this.age[i]=this.age[l];this.life[i]=this.life[l];this.w[i]=this.w[l];this.y0[i]=this.y0[l]}continue}
      const a=i*3,s=Math.sqrt(v[a]**2+v[a+1]**2+v[a+2]**2),k=1/(1+(.6+.012*s)*dt);v[a]*=k;v[a+1]=v[a+1]*k-G*dt;v[a+2]*=k;p[a]+=v[a]*dt;p[a+1]+=v[a+1]*dt;p[a+2]+=v[a+2]*dt;
      const f=this.y0[i]+.02;if(p[a+1]<f&&v[a+1]<0){p[a+1]=f;v[a+1]*=-.35;v[a]*=.7;v[a+2]*=.7}}}
}

// ---- flares: burning decoys
export class Flares{
  constructor(max=24,floor=null){this.max=max;this.floor=floor;this.a=Array.from({length:max},()=>({on:false,position:new Vector3(),velocity:new Vector3(),age:0,life:4,heat:0,trail:null}))}
  add(p,v,life=4.2){let f=this.a[0];for(const g of this.a){if(!g.on){f=g;break}if(g.age>f.age)f=g}if(f.on)f.trail?.stop?.();f.on=true;f.position.copy(p);f.velocity.copy(v);f.age=0;f.life=life;f.heat=0;f.trail=null;return f}
  shift(dx,dz){for(const f of this.a){f.position.x+=dx;f.position.z+=dz}}
  step(dt){for(const f of this.a){if(!f.on)continue;f.age+=dt;if(f.age>f.life||f.position.y<(this.floor?this.floor(f.position.x,f.position.z):0)+.2){f.on=false;f.heat=0;f.trail?.stop?.();f.trail=null;continue}
      const v=f.velocity,k=1/(1+.011*v.length()*dt);v.multiplyScalar(k);v.y-=G*.8*dt;f.position.addScaledVector(v,dt);
      f.heat=Math.min(1,f.age/.12)*Math.min(1,(f.life-f.age)/.7)}}
}

// ---- guided missiles
const R=new Vector3(),V=new Vector3(),O=new Vector3(),A=new Vector3(),D=new Vector3(),U=new Vector3(),FWD=new Vector3(0,0,-1),Qt=new Quaternion();
export const MISSILE={mass:86,fuel:27,boost:1.6,sustain:4,boostF:21000,sustainF:5200,cd:4.4e-5,N:4,fuze:5,arm:.28,life:9,cone:1.05};
export class Missiles{
  constructor(world,flares,max=12,rand=Math.random){this.w=world;this.flares=flares;this.rand=rand;this.hit=new Hit();this.onEnd=null;
    this.a=Array.from({length:max},()=>({on:false,position:new Vector3(),velocity:new Vector3(),quaternion:new Quaternion(),accel:new Vector3(),target:null,decoy:null,owner:'player',age:0,mass:86,thrust:0,gmax:30,lost:0,look:0,gone:0,miss:1e9,radius:.5,hp:1,alive:false,trail:null}))}
  launch(pos,vel,quat,target,owner='player',o){let m=null;for(const c of this.a)if(!c.on){m=c;break}if(!m)return null;
    m.on=m.alive=true;m.position.copy(pos);m.velocity.copy(vel);if(quat)m.quaternion.copy(quat);else m.quaternion.setFromUnitVectors(FWD,U.copy(vel).normalize());
    U.copy(FWD).applyQuaternion(m.quaternion);if(m.velocity.dot(U)<45)m.velocity.addScaledVector(U,45-m.velocity.dot(U)); // ejected from its tube
    m.accel.set(0,0,0);m.target=target||null;m.decoy=null;m.owner=owner;m.age=0;m.mass=MISSILE.mass;m.thrust=0;m.gmax=o?.gmax??(owner==='player'?32:20);m.ignite=o?.ignite??(owner==='player'?.18:0);m.lost=0;m.look=0;m.miss=1e9;m.hp=1;m.trail=null;m.gone=0;return m}
  end(m,why,pos,hit){m.on=m.alive=false;m.trail?.stop?.();m.trail=null;const t=m.target;this.onEnd?.(m,why,pos,hit,t);m.target=m.decoy=null}
  shift(dx,dz){for(const m of this.a){m.position.x+=dx;m.position.z+=dz}}
  clear(){for(const m of this.a)if(m.on){m.on=m.alive=false;m.trail?.stop?.();m.trail=null;m.target=m.decoy=null}}
  step(dt){for(const m of this.a)if(m.on)this.fly(m,dt)}
  // Flares compete with the target in the seeker. Heat ratio and angle off the current line of sight set the odds per look.
  consider(m,dt){m.look-=dt;if(m.look>0||m.decoy||!m.target)return;m.look=.1;
    U.copy(m.target.position).sub(m.position);const d=U.length();U.multiplyScalar(1/d);const heat=(m.target.heat??(.55+.9*(m.target.boost||0)));
    for(const f of this.flares.a){if(!f.on||f.heat<.1)continue;V.copy(f.position).sub(m.position);const r=V.length();V.multiplyScalar(1/r);if(r>d*1.6)continue;const c=V.dot(U);if(c<.94)continue;
      const ang=Math.acos(Math.min(1,c)),q=f.heat*1.6*(d*d)/(r*r+1),p=(m.owner==='hostile'?.24:.13)*Math.exp(-((ang/.16)**2))*q/(q+heat);if(this.rand()<p){m.decoy=f;return}}}
  fly(m,dt){const M=MISSILE,p=m.position,v=m.velocity;m.age+=dt;
    const burn=m.age-m.ignite;m.thrust=burn<0?0:burn<M.boost?M.boostF:burn<M.boost+M.sustain?M.sustainF:0;
    if(m.thrust)m.mass=Math.max(M.mass-M.fuel,m.mass-m.thrust/2450*dt); // Isp ~250 s
    let sp=v.length();U.copy(v).multiplyScalar(1/Math.max(sp,1));
    this.consider(m,dt);if(m.decoy&&!m.decoy.on){m.decoy=null;m.target=null}
    const T=m.decoy||(m.target&&m.target.alive!==false?m.target:null);A.set(0,G,0);
    if(T&&burn>.05){const tv=T.velocity;R.copy(T.position).sub(p);const d=R.length();V.set((tv?tv.x:0)-v.x,(tv?tv.y:0)-v.y,(tv?tv.z:0)-v.z);
      const c=R.dot(U)/d;if(c<Math.cos(M.cone)&&m.age>(m.owner==='hostile'?1.8:0))m.lost+=dt; // ground launches are steered by their radar until they have turned over
     else m.lost=0;
      if(m.lost>.2){m.target=null;m.decoy=null}
      else if(m.lost===0){O.copy(R).cross(V).multiplyScalar(1/(d*d));D.copy(V).cross(O).multiplyScalar(M.N);A.add(D);
        const vc=-R.dot(V)/d;if(vc<120||c<.93){D.copy(R).multiplyScalar(1/d).addScaledVector(U,-c).multiplyScalar(sp*2.2);A.add(D)}} // pursuit until PN has a closing geometry
    }
    A.addScaledVector(U,-A.dot(U));const lim=Math.min(m.gmax,Math.max(sp*sp/2600,m.owner==='hostile'&&m.age<1.3?24:0))*G,al=A.length(); // thrust vectoring tips a ground launch over while fins have no bite
   if(al>lim)A.multiplyScalar(lim/al);
    m.accel.lerp(A,1-Math.exp(-dt/.09)); // airframe lag
    const drag=M.cd*sp*sp*(1+.6*(m.accel.length()/(30*G))**2);
    v.addScaledVector(U,m.thrust/m.mass*dt-drag*dt).addScaledVector(m.accel,dt);v.y-=G*dt;
    sp=v.length();D.copy(v).multiplyScalar(1/sp).addScaledVector(m.accel,.00035).normalize();Qt.setFromUnitVectors(FWD,U.copy(FWD).applyQuaternion(m.quaternion).normalize());// nose follows flight path with a little incidence
    Qt.setFromUnitVectors(U,D);m.quaternion.premultiply(Qt).normalize();
    // fuze: closest approach to the target inside this step
    const real=T;if(real&&m.age>M.arm){const tv=real.velocity;R.copy(real.position).sub(p);V.set((tv?tv.x:0)-v.x,(tv?tv.y:0)-v.y,(tv?tv.z:0)-v.z);const a=V.lengthSq(),t=a>0?-R.dot(V)/a:0,s=t<0?0:t>dt?dt:t;
      const d=D.copy(R).addScaledVector(V,s).length(),rr=real===m.decoy?1.5:(real.radius||2);m.miss=Math.min(m.miss,d);
      if(d<rr||(t<=dt&&d<rr+M.fuze)){D.copy(p).addScaledVector(v,s);if(!this.block(m,D,s)){this.end(m,real===m.decoy?'decoy':'target',D,null)}return}}
    if(this.block(m,D.copy(p).addScaledVector(v,dt),dt))return;p.copy(D);
    if(m.age>M.life||(m.age>2&&!m.target&&!m.decoy&&m.owner==='hostile'&&(m.gone+=dt)>.9)){this.end(m,'expire',p,null)}}
  block(m,to,dt){const h=this.w.sweep(m.position,to,.08,this.hit);if(!h||m.age<(m.owner==='hostile'?.25:.03))return false; // clear of its own launcher first
    this.end(m,'world',h.point,h);return true}
}
