// Sound. Engine, gun, missiles, explosions, thunder, wind, rain, metal and steps are recordings (samples.js); cockpit warnings and menu clicks are tones, as in a real cockpit.
// What is far away arrives late, duller and quieter; a jet that passes the camera falls in pitch.
import {clamp} from '../core/rng.js';
import {createMusic} from './music.js';
import {createSamples} from './samples.js';
export function createAudio(ctx){let ac,out,noise,eng,snd=null,music=null,A={muted:localStorage.ashMute==='1'};
  const S=()=>ctx.jet.state;
  function init(){const C=window.AudioContext||window.webkitAudioContext;if(ac||!C)return;ac=new C();const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=5;out=ac.createGain();out.gain.value=A.muted?0:.8;const top=ac.createGain(),lim=ac.createDynamicsCompressor();top.gain.value=.62;lim.threshold.value=-7;lim.knee.value=3;lim.ratio.value=20;lim.attack.value=.001;lim.release.value=.12;out.connect(comp).connect(top).connect(lim).connect(ac.destination); // a limiter at the end: a fight never distorts
    
    noise=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);const d=noise.getChannelData(0);let b=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;b=(b+.04*w)/1.04;d[i]=w*.35+b*3}
    const tone=(f,t)=>{const o=ac.createOscillator();o.type=t;o.frequency.value=f;const g=ac.createGain();g.gain.value=0;o.connect(g).connect(out);o.start();return{o,g}};
    snd=createSamples(ac,out);eng={engine:snd.loop('engine',.55),burner:snd.loop('burner',.5),turbine:snd.loop('turbine'),wind:snd.loop('wind',.7),rain:snd.loop('rain',.6),gun:snd.loop('gun'),roll:snd.loop('burner')};warn=tone(1150,'square');music=createMusic(ctx,ac,out);music.on=localStorage.ashMusic!=='0'}
  const set=(p,v,t=.08)=>p.setTargetAtTime(v,ac.currentTime,t);
  function burst({f0=800,f1=60,t=1,v=.5,type='lowpass',q=.7,pan=0,delay=0}){if(!ac||A.muted)return;const n=ac.currentTime+delay,s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain(),p=ac.createStereoPanner?.();s.buffer=noise;fl.type=type;fl.Q.value=q;fl.frequency.setValueAtTime(f0,n);fl.frequency.exponentialRampToValueAtTime(f1,n+t);g.gain.setValueAtTime(.0001,n);g.gain.exponentialRampToValueAtTime(v,n+.012);g.gain.exponentialRampToValueAtTime(.0001,n+t);s.connect(fl).connect(g);if(p){p.pan.value=clamp(pan,-1,1);g.connect(p).connect(out)}else g.connect(out);s.start(n,Math.random()*2,t+.05)}
  function beep(f,t,v,f1=f){if(!ac||A.muted)return;const n=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(f,n);o.frequency.exponentialRampToValueAtTime(f1,n+t);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.0001,n+t);o.connect(g).connect(out);o.start();o.stop(n+t)}
  const rel=p=>{if(!p)return{d:200,pan:0,delay:.3};const j=S().position,d=j.distanceTo(p),e=ctx.camera.matrixWorld.elements;return{d,pan:clamp(((p.x-j.x)*e[0]+(p.y-j.y)*e[1]+(p.z-j.z)*e[2])/Math.max(40,d)*.8,-.8,.8),delay:Math.min(3,d/343)}};
  const E=ctx.events,rnd=(a,b)=>a+Math.random()*(b-a),air=d=>260+17000*Math.exp(-d/650),shot=(k,o)=>snd&&!A.muted?snd.play(k,o):null; // air takes the highs first
  let lastBang=-9;
  /** An explosion of a size in metres, heard from where it was: late, dull and small from far away. */
  function bang(pos,size,gain=1){if(!snd)return;const r=rel(pos),n=ac.currentTime,k=clamp(size/16,.25,1.7);let v=gain*k*1.15/(1+Math.pow(r.d/330,1.25));if(n-lastBang<.07)v*=.55;lastBang=n;if(v<.012)return;const rate=rnd(.88,1.12)*(1.12-.14*k);
    if(r.d<1100)shot(Math.random()<.5?'blast1':'blast2',{v:Math.min(1.25,v),rate,pan:r.pan,delay:r.delay*.6,lp:air(r.d)});if(r.d>500)shot('far',{v:Math.min(.9,v*1.6),rate:rnd(.85,1.1),pan:r.pan,delay:r.delay*.6})}
  E.on("explosion",e=>bang(e.pos,e.size||10));
  E.on('crash',()=>{shot('blast1',{v:1.25,rate:.8});shot('blast2',{v:1,rate:.62,delay:.12});shot('slam',{v:1,rate:.7});shot('metal',{v:.8,rate:.6,delay:.05})});
  E.on('nearMiss',e=>{const r=rel(e.pos);shot('wind',{v:.9,rate:1.7,to:.8,from:1.2,dur:.55,pan:r.pan,fade:.3})});
  E.on('scrape',()=>{shot('slam',{v:.9,rate:rnd(.8,1.1)});shot('metal',{v:.9,rate:rnd(.7,1)})});
  E.on('barrel',()=>shot('wind',{v:.7,rate:1.2,to:1.7,from:2,dur:.9,fade:.5}));
  E.on('flipStart',()=>{shot('wind',{v:.9,rate:1,to:1.9,from:3,dur:2.2,fade:.9});shot('wind',{v:.6,rate:1.7,to:.9,from:1,dur:2,delay:1.3,fade:1})});
  E.on('reload',e=>{if(e.kind==='missile')shot('slam',{v:.16,rate:1.9})});
  E.on('missileLaunch',e=>{if(e.owner==='player'){shot('missile',{v:1.05,rate:rnd(.95,1.06),pan:rnd(-.25,.25)});return}const r=rel(e.pos);shot('missile',{v:1/(1+r.d/420),rate:rnd(.85,.95),pan:r.pan,delay:r.delay*.5,lp:air(r.d)})});
  E.on('flare',()=>{for(let i=0;i<5;i++)shot('flare',{v:rnd(.35,.6),rate:rnd(.85,1.25),delay:i*.075,pan:rnd(-.5,.5)})});
  E.on('collapse',e=>{const r=rel(e?.pos);shot('blast2',{v:1.1/(1+r.d/500),rate:.55,pan:r.pan,delay:r.delay*.5,lp:air(r.d)});shot('blast1',{v:.7/(1+r.d/500),rate:.5,pan:r.pan,delay:r.delay*.5+.9,lp:air(r.d)})});
  E.on('sonic',()=>shot('sonic',{v:1.1}));
  E.on('boost',e=>{if(e.on){shot('far',{v:.7,rate:1.5});shot('missile',{v:.32,rate:.7,from:.03,dur:.9,fade:.6,lp:3800})}});
  E.on('toast',e=>{if(e.pts)beep(640,.12,.07,980);if(e.big){beep(520,.14,.06,520);setTimeout(()=>beep(780,.22,.06,780),130)}});
  E.on('lightning',e=>{const d=e.dist||2000,v=clamp(1.5-d/3200,.15,1.1),o={v,delay:Math.min(6,d/343),pan:Math.sin(e.az||0)*.7,rate:rnd(.85,1.1),lp:air(d*.6)};shot(d<1500?'thunder2':'thunder',o);if(d<1500)shot('thunder',{...o,v:v*.7,delay:o.delay+.3})});
  E.on('touchdown',e=>{const k=clamp(.5+(e?.sink||1)*.15,.5,1.2);for(const p of[-.5,.5])burst({f0:2400,f1:500,t:.4,v:.3,type:'bandpass',q:3,pan:p});shot('slam',{v:k,rate:.62});shot('far',{v:.5*k,rate:1.6})});
  E.on('gear',()=>{shot('turbine',{v:.1,rate:.28,to:.2,dur:.45,fade:.1});shot('slam',{v:.5,rate:.8,delay:1.7})});
  let stepN=0;E.on('footstep',e=>{stepN=(stepN+1+(Math.random()*2|0))%4;shot('step'+(stepN+1),{v:.22+.07*e.v,rate:rnd(.9,1.08),pan:rnd(-.12,.12)})});E.on('canopy',()=>shot('slam',{v:.7,rate:1.25,lp:3500}));
  E.on('ping',e=>beep(520+700*e.v,.07,.03+.03*e.v,520+700*e.v));
  E.on('hit',()=>beep(1900,.045,.05,1500));
  E.on('targetDestroyed',()=>beep(420,.2,.06,840));
  // ---- fighters: rounds that strike your own jet, their gun heard from a distance, the roar of one passing close by
  let clankT=0,theirT=0;
  E.on('jetHit',e=>{if(e.kind!=='gun'){shot('slam',{v:1,rate:.75});shot('metal',{v:.9,rate:.7});return}if(clankT>0)return;clankT=.06;const p=rel(e.pos).pan;shot('metal',{v:rnd(.6,.95),rate:rnd(.8,1.25),pan:p});shot('slam',{v:.35,rate:rnd(1.1,1.4),pan:p})});
  E.on('banditHit',e=>{if(e.b.side!=='friend'&&e.by==='player')shot('metal',{v:.22,rate:rnd(1.2,1.6),pan:rel(e.b.position).pan,lp:6000})});
  E.on('banditFire',e=>{if(e.what!=='gun'||theirT>0)return;const r=rel(e.b.position);if(r.d>2400)return;theirT=.2;shot('gun',{v:.8/(1+r.d/380),rate:rnd(.86,.92),from:.12+Math.random(),dur:.26,fade:.05,pan:r.pan,delay:r.delay*.4,lp:air(r.d*1.3)})});
  E.on('break',()=>{beep(900,.09,.07,900);setTimeout(()=>beep(900,.12,.07,900),120)});
  E.on('banditDown',e=>{if(e.b.side!=='friend')beep(420,.24,.07,960)});
  E.on('fightOn',()=>{beep(520,.1,.08,520);setTimeout(()=>beep(1040,.3,.08,1040),140)});
  function passing(dt){const j=S();for(const b of ctx.rules.bandits?.pool||[]){if(!b.alive){b.passT=0;continue}if((b.passT=(b.passT||0)-dt)>0)continue;const dx=b.position.x-j.position.x,dy=b.position.y-j.position.y,dz=b.position.z-j.position.z,vx=b.velocity.x-j.velocity.x,vy=b.velocity.y-j.velocity.y,vz=b.velocity.z-j.velocity.z,v2=vx*vx+vy*vy+vz*vz;if(v2<14000)continue;const t=-(dx*vx+dy*vy+dz*vz)/v2;if(t<0||t>.35)continue;const d=Math.hypot(dx+vx*t,dy+vy*t,dz+vz*t);if(d>260)continue;b.passT=4;const v=1.1/(1+d/90),pan=clamp((dx+vx*t)/60,-.8,.8);
      shot('engine',{v:v*1.5,rate:1.45,to:.72,from:1+Math.random()*3,dur:2.6,fade:1.6,pan,delay:Math.max(0,t-.35)});shot('burner',{v:v*.9,rate:1.35,to:.7,from:1+Math.random()*3,dur:2.2,fade:1.5,pan,delay:Math.max(0,t-.15)})}} // the pitch falls as it goes by
  let warn=null,warnT=0,firing=false,fireN=0,camD=0,dop=1,ab=0;
  A.tap=()=>beep(1500,.04,.045,850);
  A.unlock=()=>{init();ac?.resume();music?.arm()};A.music=v=>{localStorage.ashMusic=v?'1':'0';if(music)music.on=v};
  // radio: a click and a breath of static when somebody starts to talk
  E.on('radio',()=>{burst({f0:2600,f1:1900,t:.09,v:.16,type:'bandpass',q:3});beep(1650,.05,.03,1650);burst({f0:3200,f1:2400,t:.35,v:.035,type:'bandpass',q:1.5,delay:.08})});
  A.toggle=()=>{A.muted=!A.muted;localStorage.ashMute=A.muted?'1':'0';if(ac)set(out.gain,A.muted?0:.8,.03)};
  A.update=dt=>{if(!ac)return;music?.update(dt);const s=S(),on=ctx.mode==='fly'&&s.alive,home=ctx.mode==='home',v=clamp(s.speed/300),k=on?1:home?.3:0,low=clamp(1-s.position.y/90);
    // heard from the camera: how far it is from the jet, and how fast that changes
    const e=ctx.camera.matrixWorld.elements,D=Math.hypot(e[12]-s.position.x,e[13]-s.position.y,e[14]-s.position.z),vr=dt>0?(D-camD)/dt:0;camD=D;const want=Math.abs(vr)<520?clamp(343/(343+vr),.6,1.9):1;dop+=(want-dop)*Math.min(1,dt*9);
    const slow=ctx.timeScale??1,near=1/(1+Math.pow(Math.max(0,D-34)/60,1.3)),dull=D<70?20000:air(D*1.6),pz=ctx.mode==='pause',thr=clamp(s.throttle),boost=Math.max(s.boost,s.ab||0),P=dop*(slow<1?.72:1),inCab=ctx.scramble?.on&&ctx.scramble.step!=='taxi';ab+=(boost-ab)*Math.min(1,dt*(boost>ab?7:3));
    const base=inCab?.10:1;eng.engine.set(k*near*base*(.30+.34*thr+.10*ab),P*(.80+.30*thr+.06*ab),Math.min(dull,1500+6500*thr+9000*ab));eng.burner.set(k*near*base*.95*Math.pow(ab,1.4),P*(.94+.10*ab),dull);
    eng.turbine.set(k*near*base*(s.onGround?.075:.022)*(1-.6*v),P*(.55+.45*thr),dull);eng.wind.set(k*(.05+.42*v*v+.16*low*v+.045*Math.max(0,Math.abs(s.g)-1.5)),.72+.65*v,1200+9000*v,.15);
    eng.rain.set(pz?0:ctx.weather.rain*(.30+.35*clamp(s.speed/120)),1,20000,.3);
    eng.roll.set(on&&s.onGround?clamp(s.speed/70)*.55:0,.55+.25*v,150);
    // the gun: as long as the trigger is held, then its echo
    const f=!!ctx.rules.firing&&on;if(f!==firing){firing=f;eng.gun.set(f&&!A.muted?.95:0,rnd(.98,1.02),20000,f?.003:.012);if(f)fireN=ac.currentTime;else if(on)shot('guntail',{v:clamp(.25+(ac.currentTime-fireN)*.9,.3,.9)})}
    clankT-=dt;theirT-=dt;if(on)passing(dt);warnT+=dt;const w=ctx.rules.warn||0;set(warn.g.gain,on&&w>0&&(warnT*(4+w*9))%1<.5?.035:0,.004)};
  A.silence=()=>{if(!ac)return;firing=false;snd.hush();for(const k in eng)eng[k].set(0,1,20000,.05);set(warn.g.gain,0,.05)};E.on('mode',m=>{if(m.mode==='pause')A.silence()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)ac?.suspend();else ac?.resume()});
  return A}
