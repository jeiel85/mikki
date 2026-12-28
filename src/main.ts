import './ui/style.css';
import { Game } from './game.ts';
import { h } from './ui/kit.ts';

const ui = document.getElementById('ui')!, game = new Game(ui, document.getElementById('sea') as HTMLCanvasElement);
// Test builds (`vite build --mode probe`) let a script look inside and lend it the bots; the released build has neither.
if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
if (import.meta.env.MODE === 'probe') void import('../tools/bots.ts').then((bots) => Object.assign(window, { game, bots }));
game.start().catch((e: unknown) => { console.error(e); const ko = navigator.language.startsWith('ko'); ui.replaceChildren(h('div.col', { style: 'justify-content:center;gap:10px;background:#06131f;max-width:none;align-items:center;text-align:center' }, h('b', null, ko ? '게임을 불러오지 못했습니다' : 'The game could not be loaded'), h('small', null, String((e as Error)?.message ?? e)))); });
if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext && !('Capacitor' in window && (window as unknown as { Capacitor: { isNativePlatform(): boolean } }).Capacitor.isNativePlatform())) void navigator.serviceWorker.register('sw.js');
