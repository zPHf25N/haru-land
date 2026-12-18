import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildScene, PADS } from './scene.js';
import { buildingMesh, cloudField } from './buildings3d.js';

// HARU LAND world layer: style A (Coggly-led) test village, rendered as stable pixel art, with
//  - camera modes Smooth / Hybrid (from stylized-camera), Hybrid's rest pose written back into the input camera
//  - flights: one cubic Hermite curve per channel (look-at, azimuth, elevation, log-zoom) through any number of keys
//  - continuous time of day; sprite-like animation stepped at 12 fps (scene.js)
// The DOM UI lives on top; nothing here touches text.
const DEG = Math.PI / 180, ANGLE = 0.5 * DEG, ZOOM_STEPS = 12, VIEW = 26, DIST = 120;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v3 = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a));

// building plots: the house in the starter village; the growth buildings stand in the area the backend assigns them
export const PLOTS = {
  home: { name: '집', at: [0, 2.2, 0.4], area: 'starter' },
  library: { name: '도서관', at: [PADS.library[0], 0, PADS.library[1]], act: 'study', area: 'east_01' },
  cafe: { name: '카페', at: [PADS.cafe[0], 0, PADS.cafe[1]], act: 'social', area: 'south_01' },
  gym: { name: '체육관', at: [PADS.gym[0], 0, PADS.gym[1]], act: 'exercise', area: 'east_01' },
  park: { name: '공원', at: [PADS.park[0], 0, PADS.park[1]], act: 'rest', area: 'east_01' },
};
// areas: where the camera may look (bounds = x0, z0, x1, z1 of the look-at point) and what cloud covers while locked
export const AREAS = {
  starter: { name: '시작 마을', bounds: [-7, -5, 13, 13], center: [2.5, 0, 3.5] },
  east_01: { name: '동쪽 들판', bounds: [12, -13, 34, 10], center: [24, 0, -1], cloud: [18, -20, 44, 12] },
  south_01: { name: '남쪽 언덕', bounds: [-7, 11, 15, 28], center: [1, 0, 20], cloud: [-16, 19, 15, 38] },
};

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.autoClear = false;
  const W = buildScene('A'), scene = W.scene, ground = scene.children[0], house = scene.children[1];
  console.assert(house.isGroup && house.children.length > 10, 'scene.children[1] should be the house');

  /* ── plot signs (toon + baked face normals, like the A kit) ── */
  const ramp = new THREE.DataTexture(new Uint8Array([70, 165, 255]), 3, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const toon = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp });
  const facet = (g) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return g; };
  // the door lamp sat just under the eaves, so the toon wrap painted its rings onto the roof in close-ups: move it out and down a little
  const doorLamp = scene.children.find((o) => o.isPointLight && Math.abs(o.position.x + 0.3) < 0.01); if (doorLamp) doorLamp.position.set(-0.4, 1.7, 3.9);
  const down = new THREE.Raycaster(), pickables = [[house, 'home']];
  const groundY = (x, z) => { down.set(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0)); return down.intersectObject(ground)[0]?.point.y ?? 0; };
  const slots = {}, bmat = W.K.mat('#ffffff', { vertexColors: true });
  for (const [id, p] of Object.entries(PLOTS)) {
    if (id === 'home') continue;
    const slot = new THREE.Group(), g = new THREE.Group(), y = groundY(p.at[0], p.at[2]); slot.position.set(p.at[0], y, p.at[2]); slot.rotation.y = PADS[id][3]; slot.add(g); // the whole plot (sign and building) faces its path
    slots[id] = { slot, sign: g, models: {}, y };
    const add = (geo, c, x, yy, z) => { const m = new THREE.Mesh(facet(geo), toon(c)); m.position.set(x, yy, z); m.castShadow = m.receiveShadow = true; g.add(m); };
    add(new THREE.BoxGeometry(0.22, 1.6, 0.22), '#6f4c37', 0, 0.8, 0);
    add(new THREE.BoxGeometry(1.5, 0.8, 0.14), '#d9b98a', 0, 1.45, 0.1);
    add(new THREE.BoxGeometry(1.2, 0.08, 0.02), '#8c5c3e', 0, 1.55, 0.18); add(new THREE.BoxGeometry(0.8, 0.08, 0.02), '#8c5c3e', -0.2, 1.35, 0.18);
    for (const [dx, dz] of [[-1.6, -1.2], [1.4, -1.5], [-1.3, 1.5], [1.6, 1.3]]) add(new THREE.BoxGeometry(0.12, 0.5, 0.12), '#8c6a4c', dx, 0.25, dz); // corner stakes of the plot
    scene.add(slot); pickables.push([slot, id]); p.at = [p.at[0], y + 1.6, p.at[2]];
  }

  for (const a of Object.values(AREAS)) if (a.cloud) { a.clouds = cloudField(a.cloud, W.K, groundY, a.cloud[0]); scene.add(a.clouds); }

  /* ── growth state from the backend (never computed here): home level, open areas, building levels ── */
  let bounds = [AREAS.starter.bounds];
  function setVillage(v) {
    W.setHomeLevel(v.homeLevel);
    for (const [code, a] of Object.entries(AREAS)) if (a.clouds) a.clouds.visible = !v.areas[code];
    for (const [code, g] of Object.entries(W.areaProps)) g.visible = !!v.areas[code];
    for (const [id, s] of Object.entries(slots)) {
      const b = v.buildings[id] || { level: 0, unlocked: false }, lv = b.unlocked ? Math.min(3, Math.max(1, b.level)) : 0;
      s.slot.visible = !!v.areas[PLOTS[id].area]; s.sign.visible = !lv;
      if (lv && !s.models[lv]) { s.models[lv] = buildingMesh(id, lv, bmat); s.slot.add(s.models[lv]); }
      for (const [l, m] of Object.entries(s.models)) m.visible = +l === lv;
      PLOTS[id].at[1] = s.y + (lv ? 3.4 : 1.6);
    }
    bounds = Object.keys(AREAS).filter((c) => c === 'starter' || v.areas[c]).map((c) => AREAS[c].bounds);
  }

  /* ── pixel pass (style A: flat colour + coloured silhouette outline) ── */
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(1, 1);
  const U = { tC: { value: rt.texture }, tD: { value: rt.depthTexture }, res: { value: new THREE.Vector2() }, span: { value: 1 }, thr: { value: 1 }, tint: { value: new THREE.Vector3(1, 1, 1) } };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tC, tD; uniform vec2 res; uniform float span, thr; uniform vec3 tint; varying vec2 vUv;
      float D(vec2 u){ return texture2D(tD, u).x * span; }
      void main(){
        vec2 px = 1.0 / res, uv = (floor(vUv * res) + 0.5) * px;
        vec3 c = texture2D(tC, uv).rgb * tint;
        float d = D(uv), far = max(max(D(uv + vec2(px.x, 0.)), D(uv - vec2(px.x, 0.))), max(D(uv + vec2(0., px.y)), D(uv - vec2(0., px.y))));
        if (far - d > thr && d < span * 0.999) c *= vec3(0.5, 0.44, 0.56);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /* ── input camera ── */
  const DIR = new THREE.Vector3(1, 0.86, 1.08).normalize(), HOME_T = new THREE.Vector3(2.5, 0, 3.5);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 300);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enablePan: true, screenSpacePanning: false, keyPanSpeed: 14, enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.6, minPolarAngle: 0.5, maxPolarAngle: 1.2, minZoom: 0.6, maxZoom: 2.8 });
  const sph = new THREE.Spherical(), off = new THREE.Vector3();
  const SPH0 = new THREE.Spherical().setFromVector3(DIR.clone().multiplyScalar(DIST));
  const HOME = { theta: SPH0.theta, phi: SPH0.phi, zoom: 1, target: HOME_T.clone() };
  const getPose = () => { sph.setFromVector3(off.copy(camera.position).sub(controls.target)); return { theta: sph.theta, phi: sph.phi, zoom: camera.zoom, target: controls.target.clone() }; };
  function setPose(p) {
    controls.target.copy(p.target); sph.set(DIST, p.phi, p.theta); camera.position.setFromSpherical(sph).add(p.target); camera.lookAt(p.target);
    camera.zoom = p.zoom; camera.updateProjectionMatrix();
  }
  const still = () => { controls._sphericalDelta.set(0, 0, 0); controls._panOffset.set(0, 0, 0); controls._scale = 1; }; // drop OrbitControls' leftover inertia
  setPose(HOME);
  controls.listenToKeyEvents(window);
  // panning stays inside the open areas: the look-at point is pulled back into the nearest open rectangle
  controls.addEventListener('change', () => {
    const t = controls.target; let bx = t.x, bz = t.z, bd = Infinity;
    for (const [x0, z0, x1, z1] of bounds) { const x = Math.min(x1, Math.max(x0, t.x)), z = Math.min(z1, Math.max(z0, t.z)), d = (x - t.x) ** 2 + (z - t.z) ** 2; if (d < bd) { bd = d; bx = x; bz = z; } }
    if (bd > 1e-8) { camera.position.x += bx - t.x; camera.position.z += bz - t.z; t.x = bx; t.z = bz; }
  });
  let pointerDown = false;
  canvas.addEventListener('pointerdown', () => { pointerDown = true; });
  addEventListener('pointerup', () => { pointerDown = false; }); addEventListener('pointercancel', () => { pointerDown = false; });

  /* ── camera modes ── */
  const st = { mode: 'hybrid', px: 3.5, h: 0, hFrom: 0, hTo: 0, hT: 1, flow: false, timeName: 'morning', orbit: 0 };
  const clonePose = (p) => ({ ...p, target: p.target.clone() });
  const quant = (p) => ({ theta: Math.round(p.theta / ANGLE) * ANGLE, phi: Math.round(p.phi / ANGLE) * ANGLE, zoom: 2 ** (Math.round(Math.log2(p.zoom) * ZOOM_STEPS) / ZOOM_STEPS), target: p.target.clone() });
  function follow(cur, goal, k, dt) {
    const a = 1 - Math.exp(-k * dt);
    cur.theta += wrap(goal.theta - cur.theta) * a; cur.phi += (goal.phi - cur.phi) * a;
    cur.zoom = 2 ** (Math.log2(cur.zoom) + Math.log2(goal.zoom / cur.zoom) * a); cur.target.lerp(goal.target, a);
    if (Math.abs(wrap(goal.theta - cur.theta)) < 3e-4 && Math.abs(goal.phi - cur.phi) < 3e-4 && Math.abs(Math.log2(goal.zoom / cur.zoom)) < 1e-3 && cur.target.distanceTo(goal.target) < 0.01) {
      cur.theta = goal.theta; cur.phi = goal.phi; cur.zoom = goal.zoom; cur.target.copy(goal.target); }
  }
  const F = { shown: null, prev: null, idle: 0, lock: null };
  function updatePose(dt) {
    const raw = getPose(), p = F.prev, inv = 1 / Math.max(dt, 1e-3);
    const speed = p ? ((Math.abs(wrap(raw.theta - p.theta)) + Math.abs(raw.phi - p.phi)) / DEG + Math.abs(Math.log2(raw.zoom / p.zoom)) * 30 + raw.target.distanceTo(p.target) * 10) * inv : 0;
    F.prev = raw; F.shown ||= clonePose(raw);
    F.idle = speed < 5 && !pointerDown && !flight && !st.orbit ? F.idle + dt : 0;
    if (st.mode === 'hybrid' && F.idle >= 0.1) {
      if (!F.lock) { F.lock = quant(F.shown); setPose(F.lock); still(); F.prev = clonePose(F.lock); } // input := what is about to be shown → next drag starts here
      follow(F.shown, F.lock, 12, dt);
    } else { F.lock = null; follow(F.shown, raw, 16, dt); }
    return F.shown;
  }

  /* ── render camera + blit (uniform pixels; image shifted back by the snapped remainder) ── */
  const rc = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 300), R = new THREE.Vector3(), Uv = new THREE.Vector3();
  let last = null;
  function render(pose, t, still_) {
    const k = renderer.getPixelRatio(), w = canvas.width, h = canvas.height, ps = Math.max(1, Math.round(st.px * k)), a = w / h;
    const half = a >= 1 ? VIEW / 2 : (VIEW / 2) * 0.62 / a * 1.3;
    const rw = 2 * Math.ceil(w / ps / 2) + 2, rh = 2 * Math.ceil(h / ps / 2) + 2, top = (half * rh * ps) / h, right = (top * rw) / rh;
    sph.set(DIST, pose.phi, pose.theta); rc.position.setFromSpherical(sph).add(pose.target); rc.up.set(0, 1, 0); rc.lookAt(pose.target);
    Object.assign(rc, { left: -right, right, top, bottom: -top, zoom: pose.zoom }); rc.updateProjectionMatrix(); rc.updateMatrixWorld();
    const texel = (2 * top) / rc.zoom / rh;
    R.setFromMatrixColumn(rc.matrixWorld, 0); Uv.setFromMatrixColumn(rc.matrixWorld, 1);
    const dx = rc.position.dot(R), dy = rc.position.dot(Uv), sx = Math.round(dx / texel) * texel - dx, sy = Math.round(dy / texel) * texel - dy;
    rc.position.addScaledVector(R, sx).addScaledVector(Uv, sy); rc.updateMatrixWorld();
    const bw = rw * ps, bh = rh * ps, bx = Math.floor((w - bw) / 2) + Math.round((sx / texel) * ps), by = Math.floor((h - bh) / 2) + Math.round((sy / texel) * ps);
    const L = W.set(st.h);
    W.tick(t, still_, { texel, right: R.clone(), up: Uv.clone() });
    if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    U.res.value.set(rw, rh); U.span.value = rc.far - rc.near; U.thr.value = Math.max(1.4, texel * 5); U.tint.value.set(...L.tint);
    renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setClearColor(L.fog); renderer.clear();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, rc);
    renderer.setRenderTarget(null); renderer.setViewport(bx / k, by / k, bw / k, bh / k); renderer.render(qs, qc);
    last = { bx, by, bw, bh, k };
  }

  /* ── flights ── */
  let flight = null;
  function hermite(keys, t, get) {
    const n = keys.length; let i = 0; while (i < n - 2 && t > keys[i + 1].t) i++;
    const t0 = keys[i].t, t1 = keys[i + 1].t, d = t1 - t0, s = Math.min(1, Math.max(0, (t - t0) / d)), s2 = s * s, s3 = s2 * s;
    const m = (j) => (j === 0 || j === n - 1 ? 0 : (get(keys[j + 1]) - get(keys[j - 1])) / (keys[j + 1].t - keys[j - 1].t));
    return (2 * s3 - 3 * s2 + 1) * get(keys[i]) + (s3 - 2 * s2 + s) * d * m(i) + (-2 * s3 + 3 * s2) * get(keys[i + 1]) + (s3 - s2) * d * m(i + 1);
  }
  // fly([{ t, theta?, phi?, zoom?, target? }, ...]) from the current pose; missing channels keep their last value. Resolves on arrival.
  function fly(steps) {
    flight?.done(false);
    const start = getPose(), keys = [{ t: 0, ...start }];
    for (const s of steps) { const prev = keys[keys.length - 1];
      const theta = s.theta == null ? prev.theta : prev.theta + wrap(s.theta - prev.theta); // shortest way round
      keys.push({ t: s.t, theta, phi: s.phi ?? prev.phi, zoom: s.zoom ?? prev.zoom, target: s.target ? v3(s.target) : prev.target.clone() }); }
    controls.enabled = false; still();
    return new Promise((done) => { flight = { keys, t: 0, done: (ok = true) => { flight = null; controls.enabled = true; still(); done(ok); } }; });
  }
  function stepFlight(dt) {
    if (!flight) return;
    flight.t = Math.min(flight.t + dt, flight.keys[flight.keys.length - 1].t);
    const K = flight.keys, t = flight.t;
    setPose({ theta: hermite(K, t, (k) => k.theta), phi: hermite(K, t, (k) => k.phi), zoom: 2 ** hermite(K, t, (k) => Math.log2(k.zoom)),
      target: new THREE.Vector3(hermite(K, t, (k) => k.target.x), hermite(K, t, (k) => k.target.y), hermite(K, t, (k) => k.target.z)) });
    if (t >= K[K.length - 1].t) flight.done(true);
  }

  /* ── time of day ── */
  const PRESETS = ['morning', 'day', 'sunset', 'night'];
  function setTime(name, instant = false) { let to = PRESETS.indexOf(name); while (to < st.h - 1e-6) to += 4; Object.assign(st, { flow: false, hFrom: st.h, hTo: to, hT: instant ? 1 : 0, timeName: name }); if (instant) st.h = to % 4; }
  function stepTime(dt, reduced) {
    if (st.flow) { st.h = (st.h + dt * (4 / 90)) % 4; st.timeName = PRESETS[Math.round(st.h) % 4]; }
    else if (st.hT < 1) { st.hT = reduced ? 1 : Math.min(1, st.hT + dt / 3); const e = 0.5 - 0.5 * Math.cos(Math.PI * st.hT); st.h = (st.hFrom + (st.hTo - st.hFrom) * e) % 4; }
  }

  /* ── loop ── */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tPrev = performance.now(), tSec = 0, fps = 0, frames = 0, fpsT = tPrev; const listeners = [];
  function resize() { renderer.setPixelRatio(Math.min(3, devicePixelRatio || 1)); renderer.setSize(innerWidth, innerHeight, false); }
  addEventListener('resize', resize); resize();
  (function loop() {
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - tPrev) / 1000); tPrev = now; tSec += dt;
    stepTime(dt, reduced);
    if (flight) stepFlight(reduced ? 99 : dt);
    else { if (st.orbit && !pointerDown) { const p = getPose(); p.theta += st.orbit * DEG * dt; setPose(p); } controls.update(); }
    render(updatePose(dt), tSec, reduced);
    for (const f of listeners) f(dt);
    frames++; if (now - fpsT > 1000) { fps = Math.round((frames * 1000) / (now - fpsT)); frames = 0; fpsT = now; }
  })();

  /* ── picking + projection (against the camera that was actually drawn) ── */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), pv = new THREE.Vector3();
  function pick(x, y) {
    if (!last) return null;
    const k = last.k, dx = x * k - last.bx, dy = canvas.height - y * k - last.by; // device px inside the blit box (y up)
    ndc.set((dx / last.bw) * 2 - 1, (dy / last.bh) * 2 - 1); ray.setFromCamera(ndc, rc);
    for (const h of ray.intersectObjects(pickables.filter(([o]) => o.visible).map(([o]) => o), true)) { let o = h.object, seen = true; for (let q = o; q; q = q.parent) seen &&= q.visible; if (!seen) continue; while (o && !pickables.find(([g]) => g === o)) o = o.parent; if (o) return pickables.find(([g]) => g === o)[1]; }
    return null;
  }
  function project(at) { // world → CSS px
    pv.copy(v3(at)).project(rc); const k = last?.k || 1;
    return { x: ((last?.bx || 0) + (pv.x * 0.5 + 0.5) * (last?.bw || canvas.width)) / k, y: (canvas.height - ((last?.by || 0) + (pv.y * 0.5 + 0.5) * (last?.bh || canvas.height))) / k };
  }
  const worldPerCss = () => (2 * rc.top) / rc.zoom / ((last?.bh || canvas.height) / (last?.k || 1));

  return {
    renderer, camera, controls, HOME, PLOTS, AREAS, setVillage, st, getPose, setPose, fly, setTime, pick, project, worldPerCss,
    setMode: (m) => { st.mode = m; F.lock = null; }, setPx: (n) => { st.px = n; }, setFlow: (on) => { st.flow = on; st.hT = 1; },
    setOrbit: (degPerSec) => { st.orbit = degPerSec; }, onFrame: (f) => listeners.push(f), get flying() { return !!flight; },
    get fps() { return fps; }, get shownPose() { return F.shown; }, get locked() { return !!F.lock; },
    camRight: () => R.clone().setY(0).normalize(), camFwd: () => { const p = getPose(); return new THREE.Vector3(-Math.sin(p.theta), 0, -Math.cos(p.theta)); }, // ground direction the camera looks along
  };
}
