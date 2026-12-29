// World module: streams 400 m tiles of the fixed city (city.js) around the jet.
import * as THREE from 'three';
import {HALF,TILE,inAirport} from '../core/map.js';
import {smooth} from '../core/rng.js';
import {city} from './city.js';
import {district,land,RES_Y,WATER_Y,DAM} from './plan.js';
import {colliders} from './massing.js';
import {dressSteps,tileFires} from './dress.js';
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
  const W={tiles,tileSize:TILE,ceiling:1500,gates:C.gates,landmarks:C.landmarks,materials:mats,city:C,ground:C.ground,district,stats:{n:0,ms:0,max:0,dress:0,dressMax:0,region:0,pool:0,poolMax:0,frameMax:0},
    mapCanvas:()=>map??=drawMap(C),
    shift(dx,dz){for(const t of tiles.values()){t.group.position.x+=dx;t.group.position.z+=dz}place()},
    reset(s){for(const t of[...tiles.values()])drop(t);place();stream(s.X,s.Z,true);pools.update(true);sky.update(true)},
    // everything below shares one time budget a frame; whatever does not fit goes on next frame
    update(){const t0=performance.now(),j=ctx.jet?.state,p=j?.position,v=j?.velocity,a=ctx.weather.ambient,n=1-smooth(.5,.74,a);U.uNight.value=n;lamps.visible=n>.02;pools.update(false,.9);sky.update(false,.5);const e=performance.now()-t0;W.stats.pool+=(e-W.stats.pool)*.02;W.stats.poolMax=Math.max(W.stats.poolMax,e);
      stream(ctx.absX(p?.x||0),ctx.absZ(p?.z||0),false,t0+BUDGET,(v?.x||0)*1.8,(v?.z||0)*1.8);W.stats.frameMax=Math.max(W.stats.frameMax,performance.now()-t0)}};let map=null;
  function place(){const x=-origin.x,z=-origin.z;pools.root.position.set(x,0,z);sky.mesh.position.set(x,0,z);lamps.position.set(x,0,z);far?.position.set(x,0,z);lake.position.set(DAM.X-1290+x,RES_Y,DAM.Z-120+z);for(const r of regions.values())if(r)r.position.set(r.userData.ox+x,0,r.userData.oz+z)}
  const BUDGET=2.4,lodOf=d=>d<R0?0:d<R1?1:2;let queue=[],scan=0,task=null,job=null,jobKey='';
  const run=(g,end)=>{let r;do r=g.next();while(!r.done&&performance.now()<end);return r};
  function stream(X,Z,all,end=1e18,vx=0,vz=0){const D=q.viewDist;sea.position.set(Math.round((X-origin.x)/400)*400,WATER_Y,Math.round((Z-origin.z)/400)*400);
    if(all){task=null;queue=[]}
    if(!all){let k=0;for(const t of tiles.values()){const d=Math.hypot(t.X-X,t.Z-Z);if(d>D+TILE*.75){if(t.busy)task=null;drop(t);k=1;break}if(t.part&&t.lod>0&&!t.busy&&d>dressR+650){undress(t);k=1;break}}if(k)return}
    if(all||--scan<0&&!task||!queue.length&&scan<6){scan=12;queue=[];const n=Math.ceil(D/TILE)+1,cx=Math.floor(X/TILE),cz=Math.floor(Z/TILE);for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const ix=cx+i,iz=cz+j,x=(ix+.5)*TILE,z=(iz+.5)*TILE;if(Math.abs(x)>HALF||Math.abs(z)>HALF)continue;const d=Math.hypot(x-X,z-Z),e=Math.min(d,Math.hypot(x-X-vx,z-Z-vz)+60);if(d>D)continue;const t=tiles.get(ix+','+iz);let pr=0;if(!t)pr=e-300;else{const l=lodOf(d);if(l<t.lod||l>t.lod&&lodOf(d-90)>t.lod)pr=d+(l>t.lod?2000:0);else if(e<dressR&&!t.part)pr=e+100;else continue}queue.push([pr,ix,iz,x,z])}queue.sort((a,b)=>b[0]-a[0])}
    for(;;){if(!task){const e=queue.pop();if(!e)break;task=tileTask(e,X,Z,all,vx,vz)}if(performance.now()>end)return;const r=run(task,end);if(!r.done)return;task=null;if(r.value&&!all)return} // a tile was handed to the other modules: enough for this frame
    if(!all&&performance.now()>end)return;
    // ground regions, nearest first
    let best=null,bd=1e9;const rr=all?D+1500:11000;if(all||!job)for(let i=-5;i<5;i++)for(let j=-5;j<5;j++){const k=i+','+j;if(regions.has(k))continue;const d=Math.hypot(Math.max(0,Math.abs((i+.5)*REG-X-vx)-REG/2),Math.max(0,Math.abs((j+.5)*REG-Z-vz)-REG/2));if(d<rr){if(all)region(i,j,k);else if(d<bd){bd=d;best=[i,j,k]}}}
    if(!job&&best){job=buildRegion(best[0],best[1],mats.ground);jobKey=best[2]}if(job&&!all){const r=run(job,end);if(r.done){place1(jobKey,r.value);job=null}}}
  // One tile operation as a generator; returns true when an event went out.
  function* tileTask([,ix,iz,x,z],X,Z,all,vx,vz){const id=ix+','+iz,d=Math.hypot(x-X,z-Z),l=lodOf(d);let t=tiles.get(id);
    if(!t){t=yield* add(ix,iz,id,x,z,l);tiles.set(id,t);sky.near[tileIndex(x,z)]=1;sky.dirty=true;scene.add(t.group);ctx.events.emit('tile:add',t);return true}
    t.busy=true;if(!t.part&&Math.min(d,Math.hypot(x-X-vx,z-Z-vz)+60)<dressR)yield* dress(t);
    if(l!==t.lod){if(l<2)yield* solid(t,l);t.busy=false;const from=t.lod;t.lod=l;ctx.events.emit('tile:lod',{tile:t,from});return true}t.busy=false;return false}
  function place1(k,m){regions.set(k,m);if(m){m.name='ground'+k;m.position.set(m.userData.ox-origin.x,0,m.userData.oz-origin.z);scene.add(m)}}
  function region(i,j,k){if(job&&jobKey===k)job=null;const g=buildRegion(i,j,mats.ground);let r;do r=g.next();while(!r.done);place1(k,r.value)}
  function drop(t){ctx.events.emit('tile:remove',t);scene.remove(t.group);tiles.delete(t.id);undress(t);sky.near[tileIndex(t.X,t.Z)]=0;sky.dirty=true}
  function undress(t){for(const e of t.sets)pools.remove(e);t.sets.length=0;t.part=0;t.extra=[]}
  function* dress(t){const d=yield* dressSteps(C,t.ix,t.iz);yield;const e={X:t.X,Z:t.Z,props:packBag(d.bag)};t.part=1;t.sets.push(e);pools.add(e);t.extra=d.colliders}
  // colliders: buildings and structures from lod 1, street furniture from lod 0. Appended in one go at the end, never visible half done.
  function* solid(t,lod){const src=C.tiles.get(t.id),out=[];let base=false,street=false,n=0;if(!t.base&&src){base=true;for(let i=0;i<src.buildings.length;i++){if(i%16===15)yield;for(const c of colliders(src.buildings[i],[],t.buildings[i])){c.x-=t.X;c.z-=t.Z;out.push(c)}}for(const c of src.st?.colliders||[]){if(++n%60===0)yield;out.push({...c,x:c.x-t.X,z:c.z-t.Z})}}
    if(lod===0&&!t.street){if(!t.part)yield* dress(t);street=true;for(const c of t.extra){if(++n%60===0)yield;out.push({...c,x:c.x-t.X,z:c.z-t.Z})}}for(const c of out)t.colliders.push(c);t.base||=base;t.street||=street}
  function* add(ix,iz,id,X,Z,lod){const g=new THREE.Group(),src=C.tiles.get(id),t={id,ix,iz,X,Z,lod,group:g,buildings:[],colliders:[],fires:[],gates:[],sets:[],part:0,extra:[],street:false,base:false,busy:false};g.name='tile'+id;W.stats.n++;
    if(src){let n=0;for(const b of src.buildings){if(++n%30===0)yield;t.buildings.push({...b,x:b.x-X,z:b.z-Z})}}yield;for(const f of tileFires(C,ix,iz))t.fires.push({...f,x:f.x-X,z:f.z-Z});for(const o of src?.st?.gates||[])t.gates.push(o);
    if(lod<2)yield* solid(t,lod);g.position.set(X-origin.x,0,Z-origin.z);return t}
  return W}
