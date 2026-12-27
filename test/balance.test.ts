import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, tally } from '../tools/bots.ts';

/** The feel of the first tide, held in place: skill has to matter, and a trip has to stay short. */
test('skill decides how far a trip goes', () => {
  const [m, n, o, s] = ['mash', 'novice', 'okay', 'skilled'].map((b) => tally(BOTS[b], 30, { tide: 1 }));
  assert.ok(m.tier[1] <= 1, `mashing gets nowhere: ${m.tier}`); assert.ok(n.tier[1] >= 2 && n.tier[1] <= 4, `novice ${n.tier}`); assert.ok(o.tier[1] >= 3, `okay ${o.tier}`); assert.ok(m.coins < n.coins && n.coins < o.coins && o.coins < s.coins);
  for (const t of [n, o]) assert.ok(t.time > 20 && t.time < 75, `${t.bot} ${t.time}s`);
});
