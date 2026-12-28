"""Paints the skin of every creature: albedo (with fin alpha), a packed map (normal x, normal y, roughness) and glow."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, os.path.dirname(__file__))
from fishgeo import Fish, S, NAMES, curve, smooth

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'fish')
def noise(shape, scales, seed, amp=None):
    r = np.random.default_rng(seed); out = np.zeros(shape, np.float32); tot = 0
    for i, sc in enumerate(scales):
        sy, sx = (sc, sc) if np.isscalar(sc) else sc; a = (amp[i] if amp else .55 ** i)
        n = r.random((max(2, int(shape[0]/sy)+3), max(2, int(shape[1]/sx)+3))).astype(np.float32)
        z = nd.zoom(n, (shape[0]/(n.shape[0]-2), shape[1]/(n.shape[1]-2)), order=3)[:shape[0], :shape[1]]
        out += a * (z - .5) * 2; tot += a
    return out / tot
def ramp(stops, q):
    q = np.clip(q, 0, 1); p = np.array([s[0] for s in stops]); c = np.array([s[1:] for s in stops], float)
    return np.stack([np.interp(q, p, c[:, i]) for i in range(3)], -1)
def hexc(h): return tuple(int(h[i:i+2], 16)/255 for i in (0, 2, 4))
def mix(a, b, w): w = np.asarray(w)[..., None]; return a*(1-w) + np.asarray(b)*w

# belly .. back, fin (root, tip), roughness, scale depth
C = {
 'damsel': ([(0,'d9c79a'),(.3,'b99a5c'),(.6,'7d5f33'),(.85,'3f3524'),(1,'26241f')], ('5b4a2c','15171b'), .36, 1.),
 'scad': ([(0,'f2f1ea'),(.38,'dfe3dd'),(.55,'b9c6b4'),(.72,'5f8a80'),(1,'1f4148')], ('c9b765','d9b93c'), .24, .55),
 'mackerel': ([(0,'f4f3ee'),(.4,'e2e6e4'),(.54,'aebfb7'),(.62,'4f8d86'),(1,'0f3d49')], ('8a978f','55666a'), .2, .3),
 'rockfish': ([(0,'e6cdb2'),(.25,'c98d68'),(.5,'9c4a30'),(.8,'6d2a1e'),(1,'431a16')], ('a4553a','5a221a'), .5, .9),
 'seabream': ([(0,'f3e6e0'),(.3,'ecc3bb'),(.55,'dc7f76'),(.8,'b8403f'),(1,'7c2129')], ('d97b70','b2383a'), .27, 1.),
 'barracuda': ([(0,'f3f2ec'),(.4,'dfe3e0'),(.6,'a9b8b8'),(.8,'5a7078'),(1,'26363e')], ('5d6b6c','20282c'), .22, .6),
 'yellowtail': ([(0,'f5f4ee'),(.45,'e4e8e6'),(.53,'d9d9a8'),(.6,'c9b24a'),(.67,'5f8c8b'),(1,'15404f')], ('c9a93c','caa22c'), .2, .25),
 'grouper': ([(0,'cdb48c'),(.3,'a3825a'),(.6,'745338'),(.85,'4c3425'),(1,'30211a')], ('6a4c34','33231b'), .46, .7),
 'moray': ([(0,'d8b868'),(.4,'c79a45'),(.7,'a87431'),(1,'6d4a22')], ('9a6c30','5a3d1c'), .4, 0),
 'tuna': ([(0,'eceeee'),(.36,'d5dbde'),(.52,'a3b1ba'),(.62,'42607a'),(.72,'15304c'),(1,'081626')], ('1c2c3a','0d1720'), .18, .22),
 'sailfish': ([(0,'f0f0ec'),(.4,'dcdfe0'),(.55,'a9b7c4'),(.65,'3b5f96'),(1,'0c1e4a')], ('1c3a7c','0b1838'), .2, .3),
 'hammerhead': ([(0,'f0ebe0'),(.34,'e2d9ca'),(.5,'a89d8c'),(.68,'776e60'),(1,'4b463e')], ('6d655a','3a3732'), .5, 0),
 'whiteshark': ([(0,'f3f0ea'),(.36,'ebe7e0'),(.44,'a7a9a8'),(.6,'717a80'),(1,'3d464d')], ('5c666d','333b42'), .48, 0),
 'megalodon': ([(0,'ddd2c1'),(.32,'c9baa5'),(.46,'857b70'),(.65,'54504d'),(1,'2a2a2c')], ('46433f','232325'), .55, 0),
 'spermwhale': ([(0,'5c5b5a'),(.3,'4d4d4f'),(.6,'3d3f43'),(1,'2b2d32')], ('3b3d41','26282c'), .42, 0),
 'angler': ([(0,'5d4436'),(.35,'3e2c26'),(.7,'261c1b'),(1,'161214')], ('3a2620','6b4a3c'), .5, 0),
 'leviathan': ([(0,'c7d2d2'),(.35,'9db4b8'),(.6,'4d7480'),(.82,'173a48'),(1,'0a1c26')], ('b3202a','f0593a'), .2, .8),
 'squid': ([(0,'e6b9a4'),(.4,'c4614e'),(.75,'96302c'),(1,'5e1a1f')], ('b14c40','7c2628'), .3, 0),
 'anchovy': ([(0,'f4f5f4'),(.5,'dfe7ea'),(.64,'8fb4c4'),(1,'2f6274')], ('b8c4c6','8b9a9c'), .18, .4),
 'fusilier': ([(0,'e9f3f6'),(.45,'8fd0e4'),(.62,'2b93c4'),(.7,'f1c531'),(1,'e6a91c')], ('f0c231','e39b1c'), .25, .6),
 'lantern': ([(0,'5a6470'),(.5,'39434f'),(1,'1a2028')], ('4d5762','303a44'), .24, .6),
}

def scales(a, b):
    """Overlapping scales on a lattice; a runs to the tail. Returns height and distance to the free edge."""
    best = np.full(a.shape, -1e9); edge = np.zeros(a.shape); cid = np.zeros(a.shape)
    jb = np.floor(b*2)
    for dj in (-1, 0, 1, 2):
        j = jb + dj; off = np.mod(j, 2) * .5; i0 = np.floor(a - off)
        for di in (-1, 0):
            i = i0 + di; cx, cy = i + off + .28, j*.5; d = np.hypot((a - cx) / .82, (b - cy) / .62); ok = d < 1
            pr = np.where(ok, -cx, -1e9); t = pr > best; best = np.where(t, pr, best); edge = np.where(t, 1 - d, edge); cid = np.where(t, np.mod(i*12.9898 + j*78.233, 6.283), cid)
    return edge, np.mod(np.sin(cid) * 43758.5453, 1)

def paint(name):
    d = S[name]; F = Fish(name); N = 256 if d.get('small') else 1024; H = N // 2
    stops, fincol, rough0, sd = C[name]; stops = [(q,) + hexc(c) for q, c in stops]; f0, f1 = map(lambda c: np.array(hexc(c)), fincol)
    X = (np.arange(N) + .5) / N - .5; Y = (.5 - (np.arange(H) + .5) / H) * F.yspan; x, y = np.meshgrid(X, Y)
    seed = NAMES.index(name) * 31 + 5
    if d.get('squid'):
        s = np.clip((-.04 - x) / .46, -1.4, 1); half = curve([(-1.4, .05), (0, .06), (.3, .07), (.6, .058), (.85, .03), (1, .012)], s); T, B = half, -half
    else:
        s = (.5 - x) / F.L; sc_ = np.clip(s, 0, 1); T, B = F.top(sc_), F.bot(sc_)
    q = (y - B) / np.maximum(T - B, 1e-4); inside = (q > 0) & (q < 1) & (s > -.002) & (s < 1.03)
    aa = x * 1.0; px = 1 / N
    n1 = noise(x.shape, [N/6, N/14, N/40], seed); n2 = noise(x.shape, [N/60, N/140], seed+1); fine = noise(x.shape, [3, 1.6], seed+2); streak = noise(x.shape, [(N/90, N/9), (N/200, N/30)], seed+3)
    col = ramp(stops, q + n1 * .05); hgt = np.zeros_like(x); rough = np.full_like(x, rough0) + n2 * .05; glow = np.zeros_like(x)
    g = (F.sc if not d.get('squid') else 0) ; gill = g + .115
    head = 1 - smooth(gill - .015, gill + .012, s + (q - .5)**2 * .16)
    # ---- pattern on the flank
    if name == 'mackerel':
        w = np.sin((s*46 + np.sin(q*17 + s*9)*1.25 + n1*1.6) * 2*np.pi / 2.1); m = smooth(.1, .5, w) * smooth(.55, .66, q) * smooth(.16, .24, s); col = mix(col, hexc('071c26'), m*.86)
        sp = smooth(.5, .7, n2) * smooth(.35, .5, q) * (1 - smooth(.52, .58, q)); col = mix(col, hexc('5c6f73'), sp*.4)
    if name == 'rockfish':
        m = smooth(-.05, .32, n1 + n2*.45); col = mix(col, hexc('ead2b4'), m*.6*smooth(.05, .3, q)); m = smooth(.12, .42, -n1 + n2*.5); col = mix(col, hexc('3a1512'), m*.7)
    if name == 'seabream':
        a_, b_ = s*42, q*15; i, j = np.floor(a_), np.floor(b_); r = np.mod(np.sin(i*12.98 + j*78.2)*43758.5, 1); r2 = np.mod(np.sin(i*39.3 + j*11.1)*24634.6, 1)
        dd = np.hypot(a_-i-.25-.5*r, (b_-j-.25-.5*r2)); m = (1 - smooth(.12, .24, dd)) * (r2 > .45) * smooth(.5, .62, q) * smooth(.14, .22, s); col = mix(col, hexc('49b7f2'), m*.9)
    if name == 'barracuda':
        m = smooth(.15, .7, np.sin(s*2*np.pi*20)) * smooth(.62, .74, q); col = mix(col, hexc('26343a'), m*.55); m = smooth(.35, .55, n1 + n2*.3) * (1 - smooth(.38, .55, q)) * smooth(.3, .5, s); col = mix(col, hexc('1c2529'), m*.85)
    if name == 'grouper':
        b_ = s + (q-.5)*.12 + n1*.02
        for c0, w0 in ((.23, .035), (.37, .042), (.52, .044), (.66, .042), (.8, .036), (.92, .025)): col = mix(col, hexc('24170f'), np.exp(-((b_-c0)/w0)**2)*.66*smooth(.05, .3, q))
        col = mix(col, hexc('d8c096'), smooth(.32, .6, n2 + n1*.3)*.3)
    if name == 'moray':
        r = np.random.default_rng(3); pts = r.random((1500, 2)) * [1, .16] - [0, .08]; from scipy.spatial import cKDTree
        dist, _ = cKDTree(pts).query(np.stack([s.ravel()*1. , y.ravel()], 1), k=2); e = (dist[:, 1] - dist[:, 0]).reshape(x.shape); m = smooth(.0035, .0075, e + n2*.0012); col = mix(col, hexc('2c1a0d'), m*.92)
    if name == 'tuna':
        m = smooth(.5, .9, np.sin(s*2*np.pi*22 + np.sin(q*9)*.7)) * (1 - smooth(.42, .54, q)) * smooth(.34, .44, s); col = mix(col, hexc('f8fafb'), m*.35)
    if name == 'sailfish':
        a_ = np.mod(s*24, 1); b_ = np.mod(q*13, 1); m = (1 - smooth(.16, .3, np.hypot(a_-.5, (b_-.5)*.8))) * smooth(.3, .5, q) * smooth(.3, .36, s); col = mix(col, hexc('8fc7f0'), m*.75)
    if name in ('whiteshark', 'megalodon', 'hammerhead'):
        edge = .43 + n1*.055 + n2*.03 + .1*np.sin(s*7)*smooth(.2, .9, s); k = smooth(edge-.012, edge+.02, q) if name != 'hammerhead' else smooth(.32, .62, q + n1*.06)
        hi, lo = ramp(stops, np.maximum(q, .6) + n1*.08), ramp(stops, np.minimum(q, .3)); col = lo*(1-k[..., None]) + hi*k[..., None]
        for gx in np.linspace(*d['gills'], 5):
            c0 = gx + (q-.5)*.03 + .012*np.sin(q*5); m = np.exp(-((s-c0)/.0026)**2) * smooth(.2, .28, q) * (1 - smooth(.66, .76, q)); col = mix(col, hexc('14100f'), m*.9); hgt -= m*5; hgt += np.exp(-((s-c0+.007)/.005)**2)*smooth(.2, .28, q)*(1-smooth(.66, .76, q))*2.2
        r = np.random.default_rng(9)
        for _ in range(90): a0, b0 = r.random()*.1 + .005, .35 + r.random()*.4; col = mix(col, hexc('15181a'), np.exp(-(((s-a0)/.0016)**2 + ((q-b0)/.012)**2))*.8)
    if name == 'spermwhale':
        w = nd.gaussian_filter(noise(x.shape, [(5, 44), (3, 20)], 77), 1.1) * smooth(.26, .42, s); hgt += w*3.4; col = mix(col, hexc('8d8c88'), smooth(.25, .7, n1)*.25)
        lipm = np.exp(-((y - F.lip(np.clip(s, 0, F.sc)) - .001)/.007)**2) * (s < F.sc) * (s > .02); col = mix(col, hexc('d8d3c8'), np.clip(lipm*.85*(.6+n2), 0, 1)); r = np.random.default_rng(21)
        for _ in range(46):
            a0, b0, R = r.random()*.34, r.random()*.9, .004 + r.random()*.008; rr = np.hypot((s-a0)*F.L, (q-b0)*(T-B)); m = np.exp(-((rr-R)/.0013)**2); col = mix(col, hexc('c9c4ba'), m*.5)
    if name == 'angler':
        r = np.random.default_rng(4); w = np.zeros_like(x)
        for _ in range(420): a0, b0, R = r.random(), r.random(), .003 + r.random()**3*.013; m = np.exp(-(np.hypot((s-a0)*F.L, (q-b0)*(T-B))/R)**2); w = np.maximum(w, m*R*130)
        hgt += w*2.2; col = mix(col, hexc('8a6550'), np.clip(w, 0, 1)*.35); col = mix(col, hexc('0c0a0c'), smooth(.1, .5, n1)*.5); glow += smooth(.55, 1, w)*.0
        for i in range(26): a0, b0 = .2 + r.random()*.7, .15 + r.random()*.7; glow += np.exp(-(np.hypot((s-a0)*F.L, (q-b0)*(T-B))/.004)**2)
    if name == 'leviathan':
        m = smooth(.2, .8, np.sin(s*2*np.pi*34 + (q-.5)*3)) * smooth(.5, .66, q); col = mix(col, hexc('06131b'), m*.55); r = np.random.default_rng(5)
        a_ = np.mod(s*58, 1); glow += np.exp(-(((a_-.5)/.16)**2 + ((q-.4)/.05)**2)) * smooth(.1, .16, s); glow += .5*np.exp(-(((np.mod(s*29, 1)-.5)/.1)**2 + ((q-.62)/.035)**2)) * smooth(.1, .16, s)
        for c0 in np.linspace(.14, .98, 60): hgt += np.exp(-((s-c0)/.0014)**2)*smooth(.6, .75, q)*1.6
    if name == 'squid':
        a_ = noise(x.shape, [5, 2.6], 12); col = mix(col, hexc('5a1218'), smooth(.12, .5, a_)*.6); col = mix(col, hexc('f1cdb8'), smooth(.2, .7, streak)*.35); glow += smooth(.62, .8, noise(x.shape, [12], 15))*smooth(.2, .4, s)*.9
    if name == 'lantern':
        a_ = np.mod(s*13, 1); glow += np.exp(-(((a_-.5)/.2)**2 + ((q-.2)/.08)**2)) + np.exp(-(((np.mod(s*7, 1)-.5)/.13)**2 + ((q-.44)/.08)**2))
    if name in ('scad', 'yellowtail'):
        pass
    # ---- scales
    if d.get('scales') and sd:
        sx, sy = d['scales']; sx *= 1.35; sy *= 1.35; bulge = np.arcsin(np.clip(q*2-1, -.999, .999))/np.pi + .5
        e, rid = scales(s*sx, bulge*sy); k = smooth(gill*.42, gill*.8, s) * (1-.45*head) * smooth(0, .02, np.minimum(q, 1-q)+.01); e2 = np.clip(e*2.4, 0, 1)
        hgt += k * sd * (np.clip(e, 0, .5)*3.9); shade = (1 - smooth(0, .3, e)) * k
        col = col * (1 - (.34*sd*shade)[..., None]) * (1 + ((rid-.5)*.16*k*min(1, sd*1.3))[..., None]); col = mix(col, col*1.18 + .03, np.clip((smooth(.35, .8, e))*k*sd*.6, 0, 1)); rough += shade*.12
    # ---- lateral line, gill cover, cheek
    if not d.get('squid') and not d.get('small'):
        if d.get('scales'):
            ll = .62 + .1*np.sin(np.clip(s, 0, 1)*2.6 + .9) - .1*smooth(.5, 1, s); m = np.exp(-((q-ll)/.012)**2)*(1-head)*(s < .99); col = mix(col, col*.55, m*.65*(.6+.4*np.sin(s*900))); hgt -= m*1.6
            if name == 'scad': m = np.exp(-((q-ll)/.05)**2)*smooth(.4, .6, s)*(.5+.5*np.sin(s*420)); hgt += m*3; col = mix(col, hexc('e9ebe4'), m*.5)
            c0 = gill - (q-.45)**2*.2; m = np.exp(-((s-c0)/.0042)**2)*smooth(.1, .2, q)*(1-smooth(.8, .92, q)); col = mix(col, col*.4, m*.6); hgt -= m*4; hgt += np.exp(-((s-c0+.013)/.009)**2)*smooth(.1, .2, q)*(1-smooth(.8, .92, q))*3
            c1 = gill*.72 - (q-.42)**2*.18; m = np.exp(-((s-c1)/.003)**2)*smooth(.14, .24, q)*(1-smooth(.62, .74, q)); col = mix(col, col*.6, m*.32); hgt -= m*1.8
            rough = np.where(head > .5, rough*.85, rough)
        lipy = F.lip(np.clip(s, 0, F.sc)); m = np.exp(-((y-lipy)/.0032)**2)*(s < F.sc+.004); col = mix(col, col*.3, m*.8); hgt -= m*4; m = np.exp(-((y-lipy-.011)/.006)**2)*(s < F.sc); hgt += m*2.4
        ny = F.lip(np.array(.03)) + .55*(F.top(np.array(.035)) - F.lip(np.array(.03))); m = np.exp(-(((s-.035)/.0035)**2 + ((y-ny)/.0035)**2)); col = mix(col, col*.15, m); hgt -= m*5
        if d.get('eye'):
            es, ey, er = d['eye']; rr = np.hypot((s-es)*F.L, y-ey); m = np.exp(-((rr-er*1.12)/(er*.22))**2); col = mix(col, col*.42, m*.7); hgt += np.exp(-((rr-er*1.35)/(er*.25))**2)*3.2
    # ---- wear: scratches, blotches, slime
    r = np.random.default_rng(seed+9); im = Image.new('F', (N, H)); from PIL import ImageDraw; dr = ImageDraw.Draw(im); many = int((10 if d.get('scales') else 34)*d.get('scars', 1))
    if not d.get('small'):
        for _ in range(many):
            sx0, qy = .12 + r.random()*.8, .15 + r.random()*.75; xx = .5 - sx0*F.L; yy = float(np.interp(sx0, [0, 1], [0, 0])) + float((F.bot(sx0) if not d.get('squid') else -.05))*(1-qy) + float((F.top(sx0) if not d.get('squid') else .05))*qy
            a0 = r.normal(0, .5); l0 = (.02 + r.random()**2*.09); pts = [(((xx + .5) + t*l0*np.cos(a0) + r.normal(0, .0008))*N, (.5 - (yy + t*l0*np.sin(a0)*.6 + .004*np.sin(t*3))/F.yspan)*H) for t in np.linspace(0, 1, 9)]
            dr.line(pts, fill=.35 + r.random()*.65, width=1 + int(r.random() < .3))
        sm = nd.gaussian_filter(np.array(im), .8); col = mix(col, np.clip(col*1.25 + .12, 0, 1), sm*.6); hgt -= sm*2.4; rough += sm*.15
    col *= (1 + (n2*.05 + fine*.035 + streak*.035)[..., None])
    if not d.get('scales'): hgt += fine*.55 + n2*1.1
    alpha = np.where(inside, 1., 0.)
    # ---- fins in the picture plane
    def finish(U, K, f, nr, base):
        spn = f.get('spines', 0); ray = np.abs(np.mod(U*nr, 1) - .5)*2; w = .32 if spn else .45; line = smooth(1-w, 1, ray)
        c = base*(1-K[..., None]**1.2*.8) + (f1 if not f.get('yellow') else np.array(hexc('e8bd2e')))*K[..., None]**1.2*.8
        if f.get('yellow'): c = np.broadcast_to(np.array(hexc('e2b52b')), c.shape)*(1-.5*smooth(.75, 1, K))[..., None]
        if f.get('solid'):
            nn = noise(U.shape, [N/30, N/90], seed+17); rag = 1 - .04*np.clip(nn, 0, 1) - (f.get('torn', 0))*.05*smooth(.25, .5, nn); return c*(1 + nn[..., None]*.1), nn*.8 + noise(U.shape, [2.5], 5)*.5, np.where(K < rag, 1., 0.), np.full_like(U, rough0)
        c = c*(1 - (.28*(1-line))[..., None]) + (line*.09*(1-K))[..., None]
        if f.get('sail'): a_, b_ = np.mod(U*17, 1), np.mod(K*9, 1); c = mix(c, hexc('050b1c'), (1-smooth(.18, .34, np.hypot(a_-.5, (b_-.5)*.8)))*.75)
        if f.get('crest'): c = mix(c, hexc('ffb04a'), smooth(.7, 1, K)*.7)
        if name == 'rockfish' or name == 'grouper' or name == 'moray': c = mix(c, np.array(hexc('24140f')), smooth(.1, .45, noise(U.shape, [N/40], seed+4))*.5)
        notch = (.1 if spn else .05) * (1 - line**.6) + .05*np.clip(noise(U.shape, [N/50, N/120], seed+6), 0, 1); return c, line*(2.2 if spn else 3.), np.where(K < 1 - notch, 1., 0.), np.full_like(U, rough0 + .12)
    for f in d.get('fins', []) + ([dict(k='sq', sg=1), dict(k='sq', sg=-1)] if d.get('squid') else []):
        if f['k'] not in ('top', 'bot', 'tail', 'sq'): continue
        nu, nk = 900 if N > 256 else 220, 420 if N > 256 else 110
        uu, kk = np.linspace(0, 1, nu), np.linspace(0, 1, nk)
        if f['k'] == 'sq': V, KK = np.meshgrid(uu, kk, indexing='ij'); fx = -.04 - .46*.56 - V*.46*.46; fy = f['sg']*(.012 + KK*np.sin(np.pi*V**.8)**.8*.125)
        else: fx, fy = F.median(f, uu, kk)
        ix = np.clip(((fx + .5)*N).astype(int), 0, N-1); iy = np.clip(((.5 - fy/F.yspan)*H).astype(int), 0, H-1)
        U = np.full(x.shape, -1.); K = np.full(x.shape, -1.); U[iy, ix] = np.repeat(uu[:, None], nk, 1); K[iy, ix] = np.repeat(kk[None], nu, 0)
        hit = U >= 0; near = nd.binary_dilation(hit, iterations=2); idx = nd.distance_transform_edt(~hit, return_distances=False, return_indices=True); U, K = U[tuple(idx)], K[tuple(idx)]
        span = f.get('b', 1) - f.get('a', 0) if f['k'] != 'tail' else .3; nr = max(4, int((60 if not f.get('spines') else 30) * span)) if f['k'] != 'tail' else 26
        q0 = {'top': .97, 'bot': .06, 'tail': .5, 'sq': .6}[f['k']]; base = np.broadcast_to(np.array(ramp(stops, np.array(q0)))*.6 + f0*.4, col.shape)
        c, h2, a2, r2 = finish(U, K, f, nr, base); w = smooth(.93, 1., s + n2*.02)*inside*(f['k'] == 'tail'); col = mix(col, c, w); hgt = hgt*(1-w) + h2*w; take = near & ~inside; col = np.where(take[..., None], c, col); hgt = np.where(take, h2, hgt); rough = np.where(take, r2, rough); alpha = np.where(take, a2, alpha)
    # Colour runs on past the outline so that nothing bleeds in from outside.
    hole = alpha < .5; idx = nd.distance_transform_edt(hole, return_distances=False, return_indices=True); col = np.where(hole[..., None], col[tuple(idx)], col); hgt = np.where(hole, hgt[tuple(idx)], hgt)
    # ---- lower half: paired fins, arms, flukes
    lo = np.zeros((H, N, 3)); lh = np.zeros((H, N)); lr = np.full((H, N), rough0 + .08); la = np.ones((H, N)); u_, v_ = np.meshgrid((np.arange(N)+.5)/N, 1 - (np.arange(H)+.5)/H); v_ = v_*.5
    K, U = np.clip((u_-.02)/.46, 0, 1), 1 - np.clip((v_-.02)/.46, 0, 1); solid = any(f.get('solid') for f in d.get('fins', []) if f['k'] == 'pec')
    if d.get('squid'):
        c = ramp(stops, .75 - .7*np.abs(U-.5)*2*0 - .45*np.cos((U)*2*np.pi)); a_, b_ = np.mod(K*34, 1), np.mod(U*4+.5, 1); m = (1-smooth(.2, .34, np.hypot(a_-.5, (b_-.5)*.9)))*(np.abs(U-.5) < .25); c = mix(c, hexc('f3d6c4'), m*.8); lh += m*5; lo[:] = c
    else:
        base = np.broadcast_to(np.array(ramp(stops, np.array(.62 if solid else .45)))*.6 + f0*.4, lo.shape); c, h2, a2, r2 = finish(U, K, dict(solid=solid), 15, base); lo[:] = c; lh, la, lr = h2, a2, r2
        if solid: lo = mix(lo, np.array(ramp(stops, np.array(.95))), smooth(.6, 1, K)*.5)
    if d.get('whale'): right = u_ > .5; lo = np.where(right[..., None], np.array(ramp(stops, np.array(.8)))*(1 + n1*.25)[..., None], lo); la = np.where(right, 1, la)
    col = np.concatenate([col, lo]); hgt = np.concatenate([hgt, lh]); rough = np.concatenate([rough, lr]); alpha = np.concatenate([alpha, la]); glow = np.concatenate([glow, np.zeros((H, N))])
    k = N/1024; gx, gy = nd.sobel(hgt, 1)/8*k*.55, -nd.sobel(hgt, 0)/8*k*.55
    nrm = np.stack([-gx, -gy, np.ones_like(gx)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    os.makedirs(OUT, exist_ok=True); u8 = lambda a: (np.clip(a, 0, 1)*255 + .5).astype(np.uint8)
    alpha = nd.gaussian_filter(alpha, .7)
    Image.fromarray(np.dstack([u8(col), u8(alpha)]), 'RGBA').save(f'{OUT}/{name}.webp', quality=90, alpha_quality=90, exact=True, method=5)
    Image.fromarray(np.dstack([u8(nrm[..., 0]*.5+.5), u8(nrm[..., 1]*.5+.5), u8(rough)])).save(f'{OUT}/{name}_n.webp', quality=88, method=5)
    if d.get('glow'): Image.fromarray(u8(np.clip(glow, 0, 1)[:H])).resize((N//2, H//2)).save(f'{OUT}/{name}_g.webp', quality=88)
    return name

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    names = sys.argv[1:] or NAMES
    if len(names) == 1: print(paint(names[0]))
    else:
        with ProcessPoolExecutor(3) as ex: print(*ex.map(paint, names))
