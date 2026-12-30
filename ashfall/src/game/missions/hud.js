// The objective block and the radio strip, drawn on the HUD canvas by ui.js. Both keep their wrapped text until it changes.
const FONT='ui-monospace,Menlo,Consolas,monospace',cream='#fff3dc';
function wrap(g,s,w){const o=[];let l='';for(const k of s.split(' ')){const n=l?l+' '+k:k;if(l&&g.measureText(n).width>w){o.push(l);l=k}else l=n}if(l)o.push(l);return o}
const O={s:'',w:0,L:[]},F={s:'',w:0,L:[],tw:0};
const two=n=>n<10?'0'+n:''+n;
/** Objective: what and where, progress, then one line that says why, how, or how it is going. Returns the y below it. */
export function drawObjective(g,m,cx,y,w,t){const size=12;g.font=`bold ${size}px ${FONT}`;const s=m.text+(m.total>1?`  ${m.got}/${m.total}`:'');if(O.s!==s||O.w!==w){O.s=s;O.w=w;O.L=wrap(g,s,w)}
  g.textAlign='center';g.fillStyle=m.stageT<5&&t*2.5%1<.35?'#ffb27d':cream;for(const l of O.L){y+=size;g.fillText(l,cx,y);y+=4}
  const c=m.clock,n=m.stageT<8&&m.why?m.why:m.note;if(c!==undefined){const q=Math.max(0,Math.ceil(c)),x=`${Math.floor(q/60)}:${two(q%60)}`;g.font=`bold 15px ${FONT}`;g.fillStyle=q<20?'#ff4a2e':'#ffb27d';y+=14;g.fillText(x,cx,y);y+=4}
  else if(m.dist>=0){g.font=`bold 11px ${FONT}`;g.fillStyle=m.dist<350?'#ff4a2e':'#ffb27d';y+=11;g.fillText(`${m.dist} M TO GO`,cx,y);y+=4}
  if(n){g.font=`bold 11px ${FONT}`;g.fillStyle='#fff3dcd0';y+=11;g.fillText(n,cx,y);y+=4}
  return y}
/** Radio: a thin dark strip with the speaker in front, at most three lines. */
export function drawRadio(g,r,cx,y,w){const size=12,lh=16;g.font=`bold ${size}px ${FONT}`;const s=r.who+'  '+r.text;if(F.s!==s||F.w!==w){F.s=s;F.w=w;F.L=wrap(g,s,w-24);F.tw=0;for(const l of F.L)F.tw=Math.max(F.tw,g.measureText(l).width)}
  const a=Math.min(1,r.t*5,Math.max(0,(r.dur+.8-r.t)*3)),bw=F.tw+24,x=cx-bw/2,h=F.L.length*lh+9;g.globalAlpha=a;g.shadowBlur=0;g.fillStyle='#0a1016b0';g.fillRect(x,y,bw,h);g.fillStyle='#a6f0da';g.fillRect(x,y,2.5,h);g.textAlign='left';
  for(let i=0;i<F.L.length;i++){const X=x+13,Y=y+5+lh*i+11;g.fillStyle=cream;if(!i){g.fillStyle='#a6f0da';g.fillText(r.who,X,Y);const d=g.measureText(r.who+'  ').width;g.fillStyle=cream;g.fillText(F.L[0].slice(r.who.length+2),X+d,Y)}else g.fillText(F.L[i],X,Y)}g.globalAlpha=1}
