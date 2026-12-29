// Chase, title and wreck cameras.
import * as THREE from 'three';
import {clamp,damp,smooth,lerp} from '../core/rng.js';
const V=()=>new THREE.Vector3(),Y=new THREE.Vector3(0,1,0);
export function createCamera(ctx,S,obj){
  const dir=V().set(0,0,-1),right=V(),up=V(),want=V(),pos=V(),tgt=V(),a=V(),b=V(),deadP=V(),deadV=V(),deadLook=V(),q=new THREE.Quaternion();
  const off={x:0,y:0,vx:0,vy:0},aim={x:0,y:0};let boom=0,roll=0,fov=60,shake=0,kick=0,duck=0,t=0,fresh=true,mode='',ht=0,g1=1;
  const C={mul:1,reset(){fresh=true},shift(d){pos.z+=d;deadP.z+=d;deadLook.z+=d},update,
    /** extra trauma 0..1, e.g. from the lead's own events */
    shake(x){shake=Math.min(1.4,shake+x)}};
  ctx.events.on('explosion',e=>{if(!e?.pos)return;const d=e.pos.distanceTo(S.position);C.shake(clamp((e.size||10)*2.2/(d+14),0,.9))});
  ctx.events.on('scrape',e=>C.shake(.35+.5*(e?.severity||0)));ctx.events.on('nearMiss',()=>C.shake(.16));ctx.events.on('playerHit',()=>C.shake(.9));
  ctx.events.on('crash',()=>{shake=1.3});
  const n=(f,p)=>Math.sin(t*f+p)*.6+Math.sin(t*f*1.73+p*2.1)*.4;
  // Pull the camera down when something solid passes between it and the space above the jet (low bridges).
  function headroom(h,back){const P=ctx.physics;if(!P?.raycast)return h;let m=h;for(const k of[.15,.65,1.15]){a.copy(obj.position).addScaledVector(dir,-back*k+0);a.y+=1.2;const r=P.raycast(a,Y,h+2.2);if(r&&r.dist<h+2.2)m=Math.min(m,Math.max(1.6,1.2+r.dist-1.6))}return m}
  function shakeIt(cam,dt,amt){shake=Math.max(0,shake-dt*1.7);const s=shake*shake*.55+amt;cam.position.x+=n(61,1)*s*.30;cam.position.y+=n(53,4)*s*.34;
    cam.rotateX(n(47,2)*s*.010);cam.rotateY(n(41,5)*s*.008);cam.rotateZ(n(37,3)*s*.014)}
  function update(cam,dt){t+=dt;dt=Math.max(dt,1e-4);const m=ctx.mode==='pause'?mode||'fly':ctx.mode;if(m!==mode){if(m==='dead')beginDead(cam);if(m==='fly'||m==='home')fresh=true;mode=m}
    if(m==='dead')dead(cam,dt);else if(m==='home')home(cam,dt);else chase(cam,dt);
    if(Math.abs(cam.fov-fov)>.01){cam.fov=fov;cam.updateProjectionMatrix()}}
  function chase(cam,dt){const P=obj.position,vel=S.velocity,sp=Math.max(30,S.speed),asp=cam.aspect,look=ctx.input.look;
    const c=ctx.world.course(ctx.world.zToS(P.z)-0),h=c.heading,w=S.assist?.72:0;
    want.copy(vel).divideScalar(sp).multiplyScalar(1-w);want.x-=Math.sin(h)*w;want.z-=Math.cos(h)*w;want.y*=S.assist?.8:1;want.normalize();
    if(fresh)dir.copy(want);else dir.lerp(want,1-Math.exp(-dt*(S.assist?9:5))).normalize();
    right.crossVectors(dir,Y);if(right.lengthSq()<1e-4)right.set(1,0,0);right.normalize();up.crossVectors(right,dir);
    // frame size: jet about a fifth of the width in landscape, up to two fifths on a phone held upright
    const wide=smooth(.55,1.7,asp),vf=lerp(74,57,wide),frac=lerp(.32,.185,wide),base=clamp(13/(2*Math.tan(vf*Math.PI/360)*asp*frac),25,50);
    const boostF=S.boost;fov=fresh?vf:damp(fov,vf+clamp((sp-230)*.055,-4,6)+boostF*6.5,3.2,dt);
    // the jet slides ahead of the camera: sideways and vertical slip, pushed out further by acceleration
    const vr=vel.dot(right),vu=vel.dot(up),sx=clamp(-vr*.12,-4.5,4.5),sy=clamp(-vu*.085,-3,3);
    if(fresh){off.x=sx;off.y=sy;off.vx=off.vy=0;boom=0;roll=0;duck=0}else for(let k=Math.ceil(dt/.012),d=dt/k,i=0;i<k;i++){const W=11,Z=1;off.vx+=((sx-off.x)*W*W-2*Z*W*off.vx)*d;off.x+=off.vx*d;off.vy+=((sy-off.y)*W*W-2*Z*W*off.vy)*d;off.y+=off.vy*d}
    boom=damp(boom,clamp((sp-230)*.045,-3,4)+boostF*2.2-S.brake*2.5,2.4,dt);const back=base+boom;
    let hgt=lerp(7.4,6.2,wide);const room=headroom(hgt,back);duck=fresh?hgt-room:damp(duck,hgt-room,hgt-room>duck?16:2.2,dt);hgt-=duck;
    pos.copy(P).addScaledVector(dir,-back).addScaledVector(right,off.x).addScaledVector(up,hgt+off.y);
    if(pos.y<2.2)pos.y=2.2;
    const f=110;tgt.copy(P).addScaledVector(dir,f).addScaledVector(right,off.x*1.0).addScaledVector(up,lerp(-2,1.4,wide)+off.y-duck*.4);
    if(look){pos.copy(P).addScaledVector(dir,back*.92).addScaledVector(up,5.2-Math.min(duck,3));tgt.copy(P).addScaledVector(dir,-90).addScaledVector(up,-2)}
    cam.up.copy(Y);cam.position.copy(pos);cam.lookAt(tgt);
    const bank=S.barrel?0:clamp(S.bank,-1.5,1.5);roll=fresh?0:damp(roll,S.assist?bank*.16:bank*.45,9,dt);cam.rotateZ(look?roll:-roll);
    const g=Math.abs(S.g);shakeIt(cam,dt,S.buffet*(S.assist?.12:.30)+.018*(sp/230)**2+boostF*.07+S.brake*.05);fresh=false}
  function home(cam,dt){ht+=dt;const P=obj.position,asp=cam.aspect,k=smooth(.8,1.5,asp);
    a.set(-Math.sin(ctx.world.course(ctx.world.zToS(P.z)).heading),0,0);a.z=-Math.sqrt(1-a.x*a.x);if(fresh)dir.copy(a);else dir.lerp(a,1-Math.exp(-dt*1.2)).normalize();right.crossVectors(dir,Y).normalize();
    const az=.50+.34*Math.sin(ht*.085-.3),el=.075+.11*Math.sin(ht*.063+1.1),d=lerp(38,29,k)+2.5*Math.sin(ht*.05); // azimuth from dead astern, camera on the left
    pos.copy(P).addScaledVector(dir,-Math.cos(az)*Math.cos(el)*d).addScaledVector(right,-Math.sin(az)*Math.cos(el)*d);pos.y+=Math.sin(el)*d;fov=lerp(58,40,k);
    pos.x+=n(1.1,0)*.12;pos.y+=n(.9,2)*.16;cam.up.copy(Y);cam.position.copy(pos);tgt.copy(P).addScaledVector(dir,2.5);cam.lookAt(tgt);
    // slide the jet to the right half; on upright screens keep it centred and in the upper third
    const th=Math.tan(fov*Math.PI/360);cam.rotateY(Math.atan(.36*k*th*asp));cam.rotateX(lerp(-Math.atan(.36*th),Math.atan(.02*th),k));shakeIt(cam,dt,.02);fresh=false}
  function beginDead(cam){pos.copy(cam.position);deadP.copy(cam.position);deadLook.copy(S.position);deadV.copy(S.velocity);const s=deadV.length();if(s>1)deadV.multiplyScalar(Math.min(s,240)/s);ht=0}
  function dead(cam,dt){ht+=dt;deadV.multiplyScalar(Math.exp(-dt*22));deadV.y=damp(deadV.y,0,3,dt);deadP.addScaledVector(deadV,dt);
    // drift back and up while the fireball grows
    const w=smooth(.4,3,ht)*(1-smooth(9,16,ht)),far=Math.max(0,66-deadP.distanceTo(deadLook))*1.5*smooth(0,.35,ht);a.copy(deadP).sub(deadLook);a.y=0;if(a.lengthSq()<1)a.set(0,0,1);a.normalize();b.crossVectors(Y,a);deadP.addScaledVector(a,(w*2.4+far)*dt).addScaledVector(b,w*1.6*dt);deadP.y+=(w*1.7+far*.16)*dt;if(deadP.y<3)deadP.y=damp(deadP.y,3.2,4,dt);
    cam.up.copy(Y);cam.position.copy(deadP);tgt.copy(deadLook);tgt.y+=3+2*smooth(0,4,ht);q.copy(cam.quaternion);cam.lookAt(tgt);b.copy(cam.position);if(ht<.8){const e=cam.quaternion.clone();cam.quaternion.copy(q).slerp(e,1-Math.exp(-dt*7))}
    fov=damp(fov,lerp(70,50,smooth(.55,1.7,cam.aspect)),1.2,dt);shakeIt(cam,dt,.015)}
  return C}
