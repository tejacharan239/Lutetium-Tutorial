// scene (MSAA, HDR, depth; alpha = wet reflectivity) -> AO + wet-street reflections -> atmos.composite -> smoke -> camera motion blur -> bloom -> grade+tonemap -> FXAA -> sharp upscale to the screen + grain
// Phones and tablets (q.tile) draw the same picture with fewer passes: their chips keep a small tile of the picture in fast memory, and every pass over the whole
// picture means writing it to main memory and reading it back. There AO and reflections are laid on inside atmos.composite, motion blur and grading are one pass,
// and the targets after the scene hold 4 bytes per pixel instead of 8.
import * as THREE from 'three';
import {LITFN} from '../atmos/lit.js';
const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',HF=THREE.HalfFloatType;
const DEPTH=/*glsl*/`uniform sampler2D tD;uniform vec2 uNF;float lin(float z){return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}`;
const IGN='float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';

const AO=/*glsl*/`varying vec2 v;uniform vec2 uPx,uTan;uniform mat4 uP;${DEPTH}${IGN}
vec3 P(vec2 u){float d=lin(texture2D(tD,u).r);return vec3((u*2.-1.)*uTan*d,-d);}
void main(){float z=texture2D(tD,v).r;vec3 p=P(v);if(z>=1.||-p.z>420.){gl_FragColor=vec4(1.,min(-p.z,6e4),0.,1.);return;}
 vec3 a=P(v+vec2(uPx.x,0.))-p,b=p-P(v-vec2(uPx.x,0.)),c=P(v+vec2(0.,uPx.y))-p,e=p-P(v-vec2(0.,uPx.y));
 vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
 float R=mix(1.2,9.,smoothstep(10.,220.,-p.z)),r=clamp(R/(-p.z)/uTan.y*.5,uPx.y*2.,.16),ph=ign(gl_FragCoord.xy)*6.2832,o=0.;
 for(int i=0;i<10;i++){float f=(float(i)+.5)/10.,A=ph+float(i)*2.39996;vec2 q=vec2(cos(A)*uTan.y/uTan.x,sin(A))*sqrt(f)*r;vec3 d=P(v+q)-p;float l=dot(d,d);
  o+=max(dot(d,n)-.012*-p.z*.12-.02,0.)/(l+.05*R)*max(0.,1.-l/(R*R*1.6));}
 o=max(0.,1.-o*R*.38);gl_FragColor=vec4(mix(o,1.,smoothstep(240.,400.,-p.z)),min(-p.z,6e4),0.,1.);}`;
const AOBLUR=/*glsl*/`varying vec2 v;uniform sampler2D tA;uniform vec2 uPx;void main(){vec4 c=texture2D(tA,v);float s=0.,w=0.;for(int y=-2;y<=1;y++)for(int x=-2;x<=1;x++){vec2 t=texture2D(tA,v+(vec2(x,y)+.5)*uPx).rg;float k=max(0.,1.-abs(t.g-c.g)/(.03*c.g+.2));s+=t.r*k;w+=k;}gl_FragColor=vec4(w>.01?s/w:c.r,c.g,0.,1.);}`;
// Reflections in wet ground: marches the depth buffer about the vertical. The lit image carries 1-reflectivity in alpha.
const SSR=/*glsl*/`varying vec2 v;uniform sampler2D tC;uniform vec2 uTan;uniform vec3 uUp;${DEPTH}
void main(){float m=1.-texture2D(tC,v).a,z=texture2D(tD,v).r;gl_FragColor=vec4(0.);if(m<.01||z>=1.)return;float d=lin(z);if(d>900.)return;
 vec3 p=vec3((v*2.-1.)*uTan*d,-d),R=reflect(normalize(p),uUp);if(dot(R,uUp)<.004)return;p+=uUp*(.02+d*.0008);
 float t=.35+d*.012,pt=0.;vec2 u=v;float hit=0.;
 for(int i=0;i<STEPS;i++){vec3 q=p+R*t;if(q.z>-.3)break;u=q.xy/(-q.z*uTan)*.5+.5;if(u.x<0.||u.x>1.||u.y>1.||u.y<0.)break;float e=-q.z-lin(texture2D(tD,u).r);
  if(e>0.){if(e<(t-pt)*1.6+.6){float a=pt,b=t;for(int k=0;k<5;k++){float h=(a+b)*.5;q=p+R*h;u=q.xy/(-q.z*uTan)*.5+.5;if(-q.z>lin(texture2D(tD,u).r))b=h;else a=h;}hit=1.;break;}}pt=t;t=t*1.24+.12;}
 if(hit<.5)return;vec2 e=min(u,1.-u);float f=smoothstep(0.,.06,min(e.x,e.y));gl_FragColor=vec4(min(texture2D(tC,u).rgb,vec3(40.)),f);}`;
const LIT=LITFN+/*glsl*/`varying vec2 v;uniform sampler2D tC,tA,tS;uniform vec2 uPx,uOn;void main(){gl_FragColor=vec4(litUp(tC,tA,tS,v,uPx,uOn),1.);}`;
// Reprojection of depth through last frame's camera. The jet (near depth) is left sharp and is not smeared into the background.
const MBFN=/*glsl*/`uniform mat4 uRe;uniform float uAmt,uNear;uniform vec2 uRes;${DEPTH}${IGN}
// px: length of the blur in pixels; below .7 the picture is left alone
vec3 blurred(sampler2D C,vec2 v,float boost,out float px){vec2 c=v-.5;float r2=dot(c,c);float z=texture2D(tD,v).r,d=lin(z);
 vec4 q=uRe*vec4(v*2.-1.,min(z,.99999)*2.-1.,1.);vec2 vel=(v-(q.xy/q.w*.5+.5))*uAmt;if(q.w<=0.)vel=vec2(0.);
 float l=length(vel*vec2(uRes.x/uRes.y,1.));vel*=min(1.,.022/max(l,1e-5));float bg=smoothstep(uNear,uNear*1.5,d);vel*=bg;
 vel+=c*boost*r2*.055*bg;
 px=length(vel*uRes);vec3 s=texture2D(C,v).rgb;if(px<.7)return min(s,vec3(200.));
 float w=1.,j=(ign(gl_FragCoord.xy)-.5)*JIT;s/=1.+max(s.r,max(s.g,s.b))*.05;
 for(int i=0;i<TAPS;i++){vec2 u=v+vel*((float(i)+.5+j)/float(TAPS)-.5);float k=step(uNear*1.25,lin(texture2D(tD,u).r));vec3 t=texture2D(C,u).rgb;s+=t/(1.+max(t.r,max(t.g,t.b))*.05)*k;w+=k;}
 s/=w;s/=max(1.-max(s.r,max(s.g,s.b))*.05,.05);return min(s,vec3(200.));}`;
const MB=MBFN+/*glsl*/`varying vec2 v;uniform sampler2D tC;uniform float uBoost;void main(){float px;gl_FragColor=vec4(blurred(tC,v,uBoost,px),1.);}`;
const DOWN=/*glsl*/`varying vec2 v;uniform sampler2D tC;uniform vec2 uPx;uniform float uFirst;vec3 s(float x,float y){return min(texture2D(tC,v+vec2(x,y)*uPx).rgb,vec3(60.));}
float k(vec3 c){return 1./(1.+max(c.r,max(c.g,c.b)));}
void main(){vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.),j=s(-1.,1.),l=s(1.,1.),m=s(-1.,-1.),n=s(1.,-1.);
 vec3 A=(j+l+m+n)*.25,B=(a+b+d+e)*.25,C=(b+c+e+f)*.25,D=(d+e+g+h)*.25,E=(e+f+h+i)*.25;
 if(uFirst>.5){float ka=k(A)*.5,kb=k(B)*.125,kc=k(C)*.125,kd=k(D)*.125,ke=k(E)*.125;gl_FragColor=vec4((A*ka+B*kb+C*kc+D*kd+E*ke)/(ka+kb+kc+kd+ke),1.);}
 else gl_FragColor=vec4(A*.5+(B+C+D+E)*.125,1.);}`;
const UP=/*glsl*/`varying vec2 v;uniform sampler2D tC,tB;uniform vec2 uPx;uniform float uMix;vec3 s(float x,float y){return texture2D(tC,v+vec2(x,y)*uPx).rgb;}
void main(){vec3 u=(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.)+2.*(s(0.,1.)+s(-1.,0.)+s(1.,0.)+s(0.,-1.))+4.*s(0.,0.))/16.;gl_FragColor=vec4(mix(texture2D(tB,v).rgb,u,uMix),1.);}`;
const GRADE=/*glsl*/`varying vec2 v;
#ifdef MERGED
${MBFN}
#endif
uniform sampler2D tC,tB,tE;uniform float uExp,uBloom,uDmg,uFlash,uBoost,uAsp,uSat,uCon,uWhite;uniform vec3 uLo,uHi;
// AgX (Troy Sobotka), minimal polynomial fit, with a mild film look
vec3 agx(vec3 c){const mat3 I=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
 c=I*c;c=clamp((log2(max(c,vec3(1e-10)))+12.47393)/(4.026069+12.47393),0.,1.);vec3 x=c*c,y=x*x;return 15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;}
vec3 agxEotf(vec3 c){const mat3 O=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return O*c;}
void main(){vec2 c=v-.5;float r2=dot(c*vec2(uAsp,1.),c*vec2(uAsp,1.))/(.25*(uAsp*uAsp+1.));
 float ca=.0006+.004*uBoost*r2+.006*uDmg*r2;
#ifdef MERGED
 // colour fringes only where the picture is sharp: at rest they are a third of a pixel at most, and where it is blurred nobody can see them
 float px;vec3 h=blurred(tC,v,uBoost,px);if(px<.7&&uBoost+uDmg>.02){h.r=min(texture2D(tC,v-c*ca).r,200.);h.b=min(texture2D(tC,v+c*ca).b,200.);}
#else
 vec3 h=vec3(texture2D(tC,v-c*ca).r,texture2D(tC,v).g,texture2D(tC,v+c*ca).b);
#endif

 vec3 b=texture2D(tB,v).rgb;h=mix(h,b,uBloom);h+=max(b-h*.6,0.)*vec3(.045,.011,.002);// halation: light scattered back through the film base
h+=vec3(1.,.72,.42)*uFlash*(1.4-r2*.5);
 h*=uExp*texture2D(tE,vec2(.5)).r*(1.-.30*r2*r2-.12*r2);h=mix(h,h*vec3(.62,.16,.11)+vec3(.05,.004,.0),uDmg*smoothstep(.12,.9,r2)*.9);
 float pk=max(h.r,max(h.g,h.b));if(pk>1.4)h*=(1.4+(pk-1.4)/(1.+(pk-1.4)*.3))/pk;// long shoulder: glare keeps its colour
 vec3 t=agx(max(h,0.));float l=dot(t,vec3(.2126,.7152,.0722));
 t=pow(max(t,0.),vec3(uCon));t*=uWhite;t=mix(t,1.-exp(-(t-.8)/.2)*.2,step(.8,t));t*=mix(uLo,uHi,smoothstep(.08,.62,l));l=dot(t,vec3(.2126,.7152,.0722));t=l+(t-l)*(uSat-.45*uDmg*r2);
 t=agxEotf(t);t=clamp(t,0.,1.);gl_FragColor=vec4(t,dot(t,vec3(.299,.587,.114)));}`;
// one texel of adapted exposure: log average of a small bloom level, slow, and only part-way towards the key
const ADAPT=/*glsl*/`uniform sampler2D tB,tP;uniform float uK,uKey;void main(){float s=0.,w=0.;for(int y=0;y<7;y++)for(int x=0;x<7;x++){vec2 u=(vec2(x,y)+.5)/7.;float g=1.-.5*abs(u.x-.5)-.35*u.y;vec3 c=texture2D(tB,u).rgb;s+=g*log2(clamp(dot(c,vec3(.25,.6,.15)),.004,6.));w+=g;}
 float e=clamp(exp2((log2(uKey)-s/w)*.42),.55,1.9),p=texture2D(tP,vec2(.5)).r;gl_FragColor=vec4(p>.01&&p<9.?mix(p,e,uK):e);}`;
const FXAA=/*glsl*/`varying vec2 v;uniform sampler2D tC;uniform vec2 uPx;uniform float uT;
#define L(o) textureLod(tC,p+(o)*uPx,0.).a
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 aa(vec2 p){vec4 M=textureLod(tC,p,0.);float m=M.a,n=L(vec2(0,1)),s=L(vec2(0,-1)),e=L(vec2(1,0)),w=L(vec2(-1,0));float mx=max(m,max(max(n,s),max(e,w))),mn=min(m,min(min(n,s),min(e,w))),R=mx-mn;
 if(R<max(.02,mx*.07))return M.rgb;
 float nw=L(vec2(-1,1)),ne=L(vec2(1,1)),sw=L(vec2(-1,-1)),se=L(vec2(1,-1));
 float eh=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m)+abs(ne+se-2.*e),ev=abs(nw+ne-2.*n)+2.*abs(e+w-2.*m)+abs(sw+se-2.*s);bool H=eh>=ev;
 float l1=H?s:w,l2=H?n:e,g1=abs(l1-m),g2=abs(l2-m),st=H?uPx.y:uPx.x,gs=.25*max(g1,g2),la;if(g1>=g2){st=-st;la=.5*(l1+m);}else la=.5*(l2+m);
 vec2 u=p;if(H)u.y+=st*.5;else u.x+=st*.5;vec2 o=H?vec2(uPx.x,0.):vec2(0.,uPx.y),a=u-o,b=u+o;float da=0.,db=0.;bool ra=false,rb=false;
 for(int i=0;i<9;i++){if(!ra)da=textureLod(tC,a,0.).a-la;if(!rb)db=textureLod(tC,b,0.).a-la;ra=abs(da)>=gs;rb=abs(db)>=gs;if(ra&&rb)break;float k=i<4?1.:i<6?2.:4.;if(!ra)a-=o*k;if(!rb)b+=o*k;}
 float xa=H?p.x-a.x:p.y-a.y,xb=H?b.x-p.x:b.y-p.y;bool near=xa<xb;float off=-min(xa,xb)/(xa+xb)+.5;bool good=((near?da:db)<0.)!=(m-la<0.);off=good?off:0.;
 float av=(2.*(n+s+e+w)+nw+ne+sw+se)/12.,sp=clamp(abs(av-m)/R,0.,1.);sp=(-2.*sp+3.)*sp*sp;off=max(off,sp*sp*.6);
 vec2 f=p;if(H)f.y+=off*st;else f.x+=off*st;return textureLod(tC,f,0.).rgb;}
void main(){vec3 c=aa(v);
#ifdef GRAIN
 float l=dot(c,vec3(.3,.6,.1));vec2 g=gl_FragCoord.xy+fract(uT*vec2(7.13,3.71))*911.;float n=h(g)+h(g+37.7)-1.;
 c+=n*(.007+.016*(1.-l)*sqrt(max(l,0.)))+(h(g+91.3)-.5)/255.;
#endif
 gl_FragColor=vec4(c,1.);}`;
// Upscale to the screen: Catmull-Rom in 9 bilinear taps, contrast-limited sharpening, then grain at screen resolution.
const UPS=/*glsl*/`varying vec2 v;uniform sampler2D tC;uniform vec2 uRes;uniform float uT,uSharp;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
#define S(x,y) textureLod(tC,vec2(x,y)*i,0.).rgb
void main(){vec2 i=1./uRes,p=v*uRes,c=floor(p-.5)+.5,f=p-c,a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),d=f*(.5+f*(2.-1.5*f)),e=f*f*(-.5+.5*f),m=b+d,q=c+d/m,l=c-1.,r=c+2.;
 vec3 n=S(q.x,l.y),s=S(q.x,r.y),w=S(l.x,q.y),t=S(r.x,q.y),o=S(q.x,q.y);
 vec3 k=S(l.x,l.y)*a.x*a.y+n*m.x*a.y+S(r.x,l.y)*e.x*a.y+w*a.x*m.y+o*m.x*m.y+t*e.x*m.y+S(l.x,r.y)*a.x*e.y+s*m.x*e.y+S(r.x,r.y)*e.x*e.y;
 vec3 lo=min(o,min(min(n,s),min(w,t))),hi=max(o,max(max(n,s),max(w,t)));k+=(k-(n+s+w+t)*.25)*uSharp;k=clamp(k,mix(lo,k,.12),mix(hi,k,.12));k=max(k,0.);
 float u=dot(k,vec3(.3,.6,.1));vec2 g=gl_FragCoord.xy+fract(uT*vec2(7.13,3.71))*911.;float z=h(g)+h(g+37.7)-1.;
 k+=z*(.007+.014*(1.-u)*sqrt(max(u,0.)))+(h(g+91.3)-.5)/255.;gl_FragColor=vec4(k,1.);}`;

// The many samples per pixel are of no use once they are averaged: say so, or the phone writes all of them to main memory (48 bytes per pixel at 4 samples).
function dropSamples(renderer,rt){const gl=renderer.getContext(),f=renderer.properties.get(rt).__webglMultisampledFramebuffer;if(!f)return;renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER,f);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0,gl.DEPTH_ATTACHMENT]);renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER,null)}
// MSAA on half-float targets with a resolved depth texture is optional in WebGL2 and has been buggy on some phones: draw one and look.
function msaaWorks(renderer,n,drop){const gl=renderer.getContext();try{const s=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);if(!s||s[0]<n)return false;
  const D=new THREE.DepthTexture(8,8,THREE.UnsignedIntType);D.minFilter=D.magFilter=THREE.NearestFilter;const a=new THREE.WebGLRenderTarget(8,8,{type:HF,samples:n,depthTexture:D}),b=new THREE.WebGLRenderTarget(4,4,{depthBuffer:false});
  const g=new THREE.PlaneGeometry(2,2),c=new THREE.Camera(),m=new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:'void main(){gl_FragColor=vec4(3.,.5,.25,1.);}'}),r=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{a:{value:a.texture},d:{value:D}},vertexShader:VS,fragmentShader:'varying vec2 v;uniform sampler2D a,d;void main(){vec3 c=texture2D(a,v).rgb;gl_FragColor=vec4(c.r/4.,texture2D(d,v).r,c.g,1.);}'}),o=new THREE.Mesh(g,m);o.frustumCulled=false;
  while(gl.getError());renderer.setRenderTarget(a);renderer.clear();renderer.render(o,c);if(drop)dropSamples(renderer,a);o.material=r;renderer.setRenderTarget(b);renderer.render(o,c);const px=new Uint8Array(4);renderer.readRenderTargetPixels(b,1,1,1,1,px);renderer.setRenderTarget(null);
  const ok=gl.getError()===0&&Math.abs(px[0]-191)<6&&Math.abs(px[1]-128)<6&&Math.abs(px[2]-128)<6;a.dispose();b.dispose();D.dispose();g.dispose();m.dispose();r.dispose();return ok}catch(e){console.warn('msaa test',e);return false}}

// 11-11-10 bit colour: half the memory of half-float, no alpha, no negative values. Drawable almost everywhere, but look before relying on it.
const PACKED={format:THREE.RGBFormat,type:HF,internalFormat:'R11F_G11F_B10F'};
function packedWorks(renderer){const gl=renderer.getContext();try{const a=new THREE.WebGLRenderTarget(8,8,{...PACKED,depthBuffer:false,generateMipmaps:false}),b=new THREE.WebGLRenderTarget(4,4,{depthBuffer:false}),g=new THREE.PlaneGeometry(2,2),c=new THREE.Camera(),vs=VS,
  m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,vertexShader:vs,fragmentShader:'void main(){gl_FragColor=vec4(1.5,.25,.125,.5);}'}),r=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{a:{value:a.texture}},vertexShader:vs,fragmentShader:'varying vec2 v;uniform sampler2D a;void main(){vec3 c=texture2D(a,v).rgb;gl_FragColor=vec4(c.r/4.,c.g,c.b,1.);}'}),o=new THREE.Mesh(g,m);o.frustumCulled=false;
  while(gl.getError());const ac=renderer.autoClear;renderer.setRenderTarget(a);renderer.clear();renderer.autoClear=false;renderer.render(o,c);renderer.render(o,c);renderer.autoClear=ac;o.material=r;renderer.setRenderTarget(b);renderer.render(o,c);const px=new Uint8Array(4);renderer.readRenderTargetPixels(b,1,1,1,1,px);renderer.setRenderTarget(null);
  // twice 1.5 .25 .125 over half of what was there: 2.25 .375 .1875
  const ok=gl.getError()===0&&Math.abs(px[0]-143)<6&&Math.abs(px[1]-96)<6&&Math.abs(px[2]-48)<6;a.dispose();b.dispose();g.dispose();m.dispose();r.dispose();return ok}catch(e){console.warn('packed colour test',e);return false}}

export function createPipeline(ctx,light){const{renderer,scene,camera,q}=ctx;
  const ask=ctx.params?.get('msaa'),want=ask!==null&&ask!==undefined?+ask:q.msaa??(q.pixelRatio>1.5?2:4),drop=want>0&&msaaWorks(renderer,want,true),samples0=want&&(drop||msaaWorks(renderer,want))?want:0,ssr=q.detail>0,tile=!!q.tile,packed=tile&&packedWorks(renderer);
  let samples=samples0;const RT=(o={})=>new THREE.WebGLRenderTarget(4,4,{type:HF,depthBuffer:false,...o});
  const rt=RT({depthBuffer:true,samples,depthTexture:new THREE.DepthTexture(4,4,THREE.UnsignedIntType)});rt.depthTexture.minFilter=rt.depthTexture.magFilter=THREE.NearestFilter;
  const post=packed?PACKED:{},two={format:THREE.RGFormat},rA=tile?null:RT(),rB=RT(post),ao1=q.ao?RT(two):null,ao2=q.ao?RT(two):null,ldr=RT({type:THREE.UnsignedByteType}),ldr2=RT({type:THREE.UnsignedByteType}),NB=6,dn=[],up=[];
  if(q.bloom)for(let i=0;i<NB;i++){dn.push(RT(post));if(i<NB-1)up.push(RT(post))}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([0,0,2,0,0,2]),2));
  const cam=new THREE.Camera(),tri=new THREE.Mesh(geo);tri.frustumCulled=false;
  const mat=(fs,u,defines)=>{const m=new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:fs,depthTest:false,depthWrite:false,blending:THREE.NoBlending,...(defines&&{defines}),uniforms:{}});for(const k in u)m.uniforms[k]={value:u[k]};return m};
  const V2=THREE.Vector2,nf=new V2(.5,9000),res=new V2(1,1),px=new V2(1,1),pxh=new V2(1,1),tan=new V2(1,1),D=rt.depthTexture;
  const mAO=mat(AO,{tD:D,uNF:nf,uPx:pxh,uTan:tan}),mAB=mat(AOBLUR,{tA:ao1?.texture,uPx:pxh}),rs=ssr?RT():null,mSS=mat(SSR,{tC:rt.texture,tD:D,uNF:nf,uTan:tan,uUp:new THREE.Vector3()},{STEPS:q.detail>1?24:18}),mAM=mat(LIT,{tC:rt.texture,tA:ao2?.texture,tS:rs?.texture,uPx:pxh,uOn:new V2()});
  const near1={minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter},ex=[RT(near1),RT(near1)];let exI=0,exT=-1,exCut=true;for(const e of ex)e.setSize(1,1);
  const MBD={TAPS:q.detail>1?10:9,JIT:q.detail>1?'1.':'.35'},mMB=mat(MB,{tC:null,tD:D,uNF:nf,uRe:new THREE.Matrix4(),uAmt:0,uNear:45,uBoost:0,uRes:res},MBD),mD=mat(DOWN,{tC:null,uPx:new V2(),uFirst:0}),mU=mat(UP,{tC:null,tB:null,uPx:new V2(),uMix:.6});
  const mX=mat(ADAPT,{tB:null,tP:null,uK:1,uKey:.2}),mG=mat(GRADE,{tC:null,tB:null,tE:null,uSat:1.1,uCon:1.16,uWhite:1,uLo:new THREE.Vector3(1,1,1),uHi:new THREE.Vector3(1,1,1),uExp:1,uBloom:.09,uDmg:0,uFlash:0,uBoost:0,uAsp:1.78,...(tile&&{tD:D,uNF:nf,uRe:new THREE.Matrix4(),uAmt:0,uNear:45,uRes:res})},tile?{MERGED:1,...MBD}:undefined),uM=(tile?mG:mMB).uniforms,mF=mat(FXAA,{tC:ldr.texture,uPx:px,uT:0},{GRAIN:1}),mF2=mat(FXAA,{tC:ldr.texture,uPx:px,uT:0}),mS=mat(UPS,{tC:ldr2.texture,uRes:res,uT:0,uSharp:.35});let scaled=false;
  const pass=(m,dst)=>{tri.material=m;renderer.setRenderTarget(dst);renderer.render(tri,cam)};
  const curVP=new THREE.Matrix4(),prevVP=new THREE.Matrix4(),curPos=new THREE.Vector3(),prevPos=new THREE.Vector3(1e9,0,0),view=new THREE.Matrix4(),inv=new THREE.Matrix4();let shutter=0;
  // what the atmosphere draws from; lit: occlusion and reflections it has to lay over the scene itself (tile only)
  const src={texture:(rA||rt).texture,depthTexture:D,width:4,height:4,isWebGLRenderTarget:true,smoke:null,lit:tile&&(q.ao||ssr)?{ao:ao2?.texture||null,refl:rs?.texture||null,on:mAM.uniforms.uOn.value,px:pxh}:null};
  const P={fx:{damage:0,boost:0,flash:0},exposure:1.4,autoExposure:1,bloom:.10,motionBlur:1,occlusion:true,rt,samples,packed,drop,
    setSize(w,h,ow=w,oh=h){w=Math.max(8,w|0);h=Math.max(8,h|0);scaled=ow>w+1||oh>h+1;if(scaled)ldr2.setSize(w,h);rt.setSize(w,h);rA?.setSize(w,h);rB.setSize(w,h);ldr.setSize(w,h);src.width=w;src.height=h;res.set(w,h);px.set(1/w,1/h);const hw=w+1>>1,hh=h+1>>1;pxh.set(1/hw,1/hh);ao1?.setSize(hw,hh);ao2?.setSize(hw,hh);rs?.setSize(hw,hh);
      let a=w,b=h;for(let i=0;i<dn.length;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);dn[i].setSize(a,b);up[i]?.setSize(a,b)}},
    // called from update(dt): remembers the last two cameras, dt=0 is a cut
    track(dt){prevVP.copy(curVP);prevPos.copy(curPos);view.copy(camera.matrixWorld).invert();curVP.multiplyMatrices(camera.projectionMatrix,view);curPos.copy(camera.position);
      shutter=dt>0&&prevPos.distanceToSquared(curPos)<60*60?.32*Math.min(1,(1/60)/dt):0},
    shift(dx,dz){// both remembered cameras move with the world
      const T=inv.makeTranslation(-dx,0,-dz);curVP.multiply(T);prevVP.multiply(T);curPos.x+=dx;curPos.z+=dz;prevPos.x+=dx;prevPos.z+=dz},
    cut(){prevPos.set(1e9,0,0);curPos.set(1e9,0,0);shutter=0;exCut=true},
    render(){const fx=P.fx,W=ctx.weather,cut=ctx.cut;{const n=cut.msaa?0:samples0;if(n!==samples){samples=P.samples=n;rt.dispose();rt.samples=n}}
      const grade=()=>{// exposure and colour follow the weather: cold storm -> warm dawn -> neutral morning
        const g=mG.uniforms,w=W.sunI,storm=Math.min(1,Math.max(0,1-w*1.6-Math.max(0,W.ambient-.45)*1.4)),dawn=Math.min(1,w*1.3)*Math.min(1,Math.max(0,(13.5-W.sunElev)/6)),m=Math.max(0,1-storm-dawn),mix=(a,b,c)=>a*storm+b*dawn+c*m;
        g.uLo.value.set(mix(.90,.97,.97),mix(.99,.965,.975),mix(1.12,1.12,1.09));g.uHi.value.set(mix(1.0,1.025,1.012),1,mix(1.0,.965,.985));g.uSat.value=mix(1.04,1.24,1.24);g.uCon.value=mix(1.28,1.84,1.84);g.uWhite.value=mix(1.02,1.12,1.13);P.gradeExposure=mix(1.28,2.05,2.05);
        const t=ctx.time,dt=Math.max(0,Math.min(.25,t-exT));if(exCut||dt>0||exT<0){exT=t;mX.uniforms.tB.value=(dn[3]||rB).texture;mX.uniforms.tP.value=ex[exI].texture;mX.uniforms.uK.value=exCut?1:1-Math.exp(-dt*.7);mX.uniforms.uKey.value=mix(.135,.26,.28);exI^=1;pass(mX,ex[exI]);exCut=false}g.tE.value=ex[exI].texture};light.beforeRender();nf.set(camera.near,camera.far);tan.y=Math.tan(camera.fov*Math.PI/360)/camera.zoom;tan.x=tan.y*camera.aspect;
      renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,camera);if(drop&&samples)dropSamples(renderer,rt);
      const ao=q.ao&&!cut.ao&&P.occlusion&&!(ctx.auto?.level>1);let s=rt;if(ao){pass(mAO,ao1);pass(mAB,ao2)}
      const wet=ssr&&!cut.refl&&ctx.weather.wet>.02;if(ssr){const e=camera.matrixWorldInverse.elements;mSS.uniforms.uUp.value.set(e[4],e[5],e[6]);if(wet)pass(mSS,rs);else if(P._ssr){renderer.setRenderTarget(rs);renderer.clear()}P._ssr=wet}
      mAM.uniforms.uOn.value.set(ao?1:0,wet?1:0);if(tile)s=src;else if(ao||wet){pass(mAM,rA);s=src}
      if(tile)src.smoke=ctx.smoke?.layer?.(D,res.x,res.y)||null; // drawn smaller and laid on by the atmosphere pass
      let out=ctx.atmos.composite(s,rB)||s;ctx.smoke?.draw(out,D);
      inv.copy(curVP).invert();uM.uRe.value.multiplyMatrices(prevVP,inv);uM.uAmt.value=shutter*P.motionBlur;
      const j=ctx.jet?.state?.position;uM.uNear.value=j&&ctx.jet.object?.visible!==false&&!ctx.freeCam?Math.min(160,j.distanceTo(camera.position)+11):6;
      if(!tile){const dst=out.texture===rA.texture?rB:rA;uM.tC.value=out.texture;uM.uBoost.value=fx.boost;pass(mMB,dst);out=dst}
      if(dn.length){mD.uniforms.uFirst.value=1;let t=out,w=res.x,h=res.y;for(const d of dn){mD.uniforms.tC.value=t.texture;mD.uniforms.uPx.value.set(1/w,1/h);pass(mD,d);mD.uniforms.uFirst.value=0;t=d;w=d.width;h=d.height}
        for(let i=NB-2;i>=0;i--){mU.uniforms.tC.value=t.texture;mU.uniforms.tB.value=dn[i].texture;mU.uniforms.uPx.value.set(1/t.width,1/t.height);mU.uniforms.uMix.value=.62;pass(mU,up[i]);t=up[i]}mG.uniforms.tB.value=t.texture}
      grade();
      const g=mG.uniforms;g.tC.value=out.texture;if(!dn.length)g.tB.value=out.texture;g.uExp.value=P.exposure*P.gradeExposure;g.uBloom.value=P.bloom;g.uDmg.value=fx.damage;g.uFlash.value=fx.flash;g.uBoost.value=fx.boost;g.uAsp.value=res.x/res.y;pass(mG,ldr);
      if(scaled){pass(mF2,ldr2);mS.uniforms.uT.value=ctx.time%64;pass(mS,null)}else{mF.uniforms.uT.value=ctx.time%64;pass(mF,null)}}};
  return P}
