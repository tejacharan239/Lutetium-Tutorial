#!/usr/bin/env node
// End-to-end check of the built ../ashfall.html as a player uses it: click, keys, pause, settings, crash, restart. Fails on any error or network request.
import {createRequire} from 'module';import {execSync} from 'child_process';import path from 'path';import {fileURLToPath} from 'url';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright')}
const f=(process.env.GAME||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../ashfall.html'));let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:420,height:240}});const errs=[],net=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('request',r=>/^https?:/.test(r.url())&&net.push(r.url()));
const st=()=>p.evaluate(()=>{const c=window.__game;return{mode:c.mode,y:c.jet.state.position.y,x:c.absX(c.jet.state.position.x),s:c.rules.distance,ground:c.jet.state.onGround,q:c.q.name,score:c.rules.score,hull:c.rules.hull,best:localStorage.ashBest,frame:c.frame,assist:c.jet.state.assist}}),until=(fn,t=40000)=>p.waitForFunction(fn,null,{timeout:t,polling:200});
await p.goto('file://'+f);await until(()=>window.__ready,150000);let a=await st();ok('title screen',a.mode==='home',a.q);
await until(()=>window.__game.frame>2,90000);await p.evaluate(()=>{const c=window.__game;c.draw=()=>{};c.atmos.update=()=>{}}); // the picture works; without a GPU drawing would make the rest take many minutes (dev/phone.mjs draws)
await p.click('#go');a=await st();ok('starts at the crew building, on foot',a.mode==='fly'&&a.ground&&await p.evaluate(()=>window.__game.scramble.step)==='walk');await p.keyboard.press('KeyK');await until(()=>!window.__game.scramble.on);ok('K skips to the runway',true);
await p.keyboard.down('ShiftLeft');await until(()=>window.__game.jet.state.speed>30,60000);ok('Shift rolls down the runway',true);
// the rest of the take-off stepped quickly, with the same keys held
a=await p.evaluate(()=>{const c=window.__game;let n=0;while(c.jet.state.onGround&&c.jet.state.speed<82&&n++<1800)c.advance(1/60);dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));while(c.jet.state.position.y<120&&c.mode==='fly'&&n++<3600)c.advance(1/60);dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));dispatchEvent(new KeyboardEvent('keyup',{code:'ShiftLeft'}));for(let i=0;i<270;i++)c.advance(1/60);return{t:n/60,mode:c.mode,y:c.jet.state.position.y,g:c.jet.state.gear,d:c.rules.distance}});
await p.keyboard.up('ShiftLeft');ok('takes off and climbs',a.mode==='fly'&&a.y>100&&a.g<.1,`${a.t.toFixed(1)} s, ${Math.round(a.d)} m, now at ${Math.round(a.y)} m`);
await p.keyboard.press('Escape');a=await st();await p.waitForTimeout(700);let c=await st();ok('Esc pauses and freezes',a.mode==='pause'&&c.s===a.s);
await p.click('#bSet');await p.selectOption('#sA','0');a=await st();ok('direct control setting',a.assist===false);await p.selectOption('#sA','1');await p.click('#sX');await p.click('#go');a=await st();ok('resume keeps the flight',a.mode==='fly'&&a.s>=c.s,Math.round(a.s)+' m');
// steering feel, stepped by hand so that this slow machine does not blur the numbers
a=await p.evaluate(()=>{const c=window.__game,k=(t,n)=>dispatchEvent(new KeyboardEvent(t,{code:n})),D=()=>{const h=c.jet.state.track??c.jet.state.heading;return h*57.2958},wrap=a=>((a+540)%360)-180,run=t=>{for(let i=0;i<Math.round(t*60);i++)c.advance(1/60)};
  c.start({X:0,Z:2600,y:420,heading:0,speed:190,ground:false});run(1);const o={},x0=D();k('keydown','KeyD');run(.07);k('keyup','KeyD');run(.8);o.tap=wrap(D()-x0);const x1=D();k('keydown','KeyA');run(1);k('keyup','KeyA');const x2=D();run(1);o.hold=wrap(x2-x1);o.slide=wrap(D()-x2);
  const pe=(t,x,y)=>(t==='pointerdown'?document.getElementById('view'):window).dispatchEvent(new PointerEvent(t,{pointerId:7,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));
  pe('pointerdown',230,120);pe('pointermove',360,120);c.advance(1/60);o.full=c.input.roll;pe('pointermove',240,120);c.advance(1/60);o.rev=c.input.roll;pe('pointerup',240,120);c.advance(1/60);o.up=c.input.roll;return o});
ok('key tap nudges the heading',a.tap<-.4&&a.tap>-5,a.tap.toFixed(1)+' deg');ok('key hold turns, release stops',a.hold>14&&a.slide<8&&a.slide>-1,`${a.hold.toFixed(1)} deg in 1 s, then ${a.slide.toFixed(1)}`);ok('touch stick reverses without dragging back',a.full===1&&a.rev<-.5&&a.up===0,JSON.stringify([a.full,a.rev,a.up]));
await p.evaluate(()=>window.__game.start(window.__game.AIR_SPAWN));
await p.keyboard.down('KeyS');await until(()=>window.__game.mode==='dead');await p.keyboard.up('KeyS');ok('diving into the ground ends the flight',true,await p.textContent('#tag'));
await p.waitForSelector('body.late');await p.keyboard.press('Enter');a=await st();ok('restart with Enter',a.mode==='fly'&&a.hull===1&&a.s<20&&a.score<400);
ok('no errors',!errs.length,errs.slice(0,3).join(' | '));ok('no network requests',!net.length,net[0]||'');await b.close();process.exit(bad?1:0);
