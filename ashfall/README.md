# Ashfall

An open-world fighter jet game: take off from a ruined airport in the rain and fly anywhere over a burning city. The finished game is `../ashfall.html`: one offline file, open it in a browser.

    npm install                # once
    node build.mjs             # src/ -> ../ashfall.html
    node dev/play.mjs          # plays the built file: clicks, keys, pause, crash, restart
    node dev/bot.mjs 300       # autopilot flies missions for 300 s (--air skips the take-off)
    node dev/bot.mjs --duel all --seeds 5  # dogfights to the debrief, then rematches; dev/dogfight.mjs: fights by skill, simulation only
    node dev/devices.mjs           # one player on two devices, and a new version arriving in flight (src/game/sync.js)
    node dev/gates.mjs         # flies through every gate, both ways
    node dev/phone.mjs /tmp/shots  # touch controls and phone pictures
    node dev/moves.mjs flip 90 # one-tap flips from random places in the real city; `land 30`: a simulated beginner lands
    node dev/flares.mjs        # one tap of flares against one missile
    node dev/hitch.mjs         # finds slow frames
    node dev/shot.mjs --real all --at 0,3000,200,10 --w 150 --t 3 --q high --out /tmp/shots
    node src/world/selftest.mjs 60 ; node src/physics/selftest.mjs ; node src/jet/selftest.mjs

`CONTRACT.md` describes how the modules fit together: `world` (map, streets, gates), `airport`, `buildings` (facades, lighting, render pipeline), `physics` (collision, debris, weapons), `jet` (flight model, aircraft, camera), `atmos` (sky, weather, light rays), `smoke` (simulated smoke, fire, explosions). `src/game` holds the rules, HUD, sound and input.

Flip (V, or FLIP): `src/jet/flip.js` plans the whole path, checks it against ground and buildings, then flies exactly that. Stores reload by themselves (`RELOAD` in `src/game/rules.js`), all at once below 120 m over the runway. Landing: prompts in `src/game/landing.js`, assistance in `flight.js` (phase `land`, approach paths `LAND`).
