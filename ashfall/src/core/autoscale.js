// Dynamic resolution. Pure logic (tested in autoscale.test.mjs): feed frame times, it answers with a new scale or null.
// It lowers resolution only while that buys speed. A frame rate held down by the system (iOS Low Power Mode caps pages at 30 fps)
// or by the CPU does not improve with fewer pixels, so the scale goes back up and stays.
export function createAutoscale({min=.6,window=45}={}){
  let scale=1,buf=[],skip=20,probe=null,hold=0,good=0,raiseWait=2,slow=0,fails=0;
  const set=s=>{scale=s;skip=8;buf=[];return s};
  return{get scale(){return scale},get slow(){return slow},
    pause(){buf=[];skip=8},
    setMin(m){min=m},
    frame(ms){if(ms>250)return null;if(skip>0){skip--;return null}buf.push(ms);if(buf.length<window)return null;
      const m=buf.sort((a,b)=>a-b)[window>>1];buf=[];if(hold>0)hold--;
      if(probe){const p=probe;probe=null; // was the last step worth it?
        if(p.dir<0&&m>p.ms*.93){hold=24*2**Math.min(5,fails++);slow=m>40?slow+1:0;return p.from!==scale?set(p.from):null}
        if(p.dir>0&&m>20.5){raiseWait=Math.min(40,raiseWait*2);good=0;return set(p.from)}}
      if(m>20.5){good=0;if(scale<=min+.001){slow=m>40?slow+1:0;return null}if(hold>0)return null;
        // fewer pixels in proportion to the overshoot, never more than 30 % of the width at once
        const to=Math.max(min,scale*Math.max(.7,Math.min(.92,Math.sqrt(17.5/m))));probe={dir:-1,ms:m,from:scale};return set(to)}
      slow=0;if(scale<1&&++good>=raiseWait){good=0;probe={dir:1,ms:m,from:scale};return set(Math.min(1,scale*1.1))}
      return null}}}
