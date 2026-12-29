// node src/core/autoscale.test.mjs   Simulated devices: time = max(display interval, cpu, fixed gpu + pixels * scale^2), rounded up to vsync.
import {createAutoscale} from './autoscale.js';let bad=0;
function run(name,dev,secs,ok){const a=createAutoscale({min:.6});let t=0,ch=0,sum=0,n=0,lo=1;while(t<secs*1000){const d=dev(t/1000),raw=Math.max(d.cpu||4,(d.fix||2)+d.px*a.scale**2),ms=Math.max(d.vs,Math.ceil(raw/d.vs-.02)*d.vs)*(1+Math.sin(t*7)*.02);if(a.frame(ms)!==null)ch++;t+=ms;if(t>secs*500){sum+=ms;n++;lo=Math.min(lo,a.scale)}}
  const r={scale:+a.scale.toFixed(2),lowest2ndHalf:+lo.toFixed(2),ms:+(sum/n).toFixed(1),changes:ch},g=ok(r);if(!g)bad++;console.log(g?'ok  ':'FAIL',name.padEnd(44),JSON.stringify(r))}
run('fast phone, 60 Hz',()=>({vs:16.7,px:8}),60,r=>r.scale===1&&r.changes===0);
run('fast phone in Low Power Mode, 30 fps cap',()=>({vs:33.3,px:9}),60,r=>r.scale===1&&r.changes<=6);
run('CPU-bound at 28 ms',()=>({vs:16.7,cpu:28,px:6}),60,r=>r.scale===1);
run('GPU a bit slow (22 ms at full)',()=>({vs:16.7,px:20}),90,r=>r.scale>.7&&r.scale<1&&r.ms<19);
run('slow GPU (40 ms at full)',()=>({vs:16.7,px:38}),60,r=>r.scale<=.68&&r.ms<22);
run('Low Power Mode switched off after 20 s',t=>({vs:t<20?33.3:16.7,px:9}),60,r=>r.scale===1&&r.ms<18);
run('gets hot at 20 s, cools at 60 s',t=>({vs:16.7,px:t>20&&t<60?24:9}),150,r=>r.scale===1&&r.ms<18);
run('120 Hz display',()=>({vs:8.3,px:9}),60,r=>r.scale===1&&r.changes===0);
console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0);
