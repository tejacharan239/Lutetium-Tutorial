// The objective and the radio, drawn on the HUD canvas by ui.js as a narrow column at the left edge: the middle of the picture belongs to the flying.
// An objective is spelled out for a few seconds when it changes, then folds up to one line.
const FONT='Barlow,system-ui,sans-serif',cream='#f6efe2';
function wrap(g,s,w){const o=[];let l='';for(const k of s.split(' ')){const n=l?l+' '+k:k;if(l&&g.measureText(n).width>w){o.push(l);l=k}else l=n}if(l)o.push(l);return o}
const two=n=>n<10?'0'+n:''+n,fit=(g,s,w)=>{if(g.measureText(s).width<=w)return s;while(s.length>3&&g.measureText(s+'…').width>w)s=s.slice(0,-1);return s.trimEnd()+'…'};
const O={s:'',k:'',L:[],N:[],t0:-99},F={s:'',w:0,L:[]};
/** x, y: top left corner. Returns the y below it. */
export function drawObjective(g,m,x,y,w,t){const s=m.text+(m.total>1?`  ${m.got}/${m.total}`:''),note=m.stageT<8&&m.why?m.why:m.note,key=m.text+note+Math.round(w);if(O.k!==key||O.s!==s){if(O.k!==key)O.t0=t;if(t<O.t0)O.t0=t;O.k=key;O.s=s;g.font=`700 14px ${FONT}`;O.L=wrap(g,s,w-12);g.font=`500 13px ${FONT}`;O.N=note?wrap(g,note,w-12):[]}
  const c=m.clock,q=c===undefined?-1:Math.max(0,Math.ceil(c)),big=q>=0?`${Math.floor(q/60)}:${two(q%60)}`:m.dist>=0?`${m.dist} M`:'',warn=q>=0?q<20:m.dist<350,full=t-O.t0<6.5&&t>=O.t0,fresh=m.stageT<5&&t*2.5%1<.35;
  g.textAlign='left';g.shadowBlur=5;g.fillStyle='#ff641c';const y0=y;
  if(full){y+=4;g.font=`700 14px ${FONT}`;g.fillStyle=fresh?'#ffb27d':cream;for(const l of O.L){y+=16;g.fillText(l,x+9,y-4)}g.font=`500 13px ${FONT}`;g.fillStyle='#f6efe2d0';for(const l of O.N){y+=15;g.fillText(l,x+9,y-4)}}
  else{y+=18;g.font=`700 13px ${FONT}`;g.fillStyle='#f6efe2c8';g.fillText(fit(g,s,w-12-(big?44:0)),x+9,y-5)}
  if(big){if(full){y+=19;g.font=`700 17px ${FONT}`;g.fillStyle=warn?'#ff7a5c':'#ffb27d';g.fillText(big,x+9,y-4)}else{g.textAlign='right';g.font=`700 15px ${FONT}`;g.fillStyle=warn?'#ff7a5c':'#ffb27d';g.fillText(big,x+w,y-5);g.textAlign='left'}}
  if(m.meter){const e=m.meter,bw=Math.min(w-12,150);y+=15;g.shadowBlur=5;g.font=`700 12px ${FONT}`;g.fillStyle=e.bad?'#ff7a5c':'#a6f0da';g.fillText(e.label,x+9,y-3);y+=8;g.fillStyle='#f6efe238';g.fillRect(x+9,y-6,bw,5);g.fillStyle=e.bad?'#ff5a3c':'#8fe6cd';g.fillRect(x+9,y-6,bw*Math.max(0,Math.min(1,e.v)),5)}
  g.shadowBlur=0;g.fillStyle='#ff641c';g.fillRect(x,y0+3,2.5,y-y0-2);return y+2}
/** Radio: the same column, the speaker in mint, without a box. */
export function drawRadio(g,r,x,y,w){const lh=16;g.font=`700 13.5px ${FONT}`;const s=r.who+'  '+r.text;if(F.s!==s||F.w!==w){F.s=s;F.w=w;F.L=wrap(g,s,w-12)}
  const a=Math.min(1,r.t*5,Math.max(0,(r.dur+.8-r.t)*3)),h=F.L.length*lh+4;g.globalAlpha=a*.95;g.shadowBlur=0;g.fillStyle='#8fe6cd';g.fillRect(x,y+1,2.5,h);g.shadowBlur=5;g.textAlign='left';
  let left=Math.floor(r.t*46);for(let i=0;i<F.L.length&&left>0;i++){const X=x+9,Y=y+lh*i+14;if(!i){g.fillStyle='#a6f0da';g.fillText(r.who,X,Y);const d=g.measureText(r.who+'  ').width;g.fillStyle=cream;const s0=F.L[0].slice(r.who.length+1).trimStart();g.fillText(s0.slice(0,left),X+d,Y);left-=s0.length}else{g.fillStyle=cream;g.fillText(F.L[i].slice(0,left),X,Y);left-=F.L[i].length}}g.globalAlpha=1;return y+h}
/** Before take-off: what to do, how far, and how. */
export function drawStep(g,x,y,w,title,far,hint){g.textAlign='left';g.shadowBlur=6;g.font='22px Ash,sans-serif';g.fillStyle=cream;g.fillText(title,x+11,y+19);g.font=`700 15px ${FONT}`;g.fillStyle='#8fe6cd';g.fillText(far,x+11,y+38);let h=42;if(hint){g.font=`500 14px ${FONT}`;g.fillStyle='#f6efe2d8';for(const l of wrap(g,hint,w)){h+=17;g.fillText(l,x+11,y+h-2)}}g.shadowBlur=0;g.fillStyle='#ff641c';g.fillRect(x,y+1,3,h)}
