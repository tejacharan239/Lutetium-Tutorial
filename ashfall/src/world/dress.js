// Street dressing: traffic, wrecks, trees, lamps, rubble, signs, boats, skyline filler, fires. Pure (no three.js).
import {CONC,STEEL,RUST,GLOW,GLASS,DARK,BLINK,BLACK} from './rig.js';
import {CARCOL} from './obstacles.js';
// Ground surface types (ground shader)
export const S_ASPHALT=0,S_ONEWAY=1,S_STREET=2,S_PAVING=3,S_GREEN=4,S_LOT=5,S_COBBLE=6,S_QUAY=7,S_WATER=8;
export const WATER_Y=-2.4,FAR_U=820;

// Cross-section of a block, one side: [u0,u1,y,type,laneCentre,halfWidth]. ground.js extrudes it, dress() places things on it.
export function section(b,k){const h=b.hw,pave=b.cobble?S_COBBLE:S_PAVING,kind=b.sides[k].kind,a=[];
  if(b.water)a.push([0,27,WATER_Y,S_WATER],[27,33,.18,S_QUAY],[33,47,0,S_STREET,40,7],[47,h,.15,pave]);
  else a.push([0,3,.17,b.type==='port'||b.type==='freeway'?S_PAVING:S_GREEN],[3,21,0,S_ONEWAY,12,9],[21,28,.17,b.type==='port'||b.rail===k?S_PAVING:S_GREEN],[28,39,0,S_STREET,33.5,5.5],[39,h,.15,pave]);
  if(kind==='basin'){a.push([h,FAR_U,WATER_Y,S_WATER]);return a}
  a.push([h,h+44,.15,kind==='park'?S_GREEN:kind==='gap'?pave:S_LOT]);
  for(const d of[44,100,156])a.push([h+d,h+d+(d===44?14:12),0,S_STREET,h+d+(d===44?7:6),d===44?7:6],[h+d+(d===44?14:12),d===156?FAR_U:h+d+56,.15,S_LOT]);
  return a}

const LEN={sedan:4.7,suv:4.9,van:5.6,bus:12.2,truck:15.5,tank:8};
const STEELC=[.13,.14,.14],WARM=[1,.62,.3],COOL=[.82,.9,1];

export function dress(b,g,r,{P,point,course}){
  const{sa,sb,hw,type}=b,len=sb-sa,at={x:0,heading:0},pt=[0,0],D=type,ruin=type==='ruin',port=type==='port';
  const on=s=>{course(s,at);return g.frame(at.x,-s,at.heading)}; // frame on the centre line at s
  const col=[],site=b.site,clearAll=site?.clearAll,busy=u=>site&&(site.clear||[]).some(c=>Math.abs(c-u)<6);
  const nearSite=(s,u)=>site&&Math.abs(s-site.s)<(clearAll?34:site.kind==='toppled'?26:14)&&(clearAll||site.kind==='toppled'&&u*site.k>-6||site.kind==='gate'||busy(u)||site.kind==='gantry'&&Math.abs(Math.abs(u)-33)<5);
  const power=r.chance(ruin?.12:port?.4:.55);
  const scorch=(u,z,s,a=.85)=>g.put('scorch',u,.0,z,r()*6.28,s,1,s,null,a);

  // ---------------------------------------------- traffic
  const jam=.5+.5*Math.sin(b.j*.9+1)*Math.sin(b.j*.37),dens={core:.95,old:.6,river:.6,freeway:1,port:.42,ruin:.6}[D];
  const car=(t,u,s,yaw,o={})=>{on(s);const burnt=o.burnt??r.chance(ruin?.55:.13),lit=!burnt&&r.chance(ruin?.06:.32),c=t==='bus'?r.pick([[.5,.5,.48],[.35,.05,.03],[.5,.34,.04],[.07,.12,.2]]):t==='truck'?r.pick([[.6,.6,.58],[.45,.45,.43],[.1,.14,.22],[.34,.07,.04]]):r.pick(CARCOL);
    g.put(t,u,o.y||0,0,yaw,1,1,1,c,burnt?1+r()*.9:lit?2:0,o.pitch||0,o.roll||0);
    if(burnt){scorch(u,0,LEN[t]*1.7,.9)}else if(lit){const f=Math.abs(yaw)<1.57?-1:1;g.put('glow',u+Math.sin(yaw)*0-Math.sin(yaw)*(LEN[t]/2+5),.06,-Math.cos(yaw)*(LEN[t]/2+5),yaw,6,1,15,WARM,.16)}
    if(t==='bus'||t==='truck'||t==='tank'){const H=t==='bus'?3.2:t==='truck'?4:2.6;g.solid(u,H/2,0,t==='tank'?3.6:2.6,H,LEN[t],yaw,0,0)}return burnt};
  const pick=()=>{const x=r();return port?(x<.3?'sedan':x<.45?'suv':x<.6?'van':'truck'):x<.52?'sedan':x<.8?'suv':x<.91?'van':x<.96?'bus':'truck'};
  let wrecks=0;
  if(b.water){for(const k of[-1,1])for(const l of[36.4,43.6]){let s=sa+8+r()*12;while(s<sb-8){const t=pick(),L=LEN[t];if(r.chance(dens*(.5+jam)))car(t,k*l+r.range(-.3,.3),s+L/2,(l>40?0:Math.PI)+(k>0?0:Math.PI)+r.range(-.05,.05));s+=L+r.range(2,9)}}}
  else for(const k of[-1,1]){const dir=k>0?0:Math.PI,out=r.chance(.5)?1.25:.55;
    for(let l=0;l<5;l++){let s=sa+7+r()*10;const lane=5.2+3.4*l;while(s<sb-9){const t=pick(),L=LEN[t];
        if(!nearSite(s,k*lane)&&r.chance(Math.min(.95,dens*(.3+jam*1.05)*out))){const skew=r.chance(ruin?.4:.12);car(t,k*lane+r.range(-.35,.35),s+L/2,dir+(skew?r.range(-.7,.7):r.range(-.035,.035)));s+=L+r.range(1.4,5)}else s+=L+r.range(3,14)}}
    if(b.rail!==k){let s=sa+7;while(s<sb-8){const t=r.chance(.85)?r.pick(['sedan','suv','sedan','van']):'truck',L=LEN[t];if(!nearSite(s,k*37.6)&&r.chance(.6*(1-.4*jam)))car(t,k*37.8,s+L/2,(r.chance(.5)?0:Math.PI)+r.range(-.03,.03));s+=L+r.range(.9,3)}}
    // pile-ups
    if(r.chance(ruin?.7:.3)){const s0=r.range(sa+12,sb-12),u0=k*r.range(7,17);if(!nearSite(s0,u0)){wrecks++;for(let i=0,n=r.int(3,6);i<n;i++)car(r.pick(['sedan','suv','van','sedan','bus']),u0+r.range(-6,6),s0+r.range(-9,9),r()*6.28,{burnt:r.chance(.75),roll:r.chance(.15)?Math.PI:0,y:0});
        on(s0);if(r.chance(.75))g.o.wreckFire=[u0,s0];for(let i=0;i<3;i++)g.put('rubbleB',u0+r.range(-8,8),0,r.range(-9,9),r()*6,r.range(1,2),r.range(.6,1.2),r.range(1,2))}}}
  // checkpoint: tanks, jersey barriers
  if(!b.water&&!site&&!b.cross&&r.chance(ruin||D==='core'?.16:.08)){const s=sa+16,k=r.sign();on(s);for(let i=0;i<9;i++)if(i!==4)g.put('jersey',-19+i*4.6,0,r.range(-.4,.4),Math.PI/2+r.range(-.08,.08));
    for(const u of[-12,12])car('tank',u*k,s+9,r.range(-.25,.25)+Math.PI,{burnt:r.chance(.25)});}

  // ---------------------------------------------- street furniture
  if(!b.water&&!port){for(let s=sa+4;s<sb-3;s+=3.95){if(D==='freeway'||hash1(b.j)<.3){on(s);if(!nearSite(s,0))g.put('jersey',0,.12,0,r.range(-.02,.02))}}}
  const lampU=b.water?31:24.5;
  for(let i=0,n=Math.max(2,Math.round(len/34));i<n;i++){const s=sa+len*(i+.5)/n;on(s);
    for(const k of[-1,1]){if(b.rail===k||nearSite(s,k*lampU)||busy(k*lampU))continue;const fallen=r.chance(ruin?.45:.05);if(fallen){g.put('lamp',k*lampU,.4,0,r()*6.28,1,1,1,STEELC,0,0,1.5);continue}
      const l=power&&r.chance(.9);g.put('lamp',k*lampU,0,0,k>0?0:Math.PI,1,1,1,STEELC,l?2:0);g.solid(k*lampU,5.6,0,.3,11.2,.3);
      if(l){const c=hash1(b.j>>2)<.5?WARM:COOL;g.put('glow',k*(lampU-3),.07,0,0,24,1,24,c,.2)}}
    if(b.sides[-1].kind!=='basin')0}
  // trees on side medians / quay / parks
  const tree=(u,z,sc=1)=>{const dead=r.chance(ruin?.85:D==='old'?.4:.35);if(dead)g.put('treeB',u,0,z,r()*6.28,sc,sc*r.range(.8,1.1),sc,null,r.chance(.6)?1:0);else{const q=r.range(.7,1.1),y=r.range(.8,1.25);g.put('treeA',u,0,z,r()*6.28,sc*r.range(.9,1.15),sc*r.range(.85,1.1),sc,[q*y,q,q*.8],0)}};
  if(!port)for(let s=sa+6;s<sb-5;s+=r.range(8.5,13)){on(s);for(const k of[-1,1]){if(b.rail===k)continue;const u=k*(b.water?31.6:24.6+r.range(-.5,.5));if(nearSite(s,u)||busy(u))continue;if(r.chance(.72)){tree(u,3,r.range(.75,1));g.solid(u,2.6,3,.6,5.2,.6)}
      if(D==='old'&&r.chance(.6))tree(k*(hw-9.5),0,r.range(.55,.7))}}
  for(const k of[-1,1]){const S=b.sides[k];if(S.kind==='park'){for(let i=0;i<22;i++){on(r.range(sa+5,sb-5));tree(k*(hw+r.range(3,41)),0,r.range(.9,1.35))}
      if(r.chance(.5)){on((sa+sb)/2);g.box(k*(hw+22),1.6,0,5,3.2,5,CONC,[.3,.29,.27],true);g.box(k*(hw+22),6,0,1.7,6,1.7,CONC,[.3,.29,.27],true)}}
    if(S.kind==='gap'){for(let i=0;i<9;i++){on(r.range(sa+6,sb-6));if(port)stack(g,r,k*(hw+r.range(5,38)));else car(r.pick(['sedan','suv','van']),k*(hw+r.range(4,40)),r.range(sa+6,sb-6),r.pick([0,Math.PI])+Math.PI/2)}}
    if(S.kind==='ruinfield')for(let i=0;i<8;i++){on(r.range(sa+8,sb-8));const s=r.range(7,15);g.put(i&1?'rubbleA':'rubbleB',k*(hw+r.range(2,40)),0,0,r()*6,s,s*r.range(.4,.8),s)}
    if(!port&&!b.water&&b.rail!==k&&r.chance(.5)){on(sa+len*.3);g.put('shelter',k*40.6,.15,0,k>0?0:Math.PI,1,1,1,STEELC,power?2:0)}
    // rubble at the foot of damaged facades
    for(const e of b.buildings)if(e.row===0&&!e.obstacle&&Math.sign(e.x-0)!==0&&e.damage>.5){const f=front(b,e,k);if(!f)continue;on(f.s);const s=r.range(5,10)*(ruin?1.25:1);
        g.put('rubbleA',k*(hw-1),0,r.range(-4,4),r()*6,s,s*r.range(.45,.8),s);if(r.chance(.6))g.put('rubbleB',k*(hw-s*.9),0,r.range(-10,10),r()*6,s*.7,s*.5,s*.7);g.solid(k*(hw-1),s*.22,0,s*1.1,s*.44,s*1.1);scorch(k*(hw-6),0,s*3,.6)}}
  for(let i=0,n=ruin?16:6;i<n;i++){on(r.range(sa,sb));const s=r.range(.8,ruin?3.4:2.2),u=r.sign()*(b.water?r.range(33,hw-2):r.range(3,hw-2));g.put('rubbleB',u,0,0,r()*6,s,s*r.range(.35,.7),s)}
  // craters
  for(let i=0,n=ruin?r.int(1,3):r.chance(.22)?1:0;i<n;i++){const s=r.range(sa+8,sb-8),u=b.water?r.sign()*40:r.range(-19,19);if(nearSite(s,u))continue;on(s);const c=r.range(3.5,8);g.put('crater',u,.01,0,r()*6,c,c*.32,c);scorch(u,0,c*4.6,.95)}

  // ---------------------------------------------- port
  if(port)for(const k of[-1,1]){for(let i=0;i<4;i++){on(r.range(sa+8,sb-8));if(!nearSite(0,0))stack(g,r,k*(hw-r.range(8,11)))}
    if(r.chance(.35)&&b.sides[k].kind==='gap'){on((sa+sb)/2);const R=r.range(9,13),h=r.range(11,17);g.put('tankcyl',k*(hw+22),0,0,r()*6,R,h,R,r.pick([[.42,.42,.4],[.3,.31,.32],[.33,.22,.12]]),r.chance(.3)?1:0);g.solid(k*(hw+22),h/2,0,R*1.75,h,R*1.75)}
    if(r.chance(.3)){on(sa+len*r.range(.2,.8));const h=r.range(55,95);g.cyl(k*(hw+51),0,0,2.6,h,CONC,[.34,.3,.27],true);g.cyl(k*(hw+51),h-6,0,2.72,2.4,STEEL,[.4,.05,.03]);g.box(k*(hw+51),h+.6,0,.8,.8,.8,BLINK,[.9,.05,.02])}}
  // ---------------------------------------------- elevated railway along the avenue
  if(b.rail){const k=b.rail,u=k*33.5,n=Math.ceil((b.c1-b.c0)/18),col=[.075,.095,.09];g.kind='obstacle';
    for(let i=0;i<n;i++){const s0=b.c0+(b.c1-b.c0)*i/n,s1=b.c0+(b.c1-b.c0)*(i+1)/n,sm=(s0+s1)/2;on(sm);const l=(s1-s0)/Math.cos(at.heading)*(1+Math.abs(u)*6e-4)+.3;
      for(const q of[-1,1]){g.box(u+q*3.6,7.1,0,.5,1.6,l,STEEL,col);g.box(u+q*4.7,8.5,0,.12,1,l,STEEL,col)}
      g.box(u,7.9,0,9.4,.35,l,CONC,[.15,.145,.14]);for(const t of[-3.1,-1.7,1.7,3.1])g.box(u+t,8.16,0,.12,.16,l,RUST,[.1,.06,.04]);
      g.solid(u,7.7,0,9.6,2.6,l);
      const inC=sm<sa+1||sm>sb-1;if(!inC||i===n-1){for(const q of[-1,1]){g.box(u+q*3.6,3.2,0,.6,6.4,.6,STEEL,col);g.solid(u+q*3.6,3.2,0,.7,6.4,.7);g.beam(u+q*3.6,5,0,u+q*2,6.6,0,.3,.3,STEEL,col)}g.box(u,6.5,0,8.4,.7,.6,STEEL,col)}}
    g.kind='prop';const tr=Math.floor(b.j/4);if(hash1(tr)<.6&&b.j%4<2){for(let s=b.c0+10;s<b.c1-9;s+=20.4){on(s);const burnt=r.chance(.3);g.put('traincar',u-1.0*k-1.4*k,8.2,0,0,1,1,1,[.33,.35,.37],burnt?1.5:r.chance(.5)?2:0);g.solid(u-2.4*k,10,0,3,3.8,20)}}}
  if(D==='freeway'&&!site&&b.j%3===1){on(sa+len*.55);const k=-(b.rail||1);for(const u of[k*2,k*22.5]){g.box(u,4.1,0,.45,8.2,.45,STEEL,STEELC);g.solid(u,4.1,0,.5,8.2,.5)}for(const y of[7.2,8.2])g.beam(k*2,y,0,k*22.5,y,0,.18,.18,STEEL,STEELC);
    g.solid(k*12.2,8,0,21,2.6,.8);for(const u of[7,16])g.put('panel',k*u,8.1,.35,k>0?0:0,7.4,2.6,1,[r.int(0,2),0,0],power?1:.05)}
  // ---------------------------------------------- crossing
  on(b.c0);const cw=b.w0;
  if(!b.water||!b.waterPrev)for(const[a,q]of[[1,1],[-1,-1],[1,-1],[-1,1]]){if(b.cross&&b.cross.kind!=='x')break;if(r.chance(ruin?.5:.1))continue;if(b.rail===a)continue;const u=a*(b.water?33:22.4);g.put('signal',u,.1,q*(cw+1),a>0?0:Math.PI,1,1,1,STEELC,power?2:0);g.solid(u,3.2,q*(cw+1),.3,6.4,.3)}
  if(!b.water&&!b.cross&&r.chance(.5)){for(const z of[-cw-1,cw+1])g.cable(-hw+2,10.5,z,hw-2,10.5,z,1.6,.022,8)}
  // canal: low bridges, boats
  if(b.water){if(b.waterPrev){const hasBridge=!b.cross&&(b.j%2===0);b.bridge=hasBridge;if(hasBridge){const col=[.1,.035,.03];on(b.c0);for(const q of[-1,1]){const z=q*(cw-1);for(let i=0;i<9;i++){const x=-27+i*6,h=x=>1.2+5.2*(1-(x/27)**2);g.beam(x,h(x),z,x+6,h(x+6),z,.5,.6,STEEL,col);if(i)g.beam(x,0,z,x,h(x),z,.25,.3,STEEL,col);if(i)g.beam(x,.2,z,x+(i<5?-6:6),h(x+(i<5?-6:6)),z,.18,.2,STEEL,col)}
          g.box(0,.55,z,54,1.1,.5,STEEL,col);g.solid(0,3,z,40,6,.7)}g.box(0,-.7,0,54,1.1,2*cw,STEEL,col);for(const u of[-20,20])g.box(u,-1.8,0,3,3,2*cw-2,CONC,[.2,.19,.18])}}
    for(let i=0,n=r.int(1,3);i<n;i++){const s=sa+len*(i+.5)/n,k=r.sign();on(s);const t=r.chance(.4)?'barge':'boat',f=r.chance(.3);g.put(t,k*(t==='barge'?18.5:22),WATER_Y,0,r.range(-.06,.06)+(r.chance(.5)?Math.PI:0),1,1,1,r.pick([[.6,.6,.58],[.12,.05,.035],[.05,.09,.14]]),f?1.4:r.chance(.4)?2:0,0,f?.16:0);if(t==='barge')g.solid(k*18.5,0,0,9,5,38);if(f&&r.chance(.6))g.o.wreckFire??=[k*20,s]}
    for(const k of[-1,1]){for(let i=0,n=Math.floor(len/3);i<n;i++){on(sa+(i+.5)*len/n);g.box(k*27.3,.65,0,.14,.95,.14,STEEL,STEELC)}const m=6;for(let i=0;i<m;i++){on(sa+(i+.5)*len/m);g.box(k*27.3,1.1,0,.1,.08,len/m+.4,STEEL,STEELC)}}}
  // billboards on low roofs / on posts
  for(const e of b.buildings)if(e.row===0&&!e.obstacle&&e.tiers[0].y1<60&&e.tiers.length<3&&e.damage<.5&&!port&&r.chance(.22)){const k=Math.sign(pointU(b,e)),f=front(b,e,k);if(!f)continue;on(f.s);const y=e.tiers[0].y1,w=r.range(9,13);const u=k*(hw+4.5);
      g.put('panel',u,y+4.4,0,-k*Math.PI*.36,w,w*.42,1,[r.int(3,7),0,0],power&&r.chance(.7)?1:.03);for(const q of[-1,0,1])g.beam(u+k*.6+q*w*.12*k,y,q*w*.36,u+k*.6+q*w*.12*k,y+4,q*w*.36,.2,.2,STEEL,STEELC)}

  // ---------------------------------------------- filler skyline beyond the rows (drawn as one cheap instanced box set)
  for(const k of[-1,1])if(b.sides[k].kind!=='basin'){const h0=P.h1[0]*.55,h1=P.h1[1]*.6;for(let i=0;i<20;i++){const u=hw+236+Math.pow(r(),1.25)*560,s=r.range(b.c0,b.c1);const h=Math.max(8,h0+(h1-h0)*Math.pow(r(),2.4)),w=r.range(18,38);point(s,k*u,pt);course(s,at);const q=r.range(.6,1.2);
      g.frame(pt[0],pt[1],at.heading);g.put('sky',0,h/2,0,0,w,h,r.range(18,40),[.2*q,.18*q,.165*q],r())}}

  // ---------------------------------------------- fires: at most 3 a block, 1 heavy smoke column
  const F=g.o.fires;let smoky=F.filter(f=>f.smoke).length;
  if(smoky>1){let n=0;for(const f of F)if(f.smoke&&++n>1)f.smoke=false;smoky=1}
  if(g.o.wreckFire&&F.length<3){const[u,s]=g.o.wreckFire;on(s);const big=!smoky&&r.chance(.5);g.fire(u,.6,0,r.range(4,8),big);if(big)smoky++}
  if(F.length<2&&!b.water&&r.chance(.05)){on(r.range(sa,sb));const u=r.sign()*r.range(6,18);g.fire(u,.1,0,r.range(8,12),false);g.put('crater',u,.01,0,0,3,.7,3)} // ruptured gas main
  for(const e of b.buildings)if(F.length<3&&e.damage>.5&&!e.obstacle&&e.row<2&&r.chance(e.row?.25:.6)){const k=Math.sign(pointU(b,e)),t=e.tiers[0],big=!smoky&&r.chance(.55),roof=r.chance(.3)&&e.row===0,w=t.w/2,c=Math.cos(e.yaw),s=Math.sin(e.yaw);
      if(roof){const T=e.tiers[e.tiers.length-1];F.push({x:e.x+T.ox*c,y:T.y1,z:e.z-T.ox*s,size:r.range(7,13),smoke:big})}
      else{const y=t.y1*r.range(.25,.85),l=(e.lean||0)*-y,x=-k*(w+.3)+t.ox+l,z=t.oz+r.range(-.3,.3)*t.d;F.push({x:e.x+x*c+z*s,y,z:e.z-x*s+z*c,size:r.range(5,11),smoke:big})}
      if(big)smoky++}

  function pointU(b,e){course(-e.z,at);let s=-e.z;for(let i=0;i<3;i++){course(s,at);const dx=e.x-at.x,dz=e.z+s;s-=(dx*Math.sin(at.heading)+dz*Math.cos(at.heading))*Math.cos(at.heading)}return(e.x-at.x)*Math.cos(at.heading)-(e.z+s)*Math.sin(at.heading)}
  function front(b,e,k){course(b.s,at);const u=pointU(b,e);if(Math.sign(u)!==k)return null;let s=-e.z;for(let i=0;i<3;i++){course(s,at);const dx=e.x-at.x,dz=e.z+s;s-=(dx*Math.sin(at.heading)+dz*Math.cos(at.heading))*Math.cos(at.heading)}return{u,s}}
}
// a stack of containers at lateral u in the current frame
function stack(g,r,u){const C=[[.05,.12,.25],[.3,.06,.03],[.06,.18,.1],[.42,.2,.03],[.35,.35,.33],[.16,.17,.18]],n=r.int(1,4),m=r.int(1,2);for(let a=0;a<m;a++){const k=r.int(1,n);for(let i=0;i<k;i++)g.put('container',u+a*2.6,.15+i*2.6,r.range(-.15,.15),r.range(-.01,.01),1,1,1,r.pick(C),r.chance(.12)?1.3:0);g.solid(u+a*2.6,.15+k*1.3,0,2.5,k*2.6,12.2)}}
function hash1(n){n=Math.imul(n|0,2654435761)^0x5bd1e995;n^=n>>>15;n=Math.imul(n,2246822519);return((n^n>>>13)>>>0)/4294967296}
