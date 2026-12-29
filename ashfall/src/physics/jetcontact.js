// Aircraft against the world: swept collision points, graze or crash, terrain and water, clearance, near misses, gates.
import {Vector3,Quaternion} from 'three';
import {Hit,sdBox,WATER} from './collide.js';
import {inAirport} from '../core/map.js';

export const LIMIT={tip:36,body:22,ground:13,soft:6,water:3}; // m/s of normal speed a wing tip / the fuselage / a belly touch survives
const HARD=/runway|taxi|apron|road|concrete|asphalt|plaza|street/;
const NEAR=7,RANGE=60;

export function createJetContact(ctx,W){
  const pos=new Vector3(),quat=new Quaternion(),a=new Vector3(),b=new Vector3(),r=new Vector3(),vp=new Vector3(),w=new Vector3(),fwd=new Vector3(),iq=new Quaternion(),t=new Vector3(),J=new Vector3();
  let valid=false,pts=[],key=null,first=0,quiet=0,contactKey=null,contactT=-9,time=0,rad=12,clearTick=0;const hit=new Hit(),best=new Hit(),list=[],near=[];
  for(let i=0;i<12;i++)near.push({ref:null,min:1e9,seen:0,done:false,pos:new Vector3(),collider:null});
  const self={clearance:RANGE,gates:new Map(),surface:'',wheels:false};let above=99;
  const surfaceAt=(X,Z)=>{const k=ctx.airport?.surface&&inAirport(X,Z)?ctx.airport.surface(X,Z):null;return k||W.g.kind||''};
  // Wheels carry the jet: on the ground, or gear down over hard, flat ground with a survivable sink rate. The jet module does that contact.
  function onWheels(st){const N=W.slope(st.position.x,st.position.z);above=st.position.y-W.g.y;const wet=W.g.kind==='water',k=self.surface=surfaceAt(st.position.x+W.o.x,st.position.z+W.o.z);if(wet)return false;return N[1]>.93&&(!!st.onGround||(st.gear>.8&&HARD.test(k)&&st.velocity.y>-7))}

  // Contact points: the jet's probes, plus points along the leading edges close enough that a cable cannot pass between them.
  function build(st){const P=st.probes;key=P;first=P.length;pts=[];let nose=P[0],tail=P[0],tip=P[0];for(const p of P){if(p.z<nose.z)nose=p;if(p.z>tail.z)tail=p;if(Math.abs(p.x)>Math.abs(tip.x))tip=p}
    const X=Math.abs(tip.x)||1;const add=(p,extra)=>pts.push({p:p.clone(),tip:Math.abs(p.x)>X*.45,extra});for(const p of P)add(p,false);
    const root=nose.z+(tail.z-nose.z)*.42,seg=(x0,y0,z0,x1,y1,z1)=>{const n=Math.ceil(Math.hypot(x1-x0,y1-y0,z1-z0)/.75);for(let i=1;i<n;i++)add(t.set(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,z0+(z1-z0)*i/n),true)};
    seg(nose.x,nose.y,nose.z,0,0,root);for(const s of[-1,1])seg(0,0,root,s*X,tip.y,tip.z);rad=0;for(const q of pts)rad=Math.max(rad,q.p.length())}

  function bodyKick(st,n,vn,lim,rel){ // turns the nose off the wall and rolls with the contact arm
    fwd.set(0,0,-1).applyQuaternion(st.quaternion);const k=Math.min(1,vn/lim);w.crossVectors(fwd,n).multiplyScalar(.10+.45*k);J.crossVectors(rel,n);w.addScaledVector(fwd,J.dot(fwd)*(.03+.11*k));
    iq.copy(st.quaternion).invert();w.applyQuaternion(iq);if(st.omega)st.omega.add(w)}

  // Returns the crash hit or null.
  function step(dt,st,P){time+=dt;quiet-=dt;if(!st.alive){valid=false;return null}if(key!==st.probes||first!==st.probes.length)build(st);
    if(!valid||pos.distanceToSquared(st.position)>400){pos.copy(st.position);quat.copy(st.quaternion);valid=true;return null}
    const m=pos.distanceTo(st.position)*.5+.5,n=W.gather((pos.x+st.position.x)/2,(pos.y+st.position.y)/2,(pos.z+st.position.z)/2,rad+m,rad+m,rad+m,list);
    let crash=null;above=st.position.y-W.height(st.position.x,st.position.z);const low=above<rad+2,wheels=self.wheels=low&&onWheels(st),skip=wheels||!low?'ground':undefined;
    if(st.onGround&&!wheels&&W.g.kind==='water'&&above<3.4){best.point.copy(st.position);best.point.y-=above;best.normal.set(0,1,0);best.collider=WATER;best.chunk=best.box=null;best.surface='water';crash=best} // rolled off the edge
    else if(n||low&&!wheels){let found=null,worst=-1;
      for(let i=0;i<pts.length;i++){const q=pts[i];a.copy(q.p).applyQuaternion(quat).add(pos);r.copy(q.p).applyQuaternion(st.quaternion);b.copy(r).add(st.position);const R=q.extra?.38:.15;
        const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.sqrt(dx*dx+dy*dy+dz*dz)||1e-9;const h=W.cast(hit,a.x,a.y,a.z,dx/l,dy/l,dz/l,l,R,list,n,skip);if(!h)continue;
        if(q.extra&&(!h.box||h.box.thin>2.5))continue; // the filler points only exist for thin things
        iq.copy(st.quaternion);w.copy(st.omega||t.set(0,0,0)).applyQuaternion(iq);vp.crossVectors(w,r).add(st.velocity);let vn=-vp.dot(h.normal);
        // A cable or pole is not a surface to slide along: judge it by the speed across it.
        let lim=h.box?(q.tip?LIMIT.tip:LIMIT.body):h.surface==='water'?LIMIT.water:HARD.test(surfaceAt(h.point.x+W.o.x,h.point.z+W.o.z))?LIMIT.ground:LIMIT.soft;const pen=Math.max(0,R-(b.x-h.point.x)*h.normal.x-(b.y-h.point.y)*h.normal.y-(b.z-h.point.z)*h.normal.z);
        if(vn<=0&&!h.inside)continue;const sev=vn/lim;if(sev>worst){worst=sev;found=q;best.copy(h);best.depth=pen;best.vn=vn;best.lim=lim}}
      if(found){const N=best.normal,vn=best.vn;const ref=best.collider.ref||best.collider;
        if(worst>=1||best.box&&best.depth>3.2)crash=best;
        else{ // graze: out of the wall, lose the inward speed, rub off a little, get turned away
          st.position.addScaledVector(N,best.depth+.03);const into=-st.velocity.dot(N);if(into>0)st.velocity.addScaledVector(N,into*1.12);st.velocity.multiplyScalar(1-.004-.01*Math.max(0,worst));
          if(quiet<=0){r.copy(found.p).applyQuaternion(st.quaternion);bodyKick(st,N,Math.max(vn,2),best.lim,r);quiet=.11;
            const sev=Math.min(1,.12+.88*Math.max(0,worst));ctx.events.emit('scrape',{pos:best.point.clone(),normal:N.clone(),severity:sev,damage:.03+.17*sev*sev,speed:st.velocity.length(),collider:best.collider})}
          contactKey=ref;contactT=time}}}
    if(!crash)gates(st);pos.copy(st.position);quat.copy(st.quaternion);
    if(++clearTick&1)measure(st);return crash}

  // tile.gates: {X,Z,y,w,h,heading} with y the middle of the opening. The jet's centre has to cross the plane inside it.
  function gates(st){for(const G of self.gates.values()){const g=G.g,ax=pos.x+W.o.x-g.X,az=pos.z+W.o.z-g.Z;if(ax*ax+az*az>14400)continue;const bx=st.position.x+W.o.x-g.X,bz=st.position.z+W.o.z-g.Z,s=Math.sin(g.heading||0),c=Math.cos(g.heading||0),fa=-ax*s-az*c,fb=-bx*s-bz*c;
      if(fa*fb>0||fa===fb||time-G.t<3)continue;const k=fa/(fa-fb),lat=Math.abs((ax+(bx-ax)*k)*c-(az+(bz-az)*k)*s),up=Math.abs(pos.y+(st.position.y-pos.y)*k-g.y),m=Math.min(g.w/2-lat,g.h/2-up);if(m<=0)continue;
      G.t=time;ctx.events.emit('gate',{gate:g,dist:m})}}
  self.addGates=t=>{for(const g of t.gates||[]){const o=self.gates.get(g.id);if(o){o.g=g;o.tile=t}else self.gates.set(g.id,{g,tile:t,t:-9})}};
  self.dropGates=t=>{for(const[k,o]of self.gates)if(o.tile===t)self.gates.delete(k)};

  // Closest solid, sampled along fuselage and wing; near misses are reported once, when the gap starts to open again.
  function measure(st){const n=W.gather(st.position.x,st.position.y,st.position.z,RANGE,RANGE,RANGE,list),seen=time,X0=W.o.x,Z0=W.o.z;let c=Math.min(RANGE,Math.max(0,above-1));
    for(let i=0;i<first;i++){a.copy(pts[i].p).applyQuaternion(st.quaternion).add(st.position);if(above<30)c=Math.min(c,Math.max(0,a.y-W.height(a.x,a.z)));pts[i].w=pts[i].w||new Vector3();pts[i].w.copy(a)}
    for(let k=0;k<n;k++){const B=list[k],p=st.position,far=sdBox(B,p.x+X0,p.y,p.z+Z0)-rad;if(far>=Math.max(c,NEAR+2))continue;
      let d=1e9,q=null;for(let i=0;i<first;i++){const P=pts[i].w,e=sdBox(B,P.x+X0,P.y,P.z+Z0);if(e<d){d=e;q=P}}
      if(d<c)c=Math.max(0,d);if(d>NEAR+2||B.collider.kind==='prop'&&d>2.5)continue;
      const ref=B.collider.ref||B.collider;let s=null,old=near[0];for(const e of near){if(e.ref===ref){s=e;break}if(e.seen<old.seen)old=e}
      if(!s){s=old;s.ref=ref;s.min=1e9;s.done=false;s.collider=B.collider}s.seen=seen;if(d<s.min){s.min=d;s.pos.copy(q);s.collider=B.collider}}
    for(const e of near){if(!e.ref)continue;const gone=e.seen<time-.05;if(!e.done&&e.min<NEAR&&(gone||passed(e,st))){e.done=true;if(!(contactKey===e.ref&&time-contactT<1.5)&&e.min>0&&!st.onGround)ctx.events.emit('nearMiss',{dist:e.min,pos:e.pos.clone(),collider:e.collider})}
      if(gone&&time-e.seen>2)e.ref=null}
    self.clearance=c}
  // The closest point has fallen well behind the jet, so the minimum is final.
  function passed(e,st){return t.copy(e.pos).sub(st.position).dot(st.velocity)<-rad*1.5*st.speed}
  return Object.assign(self,{step,points:()=>pts,shift(dx,dz){pos.x+=dx;pos.z+=dz;for(const e of near){e.pos.x+=dx;e.pos.z+=dz}},reset(){valid=false;quiet=0;contactKey=null;self.clearance=RANGE;for(const e of near)e.ref=null;for(const g of self.gates.values())g.t=-9}})}
