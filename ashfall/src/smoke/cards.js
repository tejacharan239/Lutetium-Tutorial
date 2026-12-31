// Camera-facing flipbook cards: loose smoke, fireballs, flames. All in one sorted, instanced draw call.
import * as THREE from 'three';
import {COMMON,HAZEV,FRAG} from './glsl.js';
export const PUFF=0,BLAST=1,FLAME=2;
export function createCards(ctx,cu,sheets,MAX){
  const M=sheets.meta,g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
  const F=16,raw=new Float32Array(MAX*F),key=new Float32Array(MAX),ord=[],out=new Float32Array(MAX*F),ib=new THREE.InstancedInterleavedBuffer(out,F,1);ib.setUsage(THREE.DynamicDrawUsage);
  // xyz size | rot frame kind aspect | albedo rgb, k | heat alpha soft glow
  ['iP','iQ','iR','iS'].forEach((n,i)=>g.setAttribute(n,new THREE.InterleavedBufferAttribute(ib,4,i*4)));g.instanceCount=0;
  const L=k=>`vec4(${M[k].cols}.,${M[k].rows}.,${M[k].frames}.,${M[k].mvScale.toFixed(4)})`;
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    uniforms:{...cu,pA:sheets.puff.t1,pB:sheets.puff.t2,pM:sheets.puff.mv,bA:sheets.blast.t1,bB:sheets.blast.t2,bM:sheets.blast.mv,fA:sheets.flame},
    vertexShader:COMMON+HAZEV(cu.__haze)+/*glsl*/`in vec4 iP,iQ,iR,iS;out vec2 vU;flat out vec4 vQ,vR,vE;flat out vec3 vS;flat out vec2 vZ;out float vMu;
    void main(){vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vec3 v=normalize(uCam-iP.xyz);
     bool fl=iQ.z>1.5;if(fl){Y=vec3(0.,1.,0.);X=normalize(cross(Y,v)+vec3(1e-5,0.,0.));Y=normalize(mix(Y,cross(v,X),.35));}else{X=normalize(cross(Y,v));Y=cross(v,X);}
     float mir=iQ.w<0.?-1.:1.;float c=cos(iQ.x),s=sin(iQ.x);vec3 A=(X*c+Y*s),B=(-X*s+Y*c);vec2 q=position.xy;vec3 p=iP.xyz+(A*q.x*mir+B*q.y*abs(iQ.w))*iP.w;
     vU=vec2(q.x,q.y)*.5+.5;vS=vec3(dot(uSunDir,A)*mir,dot(uSunDir,B),dot(uSunDir,v));vMu=max(-dot(uSunDir,v),0.);vQ=iQ;vR=iR;vE=iS;vZ=vec2(iP.w,length(uCam-iP.xyz));haze(p);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:COMMON+FRAG+/*glsl*/`in vec2 vU;flat in vec4 vQ,vR,vE;flat in vec3 vS;flat in vec2 vZ;in float vMu;out vec4 o;uniform sampler2D pA,pB,pM,bA,bB,bM,fA;
    vec2 cell(vec2 u,float f,vec4 L){return(vec2(mod(f,L.x),floor(f/L.x+1e-4))+clamp(u,.004,.996))/L.xy;}
    void book(sampler2D A,sampler2D B,sampler2D M,vec4 L,float fr,vec2 gx,vec2 gy,out vec4 a,out vec4 c){float f0=floor(fr),k=fr-f0,f1=min(f0+1.,L.z-1.);
     vec2 m0=(texture(M,cell(vU,f0,L)).rg-.50196)*L.w,m1=(texture(M,cell(vU,f1,L)).rg-.50196)*L.w;vec2 x0=cell(vU-m0*k,f0,L),x1=cell(vU+m1*(1.-k),f1,L);gx/=L.xy;gy/=L.xy;
     a=mix(textureGrad(A,x0,gx,gy),textureGrad(A,x1,gx,gy),k);c=mix(textureGrad(B,x0,gx,gy),textureGrad(B,x1,gx,gy),k);}
    void main(){vec2 gx=dFdx(vU),gy=dFdy(vU);float z=viewZ(),sz=sceneZ();float near=vQ.z<.5?smoothstep(.22,.55,(z-.3)/vZ.x):smoothstep(.4,2.+vZ.x*.35,z);
     if(vQ.z>1.5){vec4 L=${L('flame')};float f0=floor(vQ.y),k=vQ.y-f0,f1=mod(f0+1.,L.z);gx/=L.xy;gy/=L.xy;vec2 e=mix(textureGrad(fA,cell(vU,f0,L),gx,gy).rg,textureGrad(fA,cell(vU,f1,L),gx,gy).rg,k);
      float bx=vU.x*2.-1.;float al=e.r*smoothstep(.03,.20,vU.y-.13*bx*bx+.10*e.g)*vE.y*clamp((sz-z)/(vZ.x*.25+.3)+.0,0.,1.)*near;if(al<.004)discard;vec3 C=bb(e.g*vE.x);o=vec4(C*hzT*al,al*.45);return;}
     vec4 a,c;if(vQ.z>.5)book(bA,bB,bM,${L('blast')},vQ.y,gx,gy,a,c);else book(pA,pB,pM,${L('puff')},vQ.y,gx,gy,a,c);
     bool bl=vQ.z>.5;float mg=clamp(-.3-log2(max(length(gx),length(gy))*256.),0.,1.);if(bl)mg=max(mg,.80);if(mg>.01){vec2 q=vU*3.4+vR.w*3.,q2=vU*8.3+q.yx*.2;q=.27+.46*abs(fract(q*.5)*2.-1.);q2=.27+.46*abs(fract(q2*.5)*2.-1.);float fd=mod(floor(vQ.y)+7.,16.);float m=dot(texture(pA,cell(q,fd,${L('puff')})).xyz,vec3(.22))+dot(texture(pA,cell(q2,fd,${L('puff')})).xyz,vec3(.12));float k=mix(1.,.02+2.35*m,mg);a.xyz*=k;c.xyz*=k;c.w*=bl?mix(1.,.24+.98*k*k,mg)*(1.-.45*smoothstep(.55,.12,a.w)):mix(1.,min(k,1.),.9);a.w=clamp(a.w-(1.-a.w)*mg*(1.5-2.2*m),0.,1.);}
     float al=1.-pow(1.-min(a.w*1.05,1.)*.997,max(vR.w,0.));al*=vE.y*clamp((sz-z)/(vZ.x*vE.z+.3)+.0,0.,1.)*near;al=min(al*1.01,1.);if(!(al>=.004))discard;
     float af=min(vE.y*near,1.);a.xyz=mix(vec3(.16),a.xyz,af);c.xyz=mix(vec3(.16),c.xyz,af);vec3 C=sixway(a.xyz,c.xyz,normalize(vS),vMu,vR.rgb,vE.w);if(vE.x>0.)C+=bb(c.w*vE.x);
     o=vec4((C*hzT+hzA)*al,al);}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=2;let n=0,cx=0,cy=0,cz=0,fx=0,fy=0,fz=0;const V=new Float64Array(F);const by=(a,b)=>key[b]-key[a];
  return{mesh,MAX,begin(c,f){n=0;cx=c.x;cy=c.y;cz=c.z;fx=f.x;fy=f.y;fz=f.z},get count(){return n},
    /** size = half height in metres, aspect = height/width factor (negative mirrors) */
    add(x,y,z,size,rot,frame,kind,aspect,r,gg,b,k,heat,alpha,soft=.3,glow=0){if(n>=MAX||alpha<=.004)return;const d=(x-cx)*fx+(y-cy)*fy+(z-cz)*fz;if(d<(kind===PUFF?size*.22:-size))return;const o=n*F;key[n]=d-(kind===FLAME?size*.2:0);raw[o]=x;raw[o+1]=y;raw[o+2]=z;raw[o+3]=size;raw[o+4]=rot;raw[o+5]=frame;raw[o+6]=kind;raw[o+7]=aspect;raw[o+8]=r;raw[o+9]=gg;raw[o+10]=b;raw[o+11]=k;raw[o+12]=heat;raw[o+13]=alpha;raw[o+14]=soft;raw[o+15]=glow;n++},
    /** the same from V[0..15], in the order of add's arguments: many calls per frame, no number objects. All must be filled in. */
    V,addV(){const alpha=V[13],size=V[3];if(n>=MAX||alpha<=.004)return;const d=(V[0]-cx)*fx+(V[1]-cy)*fy+(V[2]-cz)*fz,kind=V[6];if(d<(kind===PUFF?size*.22:-size))return;const o=n*F;key[n]=d-(kind===FLAME?size*.2:0);for(let j=0;j<F;j++)raw[o+j]=V[j];n++},
    end(){ord.length=n;for(let i=0;i<n;i++)ord[i]=i;ord.sort(by);for(let i=0;i<n;i++){const s=ord[i]*F,o=i*F;for(let j=0;j<F;j++)out[o+j]=raw[s+j]}g.instanceCount=n;mesh.visible=n>0;if(n){ib.clearUpdateRanges();ib.addUpdateRange(0,n*F);ib.needsUpdate=true}}}}
