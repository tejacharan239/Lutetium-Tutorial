// HANGAR: the jet in daylight, the camera going round it, and its paint. Opened from the title screen.
import {PAINTS,RANKS} from './career.js';import {icon,page,medal} from './kit.js';
const SUN=318; // weather clock with a low clear sun
export function createHangar(ctx,el,changed){const K=ctx.rules.career;let a=.9,was=0;
  const css=c=>`rgb(${c.map(v=>Math.round(255*Math.min(1,Math.pow(v*.30,.46)))).join()})`;
  function draw(){const d=K.data;el.innerHTML=page('haX','HANGAR',`<div class="paints" role="radiogroup">${PAINTS.map(p=>{const ok=K.unlocked(p);return`<button data-p="${p.id}" role="radio" aria-checked="${d.paint===p.id}" class="${d.paint===p.id?'on':''}"${ok?'':' disabled'}><i style="background:${css(p.c)}">${ok?'':icon('lock')}</i><b>${p.name}</b><small>${ok?(d.paint===p.id?'FITTED':'TAP TO FIT'):RANKS[p.rank][0]}</small></button>`}).join('')}</div>
    <dl><div><dt>MISSIONS</dt><dd>${d.missions}</dd></div><div><dt>SHOT DOWN</dt><dd>${d.kills||0}</dd></div><div><dt>LANDINGS</dt><dd>${d.landings}</dd></div><div><dt>MEDALS</dt><dd class="ms">${medal('gold')}${d.gold}${medal('silver')}${d.silver}${medal('bronze')}${d.bronze}</dd></div></dl>`);
    el.querySelector('#haX').onclick=()=>H.close();for(const b of el.querySelectorAll('[data-p]'))b.onclick=()=>{K.paint(b.dataset.p);draw();changed()}}
  const H={get open(){return!el.hidden},toggle(){if(!el.hidden)return H.close();el.hidden=false;document.body.dataset.hangar=1;was=ctx.weather.time;ctx.weather.set(SUN);draw()},
    close(){if(el.hidden)return;el.hidden=true;delete document.body.dataset.hangar;if(ctx.mode==='home')ctx.weather.set(was);ctx.camera.fov=60;ctx.camera.updateProjectionMatrix()},back(){if(el.hidden)return false;H.close();return true},
    /** After the game's own camera: a slow walk round the jet, which stands above the panel. */
    update(dt){if(el.hidden)return;a+=dt*.16;const c=ctx.camera,p=ctx.jet.state.position,tall=innerHeight>innerWidth,r=tall?38:23,h=(tall?5.2:3.4)+1.6*Math.sin(a*.6);c.position.set(p.x+Math.sin(a)*r,p.y+h,p.z+Math.cos(a)*r);c.fov=tall?56:44;
      const s=tall?-8.5:0,side=tall?0:-5.5;c.lookAt(p.x+Math.cos(a)*-side,p.y+.6+s,p.z-Math.sin(a)*-side);c.updateProjectionMatrix();c.updateMatrixWorld()}};
  return H}
