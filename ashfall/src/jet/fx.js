// Afterburner flames, condensation, wingtip vortices, lights, muzzle flash. Everything volumetric is ray-marched in the jet's own frame.
import * as THREE from 'three';
import {NOISE} from '../core/glsl.js';
import {clamp,damp,smooth} from '../core/rng.js';
import {WING,NOZ} from './model.js';

const HEAD=/*glsl*/`
 vec2 slab(vec3 o,vec3 d,vec3 a,vec3 b){vec3 i=1./d,t0=(a-o)*i,t1=(b-o)*i,m=min(t0,t1),M=max(t0,t1);return vec2(max(max(m.x,m.y),m.z),min(min(M.x,M.y),M.z));}`;

export function createFX(ctx,model){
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
    defines:{STEPS:[18,20,22,28][detail]??20,JIT:['.45','.6','1.','1.'][detail]??'1.'},uniforms:{uTime:ctx.uniforms.uTime,uSunDir:ctx.uniforms.uSunDir,uSunColor:ctx.uniforms.uSunColor,uV:{value:0},uLex:{value:0},uSky:{value:new THREE.Color(.30,.34,.42)}},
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
  const rm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{uTime:ctx.uniforms.uTime,uSunDir:ctx.uniforms.uSunDir,uSunColor:ctx.uniforms.uSunColor,uSky:vm.uniforms.uSky,uPx:{value:.0016}},
    vertexShader:/*glsl*/`attribute vec3 aDir,aA;uniform float uPx;varying float vS,vI,vAge;varying vec3 vW;void main(){vS=aA.x;vAge=aA.y;vec3 v=position-cameraPosition;float D=length(v);vec3 sd=cross(aDir,v/D);float sl=length(sd);sd/=max(sl,1e-3);
      float w=.035+.13*sqrt(max(vAge,0.)),wm=max(w,D*uPx);vI=aA.z*(w/wm)*smoothstep(3.,16.,D)*smoothstep(.0,.12,sl);vW=v;gl_Position=projectionMatrix*viewMatrix*vec4(position+sd*wm*aA.x*1.6,1.);}`,
    fragmentShader:/*glsl*/`uniform vec3 uSunDir,uSunColor,uSky;varying float vS,vI,vAge;varying vec3 vW;${NOISE}void main(){float r=abs(vS)*1.6;float tube=exp(-r*r*2.2)-.004;float hollow=1.-.35*exp(-r*r*14.)*smoothstep(.1,.5,vAge);
      float br=mix(1.,smoothstep(.25,.7,vn2(vec2(vAge*42.,vS*1.3+3.))),smoothstep(.45,1.,vAge));float a=clamp(vI*tube*hollow*br,0.,.85);if(a<.003)discard;float mu=max(dot(normalize(vW),uSunDir),0.);vec3 E=uSky+uSunColor*(.55+1.5*pow(mu,5.))*.55;gl_FragColor=vec4(E*a,a);}`});
  const ribbons=new THREE.Mesh(rg,rm);ribbons.frustumCulled=false;ribbons.renderOrder=6;scene.add(ribbons);
  const v=new THREE.Vector3(),inv=new THREE.Matrix4();let now=0,lastEmit=-1,flash=0,strobe=0,ab=0,open=0,heat=0;

  const F={flames,vapour,ribbons,
    flash(){flash=1;fm.uniforms.uSeed.value=(fm.uniforms.uSeed.value+7.31)%97},
    reset(){for(const h of hist){h.t.fill(-99);h.a.fill(0);h.n=0}lastEmit=-1;flash=0;vm.uniforms.uV.value=vm.uniforms.uLex.value=0},
    shift(d){for(const h of hist)for(let i=2;i<h.p.length;i+=3)h.p[i]+=d},
    /** st = flight state, open 0..1 nozzle area for the model. Call after the root matrix is up to date. */
    update(dt,st){now+=dt;ab=st.ab??0;
      const t=ctx.time;U.uAB.value=ab;U.uFlick.value=.90+.07*Math.sin(t*47)+.05*Math.sin(t*113+1);heat=damp(heat,.006+.028*Math.pow(st.throttle,3),1.5,dt);U.uDry.value=heat;
      open=damp(open,ab>.02?.35+.65*ab:.10+.35*(1-smooth(.1,.9,st.throttle)),5,dt);fm.uniforms.uR.value=.40+.12*open;
      flash=Math.max(0,flash-dt*28);fm.uniforms.uFlash.value=flash;flames.visible=ab>.015||flash>.015;
      // lights
      strobe=(strobe+dt)%1.35;const L=model.lights;L[2]=(strobe<.045||(strobe>.16&&strobe<.205))?46:.25;L[3]=Math.pow(Math.max(0,Math.sin(t*4.4)),14)*16+.22;L[0]=L[1]=5;L[4]=.09;
      // condensation needs a real pressure drop: load factor and dynamic pressure
      const g=Math.abs(st.g),qk=clamp((st.speed-130)/90),vap=smooth(5.2,8.6,g)*qk,lex=Math.max(smooth(3.6,7.5,g),smooth(.20,.34,Math.abs(st.aoa)))*qk;
      const vu=vm.uniforms;vu.uV.value=damp(vu.uV.value,vap,vap>vu.uV.value?16:7,dt);vu.uLex.value=damp(vu.uLex.value,lex,lex>vu.uLex.value?14:5,dt);vapour.visible=vu.uV.value>.01||vu.uLex.value>.01;
      // vortex ribbons
      const I=smooth(2.6,7,g)*qk*.42+.022*qk,emit=now-lastEmit>1/75;if(emit)lastEmit=now;
      let live=0;for(let s=0;s<2;s++){const h=hist[s];v.copy(tips[s]).applyMatrix4(root.matrixWorld);
        if(emit){h.h=(h.h+1)%N;if(h.n<N)h.n++}const c=h.h*3;h.p[c]=v.x;h.p[c+1]=v.y;h.p[c+2]=v.z;h.t[h.h]=now;h.a[h.h]=I;
        for(let i=0;i<N;i++){const k=(h.h-Math.min(i,Math.max(0,h.n-1))+N)%N,kn=(h.h-Math.min(i+1,Math.max(0,h.n-1))+N)%N,kp=(h.h-Math.max(0,Math.min(i-1,h.n-1))+N)%N;const age=now-h.t[k],a=i<h.n&&age<LIFE?h.a[k]*Math.pow(1-age/LIFE,1.4)*Math.min(1,.25+age*9):0;if(a>.004)live++;
          let dx=h.p[kp*3]-h.p[kn*3],dy=h.p[kp*3+1]-h.p[kn*3+1],dz=h.p[kp*3+2]-h.p[kn*3+2];const l=Math.hypot(dx,dy,dz)||1;dx/=l;dy/=l;dz/=l;
          for(let q=0;q<2;q++){const o=((s*N+i)*2+q)*3;VP[o]=h.p[k*3];VP[o+1]=h.p[k*3+1]-age*1.1;VP[o+2]=h.p[k*3+2];VD[o]=dx;VD[o+1]=dy;VD[o+2]=dz;VA[o+1]=age;VA[o+2]=a}}}
      ribbons.visible=live>2&&st.alive;aP.needsUpdate=aD.needsUpdate=aA.needsUpdate=true;
      return open}};
  return F;
}
