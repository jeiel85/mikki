"""blender -b --factory-startup -P tools/blender/build.py -- fish|props [names…]
Builds the meshes in Blender and packs them into public/<set>.bin + .json (quantised, read by src/view/pack.ts)."""
import bpy, bmesh, sys, os, json, math, random
import numpy as np
from mathutils import Vector, noise as mn
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); sys.path.insert(0, os.path.join(HERE, '..', 'art'))
RANGE_P, RANGE_O, FLEX = 1.0, .6, 2.55

def clean():
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

def normals(v, f, key):
    """Smooth normals through Blender, welding vertices that share a position and a key."""
    q = np.round(v * 40000).astype(np.int64); _, inv = np.unique(np.concatenate([q, key[:, None].astype(np.int64)], 1), axis=0, return_inverse=True); inv = inv.ravel()
    w = np.zeros((inv.max()+1, 3)); w[inv] = v; me = bpy.data.meshes.new('n'); fw = inv[f]
    me.from_pydata(w.tolist(), [], [[a for i, a in enumerate(t) if a not in t[:i]] if len(set(t)) < len(t) else t for t in fw.tolist() if len(set(t)) > 2]); me.update()
    n = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('normal', n); bpy.data.meshes.remove(me); return n.reshape(-1, 3)[inv]

def tris(f):
    f = np.asarray(f); return f if f.shape[1] == 3 else np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])

class Pack:
    def __init__(s): s.b = bytearray(); s.h = {}
    def add(s, name, v, n, uv, op, fx, t, **meta):
        a = np.array; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        size = float(np.abs(v).max()) * 1.0001; q = lambda x, r: np.clip(np.round(x / r * 32767), -32767, 32767).astype('<i2')
        z = np.zeros((len(v), 1), '<i2'); assert len(v) < 65536, (name, len(v))
        nn = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
        cols = [np.hstack([q(v, size), z]).tobytes(), np.hstack([np.round(nn*127).astype('i1'), np.zeros((len(v), 1), 'i1')]).tobytes(), np.round(np.clip(uv, 0, 1)*65535).astype('<u2').tobytes(),
                np.hstack([q(op, RANGE_O), z]).tobytes() if op is not None else b'', np.round(np.clip(a([fx[:, 0]/FLEX, fx[:, 1]/10, fx[:, 2], fx[:, 3]]).T, 0, 1)*255).astype('u1').tobytes(), t.astype('<u2').tobytes()]
        e = dict(at=[], verts=len(v), index=int(t.size), size=size, **meta)
        for c in cols: e['at'].append(len(s.b)); s.b += c; s.b += b'\0' * (-len(s.b) % 4)
        s.h[name] = e; print(f'{name:12s} verts {len(v):6d} tris {len(t):6d}')
    def save(s, path):
        os.makedirs(os.path.dirname(path), exist_ok=True); open(path + '.bin', 'wb').write(s.b); json.dump(s.h, open(path + '.json', 'w'), separators=(',', ':')); print('saved', path, len(s.b)//1024, 'KB')

def do_fish(names):
    from fishgeo import Fish, S, NAMES
    p = Pack()
    for n in names or NAMES:
        F = Fish(n); g = F.build(); v, fx = g['v'], g['fx']; d = S[n]
        # Upper and lower jaw keep their own normals along the lips; behind the corner they are one skin.
        sc = getattr(F, 'sc', 0); jaw = np.where((fx[:, 1] == 0) & (fx[:, 2] <= sc), np.sign(g['op'][:, 1] + 1e-9) + 3, 0); key = fx[:, 1]*10 + jaw
        nr = normals(v, g['f'], key); e = d.get('eye'); m = d.get('mouth')
        meta = dict(yspan=F.yspan, eye=[.5 - e[0]*F.L, e[1], e[2]] if e else [.44, 0, .012], black=int(bool(d.get('black') or d.get('hammer'))), bend=d.get('bend', 1), glow=int(bool(d.get('glow'))), hook=[.5 - (sc*.5)*F.L if m else .06, m['y0'] if m else 0], corner=[.5 - sc*F.L if m else .05, m['c'][1] if m else 0])
        p.add(n, v, nr, g['uv'], g['op'], fx, tris(g['f']), **meta)
    p.save(os.path.join(ROOT, 'public', 'fish', 'fish'))

# ---- props ------------------------------------------------------------------------------------------
KIND = dict(rock=0, coral=1, wood=2, metal=3, bone=4, leaf=5, paint=6, feather=7)
class Mesh:
    def __init__(s): s.v=[]; s.f=[]; s.k=[]; s.x=[]; s.t=[]; s.u=[]
    def add(s, v, f, kind, flex=0., t=0., uv=None):
        o = len(s.v); s.v += [tuple(p) for p in v]; s.f += [tuple(i+o for i in q) for q in f]; n = len(v)
        s.k += [KIND[kind]]*n; s.x += list(flex) if np.ndim(flex) else [flex]*n; s.t += list(t) if np.ndim(t) else [t]*n; s.u += [tuple(q) for q in uv] if uv is not None else [(0., 0.)]*n
    def tube(s, pts, rad, kind, n=8, flex=0., t=0., cap=True):
        pts = np.array(pts, float); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; rad = np.broadcast_to(np.asarray(rad, float), len(pts))
        ref = np.array([.31, .2, .93]); b1 = np.cross(d, ref); b1 /= np.linalg.norm(b1, axis=1, keepdims=True); b2 = np.cross(d, b1); a = np.arange(n)/n*2*math.pi
        V = (pts[:, None] + (b1[:, None]*np.cos(a)[None, :, None] + b2[:, None]*np.sin(a)[None, :, None])*rad[:, None, None]).reshape(-1, 3); m = len(pts)
        F = [(i*n+j, i*n+(j+1)%n, (i+1)*n+(j+1)%n, (i+1)*n+j) for i in range(m-1) for j in range(n)]
        rep = lambda q: np.repeat(np.broadcast_to(np.asarray(q, float), m), n) if np.ndim(q) else q; U = np.stack([np.tile(np.arange(n)/n, m), np.repeat(np.linspace(0, 1, m), n)], 1)
        if cap: V = np.vstack([V, pts[:1], pts[-1:]]); F += [(m*n, (j+1)%n, j) for j in range(n)] + [(m*n+1, (m-1)*n+j, (m-1)*n+(j+1)%n) for j in range(n)]; U = np.vstack([U, [[0, 0], [0, 1]]])
        ex = lambda q: np.concatenate([rep(q), [np.asarray(q)[0], np.asarray(q)[-1]]]) if np.ndim(q) and cap else rep(q)
        s.add(V, F, kind, ex(flex), ex(t), U)
    def lathe(s, prof, kind, n=24, axis='y', at=(0, 0, 0), t=0., flex=0.):
        P = np.array(prof, float); a = np.arange(n+1)/n*2*math.pi; V = []; U = []
        for i, (h, r) in enumerate(P):
            for j, q in enumerate(a): p = (r*math.cos(q), h, r*math.sin(q)); V.append((p[0]+at[0], p[1]+at[1], p[2]+at[2])); U.append((j/n, i/(len(P)-1)))
        s.add(V, [(i*(n+1)+j, (i+1)*(n+1)+j, (i+1)*(n+1)+j+1, i*(n+1)+j+1) for i in range(len(P)-1) for j in range(n)], kind, flex, t, U)
    def box(s, c, size, kind, rot=0., t=0., rz=0.):
        x, y, z = np.array(size)/2; V = np.array([(a*x, b*y, e*z) for a in (-1, 1) for b in (-1, 1) for e in (-1, 1)]); co, si = math.cos(rot), math.sin(rot); V = V @ np.array([[co, si, 0], [-si, co, 0], [0, 0, 1]]); co, si = math.cos(rz), math.sin(rz); V = V @ np.array([[co, 0, si], [0, 1, 0], [-si, 0, co]])
        fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; W = []; F = []; U = []
        for q in fs: o = len(W); W += [V[i] + np.array(c) for i in q]; F.append((o, o+1, o+2, o+3)); U += [(0, 0), (1, 0), (1, 1), (0, 1)]
        s.add(W, F, kind, 0., t, U)

def finish(p, name, m, ao=True, weld=True, size=1., center=None, decim=None, reach=.5, sway=1):
    v = np.array(m.v, float); f = m.f
    if center is not None: v = v - np.array(center)
    v = v * size
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], f); me.update()
    if decim:
        ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); mo = ob.modifiers.new('d', 'DECIMATE'); mo.ratio = decim; me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); me = me2; me.update()
        v = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); k = np.full(len(v), m.k[0]); x = np.zeros(len(v)); t = np.zeros(len(v)); u = np.zeros((len(v), 2))
    else: k, x, t, u = np.array(m.k), np.array(m.x), np.array(m.t), np.array(m.u)
    me.calc_loop_triangles(); T = np.zeros(len(me.loop_triangles)*3, int); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    n = normals(v, T, k if weld else np.arange(len(v)))
    A = np.ones(len(v))
    if ao:
        tree = BVHTree.FromPolygons(v.tolist(), T.tolist()); rng = random.Random(3); dirs = []
        while len(dirs) < 14:
            d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
            if .1 < d.length < 1: dirs.append(d.normalized())
        R = float(np.abs(v).max())*reach
        for i in range(len(v)):
            N = Vector(n[i]); o = Vector(v[i]) + N*R*.02; h = 0; c = 0
            for d in dirs:
                w = d.dot(N)
                if w < 0: d = -d; w = -w
                hit = tree.ray_cast(o, d, R); c += w
                if hit[0] is not None: h += w*(1 - hit[3]/R)
            A[i] = max(.08, 1 - 1.15*h/c)
    p.add(name, v, n, u, None, np.stack([x, k, np.clip(t, 0, 1), A], 1), T); bpy.data.meshes.remove(me)

def fbm(p, s, o=5, h=.9): return mn.fractal(Vector(p)*s, h, 2.1, o)
def rock(p, name, seed, scale=(1, 1, 1), rough=.36, ridge=.2, sub=5, dec=.32, layers=0.):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); m = Mesh(); off = Vector((seed*7.3, seed*3.1, seed*1.7)); V = []
    for q in bm.verts:
        d = q.co.normalized(); w = Vector((d.x*scale[0], d.y*scale[1], d.z*scale[2])); a = w + off
        cell = mn.voronoi(a*1.35)[0]; c2 = mn.voronoi(a*3.6)[0]
        r = 1 + rough*fbm(a, 1.0) - ridge*(1 - min(1, (cell[1]-cell[0])*3.2)) + .05*(c2[1]-c2[0]) + .035*fbm(a, 6., 4)
        if layers: r += layers*math.sin(w.y*17 + 2.2*fbm(a, 1.6))*.5
        V.append((w.x*r, w.y*r, w.z*r))
    bm.verts.ensure_lookup_table(); F = [[v.index for v in f.verts] for f in bm.faces]; bm.free(); m.add(V, F, 'rock'); mx = max(abs(c) for q in V for c in q); finish(p, name, m, size=1/mx, decim=dec, reach=.6)

def do_props(names):
    p = Pack(); rnd = random.Random(11); want = lambda n: not names or n in names
    if want('rock'): rock(p, 'rock_a', 1, (1, .8, .9)); rock(p, 'rock_b', 2, (.75, 1.25, .8), layers=.05); rock(p, 'rock_c', 3, (1.3, .55, .9), rough=.42); rock(p, 'rock_d', 5, (.55, 1.6, .6), ridge=.28, layers=.07)
    # Staghorn coral
    m = Mesh()
    def grow(o, d, L, r, dep, t0):
        pts = [o]; dd = Vector(d)
        for i in range(5): dd = (dd + Vector((rnd.uniform(-.2, .2), rnd.uniform(-.02, .2), rnd.uniform(-.2, .2)))).normalized(); pts.append(pts[-1] + dd*L/5)
        m.tube([tuple(q) for q in pts], np.linspace(r, r*.72, 6), 'coral', n=7, t=np.linspace(t0, t0 + .25, 6))
        if dep:
            for _ in range(rnd.choice((2, 3, 3))):
                q = pts[rnd.randint(2, 5)]; a = rnd.uniform(0, 6.28); nd = (dd*.75 + Vector((math.cos(a), rnd.uniform(.1, .5), math.sin(a)))*.75).normalized(); grow(q, nd, L*.74, r*.76, dep-1, t0 + .25)
    for i in range(6): a = i*1.047; grow(Vector((0, 0, 0)), Vector((math.cos(a)*.6, 1, math.sin(a)*.6)).normalized(), .34, .042, 3, 0)
    finish(p, 'coral_stag', m, center=(0, 0, 0), size=.85)
    # Table coral: stacked ruffled plates
    m = Mesh()
    for (cx, cy, cz, R) in ((0, .52, 0, .62), (-.3, .3, .16, .42), (.34, .2, -.1, .36)):
        n, k = 40, 9; V = [(cx, cy - .05, cz)]; t = [0]
        for i in range(1, k):
            for j in range(n): a = j/n*6.283; r = R*i/(k-1)*(1 + .1*math.sin(a*5 + cx*9) + .05*math.sin(a*13)); V.append((cx + r*math.cos(a), cy + .05*(i/(k-1))**2 + .022*math.sin(a*9 + i), cz + r*math.sin(a))); t.append(i/(k-1))
        F = [(0, 1+(j+1)%n, 1+j) for j in range(n)] + [(1+(i-1)*n+j, 1+(i-1)*n+(j+1)%n, 1+i*n+(j+1)%n, 1+i*n+j) for i in range(1, k-1) for j in range(n)]
        o = len(V); V2 = [(x, y - .035 - .03*(1-q), z) for (x, y, z), q in zip(V, t)]; F2 = [tuple(reversed([i for i in f])) for f in F]
        rim = [(1+(k-2)*n+j, 1+(k-2)*n+(j+1)%n, o+1+(k-2)*n+(j+1)%n, o+1+(k-2)*n+j) for j in range(n)]
        m.add(V + V2, F + [tuple(i+o for i in f) for f in F2] + rim, 'coral', 0., t + [q*.6 for q in t]); m.tube([(cx*.5, 0, cz*.5), (cx*.8, cy*.6, cz*.8), (cx, cy-.03, cz)], [.09, .06, .13], 'coral', n=9)
    finish(p, 'coral_table', m)
    # Brain coral
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1); m = Mesh(); V = []; t = []
    for q in bm.verts: d = q.co.normalized(); g = math.sin(9*fbm(d, 1.4, 3) + d.x*13); V.append(tuple(d*(1 + .055*g + .08*fbm(d, 1.2)) * (1 if d.y > 0 else .7))); t.append(.5 + .5*g)
    F = [[v.index for v in f.verts] for f in bm.faces if f.calc_center_median().y > -.35]; bm.free(); m.add(V, F, 'coral', 0., t); finish(p, 'coral_brain', m, size=.62, ao=False)
    # Tube sponges
    m = Mesh()
    for i in range(9):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(.02, .26); h = rnd.uniform(.35, .95); R = rnd.uniform(.05, .085); x, z = r*math.cos(a), r*math.sin(a); lean = (x*.7, z*.7)
        prof = [(0, .7), (.3, .9), (.8, 1.08), (.97, 1.12), (1., .98), (.96, .72), (.75, .6)]; pts = [(x + lean[0]*q, h*q, z + lean[1]*q) for q, _ in prof]; m.tube(pts, [R*w for _, w in prof], 'coral', n=11, t=[q for q, _ in prof], cap=False)
    finish(p, 'coral_tube', m)
    # Sea fan: a flat net of branches
    m = Mesh()
    def fan(o, ang, L, r, dep):
        q = [o]; a = ang
        for i in range(4): a += rnd.uniform(-.16, .16); q.append((q[-1][0] + math.sin(a)*L/4, q[-1][1] + math.cos(a)*L/4, q[-1][2] + rnd.uniform(-.006, .006)))
        h = np.array([c[1] for c in q]); m.tube(q, np.linspace(r, r*.75, 5), 'coral', n=5, flex=h*.35, t=np.clip(h, 0, 1), cap=False)
        if dep:
            for sg in (-1, 1): fan(q[-1], a + sg*rnd.uniform(.22, .5), L*.82, r*.72, dep-1)
            if dep > 1 and rnd.random() < .6: fan(q[2], a + rnd.choice((-1, 1))*rnd.uniform(.5, .8), L*.62, r*.6, dep-2)
    fan((0, 0, 0), 0, .24, .022, 6); finish(p, 'coral_fan', m, ao=False)
    # Anemone
    m = Mesh()
    for i in range(70):
        a = i*2.39996; r = .24*math.sqrt(i/70); L = .34 + rnd.uniform(-.06, .08); t = np.linspace(0, 1, 7); o = 1.0 + r*1.4
        m.tube([(math.cos(a)*(r + q**1.3*r*o), .12 + math.sin(math.pi*.5*q)*L, math.sin(a)*(r + q**1.3*r*o)) for q in t], .017*(1.15 - .35*t) + .006*np.exp(-((t-1)/.12)**2), 'coral', n=6, flex=t*.5, t=t)
    m.lathe([(0, .26), (.08, .22), (.14, .24)], 'coral', n=20); finish(p, 'anemone', m, ao=False)
    # Kelp: one stem with floats and ruffled blades
    m = Mesh(); H = 3.
    t = np.linspace(0, 1, 26); m.tube([(.05*math.sin(q*7), q*H, .04*math.cos(q*5)) for q in t], .012, 'leaf', n=5, flex=t*1.9, t=t)
    for i in range(30):
        q = .05 + i/31; a = i*2.4; L = .62*(1 - .35*q)*rnd.uniform(.8, 1.15); W = .06; ks = np.linspace(0, 1, 9); o = (.05*math.sin(q*7), q*H, .04*math.cos(q*5)); V = []; fl = []; tt = []; U = []
        for w in ks:
            ex, ez = math.cos(a), math.sin(a); r = w*L; y = o[1] + .34*L*math.sin(w*2.6) - .16*w*w*L; hw = W*math.sin(math.pi*min(1, .08 + w*.92))**.6
            for sd in (-1, 0, 1): rf = .018*math.sin(w*21 + sd*2)*abs(sd); V.append((o[0] + ex*r - ez*hw*sd, y + rf, o[2] + ez*r + ex*hw*sd)); fl.append(q*1.9 + w*.6); tt.append(w); U.append((sd*.5+.5, w))
        m.add(V, [(j*3+c, j*3+c+1, j*3+c+4, j*3+c+3) for j in range(8) for c in (0, 1)], 'leaf', fl, tt, U)
    finish(p, 'kelp', m, ao=False, size=1/H)
    # Wreck: the bow of a wooden ship, ribs bare where planks are gone
    m = Mesh(); rr = random.Random(5)
    def hull(u, a):  # u along (0 stern cut … 1 bow), a 0 keel … 1 rail
        w = .42*(1 - u**2.6)**.8*math.sin(math.pi*.5*min(1, a*1.35 + .05))**.7; y = -.02 + a**1.25*(.62 + .2*u*u); x = -.95 + u*1.9 + (.12*a if u > .8 else 0)*((u-.8)/.2); return x, y, w
    NU, NA = 34, 12
    for sd in (-1, 1):
        for i in range(NU):
            for j in range(NA):
                gone = mn.noise(Vector((i*.22, j*.4, sd*3))) + .35*(j/NA) - .45*(i/NU) + (.25 if sd > 0 else -.1) > .22
                if gone and i > 0: continue
                u0, u1, a0, a1 = i/NU, (i+1)/NU, j/NA + .006, (j+1)/NA - .006; q = [hull(u0, a0), hull(u1, a0), hull(u1, a1), hull(u0, a1)]; warp = rr.uniform(-.006, .012)
                out = [(x, y, sd*(w + warp)) for x, y, w in q]; inn = [(x, y, sd*max(0, w - .016 + warp)) for x, y, w in q]; V = out + inn; c = rr.random()
                F = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (3, 2, 6, 7), (1, 5, 6, 2), (0, 3, 7, 4)]
                if sd > 0: pass
                else: F = [tuple(reversed(f)) for f in F]
                W, G, UU = [], [], []
                for f in F: o = len(W); W += [V[k] for k in f]; G.append((o, o+1, o+2, o+3)); UU += [(u0*6 % 1, c), (u0*6 % 1 + .15, c), (u0*6 % 1 + .15, min(1, c+.08)), (u0*6 % 1, min(1, c+.08))]
                m.add(W, G, 'wood', 0., c, UU)
        for i in range(0, NU, 2):
            top = 1.06 if rr.random() > .3 else rr.uniform(.55, .95); m.tube([(lambda h: (h[0], h[1], sd*max(0, h[2] - .02)))(hull(i/NU, a)) for a in np.linspace(.02, top if top < 1 else 1, 9)], .017, 'wood', n=5, t=.3)
    m.tube([(-1, -.03, 0), (0, -.045, 0), (.8, -.03, 0), (.97, .15, 0), (1.05, .5, 0), (1.12, .84, 0)], [.03, .03, .032, .034, .032, .026], 'wood', n=6, t=.2)
    m.tube([(1.02, .72, 0), (1.35, .9, 0), (1.6, 1.02, 0)], [.028, .022, .012], 'wood', n=7, t=.25)
    m.tube([(-.1, .1, .05), (-.02, .8, .1), (.16, 1.5, .2)], [.045, .038, .03], 'wood', n=9, t=.25); m.tube([(-.35, 1.12, -.25), (.1, 1.2, .14), (.5, 1.24, .5)], [.014, .02, .012], 'wood', n=6, t=.25)
    for i in range(7): u = .1 + i*.12; h = hull(u, .93); m.box((h[0], h[1], 0), (.05, .035, h[2]*1.95), 'wood', t=rr.random())
    for i in range(9): m.tube([(.1 + i*.012, 1.38 - i*.02, .19), (.1 - .1*i + .35, .9, .3 + i*.02), (-.3 + i*.13, .66, .36)], .0035, 'wood', n=4, t=.1, cap=False)
    finish(p, 'wreck', m, size=1/1.62, reach=.35)
    # Whale fall
    m = Mesh()
    for i in range(24): x = .8 - i*.075; r = .036*(1 - abs(i-9)/22); y = .33 - .012*abs(i-8)**1.15; m.lathe([(-.022, r*.7), (-.018, r), (.018, r), (.022, r*.7)], 'bone', n=10, at=(0, 0, 0)); k = len(m.v) - 44; m.v[k:] = [(x + yy, y + xx, z) for xx, yy, z in m.v[k:]]; m.tube([(x, y, 0), (x - .02, y + r*2.6, 0)], [r*.5, r*.16], 'bone', n=5)
    for i in range(11):
        x = .62 - i*.075; R = .3*math.sin(math.pi*(.25 + i/16)); gone = {(3, 1), (7, -1), (8, -1)}
        for sd in (-1, 1): a1 = 2.5 if (i, sd) not in gone else 1.2; q = np.linspace(.1, a1, 11); m.tube([(x - .05*math.sin(a) - .02*a, .33 + .03*math.cos(a) - R*1.05*(1-math.cos(a))*.55, sd*R*math.sin(a)*.8) for a in q], .0125*np.sin(np.linspace(.6, 2.7, 11))**.6 + .002, 'bone', n=6)
    for sd in (-1, 1): q = np.linspace(0, 1, 12); m.tube([(.82 + a*.62, .16 - .1*a + .06*math.sin(a*3), sd*(.13*math.sin(math.pi*(.35 + a*.62)))) for a in q], .024*(1 - q*.6), 'bone', n=7)
    m.tube([(.78, .34, 0), (.95, .36, 0), (1.15, .25, 0), (1.45, .12, 0)], [.1, .1, .055, .018], 'bone', n=12); finish(p, 'bones', m, size=1/1.5, reach=.3)
    # Vent chimneys
    m = Mesh()
    for (cx, cz, H, R) in ((0, 0, 1., .15), (.27, .1, .62, .11), (-.24, .05, .74, .1), (.1, -.22, .46, .1)):
        n, k = 22, 30; V = []; t = []
        for i in range(k):
            w = i/(k-1); r = R*(1.35 - .85*w + .25*math.exp(-w*9))
            for j in range(n): a = j/n*6.283; d = Vector((math.cos(a), w*5*H, math.sin(a))); q = r*(1 + .5*fbm(d + Vector((cx*9, 0, cz*9)), 1.6) + .18*math.sin(w*30 + a)); V.append((cx + math.cos(a)*q + .04*math.sin(w*4 + cx*7), w*H, cz + math.sin(a)*q)); t.append(w)
        m.add(V, [(i*n+j, (i+1)*n+j, (i+1)*n+(j+1)%n, i*n+(j+1)%n) for i in range(k-1) for j in range(n)], 'rock', 0., t)
    finish(p, 'vent', m)
    # The lure: a lead-headed jig with a real hook, ring and skirt
    m = Mesh(); prof = [(-.36, .002), (-.34, .05), (-.24, .098), (-.1, .125), (.08, .118), (.24, .08), (.34, .04), (.38, .012)]; m.lathe(prof, 'paint', n=28); m.v = [(x, y, z*.78) for x, y, z in m.v]; m.t = [(y + .36)/.74 for _, y, _ in m.v]
    for sg in (-1, 1): V0 = len(m.v); m.lathe([(0, .034), (.012, .03), (.018, .014), (.019, 0.001)], 'metal', n=14); m.v[V0:] = [(x + .012, z + -.2, sg*(.074 + y)) for x, y, z in m.v[V0:]]
    a = np.linspace(-math.pi*.5, math.pi*1.45, 18); m.tube([(math.cos(q)*.045, .43 + math.sin(q)*.045, 0) for q in a], .009, 'metal', n=7)
    sh = [(0, -.34, 0), (0, -.6, 0), (0, -.86, 0)] + [(.17 - .17*math.cos(q), -.86 - .17*math.sin(q), 0) for q in np.linspace(.25, math.pi, 12)] + [(.345, -.72, 0), (.352, -.62, 0)]
    m.tube(sh, [.017]*13 + [.0165, .012, .0015][:len(sh)-13] if len(sh) == 16 else np.concatenate([np.full(len(sh)-3, .017), [.0165, .012, .0015]]), 'metal', n=9); m.tube([(.347, -.7, 0), (.325, -.745, 0), (.3, -.775, 0)], [.011, .008, .001], 'metal', n=6)
    for i in range(46): a = i*2.39996; r = .045 + .035*rnd.random(); L = rnd.uniform(.42, .72); t = np.linspace(0, 1, 7); m.tube([(math.cos(a)*(r + .1*math.sin(q*2.4)), -.3 - q*L, math.sin(a)*(r + .1*math.sin(q*2.4))*.85) for q in t], .0085*(1 - t*.75), 'feather', n=4, flex=t*1.2, t=t)
    finish(p, 'lure', m, size=1/1.1, reach=.25)
    # Boat with a lone angler, seen against the sun
    m = Mesh(); NU, NA = 28, 8
    def bh(u, a): b = math.sin(math.pi*min(1, .12 + u*.88))**.55 if u < .8 else (math.sin(math.pi*(.12 + .8*.88))**.55)*max(0, 1 - ((u-.8)/.2)**2)**.6; return (-1 + 2*u + .12*a*max(0, u-.6)/.4, -.16 + a*(.3 + .16*max(0, u-.45)**1.4*2.6), .33*b*(.35 + .65*a**.6))
    for sd in (-1, 1):
        V = [(lambda h: (h[0], h[1], sd*h[2]))(bh(i/NU, j/NA)) for i in range(NU+1) for j in range(NA+1)]; F = [(i*(NA+1)+j, (i+1)*(NA+1)+j, (i+1)*(NA+1)+j+1, i*(NA+1)+j+1) for i in range(NU) for j in range(NA)]; m.add(V, F if sd > 0 else [tuple(reversed(f)) for f in F], 'wood', 0., .4); m.tube([(lambda h: (h[0], h[1]+.01, sd*h[2]))(bh(i/20, 1)) for i in range(21)], .018, 'wood', n=6, t=.7)
    m.add([(-1, .06, -.24), (.75, .1, -.24), (.75, .1, .24), (-1, .06, .24)], [(0, 3, 2, 1)], 'wood', 0., .3); m.box((-.62, .34, 0), (.42, .4, .34), 'wood', t=.55); m.box((-.6, .57, 0), (.56, .04, .44), 'wood', t=.25); m.tube([(-.72, .58, 0), (-.72, 1.1, 0)], [.014, .008], 'wood', n=6, t=.3); m.tube([(-.72, 1.02, 0), (-.3, .62, 0)], .003, 'wood', n=4)
    m.tube([(.42, .1, .07), (.44, .24, .07), (.36, .36, .04), (.36, .5, 0), (.37, .62, 0)], [.045, .05, .07, .085, .06], 'wood', n=9, t=.05); m.tube([(.42, .1, -.07), (.45, .24, -.07), (.36, .36, -.04)], [.045, .05, .06], 'wood', n=8, t=.05); m.lathe([(0, .001), (.03, .045), (.08, .05), (.12, .03), (.135, .001)], 'wood', n=12, at=(.385, .63, 0), t=.05); m.lathe([(0, .11), (.012, .1), (.05, .035), (.055, .001)], 'wood', n=16, at=(.385, .72, 0), t=.1)
    m.tube([(.37, .55, .07), (.5, .44, .06), (.6, .5, .02)], [.034, .028, .022], 'wood', n=7, t=.05); m.tube([(.37, .55, -.07), (.48, .42, -.05), (.56, .46, 0)], [.034, .028, .022], 'wood', n=7, t=.05); q = np.linspace(0, 1, 14); m.tube([(.52 + a*1.05, .44 + a*.72 - .16*a**3.2, 0) for a in q], .011*(1 - q*.86), 'wood', n=5, t=.05)
    finish(p, 'boat', m, size=1/1.6, ao=False)
    # Chest
    m = Mesh(); m.box((0, .2, 0), (.9, .4, .56), 'wood', t=.5)
    n = 12; V = [(x, .4 + .26*math.sin(math.pi*j/n), -.28*math.cos(math.pi*j/n)) for x in (-.45, .45) for j in range(n+1)]; m.add(V, [(j, j+1, n+1+j+1, n+1+j) for j in range(n)], 'wood', 0., .6); m.add(V, [tuple(range(n, -1, -1)), tuple(range(n+1, 2*n+2))], 'wood', 0., .4)
    for x in (-.46, -.16, .16, .46): m.box((x, .2, 0), (.07, .42, .59), 'metal', t=.4); V = [(x + d, .4 + .275*math.sin(math.pi*j/n), -.295*math.cos(math.pi*j/n)) for d in (-.035, .035) for j in range(n+1)]; m.add(V, [(j, j+1, n+1+j+1, n+1+j) for j in range(n)], 'metal', 0., .4)
    m.box((0, .41, .29), (.16, .2, .05), 'metal', t=.9); finish(p, 'chest', m, center=(0, .3, 0), size=1/.62, weld=False)
    p.save(os.path.join(ROOT, 'public', 'props'))

args = sys.argv[sys.argv.index('--')+1:]; clean(); (do_fish if args[0] == 'fish' else do_props)(args[1:])
