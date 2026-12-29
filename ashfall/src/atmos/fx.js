import * as THREE from 'three';
import {HAZE,BB} from './glsl.js';
// Everything drawn after the smoke composite: flames, small puffs, ribbons, sparks, embers.
// The target has no depth buffer, so fragments test the scene depth themselves and are dimmed by smoke in front of them.
const FX=HAZE+/*glsl*/`
uniform sampler2D uDepth,uSA,uSB,uBlue;uniform vec2 uNF,uFull;uniform vec3 uCam,uSunDir,uSunL,uAmbT,uAmbB;uniform highp sampler3D uNoise;uniform float uTime;
float lin(float z){z=z*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
float sceneZ(){return lin(textureLod(uDepth,gl_FragCoord.xy/uFull,0.).r);}
float jit(){return fract(texelFetch(uBlue,ivec2(gl_FragCoord.xy)&63,0).r+floor(uTime*60.)*.618034);}
float smokeVis(float t){vec2 s=gl_FragCoord.xy/uFull;float a=textureLod(uSA,s,0.).a,d=textureLod(uSB,s,0.).y;return mix(1.,a,smoothstep(d-14.,d+10.,t));}
`;
const V=v=>({value:v});
const PRE={transparent:true,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation,glslVersion:THREE.GLSL3,side:THREE.DoubleSide};
const mesh=(g,m,o)=>{const x=new THREE.Mesh(g,m);x.frustumCulled=false;x.matrixAutoUpdate=false;x.renderOrder=o;return x};
const attr=(g,n,a,s)=>{const b=new THREE.InstancedBufferAttribute(a,s);b.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,b);return b};
function base(geo){const g=new THREE.InstancedBufferGeometry();g.index=geo.index;g.setAttribute('position',geo.attributes.position);g.instanceCount=0;return g}

// ---------- flames: ray-marched inside instanced boxes ----------
export function createFlames(ctx,cu){
  const MAX=96,g=base(new THREE.BoxGeometry(1,1,1).translate(0,.5,0)),A=attr(g,'iA',new Float32Array(MAX*4),4),B=attr(g,'iB',new Float32Array(MAX*4),4);
  const steps={low:10,medium:14,high:18,ultra:22}[ctx.q.name]??12;
  const m=new THREE.ShaderMaterial({...PRE,side:THREE.BackSide,uniforms:{...cu,uWind:ctx.uniforms.uWind},
    vertexShader:/*glsl*/`in vec4 iA,iB;out vec3 vP;flat out vec4 vA,vB;void main(){vA=iA;vB=iB;vec3 p=position*vec3(2.1,2.9,2.1);p.y-=.25;p.xz+=vec2(.28,.09)*max(p.y,0.);vP=iA.xyz+p*iA.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader:FX+BB+/*glsl*/`in vec3 vP;flat in vec4 vA,vB;out vec4 o;
    void main(){vec3 d=vP-uCam;float tb=length(d);vec3 rd=d/tb;float D=vA.w;
     vec3 ro=(uCam-vA.xyz)/D;vec3 q0=ro,dr=rd;q0.xz-=vec2(.28,.09)*q0.y;dr.xz-=vec2(.28,.09)*dr.y;
     vec3 iv=1./(dr+vec3(1e-6));vec3 a=(vec3(-1.05,-.25,-1.05)-q0)*iv,b=(vec3(1.05,2.65,1.05)-q0)*iv;vec3 mn=min(a,b),mx=max(a,b);
     float t0=max(max(mn.x,mn.y),max(mn.z,0.)),t1=min(mx.x,min(mx.y,mx.z));
     {float A=dot(dr.xz,dr.xz),B=dot(q0.xz,dr.xz),h=B*B-A*(dot(q0.xz,q0.xz)-.72);if(h<0.)discard;h=sqrt(h);t0=max(t0,(-B-h)/A);t1=min(t1,(-B+h)/A);}
     vec3 fw=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);float zs=sceneZ()/dot(rd,fw)/D;t1=min(t1,zs);if(t1<=t0)discard;
     const int N=${steps};float dt=(t1-t0)/float(N);float j=jit();
     float sp=uTime*2.3/sqrt(D),T=1.;vec3 C=vec3(0);float lod=max(0.,log2(tb/D*.02));
     for(int i=0;i<N;i++){float t=t0+(float(i)+j)*dt;vec3 q=q0+dr*t;float y=max(q.y,0.);
      vec3 n=vec3(q.x*.42,q.y*.21-sp,q.z*.42)+vB.x;vec4 w=textureLod(uNoise,n*.45,lod);q.xz+=(w.ra-.5)*(.35+y*.55);
      vec4 e=textureLod(uNoise,vec3(q.x*.50,q.y*.23-sp*1.15,q.z*.50)+vB.x+(w.gra-.5)*.12,lod),f=textureLod(uNoise,vec3(q.x*1.25,q.y*.55-sp*2.2,q.z*1.25)-vB.x+(e.rgb-.5)*.1,lod);
      float rad=.60*(1.-smoothstep(.3,2.6,y)*.72)*smoothstep(-.25,.10,q.y);
      float s=1.-length(q.xz)/max(rad,.02);
      vec4 f2=textureLod(uNoise,vec3(q.x*3.1,q.y*1.25-sp*4.1,q.z*3.1)+(f.rgb-.5)*.14,lod+.5);float k=s*.85+(e.g-.55)*2.3+(f.g-.55)*1.1+(f2.g-.55)*.65-y*.30+.20-(1.-smoothstep(-.25,.35,q.y))*(.3+f.b*.7);
      float den=smoothstep(.0,.55,k)*step(-.9,s);if(den<.01)continue;
      float te=clamp(.30+k*.42-y*.10,.1,1.);float ex=den*dt*4.6;
      C+=T*bb(te)*(1.-exp(-ex))*1.15;T*=exp(-ex*.8);if(T<.03)break;}
     vec3 ht=hazeT(hazeOD(uCam.y,rd.y,tb));float vis=smokeVis(t0*D+D*.5)*vB.y;
     o=vec4(C*ht*vis,(1.-T)*vis*.85);}`});
  const ms=mesh(g,m,1);
  return{mesh:ms,MAX,A,B,set(n){g.instanceCount=n;ms.visible=n>0;if(n){A.clearUpdateRanges();B.clearUpdateRanges();A.addUpdateRange(0,n*4);B.addUpdateRange(0,n*4);A.needsUpdate=B.needsUpdate=true}}}}

// ---------- pooled small volumetric puffs (hits, debris dust, muzzle of a break) ----------
const quad=new THREE.PlaneGeometry(2,2);
export function createPuffs(ctx,cu){
  const MAX=192,g=base(quad),P=attr(g,'iP',new Float32Array(MAX*4),4),W=attr(g,'iV',new Float32Array(MAX*4),4),S=attr(g,'iS',new Float32Array(MAX*4),4),C=attr(g,'iC',new Float32Array(MAX*4),4);let head=0,last=-99;g.instanceCount=MAX;P.array.fill(-1e6);
  const m=new THREE.ShaderMaterial({...PRE,uniforms:{...cu,uWind:ctx.uniforms.uWind},
    vertexShader:/*glsl*/`in vec4 iP,iV,iS,iC;uniform float uTime;uniform vec3 uWind;out vec3 vP;flat out vec4 vC,vK;flat out vec2 vH;
    void main(){float a=uTime-iP.w,L=iV.w;if(a<0.||a>=L){gl_Position=vec4(2,2,2,1);return;}
     float k=1.-exp(-a*3.5);vec3 c=iP.xyz+iV.xyz*k/3.5+uWind*a*.35+vec3(0,a*iS.w,0);float R=mix(iS.x,iS.y,1.-exp(-a*2.6));
     vC=vec4(c,R);vK=iC;vH=vec2(a/L,iS.z);vec4 q=viewMatrix*vec4(c,1.);float zf=min(q.z+R,-.6);float f=q.z<-R?zf/q.z*1.12:1.;vec2 e=position.xy*R*1.1;q.xy=q.xy*(q.z<-R?zf/q.z:1.)+e*max(f,.2);q.z=zf;
     vP=(inverse(viewMatrix)*vec4(q.xyz,1.)).xyz;gl_Position=projectionMatrix*vec4(q.xyz,1.);}`,
    fragmentShader:FX+BB+/*glsl*/`in vec3 vP;flat in vec4 vC,vK;flat in vec2 vH;out vec4 o;
    float D(vec3 q){float s=1.-length(q);vec3 n=q*.40+vH.y;n.y-=vH.x*.12;vec4 w=textureLod(uNoise,n,0.),e=textureLod(uNoise,n*2.6+(w.rga-.5)*.2,0.);return clamp((s*1.25+(w.g-.55)*2.1+(e.g-.55)*1.5-vH.x*vH.x*1.05)*3.5,0.,1.);}
    void main(){vec3 rd=normalize(vP-uCam),q=(uCam-vC.xyz)/vC.w;float b=dot(q,rd),h=b*b-dot(q,q)+1.;if(h<0.)discard;h=sqrt(h);float t0=max(-b-h,.0),t1=-b+h;
     vec3 fw=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);t1=min(t1,sceneZ()/dot(rd,fw)/vC.w);if(t1<=t0)discard;
     float dt=(t1-t0)/7.,j=jit(),T=1.;vec3 C=vec3(0);
     for(int i=0;i<7;i++){vec3 p=q+rd*(t0+(float(i)+j)*dt);float d=D(p);if(d<.01)continue;float l=D(p+uSunDir*.28);float ex=d*dt*3.2*vK.w;
      vec3 S=vK.rgb*(uSunL*.48*exp(-l*2.4)*smoothstep(0.,60.,p.y*vC.w+vC.y)+mix(uAmbB,uAmbT,p.y*.5+.5)*1.5)+bb(clamp(1.-vH.x*9.,0.,1.)*d*.8*step(.5,vK.w));float a=1.-exp(-ex);C+=T*a*S;T*=1.-a;}
     float t=(t0+t1)*.5*vC.w;vec3 ht=hazeT(hazeOD(uCam.y,rd.y,t));float al=(1.-T)*smoothstep(1.,.55,vH.x),vis=smokeVis(t);C*=smoothstep(1.,.55,vH.x);
     o=vec4((C*ht+hazeCol(rd,1.)*(1.-ht)*al)*vis,al*vis);}`});
  const ms=mesh(g,m,2);
  return{mesh:ms,add(x,y,z,vx,vy,vz,r0,r1,life,rise,r,gg,b,den){const i=head*4;head=(head+1)%MAX;const t=ctx.uniforms.uTime.value;last=Math.max(last,t+life);
      P.array.set([x,y,z,t],i);W.array.set([vx,vy,vz,life],i);S.array.set([r0,r1,Math.random(),rise],i);C.array.set([r,gg,b,den],i);for(const a of[P,W,S,C]){a.addUpdateRange(i,4);a.needsUpdate=true}},
    update(){ms.visible=ctx.uniforms.uTime.value<last},shift(d){for(let i=0;i<MAX;i++)P.array[i*4+2]+=d;P.clearUpdateRanges();P.needsUpdate=true},clear(){last=-99;for(let i=0;i<MAX;i++)W.array[i*4+3]=0;W.clearUpdateRanges();W.needsUpdate=true}}}

// ---------- motion-stretched points: sparks (events) and ambient embers / ash ----------
const STREAK=/*glsl*/`uniform float uTime,uShut;uniform vec3 uVel,uCam;uniform vec2 uFull;
// Quad between where the point is and where it was a shutter ago, relative to the moving camera.
vec4 streak(vec3 a,vec3 b,vec2 c,float size,out float fade){vec4 A=viewMatrix*vec4(a,1.),B=viewMatrix*vec4(b,1.);fade=1.;
 if(A.z>-.7&&B.z>-.7){fade=0.;return vec4(2,2,2,1);}if(A.z>-.7)A=mix(B,A,(-.7-B.z)/(A.z-B.z));if(B.z>-.7)B=mix(A,B,(-.7-A.z)/(B.z-A.z));
 vec4 p=projectionMatrix*A,q=projectionMatrix*B;vec2 s=p.xy/p.w*uFull,e=q.xy/q.w*uFull;vec2 d=s-e;float l=length(d);d=l>.01?d/l:vec2(1,0);
 vec4 r=c.y>0.?p:q;float px=size*projectionMatrix[1][1]*uFull.y/r.w;float w=max(px,1.5);fade=min(1.,px/w*1.6)*min(1.,(w*4.+2.)/(l*.35+w*4.+2.)+.12);
 vec2 off=vec2(-d.y,d.x)*c.x*w+d*c.y*w;r.xy+=off/uFull*r.w;return r;}`;
export function createSparks(ctx,cu){
  const MAX=1536,g=base(quad),P=attr(g,'iP',new Float32Array(MAX*4),4),W=attr(g,'iV',new Float32Array(MAX*4),4),S=attr(g,'iS',new Float32Array(MAX*2),2);let head=0,last=-99;g.instanceCount=MAX;
  const m=new THREE.ShaderMaterial({...PRE,uniforms:cu,vertexShader:`in vec4 iP,iV;in vec2 iS;out vec2 vU;flat out vec4 vK;out float vT;${STREAK}
    vec3 at(float t){float k=iS.y;return iP.xyz+iV.xyz*(1.-exp(-k*t))/k+vec3(0,-9.8,0)*(t/k-(1.-exp(-k*t))/(k*k));}
    void main(){float a=uTime-iP.w;if(a<0.||a>=iV.w){gl_Position=vec4(2,2,2,1);return;}float f;vec3 p=at(a);vT=length(p-uCam);
     gl_Position=streak(p,at(max(a-uShut*1.6,0.))+uVel*uShut,position.xy,iS.x,f);vU=position.xy;float h=a/iV.w;vK=vec4(h,f,p.y<.1?0.:1.,fract(iV.x*7.3));}`,
    fragmentShader:FX+BB+`in vec2 vU;flat in vec4 vK;in float vT;out vec4 o;void main(){float e=(1.-vU.x*vU.x)*(1.-vU.y*vU.y*.6);float z=1./gl_FragCoord.w;float a=e*vK.y*vK.z*step(z,sceneZ())*smokeVis(vT);
     o=vec4(bb(1.02-vK.x*.72)*a*1.1*(1.-vK.x*vK.x)*hazeT(hazeOD(uCam.y,0.,vT)),0.);}`});
  const ms=mesh(g,m,5);
  return{mesh:ms,burst(p,n,speed,life,size,bx=0,by=0,bz=0,nx=0,ny=0,nz=0){n=Math.min(MAX/2,Math.round(n*(.4+.6*ctx.q.particles)));const t=ctx.uniforms.uTime.value;last=Math.max(last,t+life*1.3);
      for(let j=0;j<n;j++){const i=head*4;const u=Math.random()*2-1,a=Math.random()*6.283,r=Math.sqrt(1-u*u),s=speed*(.25+Math.pow(Math.random(),1.6));
        P.array[i]=p.x;P.array[i+1]=p.y;P.array[i+2]=p.z;P.array[i+3]=t;W.array[i]=(r*Math.cos(a)+nx)*s+bx;W.array[i+1]=(u+ny+.15)*s+by;W.array[i+2]=(r*Math.sin(a)+nz)*s+bz;W.array[i+3]=life*(.35+Math.random()*.95);
        S.array[head*2]=size*(.5+Math.random());S.array[head*2+1]=1.1+Math.random()*1.4;head=(head+1)%MAX}
      P.needsUpdate=W.needsUpdate=S.needsUpdate=true},
    update(){ms.visible=ctx.uniforms.uTime.value<last},shift(d){for(let i=0;i<MAX;i++)P.array[i*4+2]+=d;P.needsUpdate=true},clear(){last=-99;for(let i=0;i<MAX;i++)W.array[i*4+3]=0;W.needsUpdate=true}}}
export function createEmbers(ctx,cu){
  const n=Math.round(2600*ctx.q.particles),NF=16,PF=Math.round(34*Math.min(1.2,ctx.q.particles)),tot=n+NF*PF,g=base(quad),a=new Float32Array(tot*4);
  for(let i=0;i<tot;i++){a[i*4]=Math.random();a[i*4+1]=Math.random();a[i*4+2]=Math.random();a[i*4+3]=i<n?-1:Math.floor((i-n)/PF)}
  g.setAttribute('iR',new THREE.InstancedBufferAttribute(a,4));g.instanceCount=tot;
  const uF={value:Array.from({length:NF},()=>new THREE.Vector4())},uT={value:new THREE.Vector3()},uH={value:.17};
  const m=new THREE.ShaderMaterial({...PRE,uniforms:{...cu,uF,uT,uH,uWind:ctx.uniforms.uWind},vertexShader:`in vec4 iR;uniform vec4 uF[${NF}];uniform vec3 uT,uWind;uniform float uH;out vec2 vU;flat out vec4 vK;out float vT;${STREAK}
    const vec3 BOX=vec3(110.,76.,150.);
    vec3 amb(float t){vec3 q=iR.xyz*BOX+uWind*t*(.6+iR.x)+vec3(0,(iR.y<uH?1.7:-.9)*t*(.5+iR.z),0);q+=vec3(sin(t*(1.+iR.x*2.)+iR.z*40.),sin(t*1.7+iR.y*31.)*.5,cos(t*(1.2+iR.y)+iR.x*50.))*.9;return q;}
    vec3 fireE(float t,vec4 F,out float h){float L=2.2+iR.x*2.6,k=t/L+iR.y;h=fract(k);float s=floor(k);vec3 r=fract(sin(vec3(s,s+1.3,s+2.7)*vec3(12.9,78.2,37.7)+iR.xyz*61.)*4375.5)-.5;float a=h*L;
     vec3 q=vec3(r.x,.1,r.z)*F.w*.7+vec3(r.y*2.,0,r.x*2.)*a*1.4+uWind*a*(.5+h)+vec3(0,(5.+iR.z*7.)*a,0);q.xz+=vec2(sin(a*3.+iR.z*30.),cos(a*2.6+iR.x*30.))*(.4+a*.7);return F.xyz+q;}
    void main(){vec3 p,b;float hot,life=0.;float t=uTime,f;
     if(iR.w<0.){p=amb(t)-uT;p=mod(p,BOX)-BOX*.5;b=p-(amb(t)-amb(t-uShut));p+=uCam;b+=uCam;hot=iR.y<uH?1.:0.;if(p.y<.3){gl_Position=vec4(2,2,2,1);return;}
      vec3 e=abs(p-uCam)/(BOX*.5);life=smoothstep(1.,.75,max(e.x,max(e.y,e.z)));life*=hot>.5?.45+.55*sin(t*(6.+iR.x*9.)+iR.z*60.):1.;}
     else{vec4 F=uF[int(iR.w)];if(F.w<=0.){gl_Position=vec4(2,2,2,1);return;}float h,h2;p=fireE(t,F,h);b=p-(uWind+vec3(0,8.,0))*uShut;hot=1.;life=(1.-h)*smoothstep(0.,.04,h);}
     vT=length(p-uCam);gl_Position=streak(p,b+uVel*uShut,position.xy,hot>.5?.030+.035*iR.x*iR.x:.03+.05*iR.z*iR.z,f);vU=position.xy;vK=vec4(hot,f,max(life,0.),iR.x);}`,
    fragmentShader:FX+BB+`in vec2 vU;flat in vec4 vK;in float vT;out vec4 o;void main(){float e=(1.-vU.x*vU.x)*(1.-vU.y*vU.y*.6);float z=1./gl_FragCoord.w;float a=e*vK.y*vK.z*clamp((sceneZ()-z)*2.,0.,1.)*smokeVis(vT);
     if(vK.x>.5)o=vec4(bb(.40+.26*vK.w*vK.w)*1.5*a*hazeT(hazeOD(uCam.y,0.,vT)),0.);else o=vec4((uAmbT*.35+uSunL*.03)*a*.55,a*.55);}`});
  return{mesh:mesh(g,m,4),uF,uT,uH,NF}}

// ---------- ribbons: missile smoke, contrails ----------
export function createRibbons(ctx,cu){
  const TR=22,L=112,S=L+1,F=16,n=TR*S+1,buf=new Float32Array(n*F),ib=new THREE.InstancedInterleavedBuffer(buf,F,1);ib.setUsage(THREE.DynamicDrawUsage);
  const g=base(quad),A=(k,o,s)=>g.setAttribute(k,new THREE.InterleavedBufferAttribute(ib,s,o));
  // point: pos3 birth | tan3 dist | color3 width | life link expand seed ; instance i joins point i and i+1
  A('a0',0,4);A('a1',4,4);A('a2',8,4);A('a3',12,4);
  const buf2=new Float32Array(n*F),ib2=new THREE.InstancedInterleavedBuffer(buf2,F,1);ib2.setUsage(THREE.DynamicDrawUsage);
  const B=(k,o,s)=>g.setAttribute(k,new THREE.InterleavedBufferAttribute(ib2,s,o));B('b0',0,4);B('b1',4,4);B('b2',8,4);B('b3',12,4);
  g.instanceCount=TR*S;
  const m=new THREE.ShaderMaterial({...PRE,side:THREE.DoubleSide,uniforms:{...cu,uWind:ctx.uniforms.uWind},vertexShader:/*glsl*/`in vec4 a0,a1,a2,a3,b0,b1,b2,b3;uniform float uTime;uniform vec3 uWind,uCam;out vec3 vP;out vec4 vK;out vec3 vC,vS;out float vSeed;
    void main(){float ag=uTime-a0.w;if(a3.y<.5||a3.x<=0.||ag>a3.x){gl_Position=vec4(2,2,2,1);return;}bool h=position.x>0.;vec4 p=h?b0:a0,q=h?b1:a1,c=h?b2:a2,e=h?b3:a3;
     float a=max(uTime-p.w,0.);float dist=q.w;vec3 P=p.xyz+uWind*a*.5;float tw=min(a*.9,1.)*c.w*.9*(1.+a*.8);P+=vec3(sin(dist*.11+a*.7),cos(dist*.083-a*.5),sin(dist*.071+2.))*tw;
     float w=c.w*(1.+e.z*(1.-exp(-a*1.3))*3.+e.z*a*.35);vec3 T=normalize(q.xyz),v=P-uCam,s=cross(T,v);float l=length(s);s=l>1e-4?s/l:vec3(1,0,0);
     vP=P+s*position.y*w;vS=s;vK=vec4(position.y,a/max(e.x,.01),dist,w);vC=c.rgb;vSeed=e.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader:FX+/*glsl*/`in vec3 vP;in vec4 vK;in vec3 vC,vS;in float vSeed;out vec4 o;
    void main(){vec3 d=vP-uCam;float t=length(d);vec3 rd=d/t;float x=vK.x,a=vK.y;float th=sqrt(max(1.-x*x,0.));
     vec3 n=vec3(x*.22,vK.z*.034,a*.6)+vSeed;vec4 w=textureLod(uNoise,n,0.),e=textureLod(uNoise,n*vec3(2.6,2.6,1.4)+(w.rga-.5)*.25,0.);
     float k=th*1.15+(w.g-.55)*1.7+(e.g-.55)*1.2-.34-a*.6;float den=smoothstep(0.,.95,k)*(1.-a)*mix(.9,.62,smoothstep(0.,.25,a))*smoothstep(1.,3.5,t);if(den<.004)discard;
     float z=1./gl_FragCoord.w;den*=clamp((sceneZ()-z)/(.3+vK.w*.4),0.,1.);
     vec3 N=normalize(vS*x-rd*th+vec3(0,(w.g-.5)*.8,0));float mu=max(dot(rd,uSunDir),0.);float sun=.30+.7*clamp(dot(N,uSunDir)*.5+.5,0.,1.);sun*=1.+3.*pow(mu,6.);
     vec3 C=vC*(uSunL*.30*sun*smoothstep(5.,70.,vP.y)+mix(uAmbB,uAmbT,N.y*.5+.5)*1.5);vec3 ht=hazeT(hazeOD(uCam.y,rd.y,t));float al=den*.92*smokeVis(t);
     o=vec4((C*ht+hazeCol(rd,1.)*(1.-ht))*al,al);}`});
  const ms=mesh(g,m,3);const T=[];for(let i=0;i<TR;i++)T.push({i,used:false,gen:0,head:0,n:0,dist:0,last:new THREE.Vector3(),end:0,stopped:true,life:1,width:1,exp:1,r:1,g:1,b:1,seed:Math.random()});
  let dirty=false;const now=()=>ctx.uniforms.uTime.value;
  function put(t,k,p,v,age){const o=(t.i*S+k)*F,l=Math.hypot(v.x,v.y,v.z)||1;buf[o]=p.x;buf[o+1]=p.y;buf[o+2]=p.z;buf[o+3]=now();buf[o+4]=v.x/l;buf[o+5]=v.y/l;buf[o+6]=v.z/l;buf[o+7]=t.dist;buf[o+8]=t.r;buf[o+9]=t.g;buf[o+10]=t.b;buf[o+11]=t.width;buf[o+12]=t.life;buf[o+13]=0;buf[o+14]=t.exp;buf[o+15]=t.seed;
    if(k===0){buf.copyWithin((t.i*S+L)*F,o,o+F);buf[(t.i*S+L)*F+13]=0}dirty=true}
  const link=(t,k,v)=>{buf[(t.i*S+k)*F+13]=v};
  function clear(t){for(let k=0;k<S;k++)buf[(t.i*S+k)*F+12]=0;t.n=0;t.head=0;t.dist=0;dirty=true}
  const col=new THREE.Color(),dummy={emit(){},stop(){}};
  return{mesh:ms,trail(o={}){let t=T.find(x=>!x.used);if(!t){t=null;for(const x of T)if(x.stopped&&(!t||x.end<t.end))t=x;if(!t)return dummy}
      clear(t);t.used=true;t.stopped=false;const gen=++t.gen;t.life=o.life??2.5;t.width=(o.width??1)*.5;t.exp=o.expand??1;col.set(o.color??0xd8d4d0);t.r=col.r;t.g=col.g;t.b=col.b;t.seed=Math.random();const sp=Math.max(o.spacing??0,2.5,t.width*2.2);let hv=null;
      const h={emit(p,v){if(t.gen!==gen||t.stopped)return;hv=v;t.stepLen=Math.max(sp,(Math.hypot(v.x,v.y,v.z)*t.life)/(L-4));
          if(t.n===0){put(t,0,p,v);t.head=0;t.n=1;t.last.copy(p);t.head=1;put(t,1,p,v);link(t,0,1);return}
          const d=t.last.distanceTo(p),base=t.dist;t.dist=base+d;put(t,t.head,p,v);const prev=(t.head+L-1)%L;link(t,prev,1);
          if(d>=t.stepLen){t.last.copy(p);t.head=(t.head+1)%L;t.n++;put(t,t.head,p,v);link(t,(t.head+L-1)%L,1)}else t.dist=base},
        stop(){if(t.gen!==gen||t.stopped)return;t.stopped=true;t.end=now()+t.life}};return h},
    update(){let any=false;const n=now();for(const t of T)if(t.used){any=true;if(t.stopped&&n>t.end){t.used=false;clear(t)}}ms.visible=any;
      if(dirty){buf2.set(buf.subarray(F));/* point i+1 */for(const t of T){const o=(t.i*S+L-1)*F;buf2.set(buf.subarray((t.i*S)*F,(t.i*S)*F+F),o)}ib.needsUpdate=ib2.needsUpdate=true;dirty=false}},
    shift(d){for(let i=0;i<n;i++)buf[i*F+2]+=d;for(const t of T)t.last.z+=d;dirty=true},clear(){for(const t of T){t.used=false;t.stopped=true;t.gen++;clear(t)}}}}
