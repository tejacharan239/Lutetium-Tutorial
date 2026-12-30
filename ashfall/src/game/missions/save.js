// Campaign progress, one localStorage key. Anything old, broken or blocked reads as a fresh start; unknown entries are dropped.
export const KEY='ashCampaign',MEDALS=['bronze','silver','gold'];
/** duel: per opponent and fight {w wins, l losses, s losses in a row, medal, t best seconds, wave best wave}. pick: last choice in the menu. */
export function loadProgress(raw,ids,duels=[]){const d={v:1,done:{},fails:{},radio:1,patrol:0,duel:{},pick:''};let o=null;try{o=JSON.parse(raw||'null')}catch{}if(!o||typeof o!=='object'||Array.isArray(o))return d;
  for(const id of ids){const e=o.done?.[id];if(e&&typeof e==='object'&&MEDALS.includes(e.medal))d.done[id]={medal:e.medal,bonus:e.bonus?1:0,t:Number.isFinite(e.t)&&e.t>0?Math.round(e.t):0};const f=o.fails?.[id];if(Number.isFinite(f)&&f>0)d.fails[id]=Math.min(99,Math.floor(f))}
  if(o.radio===0)d.radio=0;if(Number.isFinite(o.patrol)&&o.patrol>0)d.patrol=Math.floor(o.patrol);
  const n=v=>Number.isFinite(v)&&v>0?Math.min(1e6,Math.floor(v)):0;for(const id of duels){const e=o.duel?.[id];if(e&&typeof e==='object')d.duel[id]={w:n(e.w),l:n(e.l),s:n(e.s),medal:MEDALS.includes(e.medal)?e.medal:'',t:n(e.t),wave:n(e.wave)}}if(duels.includes(o.pick))d.pick=o.pick;return d}
/** Keep the best of both runs. */
export function better(a,b){if(!a)return b;return{medal:MEDALS[Math.max(MEDALS.indexOf(a.medal),MEDALS.indexOf(b.medal))],bonus:a.bonus|b.bonus,t:a.t&&b.t?Math.min(a.t,b.t):a.t||b.t}}
export function progress(ids,duels){let raw=null;try{raw=localStorage[KEY]}catch{}const d=loadProgress(raw,ids,duels);return{d,save(){try{localStorage[KEY]=JSON.stringify(d)}catch{}}}}
