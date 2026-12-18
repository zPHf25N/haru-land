// Voxel data: a sparse set of unit cubes keyed by integer position.
// Models are plain VoxelSets so they can be composed, rotated and later reused by React Three Fiber.

export const hash3 = (x, y, z, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth-ish value noise on a coarse grid, used for lumpy foliage and grass patches.
export function noise3(x, y, z, cell = 2, seed = 0) {
  const fx = x / cell, fy = y / cell, fz = z / cell;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const tx = fx - x0, ty = fy - y0, tz = fz - z0;
  const s = (t) => t * t * (3 - 2 * t);
  let v = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    const w = (i ? s(tx) : 1 - s(tx)) * (j ? s(ty) : 1 - s(ty)) * (k ? s(tz) : 1 - s(tz));
    v += w * hash3(x0 + i, y0 + j, z0 + k, seed);
  }
  return v;
}

export class VoxelSet {
  constructor() { this.map = new Map(); }
  static key(x, y, z) { return `${x},${y},${z}`; }
  // c is a palette entry: an array of hex colours, one picked per voxel for natural variation.
  set(x, y, z, c) { this.map.set(VoxelSet.key(x, y, z), { x, y, z, c }); return this; }
  del(x, y, z) { this.map.delete(VoxelSet.key(x, y, z)); return this; }
  has(x, y, z) { return this.map.has(VoxelSet.key(x, y, z)); }
  get(x, y, z) { return this.map.get(VoxelSet.key(x, y, z)); }
  box(x0, y0, z0, x1, y1, z1, c) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++)
      this.set(x, y, z, typeof c === 'function' ? c(x, y, z) : c);
    return this;
  }
  // Copy another set in, offset and turned by quarter turns around Y.
  add(other, ox = 0, oy = 0, oz = 0, quarter = 0) {
    for (const v of other) {
      let { x, z } = v;
      for (let q = 0; q < ((quarter % 4) + 4) % 4; q++) [x, z] = [-z, x];
      this.set(x + ox, v.y + oy, z + oz, v.c);
    }
    return this;
  }
  get size() { return this.map.size; }
  [Symbol.iterator]() { return this.map.values(); }
}
