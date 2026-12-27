// node tools/shot.mjs WxH[@scale] out.png=path?query [out2.png=path2 ...]  — pictures of bench pages, one browser
import { chromium } from 'playwright';
const [size, ...jobs] = process.argv.slice(2), [, w, h, s] = size.match(/(\d+)x(\d+)(?:@([\d.]+))?/);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(s ?? 1) });
await Promise.all(jobs.map(async (j) => {
  const i = j.indexOf('='), out = j.slice(0, i), path = j.slice(i + 1), p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() !== 'debug' && !m.text().includes('404')) console.log(m.type(), m.text().slice(0, 1500)); }); p.on('pageerror', (e) => console.log('PAGE', e.message));
  await p.goto(`http://localhost:3177/${path}`); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 40000 }); await p.screenshot({ path: out }); await p.close();
}));
await b.close();
