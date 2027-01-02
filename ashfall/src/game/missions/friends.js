// Those the player protects: transport aircraft, ferry, field hospital, fuel depot. One pooled model each, built from code (all under 1500 triangles).
// An asset is a guided-missile target like any other ({position, velocity, radius, alive, onHit}) but never appears in physics.targets, so the player cannot lock or hit it.
import * as THREE from 'three';
import {RUNWAY} from '../../core/map.js';
import {clamp,damp} from '../../core/rng.js';

// ---- a very small mesher: flat boxes, lofts along z with smooth sides, wings. Vertex colours, one buffer.
class Mesh3{
  constructor(){this.p=[];this.n=[];this.c=[]}
  tri(a,b,c,col,na,nb,nc){if(!na){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;na=nb=nc=n.map(x=>x/l)}
    this.p.push(...a,...b,...c);this.n.push(...na,...nb,...nc);this.c.push(...col,...col,...col)}
  quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col)}
  /** Eight corners: bottom ring 0-3, top ring 4-7, each counter-clockwise seen from above. */
  hexa(v,col,top=col){const q=(a,b,c,d,k)=>this.quad(v[a],v[b],v[c],v[d],k);q(4,5,6,7,top);q(3,2,1,0,col);for(let i=0;i<4;i++){const j=(i+1)%4;q(i,j,j+4,i+4,col)}}
  box(x,y,z,sx,sy,sz,col,top){const a=sx/2,b=sy/2,c=sz/2;this.hexa([[x-a,y-b,z+c],[x+a,y-b,z+c],[x+a,y-b,z-c],[x-a,y-b,z-c],[x-a,y+b,z+c],[x+a,y+b,z+c],[x+a,y+b,z-c],[x-a,y+b,z-c]],col,top)}
  /** rings [z, centre y, half width, half height, power]; superellipse sections from nose to tail. */
  loft(x,rings,n,col){const at=(r,k)=>{const a=k/n*6.2832,c=Math.cos(a),s=Math.sin(a),e=r[4]||1,f=v=>Math.sign(v)*Math.abs(v)**e;return[x+f(c)*r[2],r[1]+f(s)*r[3],r[0]]},nm=k=>{const a=k/n*6.2832;return[Math.cos(a),Math.sin(a),0]};
    for(let i=0;i<rings.length-1;i++)for(let k=0;k<n;k++){const a=at(rings[i],k),b=at(rings[i],k+1),c=at(rings[i+1],k+1),d=at(rings[i+1],k),A=nm(k),B=nm(k+1),C=typeof col==='function'?col(k/n,i):col;this.tri(a,b,c,C,A,B,B);this.tri(a,c,d,C,A,B,A)}
    for(const[i,s]of[[0,-1],[rings.length-1,1]]){const r=rings[i];if(r[2]<.05)continue;const m=[x,r[1],r[0]],C=typeof col==='function'?col(.5,i):col;for(let k=0;k<n;k++){const a=at(r,k),b=at(r,k+1);s<0?this.tri(m,b,a,C):this.tri(m,a,b,C)}}}
  /** Tapered slab from root to tip: [x,y,z leading edge, chord, thickness]. */
  wing(a,b,col,up=false){const f=(p,s,z)=>up?[p[0]+s*p[4]/2,p[1],p[2]+z]:[p[0],p[1]+s*p[4]/2,p[2]+z],pr=p=>[f(p,-1,p[3]*.3),f(p,1,p[3]*.3)],A=pr(a),B=pr(b),lA=f(a,0,0),lB=f(b,0,0),tA=f(a,0,a[3]),tB=f(b,0,b[3]),two=(p,q,r,s)=>{this.quad(p,q,r,s,col);this.quad(s,r,q,p,col)};
    two(lA,lB,B[1],A[1]);two(A[1],B[1],tB,tA);two(lA,lB,B[0],A[0]);two(A[0],B[0],tB,tA);two(lB,B[1],tB,B[0])}
  build(){const g=new THREE.BufferGeometry();for(const[k,a]of[['position',this.p],['normal',this.n],['color',this.c]])g.setAttribute(k,new THREE.Float32BufferAttribute(a,3));g.computeBoundingSphere();return g}
}
const GREY=[.34,.37,.39],PALE=[.62,.64,.63],DARK=[.05,.055,.06],WHITE=[.78,.78,.75],RED=[.5,.03,.02],BUFF=[.42,.38,.28],HULL=[.03,.07,.13];

// Four-engined high-wing transport, 48 m long, nose -z, wheels at y -4.4
function transportMesh(){const M=new Mesh3(),body=(u,i)=>u>.56&&u<.94?PALE:i===1&&u>.12&&u<.38?DARK:GREY;
  M.loft(0,[[-25,-1.1,.3,.3],[-23.6,-.8,1.5,1.4],[-21,-.2,2.5,2.4,.9],[-17,.2,3,3,.88],[8,.2,3,3,.88],[14,1,2.5,2.3,.9],[19,2.1,1.5,1.3],[24,3,.5,.5]],14,body);
  M.box(0,3.3,-2.5,4.4,1,12,GREY);
  for(const s of[-1,1]){M.wing([s*1.8,3.5,-7.5,9.5,1.1],[s*24.5,2.3,1.2,3,.35],GREY);M.loft(s*3.1,[[-4,-2.6,.3,.4],[-2,-2.6,1,1.1],[6,-2.6,1,1.1],[8.5,-2.4,.2,.4]],8,GREY);
    for(const[x,z]of[[8.2,-7.6],[15.4,-4.6]]){M.loft(s*x,[[z,1,1.15,1.15],[z+3.4,1,1.2,1.2],[z+5.2,1.05,.75,.75]],10,(u,i)=>i===2?DARK:PALE);M.loft(s*x,[[z-.02,1,.95,.95],[z+.3,1,.9,.9]],10,DARK);M.box(s*x,2.3,z+3.4,.35,1.4,3.6,GREY)}
    M.wing([0,11.4,18.6,5,.4],[s*8.6,11.6,21.6,2.6,.2],GREY)}
  M.wing([0,2.6,15.4,8.5,.7],[0,11.5,20.2,5,.4],GREY,true);
  for(const s of[-1,1])M.box(s*3.04,.7,2,.06,1.1,3.6,RED); // relief flight: red bars on the sides
  for(const s of[-1,1])M.box(s*3.05,.7,2,.06,3.6,1.1,RED);return M.build()}
// Car ferry, 58 m, bow -z, waterline y 0
function ferryMesh(){const M=new Mesh3(),h=(z,w,y)=>[[-w,y,z],[w,y,z]],S=[[-29,.5],[-24,4],[-16,6.4],[22,6.6],[29,5.6]];
  for(let i=0;i<S.length-1;i++){const[z0,w0]=S[i],[z1,w1]=S[i+1],a=h(z0,w0*.8,-1.4),b=h(z1,w1*.8,-1.4),c=h(z0,w0,1.1),d=h(z1,w1,1.1),e=h(z0,w0,3.4),f=h(z1,w1,3.4);
    M.quad(b[1],a[1],c[1],d[1],HULL);M.quad(d[1],c[1],e[1],f[1],WHITE);M.quad(a[0],b[0],d[0],c[0],HULL);M.quad(c[0],d[0],f[0],e[0],WHITE);M.quad(e[1],e[0],f[0],f[1],GREY)}
  M.quad([-5.6,-1.4,29],[5.6,-1.4,29],[5.6,3.4,29],[-5.6,3.4,29],HULL);
  M.box(0,4.9,3,11.6,3,38,WHITE,GREY);M.box(0,4.9,3,11.7,1,34,DARK,DARK);M.box(0,7.4,1,9.8,2.2,28,WHITE,GREY);M.box(0,7.5,1,9.9,.8,25,DARK,DARK);M.box(0,9.7,-9,10.8,2.4,5,WHITE,GREY);M.box(0,9.9,-9.1,10.9,.9,5,DARK,DARK);
  for(const s of[-1,1]){M.loft(s*3,[[8,10.2,.9,1.7],[11.5,10.2,.9,1.7]],8,RED);M.box(s*3,12.1,9.7,1.4,.4,3,DARK);for(let i=0;i<4;i++)M.box(s*5.5,8.2,-2+i*4.4,1.2,1.1,3.2,[.55,.2,.03])}
  M.box(0,12.6,-8.4,.25,4,.25,GREY);M.box(0,13.2,-8.4,2.6,.15,.15,GREY);return M.build()}
// Field hospital: ridge tents around a white ground sheet with a red cross that reads from the air
function campMesh(){const M=new Mesh3();M.box(0,.12,0,24,.16,24,WHITE);M.box(0,.24,0,17,.1,5,RED);M.box(0,.25,0,5,.1,17,RED);
  const tent=(x,z,l,turn)=>{const w=3.6,h=3.9,e=1.9,q=(a,y,b)=>turn?[x+b,y,z-a]:[x+a,y,z+b],k=l/2;for(const s of[-1,1]){const a=q(s*w,0,-k),b=q(s*w,0,k),c=q(s*w,e,k),d=q(s*w,e,-k),t0=q(0,h,-k),t1=q(0,h,k);s>0?(M.quad(b,a,d,c,WHITE),M.quad(c,d,t0,t1,WHITE)):(M.quad(a,b,c,d,WHITE),M.quad(d,c,t1,t0,WHITE))}
    for(const s of[-1,1]){const v=[q(-w,0,s*k),q(w,0,s*k),q(w,e,s*k),q(0,h,s*k),q(-w,e,s*k)];if(s<0)v.reverse();M.tri(v[0],v[1],v[2],BUFF);M.tri(v[0],v[2],v[3],BUFF);M.tri(v[0],v[3],v[4],BUFF)}
    const o=q(0,3,0);M.box(o[0],3.1,o[2],turn?2.6:5.2,.1,turn?5.2:2.6,RED)};
  for(const z of[-9,0,9])for(const s of[-1,1])tent(s*21,z,14,true);tent(0,-20,15,true);
  for(const s of[-1,1]){M.box(s*6+2,1.5,19,2.3,2.3,5.4,WHITE);M.box(s*6+2,1.15,15.6,2.2,1.5,1.7,WHITE);M.box(s*6+2,1.6,18.6,2.36,.4,4,RED);M.box(s*6+2,.35,18,2.1,.5,6.4,DARK)}return M.build()}
// Fuel depot: three white tanks in a wall, pump house
function depotMesh(){const M=new Mesh3();for(const x of[-15,0,15]){const n=16,R=6,H=9;for(let k=0;k<n;k++){const a=k/n*6.2832,b=(k+1)/n*6.2832,A=[x+Math.cos(a)*R,0,Math.sin(a)*R],B=[x+Math.cos(b)*R,0,Math.sin(b)*R],na=[Math.cos(a),0,Math.sin(a)],nb=[Math.cos(b),0,Math.sin(b)],C=[B[0],H,B[2]],D=[A[0],H,A[2]];M.tri(A,C,B,WHITE,na,nb,nb);M.tri(A,D,C,WHITE,na,na,nb);M.tri(D,[x,H+1,0],C,PALE)}}
  for(const s of[-1,1]){M.box(0,.6,s*10,48,1.2,.5,GREY);M.box(s*24,.6,0,.5,1.2,20,GREY)}M.box(17,1.6,14,6,3.2,4,BUFF,GREY);return M.build()}

// The courier: a small twin-engined plane, dark, nose -z
function courierMesh(){const M=new Mesh3(),C=[.10,.11,.12],D=[.05,.055,.06];M.loft(0,[[-8.6,-.2,.15,.15],[-7.6,-.1,.75,.7],[-5,.1,1.15,1.2],[2.5,.1,1.15,1.15],[6,.5,.6,.6],[8.6,.9,.15,.2]],12,(u,i)=>i===1&&u>.12&&u<.38?DARK:C);
  for(const s of[-1,1]){M.wing([s*.9,-.3,-2.6,3.2,.4],[s*9.6,.5,-1.2,1.3,.15],C);M.loft(s*3.4,[[-4.4,-.1,.3,.3],[-3.6,-.1,.62,.62],[.4,-.1,.5,.5],[1.6,0,.2,.2]],8,D);M.wing([0,1,6.2,2,.18],[s*3.3,1.2,7,1,.1],C)}M.wing([0,1,5.2,3.2,.25],[0,4,7.4,1.5,.14],C,true);M.box(0,2.1,6.9,.3,.5,1.5,RED);return M.build()}

const KIND={ // hp is 0..1; `loss` = share a single missile takes
  transport:{mesh:transportMesh,r:9,loss:.13,boom:26,lift:4.6,lights:[[-24.5,2.3,2],[24.5,2.3,2],[0,12,24],[0,-3,0]]},
  ferry:{mesh:ferryMesh,r:12,loss:.085,boom:24,lift:0,lights:[[0,14.8,-8.4],[-6.6,4,24],[6.6,4,24]]},
  courier:{mesh:courierMesh,r:5,loss:.3,boom:14,lift:1.5,lights:[[-9.6,.5,-.6],[9.6,.5,-.6],[0,3.9,8]]},
  hospital:{mesh:campMesh,r:15,loss:.1,boom:18,lift:0,lights:[]},
  depot:{mesh:depotMesh,r:15,loss:.1,boom:34,lift:0,lights:[]}};

export function createFriends(ctx){
  const pool={},v=new THREE.Vector3(),u=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);let mat=null,glow=null,bulb=null;
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),toward=(a,b,m)=>a+clamp(b-a,-m,m);
  function make(kind){const K=KIND[kind];if(!mat){try{mat=ctx.buildings.materials?.make?.('paint',{vertexColors:true,color:0xffffff})}catch{}mat||=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.1});glow=new THREE.MeshBasicMaterial({color:new THREE.Color(9,1.1,.5)});bulb=new THREE.BoxGeometry(.5,.5,.5)}
    const object=new THREE.Mesh(K.mesh(),mat);object.castShadow=object.receiveShadow=true;object.visible=false;object.name='friend-'+kind;object.rotation.order='YXZ';const lamps=new THREE.Group();for(const[x,y,z]of K.lights){const m=new THREE.Mesh(bulb,glow);m.position.set(x,y,z);lamps.add(m)}object.add(lamps);ctx.scene.add(object);
    const A={kind,K,object,lamps,position:new THREE.Vector3(),velocity:new THREE.Vector3(),radius:K.r,alive:false,used:false,X:0,Z:0,y:0,h:0,bank:0,pit:0,speed:0,want:0,hp:1,loss:K.loss,hitT:-9,arrived:false,go:true,path:null,at:0,fires:[],trail:null,friendly:true,heat:.9,len:0,s:0,
      onHit(d=140,info){if(!A.alive)return;A.hp=Math.max(0,A.hp-A.loss*Math.min(1,d/140));A.hitT=ctx.rules?.time??0;ctx.events.emit('friendHit',{kind,hp:A.hp});
        if(A.fires.length<3&&d>60&&kind!=='transport'){const f=ctx.smoke.addFire?.({parent:object,x:(A.fires.length-1)*9,y:kind==='depot'?9:3,z:(A.fires.length-1)*-7,size:4,smoke:true});if(f)A.fires.push(f)}
        if(A.hp<=.001){A.hp=0;A.alive=false;ctx.physics.explode?.({pos:A.position.clone(),size:K.boom,power:2,kind:'vehicle',owner:'hostile',vel:A.velocity.clone().multiplyScalar(.6)});if(kind==='transport'||kind==='ferry'||kind==='courier')object.visible=false}}};
    return pool[kind]=A}
  function place(A){A.position.set(ctx.sceneX(A.X),A.y+(A.kind==='hospital'||A.kind==='depot'?3:A.kind==='ferry'?5:0),ctx.sceneZ(A.Z));const o=A.object;o.position.set(A.position.x,A.y,A.position.z);o.rotation.set(A.pit,A.h,A.bank)}
  function hide(A){A.alive=A.used=false;A.object.visible=false;A.trail?.stop?.();A.trail=null;for(const f of A.fires)f.remove?.();A.fires.length=0}

  // ---- movement. The transport steers from point to point like an aircraft and flies its own approach; the ferry follows a line on the water.
  function fly(A,dt){if(A.y<=A.ground+KIND.transport.lift+.05&&A.landed){A.speed=Math.max(0,A.speed-7*dt);if(A.speed<25)A.arrived=true}
    let w=A.path[A.at];const fin=A.at>=A.path.length;let tx,tz,ty,vt=A.want;
    if(!fin){tx=w[0];tz=w[1];ty=w[2];if(Math.hypot(tx-A.X,tz-A.Z)<520){if(A.at===A.path.length-1||A.go)A.at++;else tx=A.X+Math.cos(A.h+.5)*400,tz=A.Z-Math.sin(A.h+.5)*400}}
    else{const d=A.Z-(RUNWAY.Z0-260);tx=RUNWAY.X;tz=A.Z-520;ty=A.ground+KIND.transport.lift+Math.max(0,d)*.079;vt=d<2600?84:A.want;if(d<=0)A.landed=true}
    if(!A.go&&!fin){tx=A.X-Math.sin(A.h+.6)*400;tz=A.Z-Math.cos(A.h+.6)*400} // holding: a wide left circle until the escort is there
    if(!A.landed){const turn=clamp(wrap(Math.atan2(-(tx-A.X),-(tz-A.Z))-A.h)*.7,-.11,.11);A.h=wrap(A.h+turn*dt);A.bank=damp(A.bank,turn*3.4,1.2,dt);A.speed=damp(A.speed,vt,.35,dt);
      const vy=clamp((ty-A.y)*.35,-8.5,6);A.vy=damp(A.vy,vy,1.6,dt);A.y=Math.max(A.ground+KIND.transport.lift,A.y+A.vy*dt);A.pit=damp(A.pit,A.vy/A.speed+(fin?.05:.02),2,dt)}
    else{A.bank*=Math.exp(-3*dt);A.pit*=Math.exp(-2*dt);A.h=wrap(A.h+clamp(wrap(-A.h)*1.5,-.2,.2)*dt);A.y=Math.max(A.ground+KIND.transport.lift,A.y-2*dt);A.vy=0;A.X=damp(A.X,RUNWAY.X,.6,dt)}
    A.velocity.set(-Math.sin(A.h)*A.speed,A.vy,-Math.cos(A.h)*A.speed);A.X+=A.velocity.x*dt;A.Z+=A.velocity.z*dt}
  function sail(A,dt){if(!A.go)return;const P=A.path;A.speed=damp(A.speed,A.want,.3,dt);A.s+=A.speed*dt;let i=A.at;while(i<P.length-2&&A.s>P[i+1][2])i++;A.at=i;const a=P[i],b=P[i+1],k=clamp((A.s-a[2])/Math.max(1,b[2]-a[2]));A.X=a[0]+(b[0]-a[0])*k;A.Z=a[1]+(b[1]-a[1])*k;A.h=wrap(A.h+clamp(wrap(Math.atan2(-(b[0]-a[0]),-(b[1]-a[1]))-A.h),-.08*dt,.08*dt));
    A.velocity.set(-Math.sin(A.h)*A.speed,0,-Math.cos(A.h)*A.speed);A.bank=Math.sin(ctx.time*.7)*.02;A.pit=Math.sin(ctx.time*.9+1)*.008;if(A.s>=A.len)A.arrived=true;
    if(A.speed>3){A.trail||=ctx.smoke.trail?.({color:0xaeb9bd,width:5,life:9});A.trail?.emit?.(v.set(A.position.x+Math.sin(A.h)*31,A.y+.6,A.position.z+Math.cos(A.h)*31),u.set(0,0,0))}}
  const left=A=>{let s=0,x=A.X,z=A.Z;for(let i=A.at;i<A.path.length;i++){const p=A.path[i];s+=Math.hypot(p[0]-x,p[1]-z);x=p[0];z=p[1]}return s+Math.hypot(RUNWAY.X-x,Math.max(0,z-RUNWAY.Z0+260))};
  const F={pool,
    /** kind, {X,Z,y,heading,path,speed}: transport path [[X,Z,altitude]...] then the runway; ferry path [[X,Z]...]. */
    add(kind,o){const A=pool[kind]||make(kind);hide(A);Object.assign(A,{X:o.X,Z:o.Z,y:o.y||0,h:o.heading||0,bank:0,pit:0,vy:0,speed:o.speed||0,want:o.speed||0,hp:o.hp??1,loss:A.K.loss*(o.soft??1),hitT:-9,arrived:false,landed:false,go:o.go!==false,at:0,s:0,alive:true,used:true,ground:o.ground||0});
      if(o.path){A.path=o.path.map(p=>p.slice());if(kind==='ferry'){let s=0;A.path.forEach((p,i)=>{if(i)s+=Math.hypot(p[0]-A.path[i-1][0],p[1]-A.path[i-1][1]);p[2]=s});A.len=s}else A.len=left(A)}else A.path=null;
      A.velocity.set(0,0,0);place(A);A.object.visible=true;return A},
    /** 0..1 of the way: what is left of the path. */
    progress(A){if(A.kind==='ferry')return clamp(A.s/Math.max(1,A.len));if(A.arrived)return 1;return clamp(1-left(A)/Math.max(1,A.len))},
    update(dt){for(const k in pool){const A=pool[k];if(!A.used||!A.alive)continue;if(A.path)(A.kind==='ferry'?sail:fly)(A,dt);place(A);if(A.lamps.children.length)A.lamps.visible=ctx.time%1.3<.12||A.kind==='ferry'}},
    shift(dx,dz){for(const k in pool){const A=pool[k];if(!A.used)continue;A.position.x+=dx;A.position.z+=dz;A.object.position.x+=dx;A.object.position.z+=dz}},
    clear(){for(const k in pool)hide(pool[k])},
    /** Behind the loading screen: put one of each in the picture so that their shaders exist. */
    warm(){const p=ctx.jet.state.position;let i=0;for(const k in KIND){const A=pool[k]||make(k);A.object.position.set(p.x-60+40*i++,p.y+5,p.z-200);A.object.visible=true}},
    tris(){const o={};for(const k in KIND)o[k]=(pool[k]||make(k)).object.geometry.attributes.position.count/3;return o}};
  return F}
