// Afterburner flames, condensation, wingtip vortices, lights, muzzle flash. Everything volumetric is ray-marched in the jet's own frame.
import * as THREE from 'three';
import {NOISE} from '../core/glsl.js';
import {clamp,damp,smooth} from '../core/rng.js';
import {WING,NOZ} from './model.js';

const HEAD=/*glsl*/`
 vec2 slab(vec3 o,vec3 d,vec3 a,vec3 b){vec3 i=1./d,t0=(a-o)*i,t1=(b-o)*i,m=min(t0,t1),M=max(t0,t1);return vec2(max(max(m.x,m.y),m.z),min(min(M.x,M.y),M.z));}`;

export function createFX(ctx,model){
  // light on water droplets: sky, sun (only when it is out) and lightning
  const LIT={uSunDir:ctx.uniforms.uSunDir,uSunColor:{value:new THREE.Color()},uSky:{value:new THREE.Color(.3,.34,.42)}};
  const {scene}=ctx,root=model.body,detail=ctx.q.detail??2,U=model.uniforms;
  // ---------------------------------------------------------------- flames: 0,1 engines, 2 gun
  const boxG=new THREE.BoxGeometry(1.9,1.9,1);boxG.translate(0,0,.5);
  const fm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
    defines:{STEPS:[10,16,24,32][detail]??24},uniforms:{uTime:ctx.uniforms.uTime,uAB:U.uAB,uFlash:{value:0},uSeed:{value:0},uR:{value:.5}},
    vertexShader:/*glsl*/`uniform float uAB,uFlash;varying vec3 vP,vO;varying float vL;flat varying int vK;
      void main(){vK=gl_InstanceID;vL=vK<2?2.2+uAB*6.6:1.5;vec3 p=position;p.z*=vL;if(vK==2)p.xy*=.55;float on=vK<2?uAB:uFlash;if(on<.015)p=vec3(0.);
        mat4 M=modelMatrix*instanceMatrix;vP=p;vO=(inverse(M)*vec4(cameraPosition,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*M*vec4(p,1.);}`,
    fragmentShader:/*glsl*/`uniform float uTime,uAB,uFlash,uSeed,uR;varying vec3 vP,vO;varying float vL;flat varying int vK;${NOISE}${HEAD}
      // emission per metre of an underexpanded reheated jet: bluish mixing core, orange sheath, shock cells
      vec3 flame(vec3 p,float sd){float z=p.z,L=vL,u=z/L;float tw=uTime*(vK==0?1.:1.07)+sd*7.;
        vec2 wob=(vec2(vn2(vec2(z*.9-tw*31.,sd)),vn2(vec2(z*.9-tw*29.,sd+5.)))-.5)*.22*u*u*2.;float r=length(p.xy-wob);
        float lam=1.28*(1.-.035*z),ph=(z+.12)/lam,cell=fract(ph)-.5,n=floor(ph);
        float R=uR*(1.05-.16*cos(6.2832*ph)*exp(-z*.28))*mix(1.,.42,smoothstep(.12,1.,u));
        float turb=fbm3(vec3(p.xy*5.5,z*1.5-tw*46.)+sd*3.),edge=smoothstep(1.12+.5*u,.25,r/R+(turb-.5)*(.55+1.3*u));
        float fade=smoothstep(1.,.30,u+(turb-.5)*.45)*smoothstep(-.35,.05,z);
        // Mach discs: bright lens where the reflected shocks cross, thin cones between them
        float amp=exp(-n*.30)*smoothstep(-.1,.3,z);float disc=exp(-pow(cell/.085,2.))*smoothstep(uR*.62,uR*.12,r);
        float cone=exp(-pow((r-uR*.80*abs(cell)*1.75)/.050,2.))*(1.-smoothstep(.36,.5,abs(cell)));
        float core=exp(-r*r/(R*R*.17))*exp(-u*2.6);
        vec3 c=vec3(1.,.33,.085)*edge*fade*(.75+.8*turb)*1.25;c+=vec3(.42,.46,1.05)*core*fade*2.1;c+=vec3(1.,.60,.30)*(disc*7.5+cone*1.5)*amp*fade;
        return c;}
      vec3 muzzle(vec3 p){float z=p.z/vL,r=length(p.xy);float n=fbm3(vec3(p*7.+uSeed));float a=atan(p.y,p.x);float lobes=.75+.25*cos(a*5.+uSeed);float R=.30*lobes*smoothstep(0.,.18,z)*smoothstep(1.,.25,z)+.04;
        float e=smoothstep(1.,.1,r/R+(n-.5)*1.3);return vec3(1.,.55,.22)*e*26.+vec3(1.,.8,.55)*exp(-r*r/.004)*smoothstep(.7,.0,z)*60.;}
      void main(){vec3 d=normalize(vP-vO);float w=vK==2?.5225:.95;vec2 t=slab(vO,d,vec3(-w,-w,0.),vec3(w,w,vL));t.x=max(t.x,0.);if(t.y<=t.x)discard;
        float n=float(STEPS),dt=(t.y-t.x)/n,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 s=vec3(0.);
        for(int i=0;i<STEPS;i++){vec3 p=vO+d*(t.x+dt*(float(i)+j));s+=vK==2?muzzle(p)*uFlash:flame(p,float(vK));}
        s*=dt;if(vK<2)s*=uAB*(.36+.42*uAB);gl_FragColor=vec4(min(s,vec3(60.)),1.);}`});
  const flames=new THREE.InstancedMesh(boxG,fm,3),M=new THREE.Matrix4();flames.setMatrixAt(0,M.makeTranslation(-NOZ.x,NOZ.y,NOZ.z-.12));flames.setMatrixAt(1,M.makeTranslation(NOZ.x,NOZ.y,NOZ.z-.12));
  flames.setMatrixAt(2,M.makeRotationY(Math.PI).setPosition(model.gun));flames.frustumCulled=false;flames.renderOrder=8;root.add(flames);

  // ---------------------------------------------------------------- condensation over the wings and in the LEX vortices
  const vb=[];for(const s of[-1,1]){const g=new THREE.BoxGeometry(5.9,2.0,11.2);g.translate(s*3.6,1.05,1.7);vb.push(g)}
  const vg=new THREE.BufferGeometry();{const p=[],ix=[];vb.forEach((g,k)=>{p.push(...g.attributes.position.array);ix.push(...[...g.index.array].map(i=>i+k*24))});vg.setAttribute('position',new THREE.Float32BufferAttribute(p,3));vg.setIndex(ix)}
  const f=v=>v.toFixed(4);
  const vm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    defines:{STEPS:[18,20,22,28][detail]??20,JIT:['.45','.6','1.','1.'][detail]??'1.'},uniforms:{uTime:ctx.uniforms.uTime,...LIT,uV:{value:0},uLex:{value:0}},
    vertexShader:`varying vec3 vP,vO;flat varying float vS;varying vec3 vW;void main(){vS=sign(position.x);vP=position;vO=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:/*glsl*/`uniform float uTime,uV,uLex;uniform vec3 uSunDir,uSunColor,uSky;varying vec3 vP,vO,vW;flat varying float vS;${NOISE}${HEAD}
      float LE(float x){return ${f(WING.LE(0))}+x*${f(WING.LE(1)-WING.LE(0))};}float TE(float x){return ${f(WING.TE(0))}+x*${f(WING.TE(1)-WING.TE(0))};}
      float dens(vec3 p,out bool solid){float x=abs(p.x),yw=.20-(x-1.9)*.036,h=p.y-yw,le=LE(x),te=TE(x),c=(p.z-le)/(te-le);solid=h<.05&&x>1.9&&x<6.4&&c>0.&&c<1.;if(h<.03)return 0.;
        vec3 q=vec3(p.x*2.1,p.y*2.6,p.z*.85-uTime*34.);float n=fbm3(q),n2=fbm3(q*2.3+7.);
        // low pressure sheet: starts sharply behind the leading edge, thickens and tears towards the trailing edge
        float th=.10+.34*smoothstep(0.,1.,c)*(.6+.8*n),span=smoothstep(1.7,2.7,x)*smoothstep(6.6,5.4,x);
        float s=smoothstep(.02,.16,c)*smoothstep(1.55,.55,c+n2*.5)*exp(-pow(max(h,0.)/th,2.))*span;s*=smoothstep(.30+.25*(1.-uV),.62,n+.42*uV-.25*smoothstep(.5,1.4,c));
        // vortex off the leading-edge extension, bursting ahead of the fins
        float zv=p.z+4.2,xc=1.0+.085*zv,yc=.36+.012*zv*zv;float rv=.07+.030*zv+.10*smoothstep(6.,9.5,zv);vec2 d=vec2(x-xc,p.y-yc);float a=atan(d.y,d.x),r=length(d)/rv;
        float sw=.65+.35*sin(a*2.-p.z*5.+uTime*60.);float v=exp(-r*r*1.1)*smoothstep(.2,1.6,zv)*mix(1.,smoothstep(.32,.66,n2+.12),smoothstep(4.5,8.,zv))*smoothstep(10.6,7.5,zv)*sw;
        return s*uV*2.5+v*uLex*1.6;}
      void main(){vec3 d=normalize(vP-vO);vec3 a=vec3(.65,.05,-3.9),b=vec3(6.55,2.05,7.3);if(vS<0.){a.x=-6.55;b.x=-.65;}vec2 t=slab(vO,d,a,b);t.x=max(t.x,0.);if(t.y<=t.x)discard;
        float dt=(t.y-t.x)/float(STEPS),j=.5+JIT*(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5);float T=1.;vec3 L=vec3(0.);
        float mu=max(dot(normalize(vW),uSunDir),0.),ph=.55+1.5*pow(mu,5.);vec3 E=uSky+uSunColor*ph*.55;
        for(int i=0;i<STEPS;i++){vec3 p=vO+d*(t.x+dt*(float(i)+j));bool so;float k=dens(p,so);if(so&&d.y<0.)break;if(k>.002){float A=1.-exp(-k*dt);L+=T*A*E;T*=1.-A;if(T<.03)break;}}
        if(T>.996)discard;gl_FragColor=vec4(L,1.-T);}`});
  const vapour=new THREE.Mesh(vg,vm);vapour.frustumCulled=false;vapour.renderOrder=7;vapour.visible=false;root.add(vapour);

  // ---------------------------------------------------------------- wingtip vortices: world-space ribbons, soft tube shading
  const N=84,LIFE=1.25,tips=[new THREE.Vector3(-6.5,.02,3.95),new THREE.Vector3(6.5,.02,3.95)],hist=tips.map(()=>({p:new Float32Array(N*3),t:new Float32Array(N).fill(-99),a:new Float32Array(N),h:0,n:0}));
  const rg=new THREE.BufferGeometry(),VP=new Float32Array(2*N*2*3),VD=new Float32Array(2*N*2*3),VA=new Float32Array(2*N*2*3),idx=[];
  for(let s=0;s<2;s++)for(let i=0;i<N;i++)for(let k=0;k<2;k++){const v=(s*N+i)*2+k;VA[v*3]=k*2-1;if(i<N-1&&!k)idx.push(v,v+1,v+2,v+1,v+3,v+2)}
  const aP=new THREE.BufferAttribute(VP,3),aD=new THREE.BufferAttribute(VD,3),aA=new THREE.BufferAttribute(VA,3);for(const a of[aP,aD,aA])a.setUsage(THREE.DynamicDrawUsage);
  rg.setAttribute('position',aP);rg.setAttribute('aDir',aD);rg.setAttribute('aA',aA);rg.setIndex(idx);
  const rm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{uTime:ctx.uniforms.uTime,...LIT,uPx:{value:.0016}},
    vertexShader:/*glsl*/`attribute vec3 aDir,aA;uniform float uPx;varying float vS,vI,vAge;varying vec3 vW;void main(){vS=aA.x;vAge=aA.y;vec3 v=position-cameraPosition;float D=length(v);vec3 sd=cross(aDir,v/D);float sl=length(sd);sd/=max(sl,1e-3);
      float w=.035+.13*sqrt(max(vAge,0.)),wm=max(w,D*uPx);vI=aA.z*(w/wm)*smoothstep(3.,16.,D)*smoothstep(.0,.12,sl);vW=v;gl_Position=projectionMatrix*viewMatrix*vec4(position+sd*wm*aA.x*1.6,1.);}`,
    fragmentShader:/*glsl*/`uniform vec3 uSunDir,uSunColor,uSky;varying float vS,vI,vAge;varying vec3 vW;${NOISE}void main(){float r=abs(vS)*1.6;float tube=exp(-r*r*2.2)-.004;float hollow=1.-.35*exp(-r*r*14.)*smoothstep(.1,.5,vAge);
      float br=mix(1.,smoothstep(.25,.7,vn2(vec2(vAge*42.,vS*1.3+3.))),smoothstep(.45,1.,vAge));float a=clamp(vI*tube*hollow*br,0.,.85);if(a<.003)discard;float mu=max(dot(normalize(vW),uSunDir),0.);vec3 E=uSky+uSunColor*(.55+1.5*pow(mu,5.))*.55;gl_FragColor=vec4(E*a,a);}`});
  const ribbons=new THREE.Mesh(rg,rm);ribbons.frustumCulled=false;ribbons.renderOrder=6;scene.add(ribbons);
  // ---------------------------------------------------------------- water thrown up by the wheels and steam under the exhaust, on a wet runway
  const sg=new THREE.BoxGeometry(13,4.6,30);sg.translate(0,2.3,9.5);
  const sm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
    defines:{STEPS:[14,16,20,26][detail]??20},uniforms:{uTime:ctx.uniforms.uTime,...LIT,uAB:U.uAB,uS:{value:0},uB:{value:0},uRun:{value:0}},
    vertexShader:vm.vertexShader,
    fragmentShader:/*glsl*/`uniform float uTime,uS,uB,uAB,uRun;uniform vec3 uSunDir,uSunColor,uSky;varying vec3 vP,vO,vW;flat varying float vS;${NOISE}${HEAD}
      float n2(vec3 p){return .66*vn3(p)+.34*vn3(p*2.17+9.);}
      float track(vec3 p,float x,float z0,float w,float h){float d=p.z-z0;if(d<0.)return 0.;float W=w+d*.060,H=h*(1.-exp(-d*.45))*(1.+d*.03)+.1;return smoothstep(1.,.15,abs(p.x-x)/W)*smoothstep(1.,.05,p.y/H)*smoothstep(0.,.5,d)*exp(-d*.11);}
      float dens(vec3 p){float ax=abs(p.x);float k=track(p,sign(p.x)*1.75,1.1,.32,1.9)+track(p,sign(p.x)*(.35+max(0.,p.z+4.6)*.16),-4.6,.24,.95)*.75;
        // exhaust steam: hugs the ground, spreads and lifts
        float d=p.z-9.,b=0.;if(d>0.){float W=.9+d*.30,H=.5+d*.17;b=smoothstep(1.,.1,abs(ax-.7)/W)*smoothstep(1.,.1,p.y/H)*smoothstep(0.,2.5,d)*exp(-d*.035);}
        float end=smoothstep(24.,9.,p.z);k*=end;b*=smoothstep(24.4,14.,p.z);if(k*uS+b*uB<.01)return 0.;float n=n2(vec3(p.x*1.7,p.y*1.9-uTime*2.,p.z*.75-uRun));
        return k*uS*smoothstep(.34,.80,n+.12)*1.25+b*uB*smoothstep(.36,.74,n+.08)*.75;}
      void main(){vec3 d=normalize(vP-vO);vec2 t=slab(vO,d,vec3(-6.5,.02,-5.5),vec3(6.5,4.6,24.5));t.x=max(t.x,.6);if(t.y<=t.x)discard;
        float dt=(t.y-t.x)/float(STEPS),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uTime*3.7));float T=1.;vec3 L=vec3(0.);
        float mu=max(dot(normalize(vW),uSunDir),0.);vec3 E=uSky*.9+uSunColor*(.4+1.6*pow(mu,5.))*.55;
        for(int i=0;i<STEPS;i++){vec3 p=vO+d*(t.x+dt*(float(i)+j));float k=dens(p)*smoothstep(1.5,7.,t.x+dt*(float(i)+j));if(k>.002){float A=1.-exp(-k*dt);vec3 q=p-vec3(clamp(p.x,-.92,.92),2.07,clamp(p.z,8.6,14.));
            vec3 e=E*(.65+.35*smoothstep(0.,2.,p.y))+vec3(1.,.46,.18)*uAB*3.4/(1.2+dot(q,q));L+=T*A*e;T*=1.-A;if(T<.04)break;}}
        if(T>.997)discard;gl_FragColor=vec4(L,1.-T);}`});
  const spray=new THREE.Mesh(sg,sm);spray.frustumCulled=false;spray.renderOrder=6;spray.visible=false;scene.add(spray);
  // ---------------------------------------------------------------- real lights: flame on the runway, landing light, gun
  const lamp=(color,radius,size)=>{const l=ctx.buildings?.addLight?.({pos:new THREE.Vector3(0,-500,0),color:new THREE.Color(color),intensity:0,radius,size,steady:true});return l&&l.pos?l:null};
  const lAB=lamp(0xff8038,95,5),lLand=lamp(0xffe2b8,46,1.2),lGun=lamp(0xffb060,40,1);
  const v=new THREE.Vector3(),inv=new THREE.Matrix4();let now=0,lastEmit=-1,flash=0,strobe=0,ab=0,open=0,heat=0,run=0,burst=0;
  const put=(l,x,y,z,I)=>{if(!l)return;if(I<=0){l.set(0);return}v.set(x,y,z).applyMatrix4(root.matrixWorld);l.pos.set(v.x,Math.max(v.y,.6),v.z);l.set(I)};

  const F={flames,vapour,ribbons,spray,lights:{lAB,lLand,lGun},
    flash(){flash=1;fm.uniforms.uSeed.value=(fm.uniforms.uSeed.value+7.31)%97},
    /** burst of water and tyre smoke at touchdown */
    touch(sink){burst=Math.min(1,.45+sink*.1)},
    reset(){for(const h of hist){h.t.fill(-99);h.a.fill(0);h.n=0}lastEmit=-1;flash=burst=0;vm.uniforms.uV.value=vm.uniforms.uLex.value=0;sm.uniforms.uS.value=sm.uniforms.uB.value=0;spray.visible=false},
    shift(dx,dz){for(const h of hist)for(let i=0;i<h.p.length;i+=3){h.p[i]+=dx;h.p[i+2]+=dz}},
    /** Nozzle area 0..1 for this frame: wide at idle, tight at full dry thrust, open again in reheat. */
    open(dt,st){return open=damp(open,st.ab>.02?.35+.65*st.ab:.10+.55*(1-smooth(.1,.9,st.throttle)),5,dt)},
    /** Call after the root matrix is up to date. */
    update(dt,st){now+=dt;ab=st.ab??0;const w=ctx.weather;LIT.uSunColor.value.copy(ctx.uniforms.uSunColor.value).multiplyScalar(w.sunI);const sk=.12+.88*w.ambient+w.flash*2.2;LIT.uSky.value.setRGB(.30*sk,.34*sk,.42*sk);const hum=Math.max(w.rain,w.cloud*.45);
      const t=ctx.time;U.uAB.value=ab;U.uFlick.value=.90+.07*Math.sin(t*47)+.05*Math.sin(t*113+1);heat=damp(heat,.020+.05*(1-w.ambient)+.030*Math.pow(st.throttle,3),1.5,dt);U.uDry.value=heat;
      fm.uniforms.uR.value=.40+.12*open;
      flash=Math.max(0,flash-dt*28);fm.uniforms.uFlash.value=flash;flames.visible=ab>.015||flash>.015;
      // lights
      strobe=(strobe+dt)%1.35;const L=model.lights;L[2]=(strobe<.045||(strobe>.16&&strobe<.205))?46:.25;L[3]=Math.pow(Math.max(0,Math.sin(t*4.4)),14)*16+.22;L[0]=L[1]=5;L[4]=.05+.10*(1-w.ambient);
      // condensation needs a real pressure drop: load factor and dynamic pressure
      const g=Math.abs(st.g),qk=clamp((st.speed-95)/80),vap=smooth(5.4-2.0*hum,8.8-2.6*hum,g)*qk*(.8+.35*hum),lex=Math.max(smooth(3.8-1.4*hum,7.5-1.5*hum,g),smooth(.20,.34,Math.abs(st.aoa)))*qk;
      const vu=vm.uniforms;vu.uV.value=damp(vu.uV.value,vap,vap>vu.uV.value?16:7,dt);vu.uLex.value=damp(vu.uLex.value,lex,lex>vu.uLex.value?14:5,dt);vapour.visible=vu.uV.value>.01||vu.uLex.value>.01;
      // vortex ribbons
      const I=smooth(2.8-hum,7-1.5*hum,g)*qk*(.38+.16*hum)+(.012+.05*hum)*qk*smooth(8,40,st.height),emit=now-lastEmit>1/75;if(emit)lastEmit=now;
      let live=0;for(let s=0;s<2;s++){const h=hist[s];v.copy(tips[s]).applyMatrix4(root.matrixWorld);
        if(emit){h.h=(h.h+1)%N;if(h.n<N)h.n++}const c=h.h*3;h.p[c]=v.x;h.p[c+1]=v.y;h.p[c+2]=v.z;h.t[h.h]=now;h.a[h.h]=I;
        for(let i=0;i<N;i++){const k=(h.h-Math.min(i,Math.max(0,h.n-1))+N)%N,kn=(h.h-Math.min(i+1,Math.max(0,h.n-1))+N)%N,kp=(h.h-Math.max(0,Math.min(i-1,h.n-1))+N)%N;const age=now-h.t[k],a=i<h.n&&age<LIFE?h.a[k]*Math.pow(1-age/LIFE,1.4)*Math.min(1,.25+age*9):0;if(a>.004)live++;
          let dx=h.p[kp*3]-h.p[kn*3],dy=h.p[kp*3+1]-h.p[kn*3+1],dz=h.p[kp*3+2]-h.p[kn*3+2];const l=Math.hypot(dx,dy,dz)||1;dx/=l;dy/=l;dz/=l;
          for(let q=0;q<2;q++){const o=((s*N+i)*2+q)*3;VP[o]=h.p[k*3];VP[o+1]=h.p[k*3+1]-age*1.1;VP[o+2]=h.p[k*3+2];VD[o]=dx;VD[o+1]=dy;VD[o+2]=dz;VA[o+1]=age;VA[o+2]=a}}}
      ribbons.visible=live>2&&st.alive;aP.needsUpdate=aD.needsUpdate=aA.needsUpdate=true;
      // spray and steam
      burst=Math.max(0,burst-dt*1.6);const wet=w.wet,near=1-smooth(.3,3.5,st.height),roll=st.onGround?smooth(9,55,st.speed):0,su=sm.uniforms;
      su.uS.value=damp(su.uS.value,Math.min(1.2,roll*wet+burst*(.35+wet*.6)),8,dt);const lowJ=1-smooth(2,16,st.height);su.uB.value=damp(su.uB.value,lowJ*(.12+.88*wet)*(ab*.95+(st.onGround?st.throttle*.10:0)),4,dt);
      run=(run+dt*(6+st.speed*.75+ab*22))%512;su.uRun.value=run*.75;spray.visible=st.alive&&(su.uS.value*Math.max(near,.3)>.015||su.uB.value>.02);
      if(spray.visible){v.setFromMatrixPosition(root.matrixWorld);spray.position.set(v.x,v.y-st.height-2.15,v.z);spray.rotation.y=st.heading}
      // lights
      const on=st.alive?1:0;put(lAB,0,-1.5,16,on*(ab*(330+260*ab)*U.uFlick.value*(.12+.88*lowJ)+(st.onGround?14:0)));put(lLand,0,-1.0,-17,on*st.gear*52);put(lGun,model.gun.x,model.gun.y+.3,model.gun.z-2.5,on*flash*160)}};
  return F;
}
