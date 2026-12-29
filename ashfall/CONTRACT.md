# Ashfall module contract

Single-page WebGL2 game, three.js r170 (`import * as THREE from 'three'`, addons from `three/addons/...`), plain ES modules, bundled by `build.mjs` into one offline HTML file. **No network assets**: everything is procedural or generated at load.

## Art direction
Photoreal, not stylised. Late dusk over a burning modern city: low orange sun ahead of the player (so buildings are rim-lit and haze glows), cool blue-grey sky fill, black oil smoke, orange fire light from below. Real-world scale. Reference: film aerials (Top Gun Maverick, Blade Runner 2049 orange haze), not a mobile game. Avoid: flat untextured boxes, uniform colours, neon, visible sprite quads, tiling, crushed blacks, everything-is-orange.

## Conventions
- Metres, seconds, radians. Y up, ground y=0. Player flies toward **-Z**. Identity orientation = nose at -Z, right wing +X.
- `s` = course distance in metres, increasing along the flight. `z = world.sToZ(s)`. **Floating origin**: about every 2 km all world positions move by `+d` in z; every module implements `shift(d)` for whatever it holds in world space. Objects parented to a `chunk.group` move automatically. In shaders, noise anchored to world space must use `z - ctx.shiftZ` (true coordinate, wrap it sensibly) or it will jump.
- Simulation: `step(dt)` at fixed 120 Hz. Visuals: `update(dt)` once a frame. No allocations per frame in hot paths (reuse vectors).
- All randomness that shapes the world: `core/rng.js` seeded by chunk id. No `Math.random()` for layout.
- `reset(s)` restarts a flight at course distance s without leaking GPU memory. Dispose per-chunk geometry in `onChunkRemove`; share materials/geometries.
- Colour: three's colour management on, HDR linear until the pipeline's last pass. Emissive fire is well above 1 so it blooms.
- Load budget: whole game ready in < 4 s on a laptop; each module's constructor < 700 ms. Chunk creation is a mid-game hitch: < 6 ms per chunk per module (spread longer work over frames).
- Frame budget (1080p, `high`, mid-range GPU, 60 fps total): draw calls < 450, triangles < 2.5 M. World 3 ms, buildings+shadows 5 ms, atmos 4 ms, jet 1 ms, post 2 ms. CPU < 5 ms total.

## Shared context `ctx` (see `src/main.js`)
`THREE renderer scene camera q events mode('home'|'fly'|'pause'|'dead') time dt input uniforms{uTime,uSunDir,uSunColor,uWind} shiftZ` and `ctx.world / buildings / physics / jet / atmos`. `uSunDir` points **toward** the sun. `ctx.q` = quality tier (`core/quality.js`). Helpers: `core/rng.js`, `core/glsl.js` (`NOISE`). If you need another shared helper, put it in your own folder.
Materials must **not** apply fog: aerial perspective is applied from the depth buffer in `atmos.composite`.

## Modules (each `src/<name>/index.js`; the stub `src/stubs/<name>.js` shows the minimum API)
Every module returns an object that may have `reset(s) shift(d) onChunkAdd(chunk) onChunkRemove(chunk) step(dt) update(dt)`.

**world** `createWorld(ctx)`: owns layout + everything that is not a building or the jet: course, ground, roads, wrecked vehicles, street furniture, obstacles (bridges, cranes, collapsed towers, skybridges, cables), chunk streaming.
 `chunks:Map, obstacles:[], originS, chunkLength:200, ceiling, halfWidth, course(s)->{x,heading}, sToZ, zToS`. Emits `chunk:add` / `chunk:remove`.
 Chunk: `{id,s0,s1,group,buildings[],colliders[],obstacles[],fires[]}`; `group.position = (0,0,sToZ(s0))`; content is chunk-local: x world, z from 0 to -200.
 Building descriptor: `{id,seed,x,z,yaw,row(0=lining the avenue,1,2..),style:'glass'|'concrete'|'brick'|'deco',damage:0..1,lit:0..1 (fraction of windows still lit),tiers:[{y0,y1,w,d,ox,oz}]}`; tiers are stacked boxes, offsets local to the building. **Tiers are exactly what is drawn and what is collided with.** Optional `lean` (radians about local z) and `ruin:{y,seed}` (everything above y is shredded).
 Obstacle: `{id,kind,chunk,s,x,y,w,h,d,yaw,hint:'climb'|'dive'|'left'|'right'|'roll',passed:false}` (bounding box, for HUD/scoring) + its real colliders.
 Fire: `{x,y,z,size(m, flame width),smoke:bool}` chunk-local.
 Collider (oriented box): `{x,y,z,hx,hy,hz,yaw,pitch?,roll?,kind:'building'|'obstacle'|'prop',ref}` chunk-local. Euler order YXZ.

**buildings** `createBuildings(ctx)`: draws `chunk.buildings`, owns **all scene lighting** (sun, shadows, ambient/environment, fire light) and the **render pipeline**.
 `sun, materials{concrete,metal,rust,asphalt,glass,...}` shared PBR materials others may use, `pipeline{setSize(w,h),render()}`. Pipeline: scene -> HalfFloat target with depthTexture -> `ctx.atmos.composite(srcRT,dstRT)` (returns the RT it wrote) -> AO/bloom/motion blur/grade/tonemap/AA -> screen.
 `addLight({pos:Vector3 world, color, intensity, radius, life?})->{set(intensity),remove()}`: pooled dynamic lights (explosions, fires); must stay cheap.

**physics** `createPhysics(ctx)`: collision + rigid bodies + projectiles + destruction. No rendering of the city.
 `raycast(origin,dir,maxDist)->{point,normal,dist,collider,chunk}|null`, `sphere(pos,r)->{point,normal,depth,collider,chunk}|null`, `sweep(p0,p1,r)`, `explode({pos,size,power,kind})` (radial impulse + debris + emits `explosion`), `spawnDebris({pos,vel,count,size,material:'concrete'|'metal'|'glass'})`, `fireGun(origin,dir,inheritVel)`, `fireMissile({pos,vel,quat,target,owner:'player'|'hostile'})`, `targets:[]` (anything shootable: `{position,velocity,radius,hp,onHit(damage,info),alive}`), `clearance` (metres from jet to nearest solid).
 Emits: `crash{pos,vel,hit}` once when the jet dies (after setting `jet.state.alive=false`), `scrape{pos,normal,severity}`, `nearMiss{dist,pos,collider}`, `impact{pos,normal,kind,size}`, `explosion{pos,size,kind}`, `collapse{pos,...}`.

**jet** `createJet(ctx)`: flight dynamics, aircraft model, its animation/effects (nozzle, afterburner, vapour, vortices, nav lights), chase camera.
 `state{position,quaternion,velocity,omega(body rates),speed,mach,g,aoa(rad),throttle,boost0..1,fuel0..1,alive,probes[Vector3 local collision points],nozzles[],wingtips[] (local),barrel 0..1 progress of a barrel roll or 0}`, `object`, `updateCamera(camera,dt)`. Emits `boost`, `barrel`, `sonic`. In mode `home` it flies itself along the course at ~80-120 m for the title screen with a slow cinematic camera (jet in the right half of frame, left third free for the title). In mode `dead` the camera holds on the wreck/explosion.

**atmos** `createAtmos(ctx)`: sky, sun disc, clouds, aerial perspective, volumetric smoke, fire, embers/ash, explosions, contrail/missile smoke, dust.
 `composite(srcRT,dstRT)->RT` (src has .texture linear HDR and .depthTexture; camera near .5 far 9000), `addFire({parent,x,y,z,size,smoke})->{remove()}`, `trail({color,width,life})->{emit(pos,vel),stop()}`, `envTexture()` -> equirect or cube sky for image-based lighting, `skyColors{zenith,horizon,sun,ground}`. Listens for `explosion impact crash collapse` and draws them. Draws `chunk.fires` through onChunkAdd.

`main.js` + `src/game/` (input, HUD, audio, rules/scoring) belong to the lead.

## Working rules for parallel development
- Edit **only your own folder** `src/<name>/`. Do not edit main.js, core/, stubs/, game/, dev/, build.mjs, this file, or another module. If the contract blocks you, work around it and say so in your report.
- No git commands (no commit, stash, checkout). No npm installs.
- Test with `node dev/shot.mjs` (header comment lists options). It uses stubs for modules not named in `--real`, so `--real world` tests yours alone, and `--real world,buildings` combines. Others' real modules may be broken mid-edit. Write output to your own scratch directory, never into the repo. The machine has 4 cores shared by five agents and no GPU: keep to 640x360, few shots per run, one run at a time. Frame rate measured here is meaningless; count calls/tris/steps instead.
- LOOK at your screenshots (Read the PNG) and iterate until it would pass for real at a glance. Check several `--s` values, not one.
- Finish with: no console errors with `--real <yours>`, works after `reset()` and across a `shift` (s > 2048), memory stable over a 6 km flight.
