// Clear-air physics shared by the CPU (light colours) and the GPU (sky table): Rayleigh + Mie + ozone with Chapman-function sun paths,
// so the sun may sit below the horizon. Units: km.
export const AIR=/*glsl*/`
const float RG=6360.;
const vec3 BR=vec3(5.8,13.5,33.1)*1e-3,BO=vec3(.65,1.88,.085)*1e-3;const float BM=.0085;
float chap(float X,float h,float c){float R=X+h,k=sqrt(R);if(c>=0.)return k/(k*c+1.)*exp(-h);float x0=sqrt(max(1.-c*c,0.))*R;return 2.*sqrt(x0)*exp(min(X-x0,20.))-k/(1.-k*c)*exp(-h);}
vec3 sunT(float h,float c){float r=(RG+h)/(RG+25.);return exp(-(BR*8.*chap(795.,h/8.,c)+vec3(BM*1.1*1.2*chap(5300.,h/1.2,c))+BO*15./sqrt(max(1.-r*r*(1.-c*c),.0009))));}
`;
const BR=[5.8e-3,13.5e-3,33.1e-3],BO=[.65e-3,1.88e-3,.085e-3],BM=.0085,RG=6360;
const chap=(X,h,c)=>{const R=X+h,k=Math.sqrt(R);if(c>=0)return k/(k*c+1)*Math.exp(-h);const x0=Math.sqrt(Math.max(1-c*c,0))*R;return 2*Math.sqrt(x0)*Math.exp(Math.min(X-x0,20))-k/(1-k*c)*Math.exp(-h)};
/** Transmittance from height h (km) towards a sun at cosine c. */
export function sunT(h,c,o=[]){const r=(RG+h)/(RG+25),a=8*chap(795,h/8,c),m=BM*1.32*chap(5300,h/1.2,c),z=15/Math.sqrt(Math.max(1-r*r*(1-c*c),.0009));for(let i=0;i<3;i++)o[i]=Math.exp(-(BR[i]*a+m+BO[i]*z));return o}
const T=[],T8=[];
/** Clear-sky radiance in direction (elevation sine y, cosine to the sun mu) for a sun at sine sy. Same integral as the GPU table. */
export function scatter(y,mu,sy,o=[0,0,0]){const pr=.0597*(1+mu*mu),g=.72,pm=.1194*(1-g*g)*(1+mu*mu)/((2+g*g)*Math.pow(1+g*g-2*g*mu,1.5)),N=14,R0=RG+.15,b=R0*y,L=Math.min(-b+Math.sqrt(b*b+80*(2*RG+80)),340);
  o[0]=o[1]=o[2]=0;let odR=0,odM=0,odO=0;
  for(let i=0;i<N;i++){const t0=L*(i/N)**2,t1=L*((i+1)/N)**2,dt=t1-t0,t=(t0+t1)/2,r=Math.sqrt(R0*R0+t*t+2*R0*y*t),h=Math.max(r-RG,0),c=(R0*sy+t*mu)/r,dR=Math.exp(-h/8),dM=Math.exp(-h/1.2),dO=Math.max(0,1-Math.abs(h-25)/15);
    odR+=dR*dt;odM+=dM*dt;odO+=dO*dt;sunT(h,c,T);sunT(Math.max(h,9),c,T8);
    for(let k=0;k<3;k++){const e=Math.exp(-(BR[k]*(odR-dR*dt*.5)+BM*1.1*(odM-dM*dt*.5)+BO[k]*(odO-dO*dt*.5)));o[k]+=20*e*dt*((BR[k]*dR*pr+BM*dM*pm)*T[k]+(BR[k]*dR+BM*dM)*T8[k]*.028)}}
  return o}
export const SKYLUT=AIR+/*glsl*/`
#define PI 3.14159265
uniform vec3 uSunDir;uniform float uSkyGain;in vec2 v;out vec4 o;
// x: azimuth away from the sun 0..pi, y: sqrt of elevation
void main(){float a=v.x*PI,e=v.y*v.y*PI*.5,y=sin(e),sy=uSunDir.y,mu=cos(e)*cos(a)*sqrt(1.-sy*sy)+y*sy;
 float pr=.0597*(1.+mu*mu),g=.72,pm=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 float R0=RG+.15,b=R0*y,L=min(-b+sqrt(b*b+80.*(2.*RG+80.)),340.);vec3 od=vec3(0),C=vec3(0);const float N=22.;
 for(float i=0.;i<N;i++){float t0=L*i*i/(N*N),t1=L*(i+1.)*(i+1.)/(N*N),dt=t1-t0,t=(t0+t1)*.5,r=sqrt(R0*R0+t*t+2.*R0*y*t),h=max(r-RG,0.),c=(R0*sy+t*mu)/r;
  vec3 d=vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));od+=d*dt;vec3 q=od-d*dt*.5;
  C+=exp(-(BR*q.x+BM*1.1*q.y+BO*q.z))*dt*((BR*d.x*pr+BM*d.y*pm)*sunT(h,c)+(BR*d.x+BM*d.y)*sunT(max(h,9.),c)*.028);}
 o=vec4(C*20.*uSkyGain,1.);}`;
