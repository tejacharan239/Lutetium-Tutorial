// Sun with three cached, texel-snapped cascades; canyon-aware ambient; fire/explosion light.
// All of it is patched into three's shared lighting chunks, so every lit material in the game
// (roads, jet, debris...) gets the same light without any set-up by the other modules.
import * as THREE from 'three';
export const FIRE_N=12;
const fires=new Float32Array(FIRE_N*8),amb=new Float32Array(8); // amb: glow rgb, canyon floor; canyon height, sunTopFade, 0,0
const C=THREE.ShaderChunk;let patched=false;
function patch(q){if(patched)return;patched=true;
  for(const k of['standard','physical','lambert','phong','toon']){const u=THREE.ShaderLib[k]?.uniforms;if(u){u.uFL={value:fires};u.uAmb={value:amb}}}
  C.lights_pars_begin=`#define FIRE_N ${FIRE_N}
#define ASH_PCF ${q.detail>0?2:1}
uniform vec4 uFL[FIRE_N*2];uniform vec4 uAmb[2];
float gSunVis=1.,gAmbVis=-1.;vec3 gGlowMul=vec3(1.);
vec3 ashWorldPos(vec3 vp){return cameraPosition+vec3(dot(viewMatrix[0].xyz,vp),dot(viewMatrix[1].xyz,vp),dot(viewMatrix[2].xyz,vp));}
`+C.lights_pars_begin;
  // --- cascades
  C.shadowmap_pars_fragment=C.shadowmap_pars_fragment.replace(/\}\s*#endif\s*$/,m=>m) +`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float ashTap(sampler2D m,vec2 sz,vec3 c){ // 3x3 texel box filter with bilinear edges: smooth, no noise
 vec2 p=c.xy*sz-.5,i=floor(p),f=p-i;i=(i+.5)/sz;vec2 e=1./sz;float s=0.;
 #define T(X,Y) step(c.z,unpackRGBAToDepth(texture2D(m,i+vec2(X,Y)*e)))
 #if ASH_PCF > 1
 vec4 a=vec4(T(-1.,-1.),T(0.,-1.),T(1.,-1.),T(2.,-1.)),b=vec4(T(-1.,0.),T(0.,0.),T(1.,0.),T(2.,0.)),d=vec4(T(-1.,1.),T(0.,1.),T(1.,1.),T(2.,1.)),g=vec4(T(-1.,2.),T(0.,2.),T(1.,2.),T(2.,2.));
 vec4 w=vec4(1.-f.x,1.,1.,f.x);return dot(a*(1.-f.y)+b+d+g*f.y,w)/9.;
 #else
 return mix(mix(T(0.,0.),T(1.,0.),f.x),mix(T(0.,1.),T(1.,1.),f.x),f.y);
 #endif
 #undef T
}
float ashIn(vec3 c){vec2 e=min(c.xy,1.-c.xy);return c.z<1.&&c.z>0.?smoothstep(.004,.07,min(e.x,e.y)):0.;}
float ashSun(float wy){float far=smoothstep(uAmb[1].y*.5,uAmb[1].y*1.4,wy),s=far;
 #if NUM_DIR_LIGHT_SHADOWS > 2
 vec3 c2=vDirectionalShadowCoord[2].xyz;float w2=ashIn(c2);if(w2>0.)s=mix(far,ashTap(directionalShadowMap[2],directionalLightShadows[2].shadowMapSize,c2+vec3(0,0,directionalLightShadows[2].shadowBias)),w2);
 #endif
 #if NUM_DIR_LIGHT_SHADOWS > 1
 vec3 c1=vDirectionalShadowCoord[1].xyz;float w1=ashIn(c1);if(w1>0.)s=mix(s,ashTap(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,c1+vec3(0,0,directionalLightShadows[1].shadowBias)),w1);
 #endif
 vec3 c0=vDirectionalShadowCoord[0].xyz;float w0=ashIn(c0);if(w0>0.)s=mix(s,ashTap(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,c0+vec3(0,0,directionalLightShadows[0].shadowBias)),w0);
 return s;}
#endif
`;
  // directional loop: light 0 is the sun with all cascades, the other cascade lights are carriers for their maps only
  const a=C.lights_fragment_begin,i0=a.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'),i1=a.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  C.lights_fragment_begin=a.slice(0,i0)+`
vec3 ashWP=ashWorldPos(geometryPosition);
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{ DirectionalLight dl=directionalLights[0];getDirectionalLightInfo(dl,directLight);directLight.color*=gSunVis;
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
 if(receiveShadow&&gSunVis>.002&&dot(geometryNormal,directLight.direction)>-.02)directLight.color*=ashSun(ashWP.y);
 #endif
 RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
`+a.slice(i1);
  C.lights_fragment_end=`
#if defined( RE_IndirectDiffuse )
{ vec3 ashN=inverseTransformDirection(geometryNormal,viewMatrix);
 float cv=gAmbVis>=0.?gAmbVis:mix(uAmb[0].w,1.,smoothstep(-20.,uAmb[1].x,ashWP.y));
 irradiance*=cv;
 #if defined( STANDARD )
 iblIrradiance*=cv;
 #endif
 irradiance+=uAmb[0].xyz*gGlowMul*(.55-.45*ashN.y)*exp(-max(ashWP.y,0.)*.014);
 vec3 fl=vec3(0.);
 for(int i=0;i<FIRE_N;i++){vec4 A=uFL[i*2],B=uFL[i*2+1];vec3 L=A.xyz-geometryPosition;float d2=dot(L,L),k=d2*B.w;
  if(k<1.){float d=sqrt(d2)+1e-3,w=A.w/(A.w+d),nl=clamp((dot(geometryNormal,L)/d+w)/(1.+w),0.,1.);k=1.-k;fl+=B.xyz*(nl*k*k/(d2+A.w*A.w*.6+1.));}}
 reflectedLight.directDiffuse+=fl*BRDF_Lambert(diffuseColor.rgb);
}
#endif
#if defined( RE_IndirectSpecular )
 radiance*=gAmbVis>=0.?1.:mix(uAmb[0].w,1.,smoothstep(-20.,uAmb[1].x*.6,ashWP.y));
#endif
`+C.lights_fragment_end}

const FALL=/*glsl*/`varying vec2 v;uniform vec3 S,C;void main(){float a=(v.x-.5)*6.2831853,e=(v.y-.5)*3.1415927;vec3 d=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));
 float u=d.y,s=max(dot(d,S),0.);vec3 z=vec3(.10,.15,.25),h=mix(vec3(.30,.27,.29),vec3(.95,.46,.2),pow(max(dot(normalize(d.xz+1e-4),normalize(S.xz)),0.)*.5+.5,3.));
 vec3 c=mix(h,z,pow(clamp(u,0.,1.),.42));c+=C*(pow(s,8.)*.35+pow(s,60.)*1.2);c=mix(c,vec3(.055,.045,.04),smoothstep(.02,-.12,u));gl_FragColor=vec4(c,1.);}`;

export function createLighting(ctx){patch(ctx.q);
  const{renderer,scene,camera,q}=ctx,sunDir=ctx.uniforms.uSunDir.value,V=THREE.Vector3;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  // name, radius, ahead of camera, refresh every n frames
  const CFG=[[95,62,1],[360,250,3],[1500,1250,8]].slice(0,q.detail>0?3:2),lights=[];
  if(CFG.length===2)CFG[1]=[700,520,3];
  const basisX=new V(),basisY=new V(),basisZ=new V(),fwd=new V(),c=new V(),want=new V();
  for(const[i,[r]]of CFG.entries()){const l=new THREE.DirectionalLight(0xffffff,1),s=l.shadow,sz=i===2?Math.min(2048,q.shadow):q.shadow;l.castShadow=true;l.name='sun'+i;s.mapSize.setScalar(sz);s.autoUpdate=false;s.needsUpdate=true;
    s.camera.left=s.camera.bottom=-r;s.camera.right=s.camera.top=r;s.camera.near=1;s.camera.far=2600+r*2;s.bias=-(.25+r*.0022)/s.camera.far;s.normalBias=2*r/sz*2.2+.03;s.radius=1;l.userData={r,sz,cx:1e9,cy:0,cz:0};
    scene.add(l,l.target);lights.push(l)}
  const sun=lights[0];let frame=0,force=true,env=null,envSrc=null,envVer=-1,first=true;
  const L={sun,cascades:lights,sunIntensity:5.4,envIntensity:1.6,near:0};
  // glow: warm light bounced up from a burning street
  amb.set([.075,.034,.012,.42, 120,75,0,0]);L.ambient=amb;

  const pm=new THREE.PMREMGenerator(renderer);
  function fallback(){const rt=new THREE.WebGLRenderTarget(256,128,{type:THREE.HalfFloatType,depthBuffer:false}),m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{S:{value:sunDir},C:{value:ctx.uniforms.uSunColor.value}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:FALL}));
    m.frustumCulled=false;renderer.setRenderTarget(rt);renderer.render(m,new THREE.Camera());renderer.setRenderTarget(null);m.geometry.dispose();m.material.dispose();return rt}
  let own=null;
  function refreshEnv(){let t=null;try{t=ctx.atmos?.envTexture?.()||null}catch(e){console.warn('envTexture',e)}
    if(env&&t===envSrc&&(!t||t.version===envVer))return;
    if(!t&&!own)own=fallback();const old=env,src=t||own.texture;envSrc=t;envVer=t?t.version:0;
    if(!t)src.mapping=THREE.EquirectangularReflectionMapping;
    env=src.isCubeTexture||src.mapping===THREE.CubeReflectionMapping?pm.fromCubemap(src):pm.fromEquirectangular(src);scene.environment=env.texture;scene.environmentIntensity=L.envIntensity;old?.dispose()}

  function placeSun(){const uc=ctx.uniforms.uSunColor.value;basisZ.copy(sunDir).normalize();basisX.set(0,1,0).cross(basisZ).normalize();basisY.crossVectors(basisZ,basisX);
    camera.getWorldDirection(fwd);fwd.y*=.4;fwd.normalize();
    for(let i=0;i<lights.length;i++){const l=lights[i],u=l.userData,[r,ahead,every]=CFG[i];l.color.copy(uc);l.intensity=i?0:L.sunIntensity;
      want.copy(camera.position).addScaledVector(fwd,ahead);if(i)want.y=Math.min(want.y,120);
      // move only when due, or when the camera has run off the middle of the map
      const drift=Math.hypot(want.x-u.cx,want.y-u.cy,want.z-u.cz);
      if(!force&&(frame+i)%every&&drift<r*.25)continue;if(!force&&i&&drift<r*.02)continue;
      const t=2*r/u.sz;c.copy(want);c.z-=ctx.shiftZ;const x=c.dot(basisX),y=c.dot(basisY);
      c.copy(want).addScaledVector(basisX,Math.round(x/t)*t-x).addScaledVector(basisY,Math.round(y/t)*t-y);
      u.cx=want.x;u.cy=want.y;u.cz=want.z;l.target.position.copy(c);l.position.copy(c).addScaledVector(basisZ,2500);l.target.updateMatrixWorld();l.updateMatrixWorld();l.shadow.needsUpdate=true}
    force=false;frame++}

  // ---- pooled fire / explosion lights: nearest FIRE_N of any number of sources, fading in and out by rank so nothing pops
  const src=[],best=new Array(FIRE_N+1).fill(null),bs=new Float32Array(FIRE_N+1),p=new V();
  let nFree=null;
  function add(o){src.push(o);return o}
  L.addFire=(group,f)=>add({group,x:f.x,y:f.y+(f.size||6)*.35,z:f.z,size:f.size||6,r:1,g:.42,b:.13,I:150*Math.pow((f.size||6)/8,1.5),radius:60+(f.size||6)*9,seed:Math.random()*99,life:0,t:0,fire:true});
  L.removeGroup=g=>{for(let i=src.length-1;i>=0;i--)if(src[i].group===g){src[i]=src[src.length-1];src.pop()}};
  const col=new THREE.Color();
  L.addLight=({pos,color=0xff9040,intensity=100,radius=100,life=0})=>{col.set(color);if(src.length>400)return{set(){},remove(){}};
    const o=add({group:null,pos:pos.clone(),size:Math.min(12,radius*.08),r:col.r,g:col.g,b:col.b,I:intensity,radius,seed:0,life,t:0,fire:false});
    return{pos:o.pos,set(v){o.I=v},remove(){const i=src.indexOf(o);if(i>=0){src[i]=src[src.length-1];src.pop()}}}};
  L.shift=d=>{for(const o of src)if(o.pos)o.pos.z+=d;for(const l of lights)l.userData.cz+=d;force=true};
  L.invalidate=()=>{force=true};
  L.clearDynamic=()=>{for(let i=src.length-1;i>=0;i--)if(!src[i].group){src[i]=src[src.length-1];src.pop()}};
  L.tick=dt=>{for(let i=src.length-1;i>=0;i--){const o=src[i];if(o.life>0){o.t+=dt;if(o.t>=o.life){src[i]=src[src.length-1];src.pop()}}}};
  function gather(){bs.fill(0);best.fill(null);const cp=camera.position,t=ctx.time;camera.getWorldDirection(fwd);
    for(let i=0;i<src.length;i++){const o=src[i];if(o.group){o.wx=o.group.position.x+o.x;o.wy=o.group.position.y+o.y;o.wz=o.group.position.z+o.z}else{o.wx=o.pos.x;o.wy=o.pos.y;o.wz=o.pos.z}
      const dx=o.wx-cp.x,dy=o.wy-cp.y,dz=o.wz-cp.z,d=Math.sqrt(dx*dx+dy*dy+dz*dz),ah=dx*fwd.x+dy*fwd.y+dz*fwd.z;if(ah<-o.radius)continue;
      const s=o.I/(200+d*d*(ah<0?6:1));if(s<=bs[FIRE_N])continue;
      let k=FIRE_N;while(k>0&&bs[k-1]<s){bs[k]=bs[k-1];best[k]=best[k-1];k--}bs[k]=s;best[k]=o}
    const cut=bs[FIRE_N];
    for(let i=0;i<FIRE_N;i++){const o=best[i],a=i*8;if(!o){fires.fill(0,a,a+8);continue}
      p.set(o.wx,o.wy,o.wz).applyMatrix4(camera.matrixWorldInverse);
      let I=o.I*Math.min(1,Math.max(0,1-cut/bs[i])*2);
      if(o.fire){const w=t*1+o.seed;I*=.78+.14*Math.sin(w*11.3+Math.sin(w*5.1)*2)+.1*Math.sin(w*23.7+o.seed)+.08*Math.sin(w*3.3)}else if(o.life>0){const k=1-o.t/o.life;I*=k*k}
      fires[a]=p.x;fires[a+1]=p.y;fires[a+2]=p.z;fires[a+3]=o.size;fires[a+4]=o.r*I;fires[a+5]=o.g*I;fires[a+6]=o.b*I;fires[a+7]=1/(o.radius*o.radius)}}
  let envT=0;
  L.beforeRender=()=>{if(first||frame-envT>45){first=false;envT=frame;refreshEnv()}scene.environmentIntensity=L.envIntensity;placeSun();camera.matrixWorldInverse.copy(camera.matrixWorld).invert();gather()};
  return L}
