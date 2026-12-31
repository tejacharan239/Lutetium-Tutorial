// The ground of the whole airport in one mesh and one material: concrete runway, asphalt, apron slabs, markings, rubber, cracks, craters, grass, mud and water.
import * as THREE from 'three';
import {AIRPORT as B,RUNWAY as R} from '../core/map.js';
import {NOISE} from '../core/glsl.js';
import {PIV,STRIPS,AREAS,LINES,CRATERS,HW} from './layout.js';
import {groundTextures,quad,TN} from './textures.js';
import {noise3,fbm3} from './geo.js';
import {smooth,hash} from '../core/rng.js';
const BW=B.x1-B.x0,BD=B.z1-B.z0;

export function craterY(c,x,z){const dx=x-c[0],dz=z-c[1],a=Math.atan2(dz,dx),n=noise3(Math.cos(a)*1.7+c[0],Math.sin(a)*1.7+c[1],3.3),d=Math.hypot(dx,dz)/(c[2]*(.78+n*.44));
  let y=d<1?-c[3]*Math.pow(1-d*d,.75):0;const rim=.17*c[3]*Math.exp(-(((d-1.12)/.27)**2))*(.5+n),cl=(fbm3(x*1.3,z*1.3,5)-.5)*.5*smooth(2,1.1,d);y+=rim+cl*(d<1?.9:.45);y*=smooth(2.15,1.7,d);
  const w=-c[3]*.55;return{y:Math.max(y,w),d,pool:y<=w+.02?1:0,dirt:smooth(1.75,.92,d+(noise3(x*.9,z*.9,1)-.5)*.9)}}

function buildMesh(q){const xs=new Set(),zs=new Set(),holes=[],e=q.detail>0?1:.46;
  for(let x=B.x0;x<=B.x1;x+=100)xs.add(x);for(let z=B.z0;z<=B.z1;z+=100)zs.add(z);
  for(const c of CRATERS){const s=c[2]*2.2,h=[c[0]-s,c[0]+s,c[1]-s,c[1]+s,c];holes.push(h);xs.add(h[0]).add(h[1]);zs.add(h[2]).add(h[3])}
  const X=[...xs].sort((a,b)=>a-b),Z=[...zs].sort((a,b)=>a-b),P=[],N=[],K=[],I=[],put=(x,y,z,n,k)=>{P.push(x-PIV.X,y,z-PIV.Z);N.push(n[0]*127,n[1]*127,n[2]*127,0);K.push(...k)},up=[0,1,0],k0=[0,0,0,0];
  for(const z of Z)for(const x of X)put(x,0,z,up,k0);const W=X.length;
  for(let j=0;j<Z.length-1;j++)for(let i=0;i<W-1;i++){const mx=(X[i]+X[i+1])/2,mz=(Z[j]+Z[j+1])/2;if(holes.some(h=>mx>h[0]&&mx<h[1]&&mz>h[2]&&mz<h[3]))continue;const a=j*W+i;I.push(a,a+W,a+W+1,a,a+W+1,a+1)}
  for(const h of holes){const c=h[4],n=Math.round((14+c[2]*2.6)*e),s=c[2]*2.2+.02,b=P.length/3,w=t=>{t=t*2-1;return s*t*(.55+.45*t*t)}; // finer in the middle
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const x=c[0]+w(i/n),z=c[1]+w(j/n),o=craterY(c,x,z),E=.12,nx=(craterY(c,x-E,z).y-craterY(c,x+E,z).y)/(2*E),nz=(craterY(c,x,z-E).y-craterY(c,x,z+E).y)/(2*E),l=1/Math.hypot(nx,1,nz);
      put(x,i&&j&&i<n&&j<n?o.y:0,z,o.pool?up:[nx*l,l,nz*l],[o.dirt*255,o.pool*255,0,0])}
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=b+j*(n+1)+i;I.push(a,a+n+1,a+n+2,a,a+n+2,a+1)}}
  const pack=(P,N,K,I)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(new Int8Array(N),4,true));g.setAttribute('aK',new THREE.BufferAttribute(new Uint8Array(K),4,true));g.setIndex(I);g.computeBoundingSphere();return g};
  const ground=pack(P,N,K,I);
  // painted lines: ribbons that carry the same material
  P.length=N.length=K.length=I.length=0;const up2=up;
  const ribbon=(pts,w,kind)=>{for(let i=0;i<pts.length;i++){const a=pts[Math.max(0,i-1)],c=pts[Math.min(pts.length-1,i+1)],dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*w,nz=dx/l*w,b=P.length/3;put(pts[i][0]+nx,.004,pts[i][1]+nz,up2,[0,0,kind,0]);put(pts[i][0]-nx,.004,pts[i][1]-nz,up2,[0,0,kind,255]);if(i)I.push(b-2,b-1,b+1,b-2,b+1,b)}};
  for(const l of LINES)ribbon(l,.30,255);
  // hold-short bars across the connectors, 58 m from the centreline
  for(const z of[6376,5650,4500,3824])for(const s of[-1,1]){if(s>0&&z!==5650)continue;const x=s*58;for(const o of[0,.6])ribbon([[x+o,z-11],[x+o,z+11]],.15,255);for(const o of[1.2,1.8])for(let k=-11;k<10.5;k+=1.8)ribbon([[x+o,z+k],[x+o,z+k+.9]],.15,255)}
  const lines=pack(P,N,K,I);return{ground,lines}}

function bakeSurface(ctx,scorch){const w=1024,h=2048,rt=new THREE.WebGLRenderTarget(w,h,{depthBuffer:false,generateMipmaps:false});const S=STRIPS.map(s=>new THREE.Vector4(s[0],s[1],s[2],s[3])),T=STRIPS.map(s=>new THREE.Vector2(s[4],s[5])),A=AREAS.map(a=>new THREE.Vector4((a[0]+a[1])/2,(a[2]+a[3])/2,(a[1]-a[0])/2,(a[3]-a[2])/2)),AK=AREAS.map(a=>a[4]);
  quad(ctx,rt,NOISE+`uniform vec4 S[${S.length}],A[${A.length}],Q[${scorch.length}];uniform vec2 T[${S.length}];uniform float K[${A.length}];
   float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
   void main(){vec2 p=vec2(${B.x0}.,${B.z0}.)+v*vec2(${BW}.,${BD}.);float d=99.,c=99.,rd=99.;
    for(int i=0;i<${S.length};i++){vec2 a=p-S[i].xy,b=S[i].zw-S[i].xy;float e=length(a-b*clamp(dot(a,b)/dot(b,b),0.,1.))-T[i].x;if(T[i].y>1.5)rd=min(rd,e);else d=sm(d,e,i>2?22.:.01);if(T[i].y==1.)c=min(c,e);}
    for(int i=0;i<${A.length};i++){vec2 q=abs(p-A[i].xy)-A[i].zw;float e=length(max(q,0.))+min(max(q.x,q.y),0.);d=sm(d,e,14.);if(K[i]>.5)c=min(c,e);}
    d=min(d,rd);float s=0.;for(int i=0;i<${scorch.length};i++){vec2 q=p-Q[i].xy;float a=atan(q.y,q.x),r=length(q)/Q[i].z;r*=.72+.55*vn2(vec2(a*2.2,float(i)*7.))+.25*vn2(vec2(a*9.,float(i)*3.));s=max(s,smoothstep(1.15,.25,r)*Q[i].w*(.75+.4*fbm2(p*.6)));}
    gl_FragColor=vec4(d/32.+.5,c/32.+.5,rd/32.+.5,s);}`,{S:{value:S},T:{value:T},A:{value:A},K:{value:AK},Q:{value:scorch}});return rt.texture}

function digits(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,128,128);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='alphabetic';
  const put=(t,y)=>{g.save();g.translate(64,y);const m=(g.font='bold 60px Arial,Helvetica,sans-serif',g.measureText(t));const w=m.width,h=m.actualBoundingBoxAscent||43;g.scale(112/w,54/h);g.fillText(t,0,0);g.restore()};put('36',59);put('18',123);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;return t}

export function createGround(ctx,U,scorch){const{ground,lines}=buildMesh(ctx.q),tex=groundTextures(ctx),low=ctx.q.detail<1;
  Object.assign(U,{uD0:{value:tex.d0},uD1:{value:tex.d1},uSurf:{value:bakeSurface(ctx,scorch)},uDig:{value:digits()}});
  const mat=new THREE.MeshStandardMaterial({roughness:1,metalness:0});mat.userData.ownWet=true;mat.defines={...mat.defines,OWN_WET:1};
  mat.customProgramCacheKey=()=>'airport-ground';
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aK;varying vec3 vL;varying vec4 vK;varying vec3 vWN;varying vec3 vWP;').replace('#include <begin_vertex>','#include <begin_vertex>\nvL=position;vK=aK;vWN=normal;vWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
     varying vec3 vL,vWN,vWP;varying vec4 vK;uniform sampler2D uD0,uD1,uSurf,uLM,uMir,uDig;uniform mat4 uMirM;uniform vec4 uMirP;uniform vec3 uLC[3],uSkyF;uniform float uWet,uRain,uTime,uFlash;uniform vec3 uWind;
     float gRo,gPud,gAO,gFilm;vec3 gN,gLit;
     float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
     vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
     float vN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
     float ln(float d,float w,float f){return clamp((w-d)/f+.5,0.,1.)*min(1.,2.*w/f);} // line of half width w, box filtered over footprint f
     float bx(float d,float f){return clamp(.5-d/f,0.,1.);} // inside where d<0
     vec2 rip(vec2 p,float t){vec2 n=vec2(0.);for(int i=0;i<${low?2:3};i++){vec2 q=p*(3.1+float(i)*1.3)+float(i)*17.3,c=floor(q);vec2 h=h22(c+floor(t*1.6+h21(c+float(i))));float a=fract(t*1.6+h21(c+float(i)));vec2 d=fract(q)-.3-.4*h;float r=length(d),k=r-a*.33;n+=d/(r+.02)*sin(k*62.)*exp(-k*k*420.)*(1.-a)*(1.-a);}return n;}`)
     .replace('#include <map_fragment>',FRAG(low)).replace('#include <roughnessmap_fragment>','float roughnessFactor=gRo;')
     .replace('#include <opaque_fragment>','outgoingLight=vec3(outgoingLight.r>0.?min(outgoingLight.r,300.):0.,outgoingLight.g>0.?min(outgoingLight.g,300.):0.,outgoingLight.b>0.?min(outgoingLight.b,300.):0.);\n#include <opaque_fragment>')
     .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
     .replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
      irradiance*=gAO;iblIrradiance*=gAO;irradiance+=gLit;
      #ifndef USE_ENVMAP
      radiance+=uSkyF;irradiance+=uSkyF*.6*gAO;
      #endif
      radiance*=mix(1.,gAO,.6);
      if(uMirP.w>0.&&roughnessFactor<.75){ // mirror image of the airport, smeared along the view by the slope spread of the wet surface
       vec4 mp=uMirM*vec4(vWP.x,0.,vWP.z,1.);vec2 mu=mp.xy/mp.w;vec3 V=normalize(cameraPosition-vWP);vec2 f=normalize(-V.xz+1e-5),r=vec2(-f.y,f.x);float ey=max(V.y,.0);
       vec2 sl=vec2(dot(gN.xz,r)*(ey*2.+.03),dot(gN.xz,f)*2.);sl.y=clamp(sl.y,-.35,.35);mu+=sl*uMirP.xy*(1.-.5*ey);
       float al=roughnessFactor*roughnessFactor,sp=al*1.35*uMirP.y,jt=${low?'.5':'.25+.5*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))'};vec4 m=vec4(0.);float w=0.;
       float lod=clamp(log2(sp*uMirP.z*${low?'.55':'.42'}+1.),0.,4.);
       for(int i=0;i<${low?5:7};i++){float t=((float(i)+jt)/${low?5:7}.-.5)*2.,g=exp(-t*t*2.);m+=textureLod(uMir,mu+vec2(sin(float(i)*2.4+jt*6.)*sp*.05,t*sp*1.7),lod)*g;w+=g;}
       m/=w;vec2 e=min(mu,1.-mu);float k=clamp(min(e.x,e.y+.03)*14.,0.,1.)*uMirP.w*(1.-smoothstep(.45,.75,roughnessFactor));radiance=mix(radiance,m.rgb/max(m.a,.02),clamp(m.a,0.,1.)*k);}
`)};
  const mesh=new THREE.Mesh(ground,mat);mesh.receiveShadow=true;mesh.renderOrder=-2;
  const lm=mat.clone();lm.onBeforeCompile=mat.onBeforeCompile;lm.customProgramCacheKey=mat.customProgramCacheKey;lm.userData.ownWet=true;Object.assign(lm,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});const line=new THREE.Mesh(lines,lm);line.receiveShadow=true;line.renderOrder=-1;
  return{mesh,line,mat}}

const FRAG=low=>/*glsl*/`
{vec2 P=vL.xz;float rx=P.x+${(PIV.X-R.X).toFixed(1)},rz=${(R.Z0-PIV.Z).toFixed(1)}-P.y,ax=abs(rx),dist=length(vViewPosition);
 vec2 fw=fwidth(P)+1e-4;float fx=fw.x,fz=fw.y,fm=max(fx,fz);
 vec4 S=texture2D(uSurf,vec2((P.x+${PIV.X-B.x0}.)/${BW}.,(P.y+${PIV.Z-B.z0}.)/${BD}.));vec4 LM=texture2D(uLM,vec2((P.x+${PIV.X-B.x0}.)/${BW}.,(P.y+${PIV.Z-B.z0}.)/${BD}.));
 vec4 a=texture2D(uD0,P/1.7),n1=texture2D(uD1,P/1.7);
 mat2 rt=mat2(.8,.6,-.6,.8);vec4 b=texture2D(uD0,rt*P/11.3);float lo=texture2D(uD0,P.yx/67.+.21).g;vec4 c=texture2D(uD0,rt*P/29.+.4);
 // seen from afar the tiling textures give way to noise that never repeats
 float fk=smoothstep(.12,.55,min(fx,fz)),N1=vN(P/97.+3.1);lo=mix(lo,N1*.8+.1,max(fk,.35));if(fk>0.)c.g=mix(c.g,vN(rt*P/41.+7.7)*.55+vN(rt*P/13.)*.45,fk);b.g=mix(b.g,.5,fk*.75);b.b*=1.-fk;
 float big=lo*.5+c.g*.5;
 // ---- which surface
 float edge=(b.g-.5)*1.3+(a.g-.5)*.5;
 float inR=bx(ax-${HW}.,fx)*bx(-rz,fz)*bx(rz-${R.Z0-R.Z1}.,fz);
 float sd=(S.r-.5)*32.+edge*.7;float pav=max(inR,smoothstep(.25+fm*.5,-.25-fm*.5,sd));
 float con=max(inR,bx((S.g-.5)*32.,fm+.06));float road=smoothstep(.3,-.3,(S.b-.5)*32.)*(1.-inR);
 // ---- slabs and joints (7.5 m grid, joint in the middle of nothing: runway joints at +-3.75, 11.25 ...)
 vec2 g=vec2(rx+3.75,rz)/7.5,gi=floor(g),gf=fract(g);vec2 jd=(.5-abs(gf-.5))*7.5;float sh=h21(gi+.5);vec2 st=h22(gi+9.5);
 float spall=smoothstep(.30,.72,b.g+a.a*.3);float jw=.012+.05*spall*spall;
 float jx=ln(jd.x,jw,fx),jz=ln(jd.y,jw,fz),jn=max(jx,jz)*con;float seam=ln(jd.x,.02,fx)*(1.-con)*(1.-road)*.6;
 float jsoft=max(smoothstep(.55,0.,jd.x)/(1.+fx*3.),smoothstep(.55,0.,jd.y)/(1.+fz*3.))*con;
 // patched slabs: newer asphalt let into the concrete, edge a little ragged
 float pt=step(.93,sh)*con*step(1.9,ax);vec2 pe=(abs(gf-.5)-vec2(.30+.2*st.x,.22+.27*st.y))*7.5+(b.g-.5)*.35;pt*=bx(max(pe.x,pe.y),fm+.03);
 float tar=pt*ln(abs(max(pe.x,pe.y)),.06,fm);
 // mortar strikes: a shallow bite with radiating scars
 vec2 mg=P/23.,mi=floor(mg);vec2 mh=h22(mi+3.3);float ms=0.,mc=0.;if(h21(mi)>.80&&pav>.5){vec2 q=(fract(mg)-.3-.4*mh)*23.;float l=length(q),an=atan(q.y,q.x);float ray=pow(abs(sin(an*6.5+mh.x*9.)*sin(an*3.7+mh.y*5.)),1.7);mc=smoothstep(.42,.25,l+(a.g-.5)*.3);ms=max(mc,ray*smoothstep(2.6,.3,l)*smoothstep(.35,.6,a.a*.4+b.g*.4+ray*.3));}
 // ---- colour, dry
 float grain=a.r;
 vec3 cc=mix(vec3(.300,.290,.268),vec3(.225,.215,.20),big)*(.80+.34*sh)*(.80+.34*grain);cc*=1.-.26*smoothstep(.45,.9,c.g)*(.6+.8*b.g);cc=mix(cc,cc*vec3(1.05,.98,.86),st.x);
 vec3 as=mix(vec3(.090,.090,.092),vec3(.135,.130,.122),b.g*.6+big*.4)*(.62+.72*grain);
 vec3 col=mix(as,cc,con*(1.-pt));if(pt>0.)col=mix(col,vec3(.055)*(.7+.6*grain),pt*(.5+.5*st.y));
 float cr=max(b.b*smoothstep(.35,.6,c.g+(1.-con)*.12),a.b*.8*smoothstep(.52,.75,b.g))*(1.-pt);float seal=smoothstep(.55,.62,sh)*con;
 col*=1.-.62*cr;col=mix(col,vec3(.030),max(jn*.85,max(seam,tar)));col*=1.-.14*jsoft;
 // grass and moss in the joints
 float weed=smoothstep(.56,.74,c.g+.25*a.g)*jsoft*smoothstep(.3,.75,n1.b+.2*b.g)*(1.-inR*smoothstep(16.,6.,ax));
 // ---- runway paint
 float pw=0.;if(inR>0.){float e=${(R.Z0-R.Z1).toFixed(1)}-rz,z=min(rz,e);
  pw=bx(abs(ax-25.05)-.45,fx);
  float cz=mod(z-69.,50.);if(z>69.)pw=max(pw,bx(ax-.45,fx)*bx(abs(cz-15.)-15.,fz)*step(z,1310.));
  pw=max(pw,bx(abs(mod(ax,3.1)-1.55-.62)-.88,fx)*step(ax,24.8)*step(.7,ax)*bx(abs(z-21.)-15.,fz));
  pw=max(pw,bx(abs(ax-14.)-5.,fx)*bx(abs(z-430.)-30.,fz));
  float tz=z<225.?3.:z<520.?2.:1.;float tc=abs(mod(z-150.,150.)-11.25)-11.25;if(z>140.&&z<920.&&(z<290.||z>375.))pw=max(pw,bx(tc,fz)*bx(abs(mod(ax-9.,3.3)-.9)-.9,fx)*step(9.,ax)*step(ax,9.+tz*3.3));
  if(z>46.&&z<59.){vec2 q=vec2(rz<e?rx:-rx,z-48.)/vec2(8.4,9.);if(abs(q.x)<.5&&q.y>0.&&q.y<1.)pw=max(pw,smoothstep(.35,.65,textureLod(uDig,vec2(q.x*.98+.5,(rz<e?.5:0.)+.03+q.y*.45),clamp(log2(max(fx/8.4,fz/18.)*128.),0.,4.)).r));}}
 float rub=0.,oil=0.;if(inR>0.){float tk=texture2D(uD0,vec2(rx*.17,rz*.0023)).g,tk2=texture2D(uD0,vec2(rx*.61+.3,rz*.0061)).g;float z=min(rz,${(R.Z0-R.Z1).toFixed(1)}-rz);float env=smoothstep(130.,330.,z)*(1.-.85*smoothstep(750.,1300.,z));
  rub=clamp((exp(-pow((ax-4.6)/4.2,2.))*.95+.12)*env*1.5*smoothstep(.22,.78,tk*.65+tk2*.55)+exp(-pow((ax-4.4)/1.9,2.))*.22*tk,0.,1.);oil=exp(-ax*ax*.10)*.35*tk2;}
 float worn=smoothstep(.30,.62,b.g*.55+a.g*.25+a.a*.35-.05+rub*.25)*.72+cr*.5+jn*.8+ms;pw*=clamp(1.-worn,0.,1.)*(1.-pt);
 vec3 paint=vec3(.60,.585,.54)*(.75+.35*grain);
 if(vK.z>.5){paint=vec3(.50,.33,.05)*(.75+.35*grain);pw=clamp(1.05-worn*.9,0.,1.)*pav;pw*=smoothstep(0.,.10,vK.w)*smoothstep(1.,.90,vK.w)*.999;if(vK.z>.5&&abs(vK.w-.5)>.26&&con>.5)paint=vec3(.028);}
 col=mix(col,paint,pw*.92);col*=1.-.80*rub;col*=1.-oil;
 col=mix(col,vec3(.36,.345,.32)*(.6+.6*a.r),ms*.55*(1.-mc));col=mix(col,vec3(.07,.065,.06)*(.6+.8*a.r),mc);
 // roads and taxi lanes: worn wheel paths, mud brought in from the verge
 float mudE=smoothstep(-3.6,.2,sd+(c.g-.5)*5.)*(1.-inR)*smoothstep(.3,.7,b.g+.25);
 vec3 mud=mix(vec3(.105,.082,.058),vec3(.060,.047,.034),b.g)*(.7+.5*a.g);
 // ---- grass
 vec4 n2=n1;if(pav<1.)n2=texture2D(uD1,rt*P/5.3+.17);n1.ba=mix(n1.ba,vec2(.45),fk);n2.ba=mix(n2.ba,vec2(.45),fk);float gh=n1.b*.55+n2.b*.45;
 float bare=smoothstep(.52,.72,c.g*.62+lo*.38+(b.g-.5)*.3);vec3 gr=mix(vec3(.052,.060,.022),vec3(.135,.115,.055),smoothstep(.25,.8,n1.a*.45+c.g*.55));gr=mix(gr,vec3(.040,.052,.016),smoothstep(.6,.9,lo));gr*=.30+1.35*gh;
 float ruts=0.;if(pav<1.){float q=texture2D(uD0,P/vec2(47.,190.)).g;float t=abs(fract(P.x/17.+q*2.2)-.5)*17.;ruts=(ln(abs(t-.9),.24,fm)+.0)*smoothstep(.5,.62,lo+.1*c.g)*.9;}
 vec3 soil=mix(gr,mud*1.1,max(bare*(.75+.25*smoothstep(.6,.2,gh)),ruts));
 col=mix(col,mud,mudE*.75);col=mix(col,gr*1.15,weed*.8);col=mix(soil,col,pav);
 float cd=vK.x;vec3 cdirt=mix(vec3(.085,.068,.050),vec3(.15,.135,.115),smoothstep(.35,.8,a.g*.6+a.r*.5))*(.55+.7*b.g);col=mix(col,cdirt,cd);
 // ---- soot around burnt things
 float so=clamp(S.a*1.25*(.7+.5*b.g),0.,1.);col=mix(col,vec3(.018,.017,.016)*(.5+1.2*grain),so*.86);
 // ---- water: fills the low ground first and leaves it last
 // height of the slabs: long hollows down the lanes and along joints, broken only slightly by fine detail
 float hA=texture2D(uD0,P/vec2(26.,118.)+.13).g,hB=texture2D(uD0,P/vec2(61.,230.)+.57).g;if(fk>0.)hA=mix(hA,vN(P/vec2(17.,70.)+.4)*.8+.1,fk);hB=mix(hB,vN(P/vec2(43.,160.)+5.)*.8+.1,max(fk,.3));
 float H=mix(lo*.62+c.g*.38,hA*.56+hB*.34+c.g*.10,pav)+(b.g-.5)*.07;H+=inR*(.05*smoothstep(26.,2.,ax)-.04*rub)+(st.x-.5)*.05*con-.045*jsoft-.05*cr-.12*mc-ruts*.16;
 float lv=.27+uWet*.185;float wetK=smoothstep(.02,.35,uWet);float pud=smoothstep(lv+.014,lv-.030,H)*wetK,mar=smoothstep(lv+.125,lv-.01,H)*wetK;
 float gk=smoothstep(.62,.25,gh)*mix(smoothstep(.40,.30,lo),1.,ruts)*.85;pud*=mix(gk,1.,pav);mar*=mix(gk,1.,pav);pud=max(pud*(1.-cd),vK.y);mar=max(mar*(1.-cd),pud);
 float damp=clamp(uWet*1.5+(.5-H)*1.6*smoothstep(0.,.2,uWet)-.10,0.,1.);gFilm=smoothstep(.45,.95,uWet+(.5-H)*.45)*pav*(1.-cd)*(1.-mudE*.6);
 col*=mix(1.,mix(.60,.40,max(con*(1.-pw),1.-pav)),damp);col*=1.-.30*mar;col=mix(col,col*.7+vec3(.004,.0038,.0032),pud*.85);
 float dryR=mix(.93,mix(.90,.80,con)-.14*rub-.10*pw,pav);gRo=mix(dryR,mix(.80,.60,pav),damp);gRo=mix(gRo,.235+.13*a.r+.10*b.g-.05*rub-.05*pw,gFilm);gRo=mix(gRo,.16,mar*.75);gRo*=1.-.42*gFilm*smoothstep(25.,260.,dist);gRo=mix(gRo,.035,pud);gRo=mix(gRo,.9,weed*(1.-pud)*.8);
 // ---- normal
 float near=exp(-dist*.02);vec2 nd=(n1.xy-.5)*2.;vec2 n=nd*mix(.8,.62,pav)*(1.-gFilm*.72);
 n+=(n2.xy-.5)*.5*(1.-pav);n+=(st-.5)*.010*con;
 if(jd.x<.4)n.x+=sign(gf.x-.5)*jx*-.16*near;if(jd.y<.4)n.y+=sign(gf.y-.5)*jz*.16*near;
 float gv=1.-${low?'smoothstep(.003,.009,fz)':'smoothstep(.006,.018,fz)'};n.y+=inR*(1.-pt)*gv*.30*cos(rz*165.);
 n*=1.-pud*.985;
 vec2 rp=uRain>.02&&dist<150.&&pud+gFilm>.01?rip(P,uTime)*uRain*exp(-dist*.030)*(pud*.42+gFilm*.10*(1.-pud)):vec2(0.);
 float wv=uWind.x*.0016;vec2 w1=vec2(0.);if(pud>0.)w1=texture2D(uD0,P/3.1+uTime*.05*uWind.xz*.2).ga-texture2D(uD0,P/2.3-uTime*.03*uWind.zx*.2+.3).ga;n+=rp+w1*wv*pud;
 gN=normalize(vWN+vec3(n.x,0.,n.y));gPud=pud;gAO=LM.a*(1.-.5*max(jn,cr*.7))*mix(.55+.45*smoothstep(.0,.6,gh),1.,pav);
 gLit=uLC[0]*LM.r+uLC[1]*LM.g+uLC[2]*LM.b;
 diffuseColor.rgb=max(col,vec3(0.));}`;
