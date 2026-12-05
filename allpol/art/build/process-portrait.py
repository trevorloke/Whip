"""Crop a downloaded Commons thumbnail to a 4:5 head-and-shoulders box, resize to 200x250 and
re-encode as a small JPEG with no metadata. Used by fetch-portraits.mjs (dev time only).

usage: python3 -I process-portrait.py SRC DEST   -> prints {"w":200,"h":250,"bytes":N}
"""
import json
import sys

from PIL import Image, ImageOps

W, H, MAX_BYTES = 200, 250, 20 * 1024


def main(src, dest):
    im = Image.open(src)
    im = ImageOps.exif_transpose(im)
    if im.mode not in ("RGB", "L"):
        bg = Image.new("RGB", im.size, (240, 236, 226))
        im = im.convert("RGBA")
        bg.paste(im, mask=im.split()[-1])
        im = bg
    im = im.convert("RGB")
    w, h = im.size
    target = W / H
    if w / h > target:
        # too wide (group shot or landscape): keep a centred column, slightly biased to the middle
        nw = int(h * target)
        left = (w - nw) // 2
        box = (left, 0, left + nw, h)
    else:
        # too tall (full-length or half-length portrait): keep the top part where the head is
        nh = int(w / target)
        top = int(min(h - nh, h * 0.04))
        box = (0, top, w, top + nh)
    im = im.crop(box).resize((W, H), Image.LANCZOS)
    for q in (72, 66, 60, 54, 48, 42, 36):
        im.save(dest, "JPEG", quality=q, optimize=True, progressive=True)
        size = __import__("os").path.getsize(dest)
        if size <= MAX_BYTES:
            break
    print(json.dumps({"w": W, "h": H, "bytes": size}))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
