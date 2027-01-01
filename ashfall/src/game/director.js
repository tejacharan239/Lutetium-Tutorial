// The director: opening shots of a mission, the slow-motion look at a decisive kill, a heartbeat of slow time on every kill, and the photo mode.
// It only borrows the camera (frame() runs after the jet's own camera) and holds the rules still during an opening; a tap or key ends any shot.
import * as THREE from 'three';
import {clamp,smooth,lerp} from '../core/rng.js';
const HOLD={roll:0,pitch:.06,boost:false,brake:false,gun:false,missile:false,flare:false,flip:false,barrel:0,look:false};
export function createDirector(ctx){const on=!ctx.params.has('dev')||ctx.params.has('cine'),V=()=>new THREE.Vector3(),dir=V(),right=V(),up=V(0,1,0),a=V(),b=V(),at=V(),pos=V(),q=new THREE.Quaternion(),Y=V().set(0,1,0),root=document.getElementById('cine');
  let shots=null,i=0,t=0,ref=null,side=1,scr=null,stop=0,kill=null;const jet=()=>ctx.jet.state,cut=()=>ctx.buildings.pipeline.cut?.();
  const D={get busy(){return!!shots&&shots.hold},get live(){return!!shots},slow:1};
  const look=(cam,p,l,fov)=>{cam.up.copy(Y);cam.position.copy(p);cam.lookAt(l);if(Math.abs(cam.fov-fov)>.01){cam.fov=fov;cam.updateProjectionMatrix()}};
  const axes=()=>{const s=jet();dir.set(-Math.sin(s.track??s.heading),0,-Math.cos(s.track??s.heading));right.crossVectors(dir,Y)},rel=(o,f,r,u)=>o.copy(ctx.jet.object.position).addScaledVector(dir,f).addScaledVector(right,r).addScaledVector(Y,u);
  const above=p=>{const g=ctx.world?.ground?.(ctx.absX(p.x),ctx.absZ(p.z),{});p.y=Math.max(p.y,(g?.y||0)+1.1);return p},free=(o,d,m)=>{const h=ctx.physics.raycast?.(o,d,m);return!h||h.dist>=m};
  // ---- shots: T seconds, start(), draw(cam,u 0..1,own camera already placed)
  const FLYBY={T:2.3,start(){axes();rel(pos,215,side*17,-4);above(pos)},draw(cam){at.copy(ctx.jet.object.position);const d=pos.distanceTo(at);look(cam,pos,at,clamp(1500/d,11,62)*(cam.aspect<1?1.25:1))}},
    HERO={T:2.3,draw(cam,u){axes();const tall=cam.aspect<1,k=tall?1.75:1;rel(pos,lerp(15,11.5,u)*k,-side*lerp(8,10.5,u)*k,lerp(1.4,3,u));rel(at,1.5,0,.3);look(cam,pos,at,42)}},
    WING={T:1.9,draw(cam,u){axes();q.copy(cam.quaternion);b.copy(cam.position);const f=cam.fov;rel(pos,-17,side*8,1.2);rel(at,60,-side*4,2);const k=smooth(.35,1,u);look(cam,pos,at,50);cam.position.lerp(b,k);cam.quaternion.slerp(q,k);cam.fov=lerp(50,f,k);cam.updateProjectionMatrix()}},
    WHEEL={T:2.5,draw(cam,u){axes();{const k=cam.aspect<1?1.45:1;rel(pos,lerp(14,11,u)*k,side*lerp(7,5.5,u)*k,-1.1)};above(pos);rel(at,0,0,.9);look(cam,pos,at,cam.aspect<1?62:46)}},
    TAIL={T:2.3,draw(cam,u){axes();q.copy(cam.quaternion);b.copy(cam.position);const f=cam.fov;rel(pos,lerp(-15,-13,u),-side*lerp(6,3,u),.4);above(pos);rel(at,30,0,2.4);const k=smooth(.5,1,u);look(cam,pos,at,54);cam.position.lerp(b,k);cam.quaternion.slerp(q,k);cam.fov=lerp(54,f,k);cam.updateProjectionMatrix()}},
    KILL={T:2.7,start(){const p=kill.b?.object?.position||kill.pos;a.copy(jet().position).sub(p);a.y=0;if(a.lengthSq()<1)a.set(0,0,1);a.normalize();b.crossVectors(Y,a);let best=1;for(const s of[1,-1]){const o=at.copy(p).addScaledVector(b,s*46).addScaledVector(a,34);o.y+=10;const L=o.sub(p).length();if(free(p,o.divideScalar(L),L)){best=s;break}}pos.copy(p).addScaledVector(b,best*46).addScaledVector(a,34);pos.y+=9;above(pos);dir.copy(kill.b?.velocity||V()).multiplyScalar(.42)},
      draw(cam,u,dt){const p=kill.b?.object?.visible?kill.b.object.position:kill.pos;if(kill.b?.object?.visible)kill.pos.copy(p);pos.addScaledVector(dir,dt*D.slow);above(pos);at.lerpVectors(kill.last||kill.pos,p,.2);(kill.last||=V()).copy(at);look(cam,pos,at,lerp(cam.aspect<1?64:46,cam.aspect<1?50:36,smooth(0,1,u)))}};
  function begin(list,o={}){if(!on||shots)return;shots=list;shots.hold=!!o.hold;i=0;t=0;side=Math.random()<.5?-1:1;scr=ctx.input.scripted;ctx.input.scripted=HOLD;D.slow=ctx.timeScale=o.slow||1;document.body.dataset.cine=o.name||'1';shots[0].start?.();cut()}
  function end(){if(!shots)return;shots=null;ctx.input.scripted=scr;D.slow=1;if(ctx.mode==='fly')ctx.timeScale=1;delete document.body.dataset.cine;cut();ctx.events.emit('cineEnd',{})}
  D.skip=()=>{if(shots&&t+i*2>.35)end()};
  const clock=()=>{const m=310+(ctx.weather.time%540)/540*190;return`${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.floor(m%60)).padStart(2,'0')}`};
  let title=null,seen='';/* a restart does not show the opening again */function card(over,title,line){root.innerHTML=`<div class="t"><small>${over}</small><h1>${title}</h1><p>${line}</p></div>`}
  ctx.events.on('begin',()=>{end();kill=null;const M=ctx.rules.missions,m=M.cur;if(!on||ctx.scramble?.on||m&&(m.stage>0||m.tries>0||m.id===seen))return;seen=m?.id;const s=jet(),X=ctx.absX(s.position.x),Z=ctx.absZ(s.position.z),d=ctx.world.district?.(X,Z)?.name||'ASKE';
    title=()=>card(m?m.def.duel?'DOGFIGHT':m.n>=0?`MISSION ${m.n+1}`:'PATROL':'FREE PATROL',m?.title||'ASKE',`${d.toUpperCase()} &nbsp; ${clock()}`);
    begin(s.onGround?[WHEEL,TAIL]:[FLYBY,HERO,WING],{hold:true,name:'intro'})});
  // the kill that decides the mission
  ctx.events.on('banditDown',e=>{if(e.b.side!=='friend')kill={b:e.b,pos:e.pos?.clone?.()||e.b.position.clone(),t:ctx.time,mine:e.by==='player'};if(e.by==='player')stop=.16});
  ctx.events.on('targetDestroyed',e=>{if(!e.pos||e.owner&&e.owner!=='player')return;kill={b:null,pos:e.pos.clone(),t:ctx.time,mine:true};stop=.13});
  ctx.events.on('mission',e=>{if(e.state!=='done'||!on||ctx.mode!=='fly'||!kill?.mine||ctx.time-kill.t>.7||jet().onGround)return;if(kill.pos.distanceTo(jet().position)>2600)return;card('',e.m.def.duel?'SPLASH ONE':'TARGET DOWN','');begin([KILL],{slow:.36,name:'kill'})});
  ctx.events.on('shift',({dx,dz})=>{for(const p of[pos,kill?.pos,kill?.last])if(p){p.x+=dx;p.z+=dz}});
  ctx.events.on('mode',e=>{if(e.mode!=='fly')end()});
  for(const ev of['pointerdown','keydown'])addEventListener(ev,()=>D.skip());
  D.frame=(cam,dt)=>{
    if(!shots){if(stop>0){stop-=dt;if(ctx.mode==='fly')ctx.timeScale=stop>0?.32:1}return}
    // our own jet flies on by itself: straight and slightly up. Something in the way ends the shot.
    const s=jet();if(!s.alive)return end();if(!s.onGround){a.copy(s.velocity).normalize();if(!free(s.position,a,420))return end()}
    if(title){title();title=null}t+=dt;const S=shots[i];if(t>=S.T){if(++i>=shots.length)return end();t=0;shots[i].start?.();cut();shots[i].draw(cam,0,dt);return}S.draw(cam,t/S.T,dt)};
  // ---- photo mode: the paused picture, walked around with a finger
  let ph=null;const P=D.photo={get open(){return!!ph},start(){const s=ctx.jet.object.position,c=ctx.camera.position;ph={az:Math.atan2(c.x-s.x,c.z-s.z),el:Math.asin(clamp((c.y-s.y)/Math.max(1,c.distanceTo(s)),-.9,.9)),d:clamp(c.distanceTo(s)*.7,12,45),fov:ctx.camera.fov,save:[c.clone(),ctx.camera.quaternion.clone(),ctx.camera.fov]};document.body.dataset.photo=1;P.draw()},
    stop(){if(!ph)return;const c=ctx.camera;c.position.copy(ph.save[0]);c.quaternion.copy(ph.save[1]);c.fov=ph.save[2];c.updateProjectionMatrix();c.updateMatrixWorld();ph=null;delete document.body.dataset.photo;show()},
    move(dx,dy){ph.az-=dx*.006;ph.el=clamp(ph.el+dy*.005,-.5,1.35);P.draw()},zoom(k){ph.d=clamp(ph.d*k,9,160);P.draw()},
    draw(){const s=ctx.jet.object.position,h=Math.cos(ph.el)*ph.d;pos.set(s.x+Math.sin(ph.az)*h,s.y+Math.sin(ph.el)*ph.d,s.z+Math.cos(ph.az)*h);above(pos);look(ctx.camera,pos,s,ctx.camera.aspect<1?58:46);ctx.camera.updateMatrixWorld();show()}};
  function show(){ctx.buildings.update(0);ctx.atmos.update(0);ctx.smoke.update(0);cut();ctx.draw()}
  return D}
