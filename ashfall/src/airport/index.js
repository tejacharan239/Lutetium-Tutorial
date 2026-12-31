// AIRPORT module: the ruined airport the game opens on. Everything hangs on one group placed at the floating origin.
import * as THREE from 'three';
import {AIRPORT,RUNWAY} from '../core/map.js';
import {PIV,surface,CRATERS} from './layout.js';
import {createGround} from './ground.js';
import {createPropMaterial} from './props.js';
import {bakeLight,createGlow,createMirror} from './light.js';
import {buildScene} from './scene.js';
import {Slices} from '../world/lod.js';

export function createAirport(ctx){const t0=performance.now(),{q,uniforms:G}=ctx,group=new THREE.Group();group.name='airport';ctx.scene.add(group);
  const U={uTime:G.uTime,uWet:G.uWet,uRain:G.uRain,uFlash:G.uFlash,uWind:G.uWind,uSunDir:G.uSunDir,uLC:{value:[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]},uSkyF:{value:new THREE.Vector3()},uSunC:{value:new THREE.Vector3()},uJL:{value:new THREE.Vector3()},
    uLM:{value:null},uLD:{value:null},uMir:{value:null},uMirM:{value:new THREE.Matrix4()},uMirP:{value:new THREE.Vector4()},uPx:{value:.001},uAir:{value:0},uNight:{value:1},uHazeK:{value:.0016},uEm:{value:14}};
  const B=buildScene(ctx),fires=B.fires,colliders=B.colliders;
  const scorch=B.scorch.map(s=>new THREE.Vector4(...s));
  const ground=createGround(ctx,U,scorch),mat=createPropMaterial(ctx,U),solids=[],depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking})/* its own: see jet/model.js */;
  group.position.set(0,0,0);
  for(const s of B.sectors){const m=new THREE.Mesh(s.batch.geometry(),mat);m.castShadow=s.cast!==false;m.receiveShadow=true;m.name=s.name;m.userData.far=s.far;m.userData.small=/clutter/.test(s.name);m.userData.cast=s.cast!==false&&(q.detail>0||!/clutter|far/.test(s.name));m.userData.c=m.geometry.boundingSphere;m.userData.cut=new Slices(ctx,m,{round:s.name==='fence',cast:m.userData.cast});m.customDepthMaterial=depth;solids.push(m);group.add(m);s.batch=null}
  group.add(ground.mesh,ground.line);
  const lit=bakeLight(ctx,solids.filter(m=>!m.userData.far||m.userData.far>500),B.lights);U.uLM.value=lit.lm;U.uLD.value=lit.ld;
  const glow=createGlow(ctx,U,B.lamps);group.add(glow.mesh);
  const mirror=createMirror(ctx,U,q.detail?solids.filter(m=>!/clutter|grass|far|fence|apron/.test(m.name)):solids.filter(m=>/^threshold$/.test(m.name)),glow,fires);
  ground.mesh.onBeforeRender=(r,s,cam)=>{if(cam===ctx.camera)mirror.render(cam)};
  group.traverse(o=>{o.matrixAutoUpdate=false;o.updateMatrix()});const place=()=>{group.position.set(PIV.X-ctx.origin.x,0,PIV.Z-ctx.origin.z);group.updateMatrix();group.updateMatrixWorld()};
  // flames and smoke belong to the smoke module, the light on the jet to the buildings module; both follow the group
  for(const f of fires){const o={x:f.x-PIV.X,y:f.y,z:f.z-PIV.Z,size:f.size};ctx.smoke.addFire?.({parent:group,...o,smoke:f.smoke,kind:'oil'});ctx.buildings.light?.addFire?.(group,o)}
  for(const n of B.near)ctx.buildings.addLight?.({parent:group,pos:new THREE.Vector3(n.x-PIV.X,n.y,n.z-PIV.Z),...n.light});
  const share=ctx.buildings.light?.addFire?.6:1; // the shared lights already carry the nearest fires
  const hexy=(o,r,g,b,k)=>o.set(r*k,g*k,b*k);
  const v=new THREE.Vector3();
  const castR=[60,120,120,400][q.detail];
  function update(){const w=ctx.weather,c=ctx.camera,P=c.position,X=ctx.absX(P.x),Z=ctx.absZ(P.z),t=ctx.time;
    const dx=Math.max(AIRPORT.x0-X,0,X-AIRPORT.x1),dz=Math.max(AIRPORT.z0-Z,0,Z-AIRPORT.z1),d=Math.hypot(dx,dz);group.visible=d<q.viewDist+1500;if(!group.visible)return;
    for(const m of solids){const f=m.userData.far||4500,s=m.userData.c;v.copy(s.center).add(group.position);const e=v.distanceTo(P)-s.radius;m.visible=e<f;m.castShadow=m.userData.cast&&w.sunI>.01&&e<(m.userData.small?40:castR)}
    const fl=.86+.09*Math.sin(t*9.1)+.07*Math.sin(t*15.7+1)+.05*Math.sin(t*4.3+2);
    hexy(U.uLC.value[0],1,.40,.11,fl*B.gain*share);hexy(U.uLC.value[1],1,.93,.80,B.gain);hexy(U.uLC.value[2],1,.09,.04,B.gain*(.85+.15*Math.sin(t*23)));
    // sky light for the mirror image, and for everything when no environment map exists
    const sk=ctx.atmos.skyColors,a=w.ambient;if(sk?.horizon)U.uSkyF.value.set((sk.horizon.r+sk.zenith.r)*.5,(sk.horizon.g+sk.zenith.g)*.5,(sk.horizon.b+sk.zenith.b)*.5).multiplyScalar(ctx.scene.environment?1:a*1.0);
    const sc=G.uSunColor.value;U.uSunC.value.set(sc.r,sc.g,sc.b).multiplyScalar(w.sunI*4);U.uJL.value.set(.22,.19,.17);
    U.uAir.value=.25*w.fog+.75*w.rain;U.uHazeK.value=.0005+.0012*w.fog;U.uPx.value=.55*Math.tan(c.fov*Math.PI/360)*2/Math.max(300,ctx.renderer.domElement.height);
    const near=d<200,h=Math.max(0,1-Math.max(0,P.y-25)/50);mirror.strength=near?h*Math.min(1,.35+w.wet):0;if(!mirror.strength)U.uMirP.value.w=0}
  // Just before the picture is drawn, when the camera is final: of every big mesh only the stretch that is in view (or in the mirror image on the wet ground).
  const fr=new THREE.Frustum(),vp=new THREE.Matrix4(),ball=new THREE.Sphere();let G0=null,cam=null;
  const seen=s=>{ball.center.copy(s.center).add(G0);ball.radius=s.radius;if(fr.intersectsSphere(ball))return true;if(!mirror.strength)return false;ball.center.y=-ball.center.y;return fr.intersectsSphere(ball)},
    near=s=>Math.hypot(s.center.x+G0.x-cam.x,s.center.z+G0.z-cam.z)-s.radius<420;
  const chained=ctx.scene.onBeforeRender;ctx.scene.onBeforeRender=function(r,sc,c,rt){chained.call(this,r,sc,c,rt);if(c!==ctx.camera||!group.visible)return;G0=group.position;cam=c.position;fr.setFromProjectionMatrix(vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
    for(const m of solids)if(m.visible)m.userData.cut.aim(seen,near)};
  const api={group,colliders,fires,surface,reset(){place();update()},shift:place,update,runway:RUNWAY,craters:CRATERS,views:B.views,ms:0,stats:()=>({ms:api.ms,mirror:mirror.calls,solids:solids.map(m=>[m.name,m.visible,m.geometry.index.count/3])}),mirror,U};
  place();api.ms=Math.round(performance.now()-t0);return api}
