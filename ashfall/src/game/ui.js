// Menus (DOM) and in-flight HUD (2D canvas).
import * as THREE from 'three';
import {clamp} from '../core/rng.js';
const $=id=>document.getElementById(id);
const LOGO='<svg class="logo" viewBox="0 0 52 32"><path d="M0 3h18l8 11 8-11h18L41 10h-5L26 26 16 10h-5zM9 14h6l9 15zM43 14h-6l-9 15z"/></svg>';
const COARSE=matchMedia('(pointer:coarse)').matches;
export function createUI(ctx){
  $('ui').innerHTML=`<header>${LOGO}<span>SECTOR 07</span><button id="bPause" title="Pause" aria-label="Pause">II</button><button id="bSet" title="Settings" aria-label="Settings"><svg viewBox="0 0 24 24"><path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/></svg></button><button id="bSound" title="Sound" aria-label="Sound"><svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3z"/><path id="wave"/></svg></button><button id="bFull" title="Fullscreen" aria-label="Fullscreen"><svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg></button></header>
  <main id="menu"><div id="tag"></div><h1 id="title"></h1><div id="sum"></div><button id="go"></button></main>
  <section id="settings" hidden><h2>SETTINGS</h2><label>GRAPHICS<select id="sQ"><option value="low">LOW</option><option value="medium">MEDIUM</option><option value="high">HIGH</option><option value="ultra">ULTRA</option></select></label><p>Changing graphics restarts the game.</p><label>FLIGHT CONTROL<select id="sA"><option value="1">ASSISTED</option><option value="0">DIRECT</option></select></label><p>Assisted levels the wings and follows the avenue. Direct gives you raw roll and pull.</p><label>PITCH<select id="sI"><option value="0">UP = CLIMB</option><option value="1">UP = DIVE</option></select></label><label class="touchOnly">BUTTONS<select id="sH"><option value="left">LEFT HAND</option><option value="right">RIGHT HAND</option></select></label><button id="sX">DONE</button></section>
  <footer><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> FLY</span><span><kbd>SHIFT</kbd> BOOST</span><span><kbd>Q</kbd><kbd>E</kbd> ROLL</span><span><kbd>SPACE</kbd> GUN</span><span><kbd>F</kbd> MISSILE</span><span><kbd>R</kbd> FLARES</span></footer>
  <div id="pads"><div id="stick" hidden><i></i></div><button id="tBoost">BOOST</button><button id="tGun">GUN</button><button id="tMsl">MSL</button><button id="tFlr">FLR</button><button id="tRoll">ROLL</button></div>`;
  const R=ctx.rules,A=()=>ctx.audio,cv=$('hud'),g=cv.getContext('2d'),I=ctx.input;let W=1,H=1,pr=1;
  const go=()=>{A().unlock();if(ctx.mode==='pause')ctx.setMode('fly');else if(ctx.mode!=='fly')ctx.start(0)};
  const pause=()=>{if(ctx.mode==='fly')ctx.setMode('pause')};
  const settings=v=>{$('settings').hidden=!v;if(v&&ctx.mode==='fly')pause()};
  $('go').onclick=go;$('bPause').onclick=pause;$('bSet').onclick=()=>settings($('settings').hidden);$('sX').onclick=()=>settings(false);
  const wave=()=>$('wave').setAttribute('d',A()?.muted||localStorage.ashMute==='1'?'M16 9l6 6m0-6-6 6':'M15 8q4 4 0 8M18 4q8 8 0 16');$('bSound').onclick=()=>{A().unlock();A().toggle();wave()};wave();
  if(!document.documentElement.requestFullscreen)$('bFull').hidden=true;$('bFull').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  $('sQ').value=ctx.q.name;$('sQ').onchange=e=>{localStorage.ashQuality=e.target.value;location.reload()};
  const assist=v=>{ctx.jet.state.assist=v;localStorage.ashAssist=v?'1':'0';$('sA').value=v?'1':'0'};assist(localStorage.ashAssist!=='0');$('sA').onchange=e=>assist(e.target.value==='1');
  $('sI').value=localStorage.ashInvert||'0';I.invert=$('sI').value==='1';$('sI').onchange=e=>{localStorage.ashInvert=e.target.value;I.invert=e.target.value==='1'};
  // touch buttons on one side, steering on the other
  const hand=v=>{document.body.dataset.hand=v;$('sH').value=v};hand(localStorage.ashHand==='right'?'right':'left');$('sH').onchange=e=>{localStorage.ashHand=e.target.value;hand(e.target.value)};
  for(const b of $('ui').querySelectorAll('button'))b.addEventListener('click',()=>b.blur());
  ctx.events.on('key',c=>{if(c==='Escape'||c==='KeyP'){if(!$('settings').hidden)settings(false);else if(ctx.mode==='pause')go();else pause()}if((c==='Enter'||c==='Space')&&ctx.mode!=='fly'&&$('settings').hidden&&!(ctx.mode==='dead'&&dead<1.1))go();if(c==='KeyT')setTimeout(()=>{$('sA').value=ctx.jet.state.assist===false?'0':'1'})});
  document.addEventListener('visibilitychange',()=>document.hidden&&pause());addEventListener('blur',()=>{if(!ctx.params.has('dev'))pause()});
  // touch: drag anywhere on the side without buttons to steer
  let st=null;const hold=(id,k)=>{const b=$(id);b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);I.touch[k]=true;b.classList.add('on')};b.onpointerup=b.onpointercancel=()=>{I.touch[k]=false;b.classList.remove('on')}},tap=(id,c)=>{$(id).onpointerdown=e=>{e.preventDefault();I.press(c)}};
  hold('tBoost','boost');hold('tGun','gun');tap('tMsl','KeyF');tap('tFlr','KeyR');tap('tRoll','KeyE');
  addEventListener('pointerdown',e=>{if(ctx.mode!=='fly'||e.pointerType==='mouse'||st||e.target.closest('button')||(document.body.dataset.hand==='left'?e.clientX<W*.38:e.clientX>W*.62))return;st={id:e.pointerId,x:e.clientX,y:e.clientY};const k=$('stick');k.hidden=false;k.style.left=st.x+'px';k.style.top=st.y+'px'});
  addEventListener('pointermove',e=>{if(!st||st.id!==e.pointerId)return;const n=44,dx=e.clientX-st.x,dy=e.clientY-st.y,l=Math.hypot(dx,dy);if(l>n){st.x+=dx*(1-n/l);st.y+=dy*(1-n/l);const k=$('stick');k.style.left=st.x+'px';k.style.top=st.y+'px'}
    const f=v=>Math.sign(v)*clamp((Math.abs(v)-2.5)/(n*.86-2.5))**1.15,x=f(e.clientX-st.x),y=f(e.clientY-st.y);I.touch.x=x;I.touch.y=-y*(I.invert?-1:1);$('stick').firstChild.style.transform=`translate(${x*30}px,${y*30}px)`});
  const up=e=>{if(st?.id===e.pointerId){st=null;I.touch.x=I.touch.y=0;$('stick').hidden=true;$('stick').firstChild.style.transform=''}};addEventListener('pointerup',up);addEventListener('pointercancel',up);

  let dead=0;const v=new THREE.Vector3(),v2=new THREE.Vector3(),e=new THREE.Euler(),e2=new THREE.Euler();
  const U={resize(w,h){W=w;H=h;pr=Math.min(2,devicePixelRatio);cv.width=w*pr;cv.height=h*pr},
    setMode(m){dead=0;if(m!=='fly'){st=null;Object.assign(I.touch,{x:0,y:0,boost:false,gun:false});$('stick').hidden=true;$('stick').firstChild.style.transform=''}const M={home:['JET SURVIVAL','ASHFALL','START FLIGHT'],pause:['FLIGHT ON HOLD','PAUSED','RESUME'],dead:[R.cause||'JET LOST','JET DOWN','FLY AGAIN']}[m];if(M){$('tag').textContent=M[0];$('title').textContent=M[1];$('go').innerHTML=M[2]+' <b>»</b>'}
      $('sum').innerHTML=m==='dead'?`<div><b>${R.score.toLocaleString('en-US')}</b>SCORE</div><div><b>${(R.distance/1000).toFixed(1)} KM</b>FLOWN</div><div><b>${R.kills}</b>DRONES</div><div><b>${R.best.toLocaleString('en-US')}</b>${R.newBest?'NEW BEST':'BEST'}</div>`:m==='home'&&R.best?`<div><b>${R.best.toLocaleString('en-US')}</b>BEST SCORE</div>`:'';if(m==='fly')$('settings').hidden=true;g.clearRect(0,0,cv.width,cv.height)},
    update(dt){dead+=dt;document.body.classList.toggle('late',dead>.9);if(ctx.mode!=='fly'){if(ctx.mode!=='pause')g.clearRect(0,0,cv.width,cv.height);return}hud()}};
  const C='#fff3dc',OR='#ff7a35',WARN='#ff4a2e',GOOD='#a6f0da';
  function txt(s,x,y,size,align='left',col=C,font='Ash'){g.font=font==='Ash'?`${size}px Ash,sans-serif`:`bold ${size}px ui-monospace,Menlo,Consolas,monospace`;g.textAlign=align;g.fillStyle=col;g.fillText(s,x,y)}
  function proj(p){v.copy(p).project(ctx.camera);return v.z<1&&v.z>-1?{x:(v.x*.5+.5)*W,y:(-v.y*.5+.5)*H}:null}
  function hud(){const j=ctx.jet.state,u=clamp(Math.min(W/1280,H/720),.62,1.5),cx=W/2,cy=H*.46,m=Math.max(18,W*.04),small=W<760,t=R.time||0;g.setTransform(pr,0,0,pr,0,0);g.clearRect(0,0,W,H);g.shadowColor='#000a';g.shadowBlur=5;g.lineWidth=1.5*u;g.strokeStyle=C;
    // score and hull
    txt(String(R.score).padStart(6,'0'),m,m+24*u,36*u);txt((R.distance/1000).toFixed(2)+' KM'+(R.combo>1?'   ×'+R.combo:''),m,m+46*u,12*u,'left',R.combo>1?OR:C,'m');
    // speed / altitude either side of the aiming mark
    const dx=Math.min(W*.3,330*u),gx=(x,s,big,lab,al)=>{const d=al==='right'?-1:1;g.beginPath();g.moveTo(x,cy-20*u);g.lineTo(x,cy+22*u);g.strokeStyle=OR;g.stroke();txt(big,x+d*9*u,cy+13*u,27*u,al);txt(lab,x+d*9*u,cy-10*u,10*u,al,'#fff3dcb0','m')};
    gx(cx-dx,1,String(Math.round(j.speed*3.6)),'KM/H','right');gx(cx+dx,1,String(Math.round(j.position.y)),'ALT M','left');
    if(!small){txt('G '+j.g.toFixed(1),cx-dx-9*u,cy+36*u,12*u,'right',j.g>7?WARN:C,'m');txt('M '+j.mach.toFixed(2),cx+dx+9*u,cy+36*u,12*u,'left',C,'m')}
    // horizon bar and flight-path marker
    e.setFromQuaternion(j.quaternion,'YXZ');g.strokeStyle='#fff3dc90';g.save();g.translate(cx,cy);g.rotate(-e.z+e2.setFromQuaternion(ctx.camera.quaternion,'YXZ').z);for(const s of[-1,1]){g.beginPath();g.moveTo(s*70*u,0);g.lineTo(s*118*u,0);g.lineTo(s*118*u,5*u);g.stroke()}g.restore();
    v.copy(j.velocity).multiplyScalar(2.2).add(j.position);const f=proj(v);if(f&&f.y<H*.9){g.strokeStyle=C;g.beginPath();g.arc(f.x,f.y,6*u,0,7);g.moveTo(f.x-6*u,f.y);g.lineTo(f.x-14*u,f.y);g.moveTo(f.x+6*u,f.y);g.lineTo(f.x+14*u,f.y);g.moveTo(f.x,f.y-6*u);g.lineTo(f.x,f.y-11*u);g.stroke()}
    // targets
    for(const T of ctx.physics.targets||[]){if(!T.alive||T.friendly)continue;const p=proj(T.position);if(!p)continue;const L=T===R.lock,k=(L?22-7*R.lockT:12)*u;g.strokeStyle=L&&R.lockT>=1?WARN:OR;g.beginPath();for(const a of[-1,1])for(const b of[-1,1]){g.moveTo(p.x+a*k,p.y+b*k*.45);g.lineTo(p.x+a*k,p.y+b*k);g.lineTo(p.x+a*k*.45,p.y+b*k)}g.stroke();if(L){txt(Math.round(T.position.distanceTo(j.position))+' M',p.x+k+6*u,p.y+4*u,11*u,'left',C,'m');if(R.lockT>=1)txt('LOCK',p.x,p.y-k-6*u,12*u,'center',WARN,'m')}}
    // the way through the next obstacle
    const gp=R.next?.o.gap;if(gp&&R.next.dist<700&&R.next.dist>25){const o=R.next.o,z=ctx.world.sToZ(o.s)+(gp.dz||0),q=proj(v2.set(gp.x,gp.y,z));if(q){const D=ctx.camera.position.distanceTo(v2.set(gp.x,gp.y,z)),f2=H/(2*Math.tan(ctx.camera.fov*Math.PI/360))/D,hx=Math.max(9,Math.min(gp.w,60)*f2/2),hy=Math.max(7,Math.min(gp.h,45)*f2/2),c=7*u;g.strokeStyle='#a6f0da';g.globalAlpha=.75*clamp((700-R.next.dist)/150);g.beginPath();for(const a of[-1,1])for(const b of[-1,1]){g.moveTo(q.x+a*hx,q.y+b*(hy-c));g.lineTo(q.x+a*hx,q.y+b*hy);g.lineTo(q.x+a*(hx-c),q.y+b*hy)}g.stroke();g.globalAlpha=1}}
    // message line: missile warning beats obstacle hint beats score toast
    const N=R.next,my=Math.max(m+30*u,H*.15);let msg='',col=C,bg='#0a1016a0';const ta=R.toast?t-R.toast.t:9;
    if(R.warn>0&&(t*6%1<.65)){msg='MISSILE   FLARES '+(COARSE?'FLR':'[R]');col='#fff';bg='#c22412d0'}
    else if(R.exposed>.15&&R.out){msg=R.exposed>=1?'RADAR LOCK   DROP INTO THE AVENUE':'EXPOSED   DROP INTO THE AVENUE';col=R.exposed>=1?'#fff':'#ffc58a';if(R.exposed>=1)bg='#c22412d0'}
    else if(ta<1.1&&R.toast.pts){msg=R.toast.text+'   +'+R.toast.pts;col='#16181b';bg='#ff7a35e8'}
    else if(N&&N.dist<j.speed*3.2){const A={climb:'▲  CLIMB',dive:'▼  DIVE',left:'◀  BANK LEFT',right:'BANK RIGHT  ▶',roll:'NARROW GAP',hold:'ON LINE'};msg=(A[N.hint]||'OBSTACLE')+'   '+Math.round(N.dist/10)*10+' M';col=N.hint==='hold'?GOOD:'#ffc58a'}
    else if(ta<1.4&&R.toast)msg=R.toast.text;else if(t<4)msg=COARSE?'DRAG ON THE '+(document.body.dataset.hand==='left'?'RIGHT':'LEFT')+' TO STEER':'FOLLOW THE AVENUE';
    if(msg){g.font=`${20*u}px Ash,sans-serif`;const w=g.measureText(msg).width/2+22*u;g.shadowBlur=0;g.fillStyle=bg;g.beginPath();g.moveTo(cx-w,my-17*u);g.lineTo(cx+w-8*u,my-17*u);g.lineTo(cx+w,my+15*u);g.lineTo(cx-w+8*u,my+15*u);g.fill();txt(msg,cx,my+7*u,20*u,'center',col)}
    // bottom row: hull, boost, stores
    const top=small||COARSE,by=top?m+84*u:H-m-6*u,bw=top?110*u:170*u,bar=(x,y,val,lab,c)=>{g.shadowBlur=4;txt(lab,x,y-7*u,10*u,'left',C,'m');g.fillStyle='#fff3dc38';g.fillRect(x,y,bw,4*u);g.fillStyle=c;g.fillRect(x,y,bw*clamp(val),4*u)};
    bar(m,by,R.hull,'HULL',R.hull<.35?WARN:C);if(!top)bar(m+bw+26*u,by,j.fuel,'BOOST',OR);else bar(m,by+24*u,j.fuel,'BOOST',OR);
    if(!COARSE){txt('MISSILES '+R.missiles+'   FLARES '+R.flares,W-m,small?Math.max(by+2*u,92):by+2*u,12*u,'right',R.flares||R.missiles?C:WARN,'m')}else{$('tMsl').textContent='MSL '+R.missiles;$('tFlr').textContent='FLR '+R.flares}
    if(j.assist===false)txt('DIRECT CONTROL',cx,H-m,11*u,'center','#fff3dcb0','m');g.shadowBlur=0}
  return U}
