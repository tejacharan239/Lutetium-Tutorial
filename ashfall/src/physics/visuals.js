// Draws bodies (one InstancedMesh per shape), streaks and missiles; slices the real aircraft into wreckage.
import * as THREE from 'three';
import {geometries,missileGeometry,NAMES,T,SEG} from './geometry.js';
import {solidMaterial,glassMaterial,streakMaterial} from './materials.js';

const CAP=[140,340,120,150,60,170,170,4,16,16,4,16];
const m4=new THREE.Matrix4(),v3=new THREE.Vector3(),q4=new THREE.Quaternion(),s3=new THREE.Vector3(),ONE=new THREE.Vector3(1,1,1);

export function createVisuals(ctx,bodies){
  const root=new THREE.Group();root.name='physics';ctx.scene.add(root);
  const solid=solidMaterial(),glass=glassMaterial(),geo=geometries();
  const inst=(g,mat,cap,name,shadow)=>{const m=new THREE.InstancedMesh(g,mat,cap);m.name='phys-'+name;m.frustumCulled=false;m.castShadow=shadow;m.receiveShadow=true;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute('aI',a);m.count=0;root.add(m);return m};
  const low=(ctx.q?.detail??1)<1,mesh=geo.map((g,i)=>inst(g,i===T.GLASS1||i===T.GLASS2?glass:solid,CAP[i],NAMES[i],i!==T.GLASS1&&i!==T.GLASS2&&i!==T.LUMP2&&!(low&&i<T.ENGINE)));
  const mis=inst(missileGeometry(),solid,12,'missile',true);
  const cnt=new Int32Array(mesh.length);
  // streaks
  const MAX=1100,res=new THREE.Vector2(1280,720),sg=new THREE.InstancedBufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));sg.setIndex([0,1,2,0,2,3]);
  const sa=n=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(MAX*n),n);a.setUsage(THREE.DynamicDrawUsage);return a};const A=sa(4),B=sa(4),C=sa(3);sg.setAttribute('aA',A);sg.setAttribute('aB',B);sg.setAttribute('aC',C);sg.instanceCount=0;
  const streaks=new THREE.Mesh(sg,streakMaterial(res));streaks.frustumCulled=false;streaks.name='phys-streaks';streaks.renderOrder=5;root.add(streaks);let sn=0;
  function streak(x,y,z,X,Y,Z,w,i,r,g,b){if(sn>=MAX)return;const k=sn*4,c=sn*3;sn++;const a=A.array,d=B.array,e=C.array;a[k]=x;a[k+1]=y;a[k+2]=z;a[k+3]=w;d[k]=X;d[k+1]=Y;d[k+2]=Z;d[k+3]=i;e[c]=r;e[c+1]=g;e[c+2]=b}
  const flush=(at,n)=>{at.clearUpdateRanges();at.addUpdateRange(0,n);at.needsUpdate=true};

  // ---- aircraft wreckage, cut from the jet's own meshes so it matches whatever the jet module draws
  const pieces=[];let sliced=false;
  function slice(){sliced=true;const J=ctx.jet?.object;if(!J)return;J.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(J.matrixWorld).invert(),bb=new THREE.Box3(),src=[],p=new THREE.Vector3(),M=new THREE.Matrix4(),NM=new THREE.Matrix3();
    J.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.geometry?.attributes.position)return;for(let q=o;q&&q!==J;q=q.parent)if(!q.visible)return;const ms=Array.isArray(o.material)?o.material:[o.material];if(ms.some(m=>!m.isMeshStandardMaterial||m.blending!==THREE.NormalBlending))return;src.push(o)});
    if(!src.length)return;for(const o of src){o.geometry.computeBoundingBox();const b=o.geometry.boundingBox.clone().applyMatrix4(M.multiplyMatrices(inv,o.matrixWorld));bb.union(b)}
    const z0=bb.min.z,len=bb.max.z-z0,X=Math.max(bb.max.x,-bb.min.x),h=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5;return s-Math.floor(s)};
    // 0 nose, 1 centre, 2 tail, 3/4 wings, 5/6 fins and tailplanes
    const region=(x,y,z)=>{const j=(h(Math.round(x*2.3),Math.round(z*2.1+y*3))-.5),u=(z-z0)/len+j*.045,a=Math.abs(x)+j*.5;
      if(u>.7&&(a>X*.3||y>1.15+j*.2))return x<0?5:6;if(a>X*.27&&u>.32)return x<0?3:4;return u<.34?0:u<.66?1:2};
    const buckets=new Map();
    for(const o of src){const g=o.geometry,ix=g.index,pa=g.attributes.position,n=Math.min(ix?ix.count:pa.count,g.drawRange.count)/* behind it: coarse copies for the shadow maps */;M.multiplyMatrices(inv,o.matrixWorld);NM.getNormalMatrix(M);const flip=M.determinant()<0,names=Object.keys(g.attributes),groups=g.groups.length&&Array.isArray(o.material)?g.groups:[{start:0,count:n,materialIndex:0}];
      const lx=new Float32Array(pa.count*3);for(let i=0;i<pa.count;i++){p.fromBufferAttribute(pa,i).applyMatrix4(M);lx[i*3]=p.x;lx[i*3+1]=p.y;lx[i*3+2]=p.z}
      for(const gr of groups){const mat=Array.isArray(o.material)?o.material[gr.materialIndex]:o.material;const end=Math.min(n,gr.start+gr.count);
        for(let t=gr.start;t+2<end;t+=3){const a=ix?ix.getX(t):t;let b=ix?ix.getX(t+1):t+1,c=ix?ix.getX(t+2):t+2;if(flip){const q=b;b=c;c=q}
          const r=region((lx[a*3]+lx[b*3]+lx[c*3])/3,(lx[a*3+1]+lx[b*3+1]+lx[c*3+1])/3,(lx[a*3+2]+lx[b*3+2]+lx[c*3+2])/3),k=r+'|'+mat.uuid+'|'+names.join();
          let B2=buckets.get(k);if(!B2)buckets.set(k,B2={r,mat,names,items:g,data:Object.fromEntries(names.map(q=>[q,[]]))});
          for(const i of[a,b,c])for(const q of names){const at=g.attributes[q],D=B2.data[q];if(q==='position')D.push(lx[i*3],lx[i*3+1],lx[i*3+2]);else if(q==='normal'){p.fromBufferAttribute(at,i).applyMatrix3(NM).normalize();D.push(p.x,p.y,p.z)}else for(let e=0;e<at.itemSize;e++)D.push(at.getComponent(i,e))}}}}
    const clones=new Map(),box=new THREE.Box3();
    for(let r=0;r<7;r++){const bs=[...buckets.values()].filter(b=>b.r===r);if(!bs.length)continue;box.makeEmpty();for(const b of bs)for(let i=0;i<b.data.position.length;i+=3)box.expandByPoint(p.set(b.data.position[i],b.data.position[i+1],b.data.position[i+2]));
      const c=box.getCenter(new THREE.Vector3()),half=box.getSize(new THREE.Vector3()).multiplyScalar(.5),grp=new THREE.Group();grp.visible=false;
      for(const b of bs){const g=new THREE.BufferGeometry();for(const q of b.names){const D=b.data[q];if(q==='position')for(let i=0;i<D.length;i+=3){D[i]-=c.x;D[i+1]-=c.y;D[i+2]-=c.z}g.setAttribute(q,new THREE.Float32BufferAttribute(D,b.items.attributes[q].itemSize))}
        let mt=clones.get(b.mat);if(!mt){mt=b.mat.clone();mt.side=THREE.DoubleSide;mt.onBeforeCompile=b.mat.onBeforeCompile;mt.customProgramCacheKey=b.mat.customProgramCacheKey;clones.set(b.mat,mt)}
        const me=new THREE.Mesh(g,mt);me.castShadow=me.receiveShadow=true;grp.add(me)}
      root.add(grp);pieces.push({group:grp,centre:c,half,body:-1,region:r})}
  }

  // Shared with targets.js: upload and show the first n instances (a dot of nothing while shaders warm up).
  function show(m,n){if(!n&&warm){const P=ctx.camera.position;put(m,0,P.x,P.y-5,P.z,0,0,0,1,FZ,FZ,FZ);n=1}m.count=n;m.visible=n>0;if(n){flush(m.instanceMatrix,n*16);flush(m.geometry.attributes.aI,n*4)}}
  let warm=3;const FZ=1e-5;
  function put(m,i,x,y,z,qx,qy,qz,qw,sx,sy,sz){const e=m.instanceMatrix.array,k=i*16,x2=qx+qx,y2=qy+qy,z2=qz+qz,xx=qx*x2,xy=qx*y2,xz=qx*z2,yy=qy*y2,yz=qy*z2,zz=qz*z2,wx=qw*x2,wy=qw*y2,wz=qw*z2;
    e[k]=(1-yy-zz)*sx;e[k+1]=(xy+wz)*sx;e[k+2]=(xz-wy)*sx;e[k+3]=0;e[k+4]=(xy-wz)*sy;e[k+5]=(1-xx-zz)*sy;e[k+6]=(yz+wx)*sy;e[k+7]=0;e[k+8]=(xz+wy)*sz;e[k+9]=(yz-wx)*sz;e[k+10]=(1-xx-yy)*sz;e[k+11]=0;e[k+12]=x;e[k+13]=y;e[k+14]=z;e[k+15]=1}

  function drawBodies(){const b=bodies,P=ctx.camera.position;cnt.fill(0);
    for(let k=0;k<b.n;k++){const i=b.act[k],t=b.type[i];if(t>=T.WRECK)continue;const zz=b.p[i*3+2]-P.z,xx=b.p[i*3]-P.x,far=xx*xx+zz*zz;if(far>640000&&far>b.rad[i]*b.rad[i]*4e6)continue;/* too small to see */const c=cnt[t];if(c>=CAP[t])continue;const a=i*3,q=i*4;cnt[t]=c+1;
      let f=1,sink=0;if(!b.pin[i]){const over=(b.age[i]-b.life[i])/b.fade;if(over>0){f=Math.max(.02,1-over);sink=over*b.rad[i]*.6}const g=b.age[i]/.03;if(g<1)f*=.4+.6*g}
      put(mesh[t],c,b.p[a],b.p[a+1]-sink,b.p[a+2],b.q[q],b.q[q+1],b.q[q+2],b.q[q+3],b.s[a]*f,b.s[a+1]*f,b.s[a+2]*f);
      const e=mesh[t].geometry.attributes.aI.array,j=c*4;e[j]=b.seed[i];e[j+1]=b.heat[i];e[j+2]=b.tint[i];e[j+3]=0}
    for(let t=0;t<mesh.length;t++){const m=mesh[t];show(m,cnt[t])}
    for(const w of pieces){const i=w.body,on=i>=0&&b.state[i]>0&&b.type[i]===T.WRECK;w.group.visible=on||warm>0;if(on){const a=i*3,q=i*4;w.group.position.set(b.p[a],b.p[a+1],b.p[a+2]);w.group.quaternion.set(b.q[q],b.q[q+1],b.q[q+2],b.q[q+3]);w.group.scale.setScalar(1)}else if(warm){w.group.position.copy(P);w.group.scale.setScalar(FZ)}}}

  const cv=new THREE.Vector3(),pv=new THREE.Vector3();let first=true;
  function drawStreaks(dt,rounds,sparks,flares,missiles){const cam=ctx.camera.position;
    // Exposure: streak = motion relative to the camera during a 1/60 s shutter.
    if(first||dt<=0){cv.set(0,0,0);first=false}else{cv.copy(cam).sub(pv).multiplyScalar(1/dt);if(cv.length()>900)cv.set(0,0,0)}pv.copy(cam);const E=1/60,t=ctx.time,ts=ctx.timeScale??1;
    for(let i=0;i<rounds.n;i++){if(!rounds.hot[i])continue;const a=i*3,p=rounds.p,v=rounds.v,e=Math.min(E,rounds.age[i]),s=1-Math.min(1,rounds.age[i]/2.6);if(rounds.age[i]<.004)continue;
      const x=p[a],y=p[a+1],z=p[a+2],X=x-(v[a]*ts-cv.x)*e,Y=y-(v[a+1]*ts-cv.y)*e,Z=z-(v[a+2]*ts-cv.z)*e,h=rounds.own[i]===1;
      streak(x,y,z,X,Y,Z,.17,90*(.25+.75*s),1,h?.24:.42,h?.07:.1)}
    for(let i=0;i<sparks.n;i++){const a=i*3,p=sparks.p,v=sparks.v,f=1-sparks.age[i]/sparks.life[i],e=E*.8;streak(p[a],p[a+1],p[a+2],p[a]-(v[a]*ts-cv.x*.15)*e,p[a+1]-(v[a+1]*ts-cv.y*.15)*e,p[a+2]-(v[a+2]*ts-cv.z*.15)*e,sparks.w[i],22*f*f+1,1,.32+.4*f,.05+.3*f*f)}
    for(const f of flares.a)if(f.on){const p=f.position,v=f.velocity,k=f.heat*(.8+.4*Math.abs(Math.sin(t*61+f.age*37)));streak(p.x,p.y,p.z,p.x-v.x*.004,p.y-v.y*.004,p.z-v.z*.004,.34,70*k,1,.86,.62)}
    let n=0;for(const m of missiles.a)if(m.on){const p=m.position,q=m.quaternion;put(mis,n,p.x,p.y,p.z,q.x,q.y,q.z,q.w,1,1,1);const e=mis.geometry.attributes.aI.array;e[n*4]=.3;e[n*4+1]=e[n*4+2]=0;n++;
      if(m.thrust){const k=m.thrust>9000?1:.5,L=(1.6+2.6*k)*(.85+.3*Math.sin(t*173+n*9));v3.set(0,0,1).applyQuaternion(q);const x=p.x+v3.x*1.95,y=p.y+v3.y*1.95,z=p.z+v3.z*1.95;
        const g=(a,b,w,i,c,d)=>streak(x+v3.x*a,y+v3.y*a,z+v3.z*a,x+v3.x*b,y+v3.y*b,z+v3.z*b,w,i,1,c,d);
        g(0,L*.3,.075+.03*k,26,.86,.62);g(L*.1,L*.65,.13+.05*k,4*k+1.5,.55,.2);g(L*.5,L*1.15,.11+.05*k,1.1*k+.3,.4,.12)}}
    show(mis,n);
    sg.instanceCount=sn;streaks.visible=sn>0||warm>0;if(sn){flush(A,sn*4);flush(B,sn*4);flush(C,sn*3)}
    const rt=ctx.buildings?.pipeline?.rt;if(rt)res.set(rt.width,rt.height);else if(ctx.renderer?.getDrawingBufferSize)ctx.renderer.getDrawingBufferSize(res)}
  return{root,pieces,streak,inst,solid,show,SEG,begin(){sn=0},update(dt,r,s,f,m){if(!sliced)slice();drawBodies();drawStreaks(dt,r,s,f,m);if(warm)warm--},shift(dx,dz){pv.x+=dx;pv.z+=dz},reset(){first=true;for(const w of pieces)w.body=-1}}}
