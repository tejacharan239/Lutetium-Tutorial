#!/usr/bin/env node
// Plays the real game with a simple autopilot that steers for each obstacle's gap. Simulation only (no drawing), so it is fast.
//   node dev/bot.mjs [km=20] [start s=0]    prints how the flight ended, score, toasts, page errors, leaks
import {createRequire} from 'module';import {execSync} from 'child_process';import os from 'os';import fs from 'fs';import {bundle} from '../build.mjs';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright')}
const km=+(process.argv[2]||20),s0=+(process.argv[3]||0),f=`${os.tmpdir()}/bot-${process.pid}.html`;await bundle(f,{minify:false});
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});let bad=0;
try{const p=await b.newPage({viewport:{width:320,height:180}});p.on('console',m=>{if(m.type()==='error'){bad++;console.log('[error]',m.text().slice(0,600))}});p.on('pageerror',e=>{bad++;console.log('[pageerror]',e.stack)});
  await p.goto(`file://${f}?dev=1&q=low`);await p.waitForFunction(()=>window.__ready,null,{timeout:90000});
  const r=await p.evaluate(({km,s0})=>{const c=window.__game,W=c.world,log=[],cnt={};for(const n of['nearMiss','scrape','jetHit','crash','collapse','missileLaunch','flare','explosion'])c.events.on(n,e=>{cnt[n]=(cnt[n]||0)+1;if(n==='crash'||n==='jetHit'||n==='scrape')log.push(`${n}@${W.zToS(c.jet.state.position.z)|0} ${n==='crash'?JSON.stringify({pos:e.pos.toArray().map(v=>v|0),kind:e.hit?.collider?.kind,ref:e.hit?.collider?.ref?.kind}):(+(e.damage||0)).toFixed(2)}`)});
    c.events.on('toast',e=>{const k=e.text.replace(/[\d.]+ M/,'').trim();cnt['toast:'+k]=(cnt['toast:'+k]||0)+1});
    let fl=0;const pr={},cl=v=>Math.max(-1,Math.min(1,v));
    c.input.scripted=()=>{const j=c.jet.state,s=W.zToS(j.position.z);W.project(j.position.x,j.position.z,pr);let tu=0,ty=62,n=null;for(const o of W.obstacles)if(!o.passed&&o.s>s-25&&o.s<s+620&&(!n||o.s<n.s))n=o;
      if(n){if(n.gap){tu=n.gap.u;ty=Math.max(22,Math.min(n.gap.y,n.gap.y-n.gap.h/2+30))}else{const l=W.course(n.s).x;tu=n.hint==='left'?-30:n.hint==='right'?30:0;ty=n.hint==='climb'?n.y+n.h/2+22:n.hint==='dive'?Math.max(22,n.y-n.h/2-18):62}}
      const lat=j.velocity.x*Math.cos(W.course(s).heading)+(-j.velocity.z)*0+Math.sin(W.course(s).heading)*Math.hypot(j.velocity.x,j.velocity.z),w=c.physics.incoming();fl-=1/60;let flare=false;if(w&&w.eta<1.6&&fl<0){flare=true;fl=2.5}
      return{roll:cl((tu-pr.u-lat*.55)/16),pitch:cl((ty-j.position.y-j.velocity.y*.45)/14),boost:false,gun:!!c.rules.lock,missile:c.rules.lockT>=1&&c.frame%90===0,flare}};
    c.start(s0);const t0=performance.now();let fr=0,mx=0;while(c.mode==='fly'&&c.rules.distance<km*1000&&performance.now()-t0<45000){const t=performance.now();c.advance(1/60);mx=Math.max(mx,performance.now()-t);fr++}
    const I=c.renderer.info.memory;return{end:c.mode,cause:c.rules.cause,km:+(c.rules.distance/1000).toFixed(2),score:c.rules.score,hull:+c.rules.hull.toFixed(2),kills:c.rules.kills,seconds:+(fr/60).toFixed(0),msPerFrame:+((performance.now()-t0)/fr).toFixed(2),worstMs:+mx.toFixed(1),geoms:I.geometries,textures:I.textures,cnt,log:log.slice(-14)}},{km,s0});
  console.log(JSON.stringify(r,null,1));
}finally{await b.close();fs.unlinkSync(f)}process.exit(bad?1:0);
