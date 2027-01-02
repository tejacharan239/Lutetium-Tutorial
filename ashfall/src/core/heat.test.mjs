// node src/core/heat.test.mjs
import {createHeat} from './heat.js';let bad=0;const ok=(n,c)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n)},run=(h,k,ms,cpu)=>{let r;for(let i=0;i<k;i++)r=h.frame(ms+(i%3-1)*.6,cpu);return r};
let h=createHeat();ok('cool phone: 60',!run(h,1500,17,3.5));ok('hot phone: even 30 within 20 s',run(h,600,30,6.5));ok('stays there while hot',run(h,1500,33.4,6.4));ok('back to 60 when cool',!run(h,2400,33.4,3.6));
h=createHeat();run(h,900,17,3.5);ok('a heavy scene on a cool phone is not heat',!run(h,900,26,3.8));h=createHeat();ok('never seen cool: no guess',!run(h,2000,30,6));process.exit(bad?1:0);
