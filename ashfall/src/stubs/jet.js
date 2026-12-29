import * as THREE from 'three';import {damp,clamp} from '../core/rng.js';
export function createJet(ctx){const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({color:0x8f979c,metalness:.2,roughness:.5});
  const body=new THREE.Mesh(new THREE.ConeGeometry(1.1,17,12),m);body.rotation.x=-Math.PI/2;const wing=new THREE.Mesh(new THREE.BoxGeometry(12,.2,4),m);wing.position.z=2;g.add(body,wing);g.traverse(o=>o.castShadow=true);ctx.scene.add(g);
  const V=(...a)=>new THREE.Vector3(...a),st={position:g.position,quaternion:g.quaternion,velocity:V(),omega:V(),speed:0,mach:0,g:1,aoa:0,throttle:.8,ab:0,boost:0,fuel:1,alive:true,onGround:true,gear:1,assist:true,radius:2,heading:0,bank:0,
    probes:[[0,0,-8.5],[0,0,0],[0,0,8],[-6,0,3],[6,0,3]].map(a=>V(...a)),nozzles:[V(-.6,0,8.6),V(.6,0,8.6)],wingtips:[V(-6,0,3),V(6,0,3)],gunMuzzle:V(0,.3,-7),pylons:[V(-3,-.6,0),V(3,-.6,0)],barrel:0};
  let climb=0,tr=0;
  return{state:st,object:g,reset(s){st.position.set(ctx.sceneX(s.X),s.ground?2.2:s.y,ctx.sceneZ(s.Z));st.heading=s.heading;st.speed=s.speed;climb=tr=0;st.alive=true;st.onGround=!!s.ground;st.gear=s.ground?1:0;g.visible=true},shift(dx,dz){st.position.x+=dx;st.position.z+=dz},
    step(dt){if(!st.alive)return;const I=ctx.input,fly=ctx.mode==='fly';st.boost=damp(st.boost,fly&&I.boost?1:0,4,dt);const vt=fly?(I.brake?120:I.boost?300:190):0;st.speed+=clamp((vt-st.speed)*.6,-20,24)*dt;
      if(st.onGround&&st.speed>75&&I.pitch>=0&&fly){st.onGround=false;st.gear=0}tr=damp(tr,fly&&!st.onGround?I.roll*.42:0,5,dt);climb=damp(climb,st.onGround?0:fly?I.pitch*45+(st.position.y<30?12:0):0,4,dt);st.heading-=tr*dt;st.bank=tr*2.4;
      st.velocity.set(-Math.sin(st.heading)*st.speed,climb,-Math.cos(st.heading)*st.speed);st.position.addScaledVector(st.velocity,dt);g.rotation.set(climb*.005,st.heading,-st.bank,'YXZ')},
    update(){g.visible=st.alive},updateCamera(cam){const f=V(0,6,26).applyAxisAngle(V(0,1,0),st.heading);cam.position.copy(st.position).add(f);cam.lookAt(st.position.x-Math.sin(st.heading)*60,st.position.y,st.position.z-Math.cos(st.heading)*60)}}}
