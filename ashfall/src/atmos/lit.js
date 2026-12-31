// Ambient occlusion and wet-ground reflections laid over the scene picture. Shared by the separate pass (pipeline.js) and by the atmosphere pass when it does both in one go.
// t: HDR scene, alpha = 1-reflectivity; a: occlusion, s: reflections (both half size), p: a texel of those; on: which of the two exist
export const LITFN=/*glsl*/`vec3 litUp(sampler2D t,sampler2D a,sampler2D s,vec2 v,vec2 p,vec2 on){vec4 c=texture2D(t,v);
 float w0=clamp(1.-c.a,0.,1.)*on.y;if(w0>.01){vec4 e=texture2D(s,v)*2.;float w=2.;for(int i=1;i<4;i++){float k=float(i)*1.7;vec2 o=vec2(0.,p.y*k);e+=texture2D(s,v+o)+texture2D(s,v-o);w+=2.;}e/=w;c.rgb=c.rgb*(1.-.8*min(1.,w0*1.6)*e.a)+e.rgb*w0;}
 c.rgb=min(c.rgb,vec3(200.));if(on.x<.5)return c.rgb;
 float o=texture2D(a,v).r,l=dot(c.rgb,vec3(.3,.6,.1));o=mix(o,1.,smoothstep(.7,2.,l));return c.rgb*mix(vec3(pow(o,1.25)),vec3(1.),c.rgb/(1.+c.rgb)*.35*(1.-o));}
`;
