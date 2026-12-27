import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
const box = new Map<string, string>(); (globalThis as unknown as { localStorage: object }).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
const { BONUS_CAP, REVIVE_PEARLS, Store, TRAP_HOURS, fresh, repair } = await import('../src/meta/save.ts'), { Run } = await import('../src/sim/run.ts'), { TIDE_GOAL, TIDE_NEED } = await import('../src/sim/gear.ts'), { KINDS } = await import('../src/meta/jobs.ts');
beforeEach(() => box.clear());
const landed = (tier: number) => { const r = new Run({ seed: 1 }); for (let i = 1; i <= tier; i++) r.chain.push({ sp: ['', 'damsel', 'mackerel', 'seabream', 'yellowtail'][Math.min(i, 4)], tier: i, cm: 40, kg: 1, perfect: true, gold: false }); r.tier = tier; r.hp = 2; r.perfects = 3; r.gulps = 200; r.deepest = 160; r.bestCombo = 140; r.grazes = 1; r.photo = 1; return r; };

test('a damaged save keeps what can be kept', () => {
  assert.deepEqual(repair('nonsense', 'ko'), fresh('ko')); const s = repair({ coins: 120.4, pearls: 'x', gear: { hook: 99, line: -3 }, tide: 9, tideMax: 4, lures: [2, 77], lure: 77, album: { mackerel: { n: 2, cm: 30 }, unicorn: { n: 1 } }, settings: { sound: 7, lang: 'xx' }, jobs: 'no' }, 'en');
  assert.equal(s.coins, 120); assert.equal(s.pearls, 5); assert.equal(s.gear.hook, 15); assert.equal(s.gear.line, 0); assert.equal(s.tide, 4); assert.deepEqual(s.lures, [0, 2]); assert.equal(s.lure, 0); assert.deepEqual(Object.keys(s.album), ['mackerel']); assert.equal(s.settings.sound, 1); assert.equal(s.settings.lang, 'en'); assert.equal(s.jobs.length, 3);
});
test('a trip is saved and survives a reload', () => { const a = new Store('ko'), r = landed(2), out = a.settle(r); assert.equal(a.s.coins, out.total); assert.ok(out.fresh.includes('mackerel')); const b = new Store('ko'); assert.deepEqual(b.s, a.s); });
test('the next tide opens after enough landings of the asked size, never from a snapped line', () => {
  const st = new Store('ko'), dead = landed(4); dead.hp = 0; st.settle(dead); assert.equal(st.s.tideMax, 1); assert.deepEqual(st.s.album, {}); st.settle(landed(TIDE_GOAL[0] - 1)); assert.equal(st.s.tideMax, 1); for (let i = 0; i < TIDE_NEED[0]; i++) st.settle(landed(TIDE_GOAL[0])); assert.equal(st.s.tideMax, 2); assert.equal(st.s.tideDone, 0);
});
test('nothing can be bought without the money', () => { const st = new Store('ko'); assert.equal(st.buyGear('hook'), false); st.s.coins = 90; assert.equal(st.buyGear('hook'), true); assert.equal(st.s.coins, 0); assert.equal(st.buyLure(5), false); assert.equal(st.spendPearls(REVIVE_PEARLS), false); assert.equal(st.s.pearls, 5); });
test('bonuses stop at the daily cap and start again the next day', () => { const st = new Store('ko'), d = Date.UTC(2027, 0, 5, 3); for (let i = 0; i < BONUS_CAP; i++) { assert.ok(st.bonusLeft(d) > 0); st.useBonus(d); } assert.equal(st.bonusLeft(d), 0); assert.equal(st.bonusLeft(d + 864e5), BONUS_CAP); });
test('the trap fills over four hours', () => { const st = new Store('ko'), d = 1.8e12; assert.equal(st.trapReady(d), 1); const g = st.liftTrap(d); assert.equal(st.s.coins, g.coins); assert.ok(st.trapReady(d + 3600e3) < 1); assert.equal(st.trapReady(d + TRAP_HOURS * 3600e3), 1); });
test('jobs pay once and are replaced by different ones', () => { const st = new Store('ko'); let paid = 0; for (let i = 0; i < 40; i++) { const p0 = st.s.pearls, r = landed(4), out = st.settle(r); paid += out.jobs.length; assert.ok(st.s.pearls - p0 >= out.jobs.reduce((a, j) => a + j.pay, 0)); assert.equal(new Set(st.s.jobs.map((j) => j.id)).size, 3); for (const j of st.s.jobs) { assert.ok(j.now < j.goal); assert.ok(KINDS.some((k) => k.id === j.id)); } } assert.ok(paid > 3); });
test('erasing keeps what was paid for', () => { const st = new Store('ko'); st.s.noAds = true; st.s.coins = 500; st.wipe(); assert.equal(st.s.coins, 0); assert.equal(st.s.noAds, true); });
