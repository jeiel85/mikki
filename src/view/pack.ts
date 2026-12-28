import * as THREE from 'three';

interface Entry { at: number[]; verts: number; index: number; size: number; [k: string]: unknown }
export interface CreatureMeta { yspan: number; eye: [number, number, number]; black: number; bend: number; glow: number; hook: [number, number]; corner: [number, number]; size: number }
export type Pack = Map<string, { geo: THREE.BufferGeometry; meta: Entry }>;

/** Reads the quantised meshes that tools/blender/build.py writes. Positions come out as -1..1 and need `size`. */
export async function loadPack(url: string): Promise<Pack> {
  const [head, bin] = await Promise.all([
    fetch(`${url}.json`).then((r) => { if (!r.ok) throw new Error(`${url}.json ${r.status}`); return r.json() as Promise<Record<string, Entry>>; }),
    fetch(`${url}.bin`).then((r) => { if (!r.ok) throw new Error(`${url}.bin ${r.status}`); return r.arrayBuffer(); }),
  ]);
  const out: Pack = new Map();
  for (const [name, e] of Object.entries(head)) {
    const g = new THREE.BufferGeometry(), n = e.verts, at = e.at;
    const i16 = (o: number) => new THREE.InterleavedBuffer(new Int16Array(bin, o, n * 4), 4);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(i16(at[0]), 3, 0, true));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(bin, at[1], n * 4), 4), 3, 0, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, at[2], n * 2), 2, true));
    if (at[4] > at[3]) g.setAttribute('aOpen', new THREE.InterleavedBufferAttribute(i16(at[3]), 3, 0, true));
    g.setAttribute('aFx', new THREE.BufferAttribute(new Uint8Array(bin, at[4], n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, at[5], e.index), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8);
    out.set(name, { geo: g, meta: e });
  }
  return out;
}

const loader = new THREE.TextureLoader();
export function texture(url: string, srgb: boolean, repeat = false): Promise<THREE.Texture> {
  return loader.loadAsync(url).then((t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    t.generateMipmaps = true;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}
