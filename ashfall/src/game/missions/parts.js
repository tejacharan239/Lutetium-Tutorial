// The building blocks of every mission. A part is (S, p) => {got, total, update(dt)}: update returns true when done, a text when failed.
// S is the session (see missions.js): places, spawned groups, protected assets, markers, radio. p are the parameters from the mission sheet.
// Per-frame code allocates nothing; `note` and `clock` are what the HUD shows under the objective.
import {HALF,RUNWAY} from '../../core/map.js';
import {clamp} from '../../core/rng.js';
import {BASE} from './places.js';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),pct=(n,cache={})=>k=>cache[k]??=`${n} ${k} %`;
const over=(S,y=120)=>{const j=S.jet;return Math.abs(S.X-RUNWAY.X)<220&&S.Z<RUNWAY.Z0&&S.Z>RUNWAY.Z1&&(j.onGround||j.position.y<y)};
const COARSE=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;

export const PARTS={
  takeoff(S){const st={got:0,total:0,note:COARSE?'PUSH THE THROTTLE LEVER UP':'HOLD SHIFT, THEN W TO CLIMB',update(){if(S.jet.speed>70)st.note=S.jet.onGround?'CLIMB':'';return!S.jet.onGround&&S.jet.position.y>45}};return st},

  /** Destroy a group. also: other groups that must be there. wake: seconds after which silenced launchers come back on. */
  kill(S,p){const a=S.group(p.group);for(const g of p.also||[])S.group(g);let idle=0,was=-1,out=0;const st={got:0,total:a.length,clock:p.wake||undefined,update(dt){let left=0;
      for(const t of a)if(t.alive){left++;S.mark(t.isTarget?'ground':'air',t)}st.got=a.length-left;if(was!==st.got){was=st.got;idle=0}
      if(p.wake&&st.clock>0&&(st.clock-=dt)<=0){st.clock=undefined;S.awake=true;S.say(p.wakeSay||'THEIR SPARE RADAR IS ON. THE LAUNCHERS CAN SEE AGAIN.')}
      // never stuck: a vehicle that nobody can hit moves to better ground, a drone that is lost comes to the player
      if((idle+=dt)>150){idle=60;for(const t of a)if(t.alive&&t.isTarget)S.move(t);else if(t.alive){t.cX=S.X;t.cZ=S.Z}if(!out++)S.say('KESTREL, THE TARGET IS MOVING TO OPEN GROUND. MARKER UPDATED.')}
      return left?false:true}};return st},

  /** Vehicles on a road to a place they must not reach. */
  convoy(S,p){const W=S.route(p.route),P=W.pts,K=p.kinds||['convoy','tank','convoy','convoy'],v=(p.speed||9)/(1+.2*S.M.ease),cum=[0];for(let i=1;i<P.length;i++)cum.push(cum[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const len=cum[cum.length-1],o={X:0,Z:0,h:0};
    const at=s=>{s=clamp(s,0,len-.1);let i=1;while(i<cum.length-1&&cum[i]<s)i++;const k=(s-cum[i-1])/(cum[i]-cum[i-1]),a=P[i-1],b=P[i];o.X=a[0]+(b[0]-a[0])*k;o.Z=a[1]+(b[1]-a[1])*k;o.h=Math.atan2(-(a[0]-b[0]),-(a[1]-b[1]));return o};
    const goal=Math.min(len*.22,p.stop??110),from=Math.min(len-K.length*24-4,goal+(p.time||110)*v),L=[];K.forEach((k,i)=>{const s=from+i*24;at(s);const t=S.ground(k,o.X,o.Z,o.h,{speed:v});if(t)L.push({t,s})});
    const say=[p.half||'THEY ARE HALF WAY TO THE BRIDGE.',p.last||'THEY ARE ALMOST THERE. STOP THEM NOW.'];let told=0;
    const st={got:0,total:L.length,items:L,name:W.name,dist:0,update(dt){let left=0,lead=1e9;for(let i=0;i<L.length;i++){const e=L[i],t=e.t;if(!t.alive)continue;left++;
          let stop=false;for(let k=0;k<i;k++){const q=L[k];if(q.t.alive&&!q.halt)continue;const d=e.s-q.s;if(d>0&&d<17)stop=true}e.halt=stop; // wrecks and halted trucks block the road
          if(stop){t.speed=0;t.velocity.set(0,0,0)}else{e.s-=v*dt;at(e.s);t.X=o.X;t.Z=o.Z;t.yaw+=wrap(o.h-t.yaw)*Math.min(1,dt*3);t.set.colliders[0].yaw=t.yaw;t.speed=v;lead=Math.min(lead,e.s)}
          S.mark('ground',t)}
        st.got=L.length-left;st.dist=lead<1e8?Math.max(0,Math.ceil((lead-goal)/10)*10):-1;
        if(lead<1e8){const f=(lead-goal)/(from-goal);if(told<1&&f<.55){told=1;S.say(say[0])}else if(told<2&&f<.2){told=2;S.say(say[1])}if(lead<=goal&&left)return p.fail||'THE CONVOY REACHED THE BRIDGE'}
        return!left}};return st},

  /** One gap at a time: first to a point on its axis with room to line up, then through it. */
  gates(S,p){const seen=new Set(),near=[];let q=null,leg=0,from=null,drop=0;const st={got:0,total:p.n||3,note:'',gate:null,
      hit(){if(st.got<st.total){st.got++;if(q)seen.add(q);q=null;if(st.got===(p.collapse??-1))drop=1}},
      update(dt){if(st.got>=st.total)return true;if(!q){q=next();st.gate=q;leg=0;if(!q)return true}if(drop>0&&(drop-=dt)<=0)S.hazard(p.collapseSay,q);guide();st.note=leg===2?'STAY LEVEL THROUGH THE GAP':'LINE UP ON THE MARKER FIRST';return false}};
    function next(){near.length=0;const x=S.X,z=S.Z,v=S.jet.velocity,s=Math.max(1,Math.hypot(v.x,v.z));for(const g of S.ctx.world.gates||[]){const dx=g.X-x,dz=g.Z-z,d=Math.hypot(dx,dz);if(d<1100||seen.has(g)||S.PL.tall(g.X,g.Z)||g.w<27||g.h<15||Math.abs(g.X)>HALF-1500||Math.abs(g.Z)>HALF-1500)continue;near.push([d*(1.35-.5*(dx*v.x+dz*v.z)/(d*s))+Math.max(0,Math.hypot(g.X-BASE.X,g.Z-BASE.Z)-7000),g])}near.sort((a,b)=>a[0]-b[0]);return near[0]?.[1]||null}
    const ends=[{X:0,Z:0,k:1},{X:0,Z:0,k:-1}],ok=e=>Math.abs(e.X)<HALF-700&&Math.abs(e.Z)<HALF-700;
    function guide(){const x=S.X,z=S.Z;if(!leg){for(const e of ends){e.X=q.X+Math.sin(q.heading)*e.k*1500;e.Z=q.Z+Math.cos(q.heading)*e.k*1500}const da=Math.hypot(ends[0].X-x,ends[0].Z-z),db=Math.hypot(ends[1].X-x,ends[1].Z-z);from=(da<db&&ok(ends[0]))||!ok(ends[1])?ends[0]:ends[1];leg=1}
      const e=from,fx=-Math.sin(q.heading)*e.k,fz=-Math.cos(q.heading)*e.k,al=(q.X-x)*fx+(q.Z-z)*fz,side=(x-q.X)*-fz+(z-q.Z)*fx,v=S.jet.velocity,on=(v.x*fx+v.z*fz)/Math.max(1,Math.hypot(v.x,v.z));
      if(leg===1&&al>700&&(Math.hypot(e.X-x,e.Z-z)<450||(Math.abs(side)<120+al*.2&&on>.8)))leg=2; // near the point, or already on the axis: show the gate
      if(leg===2&&(al<-60||(al<450&&(Math.abs(side)>140||on<.6))||al>2600)){if(al<-60)leg=0;else leg=0;return} // missed or turned away: line up again
      const h=q.heading+(e.k<0?Math.PI:0);if(leg===1)S.mark('lineup',null,e.X,200,e.Z,null,h);else S.mark('gate',null,q.X,q.y,q.Z,null,h,q.w,q.h)}
    return st},

  /** Fly to a place, or along a line of points. below: stay under radar. photo: low and close counts. */
  goto(S,p){const L=p.river?S.river(p.river):[S.place(p.at)],rad=p.rad||900;let i=0;const st={got:0,total:L.length>1?L.length:0,note:p.note||'',clock:p.limit,update(dt){if(st.clock!==undefined&&(st.clock-=dt)<=0)return p.late||'TOO LATE';
      while(i<L.length){const q=L[i],d=Math.hypot(q.X-S.X,q.Z-S.Z);const v=S.jet.velocity,past=L.length>1&&i<L.length-1&&d<1500&&(q.X-S.X)*v.x+(q.Z-S.Z)*v.z<0;if(d<rad&&(!p.alt||S.jet.position.y<p.alt+(q.y||0))||past){i++;st.got=i;continue}
        S.mark('goal',null,q.X,(q.y||0)+(p.show||60),q.Z,p.tag||null);if(p.alt&&d<rad)st.note=p.low||'LOWER';else st.note=p.below?(S.R.radar>.12?'THEY CAN SEE YOU. GO LOWER':'STAY BELOW 100 M'):p.note||'';return false}
      if(p.photo){S.R.fxFlash?.();S.toast('PICTURE TAKEN',500)}return true}};return st},

  /** Get away from a place, or shoot down whoever follows. */
  away(S,p){const A=S.place(p.at),a=p.group?S.group(p.group):[],far=p.dist||4200,st={got:0,total:a.length,note:'',update(){let left=0;for(const t of a)if(t.alive){left++;S.mark('air',t)}st.got=a.length-left;S.mark('home',null,RUNWAY.X,20,BASE.Z,null);
      const d=Math.hypot(S.X-A.X,S.Z-A.Z);st.note='OUTRUN THEM TOWARDS HOME, OR FIGHT';return a.length&&!left||d>far}};return st},

  /** Keep something alive while drones come in waves. waves: [{air, guard, at (0..1 of the way) | gap (seconds), bearing, say}]. */
  guard(S,p){const A=S.asset(p.asset),W=p.waves,isPath=!!A.path,name=pct(p.short||'HOSPITAL');let i=0,wait=W[0].gap??4,live=null,low=false,got=0;const total=W.reduce((s,w)=>s+w.air+(w.guard||0),0),all=[];
    const st={got:0,total,asset:A,note:'',clock:undefined,update(dt){A.go=true;let left=0;for(const t of all)if(t.alive){left++;S.mark('air',t)}st.got=all.length-left;S.mark('friend',null,A.X,A.y+12,A.Z,p.tag||null,0,0,0,A);
        st.note=name(Math.max(0,Math.round(A.hp*20)*5));if(!A.alive)return p.fail||'IT WAS DESTROYED';if(!low&&A.hp<.5){low=true;S.say(p.lowSay||'IT CANNOT TAKE MUCH MORE.')}
        if(i<W.length){const w=W[i];if(w.at!==undefined?S.F.progress(A)>=w.at:(left===0&&(wait-=dt)<=0)){for(const t of S.wave(w,A))all.push(t);for(const l of w.say||[])S.say(l);i++;left++;wait=W[i]?.gap??5}}
        if(isPath){if(A.arrived)S.R.drones.calm();return A.arrived}return i>=W.length&&!left}};return st},

  /** A low pass over the runway: rearm, repair. */
  home(S,p){const st={got:0,total:0,note:p.note||'BELOW 100 M, ALONG THE RUNWAY',update(){S.mark('home',null,RUNWAY.X,20,BASE.Z,null);return over(S)}};return st},

  /** A real landing, coached step by step. After two missed approaches, or a minute and a half, a low pass will do. */
  land(S,p){let end=null,leg=0,miss=0,t=0,down=false;const E=[{X:RUNWAY.X,Z:RUNWAY.Z0+2500,h:0},{X:RUNWAY.X,Z:RUNWAY.Z1-2500,h:Math.PI}];const st={got:0,total:0,note:'',down(){down=true},leg:()=>leg,end:()=>end,update(dt){t+=dt;const j=S.jet;if(down||j.onGround&&S.R.air)return true;
        if(!end){const ok=e=>Math.abs(e.Z)<HALF-900,d=e=>Math.hypot(e.X-S.X,e.Z-S.Z);end=!ok(E[0])?E[1]:!ok(E[1])||d(E[0])<=d(E[1])?E[0]:E[1];leg=1}
        const f=end.h?1:-1,to=(end.h?RUNWAY.Z1:RUNWAY.Z0),al=(to-S.Z)*f,side=Math.abs(S.X-RUNWAY.X),on=Math.abs(wrap(j.track-end.h))<.5; // al: metres before the threshold
        if(leg===1){S.mark('lineup',null,end.X,150,end.Z,null,end.h);st.note='FLY TO THE START OF THE APPROACH';if(al>900&&(Math.hypot(S.X-end.X,S.Z-end.Z)<520||side<al*.18&&on&&al<2900))leg=2}
        else{S.mark('home',null,RUNWAY.X,5,to+f*350,null);const thr=S.ctx.input.throttle;
          st.note=j.phase==='land'?'HANDS OFF THE STICK. IT LANDS ITSELF':thr>.2&&j.speed>128?(COARSE?'PULL THE THROTTLE LEVER DOWN':'HOLD Z: THROTTLE DOWN'):side>90?'LINE UP WITH THE RUNWAY':al>750?'HOLD THIS LINE':j.position.y>105?'NOW GO DOWN BELOW 100 M':'KEEP IT STRAIGHT';
          if(al<-(RUNWAY.Z0-RUNWAY.Z1)+300||side>700||al>-200&&!on&&al<1200){leg=0;end=null;miss++;if(miss===1)S.say('GO AROUND, KESTREL. TAKE YOUR TIME.')}}
        if((miss>1||t>100)&&!st.easy){st.easy=true;S.say('THE WIND IS BAD. A LOW PASS OVER THE RUNWAY WILL DO.')}
        return!!st.easy&&t>8&&over(S,90)}};return st},
};
