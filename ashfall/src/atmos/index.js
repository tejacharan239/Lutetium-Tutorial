// Sky, clouds, aerial perspective, light shafts, rain, lightning. See CONTRACT.md. Beyond the contract:
//  uSunColor: hue only (red = 1); multiply by weather.sunI yourself.
//  envVersion goes up at most every 2.8 s of drawn frames (env is redrawn in place, each step a small change). Lightning is not in it: add uFlash yourself.
//  cloudLight{glsl,uniforms}: float cloudSun(vec3 scenePos) 0..1, sunlight through the moving cloud gaps, matching the shafts.
import * as THREE from 'three';
import {fsPass} from './util.js';import {makeNoise3D} from './noise.js';
import {HAZE,BEAM} from './haze.js';import {createLight} from './light.js';import {createSky} from './sky.js';import {createShafts} from './shafts.js';import {createRain} from './rain.js';import {createBolt} from './bolt.js';
const COMP=HAZE+/*glsl*/`
uniform sampler2D uC,uD,uSh,uLens;uniform mat3 uCam;uniform vec3 uCP,uBow;uniform vec2 uNF,uTan;uniform vec4 uK;in vec2 v;out vec4 o; // uK: shafts on, lens, texel of the shaft map
void main(){vec2 u=v;if(uK.y>.0){vec2 l=texture(uLens,v).rg;u=clamp(v-l*.055*uK.y,.0005,.9995);}
 float z=texture(uD,u).r,d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));vec3 c=texture(uC,u).rgb,r=uCam*vec3((u*2.-1.)*uTan,-1.);float len=length(r);vec3 rd=r/len;float t=z>=1.?4e4:d*len;
 vec3 T=hazeT(hazeOD(uCP.y,rd.y,t));float s=1.;
 if(uK.x>.5){
#ifdef FINE
  vec2 a=vec2(0),e=uK.zw*.5;for(int i=0;i<4;i++){vec2 q=texture(uSh,u+vec2(i<2?-e.x:e.x,(i&1)==0?-e.y:e.y)).rg;float w=1./(1.+abs(q.g-d)*8./(d+1.));a+=vec2(q.r*w,w);}s=a.x/a.y;
#else
  s=texture(uSh,u).r;
#endif
 }
 c=c*T+hazeAmb(rd)*(1.-T)+hazeSun(rd)*s*sunVeil(T);
 if(uBow.x>0.){float m=degrees(acos(clamp(-dot(rd,uSunDir),-1.,1.))),x=(m-40.4)/2.1,y=(54.-m)/3.2;vec3 b=exp(-pow((vec3(x)-vec3(.86,.55,.18))*vec3(4.2,4.4,4.),vec3(2.)))+.28*exp(-pow((vec3(y)-vec3(.86,.55,.18))*vec3(4.2,4.4,4.),vec3(2.)))+.10*smoothstep(41.,37.,m);c+=b*uBow*(1.-exp(-t*.0011))*smoothstep(-.12,.03,rd.y);}
 o=vec4(c,1.);}`;
export function createAtmos(ctx){
  const{renderer:r,camera,q}=ctx,v=x=>({value:x}),noise=makeNoise3D(r,q.detail>=2?96:64),L=createLight(ctx);L.update(true);
  const sky=createSky(ctx,noise,L),shafts=createShafts(ctx,L,sky),rain=createRain(ctx,L),bolt=createBolt(ctx,L);
  const cu={...L.hz,uC:v(null),uD:v(null),uSh:v(null),uLens:v(rain.lens),uCam:v(shafts.cam.value),uCP:v(shafts.cp.value),uNF:v(shafts.nf),uTan:v(shafts.tan),uK:v(new THREE.Vector4()),uBow:v(new THREE.Vector3())},comp=fsPass(COMP,cu,{defines:q.detail>0?{FINE:1}:{}});
  {const t=new THREE.WebGLRenderTarget(8,8,{type:THREE.HalfFloatType,depthBuffer:false}),a=r.autoClear;r.autoClear=false;for(const m of[sky,shafts,rain,bolt])m.warm(t);comp.render(r,t);r.setRenderTarget(null);r.autoClear=a;t.dispose()} // compile everything now, not at the first drop or bolt
  const api={get envVersion(){return sky.envVersion},envTexture:()=>sky.env,skyColors:L.colors,haze:{glsl:HAZE,uniforms:L.hz},noise3D:noise,
    cloudLight:{glsl:BEAM,uniforms:sky.beam},
    _sky:sky,_shafts:shafts,_light:L,
    update(dt){rain.update(dt);sky.update(dt)},
    composite(src,dst){const ac=r.autoClear,w=ctx.weather;r.autoClear=false;camera.updateMatrixWorld();shafts.render(src);rain.drawLens();
      cu.uC.value=src.texture;cu.uD.value=src.depthTexture;cu.uSh.value=shafts.texture;cu.uK.value.set(shafts.on?1:0,rain.live?rain.lensOn:0,1/src.width,1/src.height);
      const b=Math.min(1,w.rain*5)*w.sunI*.15,s=ctx.uniforms.uSunColor.value;cu.uBow.value.set(b*s.r,b*s.g,b*s.b);
      comp.render(r,dst);bolt.draw(src,camera,shafts.nf);rain.draw(src,camera,shafts.nf);r.autoClear=ac;sky.afterDraw();return dst},
    reset(){sky.reset();rain.reset()},shift(){}};
  return api}
