// Hostile drones: patrol a circuit over the city, climb over whatever is in the way, break when attacked, turn and shoot now and then.
import * as THREE from 'three';
import {clamp,damp} from '../core/rng.js';
import {HALF,inAirport} from '../core/map.js';
const V=()=>new THREE.Vector3(),a=V(),b=V(),UP=new THREE.Vector3(0,1,0),e=new THREE.Euler(0,0,0,'YXZ'),qx=new THREE.Quaternion();
export function createDrones(ctx,R){const pool=[];
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  function make(){const d=ctx.physics.createDrone?.();if(!d)return null;const hit=d.onHit;d.hp=60;d.alive=false;d.object.visible=false;
    d.onHit=(dmg,info)=>{if(!d.alive)return;d.hurt=2.5;d.hp-=dmg??10;hit?.call(d,dmg,info);if(d.hp<=0)kill(d)};pool.push(d);return d}
  function off(d){d.trail?.stop?.();d.trail=null;d.alive=false;d.object.visible=false;const T=ctx.physics.targets,i=T.indexOf(d);if(i>=0)T.splice(i,1)}
  function kill(d){off(d);R.kills++;R.killT=R.time;R.score+=500;R.addToast('DRONE DOWN',500);ctx.physics.explode?.({pos:d.position.clone(),size:17,power:1,kind:'air',vel:d.velocity})}
  return{pool,/** Drones are pooled and reused: never call their remove(). */
    reset(){for(const d of pool)if(d.alive)off(d)},shift(dx,dz){for(const d of pool)if(d.alive){d.position.x+=dx;d.position.z+=dz}},
    spawn(n,X,Z){const out=[];for(let i=0;i<n;i++){const d=pool.find(p=>!p.alive)||(pool.length<8?make():null);if(!d)break;const k=i/n*6.283;Object.assign(d,{hp:60,alive:true,hurt:0,cX:X,cZ:Z,rad:380+i*90,dir:i%2?1:-1,h:k,speed:135,climb:0,look:0,floor:0,shot:8+i*4,ph:i*1.7,bank:0});
        d.position.set(ctx.sceneX(X+Math.cos(k)*d.rad),260+i*35,ctx.sceneZ(Z+Math.sin(k)*d.rad));d.object.visible=true;ctx.physics.targets.push(d);out.push(d)}return out},
    update(dt){if(!dt)return;const j=ctx.jet.state,lv=R.missions.level;
      // one drone at a time hunts the player, the others keep to their circuit
      const safe=j.phase==='land'||j.position.y<220&&inAirport(ctx.absX(j.position.x),ctx.absZ(j.position.z),900); // nobody attacks a jet that is landing or rearming
      let hunter=null;if(!safe&&j.alive&&!j.onGround&&R.time>20)for(const d of pool)if(d.alive&&!d.hurt&&(!hunter||d.position.distanceToSquared(j.position)<hunter.position.distanceToSquared(j.position)*.7))hunter=d;
      for(const d of pool){if(!d.alive)continue;const p=d.position,X=ctx.absX(p.x),Z=ctx.absZ(p.z);d.hurt=Math.max(0,d.hurt-dt);
      // where to: along the circuit, or a hard break when shot at / followed closely
      const an=Math.atan2(Z-d.cZ,X-d.cX)+d.dir*.5;let tx=d.cX+Math.cos(an)*d.rad-X,tz=d.cZ+Math.sin(an)*d.rad-Z,want=Math.atan2(-tx,-tz);a.copy(p).sub(j.position);const dist=a.length(),chased=dist<700&&a.dot(j.velocity)>0;
      if(d.hurt>0||chased)want=wrap(d.h+Math.sin(ctx.time*.9+d.ph)*1.1);
      const hunt=d===hunter&&!chased&&dist>450&&dist<4000;if(hunt)want=Math.atan2(a.x,a.z); // a points from the player to the drone
      if(Math.abs(X)>HALF-500||Math.abs(Z)>HALF-500)want=Math.atan2(X,Z);
      const turn=clamp(wrap(want-d.h)*1.6,-.55,.55);d.h=wrap(d.h+turn*dt);d.bank=damp(d.bank,turn*2,3,dt);d.speed=damp(d.speed,hunt?225:chased?175:135,.7,dt);
      // terrain: look ahead a few times a second, climb over anything solid
      if((d.look-=dt)<0){d.look=.2;b.set(-Math.sin(d.h),-.06,-Math.cos(d.h)).normalize();const h=ctx.physics.raycast?.(p,b,420);d.up=h&&h.collider?.kind!=='ground'}
      const vy=d.up?55:clamp(((hunt?Math.max(150,j.position.y+15):230+50*Math.sin(ctx.time*.25+d.ph))-p.y)*.4,-22,22);d.climb=damp(d.climb,vy,2.2,dt);
      d.velocity.set(-Math.sin(d.h)*d.speed,d.climb,-Math.cos(d.h)*d.speed);p.addScaledVector(d.velocity,dt);e.set(clamp(d.climb/d.speed,-.5,.5),d.h,d.bank);d.object.position.copy(p);d.object.quaternion.setFromEuler(e);
      if(dist<4200){d.trail||=ctx.smoke.trail?.({color:0xdfe6ea,width:1.5,life:3.2});d.trail?.emit(b.set(Math.sin(d.h)*5,0,Math.cos(d.h)*5).add(p),d.velocity)}else if(d.trail){d.trail.stop?.();d.trail=null}
      // a missile now and then when the player is ahead of it
      if((d.shot-=dt)<0){d.shot=1;if(!safe&&j.alive&&!j.onGround&&dist<2400&&dist>400&&a.negate().normalize().dot(b.set(-Math.sin(d.h),0,-Math.cos(d.h)))>.86){d.shot=Math.max(9,19-lv*1.5)+Math.random()*5;qx.setFromUnitVectors(new THREE.Vector3(0,0,-1),a);R.hostileShot(p.clone().addScaledVector(UP,-1.5),d.velocity.clone(),qx.clone())}}}}}}
