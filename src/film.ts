import { Run, DT } from './sim/run.ts';
import { Stage } from './view/stage.ts';
import { BOTS, pilot } from '../tools/bots.ts';
/** The whole trip played by a bot at a fixed 60 frames a second, so any instant can be photographed. ?bot=skilled&seed=3&tide=1&tier=0 */
const q = new URLSearchParams(location.search), canvas = document.createElement('canvas'); canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; document.body.style.margin = '0'; document.body.append(canvas);
const stage = new Stage(canvas), W = innerWidth, H = innerHeight; stage.quality = +(q.get('q') ?? 2); await stage.load(); stage.resize(W, H, devicePixelRatio); stage.sky((q.get('sky') ?? 'dusk') as 'dusk'); stage.toTitle();
const seed = +(q.get('seed') ?? 1), run = new Run({ seed, tide: +(q.get('tide') ?? 1), viewHalfX: (8 * W) / H, startTier: +(q.get('tier') ?? 0) }), fly = pilot(BOTS[q.get('bot') ?? 'skilled'], seed); let t = 0, on = false, acc = 0, slow = 0; const log: string[] = [], render = stage.post.render.bind(stage.post); let draw = true; stage.post.render = (s, c) => { if (draw) render(s, c); };
const tick = (dt = 1 / 60) => { let sim = 0; if (on) { const k = slow > 0 ? 0.12 : 1; slow -= dt; acc += dt * k; sim = dt * k; while (acc >= DT) { acc -= DT; run.events.length = 0; fly(run); run.step(); for (const e of run.events) { stage.on(e); log.push(`${t.toFixed(2)} ${e.t}`); if (e.t === 'hook') slow = 0.09; } } } stage.frame(dt, sim); t += dt; };
const api = { log, run, stage, start: () => new Promise<void>((r) => { stage.drop(() => { stage.begin(run); on = true; r(); }); }),
  to: async (sec: number) => { draw = false; let n = 0; while (t < sec - 1e-6) { tick(sec - t > 0.3 ? 1 / 30 : 1 / 60); if (++n % 60 === 0) await new Promise((r) => setTimeout(r, 0)); } await new Promise((r) => setTimeout(r, 120)); draw = true; tick(); },
  until: async (ev: string, after = 0, max = 20) => { const from = log.length, end = t + max; draw = false; let n = 0; while (t < end && !log.slice(from).some((l) => l.endsWith(` ${ev}`))) { tick(); if (++n % 60 === 0) await new Promise((r) => setTimeout(r, 0)); } await api.to(t + after); return t; }, now: () => t };
(window as unknown as { film: typeof api }).film = api; document.title = 'ready';
