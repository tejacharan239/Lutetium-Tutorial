// Procedural PBR textures (generated on the GPU at load) and the shared materials other modules use.
import * as THREE from 'three';
import {rng} from '../core/rng.js';

// 64x64 white-noise lattice. Same data in JS and on the GPU, so geometry can agree with the facade shader.
export const LAT=64;
export function makeLattice(){const d=new Uint8Array(LAT*LAT*4),r=rng(90210);for(let i=0;i<d.length;i++)d[i]=r()*256;
  const t=new THREE.DataTexture(d,LAT,LAT);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
  // bilinear, matches texture(tNoise,(p+.5)/64)
  const at=(x,y,c)=>{const X=Math.floor(x),Y=Math.floor(y),f=x-X,g=y-Y,g0=(a,b)=>d[(((b%LAT)+LAT)%LAT*LAT+((a%LAT)+LAT)%LAT)*4+c]/255;
    return(g0(X,Y)*(1-f)+g0(X+1,Y)*f)*(1-g)+(g0(X,Y+1)*(1-f)+g0(X+1,Y+1)*f)*g};
  return{texture:t,at}}

const TILE=/*glsl*/`
precision highp float;varying vec2 v;uniform float uKind,uRes;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,P),b=mod(i+1.,P);
 return mix(mix(h(a),h(vec2(b.x,a.y)),f.x),mix(h(vec2(a.x,b.y)),h(b),f.x),f.y);}
float n2(vec2 p,vec2 P){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=mod(i,P),b=mod(i+1.,P);
 return mix(mix(h(a),h(vec2(b.x,a.y)),f.x),mix(h(vec2(a.x,b.y)),h(b),f.x),f.y);}
float F(vec2 u,float P,int o){float a=.5,s=0.,w=0.;for(int i=0;i<8;i++){if(i>=o)break;s+=a*n(u*P+float(i)*7.,P);w+=a;P*=2.;a*=.52;}return s/w;}
float crack(vec2 u,float P){vec2 w=vec2(F(u,8.,4),F(u+.37,8.,4))-.5;float a=abs(n(u*P+w*2.,P)-.5);return 1.-smoothstep(.0,.035,a);}
float pits(vec2 u,float P){vec2 p=u*P,i=floor(p);float m=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 c=i+vec2(x,y),k=mod(c,P);vec2 o=vec2(h(k),h(k+17.));float r=.08+.3*h(k+31.)*h(k+5.);m=min(m,length(c+o-p)/r);}return smoothstep(.6,1.1,m);}
// height, albedo variation, roughness variation
vec3 tex(vec2 u){
 if(uKind<.5){float a=F(u,4.,7),g=F(u,64.,3),p=pits(u,28.),c=crack(u,5.)*step(.52,F(u+.2,4.,3));return vec3(a*.5+g*.25+p*.35-c*.6,.34+a*.42+g*.24-(1.-p)*.16-c*.2,.75+a*.3-.1*g);}
 if(uKind<1.5){vec2 p=u*vec2(10.,32.);p.x+=.5*mod(floor(p.y),2.);vec2 i=mod(floor(p),vec2(10.,32.)),f=fract(p);
  vec2 e=min(f,1.-f)*vec2(.24,.075);float w=.0035*F(u,32.,3);float b=smoothstep(.003+w,.009+w,min(e.x,e.y));float r=h(i+3.),g=F(u,48.,4);
  float al=mix(.62+.2*g,.30+.34*r+.2*g-.22*step(.93,h(i+9.)),b);return vec3(b*(.6+.12*r)+g*.25,al,mix(1.,.0,b));}
 if(uKind<2.5){float a=F(u,4.,8),b=F(u+.5,8.,7),g=F(u,96.,2);float k=smoothstep(.42,.62,a+.25*(b-.5));return vec3(k*.5+b*.4+g*.3,mix(.75,.25+.5*b,k)+.1*(g-.5),mix(.45,1.,k));}
 if(uKind<3.5){float p=pits(u,90.),q=pits(u+.31,54.),a=F(u,4.,5),g=F(u,128.,2),c=crack(u,4.)*step(.5,F(u+.7,4.,3));return vec3(.5*(2.-p-q)+g*.4-c,.42+a*.3+(1.-p)*.2*g+.12*g-c*.28,.72+.25*a);}
 if(uKind<4.5){float a=F(u,4.,6),s=n2(u*vec2(256.,8.),vec2(256.,8.)),g=F(u,64.,3);vec2 c=abs(fract(u*4.)-.5);float seam=smoothstep(.487,.494,max(c.x,c.y));return vec3(a*.15+s*.05+g*.05-seam*.5,.5+.22*(a-.5)+.08*(s-.5)-seam*.25,.35+.4*a+.15*s);}
 return vec3(0.);}
void main(){vec2 u=v;
 if(uKind>4.5){float st=0.,a=.5;vec2 P=vec2(48.,3.);for(int i=0;i<4;i++){st+=a*n2(u*P+float(i)*9.,P);P*=2.;a*=.5;}
  gl_FragColor=vec4(F(u,4.,7),F(u,64.,3),crack(u,6.),st*1.06);return;}
 float e=1./uRes;vec3 a=tex(u);float hx=tex(u+vec2(e,0.)).x,hy=tex(u+vec2(0.,e)).x;vec2 g=clamp((a.x-vec2(hx,hy))*1.6,-1.,1.);
 gl_FragColor=vec4(clamp(a.y,0.,1.),g*.5+.5,clamp(a.z,0.,1.));}`;

export function makeTiles(renderer,q){const cam=new THREE.Camera(),mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{uKind:{value:0},uRes:{value:512}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:TILE});
  const m=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);m.frustumCulled=false;const an=Math.min(q.detail>1?8:4,renderer.capabilities.getMaxAnisotropy()),out={};
  ['concrete','brick','rust','asphalt','metal','detail'].forEach((k,i)=>{const res=512,rt=new THREE.WebGLRenderTarget(res,res,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,anisotropy:an});
    mat.uniforms.uKind.value=i;mat.uniforms.uRes.value=res;renderer.setRenderTarget(rt);renderer.render(m,cam);out[k]=rt.texture});
  renderer.setRenderTarget(null);mat.dispose();m.geometry.dispose();return out}

// Shared materials: triplanar in metres of the object itself (its scale is taken out), so any geometry works without UVs.
//   materials.make(kind,{color,tint,scale,roughness,metalness,...MeshStandardMaterial params})
const PV=/*glsl*/`varying vec3 vTp,vTn;`,PM=/*glsl*/`{
 mat4 M=modelMatrix;vec3 off=vec3(0.);
 #ifdef USE_INSTANCING
 M=M*instanceMatrix;off=fract(instanceMatrix[3].xyz*.37)*7.;
 #endif
 vec3 sc=vec3(length(M[0].xyz),length(M[1].xyz),length(M[2].xyz));vTp=position*sc+off;vTn=normal/sc;}`;
export function makeMaterials(tiles){
  const DEF={
    concrete:{color:0x8d877c,metalness:0,rough:[.72,.98],vary:.9,scale:3.2,bump:.9},
    metal:{color:0x6d7479,metalness:.85,rough:[.28,.62],vary:.5,scale:4,bump:.5},
    paint:{color:0x5d6a70,metalness:.1,rough:[.4,.75],vary:.55,scale:4,bump:.4,tile:'metal'},
    rust:{color:0x6b3d25,metalness:.25,rough:[.6,1],vary:1.1,scale:2.4,bump:.9},
    asphalt:{color:0x2b2b2d,metalness:0,rough:[.62,.98],vary:.9,scale:4,bump:1},
    brick:{color:0x7a4535,metalness:0,rough:[.8,1],vary:1.1,scale:2.4,bump:1},
    stone:{color:0xa79c88,metalness:0,rough:[.7,.95],vary:.7,scale:5,bump:.6,tile:'concrete'},
    rubber:{color:0x141414,metalness:0,rough:[.7,.95],vary:.4,scale:1,bump:.4,tile:'concrete'}};
  const make=(kind,o={})=>{const d=DEF[kind]||DEF.concrete,{scale=d.scale,vary=d.vary,bump=d.bump,rough=d.rough,...rest}=o;
    const m=new THREE.MeshStandardMaterial({color:d.color,metalness:d.metalness,roughness:1,...rest});
    const U={tTri:{value:tiles[d.tile||kind]},uTri:{value:new THREE.Vector4(1/scale,vary,bump,0)},uRr:{value:new THREE.Vector2(...rough)}};
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+PV).replace('#include <begin_vertex>','#include <begin_vertex>\n'+PM);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+PV+'uniform sampler2D tTri;uniform vec4 uTri;uniform vec2 uRr;')
        .replace('#include <map_fragment>',`#include <map_fragment>
vec3 triN=normalize(vTn),triW=pow(abs(triN),vec3(6.));triW/=triW.x+triW.y+triW.z;vec3 triP=vTp*uTri.x;
vec4 tX=texture2D(tTri,triP.zy),tY=texture2D(tTri,triP.xz),tZ=texture2D(tTri,triP.xy),tA=tX*triW.x+tY*triW.y+tZ*triW.z;
diffuseColor.rgb*=1.+uTri.y*(tA.r-.5)*1.6;`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*mix(uRr.x,uRr.y,tA.a);')
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec2 bx=(tX.gb*2.-1.)*triW.x,by=(tY.gb*2.-1.)*triW.y,bz=(tZ.gb*2.-1.)*triW.z;vec3 bo=vec3(by.x+bz.x,bx.y+bz.y,bx.x+by.y)*uTri.z;
 vec3 pX=dFdx(-vViewPosition),pY=dFdy(-vViewPosition),qX=dFdx(vTp),qY=dFdy(vTp);// object metres -> view, on the surface
 vec3 r1=cross(pY,normal),r2=cross(normal,pX);float dt=dot(pX,r1);vec2 g=vec2(dot(qX,bo),dot(qY,bo));
 if(abs(dt)>1e-9)normal=normalize(normal+(g.x*r1+g.y*r2)/dt);}`)};
    m.customProgramCacheKey=()=>'ash-tri';m.userData.kind=kind;return m};
  const M={make};for(const k in DEF)M[k]=make(k);
  M.glass=new THREE.MeshStandardMaterial({color:0x0c1114,roughness:.08,metalness:.0,envMapIntensity:1.6});
  M.glass.name='glass';return M}
