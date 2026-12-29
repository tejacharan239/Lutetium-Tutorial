// Small things are not drawn beyond this many chunks.
const REACH={jersey:6,scorch:8,signal:8,shelter:6,rubbleB:6,crater:7,treeB:9,treeA:10,lamp:9,sedan:9,suv:9,van:9,panel:10};
// One InstancedMesh per prop part for the whole visible world. Chunks keep plain arrays; the GPU buffers are refilled when the player
// enters another chunk (a few pools per frame), which also switches the near/far geometry.
import * as THREE from 'three';
export class Pools{
  constructor(scene,kits,mats,opt){this.opt=opt;this.list=[];this.root=new THREE.Group();this.root.name='world-props';scene.add(this.root);this.queue=[];
    for(const type in kits)for(const k of kits[type]){const geo=k.geo;const p={type,lod:k.lod,geo,mat:mats[k.mat],cap:0,mesh:null,shadow:!!k.shadow,recv:!['scorch','glow','cable'].includes(k.mat),anchor:0,decal:k.mat==='scorch'||k.mat==='glow'};this.list.push(p);this.grow(p,128)}}
  grow(p,n){const cap=Math.ceil(n*1.35/64)*64;if(p.mesh){p.geo.dispose();p.mesh.dispose();p.mesh.instanceMatrix=new THREE.InstancedBufferAttribute(new Float32Array(cap*16),16)}
    else{p.mesh=new THREE.InstancedMesh(p.geo,p.mat,cap);p.mesh.frustumCulled=false;p.mesh.castShadow=p.shadow;p.mesh.receiveShadow=p.recv;p.mesh.count=0;p.mesh.matrixAutoUpdate=true;if(p.decal)p.mesh.renderOrder=p.type==='glow'?2:1;this.root.add(p.mesh)}
    p.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);p.geo.setAttribute('aInst',a);p.cap=cap}
  // chunks: Map id -> chunk with .props (Bag map, chunk-local matrices); cur: player's chunk id
  fill(p,chunks,cur,L){const near=this.opt.near,reach=cur+(REACH[p.type]||99),use=c=>c.id<=reach&&(p.lod==='all'||(c.id>=cur-1&&c.id<=cur+near)===(p.lod==='near'));let n=0;for(const c of chunks.values()){const e=c.props.get(p.type);if(e&&use(c))n+=e.m.length/16}
    if(n>p.cap)this.grow(p,n);const M=p.mesh.instanceMatrix,A=p.geo.attributes.aInst,m=M.array,a=A.array;let o=0;
    for(const c of chunks.values()){const e=c.props.get(p.type);if(!e||!use(c))continue;const k=e.m.length;m.set(e.m,o*16);a.set(e.c,o*4);const dz=-(c.id-cur)*L;for(let i=o*16+14,z=i+k;i<z;i+=16)m[i]+=dz;o+=k/16}
    p.mesh.count=n;p.mesh.visible=n>0;p.anchor=cur;if(n){M.clearUpdateRanges();M.addUpdateRange(0,n*16);M.needsUpdate=true;A.clearUpdateRanges();A.addUpdateRange(0,n*4);A.needsUpdate=true}}
  mark(){this.queue=this.list.slice()}
  flush(max,chunks,cur,L){for(let i=0;i<max&&this.queue.length;i++)this.fill(this.queue.pop(),chunks,cur,L)}
  place(sToZ,L){for(const p of this.list)p.mesh.position.z=sToZ(p.anchor*L)}
}
