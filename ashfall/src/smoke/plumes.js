// Tall smoke columns. One instanced ribbon strip per plume follows the path real smoke takes (rises, bends over with the wind,
// spreads and thins out). Everything that shapes it is a function of the time the smoke was emitted, so it travels with the flow.
// The picture on it is the simulated plume slice (periodic along the axis); eddy size grows in half octaves as the plume widens.
// Three rules keep a flat strip from looking like one: 1 the picture keeps its proportions, also where the plume leans towards the
// viewer (eddies are round from every side); 2 swings are long compared with the width, so the strip never kinks or shears;
// 3 opacity comes from optical depth, which falls as the plume widens: the top opens into wisps and is gone before the strip ends.
import * as THREE from 'three';
import {COMMON,HAZEV,FRAG} from './glsl.js';
// iA xyz r0 | iB H seed fade tauMax | iC albedo k | iD glow age riseSpeed spread | iE wind share, veer (rad at full height), pulsing, bend exponent
export const PATH=/*glsl*/`
vec3 path(float tau,float r0,vec4 B,vec4 D,vec4 E,out float y,out float R,out vec3 sw){float H=B.x;y=H*(1.-exp(-pow(tau*D.z/H,E.w)));float h=y/H;
 R=r0*(1.05-.35*exp(-y/(r0*2.)))+(.21*y+.55*pow(tau,.72)*h*h)*D.w;float k=(tau-7.*(1.-exp(-tau/7.)))*(.62+.62*h)*E.x,c=cos(E.y*h),s=sin(E.y*h);
 vec3 p=vec3(uWindS.x*c-uWindS.z*s,0.,uWindS.x*s+uWindS.z*c)*k;p.y=y;
 // slow swings and pulses (sw, not part of the axis the strip is laid along): whole puffs leave the source a little off centre, larger or smaller, and keep that as they travel
 float b=uTime-tau,sd=B.y*61.,P=9.,u=0.;vec3 m=vec3(0.);for(int i=0;i<5;i++){float x=tau/P,a=smoothstep(.05,.3,x)*(1.-smoothstep(.45,1.05,x)),q=b*6.2832/P+sd*float(i+1);m+=a*vec3(sin(q),.3*sin(q*.71+sd),cos(q*.83+sd));u+=a*sin(q*1.37+sd*2.);P*=2.7;}
 sw=m*R*.13;R*=1.+.10*E.z*u;return p;}`;
export function createPlumes(ctx,cu,sheets,max){
  // every segment has its own four corners (x, end, segment): the fragment shader needs both of its rows
  const SEG=ctx.q.detail?34:26,pos=[],idx=[];for(let i=0;i<SEG;i++){const a=i*4;pos.push(-1,0,i,1,0,i,-1,1,i,1,1,i);idx.push(a,a+1,a+2,a+1,a+3,a+2)}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));g.setIndex(idx);
  const at={};for(const n of['iA','iB','iC','iD','iE']){const b=at[n]=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4);b.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,b)}g.instanceCount=0;
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:{...cu,tA:sheets.plume.t1,tB:sheets.plume.t2,tM:sheets.plume.mv,uGap:{value:sheets.meta.plume.gap}},
    vertexShader:COMMON+HAZEV(cu.__haze)+PATH+/*glsl*/`
    in vec4 iA,iB,iC,iD,iE;out vec4 vR;flat out vec2 vT;out vec4 vF;out vec3 vS;flat out float vI;out vec3 vC;out vec4 vL;out float vMu;
    // one row across the strip: centre, unit vectors across (S) and along (A) it as seen by the viewer, half width, bend (k<0: x=+1 lies inside the turn)
    struct Row{vec3 c,S,A,T,v;float tau,y,R,W,k,sl,dc,adv;};
    Row row(float s){Row r;r.tau=iB.w*pow(s,2.1)+.02;float y2,R2;vec3 sw,s2,p=path(r.tau,iA.w,iB,iD,iE,r.y,r.R,sw),n=path(r.tau*1.02+.12,iA.w,iB,iD,iE,y2,R2,s2);
     float speed=max(length(n-p)/(r.tau*.02+.12),1.);r.T=normalize(n-p);r.c=iA.xyz+p+sw;r.v=uCam-r.c;r.dc=length(r.v);r.v/=r.dc;r.S=cross(r.T,r.v);r.sl=length(r.S);r.S=r.sl>1e-3?r.S/r.sl:vec3(1.,0.,0.);r.A=cross(r.v,r.S);
     float h=r.y/iB.x;r.W=r.R*1.42*(1.+.25*h*h*h*(1.-r.S.y*r.S.y));
     float t2=r.tau*1.10+.6;vec3 q2=path(t2,iA.w,iB,iD,iE,y2,R2,s2)+s2,s3,q3=path(t2*1.02+.12,iA.w,iB,iD,iE,y2,R2,s3);float al=dot(q2-p-sw,r.A);r.adv=max(al/(t2-r.tau),speed*.08);r.k=dot(normalize(cross(q3-q2+s2,uCam-iA.xyz-q2)+1e-5),r.A)*r.W/max(al,1.);return r;}
    float ext(Row r,float x){return x*min(1.,.62/max(-r.k*x,1e-3));} // on the inside of a bend the strip stops short of the centre of the turn: it never folds over
    float shown(Row r,float s){return iB.z*smoothstep(1.,.93,s)*step(r.tau-3.,iD.y)*smoothstep(2.2,1.2,abs(r.k))*smoothstep(.30,.48,r.sl)*smoothstep(r.R*1.25,r.R*1.8,r.dc);}
    void main(){float s=(position.z+position.y)/${SEG}.,s0=position.z/${SEG}.;float so=position.y>.5?s0:s0+1./${SEG}.;Row r=row(s),o=row(so);float a=shown(r,s);
     if(max(a,shown(o,so))<.004){gl_Position=vec4(2.,2.,2.,1.);return;} // nothing to see: costs no pixels
     float x=ext(r,position.x*.94);vec3 q=r.c+r.S*x*r.W;
     // distance along and position across, measured from this row and from the other one: linear in space, so the picture does not shear along the diagonal of the quad
     vec2 me=vec2(0.,x),ot=vec2(dot(q-o.c,o.A),dot(q-o.c,o.S)/o.W);vR=position.y>.5?vec4(ot,me):vec4(me,ot);vT=position.y>.5?vec2(o.tau,r.tau):vec2(r.tau,o.tau);
     vL=vec4(2.*log2(6.*r.W/r.adv),r.y/iA.w,s,smoothstep(r.tau-3.,r.tau+3.+r.tau*.1,iD.y));vec3 F=r.v;
     vS=vec3(dot(uSunDir,r.S),dot(uSunDir,r.A),dot(uSunDir,F));vMu=max(-dot(uSunDir,r.v),0.);
     float glow=iD.x*exp(-r.y/(iA.w*2.1));vF=vec4(a,glow,r.R,iC.w*pow(iA.w/r.R,.75)*(1.-smoothstep(.42,1.,s)));vI=iB.y;vC=mix(iC.rgb,max(iC.rgb,vec3(.15,.144,.137)),smoothstep(.15,.9,s)*.55);
     haze(q);gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader:'precision highp int;\n'+COMMON+FRAG+/*glsl*/`
    in vec4 vR;flat in vec2 vT;in vec4 vF;in vec3 vS;flat in float vI;in vec3 vC;in vec4 vL;in float vMu;out vec4 o;
    uniform sampler2D tA,tB,tM;uniform float uGap;const float NF=16.;vec2 vU;
    void lay(float n,vec2 gx,vec2 gy,out vec4 a,out vec4 c){float tl=exp2(n*.5),h=h1(n*3.7+vI*91.),fl=h1(n*7.1+vI*37.)<.5?-1.:1.;
     vec2 uv=vec2(.5+.5*vU.x*fl,vU.y/tl+h*5.);float t=uTime/(tl*NF*uGap)+h*3.;t=fract(t)*NF;float f0=floor(t),f1=mod(f0+1.,NF),k=t-f0;
     vec2 x0=vec2((clamp(uv.x,.004,.996)+f0)/NF,uv.y),x1=vec2((clamp(uv.x,.004,.996)+f1)/NF,uv.y);
     vec2 m0=(texture(tM,x0).rg-.50196)*2.,m1=(texture(tM,x1).rg-.50196)*2.;
     x0-=m0*vec2(1./NF,1.)*uGap*1.5*vec2(1.,1./3.)*k;x1+=m1*vec2(1./NF,1.)*uGap*1.5*vec2(1.,1./3.)*(1.-k);
     vec2 sc=vec2(fl*.5/NF,1./tl);gx*=sc;gy*=sc;
     a=mix(textureGrad(tA,x0,gx,gy),textureGrad(tA,x1,gx,gy),k);c=mix(textureGrad(tB,x0,gx,gy),textureGrad(tB,x1,gx,gy),k);if(fl<0.)a.xy=a.yx;}
    void main(){{float e=vR.x-vR.z,s=clamp(abs(e)>1e-4?vR.x/e:0.,0.,1.);vU=vec2(mix(vR.y,vR.w,s),mix(vT.x,vT.y,s)-uTime);}vec2 gx=dFdx(vU),gy=dFdy(vU);if(vF.x<.004||vF.w<.002)discard;float n=floor(vL.x),f=vL.x-n;float w=smoothstep(.30,.70,f);vec4 a,c,a2,c2;
     if(w<.999)lay(n,gx,gy,a,c);if(w>.001){lay(n+1.,gx,gy,a2,c2);if(w<.999){a=mix(a,a2,w);c=mix(c,c2,w);}else{a=a2;c=c2;}}
     if(a.w<.004)discard;
     // shape: open wisps where the smoke is old, ragged start above the fire, finer billows where the picture is magnified
     float m1=(a.x+a.y+a.z*1.3+c.y*1.2+c.x*.5)*.2,old=smoothstep(.12,.85,vL.z);
     float od=-log(1.-min(a.w*1.07,1.)*.997)*mix(1.,1.9*smoothstep(.16,.62,m1),old);
     float mg=clamp(-.4-log2(max(length(gx),length(gy))*140.),0.,1.),dt=max(mg,old*.6);
     if(dt>.01){vec2 q=vec2(vU.x*5.5+vI*7.,vU.y/exp2((n+w)*.5)*4.);q=vec2((.32+.36*abs(fract(q.x*.5)*2.-1.)+floor(vI*15.9))/NF,q.y);float m=dot(texture(tA,q).xyz,vec3(.33)),b=mix(1.,.12+2.6*m,mg);a.xyz*=b;c.xyz*=b;od*=mix(1.,clamp(m*3.2-.35,.05,1.7),dt*(1.-a.w*.88*(1.-old)));}
     od=max(od,9.*(1.-old)*smoothstep(.45,.15,abs(vU.x))); // no peepholes through the core of a young plume
     od*=smoothstep(0.,1.1,vL.y*1.1+.75-vU.x*vU.x*2.2+m1*.7-.35);
     od*=1.-smoothstep(.76,.93,abs(vU.x));float al=1.-exp(-od*vF.w);/* the front of a young plume breaks up into billows, it does not turn into glass */al*=vF.x*smoothstep(0.,.35,vL.w*1.35-1.+smoothstep(.12,.6,m1))*clamp((sceneZ()-viewZ())/(vF.z*.6+1.),0.,1.);al=min(al*1.01,1.);/* the sky by the sun is 50 to 1000 times brighter: opaque has to mean opaque */if(!(al>=.004))discard;
     a.xyz=mix(vec3(.13),a.xyz,vF.x);c.xyz=mix(vec3(.13),c.xyz,vF.x);vec3 L=sixway(a.xyz,c.xyz,normalize(vS),vMu,vC,vF.y);
     o=vec4((L*hzT+hzA)*al,al);}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=1;
  return{mesh,at,set(n){g.instanceCount=n;mesh.visible=n>0;if(n)for(const k in at){at[k].clearUpdateRanges();at[k].addUpdateRange(0,n*4);at[k].needsUpdate=true}}}}
// The same path on the CPU (for billows near the camera, and to know what stands behind a plume)
const st=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)},f={x:0,y:0,z:0,a:0,b:0,c:0,R:0};
// tau and time travel in a typed array: as arguments every call would create two number objects
const I=new Float64Array(2),EYE=new Float64Array(4); // EYE: camera x, y, z and the time, set once per frame
export const plumeEye=(x,y,z,time)=>{EYE[0]=x;EYE[1]=y;EYE[2]=z;EYE[3]=time};const len=(x,y,z)=>Math.sqrt(x*x+y*y+z*z);
function at(p,wind,sway){const t=I[0],time=I[1],y=p.H*(1-Math.exp(-Math.pow(t*p.w/p.H,p.bend))),h=y/p.H,R=p.r0*(1.05-.35*Math.exp(-y/(p.r0*2)))+(.21*y+.55*Math.pow(t,.72)*h*h)*p.spread,k=(t-7*(1-Math.exp(-t/7)))*(.62+.62*h)*p.ws,c=Math.cos(p.veer*h),s=Math.sin(p.veer*h);
  const b=time-t,sd=p.seed*61;let P=9,u=0,mx=0,my=0,mz=0;if(sway)for(let i=0;i<5;i++){const x=t/P,a=st(.05,.3,x)*(1-st(.45,1.05,x));if(a>0){const q=b*6.2832/P+sd*(i+1);mx+=a*Math.sin(q);my+=a*.3*Math.sin(q*.71+sd);mz+=a*Math.cos(q*.83+sd);u+=a*Math.sin(q*1.37+sd*2)}P*=2.7}
  f.x=(wind.x*c-wind.z*s)*k;f.y=y;f.z=(wind.x*s+wind.z*c)*k;f.a=mx*R*.13;f.b=my*R*.13;f.c=mz*R*.13;f.R=R*(1+.10*p.pulse*u)}
// how sharply the strip turns at o as seen from c, the same number as Row.k in the shader. o: plumePoint of the same tau
export function plumeBend(o,p,wind){const cx=EYE[0],cy=EYE[1],cz=EYE[2],t=o.tau*1.1+.6;I[1]=EYE[3];I[0]=t;at(p,wind,true);const X=f.x,Y=f.y,Z=f.z,qx=p.x+X+f.a,qy=p.y+Y+f.b,qz=p.z+Z+f.c;I[0]=t*1.02+.12;at(p,wind,false);const dx=f.x-X,dy=f.y-Y,dz=f.z-Z;
  const vx=cx-o.x,vy=cy-o.y,vz=cz-o.z,ux=cx-qx,uy=cy-qy,uz=cz-qz,ax=o.ty*vz-o.tz*vy,ay=o.tz*vx-o.tx*vz,az=o.tx*vy-o.ty*vx,bx=dy*uz-dz*uy,by=dz*ux-dx*uz,bz=dx*uy-dy*ux;
  let Ax=vy*az-vz*ay,Ay=vz*ax-vx*az,Az=vx*ay-vy*ax;const l=1/(len(Ax,Ay,Az)+1e-6),b=1/(len(bx,by,bz)+1e-6);Ax*=l;Ay*=l;Az*=l;return Math.abs((bx*Ax+by*Ay+bz*Az)*b)*o.w/Math.max((qx-o.x)*Ax+(qy-o.y)*Ay+(qz-o.z)*Az,1)}
export function plumePoint(o,p,tau,wind){const d=tau*.02+.12;o.tau=tau;I[1]=EYE[3];I[0]=tau+d;at(p,wind,false);let tx=f.x,ty=f.y,tz=f.z;I[0]=tau;at(p,wind,true);tx-=f.x;ty-=f.y;tz-=f.z;const l=len(tx,ty,tz)||1e-6;
  o.sp=Math.max(1,l/d);o.tx=tx/l;o.ty=ty/l;o.tz=tz/l;o.w=f.R*1.42;o.x=p.x+f.x+f.a;o.y=p.y+f.y+f.b;o.z=p.z+f.z+f.c;o.sx=f.a;o.sy=f.b;o.sz=f.c;o.R=f.R;return o}
