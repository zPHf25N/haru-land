import type { Activity } from '../lib/api';

export const ACT: Record<Activity, [string, string]> = {
  study: ['공부', 'var(--study)'], exercise: ['운동', 'var(--exercise)'], rest: ['휴식', 'var(--rest)'], social: ['사교', 'var(--social)'],
};
// 이/가 after a Korean word (batchim check)
export const iga = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
