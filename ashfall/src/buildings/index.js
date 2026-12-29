// BUILDINGS module: city facades + kit parts, all scene lighting, and the HDR render pipeline.
import * as THREE from 'three';
import {createLighting} from './lighting.js';
import {makeLattice,makeTiles,makeMaterials} from './materials.js';
import {makeFacade} from './facade.js';
import {createKit,makeKitMaterial} from './kit.js';
import {createPipeline} from './pipeline.js';

export function createBuildings(ctx){
  const{renderer,camera,q}=ctx,light=createLighting(ctx),lattice=makeLattice(),tiles=makeTiles(renderer,q),facade=makeFacade(ctx,tiles,lattice),materials=makeMaterials(tiles);
  const kit=createKit(ctx,{facade,kitBox:makeKitMaterial(ctx,tiles,false),kitCyl:makeKitMaterial(ctx,tiles,true)},lattice),pipeline=createPipeline(ctx,light);
  kit.setCascadeIndex(c=>Math.max(0,light.cascades.findIndex(l=>l.shadow.camera===c)));
  ctx.scene.add(kit.warm);let warm=3; // compiles the ruin shader at load instead of when the first ruin streams in
  const render=pipeline.render,U=facade.U;
  pipeline.render=()=>{const s=ctx.atmos?.skyColors;if(s?.horizon)U.uHaze.value.copy(s.horizon);
    U.uSunV.value.copy(ctx.uniforms.uSunDir.value).transformDirection(camera.matrixWorldInverse.copy(camera.matrixWorld).invert());render()};
  let maxMs=0,sumMs=0,nMs=0;
  return{sun:light.sun,cascades:light.cascades,light,materials,tiles,pipeline,kit,
    addLight:light.addLight,
    onChunkAdd(c){const t=performance.now();kit.fill(c);for(const f of c.fires)light.addFire(c.group,f);light.invalidate();const d=performance.now()-t;maxMs=Math.max(maxMs,d);sumMs+=d;nMs++},
    onChunkRemove(c){kit.release(c);light.removeGroup(c.group)},
    reset(){light.clearDynamic();light.invalidate();pipeline.cut()},
    shift(d){light.shift(d);pipeline.shift(d)},
    update(dt){light.tick(dt);pipeline.track(dt);kit.lod(camera.position);if(warm&&!--warm)kit.warm.removeFromParent()},
    stats:()=>({...kit.stats(),maxMs:+maxMs.toFixed(2),avgMs:+(sumMs/nMs).toFixed(2)})}}
