# Enemy fighters ("bandits"): the agreement between the physics side and the mission side

`src/bandit/` belongs to the physics agent. `src/game/` belongs to the mission agent. Either side may ask the other for a change by message; this file is the truth.

    import {createBandits} from '../bandit/index.js'
    R.bandits = createBandits(ctx)          // made once by rules.js; pooled, at most 4 enemies + 2 wingmen alive

    spawn({X,Z,y,heading,speed, side:'enemy'|'friend', skill:0..1, style:'rookie'|'veteran'|'ace',
           missiles, flares, gun:true, target:'player'|bandit|object|null, name}) -> b | null
    b = {side, kind:'bandit', name, skill, alive, hp, hpMax, position, velocity, quaternion, object, radius, onHit(dmg,info),
         X, Z, speed, g, state, target, targeting, smoking, missiles, flares, retreat()}   // retreat: breaks off and leaves the area
        state: 'merge'|'offensive'|'defensive'|'neutral'|'evade'|'extend'|'damaged'|'retreat'|'down'
        targeting: true while this bandit has a firing solution on the player (gun or missile)
    update(dt)      called by rules.js once per frame in play        reset()   everybody gone
    calm(on)        nobody fires (briefing, player landing or rearming near the airport, mission decided)
    shift(dx,dz)    floating origin
    warm()          builds what is slow behind the loading screen
    pool            array; alive bandits of side 'enemy' are also in ctx.physics.targets (lock, guns and missiles work as with drones)

Events (ctx.events): `banditSpawn {b}`, `banditFire {b,what:'gun'|'missile'}`, `banditHit {b,by}`, `banditFlare {b}`, `banditDown {b,by:'player'|'friend'|'ground', pos}` (once per bandit),
`banditEject {b,pos}` (parachute), `banditState {b,from,to}`.
Scoring, texts, radio, difficulty over time and who spawns where are the mission side's. Damage to the player goes through the existing events (`jetHit`) and `owner:'hostile'`.
Real units: metres, seconds, m/s. The player flies 95-250 m/s, boost 320, turns 34 deg/s at full stick (180 deg in 5.3 s), FLIP reverses in about 3.4 s. Gun range about 1000 m.

## Agreed additions (asked for by the mission side, promised by the physics side)
1. `b.target` may be written at any time. When a target dies or leaves, the bandit takes the nearest opponent by itself (an enemy: the player if nobody is nearer).
2. `b.skill` may be written at any time and takes effect at once. `missiles:0` means gun only.
3. `calm(true)`: nobody fires, everybody keeps manoeuvring. Bandits spawned head-on about 3.5 km away fly at their target and pass close by without colliding; they do not turn before the pass.
4. `retreat()`: out of the area `b.alive=false`, it leaves `physics.targets`; no `banditDown` (instead `banditGone {b}`).
5. Gun hits on the player are `jetHit {kind:'gun', owner:'hostile'}` at scale 1 here; only `rules.js` scales them down for easy opponents. Numbers at scale 1: see "Tuning" below.

## Beyond the first agreement
    lead(b,out,from?)     -> s     scene position (at b's range) the player's gun must point at to hit b: the lead reticle. Returns the flight time of a round, 0 = out of reach (1100 m) or gone.
                                   Counts the target's speed, 35 % of its present turn, drag and drop. A hard jink still spoils the shot.
    assist(muzzle,dir)    -> b|null  bends the gun direction `dir` (unit vector, changed in place) towards the lead point: up to 65 % within 1.5 degrees, fading to nothing at 4.3 degrees. Used by rules.js for bandits instead of the drones' 11 degree pull.
    event banditGone {b}           left the area after retreat()
    b.f {x,y,z,V,...}, b.m {mode,R,ata,tail,...}   body and pilot, for tests and pictures; b.friend, b.style, b.hp, b.burning
    tune, relief, model, chutes    internals, for tests
In src/physics: `physics.friends` (hostile rounds hit them), `physics.onDraw` (streaks of other modules), `fireGun(..,{owner:'friend'})`; aircraft with `glide` are moved on between frames so that rounds meet them where they are.
Roles: of several enemies whose target is the player only one attacks; the others wait 1500 m ahead and to the side, and take over when he breaks off (or after 16 s). A bandit that hits the ground within 9 s of being hit counts for the one who hit it.
Fairness: nobody stays behind the player longer than 4.5 s (rookie) to 9 s (ace); then he overshoots or peels off and holds his fire for about 8 s (rookie) to 4 s (ace). Rookies and veterans the player has not had in front for 13 to 18 s fly out and come back from the front.

## Tuning (`TUNE` in index.js), damage at scale 1
s = skill. Player's hull per gun hit .03 (jetHit .035 x .8, minimum .03). A burst ends after 3 + 13 s2 hits: rookie 3, veteran 6, ace 12.
| | rookie .1 | veteran .5 | ace .85 |
|---|---|---|---|
| hardest pull at corner speed, deg/s | 26 | 40 | 53 |
| hull points (a round does 10, 60 rounds/s) | 303 | 435 | 551 |
| missile hit | 80 % of the hull, 3 in 10 kill at once | 60 % | 48 % |
| flares that work (if thrown in time) | 38 % | 56 % | 71 % |
| fires within | 820 m, wide | 890 m | 950 m |
| sees a missile after | about 1 s, a third never throw flares | .7 s | .4 s |
| missile: shortest range, pause | 980 m, 25 s | 690 m, 19 s | 430 m, 13 s |
