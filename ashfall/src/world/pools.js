// One InstancedMesh per prop part for everything around the player. Tiles keep plain arrays in map coordinates; every few frames the GPU buffers
// are refilled with what is in the view cone and close enough, choosing the level of detail per instance.
import * as THREE from 'three';
import {cluster,onCascade,parts} from './lod.js';
// [near geometry until, far geometry until] in metres at `high`; hi = close-up geometry until. Third: cull by view cone.
export const RANGE={oak:[120,620],fir:[120,620],bush:[0,420],bale:[0,900],box:[0,9000],cyl:[0,9000],cone:[0,9000],fine:[0,1500],cable:[0,1300],ship:[0,9000],tankcyl:[0,7000],tail:[0,3000],barge:[0,2600],fieldgrass:[0,5000],traincar:[330,3600],
  sedan:[230,1500],suv:[230,1500],van:[230,1500],bus:[260,1700],truck:[260,1700],tank:[260,1100],lamp:[260,1150],signal:[200,620],jersey:[0,620],shelter:[180,600],container:[260,1500],boat:[260,1900],
  rubbleA:[230,1300],rubbleB:[170,560],crater:[0,700],treeA:[200,1400],treeB:[150,850],scorch:[0,800],glow:[0,1100],panel:[0,1500]};
const SHADOW=[1500,1900,2700,2700]; // m: props further out than this (plus a tile) never cast
// Detailed versions of these stand within the reach of the second shadow map; the third, with texels of 1.5 m, would not show them.
const WIDE=new Set(['box','cyl','cone','ship','tankcyl','barge','tail']);
// The nearest shadow map holds casters up to about 500 m from the camera, the second up to 1900 m (see the cascades in buildings/lighting.js); plus the half diagonal of a tile.
const REACH=[800,2180];
export class Pools{
  constructor(ctx,kits,mats){this.ctx=ctx;const d=ctx.q.detail;this.k=[.62,.82,1,1.2][d];this.kn=[.55,.8,1,1.3][d];this.hi=[0,45,75,110][d];this.list=[];this.byType=new Map();this.root=new THREE.Group();this.root.name='world-props';ctx.scene.add(this.root);this.sets=[];this.F=new THREE.Vector3(9,9,9);this.C=new THREE.Vector3(1e9,0,0);this.lead=new THREE.Vector3()/* m flown before the next refill is due, about half way: detail is chosen for there */;this.age=99;this.dirty=true;
    for(const type in kits)for(const k of kits[type]){if(k.lod==='hi'&&!this.hi)continue;const p={sm:null,sa:null,type,lod:k.lod,geo:k.geo,mat:mats[k.mat],n0:0,n1:0,ns:0,live:0,ncast:0,cap:0,n:0,mesh:null,shadow:!!k.shadow&&!(d===0&&['fine','lamp','signal','shelter','treeB'].includes(type)),recv:!['scorch','glow','cable'].includes(k.mat),decal:k.mat==='scorch'?1:k.mat==='glow'?2:0,coarse:null};if(!p.mat)throw Error('no material '+k.mat);this.list.push(p);const Y=this.byType.get(type)||this.byType.set(type,[]).get(type);Y.push(p);if(p.lod==='mini')Y.mini=true;if(p.lod==='hi')Y.hi=true;
        if(p.shadow&&k.mat!=='leaf')this.coarse(p);this.grow(p,{box:3000,fine:1200,cable:400,cyl:200,treeA:300,oak:600,fir:400,treeB:200,sedan:200,suv:120,glow:200,scorch:200,rubbleB:200,lamp:150}[type]||40)}}
  /** Shorter index lists for the shadow maps, whose texels are 10 and 40 cm wide. */
  coarse(p){const g=p.geo,P=g.attributes.position.array,I=g.index?Array.from(g.index.array):Array.from({length:P.length/3},(_,i)=>i);if(I.length<600)return;p.coarse=parts(g,I,cluster(P,I,.13),cluster(P,I,.4));g.setDrawRange(0,I.length)}
  mesh(p){const m=p.mesh=new THREE.InstancedMesh(p.geo,p.mat,1);m.frustumCulled=false;m.matrixAutoUpdate=false;m.castShadow=p.shadow;m.receiveShadow=p.recv;m.count=0;m.visible=false;if(p.decal)m.renderOrder=p.decal;
    m.onBeforeShadow=()=>{m.count=p.ncast;if(p.coarse){const r=p.coarse[this.cascade?2:1];p.geo.setDrawRange(r[0],r[1])}};
    m.onAfterShadow=()=>{m.count=p.live;if(p.coarse)p.geo.setDrawRange(p.coarse[0][0],p.coarse[0][1])};m.matrixWorldNeedsUpdate=true;if(p.shadow&&p.mat.alphaTest>0)m.customDepthMaterial=this.cutout(p);this.root.add(m)}
  /** Shadow of leaves. Also hangs, unseen, on a mesh of its own: the loading screen compiles the materials of all meshes, and this one is not needed before the sun is out. */
  cutout(p){if(this.leafDepth)return this.leafDepth;const d=this.leafDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:p.mat.map,alphaTest:p.mat.alphaTest,side:THREE.DoubleSide}),w=new THREE.InstancedMesh(p.geo,d,1);w.visible=false;w.name='leaf-depth';this.root.add(w);return d}
  /** Who casts into shadow map i, and how many. */
  casters(i){this.cascade=i;const last=i===this.ctx.buildings.cascades.length-1,skip=last&&i>0&&this.ctx.q.detail>0;for(const p of this.list)if(p.shadow){p.ncast=skip&&!WIDE.has(p.type)?0:Math.min(p.live,i===0?p.n0:last?p.ns:p.n1);p.mesh.castShadow=p.ncast>0}}
  attrs(p){const M=p.mesh.instanceMatrix=new THREE.InstancedBufferAttribute(new Float32Array(p.cap*16),16),A=new THREE.InstancedBufferAttribute(new Float32Array(p.cap*4),4);M.setUsage(THREE.DynamicDrawUsage);A.setUsage(THREE.DynamicDrawUsage);p.geo.setAttribute('aInst',A)}
  grow(p,n){p.cap=Math.ceil(n*1.6/64)*64;if(p.mesh){p.geo.dispose();p.mesh.dispose()}else this.mesh(p);this.attrs(p);this.stage(p,p.cap)}
  // a set = one tile's instances {X,Z (centre), props: Map type->{m,c}}
  add(s){if(!s.L){s.L=[];for(const[type,e]of s.props){const P=this.byType.get(type);if(!P||!e.m.length)continue;const rg=RANGE[type]||[0,1000],lim=type==='box'||type==='cyl'||type==='cone'||type==='ship'?rg[1]:rg[1]*this.k;s.L.push({P,m:e.m,c:e.c,n:e.m.length/16,lim,near:rg[0]*this.kn,solid:lim>6500,ship:type==='ship'})}}
    s.d=1e9;this.sets.push(s);this.dirty=true}
  remove(s){const i=this.sets.indexOf(s);if(i>=0){this.sets.splice(i,1);this.dirty=true}}
  stage(p,n){const m=new Float32Array(n*16),a=new Float32Array(n*4);if(p.sm){m.set(p.sm.subarray(0,Math.min(p.n*16,p.sm.length)));a.set(p.sa.subarray(0,Math.min(p.n*4,p.sa.length)))}p.sm=m;p.sa=a;p.sc=n}
  // Refills run in slices: tiles are collected into staging arrays, then handed over type by type.
  update(force,ms=1){if(!this.hooked)this.hooked=onCascade(this.ctx,i=>this.casters(i));if(!this.job){if(!this.due(force))return;this.job=this.fill()}const t=performance.now();let r;do r=this.job.next();while(!r.done&&(force||r.value!==1&&performance.now()-t<ms));if(r.done)this.job=null}
  due(force){if(this.was!==!!this.ctx.cut.crowd){this.was=!!this.ctx.cut.crowd;this.dirty=true}const cam=this.ctx.camera,e=cam.matrixWorld.elements,o=this.ctx.origin,X=e[12]+o.x,Y=e[13],Z=e[14]+o.z,fx=-e[8],fy=-e[9],fz=-e[10];this.age++;
    const x=X-this.C.x,y=Y-this.C.y,z=Z-this.C.z,moved=Math.sqrt(x*x+y*y+z*z),turn=1-(fx*this.F.x+fy*this.F.y+fz*this.F.z);
    // the cone below is 15 degrees wider than the picture: a turn of 4 degrees may wait for the next refill
    if(!force&&!(this.dirty&&this.age>10)&&!(this.age>4&&(moved>26||turn>.0025))&&!(turn>.02||moved>60))return false;{const k=!force&&moved<200&&moved>1?Math.min(18,moved)/moved:0;this.lead.set(x*k,y*k,z*k)}this.age=0;this.dirty=false;this.C.set(X,Y,Z);this.F.set(fx,fy,fz);return true}
  // near tiles first: the shadow passes draw only the first n0, n1 or ns instances. Insertion sort, the order hardly changes between two refills.
  order(X,Z){const S=this.sets;for(const s of S){const x=s.X-X,z=s.Z-Z;s.d=Math.sqrt(x*x+z*z)}for(let i=1;i<S.length;i++){const s=S[i];let j=i-1;for(;j>=0&&S[j].d>s.d;j--)S[j+1]=S[j];S[j+1]=s}}
  *fill(){const cam=this.ctx.camera,{x:X,y:Y,z:Z}=this.C,{x:fx,y:fy,z:fz}=this.F,{x:lx,y:ly,z:lz}=this.lead,list=this.list;let work=0;const th=Math.tan(cam.fov*Math.PI/360),half=Math.atan(th*Math.sqrt(1+cam.aspect*cam.aspect))+.26,ch=Math.cos(half),sh=Math.sin(half);for(const p of list){p.n=0;p.c0=p.c1=p.c2=-1}const low=!this.ctx.q.detail,far0=low?500:1400,thin=low?.0055:.0021,few=this.ctx.cut.crowd?.62:1,mini=low?300:650*this.kn*few,hi=this.hi*few,cast=SHADOW[this.ctx.q.detail]+330;let cut=0;
    this.order(X,Z);const S=this.sets.slice();
    for(let si=0;si<S.length;si++){const s=S[si];if(work>500){work=0;yield 0}const dx=s.X-X,dz=s.Z-Z,dy=-Y,d=Math.sqrt(dx*dx+dz*dz+dy*dy),R=330;
      if(cut<1&&s.d>REACH[0]){cut=1;for(const p of list)p.c0=p.n}if(cut<2&&s.d>REACH[1]){cut=2;for(const p of list)p.c1=p.n}if(cut<3&&s.d>cast){cut=3;for(const p of list)p.c2=p.n}
      const along=dx*fx+dy*fy+dz*fz,perp=Math.sqrt(Math.max(0,d*d-along*along)),vis=d<R+60||along*sh+R>perp*ch&&along>-R; // tile sphere against the view cone
      const T=s.L;for(let q=0;q<T.length;q++){const e=T[q],solid=e.solid,lim=solid?e.lim:e.lim*few;if(d>lim+R||!vis&&!(solid&&d<900))continue;const L=e.P,m=e.m,c=e.c,n=e.n,nr=e.near*few;work+=n; // big structure keeps casting shadows from behind
        for(let i=0;i<n;i++){const q=i*16,ax=m[q+12]-X,ay=m[q+13]-Y,az=m[q+14]-Z,D=Math.sqrt(ax*ax+ay*ay+az*az);if(D>lim)continue;
          if(!solid){const f=ax*fx+ay*fy+az*fz;if(D>46&&(f<0||Math.sqrt(Math.max(0,D*D-f*f))*ch-f*sh>14))continue}
          else if(D>far0){const sz=Math.max(Math.abs(m[q])+Math.abs(m[q+1])+Math.abs(m[q+2]),Math.abs(m[q+4])+Math.abs(m[q+5])+Math.abs(m[q+6]),Math.abs(m[q+8])+Math.abs(m[q+9])+Math.abs(m[q+10]));if(!e.ship&&sz<D*thin)continue;const f=ax*fx+ay*fy+az*fz;if(Math.sqrt(Math.max(0,D*D-f*f))*ch-f*sh>sz)continue}
          let E=D;if(D<nr+30){const x=ax-lx,y=ay-ly,z=az-lz;E=Math.sqrt(x*x+y*y+z*z)}const lod=E<hi?'hi':E<nr?'near':D>mini&&L.mini?'mini':'far';for(let z=0;z<L.length;z++){const p=L[z];if(p.lod!=='all'&&p.lod!==lod&&!(lod==='hi'&&p.lod==='near'&&!L.hi))continue;if(p.n>=p.sc)this.stage(p,p.n*2);const a=p.sm,b=p.n*16;for(let j=0;j<16;j++)a[b+j]=m[q+j];const I=p.sa,w=p.n*4,v=i*4;I[w]=c[v];I[w+1]=c[v+1];I[w+2]=c[v+2];I[w+3]=c[v+3];p.n++}}}}
    // Hand over: staging and live arrays change places. All versions of one type together, at most about 200 KB of instances a frame.
    yield 1;let sent=0;for(let i=0;i<list.length;i++){const p=list[i],n=p.n;if(i&&list[i-1].type!==p.type&&sent>2400){sent=0;yield 1}sent+=n;const g=p.geo;
      if(p.sc!==p.cap){const m=p.sm,a=p.sa,c=p.sc;p.geo.dispose();p.mesh.dispose();p.cap=c;p.sm=p.sa=null;this.attrs(p);p.mesh.instanceMatrix.array.set(m);g.attributes.aInst.array.set(a);p.sm=m;p.sa=a}
      else if(n){const M=p.mesh.instanceMatrix,A=g.attributes.aInst,m=M.array,a=A.array;M.array=p.sm;A.array=p.sa;p.sm=m;p.sa=a}
      p.mesh.count=p.live=n;p.n0=p.c0<0?n:p.c0;p.n1=p.c1<0?n:p.c1;p.ns=p.c2<0?n:p.c2;p.mesh.visible=n>0;if(n){const M=p.mesh.instanceMatrix,A=g.attributes.aInst;M.clearUpdateRanges();M.addUpdateRange(0,n*16);M.needsUpdate=true;A.clearUpdateRanges();A.addUpdateRange(0,n*4);A.needsUpdate=true}}}
}
export const packBag=bag=>{const o=new Map();for(const[t,e]of bag.t)o.set(t,{m:new Float32Array(e.m),c:new Float32Array(e.c)});return o};
