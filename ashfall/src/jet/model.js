// The aircraft: an original twin-engine, twin-tail fighter. Lofted from section curves, ~18 m long, 13 m span.
import * as THREE from 'three';
import {cluster,cascadeOf,parts} from '../world/lod.js';
import {Builder,curve,resample,lerp,clamp,smooth} from './geo.js';
import {bakeSkin,uvTop,uvBot,uvSide,uvTail} from './paint.js';
const PI=Math.PI,sin=Math.sin,cos=Math.cos,rad=PI/180;

// ---------------------------------------------------------------- section curves along z (nose -9.2, tail +8.6)
const cW=curve([[-9.2,.0],[-9.1,.075],[-8.8,.185],[-8.2,.345],[-7.4,.52],[-6.5,.68],[-5.5,.86],[-4.5,1.12],[-3.6,1.45],[-2.6,1.80],[-1.6,2.06],[-.5,2.2],[4,2.2],[5.5,2.12],[6.9,1.95]]);
const cY=curve([[-9.2,-.24],[-7.5,-.09],[-5.5,.05],[-3,.15],[0,.18],[7,.18]]);
const cCw=curve([[-9.2,0],[-9.1,.07],[-8.8,.175],[-8.2,.325],[-7.4,.485],[-6.5,.62],[-5.5,.71],[-4.5,.75],[-3,.74],[0,.64],[3,.52],[5,.42],[6.9,.30]]);
const cCt=curve([[-9.2,0],[-9.1,.055],[-8.8,.14],[-8.2,.25],[-7.4,.36],[-6.8,.41],[-6,.42],[-3.5,.44],[-2.95,.56],[-2.3,.70],[-1.2,.70],[0,.64],[3,.47],[5.5,.33],[6.9,.14]]);
const cCb=curve([[-9.2,0],[-9.1,.065],[-8.8,.165],[-8.2,.31],[-7.4,.48],[-6.5,.66],[-5.5,.81],[-4.5,.93],[-3,1.05],[0,1.10],[3,1.0],[5.5,.6],[6.9,.25]]);
const cFt=curve([[-9.2,0],[-7,.05],[-4.5,.11],[-2,.17],[1,.22],[4,.2],[6.9,.06]]);
const cFb=curve([[-9.2,0],[-7,.04],[-4,.08],[0,.13],[5,.12],[6.9,.05]]);
// engine nacelle
const nX=curve([[-3,1.30],[0,1.28],[3,1.12],[5,.97],[6.9,.92]]),nY=curve([[-3,-.42],[0,-.44],[3,-.34],[5,-.17],[6.9,-.08]]);
const nA=curve([[-3,.50],[0,.62],[3,.70],[5,.71],[6.9,.665]]),nB=curve([[-3,.545],[0,.655],[3,.71],[5,.70],[6.9,.665]]),nN=curve([[-3,7],[0,5],[3,3],[5,2.2],[6.9,2]]);
const smax=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.max(a,b)+h*h*k*.25};
export const bodyTop=(x,z)=>{const W=cW(z),q=clamp(x/Math.max(W,1e-4)),cw=cCw(z),e=1-q*q,f=cFt(z)*e+smooth(1.2,4.6,z)*.30*Math.exp(-(((x-1.04)/.44)**2))*(1-q**6);
  const c=x<cw?cCt(z)*Math.pow(1-Math.pow(x/cw,2.15),.5):-(x-cw)*5;return cY(z)+(z<-8.9?Math.max(f,c):smax(f,c,Math.min(.22,.04+cw*.3)))};
export const bodyBot=(x,z)=>{const W=cW(z),q=clamp(x/Math.max(W,1e-4)),cw=cCw(z),f=cFb(z)*(1-q*q),c=x<cw?cCb(z)*Math.pow(1-Math.pow(x/cw,2.5),.5):-(x-cw)*5;return cY(z)-(z<-8.9?Math.max(f,c):smax(f,c,Math.min(.2,.03+cw*.25)))};

// ---------------------------------------------------------------- planforms
export const WING={x0:1.9,x1:6.36,LE:x=>-1.25+(x-1.9)*.87,TE:x=>4.9-(x-1.9)*.215,y:x=>.18-(x-1.9)*.036};
export const STAB={x0:1.86,x1:4.95,LE:x=>5.72+(x-1.86)*.80,TE:x=>8.72+(x-1.86)*.10,y:x=>-.02-(x-1.86)*.03};
// vertical tail in its own frame: x = height, z = chord from the root leading edge
const TAIL={x0:0,x1:3.02,LE:h=>h*.62,TE:h=>3.32-h*.03,y:()=>0,cant:27*rad,bx:1.62,by:.14,bz:3.95};
const thick=c=>5*(.2969*Math.sqrt(c)-.126*c-.3516*c*c+.2843*c*c*c-.1015*c**4); // NACA 4-digit, 1.0 = full thickness at 30 %
export const NOZ={x:.92,y:-.08,z:8.42};

/** K scales the tessellation: 1 desktop, ~.55 phones. */
export function buildGeometry(K=1){
  const paint=new Builder('uv',K),det=new Builder('detail',K),glass=new Builder('detail',K),hood=new Builder('detail',K),G={},R=(x,m=2)=>Math.max(m,Math.round(x*K)),cnt=R;
  const bones=[{name:'body',parent:-1,at:[0,0,0]}],bone=(name,at,parent=0,axis=null)=>bones.push({name,at,parent,axis})-1;
  const both=f=>{f(false);f(true)};
  // ---------------- blended body
  {const zs=[];const n1=R(14),n2=R(92),n=R(34);for(let i=0;i<=n1;i++)zs.push(-9.2+1.6*(i/n1)**1.8);for(let i=1;i<=n2;i++)zs.push(-7.6+14.5*i/n2);
    const row=(f,z,x0,x1,n)=>{const p=[];for(let i=0;i<=120;i++){const x=lerp(x0,x1,sin(i/120*PI/2));p.push([x,f(x,z)])}return resample(p,n+1)},W=z=>Math.max(cW(z),.0005);
    const top=zs.map(z=>{const p=row(bodyTop,z,0,W(z),n);p[n][1]=cY(z);return p});
    // underside: belly, side wall and chine underside are mapped from different views, split at fixed columns
    const A=R(14),B=R(12),C=R(8),bot=zs.map(z=>{const w=W(z),a=Math.min(cCw(z)*.74,w*.7),b=Math.min(cCw(z)*1.10,w*.9),p=[...row(bodyBot,z,0,a,A),...row(bodyBot,z,a,b,B),...row(bodyBot,z,b,w,C)];p[p.length-1][1]=cY(z);return p}),s1=A,s2=A+B+1;
    both(mirror=>{const out=i=>{const z=zs[Math.floor(i)];return[0,cY(z),z]};paint.grid(zs.length-1,n,(i,j)=>[top[i][j][0],top[i][j][1],zs[i]],{mirror,out,uv:uvTop});
      paint.grid(zs.length-1,A+B+C+2,(i,j)=>[bot[i][j][0],bot[i][j][1],zs[i]],{mirror,out,seamV:[s1,s2],uv:(p,m,i,j)=>j>s1&&j<=s2?uvSide(p):uvBot(p)})});
    // closing plate, hidden between the engines
    both(mirror=>paint.grid(1,12,(i,j)=>{const x=cW(6.9)*j/12;return[x,i?bodyTop(x,6.9):bodyBot(x,6.9),6.9]},{mirror,out:[.5,.1,6],uv:uvTop}))}
  // tail stinger between the nozzles, and the booms that carry the tails
  both(mirror=>{const R=curve([[5.6,.0],[6.2,.20],[7.2,.18],[8.1,.10],[8.55,.0]]);const a1=cnt(18),a2=cnt(10);paint.grid(a1,a2,(i,j)=>{const z=5.6+2.95*i/a1,a=PI*j/a2,r=R(z);return[sin(a)*r*.9,.10+cos(a)*r*(cos(a)>0?.8:1.4),z]},{mirror,out:i=>[0,.1,5.6+2.95*i/a1],uv:p=>uvTop(p)});
    const B=curve([[3.4,0],[4.6,.17],[6.2,.255],[7.6,.21],[8.4,.12],[8.8,0]]);const b1=cnt(26),b2=cnt(18);paint.grid(b1,b2,(i,j)=>{const z=3.4+5.4*i/b1,a=2*PI*j/b2,r=B(z);return[1.70+sin(a)*r,.10+cos(a)*r*.92,z]},{mirror,wrapV:true,out:i=>[1.7,.1,3.4+5.4*i/b1],uv:(p,m)=>m[1]>0?uvTop([p[0]+.0,0,Math.min(p[2],8.7)]):uvBot(p)})});
  // ---------------- nacelles with ducts
  let sec;
  sec=(z,a,inset)=>{const n=nN(z),c=cos(a),s=sin(a),k=Math.pow(Math.pow(Math.abs(c),n)+Math.pow(Math.abs(s),n),-1/n),A=nA(z)-inset,B=nB(z)-inset,yy=k*s*B,sl=.15*smooth(1.5,-3,z);return[nX(z)+k*c*A+sl*(yy/B),nY(z)+yy]};
  const lipZ=a=>{const p=sec(-3,a,0);return -2.95+(.12-p[1])*.72+(p[0]-1.3)*.18};
  {const N=R(52),angs=[];for(let j=0;j<=N;j++)angs.push(j/N*2*PI);
    const zt=(t,a)=>{const z0=lipZ(a)+.045;return z0+(6.92-z0)*t},ctr=t=>{const z=-2.4+9*t;return[nX(z),nY(z),z]};
    both(mirror=>{const NU=R(54),te=i=>{const t=i/NU;return t*(.55+.45*t)};
      paint.grid(NU,N,(i,j)=>{const z=zt(te(i),angs[j]);const p=sec(z,angs[j],0);return[p[0],p[1],z]},{mirror,wrapV:true,out:i=>ctr(te(i)),uv:(p,m)=>Math.abs(m[0])>.70?uvSide(p):m[1]>0?uvTop(p):uvBot(p)});
      // rounded lip, bare light metal, then the duct going dark towards the fan
      const nl=R(8,4),nd=R(20);det.grid(nl,N,(i,j)=>{const b=i/nl*PI,r=.045,z=lipZ(angs[j])+.045-sin(b)*r*1.5,p=sec(z,angs[j],r-cos(b)*r);return[p[0],p[1],z]},{mirror,wrapV:true,out:(i,j)=>{const a=2*PI*j/N,p=sec(lipZ(a),a,.045);return[p[0],p[1],lipZ(a)+.05]},mat:i=>({c:i<nl*.38?[.17,.185,.195]:[.36,.38,.39],r:.42,m:.25})});
      det.grid(nd,N,(i,j)=>{const t=i/nd,z0=lipZ(angs[j])+.045,z=z0+(1.2-z0)*t,p=sec(z,angs[j],.09+.05*t),q=[nX(1.2)+cos(angs[j])*.56,nY(1.2)+sin(angs[j])*.56],k=smooth(.25,1,t);return[lerp(p[0],q[0],k),lerp(p[1],q[1],k),z]},{mirror,wrapV:true,inward:true,out:i=>{const z=-2.4+3.6*i/nd;return[nX(z),nY(z),z]},mat:i=>{const k=Math.exp(-i/nd*3.4);return{c:[.42*k+.012,.43*k+.012,.43*k+.012],r:.55,m:0}}});
      // fan: blades as shallow twisted plates around a spinner
      const fx=nX(1.2),fy=nY(1.2);det.grid(1,48,(i,j)=>[fx+cos(j/48*2*PI)*(i?.57:.0),fy+sin(j/48*2*PI)*(i?.57:0),1.2],{mirror,out:[fx,fy,2],mat:{c:[.006,.006,.007],r:.7,m:0}});
      const bl=K<.8?14:22;for(let b=0;b<bl;b++){const a0=b/bl*2*PI;det.grid(1,1,(i,j)=>{const r=.17+.39*i,a=a0+(j-.5)*.22+i*.10;return[fx+cos(a)*r,fy+sin(a)*r,1.17-.07*(j?1:-.3)]},{mirror,out:[fx,fy,2],mat:i=>({c:[.05,.05,.053],r:.35,m:.8})})}
      det.lathe([[.86,0],[.90,.05],[1.0,.12],[1.18,.18]],20,{mirror,x:fx,y:fy,mat:{c:[.05,.05,.05],r:.4,m:.6}});
    })}
  // ---------------- lifting surfaces
  /** Closed piece of a wing: span fractions s0..s1, chord fractions c0..c1. */
  const piece=(B,S,tc,s0,s1,c0,c1,o)=>{const{mirror,matrix,uvU,uvL,te=.006}=o,nc=R(o.nc||10,3),ns=R(o.ns||6,1),X=s=>lerp(S.x0,S.x1,s),Y=(c,s)=>{const x=X(s),ch=S.TE(x)-S.LE(x);return Math.max(te,thick(clamp(c))*tc(s)*ch*.5+te*.3)};
    const C=i=>{const t=i/nc;return c0===0?c0+(c1-c0)*t*t:lerp(c0,c1,t)},P=(c,s,sg)=>{const x=X(s),a=S.LE(x),b=S.TE(x);return[x,S.y(x)+sg*(c<=0?0:Y(c,s)),a+(b-a)*c]};
    const mid=[X((s0+s1)/2),S.y(X((s0+s1)/2)),0];mid[2]=lerp(S.LE(mid[0]),S.TE(mid[0]),(c0+c1)/2);const O={mirror,matrix,out:mid},sp=j=>lerp(s0,s1,j/ns);
    B.grid(nc,ns,(i,j)=>P(C(i),sp(j),1),{...O,uv:uvU});B.grid(nc,ns,(i,j)=>P(C(i),sp(j),-1),{...O,uv:uvL});
    if(c0>0)B.grid(1,ns,(i,j)=>P(c0,sp(j),i?1:-1),{...O,uv:uvU});B.grid(1,ns,(i,j)=>P(c1,sp(j),i?1:-1),{...O,uv:uvU});
    for(const s of[s0,s1])B.grid(nc,1,(i,j)=>P(C(i),s,j?1:-1),{...O,uv:uvU});
    const h=(s)=>{const p=P(c0>.5?c0:c1,s,0),q=new THREE.Vector3(...p);if(matrix)q.applyMatrix4(matrix);if(mirror)q.x*=-1;return q};return{a:h(s0),b:h(s1)}};
  const wt=s=>lerp(.050,.040,s);
  // control surfaces: bones on the hinge line, all in one skinned mesh
  const movable=(name,side,S,tc,s0,s1,c0,c1,o)=>{const k=paint.bone=bone(name+(side>0?'R':'L'),[0,0,0]),h=piece(paint,S,tc,s0,s1,c0,c1,{...o,mirror:side<0});paint.bone=0;const o3=h.a.clone().add(h.b).multiplyScalar(.5),ax=h.b.clone().sub(h.a).normalize();if(side<0)ax.negate();bones[k].at=o3.toArray();bones[k].axis=ax};
  const wuv={uvU:uvTop,uvL:uvBot};
  both(mirror=>{const side=mirror?-1:1;
    piece(paint,WING,wt,0,1,.125,.737,{mirror,...wuv,nc:14,ns:14});piece(paint,WING,wt,.962,1,0,1,{mirror,...wuv,nc:14,ns:1});piece(paint,WING,wt,.553,.562,.73,1,{mirror,...wuv,nc:3,ns:1});
    movable('lef',side,WING,wt,0,.96,0,.121,{...wuv,nc:8,ns:12});
    movable('flap',side,WING,wt,.0,.551,.741,1,{...wuv,nc:6,ns:8});movable('ail',side,WING,wt,.564,.960,.741,1,{...wuv,nc:6,ns:8});
    // stabilator pivots about a spanwise axis near 55 % of the root chord
    paint.bone=bone('stab'+(side>0?'R':'L'),[side*1.86,-.02,7.35],0,new THREE.Vector3(1,0,0));piece(paint,STAB,()=>.042,0,1,0,1,{mirror,...wuv,nc:18,ns:10});paint.bone=0;
    // canted fin and rudder
    const M=new THREE.Matrix4().makeRotationZ(PI/2-TAIL.cant).setPosition(TAIL.bx,TAIL.by,TAIL.bz),inv=M.clone().invert(),q=new THREE.Vector3();
    const tuv=tile=>p=>{q.set(Math.abs(p[0]),p[1],p[2]).applyMatrix4(inv);return uvTail(tile,q.z,clamp(q.x,0,3.05))};
    const T={uvU:tuv(2),uvL:tuv(mirror?1:0)},tt=s=>lerp(.050,.042,s);
    piece(paint,TAIL,tt,0,1,0,.705,{mirror,matrix:M,...T,nc:16,ns:10});piece(paint,TAIL,tt,.899,1,.70,1,{mirror,matrix:M,...T,nc:5,ns:2});
    movable('rudder',side,TAIL,tt,.008,.898,.710,1,{matrix:M,...T,nc:6,ns:8});
    // fin tip pod
    const tip=new THREE.Vector3(3.02,0,2.6).applyMatrix4(M);det.lathe([[-.72,0],[-.66,.022],[-.5,.036],[.66,.036],[.80,.02],[.82,0]],10,{mirror,x:tip.x,y:tip.y,matrix:new THREE.Matrix4().makeTranslation(0,0,tip.z),mat:{c:[.13,.145,.155],r:.5,m:.2}});
  });
  // ---------------- airbrake: a dorsal panel over a dark well
  {const B=paint,H=q=>[q[0],bodyTop(Math.abs(q[0]),q[1])+q[2],q[1]],w=z=>lerp(.415,.355,(z-1.16)/1.78);
    paint.bone=bone('brake',[0,bodyTop(0,1.16),1.16],0,new THREE.Vector3(1,0,0));
    for(const t of[.012,-.02])B.grid(10,12,(i,j)=>{const z=1.16+1.78*i/10,x=(j/12*2-1)*w(z);return H([x,z,t])},{out:[0,t>0?-3:9,2],uv:uvTop});
    for(const s of[-1,1])B.grid(10,1,(i,j)=>{const z=1.16+1.78*i/10;return H([s*w(z),z,j?.012:-.02])},{out:[0,.8,2],uv:uvTop});B.grid(1,12,(i,j)=>H([(j/12*2-1)*w(2.94),2.94,i?.012:-.02]),{out:[0,.8,2],uv:uvTop});
    paint.bone=0;
    det.grid(10,10,(i,j)=>{const z=1.2+1.68*i/10,x=(j/10*2-1)*(w(z)-.02);return[x,bodyTop(Math.abs(x),z)+.004,z]},{out:[0,-3,2],mat:(i,j)=>({c:(i%3===0||j%5===0)?[.10,.10,.095]:[.02,.02,.02],r:.8,m:.1})});
    det.tube([[0,.5,1.9],[0,.72,2.2]],.03,8,{mat:{c:[.5,.5,.5],r:.25,m:.9}})}
  // ---------------- cockpit
  const crown=curve([[-6.95,.30],[-6.7,.46],[-6.2,.72],[-5.6,.965],[-4.9,1.15],[-4.2,1.215],[-3.5,1.165],[-2.9,1.06],[-2,.95],[-1,.88],[.2,.80]]),cw=curve([[-6.95,.02],[-6.7,.20],[-6.2,.38],[-5.5,.50],[-4.5,.545],[-3.5,.53],[-2.6,.46],[-1.4,.36],[.2,.24]]);
  const cb=z=>bodyTop(cw(z),z)-.03,can=(z,a,off=0)=>[sin(a)*(cw(z)+off),cb(z)+Math.pow(Math.max(0,cos(a)),.86)*Math.max(.01,crown(z)+off-cb(z)),z];
  const z0=-6.95,zb=-5.55,z1=-2.95;const c1=R(44),c2=R(26),c3=R(30);G.hinge=[0,cb(z1),z1];const shell=(B,a,b,n)=>B.grid(n,c2,(i,j)=>can(lerp(a,b,i/n),(j/c2-.5)*PI),{out:i=>[0,cb(lerp(a,b,i/n)),lerp(a,b,i/n)],mat:{c:[1,1,1],r:.05,m:0}});shell(glass,z0,zb,Math.round(c1*.35));shell(hood,zb,z1,Math.round(c1*.65)); // the windscreen stays, the canopy opens on its rear hinge
  const cano=bone('canopy',G.hinge,0,new THREE.Vector3(1,0,0));
  // frame: sill rail, windscreen bow, rear arch, aft fairing
  const FR={c:[.105,.115,.122],r:.45,m:.3};
  for(const[za,ze,bn]of[[z0+.04,zb,0],[zb+.01,z1,cano]])for(const s of[-1,1]){det.bone=bn;det.tube(Array.from({length:c3},(_,i)=>{const z=lerp(za,ze,i/(c3-1)),p=can(z,s*PI/2,.004);return[p[0],p[1]+.022,z]}),.030,8,{mat:FR})}
  for(const[z,w,bn]of[[-5.58,.085,0],[-5.50,.05,cano],[-2.95,.15,0]])for(const o of[1,0]){det.bone=bn;det.grid(2,c2,(i,j)=>{const zz=z+(i/2-.5)*w,a=(j/c2-.5)*PI;return can(zz,a,(o?.014:-.02))},{out:[0,o?0:9,z],mat:FR});det.bone=0}
  // fairing that blends the canopy into the spine
  const f1=R(20),f2=R(24);paint.grid(f1,f2,(i,j)=>{const z=lerp(-2.95,.2,i/f1),a=(j/f2-.5)*PI,p=can(z,a,.004);return[p[0],lerp(p[1],bodyTop(Math.abs(p[0]),z)-.03,smooth(.6,1,i/f1)),z]},{out:i=>[0,.2,lerp(-2.95,.2,i/f1)],uv:uvTop});
  det.grid(1,24,(i,j)=>{const p=can(-2.93,(j/24-.5)*PI,-.01);return[p[0],i?p[1]:cb(-2.93)-.1,-2.93]},{out:[0,.8,-1],mat:{c:[.03,.031,.03],r:.8,m:0}});
  // tub, coaming, instruments, seat, pilot
  const DK={c:[.022,.024,.026],r:.8,m:.05},fl=z=>bodyTop(0,z);
  const g1=R(24),g2=R(10);det.grid(g1,g2,(i,j)=>{const z=lerp(-6.8,-2.9,i/g1),x=(j/g2*2-1)*(cw(z)-.01);return[x,bodyTop(Math.abs(x),z)+.006,z]},{out:[0,-9,-4.8],mat:DK});
  det.grid(8,12,(i,j)=>{const z=lerp(-6.35,-5.32,i/8),a=(j/12-.5)*PI,k=smooth(0,.7,i/8);return[sin(a)*.34*(.55+.45*k),fl(z)+.02+cos(a)*(.10+.17*k),z]},{out:i=>[0,.2,lerp(-6.35,-5.32,i/8)],mat:{c:[.016,.017,.018],r:.92,m:0}});
  det.grid(1,8,(i,j)=>{const a=(j/8-.5)*PI;return[sin(a)*.33*i,fl(-5.3)+.02+cos(a)*.26*i,-5.31]},{out:[0,.5,-6],mat:{c:[.03,.032,.034],r:.6,m:.1}});
  for(const[x,y,w,h]of[[-.17,.13,.065,.065],[0,.10,.075,.08],[.17,.13,.065,.065]])det.grid(1,1,(i,j)=>[x+(i*2-1)*w,fl(-5.3)+y+(j*2-1)*h,-5.302],{out:[0,.5,-6],mat:{c:[.05,.22,.16],r:.3,m:0,h:-.55}});
  det.box([0,fl(-5.7)+.37,-5.72],[.075,.006,.10],{shape:q=>{q[1]+=(q[2]+5.72)*-.9},mat:{c:[.25,.32,.28],r:.05,m:.2}}); // head-up display glass
  const y0=fl(-4.4)-.23,ST={c:[.03,.032,.03],r:.75,m:.1},SU={c:[.085,.095,.06],r:.9,m:0};
  det.box([0,y0+.22,-3.98],[.235,.34,.07],{shape:q=>{q[2]+=(q[1]-y0)*.28},mat:ST});det.box([0,y0+.60,-3.83],[.15,.13,.085],{mat:{c:[.045,.043,.038],r:.8,m:0}});for(const s of[-1,1])det.box([s*.2,y0+.36,-3.86],[.022,.42,.05],{mat:{c:[.2,.2,.19],r:.4,m:.6}});
  det.tube([[-.08,y0+.72,-3.86],[-.06,y0+.77,-3.9],[.06,y0+.77,-3.9],[.08,y0+.72,-3.86]],.012,6,{mat:{c:[.75,.45,.02],r:.6,m:0}});
  det.bone=bone('pilot',[0,y0,-4.3]);det.ellipsoid([0,y0+.17,-4.22],[.225,.27,.15],10,14,{mat:SU});for(const s of[-1,1]){det.ellipsoid([s*.21,y0+.26,-4.2],[.085,.11,.10],8,10,{mat:SU});det.tube([[s*.24,y0+.24,-4.22],[s*.29,y0+.08,-4.42],[s*.24,y0+.02,-4.78]],i=>[.07,.058,.042][i],8,{mat:SU});det.box([s*.07,y0+.2,-4.355],[.028,.17,.012],{mat:{c:[.03,.03,.028],r:.8,m:0}})}
  det.ellipsoid([0,y0+.54,-4.26],[.132,.150,.158],16,20,{mat:{c:[.30,.31,.30],r:.32,m:.05}});
  det.grid(8,12,(i,j)=>{const a=(j/12-.5)*2.5,b=lerp(-.42,.42,i/8);return[sin(a)*.139*cos(b),y0+.545+sin(b)*.152,-4.268-cos(a)*.166*cos(b)]},{out:[0,y0+.54,-4.25],mat:{c:[.02,.013,.008],r:.06,m:.6}}); // visor
  det.ellipsoid([0,y0+.44,-4.405],[.055,.06,.055],8,10,{mat:{c:[.03,.035,.035],r:.6,m:0}});det.tube([[0,y0+.42,-4.43],[.06,y0+.3,-4.46],[.12,y0+.2,-4.36]],.018,6,{mat:{c:[.05,.05,.05],r:.7,m:0}});det.bone=0;G.seat=[0,y0,-4.3];
  // ---------------- probes, antennas, vents, gun
  const ME={c:[.30,.31,.32],r:.3,m:.8};
  det.lathe([[-9.95,0],[-9.94,.008],[-9.6,.011],[-9.55,.018],[-9.12,.03],[-9.0,.05]],10,{y:-.24,mat:i=>i<4?ME:{c:[.12,.13,.135],r:.45,m:.1}});
  for(const s of[1,-1])det.tube([[s*.40,-.28,-7.75],[s*.50,-.33,-7.79],[s*.53,-.34,-8.0]],.012,6,{mat:ME});
  const blade=(x,y,z,h,c,sg)=>det.grid(2,8,(i,j)=>{const t=i/2,a=j/8*2*PI,k=1-.45*t;return[x+cos(a)*.012*k,y+sg*h*t,z+sin(a)*c*k+t*c*.7]},{wrapV:true,out:[x,y,z],mat:{c:[.10,.11,.115],r:.5,m:.1}});
  blade(0,bodyTop(0,-1.2)-.01,-1.2,.17,.13,1);blade(0,bodyTop(0,3.6)-.01,3.6,.14,.11,1);blade(.0,bodyBot(0,-3.4)+.01,-3.4,.16,.12,-1);blade(.25,bodyBot(.25,2.2)+.02,2.2,.13,.11,-1);
  det.box([0,bodyTop(0,-7.0)+.03,-7.0],[.009,.035,.05],{mat:{c:[.08,.085,.09],r:.5,m:.2}});
  {const gx=1.02,gz=-3.62,gy=bodyTop(gx,gz);det.lathe([[-.55,.0],[-.5,.045],[-.2,.075],[.7,.065],[1.1,0]],14,{x:gx,y:gy-.03,matrix:new THREE.Matrix4().makeTranslation(0,0,gz),mat:{c:[.13,.14,.15],r:.45,m:.35}});det.lathe([[-.62,.034],[-.45,.036]],10,{x:gx,y:gy-.02,matrix:new THREE.Matrix4().makeTranslation(0,0,gz),mat:{c:[.03,.03,.03],r:.4,m:.8}});G.gun=new THREE.Vector3(gx,gy-.02,gz-.8)}
  // ---------------- stores: pylons, tip rails (missiles are instanced)
  const GR={c:[.125,.138,.147],r:.5,m:.25},px=[3.02,4.42];G.pylons=[];
  const pq=R(8,4);both(mirror=>{const s=mirror?-1:1;for(const x of px){const zc=lerp(WING.LE(x),WING.TE(x),.40),y=WING.y(x)-.06;det.grid(pq*2,R(6),(i,j)=>{const t=i/pq,k=t<=1?t:2-t,sg=t<=1?1:-1,v=j/R(6);const c=thick(clamp(k,0,1))*.055*2;return[x+sg*c,y-v*.36,zc-1.15+k*2.1+v*(.35-.45*k)]},{mirror,out:[x,y-.2,zc-.2],mat:GR});
      det.box([x,y-.385,zc-.1],[.042,.035,.98],{mirror,mat:GR});G.pylons.push(new THREE.Vector3(s*x,y-.55,zc-.1))}
    const xt=6.42;det.box([xt,WING.y(xt)-.0,3.25],[.045,.045,1.15],{mirror,shape:q=>{if(q[2]<2.2)q[1]*=.6},mat:GR})});
  G.pylons=[G.pylons[0],G.pylons[2],G.pylons[1],G.pylons[3]]; // rules.js counts down from index 3: outer pair goes first, alternating sides
  // missile about its own centre, nose at -z
  const missile=(L,r,fins,at,name)=>{const B=det,T=new THREE.Matrix4().makeTranslation(...at),W={c:[.40,.415,.42],r:.42,m:.1},h=L/2;const band=z=>Math.abs(z+h*.35)<.035?{c:[.50,.30,.05],r:.5,m:0}:Math.abs(z-h*.45)<.03?{c:[.22,.12,.05],r:.5,m:0}:z<-h+r*5?{c:[.16,.17,.17],r:.3,m:0}:W;
    const P=[];for(let i=0;i<=8;i++){const t=i/8;P.push([-h+t*r*5,r*Math.sqrt(1-(1-t)**2)*.999])}for(const z of[-h*.35-.036,-h*.35-.034,-h*.35+.034,-h*.35+.036,h*.45-.031,h*.45-.029,h*.45+.029,h*.45+.031,h-.02])P.push([z,r]);P.push([h,r*.82]);if(name)B.bone=bone(name,at);
    B.lathe(P,16,{matrix:T,mat:(i,j,p)=>band(p[2]-at[2])});B.lathe([[h,r*.82],[h-.12,r*.6],[h-.12,0]],16,{matrix:T,inward:true,out:()=>[0,0,h-.3],mat:{c:[.02,.02,.02],r:.8,m:.2}});
    for(const[z,sp,c,tp]of fins)for(let k=0;k<4;k++){const a=PI/4+k*PI/2,m=new THREE.Matrix4().makeRotationZ(a).premultiply(T);for(const sd of[-1,1])B.grid(1,2,(i,j)=>{const v=i;const u=j/2;return[r*.9+v*sp,sd*.012*(1-Math.abs(u*2-1)),z+(u-.5)*c*(v?tp:1)+(v?c*(1-tp)*.45:0)]},{matrix:m,out:[r+sp/2,-sd*9,z],mat:{c:[.33,.345,.35],r:.45,m:.15}})}B.bone=0};
  G.pylons.forEach((p,i)=>missile(3.65,.089,[[.05,.20,.42,.25],[1.62,.19,.30,.6]],p.toArray(),'store'+i));
  for(const s of[-1,1])missile(2.9,.064,[[-1.02,.14,.20,.45],[1.22,.24,.42,.55]],[s*6.545,WING.y(6.42),3.05]);
  // ---------------- nozzles: convergent-divergent petals. Morph target = fully open
  {const B=new Builder('detail',K),nr=R(36,16),ps=K<.8?4:8,pw=5,N=15,Z=7.02,E=NOZ.z,TH=7.72;const ring=s=>{const X=NOZ.x*s,Y=NOZ.y,put=(z,r,a)=>[X+sin(a)*r,Y+cos(a)*r,z];
      const hot=(a,b)=>({c:a,r:b,m:.75});
      for(let k=0;k<N;k++){const a0=k/N*2*PI,w=2*PI/N,tone=.82+.36*((k*7919%13)/13);
        // outer flap, bowed, with a proud rib
        const ro=(t,op)=>{const e=op?.625:.475;return lerp(.668,e,Math.pow(t,1.35))+.018*sin(t*PI)};const f=op=>(i,j)=>{const t=i/ps,u=j/pw-.5,z=lerp(Z-.08,E,t)-(op?.05*t:0),r=ro(t,op)-(Math.abs(u)>.42?.022:0)+(Math.abs(u)<.12?.006:0);return put(z,r,a0+u*w*1.0)};
        B.grid(ps,pw,f(0),{out:i=>put(lerp(Z-.08,E,i/ps),0,0),morph:f(1),mat:i=>{const t=i/ps,h=smooth(.0,.45,t);const c=[lerp(.24,.075,h),lerp(.205,.068,h),lerp(.18,.066,h)];if(t>.12&&t<.42){c[2]+=.03;c[1]+=.012}return{c:c.map(x=>x*tone),r:.36+.3*t,m:.9}}});
        // divergent inner flap: pale, streaked ceramic
        const ri=(t,op)=>lerp(ro(1,op)-.016,op?.47:.345,t);const g=op=>(i,j)=>{const t=i/5,u=j/4-.5;return put(lerp(E,TH,t)-(op?.05*(1-t):0),ri(t,op)-(Math.abs(u)>.4?.012:0),a0+u*w)};
        B.grid(5,4,g(0),{inward:true,out:i=>put(lerp(E,TH,i/5),0,0),morph:g(1),mat:(i,j)=>{const q=(k*37+j*11)%7/7,b=(.075+.08*q)*(i<1?.45:1);return{c:[b*1.04,b,b*.93],r:.7,m:.15,h:.25+.55*i/5}}});
        // edge between outer and inner flap
        const e=op=>(i,j)=>{const u=j/4-.5;return i?g(op)(0,j):put(E-(op?.05:0),ro(1,op)-(Math.abs(u)>.42?.022:0),a0+u*w)};B.grid(1,4,e(0),{out:put(E-1,.5,a0),morph:e(1),mat:{c:[.06,.055,.052],r:.6,m:.6,h:.2}})}
      // convergent section, duct, flame holders, turbine face
      const cv=op=>(i,j)=>{const t=i/5;return put(lerp(TH,7.15,t),lerp(op?.47:.345,.56,smooth(0,1,t)),j/nr*2*PI)};B.grid(5,nr,cv(0),{wrapV:true,inward:true,out:i=>put(lerp(TH,7.15,i/5),0,0),morph:cv(1),mat:(i,j)=>({c:[.12,.115,.105],r:.7,m:.2,h:.8+.03*i})});
      const st=f=>({wrapV:true,morph:f,out:i=>put(6.6,0,0)});const du=(i,j)=>put(lerp(7.15,6.05,i/3),.56,j/nr*2*PI);B.grid(3,nr,du,{...st(du),inward:true,mat:(i,j)=>({c:j%3?[.10,.09,.08]:[.045,.04,.035],r:.7,m:.3,h:1})});
      const tf=(i,j)=>put(6.05-(1-i/4)*.12,.56*i/4,j/nr*2*PI);B.grid(4,nr,tf,{...st(tf),out:put(5,0,0),mat:(i,j)=>({c:j%2?[.05,.045,.04]:[.015,.013,.012],r:.9,m:.05,h:i<1?.35:.75})});
      for(const r of[.20,.38]){const fh=(i,j)=>{const b=i/6*2*PI,a=j/nr*2*PI,R=r+cos(b)*.022;return put(6.62+sin(b)*.03,R,a)};B.grid(6,nr,fh,{wrapU:true,wrapV:true,morph:fh,out:(i,j)=>put(6.62,r,j/nr*2*PI),mat:{c:[.06,.05,.045],r:.6,m:.5,h:1.25}})}
      for(let k=0;k<8;k++){const a=k/8*2*PI,fr=(i,j)=>{const w=(j-.5)*.03,p=put(6.62,.08+.47*i,a);return[p[0]+cos(a)*w,p[1]-sin(a)*w,p[2]]};B.grid(1,1,fr,{morph:fr,out:put(5,0,0),mat:{c:[.05,.045,.04],r:.6,m:.5,h:1.2}})}};
    ring(1);ring(-1);G.nozzle=B.build()}
  // ---------------- lights (group index in heat): 0 left red, 1 right green, 2 white strobes, 3 beacon, 4 formation strips
  {const L=new Builder('detail'),RG={0:[1,.03,.015],1:[.02,1,.25],2:[1,.95,.85],3:[1,.05,.02],4:[.50,.80,.42]};const l=(p,r,g)=>L.ellipsoid(p,r,6,8,{mat:{c:RG[g],r:0,m:0,h:g}});
    l([-6.44,WING.y(6.4)+.05,2.35],[.03,.022,.10],0);l([6.44,WING.y(6.4)+.05,2.35],[.03,.022,.10],1);
    for(const s of[-1,1]){const t=new THREE.Vector3(3.02,0,3.24).applyMatrix4(new THREE.Matrix4().makeRotationZ(PI/2-TAIL.cant).setPosition(TAIL.bx,TAIL.by,TAIL.bz));l([s*t.x,t.y,t.z],[.022,.022,.05],2)}
    l([0,.10,8.56],[.03,.03,.04],2);l([0,bodyTop(0,-.3)+.02,-.3],[.05,.045,.08],3);l([0,bodyBot(0,.6)-.01,.6],[.05,.04,.08],3);
    const strip=(f,n=8)=>{L.grid(n,1,f,{out:f._o,mat:{c:RG[4],r:0,m:0,h:4}})};
    both(mirror=>{const a=(i,j)=>{const z=-6.3+.7*i/8,y=.03+j*.04+(z+6.3)*.05;const yc=cY(z);let x=cCw(z);x=cCw(z)*Math.pow(Math.max(.01,1-Math.pow(Math.abs((y-yc)/cCt(z)),2)),1/2.15)+.006;return[x+.004,y+.10,z]};L.grid(8,1,a,{mirror,out:[0,0,-5.8],mat:{c:RG[4],r:0,m:0,h:4}});
      const M=new THREE.Matrix4().makeRotationZ(PI/2-TAIL.cant).setPosition(TAIL.bx,TAIL.by,TAIL.bz);L.grid(1,1,(i,j)=>[1.02+.045*i,-.082,1.35+j*.6],{mirror,matrix:M,out:[1.2,1,1.6],mat:{c:RG[4],r:0,m:0,h:4}});
      L.grid(1,1,(i,j)=>{const x=5.95+.04*i;return[x,WING.y(x)+.052,3.0+j*.42]},{mirror,out:[6,-1,3],mat:{c:RG[4],r:0,m:0,h:4}})});
    G.lights=L.build()}
  G.gear=undercarriage(paint,det,bone,sec,K);
  G.skin=paint.build(null,true);G.detail=det.build(null,true);G.glass=glass.build();G.hood=hood.build(G.hinge);G.bones=bones;
  return G;
}

// ---------------------------------------------------------------- undercarriage
/** Legs, wheels, doors and wells. Rest pose = down, struts extended. Wheel contact points must match GEAR in flight.js. */
function undercarriage(paint,det,bone,sec,K){
  const X=new THREE.Vector3(1,0,0),Yv=new THREE.Vector3(0,1,0),Zv=new THREE.Vector3(0,0,1),R=(x,m=2)=>Math.max(m,Math.round(x*K));
  const WH={c:[.50,.51,.50],r:.45,m:.1},CH={c:[.62,.63,.64],r:.14,m:1},ST={c:[.16,.165,.17],r:.4,m:.7},HB={c:[.36,.37,.37],r:.4,m:.35},IN={c:[.34,.35,.33],r:.6,m:.05};
  const wheel=(x,y,z,Rw,w)=>{const m=new THREE.Matrix4().makeRotationY(PI/2).setPosition(x,y,z),h=w/2,t=[[-h*.80,.60],[-h,.70],[-h*.97,.86],[-h*.74,.965],[-h*.40,.995],[-h*.36,.975],[-h*.30,1],[h*.30,1],[h*.36,.975],[h*.40,.995],[h*.74,.965],[h*.97,.86],[h,.70],[h*.80,.60]];
    det.lathe(t.map(p=>[p[0],p[1]*Rw]),26,{matrix:m,mat:i=>({c:i===5||i===8?[.006,.006,.006]:[.022,.021,.021],r:i<4||i>9?.62:.80,m:0})});
    for(const s of[-1,1]){det.lathe([[s*h*.80,.60*Rw],[s*h*.62,.56*Rw],[s*h*.40,.40*Rw],[s*h*.44,.20*Rw],[s*h*.80,.17*Rw],[s*h*.84,0]],18,{matrix:m,out:()=>[0,0,-s*9],mat:HB});
      for(let k=0;k<8;k++){const a=k/8*2*PI;det.ellipsoid([x+s*h*.47,y+Math.cos(a)*.31*Rw,z+Math.sin(a)*.31*Rw],[.006,.05*Rw,.05*Rw],4,6,{mat:{c:[.03,.03,.03],r:.6,m:.2}})}}};
  const rod=(a,b,r,mat,seg=12)=>det.tube([a,b],r,seg,{mat,up:Math.abs(a[1]-b[1])>.2?[0,0,1]:[0,1,0]});
  const out={};
  {// ---- nose: twin wheels, forward-folding leg, torque links, drag strut, landing light
    const pv=[0,-.45,-4.72],ax=[0,-2.02,-4.9],leg=det.bone=bone('noseLeg',pv,0,X),mid=[0,-1.32,-4.82];
    rod(pv,mid,.078,WH,14);rod([-.20,-.50,-4.72],[.20,-.50,-4.72],.05,ST);rod([0,-1.02,-4.79],[0,-.55,-5.42],.032,WH,10);rod([-.10,-1.18,-4.76],[.10,-1.18,-4.76],.03,ST,8);rod([.055,-1.25,-4.70],[.055,-.62,-4.62],.012,{c:[.03,.03,.03],r:.6,m:.1},6);
    det.lathe([[-.02,.085],[.02,.092],[.05,.085]],14,{matrix:new THREE.Matrix4().makeRotationX(PI/2).setPosition(0,-1.30,-4.818),mat:ST});
    for(const s of[-1,1]){det.lathe([[-.055,0],[-.054,.052],[-.04,.062],[.03,.05],[.05,.0]],12,{matrix:new THREE.Matrix4().setPosition(s*.13,-1.02,-4.93),mat:i=>i===0?{c:[1,.90,.72],r:.2,m:0,h:-34}:{c:[.2,.2,.2],r:.4,m:.6}})}
    const pis=det.bone=bone('nosePiston',mid,leg,Yv);rod([0,-1.05,-4.79],[0,-1.90,-4.885],.050,CH,12);rod([0,-1.86,-4.88],[0,-2.02,-4.9],.066,WH,12);rod([-.30,-2.02,-4.9],[.30,-2.02,-4.9],.036,ST,10);
    for(const s of[-1,1])rod([s*.03,-1.40,-4.74],[s*.03,-1.62,-4.60],.016,WH,6),rod([s*.03,-1.62,-4.60],[s*.03,-1.85,-4.80],.016,WH,6);
    det.bone=bone('noseWheel',ax,pis,X);wheel(-.185,-2.02,-4.9,.28,.17);wheel(.185,-2.02,-4.9,.28,.17);det.bone=0;
    // well and doors follow the belly
    const w=.30,za=-6.35,zb=-4.42,n=R(12),b=(x,z,o)=>[x,bodyBot(Math.abs(x),z)-o,z];det.grid(n,6,(i,j)=>b((j/6*2-1)*w,lerp(za,zb,i/n),.003),{out:[0,9,-5.4],mat:(i,j)=>({c:i%3===0||j===0||j===6?[.20,.21,.20]:[.05,.052,.05],r:.75,m:.05})});
    for(const s of[-1,1]){const k=bone(s>0?'noseDoorR':'noseDoorL',b(s*w,-5.4,.004),0,Zv);paint.bone=det.bone=k;const f=o=>(i,j)=>b(s*lerp(.004,w,j/3),lerp(za,zb,i/n),o);paint.grid(n,3,f(.007),{out:[0,9,-5.4],uv:uvBot});det.grid(n,3,f(.0045),{out:[0,-9,-5.4],mat:(i,j)=>({...IN,c:i%4===0?[.2,.21,.2]:IN.c})});
      det.grid(n,1,(i,j)=>b(s*.004,lerp(za,zb,i/n),j?.007:.0045),{out:[s*9,-.7,-5.4],mat:IN});paint.bone=det.bone=0}}
  // ---- mains: single wheel outboard of a trailing leg, aft-folding into the nacelle
  for(const s of[-1,1]){const pv=[s*1.46,-.62,1.55],kn=[s*1.50,-1.50,1.42],ax=[s*1.75,-1.93,.95],L=s>0?'R':'L',leg=det.bone=bone('mainLeg'+L,pv,0,X);
    rod(pv,[kn[0],-1.36,1.44],.092,WH,14);rod([s*1.30,-.70,1.55],[s*1.62,-.70,1.55],.055,ST);rod([s*1.48,-1.20,1.46],[s*1.36,-.72,2.15],.036,WH,10);rod([s*1.55,-1.30,1.40],[s*1.55,-.75,1.44],.013,{c:[.03,.03,.03],r:.6,m:.1},6);
    const pis=det.bone=bone('mainPiston'+L,kn,leg,Yv);rod([kn[0],-1.10,1.45],[s*1.505,-1.72,1.36],.060,CH,12);rod([s*1.505,-1.62,1.38],[s*1.56,-1.93,.95],.062,WH,12);rod([s*1.50,-1.93,.95],[s*1.80,-1.93,.95],.045,ST,10);rod([s*1.52,-1.45,1.24],[s*1.55,-1.80,1.04],.024,CH,8);
    det.lathe([[-.07,.0],[-.069,.20],[.03,.21],[.05,.10]],16,{matrix:new THREE.Matrix4().makeRotationY(s*PI/2).setPosition(s*1.62,-1.93,.95),mat:{c:[.09,.085,.08],r:.5,m:.7}});
    det.bone=bone('mainWheel'+L,ax,pis,X);wheel(s*1.75,-1.93,.95,.40,.27);det.bone=0;
    const a0=-PI*.5-.10,a1=-.78,za=.62,zb=2.95,n=R(12),m=R(8,4),b=(i,j,o)=>{const z=lerp(za,zb,i),p=sec(z,lerp(a0,a1,j),-o);return[s*p[0],p[1],z]};
    det.grid(n,m,(i,j)=>b(i/n,j/m,.003),{out:[s*1.2,1,1.8],inward:false,mat:(i,j)=>({c:i%3===0||j===0||j===m?[.20,.21,.20]:[.045,.047,.045],r:.75,m:.05})});
    const hg=b(.5,0,.005);paint.bone=det.bone=bone('mainDoor'+L,hg,0,Zv);const C=[s*1.2,-.4,1.8];paint.grid(n,m,(i,j)=>b(i/n,j/m,.008),{out:C,uv:(p,nn)=>Math.abs(nn[0])>.7?uvSide(p):uvBot(p)});det.grid(n,m,(i,j)=>b(i/n,j/m,.0045),{out:C,inward:true,mat:(i,j)=>({...IN,c:i%4===0?[.2,.21,.2]:IN.c})});
    det.grid(n,1,(i,j)=>b(i/n,1,j?.008:.0045),{out:C,mat:IN});for(const e of[0,1])det.grid(1,m,(i,j)=>b(e,j/m,i?.008:.0045),{out:C,mat:IN});paint.bone=det.bone=0}
  return out}

// ---------------------------------------------------------------- materials
const PLUME=/*glsl*/`
 // light thrown forward by the two exhaust flames, as two short line sources behind the nozzles
 vec3 ashPlume(vec3 p,vec3 n){float s=0.;for(int i=0;i<2;i++){vec3 c=vec3(i==0?-.92:.92,-.08,clamp(p.z,8.9,11.5));vec3 d=c-p;float r2=dot(d,d);s+=max(0.,dot(n,d)/sqrt(r2)*.8+.2)/(r2+1.6);}return vec3(1.,.42,.15)*s*1.6*uAB*smoothstep(3.,6.,p.z);}`;
/** Adds plume light, and for 'detail' materials per-vertex roughness/metalness/heat, to a standard material. */
export function patch(mat,U,kind){mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nuniform mat4 uJetInv;varying vec3 vJ;${kind==='detail'?'attribute vec3 aRmh;varying vec3 vRmh;':''}`)
    .replace('#include <project_vertex>',`#include <project_vertex>\nvec4 jw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\njw=instanceMatrix*jw;\n#endif\nvJ=(uJetInv*(modelMatrix*jw)).xyz;${kind==='detail'?'vRmh=aRmh;':''}`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nuniform float uAB,uDry,uFlick;uniform mat3 uJetInvN;varying vec3 vJ;${kind==='detail'?'varying vec3 vRmh;':''}${PLUME}`)
    .replace('#include <roughnessmap_fragment>',kind==='detail'?'float roughnessFactor=vRmh.x;':'#include <roughnessmap_fragment>')
    .replace('#include <metalnessmap_fragment>',kind==='detail'?'float metalnessFactor=vRmh.y;':'#include <metalnessmap_fragment>')
    .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n'+(kind==='skin'?'material.specularColor*=.5;material.specularF90=.16;':'')) // matt low-visibility paint: no white glare in a low sun
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n vec3 jn=uJetInvN*inverseTransformDirection(normal,viewMatrix);totalEmissiveRadiance+=diffuseColor.rgb*(1.-.6*metalnessFactor)*ashPlume(vJ,jn)*uFlick${kind==='detail'?'*(vRmh.z>.1?.3:1.)':''};`
      +(kind==='detail'?`float hh=max(vRmh.z,0.);totalEmissiveRadiance+=hh*hh*(vec3(1.,.16,.025)*uDry+vec3(1.,.50,.20)*uAB*uFlick*1.7);totalEmissiveRadiance+=diffuseColor.rgb*max(-vRmh.z,0.)*1.2;`:''))};
  mat.customProgramCacheKey=()=>'jet-'+kind;return mat}

export function createModel(ctx){
  const {renderer,q}=ctx,low=(q.detail??2)<1,geo=buildGeometry(low?.48:q.detail===1||q.touch?.8:1),max=renderer.capabilities.maxTextureSize,size=Math.min(max,q.detail>=3?4096:2048);
  const tex=bakeSkin(renderer,size,{wing:WING,stab:STAB,tail:TAIL,body:cW},low?.5:1),U={uJetInv:{value:new THREE.Matrix4()},uJetInvN:{value:new THREE.Matrix3()},uAB:{value:0},uDry:{value:.3},uFlick:{value:1}};
  const root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const skin=patch(new THREE.MeshStandardMaterial({map:tex.map,roughnessMap:tex.orm,metalnessMap:tex.orm,normalMap:tex.normal,roughness:1,metalness:1,normalScale:new THREE.Vector2(.8,.8)}),U,'skin');
  const mkDetail=()=>patch(new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.FrontSide}),U,'detail'),detail=mkDetail();
  const glass=new THREE.MeshStandardMaterial({color:0x0a0806,roughness:.035,metalness:0,transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,side:THREE.FrontSide,envMapIntensity:1.25});
  glass.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor=vec3(.115,.088,.055);') // thin gold film
    .replace('#include <opaque_fragment>','float fz=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),3.);gl_FragColor=vec4(outgoingLight+vec3(.0016,.0011,.0004),mix(.46,.95,fz));')};
  const lights=new THREE.ShaderMaterial({uniforms:{uL:{value:[1,1,0,0,.14]}},vertexShader:'attribute vec3 aRmh,color;uniform float uL[5];varying vec3 vC;void main(){vC=color*uL[int(aRmh.z+.5)];gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}',vertexColors:false,side:THREE.DoubleSide});
  // one skeleton moves every control surface, wheel, door and missile: two draw calls instead of thirty
  const B={},list=geo.bones.map((b,i)=>{const o=new THREE.Bone(),p=b.parent>=0?geo.bones[b.parent].at:[0,0,0];o.position.set(b.at[0]-p[0],b.at[1]-p[1],b.at[2]-p[2]);o.userData.axis=b.axis;o.userData.home=o.position.clone();B[b.name]=o;return o});
  geo.bones.forEach((b,i)=>(b.parent>=0?list[b.parent]:body).add(list[i]));root.updateMatrixWorld(true);const sk=new THREE.Skeleton(list);
  const add=(g,m,sh=true,rig=false)=>{const o=rig?new THREE.SkinnedMesh(g,m):new THREE.Mesh(g,m);o.castShadow=sh;o.receiveShadow=sh;body.add(o);if(rig){o.bind(sk,new THREE.Matrix4());o.frustumCulled=false}return o};
  // Index order: airframe | undercarriage legs and wheels (left out while they are retracted) | airframe for the near shadow map | for the wide ones.
  const legs=new Set(geo.bones.map((b,i)=>/Leg|Piston|Wheel/.test(b.name)?i:-1)),rigs=[];let down=true;
  const rigged=(g,m)=>{const o=add(g,m,true,true),I=g.index.array,S=g.attributes.skinIndex.array,P=g.attributes.position.array,B0=[],L=[];for(let i=0;i<I.length;i+=3)(legs.has(S[I[i]*4])?L:B0).push(I[i],I[i+1],I[i+2]);
    const bone=i=>S[i*4],[[,n],[,l],near,far]=parts(g,B0,L,cluster(P,B0,.14,bone),cluster(P,B0,.45,bone)),main=()=>g.setDrawRange(0,down?n+l:n);main();rigs.push(main);
    o.onBeforeShadow=(re,ob,ca,sc)=>{const k=cascadeOf(ctx,sc);if(k>0)g.setDrawRange(far[0],far[1]);else if(!down)g.setDrawRange(near[0],near[1])};o.onAfterShadow=main;o.customDepthMaterial=rigDepth;return n+l};
  // Own depth materials: with the common one, the renderer sets its program up again whenever a rigged, a morphed and an instanced mesh follow each other.
  const depth=()=>new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}),rigDepth=depth();
  const full=rigged(geo.skin,skin)+rigged(geo.detail,detail);const gl=add(geo.glass,glass,false);gl.renderOrder=5;gl.receiveShadow=true;const hd=add(geo.hood,glass,false);hd.renderOrder=5;hd.receiveShadow=true;B.canopy.add(hd);add(geo.lights,lights,false);
  const noz=add(geo.nozzle,mkDetail()); // its own material: one shared by a rigged and a morphed mesh is set up from scratch at every change, twice a frame
  noz.morphTargetInfluences=[0];noz.customDepthMaterial=depth();
  {const g=geo.nozzle,I=Array.from(g.index.array),P=g.attributes.position.array,L=parts(g,I,cluster(P,I,.14),cluster(P,I,.45)),set=k=>g.setDrawRange(L[k][0],L[k][1]);set(0);noz.onBeforeShadow=(re,ob,ca,sc)=>set(cascadeOf(ctx,sc)>0?2:1);noz.onAfterShadow=()=>set(0)}
  const shown=[1,1,1,1],setStore=(i,v)=>{if(shown[i]===v)return;shown[i]=v;B['store'+i].scale.setScalar(v||1e-4)};
  const set=(n,a)=>B[n].quaternion.setFromAxisAngle(B[n].userData.axis,a),zq=new THREE.Quaternion(),Z=new THREE.Vector3(0,0,1);
  let tris=0,calls=0;body.traverse(o=>{if(o.isMesh){calls++;if(!o.isSkinnedMesh)tris+=Math.min(o.geometry.drawRange.count,o.geometry.index.count)/3}});tris+=full/3;let spin=0;
  const range=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
  return{root,body,uniforms:U,lights:lights.uniforms.uL.value,setStore,stats:{tris,calls},gun:geo.gun,pylons:geo.pylons,materials:[skin,detail,glass],bones:B,seat:geo.seat,
    /** open 0..1; the man in the seat is there or not */canopy(k){set('canopy',k*.78)},pilot(on){B.pilot.scale.setScalar(on?1:1e-4)},
    /** Control positions from the flight model, -1..1 (lef, flap, airbrake, nozzle 0..1). Positive aileron = roll right, stab = nose up, rudder = yaw right. */
    pose(c,open){const f=c.flap*.55,a=c.aileron;set('ailR',-a*.42+f*.4);set('ailL',a*.42+f*.4);set('flapR',f-a*.18);set('flapL',f+a*.18);
      set('stabR',-c.stab*.30-a*.12);set('stabL',-c.stab*.30+a*.12);set('lefR',-c.lef*.45);set('lefL',-c.lef*.45);
      set('rudderR',c.rudder*.5+c.airbrake*.22);set('rudderL',c.rudder*.5-c.airbrake*.22);set('brake',-c.airbrake*.95);noz.morphTargetInfluences[0]=open},
    /** g 0 up .. 1 down; struts = compression in metres [nose, left, right]; steer rad; v = wheel speed. */
    gear(g,struts,steer,v,dt){const d=range(0,.28,g),l=range(.2,1,g),on=g>.03;if(on!==down){down=on;for(const f of rigs)f()}spin=(spin+v*dt)%(2*PI*28);
      set('noseDoorR',d*1.55);set('noseDoorL',-d*1.55);set('noseLeg',(1-l)*1.74);B.noseLeg.scale.setScalar(on?1:1e-4);B.nosePiston.position.copy(B.nosePiston.userData.home);B.nosePiston.position.y+=struts[0];set('nosePiston',steer);set('noseWheel',-spin/.28);
      for(const s of['L','R']){const k=s==='R'?1:-1,leg=B['mainLeg'+s];set('mainDoor'+s,-k*d*1.62);set('mainLeg'+s,-(1-l)*2.0);zq.setFromAxisAngle(Z,-k*(1-l)*.30);leg.quaternion.multiply(zq);leg.scale.setScalar(on?1:1e-4);
        const p=B['mainPiston'+s];p.position.copy(p.userData.home);p.position.y+=struts[k>0?2:1];set('mainWheel'+s,-spin/.40)}}};
}
