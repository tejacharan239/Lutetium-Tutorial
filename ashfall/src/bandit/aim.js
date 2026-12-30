// Where a gun has to point to hit something that moves. Same muzzle speed, drag and drop as the rounds in physics/ballistics.js.
const MV=1050,K=.00062;
/** From (px..) moving at (vx..), at a target at (tx..) moving at (ux..) with acceleration (ax..) of which `know` (0..1) is used. o gets the unit direction x,y,z and t. Returns the time of flight. */
export function solve(o,px,py,pz,vx,vy,vz,tx,ty,tz,ux,uy,uz,ax=0,ay=0,az=0,know=.7){
  let rx=tx-px,ry=ty-py,rz=tz-pz,d=Math.sqrt(rx*rx+ry*ry+rz*rz)||1,t=d/MV,X=rx,Y=ry,Z=rz;
  for(let i=0;i<4;i++){const v0=MV+(vx*X+vy*Y+vz*Z)/d,s=Math.log(1+K*v0*t)/K,dec=s/(v0*t||1),q=.5*know*t*t; // dec: how much of the free path the drag leaves
    X=rx+ux*t+ax*q-vx*t*dec;Y=ry+uy*t+ay*q-vy*t*dec+4.905*t*t;Z=rz+uz*t+az*q-vz*t*dec;d=Math.sqrt(X*X+Y*Y+Z*Z)||1;const x=Math.min(.95,K*d*v0/MV);t=(Math.exp(x)-1)/(K*v0)}
  o.x=X/d;o.y=Y/d;o.z=Z/d;o.t=t;return t}
