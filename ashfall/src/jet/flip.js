// The one-tap flip: a half loop with a roll-out (Immelmann), leaned over or upside down (split-S) when there is no room above.
// Pure maths, no DOM and no three.js. The whole manoeuvre is a plan: position, direction, attitude and speed as functions of time. The path that is
// checked against the ground and the buildings beforehand is therefore exactly the path that is flown.
const {sin,cos,atan2,sqrt,abs,min,max,exp,asin,PI}=Math;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},wrap=a=>a-2*PI*Math.round(a/(2*PI));
// integral of a pulse that rises over r1, holds, falls over r2 (fractions of the time), scaled to end at 1
const R1=.36,R2=.30,AREA=1-(R1+R2)/2,I=u=>u*u*u-u*u*u*u/2;
const swing=x=>x<=0?0:x>=1?1:(x<R1?R1*I(x/R1):x<1-R2?R1/2+x-R1:R1/2+1-R1-R2+R2/2-R2*I((1-x)/R2)+0)/AREA;
export const FLIP={vMin:85,twist:1.25,down:.30,clear:2.4,hold:1.2};

/** from: {V, gam (climb angle), chi (track), alpha}. tilt: 0 straight up, +-PI/2 a level turn to the right / left, PI straight down. twist: added to the opposite heading. gam1: climb angle at the end. V1: speed at the end. */
export function makeFlip(from,{tilt=0,twist=0,gam1=0,V1=180}={}){
  const V0=from.V,ct=cos(tilt),st=sin(tilt),r0=-tilt,r1=tilt>1e-6?tilt-PI:tilt<-1e-6?tilt+PI:from.side<0?-PI:PI,wait=.42*abs(tilt)/PI;
  const loop=3.0+clamp((V0-190)/130,-.4,1)*.6,T=wait+loop+.42,Vm=min(V0*.94,clamp(V0*.56,96,150)),v1=min(V1,Vm+44*(.58*T)),tr0=.12+.55*abs(tilt)/PI,tr1=.24+.62*abs(r1)/PI;
  // which way the camera pans: with the lean, else the short way round
  const turn=PI*(abs(st)>.05?-Math.sign(st):twist>0?-1:1)+twist;
  const P={T,tilt,twist,gam1,chi0:from.chi,chi1:wrap(from.chi+PI+twist),V0,V1:v1,
    /** Everything at time t: dir d, lift direction b (body up across the path), nose n, up w, right r, speed, camera direction c. */
    at(t,o){const x=(t-wait)/loop,th=PI*swing(x),yaw=from.chi+twist*sm(.16,.86,x),a=from.gam*(1-sm(0,.42,x))-gam1*sm(.5,1,x);
      // loop frame: f forward, r right, up. e = where the loop goes
      const ca=cos(th),sa=sin(th);let df=ca,dr=sa*st,du=sa*ct,uf=-sa,ur=ca*st,uu=ca*ct;
      const A=cos(a),B=sin(a),df2=df*A-du*B,du2=df*B+du*A,uf2=uf*A-uu*B,uu2=uf*B+uu*A;
      const fx=-sin(yaw),fz=-cos(yaw),rx=-fz,rz=fx,W=(p,q,s,k)=>{o[k]=p*fx+q*rx;o[k+1]=s;o[k+2]=p*fz+q*rz};
      W(df2,dr,du2,0);W(uf2,ur,uu2,3);const d0=o[0],d1=o[1],d2=o[2],u0=o[3],u1=o[4],u2=o[5];
      const ro=r0*(1-sm(0,tr0+1e-3,t))+r1*sm(T-tr1,T,t),cr=cos(ro),sr=sin(ro),s0=d1*u2-d2*u1,s1=d2*u0-d0*u2,s2=d0*u1-d1*u0;
      const b0=cr*u0+sr*s0,b1=cr*u1+sr*s1,b2=cr*u2+sr*s2;o[3]=b0;o[4]=b1;o[5]=b2;
      const al=lerp(from.alpha,.045,sm(0,.8*T,t))+.24*sm(0,.5,t)*(1-sm(T-.95,T-.15,t)),A2=cos(al),B2=sin(al);
      for(let i=0;i<3;i++){const d=o[i],b=o[3+i];o[6+i]=d*A2+b*B2;o[9+i]=b*A2-d*B2}
      const k=t/T;o[12]=k<.42?lerp(V0,Vm,sm(0,.42,k)):lerp(Vm,v1,sm(.42,1.02,k));o[16]=al;
      const az=from.chi+turn*sm(.05,.93,k),el=.86*lerp(from.gam,gam1,sm(.3,1,k))+.50*ct*sin(PI*sm(.0,1,k))**1.3;o[13]=-sin(az)*cos(el);o[14]=sin(el);o[15]=-cos(az)*cos(el);return o}};
  return P}

const o=new Float64Array(17);
/** Flies the plan on paper. step(x,y,z,X,Y,Z,t): one leg of the path, false = blocked. Returns null when blocked, or where it ends. x,y,z: start. */
export function flyPlan(P,x,y,z,step,extra=FLIP.clear){const H=1/120,N=Math.round(P.T/H);let px=x,py=y,pz=z,X=x,Y=y,Z=z,hi=y,lo=y;
  for(let i=1;i<=N;i++){P.at(i*H,o);const v=o[12]*H;X+=o[0]*v;Y+=o[1]*v;Z+=o[2]*v;if(Y>hi)hi=Y;if(Y<lo)lo=Y;if(i%12===0||i===N){if(step&&!step(px,py,pz,X,Y,Z,i*H))return null;px=X;py=Y;pz=Z}}
  const e={x:X,y:Y,z:Z,hi,lo};
  // and straight on afterwards, as with hands off: the jet holds its aim for a moment, then levels
  if(step){let g=P.gam1;for(let t=0;t<extra;t+=.2){if(t>FLIP.hold+.1)g*=.55;const v=P.V1*.2,c=cos(g)*v;X-=sin(P.chi1)*c;Z-=cos(P.chi1)*c;Y+=sin(g)*v;if(!step(px,py,pz,X,Y,Z,P.T+t))return null;px=X;py=Y;pz=Z}}
  return e}

/** Finds a safe flip. s: {x,y,z,V,gam,chi,alpha,bank}, w: {height, ceiling, V1, aim {x,y,z,vx,vy,vz}|null, free(ax,ay,az,bx,by,bz,r), ground(x,z)->y}. Returns {plan} or {why}. */
export function findFlip(s,w){
  if(s.V<FLIP.vMin)return{why:'TOO SLOW TO FLIP'};
  const from={V:s.V,gam:clamp(s.gam,-.9,.9),chi:s.chi,alpha:clamp(s.alpha,-.1,.3),side:s.bank<0?-1:1},V1=clamp(w.V1,150,215),A=w.aim,top=w.ceiling-22;
  let wall=false;const keep=min(26,max(5,w.height-4)),step=(ax,ay,az,bx,by,bz,t)=>{if(by>top&&by>ay)return false;if(by-w.ground(bx,bz)<(t<.7?min(keep,8):by<ay?max(keep,34):keep))return false;if(w.free(ax,ay,az,bx,by,bz,min(14,8+t*8)))return true;wall=true;return false};
  const lowT=A&&s.y-A.y>330,near=s.y>w.ceiling-290;
  const tilts=near||lowT?[PI,0,.6,-.6,1.05,-1.05,1.45,-1.45]:[0,.6,-.6,1.05,-1.05,1.45,-1.45,PI];
  const lean=A?wrap(atan2(-(A.x-s.x),-(A.z-s.z))-s.chi):-s.bank;if(lean>0)for(let i=0;i<tilts.length-1;i++)if(tilts[i]>0&&tilts[i]<3&&tilts[i+1]===-tilts[i]){tilts[i]*=-1;tilts[i+1]*=-1} // lean towards the enemy
  let low=false;
  for(const tilt of tilts){if(tilt===PI&&w.height<300){low=true;continue}
    let tw=0,g1=0,on=false;if(A)for(let k=0;k<6;k++){const p=makeFlip(from,{tilt,twist:tw,gam1:g1,V1}),e=flyPlan(p,s.x,s.y,s.z,null),tx=A.x+A.vx*p.T-e.x,ty=A.y+A.vy*p.T-e.y,tz=A.z+A.vz*p.T-e.z,D=sqrt(tx*tx+tz*tz),b=wrap(atan2(-tx,-tz)-s.chi-PI);
        on=abs(b)<FLIP.twist+.35&&D>150;if(!on){tw=g1=0;break}tw=clamp(b,-FLIP.twist,FLIP.twist);g1=clamp(atan2(ty,D),-FLIP.down,.2)}
    for(const q of on?[0,.25,-.25,.5,-.5,.8,-.8]:[0,.3,-.3,.6,-.6,.95,-.95]){for(const g of g1?[g1,0]:[0]){const p=makeFlip(from,{tilt,twist:clamp(tw+q,-1.5,1.5),gam1:g,V1}),e=flyPlan(p,s.x,s.y,s.z,step);if(e){p.end=e;p.aimed=on&&!q;return{plan:p}}}}}
  return{why:low&&!wall&&w.height<120?'TOO LOW TO FLIP':'NO ROOM TO FLIP'}}
