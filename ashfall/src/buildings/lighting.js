// Scene lighting: moving sun with cached cascades, blended environment maps, fire/flood light pool, weather response.
import * as THREE from 'three';
import {patch,amb,tex} from './chunks.js';
import {TILE,HALF} from '../core/map.js';

// Own sky for the environment map when atmos has none: follows the weather.
const FALL=/*glsl*/`varying vec2 v;uniform sampler2D tE;uniform float uHas;uniform vec3 S,C;uniform vec4 W;// W: sunI, ambient, cloud, elev
void main(){vec2 u=v;if(uHas>.5){gl_FragColor=vec4(min(texture2D(tE,u).rgb,vec3(24.)),1.);return;}
 float a=(v.x-.5)*6.2831853,e=(v.y-.5)*3.1415927;vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));float u1=d.y,s=max(dot(d,S),0.),az=max(dot(normalize(d.xz+1e-4),normalize(S.xz)),0.)*.5+.5;
 vec3 storm=mix(vec3(.115,.135,.165),vec3(.060,.072,.095),clamp(u1*1.4,0.,1.)),h=mix(vec3(.34,.37,.44),vec3(1.05,.55,.26),pow(az,3.)),z=vec3(.13,.21,.36);
 vec3 c=mix(h,z,pow(clamp(u1,0.,1.),.42));c+=C*(pow(s,8.)*.35+pow(s,90.)*2.)*W.x;c=mix(storm*(W.y*2.),c*(.25+W.y*.75),clamp(W.x*1.1+(1.-W.z)*.3,0.,1.));
 c=mix(c,vec3(.10,.095,.09)*(W.y*.7+W.x*.4),smoothstep(.02,-.12,u1));gl_FragColor=vec4(c,1.);}`;
const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';

export function createLighting(ctx){const{renderer,scene,camera,q}=ctx,U=ctx.uniforms,sunDir=U.uSunDir.value,V=THREE.Vector3,FIRE_N=[6,10,12,14][q.detail],fires=new Float32Array(FIRE_N*8);
  patch({...q,detail:q.lit??q.detail},fires,FIRE_N);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  // radius, metres ahead of the camera, refresh every n frames, casters kept within K metres of a receiver (0: all)
  const CFG=q.detail>0?[[95,62,1,320],[360,250,3,1100],[1500,1250,8,0]]:[[85,50,1,260],[900,640,5,0]],lights=[];if(q.every)CFG.forEach((c,i)=>c[2]=q.every[i]);
  const X=new V(),Y=new V(),Z=new V(),fwd=new V(),c=new V(),want=new V();
  CFG.forEach(([r],i)=>{const l=new THREE.DirectionalLight(0xffffff,1),s=l.shadow,sz=i===2?Math.min(2048,q.shadow):q.shadow;l.castShadow=true;l.name='sun'+i;s.mapSize.setScalar(sz);s.autoUpdate=false;s.needsUpdate=true;
    s.camera.left=s.camera.bottom=-r;s.camera.right=s.camera.top=r;s.camera.near=1;s.normalBias=2*r/sz*2.2+.03;s.radius=1;l.userData={sz,x:1e9,y:0,z:0};scene.add(l,l.target);lights.push(l)});
  const sun=lights[0];let frame=0,force=1,warm=2;
  const L={sun,cascades:lights,FIRE_N,sunIntensity:7.6,envIntensity:1,ambient:amb,envUpdates:0};

  // ---- city map: roof height and coverage per 200 m cell, learned from the tiles. Sky occlusion and distant sun shadow read it.
  const CM=80,cd=new Uint8Array(CM*CM*4),cityTex=new THREE.DataTexture(cd,CM,CM);cityTex.minFilter=cityTex.magFilter=THREE.LinearFilter;cityTex.needsUpdate=true;const seen=new Set();
  L.setTiles=t=>{tex[0]=t.detail;tex[1]=cityTex};
  L.learn=t=>{if(seen.has(t.id)||!t.buildings.length)return;seen.add(t.id);const a=[0,0,0,0],h=[0,0,0,0];
    for(const b of t.buildings){const k=(b.x>0?1:0)+(b.z>0?2:0);let H=0;for(const r of b.tiers)H=Math.max(H,r.y1);const s=b.tiers[0].w*b.tiers[0].d;a[k]+=s;h[k]+=s*H}
    const ix=Math.round((t.X-TILE/2+HALF)/(TILE/2)),iz=Math.round((t.Z-TILE/2+HALF)/(TILE/2));
    for(let k=0;k<4;k++){const x=ix+(k&1),z=iz+(k>>1);if(x<0||z<0||x>=CM||z>=CM)continue;const o=(z*CM+x)*4;cd[o]=a[k]?Math.min(255,h[k]/a[k]/320*255):0;cd[o+1]=Math.min(255,a[k]/4e4*255);cd[o+3]=255}
    cityTex.needsUpdate=true};

  // ---- environment: source -> fixed-size equirect -> filtered map; the visible map is a running blend between two of them
  const pm=new THREE.PMREMGenerator(renderer),EW=q.envW??(q.detail>0?512:256),cam=new THREE.Camera(),tri=new THREE.Mesh(new THREE.PlaneGeometry(2,2));tri.frustumCulled=false;
  const rt=(w,h)=>new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
  const eq=rt(EW,EW/2);eq.texture.mapping=THREE.EquirectangularReflectionMapping;eq.texture.wrapS=THREE.RepeatWrapping;
  const mE=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:VS,fragmentShader:FALL,uniforms:{tE:{value:null},uHas:{value:0},S:U.uSunDir,C:U.uSunColor,W:{value:new THREE.Vector4()}}});
  const mB=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:VS,fragmentShader:'varying vec2 v;uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=mix(texture2D(a,v),texture2D(b,v),k);}',uniforms:{a:{value:null},b:{value:null},k:{value:0}}});
  const quad=(m,d)=>{tri.material=m;const o=renderer.getRenderTarget();renderer.setRenderTarget(d);renderer.render(tri,cam);renderer.setRenderTarget(o)};
  let A=null,B=null,M=null,mixT=1,seenVer=-1,envClock=0,lastKey=0;
  const filter=into=>{const t=ctx.atmos?.envTexture?.()||null,w=ctx.weather;seenVer=ctx.atmos?.envVersion??(t?t.version:0);mE.uniforms.tE.value=t;mE.uniforms.uHas.value=t&&!t.isCubeTexture?1:0;mE.uniforms.W.value.set(w.sunI,w.ambient,w.cloud,w.sunElev);quad(mE,eq);L.envUpdates++;lastKey=key();return pm.fromEquirectangular(eq.texture,into)};
  const key=()=>{const w=ctx.weather;return w.sunI*3+w.ambient*2+w.sunElev*.12+w.cloud};
  function environment(dt,cut){
    if(!A||cut){A=filter(A);if(!B){B=filter(null);M=rt(A.width,A.height);M.texture.mapping=THREE.CubeUVReflectionMapping;M.texture.minFilter=M.texture.magFilter=THREE.LinearFilter}mB.uniforms.a.value=mB.uniforms.b.value=A.texture;mB.uniforms.k.value=0;quad(mB,M);scene.environment=M.texture;mixT=1;envClock=0;return}
    envClock+=dt;
    if(mixT>=1){const t=ctx.atmos?.envTexture?.(),ver=ctx.atmos?.envVersion??(t?t.version:0);if(envClock>1.5&&(t?ver!==seenVer:Math.abs(key()-lastKey)>.02)){B=filter(B);mixT=0;envClock=0}}
    else{mixT=Math.min(1,mixT+dt/2.5);if(frame%2===0||mixT===1){mB.uniforms.a.value=A.texture;mB.uniforms.b.value=B.texture;mB.uniforms.k.value=mixT;quad(mB,M)}if(mixT===1){const s=A;A=B;B=s}}}

  function placeSun(){const w=ctx.weather;L.on=w.sunI>.004;sun.color.copy(U.uSunColor.value);sun.intensity=L.sunIntensity*w.sunI;for(let i=1;i<lights.length;i++)lights[i].intensity=0;
    Z.copy(sunDir);Z.y=Math.max(Z.y,.022);Z.normalize();
    if(!L.on&&warm<1){frame++;return}if(warm>0)warm--;
    X.set(0,1,0).cross(Z).normalize();Y.crossVectors(Z,X);camera.getWorldDirection(fwd);fwd.y*=.5;fwd.normalize();
    const ox=ctx.origin.x,oz=ctx.origin.z,reach=Math.min(5200,340/Z.y);
    for(let i=0;i<lights.length;i++){const l=lights[i],u=l.userData,[r,ahead,every,K]=CFG[i],s=l.shadow;
      want.copy(camera.position).addScaledVector(fwd,ahead);if(i)want.y=Math.min(want.y,140);
      const drift=Math.hypot(want.x-u.x,want.y-u.y,want.z-u.z);if(!force&&(frame+i)%(ctx.cut.shadow?every*4:i&&ctx.auto?.level>0?every*2:every)&&drift<r*.25)continue;
      // snap to whole texels of an absolute grid
      const t=2*r/u.sz;c.copy(want);c.x+=ox;c.z+=oz;const x=c.dot(X),y=c.dot(Y);c.copy(want).addScaledVector(X,Math.round(x/t)*t-x).addScaledVector(Y,Math.round(y/t)*t-y);
      const D=(K||reach)+r*1.2;u.x=want.x;u.y=want.y;u.z=want.z;u.t=c.clone?u.t?.copy(c)??c.clone():c;u.D=D;u.dir=(u.dir||new V()).copy(Z);s.camera.far=D+r*(i?1.6:2.6);s.camera.updateProjectionMatrix();s.bias=-(.20+r*.0022)/s.camera.far;s.needsUpdate=true}
    if(force)force--;frame++;aim()}
  // three reads light.position while it draws a map and for shading: park each cascade light where its map was fitted
  function aim(){for(const l of lights){const u=l.userData;if(!u.t)continue;l.target.position.copy(u.t);l.position.copy(u.t).addScaledVector(u.dir,u.D);l.target.updateMatrixWorld();l.updateMatrixWorld()}
    const last=lights[lights.length-1].shadow.camera.far;amb[20]=CFG[0][3]*.92/last;amb[21]=(CFG[1][3]||0)*.95/last;amb[23]=lights[1].shadow.camera.far}

  // ---- pooled lights: nearest FIRE_N of any number of sources, fading in and out by rank so nothing pops
  const src=[],best=new Array(FIRE_N+1).fill(null),bs=new Float32Array(FIRE_N+1),p=new V(),col=new THREE.Color();
  const drop=i=>{src[i]=src[src.length-1];src.pop()};
  L.addFire=(group,f)=>{const s=f.size||6;src.push({group,x:f.x,y:f.y+s*.35,z:f.z,size:s,r:1,g:.42,b:.13,I:170*Math.pow(s/8,1.5),radius:60+s*9,seed:Math.random()*99,life:0,t:0,fire:true})};
  L.removeGroup=(g,firesOnly)=>{for(let i=src.length-1;i>=0;i--)if(src[i].group===g&&!(firesOnly&&src[i].mine))drop(i)};
  /** pos: scene position (moved by shift), or give parent + local pos. steady lights: life 0. size: apparent source size in metres. */
  L.addLight=({pos,color=0xff9040,intensity=100,radius=100,life=0,size,parent=null,flicker=0,steady=life===0})=>{col.set(color);if(src.length>900)return{pos:pos.clone(),set(){},remove(){}};
    const o={group:parent,pos:parent?null:pos.clone(),x:pos.x,y:pos.y,z:pos.z,size:size??Math.min(12,radius*.08),r:col.r,g:col.g,b:col.b,I:intensity,radius,seed:Math.random()*99,life,t:0,fire:flicker>0,steady,mine:true};src.push(o);
    return{pos:o.pos||pos,set(v){o.I=v},remove(){const i=src.indexOf(o);if(i>=0)drop(i)}}};
  L.shift=(dx,dz)=>{for(const o of src)if(o.pos){o.pos.x+=dx;o.pos.z+=dz}for(const l of lights){const u=l.userData;u.x+=dx;u.z+=dz;if(u.t){u.t.x+=dx;u.t.z+=dz}}force=1};
  L.invalidate=()=>{force=Math.max(force,1)};L.cut=()=>{cutEnv=true;force=1};let cutEnv=false;
  L.clearDynamic=()=>{for(let i=src.length-1;i>=0;i--)if(src[i].mine&&!src[i].steady)drop(i)};
  L.count=()=>src.length;
  L.tick=dt=>{for(let i=src.length-1;i>=0;i--){const o=src[i];if(o.life>0){o.t+=dt;if(o.t>=o.life)drop(i)}}};
  function gather(){bs.fill(0);best.fill(null);const cp=camera.position,t=ctx.time;camera.getWorldDirection(fwd);
    for(let i=0;i<src.length;i++){const o=src[i],g=o.group?o.group.position:o.pos,k0=o.group?1:0;
      const dx=g.x+o.x*k0-cp.x,dy=g.y+o.y*k0-cp.y,dz=g.z+o.z*k0-cp.z,d2=dx*dx+dy*dy+dz*dz;if(d2>4e6)continue;const ah=dx*fwd.x+dy*fwd.y+dz*fwd.z;if(ah<-o.radius)continue;
      const s=o.I/(400+d2*(ah<0?6:1));if(s<=bs[FIRE_N])continue;let k=FIRE_N;while(k>0&&bs[k-1]<s){bs[k]=bs[k-1];best[k]=best[k-1];k--}bs[k]=s;best[k]=o}
    const cut=bs[FIRE_N];
    for(let i=0;i<FIRE_N;i++){const o=best[i],a=i*8;if(!o){fires.fill(0,a,a+8);continue}
      if(o.group)p.set(o.x,o.y,o.z).add(o.group.position);else p.copy(o.pos);p.applyMatrix4(camera.matrixWorldInverse);let I=o.I*Math.min(1,Math.max(0,1-cut/bs[i])*2);
      if(o.fire){const w=t+o.seed;I*=.78+.14*Math.sin(w*11.3+Math.sin(w*5.1)*2)+.1*Math.sin(w*23.7+o.seed)+.08*Math.sin(w*3.3)}else if(o.life>0){const k=1-o.t/o.life;I*=k*k}
      fires[a]=p.x;fires[a+1]=p.y;fires[a+2]=p.z;fires[a+3]=o.size;fires[a+4]=o.r*I;fires[a+5]=o.g*I;fires[a+6]=o.b*I;fires[a+7]=1/(o.radius*o.radius)}}
  let flashAz=0;ctx.events.on('lightning',s=>{flashAz=s.az});
  const put=(i,a,b,c,d)=>{amb[i]=a;amb[i+1]=b;amb[i+2]=c;amb[i+3]=d};
  function weather(){const w=ctx.weather,n=L.night=Math.min(1,Math.max(0,1.25-w.ambient*1.35)),sc=U.uSunColor.value,b=w.sunI*L.sunIntensity*.125,s=ctx.atmos?.skyColors,h=Math.hypot(sunDir.x,sunDir.z)||1;
    put(0,.13*n+.010,.074*n+.007,.036*n+.004,.43);put(4,sc.r*b,sc.g*b*.92,sc.b*b*.8,w.sunI);put(8,sunDir.x/h,sunDir.z/h,Math.max(0,sunDir.y),n);put(12,ctx.origin.x,ctx.origin.z,w.wet,w.rain);
    put(16,Math.sin(flashAz)*.72,.62,-Math.cos(flashAz)*.72,w.flash);amb[24]=ctx.time%1000;if(s?.horizon)s.horizon.toArray(amb,28);else put(28,.3*w.ambient+.3*w.sunI,.3*w.ambient+.18*w.sunI,.36*w.ambient+.1*w.sunI,0)}
  let envLast=0;
  L.beforeRender=()=>{weather();scene.environmentIntensity=L.envIntensity;placeSun();const t=ctx.time;environment(Math.max(0,Math.min(.1,t-envLast)),cutEnv);cutEnv=false;envLast=t;camera.matrixWorldInverse.copy(camera.matrixWorld).invert();gather()};
  return L}
