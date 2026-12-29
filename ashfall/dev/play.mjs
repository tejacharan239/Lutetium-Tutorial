#!/usr/bin/env node
// End-to-end check of the built ../ashfall.html as a player uses it: click, keys, pause, settings, crash, restart. Fails on any error or network request.
import {createRequire} from 'module';import {execSync} from 'child_process';import path from 'path';import {fileURLToPath} from 'url';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright')}
const f=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../ashfall.html');let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:420,height:240}});const errs=[],net=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('request',r=>/^https?:/.test(r.url())&&net.push(r.url()));
const st=()=>p.evaluate(()=>{const c=window.__game;return{mode:c.mode,y:c.jet.state.position.y,x:c.jet.state.position.x,s:c.world.zToS(c.jet.state.position.z),q:c.q.name,score:c.rules.score,hull:c.rules.hull,best:localStorage.ashBest,frame:c.frame,assist:c.jet.state.assist}}),until=(fn,t=40000)=>p.waitForFunction(fn,null,{timeout:t,polling:200});
await p.goto('file://'+f);await until(()=>window.__ready);let a=await st();ok('title screen',a.mode==='home',a.q);
await p.click('#go');a=await st();ok('start by click',a.mode==='fly');await p.keyboard.down('KeyW');await until(()=>window.__game.jet.state.position.y>105);await p.keyboard.up('KeyW');ok('W climbs',true);
await p.keyboard.press('Escape');a=await st();await p.waitForTimeout(700);let c=await st();ok('Esc pauses and freezes',a.mode==='pause'&&c.s===a.s);
await p.click('#bSet');await p.selectOption('#sA','0');a=await st();ok('direct control setting',a.assist===false);await p.selectOption('#sA','1');await p.click('#sX');await p.click('#go');a=await st();ok('resume keeps the flight',a.mode==='fly'&&a.s>=c.s,Math.round(a.s)+' m');
// steering feel, stepped by hand so that this slow machine does not blur the numbers
a=await p.evaluate(()=>{const c=window.__game,k=(t,n)=>dispatchEvent(new KeyboardEvent(t,{code:n})),X=()=>{const j=c.jet.state.position,P=c.world.project(j.x,j.z,{s:0,u:0});return P.u},run=t=>{for(let i=0;i<Math.round(t*60);i++)c.advance(1/60)};
  c.start(300);run(.6);const o={},x0=X();k('keydown','KeyD');run(.07);k('keyup','KeyD');run(.8);o.tap=X()-x0;const x1=X();k('keydown','KeyA');run(.5);k('keyup','KeyA');const x2=X();run(.8);o.hold=x2-x1;o.slide=X()-x2;
  const pe=(t,x,y)=>(t==='pointerdown'?document.getElementById('view'):window).dispatchEvent(new PointerEvent(t,{pointerId:7,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));
  pe('pointerdown',230,120);pe('pointermove',360,120);c.advance(1/60);o.full=c.input.roll;pe('pointermove',290,120);c.advance(1/60);o.rev=c.input.roll;pe('pointerup',290,120);c.advance(1/60);o.up=c.input.roll;return o});
ok('key tap nudges',a.tap>.5&&a.tap<4,a.tap.toFixed(1)+' m');ok('key hold moves, release stops',a.hold<-9&&a.slide>-8&&a.slide<0,`${a.hold.toFixed(1)} m in 0.5 s, then ${a.slide.toFixed(1)} m`);ok('touch stick reverses without dragging back',a.full===1&&a.rev<-.5&&a.up===0,JSON.stringify([a.full,a.rev,a.up]));
await p.evaluate(()=>window.__game.start(0));
await p.keyboard.down('KeyS');await until(()=>window.__game.mode==='dead');await p.keyboard.up('KeyS');ok('diving into the street ends the flight',true,await p.textContent('#tag'));
await p.waitForSelector('body.late');await p.keyboard.press('Enter');a=await st();ok('restart with Enter',a.mode==='fly'&&a.hull===1&&a.s<200&&a.score<50);await until(()=>window.__game.world.zToS(window.__game.jet.state.position.z)>200);ok('flies after restart',true);
ok('no errors',!errs.length,errs.slice(0,3).join(' | '));ok('no network requests',!net.length,net[0]||'');await b.close();process.exit(bad?1:0);
