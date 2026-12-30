// Title, take-off, chase and wreck cameras.
import * as THREE from 'three';
import {clamp,damp,smooth,lerp} from '../core/rng.js';
const V=()=>new THREE.Vector3(),Y=new THREE.Vector3(0,1,0);
export function createCamera(ctx,S,obj){
  const dir=V().set(0,0,-1),right=V(),up=V(),want=V(),pos=V(),tgt=V(),a=V(),b=V(),pad=V(),deadP=V(),deadV=V(),deadLook=V(),fromP=V(),q=new THREE.Quaternion(),q2=new THREE.Quaternion(),fromQ=new THREE.Quaternion(),gr={};
  const off={x:0,y:0,vx:0,vy:0};let swing=0,aimUp=0,boom=0,roll=0,fov=60,shake=0,duck=0,pull=1,low=0,t=0,fresh=true,eye=false,mode='',ht=0,intro=1,fromF=60;
  const C={reset(){fresh=true},shift(dx,dz){for(const p of[pos,deadP,deadLook,fromP]){p.x+=dx;p.z+=dz}},update,
    /** extra trauma 0..1, e.g. from the lead's own events */
    shake(x){shake=Math.min(1.4,shake+x)}};
  ctx.events.on('explosion',e=>{if(!e?.pos)return;const d=e.pos.distanceTo(S.position);C.shake(clamp((e.size||10)*2.2/(d+14),0,.9))});
  ctx.events.on('scrape',e=>C.shake(.35+.5*(e?.severity||0)));ctx.events.on('nearMiss',()=>C.shake(.16));ctx.events.on('jetHit',e=>C.shake(.4+(e?.damage||.4)));ctx.events.on('touchdown',e=>C.shake(clamp(.18+(e?.sink||0)*.10,0,.9)));
  ctx.events.on('lightning',e=>{if(e?.dist<1500)C.shake(.12)});ctx.events.on('crash',()=>{shake=1.3});
  const n=(f,p)=>Math.sin(t*f+p)*.6+Math.sin(t*f*1.73+p*2.1)*.4;
  const ray=(o,d,m)=>{const r=ctx.physics?.raycast?.(o,d,m);return r&&r.dist<m?r.dist:m};
  const floor=p=>{let y=0;if(p.y<260){const g=ctx.world?.ground?.(ctx.absX(p.x),ctx.absZ(p.z),gr);y=(g?.y??0)}if(p.y<y+1.05)p.y=y+1.05};
  // Pull the camera down when something solid passes between it and the space above the jet (low bridges).
  function headroom(h,back){let m=h;for(const k of[.15,.65,1.15]){a.copy(obj.position).addScaledVector(dir,-back*k);a.y+=1.2;const d=ray(a,Y,h+2.2);if(d<h+2.2)m=Math.min(m,Math.max(1.6,1.2+d-1.6))}return m}
  function shakeIt(cam,dt,amt){shake=Math.max(0,shake-dt*1.7);const s=shake*shake*.55+amt;cam.position.x+=n(61,1)*s*.30;cam.position.y+=n(53,4)*s*.34;
    cam.rotateX(n(47,2)*s*.010);cam.rotateY(n(41,5)*s*.008);cam.rotateZ(n(37,3)*s*.014)}
  function update(cam,dt){t+=dt;dt=Math.max(dt,1e-4);const m=ctx.mode==='pause'?mode||'fly':ctx.mode;
    if(m!==mode){if(m==='dead')beginDead(cam);if(m==='fly'||m==='home')fresh=true;
      if(m==='fly'&&mode==='home'&&S.onGround&&cam.position.distanceTo(obj.position)<90){intro=0;fromP.copy(cam.position);fromQ.copy(cam.quaternion);fromF=cam.fov}else intro=1;if(m==='home')ht=0;mode=m}
    if(m==='dead')dead(cam,dt);else if(m==='home')home(cam,dt);else chase(cam,dt);
    if(Math.abs(cam.fov-fov)>.01){cam.fov=fov;cam.updateProjectionMatrix()}}
  function chase(cam,dt){const P=obj.position,vel=S.velocity,sp=S.speed,asp=cam.aspect,look=ctx.input.look,mv=smooth(12,45,sp);
    // look along the flight path; at taxi speed along the nose
    want.set(-Math.sin(S.heading),0,-Math.cos(S.heading)).multiplyScalar(1-mv);if(mv>0)want.addScaledVector(vel,mv/Math.max(1,sp));want.y*=S.assist?.86:1;if(want.lengthSq()<1e-3)want.copy(dir);want.normalize();
    // during the flip the camera pans round level and looks up at the jet: never upside down, never over the top
    const fl=S.flip;if(fl)want.set(fl.cam.x,fl.cam.y,fl.cam.z);swing=damp(swing,fl?1:0,fl?6:1.6,dt);
    // first order: trails a turn by a few degrees, never overshoots
    if(fresh){dir.copy(want);swing=0}else dir.lerp(want,1-Math.exp(-dt*(S.onGround?4.5:fl?11:S.assist?6.5+4.5*swing:5+6*swing))).normalize();
    right.crossVectors(dir,Y);if(right.lengthSq()<1e-4)right.set(1,0,0);right.normalize();up.crossVectors(right,dir);
    // on the runway the camera sits low and close, then falls back with speed; it climbs away with the jet
    const g0=S.onGround?1:S.phase==='climb'?1-smooth(4,75,S.height):S.phase==='land'?.55*(1-smooth(5,70,S.height)):0;low=fresh?g0:damp(low,g0,g0>low?1.6:1.1,dt);
    // frame size: jet about a fifth of the width in landscape, a third on a phone held upright
    const wide=smooth(.55,1.7,asp),vf=lerp(72,57,wide),frac=lerp(.34,.19,wide),base=clamp(13/(2*Math.tan(vf*Math.PI/360)*asp*frac),25,50);
    const boostF=S.boost*smooth(20,90,sp);fov=fresh?vf:damp(fov,vf+clamp((sp-190)*.05,-5,7)*(1-low)+boostF*6+low*smooth(20,95,sp)*7,3.2,dt);
    // the jet slides ahead of the camera: sideways and vertical slip
    const vr=vel.dot(right),vu=vel.dot(up),sx=clamp(-vr*.12,-4.5,4.5)*(fl?.4:1),sy=clamp(-vu*.085,-3,3)*(fl?.4:1);
    if(fresh){off.x=sx;off.y=sy;off.vx=off.vy=0;boom=0;roll=0;duck=0;pull=1}else for(let k=Math.ceil(dt/.012),d=dt/k,i=0;i<k;i++){const w=11;off.vx+=((sx-off.x)*w*w-2*w*off.vx)*d;off.x+=off.vx*d;off.vy+=((sy-off.y)*w*w-2*w*off.vy)*d;off.y+=off.vy*d}
    boom=damp(boom,(clamp((sp-190)*.035,-3,4)*(1-low)+boostF*2.2-S.brake*2)*(1-low*.4),2.4,dt);const back=swing*5+lerp(base,base*lerp(.70,1.0,smooth(0,85,sp)),low)+boom;
    let hgt=lerp(lerp(7.2,6.2,wide),lerp(1.9,3.0,smooth(0,90,sp)),low);if(low<.6){const room=headroom(hgt,back);duck=fresh?hgt-room:damp(duck,hgt-room,hgt-room>duck?16:2.2,dt)}else duck=damp(duck,0,4,dt);hgt-=duck;
    // attacking something on the ground: the camera rises so that our own jet does not cover the target
    {const L=ctx.rules?.lock,g=L&&L.alive&&!S.onGround&&L.position.y<P.y-25&&L.kind!=='drone';aimUp=fresh?0:damp(aimUp,g?1:0,g?2.6:1.8,dt);hgt+=aimUp*lerp(5.4,4.6,wide)*(1-Math.min(1,duck/3))}
    pos.copy(P).addScaledVector(dir,-back).addScaledVector(right,off.x+low*lerp(2.6,1.2,wide)*(1-smooth(10,70,sp))).addScaledVector(up,hgt+off.y);
    const f=110;tgt.copy(P).addScaledVector(dir,f).addScaledVector(right,off.x).addScaledVector(up,lerp(lerp(-2,1.4,wide),lerp(1,3.5,wide),low)+off.y-duck*.4);
    const foe=look&&ctx.rules?.focus; // held: look past the jet at the enemy fighter
    if(foe){a.copy(foe.position).sub(P).normalize();a.y=clamp(a.y,-.72,.72);a.normalize();if(!eye)pad.copy(dir);eye=true;pad.lerp(a,1-Math.exp(-dt*9));if(pad.lengthSq()<.02)pad.copy(right).multiplyScalar(.2);pad.normalize();pos.copy(P).addScaledVector(pad,-back*.92);pos.y+=6.5;tgt.copy(P).addScaledVector(pad,160)}
    else if(look){eye=false;pos.copy(P).addScaledVector(dir,back*.92).addScaledVector(up,5.2-Math.min(duck,3)-low*2);tgt.copy(P).addScaledVector(dir,-90).addScaledVector(up,-2+low*2)}
    // something solid between the jet and the camera: move in front of it at once, ease back out
    a.copy(P);a.y+=1.6;b.copy(pos).sub(a);const L=b.length();b.divideScalar(L);const hit=ray(a,b,L+1)-1,pl=hit<L?Math.max(.22,hit/L):1;pull=fresh||pl<pull?pl:damp(pull,pl,1.8,dt);if(pull<.995)pos.lerpVectors(a,pos,pull);if(!look)eye=false;
    floor(pos);cam.up.copy(Y);cam.position.copy(pos);cam.lookAt(tgt);
    const bank=S.barrel||S.onGround||fl?0:clamp(S.bank,-1.5,1.5);roll=fresh?0:damp(roll,S.assist?bank*.18:bank*.45,9,dt);cam.rotateZ(foe?0:look?roll:-roll);
    if(intro<1){intro=Math.min(1,intro+dt/1.5);const k=smooth(0,1,intro);q.copy(cam.quaternion);cam.position.lerpVectors(fromP,pos,k);cam.quaternion.copy(fromQ).slerp(q,k);if(intro<1)fov=lerp(fromF,fov,k)}
    const run=S.onGround?S.rumble*.34*smooth(5,90,sp)+S.ab*.10+(S.struts[1]>.3?.2:0):0;
    shakeIt(cam,dt,S.buffet*(S.assist?.12:.30)+.016*(sp/230)**2+boostF*.07+S.brake*.05*mv+run+ctx.weather.wind*.0018);fresh=false}
  // Title: the jet parked in the rain. Three slow shots; it sits right of centre on wide screens, in the upper middle on phones.
  const SHOTS=[{az:[.42,.80],el:[.055,.10],d:[1.0,.93],aim:1.2,T:20},{az:[2.42,2.08],el:[.035,.075],d:[.96,1.04],aim:-1.5,T:16},{az:[1.05,1.36],el:[.16,.07],d:[1.12,1.02],aim:0,T:18}];
  function home(cam,dt){ht+=dt;const P=obj.position,asp=cam.aspect,k=smooth(.75,1.5,asp);let T=ht%54,i=0;while(T>SHOTS[i].T){T-=SHOTS[i].T;i++}const s=SHOTS[i],back=Math.cos(s.az[0])>0?1:-1,u=T/s.T,e=u*u*(3-2*u)*.5+u*.5;
    dir.set(-Math.sin(S.heading),0,-Math.cos(S.heading));right.crossVectors(dir,Y);const az=lerp(s.az[0],s.az[1],e),el=lerp(s.el[0],s.el[1],e),d=lerp(36,25,k)*lerp(s.d[0],s.d[1],e);fov=lerp(52,42,k);
    // azimuth from dead astern, camera on the left of the jet
    pos.copy(P).addScaledVector(dir,-Math.cos(az)*Math.cos(el)*d).addScaledVector(right,-Math.sin(az)*Math.cos(el)*d);pos.y+=Math.sin(el)*d-.6;pos.x+=n(.7,0)*.05;pos.y+=n(.6,2)*.04;floor(pos);
    tgt.copy(P).addScaledVector(dir,lerp(-1.4*back,s.aim,k)).addScaledVector(right,(1-k)*1.1*back);cam.up.copy(Y);cam.position.copy(pos);cam.lookAt(tgt);
    const th=Math.tan(fov*Math.PI/360);cam.rotateY(Math.atan(.40*k*th*asp));cam.rotateX(lerp(-Math.atan(.30*th),Math.atan(.12*th),k));shakeIt(cam,dt,.006);fresh=false}
  function beginDead(cam){deadP.copy(cam.position);deadLook.copy(S.position);deadV.copy(S.velocity);const s=deadV.length();if(s>1)deadV.multiplyScalar(Math.min(s,240)/s);ht=0}
  function dead(cam,dt){ht+=dt;deadV.multiplyScalar(Math.exp(-dt*22));deadV.y=damp(deadV.y,0,3,dt);deadP.addScaledVector(deadV,dt);
    // drift back and up while the fireball grows, but not into the building behind
    const w=smooth(.4,3,ht)*(1-smooth(9,16,ht)),far=Math.max(0,66-deadP.distanceTo(deadLook))*1.5*smooth(0,.35,ht);a.copy(deadP).sub(deadLook);a.y=0;if(a.lengthSq()<1)a.set(0,0,1);a.normalize();b.crossVectors(Y,a);
    const room=clamp((ray(deadP,a,14)-3)/8,0,1);deadP.addScaledVector(a,(w*2.4+far)*dt*room).addScaledVector(b,w*1.6*dt*room);deadP.y+=(w*1.7+far*(room<.5?.8:.16))*dt;if(deadP.y<3)deadP.y=damp(deadP.y,3.2,4,dt);floor(deadP);
    cam.up.copy(Y);cam.position.copy(deadP);tgt.copy(deadLook);tgt.y+=3+2*smooth(0,4,ht);q.copy(cam.quaternion);cam.lookAt(tgt);if(ht<.8){q2.copy(cam.quaternion);cam.quaternion.copy(q).slerp(q2,1-Math.exp(-dt*7))}
    fov=damp(fov,lerp(70,50,smooth(.55,1.7,cam.aspect)),1.2,dt);shakeIt(cam,dt,.015)}
  return C}
