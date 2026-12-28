// node tools/thumbs.mjs  — writes public/thumb/<id>.webp from the running dev server
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', (e) => console.log('PAGE', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.goto('http://localhost:3177/dev/thumb.html'); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 45000 }); const t = await p.evaluate(() => window.thumbs); mkdirSync('public/thumb', { recursive: true }); let n = 0;
for (const [k, v] of Object.entries(t)) { const d = Buffer.from(v.split(',')[1], 'base64'); writeFileSync(`public/thumb/${k}.webp`, d); n += d.length; } console.log(Object.keys(t).length, 'pictures', Math.round(n / 1024), 'KB'); await b.close();
