// Lights a dumped volume from six directions and flattens it into images.
// usage: render dir first count xfade W H view sigma out     view 0: along z, 1: along x
// out: count * 10 planes of W*H float32: alpha, light from right,left,top,bottom,front(camera side),back, temperature, motion x,y (widths per time unit)
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
static int nx,ny,nz;static long N;
#define AT(x,y,z) ((long)(z)*ny+(y))*nx+(x)
static void load(const char*d,int k,float**f,float w){char s[512];snprintf(s,512,"%s/f%03d.bin",d,k);FILE*o=fopen(s,"rb");if(!o){perror(s);exit(1);}unsigned char*b=malloc(N*5);if(fread(b,5,N,o)!=(size_t)N)exit(2);fclose(o);
 #pragma omp parallel for
 for(long i=0;i<N;i++){f[0][i]+=w*b[i*5]/255.f;f[1][i]+=w*b[i*5+1]/255.f;for(int c=0;c<3;c++)f[2+c][i]+=w*(signed char)b[i*5+2+c];}
 free(b);}
static int periodicY=1;
static inline float tri(const float*f,float x,float y,float z){int i=floorf(x),j=floorf(y),k=floorf(z);float a=x-i,b=y-j,c=z-k;if(i<0||k<0||i>nx-2||k>nz-2)return 0;int j2=j+1;if(periodicY){j=((j%ny)+ny)%ny;j2=((j2%ny)+ny)%ny;}else if(j<0||j>ny-2)return 0;
 const float*p=f+AT(i,j,k),*q=f+AT(i,j2,k),*r=f+AT(i,j,k+1),*s=f+AT(i,j2,k+1);float u=p[0]+(p[1]-p[0])*a,v=q[0]+(q[1]-q[0])*a,w=r[0]+(r[1]-r[0])*a,t=s[0]+(s[1]-s[0])*a;u+=(v-u)*b;w+=(t-w)*b;return u+(w-u)*c;}
static inline float ms(float od){return .70f*expf(-od)+.21f*expf(-od*.28f)+.09f*expf(-od*.07f);}
int main(int c,char**v){if(c<10){puts("render dir first count xfade W H view sigma out");return 1;}
 char s[512];snprintf(s,512,"%s/meta.txt",v[1]);FILE*m=fopen(s,"r");float vs=1;{int k;float t;if(fscanf(m,"%d %d %d %d %f %f",&nx,&ny,&nz,&k,&t,&vs)!=6)return 1;}fclose(m);N=(long)nx*ny*nz;
 int first=atoi(v[2]),cnt=atoi(v[3]),xf=atoi(v[4]),W=atoi(v[5]),H=atoi(v[6]),view=atoi(v[7]);float sig=atof(v[8])/nx;periodicY=!getenv("OPENY");
 float*f[5];for(int i=0;i<5;i++)f[i]=malloc(N*4);float*L[6];for(int i=0;i<6;i++)L[i]=malloc(N*4);float*I=malloc(4L*W*H*10);FILE*o=fopen(v[9],"wb");
 float nrm=1.f/(vs*nx);
 for(int fr=0;fr<cnt;fr++){for(int i=0;i<5;i++)memset(f[i],0,N*4);
  if(fr<xf){float w=(fr+.5f)/xf;w=w*w*(3-2*w);load(v[1],first+fr,f,w);load(v[1],first+cnt+fr,f,1-w);}else load(v[1],first+fr,f,1);
  float*R=f[0];
  // light directions in volume axes: +x -x +y -y +z -z. each: a sharp axis ray plus four tilted ones for a softer sun and sky
  #pragma omp parallel for schedule(dynamic,4)
  for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){long i=AT(x,y,z);if(R[i]<.003f){int any=0;for(int d=0;d<6;d++)L[d][i]=.5f;(void)any;}
   if(R[i]<.003f)continue;
   for(int d=0;d<6;d++){int ax=d>>1;float sg=d&1?-1:1;float sum=0;for(int r=0;r<5;r++){float D[3]={0,0,0};D[ax]=sg;if(r){float a=(r-1)*1.5708f+.6f;D[(ax+1)%3]=.42f*cosf(a);D[(ax+2)%3]=.42f*sinf(a);}
     float od=0,t=.6f,st=1.1f;for(int k=0;k<22;k++){float q=tri(R,x+D[0]*(t+st*.5f),y+D[1]*(t+st*.5f),z+D[2]*(t+st*.5f));od+=q*st;t+=st;st*=1.16f;if(od*sig>9)break;if(t>nx*.75f)break;}
     sum+=ms(od*sig)*(r?.15f:.4f);}
    L[d][i]=sum;}}
  // march: view 0 looks along -z (camera at +z), right = +x. view 1 looks along -x (camera at +x), right = -z
  #pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){float px=(i+.5f)/W,py=1-(j+.5f)/H;float acc[10]={0};float T=1,ws=0,tw=0;int n=nx*3/2;float st=(float)nx/n;
   for(int k=0;k<n&&T>.004f;k++){float q=nx-.5f-(k+.5f)*st,x,y=py*ny-.5f,z;if(view==0){x=px*nx-.5f;z=q;}else{x=q;z=(1-px)*nz-.5f;}
    float d=tri(R,x,y,z);if(d<.002f)continue;float a=1-expf(-d*sig*st),w=T*a;T*=1-a;ws+=w;
    int mp[6];if(view==0){mp[0]=0;mp[1]=1;mp[4]=4;mp[5]=5;}else{mp[0]=5;mp[1]=4;mp[4]=0;mp[5]=1;}mp[2]=2;mp[3]=3;
    for(int g=0;g<6;g++)acc[1+g]+=w*tri(L[mp[g]],x,y,z);
    float te=tri(f[1],x,y,z);acc[7]+=w*te;tw+=w;
    acc[8]+=w*(view==0?tri(f[2],x,y,z):-tri(f[4],x,y,z))*nrm;acc[9]+=w*tri(f[3],x,y,z)*nrm;}
   acc[0]=1-T;float iv=1/(ws+1e-5f);for(int g=1;g<10;g++)acc[g]*=iv;long p=(long)j*W+i;for(int g=0;g<10;g++)I[(long)g*W*H+p]=acc[g];}
  fwrite(I,4,10L*W*H,o);fprintf(stderr,"lit %d/%d\n",fr+1,cnt);}
 fclose(o);return 0;}
