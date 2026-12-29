import * as THREE from 'three';
import {emitter} from './core/events.js';
import {pickTier,renderRatio,outputRatio} from './core/quality.js';
import {createAutoscale} from './core/autoscale.js';
import {createWorld} from '#world';
import {createBuildings} from '#buildings';
import {createPhysics} from '#physics';
import {createJet} from '#jet';
import {createAtmos} from '#atmos';
import {createInput} from './game/input.js';
import {createUI} from './game/ui.js';
import {createAudio} from './game/audio.js';
import {createRules} from './game/rules.js';

const params=new URLSearchParams(location.search);
const renderer=new THREE.WebGLRenderer({canvas:document.getElementById('view'),antialias:false,powerPreference:'high-performance',stencil:false,depth:false});
renderer.info.autoReset=false;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(60,1,.5,9000);
scene.add(camera);
const q=pickTier();
export const ctx={THREE,renderer,scene,camera,q,params,events:emitter(),mode:'home',time:0,dt:0,frame:0,
  // Shared by reference: put these objects straight into your materials' uniforms.
  uniforms:{uTime:{value:0},uSunDir:{value:new THREE.Vector3(-.42,.16,-.89).normalize()},uSunColor:{value:new THREE.Color(1,.56,.28)},uWind:{value:new THREE.Vector3(5,.6,1.5)}},
  shiftZ:0};
ctx.input=createInput(ctx);
// Order matters: later modules may use earlier ones. Chunks are only spawned after everything exists.
ctx.atmos=createAtmos(ctx);
ctx.buildings=createBuildings(ctx);
ctx.world=createWorld(ctx);
ctx.physics=createPhysics(ctx);
ctx.jet=createJet(ctx);
const mods=[ctx.world,ctx.buildings,ctx.physics,ctx.jet,ctx.atmos];
ctx.events.on('chunk:add',c=>{for(const m of mods)m.onChunkAdd?.(c)});
ctx.events.on('chunk:remove',c=>{for(const m of mods)m.onChunkRemove?.(c)});
ctx.rules=createRules(ctx);ctx.ui=createUI(ctx);ctx.audio=createAudio(ctx);

ctx.setMode=m=>{const from=ctx.mode;ctx.mode=m;document.body.dataset.mode=m;ctx.ui.setMode(m,from);ctx.events.emit('mode',{mode:m,from})};
ctx.start=(s=0)=>{ctx.shiftZ=0;for(const m of mods)m.reset?.(s);ctx.rules.reset(s);ctx.setMode('fly')};
ctx.events.on('crash',()=>{if(ctx.mode==='fly')ctx.setMode('dead')});

const H=1/120;let acc=0;
function fixed(dt){ // simulation at 120 Hz, world space metres
  ctx.jet.step(dt);ctx.physics.step(dt);
  if(ctx.jet.state.position.z<-2048){const d=2048;ctx.shiftZ+=d;for(const m of mods)m.shift?.(d);ctx.rules.shift?.(d);camera.position.z+=d;ctx.events.emit('shift',d)}
}
ctx.advance=dt=>{ // one visual frame of simulation, no drawing
  ctx.dt=dt;ctx.time+=dt;ctx.frame++;ctx.uniforms.uTime.value=ctx.time;ctx.input.update(dt);
  acc+=dt*(ctx.timeScale??1);while(acc>=H){fixed(H);acc-=H}
  const a=acc/H;
  ctx.jet.update(dt,a);ctx.world.update(dt);ctx.physics.update(dt);
  if(!ctx.freeCam)ctx.jet.updateCamera(camera,dt);
  camera.updateMatrixWorld();ctx.rules.update(dt);ctx.buildings.update(dt);ctx.atmos.update(dt);ctx.ui.update(dt);ctx.audio.update(dt);
};
ctx.draw=()=>{renderer.info.reset();ctx.buildings.pipeline.render()};
let scale=1;const auto=createAutoscale();
function resize(){const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight),d=devicePixelRatio||1,base=renderRatio(q,w,h,d),out=outputRatio(base,w,h,d),pr=base*scale;
  auto.setMin(Math.min(1,Math.max(.6,(w<900?1:.6)/base))); // never coarser than one pixel per CSS pixel on a phone
  camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setPixelRatio(out);renderer.setSize(w,h,false);
  ctx.buildings.pipeline.setSize(Math.round(w*pr),Math.round(h*pr),Math.floor(w*out),Math.floor(h*out));ctx.ui.resize?.(w,h)}
addEventListener("resize",()=>{resize();if(ctx.mode==="pause")ctx.draw()});ctx.resize=resize;ctx.auto=auto;
ctx.setScale=s=>{scale=s;resize()};
for(const m of mods)m.reset?.(0);
resize();ctx.setMode('home');
window.__game=ctx;
if(!params.has('dev')){ctx.advance(1/60);ctx.draw()} // compiles shaders behind the loading screen
document.getElementById('load').hidden=true;
if(!params.has('dev')){ // normal play. In dev mode the screenshot tool drives advance()/draw().
  let last=performance.now();
  const loop=t=>{requestAnimationFrame(loop);const ms=t-last;last=t;if(ctx.mode==='pause'||document.hidden){auto.pause();return}
    const to=auto.frame(ms);if(to!==null)ctx.setScale(to);
    // still slow at the smallest resolution: start one tier lower next time and say so
    if(auto.slow===4&&!localStorage.ashQuality){const o=['low','medium','high','ultra'],i=o.indexOf(q.name);if(i>0&&localStorage.ashAuto2!==o[i-1]){localStorage.ashAuto2=o[i-1];ctx.rules.addToast('RUNNING SLOW   LOWER GRAPHICS IN SETTINGS',0)}}
    ctx.advance(Math.min(.05,ms/1000));ctx.draw()};
  requestAnimationFrame(loop);
}
window.__ready=true;
