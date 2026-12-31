// What stays between flights: experience, rank, medals, unlocked jet paint. Kept in the browser; sync.js shares it between the player's devices.
export const RANKS=[['CADET',0],['PILOT',2500],['FLIGHT LEAD',8000],['CAPTAIN',18000],['MAJOR',35000],['COLONEL',60000],['ACE',100000],['LEGEND',170000]];
// paint multiplies the baked skin, so values above 1 lighten it
export const PAINTS=[{id:'ghost',name:'GHOST GREY',rank:0,c:[1,1,1]},{id:'desert',name:'DESERT',rank:1,c:[1.75,1.28,.78]},{id:'navy',name:'NAVY BLUE',rank:2,c:[.42,.66,1.12]},{id:'night',name:'MIDNIGHT',rank:3,c:[.24,.25,.28]},{id:'forest',name:'FOREST',rank:4,c:[.62,.86,.46]},{id:'arctic',name:'ARCTIC',rank:5,c:[2.3,2.25,2.15]},{id:'ember',name:'EMBER',rank:6,c:[2.3,.72,.28]}];
export const PAR={patrol:[45,80],strike:[50,95],convoy:[70,130],run:[75,130]}; // seconds for gold, silver
export const rankOf=xp=>{let i=0;while(i+1<RANKS.length&&xp>=RANKS[i+1][1])i++;return i};
export const medalFor=(type,t)=>{const p=PAR[type]||[60,110];return t<=p[0]?'gold':t<=p[1]?'silver':'bronze'};
export function load(raw){const d={xp:0,missions:0,kills:0,landings:0,gold:0,silver:0,bronze:0,paint:'ghost'};try{const o=JSON.parse(raw||'{}');for(const k in d)if(typeof o[k]===typeof d[k]&&(typeof d[k]!=='number'||(isFinite(o[k])&&o[k]>=0)))d[k]=o[k]}catch{}return d}
export function createCareer(ctx,R){const D=load(localStorage.ashCareer);let banked=0;
  const save=()=>{try{localStorage.ashCareer=JSON.stringify(D)}catch{}};
  const C={data:D,save,gained:0,rankUp:false,get rank(){return rankOf(D.xp)},get next(){return RANKS[this.rank+1]||null},
    /** Move the score of this flight into the career; safe to call often. */
    bank(){const d=R.score-banked;if(d<=0)return;const r=this.rank;D.xp+=d;banked=R.score;this.gained+=d;if(this.rank>r){this.rankUp=true;ctx.events.emit('rankup',{rank:this.rank});if(ctx.mode==='fly')R.addToast('PROMOTED   '+RANKS[this.rank][0],0,true)}save()},
    reset(){this.bank();banked=0;this.gained=0;this.rankUp=false},
    unlocked:p=>rankOf(D.xp)>=p.rank,
    paint(id){const p=PAINTS.find(q=>q.id===id);if(!p||!C.unlocked(p))return false;D.paint=id;try{localStorage.ashPaintAt=Date.now()}catch{}save();apply();return true}};
  function apply(){const p=PAINTS.find(q=>q.id===D.paint&&C.unlocked(q))||PAINTS[0];const seen=new Set();ctx.jet.object.traverse(o=>{for(const m of[].concat(o.material||[]))if(m.map&&m.normalMap&&m.roughnessMap&&!seen.has(m)){seen.add(m);m.color.setRGB(...p.c)}});return seen.size}
  C.apply=apply;apply();
  ctx.events.on('mission',e=>{if(e.state!=='done')return;const m=medalFor(e.m.type,e.m.t);e.m.medal=m;D[m]++;D.missions++;R.score+=m==='gold'?600:m==='silver'?250:0;C.last=m;C.bank()});
  /** A medal outside the mission clock (waves survived). */C.award=m=>{D[m]++;R.score+=m==='gold'?600:m==='silver'?250:0;C.last=m;C.bank()};
  ctx.events.on('takeoff',()=>{});ctx.events.on('touchdown',()=>{if(ctx.mode==='fly'&&R.air){D.landings++;C.bank()}});
  ctx.events.on('mode',m=>{if(m.mode!=='fly')C.bank()});addEventListener('pagehide',()=>C.bank());
  return C}
