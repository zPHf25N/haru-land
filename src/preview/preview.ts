// Local-only growth preview: the real village engine (same renderer, models, pixel size 3.5, Hybrid camera) driven by
// fixed sample states for day 0 / 1 / 3 / 7 / 9. No Supabase client, no user data, no growth rule: the states below
// are hand-written snapshots of what the database returns for one sample diary history (see each comment).
// Served by `npm run dev` at /preview.html only; `vite build` builds index.html alone, so it never ships.
import '../styles/tokens.css';
import '../styles/ui.css';
import { createWorld } from '../engine/world.js';

if (import.meta.env.PROD) throw new Error('growth preview is a development tool');

type B = { level: number; unlocked: boolean };
const lock: B = { level: 0, unlocked: false }, lv = (level: number): B => ({ level, unlocked: true });
// sample history: study every day, exercise most days, a walk or rest every few days, friends now and then
const STAGES: [string, { homeLevel: number; areas: Record<string, boolean>; buildings: Record<string, B> }][] = [
  ['0일 · 시작', { homeLevel: 1, areas: { starter: true, east_01: false, south_01: false }, buildings: { library: lock, gym: lock, park: lock, cafe: lock } }],
  ['1일 · 첫 일기', { homeLevel: 2, areas: { starter: true, east_01: false, south_01: false }, buildings: { library: lock, gym: lock, park: lock, cafe: lock } }],
  ['3일 · 동쪽 들판', { homeLevel: 2, areas: { starter: true, east_01: true, south_01: false }, buildings: { library: lv(1), gym: lv(1), park: lock, cafe: lock } }],
  ['7일 · 남쪽 언덕', { homeLevel: 2, areas: { starter: true, east_01: true, south_01: true }, buildings: { library: lv(2), gym: lv(2), park: lv(1), cafe: lv(1) } }],
  ['9일 · 성장한 마을', { homeLevel: 2, areas: { starter: true, east_01: true, south_01: true }, buildings: { library: lv(3), gym: lv(2), park: lv(2), cafe: lv(1) } }],
  ['모델 · 전체 Lv.3', { homeLevel: 2, areas: { starter: true, east_01: true, south_01: true }, buildings: { library: lv(3), gym: lv(3), park: lv(3), cafe: lv(3) } }],
];

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const world = createWorld($('#c') as HTMLCanvasElement) as ReturnType<typeof createWorld> & {
  HOME: { theta: number; phi: number; zoom: number; target: { x: number; y: number; z: number } };
  fly(keys: object[]): Promise<boolean>; setFlow(on: boolean): void; st: { timeName: string; flow: boolean; mode: string };
};
const DEG = Math.PI / 180, H = world.HOME;
const pose = (target: number[], zoom: number, dTheta = 0, phi = H.phi) => ({ theta: H.theta + dTheta * DEG, phi, zoom, target });
const SHOTS: Record<string, ReturnType<typeof pose>> = {
  overview: pose([11, 0, 7], 0.6), home: pose([0, 1.2, 0.6], 1.7), east: pose(world.AREAS.east_01.center, 0.95), south: pose(world.AREAS.south_01.center, 1.05),
};
let stage = 0, shot = 'overview', touring = false;
const toast = (m: string) => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 1800); };

function apply(i: number) { stage = i; world.setVillage(STAGES[i][1]); toast(STAGES[i][0]); render(); }
async function go(name: string, t = 1.4) { shot = name; render(); await world.fly([{ t, ...SHOTS[name] }]); }
async function tour() { // overview → home → east → each building → south → overview
  if (touring) return; touring = true; render();
  const at = (id: string, z = 1.5) => pose(world.PLOTS[id].at.map((v, k) => (k === 1 ? Math.max(0, v - 1.6) : v)), z, 12);
  await world.fly([{ t: 2, ...SHOTS.overview }, { t: 4.5, ...SHOTS.home }, { t: 8, ...SHOTS.east, theta: H.theta - 20 * DEG }, { t: 10.5, ...at('library') },
    { t: 13, ...at('gym') }, { t: 15.5, ...at('park') }, { t: 19, ...at('cafe') }, { t: 22, ...SHOTS.south, theta: H.theta + 25 * DEG }, { t: 25.5, ...SHOTS.overview }]);
  touring = false; render();
}

function render() {
  const g = (label: string, items: [string, string, boolean, () => void][]) => `<div class="lab-g"><span>${label}</span>${items.map(([k, t, on]) => `<button data-k="${k}" aria-pressed="${on}">${t}</button>`).join('')}</div>`;
  const groups: [string, [string, string, boolean, () => void][]][] = [
    ['단계', STAGES.map(([name], i) => [`s${i}`, name, stage === i, () => apply(i)])],
    ['카메라', [['overview', '전체', shot === 'overview', () => go('overview')], ['home', '집', shot === 'home', () => go('home')], ['east', '동쪽', shot === 'east', () => go('east')], ['south', '남쪽', shot === 'south', () => go('south')], ['tour', touring ? '투어 중…' : '카메라 투어', touring, tour]]],
    ['모드', [['hybrid', 'Hybrid', world.st.mode === 'hybrid', () => { world.setMode('hybrid'); render(); }], ['smooth', 'Smooth', world.st.mode === 'smooth', () => { world.setMode('smooth'); render(); }]]],
    ['시간', ['morning', 'day', 'sunset', 'night'].map((t, i) => [t, ['아침', '낮', '노을', '밤'][i], world.st.timeName === t, () => { world.setTime(t); document.body.dataset.tone = t === 'night' ? 'night' : 'day'; setTimeout(render, 50); }] as [string, string, boolean, () => void])],
  ];
  $('#rows').innerHTML = groups.map(([l, items]) => g(l, items)).join('') + '<div class="lab-g"><span>로컬 개발 전용 · 실제 DB와 무관 · 드래그 회전, 오른쪽 드래그/방향키 이동, 휠 확대</span></div>';
  handlers = new Map(groups.flatMap(([, items]) => items.map(([k, , , f]) => [k, f])));
}
let handlers = new Map<string, () => void>();
$('#rows').addEventListener('click', (e) => { const k = (e.target as HTMLElement).closest('button')?.dataset.k; if (k) handlers.get(k)?.(); });
addEventListener('keydown', (e) => { const n = +e.key; if (n >= 1 && n <= STAGES.length) apply(n - 1); });

world.setPx(3.5); world.setMode('hybrid'); world.setTime('day', true);
world.controls.enabled = true;
apply(STAGES.length - 2); go('overview', 0.01);
(window as unknown as { __preview: unknown }).__preview = { world, apply, go, tour, STAGES };
