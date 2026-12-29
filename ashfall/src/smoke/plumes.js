// Tall smoke columns. One instanced ribbon strip per plume follows the path real smoke takes (rises, bends over with the wind,
// spreads under the inversion). Everything that shapes it is a function of the time the smoke was emitted, so it travels with the flow.
// The picture on it is the simulated plume slice (periodic along the axis); eddy size doubles octave by octave as the plume widens.
import * as THREE from 'three';
import {COMMON,HAZEV,FRAG} from './glsl.js';
// iA xyz r0 | iB H seed fade tauMax | iC albedo k | iD glow age riseSpeed spread
export const PATH=/*glsl*/`
float rise(float H,float w,float tau){return H*(1.-exp(-pow(tau*w/H,.80)));}
vec3 base(float tau,vec4 B,vec4 D,float r0,out float y,out float R){float H=B.x;y=rise(H,D.z,tau);float h=y/H;
 R=(r0*1.05+(.21*y+.55*pow(tau,.72)*h*h)*D.w);float dr=tau-7.*(1.-exp(-tau/7.));vec2 x=uWindS.xz*dr*(.62+.62*h);return vec3(x.x,y,x.y);}
// slow swings across the path: whole puffs were released a little off centre and keep that offset as they travel
vec2 sway(float tau,float R,float seed){float b=uTime-tau,s=seed*61.;vec2 m=vec2(0.);for(int i=0;i<4;i++){float P=6.*pow(2.4,float(i)),k=tau/P;float a=R*.17*smoothstep(.3,1.1,k)*(1.-smoothstep(2.4,4.2,k));float q=b*6.2832/P+s*float(i+1);m+=a*vec2(sin(q)+.35*sin(q*1.7+1.),cos(q*.83+s));}return m;}`;
export function createPlumes(ctx,cu,sheets,max){
  const SEG=ctx.q.detail?34:26,pos=[],idx=[];for(let i=0;i<=SEG;i++)pos.push(-1,i/SEG,0,1,i/SEG,0);for(let i=0;i<SEG;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setIndex(idx);
  const at={};for(const n of['iA','iB','iC','iD']){const b=at[n]=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4);b.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,b)}g.instanceCount=0;
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:{...cu,tA:sheets.plume.t1,tB:sheets.plume.t2,tM:sheets.plume.mv,uGap:{value:sheets.meta.plume.gap}},
    vertexShader:COMMON+HAZEV(cu.__haze)+PATH+/*glsl*/`
    in vec4 iA,iB,iC,iD;out vec2 vU;out vec4 vF;out vec3 vS;flat out vec4 vI;flat out vec4 vC;out vec2 vL;out float vMu;
    void main(){float s=position.y,tau=iB.w*pow(s,2.1)+.02;float y,R,y2,R2;vec3 p=base(tau,iB,iD,iA.w,y,R),n=base(tau*1.02+.12,iB,iD,iA.w,y2,R2);
     float speed=max(length(n-p)/(tau*.02+.12),1.);vec3 T=normalize(n-p);vec3 N1=normalize(cross(T,vec3(.31,.05,.95)+1e-4)),N2=cross(T,N1);vec2 sw=sway(tau,R,iB.y);p+=N1*sw.x+N2*sw.y;vec3 c=iA.xyz+p,v=uCam-c;float dc=length(v);v/=dc;vec3 S=cross(T,v);float sl=length(S);S=sl>1e-3?S/sl:vec3(1.,0.,0.);vec3 F=normalize(cross(S,T));
     float h=y/iB.x,cap=h*h*h*h;float rw=R*sqrt(mix(1.,2.6,cap)*(1.-S.y*S.y)+mix(1.,.42,cap)*S.y*S.y); // flattens under the inversion
     float W=rw*1.42;vec3 q=c+S*position.x*W;
     float tl=6.4*R/speed;vU=vec2(position.x,-(uTime-tau));vL=vec2(log2(tl),0.);
     vS=vec3(dot(uSunDir,S),dot(uSunDir,T),dot(uSunDir,F));vMu=max(-dot(uSunDir,v),0.);
     float a=iB.z*smoothstep(0.,.012,s)*smoothstep(1.,.55,s)*smoothstep(tau-3.,tau+3.+tau*.1,iD.y);
     vec3 S2=normalize(cross(normalize(base(tau*1.10+.6,iB,iD,iA.w,y2,R2)-n),uCam-iA.xyz-n)+1e-5);float turn=length(S2-S)/max(tau*.08*speed+speed*.48,1.)*W;a*=(1.-smoothstep(.9,1.6,turn))*smoothstep(.50,.80,sl)*smoothstep(R*.55,R*1.9,dc);
     float glow=iD.x*exp(-y/(iA.w*2.6));vF=vec4(a,glow,R,iC.w*mix(1.35,.55,smoothstep(.15,1.,s)));vI=vec4(iB.y,0.,0.,0.);vC=vec4(iC.rgb,0.);
     haze(q);hzA*=.20;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader:'precision highp int;\n'+COMMON+FRAG+/*glsl*/`
    in vec2 vU;in vec4 vF;in vec3 vS;flat in vec4 vI;flat in vec4 vC;in vec2 vL;in float vMu;out vec4 o;
    uniform sampler2D tA,tB,tM;uniform float uGap;const float NF=16.;
    void lay(float n,vec2 gx,vec2 gy,out vec4 a,out vec4 c){float tl=exp2(n),h=h1(n*3.7+vI.x*91.),fl=h1(n*7.1+vI.x*37.)<.5?-1.:1.;
     vec2 uv=vec2(.5+.5*vU.x*fl,vU.y/tl+h*5.);float t=uTime/(tl*NF*uGap)+h*3.;t=fract(t)*NF;float f0=floor(t),f1=mod(f0+1.,NF),k=t-f0;
     vec2 x0=vec2((clamp(uv.x,.004,.996)+f0)/NF,uv.y),x1=vec2((clamp(uv.x,.004,.996)+f1)/NF,uv.y);
     vec2 m0=(texture(tM,x0).rg-.50196)*2.,m1=(texture(tM,x1).rg-.50196)*2.;
     x0-=m0*vec2(1./NF,1.)*uGap*1.5*vec2(1.,1./3.)*k;x1+=m1*vec2(1./NF,1.)*uGap*1.5*vec2(1.,1./3.)*(1.-k);
     vec2 sc=vec2(fl*.5/NF,1./tl);gx*=sc;gy*=sc;
     a=mix(textureGrad(tA,x0,gx,gy),textureGrad(tA,x1,gx,gy),k);c=mix(textureGrad(tB,x0,gx,gy),textureGrad(tB,x1,gx,gy),k);if(fl<0.)a.xy=a.yx;}
    void main(){if(vF.x<.004)discard;vec2 gx=dFdx(vU),gy=dFdy(vU);float n=floor(vL.x),f=vL.x-n;float w=smoothstep(.30,.70,f);vec4 a,c,a2,c2;
     if(w<.999)lay(n,gx,gy,a,c);if(w>.001){lay(n+1.,gx,gy,a2,c2);if(w<.999){a=mix(a,a2,w);c=mix(c,c2,w);}else{a=a2;c=c2;}}
     float al=1.-pow(max(1.-a.w,0.),vF.w);al*=vF.x*clamp((sceneZ()-viewZ())/(vF.z*.6+1.),0.,1.);if(al<.004)discard;
     {float mg=clamp(-.4-log2(max(length(gx),length(gy))*140.),0.,1.);if(mg>.01){vec2 q=vec2(vU.x*5.5+vI.x*7.,vU.y/exp2(n+w)*4.);q=vec2((.32+.36*abs(fract(q.x*.5)*2.-1.)+floor(vI.x*15.9))/NF,q.y);vec4 e=texture(tA,q);float m=dot(e.xyz,vec3(.33));a.xyz*=mix(1.,.45+1.6*m,mg);c.xyz*=mix(1.,.45+1.6*m,mg);a.w=clamp(a.w-(1.-a.w)*mg*(1.2-2.*m),0.,1.);al=min(al,(1.-pow(1.-a.w,vF.w))*vF.x);}}
     a.xyz=mix(vec3(.25),a.xyz,vF.x);c.xyz=mix(vec3(.25),c.xyz,vF.x);vec3 L=sixway(a.xyz,c.xyz,normalize(vS),vMu,vC.rgb,vF.y);
     o=vec4((L*hzT+hzA)*al,al);}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=1;
  return{mesh,at,set(n){g.instanceCount=n;mesh.visible=n>0;if(n)for(const k in at){at[k].clearUpdateRanges();at[k].addUpdateRange(0,n*4);at[k].needsUpdate=true}}}}
// The same path on the CPU (for puffs near the camera and for sorting)
const st=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
export function plumePoint(o,p,tau,wind,time){const f=t=>{const y=p.H*(1-Math.exp(-Math.pow(t*p.w/p.H,.8))),h=y/p.H,k=(t-7*(1-Math.exp(-t/7)))*(.62+.62*h);f.x=wind.x*k;f.y=y;f.z=wind.z*k;f.h=h};
  f(tau*1.02+.12);let tx=f.x,ty=f.y,tz=f.z;f(tau);const x=f.x,y=f.y,z=f.z,h=f.h,R=p.r0*1.05+(.21*y+.55*Math.pow(tau,.72)*h*h)*p.spread;tx-=x;ty-=y;tz-=z;let l=1/Math.hypot(tx,ty,tz);o.sp=Math.max(1,1/(l*(tau*.02+.12)));tx*=l;ty*=l;tz*=l;
  let ax=ty*.95-tz*.05,ay=tz*.31-tx*.95,az=tx*.05-ty*.31;l=1/Math.hypot(ax,ay,az);ax*=l;ay*=l;az*=l;o.tx=tx;o.ty=ty;o.tz=tz;const bx=ty*az-tz*ay,by=tz*ax-tx*az,bz=tx*ay-ty*ax;
  let u=0,v=0;const b=time-tau,s=p.seed*61;for(let i=0;i<4;i++){const P=6*Math.pow(2.4,i),k=tau/P,a=R*.17*st(.3,1.1,k)*(1-st(2.4,4.2,k)),q=b*6.2832/P+s*(i+1);u+=a*(Math.sin(q)+.35*Math.sin(q*1.7+1));v+=a*Math.cos(q*.83+s)}
  o.x=p.x+x+ax*u+bx*v;o.y=p.y+y+ay*u+by*v;o.z=p.z+z+az*u+bz*v;o.R=R;return o}
