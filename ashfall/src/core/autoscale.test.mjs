// node src/core/autoscale.test.mjs   Simulated devices: work = max(cpu, fixed gpu + pixels * scale^2) ms per frame, shown on a display that refreshes every vs ms.
// 'queue': frames may wait in line, so 19 ms of work is mostly 16.7 ms with a late frame now and then (Safari); otherwise every frame is rounded up to a refresh.
import {createAutoscale} from './autoscale.js';let bad=0;
function run(name,dev,secs,ok,opt={}){for(const queue of opt.both===false?[true]:[false,true]){const a=createAutoscale({min:.6,...opt});let t=0,ch=0,sum=0,n=0,lo=1,acc=0,late=null,sixty=null;const log=[];
  while(t<secs*1000){const d=dev(t/1000),raw=Math.max(d.cpu||4,(d.fix||2)+d.px*a.scale**2);let k;if(queue){acc=Math.max(0,acc+raw/d.vs);k=Math.max(1,Math.floor(acc));acc=Math.max(0,Math.min(2,acc-k))}else k=Math.max(1,Math.ceil(raw/d.vs-.02));
    const ms=k*d.vs*(1+Math.sin(t*7)*.02)+(opt.hitch&&n%40===0?35:0);if(a.frame(ms)!==null){ch++;log.push([+(t/1000).toFixed(1),+a.scale.toFixed(2)])}t+=ms;n++;
    if(opt.from!==undefined&&t>opt.from*1000&&sixty===null&&raw<=d.vs*1.06)sixty=t/1000-opt.from;if(t>secs*500){sum+=ms;late=(late||0)+1;lo=Math.min(lo,a.scale)}}
  const r={scale:+a.scale.toFixed(2),lowest2ndHalf:+lo.toFixed(2),ms:+(sum/late).toFixed(1),changes:ch,level:a.level,slow:a.slow,...(opt.from!==undefined&&{fixedAfter:sixty===null?null:+sixty.toFixed(1)})},g=ok(r);if(!g){bad++;console.log(JSON.stringify(log))}console.log(g?'ok  ':'FAIL',(name+(queue?', queue':'')).padEnd(56),JSON.stringify(r))}}
run('fast phone, 60 Hz',()=>({vs:16.7,px:8}),60,r=>r.scale===1&&r.changes===0&&r.level===0);
run('fast phone, a hitch every 40 frames',()=>({vs:16.7,px:8}),60,r=>r.scale===1&&r.changes===0,{hitch:true});
run('fast phone in Low Power Mode, 30 fps cap',()=>({vs:33.3,px:9}),120,r=>r.scale===1&&r.lowest2ndHalf===1&&r.changes<=3&&r.level===0);
run('Low Power Mode from 30 s to 60 s',t=>({vs:t>30&&t<60?33.3:16.7,px:9}),90,r=>r.scale===1&&r.lowest2ndHalf===1&&r.changes<=4);
run('hot phone in Low Power Mode (45 ms at full)',()=>({vs:33.3,px:43}),90,r=>r.scale<.9&&r.scale>.6&&r.ms<38,{both:false});
run('CPU-bound at 28 ms',()=>({vs:16.7,cpu:28,px:6}),60,r=>r.scale===1);
run('GPU a little slow (19 ms at full)',()=>({vs:16.7,px:17}),90,r=>r.scale>.8&&r.scale<1&&r.ms<17.4);
run('GPU a bit slow (22 ms at full)',()=>({vs:16.7,px:20}),90,r=>r.scale>.7&&r.scale<1&&r.ms<18);
run('slow GPU (40 ms at full)',()=>({vs:16.7,px:38}),60,r=>r.scale<=.68&&r.ms<22);
run('hopeless GPU (120 ms at full)',()=>({vs:16.7,px:118}),60,r=>r.slow>8&&r.level===2,{both:false});
run('Low Power Mode switched off after 20 s',t=>({vs:t<20?33.3:16.7,px:9}),60,r=>r.scale===1&&r.ms<18);
run('gets hot at 20 s, cools at 60 s',t=>({vs:16.7,px:t>20&&t<60?24:9}),150,r=>r.scale===1&&r.ms<18&&r.fixedAfter<2.5,{from:20.1});
run('flies into smoke at 20 s (12 to 32 ms), out at 26 s',t=>({vs:16.7,px:t>20&&t<26?30:10}),60,r=>r.scale===1&&r.fixedAfter<2.2,{from:20.1});
run('slowly hotter for ten minutes, 12 to 30 ms',t=>({vs:16.7,px:10+18*Math.min(1,t/600)}),700,r=>r.ms<18.6&&r.scale>.6&&r.scale<.85&&r.changes<60);
run('CPU-bound first, then smoke on top',t=>({vs:16.7,cpu:t<30?21:8,px:t>30?40:6}),60,r=>r.scale<.7&&r.fixedAfter<3,{from:30.1,both:false});
run('starts at the size of the last flight',()=>({vs:16.7,px:20}),20,r=>r.changes<=7&&r.ms<18.1,{start:.82});
run('120 Hz display',()=>({vs:8.3,px:9}),60,r=>r.scale===1&&r.changes===0);
run('120 Hz display, 14 ms of work',()=>({vs:8.3,px:12}),60,r=>r.scale===1&&r.changes===0,{both:false});
run('50 Hz monitor',()=>({vs:20,px:8}),120,r=>r.scale===1&&r.lowest2ndHalf===1&&r.changes<=3);
console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0);
