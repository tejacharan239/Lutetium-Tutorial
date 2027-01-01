# Where the pilot comes from

`pilot.bin` is made by `bake.py` from two sources; nothing else of them is in this repository.

- **Body and boots**: MakeHuman base mesh, body shapes and "shoes04" (Data Collection AB, Joel Palmius, Jonas Hauquier), CC0 1.0. Read from the npm package `ara3d-data`.
- **Walk, run, stand**: "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." CMU allows use in products, also sold ones, but not selling the motion data itself. Read from the npm package `ara3d` (MIT), retargeted to this skeleton by `bake.py`.
- Flight suit, G-suit, vest, harness, helmet, mask and gloves: made here, by `bake.py`.

To change him: `python3 bake.py <ara3d-data>/assets <ara3d>/dist/index.js` (needs numpy), then `node build.mjs`.
