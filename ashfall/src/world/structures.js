// Everything built that is not an ordinary building: bridges, freeway, railway, port, stadium, dam, masts, fly-through gates. Pure maths.
// Output is sorted into 400 m tiles: {bag, colliders, fires, buildings, gates}, absolute coordinates.
import {rng,hash,lerp,clamp,smooth} from '../core/rng.js';
import {TILE} from '../core/map.js';
import {Bag,Rig,CONC,STEEL,RUST,GLOW,GLASS,DARK,BLINK,BLACK} from './rig.js';
import {KINDS,FLOOR,CARCOL,trussSpan,deck,lattice,boom,hazard,paint} from './obstacles.js';
import {AVENUES,plan,land,height,heading,onRoad,roadCoord,riverAt,inside,centroid,SEED,DAM,RES_Y,SITES,DOCKS,WATER_Y} from './plan.js';
import {building,colliders} from './massing.js';
const cC=[.27,.255,.235],cD=[.17,.16,.15],cRoad=[.04,.04,.042],cRed=[.9,.05,.02],cWarm=[1,.55,.22],cWhite=[.8,.9,1],cStone=[.33,.3,.25];
export const tileKey=(x,z)=>Math.floor(x/TILE)+','+Math.floor(z/TILE);

export function buildStructures(){const pl=plan(),tiles=new Map(),forced=[],gates=[],landmarks=[],road={},noTraffic=[];for(const a of AVENUES)road[a.id]=a;
  const T=(x,z)=>{const k=tileKey(x,z);let t=tiles.get(k);if(!t)tiles.set(k,t={bag:new Bag(),colliders:[],fires:[],buildings:[],gates:[]});return t};
  const BIG=new Set(['box','cyl','cone','tail','tankcyl','ship','traincar','barge']);
  const out={bag:{add(type,x,y,z,yaw,p,ro,sx,sy,sz,...c){if(type==='box'){const a=[sx,sy,sz].sort((a,b)=>a-b);if(a[1]<.5)type='fine'}T(x,z).bag.add(type,x,y,z,yaw,p,ro,sx,sy,sz,...c)}},
    colliders:{push(c){T(c.x,c.z).colliders.push(c)}},fires:{push(f){T(f.x,f.z).fires.push(f)}},
    lean:{push(e){const b=building(e.x,e.z,e.yaw,{...e,id:hash(SEED,77,Math.round(e.x*8),Math.round(e.z*8)+e.tiers[0].y0)});put(b)}}};
  const put=b=>{forced.push(b);T(b.x,b.z).buildings.push(b)};
  const g=new Rig(out);g.kind='obstacle';
  const gate=(kind,x,z,y,w,h,hd,ref)=>{const o={id:gates.length,X:x,Z:z,y,w,h,heading:hd,kind};gates.push(o);T(x,z).gates.push(o);return o};
  const mark=(name,X,Z,kind)=>landmarks.push({name,X,Z,kind});
  // frame with local x along a road, local z = its lateral axis
  const along=(R,s,u=0)=>{const p=onRoad(R,s,u);return g.frame(p[0],p[1],Math.atan2(-R.dz,R.dx))};
  const ref=kind=>(g.ref={kind});
  const bins=new Map();for(const b of pl.blocks){let a=1e9,c=-1e9,d=1e9,e=-1e9;for(const q of b.p){a=Math.min(a,q[0]);c=Math.max(c,q[0]);d=Math.min(d,q[1]);e=Math.max(e,q[1])}for(let i=Math.floor(a/250);i<=Math.floor(c/250);i++)for(let j=Math.floor(d/250);j<=Math.floor(e/250);j++){const k=i*1000+j;let l=bins.get(k);if(!l)bins.set(k,l=[]);l.push(b)}}
  const blockAt=(x,z,m=0)=>(bins.get(Math.floor(x/250)*1000+Math.floor(z/250))||[]).find(b=>inside(b.p,x,z,m));
  const inBlock=(x,z,yaw,w,d)=>{const c=Math.cos(yaw),s=Math.sin(yaw);let B=null;for(const p of[-1,1])for(const q of[-1,1]){const X=x+p*w/2*c+q*d/2*s,Z=z-p*w/2*s+q*d/2*c,b=blockAt(X,Z,1.5);if(!b||b.site||B&&b!==B||land(X,Z)<8)return null;B=b}return B};

  // ------------------------------------------------------------ gates on avenues
  const GATES=[['A1',-2850,'crane'],['A1',-800,'skybridge'],['A1',-190,'gate'],['A1',2650,'airship'],['A1',3500,'crane'],['A1',4500,'skybridge'],
    ['A2',850,'skybridge'],['A2',1500,'crane'],['A2',2560,'toppled'],['A2',3720,'gantry'],
    ['A3',800,'gate'],['A3',1500,'crane'],['A3',2640,'toppled'],['A3',3520,'skybridge'],['A3',4950,'pylons'],
    ['A7',-1650,'crane'],['A7',-950,'pylons'],['A7',500,'skybridge'],['A7',2330,'toppled'],['A7',2900,'gate'],['A7',3420,'toppled'],
    ['A4',560,'crane'],['A4',1080,'airliner'],['A4',1620,'crane'],['A6',-1330,'skybridge'],['A6',900,'skybridge'],['A5',-1500,'pylons'],['A8',-300,'pylons'],['A9',-3900,'pylons'],['AB',-600,'pylons']];
  for(const[id,s0,kind]of GATES){const R=road[id],hw=R.hs+R.sw,K=KINDS[kind],hd=heading(R.dx,R.dz),r=rng(hash(SEED,40,R.i,s0+9000));let done=false;
    for(let t=0;t<90&&!done;t++){const env={hw,gw:kind==='gate'?35:33,gh:22,type:'core',water:false,rail:0},o=K.plan(r,env);if(!o||o.gap.w<30||o.gap.h<20.2)continue;const s=s0+(t&1?1:-1)*Math.ceil(t/2)*7,q=o.req||{},need=[];
      for(const k of[-1,1])if(q.towers||q.roofs||q.tower===k)need.push(k);
      const sl=t>44?.8:1,D=(o.D>30?46:Math.max(38,o.D+12))*sl,dep=(q.roofs?40:42)*sl,P=onRoad(R,s,0);let ok=land(P[0],P[1])>60;const bl=[];for(const k of need){const c=onRoad(R,s,k*(hw+dep/2)),b=inBlock(c[0],c[1],hd,dep,D);if(!b)ok=false;bl.push([k,c,b])}
      if(q.empty){const c=onRoad(R,s,q.empty*(hw+22));if(!inBlock(c[0],c[1],hd,42,34))ok=false}if(!ok)continue;done=true;const rr=rng(hash(SEED,41,R.i,s0+9000));
      for(const[k,c,b]of bl){const h=q.towers?q.towers*rr.range(1,1.2):q.roofs?q.roofs:q.h;const st=q.roofs?'brick':rr.pick(['glass','concrete','glass']),tiers=[{y0:0,y1:h,w:dep,d:D,ox:0,oz:0}];if(!q.roofs)tiers.push({y0:h,y1:h+6,w:dep*.5,d:D*.5,ox:0,oz:0});
        put(building(c[0],c[1],hd,{id:hash(SEED,42,Math.round(c[0]),Math.round(c[1])),row:0,style:st,damage:q.tower?.7:.1,lit:b.pw?rr.range(.2,.4):.02,tiers}))}
      g.frame(P[0],P[1],hd);g.ref={kind};K.build(g,o,rr,env);g.kind='obstacle';const c=onRoad(R,s,o.gap.u);gate(kind,c[0],c[1],o.gap.y,o.gap.w,o.gap.h,hd);g.ref.gate=gates[gates.length-1];g.ref=null;noTraffic.push([P[0],P[1],kind==='airliner'?46:kind==='toppled'?30:15])}
    if(!done)console.warn('world: no room for gate',id,s0,kind)}

  // ------------------------------------------------------------ elevated roads. y(s) = deck underside, along road R from s0 to s1
  const cars=(R,s0,s1,yf,D,r,dens)=>{for(let s=s0;s<s1;s+=11)for(const u of[-D*.36,-D*.18,D*.18,D*.36])if(r.chance(dens)){along(R,s+r.range(-3,3),u);const t=r.pick(['sedan','suv','sedan','van','truck','bus']),b=r.chance(.25);if((t==='truck'||t==='bus')&&Math.abs(u)<D*.2)continue;g.put(t,0,yf(s)+1.66,0,(u<0?-Math.PI/2:Math.PI/2)+r.range(-.05,.05),1,1,1,r.pick(CARCOL),b?1+r()*.9:r.chance(.4)?2:0)}};
  function elevated(R,s0,s1,yf,D,o={}){const r=rng(hash(SEED,50,R.i??1,Math.round(s0))),n=Math.max(1,Math.round((s1-s0)/36)),p=(s1-s0)/n,col=o.col||cC;
    for(let i=0;i<n;i++){const a=s0+p*i,b=a+p,ya=yf(a),yb=yf(b),m=(a+b)/2,lp=onRoad(R,m,0);if(o.broken&&o.broken.includes(i)){along(R,m);const l=p*.98;g.box(3,ya*.42,0,l,.6,D*.95,CONC,cC,true,0,0,-Math.atan2(ya-3,p*.9));g.box(3,ya*.42+.4,0,l,.1,D*.88,DARK,cRoad,false,0,0,-Math.atan2(ya-3,p*.9));continue}
      along(R,m);const x0=a-m-.05,x1=b-m+.05;g.beam(x0,ya+1.35,0,x1,yb+1.35,0,D,.55,CONC,col);g.beam(x0,ya+1.68,0,x1,yb+1.68,0,D-1,.1,o.rail?CONC:DARK,o.rail?cD:cRoad);
      for(const k of[-1,1]){g.beam(x0,ya+.55,k*D*.27,x1,yb+.55,k*D*.27,1.5,1.1,CONC,cD);g.beam(x0,ya+2.1,k*(D/2-.15),x1,yb+2.1,k*(D/2-.15),.32,.95,CONC,col)}
      if(o.rail)for(const u of[-3.2,-1.77,1.77,3.2])g.beam(x0,ya+1.82,u,x1,yb+1.82,u,.12,.17,RUST,[.1,.07,.05]);else g.beam(x0,ya+2,0,x1,yb+2,0,.5,.8,CONC,col);
      g.solid(0,(ya+yb)/2+1.25,0,p,2.6,D,0,0,Math.atan2(yb-ya,p));
      if(Math.min(ya,yb)<4.5&&!o.water){const h=Math.max(.6,(ya+yb)/2+1);g.box(0,h/2,0,p,h,D-.6,CONC,cC,true)}
      else if(!(o.skip&&o.skip(a))&&land(...onRoad(R,a,0))>(o.pierWater?-1e9:4)){along(R,a);const y=ya,w=o.pier||3;g.box(0,y-.7,0,2.4,1.5,D*.86,CONC,col,true);if(D>14&&!o.single){for(const k of[-1,1]){g.box(0,(y-1.4)/2-1,k*D*.25,1.9,y+.6,2.6,CONC,col,true)}}else g.box(0,(y-1.4)/2-1,0,1.8,y+.6,w,CONC,col,true)}
      if(o.lamps&&i%2===0){along(R,a);const pw=landPower(lp[0],lp[1]);for(const k of[-1,1])g.put('lamp',0,ya+1.6,k*(D/2-.3),k>0?-Math.PI/2:Math.PI/2,1,.86,1,[.13,.14,.14],pw?2:0)}}
    if(o.cars)cars(R,s0,s1,yf,D,r,o.cars)}
  const landPower=(x,z)=>{const b=blockAt(x+45,z)||blockAt(x-45,z)||blockAt(x,z+45);return b?b.pw:0};
  const xing=(R,Q)=>{const d=R.dx*Q.dz-R.dz*Q.dx,s=((Q.x-R.x)*Q.dz-(Q.z-R.z)*Q.dx)/d;return s};
  const FY=26,F1=road.F1,F2=road.F2,sx1=xing(F1,F2),sx2=xing(F2,F1);
  // piers keep clear of the avenues below
  const under=(R,ids)=>s=>ids.some(id=>{const Q=road[id],p=onRoad(R,s,0),c=roadCoord(Q,p[0],p[1]);return Math.abs(c[1])<Q.hs-9&&(!Q.when||true)});
  { const y1=s=>s>4050?Math.max(.2,FY-(s-4050)*.058):FY,e1=4500,w1=-6900;let s0=-5900;while(s0>w1&&height(...onRoad(F1,s0,0))<FY+10)s0-=30;
    elevated(F1,s0,e1,y1,24,{lamps:true,cars:.09,skip:under(F1,['A1','A6','A8','F2']),broken:[Math.round((900-s0)/((e1-s0)/Math.round((e1-s0)/36)))]});
    along(F1,s0-6);g.box(0,FY+3,0,16,16,34,CONC,cC,true);g.box(8.2,FY+5,0,.6,8,24,DARK,BLACK);
    const y2=s=>{const st=FY+13.5*(1-smooth(0,1,clamp((Math.abs(s-sx2)-60)/330)));return s>3650?Math.max(.2,FY-(s-3650)*.06):s<-6250?Math.max(.2,FY-(-6250-s)*.06):st};
    elevated(F2,-6690,4085,y2,24,{lamps:true,cars:.08,pierWater:false,skip:s=>{const p=onRoad(F2,s,0);return under(F2,['F1','A2','PN','A9','PS','R1'])(s)||land(p[0],p[1])<14}});
    // river crossing piers: main span 120 m
    // stack: four quarter ramps
    const c=onRoad(F1,sx1,0),ang=Math.atan2(F1.dz,F1.dx);for(let q=0;q<4;q++){const a0=ang+q*Math.PI/2,R0=210,ox=c[0]+Math.cos(a0+Math.PI/4)*R0*Math.SQRT2,oz=c[1]+Math.sin(a0+Math.PI/4)*R0*Math.SQRT2,N=9;const P=i=>{const t=a0+Math.PI+Math.PI/2*i/N;return[ox+Math.cos(t)*(R0-(q&1?9:9)),oz+Math.sin(t)*(R0-9)]};
      for(let i=0;i<N;i++){const A=P(i),B=P(i+1),f=k=>{const v=k/N;return lerp(q&1?FY:FY+13.5,q&1?FY+13.5:FY,1-smooth(.1,.9,v))},ya=f(i),yb=f(i+1),l=Math.hypot(B[0]-A[0],B[1]-A[1]),rd={x:(A[0]+B[0])/2,z:(A[1]+B[1])/2,dx:(B[0]-A[0])/l,dz:(B[1]-A[1])/l};rd.nx=-rd.dz;rd.nz=rd.dx;elevated(rd,-l/2-.6,l/2+.6,s=>lerp(ya,yb,(s+l/2)/l),9,{single:true})}}
    mark('Harbour Stack',c[0],c[1],'interchange');
    // honest openings under the freeway where it crosses the avenues
    for(const[R,ids,yf]of[[F1,['A1','A6','A8'],y1]])for(const id of ids){const Q=road[id],s=xing(R,Q),p=onRoad(R,s,0);gate('freeway',p[0],p[1],15.25,Q.cls==='A'?42:30,yf(s)-.6-5.2,heading(Q.dx,Q.dz));gates[gates.length-1].y=5.2+(yf(s)-.6-5.2)/2;noTraffic.push([p[0],p[1],0])}
    {const s=roadCoord(F2,...(()=>{const q=riverAt(...onRoad(F2,3200,0));return[q.x,q.z]})())[0],p=onRoad(F2,s,0),v=riverAt(p[0],p[1]);riverGate('freeway',F2,p,v,FY-.8,110)}}
  function riverGate(kind,R,p,v,top,w){let hd=heading(v.dx,v.dz);const h=top-1.2;gate(kind,p[0],p[1],1.2+h/2,w,h,hd)}

  // ------------------------------------------------------------ river bridges with ramps
  function bridge(R,kind){let best=null;for(let s=-2500;s<4500;s+=20){const p=onRoad(R,s,0),q=riverAt(p[0],p[1]);if((!best||q.d<best.d)&&p[0]<4300&&p[0]>-5900&&(R.id!=='A1'||true))best={d:q.d,s}}const s0=best.s;let a=s0,b=s0;while(land(...onRoad(R,a,0))<2)a-=4;while(land(...onRoad(R,b,0))<2)b+=4;const m=(a+b)/2,span=b-a,r=rng(hash(SEED,60,R.i));
    const P=onRoad(R,m,0),v=riverAt(P[0],P[1]);g.ref={kind};
    if(kind==='arch'){along(R,m);const D=2*R.hs-8,L=span+14,col=[.1,.035,.03];g.box(0,-.62,0,L,1.4,D,STEEL,col,true);g.box(0,.1,0,L,.1,D-3,DARK,cRoad);for(const k of[-1,1]){const z=k*(D/2-1),N=16,h=x=>1+17*(1-(2*x/L)**2);for(let i=0;i<N;i++){const x0=-L/2+L*i/N,x1=x0+L/N;g.beam(x0,h(x0),z,x1,h(x1),z,1,1.3,STEEL,col,true);if(i)g.beam(x0,0,z,x0,h(x0),z,.3,.3,STEEL,col)}g.box(0,.9,k*(D/2-.2),L,.9,.3,STEEL,col)}for(const x of[-span/6,span/6])g.box(x,-2.5,0,4,4,D-4,CONC,cC);for(let i=1;i<8;i++){const x=-L/2+L*i/8,y=1+17*(1-(2*x/L)**2);if(y>11)g.beam(x,y,-D/2+1,x,y,D/2-1,.5,.5,STEEL,col)}
      g.solid(0,15,0,L*.5,6,D);mark(R.name+' Bridge',P[0],P[1],'bridge');g.ref=null;return}
    const sus=kind==='suspension',y=sus?27:24.6,D=sus?20:15,main=sus?span+30:span*.62,ramp=430,rf=s=>{const d=Math.max(0,Math.abs(s-m)-main/2-(sus?64:20));return Math.max(.1,y-d*.06)};
    along(R,m);
    if(!sus){trussSpan(g,-main/2,main/2,y,D,11,paint(r));for(const k of[-1,1])for(const q of[-1,1])g.box(k*main/2,(y-1)/2-2.5,q*3.6,4.6,y+4,3.4,CONC,cC,true);for(const k of[-1,1])g.box(k*main/2,y-1,0,5,2.4,D+1,CONC,cC,true);for(let i=0;i<8;i++)g.box(lerp(-main/2,main/2,(i+.5)/8),y-.35,D/2-.4,.9,.3,.5,GLOW,cWarm);hazard(g,0,y+12,0,1)}
    else{const T=112,z=D/2-.6,col=[.24,.055,.035],pX=main/2,end=pX+118,sag=y+8;
      g.box(0,y+3.1,0,2*pX+10,.5,D-1,CONC,cD);g.box(0,y+3.42,0,2*pX+10,.1,D-3,DARK,cRoad);g.solid(0,y+1.8,0,2*pX+10,4.4,D);const n=Math.round(2*pX/8),p=2*pX/n;for(const k of[-1,1]){g.beam(-pX,y+3.2,k*z,pX,y+3.2,k*z,.6,.7,STEEL,col);g.beam(-pX,y,k*z,pX,y,k*z,.6,.7,STEEL,col);for(let i=0;i<n;i++){const a=-pX+p*i;g.beam(a,y,k*z,a+p/2,y+3.2,k*z,.25,.28,STEEL,col);g.beam(a+p/2,y+3.2,k*z,a+p,y,k*z,.25,.28,STEEL,col)}}
      for(const k of[-1,1]){for(const q of[-1,1]){g.beam(k*pX,-3,q*(z+1.4),k*pX,T,q*z,4,3,STEEL,col);g.solid(k*pX,T/2,q*(z+.6),3.2,T,4.2)}for(const h of[y-4,y+24,y+52,T-4]){g.box(k*pX,h,0,2.6,3.6,D,STEEL,col,true)}for(const[h0,h1]of[[y+5,y+22],[y+26,y+50],[y+54,T-6]])for(const q of[-1,1])g.beam(k*pX,h0,q*z,k*pX,h1,-q*z,1,1,STEEL,col);g.box(k*pX,0,0,10,7,D+12,CONC,cC,true);for(const q of[-1,1])hazard(g,k*pX,T+1,q*z,1.4);g.box(k*end,y*.35,0,16,y*.9,D+6,CONC,cC,true)}
      for(const q of[-1,1]){const zq=q*z,N=26;let px=-pX,py=T;for(let i=1;i<=N;i++){const x=lerp(-pX,pX,i/N),h=sag+(T-sag)*(x/pX)**2;g.beam(px,py,zq,x,h,zq,.55,.55,DARK,[.05,.055,.055],true);if(i<N){g.beam(x,y+3.2,zq,x,h,zq,.1,.1,DARK,[.05,.055,.055],false,'cable');g.box(x,h+.6,zq,.5,.5,.5,GLOW,cWhite)}g.solid((px+x)/2,(y+4+Math.min(h,py))/2,zq,Math.abs(x-px),Math.max(.5,Math.min(h,py)-y-4),.3);px=x;py=h}for(const k of[-1,1])g.beam(k*pX,T,zq,k*end,y*.75,zq,.55,.55,DARK,[.05,.055,.055],true)}
      const rr=rng(9);cars(R,m-pX,m+pX,s=>y+1.8,D,rr,.16);along(R,m);g.fire(-pX*.4,y+4,3,8,true)}
    for(const k of[-1,1]){const a=main/2+(sus?5:0),b=main/2+20+(sus?44:0)+y/.06;const S0=k>0?m+a:m-b,S1=k>0?m+b:m-a;elevated(R,S0,S1,s=>rf(s)+(sus?1.5*(1-clamp((Math.abs(s-m)-a)/60)):0),D,{single:true,pier:7,lamps:true,cars:.07,skip:s=>land(...onRoad(R,s,0))<3||Math.abs(Math.abs(s-m)-a)<14});noTraffic.push({R,s0:S0,s1:S1,u:D/2+3})}
    riverGate(kind,R,P,v,y-1.2,Math.min(main-(sus?24:16),sus?120:90));
    mark(sus?'Aske Mouth Bridge':R.name+' Bridge',P[0],P[1],'bridge');g.ref=null}
  bridge(road.A1,'truss');bridge(road.A7,'suspension');bridge(road.A6,'truss');bridge(road.A8,'arch');

  // ------------------------------------------------------------ railway viaduct
  { const R=road.R1,y=9.4,a=-5900,b=4300,ov=['A1','A7','A6','A8','F2'],cuts=ov.map(id=>[xing(R,road[id]),road[id].hs+3,id]).sort((p,q)=>p[0]-q[0]);let s=a;g.ref={kind:'viaduct'};
    for(const[c,h]of[...cuts,[b,0]]){elevated(R,s,c-h,()=>y,10.5,{rail:true,single:true,pier:6,col:[.2,.13,.1]});if(h){along(R,c);trussSpan(g,-h,h,y+.2,11,9,[.08,.095,.115],RUST,9)}s=c+h}
    const r=rng(71);for(const[s0,n]of[[-3900,7],[-1500,8],[600,6],[2300,7]])for(let i=0;i<n;i++){along(R,s0+i*20.6,i%9<9?2.5:-2.5);const burnt=r.chance(.3);g.put('traincar',0,y+1.75,0,Math.PI/2,1,1,1,[.35,.36,.38],burnt?1.4:r.chance(.4)?2:0);g.solid(0,y+3.7,0,20,3.8,3);if(burnt&&r.chance(.5))g.fire(0,y+5,0,6,false)}
    for(let q=a+20;q<b;q+=44){along(R,q);g.beam(0,y+1.6,-4.9,0,y+8.4,-4.9,.22,.22,STEEL,[.1,.11,.11]);g.beam(0,y+8,-4.9,0,y+8,4,.14,.14,STEEL,[.1,.11,.11])}g.ref=null}

  // ------------------------------------------------------------ landmark sites
  const site=t=>SITES.find(s=>s[0]===t);const stand=(x,z,an)=>g.frame(x,z,-an); // local x along the site's long axis
  { const[, x,z,l,w,an]=site('station');stand(x,z,an);g.ref={kind:'station'};const r=rng(31),L=190,S=66,N=20;mark('Central Station',x,z,'station'); // vaulted train hall, half the glass gone
    for(let i=0;i<=N;i++){const X=-L/2+L*i/N;for(let k=0;k<12;k++){const a=Math.PI*k/12,b=Math.PI*(k+1)/12,R=S/2,p=a=>[Math.cos(a)*R,5+Math.sin(a)*R*.72];const A=p(a),B=p(b);g.beam(X,A[1],A[0],X,B[1],B[0],.7,.9,STEEL,[.09,.11,.1]);if(i<N){g.beam(X,A[1],A[0],X+L/N,A[1],A[0],.3,.3,STEEL,[.09,.11,.1]);if(r.chance(k>7?.4:.72)){const m=(a+b)/2,q=p(m);g.box(X+L/N/2,q[1],q[0],L/N,.12,R*Math.PI/12*.86,GLASS,[.12,.14,.15],false,0,Math.atan2(B[1]-A[1],-(B[0]-A[0]))*1,0)}}}
        for(const k of[-1,1])g.box(X,2.5,k*S/2,1.4,5,1.4,CONC,cStone)}
    for(const k of[-1,1]){g.solid(0,8,k*S/2*.92,L,16,5);g.solid(0,21,k*S*.28,L,14,14)}g.solid(0,28,0,L,2,18);
    g.box(-L/2-13,11,0,24,22,S+18,CONC,cStone,true);g.box(-L/2-13,22.6,0,25.4,1.4,S+19.4,CONC,cC);for(let i=-4;i<=4;i++)g.box(-L/2-25.6,9,i*8.4,1.2,17,1.6,CONC,cC);g.box(-L/2-13,34,-S/2+2,11,46,11,CONC,cStone,true);for(const[a,b]of[[5.6,0],[-5.6,0]])g.box(-L/2-13+a,50,-S/2+2,.2,6,6,GLOW,[1,.8,.5]);g.put('cone',-L/2-13,64,-S/2+2,.785,14,14,14,[.09,.1,.09],STEEL);
    for(let i=0;i<5;i++){g.put('traincar',-60+i*21,.4,-8,Math.PI/2,1,1,1,[.35,.36,.38],r.chance(.4)?1.5:0);g.put('traincar',-40+i*21,.4,12,Math.PI/2,1,1,1,[.2,.24,.3],r.chance(.4)?1.5:0)}g.fire(30,3,0,9,true)}
  { const[, x,z]=site('stadium');g.frame(x,z,0);g.ref={kind:'stadium'};mark('Aske Arena',x,z,'stadium');const r=rng(33),N=44,A=150,B=122;
    for(let i=0;i<N;i++){const t=(i+.5)/N*6.2832,c=Math.cos(t),s=Math.sin(t),X=c*A,Z=s*B,yaw=Math.atan2(c/A,s/B),w=6.2832/N*Math.hypot(s*A,c*B)*1.04,gone=i>29&&i<34;const F=(d,y,sx,sy,sz,st,col,so,pitch=0)=>g.box(X+Math.sin(yaw)*d,y,Z+Math.cos(yaw)*d,sx,sy,sz,st,col,so,yaw,pitch);
      F(-44,6,w*.72,.8,30,CONC,[.2,.2,.21],false,.42);if(gone){if(r.chance(.7))g.put('rubbleA',X-c*12,0,Z-s*12,r()*6,13,16,13);continue}F(-15,21,w*.92,.8,34,CONC,[.2,.2,.21],false,.6);F(-14,13,w*.95,26,24,CONC,cC,true);F(2,15,w,30,1.2,CONC,cC,true);F(3,17,.8,34,2.4,CONC,cStone);
      if(r.chance(.85)){F(-16,38.5,w,.5,40,STEEL,[.4,.41,.42],true,-.07)}F(-2,35,.5,8,.5,STEEL,[.2,.2,.2]);F(-34,37,.6,1,.6,GLOW,cWhite)}
    g.put('fieldgrass',0,.25,0,0,170,1,120);for(const a of[-1,1])for(const b of[-1,1]){lattice(g,a*132,0,58,b*108,2.6,[.3,.3,.3]);g.solid(a*132,29,b*108,3,58,3);g.box(a*130,61,b*106,10,6,1,STEEL,[.2,.2,.2],true,Math.atan2(a,b));for(let i=-2;i<=2;i++)g.box(a*129+i*1.6,61,b*105,1,1,1,GLOW,cWhite)}}
  { const[, x,z,,,an]=site('cathedral');stand(x,z,an);g.ref={kind:'cathedral'};mark('St Aldhelm Cathedral',x,z,'cathedral');const st=[.36,.33,.27],sl=[.075,.085,.09];
    const roof=(X,Y,Z,L,W,H,alongX=true)=>{for(const k of[-1,1]){const l=Math.hypot(W/2,H)+.6,a=Math.atan2(H,W/2);if(alongX)g.box(X,Y+H/2,Z+k*W/4,L,.6,l,STEEL,sl,false,0,k*a);else g.box(X+k*W/4,Y+H/2,Z,l,.6,L,STEEL,sl,false,0,0,-k*a)}};
    g.box(6,13,0,96,26,17,CONC,st,true);roof(6,26,0,96,19,13);g.solid(6,31,0,96,10,9);for(const k of[-1,1]){g.box(6,6,k*14,92,12,11,CONC,st,true);roof(6,12,k*14,92,11,4);for(let i=0;i<9;i++){const X=-36+i*10.5;g.box(X,9,k*20.5,1.6,18,2.6,CONC,st);g.put('cone',X,20,k*20.5,.785,1.8,5,1.8,st,CONC);g.beam(X,15,k*20,X,22,k*8.6,.8,1,CONC,st);g.box(X+5.2,19,k*8.6,3,9,.3,GLASS,[.1,.09,.08])}}
    g.box(20,13,0,17,26,58,CONC,st,true);roof(20,26,0,58,19,13,false);
    for(const k of[-1,1]){const X=-50,Z=k*13.5;g.box(X,27,Z,14,54,14,CONC,st,true);for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]]){g.box(X+a*7,29,Z+b*7,2.2,58,2.2,CONC,st);g.put('cone',X+a*7,62,Z+b*7,.785,2.6,9,2.6,st,CONC)}if(k<0){g.put('cone',X,76,Z,.39,15,44,15,sl,STEEL);g.solid(X,70,Z,8,32,8)}else{g.box(X+1,56,Z,9,6,8,CONC,st,false,.3,.1);g.put('rubbleA',X-6,0,Z+13,1,10,10,10)}for(const h of[24,44])g.box(X-7.1,h,Z,.3,9,4,DARK,BLACK)}
    g.box(-57,20,0,1,14,13,CONC,st);g.put('cyl',-57.3,24,0,0,9,.5,9,[.12,.1,.1],GLASS,Math.PI/2,0);g.put('cone',20,52,0,.785,8,26,8,sl,STEEL);g.fire(-49,60,13,9,true)}
  { const[, x,z]=site('meridian');mark('Meridian Tower',x,z,'tower');const id=hash(SEED,90);put(building(x,z,0,{id,row:0,style:'glass',damage:.3,lit:.42,tiers:[{y0:0,y1:26,w:88,d:96,ox:0,oz:0},{y0:26,y1:190,w:58,d:58,ox:0,oz:0},{y0:190,y1:318,w:48,d:48,ox:0,oz:0},{y0:318,y1:404,w:36,d:36,ox:0,oz:0},{y0:404,y1:430,w:20,d:20,ox:0,oz:0}]}));
    g.frame(x,z,0);g.ref={kind:'mast'};lattice(g,0,430,492,0,4,[.35,.06,.04],STEEL,.4);g.solid(0,461,0,4,62,4);hazard(g,0,494,0,2.4);for(const k of[-1,1])hazard(g,k*17,405,17,1.4)}
  { const[, x,z,,,an]=site('tanks');stand(x,z,an);g.ref={kind:'tank'};mark('Aske Tank Farm',x,z,'tanks');const r=rng(37);for(let i=0;i<5;i++)for(let j=0;j<4;j++){if(i===4&&j===3)continue;const X=-300+i*146+r.range(-5,5),Z=-205+j*136,R=r.range(24,36),h=r.range(14,21),b=(i===1&&j===1)||(i===2&&j===1)||(i===3&&j===2);g.put('tankcyl',X,b?-2:0,Z,r()*6,R,b?h*.8:h,R,r.pick([[.42,.42,.4],[.36,.37,.37],[.4,.33,.25]]),b?1.5:0);g.solid(X,h/2,Z,R*1.72,h,R*1.72);if(b)g.fire(X,h*.7,Z,20,i!==2)}
    for(let i=0;i<4;i++)for(const k of[-.5,0,.5])g.beam(-370,1.2,-137+i*136-66+k*1.2,370,1.2,-137+i*136-66+k*1.2,.5,.5,STEEL,[.3,.3,.28]);for(const X of[-385,390]){g.cyl(X,0,-250,2.4,78,CONC,[.34,.3,.27],true);g.box(X,79,-250,.9,.9,.9,BLINK,cRed)}}
  { const[, x,z,,,an]=site('wheel');stand(x,z,an);g.ref={kind:'wheel'};mark('Bay Wheel',x,z,'wheel');const R=54,H=62,N=36,c=[.42,.42,.42];for(const q of[-1,1]){for(let i=0;i<N;i++){const a=i/N*6.2832,b=(i+1)/N*6.2832,p=(t,r)=>[Math.cos(t)*r,H+Math.sin(t)*r];g.beam(...p(a,R),q*2.6,...p(b,R),q*2.6,.6,.6,STEEL,c);g.beam(...p(a,R-5),q*2.6,...p(b,R-5),q*2.6,.35,.5,STEEL,c);if(i%2===0)g.beam(0,H,q*1.6,...p(a,R),q*2.6,.16,.16,DARK,[.2,.2,.2],false,'cable');g.box(...p(a,R+.6),q*2.6,.5,.5,.5,GLOW,i%3?cWhite:cWarm)}for(const k of[-1,1]){g.beam(k*30,0,q*13,0,H,q*4,1.7,1.7,STEEL,c,true)}}
    for(let i=0;i<N;i+=2){const a=i/N*6.2832;g.box(Math.cos(a)*(R+2.6),H+Math.sin(a)*(R+2.6),0,3,2.6,3.6,GLASS,[.12,.13,.14])}g.beam(0,H,-6,0,H,6,3.4,3.4,STEEL,c,true);g.solid(0,H,0,2*R*.72,2*R*.72,6);g.solid(0,H,0,2*R,2*R*.3,6);g.solid(0,H,0,2*R*.3,2*R,6)}
  // interchange, park monument
  { const[, x,z,l,w,an]=site('park');mark('Cinder Park',x,z,'park');stand(x,z,an);g.ref={kind:'monument'};g.box(0,2,0,18,4,18,CONC,cStone,true);g.box(0,26,0,5.4,44,5.4,CONC,cStone,true);g.put('cone',0,51,0,.785,7.6,7,7.6,cStone,CONC);g.fire(-420,1,140,14,true);g.fire(300,1,-220,10,false)}

  // ------------------------------------------------------------ port: ship-to-shore cranes, ships, breakwater light
  { const r=rng(41);mark('Aske Container Terminal',4650,545,'port');const col=[[.07,.14,.27],[.42,.16,.03],[.36,.36,.34]];
    const sts=(x,z,k,c)=>{g.frame(x,z,k>0?0:Math.PI);g.ref={kind:'portcrane'};const H=42,X=9;for(const a of[-1,1])for(const b of[0,1]){g.beam(a*X,1,b*24,a*X,H,b*24,1.9,1.9,STEEL,c,true);g.box(a*X,.9,b*24,2.6,1.8,9,DARK,[.03,.03,.03])}for(const a of[-1,1]){g.beam(a*X,13,0,a*X,13,24,1.4,1.8,STEEL,c,true);g.beam(a*X,14,0,a*X,H-2,24,.8,.8,STEEL,c)}for(const b of[0,1]){g.beam(-X,H,b*24,X,H,b*24,1.6,2.2,STEEL,c,true);g.beam(-X,13,b*24,X,13,b*24,1.2,1.4,STEEL,c)}
      const up=r.chance(.35);for(const a of[-1,1]){g.beam(a*3,H+2,42,a*3,H+2,0,1.2,2.4,STEEL,c);if(up)g.beam(a*3,H+2,0,a*3,H+46,-18,1.2,2.4,STEEL,c);else g.beam(a*3,H+2,0,a*3,H+2,-52,1.2,2.4,STEEL,c)}if(up)g.solid(0,H+24,-9,7.5,3,48,0,Math.atan2(44,18)-0*1);else g.solid(0,H+2,-26,7.5,3,52);g.solid(0,H+2,21,7.5,3,42);
      for(const a of[-1,1])g.beam(a*4,H+2,2,a*1.5,H+24,2,1,1,STEEL,c,true);if(!up){g.beam(0,H+24,2,0,H+3,-34,.4,.4,STEEL,c);g.box(0,H-3,-26,6,1.4,7,STEEL,[.4,.3,.03])}g.beam(0,H+24,2,0,H+3,38,.4,.4,STEEL,c);g.box(0,H+5.5,34,8,5,12,STEEL,c,true);hazard(g,0,H+25,2,1.2);hazard(g,0,up?H+47:H+4,up?-18:-52,1.2)};
    const ship=(x,z,yaw,c,o)=>{g.frame(x,z,yaw);g.ref={kind:'ship'};g.put('ship',0,WATER_Y,0,0,1,1,1,c,o.burnt?1.4:2,0,o.roll||0);g.solid(0,6,0,30,17,206);g.solid(0,24,72,28,32,14);const C=[[.05,.12,.25],[.3,.06,.03],[.06,.18,.1],[.42,.2,.03],[.35,.35,.33],[.16,.17,.18]];for(let i=0;i<9;i++){const zz=-88+i*17,h=r.int(1,5);if(zz>58&&zz<88)continue;for(let k=0;k<9;k++){const n=Math.max(0,h-r.int(0,2));if(!n)continue;g.box(-11+k*2.75,14.4+n*1.3,zz,2.5,n*2.6,12.6,STEEL,r.pick(C),false,0,0,o.roll||0)}g.solid(0,14.4+h*1.3,zz,25,h*2.6,13)}if(o.burnt){g.fire(4,24,-30,16,true);g.fire(-6,20,20,10,false)}};
    for(const[a,b,hx,hz]of DOCKS){for(let i=0;i<4;i++){const X=4330+i*165+r.range(-12,12);if(land(X,b-hz-4)>2&&land(X,b-hz-30)>4)sts(X,b-hz-26,-1,r.pick(col));}}
    ship(4640,DOCKS[0][1]-40,Math.PI/2,[.05,.09,.16],{});ship(4720,DOCKS[1][1]-38,Math.PI/2,[.3,.05,.03],{burnt:true,roll:.1});ship(6350,-2500,2.2,[.12,.12,.13],{burnt:true,roll:-.16});
    const A=[5330,-560],B=[6050,-1080],N=16;for(let i=0;i<N;i++){const x=lerp(A[0],B[0],i/N),z=lerp(A[1],B[1],i/N);g.frame(x,z,Math.atan2(B[0]-A[0],B[1]-A[1]));g.ref={kind:'breakwater'};g.box(0,-1,0,16,5,59,CONC,cD,true);for(let k=0;k<5;k++)g.put('rubbleB',r.range(-9,9),-1.5,r.range(-28,28),r()*6,7,9,7)}g.frame(B[0],B[1],0);g.cyl(0,0,0,13,3,CONC,cC,true);g.cyl(0,3,0,3.6,30,CONC,[.5,.48,.44],true);g.cyl(0,14,0,3.75,6,CONC,[.42,.05,.03]);g.cyl(0,33,0,4.6,.8,CONC,cC);g.cyl(0,33.8,0,2.2,4,GLOW,[1,.85,.6]);g.put('cone',0,39.6,0,0,6,3.4,6,[.3,.05,.03],STEEL);mark('Breakwater Light',B[0],B[1],'lighthouse')}
  // ------------------------------------------------------------ dam and ridge masts
  { const{X,Z,h}=DAM;mark('Kessler Dam',X,Z,'dam');g.ref={kind:'dam'};const N=22,W=620;for(let i=0;i<N;i++){const t=(i+.5)/N*2-1,z=Z+t*W/2,x=X-34*(1-t*t),gate=Math.abs(t)<.24;g.frame(x,z,Math.PI/2+t*.22);const w=W/N*1.05,H=gate?h-7:h;g.box(0,H/2-6,0,w,H+12,9,CONC,cC,true);g.box(0,H*.32-6,9,w,H*.64+12,12,CONC,cC,true);g.box(0,H*.14-6,19,w,H*.28+12,12,CONC,cD,true);if(gate){g.box(0,h-3.4,1,w*.86,5.4,1,STEEL,[.1,.14,.16]);g.box(w/2,h-2,0,2,12,8,CONC,cC);g.box(0,h+4,0,w,1.2,6,CONC,cC)}else{for(const k of[-1,1])g.box(0,h+.5,k*4.2,w,1,.4,CONC,cC);if(i%3===0)g.put('lamp',0,h,3.8,1.57,1,.8,1,[.13,.14,.14],2)}}
    g.frame(X+90,Z+120,1.57);g.box(0,9,0,90,22,26,CONC,cC,true);for(let i=0;i<8;i++)g.box(-38+i*11,9,13.2,5,9,.4,GLASS,[.12,.13,.14]);
    for(const[x,z,H]of[[-7250,560,118],[-7060,820,92],[-7420,1180,104]]){const y=height(x,z);g.frame(x,z,0);g.ref={kind:'mast'};lattice(g,0,y-1,y+H,0,3.2,[.4,.05,.03],STEEL,.34,4.6);g.solid(0,y+H/2,0,3.4,H,3.4);for(const f of[.33,.66,1])hazard(g,0,y+H*f+.6,0,1.6);for(let k=0;k<3;k++){const a=k*2.094+.4;g.cable(0,y+H*.8,0,Math.cos(a)*62,height(x+Math.cos(a)*62,z+Math.sin(a)*62),Math.sin(a)*62,1.5,.05,6)}g.box(9,y+2,3,9,5,6,CONC,cC,true);for(let k=0;k<4;k++)g.put('cyl',0,y+H*(.5+k*.1),2.2,k*1.6,2.8,.8,2.8,[.5,.5,.5],STEEL,Math.PI/2,0)}mark('Ridge Masts',-7250,850,'mast')}
  g.ref=null;
  return{tiles,forced,gates,landmarks,noTraffic,blockAt}}
