// node src/jet/selftest.mjs   Checks the flight model without a browser. Exit code 1 on failure.
import {createFlight,ASSIST,DIRECT,AC,liftCoef,ALPHA_MAX} from './flight.js';
import {rng} from '../core/rng.js';
const H=1/120,f2=x=>x.toFixed(2);let bad=0;
const check=(name,ok,info)=>{if(!ok)bad++;console.log(`${ok?'ok  ':'FAIL'} ${name.padEnd(46)} ${info}`)};
const straight=()=>({x:0,heading:0});
const mk=(course=straight,y=120)=>{const F=createFlight();const c=course(0);F.reset(c.x,y,0,c.heading);
  const env={ceiling:420,halfWidth:200,course:a=>course(-F.S.position.z+a)};return{F,S:F.S,env,run(t,cmd={},cb){for(let i=0,n=Math.round(t/H);i<n;i++){F.step(H,typeof cmd==='function'?cmd(i*H):cmd,env);cb?.((i+1)*H)}}}};
const deg=r=>r*57.2958;

{const j=mk();let lo=1e9,hi=-1e9,xm=0;j.run(60,{},()=>{lo=Math.min(lo,j.S.position.y);hi=Math.max(hi,j.S.position.y);xm=Math.max(xm,Math.abs(j.S.position.x))});
 check('trim, assist, hands off 60 s',hi-lo<3&&xm<3,`alt ${f2(lo)}..${f2(hi)} m, drift ${f2(xm)} m, ${f2(j.S.speed)} m/s, alpha ${f2(deg(j.S.aoa))} deg`)}
{const j=mk();j.S.assist=false;let lo=1e9,hi=-1e9;j.run(60,{},()=>{lo=Math.min(lo,j.S.position.y);hi=Math.max(hi,j.S.position.y)});
 check('trim, direct, hands off 60 s',hi-lo<15,`alt ${f2(lo)}..${f2(hi)} m, bank ${f2(deg(j.S.bank))} deg, ${f2(j.S.speed)} m/s`)}
for(const[n,cmd,ax,tgt]of[['full right',{roll:1},'x',20],['full left',{roll:-1},'x',-20],['full climb',{pitch:1},'y',25],['full dive',{pitch:-1},'y',-20]]){
 const j=mk();j.run(2);const p0=j.S.position[ax];let at=0,gm=0,bk=0,al=0,pk=0;j.run(1.2,cmd,t=>{gm=Math.max(gm,Math.abs(j.S.g));bk=Math.max(bk,Math.abs(deg(j.S.bank)));al=Math.max(al,Math.abs(deg(j.S.aoa)));pk=Math.max(pk,Math.abs(j.S.omega.z))});at=j.S.position[ax]-p0;
 check(`${n} from level, 1.2 s`,Math.abs(at)>=Math.abs(tgt)&&at*tgt>0,`${f2(at)} m, peak ${f2(gm)} g, bank ${f2(bk)}, alpha ${f2(al)}, roll ${f2(deg(pk))} deg/s`)
 // release: stops quickly, never slides back, never rolls to the far side
 let settle=0,far=0,back=0;const b0=Math.sign(j.S.bank),d=Math.sign(tgt),r0=j.S.position[ax];let top=0;j.run(3,{},t=>{const m=(j.S.position[ax]-r0)*d;top=Math.max(top,m);back=Math.max(back,top-m);if(Math.abs(deg(j.S.bank))>4||Math.abs(j.S.velocity[ax])>2)settle=t;if(ax==='x')far=Math.max(far,-deg(j.S.bank)*b0)});
 check(`  release after ${n}`,settle<.95&&top<9.5&&back<1&&far<8,`stops in ${f2(settle)} s, slides ${f2(top)} m, comes back ${f2(back)} m, far-side bank ${f2(far)} deg`)}
for(const[n,cmd,ax]of[['right',{roll:1},'x'],['up',{pitch:1},'y'],['down',{pitch:-1},'y']]){const j=mk();j.run(2);const p=j.S.position[ax];let t2=0;j.run(.6,cmd,t=>{if(!t2&&Math.abs(j.S.position[ax]-p)>2)t2=t});check(`first 2 m ${n}`,t2>0&&t2<.24,`after ${f2(t2)} s`);
 const k=mk();k.run(2);const q=k.S.position[ax],half={};for(const c in cmd)half[c]=cmd[c]*.5;k.run(.08,half);k.run(1.5);const m=Math.abs(k.S.position[ax]-q);check(`  short tap ${n}`,m>.8&&m<4,`moves ${f2(m)} m and stays`)}
{const j=mk();j.run(2);let mx=0;j.run(1,{roll:1});j.run(.5,{roll:-1},t=>{if(!mx&&j.S.velocity.x<0)mx=t});check('reverses direction',mx&&mx<.32,`after ${f2(mx)} s`)}
{const j=mk();j.env.halfWidth=55;j.run(1);j.S.position.x=50;j.run(3);check('eases off a wall that closes in',Math.abs(j.S.position.x-44)<1,`from 50 to ${f2(j.S.position.x)} m`);const k=mk();k.env.halfWidth=55;k.run(1);k.S.position.x=90;k.run(3);check('  but not when outside the avenue',Math.abs(k.S.position.x-90)<1,`stays at ${f2(k.S.position.x)} m`)}
{const R=1776,c=s=>({x:s*s/(2*R),heading:-Math.atan(s/R)}),j=mk(s=>s<0?{x:0,heading:0}:c(Math.min(s,700)));let b=0;j.run(2.6,{},()=>b=Math.max(b,Math.abs(deg(j.S.bank))));check('tightest bend, hands off',b<38,`banks ${f2(b)} deg by itself`)}
{const j=mk();j.run(1);let a=[];j.run(.25,{roll:1},t=>a.push([deg(j.S.bank),j.S.velocity.x]));check('bank follows the stick at once',a[11][0]>6&&a[29][0]>45,`at 0.1 s bank ${f2(a[11][0])} deg, side speed ${f2(a[11][1])} m/s; at 0.25 s ${f2(a[29][0])} deg, ${f2(a[29][1])} m/s`)}
{const j=mk();j.run(1);let t90=0;j.run(4,{boost:true},t=>{if(!t90&&j.S.speed>300)t90=t});const v=j.S.speed;check('boost',t90>0&&t90<3.05,`300 m/s after ${f2(t90)} s, fuel ${f2(j.S.fuel)}`);
 const k=mk();k.run(1);let vm=0;k.run(3,{boost:true},()=>vm=Math.max(vm,k.S.speed));k.run(6);check('  back to cruise',Math.abs(k.S.speed-230)<12,`peak ${f2(vm)} m/s, ${f2(k.S.speed)} after 6 s`);let r=0;k.S.fuel=0;k.run(9,{},t=>{if(!r&&k.S.fuel>=.999)r=t});check('  fuel refill',Math.abs(r-8)<.2,`${f2(r)} s`)
 const b=mk();b.run(1);let tb=0;b.run(5,{brake:true},t=>{if(!tb&&b.S.speed<180)tb=t});check('brake',tb&&tb<3.5&&Math.abs(b.S.speed-170)<6,`180 m/s after ${f2(tb)} s, holds ${f2(b.S.speed)}`)}
for(const d of[1,-1]){const j=mk();j.run(1);const p={...j.S.position},v={...j.S.velocity};j.F.startBarrel(d);let T=0,rot=0,wm=0;j.run(1.6,{},t=>{rot+=-j.S.omega.z*H;wm=Math.max(wm,Math.abs(j.S.omega.z));if(!T&&!j.S.barrel)T=t});
 check(`barrel ${d}`,T>.8&&T<1.1&&Math.abs(Math.abs(rot)-2*Math.PI)<.25&&Math.abs(j.S.position.y-p.y)<5&&Math.abs(j.S.position.x-p.x)<5,`${f2(T)} s, ${f2(deg(rot))} deg, peak ${f2(deg(wm))} deg/s, dy ${f2(j.S.position.y-p.y)} dx ${f2(j.S.position.x-p.x)}, bank ${f2(deg(j.S.bank))}`)}
for(const assist of[true,false]){const L=assist?ASSIST:DIRECT,r=rng(5),j=mk(straight,200);j.S.assist=assist;let hi=0,lo=0,am=0,nan=false,vlo=1e9,vhi=0,ymax=0,c={},next=0;j.S.position.y=200;
 j.run(300,t=>{if(t>=next){next=t+r.range(.1,1.5);c={pitch:r.pick([-1,0,0,1,r.range(-1,1)]),roll:r.pick([-1,0,1,r.range(-1,1)]),boost:r.chance(.3),brake:r.chance(.15)};if(r.chance(.1))j.F.startBarrel(r.sign())}return c},()=>{const S=j.S;hi=Math.max(hi,S.gRaw);lo=Math.min(lo,S.gRaw);am=Math.max(am,Math.abs(S.aoa));vlo=Math.min(vlo,S.speed);vhi=Math.max(vhi,S.speed);ymax=Math.max(ymax,S.position.y);if(S.diverged||!Number.isFinite(S.position.x+S.omega.x))nan=true;if(S.position.y<30){S.position.y=250;}});
 check(`random input 5 min, ${assist?'assist':'direct'}`,!nan&&hi<=L.gMax+(assist?1:.5)+1e-6&&lo>=L.gMin-1.01&&vhi<420&&vlo>90&&ymax<470,`g ${f2(lo)}..${f2(hi)} (limits ${L.gMin}..${L.gMax}), alpha max ${f2(deg(am))}, V ${f2(vlo)}..${f2(vhi)}, top ${f2(ymax)} m`)}
for(const[n,vl,wl,lim]of[['scrapes and near blasts',.75,4,3],['violent hits, down to 35 % speed',.35,8,9]]){const r=rng(9),res=[];let nan=false;for(let k=0;k<20;k++){const j=mk(straight,200);j.run(1);const S=j.S;S.velocity.x+=r.range(-30,30);S.velocity.y+=r.range(-25,30);S.velocity.z*=r.range(vl,1);S.omega.x+=r.range(-wl,wl)*.6;S.omega.y+=r.range(-wl,wl)*.6;S.omega.z+=r.range(-wl,wl);let T=0;j.run(14,{},t=>{if(Math.abs(deg(S.bank))>12||Math.abs(S.velocity.x)>8||Math.abs(S.velocity.y)>8||S.speed<170)T=t});res.push(T);nan||=!!S.diverged}
 res.sort((a,b)=>a-b);check(`recovers: ${n}`,!nan&&res[19]<lim,`level again after ${f2(res[10])} s median, ${f2(res[19])} s worst of 20`)}
{const c=s=>({x:60*Math.sin(s/900),heading:-Math.atan(60/900*Math.cos(s/900))});for(const[n,A,L]of[['stub',60,900],['tight',90,450]]){const c=s=>({x:A*Math.sin(s/L),heading:-Math.atan(A/L*Math.cos(s/L))}),j=mk(c);let e=0;j.run(60,{},()=>{e=Math.max(e,Math.abs(j.S.position.x-c(-j.S.position.z).x))});check(`follows sinusoid (${n}: ${A} m / ${L} m)`,e<(n==='stub'?12:24),`max error ${f2(e)} m over ${f2(-j.S.position.z/1000)} km`)}}
{const j=mk();j.run(12,{pitch:1});check('ceiling is soft',j.S.position.y<425&&j.S.position.y>380,`full climb for 12 s ends at ${f2(j.S.position.y)} m (ceiling 420)`)}
{const j=mk();j.S.assist=false;j.run(1);let gm=0,b=0;j.run(.5,{roll:1});b=deg(j.S.bank);j.run(1.5,{pitch:1},()=>gm=Math.max(gm,j.S.g));check('direct: roll then pull',gm>7&&gm<=9.6,`bank ${f2(b)} after 0.5 s, ${f2(gm)} g, heading change ${f2(deg(Math.atan2(j.S.velocity.x,-j.S.velocity.z)))} deg`)}
const t0=performance.now(),j=mk();j.run(60,{roll:.3});console.log(`cost ${((performance.now()-t0)/7200*1000).toFixed(1)} us per step`);
console.log(bad?`${bad} FAILED`:'all passed');process.exit(bad?1:0);
