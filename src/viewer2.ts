import * as THREE from 'three';
import { loadPack } from './view/pack.ts';
import { setDepth, water } from './view/medium.ts';
import { Backdrop, type SKIES } from './view/sea.ts';
import { Props, Scenery, type Piece } from './view/decor.ts';
import { Post } from './view/post.ts';
/** A bench for the sea itself: ?depth=20&surf=0&sky=dusk or ?props=1 */
const q = new URLSearchParams(location.search), W = innerWidth, H = innerHeight, num = (k: string, d: number) => +(q.get(k) ?? d);
const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); gl.setSize(W, H); gl.outputColorSpace = THREE.LinearSRGBColorSpace; document.body.append(gl.domElement); document.body.style.margin = '0';
const post = new Post(gl), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36.87, W / H, 0.5, 600); cam.position.z = 24; post.resize(W, H); post.u.uGrain.value = 0.02;
const sea = new Backdrop(), props = new Props(await loadPack('props')), hx = (8 * W) / H, depth = num('depth', 20), L = setDepth(depth); sea.sky((q.get('sky') ?? 'dusk') as keyof typeof SKIES); scene.add(sea.mesh, props.group);
water.uSurf.value = num('surf', 1e4); water.uTime.value = post.u.uTime.value = num('t', 3); sea.u.uRay.value = 0.45 * Math.min(1, L.sun); sea.u.uWall.value = num('wall', 0.85); post.u.uRays.value = 0.22 * Math.min(1, L.sun); post.u.uRayCol.value.copy(water.uFogUp.value); water.uLampPos.value.set(0, 0, 3); water.uLampRange.value = 14;
let list: Piece[] = [];
if (q.get('props')) { const ks = q.get('props')!.split(','), n = Math.ceil(Math.sqrt(ks.length * 1.5)); list = ks.map((kind, i) => ({ kind, x: -hx + (2 * hx * ((i % n) + 0.5)) / n, y: 8 - (16 * (Math.floor(i / n) + 0.5)) / Math.ceil(ks.length / n), z: 0, s: ((2 * hx) / n) * 0.85, rx: 0.1, ry: num('ry', 0.4), rz: 0, tint: [0.95, 0.42, 0.24], moss: 0.8, fade: 1 })); sea.u.uWall.value = 0; }
else { const s = new Scenery(); const seed = num('seed', 1); let r = seed * 9301; Math.random = () => ((r = (r * 9301 + 49297) % 233280) / 233280); for (let i = 0; i < 900; i++) s.move(0.05, 1, 0, hx, depth, 1); list = s.list; }
props.draw(list); sea.update(cam, hx); post.render(scene, cam); await new Promise((r) => setTimeout(r, 60)); post.render(scene, cam); document.title = 'ready';
