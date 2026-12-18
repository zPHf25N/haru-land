import { useEffect, useRef, useState } from 'react';
import { ACTIVITIES, ApiError, analyzeDiary, createDiary, deleteDiary, fetchDiary, setActivities, today, updateDiary, type Activity, type Diary } from '../lib/api';
import { ACT } from './labels';
import { icon } from '../engine/pixel.js';

const CAL = icon('record', 18); // the pixel calendar from the toolbar, so the date reads as something you can change

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const fmt = (iso: string) => { const [y, m, d] = iso.split('-').map(Number), dt = new Date(y, m - 1, d); return `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')} ${DOW[dt.getDay()]}`; };
type Phase = 'edit' | 'saving' | 'analyzing' | 'result' | 'analyze-failed' | 'deleting';

interface Props {
  diary: Diary | null; date?: string; ordinal: number; timeLabel: string; bodyFont: string;
  onBodyFont(f: string): void; onClose(saved: boolean, message?: string): void; onChanged(): Promise<unknown>; toast(m: string): void;
  calm: boolean; onCalm(on: boolean): void; dim: number; op: number; onDim(n: number): void; onOp(n: number): void;
}

// One Focus sheet for new and existing entries. Saving and analysis are separate steps: once the entry exists, every
// retry reuses its id (update / analyze only), so a failed analysis never loses the entry or creates a second one.
export default function Writing(p: Props) {
  const [saved, setSaved] = useState<Diary | null>(p.diary);
  const [date, setDate] = useState(p.diary?.entry_date ?? p.date ?? today());
  const [title, setTitle] = useState(p.diary?.title ?? '');
  const [body, setBody] = useState(p.diary?.content ?? '');
  const [acts, setActs] = useState<Activity[]>(p.diary?.diary_activities?.map((a) => a.activity_type) ?? []);
  const [phase, setPhase] = useState<Phase>('edit');
  const [err, setErr] = useState('');
  const [armed, setArmed] = useState<'' | 'close' | 'delete'>('');
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = setTimeout(() => bodyRef.current?.focus({ preventScroll: true }), 650); return () => clearTimeout(t); }, []);

  const busy = phase === 'saving' || phase === 'analyzing' || phase === 'deleting';
  const t = title.trim() || null;
  const dirty = saved ? saved.content !== body || (saved.title ?? null) !== t || saved.entry_date !== date : body.trim() !== '' || !!t;

  async function reloadFromServer(id: string) {
    const f = await fetchDiary(id).catch(() => null);
    if (!f) { setSaved(null); return null; }
    setSaved(f); setDate(f.entry_date); setTitle(f.title ?? ''); setBody(f.content); setActs(f.diary_activities?.map((a) => a.activity_type) ?? []);
    return f;
  }

  async function save() {
    if (busy) return;
    if (!body.trim()) { bodyRef.current?.focus(); p.toast('한 줄이라도 적어 주세요'); return; }
    if (date > today()) { p.toast('아직 오지 않은 날에는 쓸 수 없어요'); return; }
    setErr(''); setArmed(''); setPhase('saving');
    let d = saved;
    try {
      if (!d) d = await createDiary(date, body, t);
      else if (dirty) d = await updateDiary(d, date, body, t);
      setSaved(d);
    } catch (e) {
      setPhase('edit'); setErr((e as Error).message);
      if (d && e instanceof ApiError && (e.code === 'PT409' || e.code === 'PT404')) await reloadFromServer(d.id);
      return;
    }
    p.onChanged().catch(() => {});
    if (d.analysis_status === 'completed') { await refreshActs(d.id); setPhase('result'); return; } // only the date changed: tags stay
    await analyze(d);
  }

  async function refreshActs(id: string) { const f = await fetchDiary(id).catch(() => null); if (f) { setSaved(f); setActs(f.diary_activities?.map((a) => a.activity_type) ?? []); } }

  async function analyze(d = saved) {
    if (!d) return;
    setErr(''); setPhase('analyzing');
    try {
      let a: Diary;
      try { a = await analyzeDiary(d); }
      catch (e) { if (!(e instanceof ApiError && e.code === 'PT409')) throw e; const f = await fetchDiary(d.id); if (!f) throw e; a = await analyzeDiary(f); }
      setSaved(a); await refreshActs(a.id); setPhase('result');
      p.onChanged().catch(() => {});
    } catch (e) { setErr((e as Error).message); setPhase('analyze-failed'); }
  }

  async function toggle(k: Activity) {
    if (!saved || busy) return;
    const next = acts.includes(k) ? acts.filter((x) => x !== k) : [...acts, k];
    const prev = acts; setActs(next); setErr('');
    try { const d = await setActivities(saved, next); setSaved(d); p.onChanged().catch(() => {}); }
    catch (e) { setActs(prev); setErr((e as Error).message); if (e instanceof ApiError && e.code === 'PT409') await reloadFromServer(saved.id); }
  }

  async function remove() {
    if (!saved || busy) return;
    if (armed !== 'delete') { setArmed('delete'); return; }
    setPhase('deleting'); setErr('');
    try { await deleteDiary(saved); await p.onChanged().catch(() => {}); p.onClose(false, '일기를 지웠어요'); }
    catch (e) { setPhase('edit'); setArmed(''); setErr((e as Error).message); if (e instanceof ApiError && e.code === 'PT409') await reloadFromServer(saved.id); }
  }

  function close() {
    if (busy) return;
    if (phase === 'edit' && dirty && armed !== 'close') { setArmed('close'); return; }
    p.onClose(phase === 'result' || phase === 'analyze-failed');
  }

  useEffect(() => { // Esc closes, ⌘/Ctrl+Enter keeps
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && phase === 'edit') { e.preventDefault(); save(); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const editing = phase === 'edit' || phase === 'saving' || phase === 'deleting';
  return (
    <section className="w-sheet" aria-label="일기 쓰기" aria-busy={busy}>
      <div className="w-tools" aria-label="쓰기 환경">
        <label className="w-bright">배경 밝기 <input type="range" min="0" max="100" value={p.dim} onChange={(e) => p.onDim(+e.target.value)} /></label>
        <label className="w-bright">글 영역 <input type="range" min="40" max="100" value={p.op} onChange={(e) => p.onOp(+e.target.value)} /></label>
        <span className="seg w-font" role="group" aria-label="본문 글꼴">
          {[['gowun', '고운바탕'], ['dodum', '고운돋움'], ['maru', '마루부리']].map(([v, l]) => (
            <button key={v} aria-pressed={p.bodyFont === v} onClick={() => { p.onBodyFont(v); bodyRef.current?.focus({ preventScroll: true }); }}>{l}</button>))}
        </span>
        <button className="btn ghost sm" id="w-calm" aria-pressed={p.calm} onClick={() => p.onCalm(!p.calm)}>풍경 움직임</button>
      </div>
      <header className="w-head">
        <p className="w-date">
          <label className="w-num w-datepick" title="날짜 바꾸기"><span className="w-cal" aria-hidden="true" dangerouslySetInnerHTML={{ __html: CAL }} />{fmt(date)}<input type="date" value={date} max={today()} required disabled={!editing || busy} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="날짜" /></label>
          <span>{saved ? '간직한 일기' : `${p.ordinal}번째 일기`}</span><span>{p.timeLabel}</span>
        </p>
        <input className="w-title" type="text" maxLength={100} placeholder="오늘의 제목" aria-label="제목" autoComplete="off" value={title} readOnly={!editing} onChange={(e) => setTitle(e.target.value)} />
        <p className="w-hint">제목은 비워 두어도 괜찮아요</p>
      </header>
      <textarea ref={bodyRef} className="w-body" maxLength={20000} placeholder="오늘은 어떤 하루였나요?" aria-label="본문" value={body} readOnly={!editing} onChange={(e) => setBody(e.target.value)} />
      {(phase === 'analyzing' || phase === 'result' || phase === 'analyze-failed') && (
        <div className="w-result" role="status">
          {phase === 'analyzing' && <p>하루를 읽는 중…</p>}
          {phase === 'result' && <>
            <p>{acts.length ? '오늘의 활동이에요. 다르면 눌러서 고쳐 주세요.' : '찾은 활동이 없어요. 해당하는 활동을 골라 주세요.'}</p>
            <span className="seg" role="group" aria-label="활동">{ACTIVITIES.map((k) => <button key={k} aria-pressed={acts.includes(k)} onClick={() => toggle(k)}><i className={`pip ${k}`} />{ACT[k][0]}</button>)}</span>
          </>}
          {phase === 'analyze-failed' && <p>일기는 안전하게 간직했어요. 활동 분석만 실패했어요.</p>}
        </div>
      )}
      {err && <p className="w-err" role="alert">{err}</p>}
      <footer className="w-foot">
        {editing ? <>
          <button className="btn ghost" onClick={close} disabled={busy}>{armed === 'close' ? '저장하지 않고 닫기' : '마을로 돌아가기'}</button>
          {saved && <button className="btn ghost" onClick={remove} disabled={busy}>{phase === 'deleting' ? '지우는 중…' : armed === 'delete' ? '정말 지울까요?' : '지우기'}</button>}
          <span className="w-count">{body.length.toLocaleString()}자</span>
          <button className="btn primary" onClick={save} disabled={busy}>{phase === 'saving' ? '간직하는 중…' : '간직하기'}</button>
        </> : <>
          {phase === 'analyze-failed' && <button className="btn ghost" onClick={() => analyze()}>다시 분석하기</button>}
          {phase === 'result' && <button className="btn ghost" onClick={() => { setPhase('edit'); setArmed(''); }}>다시 고치기</button>}
          <span className="w-count">{body.length.toLocaleString()}자</span>
          <button className="btn primary" onClick={close} disabled={phase === 'analyzing'}>마을로 돌아가기</button>
        </>}
      </footer>
    </section>
  );
}
