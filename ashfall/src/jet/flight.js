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
export const ASSIST={rollAuthority:1.6,maxRoll:6.2,gMax:9,gMin:-3,pitchAuthority:1.3,boostThrust:2.4,brakeDrag:.30,
  vCruise:230,vBoost:320,vBrake:170,
  // Path control: the stick commands sideways / climb speed. The wing does what it can, `aug` (direct force, m/s2) supplies the rest,
  // so the jet goes where it is pointed and stops when the stick is released. bank = what full stick looks like, courseBank = share of a bend's bank shown.
  vLat:38,vUp:38,vDown:40,kLat:7.5,kVert:7.5,aug:150,bank:1.12,courseBank:.4};
export const DIRECT={maxRoll:4.4,gMax:9,gMin:-3,brakeDrag:.10};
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
    bank:0,pitchAngle:0,events:0};
  // internal state
  let pIn=0,rIn=0,rollDir=0,rollT=0,rollA=0,gamRef=0,holdU,holdH,spool=.6,abLag=0,boostLock=false,stallT=0,t=0,gCmdF=1;
  const F={S,reset(x,y,z,heading=0,speed=230){
      S.position.x=x;S.position.y=y;S.position.z=z;setQ(0,sin(heading/2),0,cos(heading/2));
      S.velocity.x=-sin(heading)*speed;S.velocity.y=0;S.velocity.z=-cos(heading)*speed;S.omega.x=S.omega.y=S.omega.z=0;
      S.speed=speed;S.mach=speed/340;S.g=1;S.aoa=.02;S.beta=0;S.throttle=spool=.55;S.ab=abLag=0;S.boost=0;S.fuel=1;S.brake=0;S.barrel=0;S.buffet=0;boostLock=false;
      Object.assign(S.controls,{aileron:0,stab:0,rudder:0,lef:0,flap:0,airbrake:0});pIn=rIn=rollDir=rollT=rollA=0;gCmdF=1;t=0;holdU=holdH=undefined},
    startBarrel(d){if(rollDir)return false;rollDir=d<0?-1:1;rollT=0;rollA=0;return true},step};
  const setQ=(x,y,z,w)=>{const q=S.quaternion;if(q.set)q.set(x,y,z,w);else{q.x=x;q.y=y;q.z=z;q.w=w}};

  /** cmd: {pitch,roll,boost,brake}  env: {course(sAheadMetres)->{x,heading}, ceiling, halfWidth, wind?} */
  function step(dt,cmd,env){
    t+=dt;const A=S.assist?ASSIST:DIRECT,P=S.position,Q=S.quaternion,W=S.velocity,O=S.omega,U=S.controls;
    // ---- frame
    const {x,y,z,w}=Q;
    const rx=1-2*(y*y+z*z),ry=2*(x*y+w*z),rz=2*(x*z-w*y);      // body right in world
    const ux=2*(x*y-w*z),uy=1-2*(x*x+z*z),uz=2*(y*z+w*x);      // body up
    const bx=2*(x*z+w*y),by=2*(y*z-w*x),bz=1-2*(x*x+y*y);      // body +z (tail direction)
    // light turbulence as a moving air mass
    const gust=env.gust??1,gx=gust*(.9*sin(t*1.7)+.6*sin(t*4.3+1)),gy=gust*(.7*sin(t*2.3+2)+.5*sin(t*5.9)),ax_=W.x-gx,ay_=W.y-gy,az_=W.z;
    const vx=ax_*rx+ay_*ry+az_*rz,vy=ax_*ux+ay_*uy+az_*uz,vz=ax_*bx+ay_*by+az_*bz;
    const V=max(8,sqrt(vx*vx+vy*vy+vz*vz)),rho=density(P.y),qb=.5*rho*V*V,qS=qb*AC.S,M=V/340;
    const alpha=atan2(-vy,-vz),beta=clamp(Math.asin(clamp(vx/V,-1,1)),-PI/2,PI/2);
    const gv=sqrt(W.x*W.x+W.y*W.y+W.z*W.z),Vg=max(8,gv);

    // ---- pilot input, slightly smoothed so a key is not a step
    pIn+=(clamp(cmd.pitch||0,-1,1)-pIn)*(1-exp(-dt*26));rIn+=(clamp(cmd.roll||0,-1,1)-rIn)*(1-exp(-dt*30));
    // boost fuel: 3 s to drain, 8 s to refill, relight only above 15 %
    if(S.fuel<=0)boostLock=true;else if(S.fuel>.15||!cmd.boost)boostLock=false;
    const boosting=!!cmd.boost&&!boostLock&&S.fuel>0;S.fuel=sat(S.fuel+(boosting?-dt/3:cmd.boost&&boostLock?dt/8:dt/8));
    S.boost+=((boosting?1:0)-S.boost)*(1-exp(-dt*5));
    const braking=!!cmd.brake&&!boosting;

    // ---- aerodynamic force
    const CL=liftCoef(alpha),brakeCD=A.brakeDrag*U.airbrake,CD=dragCoef(CL,alpha,M)+brakeCD+.012*(abs(U.aileron)+abs(U.stab))+.6*sin(beta)**2;
    const ca=cos(alpha),sa=sin(alpha);
    // stability axes to body: lift is normal to the airflow, drag along it
    const Lf=qS*CL,Df=qS*CD,Yf=-qS*AC.CYb*sin(beta)*(abs(beta)>.6?.8:1);
    const fxB=Yf-Df*vx/V,fyB=Lf*ca-Df*vy/V,fzAero=-Lf*sa-Df*vz/V;

    // ---- engines
    const lapse=(rho/1.225)*(1-.22*M+.28*M*M),milT=AC.mil*lapse,abT=AC.ab*lapse*(S.assist?ASSIST.boostThrust:1);
    let want; // demanded thrust
    if(S.assist||env.autoThrottle){
      const vt=boosting?A.vBoost??320:braking?A.vBrake??170:ASSIST.vCruise,dragNow=Df+Lf*sa*0+AC.m*G*(W.y/Vg);
      want=dragNow-0*fzAero+AC.m*clamp((vt-gv)*(boosting?1.1:.55),-30,boosting?48:30);
      if(!boosting)want=min(want,milT*(1.3+3*smooth(18,60,vt-gv))); // light reheat holds speed in hard turns, full reheat after a big loss
      const over=gv-vt;U.airbrake+=(sat(braking?over*.1+.5:over>12?(over-12)*.02:0)-U.airbrake)*(1-exp(-dt*6));
    }else{ // direct: throttle follows cruise setting, full reheat on boost, idle on brake
      want=boosting?abT:braking?milT*.05:milT*.62+AC.m*clamp((215-gv)*.3,-3,4);
      U.airbrake+=((braking?1:0)-U.airbrake)*(1-exp(-dt*5));
    }
    const dryCmd=clamp(want/milT,.06,1),abCmd=want>milT?clamp((want-milT)/max(1,abT-milT),.05,1):0;
    spool+=clamp((dryCmd-spool)*3.2,-.9,.75)*dt*2;abLag+=(abCmd*smooth(.8,.97,spool)-abLag)*(1-exp(-dt*(abCmd>abLag?7:9)));
    const thrust=milT*spool+(abT-milT)*abLag;S.throttle=spool;S.ab=abLag;

    // ---- control laws: produce a body-rate demand
    const accX=fxB/AC.m,accY=(fyB+thrust*.0)/AC.m,gxB=-G*ry,gyB=-G*uy;        // specific force and gravity in body axes
    const nz=accY/G,gMax=A.gMax,gMin=A.gMin;
    const CLavail=liftCoef(.46),nAvail=qS*CLavail/(AC.m*G);
    let pCmd,nCmd,phi=S.bank,wantR=0,wantU=0,pathOn=false,pnx=1,pnz=0,gA=0,gB=0,gC=0;
    // unit frame around the flight path
    const hx=W.x/Vg,hy=W.y/Vg,hz=W.z/Vg;
    if(S.assist){
      // follow the avenue: heading a little ahead, plus the acceleration its curvature needs
      const look=Vg*.3,c0=env.course(0),c1=env.course(look),c2=env.course(look+50),kap=(c2.heading-c1.heading)/50; // + = left
      const nx=cos(c0.heading),nz_=-sin(c0.heading); // course right-hand normal
      const vLat=W.x*nx+W.z*nz_,off=(P.x-c0.x)*nx,auto=env.latX!==undefined,bend=-kap*Vg*Vg; // off, vLat, aLat: metres right of the centreline
      let aLat,aV;
      if(auto){aLat=1.6*(clamp((env.latX-off)*.5,-30,30)-vLat);aV=2.7*(clamp((env.holdY-P.y)*.55,-40,40)-W.y)}
      else{
        let vT=rIn*ASSIST.vLat,vyT=pIn>=0?pIn*ASSIST.vUp:pIn*ASSIST.vDown;
        // stick centred: once the slide has stopped, hold exactly that line and height
        if(abs(rIn)>.02||abs(off-holdU)>5)holdU=undefined; // moved by a hit: take the new line, do not go back into the wall
        if(abs(rIn)>.02);else if(holdU===undefined&&abs(vLat)<4)holdU=off+vLat/ASSIST.kLat;
        if(abs(pIn)>.02||abs(P.y-holdH)>5)holdH=undefined;if(abs(pIn)>.02);else if(holdH===undefined&&abs(W.y)<4)holdH=P.y+W.y/ASSIST.kVert;
        const lim=env.halfWidth-11;if(holdU!==undefined){if(abs(holdU)<env.halfWidth+2)holdU=clamp(holdU,min(holdU+6*dt,-lim),max(holdU-6*dt,lim));vT=clamp((holdU-off)*2.2,-14,14)} // ease off a wall the avenue narrows into
        if(holdH!==undefined)vyT=clamp((holdH-P.y)*2.2,-14,14);
        vyT=min(vyT,(env.ceiling-22-P.y)*.9);
        aLat=ASSIST.kLat*(vT-vLat);aV=ASSIST.kVert*(vyT-W.y)}
      aLat=clamp(aLat,-ASSIST.aug,ASSIST.aug)+bend;aV=clamp(aV,-ASSIST.aug,ASSIST.aug);wantR=aLat;wantU=aV;pathOn=true;pnx=nx;pnz=nz_;
      const lift=aV+G;
      // Bank shows the pilot's intent, not the bookkeeping of forces: no roll to the far side to stop a slide.
      const phiT=auto?clamp(atan2(aLat,max(6,lift)),-1.2,1.2):clamp(rIn*ASSIST.bank+Math.atan(bend/G)*ASSIST.courseBank*(1-.6*abs(rIn)),-1.3,1.3);
      const ox=nx*sin(phiT),oy=cos(phiT),oz=nz_*sin(phiT);
      // measured in the plane across the flight path
      const rr=hx*rx+hy*ry+hz*rz,r2x=rx-hx*rr,r2y=ry-hy*rr,r2z=rz-hz*rr,rl=1/max(.05,sqrt(r2x*r2x+r2y*r2y+r2z*r2z));
      const Rx=r2x*rl,Ry=r2y*rl,Rz=r2z*rl,Lx=Ry*hz-Rz*hy,Ly=Rz*hx-Rx*hz,Lz=Rx*hy-Ry*hx; // right, lift direction
      const du=ox*Lx+oy*Ly+oz*Lz,dr=ox*Rx+oy*Ry+oz*Rz;phi=atan2(dr,du);
      const mag=nx*aLat*Lx+lift*Ly+nz_*aLat*Lz; // what the wing should pull right now, in its present attitude
      nCmd=mag/G;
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
      const gam=Math.asin(clamp(hy,-1,1));if(abs(pIn)>.03||uy<.5)gamRef=gam;
      const n0=(uy>.64?cos(gam)/uy:uy/.41*cos(gam))+clamp((gamRef-gam)*Vg/G*1.2,-1.5,1.5);
      nCmd=pIn>0?lerp(n0,gMax,pIn):lerp(n0,gMin,-pIn);
      const over=P.y-(env.ceiling-30);if(over>0)nCmd-=clamp(over*.06*uy,-3,3);
      pCmd=rIn*A.maxRoll;
      if(rollDir){rollT+=dt;rollA+=-O.z*rollDir*dt;pCmd=rollDir*6*sat((2*PI-rollA)*2.2);S.barrel=clamp(rollA/(2*PI),.001,1);if(rollA>2*PI-.12||rollT>2.5){rollDir=0;S.barrel=0}}
    }
    nCmd=clamp(nCmd,gMin,gMax);nCmd=clamp(nCmd,-nAvail*.8,nAvail);gCmdF+=(nCmd-gCmdF)*(1-exp(-dt*28));
    pCmd*=1-.55*smooth(.2,.5,abs(alpha))*(S.assist?.5:1);
    if(pathOn){ // what the wing, engines and gravity do not deliver across the path
      const Ax=fxB/AC.m,Ay=fyB/AC.m,Az=(fzAero-thrust)/AC.m,wx=rx*Ax+ux*Ay+bx*Az,wy=ry*Ax+uy*Ay+by*Az-G,wz=rz*Ax+uz*Ay+bz*Az;
      const ok=1-smooth(.55,.95,abs(beta)+max(0,abs(alpha)-.2)),L=(ASSIST.aug+60)*ok;
      const dR=clamp(wantR-(wx*pnx+wz*pnz),-L,L),dU=clamp(wantU-wy,-L,L);
      gA=pnx*dR;gB=dU;gC=pnz*dR;W.x+=gA*dt;W.y+=gB*dt;W.z+=gC*dt}
    const augX=gA*rx+gB*ry+gC*rz,augY=gA*ux+gB*uy+gC*uz; // the nose has to swing with the extra path curvature too
    // attitude rate that brings the wing to the alpha for that load factor, and the nose into the wind
    const aCmd=clamp(alphaForCL(gCmdF*AC.m*G/max(qS,2e4)),-.30,ALPHA_MAX);
    const vzS=min(vz,-25),wantVy=-V*sin(aCmd);
    const wzCmd=-pCmd*cos(aCmd);
    let wxCmd=((wantVy-vy)*9.5-(accY+gyB+augY)+O.z*vx)/vzS;
    let wyCmd=((accX+gxB+augX)+O.z*vy+4.2*vx)/vzS;
    wxCmd=clamp(wxCmd,-1.6,1.9);wyCmd=clamp(wyCmd,-2.6,2.6);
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
    const maxL=Lb*AC.ClMax*rA*eff,maxM=Mb*AC.CmMax*pA*eff,maxN=Lb*AC.CnMax*(S.assist?1.6:1)*eff;
    const dA=clamp((AC.Ixx*kR*(-wzCmd-pN)-aRoll-gyL)/max(maxL,1),-1,1);
    const dE=clamp((AC.Iyy*kP*(wxCmd-qN)-aPitch-gyM)/max(maxM,1),-1,1);
    const dR=clamp((AC.Izz*kY*(-wyCmd-rN)-aYaw-gyN)/max(maxN,1),-1,1);
    // actuators: 45 rad/s first order with a rate limit
    const act=(c,d,r)=>c+clamp((d-c)*(1-exp(-dt*45)),-r*dt,r*dt);
    U.aileron=act(U.aileron,dA,14);U.stab=act(U.stab,dE,12);U.rudder=act(U.rudder,dR,10);
    U.lef+=(sat(alpha*3.2)-U.lef)*(1-exp(-dt*9));U.flap+=(sat((S.g-2)/9)*.6+.25*sat((190-V)/50)-U.flap)*(1-exp(-dt*7));

    // buffet: separated flow shakes the airframe
    S.buffet+=(sat(smooth(5.2,10.5,abs(nz))*.75+smooth(.24,.45,abs(alpha))*.6+.12*S.boost+.25*U.airbrake*sat(V/260))-S.buffet)*(1-exp(-dt*10));
    const bz_=S.buffet*S.buffet,sh1=sin(t*83)+sin(t*131+.7),sh2=sin(t*97+2)+sin(t*149);
    const mL=aRoll+gyL+maxL*U.aileron+bz_*7e4*sh1,mM=aPitch+gyM+maxM*U.stab+bz_*1.6e5*sh2,mN=aYaw+gyN+maxN*U.rudder;
    // inertia with the xz product
    const det=AC.Ixx*AC.Izz-AC.Ixz*AC.Ixz,pd=(AC.Izz*mL+AC.Ixz*mN)/det,rd=(AC.Ixz*mL+AC.Ixx*mN)/det,qd=mM/AC.Iyy;
    O.z=clamp(O.z-pd*dt,-14,14);O.x=clamp(O.x+qd*dt,-8,8);O.y=clamp(O.y-rd*dt,-8,8);

    // ---- translate
    let Fx=fxB,Fy=fyB,Fz=fzAero-thrust;const im=dt/AC.m;
    // structural limit: never pass more than the contracted load even if thrown there by a blast
    const nMax=S.assist?gMax+1:gMax+.5;Fy=clamp(Fy,-(abs(gMin)+1)*AC.m*G,nMax*AC.m*G);
    W.x+=(rx*Fx+ux*Fy+bx*Fz)*im;W.y+=(ry*Fx+uy*Fy+by*Fz)*im-G*dt;W.z+=(rz*Fx+uz*Fy+bz*Fz)*im;
    const top=P.y-(env.ceiling-6);if(top>0)W.y-=(min(top,40)*1.6+max(0,W.y)*1.8)*dt; // soft lid
    P.x+=W.x*dt;P.y+=W.y*dt;P.z+=W.z*dt;
    // quaternion from body rates (exact for constant rate)
    const wm=sqrt(O.x*O.x+O.y*O.y+O.z*O.z)*dt,k=wm>1e-9?sin(wm/2)/wm*dt:dt/2,ex=O.x*k,ey=O.y*k,ez=O.z*k,ew=cos(wm/2);
    let nx_=w*ex+x*ew+y*ez-z*ey,ny_=w*ey-x*ez+y*ew+z*ex,nz2=w*ez+x*ey-y*ex+z*ew,nw=w*ew-x*ex-y*ey-z*ez;const n=1/sqrt(nx_*nx_+ny_*ny_+nz2*nz2+nw*nw);
    setQ(nx_*n,ny_*n,nz2*n,nw*n);
    if(!(P.x+P.y+P.z+W.x+W.y+W.z+O.x+O.y+O.z+Q.w===P.x+P.y+P.z+W.x+W.y+W.z+O.x+O.y+O.z+Q.w)){const h=env.course(0);F.reset(h.x,80,0,h.heading);S.diverged=true}
    // ---- outputs
    S.speed=sqrt(W.x*W.x+W.y*W.y+W.z*W.z);S.mach=S.speed/340;S.aoa=alpha;S.beta=beta;S.qbar=qb;S.gRaw=Fy/(AC.m*G);S.g+=(S.gRaw-S.g)*(1-exp(-dt*30));S.brake=U.airbrake;S.thrust=thrust;
    S.bank=atan2(-ry,uy);S.pitchAngle=Math.asin(clamp(-by,-1,1));
  }
  return F;
}
