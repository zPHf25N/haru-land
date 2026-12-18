import * as THREE from 'three';
import { hash3 } from './voxels.js';

// Turns a VoxelSet into one BufferGeometry:
// - faces hidden by a neighbour are skipped (cheap even for thousands of blocks)
// - soft per-vertex ambient occlusion in concave corners
// - colour is picked per 3x3x3 patch (not per block) so flat areas read as one smooth surface
// - each face knows which of its edges are real outer edges (`emask`); only those get a soft bevel,
//   so coplanar blocks merge visually while the stepped voxel silhouette stays crisp
const AO = [0.74, 0.84, 0.93, 1];

export function meshVoxels(set, { jitter = 0.012, aoFrom = set, cullFrom = aoFrom, patch = 3 } = {}) {
  const pos = [], nor = [], col = [], fuv = [], emask = [], idx = [];
  const c = new THREE.Color(), tmp = new THREE.Color();
  const solid = (x, y, z) => aoFrom.has(x, y, z);
  const cull = (x, y, z) => cullFrom.has(x, y, z);
  for (const v of set) {
    const palette = Array.isArray(v.c) ? v.c : [v.c];
    c.set(palette[Math.floor(hash3(Math.floor(v.x / patch), Math.floor(v.y / patch), Math.floor(v.z / patch), 7) * palette.length)]);
    const j = 1 + (hash3(v.x, v.y, v.z, 3) - 0.5) * 2 * jitter;
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const n = [0, 0, 0]; n[a] = s;
      if (cull(v.x + n[0], v.y + n[1], v.z + n[2])) continue;
      const b = (a + 1) % 3, cc = (a + 2) % 3;
      // An edge is "outer" when the block next to us along that side is missing (convex corner).
      const open = (axis, dir) => { const p = [v.x, v.y, v.z]; p[axis] += dir; return solid(...p) ? 0 : 1; };
      const m = [open(b, -1), open(b, 1), open(cc, -1), open(cc, 1)];
      const corners = s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]];
      const base = pos.length / 3, ao = [];
      for (const [ub, uc] of corners) {
        const p = [v.x, v.y, v.z]; p[a] += s > 0 ? 1 : 0; p[b] += ub; p[cc] += uc;
        pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
        const q = [v.x + n[0], v.y + n[1], v.z + n[2]];
        const o1 = [...q], o2 = [...q], o3 = [...q];
        o1[b] += ub ? 1 : -1; o2[cc] += uc ? 1 : -1; o3[b] += ub ? 1 : -1; o3[cc] += uc ? 1 : -1;
        const s1 = solid(...o1), s2 = solid(...o2), s3 = solid(...o3);
        const level = s1 && s2 ? 0 : 3 - (s1 + s2 + s3);
        ao.push(level);
        tmp.copy(c).multiplyScalar(AO[level] * j);
        col.push(tmp.r, tmp.g, tmp.b);
        fuv.push(ub, uc);
        emask.push(...m);
      }
      if (ao[0] + ao[2] > ao[1] + ao[3]) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('fuv', new THREE.Float32BufferAttribute(fuv, 2));
  g.setAttribute('emask', new THREE.Float32BufferAttribute(emask, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// Soft toy-like material: matte, with a gentle bevel (thin light rim + slight falloff) on outer edges only.
export function voxelMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fuv;\nattribute vec4 emask;\nvarying vec2 vFuv;\nvarying vec4 vMask;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuv = fuv; vMask = emask;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFuv;\nvarying vec4 vMask;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ed = 1.0;
        if (vMask.x > 0.5) ed = min(ed, vFuv.x);
        if (vMask.y > 0.5) ed = min(ed, 1.0 - vFuv.x);
        if (vMask.z > 0.5) ed = min(ed, vFuv.y);
        if (vMask.w > 0.5) ed = min(ed, 1.0 - vFuv.y);
        float bevel = smoothstep(0.0, 0.16, ed);
        diffuseColor.rgb *= mix(1.06, 1.0, bevel) * mix(0.93, 1.0, smoothstep(0.0, 0.05, ed));`);
  };
  return m;
}

export function voxelMesh(set, material, opts) {
  const mesh = new THREE.Mesh(meshVoxels(set, opts), material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
