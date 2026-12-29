// World module: streams 400 m tiles of the fixed city (city.js) around the jet.
import * as THREE from 'three';
import {HALF,TILE,inAirport} from '../core/map.js';
import {smooth} from '../core/rng.js';
import {city} from './city.js';
import {ground,district,land,RES_Y,WATER_Y,DAM} from './plan.js';
import {colliders} from './massing.js';
import {dressTile,tileFires} from './dress.js';
import {buildKits} from './kit.js';
import {buildMaterials} from './mats.js';
import {buildRegion,farLand,REG} from './ground.js';
import {Pools,packBag} from './pools.js';
import {createSkyline,lampPoints,cityTexture,drawMap,tileIndex} from './skyline.js';

export function createWorld(ctx){
  const{scene,q,origin}=ctx,C=city(),mats=buildMaterials(ctx),U=mats.uniforms,pools=new Pools(ctx,buildKits(),mats),tiles=new Map(),regions=new Map(),R0=900,R1=2200,dressR=[900,1150,1450,1700][q.detail];
  U.tC.value=cityTexture(C);const sky=createSkyline(ctx,C,mats.sky),lamps=lampPoints(ctx,C,mats.points);
  const far=farLand(mats.ground);if(far)scene.add(far);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(20000,20000,20,20).rotateX(-Math.PI/2),mats.water);sea.renderOrder=1;sea.receiveShadow=true;sea.frustumCulled=false;sea.name='sea';scene.add(sea);
  const lake=new THREE.Mesh(new THREE.PlaneGeometry(2600,1500,4,4).rotateX(-Math.PI/2),mats.water);lake.receiveShadow=true;scene.add(lake);
  // structures are part of the pools for the whole map; their colliders and fires stream with the tiles
  for(const[k,t]of C.tiles)if(t.st&&t.st.bag.t.size){const[ix,iz]=k.split(',').map(Number);pools.add({X:(ix+.5)*TILE,Z:(iz+.5)*TILE,props:packBag(t.st.bag)});t.st.bag=null}
  const W={tiles,tileSize:TILE,ceiling:1500,gates:C.gates,landmarks:C.landmarks,materials:mats,city:C,ground,district,stats:{n:0,ms:0,max:0,dress:0,dressMax:0,region:0,pool:0,poolMax:0},
    mapCanvas:()=>map??=drawMap(C),
    shift(dx,dz){for(const t of tiles.values()){t.group.position.x+=dx;t.group.position.z+=dz}place()},
    reset(s){for(const t of[...tiles.values()])drop(t);place();stream(s.X,s.Z,true);pools.update(true);sky.update(true)},
    update(){const p=ctx.jet?.state.position;stream(ctx.absX(p?.x||0),ctx.absZ(p?.z||0),false);const a=ctx.weather.ambient,n=1-smooth(.5,.74,a);U.uNight.value=n;lamps.visible=n>.02;const t=performance.now();pools.update();sky.update();const e=performance.now()-t;W.stats.pool+=(e-W.stats.pool)*.02;W.stats.poolMax=Math.max(W.stats.poolMax,e)}};let map=null;
  function place(){const x=-origin.x,z=-origin.z;pools.root.position.set(x,0,z);sky.mesh.position.set(x,0,z);lamps.position.set(x,0,z);far?.position.set(x,0,z);lake.position.set(DAM.X-1290+x,RES_Y,DAM.Z-120+z);for(const r of regions.values())if(r)r.position.set(r.userData.ox+x,0,r.userData.oz+z)}
  const lodOf=d=>d<R0?0:d<R1?1:2;let queue=[];
  function stream(X,Z,all){const D=q.viewDist;sea.position.set(Math.round((X-origin.x)/400)*400,WATER_Y,Math.round((Z-origin.z)/400)*400);
    let budget=all?1e9:1; // one tile operation a frame
    for(const t of tiles.values()){const d=Math.hypot(t.X-X,t.Z-Z);if(d>D+TILE*.75){drop(t);break}}
    const n=Math.ceil(D/TILE)+1,cx=Math.floor(X/TILE),cz=Math.floor(Z/TILE);
    if(all||!(ctx.frame%6)||!queue.length){queue=[];for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const ix=cx+i,iz=cz+j,x=(ix+.5)*TILE,z=(iz+.5)*TILE;if(Math.abs(x)>HALF||Math.abs(z)>HALF)continue;const d=Math.hypot(x-X,z-Z);if(d>D)continue;const t=tiles.get(ix+','+iz);let pr=0;if(!t)pr=d-300;else{const l=lodOf(d);if(l<t.lod||l>t.lod&&lodOf(d-90)>t.lod)pr=d+(l>t.lod?2000:0);else if(d<dressR&&t.part<2)pr=d+100;else continue}queue.push([pr,ix,iz,x,z])}queue.sort((a,b)=>b[0]-a[0])}
    while(budget>0&&queue.length){const[,ix,iz,x,z]=queue.pop(),id=ix+','+iz,d=Math.hypot(x-X,z-Z),t=tiles.get(id);
      if(!t)add(ix,iz,id,x,z,lodOf(d),d,all);else{const l=lodOf(d);if(d<dressR&&t.part<2){dress(t);if(!all){budget--;continue}dress(t)}if(l!==t.lod){const from=t.lod;t.lod=l;if(l<2)solid(t);ctx.events.emit('tile:lod',{tile:t,from})}}budget--}
    for(const t of tiles.values())if(t.part&&t.lod>0&&Math.hypot(t.X-X,t.Z-Z)>dressR+500)undress(t)
    // ground regions, nearest first, one a frame
    let best=null,bd=1e9;const rr=all?D+1500:11000;for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){const k=i+','+j;if(regions.has(k))continue;const d=Math.hypot(Math.max(0,Math.abs((i+.5)*REG-X)-REG/2),Math.max(0,Math.abs((j+.5)*REG-Z)-REG/2));if(d<rr){if(all)region(i,j,k);else if(d<bd){bd=d;best=[i,j,k]}}}if(best&&(bd<200||ctx.frame%5===0))region(...best)}
  function region(i,j,k){const t=performance.now(),m=buildRegion(i,j,mats.ground);regions.set(k,m);if(m){m.name='ground'+k;m.position.set(m.userData.ox-origin.x,0,m.userData.oz-origin.z);scene.add(m)}W.stats.region=Math.max(W.stats.region,performance.now()-t)}
  function drop(t){ctx.events.emit('tile:remove',t);scene.remove(t.group);tiles.delete(t.id);undress(t);sky.near[tileIndex(t.X,t.Z)]=0;sky.dirty=true}
  function undress(t){for(const e of t.sets)pools.remove(e);t.sets.length=0;t.part=0;t.extra=[]}
  function dress(t){if(t.part>1)return;const a=performance.now(),d=dressTile(C,t.ix,t.iz,t.part++),e={X:t.X,Z:t.Z,props:packBag(d.bag)};t.sets.push(e);pools.add(e);for(const c of d.colliders)t.extra.push(c);const ms=performance.now()-a;W.stats.dress+=(ms-W.stats.dress)*.05;W.stats.dressMax=Math.max(W.stats.dressMax,ms)}
  // colliders: buildings and structures from lod 1, street furniture as soon as the tile is dressed
  function solid(t){const src=C.tiles.get(t.id);if(!t.base&&src){t.base=true;src.buildings.forEach((b,i)=>{const l=colliders(b,[],t.buildings[i]);for(const c of l){c.x-=t.X;c.z-=t.Z;t.colliders.push(c)}});for(const c of src.st?.colliders||[])t.colliders.push({...c,x:c.x-t.X,z:c.z-t.Z})}
    if(t.lod===0&&!t.street){while(t.part<2)dress(t);t.street=true;for(const c of t.extra)t.colliders.push({...c,x:c.x-t.X,z:c.z-t.Z})}}
  function add(ix,iz,id,X,Z,lod,d,all){const a=performance.now(),g=new THREE.Group(),src=C.tiles.get(id),t={id,ix,iz,X,Z,lod,group:g,buildings:[],colliders:[],fires:[],gates:[],sets:[],part:0,extra:[],street:false,base:false};g.name='tile'+id;g.position.set(X-origin.x,0,Z-origin.z);
    if(src)for(const b of src.buildings)t.buildings.push({...b,x:b.x-X,z:b.z-Z});for(const f of tileFires(C,ix,iz))t.fires.push({...f,x:f.x-X,z:f.z-Z});for(const o of src?.st?.gates||[])t.gates.push(o);
    if(all&&d<dressR)while(t.part<2)dress(t);if(lod<2)solid(t);sky.near[tileIndex(X,Z)]=1;sky.dirty=true;tiles.set(id,t);scene.add(g);const ms=performance.now()-a,S=W.stats;S.n++;S.ms+=(ms-S.ms)/S.n;if(S.n>40)S.max=Math.max(S.max,ms);ctx.events.emit('tile:add',t)}
  return W}
