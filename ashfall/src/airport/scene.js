// Composition: what stands where, and why. Absolute metres; builders work in the group's frame (PIV).
import {Batch,L,noise3} from './geo.js';
import {rng,hash,clamp} from '../core/rng.js';
import {PIV,CRATERS,surface,TX} from './layout.js';
import {fuselage,wing,turbofan,airliner,freighter,fighter,burnt,soot,wheel} from './aircraft.js';
import {truck,car,bus,armour,tug,cart,stairs} from './vehicles.js';
import {barrier,sandbags,bagsRow,hedgehog,cone,barrel,crate,pallet,scrap,rubble,debris,craterRim,lightTower,cable,conc,metal} from './clutter.js';
import {terminal,jetBridge,tower,hangar,tank,berm,radar,fence} from './structures.js';
const WHITE=[1,.93,.80],RED=[1,.10,.04],GREEN=[.1,1,.45],WARM=[1,.72,.38],BLUE=[.10,.25,1];

/** Boxes for whatever stands above 2.5 m and has none yet: 6 m columns between the lowest and highest geometry in them, merged along z. */
function fitColliders(sectors,out){const S=6,NX=267,NZ=567,LO=new Float32Array(NX*NZ).fill(1e9),HI=new Float32Array(NX*NZ),own=out.map(c=>({x:c.x,z:c.z,hx:c.hx+1.2,hz:c.hz+1.2,k:Math.cos(c.yaw),s:Math.sin(c.yaw),t:c.y+c.hy+1.5,b:c.y-c.hy-1.5}));
  const add=(x,y,z)=>{const k=((x+1000)/S|0)*NZ+((z-3400)/S|0);if(y<LO[k])LO[k]=y;if(y>HI[k])HI[k]=y};
  for(const s of sectors){if(!/^(threshold|mid|terminal|apron|hangars|fuel|alert)$/.test(s.name))continue;const{P,I,i:n}=s.batch;for(let i=0;i<n;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3;const y=(P[a+1]+P[b+1]+P[c+1])/3;if(y<2.5)continue;add((P[a]+P[b]+P[c])/3+PIV.X,y,(P[a+2]+P[b+2]+P[c+2])/3+PIV.Z);if(P[a+1]>2.5)add(P[a]+PIV.X,P[a+1],P[a+2]+PIV.Z)}}
  let run=null;const flush=()=>{if(!run)return;const{ix,z0,z1,lo,hi}=run;out.push({x:(ix+.5)*S-1000,y:(lo+hi)/2,z:(z0+z1+1)/2*S+3400,hx:S/2,hy:Math.max(.4,(hi-lo)/2),hz:(z1-z0+1)/2*S,yaw:0,kind:hi>12?'building':'obstacle',ref:null});run=null};
  for(let k=0;k<NX*NZ;k++){const hi=HI[k];if(!hi)continue;let lo=LO[k];const ix=k/NZ|0,iz=k%NZ,x=(ix+.5)*S-1000,z=(iz+.5)*S+3400;if(lo<4)lo=0;
    if(Math.abs(x)<S/2+13||own.some(c=>{const dx=x-c.x,dz=z-c.z;return Math.abs(dx*c.k-dz*c.s)<c.hx&&Math.abs(dx*c.s+dz*c.k)<c.hz&&hi<c.t&&lo>=c.b})){flush();continue}
    if(run&&run.ix===ix&&run.z1===iz-1&&Math.abs(run.hi-hi)<2.5&&Math.abs(run.lo-lo)<2.5){run.z1=iz;run.hi=Math.max(run.hi,hi);run.lo=Math.min(run.lo,lo)}else{flush();run={ix,z0:iz,z1:iz,lo,hi}}}flush()}

export function buildScene(ctx){const det=ctx.q.detail>1?1:ctx.q.detail>0?.8:.4,low=ctx.q.detail<1,sectors=[],colliders=[],fires=[],lights=[],lamps=[],scorch=[],near=[];
  const sec=(name,far)=>{const b=new Batch(low?4000:9000);b.q=low?(name==='threshold'?.6:.5):1;b.bev=!low;b.at(-PIV.X,0,-PIV.Z);sectors.push({name,batch:b,far});return b};
  const A=sec('threshold'),Ac=sec('threshold-clutter',low?500:800),B=sec('mid'),Bc=sec('mid-clutter',low?500:800),C=sec('far'),T=sec('terminal'),Tp=sec('apron'),Tc=sec('apron-clutter',low?420:1500),H=sec('hangars'),F=sec('fuel');
  const box=(x,y,z,hx,hy,hz,yaw=0,kind='obstacle',o)=>colliders.push({x,y,z,hx,hy,hz,yaw,kind,ref:null,...o});
  const put=(b,x,y,z,ry,rx,rz,f)=>{b.push().at(x,y,z,ry,rx||0,rz||0);f(b);b.pop()};
  const lane=(X,Z)=>Math.abs(X)>13.2;
  const fire=(x,y,z,size,smoke=true,o={})=>{fires.push({x,y,z,size,smoke:smoke&&size>=11});if(o.light!==0)lights.push({x,y:y+size*.45+.6,z,I:170*Math.pow(size/6,1.5)*(o.light||1),radius:38+size*10,kind:0,size:size*.4});if(o.scorch!==0)scorch.push([x,z,o.scorch||size*1.5+2,.95])};
  const flare=(x,z)=>{lamps.push({x,y:.10,z,r:.05,c:RED,I:120,flick:1,halo:1.2});lights.push({x,y:.35,z,I:9,radius:16,kind:2,size:.5});A.mat(L.CLOTH,.7).col(.3,.03,.02);A.box(x+.1,.0,z,.24,.035,.035)};
  const flood=(b,x,z,ry,o={})=>{const heads=lightTower(b,x,z,ry,o.h,o),c=[-Math.sin(ry),-.42,-Math.cos(ry)];for(const h of heads)lamps.push({x:h[0],y:h[1],z:h[2],r:.17,c:o.c||WHITE,I:o.off?0:95,halo:1.0,dir:[c[0],c[2]],flick:o.flick});if(!o.off)lights.push({x:heads[1][0],y:heads[1][1],z:heads[1][2],I:(o.I||900),radius:90,kind:1,size:1,dx:c[0],dy:c[1],dz:c[2],cone:.42});box(x,4,z,1.2,4,1.6,ry);if(!o.off)near.push({x:heads[1][0],y:heads[1][1],z:heads[1][2],light:{color:0xffeccc,intensity:(o.I||900)*.55,radius:70}})};

  // ---------- threshold: the last jet out, a small ground crew position, two wrecks further up
  flood(A,-31,6172,-1.25,{I:1100});flood(A,33.5,6106,1.75,{I:900});flood(A,-34,5930,-1.7,{I:800,flick:2});flood(A,31,5770,1.45,{off:true,lean:.9});flood(A,-32,5560,-1.4,{I:800});flood(A,33,5260,1.6,{I:700,flick:2});
  put(A,-36,0,6222,-1.9,0,0,b=>armour(b,{det}));box(-36,1.3,6222,1.5,1.3,3.7,-1.9);
  put(A,25,0,6252,.22,0,0,b=>truck(b,{kind:'fuel',det,c:[.36,.37,.35],len:9.4}));box(25,1.6,6252,1.35,1.7,4.7,.22);
  put(A,17.5,0,6236,2.3,0,0,b=>tug(b));put(A,31,0,6231,.9,0,0,b=>truck(b,{kind:'tarp',det,c:[.10,.105,.07]}));box(31,1.5,6231,1.3,1.5,4.1,.9);
  bagsRow(A,-25,6212,-21,6206,6,1);bagsRow(A,-21,6206,-21,6199,6,2);bagsRow(A,-29,6213,-25,6212,4,3);box(-22.5,.6,6206,2.6,.6,4,0);
  sandbags(A,28,6204,2.6,1.6,4.9,5,4);barrier(A,-19,6238,.1);barrier(A,-19.4,6234.6,.02);barrier(A,-20.6,6231.4,-.35,{rz:.05});barrier(A,22,6216,1.2);barrier(A,24.8,6213.6,.5);
  {const R=rng(11);for(const[x,z]of[[-23.5,6209],[-24.3,6208.2],[-23.9,6207]])crate(A,x,z,R);crate(A,-23.9,6208.1,R);for(const[x,z]of[[18.6,6241],[19.3,6241.5],[19.0,6240.3]])barrel(A,x,z,R);barrel(A,20.4,6239.6,R,{down:1});barrel(A,-26,6217,R,{c:[.32,.07,.03]});pallet(A,20.5,6244,.5);pallet(A,20.5,6244,.62,.11);
    metal(A,.3);A.box(15.4,0,6243,1.3,.75,.6,{ry:.4});A.mat(L.PANEL,.5).col(.35,.04,.03);A.box(15.4,.75,6243,.9,.35,.5,{ry:.4});cable(A,[[17.4,.05,6236],[15.8,.02,6239.5],[13.6,.02,6241],[12.4,.02,6243.6],[11.0,.02,6245]]);cable(A,[[-30.4,.4,6172],[-27,.02,6180],[-26,.02,6190],[-24,.1,6200]]);
    for(let i=0;i<9;i++)cone(A,(i%2?1:-1)*(14.6+R()*.8),6236-i*17+R()*6,R,R()<.35);for(const x of[-27.4,-25.9])hedgehog(A,x,6190+x*.2,R()*3);hedgehog(A,24.5,6188,1);hedgehog(A,27,6186.5,2)}
  for(let i=0;i<17;i++)for(const s of[-1,1]){const h=hash(i,s+2)%100;if(h<24)continue;flare(s*(14.4+h*.008),6226-i*31-(h%9))}

  // freighter: ran off to the right, broke behind the wing, still burning at the break
  put(A,53,2.55,6042,-.66,.0,-.10,b=>freighter(b,{det,parts:[.52,1],burn:[{t:.52,a:0,s:.13,w:2.6,k:1.15},{t:.70,a:.8,s:.08,w:.9,k:.9}],seed:4}));
  put(A,63,2.1,6008,-1.02,.035,.16,b=>freighter(b,{det,parts:[0,.50],burn:[{t:.5,a:.2,s:.15,w:2.4,k:1.2},{t:.26,a:-.7,s:.07,w:1,k:.95},{t:.04,a:1.2,s:.05,w:1.2,k:.7}],seed:6,wings:[{to:.44,dead:1,bend:-.25,seed:5},{to:1,dead:1,bend:-.32}]}));
  box(55.5,3.2,6039,2.8,3.2,10.5,-.66);box(61,8,6030,.6,6.5,5,-.66);box(64,3,6007,2.9,3,11,-1.02);box(74,3.6,6018,10,1.2,3.4,.55);
  put(A,34,.55,6020,.75,.05,.16,b=>{b.at(-10,0,0);wing(b.mat(L.PANEL,.5,.05).col(.20,.215,.22),0,0,0,1,{span:21.5,cr:5.4,ct:2.3,sweep:1.6,th:1.35,det,from:.46,to:.9,seed:9})});box(37.5,1.1,6016,5,1.1,2.2,.75);
  fire(55,1.2,6024,12,true,{scorch:21,light:1.25});fire(47,.3,6014,4.5,false);fire(68,1.5,6002,4.5,true,{scorch:10});fire(41,.1,6033,2,false,{light:.7});
  debris(Ac,52,6028,34,150*det|0,3,lane,{c:[.22,.235,.24]});debris(Ac,30,6050,26,70*det|0,8,lane,{c:[.22,.235,.24],s:1.3});scorch.push([36,6048,9,.5],[28,6062,5,.35]);

  // airliner: broadside to the runway on the left, crown burnt out, back broken, fire inside
  put(A,-49,1.72,5988,1.38,.028,.09,b=>airliner(b,{det,parts:[0,.45],burn:[{t:.36,a:0,s:.19,w:1.35,k:1.25},{t:.13,a:.4,s:.05,w:.9,k:.75}],wings:[0,0],engines:[0,0],seed:2,band:{c:[.05,.10,.24],v0:.44,v1:.50}}));
  put(A,-68.5,1.62,5992,1.16,-.05,-.13,b=>airliner(b,{det,parts:[.45,1],burn:[{t:.5,a:0,s:.17,w:1.5,k:1.3},{t:.74,a:-.6,s:.07,w:.9,k:.85}],wings:[{to:.98,bend:-.02,dih:.02},{to:.40,bend:-.05,dih:-.02}],engines:[2,0],seed:3,band:{c:[.05,.10,.24],v0:.44,v1:.50},stabs:[1,0]}));
  box(-42,2,5987,2.1,2.1,8.5,1.38);box(-68,2.2,5992,2.2,2.2,11.5,1.16);box(-84,6,5999,.5,4.4,3.4,1.16);
  put(A,-46.5,.95,6002,.6,.05,.4,b=>turbofan(b,{r:1.12,l:4.2,c:[.05,.10,.24],det,seed:5}));box(-46.5,1,6002,1.2,1.1,2.1,.6);
  fire(-58,1.2,5990,11,true,{scorch:19,light:1.25});fire(-49,.9,5988,4.2,false,{scorch:9});fire(-70,2,5993,3.6,false,{scorch:0});fire(-38,.1,6005,1.7,false,{light:.7});
  debris(Ac,-54,5994,30,150*det|0,5,lane,{c:[.55,.55,.54]});debris(Ac,-33,5982,18,50*det|0,6,lane,{c:[.55,.55,.54],s:1.2});
  put(A,-31.5,0,6020,-.5,0,0,b=>truck(b,{kind:'fire',burn:1,det,seed:3}));box(-31.5,1.4,6020,1.3,1.4,4.1,-.5);put(A,-41,0,6034,.7,0,0,b=>truck(b,{kind:'fire',det,seed:2,on:1}));box(-41,1.5,6034,1.3,1.5,4.1,.7);put(A,-37,0,6051,1.9,0,0,b=>car(b,{van:1,c:[.55,.55,.53],det}));
  put(A,-52,0,5973,.9,0,.03,b=>stairs(b,{burn:1}));

  // ---------- mid runway: a second fight, shell holes, vehicles caught on the shoulder
  const veh=(b,x,z,ry,f,hx=1.3,hy=1.4,hz=4)=>{put(b,x,0,z,ry,0,0,f);box(x,hy,z,hx,hy,hz,ry)};
  veh(A,38,5958,.4,b=>truck(b,{burn:1,kind:'tarp',det,seed:1}));veh(A,-39,5868,2.6,b=>car(b,{burn:1,det,seed:2}),.9,.75,2.2);veh(A,41,5846,-.5,b=>armour(b,{tank:1,burn:1,popped:1,det}),1.8,1,3.5);veh(A,-36,5795,.2,b=>truck(b,{kind:'fuel',burn:1,det,seed:4,len:9.4}));veh(A,46.5,5842,1.9,b=>{b.at(0,.3,0,0,0,2.7);armour(b.push(),{tank:1,burn:1,det:.2,c:[.1,.1,.1]});b.pop()},1,.6,1.5);
  fire(-36,1,5797,5,true,{scorch:12});fire(41,1.2,5846,3,true,{scorch:8});fire(37,.6,5955,1.8,false);
  tower2(B,132,5806);
  veh(B,-38,5598,1.5,b=>truck(b,{kind:'mil',det,c:[.10,.11,.07],t:[.09,.10,.065]}));veh(B,37,5622,.3,b=>bus(b,{burn:1,det,seed:6}),1.4,1.5,6);veh(B,-41,5520,-.4,b=>armour(b,{burn:1,det}),1.5,1.3,3.7);veh(B,34,5452,2.9,b=>car(b,{burn:1,det,seed:8}),.9,.75,2.2);veh(B,-33,5330,.7,b=>truck(b,{burn:1,det,seed:9}));veh(B,40,5205,1.2,b=>truck(b,{burn:1,kind:'tarp',det,seed:5}));veh(B,-38,5125,.1,b=>car(b,{burn:1,van:1,det,seed:4}),.95,1,2.4);
  fire(37,1.2,5620,4,true,{scorch:9});fire(-33,.8,5331,3,true,{scorch:8});fire(41,1,5206,2.6,true,{scorch:7});
  // queue for the runway that never got away: one on the connector, a tail beyond it; fuel lorry burning on the right
  put(B,-61,3.5,5650,-1.571,.0,.03,b=>airliner(b,{det:det*.9,gear:1,nosegear:1,seed:31,burn:[{t:.46,a:0,s:.17,w:1.5,k:1.25},{t:.80,a:.5,s:.06,w:1,k:.9}],wings:[{},{to:.62,bend:-.10}],engines:[1,2],tailc:[.03,.17,.12],band:{c:[.03,.17,.12],v0:.44,v1:.5}}));box(-61,3.6,5650,2.2,2.2,19,-1.571);box(-77,8,5650,.6,4.5,3.5,-1.571);fire(-60,4,5650,8,true,{scorch:15});fire(-52,.2,5660,4,false);
  put(A,-52,1.65,5842,2.5,-.05,-.10,b=>airliner(b,{det:det*.9,parts:[.58,1],burn:[{t:.6,a:.3,s:.12,w:2,k:1.2}],wings:[0,0],engines:[0,0],seed:33,tailc:[.36,.05,.03],band:{c:[.36,.05,.03],v0:.44,v1:.5}}));box(-54,2.2,5846,2.2,2.2,8,2.5);box(-58,7,5852,.8,4,3.4,2.5);fire(-49.5,1,5838,6,true,{scorch:13});
  veh(A,47,5905,-.75,b=>truck(b,{kind:'fuel',burn:1,det,seed:14,len:12.5,axles:4}),1.4,1.6,6.2);fire(48,1.6,5903,10,true,{scorch:17,light:1.2});fire(43,.1,5912,4,false,{light:.8});flood(B,-37,5702,-1.3,{h:15,I:1100});flood(A,38,6002,1.9,{h:15,I:1300});
  fire(52,1,5548,6,true,{scorch:12});
  // tail section of another airliner further up on the right
  put(B,56,1.7,5545,-2.2,-.04,.12,b=>airliner(b,{det:det*.8,parts:[.55,1],burn:[{t:.55,a:0,s:.10,w:2.5,k:1.1}],wings:[0,0],engines:[0,0],seed:12,tailc:[.36,.05,.03],band:{c:[.36,.05,.03],v0:.44,v1:.5}}));box(56,2.4,5545,2.2,2.4,9,-2.2);box(64,7,5538,1,4,3,-2.2);
  put(C,-60,1.7,4560,.35,.0,-.2,b=>airliner(b,{det:det*.8,parts:[0,.62],burn:[{t:.4,a:0,s:.2,w:1.6,k:1.2}],wings:[{to:.6},{to:.95,bend:-.04}],engines:[2,2],seed:15}));box(-60,2,4560,2.2,2.2,13,.35);fire(-61,1.5,4560,8,true,{scorch:16});
  veh(C,38,4820,.6,b=>truck(b,{burn:1,det,seed:7}));veh(C,-36,4710,1.1,b=>armour(b,{burn:1,det}),1.5,1.3,3.7);veh(C,35,4420,2,b=>bus(b,{burn:1,det,seed:2}),1.4,1.5,6);fire(38,1,4820,3.4,true,{scorch:8});fire(36,1,4421,5,true,{scorch:10});
  {const R=rng(21);for(let i=0;i<26;i++){const s=i%2?1:-1,z=5990-i*84+R.range(-20,20),b=z>5700?Ac:Bc;if(z<3900)break;debris(b,s*R.range(24,40),z,R.range(8,18),(R.range(14,34)*det)|0,40+i,lane)}}
  for(const c of CRATERS){craterRim(c[1]>5700?Ac:c[1]>5000?Bc:C,c,c[0]+c[1],det);scorch.push([c[0],c[1],c[2]*2.2,.55])}

  // ---------- control tower island
  function tower2(b,x,z){put(b,x,0,z,-.5,0,.012,b=>tower(b,{det,a:-1.6}));box(x,20,z,3.4,20,3.4,0,'building');box(x,42,z,6,3,6,0,'building');box(x+9,2.6,z-1,8,2.7,11,-.5,'building');lamps.push({x:x-1,y:44,z:z+1,r:.9,c:WARM,I:7,halo:.5,flick:1});lights.push({x:x-3,y:9,z:z+9,I:260,radius:46,kind:1,size:1});lamps.push({x:x-3,y:6.5,z:z+8.6,r:.12,c:WHITE,I:60});lamps.push({x,y:49.5,z,r:.12,c:RED,I:50,flick:0})}

  // ---------- terminal and apron
  put(T,-430,0,5790,0,0,0,b=>terminal(b,{len:low?720:900,det:low?.3:.8,shock:.40,blast:[{z:-170,r:52,x:16,k:1.1},{z:-430,r:36,x:30,k:.95},{z:-655,r:64,x:8,k:1.15}],sign:{z:-262,w:[[[[0,.9],[0,.1],[1,.1],[1,.9]]],[[[0,.0],[1,.5],[0,1]],[[.4,.2],[.4,.8]]],[[[0,.5],[1,.5]]],[[[0,0],[1,0],[1,.8],[.5,.8],[.5,0],[0,.9]]]]}}));
  fire(-452,4,5622,13,true,{scorch:24});fire(-462,8,5365,8,true,{scorch:12});fire(-440,2,5140,16,true,{scorch:28});for(const z of[5760,5700,5560,5480,5250])lights.push({x:-436,y:5,z,I:z===5560?700:260,radius:46,kind:z%100?1:0,size:2});for(const[z,y]of[[5712,9],[5486,4],[5474,4]])lamps.push({x:-428,y,z,r:.35,c:WARM,I:5,halo:.4,flick:z===5486?2:0});
  [[5700,26],[5560,24,1],[5420,26],[5300,26,0,1],[5180,26,1],[5040,26]].forEach(([z,l,drop,burn])=>{put(Tp,-429,0,z+18,0,0,0,b=>jetBridge(b,{len:l,drop,burn}));box(-411,drop?2.5:5.4,z+18,17,drop?2.5:2,2,0)});
  const jet=(x,z,ry,o,rx=0,rz=0,y)=>{put(Tp,x,y??3.62,z,ry,rx,rz,b=>airliner(b,{det:det*.8,...o}));box(x,3.6,z,2.2,2.2,19,ry)};
  jet(-372,5700,1.571,{gear:1,nosegear:1,seed:21,tailc:[.05,.10,.24],band:{c:[.05,.10,.24],v0:.44,v1:.5}});
  jet(-372,5420,1.52,{seed:22,burn:[{t:.5,a:0,s:.24,w:1.5,k:1.25}],engines:[2,2],wings:[{bend:-.06,to:.9},{bend:-.07}],tailc:[.36,.05,.03]},0,.05,1.7);
  jet(-370,5180,1.6,{gear:1,nosegear:0,seed:23,tailc:[.03,.17,.12],burn:[{t:.68,a:.7,s:.08,w:.8,k:1}]},-.055,0,3.3);
  jet(-250,5905,.5,{seed:24,parts:[.40,1],burn:[{t:.4,a:0,s:.13,w:2,k:1.2}],engines:[1,2],wings:[{to:.5},{bend:-.05}]},.02,-.08,1.7);
  fire(-372,1.8,5421,9,true,{scorch:18});fire(-252,1.4,5911,4,true,{scorch:12});
  {const R=rng(5),V=[['cart',1],['tug'],['cart'],['truck'],['stairs'],['bus'],['car']];for(const[cx,cz,n]of[[-398,5668,9],[-392,5590,8],[-345,5745,7],[-398,5392,9],[-330,5470,5],[-390,5150,8],[-300,5250,5],[-398,5010,6]]){const dir=R()*3;for(let i=0;i<n*(low?.6:1);i++){const x=cx+R.range(-3,3)+Math.cos(dir)*i*3.6,z=cz+Math.sin(dir)*i*3.6+R.range(-2,2),ry=dir+R.range(-.4,.4)+1.57,bn=R()<.45?1:0;put(Tc,x,0,z,ry,0,R()<.12?1.5:0,b=>{const t=R();if(t<.55)cart(b,{box:R()<.6,burn:bn,seed:i});else if(t<.72)tug(b,{burn:bn,seed:i});else if(t<.84)car(b,{burn:bn,van:R()<.5,seed:i,det:.4});else if(t<.92)stairs(b,{burn:bn});else truck(b,{burn:bn,kind:'fuel',seed:i,det:.4})})}}}
  debris(Tc,-415,5622,48,120*det|0,31,null,{s:1.6,dir:0,spread:1.4});debris(Tc,-415,5140,56,120*det|0,32,null,{s:1.6,dir:0,spread:1.4});

  // ---------- hangars, right side; doors face the runway
  put(H,352,0,5215,0,0,0,b=>hangar(b,{det:low?.2:det,lit:1,seed:1,doors:[0,.35,5]}));for(const[x,z,r]of[[374,5203,.0],[377,5226,.12]])put(H,x,0,z,1.571+r,0,0,b=>fighter(b));put(H,328,0,5226,1.75,0,0,b=>fighter(b));
  put(H,350,0,5395,0,0,0,b=>hangar(b,{det:low?.2:det,seed:2,c:[.34,.31,.26],blast:[{x:22,z:6,r:17,k:1.3}],doors:[.2,1.3,4.4],fall:1.3}));put(H,374,0,5398,1.4,0,.1,b=>fighter(b,{burn:1}));put(H,352,0,5560,0,0,0,b=>hangar(b,{det:low?.2:det,seed:3,c:[.24,.27,.24],doors:[0,1,2,.4,4,5]}));
  for(const z of[5215,5395,5560])for(const s of[-1,1])box(377,6,z+s*29,26,6,1.5,0,'building');for(const z of[5215,5560])box(377,14,z,26,3,28,0,'building');box(402,8,5395,1,8,29,0,'building');
  lights.push({x:366,y:11,z:5205,I:1500,radius:70,kind:1,size:3},{x:345,y:6,z:5220,I:600,radius:60,kind:1,size:3});for(const z of[5196,5210,5226])lamps.push({x:374,y:12,z,r:.35,c:WARM,I:14,halo:.3,only:0});fire(374,1.5,5400,9,true,{scorch:16});
  put(H,250,0,5480,2.3,0,0,b=>fighter(b,{burn:1}));fire(250,1,5481,2.6,true,{scorch:8});put(H,216,0,5340,.4,0,0,b=>armour(b,{det}));put(H,205,0,5395,1.2,0,0,b=>truck(b,{kind:'tarp',c:[.1,.105,.07],det}));put(H,196,0,5600,.8,0,0,b=>truck(b,{burn:1,det,seed:3}));put(H,260,0,5700,2,0,0,b=>truck(b,{kind:'fuel',det,c:[.10,.105,.07],t:[.10,.11,.07]}));
  for(let i=0;i<7;i++){barrier(H,168+i*3.3,5470+(i%2)*.4,.05*i);}bagsRow(H,172,5472.5,186,5473,5,8);
  put(H,250,0,6150,0,0,0,b=>radar(b));box(250,8,6150,3,8,3);box(250,20,6150,5,3,5);

  // ---------- fuel farm
  berm(F,346,452,4600,4704);berm(F,346,452,4722,4840);for(const[x,z,r,h,k]of[[374,4640,13,14,1],[422,4650,15,15,0],[378,4672,8,10,0],[372,4775,16,15,1.2],[424,4760,12,13,.8],[420,4806,13,14,0]]){put(F,x,0,z,(x+z)%6,0,0,b=>tank(b,r,h,{k,seed:x}));box(x,h/2,z,r*.8,h/2,r*.8,0,'building')}
  fire(374,9,4640,18,true,{scorch:26,light:1.5});fire(372,9,4775,25,true,{scorch:34,light:1.6});fire(424,8,4760,14,true,{scorch:20});for(let i=0;i<4;i++){F.mat(L.PANEL,.5,.2).col(.30);F.beam([340,.6+i*.02,4604+i*.9],[340,.6,4836+i*.2],.32,.32,{n:8});}
  veh(F,322,4880,1.4,b=>truck(b,{kind:'fuel',burn:1,det,seed:1}));veh(F,318,4760,.1,b=>truck(b,{kind:'fuel',det}));

  // ---------- lights along the runway, signs, PAPI, approach lights
  const lamp=(b,x,z,c,I,o={})=>{metal(b,.25);b.cyl(x,0,z,.10,.08,.26,{n:6});b.mat(L.GLASS,.15).col(.2);b.cyl(x,.26,z,.07,.05,.10,{n:6});if(I)lamps.push({x,y:o.y||.34,z,r:.055,c,I,halo:1,flick:o.flick,dir:o.dir})};
  for(let i=0;i<=43;i++){const z=6400-i*60;for(const s of[-1,1]){const h=hash(i,s+5)%100,b=z>5700?A:z>5000?B:C;if(h<30)continue;lamp(b,s*29,z,z<4400?[1,.75,.25]:WHITE,h<46?0:130,{flick:h<54?2:0})}}
  for(let i=-8;i<=8;i++){const h=hash(i+20,9)%100;if(Math.abs(i)<4||h<35)continue;lamp(A,i*3.1,6402.5,GREEN,h<45?0:80)}
  for(let i=0;i<9;i++)if(hash(i,4)%100>40)lamp(C,(i-4)*6,3798,RED,80);
  for(let i=0;i<70;i++){const z=6360-i*36,h=hash(i,31)%100;if(h<45)continue;lamp(z>5700?A:z>5000?B:C,TX+(i%2?13:-13),z,BLUE,45,{flick:h<52?2:0})}
  for(let i=0;i<4;i++){const x=-41-i*9;metal(A,.3);A.box(x,.35,6005,.8,.35,.9);if(i!==2)lamps.push({x,y:.55,z:6005.5,r:.12,c:i<2?RED:WHITE,I:60,halo:.9,dir:[0,1]})}
  for(let k=1;k<=11;k++){const z=6400+k*30;for(let i=-2;i<=2;i++){const h=hash(k,i+9)%100;metal(A,.3);A.beam([i*1.2,0,z],[i*1.2,.5+k*.10,z],.05,.05);if(h>38)lamps.push({x:i*1.2,y:.6+k*.10,z,r:.09,c:WHITE,I:70,halo:1,dir:[0,1],flick:h<48?2:0})}}
  const sign=(b,x,z,ry,c,lit,rz=0)=>{b.push().at(x,0,z,ry,0,rz);metal(b,.2);for(const s of[-1,1])b.beam([s*.7,0,0],[s*.7,.5,0],.06,.06);b.mat(L.PANEL,.4,0,lit?.10:0).col(...c);b.box(0,.45,0,2.0,.85,.16,{b:.03});b.mat(L.PANEL,.5).col(.02);for(let i=0;i<3;i++)b.box(-.6+i*.5,.6,.085,.09,.55,.01);b.box(.55,.85,.085,.5,.08,.01);b.pop();lit&&lights.push({x,y:.9,z:z+.6,I:4,radius:9,kind:1,size:.6})};
  sign(A,-36.5,6362,0,[.55,.04,.03],1);sign(A,36,6362,0,[.55,.04,.03],0,.2);sign(B,-37,5668,0,[.50,.36,.03],1);sign(B,38,5668,.3,[.50,.36,.03],0);sign(B,-37,5205,0,[.5,.36,.03],1);
  // windsock mast
  metal(A,.4);A.beam([-46,0,6146],[-46,7,6146],.12,.12,{n:7});
  A.push().at(-46,6.8,6146,-1.18,Math.PI/2+.32);for(let i=0;i<5;i++){A.mat(L.CLOTH,.9).col(...(i%2?[.5,.5,.48]:[.50,.13,.03]));A.cyl(0,i*.62,0,.42-i*.05,.37-i*.05,.62,{n:10,cap:0});A.at(0,0,0,0,.05)}A.pop();
  // ---------- the alert base: crew building, shelter with the second jet, the stand the player walks to
  {const S=sec('alert'),n=low?10:18,X0=-214,X1=-189,zc=6281,rz=11.5,ry=8.4,arch=(k,x,t)=>{const a=t*Math.PI;return[x,Math.sin(a)*(ry+k),zc-Math.cos(a)*(rz+k)]};
    S.mat(L.CLOTH,.92).col(.062,.066,.050);S.sheet(5,n,(i,j,u,v)=>[...arch(.7,X0+(X1-X0)*u,v),v*31,u*25,.6+.4*Math.sin(v*Math.PI),.9],null,false);S.sheet(5,n,(i,j,u,v)=>[...arch(0,X0+(X1-X0)*u,v),u*25,v*31,.45+.4*u,.6],null,true);conc(S,.9);S.sheet(1,n,(i,j,u,v)=>[...arch(i?.7:0,X1,v),i*.7,v*31,1,.9],null,false);S.sheet(3,n,(i,j,u,v)=>{const p=arch(0,X0+.2,v);return[p[0],p[1]*u,zc+(p[2]-zc)*u,p[1]*u,p[2]*u,.4,.5]},null,true);S.sheet(3,n,(i,j,u,v)=>{const p=arch(.7,X0,v);return[p[0],p[1]*u,zc+(p[2]-zc)*u,p[1]*u,p[2]*u,.8,.7]},null,false);
    put(S,-201,0,zc,-Math.PI/2,0,0,b=>fighter(b,{}));box(-201.5,4.3,zc-11.2,12.5,4.3,1);box(-201.5,4.3,zc+11.2,12.5,4.3,1);box(X0,4,zc,.7,4,11);
    // crew building: door towards the jets
    const cx=-205,cz=6255.5;S.mat(L.CLOTH,.82).col(.088,.092,.084);S.box(cx,0,cz,18,4.1,9,{b:.05});
    S.mat(L.CLOTH,.9).col(.030,.033,.032);S.box(cx,0,cz,18.16,.55,9.16);S.mat(L.CLOTH,.7,.1).col(.048,.052,.046);for(let i=0;i<=6;i++)for(const s of[-1,1])S.box(-214+i*3,.5,cz+s*4.52,.14,3.6,.07);for(let i=0;i<=3;i++)for(const s of[-1,1])S.box(cx+s*9.02,.5,6251+i*3,.07,3.6,.14);
    metal(S,.20,.5);S.beam([-195.94,.1,6259.4],[-195.94,4.1,6259.4],.09,.09,{n:8});S.beam([-195.9,3.2,6253],[-195.9,3.2,6259],.05,.05,{n:6});S.mat(L.PANEL,.5,.3).col(.30,.31,.30);S.box(-195.6,1.1,6256.2,.7,1.05,1.5,{b:.04});S.mat(L.CLOTH,.6).col(.015);S.box(-195.24,1.22,6256.2,.03,.8,1.1);S.mat(L.PANEL,.5,.3).col(.30,.31,.30);S.box(-202.6,1.3,6260.08,1.3,.95,.06);S.mat(L.CLOTH,.9).col(.22,.20,.15);S.box(-202.6,1.38,6260.12,1.12,.78,.03);
    metal(S,.25);S.beam([-211,4.4,6253],[-211,9.2,6253],.07);S.beam([-211.9,8.3,6253],[-210.1,8.3,6253],.04);S.beam([-211.7,7.5,6253],[-210.3,7.5,6253],.04);S.mat(L.PANEL,.7,.1).col(.11,.12,.10);S.box(cx,4.1,cz,18.6,.28,9.6);S.box(cx,4.38,cz-1,5,.9,3);S.box(-200,2.75,6260.7,3.2,.14,1.7);metal(S,.3);S.beam([-201.4,0,6261.4],[-201.4,2.75,6261.4],.08);S.beam([-198.6,0,6261.4],[-198.6,2.75,6261.4],.08);
    S.mat(L.CLOTH,.5,.1).col(.045,.065,.055);S.box(-200,0,6260.02,1.5,2.35,.1);S.mat(L.GLASS,.15,0,.022).col(1,.74,.42);S.box(-200,1.45,6260.08,.5,.6,.06);for(const x of[-211.5,-208.6,-205.7])S.box(x,1.5,6260.02,2.1,1.1,.08);S.mat(L.PANEL,.6).col(.55,.17,.03);S.box(-205,3.25,6260.03,8.2,.42,.06);S.mat(L.PANEL,.6).col(.6,.58,.5);for(let i=0;i<7;i++)S.box(-208.1+i*1.03,3.36,6260.07,.55,.2,.05);
    box(cx,2.1,cz,9,2.1,4.5,0,'building');lamps.push({x:-200,y:2.66,z:6261,r:.09,c:WARM,I:40,halo:.18});lights.push({x:-200,y:2.5,z:6261.8,I:120,radius:22,kind:1,size:.6});
    bagsRow(S,-218,6249,-218,6262,6,1);bagsRow(S,-196,6248.6,-188,6248.6,4,2);barrier(S,-183,6252,.05);barrier(S,-179.6,6252.2,-.04);barrier(S,-176.2,6252,.08);box(-179.6,.5,6252,5.2,.5,.5);
    const R=rng(5);crate(S,-194,6257.5,R);crate(S,-192.8,6257.1,R);crate(S,-193.5,6258.6,R);for(const[x,z]of[[-188.5,6256],[-187.8,6256.6],[-188.7,6256.9]])barrel(S,x,z,R);put(S,-176,0,6297,1.75,0,0,b=>tug(b));put(S,-187,0,6299.5,1.62,0,0,b=>truck(b,{kind:'fuel',det,c:[.16,.18,.12],len:9.4}));box(-187,1.6,6299.5,4.7,1.7,1.35);
    for(const[x,z]of[[-172,6274],[-172,6288],[-152,6273.6],[-152,6288.4]])cone(S,x,z,R,false);cable(S,[[-176,.5,6296],[-173,.03,6293],[-170,.03,6287],[-166,.03,6284]]);
    flood(S,-178,6303,2.1+Math.PI,{h:11,I:1000});flood(S,-146,6256,.35+Math.PI,{h:11,I:900})}
  // ---------- fence and things along it
  const Fe=sec('fence',2500);sectors[sectors.length-1].cast=false;fence(Fe,[[-985,6786],[586,6786],[586,3414],[-985,3414],[-985,6786]],low?16:4.5,3,null);
  // people came this way: cars left on the forecourt behind the terminal
  if(!low){const R=rng(77);for(let i=0;i<70;i++){const row=i%7,x=-570-row*22,z=5110+Math.floor(i/7)*44+R.range(-9,9);if(R()<.3)continue;put(Tp,x,0,z,1.57+(R()<.5?3.14:0)+R.range(-.06,.06),0,0,b=>car(b,{det:.3,burn:R()<.4,seed:i,van:R()<.2,c:R.pick([[.3,.3,.31],[.05,.05,.055],[.45,.45,.44],[.22,.03,.025],[.04,.07,.14]])}))}}

  // ---------- grass standing up along the edges of the concrete
  {const G=sec('grass',260),R=rng(99),n=low?1500:4200;for(let i=0;i<n;i++){const s=R()<.5?-1:1,z=6460-Math.pow(R(),1.35)*1500,x=s*(33+Math.pow(R(),2.2)*34);const t=surface(x,z);if(t!=='grass')continue;const c=noise3(x*.12,z*.12,4),h=R.range(.16,.50)*(.6+c);if(c<.35&&R()<.7)continue;const g=R.range(.7,1.3);G.mat(L.CLOTH,.95).col(.115*g,.100*g,.045*g);const w=R.range(.25,.6),a=R()*3.14,ca=Math.cos(a),sa=Math.sin(a);G.need(15,15);for(let k=0;k<5;k++){const o=(k/5-.4)*w+R.range(-.05,.05),l=R.range(-.15,.15)+.08,hh=h*R.range(.6,1.1),v=G.v,q=R.range(-.1,.1);G.vert(x+ca*(o-.018)-sa*q,0,z+sa*(o-.018)+ca*q,-sa*.4,1,ca*.4,0,0,.35,.6);G.vert(x+ca*(o+.018)-sa*q,0,z+sa*(o+.018)+ca*q,-sa*.4,1,ca*.4,.05,0,.35,.6);G.vert(x+ca*(o+l)-sa*(q+l),hh,z+sa*(o+l)+ca*(q+l),-sa*.4,1,ca*.4,.02,hh,1,1.2);G.tri(v,v+1,v+2)}}sectors[sectors.length-1].cast=false}
  fitColliders(sectors,colliders);
  // title screen cameras: absolute position and target, vertical fov for landscape
  const views=[{name:'behind the left wing',X:-15,Z:6272,y:1.5,tx:4,tz:6215,ty:3.4,fov:50},{name:'nose, floodlit',X:13,Z:6231,y:1.2,tx:-3,tz:6262,ty:4,fov:50}];
  return{sectors:sectors.filter(s=>s.batch.i),colliders,fires,lights,lamps,scorch,near:[...near.slice(0,4),...near.slice(-2)],gain:1,views}}
