/** One attack is a list of beats. A feint closes the jaws only part of the way and opens again. */
export interface Beat { wind: number; lunge: number; feint?: boolean }
export type Pattern = 'plain' | 'fast' | 'feint' | 'nibble' | 'suck' | 'ambush';

export const PATTERNS: Record<Pattern, readonly Beat[]> = {
  plain: [{ wind: 0.62, lunge: 0.42 }],
  fast: [{ wind: 0.5, lunge: 0.25 }],
  feint: [{ wind: 0.5, lunge: 0.32, feint: true }, { wind: 0.34, lunge: 0.36 }],
  nibble: [{ wind: 0.42, lunge: 0.26, feint: true }, { wind: 0.2, lunge: 0.24, feint: true }, { wind: 0.24, lunge: 0.32 }],
  suck: [{ wind: 0.55, lunge: 0.72 }],
  ambush: [{ wind: 0.3, lunge: 0.3 }],
};

export interface Species {
  id: string;
  ko: string;
  en: string;
  tier: number;
  pattern: Pattern;
  /** Metres of water where it is met: [from, to]. */
  depth: readonly [number, number];
  /** Real length in cm: [common, trophy]. */
  cm: readonly [number, number];
  /** kg at the common length; weight grows with the cube of the length. */
  kg: number;
  glow?: boolean;
}

export const TOP_TIER = 8;

export const SPECIES: readonly Species[] = [
  { id: 'damsel', ko: '자리돔', en: 'Pearl Damsel', tier: 1, pattern: 'plain', depth: [0, 90], cm: [13, 19], kg: 0.09 },
  { id: 'scad', ko: '전갱이', en: 'Horse Mackerel', tier: 1, pattern: 'fast', depth: [0, 400], cm: [28, 48], kg: 0.3 },
  { id: 'mackerel', ko: '고등어', en: 'Chub Mackerel', tier: 2, pattern: 'plain', depth: [0, 400], cm: [36, 58], kg: 0.6 },
  { id: 'rockfish', ko: '쏨뱅이', en: 'Marbled Rockfish', tier: 2, pattern: 'suck', depth: [0, 500], cm: [28, 42], kg: 0.7 },
  { id: 'seabream', ko: '참돔', en: 'Red Seabream', tier: 3, pattern: 'plain', depth: [0, 700], cm: [62, 108], kg: 4.2 },
  { id: 'barracuda', ko: '창꼬치', en: 'Great Barracuda', tier: 3, pattern: 'fast', depth: [0, 700], cm: [105, 180], kg: 9 },
  { id: 'yellowtail', ko: '방어', en: 'Yellowtail', tier: 4, pattern: 'plain', depth: [0, 900], cm: [92, 150], kg: 9.5 },
  { id: 'grouper', ko: '자바리', en: 'Longtooth Grouper', tier: 4, pattern: 'suck', depth: [0, 900], cm: [98, 160], kg: 22 },
  { id: 'moray', ko: '곰치', en: 'Giant Moray', tier: 4, pattern: 'ambush', depth: [0, 900], cm: [170, 290], kg: 18 },
  { id: 'tuna', ko: '참다랑어', en: 'Bluefin Tuna', tier: 5, pattern: 'fast', depth: [0, 1200], cm: [215, 320], kg: 230 },
  { id: 'sailfish', ko: '돛새치', en: 'Sailfish', tier: 5, pattern: 'nibble', depth: [0, 1200], cm: [240, 340], kg: 58 },
  { id: 'hammerhead', ko: '귀상어', en: 'Hammerhead', tier: 6, pattern: 'feint', depth: [0, 1600], cm: [370, 600], kg: 320 },
  { id: 'whiteshark', ko: '백상아리', en: 'Great White', tier: 6, pattern: 'plain', depth: [0, 1600], cm: [460, 640], kg: 1100 },
  { id: 'angler', ko: '초롱아귀', en: 'Abyss Angler', tier: 6, pattern: 'ambush', depth: [380, 9999], cm: [260, 420], kg: 480, glow: true },
  { id: 'spermwhale', ko: '향유고래', en: 'Sperm Whale', tier: 7, pattern: 'suck', depth: [0, 9999], cm: [1500, 2070], kg: 41000 },
  { id: 'squid', ko: '대왕오징어', en: 'Giant Squid', tier: 7, pattern: 'nibble', depth: [0, 9999], cm: [1000, 1800], kg: 240, glow: true },
  { id: 'megalodon', ko: '메갈로돈', en: 'Megalodon', tier: 8, pattern: 'feint', depth: [0, 9999], cm: [1650, 2400], kg: 52000 },
  { id: 'leviathan', ko: '해룡', en: 'Sea Dragon', tier: 8, pattern: 'nibble', depth: [0, 9999], cm: [3600, 5200], kg: 88000, glow: true },
];

export const BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

/** Coins one landed fish of each tier is worth (index 0 is the bare lure). */
export const VALUE = [0, 6, 14, 32, 72, 160, 360, 820, 1900] as const;

/** Metres of water one view unit stands for, per tier: the bigger the bait, the wider the view. */
export const metresPerUnit = (tier: number): number => 0.9 * 1.5 ** tier;

export function candidates(tier: number, depth: number): Species[] {
  const fit = SPECIES.filter((s) => s.tier === tier && depth >= s.depth[0] && depth <= s.depth[1]);
  return fit.length ? fit : SPECIES.filter((s) => s.tier === tier);
}

export function weightAt(s: Species, cm: number): number {
  return s.kg * (cm / s.cm[0]) ** 3;
}
