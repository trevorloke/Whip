#!/usr/bin/env python3
"""The three picture treatments (style bible 2, section 6.1). Paths are arguments; nothing is read from the
directory a picture sits in. Run with -I when the picture is a download.

  python3 -I tools/art/treat.py grade     IN OUT.png [--crop x,y,w,h] [--width W] [--balance 0.5] [--grain 0] [--vignette 0.15] [--halation 0.55]
  python3 -I tools/art/treat.py fileprint IN OUT.png --eyes X,Y --head H [--size 512x640] [--border 0.04] [--grain 0.11] [--soften 0.45] [--tone frame|face]
  python3 -I tools/art/treat.py halftone  IN OUT.png --width W [--height H] [--crop x,y,w,h] [--pitch 5] [--angle 45] [--paper '#D9D2BE']

grade      The colour slide: one grade for every place, whatever its source. Levels, a half-way white balance and a
           common saturation bring the sources together; then halation, a little softness, the stock's three curves
           (blacks that never reach black, warm highlights, slate-blue shadows), muted dyes and a slight fall-off of
           light. Grain is a live layer in the game and is not baked (it doubles a plate's size): --grain is 0.
           --balance (default 0.5) is how far the average colour is pulled to grey: lower it for a frame that is
           mostly one colour by nature (a wide blue sky, a red chamber), or the balance paints a cast over it.
           --heal x,y,w,h,dx,dy (repeatable) covers a hair or a dust spot on a slide with the patch beside it;
           --heal x,y,w,h makes a lettered sign blank. Say so in the credit's changes. The halftone takes it too.
           --patch dx,dy[,f]/x,y/x,y/x,y... covers a shape that is not a box (its corners, in source pixels) with the
           picture dx,dy away (write --patch=-20,0/... with an equals sign when dx is below nought): use it where
           an edge beside the thing covered must stay whole. f (0.8) is how soft its
           edge is, in pixels: more, to lose a seam in a plain wall.
           --soften x,y,w,h,s blurs an oval (a face in a crowd) by s source pixels. Both serve the halftone too.
           --exposure E prints the whole frame E stops lighter (or darker, below nought); --burn Y,E holds back E
           stops more at the foot of the frame, coming in from the fraction Y of its height: for a room whose
           lower part is too bright to lay papers on.
           --crop cuts the frame first (source pixels), so the levels and the fall-off belong to the picture used.
fileprint  The file print: every portrait becomes the same object. A 4:5 crop with the eyes on the upper third
           (--eyes: the point between the eyes, as fractions of the source; --head: the height of the crop as a
           fraction of the source's height), panchromatic grey, one tone curve, light grain, a white border of 4 per
           cent. One channel. Write 512x640, then again with --size 256x320. --tone frame (the default)
           pulls the whole picture to one middle grey, which prints a dark face pale. --tone face sets the print by the
           skin just below the eyes, so that it is as dark in the print as it is in the picture, and lets the ground
           fall where it falls: use it for every library portrait.
halftone   A newspaper cut: a 45-degree round-dot screen worked out at four times the size and averaged down, an
           unsharp mask before screening, ink held between 5 and 92 per cent, dot gain and an uneven impression.
           Bake it at exactly twice the column width (--width 1200 for a 600 px column, 716 for a phone's 358) and
           never let a browser resize it. --glass R,G,B prints a colour photograph as if through a coloured glass on
           the lens (1,0,0 is red: warm things light, green and blue things dark), to part two colours that come out
           as one grey. --lift G opens the shadows before the screen (1 leaves them; 1.6 is a
           lot). --pitch is the dot spacing in baked pixels (5 is the tested value: an
           85-line screen on a cut about 2.8 inches wide baked at 1200). One channel, white paper: the page's stock
           shows through when the picture is multiplied over it. --paper bakes a flat stock colour in instead.

A source that carries a colour profile other than sRGB (Adobe RGB from a camera) is converted to sRGB as it is read.
Output is PNG (lossless): tools/art/import.mjs does the encoding. Needs numpy and Pillow only.
"""
import argparse
import io
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

LUMA = np.array([0.2126, 0.7152, 0.0722])


def blur(a, sigma):
    """Gaussian blur with mirrored edges, done in the frequency domain (fast for the wide blurs halation needs)."""
    if sigma <= 0:
        return a
    if a.ndim == 3:
        return np.stack([blur(a[..., i], sigma) for i in range(a.shape[2])], -1)
    pad = int(min(max(3 * sigma + 1, 2), min(a.shape) - 1))
    b = np.pad(a, pad, mode='reflect')
    ky = np.fft.fftfreq(b.shape[0])[:, None]
    kx = np.fft.rfftfreq(b.shape[1])[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (kx * kx + ky * ky))
    out = np.fft.irfft2(np.fft.rfft2(b) * g, s=b.shape)
    return out[pad:-pad, pad:-pad]


def to_srgb(im):
    """A photograph that carries another colour profile (many cameras write Adobe RGB) is brought to sRGB first,
    so its colours are the photographer's and not a duller reading of the same numbers."""
    icc = im.info.get('icc_profile')
    if not icc or im.mode not in ('RGB', 'RGBA', 'L'):
        return im
    try:
        from PIL import ImageCms
        src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        if 'srgb' in (ImageCms.getProfileDescription(src) or '').lower():
            return im
        out = ImageCms.profileToProfile(im.convert('RGB'), src, ImageCms.createProfile('sRGB'), outputMode='RGB')
        out.info.pop('icc_profile', None)
        return out
    except Exception:  # noqa: BLE001  (an unreadable profile: the numbers are taken as sRGB, as before)
        return im


def heal(im, spec):
    """Dust and hairs on a slide: x,y,w,h,dx,dy lays the patch at x+dx,y+dy over the mark at x,y with a soft edge.
    x,y,w,h alone fills the box with its own ground colour: a lettered sign made blank."""
    n = [int(round(float(v))) for v in spec.split(',')]
    x, y, w, h = n[:4]
    if len(n) == 4:
        a = np.asarray(im.crop((x, y, x + w, y + h)), float)
        ground = np.percentile(a.reshape(-1, 3), 30, axis=0)
        noise = np.random.default_rng(7).normal(0, 3.0, a.shape[:2])[..., None]
        patch = Image.fromarray(np.clip(ground + noise, 0, 255).astype('uint8'))
    else:
        patch = im.crop((x + n[4], y + n[5], x + n[4] + w, y + n[5] + h))
    edge = max(2, min(w, h) // 6)
    mask = Image.new('L', (w, h), 0)
    mask.paste(255, (edge, edge, w - edge, h - edge))
    im.paste(patch, (x, y), mask.filter(ImageFilter.GaussianBlur(edge / 2)))


def patch(im, spec):
    """dx,dy/x,y/x,y/x,y...: the shape with these corners is covered with the picture dx,dy away, its edge soft."""
    by, *corners = [[float(v) for v in p.split(',')] for p in spec.split('/')]
    dx, dy = int(round(by[0])), int(round(by[1]))
    edge = by[2] if len(by) > 2 else 0.8
    m = int(4 * edge) + 1
    xs, ys = zip(*corners)
    x0, y0, x1, y1 = int(min(xs)) - m, int(min(ys)) - m, int(max(xs)) + m + 1, int(max(ys)) + m + 1
    S = 4                                                                 # the shape is drawn at four times its size, so a slope has no steps
    mask = Image.new('L', ((x1 - x0) * S, (y1 - y0) * S), 0)
    ImageDraw.Draw(mask).polygon([((x - x0) * S, (y - y0) * S) for x, y in corners], fill=255)
    mask = mask.resize((x1 - x0, y1 - y0), Image.BOX).filter(ImageFilter.GaussianBlur(edge))
    im.paste(im.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy)), (x0, y0), mask)


def soften(im, spec):
    """x,y,w,h,s: an oval of the picture blurred by s pixels, its edge soft: a face in a crowd that is nobody's business."""
    x, y, w, h, s = [int(round(float(v))) for v in spec.split(',')]
    m = 3 * s
    box = (max(0, x - m), max(0, y - m), min(im.width, x + w + m), min(im.height, y + h + m))
    part = im.crop(box)
    mask = Image.new('L', part.size, 0)
    ImageDraw.Draw(mask).ellipse((x - box[0], y - box[1], x + w - box[0], y + h - box[1]), fill=255)
    im.paste(part.filter(ImageFilter.GaussianBlur(s)), box[:2], mask.filter(ImageFilter.GaussianBlur(max(1, min(w, h) / 16))))


def load(path, width=None, crop=None, height=None, heals=(), patches=(), softened=()):
    im = Image.open(path)
    im.load()
    im = to_srgb(im).convert('RGB')
    for spec in heals or ():
        heal(im, spec)
    for spec in patches or ():
        patch(im, spec)
    for spec in softened or ():
        soften(im, spec)
    if crop:
        x, y, w, h = [int(round(v)) for v in crop]
        if x < 0 or y < 0 or w <= 0 or h <= 0 or x + w > im.width or y + h > im.height:
            raise SystemExit('%s is %dx%d: the crop %d,%d,%d,%d lies outside it' % (path, im.width, im.height, x, y, w, h))
        im = im.crop((x, y, x + w, y + h))
    if width and width != im.width or height:
        if width > im.width or (height or 0) > im.height:
            raise SystemExit('%s is %dx%d px: it is not enlarged to %dx%s' % (path, im.width, im.height, width, height or ''))
        box = None
        if height:                                                        # an exact size: trim evenly to its shape
            w = min(im.width, im.height * width / height); h = w * height / width
            box = ((im.width - w) / 2, (im.height - h) / 2, (im.width + w) / 2, (im.height + h) / 2)
        im = im.resize((width, height or round(im.height * width / im.width)), Image.LANCZOS, box=box)
    return np.asarray(im, float) / 255


def luma(a):
    return a @ LUMA


def curve(x, pts):
    xs, ys = zip(*pts)
    return np.interp(x, xs, ys)


def save(a, path, grey=False):
    px = (np.clip(a, 0, 1) * 255).round().astype(np.uint8)
    Image.fromarray(px, 'L' if grey else 'RGB').save(path, optimize=True)


# ---------------------------------------------------------------- the colour slide
def grade(a, seed=1979, grain=0.0, halation=0.55, vignette=0.15, balance=0.5, exposure=0.0, burn=None):
    h, w, _ = a.shape
    rng = np.random.default_rng(seed)
    # 1. bring every source to the same starting point: levels, half-way grey-world balance, common saturation
    lo, hi = np.percentile(luma(a), [0.6, 99.4])
    a = np.clip((a - lo) / max(hi - lo, 1e-3), 0, 1)
    means = a.reshape(-1, 3).mean(0)
    a = np.clip(a * (1 + balance * (means.mean() / np.maximum(means, 1e-3) - 1))[None, None, :], 0, 1)
    L = luma(a)[..., None]
    sat = np.abs(a - L).mean()
    a = np.clip(L + (a - L) * np.clip(0.085 / max(sat, 1e-3), 0.55, 1.25), 0, 1)
    lin = a ** 2.2
    if exposure or burn:                                         # printed lighter or darker, and the foot of the frame held back
        stops = np.full(h, float(exposure))
        if burn:
            t = np.clip((np.arange(h) / max(h - 1, 1) - burn[0]) / max(1 - burn[0], 1e-3), 0, 1)
            stops = stops - burn[1] * t * t * (3 - 2 * t)
        lin = lin * (2.0 ** stops)[:, None, None]
    # 2. halation: bright light scatters back through the film base and exposes the red layer round the highlights
    hot = np.clip((luma(lin) - 0.55) / 0.45, 0, 1) ** 2
    glow = blur(hot, w * 0.012) * 0.7 + blur(hot, w * 0.004) * 0.3
    lin = lin + glow[..., None] * np.array([1.0, 0.33, 0.10])[None, None, :] * halation
    lin = lin + blur(hot, w * 0.03)[..., None] * 0.06            # bloom from the lens, neutral and wide
    a = np.clip(lin, 0, 4) ** (1 / 2.2)
    # 3. what a lens and film of the time resolved
    a = blur(a, w / 1280 * 0.75)
    # 4. the stock: a toe that never reaches black, a long shoulder, warm highlights, slate-blue shadows
    r = curve(a[..., 0], [(0, 0.055), (0.12, 0.13), (0.30, 0.31), (0.55, 0.62), (0.78, 0.86), (1.0, 0.965), (1.6, 0.99)])
    g = curve(a[..., 1], [(0, 0.060), (0.12, 0.135), (0.30, 0.30), (0.55, 0.585), (0.78, 0.82), (1.0, 0.94), (1.6, 0.97)])
    b = curve(a[..., 2], [(0, 0.075), (0.12, 0.15), (0.30, 0.29), (0.55, 0.52), (0.78, 0.73), (1.0, 0.86), (1.6, 0.90)])
    a = np.stack([r, g, b], -1)
    M = np.array([[1.06, -0.04, -0.02], [-0.03, 1.00, 0.03], [-0.02, 0.08, 0.94]])   # dye crosstalk: muted, greens lean olive
    a = np.clip(a @ M.T, 0, 1)
    L = luma(a)[..., None]
    a = L + (a - L) * 0.90
    # 5. grain, only when asked for: clumped, strongest in the mid-tones
    if grain > 0:
        def gn():
            return blur(rng.normal(size=(h, w)), w / 1280 * 0.75) * 1.9 + blur(rng.normal(size=(h, w)), w / 1280 * 1.8) * 1.2
        amp = grain * (0.35 + 1.0 * (4 * L * (1 - L)))
        a = a + amp * (gn()[..., None] * 0.75 + np.stack([gn(), gn(), gn()], -1) * 0.30)
    # 6. light falls off towards the corners
    if vignette > 0:
        yy, xx = np.mgrid[0:h, 0:w]
        rr = ((xx / w - 0.5) ** 2 + ((yy / h - 0.5) * h / w) ** 2) / (0.25 + 0.25 * (h / w) ** 2)
        a = a * (1 - vignette * rr ** 1.3)[..., None]
    return np.clip(a, 0, 1)


# ---------------------------------------------------------------- the file print
def portrait_box(W, H, eyes, head, ratio=0.8):
    """The 4:5 box of height head*H that puts the eyes a third of the way down, kept inside the picture."""
    h = min(head * H, H)
    w = h * ratio
    if w > W:
        w = float(W)
        h = w / ratio
    x0 = min(max(eyes[0] * W - w / 2, 0), W - w)
    y0 = min(max(eyes[1] * H - h / 3, 0), H - h)
    return int(round(x0)), int(round(y0)), int(round(x0 + w)), int(round(y0 + h))


def fileprint(im, size=(512, 640), border=0.04, grain=0.11, seed=7, soften=0.45, eyes=None):
    W, H = size
    b = int(round(border * W))
    inner = (W - 2 * b, H - 2 * b)
    rgb = np.asarray(im.convert('RGB').resize(inner, Image.LANCZOS)).astype(float) / 255.0
    g = rgb[..., 0] * 0.38 + rgb[..., 1] * 0.50 + rgb[..., 2] * 0.12     # panchromatic film: skin prints light
    lo, hi = np.percentile(g, 1.5), np.percentile(g, 99.0)
    g = np.clip((g - lo) / max(hi - lo, 1e-3), 0, 1)
    if eyes is None:
        med = np.median(g)
        g = g ** np.clip(np.log(0.46) / np.log(max(med, 1e-3)), 0.6, 1.7)    # one paper grade: every median to the same grey
    else:                                                                    # the paper grade that prints the skin as it is
        x, y = eyes[0] * inner[0], eyes[1] * inner[1]
        cheeks = np.s_[int(y + 0.03 * inner[1]):int(y + 0.19 * inner[1]), int(max(0, x - 0.13 * inner[0])):int(x + 0.13 * inner[0])]
        want = np.percentile(np.asarray(im.convert('L').resize(inner, Image.LANCZOS))[cheeks], 55) / 255.0
        y = np.clip((want - 0.035) / 0.925, 0.02, 0.98)
        before = 0.5 * (1 - np.sin(3 * np.arcsin(0.5 - y)))                  # the tone curve below, backwards
        g = g ** np.clip(np.log(before) / np.log(np.clip(np.percentile(g[cheeks], 55), 1e-3, 0.999)), 0.4, 3.0)
    g = 0.5 - np.sin(np.arcsin(1 - 2 * g) / 3)                           # the tone curve
    g = 0.035 + g * 0.925                                                # a print reaches neither black nor white
    scale = inner[0] / 216.0                                             # the softening and grain were set on a 256 px print
    g = blur(g, soften * scale)                                          # 0.45 for a real photograph; a generated face needs more (tools/art/localgen.json)
    rng = np.random.default_rng(seed)
    n = blur(rng.normal(0, 1, g.shape), 0.6 * scale)
    n = n / max(n.std(), 1e-6) * 0.074                                   # the deviation the tested recipe gave
    g = np.clip(g + n * grain * (1 - np.abs(2 * g - 1) ** 2), 0, 1)       # light grain, strongest in the mid-tones
    out = np.full((H, W), 0.955)                                         # the border: the print's own paper white
    out[b:b + inner[1], b:b + inner[0]] = g
    return out


# ---------------------------------------------------------------- the halftone
def halftone(a, pitch=5.0, angle=45.0, seed=7, lift=1.0, glass=None):
    """AM halftone of an RGB picture. Returns the ink coverage, 0 to 1, at the picture's own size."""
    S = 4
    h, w, _ = a.shape
    rng = np.random.default_rng(seed)
    L = a @ (np.array(glass) / sum(glass)) if glass else luma(a)
    lo, hi = np.percentile(L, [1, 99])
    L = np.clip((L - lo) / max(hi - lo, 1e-3), 0, 1) ** (1 / lift)
    L = L + 0.6 * (L - blur(L, pitch * 0.8))                              # the engraver's unsharp mask
    L = np.clip(L, 0, 1) ** 0.85
    want = 0.05 + 0.87 * (1 - L)                                          # newsprint holds roughly 5 to 92 per cent
    # the spot function is not evenly distributed, so thresholds are taken on its rank over one period
    k = np.arange(256) / 256.0
    cdf = np.sort((0.5 + 0.25 * (np.cos(2 * np.pi * k)[None, :] + np.cos(2 * np.pi * k)[:, None])).ravel())
    t = np.radians(angle)
    ct, st = np.cos(t), np.sin(t)
    ink = np.empty((h, w))
    xs = (np.arange(w * S) + 0.5)[None, :]
    step = 48                                                            # rows at a time, to keep the memory small
    for y0 in range(0, h, step):
        y1 = min(h, y0 + step)
        ys = (np.arange(y0 * S, y1 * S) + 0.5)[:, None]
        u = (xs * ct + ys * st) / (pitch * S)
        v = (-xs * st + ys * ct) / (pitch * S)
        spot = 0.5 + 0.25 * (np.cos(2 * np.pi * u) + np.cos(2 * np.pi * v))   # round dots, a checkerboard at half tone, round holes in the shadows
        rank = np.searchsorted(cdf, spot) / len(cdf)
        big = np.repeat(np.repeat(want[y0:y1], S, 0), S, 1)
        ink[y0:y1] = (rank > 1 - big).reshape(y1 - y0, S, w, S).mean((1, 3))
    ink = np.clip(blur(ink, 0.55) * 1.12, 0, 1)                           # the press: dot gain
    mott = 0.86 + 0.14 * np.clip(0.5 + blur(rng.normal(size=(h, w)), 1.2) * 1.6, 0, 1)   # an uneven impression
    return ink * mott


def hexrgb(s):
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def pair(s, sep=','):
    return [float(x) for x in s.split(sep)]


def main(argv=None):
    ap = argparse.ArgumentParser(description='The colour slide, the file print and the halftone.')
    sub = ap.add_subparsers(dest='mode', required=True)
    g = sub.add_parser('grade')
    g.add_argument('src'); g.add_argument('dst')
    g.add_argument('--width', type=int); g.add_argument('--grain', type=float, default=0.0)
    g.add_argument('--vignette', type=float, default=0.15); g.add_argument('--halation', type=float, default=0.55)
    g.add_argument('--seed', type=int, default=1979)
    g.add_argument('--crop', help='x,y,w,h in source pixels: the part to grade (cut before anything is measured)')
    g.add_argument('--heal', action='append', help='x,y,w,h,dx,dy in source pixels: cover a hair or a dust spot with the patch dx,dy away')
    g.add_argument('--balance', type=float, default=0.5, help='how far to pull the average colour to grey (0 to 1)')
    g.add_argument('--exposure', type=float, default=0.0, help='stops lighter (or darker, below nought) for the whole frame')
    g.add_argument('--burn', help='Y,E: E stops darker at the foot of the frame, coming in from the fraction Y of its height')
    f = sub.add_parser('fileprint')
    f.add_argument('src'); f.add_argument('dst')
    f.add_argument('--eyes', required=True, help='x,y of the point between the eyes, fractions of the source')
    f.add_argument('--head', type=float, required=True, help='height of the crop as a fraction of the source height')
    f.add_argument('--size', default='512x640'); f.add_argument('--border', type=float, default=0.04)
    f.add_argument('--grain', type=float, default=0.11); f.add_argument('--seed', type=int, default=7)
    f.add_argument('--soften', type=float, default=0.45, help='blur in px on a 256 px print; 0.45 for a real photograph')
    f.add_argument('--tone', choices=['frame', 'face'], default='frame', help='frame: one middle grey for every print; face: the skin prints as dark as it is in the picture')
    t = sub.add_parser('halftone')
    t.add_argument('src'); t.add_argument('dst')
    t.add_argument('--width', type=int, required=True); t.add_argument('--height', type=int, help='with --width, the exact size: the picture is trimmed evenly to that shape')
    t.add_argument('--crop', help='x,y,w,h in source pixels: the part to print (cut before anything is measured)'); t.add_argument('--heal', action='append', help='as for grade'); t.add_argument('--pitch', type=float, default=5.0)
    t.add_argument('--angle', type=float, default=45.0); t.add_argument('--paper'); t.add_argument('--seed', type=int, default=7)
    t.add_argument('--lift', type=float, default=1.0, help='opens the shadows before the screen: 1 leaves them as they are')
    t.add_argument('--glass', help='R,G,B: how much each colour counts in the grey (default: as the eye sees it)')
    for p in (g, t):
        p.add_argument('--patch', action='append', help='dx,dy/x,y/x,y/x,y... in source pixels: cover this shape with the picture dx,dy away')
        p.add_argument('--soften', action='append', help='x,y,w,h,s in source pixels: blur this oval by s')
    o = ap.parse_args(argv)

    if o.mode == 'grade':
        out = grade(load(o.src, o.width, [float(v) for v in o.crop.split(',')] if o.crop else None, heals=o.heal, patches=o.patch, softened=o.soften), seed=o.seed, grain=o.grain, halation=o.halation, vignette=o.vignette, balance=o.balance,
                    exposure=o.exposure, burn=pair(o.burn) if o.burn else None)
        save(out, o.dst)
    elif o.mode == 'fileprint':
        im = Image.open(o.src)
        im.load()
        size = tuple(int(x) for x in o.size.split('x'))
        if abs(size[0] / size[1] - 0.8) > 0.01:
            raise SystemExit('a file print is 4:5')
        box = portrait_box(im.width, im.height, pair(o.eyes), o.head)
        ex, ey = pair(o.eyes)
        in_crop = ((ex * im.width - box[0]) / (box[2] - box[0]), (ey * im.height - box[1]) / (box[3] - box[1]))
        out = fileprint(im.crop(box), size=size, border=o.border, grain=o.grain, seed=o.seed, soften=o.soften, eyes=in_crop if o.tone == 'face' else None)
        save(out, o.dst, grey=True)
        print('crop %d,%d to %d,%d of %dx%d' % (box + (im.width, im.height)))
    else:
        ink = halftone(load(o.src, o.width, [float(v) for v in o.crop.split(',')] if o.crop else None, o.height, o.heal, o.patch, o.soften), pitch=o.pitch, angle=o.angle, seed=o.seed, lift=o.lift, glass=pair(o.glass) if o.glass else None)
        if o.paper:
            paper, inkc = hexrgb(o.paper), np.array([0.105, 0.10, 0.11])
            out = paper[None, None, :] * (1 - ink[..., None] * 0.93) + inkc[None, None, :] * ink[..., None] * 0.93
            save(out, o.dst)
        else:
            out = 1 - ink * 0.90                                          # white paper, ink that is not quite black
            save(out, o.dst, grey=True)
    print('%s %s %dx%d' % (o.mode, o.dst, out.shape[1], out.shape[0]))
    return 0


if __name__ == '__main__':
    sys.exit(main())
