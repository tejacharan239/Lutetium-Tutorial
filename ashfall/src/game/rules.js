// Scoring, hull damage, threats and difficulty. Reads the other modules, owns no graphics except the drones.
import * as THREE from 'three';
import {clamp,rng,hash} from '../core/rng.js';
import {createDrones} from './drones.js';
const V=()=>new THREE.Vector3(),a=V(),b=V(),qx=new THREE.Quaternion();
export function createRules(ctx){
  const R={score:0,best:+localStorage.ashBest||0,combo:0,hull:1,missiles:4,flares:6,distance:0,kills:0,startS:0,toast:null,next:null,lock:null,lockT:0,warn:0,newBest:false,cause:''};
  const jet=()=>ctx.jet.state;const pr={s:0,u:0};let lastBarrel=-9,gunAcc=0,samT=0,hazardS=0,time=0,seed=1,droneS=0,prevS=0,deadT=0;
  R.drones=createDrones(ctx,R);
  const toast=(text,pts,big)=>{R.toast={text,pts,big,t:time};if(pts){R.score+=pts}ctx.events.emit('toast',R.toast)};R.addToast=toast;
  const fly=()=>ctx.mode==='fly';
  function hurt(d,why){if(!fly()||!jet().alive)return;R.hull=clamp(R.hull-d);R.hurtT=time;R.cause=why;if(ctx.buildings.pipeline.fx)ctx.buildings.pipeline.fx.damage=Math.max(ctx.buildings.pipeline.fx.damage||0,.4+d);
    if(R.hull<=0){jet().alive=false;ctx.events.emit('crash',{pos:jet().position.clone(),vel:jet().velocity.clone(),hit:null})}}
  R.hurt=hurt;
  ctx.events.on('barrel',()=>lastBarrel=time);
  ctx.events.on('scrape',e=>{R.combo=0;hurt(clamp(e.damage??e.severity*.25,.03,.5),'AIRFRAME FAILURE')});
  ctx.events.on('nearMiss',e=>{if(!fly())return;R.combo++;const p=50*Math.min(R.combo,10);toast(`NEAR MISS  ${e.dist.toFixed(1)} M`,p)});
  ctx.events.on('jetHit',e=>hurt(clamp((e.damage||0)*.8,.04,.6),e.owner==='hostile'?'SHOT DOWN BY A MISSILE':'CAUGHT IN A BLAST'));
  ctx.events.on('crash',e=>{if(!R.cause||R.hull>0)R.cause=e.hit?.collider?(e.hit.collider.kind==='building'?'HIT A BUILDING':'HIT AN OBSTACLE'):'HIT THE GROUND';
    R.newBest=R.score>R.best;if(R.newBest){R.best=R.score;localStorage.ashBest=R.best}deadT=0;ctx.timeScale=.3});
  R.reset=s=>{Object.assign(R,{score:0,combo:0,hull:1,missiles:4,flares:6,distance:0,kills:0,startS:s,toast:null,next:null,lock:null,lockT:0,warn:0,cause:'',newBest:false,hurtT:-9});
    time=0;lastBarrel=-9;R.exposed=0;samT=16;hazardS=s+3200;droneS=s+2000;prevS=s;seed=(Math.random()*1e9)|0;ctx.timeScale=1;R.drones.reset()};
  R.shift=d=>R.drones.shift(d);
  R.update=dt=>{
    const fx=ctx.buildings.pipeline.fx,j=jet();if(fx){fx.damage=Math.max(0,(fx.damage||0)-dt*.8,R.hull<.35&&fly()?.22:0);fx.boost=j.boost;fx.flash=Math.max(0,(fx.flash||0)-dt*3)}
    if(ctx.mode==='dead'){deadT+=dt;if(deadT>1.2)ctx.timeScale=Math.min(1,ctx.timeScale+dt);R.drones.update(dt);return}
    if(!fly())return;time+=dt;R.time=time;const s=ctx.world.zToS(j.position.z);R.distance=Math.max(R.distance,s-R.startS);
    // Above the rooftops or off the avenue, hostile radar sees you: a few seconds of grace, then missiles.
    ctx.world.project?.(j.position.x,j.position.z,pr);const hw=ctx.world.halfWidthAt?.(s)??55,out=Math.abs(pr.u)>hw+14||j.position.y>145;R.out=out;R.exposed=clamp(R.exposed+(out?dt/3.2:-dt/2));
    if(s-prevS>=100){const n=Math.floor((s-prevS)/100);prevS+=n*100;if(!out)R.score+=n*(j.boost>.5?20:10)}
    // obstacles: hint for the HUD, points when cleared
    R.next=null;for(const o of ctx.world.obstacles){const d=o.s-s;if(!o.passed&&d<-(o.d||10)/2-6&&d>-400){o.passed=true;if(o.s<R.startS+50)continue;
        const g=o.gap;if(out||g&&(Math.abs(pr.u-(g.u||0))>g.w/2+14||Math.abs(j.position.y-g.y)>g.h/2+22)){R.combo=0;continue} // flew around it
        const roll=time-lastBarrel<1.1,p=100+(roll?300:0)+(j.boost>.5?100:0);toast(roll?'ROLL PASS':'CLEAR',p)}
      else if(!o.passed&&d>0&&d<900&&(!R.next||d<R.next.dist))R.next={o,dist:d,hint:o.hint}}
    // steer hint from where the jet is now relative to the opening
    if(R.next?.o.gap){const g=R.next.o.gap,du=(g.u||0)-pr.u,dy=g.y-j.position.y,eu=Math.max(0,Math.abs(du)-g.w/2+8),ey=Math.max(0,Math.abs(dy)-g.h/2+6);
      R.next.hint=eu<=0&&ey<=0?(R.next.o.hint==='roll'?'roll':'hold'):eu>ey?(du>0?'right':'left'):(dy>0?'climb':'dive')}
    if(R.combo&&R.toast&&time-R.toast.t>6)R.combo=0;
    weapons(dt,s);threats(dt,s);R.drones.update(dt);
  };
  function weapons(dt,s){const j=jet(),I=ctx.input,P=ctx.physics;
    b.set(0,0,-1).applyQuaternion(j.quaternion); // nose direction
    // lock: nearest live target inside a 12 degree cone, out to 2.2 km
    let best=null,bd=1e9;for(const t of P.targets||[]){if(!t.alive||t.friendly)continue;a.copy(t.position).sub(j.position);const d=a.length();if(d>2200)continue;const c=a.dot(b)/d;if(c>.955&&d*(2-c)<bd){bd=d*(2-c);best=t}}
    if(best!==R.lock){R.lock=best;R.lockT=0}else if(best)R.lockT=Math.min(1,R.lockT+dt/.7);
    if(I.gun&&P.fireGun){gunAcc+=dt*60;const g=(j.gunMuzzle||a.set(0,.3,-7));let n=0;
      // light aim assist towards the lead point of a nearby target
      const dir=b.clone();if(best){const d=best.position.distanceTo(j.position),T=d/1050;a.copy(best.position).addScaledVector(best.velocity,T).addScaledVector(j.velocity,-T);a.y+=4.9*T*T;a.sub(j.position).normalize();if(a.dot(b)>.985)dir.lerp(a,.75).normalize()}
      while(gunAcc>=1&&n++<4){gunAcc--;const m=(j.gunMuzzle?j.gunMuzzle.clone():new THREE.Vector3(0,.3,-7)).applyQuaternion(j.quaternion).add(j.position);P.fireGun(m,dir,j.velocity)}R.firing=true}else{R.firing=false;gunAcc=0}
    if(I.missile&&R.missiles>0&&P.fireMissile){R.missiles--;const py=j.pylons?.[R.missiles%j.pylons.length],m=(py?py.clone():new THREE.Vector3(R.missiles%2?3:-3,-.6,0)).applyQuaternion(j.quaternion).add(j.position);
      P.fireMissile({pos:m,vel:j.velocity.clone(),quat:j.quaternion.clone(),target:R.lockT>=1?R.lock:null,owner:'player'});ctx.events.emit('missileLaunch',{owner:'player',pos:m})}
    if(I.flare&&R.flares>0){R.flares--;for(let i=0;i<5;i++)P.addFlare?.({pos:j.position.clone(),vel:j.velocity.clone().multiplyScalar(.75).add(new THREE.Vector3((i-2)*12,-10+Math.abs(i-2)*3,0))});ctx.events.emit('flare',{})}
  }
  function threats(dt,s){const P=ctx.physics,j=jet(),r=rng(hash(seed,Math.floor(s/50))),run=s-R.startS;
    samT-=dt*(R.exposed>=1?6:1);R.warn=0;R.warnDir=null;
    const m=P.incoming?.();if(m&&m.dist<1800){R.warn=1-m.dist/1800;R.warnDir=m.missile.position}
    if(samT<=0&&(run>1800||R.exposed>=1)&&P.fireMissile){samT=Math.max(9,24-run/2500)+r()*5; // surface-to-air shot from a rooftop well ahead, or a tail chase
      const ds=700+r()*300,x=ctx.world.course(s+ds).x+(r()<.5?-1:1)*90,pos=new THREE.Vector3(x,190,ctx.world.sToZ(s+ds));
      a.copy(j.position).sub(pos).normalize();qx.setFromUnitVectors(new THREE.Vector3(0,0,-1),a.lerp(new THREE.Vector3(0,1,0),.35).normalize());
      P.fireMissile({pos,vel:a.clone().multiplyScalar(60),quat:qx.clone(),target:null,owner:'hostile'});ctx.events.emit('missileLaunch',{owner:'hostile',pos});R.addToast('MISSILE LAUNCH',0)}
    if(s>hazardS&&P.dropHazard){const hs=s+j.speed*6;
      if(!ctx.world.obstacles.some(o=>Math.abs(o.s-hs)<150)){const side=r()<.5?-1:1,ok=P.dropHazard({s:hs,side,kind:r.pick(['slab','watertower','crane'])});if(ok){hazardS=s+Math.max(1500,3400-run/8)+r()*900;R.addToast('INCOMING DEBRIS',0)}}}
    if(s>droneS){droneS=s+Math.max(1600,3600-run/8);R.drones.spawn(1+Math.min(3,Math.floor(run/5000)),s)}
  }
  return R}
