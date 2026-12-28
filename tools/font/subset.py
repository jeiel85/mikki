"""Cuts the typefaces down to the characters the game really shows: python tools/font/subset.py"""
import glob, io, re
from fontTools import subset
from fontTools.ttLib import TTFont
text = ''.join(open(f, encoding='utf-8').read() for f in glob.glob('src/**/*.ts', recursive=True) + ['index.html'])
chars = {c for c in text if ord(c) > 126} | {chr(i) for i in range(32, 127)} | set('·×→←↑↓…–—％₩')
def cut(src, dst, axes=None):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga', 'tnum', 'calt', 'ccmp']; f = TTFont(src); s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f); f.flavor = 'woff2'; f.save(dst); return len(open(dst, 'rb').read())//1024
print('pretendard', cut('tools/font/PretendardVariable.woff2', 'public/font/pretendard.woff2'), 'KB')
print('black han', cut('tools/font/black-han-sans-korean-400-normal.woff2', 'public/font/blackhan.woff2'), 'KB', cut('tools/font/black-han-sans-latin-400-normal.woff2', 'public/font/blackhan-latin.woff2'), 'KB', len(chars), 'characters')
