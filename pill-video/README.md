# Pill + water — 30 s vertical 3D short

A cartoon character (glasses, swept-up hair, rolled-sleeve shirt) picks a pill off a
saucer, puts it in his mouth, lifts a glass of water, drinks, swallows and gives a
thumbs-up. 1080×1920, 30 fps, with a synthesised music bed and foley.

Everything is code: `scene.js` builds the kitchen, the character and the props in
three.js and poses them as a pure function of time (`window.seek(t)`).

- **Arms** are solved by two-bone IK to hand targets; hands have posable fingers
  (relax, pinch, grip, thumbs-up), and the pill / glass are carried by the pinch
  point and the palm grip.
- **Water** is rebuilt every frame so its surface stays level however the glass
  tilts; while drinking, the tilt is derived from the fill so the water just reaches
  the rim.
- **Face**: eyes track targets (camera, pill, glass) with lids for blinks, squints
  and a wink; the mouth is a shape regenerated each frame from open/smile amounts.
- **Shots**: five camera set-ups with slow dollies; depth of field focuses on the face.

## Render

```bash
npm install                        # three.js
python3 -m http.server 8765 &      # module scripts need http, not file://
node render.mjs http://localhost:8765/index.html out/video-silent.mp4 4
python3 soundtrack.py out/audio.wav
ffmpeg -i out/video-silent.mp4 -i out/audio.wav -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out/pill-and-water.mp4
```

`node stills.mjs <dir> 5.75 16 …` saves single frames for checking poses;
append `?dof=0` or `?pr=0.5` to the page URL for faster previews.
