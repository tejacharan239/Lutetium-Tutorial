// Dynamic resolution. Pure logic (tested in autoscale.test.mjs): feed frame times, it answers with a new scale or null.
// It lowers resolution only while that buys speed. A frame rate held down by the system (iOS Low Power Mode caps pages at 30 fps)
// or by the CPU does not improve with fewer pixels, so the scale goes back up and stays.
// Speed is judged by the mean, not the median: a chip that needs 19 ms per frame shows most frames on time and every seventh a whole refresh late.
// The median calls that perfect; a player calls it laggy.
const SLOW=17.3,BAD=24; // ms: mean above SLOW is short of 60 fps, above BAD there is no need to look for long
export function createAutoscale({min=.6,start=1,window=45,quick=15,probeWindow=24}={}){
  let scale=Math.max(min,Math.min(1,start)),buf=[],skip=20,probe=null,hold=0,ref=0,good=0,raiseWait=2,slow=0,fails=0,cap=0,capMs=0,capWait=1.5e5,level=0;
  const set=s=>{scale=Math.min(1,s);skip=5;buf=[];return scale};
  // mean without the worst two frames (one in a quick look): a tile that loads is not a slow chip. steady: nearly all frames equally long
  const look=()=>{const a=buf.slice().sort((x,y)=>x-y),mid=a[a.length>>1],n=a.length-(a.length>quick?2:1);let s=0,k=0;for(let i=0;i<n;i++)s+=a[i];for(const x of a)if(Math.abs(x-mid)<2.5)k++;return{m:s/n,steady:k>=a.length*.88}};
  const limit=m=>{cap=m;capMs=capWait;capWait=Math.min(2e6,capWait*2)};
  function judge(m,steady){if(hold>0)hold--;
    if(cap&&(m<cap*.94||(capMs-=m*buf.length)<0))cap=0;
    if(cap&&m<cap*1.06)m=0; // the known refresh limit counts as on time
    if(probe){const p=probe;probe=null; // was the last step worth it?
      if(p.dir<0&&m>SLOW&&m>p.ms*.95){
        // locked at 30 fps: either the system's limit, or a chip that just misses each second refresh. One look at the smallest size tells
        if(steady&&!p.deep&&scale>min+.02){probe={dir:-1,ms:p.ms,from:p.from,deep:true};return set(min)}
        good=0;if(steady&&p.deep||steady&&scale<=min+.02)limit(m);else{hold=24*2**Math.min(5,fails++);ref=p.ms}
        return p.from!==scale?set(p.from):null}
      if(p.dir>0){if(m>SLOW){raiseWait=Math.min(80,raiseWait*2);good=0;return set(p.from)}raiseWait=Math.max(2,raiseWait/2)}}
    if(m>SLOW){good=0;if(hold>0&&m>ref*1.25)hold=0; // worse than what could not be helped before: a new reason
      if(m>BAD)raiseWait=2; // smoke or a fight: it will pass, look again soon
      if(scale<=min+.001){if(steady&&!cap&&Math.abs(m-33.4)<1){limit(m);return null}slow=m>26?slow+1:0;return null}if(hold>0)return null;
      // fewer pixels in proportion to the overshoot, never more than 35 % of the width at once
      const to=Math.max(min,scale*Math.max(.65,Math.min(.93,Math.sqrt((cap||15.8)*.985/m))));probe={dir:-1,ms:m,from:scale};return set(to)}
    slow=0;if(scale<1&&++good>=raiseWait){good=0;probe={dir:1,ms:m,from:scale};return set(scale*1.08)}
    return null}
  return{get scale(){return scale},get floor(){return scale<=min+.001},get slow(){return slow},
    /** 0: all effects. 1: resolution is well down, redraw shadows and clouds less often. 2: at the bottom and still late, drop ambient occlusion too. */
    get level(){return level},get capped(){return cap>0},
    pause(){buf=[];skip=8},
    setMin(m){min=m},
    frame(ms){if(ms>250)return null;if(skip>0){skip--;return null}buf.push(ms);const n=buf.length;let r=null;
      if(n===quick){const l=look();if(l.m<=BAD)return null;r=judge(l.m,l.steady);buf=[]}else if(n>=(probe?probeWindow:window)){const l=look();r=judge(l.m,l.steady);buf=[]}else return null;
      if(!probe||probe.dir>0)level=slow>=2||level===2&&scale<=min*1.15?2:scale<=.8||level&&scale<.9?1:0;
      return r}}}
