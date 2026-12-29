// The day, on a loop: storm before dawn -> clearing -> sunrise through broken cloud -> clear gold morning -> cloud builds -> storm.
// Pure function of time (tested by weather.test.mjs). The sun drops back below the horizon only while the overcast hides it.
import {SUN_AZ} from './map.js';
import {hash} from './rng.js';
export const PERIOD=540;
//        t   name        cloud rain  fog  wet  sun(deg) sunI amb  wind rays  (sunI: direct sun 0..1, rays: how strongly shafts should show)
const K=[[0,  'storm',     1,   1,   .75, 1,   -3,   0,   .30, 11, 0],
         [55, 'storm',     1,   .85, .70, 1,   -1,   0,   .38, 10, 0],
         [85, 'clearing',  .78, .25, .80, 1,    1.5, .35, .52, 8,  .7],
         [115,'sunrise',   .55, 0,   .70, .95,  4,   .85, .66, 6,  1],
         [230,'sunrise',   .42, 0,   .55, .65,  8,   1,   .85, 5,  .9],
         [330,'morning',   .30, 0,   .32, .2,   13,  1,   1,   4,  .45],
         [400,'morning',   .45, 0,   .35, .08,  15,  .95, .95, 6,  .4],
         [445,'building',  .85, 0,   .50, .10,  15,  .35, .62, 9,  .35],
         [470,'rain',      1,   .5,  .65, .5,   15,  0,   .45, 11, 0],
         [505,'storm',     1,   1,   .75, 1,    2,   0,   .33, 12, 0],
         [540,'storm',     1,   1,   .75, 1,   -3,   0,   .30, 11, 0]];
const F=['cloud','rain','fog','wet','sunElev','sunI','ambient','wind','rays'];
export function weatherAt(t,o={}){t=((t%PERIOD)+PERIOD)%PERIOD;let i=0;while(K[i+1][0]<=t)i++;const a=K[i],b=K[i+1],u=(t-a[0])/(b[0]-a[0]),s=u*u*(3-2*u);
  F.forEach((f,k)=>o[f]=a[k+2]+(b[k+2]-a[k+2])*s);o.phase=a[1];o.t=t;
  // lightning: a double flash in some 7 s slots while it rains hard
  o.flash=0;o.strike=null;if(o.rain>.6){const n=Math.floor(t/7),h=hash(n,77)/4294967296;if(h<.62){const e=t-n*7-1-h*6;if(e>0&&e<.6){o.flash=Math.max(Math.exp(-e*16),e>.14?.8*Math.exp(-(e-.14)*11):0);o.strike={id:n,az:(hash(n,5)/4294967296*2-1)*2.6,dist:900+hash(n,9)/4294967296*3200}}}}
  return o}
/** ctx.weather: the fields above plus sunDir (towards the sun). `offset` shifts the clock, `hold` freezes it (tests, photo mode). */
export function createWeather(ctx){const W={offset:0,hold:null,time:0,sunDir:ctx.uniforms.uSunDir.value,update,set(t){W.time=t;update(0)}};let last=-1;
  function update(dt){if(W.hold===null)W.time+=dt;else W.time=W.hold;weatherAt(W.time+W.offset,W);const e=W.sunElev*Math.PI/180,c=Math.cos(e);W.sunDir.set(Math.sin(SUN_AZ)*c,Math.sin(e),-Math.cos(SUN_AZ)*c);
    const U=ctx.uniforms;U.uWet.value=W.wet;U.uRain.value=W.rain;U.uFlash.value=W.flash;U.uWind.value.set(W.wind*.85,.6,W.wind*.35);
    if(W.strike&&W.strike.id!==last){last=W.strike.id;ctx.events.emit('lightning',W.strike)}}
  return W}
