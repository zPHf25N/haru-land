import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createWorld, type World } from './engine/world.js';
import { createDirector, reduced, type Director } from './engine/director.js';
import { renderIcons } from './engine/icons.js';
import { pixelSvg, icon } from './engine/pixel.js';
import { configured, supabase, authMessage, updateProfile, villageView, today, type Diary, type Profile, type VillageView } from './lib/api';
import { useHaru, streak } from './lib/useHaru';
import Writing from './components/Writing';
import { ACT, iga } from './components/labels';

type Screen = 'title' | 'entering' | 'village' | 'to-writing' | 'writing' | 'from-writing';
type MenuName = 'record' | 'collection' | 'stats' | 'settings' | 'auth';
const BUILDINGS = ['library', 'cafe', 'gym', 'park'] as const;
// title backdrop before sign-in: the starter village as it looks once a story has begun
const BACKDROP: VillageView = { homeLevel: 2, areas: { starter: true, east_01: false, south_01: false }, buildings: {} };

/* ── time of day chip (same pixel art as the lab) ── */
const SUN = ['............', '.....yy.....', '..y.yyyy.y..', '...yyyyyy...', '..yyyyyyyy..', '.yyyyyyyyyy.', '.yyyyyyyyyy.', '..yyyyyyyy..', '...yyyyyy...', '..y.yyyy.y..', '.....yy.....', '............'];
const MOON = ['............', '....kkkk....', '...kcccsk...', '..kccck.....', '..kcck......', '..kcck......', '..kcck......', '..kccck.....', '...kcccsk...', '....kkkk....', '............', '............'];
const DUSK = ['............', '............', '............', '....yyyy....', '..yyyyyyyy..', '.yyyyyyyyyy.', 'rrrrrrrrrrrr', '............', '..rrrrrrrr..', '............', '....rrrr....', '............'];
const TIME_UI: Record<string, [string, string[]]> = { morning: ['아침', DUSK], day: ['낮', SUN], sunset: ['노을', DUSK], night: ['밤', MOON] };
const TIMES = ['morning', 'day', 'sunset', 'night'];

/* ── persisted preferences ── */
const load = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };
const PREFS = 'haru-prefs-v1', WPREFS = 'haru-writing-v1';

let IC: Record<string, string> = {};
const Ico = ({ n }: { n: string }) => IC[n]
  ? <img className="ico" src={IC[n]} alt="" width={40} height={40} />
  : <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: icon(n, 36).replace('class="pxi ', 'class="pxi ico ').replace(/width="\d+" height="\d+"/, 'width="36" height="36"') }} />;
const Pips = ({ a }: { a: string[] }) => <>{a.map((k) => <i key={k} className={`pip ${k}`} />)}</>;
const KDATE = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
const short = (iso: string) => iso.slice(5).replace('-', '.');

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null), logoRef = useRef<HTMLSpanElement>(null), menuRef = useRef<HTMLElement>(null);
  const peekRef = useRef<HTMLDivElement>(null), cardRef = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const dir = useRef<Director | null>(null);
  const { session, authReady, data, status, error, reload } = useHaru();

  const [screen, setScreen] = useState<Screen>('title');
  const screenRef = useRef(screen); screenRef.current = screen;
  const busy = useRef(false);
  const [menu, setMenu] = useState<MenuName | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const [cardIn, setCardIn] = useState(false);
  const [peek, setPeek] = useState<string | null>(null);
  const [hudHidden, setHudHidden] = useState(false);
  const [intro, setIntro] = useState(!reduced);
  const skippedAt = useRef(0);
  const [cur, setCur] = useState(0);
  const [timeName, setTimeName] = useState('day');
  const [prefs, setPrefs] = useState(() => load(PREFS, { px: '3.5', cam: 'hybrid', time: 'day', bodyfont: 'gowun' }));
  const [wp, setWp] = useState(() => load(WPREFS, { dim: 60, op: 95, calm: true }));
  const [writing, setWriting] = useState<{ diary: Diary | null; date?: string; key: number } | null>(null);

  /* ── toast queue ── */
  const [toastText, setToastText] = useState(''); const [toastOn, setToastOn] = useState(false);
  const queue = useRef<string[]>([]), toastBusy = useRef(false);
  const toast = useCallback((m: string) => {
    queue.current.push(m);
    if (toastBusy.current) return;
    const next = () => { const t = queue.current.shift(); if (!t) { toastBusy.current = false; return; } toastBusy.current = true; setToastText(t); setToastOn(true); setTimeout(() => { setToastOn(false); setTimeout(next, 300); }, 2600); };
    next();
  }, []);

  /* ── world (one instance for the whole app) ── */
  useLayoutEffect(() => {
    if (world || !canvasRef.current) return;
    const w = createWorld(canvasRef.current); IC = renderIcons().pixel;
    dir.current = createDirector(w); dir.current.titleStartPose();
    setWorld(w);
    if (import.meta.env.DEV) (window as unknown as { __haru: unknown }).__haru = { world: w, dir: dir.current };
  }, [world]);

  // preferences → world + body
  useEffect(() => {
    localStorage.setItem(PREFS, JSON.stringify(prefs)); document.body.dataset.bodyfont = prefs.bodyfont;
    if (!world) return;
    world.setPx(+prefs.px); world.setMode(prefs.cam);
    if (world.st.timeName !== prefs.time || world.st.flow) world.setTime(prefs.time, !shownTime.current);
  }, [prefs, world]);
  useEffect(() => {
    localStorage.setItem(WPREFS, JSON.stringify(wp));
    document.body.style.setProperty('--bright', (0.6 + wp.dim * 0.006).toFixed(3)); document.body.style.setProperty('--wop', (wp.op / 100).toFixed(2));
    document.body.classList.toggle('still', !wp.calm);
  }, [wp]);

  // tone follows the world's time of day; peek + card stay pinned above their building
  const shownTime = useRef<string | null>(null), pinned = useRef<{ peek: string | null; card: string | null }>({ peek: null, card: null });
  pinned.current = { peek, card };
  useEffect(() => {
    if (!world) return;
    world.onFrame(() => {
      const t = world.st.timeName;
      if (t !== shownTime.current) { shownTime.current = t; setTimeName(t); document.body.dataset.tone = t === 'night' ? 'night' : 'day'; }
      for (const [el, id] of [[peekRef.current, pinned.current.peek], [cardRef.current, pinned.current.card]] as const) {
        if (!el || !id || (innerWidth <= 720 && el === cardRef.current)) continue;
        const s = world.project(world.PLOTS[id].at), w = el.offsetWidth, h = el.offsetHeight;
        el.style.setProperty('--x', `${Math.min(Math.max(s.x, w / 2 + 16), innerWidth - w / 2 - 16)}px`); el.style.setProperty('--y', `${Math.max(s.y, h + 24)}px`);
      }
    });
  }, [world]);

  // body state the approved CSS keys off
  useEffect(() => { document.body.dataset.s = screen; }, [screen]);
  useEffect(() => { document.body.classList.toggle('t-intro', intro); }, [intro]);
  useEffect(() => { document.body.classList.toggle('hud-hidden', hudHidden); }, [hudHidden]);
  useEffect(() => { document.body.classList.toggle('menu-open', !!menu); }, [menu]);
  useEffect(() => { if (world) world.controls.enabled = screen === 'village'; }, [screen, world, menu, card]);

  /* ── logo (inline SVG so CSS can tint it), snapped to whole device pixels ── */
  const snapLogo = useCallback(() => {
    const e = logoRef.current?.querySelector('svg'); if (!e || document.body.classList.contains('t-intro')) return;
    e.style.translate = ''; const r = e.getBoundingClientRect(), d = devicePixelRatio, f = (v: number) => (Math.round(v * d) - v * d) / d;
    e.style.translate = `${f(r.x)}px ${f(r.y)}px`;
  }, []);
  useEffect(() => {
    fetch('/logo/harupx.svg').then((r) => r.text()).then((svg) => { if (logoRef.current) { logoRef.current.innerHTML = svg; snapLogo(); } });
    addEventListener('resize', snapLogo); return () => removeEventListener('resize', snapLogo);
  }, [snapLogo]);

  /* ── title intro + camera ── */
  const startTitle = useCallback(() => {
    setIntro(!reduced); dir.current?.title(() => screenRef.current === 'title');
  }, []);
  useEffect(() => { if (!world) return; startTitle(); }, [world, startTitle]);
  useEffect(() => { if (!intro) { snapLogo(); return; } const t = setTimeout(() => setIntro(false), 3600); return () => clearTimeout(t); }, [intro, snapLogo]);
  useEffect(() => {
    const skip = (e: PointerEvent) => { if (screenRef.current === 'title' && document.body.classList.contains('t-intro') && !(e.target as Element).closest('#menu')) { setIntro(false); skippedAt.current = performance.now(); } };
    addEventListener('pointerdown', skip, true); return () => removeEventListener('pointerdown', skip, true);
  }, []);

  /* ── village state: applied from the database rows; growth moments are announced, never computed ── */
  const vm = useMemo(() => (data ? villageView(data.village) : session ? null : BACKDROP), [data, session]);
  const shownVm = useRef<VillageView | null>(null);
  useEffect(() => { if (!session) shownVm.current = null; }, [session]);
  useEffect(() => {
    if (!world || !vm || (screen !== 'village' && screen !== 'title')) return; // while writing, the village waits for the return
    const prev = shownVm.current; shownVm.current = vm; world.setVillage(vm);
    if (!prev || screen !== 'village' || !data) return;
    let goTo: number[] | null = null, zoom = 1.25;
    if (vm.homeLevel > prev.homeLevel) { toast(prev.homeLevel === 1 ? '첫 일기로 집이 한층 아늑해졌어요' : `집이 Lv.${vm.homeLevel}로 자랐어요`); goTo = [0, 1.2, 0.6]; zoom = 1.7; }
    for (const c of ['east_01', 'south_01'] as const) {
      if (vm.areas[c] && !prev.areas[c]) { toast(`${world.AREAS[c].name}의 구름이 걷혔어요! 새 땅을 둘러보세요`); goTo = world.AREAS[c].center; zoom = 0.95; }
      else if (!vm.areas[c] && prev.areas[c]) toast(`${world.AREAS[c].name}이 다시 구름에 덮였어요`);
    }
    for (const id of BUILDINGS) {
      const a = prev.buildings[id], b = vm.buildings[id], name = world.PLOTS[id].name;
      if (!b || !vm.areas[world.PLOTS[id].area as 'east_01']) continue;
      if (b.unlocked && !a?.unlocked) { toast(`${iga(name)} 지어졌어요!`); goTo = world.PLOTS[id].at; zoom = 1.5; }
      else if (b.unlocked && a && b.level > a.level) { toast(`${iga(name)} Lv.${b.level}로 자랐어요`); goTo = world.PLOTS[id].at; zoom = 1.5; }
    }
    if (goTo && !busy.current) dir.current?.to(goTo, zoom);
  }, [vm, screen, world, data, toast]);

  /* ── screens ── */
  const closeMenu = useCallback(async (instant = false) => {
    if (!menu) return; setMenu(null);
    if (!instant && screenRef.current === 'village') await dir.current?.restore(0.6); else dir.current?.forget();
  }, [menu]);
  const closeCard = useCallback(async (stay = false) => {
    if (!card) return; setCard(null); setCardIn(false);
    if (!stay) await dir.current?.restore(0.9); else dir.current?.forget();
  }, [card]);

  async function enterVillage() {
    if (screenRef.current !== 'title' || busy.current || !data) return;
    busy.current = true; setMenu(null); setScreen('entering'); setIntro(false);
    await dir.current!.enter();
    busy.current = false; setScreen('village');
    toast(data.diaries.length ? `어서 오세요, ${data.profile.nickname || '이웃'}님` : '첫 일기를 쓰면 마을이 자라기 시작해요');
    if (vm && (vm.areas.east_01 || vm.areas.south_01)) toast('오른쪽 드래그나 방향키로 마을을 둘러볼 수 있어요');
  }
  async function toTitle() {
    setMenu(null); setCard(null); dir.current?.forget(); setScreen('title'); startTitle();
  }
  async function openMenu(name: MenuName) {
    if (busy.current || screenRef.current.includes('writing')) return;
    if (card) await closeCard(true);
    const first = !menu; setMenu(name); setPeek(null);
    if (screenRef.current === 'village') requestAnimationFrame(() => dir.current?.menu(menuRef.current, first));
  }
  async function openCard(id: string) {
    if (screenRef.current !== 'village' || busy.current || !world) return;
    await closeMenu(true); setCard(id); setCardIn(false); setPeek(null);
    const done = dir.current!.card(world.PLOTS[id].at, id === 'home');
    setTimeout(() => setCardIn(true), reduced ? 0 : 450);
    await done;
  }
  async function openWriting(diary: Diary | null = null, date?: string) {
    if (screenRef.current !== 'village' || busy.current) return;
    busy.current = true; setMenu(null); setCard(null); setPeek(null);
    setScreen('to-writing'); await dir.current!.openWriting(() => wp.calm);
    setWriting({ diary, date, key: Date.now() }); busy.current = false; setScreen('writing');
  }
  async function closeWriting(saved: boolean, message?: string) {
    if (screenRef.current !== 'writing' || busy.current) return;
    busy.current = true; setScreen('from-writing');
    await dir.current!.closeWriting();
    setWriting(null); busy.current = false; setScreen('village');
    if (message) toast(message); else if (saved) toast('오늘의 하루를 간직했어요');
  }

  /* ── title menu ── */
  const items: [string, string][] = !session ? [['signup', '시작하기'], ['login', '이어하기'], ['settings', '설정']]
    : [['continue', status === 'loading' ? '불러오는 중…' : status === 'error' ? '다시 불러오기' : '이어하기'], ['settings', '설정'], ['logout', '로그아웃']];
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  async function titleAction(go: string) {
    if (go === 'signup' || go === 'login') { setAuthMode(go); openMenu('auth'); }
    else if (go === 'settings') openMenu('settings');
    else if (go === 'continue') { if (status === 'error') reload().catch(() => {}); else enterVillage(); }
    else if (go === 'logout') { await supabase.auth.signOut(); setMenu(null); toast('로그아웃했어요'); }
  }
  // after sign-in from the title, step straight into the village once the data is there
  const wantEnter = useRef(false);
  useEffect(() => { if (wantEnter.current && status === 'ready' && screen === 'title') { wantEnter.current = false; enterVillage(); } });

  /* ── canvas input ── */
  useEffect(() => {
    const c = canvasRef.current; if (!c || !world) return;
    let downAt: { x: number; y: number } | null = null, req = 0;
    const down = (e: PointerEvent) => { downAt = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => { if (screenRef.current !== 'village' || e.buttons || e.pointerType === 'touch' || req) return; req = requestAnimationFrame(() => { req = 0; if (!pinned.current.card) { const id = world.pick(e.clientX, e.clientY); setPeek(id); c.style.cursor = id ? 'pointer' : ''; } }); };
    const leave = () => setPeek(null);
    const up = (e: PointerEvent) => {
      if (screenRef.current !== 'village' || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6 || e.button !== 0) return;
      const id = world.pick(e.clientX, e.clientY);
      if (id) openCard(id); else if (pinned.current.card) closeCard(true); else if (menuOpen.current) closeMenu();
    };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave); c.addEventListener('pointerup', up);
    return () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); c.removeEventListener('pointerup', up); };
  });
  const menuOpen = useRef(false); menuOpen.current = !!menu;

  /* ── keyboard (same keys as the lab) ── */
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const s = screenRef.current;
      if (s === 'writing' || (e.target as Element).matches('input, textarea, select')) return;
      if (s === 'title') {
        if (menu && e.key === 'Escape') return void closeMenu(true);
        if (menu) return;
        if (intro) { e.preventDefault(); return setIntro(false); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setCur((cur + 1) % items.length); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setCur((cur - 1 + items.length) % items.length); }
        else if (e.key === 'Enter' && !(e.target as Element).closest('button')) titleAction(items[cur][0]);
        return;
      }
      if (s !== 'village') return;
      const key = e.key.toLowerCase();
      if (key === 'escape') { if (menu) closeMenu(); else if (card) closeCard(); else if (hudHidden) setHudHidden(false); else openMenu('settings'); }
      else if (key === 'h') setHudHidden((h) => !h); else if (key === 't') nextTime();
      else if (hudHidden) return;
      else if (key === '1') openWriting(); else if (key === '2') openMenu('record'); else if (key === '3') openMenu('collection'); else if (key === '4') openMenu('stats');
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  const nextTime = () => setPrefs((p) => ({ ...p, time: TIMES[(TIMES.indexOf(world?.st.timeName ?? p.time) + 1) % 4] }));

  // missing config / load failures are said out loud instead of leaving an empty screen
  useEffect(() => { if (!configured) toast('Supabase 연결 설정(.env.local)이 필요해요'); }, [toast]);
  useEffect(() => { if (status === 'error' && error) toast(`마을을 불러오지 못했어요 · ${error}`); }, [status, error, toast]);

  /* ── panels ── */
  const tool = (t: string) => { if (t === 'diary') return openWriting(); if (t === 'eye') return setHudHidden((h) => !h); return menu === t ? closeMenu() : openMenu(t as MenuName); };
  const focusBuilding = async (id: string) => {
    if (!vm || !world) return;
    if (id !== 'home' && !vm.areas[world.PLOTS[id].area as 'east_01']) return toast(`아직 구름에 덮인 땅이에요 · ${world.AREAS[world.PLOTS[id].area].name}`);
    await closeMenu(true); openCard(id);
  };

  const tlabel = TIME_UI[timeName] ?? TIME_UI.day;
  return (<>
    <canvas id="c" ref={canvasRef} aria-label="하루랜드 마을" />
    <div id="fade" aria-hidden="true" />

    <div id="title" className="layer" inert={screen !== 'title'}>
      <div className="t-shade" aria-hidden="true" />
      <div className="t-bars" aria-hidden="true"><i /><i /></div>
      <section className="t-box">
        <h1 className="logo"><span className="logo-art" ref={logoRef} /><span className="logo-ko">하루랜드</span></h1>
        <p className="t-sub">하루를 적으면, 작은 세계가 자랍니다</p>
        <nav className="t-menu" aria-label="타이틀 메뉴">
          {items.map(([go, label], i) => (
            <button key={go} className={`t-item${cur === i ? ' cur' : ''}`} onPointerEnter={() => setCur(i)} disabled={go === 'continue' && status === 'loading'}
              onClick={() => { if (intro || performance.now() - skippedAt.current < 400) return; titleAction(go); }}>{label}</button>))}
        </nav>
      </section>
      <p className="t-ver">{session ? session.user.email : authReady ? 'v1.0' : '…'}</p>
    </div>

    <div id="hud" className="layer" inert={screen !== 'village'}>
      <header className="info frame">
        <p className="info-name">{data?.profile.village_name ?? '나의 하루랜드'}</p>
        <p className="info-sub"><span className="lv">Lv.{data?.village.level ?? 1}</span><span className="info-date">{KDATE.format(new Date())}</span></p>
        <button id="time" className="chip" aria-label="시간대 바꾸기 (T)" onClick={nextTime}><span dangerouslySetInnerHTML={{ __html: pixelSvg(tlabel[1], 18) }} /><span>{tlabel[0]}</span></button>
      </header>
      <nav className="belt" aria-label="도구">
        <div className="bar frame">
          <button className="tool main" aria-label="일기 쓰기" onClick={() => tool('diary')}><Ico n="diary" /><span className="tool-label">일기 쓰기</span></button>
          <span className="sep" aria-hidden="true" />
          {([['record', '기록'], ['collection', '컬렉션'], ['stats', '통계']] as const).map(([t, l]) => (
            <button key={t} className="tool" aria-label={l} aria-pressed={menu === t} onClick={() => tool(t)}><Ico n={t} /><span className="tool-label">{l}</span></button>))}
          <span className="sep aux-sep" aria-hidden="true" />
          <button className="tool aux" aria-label="설정" aria-pressed={menu === 'settings'} onClick={() => tool('settings')}><Ico n="settings" /><span className="tool-label">설정</span></button>
        </div>
      </nav>
      <div ref={peekRef} className={`peek${peek ? ' on' : ''}`} aria-hidden="true">{peek ? (peek === 'home' ? '집' : vm?.buildings[peek]?.unlocked ? world?.PLOTS[peek].name : `${world?.PLOTS[peek].name} 자리`) : ''}</div>
      <div ref={cardRef} id="card" className={`card frame${cardIn ? ' in' : ''}`} role="dialog" aria-label="건물 정보" hidden={!card || !cardIn}>
        {card && data && world && cardBody(card)}
      </div>
    </div>
    <button id="eye" className="tool eye" aria-label="UI 숨기기 (H)" aria-pressed={hudHidden} onClick={() => tool('eye')}><Ico n="eye" /><span className="tool-label">{hudHidden ? '보이기' : '숨기기'}</span></button>

    <aside id="menu" ref={menuRef} className="menu frame" role="dialog" aria-labelledby="menu-title" hidden={!menu}>
      {menu && <>
        <header className="menu-head"><span><Ico n={menu === 'auth' ? 'diary' : menu} /></span><h2 id="menu-title">{MENU_TITLE[menu]}</h2><button className="btn ghost sm" onClick={() => closeMenu()}>닫기</button></header>
        <div className="menu-body">{menuBody(menu)}</div>
      </>}
    </aside>

    <div id="write" className="layer" inert={screen !== 'writing'}>
      <div className="w-veil" aria-hidden="true" />
      {writing && <Writing key={writing.key} diary={writing.diary} date={writing.date} ordinal={(data?.diaries.length ?? 0) + 1} timeLabel={tlabel[0]}
        bodyFont={prefs.bodyfont} onBodyFont={(f) => setPrefs((p) => ({ ...p, bodyfont: f }))}
        onClose={closeWriting} onChanged={reload} toast={toast}
        calm={wp.calm} onCalm={(on) => { setWp((w) => ({ ...w, calm: on })); dir.current?.calm(on); }}
        dim={wp.dim} op={wp.op} onDim={(n) => setWp((w) => ({ ...w, dim: n }))} onOp={(n) => setWp((w) => ({ ...w, op: n }))} />}
    </div>

    <div id="toast" className={`toast frame${toastOn ? ' on' : ''}`} role="status" aria-live="polite">{toastText}</div>
  </>);

  /* ── panel bodies (real data; growth numbers are the database's) ── */
  function cardBody(id: string) {
    const p = world!.PLOTS[id], v = data!.village;
    if (id === 'home') return <>
      <header><Ico n="collection" /><h2>집</h2><span className="lv">Lv.{vm?.homeLevel}</span></header>
      <p className="card-line">하루랜드가 시작된 곳</p>
      <p className="card-note">일기 쓴 날 {v.diary_days}일{streak(data!.diaries) ? ` · 연속 ${streak(data!.diaries)}일째` : ''}</p>
      <footer><button className="btn sm primary" onClick={() => openWriting()}>오늘의 일기 쓰기</button><button className="btn ghost sm" onClick={() => closeCard()}>닫기</button></footer>
    </>;
    const b = vm!.buildings[id] ?? { level: 0, unlocked: false, days: 0 }, act = ACT[p.act!];
    return <>
      <header>{b.unlocked && <Ico n="collection" />}<h2>{b.unlocked ? p.name : `${p.name} 자리`}</h2>{b.unlocked ? <span className="lv">Lv.{b.level}</span> : <span className="demo">공사 전</span>}</header>
      <p className="card-line"><i className={`pip ${p.act}`} />{act[0]}한 날 {b.days}일</p>
      <p className="card-note">{b.unlocked ? `${world!.AREAS[p.area].name} · ${act[0]}한 날이 쌓일수록 자라요` : `${act[0]}한 날이 쌓이면 ${iga(p.name)} 지어져요`}</p>
      <footer><button className="btn sm" onClick={() => openMenu('collection')}>컬렉션</button><button className="btn ghost sm" onClick={() => closeCard()}>닫기</button></footer>
    </>;
  }

  function menuBody(m: MenuName): ReactNode {
    if (m === 'auth') return <AuthForm mode={authMode} setMode={setAuthMode} onDone={() => { wantEnter.current = true; setMenu(null); }} />;
    if (m === 'settings') return settingsBody();
    if (!data) return <p className="card-note">{status === 'error' ? `불러오지 못했어요 · ${error}` : '불러오는 중…'}</p>;
    if (m === 'record') return <RecordPanel diaries={data.diaries} onOpen={(d, date) => openWriting(d, date)} />;
    if (m === 'collection') return <>
      <h3>마을의 건물</h3>
      <div className="grid">
        <button className="tile" onClick={() => focusBuilding('home')}><Ico n="collection" /><b>집 · Lv.{vm?.homeLevel}</b><small>하루랜드가 시작된 곳</small></button>
        {BUILDINGS.map((id) => { const p = world!.PLOTS[id], b = vm!.buildings[id], open = vm!.areas[p.area as 'east_01'];
          return <button key={id} className={`tile${b?.unlocked && open ? '' : ' locked'}`} onClick={() => focusBuilding(id)}><Ico n="collection" />
            <b>{p.name}{b?.unlocked ? ` · Lv.${b.level}` : ''}</b>
            <small><i className={`pip ${p.act}`} />{open ? `${ACT[p.act!][0]}한 날 ${b?.days ?? 0}일` : `${world!.AREAS[p.area].name} · 구름 속`}</small></button>; })}
      </div>
      <h3>마을의 땅</h3>
      <div className="entries">{(['starter', 'east_01', 'south_01'] as const).map((c) => <div key={c} className="entry" style={{ cursor: 'default' }}><span className="num">{vm!.areas[c] ? '열림' : '구름'}</span><b>{world!.AREAS[c].name}</b><span /></div>)}</div>
    </>;
    // stats
    const v = data.village, rows = BUILDINGS.map((id) => [world!.PLOTS[id].act!, vm!.buildings[id]?.days ?? 0] as const), max = Math.max(1, ...rows.map((r) => r[1]));
    return <>
      <div className="facts"><div className="fact"><b>{v.diary_days}</b><small>쓴 날</small></div><div className="fact"><b>{streak(data.diaries)}</b><small>연속</small></div><div className="fact"><b>{v.level}</b><small>마을 레벨</small></div></div>
      <h3>활동한 날</h3>
      <div className="bars">{rows.map(([k, n]) => <div key={k} className="bar-row"><span>{ACT[k][0]}</span><span className="track"><span className="fill" style={{ width: `${(n / max) * 100}%`, background: ACT[k][1] }} /></span><span className="num">{n}</span></div>)}</div>
      <h3>기록</h3>
      <div className="row"><span>쓴 일기</span><b>{data.diaries.length}편</b></div>
      <div className="row"><span>마을 경험치</span><b>{v.total_xp.toLocaleString()} XP</b></div>
      <div className="row"><span>열린 땅</span><b>{Object.values(vm!.areas).filter(Boolean).length} / 3</b></div>
    </>;
  }

  function settingsBody() {
    const seg = (k: 'px' | 'cam' | 'time', opts: [string, string][]) => <span className="seg">{opts.map(([v, l]) => <button key={v} aria-pressed={prefs[k] === v} onClick={() => setPrefs((p) => ({ ...p, [k]: v }))}>{l}</button>)}</span>;
    return <>
      <h3>화면</h3>
      <div className="row"><span>픽셀 크기</span>{seg('px', [['2.5', '2.5'], ['3', '3'], ['3.5', '3.5'], ['4', '4']])}</div>
      <div className="row"><span>카메라</span>{seg('cam', [['smooth', '부드럽게'], ['hybrid', '균형']])}</div>
      <h3>시간</h3>
      <div className="row"><span>시간대</span>{seg('time', [['morning', '아침'], ['day', '낮'], ['sunset', '노을'], ['night', '밤']])}</div>
      {data && <ProfileForm profile={data.profile} reload={reload} />}
      <h3>계정</h3>
      {session ? <div className="row"><span>{session.user.email}</span><button className="btn ghost sm" onClick={async () => { await supabase.auth.signOut(); setMenu(null); if (screenRef.current !== 'title') toTitle(); toast('로그아웃했어요'); }}>로그아웃</button></div>
        : <p className="card-note">로그인하면 내 마을이 저장돼요.</p>}
    </>;
  }

}

const MENU_TITLE: Record<MenuName, string> = { record: '기록', collection: '컬렉션', stats: '통계', settings: '설정', auth: '하루랜드 계정' };

function AuthForm({ mode, setMode, onDone }: { mode: 'signup' | 'login'; setMode(m: 'signup' | 'login'): void; onDone(): void }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [nick, setNick] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    if (!configured) return setMsg('Supabase 연결 설정(.env.local)이 필요해요.');
    if (pw.length < 6) return setMsg('비밀번호는 6자 이상으로 정해 주세요.');
    setBusy(true); setMsg('');
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password: pw });
        if (error) throw error;
        if (!data.session) { setMsg('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 이어하기로 들어와 주세요.'); setMode('login'); return; }
        if (nick.trim()) await supabase.from('profiles').update({ nickname: nick.trim() }).eq('id', data.session.user.id);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
        if (error) throw error;
      }
      onDone();
    } catch (err) { setMsg(authMessage((err as Error).message)); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} noValidate={false}>
    <div className="row"><span className="seg" role="tablist">
      <button type="button" aria-pressed={mode === 'signup'} onClick={() => { setMode('signup'); setMsg(''); }}>처음 왔어요</button>
      <button type="button" aria-pressed={mode === 'login'} onClick={() => { setMode('login'); setMsg(''); }}>이어하기</button></span></div>
    <label className="field"><span>이메일</span><input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
    <label className="field"><span>비밀번호</span><input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} /></label>
    {mode === 'signup' && <label className="field"><span>닉네임 (선택)</span><input maxLength={30} value={nick} onChange={(e) => setNick(e.target.value)} /></label>}
    {msg && <p className="w-err" role="alert">{msg}</p>}
    <p style={{ marginTop: 12 }}><button className="btn primary" disabled={busy} style={{ width: '100%' }}>{busy ? '잠시만요…' : mode === 'signup' ? '마을 만들기' : '마을로 들어가기'}</button></p>
  </form>;
}

function RecordPanel({ diaries, onOpen }: { diaries: Diary[]; onOpen(d: Diary | null, date?: string): void }) {
    const [ym, setYm] = useState(() => { const d = new Date(); return [d.getFullYear(), d.getMonth()] as [number, number]; });
    const [y, mo] = ym, first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate(), td = today(), atNow = `${y}-${String(mo + 1).padStart(2, '0')}` >= td.slice(0, 7);
    const byDate = new Map<string, Diary[]>(); for (const d of diaries) byDate.set(d.entry_date, [...(byDate.get(d.entry_date) ?? []), d]);
    const key = (d: number) => `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const acts = (d: Diary) => d.diary_activities?.map((a) => a.activity_type) ?? [];
    return <>
      <h3 style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="btn ghost sm" aria-label="이전 달" onClick={() => setYm(mo ? [y, mo - 1] : [y - 1, 11])}>◀</button>
        {y}년 {mo + 1}월
        <button className="btn ghost sm" aria-label="다음 달" disabled={atNow} onClick={() => setYm(mo === 11 ? [y + 1, 0] : [y, mo + 1])}>▶</button></h3>
      <div className="days">{['일', '월', '화', '수', '목', '금', '토'].map((d) => <span key={d} className="wd">{d}</span>)}
        {Array.from({ length: first }, (_, i) => <span key={`b${i}`} style={{ visibility: 'hidden' }} />)}
        {Array.from({ length: n }, (_, i) => { // a written day opens its entry; an empty past day or today starts a new entry on that date; the future is closed
          const d = i + 1, k = key(d), es = byDate.get(k), future = k > td, a = es ? acts(es[0]) : [];
          const open = () => { if (!future) onOpen(es ? es[0] : null, es ? undefined : k); };
          return <span key={d} className={`${k === td ? 'today' : es ? 'w' : ''}${future ? ' future' : ' pick'}`} role="button" tabIndex={future ? -1 : 0} aria-disabled={future}
            aria-label={`${mo + 1}월 ${d}일${es ? ' 일기 보기' : future ? '' : ' 일기 쓰기'}`} title={future ? '아직 오지 않은 날이에요' : es ? '일기 보기' : '이 날의 일기 쓰기'}
            onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}>{d}{a[0] && <i style={{ background: ACT[a[0]][1] }} />}</span>; })}
      </div>
      <h3>최근 일기</h3>
      {diaries.length ? <div className="entries">{diaries.map((d) => (
        <button key={d.id} className="entry" onClick={() => onOpen(d)}><span className="num">{short(d.entry_date)}</span><b>{d.title || d.content.split('\n')[0].slice(0, 40)}</b>
          <span className="pips">{d.analysis_status === 'pending' ? <small className="demo">분석 전</small> : <Pips a={acts(d)} />}</span></button>))}</div>
        : <div><p className="card-note">아직 쓴 일기가 없어요. 오늘의 하루부터 적어 볼까요?</p><p style={{ marginTop: 10 }}><button className="btn primary sm" onClick={() => onOpen(null)}>일기 쓰기</button></p></div>}
    </>;
  }


function ProfileForm({ profile, reload }: { profile: Profile; reload(): Promise<unknown> }) {
    const [nick, setNick] = useState(profile.nickname ?? ''), [vname, setVname] = useState(profile.village_name), [saving, setSaving] = useState(false), [msg, setMsg] = useState('');
    const submit = async (e: React.FormEvent) => {
      e.preventDefault(); if (!vname.trim()) return setMsg('마을 이름을 적어 주세요');
      setSaving(true); setMsg('');
      try { await updateProfile(profile.id, nick.trim() || null, vname.trim()); await reload(); setMsg('저장했어요'); } catch (err) { setMsg((err as Error).message); } finally { setSaving(false); }
    };
    return <form onSubmit={submit}>
      <h3>마을</h3>
      <label className="field"><span>닉네임</span><input value={nick} maxLength={30} onChange={(e) => setNick(e.target.value)} placeholder="이웃" /></label>
      <label className="field"><span>마을 이름</span><input value={vname} maxLength={30} onChange={(e) => setVname(e.target.value)} required /></label>
      <div className="row"><span className="card-note" role="status">{msg}</span><button className="btn sm" disabled={saving}>{saving ? '저장 중…' : '저장'}</button></div>
    </form>;
  }
