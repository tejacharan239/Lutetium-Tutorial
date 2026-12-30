// Open-world objectives. One mission at a time, somewhere on the map; the airport always offers repair and ammunition.
import * as THREE from 'three';
import {HALF,RUNWAY,inAirport} from '../core/map.js';
import {rng} from '../core/rng.js';
export function createMissions(ctx,R){
  const M={cur:null,level:0,done:0,markers:[],wait:0};let r=rng(1),order=[];const g={},P=()=>ctx.physics,J=()=>ctx.jet.state;
  const jx=()=>ctx.absX(J().position.x),jz=()=>ctx.absZ(J().position.z);
  const TYPES={patrol:['AIR PATROL','SHOOT DOWN THE DRONES'],strike:['SAM STRIKE','STAY LOW, DESTROY THE LAUNCHERS'],run:['LOW RUN','FLY THROUGH THE GATES'],convoy:['CONVOY','STOP THE CONVOY']};
  // a clear spot on a street or square, away from the airport
  const towers=(x,z)=>Math.hypot(x,z)<1500; // ground targets between skyscrapers cannot be attacked fairly
  function spot(X,Z,rad){for(let i=0;i<110;i++){const a=r()*6.283,d=Math.sqrt(r())*rad*(1+i/30),x=X+Math.cos(a)*d,z=Z+Math.sin(a)*d;if(Math.abs(x)>HALF-600||Math.abs(z)>HALF-600||inAirport(x,z,500)||towers(x,z))continue;ctx.world.ground(x,z,g);if(!/road|plaza|park|grass|sand|field|asphalt/.test(g.kind))continue;
      // open ground: nothing built within 30 m, little within 65 m, so it can be hit from a normal dive
      const need=i<50?2:i<75?4:7;let near=0,far=0;for(let k=0;k<12;k++){const a=k*.5236;ctx.world.ground(x+Math.cos(a)*30,z+Math.sin(a)*30,g);if(/building|water/.test(g.kind))near++;ctx.world.ground(x+Math.cos(a)*65,z+Math.sin(a)*65,g);if(/building/.test(g.kind))far++}if(near<=(i<75?0:2)&&far<=need)return{X:x,Z:z}}return null}
  function centre(min,max,open){const L=ctx.world.landmarks||[],x=jx(),z=jz(),c=L.filter(l=>{if(open&&towers(l.X,l.Z))return false;const d=Math.hypot(l.X-x,l.Z-z);return d>min&&d<max&&!inAirport(l.X,l.Z,900)&&Math.abs(l.X)<HALF-900&&Math.abs(l.Z)<HALF-900});if(c.length)return r.pick(c);
    for(let i=0;i<40;i++){const a=r()*6.283,d=r.range(min,max),X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d;if(Math.abs(X)<HALF-1500&&Math.abs(Z)<HALF-1500&&!inAirport(X,Z,900)&&!(open&&towers(X,Z)))return{X,Z,name:ctx.world.district(X,Z)?.name||'the city'}}return{X:0,Z:0,name:'Downtown'}}
  function begin(type,again){const lv=M.level,m={type,title:TYPES[type][0],hint:TYPES[type][1],items:[],t:0,total:0,got:0};
    if(type==='patrol'){const c=M.done===0?{X:900,Z:1900,name:'the south side'}:centre(1200,4200),n=Math.min(5,2+Math.floor(lv/3));m.place=c.name;for(const d of R.drones.spawn(n,c.X,c.Z))m.items.push({target:d})}
    else if(type==='strike'){const c=centre(1500,5000,true),n=Math.min(4,1+Math.floor(lv/2));m.place=c.name;for(let i=0;i<n;i++){const s=spot(c.X,c.Z,450);const t=s&&P().createTarget?.({kind:i%3===2?'radar':'sam',X:s.X,Z:s.Z,yaw:r()*6.28});if(t)m.items.push({target:t,ground:true})}
      if(lv>1){const s=spot(c.X,c.Z,300);if(s){const t=P().createTarget?.({kind:'aaa',X:s.X,Z:s.Z,yaw:r()*6.28});if(t)R.guns.push(t)}}}
    else if(type==='convoy'){const c=centre(1500,5000,true),n=Math.min(6,3+Math.floor(lv/3)),s=spot(c.X,c.Z,400);m.place=c.name;if(s){let ang=0;for(let k=0;k<8;k++){const a=k*Math.PI/8;ctx.world.ground(s.X+Math.sin(a)*90,s.Z+Math.cos(a)*90,g);const f=/road/.test(g.kind);ctx.world.ground(s.X-Math.sin(a)*90,s.Z-Math.cos(a)*90,g);if(f&&/road/.test(g.kind)){ang=a;break}}
        for(let i=0;i<n;i++){const t=P().createTarget?.({kind:i%3===1?'tank':'convoy',X:s.X+Math.sin(ang)*(i-n/2)*22,Z:s.Z+Math.cos(ang)*(i-n/2)*22,yaw:ang,speed:9});if(t)m.items.push({target:t,ground:true})}}}
    else if(type==='run'){nearGates(m);if(!m.near.length&&!again){begin('patrol',true);return}m.total=Math.min(6,3+Math.floor(lv/3));m.place='ANY GATE'}
    if(type!=='run'){m.total=m.items.length;if(!m.total){if(again){M.wait=4;return}begin(type==='patrol'?'run':'patrol',true);return}}
    M.cur=m;R.addToast(m.title,0,true);ctx.events.emit('mission',{state:'start',m})}
  const next=()=>{if(!order.length){order=['strike','run','patrol','convoy'];for(let i=3;i>0;i--){const j=Math.floor(r()*(i+1));[order[i],order[j]]=[order[j],order[i]]}}return order.pop()};
  ctx.events.on('gate',()=>{const m=M.cur;if(ctx.mode!=='fly')return;R.score+=150;R.addToast('GATE',150);if(m?.type==='run'){m.got++;(m.seen||(m.seen=new Set())).add(m.gate);m.gate=null}});
  M.reset=()=>{for(const i of M.cur?.items||[])if(i.ground)i.target.remove?.();M.cur=null;M.level=M.done=0;M.markers.length=0;order=[];r=rng((Math.random()*1e9)|0);M.wait=3};
  M.update=dt=>{M.markers.length=0;const m=M.cur;
    if(!J().onGround||m){if(!m){if((M.wait-=dt)<=0)begin(M.done===0?'patrol':next())}
      else{m.t+=dt;if(m.type==='convoy')drive(m,dt);let left=0,o=0;for(const i of m.items){if(i.target.alive){left++;const p=i.target.position;M.markers.push({X:ctx.absX(p.x),Z:ctx.absZ(p.z),y:p.y,kind:i.ground?'ground':'air',n:++o,target:i.target})}}if(m.items.length)m.got=m.total-left;
        if(m.type==='run'&&!m.gate){nearGates(m);m.gate=m.near[0];m.leg=0}
        if(m.type==='run')guide(m);
        if(m.got<m.total&&m.t>240&&(m.last??0)<m.t-90){for(const i of m.items)if(i.ground)i.target.remove?.();if(m.type==='patrol')R.drones.reset();M.cur=null;M.wait=2;R.addToast('NEW ORDERS',0,true);return} // never stranded on one objective
        if(m.got!==m.seenGot){m.seenGot=m.got;m.last=m.t}
        if(m.got>=m.total){const pts=1000+250*M.level;R.score+=pts;R.hull=Math.min(1,R.hull+.2);R.missiles=Math.min(R.maxMissiles,R.missiles+2);R.flares=Math.min(8,R.flares+2);M.level++;M.done++;M.cur=null;M.wait=5;ctx.events.emit('mission',{state:'done',m});R.addToast((m.medal||'').toUpperCase()+' MEDAL   MISSION COMPLETE',pts,true)}}}
    M.markers.push({X:RUNWAY.X,Z:(RUNWAY.Z0+RUNWAY.Z1)/2,y:20,kind:'base'})};
  // One gate at a time: first to a point on its axis with room to line up, then through it.
  function guide(m){const q=m.gate;if(!q)return;const x=jx(),z=jz();if(!m.leg){const f=k=>({X:q.X+Math.sin(q.heading)*k*1500,Z:q.Z+Math.cos(q.heading)*k*1500,k}),a=f(1),b=f(-1),da=Math.hypot(a.X-x,a.Z-z),db=Math.hypot(b.X-x,b.Z-z),ok=p=>Math.abs(p.X)<HALF-400&&Math.abs(p.Z)<HALF-400;m.from=(da<db&&ok(a))||!ok(b)?a:b;m.leg=1}
    const p=m.from,fx=-Math.sin(q.heading)*p.k,fz=-Math.cos(q.heading)*p.k,al=(q.X-x)*fx+(q.Z-z)*fz,side=(x-q.X)*-fz+(z-q.Z)*fx,v=J().velocity,on=(v.x*fx+v.z*fz)/Math.max(1,Math.hypot(v.x,v.z));
    if(m.leg===1&&al>700&&(Math.hypot(p.X-x,p.Z-z)<450||(Math.abs(side)<120+al*.2&&on>.8)))m.leg=2; // near the point, or already on the axis: show the gate
    if(m.leg===2&&(al<-60||(al<450&&(Math.abs(side)>140||on<.6))||al>2600)){m.gate=al<-60?null:q;m.leg=0;return}  // missed or turned away: line up again
    if(m.leg===1)M.markers.push({X:p.X,Z:p.Z,y:200,kind:'lineup',heading:q.heading+(p.k<0?Math.PI:0)});else M.markers.push({X:q.X,Z:q.Z,y:q.y,kind:'gate',heading:q.heading+(p.k<0?Math.PI:0),w:q.w,h:q.h})}
  // The convoy keeps to its street; whoever meets the end of it, a wreck or a halted truck stops.
  function drive(m,dt){if((m.look=(m.look||0)-dt)>0)return;m.look=.35;for(const i of m.items){const t=i.target;if(!t.alive||!t.speed)continue;const fx=-Math.sin(t.yaw),fz=-Math.cos(t.yaw);ctx.world.ground(t.X+fx*16,t.Z+fz*16,g);let stop=!/road|plaza/.test(g.kind);
      for(const k of m.items){const o=k.target;if(o===t||(o.alive&&o.speed))continue;const ax=o.X-t.X,az=o.Z-t.Z;if(ax*fx+az*fz>0&&Math.hypot(ax,az)<17)stop=true}if(stop){t.speed=0;t.velocity.set(0,0,0)}}}
  function nearGates(m){const x=jx(),z=jz(),l=[];for(const q of ctx.world.gates||[]){const d=Math.hypot(q.X-x,q.Z-z);if(d>900&&!towers(q.X,q.Z)&&!(m.seen||(m.seen=new Set())).has(q))l.push([d,q])}l.sort((a,b)=>a[0]-b[0]);m.near=l.slice(0,3).map(a=>a[1])}
  return M}
