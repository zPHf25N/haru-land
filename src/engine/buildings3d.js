import * as THREE from 'three';
import { P } from './voxel/lib/palette.js';
import { library, gym, park, cafe } from './voxel/models/buildings.js';

// Growth buildings in the village's A style: the voxel models (voxel-village/models/buildings.js, Lv.1–3) are kept as the
// shape source, but drawn as flat-faced toon blocks (same 3-band ramp as the village) in the village's warm palette,
// at a block size that puts their silhouettes next to the house at a matching scale.
export const VOXEL = 0.42;
const MODELS = { library, gym, park, cafe };

// voxel-village palette → the village palette (stylized-camera/scene.js PAL): warmer, less saturated
const COG = {
  cream: '#f0e3c6', creamDark: '#e6d6b4', plinth: '#d8cbb0', white: '#f6efe0', whiteShade: '#e2d9c6',
  roof: '#c4704f', roofDark: '#a95d42', roofGreen: '#86a565', roofOrange: '#d08a4e', roofPink: '#d98a86',
  glass: '#8fb4bd', doorWood: '#8c5c3e', frame: '#6f4c37', fence: '#c9a979', deck: '#c9a172', court: '#e0b282',
  metal: '#a9a9a6', metalDark: '#6e6764', bookCover: '#c96a5a', coffee: '#7a5539', yellow: '#f3dd9a', pink: '#f1b4a0',
  water: '#57c4bd', path: '#dcc296', stone: '#b3aa9c', stoneLight: '#c8c0b2', brick: '#b5785a',
  grass: '#a9c47c', grassDark: '#94b06c', grassLight: '#c2d48e', dirt: '#b99470', dirtDark: '#a07f5e',
  leaf: '#72a05c', leafLight: '#a6bb5f', leafDark: '#4f8a78', trunk: '#7a5539', apple: '#c4704f', blush: '#e9c2d8',
};
const REMAP = new Map(Object.entries(COG).map(([k, c]) => [P[k], c]));

// face table: normal + (u, v) with u × v = normal, so every quad winds counter-clockwise seen from outside
const FACES = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
];
export function meshFlat(set) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const v of set) {
    c.set(REMAP.get(v.c) ?? (Array.isArray(v.c) ? v.c[0] : v.c));
    for (const [n, u, w] of FACES) {
      if (set.has(v.x + n[0], v.y + n[1], v.z + n[2])) continue; // hidden face
      const b = [v.x + Math.max(0, n[0]), v.y + Math.max(0, n[1]), v.z + Math.max(0, n[2])];
      const q = [b, b.map((x, i) => x + u[i]), b.map((x, i) => x + u[i] + w[i]), b.map((x, i) => x + w[i])];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(...n); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// the Lv.3 footprint fixes each building's anchor, so it does not shift on the plot as it grows
const anchors = {};
function anchor(type) {
  if (anchors[type]) return anchors[type];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const v of MODELS[type]({ level: 3 })) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x + 1); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z + 1); }
  return (anchors[type] = [(x0 + x1) / 2, (z0 + z1) / 2]);
}

// model levels stop at 3 (backend level is uncapped); shortcut: add Lv.4+ pieces in voxel models when designed
export function buildingMesh(type, level, mat) {
  const [ax, az] = anchor(type), m = new THREE.Mesh(meshFlat(MODELS[type]({ level: Math.min(3, Math.max(1, level)) })), mat);
  m.scale.setScalar(VOXEL);
  m.position.set(-ax * VOXEL, -VOXEL + 0.03, -az * VOXEL); // voxel layer 0 (paths, water, mats) lies just on the ground
  m.castShadow = m.receiveShadow = true;
  return m;
}

// a locked area under low cloud: soft faceted puffs that clear when the area opens
export function cloudField([x0, z0, x1, z1], K, groundY, seed = 1) {
  const g = new THREE.Group(), mat = K.mat('#f6f1e7');
  const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  let i = 0;
  for (let x = x0; x <= x1; x += 3.2) for (let z = z0; z <= z1; z += 3.2, i++) {
    const cx = x + (rnd(i, 1) - 0.5) * 2.4, cz = z + (rnd(i, 2) - 0.5) * 2.4, y = Math.max(0, groundY(cx, cz));
    for (let j = 0; j < 3; j++) {
      const r = 1.0 + rnd(i, 3 + j) * 0.9, geo = K.blob(r); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.position.set(cx + (j - 1) * r * 0.9, y + 0.25 + rnd(i, 6 + j) * 0.6, cz + (rnd(i, 9 + j) - 0.5) * 1.6);
      m.scale.y = 0.5; m.castShadow = true; g.add(m);
    }
  }
  return g;
}
