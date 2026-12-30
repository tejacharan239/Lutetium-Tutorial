// Shared by every smoke shader.
export const COMMON=/*glsl*/`
uniform vec3 uCam,uSunDir,uSunL,uSkyT,uSkyS,uSkyB,uFlashC,uWindS;uniform float uTime,uRain;
float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
// Black body emission for a normalised temperature, HDR
vec3 bb(float x){x=clamp(x,0.,1.15);return vec3(1.,.05+.30*x+.38*x*x,.008+.34*x*x*x*x)*(x*x*x*15.*smoothstep(.06,.42,x));}
`;
// haze per vertex: x' = x*hzT + hzA
export const HAZEV=g=>/*glsl*/`
${g.replace(/uniform\s+vec3\s+uSunDir\s*;/,'')}
uniform vec2 uFar;
out vec3 hzT,hzA;
void haze(vec3 p){vec3 d=p-uCam;float t=length(d);d/=max(t,1e-3);t=min(t,uFar.x)+max(t-uFar.x,0.)*uFar.y;hzA=applyHaze(vec3(0.),uCam,d,t);hzT=max(applyHaze(vec3(1.),uCam,d,t)-hzA,0.);hzA*=mix(.75,.1,smoothstep(.55,1.,dot(d,uSunDir)));}
`;
export const FRAG=/*glsl*/`
in vec3 hzT,hzA;
uniform sampler2D uDepth;uniform vec2 uNF,uFull;
float sceneZ(){float z=textureLod(uDepth,gl_FragCoord.xy/uFull,0.).r*2.-1.;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));}
float viewZ(){return 1./gl_FragCoord.w;}
// Six-way light. a = light from right,left,top ; c = from bottom,front,back. s = sun direction in the card's own axes (right,up,front).
vec3 sixway(vec3 a,vec3 c,vec3 s,float mu,vec3 alb,float glow){
 c.y*=mix(.5,1.22,smoothstep(.49,.68,c.y));// light from the viewer's side is baked almost flat: deepen the creases
 vec3 w=s*s;// light from behind only gets through where the smoke is thin: black body, bright rim
 float d=w.x*(s.x>0.?a.x:a.y)+w.y*(s.y>0.?a.z:c.x)+w.z*(s.z>0.?c.y:c.z*c.z*c.z*(.55+.9*mu*mu*mu*mu));d*=mix(.35,1.1,min(d,1.));
 float side=(a.x+a.y+c.y+c.z)*.25;
 vec3 amb=uSkyT*a.z*(.25+a.z)*1.25+uSkyS*side*(.2+side)*1.7+uSkyB*c.x*.5;
 return alb*(uSunL*d+amb+uFlashC*(a.z*.7+c.y*.35)+vec3(1.,.30,.055)*glow*(c.x*1.3+c.y*.25+side*.2));}
`;
