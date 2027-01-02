// Smoke, fire, explosions, dust, embers, sparks, trails. See CONTRACT.md. The pictures come from a real fluid simulation (bake/).
import * as THREE from 'three';
import {rng,hash,clamp,damp} from '../core/rng.js';
import {loadSheets} from './assets.js';
import {createPlumes,plumePoint,plumeBend,plumeEye} from './plumes.js';
import {createCards,PUFF,BLAST,FLAME} from './cards.js';
import {createRibbons,createSparks,createEmbers} from './lines.js';
const ease=t=>1-Math.exp(-t),ss=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
// albedo rgb, opacity, height factor, spread, glow
const KIND={oil:{c:[.052,.048,.045],k:5,H:1.25,s:1,g:2},building:{c:[.135,.118,.100],k:2.6,H:.85,s:.95,g:1.5},grey:{c:[.27,.262,.25],k:1.0,H:.55,s:.9,g:0},steam:{c:[.62,.63,.64],k:.62,H:.30,s:1.05,g:0}};
// The skyline: fires that burn for the whole game, wherever you are. Absolute X, Z, source radius, height, kind
const BIG=[[-380,-420,21,1250,'oil'],[760,-1000,17,760,'building'],[1750,420,26,1500,'oil'],[-1650,700,13,520,'building'],[-2900,-1500,22,980,'building'],[2700,-3400,20,1150,'oil'],[-700,-3600,14,430,'grey'],[-4300,1900,20,560,'steam'],[4700,-900,24,1300,'oil']];
export function createSmoke(ctx){
  const {renderer,camera,events,q}=ctx,U=ctx.uniforms,low=!q.detail,V=(x=0,y=0,z=0)=>({value:new THREE.Vector3(x,y,z)});
  const sheets=loadSheets(renderer),hz=ctx.atmos?.haze||{glsl:'vec3 applyHaze(vec3 c,vec3 a,vec3 b,float t){return c;}',uniforms:{}};
  const cu={...hz.uniforms,uTime:U.uTime,uRain:U.uRain,uSunDir:U.uSunDir,uCam:V(),uSunL:V(),uSkyT:V(),uSkyS:V(),uSkyB:V(),uFlashC:V(),uWindS:V(5,.6,1.5),uDepth:{value:null},uNF:{value:new THREE.Vector2(.5,9000)},uFull:{value:new THREE.Vector2(1,1)},uVel:V(),uShut:{value:1/75},uFar:{value:new THREE.Vector2(q.viewDist*.40,.30)}};
  Object.defineProperty(cu,'__haze',{value:hz.glsl,enumerable:false});
  const NP=low?16:q.detail===1?18:26,plumes=createPlumes(ctx,cu,sheets,NP),cards=createCards(ctx,cu,sheets,low?130:q.detail===1?180:260),ribbons=createRibbons(ctx,cu,sheets),sparks=createSparks(ctx,cu),embers=createEmbers(ctx,cu);
  const fx=new THREE.Scene();fx.matrixWorldAutoUpdate=false;fx.add(plumes.mesh,cards.mesh,ribbons.mesh,embers.mesh,sparks.mesh);
  // Smoke is soft and covers the picture many times over: on phones plumes and billows are drawn into a smaller layer (q.smoke), which the atmosphere pass lays over the scene
  // along the edges of the depth picture. Thin things (trails, embers, sparks) stay at full size.
  const S=q.smoke&&q.smoke<1?q.smoke:0,layer=S?new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,depthBuffer:false}):null,soft=new THREE.Scene(),clr=new THREE.Color();soft.matrixWorldAutoUpdate=false;if(S)soft.add(plumes.mesh,cards.mesh);
  let warm=false,warmL=false;
  // ----- things that burn or smoke -----
  const fires=[],booms=[],puffs=[];const MB=low?12:22,MP=low?48:90;
  for(let i=0;i<MB;i++)booms.push({on:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,R:1,age:0,life:1,rot:0,mir:1,heat:1,delay:0,seed:0});
  for(let i=0;i<MP;i++)puffs.push({on:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,r0:1,r1:1,age:0,life:1,r:.3,g:.3,b:.3,k:1,rise:0,rot:0,dr:0,drag:2,f0:0});
  let fid=0;
  function mkFire(o){const s=o.seed??((Math.abs(o.x*.137+o.y*.071+o.z*.053+o.size*.31)*7.13)%1),kind=o.kind&&KIND[o.kind]?o.kind:o.size>=9&&s>.55?'oil':s<.2?'grey':'building',K=KIND[kind],v=k=>(s*k*7.31+k)%1;
    const f={x:0,y:0,z:0,size:0,X:0,Z:0,TX:0,TZ:0,TY:0,set:false,keep:false,off:false,tm:0,tmax:0,H:0,r0:0,smoke:true,id:fid++,ball:null,fresh:false,loose:true,parent:null,tile:null,big:false,flame:kind!=='grey'&&kind!=='steam',seed:s,kind,K,w:0,d:0,score:0,wx:0,wy:0,wz:0,born:-1e4,fade:1,dead:false,
      p:{x:0,y:0,z:0,H:0,r0:0,w:0,spread:K.s*(.62+.5*v(3.7)),seed:s,ws:.62+.72*v(7.3),veer:(v(11.9)-.5)*.6,pulse:.5+.9*v(17.3),bend:.72+.16*v(23.9)},vw:.72+.6*v(29.7),k:K.k*(.62+.8*v(31.3)),tint:.8+.5*v(37.1)};Object.assign(f,o);f.r0=Math.max(1.6,o.size*(kind==='steam'?.9:.60));f.H=clamp((120+o.size*34)*K.H,45,900)*(.55+.9*v(13.1));f.smoke=o.smoke!==false;return f} // all fires have the same fields: engines are quicker with that
  const big=[];for(const[X,Z,r,H,kind]of BIG){const f=mkFire({X,Z,x:0,y:0,z:0,TX:X,TZ:Z,TY:6,size:r*.9,smoke:true,kind,seed:(big.length*.381966+.13)%1});f.big=true;f.r0=r;f.H=H;f.y=6;f.set=false;big.push(f);fires.push(f)}
  function anchorBig(){const o={};for(const f of big){if(f.set)continue;const X0=f.X,Z0=f.Z;for(let k=0;k<40;k++){const a=k*2.4,r=k*22,X=X0+Math.cos(a)*r,Z=Z0+Math.sin(a)*r;let g=null;try{g=ctx.world?.ground?.(X,Z,o)}catch{}if(!g){break}if(!/water|sea|river|runway/.test(g.kind||'')){f.X=f.TX=X;f.Z=f.TZ=Z;f.y=f.TY=(g.y||0)+4;break}}}}
  function roof(b){const t=b.tiers;let y=0,o=t[0];for(const a of t)if(a.y1>y){y=a.y1;o=a}if(b.ruin&&b.ruin.y<y)y=b.ruin.y;return{y,ox:o?.ox||0,oz:o?.oz||0}}
  function snapBig(t){for(const f of big){if(f.set||Math.abs(f.X-t.X)>200||Math.abs(f.Z-t.Z)>200||!t.buildings?.length)continue;let m=1e9,B=null;for(const b of t.buildings){const d=Math.hypot(t.X+b.x-f.X,t.Z+b.z-f.Z)-(b.damage||0)*60;if(d<m){m=d;B=b}}if(B&&m<170){const r=roof(B);f.TX=t.X+B.x+r.ox;f.TZ=t.Z+B.z+r.oz;f.TY=r.y+1;f.set=true}}}

  function boom(o){let b=booms.find(x=>!x.on);if(!b){b=booms[0];for(const x of booms)if(x.age/x.life>b.age/b.life)b=x}b.on=true;b.age=0;b.vx=b.vy=b.vz=0;b.heat=1;b.delay=0;b.seed=Math.random();b.rot=(Math.random()-.5)*.9;b.mir=Math.random()<.5?-1:1;Object.assign(b,o);return b}
  let ph=0;function puff(o){const b=puffs[ph];ph=(ph+1)%MP;b.on=true;b.age=0;b.vx=b.vy=b.vz=0;b.rise=0;b.k=1;b.drag=2.2;b.f0=Math.random()*5;b.rot=Math.random()*6.28;b.dr=(Math.random()-.5)*.35;Object.assign(b,o);return b}
  const tmp=new THREE.Vector3(),tv=new THREE.Vector3(),HOT=new THREE.Color(1,.62,.28),ORG=new THREE.Color(1,.42,.12);
  const light=(p,color,intensity,radius,life)=>{try{ctx.buildings?.addLight?.({pos:tmp.copy(p).clone(),color,intensity,radius,life})}catch{}};
  const streaks=[];for(let i=0;i<10;i++)streaks.push({on:false,p:new THREE.Vector3(),v:new THREE.Vector3(),t:0,life:1,tr:null});
  function streak(p,sp,w,life,bv){const s=streaks.find(x=>!x.on);if(!s)return;s.on=true;s.t=0;s.life=life;s.p.copy(p);const a=Math.random()*6.283,u=.15+Math.random()*.85,r=Math.sqrt(1-u*u);s.v.set(Math.cos(a)*r*sp+(bv?.x||0)*.2,u*sp,Math.sin(a)*r*sp+(bv?.z||0)*.2);s.tr=ribbons.trail({color:0x857b72,width:w,life:2.6,expand:1})}
  // One hot core and smaller bursts thrown out of it, each a moment later: the outline is torn, not a ball. What is left is black smoke that hangs in the air.
  function fireball(p,R,v,k=1){const vx=(v?.x||0)*.10,vz=(v?.z||0)*.10,s=Math.sqrt(R/10),N=R<6?1:low?3:R>16?6:4,a0=Math.random()*6.28;
    boom({x:p.x,y:p.y,z:p.z,vx,vz,vy:2,R:R*1.2,life:3.3*s*k+.7});
    for(let i=1;i<=N;i++){const a=a0+i*2.4,u=.15+.85*Math.random(),h=(Math.random()-.25)*.8,d=R*(.55+.5*u);boom({x:p.x+Math.cos(a)*d,y:p.y+h*d,z:p.z+Math.sin(a)*d,vx:vx*1.3+Math.cos(a)*R*.42,vy:3+h*R*.45,vz:vz*1.3+Math.sin(a)*R*.42,R:R*(.42+.42*(1-u)),life:(2.0+1.2*Math.random())*s*k+.5,delay:.02+.05*i,heat:.8+.3*Math.random()})}
    if(R>=6&&p.y>R*1.8)for(let i=0;i<(low?2:4);i++){const a=a0+i*1.9;puff({x:p.x+Math.cos(a)*R*.4,y:p.y+(Math.random()-.3)*R*.5,z:p.z+Math.sin(a)*R*.4,vx:vx+Math.cos(a)*R*.5,vy:1,vz:vz+Math.sin(a)*R*.5,r0:R*.16,r1:R*(1.3+.5*Math.random()),life:6+3*Math.random(),r:.075,g:.068,b:.062,k:.75,rise:1.2,drag:1.4})}
    if(p.y<R*1.8)for(let i=0;i<(low?6:10);i++){const a=i/10*6.283*(low?1.66:1)+Math.random()*.4,sp=R*(1.9+Math.random());puff({x:p.x+Math.cos(a)*R*.4,y:Math.max(1.5,p.y*.15),z:p.z+Math.sin(a)*R*.4,vx:Math.cos(a)*sp,vz:Math.sin(a)*sp,r0:R*.3,r1:R*.85,life:3.2+Math.random(),r:.40,g:.37,b:.33,k:.6,rise:.6})}}
  events.on('explosion',e=>{const R=clamp(e.size||10,1,60),p=e.pos;if(R<3.2){puff({x:p.x,y:p.y,z:p.z,r0:R*.5,r1:R*1.9,life:1.5,r:.2,g:.19,b:.18,rise:2});sparks.burst(p,24,26,.7,.03);return}
    fireball(p,R,e.vel);sparks.burst(p,170,24+R*3.2,1.4+R*.03,.028+R*.0011,(e.vel?.x||0)*.3,(e.vel?.y||0)*.2,(e.vel?.z||0)*.3);const n=low?3:5;for(let i=0;i<n;i++)streak(p,22+R*1.6+Math.random()*16,.5+R*.045,1.1+Math.random()*.7,e.vel);
    light(p,HOT,60*R*R,R*14,.28);light(p,ORG,16*R*R,R*11,1.3)});
  events.on('impact',e=>{const p=e.pos,n=e.normal||tv.set(0,1,0),k=e.kind||'',s=clamp(e.size||1,.3,8),metal=/metal|jet|vehicle|target|hostile|drone/.test(k),glass=/glass/.test(k),c=metal?[.20,.19,.18]:glass?[.44,.47,.5]:/brick/.test(k)?[.40,.30,.25]:/water/.test(k)?[.62,.66,.7]:[.42,.39,.35];
    puff({x:p.x+n.x*s*.4,y:p.y+n.y*s*.4,z:p.z+n.z*s*.4,vx:n.x*8*s,vy:n.y*8*s+1,vz:n.z*8*s,r0:.35*s,r1:(metal?1.4:2.6)*s,life:metal?.8:1.8,r:c[0],g:c[1],b:c[2],k:metal?.5:.65,rise:.3,drag:3.5});
    if(!/water/.test(k))sparks.burst(p,metal?24:glass?5:9,metal?36:20,metal?.5:.3,.014,0,0,0,n.x*.8,n.y*.8,n.z*.8)});
  events.on('scrape',e=>{if(!e.pos)return;const n=e.normal||tv.set(0,1,0),v=ctx.jet?.state.velocity;sparks.burst(e.pos,18,15,.6,.016,(v?.x||0)*.6,(v?.y||0)*.6,(v?.z||0)*.6,n.x*.6,n.y*.6,n.z*.6)});
  events.on('touchdown',()=>{const s=ctx.jet?.state;if(!s)return;const w=ctx.weather.wet;for(let i=0;i<4;i++)puff({x:s.position.x+(i%2?2:-2),y:.8,z:s.position.z+(Math.random()-.5)*4,vx:s.velocity.x*.12,vz:s.velocity.z*.12,vy:1.5,r0:.6,r1:3.2,life:1.6+Math.random(),r:.62,g:.62,b:.62,k:.35+.2*w,rise:.8})});
  events.on('crash',e=>{const p=e.pos,v=e.vel;fireball(p,30,v,1.25);sparks.burst(p,420,80,2.4,.055,(v?.x||0)*.25,10,(v?.z||0)*.25);for(let i=0;i<(low?5:9);i++)streak(p,45+Math.random()*45,1.6+Math.random()*1.6,1.6+Math.random()*1.4,v);
    light(p,HOT,40000,420,.4);light(p,ORG,14000,300,4);const f=mkFire({x:p.x,y:Math.max(1,p.y-2),z:p.z,size:12,smoke:true,kind:'oil'});f.born=ctx.time+.5;f.keep=true;f.w=1;fires.push(f)});
  events.on('collapse',e=>{const p=e.pos,S=clamp(e.size||e.w||34,12,90),n=low?9:16;for(let i=0;i<n;i++){const a=i*2.4,r=S*.6*Math.sqrt(i/n),sp=S*(.25+.5*Math.random());puff({x:p.x+Math.cos(a)*r,y:Math.max(3,S*.12)+S*.5*Math.random()*(1-i/n),z:p.z+Math.sin(a)*r,vx:Math.cos(a)*sp,vy:S*.06,vz:Math.sin(a)*sp,r0:S*.28,r1:S*(.7+.4*Math.random()),life:7+Math.random()*4,r:.43,g:.40,b:.36,k:1,rise:1.1,drag:.9})}});

  // ----- per frame -----
  // flames are drawn after all plumes: those behind a plume are dimmed by hand. Eight balls per plume stand for its smoke.
  const NB=8,ball=new Float32Array(NP*NB*5);let nb=0;
  // The path of a plume barely changes from frame to frame: far ones are worked out again every third frame, in turn, relative to their fire.
  let turn=0;const later=(f,n)=>!snap&&(turn+f.id)%n!==0;
  function cover(f,now){let c=f.ball;if(!c)c=f.ball=new Float32Array(NB*5);if(!f.fresh||!later(f,3)){f.fresh=true;for(let i=0;i<NB;i++){const u=(i+.6)/NB;plumePoint(pt,f.p,f.tm*Math.pow(u,2.1),wind);const o=i*5;c[o]=pt.x-f.wx;c[o+1]=pt.y-f.wy;c[o+2]=pt.z-f.wz;c[o+3]=pt.R;c[o+4]=1-Math.exp(-2.6*f.k*Math.pow(f.r0/pt.R,.75)*(1-ss(.42,1,u)))}}
    const w=f.w*f.fade;for(let i=0;i<NB;i++){const o=i*5,q=nb*5;ball[q]=c[o]+f.wx;ball[q+1]=c[o+1]+f.wy;ball[q+2]=c[o+2]+f.wz;ball[q+3]=c[o+3];ball[q+4]=c[o+4]*w;nb++}}
  function seen(x,y,z,cx,cy,cz){let dx=x-cx,dy=y-cy,dz=z-cz,d=Math.sqrt(dx*dx+dy*dy+dz*dz)+.01,T=1;dx/=d;dy/=d;dz/=d;for(let i=0;i<nb;i++){const o=i*5,X=ball[o]-cx,Y=ball[o+1]-cy,Z=ball[o+2]-cz,R=ball[o+3],a=X*dx+Y*dy+Z*dz;if(a<0||a>d-R*.9)continue;const q=X*X+Y*Y+Z*Z-a*a;if(q<R*R*1.2)T=Math.min(T,1-ball[o+4]*(1-ss(.6,1.08,Math.sqrt(q)/R)))}return T}
  const near=[],order=[],fwd=new THREE.Vector3(),pt={tau:0,x:0,y:0,z:0,R:0,w:0,d:0,sp:1,tx:0,ty:1,tz:0,sx:0,sy:0,sz:0},byScore=(a,b)=>b.score-a.score,byNear=(a,b)=>a.d/a.size-b.d/b.size,byFar=(a,b)=>b.d-a.d,sel=[];
  let snap=true,last=[NaN,0,0],windInit=false;const vel=cu.uVel.value,wind=cu.uWindS.value;
  function lighting(){const w=ctx.weather,s=ctx.atmos?.skyColors,c=U.uSunColor.value;cu.uSunL.value.set(c.r,c.g,c.b).multiplyScalar(w.sunI*2.6*(1-.4*w.rain));
    const z=s?.zenith,h=s?.horizon,g=s?.ground;if(z){cu.uSkyT.value.set(z.r*.7+h.r*.3,z.g*.7+h.g*.3,z.b*.7+h.b*.3).multiplyScalar(2.1);cu.uSkyS.value.set(h.r,h.g,h.b).multiplyScalar(1.15);cu.uSkyB.value.set(g?.r??.05,g?.g??.05,g?.b??.05).multiplyScalar(1.2)}
    cu.uFlashC.value.set(.62,.72,1).multiplyScalar(w.flash*1.4)}
  const cv=cards.V,flame=(x,y,z,size,frame,aspect,heat,al)=>{cv[0]=x;cv[1]=y;cv[2]=z;cv[3]=size;cv[4]=0;cv[5]=frame;cv[6]=FLAME;cv[7]=aspect;cv[8]=cv[9]=cv[10]=cv[11]=1;cv[12]=heat;cv[13]=al;cv[14]=.3;cv[15]=0;cards.addV()};
  function gather(dt){
    camera.updateMatrixWorld();const e=camera.matrixWorld.elements,cx=e[12],cy=e[13],cz=e[14],now=ctx.time,rain=ctx.weather.rain;fwd.set(-e[8],-e[9],-e[10]);cu.uCam.value.set(cx,cy,cz);plumeEye(cx,cy,cz,now);
    turn++;near.length=order.length=sel.length=0;cards.begin(cu.uCam.value,fwd);
    for(let i=fires.length-1;i>=0;i--){const f=fires[i];let x=f.x,y=f.y,z=f.z;
      if(f.dead&&(f.fade-=dt*.5)<=0){fires[i]=fires[fires.length-1];fires.pop();continue}
      if(f.big){if(f.set&&dt>0){const k=Math.min(1,dt*14/(Math.hypot(f.TX-f.X,f.TZ-f.Z)+.01));f.X+=(f.TX-f.X)*k;f.Z+=(f.TZ-f.Z)*k;f.y=damp(f.y,f.TY,.4,dt)}x=ctx.sceneX(f.X);z=ctx.sceneZ(f.Z)}
      else if(f.tile){const p=f.tile.group.position;x+=p.x;z+=p.z}else if(f.parent){f.parent.updateWorldMatrix(true,false);tmp.set(x,y,z).applyMatrix4(f.parent.matrixWorld);x=tmp.x;y=tmp.y;z=tmp.z}
      f.wx=x;f.wy=y;f.wz=z;const dx=x-cx,dy=y-cy,dz=z-cz,d=f.d=Math.sqrt(dx*dx+dy*dy+dz*dz)+.01,al=dx*fwd.x+dy*fwd.y+dz*fwd.z;
      if(d<2600&&al>-f.size*4&&(f.flame||f.kind==='grey'))near.push(f);
      if(f.smoke){const reach=f.H*1.6;f.off=al<-reach||(d>reach*1.5&&al<d*.2);if(f.off)f.fresh=false;f.score=(f.big?3:f.keep?6:1)*(f.H+60)/(d+160);if(f.off)f.w=0;else order.push(f)}}
    // plumes: the most prominent ones, fading in and out by rank
    order.sort(byScore);const want=NP-2;for(let i=0;i<order.length;i++){const f=order[i],t=i<want?1:0;f.w=snap?t:clamp(f.w+(t>f.w?dt*.7:-dt*.9),0,1);if(f.w>.01&&sel.length<NP)sel.push(f)}
    sel.sort(byFar);const A=plumes.at;let n=0;nb=0;
    for(const f of sel){const K=f.K,p=f.p,j=n*4;n++;p.x=f.wx;p.y=f.wy+f.size*(f.flame?.35:.1);p.z=f.wz;p.H=f.H*(1-.18*rain);p.r0=f.r0;p.w=(5.5+Math.sqrt(f.r0)*2.1)*(.75+.25*K.H)*f.vw;
      const age=now-f.born,tm=clamp(p.H/p.w*3.1,18,420);A.iA.array[j]=p.x;A.iA.array[j+1]=p.y;A.iA.array[j+2]=p.z;A.iA.array[j+3]=p.r0;
      A.iB.array[j]=p.H;A.iB.array[j+1]=p.seed;A.iB.array[j+2]=f.w*f.fade;A.iB.array[j+3]=tm;const c=K.c,m=f.tint;A.iC.array[j]=c[0]*m;A.iC.array[j+1]=c[1]*m;A.iC.array[j+2]=c[2]*m;A.iC.array[j+3]=f.k*(1-.25*rain);A.iE.array[j]=p.ws;A.iE.array[j+1]=p.veer;A.iE.array[j+2]=p.pulse;A.iE.array[j+3]=p.bend;
      A.iD.array[j]=K.g*(.8+.25*Math.sin(now*7+p.seed*40)+.15*Math.sin(now*17+p.seed*70));A.iD.array[j+1]=Math.min(age,1e4);A.iD.array[j+2]=p.w;A.iD.array[j+3]=p.spread;
      f.tmax=tm;f.tm=Math.min(age,tm);cover(f,now)}
    plumes.set(n);
    // flames
    near.sort(byNear);const nf=Math.min(near.length,low?34:70);
    for(let i=0;i<nf;i++){const f=near[i];if(!f.flame)continue;const vis=seen(f.wx,f.wy+f.size,f.wz,cx,cy,cz);if(vis<.03)continue;const s=f.size*clamp((now-f.born)*.8,.05,1)*f.fade,rate=16/(1.9*Math.sqrt(s)),L=sheets.meta.flame.frames,wet=1-.12*rain;
      flame(f.wx,f.wy+s*.95,f.wz,s*.78,(now*rate+f.seed*L)%L,1.75*(f.seed<.5?-1:1),wet,vis);
      if(f.d<420&&f.size>3){const h=f.seed*6.28;flame(f.wx+Math.cos(h)*s*.42,f.wy+s*.62,f.wz+Math.sin(h)*s*.42,s*.52,(now*rate*1.25+f.seed*L*3.7)%L,1.75*(f.seed<.5?1:-1),.95*wet,.9*vis);if(!low)flame(f.wx-Math.cos(h)*s*.5,f.wy+s*.5,f.wz-Math.sin(h)*s*.4,s*.40,(now*rate*1.45+f.seed*L*5.3)%L,1.75,.93*wet,.9*vis)}}
    let em=0;for(let i=0;i<embers.NF;i++){const f=near[i],o=embers.uF.value[i];if(f&&f.d<240&&f.flame)o.set(f.wx,f.wy+f.size*.6,f.wz,f.size);else o.w=0}for(const f of near)em+=f.size*f.size/(f.d*f.d+400);embers.uDens.value=clamp(em*1.6,0,.75)*(1-.6*rain);
    // fireballs: fast bloom, then the simulated frames play and slow down
    const F=sheets.meta.blast.frames;for(const b of booms){if(!b.on)continue;b.age+=dt;const t=b.age-b.delay;if(t<0)continue;if(t>b.life){b.on=false;continue}
      const k=t/b.life,s=Math.sqrt(b.R/15),g=.34+.66*ease(t*6/s);const R=b.R*g*(1+t*.07/s),mv=ease(t*1.4)/1.4;
      cards.add(b.x+b.vx*mv+wind.x*t*.5,b.y+b.vy*mv+t*1.6*s,b.z+b.vz*mv+wind.z*t*.5,R,b.rot,Math.min(F-1.001,(F-1)*Math.pow(k,.56)),BLAST,b.mir,.060,.053,.048,1.9*(1-k*.6),b.heat*(1.08-.42*ss(0,.55,t)-.30*ss(.5,1.5,t)-.22*ss(1.2,2.6,t))*(1+.9*Math.exp(-t*11)),ss(1,.62,k),.35)}
    for(const b of puffs){if(!b.on)continue;b.age+=dt;if(b.age>b.life){b.on=false;continue}const t=b.age,k=t/b.life,m=ease(t*b.drag)/b.drag,R=b.r0+(b.r1-b.r0)*ease(t*2.4)*(1+.25*k);
      cards.add(b.x+b.vx*m+wind.x*t*.45,b.y+b.vy*m+b.rise*t,b.z+b.vz*m+wind.z*t*.45,R,b.rot+b.dr*t,Math.min(14.99,b.f0+k*9.9),PUFF,1,b.r,b.g,b.b,b.k*(1-k*.7),0,ss(1,.35,k)*ss(0,.04,k+.02),.5)}
    for(let i=sel.length-1;i>=0;i--)chain(sel[i]);
    cards.end();snap=false}
  // A flat ribbon fails in two places: close by, and where the plume points at the viewer. There it dissolves into loose billows
  // that ride the same path; they are there before the ribbon has gone, so the smoke never turns to glass in between. Billows are tied to emission times; their spacing doubles octave by octave:
  // every second billow (odd kk) fades out, the others belong to the next octave and stay, so nothing pops and none is drawn twice.
  // They fade by density, not by opacity: a billow that comes or goes erodes from its edges instead of turning into a pale disc.
  const NC=low?18:44,part=(h,e)=>(Math.imul(h,e*2654435761|1)>>>0)/4294967296;
  const blend=(o,p,turn)=>{const e=cu.uCam.value,x=e.x-o.x,y=e.y-o.y,z=e.z-o.z,d=o.d=Math.sqrt(x*x+y*y+z*z)+.01,c=Math.abs(x*o.tx+y*o.ty+z*o.tz)/d,sl=Math.sqrt(Math.max(0,1-c*c)),k=ss(1.7,2.5,d/o.R)*ss(.44,.62,sl);return k>0&&turn?1-k*(1-ss(1,1.8,plumeBend(o,p,wind))):1-k};
  function chain(f){const p=f.p,age=f.tm,now=ctx.time,e=cu.uCam.value,cx=e.x,cy=e.y,cz=e.z;
    if(!f.loose&&later(f,f.d<900?2:3))return; // had no loose billows at the last look, and they start from nothing
    let any=false,ins=0;const N=f.d<900?28:8;for(let i=0;i<N;i++){const t=age*Math.pow((i+.5)/N,2);plumePoint(pt,p,t,wind);if(!any){if(blend(pt,p,i%3===1)>.02)any=true}else {const x=cx-pt.x,y=cy-pt.y,z=cz-pt.z;pt.d=Math.sqrt(x*x+y*y+z*z)+.01}
      if(pt.d<pt.R)ins=Math.max(ins,(1-ss(.45,.95,pt.d/pt.R))*(1-Math.exp(-2*f.k*Math.pow(p.r0/pt.R,.75)*(1-ss(.42,1,Math.pow(t/f.tmax,1/2.1))))))}f.loose=any;if(!any)return;
    const K=f.K,q=f.tint*.72,c=K.c;const murk=1-ss(.45,.85,ins);let m=0;
    for(let n=-2;n<9&&m<NC;n++){const step=Math.pow(2,n),k0=Math.floor(now/step),k1=k0&1?k0:k0-1;
      for(let j=0;j<26&&m<NC;j++){const kk=k1-2*j,t=now-kk*step;if(t<.3||t>age)continue;plumePoint(pt,p,t,wind);const o=Math.log2((low?1.25:.85)*pt.R/(pt.sp*step));if(o>1)break;const w=o<0?1:1-o;if(w<=.02)continue;
        const al=blend(pt,p,true);if(al<=.02)continue;const s=Math.pow(t/f.tmax,1/2.1),dil=f.k*Math.pow(p.r0/pt.R,.75)*(1-ss(.42,1,s));const vis=pt.d>pt.R*1.3?murk:1;if(dil*w*vis<.05)continue;
        const h=hash(kk,n,(p.seed*1e6)|0),a=part(h,3)*6.283,u=Math.sqrt(part(h,5))*pt.R*.34,R=pt.R*((low?1:.9)+.2*part(h,9)),g=ss(.15,.9,s)*.55;m++;
        cv[0]=pt.x+Math.cos(a)*u;cv[1]=pt.y+(part(h,7)-.5)*pt.R*.3;cv[2]=pt.z+Math.sin(a)*u;cv[3]=R;cv[4]=part(h,11)*6.283+t*.03*(part(h,13)-.5);cv[5]=4+part(h,15)*5+Math.min(6.9,t/(6.4*pt.R/pt.sp)*5);cv[6]=PUFF;cv[7]=part(h,17)<.5?-1:1;
        cv[8]=c[0]*q+Math.max(0,.15-c[0]*q)*g;cv[9]=c[1]*q+Math.max(0,.144-c[1]*q)*g;cv[10]=c[2]*q+Math.max(0,.137-c[2]*q)*g;cv[11]=dil*w*vis*1.3*ss(0,.5,al);cv[12]=0;cv[13]=f.w*f.fade*ss(0,.12,al);cv[14]=.45;cv[15]=K.g*Math.exp(-(pt.y-p.y)/(p.r0*2.1));cards.addV()}}
    // inside the plume: murk between the billows
    if(ins>.02){const D=p.r0*.9+4;cards.add(cx+fwd.x*D,cy+fwd.y*D,cz+fwd.z*D,D*1.9,now*.05,8+3*Math.sin(now*.4),PUFF,1,c[0]*q,c[1]*q,c[2]*q,1.6,0,Math.min(1,ins*1.1)*.96*f.w*f.fade,.6)}}
  return{sheets,cu,stats:()=>({fires:fires.length,plumes:plumes.mesh.geometry.instanceCount,cards:cards.count,ready:sheets.ready}),
    addFire({parent=null,x=0,y=0,z=0,size=6,smoke=false,kind}){const f=mkFire({x,y,z,size,smoke,kind});f.parent=parent;fires.push(f);return{remove(){f.dead=true}}},
    trail:o=>ribbons.trail(o),/** one loose billow: x y z, vx vy vz, r0 r1 (m), life, r g b, k density, rise, drag */puff,
    onTileAdd(t){snapBig(t);for(const o of t.fires||[]){const f=mkFire({x:o.x,y:o.y,z:o.z,size:o.size||6,smoke:o.smoke!==false,kind:o.kind});f.tile=t;fires.push(f);
        // rain on hot rubble: a wisp of steam beside some fires
        if(!low&&f.seed>.5&&f.seed<.72){const g=mkFire({x:o.x+(f.seed-.6)*60,y:o.y-1,z:o.z+(f.seed-.55)*50,size:Math.max(3,(o.size||6)*.5),smoke:true,kind:'steam'});g.tile=t;fires.push(g)}}},
    onTileRemove(t){for(let i=fires.length-1;i>=0;i--)if(fires[i].tile===t){fires[i]=fires[fires.length-1];fires.pop()}},
    reset(){for(let i=fires.length-1;i>=0;i--)if(fires[i].keep){fires[i]=fires[fires.length-1];fires.pop()}for(const b of booms)b.on=false;for(const b of puffs)b.on=false;for(const s of streaks)s.on=false;sparks.clear();ribbons.clear();snap=true;last[0]=NaN;vel.set(0,0,0);anchorBig()},
    shift(dx,dz){for(const f of fires)if(!f.tile&&!f.parent&&!f.big){f.x+=dx;f.z+=dz}for(const b of booms){b.x+=dx;b.z+=dz}for(const b of puffs){b.x+=dx;b.z+=dz}for(const s of streaks){s.p.x+=dx;s.p.z+=dz}ribbons.shift(dx,dz);sparks.shift(dx,dz)},
    update(dt){const W=U.uWind.value;if(!windInit||snap){wind.copy(W);windInit=true}else{const k=1-Math.exp(-dt/45);wind.lerp(W,k)}wind.y=0;
      for(const s of streaks){if(!s.on)continue;s.t+=dt;if(s.t>s.life||s.p.y<.5){s.on=false;s.tr.stop();continue}s.v.y-=9.8*dt;s.v.multiplyScalar(1-dt*.35);s.p.addScaledVector(s.v,dt);if(dt>0)s.tr.emit(s.p,s.v)}
      const c=camera.position,X=ctx.absX(c.x),Z=ctx.absZ(c.z);if(dt>0){if(last[0]===last[0]){vel.set(X-last[0],c.y-last[1],Z-last[2]).multiplyScalar(1/dt);if(vel.length()>700)vel.set(0,0,0)}last[0]=X;last[1]=c.y;last[2]=Z}
      const T=embers.uT.value;T.set(((X%110)+110)%110,((c.y%76)+76)%76,((Z%150)+150)%150);lighting();gather(dt);ribbons.update();sparks.update()},
    layer(depth,w,h){if(!S||!sheets.ready&&warmL)return null;const all=!warmL,a=[plumes.mesh.visible,cards.mesh.visible];if(!all&&!a[0]&&!a[1])return null;const Z=ctx.cut.smoke?S*.62:S,W=Math.max(8,Math.round(w*Z)),H=Math.max(8,Math.round(h*Z));if(layer.width!==W||layer.height!==H)layer.setSize(W,H);
      cu.uDepth.value=depth;cu.uFull.value.set(W,H);cu.uNF.value.set(camera.near,camera.far);if(all){warmL=true;plumes.mesh.visible=cards.mesh.visible=true}
      const r=renderer,al=r.getClearAlpha();r.getClearColor(clr);r.setClearColor(0,0);r.setRenderTarget(layer);r.render(soft,camera);r.setClearColor(clr,al);plumes.mesh.visible=a[0];cards.mesh.visible=a[1];return layer},
    draw(rt,depth){const r=renderer,ac=r.autoClear;r.autoClear=false;cu.uDepth.value=depth;cu.uFull.value.set(rt.width,rt.height);cu.uNF.value.set(camera.near,camera.far);
      const vis=[];if(!warm){for(const m of fx.children){vis.push(m.visible);m.visible=true}}r.setRenderTarget(rt);if(sheets.ready||!warm)r.render(fx,camera);if(!warm){fx.children.forEach((m,i)=>m.visible=vis[i]);warm=true}r.autoClear=ac}}
}
