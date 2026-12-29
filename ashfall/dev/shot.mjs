#!/usr/bin/env node
// Screenshot / measurement tool (software GL: slow, judge looks not frame rate).
//   node dev/shot.mjs --real world,jet --out /tmp/x --size 640x360 --q medium --scenario file.mjs
//   --at X,Z,alt,headingDeg[,speed]  start in the air at this map position (default: runway start; 'air' = just past the airport)
//   --w 150  weather clock in seconds (0 storm, 100 clearing, 170 sunrise with rays, 360 clear morning, 480 rain)   --hold freeze it
//   --t 2    seconds simulated before the picture
//   --mode home|fly   --cam "x,y,z,tx,ty,tz"  free camera, offsets relative to the jet   --shots N --every 1  sequence
//   --input '{"roll":1}'  held input   --eval "js"  runs in page after the steps, result printed (ctx = the game)
//   --dpr 3      device pixel ratio (phones: --size 393x740 --dpr 3)
//   --hidejet    hide the jet
import {createRequire} from 'module';import fs from 'fs';import os from 'os';import path from 'path';import {execSync} from 'child_process';import {bundle,MODULES} from '../build.mjs';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright')}
const a={};for(let i=2;i<process.argv.length;i++){const k=process.argv[i].replace(/^--/,'');const n=process.argv[i+1];if(n===undefined||n.startsWith('--'))a[k]=true;else{a[k]=n;i++}}
const out=path.resolve(a.out||'.shots');fs.mkdirSync(out,{recursive:true});
const real=a.real===undefined||a.real===true?[]:a.real==='all'?MODULES:a.real.split(',').filter(Boolean);
const html=path.join(out,`page-${process.pid}.html`);await bundle(html,{real,minify:false});
// at most 2 software renderers at once on this machine
const locks=path.join(os.tmpdir(),'ashfall-locks');fs.mkdirSync(locks,{recursive:true});let lock;
const alive=p=>{try{process.kill(p,0);return true}catch{return false}};
for(let w=0;!lock;w++){for(const i of[0,1]){const f=`${locks}/${i}`;try{fs.writeFileSync(f,''+process.pid,{flag:'wx'});lock=f;break}catch{try{const p=+fs.readFileSync(f,'utf8');if(p&&!alive(p))fs.unlinkSync(f)}catch{}}}
  if(!lock){if(w>1200){console.error('no render slot after 5 min');process.exit(2)}await new Promise(r=>setTimeout(r,250))}}
const done=()=>{try{fs.unlinkSync(lock)}catch{}try{if(!a.keep)fs.unlinkSync(html)}catch{}};process.on('exit',done);for(const s of['SIGINT','SIGTERM'])process.on(s,()=>process.exit(1));
const [w,h]=(a.size||'640x360').split('x').map(Number);
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});let bad=0;
try{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:+(a.dpr||1)});const seen=new Set();
  const log=(k,t)=>{t=t.slice(0,1500);if(seen.has(t)||/GPU stall|GL Driver Message/.test(t))return;seen.add(t);console.log(`[${k}]`,t)};
  p.on('console',m=>{if(m.type()==='error')bad++;if(m.type()!=='debug')log(m.type(),m.text())});p.on('pageerror',e=>{bad++;log('pageerror',e.stack||e.message)});
  let t0=Date.now();await p.goto(`file://${html}?dev=1&q=${a.q||'medium'}`);await p.waitForFunction(()=>window.__ready,null,{timeout:120000});console.log('load',Date.now()-t0,'ms');
  await p.waitForFunction(()=>window.__game.smoke.stats?.().ready!==false,null,{timeout:60000,polling:100}).catch(()=>{bad++;console.log('[error] smoke images never became ready')});console.log('smoke ready',Date.now()-t0,'ms');
  const shots=+(a.shots||1),every=+(a.every||1);
  await p.evaluate(o=>{const c=window.__game;if(o.mode==='home')c.setMode('home');else c.start(o.at);if(o.w!==null)c.weather.set(o.w);if(o.hold)c.weather.hold=c.weather.time;if(o.input)c.input.scripted=o.input;if(o.hide)c.jet.object.visible=false},{mode:a.mode||'fly',at:a.at==='air'?{X:0,Z:2600,y:180,heading:0,speed:190,ground:false}:a.at?(v=>({X:v[0],Z:v[1],y:v[2]??200,heading:-(v[3]||0)*Math.PI/180,speed:v[4]??190,ground:false}))(a.at.split(',').map(Number)):undefined,w:a.w===undefined?null:+a.w,hold:!!a.hold,input:a.input?JSON.parse(a.input):null,hide:!!a.hidejet});
  for(let i=0;i<shots;i++){const r=await p.evaluate(o=>{const c=window.__game;const n=Math.round(o.t*60);const t=performance.now();
      if(o.cam)c.freeCam=true;for(let k=0;k<n;k++)c.advance(1/60);const sim=(performance.now()-t)/Math.max(1,n);
      if(o.cam){const j=c.jet.state.position,[x,y,z,X,Y,Z]=o.cam;c.camera.position.set(j.x+x,j.y+y,j.z+z);c.camera.lookAt(j.x+X,j.y+Y,j.z+Z);c.camera.updateMatrixWorld();c.buildings.update(0);c.atmos.update(0);c.smoke.update(0)}
      const t1=performance.now();c.draw();const gl=c.renderer.getContext();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));const I=c.renderer.info,s=c.jet.state;
      return{mode:c.mode,simMsPerFrame:+sim.toFixed(2),drawMs:Math.round(performance.now()-t1),calls:I.render.calls,tris:I.render.triangles,geoms:I.memory.geometries,tex:I.memory.textures,programs:I.programs.length,map:[Math.round(c.absX(s.position.x)),Math.round(c.absZ(s.position.z))],alt:+s.position.y.toFixed(1),w:Math.round(c.weather.time),phase:c.weather.phase,speed:Math.round(s.speed)}},{t:i?every:+(a.t??1),cam:a.cam?a.cam.split(',').map(Number):null});
    const f=path.join(out,`${a.name||'shot'}${shots>1?'-'+i:''}.png`);
    // canvas has no preserveDrawingBuffer: draw and grab in one task
    const d=await p.evaluate(()=>{const c=window.__game;c.draw();return c.renderer.domElement.toDataURL('image/png')});
    if(a.ui)await p.screenshot({path:f,timeout:60000});else fs.writeFileSync(f,Buffer.from(d.split(',')[1],'base64'));console.log(f,JSON.stringify(r))}
  if(a.eval)console.log('eval',JSON.stringify(await p.evaluate(s=>Promise.resolve((0,eval)(`(ctx=>{${/return/.test(s)?s:'return '+s}})`)(window.__game)),a.eval)));
}finally{await b.close()}
process.exit(bad?1:0);
