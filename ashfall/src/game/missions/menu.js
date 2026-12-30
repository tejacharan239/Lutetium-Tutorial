// Mission select and briefing (DOM). Styles: the marked block at the end of page.css.
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const clock=t=>`${Math.floor(t/60)}:${String(Math.round(t)%60).padStart(2,'0')}`;
const medal=m=>m?`<em class="md ${m}" title="${m}"></em>`:'';
export function createOps(ctx,el,unlock){const M=ctx.rules.missions;let sel=null;
  function list(){sel=null;const L=M.list(),n=M.next;let h='<h2>MISSIONS</h2><button class="op free" data-n="free"><b>FREE PATROL</b><span>ENDLESS</span></button><button class="op" data-n="duel"><b>DOGFIGHT</b><span>1 ON 1, 2 ON 2, SURVIVE</span></button>',act=-1;
    for(const m of L){if(m.act!==act){act=m.act;h+=`<h3>ACT ${act+1}  ${M.acts[act]}</h3>`}h+=`<button class="op${m.n===n?' now':''}" data-n="${m.n}"${m.open?'':' disabled'}><i>${m.n+1}</i><b>${m.open?esc(m.title):'LOCKED'}</b>${m.bonus?'<u title="bonus">★</u>':''}${medal(m.medal)}${m.n===n&&!m.medal?'<span>NEXT</span>':''}</button>`}
    el.innerHTML=h+'<button id="opX">CLOSE</button>';el.scrollTop=0;el.querySelector('#opX').onclick=()=>P.close();for(const b of el.querySelectorAll('.op'))b.onclick=()=>b.dataset.n==='duel'?duel():show(b.dataset.n==='free'?'free':+b.dataset.n)}
  let who='',kind='';
  /** Opponent, kind of fight, go. Everything is open; one opponent is recommended. */
  function duel(){sel='duel';const s=M.suggest();if(!who){const p=(M.data.pick||'').split('-');who=p[1]||s;kind=p[2]||'one'}const O=M.OPP[who],F=M.FIGHTS[kind],e=M.duelInfo(who,kind),sv=kind==='survive';
    const seg=(set,cur,k)=>'<div class="seg">'+Object.keys(set).map(i=>`<button data-${k}="${i}"${i===cur?' class="on" aria-pressed="true"':''}>${set[i].name}${k==='o'&&i===s?'<small>START HERE</small>':k==='o'&&M.duelInfo(i,kind).medal?medal(M.duelInfo(i,kind).medal):''}</button>`).join('')+'</div>';
    el.innerHTML=`<h2>DOGFIGHT</h2><h3>OPPONENT</h3>${seg(M.OPP,who,'o')}<p class="bt">${esc(O.text)}</p><h3>FIGHT</h3>${seg(M.FIGHTS,kind,'f')}<p class="bt">${esc(F.text)}</p>`+
      `<p class="bl"><b>YOUR BEST</b> ${e.medal?medal(e.medal)+' ':''}${sv?(e.wave?e.wave+(e.wave>1?' WAVES':' WAVE'):'NONE YET'):e.t?clock(e.t)+`  <b>WON</b> ${e.w}  <b>LOST</b> ${e.l}`:e.l?`<b>WON</b> 0  <b>LOST</b> ${e.l}`:'NONE YET'}</p><div class="br"><button class="fly">FIGHT <b>»</b></button><button class="bk">BACK</button></div>`;
    el.scrollTop=0;for(const b of el.querySelectorAll('[data-o]'))b.onclick=()=>{who=b.dataset.o;duel()};for(const b of el.querySelectorAll('[data-f]'))b.onclick=()=>{kind=b.dataset.f;duel()};
    el.querySelector('.fly').onclick=()=>{unlock();P.close();M.duel(who,kind)};el.querySelector('.bk').onclick=list}
  function show(n){sel=n;const f=M.info(n);el.innerHTML=`<h2>${esc(f.title)}</h2><p class="bt">${esc(f.brief)}</p>`+(f.bonus?`<p class="bl"><b>BONUS</b> ${esc(f.bonus)}</p><p class="bl"><b>GOLD</b> UNDER ${clock(f.par[0])}  <b>SILVER</b> ${clock(f.par[1])}</p>`:'')+(f.medal?`<p class="bl"><b>YOUR BEST</b> ${medal(f.medal)} ${f.t?clock(f.t):''}${f.star?' ★':''}</p>`:f.best?`<p class="bl"><b>BEST RUN</b> ${f.best} IN A ROW</p>`:'')+'<div class="br"><button class="fly">FLY <b>»</b></button><button class="bk">BACK</button></div>';
    el.scrollTop=0;el.querySelector('.fly').onclick=()=>{unlock();P.close();M.play(n)};el.querySelector('.bk').onclick=list}
  const P={get open(){return!el.hidden},toggle(){if(el.hidden){el.hidden=false;list()}else P.close()},close(){el.hidden=true;sel=null},
    /** Escape: from a briefing to the list, from the list to the menu. */back(){if(el.hidden)return false;if(sel!==null)list();else P.close();return true},
    show(n){el.hidden=false;show(n)},duel(){el.hidden=false;duel()},
    /** The block between the big title and the buttons. */
    brief(box,m){box.innerHTML=(m.done?`<p class="bl">${m.t?`<b>TIME</b> ${clock(m.t)}  `:''}<b>${m.bonusOk?'★ BONUS':'BONUS'}</b> ${esc(m.bonusText)}${m.bonusOk?'':' (NOT YET)'}</p>`:'')+(m.head?`<h3>${esc(m.head)}</h3>`:'')+(m.text?`<p>${esc(m.text)}</p>`:'');box.hidden=!box.innerHTML}};
  return P}
