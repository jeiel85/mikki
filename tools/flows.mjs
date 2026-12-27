// node tools/flows.mjs  — sheets, pause and adverts over a running trip (needs the dev server). Exits 1 when a sheet is left behind or the trip stays frozen.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 360, height: 740 }, locale: 'ko-KR' });
/** What the page looks like to a player: open sheets, open pages, whether the trip is frozen, and where it is. */
const see = () => p.evaluate(() => { const g = window.game; return { sheets: document.querySelectorAll('.sheet').length, pages: document.querySelectorAll('.page').length, paused: g.paused, phase: g.run?.phase ?? g.state }; });
/** Casts and snaps the line. The stand-in advert hides the app for a moment, as a real one does. */
async function snap() {
  await p.goto('http://localhost:3177/'); await p.waitForSelector('.title');
  await p.evaluate(async () => {
    const m = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/platform/native.ts')));
    const hide = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
    m.adverts.can = true; m.adverts.watch = async () => { hide(true); await new Promise((r) => setTimeout(r, 200)); hide(false); return true; };
    window.game.store.s.taught = true; window.game.store.s.pearls = 50; document.querySelector('.cast').click();
  });
  await p.waitForFunction(() => window.game.run?.phase === 'dive'); await p.evaluate(() => { const r = window.game.run; r.mods.shield = 0; r.hp = 1; r.hurt(0, 0, 'bite'); }); await p.waitForSelector('.sheet .cast'); await p.waitForTimeout(300);
}
const on = { sheets: 0, pages: 0, paused: false, phase: 'dive' }, tap = (q) => p.evaluate((q) => document.querySelector(q).click(), q);
try {
  await snap(); await tap('.sheet .cast'); await p.waitForTimeout(900); assert.deepEqual(await see(), on, 'tied again by advert'); console.log('ok  tied again by advert');
  await snap(); await p.evaluate(() => window.game.pause()); assert.equal((await see()).pages, 1); await p.evaluate(() => window.game.resume()); assert.deepEqual(await see(), { ...on, sheets: 1, phase: 'snapped' }, 'the sheet is still there after a pause');
  await tap('.sheet .ghost'); await p.waitForTimeout(500); assert.deepEqual(await see(), on, 'tied again with pearls after a pause'); console.log('ok  paused over the sheet, then tied again with pearls');
  await snap(); await p.evaluate(() => { window.game.pause(); window.game.home(); }); assert.deepEqual(await see(), { ...on, phase: 'title' }, 'gave up from the pause page'); console.log('ok  gave up from the pause page');
} finally { await b.close(); }
