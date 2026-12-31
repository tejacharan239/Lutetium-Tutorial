// The colours of the current moment, from the weather and the clear-air integral. CPU only, a few microseconds, no allocations.
import * as THREE from 'three';
import {sunT,scatter} from './air.js';
import {hazeUniforms} from './haze.js';
const lerp=(a,b,t)=>a+(b-a)*t,sat=x=>x<0?0:x>1?1:x,ss=(a,b,x)=>{x=sat((x-a)/(b-a));return x*x*(3-2*x)};
export function createLight(ctx){
  const U=ctx.uniforms,W=ctx.weather,hz=hazeUniforms(ctx),C=()=>new THREE.Color(),q=ctx.q;
  const colors={zenith:C(),horizon:C(),sun:C(),ground:C()};
  // cloud lighting inputs
  const L={hz,colors,sunC:new THREE.Vector3(),top:new THREE.Vector3(),bot:new THREE.Vector3(),glow:new THREE.Vector3(),gap:new THREE.Vector3(),over:0,skyGain:1,sunDisc:new THREE.Vector3(),boltAz:0};
  const Z=[0,0,0],HS=[0,0,0],HA=[0,0,0],HP=[0,0,0],T0=[],T2=[],G=[0,0,0];let n=0;
  const set=(v,f)=>v.set(f(0),f(1),f(2));const lum=a=>a[0]*.25+a[1]*.6+a[2]*.15;
  L.update=force=>{const w=W,s=U.uSunDir.value,sy=s.y,cy=Math.sqrt(1-sy*sy),amb=w.ambient,drama=w.rays*(1-ss(5.5,9.5,w.sunElev)),cov=L.cover=Math.min(1,w.cloud+.24*drama),ov=L.over=ss(.55,1,cov)*(1-.25*drama);
    if(force||n++%4===0){ // the integrals move slowly
      const k=c=>Math.sqrt(1-c*c);scatter(1,sy,sy,Z);scatter(.12,k(.12)*cy+.12*sy,sy,HS);scatter(.16,-k(.16)*cy+.16*sy,sy,HA);scatter(.12,.12*sy,sy,HP);sunT(.05,Math.max(sy,.012),T0);sunT(2.2,sy,T2)}
    // the eye adapts: the clear sky is brought to a level set by the weather's ambient light, not by physics alone
    const g=L.skyGain=.38*Math.pow(amb,.8)/Math.max(.02,lum(Z)*.6+lum(HA)*.25+lum(HP)*.15);
    const m=Math.max(T0[0],1e-4);U.uSunColor.value.setRGB(1,Math.max(.30,Math.pow(T0[1]/m,.80)),Math.max(.10,Math.pow(T0[2]/m,.72)));
    // light under a closed cloud: cold slate, a little neutral when the sun is high behind it
    const day0=ss(2,8,w.sunElev),day=ss(3,14,w.sunElev),dark=lerp(.34,.80,ss(-1.5,5,w.sunElev)),gl=.62*Math.pow(amb,1.25)*dark;G[0]=gl*lerp(.70,.86,day);G[1]=gl*lerp(.93,.97,day);G[2]=gl*lerp(1.22,1.10,day);
    const m2=Math.max(T2[0],.02),si=w.sunI;set(L.sunC,i=>Math.pow(T2[i]/m2,i===2?.8:.9)*(si*.9+.1*ss(-2,3,w.sunElev)*(1-ov))*2.6);
    set(L.sunDisc,i=>[1,Math.pow(T0[1]/m,.75),Math.pow(T0[2]/m,.7)][i]*60*ss(-.6,1,w.sunElev));
    const dk=1-.42*drama,cz=i=>Z[i]*g*(1-.25*drama),ch=i=>(HA[i]*.5+HP[i]*.5)*g,cs=i=>{const x=HS[i]*g;return x/(1+lum(HS)*g*.55)};
    set(L.top,i=>lerp((cz(i)*1.15+ch(i)*.35),G[i]*1.9*(1-.15*drama),ov)*dk);set(L.bot,i=>lerp(cz(i)*.28+ch(i)*.26,G[i]*.55,ov)*dk);
    const night=1-ss(.32,.75,amb);L.glow.set(.34,.115,.028).multiplyScalar(night*.42);set(L.gap,i=>[.30,.27,.27][i]*lerp(.55,1.5,ss(-3,1.5,w.sunElev))*ov*Math.pow(amb/.3,.6));
    // haze: clear part from the horizon sky greyed by city air, closed part from the cloud light
    set(hz.uHzAnti.value,i=>{const c=ch(i),l=lum(HA)*g*.5+lum(HP)*g*.5;return lerp(lerp(c,l*[.92,.98,1.26][i],.72)*.54,G[i]*.86,ov)*(1-.22*drama)});
    set(hz.uHzSun.value,i=>lerp(cs(i)*lerp(.50,.26,w.rays)*[1,lerp(.86,.95,day0),lerp(.72,.86,day0)][i]+hz.uHzAnti.value.getComponent(i)*.2,G[i]*1.02,ov*(1-.5*si)));
    set(hz.uHzDown.value,i=>hz.uHzAnti.value.getComponent(i)*[.44,.48,.54][i]);
    const u=U.uSunColor.value;hz.uHzS.value.set(u.r,Math.pow(u.g,lerp(1.25,.9,day0)),Math.pow(u.b,lerp(1.3,.85,day0))).multiplyScalar(si*(.45+1.75*w.rays+.15*w.wet));
    const V=lerp(1,.85,w.rain),f=w.fog; // visibility: 3 km in the storm, about 14 km on the clear morning
    const vis=lerp(34000,12500,Math.pow(sat((f-.25)/.5),.7))*V;hz.uHzD.value.set(3.0/vis,1/lerp(170,260,w.rain),.000008+.000018*f,.00022*w.rain);
    hz.uHzE.value.x=1/8800;hz.uHzE.value.y=lerp(1,.55,w.rays);
    const ax=ctx.absX(ctx.camera.position.x),az=ctx.absZ(ctx.camera.position.z),r=Math.hypot(ax,az),k=(1-Math.exp(-r/900));hz.uHzGD.value.set(-ax/(r+1)*k,-az/(r+1)*k);{const e=.5*Math.exp(-r/9000);hz.uHzGlow.value.set(L.glow.x*e,L.glow.y*e,L.glow.z*e,Math.min(1,w.rays*1.1))};
    const fl=w.flash;hz.uHzFl.value.set(.50,.58,.80).multiplyScalar(fl*.55);hz.uHzE.value.z=Math.sin(L.boltAz);hz.uHzE.value.w=-Math.cos(L.boltAz);
    set(colors.zenith,i=>lerp(cz(i),G[i]*1.05,ov));set(colors.horizon,i=>hz.uHzAnti.value.getComponent(i)*1.05);colors.sun.setRGB(hz.uHzSun.value.x+hz.uHzS.value.x*.12,hz.uHzSun.value.y+hz.uHzS.value.y*.12,hz.uHzSun.value.z+hz.uHzS.value.z*.12);
    colors.ground.setRGB(colors.horizon.r*.24,colors.horizon.g*.22,colors.horizon.b*.2);
  };
  return L}
