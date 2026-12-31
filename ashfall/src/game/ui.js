// Menus (DOM) and in-flight HUD (2D canvas).
import * as THREE from 'three';
import {clamp} from '../core/rng.js';
import {HALF,RUNWAY} from '../core/map.js';
import {RANKS} from './career.js';
import {icon,insignia,page,segments} from './kit.js';
import {createHangar} from './hangar.js';
import {createOps} from './missions/menu.js';
import {createHelp} from './help.js';
import {words} from './landing.js';
import {drawObjective,drawRadio} from './missions/hud.js';
import {createDuelHud} from './missions/duelhud.js';
const $=id=>document.getElementById(id);
const COARSE=matchMedia('(pointer:coarse)').matches;
export function createUI(ctx){
  const tile=(id,ic,t)=>`<button id="${id}" class="tile">${icon(ic)}<span>${t}</span></button>`,pad=(id,ic,t)=>`<button id="${id}">${icon(ic)}<span>${t}</span></button>`,row=(t,id,o,p='',c='')=>`<div class="row ${c}"><b>${t}</b><select id="${id}" tabindex="-1" aria-label="${t}">${o.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select>${p?`<p>${p}</p>`:''}</div>`;
  $('ui').innerHTML=`<header><div id="chip"></div><button id="bPause" class="ic" title="Pause" aria-label="Pause">${icon('pause')}</button><button id="bSet" class="ic" title="Settings" aria-label="Settings">${icon('set')}</button><button id="bSound" class="ic" title="Sound" aria-label="Sound"><svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3z"/><path id="wave"/></svg></button><button id="bFull" class="ic" title="Fullscreen" aria-label="Fullscreen">${icon('full')}</button></header>
  <main id="menu"><div id="tag"></div><h1 id="title"></h1><div id="brief"></div><div id="sum"></div><div id="rank"></div><div id="acts"><button id="go"></button>${tile('air','duel','')}${tile('bOps','missions','MISSIONS')}${tile('bHangar','hangar','HANGAR')}${tile('bPhoto','photo','PHOTO')}${tile('bHow','how','HOW TO FLY')}</div></main>
  <section id="ops" class="sheet" hidden></section><section id="how" class="sheet" hidden></section><section id="hangar" class="sheet" hidden></section>
  <section id="settings" class="sheet" hidden>${page('sX','SETTINGS',row('Graphics','sQ',[['low','LOW'],['medium','MEDIUM'],['high','HIGH'],['ultra','ULTRA']],'Lower is smoother. A change restarts the game.')+row('Flight control','sA',[['1','ASSISTED'],['0','DIRECT']],'Assisted turns where you steer and holds your line when you let go. Direct gives you raw roll and pull.')+row('Pitch','sI',[['0','UP = CLIMB'],['1','UP = DIVE']])+row('Buttons','sH',[['left','LEFT HAND'],['right','RIGHT HAND']],'','touchOnly')+row('Music','sM',[['1','ON'],['0','OFF']])+row('Radio text','sR',[['1','ON'],['0','OFF']])+row('Show frame rate','sF',[['0','OFF'],['1','ON']],'A small number at the top while you fly. 60 is smooth.')+'<p id="sS"></p>')}</section>
  <div id="cine"></div><div id="photo"><button id="phX" class="ic" aria-label="Close photo mode">${icon('back')}</button><p>Drag to look around, pinch to zoom</p></div>
  <footer><span><kbd>W A S D</kbd>FLY</span><span><kbd>Z X</kbd>THROTTLE</span><span><kbd>SHIFT</kbd>BOOST</span><span><kbd>V</kbd>FLIP</span><span><kbd>C</kbd>LOOK</span><span><kbd>Q E</kbd>ROLL</span><span><kbd>SPACE</kbd>GUN</span><span><kbd>F</kbd>MISSILE</span><span><kbd>R</kbd>FLARES</span></footer>
  <div id="pads"><div id="stick" hidden><i></i></div>${pad('tBoost','boost','BOOST')}${pad('tGun','gun','GUN')}${pad('tMsl','msl','MSL')}${pad('tFlr','flr','FLR')}${pad('tRoll','roll','ROLL')}${pad('tFlip','flip','FLIP')}<button id="tLook" hidden aria-label="Look at the enemy">${icon('look')}<span>LOOK</span></button><div id="thr" role="slider" aria-label="Throttle"><i></i><b></b><span>THROTTLE</span></div></div>`;segments($('settings'));
  const R=ctx.rules,A=()=>ctx.audio,cv=$('hud'),g=cv.getContext('2d'),I=ctx.input;let W=1,H=1,pr=1;
  const MS=R.missions,go=()=>{A().unlock();if(ctx.mode==='pause'&&!MS.card)ctx.setMode('fly');else if(ctx.mode!=='fly')MS.go()};
  const pause=()=>{if(ctx.mode==='fly')ctx.setMode('pause')};
  const settings=v=>{$('settings').hidden=!v;if(v)for(const s of $('settings').querySelectorAll('select'))s.paint?.();if(v)$('sS').textContent=ctx.sync?.state==='shared'?'Your progress is shared by all your devices. How smoothly the game runs is saved with it, to tune the next version.':'Your progress is saved on this device.';if(v){ops.close();how.close();hangar.close()}if(v&&ctx.mode==='fly')pause()};
  $('go').onclick=go;let other=false;$('air').onclick=()=>{A().unlock();if(other){$('settings').hidden=true;how.close();ops.duel()}else MS.again()};const ops=createOps(ctx,$('ops'),()=>A().unlock());const how=createHelp(ctx,$('how'),COARSE);const hangar=createHangar(ctx,$('hangar'),()=>{rank();if(ctx.mode!=='fly')ctx.draw()});$('bHangar').onclick=()=>{$('settings').hidden=true;ops.close();how.close();hangar.toggle()};$('bOps').onclick=()=>{$('settings').hidden=true;how.close();ops.toggle()};$('bHow').onclick=()=>{$('settings').hidden=true;ops.close();how.toggle()};$('sR').value=MS.data.radio?'1':'0';$('sR').onchange=e=>MS.setRadio(e.target.value==='1');$('bPause').onclick=pause;$('bSet').onclick=()=>settings($('settings').hidden);$('sX').onclick=()=>settings(false);
  const wave=()=>$('wave').setAttribute('d',A()?.muted||localStorage.ashMute==='1'?'M16 9l6 6m0-6-6 6':'M15 8q4 4 0 8M18 4q8 8 0 16');$('bSound').onclick=()=>{A().unlock();A().toggle();wave()};wave();
  if(!document.documentElement.requestFullscreen)$('bFull').hidden=true;$('bFull').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  $('sQ').value=ctx.q.name;$('sQ').onchange=e=>{localStorage.ashQuality=e.target.value;location.reload()};
  const assist=v=>{ctx.jet.state.assist=v;localStorage.ashAssist=v?'1':'0';$('sA').value=v?'1':'0'};assist(localStorage.ashAssist!=='0');$('sA').onchange=e=>assist(e.target.value==='1');
  $('sI').value=localStorage.ashInvert||'0';I.invert=$('sI').value==='1';$('sI').onchange=e=>{localStorage.ashInvert=e.target.value;I.invert=e.target.value==='1'};
  // touch buttons on one side, steering on the other
  const hand=v=>{document.body.dataset.hand=v;$('sH').value=v};hand(localStorage.ashHand==='right'?'right':'left');$('sH').onchange=e=>{localStorage.ashHand=e.target.value;hand(e.target.value)};
  $('sM').value=localStorage.ashMusic==='0'?'0':'1';$('sM').onchange=e=>A().music(e.target.value==='1');
  let fps=localStorage.ashFps==='1';$('sF').value=fps?'1':'0';$('sF').onchange=e=>{fps=e.target.value==='1';localStorage.ashFps=fps?'1':'0'};
  const K=R.career;
  const rank=()=>{const d=K.data,i=K.rank,n=K.next,lo=RANKS[i][1],f=Math.round((n?(d.xp-lo)/(n[1]-lo):1)*100),left=n?`${(n[1]-d.xp).toLocaleString('en-US')} XP TO ${n[0]}`:'TOP RANK';$('chip').innerHTML=`${insignia(i)}<div><b>${RANKS[i][0]}</b><i title="${left}"><u style="width:${f}%"></u></i></div>`;
    $('rank').innerHTML=`<div><b>${RANKS[i][0]}</b><span class="${K.rankUp?'up':''}">${K.rankUp?'PROMOTED':K.gained?`+${K.gained.toLocaleString('en-US')} XP`:left}</span></div><i><u style="width:${f}%"></u></i>`};
  $('ui').addEventListener('click',e=>{const b=e.target.closest('button');if(b){b.blur();if(ctx.mode!=='fly')A()?.tap()}});
  ctx.events.on('key',c=>{if(c==='Escape'||c==='KeyP'){if(ctx.director?.photo.open)ctx.director.photo.stop();else if(!$('settings').hidden)settings(false);else if(hangar.back());else if(how.back());else if(ops.back());else if(ctx.mode==='pause')go();else pause()}if((c==='Enter'||c==='Space')&&ctx.mode!=='fly'&&$('settings').hidden&&!ops.open&&!how.open&&!hangar.open&&!(ctx.mode==='dead'&&dead<=.9))go();if(c==='KeyT')setTimeout(()=>{$('sA').value=ctx.jet.state.assist===false?'0':'1'})});
  document.addEventListener('visibilitychange',()=>document.hidden&&pause());addEventListener('blur',()=>{if(!ctx.params.has('dev'))pause()});
  // photo mode: drag, pinch, wheel
  {const box=$('photo'),F=new Map(),ph=()=>ctx.director.photo;$('bPhoto').onclick=()=>ph().start();$('phX').onclick=()=>ph().stop();let gap=0;const two=()=>{const[a,b]=[...F.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
   box.onpointerdown=e=>{if(e.target.closest('button'))return;box.setPointerCapture(e.pointerId);F.set(e.pointerId,{x:e.clientX,y:e.clientY});box.classList.add('used');if(F.size===2)gap=two()};box.onpointermove=e=>{const p=F.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(F.size===2){const n=two();if(n>8){ph().zoom(gap/n);gap=n}}else ph().move(dx,dy)};box.onpointerup=box.onpointercancel=e=>F.delete(e.pointerId);box.onwheel=e=>ph().zoom(1+Math.sign(e.deltaY)*.08)}
  // throttle lever: drag it, or tap where it should go; it stays there
  {const t=$('thr');let id=null;const put=e=>{const b=t.getBoundingClientRect();I.throttle=clamp(1-(e.clientY-b.top-14)/(b.height-28));if(I.throttle<.05)I.throttle=0;if(I.throttle>.96)I.throttle=1;I.autoThrottle=false};
   t.onpointerdown=e=>{e.preventDefault();e.stopPropagation();id=e.pointerId;t.setPointerCapture(id);put(e)};t.onpointermove=e=>{if(e.pointerId===id)put(e)};t.onpointerup=t.onpointercancel=()=>{id=null}}
  // touch: drag anywhere on the side without buttons to steer
  let st=null;const hold=(id,k)=>{const b=$(id);b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);I.touch[k]=true;b.classList.add('on')};b.onpointerup=b.onpointercancel=()=>{I.touch[k]=false;b.classList.remove('on')}},tap=(id,c)=>{$(id).onpointerdown=e=>{e.preventDefault();I.press(c)}};
  hold('tBoost','boost');hold('tGun','gun');hold('tLook','look');tap('tMsl','KeyF');tap('tFlr','KeyR');tap('tRoll','KeyE');tap('tFlip','KeyV');
  addEventListener('pointerdown',e=>{if(ctx.mode!=='fly'||e.pointerType==='mouse'||st||e.target.closest('button,#thr')||(document.body.dataset.hand==='left'?e.clientX<W*.38:e.clientX>W*.62))return;st={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),map:Math.hypot(e.clientX-mapAt.x,e.clientY-mapAt.y)<Math.max(26,mapAt.r)&&!!mapAt.r,far:0};const k=$('stick');k.hidden=false;k.style.left=st.x+'px';k.style.top=st.y+'px'});
  const mapAt={x:0,y:0,r:0};addEventListener('pointermove',e=>{if(!st||st.id!==e.pointerId)return;st.far=Math.max(st.far,Math.hypot(e.clientX-st.x,e.clientY-st.y));const n=66,dx=e.clientX-st.x,dy=e.clientY-st.y,l=Math.hypot(dx,dy);if(l>n){st.x+=dx*(1-n/l);st.y+=dy*(1-n/l);const k=$('stick');k.style.left=st.x+'px';k.style.top=st.y+'px'}
    // fine near the centre, full only near the rim; a mostly sideways push does not climb or dive by accident, and the other way round
    const f=v=>{const u=clamp((Math.abs(v)-5)/(n*.92-5));return Math.sign(v)*(.38*u+.62*u**2.4)},X=e.clientX-st.x,Y=e.clientY-st.y,ax=Math.abs(X),ay=Math.abs(Y),soft=(a,b)=>clamp((a-b*.22)/(b*.33+1)),x=f(X)*(ax<ay?soft(ax,ay):1),y=f(Y)*(ay<ax?soft(ay,ax):1),kx=clamp(X/n,-1,1),ky=clamp(Y/n,-1,1);I.touch.x=x;I.touch.y=-y*(I.invert?-1:1);$('stick').firstChild.style.transform=`translate(${kx*46}px,${ky*46}px)`});
  const up=e=>{if(st?.id===e.pointerId){if(st.map&&st.far<9&&performance.now()-st.t<450&&e.type==='pointerup')R.nextFoe();/* a tap on the map: next enemy */st=null;I.touch.x=I.touch.y=0;$('stick').hidden=true;$('stick').firstChild.style.transform=''}};addEventListener('pointerup',up);addEventListener('pointercancel',up);

  const SA={l:0,r:0,t:0,b:0},probe=document.createElement('div');probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';document.body.append(probe);
  let dead=0;const v=new THREE.Vector3(),v2=new THREE.Vector3(),e=new THREE.Euler(),e2=new THREE.Euler();
  const U={resize(w,h){W=w;H=h;const c=getComputedStyle(probe);SA.l=parseFloat(c.paddingLeft)||0;SA.r=parseFloat(c.paddingRight)||0;SA.t=parseFloat(c.paddingTop)||0;SA.b=parseFloat(c.paddingBottom)||0;pr=Math.min(2,devicePixelRatio);cv.width=w*pr;cv.height=h*pr},
    setMode(m){ctx.director?.photo.stop();dead=0;K.bank();hangar.close();rank();document.body.toggleAttribute('data-card',!!MS.card);if(m!=='fly'){st=null;Object.assign(I.touch,{x:0,y:0,boost:false,gun:false,brake:false,look:false});for(const b of $('pads').querySelectorAll('.on'))b.classList.remove('on');$('stick').hidden=true;$('stick').firstChild.style.transform=''}const M=m==='fly'?null:MS.menu(m);ops.close();how.close();$('bHow').hidden=m==='dead';if(M){other=!!M.duel;$('tag').textContent=M.tag;$('title').textContent=M.title||'ASHFALL';$('title').className=/^(gold|silver|bronze)$/i.test(M.title||'')?M.title.toLowerCase():'';$('go').innerHTML=`<b>${M.go}</b>${icon('go')}`;$('air').hidden=!M.again;$('air').innerHTML=icon(M.duel?'duel':'again')+`<span>${M.again}</span>`;$('bHangar').hidden=m!=='home';$('bPhoto').hidden=m!=='pause';ops.brief($('brief'),M)}
      const db=m==='fly'?null:MS.debrief();$('sum').innerHTML=db?db.map(([a,b])=>`<div><b>${a}</b>${b}</div>`).join(''):m==='dead'||MS.card?`<div><b>${R.score.toLocaleString('en-US')}</b>SCORE</div><div><b>${(R.distance/1000).toFixed(1)} KM</b>FLOWN</div><div><b>${R.kills}</b>SHOT DOWN</div><div><b>${R.best.toLocaleString('en-US')}</b>${R.newBest?'NEW BEST':'BEST'}</div>`:m==='home'&&R.best?`<div><b>${R.best.toLocaleString('en-US')}</b>BEST SCORE</div>`:'';if(m==='fly')$('settings').hidden=true;g.clearRect(0,0,cv.width,cv.height)},
    update(dt){ctx.sync?.perf.frame();dead+=dt;hangar.update(dt);document.body.classList.toggle('late',dead>.9);if(ctx.mode!=='fly'){if(ctx.mode!=='pause')g.clearRect(0,0,cv.width,cv.height);return}if(ctx.director?.live){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);return}hud()}};
  const C='#fff3dc',OR='#ff7a35',WARN='#ff4a2e',GOOD='#a6f0da';
  function txt(s,x,y,size,align='left',col=C,font='Ash'){g.font=font==='Ash'?`${size}px Ash,sans-serif`:`700 ${Math.max(11.5,size*1.14).toFixed(1)}px Barlow,system-ui,sans-serif`;g.textAlign=align;g.fillStyle=col;g.fillText(s,x,y);if(size<20)g.fillText(s,x,y)}
  const DH=createDuelHud(ctx,g,txt);
  function proj(p){v.copy(p).project(ctx.camera);return v.z<1&&v.z>-1?{x:(v.x*.5+.5)*W,y:(-v.y*.5+.5)*H}:null}
  const m3=new THREE.Vector3();
  /** Objective markers: on the target when it is in view, on an ellipse around the aiming mark when it is not. */
  const used=[];const clear=(x,y)=>{for(let k=0;k<4;k++){if(!used.some(q=>Math.abs(q[0]-x)<62&&Math.abs(q[1]-y)<13))break;y+=14}used.push([x,y]);return y};
  function markers(cx,cy,u){used.length=0;const j=ctx.jet.state,cam=ctx.camera;if(j.onGround&&!R.air)return;let homeOnly=false;for(const k of R.missions.markers)if(k.kind==='home')homeOnly=true;for(const k of R.missions.markers){const x=ctx.sceneX(k.X),z=ctx.sceneZ(k.Z),d=Math.hypot(x-j.position.x,z-j.position.z);const need=k.kind==='base'&&R.low;if(k.kind==='base'&&(homeOnly||DH.shown()&&!need||R.guide||d<1200&&!need))continue;const T=k.target;if(T?.kind==='bandit'&&DH.shown())continue;
      m3.set(x,k.y??20,z).applyMatrix4(cam.matrixWorldInverse);const front=m3.z<0;v.set(x,k.y??20,z).project(cam);let px=(v.x*.5+.5)*W,py=(-v.y*.5+.5)*H;const own=k.kind==='base'||k.kind==='home',c=own?GOOD:k.kind==='gate'||k.kind==='lineup'?'#ffd9a0':k.kind==='friend'?'#9fd4ff':OR,rx=Math.min(W*.42,300*u),ry=Math.min(H*.26,190*u);
      const inside=front&&((px-cx)/rx)**2+((py-cy)/ry)**2<1;g.strokeStyle=g.fillStyle=c;g.globalAlpha=k.kind==='base'?need?.75+.25*Math.sin(R.time*6):.65:1;const lab=d<950?Math.round(d/10)*10+' M':(d/1000).toFixed(1)+' KM';
      if(inside&&T&&d<3200){g.globalAlpha=1;if(T!==R.lock)txt(lab,px,py+26*u,10*u,'center',c,'m');continue} // it already wears a target box
      if(inside){const q=7*u;g.beginPath();if(k.kind==='gate'){const F=H/(2*Math.tan(cam.fov*Math.PI/360))/Math.max(30,d),a=Math.max(q,Math.min(k.w,60)*F/2),b=Math.max(q,Math.min(k.h,45)*F/2);g.rect(px-a,py-b,a*2,b*2)}else{g.moveTo(px,py-q);g.lineTo(px+q,py);g.lineTo(px,py+q);g.lineTo(px-q,py);g.closePath()}g.stroke();if(Math.abs(Math.abs(px-cx)-Math.min(W*.3,330*u)-26*u)>58||Math.abs(py-13*u-cy)>30)/* not on top of speed or height */txt(k.kind==='base'?'BASE '+lab:k.kind==='lineup'?'LINE UP '+lab:k.kind==='gate'?'GATE '+lab:k.kind==='home'?'RUNWAY '+(d>200?lab:''):k.label?k.label+' '+lab:lab,px,py-13*u,need?Math.max(11,11*u):10*u,'center',c,'m')}
      else{const a=front?Math.atan2((py-cy)/ry,(px-cx)/rx):Math.atan2(.35,m3.x>0?1:-1);px=cx+Math.cos(a)*rx;py=cy+Math.sin(a)*ry;if(Math.abs(py-cy)<46*u&&Math.abs(px-cx)>90*u)py=cy+58*u; // clear of the speed and height read-outs
      const q=9*u;g.beginPath();g.moveTo(px+Math.cos(a)*q,py+Math.sin(a)*q);g.lineTo(px+Math.cos(a+2.4)*q,py+Math.sin(a+2.4)*q);g.lineTo(px+Math.cos(a-2.4)*q,py+Math.sin(a-2.4)*q);g.closePath();g.fill();txt(need?'BASE '+lab:lab,px-Math.sign(Math.cos(a))*16*u,clear(px,py+4*u),10*u,Math.cos(a)>0?'right':'left',c,'m')}
      g.globalAlpha=1}}
  /** The way down: a frame every few hundred metres along the approach, and the outline of the runway. */
  const q0=new THREE.Vector3();const pt=(X,y,Z)=>{q0.set(ctx.sceneX(X),y,ctx.sceneZ(Z)).applyMatrix4(ctx.camera.matrixWorldInverse);if(q0.z>-3)return null;v.copy(q0).applyMatrix4(ctx.camera.projectionMatrix);return[(v.x*.5+.5)*W,(-v.y*.5+.5)*H]};
  const poly=P=>{for(const p of P)if(!p)return;g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.stroke()};
  function approach(u){const L=R.landing,e=L.end,j=ctx.jet.state;if(!e||j.onGround)return;g.save();g.strokeStyle=GOOD;g.lineWidth=2*u;const hw=RUNWAY.width/2;
    for(const f of e.frames){if(L.al<f.al+20)continue;const Z=e.to-e.f*f.al,w=f.w/2,h=f.h/2;g.globalAlpha=clamp(1.15-Math.abs(L.al-f.al)/3600,.3,.95);poly([pt(RUNWAY.X-w,f.y+h,Z),pt(RUNWAY.X+w,f.y+h,Z),pt(RUNWAY.X+w,f.y-h,Z),pt(RUNWAY.X-w,f.y-h,Z)])}
    g.globalAlpha=.8;const a=Math.max(-2200,Math.min(0,L.al-60)),Z0=e.to-e.f*a,Z1=e.f>0?RUNWAY.Z0:RUNWAY.Z1;poly([pt(RUNWAY.X-hw,.5,Z0),pt(RUNWAY.X+hw,.5,Z0),pt(RUNWAY.X+hw,.5,Z1),pt(RUNWAY.X-hw,.5,Z1)]);g.restore()}
  /** Somebody on the tail: an arrow at the bottom of the aiming area, pointing to the side it is on. */
  function tailCue(cx,cy,u,t){const b=R.behind;if(!b||b.target===R.focus&&DH.shown()||ctx.jet.state.flip||R.guide)return;const y=cy+H*(H>W?.17:.25),x=cx+clamp(b.side,-1,1)*Math.min(W*.2,130*u),q=11*u,k=t*3%1<.5?1:.55,s='ENEMY BEHIND '+Math.round(b.d/50)*50+' M';g.fillStyle=WARN;g.globalAlpha=k;g.beginPath();g.moveTo(x,y+q);g.lineTo(x-q,y-q*.5);g.lineTo(x,y-q*.05);g.lineTo(x+q,y-q*.5);g.fill();g.globalAlpha=1;txt(s,cx,y+q+Math.max(13,14*u),Math.max(11,12*u),'center','#ffb3a4','m')}
  let map=null;
  /** Round, heading-up map: 3 km across, objectives on the rim when further away. */
  function minimap(u,mr,small,m){const j=ctx.jet.state;if(!map)try{map=ctx.world.mapCanvas()}catch{return}const r=(small?46:66)*Math.max(u,.8),x=!small&&COARSE&&document.body.dataset.hand==='right'?Math.max(m,SA.l+8)+r:W-mr-r,y=small?m+62+r:H-m-r,S=r/(R.focus?2400:1500),X=ctx.absX(j.position.x),Z=ctx.absZ(j.position.z),h=j.heading||0;mapAt.x=x;mapAt.y=y;mapAt.r=r;g.save();g.shadowBlur=0;g.beginPath();g.arc(x,y,r,0,7);g.fillStyle='#0a1218c8';g.fill();g.save();g.clip();g.translate(x,y);g.rotate(h);g.globalAlpha=.9;const k=S*2*HALF;g.drawImage(map,-(X+HALF)*S,-(Z+HALF)*S,k,k);
    g.globalAlpha=1;g.fillStyle='#a6f0da';g.fillRect((RUNWAY.X-26-X)*S,(RUNWAY.Z1-Z)*S,Math.max(2,52*S),(RUNWAY.Z0-RUNWAY.Z1)*S);
    for(const T of ctx.physics.targets){if(!T.alive||T.friendly)continue;g.fillStyle=WARN;g.beginPath();g.arc((ctx.absX(T.position.x)-X)*S,(ctx.absZ(T.position.z)-Z)*S,2.6*u,0,7);g.fill()}if(R.wing?.alive){g.fillStyle='#9fd4ff';g.beginPath();g.arc((ctx.absX(R.wing.position.x)-X)*S,(ctx.absZ(R.wing.position.z)-Z)*S,2.6*u,0,7);g.fill()}g.restore();
    g.strokeStyle='#fff3dc70';g.lineWidth=1;g.beginPath();g.arc(x,y,r,0,7);g.stroke();
    for(const q of R.missions.markers){let dx=(q.X-X)*S,dz=(q.Z-Z)*S;const l=Math.hypot(dx,dz);if(l>r-4){dx*=(r-4)/l;dz*=(r-4)/l}const a=Math.cos(h),b=Math.sin(h),px=x+dx*a-dz*b,py=y+dx*b+dz*a;if(q.target&&q.target===R.focus){g.strokeStyle='#fff';g.lineWidth=1.5;g.beginPath();g.arc(px,py,5.5*Math.max(u,.7),0,7);g.stroke()}g.fillStyle=q.kind==='base'||q.kind==='home'?GOOD:q.kind==='gate'||q.kind==='lineup'?'#ffd9a0':q.kind==='friend'?'#9fd4ff':OR;g.beginPath();g.arc(px,py,3.4*u,0,7);g.fill()}
    g.fillStyle=C;g.beginPath();g.moveTo(x,y-7*u);g.lineTo(x+5*u,y+6*u);g.lineTo(x,y+3*u);g.lineTo(x-5*u,y+6*u);g.fill();g.restore();g.shadowBlur=5;if(R.foes>1&&!j.onGround)txt(COARSE?'TAP: NEXT':'G: NEXT',x,small?y+r+12:y-r-6,9,'center','#ffc9a8','m')}
  // a store button: how many, and a fill that rises while the next one is loaded
  const shown={};function store(id,lab,n,f,on){const k=n+'|'+(on?Math.round(f*20):-1);if(shown[id]===k)return;shown[id]=k;const b=$(id);b.innerHTML=icon(lab.toLowerCase())+`<span>${lab} <b>${n}</b></span>`;b.setAttribute('aria-label',lab+' '+n);b.style.setProperty('--f',on?Math.round(f*20)*5+'%':'0%');b.classList.toggle('none',!n)}
  const thr=$('thr'),tf=thr.children[0],tb=thr.children[1];let tv=-1;
  function hud(){if(tv!==I.throttle){tv=I.throttle;tf.style.height=tv*100+'%';tb.style.bottom=`calc(${tv} * (100% - 28px))`;tb.textContent=Math.round(tv*100)}
    const j=ctx.jet.state,u=clamp(Math.min(W/1280,H/720),.62,1.5),cx=W/2,cy=H*.46,m=Math.max(18,W*.04),small=W<760,t=R.time||0;g.setTransform(pr,0,0,pr,0,0);g.clearRect(0,0,W,H);g.shadowColor='#060a10f0';g.shadowBlur=5;g.lineWidth=1.5*u;g.strokeStyle=C;
    // score and hull
    const mx=Math.max(m,SA.l+8),mr=Math.max(m,SA.r+8);txt(String(R.score).padStart(6,'0'),mx,m+24*u,36*u);txt((R.distance/1000).toFixed(2)+' KM'+(R.combo>1?'   ×'+R.combo:''),mx,m+46*u,12*u,'left',R.combo>1?OR:C,'m');
    // speed / altitude either side of the aiming mark
    const dx=Math.min(W*.3,330*u),gx=(x,s,big,lab,al)=>{const d=al==='right'?-1:1;g.globalAlpha=DH.over(x+d*28*u,cy)?.16:1;g.beginPath();g.moveTo(x,cy-20*u);g.lineTo(x,cy+22*u);g.strokeStyle=OR;g.stroke();txt(big,x+d*9*u,cy+13*u,27*u,al);txt(lab,x+d*9*u,cy-10*u,10*u,al,'#fff3dcb0','m');g.globalAlpha=1};
    gx(cx-dx,1,String(Math.round(j.speed*3.6)),'KM/H','right');gx(cx+dx,1,String(Math.round(j.position.y)),'ALT M','left');
    if(!small){txt('G '+j.g.toFixed(1),cx-dx-9*u,cy+36*u,12*u,'right',j.g>7?WARN:C,'m');txt('M '+j.mach.toFixed(2),cx+dx+9*u,cy+36*u,12*u,'left',C,'m')}
    DH.draw(cx,cy,u,t,W,H); // against a fighter: its box and the lead circle take the place of the horizon bar and the path marker
    // horizon bar and flight-path marker
    if(!DH.boxed()){    e.setFromQuaternion(j.quaternion,'YXZ');g.strokeStyle='#fff3dc90';g.save();g.translate(cx,cy);g.rotate(-e.z+e2.setFromQuaternion(ctx.camera.quaternion,'YXZ').z);for(const s of[-1,1]){g.beginPath();g.moveTo(s*70*u,0);g.lineTo(s*118*u,0);g.lineTo(s*118*u,5*u);g.stroke()}g.restore();
    v.copy(j.velocity).multiplyScalar(2.2).add(j.position);const f=proj(v);if(f&&f.y<H*.9){g.strokeStyle=C;g.beginPath();g.arc(f.x,f.y,6*u,0,7);g.moveTo(f.x-6*u,f.y);g.lineTo(f.x-14*u,f.y);g.moveTo(f.x+6*u,f.y);g.lineTo(f.x+14*u,f.y);g.moveTo(f.x,f.y-6*u);g.lineTo(f.x,f.y-11*u);g.stroke()}}
    // targets
    for(const T of ctx.physics.targets||[]){if(!T.alive||T.friendly||T.kind==='bandit'&&DH.shown())continue;const p=proj(T.position);if(!p)continue;const L=T===R.lock,k=(L?22-7*R.lockT:12)*u;g.strokeStyle=L&&R.lockT>=1?WARN:OR;g.beginPath();for(const a of[-1,1])for(const b of[-1,1]){g.moveTo(p.x+a*k,p.y+b*k*.45);g.lineTo(p.x+a*k,p.y+b*k);g.lineTo(p.x+a*k*.45,p.y+b*k)}g.stroke();if(L){txt(Math.round(T.position.distanceTo(j.position))+' M',p.x+k+6*u,p.y+4*u,11*u,'left',C,'m');if(R.lockT>=1)txt('LOCK',p.x,p.y-k-6*u,12*u,'center',WARN,'m')}}
    if(fps&&ctx.sync)txt(ctx.sync.perf.fps+' FPS',cx,Math.max(m,SA.t+4)+12*u,12*u,'center',ctx.sync.perf.fps>=55?GOOD:ctx.sync.perf.fps>=40?'#ffd9a0':'#ff9c86','m');
    if(R.guide)approach(u);markers(cx,cy,u);tailCue(cx,cy,u,t);
    // hit and kill confirmation around the aiming mark
    {const h=t-(R.hitT??-9),k=t-(R.killT??-9);if(h<.16||k<.55){const K=k<.55,a=K?1-k/.55:1-h/.16,r0=(K?13:9)*u,r1=(K?26:17)*u,q=R.lock?.alive?proj(R.lock.position):null,x=K||!q?cx:q.x,y=K||!q?cy:q.y;g.globalAlpha=a;g.strokeStyle=K?OR:'#fff';g.lineWidth=(K?3.4:2.2)*u;g.beginPath();for(const s of[-1,1])for(const w of[-1,1]){g.moveTo(x+s*r0,y+w*r0);g.lineTo(x+s*r1,y+w*r1)}g.stroke();g.globalAlpha=1;g.lineWidth=1.5*u}}
    // message line: missile warning beats obstacle hint beats score toast
    const my=Math.max(m+30*u,H*.15);let msg='',col=C,bg='#0a1016a0';const ta=R.toast?t-R.toast.t:9,M=R.missions.cur;
    
    if(R.warn>0&&(t*6%1<.65)){msg='MISSILE   FLARES '+(COARSE?'FLR':'[R]');col='#fff';bg='#c22412d0'}
    else if(t-R.brk.t<1.7){msg=R.brk.side>0?'BREAK RIGHT  »':'«  BREAK LEFT';col='#fff';bg='#c22412d0'}
    else if(R.prompt==='throttle'){msg=COARSE?'PUSH THE THROTTLE UP':'HOLD SHIFT TO TAKE OFF'}
    else if(R.prompt==='pull'){msg=COARSE?(I.invert?'DRAG DOWN TO CLIMB':'DRAG UP TO CLIMB'):(I.invert?'PRESS S':'PRESS W')+' TO CLIMB';col=GOOD}
    else if(R.guide&&(j.onGround||R.landing.step)&&!(ta<2.6&&R.toast?.big)&&words(R.landing.step)){msg=words(R.landing.step,COARSE);col=GOOD}
    else if(R.edge){msg='EDGE OF THE SECTOR   TURN BACK';col='#ffc58a'}
    else if(R.radar>.12&&!R.under){msg=R.radar>=1?'RADAR LOCK   GET BELOW 100 M':'RADAR SEES YOU   GET LOW';col=R.radar>=1?'#fff':'#ffc58a';if(R.radar>=1)bg='#c22412d0'}
    else if(ta<(R.toast?.big?2.6:1.1)&&(R.toast.pts||R.toast.big)){msg=R.toast.text+(R.toast.pts?'   +'+R.toast.pts:'');col='#16181b';bg='#ff7a35e8'}
    else if(ta<1.4&&R.toast)msg=R.toast.text;
    if(msg){g.font=`${20*u}px Ash,sans-serif`;let fs=20*u,w=g.measureText(msg).width/2+22*u;if(small){const k=Math.min(1,(W/2-mr-92*Math.max(u,.8)-6)/w);fs*=k;w*=k} // clear of the map
      g.shadowBlur=0;g.fillStyle=bg;g.beginPath();g.moveTo(cx-w,my-17*u);g.lineTo(cx+w-8*u,my-17*u);g.lineTo(cx+w,my+15*u);g.lineTo(cx-w+8*u,my+15*u);g.fill();txt(msg,cx,my+7*u,fs,'center',col)}
    {g.shadowBlur=5;const tall=H>W,y0=tall?m+62+2*46*Math.max(u,.8)+20:my+(msg?36*u:24*u);let y=M?drawObjective(g,M,cx,y0,Math.min(W-28,460),t):y0; // upright phones: under the map, full width
      if(R.air&&R.low&&!j.onGround&&!R.guide&&!/home|land|fight/.test(M?.def.stages[M.stage].do||'')){txt(R.hull<.45?'LOW PASS OVER THE RUNWAY TO REPAIR':'LOW PASS OVER THE RUNWAY TO REARM',cx,y+10,11,'center',GOOD,'m');y+=18}if(MS.radio&&MS.data.radio)drawRadio(g,MS.radio,cx,y+4,Math.min(W-28,small?460:560))}
    minimap(u,mr,small,m);
    // bottom row: hull, boost, stores
    const top=small||COARSE,by=top?m+84*u:H-m-6*u,bw=top?110*u:170*u,bar=(x,y,val,lab,c)=>{g.shadowBlur=4;txt(lab,x,y-7*u,10*u,'left',C,'m');g.fillStyle='#fff3dc38';g.fillRect(x,y,bw,4*u);g.fillStyle=c;g.fillRect(x,y,bw*clamp(val),4*u)};
    bar(mx,by,R.hull,'HULL',R.hull<.35?WARN:C);if(!top)bar(mx+bw+26*u,by,j.fuel,'BOOST',OR);else bar(mx,by+Math.max(24*u,20),j.fuel,'BOOST',OR);if(!COARSE)bar(mx+(top?0:2*(bw+26*u)),by+(top?48*u:0),I.throttle,'THROTTLE  '+Math.round(I.throttle*100),GOOD);
    if(!COARSE){const mq=small?0:158*u;const yy=small?Math.max(by+2*u,196):by+2*u,x1=W-mr-mq,wd=88*u;txt('FLARES '+R.flares,x1,yy,12*u,'right',R.flares?C:WARN,'m');txt('MISSILES '+R.missiles,x1-wd-14*u,yy,12*u,'right',R.missiles?C:WARN,'m');for(const[x,f,on]of[[x1,R.flrT,R.flares<R.maxFlares],[x1-wd-14*u,R.mslT,R.missiles<R.maxMissiles]])if(on){g.fillStyle='#fff3dc38';g.fillRect(x-wd,yy+5*u,wd,3*u);g.fillStyle=GOOD;g.fillRect(x-wd,yy+5*u,wd*f,3*u)}}
    else{store('tMsl','MSL',R.missiles,R.mslT,R.missiles<R.maxMissiles);store('tFlr','FLR',R.flares,R.flrT,R.flares<R.maxFlares);$('tMsl').classList.toggle('dim',!(R.lock&&R.lockT>=1));$('tFlip').classList.toggle('hot',!!R.behind&&!j.flip);$('tFlip').classList.toggle('dim',j.phase!=='fly');$('tLook').hidden=!DH.shown()}
    if(j.assist===false)txt('DIRECT CONTROL',cx,H-m,11*u,'center','#fff3dcb0','m');g.shadowBlur=0}
  U.refresh=()=>{if(ctx.mode==='home'&&!ops.open&&!how.open&&!hangar.open&&$('settings').hidden)U.setMode('home');else rank()};
  return U}
