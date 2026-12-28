import { Rng } from '../sim/rng.ts';
import type { Run } from '../sim/run.ts';
import { SPECIES } from '../sim/species.ts';
import type { Save } from './save.ts';

/** Three standing jobs; finishing one pays pearls and brings the next. `sum` jobs add up over trips, the rest need one good trip. */
export interface Job { id: string; goal: number; now: number; pay: number }
interface Kind { id: string; sum: boolean; goals: readonly (readonly [number, number])[]; from: number; read: (r: Run) => number }
const landed = (r: Run) => r.hp > 0;
export const KINDS: readonly Kind[] = [
  { id: 'land', sum: true, goals: [[6, 3], [15, 4], [40, 6]], from: 0, read: (r) => (landed(r) ? r.chain.length : 0) },
  { id: 'perfect', sum: true, goals: [[5, 3], [15, 4], [40, 7]], from: 0, read: (r) => r.perfects },
  { id: 'gulp', sum: true, goals: [[300, 3], [1000, 4], [3000, 7]], from: 0, read: (r) => r.gulps },
  { id: 'tier', sum: false, goals: [[3, 3], [5, 5], [7, 8], [8, 10]], from: 0, read: (r) => (landed(r) ? r.tier : 0) },
  { id: 'depth', sum: false, goals: [[150, 3], [400, 5], [800, 8]], from: 1, read: (r) => Math.round(r.deepest) },
  { id: 'combo', sum: false, goals: [[120, 3], [300, 5], [600, 8]], from: 1, read: (r) => r.bestCombo },
  { id: 'graze', sum: true, goals: [[3, 3], [10, 5]], from: 2, read: (r) => r.grazes },
  { id: 'clean', sum: false, goals: [[3, 4], [5, 7]], from: 2, read: (r) => (landed(r) && r.bites === 0 ? r.tier : 0) },
  { id: 'photo', sum: true, goals: [[1, 3], [4, 6]], from: 1, read: (r) => (r.photo >= 1 ? 1 : 0) },
  ...SPECIES.filter((s) => s.tier >= 3 && s.tier <= 7).map((s): Kind => ({ id: `sp:${s.id}`, sum: true, goals: [[1, s.tier]], from: s.tier - 2, read: (r) => (landed(r) ? r.chain.filter((c) => c.sp === s.id).length : 0) })),
];
export const freshJobs = (seed: number): Job[] => { void seed; return [{ id: 'land', goal: 6, now: 0, pay: 3 }, { id: 'perfect', goal: 5, now: 0, pay: 3 }, { id: 'tier', goal: 3, now: 0, pay: 3 }]; };

function next(s: Save, not: string[]): Job {
  const rng = new Rng(s.jobSeed++ * 7919), pool = KINDS.filter((k) => !not.includes(k.id) && k.from <= Math.max(1, s.best.tier)), k = rng.pick(pool), step = Math.min(k.goals.length - 1, Math.floor(s.runs / 14 + rng.next() * 0.9)), [goal, pay] = k.goals[step];
  return { id: k.id, goal, now: 0, pay };
}
/** Adds one trip to the jobs, pays the finished ones and replaces them. Returns the finished jobs. */
export function progressJobs(s: Save, run: Run): Job[] {
  const done: Job[] = [];
  s.jobs = s.jobs.map((j) => {
    const k = KINDS.find((x) => x.id === j.id); if (!k) return next(s, s.jobs.map((x) => x.id));
    const v = k.read(run); j.now = Math.min(j.goal, k.sum ? j.now + v : Math.max(j.now, v)); if (j.now < j.goal) return j;
    done.push({ ...j }); s.pearls += j.pay; return next(s, s.jobs.map((x) => x.id));
  });
  return done;
}
