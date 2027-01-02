// Mission select, briefing and dogfight picker (DOM), all full pages (kit.js). Styles: page.css.
import {icon,medal,page} from '../kit.js';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const clock=t=>`${Math.floor(t/60)}:${String(Math.round(t)%60).padStart(2,'0')}`;
export function createOps(ctx,el,unlock){const M=ctx.rules.missions;let sel=null;
  const go=(back,start)=>{el.querySelector('.bk').onclick=back;const f=el.querySelector('.fly');if(f)f.onclick=()=>{unlock();P.close();start()}},frame=(t,b,f)=>{el.innerHTML=page('opX',t,b,f);const k=el.querySelector('#opX');k.classList.add('bk');el.querySelector('.body').scrollTop=0};
  function list(){sel=null;const L0=M.list(),n=M.next,L=[...L0.filter(m=>m.act===3),...L0.filter(m=>m.act!==3)];let h=`<div class="two"><button class="op2" data-n="free">${icon('flip')}<b>FREE PATROL</b></button><button class="op2" data-n="duel">${icon('duel')}<b>DOGFIGHT</b></button></div>`,act=-1;
    for(const m of L){if(m.act!==act){act=m.act;const A=L.filter(k=>k.act===act);h+=`<div class="act"><h3>${M.acts[act]}</h3><span>${A.filter(k=>k.medal).length} / ${A.length}</span></div>`}h+=`<button class="op${m.n===n?' now':''}" data-n="${m.n}"${m.open?'':' disabled'}><i>${m.act===3?m.n-11:m.n+1}</i><b>${m.open?esc(m.title):'LOCKED'}</b>${m.bonus?icon('star').replace('<svg','<svg class="sr"'):''}${m.medal?medal(m.medal):m.n===n?'<em>NEXT</em>':m.open?medal(''):icon('lock')}</button>`}
    frame('MISSIONS',h);go(()=>P.close());for(const b of el.querySelectorAll('[data-n]'))b.onclick=()=>b.dataset.n==='duel'?duel():show(b.dataset.n==='free'?'free':+b.dataset.n);el.querySelector('.now')?.scrollIntoView({block:'nearest'})}
  let who='',kind='';
  /** Opponent, kind of fight, go. Everything is open; one opponent is recommended. */
  function duel(){sel='duel';const s=M.suggest();if(!who){const p=(M.data.pick||'').split('-');who=p[1]||s;kind=p[2]||'one'}const O=M.OPP[who],F=M.FIGHTS[kind],e=M.duelInfo(who,kind),sv=kind==='survive';
    const pick=(set,cur,k)=>'<div class="pick seg0">'+Object.keys(set).map(i=>`<button data-${k}="${i}"${i===cur?' class="on" aria-pressed="true"':''}>${set[i].name}${k==='o'?(M.duelInfo(i,kind).medal?medal(M.duelInfo(i,kind).medal):i===s?'<small>START HERE</small>':medal('')):''}</button>`).join('')+'</div>';
    const best=sv?(e.wave?e.wave+(e.wave>1?' WAVES':' WAVE'):'NONE YET'):e.t?clock(e.t):'NONE YET';
    frame('DOGFIGHT',`<h3 class="sec">OPPONENT</h3>${pick(M.OPP,who,'o')}<p>${esc(O.text)}</p><h3 class="sec">FIGHT</h3>${pick(M.FIGHTS,kind,'f')}<p>${esc(F.text)}</p><div class="goals"><div>${medal(e.medal)}Your best<span>${best}</span></div>${sv?'':`<div>${icon('duel')}Won and lost<span>${e.w} : ${e.l}</span></div>`}</div>`,'<button class="fly">FIGHT</button>');
    for(const b of el.querySelectorAll('[data-o]'))b.onclick=()=>{who=b.dataset.o;duel()};for(const b of el.querySelectorAll('[data-f]'))b.onclick=()=>{kind=b.dataset.f;duel()};go(list,()=>M.duel(who,kind))}
  function show(n){sel=n;const f=M.info(n),g=(m,t)=>`<div${f.medal===m?' class="hit"':''}>${medal(m)}${m[0].toUpperCase()+m.slice(1)}<span>${t}</span></div>`;
    frame(esc(f.title),`<p class="lead">${esc(f.brief)}</p>`+(f.bonus?`<div class="goals">${g('gold','under '+clock(f.par[0]))}${g('silver','under '+clock(f.par[1]))}${g('bronze','finish it')}<div class="${f.star?'hit':''}">${icon('star')}Bonus<span>${esc(f.bonus[0]+f.bonus.slice(1).toLowerCase())}</span></div>${f.medal?`<div>${medal(f.medal)}Your best<span>${f.t?clock(f.t):''}</span></div>`:''}</div>`:f.best?`<div class="goals"><div>${medal('gold')}Best run<span>${f.best} in a row</span></div></div>`:''),'<button class="fly">FLY</button>');go(list,()=>M.play(n))}
  const P={get open(){return!el.hidden},toggle(){if(el.hidden){el.hidden=false;list()}else P.close()},close(){el.hidden=true;sel=null},
    /** Escape: from a briefing to the list, from the list to the menu. */back(){if(el.hidden)return false;if(sel!==null)list();else P.close();return true},
    show(n){el.hidden=false;show(n)},duel(){el.hidden=false;duel()},
    /** The block between the big title and the buttons. */
    brief(box,m){box.innerHTML=(m.done?`<p class="bl">${m.t?`<b>TIME</b> ${clock(m.t)}  `:''}<b>${m.bonusOk?'★ BONUS':'BONUS'}</b> ${esc(m.bonusText)}${m.bonusOk?'':' (NOT YET)'}</p>`:'')+(m.head?`<h3>${esc(m.head)}</h3>`:'')+(m.text?`<p>${esc(m.text)}</p>`:'');box.hidden=!box.innerHTML}};
  return P}
