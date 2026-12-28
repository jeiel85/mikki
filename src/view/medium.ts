import * as THREE from 'three';

/** What every shader knows about the water: one set of uniforms shared by all materials. */
export const water = {
  uTime: { value: 0 },
  uFogUp: { value: new THREE.Color() }, uFogDown: { value: new THREE.Color() },
  uDensity: { value: new THREE.Vector3() }, uFront: { value: 3 },
  uSun: { value: 1 }, uSunDir: { value: new THREE.Vector3(0.38, 1, 0.5).normalize() }, uSunCol: { value: new THREE.Color(1, 0.96, 0.88) },
  uCaustic: { value: 1 }, uRim: { value: 0.5 },
  uLampPos: { value: new THREE.Vector3(0, 0, 1.4) }, uLampCol: { value: new THREE.Color(1, 0.86, 0.66) }, uLampRange: { value: 7 },
  /** Height of the sea surface in view units; far above when deep. */
  uSurf: { value: 1e4 }, uWave: { value: 1 },
  uHeat: { value: 0 },
  uAirKey: { value: new THREE.Color(1.5, 0.92, 0.55) }, uAirAmb: { value: new THREE.Color(0.34, 0.36, 0.5) },
};

/** Look of the water by depth in metres. up/down: colour above and below; sun; caustics; lamp; rim. */
interface Look { d: number; up: number; down: number; den: number; sun: number; cau: number; lamp: number; rim: number; heat: number }
const LOOKS: Look[] = [
  { d: 0, up: 0x5fd0d2, down: 0x0d6f8e, den: 0.026, sun: 1.5, cau: 1.0, lamp: 0.0, rim: 0.35, heat: 0 },
  { d: 25, up: 0x3dbccb, down: 0x0a5a80, den: 0.028, sun: 1.35, cau: 1.0, lamp: 0.0, rim: 0.4, heat: 0 },
  { d: 70, up: 0x2399b6, down: 0x083f68, den: 0.031, sun: 1.05, cau: 0.65, lamp: 0.1, rim: 0.5, heat: 0 },
  { d: 160, up: 0x146e9c, down: 0x05284e, den: 0.034, sun: 0.7, cau: 0.22, lamp: 0.35, rim: 0.7, heat: 0 },
  { d: 320, up: 0x0b4577, down: 0x031733, den: 0.037, sun: 0.36, cau: 0.04, lamp: 0.8, rim: 0.85, heat: 0 },
  { d: 560, up: 0x062648, down: 0x020b1b, den: 0.04, sun: 0.14, cau: 0, lamp: 1.4, rim: 0.95, heat: 0 },
  { d: 900, up: 0x04162c, down: 0x01050d, den: 0.044, sun: 0.05, cau: 0, lamp: 1.9, rim: 1.0, heat: 0.35 },
  { d: 1400, up: 0x071320, down: 0x0a0406, den: 0.046, sun: 0.03, cau: 0, lamp: 2.1, rim: 1.0, heat: 1 },
];
const cA = new THREE.Color(), cB = new THREE.Color();
export function setDepth(m: number, dark = false): Look {
  const d = dark ? 60 + m * 1.6 : m;
  let i = 0;
  while (i < LOOKS.length - 2 && d > LOOKS[i + 1].d) i++;
  const a = LOOKS[i], b = LOOKS[i + 1], t = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d))), f = (p: number, q: number) => p + (q - p) * t;
  water.uFogUp.value.copy(cA.setHex(a.up)).lerp(cB.setHex(b.up), t);
  water.uFogDown.value.copy(cA.setHex(a.down)).lerp(cB.setHex(b.down), t);
  const den = f(a.den, b.den);
  water.uDensity.value.set(den * 1.55, den * 1.02, den * 0.9);
  water.uSun.value = f(a.sun, b.sun); water.uCaustic.value = f(a.cau, b.cau); water.uRim.value = f(a.rim, b.rim); water.uHeat.value = f(a.heat, b.heat);
  const lamp = f(a.lamp, b.lamp);
  water.uLampCol.value.setRGB(1 * lamp, 0.88 * lamp, 0.7 * lamp);
  return { d, up: 0, down: 0, den, sun: water.uSun.value, cau: water.uCaustic.value, lamp, rim: water.uRim.value, heat: water.uHeat.value };
}

export const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
`;

/** Shared by everything that is lit under water. */
export const MEDIUM = /* glsl */ `
uniform vec3 uAirKey, uAirAmb; uniform float uTime, uFront, uSun, uCaustic, uRim, uLampRange, uSurf, uWave, uHeat;
uniform vec3 uFogUp, uFogDown, uDensity, uSunDir, uSunCol, uLampPos, uLampCol;
float waveY(vec2 p){
  float t = uTime; p *= 1.;
  return uWave*(.34*sin(p.x*.42 + t*.9 + p.y*.18) + .2*sin(p.x*.23 - t*.62 + p.y*.5) + .1*sin(p.x*1.15 + t*1.5 - p.y*.7) + .045*sin(p.x*2.6 - t*2.3 + p.y*1.9));
}
/** The surface hides what is on its other side: from below it is a mirror, from above it is bright water. */
bool beyond(vec3 w){ if(uSurf > 99.) return false; float over = w.y - uSurf - waveY(w.xz); if(abs(over) < .02) return false; vec3 p = mix(cameraPosition, w, clamp((cameraPosition.z - uFront)/max(cameraPosition.z - w.z, .01), 0., 1.)); return (p.y - uSurf - waveY(p.xz))*over < 0.; }
vec3 waterAt(float y){ float k = smoothstep(-12., 12., y); return mix(uFogDown, uFogUp, k*k*.55 + k*.45) + vec3(1., .22, .04)*uHeat*.05*smoothstep(-2., -10., y); }
/** Light lost and gained on the way from the front pane of the water to the eye. */
vec3 throughWater(vec3 c, vec3 w, float extra){
  vec3 d = w - cameraPosition; float dist = max(uFront - w.z, 0.)*length(d)/max(-d.z, .01);
  vec3 T = exp(-uDensity*(dist + extra)); return c*T + waterAt(w.y)*(1. - T);
}
/** Dancing net of light. Two slow rotations of folded sines (after Dave Hoskins' tileable caustic). */
float caustic(vec2 uv){
  vec2 p = mod(uv*6.2831, 6.2831) - 250.; vec2 i = p; float c = 1.; const float inten = .0052; float t = uTime*.42 + 23.;
  for(int n=0;n<4;n++){ float q = t*(1. - 3.5/float(n+1)); i = p + vec2(cos(q - i.x) + sin(q + i.y), sin(q - i.y) + cos(q + i.x)); c += 1./length(vec2(p.x/(sin(i.x+q)/inten), p.y/(cos(i.y+q)/inten))); }
  c /= 4.; c = 1.17 - pow(c, 1.4); return pow(abs(c), 8.);
}
float sunCaustic(vec3 w){ if(uCaustic < .02) return 0.; vec2 q = w.xz*.11 + w.y*vec2(.05, .035); return min(caustic(q), 3.)*uCaustic; }
float ggx(vec3 N, vec3 V, vec3 L, float a){
  vec3 H = normalize(L+V); float nh = max(dot(N,H),0.), nl = max(dot(N,L),0.), nv = max(dot(N,V),.05), lh = max(dot(L,H),0.);
  float a2 = a*a, d = nh*nh*(a2-1.)+1., k = a*.5; return min(24., nl*a2/(3.1416*d*d)/(4.*mix(nl,1.,k)*mix(nv,1.,k))*(.04 + .96*pow(1.-lh, 5.)*.35 + .06));
}
/** Surroundings seen in a wet skin: the bright window overhead, the dark below. */
vec3 around(vec3 r){ float k = r.y*.5+.5; return mix(uFogDown*.7, uFogUp*1.15, smoothstep(.1,.85,k)) + uSunCol*uSun*.9*smoothstep(.62,.98,r.y)*vec3(.75,.95,1.); }
`;

/** Plain lit surfaces: rock, coral, wood, bone. */
export const SHADE = /* glsl */ `
vec3 shade(vec3 alb, vec3 N, vec3 w, float rough, float ao, float thin, float extra){
  if(beyond(w)) discard;
  vec3 V = normalize(cameraPosition - w); float cau = sunCaustic(w), nl = dot(N, uSunDir), dif = pow(max(nl*.72 + .28, 0.), 1.35);
  vec3 sun = uSunCol*uSun*(.8 + cau*1.25*smoothstep(-.1, .7, N.y + .25)); vec3 amb = mix(uFogDown*.5, uFogUp*.95, smoothstep(-1., 1., N.y)); amb = mix(amb, vec3(dot(amb, vec3(.3,.6,.1))), .3)*.75;
  vec3 dl = uLampPos - w; float ld = length(dl); vec3 Ll = dl/ld; vec3 lamp = uLampCol*pow(max(1. - ld/uLampRange, 0.), 2.)*2.4;
  vec3 c = alb*(sun*dif + amb + lamp*max(dot(N, Ll)*.8 + .2, 0.))*ao + (uSunCol*uSun*(.5 + cau)*ggx(N, V, uSunDir, rough*rough + .02) + lamp*ggx(N, V, Ll, rough*rough + .02))*ao;
  if(thin > 0.) c += thin*alb*sun*pow(max(dot(-V, uSunDir)*.5 + .5, 0.), 2.)*1.2;
  c += uFogUp*uRim*1.1*pow(1. - max(dot(N, V), 0.), 3.)*(.35 + .65*smoothstep(-.4, .8, N.y))*ao;
  float air = smoothstep(-.12, .12, w.y - uSurf - waveY(w.xz)); vec3 a = alb*(uAirKey*max(dot(N, normalize(vec3(-.25,.22,-.75)))*.6 + .4, 0.) + uAirAmb*(.6 + .4*N.y))*ao;
  return mix(throughWater(c, w, extra), a, air);
}
`;

export const mat = (o: { vertexShader: string; fragmentShader: string; uniforms?: Record<string, THREE.IUniform>; [k: string]: unknown }): THREE.ShaderMaterial => {
  const { uniforms, ...rest } = o;
  return new THREE.ShaderMaterial({ ...rest, uniforms: { ...water, ...(uniforms ?? {}) } } as THREE.ShaderMaterialParameters);
};
