import { Sound } from './audio/sound.ts';
import { cm, kg, ko, n, name, setLang, t } from './i18n.ts';
import { LURES, REROLL_PEARLS, REVIVE_PEARLS, Store, type Settled } from './meta/save.ts';
import { PEARLS, PRODUCTS, adverts, buzz, native, shell, shop } from './platform/native.ts';
import { DT, GOOD_EARLY, GOOD_LATE, HOME_DIVE, LEAP_TOP, Run, type Ev } from './sim/run.ts';
import { TIDE_GOAL, TIDE_NEED, tide } from './sim/gear.ts';
import { BY_ID, SPECIES } from './sim/species.ts';
import { Hud } from './ui/hud.ts';
import { LOGO, button, count, fish, h, icon, money } from './ui/kit.ts';
import { Pages, jobText, type PageId } from './ui/pages.ts';
import { Stage } from './view/stage.ts';

type State = 'title' | 'drop' | 'play' | 'result';
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

/** Ties the rules, the picture, the sound and the menus together. */
export class Game {
  readonly store: Store; readonly stage: Stage; readonly sound = new Sound(); private ui: HTMLElement; private pages: Pages; private state: State = 'title'; private run: Run | null = null; private hud: Hud | null = null; private title: HTMLElement | null = null; private over: HTMLElement | null = null; /** The pause page. It has its own place because it can open over a sheet that must still be there afterwards. */ private menu: HTMLElement | null = null; /** An advert is up: the app is hidden, but the trip is waiting for it and is not paused. */ private watching = false; private paused = false; private lesson = false;
  private acc = 0; private hold = 0; private slow = 0; private slowTo = 1; private last = 0; private aim = { x: 0, y: HOME_DIVE, px: 0, py: 0, down: false, t: 0, moved: 0, mouse: false }; private keys = new Set<string>(); private moved = 0; private print: HTMLCanvasElement | null = null; private tellUntil = 0; private clock = 0; private frames: number[] = []; private squeeze = 1; private overIn = 0; private beat = 0; private chainN = 0; private riseTold = false; private sheetFor = '';

  constructor(ui: HTMLElement, canvas: HTMLCanvasElement) {
    this.ui = ui; this.store = new Store(navigator.language.startsWith('ko') ? 'ko' : 'en'); setLang(this.store.s.settings.lang); this.stage = new Stage(canvas);
    this.pages = new Pages(ui, { store: this.store, sound: this.sound, toast: (s) => this.toast(s), refresh: () => this.state === 'title' && this.drawTitle(), applySettings: () => this.settings(), bonus: () => this.bonus(), canBonus: () => this.canBonus(), buy: (id) => this.buy(id), restore: () => this.restore() });
  }
  async start(): Promise<void> {
    const mark = h('div.splash', null, h('div', { html: MARK })); this.ui.append(mark); const t0 = performance.now(); this.listen(); this.settings(); await this.stage.load(); this.fit(); this.settings(); await this.stage.warm(); this.stage.toTitle();
    void this.connect(); this.sound.prefetch(); if (native) this.sound.wake(); await new Promise((r) => setTimeout(r, Math.max(0, 1300 - (performance.now() - t0)))); this.last = performance.now(); requestAnimationFrame((x) => this.frame(x)); this.drawTitle(); mark.classList.add('out'); setTimeout(() => mark.remove(), 460);
  }
  private async connect(): Promise<void> { shop.onPurchase((p) => void this.grant(p.id, p.token)); const r = await shop.load(); if (r) { this.store.s.noAds = r.noAds; this.store.write(); } if (!this.store.s.noAds && this.store.s.runs > 0) adverts.start(); }

  // ---- settings, size, input ------------------------------------------------------------------
  private settings(): void {
    const s = this.store.s.settings; this.sound.volumes(s.sound, s.music); this.stage.calm = s.calm; this.stage.lureTint = LURES[this.store.s.lure].tint; const lowMem = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4, q = s.quality >= 0 ? s.quality : lowMem ? 1 : 2; if (q !== this.stage.quality) { this.stage.quality = q; this.squeeze = 1; this.frames.length = 0; this.fit(); }
  }
  private fit(): void { if (!innerWidth || !innerHeight) return; this.stage.resize(innerWidth, innerHeight, Math.max(0.6, devicePixelRatio * this.squeeze)); if (this.run) this.run.viewHalfX = this.half; }
  private get half(): number { return Math.max(3.6, Math.min(10, this.stage.halfX)); }
  private listen(): void {
    addEventListener('resize', () => this.fit()); for (const t of ['touchmove', 'gesturestart']) document.addEventListener(t, (e) => { if (!(e.target as HTMLElement).closest('.body')) e.preventDefault(); }, { passive: false }); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.sound.sleep(true); if (this.state === 'play') this.pause(); } else { this.sound.sleep(false); this.last = performance.now(); } }); addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointerdown', (e) => { this.sound.wake(); const el = e.target as HTMLElement; if (el.closest('button,.page,.sheet,.result')) return; this.down(e); }, { passive: false }); addEventListener('pointermove', (e) => this.move(e)); addEventListener('pointerup', (e) => this.up(e)); addEventListener('pointercancel', () => { this.aim.down = false; });
    addEventListener('keydown', (e) => { this.sound.wake(); if (e.repeat) return; if (e.key === 'Escape') { this.back(); return; } this.keys.add(e.key.toLowerCase()); if (e.key === ' ' || e.key === 'Enter') { if ((document.activeElement as HTMLElement | null)?.closest('button')) return; e.preventDefault(); if (this.state === 'title' && !this.pages.open) this.cast(); else if (this.state === 'play') this.strike(e.timeStamp); } }); addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); shell.onBack(() => this.back());
  }
  private back(): void { if (this.pages.open) this.pages.back(); else if (this.state === 'play') { if (this.paused) this.resume(); else this.pause(); } else if (this.state === 'result') this.home(); else shell.exit(); }
  private down(e: PointerEvent): void {
    const a = this.aim; a.down = true; a.px = e.clientX; a.py = e.clientY; a.t = e.timeStamp; a.moved = 0; a.mouse = e.pointerType === 'mouse'; if (this.state !== 'play' || !this.run || this.paused) return; const r = this.run; a.x = r.bait.tx; a.y = r.bait.ty;
    if (r.phase === 'leap') { this.strike(e.timeStamp); return; }
    if (a.mouse) { this.strike(e.timeStamp); return; }
    // Putting the finger down only counts when it lands on the moment itself, so picking up the bait again is never punished.
    const h0 = r.attacker(); if (h0 && !h0.huge && !h0.beats[h0.beat].feint) { const left = r.untilBite(h0); if (left < GOOD_EARLY && left > -GOOD_LATE) { this.strike(e.timeStamp); a.t = -1e9; } }
  }
  private move(e: PointerEvent): void {
    const a = this.aim, r = this.run; if (this.state !== 'play' || !r || this.paused) return; const u = 16 / innerHeight;
    if (e.pointerType === 'mouse') { a.x = (e.clientX - innerWidth / 2) * u; a.y = (innerHeight / 2 - e.clientY) * u; this.moved += Math.hypot(e.movementX, e.movementY) * u * 0.4; }
    else if (a.down) { const dx = (e.clientX - a.px) * u, dy = (a.py - e.clientY) * u; a.px = e.clientX; a.py = e.clientY; a.moved += Math.hypot(dx, dy); this.moved += Math.hypot(dx, dy); a.x = Math.max(-3.6, Math.min(3.6, a.x + dx * 1.35)); a.y = Math.max(-5.6, Math.min(5.4, a.y + dy * 1.35)); }
  }
  private up(e: PointerEvent): void { const a = this.aim; if (!a.down) return; a.down = false; if (this.state !== 'play' || !this.run || this.paused || a.mouse || a.t < 0) return; if (this.run.phase === 'dive' && (e.timeStamp - a.t > 130 || a.moved > 0.25)) this.strike(e.timeStamp); }
  private strike(stamp: number): void { const r = this.run; if (!r || this.paused) return; if (r.phase === 'leap' && r.leapT < 0.4) return; r.strike(Math.max(0, Math.min(0.05, (performance.now() - stamp) / 1000))); this.drain(); }

  // ---- title ----------------------------------------------------------------------------------
  private drawTitle(): void {
    const s = this.store.s, T = tide(s.tide), old = this.title, goal = TIDE_GOAL[s.tide - 1], what = SPECIES.find((x) => x.tier === goal)!, marks = [T.speed > 1 && t('t_speed', Math.round((T.speed - 1) * 100)), T.pay > 1 && t('t_pay', Math.round((T.pay - 1) * 100)), T.level === 2 && t('t_feint'), T.level >= 4 && t('t_pair'), T.drift > 0 && t('t_drift'), T.dark && t('t_dark')].filter(Boolean).join(' · ');
    this.stage.sky(s.tide >= 10 ? 'night' : 'dusk');
    const step = (d: number) => { s.tide = Math.max(1, Math.min(s.tideMax, s.tide + d)); this.store.write(); this.sound.play('tap'); this.drawTitle(); }, tab = (id: PageId, ic: string, dot = false) => button(`tab${dot ? '.dot' : ''}`, [icon(ic), t(id as 'gear')], () => this.pages.show(id));
    const el = h(`div.col.title${s.tide >= 10 ? '.night' : ''}`, null, h('div.bar', null, money('coin', n(s.coins)), money('pearl', n(s.pearls)), h('span.sp'), button('g', icon('gear'), () => this.pages.show('settings'), { 'aria-label': t('settings') })), h('div.name', { html: LOGO + (ko() ? '' : '<span class="en">BAIT</span>') }), h('div.low', null,
      s.runs > 0 ? h('div.tide', null, button('a', icon('left'), () => step(-1), { disabled: s.tide <= 1, 'aria-label': 'tide -' }), h('div.mid', null, h('b.big', null, t('tide', s.tide)), h('small', null, s.tide < s.tideMax ? marks || t('best', n(s.best.total)) : s.tide >= 15 ? t('tideTop') : TIDE_NEED[s.tide - 1] - s.tideDone > 1 ? t('tideMore', name(what), s.tide + 1, TIDE_NEED[s.tide - 1] - s.tideDone) : t('tideGoal', name(what), s.tide + 1)), s.tide === s.tideMax && marks ? h('small', null, marks) : null), button('a', icon(s.tide < s.tideMax || s.tide >= 15 ? 'right' : 'lock'), () => step(1), { disabled: s.tide >= s.tideMax, 'aria-label': 'tide +' })) : null,
      button('cast.big', t('cast'), () => this.cast()), h('div.tabs', null, tab('gear', 'rod', s.runs > 0 && this.store.canUpgrade()), tab('album', 'book'), tab('jobs', 'list'), tab('trap', 'trap', s.runs > 0 && this.store.trapReady() >= 1), shop.offers.length || s.noAds ? tab('shop', 'cart') : null)));
    if (old) { el.style.animation = 'none'; (el.querySelector('.name') as HTMLElement).style.animationDelay = `-${(performance.now() % 6000) / 1000}s`; old.replaceWith(el); } else this.ui.append(el); this.title = el;
  }
  home(): void { this.over?.remove(); this.over = null; this.menu?.remove(); this.menu = null; this.sheetFor = ''; this.hud?.el.remove(); this.hud = null; this.run = null; this.state = 'title'; this.paused = false; this.stage.toTitle(); this.sound.muffle(0); this.drawTitle(); }

  // ---- a trip ---------------------------------------------------------------------------------
  cast(): void {
    if (this.state === 'drop' || this.state === 'play') return; if (this.state === 'result') this.stage.toTitle(); this.over?.remove(); this.over = null; this.state = 'drop'; this.title?.classList.add('gone'); const old = this.title; this.title = null; setTimeout(() => old?.remove(), 240); this.hud?.el.remove(); this.hud = null; this.run = null;
    this.stage.sky(this.store.s.tide >= 10 ? 'night' : 'dusk'); this.sound.play('cast'); buzz(this.store.s.settings.haptic, 12);
    this.stage.drop(() => {
      const s = this.store.s; this.lesson = !s.taught; this.run = new Run({ seed: (Math.random() * 2 ** 31) | 0, tide: s.tide, gear: { ...s.gear }, viewHalfX: this.half, lesson: this.lesson }); this.stage.begin(this.run); this.state = 'play'; this.paused = false; this.acc = this.hold = this.slow = 0; this.overIn = 0; this.print = null; this.moved = 0; this.chainN = 0; this.riseTold = false; this.tellUntil = 0;
      this.aim.x = 0; this.aim.y = HOME_DIVE; this.hud = new Hud(this.stage, { reel: () => this.reel(), pause: () => this.pause() }); this.ui.append(this.hud.el); this.sound.play('plop'); buzz(s.settings.haptic, 22);
    });
  }
  private reel(): void { this.run?.reel(); this.drain(); }
  private pause(): void {
    if (this.state !== 'play' || this.paused || this.watching || !this.run || this.run.phase === 'over') return; this.paused = true; this.sound.play('back'); this.sound.muffle(0.8); this.keys.clear(); this.aim.down = false;
    this.menu = h('div.page', { role: 'dialog' }, h('div.col', null, h('header', null, h('h2', null, t('pause')), button('x', icon('x'), () => this.resume(), { 'aria-label': t('resume') })), h('div.body', null, h('div.row', null, button('tx', h('b', null, t('how')), () => this.pages.show('how')), icon('right')), h('div.row', null, button('tx', h('b', null, t('settings')), () => this.pages.show('settings')), icon('right')), h('div.row', null, button('tx', [h('b', null, t('quit')), h('small', null, t('quitDo'))], () => this.home()), icon('right'))), button('cast.big', t('resume'), () => this.resume()))); this.ui.append(this.menu);
  }
  private resume(): void { if (!this.paused) return; this.menu?.remove(); this.menu = null; this.paused = false; this.sound.muffle(this.sheetFor ? 0.6 : 0); this.last = performance.now(); }

  private drain(): void { const r = this.run; if (!r) return; for (const e of r.events.splice(0)) { this.stage.on(e); this.react(r, e); } }
  private react(r: Run, e: Ev): void {
    const s = this.sound, b = r.bait, hud = this.hud!, hap = this.store.s.settings.haptic, pan = (x: number) => x / 7;
    switch (e.t) {
      case 'notice': { if (e.huge) { const q = r.hunters.find((x) => x.id === e.id); s.play('warn', { gap: 1 }); if (q) hud.call(name(BY_ID[q.sp]), 's red', q.x * 0.7, q.y + 1.2, t('danger'), 900); buzz(hap, [30, 60, 30]); } else s.play('notice', { gain: 0.55, rate: 1.25 - r.tier * 0.05, gap: 0.2 }); break; }
      case 'lunge': { const q = r.hunters.find((x) => x.id === e.id), k = e.huge ? 'lunge3' : r.tier > 3 ? 'lunge2' : 'lunge1'; s.play(k, { gain: e.feint ? 0.4 : 0.8, pan: pan(q?.x ?? 0), rate: Math.max(0.8, Math.min(1.5, 0.42 / e.dur)) }); break; }
      case 'hook': {
        const c = r.chain[r.chain.length - 1], sp = BY_ID[e.sp], big = e.tier >= 7 ? 'chomp3' : e.tier >= 4 ? 'chomp2' : 'chomp1'; s.play(big); if (e.perfect) { s.play('perfect', { rate: 2 ** (PENTA[Math.min(10, e.streak - 1)] / 24), gain: 0.62 }); if (e.tier >= 6) s.play('boom', { gain: 0.6 }); } else s.play('good', { gain: 0.8 }); s.dip(0.3, 0.3);
        this.hold = e.perfect ? 0.1 : 0.055; this.slowTo = 0.32; this.slow = e.perfect ? 0.34 : 0.12; hud.land(e.sp, e.perfect); hud.call(e.perfect ? `${t('perfect')}${e.streak > 1 ? ` ×${e.streak}` : ''}` : t('good'), e.gold ? 'gold' : e.perfect ? 'perfect' : 'plain', b.x, b.y + 3, `${name(sp)}  ${cm(c.cm)}${e.skip > 1 ? `  ·  ${t('skip')}` : c.over ? `  ·  ${t('worth', c.over * 20)}` : ''}`, e.perfect ? 950 : 750); buzz(hap, e.perfect ? [18, 30, 46] : 26); this.chainN++;
        if (this.lesson) { this.moved = 0; if (this.chainN === 1) this.tellFor('chain', t('l_chain'), 3.2); }
        break;
      }
      case 'clash': s.play('chomp3'); s.play('perfect', { rate: 0.75, gain: 0.5 }); s.dip(0.3, 0.4); this.hold = 0.12; this.slowTo = 0.4; this.slow = 0.3; hud.call(t('clash'), e.perfect ? 'perfect' : 'plain', b.x, b.y + 3, t('more', e.left), 900); buzz(hap, [30, 30, 60]); break;
      case 'early': s.play('early'); hud.call(t('early'), 's red', b.x, b.y + 2.4); buzz(hap, 40); break;
      case 'graze': s.play('graze'); this.slowTo = 0.4; this.slow = Math.max(this.slow, 0.16); hud.call(t('graze'), 's teal', b.x, b.y + 2.2); buzz(hap, 14); break;
      case 'hurt': s.play('hurt'); s.dip(0.2, 0.4); this.hold = 0.09; this.slow = 0.25; this.slowTo = 0.45; hud.call(t(e.by === 'jelly' ? 'zap' : 'bite'), 'red', b.x, b.y + 2.6); buzz(hap, [60, 40, 90]); break;
      case 'shield': s.play('shield'); hud.call(t('shield'), 's teal', b.x, b.y + 2.4); break;
      case 'mend': s.play('mend'); hud.call(t('mend'), 's teal', b.x, b.y + 4.2); break;
      case 'zap': s.play('zap', { pan: pan(e.x) }); if (r.phase === 'dive') hud.call(t('zap'), 's red', b.x, b.y + 2.4); buzz(hap, [12, 18, 12, 18, 30]); break;
      case 'pick': if (e.kind === 'glow') { this.beat = (this.beat + 1) % 8; s.play('glow', { gain: 0.4, rate: 2 ** (PENTA[this.beat] / 12), gap: 0.01 }); } else if (e.kind === 'pearl') { s.play('pearl'); hud.call('+1', 's', e.x, e.y + 1, t('packN', 1)); } else { s.play('chest'); hud.call(`+${n(20 + r.deepest * 0.15)}`, 's gold', e.x, e.y + 1); } break;
      case 'cards': this.cards(); break;
      case 'frenzy': s.play('frenzy'); s.play('boom', { gain: 0.5 }); hud.call(t('frenzy'), 'gold', b.x, b.y + (r.phase === 'rise' ? 4.4 : 4.6), undefined, 900); buzz(hap, [20, 20, 20, 20, 60]); break;
      case 'top': if (r.tide.level > 1 || !this.lesson) this.tellFor('top', t('topTier'), 4.5); s.play('warn', { rate: 0.8, gain: 0.5 }); break;
      case 'tired': hud.call(t('tired'), 's', b.x, b.y + 2.6, undefined, 1100); break;
      case 'rise': s.play('rise'); this.hold = 0.05; if (this.lesson) this.tellFor('up', t('l_up'), 4); break;
      case 'gulp': { const semi = PENTA[Math.min(10, Math.floor(e.combo / 18))]; s.play(e.n >= 5 ? 'gulp' : 'pop', { rate: 2 ** (semi / 12) * (e.n >= 5 ? 0.9 : 1), gain: Math.min(0.9, 0.4 + e.n * 0.08), gap: 0.045 }); if (e.gold) s.play('coin', { gain: 0.6, gap: 0.08 }); if (e.n >= 5) buzz(hap, 10); break; }
      case 'comboEnd': if (e.combo >= 50 && r.phase === 'rise') hud.call(n(e.combo), 's', b.x, b.y + 3); break;
      case 'lane': hud.lane(e.x, e.dur); s.play('warn', { rate: 1.6, gain: 0.55, gap: 0.5 }); buzz(hap, [16, 40, 16]); break;
      case 'leap': s.play('breach'); s.dip(0.05, 1.8); hud.say(''); hud.el.classList.add('air'); if (this.lesson) this.tellFor('photo', t('l_photo'), 2.6); buzz(hap, [70, 30, 110]); break;
      case 'photo': s.play('shutter'); this.snapshot(r); this.hold = 0.35; if (e.q >= 1) { s.play('perfect', { rate: 1.12, gain: 0.5 }); } buzz(hap, 20); break;
      case 'snap': s.play('snap'); s.dip(0.1, 1.4); this.hold = 0.12; buzz(hap, [120, 50, 160]); setTimeout(() => this.run === r && r.phase === 'snapped' && this.snapped(r), 850); break;
      case 'revive': s.play('mend'); s.play('reelin'); break;
      case 'over': this.overIn = r.hp > 0 ? 0.55 : 0.15; break;
      default: break;
    }
  }
  private tellFor(k: string, text: string, sec: number): void { this.hud?.say(k, text); this.tellUntil = this.clock + sec; }
  /** First trip: one line at a time, each shown only while it is the thing to do. */
  private teach(r: Run): void {
    const hud = this.hud!, a = r.attacker(), mouse = this.aim.mouse || (!this.aim.down && matchMedia('(pointer:fine)').matches); if (r.phase !== 'dive') { if (this.clock > this.tellUntil) hud.say(''); return; }
    if (r.tier === 0 || (r.tier < 2 && a && r.untilBite(a) < 0.12)) { if (a && r.untilBite(a) < 0.1) { hud.say('strike', t(mouse ? 'l_strikeM' : 'l_strike'), true); this.tellUntil = 0; } else if (a) hud.say('wait', mouse ? '' : t('l_wait')); else if (this.moved < 2.2 && r.tier === 0) hud.say('move', t(mouse ? 'l_moveM' : 'l_move')); else if (this.clock > this.tellUntil) hud.say(''); }
    else if (r.tier >= 2 && !this.riseTold) { this.riseTold = true; this.tellFor('reel', t('l_reel'), 5); } else if (this.clock > this.tellUntil) hud.say('');
  }
  private snapshot(r: Run): void {
    const f = this.stage.fishAt; this.stage.photo((c) => { const k = c.width / innerWidth, w = Math.min(innerWidth * 0.92, innerHeight * 0.6) * k, x = Math.max(0, Math.min(c.width - w, (f?.x ?? innerWidth / 2) * k - w / 2)), y = Math.max(0, Math.min(c.height - w, (f?.y ?? innerHeight / 2) * k - w * 0.46)), o = document.createElement('canvas'); o.width = o.height = 560; o.getContext('2d')!.drawImage(c, x, y, w, w, 0, 0, 560, 560); if (this.run === r) this.print = o; });
  }

  // ---- choices in the middle of a trip --------------------------------------------------------
  private canBonus(): boolean { return (this.store.s.noAds || adverts.can) && this.store.bonusLeft() > 0; }
  /** An advert, or nothing at all for people who bought adverts out. True only when it was earned. */
  private async bonus(): Promise<boolean> {
    if (this.watching) return false; if (this.store.bonusLeft() <= 0) { this.toast(t('capped')); return false; } if (!this.store.s.noAds) { this.watching = true; this.sound.sleep(true); const ok = await adverts.watch(); this.watching = false; this.sound.sleep(false); this.last = performance.now(); if (!ok) { this.toast(t('adFail')); return false; } } this.store.useBonus(); return true;
  }
  private closeSheet(): void { this.over?.remove(); this.over = null; this.sheetFor = ''; this.sound.muffle(0); }
  private cards(): void {
    const r = this.run!; this.over?.remove(); this.sheetFor = 'card'; this.sound.play('card'); this.sound.muffle(0.55); const ready = performance.now() + 260, pick = (i: number) => { if (performance.now() < ready || r.phase !== 'card') return; r.choose(i); this.closeSheet(); this.sound.play('choose'); buzz(this.store.s.settings.haptic, 20); this.aim.x = r.bait.x; this.aim.y = HOME_DIVE; this.drain(); };
    this.over = h('div.sheet', { role: 'dialog' }, h('h3', null, t('pickCard')), r.offer.map((c, i) => button(`pick${c.rare ? '.rare' : ''}`, [icon(c.id), h('span', null, h('b', null, name(c)), h('small', null, ko() ? c.koDo : c.enDo))], () => pick(i))), h('div.alt', null, this.canBonus() ? button('buy.ghost', [icon(this.store.s.noAds ? 'check' : 'ad'), t('reroll')], async () => { if (await this.bonus()) { r.reroll(); this.drain(); } }) : null, button('buy.ghost', [t('reroll'), money('pearl', REROLL_PEARLS)], () => { if (this.store.spendPearls(REROLL_PEARLS)) { r.reroll(); this.drain(); } else { this.sound.play('deny'); this.toast(t('noPearl')); } })));
    this.ui.append(this.over);
  }
  private snapped(r: Run): void {
    this.over?.remove(); this.sheetFor = 'snapped'; this.sound.muffle(0.7); const again = () => { this.closeSheet(); r.revive(); this.aim.x = 0; this.aim.y = HOME_DIVE; this.drain(); }, can = r.revived === 0;
    this.over = h('div.sheet.snap', { role: 'dialog' }, h('h3', null, t('snapped')), h('p', null, t('snappedDo')), can && this.canBonus() ? button('cast.big', [t('revive'), h('small', null, this.store.s.noAds ? t('free') : t('viaAd'))], async () => { if (await this.bonus()) again(); }) : null, h('div.alt', { style: 'margin-top:14px' }, can ? button('buy.ghost', [t('revive'), money('pearl', REVIVE_PEARLS)], () => { if (this.store.spendPearls(REVIVE_PEARLS)) again(); else { this.sound.play('deny'); this.toast(t('noPearl')); } }) : null, button('buy.flat', [`${t('letGo')} `, money('coin', n(r.payout().total))], () => { this.closeSheet(); r.giveUp(); this.drain(); }))); this.ui.append(this.over);
  }

  // ---- the end of a trip ----------------------------------------------------------------------
  private async finish(r: Run): Promise<void> {
    const p = r.payout(), got: Settled = (() => { const g = this.store.settle(r); if (!this.store.s.noAds) adverts.start(); return g; })(), topFish = r.chain[r.chain.length - 1], s = this.sound; this.state = 'result'; this.hud?.el.remove(); this.hud = null; const top = topFish ? BY_ID[topFish.sp] : null;
    const print = topFish && r.hp > 0 ? h('div.print', null, this.print ?? h('div.noimg', null, fish(topFish.sp)), h('div.cap', null, h('b', null, name(top!)), h('span', null, `${cm(topFish.cm)} · ${kg(topFish.kg)}`))) : null, sum = h('div.sum'), notes = h('div.notes'), total = h('b', null, '0'), end = h('div.end');
    const el = h('div.result', { role: 'dialog' }, h('div.col', null, print ?? h('h2.big.gone2', null, t('lost')), h('div.side', null, sum, notes, end))); this.over = el; this.ui.append(el);
    const again = button('cast.big', t('again'), () => this.cast()), dbl = this.canBonus() && p.total > 0 ? button('buy.hot', [icon(this.store.s.noAds ? 'check' : 'ad'), t('double')], async () => { if (dbl!.hasAttribute('disabled')) return; dbl!.setAttribute('disabled', ''); if (await this.bonus()) { this.store.double(p.total); s.play('coins'); void count(total, p.total * 2, 700, n); dbl!.replaceWith(h('span.buy.no', null, t('doubled'))); } else dbl!.removeAttribute('disabled'); }) : null;
    end.append(h('div.alt', null, dbl, button(`buy.ghost${this.store.canUpgrade() ? '.dot' : ''}`, [icon('rod'), t('gear')], () => this.pages.show('gear')), button('buy.ghost', t('home'), () => this.home())), again);
    const rows: HTMLElement[] = [], row = (a: string, v: string) => rows.push(h('div', null, h('span', null, a), h('b', null, v))), hide = (x: HTMLElement) => { x.style.visibility = 'hidden'; }, show = (x: Element) => { const y = (x as HTMLElement).style; y.visibility = ''; y.animation = 'none'; void (x as HTMLElement).offsetWidth; y.animation = ''; }, wait = (ms: number) => new Promise((x) => setTimeout(x, ms));
    if (p.chain) row(t('catch'), n(p.chain)); if (r.perfects) row(t('perfects', r.perfects), `×${p.multi.toFixed(2)}`); if (r.gulps) row(t('swallowed', n(r.gulps)), `+${n(p.gulps)}`); if (r.chests) row(t('chests', r.chests), `+${n(p.chests)}`); if (r.hp > 0 && r.leapT > 0) row(t('photo'), r.photo > 0 ? `×${p.photo.toFixed(2)}` : t('photoMiss')); if (p.pay > 1.001) row(t('pay'), `×${p.pay.toFixed(2)}`); if (p.lost) row(t('lost'), '×0.3');
    const tot = h('div.tot', null, h('span', null, t('total')), total); sum.append(...rows, tot);
    const note = (ic: string, text: string, pay = 0) => notes.childElementCount < (innerHeight < 700 ? 3 : 5) && notes.append(h('p', null, icon(ic), text, pay ? money('pearl', `+${pay}`) : null)); if (got.record) note('check', t('record')); if (got.tideUp) note('scent', t('opened', got.tideUp)); else if (r.hp > 0 && r.tide.level === this.store.s.tideMax && r.tide.level < 15 && r.tier >= TIDE_GOAL[r.tide.level - 1]) { const lv = r.tide.level; note('scent', t('tideMore', name(SPECIES.find((x) => x.tier === TIDE_GOAL[lv - 1])!), lv + 1, TIDE_NEED[lv - 1] - this.store.s.tideDone)); } for (const j of got.jobs) note('list', jobText(j), j.pay); for (const f of got.fresh.slice(-2)) note('book', `${name(BY_ID[f])} — ${t('newFish')}`, 1); if (!got.fresh.length) for (const f of got.bigger.slice(-1)) note('book', `${name(BY_ID[f])} — ${t('bigger')}`);
    // Everything is on the page, unseen, before the first line appears, so the photo can be sized once to leave room for all of it.
    const side = sum.parentElement!, tight = () => sum.offsetHeight + notes.offsetHeight + end.offsetHeight + 30 > side.clientHeight, shrink = (to: number) => { if (print && innerHeight > innerWidth) for (let w = print.offsetWidth; w > to && tight(); w -= 6) print.style.width = `${w}px`; }; shrink(230); if (tight()) el.classList.add('tight'); shrink(128); while (tight() && notes.lastElementChild) notes.lastElementChild.remove(); shrink(96); [...rows, tot, ...notes.children].forEach((x) => hide(x as HTMLElement));
    await wait(print ? 420 : 150); for (const x of rows) { if (!el.isConnected) return; show(x); s.play('tap', { gain: 0.5 }); await wait(130); }
    if (!el.isConnected) return; show(tot); let k = 0; await count(total, p.total, Math.min(1100, 350 + p.total * 0.12), n, (q) => { if (q * 12 > k) { k++; s.play('coin', { gain: 0.35, rate: 1 + q * 0.5, gap: 0.03 }); } }); if (!el.isConnected) return; s.play('coins', { gain: 0.7 }); buzz(this.store.s.settings.haptic, 18);
    if (got.record) s.play('record', { gain: 0.8 }); for (const x of notes.children) show(x);
  }

  // ---- store ----------------------------------------------------------------------------------
  private async buy(id: string): Promise<void> { try { const r = await shop.buy(id); if (r.state === 'done') await this.grant(r.id, r.token); else if (r.state === 'pending') this.toast(t('pending')); } catch (e) { console.warn('buy', e); this.sound.play('deny'); this.toast(t('buyFail')); } }
  private async grant(id: string, token: string): Promise<void> {
    if (id === PRODUCTS.noAds) { if (this.store.s.noAds) return; this.store.s.noAds = true; } else { const v = PEARLS[id]; if (!v) return; const given = this.store.addPack(token, v); await shop.consume(token).catch((e: unknown) => console.warn('consume, tried again next start', e)); if (!given) return; } this.store.write(); this.sound.play('pearl'); this.toast(t('thanks')); if (this.state === 'title') this.drawTitle();
  }
  private async restore(): Promise<void> { const r = await shop.load(); if (!r) { this.toast(t('shopOff')); return; } this.store.s.noAds = r.noAds; this.store.write(); this.toast(t('restored')); }
  private toast(text: string): void { this.ui.querySelector('.toast')?.remove(); const e = h('div.toast', { role: 'status' }, text); this.ui.append(e); setTimeout(() => e.remove(), 2200); }

  // ---- the clock ------------------------------------------------------------------------------
  private mood(): void {
    const r = this.run, s = this.sound; if (this.state === 'title' || this.state === 'drop' || !r) { s.mix({ m_title: 0.9, a_sea: 0.75 }); return; } if (this.state === 'result') { s.mix({ m_title: 0.75, a_sea: 0.5 }); return; }
    if (r.phase === 'rise') s.mix({ m_rise: 1, a_deep: 0.15 }); else if (r.phase === 'leap' || r.phase === 'over') s.mix({ a_sea: 0.9 }); else if (r.phase === 'snapped') s.mix({ a_deep: 0.9, m_abyss: 0.2 }); else s.mix({ m_dive: 0.85, a_deep: 0.5, m_drums: r.frenzy > 0 ? 1 : r.tier >= 5 ? 0.8 : r.tier >= 2 ? 0.55 : 0, m_abyss: r.depth > 700 ? 0.75 : r.depth > 280 ? 0.5 : 0 });
  }
  private frame(now: number): void {
    requestAnimationFrame((x) => this.frame(x)); const raw = (now - this.last) / 1000, dt = Math.max(0.001, Math.min(0.05, raw)); this.last = now; if (document.hidden) return; this.clock += dt; this.pace(raw); const r = this.run; let sim = 0;
    if (r && this.state === 'play' && !this.paused) {
      const k = this.keys, a = this.aim, vx = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0), vy = (k.has('arrowup') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0); if (vx || vy) { a.x = Math.max(-3.6, Math.min(3.6, a.x + vx * dt * 9)); a.y = Math.max(-5.6, Math.min(5.4, a.y + vy * dt * 9)); this.moved += dt * 5; } r.aim(a.x, a.y);
      let f = 1; if (this.hold > 0) { this.hold -= dt; f = 0.02; } else if (this.slow > 0) { this.slow -= dt; f = this.slowTo; } if (r.phase === 'leap') f *= 0.42 + 0.58 * Math.min(1, Math.max(0, Math.abs(r.leapT - LEAP_TOP) - 0.18) / 0.6); sim = dt * f; this.acc += sim; while (this.acc >= DT) { this.acc -= DT; r.step(); if (r.events.length) this.drain(); if ((r.phase as string) === 'card' || r.phase === 'over') { this.acc = 0; break; } }
      if (this.sheetFor && this.sheetFor !== r.phase) this.closeSheet(); this.hud?.update(r, this.lesson && r.tier < 2); if (this.lesson) this.teach(r); else if (this.tellUntil && this.clock > this.tellUntil) { this.tellUntil = 0; this.hud?.say(''); } if (r.hp === 1 && r.phase === 'dive') this.sound.play('heart', { gap: 0.95, gain: 0.7 }); if (this.overIn > 0) { this.overIn -= dt; if (this.overIn <= 0) void this.finish(r); }
    }
    this.mood(); this.stage.frame(this.paused ? 0.0001 : dt, sim);
  }
  /** Automatic graphics: when frames keep coming late, draw fewer pixels. */
  private pace(raw: number): void {
    if (this.store.s.settings.quality >= 0 || raw > 0.25) return; const f = this.frames; f.push(raw); if (f.length < 100) return; f.sort((a, b) => a - b); const mid = f[50], slow = f[86]; f.length = 0; if (mid < 0.0215 && slow < 0.027) return;
    if (this.stage.quality > 0) this.stage.quality--; else if (this.squeeze > 0.62) this.squeeze *= 0.84; else return; this.fit();
  }
}

const MARK = `<svg viewBox="0 0 120 120" fill="none" stroke="#F6EFE2" stroke-width="7" stroke-linecap="square" aria-label="EL Studio"><path d="M50 24H20v72h30M20 60h24M68 24v72h32"/></svg>`;
