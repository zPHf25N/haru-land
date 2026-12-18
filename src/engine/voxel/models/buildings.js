import { VoxelSet, noise3 } from '../lib/voxels.js';
import { P } from '../lib/palette.js';
import { appleTree, flower, tinyFlower } from './nature.js';

// Growth buildings. Same soft-voxel blocks and palette as the home, but each has its own architecture,
// so the silhouette alone says what it is (the home keeps the only steep gable):
//   library = wide symmetric hall on a plinth, columns, low pediment · gym = low flat-roofed box, glass strip
//   cafe = shopfront with show window, striped awning, flat roof with a cup on top · park = pond, winding walk, bench
// Local space: front faces +z (camera side), y = 0 is the ground layer (paint), structures start at y = 1.
// shortcut: looks stop changing after Lv.3 (backend level is uncapped); add Lv.4+ pieces when the design needs them.

const shell = (v, x0, x1, y0, y1, z0, z1, c) => { // hollow box: walls only
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++)
    if (x === x0 || x === x1 || z === z0 || z === z1) v.set(x, y, z, c);
};
const lamp = (v, x, z, y0 = 1, h = 3) => { for (let y = y0; y < y0 + h; y++) v.set(x, y, z, P.frame); v.set(x, y0 + h, z, P.yellow); };
// bench facing +z: seat at z, backrest at z - 1
const bench = (v, x, z, len = 3) => { for (let i = 0; i < len; i++) v.set(x + i, 1, z, P.doorWood).set(x + i, 2, z - 1, P.frame); v.set(x, 1, z - 1, P.frame).set(x + len - 1, 1, z - 1, P.frame); };
const stripes = (x) => (x % 2 ? P.white : P.roofPink);

// 도서관 (study) — wide, symmetric public hall: 2-high plinth, front steps, four columns, tall windows, low green pediment.
// Lv2 outdoor reading nook (bench under a parasol, book stack), Lv3 separate reading room.
export function library({ level = 1 } = {}) {
  const v = new VoxelSet(), W = 13; // x 0..12, centre x = 6
  v.box(-1, 1, -1, W, 2, 8, P.plinth);
  v.box(2, 1, 9, W - 3, 1, 9, P.plinth); // wide step
  shell(v, 0, W - 1, 3, 8, 0, 5, P.cream); // hall
  for (let y = 3; y <= 6; y++) for (let x = 5; x <= 7; x++) v.set(x, y, 5, P.doorWood);
  v.set(6, 7, 5, P.glass); v.set(7, 4, 5, P.yellow); // fanlight + knob
  for (const x of [2, 3, 9, 10]) for (let y = 4; y <= 7; y++) v.set(x, y, 5, P.glass); // tall front windows
  for (const z of [2, 3]) for (let y = 4; y <= 7; y++) v.set(W - 1, y, z, P.glass).set(0, y, z, P.glass);
  for (const x of [1, 4, 8, 11]) for (let y = 3; y <= 8; y++) v.set(x, y, 7, P.white); // portico columns
  v.box(-1, 9, -1, W, 9, 9, P.cream); // cornice
  // low pediment: steps 2 blocks in per course (the home steps 1), cream triangle framed in green
  for (let k = 0; ; k++) {
    const xl = 2 * k - 1, xr = W - 2 * k, y = 10 + k;
    if (xl > xr) break;
    for (let x = xl; x <= xr; x++) for (let z = -1; z <= 9; z++) v.set(x, y, z, z === 9 && x > xl + 1 && x < xr - 1 ? P.cream : P.roofGreen);
  }
  // open book in the pediment
  for (let x = 4; x <= 8; x++) v.set(x, 10, 10, P.bookCover);
  v.set(4, 11, 10, P.bookCover).set(5, 11, 10, P.white).set(6, 11, 10, P.bookCover).set(7, 11, 10, P.whiteShade).set(8, 11, 10, P.bookCover);
  if (level >= 2) {
    bench(v, 15, 8);
    for (let y = 1; y <= 4; y++) v.set(16, y, 6, P.frame); // parasol
    for (let x = 14; x <= 18; x++) for (let z = 5; z <= 8; z++) if (!((x === 14 || x === 18) && (z === 5 || z === 8))) v.set(x, 5, z, x % 2 ? P.cream : P.roofGreen);
    v.set(18, 1, 8, P.bookCover).set(18, 2, 8, P.roofGreen).set(18, 3, 8, P.yellow); // book stack
    lamp(v, -1, 8, 3, 2); lamp(v, W, 8, 3, 2); // lamps on the plinth corners
  }
  if (level >= 3) {
    shell(v, 14, 18, 1, 5, 0, 3, P.cream); // reading room: flat-roofed, all glass at the front
    for (let x = 15; x <= 17; x++) for (let y = 2; y <= 4; y++) v.set(x, y, 3, P.glass);
    v.box(13, 6, -1, 19, 6, 4, P.roofGreen);
  }
  return v;
}

// 체육관 (exercise) — low, wide box with a flat overhanging roof, a long glass strip, glass doors under a canopy,
// dumbbell on the fascia, skylights on the roof. Lv2 outdoor workout corner, Lv3 mini basketball court.
export function gym({ level = 1 } = {}) {
  const v = new VoxelSet(), W = 14, D = 9, H = 6, F = D - 1;
  shell(v, 0, W - 1, 1, H, 0, F, P.cream);
  for (let x = 1; x <= 8; x++) for (let y = 1; y <= 3; y++) v.set(x, y, F, x === 3 || x === 6 ? P.metal : P.glass); // glass strip + mullions
  for (let x = 10; x <= 12; x++) for (let y = 1; y <= 3; y++) v.set(x, y, F, x === 11 ? P.metal : P.glass); // glass doors
  for (let z = 1; z <= 7; z++) for (let y = 2; y <= 3; y++) v.set(W - 1, y, z, z === 4 ? P.metal : P.glass); // side glass
  for (let x = 9; x <= 13; x++) for (let z = F + 1; z <= F + 2; z++) v.set(x, 4, z, P.roofOrange); // entrance canopy
  // dumbbell on the fascia: big plates, collars, bar
  for (const x of [2, 7]) for (let y = 4; y <= 6; y++) v.set(x, y, F + 1, P.metalDark);
  v.set(3, 5, F + 1, P.metalDark).set(6, 5, F + 1, P.metalDark).set(4, 5, F + 1, P.metal).set(5, 5, F + 1, P.metal);
  v.box(-1, H + 1, -1, W, H + 1, D, P.roofOrange); // flat roof
  v.box(3, H + 2, 2, 4, H + 2, 5, P.glass).box(9, H + 2, 2, 10, H + 2, 5, P.glass); // skylights
  if (level >= 2) {
    for (let x = 15; x <= 18; x++) for (let z = 2; z <= 7; z++) v.set(x, 0, z, P.roofOrange); // rubber mat
    for (let y = 1; y <= 4; y++) v.set(15, y, 4, P.metal).set(18, y, 4, P.metal);
    v.set(16, 4, 4, P.metalDark).set(17, 4, 4, P.metalDark); // pull-up bar
    v.set(16, 1, 6, P.doorWood).set(17, 1, 6, P.doorWood); // bench
  }
  if (level >= 3) {
    for (let x = 0; x <= 9; x++) for (let z = F + 2; z <= F + 5; z++) v.set(x, 0, z, x === 5 ? P.white : P.court); // court + centre line
    for (let y = 1; y <= 4; y++) v.set(-1, y, F + 4, P.metal);
    v.box(-1, 4, F + 3, -1, 5, F + 4, P.white).set(0, 4, F + 4, P.roofOrange); // backboard + rim
  }
  return v;
}

// 공원 (rest) — a quiet corner: pond with a wobbly shore, a walk that winds past it to a bench under a tree.
// Lv2 arched wooden bridge + lamp, Lv3 small pavilion (정자).
export function park({ level = 1 } = {}) {
  const v = new VoxelSet();
  const pond = (x, z) => ((x - 6.5) / 5.3) ** 2 + ((z - 3.8) / 3) ** 2 + (noise3(x, 0, z, 2, 7) - 0.5) * 0.8 <= 1;
  for (let x = 0; x <= 13; x++) for (let z = 0; z <= 7; z++) if (pond(x, z)) v.set(x, 0, z, P.water);
  const walk = [[13, -1], [14, -1], [14, 0], [15, 0], [15, 1], [16, 1], [16, 2], [17, 2], [17, 3], [18, 3], [17, 4], [18, 4], [17, 5], [18, 5], [17, 6], [18, 6]];
  for (const [x, z] of walk) if (!pond(x, z)) v.set(x, 0, z, P.path);
  bench(v, 19, 3);
  v.add(appleTree({ seed: 31, r: 3.2, trunk: 3, apples: 0 }), 24, 0, 0);
  v.add(flower({ kind: 'pink' }), 12, 0, 7).add(tinyFlower({ kind: 'yellow' }), 1, 0, -1);
  if (level >= 2) {
    // arched bridge across the narrow middle, with a short walk from the main path
    for (let z = -1; z <= 8; z++) { const y = z <= 0 || z >= 7 ? 1 : 2; v.set(5, y, z, P.deck).set(6, y, z, P.deck); }
    for (const x of [4, 7]) for (let z = 1; z <= 6; z++) if (z === 1 || z === 6) v.set(x, 2, z, P.frame).set(x, 3, z, P.frame); else v.set(x, 3, z, P.frame);
    v.set(5, 0, -2, P.path).set(6, 0, -2, P.path);
    lamp(v, 15, 4);
  }
  if (level >= 3) {
    v.box(19, 1, 5, 23, 1, 8, P.deck); // pavilion deck, posts and a stepped green roof
    for (const [x, z] of [[19, 5], [23, 5], [19, 8], [23, 8]]) for (let y = 2; y <= 4; y++) v.set(x, y, z, P.frame);
    v.box(18, 5, 4, 24, 5, 9, P.roofGreen).box(19, 6, 5, 23, 6, 8, P.roofGreen).box(20, 7, 6, 22, 7, 7, P.roofGreen).set(21, 8, 6, P.frame).set(21, 8, 7, P.frame);
  }
  return v;
}

// 카페 (social) — street shopfront: pink base course, wide show window, striped awning sloping out,
// flat roof with a pink cornice and a coffee cup standing on top, tables out front.
// Lv2 terrace extends with a parasol table and planters, Lv3 small side room.
export function cafe({ level = 1 } = {}) {
  const v = new VoxelSet(), W = 10, D = 7, H = 6, F = D - 1;
  shell(v, 0, W - 1, 1, H, 0, F, P.cream);
  for (let x = 0; x < W; x++) v.set(x, 1, F, P.roofPink); for (let z = 0; z < D; z++) v.set(0, 1, z, P.roofPink).set(W - 1, 1, z, P.roofPink); // base course
  for (let x = 1; x <= 5; x++) for (let y = 2; y <= 4; y++) v.set(x, y, F, P.glass); // show window
  for (let x = 7; x <= 8; x++) for (let y = 1; y <= 3; y++) v.set(x, y, F, P.doorWood);
  v.set(7, 2, F, P.yellow);
  for (let x = 0; x < W; x++) v.set(x, 5, F + 1, stripes(x)).set(x, 4, F + 2, stripes(x)); // awning
  v.box(-1, H + 1, -1, W, H + 1, D, P.roofPink); // cornice
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (x === 0 || x === W - 1 || z === 0 || z === F) v.set(x, H + 2, z, P.cream); // parapet
  // a big coffee cup standing on the roof: white mug, coffee showing on top, handle toward the camera side
  v.box(3, H + 3, 2, 6, H + 5, 4, P.white).box(4, H + 5, 3, 5, H + 5, 3, P.coffee);
  v.set(7, H + 4, 3, P.white).set(7, H + 3, 3, P.white).set(3, H + 2, 3, P.white);
  v.box(2, H + 2, 2, 7, H + 2, 4, P.whiteShade); // saucer
  // terrace
  for (let x = -1; x <= W; x++) for (let z = F + 1; z <= F + 4; z++) v.set(x, 0, z, P.deck);
  v.set(4, 1, F + 3, P.frame).set(4, 2, F + 3, P.white).set(3, 1, F + 3, P.pink).set(5, 1, F + 3, P.pink);
  if (level >= 2) {
    for (let x = -1; x <= W; x++) for (let z = F + 5; z <= F + 6; z++) v.set(x, 0, z, P.deck);
    v.set(0, 1, F + 5, P.frame).set(0, 2, F + 5, P.white).set(-1, 1, F + 5, P.pink).set(1, 1, F + 5, P.pink);
    v.set(0, 3, F + 5, P.frame).set(0, 4, F + 5, P.frame);
    for (let x = -1; x <= 1; x++) for (let z = F + 4; z <= F + 6; z++) if (x === 0 || z === F + 5) v.set(x, 5, z, x === 0 && z === F + 5 ? P.white : P.roofPink); // round parasol
    v.set(0, 6, F + 5, P.roofPink);
    v.set(7, 1, F + 5, P.frame).set(7, 2, F + 5, P.white).set(8, 1, F + 5, P.pink); // second table
    for (const x of [-1, W]) v.set(x, 1, F + 1, P.fence).set(x, 2, F + 1, P.pink); // planters
  }
  if (level >= 3) {
    shell(v, -3, -1, 1, 4, 1, 5, P.cream); // small side room with its own awning
    v.set(-2, 2, 5, P.glass).set(-2, 3, 5, P.glass);
    v.box(-4, 5, 0, -1, 5, 6, P.roofPink);
    for (let x = -3; x <= -1; x++) v.set(x, 4, 6, stripes(x + 4));
  }
  return v;
}
