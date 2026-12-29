import * as THREE from 'three';
import {fsPass} from './util.js';import {SKYMAP} from './glsl.js';
// Dusk atmosphere: numerical Rayleigh + Mie + ozone scattering baked once into a small LUT.
const ATMO=SKYMAP+/*glsl*/`
uniform vec3 uSunDir;in vec2 v;out vec4 o;
const float RG=6360.,RA=6440.;
const vec3 BR=vec3(5.8,13.5,33.1)*1e-3,BO=vec3(.65,1.88,.085)*1e-3;const float BM=.030;
float top(vec3 p,vec3 d,float r){float b=dot(p,d),c=dot(p,p)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.3),max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 od){return BR*od.x+BM*1.1*od.y+BO*od.z;}
vec3 sunT(vec3 p,vec3 s){float L=top(p,s,RA);vec3 od=vec3(0);for(int i=0;i<12;i++){vec3 q=p+s*L*(float(i)+.5)/12.;od+=dens(max(length(q)-RG,0.));}return exp(-ext(od*L/12.));}
void main(){vec3 rd=skyDir(vec2(v.x,max(v.y,.02)));vec3 p=vec3(0,RG+.12,0);
 vec3 s=normalize(vec3(uSunDir.x,uSunDir.y*.30,uSunDir.z)); // light as if the sun were a little lower: richer colour
 float L=min(top(p,rd,RA),320.),t=0.,mu=dot(rd,s);
 float pr=.0597*(1.+mu*mu),g=.76,pm=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 vec3 od=vec3(0),R=vec3(0),M=vec3(0),MS=vec3(0);const int N=48;
 for(int i=0;i<N;i++){float a=float(i)/float(N),b=float(i+1)/float(N);float t0=L*a*a,t1=L*b*b,dt=t1-t0;vec3 q=p+rd*(t0+t1)*.5;float h=max(length(q)-RG,0.);
  vec3 d=dens(h);od+=d*dt*.5;vec3 T=exp(-ext(od));od+=d*dt*.5;vec3 sT=sunT(q,s);
  R+=T*sT*d.x*dt;M+=T*sT*d.y*dt;MS+=T*(BR*d.x+BM*d.y)*dt*(sunT(vec3(0,RG+max(h,6.),0),s)*.55+vec3(.10,.15,.24)*.35);}
 vec3 ray=R*BR*pr*20.,mie=M*BM*pm*20.,ms=MS*.85;
 vec3 c=ray+mie+ms;
 // soot-laden city air: takes brightness off the horizon and greys the anti-solar side
 float hz=exp(-max(rd.y,0.)*9.);float away=smoothstep(.75,-.6,mu);
 c=mix(c,dot(c,vec3(.3,.5,.2))*vec3(.80,.92,1.10),hz*away*.75);
 c*=1.-.34*hz*(1.-.45*smoothstep(.6,1.,mu));
 float lm=dot(mie,vec3(.33))/max(dot(c,vec3(.33)),1e-4);
 c=mix(c,c*vec3(1.05,.86,.66),smoothstep(-.2,.95,mu)*(1.-smoothstep(.0,.5,rd.y)));c*=.62;c/=1.+dot(c,vec3(.3,.5,.2))*.55;c*=mix(vec3(1.),vec3(1.08,.86,.62),smoothstep(.55,1.,mu)*exp(-max(rd.y,0.)*3.));c=mix(c,dot(c,vec3(.3,.5,.2))*mix(vec3(.96,.98,1.02),vec3(1.12,.97,.60),smoothstep(-.1,.8,mu)),.34*exp(-max(rd.y,0.)*7.));c*=1.-.22*exp(-max(rd.y,0.)*14.);o=vec4(c,clamp(lm,0.,.92));}`;
// Clouds, cirrus, smoke pall and distant fire plumes composited over the LUT. rgb radiance, a transmittance toward space (occludes sun disc and stars).
const SKY=SKYMAP+/*glsl*/`
uniform vec3 uSunDir;uniform sampler2D uLUT;uniform highp sampler3D uNoise;in vec2 v;out vec4 o;
float LD=0.,uGap=1.;vec4 n3(vec3 p){return textureLod(uNoise,p,0.);}vec4 n3l(vec3 p,float f){return textureLod(uNoise,p,max(0.,log2(LD*f*64.)));}
float hash(float n){return fract(sin(n*91.345)*47453.5453);}
vec3 C=vec3(0);float T=1.;
void lay(vec3 c,float a){C+=T*c*a;T*=1.-a;}
float cloud(vec3 p,float f){vec4 a=n3(vec3(p.x*.085,p.y*.11,p.z*.055)+.13),b=n3l(p*vec3(.36,.42,.30)+a.xyz*.10,.4);vec4 c=n3l(p*1.35+b.zxy*.05,1.4);
 float cov=smoothstep(.33,.70,a.w*.55+a.y*.55)*uGap;float prof=smoothstep(0.,.25,f)*smoothstep(1.,.35,f);
 return clamp((b.x*.75+b.y*.35-(1.-cov*.62)+ (c.z-.5)*.34)*prof*3.2,0.,1.);}
void main(){vec3 rd=skyDir(v);rd.y=max(rd.y,.0008);vec3 s=uSunDir;float mu=dot(rd,s);
 vec3 sky=texture(uLUT,v).rgb,haze=texture(uLUT,vec2(v.x,min(v.y,.14))).rgb;
 vec3 sunC=vec3(1.,.40,.13)*4.,amb=texture(uLUT,vec2(.5,.8)).rgb*1.3;
 float hg=.30/(pow(1.30-1.12*mu,1.5))+.34;hg=min(hg,3.4);
 // --- giant plumes on the horizon, 4..9 km away: they feed the pall
 for(int i=0;i<7;i++){float fi=float(i),D=3.2+hash(fi+3.)*6.,az=(hash(fi+1.7)-.5)*2.*PI;if(i<4)az=(i<2?-1.:1.)*(.42+hash(fi+11.)*.75);
  vec3 c=vec3(sin(az),0,-cos(az))*D;float ds=dot(vec3(rd.x,0,rd.z)/length(rd.xz),c)/D;if(ds<.2)continue;
  float dist=D/ds,y=rd.y/length(rd.xz)*dist;vec2 e=normalize(vec2(-c.z,c.x));float x=dot(rd.xz/length(rd.xz)*dist-c.xz,e);
  float dir=dot(e,normalize(vec2(5.,1.5)));float H=.55+hash(fi+5.)*1.15,h=y/H;if(h>1.7)continue;
  x-=dir*(.5*pow(max(h,0.),1.5)*H);float r=.05+hash(fi+7.)*.09+(.15+.13*hash(fi+2.))*h*H*(.6+h*.5);x+=r*.35*sin(h*(4.+hash(fi)*4.)+fi);
  vec3 q=vec3(x/r*.22,log(1.+y/.13)*.62+fi*.37,fi*.291);LD=dist*.0022*.62/(.13+max(y,0.));vec4 a=n3l(q,1.),b=n3l(q*2.7+a.xyz*.12,2.7),d=n3l(q*6.5+b.xyz*.1,6.5);
  float sh=1.-abs(x)/r;float den=clamp((sh*1.25+(a.g-.55)*1.1+(b.g-.5)*.8+(d.b-.5)*.35-.12)*3.2,0.,1.)*smoothstep(1.7,.8,h)*smoothstep(.0,.35,y);if(den<=0.)continue;
  float sx=dot(e,normalize(s.xz));vec4 a2=n3(q+vec3(sx*.05,.035,0)),b2=n3l((q+vec3(sx*.04,.03,0))*2.7+a.xyz*.12,2.7);
  float lit=clamp(.38+sx*x/r*.55+((a.g-a2.g)*1.8+(b.g-b2.g)*1.5),0.,1.);
  vec3 cc=amb*.10*(.6+b.g*.6)+sunC*.020*hg*lit*lit*(.55+.6*h)+sunC*.07*hg*pow(1.-den,2.)*den;
  cc+=vec3(1.,.28,.05)*.5*exp(-y*14.)*b.g;
  float ha=1.-exp(-dist*.26*exp(-y*.7));lay(mix(cc,haze,clamp(ha,0.,1.)),den*.97);}
 // --- smoke pall, 0.8..1.4 km
 {float d=1.05/rd.y;LD=d*.0022;if(d<60.&&T>.02){vec3 p=rd*d;float od=0.;vec4 a=n3(vec3(p.x*.035,.3,p.z*.075)),b=n3l(vec3(p.x*.12,.7,p.z*.25)+a.xyz*.12,.25),c=n3l(vec3(p.x*.5,.1,p.z*.9)+b.xyz*.13,.9);
   float cov=smoothstep(.36,.78,a.w*.6+a.y*.45+.10*exp(-d*.12));od=clamp((b.g*.62+b.r*.3+(c.g-.5)*.42-.40+cov*.36)*2.1,0.,1.)*cov;
   float al=(1.-exp(-od*1.7))*(1.-.6*smoothstep(.97,.995,mu));vec3 c0=amb*.34+sunC*.026*hg*(1.2-od)+sunC*vec3(1.,.8,.7)*.03*c.g;
   float ha=1.-exp(-d*.12);lay(mix(c0*vec3(.98,.93,.92),haze,ha),al*.86*smoothstep(60.,25.,d));}}
 // --- broken stratocumulus, 2.2..3.1 km, marched
 {float y0=2.2,y1=3.1,d0=y0/rd.y,d1=min(y1/rd.y,d0+9.);if(d0<70.&&T>.02){const int N=NCL;float jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));LD=d0*.0022;uGap=1.-.55*smoothstep(.975,.995,mu);float dt=(d1-d0)/float(N),tr=1.;vec3 c=vec3(0);
   for(int i=0;i<N;i++){vec3 p=rd*(d0+(float(i)+jt)*dt);float f=(p.y-y0)/(y1-y0),n=cloud(p,f);if(n<=.003)continue;
     float l=cloud(p+s*.10,f+s.y*.11)*.10+cloud(p+s*.30,f+s.y*.33)*.24+cloud(p+s*.75,min(f+s.y*.8,.6))*.40;l*=9.;
     float e=exp(-l)+.42*exp(-l*.28)+.12*exp(-l*.07);vec3 L=sunC*.115*hg*e+amb*(.34+.5*f);
     float a=1.-exp(-n*dt*7.);c+=tr*a*L;tr*=1.-a;if(tr<.02)break;}
   float al=1.-tr;if(al>.001){float ha=1.-exp(-d0*.036-d0*d0*.0022);lay(mix(c/al,haze*.96,ha),al*smoothstep(70.,30.,d0));}}}
 // --- cirrus, 9 km
 {float d=9./rd.y;if(d<160.){vec2 p=rd.xz*d;vec4 a=n3(vec3(p*.012,.21)),b=n3(vec3(p.x*.05+p.y*.02,p.y*.012,.63)+a.xyz*.10),c=n3(vec3(p.x*.19+p.y*.07,p.y*.04,.4)+b.xyz*.08);
   float k=smoothstep(.44,.95,b.r*.7+a.w*.42+(c.r-.5)*.4);vec3 cc=sunC*.13*hg+amb*.8;lay(mix(cc,sky,1.-exp(-d*.012)),k*.42);}}
 C+=T*sky;o=vec4(C,T);}`;
const ENV=SKYMAP+/*glsl*/`
uniform sampler2D uSky,uLUT;in vec2 v;out vec4 o;
void main(){float a=(v.x-.5)*2.*PI,e=(v.y-.5)*PI;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));vec3 c=vec3(0);
 if(d.y>-.02){vec2 u=skyUV(d);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=min(texture(uSky,u+vec2(i,j)*vec2(.0014,.003)).rgb,vec3(6.));c/=9.;}
 vec3 h=texture(uLUT,vec2(skyUV(vec3(d.x,.03,d.z)))).rgb;
 vec3 g=vec3(.050,.046,.044)+h*.10;g=mix(h*.55,g,smoothstep(.0,.28,-d.y));
 o=vec4(mix(c,g,smoothstep(.0,-.04,d.y)),1.);}`;
export function createSky(ctx,noise){
  const r=ctx.renderer,hi=ctx.q.detail>=2,W=hi?4096:3072,H=hi?1024:768,HF={type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping};
  const lut=new THREE.WebGLRenderTarget(256,64,HF),sky=new THREE.WebGLRenderTarget(W,H,HF),env=new THREE.WebGLRenderTarget(512,256,HF);
  const u={uSunDir:ctx.uniforms.uSunDir,uLUT:{value:lut.texture},uNoise:{value:noise},uSky:{value:sky.texture}};
  const a=fsPass(ATMO,u);a.render(r,lut);
  const px=new Uint16Array(256*64*4);r.readRenderTargetPixels(lut,0,0,256,64,px);
  const at=(d,out)=>{const x=Math.min(255,Math.max(0,((Math.atan2(d.x,-d.z)/(2*Math.PI)+.5)*256)|0)),y=Math.min(63,(Math.sqrt(Math.max(0,Math.asin(d.y))/(Math.PI/2))*64)|0),i=(y*256+x)*4,f=THREE.DataUtils.fromHalfFloat;return out.setRGB(f(px[i]),f(px[i+1]),f(px[i+2]),THREE.LinearSRGBColorSpace)};
  const V=(x,y,z)=>new THREE.Vector3(x,y,z).normalize(),s=ctx.uniforms.uSunDir.value;
  const colors={zenith:at(V(0,1,.01),new THREE.Color()),horizon:at(V(1,.05,0),new THREE.Color()),sun:at(V(s.x,.05,s.z),new THREE.Color()),ground:new THREE.Color(.075,.066,.06)};
  const b=fsPass(SKY,u,{defines:{NCL:hi?26:15}});const raw=new THREE.WebGLRenderTarget(W,H,HF);b.render(r,raw);
  // the cloud march is jittered per texel in a pattern whose 3x3 average is even: this filter removes the grain and little else
  u.uRaw={value:raw.texture};const f=fsPass(`uniform sampler2D uRaw;in vec2 v;out vec4 o;void main(){vec2 p=1./vec2(textureSize(uRaw,0));vec4 s=vec4(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=textureLod(uRaw,v+vec2(x,y)*p,0.);o=s/9.;}`,u);f.render(r,sky);f.dispose();const c=fsPass(ENV,u);c.render(r,env);r.setRenderTarget(null);a.dispose();b.dispose();c.dispose();raw.dispose();delete u.uRaw;
  env.texture.mapping=THREE.EquirectangularReflectionMapping;env.texture.colorSpace=THREE.LinearSRGBColorSpace;
  // The dome is drawn in the main scene at the far plane so geometry edges blend against real sky.
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthWrite:false,side:THREE.BackSide,uniforms:u,
    vertexShader:'out vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=p.xyww;}',
    fragmentShader:SKYMAP+/*glsl*/`uniform sampler2D uSky;uniform vec3 uSunDir;in vec3 d;out vec4 o;
     float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
     void main(){vec3 r=normalize(d);vec4 s=textureLod(uSky,skyUV(r),0.);vec3 c=s.rgb;
      float a=acos(clamp(dot(r,uSunDir),-1.,1.));float disc=smoothstep(.0098,.0082,a);float mu=1.-pow(min(a/.0098,1.),2.);
      c+=s.a*(vec3(1.,.60,.27)*disc*46.*(.45+.55*sqrt(max(mu,0.)))+vec3(1.,.48,.17)*(1.5*exp(-a*46.)+.34*exp(-a*11.)));
      if(r.y>.45){vec3 q=r*190.;vec3 i=floor(q);float h=h21(i.xy+i.z*37.);vec3 f=fract(q)-.5;c+=s.a*smoothstep(.45,.9,r.y)*step(.985,h)*smoothstep(.22,.0,length(f))*.10*fract(h*517.);}
      o=vec4(c,1.);}`});
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,24,12),m);dome.name='atmos-sky';dome.frustumCulled=false;dome.renderOrder=1e4;dome.matrixAutoUpdate=false;
  dome.raycast=()=>{};dome.castShadow=dome.receiveShadow=false;
  // opaque objects sort by renderOrder: drawn last, so only visible sky is shaded
  ctx.scene.add(dome);ctx.scene.background=null;
  return{lut:lut.texture,sky:sky.texture,env:env.texture,colors,dome}}
