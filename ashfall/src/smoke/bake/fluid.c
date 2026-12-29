// Incompressible buoyant smoke / fire. Collocated periodic grid, spectral pressure projection, MacCormack advection,
// vorticity confinement. Build: gcc -O3 -march=native -ffast-math -fopenmp fluid.c -o fluid -lm   (see bake.sh)
// usage: fluid mode nx ny nz steps_spinup steps_record frames outdir [seed]
// Writes outdir/f%03d.bin: nx*ny*nz records of 5 bytes: density, temperature (0..255), velocity x,y,z (int8, scaled by meta).
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
#include <time.h>
#include <immintrin.h>
typedef float v8 __attribute__((vector_size(32),aligned(32)));
typedef struct{float u,v,w,d,t,f,a,b;} cell;           // velocity, density, temperature, fuel, 2 spare
typedef union{cell c;v8 v;} C;
static int nx,ny,nz;static long N;
static C *A,*B,*D;                                      // current, forward, scratch
static double now(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec+t.tv_nsec*1e-9;}
static inline int wrap(int i,int n){return i<0?i+n:i>=n?i-n:i;}
#define AT(x,y,z) ((long)(z)*ny+(y))*nx+(x)
// ---- FFT: Stockham radix 4/3/2 on batches of S lines ----
#define S 16
typedef struct{int n,nf,f[32];float *c,*s;} plan;
static plan mk(int n){plan p;p.n=n;p.nf=0;int m=n;while(m%4==0){p.f[p.nf++]=4;m/=4;}while(m%2==0){p.f[p.nf++]=2;m/=2;}while(m%3==0){p.f[p.nf++]=3;m/=3;}if(m!=1){fprintf(stderr,"bad size %d\n",n);exit(1);}
 p.c=malloc(n*4);p.s=malloc(n*4);for(int i=0;i<n;i++){p.c[i]=cos(2*M_PI*i/n);p.s[i]=-sin(2*M_PI*i/n);}return p;}
static void fft(const plan*p,float(*restrict ar)[S],float(*restrict ai)[S],float(*restrict br)[S],float(*restrict bi)[S]){ // result left in a
 int n=p->n,l=n,st=1;float(*xr)[S]=ar,(*xi)[S]=ai,(*yr)[S]=br,(*yi)[S]=bi;
 for(int q=0;q<p->nf;q++){int r=p->f[q],m=l/r;
  for(int k=0;k<m;k++){int tw=k*st;float c1=p->c[tw],s1=p->s[tw],c2=p->c[(2*tw)%n],s2=p->s[(2*tw)%n],c3=p->c[(3*tw)%n],s3=p->s[(3*tw)%n];
   for(int j=0;j<st;j++){int i0=j+st*k,o=j+st*r*k;
    if(r==4){float*a0=xr[i0],*b0=xi[i0],*a1=xr[i0+st*m],*b1=xi[i0+st*m],*a2=xr[i0+2*st*m],*b2=xi[i0+2*st*m],*a3=xr[i0+3*st*m],*b3=xi[i0+3*st*m];
     float*y0=yr[o],*z0=yi[o],*y1=yr[o+st],*z1=yi[o+st],*y2=yr[o+2*st],*z2=yi[o+2*st],*y3=yr[o+3*st],*z3=yi[o+3*st];
     #pragma GCC ivdep
     for(int b=0;b<S;b++){float pr=a0[b]+a2[b],pi=b0[b]+b2[b],qr=a0[b]-a2[b],qi=b0[b]-b2[b],rr=a1[b]+a3[b],ri=b1[b]+b3[b],tr=b1[b]-b3[b],ti=a3[b]-a1[b];
      y0[b]=pr+rr;z0[b]=pi+ri;float e=qr+tr,g=qi+ti;y1[b]=e*c1-g*s1;z1[b]=e*s1+g*c1;e=pr-rr;g=pi-ri;y2[b]=e*c2-g*s2;z2[b]=e*s2+g*c2;e=qr-tr;g=qi-ti;y3[b]=e*c3-g*s3;z3[b]=e*s3+g*c3;}
    }else if(r==2){float*a0=xr[i0],*b0=xi[i0],*a1=xr[i0+st*m],*b1=xi[i0+st*m],*y0=yr[o],*z0=yi[o],*y1=yr[o+st],*z1=yi[o+st];
     #pragma GCC ivdep
     for(int b=0;b<S;b++){float e=a0[b]-a1[b],g=b0[b]-b1[b];y0[b]=a0[b]+a1[b];z0[b]=b0[b]+b1[b];y1[b]=e*c1-g*s1;z1[b]=e*s1+g*c1;}
    }else{float*a0=xr[i0],*b0=xi[i0],*a1=xr[i0+st*m],*b1=xi[i0+st*m],*a2=xr[i0+2*st*m],*b2=xi[i0+2*st*m],*y0=yr[o],*z0=yi[o],*y1=yr[o+st],*z1=yi[o+st],*y2=yr[o+2*st],*z2=yi[o+2*st];const float h=.8660254f;
     #pragma GCC ivdep
     for(int b=0;b<S;b++){float sr=a1[b]+a2[b],si=b1[b]+b2[b],dr=h*(a1[b]-a2[b]),di=h*(b1[b]-b2[b]),mr=a0[b]-.5f*sr,mi=b0[b]-.5f*si;y0[b]=a0[b]+sr;z0[b]=b0[b]+si;
      float e=mr+di,g=mi-dr;y1[b]=e*c1-g*s1;z1[b]=e*s1+g*c1;e=mr-di;g=mi+dr;y2[b]=e*c2-g*s2;z2[b]=e*s2+g*c2;}}
   }}
  float(*t)[S]=xr;xr=yr;yr=t;t=xi;xi=yi;yi=t;l=m;st*=r;}
 if(xr!=ar){memcpy(ar,xr,sizeof(float)*S*n);memcpy(ai,xi,sizeof(float)*S*n);}}
static plan PX,PY,PZ;
// complex field stored as separate re/im arrays; inverse = swap re/im
static void fft3(float*re,float*im){
 #pragma omp parallel
 {int m=nx>ny?nx:ny;if(nz>m)m=nz;float(*b)[S]=aligned_alloc(64,sizeof(float)*S*m*4);float(*ar)[S]=b,(*ai)[S]=b+m,(*br)[S]=b+2*m,(*bi)[S]=b+3*m;
  #pragma omp for schedule(static)
  for(int z=0;z<nz;z++){for(int y=0;y<ny;y+=S){int w=ny-y<S?ny-y:S;for(int x=0;x<nx;x++)for(int k=0;k<S;k++){long i=AT(x,y+(k<w?k:0),z);ar[x][k]=re[i];ai[x][k]=im[i];}fft(&PX,ar,ai,br,bi);for(int k=0;k<w;k++)for(int x=0;x<nx;x++){long i=AT(x,y+k,z);re[i]=ar[x][k];im[i]=ai[x][k];}}
   for(int x=0;x<nx;x+=S){for(int y=0;y<ny;y++){long i=AT(x,y,z);memcpy(ar[y],re+i,4*S);memcpy(ai[y],im+i,4*S);}fft(&PY,ar,ai,br,bi);for(int y=0;y<ny;y++){long i=AT(x,y,z);memcpy(re+i,ar[y],4*S);memcpy(im+i,ai[y],4*S);}}}
  #pragma omp for schedule(static)
  for(int y=0;y<ny;y++)for(int x=0;x<nx;x+=S){for(int z=0;z<nz;z++){long i=AT(x,y,z);memcpy(ar[z],re+i,4*S);memcpy(ai[z],im+i,4*S);}fft(&PZ,ar,ai,br,bi);for(int z=0;z<nz;z++){long i=AT(x,y,z);memcpy(re+i,ar[z],4*S);memcpy(im+i,ai[z],4*S);}}
  free(b);}}
static float*R1,*I1,*R2,*I2;static float visc=0;
static void project(void){
 #pragma omp parallel for
 for(long i=0;i<N;i++){R1[i]=A[i].c.u;I1[i]=A[i].c.v;R2[i]=A[i].c.w;I2[i]=0;}
 fft3(R1,I1);fft3(R2,I2);float sc=1.f/N;
 // pairs (k,-k) are handled together
 #pragma omp parallel for schedule(static)
 for(int z=0;z<=nz/2;z++){int z2=(nz-z)%nz;for(int y=0;y<ny;y++){int y2=(ny-y)%ny;if(z==z2&&y>y2)continue;for(int x=0;x<nx;x++){int x2=(nx-x)%nx;if(z==z2&&y==y2&&x>x2)continue;
   long i=AT(x,y,z),j=AT(x2,y2,z2);float kx=x<=nx/2?x:x-nx,ky=y<=ny/2?y:y-ny,kz=z<=nz/2?z:z-nz;if(x==nx/2)kx=0;if(y==ny/2)ky=0;if(z==nz/2)kz=0;kx/=nx;ky/=ny;kz/=nz;float k2=kx*kx+ky*ky+kz*kz;
   float ur=.5f*(R1[i]+R1[j]),ui=.5f*(I1[i]-I1[j]),vr=.5f*(I1[i]+I1[j]),vi=-.5f*(R1[i]-R1[j]),wr=.5f*(R2[i]+R2[j]),wi=.5f*(I2[i]-I2[j]);
   if(k2>0){float a=(kx*ur+ky*vr+kz*wr)/k2,b=(kx*ui+ky*vi+kz*wi)/k2;ur-=kx*a;vr-=ky*a;wr-=kz*a;ui-=kx*b;vi-=ky*b;wi-=kz*b;}
   float m=sc*expf(-visc*k2*k2);ur*=m;ui*=m;vr*=m;vi*=m;wr*=m;wi*=m;
   R1[i]=ur-vi;I1[i]=ui+vr;R1[j]=ur+vi;I1[j]=-ui+vr;R2[i]=wr;I2[i]=wi;R2[j]=wr;I2[j]=-wi;}}}
 fft3(I1,R1);fft3(I2,R2);
 #pragma omp parallel for
 for(long i=0;i<N;i++){A[i].c.u=R1[i];A[i].c.v=I1[i];A[i].c.w=R2[i];}}
static inline v8 samp(const C*F,float x,float y,float z,v8*lo,v8*hi){int ix=(int)floorf(x),iy=(int)floorf(y),iz=(int)floorf(z);float fx=x-ix,fy=y-iy,fz=z-iz;ix=((ix%nx)+nx)%nx;iy=((iy%ny)+ny)%ny;iz=((iz%nz)+nz)%nz;int jx=ix+1==nx?0:ix+1,jy=iy+1==ny?0:iy+1,jz=iz+1==nz?0:iz+1;
 v8 a=F[AT(ix,iy,iz)].v,b=F[AT(jx,iy,iz)].v,c=F[AT(ix,jy,iz)].v,d=F[AT(jx,jy,iz)].v,e=F[AT(ix,iy,jz)].v,f=F[AT(jx,iy,jz)].v,g=F[AT(ix,jy,jz)].v,h=F[AT(jx,jy,jz)].v;
 if(lo){
  #define MN(p,q) ((v8)_mm256_min_ps((__m256)(p),(__m256)(q)))
  #define MX(p,q) ((v8)_mm256_max_ps((__m256)(p),(__m256)(q)))
  *lo=MN(MN(MN(a,b),MN(c,d)),MN(MN(e,f),MN(g,h)));*hi=MX(MX(MX(a,b),MX(c,d)),MX(MX(e,f),MX(g,h)));}
 a+=(b-a)*fx;c+=(d-c)*fx;e+=(f-e)*fx;g+=(h-g)*fx;a+=(c-a)*fy;e+=(g-e)*fy;return a+(e-a)*fz;}
static float alpha=0; // radial contraction toward the axis (self-similar plume coordinates)
static inline void vel(const C*F,float x,float y,float z,float*o){C c;c.v=samp(F,x,y,z,0,0);o[0]=c.c.u-alpha*(x-nx*.5f);o[1]=c.c.v;o[2]=c.c.w-alpha*(z-nz*.5f);}
static void advect(float dt){
 #pragma omp parallel for schedule(static)
 for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){long i=AT(x,y,z);float o[3];float u=A[i].c.u-alpha*(x-nx*.5f),v=A[i].c.v,w=A[i].c.w-alpha*(z-nz*.5f);vel(A,x-.5f*dt*u,y-.5f*dt*v,z-.5f*dt*w,o);
  B[i].v=samp(A,x-dt*o[0],y-dt*o[1],z-dt*o[2],0,0);}
 #pragma omp parallel for schedule(static)
 for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){long i=AT(x,y,z);float o[3],p[3];float u=A[i].c.u-alpha*(x-nx*.5f),v=A[i].c.v,w=A[i].c.w-alpha*(z-nz*.5f);
  vel(A,x+.5f*dt*u,y+.5f*dt*v,z+.5f*dt*w,p);v8 back=samp(B,x+dt*p[0],y+dt*p[1],z+dt*p[2],0,0);
  vel(A,x-.5f*dt*u,y-.5f*dt*v,z-.5f*dt*w,o);v8 lo,hi;samp(A,x-dt*o[0],y-dt*o[1],z-dt*o[2],&lo,&hi);
  v8 r=B[i].v+.5f*(A[i].v-back);r=MN(MX(r,lo),hi);D[i].v=r;}
 C*t=A;A=D;D=t;}
static void confine(float eps,float dt){ // curl into B.{u,v,w}, |curl| into B.d
 #pragma omp parallel for schedule(static)
 for(int z=0;z<nz;z++){int zp=wrap(z+1,nz),zm=wrap(z-1,nz);for(int y=0;y<ny;y++){int yp=wrap(y+1,ny),ym=wrap(y-1,ny);for(int x=0;x<nx;x++){int xp=wrap(x+1,nx),xm=wrap(x-1,nx);
  float a=.5f*((A[AT(x,yp,z)].c.w-A[AT(x,ym,z)].c.w)-(A[AT(x,y,zp)].c.v-A[AT(x,y,zm)].c.v)),b=.5f*((A[AT(x,y,zp)].c.u-A[AT(x,y,zm)].c.u)-(A[AT(xp,y,z)].c.w-A[AT(xm,y,z)].c.w)),c=.5f*((A[AT(xp,y,z)].c.v-A[AT(xm,y,z)].c.v)-(A[AT(x,yp,z)].c.u-A[AT(x,ym,z)].c.u));
  C*q=&B[AT(x,y,z)];q->c.u=a;q->c.v=b;q->c.w=c;q->c.d=sqrtf(a*a+b*b+c*c);}}}
 #pragma omp parallel for schedule(static)
 for(int z=0;z<nz;z++){int zp=wrap(z+1,nz),zm=wrap(z-1,nz);for(int y=0;y<ny;y++){int yp=wrap(y+1,ny),ym=wrap(y-1,ny);for(int x=0;x<nx;x++){int xp=wrap(x+1,nx),xm=wrap(x-1,nx);
  float gx=B[AT(xp,y,z)].c.d-B[AT(xm,y,z)].c.d,gy=B[AT(x,yp,z)].c.d-B[AT(x,ym,z)].c.d,gz=B[AT(x,y,zp)].c.d-B[AT(x,y,zm)].c.d,l=1.f/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-5f);gx*=l;gy*=l;gz*=l;
  C*q=&B[AT(x,y,z)],*p=&A[AT(x,y,z)];p->c.u+=dt*eps*(gy*q->c.w-gz*q->c.v);p->c.v+=dt*eps*(gz*q->c.u-gx*q->c.w);p->c.w+=dt*eps*(gx*q->c.v-gy*q->c.u);}}}}
static float h3(int x,int y,int z,int s){unsigned h=x*374761393u+y*668265263u+z*2147483647u+s*1274126177u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffffff)/16777215.f;}
static float vn(float x,float y,float z,int px,int py,int pz,int s){int i=floorf(x),j=floorf(y),k=floorf(z);float a=x-i,b=y-j,c=z-k;a=a*a*(3-2*a);b=b*b*(3-2*b);c=c*c*(3-2*c);float r=0;for(int q=0;q<8;q++){int X=i+(q&1),Y=j+(q>>1&1),Z=k+(q>>2);X=((X%px)+px)%px;Y=((Y%py)+py)%py;Z=((Z%pz)+pz)%pz;r+=h3(X,Y,Z,s)*((q&1)?a:1-a)*((q>>1&1)?b:1-b)*((q>>2)?c:1-c);}return r;}
static float ss(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
static float maxv(void){float m=0;
 #pragma omp parallel for reduction(max:m)
 for(long i=0;i<N;i++){float s=A[i].c.u*A[i].c.u+A[i].c.v*A[i].c.v+A[i].c.w*A[i].c.w;if(s>m)m=s;}return sqrtf(m);}
static float VS=1;static double simT=0;
static void dump(const char*dir,int k){char f[512];snprintf(f,512,"%s/f%03d.bin",dir,k);FILE*o=fopen(f,"wb");unsigned char*b=malloc(N*5);
 #pragma omp parallel for
 for(long i=0;i<N;i++){float d=A[i].c.d,t=A[i].c.t;b[i*5]=(unsigned char)(255*(d<0?0:d>1?1:d)+.5f);b[i*5+1]=(unsigned char)(255*(t<0?0:t>1?1:t)+.5f);for(int c=0;c<3;c++){float v=((float*)&A[i])[c]*VS;v=v<-127?-127:v>127?127:v;b[i*5+2+c]=(unsigned char)(signed char)lrintf(v);}}
 fwrite(b,5,N,o);fclose(o);free(b);snprintf(f,512,"%s/meta.txt",dir);o=fopen(f,k?"a":"w");if(!k)fprintf(o,"%d %d %d\n",nx,ny,nz);fprintf(o,"%d %g %g\n",k,simT,VS);fclose(o);}
static void init(int a,int b,int c){nx=a;ny=b;nz=c;N=(long)nx*ny*nz;PX=mk(nx);PY=mk(ny);PZ=mk(nz);A=aligned_alloc(64,N*32);B=aligned_alloc(64,N*32);D=aligned_alloc(64,N*32);R1=aligned_alloc(64,N*4+64);I1=aligned_alloc(64,N*4+64);R2=aligned_alloc(64,N*4+64);I2=aligned_alloc(64,N*4+64);
 #pragma omp parallel for
 for(long i=0;i<N;i++){memset(&A[i],0,32);memset(&B[i],0,32);memset(&D[i],0,32);}}
static void fin(void){free(A);free(B);free(D);free(R1);free(I1);free(R2);free(I2);}
static void refine(int m){ // same physical state on an m times finer grid; velocities are in cells/time so they scale too
 int ox=nx,oy=ny,oz=nz;C*o=A;A=0;free(B);free(D);free(R1);free(I1);free(R2);free(I2);int n0=nx,n1=ny,n2=nz;C*n;long M=N*m*m*m;n=aligned_alloc(64,M*32);
 #pragma omp parallel for
 for(int z=0;z<oz*m;z++)for(int y=0;y<oy*m;y++)for(int x=0;x<ox*m;x++){C c;c.v=samp(o,(x+.5f)/m-.5f,(y+.5f)/m-.5f,(z+.5f)/m-.5f,0,0);c.c.u*=m;c.c.v*=m;c.c.w*=m;n[((long)z*oy*m+y)*ox*m+x]=c;}
 free(o);init(n0*m,n1*m,n2*m);free(A);A=n;}
#include "scenes.h"
int main(int c,char**v){if(c<8){puts("fluid mode nx ny nz spin record frames out [seed]");return 1;}
 init(atoi(v[2]),atoi(v[3]),atoi(v[4]));return run(v[1],atoi(v[5]),atoi(v[6]),atoi(v[7]),v[8],c>9?atoi(v[9]):1);}
