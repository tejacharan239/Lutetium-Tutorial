import * as THREE from 'three';
import {emitter} from './core/events.js';
import {pickTier,renderRatio,outputRatio} from './core/quality.js';
import {createAutoscale} from './core/autoscale.js';
import {createTuner} from './core/tuner.js';
import {createHeat} from './core/heat.js';
import {createWeather} from './core/weather.js';
import {SPAWN,AIR_SPAWN,TILE} from './core/map.js';
import {createWorld} from '#world';
import {createAirport} from '#airport';
import {createSmoke} from '#smoke';
import {createBuildings} from '#buildings';
import {createPhysics} from '#physics';
import {createJet} from '#jet';
import {createAtmos} from '#atmos';
import {createInput} from './game/input.js';
import {createUI} from './game/ui.js';
import {createAudio} from './game/audio.js';
import {createRules} from './game/rules.js';
import {createSync} from './game/sync.js';
import {createDirector} from './game/director.js';
import {createWash} from './game/wash.js';
import {createScramble} from './game/scramble.js';

const params=new URLSearchParams(location.search);
const renderer=new THREE.WebGLRenderer({canvas:document.getElementById('view'),antialias:false,powerPreference:'high-performance',stencil:false,depth:false});
renderer.info.autoReset=false;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.5,9000);
scene.add(camera);
const q=pickTier();
export const ctx={THREE,renderer,scene,camera,q,params,events:emitter(),cut:{}/* effects this device goes without: core/tuner.js */,mode:'home',time:0,dt:0,frame:0,
  // Shared by reference: put these objects straight into your materials' uniforms.
  uniforms:{uTime:{value:0},uSunDir:{value:new THREE.Vector3(.4,.05,-.9).normalize()},uSunColor:{value:new THREE.Color(1,.56,.28)},uWind:{value:new THREE.Vector3(5,.6,1.5)},
    uWet:{value:0},uRain:{value:0},uFlash:{value:0},uOrigin:{value:new THREE.Vector2()}},
  // Floating origin: absolute map position = scene position + origin (x and z; y is never shifted).
  origin:new THREE.Vector3(),
  absX:x=>x+ctx.origin.x,absZ:z=>z+ctx.origin.z,sceneX:X=>X-ctx.origin.x,sceneZ:Z=>Z-ctx.origin.z};
ctx.weather=createWeather(ctx);
ctx.input=createInput(ctx);
// Order matters: later modules may use earlier ones. Chunks are only spawned after everything exists.
ctx.atmos=createAtmos(ctx);
ctx.smoke=createSmoke(ctx);
ctx.buildings=createBuildings(ctx);
ctx.world=createWorld(ctx);
ctx.airport=createAirport(ctx);
ctx.physics=createPhysics(ctx);
ctx.jet=createJet(ctx);
const mods=[ctx.world,ctx.airport,ctx.buildings,ctx.physics,ctx.jet,ctx.atmos,ctx.smoke];
ctx.events.on('tile:add',c=>{for(const m of mods)m.onTileAdd?.(c)});
ctx.events.on('tile:remove',c=>{for(const m of mods)m.onTileRemove?.(c)});
ctx.events.on('tile:lod',e=>{for(const m of mods)m.onTileLod?.(e.tile,e.from)});
ctx.rules=createRules(ctx);ctx.ui=createUI(ctx);ctx.audio=createAudio(ctx);

ctx.setMode=m=>{const from=ctx.mode;ctx.mode=m;document.body.dataset.mode=m;ctx.ui.setMode(m,from);ctx.events.emit('mode',{mode:m,from})};
const setOrigin=(X,Z)=>{ctx.origin.set(X,0,Z);ctx.uniforms.uOrigin.value.set(X,Z)};
/** spawn {X,Z,y,heading,speed,ground}: absolute map position. Default: the start of the ruined runway. */
ctx.reset=spawn=>{setOrigin(Math.round(spawn.X/TILE)*TILE,Math.round(spawn.Z/TILE)*TILE);for(const m of mods)m.reset?.(spawn);ctx.rules.reset(spawn)};
ctx.start=(spawn=SPAWN)=>{if(ctx.loading)return;if(spawn.ground)ctx.weather.time=0; // the storm opening belongs to the runway; in the air the day goes on
  spawn=ctx.scramble.spawn(spawn);ctx.reset(spawn);ctx.setMode('fly');ctx.events.emit('begin',spawn)};ctx.AIR_SPAWN=AIR_SPAWN;
ctx.events.on('crash',()=>{if(ctx.mode==='fly')ctx.setMode('dead')});

const H=1/120;let acc=0;
function fixed(dt){ // simulation at 120 Hz, world space metres
  ctx.jet.step(dt);ctx.physics.step(dt);
  const p=ctx.jet.state.position;
  if(Math.abs(p.x)>1600||Math.abs(p.z)>1600){const dx=-Math.round(p.x/TILE)*TILE,dz=-Math.round(p.z/TILE)*TILE; // add to every scene position
    setOrigin(ctx.origin.x-dx,ctx.origin.z-dz);for(const m of mods)m.shift?.(dx,dz);ctx.rules.shift?.(dx,dz);camera.position.x+=dx;camera.position.z+=dz;ctx.events.emit('shift',{dx,dz})}
}
ctx.advance=dt=>{ // one visual frame of simulation, no drawing
  ctx.dt=dt;ctx.time+=dt;ctx.frame++;ctx.uniforms.uTime.value=ctx.time;ctx.weather.update(dt);ctx.input.update(dt);
  acc+=dt*(ctx.timeScale??1);while(acc>=H){fixed(H);acc-=H}
  const a=acc/H;
  ctx.jet.update(dt,a);ctx.world.update(dt);ctx.airport.update?.(dt);ctx.physics.update(dt);
  if(!ctx.freeCam){ctx.jet.updateCamera(camera,dt);ctx.scramble?.update(dt);ctx.scramble?.frame(camera,dt);ctx.director?.frame(camera,dt)}
  camera.updateMatrixWorld();ctx.rules.update(dt);ctx.buildings.update(dt);ctx.atmos.update(dt);ctx.wash.update(dt);ctx.smoke.update(dt*(ctx.director?.slow??1));ctx.ui.update(dt);ctx.audio.update(dt);
};
ctx.draw=()=>{ctx.scramble?.dress();renderer.info.reset();ctx.buildings.pipeline.render()};
// Start at the size the last flight settled on, so that a phone that needs less does not stutter through its first seconds; never far down, it may have been hot then.
const DEV=params.has('dev');let was=1;try{const o=JSON.parse(localStorage.ashScale||'0');if(!DEV&&o.q===q.name&&o.s<1)was=Math.max(.75,o.s)}catch{}
const auto=createAutoscale({start:was});let scale=auto.scale,canvasKey='';
const keepScale=()=>{if(!DEV)try{localStorage.ashScale=JSON.stringify({q:q.name,s:+auto.scale.toFixed(2)})}catch{}};addEventListener('pagehide',keepScale);ctx.events.on('mode',keepScale);
function resize(onlyScale=false){const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight),d=devicePixelRatio||1,base=renderRatio(q,w,h,d),out=ctx.cut.sharp?Math.max(1,Math.min(1.5,outputRatio(base,w,h,d))):outputRatio(base,w,h,d),pr=Math.min(base*scale,out);
  auto.setMin(Math.min(1,Math.max(.6,(Math.min(w,h)<600?1:.6)/base))); // never coarser than one pixel per CSS pixel on a phone
  camera.aspect=w/h;camera.updateProjectionMatrix();const key=[w,h,out].join();if(key!==canvasKey){canvasKey=key;renderer.setPixelRatio(out);renderer.setSize(w,h,false)} // setting a canvas size clears it, even to the same size: not on a mere change of scale
  ctx.buildings.pipeline.setSize(Math.round(w*pr),Math.round(h*pr),Math.floor(w*out),Math.floor(h*out));if(!onlyScale)ctx.ui.resize?.(w,h)}
addEventListener("resize",()=>{resize();if(ctx.mode==="pause")ctx.draw()});ctx.resize=()=>resize();ctx.auto=auto;
ctx.setScale=s=>{scale=s;resize(true)};
ctx.reset(SPAWN);ctx.sync=createSync(ctx);ctx.scramble=createScramble(ctx);ctx.director=createDirector(ctx);ctx.wash=createWash(ctx);
const tuneKey=ctx.sync.build+'/'+q.name;let saved=null;try{const o=JSON.parse(localStorage.ashTune||'null');if(!DEV&&o?.key===tuneKey)saved=o}catch{}
const tuner=ctx.tuner=createTuner(ctx.cut,{saved,done:r=>{r.key=tuneKey;try{localStorage.ashTune=JSON.stringify(r)}catch{}}});
resize();ctx.setMode('home');if(params.has('w'))ctx.weather.set(+params.get('w'));
window.__game=ctx;
// iOS drops the graphics context of pages in the background now and then: keep the score, say so, start afresh.
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();ctx.rules.saveBest();document.getElementById('loadMsg').textContent='RESTORING GRAPHICS';document.getElementById('load').hidden=false;if(ctx.mode==='fly')ctx.setMode('pause');setTimeout(()=>location.reload(),600)});
// Behind the loading screen: draw one of everything that can appear in a fight, so that no shader is compiled in the middle of one.
// ---- start-up. Shaders are the slow part: hand them all to the driver first (it compiles several at a time), draw only when they are done.
const bar=(f,text)=>{const e=document.getElementById('loadBar'),m=document.getElementById('loadMsg');if(e)e.style.width=Math.round(f*100)+'%';if(text&&m)m.textContent=text};
const breathe=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
function compileAll(){ctx.buildings.light?.beforeRender?.(); // the reflection map must exist, or everything is compiled for a scene without one
  const old=renderer.getRenderTarget();renderer.setRenderTarget(ctx.buildings.pipeline.rt);let p;try{p=renderer.compileAsync(scene,camera)}catch{p=null}renderer.setRenderTarget(old);return Promise.race([Promise.resolve(p).catch(()=>{}),new Promise(r=>setTimeout(r,12000))])}
// One of everything that can appear in a fight, so that no shader is compiled in the middle of one.
function warmA(){ctx.reset({X:0,Z:1700,y:110,heading:0,speed:190,ground:false}); // over the city: its materials too
  const j=ctx.jet.state,P=ctx.physics,at=(x,y,z)=>new THREE.Vector3(j.position.x+x,y,j.position.z+z),f=new THREE.Vector3(0,0,-1);
  try{const X=ctx.absX(j.position.x),Z=ctx.absZ(j.position.z),d=P.createDrone();d.object.position.copy(at(-12,14,-70));d.position.copy(d.object.position);['sam','radar','aaa','convoy','tank'].forEach((kind,i)=>P.createTarget({kind,X:X-24+i*12,Z:Z-80}));
    P.fireGun(at(0,4,-20),f,new THREE.Vector3());P.fireFlak?.({pos:at(8,4,-40),dir:f});P.fireMissile({pos:at(6,8,-30),vel:new THREE.Vector3(0,0,-90),quat:new THREE.Quaternion(),target:null,owner:'player'});P.addFlare({pos:at(-6,9,-40),vel:new THREE.Vector3(0,0,-20)});
    for(const m of['concrete','metal','glass'])P.spawnDebris({pos:at(4,6,-35),vel:new THREE.Vector3(),count:4,size:1,material:m});P.explode({pos:at(20,9,-90),size:12,power:0,kind:'air',owner:'player'});
    ctx.advance(1/30);return()=>d.remove()}catch(e){console.warn('warm-up skipped:',e.message);return()=>{}}}
const warmB=()=>{const j=ctx.jet.state;ctx.events.emit('crash',{pos:new THREE.Vector3(j.position.x,5,j.position.z-60),vel:new THREE.Vector3(0,0,-60),hit:null});ctx.advance(1/30)};
const warmEnd=t=>{ctx.weather.time=t;ctx.timeScale=1;ctx.reset(SPAWN)};
/** The same without waiting, for tests. */
ctx.warm=()=>{const t=ctx.weather.time,x=warmA();ctx.draw();ctx.advance(1/30);ctx.draw();warmB();ctx.draw();ctx.advance(1/30);ctx.draw();x();warmEnd(t)};
function run(){let last=performance.now(),sharp=!!ctx.cut.sharp,busy=false,half=false;const heat=ctx.heat=createHeat();
  const loop=t=>{requestAnimationFrame(loop);const ms=t-last;if((ctx.cut.pace||half)&&ms<25&&ctx.mode==='fly')return;last=t;if(ctx.mode==='pause'||document.hidden){auto.pause();return}
    const fit=ctx.mode==='fly'&&!ctx.director.live&&!ctx.scramble.on,was=busy;busy=tuner.frame(ms,q.touch&&auto.floor&&!auto.capped&&ms>18.5,fit);if(busy&&!was)ctx.rules.addToast('TUNING GRAPHICS',0);if(sharp!==!!ctx.cut.sharp){sharp=!!ctx.cut.sharp;resize()}
    if(busy||half)auto.pause();else{const to=auto.frame(ms);if(to!==null)ctx.setScale(to)}
    // still slow at the smallest resolution: start one tier lower next time and say so
    if(auto.slow===8&&!localStorage.ashQuality){const o=['low','medium','high','ultra'],i=o.indexOf(q.name);if(i>0&&localStorage.ashAuto3!==o[i-1]){localStorage.ashAuto3=o[i-1];ctx.rules.addToast('RUNNING SLOW   LOWER GRAPHICS IN SETTINGS',0)}}
    const t0=performance.now();ctx.advance(Math.min(.05,ms/1000));ctx.draw();const cpu=performance.now()-t0;ctx.sync.perf.cpu(cpu);if(q.touch&&fit&&!busy)half=heat.frame(ms,cpu)};
  requestAnimationFrame(loop);
}
async function begin(){const t=ctx.weather.time;ctx.loading=true;
  bar(.35,'PREPARING THE SKY');await breathe();ctx.advance(1/60);await compileAll();ctx.draw();
  bar(.6,'RAISING THE CITY');await breathe();const x=warmA();await compileAll();ctx.draw();
  bar(.85,'ARMING THE JET');await breathe();ctx.advance(1/30);ctx.draw();warmB();await compileAll();ctx.draw();x();
  bar(.95,'READY FOR TAKE-OFF');await breathe();warmEnd(t);ctx.advance(1/60);ctx.draw();
  for(let i=0;i<60&&ctx.smoke.stats?.().ready===false;i++)await new Promise(r=>setTimeout(r,100)); // simulated smoke images still decoding: 6 s at most
  ctx.loading=false;document.getElementById('load').hidden=true;run();window.__ready=true}
if(params.has('dev')){document.getElementById('load').hidden=true;window.__ready=true} // tests drive advance() and draw() themselves
else begin().catch(e=>{console.error(e);bar(1,'COULD NOT START: '+e.message)});
