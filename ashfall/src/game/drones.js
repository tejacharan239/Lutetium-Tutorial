// Hostile drones: patrol a circuit over the city, climb over whatever is in the way, break when attacked, turn and shoot now and then.
// Options per drone (missions.js): calm (never fires), prey (a friendly asset it flies at and fires on), ace (tougher, faster, throws flares), alt, rad.
import * as THREE from 'three';
import {clamp,damp} from '../core/rng.js';
import {HALF,inAirport} from '../core/map.js';
const V=()=>new THREE.Vector3(),a=V(),b=V(),f=V(),FW=new THREE.Vector3(0,0,-1),e=new THREE.Euler(0,0,0,'YXZ'),qx=new THREE.Quaternion();
export function createDrones(ctx,R){const pool=[];
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  function make(){const d=ctx.physics.createDrone?.();if(!d)return null;const hit=d.onHit;d.hp=60;d.alive=false;d.object.visible=false;
    d.onHit=(dmg,info)=>{if(!d.alive)return;d.hurt=2.5;d.hp-=dmg??10;hit?.call(d,dmg,info);if(d.hp<=0)kill(d,info)};pool.push(d);return d}
  function off(d){d.trail?.stop?.();d.trail=null;d.alive=false;d.prey=null;d.object.visible=false;const T=ctx.physics.targets,i=T.indexOf(d);if(i>=0)T.splice(i,1)}
  function kill(d){const p=d.ace?1500:500,ace=d.ace;off(d);R.kills++;R.killT=R.time;R.score+=p;R.addToast(ace?'ACE DOWN':'DRONE DOWN',p);ctx.physics.explode?.({pos:d.position.clone(),size:ace?22:17,power:1,kind:'air',vel:d.velocity})}
  function aimed(p,dir,h,c){return dir.x*-Math.sin(h)+dir.z*-Math.cos(h)>c*dir.length()}
  function shot(d,dir,target){qx.setFromUnitVectors(FW,f.copy(dir).normalize());const pos=d.position.clone();pos.y-=1.5;if(target){ctx.physics.fireMissile?.({pos,vel:d.velocity.clone(),quat:qx.clone(),target,owner:'hostile'});ctx.events.emit('missileLaunch',{owner:'hostile',pos})}else R.hostileShot(pos,d.velocity.clone(),qx.clone())}
  return{pool,/** Drones are pooled and reused: never call their remove(). */
    reset(){for(const d of pool)if(d.alive)off(d)},shift(dx,dz){for(const d of pool)if(d.alive){d.position.x+=dx;d.position.z+=dz}},
    /** The fight is decided: nobody fires any more. */calm(){for(const d of pool){d.calm=true;d.prey=null}},
    spawn(n,X,Z,o={}){const out=[],R0=o.rad||380,alt=o.alt||260;for(let i=0;i<n;i++){const d=pool.find(p=>!p.alive)||(pool.length<8?make():null);if(!d)break;const k=i/n*6.283,ring=o.rad?R0:R0+i*90;
        Object.assign(d,{hp:o.ace?130:60,ace:!!o.ace,calm:!!o.calm,prey:o.prey||null,out:false,alt:alt-30,cX:o.cX??X,cZ:o.cZ??Z,rad:380+i*90,alive:true,hurt:0,dir:i%2?1:-1,h:k,speed:135,climb:0,look:0,up:false,shot:8+i*4,aim:5+i*3.5,flares:o.ace?3:0,flT:0,ph:i*1.7,bank:0,soot:0});
        if(o.prey)d.h=Math.atan2(X-o.prey.X,Z-o.prey.Z);d.position.set(ctx.sceneX(X+Math.cos(k)*ring),alt+i*35,ctx.sceneZ(Z+Math.sin(k)*ring));d.object.visible=true;ctx.physics.targets.push(d);out.push(d)}return out},
    update(dt){if(!dt)return;const j=ctx.jet.state,lv=R.missions.level,ease=1+.3*(R.missions.ease||0);
      // one drone at a time hunts the player, the others keep to their circuit
      const safe=j.phase==='land'||j.position.y<220&&inAirport(ctx.absX(j.position.x),ctx.absZ(j.position.z),900); // nobody attacks a jet that is landing or rearming
      let hunter=null;if(!safe&&j.alive&&!j.onGround&&R.time>12)for(const d of pool)if(d.alive&&!d.hurt&&!d.calm&&!d.prey&&(!hunter||d.position.distanceToSquared(j.position)<hunter.position.distanceToSquared(j.position)*.7))hunter=d;
      for(const d of pool){if(!d.alive)continue;const p=d.position,X=ctx.absX(p.x),Z=ctx.absZ(p.z);d.hurt=Math.max(0,d.hurt-dt);
      // where to: along the circuit, or a hard break when shot at / followed closely
      const an=Math.atan2(Z-d.cZ,X-d.cX)+d.dir*.5,tx=d.cX+Math.cos(an)*d.rad-X,tz=d.cZ+Math.sin(an)*d.rad-Z;let want=Math.atan2(-tx,-tz),top=d.alt+50*Math.sin(ctx.time*.25+d.ph),fast=135;a.copy(p).sub(j.position);const dist=a.length(),chased=dist<(d.calm?450:700)&&a.dot(j.velocity)>0;
      const Q=d.prey?.alive?d.prey:null,hunt=d===hunter&&!chased&&dist>450&&dist<4000;
      if(Q){b.copy(p).sub(Q.position);const q=Math.hypot(b.x,b.z),still=Q.velocity.lengthSq()<900;want=Math.atan2(b.x,b.z);top=Math.max(Q.position.y+(still?150:15),still?190:0);fast=still?165:clamp(Q.velocity.length()+(q-650)*.14,95,215);
        if(still){if(d.out?q>1500:q<420)d.out=!d.out;if(d.out)want+=Math.PI}
        // a missile at the asset, less often while the player is on its tail
        if((d.aim-=chased||d.hurt>0?dt*.35:dt)<0){d.aim=1;if(q<1700&&q>260&&aimed(p,b.negate(),d.h,.88)){d.aim=(12.5-lv*.45)*ease+Math.random()*3;shot(d,b,Q)}}}
      if(d.hurt>0||chased){want=wrap((Q&&!d.hurt?want:d.h)+Math.sin(ctx.time*.9+d.ph)*(Q?.7:1.1));fast=d.ace?205:Math.max(fast,175)}
      else if(hunt){want=Math.atan2(a.x,a.z);top=Math.max(150,j.position.y+15);fast=225} // a points from the player to the drone
      if(Math.abs(X)>HALF-500||Math.abs(Z)>HALF-500)want=Math.atan2(X,Z);
      const lim=d.ace?.72:d.calm?.4:.55,turn=clamp(wrap(want-d.h)*1.6,-lim,lim);d.h=wrap(d.h+turn*dt);d.bank=damp(d.bank,turn*2,3,dt);d.speed=damp(d.speed,d.calm?Math.min(fast,125):fast,.7,dt);
      // terrain: look ahead a few times a second, climb over anything solid
      if((d.look-=dt)<0){d.look=.2;b.set(-Math.sin(d.h),-.06,-Math.cos(d.h)).normalize();const h=ctx.physics.raycast?.(p,b,420);d.up=!!h&&h.collider?.kind!=='ground'}
      const vy=d.up?55:clamp((top-p.y)*.4,-22,22);d.climb=damp(d.climb,vy,2.2,dt);
      d.velocity.set(-Math.sin(d.h)*d.speed,d.climb,-Math.cos(d.h)*d.speed);p.addScaledVector(d.velocity,dt);e.set(clamp(d.climb/d.speed,-.5,.5),d.h,d.bank);d.object.position.copy(p);d.object.quaternion.setFromEuler(e);
      if(dist<4200){d.trail||=ctx.smoke.trail?.({color:d.ace?0xe0a088:0xdfe6ea,width:d.ace?2.2:1.5,life:3.2});d.trail?.emit(b.set(Math.sin(d.h)*5,0,Math.cos(d.h)*5).add(p),d.velocity)}else if(d.trail){d.trail.stop?.();d.trail=null}
      // the ace throws flares at a missile that is on its way
      if(d.flares&&(d.flT-=dt)<0){d.flT=.25;for(const m of ctx.physics.missiles)if(m.on&&m.target===d&&m.position.distanceToSquared(p)<810000){d.flares--;d.flT=3.5;d.hurt=Math.max(d.hurt,1.6);for(let i=-1;i<2;i++)ctx.physics.addFlare?.({pos:p.clone(),vel:d.velocity.clone().multiplyScalar(.7).add(new THREE.Vector3(i*16,-8,i*9))});break}}
      // a missile now and then when the player is ahead of it
      if(!d.calm&&!Q&&(d.shot-=dt)<0){d.shot=1;if(!safe&&j.alive&&!j.onGround&&dist<2400&&dist>400&&aimed(p,a.negate(),d.h,.86)){d.shot=Math.max(d.ace?7:9,(d.ace?13:19)-lv*1.2)*ease+Math.random()*5;shot(d,a,null)}}}}}}
