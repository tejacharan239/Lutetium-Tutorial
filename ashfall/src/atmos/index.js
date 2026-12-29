// Sky, aerial perspective, volumetric smoke, fire, embers, explosions, trails. See CONTRACT.md.
import * as THREE from 'three';
import {rng,hash,clamp} from '../core/rng.js';
import {makeNoise3D,makeBlueNoise} from './noise.js';
import {createSky} from './sky.js';
import {createVolume} from './volume.js';
import {createFlames,createPuffs,createSparks,createEmbers,createRibbons} from './fx.js';
const byNear=(a,b)=>a.d/a.size-b.d/b.size,byScore=(a,b)=>b.score-a.score;
const ease=t=>1-Math.exp(-t);
export function createAtmos(ctx){
  const {renderer,camera,events,q}=ctx,U=ctx.uniforms;
  // Low sun, just left of the avenue axis, so it keeps breaking between the towers.
  U.uSunDir.value.set(-Math.sin(.225)*Math.cos(.150),Math.sin(.150),-Math.cos(.225)*Math.cos(.150)).normalize();U.uSunColor.value.setRGB(1,.53,.24);
  const noise=makeNoise3D(renderer,q.detail>=2?96:64),blue=makeBlueNoise(),sky=createSky(ctx,noise),vol=createVolume(ctx,noise,blue,sky.lut),vu=vol.u;
  const z=sky.colors.zenith,h=sky.colors.horizon;vu.uAmbT.value.set(z.r*.75+h.r*.25,z.g*.75+h.g*.25,z.b*.75+h.b*.25).multiplyScalar(1.15);vu.uAmbB.value.set(h.r*.42+.02,h.g*.36+.012,h.b*.32+.01);
  const cu={uDepth:{value:null},uSA:{value:null},uSB:{value:null},uFull:{value:new THREE.Vector2()},uNF:vu.uNF,uCam:vu.uCam,uSunDir:U.uSunDir,uSunL:vu.uSunL,uAmbT:vu.uAmbT,uAmbB:vu.uAmbB,uNoise:vu.uNoise,uTime:U.uTime,uBlue:vu.uBlue,uHazeLUT:vu.uHazeLUT,uVel:{value:new THREE.Vector3()},uShut:{value:1/75}};
  const flames=createFlames(ctx,cu),puffs=createPuffs(ctx,cu),sparks=createSparks(ctx,cu),embers=createEmbers(ctx,cu),ribbons=createRibbons(ctx,cu);
  const fx=new THREE.Scene();fx.matrixWorldAutoUpdate=false;fx.add(flames.mesh,puffs.mesh,ribbons.mesh,embers.mesh,sparks.mesh);

  {// compile every effect program now, not at the first explosion
    const rt=new THREE.WebGLRenderTarget(8,8,{type:THREE.HalfFloatType,depthBuffer:false}),vis=fx.children.map(m=>m.visible),ic=flames.mesh.geometry.instanceCount;for(const m of fx.children)m.visible=true;flames.mesh.geometry.instanceCount=1;
    renderer.setRenderTarget(rt);renderer.render(fx,camera);renderer.setRenderTarget(null);flames.mesh.geometry.instanceCount=ic;fx.children.forEach((m,i)=>m.visible=vis[i]);rt.dispose()}
  // ----- emitters -----
  const fires=[],banks=[],boom=[];const MAXBOOM=14;
  for(let i=0;i<MAXBOOM;i++)boom.push({on:false,type:1,x:0,y:0,z:0,vx:0,vy:0,vz:0,R:1,age:0,life:1,heat:0,alb:.2,sig:.2,sq:1,rise:0,seed:0,roll:0,cool:1,delay:0});
  const mkFire=(p,x,y,zz,size,smoke,chunk)=>({parent:p,chunk,x,y,z:zz,size,smoke,w:0,wx:0,wy:0,wz:0,d:0,score:0,seed:(Math.abs(x*.137+y*.071+zz*.053+size*.31)%1),born:-1,fade:1,off:true,rank:0});
  const V3=new THREE.Vector3(),fwd=new THREE.Vector3(),cp=vu.uCam.value,order=[],near=[];
  let lastT=[NaN,0,0],snap=true,lastTime=0;const vel=cu.uVel.value;

  function addBoom(o){let b=boom.find(x=>!x.on);if(!b){b=boom[0];for(const x of boom)if(x.age/x.life>b.age/b.life)b=x}
    b.on=true;b.age=0;b.type=1;b.vx=b.vy=b.vz=0;b.heat=0;b.alb=.2;b.sig=.2;b.sq=1;b.rise=0;b.roll=1.4;b.cool=1.5;b.delay=0;b.r1=0;b.seed=Math.random();Object.assign(b,o);return b}
  const light=(p,color,intensity,radius,life)=>{try{ctx.buildings?.addLight?.({pos:V3.copy(p).clone(),color,intensity,radius,life})}catch(e){}};
  const HOT=new THREE.Color(1,.62,.28),ORG=new THREE.Color(1,.42,.12);
  function fireball(p,R,v,k=1){const vx=(v?.x||0)*.12,vy=(v?.y||0)*.08,vz=(v?.z||0)*.12,s=Math.sqrt(R/10);
    addBoom({x:p.x,y:p.y,z:p.z,vx,vy,vz,R,life:4.2*s*k+1,heat:1.2,cool:.95/s,alb:.085,sig:5.5/R,rise:3.2*s,sq:.92,roll:1.9});
    if(R>7)addBoom({x:p.x+R*.75,y:p.y+R*.55,z:p.z-R*.3,vx:vx*1.2,vy:vy+2,vz,R:R*.62,life:3.4*s*k+1,heat:1.12,cool:1.15/s,alb:.08,sig:6/R,rise:4.6*s,sq:1.05,roll:1.6,delay:.05});
    if(p.y<R*1.6)addBoom({type:3,x:p.x,y:Math.max(1,R*.1),z:p.z,R:R*4.5,r1:R*.24,life:3,alb:.38,sig:1.1/R,cool:0});}
  events.on('explosion',e=>{const R=clamp(e.size||10,2,60),p=e.pos;if(R<3.2){puffs.add(p.x,p.y,p.z,0,2,0,R*.4,R*1.5,1.2,1,.16,.15,.14,1);sparks.burst(p,26,26,.8,.05);return}
    fireball(p,R,e.vel);sparks.burst(p,150,22+R*3.2,1.5+R*.03,.10+R*.004,(e.vel?.x||0)*.3,(e.vel?.y||0)*.2,(e.vel?.z||0)*.3);
    for(let i=0;i<7;i++){const a=Math.random()*6.28,s=R*(1.6+Math.random()*2);puffs.add(p.x,p.y,p.z,Math.cos(a)*s,(Math.random()*.9+.1)*s,Math.sin(a)*s,R*.10,R*.36,1.6+Math.random(),1.5,.10,.095,.09,1)}
    light(p,HOT,60*R*R,R*14,.28);light(p,ORG,16*R*R,R*11,1.3)});
  events.on('impact',e=>{const p=e.pos,n=e.normal||V3.set(0,1,0),k=e.kind||'',s=clamp(e.size||1,.3,8),metal=/metal|jet|vehicle|target|hostile|drone/.test(k),glass=/glass/.test(k),c=metal?[.20,.19,.18]:glass?[.42,.46,.5]:/brick/.test(k)?[.40,.29,.24]:[.40,.37,.33];
    puffs.add(p.x+n.x*s*.3,p.y+n.y*s*.3,p.z+n.z*s*.3,n.x*7*s,n.y*7*s+1,n.z*7*s,.25*s,(metal?1:1.9)*s,metal?.7:1.7,.3,c[0],c[1],c[2],metal?.6:.45);
    sparks.burst(p,metal?22:glass?6:9,metal?34:20,metal?.55:.35,.035,0,0,0,n.x*.8,n.y*.8,n.z*.8)});
  events.on('scrape',e=>{if(!e.pos)return;const n=e.normal||V3.set(0,1,0),v=ctx.jet?.state.velocity;sparks.burst(e.pos,14,16,.7,.05,(v?.x||0)*.55,(v?.y||0)*.55,(v?.z||0)*.55,n.x*.7,n.y*.7,n.z*.7)});
  events.on('crash',e=>{const p=e.pos,v=e.vel;fireball(p,30,v,1.3);addBoom({x:p.x-7,y:p.y+4,z:p.z-13,vx:(v?.x||0)*.06,vz:(v?.z||0)*.10,R:15,life:7,heat:1.15,cool:.75,alb:.085,sig:.4,rise:5,roll:1.7,delay:.22});
    sparks.burst(p,420,75,2.6,.17,(v?.x||0)*.25,10,(v?.z||0)*.25);for(let i=0;i<16;i++){const a=Math.random()*6.28,s=25+Math.random()*40;puffs.add(p.x,p.y,p.z,Math.cos(a)*s+(v?.x||0)*.12,10+Math.random()*30,Math.sin(a)*s+(v?.z||0)*.12,1.5,6,2.6+Math.random()*2,2,.11,.10,.095,1)}
    light(p,HOT,40000,420,.4);light(p,ORG,14000,300,4);
    const f=mkFire(null,p.x,p.y,p.z,11,true,null);f.born=ctx.time;f.w=1;f.off=false;f.keep=true;fires.push(f)});
  events.on('collapse',e=>{const p=e.pos,S=clamp(e.size||e.w||34,12,90);for(let i=0;i<4;i++){const a=i*1.7+Math.random(),r=S*(.25+.35*Math.random());addBoom({x:p.x+Math.cos(a)*r,y:Math.max(4,S*.18)+i*S*.07,z:p.z+Math.sin(a)*r,vx:Math.cos(a)*7,vz:Math.sin(a)*7,R:S*(.75+.3*Math.random()),life:9+i*1.5,alb:.36,sig:5/S,rise:1.3,sq:.62,roll:2.4,grow:.7,delay:i*.18})}
    addBoom({type:3,x:p.x,y:3,z:p.z,R:S*2.6,r1:S*.3,life:6,alb:.36,sig:3/S,grow:.5})});

  function chunkBank(c){if(c.id%2||!ctx.world)return;const r=rng(hash(91,c.id)),x=ctx.world.course?.(c.s0+100).x??0;banks.push({chunk:c,x:x+r.range(-34,34),y:r.range(7,16),z:-r.range(20,180),rx:r.range(55,95),ry:r.range(9,20),rz:r.range(70,130),sig:r.range(.006,.015),seed:r(),wz:0,d:0})}

  function gather(dt){
    camera.updateMatrixWorld();camera.getWorldDirection(fwd);const cx=camera.matrixWorld.elements[12],cy=camera.matrixWorld.elements[13],cz=camera.matrixWorld.elements[14],now=ctx.time;
    order.length=0;near.length=0;
    for(let i=fires.length-1;i>=0;i--){const f=fires[i];let x=f.x,y=f.y,zz=f.z;
      if(f.dead){f.fade-=dt*.7;if(f.fade<=0){fires[i]=fires[fires.length-1];fires.pop();continue}}
      if(f.chunk){const p=f.chunk.group.position;x+=p.x;y+=p.y;zz+=p.z}else if(f.parent){f.parent.updateWorldMatrix(true,false);V3.set(x,y,zz).applyMatrix4(f.parent.matrixWorld);x=V3.x;y=V3.y;zz=V3.z}
      f.wx=x;f.wy=y;f.wz=zz;const dx=x-cx,dy=y-cy,dz=zz-cz,d=f.d=Math.sqrt(dx*dx+dy*dy+dz*dz)+.01,al=dx*fwd.x+dz*fwd.z+dy*fwd.y;f.al=al;
      if(al>-f.size*3)near.push(f);
      if(f.smoke&&f.size>=3){f.off=al<-70||(al>0&&al<d*.25&&d>260);f.score=f.off?0:(f.keep?4:1)*(f.size+3)/(d+120);if(f.off)f.w=0;else order.push(f)}}
    // flames: nearest first
    near.sort(byNear);const nf=Math.min(flames.MAX,near.length);
    for(let i=0;i<nf;i++){const f=near[nf-1-i],a=flames.A.array,b=flames.B.array,j=i*4,sz=f.size*(f.born>=0?clamp((now-f.born)*.9,0,1):1);a[j]=f.wx;a[j+1]=f.wy;a[j+2]=f.wz;a[j+3]=Math.max(.05,sz);b[j]=f.seed;b[j+1]=f.fade}
    flames.set(nf);
    for(let i=0;i<embers.NF;i++){const f=near[i],o=embers.uF.value[i];if(f&&f.d<260)o.set(f.wx,f.wy+f.size*.6,f.wz,f.size);else o.w=0}
    // volumes: explosions first, then two haze banks, then as many plumes as fit
    let n=0;const NV=vol.N,V=vol.V;
    for(const b of boom){if(!b.on||n>=NV-2)continue;const t=b.age-b.delay;if(t<0)continue;const x=b.x+b.vx*ease(t*1.2)/1.2,zz=b.z+b.vz*ease(t*1.2)/1.2+0;if((x-cx)*fwd.x+(b.y-cy)*fwd.y+(zz-cz)*fwd.z<-b.R*2)continue;
      const k=t/b.life,j=n*4;n++;
      if(b.type===3){const g=b.grow??1.5;V[j].set(x,b.y,zz,3);V[j+1].set(b.R*(.2+.8*ease(t*g)),b.r1*(.6+t*.5),0,b.sig*(1-k));V[j+2].set(0,0,b.seed,0);V[j+3].set(t*.1,0,b.alb,-.25+k*k*1.1)}
      else{const g=b.grow??4.6,R=b.R*(.30+.70*ease(t*g))*(1+t*.10);V[j].set(x,b.y+b.vy*ease(t)+b.rise*t,zz,1);V[j+1].set(R,b.sq,b.roll*ease(t*1.1),b.sig);V[j+2].set(0,0,b.seed,0);V[j+3].set(t*.05,b.heat*(.62+.38*Math.exp(-t*14))*Math.exp(-t*b.cool),b.alb*(1+k*.5),(b.heat?-.16:.10)+Math.pow(k,1.6)*1.35)}}
    let b0=null,b1=null;for(const b of banks){b.wz=b.z+b.chunk.group.position.z;const dz=cz-b.wz;b.d=dz>-b.rz&&dz<900?Math.abs(dz):1e9;if(b.d<1e9){if(!b0||b.d<b0.d){b1=b0;b0=b}else if(!b1||b.d<b1.d)b1=b}}
    for(const b of[b0,b1])if(b&&n<NV-3){const j=n*4,e=clamp((900-b.d)/300,0,1);n++;V[j].set(b.x,b.y,b.wz,2);V[j+1].set(b.rx,b.ry,b.rz,b.sig*e*.65);V[j+2].set(0,0,b.seed,0);V[j+3].set(0,0,.5,.05)}
    order.sort(byScore);const room=NV-n,want=Math.max(1,room-2),W=U.uWind.value;
    for(let i=0;i<order.length;i++){const f=order[i],tgt=i<want?1:0;f.w=snap?tgt:clamp(f.w+(tgt>f.w?dt*1.4:-dt*2.2),0,1);f.rank=i}
    let used=0;for(let i=0;i<order.length&&used<room;i++){const f=order[i];if(f.w<=.01)continue;const j=n*4;n++;used++;
      const age=f.born>=0?now-f.born:1e3,r0=Math.max(2.6,f.size*.58)*(f.keep?clamp(.4+age*.4,0,1):1),H=Math.min(clamp(110+f.size*26,150,460),12+age*(17-Math.min(9,age*.35))),gr=.165;
      V[j].set(f.wx,f.wy+f.size*.75,f.wz,.4*(1-Math.min(1,f.w*f.fade*1.5)));V[j+1].set(r0,gr,H,.95/Math.pow(r0,.45));V[j+2].set(W.x*.085+(f.seed-.5)*.12,W.z*.085+(f.seed*7%1-.5)*.12,f.seed,2.4);V[j+3].set(now*.40+f.seed*9,0,.065+.040*(f.seed*13%1),.06+(1-f.w*f.fade)*.9)}
    vu.uN.value=n;snap=false}

  return{_vu:vu,_vol:vol,envTexture:()=>sky.env,skyColors:sky.colors,noise3D:noise,skyMap:sky.sky,stats:()=>({volumes:vu.uN.value,maxVolumes:vol.N,steps:vu.uSteps.value,flames:flames.mesh.geometry.instanceCount,fires:fires.length}),
    addFire({parent=null,x=0,y=0,z=0,size=6,smoke=false}){const f=mkFire(parent,x,y,z,size,smoke,null);f.fade=1;fires.push(f);return{remove(){f.dead=true}}},
    trail:o=>ribbons.trail(o),
    onChunkAdd(c){for(const f of c.fires||[])fires.push(mkFire(null,f.x,f.y,f.z,f.size||6,!!f.smoke,c));chunkBank(c)},
    onChunkRemove(c){for(let i=fires.length-1;i>=0;i--)if(fires[i].chunk===c){fires[i]=fires[fires.length-1];fires.pop()}for(let i=banks.length-1;i>=0;i--)if(banks[i].chunk===c)banks.splice(i,1)},
    reset(){for(let i=fires.length-1;i>=0;i--)if(fires[i].keep){fires[i]=fires[fires.length-1];fires.pop()}for(const b of boom)b.on=false;puffs.clear();sparks.clear();ribbons.clear();vol.reset();snap=true;lastT[0]=NaN;vel.set(0,0,0)},
    shift(d){for(const f of fires)if(!f.chunk&&!f.parent)f.z+=d;for(const b of boom)b.z+=d;puffs.shift(d);sparks.shift(d);ribbons.shift(d)},
    update(dt){for(const b of boom)if(b.on&&(b.age+=dt)>b.life+b.delay)b.on=false;
      puffs.update();sparks.update();ribbons.update();
      const p=camera.position,zt=p.z-ctx.shiftZ;if(dt>0){if(lastT[0]===lastT[0]){vel.set(p.x-lastT[0],p.y-lastT[1],zt-lastT[2]).multiplyScalar(1/dt);if(vel.length()>700)vel.set(0,0,0)}lastT[0]=p.x;lastT[1]=p.y;lastT[2]=zt}
      const T=embers.uT.value;T.set(p.x%110,p.y%76,zt%150);
      gather(dt)},
    composite(src,dst){const r=renderer,ac=r.autoClear;r.autoClear=false;camera.updateMatrixWorld();vol.setCamera(camera);vol.render(src,dst,camera);
      const s=vol.smoke();cu.uDepth.value=src.depthTexture;cu.uSA.value=s.textures[0];cu.uSB.value=s.textures[1];cu.uFull.value.set(src.width,src.height);r.setRenderTarget(dst);r.render(fx,camera);r.autoClear=ac;return dst}};
}
