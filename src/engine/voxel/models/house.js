import { VoxelSet } from '../lib/voxels.js';
import { P } from '../lib/palette.js';

// Chibi cottage: short cream walls under a big stepped blue roof, door + windows framed in wood.
// Local space: x 0..8 (width), z 0..7 (depth), front (door) faces +z, ground at y = 0.
// `level` changes the look (Lv.2 adds a flower box and a lantern) so village growth can reuse it.
export function house({ level = 1 } = {}) {
  const v = new VoxelSet();
  const W = 9, D = 8, H = 5, F = D - 1; // F = front wall z
  gable(v, { W, D, H, roof: P.roof });
  // gable windows (front + back)
  for (const z of [0, F]) { v.set(4, H + 2, z, P.glass); v.set(4, H + 3, z, P.glass); }

  // chimney on the right slope
  for (let y = H + 3; y <= H + 7; y++) for (let z = 2; z <= 3; z++) v.set(6, y, z, y === H + 7 ? P.frame : P.brick);

  // door (2 wide) with a raised frame
  // door sits left so a strip of wall shows between it and the window
  for (let y = 1; y <= 3; y++) for (let x = 1; x <= 2; x++) v.set(x, y, F, P.doorWood);
  v.set(2, 2, F, P.yellow); // knob
  for (let y = 1; y <= 4; y++) { v.set(0, y, F + 1, P.frame); v.set(3, y, F + 1, P.frame); }
  for (let x = 1; x <= 2; x++) v.set(x, 4, F + 1, P.frame);
  // front window
  windowAt(v, (x, y) => [x, y, F], 6, 2, F + 1, 'z');
  // side window on the right wall (x = W-1), framed outward
  windowAt(v, (z, y) => [W - 1, y, z], 3, 2, W, 'x');
  // stone step
  for (let x = 0; x <= 3; x++) v.set(x, 1, F + 2, P.path);
  for (let x = 1; x <= 2; x++) v.set(x, 1, F + 3, P.path); // two-step stoop

  if (level >= 2) {
    for (let x = 5; x <= 8; x++) v.set(x, 1, F + 2, P.fence);
    v.set(6, 2, F + 2, P.pink); v.set(7, 2, F + 2, P.yellow);
    v.set(5, 4, F + 2, P.yellow); // lantern
  }
  return v;
}

// Walls + stepped gable roof (ridge along z, overhanging one block all round, second course so it reads chunky).
// Shared by every building; ox/oz offset it so wings and annexes reuse the same shape.
export function gable(v, { ox = 0, oz = 0, W, D, H, roof, wall = P.cream }) {
  const F = D - 1;
  for (let y = 1; y <= H; y++) for (let x = 0; x < W; x++) for (let z = 0; z < D; z++)
    if (x === 0 || x === W - 1 || z === 0 || z === F) v.set(ox + x, y, oz + z, wall);
  for (let k = 0; ; k++) {
    const xl = k - 1, xr = W - k, y = H + 1 + k;
    if (xl > xr) break;
    for (let x = k; x <= W - 1 - k; x++) { v.set(ox + x, y, oz, wall); v.set(ox + x, y, oz + F, wall); } // gable fill
    for (let z = -1; z <= D; z++) {
      v.set(ox + xl, y, oz + z, roof); v.set(ox + xr, y, oz + z, roof);
      if (k > 0 && xl + 1 < xr) { v.set(ox + xl + 1, y, oz + z, roof); v.set(ox + xr - 1, y, oz + z, roof); }
    }
  }
  return v;
}

// 2x2 glass pane at (a..a+1, y..y+1) in the wall plane, with a frame one block proud of the wall.
export function windowAt(v, wall, a, y, out, axis) {
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) v.set(...wall(a + i, y + j), P.glass);
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) {
    if (i >= 0 && i <= 1 && j >= 0 && j <= 1) continue;
    const [x, yy, z] = wall(a + i, y + j);
    axis === 'z' ? v.set(x, yy, out, P.frame) : v.set(out, yy, z, P.frame);
  }
}
