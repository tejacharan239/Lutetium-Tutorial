// The highest thing in every 50 m square of the map (terrain, buildings, cranes), looked up lazily. Lets six aircraft look seconds ahead for next to nothing.
import {HALF} from '../core/map.js';
const C=50,N=2*HALF/C;
export function createRelief(ctx){const h=new Float32Array(N*N).fill(-1),g={},list=[];let W=null,left=0,short=false;
  const wipe=t=>{if(!t)return;const L=(ctx.world?.tileSize||400)/2,x0=Math.floor((t.X-L+HALF)/C)-1,z0=Math.floor((t.Z-L+HALF)/C)-1,n=Math.ceil(2*L/C)+2;for(let i=Math.max(0,x0);i<Math.min(N,x0+n);i++)for(let k=Math.max(0,z0);k<Math.min(N,z0+n);k++)h[i*N+k]=-1};
  ctx.events.on('tile:add',wipe);ctx.events.on('tile:lod',e=>wipe(e.tile));
  function fill(i,k){const X=(i+.5)*C-HALF,Z=(k+.5)*C-HALF;let y=0;for(let a=-1;a<2;a+=2)for(let b=-1;b<2;b+=2){ctx.world.ground(X+a*22,Z+b*22,g);if(g.y>y)y=g.y}
    W||=ctx.physics.world;const o=W.o,n=W.gather(X-o.x,700,Z-o.z,C/2+6,800,C/2+6,list,false);for(let q=0;q<n;q++){const b=list[q],t=b.y+b.ey;if(t>y)y=t}
    return h[i*N+k]=y+.01}
  /** absolute X, Z -> metres */
  const top=(X,Z)=>{const i=Math.floor((X+HALF)/C),k=Math.floor((Z+HALF)/C);if(i<0||k<0||i>=N||k>=N)return 0;const y=h[i*N+k];if(y>=0)return y;if(left<=0){short=true;return 0}left--;return fill(i,k)};
  return{top,/** at most n new squares until the next call; short: some were missing */budget(n){left=n;short=false},start(){short=false},get short(){return short},ground:(X,Z)=>{ctx.world.ground(X,Z,g);return g.y||0},clear(){h.fill(-1)}}}
