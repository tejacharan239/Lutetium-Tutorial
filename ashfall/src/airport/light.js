// Light inside the airport: baked pools of fire/flood/flare light with shadows from a height map, sky occlusion, visible lamps with halos, and the wet-ground mirror.
import * as THREE from 'three';
import {AIRPORT as B} from '../core/map.js';
import {NOISE} from '../core/glsl.js';
import {PIV} from './layout.js';
const BW=B.x1-B.x0,BD=B.z1-B.z0;

/** Renders the props from above (height), then sky occlusion and every static light into one texture:
 *  r fire, g floodlight, b red flare, a sky visibility. Second target: rg direction to the light (weighted), b its height, a nothing. */
export function bakeLight(ctx,meshes,lights){const r=ctx.renderer,hi=ctx.q.detail>0,w=hi?1024:768,h=hi?2048:1536,HF=THREE.HalfFloatType,mk=(o)=>new THREE.WebGLRenderTarget(w,h,{type:HF,depthBuffer:false,generateMipmaps:false,...o});
  const hm=mk({depthBuffer:true,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),lm=mk(),ld=mk(),old=r.getRenderTarget(),oa=r.autoClear,sh=r.shadowMap.autoUpdate;r.shadowMap.autoUpdate=false;
  const cam=new THREE.OrthographicCamera(-BW/2,BW/2,BD/2,-BD/2,1,400);cam.up.set(0,0,1);cam.position.set((B.x0+B.x1)/2-PIV.X,200,(B.z0+B.z1)/2-PIV.Z);cam.lookAt(cam.position.x,0,cam.position.z);
  // up=+Z makes texture v grow with Z; looking down with that up vector mirrors x, so flip the projection back
  cam.projectionMatrix.elements[0]*=-1;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const S=new THREE.Scene(),hmat=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:'varying float y;void main(){vec4 p=modelMatrix*vec4(position,1.);y=p.y;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:'varying float y;void main(){gl_FragColor=vec4(y,0.,0.,1.);}'});
  for(const m of meshes)S.add(new THREE.Mesh(m.geometry,hmat));
  const cc=new THREE.Color(),ca=r.getClearAlpha();r.getClearColor(cc);r.setClearColor(0,1);r.autoClear=true;r.setRenderTarget(hm);r.render(S,cam);r.autoClear=false;
  const Q=new THREE.PlaneGeometry(2,2),c0=new THREE.Camera(),fs=(frag,u,rt,o)=>{const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{H:{value:hm.texture},...u},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 v;uniform sampler2D H;'+frag,...o}),q=new THREE.Mesh(Q,m);q.frustumCulled=false;r.setRenderTarget(rt);r.render(q,c0);m.dispose()};
  // sky visibility: horizon angle in 10 directions, near steps weigh most
  fs(`const vec2 T=vec2(1./${BW}.,1./${BD}.);void main(){float h0=min(texture2D(H,v).r,.0),o=0.;float me=texture2D(H,v).r;for(int i=0;i<10;i++){float a=float(i)*.6283+.2;vec2 d=vec2(cos(a),sin(a));float m=0.;float s=1.1;for(int k=0;k<7;k++){float y=texture2D(H,v+d*s*T).r;if(y<900.)m=max(m,y/s);s*=1.75;}o+=m/sqrt(1.+m*m);}
    float under=smoothstep(.3,1.2,me)*.55;gl_FragColor=vec4(0.,0.,0.,clamp(1.-o/10.*1.05-under,.06,1.));}`,{},lm);
  r.setRenderTarget(ld);r.setClearColor(0,0);r.clear();
  // lights: one additive quad each, 14 shadow steps through the height map
  const n=lights.length,P=new Float32Array(n*12),A=new Float32Array(n*16),C=new Float32Array(n*16),D=new Float32Array(n*16),I=[];
  lights.forEach((l,i)=>{const R=l.radius;[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sz],k)=>{const j=i*4+k;P.set([((l.x+sx*R-B.x0)/BW)*2-1,((l.z+sz*R-B.z0)/BD)*2-1,0],j*3);A.set([l.x,l.y,l.z,R],j*4);C.set([l.kind===0?l.I:0,l.kind===1?l.I:0,l.kind===2?l.I:0,l.size||.5],j*4);D.set([l.dx||0,l.dy||0,l.dz||0,l.cone??-2],j*4)});I.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3)});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('a',new THREE.BufferAttribute(A,4));g.setAttribute('c',new THREE.BufferAttribute(C,4));g.setAttribute('d',new THREE.BufferAttribute(D,4));g.setIndex(I);
  for(const pass of[0,1]){const m=new THREE.ShaderMaterial({side:THREE.DoubleSide,depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:pass?THREE.OneFactor:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,uniforms:{H:{value:hm.texture}},
      vertexShader:'attribute vec4 a,c,d;varying vec4 vA,vC,vD;varying vec2 v;void main(){vA=a;vC=c;vD=d;v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:NOISE+`varying vec4 vA,vC,vD;varying vec2 v;uniform sampler2D H;const vec2 E=vec2(${BW}.,${BD}.),O=vec2(${B.x0}.,${B.z0}.);
       void main(){vec2 p=v*E+O;float y0=.4;vec3 L=vA.xyz-vec3(p.x,y0,p.y);float d2=dot(L,L),d=sqrt(d2);float k=max(0.,1.-dot(L.xz,L.xz)/(vA.w*vA.w));if(k<=0.)discard;
        float vis=1.;for(int i=1;i<15;i++){float t=(float(i)-.5)/14.;t*=t;t=1.-t;vec3 q=vec3(p.x,y0,p.y)+L*t;float hh=texture2D(H,(q.xz-O)/E).r;float left=length(L)*(1.-t);if(left<vC.w*1.6)continue;vis*=1.-smoothstep(-.5,.7+t*d*.02,hh-q.y)*.88;}
        // things standing right here still catch light on their faces: judged by the object shader through the direction map
        float nl=clamp((L.y/d+.25)/1.25,0.,1.);float s=vC.w;float I=nl*k*k/(d2+s*s+1.)*vis;
        if(vD.w>-1.5)I*=smoothstep(vD.w-.25,vD.w+.12,dot(normalize(vD.xyz),-L/d))*1.+.02;
        vec3 c=vC.rgb*I;${pass?'float w=c.r+c.g+c.b;gl_FragColor=vec4(L.xz/d*w,vA.y*w,w);':'gl_FragColor=vec4(c,0.);'}}`});
    const q=new THREE.Mesh(g,m);q.frustumCulled=false;r.setRenderTarget(pass?ld:lm);r.render(q,c0);m.dispose()}
  r.setRenderTarget(old);r.autoClear=oa;r.setClearColor(cc,ca);r.shadowMap.autoUpdate=sh;hmat.dispose();g.dispose();Q.dispose();hm.dispose();return{lm:lm.texture,ld:ld.texture}}

/** Lamps, flares and fire glows as camera-facing cards. lamp {x,y,z,r,c:[r,g,b],I,flick,dir?} */
export function createGlow(ctx,U,lamps){const n=lamps.length,g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  const a=new Float32Array(n*4),c=new Float32Array(n*4),d=new Float32Array(n*4);lamps.forEach((l,i)=>{a.set([l.x-PIV.X,l.y,l.z-PIV.Z,l.r],i*4);c.set([l.c[0]*l.I,l.c[1]*l.I,l.c[2]*l.I,l.flick||0],i*4);d.set([l.halo??1,l.dir?l.dir[0]:0,l.dir?l.dir[1]:0,l.only||0],i*4)});
  g.setAttribute('a',new THREE.InstancedBufferAttribute(a,4));g.setAttribute('c',new THREE.InstancedBufferAttribute(c,4));g.setAttribute('d',new THREE.InstancedBufferAttribute(d,4));g.instanceCount=n;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),5000);
  const mat=m=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:m?THREE.OneFactor:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,uniforms:{uTime:U.uTime,uAir:U.uAir,uPx:U.uPx,uNight:U.uNight},defines:m?{MIR:1}:{},side:THREE.DoubleSide,
    vertexShader:`attribute vec4 a,c,d;uniform float uTime,uPx,uAir,uNight;varying vec2 v;varying vec4 vC;varying float vH;
     void main(){vec4 m=modelMatrix*vec4(a.xyz,1.);vec4 p=viewMatrix*m;float dist=max(-p.z,.1);float fl=1.;if(c.a>0.){float s=float(gl_InstanceID)*7.31;float n=sin(uTime*13.+s)*sin(uTime*7.7+s*2.)+sin(uTime*31.+s)*.4;fl=c.a>1.5?step(-.2,n)*(.6+.4*step(.3,n)):1.+c.a*n*.5;}
      #ifdef MIR
      float halo=1.6;if(d.w<-.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      #else
      float halo=1.+d.x*(3.+uAir*9.);if(d.w>.5){gl_Position=vec4(2.,2.,2.,1.);return;}
      #endif
      if(d.y*d.y+d.z*d.z>.01){vec3 vd=normalize(cameraPosition-m.xyz);fl*=.12+.88*smoothstep(-.1,.8,dot(vd.xz,d.yz));}
      float r=a.w,mn=dist*uPx;float R=max(r,mn);fl*=(r*r)/(R*R)*(1.+mn/r*.35); // never thinner than a pixel, energy kept
      p.xy+=position.xy*R*halo;p.z+=min(r*1.5,dist*.02);v=position.xy*halo;vH=d.x*uAir;vC=vec4(c.rgb*fl,1.);gl_Position=projectionMatrix*p;}`,
    fragmentShader:`vec4 ok4(vec4 q){return vec4(q.r>0.?min(q.r,60.):0.,q.g>0.?min(q.g,60.):0.,q.b>0.?min(q.b,60.):0.,q.a>0.?min(q.a,1.):0.);} varying vec2 v;varying vec4 vC;varying float vH;void main(){float r=length(v);float k=exp(-r*r*2.2);
     #ifdef MIR
     float e=k*vC.a;gl_FragColor=ok4(vec4(vC.rgb*e,min(1.,e*.6*step(.05,dot(vC.rgb,vec3(1.))))));
     #else
     float R=1.+vH*9.;float h=vH*.030/(.35+r*r)*smoothstep(12.,3.,r);gl_FragColor=vec4(vC.rgb*(k+h),0.);
     #endif
     }`});
  const mesh=new THREE.Mesh(g,mat(false)),mir=new THREE.Mesh(g,mat(true));mesh.renderOrder=5;mesh.frustumCulled=mir.frustumCulled=false;return{mesh,mir}}

/** Mirror image of props, lamps, fires and the jet below y=0, rendered small and only while the camera is low. */
export function createMirror(ctx,U,solids,glow,fires){const cam=new THREE.PerspectiveCamera(),S=new THREE.Scene(),rt=new THREE.WebGLRenderTarget(8,8,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  cam.matrixAutoUpdate=false;cam.matrixWorldAutoUpdate=false;const F=new THREE.Matrix4().makeScale(1,-1,1),M=new THREE.Matrix4(),BI=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
  const mat=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uLM:U.uLM,uLD:U.uLD,uLC:U.uLC,uSkyF:U.uSkyF,uSunC:U.uSunC,uSunDir:U.uSunDir,uHazeK:U.uHazeK},vertexShader:`attribute vec4 aC,aM;varying vec4 vC;varying vec4 vP;varying vec3 vN,vL;varying float vE;void main(){vC=vec4(aC.rgb*aC.rgb,aC.a);vE=aM.w;vec4 p=modelMatrix*vec4(position,1.);vN=normal;vL=position;vec4 e=viewMatrix*p;vP=vec4(p.xyz,-e.z);gl_Position=projectionMatrix*e;}`,
    fragmentShader:`vec4 ok4(vec4 q){return vec4(q.r>0.?min(q.r,60.):0.,q.g>0.?min(q.g,60.):0.,q.b>0.?min(q.b,60.):0.,q.a>0.?min(q.a,1.):0.);} varying vec4 vC;varying vec4 vP;varying vec3 vN,vL;varying float vE;uniform sampler2D uLM,uLD;uniform vec3 uLC[3],uSkyF,uSunC,uSunDir;uniform float uHazeK;void main(){if(vP.y<-.02)discard;vec3 n=normalize(vN);vec2 u=(vL.xz+n.xz*1.6+vec2(${PIV.X-B.x0}.,${PIV.Z-B.z0}.))/vec2(${BW}.,${BD}.);vec4 l=texture2D(uLM,u),d=texture2D(uLD,u);vec3 L=normalize(vec3(d.x,(d.z-vP.y*d.w)*.03,d.y)+1e-5);float nl=max(dot(n,L)*.6+.4,0.);
     vec3 li=(uLC[0]*l.r+uLC[1]*l.g+uLC[2]*l.b)*nl*1.4+uSkyF*(.55-.35*n.y)*vC.a+uSunC*max(dot(n,uSunDir),0.);vec3 c=vC.rgb*li*.318+vC.rgb*vE*14.;gl_FragColor=ok4(vec4(c,1.)*exp(-vP.w*uHazeK));}`});
  const ms=solids.map(m=>{const o=new THREE.Mesh(m.geometry,mat);o.matrixAutoUpdate=false;o.src=m;S.add(o);return o});S.add(glow.mir);
  // fires: soft flame-coloured columns, only seen in the ground
  const fg=new THREE.InstancedBufferGeometry();fg.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));fg.setIndex([0,1,2,0,2,3]);fg.setAttribute('a',new THREE.InstancedBufferAttribute(new Float32Array(fires.flatMap(f=>[f.x-PIV.X,f.y,f.z-PIV.Z,f.size])),4));fg.instanceCount=fires.length;
  const fm=new THREE.Mesh(fg,new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{uTime:U.uTime,uHazeK:U.uHazeK},
    vertexShader:'attribute vec4 a;varying vec2 v;varying float s,k;uniform float uHazeK;void main(){vec4 m=modelMatrix*vec4(a.xyz,1.);vec4 p=viewMatrix*m;p.xy+=vec2(position.x*a.w*.55,-position.y*a.w*1.3);v=position.xy;s=a.x;k=exp(p.z*uHazeK*.6);gl_Position=projectionMatrix*p;}',
    fragmentShader:'vec4 ok4(vec4 q){return vec4(q.r>0.?min(q.r,60.):0.,q.g>0.?min(q.g,60.):0.,q.b>0.?min(q.b,60.):0.,q.a>0.?min(q.a,1.):0.);} varying vec2 v;varying float s,k;uniform float uTime;void main(){float w=sin(v.y*6.+uTime*7.+s)*.16*v.y;float x=(v.x+w)/(1.05-v.y*.8);float e=max(0.,1.-x*x);e*=e*smoothstep(1.,.1,v.y)*(.8+.2*sin(uTime*11.+s));vec3 c=mix(vec3(7.,1.7,.28),vec3(16.,7.,1.8),e);gl_FragColor=ok4(vec4(c*e*k,min(1.,e*1.5)*k));}'}));fm.frustumCulled=false;fm.renderOrder=3;S.add(fm);
  // the jet: a dark shape with sky on its back
  const J=new THREE.Scene();J.matrixWorldAutoUpdate=false;J.overrideMaterial=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{uSkyF:U.uSkyF,uJL:U.uJL},vertexShader:'varying vec3 n;varying float y;void main(){n=mat3(modelMatrix)*normal;n/=max(length(n),1e-4);vec4 p=modelMatrix*vec4(position,1.);y=p.y;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:'vec4 ok4(vec4 q){return vec4(q.r>0.?min(q.r,60.):0.,q.g>0.?min(q.g,60.):0.,q.b>0.?min(q.b,60.):0.,q.a>0.?min(q.a,1.):0.);} varying vec3 n;varying float y;uniform vec3 uSkyF,uJL;void main(){if(y<0.)discard;gl_FragColor=ok4(vec4(uSkyF*(.09+.05*n.y)+uJL*.03,1.));}'});
  let last=-1,W=0,H=0;const cc=new THREE.Color();
  const api={rt,scene:S,strength:0,jet:true,calls:0,render(mainCam){const r=ctx.renderer;if(last===ctx.frame+ctx.time||api.strength<=0)return;last=ctx.frame+ctx.time;const cr=r.getRenderTarget(),cw=cr?cr.width:r.domElement.width,ch=cr?cr.height:r.domElement.height,k=ctx.q.detail>1?.6:ctx.q.detail>0?.5:.42,w=Math.max(8,Math.round(cw*k)),h=Math.max(8,Math.round(ch*k));
      if(w!==W||h!==H){W=w;H=h;rt.setSize(w,h)}
      cam.projectionMatrix.copy(mainCam.projectionMatrix);cam.projectionMatrixInverse.copy(mainCam.projectionMatrixInverse);M.copy(mainCam.matrixWorld).invert();cam.matrixWorldInverse.multiplyMatrices(M,F);cam.matrixWorld.copy(cam.matrixWorldInverse).invert();
      U.uMirM.value.multiplyMatrices(BI,cam.projectionMatrix).multiply(M);const e=cam.projectionMatrix.elements;U.uMirP.value.set(e[0]*.5,e[5]*.5,h,api.strength);
      const g=solids[0].parent;g.updateMatrixWorld();for(const o of ms){o.visible=o.src.visible;o.matrixWorld.copy(o.src.matrixWorld)}glow.mir.position.copy(g.position);fm.position.copy(g.position);
      const sa=r.shadowMap.autoUpdate,sn=r.shadowMap.needsUpdate,ac=r.autoClear,al=r.getClearAlpha();r.getClearColor(cc);r.shadowMap.autoUpdate=false;r.shadowMap.needsUpdate=false;const bg=S.background;r.setClearColor(0,0);r.autoClear=true;const c0=r.info.render.calls;r.setRenderTarget(rt);r.render(S,cam);
      const j=ctx.jet?.object;if(api.jet&&j&&j.visible){r.autoClear=false;J.children=[j];r.render(J,cam);J.children=[]}
      api.calls=r.info.render.calls-c0;r.autoClear=ac;r.setClearColor(cc,al);r.shadowMap.autoUpdate=sa;r.shadowMap.needsUpdate=sn;r.setRenderTarget(cr)}};
  U.uMir.value=rt.texture;return api}
