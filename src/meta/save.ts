import { GEAR, TIDES, TIDE_GOAL, TIDE_NEED, gearCost, noGear, type Gear, type GearId } from '../sim/gear.ts';
import { SPECIES } from '../sim/species.ts';
import type { Run } from '../sim/run.ts';
import { freshJobs, progressJobs, type Job } from './jobs.ts';

export type Lang = 'ko' | 'en';
export interface Entry { n: number; gold: number; cm: number; kg: number }
export interface Settings { sound: number; music: number; haptic: boolean; calm: boolean; quality: number; lang: Lang }
export interface Save {
  v: 1; coins: number; pearls: number; gear: Gear; tide: number; tideMax: number; /** Landings already made towards the next tide. */ tideDone: number; runs: number; taught: boolean; lure: number; lures: number[];
  best: { total: number; tier: number; depth: number; combo: number }; album: Record<string, Entry>; jobs: Job[]; jobSeed: number;
  /** When the trap was last set, in ms. */
  trap: number; noAds: boolean; /** Pearl packs already handed out, so one purchase is never given twice. */ tokens: string[]; bonus: { day: string; used: number }; settings: Settings;
}
export const TRAP_HOURS = 4;
/** Bonuses that cost an advert (or nothing, once adverts are bought out) per day. */
export const BONUS_CAP = 10;
export const REVIVE_PEARLS = 10, REROLL_PEARLS = 3;
export const LURES: readonly { id: number; ko: string; en: string; pearls: number; tint: [number, number, number] }[] = [
  { id: 0, ko: '주황 부표', en: 'Buoy Orange', pearls: 0, tint: [1, 0.36, 0.1] }, { id: 1, ko: '은멸치', en: 'Silver Sprat', pearls: 25, tint: [0.72, 0.8, 0.84] },
  { id: 2, ko: '청개구리', en: 'Tree Frog', pearls: 25, tint: [0.42, 0.74, 0.16] }, { id: 3, ko: '먹물', en: 'Squid Ink', pearls: 50, tint: [0.05, 0.06, 0.09] },
  { id: 4, ko: '동백', en: 'Camellia', pearls: 50, tint: [0.78, 0.05, 0.08] }, { id: 5, ko: '놋쇠', en: 'Brass', pearls: 120, tint: [0.86, 0.6, 0.16] },
];
const KEY = 'mikki.save.1';

export const fresh = (lang: Lang): Save => ({
  v: 1, coins: 0, pearls: 5, gear: noGear(), tide: 1, tideMax: 1, tideDone: 0, runs: 0, taught: false, lure: 0, lures: [0], best: { total: 0, tier: 0, depth: 0, combo: 0 }, album: {}, jobs: freshJobs(1), jobSeed: 4, trap: 0, noAds: false, tokens: [],
  bonus: { day: '', used: 0 }, settings: { sound: 0.9, music: 0.7, haptic: true, calm: false, quality: -1, lang },
});

const num = (v: unknown, d: number, lo = 0, hi = 1e12): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
/** Anything unreadable falls back to a sane value, field by field, so a damaged save never loses the rest. */
export function repair(raw: unknown, lang: Lang): Save {
  const d = fresh(lang); if (!raw || typeof raw !== 'object') return d; const r = raw as Partial<Save>, st = (r.settings ?? {}) as Partial<Settings>;
  for (const g of GEAR) d.gear[g.id] = Math.round(num(r.gear?.[g.id], 0, 0, g.max));
  d.coins = Math.round(num(r.coins, 0)); d.pearls = Math.round(num(r.pearls, d.pearls)); d.tideMax = Math.round(num(r.tideMax, 1, 1, TIDES)); d.tide = Math.round(num(r.tide, 1, 1, d.tideMax)); d.tideDone = Math.round(num(r.tideDone, 0, 0, 9)); d.runs = Math.round(num(r.runs, 0)); d.taught = r.taught === true; d.noAds = r.noAds === true; d.trap = num(r.trap, 0, 0, 1e14);
  d.tokens = Array.isArray(r.tokens) ? r.tokens.filter((x) => typeof x === 'string').slice(-30) : [];
  d.lures = Array.isArray(r.lures) ? [...new Set([0, ...r.lures.filter((x) => LURES.some((l) => l.id === x))])] : [0]; d.lure = d.lures.includes(r.lure as number) ? (r.lure as number) : 0;
  for (const k of ['total', 'tier', 'depth', 'combo'] as const) d.best[k] = num(r.best?.[k], 0);
  for (const s of SPECIES) { const a = r.album?.[s.id]; if (a) d.album[s.id] = { n: num(a.n, 1, 0), gold: num(a.gold, 0), cm: num(a.cm, s.cm[0], 0, 1e5), kg: num(a.kg, s.kg) }; }
  d.jobSeed = num(r.jobSeed, d.jobSeed); if (Array.isArray(r.jobs) && r.jobs.length === 3 && r.jobs.every((j) => j && typeof j.id === 'string' && typeof j.goal === 'number')) d.jobs = r.jobs.map((j) => ({ id: j.id, goal: num(j.goal, 1, 1), now: num(j.now, 0), pay: num(j.pay, 3, 1, 50) }));
  if (r.bonus && typeof r.bonus.day === 'string') d.bonus = { day: r.bonus.day, used: num(r.bonus.used, 0, 0, 1e4) };
  d.settings = { sound: num(st.sound, d.settings.sound, 0, 1), music: num(st.music, d.settings.music, 0, 1), haptic: st.haptic !== false, calm: st.calm === true, quality: Math.round(num(st.quality, -1, -1, 2)), lang: st.lang === 'en' || st.lang === 'ko' ? st.lang : lang };
  return d;
}

export class Store {
  s: Save;
  constructor(lang: Lang) { let raw: unknown = null; try { raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch (e) { console.warn('save unreadable, starting from what can be saved', e); } this.s = repair(raw, lang); }
  write(): void { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (e) { console.warn('save not written', e); } }
  wipe(): void { const { settings, noAds, tokens } = this.s; this.s = { ...fresh(settings.lang), settings, noAds, tokens }; this.write(); }

  /** Something in the gear list can be bought right now. */
  canUpgrade(): boolean { return GEAR.some((g) => this.s.gear[g.id] < g.max && this.s.coins >= gearCost(g, this.s.gear[g.id])); }
  buyGear(id: GearId): boolean { const d = GEAR.find((g) => g.id === id)!, lv = this.s.gear[id], c = gearCost(d, lv); if (lv >= d.max || this.s.coins < c) return false; this.s.coins -= c; this.s.gear[id]++; this.write(); return true; }
  buyLure(id: number): boolean { const l = LURES[id], s = this.s; if (!s.lures.includes(id)) { if (s.pearls < l.pearls) return false; s.pearls -= l.pearls; s.lures.push(id); } s.lure = id; this.write(); return true; }
  spendPearls(n: number): boolean { if (this.s.pearls < n) return false; this.s.pearls -= n; this.write(); return true; }

  // ---- bonuses ----
  private today(now: number): string { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
  bonusLeft(now = Date.now()): number { return this.s.bonus.day === this.today(now) ? Math.max(0, BONUS_CAP - this.s.bonus.used) : BONUS_CAP; }
  useBonus(now = Date.now()): void { const day = this.today(now); if (this.s.bonus.day !== day) this.s.bonus = { day, used: 0 }; this.s.bonus.used++; this.write(); }

  // ---- the trap: something to come back for ----
  trapReady(now = Date.now()): number { if (!this.s.trap) return 1; return Math.max(0, Math.min(1, (now - this.s.trap) / (TRAP_HOURS * 3600e3))); }
  trapPay(): { coins: number; pearls: number } { return { coins: Math.round((40 + Math.min(this.s.best.total, 6000) * 0.12) / 5) * 5, pearls: 2 }; }
  liftTrap(now = Date.now(), twice = false): { coins: number; pearls: number } { const k = twice ? 2 : 1, p = this.trapPay(), coins = p.coins * k, pearls = p.pearls * k; this.s.coins += coins; this.s.pearls += pearls; this.s.trap = now; this.write(); return { coins, pearls }; }

  // ---- after a trip ----
  settle(run: Run): Settled {
    const s = this.s, p = run.payout(), out: Settled = { total: p.total, record: p.total > s.best.total && s.runs > 0, fresh: [], bigger: [], tideUp: 0, jobs: [] };
    s.runs++; s.taught = true; s.coins += p.total; s.pearls += run.pearls;
    if (run.hp > 0) for (const c of run.chain) { const a = s.album[c.sp]; if (!a) { out.fresh.push(c.sp); s.album[c.sp] = { n: 1, gold: c.gold ? 1 : 0, cm: c.cm, kg: c.kg }; s.pearls += 1; } else { a.n++; if (c.gold) a.gold++; if (c.cm > a.cm) { a.cm = c.cm; a.kg = c.kg; out.bigger.push(c.sp); } } }
    s.best.total = Math.max(s.best.total, p.total); s.best.tier = Math.max(s.best.tier, run.hp > 0 ? run.tier : 0); s.best.depth = Math.max(s.best.depth, Math.round(run.deepest)); s.best.combo = Math.max(s.best.combo, run.bestCombo);
    if (run.hp > 0 && run.tide.level === s.tideMax && s.tideMax < TIDES && run.tier >= TIDE_GOAL[s.tideMax - 1] && ++s.tideDone >= TIDE_NEED[s.tideMax - 1]) { s.tideMax++; s.tideDone = 0; s.tide = s.tideMax; out.tideUp = s.tideMax; }
    out.jobs = progressJobs(s, run); this.write(); return out;
  }
  /** Puts a bought pearl pack in the save, once. */
  addPack(token: string, pearls: number): boolean { if (!token || this.s.tokens.includes(token)) return false; this.s.pearls += pearls; this.s.tokens = [...this.s.tokens, token].slice(-30); this.write(); return true; }
  double(total: number): void { this.s.coins += total; this.write(); }
}
export interface Settled { total: number; record: boolean; fresh: string[]; bigger: string[]; tideUp: number; jobs: Job[] }
