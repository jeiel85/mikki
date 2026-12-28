import * as THREE from 'three';
import { MEDIUM, NOISE, mat } from './medium.ts';
import { texture, type CreatureMeta, type Pack } from './pack.ts';

export const SWIM = /* glsl */ `
attribute vec3 aOpen; attribute vec4 aFx;
/** p: rest position (snout +x). Returns the bent, swimming, gaping body. */
vec3 swim(vec3 p, float gape, float phase, float amp, float bend, float wavy, float whale, inout vec3 n){
  float kind = floor(aFx.y*10. + .5), flex = aFx.x*2.55;
  p += aOpen*.6*gape;
  float a = clamp(.5 - p.x, 0., 1.2), k = mix(4.2, 8.4, step(1.5, wavy)), env = .05 + a*a*.95 - .06*a;
  float w = sin(a*k - phase)*env*amp*.13, s = cos(a*k - phase)*env*amp*.13*k;
  if(whale > .5) { p.y += w*1.15; n.x += s*n.y; }
  else { p.z += w; n.x += s*n.z; }
  if(wavy > 1.5) { float e = smoothstep(.04, .3, a); p.y += sin(a*7.2 - phase*.85)*e*.052*(wavy - 1.); n.x += cos(a*7.2 - phase*.85)*e*.37*(wavy - 1.)*n.y; }
  p.z += flex*.016*sin(phase*1.3 + p.x*26. + p.y*9.); p.y += flex*.007*sin(phase*.9 + p.x*18. + p.z*14.);
  p.y += bend*a*a*.6; p.x += abs(bend)*a*a*.1; n.x += bend*a*1.1*n.y;
  return p;
}
`;

export const VERT = /* glsl */ `
${SWIM}
uniform float uSize, uGape, uPhase, uAmp, uBend, uWavy, uWhale, uLen;
varying vec3 vN, vW, vTx, vTy; varying vec2 vUv; varying vec4 vFx;
void main(){
  vec3 n = normal; vec3 p = swim(position*uSize, uGape, uPhase, uAmp, uBend, uWavy, uWhale, n);
  vec4 w = modelMatrix*vec4(p*uLen, 1.); mat3 m = mat3(modelMatrix);
  vN = normalize(m*n); vTx = normalize(m[0]); vTy = normalize(m[1]); vW = w.xyz; vUv = uv; vFx = aFx; vFx.y = floor(aFx.y*10. + .5);
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

export const FRAG = /* glsl */ `
${NOISE}${MEDIUM}
uniform sampler2D uMap, uNor, uGlowMap;
#ifdef CROWD
varying float vGold;
#define uGold vGold
#else
uniform float uGold;
#endif
uniform float uHasGlow, uSilver, uGlow, uEyeLit, uFlash, uBlackEye, uFade, uAlpha, uPulse, uWarn; uniform vec3 uGlowCol, uEyeCol, uEyeLitCol;
varying vec3 vN, vW, vTx, vTy; varying vec2 vUv; varying vec4 vFx;
void main(){
  if(beyond(vW)) discard; vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if(!gl_FrontFacing) N = -N;
  float kind = vFx.y, ao = vFx.w, rough = .4, thin = 0., metal = 0.; vec3 alb, emit = vec3(0.);
  if(kind < .5 || kind > 3.5 && kind < 4.5){
    vec4 t = texture2D(uMap, vUv); if(t.a < .42) discard; alb = t.rgb; vec3 m = texture2D(uNor, vUv).rgb; vec2 d = m.xy*2. - 1.;
    vec3 X = normalize(vTx - N*dot(N, vTx)), Y = normalize(vTy - N*dot(N, vTy)); N = normalize(N*max(.2, 1. - .5*dot(d,d)) + X*d.x*1.05 + Y*d.y*1.05);
    rough = clamp(m.b, .12, .9); thin = kind > 3.5 ? 1. : 0.; float lum = dot(alb, vec3(.3,.6,.1)); metal = uSilver*smoothstep(.12, .6, lum)*(1. - thin);
    if(uHasGlow > .5 && vUv.y > .5) emit += uGlowCol*texture2D(uGlowMap, vec2(vUv.x, vUv.y*2. - 1.)).r*uGlow*(.65 + .35*sin(uTime*3. + vUv.x*22.));
    if(uGold > .5){ alb = mix(vec3(.95,.55,.1), vec3(1.,.86,.42), smoothstep(.05,.6,lum)); metal = .92; rough *= .7; emit += vec3(1.,.55,.12)*.12; }
  } else if(kind < 1.5){
    vec2 q = (vUv - .5)*2.; float r = length(q); float a = atan(q.y, q.x), iris = .55 + .9*vn(vec2(a*9., r*3.))*smoothstep(.95,.6,r); alb = uEyeCol*mix(.95, .42, smoothstep(.62,.86,r))*iris; alb = mix(alb, uEyeCol*1.5, smoothstep(.05,.0,abs(r-.645))*.55); alb = mix(alb, vec3(.006,.008,.012), smoothstep(.62,.58,r)); alb *= smoothstep(1.02,.86,r)*.9 + .1; if(uBlackEye > .5) alb = vec3(.012,.012,.016);
    rough = .1; emit += uEyeLitCol*uEyeLit*(smoothstep(.95,.3,r)*.5 + smoothstep(.8,.66,r)*smoothstep(.5,.62,r)*2.6);
  } else if(kind < 2.5){ alb = mix(vec3(.05,.008,.01), vec3(.62,.23,.2), ao); rough = .3; }
  else if(kind < 3.5){ alb = vec3(.93,.89,.78)*mix(.55,1.,ao); rough = .22; ao = 1.; }
  else { alb = uGlowCol*.4; emit += uGlowCol*(2.2 + sin(uTime*2.6)*.6)*max(uGlow,.35); rough = .3; }
  float air = smoothstep(-.12, .12, vW.y - uSurf - waveY(vW.xz)), cau = sunCaustic(vW);
  vec3 L = uSunDir; float nl = dot(N, L), dif = pow(max(nl*.72 + .28, 0.), 1.35);
  vec3 sun = uSunCol*uSun*(.95 + cau*2.1*smoothstep(-.1,.7,N.y + .25));
  vec3 amb = mix(uFogDown*.5, uFogUp*.95, smoothstep(-1., 1., N.y)); amb = mix(amb, vec3(dot(amb, vec3(.3,.6,.1))), .38)*.72;
  vec3 dl = uLampPos - vW; float ld = length(dl); vec3 Ll = dl/ld; float att = pow(max(1. - ld/uLampRange, 0.), 2.)*2.4; vec3 lamp = uLampCol*att;
  vec3 R = reflect(-V, N); float fr = pow(1. - max(dot(N,V),0.), 4.);
  vec3 body = alb*(sun*dif + amb + lamp*max(dot(N,Ll)*.75+.25,0.))*ao*(1. - metal*.62);
  vec3 tint = mix(vec3(1.), alb*1.35, metal); float ir = dot(N,V)*5. + vUv.x*3.; vec3 film = mix(vec3(1.), .72 + .5*cos(6.283*(vec3(0.,.33,.62) + ir*.42)), metal*.38*(1.-uGold));
  vec3 spec = around(R)*(metal*.85 + .05 + fr*.5*(1.-rough))*tint*film*ao + (uSunCol*uSun*(.5+cau)*ggx(N,V,L,rough*rough+.02) + lamp*ggx(N,V,Ll,rough*rough+.02)*1.6)*tint*(1. + metal*2.);
  vec3 c = body + spec; if(thin > .5) c += alb*sun*pow(max(dot(-V, L)*.5+.5, 0.), 2.)*.9*max(-nl+.3, 0.) + alb*uFogUp*.25;
  c += uFogUp*uRim*2.1*pow(1. - max(dot(N,V),0.), 3.)*(.35 + .65*smoothstep(-.4,.8,N.y))*ao;
  c += emit; c = mix(c, vec3(1.,.93,.8)*1.7, uFlash); c += uWarn*vec3(1.,.09,.03)*(.05 + .5*pow(1. - max(dot(N,V),0.), 2.));
  vec3 airC = alb*(uAirKey*max(dot(N, normalize(vec3(-.25,.22,-.75)))*.6+.4,0.) + uAirAmb*(.6+.4*N.y))*ao + uAirKey*1.1*(ggx(N,V,normalize(vec3(-.2,.35,-.55)),rough*rough+.015)*1.6 + fr*.55) + emit;
  c = mix(throughWater(c, vW, uFade), airC, air); gl_FragColor = vec4(c, uAlpha);
}`;

/** Which skins shine like foil, and what colour their light and eyes have. */
const SKIN: Record<string, { silver: number; eye: number; glow?: number }> = {
  damsel: { silver: 0.25, eye: 0xb59a5a }, scad: { silver: 0.75, eye: 0xd8c270 }, mackerel: { silver: 0.85, eye: 0xd9d0a0 }, rockfish: { silver: 0, eye: 0xd08a3a },
  seabream: { silver: 0.5, eye: 0xd9a05a }, barracuda: { silver: 0.85, eye: 0xd6c06a }, yellowtail: { silver: 0.75, eye: 0xd8c890 }, grouper: { silver: 0, eye: 0xc78a3c }, moray: { silver: 0, eye: 0xe8d8b0 },
  tuna: { silver: 0.8, eye: 0xcfd4c8 }, sailfish: { silver: 0.7, eye: 0xb8c4d8 }, hammerhead: { silver: 0, eye: 0x9a8a5a }, whiteshark: { silver: 0, eye: 0x111111 }, megalodon: { silver: 0, eye: 0x111111 },
  spermwhale: { silver: 0, eye: 0x111111 }, angler: { silver: 0, eye: 0x7a8a90, glow: 0x7fffe0 }, leviathan: { silver: 0.55, eye: 0xe8c04a, glow: 0x5fe8ff }, squid: { silver: 0.1, eye: 0xd8c8a0, glow: 0x6fd8ff },
  anchovy: { silver: 0.95, eye: 0xd8d8c8 }, fusilier: { silver: 0.5, eye: 0xd8c890 }, lantern: { silver: 0.4, eye: 0x9ab0b8, glow: 0x6fffd8 },
};
export const skinOf = (id: string) => SKIN[id];

export class Zoo {
  private packs: Pack; private tex = new Map<string, Promise<[THREE.Texture, THREE.Texture, THREE.Texture | null]>>(); private base: string;
  constructor(pack: Pack, base = 'fish/') { this.packs = pack; this.base = base; }
  meta(id: string): CreatureMeta { return this.packs.get(id)!.meta as unknown as CreatureMeta; }
  geo(id: string): THREE.BufferGeometry { return this.packs.get(id)!.geo; }
  /** Skins are fetched when a size is about to appear and kept. */
  skin(id: string): Promise<[THREE.Texture, THREE.Texture, THREE.Texture | null]> {
    let t = this.tex.get(id);
    if (!t) {
      const g = !!this.meta(id).glow;
      t = Promise.all([texture(`${this.base}${id}.webp`, true), texture(`${this.base}${id}_n.webp`, false), g ? texture(`${this.base}${id}_g.webp`, false) : Promise.resolve(null)]);
      this.tex.set(id, t);
    }
    return t;
  }
}
const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;

export class Creature {
  readonly id: string; readonly root = new THREE.Group(); readonly mesh: THREE.Mesh; readonly u: Record<string, THREE.IUniform>; readonly meta: CreatureMeta;
  ready = false; phase = Math.random() * 6; roll = 0; yaw = 0; ang = 0; bend = 0; private lastAng = 0;
  constructor(zoo: Zoo, id: string) {
    this.id = id; this.meta = zoo.meta(id); const s = SKIN[id], m = this.meta;
    this.u = {
      uMap: { value: blank }, uNor: { value: blank }, uGlowMap: { value: blank }, uHasGlow: { value: 0 }, uSize: { value: m.size }, uGape: { value: 0 }, uPhase: { value: 0 }, uAmp: { value: 1 }, uBend: { value: 0 },
      uWavy: { value: m.bend }, uWhale: { value: id === 'spermwhale' ? 1 : 0 }, uLen: { value: 1 }, uSilver: { value: s.silver }, uGlow: { value: 1.6 }, uEyeLit: { value: 0 }, uEyeLitCol: { value: new THREE.Color(1, 0.62, 0.12) }, uFlash: { value: 0 }, uGold: { value: 0 },
      uBlackEye: { value: m.black }, uFade: { value: 0 }, uAlpha: { value: 1 }, uPulse: { value: 0 }, uWarn: { value: 0 }, uGlowCol: { value: new THREE.Color(s.glow ?? 0x7fffe0) }, uEyeCol: { value: new THREE.Color(s.eye) },
    };
    this.mesh = new THREE.Mesh(zoo.geo(id), mat({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.root.add(this.mesh); this.root.rotation.order = 'ZYX';
    zoo.skin(id).then(([a, b, g]) => { this.u.uMap.value = a; this.u.uNor.value = b; if (g) { this.u.uGlowMap.value = g; this.u.uHasGlow.value = 1; } this.ready = true; this.mesh.visible = true; });
  }
  /** Heading in the picture plane; the body rolls over instead of swimming upside down. */
  pose(x: number, y: number, z: number, ang: number, len: number, speed: number, dt: number, mouthAt = 0): void {
    let turn = ang - this.lastAng; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI;
    this.lastAng = ang; const rate = dt > 0 ? turn / dt : 0;
    const left = Math.cos(ang) < (this.roll > 1.57 ? 0.12 : -0.12), to = left ? Math.PI : 0, ease = 1 - Math.exp(-9 * dt);
    this.roll += (to - this.roll) * ease; const flip = Math.cos(this.roll);
    this.bend += (Math.max(-0.55, Math.min(0.55, -rate * 0.07)) * flip - this.bend) * (1 - Math.exp(-7 * dt));
    this.phase += dt * (2.6 + speed * 1.5) * (len > 4 ? 0.62 : 1);
    this.ang = ang; const o = mouthAt * len, cy = Math.cos(this.yaw), c = Math.cos(ang) * cy, s = Math.sin(ang) * cy;
    this.root.position.set(x - c * o, y - s * o, z + Math.sin(this.yaw) * o);
    this.root.rotation.set(this.roll, this.yaw, ang);
    this.u.uLen.value = len; this.u.uPhase.value = this.phase; this.u.uBend.value = this.bend; this.u.uAmp.value = Math.min(1.7, 0.65 + speed * 0.13);
  }
  /** World position of a point given in the fish's own unit space (nose +x, back +y). */
  at(px: number, py: number, out = new THREE.Vector3()): THREE.Vector3 { this.root.updateMatrixWorld(); return out.set(px, py, 0).multiplyScalar(this.u.uLen.value as number).applyMatrix4(this.root.matrixWorld); }
  dispose(): void { (this.mesh.material as THREE.Material).dispose(); this.root.removeFromParent(); }
}
