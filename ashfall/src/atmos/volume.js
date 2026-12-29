import * as THREE from 'three';
import {fsPass} from './util.js';import {HAZE,BB} from './glsl.js';
// Volume record = 4 vec4 (see index.js `gather`)
//  0: x y z, type (0 plume, up to .4 while fading out: opacity = 1-2.5*type, 1 puff/fireball/dust, 2 haze bank, 3 ground ring)
//  1: plume r0 growth height sigma | puff R squash roll sigma | bank Rx Ry Rz sigma | ring R r - sigma
//  2: lean.x lean.z seed glow      | - - seed glow
//  3: phase heat albedo erosion
const MARCH=(N,K)=>HAZE+BB+/*glsl*/`
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;in vec2 v;
#define NV ${N}
#define KV ${K}
uniform vec4 uV[NV*4];uniform int uN,uSteps;
uniform sampler2D uDepth,uBlue,uShadow;uniform highp sampler3D uNoise;
uniform mat4 uInvVP,uSM;uniform vec3 uCam,uSunDir,uSunL,uAmbT,uAmbB,uGround;uniform vec4 uJit;uniform vec2 uNF,uRes;uniform float uShaft,uShiftZ,uPx,uTime;
float lin(float z){z=z*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
bool isect(int i,vec3 ro,vec3 rd,out vec2 iv){vec4 a=uV[i*4],b=uV[i*4+1],c=uV[i*4+2];vec3 q=ro-a.xyz;float t0,t1;
 if(a.w<.5){ // leaning cone, exact in sheared space
  vec2 e=q.xz-c.xy*q.y,f=rd.xz-c.xy*rd.y;float m=1.42,R=m*(b.x+b.y*q.y),k=m*b.y*rd.y,A=dot(f,f)-k*k,B=dot(e,f)-R*k,C=dot(e,e)-R*R;
  float y0=-b.x*.6,y1=b.z,iy=1./(abs(rd.y)<1e-4?1e-4:rd.y);vec2 s=(vec2(y0,y1)-q.y)*iy;s=vec2(min(s.x,s.y),max(s.x,s.y));
  if(A<1e-4){t0=s.x;t1=min(s.y,s.x+800.);}else{float h=B*B-A*C;if(h<0.)return false;h=sqrt(h);t0=max(s.x,(-B-h)/A);t1=min(s.y,(-B+h)/A);}
 }else{vec3 R=a.w<1.5?vec3(b.x,b.x*b.y,b.x)*1.55:a.w<2.5?b.xyz:vec3(b.x+b.y*1.4,b.y*1.5,b.x+b.y*1.4);vec3 e=q/R,f=rd/R;float A=dot(f,f),B=dot(e,f),h=B*B-A*(dot(e,e)-1.);if(h<0.)return false;h=sqrt(h);t0=(-B-h)/A;t1=(-B+h)/A;}
 iv=vec2(max(t0,.5),t1);return iv.y>iv.x;}
#ifdef COUNT
float FC=0.;
#define FCN(n) FC+=n;
#else
#define FCN(n)
#endif
// Returns density 0..1. info: x surface depth (0 rim .. 1 core), y local noise, z local radius (m), w height above base (m)
float dens(int i,vec3 p,bool cheap,out vec4 info){vec4 a=uV[i*4],b=uV[i*4+1],c=uV[i*4+2],d=uV[i*4+3];vec3 q=p-a.xyz,n;float s,r,amp=1.,sharp=5.,fade=1.;
 if(a.w<.5){float h=max(q.y,0.);r=b.x+b.y*h;float u=log(r/b.x)/b.y;q.xz-=c.xy*q.y;
  q.xz+=r*.30*vec2(sin(u*1.13-d.x*1.1+c.z*9.),cos(u*.87-d.x*.8+c.z*5.))*smoothstep(0.,b.x*3.,h);
  s=1.-length(q.xz)/r;n=vec3(q.x/r*.36,(u-d.x)*.30,q.z/r*.36)+c.z;
  float hh=q.y/b.z;fade=smoothstep(-b.x*.55,b.x*.3,q.y);amp=mix(.75,1.25,smoothstep(0.,.35,hh));s-=smoothstep(.55,1.,hh)*.9;sharp=mix(9.,3.5,hh);
 }else if(a.w<1.5){r=b.x;q.y/=b.y;q/=r;float l=length(q);s=1.-l;
  float ro=max(length(q.xz),1e-3),an=b.z*(1.-smoothstep(.2,1.2,l))*smoothstep(.0,.55,ro),cs=cos(an),sn=sin(an);vec2 m=mat2(cs,sn,-sn,cs)*vec2(ro-.45,q.y);n=vec3(q.xz/ro*(m.x+.45),m.y).xzy;
  n=n*.43+c.z+vec3(0.,-d.x,0.);amp=1.55;s=s*1.2-.08;fade=smoothstep(-1.,3.,p.y);
 }else if(a.w<2.5){r=30.;vec3 e=q/b.xyz;s=(1.-dot(e,e))*.75;n=vec3(p.x,p.y*1.6,p.z-uShiftZ)*.0042+c.z+vec3(-uTime*.006,0.,-uTime*.002);amp=1.3;sharp=1.3;
 }else{r=b.y;float l=length(q.xz);s=1.-length(vec2(l-b.x,q.y))/b.y;n=vec3(q.x,q.y,q.z)/b.y*.22;n+=c.z;n.y+=l/b.y*.12;sharp=2.5;fade=smoothstep(-1.,2.,p.y);}
 info=vec4(s,.5,r,q.y);
 if(s<-.62*amp)return 0.;
 FCN(cheap?2.:4.)
 float lod=log2(max(uPx*length(p-uCam)/r*22.,1.));
 vec4 w=textureLod(uNoise,n*.55+.37,lod);vec3 dst=(w.rga-.5)*.17;
 vec4 e=textureLod(uNoise,n+dst,lod);float D=s*1.25+(e.g-.52)*1.25*amp-d.w;
 info.y=e.g;
 if(!cheap){vec4 f=textureLod(uNoise,n*2.9-dst*1.6,lod+1.);D+=(f.g-.52)*.78*amp;vec4 g=textureLod(uNoise,n*7.7+dst*2.,lod+2.);D+=(g.b-.5)*.30*amp;info.y=e.g*.42+f.g*.40+g.b*.26;}
 else D-=.05;
 info.x=D;return clamp(D*sharp,0.,1.)*fade;}

float shadowAt(vec3 p){vec4 s=uSM*vec4(p,1.);s.xyz/=s.w;if(any(lessThan(s.xy,vec2(.003)))||any(greaterThan(s.xy,vec2(.997)))||s.z>1.||s.z<0.)return -1.;
 vec4 e=textureLod(uShadow,s.xy,0.);
 #ifdef PACKED
 float z=dot(e,vec4(255./256.,255./256./256.,255./256./65536.,1./16777216.));
 #else
 float z=e.r;
 #endif
 return step(s.z-.002,z);}
void main(){
 vec4 fp=uInvVP*vec4(v*2.-1.,1.,1.);vec3 rd=normalize(fp.xyz/fp.w-uCam);vec4 cp=uInvVP*vec4(0.,0.,1.,1.);vec3 fw=normalize(cp.xyz/cp.w-uCam);
 float zb=textureLod(uDepth,v,0.).r,vz=lin(zb),tm=zb>=1.?6000.:vz/dot(rd,fw);
 float bn=fract(textureLod(uBlue,(gl_FragCoord.xy+uJit.xy)/64.,0.).r+uJit.z);
 vec2 iv[KV];int id[KV];int n=0;
 for(int i=0;i<NV;i++){if(i>=uN)break;vec2 e;if(!isect(i,uCam,rd,e)||e.x>=tm)continue;e.y=min(e.y,tm);
  if(n<KV){int j=n;for(int g=0;g<KV;g++){if(j<=0||iv[j-1].x<=e.x)break;iv[j]=iv[j-1];id[j]=id[j-1];j--;}iv[j]=e;id[j]=i;n++;}
  else if(e.x<iv[KV-1].x){int j=KV-1;for(int g=0;g<KV;g++){if(j<=0||iv[j-1].x<=e.x)break;iv[j]=iv[j-1];id[j]=id[j-1];j--;}iv[j]=e;id[j]=i;}}
 float mu=dot(rd,uSunDir),hg=.55*(1.-.42)/pow(1.42-1.296*mu,1.5)+.55,rim=min(hg,3.6);
 float T=1.,tw=0.,ta=0.,sq=-1.;vec3 C=vec3(0);
 if(n>0){float t=iv[0].x,prev=0.;bool first=true;
  for(int s=0;s<${'MAXSTEP'};s++){if(s>=uSteps||T<.02)break;
   float nx=1e9,dt=1e9;bool in_=false;
   for(int k=0;k<KV;k++){if(k>=n)break;if(t<iv[k].x)nx=min(nx,iv[k].x);else if(t<iv[k].y){in_=true;int i=id[k];float ty=uV[i*4].w,rr=ty<.5?uV[i*4+1].x+uV[i*4+1].y*max(uCam.y+rd.y*t-uV[i*4].y,0.):ty<1.5?uV[i*4+1].x:ty<2.5?(iv[k].y-iv[k].x)*1.2:uV[i*4+1].y;dt=min(dt,rr*.115);}}
   if(!in_){if(nx>1e8)break;t=nx+1e-3;first=true;continue;}
   dt=max(dt,.35)*(1.+float(s)*.035);if(first){t+=dt*bn;first=false;}
   vec3 p=uCam+rd*t;float near=1e9;
   for(int k=0;k<KV;k++){if(k>=n)break;if(t<iv[k].x||t>iv[k].y)continue;int i=id[k];vec4 I;float D=dens(i,p,false,I);
    near=min(near,-I.x);if(D<=.004||T<.02)continue;vec4 a=uV[i*4],b=uV[i*4+1],c=uV[i*4+2],d=uV[i*4+3];float bank=step(1.5,a.w)*step(a.w,2.5);
    float ex=b.w*D*mix(.22,1.,smoothstep(2.,26.,t));
    // light toward the sun: three taps of the cheap field
    float od;{vec4 J;float r=I.z;if(bank>.5)od=.25;else{od=dens(i,p+uSunDir*r*.10,true,J)*.13;od+=dens(i,p+uSunDir*r*.30,true,J)*.26;od+=dens(i,p+uSunDir*r*.72,true,J)*.5;od*=r*b.w*1.9;}}
    float bs=exp(-od)+.13*exp(-od*.22)+.02*exp(-od*.05);
    if(sq<0.){sq=-1.;if(uShaft>.5)sq=shadowAt(p+vec3(0.,(bn-.5)*7.,0.));if(sq<0.)sq=2.;}float sv=sq>1.5?smoothstep(15.,130.,p.y)*.95+.05:mix(sq,smoothstep(15.,130.,p.y),.2);
    float ao=exp(-max(I.x,0.)*1.7)*(.10+1.5*smoothstep(.32,.80,I.y));
    float pw=mix(1.,1.-exp(-ex*9.),.45);
    vec3 L=uSunL*bs*sv*rim*pw*(.45+.9*I.y);float up=clamp(.5+I.w/(a.w<.5?b.z:1.)*.5,0.,1.);
    L+=mix(uAmbB,uAmbT,up)*ao*2.6;L+=uGround*ao*.4;
    float hh=max(p.y-a.y,0.);
    if(a.w<.5)L+=vec3(1.,.30,.06)*c.w*exp(-hh/(b.x*1.7))*ao*2.4;
    vec3 S=L*d.z*mix(vec3(1.,.95,.92),vec3(1.),smoothstep(.1,.35,d.z));
    if(d.y>.001){float te=d.y*(mix(-.42,.70,d.y*d.y)+1.5*smoothstep(.34,.74,I.y))*(a.w>.5?1.:exp(-hh/b.x))-(1.-smoothstep(-.05,.5,I.x))*.12*(1.-d.y);S+=bb(te)*.75;S*=1.;}
    float st=min(dt,iv[k].y-t+dt*.5),al=1.-exp(-ex*(a.w<.5?1.-a.w*2.5:1.)*st);C+=T*al*S;T*=1.-al;tw+=al*T+al;ta+=(al*T+al)*t;}
   // sphere-trace-ish skipping while clearly outside the turbulent shell
   float sk=near>.55?2.6:near>.25?1.7:1.;t+=dt*sk;if(t>tm)break;}
 }
 T=max(0.,(T-.025)/.975);float al=1.-T,ts=tw>1e-4?ta/tw:min(tm,1500.);
 float sh=1.;
 if(uShaft>.5){float s=0.,w=0.,L=min(tm,520.);for(int i=0;i<8;i++){float f=(float(i)+bn)/8.;float t=L*f*f+2.;float e=shadowAt(uCam+rd*t);if(e<0.)continue;float g=f*2.+.15;s+=e*g;w+=g;}
  if(w>0.)sh=mix(1.,s/w,.9*w/(8.*1.15));}
 if(al>.002){float od=hazeOD(uCam.y,rd.y,ts);vec3 ht=hazeT(od);C=C*ht+hazeCol(rd,sh)*(1.-ht)*al;}
 o0=vec4(C,T);o1=vec4(min(tm,60000.),min(ts,60000.),sh,1.);
#ifdef COUNT
 o0=vec4(FC);
#endif
}`;
const TAA=/*glsl*/`
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;in vec2 v;
uniform sampler2D uA,uB,uHA,uHB;uniform mat4 uInvVP,uPrevVP;uniform vec3 uCam;uniform vec2 uRes;uniform float uReset;
void main(){ivec2 c=ivec2(gl_FragCoord.xy),mx=ivec2(uRes)-1;vec4 a=texelFetch(uA,c,0),b=texelFetch(uB,c,0);
 vec4 m1=vec4(0),m2=vec4(0);float sm=0.,s2=0.,nt=1e9;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 q=clamp(c+ivec2(x,y),ivec2(0),mx);vec4 e=texelFetch(uA,q,0);e.rgb/=1.+max(e.r,e.g);m1+=e;m2+=e*e;vec4 f=texelFetch(uB,q,0);sm+=f.z;s2+=f.z*f.z;if(e.a<.98)nt=min(nt,f.y);}
 m1/=9.;m2/=9.;sm/=9.;s2/=9.;vec4 sd=sqrt(max(m2-m1*m1,0.))*1.15+.002;float ss=sqrt(max(s2-sm*sm,0.))*1.2+.02;
 float ts=nt<1e8?nt:b.y;vec4 fp=uInvVP*vec4(v*2.-1.,1.,1.);vec3 p=uCam+normalize(fp.xyz/fp.w-uCam)*ts;vec4 q=uPrevVP*vec4(p,1.);vec2 h=q.xy/q.w*.5+.5;
 vec4 cur=a;cur.rgb/=1.+max(a.r,a.g);float k=.12;
 if(uReset>.5||q.w<=0.||any(lessThan(h,vec2(0)))||any(greaterThan(h,vec2(1))))k=1.;
 vec4 H=textureLod(uHA,h,0.);H.rgb/=1.+max(H.r,H.g);vec4 G=textureLod(uHB,h,0.);
 vec4 Hc=clamp(H,m1-sd,m1+sd);k=max(k,clamp(length(H-Hc)*1.1,0.,.5));k=max(k,.45*smoothstep(60.,8.,ts)*step(a.a,.98));
 vec4 r=mix(Hc,cur,k);r.rgb/=max(1.-max(r.r,r.g),.004);
 o0=vec4(max(r.rgb,0.),clamp(r.a,0.,1.));o1=vec4(b.x,b.y,mix(clamp(G.z,sm-ss,sm+ss),sm,min(k,.35)),1.);}`;
const COMP=HAZE+/*glsl*/`
out vec4 o;in vec2 v;uniform sampler2D uC,uDepth,uA,uB;uniform mat4 uInvVP;uniform vec3 uCam;uniform vec2 uNF,uRes;
float lin(float z){z=z*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
void main(){vec3 c=textureLod(uC,v,0.).rgb;float zb=textureLod(uDepth,v,0.).r;
 vec4 fp=uInvVP*vec4(v*2.-1.,1.,1.);vec3 rd=normalize(fp.xyz/fp.w-uCam);vec4 cp=uInvVP*vec4(0.,0.,1.,1.);vec3 fw=normalize(cp.xyz/cp.w-uCam);
 float t=zb>=1.?6000.:lin(zb)/dot(rd,fw);
 vec2 g=v*uRes-.5,f=fract(g);ivec2 b=ivec2(floor(g)),mx=ivec2(uRes)-1;vec4 S=vec4(0);float W=0.,sh=0.;
 for(int i=0;i<4;i++){ivec2 e=ivec2(i&1,i>>1);vec2 bw=mix(1.-f,f,vec2(e));ivec2 q=clamp(b+e,ivec2(0),mx);vec4 B=texelFetch(uB,q,0);
  // texel is trustworthy if its scene depth matches ours, or if both surfaces are behind the smoke
  float dz=abs(B.x-t)/t;float k=smoothstep(.98,.90,B.y/min(B.x,t));float w=(bw.x*bw.y+1e-4)*mix(.02/(.02+dz*dz*60.)+1e-3,1.,k);S+=texelFetch(uA,q,0)*w;sh+=B.z*w;W+=w;}
 S/=W;sh/=W;
 if(zb<1.){vec3 ht=hazeT(hazeOD(uCam.y,rd.y,t));c=c*ht+hazeCol(rd,sh)*(1.-ht);}
 o=vec4(max(c*S.a+S.rgb,0.),1.);}`;
export function createVolume(ctx,noise,blue,lut){
  const q=ctx.q,N={low:10,medium:14,high:18,ultra:22}[q.name]??14,K=q.volSteps<=16?3:q.volSteps<=28?4:5;
  const V=[];for(let i=0;i<N*4;i++)V.push(new THREE.Vector4());
  const mk=()=>{const r=new THREE.WebGLRenderTarget(4,4,{count:2,type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});r.textures[1].minFilter=r.textures[1].magFilter=THREE.NearestFilter;return r};
  const raw=mk(),hist=[mk(),mk()];let hi=0,fresh=true,frame=0,lastShift=0,W=0,H=0;
  const U=ctx.uniforms,val=v=>({value:v});
  const u={uV:val(V),uN:val(0),uSteps:val(q.volSteps),uDepth:val(null),uBlue:val(blue),uNoise:val(noise),uHazeLUT:val(lut),uShadow:val(null),uSM:val(new THREE.Matrix4()),uShaft:val(0),
    uInvVP:val(new THREE.Matrix4()),uPrevVP:val(new THREE.Matrix4()),uCam:val(new THREE.Vector3()),uSunDir:U.uSunDir,uSunL:val(new THREE.Vector3(1,.50,.2).multiplyScalar(2.2)),uAmbT:val(new THREE.Vector3(.2,.25,.33)),uAmbB:val(new THREE.Vector3(.16,.13,.115)),uGround:val(new THREE.Vector3(.10,.045,.018)),
    uJit:val(new THREE.Vector4()),uNF:val(new THREE.Vector2(.5,9000)),uRes:val(new THREE.Vector2()),uShiftZ:val(0),uPx:val(.002),uTime:U.uTime,
    uA:val(null),uB:val(null),uHA:val(null),uHB:val(null),uC:val(null),uReset:val(1)};
  const march=fsPass(MARCH(N,K).replace('MAXSTEP',String(q.volSteps)),u,{defines:{PACKED:1}}),taa=fsPass(TAA,u),comp=fsPass(COMP,u);
  const vp=new THREE.Matrix4(),tm=new THREE.Matrix4();
  return{V,N,u,raw,march,smoke:()=>hist[hi],reset(){fresh=true},
    setCamera(cam){u.uCam.value.setFromMatrixPosition(cam.matrixWorld);vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);u.uInvVP.value.copy(vp).invert();u.uNF.value.set(cam.near,cam.far);u.uShiftZ.value=ctx.shiftZ},
    render(src,dst,cam){const r=ctx.renderer,w=Math.max(8,Math.round(src.width*q.volScale)),h=Math.max(8,Math.round(src.height*q.volScale));
      if(w!==W||h!==H){W=w;H=h;for(const t of[raw,...hist])t.setSize(w,h);u.uRes.value.set(w,h);fresh=true}
      u.uPx.value=2*Math.tan(cam.fov*Math.PI/360)/h;frame++;
      const g=frame*.61803399;u.uJit.value.set((frame*37)%64,(frame*17)%64,g-Math.floor(g),0);
      const L=ctx.buildings?.cascades?.[1]||ctx.buildings?.sun,sm=L?.shadow?.map;if(sm&&L.castShadow&&q.detail>0&&!ctx.noShafts){u.uShadow.value=sm.texture;u.uSM.value.copy(L.shadow.matrix);u.uShaft.value=1}else u.uShaft.value=0;
      u.uDepth.value=src.depthTexture;march.render(r,raw);
      const d=ctx.shiftZ-lastShift;if(d){lastShift=ctx.shiftZ;u.uPrevVP.value.multiply(tm.makeTranslation(0,0,-d))}
      const p=hist[hi],n=hist[hi^1];u.uA.value=raw.textures[0];u.uB.value=raw.textures[1];u.uHA.value=p.textures[0];u.uHB.value=p.textures[1];u.uReset.value=fresh?1:0;taa.render(r,n);hi^=1;fresh=false;
      u.uPrevVP.value.copy(vp);
      u.uA.value=n.textures[0];u.uB.value=n.textures[1];u.uC.value=src.texture;comp.render(r,dst)}}}
