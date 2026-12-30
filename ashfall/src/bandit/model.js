// The enemy fighter: forward-swept wings, canards, twin canted fins, two round engines. Its outline is unlike the player's from every side.
// Two instanced meshes (near, far) for everybody plus one for parachutes. Metres, nose towards -z.
import * as THREE from 'three';
import {NOISE} from '../core/glsl.js';
import {Mesher} from '../physics/geometry.js';
const PAINT=.46,HOT=.31,GLASS=[.012,.016,.02],DK=[.03,.03,.032],ST=[.17,.165,.16],C=[1,1,1];
export const NOZ=[-1.02,1.02],NOZZ=7.95,TIP=[7.35,.32,-.1],GUN=[1.05,.35,-6.4];

class Air extends Mesher{
  /** Winding follows the given normals: the material is two-sided and turns them round where the two disagree. */
  tri(a,b,c,col,r,m,n){if(n){const x=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),y=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),z=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(x*x+y*y+z*z<1e-12)return;
      if(x*(n[0][0]+n[1][0]+n[2][0])+y*(n[0][1]+n[1][1]+n[2][1])+z*(n[0][2]+n[1][2]+n[2][2])<0){super.tri(a,c,b,col,r,m,[n[0],n[2],n[1]]);return}}super.tri(a,b,c,col,r,m,n)}
  /** Smooth skin through sections [z, half width, top, bottom, squareness, y centre, x centre]; n points round. */
  loft(S,n,col,r,m,cap){const ring=s=>{const[z,w,t,b,e=2,y=0,x=0]=s,o=[];for(let i=0;i<n;i++){const a=i/n*6.28318,c=Math.cos(a),q=Math.sin(a),k=2/e;o.push([x+Math.sign(c)*Math.abs(c)**k*w,y+Math.sign(q)*Math.abs(q)**k*(q>0?t:b),z])}return o},R=S.map(ring),L=S.length;
    const N=R.map((g,j)=>g.map((p,i)=>{const a=g[(i+1)%n],b=g[(i+n-1)%n],c=R[Math.min(L-1,j+1)][i],d=R[Math.max(0,j-1)][i],u=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],v=[c[0]-d[0],c[1]-d[1],c[2]-d[2]];let q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...q);if(l<1e-9){q=[0,0,j?1:-1];l=1}q=q.map(e=>e/l);const s=S[j],o=(p[0]-(s[6]||0))*q[0]+(p[1]-(s[5]||0))*q[1];return o<0?q.map(e=>-e):q}));
    for(let j=0;j<L-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n,a=R[j][i],b=R[j][k],c=R[j+1][k],d=R[j+1][i],A=N[j][i],B=N[j][k],D=N[j+1][k],E=N[j+1][i];this.tri(a,c,b,col,r,m,[A,D,B]);this.tri(a,d,c,col,r,m,[A,E,D])}
    if(cap)for(let i=1;i<n-1;i++){const g=R[L-1];this.tri(g[0],g[i],g[i+1],col,r,m)}}
  /** Flying surface: root and tip [leading edge z, chord, thickness], from point a to point b [x,y]. Both sides, sharp trailing edge. */
  wing(a,b,ro,ti,ns,nc,col=C,r=PAINT,m=.1){const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy),ux=-dy/l,uy=dx/l,P=[],F=c=>2.6*Math.sqrt(c)*(1-c)*(1-.35*c);
    for(let s=0;s<=ns;s++){const u=s/ns,z=ro[0]+(ti[0]-ro[0])*u,ch=ro[1]+(ti[1]-ro[1])*u,th=(ro[2]+(ti[2]-ro[2])*u)*(s===ns?.35:1),x=a[0]+dx*u,y=a[1]+dy*u,t=[],w=[];for(let k=0;k<=nc;k++){const c=(k/nc)**1.7,h=F(c)*th*.5;t.push([x+ux*h,y+uy*h,z+ch*c]);w.push([x-ux*h,y-uy*h,z+ch*c])}P.push([t,w])}
    const nr=(k,s)=>{const c=(Math.max(.4,k)/nc)**1.7,e=.02,g=(F(Math.min(1,c+e))-F(Math.max(0,c-e)))/(2*e)*ro[2]*.5/ro[1],q=[ux*s,uy*s,-g],L=Math.hypot(...q);return q.map(e=>e/L)};
    for(let s=0;s<ns;s++)for(let k=0;k<nc;k++)for(const f of[0,1]){const g=f?-1:1,p=[P[s][f][k],P[s+1][f][k],P[s+1][f][k+1],P[s][f][k+1]],n=nr(k,g),o=nr(k+1,g),fl=(dx>0)===!f;fl?(this.tri(p[0],p[2],p[1],col,r,m,[n,o,n]),this.tri(p[0],p[3],p[2],col,r,m,[n,o,o])):(this.tri(p[0],p[1],p[2],col,r,m,[n,n,o]),this.tri(p[0],p[2],p[3],col,r,m,[n,o,o]))}
    const T=P[ns];for(let k=0;k<nc;k++)this.quad(T[0][k],T[0][k+1],T[1][k+1],T[1][k],col,r,m)}}
function plane(f){const M=new Air(),n=f?22:8,wn=f?9:3,ws=f?7:2,P=PAINT;
  // fuselage: drooped radome, cockpit, broad lifting body, boom between the engines
  const S=[[-9.6,.02,.02,.02,2,-.22],[-9.1,.17,.17,.17,2,-.2],[-8.2,.40,.38,.38,2,-.14],[-7.1,.60,.56,.55,2,-.06],[-5.9,.76,.70,.70,2.2,0],[-4.4,.92,.82,.80,2.4,.02],[-2.8,1.15,.84,.84,2.8,.03],[-.8,1.55,.80,.80,3.2,.05],[1.8,1.75,.72,.68,3.2,.05],[4.4,1.55,.58,.50,3,.06],[6.6,.95,.40,.34,2.6,.08],[8.3,.34,.24,.22,2,.1],[9.3,.10,.10,.10,2,.1]];
  M.loft(f?S:S.filter((_,i)=>[0,3,5,7,9,11,12].includes(i)),n,C,P,.1,true);
  // canopy and spine
  M.loft(f?[[-6.55,.05,.05,.1,2,.55],[-6.0,.36,.36,.2,2,.52],[-5.2,.47,.62,.2,2,.54],[-4.3,.48,.68,.2,2,.56],[-3.3,.42,.52,.2,2,.6],[-2.6,.32,.32,.2,2,.62]]:[[-6.5,.05,.05,.1,2,.55],[-4.8,.48,.66,.2,2,.55],[-2.7,.32,.32,.2,2,.62]],f?14:6,GLASS,.06,.3);
  M.loft([[-3.0,.36,.42,.2,2.4,.6],[-1,.42,.42,.3,2.6,.6],[3,.34,.3,.3,2.4,.58],[6.5,.12,.12,.2,2,.42]],f?12:5,C,P,.1);
  if(f)for(const z of[-5.55,-4.05])M.loft([[z-.045,.485,.665,.2,2,.555],[z+.045,.49,.675,.2,2,.555]],14,DK,.6,.2);
  for(const s of[-1,1]){const m=f?16:7;
    // intake box running into a round engine
    M.loft([[-3.9,.50,.52,.60,5,-.30,s*1.42],[-2.6,.56,.60,.66,5,-.26,s*1.42],[0,.64,.66,.70,4,-.2,s*1.30],[3,.72,.70,.72,2.6,-.1,s*1.12],[5.6,.70,.70,.70,2,-.02,s*1.02],[7.0,.62,.62,.62,2,0,s*1.02]],m,C,P,.1);
    if(f){M.quad([s*.99,-.84,-3.91],[s*.99,.18,-3.91],[s*1.85,.18,-3.91],[s*1.85,-.84,-3.91],[.003,.003,.003],.9,0);M.loft([[-4.02,.53,.55,.63,5,-.3,s*1.42],[-3.86,.54,.56,.64,5,-.3,s*1.42]],m,DK,.5,.3)}
    // nozzle: petals, dark throat that glows in reheat
    M.loft([[6.95,.60,.60,.60,2,0,s*1.02],[7.4,.58,.58,.58,2,0,s*1.02],[8.05,.44,.44,.44,2,0,s*1.02]],m,ST,.42,.85);M.loft([[8.04,.42,.42,.42,2,0,s*1.02],[7.5,.40,.40,.40,2,0,s*1.02],[7.35,.02,.02,.02,2,0,s*1.02]],m,[.02,.018,.016],HOT,.4);
    // forward-swept wing with a cranked root, wingtip rail, canard, fin, tail stub
    M.wing([s*1.1,.16],[s*3.0,.20],[-3.6,7.0,.34],[1.0,3.5,.26],f?3:1,wn);M.wing([s*3.0,.20],[s*7.35,.34],[1.0,3.5,.26],[-1.35,1.55,.10],ws,wn);
    M.loft([[-2.1,.01,.01,.01,2,.34,s*7.38],[-1.7,.07,.07,.07,2,.34,s*7.38],[.4,.07,.07,.07,2,.34,s*7.38],[.7,.03,.03,.03,2,.34,s*7.38]],f?7:4,DK,.5,.4);
    M.wing([s*.8,.22],[s*3.25,.42],[-5.5,1.75,.14],[-4.0,.62,.05],f?3:1,f?6:2);
    M.wing([s*1.55,.4],[s*2.35,3.05],[3.1,3.5,.24],[5.75,1.35,.08],f?4:1,f?7:2);
    M.wing([s*1.5,0],[s*3.5,-.08],[5.6,2.3,.15],[7.15,.9,.05],f?2:1,f?5:2);
    if(f){for(const x of[3.6,5.2]){M.loft([[.1,.02,.02,.02,2,-.05,s*x],[.6,.09,.11,.11,2,-.05,s*x],[2.6,.09,.11,.11,2,-.05,s*x],[3.3,.02,.02,.02,2,-.05,s*x]],7,C,P,.1)} // flap track fairings
      M.box(s*4.4,-.42,1.0,.06,.24,.8,DK,.6,.2);M.loft([[-1.5,.01,.01,.01,2,-.72,s*4.4],[-1.15,.075,.075,.075,2,-.72,s*4.4],[1.9,.075,.075,.075,2,-.72,s*4.4]],7,[.42,.42,.40],.4,.1,true);for(const q of[-1,1])M.quad([s*4.4,-.72+q*.05,1.4],[s*4.4,-.72+q*.05,1.9],[s*4.4,-.72+q*.32,1.95],[s*4.4,-.72+q*.32,1.7],DK,.5,.3)}}
  if(f){M.tube([[0,-.22,-9.6],[0,-.22,-10.4]],.018,ST,.4,.7,5);M.loft([[-7.3,.05,.05,.05,2,.52,.28],[-7.1,.13,.15,.13,2,.52,.28],[-6.9,.12,.13,.12,2,.5,.28]],8,GLASS,.05,.2,true);M.box(1.02,.36,-6.1,.03,.05,.5,DK,.5,.6)}
  return M.build()}
function chute(){const M=new Air(),n=14,R=[];for(let j=0;j<=5;j++){const a=j/5*1.45,r=Math.sin(a)*3.4,y=6.2+Math.cos(a)*2.5,g=[];for(let i=0;i<n;i++){const b=i/n*6.283,k=1-.05*(i%2)*(j/5);g.push([Math.cos(b)*r*k,y,Math.sin(b)*r*k])}R.push(g)}
  for(let j=0;j<5;j++)for(let i=0;i<n;i++){const k=(i+1)%n,c=(i>>1)%2?[.62,.60,.55]:[.55,.13,.05];M.quad(R[j][i],R[j][k],R[j+1][k],R[j+1][i],c,.8,0)}
  for(let i=0;i<n;i+=2)M.tube([R[5][i],[0,1.1,0]],.012,[.4,.4,.38],.8,0,3);
  M.box(0,.55,0,.20,.34,.14,[.07,.09,.06],.8,0);M.box(0,1.05,0,.13,.14,.14,[.3,.3,.3],.3,.1);for(const s of[-1,1]){M.box(s*.11,-.1,-.12,.08,.4,.09,[.07,.09,.06],.8,0);M.box(s*.2,1.1,0,.05,.3,.05,[.07,.09,.06],.8,0)}return M.build()}

/** aI per instance: seed, damage 0..1, reheat 0..1, side (0 enemy, 1 friend, 2 parachute). */
function skin(){const m=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1,metalness:1});
  m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aRM;attribute vec4 aI;varying vec3 vOP,vON;varying vec2 vRM;varying vec4 vI;').replace('#include <begin_vertex>','#include <begin_vertex>\nvI=aI;vOP=position;vON=normal;vRM=aRM;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
${NOISE}
varying vec3 vOP,vON;varying vec2 vRM;varying vec4 vI;float pD,pS,pE;
float ln(float x,float w){float f=fwidth(x),d=abs(fract(x-.5)-.5);return smoothstep(w+f,w,d)*clamp(w*5./f,0.,1.);}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
{vec3 p=vOP,a=abs(p);float paint=step(abs(vRM.x-.46),.004),fr=step(.5,vI.w);pE=0.;pD=0.;pS=vn3(p*vec3(3.,3.,.8)+vI.x*50.);
if(paint>.5){vec2 q=p.xz*.42+vec2(vI.x*9.,p.y*.3);float tr=abs(fract(q.x*.55+q.y*.31)-.5)+abs(fract(q.y*.47-q.x*.23)-.5);float cm=step(.52,tr);
 vec3 c=fr>.5?mix(vec3(.27,.31,.35),vec3(.15,.19,.235),cm):mix(vec3(.040,.043,.050),vec3(.082,.085,.092),cm);
 if(fr<.5&&vON.y<-.5)c=vec3(.10,.105,.115);
 float top=step(.25,abs(vON.y));
 // marks: wing tips, a stripe along the leading third of the wing, fin caps, collar behind the radome
 float mk=step(6.35,a.x)+step(2.42,p.y)+step(abs(p.z+7.55),.16)*step(a.x,1.);mk+=step(abs(a.x-5.55),.13)*top;mk+=step(abs(p.x*.0+a.x-4.0-(p.z+.2)*-.55),.0);
 vec3 mc=fr>.5?vec3(.02,.085,.30):vec3(.42,.012,.010);float wh=step(abs(a.x-6.27),.08)*top+step(abs(p.y-2.37),.05);c=mix(c,mc,min(mk,1.));c=mix(c,vec3(.62),min(wh,1.)*(fr>.5?1.:.8));
 if(p.z<-7.72)c=fr>.5?vec3(.10):vec3(.018);
 float L=max(ln(p.z*.62+.2,.006)*step(.2,a.x),ln(a.x*.9+.33,.007)*top);c*=1.-.6*L;
 c*=.86+.28*pS;float st=smoothstep(.6,.9,vn3(vec3(p.x*5.,p.y*5.,p.z*.55)));c*=1.-.3*st*smoothstep(-2.,6.,p.z);diffuseColor.rgb=c;}
else if(vI.w<1.5)diffuseColor.rgb*=.8+.4*pS;
if(vI.w<1.5&&vI.y>.01){float n=.6*vn3(p*1.3+vI.x*31.)+.4*vn3(p*4.7+vI.x*13.),e=1.05-vI.y*.72;e-=.18*vI.y*smoothstep(1.,7.,p.z);pD=smoothstep(e-.16,e+.03,n);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),pD*.95);float h=smoothstep(.022,.0,abs(n-e-.05));pE=h*smoothstep(.6,.9,vI.y)*smoothstep(.5,5.5,p.z+2.5*vn3(p*.9+7.))*smoothstep(.56,.74,vn3(p*2.1+vI.x*77.));}
}`).replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(mix(vRM.x*(.85+.35*pS),.95,pD),.05,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=vRM.y*(1.-pD);')
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
if(abs(vRM.x-.31)<.004)totalEmissiveRadiance+=vec3(1.,.36,.09)*(.05+22.*vI.z*vI.z)*step(vI.w,1.5);
totalEmissiveRadiance+=vec3(5.,1.1,.12)*pE*(.6+.4*pS);`)};
  m.customProgramCacheKey=()=>'bandit';return m}

export function createModel(ctx,cap){const mat=skin(),root=new THREE.Group();root.name='bandits';ctx.scene.add(root);
  const mk=(g,n,name,sh)=>{const m=new THREE.InstancedMesh(g,mat,n);m.name=name;m.frustumCulled=false;m.castShadow=sh;m.receiveShadow=true;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);const a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute('aI',a);m.count=0;root.add(m);return m};
  const near=mk(plane(true),cap,'bandit-near',(ctx.q?.detail??1)>0),far=mk(plane(false),cap,'bandit-far',false),par=mk(chute(),3,'bandit-chute',false);
  const all=[near,far,par],M=new THREE.Matrix4(),ONE=new THREE.Vector3(1,1,1),BIG=new THREE.Vector3()/* drawn larger with distance, up to 1.9 times at 1750 m, or it is a dot on a phone */,DOT=new THREE.Vector3(1e-5,1e-5,1e-5),fr=new THREE.Frustum(),ball=new THREE.Sphere(new THREE.Vector3(),11),qi=new THREE.Quaternion(),v=new THREE.Vector3();let warm=3;const LOD=(ctx.q?.detail??1)>0?330:230;
  const put=(m,p,q,a,b,c,d,s=ONE)=>{const i=m.count++;M.compose(p,q,s).toArray(m.instanceMatrix.array,i*16);const e=m.geometry.attributes.aI.array,k=i*4;e[k]=a;e[k+1]=b;e[k+2]=c;e[k+3]=d};
  return{near,far,par,root,triangles:[near,far].map(m=>m.geometry.attributes.position.count/3),warm(){warm=3},
    begin(){for(const m of all)m.count=0;fr.setFromProjectionMatrix(M.multiplyMatrices(ctx.camera.projectionMatrix,ctx.camera.matrixWorldInverse))},
    /** Is it in the picture? Near ones that cast a shadow count as seen. */
    seen(p){ball.center.copy(p);return fr.intersectsSphere(ball)},
    add(b){const d=b.object.position.distanceTo(ctx.camera.position);put(d*(ctx.camera.fov/60)<LOD?near:far,b.object.position,b.object.quaternion,b.seed,b.soot,b.f.ab,b.side==='friend'?1:0,BIG.setScalar(1+.9*Math.min(1,Math.max(0,(d-450)/1300))))},
    chute(p,q,s){if(par.count<3)put(par,p,q,.5,0,0,2,s)},
    end(){if(warm){warm--;v.copy(ctx.camera.position);v.y-=5;for(const m of all)if(!m.count)put(m,v,qi,0,0,0,0,DOT)}for(const m of all){m.visible=m.count>0;if(m.count){m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;const a=m.geometry.attributes.aI;a.clearUpdateRanges();a.addUpdateRange(0,m.count*4);a.needsUpdate=true}}}}}
