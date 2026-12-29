// One object per tier. Modules read ctx.q; add keys under your own prefix rather than branching on the tier name.
export const TIERS={
 low:   {name:'low',   pixelRatio:.75,shadow:1024,volSteps:16,volScale:.33,particles:.35,detail:0,viewDist:1600,bloom:true, ao:false},
 medium:{name:'medium',pixelRatio:1,  shadow:2048,volSteps:28,volScale:.4, particles:.65,detail:1,viewDist:2400,bloom:true, ao:false},
 high:  {name:'high',  pixelRatio:1.25,shadow:2048,volSteps:40,volScale:.5,particles:1,  detail:2,viewDist:3200,bloom:true, ao:true},
 ultra: {name:'ultra', pixelRatio:2,  shadow:4096,volSteps:64,volScale:.5, particles:1.5,detail:3,viewDist:4000,bloom:true, ao:true}};
// Choice order: ?q=, the player's setting, what the last visit measured (ashAuto), then a guess from the graphics card.
function guess(){if(matchMedia('(pointer:coarse)').matches)return'low';let g='';try{const gl=document.createElement('canvas').getContext('webgl'),x=gl.getExtension('WEBGL_debug_renderer_info');g=String(gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:gl.RENDERER));gl.getExtension('WEBGL_lose_context')?.loseContext()}catch{}
 if(/swiftshader|llvmpipe|basic render/i.test(g))return'low';
 return/nvidia|geforce|rtx|gtx|radeon (rx|pro)|arc\b.*a\d|apple m\d/i.test(g)?'high':'medium'}
export function pickTier(){const pick=n=>TIERS[n]&&{...TIERS[n]};
 return pick(new URLSearchParams(location.search).get('q'))||pick(localStorage.ashQuality)||pick(localStorage.ashAuto)||pick(guess())}
