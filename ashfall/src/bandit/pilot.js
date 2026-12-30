// The pilot of a bandit: looks at the geometry (angle off, aspect, range, closure, energy), picks a manoeuvre, steers it. Pure logic on numbers.
// b.f is the body (flight.js), b.m the pilot's mind, b.c the controls handed to stepBody.
import {HALF} from '../core/map.js';
import {solve} from './aim.js';
const {sin,cos,atan2,sqrt,abs,min,max,exp,sign,acos,PI}=Math;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t;
export const makeMind=()=>({mode:'neutral',t:0,age:0,think:0,side:1,h0:0,ph:0, tx:0,ty:0,tz:0,tvx:0,tvy:0,tvz:0,tax:0,tay:0,taz:0,tV:150,seen:null,blind:0,
  R:1e9,ata:0,tail:0,close:0,rx:0,ry:0,rz:-1, // geometry to the target: range, angle off my nose, tail (1 = behind it, -1 = it points at me), closure, unit line of sight
  thr:null,thT:0,thD:0,thC:0,hurt:0,fear:0, merged:0,camp:0,stuck:0,far:1450,cool:0,passes:0, need:-1,floor:0,sideW:0,guardT:0, mis:null,misT:0, aimT:0,err:9,ex:1,low:0,lowT:0,lowH:0,lowD:0,vert:false});
const lead={x:0,y:0,z:0,t:0};
export const setMode=(m,mode,t)=>{if(m.mode!==mode)m.age=0;m.mode=mode;m.t=t;m.ph=0},set=setMode;
export const STATE={merge:'merge',turn:'neutral',pursuit:'offensive',yoyoHi:'offensive',yoyoLo:'offensive',breakT:'defensive',jink:'defensive',jinx:'defensive',barrel:'defensive',scissors:'defensive',splitS:'defensive',notch:'defensive',evade:'evade',extend:'extend',away:'extend',peel:'extend',over:'extend',show:'neutral',support:'neutral',immel:'neutral',retreat:'retreat',patrol:'neutral',neutral:'neutral'};

/** What the pilot sees of the target: position at once, its manoeuvre late, and now and then nothing at all. T {position,velocity}. */
export function sense(b,T,dt){const m=b.m,f=b.f,s=b.skill;if(!T){m.seen=null;m.R=1e9;return}
  const p=T.position,v=T.velocity;if(m.seen!==T){m.seen=T;m.tvx=v.x;m.tvy=v.y;m.tvz=v.z;m.tax=m.tay=m.taz=0;m.blind=0;m.merged=0;m.tx=p.x;m.ty=p.y;m.tz=p.z}
  if(m.blind>0){m.blind-=dt;m.tx+=m.tvx*dt;m.ty+=m.tvy*dt;m.tz+=m.tvz*dt;if(m.blind<=0)m.think=0}
  else{m.tx=p.x;m.ty=p.y;m.tz=p.z;const k=1-exp(-dt/lerp(.5,.12,s)),ox=m.tvx,oy=m.tvy,oz=m.tvz;m.tvx+=(v.x-ox)*k;m.tvy+=(v.y-oy)*k;m.tvz+=(v.z-oz)*k;if(dt>0){const i=1/dt,q=1-exp(-dt/lerp(.7,.25,s));m.tax+=((m.tvx-ox)*i-m.tax)*q;m.tay+=((m.tvy-oy)*i-m.tay)*q;m.taz+=((m.tvz-oz)*i-m.taz)*q}}
  const x=m.tx-f.x,y=m.ty-f.y,z=m.tz-f.z,R=m.R=sqrt(x*x+y*y+z*z)||1;m.rx=x/R;m.ry=y/R;m.rz=z/R;const tv=m.tV=sqrt(m.tvx**2+m.tvy**2+m.tvz**2)||1;
  m.ata=acos(clamp(f.fx*m.rx+f.fy*m.ry+f.fz*m.rz,-1,1));m.tail=(m.tvx*m.rx+m.tvy*m.ry+m.tvz*m.rz)/tv;m.close=(f.vx-m.tvx)*m.rx+(f.vy-m.tvy)*m.ry+(f.vz-m.tvz)*m.rz}

/** The next few seconds against the relief map: the steepest slope that must be flown (m.need), the ground below (m.floor), and which side is lower. */
export function guard(b,W){const m=b.m,f=b.f,X=W.ax(f.x),Z=W.az(f.z),vh=sqrt(f.vx*f.vx+f.vz*f.vz)+1,ax=clamp(f.ux*f.n,-70,70),az=clamp(f.uz*f.n,-70,70),mar=48;let need=-9,fl=W.top(X,Z);
  for(let t=.25;t<4.4;t+=.27){const q=.5*min(t,2)*t,y=W.top(X+f.vx*t+ax*q,Z+f.vz*t+az*q);if(t<3&&y>fl)fl=y;const k=(y+mar-f.y)/(vh*max(.35,t-.35));if(k>need)need=k}
  m.need=need;m.floor=fl;m.sideW=0;
  if(need>.62){let bl=9,bs=0;const h=atan2(-f.vx,-f.vz);for(let i=0;i<4;i++){const o=(i&1?-1:1)*(i<2?.6:1.15);let w=-9;const sx=-sin(h+o),sz=-cos(h+o);for(let r=120;r<760;r+=50){const y=W.top(X+sx*r,Z+sz*r),k=(y+mar-f.y)/(r-40);if(k>w)w=k}w+=abs(o)*.25;if(w<bl){bl=w;bs=o}}if(bl<need-.1)m.sideW=bs}}

/** Down between the buildings: the longest free street ahead. */
function streets(b,W){const m=b.m,f=b.f,h=atan2(-f.vx,-f.vz);let best=-1e9,bo=0,bd=0;for(let i=0;i<7;i++){const o=(i&1?-1:1)*((i+1)>>1)*.3,d=W.free(f.x,f.y,f.z,-sin(h+o),clamp(f.fy,-.2,.35),-cos(h+o),460,11),k=d-abs(o)*110;if(k>best){best=k;bo=o;bd=d}}m.lowH=h+bo;m.lowD=bd}

function defend(b,W){const m=b.m,f=b.f,s=b.skill,r=W.rnd,h=f.y-m.floor,p=m.thr.position,d=m.thD,u=r();
  m.side=(p.x-f.x)*-f.fz+(p.z-f.z)*f.fx>0?1:-1;
  if(s<.35){if(u<.55){set(m,'jink',3+r()*3);m.h0=atan2(-f.fx,-f.fz)}else set(m,'breakT',2+r()*1.6);return}
  if(d<900&&m.mode!=='jinx'&&W.aimed(b)&&u<.3+.35*s){set(m,'jinx',1+r());m.low=0;return} // his nose is on me: spoil the shot first
  if(d<430&&m.thC>18&&u<.55){set(m,'barrel',2.7);m.h0=atan2(-f.fx,-f.fz);return}
  if(d<380&&s>.5&&u<.8){set(m,'scissors',4+r()*2);return}
  if(s>.7&&m.floor>35&&h<330&&m.lowT<=0&&u<.45){set(m,'notch',7);m.lowT=25;m.low=0;m.lowD=1e3;return}
  if(h>1000&&u<.3){set(m,'splitS',6);m.h0=atan2(-f.fx,-f.fz);return}
  if(d>850&&f.V>185&&u<.5){set(m,'extend',5);return}
  set(m,'breakT',2.2+r()*2.2)}

/** The choice of what to do next. b.role: 'fight' | 'wait' (a wingman is on the target) */
function decide(b,W){const m=b.m,f=b.f,s=b.skill,r=W.rnd,P=b.P,plr=m.seen&&m.seen===W.player;
  if(b.leaving){set(m,'retreat',9);return}
  if(m.mis&&m.misT<=0){if(m.mode!=='evade'){set(m,'evade',4);const q=m.mis.velocity;m.side=q.x*-f.fz+q.z*f.fx>0?1:-1}return}
  const def=STATE[m.mode]==='defensive',danger=m.thr&&(m.thT>lerp(1.5,.3,s)||m.hurt>0&&m.thT>.35);
  if(danger&&(!def||m.t<=0)){defend(b,W);return}
  if(m.t>0&&!(def&&!m.thr&&m.age>1.6))return;
  if(!m.seen){set(m,'patrol',2);return}
  const h=f.y-m.floor;
  if(m.fear>r()&&m.R<900){set(m,'extend',4+r()*3);return}
  if(m.tail<-.55&&m.ata<.8&&m.R>420&&!m.merged){m.stuck=0;set(m,'merge',12);m.side=r()<.5?-1:1;return}
  if(m.R>2300){set(m,'pursuit',.8);return}
  if(plr&&b.role==='wait'){set(m,'support',1.2);return}
  if(plr&&m.cool>0){if(m.mode!=='show')m.side=(f.x-m.tx)*-m.tvz+(f.z-m.tz)*m.tvx>0?1:-1;set(m,'show',1);return}
  if(m.merged>0&&m.R<900&&m.ata>1){m.merged=0; // just passed: one circle when slow, two when fast
    const st=m.tvx*m.taz-m.tvz*m.tax,yaw=st>0?1:-1,two=f.V>P.vc*1.12;m.side=abs(st)<900?(m.rx*-f.fz+m.rz*f.fx>0?1:-1):(two?yaw:-yaw);
    if(f.V>205&&h>120&&f.y<900&&r()<.25+.25*s){set(m,'immel',6);m.h0=atan2(-f.fx,-f.fz);return}
    set(m,'turn',2.6+r());return}
  if(m.stuck>lerp(6.5,11,s)){m.stuck=0;const u=r();m.merged=0;
    if(plr&&u<.62-.5*s){m.cool=5+r()*3;m.side=(f.x-m.tx)*-m.tvz+(f.z-m.tz)*m.tvx>0?1:-1;set(m,'show',2);return}
    if(s>.4&&u>.75&&f.V>150&&h>150&&f.y<850){set(m,'immel',6);m.h0=atan2(-m.rx,-m.rz)+PI;return}
    set(m,'away',lerp(6.5,5,s));return}
  if(s>.3&&m.tail>.1&&m.close>62&&m.R<850&&m.ata>.3){set(m,'yoyoHi',1.5);return}
  if(s>.3&&m.ata>.6&&abs(m.close)<25&&m.R>480&&h>260&&r()<.5){set(m,'yoyoLo',1.6);return}
  if(m.R<350&&m.tail>.5&&m.close>45&&r()<.4+.4*(1-s)){set(m,'over',7);return}
  set(m,'pursuit',.45)}

/** Fills b.c. Call after sense(). W: {rnd,time,player,top,ground,ax,az,free,ceiling} */
export function steer(b,W,dt){const m=b.m,f=b.f,c=b.c,s=b.skill,P=b.P;m.t-=dt;m.age+=dt;m.cool=max(0,m.cool-dt);m.hurt=max(0,m.hurt-dt);m.lowT-=dt;m.misT-=dt;
  if((m.guardT-=dt)<=0){m.guardT=.11;const n0=m.need,f0=m.floor;W.relief.start();guard(b,W);if(W.relief.short){m.guardT=0;m.need=max(n0,m.need);m.floor=max(f0,m.floor)}} // squares still missing: again next frame
  const plr=m.seen&&m.seen===W.player;
  // sitting behind the player too long: every pilot loses patience, the good ones later
  if(plr){if(m.tail>.45&&m.R<1050&&m.ata<.8)m.camp+=dt;else m.camp=max(0,m.camp-dt*.5);
    // nobody enjoys an enemy he never sees: after a while the easier ones go out to where the player can turn on them, and come back from the front (an ace never)
    if(m.mode!=='show'&&m.mode!=='over'&&W.hidden(b))b.unseen+=dt;else b.unseen=max(0,b.unseen-dt*5);if(b.unseen>(s>.7?120:lerp(12,24,s))&&STATE[m.mode]!=='evade'){b.unseen=0;m.cool=max(m.cool,lerp(11,9,s));m.far=1900;set(m,'away',13)}
    if(m.camp>lerp(4,9.5,s))endPass(b,W)}
  // going round and round and nobody gets anywhere: change something
  if(STATE[m.mode]==='offensive'&&m.ata>.35&&m.R<1500)m.stuck+=dt;else if(m.ata<.2)m.stuck=max(0,m.stuck-dt*2);
  if((m.think-=dt)<=0){m.think=lerp(.42,.14,s)*(.7+.6*W.rnd());decide(b,W);
    if(m.seen&&m.blind<=0&&s<.75&&m.R>350&&m.ata>1.9&&W.rnd()<.10*(1-s)*(1-s)+.004)m.blind=1.2+2.2*W.rnd()}
  let x=m.rx,y=m.ry,z=m.rz,pull=1,thr=1,ab=0,br=0,spin=0;const dist=m.R,tv=m.tV,h=f.y-m.floor;
  const fh=sqrt(f.fx*f.fx+f.fz*f.fz)||1,hrx=-f.fz/fh,hrz=f.fx/fh; // level right, whatever the bank
// in a defensive turn: let him come past when he is fast and close (0), ease off when fast (1), else full power (2)
  const ease=s>.4&&m.thr&&m.thD<650&&m.thC>25&&f.V>P.vc*.86?0:f.V>P.vc*1.25?1:2;
  switch(m.mode){
    case'merge':{ // aim past its side, never at it
      const k=min(1,900/max(200,dist)),ox=-m.rz*m.side,oz=m.rx*m.side,o=115*k;x=m.rx*dist+ox*o;z=m.rz*dist+oz*o;y=m.ry*dist+28*k;pull=.6;ab=f.V<200?1:0;
      if(!W.calm&&s>.3&&b.gun&&dist<1300&&dist>430&&m.ata<.5){solve(lead,f.x,f.y,f.z,f.vx,f.vy,f.vz,m.tx,m.ty,m.tz,m.tvx,m.tvy,m.tvz,m.tax,m.tay,m.taz,.3+.6*s);x=lead.x;y=lead.y;z=lead.z;pull=1}else if(dist<430)pull=1; // a burst on the way in, then clear
      if(m.close>0&&f.V>P.vc*1.25&&dist<900&&s>.4){ab=0;thr=.1;br=1} // the turn begins with the right speed
      if(m.close<0||m.ata>1.35){m.merged=1;m.t=0;m.think=min(m.think,lerp(.5,.1,s))}else if(m.t<1&&dist>700)m.t=1;break}
    case'turn':{x=hrx*m.side;z=hrz*m.side;const l=sqrt(x*x+z*z)||1;x/=l;z/=l;y=f.V>P.vc*1.25?.4:f.V<P.vc*.85?-.35:0;pull=lerp(.85,1,s);if(f.V>P.vc*1.12){thr=.2;br=s>.3?1:0}else ab=1;if(m.ata<.7||m.age>2.4&&m.rx*x+m.rz*z<-.3)m.t=0;break}
    case'pursuit':{
      if(dist<1250&&m.ata<lerp(.6,1.5,s)){const t=lead;solve(t,f.x,f.y,f.z,f.vx,f.vy,f.vz,m.tx,m.ty,m.tz,m.tvx,m.tvy,m.tvz,m.tax,m.tay,m.taz,.3+.6*s);x=t.x;y=t.y;z=t.z;
        if(m.tail>.2&&dist<420&&m.close>40){const q=.8;x=m.rx-m.tvx*q/dist;y=m.ry-m.tvy*q/dist+.12;z=m.rz-m.tvz*q/dist}} // lag: slide to the outside instead of flying past
      else{const q=clamp(dist/500,.4,2.2)*(m.tail>0?1:.4);x=m.rx+m.tvx*q/dist;y=m.ry+m.tvy*q/dist;z=m.rz+m.tvz*q/dist}
      if(m.ata>1.2)y+=f.V>P.vc*1.3?.3:f.V<P.vc*.9?-.3:0;
      const want=dist>2000?240:s>.4&&m.ata<1.1&&m.tail>.2&&dist<420?tv-16:m.ata>.8?P.vc*1.03:m.tail>.2?tv+clamp((dist-380)*.14,-25,85):P.vc*1.2;if(f.V<want-14)ab=1;else if(f.V>want+12){thr=.2;br=f.V>want+28?1:0}pull=m.ata>1?.95:1;break}
    case'yoyoHi':{const q=.55;x=m.rx-m.tvx/tv*q;z=m.rz-m.tvz/tv*q;y=m.ry+.62;thr=.6;break}
    case'yoyoLo':{x=m.rx+m.tvx/dist*1.4;z=m.rz+m.tvz/dist*1.4;y=m.ry-.42;ab=1;break}
    case'breakT':{x=hrx*m.side;z=hrz*m.side;y=f.V<P.vc*.9?-.4:h>250?-.15:.05;pull=lerp(.72,1,s);if(ease===0){thr=.15;br=1}else if(ease===1)thr=.4;else ab=1;break}
    case'jink':{m.ph+=dt;const q=m.h0+m.side*(sin(m.ph*.95)*.85);x=-sin(q);z=-cos(q);y=.10*sin(m.ph*.6);pull=.55;break}
    case'jinx':{if((m.low-=dt)<=0){m.low=lerp(1.1,.55,s)*(.7+.6*W.rnd());const a=W.rnd()*2*PI,k=h<200?abs(sin(a)):sin(a)*.8;m.ex=cos(a)>0?1:-1;m.lowD=k}x=f.fx*.25+hrx*m.ex;z=f.fz*.25+hrz*m.ex;y=m.lowD;if(ease===0){thr=.15;br=1}else if(ease===1)thr=.4;else ab=1;break}
    case'barrel':{m.ph+=dt*2.45;const q=.62;x=-sin(m.h0);z=-cos(m.h0);const rx=-z,rz=x,A=cos(m.ph)*q,B=sin(m.ph)*q*m.side;x+=rx*B;z+=rz*B;y=A*.9;thr=.1;br=.7;pull=.85;break}
    case'scissors':{const p=(m.thr||m.seen)?.position;if(p){const lx=(p.x-f.x)*hrx+(p.z-f.z)*hrz;if(abs(lx)>25)m.side=lx>0?1:-1}x=f.fx*.55+hrx*m.side;z=f.fz*.55+hrz*m.side;y=.12;thr=.35;br=f.V>125?1:0;pull=.9;break}
    case'splitS':{if(f.fy>-.72&&m.ph===0){x=-sin(m.h0)*.1;z=-cos(m.h0)*.1;y=-1}else{m.ph=1;x=sin(m.h0);z=cos(m.h0);y=0;if(f.fx*x+f.fz*z>.8)m.t=0}thr=.5;break}
    case'immel':{if(f.fy<.8&&m.ph===0){x=f.fx*.12;z=f.fz*.12;y=1}else{m.ph=1;x=sin(m.h0);z=cos(m.h0);y=.05;if(f.fx*x+f.fz*z>.75)m.t=0}ab=1;if(f.V<92||h>1100)m.t=0;break}
    case'notch':{if((m.low-=dt)<=0){m.low=.12;streets(b,W)}const g=W.ground(W.ax(f.x),W.az(f.z));x=-sin(m.lowH);z=-cos(m.lowH);y=clamp((g+78-f.y)/130,-.35,.4);thr=.9;if(m.lowD<f.V*1.5){y=.6;if(m.age>1)m.t=0}break}
    case'evade':{const q=m.mis;if(!q||!q.on){m.mis=null;m.t=0;break}const v=q.velocity,l=sqrt(v.x*v.x+v.z*v.z)||1;x=v.z/l;z=-v.x/l;if((x*hrx+z*hrz)*m.side<0){x=-x;z=-z}y=h>300?-.35:.1;pull=lerp(.7,1,s);ab=q.position.distanceToSquared(b.position)>640000?1:0;break}
    case'extend':{const a=m.thr||m.seen;if(a){x=f.x-a.position.x;z=f.z-a.position.z;const l=sqrt(x*x+z*z)||1;x=x/l*.7+f.fx*.6;z=z/l*.7+f.fz*.6}else{x=f.fx;z=f.fz}y=h>260?-.12:0;ab=1;if(dist>1500)m.t=0;pull=.8;break}
    case'away':{ // out of the circle to where there is room, then back head-on
      x=f.x-m.tx;z=f.z-m.tz;const l=sqrt(x*x+z*z)||1;x=x/l*.8+f.fx*.5;z=z/l*.8+f.fz*.5;y=h>300?-.1:.04;ab=1;pull=.8;if(dist>m.far||m.far>1500&&dist>900&&m.tail<-.85){m.t=0;m.far=1450}break}
    case'peel':{const a=m.h0-m.side*.9;x=-sin(a);z=-cos(a);y=.18;ab=1;pull=.8;if(dist>1150)m.t=0;break}
    case'over':{ // flies past, over the canopy and out in front
      const q=1/tv;x=m.rx*dist+m.tvx*q*950+hrx*m.side*60;y=m.ry*dist+48;z=m.rz*dist+m.tvz*q*950+hrz*m.side*60;ab=1;pull=.7;if(m.tail<-.6&&dist>260)m.t=0;break}
    case'show':case'support':{ // ahead of the player and to one side, crossing now and then: where it can be seen
      const wait=m.mode==='support',q=1/max(60,sqrt(m.tvx**2+m.tvz**2)),fx=m.tvx*q,fz=m.tvz*q,a=m.side*(wait?.75:.32*sin(W.time*.5+b.id*2)+.12),D=wait?1500:820,ca=cos(a),sa=sin(a);
      x=m.rx*dist+(fx*ca-fz*sa)*D+m.tvx*1.2;z=m.rz*dist+(fz*ca+fx*sa)*D+m.tvz*1.2;y=m.ry*dist+(wait?170+b.id*35:35+60*sin(W.time*.7+b.id));const l=sqrt(x*x+z*z),ahead=-(m.rx*fx+m.rz*fz)*dist,want=ahead<D*.5?245:tv*1.03+clamp((l-250)*.05,-35,30);
      if(f.V<want-10)ab=want>230||f.V<want-30?1:0;else if(f.V>want+15){thr=.2;br=.6}pull=.8;break}
    case'retreat':{x=f.x-(m.seen?m.tx:0);z=f.z-(m.seen?m.tz:0);const l=sqrt(x*x+z*z)||1;x/=l;z/=l;y=.03;ab=1;pull=.7;break}
    default:{const X=W.ax(f.x)-b.hx,Z=W.az(f.z)-b.hz,a=atan2(Z,X)+.6;x=cos(a)*700-X;z=sin(a)*700-Z;const l=sqrt(x*x+z*z)||1;x/=l;z/=l;y=clamp((b.hy-f.y)/400,-.2,.2);thr=f.V>165?.4:1;pull=.6}}
  let l=sqrt(x*x+y*y+z*z)||1;x/=l;y/=l;z/=l;
  // ---- keep out of trouble, in rising order of urgency
  if(plr&&m.mode!=='retreat'&&m.mode!=='merge'&&dist>2300){const k=min(1,(dist-2300)/500);x+=(m.rx-x)*k;z+=(m.rz-z)*k;y*=1-k}
  if(dist<170&&m.close>0&&m.mode!=='merge'){const k=(170-dist)/170*1.4;y+=(f.y>=m.ty-5?1:-1)*k;x-=m.rx*k*.6;z-=m.rz*k*.6}
  if(b.nearD<110){const k=(110-b.nearD)/110*.9;x-=b.nx*k;y-=b.ny*k;z-=b.nz*k} // a comrade
  if(f.V<108&&m.mode!=='immel'){y=min(y,-.1-(108-f.V)*.012);ab=1;br=0;pull=min(pull,.7)}
  // keeps his speed: no more than the engine can feed, unless the nose is about to come on
  if(f.V<P.vc*1.02&&!m.vert&&!(s>.4&&f.V>P.vc*.76&&(m.err<lerp(.3,1.35,s)||m.mode==='evade'))){const q=sqrt(max(1,(P.ab-P.cd*f.V*f.V)/P.k))*f.V/max(20,f.avail);pull=min(pull,max(.35,q*1.03+max(0,f.V/P.vc-.86)*2.2))}
  const vert=m.mode==='splitS'||m.mode==='immel';l=sqrt(x*x+z*z)||1;if(!vert&&abs(y)>.85*l)y=sign(y)*.85*l;
  const X=W.ax(f.x),Z=W.az(f.z),edge=max(abs(X),abs(Z))-HALF+900;if(edge>0&&m.mode!=='retreat'){const k=min(1,edge/400),q=sqrt(X*X+Z*Z)||1;x+=(-X/q*1.2-x)*k;z+=(-Z/q*1.2-z)*k}
  const top=W.ceiling-70;if(f.y>top-260)y=min(y,(top-f.y)/320*l);
  // ---- the ground
  b.saved=false;if(m.mode!=='notch'||m.lowD<f.V*1.5){l=sqrt(x*x+z*z)||1e-3;
    if(y/l<m.need){ // the slope asked for would meet something
      if(m.sideW){const hh=atan2(-f.vx,-f.vz)+m.sideW;x=-sin(hh);z=-cos(hh);l=1}
      if(l<.2){x=f.fx;z=f.fz;l=sqrt(x*x+z*z)||1}
      y=min(m.need,1.2)*l;pull=1;if(m.need>0)b.saved=true;if(m.need>.25){ab=f.V<200?1:0;br=0;spin=0}}
    const gam=-f.fy;if(gam>.05){const R=f.V*f.V/max(15,f.avail*.72),loss=R*(1-sqrt(max(0,1-gam*gam)))+f.V*gam*(.45+acos(clamp(f.uy,-1,1))/P.p);if(h<loss+42){l=sqrt(f.fx*f.fx+f.fz*f.fz);if(l<.15){x=f.ux;z=f.uz}else{x=f.fx;z=f.fz}l=sqrt(x*x+z*z)||1;y=.9*l;pull=1;spin=0;b.saved=true;if(f.V>P.vc*1.15){ab=0;thr=.3;br=1}}}}
  l=sqrt(x*x+y*y+z*z)||1;c.dx=x/l;c.dy=y/l;c.dz=z/l;c.pull=pull;c.thr=thr;c.ab=ab;c.brake=br;c.spin=spin;m.vert=vert}

/** The firing pass is over: overshoot or peel away, and leave the player alone for a while. */
export function endPass(b,W){const m=b.m,s=b.skill,f=b.f;m.camp=0;m.passes++;m.cool=lerp(8,2.8,s)*(.8+.5*W.rnd());m.side=(f.x-m.tx)*-m.tvz+(f.z-m.tz)*m.tvx>0?1:-1;
  if(m.R<420&&W.rnd()<.75-.35*s)set(m,'over',9);else{set(m,'peel',4);m.h0=atan2(-m.tvx,-m.tvz)}m.think=1}
