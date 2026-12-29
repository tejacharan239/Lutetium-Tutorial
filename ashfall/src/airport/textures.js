// All surface detail is generated once on the GPU: two tiling ground textures and two 8-layer arrays for objects.
import * as THREE from 'three';
export const TN=/*glsl*/`
float H(vec2 p,float n){p=mod(p,n);vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+n*.0131);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float V(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i,n),H(i+vec2(1,0),n),f.x),mix(H(i+vec2(0,1),n),H(i+vec2(1,1),n),f.x),f.y);}
float V2(vec2 p,vec2 n){p*=n;vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define HH(o) H(mod(i+o,n)+vec2(3.7,n.y*1.7),997.)
 return mix(mix(HH(vec2(0)),HH(vec2(1,0)),f.x),mix(HH(vec2(0,1)),HH(vec2(1,1)),f.x),f.y);}
float F(vec2 p,float n){float a=.5,s=0.,w=0.;for(int i=0;i<5;i++){s+=a*V(p,n);w+=a;a*=.55;n*=2.;p+=.137;}return s/w;}
vec3 W(vec2 p,float n){p*=n;vec2 i=floor(p),f=fract(p);float a=9.,b=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),q=i+o;vec2 r=o+vec2(H(q,n),H(q+19.7,n))-f;float d=dot(r,r);if(d<a){b=a;a=d;id=H(q+7.3,n);}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b),id);}
float crack(vec2 p,float n,float w){p+=(vec2(F(p,6.),F(p+.5,6.))-.5)*.16+(vec2(F(p,40.),F(p+.5,40.))-.5)*.02;vec3 c=W(p,n);return 1.-smoothstep(0.,w,c.y-c.x);}
`;
const VS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function quad(ctx,rt,frag,uniforms={},layer=0){const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,vertexShader:VS,fragmentShader:'varying vec2 v;\n'+frag}),q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;const r=ctx.renderer,old=r.getRenderTarget(),oa=r.autoClear;r.autoClear=false;r.setRenderTarget(rt,layer);r.render(q,new THREE.Camera());r.setRenderTarget(old);r.autoClear=oa;m.dispose();q.geometry.dispose()}
const target=(ctx,w,h,o)=>new THREE.WebGLRenderTarget(w,h,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,depthBuffer:false,anisotropy:Math.min(ctx.q.detail>0?8:4,ctx.renderer.capabilities.getMaxAnisotropy()),...o});

/** D0: r stones/grain, g soft blotches, b cracks, a pits. D1: rg normal, b grass/earth height, a grass tint noise */
export function groundTextures(ctx){const s=ctx.q.detail>0?1024:512,d0=target(ctx,s,s),d1=target(ctx,s,s);
  quad(ctx,d0,TN+`void main(){vec3 a=W(v,64.),b=W(v+.31,110.);float st=max(smoothstep(.55,.15,a.x)*(.5+.5*a.z),smoothstep(.5,.15,b.x)*(.35+.5*b.z));
   float cr=max(crack(v,3.,.022)*smoothstep(.40,.56,F(v+.2,4.)),crack(v+.41,9.,.03)*.75*smoothstep(.52,.66,F(v+.63,3.)));
   float g=F(v,5.),pit=smoothstep(.62,.72,V(v,90.))*smoothstep(.45,.6,F(v+.7,7.));gl_FragColor=vec4(st*.8+.2*V(v,256.),clamp((g-.5)*1.7+.5,0.,1.),cr,pit);}`);
  quad(ctx,d1,TN+`float hs(vec2 p){vec3 a=W(p,64.),b=W(p+.31,110.);return max(smoothstep(.6,.1,a.x)*(.5+.5*a.z),smoothstep(.55,.1,b.x)*(.35+.5*b.z))*.7+V(p,200.)*.3-crack(p,3.,.03)*.6*smoothstep(.40,.56,F(p+.2,4.));}
   float gr(vec2 p){vec2 w=(vec2(F(p,7.),F(p+.5,7.))-.5)*.18;float a=V2(p+w,vec2(150.,26.)),b=V2(p.yx-w+.2,vec2(140.,30.)),c=V2(p+w*.6+.6,vec2(90.,90.));return max(max(a,b*.95)*smoothstep(.25,.7,F(p+.1,16.)),c*.55);}
   void main(){float e=1./${s}.,h=hs(v);vec2 n=vec2(h-hs(v+vec2(e,0.)),h-hs(v+vec2(0.,e)))*${(s/512*1.1).toFixed(2)};gl_FragColor=vec4(clamp(n*.5+.5,0.,1.),gr(v),F(v+.37,9.));}`);
  return{d0:d0.texture,d1:d1.texture}}

// ---- object layers. Each branch gives: float h (height, for the normal), l (brightness, .5 = unchanged), rust 0..1, dr (roughness offset -.5..5)
const OBJ=/*glsl*/`
float line(float x,float w){return 1.-smoothstep(0.,w,abs(x));}
float riv(vec2 p,vec2 n,float r){vec2 f=fract(p*n)-.5;f/=n;return smoothstep(r,r*.4,length(f));}
// seams on a grid with staggered rows
vec4 surf(vec2 p,int k){float h=.5,l=.5,ru=0.,dr=0.;
 if(k==0){ // airliner skin: u 0..1 = 4 m along, v 0..1 belly to crown (about 6.3 m)
  float sv=min(min(min(abs(p.y-.2),abs(p.y-.42)),abs(p.y-.7)),abs(p.y-.9)),su=min(abs(fract(p.x*2.+.02)-.5),1.)*.5;
  float seam=max(line(sv,.0016),line(su,.0022));float rv=max(riv(vec2(p.x,p.y),vec2(80.,1.),.0)*0.,smoothstep(.010,.004,abs(sv-.007))*step(.5,fract(p.x*90.)))+smoothstep(.007,.003,abs(su-.006))*step(.5,fract(p.y*130.));
  float str=V2(p+vec2(0.,F(p,9.)*.05),vec2(70.,2.))*V2(p+.3,vec2(24.,3.));float b=F(p,6.);
  l=.5+(b-.5)*.10-seam*.24-rv*.07-str*.17*smoothstep(1.,.3,p.y)-smoothstep(.22,.0,p.y)*.16*(.6+b*.8);h=.5-seam*.5-rv*.12+(F(p+.4,4.)-.5)*.5;dr=(b-.5)*.35+str*.3;ru=smoothstep(.78,.95,str)*.25;
  // windows: 7 per 4 m, .25 x .36 m, row at v=.585
  vec2 w=vec2((fract(p.x*7.5)-.5)*.533,(p.y-.585)*6.3);vec2 q=abs(w)-vec2(.055,.095);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.07;float id=H(floor(vec2(p.x*7.5,3.)),7.5*8.);
  float win=smoothstep(.006,-.006,d),fr=smoothstep(.035,.02,abs(d-.022));l=mix(l,mix(.03,.12+.1*id,step(.62,id)),win);l+=fr*.05;h-=win*.4;h+=fr*.3;dr=mix(dr,-.42,win);ru*=1.-win;
 }else if(k==1){ // painted sheet metal, 2 m
  vec2 g=p*vec2(2.,3.);g.x+=.5*step(1.,mod(floor(g.y),2.));vec2 e=.5-abs(fract(g)-.5);e/=vec2(2.,3.);float s=max(line(e.x,.003),line(e.y,.003));float r=riv(p,vec2(34.,34.),.004)*step(min(e.x,e.y),.03)*step(.012,min(e.x,e.y));
  float b=F(p,5.),str=V2(p+vec2(F(p,8.)*.04,0.),vec2(60.,3.))*F(p+.6,5.);float ch=smoothstep(.60,.68,F(p+.2,14.)+(1.-smoothstep(0.,.05,min(e.x,e.y)))*.13);
  l=.5+(b-.5)*.22-s*.22-str*.22;ru=clamp(ch*.9+smoothstep(.42,.6,str)*.35,0.,1.);h=.5-s*.45+r*.25-ch*.2+(F(p+.3,3.)-.5)*.8;dr=(b-.5)*.4+ch*.3;
 }else if(k==2){ // burnt, rusting steel and ash, 2 m
  float a=F(p,5.),b=F(p+.4,18.),c=F(p+.7,60.);float ash=smoothstep(.55,.72,F(p+.15,7.)+b*.12);
  l=.34+a*.3+c*.16-b*.1;l=mix(l,.86,ash*.55);ru=smoothstep(.42,.62,a+(b-.5)*.5)*(1.-ash*.8);h=a*1.2+b*.5+c*.25;dr=.1+ash*.2;
 }else if(k==3){ // concrete, 4 m: board marks, form ties, water stains, spalls
  float a=F(p,6.),b=F(p+.5,40.);vec2 e=abs(fract(p*vec2(2.,4.)+.5)-.5)/vec2(2.,4.);float s=max(line(e.x,.0014),line(e.y,.0014));float st=V2(p+vec2(F(p,10.)*.03,0.),vec2(46.,2.))*smoothstep(.35,.7,F(p+.8,4.));float sp=smoothstep(.66,.70,F(p+.27,8.));
  float tie=smoothstep(.007,.004,length((fract(p*vec2(4.,4.))-.5)/4.));l=.5+(a-.5)*.4+(b-.5)*.22-s*.13-st*.36-sp*.08-tie*.2;ru=st*.25*sp;h=b*.5+a*.6-s*.25-sp*1.1-tie*.5;dr=(a-.5)*.2;l-=crack(p,3.,.012)*.25*smoothstep(.45,.6,F(p+.6,3.));
 }else if(k==4){ // corrugated sheet, 2 m, ribs along v
  float x=fract(p.x*10.),r=smoothstep(.08,.24,x)*smoothstep(.92,.76,x);float lap=line(fract(p.x*2.)-.5,.004)+line(fract(p.y)-.5,.003);float str=V2(p+vec2(F(p,8.)*.02,0.),vec2(80.,2.)),a=F(p,5.);
  ru=.7*clamp(smoothstep(.62,.95,str*a*2.+(1.-r)*.08)+smoothstep(.02,.0,abs(p.y-.5))*.35*str,0.,1.);l=.5+(a-.5)*.3-lap*.2-(1.-r)*.10-str*.12;h=r*2.4-lap*.3+a*.3;dr=(a-.5)*.3;
 }else if(k==5){ // dirty, crazed glass
  float a=F(p,6.),c=crack(p,4.,.02)*smoothstep(.5,.6,F(p+.3,3.)),str=V2(p,vec2(50.,2.))*a;l=.42+(a-.5)*.3+c*.4+str*.25;h=.5+c*.3+(a-.5)*.15;dr=c*.4+str*.5+smoothstep(.5,.8,a)*.25;
 }else if(k==6){ // cloth, sandbags, tarpaulin
  float w=sin(p.x*402.)*sin(p.y*402.),a=F(p,5.),f=F(vec2(p.x*.5+p.y*.5,p.y-p.x)+.2,4.);l=.5+(a-.5)*.4+w*.05-smoothstep(.55,.75,f)*.12;h=f*2.6+w*.10+a*.6;
 }else{ // rubble and earth
  vec3 a=W(p,12.),b=W(p+.3,30.);float g=F(p,20.);l=.32+a.z*.28*smoothstep(.5,.2,a.x)+b.z*.16+g*.16-smoothstep(.12,.0,a.y-a.x)*.22;h=smoothstep(.7,.0,a.x)*1.9*(.5+a.z)+smoothstep(.6,.0,b.x)*.7+g*.5;ru=step(.93,a.z)*.6;dr=.1;}
 return vec4(clamp(h/3.,0.,1.),l,clamp(ru,0.,1.),dr);}
`;
/** 8-layer array, one fetch per pixel: rg normal, b brightness (.5 = unchanged), a rust */
export function objectTextures(ctx){const s=ctx.q.detail>0?1024:512,t=new THREE.WebGLArrayRenderTarget(s,s,8,{depthBuffer:false,generateMipmaps:false,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,format:THREE.RGBAFormat,type:THREE.UnsignedByteType}),U={k:{value:0}};
  t.texture.anisotropy=Math.min(ctx.q.detail>0?8:4,ctx.renderer.capabilities.getMaxAnisotropy());
  for(let i=0;i<8;i++){U.k.value=i;t.texture.generateMipmaps=i===7;
    quad(ctx,t,TN+OBJ+`uniform int k;void main(){float e=1./${s}.;vec4 c=surf(v,k);float x=surf(v+vec2(e,0.),k).x,y=surf(v+vec2(0.,e),k).x;vec2 n=clamp((c.x-vec2(x,y))*${(s/512*5).toFixed(1)},-1.,1.);gl_FragColor=vec4(n*.5+.5,clamp(c.y,0.,1.),c.z);}`,U,i)}
  return t.texture}
