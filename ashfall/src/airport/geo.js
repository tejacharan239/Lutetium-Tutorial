// Geometry builder: everything solid at the airport is written into a few big buffers.
// Per vertex: position, normal, colour (gamma 2 coded, alpha = baked occlusion), uv in metres, aM = (texture layer/16, roughness, metalness, emission).
import * as THREE from 'three';
// texture layers, see textures.js
export const L={SKIN:0,PANEL:1,RUST:2,CONC:3,CORR:4,GLASS:5,CLOTH:6,RUBBLE:7};
const ih=(x,y,z)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647-1274126177);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
export function noise3(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);let u=x-X,v=y-Y,w=z-Z;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
  const a=(ih(X,Y,Z)*(1-u)+ih(X+1,Y,Z)*u)*(1-v)+(ih(X,Y+1,Z)*(1-u)+ih(X+1,Y+1,Z)*u)*v,b=(ih(X,Y,Z+1)*(1-u)+ih(X+1,Y,Z+1)*u)*(1-v)+(ih(X,Y+1,Z+1)*(1-u)+ih(X+1,Y+1,Z+1)*u)*v;return a*(1-w)+b*w}
export const fbm3=(x,y,z)=>noise3(x,y,z)*.55+noise3(x*2.1+7,y*2.1,z*2.1)*.29+noise3(x*4.3,y*4.3+3,z*4.3)*.16;

export class Batch{
  constructor(n=3000){this.v=0;this.i=0;this.alloc(n,n*2);this.m=[1,0,0, 0,1,0, 0,0,1, 0,0,0];this.stack=[];this.c=[.5,.5,.5];this.ly=1;this.ro=.7;this.me=0;this.em=0;this.ao=1;this.q=1;this.bev=true}
  alloc(n,k){const g=(a,T,s,c)=>{const b=new T(s*c);if(a)b.set(a);return b};this.nv=n;this.ni=k;this.P=g(this.P,Float32Array,n,3);this.N=g(this.N,Int8Array,n,4);this.C=g(this.C,Uint8Array,n,4);this.U=g(this.U,Float32Array,n,2);this.A=g(this.A,Uint8Array,n,4);this.I=g(this.I,Uint32Array,k,1)}
  need(v,i){if(this.v+v>this.nv||this.i+i>this.ni)this.alloc(Math.max(this.nv*2,this.v+v),Math.max(this.ni*2,this.i+i))}
  push(){this.stack.push(this.m.slice());return this}
  pop(){this.m=this.stack.pop();return this}
  /** move, then rotate (yaw y, pitch x, roll z, order YXZ) and scale in the local frame */
  at(x,y,z,ry=0,rx=0,rz=0,s=1){const m=this.m,cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
    const r=[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz, -cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz, sy*cx,-sx,cy*cx];const o=new Array(12);
    for(let c=0;c<3;c++)for(let k=0;k<3;k++)o[c*3+k]=(m[k]*r[c*3]+m[3+k]*r[c*3+1]+m[6+k]*r[c*3+2])*s;
    for(let k=0;k<3;k++)o[9+k]=m[k]*x+m[3+k]*y+m[6+k]*z+m[9+k];this.m=o;return this}
  world(x,y,z){const m=this.m;return[m[0]*x+m[3]*y+m[6]*z+m[9],m[1]*x+m[4]*y+m[7]*z+m[10],m[2]*x+m[5]*y+m[8]*z+m[11]]}
  mat(ly,ro=.7,me=0,em=0){this.ly=ly;this.ro=ro;this.me=me;this.em=em;return this}
  col(r,g,b){const c=this.c;if(g===undefined){c[0]=c[1]=c[2]=r}else{c[0]=r;c[1]=g;c[2]=b}return this}
  hex(h,k=1){const f=x=>Math.pow(x/255,2.2)*k;return this.col(f(h>>16),f(h>>8&255),f(h&255))}
  vert(x,y,z,nx,ny,nz,u,v,ao=1,k=1){const m=this.m,i=this.v++,p=i*3,q=i*4;
    this.P[p]=m[0]*x+m[3]*y+m[6]*z+m[9];this.P[p+1]=m[1]*x+m[4]*y+m[7]*z+m[10];this.P[p+2]=m[2]*x+m[5]*y+m[8]*z+m[11];
    const a=m[0]*nx+m[3]*ny+m[6]*nz,b=m[1]*nx+m[4]*ny+m[7]*nz,c=m[2]*nx+m[5]*ny+m[8]*nz,l=127/(Math.sqrt(a*a+b*b+c*c)||1);
    this.N[q]=a*l;this.N[q+1]=b*l;this.N[q+2]=c*l;
    const C=this.c;this.C[q]=Math.min(255,Math.sqrt(C[0]*k)*255);this.C[q+1]=Math.min(255,Math.sqrt(C[1]*k)*255);this.C[q+2]=Math.min(255,Math.sqrt(C[2]*k)*255);this.C[q+3]=255*Math.max(0,Math.min(1,ao*this.ao));
    this.U[i*2]=u;this.U[i*2+1]=v;this.A[q]=this.ly*16;this.A[q+1]=this.ro*255;this.A[q+2]=this.me*255;this.A[q+3]=Math.min(255,this.em*255);return i}
  tri(a,b,c){this.I[this.i++]=a;this.I[this.i++]=b;this.I[this.i++]=c}
  quad(a,b,c,d,u0=0,v0=0){ // four corners counter-clockwise, flat, uv in metres
    this.need(4,6);const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,U=Math.hypot(ux,uy,uz),V=Math.hypot(vx,vy,vz);
    const A=this.vert(a[0],a[1],a[2],nx,ny,nz,u0,v0),B=this.vert(b[0],b[1],b[2],nx,ny,nz,u0+U,v0),C=this.vert(c[0],c[1],c[2],nx,ny,nz,u0+U,v0+V),D=this.vert(d[0],d[1],d[2],nx,ny,nz,u0,v0+V);this.tri(A,B,C);this.tri(A,C,D)}
  /** box centred at x,z with its underside at y (or centred when o.c), softened edges when o.b */
  box(x,y,z,w,h,d,o){const b=o?.b||0;if(!o?.c)y+=h/2;w/=2;h/=2;d/=2;if(o?.ry||o?.rx||o?.rz){this.push().at(x,y,z,o.ry||0,o.rx||0,o.rz||0);this._box(0,0,0,w,h,d,b);return this.pop()}this._box(x,y,z,w,h,d,b);return this}
  _box(x,y,z,w,h,d,b){if(!this.bev)b=0;this.need(24,b?132:36);const s=this.v,ou=(x+z)%7,F=[[0,1,2],[1,2,0],[2,0,1]],H=[w,h,d],O=[x,y,z],id=(ax,sg,su,sv)=>s+ax*8+(sg>0?4:0)+(su>0?2:0)+(sv>0?1:0);
    for(let ax=0;ax<3;ax++){const[,ui,vi]=F[ax];for(const sg of[-1,1])for(const su of[-1,1])for(const sv of[-1,1]){const p=[0,0,0],n=[0,0,0];n[ax]=sg;p[ax]=O[ax]+sg*H[ax];p[ui]=O[ui]+su*(H[ui]-b);p[vi]=O[vi]+sv*(H[vi]-b);
      const uu=ax===1?p[0]:ax===0?p[2]:p[0],vv=ax===1?p[2]:p[1];this.vert(p[0],p[1],p[2],n[0],n[1],n[2],uu+ou,vv)}
      for(const sg of[-1,1]){const a=id(ax,sg,-1,-1),B=id(ax,sg,1,-1),c=id(ax,sg,1,1),D=id(ax,sg,-1,1);if(sg>0){this.tri(a,B,c);this.tri(a,c,D)}else{this.tri(a,c,B);this.tri(a,D,c)}}}
    if(b){ // edge strips between face ax (its +-u side) and face ui
      for(let ax=0;ax<3;ax++){const ui=(ax+1)%3;for(const sg of[-1,1])for(const su of[-1,1]){ // face ax: coords (ui,vi); face ui: coords (vi,ax)
        const a=id(ax,sg,su,-1),B=id(ax,sg,su,1),c=id(ui,su,1,sg),D=id(ui,su,-1,sg);if(sg*su>0){this.tri(a,D,c);this.tri(a,c,B)}else{this.tri(a,c,D);this.tri(a,B,c)}}}
      for(const X of[-1,1])for(const Y of[-1,1])for(const Z of[-1,1]){const a=id(0,X,Y,Z),B=id(1,Y,Z,X),c=id(2,Z,X,Y);if(X*Y*Z>0)this.tri(a,B,c);else this.tri(a,c,B)}}}
  /** cylinder along +y from y to y+h. o: {n sides, cap bits 1 bottom 2 top, a0,a1 arc} */
  cyl(x,y,z,r0,r1,h,o){const n=Math.max(5,Math.round((o?.n||10)*this.q)),cap=o?.cap??3,a0=o?.a0||0,a1=o?.a1??Math.PI*2;this.need((n+1)*4+2,n*12);const s=this.v,sl=(r0-r1)/(h||1);
    for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n,c=Math.cos(a),q=Math.sin(a),u=(a-a0)*Math.max(r0,r1);this.vert(x+c*r0,y,z+q*r0,c,sl,q,u,0);this.vert(x+c*r1,y+h,z+q*r1,c,sl,q,u,h)}
    for(let i=0;i<n;i++){const k=s+i*2;this.tri(k,k+1,k+3);this.tri(k,k+3,k+2)}
    for(const t of[0,1])if(cap&(t+1)){const r=t?r1:r0,Y=t?y+h:y,ny=t?1:-1,c=this.vert(x,Y,z,0,ny,0,0,0);for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;this.vert(x+Math.cos(a)*r,Y,z+Math.sin(a)*r,0,ny,0,Math.cos(a)*r,Math.sin(a)*r);if(i){const k=c+i;if(t)this.tri(c,k+1,k);else this.tri(c,k,k+1)}}}
    return this}
  /** beam or pipe between two points; w,h section, round when o.n */
  beam(a,b,w,h=w,o){if(!o&&w<.25&&h<.25)return this.strut(a,b,w,h);const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz);if(l<1e-4)return this;const ry=Math.atan2(dx,dz),rx=-Math.asin(Math.max(-1,Math.min(1,dy/l)));
    this.push().at(a[0],a[1],a[2],ry,rx,o?.r||0);if(o?.n){this.at(0,0,0,0,Math.PI/2);this.cyl(0,0,0,w,o.w1??w,l,{n:o.n,cap:o.cap??0})}else this.box(0,-h/2,l/2,w,h,l,o);return this.pop()}
  /** thin member: three-sided, open, 6 triangles */
  strut(a,b,w,h){let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];const l=Math.hypot(dx,dy,dz);if(l<1e-4)return this;dx/=l;dy/=l;dz/=l;let sx=-dz,sz=dx,q=Math.hypot(sx,sz);if(q<.05){sx=1;sz=0;q=1}sx/=q;sz/=q;const ux=-sz*dy,uy=sz*dx-sx*dz,uz=sx*dy;this.need(6,18);const v=this.v,up=uy<0?-1:1;w*=.62;h*=.62;
    for(let k=0;k<3;k++){const c=[-1,1,0][k],e=[-.55,-.55,1][k]*up,nx=sx*c+ux*e,ny=uy*e,nz=sz*c+uz*e;for(const p of[a,b])this.vert(p[0]+sx*c*w+ux*e*h,p[1]+uy*e*h,p[2]+sz*c*w+uz*e*h,nx,ny,nz,p===b?l:0,k*w*2)}
    for(let k=0;k<3;k++){const i=v+k*2,j=v+(k+1)%3*2;this.tri(i,i+1,j+1);this.tri(i,j+1,j)}return this}
  path(pts,r,n=5){for(let i=1;i<pts.length;i++)this.beam(pts[i-1],pts[i],r,r,{n,cap:0});return this}
  /** parametric sheet. f(i,j,u,v)->[x,y,z,(uvU,uvV,ao,shade)] ; skip(i,j) leaves a cell out; normals from the surface (smooth) */
  sheet(nu,nv,f,skip,flip,closeV){const s=this.v,W=nv+1;this.need((nu+1)*W,nu*nv*6);const pts=new Array((nu+1)*W);
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++)pts[i*W+j]=f(i,j,i/nu,j/nv);
    const at=(i,j)=>pts[Math.max(0,Math.min(nu,i))*W+(closeV?(j+nv)%nv:Math.max(0,Math.min(nv,j)))];
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const p=pts[i*W+j],a=at(i-1,j),b=at(i+1,j),c=at(i,j-1),d=at(i,j+1);let ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-c[0],vy=d[1]-c[1],vz=d[2]-c[2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;if(flip){nx=-nx;ny=-ny;nz=-nz}
      if(nx*nx+ny*ny+nz*nz<1e-12)ny=1;this.vert(p[0],p[1],p[2],nx,ny,nz,p[3]??i,p[4]??j,p[5]??1,p[6]??1)}
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){if(skip&&skip(i,j))continue;const a=s+i*W+j,b=a+W;if(flip){this.tri(a,a+1,b+1);this.tri(a,b+1,b)}else{this.tri(a,b,b+1);this.tri(a,b+1,a+1)}}return this}
  /** jagged lump: rubble, clods, chunks */
  rock(x,y,z,sx,sy,sz,sd,n=6){const k=sd*13.7;this.need((n+1)*4,n*18);const s=this.v,rg=[[-.5,.55],[.05,1],[.62,.72]];const cy=Math.cos(k),sy2=Math.sin(k);
    for(const[h,r]of rg)for(let i=0;i<=n;i++){const a=i%n/n*6.2832,q=r*(.72+.5*ih(i%n,h*9|0,sd*77|0)),X=Math.cos(a)*q*sx,Z=Math.sin(a)*q*sz,Y=(h+(ih(i%n,h*5+3|0,sd*31|0)-.5)*.35)*sy;this.vert(x+X*cy-Z*sy2,y+Y,z+X*sy2+Z*cy,X*cy-Z*sy2,Y*1.4+sy*.15,X*sy2+Z*cy,i*sx*.8,h*sy)}
    for(let r=0;r<2;r++)for(let i=0;i<n;i++){const a=s+r*(n+1)+i,b=a+n+1;this.tri(a,b,b+1);this.tri(a,b+1,a+1)}
    for(let i=1;i<n-1;i++)this.tri(s+2*(n+1),s+2*(n+1)+i+1,s+2*(n+1)+i);return this}
  mark(){return{v:this.v,i:this.i}}
  /** move every vertex written since mark by f(x,y,z)->[x,y,z] in the buffer's own frame, then rebuild those normals */
  warp(mk,f,normals=true){const P=this.P;for(let v=mk.v;v<this.v;v++){const q=f(P[v*3],P[v*3+1],P[v*3+2]);P[v*3]=q[0];P[v*3+1]=q[1];P[v*3+2]=q[2]}if(normals)this.renormal(mk);return this}
  renormal(mk){const P=this.P,I=this.I,n=new Float32Array((this.v-mk.v)*3);for(let i=mk.i;i<this.i;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3,ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;for(const k of[a,b,c]){const o=k-mk.v*3;n[o]+=x;n[o+1]+=y;n[o+2]+=z}}
    for(let v=mk.v;v<this.v;v++){const o=(v-mk.v)*3,l=Math.hypot(n[o],n[o+1],n[o+2]);if(l>0){const k=127/l,q=v*4;this.N[q]=n[o]*k;this.N[q+1]=n[o+1]*k;this.N[q+2]=n[o+2]*k}}}
  /** tint since mark: f(x,y,z,k)->[shade, occlusion] or [shade,ao,r,g,b,mix] */
  shade(mk,f){const P=this.P,C=this.C,A=this.A;for(let v=mk.v;v<this.v;v++){const r=f(P[v*3],P[v*3+1],P[v*3+2]);if(!r)continue;const q=v*4,s=Math.sqrt(r[0]);if(r[5]>0){for(let k=0;k<3;k++){const l=(C[q+k]/255)**2;C[q+k]=255*Math.sqrt(Math.min(1,(l+(r[2+k]-l)*r[5])*r[0]))}A[q+1]=A[q+1]+(225-A[q+1])*r[5];if(r[5]>.5&&(A[q]===L.PANEL*16))A[q]=L.RUST*16}else for(let k=0;k<3;k++)C[q+k]=Math.min(255,C[q+k]*s);C[q+3]*=r[1]}return this}
  geometry(){const g=new THREE.BufferGeometry(),n=this.v,a=(T,s,norm)=>new THREE.BufferAttribute(T.slice(0,n*s),s,norm);g.setAttribute('position',a(this.P,3));g.setAttribute('normal',a(this.N,4,true));g.setAttribute('aC',a(this.C,4,true));g.setAttribute('uv',a(this.U,2));g.setAttribute('aM',a(this.A,4,true));
    g.setIndex(new THREE.BufferAttribute(n<65536?new Uint16Array(this.I.subarray(0,this.i)):this.I.slice(0,this.i),1));g.computeBoundingSphere();return g}
}
