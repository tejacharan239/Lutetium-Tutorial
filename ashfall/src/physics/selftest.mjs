// node src/physics/selftest.mjs  - headless checks of the physics core and of the assembled module. Exits 1 on failure.
import * as THREE from 'three';
import {CollisionWorld,sdBox} from './collide.js';
import {Bodies} from './bodies.js';
import {Missiles,Flares} from './ballistics.js';
import {createPhysics} from './index.js';
import {geometries,missileGeometry,NAMES} from './geometry.js';
import {emitter} from '../core/events.js';
import {rng} from '../core/rng.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z),H=1/120;let fails=0;const T0=performance.now();
const ok=(name,c,info='')=>{if(!c)fails++;console.log(`${c?'ok  ':'FAIL'} ${name}${info!==''?'  ('+info+')':''}`)};
const grp=z=>{const g=new THREE.Group();g.position.z=z;return g};
const chunk=(colliders,z=0,id=0)=>({id,s0:-z,s1:-z+200,group:grp(z),buildings:[],colliders,obstacles:[],fires:[]});
const box=(x,y,z,hx,hy,hz,yaw=0,pitch=0,roll=0)=>({x,y,z,hx,hy,hz,yaw,pitch,roll,kind:'building',ref:{}});

{ // queries against a brute-force reference: densely sampled distance field of the same rotated boxes, built with three's own maths
  const R=rng(1),cols=[];for(let i=0;i<60;i++)cols.push(box(R.range(-80,80),R.range(5,60),R.range(-190,-10),R.range(.3,14),R.range(.3,14),R.range(.3,14),R.range(-3,3),R.range(-1.4,1.4),R.range(-3,3)));
  const W=new CollisionWorld();W.addChunk(chunk(cols,-600));const inv=cols.map(c=>new THREE.Matrix4().compose(V(c.x,c.y,c.z-600),new THREE.Quaternion().setFromEuler(new THREE.Euler(c.pitch,c.yaw,c.roll,'YXZ')),V(1,1,1)).invert()),q=V();
  const sd=p=>{let m=p.y;for(let i=0;i<cols.length;i++){q.copy(p).applyMatrix4(inv[i]);const c=cols[i],x=Math.abs(q.x)-c.hx,y=Math.abs(q.y)-c.hy,z=Math.abs(q.z)-c.hz;m=Math.min(m,Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(0,Math.max(x,y,z)))}return m};
  let bad=0,hits=0,nbad=0,sb=0;const N=1500,p=V();
  for(let i=0;i<N;i++){const a=V(R.range(-100,100),R.range(2,80),R.range(-800,-600)),b=V(R.range(-100,100),R.range(2,80),R.range(-800,-600)),r=i%3?0:R.range(.2,3);if(sd(a)<=r)continue;const d=b.clone().sub(a),L=d.length();d.normalize();
    let t=0,ref=-1;for(let k=0;k<4000&&t<L;k++){const g=sd(p.copy(a).addScaledVector(d,t))-r;if(g<1e-4){ref=t;break}t+=Math.max(g,1e-4)}
    const h=r?W.sweep(a,b,r):W.raycast(a,d,L);if(!!h!==(ref>=0)){const g=h?sd(p.copy(a).addScaledVector(d,h.dist))-r:9;if(Math.abs(g)>.02)bad++}else if(h){hits++;if(Math.abs(h.dist-ref)>.03)bad++;
      const e=.01;p.copy(h.point).addScaledVector(h.normal,e);if(Math.abs(sd(p)-e)>.004||Math.abs(h.normal.length()-1)>1e-6)nbad++}}
  ok('raycast/sweep agree with distance-field reference',bad===0&&hits>300,`${hits} hits, ${bad} wrong`);ok('normals point out of the surface',nbad<=hits*.01,`${nbad} off of ${hits}`);
  for(let i=0;i<800;i++){const a=V(R.range(-90,90),R.range(1,70),R.range(-800,-600)),r=R.range(.5,8),g=r-sd(a),h=W.sphere(a,r);if(!!h!==g>0||h&&Math.abs(h.depth-g)>1e-6)sb++}ok('sphere overlap depth',sb===0,`${sb} wrong of 800`);
  const a=V(-90,30,-700),d=V(1,0,0),h1=W.raycast(a,d,300)?.dist;W.shift(2048);const h2=W.raycast(V(-90,30,1348),d,300)?.dist;ok('origin shift changes nothing',h1!==undefined&&Math.abs(h1-h2)<1e-9)}

{ // tunnelling: 1300 m/s = 10.8 m per step against a 0.5 m box, every phase and direction
  const W=new CollisionWorld();W.addChunk(chunk([box(0,50,-100,.25,.25,.25,.7,.4,.2)]));const R=rng(3);let miss=0;for(let i=0;i<2000;i++){const d=V(R()-.5,R()-.5,R()-.5).normalize(),p=V(0,50,-100).addScaledVector(d,-30-R()*11),n=V();let hit=false;for(let k=0;k<8&&!hit;k++){n.copy(p).addScaledVector(d,1300*H);hit=!!W.sweep(p,n,0);p.copy(n)}if(!hit)miss++}
  ok('no tunnelling at 1300 m/s through a 0.5 m box',miss===0,`${miss} of 2000`);
  const D=new CollisionWorld();D.addChunk(chunk([box(0,40,-100,60,.5,60)]));const B=new Bodies(D,400,R);for(let i=0;i<300;i++)B.spawn({x:R.range(-30,30),y:60+R()*20,z:-100+R.range(-30,30),vx:0,vy:-R.range(50,250),vz:0,hx:.3,hy:.2,hz:.3,density:2400,life:99,e:.2});let below=0;for(let k=0;k<360;k++)B.step(H);for(let k=0;k<B.n;k++){const a=B.act[k]*3;if(B.p[a+1]<40&&Math.abs(B.p[a])<58&&Math.abs(B.p[a+2]+100)<58)below++}ok('debris at up to 250 m/s stays on a 1 m deck',below===0,`${below} of 300 went through`)}

{ // energy: every body, over ground and tilted boxes, no wind. Allow integration noise only.
  const W=new CollisionWorld();W.addChunk(chunk([box(0,3,-100,12,3,12,.4,.25,.1),box(0,-1,-100,3,9,3,.2,0,.5)]));const R=rng(9),B=new Bodies(W,64,R);let grow=0,worst=0,sleep=0;
  for(let i=0;i<64;i++)B.spawn({x:R.range(-14,14),y:R.range(16,40),z:-100+R.range(-14,14),vx:R.range(-20,20),vy:R.range(-20,10),vz:R.range(-20,20),hx:R.range(.1,1),hy:R.range(.04,.6),hz:R.range(.1,1.4),density:2000,e:.4,mu:.5,life:99});
  const E0=[],id=[...B.act.slice(0,B.n)];for(const i of id)E0[i]=B.energy(i);const peak=E0.slice();for(let k=0;k<120*12;k++){B.step(H);for(const i of id){const e=B.energy(i),ref=E0[i];const g=(e-peak[i])/ref;if(g>worst)worst=g;if(e<peak[i])peak[i]=e}}
  for(const i of id)if(B.state[i]===2)sleep++;grow=id.filter(i=>B.energy(i)>E0[i]).length;ok('energy never grows by more than 1% of its start',worst<.01&&!grow,`worst +${(worst*100).toFixed(3)}%`);ok('debris comes to rest',sleep>=58,`${sleep}/64 asleep after 12 s`)
  let nan=0;for(const x of B.p)if(!(Math.abs(x)<1e4))nan++;ok('no NaN',nan===0);
  const F=new Bodies(new CollisionWorld(),1,R),i=F.spawn({x:0,y:4000,z:0,hx:.2,hy:.5,hz:1.2,density:1e7,wx:9,wy:.1,wz:6,life:99}),L0=Math.hypot(F.L[0],F.L[1],F.L[2]),e0=F.energy(i)-.5*(F.v[1]**2)/F.im[0]-4000*9.81/F.im[0];for(let k=0;k<600;k++)F.step(H);const e1=.5*(F.L[0]*F.o[0]+F.L[1]*F.o[1]+F.L[2]*F.o[2]),L1=Math.hypot(F.L[0],F.L[1],F.L[2]);ok('free tumbling stays bounded',e1/e0<1.12&&e1/e0>.3&&L1<=L0,`spin energy x${(e1/e0).toFixed(3)} after 5 s, momentum x${(L1/L0).toFixed(3)} (air damping)`)}

function game(cols=[]){const st={position:V(0,60,0),quaternion:new THREE.Quaternion(),velocity:V(0,0,-240),omega:V(0,0,0),speed:240,boost:0,alive:true,radius:2,probes:[[0,0,-8.5],[0,0,0],[0,0,8],[-6,0,3],[6,0,3]].map(a=>V(...a))};
  const ctx={THREE,scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(),q:{particles:1},events:emitter(),mode:'fly',time:0,uniforms:{},jet:{state:st,object:new THREE.Group()}};
  const chunks=new Map();ctx.world={chunks,obstacles:[],chunkLength:200,halfWidth:55,originS:0,course:s=>({x:0,heading:0}),sToZ:s=>-s,zToS:z=>-z};const P=ctx.physics=createPhysics(ctx),log={};for(const n of['crash','scrape','nearMiss','impact','explosion','collapse','jetHit','missile'])ctx.events.on(n,d=>(log[n]??=[]).push(d));
  for(let i=0;i<16;i++){const c=chunk(cols.filter(b=>b.z<=-i*200&&b.z>-i*200-200).map(b=>({...b,z:b.z+i*200})),-i*200,i);chunks.set(i,c);P.onChunkAdd(c)}
  return{ctx,st,P,log,run(t,move=true,f){for(let k=0;k<t*120;k++){if(move&&st.alive){st.speed=st.velocity.length();st.position.addScaledVector(st.velocity,H);const w=st.omega;st.quaternion.multiply(new THREE.Quaternion(w.x*H/2,w.y*H/2,w.z*H/2,1)).normalize();w.multiplyScalar(.97)}f?.(k);P.step(H);if(k%2)P.update(H*2)}}}}

{let g=game([box(0,60,-200,60,.5,8)]);g.run(3);ok('nose into a 1 m deck: one crash',g.log.crash?.length===1&&!g.st.alive,`at z=${g.log.crash?.[0].pos.z.toFixed(1)}`);ok('wreckage carries on along the avenue',g.P.debrisCount>10,`${g.P.debrisCount} pieces`);
  g=game([box(3.1,60,-200,.05,40,.05)]);g.run(2);ok('10 cm vertical cable between nose and wing tip is hit',g.log.crash?.length===1);
  g=game([box(0,63.2,-200,60,.5,.5)]);g.st.quaternion.setFromAxisAngle(V(0,0,1),Math.PI/2);g.run(2);ok('1 m beam crossing the vertical wing in a banked pass is hit',g.log.crash?.length===1);
  g=game([box(46,60,-500,38,60,480,-.0)]);g.st.velocity.set(9,0,-240);g.run(3);const sc=g.log.scrape||[];ok('shallow graze scrapes, does not kill',g.st.alive&&sc.length>=1&&!g.log.crash,`${sc.length} scrapes, worst severity ${Math.max(0,...sc.map(e=>e.severity)).toFixed(2)}, vx after ${g.st.velocity.x.toFixed(1)}`);ok('graze pushes the jet out of the wall',g.st.position.x+6<8.3,`tip at ${(g.st.position.x+6).toFixed(2)}, wall at 8`);
  g=game([box(46,60,-500,38,60,480)]);g.st.velocity.set(95,0,-220);g.run(3);ok('hard side impact crashes once',g.log.crash?.length===1);
  g=game([box(14,60,-300,4,60,20),box(0,75,-700,60,3,8)]);g.run(5);ok('near miss once per object',g.log.nearMiss?.length===1&&Math.abs(g.log.nearMiss[0].dist-4)<.1,`${g.log.nearMiss?.map(e=>e.dist.toFixed(2))}`)}

{ // explosion: inverse square and symmetric
  const g=game(),B=g.P.bodies;const at=(x,y,z)=>B.spawn({x,y:y+300,z,hx:.3,hy:.3,hz:.3,density:2400,wx:0,wy:0,wz:0,qx:0,qy:0,qz:0,qw:1,life:99});const ids=[at(6,0,0),at(-6,0,0),at(0,6,0),at(0,-6,0),at(0,0,6),at(0,0,-6)],far=at(24,0,0);g.st.position.set(0,-900,0);
  g.P.explode({pos:V(0,300,0),size:10,debris:0});const s=V();let out=true;for(const i of ids){const v=V(B.v[i*3],B.v[i*3+1],B.v[i*3+2]),p=V(B.p[i*3],B.p[i*3+1]-300,B.p[i*3+2]);if(v.dot(p)<=0)out=false;s.add(v)}const near=Math.hypot(B.v[0+ids[0]*3]),f=Math.abs(B.v[far*3]);
  ok('explosion pushes outward, net momentum zero',out&&s.length()<1e-6*near,`dv ${near.toFixed(1)} m/s at 6 m, sum ${s.length().toExponential(1)}`);ok('impulse falls with 1/d^2',Math.abs(near/f-(576+1)/(36+1))<.01,`ratio ${(near/f).toFixed(2)} for 4x distance`)}

{ // missiles: crossing target, and the same with flares
  const shoot=(seed,flare)=>{const W=new CollisionWorld(),R=rng(seed),F=new Flares(),M=new Missiles(W,F,4,R),t={position:V(-300,400,-1800),velocity:V(230,0,40),radius:3,alive:true,heat:.7};let res=null;M.onEnd=(m,why,p)=>{res={why,d:p.distanceTo(t.position),t:m.age}};const m=M.launch(V(0,300,0),V(0,0,-230),null,t);let g=0;
    for(let k=0;k<1200&&!res;k++){t.position.addScaledVector(t.velocity,H);t.velocity.applyAxisAngle(V(0,1,0),.12*H);if(flare&&k===150)for(let i=-2;i<3;i++)F.add(t.position,t.velocity.clone().multiplyScalar(.75).add(V(0,-10,i*12)));F.step(H);M.step(H);g=Math.max(g,m.accel.length()/9.81)}return{...res,g}};
  let hit=0,dec=0,gm=0,d=0;const N=60;for(let i=0;i<N;i++){const a=shoot(i,false);if(a.why==='target'&&a.d<8.1)hit++;gm=Math.max(gm,a.g);d=Math.max(d,a.d);const b=shoot(i,true);if(b.why!=='target')dec++}
  ok('missile hits a crossing, turning target',hit===N,`${hit}/${N}, worst burst distance ${d.toFixed(1)} m, peak ${gm.toFixed(0)} g`);ok('a salvo of five flares usually defeats it, not always',dec>=N*.55&&dec<N,`${dec}/${N} decoyed`);
  const g=game([box(0,60,-900,200,60,1)]);g.st.position.set(0,50,0);g.P.fireMissile({pos:V(0,40,-10),vel:V(0,0,-240),owner:'player'});g.run(4,false);ok('unguided missile bursts on the wall in its way',g.log.explosion?.length===1&&Math.abs(g.log.explosion[0].pos.z+899)<.5,`z=${g.log.explosion?.[0].pos.z.toFixed(1)}`);
  const h=game();h.P.fireMissile({pos:V(200,60,-1800),vel:V(0,0,150),quat:new THREE.Quaternion().setFromAxisAngle(V(0,1,0),Math.PI),owner:'hostile'});h.P.lethalMiss=3.4;const w=h.P.incoming();h.run(6);ok('hostile missile hurts a jet flying straight',!!w&&(h.log.jetHit?.length>0||h.log.crash?.length>0),`jetHit ${h.log.jetHit?.map(e=>e.damage.toFixed(2)+'@'+e.dist.toFixed(1))||'-'}, crash ${h.log.crash?.length||0}`)}

{ // cannon
  const g=game([box(0,50,-1000,100,50,1)]);g.run(1,false,()=>g.P.gunTick(H,V(0,50,-10),V(0,0,-1),V(0,0,-240)));g.run(1.5,false);const im=(g.log.impact||[]).filter(e=>/^(bullet|ricochet)/.test(e.kind));const drop=50-im.reduce((s,e)=>s+e.pos.y,0)/im.length;ok('100 rounds/s arrive on a wall 1 km away',im.length>=98&&im.length<=102&&im.every(e=>Math.abs(e.pos.z+999)<.01),`${im.length} hits, mean drop ${drop.toFixed(1)} m`);
  const t={position:V(0,50,-600),velocity:V(0,0,0),radius:4,hp:30,alive:true,onHit(d){this.n=(this.n||0)+1;if((this.hp-=d)<=0)this.alive=false}};g.P.targets.push(t);g.run(.5,false,()=>g.P.gunTick(H,V(0,50,-10),V(0,0,-1),V(0,0,-240)));g.run(1,false);ok('target takes damage, dies and is dropped',!t.alive&&t.n===3&&!g.P.targets.length)}

{ // falling hazards
  for(const kind of['slab','crane','watertower']){const g=game([box(-85,80,-1750,30,80,30),box(85,80,-1750,30,80,30)]);g.st.position.set(0,150,0);g.st.velocity.set(0,0,-240);const o=g.P.dropHazard({s:1750,kind,side:1});let min=1e9,near=0,reg=g.ctx.world.obstacles.includes(o),warn=0,t=0,atPass=null;
    g.run(10,true,k=>{t=k*H;if(!o)return;const c=o.x-o.w/2;min=Math.min(min,c);if(g.log.collapse&&!warn)warn=t;if(!atPass&&g.st.position.z<-1750)atPass={x0:(o.x-o.w/2).toFixed(0),x1:(o.x+o.w/2).toFixed(0),y0:(o.y-o.h/2).toFixed(0),y1:(o.y+o.h/2).toFixed(0),t:t.toFixed(1)}});
    ok(`${kind}: falls into the lane, registered, warned, removed behind`,o&&reg&&!!atPass&&+atPass.x0<30&&atPass.t-warn>1.8&&!g.ctx.world.obstacles.includes(o)&&!g.P.world.dyn.length,`moves ${(atPass?.t-warn).toFixed(1)} s before arrival, spans x ${atPass?.x0}..${atPass?.x1} y ${atPass?.y0}..${atPass?.y1} at arrival, hint ${o?.hint}, events ${g.log.collapse?.map(e=>e.phase)}`)}
  const g=game();ok('no hazard without warning time',g.P.dropHazard({s:300})===null);g.st.velocity.set(0,0,0);g.st.speed=0;g.P.dropHazard({s:1200});g.P.hazards[0].fallT=1e3;g.st.position.y=150;g.run(14,false);let low=0;for(const b of g.P.hazards[0].bodies)if(g.P.bodies.p[b*3+1]<12)low++;ok('slab lands and breaks up',g.P.hazards[0].state==='free'&&low>=4&&g.log.collapse.some(e=>e.phase==='land'),`${low}/5 segments on the ground`);
  const c=g.P.hazards[0].chunk;g.P.onChunkRemove(c);ok('hazard goes with its chunk',!g.P.hazards.length&&!g.ctx.world.obstacles.length);g.P.reset(0);ok('reset empties everything',g.P.debrisCount===0&&g.P.rounds.n===0&&g.P.sparks.n===0)}

{ // flying into a falling slab, and a floating-origin shift in the middle of everything
  const g=game();g.st.position.set(20,30,0);g.st.velocity.set(0,0,-240);g.P.dropHazard({s:1400,side:1,base:12});g.run(7);ok('falling slab is solid for the jet',g.log.crash?.length===1&&g.log.crash[0].hit.collider.ref.falling===true,`hit at y=${g.log.crash?.[0].pos.y.toFixed(0)}`);
  const play=shift=>{const g=game([box(0,8,-700,40,8,10,.2)]);g.st.position.set(0,150,0);let off=0;g.ctx.world.zToS=z=>off-z;g.ctx.world.sToZ=s=>off-s;g.P.dropHazard({s:1300});g.P.explode({pos:V(0,17,-690),size:14});g.P.fireMissile({pos:V(20,60,-5),vel:V(0,0,-240),target:{position:V(0,20,-702),velocity:V(0,0,0),radius:2,alive:true}});
    g.run(3,true,k=>{if(k<200)g.P.gunTick(H,V(0,40,g.st.position.z),V(0,-.05,-1),g.st.velocity);if(shift&&k===180){off+=2048;for(const c of g.ctx.world.chunks.values())c.group.position.z+=2048;g.st.position.z+=2048;for(const m of g.P.missiles)if(m.target&&m.target.position)m.target.position.z+=2048;g.P.shift(2048)}});
    const B=g.P.bodies;let h=B.n*1e3+g.P.rounds.n;for(let k=0;k<B.n;k++){const a=B.act[k]*3;h+=B.p[a]*3+B.p[a+1]*7+(B.p[a+2]-off)*11}return[h,g.log.impact.length,g.log.explosion.length,off]};
  const A=play(false),C=play(true);ok('shift mid-flight gives the same outcome',Math.abs(A[0]-C[0])<1e-3*Math.abs(A[0])&&A[1]===C[1]&&A[2]===C[2],`${A.map(x=>x.toFixed(1))} vs ${C.map(x=>x.toFixed(1))}`)}

{ // shapes: smooth normals must agree with the winding
  let bad=0,tri=0;const a=V(),b=V(),c=V(),n=V();const gs=[...geometries(),missileGeometry()],per=[];for(const g of gs){const p=g.attributes.position,N=g.attributes.normal;per.push(p.count/3);for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);b.cross(c);if(b.length()<1e-9)continue;tri++;n.fromBufferAttribute(N,i).add(a.fromBufferAttribute(N,i+1)).add(a.fromBufferAttribute(N,i+2));if(n.dot(b)<0)bad++}}ok('normals match winding',bad===0,`${bad} of ${tri}; ${per.map((v,i)=>(NAMES[i]||'missile')+' '+v).join(', ')}`)}

{ // cost
  const R=rng(4),cols=[];for(let i=0;i<16;i++)for(let k=0;k<40;k++)cols.push(box(R.sign()*R.range(58,200),R.range(5,80),-i*200-R()*199,R.range(3,20),R.range(5,80),R.range(3,20),R.range(-.3,.3)));for(let i=0;i<16;i++)for(let k=0;k<60;k++)cols.push(box(R.range(-55,55),1,-i*200-R()*199,1,.8,2.3,R()*3));
  const g=game(cols);const fill=()=>{while(g.P.debrisCount<600)g.P.spawnDebris({pos:V(R.range(-60,60),R.range(2,90),R.range(-900,-100)),vel:V(0,-10,-40),count:20,size:1.2,spread:20,material:['concrete','metal','glass'][g.P.debrisCount%3]})};fill();g.run(.5,false);fill();
  const time=(n,f)=>{const t=performance.now();for(let i=0;i<n;i++)f();return(performance.now()-t)/n};g.st.position.set(0,60,-200);g.st.velocity.set(0,0,0);
  let awake=0;const B=g.P.bodies,b=time(240,()=>{fill();B.step(H);B.step(H)});for(let k=0;k<B.n;k++)if(B.state[B.act[k]]===1)awake++;ok('600 bodies under 1.5 ms per frame (2 steps)',b<1.5,`${b.toFixed(2)} ms, ${awake} awake at the end`);
  let j=0;const f=time(240,()=>{fill();for(let s=0;s<2;s++){g.st.position.z-=2;g.st.speed=240;g.P.gunTick(H,g.st.position,V(0,0,-1),g.st.velocity);g.P.step(H)}g.P.update(1/60);if(++j%100===0)g.st.position.z=-200});console.log(`     whole module, 600 bodies + cannon + jet contact + instance upload prep: ${f.toFixed(2)} ms per frame, ${g.P.colliderCount} colliders`);
  const d=time(20,()=>{const c=chunk(cols.slice(0,100));g.P.world.addChunk(c);g.P.world.removeChunk(c)});console.log(`     add+remove a chunk of 100 colliders: ${d.toFixed(3)} ms`)}
void sdBox;console.log(`${fails?fails+' FAILED':'all passed'} in ${((performance.now()-T0)/1000).toFixed(1)} s`);process.exit(fails?1:0);
