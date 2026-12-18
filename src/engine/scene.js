import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// One small test scene (house, 3 trees, path, pond, lanterns), built in two art styles from the SAME layout:
//   A · Coggly-led  — hard-edged low-poly forms, flat shading, 3-band toon light, crisp hard shadows
//   B · Short Hike  — rounded smooth forms, continuous light (dithered into bands later), soft shadows
// Only shapes are shared; geometry detail, normals, materials and light response differ.

/* ── palette: limited, warm, harmonised (not just desaturated) ─────────── */
export const PAL = {
  grass: '#a9c47c', olive: '#94b06c', meadow: '#c2d48e', path: '#dcc296', pathEdge: '#c9a979', sand: '#e2cf9f', stone: '#b3aa9c',
  wall: '#f0e3c6', timber: '#6f4c37', roof: '#c4704f', roofDark: '#a95d42', door: '#8c5c3e', brick: '#b5785a',
  leafGreen: '#72a05c', leafTeal: '#4f8a78', leafLime: '#a6bb5f', pine: '#4a7f6b', trunk: '#7a5539', post: '#5c4434',
  flowers: ['#f1b4a0', '#f3dd9a', '#e9c2d8'],
};
// time-of-day palettes (lerped 0 = day → 1 = night)
// four time-of-day palettes; set(h) blends them along a cycle h ∈ [0, 4): 0 morning · 1 day · 2 sunset · 3 night
export const TIME = {
  morning: { sun: '#ffd8ae', sunI: 2.2, sunPos: [-22, 11, 6], sky: '#e5e4ef', gnd: '#d9c29e', hemiI: 1.25, fog: '#eadfd6', lamp: 0.12, win: 0.15, fire: 0, shallow: '#6ccac0', deep: '#3aa0ae', foam: '#eef7ef', spark: '#fff4e0', tint: [1.03, 1.0, 0.98] },
  day: { sun: '#fff1d9', sunI: 2.5, sunPos: [-8, 22, 17], sky: '#e2eef0', gnd: '#c9b48c', hemiI: 1.25, fog: '#d9e6dc', lamp: 0, win: 0, fire: 0, shallow: '#57c4bd', deep: '#2f9fa6', foam: '#dff5ec', spark: '#ffffff', tint: [1, 1, 1] },
  sunset: { sun: '#ffd49c', sunI: 2.6, sunPos: [18, 13, 12], sky: '#a99be0', gnd: '#e8b49c', hemiI: 1.15, fog: '#f0cdbf', lamp: 0.55, win: 0.7, fire: 0.3, shallow: '#6abfc6', deep: '#4083ab', foam: '#ffe9de', spark: '#fff0c8', tint: [1.04, 1.0, 1.0] },
  night: { sun: '#8f9cf0', sunI: 0.55, sunPos: [10, 18, -5], sky: '#5d62a8', gnd: '#2f2850', hemiI: 1.15, fog: '#262a52', lamp: 1, win: 1, fire: 1, shallow: '#2f6f8e', deep: '#21456e', foam: '#8db7d0', spark: '#ffd99a', tint: [0.95, 0.97, 1.08] },
};
const ORDER = ['morning', 'day', 'sunset', 'night'];

/* ── shared layout ───────────────────────────────────────────────────── */
const PONDS = [[8, 5, 4.2], [11, 8.2, 3]]; // union of two circles: irregular but analytic (the water shader uses the same)
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return (hash(xi, zi) * (1 - u) + hash(xi + 1, zi) * u) * (1 - v) + (hash(xi, zi + 1) * (1 - u) + hash(xi + 1, zi + 1) * u) * v; };
const sstep = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const pondD = (x, z) => Math.min(...PONDS.map(([cx, cz, r]) => Math.hypot(x - cx, z - cz) - r));
const segD = (x, z, P) => { let m = Infinity; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); m = Math.min(m, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return m; };
// the plaza (in front of the house, beside the pond) counts as path: paved, flat, kept clear of props
const pathD = (x, z) => Math.min(Math.hypot(x - PLAZA[0], z - PLAZA[1]) - PLAZA[2], ...PATHS.map((P) => segD(x, z, P)));
const WATER_Y = -0.25;
// HARU LAND growth plots (x, z, flat radius, facing ry): library · gym · park (east_01), cafe (south_01).
// Each building turns its entrance to the path that reaches it, fronts kept toward the camera side (+x / +z).
export const PADS = { library: [21, -8, 5.2, -0.35], gym: [33, -1.5, 5.4, -0.6], park: [22, 5, 6.4, 0.6], cafe: [0, 22, 4.8, 1.27] };
// entrance in the model's local frame (world units, from the Lv.3 footprint centre); the park is entered from behind, by its walk
const DOOR = { library: [-1.26, 2.7], gym: [1.05, 2.3], park: [-0.4, -2.6], cafe: [1.9, 3.1] };
export const door = (id) => { const [x, z, , ry] = PADS[id], [lx, lz] = DOOR[id], c = Math.cos(ry), s = Math.sin(ry); return [x + lx * c + lz * s, z - lx * s + lz * c]; };
const PLAZA = [0.8, 6.2, 1.9];
const J = [15.5, -1.3]; // where the east road splits
const PATHS = [
  [[-1.1, 2.7], [0.8, 6.2]], // front door → plaza
  [[3, 4.8], [5.4, 1.4], [9, -0.9], [13, -1.2], J], // plaza → east road, past the pond
  [J, [17, -3.6], door('library')],
  [J, [21, -2], [27, -0.6], door('gym')],
  [J, [17.6, 1.4], door('park')],
  [[0.6, 8.8], [1.4, 12.6], [3.6, 16.2], [5.2, 19.2], door('cafe')], // plaza → south road
];
const padK = (x, z) => { let k = 1; for (const [px, pz, r] of Object.values(PADS)) k = Math.min(k, sstep(r, r + 3, Math.hypot(x - px, z - pz))); return k; };
function height(x, z) {
  const far = Math.hypot(x - 3, z - 3);
  let h = (vnoise(x * 0.06, z * 0.06) - 0.35) * 2.6 * sstep(12, 30, far) + (vnoise(x * 0.2, z * 0.2) - 0.5) * 0.25; // open meadow near, soft hills beyond
  h += Math.max(0, -(x + z) / Math.SQRT2 - 22) * 0.18; // a gentle rise behind the village
  if (Math.abs(x) < 4.2 && Math.abs(z) < 3.6) h = 0; // house pad
  h *= padK(x, z);
  const pd = pondD(x, z); if (pd < 3) h = Math.min(h, Math.max(-1.1, pd * 0.5));
  if (pd >= 0) h = Math.max(h, -0.1); // water only shows in the pond
  return h;
}

/* ── style kits ──────────────────────────────────────────────────────── */
const toonRamp = (() => { const t = new THREE.DataTexture(new Uint8Array([70, 165, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
function kit(style) {
  const A = style === 'A', cache = new Map();
  const mat = (color, extra = {}) => {
    const k = color + JSON.stringify(extra); if (cache.has(k) && !extra.unique) return cache.get(k);
    const { unique, ...o } = extra;
    const m = A ? new THREE.MeshToonMaterial({ color, gradientMap: toonRamp, ...o }) : new THREE.MeshLambertMaterial({ color, ...o });
    if (A) { // lamp light falls off in flat rings (pixel-art light pool) instead of a smooth gradient that "boils" under a moving pixel grid
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        'getPointLightInfo( pointLight, geometryPosition, directLight );',
        'getPointLightInfo( pointLight, geometryPosition, directLight ); { float at = length( directLight.color ) / max( length( pointLight.color ), 1e-4 ); directLight.color = pointLight.color * floor( at * 5.0 + 0.3 ) / 5.0; }')); };
      m.customProgramCacheKey = () => 'toon-rings';
    }
    cache.set(k, m); return m; // A's facets come from baked face normals (see buildScene), not flatShading: its screen-space derivatives wobble with the camera
  };
  return {
    A, mat,
    box: (w, h, d) => (A ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.18)),
    blob: (r) => (A ? new THREE.IcosahedronGeometry(r, 1) : new THREE.SphereGeometry(r, 22, 16)),
    cone: (r, h) => new THREE.ConeGeometry(r, h, A ? 7 : 16),
    cyl: (r0, r1, h) => new THREE.CylinderGeometry(r0, r1, h, A ? 6 : 12),
    groundSeg: A ? 170 : 150, // A: fine faces so colour fields get clean edges; facets stay flat
  };
}
const add = (parent, geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

/* ── models ──────────────────────────────────────────────────────────── */
function ground(K) {
  const S = 110 * (K.groundSeg + 80) / K.groundSeg, seg = K.groundSeg + 80; // HARU LAND: wider for the east / south areas, same faces
  let g = new THREE.PlaneGeometry(S, S, seg, seg).rotateX(-Math.PI / 2).translate(3, 0, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  const colorAt = (x, z, h) => {
    const po = pondD(x, z); if (po < 0.6 || (po < 3 && h < WATER_Y + 0.15)) return PAL.sand; // only the pond shore: low ground in the hills stays grass
    const pd = pathD(x, z);
    if (pd < 0.95) return PAL.path;
    if (pd < 1.35 && K.A) return PAL.pathEdge;
    const n = vnoise(x * 0.085 + 4, z * 0.085), n2 = vnoise(x * 0.3, z * 0.3) * 0.12; // a few big colour fields, not per-block noise
    return n + n2 > 0.66 ? PAL.meadow : n + n2 < 0.36 ? PAL.olive : PAL.grass;
  };
  const c = new THREE.Color(), cols = [];
  if (K.A) { // one colour per face: crisp field borders, flat facets
    g = g.toNonIndexed(); const q = g.attributes.position;
    for (let i = 0; i < q.count; i += 3) {
      const x = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3, z = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3, y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3;
      c.set(colorAt(x, z, y)); for (let k = 0; k < 3; k++) cols.push(c.r, c.g, c.b);
    }
  } else for (let i = 0; i < p.count; i++) { c.set(colorAt(p.getX(i), p.getZ(i), p.getY(i))); cols.push(c.r, c.g, c.b); } // blended: painterly edges
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, K.mat('#ffffff', { vertexColors: true })); m.receiveShadow = true;
  return m;
}

function house(K, winMat, lampMat) {
  const g = new THREE.Group(), M = K.mat;
  add(g, K.box(5.4, 0.45, 4.4), M(PAL.stone), 0, 0.22, 0);
  add(g, K.box(5, 3, 4), M(PAL.wall), 0, 1.95, 0);
  // half-timbering: the one place we spend detail (Coggly-style selective emphasis)
  const T = M(PAL.timber), b = (w, h, d, x, y, z, rz = 0) => { const m = add(g, new THREE.BoxGeometry(w, h, d), T, x, y, z); m.rotation.z = rz; return m; };
  for (const x of [-2.5, 2.5]) for (const z of [-2, 2]) b(0.24, 3.05, 0.24, x, 1.95, z);
  for (const z of [-2.03, 2.03]) { b(5.1, 0.2, 0.12, 0, 0.55, z); b(5.1, 0.22, 0.12, 0, 3.38, z); b(5.1, 0.16, 0.12, 0, 2.62, z); }
  b(0.16, 1.9, 0.12, 0.05, 1.6, 2.04, 0.62); b(0.16, 1.9, 0.12, 2.0, 1.6, 2.04, -0.62);
  for (const x of [-2.53, 2.53]) { const m = b(0.12, 0.2, 4.1, x, 0.55, 0); m.rotation.z = 0; b(0.12, 0.22, 4.1, x, 3.38, 0); }
  // roof (gable, ridge along x) + gable infill
  const tri = (hw, hh) => { const s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(0, hh); s.closePath(); return s; };
  const ext = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(-depth / 2, 0, 0);
  add(g, ext(tri(2.05, 1.65), 4.95, false), M(PAL.wall), 0, 3.45, 0);
  add(g, ext(tri(2.75, 2.2), 5.9, !K.A), M(PAL.roof), 0, 3.4, 0);
  add(g, new THREE.BoxGeometry(6.0, 0.22, 0.3), M(PAL.roofDark), 0, 5.62, 0);
  add(g, K.box(0.62, 1.5, 0.62), M(PAL.brick), 1.5, 5.0, -0.7);
  // door, step, windows (glow at night), wall lamp
  add(g, K.box(0.95, 1.7, 0.14), M(PAL.door), -1.1, 1.3, 2.06);
  add(g, K.box(1.3, 0.22, 0.7), M(PAL.stone), -1.1, 0.11, 2.55);
  for (const [x, z, ry] of [[1.05, 2.06, 0], [2.56, 0, Math.PI / 2], [-2.56, -0.2, Math.PI / 2]]) {
    add(g, new THREE.BoxGeometry(0.9, 0.85, 0.08), winMat, x, 1.95, z, ry);
    const bar = add(g, new THREE.BoxGeometry(0.08, 0.85, 0.1), T, x, 1.95, z, ry); bar.castShadow = false;
  }
  // Lv.2 (first diary): window box, a fenced flower bed, a mailbox by the door
  const lv2 = new THREE.Group(); lv2.name = 'lv2'; g.add(lv2);
  add(lv2, new THREE.BoxGeometry(1.1, 0.24, 0.3), T, 1.05, 1.4, 2.22);
  PAL.flowers.forEach((f, i) => add(lv2, new THREE.BoxGeometry(0.22, 0.22, 0.22), M(f), 0.7 + i * 0.35, 1.62, 2.22));
  add(lv2, K.box(2.2, 0.18, 0.7), M(PAL.brick), 1.5, 0.09, 2.95);
  for (let i = 0; i < 6; i++) add(lv2, new THREE.BoxGeometry(0.26, 0.26, 0.26), M(PAL.flowers[i % 3]), 0.65 + i * 0.34, 0.33, 2.85 + (i % 2) * 0.2);
  for (let i = 0; i < 6; i++) add(lv2, new THREE.BoxGeometry(0.1, 0.5, 0.1), M(PAL.timber), 0.4 + i * 0.44, 0.25, 3.4);
  add(lv2, new THREE.BoxGeometry(2.3, 0.08, 0.06), M(PAL.timber), 1.5, 0.38, 3.4);
  add(lv2, K.cyl(0.06, 0.06, 1.0), M(PAL.post), -2.6, 0.5, 3.0);
  add(lv2, K.box(0.5, 0.36, 0.34), M(PAL.roof), -2.6, 1.15, 3.0);
  add(g, new THREE.BoxGeometry(0.3, 0.34, 0.3), lampMat, -0.3, 2.45, 2.2);
  return g;
}

function tree(K, kind, x, z, s, leaf) {
  const g = new THREE.Group(), canopy = new THREE.Group(), y0 = height(x, z);
  g.position.set(x, y0, z); g.scale.setScalar(s); g.add(canopy);
  if (kind === 'pine') {
    add(g, K.cyl(0.18, 0.24, 1.2), K.mat(PAL.trunk), 0, 0.6, 0);
    for (const [r, h, y] of [[1.55, 2.1, 1.75], [1.2, 1.8, 2.85], [0.8, 1.5, 3.85]]) add(canopy, K.cone(r, h), K.mat(leaf), 0, y, 0);
  } else {
    add(g, K.cyl(0.2, 0.3, 2), K.mat(PAL.trunk), 0, 1, 0);
    for (const [cx, cy, cz, r] of [[0, 2.75, 0, 1.5], [0.75, 2.3, 0.45, 1.0], [-0.65, 2.4, -0.35, 1.05], [0.1, 3.5, -0.2, 0.95]]) add(canopy, K.blob(r), K.mat(leaf), cx, cy, cz);
  }
  return { g, canopy, ph: x * 0.7 + z };
}

function lantern(K, lampMat, x, z) {
  const g = new THREE.Group(); g.position.set(x, height(x, z), z);
  add(g, K.cyl(0.07, 0.09, 2.0), K.mat(PAL.post), 0, 1, 0);
  add(g, new THREE.BoxGeometry(0.34, 0.4, 0.34), lampMat, 0, 2.15, 0);
  add(g, K.cone(0.32, 0.25), K.mat(PAL.post), 0, 2.48, 0);
  return g;
}

/* ── water: stylised, unlit, pixel-stepped ripples + foam rim + sparkles ── */
function water() {
  const U = { uT: { value: 0 }, uShallow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() }, uSpark: { value: new THREE.Color() } };
  const P = PONDS.map(([x, z, r]) => `vec3(${x.toFixed(2)}, ${z.toFixed(2)}, ${r.toFixed(2)})`);
  const m = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uT; uniform vec3 uShallow, uDeep, uFoam, uSpark; varying vec3 vW;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 q = floor(vW.xz * 3.0) / 3.0;                       // ripple pattern on a coarse grid → reads as pixels
        vec3 a = ${P[0]}, b = ${P[1]};
        float d = min(length(q - a.xy) - a.z, length(q - b.xy) - b.z);
        vec3 c = d < -2.0 ? uDeep : uShallow;
        float w = sin(q.x * 1.6 + uT * 1.1 + sin(q.y * 0.8) * 2.2) * sin(q.y * 2.1 - uT * 0.7);
        if (w > 0.8) c = mix(c, uFoam, 0.45);
        if (d > -1.0) c = mix(c, uFoam, 0.7);
        if (h2(floor(vW.xz * 2.0) + floor(uT * 1.5)) > 0.988) c = uSpark;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 16).rotateX(-Math.PI / 2), m);
  mesh.position.set(9.5, WATER_Y, 6.5); mesh.receiveShadow = false;
  return { mesh, U };
}

/* ── the whole test scene for one style ──────────────────────────────── */
export { height };
export function buildScene(style) {
  const K = kit(style), scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#d9e6dc', 135, 210); // camera sits 120 away: only the far meadow hazes
  const winMat = K.mat('#8fb4bd', { emissive: new THREE.Color('#ffc46e'), emissiveIntensity: 0, unique: true });
  const lampMat = K.mat('#e8d3a0', { emissive: new THREE.Color('#ffb85c'), emissiveIntensity: 0, unique: true });
  scene.add(ground(K));
  scene.add(house(K, winMat, lampMat));
  const trees = [
    tree(K, 'round', -5.2, -4.2, 1.25, PAL.leafGreen), tree(K, 'round', 6.2, -3.4, 1.0, PAL.leafLime), tree(K, 'pine', -6.8, 3.2, 1.1, PAL.leafTeal),
    // a loose forest edge far out, leaving a wide meadow around the house
    tree(K, 'pine', -17, -13, 1.3, PAL.pine), tree(K, 'pine', -21, -5, 1.1, PAL.pine), tree(K, 'round', -13, -19, 1.3, PAL.leafGreen),
    tree(K, 'pine', 14, -16, 1.2, PAL.leafTeal), tree(K, 'round', 20, -9, 1.1, PAL.leafLime), tree(K, 'pine', 23, -2, 1.0, PAL.pine),
    tree(K, 'round', -15, 13, 1.2, PAL.leafGreen), tree(K, 'pine', -11, 19, 1.0, PAL.pine), tree(K, 'round', 22, 9, 1.0, PAL.leafGreen),
  ];
  // props that belong to a growth area appear with it (clouds cover the ground, not things standing up)
  const areaProps = { east_01: new THREE.Group(), south_01: new THREE.Group() };
  for (const [kind, x, z, s, leaf, area] of [['round', 12, -6, 1.1, PAL.leafGreen, 'east_01'], ['pine', 28, -13, 1.2, PAL.pine, 'east_01'], ['round', 39, -7, 1.2, PAL.leafLime, 'east_01'],
    ['pine', 30, 12, 1.1, PAL.leafTeal, 'east_01'], ['pine', -5, 15, 1.1, PAL.pine], ['round', 8.5, 13.5, 1.0, PAL.leafGreen], ['round', -8, 25, 1.2, PAL.leafLime, 'south_01'], ['pine', -3, 30, 1.1, PAL.pine, 'south_01']]) {
    const t = tree(K, kind, x, z, s, leaf); trees.push(t); if (area) { areaProps[area].add(t.g); t.g.userData.held = true; }
  }
  scene.add(areaProps.east_01, areaProps.south_01);
  for (const t of trees) if (!t.g.userData.held && padK(t.g.position.x, t.g.position.z) > 0.99) scene.add(t.g);
  scene.add(lantern(K, lampMat, 3.4, 8.8));
  const M = K.mat, at = (o, x, z, ry = 0) => { o.position.set(x, height(x, z), z); o.rotation.y = ry; return o; };
  const bench = (x, z, ry, to = scene) => { const g = at(new THREE.Group(), x, z, ry); // seat faces local +z
    add(g, K.box(1.5, 0.12, 0.5), M(PAL.timber), 0, 0.45, 0); add(g, K.box(1.5, 0.4, 0.1), M(PAL.timber), 0, 0.75, -0.24);
    for (const dx of [-0.6, 0.6]) add(g, K.box(0.12, 0.45, 0.4), M(PAL.post), dx, 0.22, 0); to.add(g); };
  const bed = (x, z, ry, to = scene) => { const g = at(new THREE.Group(), x, z, ry);
    add(g, K.box(1.7, 0.22, 0.7), M(PAL.brick), 0, 0.11, 0); for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.24, 0.24, 0.24), M(PAL.flowers[i % 3]), -0.6 + i * 0.3, 0.32, (i % 2) * 0.2 - 0.1); to.add(g); };
  const fence = ([x0, z0], [x1, z1], to = scene) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.9)), ry = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; add(to, new THREE.BoxGeometry(0.12, 0.55, 0.12), M(PAL.timber), x, height(x, z) + 0.27, z); }
    for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n, z = z0 + (z1 - z0) * (i + 0.5) / n, len = Math.hypot(x1 - x0, z1 - z0) / n;
      add(to, new THREE.BoxGeometry(0.07, 0.08, len), M(PAL.timber), x, height(x, z) + 0.4, z, ry); } };
  // plaza: two benches looking at the pond, a fence along the east road, a lamp where the road splits
  bench(-2.3, 5.6, Math.PI / 2); bench(-0.6, 9.4, Math.PI * 0.85);
  fence([7.8, -2.7], [12.4, -2.9]); fence([0, 13.6], [2.2, 17.2]);
  scene.add(lantern(K, lampMat, 14.4, -3.1));
  // at each building: a lamp on one side of the entrance, a flower bed on the other
  for (const id of ['library', 'gym', 'park', 'cafe']) {
    const [ex, ez] = door(id), ry = PADS[id][3], f = id === 'park' ? -1 : 1, px = Math.cos(ry) * 1.6, pz = -Math.sin(ry) * 1.6, to = areaProps[id === 'cafe' ? 'south_01' : 'east_01'];
    to.add(lantern(K, lampMat, ex + px + Math.sin(ry) * f * 0.6, ez + pz + Math.cos(ry) * f * 0.6));
    if (id !== 'park') bed(ex - px * 1.1 + Math.sin(ry) * 0.5, ez - pz * 1.1 + Math.cos(ry) * 0.5, ry, to); else bench(ex - px * 1.2, ez - pz * 1.2, ry + Math.PI, to);
  }
  for (const [x, z, r] of [[3.9, 1.2, 0.55], [12.8, 4.2, 0.8], [13.6, 5.2, 0.45], [-3.6, 7.5, 0.5], [14.2, 1.8, 0.4], [23.6, 0.6, 0.45], [3.9, 18.2, 0.4]]) {
    const rock = add(scene, K.A ? new THREE.DodecahedronGeometry(r, 0) : new THREE.SphereGeometry(r, 12, 8), K.mat(PAL.stone), x, height(x, z) + r * 0.45, z, x); rock.scale.y = 0.7;
  }
  for (let i = 0; i < 26; i++) { // sparse flowers and tufts, only along the path and the near meadow
    const t = i / 26, x = -6 + hash(i, 1) * 16, z = 3 + hash(i, 2) * 10;
    if (pathD(x, z) < 1.3 || pondD(x, z) < 1) continue;
    const isF = hash(i, 3) < 0.45, y = height(x, z);
    if (isF) add(scene, new THREE.BoxGeometry(0.2, 0.2, 0.2), K.mat(PAL.flowers[i % 3]), x, y + 0.32, z);
    add(scene, K.cone(0.12, 0.45), K.mat(isF ? PAL.olive : PAL.leafLime), x + (isF ? 0.15 : 0), y + 0.2, z, t);
  }
  const w = water(); scene.add(w.mesh);

  // light: sky/ground bounce (colours shadows) + one sun + warm point lights at the door lamp and lantern
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; sun.shadow.radius = K.A ? 1 : 5; sun.shadow.intensity = K.A ? 0.6 : 0.45;
  sun.target.position.set(12, 0, 6); scene.add(hemi, sun, sun.target);
  const lamps = [[-0.3, 2.5, 2.9], [3.4, 2.5 + height(3.4, 8.8), 8.8]].map(([x, y, z]) => { const l = new THREE.PointLight('#ffb35c', 0, 11, 1.3); l.position.set(x, y, z); scene.add(l); return l; });

  // life: smoke, fireflies
  const smokeMat = new THREE.MeshLambertMaterial({ color: '#f4f1ea', transparent: true });
  const smoke = [0, 1, 2].map((i) => { const m = new THREE.Mesh(K.blob(0.3), smokeMat.clone()); scene.add(m); return { m, t: i / 3 }; });
  const fireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.0, 0.8), fog: false });
  const flies = Array.from({ length: 22 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), fireMat); scene.add(m);
    return { m, x: -6 + hash(i, 7) * 22, z: -2 + hash(i, 8) * 16, p: hash(i, 9) * 6.28, s: 0.5 + hash(i, 4) }; });

  const L = {};
  const set = (h) => { // continuous: lighting/colour is never stepped, only sprite-like animation is
    const i = ((Math.floor(h) % 4) + 4) % 4, f0 = h - Math.floor(h), k = f0 * f0 * (3 - 2 * f0), A = TIME[ORDER[i]], B = TIME[ORDER[(i + 1) % 4]];
    for (const key of Object.keys(A)) {
      const a = A[key], b = B[key];
      L[key] = typeof a === 'number' ? a + (b - a) * k : Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * k) : new THREE.Color(a).lerp(new THREE.Color(b), k);
    }
    hemi.color.copy(L.sky); hemi.groundColor.copy(L.gnd); hemi.intensity = L.hemiI;
    sun.color.copy(L.sun); sun.intensity = L.sunI;
    { const d = Math.hypot(...L.sunPos), k = 70 / d; sun.position.set(12 + L.sunPos[0] * k, L.sunPos[1] * k, 6 + L.sunPos[2] * k); }
    scene.fog.color.copy(L.fog);
    winMat.emissiveIntensity = L.win * 1.6; lampMat.emissiveIntensity = L.lamp * 2.2;
    for (const l of lamps) l.intensity = L.lamp * 9;
    w.U.uShallow.value.copy(L.shallow); w.U.uDeep.value.copy(L.deep); w.U.uFoam.value.copy(L.foam); w.U.uSpark.value.copy(L.spark);
    smokeMat.color.copy(L.sky).lerp(new THREE.Color('#ffffff'), 0.65);
    return L;
  };
  // Q = null → continuous animation (before). Q = { texel, right, up } → stable pixel animation (after):
  //   time stepped to 12 fps (8 fps for water), sway moves canopies by whole texels, small things snap to the texel grid,
  //   fireflies are exactly one texel and blink on/off instead of shrinking below a pixel.
    // the camera puts texel borders at whole multiples of `texel` along right/up, so centres sit at (n + 0.5) · texel
  const snap = (p, Q) => { const dr = p.dot(Q.right), du = p.dot(Q.up), c = (d) => (Math.round(d / Q.texel - 0.5) + 0.5) * Q.texel - d;
    p.addScaledVector(Q.right, c(dr)).addScaledVector(Q.up, c(du)); };
  let homeLv = 2;
  const setHomeLevel = (n) => { homeLv = n; scene.children[1].getObjectByName('lv2').visible = n >= 2; for (const s of smoke) s.m.visible = n >= 2; };
  const tick = (t, still, Q) => {
    const ta = still ? 0 : Q ? Math.floor(t * 12) / 12 : t;
    w.U.uT.value = still ? 0 : Q ? Math.floor(t * 8) / 8 : t;
    for (const tr of trees) {
      if (Q) { const k = Math.round(Math.sin(ta * 1.1 + tr.ph) * 1.2); tr.canopy.rotation.z = 0; tr.canopy.position.copy(Q.right).multiplyScalar((k * Q.texel) / tr.g.scale.x); }
      else { tr.canopy.position.set(0, 0, 0); tr.canopy.rotation.z = Math.sin(ta * 1.1 + tr.ph) * 0.018; }
    }
    smoke.forEach((s, i) => {
      s.t = (ta * 0.24 + i / 3) % 1; // from time, not per call: frame-rate independent
      s.m.position.set(1.5 + s.t * 1.1 + Math.sin(s.t * 6 + ta) * 0.15, 5.9 + s.t * 3.2, -0.7 - s.t * 0.4);
      if (Q) snap(s.m.position, Q);
      s.m.scale.setScalar(0.6 + s.t * 1.2); s.m.material.opacity = Math.min(0.85, (1 - s.t) * 1.3); s.m.material.color.copy(smokeMat.color);
    });
    for (const f of flies) {
      const wave = Math.max(0, Math.sin(ta * (0.9 + f.s) + f.p)) ** 2;
      f.m.position.set(f.x + Math.sin(ta * 0.3 * f.s + f.p) * 1.2, height(f.x, f.z) + 1 + f.s + Math.sin(ta * f.s + f.p) * 0.4, f.z + Math.cos(ta * 0.25 + f.p) * 1.2);
      if (Q) { f.m.visible = L.fire > 0.5 && wave > 0.35; f.m.scale.setScalar((Q.texel * 0.8) / 0.14); snap(f.m.position, Q); }
      else { const on = L.fire * wave; f.m.visible = on > 0.02; f.m.scale.setScalar(on); }
    }
  };
  if (K.A) { const done = new Set(); scene.traverse((o) => { if (!o.isMesh || o.material.isShaderMaterial || done.has(o.geometry)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; g.computeVertexNormals(); done.add(g); o.geometry = g; }); }
  set(1);
  return { scene, set, tick, L, K, setHomeLevel, areaProps, get homeLevel() { return homeLv; } };
}
