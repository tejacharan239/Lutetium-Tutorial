// Small tiling 3D texture (GPU generated once) + blue noise.
//  r: Perlin-Worley   g: billowy Worley fbm (4,8,16)   b: fine Worley fbm (8,16,32)   a: smooth Perlin
import * as THREE from 'three';
import {fsPass} from './util.js';
const FRAG=/*glsl*/`
uniform float uZ;in vec2 v;out vec4 o;
uvec3 pcg(uvec3 p){p=p*1664525u+1013904223u;p.x+=p.y*p.z;p.y+=p.z*p.x;p.z+=p.x*p.y;p^=p>>16u;p.x+=p.y*p.z;p.y+=p.z*p.x;p.z+=p.x*p.y;return p;}
vec3 h(ivec3 c,int f){c=((c%f)+f)%f;return vec3(pcg(uvec3(c)+uint(f)*71u)>>8u)/16777215.;}
float worley(vec3 p,int f){p*=float(f);ivec3 i=ivec3(floor(p));vec3 q=fract(p);float m=9.;
 for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec3 c=ivec3(x,y,z);vec3 d=vec3(c)+h(i+c,f)-q;m=min(m,dot(d,d));}
 return clamp(1.-sqrt(m),0.,1.);}
float g(ivec3 c,vec3 d,int f){return dot(h(c,f)*2.-1.,d);}
float perlin(vec3 p,int f){p*=float(f);ivec3 i=ivec3(floor(p));vec3 q=fract(p),u=q*q*q*(q*(q*6.-15.)+10.);ivec2 e=ivec2(0,1);
 return mix(mix(mix(g(i,q,f),g(i+e.yxx,q-vec3(1,0,0),f),u.x),mix(g(i+e.xyx,q-vec3(0,1,0),f),g(i+e.yyx,q-vec3(1,1,0),f),u.x),u.y),
  mix(mix(g(i+e.xxy,q-vec3(0,0,1),f),g(i+e.yxy,q-vec3(1,0,1),f),u.x),mix(g(i+e.xyy,q-vec3(0,1,1),f),g(i+e.yyy,q-vec3(1),f),u.x),u.y),u.z);}
void main(){vec3 p=vec3(v,uZ);
 float w4=worley(p,4),w8=worley(p,8),w16=worley(p,16),w32=worley(p,32);
 float pf=perlin(p,4)*.55+perlin(p,8)*.3+perlin(p,16)*.15;pf=clamp(pf*.95+.5,0.,1.);
 float wf=w4*.6+w8*.27+w16*.13,wd=w8*.58+w16*.28+w32*.14;
 float pw=clamp((pf-(1.-wf)*.55)/(1.-(1.-wf)*.55),0.,1.);
 o=vec4(pw,wf,wd,clamp(perlin(p,3)*.9+.5,0.,1.));}`;
export function makeNoise3D(renderer,N){
  const rt=new THREE.WebGL3DRenderTarget(N,N,N,{depthBuffer:false});const t=rt.texture;
  t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=false;t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;
  const u={uZ:{value:0}},p=fsPass(FRAG,u);
  for(let z=0;z<N;z++){u.uZ.value=(z+.5)/N;p.render(renderer,rt,z)}
  renderer.setRenderTarget(null);
  const gl=renderer.getContext(),tex=renderer.properties.get(t).__webglTexture;
  renderer.state.bindTexture(gl.TEXTURE_3D,tex);gl.generateMipmap(gl.TEXTURE_3D);renderer.state.unbindTexture();
  p.dispose();return t}
// Void-and-cluster style blue noise, 64x64.
export function makeBlueNoise(){
  const N=64,n=N*N,R=5,E=new Float32Array(n),rank=new Uint8Array(n*4),used=new Uint8Array(n);let seed=12345;const rnd=()=>(seed=Math.imul(seed^seed>>>15,2246822519)+3266489917|0,(seed>>>0)/4294967296);
  const K=[];for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++)K.push(x,y,Math.exp(-(x*x+y*y)/(2*1.9*1.9)));
  for(let i=0;i<n;i++)E[i]=rnd()*1e-3;
  for(let k=0;k<n;k++){let b=0,m=1e9;for(let i=0;i<n;i++)if(!used[i]&&E[i]<m){m=E[i];b=i}
    used[b]=1;rank[b*4]=k*256/n;const X=b%N,Y=b/N|0;for(let j=0;j<K.length;j+=3)E[((Y+K[j+1]+N)%N)*N+(X+K[j]+N)%N]+=K[j+2]}
  for(let i=0;i<n;i++)rank[i*4+3]=255;
  const t=new THREE.DataTexture(rank,N,N);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.needsUpdate=true;return t}
