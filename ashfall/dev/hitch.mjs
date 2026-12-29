#!/usr/bin/env node
// Finds slow frames and names the module responsible (simulation only). node dev/hitch.mjs
import {createRequire} from 'module';import {execSync} from 'child_process';import {bundle} from '../build.mjs';
const pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright');const f=(await import('os')).tmpdir()+'/hitch-'+process.pid+'.html';await bundle(f,{minify:false});
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:320,height:180}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+f+'?dev=1&q=low');await p.waitForFunction(()=>window.__ready,null,{timeout:90000});
console.log(JSON.stringify(await p.evaluate(()=>{const c=window.__game,out=[],acc={};let cur={};
 const wrap=(o,n,l)=>{const g=o?.[n];if(!g)return;o[n]=function(...a){const t=performance.now();const r=g.apply(this,a);const d=performance.now()-t;cur[l+'.'+n]=(cur[l+'.'+n]||0)+d;return r}};
 for(const m of["world","airport",'buildings','physics','jet','atmos','smoke','rules'])for(const n of['update','step','shift','reset','onTileAdd','onTileRemove','onTileLod'])wrap(c[m],n,m);wrap(c.physics,'createTarget','physics');wrap(c.world,'ground','world');wrap(c.rules.missions,'update','missions');wrap(c.ui,'update','ui');
 c.start(c.AIR_SPAWN);const T0=performance.now();let n=0;while(n<60*75&&performance.now()-T0<60000){if(n===600)for(const i of c.rules.missions.cur?.items||[])i.target.onHit?.(999);if(c.mode!=='fly')c.start(c.AIR_SPAWN);cur={};const t=performance.now();c.advance(1/60);const d=performance.now()-t;for(const k in cur)acc[k]=(acc[k]||0)+cur[k];if(d>14)out.push([n,+d.toFixed(0),Object.entries(cur).filter(e=>e[1]>4).map(e=>e[0]+':'+e[1].toFixed(0)).join(' ')]);n++}
 out.sort((a,b)=>b[1]-a[1]);return{frames:n,slow:out.length,top:out.slice(0,14),avg:Object.fromEntries(Object.entries(acc).map(e=>[e[0],+(e[1]/n).toFixed(3)]).filter(e=>e[1]>.02))}}),null,0).replace(/\],/g,'],\n'));await b.close();
