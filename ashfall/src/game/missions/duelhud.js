// The HUD of a fight between fighters: target box with range, closing speed and damage, lead circle for the gun, one arrow to the enemy you are after, wingman.
// ui.js calls draw() once per frame; `shown` says whether it took over, so that the ordinary markers leave these aircraft alone.
import * as THREE from 'three';
import {clamp} from '../../core/rng.js';
const OR='#ff7a35',WARN='#ff4a2e',GOOD='#a6f0da',CREAM='#fff3dc',BLUE='#9fd4ff';
export function createDuelHud(ctx,g,txt){const R=ctx.rules,v=new THREE.Vector3(),m=new THREE.Vector3(),w=new THREE.Vector3(),n=new THREE.Vector3(),at=new THREE.Vector3(),o={x:0,y:0,front:false,X:0,Y:0,tx:0,ty:0};let W=1,H=1,ang=0,on=false,boxed=false;
  function put(p){m.copy(p).applyMatrix4(ctx.camera.matrixWorldInverse);o.front=m.z<-1;o.X=m.x;o.Y=m.y;v.copy(p).project(ctx.camera);o.x=(v.x*.5+.5)*W;o.y=(-v.y*.5+.5)*H;return o}
  const corners=(x,y,k)=>{g.beginPath();for(const a of[-1,1])for(const b of[-1,1]){g.moveTo(x+a*k,y+b*k*.45);g.lineTo(x+a*k,y+b*k);g.lineTo(x+a*k*.45,y+b*k)}g.stroke()};
  const bar=(x,y,l,f)=>{g.shadowBlur=0;g.fillStyle='#0a1016b0';g.fillRect(x-l/2-1,y-1,l+2,5);g.fillStyle=f<.35?WARN:f<.7?OR:CREAM;g.fillRect(x-l/2,y,l*f,3);g.shadowBlur=5};
  const dist=d=>d<1000?Math.round(d/10)*10+' M':(d/1000).toFixed(1)+' KM';
  function arrow(x,y,a,q,c){g.fillStyle=c;g.beginPath();g.moveTo(x+Math.cos(a)*q,y+Math.sin(a)*q);g.lineTo(x+Math.cos(a+2.45)*q,y+Math.sin(a+2.45)*q);g.lineTo(x+Math.cos(a)*q*-.25,y+Math.sin(a)*q*-.25);g.lineTo(x+Math.cos(a-2.45)*q,y+Math.sin(a-2.45)*q);g.closePath();g.fill()}
  const D={shown:()=>on,boxed:()=>on&&boxed,/** the target's writing lies over a number beside the aiming mark (last frame) */over:(x,y)=>on&&boxed&&Math.abs(o.tx-x)<78&&Math.abs(o.ty-y)<96,draw(cx,cy,u,t,w0,h0){W=w0;H=h0;boxed=false;const j=ctx.jet.state,F=R.focus;on=!!F&&!j.onGround;if(!on)return;const tall=H>W,top=H*(tall?.2:.16),bot=H*(tall?.80:.86),rx=Math.min(W*.40,300*u),ry=Math.min(H*.24,190*u),fs=Math.max(11,11.5*u);
      // the others: thin boxes, or a small arrow without words
      for(const b of R.bandits.pool){if(!b.alive||b===F)continue;const p=put(b.position),see=p.front&&p.x>14&&p.x<W-14&&p.y>top*.7&&p.y<bot,mate=b.side==='friend';g.lineWidth=1.5*u;
        if(see){if(mate){g.strokeStyle=BLUE;g.beginPath();g.moveTo(p.x-7*u,p.y-12*u);g.lineTo(p.x,p.y-6*u);g.lineTo(p.x+7*u,p.y-12*u);g.stroke();txt(b.name||'WING',p.x,p.y-16*u,10,'center',BLUE,'m')}else{g.strokeStyle=OR;corners(p.x,p.y,10*u);const d=b.position.distanceTo(j.position);if(d<4000)txt(dist(d),p.x,p.y+22*u,10,'center','#ffc9a8','m')}}
        else if(!mate){const a=p.front?Math.atan2((p.y-cy)/ry,(p.x-cx)/rx):Math.atan2(.5,p.X>0?1:-1);g.globalAlpha=.7;arrow(cx+Math.cos(a)*rx*1.08,cy+Math.sin(a)*ry*1.08,a,6*u,OR);g.globalAlpha=1}}
      // the one you are after
      const d=F.position.distanceTo(j.position),close=-n.copy(F.velocity).sub(j.velocity).dot(w.copy(F.position).sub(j.position))/Math.max(1,d),hp=clamp(F.hp/(F.hpMax||100)),lock=F===R.lock,hot=lock&&R.lockT>=1,hit=t-(R.hitT??-9)<.18,p=put(F.position),px=p.x,py=p.y,behind=R.behind?.target===F,dy=F.position.y-j.position.y;
      if(p.front&&px>16&&px<W-16&&py>top&&py<bot){boxed=true;o.tx=px;o.ty=py;const k=clamp(1500/Math.max(d,60),lock?15-3*R.lockT:12,34)*Math.max(u,.7);g.lineWidth=(hot?2.6:2)*u;g.strokeStyle=hit?'#fff':hot?WARN:OR;corners(px,py,k);bar(px,py-k-9,Math.max(34,k*2),hp);
        const under=d<1500,x=under?px:px<W-120?px+k+7:px-k-7,al=under?'center':px<W-120?'left':'right',up=under&&R.bandits.lead(F,w)>0&&put(w).y>py+k*.6,y=up?py-k-(hot?44:28):under?py+k+fs+5:py-1;txt(dist(d),x,y,fs,al,CREAM,'m');if(d<5000&&d>1500){const q=Math.round(Math.abs(close)*3.6/10)*10;if(q>=20)txt((close>0?'CLOSING ':'AWAY ')+q,x,y+fs+2,10,al,close>0?GOOD:'#ffc58a','m')} // close in it goes below: left and right belong to the lead circle and the gun cross; above when the circle is below
        if(hot)txt('LOCK',px,py-k-14,Math.max(12,12*u),'center',WARN,'m');
        // lead circle, and where the gun points at that distance: cross in the circle, fire
        if(d<1500&&!R.hold&&R.bandits.lead(F,w)>0){w.sub(j.position).normalize();n.set(0,0,-1).applyQuaternion(j.quaternion);const c=w.dot(n);if(c>.8){const ok=d<1000,aim=ok&&c>.999,r=clamp(5200/d,9,17)*Math.max(u,.8);at.copy(w).multiplyScalar(d).add(j.position);const L=put(at),lx=L.x,ly=L.y;at.copy(n).multiplyScalar(d).add(j.position);const B=put(at),bx=B.x,by=B.y;
            g.globalAlpha=ok?1:.55;g.lineWidth=(aim?3:2)*u;g.strokeStyle=aim?WARN:ok?'#ffe08a':CREAM;g.beginPath();g.arc(lx,ly,r,0,7);g.stroke();if(ok){g.beginPath();g.arc(lx,ly,r+4*u,-1.571,-1.571+6.283*clamp(1-d/1000));g.stroke()}
            g.setLineDash([3,4]);g.lineWidth=1*u;g.beginPath();g.moveTo(px,py);g.lineTo(lx,ly);g.stroke();g.setLineDash([]);g.lineWidth=2.2*u;g.strokeStyle=aim?WARN:'#fff';const q=6*Math.max(u,.8);g.beginPath();g.moveTo(bx-q,by);g.lineTo(bx+q,by);g.moveTo(bx,by-q);g.lineTo(bx,by+q);g.stroke();if(aim)txt('FIRE',lx,ly-r-9,12,'center',WARN,'m');g.globalAlpha=1}}
        ang=Math.atan2(py-cy,px-cx)}
      else{const bad=behind&&d<1800||F.targeting,c=bad?WARN:OR,h=dy>180?'ABOVE':dy<-180?'BELOW':'';let a=p.front?Math.atan2((py-cy)/ry,(px-cx)/rx):Math.atan2(.35-clamp(p.Y/Math.max(200,d),-.6,.3),p.X>0?1:-1);ang+=Math.atan2(Math.sin(a-ang),Math.cos(a-ang))*.25;a=ang; // glides round instead of jumping
        let x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;if(behind){x=cx+clamp(R.behind.side,-1,1)*Math.min(W*.3,150*u);y=cy+H*(tall?.17:.25);a=Math.PI/2-R.behind.side*.9}else if(Math.abs(y-cy)<46*u)y=cy+(y<cy?-1:1)*52*u; // clear of speed and height
        const q=(bad?17:14)*Math.max(u,.85);g.globalAlpha=bad&&t*3%1>.6?.55:1;arrow(x,y,a,q,c);g.globalAlpha=1;const s=(behind?'BEHIND ':'')+dist(d),k=y>cy?q+13:-q-(h?18:7),ax=clamp(x,62,W-62);txt(s,ax,y+k,fs,'center',bad?'#ffb3a4':CREAM,'m');if(h)txt(h,ax,y+k+12,10,'center','#ffc9a8','m');bar(ax,y+k+(h?16:4),40,hp)}}};
  return D}
