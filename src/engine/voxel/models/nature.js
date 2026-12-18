import { VoxelSet, hash3, noise3, rng } from '../lib/voxels.js';
import { P } from '../lib/palette.js';

const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Round, lumpy apple tree. Trunk is 2x2 at x,z 0..1 with little roots; ground at y = 0.
export function appleTree({ seed = 1, r = 4.6, trunk = 4, apples = 6 } = {}) {
  const v = new VoxelSet(), rand = rng(seed);
  for (let y = 1; y <= trunk + 1; y++) v.box(0, y, 0, 1, y, 1, P.trunk);
  for (const [x, z] of [[-1, 0], [2, 1], [1, -1], [0, 2]]) if (rand() < 0.8) v.set(x, 1, z, P.trunk);
  const cy = trunk + r * 0.9;
  const R = Math.ceil(r + 1);
  const leaves = new VoxelSet();
  for (let x = 1 - R; x <= R; x++) for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let z = 1 - R; z <= R; z++) {
    const dx = x + 0.5 - 1, dy = (y + 0.5 - cy) * 1.12, dz = z + 0.5 - 1;
    const d = Math.hypot(dx, dy, dz) + (noise3(x, y, z, 3, seed) - 0.5) * 0.7; // soft, mostly round
    if (d > r) continue;
    const up = dy / r;
    leaves.set(x, y, z, up > 0.5 ? P.leafLight : up < -0.4 ? P.leafDark : P.leaf);
  }
  // apples: exposed side blocks around the middle band, spread apart
  const spots = [...leaves].filter((b) => {
    const up = (b.y + 0.5 - cy) / r;
    return up > -0.5 && up < 0.5 && N6.some(([a, c, e]) => !leaves.has(b.x + a, b.y + c, b.z + e)) && Math.hypot(b.x - 0.5, b.z - 0.5) > r - 1.6;
  });
  const picked = [];
  for (const s of spots.sort((a, b) => hash3(a.x, a.y, a.z, seed + 1) - hash3(b.x, b.y, b.z, seed + 1))) {
    if (picked.length >= apples) break;
    if (picked.every((p) => Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > 3.2)) picked.push(s);
  }
  // Apples sit one block proud of the leaves (on the most horizontal open side) so they read from any angle.
  for (const p of picked) {
    const out = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].filter(([a, , e]) => !leaves.has(p.x + a, p.y, p.z + e))
      .sort(([a, , e], [b, , f]) => (b * (p.x - 0.5) + f * (p.z - 0.5)) - (a * (p.x - 0.5) + e * (p.z - 0.5)))[0];
    p.c = P.apple;
    if (out) leaves.set(p.x + out[0], p.y, p.z + out[2], P.apple);
  }
  v.add(leaves);
  return v;
}

// Small round shrub (a "lollipop" tree) for filling corners.
export function shrub({ seed = 2, r = 2.2 } = {}) {
  const v = new VoxelSet();
  v.box(0, 1, 0, 0, 2, 0, P.trunk);
  for (let x = -3; x <= 3; x++) for (let y = 2; y <= 7; y++) for (let z = -3; z <= 3; z++) {
    const d = Math.hypot(x, (y - 4) * 1.15, z) + (noise3(x, y, z, 2, seed) - 0.5);
    if (d <= r) v.set(x, y, z, y >= 5 ? P.leafLight : P.leaf);
  }
  return v;
}

export function bush({ seed = 3, size = 2 } = {}) {
  const v = new VoxelSet();
  for (let x = 0; x < size; x++) for (let z = 0; z < size; z++) v.set(x, 1, z, P.leafDark);
  for (let x = 0; x < size; x++) for (let z = 0; z < size; z++) if (hash3(x, 2, z, seed) < 0.6) v.set(x, 2, z, P.leaf);
  if (size > 2) v.set(1, 3, 1, P.leafLight);
  if (hash3(0, 0, 0, seed) < 0.5) v.set(size, 1, Math.floor(size / 2), P.leaf);
  return v;
}

// Flower: short stem with a small cross of petals and a centre. kind: 'pink' | 'yellow'
export function flower({ kind = 'pink' } = {}) {
  const v = new VoxelSet(), petal = kind === 'pink' ? P.pink : P.yellow;
  v.set(0, 1, 0, P.grassDark);
  v.set(0, 2, 0, kind === 'pink' ? P.yellow : P.white);
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) v.set(x, 2, z, petal);
  v.set(1, 1, 1, P.grassLight);
  return v;
}

export function tinyFlower({ kind = 'yellow' } = {}) {
  return new VoxelSet().set(0, 1, 0, P.grassDark).set(0, 2, 0, kind === 'pink' ? P.pink : P.yellow);
}

export function rock({ big = false } = {}) {
  const v = new VoxelSet().box(0, 1, 0, big ? 2 : 1, 1, 1, P.stone).set(0, 2, 0, P.stoneLight);
  if (big) v.set(1, 2, 0, P.stone).set(1, 2, 1, P.stoneLight);
  return v;
}

// Picket fence along +x: posts every 2 blocks, one rail.
export function fence({ length = 5 } = {}) {
  const v = new VoxelSet();
  for (let x = 0; x < length; x++) {
    if (x % 2 === 0) { v.set(x, 1, 0, P.fence); v.set(x, 2, 0, P.fence); v.set(x, 3, 0, P.fence); }
    else v.set(x, 2, 0, P.fence);
  }
  return v;
}

export const tuft = () => new VoxelSet().set(0, 1, 0, P.grassLight);
