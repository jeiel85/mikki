"""Cuts every icon size from the two posed renders: python tools/art/icon.py icon.png wide.png"""
import sys, os
from PIL import Image, ImageDraw
face, wide = [Image.open(p).convert('RGB') for p in sys.argv[1:3]]
k = round(face.width * 0.905); face = face.crop((0, 0, k, k)); face.resize((1024, 1024), Image.LANCZOS).save('art/icon-1024.png', optimize=True)
for n in (512, 192, 180): face.resize((n, n), Image.LANCZOS).save(f'public/icon/icon-{n}.png', optimize=True)
wide.resize((512, 512), Image.LANCZOS).save('public/icon/maskable-512.png', optimize=True)
face.resize((48, 48), Image.LANCZOS).save('public/icon/favicon.png', optimize=True)
res = 'android/app/src/main/res'
if os.path.isdir(res):
    for d, s in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
        os.makedirs(f'{res}/mipmap-{d}', exist_ok=True); n = round(108 * s); wide.resize((n, n), Image.LANCZOS).save(f'{res}/mipmap-{d}/ic_launcher_background.png', optimize=True)
        m = round(48 * s); sq = face.resize((m, m), Image.LANCZOS); mask = Image.new('L', (m * 4, m * 4)); ImageDraw.Draw(mask).rounded_rectangle((0, 0, m * 4 - 1, m * 4 - 1), m * 0.8, fill=255); mask = mask.resize((m, m), Image.LANCZOS)
        for name, mk in (('ic_launcher', mask), ('ic_launcher_round', None)):
            o = Image.new('RGBA', (m, m)); q = mk
            if q is None: q = Image.new('L', (m * 4, m * 4)); ImageDraw.Draw(q).ellipse((0, 0, m * 4 - 1, m * 4 - 1), fill=255); q = q.resize((m, m), Image.LANCZOS)
            o.paste(sq, (0, 0), q); o.save(f'{res}/mipmap-{d}/{name}.png', optimize=True)
