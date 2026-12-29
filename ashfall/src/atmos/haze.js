// Aerial perspective: height-varying air (fog layer + background + spray at the ground), coloured by the current sky.
// The same function hazes the sky itself (a ray that never ends), so far geometry always dissolves into exactly the sky behind it.
import * as THREE from 'three';
const V3=THREE.Vector3,V4=THREE.Vector4;
export const HAZE=/*glsl*/`
uniform vec4 uHzD;                 // fog density at the ground /m, 1/fog scale height, background density /m, spray density at the ground /m
uniform vec4 uHzE;                 // 1/end of the view, mean shaft visibility, lightning azimuth sin, cos
uniform vec3 uHzSun,uHzAnti,uHzDown,uHzS,uHzFl; // colours: up-sun, down-sun, looking down into shade, light scattered from the sun, lightning
uniform vec4 uHzGlow;              // burning downtown: rgb; w: how strongly beams show
uniform vec2 uHzGD;                // direction to it (length = strength)
uniform vec3 uSunDir;
float hzLay(float y,float dy,float t,float k){float a=k*dy*t;return exp(-max(y,0.)*k)*t*(abs(a)<1e-3?1.:(1.-exp(-min(max(a,-30.),60.)))/a);}
float hazeOD(float y,float dy,float t){float e=t*uHzE.x;e*=e;float o=hzLay(y,dy,t,uHzD.y)*uHzD.x+hzLay(y,dy,t,1./4200.)*uHzD.z+hzLay(y,dy,t,.045)*uHzD.w;
 return o*o/(o+.045)+(t<1.2e4?1.6*e*e*e:0.);}      // squared at the start: the first 100-200 m stay clear; the end of the streamed map always dissolves
vec3 hazeT(float od){return exp(-od*vec3(.90,1.,1.12));}
vec3 hazeAmb(vec3 rd){vec2 h=rd.xz/max(length(rd.xz),1e-4);float a=.5+.5*dot(h,normalize(uSunDir.xz));
 vec3 c=mix(uHzAnti,uHzSun,a*a);c=mix(c,uHzDown,smoothstep(.02,-.42,rd.y));
 float g=max(dot(h,uHzGD),0.);g*=g;c+=uHzGlow.rgb*g*g*smoothstep(.35,-.05,rd.y);
 float f=.5+.5*dot(h,uHzE.zw);return c+uHzFl*(.35+1.3*f*f*f*f);}
float hzPhase(float m){float d=1.42-1.38*m,e=1.0325-.36*m-.0*m;return .010/(d*sqrt(d))*3.+(.085+.13*uHzGlow.w)/e+.018*pow(max(m,0.),90.);} // wide glow + tight wet-air aureole
vec3 hazeSun(vec3 rd){return uHzS*hzPhase(dot(rd,uSunDir))*mix(1.,.35,smoothstep(.0,-.5,rd.y));}
float sunVeil(vec3 T){float a=T.g*T.g;return 1.-a*mix(sqrt(T.g),a*T.g,uHzGlow.w);} // the lit share of the air, thicker while beams show
vec3 applyHaze(vec3 c,vec3 ro,vec3 rd,float t){vec3 T=hazeT(hazeOD(ro.y,rd.y,t));return c*T+hazeAmb(rd)*(1.-T)+hazeSun(rd)*uHzE.y*sunVeil(T);}
`;
export const hazeUniforms=ctx=>({uHzD:{value:new V4()},uHzE:{value:new V4()},uHzSun:{value:new V3()},uHzAnti:{value:new V3()},uHzDown:{value:new V3()},uHzS:{value:new V3()},uHzFl:{value:new V3()},uHzGlow:{value:new V4()},uHzGD:{value:new THREE.Vector2()},uSunDir:ctx.uniforms.uSunDir});
// Maps: azimuth is stored densest around the heading at bake time. K=.5: 1.5x the pixels ahead, half behind.
export const SKYMAP=/*glsl*/`
#define PI 3.14159265
const float AK=.5;
float azU(float x){x-=2.*PI*floor(x/(2.*PI)+.5);return .5+(x+AK*sin(x))/(2.*PI);}
float uAz(float u){float y=(u-.5)*2.*PI,x=y-AK*.8*sin(y);for(int i=0;i<5;i++)x-=(x+AK*sin(x)-y)/(1.+AK*cos(x));return x;}
vec2 mapUV(vec3 d,float az0){return vec2(azU(atan(d.x,-d.z)-az0),sqrt(max(asin(clamp(d.y,-1.,1.)),0.)/(PI*.5)));}
uniform sampler2D uLUT;
vec3 clearSky(vec3 d,vec3 s){float a=acos(clamp(dot(d.xz,s.xz)/max(length(d.xz)*length(s.xz),1e-5),-1.,1.))/PI;return texture(uLUT,vec2(a*(127./128.)+.5/128.,sqrt(max(asin(clamp(d.y,-1.,1.)),0.)/(PI*.5)))).rgb;}
`;
// Sunlight reaching a point through the moving cloud: broad beams fixed in the air (seen end-on they fan out from the sun) times the gaps visible in the sky.
export const BEAM=/*glsl*/`
uniform sampler2D uGobo;uniform highp sampler3D uNoise;uniform vec3 uGX,uGY;uniform vec4 uGC;uniform vec3 uGP; // uGC: camera, 1/cloud distance. uGP: camera across the beams (km), strength
float cloudSun(vec3 p){vec3 d=p-uGC.xyz;vec2 m=vec2(dot(d,uGX),dot(d,uGY)),q=m*uGC.w,k=m*.001+uGP.xy;float g=textureLod(uGobo,.5+.5*q/(.1+.93*abs(q)),0.).r;
 float a=textureLod(uNoise,vec3(k*vec2(.42,.50),uGP.x*.01+.37),0.).a,b=textureLod(uNoise,vec3(k.yx*vec2(1.7,1.1)+.31,.71),0.).a;
 float n=smoothstep(.40,.62,a*.70+b*.30+(g-.5)*.16);return mix(1.,.10+n*(.60+.30*g),uGP.z);}
`;
