// One object per tier. pixelRatio suits a monitor; minPixels lifts it on small high-density screens (see renderRatio).
// Modules read ctx.q; add keys under your own prefix rather than branching on the tier name.
// Optional keys: msaa (samples), lit (detail level of sun shadows in the lit materials), shaft [divisor, steps] of the light shafts, smoke (size of the smoke layer, share of the picture's width),
// envW (width of the reflection source), every (frames between redraws of the 3 sun shadow maps), tile (fewer, smaller full-screen targets, for tile-based graphics chips: see pipeline.js).
export const TIERS={
 low:   {name:'low',   pixelRatio:.8,minPixels:.72e6,shadow:1024,volSteps:16,volScale:.42,particles:.35,detail:0,viewDist:2800,bloom:true, ao:false},
 medium:{name:'medium',pixelRatio:1,minPixels:1.1e6,shadow:2048,volSteps:28,volScale:.4, particles:.65,detail:1,viewDist:3600,bloom:true, ao:false},
 high:  {name:'high',  pixelRatio:1.25,minPixels:1.7e6,shadow:2048,volSteps:40,volScale:.5,particles:1,  detail:2,viewDist:4800,bloom:true, ao:true},
 ultra: {name:'ultra', pixelRatio:2,minPixels:2.6e6,shadow:4096,volSteps:64,volScale:.5, particles:1.5,detail:3,viewDist:6000,bloom:true, ao:true}};
// The same tiers on phones and tablets: same world, light and effects, but budgets for a chip without a fan that shares its memory bus with everything else.
// Pixels: the last pass sharpens the picture up to 2.5 device pixels per CSS pixel, and at 460 ppi 1.3 million drawn pixels look the same as 1.7.
export const TOUCH={
 low:   {tile:true,msaa:2,smoke:.75},
 medium:{tile:true,msaa:2,minPixels:1.0e6,pixelRatio:.9,shadow:1536,every:[1,4,12],smoke:.66},
 high:  {tile:true,msaa:2,minPixels:1.3e6,pixelRatio:1.1,shadow:1536,every:[1,4,12],lit:1,shaft:[3,14],smoke:.66,envW:256},
 ultra: {tile:true,msaa:4,minPixels:1.7e6,pixelRatio:1.4,shadow:2048,lit:2}};
export const tier=(name,touch)=>TIERS[name]&&{...TIERS[name],...(touch&&TOUCH[name]),touch:!!touch};
// Choice order: ?q=, the player's setting, what the last visit measured (ashAuto3), then a guess from the graphics card.
// Phones start low, except screens that only iPhones with an A18 chip or newer have. If one of those is still too slow, main.js steps down (ashAuto3).
const FAST=['402x874','420x912','440x956'];
/** Touch first, or an iPad, which calls itself a Mac. */
export const isTouch=({coarse,ua='',points=0})=>!!coarse||/Macintosh/.test(ua)&&points>1;
/** d: {touch, ua, w, h (screen, CSS pixels), gpu()} */
export function guess(d){if(d.touch)return/iPhone/.test(d.ua)&&FAST.includes(Math.min(d.w,d.h)+'x'+Math.max(d.w,d.h))?'medium':'low';const g=d.gpu();
 if(/swiftshader|llvmpipe|basic render/i.test(g))return'low';
 return/nvidia|geforce|rtx|gtx|radeon (rx|pro)|arc\b.*a\d|apple m\d/i.test(g)?'high':'medium'}
function gpuName(){let g='';try{const gl=document.createElement('canvas').getContext('webgl'),x=gl.getExtension('WEBGL_debug_renderer_info');g=String(gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:gl.RENDERER));gl.getExtension('WEBGL_lose_context')?.loseContext()}catch{}return g}
export function pickTier(){const ua=navigator.userAgent,P=new URLSearchParams(location.search),touch=isTouch({coarse:matchMedia('(pointer:coarse)').matches,ua,points:navigator.maxTouchPoints}),t=n=>n&&tier(n,touch);
 const q=t(P.get('q'))||t(localStorage.ashQuality)||t(localStorage.ashAuto3)||t(guess({touch,ua,w:screen.width,h:screen.height,gpu:gpuName}));
 if(P.has('dev')&&P.has('tune'))Object.assign(q,JSON.parse(P.get('tune'))); // measuring: ?dev=1&tune={"msaa":0}
 return q}
/** Device pixels per CSS pixel to draw the scene at, before dynamic scaling. */
export const renderRatio=(q,w,h,dpr)=>Math.min(dpr,Math.max(q.pixelRatio,Math.sqrt(q.minPixels/(w*h))));
/** The canvas itself: sharp on dense screens, the last pass scales the picture up to it. */
export const outputRatio=(r,w,h,dpr)=>Math.max(r,Math.min(dpr,2.5,Math.sqrt(4.2e6/(w*h))));
