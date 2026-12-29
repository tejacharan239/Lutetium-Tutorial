// Aircraft skin: one 2k atlas (albedo, roughness/metalness, normal) baked on the GPU at load from hand-laid panel lines and noise.
import * as THREE from 'three';
import {NOISE} from '../core/glsl.js';
import {rng} from '../core/rng.js';
// Atlas layout in units of a 2048 map. Every region is an orthographic view of the aircraft, so lines are drawn in metres.
export const Z0=-9.4,PX=110,ROW={top:0,bot:728,side:1456,tail:1762},TS=90,YTOP=1.5;
const U=2048,TW=314; // tail tile width
export const uvTop=q=>[(q[2]-Z0)*PX/U,(ROW.top+2+Math.abs(q[0])*PX)/U];
export const uvBot=q=>[(q[2]-Z0)*PX/U,(ROW.bot+2+Math.abs(q[0])*PX)/U];
export const uvSide=q=>[(q[2]-Z0)*PX/U,(ROW.side+2+(YTOP-q[1])*PX)/U];
/** tile 0 = outer face right, 1 = outer face left, 2 = inner faces, 3 = plain skin. c along the chord 0..3.45, h height 0..3.1 (metres). */
export const uvTail=(tile,c,h)=>[(4+tile*TW+(tile===0?3.42-c:c)*TS)/U,(ROW.tail+3+(3.08-h)*TS)/U];

/** nk: scale of the roughness and normal maps relative to the colour map. */
export function bakeSkin(renderer,size,planform,nk=1){
  const T=size,k=T/U,{wing,stab,tail,body}=planform;
  const mk=()=>{const c=document.createElement('canvas');c.width=c.height=T;return c.getContext('2d')};
  const m=mk(),d=mk();m.fillStyle='rgb(0,0,128)';m.fillRect(0,0,T,T);
  const R=rng(77);
  // --- views: set a transform so that drawing units are metres
  const view=(g,r,clip)=>{g.save();g.setTransform(1,0,0,1,0,0);
    if(r==='top'||r==='bot'){const y=ROW[r];g.beginPath();g.rect(0,y*k,T,726*k);g.clip();g.setTransform(PX*k,0,0,PX*k,-Z0*PX*k,(y+2)*k)}
    else if(r==='side'){g.beginPath();g.rect(0,ROW.side*k,T,305*k);g.clip();g.setTransform(PX*k,0,0,-PX*k,-Z0*PX*k,(ROW.side+2+YTOP*PX)*k)}
    else{const t=r;g.beginPath();g.rect((2+t*TW)*k,ROW.tail*k,(TW-2)*k,286*k);g.clip();g.setTransform((t===0?-TS:TS)*k,0,0,-TS*k,(4+t*TW+(t===0?3.42*TS:0))*k,(ROW.tail+3+3.08*TS)*k)}};
  const px=1/(PX*k);
  const path=(g,p,close)=>{g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));if(close)g.closePath()};
  const line=(p,w=1.1,a=.8,close)=>{m.globalCompositeOperation='lighter';m.strokeStyle=`rgba(255,0,0,${a})`;m.lineWidth=w*px*Math.max(1,k);m.lineJoin='miter';path(m,p,close);m.stroke()};
  const rivets=(p,off=.03,step=.055,a=.55)=>{m.globalCompositeOperation='lighter';m.fillStyle=`rgba(0,255,0,${a})`;for(let i=1;i<p.length;i++){const[x0,y0]=p[i-1],[x1,y1]=p[i],L=Math.hypot(x1-x0,y1-y0);if(L<.1)continue;const nx=-(y1-y0)/L*off,ny=(x1-x0)/L*off,n=Math.floor(L/step);for(let j=0;j<n;j++){const t=(j+.5)/n;m.fillRect(x0+(x1-x0)*t+nx-.5*px,y0+(y1-y0)*t+ny-.5*px,1.25*px,1.25*px)}}};
  const tone=(p,v)=>{m.globalCompositeOperation='source-over';m.fillStyle=`rgb(0,0,${Math.max(0,Math.min(255,v))|0})`;path(m,p,true);m.fill()};
  const toneV=()=>128+(R()-.5)*52+(R.chance(.12)?(R()-.5)*90:0);
  /** Recursive panels in a unit square mapped by f(u,v)->[x,y]. lu, lv = rough size in metres. */
  const panels=(f,lu,lv,min,o={})=>{const tones=[],lines=[];const seg=(a,b)=>{const n=8,p=[];for(let i=0;i<=n;i++)p.push(f(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n));return p};
    const cut=(u0,v0,u1,v1,dep)=>{const w=(u1-u0)*lu,h=(v1-v0)*lv;if(dep>7||(w<min*1.5&&h<min*1.5)||(dep>3&&R()<.16)){tones.push([...seg([u0,v0],[u1,v0]),...seg([u1,v0],[u1,v1]),...seg([u1,v1],[u0,v1]),...seg([u0,v1],[u0,v0])]);return}
      const t=R.range(.36,.64);if(w>h*R.range(.8,1.3)){const u=u0+(u1-u0)*t;lines.push([seg([u,v0],[u,v1]),dep]);cut(u0,v0,u,v1,dep+1);cut(u,v0,u1,v1,dep+1)}else{const vv=v0+(v1-v0)*t;lines.push([seg([u0,vv],[u1,vv]),dep]);cut(u0,v0,u1,vv,dep+1);cut(u0,vv,u1,v1,dep+1)}};
    cut(0,0,1,1,0);for(const t of tones)tone(t,toneV());for(const[l,dep]of lines){line(l,dep<2?1.35:1,dep<3?.85:.6);if(R()<.85)rivets(l,.028);if(R()<.7)rivets(l,-.028)}
    for(const t of tones)if(R()<(o.hatch??.35)){let cx=0,cy=0;for(const q of t){cx+=q[0];cy+=q[1]}cx/=t.length;cy/=t.length;const s=R.range(.05,.13);if(R()<.4){m.globalCompositeOperation='lighter';m.strokeStyle='rgba(255,0,0,.6)';m.lineWidth=px*Math.max(1,k);m.beginPath();m.arc(cx,cy,s*.7,0,7);m.stroke()}else{const p=[[cx-s*1.3,cy-s*.7],[cx+s*1.3,cy-s*.7],[cx+s*1.3,cy+s*.7],[cx-s*1.3,cy+s*.7]];tone(p,toneV());line([...p,p[0]],1,.65);rivets([...p,p[0]],.018,.045)}}};
  const saw=(x0,x1,y,n,h)=>{const p=[];for(let i=0;i<=n*2;i++)p.push([x0+(x1-x0)*i/(n*2),y+(i%2?h:0)]);return p};
  // --- fuselage deck and belly
  for(const r of['top','bot']){view(m,r);
    const W=z=>body(z);panels((u,v)=>{const z=-7.3+u*14.2;return[z,v*W(z)]},14.2,2.1,.42);
    line([[-7.3,0],[-7.3,.7]],1.8,1);rivets([[-7.3,0],[-7.3,.7]],.04,.045,.8);
    line([[-7.3,0],[6.9,0]],1,.55);
    if(r==='top'){ // airbrake outline, dorsal spine, refuelling door, vents
      line([[1.15,0],[1.15,.42],[2.95,.36],[2.95,0]],2,1);rivets([[1.15,0],[1.15,.42],[2.95,.36],[2.95,0]],-.03,.05,.8);
      line([[-2.4,.5],[6.5,.46]],1.2,.8);line([[-.6,.05],[-.6,.3],[.25,.3],[.25,.05]],1.3,.9);
      for(let i=0;i<9;i++)line([[-1.9+i*.07,.62],[-1.9+i*.07,.95]],2.4,.9);for(let i=0;i<7;i++)line([[3.6+i*.09,.7],[3.6+i*.09,1.15]],2.6,.9);
    }else{ // gear and weapon bay doors with saw-tooth ends
      for(const[a,b,x,n]of[[-6.35,-4.42,.3,2],[-2.0,1.7,.72,3]]){tone([[a,0],[b,0],[b,x],[a,x]],140);line([...saw(0,x,0,n,.1).map(q=>[a+q[1],q[0]]),...saw(0,x,0,n,.1).reverse().map(q=>[b+q[1],q[0]])],2,1);line([[a,.015],[b,.015]],1.8,1);rivets([[a,x],[b,x]],.03,.05,.7)}
      tone([[.62,1.1],[2.95,1.1],[2.95,1.85],[.62,1.85]],116);line([[.62,1.1],[2.95,1.1],[2.95,1.9],[.62,1.9]],2,1,true);rivets([[.62,1.1],[2.95,1.1]],-.03,.05,.8);
      for(let i=0;i<6;i++)line([[.2+i*.08,1.35],[.2+i*.08,1.75]],2.2,.8)}
    // wing
    const wf=(c,s)=>{const x=wing.x0+(wing.x1-wing.x0)*s,a=wing.LE(x),b=wing.TE(x);return[a+(b-a)*c,x]};
    panels((u,v)=>wf(.12+u*.62,v),3.2,4.4,.5,{hatch:.25});
    for(const[a,b]of[[.0,.55],[.565,.955]]){tone([wf(.74,a),wf(1,a),wf(1,b),wf(.74,b)],toneV());panels((u,v)=>wf(.75+u*.24,a+(b-a)*v),1,2,.6,{hatch:0})}
    for(const s of[.18,.42,.66,.88]){line([wf(0,s),wf(.12,s)],1.2,.8)}
    line([wf(.12,0),wf(.12,1)],2.4,1);line([wf(.74,0),wf(.74,1)],2.4,1);line([wf(.965,0),wf(.965,1)],1,.5);
    for(const s of[.55,.96])line([wf(.74,s),wf(1,s)],2,1);line([wf(0,.965),wf(1,.965)],1.6,.9);rivets([wf(.13,0),wf(.13,1)],.0,.05,.6);rivets([wf(.73,0),wf(.73,1)],0,.05,.6);
    // stabilator
    const sf=(c,s)=>{const x=stab.x0+(stab.x1-stab.x0)*s,a=stab.LE(x),b=stab.TE(x);return[a+(b-a)*c,x]};
    tone([sf(0,0),sf(1,0),sf(1,1),sf(0,1)],122);panels((u,v)=>sf(.08+u*.84,v),2.4,2.8,.6,{hatch:.1});line([sf(.08,0),sf(.08,1)],1.4,.8);line([sf(.92,0),sf(.92,1)],1.2,.7);
    m.restore()}
  // --- sides: forebody and nacelle outer faces
  view(m,'side');panels((u,v)=>[-7.3+u*4.4,-1.2+v*2.2],4.4,2.2,.5);panels((u,v)=>[-2.9+u*9.8,-1.2+v*2.2],9.8,2.2,.55);
  line([[-7.3,-1.3],[-7.3,1.5]],1.8,1);rivets([[-7.3,-1],[-7.3,1]],.04,.045,.8);line([[-6.1,-.62],[-4.5,-.72]],1.8,.9);
  line([[-1.6,-1],[-1.6,.2]],1.6,.9);line([[3.1,-1],[3.1,.6]],1.8,1);rivets([[3.1,-1],[3.1,.6]],.04,.05,.7);line([[5.9,-1],[5.9,.8]],2,1);rivets([[5.9,-1],[5.9,.8]],-.04,.045,.8);
  line([[.2,-.62],[1.5,-.62],[1.5,-.2],[.2,-.2]],1.6,.9,true);rivets([[.2,-.62],[1.5,-.62],[1.5,-.2],[.2,-.2],[.2,-.62]],.03,.05,.6);for(let i=0;i<6;i++)line([[2.1+i*.1,-.5],[2.16+i*.1,-.2]],2.4,.9);
  m.restore();
  // --- tails
  for(const t of[0,1,2]){view(m,t);const f=(c,h)=>{const H=h*tail.x1,a=tail.LE(H),b=tail.TE(H);return[a+(b-a)*c,H]};
    panels((u,v)=>f(.1+u*.6,v),2,3,.55,{hatch:.3});panels((u,v)=>f(.73+u*.25,v*.9),.8,2.6,.6,{hatch:0});line([f(.71,0),f(.71,1)],2.6,1);line([f(.1,0),f(.1,1)],1.5,.8);line([f(0,.9),f(1,.9)],1.5,.9);line([f(.71,.02),f(1,.02)],2.4,1);rivets([f(.695,0),f(.695,1)],0,.05,.6);m.restore()}

  // --- markings (straight colour + alpha)
  const OR='#c4622a',DK='#23282b';
  const lab=(g,x,y,w,h=.012,n=3,c=DK,a=.55)=>{g.globalAlpha=a;g.fillStyle=c;for(let r=0;r<n;r++){let q=0;while(q<w*(r===n-1?.6:1)){const l=.012+R()*.045;g.fillRect(x+q,y+r*h*2,l,h);q+=l+.012}}g.globalAlpha=1};
  for(const t of[0,1]){view(d,t);d.fillStyle=OR;d.globalAlpha=.92;const f=(c,h)=>{const H=h*tail.x1,a=tail.LE(H),b=tail.TE(H);return[a+(b-a)*c,H]};
    path(d,[f(-.02,.925),f(1.02,.925),f(1.02,1.02),f(-.02,1.02)],true);d.fill();path(d,[f(-.02,.885),f(1.02,.885),f(1.02,.905),f(-.02,.905)],true);d.fill();
    // slash down the rudder
    d.globalAlpha=.88;path(d,[f(.80,.80),f(.90,.80),f(.99,.05),f(.92,.05)],true);d.fill();d.globalAlpha=1;
    // number and squadron mark: text space is mirrored back so it reads correctly on both sides
    d.save();d.translate(1.72,1.42);d.scale(t===0?-1:1,-1);d.transform(1,0,t===0?.16:-.16,1,0,0);d.fillStyle=DK;d.globalAlpha=.86;d.font='bold .86px "Arial Narrow",Arial,Helvetica,sans-serif';d.textAlign='center';d.textBaseline='middle';d.fillText('07',0,0);d.font='bold .17px Arial,Helvetica,sans-serif';d.globalAlpha=.7;d.fillText('ASHFALL',0,.56);d.fillText('SECTOR',-.02,-.57);d.restore();
    for(let i=0;i<5;i++)lab(d,.6+R()*1.9,.2+R()*2,.16+R()*.12);d.restore()}
  for(const r of['top','bot']){view(d,r);
    // walkway limits, warning text, stencils: too small to read, large enough to notice
    const wf=(c,s)=>{const x=wing.x0+(wing.x1-wing.x0)*s,a=wing.LE(x),b=wing.TE(x);return[a+(b-a)*c,x]};
    d.strokeStyle=DK;d.globalAlpha=.38;d.lineWidth=.018;d.setLineDash([.14,.09]);if(r==='top'){path(d,[wf(.15,.04),wf(.15,.32),wf(.68,.32),wf(.68,.04)],false);d.stroke()}d.setLineDash([]);d.globalAlpha=1;
    for(let i=0;i<26;i++){const a=wf(.15+R()*.8,.05+R()*.88);lab(d,a[0],a[1],.1+R()*.22)}for(let i=0;i<30;i++){const z=-6.8+R()*13;lab(d,z,.12+R()*Math.max(.1,body(z)-.4),.1+R()*.25)}
    // wear: chipped paint on leading edges
    for(let i=0;i<330;i++){const s=R(),q=wf(.001+R()**3*.03,s);d.globalAlpha=.12+R()*.33;d.fillStyle=R()<.7?'#9aa0a0':'#4a4038';d.beginPath();d.ellipse(q[0],q[1],.004+R()*.018,.004+R()*.02,R()*3,0,7);d.fill()}
    for(let i=0;i<90;i++){const z=-7+R()*6.5,q=[z,body(z)-R()**2*.05];d.globalAlpha=.1+R()*.25;d.fillStyle='#969c9c';d.beginPath();d.ellipse(q[0],q[1],.006+R()*.02,.004+R()*.012,0,0,7);d.fill()}
    // touched-up panels
    for(let i=0;i<9;i++){const a=wf(.2+R()*.5,R()*.8);d.globalAlpha=.16;d.fillStyle=R()<.5?'#b8bfc2':'#30363a';d.fillRect(a[0],a[1],.15+R()*.5,.1+R()*.3)}
    d.globalAlpha=1;d.restore()}
  view(d,'side'); // intake danger chevron, rescue arrow, data blocks (both symmetrical, the map is shared by the two sides)
  d.save();d.translate(-2.15,-.35);d.strokeStyle='#a03a22';d.globalAlpha=.7;d.lineWidth=.045;path(d,[[.0,.24],[.36,0],[0,-.24]],true);d.stroke();d.restore();
  d.fillStyle='#b98a2c';d.globalAlpha=.7;path(d,[[-5.6,.02],[-5.38,.1],[-5.38,.05],[-5.1,.05],[-5.1,-.01],[-5.38,-.01],[-5.38,-.06]],true);d.fill();for(let i=0;i<40;i++)lab(d,-6.8+R()*12.5,-.9+R()*1.2,.1+R()*.25);
  d.globalAlpha=1;d.restore();

  // --- GPU bake
  const tex=c=>{const t=new THREE.CanvasTexture(c.canvas);t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;t.premultiplyAlpha=false;return t};
  const tm=tex(m),td=tex(d);td.colorSpace=THREE.SRGBColorSpace;
  const aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const out=(srgb,S)=>new THREE.WebGLRenderTarget(S,S,{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,anisotropy:aniso,colorSpace:srgb?THREE.SRGBColorSpace:THREE.NoColorSpace,wrapS:THREE.ClampToEdgeWrapping,wrapT:THREE.ClampToEdgeWrapping});
  const mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{tM:{value:tm},tD:{value:td},uPass:{value:0},uT:{value:T}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:/*glsl*/`uniform sampler2D tM,tD;uniform int uPass;uniform float uT;${NOISE}
    // atlas pixel -> aircraft coordinates and view (0 top, 1 bottom, 2 side, 3 tail)
    void where(vec2 a,out vec3 p,out int r){float z=a.x/${PX.toFixed(1)}+(${Z0.toFixed(2)});
      if(a.y<${ROW.bot}.){p=vec3((a.y-2.)/${PX}.,.3,z);r=0;}else if(a.y<${ROW.side}.){p=vec3((a.y-${ROW.bot+2}.)/${PX}.,-.6,z);r=1;}
      else if(a.y<${ROW.tail}.){p=vec3(1.9,${YTOP.toFixed(2)}-(a.y-${ROW.side+2}.)/${PX}.,z);r=2;}
      else{float t=floor((a.x-2.)/${TW}.);float c=(a.x-4.-t*${TW}.)/${TS}.;if(t<.5)c=3.42-c;p=vec3(2.+t*7.,3.08-(a.y-${ROW.tail+3}.)/${TS}.,c+4.);r=3;}}
    float height(vec2 g){vec2 a=g/uT*${U}.;vec4 k=texture2D(tM,g/uT);vec3 p;int r;where(a,p,r);
      float w=fbm2(a*.021+3.)*1.5+vn2(a*.16)*.10;           // skin pulled in between the frames, orange peel
      return w-k.r*.68-k.g*.26+(k.b-.5)*.35;}
    void main(){vec2 g=gl_FragCoord.xy,a=g/uT*${U}.;vec4 k=texture2D(tM,g/uT),dc=texture2D(tD,g/uT);vec3 p;int r;where(a,p,r);
      if(uPass==2){float s=uT/${U}.;float h=height(g),hx=height(g+vec2(1,0)),hy=height(g+vec2(0,1));vec3 n=normalize(vec3((h-hx)*s,(h-hy)*s,1.));gl_FragColor=vec4(n*.5+.5,1.);return;}
      vec3 q=vec3(p.x,p.y,p.z);float big=fbm2(q.zx*.55+vec2(9.,q.y*.8));
      // two greys with a soft irregular edge; undersides stay light
      float dark=smoothstep(.42,.56,vn2(q.zx*vec2(.42,.55)+vec2(3.2,1.+q.y*.4))*.8+big*.35+(r==0?.0:r==3?-.13:-.10)-(r==1?.5:0.));
      vec3 c=mix(vec3(.275,.300,.325),vec3(.165,.185,.208),dark);
      c*=1.+(k.b-.5)*.62;
      float fine=fbm2(a*.09),streak=fbm2(vec2(q.z*.75+q.x*3.,(r==2?q.y:q.x)*9.+3.)),dirt=fbm2(q.zx*vec2(1.4,3.)+q.y*2.+20.);
      c*=.90+.22*fine;
      // slipstream-dragged grime, stronger aft, and oil from hinges and vents
      float aft=smoothstep(-5.,7.,q.z);float gr=smoothstep(.42,.75,streak)*(.25+.55*aft)*(r==1?1.35:1.)+smoothstep(.5,.8,dirt)*.35;
      c=mix(c,vec3(.060,.060,.062),clamp(gr*.24,0.,.4));
      float oil=smoothstep(.62,.8,fbm2(vec2(q.z*.35+7.,(r==2?q.y:q.x)*16.)))*step(r==0?0.:-1.,q.z)*(r==1?.8:.35);c=mix(c,vec3(.022,.017,.013),oil*.38);
      float rough=.56+.14*(fine-.5)+.16*gr+(k.b-.5)*.22-oil*.18,met=.08;
      // radome: smoother, no metal
      if(r<3&&q.z<-7.3){c=mix(c,vec3(.12,.128,.13)*(.92+.16*fine),.75);met=.0;rough=.42;}
      // markings
      float da=dc.a*(.80+.35*smoothstep(.25,.6,fbm2(a*.05+40.)))*(1.-gr*.35);da=clamp(da,0.,1.);c=mix(c,dc.rgb*(.8+.3*fine),da);met=mix(met,.05,da);
      // titanium around the engines: bare metal tempered blue, straw and brown by heat
      float eng=0.;if(r<=1)eng=smoothstep(1.62,1.5,q.x)*smoothstep(5.86,5.92,q.z);else if(r==2)eng=smoothstep(5.88,5.93,q.z);
      if(eng>0.){float t=q.z-5.9+fbm2(a*.02)*.7;vec3 ti=vec3(.33,.31,.285);ti=mix(ti,vec3(.36,.26,.15),smoothstep(.25,.7,t));ti=mix(ti,vec3(.24,.17,.20),smoothstep(.6,.95,t));ti=mix(ti,vec3(.13,.17,.25),smoothstep(.85,1.25,t));
        ti*=.75+.5*fine;ti*=1.+(k.b-.5)*1.1;c=mix(c,ti,eng);met=mix(met,.92,eng);rough=mix(rough,.36+.2*fbm2(a*vec2(.02,.4)),eng);}
      // soot behind the nozzles' shoulders and on the inner tail ends
      float soot=r<3?smoothstep(6.1,8.8,q.z+dirt*1.5):0.;c=mix(c,vec3(.028,.025,.023),soot*.55);rough=mix(rough,.75,soot*.5);
      // dirt collects in lines and round fasteners, then bleeds aft
      float bleed=0.;for(int i=1;i<7;i++)bleed+=texture2D(tM,(g-vec2(float(i)*2.6*uT/${U}.,0.))/uT).r*(1.-float(i)/7.);
      c*=1.-.30*clamp(bleed*.33,0.,1.)*(.4+fine);c*=1.-.62*k.r;c*=1.-.32*k.g;rough+=.25*k.r+.1*k.g;met*=1.-.5*k.r;
      // rubbed edges next to the lines
      c+=.012*smoothstep(.62,.8,fbm2(a*.23))*(1.-k.r);
      if(uPass==0)gl_FragColor=vec4(max(c,vec3(.004)),1.);else gl_FragColor=vec4(1.-.45*k.r-.15*k.g,clamp(rough,.2,.95),clamp(met,0.,1.),1.);}`});
  const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat),cam=new THREE.Camera();quad.frustumCulled=false;const prev=renderer.getRenderTarget(),res=[];
  for(const p of[0,1,2]){const S=p===0?T:Math.round(T*nk),rt=out(p===0,S);mat.uniforms.uPass.value=p;mat.uniforms.uT.value=S;renderer.setRenderTarget(rt);renderer.render(quad,cam);res.push(rt.texture)}
  renderer.setRenderTarget(prev);tm.dispose();td.dispose();mat.dispose();quad.geometry.dispose();
  return{map:res[0],orm:res[1],normal:res[2]};
}
