// Camera choreography from the approved UI lab (design-prototypes/haru-ui-lab/lab.js), unchanged in feel:
// full-screen title drift, the entering flight, building close-ups, panel framing and the calm Focus-diary orbit.
const DEG = Math.PI / 180;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const right = (theta) => [Math.cos(theta), 0, -Math.sin(theta)], fwd = (theta) => [-Math.sin(theta), 0, -Math.cos(theta)];

export function createDirector(world) {
  const H = world.HOME;
  let token = 0, back = null, beforeWriting = null;
  // a pose where world point `at` lands at screen fraction (sx, sy)
  function framePose(at, sx, sy, { zoom, phi, theta }) {
    const wpc = world.worldPerCss() * world.getPose().zoom / zoom, dx = (sx - 0.5) * innerWidth * wpc, dy = ((sy - 0.5) * innerHeight * wpc) / Math.cos(phi);
    const r = right(theta), f = fwd(theta);
    return { theta, phi, zoom, target: [at[0] - r[0] * dx + f[0] * dy, at[1], at[2] - r[2] * dx + f[2] * dy] };
  }
  return {
    framePose,
    titleStartPose() { world.setPose({ ...H, theta: H.theta - 10 * DEG, phi: 50 * DEG, zoom: 0.78, target: H.target.clone().set(3, 0, 3.6) }); },
    async title(isTitle) { // full-screen title: village to the right of the words, drifting slowly back and forth
      const t = ++token; world.setOrbit(0);
      const d = innerWidth > 720, pose = (dt) => framePose([2.5, 0, 3.2], d ? 0.64 : 0.5, d ? 0.5 : 0.34, { zoom: d ? 0.95 : 0.8, phi: 52 * DEG, theta: H.theta + dt * DEG });
      await world.fly([{ t: reduced ? 0.01 : 1.6, ...pose(0) }]);
      for (let i = 0; t === token && isTitle() && !reduced; i++) { if (!(await world.fly([{ t: 16, ...pose(i % 2 ? -7 : 7) }]))) break; }
    },
    stop() { token++; world.setOrbit(0); },
    async enter() {
      token++; world.setOrbit(0); back = null;
      await world.fly([{ t: reduced ? 0.01 : 1.2, phi: 52 * DEG, zoom: 0.86, target: [2.6, 0, 3.6] }, { t: reduced ? 0.02 : 2.7, theta: H.theta, phi: H.phi, zoom: H.zoom, target: H.target }]);
    },
    async card(at, isHome) {
      back ||= world.getPose(); const p = world.getPose();
      await world.fly([{ t: reduced ? 0.01 : 1.0, target: [at[0], Math.max(0, at[1] - 1.6), at[2]], zoom: Math.max(p.zoom, isHome ? 1.8 : 1.6), phi: Math.min(Math.max(p.phi, 52 * DEG), 60 * DEG) }]);
    },
    async menu(menuEl, isFirst) { // keep the view, slide it left of the panel (desktop) / above it (mobile)
      if (!isFirst) return; back ||= world.getPose(); const p = back;
      const t = innerWidth > 720
        ? framePose([p.target.x, p.target.y, p.target.z], 0.5 - (372 + 24) / 2 / innerWidth, 0.5, p)
        : framePose([0, 1.2, 0.6], 0.5, (innerHeight - (menuEl?.offsetHeight || 0)) / 2 / innerHeight + 0.04, p);
      await world.fly([{ t: reduced ? 0.01 : 0.7, target: t.target }]);
    },
    async restore(t = 0.9) { if (!back) return; const b = back; back = null; await world.fly([{ t: reduced ? 0.01 : t, ...b }]); },
    forget() { back = null; },
    async to(at, zoom = 1.25) { back = null; const p = world.getPose(); await world.fly([{ t: reduced ? 0.01 : 1.8, target: at, zoom, phi: Math.min(Math.max(p.phi, 50 * DEG), 58 * DEG) }]); },
    async openWriting(calm) { // Focus: never push in; pull back to at most the home distance, then drift slowly
      beforeWriting = world.getPose(); back = null; const p = world.getPose();
      const orbit = () => world.setOrbit(reduced || !calm() ? 0 : 0.5);
      if (p.zoom > 1.02) world.fly([{ t: reduced ? 0.01 : 1.4, zoom: 1 }]).then(orbit); else orbit();
      await new Promise((r) => setTimeout(r, reduced ? 0 : 150));
    },
    calm(on) { world.setOrbit(reduced || !on ? 0 : 0.5); },
    async closeWriting(quick) { world.setOrbit(0); if (beforeWriting) await world.fly([{ t: reduced || quick ? 0.3 : 1.6, ...beforeWriting }]); beforeWriting = null; },
  };
}
