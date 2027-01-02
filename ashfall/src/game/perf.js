// How smooth the game really runs on this device. Frame times while flying go into a small histogram; after a flight a summary is kept
// (last 8 flights of this device) and, when signed in, stored with the player's private game data, so the next version can be tuned on facts.
const STEP=1,N=120;
export function summary(h,n){const q=p=>{let k=0,want=p*n;for(let i=0;i<N;i++){k+=h[i];if(k>=want)return i*STEP+STEP/2}return N*STEP};return{p50:q(.5),p95:q(.95),p99:q(.99)}}
export function createPerf(ctx,save){const h=new Uint32Array(N);let n=0,last=0,slow=0,sum=0,fps=0,win=0,wn=0,low=1,t0=0;let runs=[];try{runs=JSON.parse(localStorage.ashPerf||'[]').slice(-8)}catch{}
  const clear=()=>{h.fill(0);n=slow=0;sum=0;low=1;t0=0};
  let js=0,jn=0;const P={get fps(){return fps},runs,/** our own share of a frame: what the page computed, without the graphics chip */cpu(ms){if(ctx.mode==='fly'){js+=ms;jn++}},frame(){const now=performance.now(),d=now-last;last=now;if(ctx.mode!=='fly'||d<=0||d>1000)return;win+=d;wn++;if(win>500){fps=Math.round(wn*1000/win);win=wn=0}
      if(document.hidden||ctx.loading)return;n++;sum+=d;h[Math.min(N-1,d/STEP|0)]++;if(d>34)slow++;low=Math.min(low,ctx.auto?.scale??1)},
    /** A flight of at least 15 s is over. */
    flush(){if(sum<15e3){return}const s=summary(h,n),c=ctx.renderer.domElement;runs.push({at:Date.now(),build:ctx.sync?.build||'',tier:ctx.q.name,secs:Math.round(sum/1000),fps:Math.round(n*1000/sum),...s,slow:+(slow/n*100).toFixed(1),scale:+(ctx.auto?.scale??1).toFixed(2),low:+low.toFixed(2),screen:[innerWidth,innerHeight,devicePixelRatio],out:[c.width,c.height],scene:[ctx.buildings.pipeline.rt?.width,ctx.buildings.pipeline.rt?.height],js:+(js/Math.max(1,jn)).toFixed(1),hot:!!ctx.heat?.hot,tune:ctx.tuner?.result?{...ctx.tuner.result,key:undefined}:null,touch:matchMedia('(pointer:coarse)').matches});
      runs.splice(0,runs.length-8);try{localStorage.ashPerf=JSON.stringify(runs)}catch{}js=jn=0;clear();save?.(runs)}};
  ctx.events.on('mode',e=>{if(e.mode!=='fly')P.flush()});return P}
