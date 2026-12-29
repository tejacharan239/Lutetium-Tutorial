// AIRPORT module: the ruined airport the game opens on. Everything hangs on one group placed at the floating origin.
import * as THREE from 'three';
import {AIRPORT,RUNWAY} from '../core/map.js';
import {PIV,surface,CRATERS} from './layout.js';
import {createGround} from './ground.js';
import {createPropMaterial} from './props.js';
import {bakeLight,createGlow,createMirror} from './light.js';
import {buildScene} from './scene.js';

export function createAirport(ctx){const t0=performance.now(),{q,uniforms:G}=ctx,group=new THREE.Group();group.name='airport';ctx.scene.add(group);
  const U={uTime:G.uTime,uWet:G.uWet,uRain:G.uRain,uFlash:G.uFlash,uWind:G.uWind,uSunDir:G.uSunDir,uLC:{value:[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]},uSkyF:{value:new THREE.Vector3()},uSunC:{value:new THREE.Vector3()},uJL:{value:new THREE.Vector3()},
    uLM:{value:null},uLD:{value:null},uMir:{value:null},uMirM:{value:new THREE.Matrix4()},uMirP:{value:new THREE.Vector4()},uPx:{value:.001},uAir:{value:0},uNight:{value:1},uHazeK:{value:.0016},uEm:{value:14}};
  const B=buildScene(ctx),fires=B.fires,colliders=B.colliders;
  const scorch=B.scorch.map(s=>new THREE.Vector4(...s));
  const ground=createGround(ctx,U,scorch),mat=createPropMaterial(ctx,U),solids=[];
  group.position.set(0,0,0);
  for(const s of B.sectors){const m=new THREE.Mesh(s.batch.geometry(),mat);m.castShadow=s.cast!==false;m.receiveShadow=true;m.name=s.name;m.userData.far=s.far;m.userData.c=m.geometry.boundingSphere;solids.push(m);group.add(m);s.batch=null}
  group.add(ground.mesh,ground.line);
  const lit=bakeLight(ctx,solids.filter(m=>!m.userData.far||m.userData.far>500),B.lights);U.uLM.value=lit.lm;U.uLD.value=lit.ld;
  const glow=createGlow(ctx,U,B.lamps);group.add(glow.mesh);
  const mirror=createMirror(ctx,U,q.detail?solids.filter(m=>!/clutter|grass|far|apron/.test(m.name)):solids.filter(m=>/^(threshold|mid)$/.test(m.name)),glow,fires);
  ground.mesh.onBeforeRender=(r,s,cam)=>{if(cam===ctx.camera)mirror.render(cam)};
  const place=()=>{group.position.set(PIV.X-ctx.origin.x,0,PIV.Z-ctx.origin.z);group.updateMatrixWorld()};
  const dyn=B.near.map(n=>ctx.buildings.addLight?.({pos:new THREE.Vector3(),...n.light}));
  const hexy=(o,r,g,b,k)=>o.set(r*k,g*k,b*k);
  const v=new THREE.Vector3();
  function update(){const w=ctx.weather,c=ctx.camera,P=c.position,X=ctx.absX(P.x),Z=ctx.absZ(P.z),t=ctx.time;
    const dx=Math.max(AIRPORT.x0-X,0,X-AIRPORT.x1),dz=Math.max(AIRPORT.z0-Z,0,Z-AIRPORT.z1),d=Math.hypot(dx,dz);group.visible=d<q.viewDist+1500;if(!group.visible)return;
    for(const m of solids){const f=m.userData.far||4500,s=m.userData.c;v.copy(s.center).add(group.position);m.visible=v.distanceTo(P)-s.radius<f}
    const fl=.86+.09*Math.sin(t*9.1)+.07*Math.sin(t*15.7+1)+.05*Math.sin(t*4.3+2);
    hexy(U.uLC.value[0],1,.40,.11,fl*B.gain);hexy(U.uLC.value[1],1,.93,.80,B.gain);hexy(U.uLC.value[2],1,.09,.04,B.gain*(.85+.15*Math.sin(t*23)));
    // sky light for the mirror image, and for everything when no environment map exists
    const sk=ctx.atmos.skyColors,a=w.ambient;if(sk?.horizon)U.uSkyF.value.set((sk.horizon.r+sk.zenith.r)*.5,(sk.horizon.g+sk.zenith.g)*.5,(sk.horizon.b+sk.zenith.b)*.5).multiplyScalar(ctx.scene.environment?1:a*1.0);
    const sc=G.uSunColor.value;U.uSunC.value.set(sc.r,sc.g,sc.b).multiplyScalar(w.sunI*4);U.uJL.value.set(.8,.5,.3);
    U.uAir.value=.25*w.fog+.75*w.rain;U.uHazeK.value=.0005+.0012*w.fog;U.uPx.value=.55*Math.tan(c.fov*Math.PI/360)*2/Math.max(300,ctx.renderer.domElement.height);
    const near=d<200,h=Math.max(0,1-Math.max(0,P.y-25)/50);mirror.strength=near?h*Math.min(1,.35+w.wet):0;if(!mirror.strength)U.uMirP.value.w=0;
    B.near.forEach((n,i)=>dyn[i]?.pos?.set(n.x-ctx.origin.x,n.y,n.z-ctx.origin.z))}
  const api={group,colliders,fires,surface,reset(){place();update()},shift:place,update,runway:RUNWAY,craters:CRATERS,views:B.views,ms:0,stats:()=>({ms:api.ms,mirror:mirror.calls,solids:solids.map(m=>[m.name,m.visible,m.geometry.index.count/3])}),mirror,U};
  place();api.ms=Math.round(performance.now()-t0);return api}
