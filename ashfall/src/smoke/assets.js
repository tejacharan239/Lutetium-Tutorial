import * as THREE from 'three';
import plumeA from './plumeA.bin';import plumeB from './plumeB.bin';import plumeC from './plumeC.bin';import plumeM from './plumeM.bin';
import blastA from './blastA.bin';import blastB from './blastB.bin';import blastC from './blastC.bin';import blastM from './blastM.bin';
import puffA from './puffA.bin';import puffB from './puffB.bin';import puffC from './puffC.bin';import puffM from './puffM.bin';
import flameA from './flameA.bin';
import META from './meta.json';
// Each sheet is baked as grey WebP pictures of three stacked planes (no chroma loss), packed on the GPU into two RGBA textures:
//  t1 = light from right, left, top, alpha     t2 = light from bottom, front, back, temperature
const PACK=/*glsl*/`uniform sampler2D a,b,c;in vec2 v;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
float g(sampler2D t,float k){return textureLod(t,vec2(v.x,(v.y+k)/3.),0.).r;}
void main(){o0=vec4(g(a,1.),g(a,2.),g(b,0.),g(a,0.));o1=vec4(g(b,1.),g(b,2.),g(c,0.),g(c,1.));}`;
const PACK1=/*glsl*/`uniform sampler2D a;in vec2 v;layout(location=0)out vec4 o0;void main(){o0=vec4(textureLod(a,vec2(v.x,v.y*.5),0.).r,textureLod(a,vec2(v.x,v.y*.5+.5),0.).r,0.,1.);}`;
async function decode(u8){const blob=new Blob([u8],{type:'image/webp'});
  try{return await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'})}catch{}
  const url=URL.createObjectURL(blob);try{const i=new Image();i.src=url;await i.decode();return i}finally{URL.revokeObjectURL(url)}}
// Decoding starts when the script is read, off the main thread, while the rest of the game is still being built.
const EARLY=[['plume',plumeA,plumeB,plumeC,plumeM],['blast',blastA,blastB,blastC,blastM],['puff',puffA,puffB,puffC,puffM]].map(([k,A,B,C,M])=>[k,Promise.all([decode(A),decode(B),decode(C)]),M]),EF=decode(flameA);
export function loadSheets(renderer){
  const blank=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1);blank.needsUpdate=true;const mid=new THREE.DataTexture(new Uint8Array([128,128,0,255]),1,1);mid.needsUpdate=true;
  const S={ready:false,done:null,meta:META};for(const k of['plume','blast','puff'])S[k]={t1:{value:blank},t2:{value:blank},mv:{value:mid}};S.flame={value:blank};
  const tri=new THREE.BufferGeometry();tri.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));const cam=new THREE.Camera(),sc=new THREE.Scene();
  const low=renderer.capabilities.maxTextureSize<4096,mesh=new THREE.Mesh(tri);mesh.frustumCulled=false;sc.add(mesh);
  const grey=i=>{const t=new THREE.Texture(i);t.format=THREE.RedFormat;t.type=THREE.UnsignedByteType;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;t.flipY=false;t.unpackAlignment=1;t.needsUpdate=true;return t};
  function pack(frag,imgs,count,wrapV){const w=imgs[0].width>>(low?1:0),h=Math.round(imgs[0].height/(count===2?3:2))>>(low?1:0);
    const rt=new THREE.WebGLRenderTarget(w,h,{count,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,wrapT:wrapV?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping});
    for(const t of rt.textures){t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=2;if(wrapV)t.wrapT=THREE.RepeatWrapping}
    const tx=imgs.map(grey),m=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,depthTest:false,depthWrite:false,uniforms:{a:{value:tx[0]},b:{value:tx[1]},c:{value:tx[2]}},vertexShader:'out vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:frag});
    mesh.material=m;const old=renderer.getRenderTarget(),ac=renderer.autoClear;renderer.autoClear=false;renderer.setRenderTarget(rt);renderer.render(sc,cam);renderer.setRenderTarget(old);renderer.autoClear=ac;m.dispose();for(const t of tx)t.dispose();for(const i of imgs)i.close?.();return rt}
  const mvTex=(u8,m,wrap)=>{const t=new THREE.DataTexture(u8.slice(),m.mw,m.mh,THREE.RGFormat);t.minFilter=t.magFilter=THREE.LinearFilter;t.wrapT=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.unpackAlignment=1;t.needsUpdate=true;return t};
    S.done=(async()=>{
    for(const[k,P,M]of EARLY){
      const im=await P;const rt=pack(PACK,im,2,k==='plume');S[k].t1.value=rt.textures[0];S[k].t2.value=rt.textures[1];S[k].mv.value=mvTex(M,META[k],k==='plume')}
    S.flame.value=pack(PACK1,[await EF],1,false).texture;S.ready=true})().catch(e=>console.error('smoke sheets',e));
  return S}
