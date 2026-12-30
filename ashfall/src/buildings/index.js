// BUILDINGS module: city facades + kit parts, all scene lighting, and the HDR render pipeline.
import * as THREE from 'three';
import {createLighting} from './lighting.js';
import {makeLattice,makeTiles,makeMaterials} from './materials.js';
import {makeFacade} from './facade.js';
import {createKit,makeKitMaterial,makeRoofMaterial} from './kit.js';
import {createPipeline} from './pipeline.js';

export function createBuildings(ctx){
  const{renderer,camera,q}=ctx,light=createLighting(ctx),lattice=makeLattice(),tiles=makeTiles(renderer,q);light.setTiles(tiles);
  const facade=makeFacade(ctx,tiles,lattice),materials=makeMaterials(tiles);
  const kit=createKit(ctx,{facade,kitBox:makeKitMaterial(ctx,tiles,false),kitCyl:makeKitMaterial(ctx,tiles,true),roof:makeRoofMaterial(ctx,tiles)},lattice),pipeline=createPipeline(ctx,light);
  const cams=light.cascades.map(l=>l.shadow.camera);kit.setCascadeIndex(c=>Math.max(0,cams.indexOf(c)));
  ctx.scene.add(kit.warm);let warm=3,first=true; // compiles the ruin shader at load instead of when the first ruin streams in
  const render=pipeline.render,U=facade.U,W=ctx.weather;
  pipeline.render=()=>{if(first){first=false;kit.scan()}
    const s=ctx.atmos?.skyColors,a=.05+W.ambient*.95;if(s?.horizon)U.uHaze.value.copy(s.horizon);U.uSkyFill.value.setRGB(.42*a,.46*a,.54*a);
    U.uSunV.value.copy(ctx.uniforms.uSunDir.value).transformDirection(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());render()};
  let maxMs=0,sumMs=0,nMs=0;const timed=f=>{const t=performance.now();f();const d=performance.now()-t;maxMs=Math.max(maxMs,d);sumMs+=d;nMs++};
  return{sun:light.sun,cascades:light.cascades,light,materials,tiles,pipeline,kit,addLight:light.addLight,
    onTileAdd(t){timed(()=>{kit.add(t);light.learn(t);for(const f of t.fires)light.addFire(t.group,f)})},
    onTileRemove(t){kit.remove(t);light.removeGroup(t.group)},
    onTileLod(t,from){timed(()=>{kit.setLod(t,from);light.learn(t);light.removeGroup(t.group,true);for(const f of t.fires)light.addFire(t.group,f)})},
    reset(){light.clearDynamic();light.cut();pipeline.cut()},
    shift(dx,dz){light.shift(dx,dz);kit.shift();pipeline.shift(dx,dz)},
    update(dt){light.tick(dt);pipeline.track(dt);kit.update(camera.position);if(warm&&!--warm)kit.warm.removeFromParent()},
    resetStats(){maxMs=sumMs=nMs=0},
    stats:()=>({...kit.stats(),lights:light.count(),envUpdates:light.envUpdates,maxMs:+maxMs.toFixed(2),avgMs:+(sumMs/nMs).toFixed(2)})}}
