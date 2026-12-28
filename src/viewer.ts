import * as THREE from 'three';
import { loadPack } from './view/pack.ts';
import { setDepth, water, MEDIUM, NOISE, mat } from './view/medium.ts';
import { Creature, Zoo } from './view/creature.ts';
import { Post } from './view/post.ts';
/** A bench for looking at creatures: ?ids=a,b&depth=20&gape=.5&cols=3 */
const q = new URLSearchParams(location.search), W = innerWidth, H = innerHeight;
const gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); gl.setSize(W, H); gl.outputColorSpace = THREE.LinearSRGBColorSpace; document.body.append(gl.domElement); document.body.style.margin = '0';
const post = new Post(gl), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36.87, W / H, 0.5, 400); cam.position.z = 24; post.resize(W, H);
const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat({ depthWrite: false, depthTest: false, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `${NOISE}${MEDIUM} varying vec2 v; void main(){ gl_FragColor = vec4(waterAt(v.y*9.), 1.); }` })); back.frustumCulled = false; back.renderOrder = -10; scene.add(back);
const zoo = new Zoo(await loadPack('fish/fish')), ids = (q.get('ids') ?? 'damsel').split(','), cols = +(q.get('cols') ?? 1), rows = Math.ceil(ids.length / cols), hw = (8 * W) / H;
const depth = +(q.get('depth') ?? 20), L = setDepth(depth), gape = +(q.get('gape') ?? 0), t0 = +(q.get('t') ?? 1), ang = +(q.get('ang') ?? 0), yaw = +(q.get('yaw') ?? 0.3);
const all = ids.map((id) => new Creature(zoo, id)); all.forEach((c) => scene.add(c.root));
await Promise.all(ids.map((id) => zoo.skin(id))); await new Promise((r) => setTimeout(r, 50));
const draw = (t: number) => {
  water.uTime.value = post.u.uTime.value = t; water.uLampPos.value.set(0, 1, 5); water.uLampRange.value = 16; post.u.uRays.value = 0.5 * Math.min(1, L.sun); post.u.uRayCol.value.copy(water.uFogUp.value);
  all.forEach((c, i) => { const len = Math.min((2 * hw) / cols * 0.88, 16 / rows * 1.9); c.yaw = yaw; c.phase = t * 5 + i; c.u.uGape.value = gape < 0 ? Math.sin(t * 2) * 0.5 + 0.5 : gape; if (q.get('lit')) c.u.uEyeLit.value = 1; c.pose(-hw + (2 * hw * ((i % cols) + 0.5)) / cols, 8 - 16 * ((Math.floor(i / cols) + 0.5) / rows), 0, ang, len, 1, 0); });
  post.render(scene, cam);
};
(window as unknown as { film: (t: number) => void }).film = draw; draw(t0); document.title = 'ready';
if (q.get('live')) gl.setAnimationLoop((ms) => draw(ms / 1000));
