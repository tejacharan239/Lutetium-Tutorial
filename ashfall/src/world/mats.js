// Materials of the world module: all metre-scaled, driven by two tiling textures generated once on the GPU, no fog (atmos does it).
import * as THREE from 'three';

const TILE=/*glsl*/`
float H(vec2 p,float n){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+n*.013);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float V(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i,n),H(i+vec2(1,0),n),f.x),mix(H(i+vec2(0,1),n),H(i+vec2(1,1),n),f.x),f.y);}
float F(vec2 p,float n){float a=.5,s=0.,w=0.;for(int i=0;i<5;i++){s+=a*V(p,n);w+=a;a*=.55;n*=2.;p+=.137;}return s/w;}
float C(vec2 p,float n){p+=(vec2(F(p,8.),F(p+.5,8.))-.5)*.06;p*=n;vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),q=i+o;vec2 r=o+vec2(H(q,n),H(q+19.7,n))*.9-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}
`;
// R fbm (6 cells), G fine grain, B crack lines (1 on the crack), A soft blotches. Second texture: ripple normal in RG, height in B.
function bake(renderer,size,frag){const rt=new THREE.WebGLRenderTarget(size,size,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,depthBuffer:false,anisotropy:Math.min(8,renderer.capabilities.getMaxAnisotropy())});
  const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:TILE+'varying vec2 v;void main(){'+frag+'}'}),q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;
  const old=renderer.getRenderTarget();renderer.setRenderTarget(rt);renderer.render(q,new THREE.Camera());renderer.setRenderTarget(old);m.dispose();q.geometry.dispose();return rt.texture}

function atlas(){ // 8 panels 512x256 : 0-2 road message signs, 3-7 advertising
  const c=document.createElement('canvas');c.width=1024;c.height=1024;const x=c.getContext('2d'),P=(i,f)=>{x.save();x.beginPath();x.rect((i&1)*512,(i>>1)*256,512,256);x.clip();x.translate((i&1)*512,(i>>1)*256);f();x.restore()},T=(s,X,Y,z,col,w=700,al='center')=>{x.fillStyle=col;x.font=`${w} ${z}px "Helvetica Neue",Arial,sans-serif`;x.textAlign=al;x.textBaseline='middle';x.fillText(s,X,Y,470)};
  const led=(a,b)=>()=>{x.fillStyle='#0b0b0a';x.fillRect(0,0,512,256);T(a,256,88,74,'#ffab2e',800);T(b,256,172,62,'#ffab2e',800);x.fillStyle='rgba(8,8,7,.55)';for(let i=0;i<512;i+=6)x.fillRect(i,0,2,256);for(let i=0;i<256;i+=6)x.fillRect(0,i,512,2)};
  P(0,led('EVACUATE','ALL LANES OUT'));P(1,led('CITY CENTRE','CLOSED'));P(2,()=>{x.fillStyle='#0c4a2c';x.fillRect(0,0,512,256);x.strokeStyle='#dfe6e0';x.lineWidth=7;x.strokeRect(10,10,492,236);T('Harbour Bridge',40,80,58,'#eef3ee',600,'left');T('Airport  3 km',40,168,58,'#eef3ee',600,'left');T('\u2191',462,125,110,'#eef3ee',700)});
  const g=(a,b,h=0)=>{const G=x.createLinearGradient(0,0,h?0:512,h?256:200);G.addColorStop(0,a);G.addColorStop(1,b);x.fillStyle=G;x.fillRect(0,0,512,256)};
  P(3,()=>{g('#0b1d33','#345f86',1);x.fillStyle='#e9d9b8';x.beginPath();x.arc(395,112,62,0,7);x.fill();T('NORDLYS',36,96,72,'#f3f1ea',300,'left');T('Hotels in the quiet',36,158,32,'#c9d6e2',400,'left')});
  P(4,()=>{g('#7a1712','#c2412a');T('Kaffe',60,128,150,'#f6e7d2',800,'left')});P(5,()=>{g('#d9d5cc','#b9b3a6');T('meridian',256,110,96,'#22201c',300);T('watches since 1911',256,184,30,'#4a463f',400)});
  P(6,()=>{g('#10241c','#1f5a42',1);T('Opera season',36,92,64,'#efe3c4',500,'left');T('opens in October',36,160,40,'#a8c4b4',400,'left');x.strokeStyle='#c8a45a';x.lineWidth=5;for(let i=0;i<9;i++){x.beginPath();x.arc(440,300,60+i*22,3.1,6.2);x.stroke()}});P(7,()=>{g('#1b1a1e','#3a3440');T('FLYT',256,118,150,'#e8e4ee',900);T('the electric estate',256,206,32,'#a9a2b6',400)});
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
function leafTex(){const S=256,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');let a=7;const r=()=>(a=(a*16807)%2147483647)/2147483647;
  for(let t=0;t<15;t++){const th=t/15*6.283+r()*.4,R=70+r()*50,cx=128+Math.cos(th)*R*.45,cy=128+Math.sin(th)*R*.45;x.strokeStyle='rgb(38,30,20)';x.lineWidth=1.6;x.beginPath();x.moveTo(128,128);x.lineTo(128+Math.cos(th)*R,128+Math.sin(th)*R);x.stroke();
    for(let i=0;i<34;i++){const k=.15+.85*r(),g=.5+r()*.75,l=5.5+r()*6,sp=9+r()*13,s=r()<.5?-1:1;x.save();x.translate(128+Math.cos(th)*R*k-Math.sin(th)*sp*s*r(),128+Math.sin(th)*R*k+Math.cos(th)*sp*s*r());x.rotate(th+s*(.5+r()*.8));x.fillStyle=`rgb(${74*g|0},${88*g|0},${38*g|0})`;x.beginPath();x.ellipse(0,0,l,l*.4,0,0,7);x.fill();x.restore()}}
  const d=x.getImageData(0,0,S,S);for(let i=0;i<d.data.length;i+=4)if(d.data[i+3]<8){d.data[i]=62;d.data[i+1]=74;d.data[i+2]=33}
  // mip levels with the alpha coverage kept, so crowns do not thin out with distance
  const t=new THREE.CanvasTexture(c);x.putImageData(d,0,0);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}

// Sky seen by a reflection inside a street canyon: rays that hit the facades return dim masonry and a few lit windows instead of bright sky.
const CANYON=/*glsl*/`
float canyonOcc(vec3 rw,vec2 N,float u,float hw,float H,float rough,vec2 P,out vec3 wall){float s=dot(rw.xz,N),d=(hw-sign(s)*u)/max(abs(s),1e-3),h=d*rw.y,a=dot(rw.xz,vec2(N.y,-N.x))*d+P.y;
 vec2 c=vec2(a/9.,h/4.);float hs=H*(.55+.9*fract(sin(floor(a/38.)*12.9898+sign(s)*3.)*43758.5));float occ=smoothstep(hs*.86,hs*1.1+4.,h);
 vec2 q=floor(c);float r=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453),fw=clamp(1.-max(fwidth(c.x),fwidth(c.y)),0.,1.);
 vec2 e=abs(fract(c)-.5);float win=step(.9,r)*smoothstep(.42,.25,e.x)*smoothstep(.4,.2,e.y);
 wall=vec3(.030,.027,.026)+vec3(1.3,.72,.34)*mix(.02,win,fw*(1.-rough));return occ;}
`;
const patch=(m,key,fn)=>{m.onBeforeCompile=s=>{fn(s)};m.customProgramCacheKey=()=>'world-'+key;return m};
const rep=(s,k,a,b)=>{s[k]=s[k].replace(a,b)};

export function buildMaterials(ctx){
  const R=ctx.renderer,size=ctx.q.detail>0?1024:512;
  const tN=bake(R,size,'float f=F(v,6.);gl_FragColor=vec4(f,mix(V(v,256.),V(v+.3,128.),.45),1.-smoothstep(.0,.09,C(v,9.))*(.45+.55*smoothstep(.35,.55,F(v+.2,5.))),smoothstep(.22,.78,F(v+.61,4.)));');
  const tW=bake(R,512,'float e=1./512.;float a=F(v,14.),b=F(v+vec2(e,0),14.),c=F(v+vec2(0,e),14.);gl_FragColor=vec4(clamp((a-b)*9.+.5,0.,1.),clamp((a-c)*9.+.5,0.,1.),a,1.);');
  const U={tN:{value:tN},tW:{value:tW},uTime:ctx.uniforms.uTime};const std=o=>new THREE.MeshStandardMaterial(o),bind=s=>{Object.assign(s.uniforms,U)};
  const BUMP=`vec3 bumpN(vec3 n,vec3 p,float h){vec3 dx=dFdx(p),dy=dFdy(p);vec3 a=cross(dy,n),b=cross(n,dx);float d=dot(dx,a);vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(d)*n-g);}\n`;

  // ---------------------------------------------------------------- structural members (instanced unit boxes / cylinders)
  const struct=cable=>patch(std({roughness:.8,metalness:0,side:cable?THREE.DoubleSide:THREE.FrontSide}),'struct'+(cable?1:0),s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst;varying vec4 vI;varying vec3 vL,vLN,vW;varying float vSeed;');
    rep(s,'vertexShader','#include <begin_vertex>',`#include <begin_vertex>
      vec3 scl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vI=aInst;vL=position*scl;vLN=normal;vSeed=fract(dot(instanceMatrix[3].xyz,vec3(.137,.211,.173)));
      // never thinner than about a pixel: thin members and wires do not break up at distance
      vec4 cW=modelMatrix*instanceMatrix*vec4(position,1.);float dCam=distance(cameraPosition,cW.xyz);if(scl.z>scl.x*3.&&scl.z>scl.y*3.&&scl.x<.7)transformed.xy*=max(1.,dCam*${cable?'.00075':'.0006'}/min(scl.x,scl.y));`);
    rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN;uniform float uTime;varying vec4 vI;varying vec3 vL,vLN,vW;varying float vSeed;float gR,gM,gB;'+BUMP);
    rep(s,'fragmentShader','#include <color_fragment>',`vec3 an=abs(vLN);vec2 uvS=(an.x>.7?vL.zy:an.y>.7?vL.xz:vL.xy)+vSeed*37.;vec4 n1=texture2D(tN,uvS*.083),n2=texture2D(tN,uvS*.61+.3);int st=int(vI.w+.5);vec3 al=vI.rgb;gR=.8;gM=0.;gB=0.;vec3 em=vec3(0);
      if(st==0){float str=texture2D(tN,vec2(uvS.x*.21,vW.y*.017+vSeed)).r;al*=.62+.55*n1.a;al*=mix(1.,.55,smoothstep(.48,.72,str)*(1.-an.y));al*=.86+.28*n2.g;al=mix(al,al*.35,n2.b*.35);
        vec2 j=abs(fract(uvS/vec2(3.6,2.4))-.5);vec2 f=fwidth(uvS/vec2(3.6,2.4));al*=1.-.35*max(smoothstep(.5-f.x-.006,.5,j.x)*(1.-smoothstep(.1,.4,f.x)),smoothstep(.5-f.y-.008,.5,j.y)*(1.-smoothstep(.1,.4,f.y)));gR=.93;gB=n2.r*.02+n2.g*.004;}
      else if(st==1||st==2){float sk=texture2D(tN,vec2(uvS.x*.9+uvS.y*.05,vW.y*.045)).r,ru=smoothstep(st==1?.6:.3,st==1?.86:.56,n1.a*.34+n2.r*.42+sk*.28+n1.b*.1);vec3 rc=mix(vec3(.12,.052,.022),vec3(.055,.026,.014),n2.r);
        al*=(.7+.45*n1.r)*(1.-.4*smoothstep(.45,.75,sk));al=mix(al,al*vec3(.62,.45,.34),smoothstep(.42,.62,n1.a*.34+n2.r*.42+sk*.28)*(st==1?.7:1.));al=mix(al,rc*(.7+.6*n2.g),ru*(st==1?.85:1.));gR=mix(.42,.92,ru);gM=mix(.35,.1,ru);gB=ru*n2.r*.006;}
      else if(st==3){em=vI.rgb*(vI.g>.5?9.:7.);al*=.2;}
      else if(st==6){float bl=smoothstep(.25,.6,sin(uTime*3.2+vSeed*40.));em=vI.rgb*(1.2+16.*bl);al*=.2;}
      else if(st==4){vec2 g=uvS/vec2(1.5,3.2);vec2 e=abs(fract(g)-.5),f=fwidth(g);float fr=max(smoothstep(.46-f.x,.47,e.x),smoothstep(.44-f.y,.46,e.y));vec2 c=floor(g/vec2(3.,1.));float h=fract(sin(dot(c,vec2(12.9,78.2))+vSeed*50.)*43758.5);float br=step(.82,fract(h*17.));al=mix(al*.35,vec3(.09),fr);gR=mix(br>.5?.6:.09,.5,fr);gM=.1;em=vec3(1.,.66,.34)*step(.72,h)*(1.-fr)*(.35+.5*n1.a)*(1.-br);}
      else{al*=.7+.6*n1.a;gR=.72;gM=.1;}
      float up=smoothstep(.35,.95,normalize(cross(dFdx(vW),dFdy(vW))).y);if(st!=3&&st!=6)al=mix(al,vec3(.115,.105,.095)*(.7+.6*n1.r),up*.55*smoothstep(.3,.65,n1.a));
      diffuseColor.rgb=al;`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=gR;');rep(s,'fragmentShader','#include <metalnessmap_fragment>','float metalnessFactor=gM;');
    if(!cable)rep(s,'fragmentShader','#include <normal_fragment_maps>','if(gB>0.)normal=bumpN(normal,-vViewPosition,gB);');
    rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=em;')});

  // ---------------------------------------------------------------- props: vertex colour + aPBR, per-instance tint and state (0 off, 1..2 burnt, 2 lights on)
  const prop=patch(std({vertexColors:true}),'prop',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst,aPBR;varying vec4 vI,vQ;varying vec3 vL,vW,vNW;');
    rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvI=aInst;vQ=aPBR;vec3 scl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=position*scl;vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vNW=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*(objectNormal/(scl*scl)));');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN;varying vec4 vI,vQ;varying vec3 vL,vW,vNW;float gR,gM;');
    rep(s,'fragmentShader','#include <color_fragment>',`vec3 al=vColor*mix(vec3(1.),vI.rgb,vQ.w);gR=vQ.x;gM=vQ.y;vec2 q=vL.xz*.31+vL.y*.23+vI.rg*3.;vec4 n1=texture2D(tN,q),n2=texture2D(tN,vec2(vL.z+vL.x,vL.y)*.9);
      float burnt=step(.99,vI.w)*step(vI.w,1.95),up=smoothstep(.3,.95,vNW.y);
      if(burnt>.5){float k=n1.a*.6+n2.r*.5;al=mix(vec3(.012,.011,.011),mix(vec3(.115,.045,.018),vec3(.19,.17,.155),smoothstep(.62,.85,n2.r+up*.12)),smoothstep(.42,.72,k))*(vQ.w>.5?1.:.55);gR=.94;gM=.12;}
      else{al*=mix(.82,1.08,n1.r);float low=smoothstep(.95,.1,vL.y);al=mix(al,vec3(.085,.075,.065),low*.4*n2.a+up*smoothstep(.35,.8,n1.a)*.38);gR=clamp(gR+up*n1.a*.22+low*.2,0.,1.);if(vQ.x>.9)al*=.75+.5*n2.g;}
      diffuseColor.rgb=al;`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=gR;');rep(s,'fragmentShader','#include <metalnessmap_fragment>','float metalnessFactor=gM;');
    rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=vColor*vQ.z*step(1.95,vI.w);')});

  // ---------------------------------------------------------------- ground
  const VG='attribute vec4 aA,aB;attribute vec3 aP;varying vec4 vA,vB;varying vec3 vP,vNg,vWp;';
  const ground=patch(std({roughness:.9}),'ground',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\n'+VG);rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvA=aA;vB=aB;vP=aP;vNg=normal;vWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    rep(s,'fragmentShader','#include <common>',`#include <common>
uniform sampler2D tN,tW;uniform float uTime;varying vec4 vA,vB;varying vec3 vP,vNg,vWp;float gR,gH,gPud;vec2 gN;${CANYON}${BUMP}
float cov(float d,float w,float f){return clamp((w+f*.5-abs(d))/f,0.,1.)*min(1.,2.*w/f);}
float per(float x,float p,float w,float f){return f>p*.7?2.*w/p:cov((fract(x/p+.5)-.5)*p,w,f);}
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 asphalt(vec2 P,vec4 na,vec4 nb,vec4 nc){gR=.86;float g=texture2D(tN,P*1.9).g;vec3 c=vec3(.07,.07,.072)*(.62+.6*nc.a)*(.78+.42*na.r)*(.72+.56*g);
 float cr=max(texture2D(tN,P/27.+.1).b*smoothstep(.45,.75,na.a),texture2D(tN,P/6.1).b*smoothstep(.66,.8,nb.a*.55+na.r*.45));c=mix(c,vec3(.02),cr*.6);gH=g*.004-cr*.004+nb.r*.004;gR-=.1*na.a;return c;}`);
    rep(s,'fragmentShader','#include <color_fragment>',`
 int ty=int(vB.x+.5);vec2 P=vP.xy;vec4 na=texture2D(tN,P/41.),nb=texture2D(tN,P/9.7+.37),nc=texture2D(tN,P/233.);float W=vA.w,lat=vA.x,fl=fwidth(lat)+1e-4,fa=fwidth(vA.y)+1e-4;vec3 c;gPud=0.;gN=vec2(0);gH=0.;
 float edge=W-abs(lat);
 if(ty<=2){c=asphalt(P,na,nb,nc);
  if(ty>0){float lw=ty==1?3.4:3.5,lx=ty==1?(lat+W-.5)/lw:lat/lw,ff=1.-smoothstep(1.2,3.5,fa),lf=1.-smoothstep(.8,2.4,fl);
   vec2 cell=vec2(floor(lx),floor(vA.y/11.+hsh(vec2(floor(lx),W))));float h=hsh(cell+floor(P/300.));c*=mix(1.,h<.13?.55:h<.2?1.45:1.,ff*lf); // utility cuts
   float t=fract(lx);float tr=exp(-pow((t-.27)*7.,2.))+exp(-pow((t-.73)*7.,2.));c*=1.-.24*tr*lf;gR-=.16*tr*lf;c*=1.-.45*exp(-pow((t-.5)*9.,2.))*smoothstep(.4,.8,na.r+nb.a*.3)*lf;
   vec2 mc=vec2(lat-(floor(lx)+.5)*lw+(ty==1?W-.5:0.),mod(vA.y+h*7.,23.)-11.5);float md=length(mc);if(hsh(vec2(floor(lx),floor((vA.y+h*7.)/23.)))<.3){float r=1.-smoothstep(.36-fl,.37+fl,md);c=mix(c,vec3(.05,.045,.04)*(.7+.6*step(.5,fract(md*12.))),r*ff);gR=mix(gR,.55,r*ff);c=mix(c,vec3(.02),(smoothstep(.36,.38,md)-smoothstep(.55,.7,md))*ff*.6);}
   float wear=smoothstep(.2,.55,nb.r+.25*texture2D(tN,P*.7).g-.1),mk=0.;float d0=vA.y,d1=vA.z,body=smoothstep(7.,7.1,d0)*smoothstep(7.,7.1,d1);
   if(ty==1){float k=floor(lx+.5);float inr=step(.5,k)*step(k,4.5);mk=per(lat+W-.5,lw,.065,fl)*inr*(fa>9.?.27:cov((fract(d0/12.)-.5)*12.,1.6,fa));mk=max(mk,cov(edge-.42,.07,fl));mk*=body;}
   else{float dy=max(cov(lat-.13,.05,fl),cov(lat+.13,.05,fl))*body*step(5.,W);c=mix(c,vec3(.46,.29,.03),dy*wear*.8);mk=cov(edge-.35,.06,fl)*body;}
   float dm=min(d0,d1);mk=max(mk,cov(dm-3.1,1.55,fa)*per(lat,1.1,.27,fl)*step(.35,edge));mk=max(mk,cov(dm-6.2,.22,fa)*step(.3,edge));
   c=mix(c,vec3(.5,.49,.46),mk*wear*.82);gR=mix(gR,.62,mk*wear);
   c*=mix(.62,1.,smoothstep(.0,.9,edge)); }
  float low=smoothstep(1.7,.1,edge)*step(.5,vB.x);gPud=smoothstep(.555,.655,nc.a*.34+na.a*.36+nb.r*.16+low*.16)*step(.5,vNg.y);
  c*=mix(1.,.55,smoothstep(.42,.6,nc.a*.34+na.a*.36+nb.r*.16+low*.16));gR=mix(gR,.62,smoothstep(.42,.6,nc.a*.34+na.a*.36+nb.r*.16));}
 else if(ty==3||ty==7){float z=ty==3?.9:1.7;vec2 g=vec2(lat,vA.y)/vec2(z,z*(ty==3?1.:1.5));g.x+=ty==7?.5*step(.5,fract(floor(g.y)*.5)):0.;vec2 f=fwidth(g);float ff=1.-smoothstep(.25,.7,max(f.x,f.y));vec2 e=abs(fract(g)-.5);
  c=(ty==3?vec3(.185,.178,.165):vec3(.21,.19,.16))*(.66+.5*na.r)*(.8+.4*nc.a);c*=mix(1.,.8+.4*hsh(floor(g)),ff);float j=max(smoothstep(.485-f.x,.495,e.x),smoothstep(.485-f.y,.495,e.y));c*=1.-.6*j*ff;c*=.84+.32*texture2D(tN,P*1.3).g;gH=-j*.01*ff;gR=.84;
  c=mix(c,vec3(.03,.028,.026),smoothstep(.6,.75,nb.a*.5+na.a*.5)*.6);gPud=smoothstep(.7,.76,nc.a*.35+na.a*.45+nb.r*.2);}
 else if(ty==6){vec2 g=vec2(lat,vA.y)/vec2(.24,.16);g.x+=.5*step(.5,fract(floor(g.y)*.5));vec2 f=fwidth(g);float ff=1.-smoothstep(.3,.9,max(f.x,f.y));vec2 e=abs(fract(g)-.5);float j=max(smoothstep(.36,.5,e.x),smoothstep(.34,.5,e.y));
  c=vec3(.13,.12,.108)*(.62+.6*na.r)*mix(.82,(.7+.6*hsh(floor(g)))*(1.-.7*j),ff);gH=-j*.03*ff;gR=.78;gPud=smoothstep(.68,.74,nc.a*.35+na.a*.45+nb.r*.2);}
 else if(ty==4){float g=texture2D(tN,P*.55).g,t=smoothstep(.38,.68,na.a*.55+nb.r*.45);c=mix(vec3(.052,.06,.022),vec3(.105,.082,.05),t)*(.55+.9*g);c=mix(c,vec3(.02,.018,.016),smoothstep(.62,.72,nc.a*.5+nb.a*.5));gH=g*.05;gR=.97;}
 else{float t=smoothstep(.4,.6,na.a);c=mix(vec3(.12,.112,.1),vec3(.062,.06,.058),t)*(.6+.7*nb.r)*(.75+.5*texture2D(tN,P*.8).g);c=mix(c,vec3(.02),nb.b*.4);gR=.92;gH=nb.r*.02;}
 if(ty>=3&&ty!=5){float k=smoothstep(.3+fl,.3,edge);c=mix(c,vec3(.27,.26,.24)*(.7+.5*nb.r),k*step(.5,vNg.y)*(1.-smoothstep(.2,.5,fl)));}
 if(ty>=3)c=mix(c,vec3(.15,.142,.132)*(.8+.4*nb.g),smoothstep(.5,.85,nb.a*.5+nc.a*.5)*.4); // ash fall
 if(vNg.y<.5){vec4 s=texture2D(tN,vec2(P.x+P.y,vWp.y)*.31);c=vec3(.2,.185,.16)*(.5+.8*s.r);c*=mix(.3,1.,smoothstep(-2.3,-1.4,vWp.y+s.a*.5));vec2 g=vec2(P.x+P.y,vWp.y*2.2);c*=1.-.5*step(.44,abs(fract(g.y)-.5));gR=mix(.4,.9,smoothstep(-2.3,-1.4,vWp.y));gPud=0.;}
 gPud*=1.-smoothstep(500.,1400.,length(vViewPosition))*.5;c=mix(c,vec3(.016,.015,.014),gPud*.85);gR=mix(gR,.045,gPud);gH*=1.-gPud;diffuseColor.rgb=c;`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=clamp(gR,.04,1.);');
    rep(s,'fragmentShader','#include <normal_fragment_maps>',`float nd=length(vViewPosition);if(gH!=0.&&nd<260.)normal=normalize(mix(normal,bumpN(normal,-vViewPosition,gH),1.-smoothstep(120.,260.,nd)));
 if(gPud>.01){vec2 rp=(texture2D(tW,vP.xy*.19+uTime*vec2(.011,.017)).rg-.5)*.05*gPud;normal=normalize(normal+(viewMatrix*vec4(rp.x,0.,rp.y,0.)).xyz);}`);
    rep(s,'fragmentShader','#include <aomap_fragment>',canyonAO('roughnessFactor'))});

  // ---------------------------------------------------------------- water
  const water=patch(std({color:0x0a0f0d,roughness:.07}),'water',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\n'+VG);rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvA=aA;vB=aB;vP=aP;vNg=normal;vWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN,tW;uniform float uTime;varying vec4 vA,vB;varying vec3 vP,vNg,vWp;'+CANYON);
    rep(s,'fragmentShader','#include <color_fragment>',`vec4 sc=texture2D(tN,vP.xy/61.+uTime*vec2(.0009,.0021)),sd=texture2D(tN,vP.xy/7.3+uTime*vec2(.004,.009));float scum=smoothstep(.62,.8,sc.a*.6+sd.r*.45);diffuseColor.rgb=mix(vec3(.011,.017,.014),vec3(.06,.055,.045),scum*.5);`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float dW=length(vViewPosition),roughnessFactor=.055+.17*smoothstep(60.,1100.,dW)+scum*.25;');
    rep(s,'fragmentShader','#include <normal_fragment_maps>',`vec2 w1=texture2D(tW,vP.xy/34.+uTime*vec2(.012,.021)).rg-.5,w2=texture2D(tW,vP.yx/11.+uTime*vec2(-.027,.016)).rg-.5,w3=texture2D(tW,vP.xy/3.1+uTime*vec2(.05,-.06)).rg-.5;
 vec2 ww=(w1*.34+w2*.26+w3*.16*(1.-smoothstep(40.,220.,dW)))*(1.-.45*smoothstep(150.,1500.,dW));normal=normalize((viewMatrix*vec4(ww.x,1.,ww.y,0.)).xyz);`);
    rep(s,'fragmentShader','#include <aomap_fragment>',canyonAO('roughnessFactor'))});
  function canyonAO(r){return`{vec3 rw=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);rw.y=abs(rw.y);vec2 N=vec2(cos(vP.z),-sin(vP.z)),wl;vec3 wall;float occ=canyonOcc(rw,N,clamp(vB.y,-vB.z+2.,vB.z-2.),vB.z,vB.w,${r},vP.xy,wall);
 float ndv=clamp(dot(normal,normalize(vViewPosition)),0.,1.),F=(.03+.97*pow(1.-ndv,5.))*pow(1.-${r},2.);if(abs(vB.y)>vB.z+8.)occ=1.;reflectedLight.indirectSpecular=mix(wall*F,reflectedLight.indirectSpecular,occ);
 float u=clamp(abs(vB.y),0.,vB.z-1.),sv=1.-.5*(atan(vB.w*.8/(vB.z-u))+atan(vB.w*.8/(vB.z+u)))/1.5708;if(abs(vB.y)>vB.z)sv=max(.3,sv);reflectedLight.indirectDiffuse*=mix(.72,1.,sv);}`}

  // ---------------------------------------------------------------- cheap skyline boxes (u > 290 m and far field)
  const sky=patch(std({roughness:.8}),'sky',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst;varying vec4 vI;varying vec3 vL,vLN;');rep(s,'vertexShader','#include <begin_vertex>','#include <begin_vertex>\nvec3 scl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vI=aInst;vL=vec3(position.x,position.y+.5,position.z)*scl;vLN=normal;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN;varying vec4 vI;varying vec3 vL,vLN;float gW;');
    rep(s,'fragmentShader','#include <color_fragment>',`vec2 u=abs(vLN.x)>.5?vL.zy:vL.xy;vec2 g=u/vec2(3.4,3.7)+vI.w*91.;vec2 f=fwidth(g),e=abs(fract(g)-.5);float ff=1.-smoothstep(.35,.9,max(f.x,f.y)),sd=step(abs(vLN.y),.5);float win=(1.-smoothstep(.3,.3+f.x+.02,e.x))*(1.-smoothstep(.3,.3+f.y+.02,e.y));gW=mix(.36,win,ff)*sd;
      vec3 c=vI.rgb*(.7+.6*texture2D(tN,u*.013+vI.w).a);c=mix(c,vec3(.03,.034,.04),gW*.85);if(sd<.5)c=vec3(.075,.07,.066)*(.6+.8*texture2D(tN,vL.xz*.05+vI.w).r);diffuseColor.rgb=c;
      float h=fract(sin(dot(floor(g),vec2(12.9898,78.233))+vI.w*17.)*43758.5453),lit=step(.972,h);vec3 em=vec3(1.,.58,.27)*mix(.008,win*lit,ff)*sd*.42;`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=mix(.9,.3,gW);');rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=em;')});

  // ---------------------------------------------------------------- decals
  const dv=`attribute vec4 aInst;varying vec4 vI;varying vec2 v;varying vec2 vP;void main(){vI=aInst;v=uv*2.-1.;vP=instanceMatrix[3].xz*.13;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);p.y+=.035;gl_Position=projectionMatrix*viewMatrix*p;}`;
  const off={transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-60};
  const scorch=new THREE.ShaderMaterial({...off,uniforms:U,vertexShader:dv,fragmentShader:`uniform sampler2D tN;varying vec4 vI;varying vec2 v,vP;void main(){float r=length(v);float n=texture2D(tN,v*.27+vP).a,m=texture2D(tN,v*.9+vP).r;float a=smoothstep(1.,.25,r+(n-.5)*.75)*(.55+.6*m);gl_FragColor=vec4(.0085,.008,.0078,clamp(a*vI.w,0.,.97));}`});
  const glow=new THREE.ShaderMaterial({...off,blending:THREE.AdditiveBlending,uniforms:U,vertexShader:dv,fragmentShader:`uniform sampler2D tN;varying vec4 vI;varying vec2 v,vP;void main(){float r=dot(v,v);float a=pow(max(0.,1.-r),2.2)*(.6+.6*texture2D(tN,v*.6+vP).r);gl_FragColor=vec4(vI.rgb*vI.w*a*.42,1.);}`});
  // ---------------------------------------------------------------- signs
  const map=atlas(),panel=patch(std({map,roughness:.45,side:THREE.DoubleSide,emissive:0xffffff,emissiveMap:map}),'panel',s=>{rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst;varying float vE;');
    rep(s,'vertexShader','#include <uv_vertex>','#include <uv_vertex>\nvE=aInst.w;{vec2 o=vec2(mod(aInst.x,2.),floor(aInst.x*.5));vec2 w=(uv*vec2(.5,.25)+vec2(o.x*.5,.75-o.y*.25));vMapUv=w;vEmissiveMapUv=w;}');
    rep(s,'fragmentShader','#include <common>','#include <common>\nvarying float vE;');rep(s,'fragmentShader','#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vE*(gl_FrontFacing?1.6:0.);if(!gl_FrontFacing)diffuseColor.rgb=vec3(.03);')});
  // ---------------------------------------------------------------- leaves
  const leaf=patch(std({map:leafTex(),alphaTest:.33,side:THREE.DoubleSide,roughness:.85,vertexColors:true}),'leaf',s=>{rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst;');rep(s,'vertexShader','#include <color_vertex>','#include <color_vertex>\nvColor.rgb*=aInst.rgb;');
    rep(s,'fragmentShader','#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;','float faceDirection = 1.0;'))});
  return{struct:struct(false),cable:struct(true),prop,ground,water,sky,scorch,glow,panel,leaf,textures:{noise:tN,ripple:tW}}}
