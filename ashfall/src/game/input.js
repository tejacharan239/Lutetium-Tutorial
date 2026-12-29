// ctx.input: pitch +1 = nose up / climb, roll +1 = right. Edge-triggered actions are booleans true for one frame.
export function createInput(ctx){
  const k={},edge={};const I={pitch:0,roll:0,boost:false,brake:false,gun:false,missile:false,flare:false,barrel:0,look:false,scripted:null,touch:{x:0,y:0,boost:false,gun:false,brake:false}};
  const ax=(p,n)=>+p.some(c=>k[c])-+n.some(c=>k[c]);
  addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code))e.preventDefault();if(!e.repeat){k[e.code]=true;edge[e.code]=true;ctx.events.emit('key',e.code)}});
  addEventListener('keyup',e=>{k[e.code]=false});addEventListener('blur',()=>{for(const c in k)k[c]=false});
  I.press=c=>{edge[c]=true};
  // A key is on or off; this gives it a feel: 45 % at once, full after 0.2 s, zero the moment it is let go. A tap nudges, a hold commits.
  const held={p:0,r:0},key=(n,d,dt)=>{if(!d)return held[n]=0;if(Math.sign(held[n])!==d)held[n]=d*.45;else held[n]=d*Math.min(1,Math.abs(held[n])+dt*2.75);return held[n]};
  I.update=(dt=1/60)=>{const t=I.touch,c=v=>Math.max(-1,Math.min(1,v));
    I.pitch=c(key('p',ax(['KeyW','ArrowUp'],['KeyS','ArrowDown']),dt)*(I.invert?-1:1)+t.y);I.roll=c(key('r',ax(['KeyD','ArrowRight'],['KeyA','ArrowLeft']),dt)+t.x);
    I.boost=!!(k.ShiftLeft||k.ShiftRight||t.boost);I.brake=!!(k.ControlLeft||k.KeyX||t.brake);I.gun=!!(k.Space||t.gun);
    I.missile=!!(edge.KeyF);I.flare=!!edge.KeyR;I.look=!!k.KeyC;I.barrel=edge.KeyE?1:edge.KeyQ?-1:0;
    for(const c in edge)delete edge[c];if(I.scripted)Object.assign(I,typeof I.scripted==='function'?I.scripted(ctx):I.scripted)};
  return I}
