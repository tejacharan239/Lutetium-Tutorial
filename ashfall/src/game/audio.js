// All sound is synthesised with Web Audio: jet roar, wind, afterburner, gun, explosions, warnings.
import {clamp} from '../core/rng.js';
import {createMusic} from './music.js';
export function createAudio(ctx){let ac,out,noise,eng,music=null,A={muted:localStorage.ashMute==='1'};
  const S=()=>ctx.jet.state;
  function init(){const C=window.AudioContext||window.webkitAudioContext;if(ac||!C)return;ac=new C();const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=5;out=ac.createGain();out.gain.value=A.muted?0:.8;out.connect(comp).connect(ac.destination);
    noise=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);const d=noise.getChannelData(0);let b=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;b=(b+.04*w)/1.04;d[i]=w*.35+b*3}
    const loop=(type,f,q)=>{const s=ac.createBufferSource();s.buffer=noise;s.loop=true;const fl=ac.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;const g=ac.createGain();g.gain.value=0;s.connect(fl).connect(g).connect(out);s.start(0,Math.random()*2);return{s,fl,g}};
    const tone=(f,t)=>{const o=ac.createOscillator();o.type=t;o.frequency.value=f;const g=ac.createGain();g.gain.value=0;o.connect(g).connect(out);o.start();return{o,g}};
    eng={roar:loop('lowpass',420,.6),burn:loop('lowpass',130,1.4),wind:loop('bandpass',1500,.5),whine:tone(2100,'sine'),fire:loop('bandpass',300,.4),rain:loop('highpass',2600,.3),hiss:loop('bandpass',900,.4),rumble:loop('lowpass',70,1.2),warn:tone(1150,'square')};music=createMusic(ctx,ac,out);music.on=localStorage.ashMusic!=='0'}
  const set=(p,v,t=.08)=>p.setTargetAtTime(v,ac.currentTime,t);
  function burst({f0=800,f1=60,t=1,v=.5,type='lowpass',q=.7,pan=0,delay=0}){if(!ac||A.muted)return;const n=ac.currentTime+delay,s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain(),p=ac.createStereoPanner?.();s.buffer=noise;fl.type=type;fl.Q.value=q;fl.frequency.setValueAtTime(f0,n);fl.frequency.exponentialRampToValueAtTime(f1,n+t);g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(v,n+.012);g.gain.exponentialRampToValueAtTime(.0001,n+t);s.connect(fl).connect(g);if(p){p.pan.value=clamp(pan,-1,1);g.connect(p).connect(out)}else g.connect(out);s.start(n,Math.random()*2,t+.05)}
  function beep(f,t,v,f1=f){if(!ac||A.muted)return;const n=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(f,n);o.frequency.exponentialRampToValueAtTime(f1,n+t);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.0001,n+t);o.connect(g).connect(out);o.start();o.stop(n+t)}
  const rel=p=>{if(!p)return{d:200,pan:0,delay:.3};const j=S().position,d=j.distanceTo(p);return{d,pan:(p.x-j.x)/Math.max(30,d),delay:Math.min(1.5,d/343)}};
  const E=ctx.events;
  E.on('explosion',e=>{const r=rel(e.pos),v=clamp((e.size||10)/14,.2,1.2)/(1+r.d/160);burst({f0:900/(1+r.d/300),f1:28,t:1.4+v,v:Math.max(.02,v),pan:r.pan,delay:r.delay});burst({f0:2600,f1:300,t:.25,v:v*.4,type:'bandpass',pan:r.pan,delay:r.delay})});
  E.on('crash',()=>{burst({f0:1600,f1:24,t:3.4,v:1.2});burst({f0:4200,f1:500,t:.8,v:.5,type:'bandpass',q:2})});
  E.on('nearMiss',e=>{const r=rel(e.pos);burst({f0:2400,f1:240,t:.5,v:.5,type:'bandpass',q:1.2,pan:r.pan})});
  E.on('scrape',()=>{burst({f0:3400,f1:900,t:.35,v:.5,type:'bandpass',q:5});burst({f0:300,f1:50,t:.4,v:.6})});
  E.on('barrel',()=>burst({f0:500,f1:1700,t:.8,v:.25,type:'bandpass',q:1}));
  E.on('flipStart',()=>{burst({f0:320,f1:1500,t:1.5,v:.4,type:'bandpass',q:.9});burst({f0:1900,f1:420,t:1.6,v:.22,type:'bandpass',q:1.1,delay:1.4})});
  E.on('reload',e=>{if(e.kind==='missile')beep(300,.09,.04,520)});
  E.on('missileLaunch',e=>{const r=e.owner==='player'?{pan:0,delay:0,d:0}:rel(e.pos);burst({f0:3000,f1:180,t:1.6,v:.55/(1+r.d/500),type:'bandpass',pan:r.pan,delay:r.delay})});
  E.on('flare',()=>{for(let i=0;i<4;i++)burst({f0:900,f1:200,t:.12,v:.3,delay:i*.09})});
  E.on('collapse',e=>{const r=rel(e?.pos);burst({f0:240,f1:30,t:3.5,v:.8/(1+r.d/300),pan:r.pan,delay:r.delay})});
  E.on('toast',e=>{if(e.pts)beep(640,.12,.07,980);if(e.big){beep(520,.14,.06,520);setTimeout(()=>beep(780,.22,.06,780),130)}});
  E.on('lightning',e=>{const d=e.dist||2000,dl=Math.min(6,d/343),v=clamp(1.5-d/3200,.15,1.1);burst({f0:d<1400?2600:500,f1:30,t:2.4,v:v*.8,delay:dl,pan:Math.sin(e.az||0)*.7});burst({f0:160,f1:24,t:5,v:v*.6,delay:dl+.35});burst({f0:220,f1:26,t:3,v:v*.35,delay:dl+1.5})});
  E.on('touchdown',()=>{for(const p of[-.5,.5])burst({f0:2400,f1:500,t:.4,v:.45,type:'bandpass',q:4,pan:p});burst({f0:200,f1:40,t:.5,v:.6})});
  E.on('gear',()=>{burst({f0:500,f1:300,t:1.6,v:.12,type:'bandpass',q:6});burst({f0:240,f1:60,t:.18,v:.4,delay:1.7})});
  E.on('footstep',e=>burst({f0:700+Math.random()*300,f1:120,t:.07,v:.07+.03*e.v,type:'bandpass',q:1.2,pan:(Math.random()-.5)*.3}));E.on('canopy',()=>{burst({f0:420,f1:90,t:.25,v:.5});burst({f0:2600,f1:500,t:.5,v:.12,type:'bandpass',q:2,delay:.05})});
  E.on('ping',e=>beep(520+700*e.v,.07,.03+.03*e.v,520+700*e.v));
  E.on('hit',()=>beep(1900,.045,.05,1500));
  E.on('targetDestroyed',()=>beep(420,.2,.06,840));
  // ---- fighters: rounds that strike your own jet, their gun heard from a distance, the roar of one passing close by
  const clank=p=>{burst({f0:5200,f1:1500,t:.09,v:.5,type:'bandpass',q:5,pan:p});burst({f0:420,f1:70,t:.16,v:.7,pan:p})};let clankT=0,theirT=0,brT=0;
  E.on('jetHit',e=>{if(e.kind!=='gun'||clankT>0)return;clankT=.06;clank(rel(e.pos).pan)});
  E.on('banditHit',e=>{if(e.b.side!=='friend'&&e.by==='player')burst({f0:3000,f1:900,t:.07,v:.16,type:'bandpass',q:4,pan:rel(e.b.position).pan})});
  E.on('banditFire',e=>{if(e.what!=='gun'||theirT>0)return;const r=rel(e.b.position);if(r.d>1800)return;theirT=.12;for(let i=0;i<3;i++)burst({f0:900,f1:110,t:.07,v:.32/(1+r.d/350),pan:r.pan,delay:r.delay*.4+i*.045})});
  E.on('break',()=>{beep(900,.09,.07,900);setTimeout(()=>beep(900,.12,.07,900),120)});
  E.on('banditDown',e=>{if(e.b.side!=='friend')beep(420,.24,.07,960)});
  E.on('fightOn',()=>{beep(520,.1,.08,520);setTimeout(()=>beep(1040,.3,.08,1040),140)});
  function passing(dt){const j=S();for(const b of ctx.rules.bandits?.pool||[]){if(!b.alive){b.passT=0;continue}if((b.passT=(b.passT||0)-dt)>0)continue;const dx=b.position.x-j.position.x,dy=b.position.y-j.position.y,dz=b.position.z-j.position.z,vx=b.velocity.x-j.velocity.x,vy=b.velocity.y-j.velocity.y,vz=b.velocity.z-j.velocity.z,v2=vx*vx+vy*vy+vz*vz;if(v2<14000)continue;const t=-(dx*vx+dy*vy+dz*vz)/v2;if(t<0||t>.35)continue;const d=Math.hypot(dx+vx*t,dy+vy*t,dz+vz*t);if(d>260)continue;b.passT=4;const v=1.1/(1+d/90),pan=clamp((dx+vx*t)/60,-.8,.8);
      burst({f0:2600,f1:260,t:.9,v:v*.8,type:'bandpass',q:.8,pan,delay:Math.max(0,t-.08)});burst({f0:700,f1:45,t:2.2,v,pan,delay:t})}} // the pitch falls as it goes by
  let gunT=0,warnT=0;
  A.tap=()=>beep(1500,.04,.045,850);
  A.unlock=()=>{init();ac?.resume();music?.arm()};A.music=v=>{localStorage.ashMusic=v?'1':'0';if(music)music.on=v};
  // radio: a click and a breath of static when somebody starts to talk
  E.on('radio',()=>{burst({f0:2600,f1:1900,t:.09,v:.16,type:'bandpass',q:3});beep(1650,.05,.03,1650);burst({f0:3200,f1:2400,t:.35,v:.035,type:'bandpass',q:1.5,delay:.08})});
  A.toggle=()=>{A.muted=!A.muted;localStorage.ashMute=A.muted?'1':'0';if(ac)set(out.gain,A.muted?0:.8,.03)};
  A.update=dt=>{if(!ac)return;music?.update(dt);const s=S(),on=ctx.mode==='fly'&&s.alive,home=ctx.mode==='home',v=clamp(s.speed/300),k=on?1:home?.3:0,low=clamp(1-s.position.y/90);
    set(eng.roar.g.gain,k*(.22+.2*s.throttle+.12*s.boost));set(eng.roar.fl.frequency,260+420*s.throttle+500*s.boost);set(eng.burn.g.gain,k*(.12+.75*s.boost));set(eng.wind.g.gain,k*(.05+.16*v*v+.1*low+.02*Math.abs(s.g-1)));set(eng.wind.fl.frequency,700+1700*v);
    const g=s.onGround?1:0,wx=ctx.weather,air=clamp(s.speed/120);set(eng.whine.g.gain,k*(.012+.02*g*(1-air)));set(eng.rain.g.gain,ctx.mode==='pause'?0:wx.rain*(.05+.07*air));set(eng.hiss.g.gain,ctx.mode==='pause'?0:wx.rain*.05*(1-air)+.015*wx.wind/10);set(eng.rumble.g.gain,on&&g?clamp(s.speed/70)*.5:0);set(eng.whine.o.frequency,1700+900*s.throttle+300*s.boost);set(eng.fire.g.gain,ctx.mode==='pause'?0:.05);
    gunT-=dt;if(ctx.rules.firing&&on&&gunT<=0){gunT=.05;burst({f0:1500,f1:130,t:.075,v:.5})}
    clankT-=dt;theirT-=dt;if(on)passing(dt);warnT+=dt;const w=ctx.rules.warn||0;set(eng.warn.g.gain,on&&w>0&&(warnT*(4+w*9))%1<.5?.035:0,.004)};
  A.silence=()=>{if(ac)for(const k in eng)set(eng[k].g.gain,0,.05)};E.on('mode',m=>{if(m.mode==='pause')A.silence()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)ac?.suspend();else ac?.resume()});
  return A}
