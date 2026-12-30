// A simulated beginner for the landing tests. guide(t,dt,p,lever) -> {step,mark} is what the HUD tells the pilot (src/game/landing.js).
/** A beginner reads the prompts and follows the marker: looks twice a second, reacts late, pushes the stick half or all the way, overshoots, fidgets. */
// Self-contained: dev/moves.mjs also runs it inside the page.
export function novice(r,guide){const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),late=r.range(.35,.9),stiff=r.pick([.55,.8,1]),lazy=r.range(.6,3),low=r.pick([0,0,.1,.25]),fidget=r.range(0,.25);let lever=r.pick([.6,.6,.8,1,.35]),next=0,cmd={roll:0,pitch:0},q=[],tL=0;
  return{step(t,dt,p){const L=guide(t,dt,p,lever);if(L.step==='throttle')tL+=dt;if(tL>lazy)lever=low;
    if(t>=next){next=t+r.range(.35,.65);let roll=0,pitch=0;const m=L.mark;if(!p.onGround){const e=wrap(Math.atan2(-(m.X-p.X),-(m.Z-p.Z))-p.track),d=Math.hypot(m.X-p.X,m.Z-p.Z);if(L.step!=='hold'&&Math.abs(e)>.12)roll=-Math.sign(e)*(Math.abs(e)<.35?.45:stiff);
        const ty=L.step==='gate'?180:L.step==='lower'?90:L.step==='hold'?p.y:Math.max(90,Math.min(p.y,170));if(p.y<70&&L.step!=='hold')pitch=.7;else if(p.y>ty+60)pitch=-.6;else if(p.y<ty-60)pitch=.6;if(r.chance(fidget)){roll+=r.range(-.7,.7);pitch+=r.range(-.4,.4)}if(L.step==='hold'&&p.y<20){roll*=.4;pitch*=.4}}q.push([t+late,{roll,pitch}])}
    while(q.length&&q[0][0]<=t)cmd=q.shift()[1];return{roll:Math.max(-1,Math.min(1,cmd.roll)),pitch:Math.max(-1,Math.min(1,cmd.pitch)),throttle:lever}}}}
