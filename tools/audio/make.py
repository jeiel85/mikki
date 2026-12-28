"""Every sound in the game, made from nothing: python tools/audio/make.py [name ...]  ->  public/snd/*.m4a"""
import sys, os, subprocess, io, wave
import numpy as np
from scipy import signal as sg
SR = 44100; OUT = 'public/snd'; R = np.random.default_rng(11)
t_ = lambda d: np.arange(int(d*SR))/SR
def noise(d): return R.standard_normal(int(d*SR))
def bp(x, lo, hi, o=2): return sg.sosfilt(sg.butter(o, [lo/(SR/2), min(hi, SR*.49)/(SR/2)], 'band', output='sos'), x)
def lp(x, f, o=2): return sg.sosfilt(sg.butter(o, min(f, SR*.49)/(SR/2), 'low', output='sos'), x)
def hp(x, f, o=2): return sg.sosfilt(sg.butter(o, f/(SR/2), 'high', output='sos'), x)
def exp(d, k, a=.002): t = t_(d); return np.exp(-t*k)*np.minimum(1, t/a)
def bell(d, up=.35, p=1.5): t = np.linspace(0, 1, int(d*SR)); return np.where(t < up, (t/up)**p, (1 - (t-up)/(1-up))**p)
def sweep(d, f0, f1, k=1., wav=np.sin):
    q = np.linspace(0, 1, int(d*SR))**k; f = f0*(f1/f0)**q; return wav(2*np.pi*np.cumsum(f)/SR)
def swept(x, f0, f1, q=1.2, n=24):
    """Noise whose colour slides from f0 to f1."""
    out = np.zeros(len(x)); L = len(x)//n + 1; win = np.hanning(2*L)
    for i in range(n+1):
        a, b = max(0, (i-1)*L), min(len(x), (i+1)*L)
        if a >= b: continue
        f = f0*(f1/f0)**(i/n); s = bp(x[a:b], f/q, f*q); w = win[(a-(i-1)*L):(a-(i-1)*L)+b-a]; out[a:b] += s*w
    return out
def add(buf, x, at=0., g=1.):
    i = int(at*SR); n = min(len(x), len(buf)-i)
    if n > 0 and i >= 0: buf[i:i+n] += x[:n]*g
    return buf
def mixd(d, *parts):
    b = np.zeros(int(d*SR))
    for p in parts: add(b, *p)
    return b
def modal(d, fs, ks, amps): t = t_(d); return sum(a*np.sin(2*np.pi*f*t + i)*np.exp(-k*t) for i, (f, k, a) in enumerate(zip(fs, ks, amps)))
def pluck(f, d, bright=.5, g=.996, bend=0., seed=0):
    N = SR/f; n = int(N); r = np.random.default_rng(seed); x = np.zeros(int(d*SR)); b = r.uniform(-1, 1, n); b = lp(b, 900 + 7000*bright, 1); x[:n] = b - b.mean()
    a = np.zeros(n+2); a[0] = 1; fr = N - n; a[n] = -g*(1-fr*.5 - .25); a[n+1] = -g*(fr*.5 + .25); y = sg.lfilter([1], a, x)
    if bend: t = t_(d); w = np.cumsum(1 + bend*(np.sin(2*np.pi*5.2*t)*np.clip((t-.18)*4, 0, 1))*np.exp(-t*1.1)); y = np.interp(w, np.arange(len(y)), y)
    return y*np.minimum(1, t_(d)/.001)
IRS = {}
def verb(x, d=1.8, wet=.3, dark=3500, pre=.012):
    k = (d, dark)
    if k not in IRS:
        r = np.random.default_rng(5); n = int(d*SR); e = np.exp(-6.2*np.arange(n)/n); IRS[k] = [lp(r.standard_normal(n)*e, dark, 1)*.03 for _ in (0, 1)]
    st = x if x.ndim == 2 else np.stack([x, x]); out = []
    for c, ir in zip(st, IRS[k]): w = sg.fftconvolve(c, ir)[:len(c) + int(d*SR*.8)]; y = np.zeros(len(w)); y[:len(c)] = c; w = np.concatenate([np.zeros(int(pre*SR)), w])[:len(y)]; out.append(y*(1-wet*.4) + w*wet*3)
    return np.stack(out)
def drive(x, g=2.): return np.tanh(x*g)/np.tanh(g)
def norm(x, peak=.9): return x/(np.abs(x).max() + 1e-9)*peak
def fade(x, a=.002, b=.02): n = x.shape[-1]; e = np.ones(n); ia, ib = int(a*SR), int(b*SR); e[:ia] = np.linspace(0, 1, ia); e[-ib:] *= np.linspace(1, 0, ib); return x*e
def thud(d=.5, f0=140, f1=38, k=7., click=.4): return sweep(d, f0, f1, .35)*exp(d, k) + click*lp(noise(d), 1800)*exp(d, 60)
def bubble(f, d=.07): return sweep(d, f, f*1.9, 1.6)*bell(d, .15, 1)
def bubbles(d, n, lo=350, hi=1600, seed=1):
    r = np.random.default_rng(seed); b = np.zeros(int(d*SR))
    for _ in range(n): f = lo*(hi/lo)**r.random(); add(b, bubble(f, .035 + 25/f), r.random()**1.4*(d-.12), .15 + .5*r.random())
    return b
def water(d, lo=300, hi=5200, up=.08): return bp(noise(d), lo, hi, 1)*bell(d, up, 1.8)

S = {}
def snd(f): S[f.__name__] = f; return f
@snd
def tap(): return verb(modal(.12, [1250, 2600], [55, 80], [1, .3]) + bp(noise(.12), 1500, 5000)*exp(.12, 160)*.25, .5, .12)
@snd
def back(): return verb(modal(.14, [820, 1650], [48, 80], [1, .25]), .5, .12)
@snd
def reelin(): # a few clicks of a ratchet
    b = np.zeros(int(.5*SR)); [add(b, modal(.05, [2100+90*(i % 3), 3900, 6100], [130, 170, 200], [1, .6, .3]), .012 + i*.034*(1 + i*.02), .9 - i*.05) for i in range(12)]; return verb(b, .6, .14)
@snd
def cast(): return verb(swept(noise(.55), 600, 3600)*bell(.55, .55, 2)*1.2 + mixd(.55, (reelin()[0], .02, .35)), .9, .2)
@snd
def plop(): return verb(mixd(1.1, (water(.7, 500, 7000, .03), 0, .8), (thud(.35, 210, 70, 13, .1), 0, .7), (bubbles(.9, 26), .12, .8)), 1.3, .28, 4200)
@snd
def notice(): return verb(modal(.5, [196, 293, 392], [9, 11, 14], [1, .5, .22])*.8 + lp(noise(.5), 500)*bell(.5, .4)*.3, 1.4, .35, 2200)
def lunge_(big): d = .42 + .2*big; return verb(mixd(d + .3, (swept(noise(d), 240 - 90*big, 1500 - 500*big, 1.5)*bell(d, .82, 2.4)*1.6, 0, 1), (sweep(d, 60, 120 - 30*big, 1)*bell(d, .85, 2), 0, .7), (bubbles(d, 14 + int(10*big), 260, 900), 0, .5)), 1., .22, 3000)
@snd
def lunge1(): return lunge_(0)
@snd
def lunge2(): return lunge_(.5)
@snd
def lunge3(): return lunge_(1)
def chomp_(big):
    d = .55 + .4*big; f = 1 - .5*big; r = np.random.default_rng(3); b = np.zeros(int(d*SR)); add(b, thud(d, 190*f, 42*f, 9 - 4*big, .7), 0, 1.1)
    for i in range(5): add(b, modal(.09, [740*f + r.random()*300, 1580*f, 2900*f], [70, 90, 130], [1, .7, .4]), i*.006, .5)
    add(b, bp(noise(.22), 700*f, 4200)*exp(.22, 26), .004, .8); add(b, water(d*.9, 250, 3600, .05), .01, .5); add(b, bubbles(d*.9, 18), .05, .5); return verb(drive(b, 1.6), 1.2 + big, .22, 3200)
@snd
def chomp1(): return chomp_(0)
@snd
def chomp2(): return chomp_(.5)
@snd
def chomp3(): return chomp_(1)
@snd
def perfect(): # the hook rings
    b = mixd(1.5, (modal(1.5, [1318, 2637, 3322, 5274, 7040], [4, 5.5, 8, 11, 16], [1, .6, .45, .28, .15]), .004, .55), (hp(noise(.08), 5000)*exp(.08, 60), 0, .7), (thud(.4, 260, 60, 14, .2), 0, .5)); return verb(b, 1.8, .34, 7000)
@snd
def good(): return verb(mixd(.7, (modal(.7, [659, 988, 1976], [9, 12, 20], [1, .5, .25]), 0, .6), (thud(.3, 230, 80, 16, .4), 0, .7)), 1.1, .24, 4200)
@snd
def early(): return verb(mixd(.6, (sweep(.4, 330, 130, .7, lambda p: sg.sawtooth(p)*.4)*exp(.4, 9), 0, .5), (lp(noise(.3), 900)*exp(.3, 14), 0, .8), (pluck(98, .5, .2, .98), 0, .8)), .7, .16, 2200)
@snd
def hurt(): return verb(drive(mixd(.9, (thud(.8, 150, 30, 6, 1), 0, 1.2), (pluck(147, .8, .9, .985, .02)*1.2, .01, .9), (bp(noise(.35), 900, 5200)*exp(.35, 16), 0, .8), (modal(.5, [211, 317, 533], [8, 10, 14], [1, .7, .5]), 0, .4)), 2), .9, .18, 2600)
@snd
def snap(): return verb(mixd(1.8, (hp(noise(.05), 2500)*exp(.05, 90), 0, 1.4), (sweep(.5, 1900, 180, .25)*exp(.5, 8), .005, .6), (pluck(220, 1.6, 1, .994, .05), .01, .9), (thud(1.2, 90, 26, 3, .1), .05, 1.1), (bubbles(1.4, 30, 200, 700), .25, .6)), 2.2, .3, 3200)
@snd
def mend(): return verb(mixd(.9, *[(pluck(f, .7, .7, .994, 0, i), i*.07, .7) for i, f in enumerate((294, 440, 587))]), 1.2, .26)
@snd
def graze(): return verb(mixd(.6, (swept(noise(.36), 3200, 700, 1.4)*bell(.36, .3, 1.6)*1.8, 0, 1), (modal(.5, [1760, 2349], [10, 13], [1, .5]), .1, .16)), .9, .22)
@snd
def shield(): return verb(modal(.9, [392, 783, 1180, 2090], [5, 7, 9, 14], [1, .6, .4, .2]) + thud(.9, 180, 60, 12, .3)*.6, 1.4, .3)
@snd
def zap(): d = .5; return verb(drive((sg.square(2*np.pi*np.cumsum(118 + 40*R.standard_normal(int(d*SR)))/SR)*.5 + hp(noise(d), 2600)*.6)*(R.random(int(d*SR)//900 + 1).repeat(900)[:int(d*SR)] > .35)*exp(d, 7), 2), .7, .16, 5200)
@snd
def pop(): return verb(mixd(.18, (bubble(520, .06), 0, 1), (bp(noise(.05), 900, 3200)*exp(.05, 70), 0, .35), (sweep(.09, 210, 90, .5)*exp(.09, 30), 0, .6)), .35, .1, 4200)
@snd
def gulp(): return verb(mixd(.5, (thud(.4, 200, 52, 11, .5), 0, 1), (sweep(.16, 240, 620, 1.5)*bell(.16, .3), .03, .55), (bubbles(.4, 12), .02, .6), (bp(noise(.12), 500, 2600)*exp(.12, 28), 0, .7)), .8, .18, 3200)
@snd
def glow(): return verb(modal(.5, [1175, 2350, 3530], [11, 14, 22], [1, .4, .2]), 1.2, .32)
@snd
def pearl(): return verb(mixd(1.2, *[(modal(.9, [f, f*2.01, f*3.02], [6, 9, 14], [1, .4, .2]), i*.075, .6) for i, f in enumerate((1175, 1760, 2349))]), 1.6, .34, 6500)
def coin1(f): return modal(.35, [f, f*1.505, f*2.31, f*3.4], [13, 16, 22, 30], [1, .7, .45, .25])
@snd
def coin(): return verb(coin1(2380), .5, .14, 7000)
@snd
def coins(): r = np.random.default_rng(4); b = np.zeros(int(1.4*SR)); [add(b, coin1(1900 + 1500*r.random()), r.random()**1.5*1., .2 + .5*r.random()) for _ in range(34)]; return verb(b, 1.1, .2, 7000)
@snd
def chest(): return verb(mixd(1.6, (thud(.4, 150, 60, 14, .9), 0, .9), (bp(noise(.3), 300, 1500)*bell(.3, .6)*.8, .08, .6), (coins()[0], .22, .8)), 1.2, .22)
@snd
def card(): return verb(mixd(.4, (swept(noise(.2), 1400, 4200)*bell(.2, .3)*1.4, 0, 1), (bp(noise(.05), 600, 2400)*exp(.05, 80), .13, 1.2)), .5, .12)
@snd
def choose(): return verb(mixd(1.1, (thud(.4, 170, 55, 11, .5), 0, .9), (pluck(293.7, 1, .8, .995), 0, .7), (pluck(440, 1, .8, .995, 0, 2), .05, .6), (pluck(587.3, 1, .9, .995, 0, 3), .1, .5)), 1.5, .28)
@snd
def warn(): # something enormous has seen you
    d = 1.5; t = t_(d); x = sum(sg.sawtooth(2*np.pi*f*t*(1 - .012*t))*a for f, a in ((55, 1), (55.6, .8), (82.4, .5), (110.7, .4))); return verb(drive(lp(x, 420, 2)*bell(d, .3, 1.2), 1.6) + sweep(d, 46, 38)*bell(d, .2)*.7, 2.4, .32, 1600)
@snd
def boom(): return verb(drive(mixd(2.2, (thud(2, 120, 24, 2.3, .5), 0, 1.3), (lp(noise(1.6), 320)*exp(1.6, 3), 0, .9), (water(1.4, 200, 2600, .1), .02, .4)), 1.7), 2.6, .3, 1800)
@snd
def frenzy(): return verb(mixd(1.8, (thud(1.2, 160, 34, 4, .8), 0, 1.1), (swept(noise(.9), 500, 6000)*bell(.9, .15, 1.6)*1.2, 0, .8), *[(pluck(f, 1.3, 1, .996, .006, i), .03*i, .6) for i, f in enumerate((293.7, 349.2, 440, 587.3, 880))]), 1.8, .3, 5200)
@snd
def rise(): return verb(mixd(2.2, (swept(noise(1.6), 200, 2600)*bell(1.6, .7, 2)*1.6, 0, 1), (sweep(1.6, 50, 130, 1.4)*bell(1.6, .8, 1.5), 0, .8), (reelin()[0], .05, .7), (reelin()[0], .45, .7), (boom()[0][:SR*1], 1.15, .35)), 1.4, .24, 3200)
@snd
def breach(): # through the surface
    d = 3.; return verb(drive(mixd(d, (thud(1.6, 130, 28, 3, .8), 0, 1.2), (bp(noise(2.6), 350, 7500, 1)*bell(2.6, .05, 2.2), 0, 1.5), (bp(noise(2.), 1800, 9000, 1)*bell(2., .25, 1.6), .25, .5), (bubbles(1.6, 40, 400, 2400), .7, .35)), 1.5), 2.6, .3, 5200)
@snd
def shutter(): return verb(mixd(.4, (bp(noise(.05), 1800, 8000)*exp(.05, 90), 0, 1.2), (modal(.05, [1900, 3100], [90, 120], [1, .6]), 0, .5), (bp(noise(.07), 1200, 6000)*exp(.07, 60), .085, 1)), .4, .1)
@snd
def upgrade(): return verb(mixd(1.3, (modal(1., [523, 1046, 1573, 2620], [6, 8, 11, 16], [1, .6, .4, .3]), .06, .5), (thud(.3, 240, 80, 16, 1), 0, .9), (reelin()[0], .1, .4), (modal(1., [784, 1568, 2350], [6, 9, 13], [1, .5, .3]), .26, .45)), 1.4, .26, 5200)
@snd
def deny(): return verb(mixd(.3, (thud(.18, 170, 110, 22, .3), 0, .8), (thud(.18, 150, 95, 22, .3), .09, .8)), .4, .1)
@snd
def heart(): return verb(mixd(.8, (thud(.3, 80, 38, 13, .1), 0, 1), (thud(.3, 70, 34, 13, .1), .24, .8)), .6, .1, 600)
@snd
def record(): return verb(mixd(2.6, *[(pluck(f, 1.8, .9, .997, .005, i) + modal(1.8, [f*2, f*4], [4, 7], [.3, .12]), i*.11, .6) for i, f in enumerate((293.7, 440, 587.3, 698.5, 880, 1174.7))], (thud(1., 130, 36, 4, .5), .55, .9)), 2.4, .34, 6000)
@snd
def whale(): # far away under the title
    d = 5.; t = t_(d); f = 150 + 60*np.sin(2*np.pi*.23*t) + 25*np.sin(2*np.pi*.61*t + 1); x = np.sin(2*np.pi*np.cumsum(f)/SR) + .4*np.sin(4*np.pi*np.cumsum(f)/SR); return verb(x*bell(d, .4, 1.4)*(1 + .25*np.sin(2*np.pi*7*t)), 3.5, .6, 900)

# ---- loops: rendered with their tail folded back to the start
MID = lambda n: 440*2**((n-69)/12)
def fold(st, L): n = int(L*SR); out = st[:, :n].copy(); tail = st[:, n:n*2]; out[:, :tail.shape[1]] += tail; return out
def place(st, x, at, g=1., pan=0.):
    i = int(at*SR); n = min(len(x), st.shape[1]-i)
    if n > 0: st[0, i:i+n] += x[:n]*g*np.sqrt(.5*(1-pan)); st[1, i:i+n] += x[:n]*g*np.sqrt(.5*(1+pan))
def saw(f, d, det=.004, n=5, seed=0): t = t_(d); r = np.random.default_rng(seed); return sum(sg.sawtooth(2*np.pi*(f*(1 + det*(i-(n-1)/2))*t + r.random())) for i in range(n))/n
def pad(ch, d, cut, a=1.2, seed=0): x = sum(saw(MID(m), d, .0035, 5, seed+m) for m in ch)/len(ch); t = np.linspace(0, 1, len(x)); e = np.minimum(1, t*d/a)*np.minimum(1, (1-t)*d/a); return lp(x, cut, 2)*e
def taiko(v=1., f=1.): d = .9; return (drive(thud(d, 165*f, 52*f, 6.5, .5) + modal(d, [104*f, 163*f, 231*f], [9, 12, 16], [.5, .35, .2]), 1.4))*v
def rim(v=1.): return modal(.07, [880, 1720, 2600], [70, 90, 120], [1, .6, .4])*v
def shake(v=1.): return hp(noise(.07), 6000)*bell(.07, .35, 1.4)*v
def bow(f, d, seed=0): x = saw(f, d, .006, 6, seed); t = t_(d); return lp(x, 900 + 1700*np.exp(-0), 2)*np.minimum(1, t/.012)*np.exp(-t*5.5)
LOOP = {}
def loop(f): LOOP[f.__name__] = f; return f
@loop
def m_title():
    bpm = 66; B = 60/bpm; L = 32*B; st = np.zeros((2, int(L*2*SR))); sc = [62, 65, 67, 69, 72, 74, 77, 79, 81]
    for i, ch in enumerate(([38, 45, 57, 62], [38, 45, 58, 65], [36, 43, 55, 62], [38, 45, 57, 64])): x = pad(ch, 8*B + 3, 620, 2.6, i); place(st, x, i*8*B, .5, -.25); place(st, pad([c+12 for c in ch[2:]], 8*B + 3, 900, 3, i+9), i*8*B, .22, .35)
    line = [(0, 4, 1), (1.5, 3, .7), (2, 5, .9), (4, 3, .8), (5, 2, .6), (6, 1, .8), (8, 5, 1), (9.5, 6, .8), (10, 7, .9), (12, 5, .8), (13, 4, .6), (14, 3, .8), (16, 6, 1), (17.5, 5, .7), (18, 4, .9), (20, 2, .8), (21.5, 3, .6), (22, 4, .8), (24, 3, 1), (26, 1, .8), (27, 2, .6), (28, 0, .9)]
    for i, (b, n, v) in enumerate(line): place(st, pluck(MID(sc[n]), 4.2, .45, .9975, .012, i), b*B, v*.62, (-.3, .1, .3)[i % 3]); 
    for i, (b, n, v) in enumerate(line[::3]): place(st, pluck(MID(sc[n]-12), 4.5, .3, .998, .006, 50+i), b*B, v*.5, .2)
    return fold(verb(st, 3.4, .42, 3600)[:, :int(L*2*SR)], L), L
CH = [[38, 45, 53, 57, 64], [34, 46, 53, 57, 62], [31, 43, 50, 58, 65], [33, 45, 52, 58, 64]]
@loop
def m_dive():
    B = .6; L = 64*B; st = np.zeros((2, int(L*2*SR)))
    for bar in range(8): ch = CH[bar % 4]; d = 8*B; place(st, pad(ch[1:], d + 1.5, 760 + 160*(bar % 2), 1.4, bar), bar*d, .42, -.2 if bar % 2 else .2); 
    for bar in range(16):
        ro = CH[(bar//2) % 4][0]
        for b in (0, 1.5, 3): x = sweep(.5, MID(ro)*1.02, MID(ro))*exp(.5, 5.5) + .3*lp(saw(MID(ro), .5), 260)*exp(.5, 6); place(st, x, (bar*4+b)*B, .62)
        pat = [0, 2, 4, 1, 3, 2, 4, 3]; pent = [62, 65, 67, 69, 72, 74]
        for k in range(8):
            if (k*3 + bar) % 8 in (1, 6): continue
            n = pent[(pat[k] + bar//2) % 6] + (12 if bar >= 8 and k % 3 == 0 else 0); x = modal(.7, [MID(n), MID(n)*3.98, MID(n)*9.1], [6.5, 14, 26], [1, .22, .07]); place(st, x, (bar*4 + k*.5)*B, .2 + .08*(k % 4 == 0), -.45 if k % 2 else .45); place(st, x, (bar*4 + k*.5 + .75)*B, .08, .6 if k % 2 else -.6)
    return fold(verb(st, 2.4, .3, 3600)[:, :int(L*2*SR)], L), L
@loop
def m_drums():
    B = .6; L = 64*B; st = np.zeros((2, int(L*2*SR)))
    for bar in range(16):
        o = bar*4
        for b, v, f in ((0, 1, 1), (1.5, .5, 1.25), (2.5, .75, 1), (3.5, .42, 1.5)): place(st, taiko(v, f), (o+b)*B, .7, -.1)
        if bar % 4 == 3:
            for i in range(6): place(st, taiko(.35 + .1*i, 1.6 - .1*i), (o + 2.5 + i*.25)*B, .6, .3 - .1*i)
        for k in range(16): place(st, shake(.6 if k % 4 == 2 else .28), (o + k*.25)*B, .3, .5)
        for b in (1, 2.75, 3): place(st, rim(.7), (o+b)*B, .3, -.5)
    return fold(verb(st, 1.3, .2, 3000)[:, :int(L*2*SR)], L), L
@loop
def m_abyss():
    B = .6; L = 64*B; st = np.zeros((2, int(L*2*SR)))
    for i in range(8):
        ch = [[26, 38, 39], [26, 38, 45], [22, 34, 41], [25, 37, 44]][i % 4]; place(st, drive(pad(ch, 8*B + 1, 210, .8, i+30)*2, 1.8), i*8*B, .55); t = t_(8*B); trem = .5 + .5*np.sin(2*np.pi*t/(B/2)); place(st, pad([62, 63] if i % 2 else [57, 62], 8*B, 1900, 2, i+60)*trem, i*8*B, .12, .4 if i % 2 else -.4)
    for i in range(16): place(st, modal(2.4, [61*2, 173*2, 251*2, 389*2], [1.8, 2.6, 3.6, 5], [1, .5, .35, .2]), (i*4 + (2 if i % 4 == 3 else 0))*B, .16 if i % 2 else .24, .3)
    return fold(verb(st, 3.2, .4, 2000)[:, :int(L*2*SR)], L), L
@loop
def m_rise():
    B = 60/152; L = 64*B; st = np.zeros((2, int(L*2*SR))); roots = [38, 38, 34, 36, 38, 41, 34, 33]
    for bar in range(16):
        o = bar*4; ro = roots[(bar//2) % 8]
        for k in range(8): n = ro + 12 + [0, 0, 7, 0, 3 if ro in (38, 33) else 4, 0, 7, 5][k]; place(st, bow(MID(n), .34, k+bar*9), (o + k*.5)*B, .34 if k % 2 else .46, -.35); place(st, bow(MID(n+12), .3, k+bar*9+3), (o + k*.5)*B, .16, .4)
        for k in range(8): place(st, sweep(.3, MID(ro), MID(ro))*exp(.3, 9), (o + k*.5)*B, .42)
        for b in range(4): place(st, taiko(1 if b % 2 == 0 else .7, .95 if b % 2 == 0 else 1.3), (o+b)*B, .74)
        for b, v in ((.75, .4), (1.75, .5), (2.5, .45), (3.25, .4), (3.75, .55)): place(st, taiko(v, 1.7), (o+b)*B, .5, .35)
        for k in range(16): place(st, shake(.7 if k % 4 == 2 else .3), (o + k*.25)*B, .34, -.45)
        for b in (1, 3): place(st, bp(noise(.22), 900, 7000)*exp(.22, 17) + thud(.22, 230, 150, 20, .2)*.6, (o+b)*B, .36, .1)
        if bar % 2 == 0: place(st, drive(pad([ro+24, ro+31, ro+36], 1.1, 1500, .04, bar)*np.exp(-t_(1.1)*2.2), 1.6), o*B, .46)
        mel = [[74, 0, 77, 79, 0, 81, 79, 77], [79, 0, 77, 74, 0, 72, 74, 0]][(bar//2) % 2] if bar >= 8 else []
        for k, n in enumerate(mel):
            if n: place(st, pluck(MID(n), .9, .95, .994, .008, k+bar), (o + k*.5)*B, .5, .2)
    return fold(verb(st, 1.4, .2, 4600)[:, :int(L*2*SR)], L), L
@loop
def a_sea():
    L = 14.; n = int(L*SR); t = np.arange(n)/SR; r = np.random.default_rng(8); X = np.fft.rfft(r.standard_normal((2, n))); f = np.fft.rfftfreq(n, 1/SR); X *= 1/np.maximum(f, 60)**.62*(f < 9000)*(f > 90); x = np.fft.irfft(X, n); x /= x.std(); sw = .5 + .28*np.sin(2*np.pi*t*2/L) + .22*np.sin(2*np.pi*t*3/L + 1.6); return x*sw*.2, L
@loop
def a_deep():
    L = 14.; n = int(L*SR); t = np.arange(n)/SR; r = np.random.default_rng(9); X = np.fft.rfft(r.standard_normal((2, n))); f = np.fft.rfftfreq(n, 1/SR); X *= 1/np.maximum(f, 30)**1.15*(f < 700)*(f > 26); x = np.fft.irfft(X, n); x /= x.std(); b = np.zeros(n); [add(b, bubble(260*3**r.random(), .06), r.random()*(L-.2), .3*r.random()) for _ in range(40)]; return x*.2*(.8 + .2*np.sin(2*np.pi*t*2/L)) + np.stack([b, np.roll(b, 700)])*.12, L

PRE = .25
def save(name, x, rate='112k'):
    x = np.atleast_2d(x); x = x if x.shape[0] == 2 else np.repeat(x, 2, 0); b = io.BytesIO(); w = wave.open(b, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x.T, -1, 1)*32767).astype('<i2').tobytes()); w.close()
    os.makedirs(OUT, exist_ok=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'pipe:0', '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', f'{OUT}/{name}.m4a'], input=b.getvalue(), check=True)
def one(name):
    if name in LOOP:
        x, L = LOOP[name](); x = norm(x, .82); p = int(PRE*SR); save(name, np.concatenate([x[:, -p:], x, x[:, :p]], 1), '96k'); return f'{name} {L:.4f}'
    x = np.atleast_2d(S[name]()); e = np.abs(x).max(0); last = np.nonzero(e > e.max()*.004)[0][-1]; save(name, fade(norm(x[:, :last+1], .88))); return f'{name} {last/SR:.2f}s'
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    names = sys.argv[1:] or [*S, *LOOP]
    with ProcessPoolExecutor(3) as ex: print(*ex.map(one, names), sep=' | ')
