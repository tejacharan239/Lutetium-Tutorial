// Simple polygons (may be concave): vertices [x,z,wx,wz] (plan position, world position once known), edge i -> i+1 carries the road beside it.
// Math.hypot for two numbers, digit for digit what V8 computes (scaled, compensated sum), several times faster and without garbage. The map depends on
// the last digits: never replace it by a plain square root. (Checked against Math.hypot in selftest.mjs.)
export const hyp=(x,y)=>{x=Math.abs(x);y=Math.abs(y);const m=x>y?x:y;if(m===0)return 0;const a=x/m,b=y/m,s=a*a;return Math.sqrt(s+(b*b-(s-0-s)))*m};
export function area(p){let a=0;for(let i=0,n=p.length;i<n;i++){const q=p[(i+1)%n];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a/2}
export function centroid(p){let x=0,z=0,A=0;const o=p[0];for(let i=0,n=p.length;i<n;i++){const a=p[i],b=p[(i+1)%n],ax=a[0]-o[0],az=a[1]-o[1],bx=b[0]-o[0],bz=b[1]-o[1],k=ax*bz-bx*az;A+=k;x+=(ax+bx)*k;z+=(az+bz)*k}if(Math.abs(A)<1e-6)return[o[0],o[1]];return[x/(3*A)+o[0],z/(3*A)+o[1]]}
export function inside(p,x,z){let c=false;for(let i=0,n=p.length,j=n-1;i<n;j=i++){const a=p[i],b=p[j];if(a[1]>z!==b[1]>z&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
// distance from a point to the outline
export function edgeDist(p,x,z){let m=1e18;for(let i=0,n=p.length;i<n;i++){const a=p[i],b=p[(i+1)%n],ex=b[0]-a[0],ez=b[1]-a[1];let t=((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez||1);t=t<0?0:t>1?1:t;const dx=x-a[0]-ex*t,dz=z-a[1]-ez*t,d=dx*dx+dz*dz;if(d<m)m=d}return Math.sqrt(m)}
export const bbox=p=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const q of p){if(q[0]<a)a=q[0];if(q[0]>b)b=q[0];if(q[1]<c)c=q[1];if(q[1]>d)d=q[1]}return[a,b,c,d]};
// Cut by the line n.p = d. mk(a,b,t,edgeRoad) makes the vertex at fraction t of an edge. Returns [pieces below, pieces above].
export function cut(P,nx,nz,d,road,mk){const n=P.p.length,s=[];let lo=false,hi=false;for(const q of P.p){let v=q[0]*nx+q[1]*nz-d;if(Math.abs(v)<1e-5)v=1e-5;s.push(v);if(v<0)lo=true;else hi=true}
  if(!hi)return[[P],[]];if(!lo)return[[],[P]];
  const V=[],X=[];for(let i=0;i<n;i++){const j=(i+1)%n;V.push({q:P.p[i],e:P.e[i],s:s[i]<0?-1:1});if(s[i]<0!==s[j]<0){const t=s[i]/(s[i]-s[j]),q=mk(P.p[i],P.p[j],t,P.e[i]),v={q,e:P.e[i],s:0,k:q[1]*nx-q[0]*nz};X.push(v);V.push(v)}}
  const m=V.length;V.forEach((v,i)=>v.i=i);X.sort((a,b)=>a.k-b.k);for(let i=0;i+1<X.length;i+=2){X[i].o=X[i+1];X[i+1].o=X[i]}
  const out=[[],[]];for(const side of[-1,1]){const seen=new Set();for(const v0 of V){if(v0.s!==side||seen.has(v0))continue;const p=[],e=[];let v=v0,g=0;do{if(v.s===0){p.push(v.q);e.push(road);v=v.o;p.push(v.q);e.push(v.e);v=V[(v.i+1)%m]}else{seen.add(v);p.push(v.q);e.push(v.e);v=V[(v.i+1)%m]}}while(v!==v0&&g++<4*m);
      if(p.length>2)out[side<0?0:1].push(clean({p,e}))}}
  return[out[0].filter(Boolean),out[1].filter(Boolean)]}
function clean(P){const p=[],e=[];for(let i=0;i<P.p.length;i++){const a=P.p[i],b=P.p[(i+1)%P.p.length];if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-4)continue;p.push(a);e.push(P.e[i])}return p.length>2&&Math.abs(area(p))>.5?{p,e}:null}
// Remove a strip of half width h around the line: [pieces, strip pieces]
export function strip(L,nx,nz,d,h,road,mk){const lo=[],mid=[],hi=[];for(const P of L){const[a,b]=cut(P,nx,nz,d-h,road,mk);lo.push(...a);for(const Q of b){const[c,e]=cut(Q,nx,nz,d+h,road,mk);mid.push(...c);hi.push(...e)}}return[lo,mid,hi]}
// Ear clipping, returns index triples. Good enough for the few dozen vertices of a block.
export function ears(p){const n=p.length,I=[...Array(n).keys()],o=[],s=area(p)>0?1:-1;let g=0;const cr=(a,b,c)=>s*((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
  while(I.length>3&&g++<600){let best=-1,bv=-1;for(let k=0;k<I.length;k++){const a=p[I[(k+I.length-1)%I.length]],b=p[I[k]],c=p[I[(k+1)%I.length]],v=cr(a,b,c);if(v<=1e-9){if(v>-1e-9&&best<0){best=k;bv=0}continue}let ok=true;for(const j of I){const q=p[j];if(q===a||q===b||q===c)continue;if(cr(a,b,q)>=0&&cr(b,c,q)>=0&&cr(c,a,q)>=0){ok=false;break}}if(!ok)continue;const l=(a[0]-c[0])**2+(a[1]-c[1])**2,w=v/(l+1);if(w>bv){bv=w;best=k}if(n<7)break}
    if(best<0)best=0;const m=I.length;o.push([I[(best+m-1)%m],I[best],I[(best+1)%m]]);I.splice(best,1)}if(I.length===3)o.push([I[0],I[1],I[2]]);return o}
