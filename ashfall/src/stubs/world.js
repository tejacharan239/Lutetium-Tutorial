import * as THREE from 'three';import {rng,hash} from '../core/rng.js';import {TILE,HALF,inAirport} from '../core/map.js';
// Plain grid city: 200 m blocks with a 50 m avenue every 200 m. The river lies at |Z+2200|<120.
export function createWorld(ctx){const tiles=new Map(),mat=new THREE.MeshStandardMaterial({color:0x3a3a3c,roughness:.95}),gg=new THREE.BoxGeometry(TILE,1,TILE);
  const W={tiles,tileSize:TILE,ceiling:1500,gates:[],landmarks:[{name:'Downtown',X:0,Z:0}],
    ground(X,Z,o={}){o.y=0;o.kind=inAirport(X,Z)?'runway':Math.abs(Z+2200)<120?'water':'road';if(o.kind==='water')o.y=-2.4;return o},district:()=>({type:'core',name:'Downtown'}),
    mapCanvas(){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle='#223';g.fillRect(0,0,256,256);return c},
    shift(dx,dz){for(const t of tiles.values()){t.group.position.x+=dx;t.group.position.z+=dz}},
    reset(){for(const t of[...tiles.values()])drop(t);W.update(0,true)},
    update(dt,all){const p=ctx.jet?.state.position,X=ctx.absX(p?.x||0),Z=ctx.absZ(p?.z||0),R=ctx.q.viewDist,cx=Math.floor(X/TILE),cz=Math.floor(Z/TILE),n=Math.ceil(R/TILE);let made=0;
      for(const t of[...tiles.values()]){const d=Math.hypot(t.X-X,t.Z-Z);if(d>R+TILE)drop(t);else{const l=d<900?0:d<2200?1:2;if(l!==t.lod){const from=t.lod;t.lod=l;ctx.events.emit('tile:lod',{tile:t,from})}}}
      for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const ix=cx+i,iz=cz+j,id=ix+','+iz,TX=(ix+.5)*TILE,TZ=(iz+.5)*TILE,d=Math.hypot(TX-X,TZ-Z);if(d>R||tiles.has(id)||Math.abs(TX)>HALF||Math.abs(TZ)>HALF)continue;if(made++>2&&!all)return;add(ix,iz,id,TX,TZ,d<900?0:d<2200?1:2)}}};
  function drop(t){ctx.events.emit('tile:remove',t);ctx.scene.remove(t.group);tiles.delete(t.id)}
  function add(ix,iz,id,X,Z,lod){const r=rng(hash(ix,iz,3)),g=new THREE.Group(),t={id,ix,iz,X,Z,lod,group:g,buildings:[],colliders:[],fires:[],gates:[]};g.position.set(ctx.sceneX(X),0,ctx.sceneZ(Z));
    if(!inAirport(X,Z)){const m=new THREE.Mesh(gg,mat);m.position.y=-.5;m.receiveShadow=true;g.add(m)}
    for(const bx of[-1,1])for(const bz of[-1,1])for(const a of[-1,1])for(const c of[-1,1]){const x=bx*100+a*38,z=bz*100+c*38;if(inAirport(X+x,Z+z,60)||Math.abs(Z+z+2200)<170)continue;const dd=Math.hypot(X+x,Z+z),h=r.range(14,40)+230*Math.exp(-dd*dd/2.2e6)*r();
      const b={id:hash(ix,iz,x,z),seed:r.int(0,1e9),x,z,yaw:0,row:0,style:r.pick(['glass','concrete','brick','deco']),damage:r()<.3?r():0,lit:r.range(.05,.3),tiers:[{y0:0,y1:h,w:r.range(40,62),d:r.range(40,62),ox:0,oz:0}]};t.buildings.push(b);const q=b.tiers[0];
      t.colliders.push({x,y:h/2,z,hx:q.w/2,hy:h/2,hz:q.d/2,yaw:0,kind:'building',ref:b});if(b.damage>.8)t.fires.push({x,y:h+1,z,size:r.range(6,16),smoke:true})}
    tiles.set(id,t);ctx.scene.add(g);ctx.events.emit('tile:add',t)}
  return W}
