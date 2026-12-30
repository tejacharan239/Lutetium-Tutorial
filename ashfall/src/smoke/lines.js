// Ribbons (missile smoke, contrails, debris streaks), sparks, embers and ash.
import * as THREE from 'three';
import {COMMON,HAZEV,FRAG} from './glsl.js';
const PRE={glslVersion:THREE.GLSL3,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor};
const quad=()=>{const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);g.instanceCount=0;return g};
const mk=(g,m,o)=>{const x=new THREE.Mesh(g,m);x.frustumCulled=false;x.matrixAutoUpdate=false;x.renderOrder=o;return x};
export function createRibbons(ctx,cu,sheets){
  const TR=ctx.q.detail?30:20,L=ctx.q.detail?96:64,ST=L+1,F=16,n=TR*ST+1,buf=new Float32Array(n*F),buf2=new Float32Array(n*F),g=quad();
  const ib=new THREE.InstancedInterleavedBuffer(buf,F,1),ib2=new THREE.InstancedInterleavedBuffer(buf2,F,1);for(const b of[ib,ib2])b.setUsage(THREE.DynamicDrawUsage);
  // point: pos birth | tangent dist | colour radius | life link expand seed. Instance i joins point i (a) and i+1 (b).
  for(let i=0;i<4;i++){g.setAttribute('a'+i,new THREE.InterleavedBufferAttribute(ib,4,i*4));g.setAttribute('b'+i,new THREE.InterleavedBufferAttribute(ib2,4,i*4))}g.instanceCount=TR*ST;
  const m=new THREE.ShaderMaterial({...PRE,uniforms:{...cu,tA:sheets.plume.t1,tB:sheets.plume.t2},vertexShader:COMMON+HAZEV(cu.__haze)+/*glsl*/`
    in vec4 a0,a1,a2,a3,b0,b1,b2,b3;out vec4 vK;out vec3 vC,vS;out float vMu;flat out float vSeed;
    void main(){float ag=uTime-a0.w;if(a3.y<.5||a3.x<=0.||ag>a3.x){gl_Position=vec4(2.,2.,2.,1.);return;}bool h=position.x>0.;vec4 p=h?b0:a0,q=h?b1:a1,c=h?b2:a2,e=h?b3:a3;
     float a=max(uTime-p.w,0.);vec3 P=p.xyz+uWindS*a*.6;float tw=min(a*.8,1.)*c.w*.8*(1.+a*.9);P+=vec3(sin(q.w*.09+a*.6),cos(q.w*.067-a*.4),sin(q.w*.055+2.))*tw;
     float w=c.w*(1.+e.z*(1.-exp(-a*1.6))*3.2+e.z*a*.45);vec3 T=normalize(q.xyz),v=uCam-P;float dc=length(v);v/=dc;vec3 s=cross(T,v);float l=length(s);s=l>1e-4?s/l:vec3(1.,0.,0.);vec3 F=cross(s,T);
     vec3 vP=P+s*position.y*w*1.35;vS=vec3(dot(uSunDir,s),dot(uSunDir,T),dot(uSunDir,F));vMu=max(-dot(uSunDir,v),0.);
     vK=vec4(position.y,a/max(e.x,.01),q.w/max(c.w*(1.+e.z*2.6)*6.5,1.),smoothstep(w*.4,w*2.2+1.,dc)*smoothstep(0.,.10,a)*smoothstep(.38,.75,l));vC=c.rgb;vSeed=e.w;haze(vP);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
    fragmentShader:COMMON+FRAG+/*glsl*/`in vec4 vK;in vec3 vC,vS;in float vMu;flat in float vSeed;out vec4 o;uniform sampler2D tA,tB;
    void main(){float a=vK.y;float fr=floor(vSeed*16.);vec2 u=vec2((fr+clamp(.5+.5*vK.x,.004,.996))/16.,vK.z+vSeed*7.);vec4 p=texture(tA,u),c=texture(tB,u);
     float od=-log(1.-min(p.w*1.05,1.)*.985)*mix(1.,1.9*smoothstep(.16,.6,(p.x+p.y+p.z+c.y)*.25),smoothstep(.05,.7,a));float al=1.-exp(-od*mix(1.5,.12,pow(a,.5)));al*=(1.-a)*(1.-a*.4)*vK.w*clamp((sceneZ()-viewZ())*.7,0.,1.);if(!(al>=.004))discard;
     vec3 C=sixway(p.xyz,c.xyz,normalize(vS),vMu,vC,0.);o=vec4((C*hzT+hzA)*al,al);}`});
  const ms=mk(g,m,3),T=[];for(let i=0;i<TR;i++)T.push({i,used:false,gen:0,head:0,n:0,dist:0,last:new THREE.Vector3(),end:0,stopped:true,life:1,width:1,exp:1,r:1,g:1,b:1,seed:0});
  let dirty=false,ctr=0;const now=()=>ctx.uniforms.uTime.value;
  function put(t,k,p,v){const o=(t.i*ST+k)*F,l=Math.hypot(v.x,v.y,v.z)||1;buf[o]=p.x;buf[o+1]=p.y;buf[o+2]=p.z;buf[o+3]=now();buf[o+4]=v.x/l;buf[o+5]=v.y/l;buf[o+6]=v.z/l;buf[o+7]=t.dist;buf[o+8]=t.r;buf[o+9]=t.g;buf[o+10]=t.b;buf[o+11]=t.width;buf[o+12]=t.life;buf[o+13]=0;buf[o+14]=t.exp;buf[o+15]=t.seed;dirty=true}
  const link=(t,k,v)=>{buf[(t.i*ST+k)*F+13]=v};
  function clear(t){for(let k=0;k<ST;k++)buf[(t.i*ST+k)*F+12]=0;t.n=t.head=0;t.dist=0;dirty=true}
  const col=new THREE.Color(),dummy={emit(){},stop(){}};
  return{mesh:ms,trail(o={}){let t=T.find(x=>!x.used);if(!t){for(const x of T)if(x.stopped&&(!t||x.end<t.end))t=x;if(!t)return dummy}
      clear(t);t.used=true;t.stopped=false;const gen=++t.gen;t.life=o.life??2.5;t.width=(o.width??1)*.5;t.exp=o.expand??1;col.set(o.color??0xd8d4d0);t.r=col.r;t.g=col.g;t.b=col.b;t.seed=(ctr=(ctr+.618)%1);const sp=Math.max(o.spacing??0,2.5,t.width*2.2);
      return{emit(p,v){if(t.gen!==gen||t.stopped)return;const step=Math.max(sp,Math.hypot(v.x,v.y,v.z)*t.life/(L-4));
          if(t.n===0){put(t,0,p,v);t.n=1;t.last.copy(p);t.head=1;put(t,1,p,v);link(t,0,1);return}
          const d=t.last.distanceTo(p),base=t.dist;t.dist=base+d;put(t,t.head,p,v);link(t,(t.head+L-1)%L,1);
          if(d>=step){t.last.copy(p);t.head=(t.head+1)%L;t.n++;put(t,t.head,p,v);link(t,(t.head+L-1)%L,1)}else t.dist=base},
        stop(){if(t.gen!==gen||t.stopped)return;t.stopped=true;t.end=now()+t.life}}},
    update(){let any=false;const t0=now();for(const t of T)if(t.used){any=true;if(t.stopped&&t0>t.end){t.used=false;clear(t)}}ms.visible=any;
      if(dirty){buf2.set(buf.subarray(F));for(const t of T){const o=(t.i*ST+L-1)*F,z=t.i*ST*F;for(let j=0;j<F;j++)buf2[o+j]=buf[z+j]}ib.needsUpdate=ib2.needsUpdate=true;dirty=false}},
    shift(dx,dz){for(let i=0;i<n;i++){buf[i*F]+=dx;buf[i*F+2]+=dz}for(const t of T){t.last.x+=dx;t.last.z+=dz}dirty=true},clear(){for(const t of T){t.used=false;t.stopped=true;t.gen++;clear(t)}}}}

// A hot point drawn along its real path during the exposure: bright round head, tapering and cooling tail.
const STREAK=/*glsl*/`uniform float uShut;uniform vec3 uVel;uniform vec2 uFull;
vec4 streak(vec3 a,vec3 b,vec2 c,float size,out float fade){vec4 A=viewMatrix*vec4(a,1.),B=viewMatrix*vec4(b,1.);fade=0.;
 if(A.z>-.7&&B.z>-.7)return vec4(2.,2.,2.,1.);if(A.z>-.7)A=mix(B,A,(-.7-B.z)/(A.z-B.z));if(B.z>-.7)B=mix(A,B,(-.7-A.z)/(B.z-A.z));
 vec4 p=projectionMatrix*A,q=projectionMatrix*B;vec2 s=p.xy/p.w*uFull*.5,e=q.xy/q.w*uFull*.5;vec2 d=s-e;float l=length(d);d=l>.01?d/l:vec2(1.,0.);
 vec4 r=c.y>0.?p:q;float px=size*projectionMatrix[1][1]*uFull.y*.5/r.w,pm=max(uFull.y/900.,.8);float w=clamp(px,pm,pm*3.2);
 fade=clamp(px/w,.0,1.5)*min(1.,(w*5.+3.)/(l+w*3.)); // energy is spread along the streak
 vec2 off=vec2(-d.y,d.x)*c.x*w*(c.y>0.?1.:.35)+d*c.y*w*.8;r.xy+=off/(uFull*.5)*r.w;return r;}`;
const SF='in vec2 vU;flat in vec4 vK;out vec4 o;float prof(){float y=vU.y*.5+.5;float w=mix(.35,1.,y);float x=vU.x;return exp(-x*x*3.2)*smoothstep(1.,.72,y)*y*y;}';
export function createSparks(ctx,cu){
  const MAX=ctx.q.detail?1400:700,g=quad(),A=(n,s)=>{const b=new THREE.InstancedBufferAttribute(new Float32Array(MAX*s),s);b.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,b);return b},P=A('iP',4),W=A('iV',4),Z=A('iS',2);let head=0,last=-99;g.instanceCount=MAX;
  const m=new THREE.ShaderMaterial({...PRE,uniforms:cu,vertexShader:COMMON+HAZEV(cu.__haze)+STREAK+/*glsl*/`in vec4 iP,iV;in vec2 iS;out vec2 vU;flat out vec4 vK;
    vec3 at(float t){float k=iS.y;return iP.xyz+iV.xyz*(1.-exp(-k*t))/k+vec3(0.,-9.8,0.)*(t/k-(1.-exp(-k*t))/(k*k));}
    void main(){float a=uTime-iP.w;if(a<0.||a>=iV.w){gl_Position=vec4(2.,2.,2.,1.);return;}float f;vec3 p=at(a);
     gl_Position=streak(p,at(max(a-uShut*1.5,0.))+uVel*uShut,position.xy,iS.x,f);vU=position.xy;haze(p);vK=vec4(a/iV.w,f,p.y<.05?0.:1.,h1(iV.x*7.3+iP.w));}`,
    fragmentShader:COMMON+FRAG+SF+`void main(){float h=vK.x;float a=prof()*vK.y*vK.z*step(viewZ(),sceneZ());float tw=.65+.7*h1(floor(uTime*40.)+vK.w*99.);o=vec4(bb(1.08-h*.66-(1.-vU.y)*.06)*hzT*a*2.2*tw*(1.-h*h),0.);}`});
  const ms=mk(g,m,5);
  return{mesh:ms,burst(p,n,speed,life,size,bx=0,by=0,bz=0,nx=0,ny=0,nz=0){n=Math.min(MAX/2,Math.round(n*(.45+.55*ctx.q.particles)));const t=ctx.uniforms.uTime.value;last=Math.max(last,t+life*1.4);
      for(let j=0;j<n;j++){const i=head*4,u=Math.random()*2-1,a=Math.random()*6.283,r=Math.sqrt(1-u*u),s=speed*(.15+1.1*Math.pow(Math.random(),1.8));
        P.array[i]=p.x;P.array[i+1]=p.y;P.array[i+2]=p.z;P.array[i+3]=t;W.array[i]=(r*Math.cos(a)+nx)*s+bx;W.array[i+1]=(u+ny+.15)*s+by;W.array[i+2]=(r*Math.sin(a)+nz)*s+bz;W.array[i+3]=life*(.25+Math.pow(Math.random(),1.5)*1.15);
        Z.array[head*2]=size*(.4+Math.random()*.8);Z.array[head*2+1]=1.3+Math.random()*2;head=(head+1)%MAX}
      P.needsUpdate=W.needsUpdate=Z.needsUpdate=true},
    update(){ms.visible=ctx.uniforms.uTime.value<last},shift(dx,dz){for(let i=0;i<MAX;i++){P.array[i*4]+=dx;P.array[i*4+2]+=dz}P.needsUpdate=true},clear(){last=-99;for(let i=0;i<MAX;i++)W.array[i*4+3]=0;W.needsUpdate=true}}}
export function createEmbers(ctx,cu){
  const n=Math.round(1500*ctx.q.particles),NF=ctx.q.detail?14:8,PF=ctx.q.detail?46:30,tot=n+NF*PF,g=quad(),a=new Float32Array(tot*4);let sd=1;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let i=0;i<tot;i++){a[i*4]=rnd();a[i*4+1]=rnd();a[i*4+2]=rnd();a[i*4+3]=i<n?-1:Math.floor((i-n)/PF)}
  g.setAttribute('iR',new THREE.InstancedBufferAttribute(a,4));g.instanceCount=tot;
  const uF={value:Array.from({length:NF},()=>new THREE.Vector4())},uT={value:new THREE.Vector3()},uDens={value:0};
  const m=new THREE.ShaderMaterial({...PRE,uniforms:{...cu,uF,uT,uDens},vertexShader:COMMON+HAZEV(cu.__haze)+STREAK+/*glsl*/`in vec4 iR;uniform vec4 uF[${NF}];uniform vec3 uT;uniform float uDens;out vec2 vU;flat out vec4 vK;
    const vec3 BOX=vec3(110.,76.,150.);
    vec3 amb(float t){vec3 q=iR.xyz*BOX+uWindS*t*(.6+iR.x)+vec3(0.,(iR.y<.3?1.3:-.9)*t*(.5+iR.z),0.);return q+vec3(sin(t*(1.+iR.x*2.)+iR.z*40.),sin(t*1.7+iR.y*31.)*.5,cos(t*(1.2+iR.y)+iR.x*50.))*.9;}
    vec3 fireE(float t,vec4 F,out float h){float L=2.+iR.x*3.6,k=t/L+iR.y;h=fract(k);float s=floor(k);vec3 r=fract(sin(vec3(s,s+1.3,s+2.7)*vec3(12.9,78.2,37.7)+iR.xyz*61.)*4375.5)-.5;float a=h*L;
     vec3 q=vec3(r.x,.1,r.z)*F.w*.9+vec3(r.y*2.,0.,r.x*2.)*a*1.6+uWindS*a*min(.25+a*.3,1.)+vec3(0.,(4.+iR.z*9.)*a*(1.-h*.35),0.);float g=.5+a*.8;
     q.xz+=vec2(sin(a*3.1+iR.z*30.),cos(a*2.6+iR.x*30.))*g;q+=vec3(sin(a*7.3+iR.x*50.),cos(a*8.1+iR.y*50.),sin(a*6.7+iR.y*20.))*.35*g;return F.xyz+q;}
    void main(){vec3 p,b;float hot,life=0.,t=uTime,f,h;
     if(iR.w<0.){if(fract(iR.x*7.+iR.z*13.)>uDens){gl_Position=vec4(2.,2.,2.,1.);return;}p=mod(amb(t)-uT,BOX)-BOX*.5;b=p-(amb(t)-amb(t-uShut));p+=uCam;b+=uCam;hot=iR.y<.3?1.:0.;if(p.y<.3){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 e=abs(p-uCam)/(BOX*.5);life=smoothstep(1.,.7,max(e.x,max(e.y,e.z)))*(hot>.5?.4+.6*sin(t*(6.+iR.x*9.)+iR.z*60.):1.);}
     else{vec4 F=uF[int(iR.w)];if(F.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}p=fireE(t,F,h);float h2;b=h*(2.+iR.x*3.6)>uShut*1.5?fireE(t-uShut*1.5,F,h2):p;hot=1.;life=(1.-h)*(1.-h)*smoothstep(0.,.03,h)*(.6+.4*sin(t*17.+iR.z*60.));}
     gl_Position=streak(p,b+uVel*uShut,position.xy,hot>.5?.012+.02*iR.x*iR.x:.015+.035*iR.z*iR.z,f);haze(p);vU=position.xy;vK=vec4(hot,f,max(life,0.),iR.x);}`,
    fragmentShader:COMMON+FRAG+SF+`void main(){float a=prof()*vK.y*vK.z*clamp((sceneZ()-viewZ())*2.,0.,1.);
     if(vK.x>.5)o=vec4(bb(.62+.38*vK.w)*hzT*a*1.7,0.);else{a*=.5;o=vec4((uSkyS*.3+uSunL*.02)*a,a);}}`});
  return{mesh:mk(g,m,4),uF,uT,uDens,NF}}
