// One object per tier. pixelRatio suits a monitor; minPixels lifts it on small high-density screens (see renderRatio).
// Modules read ctx.q; add keys under your own prefix rather than branching on the tier name.
export const TIERS={
 low:   {name:'low',   pixelRatio:.8,minPixels:.72e6,shadow:1024,volSteps:16,volScale:.42,particles:.35,detail:0,viewDist:2800,bloom:true, ao:false},
 medium:{name:'medium',pixelRatio:1,minPixels:1.1e6,shadow:2048,volSteps:28,volScale:.4, particles:.65,detail:1,viewDist:3600,bloom:true, ao:false},
 high:  {name:'high',  pixelRatio:1.25,minPixels:1.7e6,shadow:2048,volSteps:40,volScale:.5,particles:1,  detail:2,viewDist:4800,bloom:true, ao:true},
 ultra: {name:'ultra', pixelRatio:2,minPixels:2.6e6,shadow:4096,volSteps:64,volScale:.5, particles:1.5,detail:3,viewDist:6000,bloom:true, ao:true}};
// Choice order: ?q=, the player's setting, what the last visit measured (ashAuto2), then a guess from the graphics card.
// Phones start low, except screens that only iPhones with an A18 chip or newer have. If one of those is still too slow, main.js steps down (ashAuto2).
const FAST=['402x874','420x912','440x956'];
function guess(){if(matchMedia('(pointer:coarse)').matches)return/iPhone/.test(navigator.userAgent)&&FAST.includes(Math.min(screen.width,screen.height)+'x'+Math.max(screen.width,screen.height))?'medium':'low';let g='';try{const gl=document.createElement('canvas').getContext('webgl'),x=gl.getExtension('WEBGL_debug_renderer_info');g=String(gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:gl.RENDERER));gl.getExtension('WEBGL_lose_context')?.loseContext()}catch{}
 if(/swiftshader|llvmpipe|basic render/i.test(g))return'low';
 return/nvidia|geforce|rtx|gtx|radeon (rx|pro)|arc\b.*a\d|apple m\d/i.test(g)?'high':'medium'}
export function pickTier(){const pick=n=>TIERS[n]&&{...TIERS[n]};
 return pick(new URLSearchParams(location.search).get('q'))||pick(localStorage.ashQuality)||pick(localStorage.ashAuto2)||pick(guess())}
/** Device pixels per CSS pixel to draw the scene at, before dynamic scaling. */
export const renderRatio=(q,w,h,dpr)=>Math.min(dpr,Math.max(q.pixelRatio,Math.sqrt(q.minPixels/(w*h))));
/** The canvas itself: sharp on dense screens, the last pass scales the picture up to it. */
export const outputRatio=(r,w,h,dpr)=>Math.max(r,Math.min(dpr,2.5,Math.sqrt(4.2e6/(w*h))));
