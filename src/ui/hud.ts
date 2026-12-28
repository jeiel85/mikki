import { LEAP_TOP, type Run } from '../sim/run.ts';
import { TIDE_GOAL } from '../sim/gear.ts';
import { n, t } from '../i18n.ts';
import type { Stage } from '../view/stage.ts';
import { button, fish, h, icon, money } from './kit.ts';

/** Everything drawn over the water while a trip is on. Reads the run, never changes it. */
export class Hud {
  readonly el: HTMLElement; private stage: Stage; private deep = h('b', null, '0'); private strands = h('div.pips3'); private chain = h('div.chain'); private reel: HTMLElement; private reelSum = h('b', null, '0'); private combo: HTMLElement; private comboN = h('b', null, '0'); private rage = h('u'); private tell: HTMLElement | null = null; private tellKey = ''; private pull: HTMLElement | null = null; private finder: HTMLElement | null = null; private shown = { depth: -1, hp: -1, max: -1, sum: -1, combo: -1 };
  constructor(stage: Stage, on: { reel: () => void; pause: () => void }) {
    this.stage = stage; this.reel = button('reelbtn', [icon('reel'), t('reel'), h('span.money.coin', null, icon('coin'), this.reelSum)], on.reel); this.reel.hidden = true; this.combo = h('div.combo', { hidden: true }, this.comboN, h('i', null, this.rage));
    this.el = h('div.hud', null, h('div.topline', null, h('div.deep', null, this.deep, h('span', null, 'm'), this.strands), button('p', icon('pause'), on.pause, { 'aria-label': t('pause') })), this.chain, this.combo, this.reel);
  }
  land(sp: string, perfect: boolean): void { this.chain.append(h(`div${perfect ? '.p' : ''}`, null, fish(sp))); const most = innerHeight < 600 ? 6 : 9; while (this.chain.childElementCount > most) this.chain.firstElementChild!.remove(); }
  private words: { x: number; y: number; w: number; h: number }[] = [];
  /** A word that jumps out of the water at a place in the world. It moves down when another word is still there. */
  call(text: string, cls: string, x: number, y: number, small?: string, hold = 700): void {
    const p = this.stage.toScreen(x, y), e = h(`div.call.${cls.replace(/ /g, '.')}`, null, text, small ? h('small', null, small) : null); this.el.append(e); const w = e.offsetWidth / 2 + 12, px = Math.max(w, Math.min(innerWidth - w, p.x)), tall = e.offsetHeight / 2; let py = Math.max(96, Math.min(innerHeight - 190, p.y)); const c = this.combo.hidden ? null : this.combo.getBoundingClientRect(), taken = c ? [{ x: c.left + c.width / 2, y: c.top + c.height / 2, w: c.width / 2, h: c.height / 2 }, ...this.words] : this.words; for (const o of taken) if (Math.abs(px - o.x) < w + o.w && Math.abs(py - o.y) < tall + o.h) py = o.y + o.h + tall + 6; const word = { x: px, y: py, w, h: tall }, gone = () => { e.remove(); this.words = this.words.filter((o) => o !== word); }, at = (s: number, dy: number) => `translate(${px}px,${py + dy}px) translate(-50%,-50%) scale(${s})`;
    e.animate([{ transform: at(1.75, 0), opacity: 0 }, { transform: at(0.94, 0), opacity: 1, offset: 0.13 }, { transform: at(1, 0), opacity: 1, offset: 0.2 }, { transform: at(1, -12), opacity: 1, offset: 0.72 }, { transform: at(0.98, -34), opacity: 0 }], { duration: hold + 420, easing: 'ease-out', fill: 'both' }).finished.then(gone, gone); this.words.push(word);
  }
  say(key: string, text = '', hot = false): void { if (key === this.tellKey) return; this.tellKey = key; this.tell?.remove(); this.tell = null; if (text) this.el.append((this.tell = h(`div.tell${hot ? '.hot' : ''}`, { 'aria-live': 'polite' }, text))); }
  lane(x: number, dur: number): void { const p = this.stage.toScreen(x, 0), w = this.stage.unit * 1.9, e = h('div.lane', { style: `left:${p.x - w / 2}px;width:${w}px` }); this.el.append(e); setTimeout(() => e.remove(), dur * 1000 + 160); }
  update(r: Run, quiet: boolean): void {
    const s = this.shown, d = Math.round(r.depth); if (d !== s.depth) { s.depth = d; this.deep.textContent = n(d); }
    if (r.hp !== s.hp || r.maxHp !== s.max) { s.hp = r.hp; s.max = r.maxHp; this.strands.replaceChildren(...Array.from({ length: r.maxHp }, (_, i) => h(`i${i < r.hp ? '' : '.off'}`))); this.strands.setAttribute('aria-label', `${r.hp}/${r.maxHp}`); }
    this.reel.hidden = quiet || r.phase !== 'dive' || r.tier < 1; if (!this.reel.hidden) { const v = r.payout().total; if (v !== s.sum) { s.sum = v; this.reelSum.textContent = n(v); } this.reel.classList.toggle('urge', r.hp === 1 || r.vigor < 0.34 || r.tier >= TIDE_GOAL[r.tide.level - 1] + 1); }
    const show = r.phase === 'rise' && r.combo > 2; this.combo.hidden = !show; if (show) { if (r.combo !== s.combo) { if (Math.floor(r.combo / 25) !== Math.floor(s.combo / 25) && r.combo > s.combo) this.combo.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,1.5,.4,1)' }); s.combo = r.combo; this.comboN.textContent = n(r.combo); } this.rage.style.width = `${(r.frenzy > 0 ? r.frenzy / 3.6 : r.rage) * 100}%`; this.combo.classList.toggle('f', r.frenzy > 0); }
    if (r.fight) { const left = r.fight.dir > 0; if (!this.pull || this.pull.classList.contains('L') !== left) { this.pull?.remove(); this.pull = h(`div.pull.${left ? 'L' : 'R'}`, null, h('div.arr', null, icon(left ? 'left' : 'right')), h('span', null, t(left ? 'pullL' : 'pullR')), h('div.meter', null, h('i'))); this.el.append(this.pull); } (this.pull.querySelector('.meter i') as HTMLElement).style.width = `${(1 - r.fight.left / r.fight.dur) * 100}%`; } else if (this.pull) { this.pull.remove(); this.pull = null; }
    if (r.phase === 'leap' && r.photo < 0 && r.leapT > 0.3 && r.leapT < 2.3) { this.finder ??= this.el.appendChild(h('div.finder', null, h('i'), h('i'), h('i'), h('i'))); const off = Math.abs(r.leapT - LEAP_TOP), w = Math.min(innerWidth, 540) * (0.62 + Math.min(1, off / 1.1) * 0.36), f = this.stage.fishAt; this.finder.style.width = this.finder.style.height = `${w}px`; this.finder.style.transform = f ? `translate(${(f.x - innerWidth / 2) * 0.7}px,${(f.y - innerHeight / 2) * 0.85}px)` : ''; this.finder.classList.toggle('now', off < 0.1); } else if (this.finder) { this.finder.remove(); this.finder = null; }
  }
  coins(v: number): HTMLElement { return money('coin', n(v)); }
}
