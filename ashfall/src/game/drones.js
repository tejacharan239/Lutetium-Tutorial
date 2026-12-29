// Hostile flying-wing drones that hold station ahead of the player, weave, and can be shot down.
import * as THREE from 'three';
import {damp} from '../core/rng.js';
function model(){ // tailless delta, ~9 m span, faceted stealth shape
  const p={n:[0,.05,-3.6],t:[0,.75,-.4],e:[0,.35,2.1],b:[0,-.38,-.2],l:[-4.6,0,2.2],r:[4.6,0,2.2],li:[-1.5,.05,1.2],ri:[1.5,.05,1.2],lt:[-4.3,.02,2.8],rt:[4.3,.02,2.8]};
  const f=['n l t','n t r','t l li','t ri r','t li e','t e ri','li l lt','ri rt r','n b l','n r b','b li l','b r ri','b e li','b ri e','l li lt','r rt ri'];
  const v=[];for(const s of f){const[A,B,C]=s.split(' ').map(k=>p[k]);v.push(...A,...B,...C)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();return g}
export function createDrones(ctx,R){
  const geo=model(),mat=new THREE.MeshStandardMaterial({color:0x23262a,metalness:.55,roughness:.42,side:THREE.DoubleSide,flatShading:true});
  const hot=new THREE.MeshBasicMaterial({color:new THREE.Color(9,3.2,.9)}),lamp=new THREE.MeshBasicMaterial({color:new THREE.Color(7,.25,.12)}),eg=new THREE.CircleGeometry(.32,14),lg=new THREE.SphereGeometry(.1,8,6);
  const pool=Array.from({length:6},(_,i)=>{const o=new THREE.Group();const m=new THREE.Mesh(geo,mat);m.castShadow=true;const e=new THREE.Mesh(eg,hot);e.position.set(0,.12,2.05);const l=new THREE.Mesh(lg,lamp);l.position.set(0,.8,-.3);o.add(m,e,l);o.visible=false;ctx.scene.add(o);
    return{o,position:o.position,velocity:new THREE.Vector3(),radius:4.5,hp:0,alive:false,ds:0,ox:0,oy:0,ph:i*2.1,age:0,
      onHit(d){if(!this.alive)return;this.hp-=d??10;if(this.hp<=0)kill(this)}}});
  function kill(d){d.alive=false;d.o.visible=false;remove(d);R.kills++;R.missiles=Math.min(6,R.missiles+1);R.addToast('DRONE DOWN',500);ctx.physics.explode?.({pos:d.position.clone(),size:9,power:1,kind:'air'})}
  const remove=d=>{const T=ctx.physics.targets;if(!T)return;const i=T.indexOf(d);if(i>=0)T.splice(i,1)};
  return{pool,reset(){for(const d of pool){d.alive=false;d.o.visible=false;remove(d)}},shift(k){for(const d of pool)d.position.z+=k},
    spawn(n,s){if(!ctx.physics.targets)return;for(const d of pool){if(n<=0)break;if(d.alive)continue;n--;d.alive=true;d.hp=60;d.age=0;d.ds=1300;d.want=260+Math.random()*180;d.ox=(Math.random()-.5)*50;d.oy=70+Math.random()*70;d.o.visible=true;d.first=true;ctx.physics.targets.push(d)}},
    update(dt){if(!dt)return;const j=ctx.jet.state,W=ctx.world,s=W.zToS(j.position.z);for(const d of pool){if(!d.alive)continue;d.age+=dt;d.ds=damp(d.ds,d.age>22?-200:d.want,.7,dt);if(d.ds<-60){d.alive=false;d.o.visible=false;remove(d);continue}
      // fly over or under whatever obstacle is coming
      const ps=s+d.ds;let y=d.oy+14*Math.sin(d.age*.9+d.ph);for(const o of W.obstacles)if(o.s>ps-60&&o.s<ps+320&&Math.abs(o.y-y)<o.h/2+14)y=o.y+o.h/2+16;
      d.cy=d.first?y:damp(d.cy,y,1.6,dt);const c=W.course(ps),x=c.x+d.ox*.5+20*Math.sin(d.age*.7+d.ph),z=W.sToZ(ps);
      if(!d.first){d.velocity.set((x-d.position.x)/dt,(d.cy-d.position.y)/dt,(z-d.position.z)/dt)}else d.velocity.copy(j.velocity);
      if(Math.abs(d.velocity.z)>900)d.velocity.copy(j.velocity);d.first=false;d.position.set(x,d.cy,z);
      d.o.rotation.set(THREE.MathUtils.clamp(d.velocity.y*.006,-.4,.4),c.heading,THREE.MathUtils.clamp(-(d.velocity.x+Math.sin(c.heading)*Math.abs(d.velocity.z))*.03,-1,1),'YXZ')}}}}
