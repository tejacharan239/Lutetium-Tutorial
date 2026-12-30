// Collision, rigid bodies, projectiles and destruction. See CONTRACT.md; the maths lives in the sibling files.
import {Vector3,Quaternion} from 'three';
import {CollisionWorld,Hit} from './collide.js';
import {Bodies} from './bodies.js';
import {Rounds,Sparks,Flares,Missiles,hitSphere} from './ballistics.js';
import {createJetContact} from './jetcontact.js';
import {createHazards} from './hazards.js';
import {createVisuals} from './visuals.js';
import {createTargets,PART0,DRONE} from './targets.js';
import {T} from './geometry.js';
import {rng} from '../core/rng.js';

const NONE=[];
export function createPhysics(ctx){
  const W=new CollisionWorld(ctx.origin||{x:0,z:0},ctx.world?.ground?(X,Z,o)=>ctx.world.ground(X,Z,o)||o:null),floor=(x,z)=>W.height(x,z),rand=rng(0x5eed),B=new Bodies(W,640,rand),Fl=new Flares(24,floor),M=new Missiles(W,Fl,14,rand),R=new Rounds(W,420,rand),S=new Sparks(520,rand,floor);
  W.addSet({X:0,Z:0,get colliders(){return ctx.airport?.colliders||NONE}},null); // absolute already; re-read when the airport changes it
  const hit=new Hit(),jc=createJetContact(ctx,W),density=Math.min(1.25,Math.max(.4,ctx.q?.particles??1));
  const v=new Vector3(),u=new Vector3(),r=new Vector3(),nrm=new Vector3(),q=new Quaternion(),ZERO=new Vector3(),emit=(n,d)=>ctx.events.emit(n,d);
  const near=[],queue=Array.from({length:16},()=>({t:0,pos:new Vector3(),size:0,kind:''})),broken=[],smokers=[];let budget=0,sparkBudget=0,bump=0,gunAcc=0,now=0,crashed=false;

  // ---- debris
  const o={};
  function piece(x,y,z,vx,vy,vz,spread,size,material,heat=0,tint=0,life){for(const k in o)delete o[k];const a=size*.5*(.65+rand()*.7);
    Object.assign(o,{x,y,z,vx:vx+(rand()-.5)*2*spread,vy:vy+(rand()-.4)*2*spread,vz:vz+(rand()-.5)*2*spread,heat,tint,life:life??(5+rand()*5)});
    if(material==='glass'){const s=Math.min(.45,a);o.type=rand()<.5?T.GLASS1:T.GLASS2;o.hx=o.hz=s*.8;o.hy=.012;o.sx=s;o.sz=s*(.7+rand()*.6);o.sy=.02;o.density=2500;o.e=.12;o.mu=.4;o.spin=14}
    else if(material==='metal'){if(a>.35&&rand()<.38){const w=a*.3;o.type=T.GIRDER;o.sx=o.sy=w;o.sz=a*1.7;o.hx=o.hy=w*.5;o.hz=o.sz*.95;o.density=1100;o.spin=4}
      else{o.type=T.SHEET;o.sx=a;o.sz=a*(.6+rand()*.8);o.sy=a*.8;o.hx=a*.85;o.hz=o.sz*.85;o.hy=Math.max(.04,a*.2);o.density=190;o.spin=9}o.e=.3;o.mu=.45}
    else{const big=a>.2;if(big&&rand()<.3){o.type=T.SLAB;o.sx=a*1.25;o.sz=a*(.8+rand()*.7);o.sy=a*(.18+rand()*.12);o.hx=o.sx*.85;o.hz=o.sz*.85;o.hy=o.sy}
      else{o.type=big?T.LUMP1:T.LUMP2;o.sx=a*(.8+rand()*.5);o.sy=a*(.6+rand()*.5);o.sz=a*(.8+rand()*.6);o.hx=o.sx*.62;o.hy=o.sy*.62;o.hz=o.sz*.62}o.density=2300;o.e=.22;o.spin=size>1?3.5:8}
    return B.spawn(o)}
  const debris=(x,y,z,vx,vy,vz,spread,size,material)=>piece(x,y,z,vx,vy,vz,spread,size,material);
  // What comes off a collider when it is hit.
  function shed(c){if(c?.kind==='ground')return'concrete';if(c?.ref?.isTarget)return'metal';const k=c?.ref?.style||c?.ref?.kind||c?.kind||'',z=rand();if(c?.kind==='prop'||/crane|cable|truss|car|bus|truck|water|sign|lamp/.test(k))return z<.85?'metal':'glass';
    if(k==='glass')return z<.5?'glass':z<.78?'metal':'concrete';if(k==='brick')return z<.9?'brick':'metal';return z<.8?'concrete':z<.92?'metal':'glass'}
  const under=H=>H.surface==='water'?'water':/grass|park|sand|field|dirt|mud|hill|forest|beach/.test(H.surface||'')?'dirt':'asphalt'; // what a hit on the terrain threw up
  const mat=m=>m==='brick'?'concrete':m,tint=m=>m==='brick'?1:0;

  const Hz=createHazards(ctx,W,B,{hit:new Hit(),debris,thud:(x,y,z,size)=>emit('impact',{pos:new Vector3(x,y,z),normal:new Vector3(0,1,0),kind:'debris/concrete',size,material:'concrete'})}),V=createVisuals(ctx,B);
  const smokeBody=(i,wd)=>{if(i<0)return;const t=ctx.smoke?.trail?.({color:0x15120f,width:wd,life:7});if(t)smokers.push({i,trail:t,type:B.type[i]})};
  const Tg=createTargets(ctx,W,B,{targets:R.targets,inst:V.inst,solid:V.solid,show:V.show,streak:V.streak,later,smokeBody,explode:d=>explode(d),sparks:(n,x,y,z)=>S.burst(n,x,y,z,0,3,0,12,.5,.03)});
  B.onSplash=(i,speed,x,y,z)=>{if(budget>=1&&B.rad[i]>.35&&speed>4){budget-=1;emit('impact',{pos:new Vector3(x,y,z),normal:new Vector3(0,1,0),kind:'water',size:Math.min(6,B.rad[i]*1.5+speed*.03),material:'water'})}};

  B.onHit=(i,speed,x,y,z,nx,ny,nz,box)=>{const t=B.type[i],a=i*3;if(t>=T.SEG1&&t<=T.JIB){Hz.landed(i,speed,x,y,z);if(speed>8&&sparkBudget>0&&t===T.JIB){sparkBudget-=14;S.burst(14,x,y+.1,z,nx*5,ny*5+2,nz*5,5,.9,.035)}return}
    if((t===T.GLASS1||t===T.GLASS2)&&speed>6){broken.push(i);return}
    if(t===DRONE&&speed>10&&B.life[i]>B.age[i]){B.life[i]=B.age[i];later(.01,v.set(x,y+1,z),9,'vehicle')}
    const metal=t===T.SHEET||t===T.GIRDER||t===T.ENGINE||t>=T.WRECK;
    if(metal&&speed>7&&sparkBudget>0){const n=t===T.WRECK||t===T.ENGINE?16:4;sparkBudget-=n;S.burst(n,x+nx*.05,y+ny*.05,z+nz*.05,B.v[a]*.45+nx*speed*.25,B.v[a+1]*.3+ny*speed*.3+1.5,B.v[a+2]*.45+nz*speed*.25,3+speed*.12,.75,.03)}
    if(budget>=1&&B.rad[i]>.5&&speed>6){budget-=1;emit('impact',{pos:new Vector3(x,y,z),normal:new Vector3(nx,ny,nz),kind:metal?'debris/metal':'debris/concrete',size:Math.min(5,B.rad[i]*1.3+speed*.03),material:metal?'metal':'concrete'})}};

  // ---- projectiles
  const DMG={gun:10,missile:140};
  // A target with onHit() keeps its own hit points; otherwise they are counted here.
  function hurt(t,damage,info){if(t.alive===false)return;if(t.onHit)t.onHit(damage,info);else if(typeof t.hp==='number'&&(t.hp-=damage)<=0)t.alive=false}
  const isJet=t=>!!t&&(t.isPlayer||t===ctx.jet?.state);
  R.onImpact=(H,rico,sp,dx,dy,dz,own)=>{const N=H.normal,p=H.point,g=H.box?null:under(H),m=g||shed(H.collider),hard=g?'concrete':mat(m),tg=H.collider.ref;if(own!==1&&tg?.isTarget&&tg.alive)hurt(tg,DMG.gun,{pos:p.clone(),kind:'gun',owner:own?'friend':'player'});
    emit('impact',{pos:p.clone(),normal:N.clone(),kind:(rico?'ricochet/':'bullet/')+m,size:rico?.5:1,material:m,collider:H.collider});if(g==='water'||g==='dirt'&&!rico)return;
    const n=hard==='metal'||rico?7:3,c=dx*N.x+dy*N.y+dz*N.z;S.burst(n,p.x+N.x*.05,p.y+N.y*.05,p.z+N.z*.05,(dx-1.7*c*N.x)*26,(dy-1.7*c*N.y)*26,(dz-1.7*c*N.z)*26,9,.42,.022);
    if(!rico&&rand()<.55*density)piece(p.x+N.x*.3,p.y+N.y*.3,p.z+N.z*.3,N.x*9,N.y*9+3,N.z*9,5,.16+rand()*.4,hard,0,tint(m),3)};
  R.onTarget=(t,x,y,z,own)=>{const p=new Vector3(x,y,z);S.burst(8,x,y,z,0,2,0,14,.4,.03);emit('impact',{pos:p,normal:new Vector3(0,0,1),kind:'hit/metal',size:1,material:'metal',target:own?null:t});hurt(t,DMG.gun,{pos:p,kind:'gun',owner:own===1?'hostile':own?'friend':'player'})};
  R.testJet=(x,y,z,vx,vy,vz,dt,flak)=>{const j=ctx.jet?.state;if(!j?.alive)return -1;const t=hitSphere(x-j.position.x,y-j.position.y,z-j.position.z,vx-j.velocity.x,vy-j.velocity.y,vz-j.velocity.z,flak?5:3,dt);if(t>=0&&!flak)emit('jetHit',{damage:.035,pos:new Vector3(x,y,z),owner:'hostile',kind:'gun',dist:0});return t};
  function fireGun(origin,dir,inherit=ZERO,opt){R.fire(origin.x,origin.y,origin.z,dir.x,dir.y,dir.z,inherit.x,inherit.y,inherit.z,opt?.owner==='hostile'?1:opt?.owner==='friend'?2:0,opt?.muzzle,opt?.sigma)}
  // Cadence helper: call every step/frame while the trigger is held; spaces rounds along the path flown so they never clump.
  function gunTick(dt,origin,dir,inherit=ZERO,firing=true,rps=100){if(!firing){gunAcc=0;return 0}gunAcc+=dt*rps;let n=0;while(gunAcc>=1&&n<8){gunAcc-=1;const back=gunAcc/rps;v.copy(origin).addScaledVector(inherit,-back);const l=1/dir.length(),k=(1050*back)*l;v.x+=(dir.x*k)+inherit.x*back;v.y+=(dir.y*k)+inherit.y*back;v.z+=(dir.z*k)+inherit.z*back;fireGun(v,dir,inherit);n++}return n}

  // Anti-aircraft shell burst: a small black puff that hurts within 14 m.
  R.onBurst=(x,y,z)=>{const j=ctx.jet?.state,p=new Vector3(x,y,z);emit('explosion',{pos:p,size:3,kind:'flak',power:3,normal:null,owner:'hostile',material:null});S.burst(7,x,y,z,0,0,0,30,.28,.04);
    if(j?.alive&&ctx.mode==='fly'){v.copy(j.position).sub(p);const D=v.length();if(D<14){const f=1-D/14;if(j.omega){j.omega.x+=(rand()-.5)*f*.7;j.omega.z+=(rand()-.5)*f*1.6}j.velocity.addScaledVector(v,f*3/(D||1));emit('jetHit',{damage:.02+.16*Math.pow(f,1.3),pos:p,owner:'hostile',kind:'flak',dist:D})}}};
  /** One anti-aircraft shell: every one a tracer, time fuzed for its closest approach to the jet (or `fuse` seconds). {pos,dir,vel?,fuse?,sigma?} */
  function fireFlak({pos,dir,vel=ZERO,fuse,sigma=.006}){const j=ctx.jet?.state,mv=900;let f=fuse;if(!f){f=2.6+rand()*.8;if(j?.alive){const l=1/dir.length();u.copy(dir).multiplyScalar(mv*l).add(vel).sub(j.velocity);v.copy(j.position).sub(pos);const t=v.dot(u)/u.lengthSq();if(t>.25&&t<3.6&&v.addScaledVector(u,-t).length()<90){const d=mv*t;f=t*(Math.exp(.00062*d)-1)/(.00062*d)*(.97+rand()*.07)}}}
    const i=R.fire(pos.x,pos.y,pos.z,dir.x,dir.y,dir.z,vel.x,vel.y,vel.z,1,mv,sigma);R.hot[i]=1;R.fuse[i]=f;return f}

  function fireMissile(d){const own=d.owner||'player',j=ctx.jet?.state,tg=d.target||(own==='hostile'?j:null);const m=M.launch(d.pos,d.vel||ZERO,d.quat,tg,own,d);if(!m)return null;m.trail=ctx.smoke?.trail?.({color:0xe4ddd4,width:own==='player'?1.1:1.4,life:5})||null;emit('missile',{phase:'launch',owner:own,missile:m});return m}
  M.onEnd=(m,why,pos,H,t)=>{let struck=null;const p=pos.clone(),j=ctx.jet?.state,atJet=isJet(t)&&j;emit('missile',{phase:'end',why,owner:m.owner,missile:m,miss:m.miss});if(why==='expire'){explode({pos:p,size:5,kind:'missile',owner:m.owner,debris:0});return}
    if(why==='target'&&t&&t!==j&&!t.life)struck=t;
    if(struck)hurt(t,DMG.missile,{pos:p,kind:'missile',owner:m.owner});
    explode({pos:p,size:H?13:11,kind:'missile',owner:m.owner,hit:H,exclude:struck});
    if(atJet&&why==='target'&&P.lethalMiss>0&&j.alive&&p.distanceTo(j.position)<P.lethalMiss)crash({kind:'missile',point:p,collider:null})};
  function addFlare({pos,vel}){const f=Fl.add(pos,vel||ZERO);f.trail=ctx.smoke?.trail?.({color:0xf2ece2,width:.8,life:3.5})||null;return f}
  // Best target in a cone: smallest angle, then distance. For lock-on and the HUD.
  function acquire(origin,dir,cone=.35,range=2600){let b=null,s=1e9;const l=dir.length();for(const t of P.targets){if(t.alive===false)continue;v.copy(t.position).sub(origin);const d=v.length();if(d>range||d<30)continue;const a=Math.acos(Math.min(1,Math.max(-1,v.dot(dir)/(d*l))));if(a>cone)continue;const k=a/cone+d/range*.6;if(k>=s)continue;v.multiplyScalar(1/d);if(W.cast(hit,origin.x,origin.y,origin.z,v.x,v.y,v.z,d-(t.radius||2)-3,0))continue;s=k;b=t}return b}
  const threat={missile:null,dist:0,eta:0};
  function incoming(){const j=ctx.jet?.state;let b=null,s=1e9;for(const m of M.a){if(!m.on||m.owner!=='hostile'||!isJet(m.target)||m.decoy)continue;const d=m.position.distanceTo(j.position);if(d<s){s=d;b=m}}if(!b)return null;threat.missile=b;threat.dist=s;threat.eta=s/Math.max(50,v.copy(b.velocity).sub(j.velocity).length());return threat}

  // ---- destruction
  function later(t,pos,size,kind){for(const e of queue)if(e.t<=0){e.t=t;e.pos.copy(pos);e.size=size;e.kind=kind;return}}
  // power (default = size) scales the impulse, which falls off with the square of the distance.
  function explode(d){const pos=d.pos,size=d.size||10,power=d.power??size,kind=d.kind||'blast',p=pos.clone();
    const h=d.hit||W.overlap(hit,p.x,p.y,p.z,Math.max(1.5,size*.45)),wet=h?.surface==='water',gy=W.height(p.x,p.z),bv=d.vel||ZERO;if(h)nrm.copy(h.normal);else nrm.set(0,0,0);
    for(let k=0;k<B.n;k++){const i=B.act[k],a=i*3,st=B.state[i];if(st===3)continue;const x=B.p[a]-p.x,y=B.p[a+1]-p.y,z=B.p[a+2]-p.z,d2=x*x+y*y+z*z;if(d2>size*size*36)continue;
      const m=1/B.im[i],area=B.kd[a+1]*m/.69,l=1/Math.sqrt(d2+.01),J=Math.min(power*37000*area/(d2+1),m*85);if(J*B.im[i]<.15)continue;B.wake(i);const g=B.rad[i]*.25;B.impulse(i,x*l*J,y*l*J,z*l*J,(rand()-.5)*g,(rand()-.5)*g,(rand()-.5)*g)}
    const j=ctx.jet?.state;if(j?.alive&&ctx.mode==='fly'){v.copy(j.position).sub(p);const D=v.length();if(D<size*11){const dv=Math.min(26,power*190/(D*D+20));j.velocity.addScaledVector(v,dv/(D||1));if(j.omega){const k=dv*.05;j.omega.x+=(rand()-.5)*k;j.omega.y+=(rand()-.5)*k*.6;j.omega.z+=(rand()-.5)*k*2.2}
        if(d.owner!=='player'&&kind!=='crash'&&D<size*1.6)emit('jetHit',{damage:.75*Math.pow(1-D/(size*1.6),1.4),pos:p,owner:d.owner||null,kind,dist:D})}}
    // material thrown out of whatever was hit
    const c=h?.collider||null,air=!h&&/air|drone|vehicle/.test(kind),n=wet?0:d.debris??(h?Math.min(80,size*5)*density:air?18*density:0);for(let k=0;k<n;k++){const m=air?'metal':shed(c),z=rand();piece(p.x+nrm.x*1.2+(rand()-.5)*size*.35,Math.max(gy+.4,p.y+nrm.y*.8+(rand()-.5)*size*.35),p.z+nrm.z*1.2+(rand()-.5)*size*.35,nrm.x*(8+z*20)+bv.x*.8,nrm.y*(8+z*16)+7+bv.y*.8,nrm.z*(8+z*20)+bv.z*.8,11,.25+Math.pow(rand(),2.2)*Math.min(3.4,size*.24),mat(m),rand()<.4?.6+rand()*.4:0,tint(m))}
    S.burst(Math.min(24,size*1.4)*density|0,p.x,p.y,p.z,nrm.x*18,nrm.y*18+4,nrm.z*18,24,1.1,.045);
    // chain: vehicles cook off, loose structures let go
    const g=W.gather(p.x,p.y,p.z,size,size,size,near);let chain=0;for(let k=0;k<g&&chain<3;k++){const b=near[k];if(b.used||b.collider.kind!=='prop'||b.collider.ref?.isTarget)continue;b.used=1;const kd=b.collider.ref?.kind||'';if(/lamp|pole|sign|light|tree|barrier|cone/.test(kd))continue;if(rand()<(/tank|fuel/.test(kd)?1:.4)){chain++;v.set(b.x-W.o.x,b.y,b.z-W.o.z);later(.12+rand()*.55,v,4+rand()*4+(/tank|fuel/.test(kd)?8:0),'vehicle')}}
    Hz.hitBy(p,size);
    emit('explosion',{pos:p,size,kind,power,normal:h?nrm.clone():null,owner:d.owner||null,material:c?shed(c):null,surface:h?.surface||null,vel:d.vel||null});
    for(let i=P.targets.length-1;i>=0;i--){const t=P.targets[i];if(!t)continue;if(t.alive===false||t===d.exclude)continue;const D=Math.max(0,v.copy(t.position).sub(p).length()-(t.radius||2));if(D<size*1.2)hurt(t,DMG.missile*.8*(1-D/(size*1.2)),{pos:p,kind,owner:d.owner||null})} // last: a kill may set off another explode()
  }

  // The jet comes apart: its own meshes as tumbling pieces, engines, skin panels, sparks.
  function crash(h=null){const j=ctx.jet?.state;if(!j||!j.alive||crashed)return false;j.alive=false;const n=h?.normal;
    emit('crash',{pos:j.position.clone(),vel:j.velocity.clone(),hit:h?{point:h.point?.clone()||j.position.clone(),normal:n?n.clone():null,collider:h.collider||null,tile:h.chunk||null,surface:h.surface||null,kind:h.kind||h.collider?.kind}:null});return true}
  // Runs for every crash event, whoever sent it (the rules may end a flight too).
  function wreck(h){const j=ctx.jet?.state;if(!j||crashed)return;crashed=true;const gy=W.height(j.position.x,j.position.z);const n=h?.normal,p=h?.point?h.point.clone():j.position.clone();u.copy(j.velocity);if(n){const vn=u.dot(n);if(vn<0){u.addScaledVector(n,-vn);u.multiplyScalar(.86);u.addScaledVector(n,-vn*.1+3)}}else u.multiplyScalar(.94);
    const w=r.copy(j.omega||ZERO).applyQuaternion(j.quaternion).clone(),Q=j.quaternion,mass=[2300,5200,3600,1300,1300,420,420],base=o;
    const put=(cx,cy,cz,hx,hy,hz,m,type,spread,spin,s,heat)=>{v.set(cx,cy,cz).applyQuaternion(Q);for(const k in base)delete base[k];const rx=v.x,ry=v.y,rz=v.z;const l=1/(v.length()+1);
      return B.spawn(Object.assign(base,{x:j.position.x+rx+(n?n.x*.6:0),y:Math.max(gy+hy+.1,j.position.y+ry+(n?n.y*.6:0)),z:j.position.z+rz+(n?n.z*.6:0),vx:u.x*(.8+rand()*.25)+w.y*rz-w.z*ry+rx*l*spread+(rand()-.5)*spread,vy:u.y+w.z*rx-w.x*rz+(rand()-.3)*spread*1.1,vz:u.z*(.8+rand()*.25)+w.x*ry-w.y*rx+(rand()-.5)*spread,
        hx,hy,hz,sx:s,sy:s,sz:s,density:m/(8*hx*hy*hz),type,qx:Q.x,qy:Q.y,qz:Q.z,qw:Q.w,wx:w.x+(rand()-.5)*spin,wy:w.y+(rand()-.5)*spin,wz:w.z+(rand()-.5)*spin,life:60,pin:type===T.WRECK,e:.25,mu:.5,heat}))};
    for(const s of smokers)s.trail?.stop?.();smokers.length=0;const smoke=smokeBody;
    for(const w2 of V.pieces){const c=w2.centre,f=w2.half,i=put(c.x,c.y,c.z,Math.max(.12,f.x*.72),Math.max(.12,f.y*.62),Math.max(.2,f.z*.8),mass[w2.region],T.WRECK,9,w2.region<3?3.5:8,1,0);w2.body=i;if(w2.region>0&&w2.region<5)smoke(i,2.2)}
    for(const s of[-1,1])smoke(put(s*.7,0,5,.46,.46,2.1,1700,T.ENGINE,12,5,1,1),1.6);
    for(let k=0;k<46*density;k++){v.set((rand()-.5)*9,(rand()-.4)*1.5,(rand()-.5)*14).applyQuaternion(Q);piece(j.position.x+v.x,Math.max(gy+.3,j.position.y+v.y),j.position.z+v.z,u.x*(.5+rand()*.55),u.y+4,u.z*(.5+rand()*.55),15,.3+rand()*rand()*1.6,'metal',rand()<.5?.5+rand()*.5:0,0,16)}
    if(h?.collider&&!/ground|water/.test(h.collider.kind))for(let k=0;k<26*density;k++){const m=shed(h.collider);piece(p.x+n.x,p.y+(rand()-.5)*5,p.z+n.z+(rand()-.5)*4,n.x*14+u.x*.12,4,n.z*14+u.z*.12,10,.25+rand()*rand()*2,mat(m),0,tint(m))}
    S.burst(80*density|0,p.x,p.y,p.z,u.x*.7,u.y*.7+6,u.z*.7,30,1.5,.05);}
  ctx.events.on('crash',e=>wreck(e?.hit));

  ctx.events.on('scrape',e=>{if(e.source==='debris')return;if(e.collider?.kind==='water')return;const j=ctx.jet.state.velocity,n=e.normal,k=14+e.severity*46|0;S.burst(k,e.pos.x,e.pos.y,e.pos.z,j.x*.72+n.x*7,j.y*.6+n.y*7+2,j.z*.72+n.z*7,8+e.severity*8,.6,.03);
    if(!/ground|water/.test(e.collider?.kind))for(let i=0;i<1+e.severity*6;i++){const m=shed(e.collider);piece(e.pos.x+n.x*.5,e.pos.y+n.y*.5,e.pos.z+n.z*.5,j.x*.2+n.x*7,n.y*7+2,j.z*.2,5,.15+rand()*.6,mat(m),0,tint(m))}});

  // Flying into something loose: a jolt and damage by its size, no more than one per 0.35 s.
  function throughDebris(j,dt){bump-=dt;if(bump>0||ctx.mode!=='fly')return;const p=j.position;let ready=false;for(let k=0;k<B.n;k++){const i=B.act[k],a=i*3,z=B.p[a+2]-p.z;if(z>10||z<-11||B.rad[i]<.24||B.age[i]<.7||B.state[i]===3||B.type[i]>=T.SEG1)continue;const x=B.p[a]-p.x,y=B.p[a+1]-p.y;if(x*x+y*y>64)continue;
      if(!ready){q.copy(j.quaternion).invert();ready=true}v.set(x,y,z).applyQuaternion(q);const R2=B.rad[i]*.7;const body=Math.abs(v.x)<.9+R2&&Math.abs(v.y)<.8+R2&&Math.abs(v.z)<8.5,wing=Math.abs(v.x)<5.5&&Math.abs(v.y)<.2+R2&&v.z>-1&&v.z<5;if(!body&&!wing)continue;
      const sev=Math.min(1,B.rad[i]*.4);bump=.35;if(j.omega){j.omega.x+=(rand()-.5)*sev;j.omega.z+=(rand()-.5)*sev*3}u.set(B.p[a],B.p[a+1],B.p[a+2]);B.v[a]+=j.velocity.x*.5;B.v[a+1]+=4;B.v[a+2]+=j.velocity.z*.5;
      emit('scrape',{pos:u.clone(),normal:new Vector3(0,1,0),severity:sev,damage:.02+.12*sev,speed:j.speed,collider:null,source:'debris'});S.burst(18,u.x,u.y,u.z,j.velocity.x*.8,2,j.velocity.z*.8,10,.5,.03);return}}

  const P={targets:R.targets,friends:R.friends,/** friendly aircraft: hostile rounds hit them, nobody can lock them */onDraw:[],/** (streak,dt) once per frame, for lights and flames of other modules */missiles:M.a,flares:Fl.a,hazards:Hz.list,world:W,bodies:B,rounds:R,sparks:S,damage:DMG,lethalMiss:0,stepMs:0,
    /** The jet's wheels carry it right now (or may): terrain contact is left to the jet module. */get onWheels(){return jc.wheels},gates:jc.gates,
    get clearance(){return jc.clearance},get debrisCount(){return B.n},get colliderCount(){return W.count},
    raycast:(a,b,c,d)=>W.raycast(a,b,c,d),sphere:(a,b,c)=>W.sphere(a,b,c),sweep:(a,b,c,d)=>W.sweep(a,b,c,d),
    explode,crash,fireGun,gunTick,fireMissile,fireFlak,createTarget:Tg.createTarget,createDrone:Tg.createDrone,groundTargets:Tg.all,addFlare,acquire,incoming,collapse:Hz.collapse,dropHazard:Hz.dropHazard,
    spawnDebris({pos,vel=ZERO,count=8,size=.6,material='concrete',spread=6,heat=0}){const n=Math.max(1,Math.round(count*density));for(let i=0;i<n;i++)piece(pos.x+(rand()-.5)*size,pos.y+(rand()-.5)*size,pos.z+(rand()-.5)*size,vel.x,vel.y,vel.z,spread,size*(.4+rand()*.9),mat(material),heat,tint(material))},
    onTileAdd(t){W.addSet(t);jc.addGates(t)},
    onTileLod(t){W.addSet(t);jc.addGates(t)},
    onTileRemove(t){W.removeSet(t);jc.dropGates(t);Hz.tileGone(t);const x=t.X-W.o.x,z=t.Z-W.o.z,L=(ctx.world?.tileSize||400)/2;for(let k=B.n-1;k>=0;k--){const i=B.act[k];if(Math.abs(B.p[i*3]-x)<=L&&Math.abs(B.p[i*3+2]-z)<=L&&!B.pin[i])B.kill(i);else if(B.rest[i]===t)B.wake(i)}},
    step(dt){now+=dt;for(const t of R.targets)if(t.glide)t.position.addScaledVector(t.velocity,dt);for(const t of R.friends)t.position.addScaledVector(t.velocity,dt); // flown once per frame by src/bandit, moved on in between so that rounds meet them where they are
      budget=Math.min(8,budget+dt*16);sparkBudget=Math.min(160,sparkBudget+dt*900);W.verify();S.rain=ctx.weather?.rain||0;
      if(ctx.uniforms?.uWind)B.wind=ctx.uniforms.uWind.value;
      Hz.step(dt);Tg.step(dt);const j=ctx.jet?.state;
      if(j){if(ctx.mode==='fly'){const h=jc.step(dt,j,P);if(h)crash(h);if(j.alive)throughDebris(j,dt)}else jc.reset()}
      B.step(dt);while(broken.length){const i=broken.pop();if(!B.state[i])continue;const a=i*3,s=B.s[a];if(s>.14)for(let k=0;k<2;k++)piece(B.p[a],B.p[a+1]+.05,B.p[a+2],B.v[a]*.6,Math.abs(B.v[a+1])*.3+1,B.v[a+2]*.6,2.5,s*.9,'glass',0,0,2.5);B.kill(i)}
      Fl.step(dt);R.step(dt);M.step(dt);S.step(dt);
      for(const e of queue)if(e.t>0&&(e.t-=dt)<=0)explode({pos:e.pos,size:e.size,kind:e.kind,debris:12});
      const t=P.targets;for(let i=t.length-1;i>=0;i--)if(t[i].alive===false){t[i]=t[t.length-1];t.pop()}},
    update(dt){for(const m of M.a)if(m.on&&m.thrust)m.trail?.emit(v.set(0,0,2.1).applyQuaternion(m.quaternion).add(m.position),u.set(0,0,18).applyQuaternion(m.quaternion).addScaledVector(m.velocity,.04));
      for(const f of Fl.a)if(f.on)f.trail?.emit(f.position,u.copy(f.velocity).multiplyScalar(.1));
      for(let k=smokers.length-1;k>=0;k--){const s=smokers[k],i=s.i;if(!B.state[i]||B.type[i]!==s.type||(B.state[i]===2&&(s.idle=(s.idle||0)+dt)>6)){s.trail.stop?.();smokers.splice(k,1);continue}const a=i*3;s.trail.emit(v.set(B.p[a],B.p[a+1]+.3,B.p[a+2]),u.set(B.v[a]*.15,B.v[a+1]*.15+3,B.v[a+2]*.15))}
      V.begin();Tg.draw(dt);for(const f of P.onDraw)f(V.streak,dt);V.update(dt,R,S,Fl,M)},
    // The collision world and hazards are kept in absolute coordinates and need nothing here.
    shift(dx,dz){for(const m of[B,R,S,Fl,M,Tg,jc,V])m.shift(dx,dz);for(const e of queue){e.pos.x+=dx;e.pos.z+=dz}},
    reset(){Hz.clear();Tg.reset();B.clear();R.n=S.n=0;M.clear();for(const f of Fl.a){if(f.on)f.trail?.stop?.();f.on=false}for(const e of queue)e.t=0;for(const s of smokers)s.trail.stop?.();smokers.length=broken.length=0;crashed=false;gunAcc=bump=0;jc.reset();V.reset()}};
  return P}
