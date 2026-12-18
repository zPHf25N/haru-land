import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { VoxelSet } from './voxel/lib/voxels.js';
import { P } from './voxel/lib/palette.js';
import { voxelMaterial, voxelMesh } from './voxel/lib/voxel-mesher.js';
import { house } from './voxel/models/house.js';

// UI icon assets rendered by three.js with the village's palette, material and light direction.
// The same five objects in three finishes:
//   pixel  — voxel object rendered small (40px), hard alpha + 1px outline, shown with crisp upscaling
//   voxel  — voxel object rendered sharp with the village voxel material (AO + soft bevel)
//   soft   — the same objects rebuilt from rounded/bevelled primitives (clay / illustration look)
export const NAMES = ['diary', 'record', 'collection', 'stats', 'settings'];
const hex = (c) => (Array.isArray(c) ? c[0] : c);

/* ── voxel objects ──────────────────────────────────────────────────── */
const vox = {
  diary() { // a closed notebook lying flat: green covers, cream page block, yellow label, red ribbon
    const v = new VoxelSet(), cover = ['#78b98a'], spine = ['#5f9e72'];
    v.box(0, 0, 0, 9, 0, 11, cover).box(0, 3, 0, 9, 3, 11, cover);
    v.box(1, 1, 1, 8, 2, 10, P.cream).box(0, 1, 0, 0, 2, 11, spine);
    v.box(0, 0, 0, 0, 3, 11, spine);
    v.box(3, 3, 3, 7, 3, 6, P.cream).box(4, 3, 4, 6, 3, 4, P.whiteShade);
    v.set(6, 1, 11, P.apple).set(6, 2, 11, P.apple).set(6, 0, 12, P.apple).set(6, -1, 12, P.apple);
    return v;
  },
  record() { // a desk calendar: red binding, cream page, activity-coloured days, small easel leg
    const v = new VoxelSet();
    v.box(0, 0, 0, 10, 10, 1, P.cream);
    v.box(0, 8, 0, 10, 10, 2, ['#e08c7f']);
    for (const x of [2, 8]) v.set(x, 11, 1, P.metalDark).set(x, 11, 0, P.metalDark);
    const days = { '2,6': P.roofGreen, '5,6': P.roofOrange, '8,4': P.water, '3,2': P.roofPink, '6,2': P.roofGreen };
    for (const x of [2, 5, 8]) for (const y of [2, 4, 6]) v.set(x, y, 2, days[`${x},${y}`] || ['#e7dcc4']);
    v.box(2, 0, -2, 8, 0, -1, P.frame).box(4, 1, -1, 6, 3, -1, P.frame);
    return v;
  },
  collection() { return house({ level: 1 }); }, // the home itself: "buildings you've gathered"
  stats() { // three growing bars on a wooden base, a sprout on the tallest
    const v = new VoxelSet();
    v.box(0, 0, 0, 10, 0, 4, P.deck);
    v.box(1, 1, 1, 2, 3, 3, P.water).box(4, 1, 1, 5, 5, 3, P.roofOrange).box(7, 1, 1, 9, 8, 3, P.roofGreen);
    v.set(8, 9, 2, P.trunk).set(8, 10, 2, P.trunk);
    v.box(6, 11, 2, 8, 11, 2, P.leafLight).set(9, 10, 2, P.leaf).set(10, 11, 2, P.leaf).set(9, 11, 2, P.leafLight);
    return v;
  },
  settings() { // a standing gear with a wooden hub
    const v = new VoxelSet();
    for (let x = -7; x <= 7; x++) for (let y = -7; y <= 7; y++) {
      const r = Math.hypot(x, y), a = Math.atan2(y, x), tooth = Math.floor(((a + Math.PI) / (2 * Math.PI)) * 16 + 0.5) % 2 === 0;
      if (r < 1.7) continue;
      if (r <= 4.7 || (tooth && r <= 6.6)) for (let z = 0; z <= 1; z++) v.set(x, y, z, r > 4.7 ? P.metalDark : P.metal);
    }
    for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1]]) v.set(x, y, 2, P.frame);
    return v;
  },
};

/* ── soft (rounded primitive) objects ───────────────────────────────── */
const std = (c, rough = 0.62) => new THREE.MeshStandardMaterial({ color: hex(c), roughness: rough });
function rb(g, w, h, d, r, c, x, y, z) { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 5, r), std(c)); m.position.set(x, y, z); g.add(m); return m; }
const soft = {
  diary() {
    const g = new THREE.Group();
    rb(g, 10, 0.9, 12, 0.42, '#78b98a', 5, 0.45, 6);
    rb(g, 9.2, 2.1, 11.2, 0.5, P.cream, 5.3, 1.9, 6);
    rb(g, 10, 0.9, 12, 0.42, '#78b98a', 5, 3.4, 6);
    rb(g, 1.4, 3.8, 12, 0.6, '#5f9e72', 0.5, 1.9, 6);
    rb(g, 4.6, 0.3, 3.4, 0.14, P.cream, 5.6, 3.95, 4.8);
    rb(g, 0.9, 0.2, 3.2, 0.1, P.apple, 6.5, 0.2, 12.4).rotation.x = 0.5;
    return g;
  },
  record() {
    const g = new THREE.Group();
    rb(g, 11, 10, 1.6, 0.7, P.cream, 5.5, 5, 1);
    rb(g, 11.2, 2.8, 2.2, 0.8, '#e08c7f', 5.5, 9.6, 1.2);
    for (const x of [2.6, 8.4]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.24, 10, 24), std(P.metalDark, 0.4)); t.position.set(x, 11.3, 1.2); t.rotation.y = Math.PI / 2; g.add(t); }
    const days = [[2.5, 6.5, P.roofGreen], [5.5, 6.5, P.roofOrange], [8.5, 4.3, P.water], [3.4, 2.2, P.roofPink], [6.4, 2.2, P.roofGreen]];
    for (const x of [2.5, 5.5, 8.5]) for (const y of [2.2, 4.3, 6.5]) {
      const d = days.find(([a, b]) => Math.abs(a - x) < 1.2 && Math.abs(b - y) < 0.2);
      rb(g, 1.9, 1.5, 0.5, 0.24, d ? d[2] : '#e7dcc4', d ? d[0] : x, y, 1.95);
    }
    rb(g, 5, 0.7, 3, 0.3, P.frame, 5.5, 0.35, -1.2);
    return g;
  },
  collection() {
    const g = new THREE.Group();
    rb(g, 8, 5.4, 7, 0.6, P.cream, 4.5, 2.7, 3.5);
    for (const s of [-1, 1]) { const r = rb(g, 6.2, 0.9, 8.6, 0.42, P.roof, 4.5 + s * 2.2, 7.1, 3.5); r.rotation.z = -s * 0.72; }
    rb(g, 1.6, 3, 1.6, 0.35, P.brick, 6.6, 8.6, 2.4);
    rb(g, 2, 3.2, 0.6, 0.3, P.doorWood, 2.6, 1.7, 7.1);
    rb(g, 2, 2, 0.6, 0.3, P.glass, 6.2, 3, 7.1);
    return g;
  },
  stats() {
    const g = new THREE.Group();
    rb(g, 11, 1, 5, 0.45, P.deck, 5.5, 0.5, 2.5);
    rb(g, 2.2, 3.2, 2.6, 0.55, P.water, 2, 2.6, 2.5);
    rb(g, 2.2, 5.2, 2.6, 0.55, P.roofOrange, 5, 3.6, 2.5);
    rb(g, 2.6, 7.6, 2.8, 0.6, P.roofGreen, 8.4, 4.8, 2.5);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2, 10), std(P.trunk)); stem.position.set(8.4, 9.5, 2.5); g.add(stem);
    for (const [x, rot, c] of [[7.2, 0.6, P.leafLight], [9.6, -0.6, P.leaf]]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), std(c)); l.scale.set(1.5, 0.55, 0.9); l.position.set(x, 10.4, 2.5); l.rotation.z = rot; g.add(l);
    }
    return g;
  },
  settings() {
    const s = new THREE.Shape(), teeth = 8;
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2, r = i % 4 < 2 ? 6.2 : 4.8;
      i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, 1.9, 0, Math.PI * 2, true); s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.4, bevelSegments: 5, curveSegments: 32 });
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, std(P.metal, 0.45)));
    const hub = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.55, 14, 36), std(P.frame)); hub.position.z = 1.8; g.add(hub);
    return g;
  },
};

/* ── renderer: village lighting, a slightly more frontal 3/4 view for legibility ── */
const ICON_DIR = new THREE.Vector3(0.62, 0.72, 1).normalize();
function makeStage(antialias) {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias, preserveDrawingBuffer: true });
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.08; r.setPixelRatio(1);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#e4f2ff', '#d9b98f', 2.0));
  const sun = new THREE.DirectionalLight('#fff1da', 2.2); sun.position.set(-14, 34, 22); scene.add(sun);
  const fill = new THREE.DirectionalLight('#cfe4ff', 0.45); fill.position.set(30, 10, -10); scene.add(fill);
  return { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 500) };
}
const sharp = makeStage(true), crisp = makeStage(false);

function snap(stage, obj, size) {
  const { r, scene, cam } = stage;
  scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3());
  cam.position.copy(c).addScaledVector(ICON_DIR, 100); cam.lookAt(c); cam.updateMatrixWorld();
  let half = 0; const p = new THREE.Vector3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    p.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); half = Math.max(half, Math.abs(p.x), Math.abs(p.y - 0));
  }
  // centre vertically in view space too (objects are taller on one side in a 3/4 view)
  const ys = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) ys.push(p.set(x, y, z).applyMatrix4(cam.matrixWorldInverse).y);
  const yc = (Math.min(...ys) + Math.max(...ys)) / 2;
  half *= 1.06;
  Object.assign(cam, { left: -half, right: half, top: half + yc, bottom: -half + yc }); cam.updateProjectionMatrix();
  r.setSize(size, size, false); r.render(scene, cam);
  scene.remove(obj);
  return r.domElement;
}

// pixel finish: hard alpha, then a 1px warm-ink outline around the silhouette
function pixelize(src, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const ctx = cv.getContext('2d'); ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, size, size), d = img.data, solid = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) { solid[i] = d[i * 4 + 3] > 110 ? 1 : 0; d[i * 4 + 3] = solid[i] ? 255 : 0; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; if (solid[i]) continue;
    if ((x > 0 && solid[i - 1]) || (x < size - 1 && solid[i + 1]) || (y > 0 && solid[i - size]) || (y < size - 1 && solid[i + size]))
      d.set([74, 66, 57, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

const voxMat = voxelMaterial();
const voxObj = (n) => { const m = voxelMesh(vox[n](), voxMat); m.castShadow = m.receiveShadow = false; return m; };
export function renderIcons() {
  const out = { pixel: {}, voxel: {}, soft: {} };
  for (const n of NAMES) {
    out.pixel[n] = pixelize(snap(crisp, voxObj(n), 40), 40);
    out.voxel[n] = snap(sharp, voxObj(n), 192).toDataURL();
    out.soft[n] = snap(sharp, soft[n](), 192).toDataURL();
  }
  return out;
}
