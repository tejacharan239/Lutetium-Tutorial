// Sky, clouds, aerial perspective, light shafts, rain, lightning. See CONTRACT.md. Beyond the contract:
//  uSunColor: hue only (red = 1); multiply by weather.sunI yourself.
//  envVersion goes up at most every 2.8 s of drawn frames (env is redrawn in place, each step a small change). Lightning is not in it: add uFlash yourself.
//  cloudLight{glsl,uniforms}: float cloudSun(vec3 scenePos) 0..1, sunlight through the moving cloud gaps, matching the shafts.
import * as THREE from 'three';
import {fsPass} from './util.js';import {makeNoise3D} from './noise.js';
import {HAZE,BEAM} from './haze.js';import {createLight} from './light.js';import {createSky} from './sky.js';import {createShafts} from './shafts.js';import {createRain} from './rain.js';import {createBolt} from './bolt.js';import {LITFN} from './lit.js';
const COMP=HAZE+LITFN+/*glsl*/`
uniform highp sampler3D uNoise;uniform vec3 uAbs;uniform vec4 uLand;uniform vec3 uSunK;uniform float uPeak; // uPeak: steepest direction in which a mountain can stand. uAbs: camera on the map; uLand: how clear the far ranges are, mist, mist drift x,z; uSunK: sunlight
float nz(vec3 p,float l){return textureLod(uNoise,p,l).a;}
// Mountain ranges beyond the map: three crest lines on circles fixed to the map, so they slide past each other as you fly.
vec4 ranges(vec3 rd,vec3 sky){float q=length(rd.xz),e=rd.y/q;vec2 d=rd.xz/q,sh=normalize(uSunDir.xz);float up=dot(d,sh);vec3 hz=hazeAmb(vec3(d.x,0.,d.y))+hazeSun(normalize(vec3(d.x,.03,d.y)))*uHzE.y;hz=min(mix(sky,hz,.7),sky*1.02);vec3 C=vec3(0);float A=0.;
 for(int i=0;i<3&&A<.99;i++){float f=float(i),R=i==0?18600.:i==1?23500.:31000.,b=dot(uAbs.xz,d),D=-b+sqrt(max(b*b-dot(uAbs.xz,uAbs.xz)+R*R,0.)),y=uAbs.y+e*D;vec2 p=(uAbs.xz+d*D)*.001;float sd=.17+f*.31;
  if(y>1740.+f*1080.||y<-60.)continue; // above the highest peak this range can have

  float w=nz(vec3(p*.021,sd),0.),big=smoothstep(.22,.80,w);if(y>516.+f*300.+(1220.+f*780.)*big)continue; // most of the sky ends here, after one look-up
  float a=nz(vec3(p.yx*.071+.3,sd+.1),0.)*2.-1.,g=nz(vec3(p*.19,sd+.37),0.)*2.-1.,k=textureLod(uNoise,vec3(p*.21,sd+.6),0.).g,k2=textureLod(uNoise,vec3(p*.83,sd+.6),0.).g;
  float h=(150.+f*300.)+(1250.+f*800.)*big*(1.15-.75*sqrt(a*a+.03)-.32*sqrt(g*g+.02))+(520.*(k-.55)+210.*(k2-.5))*smoothstep(.15,.6,big);
  float s=smoothstep(-10.-D*.0005,10.+D*.0005,h-y);if(s<=0.)continue;
  // slopes: spurs and gullies running down from the crest; the side of each spur that faces the sun is lit
  vec2 t=vec2(-d.y,d.x);float u=dot(p,t),v=y*.001,lo=clamp(log2(D*.00005),0.,3.);vec3 m=vec3(u*.19+v*.09,v*.31-u*.05,sd+.2),o=vec3(.016*sign(dot(t,sh)+1e-4),.006,0.);
  float n0=textureLod(uNoise,m,lo).g,n1=textureLod(uNoise,m+o,lo).g,n2=textureLod(uNoise,m*3.3+.3,lo).g,n3=textureLod(uNoise,m*3.3+.3+o*1.4,lo).g;
  float lit=clamp(.40+(n0-n1)*3.4+(n2-n3)*1.7,0.,1.4)*mix(1.,.38,smoothstep(-.2,.9,up)),wood=smoothstep(.85,.30,v/(h*.001)+(n0-.5)*.5+(n2-.5)*.25);
  vec3 al=mix(vec3(.150,.138,.140),mix(vec3(.150,.082,.028),vec3(.060,.060,.030),smoothstep(.40,.62,n2)),wood);
  vec3 c=al*(uSunK*lit*3.0+uHzAnti*vec3(.80,.82,1.35)*(.35+1.0*n0));
  float T=(i==0?.92:i==1?.74:.52)*smoothstep(20.,520.+f*160.,y)*uLand.x;s*=smoothstep(0.,160.,y);C+=(1.-A)*s*mix(hz,c,T);A+=(1.-A)*s;}
 return vec4(C/max(A,1e-3),A);}
// Morning mist lying in the low country: a shallow layer, thickest over water and hollows, never over the city core or the airfield.
float mist(vec3 rd,float t,out vec3 pt){float top=62.,y=uAbs.y+rd.y*t;pt=uAbs+rd*t;if(y>top)return 0.;float a=uAbs.y>top?(top-uAbs.y)/min(rd.y,-1e-4):0.,L=max(t-a,0.);pt=uAbs+rd*(a+min(L*.5,700.));
 vec2 P=pt.xz,c=P-vec2(-200.,5100.);float far=smoothstep(2600.,5600.,length(P))*smoothstep(1500.,3000.,length(c*vec2(1.,.62)));if(far<=0.)return 0.;
 vec2 q=(P+uLand.zw)*.001;float lo=log2(max(a+L*.3,300.)*.0016);float n=nz(vec3(q*.17,.23),max(lo-1.,0.))*.62+textureLod(uNoise,vec3(q*.55+.2,.61),max(lo,0.)).r*.30+textureLod(uNoise,vec3(q*1.9,.35),max(lo+1.,0.)).g*.14;
 float lift=smoothstep(top,6.,max(y,0.)),k=smoothstep(.47,.74,n);return uLand.y*far*k*(1.-exp(-min(L,1500.)*.0042*(.25+.75*lift)));}
uniform sampler2D uC,uD,uSh,uLens;uniform mat3 uCam;uniform vec3 uCP,uBow;uniform vec2 uNF,uTan;uniform vec4 uK;
#ifdef LIT
uniform sampler2D uAO,uRefl;uniform vec2 uLitPx,uLitOn;
#endif
#ifdef SMOKE
uniform sampler2D uSmoke;uniform vec2 uSmokeOn; // the smaller smoke layer: light already dimmed by its own opacity, opacity; on
// Where all four neighbours stand at the depth of this pixel they are mixed as usual; at an outline only those that belong to the same side count.
vec4 smokeAt(vec2 u,float d){vec4 m=texture(uSmoke,u);if(m.a<=0.&&m.r<=0.)return vec4(0);vec2 z=vec2(textureSize(uSmoke,0)),p=u*z-.5,i=floor(p),f=p-i;vec4 s=vec4(0);float w=0.,far=0.;
 for(int k=0;k<4;k++){vec2 o=vec2(k&1,k>>1),q=(i+o+.5)/z;float e=texture(uD,q).r;e=uNF.x*uNF.y/(uNF.y-e*(uNF.y-uNF.x));float r=abs(e-d)/min(e,d);far=max(far,r);float b=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y)+.02;b*=1./(1.+r*r*400.);s+=texture(uSmoke,q)*b;w+=b;}
 return far<.06?m:s/w;}
#endif
#ifdef PACKED
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
#endif
in vec2 v;out vec4 o; // uK: shafts on, lens, texel of the shaft map
void main(){vec2 u=v;if(uK.y>.0){vec2 l=texture(uLens,v).rg;u=clamp(v-l*.055*uK.y,.0005,.9995);}
 float z=texture(uD,u).r,d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));vec3 r=uCam*vec3((u*2.-1.)*uTan,-1.);float len=length(r);vec3 rd=r/len;float t=z>=1.?4e4:d*len;
#ifdef LIT
 vec3 c=litUp(uC,uAO,uRefl,u,uLitPx,uLitOn);
#else
 vec3 c=texture(uC,u).rgb;
#endif
 vec3 T=hazeT(hazeOD(uCP.y,rd.y,t));float s=1.;
 if(uK.x>.5){
#ifdef FINE
  vec2 a=vec2(0),e=uK.zw*.5;for(int i=0;i<4;i++){vec2 q=texture(uSh,u+vec2(i<2?-e.x:e.x,(i&1)==0?-e.y:e.y)).rg;float w=1./(1.+abs(q.g-d)*8./(d+1.));a+=vec2(q.r*w,w);}s=a.x/a.y;
#else
  s=texture(uSh,u).r;
#endif
 }
 if(uLand.y>.01&&z<1.&&rd.y<.02){vec3 pt;float m=mist(rd,t,pt);if(m>.002){float mu=dot(rd,uSunDir);c=mix(c,hazeAmb(vec3(rd.x,.0,rd.z))*1.08+uSunK*(.055+.16*pow(max(.5+.5*mu,0.),6.)),min(m,.93));}}
 c=c*T+hazeAmb(rd)*(1.-T)+hazeSun(rd)*s*sunVeil(T);
 if(z>=1.&&uLand.x>.01&&rd.y<uPeak&&rd.y>-.02){vec4 g=ranges(rd,c);c=mix(c,g.rgb,g.a);}
 if(uBow.x>0.){float m=degrees(acos(clamp(-dot(rd,uSunDir),-1.,1.))),x=(m-40.4)/2.1,y=(54.-m)/3.2;vec3 b=exp(-pow((vec3(x)-vec3(.86,.55,.18))*vec3(4.2,4.4,4.),vec3(2.)))+.28*exp(-pow((vec3(y)-vec3(.86,.55,.18))*vec3(4.2,4.4,4.),vec3(2.)))+.10*smoothstep(41.,37.,m);c+=b*uBow*(1.-exp(-t*.0011))*smoothstep(-.12,.03,rd.y);}
#ifdef SMOKE
 if(uSmokeOn.x>.5){vec4 k=smokeAt(u,d);c=c*(1.-k.a)+k.rgb;}
#endif
#ifdef PACKED
 // 6 (blue 5) bits of mantissa would show as steps in a clear sky: noise of one step hides them
 c=clamp(c,1e-4,200.);c+=(ign(gl_FragCoord.xy)-.5)*exp2(floor(log2(c)))*vec3(1.,1.,2.)/64.;
#endif
 o=vec4(c,1.);}`;
const PEAKS=[[18600,1740],[23500,2820],[31000,3900]]; // radius and greatest height of the three ranges
export function createAtmos(ctx){
  const{renderer:r,camera,q}=ctx,v=x=>({value:x}),noise=makeNoise3D(r,q.detail>=2?96:64),L=createLight(ctx);L.update(true);
  const sky=createSky(ctx,noise,L),shafts=createShafts(ctx,L,sky),rain=createRain(ctx,L),bolt=createBolt(ctx,L);
  const cu={...L.hz,uC:v(null),uD:v(null),uSh:v(null),uLens:v(rain.lens),uCam:v(shafts.cam.value),uCP:v(shafts.cp.value),uNF:v(shafts.nf),uTan:v(shafts.tan),uK:v(new THREE.Vector4()),uBow:v(new THREE.Vector3()),uNoise:v(noise),uAbs:v(new THREE.Vector3()),uLand:v(new THREE.Vector4()),uSunK:v(new THREE.Vector3()),uPeak:v(0),uAO:v(null),uRefl:v(null),uLitPx:v(new THREE.Vector2()),uLitOn:v(new THREE.Vector2()),uSmoke:v(null),uSmokeOn:v(new THREE.Vector2())},comp=fsPass(COMP,cu,{defines:{...(q.detail>0&&{FINE:1}),...(q.tile&&{PACKED:1}),...(q.tile&&(q.ao||q.detail>0)&&{LIT:1}),...(q.smoke<1&&{SMOKE:1})}});
  {const t=new THREE.WebGLRenderTarget(8,8,{type:THREE.HalfFloatType,depthBuffer:false}),a=r.autoClear;r.autoClear=false;for(const m of[sky,shafts,rain,bolt])m.warm(t);comp.render(r,t);r.setRenderTarget(null);r.autoClear=a;t.dispose()} // compile everything now, not at the first drop or bolt
  const api={get envVersion(){return sky.envVersion},envTexture:()=>sky.env,skyColors:L.colors,haze:{glsl:HAZE,uniforms:L.hz},noise3D:noise,
    cloudLight:{glsl:BEAM,uniforms:sky.beam},
    _sky:sky,_shafts:shafts,_light:L,
    update(dt){rain.update(dt);sky.update(dt)},
    composite(src,dst){const ac=r.autoClear,w=ctx.weather;r.autoClear=false;camera.updateMatrixWorld();shafts.render(src);rain.drawLens();
      cu.uC.value=src.texture;cu.uSmoke.value=src.smoke?.texture||null;cu.uSmokeOn.value.x=src.smoke?1:0;if(src.lit){const l=src.lit;cu.uAO.value=l.ao;cu.uRefl.value=l.refl;cu.uLitPx.value.copy(l.px);cu.uLitOn.value.copy(l.on)}cu.uD.value=src.depthTexture;cu.uSh.value=shafts.texture;cu.uK.value.set(shafts.on?1:0,rain.live?rain.lensOn:0,1/src.width,1/src.height);
      const b=Math.min(1,w.rain*5)*w.sunI*.15,s=ctx.uniforms.uSunColor.value;cu.uBow.value.set(b*s.r,b*s.g,b*s.b);
      const p=camera.position,ss=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)},wi=ctx.uniforms.uWind.value;cu.uAbs.value.set(ctx.absX(p.x),p.y,ctx.absZ(p.z));{const d=Math.hypot(cu.uAbs.value.x,cu.uAbs.value.z);cu.uPeak.value=Math.min(.36,Math.max(...PEAKS.map(([R,h])=>(h-p.y)/Math.max(R-d,2000))))}
      cu.uSunK.value.set(s.r,s.g,s.b).multiplyScalar(w.sunI);
      cu.uLand.value.set(ss(.76,.44,w.fog)*(1-.9*w.rain)*(.35+.65*w.ambient),w.sunI*(1-w.rain)*ss(.22,.55,w.fog)*.95,-ctx.time*wi.x*.5,-ctx.time*wi.z*.5);
      comp.render(r,dst);bolt.draw(src,camera,shafts.nf);rain.draw(src,camera,shafts.nf);r.autoClear=ac;sky.afterDraw();return dst},
    reset(){sky.reset();rain.reset()},shift(){}};
  return api}
