"""Shapes of every creature, in plain numpy: used by Blender to build the meshes and by the painter to know
which pixel belongs to which part. A creature is 1 long: snout at x=+0.5, tail tip near x=-0.5, y up, z to the viewer.
Side view and texture share the same x and y, so a picture painted over a side view fits the mesh exactly."""
import numpy as np

def curve(points, x):
    """Smooth interpolation (monotone cubic) through (x, y) points."""
    p = np.array(points, float); X, Y = p[:, 0], p[:, 1]
    h = np.diff(X); d = np.diff(Y) / h
    m = np.zeros_like(Y); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    x = np.clip(np.asarray(x, float), X[0], X[-1])
    i = np.clip(np.searchsorted(X, x, side='right') - 1, 0, len(h) - 1)
    t = (x - X[i]) / h[i]
    return ((2*t**3 - 3*t**2 + 1) * Y[i] + (t**3 - 2*t**2 + t) * h[i] * m[i] + (-2*t**3 + 3*t**2) * Y[i+1] + (t**3 - t**2) * h[i] * m[i+1])

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# body: (s, top, bottom, half width) from snout (s=0) to the root of the tail (s=1).
# mouth: corner (s, y), y of the lip at the snout, opening angles (up, down) in degrees, throat drop, gill flare, push forward.
# eye: (s, y, radius). fins: see fin().
S = {}
S['damsel'] = dict(L=.8, yspan=.62, body=[(0,.004,-.006,.004),(.05,.062,-.05,.03),(.14,.13,-.105,.055),(.3,.19,-.165,.07),(.48,.195,-.175,.064),(.65,.15,-.14,.048),(.82,.08,-.076,.026),(1,.05,-.046,.011)],
  mouth=dict(c=(.075,-.012), y0=-.002, up=16, down=30, throat=.02, flare=.12, push=.02), eye=(.13,.045,.03), scales=(34,16),
  fins=[dict(k='top', a=.24, b=.93, rays=[(0,.05,20),(.25,.075,28),(.6,.075,40),(.85,.11,58),(1,.05,70)], spines=.6), dict(k='bot', a=.6, b=.93, rays=[(0,.07,30),(.4,.1,45),(.8,.09,62),(1,.04,75)]),
        dict(k='tail', rays=[(0,.22,34),(.25,.17,20),(.5,.1,0),(.75,.17,-20),(1,.22,-34)]), dict(k='pec', s=.3, y=-.02, w=.05, len=.15, out=38, sweep=20), dict(k='pel', s=.36, len=.13, out=18, sweep=48)])
S['scad'] = dict(L=.83, yspan=.42, body=[(0,.004,-.006,.004),(.06,.045,-.035,.02),(.16,.078,-.068,.038),(.35,.1,-.092,.05),(.55,.088,-.085,.045),(.75,.048,-.048,.028),(.9,.02,-.02,.018),(1,.017,-.017,.014)],
  mouth=dict(c=(.085,-.008), y0=.0, up=14, down=34, throat=.02, flare=.12, push=.02), eye=(.125,.022,.021), scales=(70,22),
  fins=[dict(k='top', a=.28, b=.46, rays=[(0,.05,14),(.3,.085,22),(1,.02,50)], spines=1), dict(k='top', a=.5, b=.95, rays=[(0,.03,40),(.08,.065,48),(.3,.035,62),(1,.02,75)]), dict(k='bot', a=.56, b=.95, rays=[(0,.03,40),(.08,.055,50),(.3,.03,62),(1,.02,75)]),
        dict(k='tail', rays=[(0,.2,40),(.2,.13,28),(.5,.045,0),(.8,.13,-28),(1,.2,-40)]), dict(k='pec', s=.29, y=-.015, w=.03, len=.15, out=25, sweep=12, tip=.5), dict(k='pel', s=.33, len=.07, out=14, sweep=48)])
S['mackerel'] = dict(L=.85, yspan=.4, body=[(0,.003,-.005,.003),(.07,.04,-.034,.022),(.18,.072,-.064,.042),(.38,.088,-.086,.054),(.58,.076,-.076,.048),(.78,.04,-.04,.028),(.92,.017,-.017,.015),(1,.015,-.015,.011)],
  mouth=dict(c=(.1,-.012), y0=.0, up=16, down=36, throat=.022, flare=.14, push=.015), eye=(.125,.02,.019), scales=(110,34), smooth=True,
  fins=[dict(k='top', a=.3, b=.47, rays=[(0,.05,18),(.2,.075,26),(1,.01,55)], spines=1), dict(k='top', a=.6, b=.72, rays=[(0,.045,42),(.4,.035,52),(1,.015,68)]), dict(k='bot', a=.61, b=.73, rays=[(0,.045,42),(.4,.035,52),(1,.015,68)]),
        *[dict(k='top', a=.755+i*.043, b=.772+i*.043, rays=[(0,.018,55),(1,.012,70)]) for i in range(5)], *[dict(k='bot', a=.765+i*.043, b=.782+i*.043, rays=[(0,.018,55),(1,.012,70)]) for i in range(5)],
        dict(k='tail', rays=[(0,.19,46),(.2,.12,34),(.5,.03,0),(.8,.12,-34),(1,.19,-46)]), dict(k='pec', s=.255, y=.01, w=.03, len=.09, out=30, sweep=14, tip=.5), dict(k='pel', s=.3, len=.06, out=14, sweep=50)])
S['rockfish'] = dict(L=.82, yspan=.56, body=[(0,.006,-.012,.008),(.05,.055,-.055,.04),(.14,.105,-.095,.072),(.28,.145,-.125,.085),(.45,.142,-.125,.075),(.65,.1,-.092,.05),(.85,.052,-.05,.026),(1,.042,-.04,.013)],
  mouth=dict(c=(.14,-.03), y0=-.002, up=20, down=36, throat=.05, flare=.22, push=.04), eye=(.155,.064,.034), scales=(44,20), spiky=True,
  fins=[dict(k='top', a=.22, b=.66, rays=[(0,.07,2),(.2,.12,8),(.6,.1,18),(1,.05,30)], spines=1), dict(k='top', a=.66, b=.93, rays=[(0,.09,24),(.4,.12,36),(1,.05,62)]), dict(k='bot', a=.66, b=.9, rays=[(0,.07,20),(.4,.11,38),(1,.04,66)], spines=.35),
        dict(k='tail', rays=[(0,.15,26),(.25,.175,14),(.5,.18,0),(.75,.175,-14),(1,.15,-26)]), dict(k='pec', s=.3, y=-.045, w=.095, len=.19, out=42, sweep=8, fan=62), dict(k='pel', s=.32, len=.13, out=22, sweep=44)])
S['seabream'] = dict(L=.82, yspan=.56, body=[(0,.004,-.008,.006),(.05,.06,-.042,.032),(.12,.118,-.075,.052),(.24,.17,-.108,.068),(.4,.176,-.122,.068),(.58,.14,-.106,.054),(.76,.082,-.07,.034),(.9,.042,-.038,.018),(1,.036,-.034,.012)],
  mouth=dict(c=(.095,-.026), y0=-.004, up=16, down=34, throat=.03, flare=.16, push=.025), eye=(.145,.052,.026), scales=(56,24),
  fins=[dict(k='top', a=.24, b=.92, rays=[(0,.05,8),(.12,.085,14),(.45,.08,24),(.75,.07,38),(1,.03,62)], spines=.6), dict(k='bot', a=.66, b=.92, rays=[(0,.06,20),(.3,.07,40),(1,.03,66)], spines=.25),
        dict(k='tail', rays=[(0,.2,36),(.22,.15,24),(.5,.085,0),(.78,.15,-24),(1,.2,-36)]), dict(k='pec', s=.29, y=-.05, w=.04, len=.22, out=26, sweep=10, tip=.4), dict(k='pel', s=.33, len=.13, out=18, sweep=46)])
S['barracuda'] = dict(L=.87, yspan=.3, body=[(0,.002,-.014,.004),(.05,.016,-.026,.014),(.14,.034,-.042,.026),(.26,.046,-.05,.034),(.45,.05,-.052,.038),(.65,.046,-.048,.034),(.85,.028,-.03,.02),(1,.023,-.024,.011)],
  mouth=dict(c=(.135,-.012), y0=-.006, up=18, down=30, throat=.018, flare=.14, push=0), eye=(.155,.014,.0165), scales=(120,20), teeth=dict(n=13, len=.015, fang=True),
  fins=[dict(k='top', a=.4, b=.48, rays=[(0,.05,20),(.4,.05,30),(1,.015,55)], spines=1), dict(k='top', a=.69, b=.77, rays=[(0,.065,34),(.4,.04,48),(1,.02,66)]), dict(k='bot', a=.69, b=.78, rays=[(0,.06,36),(.4,.04,50),(1,.02,66)]),
        dict(k='tail', rays=[(0,.15,38),(.22,.115,26),(.5,.045,0),(.78,.115,-26),(1,.15,-38)]), dict(k='pec', s=.27, y=-.012, w=.02, len=.07, out=24, sweep=14, tip=.5), dict(k='pel', s=.39, len=.055, out=12, sweep=46)])
S['yellowtail'] = dict(L=.85, yspan=.4, body=[(0,.004,-.007,.005),(.06,.042,-.034,.026),(.16,.074,-.062,.046),(.34,.096,-.086,.06),(.54,.088,-.082,.056),(.74,.052,-.052,.036),(.9,.02,-.02,.018),(1,.017,-.017,.013)],
  mouth=dict(c=(.092,-.014), y0=-.002, up=16, down=34, throat=.024, flare=.15, push=.012), eye=(.115,.018,.0155), scales=(130,40), smooth=True,
  fins=[dict(k='top', a=.32, b=.42, rays=[(0,.02,24),(.4,.035,34),(1,.01,60)], spines=1), dict(k='top', a=.45, b=.95, rays=[(0,.03,36),(.08,.075,46),(.28,.035,60),(1,.018,76)]), dict(k='bot', a=.6, b=.95, rays=[(0,.03,36),(.1,.058,48),(.3,.03,62),(1,.016,76)]),
        dict(k='tail', rays=[(0,.215,46),(.2,.13,32),(.5,.035,0),(.8,.13,-32),(1,.215,-46)]), dict(k='pec', s=.25, y=-.012, w=.03, len=.1, out=28, sweep=12, tip=.5), dict(k='pel', s=.29, len=.095, out=16, sweep=46)])
S['grouper'] = dict(L=.83, yspan=.52, body=[(0,.006,-.02,.01),(.05,.045,-.06,.045),(.14,.09,-.1,.078),(.28,.13,-.128,.092),(.46,.135,-.13,.084),(.66,.1,-.104,.06),(.85,.062,-.062,.032),(1,.054,-.054,.016)],
  mouth=dict(c=(.165,-.052), y0=-.012, up=20, down=40, throat=.075, flare=.26, push=.05), eye=(.15,.05,.0175), scales=(84,34), teeth=dict(n=16, len=.007),
  fins=[dict(k='top', a=.27, b=.68, rays=[(0,.045,6),(.2,.075,14),(.6,.07,24),(1,.05,34)], spines=1), dict(k='top', a=.68, b=.94, rays=[(0,.075,26),(.5,.095,42),(1,.045,66)]), dict(k='bot', a=.68, b=.92, rays=[(0,.05,24),(.5,.085,44),(1,.035,68)], spines=.25),
        dict(k='tail', rays=[(0,.13,22),(.25,.16,12),(.5,.17,0),(.75,.16,-12),(1,.13,-22)]), dict(k='pec', s=.31, y=-.05, w=.07, len=.15, out=40, sweep=8, fan=52), dict(k='pel', s=.34, len=.1, out=20, sweep=46)])
S['moray'] = dict(L=.985, yspan=.24, body=[(0,.006,-.008,.008),(.03,.022,-.022,.018),(.09,.044,-.034,.026),(.17,.06,-.046,.034),(.3,.052,-.046,.036),(.5,.044,-.04,.032),(.75,.03,-.028,.021),(.93,.013,-.012,.008),(1,.004,-.004,.002)],
  mouth=dict(c=(.085,-.008), y0=-.001, up=22, down=32, throat=.02, flare=.2, push=0), eye=(.045,.0135,.0062), scales=None, teeth=dict(n=11, len=.011, fang=True), bend=1.9,
  fins=[dict(k='top', a=.15, b=1, rays=[(0,.004,40),(.08,.02,50),(.6,.022,58),(.92,.018,66),(1,.012,86)]), dict(k='bot', a=.5, b=1, rays=[(0,.003,40),(.2,.013,56),(.9,.013,68),(1,.012,86)])])
S['tuna'] = dict(L=.86, yspan=.5, body=[(0,.004,-.007,.005),(.06,.05,-.042,.034),(.16,.096,-.084,.066),(.34,.128,-.122,.092),(.52,.118,-.116,.086),(.7,.07,-.072,.054),(.85,.026,-.027,.026),(.94,.011,-.011,.024),(1,.012,-.012,.012)],
  mouth=dict(c=(.095,-.018), y0=-.002, up=18, down=36, throat=.03, flare=.16, push=.01), eye=(.112,.012,.0175), scales=(150,44), smooth=True,
  fins=[dict(k='top', a=.3, b=.5, rays=[(0,.07,22),(.15,.095,30),(.5,.035,48),(1,.012,64)], spines=1), dict(k='top', a=.53, b=.6, rays=[(0,.12,52),(.35,.1,60),(1,.02,66)], solid=1), dict(k='bot', a=.56, b=.63, rays=[(0,.12,52),(.35,.1,60),(1,.02,66)], solid=1),
        *[dict(k='top', a=.635+i*.04, b=.652+i*.04, rays=[(0,.024,58),(1,.014,72)], yellow=1) for i in range(8)], *[dict(k='bot', a=.665+i*.04, b=.682+i*.04, rays=[(0,.024,58),(1,.014,72)], yellow=1) for i in range(7)],
        dict(k='tail', rays=[(0,.24,66),(.16,.15,50),(.5,.03,0),(.84,.15,-50),(1,.24,-66)], solid=1), dict(k='pec', s=.26, y=-.002, w=.028, len=.16, out=22, sweep=8, tip=.25), dict(k='pel', s=.3, len=.07, out=12, sweep=48)])
S['sailfish'] = dict(L=.88, yspan=.56, body=[(0,.0015,-.002,.002),(.12,.007,-.008,.006),(.2,.018,-.022,.014),(.26,.044,-.036,.026),(.34,.062,-.052,.036),(.46,.066,-.06,.038),(.62,.054,-.053,.032),(.8,.03,-.03,.02),(.93,.0125,-.0125,.014),(1,.012,-.012,.009)],
  mouth=dict(c=(.262,-.014), y0=-.004, up=8, down=26, throat=.016, flare=.12, push=0, lower=.13), eye=(.268,.008,.0145), scales=(120,20), smooth=True,
  fins=[dict(k='top', a=.29, b=.74, rays=[(0,.09,14),(.12,.19,16),(.35,.245,12),(.6,.22,10),(.85,.14,16),(1,.03,40)], spines=1, sail=1), dict(k='top', a=.83, b=.89, rays=[(0,.03,48),(1,.02,66)]), dict(k='bot', a=.62, b=.72, rays=[(0,.08,44),(.4,.045,54),(1,.015,66)]), dict(k='bot', a=.83, b=.89, rays=[(0,.028,50),(1,.02,66)]),
        dict(k='tail', rays=[(0,.21,62),(.18,.13,46),(.5,.028,0),(.82,.13,-46),(1,.21,-62)], solid=1), dict(k='pec', s=.35, y=-.02, w=.022, len=.13, out=22, sweep=22, tip=.2), dict(k='pel', s=.37, len=.19, out=8, sweep=62, thin=1)])
S['hammerhead'] = dict(L=.8, yspan=.5, body=[(0,.012,-.012,.03),(.05,.028,-.026,.055),(.12,.05,-.042,.05),(.22,.078,-.06,.055),(.36,.092,-.072,.064),(.52,.078,-.066,.056),(.7,.046,-.042,.034),(.88,.022,-.022,.018),(1,.021,-.02,.012)],
  mouth=dict(c=(.15,-.033), y0=-.024, up=20, down=28, throat=.02, flare=.05, push=.01, start=.045), eye=None, hammer=dict(span=.15, s=.03, chord=.05), scales=None, teeth=dict(n=14, len=.012), gills=(.23,.3),
  fins=[dict(k='top', a=.31, b=.43, rays=[(0,.1,36),(.3,.2,32),(.55,.16,38),(1,.02,66)], solid=1), dict(k='top', a=.8, b=.86, rays=[(0,.035,48),(1,.03,74)], solid=1), dict(k='bot', a=.79, b=.86, rays=[(0,.038,46),(1,.03,74)], solid=1),
        dict(k='tail', rays=[(0,.33,38),(.2,.23,30),(.45,.075,6),(.7,.1,-34),(1,.15,-48)], solid=1), dict(k='pec', s=.3, y=-.045, w=.085, len=.17, out=62, sweep=34, solid=1, tip=.3), dict(k='pel', s=.62, len=.06, out=30, sweep=46, solid=1)])
S['whiteshark'] = dict(L=.83, yspan=.5, body=[(0,.004,-.004,.004),(.04,.024,-.022,.024),(.1,.052,-.044,.046),(.2,.086,-.076,.072),(.36,.11,-.098,.088),(.52,.098,-.092,.08),(.7,.058,-.058,.05),(.86,.024,-.024,.03),(.95,.017,-.017,.026),(1,.018,-.018,.014)],
  mouth=dict(c=(.165,-.042), y0=-.022, up=22, down=32, throat=.03, flare=.06, push=.02, start=.035), eye=(.115,.016,.0105), black=1, scales=None, teeth=dict(n=17, len=.0165), gills=(.24,.315),
  fins=[dict(k='top', a=.36, b=.49, rays=[(0,.09,42),(.3,.165,36),(.55,.13,42),(1,.02,70)], solid=1), dict(k='top', a=.83, b=.865, rays=[(0,.022,50),(1,.018,74)], solid=1), dict(k='bot', a=.84, b=.875, rays=[(0,.022,50),(1,.018,74)], solid=1),
        dict(k='tail', rays=[(0,.235,56),(.2,.15,44),(.48,.045,0),(.8,.13,-44),(1,.2,-54)], solid=1), dict(k='pec', s=.32, y=-.058, w=.075, len=.2, out=52, sweep=42, solid=1, tip=.25), dict(k='pel', s=.64, len=.055, out=28, sweep=46, solid=1)])
S['megalodon'] = dict(L=.83, yspan=.56, body=[(0,.012,-.008,.016),(.03,.038,-.03,.044),(.09,.074,-.058,.076),(.2,.114,-.098,.1),(.36,.138,-.126,.114),(.54,.118,-.112,.098),(.72,.066,-.066,.058),(.87,.028,-.028,.034),(.95,.021,-.021,.03),(1,.022,-.022,.016)],
  mouth=dict(c=(.19,-.056), y0=-.024, up=26, down=36, throat=.045, flare=.08, push=.025, start=.03), eye=(.125,.024,.0085), black=1, scales=None, teeth=dict(n=19, len=.0225), gills=(.255,.335), scars=2.2,
  fins=[dict(k='top', a=.35, b=.5, rays=[(0,.09,44),(.3,.17,38),(.55,.14,44),(1,.02,70)], solid=1, torn=1), dict(k='top', a=.83, b=.87, rays=[(0,.026,50),(1,.02,74)], solid=1), dict(k='bot', a=.84, b=.88, rays=[(0,.026,50),(1,.02,74)], solid=1),
        dict(k='tail', rays=[(0,.25,56),(.2,.17,44),(.48,.055,0),(.8,.15,-44),(1,.225,-54)], solid=1, torn=1), dict(k='pec', s=.32, y=-.072, w=.095, len=.22, out=50, sweep=42, solid=1, tip=.3), dict(k='pel', s=.64, len=.065, out=28, sweep=46, solid=1)])
S['spermwhale'] = dict(L=.9, yspan=.42, body=[(0,.075,-.035,.042),(.012,.092,-.045,.064),(.05,.106,-.056,.078),(.14,.112,-.074,.086),(.26,.108,-.088,.09),(.42,.098,-.1,.092),(.6,.076,-.08,.07),(.78,.044,-.046,.036),(.93,.018,-.02,.018),(1,.012,-.014,.014)],
  mouth=dict(c=(.225,-.052), y0=-.034, up=4, down=30, throat=.012, flare=.02, push=0, start=.035, narrow=.34), eye=(.235,-.036,.0055), black=1, scales=None, teeth=dict(n=16, len=.013, low=1), wrinkle=1, scars=1.4,
  fins=[dict(k='top', a=.64, b=.76, rays=[(0,.018,40),(.5,.026,56),(1,.01,76)], solid=1), dict(k='fluke', len=.17, sweep=30), dict(k='pec', s=.3, y=-.062, w=.055, len=.095, out=40, sweep=30, solid=1, tip=.7)], whale=1)
S['angler'] = dict(L=.8, yspan=.74, body=[(0,.03,-.05,.02),(.04,.1,-.12,.085),(.12,.165,-.18,.14),(.28,.205,-.215,.17),(.46,.185,-.2,.155),(.64,.125,-.14,.1),(.82,.066,-.074,.046),(1,.042,-.044,.018)],
  mouth=dict(c=(.2,-.062), y0=.045, up=20, down=34, throat=.05, flare=.12, push=.02), eye=(.15,.112,.0125), scales=None, teeth=dict(n=13, len=.062, needle=1), wart=1, glow=1,
  fins=[dict(k='top', a=.72, b=.94, rays=[(0,.09,24),(.5,.11,40),(1,.05,64)]), dict(k='bot', a=.74, b=.94, rays=[(0,.08,24),(.5,.1,42),(1,.05,66)]),
        dict(k='tail', rays=[(0,.17,24),(.25,.2,13),(.5,.21,0),(.75,.2,-13),(1,.17,-24)]), dict(k='pec', s=.5, y=-.05, w=.05, len=.08, out=46, sweep=16, fan=50)], lure=dict(s=.13, pts=[(.0,.0),(.03,.09),(.1,.16),(.2,.175),(.265,.12)], r=.02))
S['leviathan'] = dict(L=.985, yspan=.2, body=[(0,.006,-.01,.009),(.02,.02,-.018,.016),(.055,.034,-.027,.024),(.09,.033,-.029,.024),(.13,.03,-.028,.023),(.24,.034,-.034,.027),(.45,.033,-.033,.027),(.7,.024,-.024,.02),(.9,.011,-.011,.009),(1,.003,-.003,.002)],
  mouth=dict(c=(.072,-.007), y0=.0, up=24, down=34, throat=.012, flare=.16, push=0), eye=(.052,.0135,.0046), scales=(210,16), teeth=dict(n=15, len=.0115, fang=True), glow=1, bend=2.4, crest=1,
  fins=[dict(k='top', a=.06, b=.115, rays=[(0,.05,30),(.3,.085,42),(.7,.075,54),(1,.03,70)], spines=1, crest=1), dict(k='top', a=.13, b=1, rays=[(0,.01,36),(.04,.026,44),(.3,.03,52),(.75,.022,60),(1,.014,84)], spines=1), dict(k='bot', a=.4, b=1, rays=[(0,.003,40),(.2,.014,56),(.85,.013,66),(1,.012,86)]),
        dict(k='pec', s=.12, y=-.012, w=.02, len=.06, out=40, sweep=30, fan=40), dict(k='pel', s=.3, len=.045, out=24, sweep=50, thin=1)], whiskers=1)
S['squid'] = dict(squid=1, yspan=.42)
# The small ones that are eaten on the way up: same recipe, drawn as crowds.
S['anchovy'] = dict(small=1, L=.84, yspan=.36, body=[(0,.004,-.004,.004),(.08,.04,-.036,.024),(.25,.068,-.066,.038),(.5,.07,-.07,.038),(.75,.044,-.044,.024),(1,.018,-.018,.008)], mouth=dict(c=(.08,-.014), y0=-.004, up=10, down=22, throat=0, flare=0, push=0), eye=(.095,.012,.022), scales=(50,16), smooth=True,
  fins=[dict(k='top', a=.42, b=.55, rays=[(0,.06,34),(1,.02,60)]), dict(k='bot', a=.62, b=.78, rays=[(0,.045,40),(1,.02,62)]), dict(k='tail', rays=[(0,.19,38),(.5,.05,0),(1,.19,-38)])])
S['fusilier'] = dict(small=1, L=.82, yspan=.44, body=[(0,.004,-.004,.004),(.08,.056,-.048,.028),(.25,.1,-.096,.05),(.5,.104,-.1,.05),(.75,.058,-.056,.03),(1,.024,-.022,.01)], mouth=dict(c=(.07,-.01), y0=-.002, up=10, down=22, throat=0, flare=0, push=0), eye=(.11,.024,.024), scales=(44,18),
  fins=[dict(k='top', a=.28, b=.88, rays=[(0,.04,26),(.3,.055,36),(1,.02,66)]), dict(k='bot', a=.6, b=.88, rays=[(0,.045,36),(1,.02,66)]), dict(k='tail', rays=[(0,.21,38),(.5,.05,0),(1,.21,-38)])])
S['lantern'] = dict(small=1, glow=1, L=.82, yspan=.44, body=[(0,.012,-.012,.01),(.08,.062,-.056,.036),(.25,.09,-.088,.048),(.5,.078,-.078,.04),(.75,.044,-.044,.024),(1,.022,-.02,.009)], mouth=dict(c=(.16,-.02), y0=.0, up=14, down=26, throat=0, flare=0, push=0), eye=(.1,.028,.034), scales=(36,14),
  fins=[dict(k='top', a=.4, b=.62, rays=[(0,.07,28),(1,.02,60)]), dict(k='bot', a=.55, b=.8, rays=[(0,.05,34),(1,.02,60)]), dict(k='tail', rays=[(0,.19,34),(.5,.06,0),(1,.19,-34)])])

class Out:
    def __init__(s): s.v=[]; s.uv=[]; s.op=[]; s.fx=[]; s.f=[]; s.n=0
    def grid(s, P, UV, OP, FX, flip=False):
        a, b = P.shape[:2]; i0 = s.n
        s.v.append(P.reshape(-1,3)); s.uv.append(UV.reshape(-1,2)); s.op.append(OP.reshape(-1,3)); s.fx.append(FX.reshape(-1,4)); s.n += a*b
        i = np.arange(a-1)[:,None]; j = np.arange(b-1)[None,:]
        q = i0 + i*b + j; Q = np.stack([q, q+1, q+b+1, q+b], -1).reshape(-1,4)
        s.f.append(Q[:, ::-1] if flip else Q)
    def done(s):
        return dict(v=np.concatenate(s.v), uv=np.concatenate(s.uv), op=np.concatenate(s.op), fx=np.concatenate(s.fx), f=np.concatenate(s.f))

KIND = dict(skin=0., eye=1., mouth=2., tooth=3., fin=4., lure=5.)

class Fish:
    def __init__(self, name):
        self.name = name; d = self.d = S[name]; self.L = d.get('L', 1); self.yspan = d['yspan']
        if d.get('squid'): return
        b = d['body']
        self.top = lambda s: curve([(p[0], p[1]) for p in b], s)
        self.bot = lambda s: curve([(p[0], p[2]) for p in b], s)
        self.wid = lambda s: curve([(p[0], p[3]) for p in b], s) * (1 - .82 * smooth(.9, 1, s))
        m = d['mouth']; self.sc, self.yc = m['c']; self.m = m
    def X(self, s): return .5 - np.asarray(s, float) * self.L
    def uvxy(self, x, y): return np.stack([x + .5, .5 + .5 * np.clip(y / self.yspan + .5, 0.004, .996)], -1)
    def lip(self, s):
        """The line between the jaws; behind the corner it runs on along the flank."""
        m = self.m; t = np.clip(s / self.sc, 0, 1)
        y = m['y0'] + (self.yc - m['y0']) * t ** 1.25
        after = self.yc + (0.35 * (self.top(s) + self.bot(s)) / 2 - self.yc) * smooth(self.sc, 1, s)
        y = np.where(s <= self.sc, y, after)
        return np.clip(y, self.bot(s) * .86 + self.top(s) * .14, self.top(s) * .86 + self.bot(s) * .14)
    def zat(self, s, y):
        T, B, W = self.top(s), self.bot(s), self.wid(s); C, H = (T+B)/2, (T-B)/2
        q = np.clip(np.abs((y - C) / H), 0, 1); return W * (1 - q ** 2.15) ** .56
    def opened(self, x, y, z, s, side):
        """How far a point moves when the mouth is fully open. side: +1 upper jaw, -1 lower jaw, 0 body."""
        m = self.m; hx, hy = self.X(self.sc), self.yc
        w = 1 - smooth(self.sc - .05, self.sc + .09, s)
        ang = np.where(side >= 0, np.radians(m['up']), -np.radians(m['down'])) * w * np.abs(side)
        dx, dy = x - hx, y - hy
        ox = dx*np.cos(ang) - dy*np.sin(ang) - dx; oy = dx*np.sin(ang) + dy*np.cos(ang) - dy
        ox = ox + m['push'] * w * (.4 + .6 * (np.asarray(side) < 0))
        bump = smooth(self.sc - .12, self.sc + .03, s) * (1 - smooth(self.sc + .1, self.sc + .22, s))
        oy = oy - m['throat'] * bump * np.clip(-(y - self.yc) / .06 + .2, 0, 1)
        oz = z * m['flare'] * bump * 2.2
        return np.stack([ox, oy, oz], -1)
    def build(self, lod=0):
        if self.d.get('squid'): return self.squid(lod)
        d, m, o = self.d, self.m, Out(); small = d.get('small') or lod
        Nb, Nh, Nu = (12, 6, 5) if small else (74, 26, 15)
        t = np.linspace(0, 1, Nh); head = self.sc * t ** 1.5
        rest = self.sc + (1 - self.sc) * np.linspace(0, 1, Nb)[1:] ** 1.12
        s = np.concatenate([head, rest]); T, B, W = self.top(s), self.bot(s), self.wid(s); C, H = (T+B)/2, (T-B)/2; M = self.lip(s)
        phm = np.arcsin(np.clip(np.sign(M-C) * (np.abs(M-C)/H) ** (1/.94), -1, 1))
        def arc(a0, a1):
            k = np.linspace(0, 1, Nu * 2 + 1)[None, :]; ph = a0[:, None] * (1-k) + a1[:, None] * k
            sn, cs = np.sin(ph), np.cos(ph)
            return C[:, None] + H[:, None] * np.sign(sn) * np.abs(sn) ** .94, W[:, None] * np.sign(cs) * np.abs(cs) ** 1.05
        XX = self.X(s)
        start = m.get('start', 0)
        for side, (y, z) in ((1, arc(phm, np.pi - phm)), (-1, arc(phm, -np.pi - phm))):
            x = np.repeat(XX[:, None], y.shape[1], 1); ss = np.repeat(s[:, None], y.shape[1], 1)
            if side < 0 and (m.get('narrow') or m.get('lower') or start):
                # A lower jaw that is shorter or narrower than the snout above it.
                w = 1 - smooth(self.sc - .06, self.sc + .02, ss)
                z = z * (1 - w * (1 - m.get('narrow', .8 if start else 1)))
                s2 = m.get('lower', start) + ss / self.sc * (self.sc - m.get('lower', start)); x = np.where(ss < self.sc, self.X(s2), x)
                y = np.where(ss < self.sc, M[:, None] + (y - M[:, None]) * (.35 + .65 * smooth(0, .8, ss / self.sc)), y)
            sd = np.full_like(y, side)
            P = np.stack([x, y, z], -1); OP = self.opened(x, y, z, ss, sd)
            FX = np.stack([np.zeros_like(x), np.full_like(x, KIND['skin']), ss, np.ones_like(x)], -1)
            o.grid(P, self.uvxy(x, y), OP, FX, flip=side < 0)
            # Inside of this jaw.
            h = s <= self.sc + 1e-9; xh, yh, zh = x[h], y[h], z[h]; k = np.linspace(0, 1, 9)[None, :]
            yl, yr, zl, zr = yh[:, :1], yh[:, -1:], zh[:, :1], zh[:, -1:]
            tt = s[h][:, None] / self.sc
            deep = (T[h] - M[h] if side > 0 else B[h] - M[h])[:, None] * .52 * np.sin(np.pi * np.clip(tt, 0, 1) ** .7)
            ix = np.repeat(xh[:, :1], 9, 1); iy = yl*(1-k) + yr*k + deep * np.sin(np.pi * k) ** .7; iz = (zl*(1-k) + zr*k) * .97
            sh = np.repeat(s[h][:, None], 9, 1)
            FX = np.stack([np.zeros_like(ix), np.full_like(ix, KIND['mouth']), sh, 1 - .97 * smooth(.25, 1.0, tt) * np.ones_like(ix)], -1)
            o.grid(np.stack([ix, iy, iz], -1), np.stack([k * np.ones_like(ix), tt * np.ones_like(ix)], -1), self.opened(ix, iy, iz, sh, np.full_like(ix, side)), FX, flip=side > 0)
        if d.get('teeth') and not small: self.teeth(o)
        if d.get('eye'):
            es, ey, r = d['eye']; self.eye(o, es, ey, r, small)
        if d.get('hammer'): self.hammer(o)
        for f in d.get('fins', []): self.fin(o, f, small)
        if d.get('lure') and not small: self.lure(o)
        if d.get('whiskers'): self.whiskers(o)
        return o.done()
    def eye(self, o, es, ey, r, small, n=None):
        a = 7 if small else 14; b = 4 if small else 8
        th = np.linspace(0, 2*np.pi, a + 1)[None, :]; ph = (np.linspace(0, 1, b) * np.pi * .5)[:, None]
        z0 = float(self.zat(es, ey)); x0 = float(self.X(es))
        for sg in (1, -1):
            lx, ly, lz = np.sin(ph)*np.cos(th), np.sin(ph)*np.sin(th), np.cos(ph)*np.ones_like(th)
            x = x0 + r*lx; y = ey + r*ly; z = sg * (z0 - r*.42 + r*lz*.86)
            op = self.opened(np.full_like(x, x0), np.full_like(x, ey), np.full_like(z, sg*z0*1.04), np.full_like(x, es), np.ones_like(x))
            o.grid(np.stack([x, y, z], -1), np.stack([lx*.5+.5, ly*.5+.5], -1), op, np.stack([np.zeros_like(x), np.full_like(x, KIND['eye']), np.full_like(x, es), np.ones_like(x)], -1), flip=sg > 0)
    def teeth(self, o):
        t = self.d['teeth']; n = t['n']; m = self.m; rng = np.random.default_rng(7)
        for side in (1, -1):
            if t.get('low') and side > 0: continue
            for sg in (1, -1):
                for i in range(n):
                    u = (i + .5 + (0 if side > 0 else .5)) / (n + .5); s = self.sc * (u ** 1.15) * .93 + .002
                    lo = m.get('lower', m.get('start', 0)) if (side < 0) else 0
                    sx = lo + s / self.sc * (self.sc - lo) if side < 0 else s
                    if side > 0 and m.get('start'): sx = m['start'] * .8 + s / self.sc * (self.sc - m['start'] * .8); s = sx
                    y = float(self.lip(np.array(s))); z = float(self.zat(s, y)) * .93 * (m.get('narrow', .8 if m.get('start') else 1) if side < 0 else 1)
                    L = t['len'] * (.55 + .45 * np.sin(np.pi * min(1, .25 + u * .85))) * (.85 + .3 * rng.random())
                    if t.get('fang'): L *= 1.7 if i in (1, 2) else .8
                    if t.get('needle'): L *= .5 + 1. * rng.random() if i % 3 else 1.25
                    wd = L * (.17 if t.get('needle') else .3 if t.get('fang') or t.get('low') else .42)
                    x = float(self.X(sx)); tip = np.array([x - L*.22, y - side*L, sg*z*.86]); base = np.array([x, y + side*L*.18, sg*z])
                    k = 5; a = np.linspace(0, 2*np.pi, k+1); rings = []
                    for q, w in ((0, 1.), (.55, .66), (1, .04)):
                        c = base*(1-q) + tip*q + np.array([L*.05*np.sin(q*np.pi), 0, 0]); rings.append(np.stack([c[0] + np.cos(a)*wd*w, np.full(k+1, c[1]), c[2] + np.sin(a)*wd*w*.45], -1))
                    P = np.array(rings); S_ = np.full(P.shape[:2], s)
                    FX = np.stack([np.zeros(P.shape[:2]), np.full(P.shape[:2], KIND['tooth']), S_, np.array([.55, .9, 1.])[:, None] * np.ones(P.shape[:2])], -1)
                    o.grid(P, np.zeros(P.shape[:2] + (2,)), self.opened(P[..., 0], P[..., 1], P[..., 2], S_, np.full(P.shape[:2], side)), FX, flip=side < 0)
    def median(self, f, u, kk):
        """x, y of a fin that lies in the picture plane, for rays u and distances kk along them."""
        r = f['rays']; ln = curve([(p[0], p[1]) for p in r], u); an = np.radians(curve([(p[0], p[2]) for p in r], u)); K = kk[None, :]
        if f['k'] == 'tail':
            yb = self.top(1.) * (1-u) + self.bot(1.) * u; xb = np.full(len(u), float(self.X(1.)) + .012); dx, dy = -np.cos(an), np.sin(an); curl = 0
        else:
            s = f['a'] + (f['b'] - f['a']) * u; e = self.top(s) if f['k'] == 'top' else self.bot(s); c = (self.top(s) + self.bot(s)) / 2
            yb = e + (c - e) * .14; xb = self.X(s); dx, dy = -np.sin(an), (1 if f['k'] == 'top' else -1) * np.cos(an); curl = .18
        return (xb[:, None] + dx[:, None]*ln[:, None]*K - np.abs(dy)[:, None]*curl*K**2*ln[:, None]), yb[:, None] + dy[:, None]*ln[:, None]*K
    def fin(self, o, f, small):
        k = f['k']; Nr = 7 if small else (34 if f.get('b', 0) - f.get('a', 0) > .4 else 19); Nk = 4 if small else 9
        if f.get('b', 1) - f.get('a', 0) < .03: Nr, Nk = 3, 3
        u = np.linspace(0, 1, Nr); kk = np.linspace(0, 1, Nk)
        if k in ('top', 'bot', 'tail'):
            r = f['rays']; ln = curve([(p[0], p[1]) for p in r], u); an = np.radians(curve([(p[0], p[2]) for p in r], u))
            if k == 'tail':
                s = np.full(Nr, 1.); yb = self.top(1.) * (1-u) + self.bot(1.) * u; xb = np.full(Nr, float(self.X(1.)) + .012)
                dx, dy = -np.cos(an), np.sin(an); curl = 0
            else:
                s = f['a'] + (f['b'] - f['a']) * u; e = self.top(s) if k == 'top' else self.bot(s); c = (self.top(s) + self.bot(s)) / 2
                yb = e + (c - e) * .14; xb = self.X(s); sg = 1 if k == 'top' else -1
                dx, dy = -np.sin(an), sg * np.cos(an); curl = .18
            K = kk[None, :]; bx = -np.abs(dy)[:, None] * curl * K**2 * ln[:, None]
            x = xb[:, None] + dx[:, None] * ln[:, None] * K + bx; y = yb[:, None] + dy[:, None] * ln[:, None] * K
            th0 = np.minimum(self.wid(s) * .5, .02 if f.get('solid') else .006)
            prof = np.sin(np.pi * np.clip(u, .03, .97)) ** .5 if f.get('solid') else np.ones(Nr)
            th = (th0 * prof)[:, None] * (1 - K) ** .8 + .0006
            uv = self.uvxy(x, y); flex = K * np.ones_like(x) * (.35 if f.get('solid') else 1)
            for sgz in (1, -1):
                P = np.stack([x, y, th * sgz], -1); FX = np.stack([flex, np.full_like(x, KIND['fin']), np.repeat(s[:, None], Nk, 1), np.ones_like(x)], -1)
                op = self.opened(x, y, P[..., 2], np.repeat(s[:, None], Nk, 1), np.full_like(x, 1. if k == 'top' else -1.)) if k != 'tail' else np.zeros_like(P)
                fl = (sgz > 0) != (k == 'bot'); o.grid(P, uv, op, FX, flip=fl)
            return
        if k == 'fluke':
            for sg in (1, -1):
                v = np.linspace(0, 1, 15); K = np.linspace(0, 1, 9)[None, :]
                x0 = float(self.X(1.)); chord = .085 * (1 - v ** 1.7) ** .7 + .004; lead = x0 + .03 - v ** 1.35 * f['len'] * np.tan(np.radians(f['sweep'])) * .95
                x = lead[:, None] - chord[:, None] * K * 1.35 + .022 * np.exp(-(v[:, None] / .1) ** 2) * K; z = sg * (v * f['len'])[:, None] * np.ones_like(K)
                for up in (1, -1):
                    y = up * .009 * (1 - v[:, None] ** 1.5) * np.sin(np.pi * np.clip(K, .02, .98)) ** .6
                    uv = np.stack([.5 + .5 * v[:, None] * np.ones_like(K), .5 * K * np.ones_like(x)], -1)
                    FX = np.stack([v[:, None] * .4 * np.ones_like(x), np.full_like(x, KIND['fin']), np.full_like(x, 1.), np.ones_like(x)], -1)
                    o.grid(np.stack([x, y, z], -1), uv, np.zeros(x.shape + (3,)), FX, flip=(up > 0) == (sg > 0))
            return
        # Paired fins stand off the flank and use their own patch of the texture.
        pel = k == 'pel'; s0 = f['s']; y0 = float(self.bot(s0)) * .93 if pel else f['y']; w = f.get('w', .028 if pel else .04); L = f['len']
        fan = f.get('fan', 26); tip = f.get('tip', .75); z0 = float(self.zat(s0, y0)) * (.75 if pel else .92)
        o_ = np.radians(f['out']); sw = np.radians(f['sweep'])
        U, K = np.meshgrid(u, kk, indexing='ij')
        spread = np.radians((U - .5) * fan); prof = (tip + (1 - tip) * (1 - U) ** 1.3) * np.sin(np.pi * np.clip(.12 + U * .82, 0, 1)) ** .35
        if f.get('thin'): prof = 1 - .15 * U
        ll = L * prof * K
        # In the fin's plane: back along -x, down across the rays; then swing the plane outwards.
        a = sw * (-1 if not pel else -1) - spread
        bx = -ll * np.cos(a); by = ll * np.sin(a) - w * U * (.2 if f.get('thin') else 1) * (1 - (.72 if f.get('solid') else .3) * K)
        x = float(self.X(s0)) + bx + (.0 if not pel else 0); down = by; outz = K * L * prof * np.sin(o_)
        th = (.011 if f.get('solid') else .0025) * np.sin(np.pi * np.clip(U, .04, .96)) ** .5 * (1 - K) ** .7 + .0006
        uv = np.stack([.02 + .46 * K, .02 + .46 * (1 - U)], -1)
        for sg in (1, -1):
            for up in (1, -1):
                y = y0 + down + (w * .5 if not pel else 0) + up * th * np.sin(o_) * .8; z = sg * (z0 + outz + up * th * np.cos(o_))
                P = np.stack([x, y, z], -1); FX = np.stack([K * (.5 if f.get('solid') else 1.2), np.full_like(x, KIND['fin']), np.full_like(x, s0), np.ones_like(x)], -1)
                op = np.zeros_like(P); op[..., 2] = sg * K * L * .5; op[..., 1] = -K * L * .12
                o.grid(P, uv, op, FX, flip=(up > 0) == (sg > 0))
    def hammer(self, o):
        h = self.d['hammer']; v = np.linspace(-1, 1, 33); a = np.linspace(0, 2*np.pi, 15)
        V, A = np.meshgrid(v, a, indexing='ij'); ch = h['chord'] * (1 - .22 * V**2) * np.where(np.abs(V) > .93, np.sqrt(np.clip(1 - ((np.abs(V) - .93) / .07) ** 2, 0.01, 1)), 1)
        xc = float(self.X(h['s'])) - .012 - .035 * V**2 + .006 * np.cos(V * 9)
        x = xc + ch * np.cos(A) * np.where(np.cos(A) > 0, .8, 1.25); y = .002 + ch * .42 * np.sin(A) * (1 - .3 * V**2); z = V * h['span']
        ss = np.full_like(x, h['s']); P = np.stack([x, y, z], -1)
        o.grid(P, self.uvxy(x, y), self.opened(x, y, z, ss, np.ones_like(x)) * np.array([1, 1, 0]), np.stack([np.zeros_like(x), np.zeros_like(x), ss, np.ones_like(x)], -1), flip=True)
        for sg in (1, -1):
            th = np.linspace(0, 2*np.pi, 13)[None, :]; ph = (np.linspace(0, 1, 7) * np.pi * .55)[:, None]; r = .0125
            lx, ly, lz = np.sin(ph)*np.cos(th), np.sin(ph)*np.sin(th), np.cos(ph)*np.ones_like(th)
            x = float(self.X(h['s'])) - .045 + r*lx; y = .003 + r*ly; z = sg * (h['span'] - .004 + r*lz*.8)
            op = self.opened(x*0 + float(x.mean()), y*0, z, np.full_like(x, h['s']), np.ones_like(x)); op[..., 2] = 0
            o.grid(np.stack([x, y, z], -1), np.stack([lx*.5+.5, ly*.5+.5], -1), op, np.stack([x*0, x*0 + KIND['eye'], x*0, x*0 + 1], -1), flip=sg > 0)
    def tube(self, o, pts, rad, kind, flex, s=0., n=7, side=1., ao=1., uv=None, op=None):
        pts = np.array(pts, float); d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        ref = np.array([0, 0, 1.]) if abs(d[:, 2]).max() < .9 else np.array([0, 1., 0]); a = np.linspace(0, 2*np.pi, n + 1)
        b1 = np.cross(d, ref); b1 /= np.linalg.norm(b1, axis=1, keepdims=True) + 1e-9; b2 = np.cross(d, b1)
        rad = np.broadcast_to(np.asarray(rad, float), (len(pts),))
        P = pts[:, None] + (b1[:, None] * np.cos(a)[None, :, None] + b2[:, None] * np.sin(a)[None, :, None]) * rad[:, None, None]
        sh = P.shape[:2]; k = np.linspace(0, 1, len(pts))[:, None]
        FX = np.stack([np.broadcast_to(np.asarray(flex, float).reshape(-1, 1) if np.ndim(flex) else np.full((len(pts), 1), flex), sh), np.full(sh, KIND[kind]), np.full(sh, s), np.full(sh, ao)], -1)
        UV = np.stack([np.broadcast_to(k, sh), np.broadcast_to(np.linspace(0, 1, n+1)[None], sh)], -1) if uv is None else uv(k, np.linspace(0, 1, n+1)[None], sh)
        OP = np.zeros(sh + (3,)) if op is None else np.broadcast_to(np.asarray(op)[:, None], sh + (3,))
        o.grid(P, UV, OP, FX)
    def lure(self, o):
        l = self.d['lure']; x0 = float(self.X(l['s'])); y0 = float(self.top(l['s'])) - .01; q = np.array(l['pts']); t = np.linspace(0, 1, 16); kx = np.linspace(0, 1, len(q))
        P = np.stack([x0 + curve(np.stack([kx, q[:, 0]], 1), t), y0 + curve(np.stack([kx, q[:, 1]], 1), t), t*0], -1)
        self.tube(o, P, .008 * (1 - t*.62), 'skin', t * 1.6, s=.1, uv=lambda k, a, sh: np.broadcast_to(self.uvxy(np.array(float(self.X(.3))), np.array(.12)), sh + (2,)))
        th = np.linspace(0, 2*np.pi, 13)[None, :]; ph = (np.linspace(0, 1, 9) * np.pi)[:, None]; r = l['r'] * (1 + .25*np.cos(ph)); c = P[-1]
        x, y, z = c[0] + r*np.sin(ph)*np.cos(th), c[1] - r*np.cos(ph)*1.25, r*np.sin(ph)*np.sin(th)
        x, y, z = np.broadcast_arrays(x, y, z); o.grid(np.stack([x, y, z], -1), np.zeros(x.shape + (2,)), np.zeros(x.shape + (3,)), np.stack([x*0 + 1.6, x*0 + KIND['lure'], x*0 + .1, x*0 + 1], -1), flip=True)
    def whiskers(self, o):
        t = np.linspace(0, 1, 18)
        for sg in (1, -1):
            for (s0, y0, L, dn) in ((.012, .004, .13, .035), (.045, -.012, .09, .055)):
                P = np.stack([float(self.X(s0)) + .03*np.sin(t*2.2) - t**1.5*L, y0 - dn*np.sin(t*2.6)*.6 - dn*t, sg*(float(self.zat(s0, y0)) + .035*np.sin(t*2.4))], -1)
                self.tube(o, P, .0022 * (1 - t*.8), 'lure', t * 2.2, s=.03, n=5)
    # ---- the squid: mantle to the back, arms and two long tentacles to the front --------------------
    def squid(self, lod=0):
        o = Out(); L0, x1 = .46, -.04
        s = np.linspace(0, 1, 40); a = np.linspace(0, 2*np.pi, 29)
        r = curve([(0, .052), (.05, .062), (.3, .07), (.6, .058), (.85, .03), (1, .002)], s)
        S_, A = np.meshgrid(s, a, indexing='ij'); R = r[:, None]
        x = x1 - S_ * L0; y = R * np.sin(A); z = R * np.cos(A) * .95
        FX = lambda x, kind, sv, fl=0.: np.stack([np.zeros_like(x) + fl, np.full_like(x, KIND[kind]), np.zeros_like(x) + sv, np.ones_like(x)], -1)
        Z3 = lambda x: np.zeros(x.shape + (3,))
        o.grid(np.stack([x, y, z], -1), self.uvxy(x, y), Z3(x), FX(x, 'skin', .35 + S_ * .65), flip=True)
        # head
        s = np.linspace(0, 1, 14); r = curve([(0, .034), (.3, .045), (.7, .047), (1, .05)], s); S_, A = np.meshgrid(s, a, indexing='ij'); x = .06 - S_ * .105; y = r[:, None]*np.sin(A); z = r[:, None]*np.cos(A)*1.05
        o.grid(np.stack([x, y, z], -1), self.uvxy(x, y), Z3(x), FX(x, 'skin', .3), flip=True)
        # eyes
        for sg in (1, -1):
            th = np.linspace(0, 2*np.pi, 17)[None, :]; ph = (np.linspace(0, 1, 8) * np.pi * .5)[:, None]; q = .021
            lx, ly, lz = np.sin(ph)*np.cos(th), np.sin(ph)*np.sin(th), np.cos(ph)*np.ones_like(th)
            x = .012 + q*lx; y = .006 + q*ly; z = sg*(.036 + q*lz*.8); o.grid(np.stack([x, y, z], -1), np.stack([lx*.5+.5, ly*.5+.5], -1), Z3(x), FX(x, 'eye', .3), flip=sg > 0)
        # tail fins: a broad arrow, standing in the picture plane so that it reads from the side
        for sg in (1, -1):
            v = np.linspace(0, 1, 13); K = np.linspace(0, 1, 9); V, KK = np.meshgrid(v, K, indexing='ij'); w = np.sin(np.pi * V ** .8) ** .8 * .125
            x = x1 - L0*.56 - V * L0 * .46; y = sg * (.012 + KK * w)
            for up in (1, -1): o.grid(np.stack([x, y, up*.004*(1-KK)+up*.0005], -1), self.uvxy(x, y), Z3(x), FX(x, 'fin', .85, KK * 1.1), flip=(up > 0) == (sg > 0))
        t = np.linspace(0, 1, 30)
        for i in range(10):
            long = i >= 8; an = (i / 8 * 2*np.pi + .39) if not long else (np.pi*.5 if i == 8 else -np.pi*.5) + .2
            L = .44 if long else .27 + .05 * np.sin(i * 2.3); ry, rz = np.sin(an), np.cos(an)
            sp = .034 + (.03 * np.sin(t * 3.1) + .02 * t * (1 if i % 2 else -1)) * (.7 if long else 1)
            P = np.stack([.05 + t * L * (1 if long else .95), ry * sp + .014*np.sin(t*5 + i)*t, rz * sp + .014*np.cos(t*4.2 + i*2)*t], -1)
            rad = (.0055 + .009 * np.exp(-((t - .92) / .07) ** 2)) if long else .0135 * (1 - t) ** .75 + .0015
            op = np.stack([-t**1.4 * L * .22, ry * np.sin(np.minimum(t*1.5, 1.57)) * (.13 if long else .2), rz * np.sin(np.minimum(t*1.5, 1.57)) * .14], -1)
            self.tube(o, P, rad, 'skin', t * 1.3, s=.1, n=8, uv=lambda k, a_, sh: np.stack([.02 + .46*np.broadcast_to(k, sh), .02 + .46*np.broadcast_to(a_, sh)], -1), op=op)
        return o.done()

NAMES = list(S)
if __name__ == '__main__':
    for n in NAMES:
        g = Fish(n).build(); print(f"{n:11s} verts {len(g['v']):6d} quads {len(g['f']):6d}  x[{g['v'][:,0].min():.2f},{g['v'][:,0].max():.2f}] y[{g['v'][:,1].min():.2f},{g['v'][:,1].max():.2f}] nan {np.isnan(g['v']).any()}")
