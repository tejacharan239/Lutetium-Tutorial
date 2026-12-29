// Structures that fall across the avenue. A hinged stack of segments (slab, crane jib) or a free body (water tank),
// each segment a rigid body with a moving collider, registered as a scored obstacle.
import {Vector3,Quaternion} from 'three';
import {T,SEG} from './geometry.js';
import {G} from './bodies.js';
import {rng,hash} from '../core/rng.js';

// Half extents: x = thickness, y = along the slab, z = along the avenue.
const KINDS={slab:{hx:2.6,hy:7,hz:7,n:5,y:14,rho:420,types:[T.SEG1,T.SEG2],sc:1},crane:{hx:.95,hy:7,hz:.95,n:6,y:62,rho:160,types:[T.JIB],sc:1},watertower:{hx:3.1,hy:6.1,hz:3.1,n:1,y:70,rho:330,types:[T.TANK],sc:1}};
const q=new Quaternion(),Zax=new Vector3(0,0,1),tmp=new Vector3();

export function createHazards(ctx,W,B,api){
  const list=[];let uid=0;
  // Time for the hinge to swing from a0 to a1 with initial rate w0 (same integrator as the fall).
  const swing=(L,a0,w0,a1)=>{let a=a0,w=w0,t=0;while(a<a1&&t<20){w+=1.5*G/L*Math.sin(a)*(1/60);a+=w/60;t+=1/60}return t};

  // What stands on that side at s: roof height and the x of its face (looking from the avenue).
  function support(s,Cx,side,half,z){let roof=0;for(let k=4;k<=22;k+=6){const H=W.cast(api.hit,Cx+side*(half+k),420,z,0,-1,0,420,0);if(H&&H.collider.kind==='building'&&H.point.y>roof)roof=H.point.y}
    let face=null;if(roof>14){const H=W.cast(api.hit,Cx,Math.min(roof-3,24),z,side,0,0,half+26,0);if(H&&H.collider.kind==='building')face=H.point.x}return{roof,face}}

  // {s, x?, y?: height of the top of the standing structure, base?: height of the hinge (wins over y), kind:'slab'|'crane'|'watertower',
  //  side:-1|1 which side of the avenue it stands on, at?: angle from upright when the player arrives, segments?, scale?, source?}
  function dropHazard(o={}){const w=ctx.world,j=ctx.jet?.state,kind=KINDS[o.kind]?o.kind:'slab',K=KINDS[kind];if(!w||list.length>=3)return null;
    const speed=Math.max(150,j?.speed||220),here=w.zToS(j?.position.z??0),s=o.s??here+speed*7,eta=(s-here)/speed;let chunk=null;for(const c of w.chunks.values())if(s>=c.s0&&s<c.s1)chunk=c;
    if(!chunk||eta<2.6)return null; // not loaded, or no fair warning possible
    const R=rng(hash(chunk.id,uid++,s|0)),C=w.course(s),half=w.halfWidth??55,side=o.side||R.sign(),cosH=Math.cos(C.heading);
    const h={id:'hz'+uid,kind,chunk,side,s,R,state:'wait',a:.03,w:0,bodies:[],boxes:[],x:o.x??C.x+side*(half/cosH-1),y:K.y,z:w.sToZ(s),yaw:C.heading,t:0,landed:0,thuds:0,source:o.source||null,L:0,n:o.segments||K.n,K};
    const sc=o.scale||1,hx=K.hx*sc,hy=K.hy*sc,hz=K.hz*sc;h.L=h.n*hy*2;h.hx=hx;h.hy=hy;h.hz=hz;
    const room=kind==='crane'?[30,74]:[6,28];const up=support(s,C.x,side,half,h.z);let want=o.y===undefined?K.y+(R()-.3)*10:Math.max(room[0],Math.min(room[1],o.y-h.L));
    if(kind==='crane')want=up.roof>18?Math.min(want,up.roof):1;else want=Math.min(want,Math.max(1,up.roof*.6)); // never hangs in empty air
    h.y=o.base??want;if(up.face!==null&&kind==='slab'&&!o.source)h.x=up.face-side*(hx+.4);
    const ob={id:h.id,kind,falling:true,chunk,s,x:h.x,y:h.y,w:0,h:0,d:hz*2,yaw:h.yaw,hint:'climb',passed:false};h.ob=ob;
    if(kind==='watertower'){ // toppled off a roof edge by a kick that carries it over the lane
      h.goalX=o.goalX??C.x+side*half*(.1+R()*.25);const top=o.y??200;h.y=o.base??Math.max(14,Math.min(top,110,up.roof>14?up.roof:60));h.x=(up.face??C.x+side*(half/cosH-1))-side*(h.y>=up.roof-.5?-1:hx+1);h.y+=.3;h.tFall=h.fallT=Math.max(1.2,Math.min(eta-.1,Math.sqrt(2*Math.max(4,h.y-24-R()*25)/G)));ob.hint=side>0?'left':'right'}
    else{h.arrive=o.at??1.02+R()*.2;h.w0=.12;h.fallT=swing(h.L,h.a,h.w0,h.arrive);while(h.fallT>eta-.1&&h.w0<.62){h.w0+=.04;h.fallT=swing(h.L,h.a,h.w0,h.arrive)} // called late: it is thrown harder, not teleported
      const mid=h.y+Math.cos(h.arrive)*half/Math.max(.2,Math.sin(h.arrive));ob.hint=mid>62?'dive':'climb'}
    for(let i=0;i<h.n;i++){const b=B.spawn({x:h.x,y:h.y+hy,z:h.z,hx,hy,hz,sx:sc,sy:sc,sz:sc,density:K.rho,type:K.types[i%K.types.length],pin:true,kinematic:true,wx:0,wy:0,wz:0,e:.08,mu:.75,life:1e9,qx:0,qy:0,qz:0,qw:1});
      if(b<0){free(h);return null}h.bodies.push(b);const c={x:0,y:0,z:0,hx:hx*.9,hy,hz:hz*.95,yaw:0,kind:'obstacle',ref:ob},bx=W.addDyn(c,chunk);bx.hx=c.hx;bx.hy=c.hy;bx.hz=c.hz;h.boxes.push(bx)}
    pose(h);sync(h);list.push(h);(chunk.obstacles||(chunk.obstacles=[])).push(ob);w.obstacles.push(ob);return ob}

  // Place the stack at angle a from upright, falling toward -side.
  function pose(h){const c=Math.cos(h.a),s=Math.sin(h.a),sg=-h.side;q.setFromAxisAngle(Zax,-sg*h.a);tmp.set(0,0,0);const yq=Math.sin(h.yaw/2),yw=Math.cos(h.yaw/2),cy=Math.cos(h.yaw),sy=Math.sin(h.yaw);
    for(let i=0;i<h.bodies.length;i++){const b=h.bodies[i],a=b*3,r=(i+.5)*2*h.hy,lx=sg*s*r,ly=c*r;B.p[a]=h.x+lx*cy;B.p[a+1]=h.y+ly;B.p[a+2]=h.z-lx*sy;
      const Q=B.q,k=b*4;Q[k]=yq*q.z;Q[k+1]=yq*q.w;Q[k+2]=yw*q.z;Q[k+3]=yw*q.w; // yaw * roll
      const vr=h.w*r;B.v[a]=sg*c*vr*cy;B.v[a+1]=-s*vr;B.v[a+2]=-sg*c*vr*sy}}
  function sync(h){let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<h.bodies.length;i++){const b=h.bodies[i],a=b*3,k=b*4,X=h.boxes[i],Q=B.q;X.x=B.p[a];X.y=B.p[a+1];X.z=B.p[a+2]-W.oz;X.setQuat(Q[k],Q[k+1],Q[k+2],Q[k+3]);const c=X.collider;c.x=X.x;c.y=X.y;c.z=B.p[a+2]-h.chunk.group.position.z;
      x0=Math.min(x0,X.x-X.ex);x1=Math.max(x1,X.x+X.ex);y0=Math.min(y0,X.y-X.ey);y1=Math.max(y1,X.y+X.ey);z0=Math.min(z0,c.z-X.ez);z1=Math.max(z1,c.z+X.ez)}
    const o=h.ob;o.x=(x0+x1)/2;o.y=(y0+y1)/2;o.w=x1-x0;o.h=y1-y0;o.d=z1-z0;o.s=h.chunk.s0-(z0+z1)/2}

  function release(h){h.state='free';const sg=-h.side,R=h.R;for(const b of h.bodies){B.state[b]=1;B.still[b]=0;B.setOmega(b,(R()-.5)*.25,(R()-.5)*.2,-sg*h.w*(.85+R()*.3))}}
  function dust(h,phase,x,y,z,size){ctx.events.emit('collapse',{pos:new Vector3(x,y,z),size,kind:h.kind,phase,dir:-h.side,s:h.s})}
  function crumble(h,n,size,f){for(let k=0;k<n;k++){const b=h.bodies[Math.floor(h.R()*h.bodies.length)],a=b*3;api.debris(B.p[a]+(h.R()-.5)*h.hx*2,B.p[a+1]+(h.R()-.5)*h.hy*2,B.p[a+2]+(h.R()-.5)*h.hz*2,B.v[a]*f,B.v[a+1]*f,B.v[a+2]*f,2.5,size*(.4+h.R()),h.kind==='slab'?'concrete':'metal')}}

  function step(dt){const w=ctx.world,j=ctx.jet?.state;for(let k=list.length-1;k>=0;k--){const h=list[k];h.t+=dt;
      if(j&&h.z>j.position.z+170){free(h);list.splice(k,1);continue}
      if(h.state==='wait'){const eta=(j?j.position.z-h.z:0)/Math.max(120,j?.speed||200);
        if(eta<h.fallT+.15){h.state='fall';h.w=h.w0||0;dust(h,'start',h.x,h.y+(h.kind==='slab'?2:0),h.z,h.hz*1.6);crumble(h,h.kind==='slab'?14:4,.5,.2);
          if(h.kind==='watertower'){const b=h.bodies[0],a=b*3,t=h.tFall;B.state[b]=1;B.v[a]=(h.goalX-h.x)/t;B.v[a+1]=1.5;B.v[a+2]=0;B.setOmega(b,h.R()*.5-.25,h.R()*.4,h.side*(.7+h.R()*.5));h.state='free'}}
        else if(eta<h.fallT+1.6&&h.kind!=='watertower'){h.a=.03+.012*Math.sin(h.t*23)*Math.max(0,1-(eta-h.fallT)/1.6);pose(h);if(h.R()<dt*7)crumble(h,1,.45,0)} // it groans before it goes
      }else if(h.state==='fall'){h.w+=1.5*G/h.L*Math.sin(h.a)*dt;h.w*=1-.02*dt;h.a+=h.w*dt;pose(h);if(h.R()<dt*9)crumble(h,1,.55,.8);
        if(h.a>2)release(h);else if(h.a>.5){const n=h.bodies.length; // does the outer part touch anything that is not where it stood?
          for(let i=n-1;i>=Math.max(1,n-3)&&h.state==='fall';i--){const X=h.boxes[i],H=W.overlap(api.hit,X.x,X.y,X.z+W.oz,Math.min(h.hx,h.hy)+.4,X.collider);
            if(H&&!(H.collider.ref===h.ob)&&!(h.source&&H.collider.ref===h.source)&&H.collider.kind!=='prop')release(h)}
          const X=h.boxes[n-1];if(h.state==='fall'&&X.y-X.ey<.3)release(h)}}
      sync(h)}}
  // Called by the contact reporter for hazard segments.
  function landed(body,speed,x,y,z){for(const h of list){const i=h.bodies.indexOf(body);if(i<0)continue;if(speed<5||h.t-h.landed<.12)return true;h.landed=h.t;
      const sz=Math.min(26,h.hz*1.2+speed*.5);if(h.thuds<3&&h.t-(h.big||-9)>.45){h.big=h.t;h.thuds++;dust(h,'land',x,y,z,sz)}else api.thud(x,y,z,Math.min(7,sz*.35));const wood=h.kind==='watertower';for(let k=0;k<(wood?16:h.kind==='slab'?22:7);k++){const R=h.R;api.debris(x+(R()-.5)*h.hx*2,y+R()*1.5+.3,z+(R()-.5)*h.hz*1.6,(R()-.5)*speed*.9,R()*speed*.7,(R()-.5)*speed*.9,4,.35+R()*R()*1.3,h.kind==='slab'?(R()<.82?'concrete':'metal'):wood&&R()<.5?'concrete':'metal')}
      return true}return false}

  // Topples what stands at a building or obstacle: a slab hinged at mid height, thrown toward the avenue (or toward dir).
  function collapse(t,{dir}={}){if(!t)return null;const w=ctx.world;let s,x,y,side,L=70;
    if(t.tiers){let c=null;for(const k of w.chunks.values())if(k.buildings.includes(t))c=k;if(!c)return null;s=c.s0-t.z;const C=w.course(s);side=dir?-Math.sign(typeof dir==='number'?dir:dir.x||1):Math.sign(t.x-C.x)||1;
      const b=t.tiers.find(q=>q.y1>12)||t.tiers[0],H=Math.max(...t.tiers.map(q=>q.y1));x=t.x+(b.ox||0)-side*(b.w/2-SEG.hx);y=Math.min(H*.45,40);L=Math.min(84,Math.max(42,H-y))}
    else{s=t.s;const C=w.course(s);side=dir?-Math.sign(typeof dir==='number'?dir:dir.x||1):Math.sign(t.x-C.x)||1;x=C.x+side*(w.halfWidth-1);y=Math.max(4,Math.min(40,t.y-(t.h||0)/2));L=56}
    return dropHazard({s,x,base:y,side,kind:/crane/.test(t.kind||'')?'crane':/water|tank/.test(t.kind||'')?'watertower':'slab',segments:/water|tank/.test(t.kind||'')?1:Math.round(L/14),source:t})}

  function free(h){for(const b of h.bodies)B.kill(b);for(const b of h.boxes)W.removeDyn(b);h.bodies.length=h.boxes.length=0;const rm=a=>{const i=a?.indexOf(h.ob);if(i>=0)a.splice(i,1)};rm(ctx.world?.obstacles);rm(h.chunk.obstacles)}
  return{list,dropHazard,collapse,step,landed,release,
    hitBy(pos,r){for(const h of list)if(h.state==='wait'&&Math.hypot(h.x-pos.x,h.z-pos.z)<r+h.hz&&Math.abs(h.y+h.hy-pos.y)<r+h.L)h.fallT=1e3},
    shift(d){for(const h of list)h.z+=d},chunkGone(c){for(let k=list.length-1;k>=0;k--)if(list[k].chunk===c){free(list[k]);list.splice(k,1)}},clear(){while(list.length)free(list.pop())}}
}
