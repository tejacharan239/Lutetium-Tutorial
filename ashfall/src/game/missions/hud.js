// The objective block and the radio strip, drawn on the HUD canvas by ui.js. Both keep their wrapped text until it changes.
const FONT='Barlow,system-ui,sans-serif',cream='#f6efe2';
function wrap(g,s,w){const o=[];let l='';for(const k of s.split(' ')){const n=l?l+' '+k:k;if(l&&g.measureText(n).width>w){o.push(l);l=k}else l=n}if(l)o.push(l);return o}
const O={s:'',w:0,L:[],N:[],k:'',bw:0},F={s:'',w:0,L:[],tw:0};
const two=n=>n<10?'0'+n:''+n;
/** Objective: what and where, progress, then one line that says why, how, or how it is going. Returns the y below it. */
export function drawObjective(g,m,cx,y,w,t){const size=15;g.font=`700 ${size}px ${FONT}`;const s=m.text+(m.total>1?`  ${m.got}/${m.total}`:'');if(O.s!==s||O.w!==w){O.s=s;O.w=w;O.L=wrap(g,s,w-28)}
  const c=m.clock,n=m.stageT<8&&m.why?m.why:m.note,q=c===undefined?-1:Math.max(0,Math.ceil(c)),big=q>=0?`${Math.floor(q/60)}:${two(q%60)}`:m.dist>=0?`${m.dist} M TO GO`:'',warn=q>=0?q<20:m.dist<350;
  if(O.k!==s+n+w){O.k=s+n+w;O.bw=0;for(const l of O.L)O.bw=Math.max(O.bw,g.measureText(l).width);g.font=`500 14px ${FONT}`;O.N=n?wrap(g,n,w-28):[];for(const l of O.N)O.bw=Math.max(O.bw,g.measureText(l).width)}
  const h=O.L.length*18+O.N.length*17+(big?21:0)+14,bw=Math.min(w,O.bw+28);g.shadowBlur=0;g.fillStyle='#090d12a8';g.beginPath();g.roundRect?.(cx-bw/2,y,bw,h,4);g.fill();g.fillStyle='#ff641c';g.fillRect(cx-bw/2,y,2.5,h);y+=7;
  g.textAlign='center';g.font=`700 ${size}px ${FONT}`;g.fillStyle=m.stageT<5&&t*2.5%1<.35?'#ffb27d':cream;for(const l of O.L){y+=18;g.fillText(l,cx,y-4)}
  if(big){y+=21;g.font=`700 20px ${FONT}`;g.fillStyle=warn?'#ff7a5c':'#ffb27d';g.fillText(big,cx,y-4)}
  g.font=`500 14px ${FONT}`;g.fillStyle='#f6efe2c8';for(const l of O.N){y+=17;g.fillText(l,cx,y-4)}y+=11;
  return y}
/** Radio: a thin dark strip with the speaker in front, at most three lines. */
export function drawRadio(g,r,cx,y,w){const size=15,lh=19;g.font=`700 ${size}px ${FONT}`;const s=r.who+'  '+r.text;if(F.s!==s||F.w!==w){F.s=s;F.w=w;F.L=wrap(g,s,w-24);F.tw=0;for(const l of F.L)F.tw=Math.max(F.tw,g.measureText(l).width)}
  const a=Math.min(1,r.t*5,Math.max(0,(r.dur+.8-r.t)*3)),bw=F.tw+24,x=cx-bw/2,h=F.L.length*lh+12;g.globalAlpha=a;g.shadowBlur=0;g.fillStyle='#090d12c8';g.beginPath();g.roundRect?.(x,y,bw,h,4);g.fill();g.fillStyle='#a6f0da';g.fillRect(x,y,2.5,h);g.textAlign='left';
  let left=Math.floor(r.t*46);for(let i=0;i<F.L.length&&left>0;i++){const X=x+13,Y=y+6+lh*i+13;g.fillStyle=cream;if(!i){g.fillStyle='#a6f0da';g.fillText(r.who,X,Y);const d=g.measureText(r.who+'  ').width;g.fillStyle=cream;const s0=F.L[0].slice(r.who.length+2);g.fillText(s0.slice(0,left),X+d,Y);left-=s0.length}else{g.fillText(F.L[i].slice(0,left),X,Y);left-=F.L[i].length}}g.globalAlpha=1}
