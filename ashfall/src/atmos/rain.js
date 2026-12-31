// Rain: real drops in three wrapped boxes around the camera, each drawn as the line it traces during the shutter time relative to the moving camera;
// plus water on the lens (a small offset map the composite looks through).
import * as THREE from 'three';
import {rng} from '../core/rng.js';import {fsPass} from './util.js';
// uSm: the smoke layer on phones (smoke/index.js). It is laid down before the rain there, so the rain has to hide behind it by itself.
export const NOSMOKE=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1);NOSMOKE.needsUpdate=true;
export function createRain(ctx,L){
  const q=ctx.q,N=Math.round([4200,6000,9000,12000][q.detail]),r=rng(5),a=new Float32Array(N*4),g=new THREE.InstancedBufferGeometry(),v=x=>({value:x}),V3=THREE.Vector3;
  for(let i=0;i<N;i++){const k=i%20;a[i*4]=r();a[i*4+1]=r();a[i*4+2]=r();a[i*4+3]=(k<3?0:k<9?1:2)+r()*.999}
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,0,0,1,0,0,-1,1,0,1,1,0]),3));g.setIndex([0,1,2,2,1,3]);g.setAttribute('aP',new THREE.InstancedBufferAttribute(a,4));
  const off=[0,1,2].map(()=>new V3()),box=[new V3(9,7,9),new V3(34,24,34),new V3(110,70,110)],u={uOff:v(off),uBox:v(box),uVel:v(new V3()),uCP:v(new V3()),uRes:v(new THREE.Vector2()),uCol:v(new V3()),uAmt:v(0),uD:v(null),uNF:v(new THREE.Vector2()),uFwd:v(new V3()),uShut:v(1/110),uC:v(null),uSm:v(NOSMOKE)};
  const m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,uniforms:u,transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    vertexShader:/*glsl*/`in vec4 aP;uniform vec3 uOff[3],uBox[3],uVel,uCP,uFwd;uniform vec2 uRes;uniform float uAmt,uShut;uniform sampler2D uC;uniform vec3 uCol;out vec3 c;out vec3 lc;out float vz;
    void main(){int k=int(aP.w);vec3 B=k==0?uBox[0]:k==1?uBox[1]:uBox[2],O=k==0?uOff[0]:k==1?uOff[1]:uOff[2];float h=fract(aP.w);
     vec3 p=(fract(aP.xyz+O)-.5)*B+uFwd*B.x*.42;float R=length(p);vec3 V=uVel+vec3(sin(h*61.),0.,cos(h*47.))*.7;
     vec4 A=projectionMatrix*viewMatrix*vec4(uCP+p,1.),E=projectionMatrix*viewMatrix*vec4(uCP+p+V*uShut*(.7+.6*h)*mix(2.6,1.,smoothstep(15.,90.,length(V))),1.);c=vec3(0);lc=c;vz=0.;gl_Position=vec4(2.,2.,2.,1.);
     if(h>uAmt||min(A.w,E.w)<.9)return;
     vec2 a=A.xy/A.w*uRes,e=E.xy/E.w*uRes,d=e-a;float l=length(d);d=l>.01?d/l:vec2(0,1);vec4 P=position.y>.5?E:A;
     float real=.0012*(.6+.8*h)*projectionMatrix[1][1]*uRes.y/P.w,w=max(real,.70);
     // spread over its path: a long streak is fainter
     float al=min(1.,.25+real/.60)*min(1.,26./(l+12.))*smoothstep(1.2,5.,min(A.w,E.w))*smoothstep(1.,.78,R/(B.x*.72+1.));
     gl_Position=P;gl_Position.xy+=(vec2(-d.y,d.x)*position.x*w+d*(position.y-.5)*w)/uRes*P.w;c=vec3(position.x,position.y,al);vz=P.w;
     // a drop is a lens: it shows the light behind and around it, so it only stands out against fires, lamps and lightning
     vec2 m=(a+e)*.25/uRes+.5;vec3 b=vec3(0);for(int i=0;i<4;i++){vec2 k=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.)*vec2(.022,.04)*(1.+h);b+=min(textureLod(uC,clamp(m+k,.01,.99),0.).rgb,vec3(5.));}lc=b*.32+uCol;}`,
    fragmentShader:/*glsl*/`in vec3 c,lc;in float vz;uniform sampler2D uD,uSm;uniform vec2 uNF,uRes;out vec4 o;
    void main(){float z=texture(uD,gl_FragCoord.xy/(uRes*2.)).r,d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));if(d<vz)discard;float a=c.z*(1.-c.x*c.x)*smoothstep(0.,.25,c.y)*smoothstep(1.,.6,c.y);a*=.58*(1.-min(textureLod(uSm,gl_FragCoord.xy/(uRes*2.),0.).a,1.));o=vec4(lc*a,a*.8);}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;const sc=new THREE.Scene();sc.matrixWorldAutoUpdate=false;sc.add(mesh);
  // ---- lens
  const ND=q.detail>0?34:22,da=new Float32Array(ND*4),lg=new THREE.InstancedBufferGeometry(),lb=new THREE.InstancedBufferAttribute(da,4);lb.setUsage(THREE.DynamicDrawUsage);lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,-1,1,0,1,1,0]),3));lg.setIndex([0,1,2,2,1,3]);lg.setAttribute('aD',lb);
  const lt=new THREE.InstancedBufferAttribute(new Float32Array(ND*2),2);lt.setUsage(THREE.DynamicDrawUsage);lg.setAttribute('aT',lt);
  const lens=new THREE.WebGLRenderTarget(256,256,{type:THREE.HalfFloatType,format:THREE.RGFormat,depthBuffer:false}),lm=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,uniforms:{uA:v(1)},transparent:true,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,
    vertexShader:'in vec4 aD;in vec2 aT;uniform float uA;out vec2 p;out float s;void main(){p=position.xy;s=aD.w;float l=length(aT)+1e-5;vec2 t=aT/l,n=vec2(-t.y,t.x);vec2 q=n*position.x+t*(position.y<0.?-1.-min(l*14.,6.):1.);p.y=position.y<0.?-1.-min(l*14.,6.):1.;gl_Position=vec4((aD.xy+q*aD.z*vec2(1./uA,1.))*2.-1.,0.,1.);}',
    fragmentShader:'in vec2 p;in float s;out vec4 o;void main(){vec2 q=p;float k=1.;if(q.y<0.){k=exp(q.y*.55);q.x/=mix(.55,1.,exp(q.y*2.));q.y*=.0;}float r=dot(q,q);if(r>1.)discard;o=vec4(q*(1.-r)*s*k,0.,1.);}'});
  const lmesh=new THREE.Mesh(lg,lm);lmesh.frustumCulled=false;const ls=new THREE.Scene();ls.add(lmesh);const cam2=new THREE.Camera(),D=[];for(let i=0;i<ND;i++)D.push({x:0,y:0,vx:0,vy:0,r:.01,t:Math.random()*2,l:1,on:false});
  const cc=new THREE.Color();let last=null;
  const S={warm(t){const r=ctx.renderer;r.setRenderTarget(t);r.render(sc,cam2);r.render(ls,cam2)},mesh,lens:lens.texture,lensOn:0,
    update(dt){const w=ctx.weather,W=ctx.uniforms.uWind.value,c=ctx.camera.position,X=ctx.absX(c.x),Z=ctx.absZ(c.z);const V=u.uVel.value;
      if(last&&dt>0){let vx=(X-last[0])/dt,vy=(c.y-last[1])/dt,vz=(Z-last[2])/dt;if(vx*vx+vy*vy+vz*vz>250000)vx=vy=vz=0;V.set(W.x*.8-vx,-8.8-vy,W.z*.8-vz)}(last??=[0,0,0]);last[0]=X;last[1]=c.y;last[2]=Z;
      fall.x+=W.x*.8*dt;fall.y-=8.8*dt;fall.z+=W.z*.8*dt;for(let i=0;i<3;i++){const b=box[i],o=off[i];o.set(((fall.x-X)/b.x)%1,((fall.y-c.y)/b.y)%1,((fall.z-Z)/b.z)%1)}
      u.uAmt.value=Math.min(1,w.rain*1.1);
      // lens water: thrown on by speed, blown outwards; crawls down when parked
      const sp=Math.hypot(V.x,V.y+8.8,V.z),wet=w.rain;S.lensOn=Math.min(1,wet*1.5)*.9;let live=0;
      for(let i=0;i<ND;i++){const d=D[i];d.t-=dt;if(d.t<=0){if(d.on||Math.random()>wet){d.on=false;d.t=.2+Math.random()*(sp>60?1.2:3)}else{d.on=true;d.x=Math.random();d.y=Math.random();d.r=.006+Math.random()**3*.018;d.l=d.t=sp>60?.5+Math.random()*.9:3+Math.random()*5;d.vx=d.vy=0}}
        const j=i*4;if(!d.on){da[j+3]=0;da[j]=-9;continue}live++;const f=Math.min(1,sp/200),ax=(d.x-.5)*f*2.6,ay=(d.y-.42)*f*2.6-(1-f)*.02*(d.r>.013?1:0);d.vx+=(ax-d.vx)*Math.min(1,dt*4);d.vy+=(ay-d.vy)*Math.min(1,dt*4);d.x+=d.vx*dt;d.y+=d.vy*dt;
        da[j]=d.x;da[j+1]=d.y;da[j+2]=d.r;da[j+3]=Math.min(1,(d.l-d.t)*9)*Math.min(1,d.t*3);lt.array[i*2]=d.vx*.22;lt.array[i*2+1]=d.vy*.22}
      lb.needsUpdate=lt.needsUpdate=true;S.live=live},
    drawLens(){if(S.lensOn<.02||!S.live)return;const r=ctx.renderer,al=r.getClearAlpha();r.getClearColor(cc);r.setClearColor(0,0);lm.uniforms.uA.value=ctx.camera.aspect;r.setRenderTarget(lens);r.clear();r.render(ls,cam2);r.setClearColor(cc,al)},
    draw(src,cam,nf){if(ctx.weather.rain<.02)return;const h=L.colors,w=ctx.weather;u.uCP.value.copy(cam.position);cam.getWorldDirection(u.uFwd.value);u.uRes.value.set(src.width/2,src.height/2);u.uD.value=src.depthTexture;u.uNF.value.copy(nf);
      u.uC.value=src.texture;u.uSm.value=src.smoke?.texture||NOSMOKE;const k=.42;u.uCol.value.set((h.zenith.r+h.horizon.r)*k+w.flash*.8+w.sunI*.22,(h.zenith.g+h.horizon.g)*k+w.flash*.9+w.sunI*.16,(h.zenith.b+h.horizon.b)*k+w.flash*1.2+w.sunI*.10);
      ctx.renderer.render(sc,cam)},
    reset(){last=null}};
  const fall=new V3();return S}
