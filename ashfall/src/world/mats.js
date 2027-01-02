// Materials of the world module: all metre-scaled, driven by two tiling textures generated once on the GPU, no fog (atmos does it).
import * as THREE from 'three';

const TILE=/*glsl*/`
float H(vec2 p,float n){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+n*.013);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float V(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i,n),H(i+vec2(1,0),n),f.x),mix(H(i+vec2(0,1),n),H(i+vec2(1,1),n),f.x),f.y);}
float F(vec2 p,float n){float a=.5,s=0.,w=0.;for(int i=0;i<5;i++){s+=a*V(p,n);w+=a;a*=.55;n*=2.;p+=.137;}return s/w;}
float C(vec2 p,float n){p+=(vec2(F(p,8.),F(p+.5,8.))-.5)*.06;p*=n;vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),q=i+o;vec2 r=o+vec2(H(q,n),H(q+19.7,n))*.9-f;float d=dot(r,r);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}
`;
// R fbm (6 cells), G fine grain, B crack lines (1 on the crack), A soft blotches. Second texture: ripple normal in RG, height in B.
function bake(renderer,size,frag,an){const rt=new THREE.WebGLRenderTarget(size,size,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,depthBuffer:false,anisotropy:Math.min(an,renderer.capabilities.getMaxAnisotropy())});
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

// The mark a low jet leaves on the water (src/game/wash.js): points along its path, newest first. xy: slope, z: foam.
const WAKE=/*glsl*/`
vec3 wake(vec2 p,float n,float m){float best=1e9,S=0.,A=0.,R=0.;vec2 E=vec2(0.);for(int i=0;i<13;i++){vec4 a=uWk[i],b=uWk[i+1];if(b.z<=0.&&a.z<=0.)continue;vec2 d=b.xy-a.xy,q=p-a.xy;float L=dot(d,d);if(L<.01||L>9e3)continue;float t=clamp(dot(q,d)/L,0.,1.);vec2 e=q-d*t;float r=length(e);if(r<best){best=r;S=mix(a.z,b.z,t);A=mix(a.w,b.w,t);E=e;}}
 if(best>60.||S<=.001)return vec3(0.);float w=3.+A*8.5,e0=(best-w*(.85+.5*(n-.5)))/(1.2+A*2.2),ed=exp(-e0*e0),in0=exp(-best*best/(w*w*.7)),brk=n*.6+m*.4;
 float f=min(1.,S*1.5)*(ed*smoothstep(.34+.07*A,.56+.07*A,brk+.10*S)+.5*in0*smoothstep(.44+.06*A,.60+.06*A,brk+.08*S));
 return vec3(E/(best+1.5)*S*(.38*sin(best*1.9-uTime*9.+n*5.)*in0+.3*ed),min(f,.9));}
`;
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
  const R=ctx.renderer,an=ctx.q.touch?4:8,size=ctx.q.detail>0?1024:512;
  const tN=bake(R,size,'float f=F(v,6.);gl_FragColor=vec4(f,mix(V(v,256.),V(v+.3,128.),.45),1.-smoothstep(.0,.09,C(v,9.))*(.45+.55*smoothstep(.35,.55,F(v+.2,5.))),smoothstep(.22,.78,F(v+.61,4.)));',an);
  const tW=bake(R,512,'float e=1./512.;float a=F(v,14.),b=F(v+vec2(e,0),14.),c=F(v+vec2(0,e),14.);gl_FragColor=vec4(clamp((a-b)*9.+.5,0.,1.),clamp((a-c)*9.+.5,0.,1.),a,1.);',an);
  const CU=ctx.uniforms,U={tN:{value:tN},tW:{value:tW},tC:{value:null},uTime:CU.uTime,uWet:CU.uWet,uRain:CU.uRain,uWind:CU.uWind,uOrigin:CU.uOrigin,uWk:{value:Array.from({length:14},()=>new THREE.Vector4())},uWkB:{value:new THREE.Vector4()},uNight:{value:0},tF:{value:null},uShell:{value:new THREE.Vector2(400,560)},uFar:{value:new THREE.Vector2(3000,3600)}};const std=o=>new THREE.MeshStandardMaterial(o),bind=s=>{Object.assign(s.uniforms,U)};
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

  // ---------------------------------------------------------------- props: vertex colour + aPBR, per-instance tint and state (0 off, 1..2 burnt, 2 lights on, 3 lights on at night)
  const prop=patch(std({vertexColors:true}),'prop',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst,aPBR;varying vec4 vI,vQ;varying vec3 vL,vW,vNW;');
    rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvI=aInst;vQ=aPBR;vec3 scl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=position*scl;vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vNW=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*(objectNormal/(scl*scl)));');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN;uniform float uNight;varying vec4 vI,vQ;varying vec3 vL,vW,vNW;float gR,gM;');
    rep(s,'fragmentShader','#include <color_fragment>',`vec3 al=vColor*mix(vec3(1.),vI.rgb,vQ.w);gR=vQ.x;gM=vQ.y;vec2 q=vL.xz*.31+vL.y*.23+vI.rg*3.;vec4 n1=texture2D(tN,q),n2=texture2D(tN,vec2(vL.z+vL.x,vL.y)*.9);
      float burnt=step(.99,vI.w)*step(vI.w,1.95),up=smoothstep(.3,.95,vNW.y);
      if(burnt>.5){float k=n1.a*.6+n2.r*.5;al=mix(vec3(.012,.011,.011),mix(vec3(.115,.045,.018),vec3(.19,.17,.155),smoothstep(.62,.85,n2.r+up*.12)),smoothstep(.42,.72,k))*(vQ.w>.5?1.:.55);gR=.94;gM=.12;}
      else{al*=mix(.82,1.08,n1.r);float low=smoothstep(.95,.1,vL.y);al=mix(al,vec3(.085,.075,.065),low*.4*n2.a+up*smoothstep(.35,.8,n1.a)*.38);gR=clamp(gR+up*n1.a*.22+low*.2,0.,1.);if(vQ.x>.9)al*=.75+.5*n2.g;}
      diffuseColor.rgb=al;`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=gR;');rep(s,'fragmentShader','#include <metalnessmap_fragment>','float metalnessFactor=gM;');
    rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=vColor*vQ.z*step(1.95,vI.w)*(vI.w>2.5?uNight:1.);')});

  // ---------------------------------------------------------------- ground
  // aA (lateral or edge distance, along, to the end, half width) aB (type, u from the road centre, facade half width, +-canyon height, + = powered) aC (heading, lamp s, spacing, lamp u)
  const VG='attribute vec4 aA,aB,aC;varying vec4 vA,vB,vC;varying vec3 vNg,vWp;',RIP=/*glsl*/`
vec2 ripple(vec2 P,float t){vec2 o=vec2(0);for(int k=0;k<2;k++){vec2 q=P*(1.+float(k)*.63)+float(k)*17.3,c=floor(q),f=fract(q)-.5;float h=fract(sin(dot(c,vec2(127.1,311.7))+float(k)*7.)*43758.5453),a=fract(t*1.35+h),n=floor(t*1.35+h);vec2 j=(vec2(fract(h*91.7+n*.37),fract(h*47.3+n*.71))-.5)*.5;vec2 d=f-j;float r=length(d),w=r-a*.46;o+=d/max(r,.01)*sin(w*46.)*exp(-w*w*420.)*(1.-a);}return o;}
`;
  const ground=patch(std({roughness:.9}),'ground',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\nuniform vec2 uShell;uniform vec3 uWind;uniform float uTime;'+VG);rep(s,'vertexShader','#include <begin_vertex>',`#include <begin_vertex>
 if(aB.x>21.5&&aB.x<22.5){vec3 w=(modelMatrix*vec4(position,1.)).xyz;float k=smoothstep(uShell.x,uShell.y,distance(w,cameraPosition));transformed.y=aC.y+aC.z*k*(.9+.22*fract(sin(dot(floor(position.xz+.5),vec2(12.9,78.2)))*437.5))-2.5*(1.-k);}`);rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvA=aA;vB=aB;vC=aC;vNg=normal;vWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    rep(s,'fragmentShader','#include <common>',`#include <common>
uniform sampler2D tN,tW,tC;uniform float uTime,uWet,uRain,uNight;uniform vec2 uOrigin;varying vec4 vA,vB,vC;varying vec3 vNg,vWp;float gR,gH,gPud;vec3 gE,gC;${CANYON}${BUMP}${RIP}
float cov(float d,float w,float f){return clamp((w+f*.5-abs(d))/f,0.,1.)*min(1.,2.*w/f);}
float per(float x,float p,float w,float f){return f>p*.7?2.*w/p:cov((fract(x/p+.5)-.5)*p,w,f);}
// fine texture is read only while a pixel is small enough to show it: g is grain (gone at 1/22 of the tile), r and a are soft noise
float fpx=0.;
float tG(vec2 u,float p){return fpx>.045*p?.5:texture2D(tN,u).g;}
float tR(vec2 u,float p){return fpx>.22*p?.5:texture2D(tN,u).r;}
float tA(vec2 u,float p){return fpx>.22*p?.5:texture2D(tN,u).a;}
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 asphalt(vec2 P,vec4 na,vec4 nb,vec4 nc){gR=.86;float g=tG(P*1.9,0.53);vec3 c=vec3(.07,.07,.072)*(.62+.6*nc.a)*(.78+.42*na.r)*(.72+.56*g);
 float cr=0.;if(fpx<1.2)cr=max(texture2D(tN,P/27.+.1).b*smoothstep(.45,.75,na.a),fpx<.4?texture2D(tN,P/6.1).b*smoothstep(.66,.8,nb.a*.55+na.r*.45):0.);c=mix(c,vec3(.02),cr*.6);gH=g*.004-cr*.004+nb.r*.004;gR-=.1*na.a;return c;}
vec3 paving(vec2 q,float z,float o,vec2 P,vec3 b,vec4 na,vec4 nb,vec4 nc){vec2 g=q/vec2(z,z*o);g.x+=o>1.1?.5*step(.5,fract(floor(g.y)*.5)):0.;vec2 f=fwidth(g);float ff=1.-smoothstep(.25,.7,max(f.x,f.y));vec2 e=abs(fract(g)-.5);
  vec3 c=b*(.66+.5*na.r)*(.8+.4*nc.a);c*=mix(1.,.8+.4*hsh(floor(g)),ff);float j=max(smoothstep(.485-f.x,.495,e.x),smoothstep(.485-f.y,.495,e.y));c*=1.-.6*j*ff;c*=.84+.32*tG(P*1.3,0.77);gH=-j*.01*ff;gR=.84;return mix(c,vec3(.03,.028,.026),smoothstep(.55,.85,nb.a*.5+na.a*.5)*.4);}
vec3 setts(vec2 q,vec4 na){vec2 g=q/vec2(.24,.16);g.x+=.5*step(.5,fract(floor(g.y)*.5));vec2 f=fwidth(g);float ff=1.-smoothstep(.3,.9,max(f.x,f.y));vec2 e=abs(fract(g)-.5);float j=max(smoothstep(.36,.5,e.x),smoothstep(.34,.5,e.y));gH=-j*.03*ff;gR=.78;return vec3(.13,.12,.108)*(.62+.6*na.r)*mix(.82,(.7+.6*hsh(floor(g)))*(1.-.7*j),ff);}
vec3 turf(vec2 P,vec4 na,vec4 nb,vec4 nc){float g=tG(P*.55,1.82),t=smoothstep(.38,.68,na.a*.55+nb.r*.45),tu=tR(P/3.1,3.10),fy=texture2D(tN,P/23.).r;vec3 c=mix(vec3(.064,.062,.020),vec3(.135,.095,.040),t)*(.55+.9*g)*(.62+.76*smoothstep(.3,.7,tu))*(.8+.4*smoothstep(.35,.65,fy));gH=g*.05+tu*.12;gR=.97;return mix(c,vec3(.02,.018,.016),smoothstep(.62,.72,nc.a*.5+nb.a*.5));}`);
    rep(s,'fragmentShader','#include <color_fragment>',`
 int ty=int(vB.x+.5);bool blk=ty>=32;if(blk)ty-=32;vec2 P=vWp.xz+uOrigin;{float l1=length(dFdx(P)),l2=length(dFdy(P));fpx=max(min(l1,l2),max(l1,l2)*.125);}
 vec4 na=vec4(.5,.5,0.,.5),nb=na,nc=na;if(ty!=22){na=texture2D(tN,P/41.);if(fpx<2.2)nb=texture2D(tN,P/9.7+.37);nc=texture2D(tN,P/233.);}float W=vA.w,lat=vA.x,fl=fwidth(lat)+1e-4,fa=fwidth(vA.y)+1e-4;vec3 c;gPud=0.;gH=0.;gE=vec3(0);
 if(ty>=4&&ty!=5&&ty!=6&&ty!=7&&ty!=9&&ty!=15&&ty!=22){vec2 Q=vec2(P.x*.8-P.y*.6,P.x*.6+P.y*.8);na=mix(na,texture2D(tN,Q/127.+.21),.62);nb=mix(nb,texture2D(tN,Q/26.3+.13),.5);}
 float edge=blk?lat:W-abs(lat),pv=smoothstep(.58,.74,nc.a*.34+na.a*.36+nb.r*.16),wetK=1.,up=step(.5,vNg.y);
 if(blk&&edge<W)ty=ty==6?6:3;
 if(ty<=2){c=asphalt(P,na,nb,nc);
  if(ty>0){float n=ty==1?floor((2.*W-1.)/3.2+.02):0.,lw=ty==1?(2.*W-1.)/n:3.5,lx=ty==1?(lat+W-.5)/lw:lat/lw,ff=1.-smoothstep(1.2,3.5,fa),lf=1.-smoothstep(.8,2.4,fl);
   vec2 cell=vec2(floor(lx),floor(vA.y/11.+hsh(vec2(floor(lx),W))));float h=hsh(cell+floor(P/300.));c*=mix(1.,h<.13?.55:h<.2?1.45:1.,ff*lf);
   float t=fract(lx);float tr=exp(-pow((t-.27)*7.,2.))+exp(-pow((t-.73)*7.,2.));c*=1.-.24*tr*lf;gR-=.16*tr*lf;c*=1.-.45*exp(-pow((t-.5)*9.,2.))*smoothstep(.4,.8,na.r+nb.a*.3)*lf;
   vec2 mc=vec2(lat-(floor(lx)+.5)*lw+(ty==1?W-.5:0.),mod(vA.y+h*7.,23.)-11.5);float md=length(mc);if(hsh(vec2(floor(lx),floor((vA.y+h*7.)/23.)))<.3){float r=1.-smoothstep(.36-fl,.37+fl,md);c=mix(c,vec3(.05,.045,.04)*(.7+.6*step(.5,fract(md*12.))),r*ff);gR=mix(gR,.55,r*ff);c=mix(c,vec3(.02),(smoothstep(.36,.38,md)-smoothstep(.55,.7,md))*ff*.6);}
   float wear=smoothstep(.2,.55,nb.r+.25*tG(P*.7,1.43)-.1),mk=0.;float d0=vA.y,d1=vA.z,body=smoothstep(7.,7.1,d0)*smoothstep(7.,7.1,d1);
   if(ty==1){float k=floor(lx+.5);float inr=step(.5,k)*step(k,n-.5);mk=per(lat+W-.5,lw,.065,fl)*inr*(fa>9.?.27:cov((fract(d0/12.)-.5)*12.,1.6,fa));mk=max(mk,cov(edge-.42,.07,fl));mk*=body;}
   else{float dy=max(cov(lat-.13,.05,fl),cov(lat+.13,.05,fl))*body*step(5.,W);c=mix(c,vec3(.46,.29,.03),dy*wear*.8);mk=cov(edge-.35,.06,fl)*body;if(W>10.)mk=max(mk,cov(abs(lat)-6.6,.06,fl)*body*(fa>9.?.27:cov((fract(d0/12.)-.5)*12.,1.6,fa)));}
   float dm=min(d0,d1);mk=max(mk,cov(dm-3.1,1.55,fa)*per(lat,1.1,.27,fl)*step(.35,edge));mk=max(mk,cov(dm-6.2,.22,fa)*step(.3,edge));
   c=mix(c,vec3(.5,.49,.46),mk*wear*.82);gR=mix(gR,.62,mk*wear);c*=mix(.62,1.,smoothstep(.0,.9,edge));}
  float low=smoothstep(1.7,.1,edge)*step(.5,vB.x);pv+=low*.5;}
 else if(ty==3||ty==7){c=paving(vec2(lat,vA.y),ty==3?.9:1.7,ty==3?1.:1.5,P,ty==3?vec3(.185,.178,.165):vec3(.21,.19,.16),na,nb,nc);pv*=.55;}
 else if(ty==6){c=setts(vec2(lat,vA.y),na);pv*=.7;}
 else if(ty==4){c=turf(P,na,nb,nc);pv*=.25;wetK=.35;}
 else if(ty==10){float pw=15.+floor(vC.w*.05)*3.,g=vA.y/pw,id=floor(g),fx=fract(g)*pw,h=hsh(vec2(id,vC.w)),fg=fwidth(g)*pw;vec3 lw=turf(P,na,nb,nc);lw=mix(lw,vec3(.052,.082,.024)*(.6+.8*nb.r),.35+.5*h);c=lw*(.72+.5*hsh(vec2(id,3.)));float dr=smoothstep(2.4+fg,2.4,abs(fx-3.))*step(lat,W+11.+4.*h);c=mix(c,vec3(.16,.15,.135)*(.7+.5*na.r),dr*step(.25,h));
  float bed=smoothstep(.55,.7,tA(P/7.+id*.3,7.00))*smoothstep(W+15.,W+19.,lat);c=mix(c,vec3(.075,.052,.032),bed*.6);float hd=1.-smoothstep(.35,.6+fg,min(fx,pw-fx));hd=max(hd,1.-smoothstep(.3,.6,abs(lat-W-.4)));c=mix(c,vec3(.022,.036,.013)*(.6+.8*nb.g),hd*step(.3,hsh(vec2(id,9.)))*.85);pv*=.25;wetK=.4;gR=.95;}
 else if(ty==11){c=mix(turf(P,na,nb,nc),vec3(.05,.075,.024),.4);vec2 g=vec2(vA.y/1.5,lat/2.8),f=fwidth(g),e=abs(fract(g)-.5);float s0=step(.28,hsh(floor(g)))*step(W+3.,lat)*(1.-smoothstep(.4,1.,max(f.x,f.y)));c=mix(c,vec3(.3,.29,.27)*(.5+.7*hsh(floor(g)+7.)),smoothstep(.24+f.x,.24,e.x)*smoothstep(.12+f.y,.12,e.y)*s0);float pa=smoothstep(1.4,1.1,abs(mod(vA.y,42.)-21.));c=mix(c,vec3(.2,.18,.15),pa*step(W,lat));pv*=.3;wetK=.4;}
 else if(ty==12){vec4 q=texture2D(tN,P/410.+.2);float fw=smoothstep(.035,.015,abs(q.r-.5)),bk=smoothstep(.66,.70,texture2D(tN,P/83.).r)*smoothstep(.06,.03,abs(q.r-.5))*(1.-fw);vec3 r0=turf(P,na,nb,nc);float mw=mix(.86,1.12,step(.5,fract((P.x*.8+P.y*.6)/13.)));c=mix(mix(r0,vec3(.05,.066,.024),.4),vec3(.052,.082,.026)*mw*(.8+.3*na.r),fw);c=mix(c,vec3(.36,.31,.22),bk);pv*=.2;wetK=.4;gR=.95;}
 else if(ty==13){float in0=step(W+10.,lat),mw=mix(.88,1.1,step(.5,fract(vA.y/9.)));c=mix(vec3(.17,.075,.05)*(.8+.4*na.r),vec3(.058,.1,.03)*mw*(.75+.4*na.r),in0);float ln=cov(lat-W-10.,.09,fl)+cov(lat-W-26.,.07,fl)+(cov(lat-W-2.,.05,fl)+cov(lat-W-4.,.05,fl)+cov(lat-W-6.,.05,fl)+cov(lat-W-8.,.05,fl));c=mix(c,vec3(.55),min(1.,ln)*.8);pv*=.3;wetK=.5;}
 else if(ty==14){float p0=abs(texture2D(tN,P/2600.+vC.w*.01).r-.5),fp=fwidth(p0)+1e-4,pa=max(.7*smoothstep(.0016+fp,.0016,p0),smoothstep(1.7+fl,1.6,abs(lat-W-7.)));vec3 g0=turf(P,na,nb,nc);g0=mix(g0,vec3(.047,.074,.022)*(.6+.8*nb.r),.45);c=mix(g0,vec3(.21,.185,.145)*(.7+.5*na.r),pa);pv*=mix(.2,.8,pa);wetK=mix(.35,.8,pa);gR=.95;}
 else if(ty==15){c=asphalt(P,na,nb,nc);float r=mod(vA.x-W,17.2)-8.6,s0=smoothstep(4.9,4.8,abs(r))*step(W+2.,lat);c=mix(c,vec3(.45),s0*per(vA.y,2.8,.06,fa)*.7);pv*=.72;}
 else if(ty==16){c=mix(vec3(.13,.095,.062),vec3(.085,.066,.046),nb.r)*(.65+.6*na.a)*(.8+.4*tG(P*.7,1.43));c=mix(c,vec3(.17,.16,.14),smoothstep(.55,.75,nc.r+.2*(nb.a-.5))*.5);gH=nb.r*.05;gR=.96;pv*=1.1;}
 else if(ty==17){float g0=smoothstep(.44,.52,texture2D(tN,P/61.+vC.w*.013).r+.3*(na.a-.5))*smoothstep(W+4.,W+9.,lat);vec3 h0=paving(vec2(lat,vA.y),1.2,1.,P,vec3(.15,.143,.13),na,nb,nc);float r0=gR,h1=gH;vec3 t0=turf(P,na,nb,nc);t0=mix(t0,vec3(.045,.07,.022),.4);gR=mix(r0,gR,g0);gH=mix(h1,gH,g0);c=mix(h0,t0,g0);float pk=(1.-g0)*step(W+6.,lat);c=mix(c,vec3(.075),pk*.55);pv*=mix(.8,.25,g0);wetK=mix(1.,.4,g0);}
 else if(ty==18||ty==19){float an=vC.x,v=fract(vB.y*.6180339);vec2 p=mat2(cos(an),-sin(an),sin(an),cos(an))*P;float ff=1.-smoothstep(.10,.32,fwidth(p.x)),fu=(fract(p.x/.9)-.5)*2.,tr=smoothstep(.55,.35,abs(abs(mod(p.x,18.)-9.)-.9)),bl=smoothstep(.3,.75,na.a*.5+nc.a*.5);
  vec3 a,b;if(ty==19){a=vec3(.062,.082,.028);b=vec3(.10,.092,.044);}else if(v<.24){a=vec3(.27,.205,.092);b=vec3(.20,.15,.066);}else if(v<.44){a=vec3(.052,.088,.026);b=vec3(.075,.095,.036);}else if(v<.64){a=vec3(.105,.074,.047);b=vec3(.075,.054,.035);}else if(v<.74){a=vec3(.30,.255,.045);b=vec3(.16,.17,.04);}else if(v<.88){a=vec3(.19,.158,.092);b=vec3(.14,.112,.066);}else{a=vec3(.036,.066,.024);b=vec3(.056,.08,.032);}
  c=mix(a,b,bl)*(.72+.42*nb.r+.2*nc.r);if(ty==18){float sw=sin(p.y/29.+nc.r*6.)*.5+.5;c*=mix(1.,.74+.4*smoothstep(-.7,.7,fu),ff*(v>.44&&v<.64?1.:.6));c*=mix(1.,.72,tr*(1.-smoothstep(1.,3.,fwidth(p.x)))*.7);c*=.93+.12*sw;gH=fu*.05*ff;}else{c*=.8+.45*tG(P*.5,2.00);gH=nb.r*.04;}
  float dry=smoothstep(.62,.8,nc.r*.6+na.r*.4);c=mix(c,c*vec3(1.25,1.02,.75),dry*.5);gR=.97;pv*=ty==18?.45:.3;wetK=.5;}
 else if(ty==20){c=mix(vec3(.042,.032,.02),vec3(.03,.034,.014),na.a)*(.5+.9*nb.r)*(.7+.6*tG(P*.6,1.67));gR=.98;pv*=.3;wetK=.4;gH=nb.r*.05;}
 else if(ty==21){float r=smoothstep(.75,.35,abs(abs(lat)-.85)+.25*(nb.r-.5));vec3 g0=turf(P,na,nb,nc);c=mix(g0,vec3(.155,.118,.078)*(.65+.6*nb.r),r*.9+.1);pv*=1.2*r;wetK=.7;gR=.96;}
 else if(ty==22){ // forest roof: one dome per tree, dark gaps between them; on the outer face of a wood the same crowns seen from the side, trunks in the shade below
  float wl=step(vNg.y,.6);vec2 T=normalize(vec2(-vNg.z,vNg.x)+1e-4),U=mix(P,vec2(dot(P,T),vWp.y*1.15),wl)/8.6,fw=fwidth(U),bo=vec2(0.);U=mat2(.83,.56,-.56,.83)*U*(1.-wl)+U*wl+(texture2D(tW,P/900.).rg-.5)*5.*(1.-wl);vec2 f0=floor(U-.5);float bd=9.,id=.5;
  for(int k=0;k<4;k++){vec2 q=f0+vec2(float(k%2),float(k/2));float a=hsh(q),b=hsh(q+37.7);vec2 o=(U-q-.5-(vec2(a,b)-.5)*.72)/(.50+.36*fract(a*7.3+b));float d=dot(o,o);if(d<bd){bd=d;bo=o;id=a;}}
  float far=smoothstep(.22,.75,max(fw.x,fw.y)),dome=sqrt(max(0.,1.-bd)),leaf=tR(P/4.1+vWp.y*.13,4.10),cl=texture2D(tN,P/74.).a*.6+texture2D(tN,P/210.+.3).r*.4,sp=smoothstep(.49,.62,texture2D(tN,P/600.).r+.12*(id-.5));
  float gv=texture2D(tN,P/330.+.17).a*.72+texture2D(tN,P/97.).r*.28,au=gv+(id-.5)*.42*(1.-far);vec3 co=mix(vec3(.060,.064,.024),vec3(.125,.108,.026),smoothstep(.24,.32,au));co=mix(co,vec3(.215,.135,.024),smoothstep(.32,.40,au));co=mix(co,vec3(.205,.092,.020),smoothstep(.55,.63,au));co=mix(co,vec3(.135,.050,.018),smoothstep(.72,.78,au));co=mix(co,vec3(.020,.036,.018),sp*.85);
  c=co*mix((.10+1.05*dome)*(.55+1.1*id)*(.55+.9*leaf),.36+.95*cl,far);
  c*=.72+.62*cl;c*=mix(1.,mix(.16,1.,smoothstep(.12,.7,(vWp.y-vC.y)/max(vC.z,1.))),wl);
  gC=mix(vec3(bo.x,0.,bo.y),vec3(T.x*bo.x,bo.y,T.y*bo.x),wl)*1.15*(1.-far);gR=.96;pv=0.;wetK=.3;}
 else if(ty==23){vec2 g=vec2(vA.y/7.,(lat-W)/12.),id=floor(g),e=abs(fract(g)-.5);float h=hsh(id+vC.w);vec3 b0=h<.35?vec3(.07,.05,.032):h<.7?vec3(.045,.075,.022):vec3(.09,.09,.035);float rw=.75+.4*step(.5,fract(lat/1.1));c=b0*rw*(.7+.6*nb.r);float pa=max(smoothstep(.43,.46,e.x),smoothstep(.45,.47,e.y));c=mix(c,vec3(.12,.1,.065),pa);pv*=.4;wetK=.5;}
 else if(ty==8){float st=1.-vNg.y,y=vWp.y;vec4 nd=texture2D(tN,P/790.);float wd=smoothstep(.42,.6,nd.r+.25*(na.a-.5));c=turf(P,na,nb,nc);c=mix(c,mix(vec3(.105,.062,.024),vec3(.060,.034,.036),smoothstep(.42,.58,nc.a))*(.35+1.15*nb.r)*(.7+.6*tG(P*.23,4.35)),wd*.85);{float tf=tR(P/5.3,5.30),bs=smoothstep(.56,.70,tf+.25*(nb.a-.5));c=mix(c,mix(vec3(.030,.034,.014),vec3(.115,.070,.020),step(.5,nc.r))*(.5+tf),bs*.8*(1.-smoothstep(.15,.5,fwidth(P.x)/2.)));gH+=bs*.22;}
  float rs=smoothstep(.1,.26,st+.12*(na.r-.5));if(rs>0.)c=mix(c,vec3(.105,.1,.085)*(.45+.8*texture2D(tN,vec2((P.x+P.y)*.02,y*.05)).r)*(.7+.5*nb.g),rs);float sa=0.;if(y<1.6){sa=smoothstep(1.6,.4,y)*smoothstep(74.,40.,texture2D(tC,P/24576.+.5).b*255.-127.);vec3 sd=vec3(.34,.29,.215)*(.75+.4*na.r)*(.85+.3*tG(P*.9,1.11));sd*=mix(.45,1.,smoothstep(-2.4,-1.2,y));c=mix(c,sd,sa);gR=mix(.96,mix(.55,.95,smoothstep(-2.5,-1.4,y)),sa);gH*=1.-sa;}pv=0.;wetK=.4;}
 else{float t=smoothstep(.4,.6,na.a);c=mix(ty==9?vec3(.15,.145,.135):vec3(.12,.112,.1),vec3(.062,.06,.058),t)*(.6+.7*nb.r)*(.75+.5*tG(P*.8,1.25));c=mix(c,vec3(.02),nb.b*.4);gR=.92;gH=nb.r*.02;pv*=.9;}
 if(blk||(ty>=3&&ty<8&&ty!=5)){float k=smoothstep(.3+fl,.3,edge);c=mix(c,vec3(.27,.26,.24)*(.7+.5*nb.r),k*up*(1.-smoothstep(.2,.5,fl)));}
 if(ty>=3&&ty<8||ty==9||ty==17)c=mix(c,vec3(.15,.142,.132)*(.8+.4*nb.g),smoothstep(.5,.85,nb.a*.5+nc.a*.5)*.24*(1.-.6*uWet));
 if(up<.5&&ty!=8&&ty!=22){vec4 q=texture2D(tN,vec2(P.x+P.y,vWp.y)*.31);c=vec3(.2,.185,.16)*(.5+.8*q.r);c*=mix(.3,1.,smoothstep(-2.3,-1.4,vWp.y+q.a*.5));c*=1.-.5*step(.44,abs(fract(vWp.y*2.2)-.5));gR=mix(.4,.9,smoothstep(-2.3,-1.4,vWp.y));pv=0.;}
 // street lamps: pools on the lamp grid of this road
 float pw=step(0.,vB.w),E=0.;if(uNight>.01&&pw>.5){float sp=abs(vC.z);if(sp>1.){float q=vC.y/sp,i=floor(q),ds=(fract(q)-.5)*sp,sg=mod(i,2.)>.5?1.:-1.,du=vC.z<0.?vB.y-sg*vC.w:abs(vB.y)-vC.w,k=vC.z<0.?7.:9.5;E=pow(1./(1.+(ds*ds+du*du)/(k*k)),2.)*(hsh(vec2(i,floor(vC.w)))<.9?1.:.1)+.05;}else if(blk)E=.34*exp(-edge/7.);}
 vec3 lampC=mix(vec3(1.,.56,.24),vec3(.85,.92,1.),step(.6,hsh(floor(P/900.))));
 // wetness: film everywhere, puddles in the low spots
 float wt=uWet*wetK*up;c*=1.-.42*wt;gR=mix(gR,mix(gR,.34,.72),wt);gPud=smoothstep(mix(.95,.16,uWet),mix(1.15,.42,uWet),pv+.12*nb.g)*up*step(.02,uWet+pv*.0)*smoothstep(0.,.12,uWet);
 gPud*=1.-smoothstep(900.,2600.,length(vViewPosition))*.6;c=mix(c,vec3(.016,.015,.014),smoothstep(0.,.45,gPud)*.85);gR=mix(gR,.04,smoothstep(.3,1.,gPud));gH*=1.-gPud;
 gE=lampC*E*uNight*(c*7.+.022*wt);diffuseColor.rgb=c;`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=clamp(gR,.04,1.);');
    rep(s,'fragmentShader','#include <normal_fragment_maps>',`float nd=length(vViewPosition);if(gH!=0.&&nd<260.)normal=normalize(mix(normal,bumpN(normal,-vViewPosition,gH),1.-smoothstep(120.,260.,nd)));
 if(ty==22){vec2 q=(texture2D(tW,P/130.).rg-.5)*.9+(texture2D(tW,P/19.).rg-.5)*.7;normal=normalize(normal+(viewMatrix*vec4(gC+vec3(q.x,.1,q.y),0.)).xyz);}
 if(gPud>.01){vec2 rp=(texture2D(tW,P*.19+uTime*vec2(.011,.017)).rg-.5)*(.03+.06*uRain);if(uRain>.02&&nd<110.)rp+=ripple(P*1.25,uTime)*.16*uRain*(1.-smoothstep(50.,110.,nd));normal=normalize(normal+gPud*(viewMatrix*vec4(rp.x,0.,rp.y,0.)).xyz);}`);
    rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=gE;');
    rep(s,'fragmentShader','#include <aomap_fragment>',`if(vB.z<200.){vec3 rw=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);rw.y=abs(rw.y);vec2 N=vec2(cos(vC.x),-sin(vC.x));vec3 wall=vec3(0.);float cH=abs(vB.w),occ=.35;if(roughnessFactor<.62){occ=canyonOcc(rw,N,clamp(vB.y,-vB.z+2.,vB.z-2.),vB.z,cH,roughnessFactor,vec2(0.,dot(P,vec2(-N.y,N.x))),wall);wall*=mix(.25,1.,pw);
 float ndv=clamp(dot(normal,normalize(vViewPosition)),0.,1.),F=(.03+.97*pow(1.-ndv,5.))*pow(1.-roughnessFactor,2.);reflectedLight.indirectSpecular=mix(wall*F,reflectedLight.indirectSpecular,occ);}else reflectedLight.indirectSpecular*=occ;
 float u=clamp(abs(vB.y),0.,vB.z-1.),sv=1.-.5*(atan(cH*.8/(vB.z-u))+atan(cH*.8/(vB.z+u)))/1.5708;reflectedLight.indirectDiffuse*=mix(.72,1.,sv);}`)});
  ground.userData.ownWet=true;

  // ---------------------------------------------------------------- water: river, bay and reservoir share one material; tC = coarse height map of the city (R height, G lit, B shore distance)
  const water=patch(std({color:0x0a0f0d,roughness:.07}),'water',s=>{bind(s);s.uniforms.tC=U.tC;s.uniforms.uWk=U.uWk;s.uniforms.uWkB=U.uWkB;
    rep(s,'vertexShader','#include <common>','#include <common>\nvarying vec3 vWp;');rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN,tW,tC;uniform float uTime,uRain,uNight;uniform vec2 uOrigin;uniform vec3 uWind;varying vec3 vWp;float gSea;uniform vec4 uWk[14];uniform vec4 uWkB;vec3 gWk=vec3(0.);\n'+WAKE+RIP);
    rep(s,'fragmentShader','#include <color_fragment>',`vec2 P=vWp.xz+uOrigin;float dW=length(vViewPosition);vec4 cm=texture2D(tC,P/24576.+.5);gSea=smoothstep(.5,.1,cm.b);vec4 sc=texture2D(tN,P/61.+uTime*vec2(.0009,.0021)),sd=texture2D(tN,P/7.3+uTime*vec2(.004,.009)),bg=texture2D(tN,P/640.);
      if(uWkB.z>0.&&distance(vWp.xz,uWkB.xy)<uWkB.z)gWk=wake(vWp.xz,sd.r,sc.a);float wind=clamp(length(uWind.xz)/12.,.25,1.),cap=smoothstep(.70,.86,sc.r*.55+sd.r*.45+.1*wind)*gSea*wind*(1.-smoothstep(900.,2400.,dW)),sh=smoothstep(.36,.49,cm.b)*step(cm.b,.62),foam=sh*smoothstep(.45,.75,sd.r*.6+sc.a*.45+.12*sin(uTime*.7+P.x*.05));
      vec3 wc=mix(vec3(.013,.018,.014),vec3(.008,.019,.024),gSea)*(.75+.5*bg.a);wc=mix(wc,vec3(.05,.06,.05),smoothstep(.4,.5,cm.b)*.4);diffuseColor.rgb=mix(wc,vec3(.42,.43,.42),max(max(cap*.55,foam*.3),gWk.z));`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=.06+.13*smoothstep(80.,900.,dW)+.13*smoothstep(900.,6000.,dW)+.08*uRain+cap*.5+.05*smoothstep(.3,.7,bg.r)*wind+gWk.z*.5;');
    rep(s,'fragmentShader','#include <normal_fragment_maps>',`vec2 D=normalize(uWind.xz+1e-3);float am=mix(.55,1.,gSea)*mix(.55,1.25,wind)*mix(.7,1.25,bg.r);
 vec2 w0=texture2D(tW,P/137.+D*uTime*.011).rg-.5,w1=texture2D(tW,P/41.-D.yx*uTime*.017).rg-.5,w2=texture2D(tW,P.yx/12.+D*uTime*.034).rg-.5,w3=texture2D(tW,P/3.3+D*uTime*.09).rg-.5;
 vec2 ww=(w0*.30*gSea+w1*.32+w2*.30*(1.-smoothstep(300.,1500.,dW))+w3*.22*(1.-smoothstep(50.,260.,dW)))*am*(1.-.4*smoothstep(400.,4000.,dW));if(uRain>.02&&dW<130.)ww+=ripple(P*1.1,uTime)*.34*uRain*(1.-smoothstep(60.,130.,dW));ww+=gWk.xy;normal=normalize((viewMatrix*vec4(ww.x,1.,ww.y,0.)).xyz);`);
    rep(s,'fragmentShader','#include <aomap_fragment>',`{float ld=dot(reflectedLight.directDiffuse,vec3(.3,.59,.11));reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,vec3(1.12,.98,.80)*min(ld,.55),.85*min(1.,gWk.z*1.6));}{vec3 V=normalize(vViewPosition),rw=inverseTransformDirection(reflect(-V,normal),viewMatrix);rw.y=max(abs(rw.y),.012);vec2 rd=normalize(rw.xz);float sl=rw.y/max(length(rw.xz),1e-3),oc=0.,lt=0.,hh=0.,dd=45.;
 for(int i=0;i<${ctx.q.detail>0?7:5};i++){vec4 m=texture2D(tC,(P+rd*dd)/24576.+.5);float h=m.r*255.*2.-2.,k=smoothstep(-9.,4.,h-dd*sl);if(k>oc){oc=k;lt=m.g;hh=dd;}dd*=${ctx.q.detail>0?'1.62':'1.95'};}
 float F=(.02+.98*pow(1.-clamp(dot(normal,V),0.,1.),5.))*(1.-roughnessFactor);vec2 cc=vec2(atan(rd.y,rd.x)*hh/7.,sl*hh/4.);float wn=step(.84,fract(sin(dot(floor(cc),vec2(12.9898,78.233)))*43758.5453));
 vec3 wall=reflectedLight.indirectSpecular*.16+vec3(1.1,.62,.3)*lt*mix(.16,wn,.6)*(.25+.75*uNight)*F*1.6;reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,wall,oc);}`);
    rep(s,'fragmentShader','#include <opaque_fragment>','outgoingLight*=min(1.,24./max(24.,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b))));\n#include <opaque_fragment>')});
  water.userData.ownWet=true;
  const field=std({color:0x26331a,roughness:.95});
  // distant street lamps: one draw of points over the whole powered city
  const points=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uNight:U.uNight,uPx:{value:1}},vertexShader:`attribute vec3 aCol;uniform float uNight,uPx;varying vec3 vC;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float d=-v.z;float s=1500./d;gl_PointSize=clamp(s,1.35,5.)*uPx;vC=aCol*uNight*smoothstep(330.,620.,d)*min(1.,s/1.35*s/1.35+.2)*10.;if(uNight<.02)gl_Position=vec4(2.,2.,2.,1.);}`,fragmentShader:`varying vec3 vC;void main(){vec2 p=gl_PointCoord*2.-1.;float a=exp(-dot(p,p)*3.2);gl_FragColor=vec4(vC*a,1.);}`});

  // ---------------------------------------------------------------- cheap skyline boxes (u > 290 m and far field)
  const sky=patch(std({roughness:.8}),'sky',s=>{bind(s);
    rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst;varying vec4 vI;varying vec3 vL,vLN;');rep(s,'vertexShader','#include <begin_vertex>','#include <begin_vertex>\nvec3 scl=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vI=aInst;vL=vec3(position.x,position.y+.5,position.z)*scl;vLN=normal;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN;uniform float uNight;varying vec4 vI;varying vec3 vL,vLN;float gW;');
    rep(s,'fragmentShader','#include <color_fragment>',`vec2 u=abs(vLN.x)>.5?vL.zy:vL.xy;vec2 g=u/vec2(3.4,3.7)+vI.w*91.;vec2 f=fwidth(g),e=abs(fract(g)-.5);float ff=1.-smoothstep(.35,.9,max(f.x,f.y)),sd=step(abs(vLN.y),.5);float win=(1.-smoothstep(.3,.3+f.x+.02,e.x))*(1.-smoothstep(.3,.3+f.y+.02,e.y));gW=mix(.36,win,ff)*sd;
      vec3 c=vI.rgb*(.7+.6*texture2D(tN,u*.013+vI.w).a);c=mix(c,vec3(.03,.034,.04),gW*.85);if(sd<.5)c=vec3(.075,.07,.066)*(.6+.8*texture2D(tN,vL.xz*.05+vI.w).r);diffuseColor.rgb=c;
      float h=fract(sin(dot(floor(g),vec2(12.9898,78.233))+vI.w*17.)*43758.5453),lit=step(.86,h)*step(1.,vI.w);vec3 em=mix(vec3(1.,.58,.27),vec3(.8,.9,1.),step(.95,h))*mix(.055*step(1.,vI.w),win*lit,ff)*sd*(.3+.75*uNight);`);
    rep(s,'fragmentShader','#include <roughnessmap_fragment>','float roughnessFactor=mix(.9,.3,gW);');rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=em;')});

  // ---------------------------------------------------------------- decals
  const dv=`attribute vec4 aInst;varying vec4 vI;varying vec2 v;varying vec2 vP;void main(){vI=aInst;v=uv*2.-1.;vP=instanceMatrix[3].xz*.13;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);p.y+=.035;gl_Position=projectionMatrix*viewMatrix*p;}`;
  const off={transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-60};
  // scorch marks and headlight pools: one program, uM picks
  const dfs=`uniform sampler2D tN;uniform float uNight,uM;varying vec4 vI;varying vec2 v,vP;void main(){if(uM<.5){float r=length(v);float n=texture2D(tN,v*.27+vP).a,m=texture2D(tN,v*.9+vP).r;float a=smoothstep(1.,.25,r+(n-.5)*.75)*(.55+.6*m);gl_FragColor=vec4(.0085,.008,.0078,clamp(a*vI.w,0.,.97));}
else{float r=dot(v,v);float a=pow(max(0.,1.-r),2.2)*(.6+.6*texture2D(tN,v*.6+vP).r);gl_FragColor=vec4(vI.rgb*vI.w*a*.42*(.15+.85*uNight),1.);}}`,decal=(m,o)=>new THREE.ShaderMaterial({...off,...o,uniforms:{...U,uM:{value:m}},vertexShader:dv,fragmentShader:dfs});
  const scorch=decal(0),glow=decal(1,{blending:THREE.AdditiveBlending});
  // ---------------------------------------------------------------- signs
  const map=atlas(),panel=patch(std({map,roughness:.45,side:THREE.DoubleSide,emissive:0xffffff,emissiveMap:map}),'panel',s=>{rep(s,'vertexShader','#include <common>','#include <common>\nattribute vec4 aInst;varying float vE;');
    rep(s,'vertexShader','#include <uv_vertex>','#include <uv_vertex>\nvE=aInst.w;{vec2 o=vec2(mod(aInst.x,2.),floor(aInst.x*.5));vec2 w=(uv*vec2(.5,.25)+vec2(o.x*.5,.75-o.y*.25));vMapUv=w;vEmissiveMapUv=w;}');
    rep(s,'fragmentShader','#include <common>','#include <common>\nvarying float vE;');rep(s,'fragmentShader','#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vE*(gl_FrontFacing?1.6:0.);if(!gl_FrontFacing)diffuseColor.rgb=vec3(.03);')});
  // ---------------------------------------------------------------- leaves
  const SWAY=`#include <begin_vertex>
{float ph=dot(instanceMatrix[3].xz,vec2(.071,.053)),w=length(uWind.xz)*.012*max(0.,position.y-1.)*.3;vec3 o=vec3(uWind.x,0.,uWind.z)/max(length(uWind.xz),.1)*w*(.6+.4*sin(uTime*1.7+ph)+.18*sin(uTime*5.3+position.x*2.+ph*3.));transformed+=o*mat3(instanceMatrix)/max(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),.01);}`;
  const foliage=patch(std({roughness:.95,vertexColors:true,side:THREE.DoubleSide}),'foliage',s=>{bind(s);rep(s,'vertexShader','#include <common>','#include <common>\nuniform float uTime;uniform vec3 uWind;attribute vec4 aInst;varying vec3 vL,vK;');rep(s,'vertexShader','#include <begin_vertex>',SWAY+'\nvL=position+fract(instanceMatrix[3].xyz*.31)*9.;vK=aInst.rgb;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN;varying vec3 vL,vK;');rep(s,'fragmentShader','#include <color_fragment>',`float n=texture2D(tN,(vL.xz+vL.y*.7)*.11).a*.6+texture2D(tN,vL.zy*.31).r*.4,n2=0.;vec2 fo=texture2D(tN,vec2(vL.x+vL.z,vL.y*2.2)*.41).rg;n2=fo.g;diffuseColor.rgb=vec3(.045,.061,.022)*vK*vColor*(.35+1.15*smoothstep(.3,.7,n))*(.75+.5*n2)*(.52+.96*smoothstep(.36,.64,fo.r));`);
    rep(s,'fragmentShader','#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;','float faceDirection = 1.0;'));rep(s,'fragmentShader','#include <normal_fragment_maps>','normal=normalize(normal+(texture2D(tW,(vL.xz+vL.y)*.17).xyz-.5)*vec3(1.6,1.6,0.));');rep(s,'fragmentShader','uniform sampler2D tN;','uniform sampler2D tN,tW;')});
  // land beyond the streamed regions: albedo from the map picture, shore line from the distance field
  const farland=patch(std({roughness:.95}),'farland',s=>{bind(s);rep(s,'vertexShader','#include <common>','#include <common>\nuniform vec2 uFar;varying vec3 vWp;');rep(s,'vertexShader','#include <begin_vertex>',`#include <begin_vertex>\n{vec3 w=(modelMatrix*vec4(position,1.)).xyz;transformed.y-=mix(60.,1.2,smoothstep(uFar.x,uFar.y,distance(w.xz,cameraPosition.xz)));}`);rep(s,'vertexShader','#include <project_vertex>','#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
    rep(s,'fragmentShader','#include <common>','#include <common>\nuniform sampler2D tN,tC,tF;uniform vec2 uOrigin;uniform float uNight;varying vec3 vWp;vec4 gM0;');
    rep(s,'fragmentShader','#include <color_fragment>',`vec2 P=vWp.xz+uOrigin,uv=P/24576.+.5;gM0=texture2D(tC,uv);bool off=max(abs(P.x),abs(P.y))>12280.;if(!off&&gM0.b<.492)discard;vec3 c=texture2D(tF,clamp(uv,.002,.998)).rgb;vec4 a=texture2D(tN,P/790.),b=texture2D(tN,P/170.);if(off)c=mix(vec3(.085,.09,.04),mix(vec3(.17,.14,.07),vec3(.03,.045,.02),step(.55,b.a)),smoothstep(.35,.65,a.r));c*=(.7+.6*b.r)*(.8+.4*a.a);diffuseColor.rgb=c;`);
    rep(s,'fragmentShader','#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(1.,.6,.3)*gM0.g*.05*uNight;')});
  const lt=leafTex(),leaf=patch(std({map:lt,alphaTest:.33,side:THREE.DoubleSide,roughness:.85,vertexColors:true}),'leaf',s=>{s.uniforms.uTime=U.uTime;s.uniforms.uWind=U.uWind;rep(s,'vertexShader','#include <common>','#include <common>\ninvariant gl_Position;uniform float uTime;uniform vec3 uWind;attribute vec4 aInst;');rep(s,'vertexShader','#include <begin_vertex>',SWAY);rep(s,'vertexShader','#include <color_vertex>','#include <color_vertex>\nvColor.rgb*=aInst.rgb;');rep(s,'fragmentShader','#include <alphatest_fragment>','');
    rep(s,'fragmentShader','#include <normal_fragment_begin>',THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;','float faceDirection = 1.0;'))});
  // Leaves are cut out in the pixel shader, so overlapping cards would all be lit. First the depth of every card with a
  // tiny shader, then only the front leaf of each pixel is lit (equal depth, no cut-out test left to do).
  const cut=patch(new THREE.MeshBasicMaterial({map:lt,alphaTest:.33,side:THREE.DoubleSide,colorWrite:false}),'leafcut',s=>{s.uniforms.uTime=U.uTime;s.uniforms.uWind=U.uWind;rep(s,'vertexShader','#include <common>','#include <common>\ninvariant gl_Position;uniform float uTime;uniform vec3 uWind;');rep(s,'vertexShader','#include <begin_vertex>',SWAY)});
  leaf.defines.ASH_LITE='';foliage.defines.ASH_LITE='';leaf.depthFunc=THREE.EqualDepth;leaf.depthWrite=false;
  leaf.onBeforeRender=(re,sc,cam,ge,ob,gr)=>{re.renderBufferDirect(cam,sc,ge,cut,ob,gr)};
  return{uniforms:U,points,field,foliage,farland,struct:struct(false),cable:struct(true),prop,ground,water,sky,scorch,glow,panel,leaf,textures:{noise:tN,ripple:tW}}}
