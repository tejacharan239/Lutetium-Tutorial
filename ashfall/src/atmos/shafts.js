// Light shafts. 1) Depth sweep: for every pixel, how far along its view ray the air is still sunlit past the skyline (exact for what is on screen).
// 2) A short march of sunlit air: cloud gaps (gobo) x skyline sweep x sun shadow maps (medium and up). Result: the lit fraction of the sun haze.
import * as THREE from 'three';
import {fsPass} from './util.js';import {HAZE,BEAM} from './haze.js';
const SWEEP=/*glsl*/`uniform sampler2D uD;uniform vec2 uSunUV,uNF;uniform float uStep,uFirst,uSkip;in vec2 v;out vec4 o;
float g(vec2 u){float z=textureLod(uD,u,0.).r;if(uFirst<.5)return z;float d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));return z>=1.||d<uSkip?3e4:d;}
void main(){float m=g(v);for(int j=1;j<6;j++){float k=exp(-.0095*uStep*float(j));vec2 u=mix(uSunUV,v,k);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float q=g(u);if(q<2.9e4)m=min(m,q*k);}}o=vec4(m,0.,0.,1.);}`;
const MARCH=HAZE+BEAM+/*glsl*/`uniform sampler2D uD,uZC;uniform vec2 uNF,uRes,uTan;uniform mat3 uCam;uniform vec3 uCP;uniform vec4 uSP;uniform float uFan;uniform vec2 uCen;in vec2 v;out vec4 o;
// uSP: 1/beam distance, sweep strength, rays, -
#ifdef CASC
uniform highp sampler2D uS1,uS2;uniform mat4 uM1,uM2;uniform vec2 uHas;
float up(vec4 c){return dot(c,vec4(1.,1./256.,1./65536.,1./16777216.)*(255./256.));}
float tap(sampler2D m,mat4 M,vec3 p,float has){vec4 c=M*vec4(p,1.);c.xyz/=c.w;vec2 e=min(c.xy,1.-c.xy);if(has<.5||min(e.x,e.y)<0.||c.z>1.)return 1.;return mix(1.,step(c.z-.0015,up(textureLod(m,c.xy,0.))),smoothstep(0.,.06,min(e.x,e.y)));}
#endif
void main(){float z=textureLod(uD,v,0.).r,d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));vec3 r=uCam*vec3((v*2.-1.)*uTan,-1.);float len=length(r);vec3 rd=r/len;
 float tm=min(z>=1.?1e4:d*len,5500.);ivec2 ip=ivec2(gl_FragCoord.xy)&3;int b=ip.x^ip.y;float jt=(float(((b&1)<<3)|((ip.y&1)<<2)|(b&2)|((ip.y&2)>>1))+.5)/16.;
 // penumbra: the jitter also spreads the lookup sideways, the 4x4 blur turns that into a soft edge
 float zc=textureLod(uZC,v+(vec2(ip.yx)-1.5)*2.4/vec2(textureSize(uZC,0)),0.).r;
 float S=0.,W=0.,t0=0.;const float N=float(NS);
 for(float i=0.;i<N;i++){float a=(i+1.)/N,t1=tm*a*sqrt(a),t=mix(t0,t1,jt);vec3 p=uCP+rd*t;
  float w=(t1-t0)*(exp(-max(p.y,0.)*uHzD.y)+.12)*exp(-hazeOD(uCP.y,rd.y,t));float g=cloudSun(p);
  float s=mix(1.,1.-smoothstep(zc*.55,zc*1.6+60.,t/len),uSP.y*(z>=1.?.6:1.));
  // streets inside the built-up area sit in the towers' shade at these sun angles
  vec2 c=p.xz-uCen;s*=mix(1.,smoothstep(-10.,95.,p.y),.75*exp(-dot(c,c)*7e-8));
#ifdef CASC
  s=min(s,min(tap(uS1,uM1,p,uHas.x),tap(uS2,uM2,p,uHas.y)));
#endif
  S+=w*g*s;W+=w;t0=t1;}
 float f=S/max(W,1e-5);f=mix(f,1.25*smoothstep(.10,.80,f),uSP.z);
 // the fan: gaps in the distant bank around the sun. Far away, so it turns with the clouds, not with the jet; each beam has its own width and reach
 vec2 h=vec2(dot(rd,uGX),dot(rd,uGY));float l=length(h),c0=dot(rd,uSunDir);vec2 n=h/max(l,1e-4);float a=l/max(c0,.05);
 float n1=textureLod(uNoise,vec3(n*.62+.5,uFan),0.).a,n2=textureLod(uNoise,vec3(n.yx*1.55+.2,uFan*1.7+.4),0.).a,n3=textureLod(uNoise,vec3(n*.34+.1,uFan+.6),0.).a;
 float fan=smoothstep(.36,.64,n1*.62+n2*.38),reach=exp(-a/(.35+1.5*smoothstep(.3,.7,n3)));fan=.16+1.75*fan*mix(.45,1.,reach);
 f*=mix(1.,fan,uSP.z*smoothstep(.015,.10,l)*smoothstep(-.25,.35,c0));
 o=vec4(f,min(d,3e4),0.,1.);}`;
// the 4x4 jitter pattern averages out exactly in a 4x4 box
const BLUR=/*glsl*/`uniform sampler2D uA;in vec2 v;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(uA,0)-1;vec2 c=texelFetch(uA,p,0).rg;float s=0.,w=0.;
 for(int y=-1;y<3;y++)for(int x=-1;x<3;x++){vec2 t=texelFetch(uA,clamp(p+ivec2(x,y)*ST,ivec2(0),m),0).rg;float k=max(1e-3,1.-abs(t.g-c.g)/(.12*c.g+4.));s+=t.r*k;w+=k;}o=vec4(s/w,c.g,0.,1.);}`;
export function createShafts(ctx,L,sky){
  const q=ctx.q,r=ctx.renderer,[DIV,NS]=q.shaft??(q.detail>=2?[2,20]:q.detail>0?[3,14]:[4,9]),O={type:THREE.HalfFloatType,format:THREE.RGFormat,depthBuffer:false};
  const rt=[0,1].map(()=>new THREE.WebGLRenderTarget(4,4,{...O,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter})),out=[0,1].map(()=>new THREE.WebGLRenderTarget(4,4,O));
  const v=x=>({value:x}),nf=new THREE.Vector2(),tan=new THREE.Vector2(),sunUV=new THREE.Vector2(),V=new THREE.Vector3(),casc=q.detail>0,dummy=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);dummy.needsUpdate=true;
  const sw={uD:v(null),uSunUV:v(sunUV),uNF:v(nf),uStep:v(1),uFirst:v(1),uSkip:v(30)},mu={...L.hz,uD:v(null),uZC:v(null),uNF:v(nf),uTan:v(tan),uCam:v(new THREE.Matrix3()),uCP:v(new THREE.Vector3()),...sky.beam,uSP:v(new THREE.Vector4()),uFan:v(0),uCen:v(new THREE.Vector2()),
    uS1:v(dummy),uS2:v(dummy),uM1:v(new THREE.Matrix4()),uM2:v(new THREE.Matrix4()),uHas:v(new THREE.Vector2())},bu={uA:v(null)};
  const pS=fsPass(SWEEP,sw),pM=fsPass(MARCH,mu,{defines:{NS,...(casc&&{CASC:1})}}),pB=fsPass(BLUR,bu,{defines:{ST:1}}),pB2=fsPass(BLUR,bu,{defines:{ST:2}});
  for(const u of[sw.uD,mu.uD,mu.uZC,bu.uA])u.value=dummy;
  const S={warm(t){for(const p of[pS,pM,pB,pB2])p.render(r,t)},out:out[0],texture:out[0].texture,on:false,nf,tan,cam:mu.uCam,cp:mu.uCP,render(src){const c=ctx.camera,w=ctx.weather,W=Math.max(8,Math.ceil(src.width/DIV)),H=Math.max(8,Math.ceil(src.height/DIV));if(rt[0].width!==W||rt[0].height!==H)for(const t of[...rt,...out])t.setSize(W,H);
    nf.set(c.near,c.far);tan.y=Math.tan(c.fov*Math.PI/360)/c.zoom;tan.x=tan.y*c.aspect;mu.uCam.value.setFromMatrix4(c.matrixWorld);mu.uCP.value.setFromMatrixPosition(c.matrixWorld);
    S.on=w.sunI>.01&&!ctx.cut.rays;if(!S.on)return;
    V.copy(ctx.uniforms.uSunDir.value).transformDirection(c.matrixWorldInverse.copy(c.matrixWorld).invert());const front=Math.min(1,Math.max(0,(-V.z-.08)/.25));
    const j=ctx.jet?.state?.position;sw.uSkip.value=j&&ctx.jet.object?.visible!==false?Math.min(90,j.distanceTo(c.position)+14):3;
    if(front>0){sunUV.set(-V.x/V.z/tan.x*.5+.5,-V.y/V.z/tan.y*.5+.5);sw.uD.value=src.depthTexture;sw.uFirst.value=1;sw.uStep.value=1;pS.render(r,rt[0]);sw.uFirst.value=0;sw.uD.value=rt[0].texture;sw.uStep.value=6;pS.render(r,rt[1]);sw.uD.value=rt[1].texture;sw.uStep.value=36;pS.render(r,rt[0])}
    mu.uD.value=src.depthTexture;mu.uZC.value=rt[0].texture;mu.uSP.value.set(1/sky.D,front*.85,Math.min(1,w.rays*1.15),0);mu.uFan.value=(ctx.time*.0016)%1;mu.uCen.value.set(-ctx.origin.x,-ctx.origin.z);
    if(casc){const l=ctx.buildings?.cascades,a=l&&(l[1]||l[0]),b=l&&l[2],h=mu.uHas.value;const ok=x=>x?.shadow?.map?.texture&&x.shadow.map.texture.format===THREE.RGBAFormat;h.set(ok(a)?1:0,ok(b)?1:0);mu.uS1.value=h.x?a.shadow.map.texture:dummy;mu.uS2.value=h.y?b.shadow.map.texture:dummy;if(h.x)mu.uM1.value.copy(a.shadow.matrix);if(h.y)mu.uM2.value.copy(b.shadow.matrix)}
    pM.render(r,out[1]);bu.uA.value=out[1].texture;pB.render(r,out[0]);if(q.detail>0){bu.uA.value=out[0].texture;pB2.render(r,out[1]);S.texture=out[1].texture}else S.texture=out[0].texture}};
  return S}
