// Turns building descriptors into instances: facade boxes, plus a kit of boxes and cylinders for everything with
// a silhouette (parapets, cornices, plant, tanks, masts, fins, balconies, fire escapes, rubble, rebar).
// Meshes are pooled per chunk and refilled, so streaming the city allocates nothing on the GPU.
import * as THREE from 'three';
import {rng} from '../core/rng.js';
import {LAT} from './materials.js';
import {onCascade} from '../world/lod.js';

const FACES=[[1,0,0,-1],[-1,0,0,1],[0,1,1,0],[0,-1,-1,0]]; // nx,nz,tx,tz  (order matches the facade shader)
class Pool{ // one InstancedMesh with extra per-instance vec4s
  constructor(geo,mat,attrs,cap,shadow){Object.assign(this,{geo,mat,attrs,shadow});this.n=0;this.alloc(cap)}
  alloc(cap){const old=this.mesh,oa=this.A,g=new THREE.BufferGeometry();g.setIndex(this.geo.index.clone());for(const k of['position','normal'])g.setAttribute(k,this.geo.attributes[k].clone());
    this.A=this.attrs.map(k=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,a);return a});
    const m=new THREE.InstancedMesh(g,this.mat,cap);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.castShadow=this.shadow;m.receiveShadow=true;m.matrixAutoUpdate=false;m.matrixWorldNeedsUpdate=true;m.boundingSphere=new THREE.Sphere();
    if(old){m.instanceMatrix.array.set(old.instanceMatrix.array);this.A.forEach((a,i)=>a.array.set(oa[i].array));m.boundingSphere.copy(old.boundingSphere);old.parent?.add(m);old.parent?.remove(old);old.geometry.dispose();old.dispose();if(this.onAlloc)this.onAlloc(m)}
    this.cap=cap;this.mesh=m;this.M=m.instanceMatrix.array}
  next(){if(this.n>=this.cap)this.alloc(this.cap*2);return this.n++}
  flush(from=0){const m=this.mesh,up=a=>{if(!from)a.clearUpdateRanges();if(this.n>from){a.addUpdateRange(from*a.itemSize,(this.n-from)*a.itemSize);a.needsUpdate=true}};up(m.instanceMatrix);for(const a of this.A)up(a);m.count=this.n;m.visible=this.n>0}
}

const KV=/*glsl*/`attribute vec4 aK;flat varying vec4 vK;varying vec3 vKp;flat varying vec3 vKn;`;
// facade trim thinner than a pixel only makes sparkle; the facade shader already draws its filtered average, so shrink it away
const THIN=/*glsl*/`if(fract(aK.w)>.4){vec3 wc=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;float mx=max(sc.x,max(sc.y,sc.z)),k=smoothstep(.45,1.1,sqrt(sc.x*sc.y*sc.z/mx)/(distance(wc,cameraPosition)*.0012));transformed*=mix(vec3(k),vec3(1.),step(vec3(mx*.999),sc));}`;
const KM=(cyl)=>/*glsl*/`{vK=aK;vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));${cyl?'float tp=fract(aK.w)/.99;transformed.xz*=mix(1.,tp,position.y+.5);':THIN}
vKp=position*sc+fract(instanceMatrix[3].xyz*.137)*31.;vKn=abs(normal);}`;
export function makeKitMaterial(ctx,tiles,cyl){const m=new THREE.MeshStandardMaterial(),U={tConc:{value:tiles.concrete},tMet:{value:tiles.metal},tDetail:{value:tiles.detail},uTime:ctx.uniforms.uTime};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+KV).replace('#include <begin_vertex>','#include <begin_vertex>\n'+KM(cyl));
    s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_pars_fragment>','#include <clipping_planes_pars_fragment>\nflat varying vec4 vK;varying vec3 vKp;flat varying vec3 vKn;uniform sampler2D tConc,tMet,tDetail;uniform float uTime;float kR,kM;')
      .replace('#include <map_fragment>',`{float kind=floor(vK.w+.001);vec2 p=vKn.y>.7?vKp.xz:vec2(vKp.x+vKp.z,vKp.y);vec4 t=kind<.5||kind>3.5?texture2D(tConc,p/3.7):texture2D(tMet,p/4.),d=texture2D(tDetail,vec2(p.x/17.,p.y/(vKn.y>.7?17.:90.)));
 vec3 c=vK.rgb*(.6+t.r*.8);kR=mix(.75,.98,t.a);kM=0.;
 if(kind<.5)c*=1.-.5*d.a*d.a*(1.-vKn.y);
 else if(kind<1.5){kR=mix(.38,.7,t.a);kM=.35;float r=smoothstep(.55,.75,d.r+d.a*.2);c=mix(c,vec3(.17,.08,.04)*(.5+t.r),r*.75);kR=mix(kR,.95,r);c*=.75+.4*d.a;}
 else if(kind<2.5){kR=.92;c*=.6+.8*d.r;}
 else if(kind<3.5){float b=step(.55,fract(uTime*.55+vK.r*7.));totalEmissiveRadiance+=vec3(14.,.7,.35)*b+vec3(.3,.01,.0);c=vec3(.05,.01,.01);}
 else if(kind<4.5){float l=step(.5,fract(p.y/.28));c*=mix(.35,1.,l);}// louvres
 else{float fl=step(.06,fract(sin(floor(uTime*9.)*12.99+vK.r*71.)*43758.5));totalEmissiveRadiance+=c*2.6*fl*(.25+.75*uA[2].w);c*=.4;}// lit sign
 diffuseColor.rgb=c;}`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=kR;').replace('#include <metalnessmap_fragment>','float metalnessFactor=kM;')};
  m.customProgramCacheKey=()=>'ash-kit'+cyl;return m}

// Pitched roofs: a prism whose ridge can be shortened (hip) or pushed to one side (saw-tooth). aK: colour, ridge length 0..1 (+2 = saw-tooth).
function roofGeo(){const A=[-.5,-.5,-.5],B=[.5,-.5,-.5],C=[.5,-.5,.5],D=[-.5,-.5,.5],E=[0,.5,-.5],F=[0,.5,.5],p=[];for(const t of[[B,E,F],[B,F,C],[A,D,F],[A,F,E],[A,E,B],[D,C,F]])for(const v of t)p.push(...v);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));const n=[];for(let i=0;i<p.length/3;i++)n.push(0,1,0);g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setIndex([...Array(p.length/3).keys()]);return g}
export function makeRoofMaterial(ctx,tiles){const m=new THREE.MeshStandardMaterial({roughness:.85}),U={tConc:{value:tiles.concrete},tDetail:{value:tiles.detail}};m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aK;flat varying vec4 vK;varying vec3 vRp;varying float vUp;').replace('#include <begin_vertex>','#include <begin_vertex>\n{vK=aK;if(position.y>0.){transformed.z*=fract(aK.w/2.001)*2.001;if(aK.w>1.9)transformed.x=.46;}vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vRp=transformed*sc;vUp=position.y+.5;}');
    s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_pars_fragment>','#include <clipping_planes_pars_fragment>\nflat varying vec4 vK;varying vec3 vRp;varying float vUp;uniform sampler2D tConc,tDetail;float kR;')
      .replace('#include <map_fragment>',`{vec3 dn=normalize(cross(dFdx(vRp),dFdy(vRp)));float gab=step(.93,abs(dn.z)),gl=vK.w>1.9?step(.75,abs(dn.x)):0.;vec2 p=abs(dn.x)>abs(dn.z)?vec2(vRp.z,vRp.y*1.7):vec2(vRp.x,vRp.y*1.7);vec4 t=texture2D(tConc,p/3.1),d=texture2D(tDetail,p/vec2(11.,19.)+vK.r*7.);
 vec2 g=p/vec2(.28,.34);g.x+=.5*step(.5,fract(floor(g.y)*.5));vec2 fw=fwidth(g);float ff=1.-smoothstep(.3,.9,max(fw.x,fw.y));vec3 c=vK.rgb*(.62+.65*t.r)*(.7+.5*d.a);c*=mix(1.,(.62+.5*fract(g.y))*(.85+.3*fract(sin(dot(floor(g),vec2(12.9,78.2)))*43758.5)),ff);c=mix(c,vec3(.05,.055,.03),smoothstep(.6,.85,d.r+.25*(1.-vUp))*.5);
 if(gab>.5)c=mix(vec3(.30,.27,.23),vK.rgb*1.4,.35)*(.6+.6*t.r);if(gl>.5){vec2 w=abs(fract(p/vec2(1.3,1.6))-.5);c=mix(vec3(.035,.045,.05),vec3(.12),step(.44,max(w.x,w.y)));}kR=gl>.5?.18:mix(.72,.95,t.a);diffuseColor.rgb=c;}`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=kR;').replace('#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin+'\n normal=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));if(!gl_FrontFacing)normal=normal;nonPerturbedNormal=normal;')};
  m.customProgramCacheKey=()=>'ash-roof';m.side=THREE.DoubleSide;return m}

function tierGeo(){const g=new THREE.BoxGeometry(1,1,1),i=[...g.index.array].filter((_,k)=>Math.floor(k/6)!==3);g.setIndex(i);return g} // no underside
const shade=(c,k)=>[c[0]*k,c[1]*k,c[2]*k];

export function createKit(ctx,mats,lattice){
  const rg=roofGeo(),tg=tierGeo(),bg=new THREE.BoxGeometry(1,1,1),cg=new THREE.CylinderGeometry(.5,.5,1,ctx.q.detail>0?10:7,1),free=[],used=new Map(),q=ctx.q;
  const lat=lattice.at,texel=(k,c)=>lattice.texture.image.data[k*4+c]/255;
  const holeF=(x,y,sd)=>lat(x/13+sd*61,y/13+sd*37,0)*.68+lat(x/4.7+sd*23,y/4.7+sd*51,1)*.32,holeT=d=>1.02+(.63-1.02)*d;
  const mk=()=>{const o={fac:new Pool(tg,mats.facade.solid,['aA','aB','aC'],96,true),box:new Pool(bg,mats.kitBox,['aK'],q.detail>1?8192:4096,true),cyl:new Pool(cg,mats.kitCyl,['aK'],512,true),roof:new Pool(rg,mats.roof,['aK'],128,true),ruin:null};return o};
  let P=null; // chunk being filled
  const warm=new Pool(tg,mats.facade.ruin,['aA','aB','aC'],1,false);warm.M.set([1e-3,0,0,0,0,1e-3,0,0,0,0,1e-3,0,0,-50,0,1]);warm.n=1;warm.flush();warm.mesh.frustumCulled=false;
  // building frame
  let ox=0,oz=0,c=1,s=0,cl=1,sl=0,sd=0;
  const put=(pool,x,y,z,sx,sy,sz,ax,ang)=>{const i=pool.next(),M=pool.M,o=i*16;let ux=1,uy=0,uz=0,vx=0,vy=1,vz=0,wx=0,wy=0,wz=1;
    if(ang){const C=Math.cos(ang),S=Math.sin(ang);if(ax===0){vy=C;vz=S;wy=-S;wz=C}else if(ax===2){ux=C;uy=S;vx=-S;vy=C}else{ux=C;uz=-S;wx=S;wz=C}}
    // F = Ry(yaw) Rz(lean)
    const f=(X,Y,Z,k,a)=>{const lx=X*cl-Y*sl,ly=X*sl+Y*cl;M[o+a]=(lx*c+Z*s)*k;M[o+a+1]=ly*k;M[o+a+2]=(-lx*s+Z*c)*k;M[o+a+3]=0};
    f(ux,uy,uz,sx,0);f(vx,vy,vz,sy,4);f(wx,wy,wz,sz,8);f(x,y,z,1,12);M[o+12]+=ox;M[o+14]+=oz;M[o+15]=1;return i};
  let trim=0;
  const box=(x,y,z,sx,sy,sz,col,kind=0,ax=0,ang=0)=>{const i=put(P.box,x,y,z,sx,sy,sz,ax,ang)*4,a=P.box.A[0].array;a[i]=col[0];a[i+1]=col[1];a[i+2]=col[2];a[i+3]=kind+trim};
  const cyl=(x,y,z,d,h,col,kind=0,taper=1,ax=0,ang=0)=>{const i=put(P.cyl,x,y,z,d,h,d,ax,ang)*4,a=P.cyl.A[0].array;a[i]=col[0];a[i+1]=col[1];a[i+2]=col[2];a[i+3]=kind+taper*.99};
  // on a tier face: u along the face, y height of centre, sizes w (along) h (up), from -inn to +out of the wall plane
  const onFace=(t,f,u,y,w,h,out,inn,col,kind=0,ang=0)=>{const[nx,nz,tx,tz]=FACES[f],W=f<2?t.d:t.w,H=f<2?t.w:t.d,n=H/2+(out-inn)/2,k=u-W/2,dp=out+inn;
    box(t.ox+nx*n+tx*k,y,t.oz+nz*n+tz*k,f<2?dp:w,h,f<2?w:dp,col,kind,f<2?0:2,ang)};
  const ring=(t,y,h,out,th,col,kind=0)=>{const w=t.w+out*2,d=t.d+out*2;box(t.ox,y+h/2,t.oz+d/2-th/2,w,h,th,col,kind);box(t.ox,y+h/2,t.oz-d/2+th/2,w,h,th,col,kind);box(t.ox+w/2-th/2,y+h/2,t.oz,th,h,d-th*2,col,kind);box(t.ox-w/2+th/2,y+h/2,t.oz,th,h,d-th*2,col,kind)};
  const addTier=(pool,b,t,y0,y1,H,FH,G,ry,dam,ti)=>{const i=put(pool,t.ox,(y0+y1)/2,t.oz,t.w,y1-y0,t.d,0,0)*4,[a,e,f]=pool.A.map(x=>x.array);
    a[i]=STY[b.style]??1;a[i+1]=sd;a[i+2]=dam;a[i+3]=b.lit??.1;e[i]=y0;e[i+1]=H;e[i+2]=FH;e[i+3]=G;f[i]=ry;f[i+1]=b.row??0;f[i+2]=ti;f[i+3]=0};
  const STY={glass:0,concrete:1,brick:2,deco:3},GREY=[.30,.31,.32],DARK=[.075,.078,.08],GALV=[.42,.44,.45],RUST=[.22,.11,.06],WOOD=[.21,.14,.09],CONC=[.34,.32,.29];
  const mix=(a,b,k)=>a+(b-a)*k;
  // mirrors the palette and bay layout of the facade shader
  function look(b,H){const k=b.seed&4095,j=(k+1777)&4095,S=[0,1,2,3].map(c=>texel(k,c)),st=STY[b.style]??1;sd=(k+.5)/4096;
    let w,tr,bw,pw=0,d1=0,m;
    if(st===0){w=[mix(.10,.30,S[0]),mix(.11,.31,S[0]),mix(.12,.32,S[0])];tr=S[1]>.5?[.42,.42,.41]:[.1,.1,.105];bw=mix(1.45,2.1,S[0]);m=.12}
    else if(st===1){w=S[1]>.75?[.47,.41,.33]:[mix(.40,.30,S[0]),mix(.375,.30,S[0]),mix(.335,.295,S[0])];tr=shade(w,mix(.75,1.2,S[2]));m=.5+S[3]*.7;if(S[2]>.62)bw=mix(3,4.2,S[0]);else{bw=mix(3.2,4.6,S[0]);pw=mix(.22,.6,S[1]);d1=mix(.25,.6,S[3])}}
    else if(st===2){w=S[0]<.45?[.29,.165,.125]:S[0]<.7?[.19,.125,.10]:S[0]<.88?[.40,.29,.19]:[.34,.30,.27];tr=[mix(.46,.36,S[1]),mix(.42,.35,S[1]),mix(.35,.33,S[1])];bw=mix(2.3,3.1,S[0]);m=.7+S[3]*.6}
    else{w=S[0]<.5?[.47,.41,.32]:S[0]<.8?[.40,.36,.31]:[.33,.22,.15];tr=mix(0,1,S[1])<.5?[.12,.13,.12]:shade(w,.62);bw=mix(2.2,2.9,S[0]);pw=mix(.34,.5,S[1]);m=.9}
    w=shade(w,.85+.3*S[3]);const G=H>22?(st===0?7:5.6):Math.min(4.2,H*.4),nf=Math.max(1,Math.round((H-G-1.5)/(st===2?3.3:st===3?3.55:3.75))),FH=Math.max(2.4,(H-G-1.5)/nf);
    return{S,st,w,tr,bw,pw,d1,m,G,FH,bays(W){const Wn=Math.max(W-2*m,1),n=Math.max(1,Math.floor(Wn/bw+.5));return{n,bw:Wn/n}}}}

  const RC=[[.27,.105,.065],[.22,.085,.055],[.32,.15,.09],[.115,.11,.115],[.085,.088,.095],[.17,.13,.10],[.20,.19,.175]];
  // the tier's roof; axis 0: ridge along local z
  function pitched(b,t){const[k,h,ax]=t.r,s=b.seed,col=shade(RC[k===2?6:b.style==='deco'?3+(s>>3)%2:(s>>3)%6],.8+.4*((s>>7)%16)/16),e=k===2?0:.45,W=(ax?t.d:t.w)+e*2,D=(ax?t.w:t.d)+(k===0?.5:e*2),n=k===2?Math.max(2,Math.round(D/7.5)):1;
    for(let i=0;i<n;i++){const l=k===2?D/n:W,ln=k===2?W:D,o=k===2?(i+.5-n/2)*D/n:0,axs=k===2?!ax:!!ax,j=put(P.roof,t.ox+(k===2?(axs?0:o):0)*1,t.y1+h/2-(k===2?0:.12),t.oz+(k===2?(axs?o:0):0)*1,l,h+(k===2?0:.12),ln,1,axs?Math.PI/2:0)*4,a=P.roof.A[0].array;a[j]=col[0];a[j+1]=col[1];a[j+2]=col[2];a[j+3]=k===2?3.99:k===0?1:Math.max(.02,1-W/Math.max(W+.01,D))}}
  function chimney(b,t,r){const[k,h,ax]=t.r;if(k===2||r()<.25)return;const n=ax?(t.w>26?3:1):(t.d>26?3:1);for(let i=0;i<n;i++){const u=((i+.5)/n-.5+r.range(-.1,.1))*(ax?t.w:t.d)*.8,v=r.range(-.2,.2)*(ax?t.d:t.w);box(t.ox+(ax?u:v),t.y1+h*.8,t.oz+(ax?v:u),.7,h*.9+1.2,.9,[.2,.13,.1])}}
  function rooftop(b,L,t,H,r,top){const y=t.y1,w=t.w,d=t.d,a=Math.min(w,d);if(a<7)return;const wall=shade(L.w,.85);
    const at=(kx,kz)=>[t.ox+kx*w*.5,t.oz+kz*d*.5];
    // plant room, lift overrun
    const pw=w*r.range(.28,.45),pd=d*r.range(.28,.45),ph=r.range(3.2,6.5),[px,pz]=at(r.range(-.3,.3),r.range(-.3,.3));
    box(px,y+ph/2,pz,pw,ph,pd,L.st===0?GREY:wall,L.st===0||r()<.5?4:0);box(px,y+ph+.12,pz,pw+.5,.24,pd+.5,shade(wall,.8));
    if(r()<.6)box(px+pw*.2,y+ph+1.4,pz-pd*.1,pw*.4,2.6,pd*.4,GREY,4);
    const N=r.int(2,q.detail>0?6:3);
    for(let i=0;i<N;i++){const[x,z]=at(r.range(-.78,.78),r.range(-.78,.78)),sx=r.range(1.8,4.2),sz=r.range(1.6,3),h=r.range(1.2,2.4);if(Math.abs(x-px)<(pw+sx)/2+.3&&Math.abs(z-pz)<(pd+sz)/2+.3)continue;
      box(x,y+.2+h/2,z,sx,h,sz,shade(GALV,r.range(.55,1)),1);cyl(x,y+.2+h+.2,z,Math.min(sx,sz)*.7,.4,DARK,1);if(r()<.6)box(x+sx/2+2,y+.75,z,4.5,.6,.7,GALV,1)}
    if(r()<.7){const[x,z]=at(r.range(-.6,.6),r.range(-.6,.6)),lx=r.chance(.5);box(x,y+.8,z,lx?w*.45:.8,.7,lx?.8:d*.45,GALV,1)}
    for(let i=0;i<4;i++){const[x,z]=at(r.range(-.85,.85),r.range(-.85,.85));cyl(x,y+.6,z,.35,1.2,GALV,1)}
    if((L.st>=2&&H<170&&r()<.75)||(L.st===1&&r()<.25)){const n=r.int(1,2);for(let i=0;i<n;i++){const[x,z]=at(r.range(-.62,.62),r.range(-.62,.62)),D=r.range(3.2,4.6),h=r.range(3.4,4.8),lg=r.range(2.8,5)+(r()<.4?ph:0),k=D*.33;
      for(const[i1,i2]of[[1,1],[1,-1],[-1,1],[-1,-1]])box(x+i1*k,y+lg/2,z+i2*k,.18,lg,.18,DARK,1);
      box(x,y+lg*.55,z+k,k*2.4,.09,.09,DARK,1,2,.75);box(x,y+lg*.55,z-k,k*2.4,.09,.09,DARK,1,2,-.75);
      box(x,y+lg+.08,z,D*.95,.16,D*.95,DARK,1);cyl(x,y+lg+.15+h/2,z,D,h,shade(WOOD,r.range(.7,1.3)),2);for(let j=0;j<3;j++)cyl(x,y+lg+.6+j*h*.38,z,D+.07,.08,DARK,1);cyl(x,y+lg+.15+h+.55,z,D+.35,1.1,DARK,1,.06)}}
    if(top&&(H>150||r()<.3)){const h=H>150?r.range(16,42):r.range(6,12),x=px,z=pz,y0=y+ph;
      cyl(x,y0+h*.3,z,.95,h*.6,GREY,1,.6);cyl(x,y0+h*.6+h*.2,z,.42,h*.4,GREY,1,.35);for(let j=1;j<5;j++)box(x,y0+h*.13*j,z,r.range(1.2,2.4),.12,.12,GREY,1,1,j*1.1);
      for(let j=0;j<3;j++)box(x+.7*Math.cos(j*2.1),y0+h*(.32+.08*j),z+.7*Math.sin(j*2.1),.35,1.9,.25,[.5,.5,.5],1,1,j*2.1);
      cyl(x,y0+h+.35,z,.75,.75,[r(),0,0],3);if(h>24)cyl(x+.5,y0+h*.6,z,.5,.5,[r(),0,0],3)}
    else if(top)for(let i=0;i<3;i++){const[x,z]=at(r.range(-.8,.8),r.range(-.8,.8)),h=r.range(2,6);cyl(x,y+h/2,z,.1,h,DARK,1)}
    if(top&&H>110)for(const[i,k]of[[1,1],[-1,-1]]){cyl(t.ox+i*(w/2-.4),y+1.6,t.oz+k*(d/2-.4),.4,.5,[r(),0,0],3)}
  }
  function essential(b,L,t,ti,tiers,H,r){if(t.r){pitched(b,t);chimney(b,t,r);return}const y=t.y1,top=ti===tiers.length-1,W=L.w,cop=shade(L.st>=2?L.tr:W,1.02);
    const ph=L.st===0?.9:1.15;ring(t,y,ph,0,.34,W);ring(t,y+ph,.14,.1,.55,cop);
    if(L.st===2||L.st===3){ring(t,y-.75,.55,.55,.9,cop);ring(t,y-1.25,.5,.28,.6,shade(cop,.9))}
    else if(L.st===1)ring(t,y-.6,.5,.22,.5,shade(W,1.05));
    if(L.st===3&&top&&t.w>9){// stepped crown and corner finials
      let w=t.w*.72,d=t.d*.72,yy=y;const n=3,hh=r.range(3,6);
      for(let i=0;i<n;i++){const h=hh*(1-i*.18),T={w,d,ox:t.ox,oz:t.oz};box(t.ox,yy+h/2,t.oz,w,h,d,W);for(let f=0;f<4;f++){const FW=f<2?d:w,m=Math.max(3,Math.round(FW/3));for(let k=0;k<=m;k++)onFace(T,f,FW*k/m,yy+h/2+.3,.55,h+.6,.3,.1,shade(W,1.08))}
        ring(T,yy+h,.35,.25,.6,cop);yy+=h;w*=.68;d*=.68}
      if(H>90){const h=r.range(8,24);cyl(t.ox,yy+h/2,t.oz,Math.min(w,3.2),h,L.tr,1,.05);cyl(t.ox,yy+h+.2,t.oz,.5,.5,[r(),0,0],3)}
      for(const i of[-1,1])for(const k of[-1,1])box(t.ox+i*(t.w/2-.7),y+1.5,t.oz+k*(t.d/2-.7),1.4,3.4,1.4,cop);
    }else if(top)rooftop(b,L,t,H,r,true);
    else{const n=tiers[ti+1];if(n.y0>=t.y1-1&&(t.w-n.w)*(t.d-n.d)>60&&r()<.7){for(let i=0;i<3;i++){const x=t.ox+(t.w/2-1.8)*r.sign(),z=t.oz+t.d*r.range(-.4,.4);box(x,y+.9,z,r.range(1.2,2),1.6,r.range(1.4,3),shade(GALV,r.range(.6,1)),1)}}}
  }
  function near(b,L,t,ti,H,r,side){const h=t.y1-t.y0,dam=b.damage||0,row0=(b.row??0)===0,hot=(x,y,f)=>dam>.22&&holeF(x+f*211,y,sd)>holeT(dam)-.05;
    for(let f=0;f<4;f++){if(f===3&&b.row)continue;const W=f<2?t.d:t.w,B=L.bays(W),y0=Math.max(t.y0,L.G),hh=t.y1-1.3-y0,av=f===side;if(hh<4)continue;
      const strips=(u,w,out,col,kind)=>{if(dam<.25){onFace(t,f,u,y0+hh/2,w,hh,out,.05,col,kind);return}let a=y0;const st=L.FH*2;for(let y=y0;y<y0+hh+.01;y+=st){const cut=hot(u,y+st*.5,f)||y+st>y0+hh;if(cut){const e=Math.min(hot(u,y+st*.5,f)?y:y+st,y0+hh);if(e-a>1)onFace(t,f,u,(a+e)/2,w,e-a,out,.05,col,kind);a=y+st}}};
      if(L.st===0){if(L.S[1]<=.6)for(let i=0;i<=B.n;i++)strips(L.m+i*B.bw,.065,i%4?.16:.3,L.tr,1);else for(let y=y0;y<t.y1-2;y+=L.FH)if(!hot(W/2,y,f))onFace(t,f,W/2,y,W+.3,.16,.26,.05,L.tr,1)}
      else if(L.st===3){const e=B.n>9?3:2;for(let i=0;i<=B.n;i+=e)strips(L.m+i*B.bw,L.pw*2+.1,.42,L.w,0);for(const k of[0,W])onFace(t,f,k,(t.y0+t.y1)/2,1.7,h,.36,.4,L.w,0)}
      else if(L.st===1){
        if(L.S[2]>.62){for(let y=y0+.86;y<t.y1-2;y+=L.FH)if(!hot(W*.5,y,f)&&!hot(W*.2,y,f))onFace(t,f,W/2,y,W+.5,.2,.45,.05,shade(L.w,1.05))}
        else if(f!==3&&L.S[0]>.35){const st=Math.max(2,Math.floor(B.n/4));for(let i=1;i<B.n-1;i+=st)for(let y=y0+L.FH,k=0;y<t.y1-3&&k<34;y+=L.FH,k++){const u=L.m+(i+.5)*B.bw;if(hot(u,y,f)){if(r()<.5)onFace(t,f,u+r.range(-1,1),y-.6,1.6,.16,1.1,.1,CONC,0,r.range(.5,1.2)*(f===0||f===3?-1:1));continue}
          onFace(t,f,u,y+.02,B.bw-.2,.18,1.45,.05,shade(L.w,1.02));onFace(t,f,u,y+.6,B.bw-.2,1,1.45,-1.39,k%2||L.S[3]>.5?DARK:shade(L.w,.7),1);
          for(const e of[-1,1])onFace(t,f,u+e*(B.bw/2-.13),y+.6,.06,1,1.42,0,DARK,1)}}}
      else{// brick: fire escape down one stack, window units
        if((av||f===2)&&t.y0<1){const i=Math.floor(B.n*r.range(.25,.7)),u=L.m+(i+.5)*B.bw,w=B.bw*1.9;let k=0;for(let y=L.G+L.FH*1;y<t.y1-3&&k<26;y+=L.FH,k++){if(hot(u,y,f))continue;const g=(k%2?1:-1);
          onFace(t,f,u,y+.7,w,.07,1.25,0,DARK,1);onFace(t,f,u,y+1.72,w,.05,1.25,-1.2,DARK,1);onFace(t,f,u,y+1.25,w,.04,1.25,-1.2,DARK,1);for(const e of[-1,-.33,.33,1])onFace(t,f,u+e*w/2,y+1.2,.045,1,1.25,-1.2,DARK,1);
          const[nx,nz,tx,tz]=FACES[f],n=(f<2?t.w:t.d)/2+.75,kk=u-W/2,len=Math.hypot(L.FH,w*.7),an=Math.atan2(L.FH,w*.7)*g*(f===0||f===3?-1:1);
          if(f<2)box(t.ox+nx*n,y+.7+L.FH/2,t.oz+tz*kk,.55,.07,len,DARK,1,0,-an*tz*(f?1:-1));else box(t.ox+tx*kk,y+.7+L.FH/2,t.oz+nz*n,len,.07,.55,DARK,1,2,an)}}
        const n=Math.min(36,h*W*.012);for(let k=0;k<n;k++){const i=r.int(0,B.n-1),fl=r.int(1,Math.floor((t.y1-L.G)/L.FH)-1),y=L.G+fl*L.FH+1.1;if(y<t.y0+1||y>t.y1-3)continue;onFace(t,f,L.m+(i+.5)*B.bw,y,.68,.45,.42,.2,GALV,1)}}
      if(t.y0<1&&f!==3&&(H>13||row0)){const n=Math.max(1,Math.round(W/8));for(let i=0;i<n;i++)if(r()<.45){const u=(i+.5)*W/n,w=W/n*.62,cc=r.pick([[.20,.045,.035],[.05,.09,.07],[.30,.27,.22],[.07,.08,.12],[.12,.12,.12]]);onFace(t,f,u,L.G-1.35,w,.1,1.7,0,cc,2,0);onFace(t,f,u,L.G-1.6,w,.45,1.7,-1.66,cc,2)}}
      // torn slabs and reinforcement at blown-out bays
      if(dam>.28){let k=0;const cap=q.detail>1?46:22;for(let y=y0+L.FH;y<t.y1-2&&k<cap;y+=L.FH)for(let u=1.2;u<W-1&&k<cap;u+=2.3){const v=holeF(u+f*211,y,sd)-holeT(dam);if(v<.01||r()<.35)continue;k++;const o=r.range(.1,1.3)*(v<.06?1:.5);
          onFace(t,f,u+r.range(-.6,.6),y-.02,r.range(.8,2.6),.3,o,.8,shade(CONC,r.range(.35,1)),0,0);
          const n=r.int(1,4);for(let j=0;j<n;j++)onFace(t,f,u+r.range(-1.2,1.2),y+r.range(-.5,.1),.045,.045,o+r.range(.3,1.8),0,RUST,2,r.range(-.5,.3));
          if(r()<.3)onFace(t,f,u,y-r.range(1,2.2),.05,r.range(1.5,3.5),.25,-.2,RUST,2,r.range(-.25,.25));
          if(v<.05&&r()<.4)onFace(t,f,u,y+r.range(.6,2),r.range(.8,2),r.range(.8,1.8),.45,-.2,shade(L.w,.6),0,r.range(-.5,.5))}}}
  }
  function ruined(b,L,t,y0,y1,H,r){P.ruin??=new Pool(tg,mats.facade.ruin,['aA','aB','aC'],16,false);addTier(P.ruin,b,t,y0,y1,H,L.FH,L.G,y0,Math.max(.85,b.damage||0),9);
    const w=t.w,d=t.d,nx=Math.max(2,Math.round(w/7)),nz=Math.max(2,Math.round(d/7)),col=shade(CONC,.6),Hh=y1-y0;let y=L.G+Math.ceil((y0-L.G)/L.FH)*L.FH;
    // each column line survives to its own height; slabs hang between surviving columns
    const ht=[];for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++){const v=lat(i*.8+sd*99,k*.8+sd*33,2);ht.push(Hh*Math.max(.05,Math.min(1,v*1.5-.25)))}
    const h=(i,k)=>ht[i*(nz+1)+k];
    for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++){const e=h(i,k),x=t.ox+(i/nx-.5)*(w-1.6),z=t.oz+(k/nz-.5)*(d-1.6);if(e<1)continue;box(x,y0+e/2,z,.7,e,.7,col);for(let j=0;j<4;j++)box(x+r.range(-.25,.25),y0+e+.7,z+r.range(-.25,.25),.05,1.8,.05,RUST,2,j%2?0:2,r.range(-.5,.5))}
    for(;y<y1;y+=L.FH)for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){const m=Math.min(h(i,k),h(i+1,k),h(i,k+1),h(i+1,k+1)),M=Math.max(h(i,k),h(i+1,k),h(i,k+1),h(i+1,k+1)),yy=y-y0;if(yy>M)continue;const x=t.ox+((i+.5)/nx-.5)*(w-1.6),z=t.oz+((k+.5)/nz-.5)*(d-1.6),sx=(w-1.6)/nx,sz=(d-1.6)/nz;
      if(yy<m)box(x,y,z,sx+.02,.3,sz+.02,shade(CONC,r.range(.3,.6)));else if(r()<.45)box(x,y-1.1,z,sx*.9,.28,sz*.8,shade(CONC,r.range(.3,.7)),0,r.pick([0,2]),r.range(.25,.9)*r.sign())}
  }
  const frame=(b,dx=0,dz=0)=>{ox=b.x+dx;oz=b.z+dz;c=Math.cos(b.yaw||0);s=Math.sin(b.yaw||0);cl=Math.cos(b.lean||0);sl=Math.sin(b.lean||0)};
  const cutTier=(b,t)=>b.ruin&&t.y1>b.ruin.y+1?Math.max(t.y0,b.ruin.y):t.y1;
  function signs(b,L,t,r){if((b.row??0)||L.st===3||r()>.5)return;const n=r.int(1,2);for(let i=0;i<n;i++){const f=r.int(0,2),W=f<2?t.d:t.w,h=r.range(5,13),y=L.G+h/2+r.range(.5,4);if(y+h/2>t.y1-2)continue;const c=r.pick([[.95,.30,.16],[.30,.62,.95],[.95,.80,.45],[.35,.85,.55],[.92,.90,.85]]),u=r.pick([1.2,W-1.2]);
    onFace(t,f,u,y,.45,h,1.9,-.25,DARK,1);onFace(t,f,u,y,.52,h-.7,1.7,-.45,c,b.lit>.02&&r()<.75?5:1)}}
  // Full detail, one set of meshes per near tile. A generator: thousands of parts are too much for one frame of a phone. Other work may use P and trim in between.
  const drive=g=>{while(!g.next().done);};
  function* fill(tile){const own=P=free.pop()||mk();let k=0;P.fac.n=P.box.n=P.cyl.n=P.roof.n=0;if(P.ruin)P.ruin.n=0;let minx=1e9,maxx=-1e9,minz=1e9,maxz=-1e9,maxy=10;const bs=tile.buildings,Ls=[];
    for(const b of bs){if(++k%6===0){yield own;P=own;trim=0}frame(b);const T=b.tiers,H=T.reduce((m,t)=>Math.max(m,t.y1),0),L=look(b,H),r=rng(b.seed^0x5bd1);Ls.push([L,H]);
      T.forEach((t,ti)=>{const y1=cutTier(b,t),dam=b.damage||0;
        if(y1>t.y0+.2)addTier(P.fac,b,t,t.y0,y1,H,L.FH,L.G,1e4,dam,ti);
        if(y1<t.y1)ruined(b,L,t,Math.max(t.y0,y1),t.y1,H,r);else if(!(b.ruin&&t.y0>b.ruin.y))essential(b,L,t,ti,T,H,r);
        const e=Math.hypot(t.w,t.d)/2+Math.abs(t.ox)+Math.abs(t.oz)+Math.abs(sl)*t.y1;minx=Math.min(minx,b.x-e);maxx=Math.max(maxx,b.x+e);minz=Math.min(minz,b.z-e);maxz=Math.max(maxz,b.z+e);maxy=Math.max(maxy,t.y1+46)})}
    P.nBox=P.box.n;P.nCyl=P.cyl.n;trim=.5;const sd0=sd;
    if(q.detail>0)for(let i=0;i<bs.length;i++){const b=bs[i];if((b.row??0)>(q.detail>2?1:0))continue;if(++k%2===0){yield own;P=own;trim=.5;sd=sd0}frame(b);const[L,H]=Ls[i],r=rng(b.seed^0x77e1),side=r.int(0,2);b.tiers.forEach((t,ti)=>{const y1=cutTier(b,t);if(!ti)signs(b,L,t,r);if(y1>t.y0+6)near(b,L,y1===t.y1?t:{...t,y1},ti,H,r,side)})}
    trim=0;const cen=[(minx+maxx)/2,maxy/2,(minz+maxz)/2],rad=Math.hypot(maxx-minx,maxy,maxz-minz)/2;P.pools=[P.fac,P.box,P.cyl,P.roof];if(P.ruin)P.pools.push(P.ruin);
    for(const p of P.pools){p.flush();p.mesh.boundingSphere.center.set(...cen);p.mesh.boundingSphere.radius=bs.length?rad:0;p.mesh.userData.slot=P;tile.group.add(p.mesh);p.mesh.matrixWorldNeedsUpdate=true}if(!tile.group.parent)ctx.scene.add(tile.group); // the world keeps empty tiles out of the scene
    hook(P);P.tile=tile;used.set(tile,P);P=null}
  let job=null;const cancel=tile=>{if(job?.t!==tile)return;if(job.slot)free.push(job.slot);job=null};

  // everything beyond: plain instanced boxes with the cheap facade shader, one mesh pair per 1600 m cell of the map
  const CELL=1600,cells=new Map(),cellFree=[],far=new Map(),scratch={fac:null,box:null,trim:null,cyl:null,roof:null,ruin:null},KINDS=['fac','box','roof','trim'],TRIM=(q.touch?[700,800,900,1500]:[900,1000,1300,2300])[q.detail];
  const grab=(p,k)=>({m:p.M.slice(0,p.n*16),a:p.A.map(x=>x.array.slice(0,p.n*4)),n:p.n});
  function farExtras(b,L,T,H,r,lod){let any=false;for(const t of T)if(t.r){pitched(b,t);any=true}if(any)return;const t=T[T.length-1],W=L.w,tall=H>75;
    if(b.ruin){const n=lod<2?7:3,t0=T.find(t=>t.y1>b.ruin.y)||t;for(let i=0;i<n;i++){const k=r.range(.12,.38),h=(H-b.ruin.y)*r.range(.25,1);box(t0.ox+t0.w*r.range(-.5+k/2,.5-k/2),b.ruin.y+h/2,t0.oz+t0.d*r.range(-.5+k/2,.5-k/2),t0.w*k,h,t0.d*r.range(.1,.35),shade(CONC,r.range(.25,.6)))}return}
    if(lod>1&&!tall)return;const y=t.y1;
    if(L.st===3&&t.w>9){let w=t.w*.72,d=t.d*.72,yy=y,hh=r.range(3,6);for(let i=0;i<3;i++){const h=hh*(1-i*.18);box(t.ox,yy+h/2,t.oz,w,h,d,W);yy+=h;w*=.68;d*=.68}if(H>90){const h=r.range(8,24);box(t.ox,yy+h*.3,t.oz,w*.6,h*.6,w*.6,L.tr,1);box(t.ox,yy+h*.75,t.oz,w*.25,h*.5,w*.25,L.tr,1)}}
    else{const pw=t.w*r.range(.28,.45),pd=t.d*r.range(.28,.45),ph=r.range(3.2,6.5),px=t.ox+t.w*.5*r.range(-.3,.3),pz=t.oz+t.d*.5*r.range(-.3,.3);box(px,y+ph/2,pz,pw,ph,pd,L.st===0?GREY:shade(W,.85));
      if(H>150){const h=r.range(16,42);box(px,y+ph+h*.3,pz,1.1,h*.6,1.1,GREY,1);box(px,y+ph+h*.8,pz,.6,h*.4,.6,GREY,1);if(lod<2)box(px,y+ph+h,pz,1.5,1.5,1.5,[r(),0,0],3)}
      else if(lod<2&&L.st>1&&r()<.6)box(t.ox+t.w*.3*r.sign(),y+4.5,t.oz+t.d*.3*r.sign(),3.4,5,3.4,shade(WOOD,1),2)}
    if(lod<2&&q.detail>0){const keep=P.box;P.box=P.trim;for(const e of T)ring(e,e.y1,L.st===0?.9:1.3,L.st>1?.4:0,.7,shade(L.st>=2?L.tr:W,1));P.box=keep}} // parapets: a pixel high at 1300 m, drawn only for cells nearer than TRIM
  function addFar(tile){const kx=Math.floor(tile.X/CELL),kz=Math.floor(tile.Z/CELL),key=kx*1000+kz;let C=cells.get(key);if(!C){C=cellFree.pop()||mkCell();C.X=(kx+.5)*CELL;C.Z=(kz+.5)*CELL;C.key=key;cells.set(key,C);place(C);ctx.scene.add(C.g)}
    scratch.fac??=new Pool(tg,mats.facade.far,['aA','aB','aC'],256,false);scratch.box??=new Pool(bg,mats.kitBox,['aK'],1024,false);scratch.trim??=new Pool(bg,mats.kitBox,['aK'],1024,false);scratch.roof??=new Pool(rg,mats.roof,['aK'],512,false);P=scratch;P.fac.n=P.box.n=P.roof.n=P.trim.n=0;let top=0;const dx=tile.X-C.X,dz=tile.Z-C.Z;
    for(const b of tile.buildings){frame(b,dx,dz);const T=b.tiers,H=T.reduce((m,t)=>Math.max(m,t.y1),0),L=look(b,H),r=rng(b.seed^0x5bd1);top=Math.max(top,H+40);
      T.forEach((t,ti)=>{const y1=cutTier(b,t);if(y1>t.y0+.2)addTier(P.fac,b,t,t.y0,y1,H,L.FH,L.G,1e4,b.damage||0,ti)});farExtras(b,L,T,H,r,tile.lod)}
    const e={C,top,fac:grab(P.fac),box:grab(P.box),roof:grab(P.roof),trim:grab(P.trim)};P=null;C.tiles.set(tile,e);C.fresh.push(e);far.set(tile,e)}
  function mkCell(){const g=new THREE.Group();g.userData.ash='cell';const o={g,tiles:new Map(),dirty:false,fresh:[],fac:new Pool(tg,mats.facade.far,['aA','aB','aC'],512,true),box:new Pool(bg,mats.kitBox,['aK'],1024,false),roof:new Pool(rg,mats.roof,['aK'],512,false),trim:new Pool(bg,mats.kitBox,['aK'],64,false)};return o}
  const place=C=>{C.g.position.set(C.X-ctx.origin.x,0,C.Z-ctx.origin.z);C.g.matrixAutoUpdate=false;C.g.updateMatrix()};
  // New tiles go behind the others and only they are uploaded; when a tile left or changed, the whole cell is packed again.
  function rebuild(C){const all=C.dirty,add=C.fresh;let top=all?20:C.top;for(const k of KINDS){const p=C[k];let o=all?0:p.n,n=o;const L=all?C.tiles.values():add;for(const e of all?C.tiles.values():add)n+=e[k].n;const cap=p.cap;while(p.cap<n)p.alloc(p.cap*2);const o0=p.cap!==cap?0:o;
      for(const e of L){const d=e[k];p.M.set(d.m,o*16);for(let i=0;i<d.a.length;i++)p.A[i].array.set(d.a[i],o*4);o+=d.n;top=Math.max(top,e.top)}
      p.n=n;if(all||n>o0||p.mesh.parent!==C.g)p.flush(o0);p.mesh.userData.slot=C;if(p.mesh.parent!==C.g)C.g.add(p.mesh);p.mesh.matrixWorldNeedsUpdate=true}
    C.top=top;C.dirty=false;add.length=0;let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const t of C.tiles.keys()){const x=t.X-C.X,z=t.Z-C.Z;a=Math.min(a,x-330);b=Math.max(b,x+330);c=Math.min(c,z-330);d=Math.max(d,z+330)} // buildings reach at most 127 m over the edge of their tile
    C.box4=[a+130,b-130,c+130,d-130];for(const k of KINDS){const s=C[k].mesh.boundingSphere;s.center.set((a+b)/2,top/2,(c+d)/2);s.radius=Math.hypot((b-a)/2,(d-c)/2,top/2)}}
  function dropFar(tile){const e=far.get(tile);if(!e)return;far.delete(tile);const C=e.C;C.tiles.delete(tile);C.dirty=true;C.fresh.length=0;if(!C.tiles.size){cells.delete(C.key);C.g.removeFromParent();cellFree.push(C)}}

  let cascade=()=>0;const hook=S=>{for(const p of[S.box,S.cyl]){const m=p.mesh;m.onBeforeShadow=(re,o,ca,sc)=>{m._n=m.count;m.count=cascade(sc)>0?0:q.detail>1&&S.close?m.count:Math.min(m.count,p===S.box?S.nBox:S.nCyl)};m.onAfterShadow=()=>{m.count=m._n}}};
  // Other modules' meshes only cast into cascades where they matter. World-wide instance pools: near and middle map.
  const REACH=[600,1000,0],none=THREE.Object3D.prototype.onBeforeShadow;let scanT=0;
  const film=o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.isMeshStandardMaterial&&!m.userData.ashSeen){m.userData.ashSeen=1;const own=m.userData.ownWet||m.transparent;if(own||m.userData.wetFilm||o.userData.ashFilm){m.defines={...m.defines,[own?'ASH_OWNWET':'ASH_FILM']:''};m.needsUpdate=true}}};
  const limit=cam=>{ctx.jet?.object?.traverse(o=>{o.userData.ashFilm=1});ctx.scene.traverse(o=>{if(!o.isMesh||o.userData.slot)return;film(o);if(!o.castShadow||o.onBeforeShadow!==none)return;
    let g=o;while(g.parent&&g.parent!==ctx.scene)g=g.parent;const pool=o.isInstancedMesh&&!o.frustumCulled,tile=g.userData.ash==='tile';if(!pool&&!tile)return;const heavy=(o.geometry.index?.count||o.geometry.attributes.position.count)>(q.detail?1200:300);let cut=false,keep=0;
    o.onBeforeShadow=(re,ob,ca,sc,ge)=>{const i=cascade(sc);if(pool){if(i<1?(!heavy||q.detail>1):i<2&&!heavy)return}else{const p=g.position;if(Math.max(0,Math.abs(cam.x-p.x)-200,Math.abs(cam.z-p.z)-200)<=REACH[i])return}
      cut=true;if(o.isInstancedMesh){keep=o.count;o.count=0}else{keep=ge.drawRange.count;ge.drawRange.count=-1}};
    o.onAfterShadow=(re,ob,ca,sc,ge)=>{if(!cut)return;cut=false;if(o.isInstancedMesh)o.count=keep;else ge.drawRange.count=keep}})};
  const release=tile=>{const S=used.get(tile);if(!S)return;used.delete(tile);for(const p of S.pools)p.mesh.removeFromParent();if(!tile.group.children.length)tile.group.removeFromParent();S.tile=null;free.push(S)};
  const queue=[],nearR=[0,190,360,480][q.detail],midR=[300,480,1200,1500][q.detail],castR=[1,60,260,260][q.detail];
  return{used,far,cells,warm:warm.mesh,setCascadeIndex(f){cascade=f},scan(){onCascade(ctx,i=>{for(const S of used.values()){S.box.mesh.castShadow=S.cb&&!i;S.cyl.mesh.castShadow=S.cy&&!i}});while(used.size+free.length<22)free.push(mk());limit(ctx.camera.position)},
    add(tile){tile.group.userData.ash='tile';scanT=Math.min(scanT,2);if(tile.lod===0)drive(fill(tile));else addFar(tile)},
    remove(tile){cancel(tile);release(tile);dropFar(tile);const i=queue.indexOf(tile);if(i>=0)queue.splice(i,1)},
    // one change per frame: until its turn a tile keeps the look it had
    setLod(tile){if(tile.lod!==0)cancel(tile);if(tile.lod!==0&&used.has(tile)){release(tile);dropFar(tile);addFar(tile)}else if(!queue.includes(tile))queue.push(tile)},
    shift(){for(const C of cells.values())place(C)},
    update(cam){if(job){const e=performance.now()+1.2;let r;do{r=job.g.next();if(!r.done)job.slot=r.value}while(!r.done&&performance.now()<e);if(r.done){dropFar(job.t);job=null}}
      else for(let n=0;n<4&&queue.length;n++){// at most one full tile, or a few distant ones
        let i=n?queue.findIndex(t=>t.lod!==0):queue.findIndex(t=>t.lod===0);if(i<0){if(n)break;i=0}const t=queue.splice(i,1)[0];if(t.lod===0){if(!used.has(t))job={t,g:fill(t),slot:null};break}dropFar(t);addFar(t)}
      for(const C of cells.values()){if(C.dirty||C.fresh.length)rebuild(C);const x=cam.x-C.X+ctx.origin.x,z=cam.z-C.Z+ctx.origin.z,B=C.box4,dx=Math.max(0,B[0]-x,x-B[1]),dz=Math.max(0,B[2]-z,z-B[3]);C.trim.mesh.visible=C.trim.n>0&&dx*dx+dz*dz+cam.y*cam.y<TRIM*TRIM*(ctx.cut.crowd?.3:1)}
      const few=ctx.cut.crowd?.55:1;for(const S of used.values()){const p=S.tile.group.position,dx=Math.max(0,Math.abs(cam.x-p.x)-200),dy=Math.max(0,cam.y-150),dz=Math.max(0,Math.abs(cam.z-p.z)-200),d=Math.sqrt(dx*dx+dy*dy+dz*dz);const B=S.box.mesh,Y=S.cyl.mesh;
        B.count=d<nearR*few?S.box.n:d<midR*few?S.nBox:0;Y.count=d<midR*few?S.nCyl:0;S.close=d<130;B.visible=B.count>0;Y.visible=Y.count>0;B.castShadow=S.cb=d<castR;Y.castShadow=S.cy=q.detail>0&&S.cb}
      if(scanT--<=0){scanT=30;limit(cam)}},
    stats(){let b=0,n=0,y=0,f=0,ff=0,fb=0;for(const S of used.values()){b+=S.box.n;n+=S.nBox;y+=S.cyl.n;f+=S.fac.n}for(const C of cells.values()){ff+=C.fac.n;fb+=C.box.n}return{near:used.size,pooled:free.length,far:far.size,cells:cells.size,cellPool:cellFree.length,tiers:f,boxes:b,essential:n,cylinders:y,farTiers:ff,farBoxes:fb}}}}
