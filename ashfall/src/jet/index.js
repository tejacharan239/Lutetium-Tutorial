// The fighter: flight and ground handling (flight.js), airframe (model.js, geo.js, paint.js), effects (fx.js), cameras (camera.js).
import * as THREE from 'three';
import {createFlight,ASSIST} from './flight.js';
import {createModel} from './model.js';
import {createFX} from './fx.js';
import {createCamera} from './camera.js';
import {HALF,RUNWAY,inAirport} from '../core/map.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export function createJet(ctx){
  const F=createFlight(V,()=>new THREE.Quaternion()),S=F.S,model=createModel(ctx),obj=model.root;ctx.scene.add(obj);
  Object.assign(S,{alive:true,radius:2.2,gunMuzzle:model.gun.clone(),pylons:model.pylons.map(p=>p.clone()),
    nozzles:[V(-.92,-.08,8.42),V(.92,-.08,8.42)],wingtips:[V(-6.5,.02,3.6),V(6.5,.02,3.6)],
    probes:[V(0,-.24,-9.2),V(0,1.2,-4.2),V(0,-1.0,-2),V(-1.8,-1.0,-2),V(1.8,-1.0,-2),V(0,-1.0,2.5),V(-6.5,.02,2.6),V(6.5,.02,2.6),V(-3.9,.1,.6),V(3.9,.1,.6),V(-2.95,2.8,6.6),V(2.95,2.8,6.6),V(-4.9,-.1,8.5),V(4.9,-.1,8.5)]});
  const fx=createFX(ctx,model),cam=createCamera(ctx,S,obj),p0=V(),q0=new THREE.Quaternion(),idle={pitch:0,roll:0,boost:false,brake:false};
  const fA=V(),fB=V(),fG={},space={ceiling:1500,V1:190,aim:null,free:(ax,ay,az,bx,by,bz,r)=>!ctx.physics?.sweep?.(fA.set(ax,ay,az),fB.set(bx,by,bz),r),ground:(x,z)=>ctx.world?.ground?.(ctx.absX(x),ctx.absZ(z),fG)?.y??fG.y??0};
  let boostOn=false,sonic=false,barrelQ=0,gunT=0,shown=true,tick=0;
  // what is under the jet: asked every step near the ground, a few times a second high up
  const g={y:0,kind:'grass',field:false},tmp={};
  const ground=(X,Z)=>{if(S.height>40&&tick++%16)return g;if(inAirport(X,Z)){g.y=0;g.field=true;g.kind=ctx.airport?.surface?.(X,Z)||'grass'}else{const r=ctx.world?.ground?.(X,Z,tmp)||tmp;g.y=r.y||0;g.kind=r.kind||'road';g.field=false}return g};
  const env={ceiling:1500,edge:HALF,wind:ctx.uniforms.uWind.value,gust:1,wet:0,ox:0,oz:0,ground,strip:{X:RUNWAY.X,Z0:RUNWAY.Z0,Z1:RUNWAY.Z1,width:RUNWAY.width,heading:RUNWAY.heading},autoThrottle:false};
  const sync=()=>{env.ox=ctx.origin.x;env.oz=ctx.origin.z;const w=ctx.weather;if(w.wind===undefined)w.update(0);env.wet=w.wet;env.gust=.5+w.wind/11*1.3+w.rain*.6;env.ceiling=ctx.world?.ceiling??1500};
  F.event=(n,d)=>{ctx.events.emit(n,{...d,pos:S.position.clone()});if(n==='touchdown')fx.touch(d.sink)};
  ctx.events.on('key',c=>{if(c==='KeyT'){S.assist=S.assist===false;ctx.events.emit('assist',S.assist)}});
  return{state:S,object:obj,camera:cam,model,fx,
    /** Draw one muzzle flash; called automatically while the gun fires. */
    muzzleFlash(){fx.flash()},setStore:model.setStore,
    /** One-tap flip. aim: {position,velocity} of an enemy to end up facing, or null. Checks the whole path first. Returns {ok,kind,aimed,T} or {why}. */
    flip(aim){if(!S.alive||ctx.mode!=='fly')return{why:''};sync();space.ceiling=env.ceiling;space.V1=ASSIST.vMin+(ASSIST.vMax-ASSIST.vMin)*(ctx.input.throttle??.6);const p=aim?.position,v=aim?.velocity;space.aim=p?{x:p.x,y:p.y,z:p.z,vx:v?.x||0,vy:v?.y||0,vz:v?.z||0}:null;
      const r=F.startFlip(space);if(r.ok)ctx.events.emit('flipStart',r);return r},
    reset(s){sync();tick=0;const x=ctx.sceneX(s.X),z=ctx.sceneZ(s.Z);S.height=0;const y=s.ground?ground(s.X,s.Z).y:s.y;F.reset(x,y,z,s.heading||0,s.speed||0,!!s.ground,env);S.alive=true;S.diverged=false;p0.copy(S.position);q0.copy(S.quaternion);
      cam.reset();boostOn=sonic=false;barrelQ=0;for(let i=0;i<4;i++)model.setStore(i,1);obj.position.copy(S.position);obj.quaternion.copy(S.quaternion);obj.visible=shown=true;obj.updateMatrixWorld(true);fx.reset()},
    shift(dx,dz){for(const p of[S.position,p0,obj.position]){p.x+=dx;p.z+=dz}obj.updateMatrixWorld(true);fx.shift(dx,dz);cam.shift(dx,dz);sync()},
    step(dt){const fly=ctx.mode==='fly',I=ctx.input;if(!S.alive)return;p0.copy(S.position);q0.copy(S.quaternion);
      if(fly&&barrelQ){if(F.startBarrel(barrelQ))ctx.events.emit('barrel',{dir:barrelQ});barrelQ=0}
      F.step(dt,fly?I:idle,env);if(!fly)return;
      const b=S.boost>.25&&(!!I.boost&&S.fuel>0||S.phase==='go');if(b!==boostOn){boostOn=b;ctx.events.emit('boost',{on:b})}
      const M=S.mach;if(!sonic&&M>.915){sonic=true;ctx.events.emit('sonic',{pos:S.position.clone(),mach:M})}else if(sonic&&M<.86)sonic=false},
    update(dt,a=1){const I=ctx.input;sync();if(I.barrel&&ctx.mode==='fly')barrelQ=I.barrel;
      const vis=S.alive;if(vis!==shown)obj.visible=shown=vis;
      if(vis){obj.position.lerpVectors(p0,S.position,a);obj.quaternion.slerpQuaternions(q0,S.quaternion,a);
        // airframe shudder is visual only, a few centimetres
        const b=S.buffet*S.buffet,t=ctx.time,r=S.onGround?S.rumble*.008+S.ab*.004:0;model.body.position.set(0,Math.sin(t*88)*(.022*b+r),0);model.body.rotation.z=Math.sin(t*101+1)*(.0035*b+r*.12)}
      const open=fx.open(dt,S);model.pose(S.controls,open);model.gear(S.gear,S.struts,S.steer,S.onGround?S.wheelSpeed:S.wheelSpeed*=Math.exp(-dt*.8),dt);
      const n=ctx.mode==='fly'?ctx.rules?.missiles:4;if(n!==undefined)for(let i=0;i<4;i++)model.setStore(i,i<n?1:0);
      obj.updateMatrixWorld(true);model.uniforms.uJetInv.value.copy(model.body.matrixWorld).invert();model.uniforms.uJetInvN.value.setFromMatrix4(model.uniforms.uJetInv.value);
      if(ctx.mode==='fly'&&I.gun&&vis&&(ctx.rules?.firing??true)){gunT+=dt;if(gunT>.028){gunT=0;fx.flash()}}else gunT=1;
      fx.update(dt,S)},
    updateCamera(c,dt){cam.update(c,dt)}}}
