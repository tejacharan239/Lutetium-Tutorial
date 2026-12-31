// The facade uber-shader. One material draws every tier box of every building.
// Each facade pixel is solved analytically as three depth layers (piers / spandrel wall / glass) plus a ray-traced
// room behind the glass. All masks are box-filtered over the pixel footprint (pulse trains), so windows fade
// to their true average with distance instead of shimmering.
import * as THREE from 'three';

const VPARS=/*glsl*/`
attribute vec4 aA,aB,aC;
flat varying vec4 vA,vB,vC,vD;flat varying vec3 vTv,vBv;varying vec3 vP,vV;
`;
// aA: style, seed 0..1, damage, lit | aB: y0, building top, floor height, ground floor height | aC: ruinY, row, tier index, unused
const VMAIN=/*glsl*/`{
 vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 bool side=abs(normal.y)<.5;vec3 T=side?vec3(normal.z,0.,-normal.x):vec3(1.,0.,0.),B=side?vec3(0.,1.,0.):vec3(0.,0.,-1.);
 float W=dot(abs(T),sc),H=dot(abs(B),sc);
 vA=aA;vB=aB;vC=aC;vD=vec4(W,aB.x,aB.x+(side?sc.y:0.),side?(normal.x>.5?0.:normal.x<-.5?1.:normal.z>.5?2.:3.):4.);
 vP=vec3((dot(position,T)+.5)*W,side?aB.x+(position.y+.5)*sc.y:(dot(position,B)+.5)*H,0.);
 mat3 R=mat3(modelMatrix)*mat3(instanceMatrix[0].xyz/sc.x,instanceMatrix[1].xyz/sc.y,instanceMatrix[2].xyz/sc.z);
 vec3 wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz,c=cameraPosition-wp,Tw=R*T,Bw=R*B,Nw=R*normal;
 vV=vec3(dot(c,Tw),dot(c,Bw),dot(c,Nw));vTv=(viewMatrix*vec4(Tw,0.)).xyz;vBv=(viewMatrix*vec4(Bw,0.)).xyz;
}`;

const FPARS=(q,far)=>/*glsl*/`
#define FQ ${q}
${far?'#define FAR':''}
flat varying vec4 vA,vB,vC,vD;flat varying vec3 vTv,vBv;varying vec3 vP,vV;
uniform sampler2D tNoise,tDetail;
#ifndef FAR
uniform sampler2D tConc,tBrick;
#endif
uniform vec3 uSunV,uHaze,uSkyFill;uniform float uTime;
#define sat(x) clamp(x,0.,1.)
vec3 fAlb,fN,fEmis,fF0;float fRough,fGlass,fBroken,fF90=1.;float gCSun=0.;vec3 gRefl=vec3(0.),gRoomC=vec3(0.),gRoomQ=vec3(0.);float gReflM=0.;float gShop=0.;
float h1(vec2 p){p=mod(p,911.);vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec4 h4(vec2 p){p=mod(p,911.);vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
vec4 nz(vec2 p){return textureLod(tNoise,(p+.5)/64.,0.);}
// coverage of the periodic interval [a,b] (period P) over a footprint f around x
float pI(float t,float P,float w){return floor(t/P)*w+min(mod(t,P),w);}
float pulse(float x,float P,float a,float b,float f){float w=min(b-a,P);if(w<=0.)return 0.;f=max(f,1e-3);return sat((pI(x-a+f*.5,P,w)-pI(x-a-f*.5,P,w))/f);}
float stepAA(float e,float x,float f){return sat((x-e)/max(f,1e-3)+.5);}
float holeF(vec2 p,float sd){return nz(p/13.+vec2(sd*61.,sd*37.)).r*.68+nz(p/4.7+vec2(sd*23.,sd*51.)).g*.32;}
float holeT(float d){return mix(1.02,.63,d);}

#ifndef FAR
// ray against a room box. p: metres from room's left wall / floor, s: shift per metre of depth
vec3 room(vec2 p,vec2 s,vec3 R,vec4 h,float lit,float burnt,out float z){
 float tx=(s.x>0.?R.x-p.x:p.x)/max(abs(s.x),1e-3),ty=(s.y>0.?R.y-p.y:p.y)/max(abs(s.y),1e-3),t=min(min(tx,ty),R.z);z=t;
 vec2 q=p+s*t;vec3 warm=mix(vec3(1.,.62,.30),vec3(1.,.86,.66),h.x);if(h.y>.8)warm=vec3(.72,.86,1.);
 vec3 wall=mix(vec3(.62,.55,.46),vec3(.52,.56,.57),h.z);if(h.w>.8)wall*=vec3(.6,.42,.34);
 vec3 c;float L;
 if(t==R.z){c=wall;L=.8;float cx=floor(q.x/.9),fh=.7+1.3*h1(vec2(cx,h.x*91.));if(q.y<fh)c*=.18+.5*h1(vec2(cx,h.y*77.));if(q.y>1.1&&q.y<2.1&&h1(vec2(floor(q.x/1.7),h.w*57.))>.6&&fract(q.x/1.7)>.25)c=vec3(.16,.15,.15)+.5*h.zxy*wall;L*=.75+.35*q.y/R.y;}
 else if(t==ty){if(s.y>0.){c=vec3(.7);L=.55;vec2 g=fract(vec2(q.x/1.8+h.x,z/2.1+.2));float pn=step(.3,g.x)*step(g.x,.72)*step(.15,g.y)*step(g.y,.85);L+=pn*4.*step(.35,h.y);}else{c=vec3(.2,.17,.14)*(.6+h.z);L=.6;}}
 else{c=wall*.85;L=.7+.25*q.y/R.y;if(fract(z/1.6+h.x)<.55&&q.y<1.+h.y)c*=.3;}
 gRoomC=c;gRoomQ=vec3(q,z);
 if(gShop>.5){// shelves, stock, a counter, a dark ceiling void
  vec2 k=t==R.z?q:vec2(z,q.y);if(t!=ty){vec2 g=vec2(k.x/.42,k.y/.46),gi=floor(g);float s0=step(.16,fract(g.y));vec4 hc=h4(gi+h.xy*77.);c=mix(vec3(.10,.085,.07),(.08+.62*hc.xyz*hc.w)*(.4+.6*step(.12,fract(g.x))),s0*step(k.y,2.3));if(k.y>2.3)c=vec3(.22,.20,.17)*(.6+.8*h1(vec2(floor(k.x/2.2),h.w*31.)));if(k.y<1.05&&z>2.2&&t==R.z)c*=.35;L*=1.1;}else if(s.y>0.){c*=.35;}else c=vec3(.22,.19,.16)*(.7+.6*step(.5,fract(q.x/.6+floor(z/.6)*.5)));}
 vec3 on=c*warm*L*(1.9/(1.+.05*z*z));
 vec3 off=c*uSkyFill*.34*exp(-z*.42)*(.5+.5*sat(q.y/R.y));
 vec3 r=mix(off,on*(.35+.9*h.z),lit);if(burnt>.5&&t==ty&&s.y<0.)c*=1.8;
 return mix(r,vec3(.012,.010,.009)+c*uSkyFill*.085*exp(-z*.5),burnt);}

// what a pane sees: the other side of the street, otherwise sky. d: tangent space direction (z out of the facade)
void city(vec3 d,vec2 uh,float sd,float dist){
 float o=max(d.z,.02);vec3 c=vec3(0.);float m=0.;
 for(int k=0;k<(FQ>0?2:1);k++){float D=(k==0?mix(38.,112.,vC.y<.5?1.:0.):290.),t=D/o;vec2 p=uh+d.xy*t;float px=(dist+t)*.0016+.02;
  float cw=k==0?37.:52.,ci=floor(p.x/cw+sd*31.),hh=h1(vec2(ci,sd*517.+float(k)*7.)),H=(k==0?48.:90.)+hh*hh*190.,x=fract(p.x/cw+sd*31.)*cw;
  float cov=stepAA(p.y,H,px)*pulse(x,cw,.0,cw-(hh>.5?7.:.6),px);if(p.y<0.)cov=1.;
  vec3 bc=mix(vec3(.75,.8,.9),vec3(1.1,.95,.8),h1(vec2(ci,3.)))*(.55+.6*sat(p.y/140.)),b=bc*uSkyFill*.16+bc*uA[1].xyz*gCSun*.55*smoothstep(H*.25,H*.8,p.y);
  float win=pulse(x,3.1,.5,2.5,px)*pulse(p.y,3.5,1.,2.8,px);b*=1.-.55*win;
  vec2 wc=floor(vec2(x/3.1,p.y/3.5));float lh=h1(wc+ci*13.);b+=win*mix(step(.97-.10*uA[2].w,lh),.05+.08*uA[2].w,sat(px*.7))*vec3(1.1,.66,.32);
  if(p.y<0.)b=uSkyFill*.10+uA[0].xyz*.8;
  b*=mix(.28,1.,smoothstep(0.,11.,abs(p.y)))*(.7+.6*pulse(x,5.2,.4,4.4,px)*step(p.y,5.));b=mix(b,uHaze*.6,1.-exp(-t*.0006));c+=b*cov*(1.-m);m+=cov*(1.-m);if(m>.98)break;}
 gRefl=c/max(m,1e-3);gReflM=m;}
#endif

void facade(){
 float sd=vA.y,style=vA.x,dam=vA.z,night=uA[2].w;vec3 wP=ashWorldPos(-vViewPosition);gCity.xy=ashCity(wP.xz);int sk=int(sd*4096.),sj=(sk+1777)&4095;vec4 S=texelFetch(tNoise,ivec2(sk&63,sk>>6),0),S2=texelFetch(tNoise,ivec2(sj&63,sj>>6),0);// same numbers as kit.js
 float dist=length(vV);vec3 V=vV/dist;fN=vec3(0.,0.,1.);fEmis=vec3(0.);fF0=vec3(.04);fGlass=0.;fBroken=0.;
 vec2 dux=dFdx(vP.xy),duy=dFdy(vP.xy);float fu=length(vec2(dux.x,duy.x)),fh=length(vec2(dux.y,duy.y));
 // sun in facade space
 vec3 nv=normalize(cross(vTv,vBv)),sT=vec3(dot(uSunV,vTv),dot(uSunV,vBv),dot(uSunV,nv));
 vec2 kS=sT.xy/max(sT.z,.02);
 vec3 wallC,trimC,frameC,tint;
 if(style<.5){wallC=mix(vec3(.10,.11,.12),vec3(.30,.31,.32),S.x);trimC=mix(vec3(.10,.10,.105),vec3(.42,.42,.41),step(.5,S.y));frameC=trimC*.8;tint=S.z<.45?vec3(.62,.80,.92):S.z<.75?vec3(.66,.88,.80):vec3(.95,.78,.56);}
 else if(style<1.5){wallC=mix(vec3(.40,.375,.335),vec3(.30,.30,.295),S.x);wallC=mix(wallC,vec3(.47,.41,.33),step(.75,S.y));trimC=wallC*mix(.75,1.2,S.z);frameC=vec3(.07);tint=vec3(.8,.9,.92);}
 else if(style<2.5){wallC=S.x<.45?vec3(.29,.165,.125):S.x<.7?vec3(.19,.125,.10):S.x<.88?vec3(.40,.29,.19):vec3(.34,.30,.27);trimC=mix(vec3(.46,.42,.35),vec3(.36,.35,.33),S.y);frameC=S.z>.5?vec3(.42,.41,.38):vec3(.05,.06,.055);tint=vec3(.85,.92,.92);}
 else{wallC=S.x<.5?vec3(.47,.41,.32):S.x<.8?vec3(.40,.36,.31):vec3(.33,.22,.15);trimC=mix(vec3(.12,.13,.12),wallC*.62,S.y);frameC=vec3(.09,.075,.05);tint=vec3(.85,.9,.9);}
 wallC*=.85+.3*S.w;

 if(vD.w>3.5){// ---- roof
  vec2 p=vP.xy+sd*97.;vec4 t=texture2D(tDetail,p/23.),t2=texture2D(tDetail,p/3.1),n=nz(p/9.);
  // bitumen felt, ballast gravel, patched asphalt, a few pale membranes and copper-green or red-oxide coatings
  float k=S2.x,lt=step(.86,k);vec3 a=k<.34?vec3(.050,.049,.050):k<.60?vec3(.115,.105,.090):k<.80?vec3(.075,.077,.082):k<.86?(S2.y>.5?vec3(.10,.125,.105):vec3(.135,.075,.055)):vec3(.27,.265,.25);
  a*=mix(.98,.60+.75*t.r,1.-.6*smoothstep(90.,400.,dist));if(k>.34&&k<.60)a*=.75+.5*t2.g;                                  // gravel is the only grainy one
  vec2 pc=floor(p/vec2(5.4,3.7)+vec2(.5*mod(floor(p.y/3.7),2.),0.));float ph=h1(pc+sd*93.);a*=mix(1.,ph>.88?.75:ph<.08?1.18:1.,1.-smoothstep(120.,380.,dist));// repairs
  float e=min(min(vP.x,vD.x-vP.x),20.);a*=mix(.55,1.,sat(e/3.));
  float seam=pulse(p.x,1.05,0.,.045,fu)*step(k,.34)+pulse(p.x,1.8,0.,.05,fu)*step(.6,k)+pulse(p.y,9.,0.,.05,fh);a*=1.-.35*sat(seam);
  // water stands along the parapet and dries off towards the middle and with distance
  float nf=1.-smoothstep(90.,320.,dist);ashPud=.8*(1.-smoothstep(1.5,7.,e));float drain=mix(.3,smoothstep(.40,.95,t.r*.6+n.b*.5+.12*ashPud),nf);a*=1.-.35*drain;a=mix(a,a*vec3(.80,.78,.70),lt*drain);
  fRough=mix(.93,.80,drain);fF0=vec3(.03);fF90=.30;
  a*=mix(1.,.25,dam*smoothstep(.45,.7,n.g+t.r*.3));fAlb=a;fN=vec3(0.,0.,1.);gSunVis=1.;gAmbVis=ashSky(wP.y)*mix(.6,1.,sat(e/4.));return;}

 // ---- layout
 float G=vB.w,FH=vB.z,u=vP.x,h=vP.y;
 float ground=step(h,G)*step(vD.y,1.);
 float m=style<.5?.12:style<1.5?.5+S.w*.7:style<2.5?.7+S.w*.6:.9,Wn=max(vD.x-2.*m,1.);
 float bw,pw,d1,wx,wy0,wy1,d2,fr=.055,nx=1.,trans=0.;
 if(style<.5){bw=mix(1.45,2.1,S.x);pw=S.y>.6?.03:.05;d1=S.y>.6?.03:.14;wx=9.;wy0=S.z>.5?.95:.35;wy1=FH-.35;d2=.005;fr=.0;}
 else if(style<1.5){if(S.z>.62){bw=mix(3.,4.2,S.x);pw=0.;d1=0.;wx=9.;wy0=1.;wy1=FH-.55;d2=.32;nx=3.;}else{bw=mix(3.2,4.6,S.x);pw=mix(.22,.6,S.y);d1=mix(.25,.6,S.w);wx=bw*.5-pw-.04;wy0=S.w>.5?.95:.55;wy1=FH-.45;d2=.14;nx=S.x>.5?3.:2.;}}
 else if(style<2.5){bw=mix(2.3,3.1,S.x);pw=0.;d1=0.;wx=mix(.55,.78,S.y);wy0=.85;wy1=FH-.62;d2=.24;fr=.07;trans=1.;}
 else{bw=mix(2.2,2.9,S.x);pw=mix(.34,.5,S.y);d1=mix(.4,.7,S.z);wx=bw*.5-pw-.1;wy0=.95;wy1=FH-.5;d2=.14;fr=.06;trans=1.;}
 // variety: glazed corners, louvred plant floors
 float louv=0.,H0=G,FHc=FH,fli=floor((h-G)/FH);
 if(ground<.5&&style<1.5&&vB.y>75.&&mod(fli+floor(S2.x*9.),13.+floor(S2.y*7.))<.5)louv=1.;
 if(ground>.5){bw=style<.5?4.2:mix(4.,5.6,S.y);pw=style<.5?.12:.42;d1=.5;wx=9.;wy0=.45;wy1=G-1.35;d2=.15;fr=.08;nx=2.;trans=0.;H0=0.;FHc=G;}
 float nb=max(1.,floor(Wn/bw+.5));bw=Wn/nb;wx=min(wx,bw*.5-pw);float g=bw*.5-pw,ci0=floor((u-m)/bw);
 if(ground<.5&&style>.5&&S2.z>.55&&(ci0<.5||ci0>nb-1.5)&&style<2.6){wx=g-.05;wy0=.45;nx=2.;}
 float u0=u-m-bw*.5,inU=stepAA(0.,u-m,fu)*stepAA(u,vD.x-m,fu);
 float yTop=vD.z-(style<.5?.9:1.5);
 float y=h-H0,fTop=floor((yTop-H0)/FHc+.01);
 float inY=ground>.5?1.:stepAA(h,H0+fTop*FHc,fh)*stepAA(max(vD.y,H0),h,fh);
 inY*=1.-louv;
 vec2 s=-V.xy/max(V.z,.035);s=clamp(s,-14.,14.);
 float D2=d1+d2;

 // ---- blown-out regions: wall gone, floor slabs and rooms open
 float hole=0.,holeN=1.,soot=0.,hJ=0.;vec2 hp=vec2(u+vD.w*211.,h);float hT=holeT(dam);
 if(dam>.22){vec2 bs=style>1.5&&style<2.5?vec2(.48,.30):vec2(.9,.7),bq=floor(hp/bs+vec2(.5*mod(floor(hp.y/bs.y),2.),0.));float jag=(texture2D(tDetail,hp/9.).r-.5)*.16+(h1(bq+sd*77.)-.5)*.075*step(max(fu,fh),.6)+(texture2D(tDetail,hp/1.7).r-.5)*.03,hv=holeF(hp,sd)+jag;hJ=jag;hole=step(hT,hv)*step(vD.y+.5,h);
  holeN=hv-hT;float a=holeF(hp-vec2(jag*9.,3.5),sd),b=holeF(hp-vec2(jag*14.,8.),sd),c=holeF(hp-vec2(jag*20.,15.),sd);
  soot=max(max(smoothstep(hT-.13,hT+.03,hv),smoothstep(hT-.08,hT+.05,a)*.95),max(smoothstep(hT-.05,hT+.07,b)*.8,smoothstep(hT-.03,hT+.1,c)*.55));}
 if(hole>.5){d1=0.;pw=0.;g=bw*.5;wx=g;wy0=.0;wy1=FHc-.36;d2=0.;D2=0.;inU=1.;if(ground<.5)inY=1.;fr=0.;nx=1.;trans=0.;}

 // ---- filtered coverage of glass and piers
 float xa=max(max(-g,-g-s.x*d1),max(-wx-s.x*d1,-wx-s.x*D2)),xb=min(min(g,g-s.x*d1),min(wx-s.x*d1,wx-s.x*D2));
 float ya=max(wy0-s.y*d1,wy0-s.y*D2),yb=min(wy1-s.y*d1,wy1-s.y*D2);
 float Gx=pulse(u0,bw,xa,xb,fu),Gy=pulse(y,FHc,ya,yb,fh),Gc=Gx*Gy*inU*inY;
 float Pc=pw>0.?1.-pulse(u0,bw,-g,g,fu)*inU:0.;

 // ---- the point hit
 float ci=floor((u0+bw*.5)/bw),x0=u0-ci*bw,cf=floor((y+s.y*D2)/FHc),y0=y-floor(y/FHc)*FHc;
 vec2 p1=vec2(x0+s.x*d1,y+s.y*d1),p2=vec2(x0+s.x*D2,y+s.y*D2-cf*FHc);
 float gci=ci,far=smoothstep(.35,1.1,max(fu/bw,fh/FHc));
 vec4 hw=h4(vec2(gci+vD.w*37.,cf+floor(sd*4099.)));

 // ---- wall
 vec2 tuv=hp;vec4 tx;float bricky=style>1.5&&style<2.5&&ground<.5?1.:0.;
 
#ifdef FAR
 tx=vec4(.5,.5,.5,.6);
#else
 tx=vec4(.5,.5,.5,.6);if(max(fu,fh)<.9){if(bricky>.5)tx=textureGrad(tBrick,tuv/2.4,dux/2.4,duy/2.4);else tx=textureGrad(tConc,tuv/3.7+sd*7.,dux/3.7,duy/3.7);}
#endif
 vec4 dt=texture2D(tDetail,tuv/29.+sd*3.),st=texture2D(tDetail,vec2(tuv.x/17.,tuv.y/130.)+sd*5.);
 vec3 W=wallC*(bricky>.5?.25+tx.r*1.5:.62+tx.r*.75);float wR=mix(.78,.98,tx.a);vec2 wn=(tx.gb*2.-1.)*(bricky>.5?.9:.55);
 float yf=mod(y,FHc);
 bool inner=false;float rest=1.-sat(Pc);
 float ao=1.,sideHit=0.;vec3 N=vec3(0.,0.,1.);float sv=1.;
 if(hole<.5){
  if(style<.5&&ground<.5){// spandrel glass / metal panels between floors
   W=mix(wallC*.55,tint*.10,step(.35,S.w));wR=.22;wn*=.1;fF0=vec3(.06);}
  else if(style<1.5&&ground<.5){float j=pulse(yf,FHc,FHc-.02,FHc,fh)+pulse(u0+bw*.5,bw,-.01,.01,fu);W*=1.-.5*sat(j);if(pw>0.&&yf<wy0)W=mix(W,trimC*(.62+tx.r*.75),.8);}
  else if(bricky>.5){// stone lintels and sills, belt courses
   float sx=pulse(u0,bw,-wx-.14,wx+.14,fu),li=sx*(pulse(y,FHc,wy1,wy1+.24,fh)+pulse(y,FHc,wy0-.14,wy0,fh))*inU*inY;float belt=pulse(y,FHc*4.,-.22,.12,fh)*S.y;
   vec3 tc=trimC*(.6+.8*dt.g);W=mix(W,tc,sat(li+step(.45,S.y)*belt));wn*=1.-.8*sat(li);
   W*=1.-.55*sx*pulse(y,FHc,wy0-.20,wy0-.14,fh)*inY;}
  else if(style>2.5&&ground<.5){// ribbed metal or carved spandrel
   if(yf<wy0||yf>wy1){float rb=pulse(x0,.32,.0,.13,fu);W=mix(W,trimC*(.7+.6*dt.g),.85);W*=1.-.42*rb;wR=.55;}
   float bl=pulse(y,1.15,0.,.022,fh);W*=1.-.4*bl*Pc;}
  if(ground>.5){// shopfront: dark frame, sign band, stallriser
   float shop=floor(ci/2.);vec4 hs=h4(vec2(shop+vD.w*11.,sd*911.));W=mix(W,mix(vec3(.05),hs.xyz*.35+.04,.6)*(.6+tx.r*.7),step(y,wy1+1.)*.9);wR=.5;
   float sb=step(wy1+.12,y)*step(y,wy1+.88);if(sb>.5&&hs.w>.35){vec3 sc=mix(vec3(.55,.5,.42),hs.zyx*.6+.1,.6);W=sc*(.5+.4*dt.g);float lt=step(1.-vA.w*.8,h1(vec2(shop,sd*77.)));float txt=pulse(x0+hs.x*3.,.42,.05,.27+.1*hs.y,fu)*step(wy1+.3,y)*step(y,wy1+.7);W=mix(W,vec3(.8),txt*.6);fEmis+=lt*sc*(1.-.5*txt)*.9;}
  }
  float inWinX=step(abs(p1.x),wx),wy=mod(p1.y,FHc),inWin=inWinX*step(wy0,wy)*step(wy,wy1)*inU*inY;
  if(abs(p1.x)>g&&Pc<.999&&abs(s.x)>1e-3){// flank of a pier
   float t=(sign(s.x)*g-x0)/s.x;N=vec3(-sign(s.x),0.,0.);sideHit=1.;ao=1.-.45*sat(t/max(d1,.01));W=wallC*(.62+tx.r*.75);wR=.9;sv=step(0.,-sign(s.x)*sT.x);}
  else if(inWin>.5&&far<.99){// reveal, sill or head of the opening
   float ex=s.x>0.?(wx-p1.x)/max(s.x,1e-3):(-wx-p1.x)/min(s.x,-1e-3),ey=s.y>0.?(wy1-wy)/max(s.y,1e-3):(wy0-wy)/min(s.y,-1e-3);
   if(ex<ey)N=vec3(-sign(s.x),0.,0.);else N=vec3(0.,-sign(s.y),0.);ao=ex<ey?.6:(s.y>0.?.42:.95);sideHit=1.;W=mix(wallC,trimC,.5)*(.6+dt.g*.7);if(style<.5)W=frameC;}
  else if(pw>0.||d1>0.){ao=1.-.35*sat(d1/.6)*(1.-sat((g-abs(p1.x))/.5))*(1.-far);
   float xs=p1.x+kS.x*d1,lit=mix(1.-smoothstep(g-.02-fu,g+.02+fu,abs(xs)),sat(1.-abs(kS.x)*d1/(2.*g)),far);sv=lit;}
 }
 if(louv>.5){W=trimC*.55*(.5+.6*pulse(y,.28,0.,.17,fh));wR=.6;}
 else if(style>.5&&ground<.5&&S2.w>.45){float ac=step(.80,h1(vec2(ci+vD.w*7.,sd*313.)));W=mix(W,W*(S2.w>.72?vec3(1.5,1.42,1.3):vec3(.55,.60,.66)),ac*.8);}
 vec3 pierC=(style<.5?trimC:wallC*(.62+tx.r*.75));float pierR=style<.5?.42:.9;
 if(style>2.5){pierC*=1.-.3*pulse(y,1.15,0.,.022,fh);float fl=pulse(x0+bw*.5,bw,-.06,.06,fu);pierC*=1.-.35*fl;}
 if(style>.5&&style<1.5)pierC*=1.-.4*pulse(y,FHc,-.012,.012,fh);
 float pk=Pc*(1.-hole);
 vec3 alb=mix(W*mix(ao,.8,far),pierC,pk);float rough=mix(wR,pierR,pk);vec3 nrm=normalize(mix(N,vec3(0.,0.,1.),max(pk,far)));nrm=normalize(nrm+vec3(wn*(1.-far),0.));sv=mix(sv,1.,pk);
 if(style<.5)fF0=mix(fF0,vec3(.35),pk*.6);

 // ---- weathering: runs under sills, drips from the top, dirt near the ground
 float run=pow(st.a,1.6);float under=pulse(u0,bw,-wx,wx,fu)*sat(1.-(wy0-yf)/1.6)*step(yf,wy0)*step(.3,wy0);
 float dirty=mix(.35,1.,S2.y);
 if(style>.5||ground>.5){alb*=1.-dirty*.62*run*(under*.75+.42)*inY*(1.-ground*.6);
  alb*=1.-dirty*.65*sat(st.a*1.7-.35)*exp(-max(vD.z-h,0.)/mix(5.,16.,S2.z));
  alb*=mix(1.,.62+.6*dt.r,.8);alb*=.68+.32*sat(h/9.);}
 else{alb*=.75+.4*dt.r;alb*=1.-.4*exp(-max(vD.z-h,0.)/6.)*st.a;}

 // ---- glass and rooms
 float burntR=0.;
 if(dam>.04){float bn=nz(vec2(gci+vD.w*37.,cf)/3.7+sd*41.).b;burntR=step(1.-dam*.62,bn*.62+hw.w*.42);burntR=mix(burntR,dam*.4,far);
#ifndef FAR
  // soot plumes above burnt windows (this floor's window and the one below)
  if(hole<.5&&ground<.5&&far<.97){float col=ci+vD.w*37.,k=floor((y-wy1)/FHc),sw=1.-smoothstep(wx*.7,wx+.75,abs(x0+(dt.r-.5)*1.4));
   for(int i=0;i<(FQ>1?3:1);i++){float f=k-float(i);vec4 hb=h4(vec2(col,f+floor(sd*4099.)));float b=step(1.-dam*.62,nz(vec2(col,f)/3.7+sd*41.).b*.62+hb.w*.42);
    float dy=y-(f*FHc+wy1);soot=max(soot,b*sw*exp(-dy/(1.6+3.*hb.x))*(.55+.6*st.a)*step(-.01,dy)*(1.-far)+far*dam*.12);}}
#endif
 }
 if(Gc>.002){
  float rn=style<.5?floor(3.+S.x*3.):style<2.5&&style>1.5?1.:ground>.5?1.:floor(1.+S.y*2.),ri=floor(ci/rn);if(hole>.5)rn=2.,ri=floor(ci/2.);
  vec4 hr=h4(vec2(ri+vD.w*53.,cf+floor(sd*2731.)));float fl=h1(vec2(cf+3.,sd*3571.));
  float share=vA.w*(.40+.95*night),office=style<1.5?1.:0.;if(ground>.5)share=sat(share*2.2+.12)*step(dam,.75);
  float lit=max(step(1.-share*mix(1.,.62,office),hr.x),office*step(1.-share*.42,fl)*step(.25,hr.y));
  lit=mix(lit,share*.75,far)*(1.-burntR)*(1.-hole);
  float cl=mix(.0,1.,nz(vec2(ci,cf)*.23+sd*17.).a);lit*=mix(1.,.35+1.3*cl,far);
  float RW=rn*bw,rx=p2.x+bw*.5+(ci-ri*rn)*bw,z=0.;vec3 R=vec3(RW,FHc-.36,hole>.5?mix(5.,9.,hr.z):mix(3.6,6.5,hr.z));
#ifdef FAR
  vec3 rc=vec3(0.);float farR=1.;
#else
  float farR=far;gShop=ground*(1.-hole);float seeR=1.-step(160.,dist)*(1.-step(.5,lit))*(1.-hole);vec3 rc=far<.98&&seeR>.5?room(vec2(rx,clamp(p2.y,0.,R.y-.01)),s,R,hr.yzwx,lit,max(burntR,hole),z):vec3(0.);if(seeR<.5)farR=1.;
#endif
  vec3 avg=mix(uSkyFill*.035,mix(vec3(1.,.66,.36),vec3(1.,.88,.7),hr.y)*.62,lit)*(1.-.7*burntR);rc=mix(rc,avg*(.55+.9*mix(hr.z,.5,far)),farR);
  vec3 dif=vec3(.015);
  // blinds and curtains just behind the pane
  if(style<.5)hw.xyz=vec3(hr.y*.86+.10*step(.93,hw.x),hr.z,.5);// an office draws its blinds together, not pane by pane
  float bk=step(style<.5?.56:.42,hw.x)*(1.-burntR)*(1.-hole)*(1.-ground),bd=mix(wy1,wy0,hw.x>.86?1.:hw.y*hw.y*.9),onB=bk*stepAA(bd,p2.y,fh)*(1.-far)+far*bk*.3;
  if(style>1.5&&hw.z>.6){float cw=wx*(.25+.4*hw.y);onB=max(onB*step(hw.z,.8),(1.-stepAA(cw*.6,wx-abs(p2.x),fu))*bk*(1.-far));}
#ifdef FAR
  float sl=.5;
#else
  float sl=style<1.5?pulse(p2.y,.09,0.,.05,fh):pulse(p2.x,.16,0.,.08,fu);
#endif
  float cq=h1(hr.xy*733.);vec3 bc=(cq<.58?vec3(.52,.49,.44):cq<.86?vec3(.36,.38,.40):cq<.90?vec3(.33,.17,.14):cq<.94?vec3(.20,.25,.23):cq<.97?vec3(.44,.37,.25):vec3(.20,.22,.30))*(.65+.35*sl);dif=mix(dif,bc*.55,onB);rc=mix(rc,bc*lit*vec3(1.,.70,.42)*.75,onB);
  // frames, glazing bars
  float bars=0.;if(fr>0.){float bx=1.-stepAA(fr,wx-abs(p2.x),max(fu,.01));bx=max(bx,nx>1.?pulse(p2.x+wx,2.*wx/nx,-fr*.45,fr*.45,fu):0.);
   float by=max(1.-stepAA(fr,p2.y-wy0,max(fh,.01)),1.-stepAA(fr,wy1-p2.y,max(fh,.01)));if(trans>.5)by=max(by,pulse(p2.y-mix(wy0,wy1,.5),99.,-fr*.4,fr*.4,fh));
   bars=mix(sat(max(bx,by)),.16,far)*(1.-burntR*step(.5,hw.z));}
  // panes: gone, cracked or whole
  float gone=max(hole,burntR);
#ifndef FAR
  if(dam>.05&&(hw.y>1.-dam*.75||far>0.)){float shard=dist<400.?texture2D(tDetail,p2/2.3+hw.xy).r:.5,e=min(wx-abs(p2.x),min(p2.y-wy0,wy1-p2.y));float br=step(1.-dam*.75,hw.y);gone=max(gone,br*step(.10+.5*hw.x*shard,e+.12*shard)*(1.-far)+far*br*.6);}
#endif
  // reflection: every panel sits at its own slight angle and bows a little
  vec2 tl=(h4(vec2(ci+vD.w*37.,cf*3.+step(wy0,p2.y))+sd*999.).xy-.5)*(style<.5?.022:.045),bow=vec2(p2.x/max(wx,.1),(p2.y-.5*(wy0+wy1))/max(wy1-wy0,.1))*(style<.5?.0075:.012);
#ifndef FAR
  if(dist<350.)bow+=(texture2D(tDetail,(p2+hw.xy*40.)/9.).rg-.5)*.012*(style<.5?1.:1.6);
#endif
  vec3 gn=normalize(vec3((tl+bow)*(1.-far*.6),1.));float ndv=max(dot(gn,V),.0);vec3 rd=reflect(-V,gn);
  float F0g=style<.5?.17+.13*S2.x:.075;vec3 F0c=mix(vec3(F0g),tint*F0g*1.15,style<.5?.8:.2);
#ifndef FAR
  gCSun=max(0.,-dot(uSunV,nv)*.8+.2)*uA[1].w;city(rd,vP.xy,sd,dist);
#endif
  vec3 trans3=mix(vec3(1.),tint*(style<.5?.62:.85),1.-gone);rc*=trans3;dif*=trans3;
  float Gg=Gc*(1.-bars);
  // slab edges and rubble at a hole
#ifdef FAR
  if(hole>.5){rc+=step(.93-.10*dam,hr.w)*step(.5,dam)*vec3(1.6,.5,.09);dif=vec3(.03);Gg=Gc;}
#else
  if(hole>.5){vec4 rb=texture2D(tConc,tuv/1.9);float deep=sat(z/7.);
   // a few rooms are still burning: light falls off from a fire on the floor
   float burning=step(.93-.10*dam,hr.w)*step(.5,dam)*step(.5,nz(vec2(ri,cf)/5.+sd*9.).r),fk=.75+.25*sin(uTime*(7.+hr.x*6.)+hr.y*40.)*sin(uTime*3.1+hr.x*20.);
   vec3 fp=gRoomQ-vec3(RW*(.3+.4*hr.x),.4,R.z*.6);float fl2=dot(fp,fp);vec3 fg=vec3(1.,.30,.055);
   rc+=burning*fk*fg*(gRoomC*5./(1.+.9*fl2));
   vec4 fa=texture2D(tDetail,vec2(rx/6.+hr.x*7.,p2.y/7.-uTime*.33));float flm=smoothstep(.25,.75,fa.r+.35-p2.y/(1.2+1.6*hr.y)+.25*fa.g-.3*abs(rx/RW-.5));rc+=burning*flm*vec3(5.,1.7,.32)*(1.-far*.7);
   float cl2=step(abs(rx-RW*.5+s.x*1.6),.35)*step(1.6,z);rc=mix(rc,vec3(.10,.095,.09)*uSkyFill*.35,cl2);
   float hh=holeF(hp+s*.32,sd)+hJ-hT;float edge=step(hh,0.);
   dif=mix(vec3(.02),vec3(.34,.31,.27)*(.3+rb.r),edge);rc*=1.-edge;Gg=Gc;}
#endif
  // boarded-up panes
  float bd2=step(hw.y,.010+.10*dam)*(1.-hole)*(1.-far);dif=mix(dif,vec3(.30,.21,.12)*(.6+.5*dt.g),bd2);rc*=1.-bd2;gone=max(gone,bd2);
  fGlass=Gg*(1.-gone);fBroken=gone;fF90=1.-.97*Gg*gone;
  alb=mix(mix(alb,frameC*(1.-.4*st.a),Gc*bars),dif,Gg);fEmis=mix(fEmis,rc,Gg);
  rough=mix(rough,mix(style<.5?.06:.09,.9,gone),Gg);fF0=mix(fF0,mix(F0c,vec3(.02),gone),Gg);
  nrm=normalize(mix(nrm,gn,Gg));
  // sun reaching the pane past piers and reveals
  float xs=p2.x+kS.x*D2,ys=p2.y+kS.y*D2;float lg=(1.-smoothstep(g-fu,g+fu+.02,abs(xs)))*(1.-smoothstep(wy1-fh,wy1+fh+.02,ys));sv=mix(sv,mix(lg,sat(1.-abs(kS.x)*D2/(2.*g)),far),Gg);
 }
#ifdef FAR
 if(hole>.5&&Gc<.5)alb=vec3(.16);
#else
 if(hole>.5&&Gc<.5){vec4 rb=texture2D(tConc,tuv/1.9);alb=vec3(.33,.31,.28)*(.35+rb.r)*mix(.5,1.,step(.5,fract(u*1.3)));nrm=normalize(vec3((rb.gb*2.-1.)*1.2,1.));rough=.95;fF0=vec3(.04);}
#endif
 float so=sat(soot)*(.72+.4*dt.g);if(hole<.5||Gc<.5)alb=mix(alb,vec3(.014,.012,.011),so*.93);else alb*=1.-.5*so;
 fEmis*=1.-so*.6*(1.-hole);rough=mix(rough,.96,so);fF0=mix(fF0,vec3(.02),so);fGlass*=1.-so*.8;fF90*=1.-.9*so;if(fGlass<.5)fF90*=.75;
 fAlb=max(alb,vec3(.004));fRough=rough;fN=nrm;gSunVis=sat(sv);
 // some towers keep their crown floodlit
 float cr=step(.80,S2.w)*step(95.,vB.y)*step(dam,.5)*(1.-smoothstep(2.,26.,vB.y-h))*.55*step(1.,vD.y);fEmis+=cr*night*alb*vec3(1.7,1.15,.62)*(1.-Gc*.8)*(.55+.45*pulse(u0,bw*2.,-.6,.6,max(fu,2.)));
 gAmbVis=ashSky(wP.y)*mix(1.,.72,sat(1.-h/5.))*(hole>.5&&Gc>.5?.35:1.);
}
`;
const RUIN=/*glsl*/`{// shredded top: whole bays and storeys missing
 if(vD.w>3.5)discard;
 float ry=vC.x,FH=vB.z,x=vP.x+vD.w*211.,k=vP.y-ry;vec2 c=vec2(floor(x/3.1),floor(vP.y/FH));
 float e=holeF(vec2(x,ry)*1.4,vA.y)*2.-.55+(texture2D(tDetail,vec2(x,vP.y)/7.).r-.5)*.5+(h1(c+vA.y*77.)-.5)*.55;
 float H=max(vD.z-ry,1.);if(k>e*H)discard;}`;

export function makeFacade(ctx,tiles,lattice){
  const U={tNoise:{value:lattice.texture},tDetail:{value:tiles.detail},tConc:{value:tiles.concrete},tBrick:{value:tiles.brick},uSunV:{value:new THREE.Vector3()},uHaze:{value:new THREE.Color(.42,.3,.24)},uSkyFill:{value:new THREE.Color(.42,.45,.52)},uTime:ctx.uniforms.uTime};
  const make=(ruin,far=false)=>{const m=new THREE.MeshStandardMaterial({side:ruin?THREE.DoubleSide:THREE.FrontSide});
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+VPARS).replace('#include <begin_vertex>','#include <begin_vertex>\n'+VMAIN);
      s.fragmentShader=s.fragmentShader
        // declared after the lighting globals it writes to
        .replace('#include <clipping_planes_pars_fragment>','#include <clipping_planes_pars_fragment>\n'+FPARS(far?0:ctx.q.detail,far))
        .replace('#include <map_fragment>',(ruin?RUIN:'')+'facade();'+(ruin?'if(!gl_FrontFacing){vec4 r=texture2D(tConc,vP.xy/3.);float sl=pulse(vP.y-vB.w,vB.z,-.18,.18,.1);fAlb=vec3(.20,.18,.16)*(.3+r.r)*(1.-.35*sl);fEmis=vec3(0.);fF0=vec3(.03);fRough=.95;fGlass=0.;fN=vec3(0.,0.,1.);gAmbVis*=.55;gSunVis=1.;}':'')+'diffuseColor.rgb=fAlb;totalEmissiveRadiance=fEmis;')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=fRough;')
        .replace('#include <normal_fragment_maps>','normal=normalize(vTv*fN.x+vBv*fN.y+normalize(cross(vTv,vBv))*fN.z*faceDirection);')
        .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor=fF0;material.specularF90=mix(fF90,1.,smoothstep(.45,.9,gWetS));')
        .replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n'+(far?`{vec3 rv=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);float ta=max(gCity.x-ashWP.y,0.)/70.,see=mix(1.,smoothstep(ta*.2,ta*1.2+.02,rv.y/max(length(rv.xz),.02)),gCity.y);
gRefl=uSkyFill*.13+uA[1].xyz*.35*max(0.,-dot(uSunV,normal));gReflM=1.-see;}\n`:'')+'radiance=mix(radiance*mix(gAmbVis,1.,fGlass),gRefl,gReflM*fGlass);')
      if(!ruin&&!far&&ctx.params?.has('fdbg'))s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\ngl_FragColor=vec4('+ctx.params.get('fdbg')+',1.);')};
    m.customProgramCacheKey=()=>'ash-facade'+ruin+far;return m};
  return{solid:make(false),ruin:make(true),far:make(false,true),U}}
