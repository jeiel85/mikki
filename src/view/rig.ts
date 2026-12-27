import * as THREE from 'three';
import { MEDIUM, NOISE, mat } from './medium.ts';

const SEG = 40, STRANDS = 7;
/** The fishing line: as many twisted strands as the line has left. */
export class Line {
  readonly mesh: THREE.Mesh; private pos = new Float32Array(SEG * STRANDS * 2 * 3); private uv = new Float32Array(SEG * STRANDS * 2 * 2); private g = new THREE.BufferGeometry(); private u; hum = 0; private sway = 0; strands = 3;
  constructor() {
    const idx: number[] = []; for (let s = 0; s < STRANDS; s++) for (let i = 0; i < SEG - 1; i++) { const a = (s * SEG + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    this.g.setIndex(idx); this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.u = { uTense: { value: 0 }, uMark: { value: 0 } };
    this.mesh = new THREE.Mesh(this.g, mat({ uniforms: this.u, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }',
      fragmentShader: `${MEDIUM} varying vec2 vUv; varying vec3 vW; uniform float uTense, uMark; void main(){ float a = 1. - abs(vUv.x*2. - 1.); vec3 c = mix(vec3(.62,.7,.7), vec3(1.,.36,.1), step(.86, fract((vW.y + uMark)*.17))); c *= .5 + .28*uSun + uLampCol*.35 + uTense*vec3(1.6,.7,.3); gl_FragColor = vec4(c, smoothstep(0., .5, a)*.92); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12;
  }
  update(dt: number, tx: number, ty: number, tz: number, mx: number, my: number, mz: number, vx: number, tense: number, time: number, scroll: number): void {
    this.sway += (vx * 0.05 - this.sway) * (1 - Math.exp(-5 * dt)); this.hum = Math.max(0, this.hum - dt * 1.4); this.u.uTense.value = tense; this.u.uMark.value = -scroll; const n = Math.min(STRANDS, this.strands), L = Math.max(1, Math.hypot(tx - mx, ty - my));
    for (let s = 0; s < STRANDS; s++) for (let i = 0; i < SEG; i++) {
      const p = i / (SEG - 1), e = Math.sin(p * Math.PI), y = ty + (my - ty) * p, vib = Math.sin(p * 31 - time * 95) * this.hum * 0.09 * e, off = n > 1 ? 0.03 * Math.min(1, n / 3) : 0, a = p * L * 3.1 + (s * 6.2832) / n;
      const x = tx + (mx - tx) * p + this.sway * e * -1.2 + vib + Math.sin(a) * off, z = tz + (mz - tz) * p + Math.cos(a) * off, w = s < n ? 0.017 : 0, j = (s * SEG + i) * 6, k = (s * SEG + i) * 4;
      this.pos[j] = x - w; this.pos[j + 1] = y; this.pos[j + 2] = z; this.pos[j + 3] = x + w; this.pos[j + 4] = y; this.pos[j + 5] = z; this.uv[k] = 0; this.uv[k + 1] = p; this.uv[k + 2] = 1; this.uv[k + 3] = p;
    }
    this.g.getAttribute('position').needsUpdate = true; this.g.getAttribute('uv').needsUpdate = true;
  }
}

/** Two jaws of light that close over the bait: when the teeth meet, strike. */
export class Jaws {
  readonly mesh: THREE.Mesh; readonly u;
  constructor() {
    this.u = { uOpen: { value: 1 }, uA: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) }, uHot: { value: 0 }, uHuge: { value: 0 }, uFeint: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, depthTest: false, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `varying vec2 q; uniform float uOpen, uA, uHot, uHuge, uFeint; uniform vec3 uCol;
      float jaw(vec2 p, float n){ float r = length(p), a = atan(p.y, p.x); float R = 1.32; float tooth = abs(fract(a/3.14159*n + .5) - .5)*2.; float inner = R - .1 - (1. - tooth)*(.2 + .06*uHuge)*smoothstep(0., .35, a)*smoothstep(3.1416, 2.79, a); float d = max(r - R, inner - r); d = max(d, .04 - p.y); return d; }
      void main(){ float o = uOpen*2.5; float n = uHuge > .5 ? 9. : 7.; vec2 up = q - vec2(0., o), dn = vec2(q.x, -q.y) - vec2(0., o); float d = min(jaw(up, n), jaw(dn, n)); float px = fwidth(q.x); float body = smoothstep(px, -px, d), edge = exp(-max(d, 0.)*(9. - uHot*5.)); float a = (body*(.85 + .15*uHot) + edge*(.22 + .55*uHot))*uA; if(uFeint > .5) a *= .5 + .5*step(.5, fract((q.x + q.y)*2.6)); vec3 c = uCol*(1. + uHot*2.2) + vec3(uHot*body*.6); gl_FragColor = vec4(c, clamp(a, 0., 1.)); }` }));
    this.mesh.renderOrder = 30; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
}

/** How much breath the bait has left: an arc around it that empties from the top. */
export class Breath {
  readonly mesh: THREE.Mesh; readonly u = { uK: { value: 1 }, uA: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) } };
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, depthTest: false, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `varying vec2 q; uniform float uK, uA; uniform vec3 uCol; void main(){ float r = length(q), px = fwidth(r), t = atan(q.x, q.y)/6.2832; if(t < 0.) t += 1.; float band = smoothstep(.05 + px, .05 - px, abs(r - 1.7)), pale = smoothstep(.016 + px, .016 - px, abs(r - 1.7)); float on = step(t, uK); float a = max(band*on, pale*.38); if(a*uA < .004) discard; gl_FragColor = vec4(mix(vec3(.9), uCol, on), a*uA); }` }));
    this.mesh.renderOrder = 29; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  update(dt: number, k: number, show: boolean, x: number, y: number, time: number): void {
    const low = k < 0.34, want = show ? (low ? 0.8 + 0.2 * Math.sin(time * 11) : k > 0.96 ? 0 : 0.62) : 0; this.u.uA.value += (want - this.u.uA.value) * (1 - Math.exp(-10 * dt)); this.u.uK.value += (k - this.u.uK.value) * (1 - Math.exp(-14 * dt)); this.u.uCol.value.setRGB(1, low ? 0.33 : 0.95, low ? 0.1 : 0.86); this.mesh.position.set(x, y, 1.2); this.mesh.scale.setScalar(low ? 1 + 0.03 * Math.sin(time * 11) : 1); this.mesh.visible = this.u.uA.value > 0.01;
  }
}

/** Jellyfish: bell, frill and arms in one instanced mesh. */
export class Jellies {
  readonly mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a = new Float32Array(24 * 4); private n = 0;
  constructor() {
    const v: number[] = [], k: number[] = [], f: number[] = [], A = 28, B = 11;
    for (let i = 0; i <= B; i++) for (let j = 0; j <= A; j++) { const t = i / B, th = (j / A) * 6.2832, ph = t * 1.75, r = Math.sin(ph) * (1 + 0.05 * Math.cos(th * 8) * t), y = Math.cos(ph) * 0.8; v.push(Math.cos(th) * r, y, Math.sin(th) * r); k.push(0, t, j / A, 0); }
    for (let i = 0; i < B; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j; f.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
    for (let s = 0; s < 16; s++) { const arm = s < 5, L = arm ? 2.1 : 3.3 + (s % 3) * 0.5, th = s * 2.39996, r0 = arm ? 0.2 : 0.88, w = arm ? 0.2 : 0.028, b = v.length / 3; for (let i = 0; i <= 14; i++) { const t = i / 14; for (const sd of [-1, 1]) { const ww = w * (arm ? (1 - t) * (0.7 + 0.5 * Math.sin(t * 22 + s)) + 0.02 : 1 - t * 0.6); v.push(Math.cos(th) * r0 + sd * ww * Math.sin(th + 0.7), -0.12 - t * L, Math.sin(th) * r0 + sd * ww * Math.cos(th)); k.push(arm ? 2 : 1, t, s / 16, sd); } if (i < 14) { const a = b + i * 2; f.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } }
    this.g.setIndex(f); this.g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 4)); this.g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.g, mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 aK, iA; uniform float uTime; varying vec3 vN, vW; varying vec4 vK; varying float vS; void main(){ vec3 p = position; float s = fract(iA.w*7.31), t = uTime*2.6 + s*20., pu = sin(t); vS = s; if(aK.x < .5){ float w = 1. + pu*.13*aK.y; p.xz *= w; p.y *= 1. - pu*.1; p.y -= smoothstep(.75, 1., aK.y)*pu*.1; } else { float q = aK.y; p.x += sin(t - q*5. + aK.z*20.)*.28*q; p.z += cos(t*.8 - q*4. + aK.z*31.)*.22*q; p.xz *= 1. + pu*.1*(1. - q); }
        float tilt = sin(uTime*.6 + s*9.)*.22; p.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt))*p.xy; vN = aK.x < .5 ? normalize(vec3(position.x, position.y*1.4, position.z)) : vec3(0., 0., 1.); vK = aK; vec3 w = p*iA.w + iA.xyz; vW = w; gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.); }`,
      fragmentShader: `${NOISE}${MEDIUM} varying vec3 vN, vW; varying vec4 vK; varying float vS; void main(){ vec3 V = normalize(cameraPosition - vW); float f = pow(1. - abs(dot(normalize(vN), V)), 2.); vec3 warm = mix(vec3(1.,.33,.12), vec3(1.,.55,.2), vS), c; float a; float beat = .75 + .35*sin(uTime*2.6 + vS*20.);
        if(vK.x < .5){ float rad = pow(abs(sin(vK.z*3.14159*16.)), 14.)*smoothstep(.15,.5,vK.y); c = mix(vec3(1.,.8,.66), warm, smoothstep(.2,1.,vK.y))*(.28 + f*1.5) + warm*rad*.5 + warm*smoothstep(.82,.98,vK.y)*1.3*beat; a = .22 + f*.62 + rad*.18 + smoothstep(.82,.98,vK.y)*.4; }
        else if(vK.x < 1.5){ c = warm*(1.5*beat) + .1; a = .75*(1. - vK.y); } else { c = mix(vec3(1.,.72,.55), warm, vK.y)*(.8 + .3*sin(vK.y*40.)); a = .6*(1. - vK.y); }
        c *= .55 + .45*uSun + .5; gl_FragColor = vec4(throughWater(c, vW, 0.), clamp(a, 0., .95)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }
  begin(): void { this.n = 0; }
  add(x: number, y: number, z: number, r: number): void { if (this.n < 24) this.a.set([x, y, z, r], this.n++ * 4); }
  end(): void { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.g.getAttribute('iA').needsUpdate = true; }
}
