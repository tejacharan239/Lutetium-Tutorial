// A phone that gets hot slows itself down, processor and graphics alike: 57 frames a second become an uneven 30 to 40 after a minute or two.
// Then an even 30 looks better and lets it cool. Pure logic (heat.test.mjs). ms: frame time, cpu: our own share of it. Returns true while the game should draw every second refresh.
export function createHeat(){let base=0,n=0,sumC=0,sumM=0,hot=false,wait=0,look=0;const W=150;
  return{get hot(){return hot},frame(ms,cpu){if(ms>250)return hot;n++;sumC+=cpu;sumM+=ms;if(n<W)return hot;const c=sumC/n,m=sumM/n;n=sumC=sumM=0;
      if(!hot){if(m<18.6)base=base?Math.min(base*1.02,Math.max(c,base*.9)):c;  // what a frame costs while cool
        if(m>23&&base&&c>base*1.35)look++;else look=0;if(look>=2){hot=true;wait=12;look=0}}
      else if(--wait<=0){if(c<base*1.2){hot=false;look=0}else wait=4}
      return hot}}}
