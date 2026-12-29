// Ground targets (SAM launcher, radar, AA gun, truck, tank) and the hostile drone: state, hit reaction, death, drawing.
// Every part is one InstancedMesh for all vehicles, so a full mission costs a handful of draw calls.
import * as THREE from 'three';
import {PARTS,droneGeometry} from './vehicles.js';

const NAMES=[...Object.keys(PARTS),'drone'],IX=Object.fromEntries(NAMES.map((n,i)=>[n,i])),MAXT=12,CAP=MAXT+10;
export const PART0=20,DRONE=PART0+IX.drone; // body types for blown-off parts
const KIND={ // box: half extents and centre height of the collider; parts: [name, pivot xyz]
  sam:{hp:100,r:5,box:[1.5,1.45,5.9,1.5],boom:13,fire:7,loose:'samTubes',parts:[['samBody'],['samTubes',0,1.95,4.55]]},
  radar:{hp:60,r:4.6,box:[1.35,1.75,4.6,1.8],boom:9,fire:5,loose:'radarDish',parts:[['radarBody'],['radarDish',0,4.35,2]]},
  aaa:{hp:60,r:3.6,box:[2.9,.6,2.9,.6],boom:8,fire:4,loose:'aaaGuns',parts:[['aaaBase'],['aaaMount',0,.6,0],['aaaGuns',0,1.72,.05]]},
  convoy:{hp:40,r:4.2,box:[1.3,1.5,4.1,1.7],boom:9,fire:6,loose:null,parts:[['truck']]},
  tank:{hp:120,r:4,box:[1.85,1.05,3.6,1.1],boom:10,fire:5,loose:'tankTurret',parts:[['tankHull'],['tankTurret',0,1.44,-.25]]}};
const LOOSE={samTubes:[1.1,1.1,3.6],radarDish:[2.4,.9,.6],aaaGuns:[.4,.2,1.4],tankTurret:[1.2,.35,1.4],drone:[5,.35,2.6]};
KIND.truck=KIND.convoy;

export function createTargets(ctx,W,B,api){
  const fine=(ctx.q?.detail??1)>0,meshes=[],all=[],drones=[],m4=new THREE.Matrix4(),q=new THREE.Quaternion(),q2=new THREE.Quaternion(),e=new THREE.Euler(0,0,0,'YXZ'),v=new THREE.Vector3(),u=new THREE.Vector3(),one=new THREE.Vector3(1,1,1),UP=new THREE.Vector3(0,1,0),n=new THREE.Vector3(),fr=new THREE.Frustum(),ball=new THREE.Sphere(new THREE.Vector3(),9);
  for(const name of NAMES)meshes.push(api.inst(name==='drone'?droneGeometry(fine):PARTS[name](fine),api.solid,CAP,name,true));
  const cnt=new Int32Array(NAMES.length),sX=X=>X-W.o.x,sZ=Z=>Z-W.o.z;

  function place(t){const x=sX(t.X),z=sZ(t.Z);if(t.fixedY!==undefined){t.y=t.fixedY;n.set(0,1,0)}else{const N=W.slope(x,z);t.y=W.g.y;n.set(N[0],N[1],N[2])}
    t.base.setFromUnitVectors(UP,n).multiply(q.setFromAxisAngle(UP,t.yaw));t.position.set(x,t.y+1.8,z);t.group.position.set(x,t.y,z);t.group.quaternion.copy(t.base);t.group.updateMatrixWorld()}
  /** {kind:'sam'|'radar'|'aaa'|'convoy'|'tank', X, Z (absolute), y? (default: on the ground), yaw?, speed? (m/s along yaw)} -> target or null when 12 are alive. */
  function createTarget(o){const K=KIND[o.kind];if(!K)return null;let alive=0;for(const t of all)if(t.alive)alive++;if(alive>=MAXT)return null;
    if(all.length>=CAP-4){const old=all.find(t=>!t.alive);if(old)old.remove()}
    const t={isTarget:true,kind:o.kind,K,X:o.X,Z:o.Z,y:0,fixedY:o.y,yaw:o.yaw||0,speed:o.speed||0,position:new THREE.Vector3(),velocity:new THREE.Vector3(),radius:K.r,hp:K.hp,maxHp:K.hp,alive:true,heat:.5,base:new THREE.Quaternion(),group:new THREE.Group(),
      seed:Math.abs(Math.sin(o.X*12.9+o.Z*78.2)*43758.5)%1,az:0,el:o.kind==='aaa'?.5:0,spin:0,rock:0,rockV:0,rockA:0,soot:0,glow:0,gone:null,fire:null,removed:false,
      onHit(d=10,info){if(!t.alive)return;t.hp-=d;t.soot=Math.min(.8,t.soot+d/t.maxHp*.8);t.rockV+=Math.min(1.6,d*.012);t.rockA=Math.random()*6.28;if(info?.pos){const p=info.pos;api.sparks(6,p.x,p.y,p.z)}if(t.hp<=0)destroy(t,info)},
      remove(){if(t.removed)return;t.removed=true;t.alive=false;W.removeSet(t.set);t.fire?.remove?.();t.fire=null;ctx.scene.remove(t.group);const i=all.indexOf(t);if(i>=0)all.splice(i,1);const k=api.targets.indexOf(t);if(k>=0)api.targets.splice(k,1)},
      /** Scene position of the muzzle / tube mouth, and its direction in `dir` if given. */
      muzzle(out=new THREE.Vector3(),dir){aim(t,q);const L=t.kind==='sam'?7.4:t.kind==='aaa'?2.7:6.1,p=K.parts[K.parts.length-1];v.set(p[1]||0,p[2]||2.5,p[3]||0).applyQuaternion(t.base).add(t.group.position);u.set(0,t.kind==='sam'?1.1:t.kind==='tank'?.33:0,-L).applyQuaternion(q);if(dir)dir.set(0,0,-1).applyQuaternion(q);return out.copy(v).add(u)}};
    ctx.scene.add(t.group);place(t);const b=K.box;t.set={get X(){return t.X},get Z(){return t.Z},colliders:[{x:0,y:t.y+b[3],z:0,hx:b[0],hy:b[1],hz:b[2],yaw:t.yaw,kind:'prop',ref:t}]};W.addSet(t.set,null);all.push(t);api.targets.push(t);return t}

  function destroy(t,info){t.alive=false;t.hp=0;t.soot=1;t.glow=.075;const K=t.K,p=t.position.clone();ctx.events.emit('targetDestroyed',{target:t,kind:t.kind,pos:p,owner:info?.owner||null});
    if(K.loose){const i=IX[K.loose],h=LOOSE[K.loose],pv=K.parts[K.parts.length-1];aim(t,q);v.set(pv[1],pv[2]+h[1],pv[3]).applyQuaternion(t.base).add(t.group.position);if(t.kind==='sam')v.addScaledVector(u.set(0,0,-3.6).applyQuaternion(q),1);
      const s=()=>Math.random()-.5;if(B.spawn({x:v.x,y:v.y+.3,z:v.z,vx:s()*9,vy:9+Math.random()*8,vz:s()*9,hx:h[0],hy:h[1],hz:h[2],sx:1,sy:1,sz:1,density:260,type:PART0+i,qx:q.x,qy:q.y,qz:q.z,qw:q.w,wx:s()*5,wy:s()*3,wz:s()*5,life:45,e:.15,mu:.7,heat:.1})>=0)t.gone=K.loose}
    api.explode({pos:p,size:K.boom,kind:'vehicle',owner:info?.owner||'player',debris:26});if(t.kind==='sam'){v.copy(p);v.y+=2;api.later(.35+Math.random()*.4,v,7,'vehicle')}
    t.fire=ctx.smoke?.addFire?.({parent:t.group,x:0,y:1.1,z:.4,size:K.fire,smoke:true})||null}

  // World rotation of the moving top part.
  function aim(t,out){out.copy(t.base);if(t.kind==='sam')return out.multiply(q2.setFromEuler(e.set(t.el,0,0)));if(t.kind==='radar')return out.multiply(q2.setFromAxisAngle(UP,t.spin));return out.multiply(q2.setFromEuler(e.set(t.el,t.az,0)))}
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),go=(a,b,m)=>a+Math.max(-m,Math.min(m,b-a));

  function step(dt){for(const t of all){if(!t.alive||!t.speed)continue;t.X-=Math.sin(t.yaw)*t.speed*dt;t.Z-=Math.cos(t.yaw)*t.speed*dt;place(t);t.velocity.set(-Math.sin(t.yaw)*t.speed,0,-Math.cos(t.yaw)*t.speed);if((t.tick=(t.tick||0)+dt)>.3){t.tick=0;t.set.colliders[0].y=t.y+t.K.box[3];W.addSet(t.set,null)}}}
  function animate(t,dt){const j=ctx.jet?.state;t.rockV+=(-60*t.rock-5*t.rockV)*dt;t.rock+=t.rockV*dt;if(t.glow>0)t.glow*=1-.09*dt;if(!t.alive||!j)return;v.copy(j.position).sub(t.position);const d=v.length();
    if(t.kind==='sam')t.el=go(t.el,d<4200?1.38:.02,dt*.42);else if(t.kind==='radar')t.spin=(t.spin+dt*1.5)%6.2832;
    else if(t.kind!=='convoy'&&d<2600){const T=d/900;v.addScaledVector(j.velocity,t.kind==='aaa'?T:0).applyQuaternion(q.copy(t.base).invert());const s=t.kind==='aaa'?1.9:.35;t.az+=Math.max(-s*dt,Math.min(s*dt,wrap(Math.atan2(-v.x,-v.z)-t.az)));t.el=go(t.el,Math.max(-.05,Math.min(t.kind==='aaa'?1.4:.22,Math.atan2(v.y,Math.hypot(v.x,v.z)))),s*.6*dt)}}

  function put(i,p,r,heat,seed,state,soot){const c=cnt[i];if(c>=CAP)return;cnt[i]=c+1;const m=meshes[i];m4.compose(p,r,one).toArray(m.instanceMatrix.array,c*16);const a=m.geometry.attributes.aI.array,k=c*4;a[k]=seed;a[k+1]=heat;a[k+2]=soot;a[k+3]=state}
  function draw(dt){cnt.fill(0);const cam=ctx.camera;fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    const seen=(p,r=16)=>{ball.center.copy(p);ball.radius=r;return p.distanceToSquared(cam.position)<4500*4500&&fr.intersectsSphere(ball)};
    for(const t of all){animate(t,dt);if(!seen(t.position))continue;const st=t.alive?1:2;q.copy(t.base);if(Math.abs(t.rock)>1e-4){v.set(Math.cos(t.rockA),0,Math.sin(t.rockA));q.multiply(q2.setFromAxisAngle(v,t.rock*.35))}
      const base=rockQ.copy(q);for(let i=0;i<t.K.parts.length;i++){const P=t.K.parts[i];if(t.gone===P[0]&&!t.alive)continue;if(!i)put(IX[P[0]],t.group.position,base,t.glow,t.seed,st,t.soot);
        else{u.set(P[1],P[2],P[3]).applyQuaternion(base).add(t.group.position);const rot=P[0]==='aaaMount'?rq.copy(base).multiply(q2.setFromAxisAngle(UP,t.az)):aim(t,rq);put(IX[P[0]],u,rot,t.glow*.8,t.seed,st,t.soot)}}}
    for(const d of drones){const o=d.object;if(!o.visible||!seen(o.position,12))continue;put(IX.drone,o.position,o.quaternion,d.hurtGlow,d.seed,1,Math.min(1,d.soot));if((d.hurtGlow-=dt*.4)<0)d.hurtGlow=0;
      // flat exhaust slot and a red anticollision flash
      v.set(-.55,.23,4.2).applyQuaternion(o.quaternion).add(o.position);u.set(.55,.23,4.2).applyQuaternion(o.quaternion).add(o.position);api.streak(v.x,v.y,v.z,u.x,u.y,u.z,.09,5,1,.5,.2);if((ctx.time*1.1+d.seed)%1<.07){v.set(0,1.15,.4).applyQuaternion(o.quaternion).add(o.position);api.streak(v.x,v.y,v.z,v.x,v.y+.01,v.z,.16,40,1,.07,.04)}}
    for(let k=0;k<B.n;k++){const i=B.act[k];if(B.type[i]<PART0)continue;const a=i*3,b=i*4;v.set(B.p[a],B.p[a+1],B.p[a+2]);if(!seen(v))continue;q.set(B.q[b],B.q[b+1],B.q[b+2],B.q[b+3]);const over=(B.age[i]-B.life[i])/B.fade;if(over>0)v.y-=over*2.5;put(B.type[i]-PART0,v,q,B.heat[i],B.seed[i],2,1)}
    for(let i=0;i<meshes.length;i++)api.show(meshes[i],cnt[i])}
  const rockQ=new THREE.Quaternion(),rq=new THREE.Quaternion();

  /** Hostile drone. The caller flies it: writes position, velocity, object.position/quaternion/visible, shifts it, counts its hp.
   *  onHit(damage,info) only reacts (sparks, soot); when hp is down to 0 by then, it also drops the burning wreck. */
  function createDrone(){const object=new THREE.Object3D(),d={object,position:new THREE.Vector3(),velocity:new THREE.Vector3(),radius:5,hp:60,alive:true,kind:'drone',seed:Math.random(),soot:0,hurtGlow:0,
      onHit(dmg=10,info){const p=info?.pos||object.position;api.sparks(10,p.x,p.y,p.z);d.soot=d.hp<=0?0:Math.min(.9,d.soot+dmg/70);d.hurtGlow=d.hp<=0?0:.5;if(d.hp<=0){const o=object.position,r=object.quaternion,w=d.velocity,h=LOOSE.drone,s=()=>Math.random()-.5;
          const i=B.spawn({x:o.x,y:o.y,z:o.z,vx:w.x*.9,vy:w.y+3,vz:w.z*.9,hx:h[0],hy:h[1],hz:h[2],sx:1,sy:1,sz:1,density:95,type:DRONE,qx:r.x,qy:r.y,qz:r.z,qw:r.w,wx:s()*3,wy:s()*2,wz:s()*7,life:25,heat:1});if(i>=0)api.smokeBody(i,1.8)}},
      remove(){object.visible=false;d.alive=false;const i=drones.indexOf(d);if(i>=0)drones.splice(i,1)}};drones.push(d);return d}

  return{all,drones,createTarget,createDrone,step,draw,shift(dx,dz){for(const t of all){t.position.x+=dx;t.position.z+=dz;t.group.position.x+=dx;t.group.position.z+=dz;t.group.updateMatrixWorld()}},
    tileReady(){for(const t of all)if(!t.speed&&t.fixedY===undefined){const y=t.y;place(t);if(Math.abs(y-t.y)>.05){t.set.colliders[0].y=t.y+t.K.box[3];W.addSet(t.set,null)}}},reset(){while(all.length)all[all.length-1].remove()}}
}
