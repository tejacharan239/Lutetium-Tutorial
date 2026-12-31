// node src/core/quality.test.mjs   Which tier a device gets, and how many pixels it draws.
import {tier,guess,isTouch,TIERS,renderRatio,outputRatio} from './quality.js';let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
const IP='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15',MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',WIN='Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const G=(ua,w,h,o={})=>{const d={coarse:/iPhone|Android/.test(ua),points:0,...o,ua};return guess({touch:isTouch(d),ua,w,h,gpu:()=>o.gpu||''})};
ok('new iPhone starts on medium',['402x874','440x956','420x912'].every(s=>G(IP,...s.split('x').map(Number))==='medium')&&G(IP,874,402)==='medium');
ok('older iPhone starts on low',G(IP,390,844)==='low'&&G(IP,375,667)==='low');
ok('iPad counts as touch and starts on low',isTouch({ua:MAC,points:5})&&G(MAC,1024,1366,{points:5})==='low');
ok('a Mac and a PC with a touch screen do not',!isTouch({ua:MAC,points:0})&&!isTouch({ua:WIN,points:10}));
ok('desktop goes by its graphics card',G(WIN,1920,1080,{gpu:'ANGLE (NVIDIA GeForce RTX 3060)'})==='high'&&G(WIN,1920,1080,{gpu:'Intel UHD 620'})==='medium'&&G(WIN,1920,1080,{gpu:'llvmpipe'})==='low');
ok('desktop tiers are untouched',Object.keys(TIERS).every(n=>{const t=tier(n,false);return!t.tile&&t.minPixels===TIERS[n].minPixels&&t.shadow===TIERS[n].shadow&&!t.shaft&&!t.smoke}));
ok('unknown names give nothing',tier('nonsense',true)===undefined);
// pixels actually drawn, in millions
const mp=(n,touch,w,h,d)=>{const r=renderRatio(tier(n,touch),w,h,d);return{r:+r.toFixed(2),out:+outputRatio(r,w,h,d).toFixed(2),mp:+(w*h*r*r/1e6).toFixed(2)}};
for(const[name,w,h,d,lo,hi]of[['iPhone 402x874',402,874,3,1.2,1.4],['iPhone 440x956',440,956,3,1.2,1.4],['iPad 820x1180',820,1180,2,1.1,1.4],['iPad Pro 1024x1366',1024,1366,2,1.2,1.75]]){const a=mp('high',true,w,h,d);ok(name+' HIGH',a.mp>=lo&&a.mp<=hi&&a.out>=a.r,JSON.stringify(a))}
{const a=mp('high',false,1920,1080,1);ok('1080p monitor HIGH stays native',a.r===1,JSON.stringify(a))}
ok('tiers grow in order on a phone',['low','medium','high','ultra'].map(n=>mp(n,true,402,874,3).mp).every((m,i,a)=>!i||m>a[i-1]));
console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0);
