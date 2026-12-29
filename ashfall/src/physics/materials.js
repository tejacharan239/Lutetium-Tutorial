import * as THREE from 'three';
import {NOISE} from '../core/glsl.js';

// One physically based material for concrete, rust, steel, paint: vertex colour + aRM (roughness, metalness), and object-space
// noise in real metres for grime, aggregate, rust bloom and bump. Instances carry aI = seed, heat, tint, -.
export function solidMaterial(){const m=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1,metalness:1});
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute vec2 aRM;
#ifdef USE_INSTANCING
attribute vec4 aI;
#endif
varying vec3 vOP;varying vec2 vRM;varying vec4 vI;`).replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
vI=aI;vOP=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz))+aI.x*vec3(57.,31.,83.);
#else
vI=vec4(.5,0.,0.,0.);vOP=position;
#endif
vRM=aRM;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${NOISE}
varying vec3 vOP;varying vec2 vRM;varying vec4 vI;float pN1,pN2,pN3,pRust;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
pN1=vn3(vOP*.9);pN2=vn3(vOP*5.3+9.);float pw=length(fwidth(vOP));pN3=mix(vn3(vOP*31.),.5,clamp(pw*31.-.3,0.,1.));
{float k=step(.3,vRM.y);
 vec3 conc=diffuseColor.rgb*(.42+.6*pN1+.55*pN2)*(.7+.62*pN3);conc=mix(conc,conc*vec3(.42,.38,.35),smoothstep(.55,.85,pN1*.7+pN2*.3));
 conc=mix(conc,conc*vec3(1.35,.72,.5),step(.5,vI.z)*.85);
 pRust=smoothstep(.5,.72,pN1*.6+pN2*.4)*k;
 vec3 met=diffuseColor.rgb*(.72+.45*pN2);met=mix(met,vec3(.13,.055,.025)*(.6+.8*pN3),pRust*.85);
 diffuseColor.rgb=mix(conc,met,k);
 float soot=smoothstep(.35,.75,vn3(vOP*.55+31.)+vI.y*.35);diffuseColor.rgb*=mix(1.,.22,soot*(.35+.65*step(.01,vI.y)));}`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(mix(vRM.x*(.82+.36*pN2),.92,pRust*.8),.04,1.);')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=vRM.y*(1.-pRust*.8);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{float h=(pN1*.05+pN2*.022+pN3*.007)*smoothstep(.12,.45,vRM.x);vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);
 vec2 dh=clamp(vec2(dFdx(h),dFdy(h)),-.25,.25);vec3 g=sign(dt)*(dh.x*r1+dh.y*r2);normal=normalize(abs(dt)*normal-g*1.15);}`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
if(vI.y>.02){float T=vI.y*smoothstep(.52,.95,pN1*.62+pN2*.3+pN3*.16);totalEmissiveRadiance+=vec3(3.2,.36,.02)*T+vec3(9.,3.2,.5)*T*T*T;}`)};
  m.customProgramCacheKey=()=>'phys-solid';return m}

export const glassMaterial=()=>new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.07,metalness:.25,envMapIntensity:1.5});

// Tracers, sparks, flares, motor plumes: capsules between two world points, lit by nothing, HDR.
// They write depth so the depth-based haze treats them at their own distance (soft edges are left to bloom).
export function streakMaterial(res){return new THREE.ShaderMaterial({uniforms:{uRes:{value:res}},transparent:true,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:true,depthTest:true,
  vertexShader:`attribute vec4 aA,aB;attribute vec3 aC;uniform vec2 uRes;varying vec2 vP;varying float vL;varying vec3 vC;
void main(){vec4 a=viewMatrix*vec4(aA.xyz,1.),b=viewMatrix*vec4(aB.xyz,1.);float nz=-.6;
 if(a.z>nz&&b.z>nz){gl_Position=vec4(0.,0.,2.,1.);return;}
 if(a.z>nz)a=mix(b,a,(nz-b.z)/(a.z-b.z));else if(b.z>nz)b=mix(a,b,(nz-a.z)/(b.z-a.z));
 vec4 A=projectionMatrix*a,B=projectionMatrix*b;vec2 h=uRes*.5,pa=A.xy/A.w*h,pb=B.xy/B.w*h,d=pa-pb;float l=length(d);d=l>.01?d/l:vec2(1.,0.);vec2 n=vec2(-d.y,d.x);
 float px=projectionMatrix[1][1]*h.y,wa=aA.w*px/-a.z,wb=aA.w*px/-b.z;float w=position.y>0.?wa:wb,W=max(w,.9);
 vec2 p=(position.y>0.?pa+d*W:pb-d*W)+n*position.x*W;vec4 c=position.y>0.?A:B;
 vP=vec2(position.x,position.y>0.?1.:-l/max(W,.001)-1.);vL=l/max(W,.001);vC=aC*aB.w*min(1.,w/W);gl_Position=vec4(p/h,c.z/c.w,1.);}`,
  fragmentShader:`varying vec2 vP;varying float vL;varying vec3 vC;void main(){float y=vP.y>0.?vP.y:min(0.,vP.y+vL);float r=length(vec2(vP.x,y));float f=exp(-r*r*3.2)-.04;if(f<.12)discard;
 float t=vL>2.?clamp(-vP.y/vL,0.,1.):0.;gl_FragColor=vec4(vC*f*(1.-.75*t*t),1.);}`})}
