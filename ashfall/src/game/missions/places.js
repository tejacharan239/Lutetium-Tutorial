// Where things happen. Everything is found by looking at the map (landmarks, ground(), district()), nothing is a fixed coordinate,
// so the missions survive a rebuilt city.
import {HALF,TILE,RUNWAY,AIRPORT,inAirport} from '../../core/map.js';
const TALL=/core|west|ruin|tower|cbd|centre|center|financ/;
const OPEN=/road|plaza|park|grass|sand|field|asphalt|dirt/,ROAD=/road|asphalt|bridge/;
export const BASE={X:RUNWAY.X,Z:(RUNWAY.Z0+RUNWAY.Z1)/2,name:'the airport'};
export function createPlaces(ctx){const g={y:0,kind:''};
  const at=(X,Z)=>{ctx.world.ground(X,Z,g);return g.kind||'road'};
  const tall=(X,Z)=>Math.hypot(X,Z)<1500||TALL.test(ctx.world.district(X,Z)?.type||''); // ground targets between skyscrapers cannot be attacked fairly
  // Real buildings, not the overview map: the world makes a district only when somebody comes near, so ask for the tile first.
  const key=(i,j)=>i+','+j,C=()=>ctx.world.city;
  // In one go, never in slices: the world forgets far districts between frames.
  const fill=(X,Z)=>{const c=C(),i=Math.floor(X/TILE),j=Math.floor(Z/TILE);if(c?.tileSteps&&!c.tiles.has(key(i,j))){const g=c.tileSteps(i,j);while(!g.next().done);}};
  /** Highest roof within `rad` metres, as far as the buildings there are known. */
  function roof(X,Z,rad){const T=C()?.tiles;let m=0;if(T)for(let i=Math.floor((X-rad)/TILE);i<=Math.floor((X+rad)/TILE);i++)for(let j=Math.floor((Z-rad)/TILE);j<=Math.floor((Z+rad)/TILE);j++)for(const b of T.get(key(i,j))?.buildings||[]){if(Math.abs(b.x-X)>rad||Math.abs(b.z-Z)>rad)continue;for(const q of b.tiers)if(q.y1>m)m=q.y1}return m}
  const inMap=(X,Z,m=900)=>Math.abs(X)<HALF-m&&Math.abs(Z)<HALF-m;
  const cap=n=>n.toUpperCase();
  /** How radio and objectives call a landmark: THE TANK FARM, CINDER PARK. */
  const label=l=>{const n=l.name||'the city';if(/^the /i.test(n))return cap(n);const s=n.replace(/^Aske /,'');return cap((s!==n||/bridge|wheel|mast|dam|tower|station|wind|power/i.test(l.kind||'')&&!/^central/i.test(n)?'the ':'')+s)};
  /** A landmark by order of preference, {min,max} metres from `from` (default the airport), `open` = not among towers. */
  function site(r,kinds,{min=1500,max=8500,from=BASE,open=false,near=null}={}){const L=ctx.world.landmarks||[],ok=(l,k=1)=>{const d=Math.hypot(l.X-from.X,l.Z-from.Z);return d>min/k&&d<max*k&&inMap(l.X,l.Z)&&!inAirport(l.X,l.Z,700)&&!(open&&tall(l.X,l.Z))};
    const pick=c=>near?c.sort((a,b)=>Math.hypot(a.X-near.X,a.Z-near.Z)-Math.hypot(b.X-near.X,b.Z-near.Z))[0]:r.pick(c),wrap=l=>({X:l.X,Z:l.Z,kind:l.kind,name:label(l)});
    for(const s of[1,1.35])for(const k of kinds){const c=L.filter(l=>l.kind===k&&ok(l,s));if(c.length)return wrap(pick(c))}
    if(!kinds.strict){const c=L.filter(l=>ok(l));if(c.length)return wrap(pick(c))}
    for(let i=0;i<80;i++){const a=r()*6.283,d=r.range(min,max),X=from.X+Math.cos(a)*d,Z=from.Z+Math.sin(a)*d;if(inMap(X,Z,1500)&&!inAirport(X,Z,900)&&!(open&&tall(X,Z))&&at(X,Z)!=='water')return{X,Z,kind:'district',name:cap(ctx.world.district(X,Z)?.name||'the city')}}
    return{X:RUNWAY.X+700,Z:RUNWAY.Z1-1900,kind:'district',name:'THE SOUTH SIDE'}}
  /** Open ground: nothing built within 30 m, little within 65 m, level, so that a normal dive reaches it. used: places already taken. */
  function spot(r,X,Z,rad,used=[],gap=45){let best=null,bs=1e9;const rate=(x,z,y)=>{let near=0,far=0,slope=0;for(let k=0;k<12;k++){const c=Math.cos(k*.5236),s=Math.sin(k*.5236);if(/building|water/.test(at(x+c*30,z+s*30)))near++;slope=Math.max(slope,Math.abs(g.y-y));if(at(x+c*65,z+s*65)==='building')far++}return near*3+far+(slope>9?20:slope*.5)};
    for(let i=0;i<260;i++){const R=rad*(i<90?1:1+(i-90)/55),a=r()*6.283,d=Math.sqrt(r())*R,x=X+Math.cos(a)*d,z=Z+Math.sin(a)*d;
      if(!inMap(x,z,600)||inAirport(x,z,350)||tall(x,z))continue;if(used.some(u=>Math.hypot(u.X-x,u.Z-z)<gap))continue;if(!OPEN.test(at(x,z)))continue;const lim=i<60?1.5:i<130?4:7;let score=rate(x,z,g.y);
      if(score<=lim){fill(x,z);if(!OPEN.test(at(x,z)))continue;const h=roof(x,z,130);score=rate(x,z,g.y)+Math.max(0,h-32)*.25} // promising on the overview: now look closely
      if(i>90)score++;if(score<bs){bs=score;best={X:x,Z:z}}if(score<=lim)break}
    return best}
  /** Follows a road (or water) from a point: steps of `st` metres, bends gently, keeps to the middle. Returns points [X,Z]. */
  function trace(X,Z,h,len,{re=ROAD,st=14,side=6,reach=22,bend=.09,inc=side/2}={}){const P=[[X,Z]],ok=(x,z)=>inMap(x,z,500)&&!inAirport(x,z,60)&&re.test(at(x,z));let gone=0;
    while(gone<len){let hit=false;for(const b of[0,bend,-bend,bend*2.2,-bend*2.2,bend*4,-bend*4]){const a=h+b,fx=-Math.sin(a),fz=-Math.cos(a),x=X+fx*st,z=Z+fz*st;if(!ok(x,z)||!ok(x-fz*side,z+fx*side)||!ok(x+fz*side,z-fx*side)||!ok(x+fx*st*2,z+fz*st*2)||!ok(x+fx*st*4,z+fz*st*4))continue;
        let L=side,R=side;while(L<reach&&ok(x+fz*L,z-fx*L))L+=inc;while(R<reach&&ok(x-fz*R,z+fx*R))R+=inc;const m=(R-L)*.12;h=a;X=x-fz*m;Z=z+fx*m;hit=true;break}
      if(!hit)break;P.push([X,Z]);gone+=st}return P}
  const lenOf=P=>{let s=0;for(let i=1;i<P.length;i++)s+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return s};
  // Streets that end at a bridge (or, if there are none, any landmark): looked up once per map, behind the loading screen (about half a second).
  const roads=[];let ready=false;const WANT=1700,MIN=700;
  function survey(){const L=(ctx.world.landmarks||[]).filter(l=>{const d=Math.hypot(l.X-BASE.X,l.Z-BASE.Z);return d<9000&&d>1500&&inMap(l.X,l.Z)});
    for(const set of[L.filter(l=>l.kind==='bridge'),L.filter(l=>l.kind!=='bridge')]){const found=[];for(const l of set){for(let k=0;k<48;k++){const h=k*Math.PI/24,fx=-Math.sin(h),fz=-Math.cos(h);let d=0;if(l.kind==='bridge'&&at(l.X,l.Z)==='water'){while(d<620&&at(l.X+fx*d,l.Z+fz*d)==='water')d+=12;if(d>=620)continue;d+=16}
          const x=l.X+fx*d,z=l.Z+fz*d;if(!ROAD.test(at(x,z)))continue;const P=trace(x,z,h,WANT),s=lenOf(P);if(s<MIN)continue;let t=0;for(const p of P)if(tall(p[0],p[1]))t++;const u=t/P.length;if(u>.4)continue;const e=P[P.length-1];
          found.push({score:s-1200*u-.12*Math.hypot(x-BASE.X,z-BASE.Z)+300*Math.hypot(e[0]-x,e[1]-z)/s,pts:P,len:s,name:label(l),X:x,Z:z,h,kind:l.kind})}}
      // the best ones again with the real buildings: is it a street, and low enough on both sides to dive at it from anywhere?
      found.sort((a,b)=>b.score-a.score);const tried={};for(const q of found){if((tried[q.name]=(tried[q.name]||0)+1)>4||roads.some(o=>o.name===q.name))continue;for(let i=0;i<q.pts.length;i+=8)fill(q.pts[i][0],q.pts[i][1]);
        q.pts=trace(q.X,q.Z,q.h,WANT);q.len=lenOf(q.pts);if(q.len<MIN)continue;let high=0,n=0;for(let i=0;i<q.pts.length;i+=5){n++;const h=roof(q.pts[i][0],q.pts[i][1],110);if(h>45)high+=Math.min(3,h/45)}
        q.high=high/n;q.score=Math.min(q.len,1500)-1600*q.high-.1*Math.hypot(q.X-BASE.X,q.Z-BASE.Z);if(q.high<.9)roads.push(q);if(roads.filter(o=>o.high<.25).length>=4||roads.length>=7)break}
      if(roads.length)break}}
  const work=()=>{if(!ready){ready=true;survey()}};
  /** {pts from the goal outwards, len, name}. loose: any of them, else the best one. */
  function route(r,loose){work();let best=null,bs=-1e9;for(const q of roads){const s=q.score+r()*(loose?500:60);if(s>bs){bs=s;best=q}}return best&&{...best}}
  /** The river as a flying line: from a bridge along the water towards `goal`. */
  function river(r,goal,len=9500){const L=(ctx.world.landmarks||[]).filter(l=>l.kind==='bridge'&&at(l.X,l.Z)==='water'&&inMap(l.X,l.Z));let best=null,bs=-1e9;const o={re:/water/,st:60,side:20,reach:240,bend:.12,inc:40};
    for(const l of L)for(let k=0;k<16;k++){const h=k*Math.PI/8,P=trace(l.X,l.Z,h,len,o),s=lenOf(P);if(s<1500)continue;let e=0,m=1e9;P.forEach((p,i)=>{const d=Math.hypot(p[0]-goal.X,p[1]-goal.Z);if(d<m){m=d;e=i}});const Q=P.slice(0,e+1),q=lenOf(Q);if(q<1500)continue;const score=Math.min(q,6800)-m*1.2-Math.max(0,Math.hypot(l.X-BASE.X,l.Z-BASE.Z)-9500)*.5;if(score>bs){bs=score;best={pts:Q,len:q,miss:m}}}
    return best}
  /** A straight run on open water, for a boat: from near (X,Z) outwards. */
  function lane(r,X,Z,len=2400){let best=null;const free=(x,z)=>inMap(x,z,300)&&at(x,z)==='water'&&at(x+45,z)==='water'&&at(x-45,z)==='water'&&at(x,z+45)==='water'&&at(x,z-45)==='water';
    for(let i=0;i<70;i++){const a=i*2.4,d=60+i*24,x=X+Math.cos(a)*d,z=Z+Math.sin(a)*d;if(!free(x,z))continue;for(let k=0;k<24;k++){const h=k*Math.PI/12;let s=0;while(s<len&&free(x-Math.sin(h)*(s+40),z-Math.cos(h)*(s+40)))s+=40;const v=s-d*.6;if(s>900&&(!best||v>best.v))best={v,X:x,Z:z,h,len:s,path:[[x,z],[x-Math.sin(h)*s,z-Math.cos(h)*s]]}}if(best&&best.len>=len)break}
    return best}
  /** Room on the airport's apron or grass, away from the runway. */
  function depot(r){const S=ctx.airport?.surface;for(let pass=0;pass<2;pass++)for(let i=0;i<200;i++){const X=r.range(AIRPORT.x0+120,AIRPORT.x1-120),Z=r.range(AIRPORT.z0+500,AIRPORT.z1-400);if(Math.abs(X-RUNWAY.X)<170)continue;const k=S?.(X,Z)||'grass';if(!(pass?/apron|grass/:/grass/).test(k))continue;
        let clash=false;for(const c of ctx.airport?.colliders||[])if(Math.abs(c.x-X)<c.hx+c.hz+30&&Math.abs(c.z-Z)<c.hx+c.hz+30){clash=true;break}if(!clash)return{X,Z,name:'THE FUEL DEPOT'}}return{X:RUNWAY.X-300,Z:BASE.Z,name:'THE FUEL DEPOT'}}
  /** Room for a dogfight: {X,Z,kind:'sea'|'town'|'land',name}. last: the kind of the fight before, so that places change. */
  function arena(r,last=''){const L=ctx.world.landmarks||[],kinds=['sea','town','land'].filter(k=>k!==last);let best=null,bs=-1;for(let i=0;i<70;i++){const kind=r.pick(kinds),a=r()*6.283,R=kind==='town'?r.range(2300,3600):r.range(3200,8200),X=Math.cos(a)*R,Z=Math.sin(a)*R;if(inAirport(X,Z,2300)||!inMap(X,Z,3600))continue;
      let w=0,o=0;for(let k=0;k<16;k++){const q=at(X+Math.cos(k*.785)*(k<8?800:1900),Z+Math.sin(k*.785)*(k<8?800:1900));if(q==='water')w++;else if(OPEN.test(q)&&!ROAD.test(q)||/hill|forest|beach|mud|rock/.test(q))o++}w/=16;o/=16;
      const s=kind==='sea'?1-Math.abs(w-.6)*1.6:kind==='land'?o*1.3-w*.4:.62-w*.5+r()*.2;if(s>bs){bs=s;best={X,Z,kind}}if(s>.72)break}
    best||={X:-2600,Z:1200,kind:'town'};let n=null,d=3200;for(const l of L){const D=Math.hypot(l.X-best.X,l.Z-best.Z);if(D<d){d=D;n=l}}best.name=n?label(n):best.kind==='sea'?'THE BAY':best.kind==='town'?'THE EDGE OF DOWNTOWN':'OPEN COUNTRY';return best}
  return{at,arena,tall,inMap,site,spot,trace,route,work,roof,fill,roads,river,lane,depot,label,height:(X,Z)=>{at(X,Z);return g.y||0}}}
