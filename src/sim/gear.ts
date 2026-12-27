/** Permanent upgrades bought with coins, and the tide levels that make the sea harder and richer. */
export interface Gear { line: number; hook: number; scent: number; reel: number; hold: number }
export type GearId = keyof Gear;
export const noGear = (): Gear => ({ line: 0, hook: 0, scent: 0, reel: 0, hold: 0 });

export interface GearDef { id: GearId; ko: string; en: string; max: number; base: number; grow: number; ko1: (lv: number) => string; en1: (lv: number) => string }
export const GEAR: readonly GearDef[] = [
  { id: 'line', ko: '낚싯줄', en: 'Line', max: 4, base: 300, grow: 4.6, ko1: (l) => `${2 + l + 1}가닥`, en1: (l) => `${2 + l + 1} strands` },
  { id: 'hook', ko: '바늘', en: 'Hook', max: 15, base: 90, grow: 1.6, ko1: (l) => `챔질 여유 +${l * 3}%`, en1: (l) => `Strike window +${l * 3}%` },
  { id: 'scent', ko: '밑밥', en: 'Chum', max: 15, base: 80, grow: 1.6, ko1: (l) => `숨 +${l * 4}%`, en1: (l) => `Breath +${l * 4}%` },
  { id: 'reel', ko: '릴', en: 'Reel', max: 15, base: 100, grow: 1.6, ko1: (l) => `삼키는 입 +${l * 3}%`, en1: (l) => `Rising jaw +${l * 3}%` },
  { id: 'hold', ko: '어창', en: 'Hold', max: 15, base: 110, grow: 1.62, ko1: (l) => `값 +${l * 6}%`, en1: (l) => `Pay +${l * 6}%` },
];
export const gearCost = (d: GearDef, level: number): number => Math.round((d.base * d.grow ** level) / 5) * 5;

/** Korean anglers count the tide in 15 steps from spring to neap: 1물 … 15물. */
export const TIDES = 15;
/** The size that has to be landed to open the next tide. */
export const TIDE_GOAL = [3, 4, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8] as const;
/** The biggest size that takes the bait at each tide, so the giants stay ahead for a long time. */
export const TIDE_TOP = [4, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8, 8] as const;
/** How many times that size has to be landed. */
export const TIDE_NEED = [1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 6] as const;
export interface Tide { level: number; top: number; speed: number; window: number; pay: number; feints: boolean; pair: boolean; drift: number; dark: boolean }
export function tide(level: number): Tide {
  const n = Math.max(1, Math.min(TIDES, level)) - 1;
  return {
    level: n + 1, top: TIDE_TOP[n],
    speed: 1 + n * 0.03,
    window: 1 - n * 0.026,
    pay: 1 + n * 0.1,
    feints: n >= 1,
    pair: n >= 3,
    drift: n >= 6 ? 0.5 + (n - 6) * 0.09 : 0,
    dark: n >= 9,
  };
}
