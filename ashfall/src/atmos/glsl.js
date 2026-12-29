// Shared by every atmos shader.
export const SKYMAP=/*glsl*/`
#define PI 3.14159265
// Upper hemisphere map: centre of u is -Z, elevation is stored as sqrt for detail near the horizon.
vec2 skyUV(vec3 d){return vec2(atan(d.x,-d.z)/(2.*PI)+.5,sqrt(max(asin(clamp(d.y,-1.,1.)),0.)/(PI*.5)));}
vec3 skyDir(vec2 v){float a=(v.x-.5)*2.*PI,e=v.y*v.y*PI*.5;return vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e));}
`;
// Aerial perspective: dense city haze (scale height HZ) plus a thin uniform term. Needs uHazeLUT.
export const HAZE=SKYMAP+/*glsl*/`
uniform sampler2D uHazeLUT;
const float HZ=210.;
const vec3 HB=vec3(.92,1.,1.12);
float hazeOD(float y0,float dy,float t){float k=dy*t/HZ;float f=abs(k)<1e-3?1.:(1.-exp(-k))/k;float o=t*(.00070*exp(-max(y0,0.)/HZ)*f+.00015);return o*o/(o+.13);} // second factor keeps the first 200 m clear
vec3 hazeT(float od){return exp(-od*HB);}
// rgb: in-scattered colour at full opacity, shaft 0..1 darkens the part that comes straight from the sun
vec3 hazeCol(vec3 rd,float shaft){vec4 l=textureLod(uHazeLUT,skyUV(vec3(rd.x,max(rd.y,.012),rd.z)),0.);float w=min(sqrt(l.a)*1.02,1.)*(1.-shaft);
 // looking down, the haze lies in the shade of the towers
 return (l.rgb*(1.-w)+vec3(.105,.130,.148)*w)*mix(1.,.50,smoothstep(.0,.45,-rd.y));}
`;
// Black-body-like emission: x 0 (smouldering) .. 1 (white-hot). HDR.
export const BB=/*glsl*/`
vec3 bb(float x){x=clamp(x,0.,1.12);return vec3(1.,.07+.26*x+.36*x*x,.012+.36*x*x*x*x)*(x*x*x*14.*smoothstep(.08,.45,x));}
`;
