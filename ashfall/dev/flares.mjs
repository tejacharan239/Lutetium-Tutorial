// One tap of flares against one missile, real missile and flare physics.  node dev/flares.mjs   Columns: missile from behind, 135, 90, 45 deg, ahead.
import {Missiles,Flares} from '../src/physics/ballistics.js';
import {CollisionWorld} from '../src/physics/collide.js';
import {rng} from '../src/core/rng.js';
import * as THREE from 'three';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),H=1/120,F=V(0,0,-1);
let bad=0;
for(const turn of[0,.35])for(const boost of[0,1])for(const eta of[4,3,2,1.5,1,.7,0]){const row=[];for(const from of[180,135,90,45,0]){let hit=0,n=0,N=200;const r=rng(7+from);
 for(let i=0;i<N;i++){const W=new CollisionWorld({x:0,z:0},(X,Z,o)=>{o.y=0;return o}),Fl=new Flares(24),M=new Missiles(W,Fl,14,r);let res='',jet={position:V(0,400,0),velocity:V(0,0,-190),boost,radius:2.2,alive:true};M.onEnd=(m,w)=>res=w;
  const a=(from+r.range(-20,20))*Math.PI/180,D=r.range(900,2300);const p=V(Math.sin(a)*D,400+r.range(-150,120),-Math.cos(a)*D),dir=jet.position.clone().sub(p).normalize();M.launch(p,dir.clone().multiplyScalar(135),new THREE.Quaternion().setFromUnitVectors(F,dir),jet,'hostile');const m=M.a[0];let done=false,h=0;
  for(let k=0;k<120*12&&!res;k++){h+=turn*H;jet.velocity.set(-Math.sin(h)*190,0,-Math.cos(h)*190);jet.position.addScaledVector(jet.velocity,H);const d=m.position.distanceTo(jet.position),e=d/Math.max(50,m.velocity.clone().sub(jet.velocity).length());
   if(!done&&eta&&e<eta&&d<2400){done=true;for(let i=0;i<5;i++)Fl.add(jet.position,jet.velocity.clone().multiplyScalar(.75).add(V((i-2)*12,-10+Math.abs(i-2)*3,0)))}
   Fl.step(H);M.step(H);}
  if(eta&&!done)continue;n++;if(res==='target')hit++}if(eta>=1.5&&hit/n>.05){bad++}if(!eta&&hit/n<.9)bad++;row.push(`${(100*hit/n).toFixed(1)}%`)}console.log(`${turn?'turning ':'straight'} ${boost?'boost':'     '} ${eta?'flares '+eta+' s before':'no flares'}: hit ${row.join('  ')}`)}
console.log(bad?bad+' FAILED':'ok: one tap 1.5 s or more before impact lets fewer than 1 in 20 through');process.exit(bad?1:0);
