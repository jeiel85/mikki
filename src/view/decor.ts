import * as THREE from 'three';
import { MEDIUM, NOISE, SHADE, mat } from './medium.ts';
import type { Pack } from './pack.ts';

const VERT = /* glsl */ `
attribute vec4 aFx, iPos, iRot, iTint; attribute float iFade; uniform float uSize, uTime; varying vec3 vN, vW, vO; varying vec4 vFx, vT; varying float vF;
mat3 rot(vec3 r){ vec3 s = sin(r), c = cos(r); return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z - c.x*s.z, s.x*s.y*s.z + c.x*c.z, s.x*c.y, c.x*s.y*c.z + s.x*s.z, c.x*s.y*s.z - s.x*c.z, c.x*c.y); }
void main(){
  vec3 p = position*uSize; float flex = aFx.x*2.55; mat3 R = rot(iRot.xyz); vO = p;
  vec3 w = R*(p*iPos.w); float t = uTime*.9 + iPos.x*1.7 + iPos.z; w.x += flex*iPos.w*(.05*sin(t + p.y*4.) + .02*sin(t*2.3 + p.y*9. + p.x*6.)); w.z += flex*iPos.w*.035*sin(t*.8 + p.y*5.);
  vW = w + iPos.xyz; vN = normalize(R*normal); vFx = aFx; vFx.y = floor(aFx.y*10. + .5); vT = iTint; vF = iFade; gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.);
}`;
const FRAG = /* glsl */ `
${NOISE}${MEDIUM}${SHADE}
varying vec3 vN, vW, vO; varying vec4 vFx, vT; varying float vF;
float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); float a = i.z*37.; return mix(mix(mix(h21(i.xy + a), h21(i.xy + vec2(1,0) + a), f.x), mix(h21(i.xy + vec2(0,1) + a), h21(i.xy + vec2(1,1) + a), f.x), f.y), mix(mix(h21(i.xy + a + 37.), h21(i.xy + vec2(1,0) + a + 37.), f.x), mix(h21(i.xy + vec2(0,1) + a + 37.), h21(i.xy + vec2(1,1) + a + 37.), f.x), f.y), f.z); }
float bump(vec3 p){ return vn3(p*vec3(1.6,3.2,1.6))*.6 + vn3(p*4.3)*.28 + vn3(p*9.7)*.13; }
uniform float uAfloat; void main(){
  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N; float k = vFx.y, ao = vFx.w, rough = .75, thin = 0.; vec3 alb, em = vec3(0.); vec3 o = vO*6.;
  float n = fbm(o.xy*1.3 + o.z*1.7 + vT.w*9.), m = fbm(o.zy*3.1 + o.x*2.3 + vT.w*5.), fine = vn(o.xy*9. + o.z*11.);
  if(k < .5){ alb = mix(vec3(.17,.16,.15), vec3(.42,.38,.33), smoothstep(.3,.7,n)); alb = mix(alb, vec3(.09,.09,.1), smoothstep(.55,.75,m)); float top = smoothstep(.15,.75,N.y + (n - .5)*.8); alb = mix(alb, vT.rgb*.7, top*.75*vT.w + .0); alb *= .75 + .5*fine;
    vec3 T = normalize(cross(N, vec3(.13, .2, .97))), B = cross(N, T); vec3 oo = o*.55 + vT.w*4.; float b0 = bump(oo), e = .05; N = normalize(N - ((bump(oo + T*e) - b0)*T + (bump(oo + B*e) - b0)*B)/e*.55); alb *= .55 + .85*b0; em += vec3(1.,.28,.04)*uHeat*smoothstep(.62,.72,m)*smoothstep(.5,.35,n)*2.2; }
  else if(k < 1.5){ float tip = smoothstep(.2,1.,length(vO)); alb = mix(vT.rgb*.55, vT.rgb*1.15 + .08, tip*.8 + fine*.25); alb *= .8 + .4*m; thin = .5; rough = .6; }
  else if(k < 2.5){ alb = mix(vec3(.16,.1,.06), vec3(.36,.25,.15), fbm(vec2(vO.x*4., vO.y*60. + n*3.))); alb = mix(alb, vec3(.12,.17,.1), smoothstep(.45,.7,n)*.6); }
  else if(k < 3.5){ alb = mix(vec3(.34,.3,.24), vec3(.42,.19,.07), smoothstep(.35,.65,n)); rough = .5; }
  else if(k < 4.5){ alb = mix(vec3(.74,.7,.6), vec3(.42,.42,.36), smoothstep(.35,.75,n)); rough = .6; }
  else if(k < 5.5){ alb = mix(vec3(.2,.2,.05), vec3(.5,.42,.1), fine*.5 + .5*smoothstep(0.,1.,vO.y + .3)); thin = 1.; rough = .4; }
  else if(k < 6.5){ alb = vT.rgb; rough = .3; } else { alb = mix(vec3(.93,.92,.88), vT.rgb, .25); thin = .6; rough = .5; }
  if(uAfloat < .5 && uSurf < 100. && vW.y > uSurf + waveY(vW.xz) - .1) discard; // reefs and wrecks never break the surface
  float a = vF; if(a < .99){ if(h21(floor(gl_FragCoord.xy)) > a) discard; }
  vec3 c = shade(alb, N, vW, rough, mix(.35, 1., ao), thin, 0.) + em*exp(-uDensity*max(uFront - vW.z, 0.)); gl_FragColor = vec4(c, 1.);
}`;

export interface Piece { kind: string; x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number; tint: [number, number, number]; moss: number; fade: number; fixed?: boolean }

/** Draws any number of props, one instanced mesh per kind. */
export class Props {
  readonly group = new THREE.Group(); private kinds = new Map<string, { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; pos: Float32Array; rot: Float32Array; tint: Float32Array; fade: Float32Array; n: number; cap: number }>(); private pack: Pack;
  constructor(pack: Pack) { this.pack = pack; }
  private slot(kind: string, cap = 40) {
    let k = this.kinds.get(kind);
    if (!k) {
      const p = this.pack.get(kind); if (!p) throw new Error(`no prop ${kind}`);
      const g = new THREE.InstancedBufferGeometry(); g.index = p.geo.index; for (const a of ['position', 'normal', 'aFx']) g.setAttribute(a, p.geo.getAttribute(a));
      const pos = new Float32Array(cap * 4), rot = new Float32Array(cap * 4), tint = new Float32Array(cap * 4), fade = new Float32Array(cap);
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iRot', new THREE.InstancedBufferAttribute(rot, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iTint', new THREE.InstancedBufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iFade', new THREE.InstancedBufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.Mesh(g, mat({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSize: { value: p.meta.size }, uAfloat: { value: kind === 'boat' || kind === 'lure' ? 1 : 0 } }, side: THREE.DoubleSide })); m.frustumCulled = false; this.group.add(m); k = { m, g, pos, rot, tint, fade, n: 0, cap }; this.kinds.set(kind, k);
    }
    return k;
  }
  draw(list: readonly Piece[]): void {
    for (const k of this.kinds.values()) k.n = 0;
    for (const p of list) { const k = this.slot(p.kind); if (k.n >= k.cap) continue; const i = k.n++; k.pos.set([p.x, p.y, p.z, p.s], i * 4); k.rot.set([p.rx, p.ry, p.rz, 0], i * 4); k.tint.set([...p.tint, p.moss], i * 4); k.fade[i] = p.fade; }
    for (const k of this.kinds.values()) { k.g.instanceCount = k.n; k.m.visible = k.n > 0; for (const a of ['iPos', 'iRot', 'iTint', 'iFade']) k.g.getAttribute(a).needsUpdate = true; }
  }
}

const CORAL: [number, number, number][] = [[0.95, 0.42, 0.24], [0.93, 0.66, 0.28], [0.86, 0.32, 0.4], [0.55, 0.72, 0.42], [0.32, 0.52, 0.72], [0.9, 0.8, 0.62]];
const R = Math.random, rr = (a: number, b: number) => a + (b - a) * R();

/** The scenery that streams past: reef, kelp, wreck, bones and vents by depth. Nothing here touches the rules. */
export class Scenery {
  list: Piece[] = []; private next = 0; private side = 1; private wreckIn = 3; private bonesIn = 2;
  clear(): void { this.list.length = 0; this.next = 0; this.wreckIn = 2 + Math.floor(R() * 3); this.bonesIn = 1 + Math.floor(R() * 3); }
  private put(kind: string, x: number, y: number, z: number, s: number, o: Partial<Piece> = {}): Piece {
    const p: Piece = { kind, x, y, z, s, rx: rr(-0.2, 0.2), ry: rr(0, 6.28), rz: rr(-0.2, 0.2), tint: CORAL[Math.floor(R() * CORAL.length)], moss: R(), fade: 1, ...o }; this.list.push(p); return p;
  }
  /** A shelf of rock on one side with whatever grows at that depth. */
  shelf(side: number, y: number, z: number, halfX: number, depth: number): void {
    const hw = (halfX * (24 - z)) / 24, x = side * (hw + rr(0.2, 1.6)), s = rr(3.2, 5.2), n = 2 + Math.floor(R() * 2), rocks = ['rock_a', 'rock_b', 'rock_c', 'rock_d'];
    const moss = depth < 90 ? rr(0.5, 1) : depth < 220 ? rr(0.2, 0.6) : 0.08;
    for (let i = 0; i < n; i++) this.put(rocks[Math.floor(R() * 4)], x + side * rr(-0.4, 1.2), y - i * s * 0.75, z + rr(-1.5, 1), s * rr(0.8, 1.2), { moss });
    const top = (dx: number) => y + s * 0.62 - Math.abs(dx) * 0.2;
    if (depth < 95) { const m = 4 + Math.floor(R() * 4); for (let i = 0; i < m; i++) { const dx = -side * rr(-0.6, 2.9), k = ['coral_stag', 'coral_table', 'coral_brain', 'coral_tube', 'coral_fan', 'anemone', 'coral_stag', 'coral_fan'][Math.floor(R() * 8)]; this.put(k, x + dx, top(dx) - rr(0.1, 0.8), z + rr(-0.6, 1.8), rr(1, 2.1), { ry: k === 'coral_fan' ? rr(-0.6, 0.6) : rr(0, 6.28), rz: -side * rr(0, 0.45) }); } }
    else if (depth < 230) { const m = 3 + Math.floor(R() * 3); for (let i = 0; i < m; i++) this.put('kelp', x - side * rr(-0.8, 2.6), top(1) + rr(2.4, 3.4), z + rr(-1.5, 1.5), rr(5, 8), { rx: 0, rz: rr(-0.08, 0.08) }); if (R() < 0.5) this.put('coral_tube', x - side * rr(0.6, 2), top(1) - 0.2, z + 1, rr(1, 1.8)); }
    else if (depth > 850) { if (R() < 0.75) this.put('vent', x - side * rr(0.6, 1.8), top(1) + 0.8, z + rr(-0.5, 0.8), rr(2.8, 4.4), { rx: 0, rz: 0 }); }
    else if (depth > 500 && R() < 0.6) this.put('coral_tube', x - side * rr(0.4, 1.6), top(1) - 0.2, z + 0.8, rr(1.2, 2.2), { tint: [0.5, 0.46, 0.4] });
  }
  /** Fill the water below a surface at y. */
  seed(surf: number, halfX: number): void { let side = 1; for (let y = surf - 5; y > -22; y -= rr(2.2, 3.4)) { this.shelf(side, y, rr(-10, -4.5), halfX, 20); side = R() < 0.8 ? -side : side; } }
  /** dy: how far the water moved this frame (up while sinking). k: how much the view zoomed out about the bait. */
  move(dy: number, k: number, by: number, halfX: number, depth: number, open: number, ceil = 1e4): void {
    const dir = dy >= 0 ? 1 : -1;
    for (const p of this.list) { p.y += dy; if (k !== 1) { p.y = by + (p.y - by) * k; p.s *= k ** 0.45; } }
    this.list = this.list.filter((p) => p.fixed || Math.abs(p.y) < (8 * (24 - p.z)) / 24 + p.s * 1.6 + 7);
    this.next -= Math.abs(dy);
    if (this.next > 0 || Math.abs(dy) < 1e-5) return;
    const sparse = depth > 230 && depth < 480 ? 3 : 1, z = rr(-11, -4.5), edge = -dir * ((8 * (24 - z)) / 24 + 6.5);
    this.next = rr(2.6, 4.6) * sparse * open; this.side = R() < 0.75 ? -this.side : this.side;
    if (edge > ceil) return;
    this.shelf(this.side, edge, z, halfX, depth);
    if (depth > 60 && depth < 260 && --this.wreckIn <= 0) { this.wreckIn = 9; this.put('wreck', -this.side * rr(1.5, 3.5), edge * 1.35, -17, 17, { rx: 0.12, ry: rr(-0.5, 0.5), rz: rr(-0.25, 0.25) }); }
    if (depth > 480 && --this.bonesIn <= 0) { this.bonesIn = 7; this.put('bones', this.side * rr(0, 2), edge * 1.3, -15, 16, { rx: 0.1, ry: rr(-0.5, 0.5), rz: rr(-0.2, 0.2) }); }
  }
}
