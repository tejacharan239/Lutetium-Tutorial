// A 30-second vertical 3D short: a cartoon guy picks up a pill, then a glass of
// water, and swallows. Every frame is a pure function of time (window.seek(t)), so
// the render pipeline can scrub frames in any order and in parallel.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const W = 1080, H = 1920, TOTAL = 30;
window.TOTAL = TOTAL; window.READY = false;
const Q = new URLSearchParams(location.search);

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(+(Q.get('pr') || 1));
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('gl').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#efe3cf');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;
const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 40);

// ------------------------------------------------------------------ helpers
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const io = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // cubic in-out
const sm = u => u * u * (3 - 2 * u);
const out = u => 1 - Math.pow(1 - u, 3);
const lin = u => u;
const lerpV = (a, b, u) => Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * u) : a + (b - a) * u;
// [[time, value, easeIntoNext], ...]
function track(kf, t) {
  if (t <= kf[0][0]) return kf[0][1];
  for (let i = 0; i < kf.length - 1; i++) {
    const [t0, v0, e] = kf[i], [t1, v1] = kf[i + 1];
    if (t <= t1) return lerpV(v0, v1, (e || io)((t - t0) / (t1 - t0)));
  }
  return kf[kf.length - 1][1];
}
const bump = (t, c, w) => { const u = (t - c) / w; return Math.abs(u) >= 1 ? 0 : .5 + .5 * Math.cos(Math.PI * u); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const M = (color, roughness = .6, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
function mesh(geo, mat, parent, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scl !== undefined) typeof scl === 'number' ? m.scale.setScalar(scl) : m.scale.set(...scl);
  if (parent) parent.add(m);
  return m;
}
const group = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); if (parent) parent.add(g); return g; };
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const sphere = (r = 1, a = 32, b = 24) => new THREE.SphereGeometry(r, a, b);
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 16);
const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, r);
const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);

// ------------------------------------------------------------------ lights
const hemi = new THREE.HemisphereLight('#fff1e0', '#9a7452', .42); scene.add(hemi);
const key = new THREE.DirectionalLight('#ffe9cf', 3.1);
key.position.set(1.7, 3.3, 2.7); key.target.position.set(0, 1, 0.1);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.5, bottom: -1.3, near: .5, far: 9 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
scene.add(key, key.target);
const fill = new THREE.DirectionalLight('#d6e2ff', .45); fill.position.set(-2.2, 1.6, 2.2); scene.add(fill);
const rim = new THREE.DirectionalLight('#fff0d8', 2.2); rim.position.set(-1.2, 2.6, -2.6); scene.add(rim);
const rim2 = new THREE.DirectionalLight('#ffe2c4', .9); rim2.position.set(1.8, 2.2, -2.0); scene.add(rim2);

// ------------------------------------------------------------------ kitchen set
const C = 0.93;                                   // island counter-top height
const R1 = rng(7);
const woodTex = (base, w = 1024, h = 1024, planks = 8, seed = 3) => canvasTex(w, h, (g) => {
  const r = rng(seed);
  const ph = h / planks;
  for (let i = 0; i < planks; i++) {
    const l = (r() - .5) * 14;
    g.fillStyle = `hsl(${28 + r() * 6}, ${42 + r() * 10}%, ${base + l}%)`;
    g.fillRect(0, i * ph, w, ph);
    for (let k = 0; k < 26; k++) {                 // grain
      g.strokeStyle = `rgba(80,45,20,${.04 + r() * .07})`; g.lineWidth = 1 + r() * 2;
      g.beginPath(); const y0 = i * ph + r() * ph;
      g.moveTo(0, y0);
      for (let x = 0; x <= w; x += 64) g.lineTo(x, y0 + Math.sin(x / 90 + k) * 3 + (r() - .5) * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(60,35,15,.35)'; g.fillRect(0, i * ph, w, 2);
    const cut = r() * w; g.fillRect(cut, i * ph, 2, ph);
  }
});
// floor
const floorT = woodTex(52, 1024, 1024, 10, 11); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(3, 3);
const floor = mesh(new THREE.PlaneGeometry(10, 10), M('#ffffff', .62, { map: floorT }), scene, [0, 0, 0], [-Math.PI / 2, 0, 0]);
floor.receiveShadow = true;
// back wall + side wall
const wallM = M('#f1e2cc', .95);
mesh(new THREE.PlaneGeometry(10, 4), wallM, scene, [0, 2, -1.75]);
mesh(new THREE.PlaneGeometry(6, 4), M('#ead8be', .95), scene, [-2.4, 2, 1], [0, Math.PI / 2, 0]);
mesh(new THREE.PlaneGeometry(6, 4), M('#ead8be', .95), scene, [2.6, 2, 1], [0, -Math.PI / 2, 0]);
// subway-tile backsplash
const tileT = canvasTex(1024, 512, (g, w, h) => {
  const r = rng(5); g.fillStyle = '#c9d3cc'; g.fillRect(0, 0, w, h);
  const tw = 128, th = 64;
  for (let row = 0; row < h / th; row++) for (let c = -1; c < w / tw + 1; c++) {
    const x = c * tw + (row % 2) * tw / 2, y = row * th;
    const l = 92 + r() * 4;
    const grd = g.createLinearGradient(0, y, 0, y + th);
    grd.addColorStop(0, `hsl(150, 22%, ${l}%)`); grd.addColorStop(1, `hsl(150, 18%, ${l - 5}%)`);
    g.fillStyle = grd; g.beginPath(); g.roundRect(x + 3, y + 3, tw - 6, th - 6, 8); g.fill();
  }
}, [3, 1.2]);
mesh(new THREE.PlaneGeometry(4.6, .62), M('#ffffff', .25, { map: tileT }), scene, [0, C + .31 + .02, -1.745]);
// back base cabinets + worktop
const cabM = M('#e9e2d4', .55), cabD = M('#ddd4c3', .55), brass = M('#c8a467', .3, { metalness: .9 });
const backCab = group(scene, [0, 0, -1.45]);
mesh(new THREE.BoxGeometry(4.6, .86, .58), cabM, backCab, [0, .43, 0]);
for (let i = -3; i <= 3; i++) {
  mesh(rbox(.6, .7, .03, .01), cabD, backCab, [i * .64, .45, .3]);
  mesh(sphere(.016, 16, 12), brass, backCab, [i * .64 + .22, .72, .32]);
}
const topT = woodTex(66, 1024, 256, 4, 21);
mesh(rbox(4.7, .05, .64, .012), M('#ffffff', .45, { map: topT }), backCab, [0, .885, 0.02]);
// upper cabinets (sage) either side of a window
const sage = M('#9fb69b', .6), sageD = M('#93aa8f', .6);
for (const [x0, x1] of [[-2.3, -1.0], [0.55, 2.3]]) {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  mesh(new THREE.BoxGeometry(w, .72, .34), sage, scene, [cx, 2.02, -1.57]);
  const n = Math.round(w / .5);
  for (let i = 0; i < n; i++) {
    const dx = x0 + (i + .5) * w / n;
    mesh(rbox(w / n - .05, .64, .025, .008), sageD, scene, [dx, 2.02, -1.395]);
    mesh(sphere(.014, 16, 12), brass, scene, [dx + (i % 2 ? -1 : 1) * (w / n / 2 - .07), 1.76, -1.38]);
  }
}
// window with a bright garden view
const skyT = canvasTex(512, 640, (g, w, h) => {
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#9fcdf0'); grd.addColorStop(.55, '#d9ecf5'); grd.addColorStop(1, '#fff3dc');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.filter = 'blur(14px)';
  const r = rng(9);
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(r() * w, 60 + r() * 200, 60 + r() * 60, 22 + r() * 14, 0, 0, 7); g.fill(); }
  for (let i = 0; i < 18; i++) { g.fillStyle = `hsl(${95 + r() * 30}, ${35 + r() * 15}%, ${48 + r() * 14}%)`;
    g.beginPath(); g.arc(r() * w, h * .72 + r() * h * .3, 50 + r() * 70, 0, 7); g.fill(); }
});
const winX = -0.22, winW = 1.3, winY = 1.95, winH = .95;
const sky = mesh(new THREE.PlaneGeometry(winW, winH), new THREE.MeshBasicMaterial({ map: skyT }), scene, [winX, winY, -1.74]);
sky.material.color.setScalar(1.25);
const frameW = M('#fbf7ee', .4);
for (const [x, y, w, h] of [[winX, winY + winH / 2, winW + .08, .07], [winX, winY - winH / 2, winW + .08, .07],
  [winX - winW / 2, winY, .07, winH], [winX + winW / 2, winY, .07, winH], [winX, winY, .04, winH], [winX, winY, winW, .04]])
  mesh(new THREE.BoxGeometry(w, h, .06), frameW, scene, [x, y, -1.71]);
mesh(rbox(winW + .2, .04, .14, .01), frameW, scene, [winX, winY - winH / 2 - .04, -1.66]);
// plants
function plant(parent, pos, s = 1, seed = 1) {
  const g = group(parent, pos); g.scale.setScalar(s);
  mesh(lathe([[0, 0], [.07, 0], [.085, .13], [.095, .14], [0.08, .14], [0, .13]]), M('#c9714a', .8), g);
  mesh(new THREE.CylinderGeometry(.078, .078, .01, 24), M('#4a3322', 1), g, [0, .128, 0]);
  const r = rng(seed); const leafM = [M('#4f8a4b', .55), M('#62a05a', .55), M('#3f7a40', .55)];
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28, tilt = .3 + r() * .9, len = .12 + r() * .1;
    const stem = group(g, [0, .13, 0]); stem.rotation.set(0, a, tilt);
    mesh(sphere(1, 16, 10), leafM[i % 3], stem, [0, len, 0], [0, 0, 0], [.035, .06, .012]);
  }
  return g;
}
plant(scene, [winX + .45, winY - winH / 2 - .02, -1.65], 1.1, 3);
plant(scene, [1.15, .91, -1.45], 1.5, 8);
// kettle + jars on the back worktop
const steel = M('#d9dde2', .18, { metalness: .9 });
const kettle = group(scene, [-1.15, .91, -1.45]);
mesh(lathe([[0, 0], [.1, 0], [.115, .06], [.11, .16], [.07, .21], [.02, .22], [0, .22]]), M('#e7735a', .35), kettle);
mesh(new THREE.TorusGeometry(.07, .012, 12, 32, Math.PI), M('#2d2d2d', .5), kettle, [0, .23, 0]);
mesh(sphere(.02), M('#2d2d2d', .5), kettle, [0, .225, 0]);
for (let i = 0; i < 3; i++) {
  const j = group(scene, [-.75 + i * .16, .91, -1.55]);
  mesh(new THREE.CylinderGeometry(.055, .055, .13 + i * .03, 24), M(['#f4ead6', '#e8d2a8', '#d8c3a0'][i], .4), j, [0, (.13 + i * .03) / 2, 0]);
  mesh(new THREE.CylinderGeometry(.058, .058, .03, 24), M('#a88a63', .5), j, [0, .14 + i * .03, 0]);
}
// pendant lamps
for (const x of [-.45, .55]) {
  const g = group(scene, [x, 0, .55]);
  mesh(new THREE.CylinderGeometry(.005, .005, 1.2, 8), M('#222', .6), g, [0, 2.85, 0]);
  mesh(lathe([[.02, .14], [.05, .13], [.17, .0], [.165, -.005], [.045, .12], [.018, .13]], 48), M('#2f5d5a', .45, { side: THREE.DoubleSide }), g, [0, 2.1, 0]);
  const bulb = mesh(sphere(.045), new THREE.MeshBasicMaterial({ color: '#fff1cf' }), g, [0, 2.12, 0]);
  bulb.material.color.setScalar(2.2);
}
// the island in front of the character
const island = group(scene, [0, 0, .55]);
const islandM = M('#2f5d5a', .55), islandD = M('#2a5350', .55);
mesh(new THREE.BoxGeometry(1.8, C - .05, .66), islandM, island, [0, (C - .05) / 2, 0]);
for (let i = -1; i <= 1; i++) {
  mesh(rbox(.55, .72, .03, .012), islandD, island, [i * .59, .44, .335]);
  mesh(rbox(.18, .02, .02, .008), brass, island, [i * .59, .74, .355]);
}
mesh(new THREE.BoxGeometry(1.84, .06, .7), M('#26302f', .6), island, [0, .03, 0]);
const islandTopT = woodTex(64, 1024, 512, 6, 31);
mesh(rbox(1.92, .055, .78, .015), M('#ffffff', .42, { map: islandTopT }), island, [0, C - .0275, 0]);
// fruit bowl + cutting board for life
const bowl = group(scene, [.62, C, .62]);
mesh(lathe([[0, 0], [.06, 0], [.12, .05], [.135, .075], [.128, .078], [.11, .05], [.05, .012], [0, .012]]), M('#f6f1e7', .3), bowl);
for (const [x, z, c] of [[-.04, .02, '#f2a63a'], [.045, -.02, '#f4c843'], [0, -.05, '#f2a63a'], [.02, .05, '#e9573f']])
  mesh(sphere(.042), M(c, .45), bowl, [x, .07, z]);
mesh(rbox(.32, .02, .2, .008), M('#d6a873', .5), scene, [-.55, C + .01, .72], [0, .2, 0]);

// ------------------------------------------------------------------ props
// glass tumbler (origin at its base centre)
const GL = { rIn: .0336, bIn: .011, top: .128, gripY: .058 };
const glass = group(scene);
const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .03, metalness: 0, transmission: 1,
  thickness: .006, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.6 });
{
  const p = [[0, 0], [.03, 0], [.0335, .0015], [.0345, .005]];
  for (let i = 0; i <= 8; i++) { const y = .005 + (.122 - .005) * i / 8; p.push([.0345 + .0045 * (y / .128), y]); }
  p.push([.0392, .1265], [.0386, .1282], [.0374, .1282], [.0368, .1265]);
  for (let i = 8; i >= 0; i--) { const y = GL.bIn + .003 + (.122 - GL.bIn - .003) * i / 8; p.push([.0315 + .0045 * (y / .128), y]); }
  p.push([.029, GL.bIn], [0, GL.bIn]);
  mesh(lathe(p, 64), glassMat, glass);
}
// water inside: rebuilt each frame so its surface stays level however the glass tilts
const WN = 64;
const waterGeo = new THREE.BufferGeometry();
const wPos = new Float32Array((1 + WN + 2 * WN + 1 + WN) * 3), wNor = new Float32Array(wPos.length);
waterGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
waterGeo.setAttribute('normal', new THREE.BufferAttribute(wNor, 3));
{
  const idx = []; const bc = 0, br = 1, sd = 1 + WN, tc = 1 + 3 * WN, tr = tc + 1;
  for (let i = 0; i < WN; i++) { const j = (i + 1) % WN;
    idx.push(bc, br + i, br + j);
    idx.push(sd + 2 * i, sd + 2 * j, sd + 2 * i + 1, sd + 2 * j, sd + 2 * j + 1, sd + 2 * i + 1);
    idx.push(tc, tr + j, tr + i);
  }
  waterGeo.setIndex(idx);
}
const waterMat = new THREE.MeshStandardMaterial({ color: '#86cfee', roughness: .06, metalness: 0, emissive: '#3a90b8', emissiveIntensity: .22, envMapIntensity: 1.3 });
const water = mesh(waterGeo, waterMat, glass);
water.frustumCulled = false;
const _n = new THREE.Vector3(), _qi = new THREE.Quaternion();
function updateWater(fill) {
  glass.updateMatrixWorld(true);
  _qi.copy(glass.getWorldQuaternion(new THREE.Quaternion())).invert();
  _n.set(0, 1, 0).applyQuaternion(_qi);              // world-up in glass space
  const sc = GL.bIn + fill * (GL.top - .004 - GL.bIn);
  const rad = y => .0312 + .0045 * (y / .128) - .0006;
  let k = 0; const P = (x, y, z, nx, ny, nz) => { wPos[k] = x; wPos[k + 1] = y; wPos[k + 2] = z; wNor[k] = nx; wNor[k + 1] = ny; wNor[k + 2] = nz; k += 3; };
  const surf = [];
  for (let i = 0; i < WN; i++) {
    const a = i / WN * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), r0 = rad(sc);
    let y = sc - (_n.x * r0 * c + _n.z * r0 * s) / Math.max(_n.y, .05);
    y = clamp(y, GL.bIn + .0005, GL.top - .0015);
    surf.push([c, s, y]);
  }
  P(0, GL.bIn + .0004, 0, 0, -1, 0);
  for (let i = 0; i < WN; i++) { const [c, s] = surf[i], r = rad(GL.bIn); P(r * c, GL.bIn + .0004, r * s, 0, -1, 0); }
  for (let i = 0; i < WN; i++) { const [c, s, y] = surf[i];
    P(rad(GL.bIn) * c, GL.bIn + .0004, rad(GL.bIn) * s, c, 0, s); P(rad(y) * c, y, rad(y) * s, c, 0, s); }
  P(0, sc, 0, _n.x, _n.y, _n.z);
  for (let i = 0; i < WN; i++) { const [c, s, y] = surf[i]; P(rad(y) * c, y, rad(y) * s, _n.x, _n.y, _n.z); }
  waterGeo.attributes.position.needsUpdate = true; waterGeo.attributes.normal.needsUpdate = true;
}
// saucer, pill, pill bottle
const DISH = V(-.11, C, .36);
const dish = group(scene, DISH.toArray());
mesh(lathe([[0, 0], [.035, 0], [.04, .003], [.058, .011], [.062, .013], [.06, .0145], [.04, .0075], [0, .0065]], 48), M('#fbfaf6', .22), dish);
mesh(new THREE.TorusGeometry(.059, .0016, 8, 48), M('#5b86b0', .3), dish, [0, .0135, 0], [Math.PI / 2, 0, 0]);
const PILL_R = .0078, PILL_L = .016;
const pill = group(scene);
{
  const half = [[0, 0]]; half.push([PILL_R, 0], [PILL_R, PILL_L / 2]);
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; half.push([PILL_R * Math.cos(a), PILL_L / 2 + PILL_R * Math.sin(a)]); }
  mesh(lathe(half, 32), M('#f7f5ef', .32), pill);
  mesh(lathe(half, 32), M('#e8653a', .3), pill, [0, 0, 0], [Math.PI, 0, 0]);
}
const PILL_ON_DISH = V(DISH.x, C + .0066 + PILL_R, DISH.z);
const Q_PILL_DISH = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, .5, Math.PI / 2));
const bottle = group(scene, [-.3, C, .43]);
{
  const amber = new THREE.MeshPhysicalMaterial({ color: '#c46a1c', roughness: .2, transmission: .35, thickness: .02, ior: 1.5 });
  mesh(new THREE.CylinderGeometry(.027, .027, .075, 40), amber, bottle, [0, .0375, 0]);
  const lab = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f5d5a'; g.fillRect(0, 0, w, 26);
    g.fillStyle = '#23302f'; g.font = 'bold 54px Inter, sans-serif'; g.fillText('Rx', 22, 96);
    g.font = '500 24px Inter, sans-serif'; g.fillText('Take 1 with water', 110, 82); g.fillText('daily', 110, 116);
  });
  mesh(new THREE.CylinderGeometry(.0275, .0275, .04, 40, 1, true, -1.2, 2.4), M('#ffffff', .6, { map: lab }), bottle, [0, .036, 0]);
  mesh(new THREE.CylinderGeometry(.0295, .0295, .022, 40), M('#f4f2ec', .45), bottle, [0, .086, 0]);
  for (let i = 0; i < 24; i++) mesh(new THREE.BoxGeometry(.003, .02, .003), M('#e4e1da', .5), bottle,
    [Math.cos(i / 24 * 6.283) * .0298, .086, Math.sin(i / 24 * 6.283) * .0298], [0, -i / 24 * 6.283, 0]);
}

// ------------------------------------------------------------------ the character
const skin = new THREE.MeshPhysicalMaterial({ color: '#f3c09c', roughness: .5, sheen: .7, sheenRoughness: .5, sheenColor: new THREE.Color('#ffae92') });
const shirt = M('#9ea7d8', .86), shirtL = M('#aab2e0', .86);
const jeans = M('#4a5b7d', .9), belt = M('#7a4a2a', .5), buckle = M('#d6c08f', .28, { metalness: .85 });
const shoe = M('#8a5830', .45), hair = M('#6c3c20', .5), hairD = M('#5c321b', .55);
const brow = M('#4b2d1b', .7), eyeW = M('#fbfbfb', .22), iris = M('#5d3b1f', .3), pupil = M('#120b07', .25);
const glintM = new THREE.MeshBasicMaterial({ color: '#ffffff' });
const frameM = M('#2a2320', .32);
const lensM = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .04, transparent: true, opacity: .1, depthWrite: false, envMapIntensity: 2 });
const mouthM = M('#5a1d24', .6), teethM = M('#fffaf2', .3), tongueM = M('#d8676d', .5), lashM = M('#2a1a12', .6);

const char = group(scene);
const hips = group(char, [0, .88, 0]);
mesh(lathe([[0, -.17], [.13, -.17], [.15, -.1], [.152, 0], [0, 0]]), jeans, hips, null, null, [1, 1, .72]);
mesh(new THREE.CylinderGeometry(.155, .153, .045, 48), belt, hips, [0, .005, 0], null, [1, 1, .72]);
mesh(rbox(.052, .038, .012, .004), buckle, hips, [0, .005, .113]);
for (const s of [-1, 1]) {
  mesh(capsule(.064, .66), jeans, hips, [s * .078, -.5, 0]);
  mesh(rbox(.11, .075, .22, .03), shoe, hips, [s * .082, -.845, .04]);
}
const chest = group(hips, [0, 0, 0]);
const torsoProf = [[0, 0], [.15, 0], [.154, .06], [.162, .2], [.172, .33], [.175, .39], [.165, .43], [.13, .46], [.07, .475], [0, .48]];
mesh(lathe(torsoProf, 64), shirt, chest, null, null, [1.0, 1, .7]);
const torsoR = y => { for (let i = 0; i < torsoProf.length - 1; i++) { const [r0, y0] = torsoProf[i], [r1, y1] = torsoProf[i + 1]; if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 0; };
const frontZ = y => torsoR(y) * .7;
mesh(new THREE.BoxGeometry(.016, .36, .006), shirtL, chest, [0, .23, frontZ(.23) + .001]);
for (const y of [.08, .17, .26, .35]) mesh(new THREE.CylinderGeometry(.0065, .0065, .004, 16), M('#efe8db', .4), chest, [0, y, frontZ(y) + .005], [Math.PI / 2, 0, 0]);
mesh(rbox(.07, .075, .01, .004), shirtL, chest, [.078, .315, frontZ(.315) - .004], [0, .32, 0]);
mesh(rbox(.074, .022, .012, .004), shirt, chest, [.078, .35, frontZ(.35) - .001], [0, .32, 0]);
// collar
mesh(new THREE.TorusGeometry(.066, .016, 12, 40), shirtL, chest, [0, .462, .004], [Math.PI / 2 - .25, 0, 0], [1, .9, 1]);
for (const s of [-1, 1]) mesh(rbox(.06, .05, .008, .004), shirtL, chest, [s * .035, .445, .085], [-.5, s * .35, s * .75]);
const SHOULDER = [V(-.172, .418, -.005), V(.172, .418, -.005)];        // right (-X), left (+X)
for (const p of SHOULDER) mesh(sphere(.053), shirt, chest, p.toArray());
const neck = group(chest, [0, .455, 0]);
mesh(new THREE.CylinderGeometry(.05, .054, .13, 32), skin, neck, [0, .05, 0]);
const adam = mesh(sphere(.016), skin, neck, [0, .05, .04], null, [.6, .8, .5]);
const head = group(neck, [0, .1, 0]);
const headC = group(head, [0, .158, .016]); headC.scale.setScalar(1.17);           // head centre: every face feature hangs from here
const HR = .163;
mesh(sphere(HR, 64, 48), skin, headC, null, null, [1, 1.02, .97]);
const LOW = V(0, -.045, .022), LOWR = .138;
mesh(sphere(LOWR, 64, 48), skin, headC, LOW.toArray(), null, [1.04, 1, 1]);
const dirOn = (yaw, pitch) => V(Math.sin(yaw * D2R) * Math.cos(pitch * D2R), Math.sin(pitch * D2R), Math.cos(yaw * D2R) * Math.cos(pitch * D2R));
function surfT(d) {                                   // distance from head centre to the skin along d
  const tA = HR * (d.z > 0 ? .975 : 1);
  const b = d.dot(LOW), c = LOW.lengthSq() - LOWR * LOWR, disc = b * b - c;
  return Math.max(tA, disc > 0 ? b + Math.sqrt(disc) : 0);
}
const onSkin = (yaw, pitch, off = 0) => { const d = dirOn(yaw, pitch); return d.multiplyScalar(surfT(d) + off); };
// ears, nose, cheeks
for (const s of [-1, 1]) {
  mesh(sphere(1, 24, 16), skin, headC, [s * .157, -.012, -.012], [0, s * .35, 0], [.022, .042, .032]);
  mesh(sphere(1, 16, 12), M('#e3a487', .6), headC, [s * .168, -.012, -.006], [0, s * .35, 0], [.008, .026, .018]);
}
mesh(sphere(1, 24, 16), skin, headC, onSkin(0, -9, -.004).toArray(), null, [.024, .021, .022]);
const blushT = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,120,110,.55)'); r.addColorStop(1, 'rgba(255,120,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
for (const s of [-1, 1]) {
  const p = onSkin(s * 37, -18, .0035), b = mesh(new THREE.CircleGeometry(.03, 24), new THREE.MeshBasicMaterial({ map: blushT, transparent: true, depthWrite: false, opacity: .55 }), headC, p.toArray());
  b.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), p.clone().normalize()));
}
// eyes
const RE = .034;
const eyes = [];
for (const s of [-1, 1]) {
  const ctr = dirOn(s * 21, 7).multiplyScalar(HR * .975 - .012);
  const sock = group(headC, ctr.toArray()); sock.rotation.y = s * .1;
  const ball = group(sock);
  mesh(sphere(RE, 40, 28), eyeW, ball);
  const ir = mesh(new THREE.SphereGeometry(RE * 1.004, 40, 12, 0, Math.PI * 2, 0, .6), iris, ball); ir.rotation.x = Math.PI / 2;
  const pu = mesh(new THREE.SphereGeometry(RE * 1.008, 32, 8, 0, Math.PI * 2, 0, .3), pupil, ball); pu.rotation.x = Math.PI / 2;
  mesh(sphere(.0058, 12, 10), glintM, ball, [.009, .011, RE * .96]);
  mesh(sphere(.0028, 10, 8), glintM, ball, [-.008, -.008, RE * .99]);
  const lid = group(sock);
  mesh(new THREE.SphereGeometry(RE * 1.08, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), skin, lid);
  mesh(new THREE.TorusGeometry(RE * 1.08, .0032, 8, 32, Math.PI), lashM, lid, null, [Math.PI / 2, 0, 0]);
  const low = group(sock);                         // lower lid, fixed
  mesh(new THREE.SphereGeometry(RE * 1.06, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), skin, low);
  low.rotation.x = -2.25;
  eyes.push({ s, sock, ball, lid });
}
// brows
const brows = [];
for (const s of [-1, 1]) {
  const b = group(headC);
  mesh(capsule(.0058, .04), brow, b, null, [0, 0, Math.PI / 2], [1, 1, .6]);
  brows.push({ s, b });
}
// glasses
const glasses = group(headC);
{
  const shape = new THREE.Shape(), w = .084, h = .064, r = .022;
  shape.moveTo(-w / 2 + r, -h / 2); shape.lineTo(w / 2 - r, -h / 2); shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r); shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); shape.lineTo(-w / 2, -h / 2 + r); shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const ring = new THREE.CatmullRomCurve3(shape.getSpacedPoints(64).map(p => V(p.x, p.y, 0)), true);
  const eyeY = Math.sin(7 * D2R) * (HR * .975 - .012) + .003;
  const zf = .188;
  for (const s of [-1, 1]) {
    const lg = group(glasses, [s * .064, eyeY, zf]); lg.rotation.y = s * .14;
    mesh(new THREE.TubeGeometry(ring, 96, .0045, 10, true), frameM, lg);
    mesh(new THREE.ShapeGeometry(shape), lensM, lg).renderOrder = 3;
    const temple = new THREE.CatmullRomCurve3([V(s * .104, eyeY + .012, zf - .014), V(s * .148, eyeY + .01, .07), V(s * .157, eyeY + .006, 0), V(s * .152, eyeY - .012, -.05)]);
    mesh(new THREE.TubeGeometry(temple, 32, .0035, 8, false), frameM, glasses);
  }
  const bridge = new THREE.CatmullRomCurve3([V(-.023, eyeY + .012, zf + .004), V(0, eyeY + .019, zf + .012), V(.023, eyeY + .012, zf + .004)]);
  mesh(new THREE.TubeGeometry(bridge, 16, .004, 8, false), frameM, glasses);
}
// hair: a cap tilted back plus swept-up tufts forming the quiff
{
  const cap = mesh(new THREE.SphereGeometry(HR * 1.045, 64, 32, 0, Math.PI * 2, 0, Math.PI * .5), hair, headC, [0, .004, -.006]);
  cap.rotation.x = -.42; cap.scale.set(1.02, 1, 1);
  const back = mesh(new THREE.SphereGeometry(HR * 1.04, 64, 32, 0, Math.PI * 2, 0, Math.PI * .56), hair, headC, [0, -.004, -.012]);
  back.rotation.x = -1.05;
  for (const s of [-1, 1]) mesh(rbox(.016, .05, .03, .007), hairD, headC, [s * .153, .02, .028], [0, s * .2, 0]);
  const tuftGeo = (L, rmax, bend) => {
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(rmax * Math.pow(Math.sin(Math.PI * Math.pow(t, .6)), .8) * (1 - .3 * t) + 1e-4, t * L)); }
    const g = new THREE.LatheGeometry(pts, 20); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / L; p.setZ(i, p.getZ(i) - bend * t * t); }
    g.computeVertexNormals(); return g;
  };
  const r = rng(4);
  // [yaw, pitch, length, radius, lean back, sweep to his left, curl]: a swept-up quiff
  const tufts = [
    [-28, 40, .085, .05, .9, .2, .02], [-12, 42, .1, .056, .8, .28, .025], [6, 42, .105, .058, .78, .36, .025],
    [22, 40, .095, .052, .85, .48, .02], [36, 33, .07, .042, .9, .7, .015], [-40, 32, .065, .04, 1.0, .05, .015],
    [-20, 56, .09, .052, 1.4, .25, .015], [0, 57, .095, .055, 1.35, .35, .015], [20, 54, .085, .05, 1.35, .5, .015],
    [-10, 72, .08, .052, 2.2, .3, .01], [12, 70, .08, .05, 2.2, .45, .01],
  ];
  for (const [yaw, pitch, L, rad, lean, sw, bend] of tufts) {
    const base = dirOn(yaw, pitch).multiplyScalar(HR * .92);
    const g = tuftGeo(L, rad, -bend); g.scale(1.25, 1, .72);
    const t = mesh(g, r() > .45 ? hair : hairD, headC, base.toArray());
    const dir = V(sw * .7 + base.x * 2.2, 1, -lean).normalize();
    t.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
  }
}
// mouth: a painted shape rebuilt each frame on the skin
const mouthG = group(headC);
let mouthMeshes = [];
const MOUTH_PITCH = -31;
function mouthPoint(u, v, off) {
  const R = surfT(dirOn(0, MOUTH_PITCH));
  return onSkin(u / R / D2R, MOUTH_PITCH + v / R / D2R, off);
}
function wrapShape(pts, mat, off) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const q = mouthPoint(p.getX(i), p.getY(i), off); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); mouthG.add(m); mouthMeshes.push(m); return m;
}
function buildMouth(open, smile) {
  for (const m of mouthMeshes) { m.geometry.dispose(); mouthG.remove(m); } mouthMeshes = [];
  const w = .046 * (1 + .12 * smile) * (1 - .22 * open * (1 - smile * .5));
  const N = 28, up = [], lo = [];
  for (let i = 0; i <= N; i++) {
    const x = -1 + 2 * i / N, xx = x * x, e = 1 - xx;
    const yu = smile * .014 * xx + .0025 * e + open * .006 * e;
    const yl = smile * .014 * xx - (.0035 + smile * .004 + open * .046) * Math.pow(e, .75);
    up.push([x * w, yu]); lo.push([x * w, Math.min(yl, yu - .0012 * e)]);
  }
  wrapShape(up.concat(lo.slice().reverse()), mouthM, .0012);
  const gap = i => up[i][1] - lo[i][1];
  if (open > .08) {
    const T = [], B = [];
    for (let i = 3; i <= N - 3; i++) { const th = Math.min(.009, gap(i) * .32); T.push([up[i][0], up[i][1] - .0004]); B.push([up[i][0], up[i][1] - th]); }
    wrapShape(T.concat(B.reverse()), teethM, .0021);
    const T2 = [], B2 = [];
    for (let i = 6; i <= N - 6; i++) { const x = (i - N / 2) / (N / 2 - 6), th = Math.min(.014, gap(i) * .42) * Math.sqrt(Math.max(0, 1 - x * x)); B2.push([lo[i][0], lo[i][1] + .0004]); T2.push([lo[i][0], lo[i][1] + th]); }
    wrapShape(B2.concat(T2.reverse()), tongueM, .0021);
  }
}
const MOUTH_LOCAL = mouthPoint(0, -.004, .0);

// arms (live in world space, solved by two-bone IK each frame)
const UA = .27, FA = .25;
const arms = [-1, 1].map(s => {
  const g = group(scene);
  return {
    s, upper: mesh(capsule(.05, UA - .02), shirt, g), elbow: mesh(sphere(.05), shirt, g),
    cuff: mesh(new THREE.TorusGeometry(.043, .016, 12, 32), shirtL, g), fore: mesh(capsule(.036, FA - .03), skin, g),
    wrist: mesh(sphere(.034), skin, g),
    band: s > 0 ? mesh(new THREE.TorusGeometry(.036, .006, 8, 32), M('#c2433a', .5), g) : null,
  };
});
// hands
function makeHand(side) {
  const root = group(scene);
  mesh(sphere(1, 24, 16), skin, root, [0, -.048, 0], null, [.039, .05, .02]);
  const xs = [.025, .009, -.007, -.022], lens = [[.03, .024], [.033, .026], [.031, .024], [.024, .019]];
  const fingers = xs.map((x, i) => {
    const k = group(root, [side * x, -.088, .002]); const [l1, l2] = lens[i], r = .0098 - i * .0006;
    mesh(capsule(r, l1), skin, k, [0, -l1 / 2, 0]);
    const j = group(k, [0, -l1, 0]); mesh(capsule(r * .96, l2), skin, j, [0, -l2 / 2, 0]);
    const tip = group(j, [0, -l2 - r * .7, .002]);
    return { k, j, tip };
  });
  const tb = group(root, [side * .029, -.03, .012]);
  mesh(capsule(.0118, .026), skin, tb, [0, -.013, 0]);
  const tj = group(tb, [0, -.028, 0]); mesh(capsule(.0108, .02), skin, tj, [0, -.01, 0]);
  const ttip = group(tj, [0, -.028, 0]);
  return { root, fingers, tb, tj, ttip, side };
}
const hands = [makeHand(-1), makeHand(1)];         // [right, left]
function poseHand(h, p) {
  h.fingers.forEach((f, i) => {
    const c = p.curl[i];
    f.k.rotation.set(-c * 1.15, 0, h.side * (i - 1.5) * .05 * (1 - c));
    f.j.rotation.set(-c * 1.35, 0, 0);
  });
  h.tb.rotation.set(-.25 - p.tCurl * .7, 0, h.side * (.45 + p.tOut * 1.15));
  h.tj.rotation.set(-p.tCurl * .8, 0, 0);
}
const _m4 = new THREE.Matrix4();
function handQ(f, n) {
  const y = f.clone().normalize().negate();
  const z = n.clone().sub(y.clone().multiplyScalar(n.dot(y))).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(_m4.makeBasis(x, y, z));
}
function contactLocal(h, kind) {                    // contact point in hand space for the current pose
  if (kind === 'palm') return V(0, -.05, .02);
  if (kind === 'wrist') return V(0, 0, 0);
  if (kind === 'grip') return V(0, -.056, .056);
  h.root.position.set(0, 0, 0); h.root.quaternion.identity(); h.root.updateMatrixWorld(true);
  const a = h.fingers[0].tip.getWorldPosition(V(0, 0, 0)), b = h.ttip.getWorldPosition(V(0, 0, 0));
  return a.add(b).multiplyScalar(.5);
}
const POSE = {
  relax: { curl: [.18, .22, .26, .3], tOut: .35, tCurl: .1 },
  open: { curl: [.08, .08, .1, .12], tOut: .75, tCurl: 0 },
  pinchOpen: { curl: [.3, .55, .7, .8], tOut: .55, tCurl: .15 },
  pinch: { curl: [.55, .95, 1.05, 1.1], tOut: .3, tCurl: .55 },
  grip: { curl: [.72, .78, .82, .86], tOut: .22, tCurl: 1.1 },
  thumb: { curl: [1.25, 1.3, 1.3, 1.3], tOut: 1.05, tCurl: 0 },
};
const lerpPose = (a, b, u) => ({ curl: a.curl.map((x, i) => x + (b.curl[i] - x) * u), tOut: a.tOut + (b.tOut - a.tOut) * u, tCurl: a.tCurl + (b.tCurl - a.tCurl) * u });

// ------------------------------------------------------------------ choreography
// shot list: [t0, t1, camFrom, camTo, lookFrom, lookTo, fov]
const SHOTS = [
  [0, 4.0, [.62, 1.42, 3.05], [.48, 1.40, 2.62], [0, 1.24, .22], [-.03, 1.26, .25], 30],
  [4.0, 10.3, [-.98, 1.46, 1.78], [-.86, 1.5, 1.6], [-.03, 1.3, .25], [-.02, 1.42, .22], 32],
  [10.3, 13.9, [.98, 1.4, 1.78], [.86, 1.45, 1.6], [.08, 1.3, .25], [.05, 1.42, .22], 32],
  [13.9, 19.9, [-.92, 1.66, 1.5], [-.8, 1.64, 1.36], [.0, 1.6, .07], [.0, 1.59, .07], 30],
  [19.9, 30.01, [.26, 1.40, 2.4], [.12, 1.40, 1.98], [0, 1.27, .25], [0, 1.3, .25], 30],
];
function setCamera(t) {
  const s = SHOTS.find(x => t < x[1]) || SHOTS[SHOTS.length - 1];
  const u = sm(clamp((t - s[0]) / (s[1] - s[0]), 0, 1));
  camera.position.fromArray(lerpV(s[2], s[3], u));
  camera.fov = s[6]; camera.updateProjectionMatrix();
  camera.lookAt(...lerpV(s[4], s[5], u));
}
const T = { grab: 5.75, release: 9.25, hide: 9.45 };
const BODY = {
  chestPitch: [[0, 2], [4.0, 2], [5.3, 12], [6.6, 3], [10.4, 3], [11.4, 10], [12.6, 2], [13.9, -3], [17.8, -6], [18.8, 0], [19.8, 1], [20.4, 8], [21.4, 1], [30, 1]],
  chestYaw: [[0, 0], [4.0, 0], [5.0, -7], [7, -3], [10.3, -2], [11.2, 7], [13, 3], [19.8, 2], [20.4, 6], [21.6, 0], [22.2, 0], [22.8, -6], [30, -4]],
  headPitch: [[0, 3], [2.9, 3], [3.6, 22], [5.6, 27], [6.6, 6], [7.8, 4], [8.5, -7], [9.5, -4], [10.1, 3], [10.7, 18], [12.4, 9], [13.1, 3], [13.9, -10], [17.8, -22], [18.6, -2], [19.0, -8], [19.7, -6], [20.3, 15], [21.2, 2], [22, 2], [30, 2]],
  headYaw: [[0, 0], [3.0, 0], [3.6, -9], [5.4, -7], [6.6, -3], [9.0, 0], [10.2, 0], [10.8, 11], [12.4, 4], [13.9, 0], [19.6, 0], [20.3, 8], [21.3, 0], [22.6, 2], [30, 2]],
  headRoll: [[0, 5], [2.6, 3], [3.6, 0], [18.8, 0], [19.4, -5], [20.2, 0], [22.3, 0], [23.0, 7], [30, 4]],
  open: [[0, 0], [8.3, 0], [8.85, .78], [9.55, .78], [9.95, 0], [13.55, 0], [13.95, .22], [17.9, .22], [18.35, 0], [18.85, .58], [19.7, .58], [20.3, .04], [22.2, .04], [22.8, .16], [30, .16]],
  smile: [[0, .85], [3.4, .65], [5.2, .4], [6.6, .7], [8.3, .45], [9.9, .05], [10.5, .5], [13.6, .45], [13.95, 0], [18.1, 0], [18.9, .9], [21.6, .9], [22.4, 1], [30, 1]],
  brows: [[0, .1], [4.6, .1], [5.4, .35], [6.7, .9], [7.9, .3], [8.8, .7], [10.2, .2], [13, .2], [14.5, .45], [17.8, .35], [18.9, 1], [20.2, .35], [22.4, .9], [24, .45], [30, .45]],
  squint: [[0, 0], [14.3, 0], [14.75, .92], [17.75, .92], [18.25, 0], [18.85, .5], [19.8, .5], [20.25, 0], [22.4, 0], [22.8, .08], [30, .08]],
};
const BLINKS = [1.35, 4.05, 7.05, 10.45, 12.9, 21.25, 25.4, 28.3];
const GULPS = [15.2, 16.5, 17.65, 21.6];
// gaze target keys: [t, name]
const GAZE = [[0, 'cam'], [3.1, 'cam'], [3.55, 'pill'], [9.15, 'pill'], [9.7, 'cam'], [10.25, 'cam'], [10.7, 'glass'], [13.6, 'glass'], [18.6, 'cam'], [19.9, 'cam'], [20.3, 'glass'], [21.1, 'glass'], [21.6, 'cam'], [30, 'cam']];
const FILL = [[0, .82], [14.25, .82], [17.8, .35], [30, .35]];

// state shared by resolvers during one frame
const S = { t: 0, mouth: V(0, 0, 0), face: V(0, 0, 1) };
const glassRest = () => ({ p: V(.17, C, .36), q: new THREE.Quaternion() });
const glassUp = (dy = 0) => ({ p: V(.17, C + dy, .36), q: new THREE.Quaternion() });
const glassLift = () => ({ p: V(.13, 1.17, .34), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08, -.2, 0)) });
function glassDrink() {
  const f = track(FILL, S.t), sc = GL.bIn + f * (GL.top - .004 - GL.bIn);
  const a = Math.atan((GL.top - .003 - sc) / .036) - .03;
  const d = V(S.face.x, 0, S.face.z).normalize();
  const yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(d.x, d.z));
  const axis = new THREE.Vector3().crossVectors(d, V(0, 1, 0)).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(axis, a).multiply(yaw);
  const lip = V(0, GL.top, -.039).applyQuaternion(q);
  const target = S.mouth.clone().add(d.clone().multiplyScalar(.006)).add(V(0, -.008, 0));
  return { p: target.sub(lip), q };
}
const GLASS = [[0, glassRest], [11.85, glassRest], [12.95, glassLift], [13.9, glassDrink], [17.9, glassDrink], [18.75, glassLift], [20.15, () => glassUp(.025)], [20.55, glassRest], [30, glassRest]];
// hands: a key resolves to {at, q, pose, kind}
const Rq = (f, n) => handQ(V(...f), V(...n));
const R_REST = () => ({ at: V(-.17, C + .003, .3), q: Rq([.15, -.05, 1], [0, -1, 0]), pose: POSE.relax, kind: 'palm' });
const L_REST = () => ({ at: V(.17, C + .003, .3), q: Rq([-.15, -.05, 1], [0, -1, 0]), pose: POSE.relax, kind: 'palm' });
const R_DOWN = [.15, -.62, .78], R_DOWN_N = [0, -.78, -.62];
const R_HOVER = () => ({ at: PILL_ON_DISH.clone().add(V(-.01, .06, -.02)), q: Rq(R_DOWN, R_DOWN_N), pose: POSE.pinchOpen, kind: 'pinch' });
const R_GRAB0 = () => ({ at: PILL_ON_DISH.clone(), q: Rq(R_DOWN, R_DOWN_N), pose: POSE.pinchOpen, kind: 'pinch' });
const R_GRAB = () => ({ at: PILL_ON_DISH.clone(), q: Rq(R_DOWN, R_DOWN_N), pose: POSE.pinch, kind: 'pinch' });
const R_LIFT = () => ({ at: V(-.075, 1.44, .3), q: Rq([.3, .9, -.1], [.15, 0, -1]), pose: POSE.pinch, kind: 'pinch' });
const R_INSP = () => ({ at: V(-.065, 1.455, .29), q: Rq([.1, .95, -.2], [.5, 0, -1]), pose: POSE.pinch, kind: 'pinch' });
const R_MOUTH = (open = 0) => () => {
  const d = S.face.clone(); const f = V(0, 1, 0).multiplyScalar(.85).add(d.clone().multiplyScalar(-.45)).add(V(.15, 0, 0));
  return { at: S.mouth.clone().add(d.multiplyScalar(.012)).add(V(0, -.006, 0)), q: handQ(f, V(1, 0, .3)), pose: open ? POSE.pinchOpen : POSE.pinch, kind: 'pinch' };
};
const R_THUMB = (dy = 0) => () => ({ at: V(-.15, 1.24 + dy, .34), q: Rq([.25, 0, 1], [1, 0, .15]), pose: POSE.thumb, kind: 'wrist' });
const GRIP_Q = handQ(V(0, 0, 1), V(-1, 0, 0));
const L_GRIP = (open = 0) => () => {
  glass.updateMatrixWorld(true);
  const gq = glass.getWorldQuaternion(new THREE.Quaternion());
  const at = glass.localToWorld(V(open ? .045 : 0, GL.gripY, open ? -.01 : 0));
  return { at, q: gq.multiply(GRIP_Q), pose: open ? POSE.open : POSE.grip, kind: 'grip' };
};
const RIGHT = [[0, R_REST], [4.0, R_REST], [4.95, R_HOVER], [5.5, R_GRAB0], [5.75, R_GRAB], [5.9, R_GRAB], [6.95, R_LIFT], [7.6, R_INSP], [8.15, R_LIFT],
  [8.95, R_MOUTH()], [9.25, R_MOUTH()], [9.45, R_MOUTH(1)], [10.3, R_REST], [21.9, R_REST], [22.75, R_THUMB(0)], [23.0, R_THUMB(.025)], [23.25, R_THUMB(0)], [30, R_THUMB(0)]];
const LEFT = [[0, L_REST], [10.55, L_REST], [11.45, L_GRIP(1)], [11.85, L_GRIP()], [20.6, L_GRIP()], [20.95, L_GRIP(1)], [21.8, L_REST], [30, L_REST]];

function resolveHand(h, key) {
  const r = key();
  poseHand(h, r.pose);
  const cl = contactLocal(h, r.kind);
  return { wrist: r.at.clone().sub(cl.applyQuaternion(r.q)), q: r.q, pose: r.pose };
}
function handAt(h, keys, t) {
  let i = keys.findIndex(k => k[0] > t); if (i < 0) i = keys.length; i = Math.max(1, i);
  const a = keys[i - 1], b = keys[Math.min(i, keys.length - 1)];
  const u = b[0] > a[0] ? io(clamp((t - a[0]) / (b[0] - a[0]), 0, 1)) : 0;
  const A = resolveHand(h, a[1]), B = resolveHand(h, b[1]);
  return { wrist: A.wrist.lerp(B.wrist, u), q: A.q.slerp(B.q, u), pose: lerpPose(A.pose, B.pose, u) };
}
function glassAt(t) {
  let i = GLASS.findIndex(k => k[0] > t); if (i < 0) i = GLASS.length; i = Math.max(1, i);
  const a = GLASS[i - 1], b = GLASS[Math.min(i, GLASS.length - 1)];
  const u = b[0] > a[0] ? io(clamp((t - a[0]) / (b[0] - a[0]), 0, 1)) : 0;
  const A = a[1](), B = b[1]();
  return { p: A.p.lerp(B.p, u), q: A.q.slerp(B.q, u) };
}
const _S = V(0, 0, 0);
function solveArm(arm, wrist) {
  chest.updateMatrixWorld(true);
  const Sw = chest.localToWorld(SHOULDER[arm.s < 0 ? 0 : 1].clone());
  const toT = wrist.clone().sub(Sw); let d = toT.length();
  const n = toT.clone().divideScalar(d);
  d = clamp(d, Math.abs(UA - FA) + 1e-3, UA + FA - 1e-3);
  const x = (UA * UA - FA * FA + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, UA * UA - x * x));
  const pole = V(arm.s * .55, -.78, -.3).normalize();
  const m = pole.sub(n.clone().multiplyScalar(pole.dot(n))).normalize();
  const E = Sw.clone().add(n.clone().multiplyScalar(x)).add(m.multiplyScalar(hh));
  const Wr = Sw.clone().add(n.clone().multiplyScalar(d));
  const place = (obj, a, b) => { obj.position.copy(a).add(b).multiplyScalar(.5); obj.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); };
  place(arm.upper, Sw, E); arm.elbow.position.copy(E);
  const fd = Wr.clone().sub(E).normalize();
  place(arm.fore, E.clone().add(fd.clone().multiplyScalar(.02)), Wr);
  arm.cuff.position.copy(E).add(fd.clone().multiplyScalar(.045)); arm.cuff.quaternion.setFromUnitVectors(V(0, 0, 1), fd);
  arm.wrist.position.copy(Wr);
  if (arm.band) { arm.band.position.copy(Wr).sub(fd.clone().multiplyScalar(.02)); arm.band.quaternion.setFromUnitVectors(V(0, 0, 1), fd); }
  return Wr;
}

let Q_PILL_IN_HAND = null, Q_RELEASE = null;
function lidAngle(close, pitch) { return (-38 + close * 122) * D2R + pitch * .55; }

function update(t) {
  if (!Q_PILL_IN_HAND) {           // pill orientation in the hand, fixed at the moment of the grab
    Q_PILL_IN_HAND = handAt(hands[0], RIGHT, T.grab).q.clone().invert().multiply(Q_PILL_DISH);
  }
  S.t = t;
  // body
  const breath = Math.sin(t * Math.PI * 2 / 3.4);
  hips.position.y = .88 + breath * .0015;
  chest.rotation.set(track(BODY.chestPitch, t) * D2R, track(BODY.chestYaw, t) * D2R, 0);
  chest.scale.set(1, 1 + breath * .006, 1 + breath * .01);
  const gulp = GULPS.reduce((a, g) => a + bump(t, g, .28), 0);
  const hp = track(BODY.headPitch, t) + Math.sin(t * 1.3) * .8 + gulp * 3;
  neck.rotation.set(hp * .3 * D2R, track(BODY.headYaw, t) * .3 * D2R, 0);
  head.rotation.set(hp * .7 * D2R, track(BODY.headYaw, t) * .7 * D2R + Math.sin(t * .9) * .008, track(BODY.headRoll, t) * D2R, 'YXZ');
  adam.position.y = .05 + gulp * .022; adam.scale.set(.6 + gulp * .7, .8 + gulp * .6, .5 + gulp * .9);
  char.updateMatrixWorld(true);
  S.mouth = headC.localToWorld(MOUTH_LOCAL.clone());
  S.face = headC.getWorldDirection(V(0, 0, 0));
  // face
  const open = track(BODY.open, t), smile = track(BODY.smile, t);
  buildMouth(open, smile);
  const br = track(BODY.brows, t);
  brows.forEach(({ s, b }) => {
    const p = onSkin(s * 22, 27 + br * 4.5, .022); b.position.copy(p);
    b.rotation.set(0, s * .3, s * (-.12 - br * .12) + (smile > .8 ? 0 : 0));
  });
  // glass + water
  const G = glassAt(t); glass.position.copy(G.p); glass.quaternion.copy(G.q);
  updateWater(track(FILL, t));
  // hands + arms
  const R = handAt(hands[0], RIGHT, t), L = handAt(hands[1], LEFT, t);
  [[hands[0], R, arms[0]], [hands[1], L, arms[1]]].forEach(([h, P, arm]) => {
    const Wr = solveArm(arm, P.wrist);
    poseHand(h, P.pose); h.root.position.copy(Wr); h.root.quaternion.copy(P.q);
  });
  scene.updateMatrixWorld(true);
  // pill
  const hR = hands[0];
  const pinchW = () => hR.fingers[0].tip.getWorldPosition(V(0, 0, 0)).add(hR.ttip.getWorldPosition(V(0, 0, 0))).multiplyScalar(.5);
  pill.visible = t < T.hide;
  if (t < T.grab) { pill.position.copy(PILL_ON_DISH); pill.quaternion.copy(Q_PILL_DISH); }
  else if (t < T.release) { pill.position.copy(pinchW()); pill.quaternion.copy(hR.root.quaternion).multiply(Q_PILL_IN_HAND); }
  else {
    const u = sm(clamp((t - T.release) / (T.hide - T.release), 0, 1));
    const inside = S.mouth.clone().sub(S.face.clone().multiplyScalar(.03));
    // the hand pulls away; the pill slides from the lips into the mouth
    pill.position.copy(S.mouth.clone().add(S.face.clone().multiplyScalar(.004))).lerp(inside, u);
    pill.quaternion.copy(R.q).multiply(Q_PILL_IN_HAND);
  }
  // eyes: gaze, lids, blinks
  let gi = GAZE.findIndex(k => k[0] > t); if (gi < 0) gi = GAZE.length; gi = Math.max(1, gi);
  const ga = GAZE[gi - 1], gb = GAZE[Math.min(gi, GAZE.length - 1)];
  const gu = gb[0] > ga[0] ? io(clamp((t - ga[0]) / (gb[0] - ga[0]), 0, 1)) : 0;
  const tgt = name => name === 'cam' ? camera.position.clone() : name === 'pill' ? pill.getWorldPosition(V(0, 0, 0)) : glass.localToWorld(V(0, .08, 0));
  setCamera(t);
  const gaze = tgt(ga[1]).lerp(tgt(gb[1]), gu);
  const blink = BLINKS.reduce((a, b) => Math.max(a, bump(t, b, .11)), 0);
  const sq = track(BODY.squint, t);
  const wink = bump(t, 23.6, .3);
  eyes.forEach(e => {
    const v = e.sock.worldToLocal(gaze.clone());
    const yaw = clamp(Math.atan2(v.x, v.z), -.45, .45), pitch = clamp(Math.atan2(-v.y, Math.hypot(v.x, v.z)), -.35, .45);
    e.ball.rotation.set(pitch, yaw, 0, 'YXZ');
    const close = Math.max(blink, sq, e.s > 0 ? wink : 0);
    e.lid.rotation.x = lidAngle(close, Math.max(0, pitch) * (1 - close));
  });
  // overlays
  document.getElementById('fade').style.opacity = String(Math.max(1 - t / .45, t > 29.3 ? (t - 29.3) / .7 : 0));
  const ti = document.getElementById('title');
  const tu = clamp((t - 24.6) / .5, 0, 1); ti.style.opacity = String(out(tu)); ti.style.transform = `translateY(${(1 - out(tu)) * 30}px) scale(${.94 + .06 * out(tu)})`;
}

scene.traverse(o => { if (o.isMesh && o !== water) { o.castShadow = true; o.receiveShadow = true; } });
glass.traverse(o => { if (o.isMesh && o !== water) o.castShadow = false; });
headC.traverse(o => { if (o.isMesh && (o.material === lensM || o.material.transparent)) o.castShadow = false; });
[sky, floor].forEach(o => { o.castShadow = false; });
// depth of field, focused on the face each frame
const DOF = Q.get('dof') !== '0';
let composer, bokeh;
if (DOF) {
  const rt = new THREE.WebGLRenderTarget(W * renderer.getPixelRatio(), H * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bokeh = new BokehPass(scene, camera, { focus: 1.5, aperture: .0022, maxblur: .006 });
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());
}
window.seek = t => {
  update(t);
  if (!DOF) return renderer.render(scene, camera);
  bokeh.uniforms.focus.value = camera.position.distanceTo(headC.getWorldPosition(V(0, 0, 0)).add(V(0, -.02, .12)));
  composer.render();
};
window.seek(+(Q.get('t') || 0));
window.READY = true;
