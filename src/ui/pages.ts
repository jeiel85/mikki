import { cm, kg, ko, n, name, setLang, t, type Key } from '../i18n.ts';
import type { Job } from '../meta/jobs.ts';
import { LURES, TRAP_HOURS, type Lang, type Store } from '../meta/save.ts';
import { PEARLS, PRODUCTS, adverts, native, shop } from '../platform/native.ts';
import { GEAR, gearCost } from '../sim/gear.ts';
import { BY_ID, SPECIES } from '../sim/species.ts';
import type { Sound } from '../audio/sound.ts';
import { button, fish, h, icon, money } from './kit.ts';

export interface PageHost { store: Store; sound: Sound; toast(s: string): void; refresh(): void; applySettings(): void; bonus(): Promise<boolean>; canBonus(): boolean; buy(id: string): Promise<void>; restore(): Promise<void> }
export type PageId = 'gear' | 'album' | 'jobs' | 'trap' | 'shop' | 'settings' | 'how' | 'credits';
/** The app's own policy page; the web version carries its own copy. */
export const PRIVACY = native ? 'https://jeiel85.github.io/mikki/privacy.html' : './privacy.html';

export function jobText(j: Job): string { if (j.id.startsWith('sp:')) return t('j_sp', name(BY_ID[j.id.slice(3)])); return t(`j_${j.id}` as Key, n(j.goal)); }

export class Pages {
  private root: HTMLElement; private host: PageHost; private stack: HTMLElement[] = [];
  constructor(root: HTMLElement, host: PageHost) { this.root = root; this.host = host; }
  get open(): boolean { return this.stack.length > 0; }
  back(): void { const p = this.stack.pop(); if (!p) return; this.host.sound.play('back'); p.classList.add('out'); setTimeout(() => p.remove(), 190); this.host.refresh(); this.hide(); }
  /** Only the page on top is drawn over the sea; whatever it covers steps aside. */
  private hide(): void { for (const e of this.root.children) if (!e.classList.contains('page') || !e.classList.contains('out')) { const top = this.stack[this.stack.length - 1]; e.classList.toggle('under', !!top && e !== top && !e.classList.contains('toast')); } }
  private sheet(title: string, extra: HTMLElement | null, fill: (body: HTMLElement) => void): { again: () => void } {
    const body = h('div.body'), wallet = h('div.bar'), page = h('div.page', { role: 'dialog', 'aria-label': title }, h('div.col', null, h('header', null, h('h2', null, title), extra ?? wallet, button('x', icon('x'), () => this.back(), { 'aria-label': t('close') })), body));
    const again = () => { const y = body.scrollTop; body.replaceChildren(); fill(body); wallet.replaceChildren(money('coin', n(this.host.store.s.coins)), money('pearl', n(this.host.store.s.pearls))); body.scrollTop = y; };
    again(); this.root.append(page); this.stack.push(page); this.hide(); return { again };
  }
  show(id: PageId): void { this.host.sound.play('card', { gain: 0.6 }); this[id](); }

  private gear(): void {
    const { store, sound, toast } = this.host;
    const p = this.sheet(t('gear'), null, (b) => {
      for (const g of GEAR) {
        const lv = store.s.gear[g.id], top = lv >= g.max, c = gearCost(g, lv), poor = store.s.coins < c, fx = ko() ? g.ko1 : g.en1;
        b.append(h('div.row', null, icon(g.id), h('div.tx', null, h('b', null, name(g)), h('small', null, ...(top ? [h('em', null, fx(lv))] : lv === 0 && g.id !== 'line' ? [h('em', null, fx(lv + 1))] : [`${fx(lv)} → `, h('em', null, fx(lv + 1))])), h('div.pips', null, Array.from({ length: g.max }, (_, i) => h(`i${i < lv ? '.on' : ''}`)))),
          top ? h('span.buy.no', null, icon('check')) : button(`buy${poor ? '.no' : ''}`, money('coin', n(c)), () => { if (store.buyGear(g.id)) { sound.play('upgrade'); p.again(); } else { sound.play('deny'); toast(t('noCoin')); } }, { 'aria-label': `${name(g)} ${n(c)}` })));
      }
      b.append(h('div.sub', null, t('lures')));
      for (const l of LURES) {
        const own = store.s.lures.includes(l.id), on = store.s.lure === l.id;
        b.append(h('div.row', null, h('span.swatch', { style: `background:rgb(${l.tint.map((v) => Math.round(255 * v ** 0.45)).join(',')})` }), h('div.tx', null, h('b', null, name(l))),
          on ? h('span.buy.no', null, t('using')) : button(`buy${!own && store.s.pearls < l.pearls ? '.no' : ''}`, own ? t('use') : money('pearl', l.pearls), () => { if (store.buyLure(l.id)) { sound.play(own ? 'tap' : 'pearl'); this.host.applySettings(); p.again(); } else { sound.play('deny'); toast(t('noPearl')); } })));
      }
    });
  }
  private album(): void {
    const { store } = this.host, got = SPECIES.filter((s) => store.s.album[s.id]).length;
    this.sheet(t('album'), h('b', null, t('found', got, SPECIES.length)), (b) => b.append(h('div.plates', null, SPECIES.map((s) => { const a = store.s.album[s.id]; return button('plate1', [fish(s.id, !a), h('b', null, a ? name(s) : '???'), h('small', null, a ? cm(a.cm) : t('size', s.tier))], () => this.plate(s.id)); }))));
  }
  private plate(id: string): void {
    const s = BY_ID[id], a = this.host.store.s.album[id]; this.host.sound.play('tap');
    this.sheet(a ? name(s) : '???', h('span'), (b) => {
      const rows: [string, string][] = a ? [[t('biggest'), `${cm(a.cm)} · ${kg(a.kg)}`], [t('caught', n(a.n)), a.gold ? t('golden', a.gold) : '–'], [t('size', s.tier), s.depth[0] > 0 ? t('met', s.depth[0]) : t('metAny')]] : [[t('unknown'), ''], [t('size', s.tier), s.depth[0] > 0 ? t('met', s.depth[0]) : t('metAny')]];
      b.append(h('div.plate', null, fish(id, !a)), h('dl.facts', null, rows.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
    });
  }
  private jobs(): void { this.sheet(t('jobs'), null, (b) => { for (const j of this.host.store.s.jobs) b.append(h('div.row', null, h('div.tx', null, h('b', null, jobText(j)), h('small', null, h('em', null, n(j.now)), ` / ${n(j.goal)}`), h('div.trapbox', { style: 'padding:0' }, h('div.meter', { style: 'margin:9px 0 0;height:5px' }, h('i', { style: `width:${Math.min(100, (j.now / j.goal) * 100)}%` })))), money('pearl', `+${j.pay}`))); }); }
  private trap(): void {
    const { store, sound } = this.host; let timer = 0;
    const p = this.sheet(t('trap'), null, (b) => {
      const r = store.trapReady(), left = Math.ceil((1 - r) * TRAP_HOURS * 60), lift = (twice: boolean) => { const g = store.liftTrap(Date.now(), twice); sound.play('chest'); this.host.toast(`+${n(g.coins)}  ·  ${t('packN', g.pearls)}`); p.again(); };
      b.append(h('div.trapbox', null, h('p', null, t('trapDo')), h('div.bar', { style: 'margin-top:14px;font-size:22px' }, money('coin', n(store.trapPay().coins)), money('pearl', store.trapPay().pearls)), h('div.meter', null, h('i', { style: `width:${r * 100}%` })), r >= 1 ? h('div.btns', null, button('buy.hot', t('trapLift'), () => lift(false)), this.host.canBonus() ? button('buy.ghost', [icon(store.s.noAds ? 'check' : 'ad'), t('trapTwice')], async () => { if (await this.host.bonus()) lift(true); }) : null) : h('b', null, t('trapIn', left >= 60 ? t('hm', Math.floor(left / 60), left % 60) : t('mm', left)))));
      clearTimeout(timer); timer = window.setTimeout(() => { if (b.isConnected) p.again(); }, 30000);
    });
  }
  private shop(): void {
    const { store } = this.host;
    const p = this.sheet(t('shop'), null, (b) => {
      const price = shop.price(PRODUCTS.noAds);
      if (store.s.noAds || price) b.append(h('div.row', null, icon('ad'), h('div.tx', null, h('b', null, t('noAds')), h('small', null, t('noAdsDo'))), store.s.noAds ? h('span.buy.no', null, t('owned')) : button('buy.hot', price!, async () => { await this.host.buy(PRODUCTS.noAds); p.again(); })));
      for (const id of PRODUCTS.pearls) { const c = shop.price(id); if (c) b.append(h('div.row', null, icon('pearl'), h('div.tx', null, h('b', null, t('packN', PEARLS[id]))), button('buy', c, async () => { await this.host.buy(id); p.again(); }))); }
      if (!shop.offers.length) b.append(h('p', { style: 'padding:18px 0;color:var(--dim)' }, t('shopOff')));
      b.append(h('div.row', null, button('buy.flat', t('restore'), async () => { await this.host.restore(); p.again(); })));
    });
  }
  private settings(): void {
    const { store, sound } = this.host; let sure = false; const set = () => { store.write(); this.host.applySettings(); };
    const p = this.sheet(t('settings'), h('span'), (b) => {
      const s = store.s.settings, row = (label: string, ctl: HTMLElement) => h('div.row', null, h('div.tx', null, h('b', null, label)), ctl);
      const slide = (k: 'sound' | 'music') => h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[k], 'aria-label': t(k), oninput: (e: Event) => { s[k] = +(e.target as HTMLInputElement).value; set(); }, onchange: () => k === 'sound' && sound.play('good') });
      const sw = (k: 'haptic' | 'calm') => button(`sw${s[k] ? '.on' : ''}`, null, () => { s[k] = !s[k]; set(); sound.play('tap'); p.again(); }, { role: 'switch', 'aria-checked': String(s[k]), 'aria-label': t(k) });
      const seg = <V extends string | number>(opts: [V, string][], cur: V, on: (v: V) => void) => h('div.seg', null, opts.map(([v, l]) => button(v === cur ? 'on' : 'o', l, () => { on(v); set(); sound.play('tap'); p.again(); })));
      const go = (label: string, f: () => void) => h('div.row', null, button('tx', h('b', null, label), f), icon('right'));
      b.append(row(t('sound'), slide('sound')), row(t('music'), slide('music')), ...(typeof navigator.vibrate === 'function' ? [row(t('haptic'), sw('haptic'))] : []), row(t('calm'), sw('calm')), row(t('quality'), seg<number>([[-1, t('q_1')], [0, t('q0')], [1, t('q1')], [2, t('q2')]], s.quality, (v) => { s.quality = v; })),
        row(t('lang'), seg<Lang>([['ko', '한국어'], ['en', 'English']], s.lang, (v) => { s.lang = v; setLang(v); this.host.refresh(); })), go(t('how'), () => this.show('how')), go(t('credits'), () => this.show('credits')), go(t('privacy'), () => window.open(PRIVACY, '_blank', 'noopener')));
      if (native) void adverts.privacyNeeded().then((need) => { if (need && b.isConnected) b.append(go(t('adChoice'), () => void adverts.openPrivacy())); });
      b.append(h('div.row', null, button('buy.flat', sure ? t('wipeAsk') : t('wipe'), () => { if (!sure) { sure = true; p.again(); return; } store.wipe(); sure = false; sound.play('snap', { gain: 0.5 }); set(); p.again(); }), h('span.sp')));
    });
  }
  private how(): void { this.sheet(t('how'), h('span'), (b) => (['h1', 'h2', 'h3', 'h4', 'h5'] as const).forEach((k, i) => b.append(h('div.step', null, h('b', null, i + 1), h('span', null, t(k)))))); }
  private credits(): void { this.sheet(t('credits'), h('span'), (b) => { const row = (a: string, c: string) => h('div.row', null, h('div.tx', null, h('small', null, a), h('b', null, c))); b.append(row(t('c_made'), 'EL Studio'), row(t('c_art'), t('c_artDo')), row(t('c_font'), 'Pretendard · Black Han Sans (SIL OFL 1.1)'), row(t('c_tech'), 'three.js · Capacitor (MIT)')); }); }
}
