// Enemy fighters and wingmen. The agreement with the mission side is API.md. flight.js: how they fly; pilot.js: what they decide; model.js: how they look; here: who fights whom, weapons, damage, falling.
import * as THREE from 'three';
import {rng,clamp,lerp} from '../core/rng.js';
import {HALF} from '../core/map.js';
import {perfFor,makeBody,setBody,stepBody,attitude,frame} from './flight.js';
import {makeMind,sense,steer,endPass,STATE} from './pilot.js';
import {solve} from './aim.js';
import {createRelief} from './relief.js';
import {createModel,NOZ,NOZZ,TIP,GUN} from './model.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),SKILL={rookie:.1,veteran:.5,ace:.85};
/** Numbers the balance hangs on. s = skill 0..1. */
export const TUNE={hp:s=>lerp(270,600,s),range:s=>lerp(800,980,s),settle:s=>lerp(.32,.2,s),burst:s=>lerp(.45,1,s),rest:s=>lerp(2.4,.6,s),bias:s=>lerp(.016,.0035,s),sigma:s=>lerp(.009,.0035,s),cap:s=>Math.round(3+13*s*s),rps:s=>18+20*s*s,bursts:s=>lerp(1.2,3.4,s),
  mslT:s=>lerp(2.6,.6,s),mslRest:s=>lerp(26,11,s),radius:s=>lerp(6.6,5.2,s),assist:.075,missile:.6,decoy:s=>lerp(.34,.78,s),assistK:.65};
const POOL=8,KEEP={jet:null};

export function createBandits(ctx){
  const P=ctx.physics,E=ctx.events,rand=rng(0xBAD1),relief=createRelief(ctx),model=createModel(ctx,POOL),pool=[],a=V(),d=V(),u=V(),q=new THREE.Quaternion(),aim={x:0,y:0,z:-1,t:0},hit={},FW=V(0,0,-1);
  let calm=false,now=0,mslGap=0,token=null,tokenT=0,ids=0,firing=null,lit=0;
  const J=()=>ctx.jet?.state,W={rnd:rand,time:0,player:null,relief,top:relief.top,ground:relief.ground,ax:x=>x+ctx.origin.x,az:z=>z+ctx.origin.z,ceiling:1500,
    /** free distance along a unit direction for a ball of radius r */
    free(x,y,z,dx,dy,dz,max,r){const w=P.world;if(!w?.cast)return max;const h=w.cast(w.hitB||(w.hitB=w.next()),x,y,z,dx,dy,dz,max,r);return h?h.dist:max}};
  W.aimed=b=>{const t=b.m.thr;if(!t)return false;const p=t.position,v=t.velocity,x=b.f.x-p.x,y=b.f.y-p.y,z=b.f.z-p.z;return(v.x*x+v.y*y+v.z*z)/(Math.sqrt((x*x+y*y+z*z)*(v.x*v.x+v.y*v.y+v.z*v.z))||1)>.975};
  W.hidden=b=>{const p=b.m,q=(p.tvx*p.rx+p.tvy*p.ry+p.tvz*p.rz)/p.tV;return -q<.7};
  const los=(b,T,R)=>{const p=T.position,k=1/R,x=(p.x-b.f.x)*k,y=(p.y-b.f.y)*k,z=(p.z-b.f.z)*k;return W.free(b.f.x,b.f.y,b.f.z,x,y,z,Math.max(1,R-16),0)>=R-16.5};

  function make(){let skill=.1;const b={kind:'bandit',glide:true,side:'enemy',friend:false,friendly:false,name:'',style:'rookie',id:ids++,alive:false,falling:false,hp:1,hpMax:1,position:V(),velocity:V(),quaternion:new THREE.Quaternion(),object:new THREE.Object3D(),radius:6,
    get X(){return ctx.absX(b.position.x)},get Z(){return ctx.absZ(b.position.z)},get speed(){return b.f.V},get g(){return b.f.g},get skill(){return skill},set skill(s){s=clamp(+s||0);if(s===skill)return;skill=s;perfFor(s,b.P);b.radius=TUNE.radius(s)},
    get boost(){return b.f.ab},heat:.6,state:'neutral',target:null,targeting:false,smoking:false,burning:false,missiles:0,flares:0,gun:true,seed:0,soot:0,
    f:makeBody(),m:makeMind(),c:{dx:0,dy:0,dz:-1,pull:1,thr:1,ab:0,brake:0,spin:0},P:perfFor(.1),role:'fight',leaving:false,nearD:1e9,nx:0,ny:0,nz:0,hx:0,hy:0,hz:0,saved:false,unseen:0,
    burst:0,rest:0,gunAcc:0,shots:0,hits:0,bursts:0,bx:0,by:0,bz:0,mslT:0,mslRest:0,flT:0,misId:null,losT:0,los:true,last:null,lastT:-99,hurtAcc:0,trail:null,trailK:0,tips:null,fire:null,fallT:0,spin:0,ejectT:0,cookT:0,by:null,px:0,py:0,pz:0,
    onHit(dmg=10,info){hurt(b,dmg,info)},retreat(){b.leaving=true;b.m.t=0;b.m.think=0}};b.object.visible=false;pool.push(b);return b}
  for(let i=0;i<POOL;i++)make();
  const state=(b,s)=>{if(b.state===s)return;const from=b.state;b.state=s;E.emit('banditState',{b,from,to:s})};
  const list=(b,on)=>{const L=b.friend?P.friends:P.targets;if(!L)return;const i=L.indexOf(b);if(on&&i<0)L.push(b);else if(!on&&i>=0)L.splice(i,1)};
  function clean(b){b.trail?.stop();b.trail=null;b.trailK=0;if(b.tips){b.tips[0].stop();b.tips[1].stop();b.tips=null}b.fire?.remove();b.fire=null;b.object.visible=false;b.alive=b.falling=b.targeting=false;list(b,false);if(token===b)token=null;if(firing===b)firing=null}

  function spawn(o={}){const friend=o.side==='friend';let n=0;for(const b of pool)if(b.alive&&b.friend===friend)n++;if(n>=(friend?2:4))return null;const b=pool.find(b=>!b.alive&&!b.falling)||pool.find(b=>!b.alive);if(!b)return null;if(b.falling)clean(b);
    b.friend=b.friendly=friend;b.side=friend?'friend':'enemy';b.style=o.style||(o.skill>.7?'ace':o.skill>.3?'veteran':'rookie');b.skill=o.skill??SKILL[b.style]??.1;b.name=o.name||'';b.hp=b.hpMax=TUNE.hp(b.skill);
    b.missiles=o.missiles??(b.skill>.7?2:b.skill>.3?1:0);b.flares=o.flares??Math.round(lerp(1,5,b.skill));b.gun=o.gun!==false;b.target=o.target===undefined?'player':o.target;
    relief.budget(9);const y=Math.max(o.y??500,relief.top(o.X,o.Z)+70);setBody(b.f,ctx.sceneX(o.X),y,ctx.sceneZ(o.Z),o.heading||0,o.speed||200);b.hx=o.X;b.hy=y;b.hz=o.Z;Object.assign(b.m,makeMind());b.m.cool=0;
    b.alive=true;b.falling=b.leaving=b.smoking=b.burning=b.targeting=false;b.seed=rand();b.soot=0;b.burst=b.gunAcc=b.shots=b.hits=b.bursts=b.mslT=b.flT=b.hurtAcc=b.fallT=b.spin=b.ejectT=b.cookT=0;b.rest=1;b.mslRest=5+rand()*4;b.unseen=0;b.misId=null;b.last=null;b.lastT=-99;b.by=null;b.losT=0;b.role='fight';b.state='neutral';
    sync(b,0);b.object.visible=true;list(b,true);E.emit('banditSpawn',{b});return b}
  function sync(b){const f=b.f;b.position.set(f.x,f.y,f.z);b.velocity.set(f.vx,f.vy,f.vz);attitude(f,b.quaternion,now);b.object.position.copy(b.position);b.object.quaternion.copy(b.quaternion);b.heat=.55+.75*f.ab}

  // ---- damage
  function hurt(b,dmg,info){if(!b.alive)return;const by=info?.owner==='hostile'?'enemy':info?.owner==='friend'?'friend':'player';if(b.friend?by!=='enemy':by==='enemy')return; // nobody is hurt by his own side
    if(info?.kind==='missile'&&dmg>=120)dmg=b.hpMax*(b.skill>.7?TUNE.missile*.8:b.skill>.3?TUNE.missile:rand()<.3?1.2:.8);b.hp-=dmg;b.last=by;b.lastT=now;b.m.hurt=2.5;const h=Math.max(0,b.hp/b.hpMax);b.soot=Math.min(.95,(1-h)*.95);b.hurtAcc+=dmg;const p=info?.pos||b.position;
    P.sparks?.burst(5,p.x,p.y,p.z,b.velocity.x*.8,b.velocity.y*.8+4,b.velocity.z*.8,16,.7,.04);
    if(b.hurtAcc>45){b.hurtAcc=0;P.spawnDebris?.({pos:p,vel:a.copy(b.velocity).multiplyScalar(.78),count:3,size:.55,material:'metal',spread:9,heat:.5})}
    b.f.health=lerp(.74,1,h);b.f.power=lerp(.6,1,h);b.smoking=h<.62;if(h<.3)b.burning=true;b.m.fear=h<.5?lerp(.5,.12,b.skill):0;E.emit('banditHit',{b,by});if(b.hp<=0)kill(b,by,info)}
  function kill(b,by,info,ground=false){if(!b.alive)return;const missile=info?.kind==='missile';b.alive=false;b.hp=0;b.by=by;b.targeting=false;list(b,false);if(token===b)token=null;b.soot=.95;b.smoking=b.burning=true;state(b,'down');E.emit('banditDown',{b,by,pos:b.position.clone()});if(ground)return;
    b.falling=true;b.fallT=0;b.spin=(rand()<.5?-1:1)*(1.6+rand()*3.2);b.object.visible=true;b.f.ab=0;const boom=missile||rand()<.28;b.tumble=boom?1.5+rand()*2:0;b.ejectT=!boom&&b.f.y-b.m.floor>130&&rand()<.65?.7+rand()*.8:0;b.cookT=!boom&&rand()<.4?1.2+rand()*2.5:0;
    if(boom)P.explode?.({pos:b.position.clone(),size:missile?17:14,power:1,kind:'air',owner:'player',vel:b.velocity,debris:20});else E.emit('explosion',{pos:b.position.clone(),size:7,kind:'air',power:0,normal:null,owner:'player',vel:b.velocity,visual:true});
    fireOn(b,3.4)}
  const fireOn=(b,size)=>{b.object.updateMatrixWorld();b.fire?.remove();b.fire=ctx.smoke?.addFire?.({parent:b.object,x:0,y:.2,z:3.2,size,smoke:false})||null};
  const pyres=[];function impact(b,h){const p=h?.point?h.point.clone():b.position.clone(),wet=h?.surface==='water';P.explode?.({pos:p,size:wet?11:17,power:9,kind:'crash',owner:'player',hit:h||undefined,debris:wet?0:16});if(!wet)P.spawnDebris?.({pos:a.copy(p).setY(p.y+2),vel:d.copy(b.velocity).multiplyScalar(.35).setY(14),count:16,size:1.6,material:'metal',spread:17,heat:.7});
    if(!wet){const f=ctx.smoke?.addFire?.({x:p.x,y:p.y+1,z:p.z,size:8,smoke:true,kind:'oil'});if(f)pyres.push({f,t:now+45});if(pyres.length>3)pyres.shift().f.remove()}clean(b)}

  // ---- parachutes
  const chutes=Array.from({length:3},()=>({on:false,t:0,p:V(),v:V(),q:new THREE.Quaternion(),s:V(1,1,1)})),eu=new THREE.Euler();
  function eject(b){const c=chutes.find(c=>!c.on);if(!c)return;c.on=true;c.t=0;c.p.copy(b.position).y+=2;c.v.copy(b.velocity).multiplyScalar(.7);c.v.y+=26;E.emit('banditEject',{b,pos:c.p.clone()});P.sparks?.burst(16,c.p.x,c.p.y,c.p.z,c.v.x,c.v.y-30,c.v.z,6,.5,.05)}
  function fallChutes(dt){const w=ctx.uniforms?.uWind?.value;for(const c of chutes){if(!c.on)continue;c.t+=dt;const o=clamp((c.t-1.1)/.9);if(!c.down){const k=Math.exp(-dt*(.5+3*o));c.v.x=lerp(w?.x||0,c.v.x,k);c.v.z=lerp(w?.z||0,c.v.z,k);c.v.y=lerp(-6.5,c.v.y-9.8*dt*(1-o),o?k:1);c.p.addScaledVector(c.v,dt);const y=P.world?.height?P.world.height(c.p.x,c.p.z):0;if(c.p.y<y){c.p.y=y;c.down=c.t}}
      else if(c.t-c.down>7){c.on=false;c.down=0;continue}
      const l=c.down?1-clamp((c.t-c.down)/2)*.86:1;c.s.set(.12+.88*o,(.3+.7*o)*l,.12+.88*o);c.q.setFromEuler(eu.set(Math.sin(c.t*1.3)*.22*o*l,c.t*.2,Math.cos(c.t*1.05)*.2*o*l))}}

  // ---- weapons
  function shoot(b,T,dt){const m=b.m,f=b.f,s=b.skill,R=m.R,plr=T===W.player;b.targeting=false;b.rest-=dt;b.mslRest-=dt;const quiet=calm||!T||m.blind>0||b.leaving||plr&&(m.cool>0||b.role==='wait'||now<4&&false);
    if(quiet){b.burst=0;m.aimT=0;b.mslT=0;return}
    solve(aim,f.x,f.y,f.z,f.vx,f.vy,f.vz,m.tx,m.ty,m.tz,m.tvx,m.tvy,m.tvz,m.tax,m.tay,m.taz,.3+.6*s);// pulling, the nose stands up to 15 degrees inside the turn, ahead of the path: a good pilot uses it, a beginner aims along the path
    const al=s*.25*clamp(f.n/f.avail),fo=aim.x*f.fx+aim.y*f.fy+aim.z*f.fz,up=aim.x*f.ux+aim.y*f.uy+aim.z*f.uz,sd=aim.x*f.rx+aim.y*f.ry+aim.z*f.rz,ve=Math.atan2(up,fo),er=m.err=Math.hypot(sd,ve-clamp(ve,0,al));
    if((b.losT-=dt)<0&&R<2600&&m.ata<1){b.losT=.25;b.los=los(b,T,R)}
    // guns. A beginner shoots early and wide: tracers past the canopy, seldom a hit
    const tol=lerp(.30,.05,Math.min(1,s/.45)),wide=er>.09?.09/er:1;
    const head=m.tail<-.4,inR=b.gun&&R<TUNE.range(s)&&R>90&&b.los&&(!head||R<760);
    if(b.burst>0){b.burst-=dt;if(er>tol+.08||!inR||b.hits>=TUNE.cap(s)){b.burst=0}else{b.targeting=plr;b.gunAcc+=dt*TUNE.rps(s);const w=TUNE.bias(s);b.bx+=(rand()-.5)*w*dt*9;b.by+=(rand()-.5)*w*dt*9;let n=0;while(b.gunAcc>=1&&n++<3){b.gunAcc--;const back=b.gunAcc/TUNE.rps(s);a.set(GUN[0],GUN[1],GUN[2]).applyQuaternion(b.quaternion).add(b.position);d.set(f.fx+(aim.x-f.fx)*wide+f.rx*b.bx+f.ux*b.by,f.fy+(aim.y-f.fy)*wide+f.ry*b.bx+f.uy*b.by,f.fz+(aim.z-f.fz)*wide+f.rz*b.bx+f.uz*b.by).normalize();a.addScaledVector(d,1050*back);
          firing=b;P.fireGun(a,d,b.velocity,b.friend?GF:GE(s));if(++b.shots%2===0&&P.rounds)P.rounds.hot[P.rounds.n-1]=1}lit=.05}
      if(b.burst<=0){b.rest=TUNE.rest(s)*(.7+.6*rand());m.aimT=0;b.bursts++;if(plr&&b.bursts>=TUNE.bursts(s)*(.7+.6*rand())){b.bursts=0;endPass(b,W)}}}
    else if(inR&&er<tol){m.aimT+=dt;b.targeting=plr;if(m.aimT>TUNE.settle(s)*(s>.6&&R<500?.35:1)&&b.rest<=0){b.burst=TUNE.burst(s)*(.75+.5*rand());b.hits=0;b.gunAcc=1;const w=TUNE.bias(s),g=rand()*6.283,k=w*(.35+rand());b.bx=Math.cos(g)*k;b.by=Math.sin(g)*k;E.emit('banditFire',{b,what:'gun'})}}
    else m.aimT=Math.max(0,m.aimT-dt*2);
    // missiles: only from where the other side has time to answer
    if(b.missiles>0&&b.mslRest<=0&&R>lerp(1050,320,s)&&R<2400&&m.ata<lerp(.25,.95,s)&&b.los&&(m.tail>-.3||s>.45)&&!(plr&&(mslGap>0||P.incoming?.()))){b.mslT+=dt;b.targeting||=plr&&b.mslT>.4;if(b.mslT>TUNE.mslT(s)){b.mslT=0;b.missiles--;b.mslRest=TUNE.mslRest(s)*(.8+.4*rand());if(plr)mslGap=9;
        d.set(m.rx,m.ry,m.rz).lerp(u.set(f.fx,f.fy,f.fz),.4).normalize();q.setFromUnitVectors(FW,d);a.copy(b.position).addScaledVector(d,7);a.y-=1.4;P.fireMissile?.({pos:a,vel:b.velocity,quat:q,target:plr?null:T,owner:b.friend?'friend':'hostile'});E.emit('banditFire',{b,what:'missile'});if(!b.friend)E.emit('missileLaunch',{owner:'hostile',pos:a.clone(),b})}}
    else b.mslT=Math.max(0,b.mslT-dt)}
  const GF={owner:'friend',sigma:.005},ge={owner:'hostile',sigma:.006},GE=s=>{ge.sigma=TUNE.sigma(s);return ge};
  E.on('jetHit',e=>{if(e.kind==='gun'&&e.owner==='hostile'&&firing)firing.hits++});
  /** Missiles on their way: see them (late), throw flares (maybe), break. */
  function watch(b,dt){const m=b.m,s=b.skill;b.flT-=dt;let M=null,md=1.7e3;for(const x of P.missiles)if(x.on&&x.target===b&&!x.decoy){const D=x.position.distanceTo(b.position);if(D<md){md=D;M=x}}
    if(!M){if(m.mis&&!m.mis.on||m.mis?.decoy)m.mis=null;b.misId=null;return}
    if(b.misId!==M.age-now&&(b.misId===null||Math.abs(b.misId-(M.age-now))>.2)){b.misId=M.age-now;b.dull=rand()>lerp(.62,.98,s);m.misT=lerp(1.1,.25,s)*(.7+.6*rand());m.mis=M;m.think=Math.min(m.think,m.misT)}else m.mis=M;
    const eta=md/Math.max(120,a.copy(M.velocity).sub(b.velocity).length());if(m.misT<=0&&!b.dull&&b.flares>0&&b.flT<=0&&eta<lerp(1.3,2.4,s)){b.flares--;b.flT=lerp(1.5,.55,s);for(let i=-1;i<2;i++){a.copy(b.position).addScaledVector(b.velocity,-.02*Math.abs(i));d.copy(b.velocity).multiplyScalar(.72);d.x+=b.f.rx*i*17;d.z+=b.f.rz*i*17;d.y-=9-Math.abs(i)*3;const F=P.addFlare?.({pos:a,vel:d});if(!i&&F&&md>220&&rand()<TUNE.decoy(s))M.decoy=F}E.emit('banditFlare',{b})}}

  // ---- who fights whom
  const live=T=>T&&T.alive!==false&&T.position;
  function targetOf(b,j){let T=b.target==='player'?(j?.alive&&!b.friend?j:null):b.target;if(!live(T)||T.friend===b.friend&&T.kind==='bandit'){T=null;let bd=1e18;for(const o of pool)if(o.alive&&o.friend!==b.friend){const D=o.position.distanceToSquared(b.position);if(D<bd){bd=D;T=o}}if(!b.friend&&j?.alive&&(!T||j.position.distanceToSquared(b.position)<bd*1.4))T=j;b.target=T===j&&j?'player':T}return T}
  function threat(b,j,dt){const m=b.m,f=b.f;let best=null,bs=1250;
    for(let i=-1;i<POOL;i++){const o=i<0?j:pool[i];if(!o?.alive||(i<0?b.friend:o.friend===b.friend))continue;const p=o.position,v=o.velocity,x=f.x-p.x,y=f.y-p.y,z=f.z-p.z,D=Math.sqrt(x*x+y*y+z*z);if(D>bs||D<1)continue;const sp=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z)||1;
      if((v.x*x+v.y*y+v.z*z)/(sp*D)<.87||(f.fx*x+f.fy*y+f.fz*z)/D<.25)continue;bs=D;best=o;m.thC=((v.x-f.vx)*x+(v.y-f.vy)*y+(v.z-f.vz)*z)/D}
    m.thD=bs;if(best){m.thT+=dt;m.thr=best}else if((m.thT=Math.max(0,m.thT-dt*2))<=0)m.thr=null}
  const bad=b=>!b||!b.alive||b.leaving||b.target!=='player';
  function roles(dt){tokenT+=dt;let need=bad(token);if(!need&&(token.m.cool>1||tokenT>16||STATE[token.m.mode]==='defensive'&&token.m.age>2))need=true;if(need){let n=null,bd=1e9;for(const b of pool)if(!b.friend&&!bad(b)&&b!==token&&b.m.cool<=0&&b.m.R<bd){bd=b.m.R;n=b}if(n||bad(token)){token=n;tokenT=0}}
    for(const b of pool)if(b.alive)b.role=b.target!=='player'||b===token||!token?'fight':'wait'}

  // ---- falling out of the sky
  function fall(b,dt){const f=b.f,c=Math.exp(-dt*.35);b.fallT+=dt;const sp=b.spin*Math.min(1,b.fallT*.7),lift=Math.max(0,1-b.fallT*.4)*16;f.vx=f.vx*c+f.ux*lift*dt;f.vz=f.vz*c+f.uz*lift*dt;f.vy=Math.max(-125,f.vy-(9.81+3)*dt+f.uy*lift*dt);f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;const v=f.V=Math.sqrt(f.vx**2+f.vy**2+f.vz**2)||1;
    const A=sp*dt,ca=Math.cos(A),sa=Math.sin(A);frame(f,f.vx/v,f.vy/v,f.vz/v,f.ux*ca+f.rx*sa,f.uy*ca+f.ry*sa,f.uz*ca+f.rz*sa);f.n=0;f.load=0;b.px=b.position.x;b.py=b.position.y;b.pz=b.position.z;sync(b);
    if(b.tumble){q.setFromAxisAngle(u.set(1,.3,0).normalize(),b.fallT*b.tumble);b.object.quaternion.multiply(q)}
    if(b.ejectT&&b.fallT>b.ejectT){b.ejectT=0;eject(b)}
    if(b.cookT&&b.fallT>b.cookT){b.cookT=0;b.tumble=1.2+rand()*2;P.explode?.({pos:b.position.clone(),size:12,power:1,kind:'air',owner:'player',vel:b.velocity,debris:12})}
    touch(b);if(b.falling&&(b.fallT>30||f.y<-20))clean(b)}
  function touch(b){const f=b.f;if(f.y>relief.top(W.ax(f.x),W.az(f.z))+25||!P.sweep)return;const h=P.sweep(a.set(b.px,b.py,b.pz),b.position,b.falling?1:2.2);if(!h||h.collider?.ref===b)return;if(b.alive){const by=now-b.lastT<9&&b.last?(b.last==='enemy'?'ground':b.last):'ground';kill(b,by,null,true)}impact(b,h)}

  // ---- smoke and vapour, drawn by the smoke module
  const COL={1:{color:0xdfe6ea,width:1.9,life:3.2},2:{color:0x4a443e,width:2.2,life:4.5},3:{color:0x14110f,width:3.6,life:6},4:{color:0xe8eef2,width:.5,life:1.1,expand:.5}};
  function trails(b){const cam=ctx.camera.position.distanceToSquared(b.position),near=cam<2.2e7,k=!near?0:b.falling||b.burning?3:b.smoking?2:1;if(k!==b.trailK){b.trail?.stop();b.trail=k?ctx.smoke?.trail?.(COL[k])||null:null;b.trailK=k}
    if(b.trail)b.trail.emit(a.set(0,0,NOZZ+1).applyQuaternion(b.object.quaternion).add(b.position),k>1?d.copy(b.velocity).multiplyScalar(.2):b.velocity);
    const w=b.alive&&b.f.load>.66&&cam<1.4e6;if(w&&!b.tips){b.tips=[ctx.smoke?.trail?.(COL[4]),ctx.smoke?.trail?.(COL[4])];if(!b.tips[0]||!b.tips[1])b.tips=null}else if(b.tips&&(b.f.load<.5||!b.alive)){b.tips[0].stop();b.tips[1].stop();b.tips=null}
    if(b.tips)for(let i=0;i<2;i++)b.tips[i].emit(a.set(i?TIP[0]:-TIP[0],TIP[1],TIP[2]).applyQuaternion(b.quaternion).add(b.position),b.velocity)}
  P.onDraw?.push(streak=>{for(const b of pool){if(!b.object.visible)continue;const o=b.object,D=o.position.distanceToSquared(ctx.camera.position);if(D>2.5e7||!model.seen(o.position))continue;const t=ctx.time,ab=b.f.ab;
      const at=(v,x,y,z)=>v.set(x,y,z).applyQuaternion(o.quaternion).add(o.position);
      if(ab>.04)for(const x of NOZ){const L=(2.2+4.6*ab)*(.9+.2*Math.sin(t*131+x*9+b.id));at(a,x,0,NOZZ);at(d,x,0,NOZZ+L*.45);streak(a.x,a.y,a.z,d.x,d.y,d.z,.26,13*ab,1,.72,.5);at(a,x,0,NOZZ+L*.3);at(d,x,0,NOZZ+L);streak(a.x,a.y,a.z,d.x,d.y,d.z,.3,2.6*ab,1,.42,.14)}
      if(b.alive){if((t*.9+b.seed)%1<.06){at(a,0,1.0,1.5);streak(a.x,a.y,a.z,a.x,a.y+.02,a.z,.2,38,1,b.friend?.5:.05,b.friend?1:.03)}}
      if(b===firing&&lit>0){at(a,GUN[0],GUN[1],GUN[2]-1);at(d,GUN[0],GUN[1],GUN[2]-2.6);streak(a.x,a.y,a.z,d.x,d.y,d.z,.22,60,1,.7,.35)}
      if(b.burning)for(let i=0;i<3;i++){const r=Math.sin(t*(37+i*11)+i*2);at(a,(i-1)*.7,.35,4.6+i*.9);at(d,(i-1)*.8+r*.3,.5+r*.25,8.5+i*1.8+r*1.4);streak(a.x,a.y,a.z,d.x,d.y,d.z,.42+.12*i,3.4+r,1,.38,.09)}}});

  const B={pool,spawn,tune:TUNE,relief,model,chutes,get calmed(){return calm},
    calm(on=true){calm=!!on},
    reset(){for(const b of pool)clean(b);for(const c of chutes)c.on=c.down=false;for(const p of pyres)p.f.remove();pyres.length=0;calm=false;token=firing=null;mslGap=lit=0;relief.clear()},
    shift(dx,dz){for(const b of pool){b.f.x+=dx;b.f.z+=dz;b.m.tx+=dx;b.m.tz+=dz;b.px+=dx;b.pz+=dz;b.position.x+=dx;b.position.z+=dz;b.object.position.x+=dx;b.object.position.z+=dz}for(const c of chutes){c.p.x+=dx;c.p.z+=dz}},
    warm(){model.warm()},
    update(dt){dt*=ctx.timeScale??1;now+=dt;W.time=now;mslGap-=dt;lit-=dt;W.calm=calm;const j=J();W.player=j;W.ceiling=ctx.world?.ceiling??1500;let any=false;
      for(const b of pool)if(b.alive||b.falling){any=true;break}
      if(any&&dt>0){relief.budget(12);roles(dt);
        for(const b of pool){if(b.falling){fall(b,dt);if(b.falling)trails(b);continue}if(!b.alive)continue;const T=targetOf(b,j),f=b.f;
          b.nearD=1e9;for(const o of pool)if(o!==b&&o.alive){const x=o.f.x-f.x,y=o.f.y-f.y,z=o.f.z-f.z,D=x*x+y*y+z*z;if(D<b.nearD){b.nearD=D;b.nx=x;b.ny=y;b.nz=z}}b.nearD=Math.sqrt(b.nearD)||1;b.nx/=b.nearD;b.ny/=b.nearD;b.nz/=b.nearD;
          sense(b,T,dt);threat(b,j,dt);watch(b,dt);steer(b,W,dt);b.px=f.x;b.py=f.y;b.pz=f.z;stepBody(f,b.c,b.P,dt);sync(b);touch(b);if(!b.alive)continue;shoot(b,T,dt);trails(b);
          state(b,b.leaving?'retreat':STATE[b.m.mode]==='offensive'&&b.hp<b.hpMax*.3?'damaged':STATE[b.m.mode]||'neutral');
          if(b.leaving&&(b.m.R>4200||!T&&b.m.age>12||Math.abs(b.X)>HALF-300||Math.abs(b.Z)>HALF-300)){clean(b);E.emit('banditGone',{b})}}}
      for(let i=pyres.length-1;i>=0;i--)if(now>pyres[i].t){pyres[i].f.remove();pyres.splice(i,1)}
      fallChutes(dt);model.begin();for(const b of pool)if(b.object.visible&&(b.alive||b.falling)&&model.seen(b.object.position))model.add(b);for(const c of chutes)if(c.on)model.chute(c.p,c.q,c.s);model.end()},
    /** Where the player's gun must point to hit b: writes a scene position at b's range into out, returns the flight time of a round (s), 0 when out of reach (1100 m) or gone. */
    lead(b,out,from=J()){if(!b?.alive||!from)return 0;const p=from.position,v=from.velocity,R=p.distanceTo(b.position);if(R>1100)return 0;const f=b.f,w=b.velocity,n=f.n,t=solve(hit,p.x,p.y,p.z,v.x,v.y,v.z,b.position.x,b.position.y,b.position.z,w.x,w.y,w.z,f.ux*n,f.uy*n-9.81,f.uz*n,.35);out.set(p.x+hit.x*R,p.y+hit.y*R,p.z+hit.z*R);return t},
    /** Modest help for a thumb: a gun direction close to a bandit's lead point is bent towards it (fully within a degree and a half, fading out at 4.3). dir: unit vector, changed in place. Returns the bandit helped with, or null. */
    assist(origin,dir,from=J()){let best=null,be=TUNE.assist;for(const b of pool){if(!b.alive||b.friend)continue;const t=B.lead(b,u,from);if(!t)continue;u.sub(origin).normalize();const e=Math.acos(clamp(u.dot(dir),-1,1));if(e<be){be=e;best=b;KEEP.x=u.x;KEEP.y=u.y;KEEP.z=u.z}}
      if(best){const x=clamp((TUNE.assist-be)/(TUNE.assist-.026)),k=TUNE.assistK*x*x*(3-2*x);dir.x+=(KEEP.x-dir.x)*k;dir.y+=(KEEP.y-dir.y)*k;dir.z+=(KEEP.z-dir.z)*k;dir.normalize()}return best}};
  return B}
