import * as THREE from 'three';
import { MEDIUM, NOISE, mat } from './medium.ts';

export const P = { bubble: 0, spark: 1, flake: 2, drop: 3, puff: 4, orb: 5, foam: 6, pearl: 7 } as const;
export type Kind = (typeof P)[keyof typeof P];
const CAP = 1500;
const VERT = /* glsl */ `
attribute vec4 iA, iB, iC; varying vec2 vQ; varying vec4 vC; varying vec4 vB; varying vec3 vW;
void main(){ vQ = position.xy*2.; vC = iC; vB = iB; float a = iB.y, c = cos(a), s = sin(a); vec2 q = position.xy*vec2(iB.z, 1.)*iA.w; vec3 w = iA.xyz + vec3(q.x*c - q.y*s, q.x*s + q.y*c, 0.); vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`;
const FRAG = /* glsl */ `
${NOISE}${MEDIUM}
varying vec2 vQ; varying vec4 vC; varying vec4 vB; varying vec3 vW;
void main(){ float r = length(vQ), k = floor(vB.x + .5), a = 0.; vec3 c = vC.rgb;
  if(k < .5){ if(r > 1.) discard; vec3 n = vec3(vQ, sqrt(max(1. - r*r, 0.))); float rim = pow(r, 5.), hi = smoothstep(.34, .1, length(vQ - vec2(-.34, .42))), lo = smoothstep(.95,.5,length(vQ - vec2(.3,-.45)))*.18*smoothstep(1.,.8,r); c = mix(uFogUp*1.25, vec3(1.), .35)*(rim*.95 + lo) + vec3(1.)*hi*1.3*(.35 + uSun*.6) + uLampCol*hi*.4; a = clamp(rim*.7 + hi + lo*.8 + .07, 0., 1.)*smoothstep(1., .93, r); }
  else if(k < 1.5){ a = exp(-r*r*3.4)*smoothstep(1., .6, r); c *= 1. + 2.5*exp(-r*r*16.); }
  else if(k < 2.5){ float d = length(vQ*vec2(1., 1.9)); if(d > 1.) discard; float g = .35 + .65*pow(abs(sin(uTime*7. + vB.w*40.)), 3.); a = 1.; c *= g*(uSun*.9 + .35) + g*uLampCol*.6; }
  else if(k < 3.5){ if(r > 1.) discard; vec3 n = vec3(vQ, sqrt(max(1. - r*r, 0.))); float rim = pow(r, 3.); c = mix(uAirKey*.9 + .1, uAirAmb*.5, smoothstep(-.7, .8, n.y))*(.25 + rim) + (uAirKey + .4)*3.*pow(max(dot(n, normalize(vec3(-.35,.5,.62))), 0.), 40.); a = (.14 + .7*rim)*smoothstep(1., .85, r); }
  else if(k < 4.5){ float n = fbm(vQ*1.6 + vB.w*17. + uTime*.15); a = smoothstep(1., .15, r + (n - .5)*.9)*.6; }
  else if(k < 5.5){ float core = smoothstep(.34, .2, r); a = core + exp(-r*r*5.)*.55; c *= .75 + 2.6*core; }
  else if(k > 6.5){ if(r > 1.) discard; vec3 n = vec3(vQ, sqrt(max(1. - r*r, 0.))); c = mix(vec3(.62,.6,.58), vec3(1.), n.y*.5 + .5)*(.92 + .1*cos(6.28*(vec3(0.,.33,.67) + n.z*1.4))) + pow(max(dot(n, normalize(vec3(-.4,.6,.7))), 0.), 40.)*2.; a = smoothstep(1., .92, r); }
  else { float n = fbm(vQ*3.4 + vB.w*23.), m = fbm(vQ*9. - vB.w*7.); a = smoothstep(.9, .1, r + (n - .5)*1.1)*(.35 + .65*smoothstep(.35, .62, m)); c = mix(uAirAmb*1.1, uAirKey*.8 + .12, .3 + n*.75); }
  a *= vC.a; if(a < .004) discard; if(k < .5 || k > 1.5 && k < 2.5 || k > 3.5 && k < 4.5) { vec3 T = exp(-uDensity*max(uFront - vW.z, 0.)); c *= T; } gl_FragColor = vec4(c*a, k > .5 && k < 1.5 || k > 4.5 && k < 5.5 ? a*.08 : a); }`;

export class Fx {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private A = new Float32Array(CAP * 4); private B = new Float32Array(CAP * 4); private C = new Float32Array(CAP * 4);
  private n = 0; private s = { x: new Float32Array(CAP), y: new Float32Array(CAP), z: new Float32Array(CAP), vx: new Float32Array(CAP), vy: new Float32Array(CAP), vz: new Float32Array(CAP), size: new Float32Array(CAP), t: new Float32Array(CAP), life: new Float32Array(CAP), kind: new Uint8Array(CAP), rot: new Float32Array(CAP), seed: new Float32Array(CAP), r: new Float32Array(CAP), g: new Float32Array(CAP), b: new Float32Array(CAP), a: new Float32Array(CAP), grow: new Float32Array(CAP), drag: new Float32Array(CAP), lift: new Float32Array(CAP) };
  private fields = Object.values(this.s); private drawn = 0; readonly motes: THREE.Points; budget = 1; surf = 1e4;
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1); this.g.index = q.index; this.g.setAttribute('position', q.getAttribute('position'));
    for (const [k, a] of [['iA', this.A], ['iB', this.B], ['iC', this.C]] as const) this.g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.g, mat({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
    const N = 420, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.motes = new THREE.Points(mg, mat({ uniforms: { uScroll: { value: 0 }, uHalfX: { value: 4 }, uPx: { value: 1 }, uStretch: { value: 0 }, uMote: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uScroll, uHalfX, uPx, uTime; varying float vA; varying float vZ; void main(){ float z = mix(-16., 9., position.z); float hh = (24. - z)/3. + 1.; vec3 w = vec3((fract(position.x + sin(uTime*.05 + position.y*9.)*.03) - .5)*2.*(uHalfX*(24. - z)/24. + 1.), (fract(position.y + (uScroll + sin(uTime*.3 + position.x*30.)*.25)/(2.*hh)) - .5)*2.*hh, z); vZ = z; vA = .25 + .75*fract(position.x*91.7); gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); gl_PointSize = uPx*(.035 + .07*fract(position.y*57.3)*fract(position.x*13.1))*(1. + smoothstep(4., 9., z)*3.5)/(24. - z)*24.; }`,
      fragmentShader: `${MEDIUM} uniform float uMote; varying float vA, vZ; void main(){ float r = length(gl_PointCoord - .5)*2.; float a = smoothstep(1., .2, r)*vA*(1. - smoothstep(4., 9., vZ)*.86); gl_FragColor = vec4((uFogUp*1.1 + vec3(.12))*a*.42*uMote*(.5 + .5*uSun) + uLampCol*a*.05, 1.); }` }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 19;
  }
  clear(): void { this.n = 0; }
  add(kind: Kind, x: number, y: number, z: number, vx: number, vy: number, size: number, life: number, c: readonly [number, number, number] = [1, 1, 1], a = 1, o: { vz?: number; grow?: number; drag?: number; lift?: number } = {}): void {
    if (this.n >= CAP * Math.min(1, this.budget)) return; const i = this.n++, s = this.s;
    s.x[i] = x; s.y[i] = y; s.z[i] = z; s.vx[i] = vx; s.vy[i] = vy; s.vz[i] = o.vz ?? 0; s.size[i] = size; s.t[i] = 0; s.life[i] = life; s.kind[i] = kind; s.rot[i] = Math.random() * 6.28; s.seed[i] = Math.random(); s.r[i] = c[0]; s.g[i] = c[1]; s.b[i] = c[2]; s.a[i] = a;
    s.grow[i] = o.grow ?? 0; s.drag[i] = o.drag ?? (kind === P.drop ? 0.1 : 2.4); s.lift[i] = o.lift ?? (kind === P.bubble ? 2.4 : kind === P.drop ? -15 : kind === P.flake ? -0.25 : 0);
  }
  burst(kind: Kind, x: number, y: number, z: number, n: number, speed: number, size: number, life: number, c?: readonly [number, number, number], a = 1, o: { vz?: number; grow?: number; drag?: number; lift?: number; ang?: number; cone?: number; from?: number } = {}): void {
    for (let i = 0; i < n; i++) { const an = (o.ang ?? 0) + (Math.random() - 0.5) * (o.cone ?? 6.2832), v = speed * (0.35 + 0.65 * Math.random()), f = o.from ?? 0; this.add(kind, x + Math.cos(an) * f, y + Math.sin(an) * f, z + (Math.random() - 0.5) * 0.6, Math.cos(an) * v, Math.sin(an) * v, size * (0.45 + 0.75 * Math.random()), life * (0.6 + 0.4 * Math.random()), c, a, o); }
  }
  /** dy: water movement; k: zoom about the bait. */
  update(dt: number, dy: number, k: number, bx: number, by: number): void {
    const s = this.s; let w = 0;
    for (let i = 0; i < this.n; i++) {
      s.t[i] += dt; if (s.t[i] >= s.life[i] || (s.kind[i] === P.bubble && s.y[i] > this.surf) || (s.kind[i] === P.drop && s.vy[i] < 0 && s.y[i] < this.surf - 0.15)) continue;
      const d = Math.exp(-s.drag[i] * dt); s.vx[i] *= d; s.vy[i] = s.vy[i] * d + s.lift[i] * dt; s.x[i] = bx + (s.x[i] + s.vx[i] * dt - bx) * k; s.y[i] = by + (s.y[i] + s.vy[i] * dt - by) * k + (s.kind[i] === P.spark ? dy * 0.3 : dy); s.z[i] += s.vz[i] * dt; s.size[i] = s.size[i] * k + s.grow[i] * dt;
      if (w !== i) for (const a of this.fields) a[w] = a[i]; w++;
    }
    this.n = w;
    for (let i = 0; i < w; i++) {
      const j = i * 4, p = s.t[i] / s.life[i], kd = s.kind[i], sp = Math.hypot(s.vx[i], s.vy[i]), stretch = kd === P.spark ? 1 + Math.min(7, sp * 0.45) : kd === P.drop ? 1 + Math.min(1.6, sp * 0.06) : 1;
      this.A[j] = s.x[i] + (kd === P.bubble ? Math.sin(s.t[i] * 5 + s.seed[i] * 9) * 0.05 : 0); this.A[j + 1] = s.y[i]; this.A[j + 2] = s.z[i]; this.A[j + 3] = s.size[i] * (kd === P.spark ? 1 - p * 0.7 : 1);
      this.B[j] = kd; this.B[j + 1] = kd === P.spark || kd === P.drop ? Math.atan2(s.vy[i], s.vx[i]) : kd === P.flake ? s.rot[i] + s.t[i] * 5 : s.rot[i] * (kd === P.bubble ? 0 : 1); this.B[j + 2] = stretch; this.B[j + 3] = s.seed[i];
      this.C[j] = s.r[i]; this.C[j + 1] = s.g[i]; this.C[j + 2] = s.b[i]; this.C[j + 3] = s.a[i] * (kd === P.puff || kd === P.foam ? Math.min(1, p * 6) * (1 - p) : Math.min(1, (1 - p) * 3));
    }
    this.drawn = w;
  }
  /** One sprite for this frame only: pickups and the like. */
  sprite(kind: Kind, x: number, y: number, z: number, size: number, c: readonly [number, number, number], a = 1): void {
    if (this.drawn >= CAP) return; const j = this.drawn++ * 4; this.A[j] = x; this.A[j + 1] = y; this.A[j + 2] = z; this.A[j + 3] = size; this.B[j] = kind; this.B[j + 1] = 0; this.B[j + 2] = 1; this.B[j + 3] = 0.5; this.C[j] = c[0]; this.C[j + 1] = c[1]; this.C[j + 2] = c[2]; this.C[j + 3] = a;
  }
  flush(): void {
    const w = this.drawn; this.g.instanceCount = w; this.mesh.visible = w > 0;
    if (w) for (const a of ['iA', 'iB', 'iC']) { const at = this.g.getAttribute(a) as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, w * 4); at.needsUpdate = true; }
  }
}
