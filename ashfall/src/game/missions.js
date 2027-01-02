// Runs missions: the campaign (missions/campaign.js) and free patrol, one stage after the other (missions/parts.js).
// Protected aircraft, ferry, hospital: missions/friends.js. Finding places on the map: missions/places.js. Saved progress: missions/save.js.
//
// For the HUD:     M.cur {title,text,why,note,clock,got,total,stage,stages,stageT}, M.markers, M.radio {who,lines...}, M.level, M.done
// For the menus:   M.menu(mode), M.list(), M.go(), M.again(), M.play(n | 'free' | {def,...}), M.duel(opponent,fight)
// Events emitted:  mission {state:'start'|'stage'|'done'|'failed', m}, radio {who,text}, friendHit {kind,hp}
import {HALF,RUNWAY,SPAWN,inAirport} from '../core/map.js';
import {rng,hash} from '../core/rng.js';
import {PAR} from './career.js';
import {CAMPAIGN,FREE,ACTS} from './missions/campaign.js';
import {PARTS} from './missions/parts.js';
import {createPlaces,BASE} from './missions/places.js';
import {createFriends} from './missions/friends.js';
import {progress,better} from './missions/save.js';
import {OPP,FIGHTS,DUELS,DUEL_PAR,WAVES,duelId,duelSheet,jets,wingman,tip} from './missions/fight.js';
import {createChatter} from './missions/chatter.js';
for(const id of DUELS)PAR[id]=DUEL_PAR[id.slice(2)]||[60,110];
for(const d of CAMPAIGN)PAR[d.id]=d.par;for(const k in FREE)PAR[k]=FREE[k](()=>.5,2).par;
const COARSE=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches,FLR=COARSE?'FLR':'R',N=CAMPAIGN.length,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export function createMissions(ctx,R){
  const PL=createPlaces(ctx),F=createFriends(ctx),SV=progress(CAMPAIGN.map(d=>d.id),DUELS),J=()=>ctx.jet.state;
  const M={cur:null,level:0,done:0,markers:[],radio:null,card:null,ease:0,campaign:CAMPAIGN,acts:ACTS,friends:F,places:PL,data:SV.d};
  let pending=null,check=null,part=null,sheet=null,after=null,wait=0,last='',order=[],queue=[],fired=[],away=0,far=0,told={},hz=null,streak=0,idle=true,roam=false,place='';

  // ---------------------------------------------------------------- markers: pooled objects, refilled every frame
  const box=[],MK=M.markers;let mk=0;for(let i=0;i<28;i++)box.push({kind:'',X:0,Z:0,y:0,n:0,target:null,label:null,heading:0,w:0,h:0,asset:null});
  function mark(kind,target,X,y,Z,label=null,heading=0,w=0,h=0,asset=null){if(mk>=box.length)return;const o=box[mk++];o.kind=kind;o.target=target;if(target){const p=target.position;o.X=ctx.absX(p.x);o.Z=ctx.absZ(p.z);o.y=p.y;o.n=mk}else{o.X=X;o.Z=Z;o.y=y;o.n=0}o.label=label;o.heading=heading;o.w=w;o.h=h;o.asset=asset;MK.push(o)}

  // ---------------------------------------------------------------- radio
  const fill=t=>t.replace(/\{(\w+)\}/g,(_,k)=>k==='FLR'?FLR:M.cur?.places[k]?.name||'THE CITY');
  /** first: before everything that still waits. */
  function say(l,first=false){const[who,t]=Array.isArray(l)?l:['TOWER',l],text=fill(t),o={who,text,t:0,dur:Math.max(4.2,1.8+text.length*.068),id:Math.random()};if(first)queue.unshift(o);else if(queue.length<4)queue.push(o)}
  const once=(k,l,every=1e9)=>{if(R.time<(told[k]??-1))return;told[k]=R.time+every;say(l,true)};
  function radio(dt){const r=M.radio;if(r&&(r.t+=dt)>r.dur+(queue.length?0:.8))M.radio=null;if(!M.radio&&queue.length){M.radio=queue.shift();ctx.events.emit('radio',M.radio)}}

  const chat=createChatter(ctx,R,(l,first)=>say(l,first),()=>!!(M.radio||queue.length));

  // ---------------------------------------------------------------- the session handed to the parts
  const S={ctx,R,M,F,PL,X:0,Z:0,jet:null,awake:false,mark,say:l=>say(l),toast:(t,p)=>{R.score+=p;R.addToast(t,p)},
    place(k){const m=M.cur;if(m.places[k])return m.places[k];const g=/^(\w+)0$/.exec(k);if(g){const a=S.group(g[1]),t=a[0];if(t)return{X:t.X,Z:t.Z,y:t.y}}if(m.def.assets?.[k])return S.asset(k);return m.places.A||{X:0,Z:0}},
    route(k){const p=M.cur.places[k];return p?.pts?p:road(S.r)},river(k){const m=M.cur;return m.river||=river(m.places[k],S.r)},ground(kind,X,Z,yaw,o){const t=ctx.physics.createTarget?.({kind,X,Z,yaw,...o});if(!t)return null;if(kind==='aaa')R.guns.push(t);M.cur.ents.push(t);return t},
    /** A named group from the mission sheet; made when first asked for. */
    group(name){const m=M.cur;if(m.live[name])return m.live[name];const g=m.def.groups[name],a=m.live[name]=[];if(!g)return a;
      if(g.air)for(const d of air(g))a.push(d);
      else if(g.jet){const h=J().track??J().heading;for(const b of jets(S,g.jet,{dist:g.behind||g.ahead||3600,turn:g.behind?Math.PI:g.at?Math.atan2(-(S.place(g.at).X-S.X),-(S.place(g.at).Z-S.Z))-h:0,y:g.alt||420}))a.push(b)}
      else{const p=S.place(g.at);let base=null;for(const kind of g.ground){const c=base||p,s=PL.spot(S.r,c.X,c.Z,base?90:g.rad||400,m.used,g.gap||60)||PL.spot(S.r,p.X,p.Z,1600,m.used,40);if(!s)continue;if((g.gap||60)<40)base=s;m.used.push(s);const t=S.ground(kind,s.X,s.Z,S.r()*6.28);if(t){t.link=g.link||null;a.push(t)}}}
      return a},
    /** The enemy moves a vehicle nobody can hit. */
    move(t){for(const k in M.cur.live){const a=M.cur.live[k],i=a.indexOf(t);if(i<0)continue;const s=PL.spot(S.r,t.X,t.Z,700,M.cur.used,60);if(!s)return;const n=S.ground(t.kind,s.X,s.Z,S.r()*6.28);if(!n)return;n.link=t.link;n.hp=Math.min(n.hp,t.hp);a[i]=n;t.remove();return}},
    asset(name){const m=M.cur;if(m.assets[name])return m.assets[name];const kind=m.def.assets[name],soft=1/(1+.35*M.ease),p=m.places.A;let A;
      if(kind==='transport'){const Q=bay();A=F.add(kind,{X:Q.X,Z:Q.Z,y:430,heading:Math.atan2(Q.X-Q.s*3000,Q.Z-RUNWAY.Z0-2300),speed:104,soft,go:false,path:[[Q.s*3300,RUNWAY.Z0+2100,330],[Q.s*700,RUNWAY.Z0+3300,265]]})}
      else if(kind==='ferry'){const L=PL.lane(S.r,p.X,p.Z,2300)||{X:p.X,Z:p.Z,h:-1.57,path:[[p.X,p.Z],[p.X+2000,p.Z]]};A=F.add(kind,{X:L.X,Z:L.Z,heading:L.h,speed:14.5,soft,go:false,y:PL.height(L.X,L.Z),path:L.path});A.speed=0}
      else if(kind==='depot'){const d=PL.depot(S.r);A=F.add(kind,{X:d.X,Z:d.Z,heading:0,soft})}
      else{const s=PL.spot(S.r,p.X,p.Z,350,m.used,70)||p;m.used.push(s);A=F.add(kind,{X:s.X,Z:s.Z,y:PL.height(s.X,s.Z),heading:S.r()*6.28,soft})}
      return m.assets[name]=A},
    /** One wave of raiders: w {air, guard, ace, side, far}. They fly at the asset; `guard` ones hunt the player. */
    wave(w,A){const a=A.h+(w.side||1)*(A.path?1.25:.75)+(S.r()-.5)*.5,D=w.far||2700,X=A.X-Math.sin(a)*D,Z=A.Z-Math.cos(a)*D,alt=Math.max(A.path&&A.kind==='transport'?A.y-20:250,A.y+40),out=[];
      for(const d of R.drones.spawn(w.air,X,Z,{rad:160,alt,prey:A}))out.push(d);if(w.guard)for(const d of R.drones.spawn(w.guard,X,Z,{rad:330,alt:alt+60,cX:A.X,cZ:A.Z}))out.push(d);
      if(w.jet)for(const b of jets(S,w.jet,{dist:w.jetFar||3600,turn:(w.side||1)*.9,y:Math.max(420,alt+120)}))out.push(b);if(w.wing&&!R.wing?.alive)R.wing=wingman(S,out.find(b=>b.kind==='bandit')||null);
      if(w.ace)for(const d of R.drones.spawn(1,X,Z,{rad:420,alt:alt+90,ace:true,cX:A.X,cZ:A.Z}))out.push(d);
      R.missiles=Math.min(R.maxMissiles,R.missiles+2);R.flares=Math.min(R.maxFlares,R.flares+1);return out},
    hazard(l,avoid){hz={t:7,n:0,l,avoid}}};
  /** The river as a list of points to fly along, ending at the place. */
  function river(g,r){const w=PL.river(r,g),o=[];if(w){for(let i=0,s=1e9;i<w.pts.length;i++){if(i)s+=Math.hypot(w.pts[i][0]-w.pts[i-1][0],w.pts[i][1]-w.pts[i-1][1]);if(s>820||i===w.pts.length-1){o.push({X:w.pts[i][0],Z:w.pts[i][1],y:0});s=0}}}else o.push({X:g.X,Z:g.Z,y:0});return o}
  function bay(){let s=1;const w=k=>{let c=0;for(const z of[3500,4600,5700])if(PL.at(k*6200,z)==='water')c++;return c};if(w(-1)>w(1))s=-1;return{s,X:s*6200,Z:4600}}
  function road(r,loose){const w=PL.route(r,loose);if(w)return w;const s=PL.spot(r,RUNWAY.X-2600,RUNWAY.Z1,1500)||{X:-2600,Z:3800},p=[];for(let i=0;i<80;i++)p.push([s.X,s.Z+i*14]);return{pts:p,len:1100,X:s.X,Z:s.Z,name:'THE AIRPORT ROAD'}}
  function air(g){const j=J(),h=j.track??j.heading,fx=-Math.sin(h),fz=-Math.cos(h);let X,Z,o={alt:g.alt,rad:g.rad,calm:g.calm,ace:g.ace};
    if(g.behind){X=S.X-fx*g.behind;Z=S.Z-fz*g.behind;o.cX=S.X;o.cZ=S.Z;o.rad=140}else if(g.ahead){X=S.X+fx*g.ahead-fz*600;Z=S.Z+fz*g.ahead+fx*600;const m=HALF-1200;X=Math.max(-m,Math.min(m,X));Z=Math.max(-m,Math.min(m,Z));o.rad=300}else{const p=S.place(g.at);X=p.X;Z=p.Z}
    return R.drones.spawn(g.air,X,Z,o)}

  // ---------------------------------------------------------------- a mission from its sheet
  function make(def,o={}){const seed=o.seed??(Math.random()*1e9|0),r=rng(hash(seed,17)),m={def,id:def.id,n:o.n??-1,type:def.id,title:def.title,places:{},live:{},assets:{},ents:[],used:[],seed,r,t:o.t||0,stat:{hits:0,shots:0,locked:0,scrapes:0,hp:1,dmg:0,ghit:0,mhit:0,evaded:0,...o.stat},waves:0,tries:o.tries||0,
      stage:o.stage||0,stages:def.stages.length,text:'',why:'',note:'',clock:undefined,dist:-1,got:0,total:0,stageT:0,medal:'',bonus:0};
    for(const k in def.places||{}){const q=def.places[k];m.places[k]=q[0]==='route'?road(r,!(o.n>=0)):PL.site(r,q[0],{...q[1]})}return m}
  const aim=m=>{const p=m.places.A;if(p?.pts){const e=p.pts[Math.min(p.pts.length-1,80)];return{X:e[0],Z:e[1]}}if(p)return p;if(m.def.assets?.relief)return bay();return null};
  const face=(X,Z,q,h=0)=>q?Math.atan2(-(q.X-X),-(q.Z-Z)):h;
  function spawnOf(m){if(m.def.start==='runway')return SPAWN;if(m.def.start==='duel'){const a=m.places.A,h=m.places.h;return{X:a.X+Math.sin(h)*1700,Z:a.Z+Math.cos(h)*1700,y:Math.max(620,PL.height(a.X,a.Z)+520),heading:h,speed:215,ground:false}}if(m.def.start==='river'){const L=m.river||=river(m.places.A,m.r);if(L.length>2){const a=L[0],b=L[1];return{X:a.X,Z:a.Z,y:130,heading:face(a.X,a.Z,b),speed:190,ground:false}}}const X=RUNWAY.X,Z=RUNWAY.Z1-1200;return{X,Z,y:230,heading:face(X,Z,aim(m)),speed:190,ground:false}}

  /** n (0..11) | 'free' | {def,seed,stage,...}. Starts at once. */
  M.play=(what,o={})=>{roam=what==='free';let m;if(what==='free'){m=null}else m=typeof what==='number'?make(CAMPAIGN[what],{n:what,...o}):make(what.def||what,o);
    pending=m||'free';check=null;after=null;M.card=null;const s=m?o.spawn||spawnOf(m):o.air?ctx.AIR_SPAWN:SPAWN;ctx.start(s);const w=o.wx??(m?m.def.wx:undefined);if(w!==undefined)ctx.weather.set(w);return m};
  /** From the start of the stage that went wrong, in the air near it, with full stores. */
  M.planned=()=>pending;
  M.retry=()=>{if(isDuel(sheet)){const d=sheet.def.duel;return M.duel(d.opp,d.fight)}if(!check)return roam?M.play('free',{air:true}):M.again();const c=check;M.play(c.def?c:'free',{...c,tries:c.tries+1,t:c.t+15})};
  M.again=()=>{if(isDuel(sheet))return M.retry();if(sheet&&sheet.n>=0)M.play(sheet.n);else if(sheet)M.play({def:sheet.def},{seed:sheet.seed,air:true});else M.play(M.next)};
  // ---- dogfights: a sheet made on the spot, another place and another sky every time
  const SKY=[175,100,235,330,430,62,205,380,490];let sky=Math.floor(Math.random()*SKY.length);
  M.duel=(opp,fight,o={})=>{const seed=o.seed??(Math.random()*1e9|0),r=rng(hash(seed,3)),def=duelSheet(opp,fight,r),A=PL.arena(r,place);place=A.kind;sky=(sky+1)%SKY.length;SV.d.pick=def.id;SV.save();
    const m=make(def,{seed,spawn:null});m.places.A=A;m.places.h=r()*6.283;m.where=A.name;pending=m;check=null;after=null;M.card=null;roam=false;ctx.start(spawnOf(m));ctx.weather.set(o.wx??SKY[o.seed===undefined?sky:seed%SKY.length]);return m};
  M.duelInfo=(o,f)=>({w:0,l:0,s:0,medal:'',t:0,wave:0,...SV.d.duel[duelId(o,f)]});M.OPP=OPP;M.FREE=FREE;M.FIGHTS=FIGHTS;
  /** Which opponent to suggest: the first one not yet beaten. */M.suggest=()=>{for(const o in OPP)if(!M.duelInfo(o,'one').w&&!M.duelInfo(o,'two').w)return o;return'ace'};
  const rec=m=>SV.d.duel[m.id]||={w:0,l:0,s:0,medal:'',t:0,wave:0},isDuel=m=>!!m?.def.duel;
  /** A fight is over. how: win | loss | draw. Surviving is measured in waves. */
  function book(m,how){if(!isDuel(m)||m.booked)return;m.booked=how;const e=rec(m);if(m.def.duel.fight==='survive'){const w=m.waves,k=w>=WAVES[2]?'gold':w>=WAVES[1]?'silver':w>=WAVES[0]?'bronze':'';m.record=w>e.wave;e.wave=Math.max(e.wave,w);e.l++;e.s=w?0:e.s+1;if(k){m.medal=k;R.career.award(k);if(!e.medal||better({medal:e.medal},{medal:k}).medal!==e.medal)e.medal=k}}
    else if(how==='win'){e.w++;e.s=0;const b=better(e.medal?{medal:e.medal,t:e.t}:null,{medal:m.medal||'bronze',t:Math.round(m.t)});e.medal=b.medal;e.t=b.t}else if(how==='loss'){e.l++;e.s++}else e.s++;SV.save()}
  // ---- after a reload (sync.js): the flight that was interrupted
  /** What it takes to go on with this flight, as plain data; null when there is nothing to go on with. */
  M.flight=()=>{if(after)return null;const m=M.cur||sheet;if(isDuel(m))return M.cur?{duel:[m.def.duel.opp,m.def.duel.fight]}:null;if(check&&check.n>=0&&M.cur){const{def,...c}=check;return{mission:c}}return roam?{free:1}:null};
  let back=null,updated=false;/** Offer it on the title screen. */
  M.offer=(f,upd)=>{updated=upd;back=null;if(Array.isArray(f?.duel)&&Object.hasOwn(OPP,f.duel[0])&&Object.hasOwn(FIGHTS,f.duel[1]))back={go:()=>M.duel(f.duel[0],f.duel[1]),head:`DOGFIGHT: ${OPP[f.duel[0]].name}, ${FIGHTS[f.duel[1]].name}`,text:'The fight starts again from the merge.'};
    else if(f?.free)back={go:()=>M.play('free',{air:true}),head:'FREE PATROL',text:'You go on in the air.'};
    else if(f?.mission){const c=f.mission,d=CAMPAIGN[c.n],s=c.spawn,F1=Number.isFinite;if(d&&M.unlocked(c.n)&&c.stage>=0&&c.stage<d.stages.length&&s&&[s.X,s.Z,s.heading,c.seed,c.t].every(F1)&&Math.abs(s.X)<HALF&&Math.abs(s.Z)<HALF)back={go:()=>M.play(c.n,c),head:d.title,text:c.stage?`You go on at part ${c.stage+1} of ${d.stages.length}.`:'You start at the beginning of the mission.'}}};
  M.save=()=>SV.save();M.ids=CAMPAIGN.map(d=>d.id);M.duelIds=DUELS;
  M.free=o=>M.play('free',o);
  const SPECIAL=3,open0=(a,b)=>{for(let i=0;i<N;i++)if((CAMPAIGN[i].act===SPECIAL)===a&&!SV.d.done[CAMPAIGN[i].id]&&i!==b)return i;return-1},count=a=>CAMPAIGN.filter(d=>(d.act===SPECIAL)===a&&SV.d.done[d.id]).length;
  /** What to fly next: campaign and special flights take turns. after: the one just flown. */
  const nextOf=after=>{const sp=after===undefined?count(true)<count(false):CAMPAIGN[after].act!==SPECIAL;for(const k of[sp,!sp]){const i=open0(k,after);if(i>=0&&(k||M.unlocked(i)))return i}return'free'};
  Object.defineProperty(M,'next',{get:()=>nextOf()});
  /** What the big button does in the menus. */
  M.go=()=>{const c=M.card;if(c?.kind==='done'&&isDuel(c.m))return M.retry();if(c?.kind==='done')return M.play(c.n>=0?nextOf(c.n):M.next);if(ctx.mode==='home'){if(back)return back.go();return M.play(M.next)}return M.retry()};

  // ctx.start(spawn) without a plan (tests, screenshots): the next campaign mission, from wherever the spawn is.
  M.reset=spawn=>{clear();M.radio=null;queue.length=0;MK.length=0;told={};chat.reset();far=away=0;hz=null;after=null;M.card=null;M.done=0;streak=0;part=null;M.cur=null;S.awake=false;M.ease=0;S.jet=J();sync();
    idle=ctx.mode==='home'&&!pending;if(idle){if(spawn&&!spawn.ground){F.warm();R.bandits.warm?.();PL.work()}return} // loading screen (its test picture shows one of each model) or a start without a plan
    begin()};
  function begin(){const n=M.next,p=pending||(typeof n==='number'?make(CAMPAIGN[n],{n}):'free');pending=null;if(p==='free'){R.maxMissiles=6;sheet=null;M.level=1;wait=1.5;order=[]}else start(p)}
  ctx.events.on('mode',e=>{if(e.mode==='fly'&&idle){idle=false;F.clear();begin()}});
  const sync=()=>{S.X=ctx.absX(J().position.x);S.Z=ctx.absZ(J().position.z)};
  function clear(soft){const m=M.cur||sheet;F.clear();R.drones.reset();R.bandits.reset();R.hold=false;R.focus=R.wing=null;if(m){for(const t of m.ents)if(!soft||t.alive)t.remove?.();for(const t of m.ents){const i=R.guns.indexOf(t);if(i>=0)R.guns.splice(i,1)}m.ents.length=0;m.live={};m.assets={};m.used.length=0}endPart()}

  function start(m){sheet=M.cur=m;M.level=m.def.level??Math.min(8,1+M.done);M.ease=isDuel(m)?Math.min(3,rec(m).s):m.n>=0?Math.min(3,SV.d.fails[m.id]||0):m.tries;if(R.maxMissiles!==(m.def.stores||6)){R.maxMissiles=m.def.stores||6;R.missiles=Math.min(R.missiles,R.maxMissiles)}R.armor=(m.def.armor??.7)*(1-.12*Math.min(3,M.ease));after=null;m.stage=Math.min(m.stage,m.stages-1);
    if(m.stage===0)R.addToast(isDuel(m)?m.where:m.title,0,true);ctx.events.emit('mission',{state:'start',m});stage()}
  function stage(){const m=M.cur,d=m.def.stages[m.stage];S.jet=J();sync();m.stageT=0;away=0;far=1e9;fired=(d.beats||[]).map(()=>false);S.awake=false;S.r=m.r=rng(hash(m.seed,m.stage,m.tries));
    if(!isDuel(m))remember(m,d);for(const a of d.assets||[])S.asset(a);if(d.do!=='kill')for(const g of d.also||[])S.group(g);
    endPart();part=PARTS[d.do](S,d);if(part.name&&m.places.A)m.places.A.name=part.name;m.text=fill(d.text);m.why=fill(d.why||'');sync2(m);
    queue.length=0;if(M.radio)M.radio.dur=Math.min(M.radio.dur,Math.max(M.radio.t,2.4));if(m.tries&&m.stage>0&&!m.greeted)say(['TOWER',m.tries>1?'TAKE IT SLOWLY, KESTREL. ONE THING AT A TIME.':'ONCE MORE, KESTREL. SAME PLAN.']);m.greeted=true;for(const l of d.say||[])say(l);ctx.events.emit('mission',{state:'stage',m})}
  const sync2=m=>{m.got=part.got;m.total=part.total;m.note=part.note||'';m.clock=part.clock;m.dist=part.dist??-1;m.meter=part.meter||null;m.action=part.action||''};
  /** The flare button belongs to the mission: water, a marker, a parachute. */M.act=()=>{if(!M.cur||!part?.act)return false;part.act();return true};const endPart=()=>{const p=part;part=null;p?.end?.()};

  const towers=(X,Z,q)=>{for(let k=0;k<9;k++)if(PL.tall(X+((q?.X??X)-X)*k/8,Z+((q?.Z??Z)-Z)*k/8))return true;return false}; // skyscrapers here or on the way
  /** Where to start again if this stage goes wrong: where the jet is now, but high enough, and not on top of the enemy. */
  function remember(m,d){const j=J();let sp;if(!m.stage)sp=m.n>=0?spawnOf(m):j.onGround?SPAWN:null;
    if(!sp){const q=d.do==='land'||d.do==='home'?{X:BASE.X,Z:BASE.Z}:d.at&&!/0$/.test(d.at)?S.place(d.at):aim(m);let X=S.X,Z=S.Z;if(q){const dx=X-q.X,dz=Z-q.Z,l=Math.hypot(dx,dz)||1,min=d.do==='home'||d.do==='land'?3400:2400;if(l<min){X=q.X+(l<50?0:dx/l)*min;Z=q.Z+(l<50?1:dz/l)*min}}
      const lim=HALF-1100;X=Math.max(-lim,Math.min(lim,X));Z=Math.max(-lim,Math.min(lim,Z));if(inAirport(X,Z,300)&&!m.stage){X=RUNWAY.X;Z=RUNWAY.Z1-1200}sp={X,Z,y:Math.max(PL.height(X,Z)+(towers(X,Z,q)?520:270),Math.min(700,j.position.y)),heading:face(X,Z,q,j.track??j.heading),speed:190,ground:false}}
    check={def:m.def,n:m.n,seed:m.seed,stage:m.stage,t:m.t,tries:m.tries,stat:{...m.stat},spawn:sp,wx:ctx.weather.time}}

  function finish(kind,why=''){const m=M.cur;after={t:kind==='done'?isDuel(m)?4:m.n>=0?6.5:0:3.4,kind,why,m};M.cur=null;sheet=m;endPart();wait=5;hz=null}
  function win(){const m=M.cur,b=m.def.bonus,pts=1000+250*M.level+(isDuel(m)?OPP[m.def.duel.opp].pts:0);for(const k in m.assets)m.stat.hp=Math.min(m.stat.hp,m.assets[k].hp);m.bonus=b&&b.ok(m.stat,m)?1:0;M.done++;streak++;
    R.score+=pts+(m.bonus?500:0);R.hull=Math.min(1,R.hull+.25);R.missiles=Math.min(R.maxMissiles,R.missiles+3);R.flares=Math.min(R.maxFlares,R.flares+3);ctx.events.emit('mission',{state:'done',m});
    if(m.n>=0){SV.d.done[m.id]=better(SV.d.done[m.id],{medal:m.medal||'bronze',bonus:m.bonus,t:Math.round(m.t)});delete SV.d.fails[m.id]}else if(isDuel(m))book(m,'win');else SV.d.patrol=Math.max(SV.d.patrol,streak);SV.save();
    R.addToast((m.medal||'').toUpperCase()+' MEDAL   '+(isDuel(m)?'YOU WIN':'MISSION COMPLETE'),pts,true);queue.length=0;if(M.radio)M.radio.dur=M.radio.t-1;for(const l of m.def.end||[])say(l);R.drones.calm();const g=m;finish('done');after.pts=pts;if(g.n<0&&!isDuel(g)){for(const t of g.ents)if(t.alive&&t.isTarget)t.link='off';M.level=Math.min(8,1+M.done)}}
  function lose(why){const m=M.cur;if(m.n>=0){SV.d.fails[m.id]=(SV.d.fails[m.id]||0)+1;SV.save()}book(m,'draw');streak=0;m.why=why;R.addToast(isDuel(m)?'NO WINNER':'MISSION FAILED',0,true);queue.length=0;say(['TOWER',isDuel(m)?'THEY ARE LEAVING. NOBODY WON THIS ONE.':why+'. WE TRY AGAIN.'],true);R.drones.calm();ctx.events.emit('mission',{state:'failed',m});finish('failed',why)}
  // The end card is the pause screen with other words (ui.js asks menu()).
  function card(a){const m=a.m;M.card={kind:a.kind,n:m.n,why:a.why,m};after=null;ctx.setMode('pause')}

  ctx.events.on('gate',e=>{if(ctx.mode!=='fly')return;R.score+=150;R.addToast('GATE',150);part?.hit?.(e?.gate)});
  ctx.events.on('touchdown',()=>part?.down?.());
  ctx.events.on('jetHit',()=>{const s=M.cur?.stat;if(s&&ctx.mode==='fly')s.hits++});ctx.events.on('scrape',()=>{const s=M.cur?.stat;if(s&&ctx.mode==='fly')s.scrapes++});
  ctx.events.on('missileLaunch',e=>{const s=M.cur?.stat;if(s&&e.owner==='player')s.shots++});
  // for the debrief: rounds that hit, missiles that hit, missiles thrown off
  const atMe=new WeakSet();ctx.events.on('impact',e=>{const s=M.cur?.stat;if(s&&e.target?.kind==='bandit'&&e.target.side!=='friend'&&R.time-(R.fireT??-9)<1.6)s.ghit++});
  ctx.events.on('missile',e=>{const s=M.cur?.stat,t=e.missile;if(!t)return;if(e.phase==='launch'){if(e.owner==='hostile'&&(t.target===J()||t.target?.isPlayer))atMe.add(t);return}if(s&&e.owner==='player'&&e.why==='target'&&t.target?.kind==='bandit')s.mhit++;if(e.owner==='hostile'&&atMe.delete(t)&&s&&e.why!=='target'&&ctx.mode==='fly')s.evaded++});
  ctx.events.on('friendHit',e=>{if(e.hp>0)R.addToast(({transport:'TRANSPORT',ferry:'FERRY',hospital:'HOSPITAL',depot:'FUEL DEPOT'})[e.kind]+' HIT',0)});
  ctx.events.on('crash',()=>{if(ctx.mode!=='fly')return;const m=M.cur;if(m){if(m.n>=0){SV.d.fails[m.id]=(SV.d.fails[m.id]||0)+1;SV.save()}book(m,'loss');streak=0;ctx.events.emit('mission',{state:'failed',m})}else if(after)M.card={kind:after.kind,n:after.m.n,why:after.why,m:after.m};after=null});

  // ---------------------------------------------------------------- every frame
  M.update=dt=>{mk=0;MK.length=0;const j=S.jet=J();sync();const m=M.cur;radio(dt);chat.update(dt);
    if(after&&(after.t-=dt)<=0){if(after.m.n>=0||isDuel(after.m)||after.kind==='failed'){card(after);return}after=null}
    if(!m){F.update(dt);if(!after&&!j.onGround&&(wait-=dt)<=0)free()}
    else{if(!j.onGround)m.t+=dt;m.stageT+=dt;F.update(dt);
      const d=m.def.stages[m.stage];if(R.radar>=1)m.stat.locked=1;
      for(const t of m.ents)if(t.link)t.quiet=t.link==='off'||!S.awake&&!alive(m.live[t.link]); // launchers without their radar
      const res=part.update(dt);if(d.beats)for(let i=0;i<d.beats.length;i++){const b=d.beats[i];if(!fired[i]&&(b.got!==undefined?part.got>=b.got&&part.got<part.total:m.stageT>=b.t)){fired[i]=true;for(const l of b.say||[])say(l)}}
      if(typeof res==='string')lose(fill(res));
      else if(res){if(++m.stage>=m.stages){m.stage--;win()}else{R.score+=250;R.missiles=Math.min(R.maxMissiles,R.missiles+2);R.flares=Math.min(R.maxFlares,R.flares+2);if(d.do!=='takeoff')R.addToast('OBJECTIVE DONE',250,true);stage()}}
      else{sync2(m);talk(dt,m)}}
    if(hz)hazard(dt);
    {const L=R.landing;if(R.guide&&L.end&&L.mark.kind&&m?.def.stages[m.stage]?.do!=='land')mark(L.mark.kind,null,L.mark.X,L.mark.Y,L.mark.Z,null,L.mark.h)} // free landings
    mark('base',null,RUNWAY.X,20,BASE.Z)};
  const alive=a=>{if(a)for(const t of a)if(t.alive)return true;return false};
  function hazard(dt){if((hz.t-=dt)<=0){hz=null;return}if((hz.n-=dt)>0)return;hz.n=.5;const o=ctx.physics.collapse?.(tower(hz.avoid));if(o){if(hz.l)say(hz.l,true);hz=null}}
  // A building ahead and a little to the side, not next to the gap that comes next: it falls in plain view, with room to fly round it.
  function tower(avoid){const h=J().track??J().heading,fx=-Math.sin(h),fz=-Math.cos(h);let best=null,bs=1e9;for(const t of ctx.world.tiles?.values()||[]){const dx=t.X-S.X,dz=t.Z-S.Z;if(dx*fx+dz*fz<300||dx*dx+dz*dz>2.6e6)continue;for(const b of t.buildings){const x=t.X+b.x,z=t.Z+b.z,al=(x-S.X)*fx+(z-S.Z)*fz,la=Math.abs((x-S.X)*-fz+(z-S.Z)*fx);if(al<750||al>1400||la<70||la>260||avoid&&Math.hypot(x-avoid.X,z-avoid.Z)<420)continue;const H=b.tiers[b.tiers.length-1].y1;if(H<24)continue;const s=la+Math.abs(al-950)*.3-H;if(s<bs){bs=s;best=b}}}return best}
  // What the tower says on its own account.
  function talk(dt,m){const j=J(),d=m.def.stages[m.stage].do;if(j.onGround||d==='fight')return;
    if(R.hull<.35)once('hull','YOU ARE LOSING PARTS, KESTREL. FLY LOW OVER THE RUNWAY AND WE PATCH YOU UP.',70);
    if(R.missiles===0&&d!=='home'&&d!=='land'&&d!=='goto'&&d!=='gates')once('ammo','MISSILES ARE OUT. USE THE GUN WHILE THEY RELOAD, OR PASS LOW OVER THE RUNWAY.',80);
    if(R.missiles===0&&R.flares===0)once('flares','NO FLARES FOR A FEW SECONDS. TURN HARD WHEN THEY FIRE.',90);
    // wandering off: the distance to the nearest marker keeps growing
    let n=1e9;for(const k of MK)if(k.kind!=='base'){const D=Math.hypot(k.X-S.X,k.Z-S.Z);if(D<n)n=D}if(n<far){far=n;away=0}else if(n>far+1500&&n>3500&&n<1e9&&R.missiles>0&&R.hull>.35){away+=dt;if(away>9){away=0;far=n;once('away','KESTREL, YOU ARE LEAVING THE AREA. FOLLOW THE MARKER.',45)}}}

  // ---------------------------------------------------------------- free patrol: endless, no repeats, near enough
  function free(){clear(true);if(!order.length)order=['fire','rafts','race','swarm','strike','patrol','intercept','convoy','defend','run','photo','belt','escort'].filter(k=>k!==last&&!(M.done<2&&/belt|escort|intercept/.test(k))).sort(()=>Math.random()-.5);
    for(let k=0;k<4&&order.length;k++){const type=order.pop(),def={id:type,level:Math.min(8,1+M.done),...FREE[type](Math.random,M.done)};if(def.stages[0].do==='gates'&&!(ctx.world.gates||[]).length)continue;let best=null,bd=1e9;for(let i=0;i<4;i++){const m=make(def),q=aim(m),D=q?Math.hypot(q.X-S.X,q.Z-S.Z):4000;const c=Math.abs(D-5200);if(c<bd){bd=c;best=m}}last=type;start(best);return}
    wait=3}

  // ---------------------------------------------------------------- for the menus
  M.unlocked=n=>CAMPAIGN[n].act===3||n===0||!!SV.d.done[CAMPAIGN[n].id]||!!SV.d.done[CAMPAIGN[n-1].id]||(SV.d.fails[CAMPAIGN[n-1].id]||0)>=4&&M.unlocked(n-1);
  M.list=()=>CAMPAIGN.map((d,n)=>({n,id:d.id,act:d.act,title:d.title,open:M.unlocked(n),...SV.d.done[d.id]}));
  const plain=(s,m)=>s.replace(/\{(\w)\}/g,(_,k)=>{const n=m?.places[k]?.name;return n?n.toLowerCase().replace(/(^|\s)(?!the\b)\w/g,c=>c.toUpperCase()):'the city'});
  const sheets={};/** Title, text, bonus of a mission, with the place names of this map. */
  M.info=n=>{if(n==='free')return{n,title:'FREE PATROL',brief:'One task after another, harder each time, for as long as you like.',bonus:'',best:SV.d.patrol};const d=CAMPAIGN[n];const s=sheets[n]||=d.places?make(d,{n,seed:n+1}):null;const e=SV.d.done[d.id];return{n,title:d.title,brief:plain(d.brief,s),bonus:d.bonus.text,par:d.par,medal:e?.medal,t:e?.t,star:e?.bonus}};
  const mm=t=>`${Math.floor(t/60)}:${String(Math.round(t)%60).padStart(2,'0')}`;
  /** The numbers of a finished fight for the menus: [[value,label],...], or null. */
  M.debrief=()=>{const m=M.cur||M.card?.m;if(!isDuel(m)||ctx.mode==='pause'&&!M.card)return null;const s=m.stat,o=[[mm(m.t),'TIME']];if(m.def.duel.fight==='survive')o.unshift([m.waves,m.record?'WAVES, YOUR BEST':'WAVES']);o.push([s.ghit,'GUN HITS'],[`${s.mhit}/${s.shots}`,'MISSILES HIT'],[s.evaded,'MISSILES EVADED'],[Math.min(100,Math.round(s.dmg*100))+' %','DAMAGE TAKEN']);return o};
  const advice=()=>tip({cause:R.cause,behind:R.time-R.behindT<4,brk:R.time-R.brk.t<5,speed:J().speed,flares:R.flares},COARSE?'FLIP':'V',FLR);
  function duelMenu(mode,m){const c=M.card,d=m.def.duel,O=OPP[d.opp],e=rec(m),n=`${O.name}, ${FIGHTS[d.fight].name}`,again='OTHER FIGHT',go='REMATCH',duel=true;
    if(c?.kind==='done'){const s=M.suggest();return{tag:m.points?'WIN ON POINTS':'VICTORY',title:m.medal?m.medal.toUpperCase():'DONE',go,again,duel,head:`YOU BEAT THE ${n}`,text:(m.points?'They ran for home in worse shape than you. ':'')+(s!==d.opp&&!M.duelInfo(s,d.fight).w?`Next: try the ${OPP[s].name}.`:e.t?`Best time ${mm(e.t)}. Another place and another sky next time.`:'')}}
    if(mode==='dead'){const sv=d.fight==='survive';return{tag:R.cause||'JET LOST',title:sv?`WAVE ${m.waves+1}`:'JET DOWN',go,again,duel,head:sv?`${n}${m.medal?'   '+m.medal.toUpperCase():''}`:n,text:advice()+(e.s>1&&e.s<4?' They fly a little softer next time.':'')}}
    if(c?.kind==='failed')return{tag:'NO WINNER',title:'DRAW',go,again,duel,head:n,text:'They ran out of fuel. Cut inside their turn, and use a missile when they fly straight.'};
    return{tag:'FLIGHT ON HOLD',title:'PAUSED',go:'RESUME',again:go,duel:false,head:n,text:M.cur?lower(M.cur.text)+'.':''}}
  M.menu=mode=>{const c=M.card,m=M.cur||c?.m||sheet,i=x=>typeof x==='number'?CAMPAIGN[x].act===3?'SPECIAL FLIGHT':`MISSION ${x+1} OF ${N-7}`:'FREE PATROL';
    if(mode==='home'&&back)return{tag:updated?'GAME UPDATED':'WELCOME BACK',title:null,go:'CONTINUE',again:'DOGFIGHT',duel:true,head:back.head,text:back.text+' Your progress is saved.'};
    if(mode==='home'){const n=M.next,f=M.info(n);return{tag:updated?'GAME UPDATED':i(n),title:null,go:'TAKE OFF',again:'DOGFIGHT',duel:true,head:f.title,text:f.brief,bonus:f.bonus}}
    if(isDuel(m))return duelMenu(mode,m);
    if(c?.kind==='done'){const n=c.n>=0?nextOf(c.n):M.next,f=M.info(n);return{tag:n!=='free'?'MISSION COMPLETE':'ALL MISSIONS COMPLETE',title:c.m.medal?c.m.medal.toUpperCase():'DONE',go:n==='free'?'FREE PATROL':'NEXT MISSION',again:'FLY IT AGAIN',done:true,t:c.m.t,bonusText:c.m.def.bonus?.text,bonusOk:c.m.bonus,head:`NEXT: ${f.title}`,text:f.brief}}
    if(mode==='dead'||c?.kind==='failed')return{tag:mode==='dead'?R.cause||'JET LOST':'MISSION FAILED',title:mode==='dead'?'JET DOWN':'NOT YET',go:'TRY AGAIN',again:m?'FROM THE START':'',head:mode==='dead'?m?.title:c.why,text:m?(check?.stage?`You start again at: ${lower(m.text)}.`:'You start again at the beginning of the mission.')+(mode==='dead'&&R.focus?' '+advice():''):''};
    return{tag:'FLIGHT ON HOLD',title:'PAUSED',go:'RESUME',again:'RESTART MISSION',head:m?.title||'FREE PATROL',text:M.cur?lower(M.cur.text)+'.':''}};
  const lower=s=>{const k=m=>m.charAt(0)+m.slice(1).toLowerCase();let o=k(s||'');for(const p of Object.values((M.cur||M.card?.m||sheet)?.places||{}))if(p.name)o=o.replace(p.name.toLowerCase(),p.name.toLowerCase().replace(/(^|\s)(?!the\b)\w/g,c=>c.toUpperCase()));return o};
  Object.defineProperty(M,'decided',{get:()=>!!after});
  M.setRadio=v=>{SV.d.radio=v?1:0;SV.save()};M.shift=(dx,dz)=>F.shift(dx,dz);
  /** For tests. */M.part=()=>part;M.checkpoint=()=>check;M.S=S;
  return M}
