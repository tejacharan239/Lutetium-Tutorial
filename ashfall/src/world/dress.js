// Street dressing of one tile: traffic, wrecks, trees, lamps, rubble, yards, forest, fires. Pure (no three.js), deterministic per road piece / block.
import {rng,hash,clamp,lerp} from '../core/rng.js';
import {TILE,inAirport} from '../core/map.js';
import {CONC,STEEL,RUST,GLOW,GLASS,DARK,BLINK,Bag,Rig} from './rig.js';
import {CARCOL} from './obstacles.js';
import {SEED,WATER_Y,BEACH,land,height,inside,onRoad,roadCoord,power,vnoise,districtType,riverAt,heading,area,RIVER} from './plan.js';
import {LAMP} from './roads.js';
const LEN={sedan:4.7,suv:4.9,van:5.6,bus:12.2,truck:15.5,tank:8},STEELC=[.13,.14,.14];
const JAM={core:.95,west:.8,mid:.7,old:.42,ruin:.4,port:.34,ind:.42,res:.36,sub:.2};
const BUSC=[[.5,.5,.48],[.35,.05,.03],[.5,.34,.04],[.07,.12,.2]],TRC=[[.6,.6,.58],[.45,.45,.43],[.1,.14,.22],[.34,.07,.04]];

// Fires of a tile (all lods): burning buildings, structure fires, one street fire now and then.
export function tileFires(C,ix,iz){const t=C.tiles.get(ix+','+iz),F=[];if(!t)return F;const r=rng(hash(SEED,60,ix,iz));if(t.st)F.push(...t.st.fires);let smoky=F.filter(f=>f.smoke).length;
  const X=(ix+.5)*TILE,Z=(iz+.5)*TILE,dt=districtType(X,Z),cap=F.length+(dt==='ruin'?4:dt==='core'||dt==='mid'||dt==='west'?2:1),p=dt==='ruin'?.42:dt==='sub'?.12:.3;let own=0;
  for(const b of t.buildings)if(F.length<cap&&b.damage>.55&&!b.obstacle&&b.top>9&&r.chance(p)){const T=b.tiers[0],big=!smoky&&own===0&&r.chance(dt==='sub'||dt==='res'?.22:.42),c=Math.cos(b.yaw),s=Math.sin(b.yaw);own++;
      if(b.top<22||r.chance(.4)){const q=b.tiers[b.tiers.length-1];F.push({x:b.x+q.ox*c+q.oz*s,y:b.ruin?Math.min(b.ruin.y+3,q.y1):q.y1,z:b.z-q.ox*s+q.oz*c,size:r.range(6,12),smoke:big})}
      else{const k=r.sign(),y=T.y1*r.range(.3,.85),x=k*(T.w/2+.3)+T.ox-(b.lean||0)*y,z=T.oz+r.range(-.3,.3)*T.d;F.push({x:b.x+x*c+z*s,y,z:b.z-x*s+z*c,size:r.range(5,10),smoke:big})}if(big)smoky++}
  const w=wreck(C,t,ix,iz);if(w)F.push({x:w[0],y:.6,z:w[1],size:w[4],smoke:!smoky&&w[5]});return F}
// where the tile's pile-up is: [x,z,road,s,size,smoke,lat]
function wreck(C,t,ix,iz){const r=rng(hash(SEED,61,ix,iz));if(!r.chance(.34))return null;const S=t.strips.filter(s=>s.road.cls==='A'||s.road.cls==='B'||s.road.cls==='C');if(!S.length)return null;const s=r.pick(S),x0=ix*TILE,z0=iz*TILE;
  for(let i=0;i<14;i++){const u=r.range(s.s0,s.s1);const c=roadCoord(s.road,x0+200,z0+200)[0],q=clamp(u,c-190,c+190),l=(s.road.cls==='C'?5:12)*r.sign(),p=onRoad(s.road,q,l);if(p[0]>x0+8&&p[0]<x0+392&&p[1]>z0+8&&p[1]<z0+392&&inside(s.p,p[0],p[1],3)&&land(p[0],p[1])>12&&!inAirport(p[0],p[1],20)&&!C.noTraffic.some(n=>n.R?n.R===s.road&&q>n.s0-12&&q<n.s1+12:Math.hypot(n[0]-p[0],n[1]-p[1])<n[2]+16))return[p[0],p[1],s.road,q,r.range(4,8),r.chance(.4),l]}return null}

export function dressTile(...a){const g=dressSteps(...a);let r;do r=g.next();while(!r.done);return r.value}
// Generator: yields between road pieces, blocks and rows of trees so that a tile can be dressed over several frames.
export function* dressSteps(C,ix,iz){
  const x0=ix*TILE,z0=iz*TILE,x1=x0+TILE,z1=z0+TILE,bag=new Bag(),colliders=[],t=C.tiles.get(ix+','+iz)||{buildings:[],blocks:[],strips:[]};
  const ins=(x,z)=>x>=x0&&x<x1&&z>=z0&&z<z1;
  const g=new Rig({bag:{add(k,x,y,z,...a){if(ins(x,z))bag.add(k,x,y,z,...a)}},colliders:{push(c){if(ins(c.x,c.z))colliders.push(c)}},fires:[]});g.kind='prop';
  const nt=C.noTraffic.filter(n=>n.R||Math.abs(n[0]-x0-200)<300&&Math.abs(n[1]-z0-200)<300),free=(R,s,u,x,z,m=0)=>!nt.some(n=>n.R?n.R===R&&s>n.s0-m&&s<n.s1+m&&Math.abs(u)<n.u:Math.hypot(n[0]-x,n[1]-z)<n[2]+m)&&!inAirport(x,z,1)&&land(x,z)>(z<BEACH.z?BEACH.w+4:4);
  const scorch=(x,z,s,a)=>g.put('scorch',x,0,z,x*7,s,1,s,null,a);
  // local frame: x = lateral on road R, -z = along
  const on=(R,s)=>g.frame(R.x+R.dx*s,R.z+R.dz*s,heading(R.dx,R.dz));
  const car=(r,ty,R,s,u,yaw,ruin,o={})=>{const p=onRoad(R,s,u),burnt=o.burnt??r.chance(ruin?.5:.11),lit=!burnt&&r.chance(ruin?.06:.34),c=ty==='bus'?r.pick(BUSC):ty==='truck'?r.pick(TRC):r.pick(CARCOL),st=burnt?1+r()*.9:lit?2:0;if(!ins(p[0],p[1])||!free(R,s,u,p[0],p[1],o.m||0))return;
    on(R,s);g.put(ty,u,o.y||0,0,yaw,1,1,1,c,st,0,o.roll||0);if(burnt)scorch(u,0,LEN[ty]*1.7,.85);else if(lit)g.put('glow',u-Math.sin(yaw)*(LEN[ty]/2+5),.06,-Math.cos(yaw)*(LEN[ty]/2+5),yaw,6,1,15,[1,.62,.3],.16);
    if(ty==='bus'||ty==='truck'||ty==='tank'){const H=ty==='bus'?3.2:ty==='truck'?4:2.6;g.solid(u,H/2,0,ty==='tank'?3.6:2.6,H,LEN[ty],yaw)}};
  const tree=(r,x,z,sc,dead,y=0)=>{if(dead)g.put('treeB',x,y,z,r()*6.28,sc,sc*r.range(.8,1.1),sc,null,r.chance(.6)?1:0);else{const q=r.range(.7,1.1),h=r.range(.8,1.25);g.put('treeA',x,y,z,r()*6.28,sc*r.range(.9,1.15),sc*r.range(.85,1.1),sc,[q*h,q,q*.8],0)}};
  const pick=(r,port)=>{const x=r();return port?(x<.3?'sedan':x<.45?'suv':x<.6?'van':'truck'):x<.55?'sedan':x<.83?'suv':x<.94?'van':x<.975?'bus':'truck'};

  // ---------------------------------------------------------------- roads
  for(const S of t.strips){const R=S.road,cls=R.cls,ruin=S.t==='ruin',A=cls==='A',av=A||cls==='B'||cls==='P'||cls==='F';if(cls==='L'||cls==='R')continue;const cu=roadCoord(R,x0+200,z0+200),c=cu[0];if(!S.pieces)continue;
    let pi=-1;for(const[a,b]of S.pieces){pi++;if(b<c-300||a>c+300)continue;yield;const mid=onRoad(R,clamp(c,a,b),0),dt=av?districtType(...onRoad(R,(a+b)/2,0)):S.t,r=rng(hash(SEED,70,S.id,pi)),j=JAM[dt],flow=.35+.9*vnoise(mid[0]/700+(R.i||0),mid[1]/700+5),rn=dt==='ruin';
      const pw=power(...onRoad(R,(a+b)/2,0));
      if(av){const s0=cls==='A'?3:cls==='F'?9:2,n=cls==='F'?4:5,lw=(cls==='F'?14:17)/n,dens=Math.min(.93,j*flow);
        for(const k of[-1,1]){const dir=k>0?0:Math.PI,out=r.chance(.5)?1.2:.5;for(let l=0;l<n;l++){let s=a+8+r()*10;const u=k*(s0+.5+lw*(l+.5));while(s<b-9){const ty=pick(r,dt==='port'),L=LEN[ty],go=r.chance(dens*out),q=r(),o=r.range(-1,1);if(go){car(r,ty,R,s+L/2,u+o*.3,dir+(q<(rn?.35:.08)?o*.7:o*.035),rn);s+=L+r.range(1.5,6)}else s+=L+r.range(4,17)}}
          if(A){let s=a+7;while(s<b-8){const ty=r.chance(.9)?r.pick(['sedan','suv','sedan','van']):'truck',L=LEN[ty];if(r.chance(.5))car(r,ty,R,s+L/2,k*37.6,(r.chance(.5)?0:Math.PI)+r.range(-.03,.03),rn);s+=L+r.range(1,4)}}}
        // lamps, trees on the green strips
        const[sp,lu]=LAMP[cls];for(let i=Math.ceil(a/sp-.5);(i+.5)*sp<b;i++){const s=(i+.5)*sp;for(const k of[-1,1]){const p=onRoad(R,s,k*lu),ok=ins(p[0],p[1])&&free(R,s,k*lu,p[0],p[1]),fall=r.chance(rn?.4:.04),lit=pw&&r.chance(.93);if(!ok)continue;on(R,s);if(fall)g.put('lamp',k*lu,.4,0,s,1,1,1,STEELC,0,0,1.5);else{g.put('lamp',k*lu,0,0,k>0?0:Math.PI,1,1,1,STEELC,lit?3:0);g.solid(k*lu,5.6,0,.3,11.2,.3)}}}
        if(cls!=='F')for(let s=a+9;s<b-6;s+=r.range(9,14)){for(const k of[-1,1]){const u=k*(A?24.6:cls==='B'?23.4:25),q=r.range(.75,1),dead=r.chance(rn?.85:.36),sk=r.chance(.72),p=onRoad(R,s,u);if(!sk||!ins(p[0],p[1])||!free(R,s,u,p[0],p[1],2)||Math.abs(((s/sp)%1+1)%1-.5)<.09)continue;on(R,s);tree(r,u,0,q,dead);g.solid(u,2.6,0,.6,5.2,.6)}}
        if(cls==='P'||dt==='ind'||dt==='port')for(let s=a+2;s<b-2;s+=3.95){const p=onRoad(R,s,0);if(ins(p[0],p[1])&&free(R,s,0,p[0],p[1],2)){on(R,s);g.put('jersey',0,.12,0,r.range(-.02,.02))}}
        // signals at both ends, rubble, craters
        for(const[e,q]of[[a-2.5,1],[b+2.5,-1]])for(const k of[-1,1]){const u=k*(A?22.4:21),p=onRoad(R,e,u);if(r.chance(.12)||cls==='F')continue;if(!ins(p[0],p[1])||!free(R,e,u,p[0],p[1]))continue;on(R,e);g.put('signal',u,.1,0,k>0?0:Math.PI,1,1,1,STEELC,pw?2:0);g.solid(u,3.2,0,.3,6.4,.3)}
        for(let i=0,n=rn?9:3;i<n;i++){const s=r.range(a,b),u=r.range(-R.hs,R.hs),q=r.range(.8,rn?3.2:2);const p=onRoad(R,s,u);if(ins(p[0],p[1])&&free(R,s,u,p[0],p[1])){on(R,s);g.put('rubbleB',u,0,0,r()*6,q,q*r.range(.35,.7),q)}}
        for(let i=0,n=rn?r.int(1,3):r.chance(.16)?1:0;i<n;i++){const s=r.range(a+8,b-8),u=r.range(-19,19),q=r.range(3.5,8),p=onRoad(R,s,u);if(ins(p[0],p[1])&&free(R,s,u,p[0],p[1],8)){on(R,s);g.put('crater',u,.01,0,r()*6,q,q*.32,q);scorch(u,0,q*4.6,.95)}}
        if(!rn&&r.chance(.07)&&cls==='A'){const s=a+18;for(let i=0;i<9;i++)if(i!==4){const p=onRoad(R,s,-19+i*4.6);if(free(R,s,0,p[0],p[1],6)){on(R,s);g.put('jersey',-19+i*4.6,0,0,Math.PI/2+r.range(-.08,.08))}}for(const u of[-12,12])car(r,'tank',R,s+10,u,r.range(-.25,.25)+Math.PI,false,{burnt:r.chance(.25)})}
        if((cls==='P'||cls==='B')&&b-a>120&&r.chance(.35)){const s=(a+b)/2,p=onRoad(R,s,0);if(free(R,s,0,p[0],p[1],30)){on(R,s);for(const u of[1,21.5]){g.box(u,4.1,0,.45,8.2,.45,STEEL,STEELC);g.solid(u,4.1,0,.5,8.2,.5)}for(const y of[7.2,8.2])g.beam(1,y,0,21.5,y,0,.18,.18,STEEL,STEELC);g.solid(11.2,8,0,21,2.6,.8);for(const u of[6,15])g.put('panel',u,8.1,.35,0,7.4,2.6,1,[r.int(0,2),0,0],pw?1:.05)}}}
      else{ // ordinary streets: parked cars, some traffic, lamps, trees
        const W=R.hs;for(const k of[-1,1]){let s=a+6+r()*8;while(s<b-6){const ty=r.pick(['sedan','suv','sedan','van']),L=LEN[ty];if(r.chance(dt==='sub'?.22:.42))car(r,ty,R,s+L/2,k*(W-1.35),(r.chance(.7)?(k>0?0:Math.PI):(k>0?Math.PI:0))+r.range(-.03,.03),rn);s+=L+r.range(1,9)}
          if(cls==='C'||r.chance(.5)){let q=a+8+r()*30;while(q<b-9){const ty=pick(r,dt==='port'),L=LEN[ty];if(r.chance(cls==='C'?.5*flow:.2*flow))car(r,ty,R,q+L/2,k*(cls==='C'?4.5:2.2),(k>0?0:Math.PI)+r.range(-.05,.05),rn);q+=L+r.range(4,34)}}}
        const[sp,lu]=LAMP[cls];for(let i=Math.ceil(a/sp-.5);(i+.5)*sp<b;i++){const s=(i+.5)*sp,k=i&1?1:-1,p=onRoad(R,s,k*(lu+.9)),lit=pw&&r.chance(.9);if(!ins(p[0],p[1])||!free(R,s,lu,p[0],p[1])||r.chance(rn?.5:.05))continue;on(R,s);g.put('lamp',k*(lu+.9),.1,0,k>0?0:Math.PI,.9,.74,.9,STEELC,lit?3:0);g.solid(k*(lu+.9),4.1,0,.3,8.2,.3)}
        if(dt!=='port'&&dt!=='ind'&&dt!=='old')for(let s=a+5;s<b-5;s+=r.range(13,24))for(const k of[-1,1]){const u=k*(W+1.3),q=r.range(.6,.95),dead=r.chance(rn?.85:.3),go=r.chance(.62),p=onRoad(R,s,u);if(go&&ins(p[0],p[1])&&free(R,s,u,p[0],p[1])){on(R,s);tree(r,u,0,q,dead)}}}}}
  yield;
  const w=wreck(C,t,ix,iz);if(w){const[x,z,R,s,,,l]=w,r=rng(hash(SEED,62,ix,iz));for(let i=0,n=r.int(3,6);i<n;i++)car(r,r.pick(['sedan','suv','van','sedan','bus']),R,s+r.range(-9,9),l+r.range(-5,5),r()*6.28,true,{burnt:r.chance(.75),roll:r.chance(.15)?Math.PI:0});on(R,s);for(let i=0;i<3;i++)g.put('rubbleB',l+r.range(-7,7),0,r.range(-9,9),r()*6,r.range(1,2),r.range(.6,1.2),r.range(1,2));scorch(l,0,17,.9)}

  // ---------------------------------------------------------------- blocks
  const inTileBlocks=t.blocks;for(const b of inTileBlocks){yield;const r=rng(hash(b.seed,3)),ruin=b.t==='ruin';let bx0=1e9,bx1=-1e9,bz0=1e9,bz1=-1e9;for(const q of b.p){bx0=Math.min(bx0,q[0]);bx1=Math.max(bx1,q[0]);bz0=Math.min(bz0,q[1]);bz1=Math.max(bz1,q[1])}
    g.frame(0,0,0);const spots=(n,m,f)=>{for(let i=0;i<n;i++){const x=r.range(bx0,bx1),z=r.range(bz0,bz1);if(inside(b.p,x,z,m)&&land(x,z)>(z<BEACH.z?BEACH.w+6:9)&&!t.buildings.some(e=>Math.abs(e.x-x)<e.r+2&&Math.abs(e.z-z)<e.r+2&&near(e,x,z,2.2)))f(x,z)}};
    if(b.site){ // car parks and trees around the big sites
      const[sx,sz,l,w,an]=b.site,dx=Math.cos(an),dz=Math.sin(an);if(b.kind==='stadium'){g.frame(sx,sz,0);for(let i=-9;i<=9;i++)for(let k=-34;k<=34;k++){const x=i*21.5,z=k*2.9,go=r.chance(.5),c=r.pick(CARCOL),t=r.pick(['sedan','suv','sedan','van']),e=r.chance(.12);if((x/172)**2+((k*6)/144)**2<1.06||!go)continue;const Z=k*6;if(Math.abs(Z)<205&&Math.abs(x)<203)g.put(t,x+r.range(-.3,.3),.15,Z,1.57+(r.chance(.3)?Math.PI:0),1,1,1,c,e?1.4:0)}for(let i=0;i<34;i++){const a=i/34*6.283;tree(r,Math.cos(a)*190,Math.sin(a)*176,1,r.chance(.4))}}
      else if(b.kind!=='park'&&b.kind!=='tanks')for(let i=0;i<40;i++){const u=r.range(-l/2,l/2),v=(r.chance(.5)?1:-1)*(w/2-r.range(4,9));g.frame(sx+dx*u-dz*v,sz+dz*u+dx*v,0);tree(r,0,0,r.range(.8,1.1),r.chance(.45))}continue}
    const A=b.A;
    if(b.kind==='park'||b.kind==='island')spots(Math.min(46,A/260),3,(x,z)=>tree(r,x,z,r.range(.9,1.4),r.chance(ruin?.9:.42)));
    else if(b.kind==='quay')spots(Math.min(12,A/500),4,(x,z)=>tree(r,x,z,r.range(.7,1),r.chance(.4)));
    else if(b.kind==='yard'||b.kind==='gap'&&(b.t==='port'||b.t==='ind')){let d=[1,0],bl=0;b.p.forEach((q,i)=>{const e=b.p[(i+1)%b.p.length],l=Math.hypot(e[0]-q[0],e[1]-q[1]);if(l>bl){bl=l;d=[(e[0]-q[0])/l,(e[1]-q[1])/l]}});const yaw=Math.atan2(d[0],d[1]),nx=-d[1],nz=d[0],c=b.c;
      for(let i=-6;i<=6;i++)for(let k=-7;k<=7;k++){const go=r.chance(b.kind==='yard'?.62:.3),x=c[0]+d[0]*i*13.4+nx*(k*2.7+Math.floor((k+7)/4)*7-10),z=c[1]+d[1]*i*13.4+nz*(k*2.7+Math.floor((k+7)/4)*7-10);if(!go)continue;let ok=land(x,z)>14&&!t.buildings.some(e=>near(e,x,z,8));for(const[p,q]of[[7,1.6],[-7,1.6],[7,-1.6],[-7,-1.6]])if(!inside(b.p,x+d[0]*p+nx*q,z+d[1]*p+nz*q,1.5))ok=false;const n=r.int(1,4);if(ok&&!C.gates.some(G=>Math.hypot(G.X-x,G.Z-z)<300&&lat(G,x,z)<G.w/2+3))stack(g,r,x,z,yaw,n)}}
    else if(b.kind==='gap'){spots(9,6,(x,z)=>{const c=r.pick(CARCOL),k=r.pick(['sedan','suv','van']);g.put(k,x,.15,z,r.pick([0,1.57,3.14,4.71])+heading(b.e[0]?.dx||0,b.e[0]?.dz||1),1,1,1,c,r.chance(ruin?.6:.2)?1.4:0)});if(ruin)spots(8,8,(x,z)=>{const s=r.range(7,15);g.put(r.chance(.5)?'rubbleA':'rubbleB',x,0,z,r()*6,s,s*r.range(.4,.8),s)})}
    else if(b.t==='res'||b.t==='sub'||b.t==='mid')spots(b.t==='mid'?3:b.t==='sub'?13:9,5,(x,z)=>tree(r,x,z,r.range(.6,1.1),r.chance(.3)))}
  // big park: jittered grid inside the tile
  const P=C.plan.sites.park;if(P){const r=rng(hash(SEED,63,ix,iz));for(let i=0;i<15;i++){yield;for(let k=0;k<15;k++){const x=x0+(i+r())*26.6,z=z0+(k+r())*26.6,d=r(),s=r.range(.9,1.5),q=r();if(inside(P.p,x,z,5)&&vnoise(x/120,z/120)>.3&&Math.hypot(x-P.site[0],z-P.site[1])>34){g.frame(0,0,0);tree(r,x,z,s,q<.8)}}}}
  yield;
  // rubble at the foot of damaged buildings
  for(const b of t.buildings)if(b.damage>.5&&b.top>12&&!b.obstacle){const r=rng(b.seed),q=b.tiers[0],k=r.sign(),s=r.range(4.5,9)*(b.top>40?1.3:1),z=q.oz+r.range(-.3,.3)*q.d,x=q.ox+k*(q.w/2+.6);g.frame(b.x,b.z,b.yaw);const X=g.wx(x,z),Z=g.wz(x,z);if(land(X,Z)<12||inAirport(X,Z,8)||C.gates.some(G=>G.y-G.h/2<5&&Math.hypot(G.X-X,G.Z-Z)<270&&lat(G,X,Z)<G.w/2+s))continue;g.put('rubbleA',x,0,z,r()*6,s,s*r.range(.45,.8),s);g.solid(x,s*.2,z,s*1.1,s*.4,s*1.1);if(r.chance(.5))g.put('rubbleB',x+k*s*.6,0,z+r.range(-6,6),r()*6,s*.7,s*.5,s*.7)}
  // roof billboards
  for(const b of t.buildings)if(b.row===0&&b.top>14&&b.top<52&&b.tiers.length===1&&b.damage<.4&&!b.obstacle&&(b.seed&15)<3){const r=rng(b.seed+1),q=b.tiers[0],w=r.range(9,13),k=r.sign();g.frame(b.x,b.z,b.yaw);const x=k*(q.w/2-3);g.put('panel',x,q.y1+4.4,q.oz,k*Math.PI/2,w,w*.42,1,[r.int(3,7),0,0],b.lit>.03?1:.03);for(const e of[-1,0,1])g.beam(x-k*.6,q.y1,q.oz+e*w*.36,x-k*.6,q.y1+4,q.oz+e*w*.36,.2,.2,STEEL,STEELC)}
  // boats on river and bay
  {const r=rng(hash(SEED,64,ix,iz));g.frame(0,0,0);for(let i=0;i<2;i++){const x=x0+r()*TILE,z=z0+r()*TILE,k=r.chance(.35),q=r();if(land(x,z)>-28||r.chance(.45)||x>9000)continue;const v=riverAt(x,z),riv=v.d<v.half&&x<3900;if(C.gates.some(G=>Math.hypot(G.X-x,G.Z-z)<330&&lat(G,x,z)<G.w/2+22))continue;const yaw=riv?heading(v.dx,v.dz)+(q<.5?Math.PI:0):q*6.28,f=r.chance(.28);if(k&&(!riv||v.half-v.d>24)){g.put('barge',x,WATER_Y,z,yaw,1,1,1,null,0);g.solid(x,0,z,9,5,38,yaw)}else g.put('boat',x,WATER_Y,z,yaw,1,1,1,r.pick([[.6,.6,.58],[.12,.05,.035],[.05,.09,.14]]),f?1.4:r.chance(.5)?2:0,0,f?.16:0)}}
  // hills: scrub and wood
  if(x0<-5800||z1>7850){const r=rng(hash(SEED,65,ix,iz));g.frame(0,0,0);for(let i=0;i<15;i++){yield;for(let k=0;k<15;k++){const x=x0+(i+r())*26.6,z=z0+(k+r())*26.6,s=r.range(1,1.8),q=r(),v=vnoise(x/260+3,z/260);if(x>-5920&&z<7920||v<.42||land(x,z)<30)continue;const y=height(x,z);if(y<1||x<-6500&&y<58&&Math.abs(z+2480)<700)continue;const sl=Math.abs(height(x+8,z)-y)+Math.abs(height(x,z+8)-y);if(sl<9)tree(r,x,z,s,q<.3,y-.3)}}}
  return{bag,colliders,fires:tileFires(C,ix,iz)}}
const lat=(G,x,z)=>Math.abs((x-G.X)*Math.cos(G.heading)-(z-G.Z)*Math.sin(G.heading));
function near(b,x,z,m){const c=Math.cos(b.yaw),s=Math.sin(b.yaw),dx=x-b.x,dz=z-b.z,u=dx*c-dz*s,v=dx*s+dz*c;return b.tiers.some(t=>Math.abs(u-t.ox)<t.w/2+m&&Math.abs(v-t.oz)<t.d/2+m)}
function stack(g,r,x,z,yaw,n){const C=[[.05,.12,.25],[.3,.06,.03],[.06,.18,.1],[.42,.2,.03],[.35,.35,.33],[.16,.17,.18]];g.frame(0,0,0);for(let i=0;i<n;i++)g.put('container',x,.15+i*2.6,z,yaw+r.range(-.01,.01),1,1,1,r.pick(C),r.chance(.08)?1.3:0);g.solid(x,.15+n*1.3,z,2.5,n*2.6,12.2,yaw)}
