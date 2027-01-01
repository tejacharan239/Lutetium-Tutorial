// What a low jet does to the surface below it. Water: two sheets of spray, mist, and a foaming wake that spreads behind (drawn by the water shader).
// Dry land: dust or leaves. Starts at about 45 m, strongest at a few metres, more with the afterburner lit.
import * as THREE from 'three';
import {clamp,smooth} from '../core/rng.js';
const N=14,M=420;
// Spray: short-lived sheets of fine droplets, moved and stretched along their path on the graphics chip.
function createSpray(ctx,tN){const A=new Float32Array(M*4),B=new Float32Array(M*4),C=new Float32Array(M*4),g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));g.setIndex([0,1,2,0,2,3]);
  const at=[A,B,C].map((a,i)=>{const b=new THREE.InstancedBufferAttribute(a,4);b.setUsage(THREE.DynamicDrawUsage);g.setAttribute('a'+i,b);return b});g.instanceCount=M;
  const L=new THREE.Color(),m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{uTime:ctx.uniforms.uTime,tN,uL:{value:L}},
    vertexShader:`attribute vec4 a0,a1,a2;uniform float uTime;varying vec2 u;varying vec3 k;varying float hy;void main(){float t=uTime-a0.w,f=t/a1.w;if(f<0.||f>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
     float d=1.5,e=exp(-d*t);vec3 p=a0.xyz+a1.xyz*(1.-e)/d;p.y-=4.2*t*t;vec3 v=a1.xyz*e;v.y-=8.4*t;v.xz*=.45;float s=mix(a2.x,a2.y,sqrt(f));
     vec3 c=(viewMatrix*vec4(p,1.)).xyz,w=(viewMatrix*vec4(v,0.)).xyz;vec2 dir=length(w.xy)>.01?normalize(w.xy):vec2(0.,1.);float l=s*(1.+min(1.6,length(w.xy)*.07));c.xy+=dir*position.y*l+vec2(dir.y,-dir.x)*position.x*s;
     hy=(inverse(viewMatrix)*vec4(c,1.)).y-a0.y+.2;u=position.xy;k=vec3(a2.z,f,a2.w);gl_Position=projectionMatrix*vec4(c,1.);}`,
    fragmentShader:`uniform sampler2D tN;uniform vec3 uL;varying vec2 u;varying vec3 k;varying float hy;void main(){float r=dot(u,u);if(r>1.)discard;vec2 q=u*vec2(.16,.07)+k.z*vec2(7.3,3.1);float n=texture2D(tN,q-vec2(0.,k.y*.05)).r,h=texture2D(tN,q*3.7+.3).r;
     float a=smoothstep(.30+.30*k.y,.85,n*.62+h*.42+.16*(1.-r))*(1.-r)*(1.-k.y)*smoothstep(0.,.08,k.y)*smoothstep(0.,1.6,hy)*k.x*.62;if(a<.004)discard;gl_FragColor=vec4(uL*(.8+.5*h)*a,a);}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=6;mesh.castShadow=false;ctx.scene.add(mesh);let i=0,end=0,dirty=false;A.fill(-1e6);
  return{add(x,y,z,vx,vy,vz,life,s0,s1,k){const o=i*4;i=(i+1)%M;A[o]=x;A[o+1]=y;A[o+2]=z;A[o+3]=ctx.time;B[o]=vx;B[o+1]=vy;B[o+2]=vz;B[o+3]=life;C[o]=s0;C[o+1]=s1;C[o+2]=k;C[o+3]=Math.random();end=Math.max(end,ctx.time+life);dirty=true},
    update(){mesh.visible=ctx.loading||ctx.time<end;if(dirty){for(const b of at)b.needsUpdate=true;dirty=false}if(mesh.visible){const w=ctx.weather,s=ctx.uniforms.uSunColor.value,k=.12+.88*w.ambient+w.flash*2.2,d=w.sunI*.42;L.setRGB(.30*k+s.r*d,.34*k+s.g*d,.42*k+s.b*d)}},
    shift(dx,dz){for(let j=0;j<M;j++){A[j*4]+=dx;A[j*4+2]+=dz}dirty=true},clear(){A.fill(-1e6);end=0;dirty=true}}}
export function createWash(ctx){const U=ctx.world.materials.uniforms,pts=U.uWk.value,B=U.uWkB.value,spray=createSpray(ctx,U.tN),g={},path=Array.from({length:N},()=>({x:0,z:0,s:0,t:0}));
  let acc=0,fog=0,side=1;
  function push(x,z,s,t){const e=path.pop();e.x=x;e.z=z;e.s=s;e.t=t;path.unshift(e)}
  const W={k:0,update(dt){spray.update();const S=ctx.jet.state,P=S.position,t=ctx.time;let k=0,y=0,what='';
      if(S.alive&&!S.onGround&&P.y<70&&S.speed>60&&ctx.mode!=='pause'){ctx.world.ground(ctx.absX(P.x),ctx.absZ(P.z),g);y=g.y||0;const h=P.y-y-1.5;k=Math.pow(1-smooth(5,46,h),1.3)*smooth(60,150,S.speed)*(1+.35*S.boost);what=g.kind==='water'?'water':/field|sand|grass|park|forest|hill/.test(g.kind||'')?'dry':'';if(what==='dry')k*=1-smooth(8,24,h);if(!what)k=0}
      W.k=k;const hx=S.velocity.x/Math.max(1,S.speed),hz=S.velocity.z/Math.max(1,S.speed),rx=-hz,rz=hx,wet=what==='water';
      // the wake: a point every 22 m, strength and age travel with it
      if(dt>0){const a=path[0],far=Math.hypot(P.x+hx*30-a.x,P.z+hz*30-a.z);if(wet&&k>.03||a.s>0&&far>22){const x=P.x+hx*30,z=P.z+hz*30; /* it starts ahead of the nose: that is the part the pilot sees */if(far>400)for(const e of path)e.s=0;if(Math.hypot(x-path[1].x,z-path[1].z)>22)push(x,z,wet?k:0,t);else{a.x=x;a.z=z;a.s=wet?k:0;a.t=t}}
        let any=0,cx=0,cz=0;for(const e of path)if(e.s>0&&t-e.t<3.2)any++;if(any){let r=0;cx=path[0].x;cz=path[0].z;for(let i=0;i<N;i++){const e=path[i],age=t-e.t,f=e.s>0?e.s*clamp(1-age/3.2)*(i?1:.02):0;pts[i].set(e.x,e.z,f,Math.min(3.2,age));if(f>0)r=Math.max(r,Math.hypot(e.x-cx,e.z-cz))}B.set(cx,cz,r+60,0)}else B.z=0}
      if(k<.03||dt<=0)return;
      const vx=S.velocity.x,vz=S.velocity.z;
      if(wet){acc+=dt*(34+74*k);while(acc>1){acc--;side=-side;const u=Math.random(),e=Math.random(),f=26-u*30,o=3+3.5*e,out=(5+15*e)*(.5+k),c=.25+.45*Math.random();
          spray.add(P.x+hx*f+rx*side*o,y+.2,P.z+hz*f+rz*side*o,vx*c+rx*side*out,(4+17*Math.random()*Math.random()+5*e)*(.35+k),vz*c+rz*side*out,.7+.7*u,1.1+k,3+4.5*k,Math.min(1,.25+k))}
        fog+=dt*5*k;while(fog>1){fog--;side=-side;ctx.smoke.puff({x:P.x-hx*14+rx*side*7,y:y+1,z:P.z-hz*14+rz*side*7,vx:vx*.3+rx*side*9,vy:3*k,vz:vz*.3+rz*side*9,r0:3,r1:9+6*k,life:1.5,r:.86,g:.90,b:.93,k:.045,rise:-1,drag:2})}}
      else{acc+=dt*8*k;while(acc>1){acc--;side=-side;const u=Math.random(),c=g.kind==='sand'?[.62,.53,.40]:[.42,.34,.24];
          ctx.smoke.puff({x:P.x-hx*(4+u*10)+rx*side*(3+3*u),y:y+.5,z:P.z-hz*(4+u*10)+rz*side*(3+3*u),vx:vx*.4+rx*side*9*k,vy:(3+7*u)*k,vz:vz*.4+rz*side*9*k,r0:1.6,r1:5+4*k,life:1+.7*u,r:c[0],g:c[1],b:c[2],k:.16*Math.min(1,k+.2),rise:0,drag:2.1})}}}};
  const shift=({dx,dz})=>{for(const e of path){e.x+=dx;e.z+=dz}for(const q of pts){q.x+=dx;q.y+=dz}B.x+=dx;B.y+=dz;spray.shift(dx,dz)};ctx.events.on('shift',shift);
  ctx.events.on('begin',()=>{for(const e of path)e.s=0;B.z=0;spray.clear()});
  return W}
