// The scenes. Lengths are in domain widths W = nx cells; velocities inside the solver are cells per time unit.
static float U0; // cells per width
static float ev(const char*n,float d){char*e=getenv(n);return e?atof(e):d;}
#define PAR _Pragma("omp parallel for schedule(static)")
// ---- "plume": a slice of a tall plume seen by someone rising with it. Vertical direction periodic.
// The coordinates shrink with the widening plume, which appears as a steady inflow `alpha`; that is what gives real engulfment.
static void plumeForce(float dt,float t,int sd){float b=ev("BUOY",4.f)*U0,RC=ev("RC",.13f),dr=ev("DRAG",.5f),am=ev("PULSE",.05f);double mv=0,md=0;int pz=nz/6,px=nx/6,py=ny/6;
 double mt=0;
 #pragma omp parallel for reduction(+:mt)
 for(long i=0;i<N;i++)mt+=A[i].c.t;
 mt/=N;
 #pragma omp parallel for schedule(static)
 for(int z=0;z<nz;z++)for(int y=0;y<ny;y++){float Y=(float)y/ny;
  // the hot core meanders and pulses, like the source does
  float cx=nx*(.5f+.050f*sinf(6.2832f*(Y*2+.13f*sd))+.030f*sinf(6.2832f*(Y*3+.4f)+t*.5f)),cz=nz*(.5f+.050f*cosf(6.2832f*(Y*2+.31f))+.030f*sinf(6.2832f*(Y*5+.7f)-t*.4f));
  float rc=nx*(RC+am*sinf(6.2832f*(Y*3+.2f)+t*.3f)+am*.5f*sinf(6.2832f*Y*5+1.f));
  for(int x=0;x<nx;x++){C*q=&A[AT(x,y,z)];float dx=x-cx,dz=z-cz,r=sqrtf(dx*dx+dz*dz)+1e-3f;
   float n=vn(x*6.f/nx+t*.9f,y*6.f/nx,z*6.f/nx+t*.6f,6,6*ny/nx,6,sd)*.6f+vn(x*14.f/nx,y*14.f/nx+t*1.7f,z*14.f/nx,14,14*ny/nx,14,sd+5)*.4f;
   float s=ss(1.25f,.55f,r/rc+ (n-.5f)*1.1f);
   q->c.t+=(1-q->c.t)*s*dt*3.f;q->c.t*=1-dt*.85f;
   q->c.d+=(1-q->c.d)*s*dt*5.f;q->c.d*=1-dt*.16f;
   q->c.v+=dt*b*(q->c.t-mt);float g=1-dt*dr;q->c.u*=g;q->c.v*=g;q->c.w*=g;
   // clean air far from the plume
   float e=fmaxf(fabsf(x-nx*.5f)/nx,fabsf(z-nz*.5f)/nz);float k=1-dt*8*ss(.42f,.49f,e);q->c.d*=k;q->c.t*=k;q->c.u*=k;q->c.w*=k;}}
 #pragma omp parallel for reduction(+:mv,md)
 for(long i=0;i<N;i++){mv+=A[i].c.d*A[i].c.v;md+=A[i].c.d;}
 float m=mv/(md+1e-6);
 PAR for(long i=0;i<N;i++)A[i].c.v-=m;}
// open air for the boxes that are not periodic: velocities and smoke die at the walls
static void walls(float dt,float ylo,float yhi){PAR for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){float e=fmaxf(fabsf(x+.5f-nx*.5f)/nx,fabsf(z+.5f-nz*.5f)/nz),Y=(y+.5f)/ny,k=ss(.42f,.495f,e);k=fmaxf(k,ss(1-yhi,1.f,Y));if(ylo>0)k=fmaxf(k,ss(ylo,0.f,Y));if(k<=0)continue;C*q=&A[AT(x,y,z)];float g=1-fminf(1.f,dt*20*k);q->v*=g;}}
// ---- "blast": a rolling fireball that turns into smoke. The run-time scales the picture up during the first moments.
static float curlN(float x,float y,float z,int s){return vn(x,y,z,64,64,64,s)-.5f;}
static void blastInit(int sd){float R=ev("R0",.19f);PAR for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){C*q=&A[AT(x,y,z)];float X=(x+.5f)/nx-.5f,Y=(y+.5f)/nx-ev("Y0",.36f),Z=(z+.5f)/nz-.5f;
  float n=vn(X*7+20,Y*7+20,Z*7+20,64,64,64,sd)*.55f+vn(X*15+20,Y*15+20,Z*15+20,64,64,64,sd+1)*.3f+vn(X*31+20,Y*31+20,Z*31+20,64,64,64,sd+2)*.15f;
  float r=sqrtf(X*X+Y*Y+Z*Z),s=ss(1.08f,.92f,r/R-(n-.5f)*2.1f);q->c.d=s;q->c.t=s;q->c.f=s*(.6f+.8f*n);
  float V=ev("V0",1.5f)*U0,f=9,g=ss(R*2.2f,R*.8f,r);q->c.u=V*g*(curlN(X*f+20,Y*f+20,Z*f+20,sd+3)*2.6f+X/R*.55f);q->c.v=V*g*(curlN(X*f+20,Y*f+20,Z*f+20,sd+4)*2.6f+Y/R*.45f);q->c.w=V*g*(curlN(X*f+20,Y*f+20,Z*f+20,sd+5)*2.6f+Z/R*.55f);}}
static void blastForce(float dt){float b=ev("BUOY",1.5f)*U0,cool=ev("COOL",.75f);PAR for(long i=0;i<N;i++){C*q=&A[i];float T=q->c.t;q->c.f*=1-dt*1.1f;q->c.t+=dt*(q->c.f*1.6f*(1-T)-cool*(.25f*T+T*T*T*1.2f));if(q->c.t<0)q->c.t=0;q->c.v+=dt*b*(T*1.0f+q->c.d*.10f);q->c.d+=dt*2.2f*q->c.f*(1-q->c.d)*(q->c.d>.04f);}walls(dt,.05f,.07f);}
// ---- "puff": loose turbulent smoke, no heat
static void puffInit(int sd){PAR for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){C*q=&A[AT(x,y,z)];float X=(x+.5f)/nx-.5f,Y=(y+.5f)/ny-.47f,Z=(z+.5f)/nz-.5f;float n=0,a=.5f,f=5;for(int o=0;o<4;o++){n+=a*vn(X*f+20,Y*f+20,Z*f+20,64,64,64,sd+o);a*=.5f;f*=2.1f;}
  float r=sqrtf(X*X+Y*Y+Z*Z);float s=ss(.0f,.07f,ev("R0",.225f)-r+(n-.47f)*.5f)*ss(.42f,.34f,r);q->c.d=s;q->c.t=s*(.5f+n);float V=ev("V0",.8f)*U0,g=ss(.36f,.16f,r);f=ev("F0",15.f);
  q->c.u=V*g*(curlN(X*f+20,Y*f+20,Z*f+20,sd+13)*2.4f+X*2.2f);q->c.v=V*g*(curlN(X*f+20,Y*f+20,Z*f+20,sd+14)*2.4f+Y*2.2f);q->c.w=V*g*(curlN(X*f+20,Y*f+20,Z*f+20,sd+15)*2.4f+Z*2.2f);}}
static void puffForce(float dt){float b=ev("BUOY",.7f)*U0;PAR for(long i=0;i<N;i++){C*q=&A[i];q->c.v+=dt*b*(q->c.t-.15f*q->c.d);q->c.t*=1-dt*.7f;q->c.d*=1-dt*.03f;}walls(dt,.06f,.06f);}
// ---- "flame": a pool fire. f is the hot fuel gas; it burns away linearly, which gives sharp tongues
static void flameForce(float dt,float t,int sd){float b=ev("BUOY",7.f)*U0,burn=ev("BURN",1.15f);PAR for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){C*q=&A[AT(x,y,z)];float X=(x+.5f)/nx-.5f,Z=(z+.5f)/nz-.5f,Y=(y+.5f)/nx,r=sqrtf(X*X+Z*Z);
  if(Y<.17f&&Y>.05f){float n=vn(X*9+20,t*2.2f,Z*9+20,64,64,64,sd)*.6f+vn(X*19+20,t*4,Z*19+20,64,64,64,sd+1)*.4f;float s=ss(1.f,.7f,sqrtf(r*r+(Y-.10f)*(Y-.10f)*9)/ev("RC",.30f)+(n-.5f)*1.1f);if(s>0){q->c.f+=(1.15f-q->c.f)*s*fminf(1,dt*14);q->c.v+=s*dt*U0*2;}}
  float f=q->c.f;f-=dt*burn*(.35f+.65f*(1.f-fminf(f,1.f))+.25f);if(f<0)f=0;q->c.f=f;q->c.v+=dt*b*fminf(f,1.f);q->c.d=ss(.02f,.22f,f);q->c.t=f*.85f;}walls(dt,.05f,.10f);}
static void step(const char*m,float dt,float t,int sd){
 if(!strcmp(m,"plume")){alpha=ev("ALPHA",.3f);plumeForce(dt,t,sd);confine(ev("CONF",.10f)*sqrtf(U0/64),dt);}
 else if(!strcmp(m,"blast")){alpha=0;blastForce(dt);confine(ev("CONF",.16f)*sqrtf(U0/64),dt);}
 else if(!strcmp(m,"puff")){alpha=0;puffForce(dt);confine(ev("CONF",.12f)*sqrtf(U0/64),dt);}
 else if(!strcmp(m,"flame")){alpha=0;flameForce(dt,t,sd);confine(ev("CONF",.22f)*sqrtf(U0/64),dt);}
 project();advect(dt);}
static int run(const char*m,int spin,int rec,int frames,const char*dir,int sd){U0=nx;double t0=now();float cfl=2.0f,dtm=.04f;int k=0;
 if(!strcmp(m,"blast"))blastInit(sd);if(!strcmp(m,"puff"))puffInit(sd);
 int pre=!strcmp(m,"plume");
 // spin up on a grid half as fine, then refine
 if(pre&&nx>=96){int a=nx,b=ny,c=nz;fin();init(a/2,b/2,c/2);U0=nx;for(int s=0;s<spin;s++){float v=maxv()+.05f*U0+alpha*nx*.5f,dt=fminf(cfl/v,dtm);step(m,dt,simT,sd);simT+=dt;if(s%50==0)fprintf(stderr,"spin %d t %.2f dt %.4f v %.2f  %.0fs\n",s,simT,dt,v/U0,now()-t0);}
  refine(2);U0=nx;for(int s=0;s<rec;s++){float v=maxv()+alpha*nx*.5f,dt=fminf(cfl/v,dtm);step(m,dt,simT,sd);simT+=dt;if(s%20==0)fprintf(stderr,"fine %d t %.2f dt %.4f v %.2f  %.0fs\n",s,simT,dt,v/U0,now()-t0);}}
 else for(int s=0;s<spin;s++){float v=maxv()+.05f*U0+alpha*nx*.5f,dt=fminf(cfl/v,dtm);step(m,dt,simT,sd);simT+=dt;}
 // record frames a fixed time apart
 float gap=atof(getenv("GAP")?getenv("GAP"):".08");VS=127.f/(3.f*U0);
 for(k=0;k<frames;k++){dump(dir,k);if(k==frames-1)break;double end=simT+gap;while(simT<end-1e-6){float v=maxv()+alpha*nx*.5f,dt=fminf(fminf(cfl/v,dtm),end-simT);step(m,dt,simT,sd);simT+=dt;}
  fprintf(stderr,"frame %d t %.2f v %.2f %.0fs\n",k,simT,maxv()/U0,now()-t0);}
 return 0;}
