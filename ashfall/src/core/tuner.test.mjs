// node src/core/tuner.test.mjs: simulated phones
import {createTuner,KNOBS} from './tuner.js';let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,x)};
function phone(base,cost,{noise=1.5,vsync=false,saved=null}={}){const cut={},out=[];const T=createTuner(cut,{saved,done:r=>out.push(r)});let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;let debt=0;const ms=()=>{let m=base+(rnd()-.5)*2*noise;for(const k in cost)if(cut[k])m-=cost[k];if(cut.pace)return 33.4;if(vsync){debt+=m;const v=Math.max(1,Math.ceil(debt/16.67-.0001));debt=Math.max(0,debt-v*16.67);return v*16.67}return Math.max(16.7,m)};let n=0,seen=0;while(!out.length&&n++<4000){if(T.frame(ms(),true,true))seen++}return{r:out[0],n:seen,cut}}
let p=phone(44,{crowd:14,msaa:10,shadow:6,ao:1,smoke:2});ok('a slow phone ends near 60',p.r.got<19||p.r.pace,JSON.stringify(p.r));ok('measuring takes under 25 s',p.n*44<25e3,(p.n*.044).toFixed(0)+' s');
p=phone(22,{msaa:7,crowd:6,refl:.2});ok('one culprit: only that goes',p.r.off.join()==='msaa',JSON.stringify(p.r));
p=phone(30,{sharp:.3});ok('nothing helps: an even 30',p.r.pace&&p.r.off.length<2,JSON.stringify(p.r));
p=phone(44,{crowd:12,msaa:9,rays:8},{vsync:true});ok('works with frame times in steps of 16.7',p.r.got<19,JSON.stringify(p.r));
{const cut={},T=createTuner(cut);for(let i=0;i<500;i++)T.frame(16.7,false,true);ok('a fast phone is never touched',!T.busy&&!T.result)}
{const cut={};createTuner(cut,{saved:{off:['rays'],pace:false}});ok('a saved result is used at once',cut.rays===true&&cut.ao===false)}
process.exit(bad?1:0);
