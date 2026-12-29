import * as THREE from 'three';
export function createPhysics(ctx){const P={debrisCount:0,
  raycast(){return null},sphere(p,r){for(const c of ctx.world.chunks.values()){const z=p.z-c.group.position.z;if(z>r||z<-ctx.world.chunkLength-r)continue;for(const b of c.colliders)if(Math.abs(p.x-b.x)<b.hx+r&&Math.abs(p.y-b.y)<b.hy+r&&Math.abs(z-b.z)<b.hz+r)return{collider:b,point:p.clone(),normal:new THREE.Vector3(0,1,0),depth:0,chunk:c}}return null},
  explode(o){ctx.events.emit('explosion',o)},spawnDebris(){},
  step(){const j=ctx.jet.state;if(ctx.mode!=='fly'||!j.alive)return;const h=j.position.y<2||P.sphere(j.position,3);if(h){j.alive=false;ctx.events.emit('crash',{pos:j.position.clone(),hit:h,vel:j.velocity.clone()})}},update(){}};return P}
