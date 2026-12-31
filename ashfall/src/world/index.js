// World module: streams 400 m tiles of the fixed city (city.js) around the jet, and works through the rest of the map in the background.
import {hyp} from './poly.js';
import * as THREE from 'three';
import {HALF,TILE,inAirport} from '../core/map.js';
import {smooth} from '../core/rng.js';
import {city} from './city.js';
import {district,land,height,RES_Y,WATER_Y,DAM} from './plan.js';
import {colliders} from './massing.js';
import {dressSteps,tileFires} from './dress.js';
import {buildKits} from './kit.js';
import {buildMaterials} from './mats.js';
import {buildRegion,REG} from './ground.js';
import {Pools,packBag,RANGE} from './pools.js';
import {createSkyline,createMaps,lampPoints,farGround,drawMap,tileIndex} from './skyline.js';

export function createWorld(ctx){
  const{scene,q,origin}=ctx,C=city(),mats=buildMaterials(ctx),U=mats.uniforms,pools=new Pools(ctx,buildKits(),mats),tiles=new Map(),grid=new Map()/* the same tiles by number: no strings in the search */,regions=new Map(),R0=900,R1=2200,dressR=[900,1150,1450,1700][q.detail],REACH=q.viewDist+1300;
  // Nothing here moves by itself: matrices are written when something is placed, not 500 times a frame.
  const put=(o,x,y,z)=>{o.position.set(x,y,z);o.matrixAutoUpdate=false;o.updateMatrix()};scene.matrixAutoUpdate=false;
  const maps=C.map=createMaps(ctx,C),sky=createSkyline(ctx,mats.sky),lamps=lampPoints(ctx,mats.points);U.tC.value=maps.tC;U.tF.value=maps.tF;U.uFar.value.set(q.viewDist+350,q.viewDist+1000);{const r=RANGE.oak[1]*pools.k;U.uShell.value.set(r*.72,r*.98)}
  for(const e of C.net.edges)lamps.road(e.R,e.pieces,true);lamps.flush();sky.add(C.S.forced);
  const far=farGround(mats.farland);scene.add(far);
  // the whole map, nearest and most prominent faces first: skyline boxes, lamps, far picture
  const todo=C.faces.filter(f=>f.ok);let deep=null,shown=0,quick=false;function* survey(f){yield* C.build(f);yield;const L=[];for(const l of f.city.values())L.push(...l);sky.add(L);yield;let n=0;for(const s of f.data.strips){if(++n%40===0)yield;lamps.road(s.road,s.pieces,false,s.c)}lamps.flush();yield* maps.face(f);W.stats.faces++;const p=ctx.jet?.state.position,X=ctx.absX(p?.x||0),Z=ctx.absZ(p?.z||0),b=f.bb;if(hyp(Math.max(0,b[0]-X,X-b[1]),Math.max(0,b[2]-Z,Z-b[3]))>q.viewDist+2600){f.city=null;f.data=null}}
  const rank=(f,X,Z)=>Math.max(0,hyp(f.c[0]-X,f.c[1]-Z)-900)*(hyp(f.c[0],f.c[1])<1900?.25:1);
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(20000,20000,20,20).rotateX(-Math.PI/2),mats.water);sea.renderOrder=1;sea.receiveShadow=true;sea.frustumCulled=false;sea.name='sea';scene.add(sea);
  const lake=new THREE.Mesh(lakeGeo(),mats.water);lake.receiveShadow=true;scene.add(lake);
  // structures are part of the pools for the whole map; their colliders and fires stream with the tiles
  for(const[k,t]of C.S.tiles)if(t.bag.t.size){const[ix,iz]=k.split(',').map(Number);pools.add({X:(ix+.5)*TILE,Z:(iz+.5)*TILE,props:packBag(t.bag)});t.bag=null}
  const W={tiles,tileSize:TILE,ceiling:1500,gates:C.gates,landmarks:C.landmarks,materials:mats,city:C,ground:C.ground,district,stats:{n:0,ms:0,max:0,dress:0,dressMax:0,region:0,pool:0,poolMax:0,frameMax:0,faces:0},
    mapCanvas:()=>map??=drawMap(C,maps),get surveyed(){return todo.length===0},
    shift(dx,dz){for(const t of tiles.values()){const p=t.group.position;put(t.group,p.x+dx,0,p.z+dz)}place()},
    reset(s){
      // Behind the loading screen the game starts three times: to have something to compile, over the city, and for good. The first two only need what is near.
      quick=!ctx.params?.has?.('dev')&&(shown===0||ctx.loading&&!s.ground);for(const t of[...tiles.values()])drop(t);place();if(deep){C.drive(deep);deep=null}C.prune(s.X,s.Z,q.viewDist+1500);if(!shown){shown=1;todo.sort((a,b)=>rank(b,s.X,s.Z)-rank(a,s.X,s.Z));for(let i=0;i<7&&todo.length;i++)C.drive(survey(todo.pop()));maps.flush()}stream(s.X,s.Z,true);quick=false;pools.update(true);sky.update(true)},
    // everything below shares one time budget a frame; whatever does not fit goes on next frame
    update(){const t0=performance.now(),j=ctx.jet?.state,p=j?.position,v=j?.velocity,a=ctx.weather.ambient,n=1-smooth(.5,.74,a);U.uNight.value=n;lamps.mesh.visible=n>.02;pools.update(false,.9);sky.update(false,.5);maps.pump();const e=performance.now()-t0;W.stats.pool+=(e-W.stats.pool)*.02;W.stats.poolMax=Math.max(W.stats.poolMax,e);
      stream(ctx.absX(p?.x||0),ctx.absZ(p?.z||0),false,t0+BUDGET,(v?.x||0)*1.8,(v?.z||0)*1.8);W.stats.frameMax=Math.max(W.stats.frameMax,performance.now()-t0)}};let map=null;
  function place(){const x=-origin.x,z=-origin.z;put(pools.root,x,0,z);put(sky.mesh,x,0,z);put(lamps.mesh,x,0,z);put(far,x,0,z);put(lake,x,RES_Y,z);for(const r of regions.values())if(r)put(r,r.userData.ox+x,0,r.userData.oz+z)}
  const BUDGET=2.4,IDLE=q.touch?1:1.4/* ms a frame for the rest of the map, which nobody waits for */,nr=(i,j)=>(i+128)*256+j+128,lodOf=d=>d<R0?0:d<R1?1:2;let queue=[],scan=0,all1=true,task=null,job=null,jobKey=-1;
  const run=(g,end)=>{let r;do r=g.next();while(!r.done&&performance.now()<end);return r};
  function stream(X,Z,all,end=1e18,vx=0,vz=0){const D=quick?1300:q.viewDist;{const x=Math.round((X-origin.x)/400)*400,z=Math.round((Z-origin.z)/400)*400;if(x!==sea.position.x||z!==sea.position.z||sea.matrixAutoUpdate)put(sea,x,WATER_Y,z)}
    if(all){task=null;queue=[]}
    if(!all){let k=0;for(const t of tiles.values()){const d=hyp(t.X-X,t.Z-Z);if(d>D+TILE*.75){if(t.busy)task=null;drop(t);k=1;break}if(t.part&&t.lod>0&&!t.busy&&d>dressR+650){undress(t);k=1;break}}if(k)return}
    if(all||--scan<0&&!task||!queue.length&&scan<6){scan=12;queue=[];const n=Math.ceil(D/TILE)+1,cx=Math.floor(X/TILE),cz=Math.floor(Z/TILE);for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const ix=cx+i,iz=cz+j,x=(ix+.5)*TILE,z=(iz+.5)*TILE;if(Math.abs(x)>HALF||Math.abs(z)>HALF)continue;const d=hyp(x-X,z-Z),e=Math.min(d,hyp(x-X-vx,z-Z-vz)+60);if(d>D)continue;const t=grid.get(nr(ix,iz));let pr=0;if(!t)pr=e-300;else{const l=lodOf(d);if(l<t.lod||l>t.lod&&lodOf(d-90)>t.lod)pr=d+(l>t.lod?2000:0);else if(e<dressR&&!t.part)pr=e+100;else continue}queue.push([pr,ix,iz,x,z])}queue.sort((a,b)=>b[0]-a[0])}
    for(;;){if(!task){const e=queue.pop();if(!e)break;task=tileTask(e,X,Z,all,vx,vz)}if(performance.now()>end)return;const r=run(task,end);if(!r.done)return;task=null;if(r.value&&!all)return} // a tile was handed to the other modules: enough for this frame
    if(!all&&performance.now()>end)return;
    // ground regions, nearest first
    let best=-1,bi=0,bj=0,bd=1e9;const rr=quick?900:REACH,ci=Math.floor(X/REG),cj=Math.floor(Z/REG),cn=Math.ceil(rr/REG)+1;if(!all)for(const k of regions.keys()){const m=regions.get(k),i=(k>>8)-128,j=(k&255)-128,d=hyp(Math.max(0,Math.abs((i+.5)*REG-X)-REG/2),Math.max(0,Math.abs((j+.5)*REG-Z)-REG/2));if(d>rr+700){regions.delete(k);if(m){scene.remove(m);m.geometry.dispose()}break}if(m)m.geometry.setDrawRange(0,d<(q.detail?650:120)?m.userData.all:m.userData.top)}if(all||!job)for(let i=ci-cn;i<=ci+cn;i++)for(let j=cj-cn;j<=cj+cn;j++){const k=nr(i,j);if(regions.has(k)||Math.abs((i+.5)*REG)>HALF||Math.abs((j+.5)*REG)>HALF)continue;const d=hyp(Math.max(0,Math.abs((i+.5)*REG-X-vx)-REG/2),Math.max(0,Math.abs((j+.5)*REG-Z-vz)-REG/2));if(d<rr){if(all)region(i,j,k);else if(d<bd){bd=d;best=k;bi=i;bj=j}}}
    if(!job&&best>=0){job=buildRegion(bi,bj,mats.ground);jobKey=best}if(job&&!all){const r=run(job,end);if(r.done){place1(jobKey,r.value);job=null}}
    if(all||job||performance.now()>end)return;
    if(!deep&&todo.length){let b=0,m=1e18;for(let i=0;i<todo.length;i++){const d=rank(todo[i],X,Z);if(d<m){m=d;b=i}}deep=survey(todo.splice(b,1)[0])}
    if(deep){const r=run(deep,Math.min(end,performance.now()+IDLE));if(r.done){deep=null;maps.flush();if(!todo.length)map=null}}else if(ctx.frame%240===0)C.prune(X,Z,q.viewDist+2200)}
  // One tile operation as a generator; returns true when an event went out.
  function* tileTask([,ix,iz,x,z],X,Z,all,vx,vz){const id=ix+','+iz,d=hyp(x-X,z-Z),l=lodOf(d);let t=tiles.get(id);
    if(!t){t=yield* add(ix,iz,id,x,z,l);tiles.set(id,t);grid.set(nr(ix,iz),t);sky.hide(tileIndex(x,z));ctx.events.emit('tile:add',t);hang(t);return true}
    t.busy=true;if(!t.part&&Math.min(d,hyp(x-X-vx,z-Z-vz)+60)<dressR)yield* dress(t);
    if(l!==t.lod){if(l<2)yield* solid(t,l);t.busy=false;const from=t.lod;t.lod=l;ctx.events.emit('tile:lod',{tile:t,from});hang(t);return true}t.busy=false;return false}
  function place1(k,m){regions.set(k,m);if(m){m.name='ground'+k;put(m,m.userData.ox-origin.x,0,m.userData.oz-origin.z);if(all1)m.geometry.setDrawRange(0,m.userData.all);scene.add(m)}}
  function region(i,j,k){if(job&&jobKey===k)job=null;const g=buildRegion(i,j,mats.ground);let r;do r=g.next();while(!r.done);place1(k,r.value)}
  function drop(t){ctx.events.emit('tile:remove',t);scene.remove(t.group);tiles.delete(t.id);grid.delete(nr(t.ix,t.iz));undress(t);sky.show(tileIndex(t.X,t.Z))}
  // Only tiles that hold meshes are part of the scene: most are empty frames of reference, and the renderer walks through everything up to four times a frame.
  function hang(t){const g=t.group;if(g.children.length){if(!g.parent)scene.add(g)}else if(g.parent)scene.remove(g)}
  function undress(t){for(const e of t.sets)pools.remove(e);t.sets.length=0;t.part=0;t.extra=[]}
  function* dress(t){yield* C.tileSteps(t.ix,t.iz);const d=yield* dressSteps(C,t.ix,t.iz);yield;const e={X:t.X,Z:t.Z,props:packBag(d.bag)};t.part=1;t.sets.push(e);pools.add(e);t.extra=d.colliders}
  // colliders: buildings and structures from lod 1, street furniture from lod 0. Appended in one go at the end, never visible half done.
  function* solid(t,lod){const src=yield* C.tileSteps(t.ix,t.iz),out=[];let base=false,street=false,n=0;if(!t.base&&src){base=true;for(let i=0;i<src.buildings.length;i++){if(i%16===15)yield;for(const c of colliders(src.buildings[i],[],t.buildings[i])){c.x-=t.X;c.z-=t.Z;out.push(c)}}for(const c of src.st?.colliders||[]){if(++n%60===0)yield;out.push({...c,x:c.x-t.X,z:c.z-t.Z})}}
    if(lod===0&&!t.street){if(!t.part)yield* dress(t);street=true;for(const c of t.extra){if(++n%60===0)yield;out.push({...c,x:c.x-t.X,z:c.z-t.Z})}}for(const c of out)t.colliders.push(c);t.base||=base;t.street||=street}
  function* add(ix,iz,id,X,Z,lod){const g=new THREE.Group(),src=yield* C.tileSteps(ix,iz),t={id,ix,iz,X,Z,lod,group:g,buildings:[],colliders:[],fires:[],gates:[],sets:[],part:0,extra:[],street:false,base:false,busy:false};g.name='tile'+id;W.stats.n++;
    if(src){let n=0;for(const b of src.buildings){if(++n%30===0)yield;t.buildings.push({...b,x:b.x-X,z:b.z-Z})}}yield;for(const f of tileFires(C,ix,iz))t.fires.push({...f,x:f.x-X,z:f.z-Z});for(const o of src?.st?.gates||[])t.gates.push(o);
    if(lod<2)yield* solid(t,lod);put(g,X-origin.x,0,Z-origin.z);return t}
  return W}
// the reservoir: every 40 m cell behind the dam that lies below the water line and is connected to it
function lakeGeo(){const S=40,p=[],ix=[],seen=new Set(),q=[[Math.floor((DAM.X-120)/S),Math.floor(DAM.Z/S)]];while(q.length&&seen.size<4000){const[i,j]=q.pop(),k=i*4096+j;if(seen.has(k)||(i+1)*S>DAM.X+10||i*S<-9500)continue;let low=false;for(const a of[0,1])for(const b of[0,1])if(height((i+a)*S,(j+b)*S)<RES_Y)low=true;if(!low)continue;seen.add(k);const v=p.length/3;p.push(i*S,0,j*S,i*S+S,0,j*S,i*S+S,0,j*S+S,i*S,0,j*S+S);ix.push(v,v+2,v+1,v,v+3,v+2);q.push([i+1,j],[i-1,j],[i,j+1],[i,j-1])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));g.setIndex(ix);return g}
