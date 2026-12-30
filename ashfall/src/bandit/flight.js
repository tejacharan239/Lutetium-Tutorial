// How a bandit flies: a point mass with lift, drag, thrust and gravity, a roll-rate and a load limit. Pure maths, no three.js, no allocation.
// It rolls the lift vector to where it wants to go, then pulls: turning costs speed (induced drag), diving gives it back.
// Loads are on the game's scale: the player's jet pulls up to 128 m/s2, so these do too; the `g` shown is what it would read in a real cockpit.
const {sin,cos,atan2,sqrt,abs,min,max,exp}=Math;
export const G=9.81;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)},lerp=(a,b,t)=>a+(b-a)*t;

/** Airframe and pilot limits by skill 0..1. a: hardest pull m/s2, vc: corner speed (below it the wing gives less), p: roll rate, kp: how briskly the nose is brought on. */
export function perfFor(s,o={}){o.a=lerp(60,140,s);o.vc=lerp(150,136,s);o.p=lerp(2.6,4.6,s);o.pa=lerp(9,20,s);o.kp=lerp(1.5,4,s);o.ff=lerp(.35,.95,s);o.jerk=lerp(110,260,s);o.mil=lerp(9.5,11.5,s);o.ab=lerp(17,24.5,s);o.cd=2.9e-4;o.k=lerp(80,36,s);return o}

export const makeBody=()=>({x:0,y:0,z:0,vx:0,vy:0,vz:-150,V:150,fx:0,fy:0,fz:-1,ux:0,uy:1,uz:0,rx:1,ry:0,rz:0,p:0,n:G,ab:0,g:1,load:0,avail:60,
  dx:0,dy:0,dz:-1,qx:0,qy:0,qz:0,has:false, // last wanted direction and how fast it moves
  health:1,power:1});
export function setBody(b,x,y,z,heading,V){b.x=x;b.y=y;b.z=z;b.V=V;b.fx=-sin(heading);b.fy=0;b.fz=-cos(heading);b.vx=b.fx*V;b.vy=0;b.vz=b.fz*V;b.ux=0;b.uy=1;b.uz=0;b.rx=-b.fz;b.ry=0;b.rz=b.fx;b.p=0;b.n=G;b.ab=0;b.g=1;b.load=0;b.dx=b.fx;b.dy=0;b.dz=b.fz;b.qx=b.qy=b.qz=0;b.has=false;b.health=b.power=1}

/** c: {dx,dy,dz unit direction to steer to, pull 0..1, thr 0..1 (dry), ab 0/1, brake 0..1, spin (rad/s, a roll of its own)} */
export function stepBody(b,c,P,dt){
  if(!(dt>0))return;const {fx,fy,fz,V}=b;let {ux,uy,uz}=b;
  const avail=b.avail=P.a*min(1,(V/P.vc)**2)*b.health;
  // the direction wanted, and its own motion (tracking a crossing target needs the nose to move with it)
  const dx=c.dx,dy=c.dy,dz=c.dz;if(b.has){const i=1/dt;let qx=(dx-b.dx)*i,qy=(dy-b.dy)*i,qz=(dz-b.dz)*i;const q=sqrt(qx*qx+qy*qy+qz*qz);if(q>4){b.qx*=.5;b.qy*=.5;b.qz*=.5}else{if(q>1){qx/=q;qy/=q;qz/=q}const k=1-exp(-dt*6);b.qx+=(qx-b.qx)*k;b.qy+=(qy-b.qy)*k;b.qz+=(qz-b.qz)*k}}
  b.dx=dx;b.dy=dy;b.dz=dz;b.has=true;
  const cs=dx*fx+dy*fy+dz*fz;let ex=dx-cs*fx,ey=dy-cs*fy,ez=dz-cs*fz,s=sqrt(ex*ex+ey*ey+ez*ez);const th=atan2(s,cs);if(s<1e-4){if(cs<0){ex=b.rx;ey=b.ry;ez=b.rz}s=1}
  const aw=V*P.kp*th/s,q=b.qx*fx+b.qy*fy+b.qz*fz,kf=th<.6?V*P.ff:0;
  let ax=ex*aw+(b.qx-q*fx)*kf,ay=ey*aw+(b.qy-q*fy)*kf,az=ez*aw+(b.qz-q*fz)*kf;const lim=avail*c.pull,m=sqrt(ax*ax+ay*ay+az*az);if(m>lim){const k=lim/m;ax*=k;ay*=k;az*=k}
  // lift that gives this and carries the weight
  const Lx=ax-G*fy*fx,Ly=ay+G*(1-fy*fy),Lz=az-G*fy*fz,L=sqrt(Lx*Lx+Ly*Ly+Lz*Lz);
  const rx=b.rx,ry=b.ry,rz=b.rz,lu=Lx*ux+Ly*uy+Lz*uz,lr=Lx*rx+Ly*ry+Lz*rz;
  let phi=atan2(lr,lu),n;
  if(lu<0&&L<16&&uy>.2){phi=atan2(ry,uy);n=max(lu,-14)} // a small push: unload instead of rolling on the back
  else n=L*max(0,cos(phi))+(abs(phi)>1.4?4:0);
  let pw=clamp(phi*5.5,-P.p,P.p)*sm(.5,5,L);if(c.spin)pw=c.spin;
  b.p+=clamp(pw-b.p,-P.pa*dt,P.pa*dt);const a=b.p*dt,ca=cos(a),sa=sin(a);ux=ux*ca+rx*sa;uy=uy*ca+ry*sa;uz=uz*ca+rz*sa;
  n=clamp(n,-14,avail);b.n+=clamp(n-b.n,-P.jerk*1.5*dt,P.jerk*dt);if(b.n>avail)b.n=avail;
  b.ab+=clamp((c.ab?1:0)*b.power-b.ab,-3*dt,2.2*dt);
  const thr=(P.mil*c.thr+(P.ab-P.mil)*b.ab)*b.power,drag=P.cd*(1+2.4*c.brake)*V*V+P.k*b.n*b.n/(V*V),t=thr-drag;
  let vx=b.vx+(ux*b.n+fx*t)*dt,vy=b.vy+(uy*b.n+fy*t-G)*dt,vz=b.vz+(uz*b.n+fz*t)*dt,v=sqrt(vx*vx+vy*vy+vz*vz);if(v<55){const k=55/v;vx*=k;vy*=k;vz*=k;v=55}
  b.vx=vx;b.vy=vy;b.vz=vz;b.V=v;b.x+=vx*dt;b.y+=vy*dt;b.z+=vz*dt;frame(b,vx/v,vy/v,vz/v,ux,uy,uz);
  b.load=b.n/P.a;b.g+=(clamp(b.n/12,-1.5,9)-b.g)*(1-exp(-dt*9))}
/** Path direction x,y,z and a rough up: makes the frame orthonormal. */
export function frame(b,x,y,z,ux,uy,uz){const d=ux*x+uy*y+uz*z;ux-=d*x;uy-=d*y;uz-=d*z;let l=sqrt(ux*ux+uy*uy+uz*uz);if(l<1e-5){ux=1-x*x;uy=-x*y;uz=-x*z;l=sqrt(ux*ux+uy*uy+uz*uz)||1}b.fx=x;b.fy=y;b.fz=z;b.ux=ux/=l;b.uy=uy/=l;b.uz=uz/=l;b.rx=y*uz-z*uy;b.ry=z*ux-x*uz;b.rz=x*uy-y*ux}

/** Quaternion of the airframe into o (has set(x,y,z,w)): the nose a little above the path when it pulls (angle of attack), shaking near the limit. */
export function attitude(b,o,t){const al=.035+.23*clamp(b.n/b.avail,-.2,1)+.004*sin(t*91)*sm(.75,1,b.load),A=cos(al),B=sin(al);
  const c=-(b.fx*A+b.ux*B),g=-(b.fy*A+b.uy*B),j=-(b.fz*A+b.uz*B),bb=b.ux*A-b.fx*B,e=b.uy*A-b.fy*B,i=b.uz*A-b.fz*B,a=b.rx,d=b.ry,h=b.rz,T=a+e+j;let x,y,z,w; // columns right (a,d,h), up (bb,e,i), tail (c,g,j)
  if(T>0){const k=.5/sqrt(T+1);w=.25/k;x=(i-g)*k;y=(c-h)*k;z=(d-bb)*k}else if(a>e&&a>j){const k=2*sqrt(1+a-e-j);w=(i-g)/k;x=.25*k;y=(bb+d)/k;z=(c+h)/k}else if(e>j){const k=2*sqrt(1+e-a-j);w=(c-h)/k;x=(bb+d)/k;y=.25*k;z=(g+i)/k}else{const k=2*sqrt(1+j-a-e);w=(d-bb)/k;x=(c+h)/k;y=(g+i)/k;z=.25*k}
  o.set(x,y,z,w)}
