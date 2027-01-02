// Before the first take-off of a mission: the pilot walks from the crew building to the jet, climbs in and taxis to the runway. Everything can be skipped.
// Steps: walk, board, taxi. The mission clock and every threat stand still meanwhile (rules.js). Places: src/airport/layout.js.
import * as THREE from 'three';
import {clamp,smooth,lerp} from '../core/rng.js';
import {STAND,DOOR,TAXI} from '../airport/layout.js';
import {SPAWN} from '../core/map.js';
import {createFigure,ladder} from './figure.js';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),VMAX=17,COARSE=matchMedia('(pointer:coarse)').matches;
export function createScramble(ctx){const on=!ctx.params.has('dev')||ctx.params.has('walk'),V=()=>new THREE.Vector3(),$=id=>document.getElementById(id),J=()=>ctx.jet.state,me=createFigure(ctx),chief=createFigure(ctx,'chief'),L=ladder(ctx),P={X:0,Z:0,y:0,h:0},pos=V(),at=V(),a=V(),b=V(),q=new THREE.Quaternion(),raw={x:0,y:0,boost:false,lever:0};
  let yaw=0,t=0,leg=0,near=false,planned=false,skip=false,cam0=null;const seen=new Set(),route=[];
  {let d=0;for(let i=0;i<TAXI.length;i++){const[x,z]=TAXI[i],n=i?Math.hypot(x-TAXI[i-1][0],z-TAXI[i-1][1]):0;d+=n;route.push([x,z,d])}}
  const along=s=>{s=clamp(s,0,route.at(-1)[2]);let i=1;while(i<route.length-1&&route[i][2]<s)i++;const p=route[i-1],r=route[i],k=(s-p[2])/(r[2]-p[2]||1);return[p[0]+(r[0]-p[0])*k,p[1]+(r[1]-p[1])*k,Math.atan2(-(r[0]-p[0]),-(r[1]-p[1]))]};
  const S={step:'',on:false,text:'',hint:'',dist:0,left:0,marker:V(),
    get enabled(){return localStorage.ashWalk!=='0'},
    /** Called with the spawn of every start: the alert base instead of the runway when this mission has not been flown from there yet. */
    spawn(s){const m=ctx.rules.missions.planned?.(),id=m&&m!=='free'?m.id:'free';planned=on&&S.enabled&&s===SPAWN&&!seen.has(id)&&!(m?.tries>0||m?.stage>0);if(planned)seen.add(id);return planned?STAND:s},
    skip(){if(S.on)skip=true},/** tests */jump(step){go(step)},board(){if(S.step==='walk'&&near)go('board')},along,route};
  const hold={roll:0,pitch:0,boost:false,brake:false,gun:false,missile:false,flare:false,flip:false,barrel:0,look:false};
  const pads=()=>{raw.x=ctx.input.roll;raw.y=ctx.input.pitch*(ctx.input.invert?-1:1);raw.boost=ctx.input.boost;return hold};
  function go(step){S.step=step;t=0;S.on=!!step;document.body.toggleAttribute('data-step',!!step);if(step)document.body.dataset.step=step;const j=J(),M=ctx.jet.model;
    if(step==='walk'){seated=false;me.root.matrixAutoUpdate=true;j.taxi={v:0,yaw:0};ctx.input.scripted=pads;ctx.input.throttle=0;P.X=DOOR.X;P.Z=DOOR.Z;P.h=yaw=-1.97;P.y=0;leg=0;me.root.visible=chief.root.visible=L.mesh.visible=true;M.canopy(1);M.pilot(false);S.text='WALK TO YOUR JET';S.hint=COARSE?(document.body.dataset.hand==='right'?'DRAG ON THE LEFT TO WALK':'DRAG ON THE RIGHT TO WALK'):'W A S D TO WALK   SHIFT TO RUN';ctx.buildings.pipeline.cut?.()}
    if(step==='board'){S.text='';S.hint='';ctx.buildings.pipeline.cut?.()}
    if(step==='taxi'){me.root.visible=L.mesh.visible=false;M.canopy(0);M.pilot(true);ctx.input.throttle=0;S.text='TAXI TO THE RUNWAY';S.hint=COARSE?'PUSH THE THROTTLE UP TO ROLL':'HOLD X FOR THROTTLE, OR SHIFT';ctx.jet.camera.reset();ctx.buildings.pipeline.cut?.();ctx.events.emit('canopy',{})}
    if(!step){me.root.visible=chief.root.visible=L.mesh.visible=false;M.canopy(0);M.pilot(true);j.taxi=null;if(ctx.input.scripted===pads)ctx.input.scripted=null;S.text=S.hint=''}}
  const end=()=>{const j=J();if(skip){ctx.jet.reset(SPAWN);ctx.buildings.pipeline.cut?.()}skip=false;ctx.input.throttle=0;ctx.input.autoThrottle=false;go('');ctx.events.emit('linedUp',{})};
  ctx.events.on('begin',()=>{if(S.on)go('');skip=false;if(planned){planned=false;go('walk')}});
  ctx.events.on('mode',e=>{if(e.mode==='home'&&S.on)go('')});
  ctx.events.on('shift',({dx,dz})=>{for(const p of[pos,at])p.x+=dx,p.z+=dz});
  ctx.events.on('key',c=>{if(ctx.mode!=='fly'||!S.on)return;if(c==='KeyE'||c==='Enter'||c==='Space')S.step==='walk'?S.board():S.step==='board'&&(t=Math.max(t,5.4));if(c==='KeyK'||c==='Backspace')S.skip()});
  me.onStep=v=>ctx.events.emit('footstep',{v});
  const jetPoint=(o,l)=>ctx.jet.object.localToWorld(o.set(l[0],l[1],l[2]));
  /** Keep out of walls (airport boxes) and out of the jet. */
  function solid(){const push=(X,Z,hx,hz,yw)=>{const c=Math.cos(yw),s=Math.sin(yw),dx=P.X-X,dz=P.Z-Z,u=dx*c-dz*s,v=dx*s+dz*c,ex=hx+.38-Math.abs(u),ez=hz+.38-Math.abs(v);if(ex<=0||ez<=0)return;let nu=u,nv=v;if(ex<ez)nu=Math.sign(u||1)*(hx+.38);else nv=Math.sign(v||1)*(hz+.38);P.X=X+nu*c+nv*s;P.Z=Z-nu*s+nv*c};
    for(const c of ctx.airport.colliders)if(Math.abs(c.x-P.X)<30&&Math.abs(c.z-P.Z)<30&&c.y-c.hy<1.9)push(c.x,c.z,c.hx,c.hz,c.yaw);
    const j=J(),X=ctx.absX(j.position.x),Z=ctx.absZ(j.position.z),f=(d,hw,hl)=>push(X-Math.sin(j.heading)*d,Z-Math.cos(j.heading)*d,hw,hl,j.heading);f(4.7,.55,4);f(-1.5,1.9,2.2);f(-6,2.3,2.6);
    P.X=clamp(P.X,-236,-108);P.Z=clamp(P.Z,6246,6306)}
  function walk(dt){const n=Math.hypot(raw.x,raw.y),k=Math.min(1,n);let v=0;if(k>.08){const want=yaw-Math.atan2(raw.x,raw.y);P.h+=wrap(want-P.h)*(1-Math.exp(-dt*9));v=(raw.boost||COARSE)?lerp(1.3,4.7,smooth(.35,1,k)):2.9*k;yaw+=wrap(P.h-yaw)*(1-Math.exp(-dt*1.5))*(raw.y>-.5?1:0)*Math.min(1,Math.abs(raw.x)*1.6)}
    if(v&&t>7)S.hint='';const ox=P.X,oz=P.Z;P.X-=Math.sin(P.h)*v*dt;P.Z-=Math.cos(P.h)*v*dt;solid();const real=dt>0?Math.hypot(P.X-ox,P.Z-oz)/dt:0;me.gait(Math.min(v,real*1.05),dt);
    jetPoint(a,L.at(0,0));S.marker.copy(a).setY(1.3);const X=ctx.absX(a.x),Z=ctx.absZ(a.z);S.dist=Math.hypot(P.X-X,P.Z-Z);near=S.dist<3.4;S.near=near}
  function update(dt){if(!S.on||ctx.mode!=='fly')return;t+=dt;const j=J(),M=ctx.jet.model;if(skip)return end();
    // the crew chief waits by the nose and salutes when the canopy is down
    {jetPoint(a,[-4.6,0,-8.4]);chief.root.position.set(a.x,0,a.z);if(leg<1){const k=S.step==='taxi'?smooth(.3,.9,t)*(1-smooth(3.4,4.2,t)):0;chief.root.rotation.y=Math.atan2(-(j.position.x-a.x),-(j.position.z-a.z));chief.salute(k,dt);if(S.step==='taxi'&&j.speed>.5){leg=1;S.cx=a.x;S.cz=a.z}}else{chief.salute(t<6?1:0,dt);chief.root.position.set(S.cx,0,S.cz);chief.root.visible=j.position.distanceTo(chief.root.position)<160}}
    if(S.step==='walk'){walk(dt);me.root.position.set(ctx.sceneX(P.X),0,ctx.sceneZ(P.Z));me.root.rotation.y=P.h}
    else if(S.step==='board'){const u=clamp(t/2.9),k=clamp((t-2.9)/.8);jetPoint(a,L.at(lerp(.0,.74,u),0));jetPoint(b,[M.seat[0],M.seat[1]-.55,M.seat[2]]);const side=.34*(1-k);a.x+=Math.sin(j.heading-Math.PI/2)*side;a.z+=Math.cos(j.heading-Math.PI/2)*side;
      pos.copy(a).lerp(b,smooth(0,1,k));pos.y+=Math.sin(k*Math.PI)*.35;me.root.position.copy(pos);me.root.rotation.y=j.heading-Math.PI/2*(1-k);if(k<.02)me.climb(u*5);if(t>3.7&&me.root.visible){me.root.visible=false;M.pilot(true)}M.canopy(1-smooth(4,5.6,t));if(t>6)go('taxi')}
    else if(S.step==='taxi')taxi(dt);
    me.root.updateMatrixWorld(true);chief.root.updateMatrixWorld(true)}
  let s0=0;function taxi(dt){const j=J(),X=ctx.absX(j.position.x),Z=ctx.absZ(j.position.z);if(t<=dt*1.5)s0=0;
    // where along the painted line we are: only ever looked for near the last place
    let best=1e9,bs=s0;for(let s=Math.max(0,s0-15);s<s0+40;s+=1.5){const p=along(s),d=Math.hypot(p[0]-X,p[1]-Z);if(d<best){best=d;bs=s}}s0=bs;const all=route.at(-1)[2];S.left=Math.max(0,all-bs);S.at=bs;
    const lever=Math.max(ctx.input.throttle,raw.boost?.9:0),v=j.speed,p=along(bs+Math.max(11,v*1.3)),f=along(bs+v*2.4+10),want=Math.atan2(-(p[0]-X),-(p[1]-Z)),d=wrap(want-j.heading),bend=Math.abs(wrap(f[2]-j.heading));
    const own=Math.abs(raw.x)>.12&&best<26,slow=lerp(VMAX,7.2,clamp(bend/.9));j.taxi.v=S.left<9?0:lever<.06?0:Math.min(lerp(3,VMAX,Math.min(1,lever/.8)),own?9:slow,2.5+S.left*.16);j.taxi.yaw=(own?-raw.x*.42:clamp(d*1.25,-.5,.5))*clamp(v/3);
    if(v>2)S.hint=t<14?'IT FOLLOWS THE YELLOW LINE   STEER IF YOU LIKE':'';if(S.left<9&&v<.6)end()}
  /** After the jet's own camera: over the pilot's shoulder, then beside the cockpit. */
  S.frame=(cam,dt)=>{if(!S.on||S.step==='taxi')return;const tall=cam.aspect<1;let fov;
    if(S.step==='walk'){const back=(tall?4.3:3.9),x=ctx.sceneX(P.X),z=ctx.sceneZ(P.Z),fx=-Math.sin(yaw),fz=-Math.cos(yaw),u=smooth(0,1.6,t);fov=tall?66:55;at.set(x+fx*4,lerp(1.5,1.35,u),z+fz*4);pos.set(x-fx*back-fz*.55,lerp(1.25,2.15,u),z-fz*back+fx*.55);a.set(x,1.6,z);b.copy(pos).sub(a);const d=b.length(),h=ctx.physics.raycast?.(a,b.divideScalar(d),d+.3);if(h&&h.dist<d+.3)pos.copy(a).addScaledVector(b,Math.max(.9,h.dist-.3))}
    else{const k=smooth(0,6,t);fov=tall?58:40;jetPoint(pos,[lerp(-7.6,-6.2,k),lerp(-.4,1.6,k),lerp(-9.5,-10.4,k)]);jetPoint(at,[-.5,lerp(-.6,.75,smooth(0,3,t)),-4.4])}
    cam.up.set(0,1,0);cam.position.copy(pos);cam.lookAt(at);if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix()}};
  /** Called before every picture: close to the camera the real pilot sits in the cockpit, from further away the simple one built into the jet. */
  const MX=new THREE.Matrix4(),OFF=new THREE.Matrix4();let seated=false,look=0;S.dress=()=>{if(S.step==='walk'||S.step==='board'&&t<3.7)return;const j=J(),o=ctx.jet.object,near=j.alive&&o.visible&&ctx.camera.position.distanceTo(o.position)<(seated?17:15);
    if(near!==seated||near&&!me.root.visible){seated=near;ctx.jet.model.pilot(!near);me.root.visible=near;me.root.matrixAutoUpdate=!near}
    if(!near)return;const s=ctx.jet.model.seat,want=clamp(-(j.bank||0)*.35+(ctx.input.roll||0)*-.3,-.6,.6);look+=(want-look)*.08;me.sit(look,ctx.input.roll||0);OFF.makeTranslation(s[0],s[1]-.16-me.hip,s[2]+.16);me.root.matrix.multiplyMatrices(ctx.jet.model.body.matrixWorld,OFF);me.root.updateMatrixWorld(true);me.root.matrix.decompose(me.root.position,me.root.quaternion,a);ctx.jet.object.updateMatrixWorld(true)};
  S.update=update;return S}
