#!/usr/bin/env python3
"""The printed and typed sheets that lie on the desk, as pictures. Needs numpy and Pillow only.

usage: python3 -I tools/blender/prints.py OUT_DIR

  typed.png   a typed page: headings, paragraphs, a signature
  news.png    the lower half of a broadsheet's front page: columns, headlines, rules, two halftones

Nothing on them can be read, on purpose: every "letter" is a few strokes at the weight, height and spacing of type.
The camera never comes near enough to tell, and no invented words, names or mastheads are baked into a picture.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def word(d, x, y, n, em, r, ink, bold=False, mono=False):
    """n letter-like marks from x on the baseline y; returns where the word ends."""
    xh = em * 0.47
    for _ in range(n):
        w = em * (0.6 if mono else r.choice([0.28, 0.42, 0.46, 0.5, 0.5, 0.54, 0.72]))
        top = y - (em * 0.70 if r.random() < 0.24 else xh)
        bot = y + (em * 0.2 if r.random() < 0.10 else 0)
        s = max(1, round(em * (0.17 if bold else 0.085)))
        a, b = x + w * 0.16, x + w * 0.80
        k = r.integers(0, 5)
        d.line([(a, top), (a, bot)], fill=ink, width=s)
        if k in (0, 1, 3):
            d.line([(b, y - xh * 0.95), (b, y)], fill=ink, width=s)
        if k in (0, 2, 3):
            d.line([(a, y - xh * 0.95), (b, y - xh * 0.95)], fill=ink, width=max(1, s - 1))
        if k in (1, 2, 3):
            d.line([(a, y), (b, y)], fill=ink, width=max(1, s - 1))
        if k == 4:
            d.line([(a, y - xh * 0.5), (b, y - xh * 0.5)], fill=ink, width=max(1, s - 1))
        x += w
    return x


def line(d, x0, x1, y, em, r, ink, last=1.0, **kw):
    x, end = x0, x0 + (x1 - x0) * last
    while True:
        n = int(r.choice([2, 3, 3, 4, 5, 5, 6, 7, 8, 10]))
        if x + n * em * (0.6 if kw.get('mono') else 0.47) > end:
            break
        x = word(d, x, y, n, em, r, ink, **kw) + em * (0.6 if kw.get('mono') else 0.30)


def typed(w=1700, h=2200):
    r = np.random.default_rng(1979)
    im = Image.new('RGB', (w, h), '#F4EFE2')
    d = ImageDraw.Draw(im)
    em, ink = 34, '#24221F'
    y = 230
    line(d, 200, 760, y, em, r, ink, mono=True, bold=True)
    y += 110
    for _ in range(4):
        word(d, 200, y, 5, em, r, ink, mono=True)
        line(d, 430, 430 + int(r.integers(420, 900)), y, em, r, ink, mono=True)
        y += 58
    d.line([(200, y), (1500, y)], fill=ink, width=3)
    y += 90
    while y < 1720:
        n = int(r.integers(3, 7))
        for i in range(n):
            line(d, 200 + (90 if i == 0 else 0), 1500, y, em, r, ink, last=1.0 if i < n - 1 else r.uniform(0.3, 0.8), mono=True)
            y += 46
        y += 40
    t = np.linspace(0, 1, 160)                                      # a signature: one looping pen line
    xs = 980 + 420 * t + 26 * np.sin(t * 40)
    ys = 1880 - 62 * np.sin(t * 23) * (1 - t) - 20 * np.sin(t * 61)
    d.line(list(zip(xs, ys)), fill='#22315E', width=6, joint='curve')
    return im.filter(ImageFilter.GaussianBlur(0.7))


def halftone(w, h, r):
    """A grey picture of nothing in particular (soft light and dark masses) behind a 45-degree screen."""
    f = np.fft.fft2(r.standard_normal((h, w)))
    ky, kx = np.fft.fftfreq(h)[:, None] * h, np.fft.fftfreq(w)[None, :] * w
    g = np.fft.ifft2(f / (1 + (kx * kx + ky * ky)) ** 0.9).real
    g = (g - g.min()) / (np.ptp(g) + 1e-9)
    yy, xx = np.mgrid[0:h, 0:w]
    p = 6.0
    s = 0.25 * (np.cos(2 * np.pi * (xx + yy) / p) + np.cos(2 * np.pi * (xx - yy) / p)) + 0.5
    a = np.clip((g * 1.05 - s) * 3 + 0.5, 0, 1)
    paper, ink = np.array([222, 214, 194.0]), np.array([44, 42, 40.0])
    return Image.fromarray((ink + (paper - ink) * a[..., None]).astype(np.uint8))


def news(w=2600, h=2000):
    r = np.random.default_rng(604)
    im = Image.new('RGB', (w, h), '#DED6C2')
    d = ImageDraw.Draw(im)
    ink = '#2B2927'
    m, gap, cols = 90, 34, 6
    cw = (w - 2 * m - gap * (cols - 1)) / cols
    X = [m + i * (cw + gap) for i in range(cols)]
    top = [60] * cols
    d.line([(m, 40), (w - m, 40)], fill=ink, width=6)
    line(d, X[0], X[3] + cw, 170, 92, r, ink, bold=True)              # the main headline and its second line
    line(d, X[0], X[3] + cw, 275, 92, r, ink, last=0.8, bold=True)
    line(d, X[4], X[5] + cw, 150, 78, r, ink, bold=True)
    line(d, X[4], X[5] + cw, 240, 78, r, ink, last=0.7, bold=True)
    pic = halftone(int(cw * 2 + gap), 560, r)
    im.paste(pic, (int(X[1]), 400))
    for i in range(cols):
        top[i] = 400 if i < 4 else 300
    top[1] = top[2] = 1010
    im.paste(halftone(int(cw), 330, r), (int(X[5]), 1240))
    for i in range(cols):
        y, x = top[i] + 30, X[i]
        while y < h - 60:
            if i == 5 and 1200 < y < 1620:
                y = 1620
            if r.random() < 0.035 and y < h - 260:                     # a small headline
                d.line([(x, y), (x + cw, y)], fill=ink, width=3)
                line(d, x, x + cw, y + 58, 46, r, ink, bold=True)
                line(d, x, x + cw, y + 110, 46, r, ink, last=0.7, bold=True)
                y += 150
            line(d, x, x + cw, y, 21, r, ink, last=1.0 if r.random() > 0.2 else r.uniform(0.3, 0.8))
            y += 25
        if i:
            d.line([(x - gap / 2, 400), (x - gap / 2, h - 60)], fill='#7d776b', width=1)
    return im.filter(ImageFilter.GaussianBlur(0.6))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    os.makedirs(sys.argv[1], exist_ok=True)
    typed().save(os.path.join(sys.argv[1], 'typed.png'))
    news().save(os.path.join(sys.argv[1], 'news.png'))
