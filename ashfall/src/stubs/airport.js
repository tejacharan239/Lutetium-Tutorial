import * as THREE from 'three';import {RUNWAY,AIRPORT} from '../core/map.js';
export function createAirport(ctx){const g=new THREE.Group();const m=(w,d,X,Z,y,c)=>{const o=new THREE.Mesh(new THREE.BoxGeometry(w,1,d),new THREE.MeshStandardMaterial({color:c,roughness:.8}));o.position.set(X,y-.5,Z);o.receiveShadow=true;g.add(o)};
  m(AIRPORT.x1-AIRPORT.x0,AIRPORT.z1-AIRPORT.z0,(AIRPORT.x0+AIRPORT.x1)/2,(AIRPORT.z0+AIRPORT.z1)/2,-.02,0x4a4d40);m(RUNWAY.width,RUNWAY.Z0-RUNWAY.Z1,RUNWAY.X,(RUNWAY.Z0+RUNWAY.Z1)/2,0,0x2b2c2e);ctx.scene.add(g);
  const place=()=>g.position.set(-ctx.origin.x,0,-ctx.origin.z);return{group:g,colliders:[],fires:[],surface:(X,Z)=>Math.abs(X-RUNWAY.X)<RUNWAY.width/2&&Z<RUNWAY.Z0&&Z>RUNWAY.Z1?'runway':'grass',reset:place,shift:place,update(){}}}
