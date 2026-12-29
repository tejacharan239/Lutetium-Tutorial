# Ashfall

Fly a fighter jet down the avenues of a burning city. The finished game is `../ashfall.html`: one offline file, open it in a browser.

    npm install                # once
    node build.mjs             # src/ -> ../ashfall.html
    node dev/play.mjs          # plays the built file: clicks, keys, pause, crash, restart
    node dev/bot.mjs 15 0      # autopilot flies 15 km from course distance 0
    node dev/shot.mjs --real all --s 3000 --t 4 --q high --out /tmp/shots
    node src/world/selftest.mjs 60 ; node src/physics/selftest.mjs ; node src/jet/selftest.mjs

`CONTRACT.md` describes how the modules fit together: `world` (route, streets, obstacles), `buildings` (facades, lighting, render pipeline), `physics` (collision, debris, weapons), `jet` (flight model, aircraft, camera), `atmos` (sky, smoke, fire). `src/game` holds the rules, HUD, sound and input.
