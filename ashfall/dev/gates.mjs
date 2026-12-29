#!/usr/bin/env node
// Are the gates fair? Flies the real assisted jet, with normal stick input, through every gate from 1.2 km out, both ways. Simulation only.
import {createRequire} from 'module';import {execSync} from 'child_process';import os from 'os';import fs from 'fs';import {bundle} from '../build.mjs';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright')}
const f=`${os.tmpdir()}/gates-${process.pid}.html`;await bundle(f,{minify:false,real:['world','airport','physics','jet']});
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{const p=await b.newPage({viewport:{width:200,height:120}});p.on('pageerror',e=>console.log('ERR',e.message));await p.goto(`file://${f}?dev=1&q=low`);await p.waitForFunction(()=>window.__ready,null,{timeout:90000});
 const r=await p.evaluate(()=>{const c=window.__game,G=[...(c.world.gates||[])],out=[],t0=performance.now();let ev=0,crash='';c.events.on('gate',()=>ev++);c.events.on('crash',e=>{const P=e.pos;crash=`${c.absX(P.x)|0},${c.absZ(P.z)|0},${P.y|0} ${e.hit?.collider?.kind||e.hit?.kind||'?'}`});const cl=v=>Math.max(-1,Math.min(1,v)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));c.rules.update=()=>{};
  for(const g of G)for(const way of[0,1]){if(performance.now()-t0>75000)break;const h=g.heading+way*Math.PI,fx=-Math.sin(h),fz=-Math.cos(h),X0=g.X-fx*1200,Z0=g.Z-fz*1200;ev=0;crash='';let y0=220;c.start({X:X0,Z:Z0,y:y0,heading:h,speed:190,ground:false});
   c.input.scripted=()=>{const j=c.jet.state,X=c.absX(j.position.x),Z=c.absZ(j.position.z),al=(g.X-X)*fx+(g.Z-Z)*fz,side=(X-g.X)*-fz+(Z-g.Z)*fx,ahead=Math.max(110,Math.min(300,al)),want=h+Math.atan2(side,ahead);const ty=al>650?200:al>-60?g.y:260;return{roll:cl(-wrap(want-(j.track??j.heading))*3),pitch:cl((ty-j.position.y-j.velocity.y*.45)/30),boost:false,brake:al>300,gun:false,missile:false,flare:false,barrel:0}};
   let n=0;while(c.mode==='fly'&&n++<60*13&&ev===0)c.advance(1/60);let after=0;while(c.mode==='fly'&&after++<75)c.advance(1/60);out.push({name:g.name,k:g.kind,at:[g.X|0,g.Z|0,g.y|0],size:[g.w|0,g.h|0],way,ok:ev>0&&c.mode==='fly',passed:ev>0,crash})}
  return{gates:G.length,runs:out.length,ok:out.filter(o=>o.ok).length,bad:out.filter(o=>!o.ok)}});
 console.log(`${r.ok} of ${r.runs} approaches clean, ${r.gates} gates`);for(const o of r.bad)console.log(JSON.stringify(o));
}finally{await b.close();fs.unlinkSync(f)}
