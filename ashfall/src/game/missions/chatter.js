// What is said during a fight between fighters: tower, wingman, now and then the enemy ace. Driven by the events of src/bandit and a look at the situation twice a second.
// Never more than one line every few seconds, nothing while another line is on the screen, every kind of line with its own long pause.
const T='TOWER',WING='SPARROW';
const TAUNT={hit:['LUCKY SHOT.','IS THAT ALL?'],on:['I SEE YOU, KESTREL.','TOO SLOW, KESTREL.'],hurt:['NOT BAD, KESTREL.']};
export function createChatter(ctx,R,say,busy){let next=0,look=0,was={},n=0;const J=()=>ctx.jet.state;
  const pick=a=>a[n++%a.length],live=()=>ctx.mode==='fly'&&!R.missions.decided;
  /** key: what it is about; gap: seconds until the same thing may be said again; force: also when it is soon after another line. */
  function line(key,who,text,gap=25,force=false){if(!live()||R.time<(was[key]??-1)||(!force&&(R.time<next||busy())))return false;was[key]=R.time+gap;next=R.time+6.5;say([who,text],force);return true}
  const mate=()=>R.wing?.alive?WING:T,ahead=b=>{const j=J(),dx=b.position.x-j.position.x,dz=b.position.z-j.position.z,d=Math.hypot(dx,dz)||1;return(dx*-Math.sin(j.track)+dz*-Math.cos(j.track))/d};
  const E=ctx.events,foe=b=>b&&b.side!=='friend';
  E.on('banditState',e=>{const b=e.b;if(!foe(b)||!live())return;const d=b.position.distanceTo(J().position);
    if(e.to==='offensive'&&b.target==='player'&&d<2200&&ahead(b)<0)line('six',b.ace&&n%3===2?b.name:mate(),b.ace&&n%3===2?pick(TAUNT.on):'HE IS ON YOUR SIX. TURN HARD.',28);
    else if(e.to==='damaged')line('smoke'+b.name,mate(),'HE IS SMOKING. FINISH IT.',60);
    else if(e.to==='retreat')line('run'+b.name,mate(),b.name+' IS RUNNING FOR HOME.',90,true);
    else if(e.to==='extend'&&d<2500)line('ext',mate(),'HE IS RUNNING TO GAIN SPEED. STAY WITH HIM.',50)});
  E.on('banditHit',e=>{if(!foe(e.b)||e.by!=='player'||!e.b.alive)return;if(e.b.ace&&n%2)line('hit',e.b.name,pick(TAUNT.hit),30);else line('hit',mate(),'GOOD HIT.',26)});
  E.on('banditDown',e=>{if(foe(e.b)){let left=0;for(const b of R.bandits.pool)if(b.alive&&b!==e.b&&foe(b))left++;const who=e.by==='friend'?WING:mate();line('down',who,e.by==='friend'?'SPLASH ONE. THAT WAS MINE.':e.by==='ground'?'HE FLEW INTO THE GROUND. COUNTS AS YOURS.':left?'SPLASH ONE. ONE MORE.':'SPLASH ONE!',2,true)}else line('wing',WING,'I AM HIT. GETTING OUT. SORRY, KESTREL.',30,true)});
  E.on('banditEject',e=>{if(foe(e.b))line('chute',mate(),'I SEE A PARACHUTE.',40)});
  return{reset(){was={};next=3;look=0},update(dt){if((look-=dt)>0)return;look=.5;const b=R.focus,j=J();if(!b||R.hold||j.onGround)return;const d=b.position.distanceTo(j.position),a=ahead(b);
      if(j.speed<118&&d<1700&&j.position.y>90&&R.time>12)line('slow',mate(),'YOU ARE GETTING SLOW. USE BOOST.',40);
      else if(b.speed<122&&a>.7&&d<1300)line('take',mate(),'HE IS SLOW, TAKE HIM.',50);
      else if(R.hull<.35)line('hull',mate(),'YOU ARE LOSING PARTS. STAY OUT OF THE GUNS.',70);
      else if(R.missiles===0&&a>.5&&d<2500)line('guns',mate(),'NO MISSILES. GET CLOSE AND USE THE GUN.',70)}}}
