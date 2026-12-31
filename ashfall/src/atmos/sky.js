// Sky: clear-air table (redrawn every frame, tiny) + cloud panorama marched through a 3D density field a few rows per frame.
// Three panoramas rotate: two on show (cross-fading), one being drawn. Each is drawn from where the jet will be when it is at full strength,
// and re-projected on the cloud base when shown, so nothing pops and the clouds have parallax and drift.
import * as THREE from 'three';
import {fsPass} from './util.js';import {HAZE,SKYMAP} from './haze.js';import {SKYLUT} from './air.js';
const V2=THREE.Vector2,V3=THREE.Vector3,V4=THREE.Vector4;
const CLOUD=SKYMAP+HAZE+/*glsl*/`
uniform highp sampler3D uNoise;uniform vec3 uP0,uSunC,uTop,uBot,uGlow,uGap;uniform vec4 uCl,uCh;uniform vec2 uCity,uSize;uniform float uRow,uAz0,uLodK,uEv;
in vec2 v;out vec4 o;
// uP0: camera in the drifting cloud frame (km). uCl: cover, stratus 0..1, rain, rays. uCh: base, top (km), storm darkness, ripple
float lod0=0.;
vec4 N3(vec3 p,float f){return textureLod(uNoise,p,max(0.,lod0+log2(f)));}
const mat2 R1=mat2(.8,.6,-.6,.8),R2=mat2(.28,.96,-.96,.28);
// large-scale map: x cover, y base offset
vec2 field(vec2 q){vec2 a=R1*q;float b=N3(vec3(a*.026,.21+uEv*.3),.026).a,c=N3(vec3(R2*q*.071+.37,.63+uEv),.071).a,e=N3(vec3(a.yx*.19+.1,.4),.19).a;
 return vec2(clamp((b-.5)*1.3+(c-.5)*1.5+(e-.5)*.55,-1.,1.),(c-.5)*.9+(e-.5)*.8);}
float dens(vec3 p,float hq){vec2 f=field(p.xz);float base=uCh.x+f.y*uCh.w,h=(p.y-base)/(uCh.y-uCh.x);if(h<-.02||h>1.1)return 0.;
 float cov=clamp(uCl.x*1.18-.09+f.x*(1.-.45*uCl.y),0.,1.25);if(cov<=.01)return 0.;
 vec3 q=vec3(R1*p.xz,p.y*1.15).xzy;vec4 n=N3(q*.205+vec3(0.,uEv,0.),.205);
 float cu=smoothstep(0.,.10,h)*smoothstep(.25+.85*cov,.10+.30*cov,h),st=smoothstep(0.,.12,h)*smoothstep(1.1,.8,h),pr=mix(cu,st,uCl.y);
 float s=n.r*.58+n.g*.42;s=s*.55+.45*N3(vec3(R2*q.xz,q.y+.7).xzy*.47+n.a*.12,.47).g;
 float d=(s-(1.-cov)*.86)/(.30+.4*uCl.y)*pr;if(d<=0.)return 0.;
 if(hq>.5){vec4 e=N3(q*1.31+n.xyz*.10,1.31);float er=e.g*.5+e.b*.5;er=mix(1.-er,er,smoothstep(.0,.25,h)*.0+0.);d-=(er*.62-.12)*(1.-smoothstep(.15,1.,d))*1.0;
  if(uSize.x>1600.){vec4 m=N3(q*4.1+e.xyz*.07,4.1);d-=(1.-m.g*.5-m.b*.5-.35)*.30*(1.-smoothstep(.1,.7,d));}}
 return clamp(d,0.,1.);}
float hg(float m,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){vec2 px=gl_FragCoord.xy+vec2(-.0,uRow),uv=vec2(px.x/uSize.x,clamp(px.y/uSize.y,.0004,1.));float az=uAz(uv.x)+uAz0,e=uv.y*uv.y*PI*.5;
 vec3 rd=vec3(sin(az)*cos(e),max(sin(e),.004),-cos(az)*cos(e)),s=uSunDir;float mu=dot(rd,s);
 ivec2 ip=ivec2(px);int k=(ip.x%3)+3*(ip.y%3);float jt=(float(k==0?0:k==1?7:k==2?3:k==3?6:k==4?2:k==5?5:k==6?4:k==7?1:8)+.5)/9.;
 vec3 C=vec3(0);float T=1.;vec3 hazeC=hazeAmb(vec3(rd.x,.0,rd.z));
 // ragged scud and rain curtains under the deck
 float lo=uCh.x-abs(uCh.w)*.5,y0=uP0.y;
 if(uCl.z>.01){float D=3.6/max(length(rd.xz),.2);float od=0.;float dt=D*.55;for(int i=0;i<7;i++){float t=2.6+(float(i)+jt)*2.1;vec3 p=uP0+rd*t;if(p.y>lo+.1)break;vec2 q=R1*(p.xz+vec2(.35,.14)*(lo-p.y));
   lod0=log2(t*uLodK);float m=N3(vec3(q*.050,.77+uEv),.05).a,f=N3(vec3(q*.31,p.y*.05),.31).g;od+=smoothstep(.50,.78,m)*(.55+.9*(f-.35))*(.5+.5*smoothstep(0.,lo,p.y));}
  float a=(1.-exp(-od*.55*uCl.z))*.72;C+=a*mix(hazeC,uBot*1.4,.45)*.80;T*=1.-a;}
 float t0=max((lo-y0)/rd.y,.05),t1=min((uCh.y-y0)/rd.y,t0+9.+t0*.35);
 if(t0<48.){const float N=float(NCL);float ds=(t1-t0)/N,tr=1.;vec3 c=vec3(0);float wd=0.,ws=0.;
  float ph=hg(mu,.86)*.55+hg(mu,.35)*.75+hg(mu,-.2)*.2,ph2=hg(mu,.45)*.8+.03;
  float glC=1.6;
  for(float i=0.;i<N;i++){float t=t0+(i+jt)*ds;vec3 p=uP0+rd*t;lod0=log2(max(t*uLodK,1e-4));float n=dens(p,1.);if(n<=.002)continue;
   // towards the sun, stretching steps: the low sun travels far through cloud
   float ls=0.;lod0+=.7;ls+=dens(p+s*.07,1.)*.10;ls+=dens(p+s*.22,0.)*.22;ls+=dens(p+s*.55,0.)*.45;ls+=dens(p+s*1.25,0.)*.85;ls+=dens(p+s*2.9,0.)*1.5;
   float up=dens(p+vec3(0,.12,0),0.)*.20+dens(p+vec3(0,.42,0),0.)*.45;
   vec2 f=field(p.xz);float h=clamp((p.y-uCh.x)/(uCh.y-uCh.x),0.,1.);
   ls*=17.;float sun=exp(-ls)*ph+.42*exp(-ls*.30)*ph2+.10*exp(-ls*.08)*.10;
   float th=clamp(.50+f.x*1.5+(up-.35)*1.6,0.,1.35);float skyA=mix(exp(-up*7.),exp(-th*2.1)*1.75+.10,uCl.y);
   vec3 L=uSunC*sun*(1.-exp(-n*8.-.35))*3.2+uTop*mix(.35+.65*h,1.,uCl.y)*skyA*(.40+.60*(1.-n*.35))+uBot*(.95-.55*h)*(1.-.45*n);
   vec2 g=p.xz-uCity;L+=uGlow*exp(-dot(g,g)*.05)*(1.-h)*.9;
   float a=1.-exp(-n*ds*26.);c+=tr*a*L;wd+=tr*a*t;ws+=tr*a;tr*=1.-a;if(tr<.015)break;}
  float al=1.-tr;if(al>.001){float d=wd/ws,ha=1.-exp(-d*.018-d*d*.0011);float fd=1.-smoothstep(30.,48.,t0);al*=fd;C+=T*al*mix(c/ws,hazeC,ha);T*=1.-al;}}
 {float a=smoothstep(26.,46.,t0)*smoothstep(.5,.95,uCl.x)*.85;C+=T*a*hazeC;T*=1.-a;}
 // high layers: rippled altocumulus and combed cirrus
 float hi=1.-uCl.y*.9;
 if(hi>.05&&T>.02){{float d=(4.6-y0)/rd.y;if(d<70.){vec2 p=R2*(uP0.xz*.8+rd.xz*d);lod0=log2(d*uLodK);float m=N3(vec3(p*.021,.9),.021).a,a=N3(vec3(p*.16,.3+uEv)+m*.2,.16).g,b=N3(vec3(p*vec2(.62,.40),.5)+a*.15,.62).g;
   float n=clamp((b*.75+a*.35-.62+(m-.5)*1.1)*2.6,0.,1.)*hi;float l=.5+.5*clamp((b-N3(vec3((p+R2*normalize(s.xz)*.35)*vec2(.62,.40),.5)+a*.15,.62).g)*4.+.3,-1.,1.);
   vec3 cc=uSunC*(hg(mu,.55)*1.1+.10)*(.45+.75*l)*(1.-.35*n)+uTop*.8;n*=.62*exp(-d*.022);C+=T*n*cc;T*=1.-n;}}
  {float d=(9.-y0)/rd.y;if(d<170.){vec2 p=uP0.xz+rd.xz*d;lod0=log2(d*uLodK);vec4 a=N3(vec3(p*.009,.21),.012);p+=a.xy*7.;vec2 r=R1*p;vec4 b=N3(vec3(r*vec2(.050,.0085),.63),.05),c2=N3(vec3(r*vec2(.23,.022),.4)+b.xyz*.05,.23);
   float n=smoothstep(.42,.98,b.g*.62+a.a*.50+(c2.g-.5)*.55-.02)*hi;vec3 cc=uSunC*(hg(mu,.6)*.8+.10)+uTop*.7;n*=.5*exp(-d*.011);C+=T*n*cc;T*=1.-n;}}}
 // the deck ends far away over the sea: a paler slot low on the horizon, strongest towards the sunrise and behind the city
 {float a=.5+.5*dot(normalize(rd.xz),normalize(s.xz)),g=exp(-pow((rd.y-.028)/.045,2.))*(.35+.65*a*a);C+=uGap*g*(.55+.45*T);}
 o=vec4(C,T);}`;
const FILT=/*glsl*/`uniform sampler2D uRaw;uniform float uPad;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy)+ivec2(0,int(uPad)),z=textureSize(uRaw,0);vec4 s=vec4(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texelFetch(uRaw,ivec2((p.x+x+z.x)%z.x,p.y+y),0);o=s/9.;}`;
// what a direction shows: clear sky behind two re-projected panoramas
export const SKYLOOK=/*glsl*/`
uniform sampler2D uMA,uMB;uniform vec4 uMa,uMb;uniform vec3 uMix; // map uniforms: offset x,z to the bake position (km, cloud frame), its height, azimuth. uMix: fade, camera height (km), cloud reference height (km)
vec4 oneMap(sampler2D m,vec4 u,vec3 d){float t=(uMix.z-uMix.y)/max(d.y,.012);vec3 q=vec3(d.xz*t+u.xy,uMix.z-u.z).xzy;q.y=max(q.y,.0)*clamp(d.y/.012,0.,1.);return textureLod(m,mapUV(normalize(q),u.w),0.);}
vec4 clouds(vec3 d){return mix(oneMap(uMA,uMa,d),oneMap(uMB,uMb,d),uMix.x);}
`;
const ENV=SKYMAP+HAZE+SKYLOOK+/*glsl*/`in vec2 v;out vec4 o;uniform vec3 uGround;
void main(){float a=(v.x-.5)*2.*PI,e=(v.y-.5)*PI;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e)),u=normalize(vec3(d.x,max(d.y,.004),d.z));
 vec4 c=vec4(0);for(int i=0;i<4;i++){vec3 q=normalize(u+vec3(i<2?.007:-.007,0.,(i%2)==0?.007:-.007));c+=clouds(q);}c*=.25;
 vec3 l=clearSky(u,uSunDir);l/=1.+dot(l,vec3(.33))*.25;l=l*c.a+c.rgb;l=applyHaze(l,vec3(0.,60.,0.),u,4e4);
 vec3 g=mix(l*.45,uGround,smoothstep(0.,.25,-d.y));o=vec4(min(mix(l,g,smoothstep(.0,-.03,d.y)),vec3(12.)),1.);}`;
const GOBO=SKYMAP+HAZE+SKYLOOK+/*glsl*/`in vec2 v;out vec4 o;uniform vec3 uGX,uGY;uniform float uRays;
// Which bundles of sunlight get through the cloud: the panorama's own gaps around the sun, so beams line up with the visible holes.
void main(){vec2 p=v*2.-1.;p=p/(1.-abs(p)*.93)*.10;vec3 d=uSunDir+uGX*p.x+uGY*p.y;d.y=max(d.y,.035+.25*max(0.,.035-d.y));d=normalize(d);float s=0.,b=.006+.03*length(p);
 for(int i=0;i<8;i++){float a=float(i)*2.4,r=b*sqrt(float(i)+.5)*.8;s+=clouds(normalize(d+uGX*cos(a)*r+uGY*sin(a)*r)).a;}s/=8.;
 o=vec4(mix(1.,smoothstep(.04,.80,s),uRays));}`;
export function createSky(ctx,noise,L){
  const r=ctx.renderer,q=ctx.q,hz=L.hz,[W,H,NCL,ROWS]=q.detail>=2?[3072,640,44,6]:q.detail>0?[2304,512,34,5]:[1536,448,26,5];
  const HF={type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
  const mk=(w,h,o)=>new THREE.WebGLRenderTarget(w,h,{...HF,...o}),wrap={wrapS:THREE.RepeatWrapping};
  const lut=mk(128,64),maps=[0,1,2].map(()=>({rt:mk(W,H,wrap),P:new V3(),drift:new V2(),az:0,X:0,Z:0})),raw=mk(W,ROWS+2),fil=mk(W,ROWS),env=mk(256,128,wrap),gobo=mk(96,96);
  const lu={uSunDir:ctx.uniforms.uSunDir,uSkyGain:{value:1}},pLut=fsPass(SKYLUT,lu);
  // bake uniforms are a snapshot: one panorama = one moment
  const v=x=>({value:x}),bk={uNoise:v(noise),uP0:v(new V3()),uSunC:v(new V3()),uTop:v(new V3()),uBot:v(new V3()),uGlow:v(new V3()),uGap:v(new V3()),uCl:v(new V4()),uCh:v(new V4()),uCity:v(new V2()),uSize:v(new V2(W,H)),uRow:v(0),uAz0:v(0),uLodK:v(2*Math.PI/W/1.5*(q.detail>=2?96:64)),uEv:v(0),uSunDir:v(new V3()),uLUT:v(lut.texture)};
  for(const k in hz)if(k!=='uSunDir')bk[k]=v(hz[k].value.clone());
  const pCl=fsPass(CLOUD,bk,{defines:{NCL}}),fu={uRaw:v(raw.texture),uPad:v(1)},pF=fsPass(FILT,fu);
  const su={...hz,uLUT:v(lut.texture),uMA:v(null),uMB:v(null),uMa:v(new V4()),uMb:v(new V4()),uMix:v(new V3()),uSunDisc:v(L.sunDisc),uGround:v(L.colors.ground),uGX:v(new V3()),uGY:v(new V3()),uRays:v(0),uNoise:v(noise),uTime:ctx.uniforms.uTime};
  const pE=fsPass(ENV,su),pG=fsPass(GOBO,su);
  env.texture.mapping=THREE.EquirectangularReflectionMapping;env.texture.colorSpace=THREE.LinearSRGBColorSpace;
  const cam=ctx.camera,drift=new V2(),fwd=new V3(),vel=new V2();let A=maps[0],B=maps[1],N=maps[2],row=0,ev=0,full=true,drawn=false,snapT=-1e9,cyc=2.5,px=NaN,pz=0,envT=-1e9,lastW=-1e9,cycT=0,single=true;
  const beam={uGobo:v(gobo.texture),uNoise:v(noise),uGX:su.uGX,uGY:su.uGY,uGC:v(new V4()),uGP:v(new V3())},S={beam,envVersion:0,lut:lut.texture,env:env.texture,gobo:gobo.texture,goboRT:gobo,su,maps,D:8};
  function begin(m){const w=ctx.weather,U=bk,k=hz;cam.getWorldDirection(fwd);
    const X=ctx.absX(cam.position.x),Z=ctx.absZ(cam.position.z),lead=full?0:Math.min(cyc*2,6);
    m.X=(X+vel.x*lead)/1000;m.Z=(Z+vel.y*lead)/1000;m.y=Math.min(cam.position.y,1250)/1000;m.az=Math.atan2(fwd.x,-fwd.z);m.drift.copy(drift).addScaledVector(windV,lead/1000);
    const st=Math.min(1,Math.max(0,(L.cover-.60)/.36)),str=st*st*(3-2*st);
    U.uCl.value.set(L.cover,str,w.rain,w.rays);U.uCh.value.set(1.62-.10*str,2.75+.35*str,1.0+.5*str,.10+.30*str);
    U.uP0.value.set(m.X-m.drift.x,m.y,m.Z-m.drift.y);U.uCity.value.set(-m.drift.x,-m.drift.y);U.uAz0.value=m.az;U.uEv.value=ev;U.uSunDir.value.copy(ctx.uniforms.uSunDir.value);
    U.uSunC.value.copy(L.sunC);U.uTop.value.copy(L.top);U.uBot.value.copy(L.bot);U.uGlow.value.copy(L.glow);U.uGap.value.copy(L.gap);
    for(const n in k)if(n!=='uSunDir')U[n].value.copy(k[n].value);U.uHzFl.value.set(0,0,0);row=0}
  const windV=new V2();
  function rows(m){bk.uRow.value=row-1;pCl.render(r,raw);const h=Math.min(ROWS,H-row);pF.render(r,fil);
    const gl=r.getContext();r.state.bindTexture(gl.TEXTURE_2D,r.properties.get(m.rt.texture).__webglTexture);gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,row,0,0,W,h);r.state.unbindTexture();row+=h;return row>=H}
  for(const m of maps)r.setRenderTarget(m.rt);r.setRenderTarget(null); // allocate
  const show=(u,m)=>u.value.set(-m.X+m.drift.x+cx,-m.Z+m.drift.y+cz,m.y,m.az);let cx=0,cz=0;
  function place(){const A0=single?B:A;cx=ctx.absX(cam.position.x)/1000-drift.x;cz=ctx.absZ(cam.position.z)/1000-drift.y;show(su.uMa,A0);show(su.uMb,B);su.uMA.value=A0.rt.texture;su.uMB.value=B.rt.texture;su.uMix.value.set(Math.min(1,row/H),Math.min(cam.position.y,1300)/1000,1.72)}
  S.update=dt=>{const w=ctx.weather,p=cam.position,now=w.time+w.offset;L.update(full||dt===0);lu.uSkyGain.value=L.skyGain;
    const X=ctx.absX(p.x),Z=ctx.absZ(p.z);if(dt>0&&px===px){const k=Math.min(1,dt*3),vx=(X-px)/dt,vz=(Z-pz)/dt;if(vx*vx+vz*vz<250000){vel.x+=(vx-vel.x)*k;vel.y+=(vz-vel.y)*k}else full=true}px=X;pz=Z;
    windV.set(ctx.uniforms.uWind.value.x*1.7,ctx.uniforms.uWind.value.z*1.7);drift.addScaledVector(windV,dt/1000);ev+=dt*.00022;
    if(Math.abs(now-lastW)>1.5||Math.abs(now-snapT)>40)full=true;lastW=now;cycT+=dt;
    pLut.render(r,lut);
    if(full){begin(B);while(!rows(B))r.getContext().flush();single=true;full=false;snapT=now;cycT=0;begin(N);place();bakeEnv()}
    else if(drawn){if(rows(N)){const t=A;A=B;B=N;N=t;single=false;snapT=now;cyc=Math.min(5,Math.max(.5,cycT));cycT=0;begin(N);place();if(ctx.time-envT>2.8)bakeEnv()}drawn=false}
    place();
    const s=ctx.uniforms.uSunDir.value;su.uGX.value.set(0,1,0).cross(s).normalize();su.uGY.value.crossVectors(s,su.uGX.value);su.uRays.value=Math.min(1,w.rays*1.4);S.D=Math.min(10500,Math.max(5200,1500/Math.max(s.y,.05)));
    beam.uGC.value.set(p.x,p.y,p.z,1/S.D);const bx=X/1000-drift.x,bz=Z/1000-drift.y,gx=su.uGX.value,gy=su.uGY.value;beam.uGP.value.set(bx*gx.x+bz*gx.z,bx*gy.x+p.y/1000*gy.y+bz*gy.z,su.uRays.value);
    if(w.sunI>0)pG.render(r,gobo);r.setRenderTarget(null)};
  const fl=new V3();
  function bakeEnv(){envT=ctx.time;fl.copy(hz.uHzFl.value);hz.uHzFl.value.set(0,0,0);su.uMix.value.x=1;pE.render(r,env);hz.uHzFl.value.copy(fl);su.uMix.value.x=0;S.envVersion++}
  S.warm=rt=>pG.render(r,rt);
  S.reset=()=>{full=true;px=NaN;vel.set(0,0)};S.afterDraw=()=>{drawn=!(ctx.auto?.level>0&&ctx.frame&1)};
  // The dome is drawn in the main scene at the far plane so geometry edges blend against real sky. Haze comes later, from depth.
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthWrite:false,side:THREE.BackSide,uniforms:su,
    vertexShader:'out vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=p.xyww;}',
    fragmentShader:SKYMAP+HAZE+SKYLOOK+/*glsl*/`uniform vec3 uSunDisc;in vec3 d;out vec4 o;
     void main(){vec3 r=normalize(d);vec3 u=vec3(r.x,max(r.y,.0),r.z);vec4 c=clouds(u);vec3 l=clearSky(u,uSunDir);l/=1.+dot(l,vec3(.33))*.25;
      float a=acos(clamp(dot(r,uSunDir),-1.,1.)),m=min(a/.0085,1.);l+=uSunDisc*(smoothstep(.0090,.0076,a)*(.45+.55*sqrt(max(1.-m*m,0.)))+.022*exp(-a*30.)+.0045*exp(-a*9.));
      l=l*c.a+c.rgb;l=mix(l,hazeAmb(vec3(r.x,0.,r.z))+hazeSun(u)*uHzE.y,.75*exp(-u.y*22.));
      float f=dot(normalize(r.xz+1e-5),uHzE.zw);l+=uHzFl*(.12+dot(c.rgb,vec3(1.6)))*(.5+4.*pow(max(f,0.),14.)*exp(-pow((r.y-.30)*4.,2.)));
      o=vec4(min(l,vec3(200.)),1.);}`});
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,24,12),m);dome.name='atmos-sky';dome.frustumCulled=false;dome.renderOrder=1e4;dome.matrixAutoUpdate=false;dome.raycast=()=>{};
  ctx.scene.add(dome);ctx.scene.background=null;S.dome=dome;
  return S}
