import * as THREE from 'three';import {damp,clamp} from '../core/rng.js';
export function createJet(ctx){const g=new THREE.Group(),m=new THREE.MeshStandardMaterial({color:0x8f979c,metalness:.5,roughness:.5});
  const body=new THREE.Mesh(new THREE.ConeGeometry(1.1,17,12),m);body.rotation.x=-Math.PI/2;const wing=new THREE.Mesh(new THREE.BoxGeometry(12,.2,4),m);wing.position.z=2;g.add(body,wing);g.traverse(o=>o.castShadow=true);ctx.scene.add(g);
  const st={position:g.position,quaternion:g.quaternion,velocity:new THREE.Vector3(0,0,-200),omega:new THREE.Vector3(),speed:200,mach:.6,g:1,aoa:0,throttle:.8,boost:0,fuel:1,alive:true,radius:2,
    probes:[[0,0,-8.5],[0,0,0],[0,0,8],[-6,0,3],[6,0,3]].map(a=>new THREE.Vector3(...a)),nozzles:[new THREE.Vector3(-.6,0,8.6),new THREE.Vector3(.6,0,8.6)],wingtips:[new THREE.Vector3(-6,0,3),new THREE.Vector3(6,0,3)],barrel:0};
  let vx=0,vy=0;
  return{state:st,object:g,reset(){st.position.set(ctx.world.course(ctx.world.zToS(0)).x,80,0);vx=vy=0;st.alive=true;g.visible=true;g.rotation.set(0,0,0)},shift(d){st.position.z+=d},
    step(dt){if(!st.alive)return;const I=ctx.input;vx=damp(vx,ctx.mode==='fly'?I.roll*45:0,4,dt);vy=damp(vy,ctx.mode==='fly'?I.pitch*40:0,4,dt);st.boost=damp(st.boost,I.boost?1:0,4,dt);st.speed=200+st.boost*70;
      const c=ctx.world.course(ctx.world.zToS(st.position.z));st.velocity.set(vx-Math.sin(c.heading)*st.speed,vy,-st.speed);st.position.addScaledVector(st.velocity,dt);st.position.y=clamp(st.position.y,0,ctx.world.ceiling);g.rotation.set(vy*.008,c.heading,-vx*.02)},
    update(){g.visible=st.alive},updateCamera(cam){const f=new THREE.Vector3(0,6,26).applyAxisAngle(new THREE.Vector3(0,1,0),g.rotation.y);cam.position.copy(st.position).add(f);cam.lookAt(st.position.x-Math.sin(g.rotation.y)*60,st.position.y,st.position.z-60)}}}
