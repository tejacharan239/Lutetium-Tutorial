// Finds out on the device itself what each effect costs there, and leaves out the ones that are not worth it. Pure logic (tuner.test.mjs); main.js feeds frame times.
// It only starts when the picture is already at its smallest and still late. Every effect is switched off and on twice, a third of a second each, and the difference is its price.
// Then the cheapest-looking ones go until the sum fits into a frame. If nothing fits, the game runs at an even 30 instead of an uneven 24 or 40.
// [name, how much it is missed]
export const KNOBS=[['sharp',.35],['smoke',.6],['refl',.7],['shadow',.8],['ao',.8],['rays',1],['msaa',1.1],['crowd',1.6]];
const RUN=13,SKIP=4,GOAL=16.4;
/** cut: the object whose flags the renderer reads. saved: a result of an earlier flight on this device. */
export function createTuner(cut,{saved=null,done=()=>{},knobs=KNOBS}={}){let on=false,i=0,leg=0,n=0,sum=0,worst=0,A=[],B=[],R=null,slow=0,after=0,extra=0;
  const apply=r=>{for(const[k]of knobs)cut[k]=!!r&&r.off.includes(k);cut.pace=!!r?.pace};
  if(saved?.off){R=saved;after=150;apply(R)}
  const avg=a=>a.reduce((p,q)=>p+q,0)/Math.max(1,a.length);
  function pick(base,gain){const off=[];let ms=base;const L=knobs.map(([k,w])=>[k,gain[k],gain[k]/w]).filter(x=>x[1]>.6).sort((a,b)=>b[2]-a[2]);for(const[k,g]of L){if(ms<=GOAL)break;off.push(k);ms-=g}return{base:+base.toFixed(1),gain,off,guess:+ms.toFixed(1),pace:false}}
  const T={get busy(){return on},get result(){return R},apply,
    /** ms: this frame. late: resolution is at its floor and frames are still late (and not because the system caps them). fit: flying, nothing on the screen that is about to change. Returns true while it is measuring. */
    frame(ms,late,fit){
      if(!on){if(!fit||ms>250){slow=0;return false}
        if(!R){slow=late?slow+1:0;if(slow<40)return false;on=true;i=leg=n=0;sum=worst=0;A=[];B=[];T.g={};T.bases=[];for(const[k]of knobs)cut[k]=false;return true}
        // the result is in use: is it enough?
        if(after<150){after++;extra+=ms;if(after===150){const m=extra/150,left=knobs.some(([k])=>!R.off.includes(k));after=extra=0;
          // a screen that only shows whole refreshes can hide every single gain: look once at what all of them together bring
          if(!R.all&&m>18.5&&left){R.all={off:R.off,ms:m};R.off=knobs.map(x=>x[0]);apply(R);return false}
          if(R.all&&R.all.off){if(m>R.all.ms-2.5){R.off=R.all.off;apply(R)}R.got=+Math.min(m,R.all.ms).toFixed(1);R.all=true}else R.got=+m.toFixed(1);
          after=150;if(R.got>21){R.pace=true;cut.pace=true}done(R)}}return false}
      if(!fit||ms>250){n=0;sum=worst=0;return true} // interrupted: this leg again
      if(n++>=SKIP){sum+=ms;worst=Math.max(worst,ms)}
      if(n<SKIP+RUN)return true;
      const m=(sum-worst)/(RUN-1),k=knobs[i][0];(leg&1?B:A).push(m);n=0;sum=worst=0;leg++;
      if(leg<4){cut[k]=!!(leg&1);return true}
      T.g[k]=+Math.max(0,Math.min(A[0]-B[0],A[1]-B[1])*.5+(avg(A)-avg(B))*.5).toFixed(2);T.bases.push(avg(A));cut[k]=false;leg=0;A=[];B=[];
      if(++i<knobs.length)return true;
      on=false;R=pick(avg(T.bases),T.g);after=extra=0;apply(R);return false}};
  return T}
