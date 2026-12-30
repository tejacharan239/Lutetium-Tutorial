// One InstancedMesh per prop part for everything around the player. Tiles keep plain arrays in map coordinates; every few frames the GPU buffers
// are refilled with what is in the view cone and close enough, choosing the level of detail per instance.
import * as THREE from 'three';
// [near geometry until, far geometry until] in metres at `high`; hi = close-up geometry until. Third: cull by view cone.
export const RANGE={oak:[120,620],fir:[120,620],bush:[0,420],bale:[0,900],box:[0,9000],cyl:[0,9000],cone:[0,9000],fine:[0,1500],cable:[0,1300],ship:[0,9000],tankcyl:[0,7000],tail:[0,3000],barge:[0,2600],fieldgrass:[0,5000],traincar:[330,3600],
  sedan:[230,1500],suv:[230,1500],van:[230,1500],bus:[260,1700],truck:[260,1700],tank:[260,1100],lamp:[260,1150],signal:[200,620],jersey:[0,620],shelter:[180,600],container:[260,1500],boat:[260,1900],
  rubbleA:[230,1300],rubbleB:[170,560],crater:[0,700],treeA:[200,1400],treeB:[150,850],scorch:[0,800],glow:[0,1100],panel:[0,1500]};
const SHADOW=[1500,1900,2700,2700]; // m: props further out than this (plus a tile) never cast
export class Pools{
  constructor(ctx,kits,mats){this.ctx=ctx;const d=ctx.q.detail;this.k=[.62,.82,1,1.2][d];this.kn=[.55,.8,1,1.3][d];this.hi=[0,45,75,110][d];this.list=[];this.byType=new Map();this.root=new THREE.Group();this.root.name='world-props';ctx.scene.add(this.root);this.sets=[];this.F=new THREE.Vector3(9,9,9);this.C=new THREE.Vector3(1e9,0,0);this.age=99;this.dirty=true;
    for(const type in kits)for(const k of kits[type]){if(k.lod==='hi'&&!this.hi)continue;const p={sm:null,sa:null,type,lod:k.lod,geo:k.geo,mat:mats[k.mat],cap:0,n:0,mesh:null,shadow:!!k.shadow&&!(d===0&&['fine','lamp','signal','shelter','treeB'].includes(type)),recv:!['scorch','glow','cable'].includes(k.mat),decal:k.mat==='scorch'?1:k.mat==='glow'?2:0};if(!p.mat)throw Error('no material '+k.mat);this.list.push(p);const Y=this.byType.get(type)||this.byType.set(type,[]).get(type);Y.push(p);if(p.lod==='mini')Y.mini=true;this.stage(p,256);this.grow(p,{box:3000,fine:1200,cable:400,cyl:200,treeA:300,oak:600,fir:400,treeB:200,sedan:200,suv:120,glow:200,scorch:200,rubbleB:200,lamp:150}[type]||40)}}
  grow(p,n){const cap=Math.ceil(n*1.6/64)*64;if(p.mesh){p.geo.dispose();p.mesh.dispose();p.mesh.instanceMatrix=new THREE.InstancedBufferAttribute(new Float32Array(cap*16),16)}
    else{p.mesh=new THREE.InstancedMesh(p.geo,p.mat,cap);p.mesh.frustumCulled=false;p.mesh.onBeforeShadow=function(){this.userData.n=this.count;this.count=this.userData.ns??this.count};p.mesh.onAfterShadow=function(){this.count=this.userData.n};p.mesh.castShadow=p.shadow;p.mesh.receiveShadow=p.recv;p.mesh.count=0;p.mesh.visible=false;if(p.decal)p.mesh.renderOrder=p.decal;this.root.add(p.mesh)}
    p.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);p.geo.setAttribute('aInst',a);p.cap=cap}
  // a set = one tile's instances {X,Z (centre), props: Map type->{m,c}}
  add(s){this.sets.push(s);this.dirty=true}
  remove(s){const i=this.sets.indexOf(s);if(i>=0){this.sets.splice(i,1);this.dirty=true}}
  stage(p,n){const m=new Float32Array(n*16),a=new Float32Array(n*4);if(p.sm){m.set(p.sm);a.set(p.sa)}p.sm=m;p.sa=a;p.sc=n}
  // Refills run in slices: tiles are collected into staging arrays and swapped in together at the end.
  update(force,ms=1){if(!this.job){if(!this.due(force))return;this.job=this.fill()}const t=performance.now();let r;do r=this.job.next();while(!r.done&&(force||performance.now()-t<ms));if(r.done)this.job=null}
  due(force){const cam=this.ctx.camera,e=cam.matrixWorld.elements,o=this.ctx.origin,X=e[12]+o.x,Y=e[13],Z=e[14]+o.z,fx=-e[8],fy=-e[9],fz=-e[10];this.age++;
    const moved=Math.hypot(X-this.C.x,Y-this.C.y,Z-this.C.z),turn=1-(fx*this.F.x+fy*this.F.y+fz*this.F.z);
    if(!force&&!(this.dirty&&this.age>2)&&!(this.age>2&&(moved>18||turn>.0012))&&!(turn>.02||moved>60))return false;this.age=0;this.dirty=false;this.C.set(X,Y,Z);this.F.set(fx,fy,fz);return true}
  *fill(){const cam=this.ctx.camera,{x:X,y:Y,z:Z}=this.C,{x:fx,y:fy,z:fz}=this.F;let work=0;const th=Math.tan(cam.fov*Math.PI/360),half=Math.atan(th*Math.hypot(1,cam.aspect))+.26,ch=Math.cos(half),sh=Math.sin(half);for(const p of this.list){p.n=0;p.ns=-1}let cut=false;const near=n=>n*this.kn,k=this.k,low=!this.ctx.q.detail,far0=low?500:1400,thin=low?.0055:.0021;
    // near tiles first: the shadow passes draw only the first `ns` instances
    for(const s of this.sets.slice().sort((a,b)=>Math.hypot(a.X-X,a.Z-Z)-Math.hypot(b.X-X,b.Z-Z))){if(work>500){work=0;yield}const dx=s.X-X,dz=s.Z-Z,dy=-Y,d=Math.hypot(dx,dz,dy),R=330;if(!cut&&Math.hypot(dx,dz)>SHADOW[this.ctx.q.detail]+R){cut=true;for(const p of this.list)p.ns=p.n} // tile sphere against the view cone
      const along=dx*fx+dy*fy+dz*fz,perp=Math.sqrt(Math.max(0,d*d-along*along)),vis=d<R+60||along*sh+R>perp*ch&&along>-R;
      for(const[type,e]of s.props){const rg=RANGE[type]||[0,1000],lim=type==='box'||type==='cyl'||type==='cone'||type==='ship'?rg[1]:rg[1]*k;if(d>lim+R)continue;const solid=lim>6500; // big structure keeps casting shadows from behind
        if(!vis&&!(solid&&d<900))continue;const L=this.byType.get(type);if(!L)continue;const m=e.m,c=e.c,n=m.length/16,nr=near(rg[0]);work+=n;
        for(let i=0;i<n;i++){const q=i*16,ax=m[q+12]-X,ay=m[q+13]-Y,az=m[q+14]-Z,D=Math.sqrt(ax*ax+ay*ay+az*az);if(D>lim)continue;
          if(!solid){const f=ax*fx+ay*fy+az*fz;if(D>46&&(f<0||Math.sqrt(Math.max(0,D*D-f*f))*ch-f*sh>14))continue}
          else if(D>far0){const sz=Math.max(Math.abs(m[q])+Math.abs(m[q+1])+Math.abs(m[q+2]),Math.abs(m[q+4])+Math.abs(m[q+5])+Math.abs(m[q+6]),Math.abs(m[q+8])+Math.abs(m[q+9])+Math.abs(m[q+10]));if(type!=='ship'&&sz<D*thin)continue;const f=ax*fx+ay*fy+az*fz;if(Math.sqrt(Math.max(0,D*D-f*f))*ch-f*sh>sz)continue}
          const lod=D<this.hi?'hi':D<nr?'near':D>(low?300:650*this.kn)&&L.mini?'mini':'far';for(const p of L){if(p.lod!=='all'&&p.lod!==lod&&!(lod==='hi'&&p.lod==='near'&&!L.some(z=>z.lod==='hi')))continue;if(p.n>=p.sc)this.stage(p,p.n*2);const a=p.sm,b=p.n*16;for(let j=0;j<16;j++)a[b+j]=m[q+j];const I=p.sa,w=p.n*4,v=i*4;I[w]=c[v];I[w+1]=c[v+1];I[w+2]=c[v+2];I[w+3]=c[v+3];p.n++}}}}
    yield;for(const p of this.list){if(p.n>p.cap)this.grow(p,p.n);const M=p.mesh.instanceMatrix,A=p.geo.attributes.aInst;p.mesh.count=p.n;p.mesh.userData.ns=p.ns<0?p.n:p.ns;p.mesh.visible=p.n>0;if(p.n){M.array.set(p.sm.subarray(0,p.n*16));A.array.set(p.sa.subarray(0,p.n*4));M.clearUpdateRanges();M.addUpdateRange(0,p.n*16);M.needsUpdate=true;A.clearUpdateRanges();A.addUpdateRange(0,p.n*4);A.needsUpdate=true}}}
}
export const packBag=bag=>{const o=new Map();for(const[t,e]of bag.t)o.set(t,{m:new Float32Array(e.m),c:new Float32Array(e.c)});return o};
