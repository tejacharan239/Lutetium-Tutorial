// Deterministic random numbers. Same seed => same city.
export function rng(seed){let a=seed>>>0;const f=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  f.range=(lo,hi)=>lo+(hi-lo)*f();f.int=(lo,hi)=>Math.floor(f.range(lo,hi+1));f.pick=a=>a[Math.floor(f()*a.length)];f.chance=p=>f()<p;f.sign=()=>f()<.5?-1:1;return f}
export const hash=(...n)=>{let h=2166136261;for(const v of n){h^=v|0;h=Math.imul(h,16777619);h^=h>>>13}return h>>>0};
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export const damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt)); // frame-rate independent
