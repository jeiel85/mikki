// node tools/play.mjs outPrefix WxH[@scale][xSpeed] step [step...]  — drives the real game in a headless browser and photographs it
// steps: shot:name | click:css-or-text | wait:seconds | until:js (r = the run, g = the game) | bot:name | save:js (s = the save, before loading) | js:code | lang:en | touch
import { chromium } from 'playwright';
const [out, size, ...steps] = process.argv.slice(2), [, w, h, sc, speed] = size.match(/(\d+)x(\d+)(?:@([\d.]+))?(?:x([\d.]+))?/), K = +(speed ?? 1);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const lang = steps.includes('lang:en') ? 'en-US' : 'ko-KR', ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(sc ?? 1), locale: lang, hasTouch: steps.includes('touch'), isMobile: steps.includes('touch') }), p = await ctx.newPage(); let bad = 0;
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) { bad++; console.log(m.type(), m.text().slice(0, 900)); } }); p.on('pageerror', (e) => { bad++; console.log('PAGE', e.stack?.slice(0, 900)); }); p.on('requestfailed', (r) => console.log('REQ', r.url()));
await p.addInitScript((k) => { if (k === 1) return; const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window); performance.now = () => now() * k; window.requestAnimationFrame = (f) => raf((x) => f(x * k)); }, K);
const save = steps.find((s) => s.startsWith('save:')); if (save) { await p.goto('http://localhost:3177/font/LICENSE-Pretendard.txt'); await p.evaluate(async (code) => { const m = await import('/src/meta/save.ts'), s = m.fresh('ko'); new Function('s', code)(s); localStorage.setItem('mikki.save.1', JSON.stringify(s)); }, save.slice(5)); }
await p.goto('http://localhost:3177/'); await p.waitForSelector('.title', { timeout: 30000 }); await p.waitForTimeout(500);
for (const st of steps) {
  const i = st.indexOf(':'), op = i < 0 ? st : st.slice(0, i), a = st.slice(i + 1), t0 = Date.now();
  try {
    if (op === 'shot') await p.screenshot({ path: `${out}-${a}.png` });
    else if (op === 'wait') await p.waitForTimeout(+a * 1000);
    else if (op === 'click') await (/^[.#\[]/.test(a) ? p.locator(a).last() : p.getByRole('button', { name: a }).last()).click({ timeout: 4000 });
    else if (op === 'js') { const v = await p.evaluate((code) => new Function('g', 'r', code)(window.game, window.game.run), a); if (v !== undefined) console.log(JSON.stringify(v)); }
    else if (op === 'bot') await p.evaluate(async (name) => { const m = await import('/tools/bots.ts'), g = window.game, f = m.pilot(m.BOTS[name], 7), r = g.run, step = r.step.bind(r); r.step = () => { if (!window.hands) f(r); step(); }; }, a);
    else if (op === 'until') await p.waitForFunction((code) => new Function('g', 'r', `return ${code}`)(window.game, window.game.run), a, { timeout: 45000, polling: 30 });
  } catch (e) { console.log('STEP', st, String(e.message).split('\n')[0], await p.evaluate(() => { const r = window.game?.run; return r ? `${r.phase} t${r.tier} hp${r.hp} d${Math.round(r.depth)}` : window.game?.state; })); await p.screenshot({ path: `${out}-fail.png` }); bad++; break; }
  if (process.env.TIME) console.log(st.slice(0, 40), Date.now() - t0);
}
console.log(bad ? `${bad} problems` : 'clean'); await b.close();
