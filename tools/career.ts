import { BOTS, play } from './bots.ts';
/** How a player grows over many trips: node tools/career.ts [trips] [bot...]  Spends every coin on the cheapest gear after each trip. */
(globalThis as unknown as { localStorage: object }).localStorage = { getItem: () => null, setItem: () => undefined };
const { Store } = await import('../src/meta/save.ts'), { GEAR, gearCost } = await import('../src/sim/gear.ts');
const [trips, ...who] = process.argv.slice(2), N = +(trips ?? 60);
for (const id of who.length ? who : ['novice', 'okay', 'skilled']) {
  const st = new Store('ko'), rows: string[] = []; let sec = 0, earned = 0, bought = 0, jobs = 0;
  for (let i = 1; i <= N; i++) {
    const r = play(BOTS[id], i * 31 + 5, { tide: st.s.tide, gear: { ...st.s.gear } }), a = st.settle(r); sec += r.time + 12; earned += a.total; jobs += a.jobs.length;
    for (;;) { const next = GEAR.filter((g) => st.s.gear[g.id] < g.max).sort((x, y) => gearCost(x, st.s.gear[x.id]) - gearCost(y, st.s.gear[y.id]))[0]; if (!next || !st.buyGear(next.id)) break; bought++; }
    if ([1, 3, 5, 10, 20, 30, 45, 60, 80, 120].includes(i)) rows.push(`${String(i).padStart(3)}판 ${String(Math.round(sec / 60)).padStart(3)}분  물때 ${String(st.s.tideMax).padStart(2)}  장비 ${String(bought).padStart(2)}  도감 ${Object.keys(st.s.album).length}  일감 ${jobs}  진주 ${st.s.pearls}  번 돈 ${earned}`);
  }
  console.log(`\n${id}\n${rows.join('\n')}`);
}
