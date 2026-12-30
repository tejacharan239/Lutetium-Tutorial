// Dogfights: the sheets for DOGFIGHT in the menu, the part `fight` (merge, waves, draw), fighters inside other missions, the tip after a loss.
// The aircraft and their pilots are src/bandit (see API.md there); who meets whom, when they may fire and what it is worth is decided here.
import {HALF} from '../../core/map.js';
import {clamp} from '../../core/rng.js';

/** armor: share of the damage the player really takes from this opponent. */
export const OPP={
  rookie:{name:'ROOKIE',skill:.1,style:'rookie',missiles:1,flares:3,armor:.55,pts:0,text:'Wide turns, late shots, forgets the flares.'},
  veteran:{name:'VETERAN',skill:.5,style:'veteran',missiles:2,flares:4,armor:.75,pts:1000,text:'Holds the turn and waits for your mistake.'},
  ace:{name:'ACE',skill:.85,style:'ace',missiles:3,flares:5,armor:.9,pts:2500,text:'Fast hands, few mistakes. Never fly straight.'}};
export const FIGHTS={one:{name:'1 ON 1',text:'You and one enemy. Weapons are free when you pass each other.'},two:{name:'2 ON 2',text:'A wingman, SPARROW, flies with you against two.'},survive:{name:'SURVIVE',text:'Wave after wave, with a short break to reload. How far do you get?'}};
export const duelId=(o,f)=>`d-${o}-${f}`,OPPS=Object.keys(OPP),KINDS=Object.keys(FIGHTS),DUELS=OPPS.flatMap(o=>KINDS.map(f=>duelId(o,f)));
/** Seconds for gold and silver; surviving counts waves instead (bronze, silver, gold). */
export const DUEL_PAR={'rookie-one':[50,110],'rookie-two':[50,110],'veteran-one':[90,160],'veteran-two':[80,150],'ace-one':[120,190],'ace-two':[110,180]},WAVES=[2,4,7];
const NAMES=['GANNET','SHRIKE','MAGPIE','KITE','HERON','BUZZARD','CORMORANT','HARRIER'],T='TOWER',WING='SPARROW';

const foe=(o,i,r,dk=0)=>{const q=OPP[o];return{style:q.style,skill:clamp(q.skill+dk-i*.08,.02,1),missiles:q.missiles,flares:q.flares,name:NAMES[Math.floor(r()*NAMES.length)]}};
const differ=q=>{if(q[1]&&q[0].name===q[1].name)q[1].name=NAMES[(NAMES.indexOf(q[0].name)+1)%NAMES.length];return q};
/** Waves of SURVIVE: one, one, two, one, two, two, one ..., each better than the last. */
const waveOf=(o,k,r)=>{const n=k<2||k%3===0?1:2,q=[];for(let i=0;i<n;i++){const f=foe(o,i,r,k*.08-.06-(n>1?.1:0));if(f.skill>.75)f.style='ace';else if(f.skill>.35&&f.style==='rookie')f.style='veteran';q.push(f)}return differ(q)};
export function duelSheet(opp,fight,r){const O=OPP[opp],two=fight==='two',foes=[foe(opp,0,r)];if(two){foes.push(foe(opp,1,r));differ(foes)}
  const say=fight==='survive'?[[T,'KESTREL, THEY COME ONE AFTER THE OTHER. HOLD AS LONG AS YOU CAN.']]:two?[[WING,'SPARROW IS ON YOUR WING. TWO OF THEM AHEAD.']]:[[T,'ONE FIGHTER, HEAD ON. HOLD YOUR FIRE UNTIL YOU PASS EACH OTHER.']];
  return{id:duelId(opp,fight),duel:{opp,fight},title:`${O.name}   ${FIGHTS[fight].name}`,level:3,start:'duel',stores:2,armor:O.armor,bonus:{text:'TAKE NO DAMAGE',ok:s=>!s.hits},
    stages:[{do:'fight',merge:3500,foes,wing:two,limit:fight==='survive'?0:opp==='ace'?270:240,waves:fight==='survive'?k=>waveOf(opp,k,r):null,text:fight==='survive'?'SURVIVE':two?'SHOOT DOWN BOTH FIGHTERS':`SHOOT DOWN ${foes[0].name}`,why:'',say}]}}

const alive=a=>{let n=0;for(const b of a)if(b.alive)n++;return n};
/** Puts fighters into the sky. list: [{style,skill,missiles,flares,name}]. o: {dist, turn (bearing off the nose), y, side, target}. They fly at the player. */
export function jets(S,list,{dist=3500,turn=0,y=null,side='enemy',target='player'}={}){const j=S.jet,h=(j.track??j.heading)+turn,out=[],lim=HALF-900,Y=y??j.position.y,X=clamp(S.X-Math.sin(h)*dist,-lim,lim),Z=clamp(S.Z-Math.cos(h)*dist,-lim,lim);
  const a=Math.atan2(-(S.X-X),-(S.Z-Z));list.forEach((f,i)=>{const k=(i-(list.length-1)/2)*300,x=X+Math.cos(a)*k,z=Z-Math.sin(a)*k;const b=S.R.bandits.spawn({X:x,Z:z,y:clamp(Math.max(S.PL.height(x,z)+320,Y+i*70),320,1250),heading:a,speed:215,side,target,gun:true,...f,skill:clamp((f.skill??.3)-.09*(S.M.ease||0),.02,1)});if(b){b.ace=f.style==='ace';out.push(b)}});return out}
/** The second jet: beside and a little behind the player. */
export function wingman(S,target,skill=.55){const j=S.jet,h=j.track??j.heading,x=S.X+Math.cos(h)*110+Math.sin(h)*70,z=S.Z-Math.sin(h)*110+Math.cos(h)*70;return S.R.bandits.spawn({X:x,Z:z,y:Math.max(j.position.y+20,S.PL.height(x,z)+200),heading:h,speed:Math.max(180,j.speed),side:'friend',style:'veteran',skill,missiles:2,flares:6,gun:true,target,name:WING})}

/** Out of time: whoever is clearly less damaged wins on points, otherwise it is a draw.
 *  p: {foes, merge (metres: head-on, weapons on hold until the pass), wing, limit (s, then they go home), waves(k) -> foes, y (lowest height), open} */
export function fight(S,p){const R=S.R;let cur=[],wing=null,on=!p.merge,near=1e9,t=0,ft=0,gap=0,k=0,look=0,going=0,warned=false;
  cur=jets(S,p.waves?p.waves(0):p.foes,{dist:p.merge||3800,y:Math.max(S.jet.position.y,p.y||0)});if(p.wing)wing=wingman(S,cur[1]||cur[0]||null);if(p.merge)R.hold=true;
  // who goes for whom: with a wingman the second enemy takes care of him, and he goes for the one the player is not after
  function pair(){const a=cur.filter(b=>b.alive);if(wing?.alive&&a.length){const m=a.length>1?a.find(b=>b!==R.focus)||a[0]:a[0];if(wing.target!==m)wing.target=m}
    a.forEach((b,i)=>{const w=wing?.alive&&a.length>1&&i===a.length-1?wing:'player';if(b.target!==w)b.target=w})}
  const st={got:0,total:p.waves?0:cur.length,note:'',clock:undefined,wave:1,get on(){return on},get wing(){return wing},get foes(){return cur},update(dt){t+=dt;const left=alive(cur);for(const b of cur)if(b.alive)S.mark('air',b);st.got=p.waves?k+(left?0:1):cur.length-left;
      if(!on){let d=1e9;for(const b of cur)if(b.alive)d=Math.min(d,b.position.distanceTo(S.jet.position));near=Math.min(near,d);st.note='HOLD YOUR FIRE UNTIL YOU PASS';if(!(near<1400&&d>near+60||t>16||!left))return false;on=true;R.hold=false;R.addToast("FIGHT'S ON",0,true);S.ctx.events.emit('fightOn',{});st.note=''}
      ft+=dt;if((look-=dt)<0){look=.5;pair()}
      if(p.limit){if(!warned&&ft>p.limit-45){warned=true;S.say([T,'THEY ARE LOW ON FUEL. FINISH IT NOW OR THEY GO HOME.'])}st.clock=ft>p.limit-45&&ft<p.limit&&left?p.limit-ft:undefined;
        if(ft>p.limit&&left){if(!going){going=1;for(const b of cur)if(b.alive)b.retreat?.()}if((going+=dt)>7){let h=0;for(const b of cur)h+=b.alive?Math.max(0,b.hp/(b.hpMax||100)):0;if(R.hull-h/cur.length>.12){S.M.cur.points=true;return true}return'A DRAW. THEY WENT HOME'}}}
      if(going&&!left)S.M.cur.points=true;
      if(p.waves){st.wave=k+1;st.note=left?`WAVE ${k+1}`:`WAVE ${k+2} IN ${Math.max(1,Math.ceil(7-gap))}`;if(left)return false;
        if(!gap){const n=500+250*k;R.hull=Math.min(1,R.hull+.35);R.missiles=Math.min(R.maxMissiles,R.missiles+2);R.flares=Math.min(R.maxFlares,R.flares+3);R.score+=n;R.addToast(`WAVE ${k+1} DONE`,n,true);S.M.cur.waves=k+1}
        if((gap+=dt)>7){gap=0;k++;cur=jets(S,p.waves(k),{dist:4200,turn:(S.r()-.5)*2.2,y:Math.max(450,S.jet.position.y)});pair();if(k%3===0)S.say([T,k>5?'STILL THERE, KESTREL? HERE COME MORE.':'MORE OF THEM. BREATHE, THEN TURN IN.'])}return false}
      return!left}};pair();return st}

/** One line that fits how it ended. d: {cause, behind, brk (warned just before), speed, flares}. */
export function tip(d,flip='FLIP',flr='FLR'){const c=d.cause||'';
  if(/GROUND|WATER/.test(c))return'You ran out of height. Climb before you turn hard: up high there is room to dive.';
  if(/BUILDING|OBSTACLE/.test(c))return'Keep the fight above the roofs. If the enemy dives between them, stay high and wait.';
  if(/MISSILE|BLAST/.test(c))return d.flares>0?`When it says MISSILE, tap ${flr} once and turn hard. You had ${d.flares} left.`:'No flares left. One flare stops one missile: save them for the warning.';
  if(d.speed<135)return'You were slow. Push the throttle up, and use BOOST after every hard turn.';
  if(d.brk&&d.flares%2)return'BREAK means now: push the stick all the way to that side and hold it there until the enemy slides past.';
  if(d.behind)return`The enemy sat behind you. Tap ${flip} as soon as it lights up, or turn hard and keep turning.`;
  return'Do not fly straight in front of a gun. Turn towards the enemy and make them miss.'}
