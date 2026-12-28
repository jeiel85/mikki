import * as THREE from 'three';
import { mat } from './medium.ts';
import { FRAG, SWIM, skinOf, type Zoo } from './creature.ts';

const VERT = /* glsl */ `
${SWIM}
attribute vec4 iA, iB; uniform float uSize, uGape, uTime, uWavy, uWhale; varying vec3 vN, vW, vTx, vTy; varying vec2 vUv; varying vec4 vFx; varying float vGold;
void main(){
  vec3 n = normal; vec3 p = swim(position*uSize, 0., uTime*(11. + iB.z*5.) + iB.z*40., 1.15, 0., 0., 0., n);
  float c = cos(iB.x), s = sin(iB.x), cy = cos(iB.y), sy = sin(iB.y), f = c < 0. ? -1. : 1.; mat3 m = mat3(c, s, 0., -s, c, 0., 0., 0., 1.)*mat3(1., 0., 0., 0., f, 0., 0., 0., f)*mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
  vec3 w = m*(p*iA.w) + iA.xyz; vN = m*n; vTx = m[0]; vTy = m[1]; vW = w; vUv = uv; vFx = aFx; vFx.y = floor(aFx.y*10. + .5); vGold = iB.w; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
}`;

export interface Fry { x: number; y: number; z: number; len: number; ang: number; yaw: number; seed: number; gold: number }

/** Small fish by the hundred: one draw call per kind. */
export class Crowd {
  readonly group = new THREE.Group(); private sets: { g: THREE.InstancedBufferGeometry; m: THREE.Mesh; a: Float32Array; b: Float32Array; n: number }[] = []; readonly cap: number;
  static readonly KINDS = ['anchovy', 'fusilier', 'lantern'] as const;
  constructor(zoo: Zoo, cap = 420) {
    this.cap = cap;
    for (const id of Crowd.KINDS) {
      const src = zoo.geo(id), meta = zoo.meta(id), s = skinOf(id), g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k of ['position', 'normal', 'uv', 'aOpen', 'aFx']) g.setAttribute(k, src.getAttribute(k));
      const a = new Float32Array(cap * 4), b = new Float32Array(cap * 4); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
      const u: Record<string, THREE.IUniform> = { uMap: { value: null }, uNor: { value: null }, uGlowMap: { value: null }, uHasGlow: { value: 0 }, uSize: { value: meta.size }, uGape: { value: 0 }, uWavy: { value: 0 }, uWhale: { value: 0 }, uSilver: { value: s.silver }, uGlow: { value: 2.2 }, uEyeLit: { value: 0 }, uFlash: { value: 0 }, uBlackEye: { value: 0 }, uFade: { value: 0 }, uAlpha: { value: 1 }, uPulse: { value: 0 }, uWarn: { value: 0 }, uGlowCol: { value: new THREE.Color(s.glow ?? 0) }, uEyeCol: { value: new THREE.Color(s.eye) }, uEyeLitCol: { value: new THREE.Color(1, 1, 1) } };
      const m = new THREE.Mesh(g, mat({ vertexShader: VERT, fragmentShader: `#define CROWD\n${FRAG}`, uniforms: u, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; this.group.add(m); this.sets.push({ g, m, a, b, n: 0 });
      zoo.skin(id).then(([x, y, z]) => { u.uMap.value = x; u.uNor.value = y; if (z) { u.uGlowMap.value = z; u.uHasGlow.value = 1; } });
    }
  }
  begin(): void { for (const s of this.sets) s.n = 0; }
  add(kind: number, x: number, y: number, z: number, len: number, ang: number, yaw: number, seed: number, gold: number): void {
    const s = this.sets[kind]; if (s.n >= this.cap) return; const i = s.n++ * 4; s.a[i] = x; s.a[i + 1] = y; s.a[i + 2] = z; s.a[i + 3] = len; s.b[i] = ang; s.b[i + 1] = yaw; s.b[i + 2] = seed; s.b[i + 3] = gold;
  }
  end(): void { for (const s of this.sets) { s.g.instanceCount = s.n; s.m.visible = s.n > 0; if (s.n) for (const k of ['iA', 'iB']) { const at = s.g.getAttribute(k) as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, s.n * 4); at.needsUpdate = true; } } }
}

/** Schools that live behind the action, turn together and burst apart when something big charges. */
export class Schools {
  private list: { x: number; y: number; z: number; r: number; n: number; k: number; w: number; vx: number; ph: number; burst: number; flat: number }[] = []; private next = 3;
  clear(): void { this.list.length = 0; this.next = 2; }
  scare(x: number, y: number, r = 9): void { for (const s of this.list) if (Math.hypot(s.x - x, s.y - y) < r + s.r) s.burst = 1; }
  update(dt: number, dy: number, k: number, bx: number, by: number, halfX: number, depth: number, dir: number, crowd: Crowd, rich: number, ceil = 1e4): void {
    for (const s of this.list) { s.y += dy; s.x = bx + (s.x - bx) * k; s.y = by + (s.y - by) * k; s.r *= k; s.x += s.vx * dt; s.ph += dt * s.w * (1 + s.burst * 2); s.burst = Math.max(0, s.burst - dt * 0.55); }
    this.list = this.list.filter((s) => Math.abs(s.y) < 20 && s.y < ceil + 2 && s.r > 0.25 && Math.abs(s.x) < halfX * 2.4 + 6);
    this.next -= Math.abs(dy) + dt * 0.4;
    if (this.next <= 0 && this.list.length < 3) {
      this.next = 9 + Math.random() * 12; const z = -5 - Math.random() * 11, side = Math.random() < 0.5 ? -1 : 1;
      const y0 = Math.min(ceil - 1.5, -dir * (8 * (24 - z)) / 24 - dir * 4); if (ceil < 100 && y0 < -14) return;
      this.list.push({ x: side * halfX * (0.2 + Math.random() * 0.8), y: y0, z, r: 1.8 + Math.random() * 1.8, n: Math.round((46 + Math.random() * 60) * rich), k: depth > 330 ? 2 : Math.random() < 0.55 ? 0 : 1, w: (0.5 + Math.random() * 0.5) * (Math.random() < 0.5 ? -1 : 1), vx: -side * (0.1 + Math.random() * 0.35), ph: Math.random() * 6, burst: 0, flat: 0.45 + Math.random() * 0.4 });
    }
    for (const s of this.list) for (let i = 0; i < s.n; i++) {
      const h = (i * 0.61803) % 1, h2 = (i * 0.7548) % 1, h3 = (i * 0.5698) % 1, a = s.ph + i * 2.39996, r = s.r * (0.35 + 0.65 * Math.sqrt(h)) * (1 + s.burst * (0.7 + h2)), lift = (h3 - 0.5) * 2 * s.r * s.flat;
      const x = s.x + Math.cos(a) * r, y = s.y + lift + Math.sin(a * 2 + i) * 0.12 + Math.sin(a) * r * 0.22, z = s.z + Math.sin(a) * r, ca = -Math.sin(a) * Math.sign(s.w), cz = Math.cos(a) * Math.sign(s.w);
      crowd.add(s.k, x, y, z, 0.42 + h2 * 0.16, ca < 0 ? Math.PI : 0, Math.atan2(-cz, Math.abs(ca) + 0.001) * 0.95, h, 0);
    }
  }
}
