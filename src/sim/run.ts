import { Rng } from './rng.ts';
import { BY_ID, PATTERNS, TOP_TIER, VALUE, candidates, metresPerUnit, weightAt, type Beat } from './species.ts';
import { baseMods, deal, type Card, type Mods } from './cards.ts';
import { noGear, tide, type Gear, type Tide } from './gear.ts';

/**
 * One trip, from the lure hitting the water to the leap. Pure rules: no drawing, sound or clock.
 * Lengths are view units: the picture is always 16 units tall with (0,0) in the middle and y up.
 * When the bait grows, the view zooms out, so everything else shrinks by the same factor.
 */
export const VIEW_H = 16;
export const ARENA_X = 3.6;
export const DT = 1 / 120;
export const HOME_DIVE = 2.4;
export const HOME_RISE = -2.2;

/** Seconds around the instant the jaws meet. */
export const OVER_PAY = 0.2;
export const PERFECT = 0.06;
export const GOOD_EARLY = 0.17;
export const GOOD_LATE = 0.085;
/** A strike earlier than this is not yet a strike, so lifting the finger to move is free. */
export const TOO_EARLY = 0.42;

const GROW = 1.55;
export const baitLen = (tier: number): number => (tier === 0 ? 1.3 : 2.02 + tier * 0.09);
export const lenFor = (tier: number, bait: number): number => baitLen(bait) * GROW ** Math.min(3.2, tier - bait);

export type Phase = 'dive' | 'card' | 'rise' | 'leap' | 'snapped' | 'over';
export type HunterState = 'cruise' | 'notice' | 'wind' | 'lunge' | 'recoil' | 'reeling' | 'leave' | 'flee';

export interface Hunter {
  id: number; sp: string; tier: number; gold: boolean;
  /** Position of the mouth, heading (radians) and body length. */
  x: number; y: number; vx: number; vy: number; ang: number; len: number;
  st: HunterState; t: number; beat: number; beats: readonly Beat[];
  /** 0 = shut, 1 = wide open. */
  gape: number;
  /** Where the current lunge began and where it is going. */
  sx: number; sy: number; tx: number; ty: number;
  /** True when it is too big for the bait: only a perfect strike holds it. */
  huge: boolean;
  grazed: boolean; age: number; side: 1 | -1;
  /** Strikes it takes before the hook holds: the last two sizes fight back. */
  need: number; needMax: number;
}
export type DriftKind = 'jelly' | 'glow' | 'pearl' | 'chest';
export interface Drift { id: number; kind: DriftKind; x: number; y: number; vx: number; r: number; age: number }
export interface Small { x: number; y: number; vx: number; vy: number; k: number; gold: boolean; seed: number }
export interface Landed { sp: string; tier: number; cm: number; kg: number; perfect: boolean; gold: boolean; over?: number }

export type Ev =
  | { t: 'notice'; id: number; huge: boolean }
  | { t: 'wind'; id: number; beat: number; dur: number; huge: boolean; feint: boolean }
  | { t: 'lunge'; id: number; dur: number; huge: boolean; feint: boolean }
  | { t: 'hook'; id: number; sp: string; tier: number; perfect: boolean; streak: number; gold: boolean; skip: number; x: number; y: number }
  | { t: 'fight'; dir: 1 | -1; dur: number } | { t: 'fightTurn'; dir: 1 | -1 } | { t: 'fightEnd' }
  | { t: 'clash'; id: number; perfect: boolean; left: number; x: number; y: number }
  | { t: 'early'; id: number } | { t: 'whiff'; id: number } | { t: 'graze'; id: number; x: number; y: number }
  | { t: 'hurt'; hp: number; x: number; y: number; by: 'bite' | 'jelly' | 'shark' }
  | { t: 'shield'; left: number } | { t: 'mend'; hp: number }
  | { t: 'pick'; kind: DriftKind; x: number; y: number } | { t: 'zap'; x: number; y: number }
  | { t: 'cards'; cards: Card[] } | { t: 'frenzy'; dur: number } | { t: 'frenzyEnd' } | { t: 'tired' } | { t: 'top' }
  | { t: 'rise'; tier: number; depth: number } | { t: 'gulp'; n: number; combo: number; gold: boolean; x: number; y: number }
  | { t: 'comboEnd'; combo: number } | { t: 'lane'; id: number; x: number; dir: 1 | -1; y: number; dur: number }
  | { t: 'leap' } | { t: 'photo'; q: number } | { t: 'snap' } | { t: 'revive' } | { t: 'over' };

export interface RunOptions { seed: number; tide?: number; gear?: Gear; viewHalfX?: number; lesson?: boolean; startTier?: number }

export class Run {
  readonly rng: Rng; readonly tide: Tide; readonly gear: Gear; readonly mods: Mods;
  phase: Phase = 'dive';
  time = 0; viewHalfX: number; lesson: boolean;
  tier = 0; hp = 3; maxHp = 3; vigor = 1; streak = 0; perfects = 0;
  depth = 0; deepest = 0; scroll = 0; scale: number;
  /** Pending zoom left to apply, as a natural log of the factor. */
  zoom = 0;
  bait = { x: 0, y: HOME_DIVE, vx: 0, vy: 0, len: baitLen(0), tx: 0, ty: HOME_DIVE };
  chain: Landed[] = []; cards: string[] = []; offer: Card[] = [];
  hunters: Hunter[] = []; drifts: Drift[] = []; small: Small[] = [];
  /** After a strike that was only good the fish pulls to one side until it is held the other way long enough. */
  fight: { dir: 1 | -1; left: number; dur: number; turns: number; pull: number } | null = null;
  safe = 0; stun = 0; frenzy = 0; slow = 1;
  pearls = 0; chests = 0; gulps = 0; combo = 0; bestCombo = 0; comboT = 0; gulpCoins = 0; rage = 0;
  riseT = 0; riseDur = 0; leapT = 0; photo = -1; revived = 0; grazes = 0; early = 0; bites = 0;
  /** Catches made after the biggest size of this tide was reached: each pays more and makes the sea rougher. */
  over = 0;
  events: Ev[] = [];
  private nextId = 1; private hunterIn = 1.1; private monsterIn = 8; private driftIn = 3; private waveIn = 0.4;
  private path = 0; private pathTo = 0; private cardAt = [2, 4, 6]; private wave = 0; private gulpNow = 0; private laneIn = 5;

  constructor(o: RunOptions) {
    this.rng = new Rng(o.seed);
    this.tide = tide(o.tide ?? 1);
    this.gear = o.gear ?? noGear();
    this.mods = baseMods();
    this.viewHalfX = Math.max(ARENA_X, Math.min(10, o.viewHalfX ?? ARENA_X));
    this.lesson = o.lesson ?? false;
    this.maxHp = this.hp = 2 + Math.max(1, this.gear.line + 1);
    this.tier = o.startTier ?? 0;
    this.bait.len = baitLen(this.tier);
    this.scale = metresPerUnit(this.tier);
    this.cardAt = this.cardAt.filter((c) => c > this.tier);
    if (this.lesson) this.hunterIn = 1.6;
  }

  // ---- what the player does -------------------------------------------------------------------
  /** Where the bait should swim to. */
  aim(x: number, y: number): void {
    this.bait.tx = clamp(x, -ARENA_X, ARENA_X);
    this.bait.ty = clamp(y, -5.6, 5.4);
  }

  /** Set the hook. `ago` is how long before the current instant the finger moved. */
  strike(ago = 0): void {
    if (this.phase === 'leap') { this.shoot(); return; }
    if (this.phase !== 'dive') return;
    const h = this.attacker();
    if (!h) return;
    const left = this.untilBite(h) + ago;
    const widen = (this.frenzy > 0 ? 1.4 : 1) * this.windowMul();
    const perfect = Math.abs(left) <= PERFECT * this.mods.perfectMul * (this.frenzy > 0 ? 1.4 : 1);
    if (h.beats[h.beat].feint) {
      if (h.st === 'lunge' || left < 0.2) this.tooEarly(h);
      return;
    }
    if (perfect) { this.hook(h, true); return; }
    if (h.huge) { if (left < TOO_EARLY && left > -GOOD_LATE) this.tooEarly(h); return; }
    if (left <= GOOD_EARLY * widen && left >= -GOOD_LATE * widen) { this.hook(h, false); return; }
    if (left < TOO_EARLY && h.st === 'lunge') this.tooEarly(h);
  }

  /** Stop going down and reel in. */
  reel(): void { if (this.phase === 'dive' && this.tier > 0) this.startRise(); }

  choose(i: number): void {
    if (this.phase !== 'card') return;
    const c = this.offer[i];
    if (!c) return;
    c.apply(this.mods, this);
    this.cards.push(c.id);
    this.offer = [];
    this.phase = 'dive';
    this.safe = Math.max(this.safe, 0.8);
    this.hunterIn = Math.min(this.hunterIn, 0.7);
  }
  reroll(): void {
    if (this.phase !== 'card') return;
    this.offer = deal(this.rng, this.cards);
    this.emit({ t: 'cards', cards: this.offer });
  }

  /** Tie the line again after it snapped. */
  revive(): void {
    if (this.phase !== 'snapped') return;
    this.revived++;
    this.hp = Math.max(2, Math.ceil(this.maxHp / 2));
    this.vigor = Math.max(this.vigor, 0.8);
    this.safe = 2.5;
    this.hunters = this.hunters.filter((h) => { h.st = 'flee'; h.t = 0; return true; });
    this.phase = this.riseDur > 0 ? 'rise' : 'dive';
    this.emit({ t: 'revive' });
  }
  /** Let the snapped line go. */
  giveUp(): void { if (this.phase === 'snapped') { this.phase = 'over'; this.emit({ t: 'over' }); } }

  // ---- what the outside reads -----------------------------------------------------------------
  get snappedAway(): boolean { return this.hp <= 0; }
  /** The one hunter whose jaws are on their way to the bait, if any: the soonest. */
  attacker(): Hunter | null {
    let best: Hunter | null = null, soon = 9;
    for (const h of this.hunters) {
      if (h.st !== 'wind' && h.st !== 'lunge') continue;
      const u = this.untilBite(h);
      if (u < soon) { soon = u; best = h; }
    }
    return best;
  }
  /** Seconds until the jaws of this beat meet (negative just after). */
  untilBite(h: Hunter): number {
    const b = h.beats[h.beat];
    if (h.st === 'wind') return this.windOf(h, b) - h.t + this.lungeOf(b);
    if (h.st === 'lunge') return this.lungeOf(b) - h.t;
    return 9;
  }
  windOf(h: Hunter, b: Beat): number { return (b.wind * (h.huge ? 1.35 : 1) * (this.lesson && this.tier < 2 ? 1.5 : 1)) / this.pace(); }
  lungeOf(b: Beat): number { return (b.lunge * (this.lesson && this.tier < 2 ? 1.35 : 1)) / this.pace(); }
  payout(): { chain: number; multi: number; gulps: number; photo: number; pay: number; total: number; lost: boolean; chests: number } {
    const lost = this.hp <= 0;
    let chain = 0;
    for (const c of this.chain) chain += VALUE[c.tier] * (c.gold ? 5 : 1) * (1 + (c.over ?? 0) * OVER_PAY);
    chain = Math.round(chain);
    const multi = 1 + this.perfects * 0.06;
    const photo = lost ? 1 : 1 + (this.photo > 0 ? this.photo * 0.5 : 0);
    const pay = this.tide.pay * this.mods.coin * (1 + this.gear.hold * 0.06);
    const chests = this.chests * (20 + this.deepest * 0.15), total = Math.round((chain * multi + this.gulpCoins + chests) * photo * pay * (lost ? 0.3 : 1));
    return { chain, multi, gulps: Math.round(this.gulpCoins), photo, pay, total, lost, chests: Math.round(chests) };
  }
  jaw(): number { return (0.95 + this.tier * 0.035) * this.mods.jaw * (1 + this.gear.reel * 0.03) * (this.frenzy > 0 ? 1.45 : 1); }

  // ---- one step -------------------------------------------------------------------------------
  step(dt = DT): void {
    if (this.phase === 'card' || this.phase === 'snapped' || this.phase === 'over') return;
    this.slow = this.slowdown();
    dt *= this.slow;
    this.time += dt;
    this.safe = Math.max(0, this.safe - dt);
    this.stun = Math.max(0, this.stun - dt);
    if (this.frenzy > 0) { this.frenzy -= dt; if (this.frenzy <= 0) { this.frenzy = 0; this.emit({ t: 'frenzyEnd' }); } }
    this.applyZoom(dt);
    this.moveBait(dt);
    if (this.phase === 'dive') this.dive(dt);
    else if (this.phase === 'rise') this.rise(dt);
    else if (this.phase === 'leap') { this.leapT += dt; if (this.leapT >= LEAP) { this.phase = 'over'; this.emit({ t: 'over' }); } }
  }

  private slowdown(): number {
    if (this.phase !== 'dive') return 1;
    const h = this.attacker();
    if (!h) return 1;
    const u = this.untilBite(h);
    // First lesson: time all but stops with the jaws around the bait until the finger lifts.
    if (this.lesson && this.tier === 0 && !h.huge && u < 0.05) return 0.02;
    if (this.mods.slowLast && this.hp === 1 && u < 0.5) return 0.55;
    return 1;
  }

  private pace(): number { return this.tide.speed * (1 + this.tier * 0.018 + this.over * 0.055); }
  private windowMul(): number { return this.mods.windowMul * this.tide.window * (1 + this.gear.hook * 0.03) * (1 - this.tier * 0.036); }
  private emit(e: Ev): void { this.events.push(e); }

  private applyZoom(dt: number): void {
    if (this.zoom <= 0) return;
    const d = Math.min(this.zoom, dt * Math.max(0.45, this.zoom * 3.4));
    this.zoom -= d;
    const k = Math.exp(-d);
    const { x, y } = this.bait;
    const shrink = (o: { x: number; y: number }) => { o.x = x + (o.x - x) * k; o.y = y + (o.y - y) * k; };
    for (const h of this.hunters) { shrink(h); h.len *= k; h.sx = x + (h.sx - x) * k; h.sy = y + (h.sy - y) * k; h.tx = x + (h.tx - x) * k; h.ty = y + (h.ty - y) * k; }
    for (const f of this.drifts) { shrink(f); f.r *= k; }
    this.bait.len *= k;
    if (this.zoom <= 0) this.bait.len = baitLen(this.tier);
    this.scale = Math.exp(Math.log(metresPerUnit(this.tier)) - this.zoom);
  }

  private moveBait(dt: number): void {
    const b = this.bait;
    if (this.phase === 'leap') return;
    const stiff = this.fight ? 22 : (this.phase === 'rise' ? 90 : 120 - this.tier * 5) * (this.stun > 0 ? 0.12 : 1);
    const damp = 2 * Math.sqrt(stiff) * 0.92;
    if (this.fight) b.vx += this.fight.dir * 95 * dt;
    const drift = this.phase === 'dive' && this.tide.drift ? Math.sin(this.time * 0.55) * this.tide.drift : 0;
    const tx = clamp(b.tx + drift, -ARENA_X, ARENA_X);
    const ty = this.phase === 'rise' ? HOME_RISE + clamp(b.ty - HOME_RISE, -2, 2.6) * 0.6 : b.ty;
    b.vx += ((tx - b.x) * stiff - b.vx * damp) * dt;
    b.vy += ((ty - b.y) * stiff - b.vy * damp) * dt;
    const v = Math.hypot(b.vx, b.vy), max = this.phase === 'rise' ? 20 : this.fight ? 8 : 17;
    if (v > max) { b.vx *= max / v; b.vy *= max / v; }
    b.x += b.vx * dt; b.y += b.vy * dt;
  }

  // ---- going down -----------------------------------------------------------------------------
  private dive(dt: number): void {
    const v = (this.tier === 0 ? 3.4 : 2.5) * this.pace();
    this.scroll += v * dt;
    this.depth += v * dt * this.scale;
    this.deepest = Math.max(this.deepest, this.depth);
    if (this.tier > 0 && this.frenzy <= 0 && !this.lesson) {
      this.vigor -= (dt * this.mods.drainMul * (1 + this.tier * 0.05 + this.over * 0.16)) / (12 * (1 + this.gear.scent * 0.04));
      if (this.vigor <= 0) { this.vigor = 0; this.emit({ t: 'tired' }); this.startRise(); return; }
    }
    if (this.fight) this.wrestle(dt);
    else this.spawnDive(dt);
    for (const h of this.hunters) this.hunt(h, dt, v);
    this.hunters = this.hunters.filter((h) => h.y < VIEW_H * 0.5 + h.len * 1.2 && Math.abs(h.x) < this.viewHalfX + h.len * 1.6 + 2 && h.y > -VIEW_H * 0.5 - h.len * 1.6 - 3 && h.st !== 'recoil');
    for (const f of this.drifts) {
      f.age += dt; f.y += v * dt * (f.kind === 'jelly' ? 0.82 : 1); f.x += f.vx * dt;
      const reach = f.r + (f.kind === 'jelly' ? this.bait.len * 0.16 : 0.62);
      if (f.r > 0 && Math.hypot(f.x - this.bait.x, f.y - this.bait.y) < reach) this.touch(f);
    }
    this.drifts = this.drifts.filter((f) => f.r > 0 && f.y < VIEW_H * 0.5 + 2);
  }

  private wrestle(dt: number): void {
    const f = this.fight!, b = this.bait;
    f.pull = clamp(((b.tx - b.x) * -f.dir) / 1.6, 0, 1);
    const before = f.left;
    f.left -= dt * (f.pull > 0.25 ? 0.35 + 0.65 * f.pull : -0.15);
    f.left = Math.min(f.left, f.dur);
    this.safe = Math.max(this.safe, 0.3);
    if (f.turns > 0 && before > f.dur * 0.5 && f.left <= f.dur * 0.5) { f.turns--; f.dir = -f.dir as 1 | -1; this.emit({ t: 'fightTurn', dir: f.dir }); }
    if (f.left <= 0) { this.fight = null; this.safe = 0.5; this.emit({ t: 'fightEnd' }); }
  }

  private touch(f: Drift): void {
    if (f.kind === 'jelly') {
      if (this.safe > 0) return;
      this.safe = 1.1; this.stun = 0.4; this.vigor = Math.max(0.02, this.vigor - 0.2); this.streak = 0;
      this.emit({ t: 'zap', x: f.x, y: f.y });
      return;
    }
    f.r = 0;
    if (f.kind === 'glow') this.vigor = Math.min(1, this.vigor + 0.05);
    if (f.kind === 'pearl') this.pearls++;
    if (f.kind === 'chest') this.chests++;
    this.emit({ t: 'pick', kind: f.kind, x: f.x, y: f.y });
  }

  private spawnDive(dt: number): void {
    const busy = this.hunters.filter((h) => !h.huge && (h.st === 'reeling' || h.st === 'cruise' || h.st === 'notice' || h.st === 'wind' || h.st === 'lunge')).length;
    const want = this.frenzy > 0 ? 3 : this.tide.pair && this.tier >= 2 ? 2 : this.tier >= 3 ? 2 : 1;
    this.hunterIn -= dt * (busy === 0 ? 1.9 : 1) * (this.frenzy > 0 ? 3 : 1);
    if (this.hunterIn <= 0 && busy < want && this.zoom < 0.15) {
      const skip = this.tier >= 1 && this.tier + 2 <= this.tide.top && this.rng.chance(this.mods.skip);
      this.addHunter(Math.min(Math.max(this.tide.top, this.tier), this.tier + (skip ? 2 : 1)), false);
      this.hunterIn = this.rng.range(1.7, 3) / this.pace();
    }
    this.monsterIn -= dt;
    if (this.monsterIn <= 0 && this.tier >= 1 && !this.lesson && this.frenzy <= 0) {
      if (!this.hunters.some((h) => h.huge)) this.addHunter(Math.min(TOP_TIER, this.tier + (this.tier >= 5 ? 2 : 3)), true);
      this.monsterIn = this.rng.range(5.6, 9) / (this.pace() * (1 + this.tide.level * 0.035));
    }
    this.driftIn -= dt;
    if (this.driftIn <= 0) {
      this.driftIn = this.rng.range(2.2, 3.8);
      const r = this.rng.next();
      if (r < 0.42 && this.tier >= 1 && !this.lesson) {
        const n = this.rng.int(2, 3 + Math.floor(this.tier / 3)), x0 = this.rng.range(-3, 3), s = this.rng.sign();
        for (let i = 0; i < n; i++) this.addDrift('jelly', x0 + s * i * 1.5, -9.4 - i * this.rng.range(0.5, 1.6), this.rng.range(0.42, 0.62));
      } else if (r < 0.9) {
        const n = this.rng.int(5, 8), x0 = this.rng.range(-2.6, 2.6), a = this.rng.range(0.5, 1.4), ph = this.rng.range(0, 6);
        for (let i = 0; i < n; i++) this.addDrift('glow', clamp(x0 + Math.sin(ph + i * 0.55) * a, -ARENA_X, ARENA_X), -9 - i * 0.62, 0.2);
        if (this.rng.chance(0.2)) this.addDrift('pearl', clamp(x0 + Math.sin(ph + n * 0.55) * a, -ARENA_X, ARENA_X), -9 - n * 0.62, 0.32);
      } else this.addDrift('chest', this.rng.range(-3, 3), -9.6, 0.55);
    }
  }

  private addDrift(kind: DriftKind, x: number, y: number, r: number): void {
    this.drifts.push({ id: this.nextId++, kind, x: clamp(x, -ARENA_X - 0.6, ARENA_X + 0.6), y, vx: kind === 'jelly' ? this.rng.range(-0.25, 0.25) : 0, r, age: this.rng.range(0, 5) });
  }

  private addHunter(tier: number, huge: boolean): void {
    const list = candidates(tier, this.depth);
    const last = this.chain[this.chain.length - 1]?.sp;
    const sp = this.rng.weighted(list, (s) => (s.id === last ? 0.3 : 1));
    const gold = !huge && this.rng.chance(0.03 * this.mods.goldMul);
    let beats = PATTERNS[this.lesson && this.tier < 2 ? 'plain' : sp.pattern];
    if (!this.tide.feints && this.tier < 3) beats = beats.filter((b) => !b.feint);
    const side = this.rng.sign();
    const len = lenFor(Math.max(tier, this.tier + (huge ? 1.9 : 0.62)), this.tier);
    const fromBelow = this.rng.chance(huge ? 0.35 : 0.45);
    const x = fromBelow ? this.rng.range(-2.6, 2.6) : side * (this.viewHalfX + len * 0.1 + 0.3);
    const y = fromBelow ? -VIEW_H / 2 - 0.4 : this.rng.range(huge ? -6.5 : -6, huge ? -2.5 : 0);
    const sp0 = (huge ? 1.7 : 2.3) * this.pace();
    const ang = fromBelow ? Math.PI / 2 + this.rng.range(-0.5, 0.5) : side > 0 ? Math.PI : 0;
    this.hunters.push({
      id: this.nextId++, sp: sp.id, tier, gold, x, y, vx: Math.cos(ang) * sp0, vy: Math.sin(ang) * sp0, ang, len,
      st: 'cruise', t: 0, beat: 0, beats, gape: 0, sx: x, sy: y, tx: 0, ty: 0, huge, grazed: false, age: 0, side,
      need: tier === 8 ? 3 : tier === 7 ? 2 : 1, needMax: tier === 8 ? 3 : tier === 7 ? 2 : 1,
    });
  }

  private hunt(h: Hunter, dt: number, scroll: number): void {
    const b = this.bait;
    h.t += dt; h.age += dt;
    const dx = b.x - h.x, dy = b.y - h.y, dist = Math.hypot(dx, dy) || 1e-6;
    const want = Math.atan2(dy, dx);
    const turn = (rate: number, to: number) => { h.ang += clamp(wrap(to - h.ang), -rate * dt, rate * dt); };
    const glide = (speed: number, k: number) => { h.vx += (Math.cos(h.ang) * speed - h.vx) * Math.min(1, k * dt); h.vy += (Math.sin(h.ang) * speed - h.vy) * Math.min(1, k * dt); };
    if (h.st === 'cruise') {
      // Hunters come for the bait on their own; the closer the bait, the sooner they commit.
      turn(h.huge ? 1.2 : 1.9, want);
      glide((h.huge ? 2.2 : 2.9) * this.pace(), 4);
      h.gape += (0.05 - h.gape) * Math.min(1, 6 * dt);
      const reach = (h.huge ? 5.2 : 4) * this.mods.noticeMul + h.len * 0.12;
      const ready = h.age > 0.45 && this.safe <= 0.25 && this.zoom < 0.05;
      const queue = this.hunters.filter((o) => o !== h && (o.st === 'notice' || o.st === 'wind' || o.st === 'lunge'));
      const free = queue.length === 0 || (this.tide.pair && queue.length === 1 && !h.huge && this.untilBite(queue[0]) > 0.55);
      if (ready && free && dist < reach) { h.st = 'notice'; h.t = 0; this.emit({ t: 'notice', id: h.id, huge: h.huge }); }
      else if (dist < 2 + h.len * 0.1) { h.vx -= (dx / dist) * 14 * dt; h.vy -= (dy / dist) * 14 * dt; }
      if (h.age > (h.huge ? 7 : 11)) { h.st = 'leave'; h.t = 0; }
    } else if (h.st === 'notice') {
      turn(7, want); glide(0.4, 8);
      if (h.t > 0.24) this.startWind(h);
    } else if (h.st === 'wind') {
      const beat = h.beats[h.beat], dur = this.windOf(h, beat);
      const lock = h.huge ? h.t > dur - 0.22 : false;
      if (!lock) { turn(h.huge ? 5 : 9, want); h.tx = b.x; h.ty = b.y; }
      const hold = (h.huge ? 3.6 : 2.3) + h.len * 0.1;
      const push = clamp((dist - hold) * 5, -5, 5);
      h.vx += ((dx / dist) * push + b.vx * 0.35 - h.vx) * Math.min(1, 9 * dt);
      h.vy += ((dy / dist) * push + b.vy * 0.35 - h.vy) * Math.min(1, 9 * dt);
      h.gape += (0.3 - h.gape) * Math.min(1, 9 * dt);
      if (h.t >= dur) {
        h.st = 'lunge'; h.t = 0; h.sx = h.x; h.sy = h.y;
        this.emit({ t: 'lunge', id: h.id, dur: this.lungeOf(beat), huge: h.huge, feint: !!beat.feint });
      }
    } else if (h.st === 'lunge') { this.lunge(h, dt); return; }
    else if (h.st === 'reeling') {
      turn(5, want);
      h.vx *= 1 - 3.2 * dt; h.vy *= 1 - 3.2 * dt;
      h.gape += (0.15 - h.gape) * Math.min(1, 7 * dt);
      if (h.t > 0.75) { h.st = 'cruise'; h.t = 0; h.age = 0.5; }
    }
    else if (h.st === 'leave' || h.st === 'flee') {
      const away = h.st === 'flee' ? Math.atan2(-dy, -dx) : h.ang;
      turn(h.st === 'flee' ? 9 : 1.4, away);
      glide(h.st === 'flee' ? 11 : 3.4, 5);
      h.gape += (0 - h.gape) * Math.min(1, 7 * dt);
    }
    const carry = h.st === 'cruise' || h.st === 'leave' ? 0.35 : 0;
    h.x += h.vx * dt; h.y += (h.vy + scroll * carry) * dt;
  }

  private startWind(h: Hunter): void {
    h.st = 'wind'; h.t = 0;
    const b = h.beats[h.beat];
    this.emit({ t: 'wind', id: h.id, beat: h.beat, dur: this.windOf(h, b) + this.lungeOf(b), huge: h.huge, feint: !!b.feint });
  }

  private lunge(h: Hunter, dt: number): void {
    const b = this.bait, beat = h.beats[h.beat], dur = this.lungeOf(beat), p = Math.min(1, h.t / dur);
    if (beat.feint) {
      // Rush in, stop short, open again.
      const q = Math.sin(Math.min(1, p) * Math.PI);
      h.x = h.sx + (b.x - h.sx) * q * 0.45; h.y = h.sy + (b.y - h.sy) * q * 0.45;
      h.ang += clamp(wrap(Math.atan2(b.y - h.y, b.x - h.x) - h.ang), -8 * dt, 8 * dt);
      h.gape = 0.3 + q * 0.4;
      if (p >= 1) { h.beat++; h.vx = h.vy = 0; this.startWind(h); }
      return;
    }
    if (h.huge) {
      // A straight charge at the spot where the bait was; it does not turn.
      const ux = h.tx - h.sx, uy = h.ty - h.sy, d = Math.hypot(ux, uy) || 1;
      const far = d + 7, e = h.t / dur;
      const s = e < 1 ? d * e * e : d + (far - d) * Math.min(1, (e - 1) * 1.3);
      h.x = h.sx + (ux / d) * s; h.y = h.sy + (uy / d) * s;
      h.ang = Math.atan2(uy, ux);
      h.gape = e < 1 ? 0.35 + 0.65 * Math.min(1, e * 1.6) : Math.max(0, 1 - (e - 1) * 6);
      if (e >= 1 && !h.grazed) {
        h.grazed = true;
        const side = Math.abs(((b.x - h.sx) * uy - (b.y - h.sy) * ux) / d);
        if (side < 0.95) this.bite(h, 'bite');
        else if (side < 2.3) {
          this.grazes++;
          this.vigor = Math.min(1, this.vigor + 0.14 * this.mods.grazeMul);
          this.emit({ t: 'graze', id: h.id, x: b.x, y: b.y });
        } else this.emit({ t: 'whiff', id: h.id });
      }
      if (e >= 1.75) { h.vx = (ux / d) * 8; h.vy = (uy / d) * 8; h.st = 'leave'; h.t = 0; }
      return;
    }
    const e = p * p * (2.4 - 1.4 * p);
    // It follows the bait at first and commits near the end.
    if (p < 0.72) { h.tx = b.x; h.ty = b.y; }
    h.x = h.sx + (h.tx - h.sx) * e; h.y = h.sy + (h.ty - h.sy) * e;
    h.ang += clamp(wrap(Math.atan2(h.ty - h.sy, h.tx - h.sx) - h.ang), -12 * dt, 12 * dt);
    h.gape = p < 0.8 ? 0.35 + 0.65 * (p / 0.8) : 1 - Math.max(0, (p - 0.86) / 0.14) * 0.85;
    if (h.t >= dur + GOOD_LATE * this.windowMul()) {
      if (Math.hypot(b.x - h.x, b.y - h.y) < 1.15) this.bite(h, 'bite');
      else this.emit({ t: 'whiff', id: h.id });
      h.vx = Math.cos(h.ang) * 6; h.vy = Math.sin(h.ang) * 6; h.st = 'leave'; h.t = 0;
    }
  }

  private tooEarly(h: Hunter): void {
    this.early++; this.streak = 0;
    if (!this.lesson) this.vigor = Math.max(0.03, this.vigor - 0.12);
    h.vx = Math.cos(h.ang) * 5; h.vy = Math.sin(h.ang) * 5; h.st = h.huge ? 'leave' : 'flee'; h.t = 0;
    this.emit({ t: 'early', id: h.id });
    if (h.huge) this.bite(h, 'bite');
  }

  private bite(h: Hunter, by: 'bite' | 'shark'): void {
    if (this.safe > 0) return;
    this.bites++; this.streak = 0; this.safe = 1.3;
    this.vigor = Math.max(0.05, this.vigor - 0.12);
    this.hurt(h.x, h.y, by);
  }

  private hurt(x: number, y: number, by: 'bite' | 'jelly' | 'shark'): void {
    if (this.mods.shield > 0) { this.mods.shield--; this.emit({ t: 'shield', left: this.mods.shield }); return; }
    if (this.lesson && this.hp <= 1) return;
    this.hp--;
    this.emit({ t: 'hurt', hp: this.hp, x, y, by });
    if (this.hp <= 0) { this.phase = 'snapped'; this.emit({ t: 'snap' }); }
  }

  private hook(h: Hunter, perfect: boolean): void {
    if (h.need > 1) {
      // It tears free and comes back angrier.
      h.need--;
      if (perfect) { this.perfects++; this.streak++; } else this.streak = 0;
      this.safe = 0.55; this.vigor = Math.min(1, this.vigor + (perfect ? 0.4 : 0.25));
      const a = Math.atan2(h.y - this.bait.y, h.x - this.bait.x);
      h.vx = Math.cos(a) * 13; h.vy = Math.sin(a) * 13; h.st = 'reeling'; h.t = 0; h.beat = 0; h.huge = false; h.grazed = false;
      this.emit({ t: 'clash', id: h.id, perfect, left: h.need, x: h.x, y: h.y });
      return;
    }
    const from = this.tier, s = BY_ID[h.sp];
    this.tier = h.tier;
    const roll = this.rng.next();
    const cm = s.cm[0] * 0.86 + (s.cm[1] - s.cm[0] * 0.86) * Math.min(1, roll ** 2.2 + (perfect ? 0.12 : 0));
    this.chain.push({ sp: h.sp, tier: h.tier, cm: Math.round(cm * 10) / 10, kg: weightAt(s, cm), perfect, gold: h.gold, over: h.tier === from ? ++this.over : 0 });
    this.vigor = 1;
    this.safe = 0.9;
    if (perfect) {
      this.perfects++; this.streak++;
      if (this.mods.perfectHeal && this.hp < this.maxHp && this.rng.chance(this.mods.perfectHeal)) { this.hp++; this.emit({ t: 'mend', hp: this.hp }); }
    } else {
      this.streak = 0;
      const dur = 0.75 + h.tier * 0.1;
      this.fight = { dir: this.bait.x > 0.6 ? 1 : this.bait.x < -0.6 ? -1 : this.rng.sign(), left: dur, dur, turns: h.tier >= 4 ? 1 : 0, pull: 0 };
      this.emit({ t: 'fight', dir: this.fight.dir, dur });
    }
    this.bait.len = h.len;
    this.zoom += Math.log(h.len / baitLen(this.tier));
    this.hunters = this.hunters.filter((o) => o !== h);
    for (const o of this.hunters) { o.st = 'flee'; o.t = 0; }
    this.emit({ t: 'hook', id: h.id, sp: h.sp, tier: h.tier, perfect, streak: this.streak, gold: h.gold, skip: h.tier - from, x: h.x, y: h.y });
    this.hunterIn = this.rng.range(1.8, 2.9); this.monsterIn = Math.max(this.monsterIn, 3);
    if (this.streak > 0 && this.streak % 3 === 0) {
      this.frenzy = 5 + this.mods.frenzy;
      this.emit({ t: 'frenzy', dur: this.frenzy });
    }
    if (this.tier >= this.tide.top && from < this.tide.top) this.emit({ t: 'top' });
    const due = this.over > 0 ? this.over % 3 === 0 : this.cardAt.length > 0 && this.tier >= this.cardAt[0];
    if (due && !this.lesson) {
      this.cardAt = this.cardAt.filter((c) => c > this.tier);
      this.offer = deal(this.rng, this.cards); if (this.offer.length < 3) return;
      this.phase = 'card';
      this.emit({ t: 'cards', cards: this.offer });
    }
  }

  // ---- going up -------------------------------------------------------------------------------
  private startRise(): void {
    this.phase = 'rise';
    this.riseDur = 8 + this.tier * 1.05; this.riseT = 0;
    this.fight = null; this.frenzy = 0; this.combo = 0; this.rage = 0; this.waveIn = 0.35; this.laneIn = 4.5;
    this.safe = 1.2;
    for (const h of this.hunters) { h.st = 'flee'; h.t = 0; }
    this.emit({ t: 'rise', tier: this.tier, depth: this.deepest });
  }

  /** How fast the water rushes past on the way up. */
  riseSpeed(): number {
    const p = Math.min(1, this.riseT / 1.1), end = Math.max(0, this.riseDur - this.riseT);
    return (10.5 + this.tier * 0.28) * p * p * this.tide.speed * (this.frenzy > 0 ? 1.3 : 1) * (end < 0.6 ? 1.25 : 1);
  }

  private rise(dt: number): void {
    this.riseT += dt;
    const v = this.riseSpeed(), b = this.bait;
    this.scroll -= v * dt;
    this.depth = this.deepest * Math.max(0, 1 - this.riseT / this.riseDur) ** 1.35;
    if (this.riseT >= this.riseDur) {
      this.phase = 'leap'; this.leapT = 0; this.small.length = 0; this.drifts.length = 0; this.hunters.length = 0;
      if (this.combo > 0) this.endCombo();
      this.emit({ t: 'leap' });
      return;
    }
    if (this.riseT < this.riseDur - 1.5) this.waves(dt, v);
    const R = this.jaw(), pull = R * (1 + 0.75 * this.mods.magnet) + 0.4;
    const mx = b.x, my = b.y + 0.25;
    this.gulpNow = 0;
    let gold = false, w = 0;
    for (const f of this.small) {
      f.y -= v * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      const dx = mx - f.x, dy = my - f.y, d2 = dx * dx + dy * dy;
      if (d2 < R * R) { this.gulpNow++; if (f.gold) gold = true; this.eat(f); continue; }
      if (d2 < pull * pull) { const d = Math.sqrt(d2), s = (1 - (d - R) / (pull - R)) * 15 * dt; f.x += (dx / d) * s; f.y += (dy / d) * s; }
      if (f.y > -VIEW_H / 2 - 1) this.small[w++] = f;
    }
    this.small.length = w;
    if (this.gulpNow) { this.comboT = 0.6; this.emit({ t: 'gulp', n: this.gulpNow, combo: this.combo, gold, x: mx, y: my }); }
    else if (this.combo > 0) { this.comboT -= dt; if (this.comboT <= 0) this.endCombo(); }
    for (const f of this.drifts) {
      f.y -= v * dt; f.x += f.vx * dt; f.age += dt;
      if (f.r > 0 && this.safe <= 0 && this.frenzy <= 0 && Math.hypot(f.x - mx, f.y - my) < f.r + 0.42) {
        f.r = 0; this.safe = 1.2; this.stun = 0.3;
        this.emit({ t: 'zap', x: f.x, y: f.y }); this.hurt(f.x, f.y, 'jelly');
        if (this.combo > 0) this.endCombo();
      } else if (f.r > 0 && this.frenzy > 0 && Math.hypot(f.x - mx, f.y - my) < f.r + R) { f.r = 0; this.emit({ t: 'pick', kind: 'glow', x: f.x, y: f.y }); this.gulpCoins += VALUE[this.tier] * 0.02; }
    }
    this.drifts = this.drifts.filter((f) => f.r > 0 && f.y > -VIEW_H / 2 - 1.5);
    this.lanes(dt);
  }

  private eat(f: Small): void {
    this.gulps++; this.combo++;
    if (this.combo > this.bestCombo) this.bestCombo = this.combo;
    const mul = 1 + Math.min(3, this.combo / 60);
    this.gulpCoins += (0.02 + VALUE[this.tier] / (700 + 600 * this.tier)) * mul * (f.gold ? 6 : 1) * (this.frenzy > 0 ? 2 : 1);
    if (this.frenzy <= 0) {
      this.rage += 1 / 170;
      if (this.rage >= 1) { this.rage = 0; this.frenzy = 3.6 + this.mods.frenzy; this.emit({ t: 'frenzy', dur: this.frenzy }); }
    }
  }
  private endCombo(): void { this.emit({ t: 'comboEnd', combo: this.combo }); this.combo = 0; }

  /** Shoals ride along one winding path; jellyfish stand beside it. */
  private waves(dt: number, v: number): void {
    this.waveIn -= dt * (v / 10);
    if (this.waveIn > 0) return;
    this.path = this.pathTo; this.pathTo = this.rng.range(-2.9, 2.9); this.wave++;
    const top = VIEW_H / 2 + 0.8, k = this.rng.int(0, 5), golden = this.rng.chance(0.09 * this.mods.goldMul);
    const kind = this.rng.int(0, 2), rich = 1 + this.tier * 0.09;
    const put = (x: number, y: number, vx = 0, vy = 0) => this.small.push({ x, y, vx, vy, k: kind, gold: golden, seed: this.rng.next() });
    const x0 = this.path, x1 = this.pathTo;
    if (k === 0) { const n = Math.round(26 * rich); for (let i = 0; i < n; i++) { const p = i / n; put(x0 + (x1 - x0) * p + Math.sin(p * 9) * 0.45 + this.rng.range(-0.25, 0.25), top + p * 7); } }
    else if (k === 1) { const n = Math.round(34 * rich); for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.21 * Math.sqrt(i) * 1.15; put(x1 + Math.cos(a) * r, top + 2.6 + Math.sin(a) * r, Math.sin(a) * 0.35, -Math.cos(a) * 0.35); } }
    else if (k === 2) { const n = Math.round(11 * rich); for (let i = 0; i < n; i++) for (const s of [-1, 1]) put(x1 + s * (0.25 + i * 0.22), top + i * 0.42, 0, 0); }
    else if (k === 3) { const n = Math.round(24 * rich); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; put(x1 + Math.cos(a) * 1.35, top + 2.2 + Math.sin(a) * 1.35, -Math.sin(a) * 0.9, Math.cos(a) * 0.9); } }
    else if (k === 4) { const n = Math.round(15 * rich); for (let i = 0; i < n; i++) { const p = i / n; for (const s of [-1, 1]) put(x0 + (x1 - x0) * p + s * (0.55 + 0.3 * Math.sin(p * 12)), top + p * 6.4); } }
    else { const n = Math.round(30 * rich); for (let i = 0; i < n; i++) put(x1 + this.rng.range(-1.5, 1.5), top + this.rng.range(0, 4.4), this.rng.range(-0.6, 0.6), 0); }
    const danger = Math.min(0.85, 0.3 + this.tier * 0.04 + this.tide.level * 0.02);
    if (this.wave > 2 && this.rng.chance(danger)) {
      const n = this.rng.int(1, 2 + Math.floor(this.tier / 3));
      const s = x1 > 0 ? -1 : 1;
      for (let i = 0; i < n; i++) { const x = x1 + s * (2.3 + i * 1.2 + this.rng.range(0, 0.4)); if (Math.abs(x) < ARENA_X + 0.5) this.addDrift('jelly', x, top + 2 + this.rng.range(-1, 2.4), this.rng.range(0.46, 0.66)); }
      if (this.wave % 4 === 0) this.addDrift('jelly', x1 + this.rng.range(-0.3, 0.3), top + 5.8, 0.6);
    }
    this.waveIn = 0.92;
  }

  /** Rivals that charge straight down through a marked lane. */
  private lanes(dt: number): void {
    this.laneIn -= dt;
    if (this.laneIn <= 0 && this.tier >= 2 && this.riseT < this.riseDur - 3 && this.frenzy <= 0) {
      this.laneIn = this.rng.range(3.6, 5.6) / this.tide.speed;
      const dir = this.rng.sign(), y = HOME_RISE + this.rng.range(0.2, 1.4), tier = Math.max(1, Math.min(6, this.tier - 1));
      const sp = this.rng.pick(candidates(tier, 200)), len = 4.2, x = dir * -1 * (this.viewHalfX + 1.2), aim = clamp(this.bait.x, -3, 3);
      const h: Hunter = {
        id: this.nextId++, sp: sp.id, tier, gold: false, x: aim, y: VIEW_H / 2 + 2.5, vx: 0, vy: 0, ang: -Math.PI / 2, len, st: 'wind', t: 0, beat: 0,
        beats: PATTERNS.plain, gape: 0.4, sx: x, sy: y, tx: aim, ty: 0, huge: true, grazed: false, age: 0, side: dir, need: 1, needMax: 1,
      };
      this.hunters.push(h);
      this.emit({ t: 'lane', id: h.id, x: aim, dir, y, dur: LANE });
    }
    const b = this.bait;
    for (const h of this.hunters) {
      h.t += dt;
      if (h.st === 'flee') { h.y -= 14 * dt; h.x += Math.sign(h.x - b.x || 1) * 5 * dt; continue; }
      if (h.st !== 'wind' || h.t < LANE) continue;
      h.y -= 27 * this.tide.speed * dt; h.gape = 1;
      if (!h.grazed && h.y < b.y + 0.9) {
        h.grazed = true;
        const side = Math.abs(h.x - b.x);
        if (this.frenzy > 0 && side < 1.6) { h.st = 'recoil'; this.gulpCoins += VALUE[h.tier]; this.combo += 10; this.emit({ t: 'gulp', n: 10, combo: this.combo, gold: true, x: h.x, y: b.y }); }
        else if (side < 0.95) { this.bite(h, 'shark'); if (this.combo > 0) this.endCombo(); }
        else if (side < 1.9) { this.grazes++; this.gulpCoins += VALUE[this.tier] * 0.06; this.emit({ t: 'graze', id: h.id, x: b.x, y: b.y }); }
      }
    }
    this.hunters = this.hunters.filter((h) => h.st !== 'recoil' && h.y > -VIEW_H / 2 - h.len - 2);
  }

  /** The photo at the top of the leap: 1 at the very peak. */
  private shoot(): void {
    if (this.photo >= 0 || this.leapT < 0.25) return;
    const off = Math.abs(this.leapT - LEAP_TOP);
    this.photo = off < 0.09 ? 1 : off < 0.24 ? 0.6 : off < 0.5 ? 0.3 : 0.1;
    this.emit({ t: 'photo', q: this.photo });
  }
}
export const LANE = 0.95;
export const LEAP = 2.9;
export const LEAP_TOP = 1.45;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const wrap = (a: number): number => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
