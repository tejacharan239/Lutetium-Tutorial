// Six-degree-of-freedom flight dynamics and control laws. No DOM, no WebGL, no three.js: runs under node (see selftest.mjs).
// Body axes: +x right wing, +y up through the canopy, -z nose. Body rates: +x nose up, +y nose left, -z roll right.
import {findFlip,FLIP} from './flip.js';
const {sin,cos,atan2,sqrt,abs,min,max,exp,sign,PI}=Math;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,sat=x=>clamp(x,0,1),smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t)};
export const G=9.81;

// Airframe. Mass, inertia, areas and thrust are F/A-18E / F-22 class numbers.
export const AC={m:16000,Ixx:31000,Iyy:168000,Izz:190000,Ixz:-2600,S:46,b:13,c:3.9,
  mil:2*66e3,ab:2*122e3,            // static thrust, dry and reheated, N
  CLa:4.3,CLmax:1.62,aStall:.44,    // linear lift slope /rad, peak CL from attached + vortex flow, stall onset rad (25 deg)
  CD0:.0205,k:.115,CYb:.95,
  Clp:-.22,Clb:-.045,ClMax:.085,    // roll damping, dihedral effect, full aileron + differential tail
  Cma:-.10,Cmq:-9,CmMax:.44,        // pitch stiffness (nearly neutral, as fly-by-wire jets are), damping, full stabilator
  Cnb:.16,Cnr:-.42,CnMax:.055,
  dMax:[.42,.44,.52]};              // full aileron, stabilator, rudder travel, rad
// Where playability overrides realism. Every number here is a deliberate cheat; assist=false turns all of them off except the g limits.
export const ASSIST={rollAuthority:1.6,maxRoll:6.2,gMax:9,gMin:-3,pitchAuthority:1.3,boostThrust:2.4,brakeDrag:.34,
  vMin:95,vMax:250,vCruise:190,vBoost:320,vBrake:110,vLand:78,
  // Path control: the stick commands turn rate and climb angle. The wing does what it can, `aug` (direct force, m/s2) supplies the rest,
  // so the jet goes where it is pointed and stops turning when the stick is released. bank = what full stick looks like.
  turn:.4538,aTurn:96,bank:1.135,
  hard:.62,aHard:128, // stick held at its stop for a moment: the turn tightens to this (comes round on an enemy), gentle steering is unchanged
  vClimb:54,steep:.60,kGam:6.5,aPitch:115,aug:150};
// Undercarriage. y = wheel contact with the strut fully extended; k N/m, c N s/m.
export const GEAR=[{x:0,y:-2.30,z:-4.9,k:167e3,c:15e3,steer:1},{x:-1.75,y:-2.33,z:.95,k:366e3,c:46e3},{x:1.75,y:-2.33,z:.95,k:366e3,c:46e3}];
// Landing: how far out the assistance takes over (m before the threshold), the two approach paths, and how much runway it wants after touchdown and for a take-off.
// The path from the city side is steeper and ends further in: a crane stands 94 m high, 950 m before that threshold.
export const LAND={reach:3300,room:1100,roll:850,out:{slope:.062,aim:260},city:{slope:.080,aim:520}};
export const glide=(al,city)=>{const p=city?LAND.city:LAND.out;return max(0,al+p.aim)*p.slope};
export const VR=78,VAUTO=95; // rotation speed with the stick back, and by itself
export const BOOST={drain:8,fill:12}; // seconds
export const DIRECT={maxRoll:4.4,gMax:9,gMin:-3,brakeDrag:.10};
const wrap=a=>a-2*PI*Math.round(a/(2*PI));
export const ALPHA_MAX=.52;

export const density=y=>1.2*exp(-max(0,y)/9500);
/** Lift coefficient over the whole circle: linear, leading-edge-vortex plateau, then flat plate. */
export function liftCoef(a){
  const s=a<0?-1:1,x=abs(a);
  const lin=AC.CLa*x,att=AC.CLmax*(1-exp(-(lin+.33*lin*lin/AC.CLmax)/AC.CLmax))*1.03; // rounds off smoothly
  const plate=1.05*sin(2*min(x,PI-x))*(x>PI/2?-1:1);
  return s*lerp(att,plate,smooth(AC.aStall,AC.aStall+.32,x));
}
/** Inverse of the attached branch, by bisection on a monotone interval. */
export function alphaForCL(CL){const s=CL<0?-1:1;CL=abs(CL);let lo=0,hi=.46;if(liftCoef(hi)<=CL)return s*hi;for(let i=0;i<14;i++){const m=(lo+hi)/2;liftCoef(m)<CL?lo=m:hi=m}return s*(lo+hi)/2}
function dragCoef(CL,a,M){
  const wave=M<.86?0:M<1.05?.030*smooth(.86,1.05,M):.030-.008*smooth(1.05,1.6,M);
  return AC.CD0+AC.k*CL*CL+wave+1.15*sin(a)**2*smooth(.38,.8,abs(a));
}
const V3=(x=0,y=0,z=0)=>({x,y,z});

export function createFlight(vec=V3,quat=()=>({x:0,y:0,z:0,w:1})){
  const S={position:vec(),quaternion:quat(),velocity:vec(0,0,-230),omega:vec(),
    speed:230,mach:.68,g:1,aoa:0,beta:0,throttle:.6,ab:0,boost:0,fuel:1,brake:0,barrel:0,assist:true,buffet:0,gLat:0,qbar:0,
    controls:{aileron:0,stab:0,rudder:0,lef:0,flap:0,airbrake:0}, // -1..1 (lef, flap, airbrake 0..1), actual surface positions
    bank:0,pitchAngle:0,heading:0,track:0,onGround:false,gear:0,gearDown:false,flaps:0,phase:'fly',struts:[0,0,0],steer:0,wheelSpeed:0,height:0,rumble:0,sink:0,
    landOK:true,app:{al:1e9,off:0,line:0,want:0,ahead:0}, // set landOK=false to keep the long-range landing help out of a fight; app: where the jet is on its approach
    flip:null}; // {t,T,kind,cam{x,y,z}} while the one-tap flip runs
  // internal state
  let turnTo=0,shy=0,pull=0,levIn=0,plan=null,flT=0,flArm=false,flHold=0,flEnd=-9,aimT=0,aimG=0,rec=0,hardT=0,kick=[0,0,0],lvLand=0;const fo=new Float64Array(17),fw=[0,0,0],fb=[0,0,0];
  let pIn=0,rIn=0,rollDir=0,rollT=0,rollA=0,gamRef=0,holdC,holdH,wR=0,gT=0,tHold=0,augF=1,airT=0,loadT=0,commit=false,hist=0,spool=.6,abLag=0,boostLock=false,stallT=0,t=0,gCmdF=1;
  const F={S,event:null, // event(name,data): takeoff, touchdown, gear
    /** Scene position, heading, speed. ground: stand on the wheels at height y, brakes on, engines idling. */
    reset(x,y,z,heading=0,speed=190,ground=false,env){
      S.position.x=x;S.position.y=ground?y+2.15:y;S.position.z=z;setQ(0,sin(heading/2),0,cos(heading/2));
      S.velocity.x=-sin(heading)*speed;S.velocity.y=0;S.velocity.z=-cos(heading)*speed;S.omega.x=S.omega.y=S.omega.z=0;
      S.speed=speed;S.mach=speed/340;S.g=1;S.aoa=.02;S.beta=0;S.throttle=spool=ground?.12:.55;S.ab=abLag=0;S.boost=0;S.fuel=1;S.brake=0;S.barrel=0;S.buffet=0;boostLock=false;
      S.onGround=ground;S.gear=ground?1:0;S.gearDown=ground;S.flaps=ground?1:0;S.phase=ground?'park':'fly';S.taxi=null;S.steer=S.wheelSpeed=S.rumble=S.sink=0;S.struts.fill(0);S.heading=S.track=heading;S.bank=S.pitchAngle=0;
      Object.assign(S.controls,{aileron:0,stab:0,rudder:0,lef:0,flap:0,airbrake:0});pIn=rIn=rollDir=rollT=rollA=wR=gT=tHold=airT=loadT=hist=0;gCmdF=1;t=0;holdC=holdH=undefined;augF=1;commit=false;plan=S.flip=null;aimT=rec=hardT=shy=pull=0;flEnd=-9;
      if(ground&&env){const e=F.event;F.event=null;for(let i=0;i<240;i++)step(1/120,{pitch:0,roll:0},env);F.event=e;S.position.x=x;S.position.z=z}},
    startBarrel(d){if(rollDir||plan||S.onGround||S.height<12&&S.phase!=='fly')return false;rollDir=d<0?-1:1;rollT=0;rollA=0;return true},
    /** The one-tap flip. w: {ceiling,V1,aim,free(ax,ay,az,bx,by,bz,r),ground(x,z)}, scene coordinates (flip.js). Returns {ok,kind,aimed,T} or {why}: '' = a tap that needs no answer. */
    startFlip(w){if(plan||rollDir||t-flEnd<.6)return{why:''};if(S.onGround)return{why:'TAKE OFF FIRST'};if(S.phase==='land')return{why:'NO FLIP WHILE LANDING'};if(S.phase!=='fly')return{why:'TOO LOW TO FLIP'};
      const W=S.velocity,P=S.position,V=S.speed,r=findFlip({x:P.x,y:P.y,z:P.z,V,gam:Math.asin(clamp(W.y/max(1,V),-1,1)),chi:W.x*W.x+W.z*W.z>100?atan2(-W.x,-W.z):S.track,alpha:S.aoa,bank:S.bank},{...w,height:S.height});if(!r.plan)return{why:r.why};
      plan=r.plan;flT=0;flArm=max(abs(pIn),abs(rIn))<.5;flHold=0;kick[0]=kick[1]=kick[2]=0;fw[0]=W.x;fw[1]=W.y;fw[2]=W.z;
      plan.at(0,fo);const q=S.quaternion;basis(fo,Qa);mulc(Qa,q,Qe); // attitude the jet has beyond the plan: blended out
      const a=abs(plan.tilt),kind=a<.1?'loop':a>3?'split':a>1.3?'turn':'lean';S.flip={t:0,T:plan.T,kind,end:plan.end,chi1:plan.chi1,gam1:plan.gam1,aimed:!!plan.aimed,cam:{x:fo[13],y:fo[14],z:fo[15]}};return{ok:true,kind,aimed:!!plan.aimed,T:plan.T}},step};
  const setQ=(x,y,z,w)=>{const q=S.quaternion;if(q.set)q.set(x,y,z,w);else{q.x=x;q.y=y;q.z=z;q.w=w}};

  // small quaternion helpers for the flip: arrays x,y,z,w
  const Qa=[0,0,0,1],Qb=[0,0,0,1],Qe=[0,0,0,1],Qp=[0,0,0,1];
  function basis(f,o){const nx=f[6],ny=f[7],nz=f[8],ux=f[9],uy=f[10],uz=f[11],rx=ny*uz-nz*uy,ry=nz*ux-nx*uz,rz=nx*uy-ny*ux; // right, up, tail
    const a=rx,b=ux,c=-nx,d=ry,e=uy,g=-ny,h=rz,i=uz,j=-nz,T=a+e+j;let k;if(T>0){k=.5/sqrt(T+1);o[3]=.25/k;o[0]=(i-g)*k;o[1]=(c-h)*k;o[2]=(d-b)*k}else if(a>e&&a>j){k=2*sqrt(1+a-e-j);o[3]=(i-g)/k;o[0]=.25*k;o[1]=(b+d)/k;o[2]=(c+h)/k}else if(e>j){k=2*sqrt(1+e-a-j);o[3]=(c-h)/k;o[0]=(b+d)/k;o[1]=.25*k;o[2]=(g+i)/k}else{k=2*sqrt(1+j-a-e);o[3]=(d-b)/k;o[0]=(c+h)/k;o[1]=(g+i)/k;o[2]=.25*k}}
  const mul=(ax,ay,az,aw,bx,by,bz,bw,o)=>{o[0]=aw*bx+ax*bw+ay*bz-az*by;o[1]=aw*by-ax*bz+ay*bw+az*bx;o[2]=aw*bz+ax*by-ay*bx+az*bw;o[3]=aw*bw-ax*bx-ay*by-az*bz};
  const mulc=(a,q,o)=>{mul(-a[0],-a[1],-a[2],a[3],q.x,q.y,q.z,q.w,o);if(o[3]<0)for(let i=0;i<4;i++)o[i]=-o[i]}; // conj(a)*q, the short way
  /** One step of the flip: the plan is flown exactly; blasts and scrapes on the way are added and fade. */
  function flipStep(dt,cmd,env){const P=S.position,W=S.velocity,O=S.omega,U=S.controls;t+=dt;const p1=clamp(cmd.pitch||0,-1,1),r1=clamp(cmd.roll||0,-1,1);pIn+=(p1-pIn)*(1-exp(-dt*26));rIn+=(r1-rIn)*(1-exp(-dt*30));
    kick[0]+=W.x-fw[0];kick[1]+=W.y-fw[1];kick[2]+=W.z-fw[2];const kd=exp(-dt*2.2);for(let i=0;i<3;i++)kick[i]*=kd;const kn=sqrt(kick[0]**2+kick[1]**2+kick[2]**2);
    const T0=flT;flT=min(plan.T,flT+dt);S.flip.t=flT;plan.at(flT,fo);const V=fo[12],a0=W.x,a1=W.y,a2=W.z;
    W.x=fo[0]*V+kick[0];W.y=fo[1]*V+kick[1];W.z=fo[2]*V+kick[2];P.x+=W.x*dt;P.y+=W.y*dt;P.z+=W.z*dt;fw[0]=W.x;fw[1]=W.y;fw[2]=W.z;
    // load along the lift axis, as the pilot feels it
    const id=1/dt,gn=((W.x-a0)*id*fo[9]+((W.y-a1)*id+G)*fo[10]+(W.z-a2)*id*fo[11])/G;S.gPath=gn;S.gFelt=clamp(gn,-4,9.6);S.gRaw=clamp(gn,-3,9);S.g+=(S.gFelt-S.g)*(1-exp(-dt*12));
    // attitude: the plan, with the difference at the start blended out over 0.55 s
    basis(fo,Qa);const e=1-smooth(0,.55,flT);let ex=Qe[0],ey=Qe[1],ez=Qe[2],ew=Qe[3];const m=sqrt(ex*ex+ey*ey+ez*ez);if(m>1e-6){const h=atan2(m,ew)*e,k=sin(h)/m;ex*=k;ey*=k;ez*=k;ew=cos(h)}
    mul(Qa[0],Qa[1],Qa[2],Qa[3],ex,ey,ez,ew,Qb);const q=S.quaternion;Qp[0]=q.x;Qp[1]=q.y;Qp[2]=q.z;Qp[3]=q.w;mul(-Qp[0],-Qp[1],-Qp[2],Qp[3],Qb[0],Qb[1],Qb[2],Qb[3],fb);const s=(fb[3]<0?-2:2)*id;O.x=fb[0]*s;O.y=fb[1]*s;O.z=fb[2]*s;setQ(Qb[0],Qb[1],Qb[2],Qb[3]);
    // full reheat, surfaces at work, shaking
    spool+=clamp(1-spool,-.9*dt,2.4*dt);const abw=smooth(.05,.35,flT)*(1-.55*smooth(plan.T-.5,plan.T,flT));abLag+=(abw-abLag)*(1-exp(-dt*9));S.throttle=spool;S.ab=abLag;S.boost+=(.75*abw-S.boost)*(1-exp(-dt*5));S.fuel=sat(S.fuel+dt/BOOST.fill);boostLock=false;S.barrel=0;
    const go=(k,v,r)=>{U[k]+=(v-U[k])*(1-exp(-dt*r))};go('stab',clamp(O.x*.45,-1,1),18);go('aileron',clamp(-O.z*.28,-1,1),18);go('rudder',clamp(-O.y*.6,-1,1),12);go('lef',.9*smooth(0,.4,flT)*(1-smooth(plan.T-.6,plan.T,flT)),9);go('flap',.25*(1-flT/plan.T),6);go('airbrake',0,6);
    S.buffet+=(.62*smooth(3,8,S.g)-S.buffet)*(1-exp(-dt*8));S.brake=U.airbrake;S.speed=sqrt(W.x*W.x+W.y*W.y+W.z*W.z);S.mach=S.speed/340;S.aoa=fo[16];S.beta=0;S.qbar=.5*density(P.y)*S.speed**2;
    const rx=1-2*(Qb[1]**2+Qb[2]**2),ry=2*(Qb[0]*Qb[1]+Qb[3]*Qb[2]),uy=1-2*(Qb[0]**2+Qb[2]**2),bx=2*(Qb[0]*Qb[2]+Qb[3]*Qb[1]),by=2*(Qb[1]*Qb[2]-Qb[3]*Qb[0]),bz=1-2*(Qb[0]**2+Qb[1]**2);S.bank=atan2(-ry,uy);S.pitchAngle=Math.asin(clamp(-by,-1,1));if(bx*bx+bz*bz>.02)S.heading=atan2(bx,bz);if(W.x*W.x+W.z*W.z>400)S.track=atan2(-W.x,-W.z);
    const gr=env.ground?env.ground(P.x+(env.ox||0),P.z+(env.oz||0)):GR;S.height=P.y-(gr.y||0)-2.15;S.gear=max(0,S.gear-dt/4);S.gearDown=false;S.flaps=max(0,S.flaps-dt/3.5);S.edge=0;S.sinkLast=-W.y;const c=S.flip.cam;c.x=fo[13];c.y=fo[14];c.z=fo[15];
    // a strong push on the stick takes the jet back, except on the way down of a flip through the floor when there is no height to spare
    const st=max(abs(p1),abs(r1));if(st<.5)flArm=true;flHold=flArm&&st>.75?flHold+dt:0;const low=abs(plan.tilt)>3&&S.height<320&&flT<plan.T-.4;
    if(flT>=plan.T)endFlip(false);else if(flHold>.16&&!low||kn>24)endFlip(true)}
  function endFlip(cut){const W=S.velocity,g=Math.asin(clamp(W.y/max(1,S.speed),-1,1));aimT=cut?0:FLIP.hold;aimG=plan.gam1;plan=S.flip=null;flEnd=t;gT=g;wR=0;holdC=holdH=undefined;gCmdF=clamp(S.g,-1,4);augF=1;gamRef=g;hist=0;rec=cut?1.6:0;rollDir=0;say('flip',{done:!cut})}

  const say=(n,d)=>F.event?.(n,d),NOWIND={x:0,y:0,z:0},GR={y:0,kind:'runway'};
  function setGear(d){if(S.gearDown===d)return;S.gearDown=d;say('gear',{down:d})}
  /** cmd: {pitch,roll,boost,brake}
   *  env: {ceiling, wind{x,y,z}?, gust?, ox,oz (scene -> absolute), edge? (map half size), ground?(X,Z)->{y,kind}, strip?{X,Z0,Z1,width,heading} } */
  function step(dt,cmd,env){
    if(plan){flipStep(dt,cmd,env);return}
    const lever=cmd.throttle; // 0..1, or undefined (tests, title): then the cruise setting
    t+=dt;const A=S.assist?ASSIST:DIRECT,P=S.position,Q=S.quaternion,W=S.velocity,O=S.omega,U=S.controls;
    // ---- frame
    const {x,y,z,w}=Q;
    const rx=1-2*(y*y+z*z),ry=2*(x*y+w*z),rz=2*(x*z-w*y);      // body right in world
    const ux=2*(x*y-w*z),uy=1-2*(x*x+z*z),uz=2*(y*z+w*x);      // body up
    const bx=2*(x*z+w*y),by=2*(y*z-w*x),bz=1-2*(x*x+y*y);      // body +z (tail direction)
    // ground under the jet
    const AX=P.x+(env.ox||0),AZ=P.z+(env.oz||0),gr=env.ground?env.ground(AX,AZ):GR,gy0=gr.y||0;S.height=P.y-gy0-2.15;
    // wind, and turbulence as a moving air mass; both die out towards the ground
    const wd=env.wind||NOWIND,wk=(.25+.75*smooth(0,60,S.height))*(S.assist?.6:1)*(S.phase==='park'?.2:1),gust=(env.gust??1)*wk,gx=wd.x*wk+gust*(.9*sin(t*1.7)+.6*sin(t*4.3+1)),gy=gust*(.7*sin(t*2.3+2)+.5*sin(t*5.9)),gz=wd.z*wk,ax_=W.x-gx,ay_=W.y-gy,az_=W.z-gz;
    const vx=ax_*rx+ay_*ry+az_*rz,vy=ax_*ux+ay_*uy+az_*uz,vz=ax_*bx+ay_*by+az_*bz;
    const V=max(8,sqrt(vx*vx+vy*vy+vz*vz)),rho=density(P.y),qb=.5*rho*V*V,qS=qb*AC.S,M=V/340;
    const alpha=atan2(-vy,-vz),beta=clamp(Math.asin(clamp(vx/V,-1,1)),-PI/2,PI/2);
    const gv=sqrt(W.x*W.x+W.y*W.y+W.z*W.z),Vg=max(8,gv);

    // ---- pilot input, slightly smoothed so a key is not a step
    pIn+=(clamp(cmd.pitch||0,-1,1)-pIn)*(1-exp(-dt*26));rIn+=(clamp(cmd.roll||0,-1,1)-rIn)*(1-exp(-dt*30));
    const ground=S.onGround,flySide=S.phase==='climb'||S.phase==='land';
    // On the ground the boost button (or a pull on the stick) commits to the take-off; the brake takes it back.
    if(ground&&S.taxi){S.phase=S.taxi.v>.2||gv>1.3?'taxi':'park';commit=false;hist=0} // src/game/scramble.js drives: {v m/s, yaw rad/s}
    else if(ground){const lv=lever??0,go=lever===undefined?(cmd.boost||(cmd.pitch||0)>.3)&&S.phase!=='rollout'||S.phase==='rollout'&&cmd.boost:cmd.boost||lv>.12&&(S.phase!=='rollout'||lv>.5);
      const q=S.app;q.ahead=env.strip?abs(wrap(S.heading-env.strip.heading))<PI/2?AZ-env.strip.Z1:env.strip.Z0-AZ:1e9;
      if(go&&!cmd.brake&&S.phase!=='go'&&S.phase!=='turn'){if(env.strip&&q.ahead<LAND.roll&&gv<12&&abs(AX-env.strip.X)<60&&AZ<env.strip.Z0+60&&AZ>env.strip.Z1-60){S.phase='turn';turnTo=abs(wrap(S.heading-env.strip.heading))<PI/2?env.strip.heading+PI:env.strip.heading}else{S.phase='go';commit=true;hist=0}}
      if(S.phase==='turn'){if(!go||cmd.brake)S.phase='stop';else if(abs(wrap(S.heading-turnTo))<.035){S.phase='go';commit=true;hist=0}}
      if((cmd.brake||lever!==undefined&&!cmd.boost&&lv<=.12)&&S.phase==='go'){S.phase='stop';commit=false}
      if((S.phase==='rollout'||S.phase==='stop')&&gv<.4)S.phase='park'}
    else if(S.phase==='climb'&&(cmd.brake||gv>172||lever!==undefined&&lever<.55))commit=false;
    // reheat tank: free during the take-off, then drains while the button is held and refills when it is not
    if(S.fuel<=0)boostLock=true;else if(S.fuel>.15||!cmd.boost)boostLock=false;
    const free=commit||ground,boosting=commit||!ground&&!!cmd.boost&&!boostLock&&S.fuel>0;S.fuel=sat(S.fuel+(boosting&&!free?-dt/BOOST.drain:dt/BOOST.fill));
    S.boost+=((boosting?1:0)-S.boost)*(1-exp(-dt*5));
    const braking=!!cmd.brake&&!boosting;

    // ---- aerodynamic force
    const spoil=ground&&(S.phase==='rollout'||S.phase==='stop')?.25:1,CL=(liftCoef(alpha)+.42*S.flaps*(1-smooth(.3,.5,abs(alpha))))*spoil,brakeCD=A.brakeDrag*U.airbrake,CD=dragCoef(CL,alpha,M)+brakeCD+.012*(abs(U.aileron)+abs(U.stab))+.6*sin(beta)**2+.028*S.gear+.03*S.flaps;
    const ca=cos(alpha),sa=sin(alpha);
    // stability axes to body: lift is normal to the airflow, drag along it
    const Lf=qS*CL,Df=qS*CD,Yf=-qS*AC.CYb*sin(beta)*(abs(beta)>.6?.8:1);
    const fxB=Yf-Df*vx/V,fyB=Lf*ca-Df*vy/V,fzAero=-Lf*sa-Df*vz/V;

    // ---- engines
    const lapse=(rho/1.225)*(1-.22*M+.28*M*M),milT=AC.mil*lapse,abT=AC.ab*lapse*(S.assist?ASSIST.boostThrust:1);
    let want; // demanded thrust
    if(ground){ // heavy at first, then pulling hard; fades with speed like a real take-off roll
      const go=S.phase==='go',hold=go&&hist<.55;if(go)hist+=dt;
      const creep=S.taxi?clamp((S.taxi.v-gv)*1.6,-1,2.6)*(S.taxi.v>.2?1:0):S.phase==='turn'?clamp((4.2-gv)*1.5,-1,2.2):S.phase==='park'&&abs(rIn)>.15?clamp((7-gv)*1.5,0,2.2):0; // steer while parked: taxi slowly round
      const pw=lever===undefined||cmd.boost?1:sat((lever-.08)/.72);want=go?hold?abT*.9*pw:Df*(pw>.3?1:pw/.3)+(AC.m*max(5.6,13-.104*gv)+3e3)*pw:creep?AC.m*creep+3e3:milT*.12;
      U.airbrake+=(((S.phase==='rollout'||S.phase==='stop')&&gv>25?1:0)-U.airbrake)*(1-exp(-dt*3));
    }else if(S.assist||env.autoThrottle){
      const land=S.phase==='land',vt=boosting?ASSIST.vBoost:land?ASSIST.vLand+clamp((S.app.al-700)*.035,0,62):braking?ASSIST.vBrake:lever===undefined?ASSIST.vCruise:ASSIST.vMin+(ASSIST.vMax-ASSIST.vMin)*lever,dragNow=Df+AC.m*G*(W.y/Vg);
      want=dragNow+AC.m*clamp((vt-gv)*(boosting?1.1:.6),-30,boosting?48:30);
      if(!boosting)want=min(want,milT*(1.3+3*smooth(28,75,vt-gv))); // light reheat holds speed in hard turns, full reheat after a big loss
      const over=gv-vt;U.airbrake+=(sat(braking||land&&over>4?over*.1+.5:over>8?(over-8)*.03:0)-U.airbrake)*(1-exp(-dt*6));
    }else{ // direct: throttle follows cruise setting, full reheat on boost, idle on brake
      want=boosting?abT:braking&&gv>85?milT*.05:milT*.55+AC.m*clamp(((S.phase==='land'?82:190)-gv)*.3,-5,4);
      U.airbrake+=((braking?1:0)-U.airbrake)*(1-exp(-dt*5));
    }
    const lit=ground&&S.phase==='go'&&hist>.3,dryCmd=lit?1:clamp(want/milT,.06,1),abCmd=lit?1:want>milT?clamp((want-milT)/max(1,abT-milT),.05,1):0;
    spool+=clamp((dryCmd-spool)*3.2,-.9,.75)*dt*2;abLag+=(abCmd*smooth(.8,.97,spool)-abLag)*(1-exp(-dt*(abCmd>abLag?7:9)));
    const thrust=ground&&S.phase==='go'?min(milT*spool+(abT-milT)*abLag,want):milT*spool*(ground&&S.phase!=='go'?.45:1)+(abT-milT)*abLag;S.throttle=spool;S.ab=abLag;

    // ---- control laws: produce a body-rate demand
    const accX=fxB/AC.m,accY=(fyB+thrust*.0)/AC.m,gxB=-G*ry,gyB=-G*uy;        // specific force and gravity in body axes
    const nz=accY/G,gMax=A.gMax,gMin=A.gMin;
    const CLflap=.42*S.flaps,nAvail=qS*(liftCoef(.46)+CLflap)/(AC.m*G);
    let pCmd,nCmd,phi=S.bank,wantR=0,wantU=0,pathOn=false,pnx=1,pnz=0,mx=0,my=1,mz=0,gA=0,gB=0,gC=0,thT=0;
    // unit frame around the flight path; chi = track, a three.js yaw like heading
    const hx=W.x/Vg,hy=W.y/Vg,hz=W.z/Vg,Vh=max(4,sqrt(W.x*W.x+W.z*W.z)),chi=Vh>6?atan2(-W.x,-W.z):S.heading;
    // map edge: turn back towards the middle, more firmly the further out
    let edge=0,edgeW=0;if(env.edge&&!ground){const m=max(abs(AX),abs(AZ)),k=smooth(env.edge-650-max(0,Vg-190)*4,env.edge-150-max(0,Vg-190)*2,m);if(k>0){const e=wrap(chi-atan2(AX,AZ));edge=k*smooth(.5,1.2,abs(e));edgeW=k*clamp(e*1.3,-1,1)}}
    const strip=env.strip;let line=0,axis=0;if(strip){const d0=wrap(chi-strip.heading);axis=abs(d0)<PI/2?strip.heading:strip.heading+PI;line=wrap(chi-axis);const f=axis===strip.heading?1:-1,q=S.app;q.al=f>0?AZ-strip.Z0:strip.Z1-AZ;q.off=f*(AX-strip.X);q.line=line;q.axis=axis;q.city=f<0;q.want=glide(q.al,q.city)}
    if(ground){ // on the wheels: hold the attitude the struts give until it is time to rotate
      pCmd=0;nCmd=0;thT=0;const up=S.phase==='go'&&(gv>VR&&pIn>.12||gv>VAUTO);if(up)thT=.185*(gv>VAUTO?1:clamp(pIn*1.4,.5,1));
    }else if(S.assist){
      // ---- turn: stick = turn rate, quick to start, a touch softer to stop, then hold exactly that track
      const land=S.phase==='land',climb=S.phase==='climb',slow=sat((gv-60)/110)*.55+.45,wMax=min(ASSIST.turn,ASSIST.aTurn/Vg)*(flySide?slow*sat(.25+S.height/30):1);
      hardT=abs(rIn)>.93&&!flySide?min(1,hardT+dt/.55):max(0,hardT-dt*5);
      let cmdW=rIn*lerp(wMax,max(wMax,min(ASSIST.hard,ASSIST.aHard/Vg)),smooth(.25,1,hardT));if(edge>0){if(cmdW*edgeW<0)cmdW*=1-edge;cmdW=clamp(cmdW+edgeW*wMax*edge,-wMax,wMax)}
      wR+=(cmdW-wR)*(1-exp(-dt*(abs(cmdW)>abs(wR)||cmdW*wR<0?22:9.5+18*max(0,abs(wR)-wMax))));
      let w=wR;
      if(abs(cmdW)>.004)holdC=undefined;else if(holdC===undefined&&abs(wR)<.05)holdC=chi-wR/9.5;
      if(holdC!==undefined){if((land||climb&&S.height<25)&&strip&&abs(line)<(land?1.3:.44)&&abs(rIn)<.02){ // drift onto the centreline
          const offX=(AX-strip.X)*cos(axis)-(AZ-(strip.Z0+strip.Z1)/2)*sin(axis);if(land)holdC=axis+clamp(offX*.012/(1+abs(offX)/70),-.42,.42)*(S.height<14?.5:1);else if(abs(offX)<90)holdC=axis+clamp(offX*.004,-.10,.10)}
        const e=wrap(chi-holdC);if(abs(e)>.09&&!land&&!climb)holdC=undefined;else w+=clamp(e*(land?1.6:4),land?-.34:-.16,land?.34:.16)}
      // ---- climb: stick = flight path angle; held hard it steepens; centred it levels off and holds the height
      const push=abs(pIn)>.92&&!climb&&!land;tHold=push?tHold+dt:0; // only a stick held hard at its stop steepens the climb, slowly
     const vyM=ASSIST.vClimb*min(1.25,Vg/190),g1=Math.asin(min(.8,vyM/Vg));
      let gc=pIn*g1;if(push)gc=sign(pIn)*lerp(g1,ASSIST.steep,smooth(.9,3.2,tHold))*abs(pIn);
      if(aimT>0){aimT-=dt;if(abs(pIn)>.05||land||climb)aimT=0;else{gc=aimG;holdH=undefined}}
      if(rec>0){rec-=dt;if(abs(gT)<.12)rec=0}
      if(abs(pIn)>.02||abs(P.y-holdH)>6)holdH=undefined;
      if(abs(pIn)<=.02&&!(aimT>0)){const h=S.height;
        if(climb){if(h>115)S.phase='fly';gc=.18*smooth(-1,6,h)*sat((gv-70)/25)+.02}
        else if(land){const q=S.app,over=h-q.want;gc=q.al>-150&&(q.al>250||h>30)?clamp(-(q.city?LAND.city:LAND.out).slope-over*.0016,-.15,over<-10?clamp(-over*.004,0,.15):0):-min(7,1.15+.20*max(0,h))/Vg}
        else if(holdH===undefined&&abs(W.y)<4)holdH=P.y+W.y/ASSIST.kGam;
        if(holdH!==undefined&&!climb&&!land)gc=clamp((holdH-P.y)*2.2,-14,14)/Vg}
      else if(climb&&(S.height>115||S.height>30&&pIn<-.1))S.phase='fly';else if(climb)gc=max(gc,.10*sat((gv-70)/25));
      if(land&&pIn<0)gc=max(gc,-.16);if(land)gc=max(gc,-(1.15+.24*max(0,S.height))/Vg); // flare
      gc=min(gc,(env.ceiling-25-P.y)*.9/Vg);gc=min(gc,.03+.9*sat((gv-72)/70)); // no zoom into a stall
      if(climb)gc=clamp(gc,-.02,.21); // take-off: 12 degrees at most until 115 m, whatever the thumb does
      // the flight path bends smoothly: limited rate, softer still just after lift-off
      {const lim=climb?.16:land?.5:rec>0?1.3:.55,want=(gc-gT)*(climb?3:9);gT+=clamp(want,-lim,lim)*dt}
      const gam=Math.asin(clamp(hy,-1,1)),cg=cos(gam);
      wantR=Vh*w;wantU=Vg*clamp(ASSIST.kGam*(gT-gam),-(rec>0?1.8:1)*ASSIST.aPitch/Vg,(rec>0?1.8:1)*ASSIST.aPitch/Vg);
      pathOn=true;pnx=cos(chi);pnz=-sin(chi);mx=sin(chi)*hy;my=cg;mz=cos(chi)*hy; // right, and up across the path
      const aLat=wantR,lift=wantU+G*cg;
      // Bank shows the pilot's intent, not the bookkeeping of forces: no roll to the far side to stop a turn.
      const phiT=clamp(wR/max(.05,wMax)*ASSIST.bank*(flySide?.6:1),-1.3,1.3);
      const ox=pnx*sin(phiT),oy=cos(phiT),oz=pnz*sin(phiT);
      // measured in the plane across the flight path
      const rr=hx*rx+hy*ry+hz*rz,r2x=rx-hx*rr,r2y=ry-hy*rr,r2z=rz-hz*rr,rl=1/max(.05,sqrt(r2x*r2x+r2y*r2y+r2z*r2z));
      const Rx=r2x*rl,Ry=r2y*rl,Rz=r2z*rl,Lx=Ry*hz-Rz*hy,Ly=Rz*hx-Rx*hz,Lz=Rx*hy-Ry*hx; // right, lift direction
      const du=ox*Lx+oy*Ly+oz*Lz,dr=ox*Rx+oy*Ry+oz*Rz;phi=atan2(dr,du);
      const mag=aLat*(pnx*Lx+pnz*Lz)+lift*(mx*Lx+my*Ly+mz*Lz); // what the wing should pull right now, in its present attitude
      nCmd=min(mag/G,climb||land?1.6:3.3+.5*smooth(.5,1,abs(pIn)),nAvail*.62); // moderate alpha in level turns: less nose-in, so nothing swings back on release
     
      // roll demand: proportional near the target, square-root braking far from it
      const e=phi,ae=abs(e);pCmd=sign(e)*min(11*ae,sqrt(2*44*ae),A.maxRoll);
      if(rollDir){ // aileron roll: 2 pi in ~0.9 s with ramped ends, closed loop on the angle flown
        const T=.9,r=.17;rollT+=dt;const u=min(rollT,T),pk=2*PI/(T-r),p=pk*sat(min(u/r,(T-u)/r));
        const ang=u<r?pk*u*u/(2*r):u<T-r?pk*(u-r/2):2*PI-pk*(T-u)**2/(2*r);
        rollA+=-O.z*rollDir*dt;pCmd=rollDir*(p+7*(ang-rollA));nCmd=clamp(nCmd,-1,4)*.75+.55;
        S.barrel=clamp(rollT/T,.001,1);if(rollT>=T&&rollA>2*PI-.5||rollT>T*1.6){rollDir=0;S.barrel=0}
      }
    }else{
      // stick centred: hold the flight path up to 50 degrees of bank, then let the nose fall
      const gam=Math.asin(clamp(hy,-1,1));if(S.phase==='climb'){if(S.height>50)S.phase='fly';gamRef=max(gamRef,.12*sat((gv-70)/25))}else if(abs(pIn)>.03||uy<.5)gamRef=gam;
      const n0=(uy>.64?cos(gam)/uy:uy/.41*cos(gam))+clamp((gamRef-gam)*Vg/G*1.2,-1.5,1.5);
      nCmd=pIn>0?lerp(n0,gMax,pIn):lerp(n0,gMin,-pIn);
      const over=P.y-(env.ceiling-30);if(over>0)nCmd-=clamp(over*.06*uy,-3,3);
      pCmd=rIn*A.maxRoll*(flySide?.4:1)+edge*edgeW*1.2*smooth(1.2,.6,abs(S.bank));
      if(rollDir){rollT+=dt;rollA+=-O.z*rollDir*dt;pCmd=rollDir*6*sat((2*PI-rollA)*2.2);S.barrel=clamp(rollA/(2*PI),.001,1);if(rollA>2*PI-.12||rollT>2.5){rollDir=0;S.barrel=0}}
    }
    nCmd=clamp(nCmd,gMin,gMax);nCmd=clamp(nCmd,-nAvail*.8,nAvail);gCmdF+=(nCmd-gCmdF)*(1-exp(-dt*28));if(ground)gCmdF=S.g;
    pCmd*=1-.55*smooth(.2,.5,abs(alpha))*(S.assist?.5:1);
    if(pathOn){ // what the wing, engines and gravity do not deliver across the path
      const Ax=fxB/AC.m,Ay=fyB/AC.m,Az=(fzAero-thrust)/AC.m,wx=rx*Ax+ux*Ay+bx*Az,wy=ry*Ax+uy*Ay+by*Az-G,wz=rz*Ax+uz*Ay+bz*Az;
      augF=min(1,augF+dt/1.2);const ok=(1-smooth(.55,.95,abs(beta)+max(0,abs(alpha)-.2)))*augF,L=(ASSIST.aug+60)*ok;
      const dR=clamp(wantR-(wx*pnx+wz*pnz),-L,L),dU=clamp(wantU-(wx*mx+wy*my+wz*mz),-L,L);
      gA=pnx*dR+mx*dU;gB=my*dU;gC=pnz*dR+mz*dU;W.x+=gA*dt;W.y+=gB*dt;W.z+=gC*dt}
    const augX=gA*rx+gB*ry+gC*rz,augY=gA*ux+gB*uy+gC*uz; // the nose has to swing with the extra path curvature too
    // attitude rate that brings the wing to the alpha for that load factor, and the nose into the wind
    const aCmd=clamp(alphaForCL(gCmdF*AC.m*G/max(qS,2e4)-CLflap),-.30,ALPHA_MAX);
    const vzS=min(vz,-25),wantVy=-V*sin(aCmd);
    const wzCmd=-pCmd*cos(aCmd);
    let wxCmd=((wantVy-vy)*9.5-(accY+gyB+augY)+O.z*vx)/vzS;
    let wyCmd=((accX+gxB+augX)+O.z*vy+(S.assist?7.5:4.2)*vx)/vzS;
    wxCmd=clamp(wxCmd,-1.6,1.9);wyCmd=clamp(wyCmd,-2.6,2.6);let wzC=wzCmd;
    if(ground){wxCmd=thT>0?clamp((thT-S.pitchAngle)*2.2,-.10,.15):0;wyCmd=O.y;wzC=S.bank*3}
    // departures and spins: far outside the envelope just stop the rotation and let the tail weathercock
    const lost=smooth(.75,1.2,abs(alpha))+smooth(.6,1,abs(beta));if(lost>0){const k=1-min(1,lost);wxCmd=wxCmd*k-(1-k)*sign(alpha)*.9;wyCmd*=k}

    // ---- moments: stability + damping + controls (dynamic inversion picks the deflection)
    const hb=AC.b/(2*V),hc=AC.c/(2*V),pN=-O.z,qN=O.x,rN=-O.y; // conventional roll-right, pitch-up, yaw-right rates
    const Lb=qS*AC.b,Mb=qS*AC.c,rA=S.assist?ASSIST.rollAuthority:1,pA=S.assist?ASSIST.pitchAuthority:1;
    const aRoll=Lb*(AC.Clp*pN*hb+AC.Clb*beta),aPitch=Mb*(AC.Cma*sin(alpha)*(abs(alpha)>.6?6:1)+AC.Cmq*qN*hc),aYaw=Lb*(AC.Cnb*sin(beta)+AC.Cnr*rN*hb);
    const kR=S.assist?24:15,kP=19,kY=11;
    // gyroscopic terms in the conventional axes (x fwd, y right, z down)
    const gyL=(AC.Iyy-AC.Izz)*qN*rN+AC.Ixz*pN*qN,gyM=(AC.Izz-AC.Ixx)*pN*rN-AC.Ixz*(pN*pN-rN*rN),gyN=(AC.Ixx-AC.Iyy)*pN*qN-AC.Ixz*qN*rN;
    const eff=1-.55*smooth(.45,.9,abs(alpha)); // surfaces lose bite in separated flow
    const maxL=Lb*AC.ClMax*rA*eff,maxM=Mb*AC.CmMax*pA*eff,maxN=Lb*AC.CnMax*(S.assist?3:1)*eff;
    // ---- undercarriage: three struts with tyres, in world axes
    let gFx=0,gFy=0,gFz=0,gMx=0,gMy=0,gMz=0,load=0;
    if(S.gear>.97&&S.height<4&&gr.kind!=='water')wheels();else S.struts.fill(0);
    const holdNose=ground&&thT<=0;
    const dA=clamp((AC.Ixx*kR*(-wzC-pN)-aRoll-gyL)/max(maxL,1),-1,1);
    const dE=holdNose?clamp(-.12-qN*.8,-1,1):clamp((AC.Iyy*(ground?5:kP)*(wxCmd-qN)-aPitch-gyM-gMx)/max(maxM,1),-1,1);
    const dR=ground?clamp(rIn*.7,-1,1)*sat(gv/40):clamp((AC.Izz*kY*(-wyCmd-rN)-aYaw-gyN)/max(maxN,1),-1,1);
    // actuators: 45 rad/s first order with a rate limit
    const act=(c,d,r)=>c+clamp((d-c)*(1-exp(-dt*45)),-r*dt,r*dt);
    U.aileron=act(U.aileron,dA,14);U.stab=act(U.stab,dE,12);U.rudder=act(U.rudder,dR,10);
    U.lef+=(sat(alpha*3.2)*smooth(25,70,V)-U.lef)*(1-exp(-dt*9));U.flap+=(sat((S.g-2)/9)*.6+.12*sat((150-V)/40)+S.flaps*.85-U.flap)*(1-exp(-dt*7));

    // buffet: separated flow shakes the airframe
    S.buffet+=(sat(smooth(5.2,10.5,abs(nz))*.75+smooth(.24,.45,abs(alpha))*.6+.12*S.boost+.25*U.airbrake*sat(V/260))-S.buffet)*(1-exp(-dt*10));
    const bz_=S.buffet*S.buffet,sh1=sin(t*83)+sin(t*131+.7),sh2=sin(t*97+2)+sin(t*149);
    const mL=aRoll+gyL+maxL*U.aileron-gMz+bz_*7e4*sh1,mM=aPitch+gyM+maxM*U.stab+gMx+bz_*1.6e5*sh2,mN=aYaw+gyN+maxN*U.rudder-gMy;
    // inertia with the xz product
    const det=AC.Ixx*AC.Izz-AC.Ixz*AC.Ixz,pd=(AC.Izz*mL+AC.Ixz*mN)/det,rd=(AC.Ixz*mL+AC.Ixx*mN)/det,qd=mM/AC.Iyy;
    O.z=clamp(O.z-pd*dt,-14,14);O.x=clamp(O.x+qd*dt,-8,8);O.y=clamp(O.y-rd*dt,-8,8);

    // ---- translate
    let Fx=fxB,Fy=fyB,Fz=fzAero-thrust;const im=dt/AC.m;
    // structural limit: never pass more than the contracted load even if thrown there by a blast
    const nMax=S.assist?gMax+1:gMax+.5;Fy=clamp(Fy,-(abs(gMin)+1)*AC.m*G,nMax*AC.m*G);
    W.x+=(rx*Fx+ux*Fy+bx*Fz)*im;W.y+=(ry*Fx+uy*Fy+by*Fz)*im-G*dt;W.z+=(rz*Fx+uz*Fy+bz*Fz)*im;
    W.x+=gFx*im;W.y+=gFy*im;W.z+=gFz*im;
    const top=P.y-(env.ceiling-6);if(top>0)W.y-=(min(top,40)*1.6+max(0,W.y)*1.8)*dt; // soft lid
    P.x+=W.x*dt;P.y+=W.y*dt;P.z+=W.z*dt;
    // quaternion from body rates (exact for constant rate)
    const wm=sqrt(O.x*O.x+O.y*O.y+O.z*O.z)*dt,k=wm>1e-9?sin(wm/2)/wm*dt:dt/2,ex=O.x*k,ey=O.y*k,ez=O.z*k,ew=cos(wm/2);
    let nx_=w*ex+x*ew+y*ez-z*ey,ny_=w*ey-x*ez+y*ew+z*ex,nz2=w*ez+x*ey-y*ex+z*ew,nw=w*ew-x*ex-y*ey-z*ez;const n=1/sqrt(nx_*nx_+ny_*ny_+nz2*nz2+nw*nw);
    setQ(nx_*n,ny_*n,nz2*n,nw*n);
    if(!(P.x+P.y+P.z+W.x+W.y+W.z+O.x+O.y+O.z+Q.w===P.x+P.y+P.z+W.x+W.y+W.z+O.x+O.y+O.z+Q.w)){F.reset(0,150,0,0);S.diverged=true}
    // ---- outputs
    S.speed=sqrt(W.x*W.x+W.y*W.y+W.z*W.z);S.mach=S.speed/340;S.aoa=alpha;S.beta=beta;S.qbar=qb;S.gRaw=Fy/(AC.m*G);S.gFelt=clamp((Fy/AC.m+augY+(gFx*ux+gFy*uy+gFz*uz)/AC.m)/G,-4,9.6);S.g+=(S.gFelt-S.g)*(1-exp(-dt*30));S.brake=U.airbrake;S.thrust=thrust;
    S.bank=atan2(-ry,uy);S.pitchAngle=Math.asin(clamp(-by,-1,1));S.heading=atan2(bx,bz);S.track=chi;S.edge=edge;
    phases();

    /** Forces of the wheels on the airframe: spring, damper, bump stop, rolling and braking friction, cornering. */
    function wheels(){const soft=gr.kind==='grass'||gr.kind==='dirt'||gr.kind==='park'||gr.kind==='rubble',wetK=1-.35*(env.wet||0);
      const parked=(S.phase==='park'&&(S.taxi||abs(rIn)<=.15))||S.phase==='go'&&hist<.55,auto=S.phase==='rollout'?.36:S.phase==='stop'?.5:0,bk=parked?.6:S.taxi?clamp((gv-S.taxi.v-.4)*.12,0,.3):max(auto,cmd.brake?.42*wetK:0);
      // nose wheel: what gives the wanted yaw rate, plus a gentle pull to the centreline and heading damping
      let yaw=-rIn*(gv<12?.42:.42*12/gv+.05);if(strip&&abs(rIn)<.05&&gv>8&&abs(line)<.5&&gr.kind==='runway'){const off=(AX-strip.X)*cos(axis)-(AZ-(strip.Z0+strip.Z1)/2)*sin(axis);yaw=clamp((clamp(off*.012,-.07,.07)-wrap(S.heading-axis))*2.2,-.3,.3)}
      if(S.taxi)yaw=S.taxi.yaw;if(S.phase==='turn')yaw=clamp(wrap(turnTo-S.heading)*1.6,-.62,.62);
      const st=clamp(yaw*5.85/max(3,gv)+(yaw-O.y)*.05,-.9,.9);S.steer+=(st-S.steer)*(1-exp(-dt*18));
      const wX=O.x*rx+O.y*ux+O.z*bx,wY=O.x*ry+O.y*uy+O.z*by,wZ=O.x*rz+O.y*uz+O.z*bz;let mxW=0,myW=0,mzW=0;
      for(let i=0;i<3;i++){const g=GEAR[i],qx=rx*g.x+ux*g.y+bx*g.z,qy=ry*g.x+uy*g.y+by*g.z,qz=rz*g.x+uz*g.y+bz*g.z;
        const bump=(soft?.030:.0035)*(sin((AX+qx)*2.1+(AZ+qz)*1.7)+sin((AZ+qz)*.83+i))*sat(gv/12),c=gy0+bump-(P.y+qy);
        if(c<=0){S.struts[i]=max(0,S.struts[i]-dt*1.2);continue}
        const cx=W.x+wY*qz-wZ*qy,cy=W.y+wZ*qx-wX*qz,cz=W.z+wX*qy-wY*qx;
        let N=g.k*c+g.c*clamp(-cy,-3,7)+max(0,c-.36)*3.2e6;N=clamp(N,0,3.8e5);if(N<=0)continue;S.struts[i]=min(c,.46);load+=N;
        const a=i===0?S.heading+S.steer:S.heading,fx=-sin(a),fz=-cos(a),vf=cx*fx+cz*fz,vs=cx*-fz+cz*fx; // rolling and sideways speed at the contact
        const mu=(soft?.075:.018)+(i?bk:bk*.3),ff=-N*mu*clamp(vf/(parked?.3:.8),-1,1),muS=(soft?.6:1)*(1-.12*(env.wet||0)),fs=-N*muS*clamp(vs/((parked?.3:.35)+.05*abs(vf)),-1,1);
        const X=fx*ff-fz*fs,Z=fz*ff+fx*fs;gFx+=X;gFy+=N;gFz+=Z;mxW+=qy*Z-qz*N;myW+=qz*X-qx*Z;mzW+=qx*N-qy*X}
      gMx=mxW*rx+myW*ry+mzW*rz;gMy=mxW*ux+myW*uy+mzW*uz;gMz=mxW*bx+myW*by+mzW*bz;
      if(parked&&S.phase==='park'&&gv<(S.taxi?1.4:.6)){const k=exp(-dt*40);W.x*=k;W.z*=k;O.y*=k} // chocks
      if(ground){gMy+=AC.Izz*(yaw-O.y)*7*sat(gv/6);S.wheelSpeed=gv}
      S.rumble+=(sat(gv/75)*(soft?1:.45)-S.rumble)*(1-exp(-dt*8))}
    /** Take-off, gear and landing sequence. */
    function phases(){const h=S.height;
      if(load>2e3){loadT+=dt;airT=0}else{airT+=dt;loadT=0;if(!S.onGround)S.rumble*=exp(-dt*9)}
      if(S.onGround){if(airT>.12&&h>.12&&S.phase==='go'||airT>.6&&h>1.2){S.onGround=false;S.phase='climb';augF=0;holdC=holdH=undefined;wR=0;gT=Math.asin(clamp(W.y/max(8,S.speed),-1,1));gamRef=.1;say('takeoff',{speed:S.speed})}}
      else if(loadT>0&&S.gear>.97&&(S.phase!=='climb'||airT===0&&loadT>.3)){S.onGround=true;S.sink=max(0,S.sinkLast);commit=false;rollDir=0;S.barrel=0;S.phase='rollout';say('touchdown',{sink:S.sink,speed:S.speed})}
      S.sinkLast=-W.y;
      if(!S.onGround){const v=S.speed;
        // gear: up once clear of the ground, down when slow, low and lined up over the field
        if(S.gearDown&&S.phase!=='land'&&h>20)setGear(false);
        const over=strip&&(gr.field||abs((AX-strip.X)*cos(strip.heading)-(AZ-strip.Z1)*sin(strip.heading))<140&&AZ<strip.Z0+1100&&AZ>strip.Z1-1100);
        const q=S.app,lev=cmd.throttle,len=strip?strip.Z0-strip.Z1:0,left=len+q.al,slow=lev===undefined?braking||v<130:lev<=.42||braking;shy=max(0,shy-dt);
        const wide=strip&&S.landOK&&lev!==undefined&&lev<=.42&&q.al<LAND.reach&&q.al>-len+LAND.room+500&&abs(q.off)<190+.18*max(0,q.al)&&abs(line)<(v<150?.95:.62)&&h<150+.10*max(0,q.al)&&v<235&&W.y<25;
        if(S.phase==='fly'&&!boosting&&shy<=0&&(wide||over&&v<130&&h<120&&abs(line)<.436&&W.y<12&&slow&&left>LAND.room)){S.phase='land';levIn=lev??0;pull=0;say('approach',{on:true})}
        else if(S.phase==='land'){pull=pIn>.6?pull+dt:0;levIn=min(levIn,lev??0);
          const up=boosting||lev!==undefined&&lev>max(.5,levIn+.12)||pull>.9,off=h>190+.12*max(0,q.al)||abs(line)>1.25||q.al>LAND.reach+500||abs(q.off)>280+.24*max(0,q.al)&&h>12||left<LAND.room&&h>7;
          if(up||off){S.phase=h<25?'climb':'fly';shy=up?4:1.5;holdC=undefined;if(h>20)setGear(false);say('approach',{on:false,why:up?'pilot':left<LAND.room?'long':'off'})}
          else if(!S.gearDown&&(q.al<1500||h<70))setGear(true)}}
      const gd=S.gearDown?1:0;S.gear=clamp(S.gear+(gd?dt/2.6:-dt/4),0,1);
      const fd=S.onGround||S.phase==='land'||S.phase==='climb'&&h<25?1:0;S.flaps+=clamp(fd-S.flaps,-dt/3.5,dt/2.5)}
  }
  return F;
}
