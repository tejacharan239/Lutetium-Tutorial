// Structures that fall across the avenue. A hinged stack of segments (slab, crane jib) or a free body (water tank),
// each segment a rigid body with a moving collider. Everything is laid out in the frame of the avenue: centre point (absolute),
// heading along it, right = (cos h, -sin h); side +1 stands on the right.
import {Vector3,Quaternion} from 'three';
import {T,SEG} from './geometry.js';
import {G} from './bodies.js';
import {rng,hash} from '../core/rng.js';

// Half extents: x = thickness, y = along the slab, z = along the avenue.
const KINDS={slab:{hx:2.6,hy:7,hz:7,n:5,y:14,rho:420,types:[T.SEG1,T.SEG2],sc:1},crane:{hx:.95,hy:7,hz:.95,n:6,y:62,rho:160,types:[T.JIB],sc:1},watertower:{hx:3.1,hy:6.1,hz:3.1,n:1,y:70,rho:330,types:[T.TANK],sc:1}};
const q=new Quaternion(),Zax=new Vector3(0,0,1);

export function createHazards(ctx,W,B,api){
  const list=[];let uid=0;
  // Time for the hinge to swing from a0 to a1 with initial rate w0 (same integrator as the fall).
  const swing=(L,a0,w0,a1)=>{let a=a0,w=w0,t=0;while(a<a1&&t<20){w+=1.5*G/L*Math.sin(a)*(1/60);a+=w/60;t+=1/60}return t};

  const sX=X=>X-W.o.x,sZ=Z=>Z-W.o.z;
  // Distance to the first building along (dx,dz) from an absolute point, looking past lamp posts and the like.
  function wall(X,y,Z,dx,dz,max){let t=0;for(let i=0;i<8&&t<max;i++){const H=W.cast(api.hit,sX(X+dx*t),y,sZ(Z+dz*t),dx,0,dz,max-t,0);if(!H)return null;t+=H.dist;if(H.collider.kind==='building')return t;if(!H.box)return null;t+=.6}return null}
  function roofAt(X,Z){const H=W.cast(api.hit,sX(X),900,sZ(Z),0,-1,0,1000,0);return H&&H.collider.kind==='building'?H.point.y:0}
  // Seconds until the jet is abreast of the point, Infinity if it is not coming this way.
  function eta(h){const j=ctx.jet?.state;if(!j)return Infinity;const dx=sX(h.X)-j.position.x,dz=sZ(h.Z)-j.position.z,v=Math.hypot(j.velocity.x,j.velocity.z);if(v<40)return Infinity;const al=(dx*j.velocity.x+dz*j.velocity.z)/v,la=Math.abs(dx*j.velocity.z-dz*j.velocity.x)/v;return al>0&&la<60+al*.3?al/v:Infinity}

  /** Something lets go and falls across an avenue. {X,Z}: a point on its centre line (absolute; default: seven seconds ahead of the jet), heading: along the avenue
   *  (default the jet's), kind:'slab'|'crane'|'watertower', side:-1|1 which side it stands on, y?: height of its top, base?: of the hinge,
   *  at?: angle from upright when the player arrives, segments?, scale?, now?: do not wait for the player}. Returns the obstacle or null
   *  (no building there to fall from, tile not loaded, less than 2.6 s of warning, three already active). */
  function dropHazard(o={}){const j=ctx.jet?.state;if(list.length>=3||!ctx.world)return null;const hd=o.heading??j?.heading??0,sp=Math.max(120,j?.speed||200);
    const X=o.X??W.o.x+j.position.x-Math.sin(hd)*sp*7,Z=o.Z??W.o.z+j.position.z-Math.cos(hd)*sp*7,c=Math.cos(hd),s=Math.sin(hd),g0=W.height(sX(X),sZ(Z)),d=[null,null];
    for(const k of[0,1]){const e=k?1:-1;d[k]=wall(X,g0+9,Z,c*e,-s*e,75)}
    let side=o.side||(d[0]===null?1:d[1]===null?-1:d[1]<=d[0]?1:-1);if(d[side>0?1:0]===null&&o.base===undefined)side=-side;let face=d[side>0?1:0];if(face===null){if(o.base===undefined)return null;face=30}
    let roof=0;for(let k=2;k<=20;k+=6)roof=Math.max(roof,roofAt(X+c*side*(face+k),Z-s*side*(face+k)));
    return raise({...o,X,Z,heading:hd,side,face,far:d[side>0?0:1]??45,roof,g0})}

  function raise(o){const kind=KINDS[o.kind]?o.kind:'slab',K=KINDS[kind],{X,Z,side,face,far,roof,g0}=o;let tile=null;for(const t of ctx.world.tiles?.values()||[])if(Math.abs(X-t.X)<=201&&Math.abs(Z-t.Z)<=201)tile=t;if(!tile)return null;
    const R=rng(hash(tile.ix|0,tile.iz|0,uid++)),sc=o.scale||1,hx=K.hx*sc,hy=K.hy*sc,hz=K.hz*sc,n=kind==='watertower'?1:o.segments||Math.max(2,Math.min(6,Math.round((face+far)*1.12/(hy*2)))),c=Math.cos(o.heading),s=Math.sin(o.heading);
    const h={id:'hz'+uid,kind,tile,side,X,Z,yaw:o.heading,c,s,R,state:'wait',now:!!o.now,a:.03,w:0,bodies:[],boxes:[],lat:0,y:0,t:0,landed:0,thuds:0,source:o.source||null,L:n*hy*2,n,hx,hy,hz};
    const T0=eta(h);if(!h.now&&T0<2.6)return null;const T1=Number.isFinite(T0)&&!h.now?T0:99;
    const ob={id:h.id,kind,falling:true,X,Z,y:0,w:0,h:0,d:hz*2,heading:o.heading,hint:'climb',passed:false,alive:true};h.ob=ob;
    if(kind==='watertower'){ // toppled off a roof edge by a kick that carries it over the lane
      h.goal=side*face*(.1+R()*.25);const top=o.y??200;h.y=o.base??Math.max(g0+14,Math.min(top,roof||g0+30,g0+110));h.lat=side*(h.y>=roof-.5?face+1:face-hx-1);h.y+=.3;h.fallT=Math.max(1.2,Math.min(T1-.1,Math.sqrt(2*Math.max(4,h.y-g0-18-R()*20)/G)));ob.hint=side>0?'left':'right'}
    else{const room=kind==='crane'?[24,74]:[6,28];let want=o.y===undefined?g0+K.y+(R()-.3)*10:Math.max(g0+room[0],Math.min(g0+room[1],o.y-h.L));want=kind==='crane'?(roof>g0+12?Math.min(want,roof):g0+1):Math.min(want,Math.max(g0+1,g0+(roof-g0)*.6)); // never hangs in empty air
      h.y=o.base??want;h.lat=side*(kind==='crane'&&h.y>=roof-1?face+2:face-hx-.4);h.arrive=o.at??1.02+R()*.2;h.w0=.12;h.fallT=swing(h.L,h.a,h.w0,h.arrive);while(h.fallT>T1-.1&&h.w0<.62){h.w0+=.04;h.fallT=swing(h.L,h.a,h.w0,h.arrive)} // called late: it is thrown harder, not teleported
      const mid=h.y-g0+Math.abs(h.lat)/Math.tan(h.arrive);ob.hint=mid>45?'dive':'climb'}
    for(let i=0;i<n;i++){const b=B.spawn({x:0,y:h.y+hy,z:0,hx,hy,hz,sx:sc,sy:sc,sz:sc,density:K.rho,type:K.types[i%K.types.length],pin:true,kinematic:true,wx:0,wy:0,wz:0,e:.08,mu:.75,life:1e9,qx:0,qy:0,qz:0,qw:1});
      if(b<0){free(h);return null}h.bodies.push(b);const q0={x:0,y:0,z:0,hx:hx*.9,hy,hz:hz*.95,yaw:0,kind:'obstacle',ref:ob},bx=W.addDyn(q0,tile);bx.hx=q0.hx;bx.hy=q0.hy;bx.hz=q0.hz;h.boxes.push(bx)}
    pose(h);sync(h);list.push(h);return ob}

  // Place the stack at angle a from upright, falling toward -side.
  function pose(h){const c=Math.cos(h.a),s=Math.sin(h.a),sg=-h.side;q.setFromAxisAngle(Zax,-sg*h.a);const x0=sX(h.X)+h.lat*h.c,z0=sZ(h.Z)-h.lat*h.s;const yq=Math.sin(h.yaw/2),yw=Math.cos(h.yaw/2),cy=Math.cos(h.yaw),sy=Math.sin(h.yaw);
    for(let i=0;i<h.bodies.length;i++){const b=h.bodies[i],a=b*3,r=(i+.5)*2*h.hy,lx=sg*s*r,ly=c*r;B.p[a]=x0+lx*cy;B.p[a+1]=h.y+ly;B.p[a+2]=z0-lx*sy;
      const Q=B.q,k=b*4;Q[k]=yq*q.z;Q[k+1]=yq*q.w;Q[k+2]=yw*q.z;Q[k+3]=yw*q.w; // yaw * roll
      const vr=h.w*r;B.v[a]=sg*c*vr*cy;B.v[a+1]=-s*vr;B.v[a+2]=-sg*c*vr*sy}}
  function sync(h){let l0=1e9,l1=-1e9,y0=1e9,y1=-1e9,f0=1e9,f1=-1e9;const{c,s}=h;for(let i=0;i<h.bodies.length;i++){const b=h.bodies[i],a=b*3,k=b*4,X=h.boxes[i],Q=B.q;X.x=B.p[a]+W.o.x;X.y=B.p[a+1];X.z=B.p[a+2]+W.o.z;X.setQuat(Q[k],Q[k+1],Q[k+2],Q[k+3]);const q=X.collider;q.x=X.x;q.y=X.y;q.z=X.z;
      const dx=X.x-h.X,dz=X.z-h.Z,l=dx*c-dz*s,f=-dx*s-dz*c,A=Math.abs,el=A(X.ux*c-X.uz*s)*X.hx+A(X.vx*c-X.vz*s)*X.hy+A(X.wx*c-X.wz*s)*X.hz,ef=A(X.ux*s+X.uz*c)*X.hx+A(X.vx*s+X.vz*c)*X.hy+A(X.wx*s+X.wz*c)*X.hz;
      l0=Math.min(l0,l-el);l1=Math.max(l1,l+el);y0=Math.min(y0,X.y-X.ey);y1=Math.max(y1,X.y+X.ey);f0=Math.min(f0,f-ef);f1=Math.max(f1,f+ef)}
    const o=h.ob,l=(l0+l1)/2,f=(f0+f1)/2;o.X=h.X+l*c-f*s;o.Z=h.Z-l*s-f*c;o.y=(y0+y1)/2;o.w=l1-l0;o.h=y1-y0;o.d=f1-f0}

  function release(h){h.state='free';const sg=-h.side,R=h.R;for(const b of h.bodies){B.state[b]=1;B.still[b]=0;const z=-sg*h.w*(.85+R()*.3),x=(R()-.5)*.25;B.setOmega(b,x*h.c+z*h.s,(R()-.5)*.2,-x*h.s+z*h.c)}}
  function dust(h,phase,x,y,z,size){ctx.events.emit('collapse',{pos:new Vector3(x,y,z),size,kind:h.kind,phase,side:h.side,heading:h.yaw,hazard:h.ob})}
  function crumble(h,n,size,f){for(let k=0;k<n;k++){const b=h.bodies[Math.floor(h.R()*h.bodies.length)],a=b*3;api.debris(B.p[a]+(h.R()-.5)*h.hx*2,B.p[a+1]+(h.R()-.5)*h.hy*2,B.p[a+2]+(h.R()-.5)*h.hz*2,B.v[a]*f,B.v[a+1]*f,B.v[a+2]*f,2.5,size*(.4+h.R()),h.kind==='slab'?'concrete':'metal')}}

  function step(dt){const j=ctx.jet?.state;for(let k=list.length-1;k>=0;k--){const h=list[k];h.t+=dt;
      if(j){const dx=sX(h.X)-j.position.x,dz=sZ(h.Z)-j.position.z,d2=dx*dx+dz*dz,behind=dx*j.velocity.x+dz*j.velocity.z<0,along=-dx*h.s-dz*h.c;
        if(h.along!==undefined&&h.along*along<0&&d2<90*90&&j.alive&&h.state!=='wait'&&!h.ob.passed){h.ob.passed=true;ctx.events.emit('hazardPassed',{hazard:h.ob,dist:Math.sqrt(d2)})}h.along=along;
        if((behind&&d2>(h.now?700*700:170*170)&&h.t>(h.now?14:0))||d2>3200*3200){free(h);list.splice(k,1);continue}}
      if(h.state==='wait'){const t=h.now?0:eta(h);
        if(t<h.fallT+.15){h.state='fall';h.w=h.w0||0;const a0=h.bodies[0]*3;dust(h,'start',B.p[a0],h.y+(h.kind==='slab'?2:0),B.p[a0+2],h.hz*1.6);crumble(h,h.kind==='slab'?14:4,.5,.2);
          if(h.kind==='watertower'){const b=h.bodies[0],a=b*3,u=(h.goal-h.lat)/h.fallT,r=h.side*(.7+h.R()*.5);B.state[b]=1;B.v[a]=u*h.c;B.v[a+1]=1.5;B.v[a+2]=-u*h.s;B.setOmega(b,r*h.s,h.R()*.4,r*h.c);h.state='free'}}
        else if(t<h.fallT+1.6&&h.kind!=='watertower'){h.a=.03+.012*Math.sin(h.t*23)*Math.max(0,1-(t-h.fallT)/1.6);pose(h);if(h.R()<dt*7)crumble(h,1,.45,0)} // it groans before it goes
      }else if(h.state==='fall'){h.w+=1.5*G/h.L*Math.sin(h.a)*dt;h.w*=1-.02*dt;h.a+=h.w*dt;pose(h);if(h.R()<dt*9)crumble(h,1,.55,.8);
        if(h.a>2)release(h);else if(h.a>.5){const n=h.bodies.length; // does the outer part touch anything that is not where it stood?
          for(let i=n-1;i>=Math.max(1,n-3)&&h.state==='fall';i--){const X=h.boxes[i],H=W.overlap(api.hit,sX(X.x),X.y,sZ(X.z),Math.min(h.hx,h.hy)+.4,X.collider);
            if(H&&!(H.collider.ref===h.ob)&&!(h.source&&H.collider.ref===h.source)&&H.collider.kind!=='prop')release(h)}
          const X=h.boxes[n-1];if(h.state==='fall'&&X.y-X.ey<W.height(sX(X.x),sZ(X.z))+.3)release(h)}}
      sync(h)}}
  // Called by the contact reporter for hazard segments.
  function landed(body,speed,x,y,z){for(const h of list){const i=h.bodies.indexOf(body);if(i<0)continue;if(speed<5||h.t-h.landed<.12)return true;h.landed=h.t;
      const sz=Math.min(26,h.hz*1.2+speed*.5);if(h.thuds<3&&h.t-(h.big||-9)>.45){h.big=h.t;h.thuds++;dust(h,'land',x,y,z,sz)}else api.thud(x,y,z,Math.min(7,sz*.35));const wood=h.kind==='watertower';for(let k=0;k<(wood?16:h.kind==='slab'?22:7);k++){const R=h.R;api.debris(x+(R()-.5)*h.hx*2,y+R()*1.5+.3,z+(R()-.5)*h.hz*1.6,(R()-.5)*speed*.9,R()*speed*.7,(R()-.5)*speed*.9,4,.35+R()*R()*1.3,h.kind==='slab'?(R()<.82?'concrete':'metal'):wood&&R()<.5?'concrete':'metal')}
      return true}return false}

  /** Brings down part of a building at once: a slab of it hinges out over the most open side (or toward dir {x,z}).
   *  target: a tile building, a collider of one, or anything with X,Z (absolute). Returns the obstacle or null. */
  function collapse(t,{dir}={}){if(!t)return null;const b=t.tiers?t:t.ref?.tiers?t.ref:null;if(!b)return t.X===undefined?null:dropHazard({X:t.X,Z:t.Z,heading:t.heading,kind:/crane/.test(t.kind||'')?'crane':'slab',now:true,source:t});
    let tile=null;for(const k of ctx.world.tiles.values())if(k.buildings.includes(b)){tile=k;break}if(!tile)return null;
    const q0=b.tiers[0],roof=Math.max(...b.tiers.map(q=>q.y1)),cy=Math.cos(b.yaw||0),sy=Math.sin(b.yaw||0),X=tile.X+b.x+(q0.ox||0)*cy+(q0.oz||0)*sy,Z=tile.Z+b.z-(q0.ox||0)*sy+(q0.oz||0)*cy;if(roof<16)return null;let best=null,score=-1;
    for(let k=0;k<4;k++){const e=k&2?-1:1,nx=(k&1?sy:cy)*e,nz=(k&1?cy:-sy)*e,half=(k&1?q0.d:q0.w)/2,g=W.height(sX(X+nx*(half+3)),sZ(Z+nz*(half+3))),fr=wall(X+nx*(half+1),g+9,Z+nz*(half+1),nx,nz,95)??95,v=fr+(dir?90*(dir.x*nx+dir.z*nz)/(Math.hypot(dir.x,dir.z)||1):0);if(v>score){score=v;best={nx,nz,half,fr,g}}}
    if(best.fr<10)return null;const f=Math.min(best.fr,60)/2,wide=best.half;return raise({X:X+best.nx*(wide+f),Z:Z+best.nz*(wide+f),heading:Math.atan2(best.nz,-best.nx),side:1,face:f,far:f,roof,g0:best.g,kind:'slab',segments:Math.max(2,Math.min(6,Math.round((roof-best.g)*.75/14))),now:true,source:b})}

  function free(h){for(const b of h.bodies)B.kill(b);for(const b of h.boxes)W.removeDyn(b);h.bodies.length=h.boxes.length=0;h.ob.alive=false}
  return{list,dropHazard,collapse,step,landed,release,
    hitBy(pos,r){for(const h of list)if(h.state==='wait'&&Math.hypot(sX(h.X)+h.lat*h.c-pos.x,sZ(h.Z)-h.lat*h.s-pos.z)<r+h.hz&&Math.abs(h.y+h.hy-pos.y)<r+h.L)h.now=true},
    tileGone(c){for(let k=list.length-1;k>=0;k--)if(list[k].tile===c){free(list[k]);list.splice(k,1)}},clear(){while(list.length)free(list.pop())}}
}
