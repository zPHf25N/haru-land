import type { World } from './world.js';
export const reduced: boolean;
export interface Director {
  titleStartPose(): void; title(isTitle: () => boolean): Promise<void>; stop(): void; enter(): Promise<void>;
  card(at: number[], isHome: boolean): Promise<void>; menu(el: HTMLElement | null, isFirst: boolean): Promise<void>;
  restore(t?: number): Promise<void>; forget(): void; to(at: number[], zoom?: number): Promise<void>;
  openWriting(calm: () => boolean): Promise<void>; calm(on: boolean): void; closeWriting(quick?: boolean): Promise<void>;
}
export function createDirector(world: World): Director;
