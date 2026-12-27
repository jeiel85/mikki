import { Run, DT, ARENA_X, clamp, HOME_DIVE } from '../src/sim/run.ts';
import { Rng } from '../src/sim/rng.ts';
import { noGear, type Gear } from '../src/sim/gear.ts';

/** Three stand-in players. `sigma` is the spread of their timing in seconds, `see` how far ahead they plan. */
export interface Bot { name: string; sigma: number; bias: number; dodge: number; greed: (r: Run) => boolean; steer: number; blind?: boolean }
export const BOTS: Record<string, Bot> = {
  mash: { name: 'mash', sigma: 0, bias: 0, dodge: 0, greed: () => true, steer: 0, blind: true },
  novice: { name: 'novice', sigma: 0.14, bias: 0.02, dodge: 0.45, greed: (r) => r.hp > 1 && r.over < 1, steer: 0.45 },
  okay: { name: 'okay', sigma: 0.085, bias: 0.01, dodge: 0.78, greed: (r) => (r.hp > 1 || r.tier < 3) && r.over < 3, steer: 0.75 },
  skilled: { name: 'skilled', sigma: 0.042, bias: 0, dodge: 0.95, greed: (r) => r.over < 7 && (r.hp > 1 || r.over < 2), steer: 1 },
};

/** A bot as a function that is called once before every step. */
export function pilot(bot: Bot, seed: number): (r: Run) => void {
  const rng = new Rng(seed * 7919 + 13);
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += rng.next(); return (s - 3) / Math.SQRT1_2 / 1; };
  const plan = new Map<string, number>(); const evade = new Map<number, number>();
  let mashIn = 0.2, x = 0, y = HOME_DIVE, n = -1;
  return (r) => {
    n++;
    if (r.phase === 'card') { r.choose(rng.int(0, 2)); return; }
    if (r.phase === 'snapped') { r.giveUp(); return; }
    if (r.phase === 'dive') {
      const a = r.attacker();
      if (r.fight && !bot.blind) { if (n % 24 === 0) x = rng.next() < 0.35 + 0.65 * bot.steer ? -r.fight.dir * 3.5 : r.bait.x; }
      else if (bot.blind) {
        mashIn -= DT; if (mashIn <= 0) { mashIn = rng.range(0.12, 0.4); r.strike(); x = rng.range(-ARENA_X, ARENA_X); y = rng.range(-3, 4); }
      } else {
        if (a) {
          const key = `${a.id}:${a.beat}:${a.need}`;
          if (a.huge) {
            if (!evade.has(a.id)) evade.set(a.id, rng.next() < bot.dodge ? 1 : 0);
            if (evade.get(a.id) && r.untilBite(a) < 0.42) { const s = Math.abs(a.y - r.bait.y) > Math.abs(a.x - r.bait.x) ? 'x' : 'y'; if (s === 'x') x = r.bait.x > 0 ? r.bait.x - 2.4 : r.bait.x + 2.4; else y = r.bait.y > 1 ? r.bait.y - 2.4 : r.bait.y + 2.4; evade.set(a.id, 0); }
          } else if (!a.beats[a.beat].feint) {
            if (!plan.has(key)) plan.set(key, gauss() * bot.sigma + bot.bias);
            if (r.untilBite(a) <= plan.get(key)!) { r.strike(); plan.set(key, -9); }
          } else if (bot.sigma > 0.1 && !plan.has(key)) { plan.set(key, 0); if (rng.next() < 0.3) r.strike(); }
        } else if (rng.next() < 0.02 * bot.steer) {
          const good = r.drifts.filter((d) => d.kind !== 'jelly' && d.y < 4 && d.y > -4)[0];
          if (good) { x = good.x; y = good.y; } else { x *= 0.6; y = HOME_DIVE; }
          const bad = r.drifts.find((d) => d.kind === 'jelly' && Math.abs(d.x - x) < 1.1 && Math.abs(d.y - y) < 1.6);
          if (bad) x = clamp(bad.x + (bad.x > 0 ? -1.7 : 1.7), -ARENA_X, ARENA_X);
        }
        if (!bot.greed(r) && r.tier > 0) r.reel();
      }
    } else if (r.phase === 'rise') {
      if (bot.blind) { if (rng.next() < 0.02) x = rng.range(-ARENA_X, ARENA_X); }
      else if (n % Math.round(8 + 20 * (1 - bot.steer)) === 0) {
        // Look along a few columns and swim to the richest safe one.
        let best = -1e9, bx = x;
        for (let c = -6; c <= 6; c++) {
          const cx = c * 0.55; let v = -Math.abs(cx - r.bait.x) * 1.6;
          for (const f of r.small) if (f.y > r.bait.y - 0.5 && f.y < r.bait.y + 6 && Math.abs(f.x - cx) < 1) v += (f.gold ? 4 : 1) * (1 - (f.y - r.bait.y) / 9);
          for (const d of r.drifts) if (d.y > r.bait.y - 0.6 && d.y < r.bait.y + 4.5 && Math.abs(d.x - cx) < d.r + 0.6) v -= 40 * bot.steer;
          for (const h of r.hunters) if (h.huge && Math.abs(h.x - cx) < 1.15) v -= 60 * bot.dodge;
          if (v > best) { best = v; bx = cx; }
        }
        x = bx;
      }
    } else if (r.phase === 'leap' && r.photo < 0) { if (bot.blind ? rng.next() < 0.05 : r.leapT > 1.45 + gauss() * bot.sigma) r.strike(); }
    r.aim(x, y);
  };
}
export function play(bot: Bot, seed: number, o: { tide?: number; gear?: Gear } = {}): Run {
  const r = new Run({ seed, tide: o.tide, gear: o.gear ?? noGear() }), fly = pilot(bot, seed);
  for (let n = 0; n < 120 * 240 && r.phase !== 'over'; n++) { r.events.length = 0; fly(r); r.step(); }
  return r;
}

export interface Tally { bot: string; tier: number[]; coins: number; time: number; perfect: number; snap: number; top: number; gulps: number; combo: number; depth: number }
export function tally(bot: Bot, runs: number, o: { tide?: number; gear?: Gear } = {}, seed0 = 1): Tally {
  const rs = Array.from({ length: runs }, (_, i) => play(bot, seed0 + i, o));
  const med = (a: number[], q = 0.5) => a.sort((p, n) => p - n)[Math.floor(a.length * q)];
  const mean = (a: number[]) => a.reduce((p, n) => p + n, 0) / a.length;
  return {
    bot: bot.name, tier: [med(rs.map((r) => r.tier), 0.25), med(rs.map((r) => r.tier)), med(rs.map((r) => r.tier), 0.75)],
    coins: Math.round(med(rs.map((r) => r.payout().total))), time: Math.round(mean(rs.map((r) => r.time))),
    perfect: +mean(rs.map((r) => r.perfects)).toFixed(1), snap: +mean(rs.map((r) => (r.hp <= 0 ? 1 : 0))).toFixed(2), top: +mean(rs.map((r) => (r.tier >= 8 ? 1 : 0))).toFixed(2),
    gulps: Math.round(mean(rs.map((r) => r.gulps))), combo: Math.round(mean(rs.map((r) => r.bestCombo))), depth: Math.round(mean(rs.map((r) => r.deepest))),
  };
}
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('bots.ts')) {
  const g: Gear = { line: 2, hook: 5, scent: 5, reel: 5, hold: 6 };
  for (const [label, o] of [['tide 1, no gear', {}], ['tide 1, mid gear', { gear: g }], ['tide 8, mid gear', { gear: g, tide: 8 }]] as const) {
    console.log(label); console.table(Object.values(BOTS).map((b) => tally(b, 150, o)));
  }
}
