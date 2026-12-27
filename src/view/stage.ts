import * as THREE from 'three';
import { HOME_DIVE, HOME_RISE, LANE, LEAP_TOP, clamp, wrap, type Ev, type Hunter, type Run } from '../sim/run.ts';
import { metresPerUnit } from '../sim/species.ts';
import { Creature, Zoo } from './creature.ts';
import { Crowd, Schools } from './crowd.ts';
import { Props, Scenery, type Piece } from './decor.ts';
import { Fx, P } from './fx.ts';
import { setDepth, water } from './medium.ts';
import { loadPack } from './pack.ts';
import { Post } from './post.ts';
import { Breath, Jaws, Jellies, Line } from './rig.ts';
import { Backdrop, SKIES } from './sea.ts';

/** Where the surface lies when a trip begins, in view units. */
export const SURF0 = HOME_DIVE + 0.9;
const ORANGE = [1, 0.42, 0.13] as const, GOLD = [1, 0.74, 0.28] as const, WHITE = [1, 0.96, 0.88] as const, TEAL = [0.3, 0.95, 0.85] as const, RED = [1, 0.16, 0.07] as const, SILVER = [0.85, 0.95, 1] as const;
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
type Scene = 'title' | 'drop' | 'trip';

export class Stage {
  readonly gl: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(36.87, 1, 0.5, 700); readonly post: Post; readonly sea = new Backdrop(); readonly fx = new Fx();
  zoo!: Zoo; private crowd!: Crowd; private schools = new Schools(); private props!: Props; private scenery = new Scenery(); private line = new Line(); private jaws = new Jaws(); private breath = new Breath(); private jellies = new Jellies();
  run: Run | null = null; mode: Scene = 'title'; halfX = 4; time = 0; calm = false; quality = 2; lureTint: [number, number, number] = [1, 0.36, 0.1];
  private hunters = new Map<number, Creature>(); private bait: Creature | null = null; private old: { c: Creature; t: number } | null = null; private giant: { c: Creature; x: number; y: number; dir: number } | null = null; private giantIn = 2.5;
  private lastScroll = 0; private lastScale = 1; private scroll = 0; private shake = 0; private punch = 0; private flash = 0; private red = 0; private aberr = 0; private rush = 0; private frenzy = 0; private focus = 0; private roll = 0; private camX = 0; private camY = SURF0 + 0.75; private camZ = 24; private dim = 0; private dimTo = 0;
  private mouthAt = 0.12; private face = 1; private baitAng = -0.9; private gulp = 0; private loom = 0; private slip = { x: 0, y: 0, v: 0, on: false }; private lineUp = 0; private dropT = 0; private dropDone: (() => void) | null = null; private lookDepth = 0; private leapSurf = 0; private leapDir = 1; private wet = 0; private lure = { x: 0, y: SURF0 + 1.6, vx: 0, a: 0 }; private hookFlash = 0; private surfNow = SURF0; private snapshot: ((c: HTMLCanvasElement) => void) | null = null; private W = 1; private H = 1; private tmp = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.setClearColor(0x04101c, 1); this.post = new Post(this.gl);
    this.scene.add(this.sea.mesh, this.fx.mesh, this.fx.motes, this.line.mesh, this.jaws.mesh, this.breath.mesh, this.jellies.mesh);
  }
  async load(base = ''): Promise<void> {
    const [fish, props] = await Promise.all([loadPack(`${base}fish/fish`), loadPack(`${base}props`)]);
    this.zoo = new Zoo(fish, `${base}fish/`); this.crowd = new Crowd(this.zoo, 900); this.props = new Props(props); this.scene.add(this.crowd.group, this.props.group);
    await Promise.all(['damsel', 'scad', 'megalodon', 'spermwhale'].map((s) => this.zoo.skin(s))); this.toTitle();
  }
  /** Builds every shader while the logo is up, off the main thread where the browser can, so nothing stutters in play. */
  async warm(): Promise<void> {
    const c = new Creature(this.zoo, 'damsel'), extra: Piece[] = []; this.scene.add(c.root); this.boat(extra, 0, 99, -7, 1); this.props.draw(extra);
    await this.gl.compileAsync(this.scene, this.cam); const hidden = [this.jaws.mesh, this.breath.mesh, this.jellies.mesh].filter((m) => !m.visible); for (const m of hidden) m.visible = true; this.frame(0.016, 0); for (const m of hidden) m.visible = false; c.dispose();
  }
  resize(w: number, h: number, dpr: number): void {
    const cap = [1, 1.35, 1.75, 2][this.quality] ?? 2, r = Math.min(dpr, cap); this.post.samples = this.quality >= 2 ? 4 : this.quality === 1 ? 2 : 0; this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.W = w; this.H = h; this.post.resize(Math.round(w * r), Math.round(h * r));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.halfX = (8 * w) / h; this.fx.budget = [0.45, 0.7, 1, 1][this.quality] ?? 1; const m = this.fx.motes.material as THREE.ShaderMaterial; m.uniforms.uHalfX.value = this.halfX; m.uniforms.uPx.value = (h * r) / 16;
  }
  sky(id: keyof typeof SKIES): void { this.sea.sky(id); }
  get fishAt(): { x: number; y: number } | null { return this.bait ? this.toScreen(this.bait.root.position.x, this.bait.root.position.y, this.bait.root.position.z) : null; }
  get unit(): number { return Math.abs(this.toScreen(1, 0).x - this.toScreen(0, 0).x); }
  /** World to CSS pixels. */
  toScreen(x: number, y: number, z = 0): { x: number; y: number } { this.tmp.set(x, y, z).project(this.cam); return { x: (this.tmp.x * 0.5 + 0.5) * this.W, y: (0.5 - this.tmp.y * 0.5) * this.H }; }
  photo(cb: (c: HTMLCanvasElement) => void): void { this.snapshot = cb; }

  // ---- scenes ---------------------------------------------------------------------------------
  private wipe(): void { for (const c of this.hunters.values()) c.dispose(); this.hunters.clear(); this.bait?.dispose(); this.bait = null; this.old?.c.dispose(); this.old = null; this.giant?.c.dispose(); this.giant = null; this.jaws.mesh.visible = this.breath.mesh.visible = false; this.breath.u.uA.value = 0; this.schools.clear(); this.fx.clear(); this.slip = { x: 0, y: 0, v: 0, on: false }; this.lineUp = 0; }
  toTitle(): void {
    this.wipe(); this.run = null; this.mode = 'title'; this.surfNow = SURF0; this.camX = 0; this.camY = SURF0 + 0.75; this.camZ = 24; this.lookDepth = 4; this.scroll = 0; this.lastScroll = 0; this.scenery.clear(); this.scenery.seed(SURF0, this.halfX); this.giantIn = 2; this.lure = { x: 0, y: SURF0 + 11, vx: 0, a: 0 }; this.line.strands = 3; this.frenzy = this.rush = this.red = this.punch = this.shake = 0; this.dim = 1; this.dimTo = 0;
  }
  /** The lure falls, breaks the surface, and the trip begins. */
  drop(done: () => void): void { this.mode = 'drop'; this.dropT = 0; this.dropDone = done; }
  begin(run: Run): void {
    this.run = run; this.mode = 'trip'; this.lastScroll = run.scroll; this.lastScale = run.scale; this.mouthAt = 0.12; this.baitAng = -0.9; this.line.strands = run.hp;
    if (run.tier > 0) this.adopt(new Creature(this.zoo, 'mackerel'), 0.12);
    for (const s of ['damsel', 'scad', 'mackerel', 'rockfish', 'seabream', 'barracuda']) void this.zoo.skin(s);
  }
  private adopt(c: Creature, at: number): void { if (this.bait) { this.old?.c.dispose(); this.old = { c: this.bait, t: 0 }; } this.bait = c; this.mouthAt = at; if (!c.root.parent) this.scene.add(c.root); }

  // ---- events ---------------------------------------------------------------------------------
  on(e: Ev): void {
    const r = this.run!, b = r.bait, fx = this.fx;
    switch (e.t) {
      case 'notice': break;
      case 'lunge': { const h = r.hunters.find((x) => x.id === e.id); if (h) { fx.burst(P.bubble, h.x, h.y, -0.3, e.huge ? 16 : 8, 2.4, 0.16, 1.2, undefined, 0.9, { ang: h.ang + Math.PI, cone: 1.6 }); if (!e.feint) this.schools.scare(h.x, h.y, 8); if (e.huge) this.shake = Math.max(this.shake, 0.35); } break; }
      case 'hook': {
        const c = this.hunters.get(e.id); this.hunters.delete(e.id); if (c) this.adopt(c, 0.47); this.hookFlash = 1; const big = e.tier / 8;
        this.punch = e.perfect ? 1 : 0.45; this.shake = Math.max(this.shake, (e.perfect ? 0.55 : 0.3) + big * 0.35); this.flash = e.perfect ? 0.035 : 0.012; this.aberr = e.perfect ? 0.02 : 0.006; this.line.hum = 1;
        this.shock(b.x, b.y, e.perfect ? 1 : 0.55, 0.6); fx.burst(P.spark, b.x, b.y, 0.4, e.perfect ? 30 : 12, e.perfect ? 15 : 9, 0.17, 0.6, e.gold ? GOLD : e.perfect ? WHITE : ORANGE, 0.8, { drag: 3.4, from: 1.25 });
        fx.burst(P.flake, b.x, b.y, 0.5, e.perfect ? 40 : 22, 5.5, 0.13, 1.5, e.gold ? GOLD : SILVER, 1, { drag: 2.8 }); fx.burst(P.bubble, b.x, b.y, 0.2, 22, 4, 0.15, 1.7); this.schools.scare(b.x, b.y, 14);
        const next = r.tier + 1; for (const s of ['yellowtail', 'grouper', 'moray', 'tuna', 'sailfish', 'hammerhead', 'whiteshark', 'angler', 'spermwhale', 'squid', 'megalodon', 'leviathan'].slice(Math.max(0, (next - 4) * 2), Math.max(0, (next - 4) * 2) + 5)) void this.zoo.skin(s);
        break;
      }
      case 'clash': this.shake = 0.9; this.punch = 0.8; this.flash = 0.03; this.aberr = 0.02; this.line.hum = 1; this.shock(b.x, b.y, 1, 0.7); fx.burst(P.spark, b.x, b.y, 0.5, 36, 15, 0.18, 0.7, ORANGE, 0.9, { drag: 3, from: 1.2 }); fx.burst(P.bubble, b.x, b.y, 0, 30, 6, 0.28, 1.8); this.schools.scare(b.x, b.y, 14); break;
      case 'early': { const h = r.hunters.find((x) => x.id === e.id); if (h) fx.burst(P.bubble, h.x, h.y, 0.2, 14, 3.4, 0.2, 1.2); this.line.hum = 0.5; break; }
      case 'whiff': fx.burst(P.bubble, b.x, b.y, 0.2, 8, 2.4, 0.18, 1); break;
      case 'graze': this.punch = 0.3; this.shock(e.x, e.y, 0.4, 0.45); fx.burst(P.spark, e.x, e.y, 0.4, 14, 8, 0.2, 0.45, TEAL, 1, { drag: 3 }); this.shake = Math.max(this.shake, 0.4); break;
      case 'hurt': this.shake = 1; this.red = 1; this.aberr = 0.03; this.line.hum = 1; this.line.strands = Math.max(0, e.hp); fx.burst(P.spark, e.x, e.y, 0.5, 22, 10, 0.24, 0.5, RED, 1, { drag: 3 }); fx.burst(P.flake, b.x, b.y, 0.4, 16, 4, 0.12, 1.4, SILVER); fx.burst(P.bubble, b.x, b.y, 0.2, 18, 4, 0.22, 1.4); this.shock(e.x, e.y, 0.7, 0.5); break;
      case 'shield': this.shock(b.x, b.y, 0.7, 0.5); fx.burst(P.spark, b.x, b.y, 0.4, 20, 7, 0.22, 0.6, TEAL); break;
      case 'mend': this.line.strands = e.hp; fx.burst(P.spark, b.x, b.y + 1.6, 0.4, 12, 3, 0.18, 0.7, TEAL); break;
      case 'zap': this.shake = Math.max(this.shake, 0.6); this.aberr = 0.025; fx.burst(P.spark, e.x, e.y, 0.5, 26, 9, 0.2, 0.35, [1, 0.7, 0.35], 1, { drag: 5 }); this.shock(e.x, e.y, 0.5, 0.4); break;
      case 'pick': fx.burst(P.spark, e.x, e.y, 0.4, e.kind === 'glow' ? 5 : 24, e.kind === 'glow' ? 3 : 7, 0.17, 0.5, e.kind === 'glow' ? TEAL : e.kind === 'pearl' ? WHITE : GOLD); if (e.kind !== 'glow') this.shock(e.x, e.y, 0.45, 0.5); break;
      case 'frenzy': this.flash = 0.05; this.shock(b.x, b.y, 1, 0.9); this.shake = 0.7; fx.burst(P.spark, b.x, b.y, 0.4, 50, 15, 0.3, 0.9, GOLD, 1, { drag: 2.4 }); break;
      case 'rise': this.shake = 0.8; this.punch = 0.6; this.line.hum = 1; fx.burst(P.bubble, b.x, b.y, 0, 50, 7, 0.3, 1.6); this.schools.clear(); break;
      case 'gulp': this.gulp = 1; this.shake = Math.max(this.shake, Math.min(0.5, 0.1 + e.n * 0.035)); { const bx = this.bait ? this.bait.at(0.46, 0).x : e.x; fx.burst(P.flake, bx, e.y + 0.9, 0.7, Math.min(14, 3 + e.n * 2), 5.5, 0.085, 0.9, e.gold ? GOLD : SILVER, 1, { drag: 2 }); fx.burst(P.bubble, bx, e.y + 0.6, 0.3, Math.min(6, 1 + e.n), 3.5, 0.2, 0.9); if (e.n >= 5 || e.gold) fx.burst(P.spark, bx, e.y + 0.8, 0.6, 7, 9, 0.22, 0.4, e.gold ? GOLD : WHITE); } break;
      case 'lane': break;
      case 'leap': { this.leapSurf = this.surfNow; this.leapDir = b.x > 0 ? -1 : 1; this.shake = 1; this.flash = 0.06; this.splash(b.x, this.leapSurf, 1.25); this.wet = 1; break; }
      case 'photo': this.flash = 0.22; this.punch = 0.5; break;
      case 'snap': this.line.strands = 0; this.slip = { x: 0, y: 0, v: 1, on: true }; this.shake = 1; this.dimTo = 0.35; break;
      case 'revive': this.slip = { x: 0, y: 0, v: 0, on: false }; this.line.strands = r.hp; this.lineUp = 1; this.dimTo = 0; this.shock(b.x, b.y, 0.9, 0.7); fx.burst(P.spark, b.x, b.y, 0.4, 30, 9, 0.24, 0.7, TEAL); break;
      default: break;
    }
  }
  private shock(x: number, y: number, power: number, dur: number): void { const p = this.toScreen(x, y); this.post.shocks.push({ x: p.x / this.W, y: 1 - p.y / this.H, t: 0, dur, power: this.calm ? power * 0.4 : power }); }
  private splash(x: number, y: number, k: number): void {
    const fx = this.fx; for (let i = 0; i < 420 * k; i++) { const a = Math.PI / 2 + (Math.random() - 0.5) * 1.7 * Math.random() ** 0.6, v = (2 + Math.random() ** 1.5 * 12) * (0.6 + 0.4 * k); fx.add(P.drop, x + (Math.random() - 0.5) * 1.6, y, (Math.random() - 0.5) * 2.4, Math.cos(a) * v * 0.6, Math.sin(a) * v, 0.02 + Math.random() ** 5 * 0.13, 1.7, WHITE, 1); }
    for (let i = 0; i < 26 * k; i++) { const a = Math.PI / 2 + (Math.random() - 0.5) * 1.1, v = 2 + Math.random() * 6 * k; fx.add(P.foam, x + (Math.random() - 0.5) * 1.6, y + 0.2, (Math.random() - 0.5) * 2, Math.cos(a) * v * 0.6, Math.sin(a) * v, 0.6 + Math.random() * 0.9, 0.95, WHITE, 0.55, { grow: 1.5, lift: -9, drag: 1 }); }
  }

  // ---- one frame ------------------------------------------------------------------------------
  frame(dt: number, sim: number): void {
    this.time += dt; const r = this.run, w = water; w.uTime.value = this.time; let dy = 0, k = 1, bx = 0, by = 0;
    if (r) { dy = r.scroll - this.lastScroll; this.lastScroll = r.scroll; k = clamp(this.lastScale / r.scale, 0.8, 1); this.lastScale = r.scale; bx = r.bait.x; by = r.bait.y; this.scroll += dy; }
    this.surface(r, dt, dy); this.look(r, dt); this.camera(r, dt); const depth = r?.depth ?? 0;
    const near = this.surfNow < 14; this.scenery.move(dy, k, by, this.halfX, depth, 1, this.surfNow - 4.5);
    this.crowd.begin(); this.schools.update(dt, dy, k, bx, by, this.halfX, depth, dy < 0 ? -1 : 1, this.crowd, [0.4, 0.65, 1, 1][this.quality] ?? 1, near ? this.surfNow - 5 : 1e4);
    this.fx.surf = near ? this.surfNow : 1e4; this.fx.update(sim > 0 ? Math.min(dt, sim) || dt : dt * (r && r.phase !== 'snapped' ? 0.25 : 1), dy, k, bx, by);
    const extra: Piece[] = []; this.jellies.begin();
    if (r) this.trip(r, dt, sim, extra); else this.idle(dt, extra);
    this.jellies.end(); this.crowd.end(); this.props.draw(extra.length ? this.scenery.list.concat(extra) : this.scenery.list); this.fx.flush(); this.finish(r, dt);
  }

  private surface(r: Run | null, dt: number, dy: number): void {
    let s = SURF0;
    if (r) {
      if (r.phase === 'leap' || (r.phase === 'over' && r.leapT > 0)) s = this.leapSurf;
      else if (r.riseDur > 0) { const left = Math.max(0, r.riseDur - r.riseT); s = HOME_RISE + 0.3 + left * Math.max(6, r.riseSpeed()); }
      else s = SURF0 + this.scroll;
    }
    void dt; void dy; this.surfNow = s; water.uSurf.value = s > 60 ? 1e4 : s; water.uWave.value = r ? 1 - 0.62 * smooth(1, 7, r.tier) : 0.8;
  }
  private look(r: Run | null, dt: number): void {
    const d = r ? (r.phase === 'leap' ? 0 : r.depth) : 4; this.lookDepth += (d - this.lookDepth) * ease(r?.phase === 'rise' ? 3.2 : 1.8, dt); const L = setDepth(this.lookDepth, !!r?.tide.dark), sun = Math.min(1, L.sun);
    this.sea.u.uScroll.value = this.scroll; this.sea.u.uRay.value = 0.42 * sun; this.sea.u.uWall.value = 0.85 - 0.6 * smooth(210, 300, this.lookDepth) * (1 - smooth(460, 600, this.lookDepth)); (this.fx.motes.material as THREE.ShaderMaterial).uniforms.uScroll.value = this.scroll;
    const p = this.post.u; p.uRays.value = 0.2 * sun; p.uRayCol.value.copy(water.uFogUp.value);
  }
  private camera(r: Run | null, dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.1); this.punch = Math.max(0, this.punch - dt * 2.8); const n = (a: number) => Math.sin(this.time * a) * 0.6 + Math.sin(this.time * a * 1.73 + 1.3) * 0.4, tr = this.shake ** 2 * (this.calm ? 0.25 : 1);
    let x = 0, y = SURF0 + 0.75 + n(0.5) * 0.1, z = 24, fov = 36.87, roll = 0, kx = 4, ky = 3;
    if (this.mode === 'drop') { y = SURF0 + 0.3; ky = 3; }
    if (r) {
      const b = r.bait, a = r.attacker(); x = b.x * 0.1; y = b.y * 0.04; ky = r.time < 1.4 ? 3.2 : 4;
      if (a && r.phase === 'dive') { const f = smooth(0.9, 0.1, r.untilBite(a)); this.focus += (f - this.focus) * ease(9, dt); x += (a.x - b.x) * 0.06 * this.focus; y += (a.y - b.y) * 0.05 * this.focus; } else this.focus *= Math.exp(-6 * dt);
      z = 24 - this.focus * 1.9; if (r.fight) roll = r.fight.dir * -0.05;
      if (r.phase === 'rise') { const s = Math.min(1, r.riseSpeed() / 13); fov = 36.87 + 6 * s; roll = -b.vx * 0.0045; z = 23.2; y = 0; }
      if (r.phase === 'leap' || (r.phase === 'over' && r.leapT > 0)) { const f = this.leapPos(r); z = 11.6; x = f.x * 0.55; y = Math.max(this.leapSurf + 0.9, this.leapSurf + 0.9 + (f.y - this.leapSurf - 1.2) * 0.66); fov = 38; kx = 5; ky = r.leapT < 0.3 ? 5 : 7; }
      if (r.phase === 'snapped') z = 22;
    }
    const kz = r?.phase === 'leap' ? 3.4 : 5; this.camX += (x - this.camX) * ease(kx, dt); this.camY += (y - this.camY) * ease(ky, dt); this.camZ += (z - this.camZ) * ease(kz, dt); this.roll += (roll - this.roll) * ease(6, dt);
    const c = this.cam; if (Math.abs(c.fov - fov) > 0.01) { c.fov += (fov - c.fov) * ease(3, dt); c.updateProjectionMatrix(); }
    c.position.set(this.camX + n(47) * tr * 0.42, this.camY + n(53) * tr * 0.42, this.camZ - this.punch ** 2 * 2.1 * (this.calm ? 0.3 : 1)); c.rotation.set(0, 0, this.roll + n(39) * tr * 0.018); c.updateMatrixWorld(); this.sea.update(c, this.halfX);
  }
  private leapPos(r: Run): { x: number; y: number; ang: number } {
    const t = r.leapT, H = 5.4, u = (t - LEAP_TOP) / LEAP_TOP, vy = (-2 * H * u) / LEAP_TOP, vx = 1.25; return { x: this.leapDir * (t - LEAP_TOP) * vx, y: this.leapSurf - 0.7 + H * (1 - u * u), ang: Math.atan2(vy, vx * this.leapDir * 1.7) };
  }

  /** Title: the boat, the lure over the water, and something passing underneath. */
  private idle(dt: number, extra: Piece[]): void {
    const t = this.time, wave = Math.sin(t * 0.9) * 0.1; this.boat(extra, 1.35 + (this.halfX - 3.7) * 0.4, SURF0 + 0.12 + wave, -7, 4.1);
    this.giantIn -= dt; if (!this.giant && this.giantIn <= 0) { const id = Math.random() < 0.5 ? 'megalodon' : 'spermwhale', dir = Math.random() < 0.5 ? 1 : -1, c = new Creature(this.zoo, id); this.scene.add(c.root); this.giant = { c, dir, x: -dir * (this.halfX * 1.5 + 9), y: -3.4 + Math.random() * 1.2 }; }
    const g = this.giant; if (g) { g.x += g.dir * dt * 1.5; g.c.yaw = g.dir > 0 ? -0.25 : -0.25; g.c.u.uFade.value = 5; g.c.pose(g.x, g.y + Math.sin(t * 0.4) * 0.3, -6.5, g.dir > 0 ? 0.03 : Math.PI - 0.03, 11, 0.6, dt); if (g.x * g.dir > this.halfX * 1.5 + 10) { g.c.dispose(); this.giant = null; this.giantIn = 5 + Math.random() * 5; } }
    const l = this.lure; if (this.mode === 'title') l.y = SURF0 + 11;
    else { this.dropT += dt; const p = this.dropT; l.y = SURF0 + 10 - 38 * p * p; l.a = Math.sin(p * 9) * 0.25; if (l.y <= SURF0 - 0.1 && this.dropDone) { this.splash(l.x, SURF0, 0.55); this.fx.burst(P.bubble, l.x, SURF0 - 0.6, 0, 34, 4, 0.13, 1.4, undefined, 1, { ang: -1.57, cone: 1.8 }); this.shake = 0.35; const d = this.dropDone; this.dropDone = null; d(); } }
    this.lurePiece(extra, l.x, l.y, 0, 1.15, l.a, -t * 0.7); this.line.update(dt, l.x * 0.3, this.camY + 9, 0, l.x, l.y + 0.5, 0, 0, 0, t, this.scroll);
  }
  private boat(extra: Piece[], x: number, y: number, z: number, s: number): void { extra.push({ kind: 'boat', x, y: y + s * 0.13, z, s, rx: Math.sin(this.time * 0.7) * 0.03, ry: -0.35, rz: Math.sin(this.time * 0.9) * 0.05, tint: [0.75, 0.2, 0.12], moss: 0, fade: 1 }); }
  private lurePiece(extra: Piece[], x: number, y: number, z: number, s: number, rz: number, ry: number): void { extra.push({ kind: 'lure', x, y, z, s, rx: 0, ry, rz, tint: this.lureTint, moss: 0, fade: 1 }); }

  private trip(r: Run, dt: number, sim: number, extra: Piece[]): void {
    const b = r.bait, fx = this.fx, t = this.time, rising = r.phase === 'rise', leaping = r.phase === 'leap' || (r.phase === 'over' && r.leapT > 0), sd = sim > 0 ? sim : dt * (r.phase === 'card' ? 0.12 : r.phase === 'snapped' ? 0.5 : 0.04);
    // hunters
    const seen = new Set<number>(), atk = r.attacker(), deep = smooth(250, 700, r.depth);
    for (const h of r.hunters) { seen.add(h.id); let c = this.hunters.get(h.id); if (!c) { c = new Creature(this.zoo, h.sp); c.u.uGold.value = h.gold ? 1 : 0; this.scene.add(c.root); this.hunters.set(h.id, c); } this.hunter(r, h, c, atk === h, deep, dt, sd); }
    for (const [id, c] of this.hunters) if (!seen.has(id)) { c.dispose(); this.hunters.delete(id); }
    // the fish on the hook
    let mx = b.x, my = b.y + 0.3, mz = 0; const c = this.bait; this.gulp = Math.max(0, this.gulp - dt * 4.5); this.hookFlash = Math.max(0, this.hookFlash - dt * 4);
    if (this.slip.on) { this.slip.v += dt * 9; this.slip.y -= this.slip.v * dt; this.slip.x += this.face * this.slip.v * 0.5 * dt; }
    if (this.old) { const o = this.old; o.t += dt; const p = o.t / 0.16; if (p >= 1 || !c) { o.c.dispose(); this.old = null; } else { const m = c.at(0.36, -0.02); o.c.pose(m.x, m.y, m.z, o.c.ang, (o.c.u.uLen.value as number) * (1 - p * 0.16), 3, dt); } }
    if (Math.abs(b.vx) > 1.4) this.face = Math.sign(b.vx);
    if (!c) {
      const l = this.lure; l.a += (clamp(-b.vx * 0.06, -0.7, 0.7) - l.a) * ease(9, dt); const s = 1; this.lurePiece(extra, b.x, b.y - 0.1, 0, 1.05 * s, l.a + Math.sin(t * 7) * 0.06, t * 1.6); mx = b.x + Math.sin(l.a) * -0.4; my = b.y + 0.4;
      if (Math.random() < dt * 9) fx.add(P.bubble, b.x, b.y, 0.1, (Math.random() - 0.5) * 0.4, 0.5, 0.07 + Math.random() * 0.08, 1.2);
    } else {
      this.loom += ((rising ? 1 : 0) - this.loom) * ease(rising ? 1.7 : 6, dt); this.mouthAt += ((rising ? 0.45 : 0.14) - this.mouthAt) * ease(this.hookFlash > 0 ? 3 : 5, dt); let ang: number, x = b.x, y = b.y, z = 0, gape = 0.06 + Math.sin(t * 2.4) * 0.05, speed = 1.6 + Math.hypot(b.vx, b.vy) * 0.22; const len = b.len + (Math.max(b.len, r.jaw() * 4.1) - b.len) * this.loom; const threat = atk ? smooth(1, 0.15, r.untilBite(atk)) : 0;
      if (leaping) { const p = this.leapPos(r); x = p.x; y = p.y; ang = p.ang; gape = 0.45 + 0.45 * smooth(0.5, 1.3, r.leapT) * (1 - smooth(1.9, 2.5, r.leapT)); speed = 4.5; c.yaw += (-0.62 - c.yaw) * ease(5, dt); this.leaping(r, dt, x, y); }
      else if (rising) { ang = Math.PI / 2 - clamp(b.vx * 0.055, -0.6, 0.6); gape = 0.62 + 0.38 * Math.sin(this.gulp * Math.PI) + (r.frenzy > 0 ? 0.15 : 0); speed = 5.5; c.yaw += (-0.68 - c.yaw) * ease(4, dt); }
      else if (r.fight) { ang = r.fight.dir > 0 ? -0.35 + Math.sin(t * 17) * 0.28 : Math.PI + 0.35 + Math.sin(t * 17) * 0.28; gape = 0.4 + Math.sin(t * 21) * 0.2; speed = 7; c.yaw += (-0.35 - c.yaw) * ease(6, dt); }
      else { const vx = b.vx * 0.5 + this.face * 1.5, vy = b.vy * 0.5 - 1.15 - Math.sin(t * 1.3) * 0.35; ang = Math.atan2(vy, vx); speed += threat * 4; gape += threat * 0.25; c.yaw += (-0.3 - c.yaw) * ease(3, dt); }
      if (this.slip.on) { x += this.slip.x; y += this.slip.y; ang = this.face > 0 ? -1.05 : Math.PI + 1.05; speed = 7; }
      if (leaping) this.baitAng = ang; else this.baitAng += wrap(ang - this.baitAng) * ease(rising ? 9 : r.fight ? 14 : 7.5, sd);
      c.u.uGape.value += (gape - c.u.uGape.value) * ease(rising ? 26 : 12, dt); c.u.uFlash.value = this.hookFlash ** 2 * 0.3; c.u.uEyeLit.value = r.frenzy > 0 ? 1 : 0.12 * deep; c.pose(x, y + (rising ? 0.35 * this.loom : 0), z, this.baitAng, len, speed, sd, this.mouthAt);
      if (leaping) c.root.rotation.x += Math.sin(r.leapT * 2.4) * 0.55;
      const m = c.at(...(c.meta.hook as [number, number])); mx = m.x; my = m.y; mz = m.z + 0.05; if (len > 0.7) this.lurePiece(extra, mx, my - 0.06, mz + 0.1, 0.42, Math.sin(t * 5) * 0.2, t);
      if (rising && r.riseT > 0.3) { const f = c.at(-0.42, 0); if (Math.random() < dt * 40) fx.add(P.bubble, f.x + (Math.random() - 0.5) * 0.5, f.y, 0, (Math.random() - 0.5), -3, 0.08 + Math.random() * 0.16, 0.9); if (r.frenzy > 0 && Math.random() < dt * 60) fx.add(P.spark, b.x + (Math.random() - 0.5) * 1.6, b.y + (Math.random() - 0.5) * 2, 0.3, 0, -9 - Math.random() * 6, 0.2, 0.5, GOLD); }
      else if (Math.random() < dt * (3 + threat * 12)) { const f = c.at(0.46, 0); fx.add(P.bubble, f.x, f.y, f.z, (Math.random() - 0.5) * 0.5, 0.6, 0.06 + Math.random() * 0.09, 1.3); }
    }
    // line
    this.lineUp = Math.max(0, this.lineUp - dt * 3); const top = this.camY + 9.5; if (this.slip.on) { this.lineUp = 0; this.line.update(dt, 0, top, 0, Math.sin(t * 9) * 0.2, Math.min(top - 0.1, b.y + this.slip.v * 1.6), 0, 0, 0, t, this.scroll); this.line.mesh.visible = b.y + this.slip.v * 1.6 < top - 0.2; if (this.line.mesh.visible) this.line.strands = 1; }
    else { this.line.mesh.visible = !leaping || r.leapT < 2.6; const ly = my + (top - my) * this.lineUp; this.line.strands = Math.max(1, r.hp); this.line.update(dt, leaping ? this.leapDir * 1.5 : b.x * 0.35, top, leaping ? 2 : 0, mx, ly, mz, b.vx, r.fight || rising ? 0.5 + this.hookFlash : this.hookFlash, t, this.scroll); if (r.fight) this.line.hum = Math.max(this.line.hum, 0.55); }
    // things adrift
    for (const f of r.drifts) { if (f.r <= 0) continue; const s = 1 + Math.sin(t * 5 + f.id) * 0.12; if (f.kind === 'jelly') this.jellies.add(f.x, f.y + f.r * 0.35, 0, f.r * 1.08); else if (f.kind === 'glow') fx.sprite(P.orb, f.x, f.y + Math.sin(t * 3 + f.id) * 0.05, 0.1, 0.62 * s, TEAL); else if (f.kind === 'pearl') { fx.sprite(P.orb, f.x, f.y, 0, 1.7 * s, [0.5, 0.55, 0.5], 0.4); fx.sprite(P.pearl, f.x, f.y, 0.2, 0.5, WHITE); } else extra.push({ kind: 'chest', x: f.x, y: f.y, z: 0, s: 1.5, rx: 0.3, ry: 0.5 + Math.sin(t + f.id) * 0.25, rz: Math.sin(t * 0.8 + f.id) * 0.2, tint: [0.9, 0.62, 0.2], moss: 0, fade: 1 }), fx.sprite(P.orb, f.x, f.y, -0.8, 3 * s, [0.5, 0.32, 0.08], 0.35); }
    const kd = r.depth > 330 ? 2 : -1, bm = this.bait ? this.bait.at(0.42, 0) : null;
    for (const f of r.small) { let a = Math.PI / 2 + (f.seed - 0.5) * 1.5 + Math.sin(t * 3 + f.seed * 40) * 0.25; if (bm) { const dx = f.x - bm.x, dyy = f.y - bm.y, d = Math.hypot(dx, dyy); if (d < 3.2) a += wrap(Math.atan2(dyy, dx) - a) * (1 - d / 3.2); } const kk = f.gold && kd < 0 ? 1 : kd < 0 ? f.k % 2 : kd, g = f.gold ? 1 : 0; for (let i = 0; i < (this.quality > 0 ? 3 : 2); i++) { const s2 = (f.seed * (i * 7.3 + 1) * 13.7) % 1, s3 = (f.seed * (i * 3.1 + 1) * 29.3) % 1; this.crowd.add(kk, f.x + (i ? (s2 - 0.5) * 0.62 : 0), f.y + (i ? (s3 - 0.5) * 0.62 : 0), (s2 - 0.5) * 1.3 - i * 0.3, 0.6 + s3 * 0.2, a + (s2 - 0.5) * 0.3, (s3 - 0.5) * 1.3, s2, g); } if (f.gold && Math.random() < dt * 0.9) fx.add(P.spark, f.x, f.y, 0.4, 0, 0, 0.16, 0.4, GOLD); }
    if (leaping || this.surfNow < 9) { const s = clamp(6.4 / metresPerUnit(r.tier), 0.42, 4.1); this.boat(extra, leaping ? -this.leapDir * (1.3 + s * 0.2) : 1.35, this.surfNow + 0.1 + (leaping ? Math.max(0, Math.sin(r.leapT * 2.6)) * 0.25 : 0), leaping ? -4.5 : -7, s); }
    this.reticle(r, atk, dt); this.breath.update(dt, r.vigor, (r.phase === 'dive' || r.phase === 'card') && r.tier > 0 && !r.lesson, b.x, b.y, t);
  }
  private hunter(r: Run, h: Hunter, c: Creature, active: boolean, deep: number, dt: number, sd: number): void {
    const lane = r.phase === 'rise' && h.st === 'wind' && h.t < LANE, sp = Math.hypot(h.vx, h.vy), wind = h.st === 'wind' ? 1 : h.st === 'lunge' ? 1.2 : 0, u = active ? r.untilBite(h) : 9;
    c.u.uGape.value += (h.gape - c.u.uGape.value) * ease(30, sd); c.yaw += ((h.st === 'lunge' ? -0.5 : wind ? -0.62 : -0.34) - c.yaw) * ease(4, dt); c.u.uEyeLit.value += (Math.max(wind, 0.2 * deep) - c.u.uEyeLit.value) * ease(8, dt); (c.u.uEyeLitCol.value as THREE.Color).setRGB(1, h.huge ? 0.1 : 0.6, h.huge ? 0.04 : 0.12);
    c.u.uWarn.value += ((h.huge && wind ? 0.9 : 0) - c.u.uWarn.value) * ease(6, dt); c.u.uFade.value = h.st === 'leave' ? Math.min(14, h.t * 6) : 0;
    if (r.phase === 'rise' && h.st === 'wind') { c.root.visible = !lane; c.pose(h.x, h.y, 0.2, -Math.PI / 2, h.len, 9, sd, 0.44); if (!lane && Math.random() < dt * 60) this.fx.add(P.bubble, h.x + (Math.random() - 0.5), h.y + 1.6, 0, 0, 6, 0.2, 0.7); return; }
    const jitter = h.st === 'wind' ? Math.sin(this.time * 43) * 0.018 * h.len * smooth(0.7, 0.2, u) : 0; c.pose(h.x + jitter, h.y, h.st === 'cruise' ? ((h.id % 3) - 1) * 0.7 : 0, h.ang, h.len, h.st === 'lunge' ? 11 : h.st === 'wind' ? 1.2 : sp * 0.8, sd, 0.46);
    if (h.st === 'lunge' && Math.random() < dt * 70) { const p = c.at(-0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.24); this.fx.add(P.bubble, p.x, p.y, p.z, 0, 0.4, 0.07 + Math.random() * 0.13, 0.9); }
  }
  private reticle(r: Run, h: Hunter | null, dt: number): void {
    const j = this.jaws, u = j.u; let want = 0;
    if (h && r.phase === 'dive') {
      const left = r.untilBite(h), feint = !!h.beats[h.beat].feint, lun = r.lungeOf(h.beats[h.beat]); want = clamp((r.windOf(h, h.beats[h.beat]) + lun - left) * 7, 0, 1); const p = feint ? Math.max(0.42, left / 1.05) : Math.max(0, left / 1.05);
      u.uOpen.value = Math.min(1.25, p); u.uFeint.value = feint ? 1 : 0; u.uHuge.value = h.huge ? 1 : 0; const hot = feint ? 0 : left < 0.062 && left > -0.07 ? 1 : left < 0.17 ? 0.42 : 0; u.uHot.value += (hot - u.uHot.value) * (hot > u.uHot.value ? 1 : ease(12, dt)); (u.uCol.value as THREE.Color).setRGB(...((h.huge ? [1, 0.17, 0.08] : hot > 0 ? [1, 0.47, 0.15] : [0.94, 0.97, 0.95]) as [number, number, number]));
      const f = Math.cos(h.ang) < 0 ? h.ang - Math.PI : h.ang; j.mesh.rotation.z = clamp(f, -1.1, 1.1) * 0.75; j.mesh.position.set(r.bait.x, r.bait.y, 1.5); j.mesh.scale.setScalar(0.94 * (24 - 1.5) / 24);
    }
    u.uA.value += (want * 0.8 - u.uA.value) * ease(want ? 16 : 22, dt); j.mesh.visible = u.uA.value > 0.01;
  }
  private leaping(r: Run, dt: number, x: number, y: number): void {
    const f = this.fx, t = r.leapT; this.wet = Math.max(0, this.wet - dt * 0.35); if (y > this.leapSurf + 0.2) for (let i = 0; i < 3; i++) if (Math.random() < this.wet * dt * 150) f.add(P.drop, x + (Math.random() - 0.5) * 1.5, y + (Math.random() - 0.5) * 1.1, (Math.random() - 0.5), (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 1.5, 0.02 + Math.random() ** 3 * 0.08, 1.4, WHITE);
    if (t > 2.62 && this.wet > -1 && !this.slip.on && this.wet !== -2) { this.wet = -2; this.splash(x, this.leapSurf, 1.5); this.shake = 1; }
  }
  private finish(r: Run | null, dt: number): void {
    const p = this.post.u, b = r?.bait, up = Math.exp(-7 * dt); this.flash *= Math.exp(-9 * dt); this.red *= Math.exp(-3 * dt); this.aberr *= up; this.dim += (this.dimTo - this.dim) * ease(5, dt);
    const rush = r?.phase === 'rise' ? Math.min(1, r.riseSpeed() / 12) * (r.frenzy > 0 ? 1.35 : 0.85) : r?.attacker()?.st === 'lunge' ? 0.25 : 0; this.rush += (rush - this.rush) * ease(5, dt); this.frenzy += ((r && r.frenzy > 0 ? 1 : 0) - this.frenzy) * ease(4, dt);
    const cx = b ? b.x : 0, cy = b ? b.y : 0, f = this.toScreen(cx, cy); p.uFocus.value.set(f.x / this.W, 1 - f.y / this.H); water.uLampPos.value.set(cx, cy + 0.4, 2.6); water.uLampRange.value = 10.5;
    p.uTime.value = this.time; p.uSpeed.value = this.calm ? 0 : this.rush; p.uFlash.value = Math.min(0.9, this.flash) * (this.calm ? 0.3 : 1); p.uRed.value = this.red + (r && r.hp === 1 && r.phase !== 'leap' && r.phase !== 'over' ? 0.22 + 0.12 * Math.sin(this.time * 5) : 0); p.uAberr.value = this.aberr; p.uFrenzy.value = this.frenzy; p.uBloom.value = 0.5 + this.frenzy * 0.25; p.uDim.value = this.dim; p.uSat.value = r?.phase === 'snapped' ? 0.45 : 1.06;
    const air = this.surfNow < this.camY; p.uWobble.value = air ? 0 : 0.0011; const pane = 21 * Math.tan((this.cam.fov * Math.PI) / 360) * (this.camZ / 24); p.uRayTop.value = this.surfNow > this.camY + 14 ? 9 : 0.5 + (this.surfNow - this.camY) / (2 * pane); this.post.step(dt);
    if (this.snapshot) { const cb = this.snapshot, f0 = p.uFlash.value, line = this.line.mesh.visible; this.snapshot = null; p.uFlash.value = p.uRed.value = p.uAberr.value = 0; this.post.render(this.scene, this.cam); cb(this.gl.domElement); p.uFlash.value = f0; this.line.mesh.visible = line; } // the print is taken before the shutter whites the frame out
    this.post.render(this.scene, this.cam);
  }
}
