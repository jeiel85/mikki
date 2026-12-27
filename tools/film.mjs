// node tools/film.mjs out.png WxH "query" step [step...]   step: seconds | +more | event[+after]  — a strip of moments from one trip
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [out, size, query, ...steps] = process.argv.slice(2), [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('console', (m) => { if (m.type() !== 'debug' && !m.text().includes('404')) console.log(m.type(), m.text().slice(0, 1800)); }); p.on('pageerror', (e) => console.log('PAGE', e.message));
await p.goto(`http://localhost:3177/dev/film.html?${query}`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 40000 });
const shots = []; let started = false;
for (const s of steps) {
  if (s === 'start') { await p.evaluate(() => { void window.film.start(); }); started = true; continue; }
  const m = s.match(/^([a-zA-Z]+)(?:\+([\d.]+))?$/);
  if (s === 'reel') { await p.evaluate(() => window.film.run.reel()); continue; }
  if (s[0] === '+') { await p.evaluate((x) => window.film.to(window.film.now() + x), +s); shots.push(await p.screenshot({ type: 'png' })); continue; }
  const t = m ? await p.evaluate(([e, a]) => window.film.until(e, a), [m[1], +(m[2] ?? 0)]) : await p.evaluate((x) => window.film.to(x), +s);
  shots.push(await p.screenshot({ type: 'png' })); if (m) console.log(s, t?.toFixed?.(2));
}
const u = shots.map((x) => `data:image/png;base64,${x.toString('base64')}`), cols = Math.min(6, u.length), s2 = Math.min(1, 1900 / (cols * w)); const q = await b.newPage({ viewport: { width: Math.round(cols * w * s2) + 4, height: Math.round(Math.ceil(u.length / cols) * h * s2) + 2 } });
await q.setContent(`<body style="margin:0;background:#000;display:flex;flex-wrap:wrap;gap:0">${u.map((x) => `<img src="${x}" style="width:${w * s2}px;height:${h * s2}px;display:block">`).join('')}`); writeFileSync(out, await q.screenshot()); await b.close(); void started;
