#!/usr/bin/env node
// Phone check on the built game: real touches, both orientations, both hands. node dev/phone.mjs <outDir>
import {createRequire} from 'module';import {execSync} from 'child_process';import path from 'path';import fs from 'fs';import {fileURLToPath} from 'url';
let pw;try{pw=createRequire(import.meta.url)('playwright')}catch{pw=createRequire(execSync('npm root -g').toString().trim()+'/')('playwright')}
const O=path.resolve(process.argv[2]||'.shots');fs.mkdirSync(O,{recursive:true});const f=(process.env.GAME||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../ashfall.html'));let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
const b=await pw.chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const cx=await b.newContext({viewport:{width:393,height:740},deviceScaleFactor:3,hasTouch:true,isMobile:true}),p=await cx.newPage();p.on('pageerror',e=>ok('page error',false,e.message));
await p.goto(`file://${f}?dev=1`);await p.waitForFunction(()=>window.__ready,null,{timeout:90000});
const c=await cx.newCDPSession(p),T=(type,...pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))}),adv=n=>p.evaluate(n=>{const g=window.__game;for(let i=0;i<n;i++)g.advance(1/60);return{roll:+g.input.roll.toFixed(2),pitch:+g.input.pitch.toFixed(2),boost:g.input.boost,gun:g.input.gun,m:g.rules.missiles,rt:g.buildings.pipeline.rt.width,out:g.renderer.domElement.width,q:g.q.name}},n);
const snap=async n=>{await p.evaluate(()=>{const g=window.__game,d=()=>{g.draw();window.__r=requestAnimationFrame(d)};d()});await p.screenshot({path:`${O}/${n}.png`,timeout:60000});await p.evaluate(()=>cancelAnimationFrame(window.__r))};
const box=id=>p.evaluate(i=>{const r=document.getElementById(i).getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]},id);
await p.tap('#go');let a=await adv(30);await snap('runway');await p.evaluate(()=>window.__game.start(window.__game.AIR_SPAWN));a=await adv(60);ok('renders at phone density',a.rt>=590&&a.out>=900,`${a.q}: scene ${a.rt} px, screen ${a.out} px wide`);
const [bx,by]=await box('tBoost'),[gx]=await box('tGun');ok('buttons are on the left',bx<196&&gx<196);
await T('touchStart',[bx,by,1]);await T('touchStart',[bx,by,1],[300,480,2]);await T('touchMove',[bx,by,1],[350,440,2]);a=await adv(2);ok('steer right thumb while boosting with the left',a.boost&&a.roll>.4&&a.pitch>.2,JSON.stringify(a));await adv(20);await snap('portrait');
await T('touchEnd');a=await adv(2);ok('letting go releases everything',!a.boost&&a.roll===0&&a.pitch===0);
{const h=await p.evaluate(()=>{const r=document.getElementById('thr').getBoundingClientRect();return[r.x+r.width/2,r.y,r.height]});await T('touchStart',[h[0],h[1]+h[2]*.4,5]);await T('touchMove',[h[0],h[1]+h[2]-15,5]);await T('touchEnd');await adv(300);const t=await p.evaluate(()=>[window.__game.input.throttle,window.__game.jet.state.speed]);ok('throttle lever down slows the jet and stays',t[0]===0&&t[1]<125,JSON.stringify(t));await p.evaluate(()=>window.__game.input.throttle=.6)}
await T('touchStart',[60,330,3]);await T('touchMove',[110,330,3]);a=await adv(2);ok('left side does not steer',a.roll===0);await T('touchEnd');
await p.setViewportSize({width:852,height:393});await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await adv(20);await snap('landscape');
await p.tap('#bPause');await p.tap('#bSet');await p.selectOption('#sH','right');await p.tap('#sX');const [rx]=await box('sH');ok('setting switches hands',await p.evaluate(()=>document.body.dataset.hand)==='right');await p.tap('#go');ok('buttons move right',(await box('tBoost'))[0]>426);
await b.close();process.exit(bad?1:0);
