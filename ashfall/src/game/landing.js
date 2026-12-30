// Talks the pilot down, one plain instruction at a time. Pure logic, no DOM: used by the landing missions, by free flight and by src/jet/selftest.mjs.
// The jet itself takes over the fine work once it is slow and roughly lined up (phase 'land' in src/jet/flight.js).
import {HALF,RUNWAY} from '../core/map.js';
import {glide} from '../jet/flight.js';
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),FAR=2500;
export const ENDS=[{X:RUNWAY.X,Z:RUNWAY.Z0+FAR,h:0,to:RUNWAY.Z0,f:-1},{X:RUNWAY.X,Z:RUNWAY.Z1-FAR,h:Math.PI,to:RUNWAY.Z1,f:1}]; // h = heading of the landing, f = direction along Z
for(const e of ENDS){e.city=e.f>0;e.frames=[250,700,1200,1750,2350].map(al=>({al,y:Math.max(16,glide(al,e.city)+2),w:58+al*.035,h:34+al*.016}))} // the frames of the approach, nearest to the runway first
export function createLanding(){let leg=0,downT=0,was=false;
  const L={end:null,step:'',al:0,off:0,misses:0,mark:{kind:'',X:0,Y:0,Z:0,h:0},reset(){L.end=null;L.step='';L.misses=0;leg=0;downT=0;was=false},
    /** p: {X,Z,y,track,speed,phase,onGround}, lever 0..1. Sets L.step: gate | line | throttle | lower | hold | touch | brake | stop | turn. */
    update(dt,p,lever){const m=L.mark;
      if(p.onGround){if(!was){was=true;downT=0}downT+=dt;L.step=p.phase==='turn'?'turn':p.speed<3?'stop':downT<1.6?'touch':'brake';L.end=null;leg=0;return L}was=false;
      if(p.phase==='land'){const e=Math.abs(wrap(p.track))<Math.PI/2?ENDS[0]:ENDS[1];if(L.end!==e){L.end=e}leg=2}
      if(!L.end){const ok=e=>Math.abs(e.Z)<HALF-900,d=e=>Math.hypot(e.X-p.X,e.Z-p.Z)+500*Math.abs(wrap(p.track-Math.atan2(-(e.X-p.X),-(e.Z-p.Z))));L.end=!ok(ENDS[0])?ENDS[1]:!ok(ENDS[1])||d(ENDS[0])<=d(ENDS[1])?ENDS[0]:ENDS[1];leg=1;
        for(const e of ENDS){const al=(e.to-p.Z)*e.f,off=Math.abs(p.X-RUNWAY.X);if(ok(e)&&al>900&&al<4200&&off<120+al*.17&&Math.abs(wrap(p.track-e.h))<.7){L.end=e;leg=2}}}
      const e=L.end,al=L.al=(e.to-p.Z)*e.f,off=L.off=Math.abs(p.X-RUNWAY.X),on=Math.abs(wrap(p.track-e.h));
      if(p.phase!=='land'){
        if(leg===1){if(al>1000&&(Math.hypot(p.X-e.X,p.Z-e.Z)<560||off<100+al*.15&&on<.6&&al<FAR+900))leg=2}
        else if(al<-(RUNWAY.Z0-RUNWAY.Z1)+1300||off>420+.3*Math.max(0,al)||al<1200&&on>1.1){L.misses++;L.end=null;leg=0;L.step='gate';return L}}
      if(leg===1){m.kind='lineup';m.X=e.X;m.Y=glide(FAR,e.city);m.Z=e.Z;m.h=e.h;L.step=lever>.4&&Math.hypot(p.X-e.X,p.Z-e.Z)<3200?'throttle':'gate'}
      else{m.kind='home';const a2=p.phase==='land'?-350:Math.max(-350,al-900-off*.4);m.X=RUNWAY.X;m.Y=a2>0?glide(a2,e.city):5;m.Z=e.to-e.f*a2;m.h=e.h; // the next bit of the approach path, then the runway
                L.step=p.phase==='land'?'hold':lever>.4?'throttle':off>60+al*.12||on>.45?'line':p.y>120+.10*Math.max(0,al)?'lower':'line'}
      return L}};
  return L}
export const words=(k,coarse,lever)=>({gate:'FLY TO THE LANDING MARKER',line:'LINE UP WITH THE RUNWAY',throttle:coarse?'PULL THE THROTTLE DOWN':'THROTTLE DOWN   HOLD Z',lower:'GO DOWN GENTLY',hold:'HOLD   IT LANDS ITSELF',touch:'TOUCHDOWN',brake:'BRAKING',turn:'TURNING ROUND FOR TAKE-OFF',stop:coarse?'THROTTLE UP TO TAKE OFF':'HOLD SHIFT TO TAKE OFF'})[k]||'';
