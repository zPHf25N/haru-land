import { createClient, type PostgrestError } from '@supabase/supabase-js';

// Browser client: only the project URL and the publishable/anon key (RLS + SECURITY DEFINER RPCs guard everything).
// the Data API page shows the REST endpoint (…/rest/v1/); the client wants the project base URL
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;
export const configured = !!(url && key);
export const supabase = createClient(url || 'http://localhost', key || 'missing-key');

export type Activity = 'study' | 'exercise' | 'rest' | 'social';
export const ACTIVITIES: Activity[] = ['study', 'exercise', 'rest', 'social'];
export type BuildingType = 'home' | 'library' | 'gym' | 'park' | 'cafe';
export type AreaCode = 'starter' | 'east_01' | 'south_01';

export interface Diary {
  id: string; user_id: string; entry_date: string; title: string | null; content: string;
  analysis_status: 'pending' | 'completed'; analysis_source: 'mock' | 'manual' | null; revision: number;
  created_at: string; updated_at: string; diary_activities?: { activity_type: Activity }[];
}
export interface Building { building_type: BuildingType; area_code: AreaCode; level: number; xp: number; activity_days: number; is_unlocked: boolean }
export interface Area { area_code: AreaCode; is_unlocked: boolean; village_buildings: Building[] }
export interface Village { id: string; level: number; diary_days: number; total_xp: number; village_areas: Area[] }
export interface Profile { id: string; nickname: string | null; village_name: string }

/* ── errors: one Korean message per failure the UI can show ── */
export class ApiError extends Error { constructor(message: string, public code?: string) { super(message); } }
function fail(e: PostgrestError | { message: string; code?: string } | null): never {
  const code = e?.code, m = e?.message || '';
  if (code === 'PT409') throw new ApiError('다른 곳에서 먼저 바뀐 일기예요. 최신 내용을 다시 불러왔어요.', code);
  if (code === 'PT404') throw new ApiError('일기를 찾을 수 없어요. 이미 지워졌을 수 있어요.', code);
  if (code === 'PT422') throw new ApiError('지원하지 않는 활동이에요.', code);
  if (code === '42501' || /JWT|auth/i.test(m)) throw new ApiError('로그인이 필요해요. 다시 로그인해 주세요.', code);
  if (code === '23514') throw new ApiError('내용을 확인해 주세요. 본문은 비울 수 없고 제목은 100자까지예요.', code);
  if (/fetch|network|Failed to/i.test(m)) throw new ApiError('네트워크에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.', code);
  throw new ApiError(m || '알 수 없는 오류가 났어요.', code);
}
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) fail(error);
  return data as T;
}

/* ── reads (RLS: only the caller's rows) ── */
export async function loadAll() {
  const [p, v, d] = await Promise.all([
    supabase.from('profiles').select('id, nickname, village_name').single(),
    supabase.from('villages').select('id, level, diary_days, total_xp, village_areas(area_code, is_unlocked, village_buildings(building_type, area_code, level, xp, activity_days, is_unlocked))').single(),
    supabase.from('diary_entries').select('*, diary_activities(activity_type)').order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
  ]);
  for (const r of [p, v, d]) if (r.error) fail(r.error);
  return { profile: p.data as Profile, village: v.data as Village, diaries: (d.data ?? []) as Diary[] };
}

/* ── writes: growth is recalculated by the database inside each RPC ── */
export const createDiary = (date: string, content: string, title: string | null) =>
  rpc<Diary>('create_diary', { p_entry_date: date, p_content: content, p_title: title });
export const updateDiary = (d: Pick<Diary, 'id' | 'revision'>, date: string, content: string, title: string | null) =>
  rpc<Diary>('update_diary', { p_id: d.id, p_expected_revision: d.revision, p_entry_date: date, p_content: content, p_title: title });
export const deleteDiary = (d: Pick<Diary, 'id' | 'revision'>) => rpc<null>('delete_diary', { p_id: d.id, p_expected_revision: d.revision });
export const analyzeDiary = (d: Pick<Diary, 'id' | 'revision'>) => rpc<Diary>('analyze_diary', { p_id: d.id, p_expected_revision: d.revision });
export const setActivities = (d: Pick<Diary, 'id' | 'revision'>, acts: Activity[]) =>
  rpc<Diary>('set_diary_activities', { p_id: d.id, p_expected_revision: d.revision, p_activities: acts });
export async function fetchDiary(id: string) {
  const { data, error } = await supabase.from('diary_entries').select('*, diary_activities(activity_type)').eq('id', id).maybeSingle();
  if (error) fail(error);
  return data as Diary | null;
}
export async function updateProfile(id: string, nickname: string | null, villageName: string) {
  const { error } = await supabase.from('profiles').update({ nickname, village_name: villageName }).eq('id', id);
  if (error) fail(error);
}

/* ── auth ── */
export function authMessage(m: string) {
  if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (/already registered|already exists/i.test(m)) return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (/Password should be|weak/i.test(m)) return '비밀번호는 6자 이상으로 정해 주세요.';
  if (/valid email|invalid format|Unable to validate email/i.test(m)) return '이메일 주소를 확인해 주세요.';
  if (/Email not confirmed/i.test(m)) return '가입 확인 메일의 링크를 먼저 눌러 주세요.';
  if (/rate limit/i.test(m)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  if (/fetch|network/i.test(m)) return '네트워크에 연결할 수 없어요.';
  return m;
}

/* ── view model for the 3D village: straight from the rows, no rules re-derived ── */
export interface VillageView { homeLevel: number; areas: Record<AreaCode, boolean>; buildings: Record<string, { level: number; unlocked: boolean; days: number }> }
export function villageView(v: Village): VillageView {
  const areas = { starter: true, east_01: false, south_01: false } as Record<AreaCode, boolean>, buildings: VillageView['buildings'] = {};
  let homeLevel = 1;
  for (const a of v.village_areas) {
    areas[a.area_code] = a.is_unlocked;
    for (const b of a.village_buildings) {
      if (b.building_type === 'home') homeLevel = b.level;
      else buildings[b.building_type] = { level: b.level, unlocked: b.is_unlocked, days: b.activity_days };
    }
  }
  return { homeLevel, areas, buildings };
}

// local calendar date (the diary date is a plain date, not UTC)
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
