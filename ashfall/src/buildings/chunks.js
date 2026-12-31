// GLSL patched into three's shared lighting chunks: sun with cascades, canyon-aware ambient, bounce, fire and flood
// lights, lightning, wet surfaces. Every lit material in the game (roads, jet, debris...) gets it with no set-up.
import * as THREE from 'three';
export const NA=8;
// uA: 0 street glow rgb, canyon floor visibility | 1 bounce rgb, sun intensity | 2 sunDir.xz, sin(elev), night 0..1
//     3 origin.xz, wet, rain | 4 flash dir xyz, flash | 5 K0/range of far map, K1/range, texel m c1, range m c1 | 6 time, fire spec, -, - | 7 haze rgb
export const amb=new Float32Array(NA*4);
export const tex=[null,null];            // [detail tile, city map]: arrays are not cloned by three, so every material shares them
let patched=false;
export function patch(q,fires,FIRE_N){if(patched)return;patched=true;const C=THREE.ShaderChunk;
  for(const k of['standard','physical','lambert','phong','toon']){const u=THREE.ShaderLib[k]?.uniforms;if(u){u.uFL={value:fires};u.uA={value:amb};u.uAshT={value:tex}}}
  C.lights_pars_begin=/*glsl*/`#define FIRE_N ${FIRE_N}
#define ASH_Q ${q.detail}
uniform vec4 uFL[FIRE_N*2];uniform vec4 uA[${NA}];uniform sampler2D uAshT[2];
float gSunVis=1.,gAmbVis=-1.,gWetF=0.,gWetS=0.,ashPud=1.;vec4 gCity=vec4(0.);
vec3 ashWorldPos(vec3 vp){return cameraPosition+vec3(dot(viewMatrix[0].xyz,vp),dot(viewMatrix[1].xyz,vp),dot(viewMatrix[2].xyz,vp));}
// x: typical roof height around here (m), y: built-up share 0..1
vec2 ashCity(vec2 w){vec4 t=texture2D(uAshT[1],(w+uA[3].xy)/16000.+.5);return vec2(t.r*320.+4.,smoothstep(.02,.30,t.g));}
float ashSky(float y){return mix(1.,mix(uA[0].w,1.,smoothstep(-6.,gCity.x*1.25+12.,y)),gCity.y);}
float ah2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 ashRing(vec2 p,float t){vec2 i=floor(p),f=fract(p)-.5;float h=ah2(mod(i,777.)),g=ah2(mod(i,777.)+31.7),a=fract(t+h);f-=(vec2(g,fract(h*7.3))-.5)*.45;float r=length(f)+1e-4,x=(r-a*.42)*16.;return f/r*sin(x*2.6)*exp(-x*x)*(1.-a);}
/** Wet look for any surface. wp scene position, gn geometric normal (world), n shading normal (view). */
void ashWetSurface(vec3 wp,float dist,vec3 gn,inout vec3 n,inout vec3 dif,inout float rough,inout vec3 spec){
 float wet=uA[3].z,rain=uA[3].w,up=smoothstep(.45,.9,gn.y),por=smoothstep(.2,.75,rough),pud=0.;
#ifndef ASH_FILM
 vec2 p=wp.xz+uA[3].xy;
 if(gn.y>.965&&dist<300.){float a=texture2D(uAshT[0],p/37.).r*.62+texture2D(uAshT[0],p/8.7+.37).r*.38,lv=mix(.74,.545,wet);pud=ashPud*smoothstep(lv-.03,lv+.17,a+.07*(texture2D(uAshT[0],p/2.1).g-.5))*(1.-smoothstep(110.,300.,dist))*smoothstep(.965,.992,gn.y)*smoothstep(.08,.4,wet);}
#endif
 dif*=mix(1.,mix(.92,.5,por),wet*(.45+.55*up));
 rough=mix(rough,max(.16,rough*mix(.42,.52,up)),wet*(.3+.7*up));
#ifndef ASH_FILM
 if(gn.y<.5&&dist<160.){vec2 k=vec2(p.x+p.y,wp.y);float s=texture2D(uAshT[0],vec2(k.x/3.3,k.y/26.+uA[6].x*.09)).a;float run=smoothstep(.5,.72,s)*wet*(1.-dist/160.);rough=mix(rough,.12,run*.7);dif*=1.-.25*run;}
#endif
 dif*=mix(1.,.55,pud);rough=mix(rough,.05,smoothstep(0.,.8,pud));spec=mix(spec,max(spec*.6,vec3(.022)),pud);
 vec3 vu=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
#ifndef ASH_FILM
 n=normalize(mix(n,vu,pud*.96));
 float rf=rain*(1.-smoothstep(ASH_Q>0?60.:30.,ASH_Q>0?130.:70.,dist))*up;
 if(rf>.01){vec2 g=ashRing(p*2.3,uA[6].x*1.3);
 #if ASH_Q > 0
 g+=ashRing(p*3.7+9.3,uA[6].x*1.7+.4);
 #endif
 g*=rf*mix(.10,.30,pud);n=normalize(n+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);}
#endif
 gWetS=up*wet*mix(.30,1.,pud);}
`+C.lights_pars_begin;
  C.shadowmap_pars_fragment+=/*glsl*/`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
#define SD(m,p) unpackRGBAToDepth(texture2D(m,p))
float ash4(sampler2D m,vec2 sz,vec3 c){vec2 p=c.xy*sz-.5,i=floor(p),f=p-i;i=(i+.5)/sz;vec2 e=1./sz;
 vec4 s=step(vec4(c.z),vec4(SD(m,i),SD(m,i+vec2(e.x,0.)),SD(m,i+vec2(0.,e.y)),SD(m,i+e)));return mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y);}
float ash16(sampler2D m,vec2 sz,vec3 c){ // 3x3 texel box filter with bilinear edges: smooth, no noise
 #if ASH_Q > 0
 vec2 p=c.xy*sz-.5,i=floor(p),f=p-i;i=(i+.5)/sz;vec2 e=1./sz;
 #define T(X,Y) step(c.z,SD(m,i+vec2(X,Y)*e))
 vec4 a=vec4(T(-1.,-1.),T(0.,-1.),T(1.,-1.),T(2.,-1.)),b=vec4(T(-1.,0.),T(0.,0.),T(1.,0.),T(2.,0.)),d=vec4(T(-1.,1.),T(0.,1.),T(1.,1.),T(2.,1.)),g=vec4(T(-1.,2.),T(0.,2.),T(1.,2.),T(2.,2.));
 #undef T
 vec4 w=vec4(1.-f.x,1.,1.,f.x);return dot(a*(1.-f.y)+b+d+g*f.y,w)/9.;
 #else
 return ash4(m,sz,c);
 #endif
}
float ashIn(vec3 c){vec2 e=min(c.xy,1.-c.xy);return c.z<.998&&c.z>.002?smoothstep(.004,.06,min(e.x,e.y)):0.;}
#define LAST (NUM_DIR_LIGHT_SHADOWS-1)
#define BI(i) vec3(0.,0.,directionalLightShadows[i].shadowBias)
#define SZ(i) directionalLightShadows[i].shadowMapSize
// Near maps only hold casters within K metres; the wide map adds everything further towards the sun, softly, which is
// also what a real penumbra does. On high the penumbra width follows the measured blocker distance.
// Each map is read only where it decides something: a nearer map that covers the pixel completely replaces the wider ones.
#ifdef ASH_LITE
#define ashN ash4
#else
#define ashN ash16
#endif
#if NUM_DIR_LIGHT_SHADOWS > 2
#define ML directionalShadowMap[2]
#define SL SZ(2)
#else
#define ML directionalShadowMap[1]
#define SL SZ(1)
#endif
float ashSun(float wy){float s=1.;
 vec3 c0=vDirectionalShadowCoord[0].xyz,cL=vDirectionalShadowCoord[LAST].xyz;float w0=ashIn(c0),wL=ashIn(cL);
 #if NUM_DIR_LIGHT_SHADOWS > 2
 vec3 c1=vDirectionalShadowCoord[1].xyz;float w1=ashIn(c1);
 if(w0<1.){
  if(w1<1.){if(wL<1.)s=mix(1.,smoothstep(gCity.x*.45,gCity.x*1.2,wy),gCity.y);if(wL>0.)s=mix(s,ashN(ML,SL,cL+BI(2)),wL);}
  if(w1>0.){float f=wL>0.?ash4(ML,SL,vec3(cL.xy,cL.z-uA[5].y)):1.;if(f>0.)f*=ashN(directionalShadowMap[1],SZ(1),c1+BI(1));s=mix(s,f,w1);}}
 #else
 if(w0<1.){if(wL<1.)s=mix(1.,smoothstep(gCity.x*.45,gCity.x*1.2,wy),gCity.y);if(wL>0.)s=mix(s,ash4(ML,SL,cL+BI(1)),wL);}
 #endif
 if(w0>0.){float f=wL>0.?ash4(ML,SL,vec3(cL.xy,cL.z-uA[5].x)):1.;if(f>0.){float h=ashN(directionalShadowMap[0],SZ(0),c0+BI(0));
  #if ASH_Q > 1 && NUM_DIR_LIGHT_SHADOWS > 2 && !defined( ASH_LITE )
  if(w1>0.){vec2 e=2.6/SZ(1);float z=c1.z-.0012,d=0.,k=0.,b;
   #define B(X,Y) b=z-SD(directionalShadowMap[1],c1.xy+vec2(X,Y)*e);if(b>0.){d+=b;k+=1.;}
   B(0.,0.) B(1.,.3) B(-.3,1.) B(-1.,-.3) B(.3,-1.)
   #undef B
   if(k>0.){float l=log2(max(d/k*uA[5].w*.011,.01)/.30);
    if(l>0.){float s1=l<3.7?ash16(directionalShadowMap[1],SZ(1),c1+BI(1)):0.;h=l<1.7?mix(h,s1,l/1.7):mix(s1,wL>0.?ash16(ML,SL,cL+BI(2)):1.,min((l-1.7)/2.,1.));}}}
  #endif
  f*=h;}s=mix(s,f,w0);}
 return s;}
#endif
`;
  const a=C.lights_fragment_begin,i0=a.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'),i1=a.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  C.lights_fragment_begin=a.slice(0,i0)+/*glsl*/`
vec3 ashWP=ashWorldPos(geometryPosition);if(gCity.x==0.)gCity.xy=ashCity(ashWP.xz);
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{ DirectionalLight dl=directionalLights[0];getDirectionalLightInfo(dl,directLight);directLight.color*=gSunVis;
 if(directLight.color.r>1e-4&&dot(geometryNormal,directLight.direction)>-.02){
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
 if(receiveShadow)directLight.color*=ashSun(ashWP.y);
 #endif
RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );} }
#endif
`+a.slice(i1);
  C.lights_fragment_maps=C.lights_fragment_maps.replace('radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',`
  #if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
  #ifdef ASH_LITE
  radiance+=iblIrradiance*RECIPROCAL_PI;
  #else
  if(material.roughness<.95)radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness);else radiance+=iblIrradiance*RECIPROCAL_PI;
  #endif
  #endif`);
  C.lights_physical_fragment+=/*glsl*/`
#ifdef ASH_LITE
 material.diffuseColor*=1.-.3*uA[3].z;material.roughness=mix(material.roughness,.55,.7*uA[3].z);if(uA[3].z>.02)material.specularF90=.72;// leaves: darker and a little glossier, no more
#elif !defined( ASH_OWNWET )
if(uA[3].z>.02){vec3 aw=ashWorldPos(-vViewPosition);ashWetSurface(aw,length(vViewPosition),inverseTransformDirection(nonPerturbedNormal,viewMatrix),normal,material.diffuseColor,material.roughness,material.specularColor);
 material.specularF90=min(material.specularF90,mix(.62,1.,gWetS));
 gWetF=gWetS*(.03+.97*pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.));}
#endif
`;
  C.lights_fragment_end=/*glsl*/`
#if defined( RE_IndirectDiffuse )
{ vec3 ashN=inverseTransformDirection(geometryNormal,viewMatrix);
 float cv=gAmbVis>=0.?gAmbVis:ashSky(ashWP.y)*mix(.72,1.,smoothstep(-.9,.1,ashN.y));
 irradiance*=cv;
 #if defined( STANDARD )
 iblIrradiance*=cv;
 #endif
 float lv=smoothstep(-.1,1.,ashWP.y/gCity.x);
 // sunlit walls behind the camera and sunlit ground throw warm light into the shade; street lamps and shop fronts from below
 irradiance+=uA[1].xyz*(gCity.y*(.5-.5*dot(ashN.xz,uA[2].xy))*(.5+.5*lv)*.8+(.5-.5*ashN.y)*(uA[2].z*2.+.12)*mix(1.,lv,gCity.y));
 if(gCity.y>0.)irradiance+=uA[0].xyz*gCity.y*((.6-.4*ashN.y)*exp(-max(ashWP.y,0.)*.055)*1.1+.35*exp(-max(ashWP.y,0.)*.009));
 if(uA[4].w>0.)irradiance+=vec3(.70,.82,1.15)*uA[4].w*(max(dot(ashN,uA[4].xyz),0.)*9.+.6)*mix(1.,cv,.7);
 vec3 fl=vec3(0.),fs=vec3(0.);
 #if defined( STANDARD )
 vec3 fR=reflect(-geometryViewDir,geometryNormal),fU=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
 #endif
 for(int i=0;i<FIRE_N;i++){vec4 A=uFL[i*2],B=uFL[i*2+1];vec3 L=A.xyz-geometryPosition;if(B.w<=0.)break;float d2=dot(L,L),k=d2*B.w;
  if(k<1.){float d=sqrt(d2)+1e-3,w=A.w/(A.w+d),nl=clamp((dot(geometryNormal,L)/d+w)/(1.+w),0.,1.);k=1.-k;fl+=B.xyz*(nl*k*k/(d2+A.w*A.w*.6+1.));
  #if defined( STANDARD ) && !defined( ASH_LITE )
  if(gWetF>.004){vec3 D=L/d-fR;float sy=dot(D,fU),sz=A.w/d,h=.0009+sz*sz*.12;D-=fU*sy;fs+=B.xyz*(k*exp(-dot(D,D)/h-sy*sy/(.05+sz*sz*.8))/(A.w*A.w*3.+3.));}
  #endif
 }}
 reflectedLight.directDiffuse+=fl*BRDF_Lambert(diffuseColor.rgb);
 #if defined( STANDARD )
 reflectedLight.directSpecular+=fs*gWetF*2.;
 #endif
}
#endif
#if defined( RE_IndirectSpecular )
 if(gAmbVis<0.){vec3 rv=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
  // towards the horizon a reflection in the street sees buildings, not sky
  float ta=max(gCity.x-ashWP.y,0.)/55.,see=smoothstep(ta*.25,ta*1.1+.02,rv.y/max(length(rv.xz),.02));
  radiance=mix(radiance*mix(uA[0].w*.8,1.,max(ashSky(ashWP.y),see*(1.-material.roughness))),radiance*see+uA[7].xyz*.10*(1.-see)+uA[0].xyz*.5*(1.-see),gCity.y*(1.-smoothstep(.15,.5,material.roughness)));}
#endif
`+C.lights_fragment_end;
  // No lit material may write NaN, negative or absurd values (varyings extrapolate at MSAA edges): one such pixel, spread by bloom, blacks out part of the picture.
  C.opaque_fragment+='\n{ vec3 oq=gl_FragColor.rgb; gl_FragColor.rgb=vec3(oq.r>0.?min(oq.r,300.):0.,oq.g>0.?min(oq.g,300.):0.,oq.b>0.?min(oq.b,300.):0.); }\n';
  if(q.detail>0)C.opaque_fragment+='\n#if defined( OPAQUE ) && defined( STANDARD )\ngl_FragColor.a=1.-min(gWetF,1.)*.98;\n#endif\n'}
