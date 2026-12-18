// minimal types for the JS village engine (kept as plain JS from the prototype)
export interface Plot { name: string; at: number[]; act?: 'study' | 'exercise' | 'rest' | 'social'; area: string }
export interface AreaDef { name: string; bounds: number[]; center: number[] }
export const PLOTS: Record<string, Plot>;
export const AREAS: Record<string, AreaDef>;
export interface World {
  PLOTS: Record<string, Plot>; AREAS: Record<string, AreaDef>; controls: { enabled: boolean }; st: { timeName: string; flow: boolean };
  setVillage(v: unknown): void; setMode(m: string): void; setPx(n: number): void; setTime(name: string, instant?: boolean): void;
  pick(x: number, y: number): string | null; project(at: number[]): { x: number; y: number }; onFrame(f: (dt: number) => void): void;
  readonly flying: boolean;
}
export function createWorld(canvas: HTMLCanvasElement): World;
