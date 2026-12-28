import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DT, GOOD_EARLY, OVER_PAY, PERFECT, Run } from '../src/sim/run.ts';
import { GEAR, TIDES, TIDE_GOAL, TIDE_NEED, TIDE_TOP, gearCost, tide } from '../src/sim/gear.ts';
import { SPECIES, VALUE } from '../src/sim/species.ts';
import { BOTS, pilot, play } from '../tools/bots.ts';

const until = (r: Run, ok: () => boolean, before: () => void = () => undefined, sec = 60): boolean => { for (let i = 0; i < sec / DT; i++) { if (ok()) return true; before(); r.step(); } return ok(); };
/** Brings a run to the moment `left` seconds before a real bite. */
const toBite = (r: Run, left: number): void => { assert.ok(until(r, () => { const a = r.attacker(); return !!a && !a.huge && !a.beats[a.beat].feint && r.untilBite(a) <= left && r.untilBite(a) > left - 2 * DT; }), 'a bite comes'); };

test('the same seed plays the same trip', () => { const a = play(BOTS.okay, 11), b = play(BOTS.okay, 11); assert.deepEqual([a.tier, a.hp, a.payout(), a.time], [b.tier, b.hp, b.payout(), b.time]); });
test('a strike as the teeth meet is perfect and the catch becomes the bait', () => { const r = new Run({ seed: 5 }); toBite(r, 0.02); r.strike(); assert.equal(r.perfects, 1); assert.equal(r.tier, 1); assert.equal(r.chain.length, 1); });
test('an earlier strike still hooks, with a fight and no streak', () => { const r = new Run({ seed: 5 }); toBite(r, (PERFECT + GOOD_EARLY) / 2); r.strike(); assert.equal(r.tier, 1); assert.equal(r.perfects, 0); assert.ok(r.fight); });
test('never striking costs strands until the line snaps, and a snapped line pays 30%', () => {
  const r = new Run({ seed: 9, startTier: 2 }); r.chain.push({ sp: 'mackerel', tier: 2, cm: 30, kg: 0.4, perfect: false, gold: false }); assert.ok(until(r, () => r.phase !== 'dive', () => { r.vigor = 1; }, 120)); assert.equal(r.phase, 'snapped'); assert.equal(r.hp, 0);
  const p = r.payout(); assert.ok(p.lost); assert.equal(p.total, Math.round((VALUE[2] + r.gulpCoins + r.chests * (20 + r.deepest * 0.15)) * 0.3));
});
test('tying the line again puts the trip back where it was', () => { const r = new Run({ seed: 9, startTier: 2 }); until(r, () => r.phase !== 'dive', () => { r.vigor = 1; }, 120); assert.equal(r.phase, 'snapped'); r.revive(); assert.equal(r.phase, 'dive'); assert.ok(r.hp >= 1); assert.equal(r.revived, 1); assert.ok(!r.payout().lost); });
test('no fish bigger than the tide allows is ever hooked, and overtime pays more each time', () => {
  for (const lv of [1, 4]) for (const seed of [1, 2, 3]) { const r = play(BOTS.skilled, seed, { tide: lv }); assert.ok(r.chain.every((c) => c.tier <= TIDE_TOP[lv - 1])); const o = r.chain.filter((c) => c.over).map((c) => c.over); assert.deepEqual(o, o.map((_, i) => i + 1)); }
  const base = { sp: 'mackerel', tier: 2, cm: 30, kg: 0.4, perfect: false, gold: false }, a = new Run({ seed: 1 }), b = new Run({ seed: 1 }); a.chain.push({ ...base }); b.chain.push({ ...base, over: 5 }); assert.equal(b.payout().chain, Math.round(a.payout().chain * (1 + 5 * OVER_PAY)));
});
test('reeling in ends in a leap and a payout', () => { const r = new Run({ seed: 5 }); toBite(r, 0.02); r.strike(); r.reel(); assert.equal(r.phase, 'rise'); const fly = pilot(BOTS.okay, 3); assert.ok(until(r, () => r.phase === 'over', () => { fly(r); }, 40)); assert.ok(r.hp > 0 && r.leapT > 0 && r.payout().total > 0); });
test('tides and gear only ever go up', () => {
  assert.deepEqual([TIDE_GOAL.length, TIDE_TOP.length, TIDE_NEED.length], [TIDES, TIDES, TIDES - 1]); for (let i = 1; i < TIDES; i++) { assert.ok(tide(i + 1).speed > tide(i).speed && tide(i + 1).pay > tide(i).pay); } for (let i = 0; i < TIDES; i++) assert.ok(TIDE_GOAL[i] <= TIDE_TOP[i]);
  for (const g of GEAR) for (let l = 1; l < g.max; l++) assert.ok(gearCost(g, l) > gearCost(g, l - 1)); assert.equal(SPECIES.length, 18); for (let i = 1; i < VALUE.length; i++) assert.ok(VALUE[i] > VALUE[i - 1]);
});
