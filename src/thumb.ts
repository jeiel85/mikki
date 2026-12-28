import * as THREE from 'three';
import { loadPack } from './view/pack.ts';
import { setDepth, water } from './view/medium.ts';
import { Creature, Zoo } from './view/creature.ts';
import { Post } from './view/post.ts';
import { SPECIES } from './sim/species.ts';
/** Bakes the fish pictures for the album and the catch list: same skins and light as in the game, on nothing. */
const W = 720, H = 400, canvas = document.createElement('canvas'), gl = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true }); gl.setSize(W, H); gl.outputColorSpace = THREE.LinearSRGBColorSpace;
const post = new Post(gl), cam = new THREE.PerspectiveCamera(20, W / H, 0.5, 200), scene = new THREE.Scene(), zoo = new Zoo(await loadPack('fish/fish')); cam.position.z = 30; post.resize(W, H); Object.assign(post.u.uBloom, { value: 0.12 }); post.u.uVig.value = post.u.uGrain.value = post.u.uWobble.value = 0;
setDepth(12); water.uDensity.value.set(0, 0, 0); water.uFogUp.value.setHex(0x9fc4cf); water.uFogDown.value.setHex(0x35505e); water.uCaustic.value = 0; water.uSun.value = 1.35; water.uRim.value = 0.5; water.uTime.value = 3; water.uLampCol.value.setRGB(0.5, 0.42, 0.34); water.uLampPos.value.set(3, 4, 9); water.uLampRange.value = 24;
const shot = (bg: number) => { scene.background = new THREE.Color(bg); post.render(scene, cam); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; x.drawImage(canvas, 0, 0); return x.getImageData(0, 0, W, H); };
const empty = [shot(0x000000), shot(0xffffff)], out: Record<string, string> = {};
for (const s of SPECIES) {
  const c = new Creature(zoo, s.id); await zoo.skin(s.id); await new Promise((r) => setTimeout(r, 30)); scene.add(c.root); c.yaw = -0.34; c.phase = 1.1; c.u.uGape.value = s.tier > 5 ? 0.34 : 0.06; c.u.uGlow.value = 1.9; if (s.glow) c.u.uEyeLit.value = 0.3; const box = new THREE.Box3(); c.mesh.visible = true;
  const m = zoo.meta(s.id), fit = Math.min(1, 0.52 / (m.yspan * 1.05)); c.pose(0.15, 0, 0, 0, 17 * fit * 0.98, 1, 0); void box; shot(0); await new Promise((r) => setTimeout(r, 30)); const a = shot(0x000000), b = shot(0xffffff), e = empty[1].data[0] - empty[0].data[0], d = new ImageData(W, H);
  for (let i = 0; i < d.data.length; i += 4) { const al = Math.max(0, Math.min(1, 1 - ((b.data[i + 1] - a.data[i + 1]) / e))), k = al > 0.02 ? 1 / al : 0; for (let j = 0; j < 3; j++) d.data[i + j] = Math.min(255, (a.data[i + j] - empty[0].data[j] * (1 - al)) * k); d.data[i + 3] = al * 255; }
  const o = document.createElement('canvas'); o.width = W; o.height = H; o.getContext('2d')!.putImageData(d, 0, 0); out[s.id] = o.toDataURL('image/webp', 0.9); c.dispose();
}
(window as unknown as { thumbs: typeof out }).thumbs = out; document.title = 'ready';
