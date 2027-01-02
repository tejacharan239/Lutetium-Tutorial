// People on the ground: one rigged man in flight gear (people/pilot.bin, made by people/bake.py), moved by recorded human motion. 1.8 m, faces -Z, feet at y=0.
import * as THREE from 'three';
import {gunzipSync} from 'three/examples/jsm/libs/fflate.module.js';
import {Builder} from '../jet/geo.js';
import PACK from '../../people/pilot.bin';
const Q=THREE.Quaternion,V3=THREE.Vector3,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
let data=null;function load(){if(data)return data;const b=gunzipSync(PACK),n=new DataView(b.buffer,b.byteOffset).getUint32(0,true),H=JSON.parse(new TextDecoder().decode(b.subarray(4,4+n))),T={'<i2':Int16Array,'|i1':Int8Array,'|u1':Uint8Array,'<u2':Uint16Array,'<f4':Float32Array},S={};
  for(const k in H.secs){const[o,l,t]=H.secs[k],A=T[t];S[k]=new A(b.slice(4+n+o,4+n+o+l*A.BYTES_PER_ELEMENT).buffer)}return data={H,S}}
const CLOTH=/*glsl*/`varying vec3 vRe;varying vec3 vRm;varying vec3 vM0,vM1,vM2;float fh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float fn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(fh(i),fh(i+vec3(1,0,0)),f.x),mix(fh(i+vec3(0,1,0)),fh(i+vec3(1,1,0)),f.x),f.y),mix(mix(fh(i+vec3(0,0,1)),fh(i+vec3(1,0,1)),f.x),mix(fh(i+vec3(0,1,1)),fh(i+vec3(1,1,1)),f.x),f.y),f.z);}
// creases run across the limbs and gather at knees, elbows and waist; height in metres
float fold(vec3 p){float s=abs(p.x),arm=smoothstep(.17,.29,s)*smoothstep(1.0,1.1,p.y),near=mix(exp(-pow((p.y-.53)/.10,2.))+.8*exp(-pow((p.y-.27)/.05,2.))+.9*exp(-pow((p.y-.90)/.09,2.))+.7*exp(-pow((p.y-1.17)/.07,2.)),exp(-pow((s-.39)/.07,2.))+.8*exp(-pow((s-.24)/.04,2.))+.5*exp(-pow((s-.50)/.03,2.)),arm);
 float u=mix(p.y,(s-p.y)*.72,arm);vec3 q=vec3(p.x*7.,u*19.+sin(p.z*9.+p.x*7.)*.9,p.z*7.);float a=fn(q),b=fn(q*vec3(1.7,2.1,1.7)+5.);a=smoothstep(.25,.95,a);float k=1.-3.9*arm*(1.-arm);return k*a*.0085*(.28+near)+k*b*.0026*(.5+near)+.0035*fn(p*6.);}`;
function material(){const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:1});m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aRm;attribute float aCl;varying vec3 vRe,vRm,vM0,vM1,vM2;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRm=vec3(aRm.xy,aCl);vRe=position;').replace('#include <skinnormal_vertex>','#include <skinnormal_vertex>\nmat3 nm=normalMatrix*mat3(skinMatrix);vM0=nm[0];vM1=nm[1];vM2=nm[2];').replace('#include <color_vertex>','vColor=color*color;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+CLOTH).replace('#include <color_fragment>','#include <color_fragment>\nfloat cl=vRm.z,fo=fold(vRe);diffuseColor.rgb*=mix(1.,.80+22.*fo,cl)*(.93+.14*fn(vRe*55.));')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vRm.x+.08*(fn(vRe*90.)-.5),.04,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=vRm.y;')
      .replace('#include <normal_fragment_maps>','if(cl>.05){const float e=.004;vec3 g=vec3(fold(vRe+vec3(e,0,0)),fold(vRe+vec3(0,e,0)),fold(vRe+vec3(0,0,e)))-fo;g*=cl/e;vec3 gv=vM0*g.x+vM1*g.y+vM2*g.z;gv-=normal*dot(gv,normal);normal=normalize(normal-gv*1.25);}')};m.customProgramCacheKey=()=>'figure';return m}
/** kind: 'pilot' | 'chief' (ground crew: no mask, no G-suit, orange vest, grey overalls) */
export function createFigure(ctx,kind='pilot'){const{H,S}=load(),g=new THREE.BufferGeometry(),n=H.n,chief=kind==='chief',att=(a,k,norm)=>new THREE.BufferAttribute(a,k,norm);
  const pos=new Float32Array(n*3),col=new Uint8Array(n*3),cl=new Float32Array(n);for(let i=0;i<n;i++){for(let k=0;k<3;k++){pos[i*3+k]=S.pos[i*4+k]/32767*2;col[i*3+k]=S.col[i*4+k]}cl[i]=S.col[i*4+3]/255}
  const use=Object.keys(H.groups).filter(k=>!chief||!/gsuit|mask/.test(k)),I=[];for(const k of use){const[o,c]=H.groups[k],t={suit:[.75,.92,1.45],vest:[2.45,1.15,.35],helmet:[.55,.6,.72]}[k];for(let i=o;i<o+c;i++)I.push(S.idx[i]);if(chief&&t){const done=new Set();for(let i=o;i<o+c;i++){const v=S.idx[i];if(done.has(v))continue;done.add(v);for(let q=0;q<3;q++)col[v*3+q]=Math.min(255,col[v*3+q]*t[q])}}}
  g.setAttribute('position',att(pos,3));g.setAttribute('normal',att(S.nrm,4,true));g.setAttribute('color',att(col,3,true));g.setAttribute('aRm',att(S.rm,4,true));g.setAttribute('aCl',att(cl,1));g.setAttribute('skinIndex',att(S.ji,4));g.setAttribute('skinWeight',att(S.jw,4,true));g.setIndex(new THREE.BufferAttribute(new Uint16Array(I),1));g.computeBoundingSphere();
  const B=H.names.map((k,i)=>{const o=new THREE.Bone(),p=H.parent[i]<0?[0,0,0]:H.head[H.parent[i]];o.position.set(H.head[i][0]-p[0],H.head[i][1]-p[1],H.head[i][2]-p[2]);return o}),ix=Object.fromEntries(H.names.map((k,i)=>[k,i])),hip=B[0].position.clone();
  const root=new THREE.Group(),turn=new THREE.Group(),m=new THREE.SkinnedMesh(g,material());turn.rotation.y=Math.PI;turn.position.y=-H.floor;root.add(turn);turn.add(m);B.forEach((b,i)=>(H.parent[i]<0?m:B[H.parent[i]]).add(b));root.updateMatrixWorld(true);m.bind(new THREE.Skeleton(B));m.frustumCulled=false;m.castShadow=m.receiveShadow=true;m.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});root.visible=false;ctx.scene.add(root);
  // ---- motion: clips are local rotations, 20 bones a frame; walk and run both begin with the left foot ahead
  const C=H.clips,a=new Q(),b=new Q(),pose=H.names.map(()=>new Q()),W=H.names.map(()=>new Q()),hh=[0,0];
  function sample(clip,p,w,acc,pingpong){const c=C[clip],D=S[clip],Y=S[clip+'H'],N=c.frames;let f;if(pingpong){f=(.5-.5*Math.cos(p*Math.PI*2))*(N-1)}else f=(p%1)*N;const i=Math.floor(f)%N,j=pingpong?Math.min(N-1,i+1):(i+1)%N,u=f-Math.floor(f),k=acc+w>0?w/(acc+w):1;
    for(let q=0;q<20;q++){a.fromArray(D,(i*20+q)*4);b.fromArray(D,(j*20+q)*4);for(const x of[a,b])x.set(x.x/32767,x.y/32767,x.z/32767,x.w/32767).normalize();a.slerp(b,u);if(acc===0)pose[q].copy(a);else pose[q].slerp(a,k)}
    for(let q=0;q<2;q++){const v=Y[i*2+q]+(Y[j*2+q]-Y[i*2+q])*u;hh[q]=acc===0?v:hh[q]+(v-hh[q])*k}return acc+w}
  const world=()=>{for(let i=0;i<20;i++)H.parent[i]<0?W[i].copy(pose[i]):W[i].multiplyQuaternions(W[H.parent[i]],pose[i])};
  const KID={LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',RightArm:'RightForeArm',RightForeArm:'RightHand',LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',RightUpLeg:'RightLeg',RightLeg:'RightFoot'},d0=new V3(),d1=new V3(),iq=new Q();
  /** points a limb along a direction (x his left, y up, z ahead), mixed in by k */
  function aim(name,x,y,z,k=1){const i=ix[name],c=ix[KID[name]];d0.set(H.head[c][0]-H.head[i][0],H.head[c][1]-H.head[i][1],H.head[c][2]-H.head[i][2]).normalize();d1.set(x,y,z).normalize();a.setFromUnitVectors(d0,d1);W[i].slerp(a,k);const p=H.parent[i];pose[i].copy(iq.copy(W[p]).invert().multiply(W[i]));for(let q=i+1;q<20;q++)W[q].multiplyQuaternions(W[H.parent[q]],pose[q])}
  const add=(name,x,y,z)=>{const e=ix[name];a.setFromEuler(new THREE.Euler(x,y,z));pose[e].multiply(a)};
  const put=()=>{for(let i=0;i<20;i++)B[i].quaternion.copy(pose[i]);B[0].position.set(hip.x+hh[1],hh[0],hip.z)};
  let ph=Math.random(),sp=0,t=Math.random()*20,foot=0;
  const fig={root,mesh:m,onStep:null,get speed(){return sp},
    /** Stand, walk or run at v m/s. The stride follows the speed, so the feet do not slide. lean: how fast he is turning, rad/s. */
    gait(v,dt,lean=0){t+=dt;sp+=(v-sp)*(1-Math.exp(-dt*6.5));if(sp<.02)sp=0;const r=clamp((sp-C.walk.speed)/(C.run.speed-C.walk.speed)),run=ss(0,1,r),L=C.walk.speed*C.walk.dur*(1-r)+C.run.speed*C.run.dur*r,w=ss(.05,.85,sp);ph+=sp/L*dt;
      let k=sample('idle',t/5.2,1-w+1e-4,0,true);if(w>0)k=sample('walk',ph,w*(1-run),k);if(run>0)k=sample('run',ph,w*run,k);
      const br=Math.sin(t*1.55);add('Spine1',br*.010*(1-w),0,0);add('Spine2',-br*.006,0,0);add('Head',.02*Math.sin(t*.31)*(1-w),(1-w)*(.22*Math.sin(t*.37)+.10*Math.sin(t*.83+1)),0);if(lean)add('Spine',0,lean*.05,-lean*.05*sp*.3);put();
      const f=Math.floor(ph*2+.08);if(f!==foot){foot=f;if(sp>.5)this.onStep?.(sp)}},
    /** On a ladder; u counts rungs. Opposite hand and foot move together. */
    climb(u){sample('idle',0,1,0,true);hh[1]=Math.sin(u*Math.PI)*.02;hh[0]-=.03;world();for(const[n,s,o]of[['Left',1,0],['Right',-1,1]]){const e=(u+o)%2,up=e<1?ss(0,1,e):1-ss(0,1,e-1),f=1-up;aim(n+'Arm',s*.20,-.25+.75*up,.92-.25*up);aim(n+'ForeArm',-s*.10,.55+.25*up,.75-.15*up);aim(n+'UpLeg',s*.14,-.95+.62*f,.28+.72*f);aim(n+'Leg',0,-1,.02-.62*f)}put();},
    hip:hip.y-H.floor,
    /** In the seat: right hand on the stick, left on the throttle. look: head turned, rad. */
    sit(look=0,roll=0){sample('idle',0,1,0,true);hh[0]=hip.y;hh[1]=0;add('Hips',-.20,0,0);add('Head',.10,look,0);world();for(const[n,s]of[['Left',1],['Right',-1]]){aim(n+'UpLeg',s*.16,.16,.98);aim(n+'Leg',s*.04,-.55,.83);aim(n+'Arm',s*.26,-.90,.34);aim(n+'ForeArm',-s*(s>0?.02:.20)+roll*.1,-.02,.98)}put()},
    /** k 0..1: the hand comes up to the helmet. */
    salute(k,dt){this.gait(0,dt);if(k<=0)return;world();aim('RightArm',-.82,.12,.38,k);aim('RightForeArm',.50,.80,.10,k);put()}};
  fig.gait(0,0);return fig}
/** A boarding ladder on the left of the cockpit, in the jet's own frame. */
export function ladder(ctx){const b=new Builder('detail',1),F=[-1.86,-2.62,-4.55],T=[-.98,.92,-4.45],Y={c:[.62,.36,.03],r:.45,m:.3},at=(u,w)=>[F[0]+(T[0]-F[0])*u,F[1]+(T[1]-F[1])*u,F[2]+(T[2]-F[2])*u+w];
  for(const w of[-.2,.2])b.tube([at(0,w),at(.5,w),at(1,w),[T[0]+.22,T[1]+.05,T[2]+w]],.024,8,{mat:Y});for(let i=0;i<12;i++)b.tube([at((i+.6)/12.4,-.2),at((i+.6)/12.4,.2)],.016,6,{mat:{c:[.3,.3,.3],r:.4,m:.7}});
  const m=new THREE.Mesh(b.build(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.3}));m.castShadow=m.receiveShadow=true;m.visible=false;ctx.jet.object.add(m);return{mesh:m,at}}
