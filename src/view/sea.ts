import * as THREE from 'three';
import { MEDIUM, NOISE, mat, water } from './medium.ts';

export interface Sky { top: number; mid: number; low: number; sun: number; cloudLit: number; cloudDark: number; dir: [number, number, number]; key: [number, number, number]; amb: [number, number, number]; stars: number }
export const SKIES: Record<'dusk' | 'day' | 'night', Sky> = {
  dusk: { top: 0x29506f, mid: 0xc98a6c, low: 0xffb566, sun: 0xffc07a, cloudLit: 0xffa35c, cloudDark: 0x5a5a68, dir: [-0.22, 0.075, -1], key: [1.5, 0.92, 0.55], amb: [0.34, 0.36, 0.5], stars: 0 },
  day: { top: 0x1f6fae, mid: 0x7fbcd8, low: 0xd9eef0, sun: 0xfff2d8, cloudLit: 0xffffff, cloudDark: 0xa9bfca, dir: [-0.3, 0.7, -1], key: [1.45, 1.35, 1.2], amb: [0.45, 0.6, 0.75], stars: 0 },
  night: { top: 0x050d1c, mid: 0x10243c, low: 0x28455c, sun: 0xcfe0ee, cloudLit: 0x35506a, cloudDark: 0x0a1626, dir: [-0.24, 0.3, -1], key: [0.5, 0.62, 0.78], amb: [0.1, 0.15, 0.24], stars: 1 },
};

const FRAG = /* glsl */ `
${NOISE}${MEDIUM}
varying vec2 v; uniform mat4 uCamM; uniform vec2 uTan; uniform vec3 uSkyTop, uSkyMid, uSkyLow, uSkySun, uCloudLit, uCloudDark, uSunSky; uniform float uScroll, uWall, uRay, uStars, uHalfX, uRush;
float ridge(float u, float s){ return vn(vec2(u*3.1, s))*.55 + vn(vec2(u*8.3, s + 3.))*.28 + vn(vec2(u*21., s + 9.))*.12 + vn(vec2(u*60., s))*.05; }
vec3 sky(vec3 r, float detail){
  float h = max(r.y, 0.); vec3 c = mix(uSkyLow, uSkyMid, smoothstep(0., .2, h)); c = mix(c, uSkyTop, smoothstep(.1, .62, h)); float s = max(dot(r, uSunSky), 0.);
  c += uSkySun*(pow(s, 5.)*.22 + pow(s, 48.)*.5 + pow(s, 600.)*1.2 + smoothstep(.9990, .9994, s)*9.);
  if(uStars > 0.){ vec2 g = r.xy/(-r.z)*70.; vec2 id = floor(g); float k = h21(id); c += step(.965, k)*smoothstep(.22, 0., length(fract(g) - .5))*(.5 + .5*sin(uTime*2. + k*90.))*uStars*smoothstep(.1,.35,h); }
  vec2 q = r.xz/(h + .11); q.x += uTime*.006; float n = fbm(q*vec2(.5, 1.5)); float cl = smoothstep(.5, .74, n)*smoothstep(.02, .13, h);
  float und = smoothstep(.36, .72, fbm(q*vec2(.5, 1.5) + vec2(.05, -.22))); c = mix(c, mix(uCloudLit, uCloudDark, und) + uSkySun*pow(s, 9.)*.6, cl*.78);
  if(detail > 0.) for(int i=0;i<3;i++){ float f = float(i), u = r.x/(-r.z) + f*7.3; float hg = (.072 - f*.021)*pow(ridge(u*(1. + f*.35), f*11.), 1.7)*smoothstep(.12, .42, ridge(u*.7, f*5. + 40.)) ;
    vec3 col = mix(uSkyLow*vec3(.62,.6,.66), uCloudDark*.34, .38 + f*.28); c = mix(c, col, smoothstep(hg + .0014, hg, r.y)); }
  return c;
}
vec3 seaN(vec2 p, float d){
  vec2 g = vec2(0.); float t = uTime, lod = 1./(1. + d*.018);
  vec2 q = p + .8*vec2(sin(p.y*.23 + t*.2), cos(p.x*.19 - t*.23));
  g += vec2(.42, .18)*.34*cos(dot(q, vec2(.42, .18)) + t*.9); g += vec2(-.3, .5)*.3*cos(dot(q, vec2(-.3, .5)) - t*.7);
  g += vec2(.9, .7)*.13*cos(dot(q, vec2(.9, .7)) + t*1.5)*lod; g += vec2(-1.3, .6)*.1*cos(dot(q, vec2(-1.3, .6)) + t*1.9)*lod; g += vec2(1.1, -2.1)*.065*cos(dot(q, vec2(1.1, -2.1)) - t*2.4)*lod;
  g += (vec2(vn(q*2.3 + t*.7), vn(q*2.3 + 17. - t*.6)) - .5)*.55*lod; g += (vec2(vn(q*6.1 - t*1.3), vn(q*6.1 + 31. + t*1.1)) - .5)*.4*lod*lod;
  return normalize(vec3(-g.x, 1., -g.y));
}
void main(){
  vec3 ro = cameraPosition, rd = normalize(mat3(uCamM)*vec3(v*uTan, -1.)); vec3 P = ro + rd*((ro.z - uFront)/max(-rd.z, .01)); float dy = P.y - uSurf - waveY(P.xz); vec3 c;
  if(dy > 0.){
    if(rd.y > -.0006) c = sky(rd, 1.);
    else { float t = (uSurf - ro.y)/rd.y; if(t < 0.) t = 1e4; vec3 H = ro + rd*t; vec3 n = seaN(H.xz, t); vec3 r = reflect(rd, n); r.y = abs(r.y) + .004; float f = .03 + .97*pow(1. - max(dot(-rd, n), 0.), 5.);
      vec3 deep = mix(uFogDown*.7, uFogUp*.5, .3 + .5*max(n.z, 0.)); vec3 sk = sky(normalize(r), 0.); sk = min(sk, vec3(3.)); c = mix(deep*(.4 + .6*uSun*.6), sk, clamp(f*1.1 + .06, 0., 1.)); float gl = pow(max(dot(normalize(r), uSunSky), 0.), 260.); c += uSkySun*gl*3.5; c = mix(c, uSkyLow*.92, smoothstep(60., 900., t)*.75); }
  } else {
    vec3 far = ro + rd*(40./max(-rd.z, .01)); c = waterAt(far.y*.62);
    float big = fbm(vec2(far.x*.045 + 3., (far.y - uScroll*.8)*.035 + uTime*.01)); c *= .86 + .3*big;
    float up = uSurf - ro.y;
    if(rd.y > .001 && up < 120.){ float t = up/rd.y; vec3 H = ro + rd*t; vec3 n = seaN(H.xz, t*1.2); vec3 m = -n; float ci = clamp(dot(rd, n), 0., 1.), k = 1. - 1.77*(1. - ci*ci); vec3 s;
      if(k > 0.){ vec3 T = normalize(1.33*rd + (sqrt(k) - 1.33*ci)*n); T.y = abs(T.y); s = min(sky(T, 0.), vec3(4.))*1.15 + uSunCol*uSun*.7*smoothstep(.0, .5, k); s = mix(uFogUp*1.1, s, smoothstep(0., .1, k)); } else s = waterAt(2. + n.x*16.)*1.12 + uFogUp*smoothstep(.62, .9, vn(H.xz*1.1 + n.xz*9.))*.5*uSun;
      c = throughWater(s, H, 0.)*1. + 0.*c; c = mix(c, waterAt(far.y*.62), smoothstep(30., 110., t)); }
    if(uWall > .01) for(int i=0;i<2;i++){ float z = i == 0 ? -46. : -27.; vec3 Q = ro + rd*((ro.z - z)/max(-rd.z, .01)); float wy = Q.y - uScroll, sd = Q.x > 0. ? 1. : 0., hw = uHalfX*(ro.z - z)/24.;
      float e = hw*(.42 + .5*vn(vec2(wy*.045 + sd*31., float(i)*7. + 1.))) + 2.4*fbm(vec2(wy*.21, sd*9. + float(i)*3.)) + .9*vn(vec2(wy*1.1, Q.x*.5)) - (i == 0 ? 3. : 0.); float mk = smoothstep(-.15, .35, abs(Q.x) - e);
      float tex = fbm(vec2(Q.x*.55, wy*.38) + float(i)*13.); vec3 rock = vec3(.16,.15,.14)*(uSunCol*uSun*(.25 + .8*tex) + uFogUp*.5); c = mix(c, throughWater(rock, Q, 0.), mk*uWall); }
    if(uRay > .003){ float a = v.x*uTan.x*3. + (v.y - 1.)*.42 + .05*sin(uTime*.07); float r = vn(vec2(a*7. + uTime*.08, 2.))*vn(vec2(a*19. - uTime*.12, 5.)) + .45*vn(vec2(a*41. + uTime*.18, 8.))*vn(vec2(a*11., 3.)); c += uFogUp*smoothstep(.2, .9, r)*uRay*exp((v.y - 1.)*.85); }
  }
  c = mix(c, c*.55, smoothstep(.3, 0., -dy)*step(dy, 0.)*.6); c += (uSkyLow*.5 + .25)*exp(-abs(dy)*26.)*.55*(uSurf - ro.y < 40. ? 1. : 0.);
  gl_FragColor = vec4(c, 1.);
}`;

export class Backdrop {
  readonly mesh: THREE.Mesh; readonly u;
  constructor() {
    this.u = { uCamM: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2(1, 1) }, uScroll: { value: 0 }, uWall: { value: 0.8 }, uRay: { value: 0.5 }, uHalfX: { value: 4 }, uRush: { value: 0 }, uStars: { value: 0 },
      uSkyTop: { value: new THREE.Color() }, uSkyMid: { value: new THREE.Color() }, uSkyLow: { value: new THREE.Color() }, uSkySun: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uSunSky: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -100; this.sky('dusk');
  }
  sky(id: keyof typeof SKIES): void {
    const s = SKIES[id], u = this.u; u.uSkyTop.value.setHex(s.top); u.uSkyMid.value.setHex(s.mid); u.uSkyLow.value.setHex(s.low); u.uSkySun.value.setHex(s.sun); u.uCloudLit.value.setHex(s.cloudLit); u.uCloudDark.value.setHex(s.cloudDark);
    u.uSunSky.value.set(...s.dir).normalize(); u.uStars.value = s.stars; water.uAirKey.value.setRGB(...s.key); water.uAirAmb.value.setRGB(...s.amb);
  }
  update(cam: THREE.PerspectiveCamera, halfX: number): void {
    cam.updateMatrixWorld(); this.u.uCamM.value.copy(cam.matrixWorld); const t = Math.tan((cam.fov * Math.PI) / 360); this.u.uTan.value.set(t * cam.aspect, t); this.u.uHalfX.value = halfX;
  }
}
