// Six-degree-of-freedom flight dynamics and control laws. No DOM, no WebGL, no three.js: runs under node (see selftest.mjs).
// Body axes: +x right wing, +y up through the canopy, -z nose. Body rates: +x nose up, +y nose left, -z roll right.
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
  turn:.4538,aTurn:96,bank:1.135,vClimb:54,steep:.60,kGam:6.5,aPitch:115,aug:150};
// Undercarriage. y = wheel contact with the strut fully extended; k N/m, c N s/m.
export const GEAR=[{x:0,y:-2.30,z:-4.9,k:167e3,c:15e3,steer:1},{x:-1.75,y:-2.33,z:.95,k:366e3,c:46e3},{x:1.75,y:-2.33,z:.95,k:366e3,c:46e3}];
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
    bank:0,pitchAngle:0,heading:0,track:0,onGround:false,gear:0,gearDown:false,flaps:0,phase:'fly',struts:[0,0,0],steer:0,wheelSpeed:0,height:0,rumble:0,sink:0};
  // internal state
  let pIn=0,rIn=0,rollDir=0,rollT=0,rollA=0,gamRef=0,holdC,holdH,wR=0,gT=0,tHold=0,augF=1,airT=0,loadT=0,commit=false,hist=0,spool=.6,abLag=0,boostLock=false,stallT=0,t=0,gCmdF=1;
  const F={S,event:null, // event(name,data): takeoff, touchdown, gear
    /** Scene position, heading, speed. ground: stand on the wheels at height y, brakes on, engines idling. */
    reset(x,y,z,heading=0,speed=190,ground=false,env){
      S.position.x=x;S.position.y=ground?y+2.15:y;S.position.z=z;setQ(0,sin(heading/2),0,cos(heading/2));
      S.velocity.x=-sin(heading)*speed;S.velocity.y=0;S.velocity.z=-cos(heading)*speed;S.omega.x=S.omega.y=S.omega.z=0;
      S.speed=speed;S.mach=speed/340;S.g=1;S.aoa=.02;S.beta=0;S.throttle=spool=ground?.12:.55;S.ab=abLag=0;S.boost=0;S.fuel=1;S.brake=0;S.barrel=0;S.buffet=0;boostLock=false;
      S.onGround=ground;S.gear=ground?1:0;S.gearDown=ground;S.flaps=ground?1:0;S.phase=ground?'park':'fly';S.steer=S.wheelSpeed=S.rumble=S.sink=0;S.struts.fill(0);S.heading=S.track=heading;S.bank=S.pitchAngle=0;
      Object.assign(S.controls,{aileron:0,stab:0,rudder:0,lef:0,flap:0,airbrake:0});pIn=rIn=rollDir=rollT=rollA=wR=gT=tHold=airT=loadT=hist=0;gCmdF=1;t=0;holdC=holdH=undefined;augF=1;commit=false;
      if(ground&&env){const e=F.event;F.event=null;for(let i=0;i<240;i++)step(1/120,{pitch:0,roll:0},env);F.event=e;S.position.x=x;S.position.z=z}},
    startBarrel(d){if(rollDir||S.onGround||S.height<12&&S.phase!=='fly')return false;rollDir=d<0?-1:1;rollT=0;rollA=0;return true},step};
  const setQ=(x,y,z,w)=>{const q=S.quaternion;if(q.set)q.set(x,y,z,w);else{q.x=x;q.y=y;q.z=z;q.w=w}};

  const say=(n,d)=>F.event?.(n,d),NOWIND={x:0,y:0,z:0},GR={y:0,kind:'runway'};
  function setGear(d){if(S.gearDown===d)return;S.gearDown=d;say('gear',{down:d})}
  /** cmd: {pitch,roll,boost,brake}
   *  env: {ceiling, wind{x,y,z}?, gust?, ox,oz (scene -> absolute), edge? (map half size), ground?(X,Z)->{y,kind}, strip?{X,Z0,Z1,width,heading} } */
  function step(dt,cmd,env){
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
    if(ground){const lv=lever??0,go=lever===undefined?(cmd.boost||(cmd.pitch||0)>.3)&&S.phase!=='rollout'||S.phase==='rollout'&&cmd.boost:cmd.boost||lv>.12&&(S.phase!=='rollout'||lv>.5);
      if(go&&!cmd.brake&&S.phase!=='go'){S.phase='go';commit=true;hist=0}if((cmd.brake||lever!==undefined&&!cmd.boost&&lv<=.12)&&S.phase==='go'){S.phase='stop';commit=false}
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
      const creep=S.phase==='park'&&abs(rIn)>.15?clamp((7-gv)*1.5,0,2.2):0; // steer while parked: taxi slowly round
      const pw=lever===undefined||cmd.boost?1:sat((lever-.08)/.72);want=go?hold?abT*.9*pw:Df*(pw>.3?1:pw/.3)+(AC.m*max(5.6,13-.104*gv)+3e3)*pw:creep?AC.m*creep+3e3:milT*.12;
      U.airbrake+=(((S.phase==='rollout'||S.phase==='stop')&&gv>25?1:0)-U.airbrake)*(1-exp(-dt*3));
    }else if(S.assist||env.autoThrottle){
      const land=S.phase==='land',vt=boosting?ASSIST.vBoost:land?ASSIST.vLand:braking?ASSIST.vBrake:lever===undefined?ASSIST.vCruise:ASSIST.vMin+(ASSIST.vMax-ASSIST.vMin)*lever,dragNow=Df+AC.m*G*(W.y/Vg);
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
    const strip=env.strip;let line=0,axis=0;if(strip){const d0=wrap(chi-strip.heading);axis=abs(d0)<PI/2?strip.heading:strip.heading+PI;line=wrap(chi-axis)}
    if(ground){ // on the wheels: hold the attitude the struts give until it is time to rotate
      pCmd=0;nCmd=0;thT=0;const up=S.phase==='go'&&(gv>VR&&pIn>.12||gv>VAUTO);if(up)thT=.185*(gv>VAUTO?1:clamp(pIn*1.4,.5,1));
    }else if(S.assist){
      // ---- turn: stick = turn rate, quick to start, a touch softer to stop, then hold exactly that track
      const land=S.phase==='land',climb=S.phase==='climb',slow=sat((gv-60)/110)*.55+.45,wMax=min(ASSIST.turn,ASSIST.aTurn/Vg)*(flySide?slow*sat(.25+S.height/30):1);
      let cmdW=rIn*wMax;if(edge>0){if(cmdW*edgeW<0)cmdW*=1-edge;cmdW=clamp(cmdW+edgeW*wMax*edge,-wMax,wMax)}
      wR+=(cmdW-wR)*(1-exp(-dt*(abs(cmdW)>abs(wR)||cmdW*wR<0?22:9.5)));
      let w=wR;
      if(abs(cmdW)>.004)holdC=undefined;else if(holdC===undefined&&abs(wR)<.05)holdC=chi-wR/9.5;
      if(holdC!==undefined){if((land||climb&&S.height<25)&&strip&&abs(line)<.44&&abs(rIn)<.02){ // drift onto the centreline
          const offX=(AX-strip.X)*cos(axis)-(AZ-(strip.Z0+strip.Z1)/2)*sin(axis);if(abs(offX)<90)holdC=axis+clamp(offX*(land?.012:.004),-.10,.10)}
        const e=wrap(chi-holdC);if(abs(e)>.09&&!land&&!climb)holdC=undefined;else w+=clamp(e*(land?1.6:4),-.16,.16)}
      // ---- climb: stick = flight path angle; held hard it steepens; centred it levels off and holds the height
      const push=abs(pIn)>.92&&!climb&&!land;tHold=push?tHold+dt:0; // only a stick held hard at its stop steepens the climb, slowly
     const vyM=ASSIST.vClimb*min(1.25,Vg/190),g1=Math.asin(min(.8,vyM/Vg));
      let gc=pIn*g1;if(push)gc=sign(pIn)*lerp(g1,ASSIST.steep,smooth(.9,3.2,tHold))*abs(pIn);
      if(abs(pIn)>.02||abs(P.y-holdH)>6)holdH=undefined;
      if(abs(pIn)<=.02){const h=S.height;
        if(climb){if(h>115)S.phase='fly';gc=.18*smooth(-1,6,h)*sat((gv-70)/25)+.02}
        else if(land)gc=-min(4.6,1.15+.20*max(0,h))/Vg;
        else if(holdH===undefined&&abs(W.y)<4)holdH=P.y+W.y/ASSIST.kGam;
        if(holdH!==undefined&&!climb&&!land)gc=clamp((holdH-P.y)*2.2,-14,14)/Vg}
      else if(climb&&(S.height>115||S.height>30&&pIn<-.1))S.phase='fly';else if(climb)gc=max(gc,.10*sat((gv-70)/25));
      if(land&&pIn<0)gc=max(gc,-.16);if(land)gc=max(gc,-(1.15+.24*max(0,S.height))/Vg); // flare
      gc=min(gc,(env.ceiling-25-P.y)*.9/Vg);gc=min(gc,.03+.9*sat((gv-72)/70)); // no zoom into a stall
      if(climb)gc=clamp(gc,-.02,.21); // take-off: 12 degrees at most until 115 m, whatever the thumb does
      // the flight path bends smoothly: limited rate, softer still just after lift-off
      {const lim=climb?.16:land?.5:.55,want=(gc-gT)*(climb?3:9);gT+=clamp(want,-lim,lim)*dt}
      const gam=Math.asin(clamp(hy,-1,1)),cg=cos(gam);
      wantR=Vh*w;wantU=Vg*clamp(ASSIST.kGam*(gT-gam),-ASSIST.aPitch/Vg,ASSIST.aPitch/Vg);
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
      const parked=(S.phase==='park'&&abs(rIn)<=.15)||S.phase==='go'&&hist<.55,auto=S.phase==='rollout'?.24:S.phase==='stop'?.5:0,bk=parked?.6:max(auto,cmd.brake?.42*wetK:0);
      // nose wheel: what gives the wanted yaw rate, plus a gentle pull to the centreline and heading damping
      let yaw=-rIn*(gv<12?.42:.42*12/gv+.05);if(strip&&abs(rIn)<.05&&gv>8&&abs(line)<.5&&gr.kind==='runway'){const off=(AX-strip.X)*cos(axis)-(AZ-(strip.Z0+strip.Z1)/2)*sin(axis);yaw=clamp((clamp(off*.012,-.07,.07)-wrap(S.heading-axis))*2.2,-.3,.3)}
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
      if(parked&&S.phase==='park'&&gv<.6){const k=exp(-dt*40);W.x*=k;W.z*=k;O.y*=k} // chocks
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
        if(S.phase==='fly'&&over&&v<130&&h<120&&abs(line)<.436&&W.y<12&&!boosting){S.phase='land';setGear(true)}
        else if(S.phase==='land'&&(boosting||h>170||!over&&h>12||abs(line)>.75)){S.phase=h<25?'climb':'fly';if(h>20)setGear(false)}}
      const gd=S.gearDown?1:0;S.gear=clamp(S.gear+(gd?dt/2.6:-dt/4),0,1);
      const fd=S.onGround||S.phase==='land'||S.phase==='climb'&&h<25?1:0;S.flaps+=clamp(fd-S.flaps,-dt/3.5,dt/2.5)}
  }
  return F;
}
