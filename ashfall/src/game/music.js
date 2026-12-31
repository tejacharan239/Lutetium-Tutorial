// The score. Calm and patrol music are played live by a few oscillators in D minor, so they never repeat exactly and cost no download; the fight has a recorded track.
// What is heard follows what happens: title, flying, danger, victory, loss. Quiet by design: the jet and the radio come first.
import COMBAT from '../../audio/combat.mp3';
const N=m=>440*2**((m-69)/12),CH=[[50,57,62,65],[46,53,58,62],[41,53,57,60],[48,55,60,64],[50,57,62,65],[43,50,58,62],[46,53,57,62],[45,52,57,61]],MEL=[[74,0],[77,2],[76,0],[72,2],[69,0],[70,2],[74,0],[73,2]];
export function createMusic(ctx,ac,out){const g=v=>{const n=ac.createGain();n.gain.value=v;return n},master=g(.9),duck=g(1);master.connect(duck).connect(out);
  // a small hall
  const len=Math.floor(ac.sampleRate*3.2),ir=ac.createBuffer(2,len,ac.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);let l=0;for(let i=0;i<len;i++){l+=((Math.random()*2-1)-l)*(.55-.45*i/len);d[i]=l*Math.pow(1-i/len,2.6)}}const hall=ac.createConvolver();hall.buffer=ir;const wet=g(.55);hall.connect(wet).connect(master);
  const calm=g(0),move=g(0),fight=g(0);for(const n of[calm,move]){n.connect(master);n.connect(hall)}fight.connect(master);
  const el=new Audio();el.loop=true;el.preload='auto';let ready=false;try{el.src=URL.createObjectURL(new Blob([COMBAT],{type:'audio/mpeg'}));ac.createMediaElementSource(el).connect(fight);ready=true}catch{}
  function voice(f,t,d,v,to,{type='sawtooth',cut=700,att=1.6,rel=2.2,det=6}={}){const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(cut*.5,t);lp.frequency.linearRampToValueAtTime(cut,t+att);lp.Q.value=.4;const e=ac.createGain();e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+att);e.gain.setValueAtTime(v,Math.max(t+att,t+d-.1));e.gain.linearRampToValueAtTime(0,t+d+rel);lp.connect(e).connect(to);
    for(const c of det?[-det,det]:[0]){const o=ac.createOscillator();o.type=type;o.frequency.value=f;o.detune.value=c;o.connect(lp);o.start(t);o.stop(t+d+rel+.05)}}
  const bell=(m,t,v,to)=>{for(const[k,a,r]of[[1,1,2.6],[2,.32,1.4],[3.01,.10,.7]]){const o=ac.createOscillator(),e=ac.createGain();o.frequency.value=N(m)*k;e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v*a,t+.012);e.gain.exponentialRampToValueAtTime(.0001,t+r);o.connect(e).connect(to);o.start(t);o.stop(t+r+.05)}};
  const thump=(t,v,to)=>{const o=ac.createOscillator(),e=ac.createGain();o.frequency.setValueAtTime(92,t);o.frequency.exponentialRampToValueAtTime(38,t+.22);e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(.0001,t+.42);o.connect(e).connect(to);o.start(t);o.stop(t+.45)};
  const BAR=4.8;let next=0,bar=0,hot=0,mode='',level=-1;
  function write(t){const C=CH[bar%8],L=calm.gain.value>.01||level===0,P=move.gain.value>.01||level===1;
    if(L){voice(N(C[0]-12),t,BAR,.055,calm,{type:'triangle',cut:300,det:3});for(const m of C.slice(1))voice(N(m),t,BAR,.018,calm,{cut:620});const[m,w]=MEL[bar%8];if(bar%2===0||Math.random()<.5)voice(N(m-12),t+w*.6+.3,2.6,.020,calm,{cut:1100,att:.5,rel:1.8,det:4});if(bar%4!==3)bell(C[1+bar%3]+12,t+1.2+(bar%3)*.6,.030,calm)}
    if(P){voice(N(C[0]-12),t,BAR,.040,move,{type:'triangle',cut:260,det:3});for(const m of C.slice(1))voice(N(m),t,BAR,.011,move,{cut:560});for(let i=0;i<16;i++){const m=[0,0,12,0,7,0,12,7][i%8]+C[0]-(C[0]>47?12:0);voice(N(m),t+i*BAR/16,.09,.030*(i%4?.75:1),move,{cut:480+240*Math.sin(bar*.7+i*.4),att:.012,rel:.11,det:5})}for(const b of[0,1.5,2,3.25])thump(t+b*BAR/4,.075,move)}
    bar++}
  const set=(n,v,s)=>n.gain.setTargetAtTime(v,ac.currentTime,s);
  const M={armed:false,on:true,
    /** Inside a tap: phones only let a page start sound then. */arm(){M.armed=true;if(ready&&el.paused)el.play().then(()=>{if(level!==2)el.pause()}).catch(()=>{})},
    danger(){const R=ctx.rules;if(ctx.mode!=='fly'||R.missions.decided)return false;if(R.warn>.1||R.foes>0&&!R.hold)return true;const p=ctx.jet.state.position;for(const d of R.drones.pool)if(d.alive&&d.position.distanceToSquared(p)<3.2e6&&!d.calm)return true;return false},
    update(dt){if(M.danger())hot=7;else hot-=dt;const L=!M.on?-1:ctx.mode==='home'||ctx.mode==='pause'?0:ctx.mode==='dead'?0:hot>0?2:ctx.jet.state.onGround?0:1;
      if(L!==level){level=L;set(calm,L===0?1:0,1.1);set(move,L===1?.95:0,1.1);set(fight,L===2?.42:0,L===2?.35:1.3);if(ready){if(L===2){if(el.paused)el.play().catch(()=>{})}else setTimeout(()=>{if(level!==2)el.pause()},4500)}}
      if(M.on&&ac.state==='running'){if(next<ac.currentTime)next=ac.currentTime+.08;while(next<ac.currentTime+.9){write(next);next+=BAR}}
      const say=ctx.rules.missions.radio&&ctx.mode==='fly';duck.gain.setTargetAtTime(say?.62:ctx.mode==='pause'?.7:1,ac.currentTime,.25)},
    victory(){if(!M.on)return;const t=ac.currentTime+.05;hot=0;for(const[i,m]of[50,57,62,66,69,74].entries()){voice(N(m),t+i*.05,2.6,.034,master,{cut:1700,att:.05,rel:2.4,det:7});voice(N(m),t+i*.05,2.6,.02,hall,{cut:1500,att:.05,rel:2,det:7})}thump(t,.4,master);bell(86,t+.35,.05,hall)}};
  ctx.events.on('mission',e=>{if(e.state==='done')M.victory()});
  return M}
