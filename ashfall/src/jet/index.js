// The fighter: flight model (flight.js), airframe (model.js, geo.js, paint.js), effects (fx.js), cameras (camera.js).
import * as THREE from 'three';
import {createFlight} from './flight.js';
import {createModel} from './model.js';
import {createFX} from './fx.js';
import {createCamera} from './camera.js';
import {clamp} from '../core/rng.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export function createJet(ctx){
  const F=createFlight(V,()=>new THREE.Quaternion()),S=F.S,model=createModel(ctx),obj=model.root,W=()=>ctx.world;ctx.scene.add(obj);
  Object.assign(S,{alive:true,radius:2.2,gunMuzzle:model.gun.clone(),pylons:model.pylons.map(p=>p.clone()),
    nozzles:[V(-.92,-.08,8.42),V(.92,-.08,8.42)],wingtips:[V(-6.5,.02,3.6),V(6.5,.02,3.6)],
    probes:[V(0,-.24,-9.2),V(0,1.2,-4.2),V(0,-1.0,-2),V(-1.8,-1.0,-2),V(1.8,-1.0,-2),V(0,-1.0,2.5),V(-6.5,.02,2.6),V(6.5,.02,2.6),V(-3.9,.1,.6),V(3.9,.1,.6),V(-2.95,2.8,6.6),V(2.95,2.8,6.6),V(-4.9,-.1,8.5),V(4.9,-.1,8.5)]});
  const fx=createFX(ctx,model),cam=createCamera(ctx,S,obj);
  const p0=V(),q0=new THREE.Quaternion(),idle={pitch:0,roll:0,boost:false,brake:false},n3=new THREE.Matrix3();
  let sHere=0,boostOn=false,sonic=false,barrelQ=0,gunT=0,deadHome=0,shown=true;
  const env={ceiling:420,halfWidth:55,gust:1,course:a=>W().course(sHere+a),holdY:undefined,latX:undefined,autoThrottle:false};
  ctx.events.on('key',c=>{if(c==='KeyT'){S.assist=S.assist===false;ctx.events.emit('assist',S.assist)}});
  function place(s,y,z){const c=W().course(s);F.reset(c.x,y,z,c.heading);sHere=s;p0.copy(S.position);q0.copy(S.quaternion);S.alive=true;S.diverged=false}
  // Title screen: a plain route finder over, under or beside whatever the world has put in the way.
  function autopilot(){const w=W(),s=sHere;let y=96+14*Math.sin(s/1300),lat=0,best=1e9;for(const o of w.obstacles||[]){const d=o.s-s;if(d<-45||d>1000||d>best)continue;best=d;const cx=w.course(o.s).x,dx=o.x-cx,half=Math.abs(Math.cos(o.yaw||0))*o.w/2+Math.abs(Math.sin(o.yaw||0))*o.d/2,lo=o.y-o.h/2,hi=o.y+o.h/2;
      y=96+14*Math.sin(s/1300);lat=0;if(Math.abs(dx)>half+16||y+9<lo||y-9>hi)continue;
      if(o.hint==='climb'||lo<34)y=hi+26;else if(o.hint==='dive')y=Math.max(22,lo*.5);else if(o.hint==='left'||o.hint==='right'){const L=dx-half-17,R=dx+half+17;lat=o.hint==='left'?L:R}else y=lo>60?lo*.55:hi+26;
      if(y>env.ceiling-40)y=Math.max(20,lo*.5)}
    env.holdY=y;env.latX=clamp(lat,-42,42)}
  const jet={state:S,object:obj,camera:cam,model,fx,
    /** Draw one muzzle flash; called automatically while the gun fires. */
    muzzleFlash(){fx.flash()},
    setStore:model.setStore,
    reset(s=0){place(s,86,W().sToZ(s));fx.reset();cam.reset();boostOn=sonic=false;barrelQ=0;for(let i=0;i<4;i++)model.setStore(i,1);obj.position.copy(S.position);obj.quaternion.copy(S.quaternion);obj.visible=shown=true;obj.updateMatrixWorld(true)},
    shift(d){S.position.z+=d;p0.z+=d;obj.position.z+=d;fx.shift(d);cam.shift(d)},
    step(dt){const mode=ctx.mode,I=ctx.input;
      if(!S.alive){if(mode==='home'&&(deadHome+=dt)>.05){deadHome=0;place(W().zToS(S.position.z),150,S.position.z)}return}deadHome=0;
      p0.copy(S.position);q0.copy(S.quaternion);sHere=W().zToS(S.position.z);env.ceiling=W().ceiling??420;env.halfWidth=W().halfWidthAt?.(sHere+120)??W().halfWidth??55;
      let cmd=I;const keep=S.assist;if(mode==='home'){autopilot();cmd=idle;S.assist=true}else{env.holdY=env.latX=undefined;if(barrelQ){if(F.startBarrel(barrelQ))ctx.events.emit('barrel',{dir:barrelQ});barrelQ=0}}
      F.step(dt,cmd,env);S.assist=keep;
      if(mode==='fly'){const b=!!I.boost&&S.boost>.25&&S.fuel>0;if(b!==boostOn){boostOn=b;ctx.events.emit('boost',{on:b})}
        const M=S.mach;if(!sonic&&M>.915){sonic=true;ctx.events.emit('sonic',{pos:S.position.clone(),mach:M})}else if(sonic&&M<.86)sonic=false}},
    update(dt,a=1){const I=ctx.input;if(I.barrel&&ctx.mode==='fly')barrelQ=I.barrel;
      const vis=S.alive;if(vis!==shown){obj.visible=shown=vis}
      if(vis){obj.position.lerpVectors(p0,S.position,a);obj.quaternion.slerpQuaternions(q0,S.quaternion,a);
        // airframe shudder is visual only, a few centimetres
        const b=S.buffet*S.buffet,t=ctx.time;model.body.position.set(0,Math.sin(t*88)*.022*b,0);model.body.rotation.z=Math.sin(t*101+1)*.0035*b}
      obj.updateMatrixWorld(true);model.uniforms.uJetInv.value.copy(model.body.matrixWorld).invert();model.uniforms.uJetInvN.value.setFromMatrix4(model.uniforms.uJetInv.value);
      if(ctx.mode==='fly'&&I.gun&&vis&&(ctx.rules?.firing??true)){gunT+=dt;if(gunT>.028){gunT=0;fx.flash()}}else gunT=1;
      const open=fx.update(dt,S);model.pose(S.controls,open);
      const n=ctx.mode==='fly'?ctx.rules?.missiles:4;if(n!==undefined)for(let i=0;i<4;i++)model.setStore(i,i<n?1:0)},
    updateCamera(c,dt){cam.update(c,dt)}};
  return jet}
