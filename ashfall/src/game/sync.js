// Two things that must survive a new version of the game: the flight you were on, and your progress on every device.
// 1. The flight: written to this browser at every stage and pause; after a reload the title screen offers CONTINUE.
// 2. Progress: one private document per player in the page's database (claude.ai "db" and "user"). Without them (the file opened
//    by itself, signed out, no permission) everything stays in this browser, as before.
// Merging never loses anything: experience and counts are kept per device and added up, medals and bests keep the better one.
import {createPerf} from './perf.js';
import {load as counts} from './career.js';
import {loadProgress,better} from './missions/save.js';
const BUILD=typeof __BUILD__==='undefined'?'dev':__BUILD__,KEEP=2*3600e3;
const get=k=>{try{return localStorage[k]}catch{}},put=(k,v)=>{try{if(v===null)delete localStorage[k];else localStorage[k]=v}catch{}};
const num=v=>Number.isFinite(v)&&v>0?v:0;
/** Same text for the same content, whatever the order of the keys. */
export const canon=o=>Array.isArray(o)?'['+o.map(canon).join()+']':o&&typeof o==='object'?'{'+Object.keys(o).sort().filter(k=>o[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(o[k])).join()+'}':JSON.stringify(o??null);
const NUM=['xp','missions','kills','landings','gold','silver','bronze'];
export const only=d=>{const o={};for(const k of NUM)o[k]=num(d?.[k]);return o};
/** Counts of all devices except mine, field by field the larger of what was known and what came in. */
export function mergeDevices(known,incoming){const o={...known};for(const id of Object.keys(incoming||{})){if(!/^[a-z0-9]{6,20}$/.test(id))continue;const a=only(o[id]),b=only(incoming[id]);for(const k of NUM)a[k]=Math.max(a[k],b[k]);o[id]=a}return o}
export const total=(devs,skip)=>{const s=only();for(const id in devs)if(id!==skip)for(const k of NUM)s[k]+=devs[id][k];return s};
/** Better of two campaign records into the first one (changed in place). */
export function mergeCampaign(d,o){for(const id in o.done){d.done[id]=better(d.done[id],o.done[id])}for(const id in d.done)delete d.fails[id];for(const id in o.fails)if(!d.done[id])d.fails[id]=Math.max(d.fails[id]||0,o.fails[id]);d.patrol=Math.max(d.patrol,o.patrol);
  for(const id in o.duel){const a=d.duel[id],b=o.duel[id];if(!a){d.duel[id]={...b,s:0};continue}const m=a.medal&&b.medal?better({medal:a.medal,t:a.t},{medal:b.medal,t:b.t}):a.medal?a:b;d.duel[id]={w:Math.max(a.w,b.w),l:Math.max(a.l,b.l),s:a.s,medal:m.medal,t:m.t,wave:Math.max(a.wave,b.wave)}}return d}

export function createSync(ctx){const R=ctx.rules,M=R.missions,K=R.career;
  // ---- the flight you were on
  const keepFlight=()=>{const f=(ctx.mode==='fly'||ctx.mode==='pause')&&!M.card?M.flight():null;put('ashFlight',f?JSON.stringify({...f,at:Date.now(),build:BUILD}):null)};
  ctx.events.on('mode',e=>{if(e.mode!=='home'&&!ctx.loading)keepFlight()});ctx.events.on('mission',e=>{if(e.state==='stage'&&!ctx.loading&&ctx.mode!=='home')keepFlight()});
  let seen=get('ashBuild');const fresh=!!seen&&seen!==BUILD;put('ashBuild',BUILD);
  {let f=null;try{f=JSON.parse(get('ashFlight')||'null')}catch{}if(f&&Date.now()-f.at<KEEP&&f.at<=Date.now()+6e4)M.offer(f,fresh);else M.offer(null,fresh)}
  // ---- progress on every device
  let me=get('ashDevice');if(!/^[a-z0-9]{6,20}$/.test(me||'')){me='d'+Math.random().toString(36).slice(2,12).padEnd(9,'0');put('ashDevice',me)}
  let devs={};try{devs=mergeDevices({},JSON.parse(get('ashDevices')||'{}'))}catch{}
  let store=null;const report=async runs=>{if(!store||dead)return;try{await store.doc('perf/'+me).set({runs})}catch{}}; // smoothness only: frame times, graphics level, screen size
  const S={perf:createPerf(ctx,report),state:'local',me,build:BUILD,absorb,doc};let ref=null,remote='',ready=false,busy=false,wait=0,dead=false;
  const others=()=>total(devs,me);
  const own=()=>{const o=others(),r={};for(const k of NUM)r[k]=Math.max(0,num(K.data[k])-o[k]);return r};
  function doc(){const d=M.data,camp={done:d.done,fails:d.fails,duel:{},patrol:d.patrol};for(const id in d.duel){const{w,l,medal,t,wave}=d.duel[id];camp.duel[id]={w,l,medal,t,wave}}return JSON.parse(JSON.stringify({v:1,devices:{...devs,[me]:own()},campaign:camp,best:R.best,paint:{id:K.data.paint,at:+get('ashPaintAt')||0}}))}
  function absorb(raw){if(!raw||typeof raw!=='object')return;const before=canon(doc()),mine=own();
    devs=mergeDevices(devs,raw.devices);const m=only(devs[me]);for(const k of NUM)m[k]=Math.max(m[k],mine[k]);delete devs[me];const o=others();for(const k of NUM)K.data[k]=m[k]+o[k];put('ashDevices',JSON.stringify(devs));
    const p=raw.paint;if(p&&num(p.at)>(+get('ashPaintAt')||0)&&p.at<Date.now()+864e5){K.data.paint=counts(JSON.stringify({paint:p.id})).paint;put('ashPaintAt',String(p.at))}
    mergeCampaign(M.data,loadProgress(JSON.stringify(raw.campaign||{}),M.ids,M.duelIds));if(num(raw.best)>R.best){R.best=raw.best;put('ashBest2',R.best);if(ctx.mode!=='fly')R.bestBefore=R.best}
    K.save();K.apply();M.save();if(canon(doc())!==before)ctx.ui.refresh?.()}
  async function push(){if(!ref||!ready||busy||dead||Date.now()<wait)return;const d=doc(),c=canon(d);if(c===remote)return;busy=true;
    try{await ref.set(d);remote=c;S.state='shared'}catch(e){if(e?.code==='invalid_argument'||e?.code==='revoked'||e?.code==='not_granted'||e?.code==='capability_disabled'){dead=true;S.state='local'}else wait=Date.now()+20e3+Math.random()*2e4}finally{busy=false}}
  async function connect(){const c=window.claude;if(!c?.use)return;const[db,user]=await Promise.all([c.use('db'),c.use('user')]);const id=await user?.id?.();if(!db||!id)return;store=db;if(S.perf.runs.length)report(S.perf.runs);ref=db.doc('data/users/'+id+'/ashfall');
    ref.onSnapshot(s=>{if(s.metadata?.hasPendingWrites)return;if(s.exists){const d=s.data();if(!s.metadata?.fromCache)remote=canon(d);absorb(d)}else if(!s.metadata?.fromCache)remote='';if(!s.metadata?.fromCache){ready=true;S.state='shared';push()}},()=>{dead=true;S.state='local'});
    setInterval(push,4000)} // compares first: writes only after something changed
  document.addEventListener('visibilitychange',()=>{if(document.hidden){K.bank();push()}});
  connect().catch(()=>{});
  // the page is about to be exchanged for a newer version: put everything away
  try{window.claude?.hot?.snapshot?.(()=>{K.bank();R.saveBest();keepFlight();return{}})}catch{}
  return S}
