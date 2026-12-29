// node src/physics/selftest.mjs  - headless checks of the physics core and of the assembled module. Exits 1 on failure.
import * as THREE from 'three';
import {CollisionWorld,sdBox} from './collide.js';
import {Bodies} from './bodies.js';
import {Missiles,Flares} from './ballistics.js';
import {createPhysics} from './index.js';
import {geometries,missileGeometry,NAMES} from './geometry.js';
import {PARTS,droneGeometry} from './vehicles.js';
import {emitter} from '../core/events.js';
import {rng} from '../core/rng.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z),H=1/120;let fails=0;const T0=performance.now();
const ok=(name,c,info='')=>{if(!c)fails++;console.log(`${c?'ok  ':'FAIL'} ${name}${info!==''?'  ('+info+')':''}`)};
const tile=(colliders,X=0,Z=0,id='t')=>({id,ix:Math.floor(X/400),iz:Math.floor(Z/400),X,Z,lod:0,group:new THREE.Group(),buildings:[],colliders,fires:[],gates:[]});
const box=(x,y,z,hx,hy,hz,yaw=0,pitch=0,roll=0)=>({x,y,z,hx,hy,hz,yaw,pitch,roll,kind:'building',ref:{}});

{ // queries against a brute-force reference: densely sampled distance field of the same rotated boxes, built with three's own maths
  const R=rng(1),cols=[];for(let i=0;i<60;i++)cols.push(box(R.range(-80,80),R.range(5,60),R.range(-190,-10),R.range(.3,14),R.range(.3,14),R.range(.3,14),R.range(-3,3),R.range(-1.4,1.4),R.range(-3,3)));
  const O={x:0,z:0},W=new CollisionWorld(O);W.addSet(tile(cols,0,-600));const inv=cols.map(c=>new THREE.Matrix4().compose(V(c.x,c.y,c.z-600),new THREE.Quaternion().setFromEuler(new THREE.Euler(c.pitch,c.yaw,c.roll,'YXZ')),V(1,1,1)).invert()),q=V();
  const sd=p=>{let m=p.y;for(let i=0;i<cols.length;i++){q.copy(p).applyMatrix4(inv[i]);const c=cols[i],x=Math.abs(q.x)-c.hx,y=Math.abs(q.y)-c.hy,z=Math.abs(q.z)-c.hz;m=Math.min(m,Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(0,Math.max(x,y,z)))}return m};
  let bad=0,hits=0,nbad=0,sb=0;const N=1500,p=V();
  for(let i=0;i<N;i++){const a=V(R.range(-100,100),R.range(2,80),R.range(-800,-600)),b=V(R.range(-100,100),R.range(2,80),R.range(-800,-600)),r=i%3?0:R.range(.2,3);if(sd(a)<=r)continue;const d=b.clone().sub(a),L=d.length();d.normalize();
    let t=0,ref=-1;for(let k=0;k<4000&&t<L;k++){const g=sd(p.copy(a).addScaledVector(d,t))-r;if(g<1e-4){ref=t;break}t+=Math.max(g,1e-4)}
    const h=r?W.sweep(a,b,r):W.raycast(a,d,L);if(!!h!==(ref>=0)){const g=h?sd(p.copy(a).addScaledVector(d,h.dist))-r:9;if(Math.abs(g)>.02)bad++}else if(h){hits++;if(Math.abs(h.dist-ref)>.03)bad++;
      const e=.01;p.copy(h.point).addScaledVector(h.normal,e);if(Math.abs(sd(p)-e)>.004||Math.abs(h.normal.length()-1)>1e-6)nbad++}}
  ok('raycast/sweep agree with distance-field reference',bad===0&&hits>300,`${hits} hits, ${bad} wrong`);ok('normals point out of the surface',nbad<=hits*.01,`${nbad} off of ${hits}`);
  for(let i=0;i<800;i++){const a=V(R.range(-90,90),R.range(1,70),R.range(-800,-600)),r=R.range(.5,8),g=r-sd(a),h=W.sphere(a,r);if(!!h!==g>0||h&&Math.abs(h.depth-g)>1e-6)sb++}ok('sphere overlap depth',sb===0,`${sb} wrong of 800`);
  const a=V(-90,30,-700),d=V(1,0,0),h1=W.raycast(a,d,300)?.dist;O.x=-400;O.z=-2000;const h2=W.raycast(V(310,30,1300),d,300)?.dist;ok('origin shift in x and z changes nothing',h1!==undefined&&Math.abs(h1-h2)<1e-9)}

{ // tunnelling: 1300 m/s = 10.8 m per step against a 0.5 m box, every phase and direction
  const W=new CollisionWorld();W.addSet(tile([box(0,50,-100,.25,.25,.25,.7,.4,.2)]));const R=rng(3);let miss=0;for(let i=0;i<2000;i++){const d=V(R()-.5,R()-.5,R()-.5).normalize(),p=V(0,50,-100).addScaledVector(d,-30-R()*11),n=V();let hit=false;for(let k=0;k<8&&!hit;k++){n.copy(p).addScaledVector(d,1300*H);hit=!!W.sweep(p,n,0);p.copy(n)}if(!hit)miss++}
  ok('no tunnelling at 1300 m/s through a 0.5 m box',miss===0,`${miss} of 2000`);
  const D=new CollisionWorld();D.addSet(tile([box(0,40,-100,60,.5,60)]));const B=new Bodies(D,400,R);for(let i=0;i<300;i++)B.spawn({x:R.range(-30,30),y:60+R()*20,z:-100+R.range(-30,30),vx:0,vy:-R.range(50,250),vz:0,hx:.3,hy:.2,hz:.3,density:2400,life:99,e:.2});let below=0;for(let k=0;k<360;k++)B.step(H);for(let k=0;k<B.n;k++){const a=B.act[k]*3;if(B.p[a+1]<40&&Math.abs(B.p[a])<58&&Math.abs(B.p[a+2]+100)<58)below++}ok('debris at up to 250 m/s stays on a 1 m deck',below===0,`${below} of 300 went through`)}

{ // energy: every body, over ground and tilted boxes, no wind. Allow integration noise only.
  const W=new CollisionWorld();W.addSet(tile([box(0,3,-100,12,3,12,.4,.25,.1),box(0,-1,-100,3,9,3,.2,0,.5)]));const R=rng(9),B=new Bodies(W,64,R);let grow=0,worst=0,sleep=0;
  for(let i=0;i<64;i++)B.spawn({x:R.range(-14,14),y:R.range(16,40),z:-100+R.range(-14,14),vx:R.range(-20,20),vy:R.range(-20,10),vz:R.range(-20,20),hx:R.range(.1,1),hy:R.range(.04,.6),hz:R.range(.1,1.4),density:2000,e:.4,mu:.5,life:99});
  const E0=[],id=[...B.act.slice(0,B.n)];for(const i of id)E0[i]=B.energy(i);const peak=E0.slice();for(let k=0;k<120*12;k++){B.step(H);for(const i of id){const e=B.energy(i),ref=E0[i];const g=(e-peak[i])/ref;if(g>worst)worst=g;if(e<peak[i])peak[i]=e}}
  for(const i of id)if(B.state[i]===2)sleep++;grow=id.filter(i=>B.energy(i)>E0[i]).length;ok('energy never grows by more than 1% of its start',worst<.01&&!grow,`worst +${(worst*100).toFixed(3)}%`);ok('debris comes to rest',sleep>=58,`${sleep}/64 asleep after 12 s`)
  let nan=0;for(const x of B.p)if(!(Math.abs(x)<1e4))nan++;ok('no NaN',nan===0);
  const F=new Bodies(new CollisionWorld(),1,R),i=F.spawn({x:0,y:4000,z:0,hx:.2,hy:.5,hz:1.2,density:1e7,wx:9,wy:.1,wz:6,life:99}),L0=Math.hypot(F.L[0],F.L[1],F.L[2]),e0=F.energy(i)-.5*(F.v[1]**2)/F.im[0]-4000*9.81/F.im[0];for(let k=0;k<600;k++)F.step(H);const e1=.5*(F.L[0]*F.o[0]+F.L[1]*F.o[1]+F.L[2]*F.o[2]),L1=Math.hypot(F.L[0],F.L[1],F.L[2]);ok('free tumbling stays bounded',e1/e0<1.12&&e1/e0>.3&&L1<=L0,`spin energy x${(e1/e0).toFixed(3)} after 5 s, momentum x${(L1/L0).toFixed(3)} (air damping)`)}

// A small game: boxes given in absolute coordinates, tiles stream round the jet like the real world's, optional terrain. Everything is seeded.
function game(cols=[],{ground=(X,Z,o)=>{o.y=0;o.kind='road';return o},surface,stream=false,gates=[]}={}){const st={position:V(0,60,0),quaternion:new THREE.Quaternion(),velocity:V(0,0,-240),omega:V(0,0,0),speed:240,boost:0,heading:0,alive:true,onGround:false,gear:0,radius:2,probes:[[0,0,-8.5],[0,0,0],[0,0,8],[-6,0,3],[6,0,3]].map(a=>V(...a))};
  const ctx={THREE,scene:new THREE.Scene(),camera:new THREE.PerspectiveCamera(),q:{particles:1,detail:1},events:emitter(),mode:'fly',time:0,uniforms:{},origin:V(0,0,0),weather:{rain:0},jet:{state:st,object:new THREE.Group()}};
  const tiles=new Map();ctx.world={tiles,tileSize:400,ground};if(surface)ctx.airport={surface,colliders:[]};const P=ctx.physics=createPhysics(ctx),log={};for(const n of['crash','scrape','nearMiss','impact','explosion','collapse','jetHit','missile','gate','targetDestroyed','hazardPassed'])ctx.events.on(n,d=>(log[n]??=[]).push(d));
  const at=(k,X,Z)=>Math.floor(X/400)+','+Math.floor(Z/400)===k,add=(ix,iz)=>{const k=ix+','+iz;if(tiles.has(k))return;const X=ix*400+200,Z=iz*400+200,t=tile(cols.filter(b=>at(k,b.x,b.z)).map(b=>({...b,x:b.x-X,z:b.z-Z})),X,Z,k);t.gates=gates.filter(g=>at(k,g.X,g.Z));tiles.set(k,t);P.onTileAdd(t)};
  const near=()=>{const cx=Math.floor((st.position.x+ctx.origin.x)/400),cz=Math.floor((st.position.z+ctx.origin.z)/400);for(const[k,t]of tiles)if(Math.abs(t.ix-cx)>3||Math.abs(t.iz-cz)>3){tiles.delete(k);P.onTileRemove(t)}for(let i=-3;i<4;i++)for(let j=-3;j<4;j++)add(cx+i,cz+j)};
  if(stream)near();else for(let i=-9;i<9;i++)for(let j=-10;j<3;j++)add(i,j);
  const shift=(dx,dz)=>{ctx.origin.x-=dx;ctx.origin.z-=dz;st.position.x+=dx;st.position.z+=dz;P.shift(dx,dz)};let n=0;
  return{ctx,st,P,log,shift,run(t,move=true,f){for(let k=0;k<t*120;k++){if(move&&st.alive){st.speed=st.velocity.length();st.position.addScaledVector(st.velocity,H);const w=st.omega;st.quaternion.multiply(new THREE.Quaternion(w.x*H/2,w.y*H/2,w.z*H/2,1)).normalize();w.multiplyScalar(.97)}f?.(k);P.step(H);if(stream&&++n%30===0){near();if(Math.abs(st.position.x)>1600||Math.abs(st.position.z)>1600)shift(-Math.round(st.position.x/400)*400,-Math.round(st.position.z/400)*400)}if(k%2){ctx.time+=H*2;P.update(H*2)}}}}}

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

{ // falling hazards across avenues in several directions
  const street=(hd,X,Z,gap=25)=>[-1,1].map(k=>box(X+Math.cos(hd)*k*(gap+18),45,Z-Math.sin(hd)*k*(gap+18),18,45,30,hd));
  for(const[kind,hd]of[['slab',0],['crane',2.1],['watertower',-1.2],['slab',Math.PI]]){const f=V(-Math.sin(hd),0,-Math.cos(hd)),X=300+f.x*1500,Z=-200+f.z*1500,g=game(street(hd,X,Z),{stream:true});g.shift(-400,400);g.st.position.set(300-f.x*0-g.ctx.origin.x,170,-200-g.ctx.origin.z);g.st.quaternion.setFromAxisAngle(V(0,1,0),hd);g.st.velocity.copy(f).multiplyScalar(240);g.run(1.2);
    const n0=g.P.world.sets.size;let o=null,warn=0,at=null,t=0;g.run(9,true,k=>{t=k*H;if(!o)o=g.P.dropHazard({X,Z,heading:hd,kind});if(g.log.collapse&&!warn)warn=t;const al=(X-g.ctx.origin.x-g.st.position.x)*f.x+(Z-g.ctx.origin.z-g.st.position.z)*f.z;if(o&&!at&&al<0){const lat=(o.X-X)*Math.cos(hd)-(o.Z-Z)*Math.sin(hd);at=[lat-o.w/2,lat+o.w/2,o.y-o.h/2,o.y+o.h/2,t]}});void n0;
    ok(`${kind} at heading ${hd.toFixed(1)}: falls into the lane with warning, gone afterwards`,!!o&&!!at&&at[0]<16&&at[1]>-16&&at[4]-warn>1.1&&!g.P.hazards.length&&!g.P.world.dyn.length&&!o.alive,at?`moves ${(at[4]-warn).toFixed(1)} s ahead, across ${at[0].toFixed(0)}..${at[1].toFixed(0)}, y ${at[2].toFixed(0)}..${at[3].toFixed(0)}, hint ${o.hint}, passed ${g.log.hazardPassed?.length||0}`:'nothing fell')}
  let g=game(street(0,0,-1200));ok('refused: no warning time, or nothing to fall from',g.P.dropHazard({X:0,Z:-300,heading:0})===null&&g.P.dropHazard({X:900,Z:-1200,heading:0})===null);
  // collapse(): a building beside an avenue, seen from a hovering camera
  const b={id:1,x:0,z:0,yaw:.5,style:'concrete',tiers:[{y0:0,y1:80,w:36,d:44,ox:0,oz:0}]};const T=tile([{...box(0,40,0,18,40,22,.5),ref:b}],-1000,-1400,'c');T.buildings.push(b);for(const k of['-3,-4','-3,-3'])g.ctx.world.tiles.delete(k);g.ctx.world.tiles.set('c',T);g.P.onTileAdd(T);g.st.position.set(0,300,-1400);g.st.velocity.set(0,0,0);
  const o=g.P.collapse(b,{dir:{x:1,z:0}}),y0=o?.y;g.run(9,false);let low=0,out=0;for(const i of g.P.hazards[0]?.bodies||[]){if(g.P.bodies.p[i*3+1]<13)low++;if(g.P.bodies.p[i*3]>-985)out++}
  ok('collapse() topples a slab of the building toward dir',!!o&&o.y<y0*.5&&low>=2&&out>=2&&g.log.collapse.some(e=>e.phase==='land'),`${low}/${g.P.hazards[0]?.bodies.length} segments down, ${out} on the asked side, events ${g.log.collapse?.map(e=>e.phase)}`);
  g.P.onTileRemove(g.P.hazards[0].tile);ok('hazard goes with its tile',!g.P.hazards.length&&!g.P.world.dyn.length);g.P.reset();ok('reset empties everything',g.P.debrisCount===0&&g.P.rounds.n===0&&g.P.sparks.n===0&&!g.P.groundTargets.length)}

{ // flying into a falling slab, and a two-axis origin shift in the middle of everything
  const wall=[box(-43,45,-1400,18,45,30),box(43,45,-1400,18,45,30)];let solid=0,tries=0,ys=[];for(let y=18;y<=46;y+=4){const g=game(wall);g.st.position.set(0,y,0);g.st.velocity.set(0,0,-240);g.P.dropHazard({X:0,Z:-1400,heading:0,side:1,base:14});g.run(7);tries++;if(g.log.crash?.[0]?.hit.collider?.ref?.falling){solid++;ys.push(y)}}
  ok('falling slab is solid where it is, open above and below',solid>0&&solid<tries,`crashes at y ${ys}`);
  const play=shift=>{const g=game([box(0,8,-700,40,8,10,.2),box(-43,45,-1300,18,45,30),box(43,45,-1300,18,45,30)]);g.st.position.set(0,150,0);const tg=g.P.createTarget({kind:'tank',X:30,Z:-640,yaw:1});g.P.dropHazard({X:0,Z:-1300,heading:0});g.P.explode({pos:V(0,17,-690),size:14});g.P.fireMissile({pos:V(20,60,-5),vel:V(0,0,-240),target:tg});
    g.run(3,true,k=>{if(k<200)g.P.gunTick(H,V(0-g.ctx.origin.x,40,g.st.position.z),V(0,-.05,-1),g.st.velocity);if(shift&&k===150)g.shift(-1200,2000)});
    const B=g.P.bodies,O=g.ctx.origin;let h=B.n*1e3+g.P.rounds.n;for(let k=0;k<B.n;k++){const a=B.act[k]*3;h+=(B.p[a]+O.x)*3+B.p[a+1]*7+(B.p[a+2]+O.z)*11}return[h,g.log.impact.length,g.log.explosion.length,tg.position.x+O.x]};
  const A=play(false),C=play(true);ok('shift(-1200,2000) mid-fight gives the same outcome',Math.abs(A[0]-C[0])<1e-3*Math.abs(A[0])&&A[1]===C[1]&&A[2]===C[2]&&Math.abs(A[3]-C[3])<1e-6,`${A.map(x=>x.toFixed(1))} vs ${C.map(x=>x.toFixed(1))}`)}

{ // every direction: crash into a wall, near miss, gate
  let c=0,nm=0,gt=0,miss=0;const N=12;for(let i=0;i<N;i++){const h=i/N*6.283+.1,f=V(-Math.sin(h),0,-Math.cos(h)),r=V(Math.cos(h),0,-Math.sin(h)),go=(cols,o={})=>{const g=game(cols,{stream:true,...o});g.st.velocity.copy(f).multiplyScalar(240);g.st.quaternion.setFromAxisAngle(V(0,1,0),h);return g};
    let g=go([box(f.x*500,60,f.z*500,30,60,.5,h)]);g.run(3);if(g.log.crash?.length===1&&Math.abs(Math.hypot(g.log.crash[0].pos.x,g.log.crash[0].pos.z)-491)<4)c++;
    g=go([box(f.x*500+r.x*14,60,f.z*500+r.z*14,4,60,15,h)]);g.run(3);if(g.log.nearMiss?.length===1&&Math.abs(g.log.nearMiss[0].dist-4)<.2&&!g.log.crash)nm++;
    const G={id:'g'+i,X:f.x*600+r.x*5,Z:f.z*600+r.z*5,y:55,w:40,h:30,heading:i%2?h:h+Math.PI,kind:'bridge'};g=go([],{gates:[G]});g.run(4);if(g.log.gate?.length===1&&Math.abs(g.log.gate[0].dist-10)<.01)gt++;g=go([],{gates:[{...G,X:G.X+r.x*22,Z:G.Z+r.z*22}]});g.run(4);if(!g.log.gate)miss++}
  ok('wall hit at 240 m/s in 12 headings',c===N,`${c}/${N}`);ok('near miss in 12 headings',nm===N,`${nm}/${N}`);ok('gate: once inside, never beside, 12 headings',gt===N&&miss===N,`${gt} counted, ${miss} not`)}

{ // tiles streaming in and out over a 9 km diagonal flight, with late-filled and swapped collider lists
  const R=rng(21),cols=[];for(let i=0;i<900;i++)cols.push(box(R.range(-7000,1000),20,R.range(-7000,1000),6,20,6,R()*3));const g=game(cols,{stream:true});g.st.position.y=200;g.st.velocity.set(-170,0,-170);let mx=0;g.run(37,true,k=>{if(k%600===0)mx=Math.max(mx,g.P.world.cells.size)});const o=g.ctx.origin;
  let want=0;for(const t of g.ctx.world.tiles.values())want+=t.colliders.length;ok('streaming keeps exactly the loaded colliders',g.P.colliderCount===want&&g.P.world.sets.size===50,`${want} colliders in ${g.P.world.sets.size-1} tiles, origin moved to ${o.x},${o.z}`);
  const t=[...g.ctx.world.tiles.values()][20],n=g.P.colliderCount-t.colliders.length;t.colliders=[box(0,250,0,150,2,150)];g.run(.3,false);const h=g.P.raycast(V(t.X-o.x,400,t.Z-o.z),V(0,-1,0),600);ok('replaced collider list is picked up',g.P.colliderCount===n+1&&Math.abs(h?.point.y-252)<1e-6);t.lod=2;t.colliders=[];g.P.onTileLod(t,1);ok('tile:lod empties it',g.P.colliderCount===n)}

{ // terrain: hills, water, runway rule
  const hill=(X,Z,o)=>{o.y=60*Math.exp(-((X-100)**2+(Z+900)**2)/30000);o.kind=Z<-1500?'water':'grass';if(o.kind==='water')o.y=-2.4;return o};let g=game([],{ground:hill}),bad=0;const R=rng(2),e={};
  for(let i=0;i<400;i++){const a=V(R.range(-300,500),R.range(62,300),R.range(-1400,-400)),d=V(R()-.5,-R(),R()-.5).normalize(),h=g.P.raycast(a,d,1500);let t=0;while(t<1500){const y=a.y+d.y*t,q=hill(a.x+d.x*t,a.z+d.z*t,e).y;if(y<q)break;t+=.05}if(!h?t<1499:Math.abs(h.dist-t)>.12)bad++}ok('raycast against hills',bad===0,`${bad} of 400 off`);
  g.st.position.set(100,35,0);g.run(5);ok('flying into a hill crashes',g.log.crash?.length===1&&g.log.crash[0].hit.kind==='ground'&&g.log.crash[0].hit.normal.y<.97,`y=${g.log.crash?.[0].pos.y.toFixed(1)}`);
  g=game([],{ground:hill});g.st.position.set(-400,20,-1300);g.st.velocity.set(0,-12,-220);g.run(4);ok('hitting the water crashes, kind water',g.log.crash?.[0].hit.kind==='water');
  const land=(vy,o={},cols=[],sf='runway')=>{const g=game(cols,{surface:()=>sf,stream:true});g.shift(0,-4800);g.st.position.set(0,12,-4600+4800-g.ctx.origin.z+0);g.st.position.set(0-g.ctx.origin.x,12,4600-g.ctx.origin.z);Object.assign(g.st,{gear:1},o);g.st.velocity.set(0,vy,-75);g.run(4,true,()=>{if(g.st.position.y<2.2&&(g.st.gear>.8)&&g.st.velocity.y>-7.5){g.st.position.y=2.2;g.st.velocity.y=0;g.st.onGround=true}});return g};
  g=land(-3);ok('gear down, 3 m/s sink on the runway: no crash, no scrape',g.st.alive&&g.st.onGround&&!g.log.scrape);g=land(-9);ok('9 m/s sink is a crash or a hard scrape',!!(g.log.crash||g.log.scrape));g=land(-15);ok('15 m/s sink crashes',g.log.crash?.length===1);g=land(-4,{gear:0});ok('gear up belly landing scrapes',g.st.alive&&g.log.scrape?.length>0);
  g=land(-3,{},[{...box(0,1.5,4325,3,1.5,3),kind:'prop'}]);ok('wreck on the runway still counts while rolling',g.log.crash?.length===1&&g.log.crash[0].hit.collider.kind==='prop')
  g=game([],{surface:()=>'runway'});g.st.onGround=true;g.st.gear=1;g.st.velocity.set(0,0,-60);g.st.position.y=2.2;g.run(5);ok('five seconds of taxiing: no events',!g.log.crash&&!g.log.scrape&&!g.log.nearMiss)}

{ // ground targets, flak, drone
  const g=game();g.st.position.set(0,120,0);g.st.velocity.set(0,0,0);const t=g.P.createTarget({kind:'sam',X:0,Z:-700,yaw:.6}),far=g.P.createTarget({kind:'radar',X:200,Z:-700}),d=V();ok('targets stand on the ground and are listed',g.P.targets.includes(t)&&Math.abs(t.position.y-1.8)<1e-6);
  for(let k=0;k<4;k++)g.run(.05,false,()=>{d.copy(t.position).sub(g.st.position).normalize();d.y+=.0045;g.P.fireGun(g.st.position,d)});g.run(1.2,false);ok('cannon hits kill a SAM launcher',!t.alive&&g.log.targetDestroyed?.length===1&&!g.P.targets.includes(t),`hp ${t.hp}, explosions ${g.log.explosion?.map(e=>e.size.toFixed(0))}`);ok('the radar 200 m away is unharmed',far.alive&&far.hp===60);
  const m=g.P.createTarget({kind:'convoy',X:-300,Z:-900}),j=g.P.createTarget({kind:'tank',X:-292,Z:-900});g.P.fireMissile({pos:V(0,110,-10),vel:V(0,0,-200),target:m});g.run(6,false);ok('missile kills a truck and hurts the tank beside it',!m.alive&&j.hp<120,`tank hp ${j.hp.toFixed(0)}, alive ${j.alive}`);
  let n=0;while(g.P.createTarget({kind:'aaa',X:900+n*20,Z:0}))n++;ok('no more than 12 alive',g.P.groundTargets.filter(t=>t.alive).length===12);const sets=g.P.world.sets.size,c=g.P.groundTargets.length;far.remove();far.remove();ok('remove() cleans up and may be called twice',g.P.world.sets.size===sets-1&&g.P.groundTargets.length===c-1);
  const f=game();f.st.position.set(0,150,0);f.st.velocity.set(0,0,-200);const G=f.P.createTarget({kind:'aaa',X:300,Z:-1500});let shots=0;f.run(9,true,k=>{const D=G.position.distanceTo(f.st.position);if(k%11===0&&D<1500&&G.alive){const T=D/900,a=f.st.position.clone().addScaledVector(f.st.velocity,T).sub(G.position);a.y+=4.9*T*T;f.P.fireFlak({pos:G.position.clone().add(V(0,2.5,0)),dir:a});shots++}});
  const fl=(f.log.explosion||[]).filter(e=>e.kind==='flak'),hits=(f.log.jetHit||[]).filter(e=>e.kind==='flak');ok('aimed flak bursts around the jet and hurts',fl.length>shots*.9&&hits.length>5&&hits.every(e=>e.dist<14&&e.damage<=.18),`${shots} shells, ${fl.length} bursts, ${hits.length} hurt, mean damage ${(hits.reduce((s,e)=>s+e.damage,0)/hits.length).toFixed(3)}`);
  const w=game();w.st.position.set(0,300,0);w.st.velocity.set(0,0,0);const dr=w.P.createDrone(),own=dr.onHit;dr.onHit=(a,i)=>{dr.hp-=a;own(a,i);if(dr.hp<=0){dr.alive=false;dr.object.visible=false}};dr.position.set(0,300,-500);dr.object.position.copy(dr.position);dr.velocity.set(60,0,0);w.P.targets.push(dr);w.P.fireMissile({pos:V(0,298,-9),vel:V(0,0,-200),target:dr});w.run(14,false,()=>{if(dr.alive){dr.position.addScaledVector(dr.velocity,H);dr.object.position.copy(dr.position)}});ok('drone dies, its wreck falls and explodes on the ground',!dr.alive&&w.log.explosion?.some(e=>e.pos.y<5),`explosions at y ${w.log.explosion?.map(e=>e.pos.y.toFixed(0))}`)
  const k=game();k.st.position.set(0,200,0);k.st.velocity.set(0,0,-230);k.P.lethalMiss=0;const S=k.P.createTarget({kind:'sam',X:150,Z:-2600});k.run(4);const dir=V(),p=S.muzzle(V(),dir);k.P.fireMissile({pos:p,dir,quat:new THREE.Quaternion().setFromUnitVectors(V(0,0,-1),dir),owner:'hostile'});k.run(6);ok('SAM leaves its raised tube from standstill and reaches the jet',dir.y>.9&&(k.log.jetHit?.length>0||k.log.crash),`tube elevation ${(Math.asin(dir.y)*57.3).toFixed(0)} deg, jetHit ${k.log.jetHit?.map(e=>e.dist.toFixed(1))}`)}

{ // shapes: smooth normals must agree with the winding
  let bad=0,tri=0;const a=V(),b=V(),c=V(),n=V();const vn=Object.keys(PARTS),gs=[...geometries(),missileGeometry(),...vn.map(k=>PARTS[k](true)),droneGeometry(true),...vn.map(k=>PARTS[k](false)),droneGeometry(false)],nm=[...NAMES,'missile',...vn,'drone',...vn.map(k=>k+'-low'),'drone-low'],per=[];for(const g of gs){const p=g.attributes.position,N=g.attributes.normal;per.push(p.count/3);for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1).sub(a);c.fromBufferAttribute(p,i+2).sub(a);b.cross(c);if(b.length()<1e-9)continue;tri++;n.fromBufferAttribute(N,i).add(a.fromBufferAttribute(N,i+1)).add(a.fromBufferAttribute(N,i+2));if(n.dot(b)<0)bad++}}ok('normals match winding',bad===0,`${bad} of ${tri}; ${per.map((v,i)=>nm[i]+' '+v).join(', ')}`)}

{ // cost
  const R=rng(4),cols=[];for(let i=0;i<16;i++)for(let k=0;k<40;k++)cols.push(box(R.sign()*R.range(58,200),R.range(5,80),-i*200-R()*199,R.range(3,20),R.range(5,80),R.range(3,20),R.range(-.3,.3)));for(let i=0;i<16;i++)for(let k=0;k<60;k++)cols.push(box(R.range(-55,55),1,-i*200-R()*199,1,.8,2.3,R()*3));
  const g=game(cols);const fill=()=>{while(g.P.debrisCount<600)g.P.spawnDebris({pos:V(R.range(-60,60),R.range(2,90),R.range(-900,-100)),vel:V(0,-10,-40),count:20,size:1.2,spread:20,material:['concrete','metal','glass'][g.P.debrisCount%3]})};fill();g.run(.5,false);fill();
  const time=(n,f)=>{const t=process.cpuUsage().user;for(let i=0;i<n;i++)f();return(process.cpuUsage().user-t)/n/1000}; // CPU time: the machine is sharedg.st.position.set(0,60,-200);g.st.velocity.set(0,0,0);
  let awake=0;const B=g.P.bodies,b=time(240,()=>{fill();B.step(H);B.step(H)});for(let k=0;k<B.n;k++)if(B.state[B.act[k]]===1)awake++;ok('600 bodies under 1.5 ms per frame (2 steps)',b<1.5,`${b.toFixed(2)} ms, ${awake} awake at the end`);
  let j=0;const f=time(240,()=>{fill();for(let s=0;s<2;s++){g.st.position.z-=2;g.st.speed=240;g.P.gunTick(H,g.st.position,V(0,0,-1),g.st.velocity);g.P.step(H)}g.P.update(1/60);if(++j%100===0)g.st.position.z=-200});console.log(`     whole module, 600 bodies + cannon + jet contact + instance upload prep: ${f.toFixed(2)} ms per frame, ${g.P.colliderCount} colliders`);
  const d=time(20,()=>{const c=tile(cols.slice(0,100));g.P.world.addSet(c);g.P.world.removeSet(c)});console.log(`     add+remove a tile of 100 colliders: ${d.toFixed(3)} ms`)}
void sdBox;console.log(`${fails?fails+' FAILED':'all passed'} in ${((performance.now()-T0)/1000).toFixed(1)} s`);process.exit(fails?1:0);
