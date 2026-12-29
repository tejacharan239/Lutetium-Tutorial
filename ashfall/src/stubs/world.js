import * as THREE from 'three';import {rng,hash} from '../core/rng.js';
const L=200;
export function createWorld(ctx){
  const chunks=new Map(),mat=new THREE.MeshStandardMaterial({color:0x3a3a3c,roughness:.95}),ob=new THREE.MeshStandardMaterial({color:0x6b4a35,roughness:.8});
  const W={chunks,obstacles:[],originS:0,chunkLength:L,ceiling:420,halfWidth:55,
    course(s){return{x:60*Math.sin(s/900)-0,heading:-Math.atan(60/900*Math.cos(s/900))}},
    sToZ:s=>-(s-W.originS),zToS:z=>W.originS-z,
    shift(d){W.originS+=d;for(const c of chunks.values())c.group.position.z=W.sToZ(c.s0)},
    reset(s){for(const c of[...chunks.values()])drop(c);W.originS=s;W.update(0)},
    update(){const s=W.zToS(ctx.jet?.state.position.z??0),a=Math.floor((s-400)/L),b=Math.floor((s+ctx.q.viewDist)/L);
      for(const[i,c]of chunks)if(i<a||i>b)drop(c);for(let i=a;i<=b;i++)if(!chunks.has(i))add(i)}};
  function drop(c){ctx.events.emit('chunk:remove',c);ctx.scene.remove(c.group);chunks.delete(c.id);W.obstacles=W.obstacles.filter(o=>o.chunk!==c)}
  function add(i){const r=rng(hash(7,i)),g=new THREE.Group(),c={id:i,s0:i*L,s1:i*L+L,group:g,buildings:[],colliders:[],obstacles:[],fires:[]};g.position.z=W.sToZ(c.s0);
    const gr=new THREE.Mesh(new THREE.BoxGeometry(1600,1,L),mat);gr.position.set(0,-.5,-L/2);gr.receiveShadow=true;g.add(gr);
    for(const side of[-1,1])for(let k=0;k<4;k++)for(let row=0;row<3;row++){const z=-25-k*50,cx=W.course(c.s0-z).x,w=r.range(26,40),d=r.range(26,42),h=row===0?r.range(50,190):r.range(80,300);
      const b={id:hash(i,k,row,side),seed:r.int(0,1e9),x:cx+side*(58+w/2+row*60),z,yaw:0,style:r.pick(['glass','concrete','brick','deco']),damage:r()<.35?r.range(.3,1):r.range(0,.15),lit:r.range(.05,.3),tiers:[{y0:0,y1:h*.75,w,d,ox:0,oz:0},{y0:h*.75,y1:h,w:w*.7,d:d*.7,ox:0,oz:0}],row};
      c.buildings.push(b);for(const t of b.tiers)c.colliders.push({x:b.x,y:(t.y0+t.y1)/2,z:b.z,hx:t.w/2,hy:(t.y1-t.y0)/2,hz:t.d/2,yaw:0,kind:'building',ref:b});
      if(b.damage>.6)c.fires.push({x:b.x-side*w/2,y:h*r.range(.3,.7),z,size:r.range(6,16),smoke:true})}
    if(i>4&&i%3===0){const lo=i%2,o={id:i,kind:'bridge',chunk:c,s:c.s0+100,hint:lo?'climb':'dive',x:W.course(c.s0+100).x,y:lo?28:95,w:120,h:lo?50:60,d:16,passed:false};const m=new THREE.Mesh(new THREE.BoxGeometry(o.w,o.h,o.d),ob);m.position.set(o.x,o.y,-100);m.castShadow=m.receiveShadow=true;g.add(m);
      c.obstacles.push(o);W.obstacles.push(o);c.colliders.push({x:o.x,y:o.y,z:-100,hx:60,hy:o.h/2,hz:8,yaw:0,kind:'obstacle',ref:o})}
    chunks.set(i,c);ctx.scene.add(g);ctx.events.emit('chunk:add',c)}
  return W}
