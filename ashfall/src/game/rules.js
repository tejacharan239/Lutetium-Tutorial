// The game's rules: take-off, weapons, threats, damage, rearming, score. Missions are in missions.js.
import * as THREE from 'three';
import {clamp} from '../core/rng.js';
import {inAirport,RUNWAY,HALF} from '../core/map.js';
import {createDrones} from './drones.js';
import {createMissions} from './missions.js';
import {createCareer} from './career.js';
import {createLanding} from './landing.js';
export const RELOAD={missile:20,flare:8}; // seconds for one to come back by itself; the runway gives everything at once
const V=()=>new THREE.Vector3(),a=V(),b=V(),c=V(),qx=new THREE.Quaternion(),F=new THREE.Vector3(0,0,-1);
export function createRules(ctx){
  const store=k=>+localStorage[k]||0;
  const R={score:0,best:store('ashBest2'),combo:0,hull:1,maxMissiles:6,missiles:6,maxFlares:12,flares:12,mslT:0,flrT:0,behind:null,low:false,landing:createLanding(),guide:false,distance:0,kills:0,time:0,toast:null,lock:null,lockT:0,warn:0,radar:0,newBest:false,cause:'',prompt:'',guns:[],air:false,landed:0};
  let gunAcc=0,deadT=0,rearm=0,lastBarrel=-9;const jet=()=>ctx.jet.state,fx=()=>ctx.buildings.pipeline.fx||{};
  R.addToast=(text,pts=0,big=false)=>{R.toast={text,pts,big,t:R.time};ctx.events.emit('toast',R.toast)};
  R.drones=createDrones(ctx,R);R.missions=createMissions(ctx,R);R.career=createCareer(ctx,R);
  const fly=()=>ctx.mode==='fly';
  function hurt(d,why){if(!fly()||!jet().alive)return;R.hull=clamp(R.hull-d);R.hurtT=R.time;R.cause=why;fx().damage=Math.max(fx().damage||0,.4+d);if(R.hull<=0){jet().alive=false;ctx.events.emit('crash',{pos:jet().position.clone(),vel:jet().velocity.clone(),hit:null})}}
  ctx.events.on('barrel',()=>lastBarrel=R.time);
  ctx.events.on('scrape',e=>{R.combo=0;hurt(clamp(e.damage??(e.severity||.2)*.25,.03,.5),'AIRFRAME FAILURE')});
  ctx.events.on('nearMiss',e=>{if(!fly()||jet().onGround)return;R.combo++;const p=50*Math.min(R.combo,10);R.score+=p;R.nearT=R.time;R.addToast(`NEAR MISS  ${e.dist.toFixed(1)} M`,p)});
  ctx.events.on('jetHit',e=>hurt(clamp((e.damage||0)*.8,.03,.6),e.kind==='flak'?'ANTI-AIRCRAFT FIRE':e.owner==='hostile'?'SHOT DOWN BY A MISSILE':'CAUGHT IN A BLAST'));
  ctx.events.on('takeoff',()=>{if(!fly())return;if(!R.air){R.air=true;R.addToast('AIRBORNE',0,true)}});
  ctx.events.on('touchdown',e=>{ctx.input.throttle=0;if(fly()&&R.air){R.landed++;R.score+=1000;R.addToast((e?.sink??3)<2?'TOUCHDOWN   PERFECT LANDING':'TOUCHDOWN',1000,true)}});
  ctx.events.on('impact',e=>{if(e.target&&fly()){if(R.time-(R.hitT??-9)>.07)ctx.events.emit('hit',{});R.hitT=R.time}});
  // seen from a kilometre away a kill must still read as a kill: larger fireball, for the eye only
  ctx.events.on('targetDestroyed',e=>{if(e.pos)ctx.events.emit('explosion',{pos:e.pos.clone().setY(e.pos.y+4),size:24,kind:'vehicle',power:0,owner:'player',visual:true});R.killT=R.time;
    if(!fly()||(e.owner&&e.owner!=='player'))return;R.kills++;R.score+=300;R.addToast('TARGET DESTROYED',300)});
  ctx.events.on('crash',e=>{if(!R.cause||R.hull>0){const k=e.hit?.collider?.kind||e.hit?.kind;R.cause=k==='building'?'HIT A BUILDING':k==='obstacle'||k==='prop'?'HIT AN OBSTACLE':k==='water'?'HIT THE WATER':'HIT THE GROUND'}
    R.saveBest();R.newBest=R.score>0&&R.score>R.bestBefore;deadT=0;ctx.timeScale=.3});
  R.saveBest=()=>{if(R.score>R.best){R.best=R.score;try{localStorage.ashBest2=R.best}catch{}}};R.bestBefore=R.best;
  ctx.events.on('mode',m=>{if(m.mode==='pause')R.saveBest()});addEventListener('pagehide',R.saveBest);
  R.hostileShot=(pos,vel,quat)=>{ctx.physics.fireMissile?.({pos,vel,quat,target:null,owner:'hostile'});ctx.events.emit('missileLaunch',{owner:'hostile',pos});R.addToast('MISSILE LAUNCH',0)};
  R.reset=s=>{R.career.reset();ctx.input.throttle=s.ground?0:.6;ctx.input.autoThrottle=false;R.saveBest();R.bestBefore=R.best;for(const t of R.guns)t.remove?.();R.guns.length=0;Object.assign(R,{score:0,combo:0,hull:1,missiles:R.maxMissiles,flares:R.maxFlares,mslT:0,flrT:0,behind:null,guide:false,distance:0,kills:0,time:0,toast:null,lock:null,lockT:0,warn:0,radar:0,cause:'',newBest:false,hurtT:-9,hitT:-9,killT:-9,prompt:'',air:!s.ground,landed:0});lastBarrel=-9;rearm=0;ctx.timeScale=1;R.landing.reset();R.drones.reset();for(const d of R.drones.pool)d.losT=-1;R.missions.reset(s)};
  R.shift=(dx,dz)=>{R.drones.shift(dx,dz);R.missions.shift(dx,dz)};
  R.update=dt=>{const f=fx(),j=jet();f.damage=Math.max(0,(f.damage||0)-dt*.8,R.hull<.35&&fly()?.22:0);f.boost=j.onGround?0:j.boost;f.flash=Math.max(0,(f.flash||0)-dt*3);
    if(ctx.mode==='dead'){deadT+=dt;if(deadT>1.2)ctx.timeScale=Math.min(1,ctx.timeScale+dt);R.drones.update(dt);return}
    if(!fly())return;R.time+=dt;R.distance+=j.speed*dt;if(R.combo&&R.time-(R.nearT||0)>7)R.combo=0;
    // Boost on the ground pushes the lever forward; once climbed out it eases back to cruise unless the pilot has moved it.
    {const I=ctx.input;if(I.boost&&j.onGround&&I.throttle<1){I.throttle=1;I.autoThrottle=true}if(I.autoThrottle&&!j.onGround&&j.phase==='fly'){I.throttle=.6;I.autoThrottle=false}}
    // take-off coaching
    R.prompt=j.onGround?(j.speed<8&&!(j.boost>.1)&&ctx.input.throttle<.13?'throttle':j.speed>70?'pull':'roll'):'';if(j.phase==='turn'||j.phase==='rollout')R.prompt='';
    weapons(dt);flip();reload(dt);threats(dt);landing(dt);R.missions.update(dt);R.drones.update(dt);service(dt)};
  // Line of sight, checked five times a second per target: no lock through buildings.
  const los=new THREE.Vector3();function sees(t,d){if((t.losT??-1)>R.time)return t.los;t.losT=R.time+.2;los.copy(t.position).sub(jet().position).multiplyScalar(1/d);const h=ctx.physics.raycast?.(jet().position,los,Math.max(1,d-14));return t.los=!h||h.dist>=d-14}
  function weapons(dt){const j=jet(),I=ctx.input,P=ctx.physics;R.lock=j.onGround?null:R.lock;if(j.onGround){R.firing=false;return}
    b.copy(F).applyQuaternion(j.quaternion);let best=null,bd=1e9;for(const t of P.targets){if(!t.alive||t.friendly)continue;a.copy(t.position).sub(j.position);const d=a.length();if(d>3200)continue;const k=a.dot(b)/d;if(k>.94&&d*(2-k)<bd&&sees(t,d,dt)){bd=d*(2-k);best=t}}
    if(best!==R.lock){R.lock=best;R.lockT=0}else if(best)R.lockT=Math.min(1,R.lockT+dt/.7);
    if(I.gun&&P.fireGun){gunAcc+=dt*60;const dir=c.copy(b);let n=0;
      if(best){const d=best.position.distanceTo(j.position),T=d/1050;a.copy(best.position).addScaledVector(best.velocity,T).addScaledVector(j.velocity,-T);a.y+=4.9*T*T;a.sub(j.position).normalize();if(a.dot(b)>.98)dir.lerp(a,.8).normalize()}
      while(gunAcc>=1&&n++<4){gunAcc--;P.fireGun((j.gunMuzzle?j.gunMuzzle.clone():new THREE.Vector3(0,.3,-7)).applyQuaternion(j.quaternion).add(j.position),dir,j.velocity)}R.firing=true}else{R.firing=false;gunAcc=0}
    if(I.missile&&R.missiles>0&&!(R.lock&&R.lockT>=1))R.addToast(R.lock?'LOCKING':'NO LOCK',0);
    else if(I.missile&&R.missiles>0){R.missiles--;const py=j.pylons?.[R.missiles%j.pylons.length],m=(py?py.clone():new THREE.Vector3(3,-.6,0)).applyQuaternion(j.quaternion).add(j.position);P.fireMissile({pos:m,vel:j.velocity.clone(),quat:j.quaternion.clone(),target:R.lockT>=1?R.lock:null,owner:'player'});ctx.events.emit('missileLaunch',{owner:'player',pos:m})}
    if(I.flare&&R.flares>0){R.flares--;for(let i=0;i<5;i++)P.addFlare?.({pos:j.position.clone(),vel:j.velocity.clone().multiplyScalar(.75).add(new THREE.Vector3((i-2)*12,-10+Math.abs(i-2)*3,0))});ctx.events.emit('flare',{})}}
  // ---- the flip, and the enemy it is for
  const mine=t=>{for(const k of R.missions.markers)if(k.target===t)return true;return false};
  /** The enemy to come out facing: marked and near first, drones before ground targets. Those already ahead do not count. */
  function foe(){const j=jet(),h=j.track,fx=-Math.sin(h),fz=-Math.cos(h);let best=null,bs=1e9;for(const t of ctx.physics.targets){if(!t.alive||t.friendly)continue;const dx=t.position.x-j.position.x,dz=t.position.z-j.position.z,d=Math.hypot(dx,dz);if(d>6000||d<60)continue;const k=(dx*fx+dz*fz)/d;if(k>.1)continue;const s=d*(mine(t)?.6:1)*(t.isTarget?1.5:1)*(1.35+k*.35);if(s<bs){bs=s;best=t}}return best}
  function flip(){const I=ctx.input;if(!I.flip||!ctx.jet.flip)return;const r=ctx.jet.flip(foe());if(r.why)R.addToast(r.why,0)}
  /** Everything comes back slowly by itself, so nobody is ever stuck with nothing. */
  function reload(dt){if(R.missiles<R.maxMissiles){if((R.mslT+=dt/RELOAD.missile)>=1){R.missiles++;R.mslT=0;ctx.events.emit('reload',{kind:'missile'})}}else R.mslT=0;
    if(R.flares<R.maxFlares){if((R.flrT+=dt/RELOAD.flare)>=1){R.flares++;R.flrT=0;ctx.events.emit('reload',{kind:'flare'})}}else R.flrT=0}
  // ---- guidance to the runway: in the landing missions always, otherwise as soon as the pilot slows down near the airport with nobody around
  const at={X:0,Z:0,y:0,track:0,speed:0,phase:'',onGround:false};
  function landing(dt){const j=jet(),lv=ctx.input.throttle,stage=R.missions.cur?.def.stages[R.missions.cur.stage].do;at.X=ctx.absX(j.position.x);at.Z=ctx.absZ(j.position.z);at.y=j.position.y;at.track=j.track??j.heading;at.speed=j.speed;at.phase=j.phase;at.onGround=j.onGround;
    let foes=1e9;for(const t of ctx.physics.targets)if(t.alive&&!t.friendly&&!t.calm)foes=Math.min(foes,t.position.distanceTo(j.position));const D=Math.hypot(at.X-RUNWAY.X,at.Z-(RUNWAY.Z0+RUNWAY.Z1)/2),must=stage==='land',calm=foes>2600;j.landOK=must||calm;
    const was=R.guide;if(!R.air)R.guide=false;else if(must||j.phase==='land'||j.onGround)R.guide=true;else if(R.guide)R.guide=lv<=.5&&calm&&D<7500;else R.guide=calm&&lv<=.3&&D<5200&&!/goto|gates|guard/.test(stage||'');
    if(R.guide){if(!was)R.landing.reset();R.landing.update(dt,at,lv)}}
  // Launchers see you when you are high: below 110 m the city hides you.
  const tail={d:0,side:0,target:null},g={};function threats(dt){const P=ctx.physics,j=jet(),X=ctx.absX(j.position.x),Z=ctx.absZ(j.position.z);R.warn=0;R.warnDir=null;const m=P.incoming?.();if(m&&m.dist<2400){R.warn=1-m.dist/2400;R.warnDir=m.missile.position}
    ctx.world.ground(X,Z,g);R.under=j.position.y-(g.y||0)<110;let seen=0;
    if(!j.onGround)for(const t of P.targets){if(!t.alive||t.kind!=='sam'||t.quiet)continue;const d=t.position.distanceTo(j.position);if(d>3400||R.under)continue;seen=1;if(R.radar>=1&&(t.cool=(t.cool??1)-dt)<0){t.cool=Math.max(6,12-R.missions.level*.5);const from=new THREE.Vector3();if(t.muzzle)t.muzzle(from,a);else{from.copy(t.position);from.y+=4;a.copy(j.position).sub(from).normalize().lerp(c.set(0,1,0),.4)}a.normalize();qx.setFromUnitVectors(F,a);R.hostileShot(from,a.clone().multiplyScalar(45),qx.clone())}}
    R.radar=clamp(R.radar+(seen?dt/2.5:-dt/1.5));
    for(const t of R.guns){if(!t.alive||j.onGround)continue;const d=t.position.distanceTo(j.position);if(d>1500)continue;if((t.cool=(t.cool??1)-dt)<0){t.burst=(t.burst||0)+1;t.cool=t.burst%14?.09:1.8;const T=d/900;a.copy(j.position).addScaledVector(j.velocity,T).sub(t.position);a.x+=(Math.random()-.5)*d*.06;a.y+=(Math.random()-.5)*d*.06;a.z+=(Math.random()-.5)*d*.06;P.fireFlak?.({pos:t.position.clone().add(c.set(0,2.5,0)),dir:a.normalize().clone(),vel:new THREE.Vector3()})}}
    // a drone on the tail: what the HUD warns of and the FLIP button lights up for
    R.behind=null;if(!j.onGround){const h=j.track,fx=-Math.sin(h),fz=-Math.cos(h);let bd=2600;for(const t of P.targets){if(!t.alive||t.friendly||t.isTarget)continue;const dx=t.position.x-j.position.x,dz=t.position.z-j.position.z,d=Math.hypot(dx,dz);if(d<bd&&dx*fx+dz*fz<-.35*d){bd=d;R.behind=tail;tail.d=d;tail.side=(dx*-fz+dz*fx)/d;tail.target=t}}}
    R.edge=Math.max(Math.abs(X),Math.abs(Z))>HALF-500}
  // Land, or pass low over the runway, to repair and rearm.
  function service(dt){const j=jet(),X=ctx.absX(j.position.x),Z=ctx.absZ(j.position.z),over=Math.abs(X-RUNWAY.X)<220&&Z<RUNWAY.Z0&&Z>RUNWAY.Z1&&j.position.y<120,need=R.hull<1||R.missiles<R.maxMissiles||R.flares<R.maxFlares;R.low=R.missiles===0||R.flares<=1||R.hull<.45;rearm=Math.max(0,rearm-dt);
    if(R.air&&over&&need&&rearm<=0&&(!j.onGround||j.speed<60)){rearm=20;R.hull=1;R.missiles=R.maxMissiles;R.flares=R.maxFlares;R.mslT=R.flrT=0;R.addToast('REARMED AND REPAIRED',0,true);ctx.events.emit('rearm',{})}}
  return R}
