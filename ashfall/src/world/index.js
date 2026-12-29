// World module: streams chunks of the pure layout (layout.js) into meshes, instance pools, colliders and fires.
import * as THREE from 'three';
import {rng,hash,clamp} from '../core/rng.js';
import {Layout,course,project,curvature,crossS,jAt,districtAt,DISTRICTS,L} from './layout.js';
import {buildKits} from './kit.js';
import {buildMaterials} from './mats.js';
import {Surf,surfMesh,groundBlock} from './ground.js';
import {Pools} from './pools.js';

const WRAP=6400;
export function createWorld(ctx){
  const{scene}=ctx,q=ctx.q,chunks=new Map();let layout=new Layout(0),cur=null,sInit=0;
  const mats=buildMaterials(ctx),pools=new Pools(scene,buildKits(),mats,{near:q.detail>1?2:1});
  // city floor to the horizon, under everything
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(26000,26000).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x2a2723,roughness:1}));floor.position.y=-7;scene.add(floor);
  const far=farField(scene,mats.sky);
  const W={chunks,obstacles:[],originS:0,chunkLength:L,ceiling:420,halfWidth:55,materials:mats,stats:{chunkMs:0,maxChunkMs:0,n:0},
    course,curvature,project:(x,z,o)=>project(x,z-W.originS,o),
    halfWidthAt:s=>{const b=layout.block(blockAt(s));return b.hw},
    district(s){const d=districtAt(s);return{type:d.type,name:DISTRICTS[d.type].name,s0:Math.max(0,d.s0),s1:d.s1}},
    sToZ:s=>-(s-W.originS),zToS:z=>W.originS-z,
    shift(d){W.originS+=d;for(const c of chunks.values())c.group.position.z=W.sToZ(c.s0);place()},
    reset(s){for(const c of[...chunks.values()])drop(c);W.originS=s;layout=new Layout(s);cur=null;sInit=s;stream(s,true)},
    update(){stream(W.zToS(ctx.jet?.state.position.z??0),false);const p=ctx.jet?.state.position;if(p)floor.position.set(p.x,-7,p.z)},
    dispose(){for(const c of[...chunks.values()])drop(c)}};
  const blockAt=s=>{let j=jAt(s);while(crossS(j)>s)j--;while(crossS(j+1)<=s)j++;return j};
  function place(){pools.place(W.sToZ,L);far.mesh.position.z=W.sToZ(far.anchor*L)}
  function stream(s,all){const i=Math.floor(s/L),a=Math.floor((s-400)/L),b=Math.floor((s+q.viewDist)/L);let dirty=i!==cur;
    for(const[k,c]of chunks)if(k<a||k>b){drop(c);dirty=true}
    for(let k=a,n=0;k<=b;k++)if(!chunks.has(k)){if(!all&&n>=1)break;add(k);n++;dirty=true}
    if(!dirty&&!all){const j=jAt((b+1)*L)+3;for(let k=jAt(b*L);k<=j;k++)if(!layout.blocks.get(k)?.prep){prep(layout.block(k));break}} // plan ahead, one block a frame
    if(dirty){cur=i;pools.mark();far.fill(i,q.viewDist);if(all)pools.flush(1e9,chunks,cur,L);place()}
    if(pools.queue.length){pools.flush(8,chunks,cur,L);place()}}
  // Everything heavy about a block (ground mesh data, instance arrays) in the local space of the chunk that will own it.
  // Done ahead of time, one block a frame, so adding a chunk only concatenates arrays.
  function prep(b){if(b.prep)return b.prep;const s0=Math.floor(b.c0/L)*L,wrap=-(((s0%WRAP)+WRAP)%WRAP),land=new Surf(),water=new Surf(),props=new Map();groundBlock(b,-s0,land,water);
    for(const[t,e]of b.out.bag.t){const m=new Float32Array(e.m.length);for(let k=0;k<m.length;k++)m[k]=k%16===14?e.m[k]+s0:e.m[k];props.set(t,{m,c:new Float32Array(e.c)})}b.out.bag=null;
    return b.prep={land:land.pack(wrap),water:water.pack(wrap),props}}
  function drop(c){ctx.events.emit('chunk:remove',c);scene.remove(c.group);for(const m of c.own)m.geometry.dispose();chunks.delete(c.id);W.obstacles=W.obstacles.filter(o=>o.chunk!==c)}
  function add(i){const t0=performance.now(),s0=i*L,s1=s0+L,g=new THREE.Group(),c={id:i,s0,s1,group:g,buildings:[],colliders:[],obstacles:[],fires:[],props:new Map(),own:[]};g.name='chunk'+i;g.position.z=W.sToZ(s0);
    const inside=z=>-z>=s0&&-z<s1,own=[],map=new Map();
    for(let j=jAt(s0)-3,j1=jAt(s1)+3;j<=j1;j++){const b=layout.block(j);
      for(const e of b.buildings)if(inside(e.z)){const o={...e,z:e.z+s0};map.set(e,o);c.buildings.push(o)}
      for(const k of b.out.colliders){if(k.own){const o=map.get(k.own);if(o){const{own,...r}=k;r.z+=s0;if(r.ref===k.own)r.ref=o;c.colliders.push(r)}}else if(inside(k.z))c.colliders.push({...k,z:k.z+s0})}
      for(const f of b.out.fires)if(inside(f.z))c.fires.push({...f,z:f.z+s0});
      for(const o of b.obstacles||[])if(o.s>=s0&&o.s<s1){o.chunk=c;c.obstacles.push(o);W.obstacles.push(o)}
      if(b.c0>=s0&&b.c0<s1)own.push(prep(b))}
    for(const p of own)for(const[t,e]of p.props){const l=c.props.get(t);if(l){const m=new Float32Array(l.m.length+e.m.length),k=new Float32Array(l.c.length+e.c.length);m.set(l.m);m.set(e.m,l.m.length);k.set(l.c);k.set(e.c,l.c.length);c.props.set(t,{m,c:k})}else c.props.set(t,e)}
    for(const m of[surfMesh(own.map(p=>p.land),mats.ground),surfMesh(own.map(p=>p.water),mats.water)])if(m){c.own.push(m);g.add(m)}
    W.obstacles.sort((a,b)=>a.s-b.s);chunks.set(i,c);scene.add(g);
    const ms=performance.now()-t0,S=W.stats;S.n++;S.chunkMs+=(ms-S.chunkMs)/S.n;S.maxChunkMs=Math.max(S.maxChunkMs,ms);ctx.events.emit('chunk:add',c)}
  return W}

// Skyline to the horizon on all sides: a wrapped grid of boxes, re-placed when the player changes chunk. One draw call.
function farField(scene,mat){const CX=230,NX=46,NZ=64,PER=NZ*CX,cells=[],r=rng(hash(77,1));
  for(let a=0;a<NX;a++)for(let b=0;b<NZ;b++){const x=(a-NX/2+.5+r.range(-.35,.35))*CX,z=(b+r.range(-.35,.35))*CX,cl=Math.max(0,Math.sin(x*.0011+1)*Math.sin(z*Math.PI*2/PER*3+x*.0006)),d=Math.min(1,Math.abs(x)/5000);
    let h=16+34*r()+cl*cl*(120+260*Math.pow(r(),2.2))*(1-.45*d);if(r.chance(.02))h+=120;cells.push({x,z,w:r.range(55,150),d:r.range(55,150),h,y:r.range(-.3,.3),q:r.range(.6,1.15),e:r()})}
  const geo=new THREE.BoxGeometry(),mesh=new THREE.InstancedMesh(geo,mat,cells.length),A=new THREE.InstancedBufferAttribute(new Float32Array(cells.length*4),4);geo.setAttribute('aInst',A);mesh.frustumCulled=false;scene.add(mesh);const m=mesh.instanceMatrix.array;
  const F={mesh,anchor:0,fill(i,view){F.anchor=i;const s0=i*L;let n=0;for(const c of cells){let dz=((c.z-s0)%PER+PER)%PER;if(dz>9700)dz-=PER; // distance ahead of the player's chunk
        const near=Math.abs(c.x)<1420;let k=1;if(near){if(dz>-700&&dz<view+260)continue;k=dz>0?clamp((dz-view-200)/500,.25,1):1}
        const C=Math.cos(c.y),S=Math.sin(c.y),h=c.h*k,o=n*16;m[o]=C*c.w;m[o+1]=0;m[o+2]=-S*c.w;m[o+3]=0;m[o+4]=0;m[o+5]=h;m[o+6]=0;m[o+7]=0;m[o+8]=S*c.d;m[o+9]=0;m[o+10]=C*c.d;m[o+11]=0;m[o+12]=c.x;m[o+13]=h/2-7;m[o+14]=-dz;m[o+15]=1;
        A.array[n*4]=.17*c.q;A.array[n*4+1]=.155*c.q;A.array[n*4+2]=.145*c.q;A.array[n*4+3]=c.e;n++}
      mesh.count=n;mesh.instanceMatrix.needsUpdate=true;A.needsUpdate=true}};return F}
