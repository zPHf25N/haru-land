import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, configured, loadAll, type Diary, type Profile, type Village } from './api';

export interface HaruData { profile: Profile; village: Village; diaries: Diary[] }
export type Status = 'signed-out' | 'loading' | 'ready' | 'error';

// session + everything the UI shows, reloaded after each write (the database has already recalculated growth by then)
export function useHaru() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const [data, setData] = useState<HaruData | null>(null);
  const [status, setStatus] = useState<Status>('signed-out');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!configured) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const reload = useCallback(async () => {
    try { const d = await loadAll(); setData(d); setStatus('ready'); setError(''); return d; }
    catch (e) { setError((e as Error).message); setStatus((s) => (s === 'ready' ? s : 'error')); throw e; }
  }, []);

  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) { setData(null); setStatus('signed-out'); return; }
    setStatus('loading'); reload().catch(() => {});
  }, [uid, reload]);

  return { session, authReady, data, status, error, reload };
}

// consecutive diary days ending today or yesterday (a display stat, not a growth rule)
export function streak(diaries: Diary[]) {
  const days = new Set(diaries.map((d) => d.entry_date)), d = new Date(), key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (days.has(key(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
