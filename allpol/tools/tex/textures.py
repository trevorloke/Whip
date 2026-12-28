#!/usr/bin/env python3
"""The nine material tiles (style bible 2, section 4), made from noise alone: no outside image.

usage: python3 tools/tex/textures.py OUT_DIR [--only id,id] [--sheets]

Writes one PNG master per tile into OUT_DIR (a scratch directory, never the repository) and, with --sheets,
a 2 by 2 sheet of each (<id>-sheet.png) for looking at the seams. tools/tex/build.mjs runs this script and
encodes the masters into assets/tex/ with their records.

Every field is periodic (noise filtered in the frequency domain, blurs that wrap), so a tile repeats without
a seam. Every tile has its own seed, so the output is the same on every run. Needs numpy and Pillow only.

  paper-fine, paper-newsprint, paper-card, paper-kraft, paper-carbon
      neutral, near-white grey: multiplied over a stock colour. Never darker than white by more than
      3 per cent of luminance (4 for newsprint), so the contrast of type on the stock is untouched.
  leather-green   the desk. Its average is the daylight desk token #1E3A2B.
  wood-walnut     the edge band on wide screens; the grain runs down the tile.
  metal-brass     brushed brass between #B8923F and #C9A24A, the range the cut letters were tested on.
  film-grain      256 px, mean grey, for the live grain layer over stage plates.
"""
import os
import sys

import numpy as np
from PIL import Image

N = 512


# ---------------------------------------------------------------- periodic building blocks
def fnoise(n, beta=1.0, ax=1.0, ay=1.0, lo=0.0, hi=1e9, seed=0, angle=0.0):
    """Periodic 1/f^beta noise, n x n, mean 0 and deviation 1. ax and ay stretch it; angle (degrees) turns the
    stretch; lo and hi limit the band (cycles per tile)."""
    r = np.random.default_rng(seed)
    kx = np.fft.fftfreq(n)[None, :] * n
    ky = np.fft.fftfreq(n)[:, None] * n
    t = np.radians(angle)
    u = (kx * np.cos(t) + ky * np.sin(t)) * ax
    v = (-kx * np.sin(t) + ky * np.cos(t)) * ay
    f = np.sqrt(u * u + v * v)
    f0 = np.sqrt(kx * kx + ky * ky)
    amp = np.where(f > 0, 1.0 / np.maximum(f, 1e-6) ** beta, 0.0)
    amp = amp * (f0 >= lo) * (f0 <= hi)
    spec = amp * np.exp(2j * np.pi * r.random((n, n)))
    out = np.fft.ifft2(spec).real
    out -= out.mean()
    s = out.std()
    return out / s if s > 0 else out


def blur(a, sigma):
    """A Gaussian blur that wraps round the tile (done in the frequency domain)."""
    if sigma <= 0:
        return a
    n0, n1 = a.shape
    ky = np.fft.fftfreq(n0)[:, None]
    kx = np.fft.fftfreq(n1)[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (kx * kx + ky * ky))
    return np.fft.ifft2(np.fft.fft2(a) * g).real


def light(h, strength=1.0, az=135.0, el=45.0):
    """Lambert shading of a periodic height field, about 0. az 135 is a light from the upper left."""
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    nz = 1.0 / np.sqrt(gx * gx + gy * gy + 1)
    nx, ny = -gx * nz, -gy * nz
    a, e = np.radians(az), np.radians(el)
    lx, ly, lz = np.cos(e) * np.cos(a), -np.cos(e) * np.sin(a), np.sin(e)
    return (nx * lx + ny * ly + nz * lz) - lz


def rgb(hexs):
    hexs = hexs.lstrip('#')
    return np.array([int(hexs[i:i + 2], 16) for i in (0, 2, 4)], float) / 255.0


def mix(c0, c1, t):
    return c0[None, None, :] * (1 - t[..., None]) + c1[None, None, :] * t[..., None]


def unit(a, p=0.5):
    """Scale a field to 0..1 between its p and 100-p percentiles."""
    lo, hi = np.percentile(a, [p, 100 - p])
    return np.clip((a - lo) / max(hi - lo, 1e-9), 0, 1)


def worley(n, cells, seed, warp=None):
    """Distance to the nearest and second-nearest of a jittered grid of points, periodic. Returns (f1, f2) in pixels."""
    r = np.random.default_rng(seed)
    cs = n / cells
    px = (np.arange(cells)[None, :] + r.random((cells, cells))) * cs
    py = (np.arange(cells)[:, None] + r.random((cells, cells))) * cs
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    if warp is not None:
        xx = xx + warp[0]
        yy = yy + warp[1]
    cx = np.floor(xx / cs).astype(int)
    cy = np.floor(yy / cs).astype(int)
    f1 = np.full((n, n), 1e9)
    f2 = np.full((n, n), 1e9)
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            jx, jy = cx + dx, cy + dy
            qx = px[jy % cells, jx % cells] + (jx // cells) * n
            qy = py[jy % cells, jx % cells] + (jy // cells) * n
            d = np.hypot(xx - qx, yy - qy)
            nf1 = np.minimum(f1, d)
            f2 = np.minimum(f2, np.maximum(f1, d))
            f1 = nf1
    return f1, f2


# ---------------------------------------------------------------- papers: neutral multiply tiles
def paper_tile(d, limit):
    """Turn a darkening field (any scale, larger is darker) into a grey tile between 1 - limit and 1."""
    d = unit(d, 0.2)
    return 1.0 - d * limit


def paper_fine(n):
    """Bond: fine fibre at two scales and the faint cloud seen when a sheet is held to the light."""
    cloud = fnoise(n, 1.7, lo=3, hi=14, seed=101)
    fibre = sum(fnoise(n, 0.9, ax=1.0, ay=7.0, lo=10, hi=150, seed=110 + i, angle=a) for i, a in enumerate((8, 52, 97, 143)))
    tooth = fnoise(n, 0.15, lo=n / 7, seed=120)
    relief = light(blur(fibre * 0.5 + tooth * 0.5, 0.7), 0.5)
    return paper_tile(cloud * 0.55 + fibre * 0.22 + tooth * 0.20 - relief * 7.0, 0.024)


def paper_newsprint(n):
    """Newsprint: coarse groundwood fibre, uneven formation, sparse dark flecks."""
    cloud = fnoise(n, 1.5, lo=3, hi=22, seed=201)
    fibre = sum(fnoise(n, 0.8, ax=1.0, ay=10.0, lo=6, hi=110, seed=210 + i, angle=a) for i, a in enumerate((0, 31, 64, 101, 139, 166)))
    tooth = fnoise(n, 0.1, lo=n / 9, seed=220)
    r = np.random.default_rng(230)
    fl = np.zeros((n, n))
    k = 150
    fl[r.integers(0, n, k), r.integers(0, n, k)] = 0.35 + 0.65 * r.random(k)
    fleck = np.maximum(blur(fl, 0.75) * 7.0, blur(fl * (fl > 0.8), 1.5) * 16.0)
    d = unit(cloud * 0.50 + fibre * 0.36 + tooth * 0.26, 0.3) * 0.62 + np.clip(fleck, 0, 1) * 0.38
    return 1.0 - np.clip(d, 0, 1) * 0.033


def paper_card(n):
    """Index card: smooth, close formation and the faint streaks the calender rolls leave down the sheet."""
    cloud = fnoise(n, 1.8, lo=3, hi=12, seed=301)
    streak = fnoise(n, 0.6, ax=1.0, ay=60.0, lo=14, hi=170, seed=310, angle=90)
    tooth = fnoise(n, 0.2, lo=n / 5, seed=320)
    return paper_tile(cloud * 0.42 + streak * 0.30 + tooth * 0.26, 0.022)


def paper_kraft(n):
    """Manila and kraft: long fibres lying mostly one way, slight banding from the wire."""
    cloud = fnoise(n, 1.6, lo=3, hi=12, seed=401)
    long1 = fnoise(n, 1.0, ax=1.0, ay=26.0, lo=3, hi=150, seed=410, angle=4)
    long2 = fnoise(n, 1.0, ax=1.0, ay=18.0, lo=3, hi=150, seed=411, angle=-9)
    cross = fnoise(n, 0.9, ax=1.0, ay=9.0, lo=8, hi=120, seed=412, angle=78)
    yy = np.arange(n)[:, None] / n * np.ones((1, n))
    band = 0.5 + 0.5 * np.cos(2 * np.pi * (yy * 9 + fnoise(n, 2.0, lo=2, hi=6, seed=420) * 0.16))
    tooth = fnoise(n, 0.15, lo=n / 8, seed=430)
    return paper_tile(cloud * 0.42 + long1 * 0.34 + long2 * 0.26 + cross * 0.14 + band * 0.20 + tooth * 0.16, 0.024)


def paper_carbon(n):
    """Carbon copy: thin, fine-grained tissue with the faint smudges left where a hand and a platen pressed."""
    grain = fnoise(n, 0.25, lo=n / 10, seed=501)
    cloud = fnoise(n, 1.8, lo=3, hi=12, seed=510)
    press = unit(fnoise(n, 2.0, lo=3, hi=9, seed=520)) ** 2
    drag = fnoise(n, 0.9, ax=1.0, ay=24.0, lo=8, hi=90, seed=530, angle=88)
    return paper_tile(grain * 0.40 + cloud * 0.30 + press * 1.1 + drag * 0.16, 0.024)


# ---------------------------------------------------------------- leather, wood, brass, grain
def leather_green(n):
    """Desk leather: pebble grain from cell boundaries at two sizes, hair-fine creases, a soft sheen, slow wear.
    The average of the finished tile is the daylight desk token."""
    target = rgb('#1E3A2B')
    w1 = fnoise(n, 1.6, lo=2, hi=30, seed=601) * 2.6
    w2 = fnoise(n, 1.6, lo=2, hi=30, seed=602) * 2.6
    f1, f2 = worley(n, 64, 610, warp=(w1, w2))          # the pebble, about 8 px across
    edge = f2 - f1
    pebble = 1 - np.exp(-edge / 1.7)
    g1, g2 = worley(n, 128, 620, warp=(w2 * 0.5, w1 * 0.5))   # a second, finer pebble inside the first
    fine = 1 - np.exp(-(g2 - g1) / 1.1)
    # creases: a few long, wandering hairlines where the hide has flexed
    c = np.zeros((n, n))
    for i, ang in enumerate((24, 118)):
        ridge = np.abs(fnoise(n, 1.9, ax=1.0, ay=5.0, lo=2, hi=18, seed=630 + i, angle=ang))
        c += np.exp(-ridge / 0.022) * unit(fnoise(n, 1.6, lo=3, hi=12, seed=640 + i)) ** 2
    crease = np.clip(blur(c, 0.6), 0, 1)
    swell = fnoise(n, 1.9, lo=3, hi=12, seed=650)
    h = blur(pebble, 0.9) * 1.0 + blur(fine, 0.6) * 0.30 - crease * 0.40 + swell * 0.10 + fnoise(n, 0.2, lo=n / 6, seed=660) * 0.025
    diff = light(h, 1.25, az=135, el=42)
    spec = np.clip(light(h, 1.25, az=135, el=64) + 0.045, 0, 1) ** 3
    wear = fnoise(n, 1.6, lo=3, hi=14, seed=670)       # nothing slower than a third of the tile: a slow blotch shows as a repeat
    shade = 1 + diff * 1.05 - (1 - pebble) * 0.20 - crease * 0.14 + wear * 0.022
    img = target[None, None, :] * shade[..., None]
    img += (spec * 9.0)[..., None] * np.array([0.80, 1.0, 0.86])[None, None, :] * 0.05
    img = np.clip(img, 0, 1)
    # bring the average exactly onto the token (in sRGB, which is what a contrast check reads)
    for _ in range(4):
        img = np.clip(img * (target / img.reshape(-1, 3).mean(0))[None, None, :], 0, 1)
    return img


def wood_walnut(n):
    """Walnut, quarter-sawn: straight, close growth rings running down the tile, streaky figure, open pores, a satin sheen."""
    dark, mid, lite = rgb('#24140B'), rgb('#4A2C1B'), rgb('#74492B')
    xx = np.arange(n)[None, :] / n * np.ones((n, 1))
    wander = fnoise(n, 2.2, ax=7.0, ay=1.0, lo=0.5, hi=24, seed=701, angle=90)     # long down the tile
    field = xx * 7.0 + wander * 0.85 + fnoise(n, 2.4, ax=3.0, ay=1.0, lo=1, hi=6, seed=702, angle=90) * 0.55   # seven rings across, uneven: periodic
    ring = field - np.floor(field)
    late = np.clip((ring - 0.5) / 0.5, 0, 1) ** 2.4 * 0.6 + np.exp(-ring / 0.07) * 0.4
    early = 0.5 + 0.5 * np.sin(ring * np.pi)
    fig = fnoise(n, 1.5, ax=14.0, ay=1.0, lo=1, hi=70, seed=710, angle=90)
    streak = fnoise(n, 1.0, ax=40.0, ay=1.0, lo=6, hi=200, seed=715, angle=90)
    pores = np.clip((fnoise(n, 0.3, ax=30.0, ay=1.0, lo=n / 9, seed=720, angle=90) - 1.15) * 1.5, 0, 1)
    cloud = fnoise(n, 2.0, lo=1, hi=4, seed=730)
    t = np.clip(0.50 + early * 0.09 - late * 0.26 + fig * 0.11 + streak * 0.05 + cloud * 0.04, 0, 1)
    img = np.where((t < 0.5)[..., None], mix(dark, mid, np.clip(t * 2, 0, 1)), mix(mid, lite, np.clip(t * 2 - 1, 0, 1)))
    img = img * (1 - pores * 0.42)[..., None]
    h = -pores * 0.8 + blur(late, 1.5) * 0.06 + fnoise(n, 0.5, ax=20, ay=1, lo=20, seed=740, angle=90) * 0.05
    sheen = light(blur(h, 0.6), 1.2, az=160, el=50)
    return np.clip(img * (1 + sheen * 0.32)[..., None], 0, 1)


def metal_brass(n):
    """Brushed brass: long scratches across the tile and a slow clouding, held between the two tested plate colours
    so that cut letters (#1F1606) keep the contrast they were measured at."""
    lo_c, hi_c = rgb('#B8923F'), rgb('#C9A24A')
    b1 = fnoise(n, 0.9, ax=1.0, ay=90.0, lo=2, seed=801, angle=90)
    b2 = fnoise(n, 0.4, ax=1.0, ay=34.0, lo=n / 8, seed=802, angle=90)
    b3 = fnoise(n, 0.6, ax=1.0, ay=150.0, lo=8, hi=120, seed=803, angle=90)
    cloud = fnoise(n, 2.0, lo=2, hi=6, seed=810)
    x = b1 * 0.50 + b2 * 0.42 + b3 * 0.36 + cloud * 0.16
    t = 0.5 + 0.5 * np.tanh(x * 1.15)                                    # soft shoulders: no pixel leaves the range
    return mix(lo_c, hi_c, t)


def film_grain(n=256):
    """Film grain for the live layer: clumped luminance grain about mid grey."""
    fine = fnoise(n, 0.0, lo=n / 5, seed=901)
    clump = fnoise(n, 0.35, lo=n / 22, hi=n / 3, seed=902)
    g = fine * 0.55 + clump * 0.75
    g = g / g.std()
    return np.clip(0.5 + g * 0.105, 0, 1)


TILES = {
    'paper-fine': lambda: paper_fine(N),
    'paper-newsprint': lambda: paper_newsprint(N),
    'paper-card': lambda: paper_card(N),
    'paper-kraft': lambda: paper_kraft(N),
    'paper-carbon': lambda: paper_carbon(N),
    'leather-green': lambda: leather_green(N),
    'wood-walnut': lambda: wood_walnut(N),
    'metal-brass': lambda: metal_brass(N),
    'film-grain': lambda: film_grain(256),
}


def to_image(a, seed):
    """8-bit image with a fixed half-level dither so slow fields do not band."""
    d = np.random.default_rng(seed).random(a.shape) - 0.5
    px = np.clip((np.clip(a, 0, 1) * 255 + d).round(), 0, 255).astype(np.uint8)
    return Image.fromarray(px, 'L' if px.ndim == 2 else 'RGB')


def main(argv):
    only, sheets, args = None, False, []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--sheets':
            sheets = True
        elif a == '--only' and i + 1 < len(argv):
            i += 1
            only = argv[i].split(',')
        elif a.startswith('--'):
            sys.stderr.write('unknown option %s\n' % a)
            return 2
        else:
            args.append(a)
        i += 1
    if len(args) != 1 or (only and any(n not in TILES for n in only)):
        sys.stderr.write(__doc__)
        return 2
    out = args[0]
    os.makedirs(out, exist_ok=True)
    for k, (name, fn) in enumerate(TILES.items()):
        if only and name not in only:
            continue
        a = fn()
        if name.startswith('paper-'):
            floor = 0.96 if name == 'paper-newsprint' else 0.97
            a = np.clip(a, floor + 2.5 / 255, 1.0)       # the dither and the encoder must not cross the limit
        im = to_image(a, 1979 + k)
        im.save(os.path.join(out, name + '.png'), optimize=True)
        if sheets:
            w, h = im.size
            sh = Image.new(im.mode, (w * 2, h * 2))
            for x in (0, w):
                for y in (0, h):
                    sh.paste(im, (x, y))
            sh.save(os.path.join(out, name + '-sheet.png'))
        print('%s %dx%d' % (name, im.size[0], im.size[1]))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
