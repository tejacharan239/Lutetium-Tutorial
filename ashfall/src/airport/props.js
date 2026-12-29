// One material for every object at the airport: 8-layer detail array, vertex colours, dirt and splash near the ground, baked fire/flood light with direction.
import * as THREE from 'three';
import {AIRPORT as B} from '../core/map.js';
import {PIV} from './layout.js';
import {objectTextures} from './textures.js';
const BW=B.x1-B.x0,BD=B.z1-B.z0;
export function createPropMaterial(ctx,U){U.uObj={value:objectTextures(ctx)};
  const mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:1,metalness:1});mat.customProgramCacheKey=()=>'airport-props';
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
     attribute vec4 aC,aM;varying vec4 vC;varying vec3 vM;flat varying float vLy;varying vec2 vT;varying vec3 vWN,vWP,vL;`).replace('#include <begin_vertex>',`#include <begin_vertex>
     vC=vec4(aC.rgb*aC.rgb,aC.a);vLy=floor(aM.x*255./16.+.5);vM=aM.yzw;vec2 us=vec2(.5);if(vLy<.5)us=vec2(.25,1.);else if(vLy>2.5&&vLy<3.5)us=vec2(.25);else if(vLy>5.5&&vLy<6.5)us=vec2(1.);vT=uv*us;vWN=normal;vL=position;vWP=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
     varying vec4 vC;varying vec3 vM;flat varying float vLy;varying vec2 vT;varying vec3 vWN,vWP,vL;uniform mediump sampler2DArray uObj;uniform sampler2D uLM,uLD;uniform vec3 uLC[3],uSkyF;uniform float uWet,uEm;vec4 gT;vec3 gLit;`)
     .replace('#include <map_fragment>',`gT=texture(uObj,vec3(vT,vLy));{float l=gT.b*2.;vec3 c=vC.rgb*l;c=mix(c,vec3(.165,.072,.032)*(.35+l*.65),gT.a*(vLy>2.5&&vLy<3.5?.35:.85));
      float sp=smoothstep(.75,.02,vWP.y+(gT.b-.5)*.5);c=mix(c,vec3(.060,.050,.038)*(.6+.4*l),sp*.62);diffuseColor.rgb=c;}`)
     .replace('#include <opaque_fragment>','outgoingLight=vec3(outgoingLight.r>0.?min(outgoingLight.r,300.):0.,outgoingLight.g>0.?min(outgoingLight.g,300.):0.,outgoingLight.b>0.?min(outgoingLight.b,300.):0.);\n#include <opaque_fragment>')
     .replace('#include <roughnessmap_fragment>','float win=vLy<.5?smoothstep(.17,.13,gT.b):0.;float roughnessFactor=clamp(mix(vM.x+(gT.b-.5)*-.25+gT.a*.35,.08,win),.05,1.);')
     .replace('#include <metalnessmap_fragment>','float metalnessFactor=vM.y*(1.-gT.a)*(1.-win);')
     .replace('#include <normal_fragment_maps>',`{ // tangent frame from derivatives
      vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vT),s1=dFdy(vT);vec3 Nn=normal,q1p=cross(q1,Nn),q0p=cross(Nn,q0),Tt=q1p*s0.x+q0p*s1.x,Bt=q1p*s0.y+q0p*s1.y;float dm=max(dot(Tt,Tt),dot(Bt,Bt));float sc=dm>1e-16?inversesqrt(dm):0.;vec2 nt=(gT.rg-.5)*1.7;normal=normalize(Nn+Tt*(nt.x*sc)+Bt*(nt.y*sc));}`)
     .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vC.rgb*vM.z*uEm;')
     .replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
      {vec3 wn=inverseTransformDirection(geometryNormal,viewMatrix);vec2 u=(vL.xz+wn.xz*1.7+vec2(${PIV.X-B.x0}.,${PIV.Z-B.z0}.))/vec2(${BW}.,${BD}.);vec4 lm=texture2D(uLM,u),ld=texture2D(uLD,u);
      float w=max(ld.w,1e-6);vec3 L=vec3(ld.x/w,0.,ld.y/w);float hs=length(L.xz);L.y=clamp((ld.z/w-vWP.y)*.06,-.9,.9);L=normalize(L+1e-4);float nl=clamp((dot(wn,L)*hs+.35)/1.35,0.,1.);
      vec3 li=(uLC[0]*lm.r+uLC[1]*lm.g*exp(-vWP.y*.03)+uLC[2]*lm.b)*nl*1.7;
      float ao=vC.a*mix(1.,mix(lm.a,1.,smoothstep(0.,5.,vWP.y)),.8);irradiance*=ao;iblIrradiance*=ao;irradiance+=li*mix(ao,1.,.5);
      #ifndef USE_ENVMAP
      irradiance+=uSkyF*(.62+.38*wn.y)*ao;radiance+=uSkyF*(.7+.3*wn.y);
      #endif
      radiance*=mix(.25,1.,ao);}`)};
  return mat}
