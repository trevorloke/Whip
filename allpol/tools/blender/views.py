#!/usr/bin/env python3
"""The three real photographs of the Hill that stand behind the glass, cut and brought to the light of the hour.

usage: python3 -I tools/blender/views.py ASSETS_GEN DUSK_PHOTO.jpg OUT_DIR

ASSETS_GEN   allpol/assets/gen: the morning view is the delivered title-hill plate, the night view title-hill-night
             (their own photographs, authors and licences are in their records)
DUSK_PHOTO   "View of Centre Block Parliament Hill (41319835131).jpg", Shawn Kent, CC BY 2.0, as Wikimedia's 1920 px
             copy, fetched with tools/art/commons_import.py. Only its upper part is used: the sky, the tower and the
             building above the lamps. Its processed teal is turned back to the blue of the hour.
Needs Pillow with AVIF. Nothing is painted, moved or added.
"""
import glob
import os
import sys

import numpy as np
from PIL import Image


def main(gen, dusk, out):
    os.makedirs(out, exist_ok=True)
    for name, slot in (('morning', 'title-hill'), ('night', 'title-hill-night')):
        f = glob.glob(os.path.join(gen, f'{slot}-1920.*.avif'))
        if len(f) != 1:
            sys.exit(f'{slot}: no 1920 px file in {gen}')
        Image.open(f[0]).convert('RGB').save(os.path.join(out, name + '.png'))
    im = Image.open(dusk).convert('RGB')
    w = im.width
    im = im.crop((0, 0, w, round(w * 0.745)))
    a = np.asarray(im, np.float32) / 255
    m = np.array([[0.80, 0.14, 0.00], [0.08, 0.74, 0.02], [0.02, 0.18, 0.86]], np.float32)
    a = np.clip(a @ m.T, 0, 1)
    Image.fromarray((a * 255).round().astype(np.uint8)).save(os.path.join(out, 'dusk.png'))


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
