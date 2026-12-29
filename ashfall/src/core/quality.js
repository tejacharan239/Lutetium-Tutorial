// One object per tier. Modules read ctx.q; add keys under your own prefix rather than branching on the tier name.
export const TIERS={
 low:   {name:'low',   pixelRatio:.75,shadow:1024,volSteps:16,volScale:.33,particles:.35,detail:0,viewDist:1600,bloom:true, ao:false},
 medium:{name:'medium',pixelRatio:1,  shadow:2048,volSteps:28,volScale:.4, particles:.65,detail:1,viewDist:2400,bloom:true, ao:false},
 high:  {name:'high',  pixelRatio:1.25,shadow:2048,volSteps:40,volScale:.5,particles:1,  detail:2,viewDist:3200,bloom:true, ao:true},
 ultra: {name:'ultra', pixelRatio:2,  shadow:4096,volSteps:64,volScale:.5, particles:1.5,detail:3,viewDist:4000,bloom:true, ao:true}};
export function pickTier(){const u=new URLSearchParams(location.search).get('q')||localStorage.ashQuality;if(TIERS[u])return{...TIERS[u]};
 const touch=matchMedia('(pointer:coarse)').matches;return{...TIERS[touch?'low':'high']}}
