// Procedural shapes for debris, falling structure and missiles.
// Attributes: position, normal, color (linear albedo), aRM (roughness, metalness). Lumps are unit half-extent, the rest in metres.
import * as THREE from 'three';
import {rng} from '../core/rng.js';

const CONC=[.34,.32,.29],REBAR=[.17,.075,.035],STEEL=[.3,.31,.32],DARK=[.05,.05,.055],PAINT=[.42,.13,.05];
export class Mesher{
  constructor(){this.P=[];this.N=[];this.C=[];this.M=[];this.T=null}
  // Everything drawn inside fn is placed by position + Euler XYZ rotation (nests).
  at(x,y,z,rx,ry,rz,fn){const old=this.T,m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z);this.T=old?old.clone().multiply(m):m;fn();this.T=old}
  tri(a,b,c,col,rough,metal,n){if(this.T){const v=new THREE.Vector3(),f=p=>v.set(p[0],p[1],p[2]).applyMatrix4(this.T).toArray();a=f(a);b=f(b);c=f(c);if(n)n=n.map(q=>v.set(q[0],q[1],q[2]).transformDirection(this.T).toArray())}
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
    for(const[i,p]of[a,b,c].entries()){this.P.push(p[0],p[1],p[2]);if(n)this.N.push(...n[i]);else this.N.push(x,y,z);this.C.push(col[0],col[1],col[2]);this.M.push(rough,metal)}}
  quad(a,b,c,d,col,r,m){this.tri(a,b,c,col,r,m);this.tri(a,c,d,col,r,m)}
  // Box with optional jitter of its 8 corners, optional rotation matrix.
  box(x,y,z,hx,hy,hz,col=CONC,r=.92,m=0,j=0,R,mat){const p=[];for(let i=0;i<8;i++){const q=[(i&1?hx:-hx)+(j?(R()-.5)*j:0),(i&2?hy:-hy)+(j?(R()-.5)*j:0),(i&4?hz:-hz)+(j?(R()-.5)*j:0)];if(mat){const v=new THREE.Vector3(...q).applyMatrix4(mat);p.push([v.x+x,v.y+y,v.z+z])}else p.push([q[0]+x,q[1]+y,q[2]+z])}
    for(const f of[[1,3,7,5],[0,4,6,2],[2,6,7,3],[0,1,5,4],[4,5,7,6],[0,2,3,1]])this.quad(p[f[0]],p[f[1]],p[f[2]],p[f[3]],col,r,m)}
  // Slab with a broken outline: a grid plate whose rim is eaten away irregularly.
  plate(x,y,z,hx,t,hz,R,col=CONC,nx=6,nz=6,bite=.35){const top=[],bot=[];for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++){const ex=i===0?-1:i===nx?1:0,ez=k===0?-1:k===nz?1:0;let u=(i/nx*2-1)*hx,w=(k/nz*2-1)*hz;if(ex)u-=ex*R()*bite*hx*.6;if(ez)w-=ez*R()*bite*hz*.6;const s=(R()-.5)*t*.5;top.push([x+u,y+t+s,z+w]);bot.push([x+u+(ex?-ex*R()*t:0),y-t+s,z+w+(ez?-ez*R()*t:0)])}
    const id=(i,k)=>i*(nz+1)+k;for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){const a=id(i,k),b=id(i+1,k),c=id(i+1,k+1),d=id(i,k+1);this.quad(top[a],top[d],top[c],top[b],col,.93,0);this.quad(bot[a],bot[b],bot[c],bot[d],[col[0]*.7,col[1]*.7,col[2]*.7],.95,0)}
    for(let i=0;i<nx;i++){this.quad(top[id(i,0)],top[id(i+1,0)],bot[id(i+1,0)],bot[id(i,0)],col,.97,0);this.quad(top[id(i+1,nz)],top[id(i,nz)],bot[id(i,nz)],bot[id(i+1,nz)],col,.97,0)}
    for(let k=0;k<nz;k++){this.quad(top[id(0,k+1)],top[id(0,k)],bot[id(0,k)],bot[id(0,k+1)],col,.97,0);this.quad(top[id(nx,k)],top[id(nx,k+1)],bot[id(nx,k+1)],bot[id(nx,k)],col,.97,0)}}
  tube(pts,rad,col=REBAR,r=.8,m=.55,sides=5){let prev=null;const up=new THREE.Vector3(),t=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3();
    for(let i=0;i<pts.length;i++){const p=new THREE.Vector3(...pts[i]),q=new THREE.Vector3(...pts[Math.min(i+1,pts.length-1)]),o=new THREE.Vector3(...pts[Math.max(i-1,0)]);t.subVectors(q,o).normalize();up.set(0,1,0);if(Math.abs(t.y)>.9)up.set(1,0,0);a.crossVectors(t,up).normalize();b.crossVectors(t,a);
      const ring=[],nr=[];for(let k=0;k<sides;k++){const f=k/sides*Math.PI*2,c=Math.cos(f),s=Math.sin(f),n=[a.x*c+b.x*s,a.y*c+b.y*s,a.z*c+b.z*s];nr.push(n);ring.push([p.x+n[0]*rad,p.y+n[1]*rad,p.z+n[2]*rad])}
      if(prev)for(let k=0;k<sides;k++){const l=(k+1)%sides;this.tri(prev.r[k],prev.r[l],ring[l],col,r,m,[prev.n[k],prev.n[l],nr[l]]);this.tri(prev.r[k],ring[l],ring[k],col,r,m,[prev.n[k],nr[l],nr[k]])}prev={r:ring,n:nr}}}
  // Surface of revolution about z from [z,radius] points.
  lathe(prof,sides,colf,r,m,x=0,y=0){for(let i=0;i<prof.length-1;i++){const[z0,r0]=prof[i],[z1,r1]=prof[i+1],sl=Math.atan2(r0-r1,z1-z0),cn=Math.cos(sl),sn=Math.sin(sl),col=typeof colf==='function'?colf((z0+z1)/2):colf;
      for(let k=0;k<sides;k++){const a=k/sides*Math.PI*2,b=(k+1)/sides*Math.PI*2,A=[Math.cos(a),Math.sin(a)],B=[Math.cos(b),Math.sin(b)];const p=(c,R,z)=>[x+c[0]*R,y+c[1]*R,z],n=c=>[c[0]*cn,c[1]*cn,sn];
        this.tri(p(A,r0,z0),p(B,r1,z1),p(A,r1,z1),col,r,m,[n(A),n(B),n(A)]);this.tri(p(A,r0,z0),p(B,r0,z0),p(B,r1,z1),col,r,m,[n(A),n(B),n(B)])}}}
  // Side profile [[z,y],...] (any winding) pulled across x0..x1, edges bevelled by e.
  slab(prof,x0,x1,col,r=.63,m=.05,e=.04){const V2=prof.map(p=>new THREE.Vector2(p[0],p[1]));if(THREE.ShapeUtils.area(V2)<0){V2.reverse();prof=prof.slice().reverse()}const n=prof.length,f=THREE.ShapeUtils.triangulateShape(V2,[]);
    const inn=prof.map((p,i)=>{const a=prof[(i+n-1)%n],b=prof[(i+1)%n],l=(u,v)=>{const d=Math.hypot(v[0]-u[0],v[1]-u[1])||1;return[(v[0]-u[0])/d,(v[1]-u[1])/d]},u=l(a,p),v=l(p,b),k=[-(u[1]+v[1]),u[0]+v[0]],h=Math.max(.5,k[0]*k[0]+k[1]*k[1])/2;return[p[0]+k[0]/h*e,p[1]+k[1]/h*e]});
    const at=(p,x)=>[x,p[1],p[0]];for(const[x,s]of[[x0,-1],[x1,1]]){for(const t of f){const q=t.map(i=>at(inn[i],x));s<0?this.tri(q[0],q[1],q[2],col,r,m):this.tri(q[0],q[2],q[1],col,r,m)}
      for(let i=0;i<n;i++){const j=(i+1)%n,a=at(inn[i],x),b=at(inn[j],x),c=at(prof[j],x-s*e),d=at(prof[i],x-s*e);s<0?this.quad(a,d,c,b,col,r,m):this.quad(a,b,c,d,col,r,m)}}
    for(let i=0;i<n;i++){const j=(i+1)%n;this.quad(at(prof[i],x0+e),at(prof[i],x1-e),at(prof[j],x1-e),at(prof[j],x0+e),col,r,m)}}
  build(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.C,3));g.setAttribute('aRM',new THREE.Float32BufferAttribute(this.M,2));g.computeBoundingSphere();return g}
}

const bentBar=(R,x,y,z,dx,dy,dz,len)=>{const p=[[x,y,z]];for(let i=0;i<4;i++){dx+=(R()-.5)*.5;dy+=(R()-.5)*.5-.06;dz+=(R()-.5)*.5;const l=len/4/Math.hypot(dx,dy,dz);x+=dx*l;y+=dy*l;z+=dz*l;p.push([x,y,z])}return p};

// Fractured lump: a sphere cut by random planes, then roughened. Reads as broken concrete, not as a potato or a box.
function lump(seed,detail,bars){const R=rng(seed),ico=new THREE.IcosahedronGeometry(1,detail),p=ico.attributes.position,M=new Mesher(),planes=[],bumps=[];
  for(let i=0;i<13;i++){const n=new THREE.Vector3(R()-.5,R()-.5,R()-.5).normalize();planes.push([n,i===0?.5:.42+R()*.5])}
  for(let i=0;i<26;i++)bumps.push([new THREE.Vector3(R()-.5,R()-.5,R()-.5).normalize(),.82+R()*.15,(R()-.6)*.3]); // chips and spalls
  const memo=new Map(),v=new THREE.Vector3(),at=i=>{v.fromBufferAttribute(p,i).normalize();const k=v.toArray().map(a=>a.toFixed(3)).join();let q=memo.get(k);
    if(!q){let r=1.05,f=-1;planes.forEach(([n,d],j)=>{const c=v.dot(n);if(c>.05&&d/c<r){r=d/c;f=j}});if(f)for(const[n,c,h]of bumps)if(v.dot(n)>c)r*=1+h*(v.dot(n)-c)/(1-c);r*=f?.92+R()*.15:1;memo.set(k,q=[v.x*r,v.y*r,v.z*r,f])}return q};
  // plane 0 is the old wall surface: flat, painted; the rest is fresh fracture, pale with dark hollows
  for(let i=0;i<p.count;i+=3){const a=at(i),b=at(i+1),c=at(i+2),s=.72+R()*.5,wall=!a[3]&&!b[3]&&!c[3];M.tri(a,b,c,wall?[.4,.37,.3]:[CONC[0]*s,CONC[1]*s,CONC[2]*s],wall?.8:.95,0)}
  for(let i=0;i<bars;i++){const d=new THREE.Vector3(R()-.5,R()-.5,R()-.5).normalize();M.tube(bentBar(R,d.x*.5,d.y*.5,d.z*.5,d.x,d.y,d.z,.8+R()*.7),.022)}
  return M.build()}
function brokenSlab(seed){const R=rng(seed),M=new Mesher();M.plate(0,0,0,1,.8,1,R,CONC,5,5,.6);for(let i=0;i<7;i++){const s=i%2?1:-1,z=-.7+i*.23;M.tube(bentBar(R,s*.6,.1*(R()-.5),z,s,R()*.8-.4,(R()-.5)*.6,.6+R()*.7),.016)}return M.build()}
// Bent sheet: folded and curled grid with two sides, torn outline.
function sheet(seed){const R=rng(seed),M=new Mesher(),n=7,g=[];const f1=R()*2-1,f2=R()*2-1,a=1.2+R(),tw=R()-.5;
  for(let i=0;i<=n;i++)for(let k=0;k<=n;k++){let x=i/n*2-1,z=k/n*2-1;if(i%n===0)x-=Math.sign(x)*R()*.35;if(k%n===0)z-=Math.sign(z)*R()*.35;const c=x*.8+z*.6-f1*.4,y=Math.max(0,c)*a*.55-Math.max(0,-x*.3+z-.45)*.8+Math.sin(x*5+f2)*.05+tw*x*z*.5+(R()-.5)*.07;g.push([x,y,z])}
  const col=[.36,.37,.38];for(let i=0;i<n;i++)for(let k=0;k<n;k++){if((i%n===0||i===n-1)&&R()<.25)continue;const A=g[i*(n+1)+k],B=g[(i+1)*(n+1)+k],C=g[(i+1)*(n+1)+k+1],D=g[i*(n+1)+k+1],o=q=>[q[0],q[1]-.03,q[2]];M.quad(A,D,C,B,col,.42,.85);M.quad(o(A),o(B),o(C),o(D),[.2,.19,.18],.6,.7)}
  return M.build()}
function girder(seed){const R=rng(seed),M=new Mesher(),n=8,b=[];for(let i=0;i<=n;i++){const t=i/n*2-1;b.push([Math.sin(t*1.6+R()*.1)*.3*t,t*t*.35])}
  const c=[.2,.11,.075];for(let i=0;i<n;i++){const z0=i/n*2-1,z1=(i+1)/n*2-1,[x0,y0]=b[i],[x1,y1]=b[i+1];const bar=(a,b2,c2,d)=>{const e=(p,z,o)=>[p[0]+o[0],p[1]+o[1],z];
      M.quad(e(a,z0,[x0,y0]),e(a,z1,[x1,y1]),e(b2,z1,[x1,y1]),e(b2,z0,[x0,y0]),c,.7,.6);M.quad(e(c2,z0,[x0,y0]),e(c2,z1,[x1,y1]),e(d,z1,[x1,y1]),e(d,z0,[x0,y0]),c,.7,.6)};
    bar([-.5,.5],[.5,.5],[.5,.42],[-.5,.42]);bar([-.5,-.42],[.5,-.42],[.5,-.5],[-.5,-.5]);bar([.04,-.45],[.04,.45],[-.04,.45],[-.04,-.45])}
  return M.build()}
function shard(seed){const R=rng(seed),M=new Mesher(),n=3+Math.floor(R()*3),t=.5,p=[];let a=R()*6;for(let i=0;i<n;i++){a+=(.6+R()*.8)*6.283/n;const r=.55+R()*.6;p.push([Math.cos(a)*r,Math.sin(a)*r])}
  const cx=p.reduce((s,q)=>s+q[0],0)/n,cz=p.reduce((s,q)=>s+q[1],0)/n;const col=[.03,.05,.05];for(let i=0;i<n;i++){const u=p[i],w=p[(i+1)%n];M.tri([cx,t,cz],[w[0],t,w[1]],[u[0],t,u[1]],col,.05,0);M.tri([cx,-t,cz],[u[0],-t,u[1]],[w[0],-t,w[1]],col,.05,0);M.quad([u[0],t,u[1]],[w[0],t,w[1]],[w[0],-t,w[1]],[u[0],-t,u[1]],[.2,.4,.36],.2,0)}return M.build()}
function engine(){const R=rng(77),M=new Mesher();M.lathe([[-2.1,.32],[-2.1,.46],[-1.6,.52],[-.6,.5],[.2,.42],[1,.47],[1.7,.44],[2.3,.34],[2.3,.3],[1.6,.38]],20,z=>z>1.2?[.16,.12,.1]:z>.2?[.3,.22,.16]:STEEL,.45,.85);
  M.lathe([[-2.4,.02],[-2.1,.13]],12,DARK,.5,.6);for(let i=0;i<22;i++){const a=i/22*6.283,c=Math.cos(a),s=Math.sin(a),q=Math.cos(a+.16),w=Math.sin(a+.16);M.quad([c*.12,s*.12,-2.08],[c*.44,s*.44,-2.08],[q*.44,w*.44,-1.98],[q*.12,w*.12,-1.98],STEEL,.4,.9)}
  for(let i=0;i<16;i++){const a=R()*6.283,z=-1.5+R()*2.6;M.tube(bentBar(R,Math.cos(a)*.5,Math.sin(a)*.5,z,Math.cos(a)*.2,Math.sin(a)*.2,1,.5+R()),.022,[.12,.12,.12],.5,.7)}
  for(let i=0;i<7;i++){const a=R()*6.283;M.box(Math.cos(a)*.52,Math.sin(a)*.52,-1.2+R()*1.6,.1+R()*.08,.1,.16+R()*.15,DARK,.6,.5)}return M.build()}

// A 14 x 14 x 5.2 m bite out of an office block: floor plates, columns, façade with blown windows, partitions, hanging rebar. Axis = y.
export const SEG={hx:2.6,hy:7,hz:7};
function facade(seed){const R=rng(seed),M=new Mesher(),{hx,hy,hz}=SEG,cl=[.3,.285,.26],wall=[.36,.33,.28];
  for(let f=0;f<4;f++){const y=-hy+1.75+f*3.5;M.plate(0,y,0,hx,.17,hz,R,cl,5,9,.16);
    for(let i=0;i<6;i++){const e=R()<.5?-1:1;M.tube(bentBar(R,(R()-.5)*4.4,y,e*(hz-.5),(R()-.5)*.4,R()*.5-.4,e,1+R()*1.7),.035)}
    for(let c=0;c<3;c++)for(const x of[-hx+.45,hx-.45])if(R()<.93)M.box(x,y+1.75-(f===3?.9:0),-hz+1.2+c*5.8,.27,f===3?.85:1.6,.27,cl,.92,0,.1,R);
    // partitions and debris on the floor
    for(let i=0;i<2;i++)if(R()<.7)M.box((R()-.5)*3,y+1.1,-hz+2+R()*10,.07,.95+R()*.6,.8+R()*1.2,[.42,.4,.36],.95,0,.35,R);
    for(let i=0;i<7;i++){const s=.12+R()*.4;M.box((R()-.5)*4.2,y+.17+s*.5,(R()-.5)*12.5,s,s*.6,s*1.2,cl,.95,0,s,R)}
    // both long façades: spandrel, piers, mullions, some glass left
    for(const s of[-1,1]){const x=s*(hx-.05);for(let b=0;b<7;b++){const z=-hz+1+b*2;if(R()<.92)M.box(x,y+.42,z,.12,.5,1,wall,.88,0,.12,R);if(R()<.8)M.box(x,y+1.75,z-1,.14,1.7,.2,wall,.88,0,.06,R);
        if(R()<.6){M.box(x,y+1.95,z,.05,1.05,.035,DARK,.45,.6);M.box(x,y+2.1,z,.05,.035,.95,DARK,.45,.6)}
        if(R()<.42){const h=.3+R()*.75,k=R()*.7;M.tri([x,y+.92,z-.95],[x,y+.92+h*2,z-.95],[x,y+.92+h*k,z+.9],[.03,.045,.05],.06,0);M.tri([x,y+.92,z-.95],[x,y+.92+h*k,z+.9],[x,y+.92,z+.95],[.03,.045,.05],.06,0);M.tri([x-.02,y+.92,z-.95],[x-.02,y+.92+h*k,z+.9],[x-.02,y+.92+h*2,z-.95],[.03,.045,.05],.06,0)}}}}
  // end walls: what the pilot sees head-on. Two bays, window openings, corners knocked off.
  for(const s of[-1,1])for(let f=0;f<4;f++)for(let b=0;b<3;b++){const y=-hy+1.75+f*3.5,x=-hx+.87+b*1.735,z=s*(hz-.07);if(R()<.16)continue;const o=R()<.55;
    if(o){M.box(x,y+.45,z,.86,.5,.13,wall,.9,0,.1,R);M.box(x,y+3.05,z,.86,.36,.13,wall,.9,0,.12,R);if(R()<.75)M.box(x-.72,y+1.8,z,.15,1.1,.13,wall,.9,0,.05,R);if(R()<.4)M.box(x+.1,y+1.8+R()*.4,z,.62,.6+R()*.4,.02,[.03,.045,.05],.06,0,.1,R)}else M.box(x,y+1.62,z,.88,1.62,.13,wall,.9,0,.2,R)}
  for(const s of[-1,1])for(let i=0;i<6;i++)M.tube(bentBar(R,(R()-.5)*4.6,s*(hy-.6),(R()-.5)*12,(R()-.5)*.6,s,(R()-.5)*.6,1.5+R()*2),.04);
  for(let i=0;i<4;i++){const z=(R()-.5)*11;M.tube(bentBar(R,-hx+.7,hy-.4,z,R()-.5,-1,.2,3+R()*4),.05,[.12,.12,.13],.6,.3)}
  return M.build()}
// Roof water tank with legs; axis y, 2 x 6.4 m tall.
function tank(){const R=rng(5),M=new Mesher(),g=new Mesher(),wood=[.17,.115,.08];const n=28,r=3.1,y0=-1.7,y1=4.1;
  for(let i=0;i<n;i++){const a=i/n*6.2832,b=(i+1)/n*6.2832,s=.75+R()*.5,c=[wood[0]*s,wood[1]*s,wood[2]*s],e=R()*.03,p=(t,y)=>[Math.cos(t)*(r+e),y,Math.sin(t)*(r+e)];M.quad(p(a,y0),p(a,y1),p(b,y1),p(b,y0),c,.85,0);M.tri([0,6.1,0],[Math.cos(b)*3.5,y1-.1,Math.sin(b)*3.5],[Math.cos(a)*3.5,y1-.1,Math.sin(a)*3.5],[.12,.11,.1],.8,.2);M.tri([0,y0,0],p(a,y0),p(b,y0),[.08,.06,.05],.9,0)}
  for(let k=0;k<7;k++){const y=y0+.3+k*.9,pts=[];for(let i=0;i<=24;i++){const a=i/24*6.2832;pts.push([Math.cos(a)*3.17,y,Math.sin(a)*3.17])}M.tube(pts,.05,[.16,.09,.05],.6,.7,4)}
  for(const sx of[-1,1])for(const sz of[-1,1]){M.box(sx*2,-4,sz*2,.16,2.4,.16,[.13,.09,.07],.6,.7);M.tube([[sx*2,-6,sz*2],[sx*2,-2,-sz*2]],.05,REBAR);M.tube([[sx*2,-6,sz*2],[-sx*2,-2,sz*2]],.05,REBAR)}
  M.box(0,-1.9,0,2.6,.14,2.6,[.13,.09,.07],.6,.7);return M.build()}
// Lattice crane section, triangular, axis y, 14 m.
function jib(seed){const R=rng(seed),M=new Mesher(),c=PAINT.map((v,i)=>v*[1.05,1.7,.8][i]),A=[[-.95,-.7],[.95,-.7],[0,.95]],n=7;const at=(k,t)=>{const y=-7+14*t;return[A[k][0]+Math.sin(t*3+seed)*.12,y,A[k][1]+Math.cos(t*4)*.1]};
  for(let k=0;k<3;k++){const p=[];for(let i=0;i<=n;i++)p.push(at(k,i/n));M.tube(p,.11,c,.55,.35,6);for(let i=0;i<n;i++){if(R()<.08)continue;const a=at(k,i/n),b=at((k+1)%3,(i+.5)/n),d=at(k,(i+1)/n);M.tube([a,b],.05,c,.55,.35,4);M.tube([b,d],.05,c,.55,.35,4)}}
  for(let i=0;i<8;i++){const y=-7+i*1.75;M.box(0,y,-.72,.42,.02,.8,[.12,.12,.12],.6,.7)}return M.build()}
export function missileGeometry(){const M=new Mesher(),r=.09,W=[.5,.51,.5];M.lathe([[-1.83,.004],[-1.8,.03],[-1.7,.06],[-1.52,.084],[-1.35,r]],20,[.16,.15,.14],.25,.1);
  M.lathe([[-1.35,r],[-1.1,r],[-1.09,r],[-.3,r],[-.28,r],[1.7,r],[1.83,.075],[1.83,.05],[1.7,.045]],20,z=>z<-1.09?W:Math.abs(z+.29)<.03?DARK:Math.abs(z+.9)<.12?[.45,.33,.05]:z>1.72?DARK:W,.42,.12);
  const fin=(z0,z1,z2,z3,span,a)=>{const c=Math.cos(a),s=Math.sin(a),t=.006,o=[-s*t,c*t],p=(R,z,g)=>[c*R+o[0]*g,s*R+o[1]*g,z];for(const g of[1,-1]){const q=[p(r,z0,g),p(span,z1,g),p(span,z2,g),p(r,z3,g)];g>0?M.quad(q[0],q[1],q[2],q[3],W,.45,.15):M.quad(q[3],q[2],q[1],q[0],W,.45,.15)}};
  for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2;fin(-.25,.12,.18,.22,.3,a);fin(1.3,1.5,1.72,1.76,.3,a)}return M.build()}

// Type table used by bodies, visuals and spawners.
export const T={LUMP1:0,LUMP2:1,SLAB:2,SHEET:3,GIRDER:4,GLASS1:5,GLASS2:6,ENGINE:7,SEG1:8,SEG2:9,TANK:10,JIB:11,WRECK:12};
export function geometries(){return[lump(11,3,4),lump(23,1,0),brokenSlab(31),sheet(41),girder(51),shard(61),shard(67),engine(),facade(71),facade(83),tank(),jib(1)]}
export const NAMES=['lump','chip','slab','sheet','girder','shard','shard2','engine','facadeA','facadeB','tank','jib'];
