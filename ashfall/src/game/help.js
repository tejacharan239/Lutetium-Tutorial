// HOW TO FLY: one short page, opened from the title and the pause screen. Styles: #how in page.css .
import {icon,page} from './kit.js';
export function createHelp(ctx,el,coarse){
  const T=coarse?[
    ['TAKE OFF','Push the lever on the edge all the way up. When the jet rolls fast, drag up with the other thumb.'],
    ['TURN','Drag anywhere on the free side of the screen: sideways turns, up climbs, down dives. Let go and it flies straight. Hold it at the rim for the tightest turn.'],
    ['FLIP','Enemy behind you? Tap FLIP. The jet pulls up and over and comes out facing the enemy. A hard push on the stick stops it.'],
    ['MISSILES AND GUN','Keep an enemy in front until it says LOCK, then tap MSL. Closer than 1 km, hold GUN.'],
    ['DOGFIGHT','Turn towards the enemy, the big arrow shows where. Put the small cross in the lead circle and hold GUN. Tap FLIP when the enemy is behind you, FLR when it says MISSILE. Do not get slow: push the lever up, BOOST after hard turns. Hold LOOK to see the enemy. Several enemies: tap the map to change target.'],
    ['FLARES','When it says MISSILE, tap FLR once. One tap stops one missile.'],
    ['RELOAD','Missiles and flares come back by themselves: a flare every 8 seconds, a missile every 20. For everything at once and a repair, fly over the runway below 120 m. The green BASE marker leads there.'],
    ['LAND','1. Near the airport, pull the lever all the way down.<br>2. Fly through the green frames towards the runway.<br>3. When it says HOLD, let go. It lands and brakes by itself.<br>4. Push the lever up to take off again.']]
  :[['TAKE OFF','Hold <kbd>SHIFT</kbd>. When the jet rolls fast, press <kbd>W</kbd>.'],
    ['TURN','<kbd>A</kbd> <kbd>D</kbd> turn, <kbd>W</kbd> <kbd>S</kbd> climb and dive. Let go and it flies straight. Keep holding for the tightest turn.'],
    ['FLIP','Enemy behind you? Press <kbd>V</kbd>. The jet pulls up and over and comes out facing the enemy. A strong push on the stick stops it.'],
    ['MISSILES AND GUN','Keep an enemy in front until it says LOCK, then press <kbd>F</kbd>. Closer than 1 km, hold <kbd>SPACE</kbd>.'],
    ['DOGFIGHT','Turn towards the enemy, the big arrow shows where. Put the small cross in the lead circle and hold <kbd>SPACE</kbd>. Press <kbd>V</kbd> when the enemy is behind you, <kbd>R</kbd> when it says MISSILE. Do not get slow: <kbd>SHIFT</kbd> after hard turns. Hold <kbd>C</kbd> to look at the enemy, <kbd>G</kbd> changes target.'],
    ['FLARES','When it says MISSILE, press <kbd>R</kbd> once. One press stops one missile.'],
    ['RELOAD','Missiles and flares come back by themselves: a flare every 8 seconds, a missile every 20. For everything at once and a repair, fly over the runway below 120 m. The green BASE marker leads there.'],
    ['LAND','1. Near the airport, hold <kbd>Z</kbd> until the throttle is at 0.<br>2. Fly through the green frames towards the runway.<br>3. When it says HOLD, let go. It lands and brakes by itself.<br>4. Hold <kbd>SHIFT</kbd> to take off again.']];
  const IC=['boost','roll','flip','gun','duel','flr','again','hangar'];
  const H={get open(){return!el.hidden},close(){el.hidden=true},back(){if(el.hidden)return false;H.close();return true},
    toggle(){if(!el.hidden)return H.close();el.innerHTML=page('hoX','HOW TO FLY',T.map(([h,t],i)=>`<div class="step">${icon(IC[i])}<h3>${h}</h3><p>${t}</p></div>`).join(''));el.hidden=false;el.querySelector('#hoX').onclick=()=>H.close()}};
  return H}
