import * as THREE from 'three';
export function createPhysics(ctx){const P={targets:[],missiles:[],clearance:99,raycast(){return null},sweep(){return null},incoming(){return null},
  sphere(p,r){for(const t of ctx.world.tiles.values()){const x=p.x-t.group.position.x,z=p.z-t.group.position.z;if(Math.abs(x)>260||Math.abs(z)>260)continue;for(const b of t.colliders)if(Math.abs(x-b.x)<b.hx+r&&Math.abs(p.y-b.y)<b.hy+r&&Math.abs(z-b.z)<b.hz+r)return{collider:b,point:p.clone(),normal:new THREE.Vector3(0,1,0),depth:0,tile:t}}return null},
  explode(o){ctx.events.emit('explosion',o)},spawnDebris(){},fireGun(){},fireMissile(){},addFlare(){},
  step(){const j=ctx.jet.state;if(ctx.mode!=='fly'||!j.alive||j.onGround)return;const h=j.position.y<1||P.sphere(j.position,3);if(h){j.alive=false;ctx.events.emit('crash',{pos:j.position.clone(),hit:h===true?null:h,vel:j.velocity.clone()})}},update(){}};return P}
