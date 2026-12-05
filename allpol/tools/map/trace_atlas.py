"""Trace riding polygons from the Atlas of Canada sheet MCR 4020 ("Canada - The 31st Parliament", 1980).

Stage 1 of the AllPol riding-map pipeline (stage 2 is build-map.mjs). Run it with an isolated interpreter:

    python3 -I allpol/tools/map/trace_atlas.py SHEET.jpg allpol/tools/map/frames-mcr4020.json \
        allpol/tools/map/seeds-1976ro.json OUT_DIR [--data allpol/data] [--debug] [--only national,toronto]

SHEET.jpg is the 6935x5360 scan `mcr4020.jpg_orig` (see fetch-source.sh). Needs numpy, opencv-python-headless,
scikit-image, scipy and rasterio (see requirements.txt). The scan is untrusted data: this script only reads its
pixels. --data is the directory holding riding-ids-1976ro.json and ridings-1979.json (default: ../../data next to
this script); the sheet is coloured by the 1979 winner, so each riding may only take land of its winner's colour.

How it works, per frame (the national map and the 20 urban insets):
1. Median-filter the scan, then class each pixel by hue: party fill (land), water (white), foreign land (pale
   grey-green) or separator (black riding boundaries, coastlines, text). The insets hatch their urban areas, which
   darkens the fill and shifts its hue (hatched Liberal red reads orange), so hatched pixels get their own hue cuts.
2. Each seed is moved off the printed map code to the nearest pixel of its riding's 1979 colour (3 px clear of other
   pixels if possible, else 1 px, so seeds on thin strips stay on them).
3. Markers: on the national map a colour region holding seeds of one riding only is that riding's marker; otherwise
   (and always in the dense insets) each seed is a small disk. A watershed on the darkness of the scan then floods
   each colour separately: a riding grows over land of its own colour and over ink, never over open water and never
   across a change of fill colour. Ink is then given to the nearest riding; land the flood could not reach (islands)
   goes to the nearest riding of the same colour within a set distance.
4. Clean-up: pieces made mostly of ink or of another party's colour, or lying against foreign land (lettering over
   the US), are dropped; small pieces enclosed by another riding are given to it; small enclosed holes that are not
   water (printed numerals, place names) are filled from the surrounding riding.
5. The result is polygonised along pixel edges, so neighbouring ridings share their edges exactly; build-map.mjs then
   builds topology and simplifies.

Coordinates in the output are sheet pixels (x right, y down) of the scan, so every frame keeps its place on the
Atlas sheet. Output: OUT_DIR/<frame>.geojson with features {id, frame}, OUT_DIR/<frame>-foreign.geojson (US, Alaska,
Greenland as a base layer) and OUT_DIR/report.json: per frame and riding the pixel area, the dominant fill colour, the
share of other parties' fill, the parts lying away from the main body; unlabelled land; seed problems.
"""
import json, sys, os
import numpy as np
import cv2
from PIL import Image
from skimage.segmentation import watershed
from skimage.measure import label as cc_label
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree
import rasterio.features
from rasterio.transform import Affine

Image.MAX_IMAGE_PIXELS = None

PARTY_CLASS = {'PC': 1, 'LIB': 2, 'NDP': 3, 'SC': 4}
CLASS_PARTY = {v: k for k, v in PARTY_CLASS.items()}
FAR_PART_PX = 25        # a part further than this from its riding's main body is reported
UNLABELLED_MIN_PX = 100 # unlabelled land blobs at least this big are reported
HOLE_MAX_PX = 400       # enclosed non-water holes up to this size are filled


def classify(img, hatched=False):
    """Return class image: 0 separator, 1 PC blue, 2 Liberal red, 3 NDP orange, 4 Social Credit green,
    8 water, 9 foreign land; and a darkness image for the watershed."""
    m = cv2.medianBlur(img, 5)
    mf = m.astype(np.float32)
    mx = mf.max(2); mn = mf.min(2)
    S = (mx - mn) / np.maximum(mx, 1)
    V = mx
    hue = cv2.cvtColor(m, cv2.COLOR_RGB2HSV_FULL)[..., 0].astype(np.float32) * 360 / 256
    water = (V > 215) & (S < 0.14)
    foreign = (~water) & (S < 0.33) & (V > 150)
    land = (~water) & (~foreign) & (V >= 95) & (S >= 0.2)
    cls = np.zeros(V.shape, np.uint8)
    cls[land & (hue >= 170) & (hue < 260)] = 1
    cls[land & ((hue < 24) | (hue >= 330))] = 2
    cls[land & (hue >= 24) & (hue < 62)] = 3
    cls[land & (hue >= 62) & (hue < 170)] = 4
    if hatched:
        # hatched urban fill (insets only): saturated and dark. Measured hue peaks: Liberal 21-30, NDP 45-52,
        # Social Credit 81-87; hatched PC blue keeps its hue and low saturation, so it never lands here.
        h = land & (S > 0.8) & (V < 175)
        cls[h & ((hue < 39) | (hue >= 330))] = 2
        cls[h & (hue >= 39) & (hue < 66)] = 3
        cls[h & (hue >= 66) & (hue < 170)] = 4
    cls[water] = 8
    cls[foreign] = 9
    return cls, (255 - V).astype(np.float32)


def polygons(label_img, x0, y0, ids, frame):
    tr = Affine.translation(x0, y0)
    feats = {}
    for geom, val in rasterio.features.shapes(label_img, mask=label_img > 0, connectivity=4, transform=tr):
        rid = ids[int(val)]
        feats.setdefault(rid, []).append(geom['coordinates'])
    out = []
    for rid, polys in sorted(feats.items()):
        out.append({'type': 'Feature', 'properties': {'id': rid, 'frame': frame},
                    'geometry': {'type': 'MultiPolygon', 'coordinates': polys}})
    return out


def nearest_fill(out, sel, src, reach=None):
    """Give each pixel of `sel` the label of the nearest `src` pixel (within `reach`)."""
    if not sel.any() or not src.any():
        return
    ys, xs = np.nonzero(sel | src)
    ya, yb, xa, xb = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    s = src[ya:yb, xa:xb]
    dist, idx = distance_transform_edt(~s, return_indices=True)
    o = out[ya:yb, xa:xb]
    near = o[idx[0], idx[1]]
    ok = sel[ya:yb, xa:xb]
    if reach is not None:
        ok = ok & (dist <= reach)
    o[ok] = near[ok]


def load_winners(data_dir):
    try:
        cw = json.load(open(os.path.join(data_dir, 'riding-ids-1976ro.json')))['ridings']
        rs = json.load(open(os.path.join(data_dir, 'ridings-1979.json')))
    except OSError:
        return {}
    by_name = {r['name']: r for r in rs}
    return {r['id']: PARTY_CLASS.get(by_name[r['name']]['winner1979']) for r in cw if r['name'] in by_name}


def trace_frame(name, F, frames, full, seeds, want):
    x0, y0, x1, y1 = F['rect']
    img = np.ascontiguousarray(full[y0:y1, x0:x1])
    H, W = img.shape[:2]
    valid = np.ones((H, W), bool)
    excl = list(F.get('exclude', []))
    if name == 'national':  # the insets sit on top of the national map
        for k, v in frames.items():
            if k != 'national':
                a, b, c, d = v['rect']
                excl.append([a - 12, b - 12, c + 12, d + 12])
    for a, b, c, d in excl:
        valid[max(0, b - y0):max(0, d - y0), max(0, a - x0):max(0, c - x0)] = False
    if name == 'national':  # the inset locator boxes: their land is drawn in the insets
        boxes = np.zeros((H, W), np.uint8)
        for k, v in frames.items():
            if v.get('locator'):
                cv2.fillPoly(boxes, [np.array([[x - x0, y - y0] for x, y in v['locator']], np.int32)], 1)
        valid &= cv2.dilate(boxes, np.ones((5, 5), np.uint8)) == 0
    # a few pixels inside the frame line belong to the frame, not the map
    pad = F.get('pad', 6)
    valid[:pad, :] = valid[-pad:, :] = False
    valid[:, :pad] = valid[:, -pad:] = False
    cls, dark = classify(img, hatched=name != 'national')
    cls[~valid] = 0
    landcls = (cls >= 1) & (cls <= 4)
    problems = []

    comp = np.zeros((H, W), np.int32)
    nxt = 1
    for c in (1, 2, 3, 4):
        n, lab = cv2.connectedComponents((cls == c).astype(np.uint8), connectivity=4)
        sel = lab > 0
        comp[sel] = lab[sel] + nxt - 1
        nxt += n - 1

    # depth of each pixel inside its own colour: seeds sit on black map codes and move to open fill of their colour
    depth = {c: cv2.distanceTransform(np.pad((cls == c).astype(np.uint8), 1), cv2.DIST_L2, 3)[1:-1, 1:-1]
             for c in (1, 2, 3, 4)}
    depth_any = cv2.distanceTransform(np.pad(landcls.astype(np.uint8), 1), cv2.DIST_L2, 3)[1:-1, 1:-1]
    fs = []
    for seed in seeds.get(name, []):
        sx, sy, rid = seed[:3]
        px, py = sx - x0, sy - y0
        if not (0 <= px < W and 0 <= py < H):
            problems.append(f'seed outside frame {rid} {sx},{sy}')
            continue
        # a seed marked "any" takes whatever fill it sits on (land printed too small or dark to read its colour)
        c = None if (len(seed) > 3 and seed[3] == 'any') else want.get(rid)
        R = 30
        ya, yb, xa, xb = max(0, py - R), min(H, py + R + 1), max(0, px - R), min(W, px + R + 1)
        yy, xx = np.mgrid[ya:yb, xa:xb]
        dist = np.hypot(yy - py, xx - px)
        win = (depth[c] if c else depth_any)[ya:yb, xa:xb]
        done = False
        for need in (3, 1):
            ok = win >= need
            if ok.any():
                i = np.argmin(np.where(ok, dist, 1e9))
                px, py = int(xx.flat[i]), int(yy.flat[i])
                done = True
                break
        if not done:
            problems.append(f'seed {rid} {sx},{sy}: no {CLASS_PARTY.get(c, "land")} fill within {R} px')
            continue
        fs.append((px, py, rid, c or int(cls[py, px]) or 1, c is None))
    rid_list = sorted({s[2] for s in fs})
    rid_num = {r: i + 1 for i, r in enumerate(rid_list)}
    ids = {v: k for k, v in rid_num.items()}
    num_cls = np.zeros(len(rid_list) + 1, np.uint8)  # each riding's expected (1979 winner's) colour
    any_pairs = set()  # (riding, colour) taken by "any" seeds
    for px, py, rid, c, anyc in sorted(fs, key=lambda f: -f[4]):
        if anyc:
            any_pairs.add((rid_num[rid], c))
        num_cls[rid_num[rid]] = want.get(rid) or c
    markers = np.zeros((H, W), np.int32)
    mclass = np.zeros((H, W), np.uint8)  # the colour each marker floods
    by_comp = {}
    for px, py, rid, c, anyc in fs:
        by_comp.setdefault(int(comp[py, px]), []).append((px, py, rid, c))
    yy, xx = np.mgrid[-4:5, -4:5]
    disk = (xx * xx + yy * yy) <= 16
    for cc, lst in by_comp.items():
        rset = {r for _, _, r, _ in lst}
        # national map: a colour region with one riding's seeds is that riding. Insets (hatched, dense): disk
        # markers only, and the watershed finds the boundaries.
        if name == 'national' and cc > 0 and len(rset) == 1:
            sel = comp == cc
            markers[sel] = rid_num[lst[0][2]]
            mclass[sel] = lst[0][3]
        else:
            for px, py, rid, c in lst:
                ya, yb, xa, xb = max(0, py - 4), min(H, py + 5), max(0, px - 4), min(W, px + 5)
                d = disk[ya - py + 4:yb - py + 4, xa - px + 4:xb - px + 4] & (cls[ya:yb, xa:xb] == c)
                markers[ya:yb, xa:xb][d] = rid_num[rid]
                mclass[ya:yb, xa:xb][d] = c
    markers[~valid] = 0

    # 1. flood each colour separately over its own fill and ink (not open water)
    elev = cv2.GaussianBlur(dark, (0, 0), 1.2)
    out = np.zeros((H, W), np.int32)
    for c in (1, 2, 3, 4):
        mk = np.where((markers > 0) & (mclass == c), markers, 0)
        if not mk.any():
            continue
        # ink only where it borders this colour: the boundary lines run across the whole sheet, and a flood along
        # them would pick up stray specks of this colour hundreds of pixels away
        near_c = cv2.dilate((cls == c).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        ws = watershed(elev, mk, mask=valid & ((cls == c) | ((cls == 0) & near_c)))
        sel = cls == c
        out[sel] = ws[sel]
    # 2. land the flood could not reach (islands, shore cut off by ink): nearest riding of the same colour
    reach = F.get('reach', 60 if name == 'national' else 40)
    for c in (1, 2, 3, 4):
        nearest_fill(out, landcls & (out == 0) & (cls == c), (out > 0) & (cls == c), reach)
    nearest_fill(out, landcls & (out == 0), out > 0, 3)  # anti-aliasing specks of another colour
    # 3. ink between land (riding boundaries, coastline) goes to the nearest riding, so neighbours touch
    near_land = cv2.dilate(landcls.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    ink = (cls == 0) & near_land & valid
    out[ink] = 0
    nearest_fill(out, ink, (out > 0) & landcls, 4)

    # 4. clean-up
    # foreign land proper (the US, Greenland), not the pale rim the scan draws along every coast
    fmask = cv2.morphologyEx(((cls == 9) & valid).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    fn, flab, fst, _ = cv2.connectedComponentsWithStats(fmask, connectivity=4)
    foreign_big = np.isin(flab, [i for i in range(1, fn) if fst[i, cv2.CC_STAT_AREA] >= 600])
    foreign_near = cv2.dilate(foreign_big.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    own = (num_cls[out] == cls) & (out > 0)
    for L, c in any_pairs:
        own |= (out == L) & (cls == c)

    def pieces():
        p = cc_label(out, background=0, connectivity=1)
        n = p.max() + 1
        area = np.bincount(p.ravel(), minlength=n)
        lab_of = np.zeros(n, np.int64)
        lab_of[p.ravel()] = out.ravel()
        main = np.zeros(n, bool)  # the biggest piece of each riding
        best = {}
        for i in range(1, n):
            L = lab_of[i]
            if L and (L not in best or area[i] > area[best[L]]):
                best[L] = i
        main[list(best.values())] = True
        return p, n, area, lab_of, main

    p, n, area, lab_of, main = pieces()
    own_n = np.bincount(p[own], minlength=n)
    land_n = np.bincount(p[landcls], minlength=n)
    edge = np.zeros((H, W), bool)
    edge[1:, :] |= p[1:, :] != p[:-1, :]
    edge[:-1, :] |= p[:-1, :] != p[1:, :]
    edge[:, 1:] |= p[:, 1:] != p[:, :-1]
    edge[:, :-1] |= p[:, :-1] != p[:, 1:]
    edge &= p > 0
    edge_n = np.bincount(p[edge], minlength=n)
    edge_f = np.bincount(p[edge & foreign_near], minlength=n)
    st = np.zeros((n, 4), np.int64)  # bbox per piece
    ys, xs = np.nonzero(p)
    pv = p[ys, xs]
    st[:, 0] = W; st[:, 1] = H
    np.minimum.at(st[:, 0], pv, xs); np.minimum.at(st[:, 1], pv, ys)
    np.maximum.at(st[:, 2], pv, xs + 1); np.maximum.at(st[:, 3], pv, ys + 1)
    span = np.maximum(st[:, 2] - st[:, 0], st[:, 3] - st[:, 1])
    core = cv2.erode((out > 0).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    core_n = np.bincount(p[core], minlength=n)
    bad = (own_n < 25) | (own_n < 0.5 * np.maximum(land_n, 1)) | (land_n < 0.4 * area)  # ink or other colour
    bad |= ((core_n == 0) | (area < 4.5 * span)) & (area < 1500)                          # thin slivers
    solid_own = np.zeros((H, W), bool)
    for c in (1, 2, 3, 4):
        solid_own |= (depth[c] >= 2) & (cls == c)
    solid_n = np.bincount(p[own & solid_own], minlength=n)
    bad |= (edge_f > 0.5 * np.maximum(edge_n, 1)) & (area < 3000) & (solid_n < 0.3 * area)  # lettering over the US
    bad[0] = False
    bad &= ~main
    out[bad[p]] = 0

    # small pieces enclosed by another riding (numerals of a neighbour, misread hatch specks) go to that riding
    p, n, area, lab_of, main = pieces()
    ys, xs = np.nonzero(p)
    pv = p[ys, xs]
    bb = np.zeros((n, 4), np.int64)
    bb[:, 0] = W; bb[:, 1] = H
    np.minimum.at(bb[:, 0], pv, xs); np.minimum.at(bb[:, 1], pv, ys)
    np.maximum.at(bb[:, 2], pv, xs + 1); np.maximum.at(bb[:, 3], pv, ys + 1)
    for i in np.nonzero((~main) & (area < 300))[0]:
        if i == 0:
            continue
        xa, ya, xb, yb = bb[i]
        xa, ya, xb, yb = max(0, xa - 2), max(0, ya - 2), min(W, xb + 2), min(H, yb + 2)
        m = p[ya:yb, xa:xb] == i
        ring = (cv2.dilate(m.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0) & ~m
        vals = out[ya:yb, xa:xb][ring]
        if vals.size == 0 or (vals == 0).mean() > 0.3:
            continue
        nz = vals[vals > 0]
        L, cnt = np.unique(nz, return_counts=True)
        if L[cnt.argmax()] != lab_of[i]:
            out[ya:yb, xa:xb][m] = L[cnt.argmax()]

    # enclosed holes that are not water (thick numerals, place names, city dots): fill from the surroundings
    zn, zlab, zst, _ = cv2.connectedComponentsWithStats((out == 0).astype(np.uint8), connectivity=4)
    water_n = np.bincount(zlab[cls == 8], minlength=zn)
    invalid_n = np.bincount(zlab[~valid], minlength=zn)
    holes = np.zeros(zn, bool)
    for i in range(1, zn):
        bx, by, bw, bh, a = zst[i]
        if a <= HOLE_MAX_PX and invalid_n[i] == 0 and water_n[i] < 0.5 * a and bx > 0 and by > 0 \
                and bx + bw < W and by + bh < H:
            holes[i] = True
    nearest_fill(out, holes[zlab], out > 0)

    # land the sheet does not assign to a riding (no printed code): leave it out rather than guess
    for ux, uy, *_ in F.get('unassigned', []):
        L = out[uy - y0, ux - x0]
        if L:
            p = cc_label(out == L, background=0, connectivity=1)
            out[p == p[uy - y0, ux - x0]] = 0

    feats = polygons(out, x0, y0, ids, name)
    found = sorted({f['properties']['id'] for f in feats})
    missing = [r for r in rid_list if r not in found]

    # report: unlabelled land, per riding colour mix and far parts
    unl = []
    zn, zlab, zst, zcen = cv2.connectedComponentsWithStats((landcls & (out == 0)).astype(np.uint8), connectivity=4)
    zcore = cv2.erode((landcls & (out == 0)).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    zcore_n = np.bincount(zlab[zcore], minlength=zn)
    for i in range(1, zn):
        a, span = zst[i, cv2.CC_STAT_AREA], max(zst[i, cv2.CC_STAT_WIDTH], zst[i, cv2.CC_STAT_HEIGHT])
        if a >= UNLABELLED_MIN_PX and zcore_n[i] > 0 and a >= 4.5 * span:  # not a frame line or coast rim
            h = np.bincount(cls[zlab == i], minlength=5)[1:5]
            unl.append([int(zcen[i][0] + x0), int(zcen[i][1] + y0), int(a),
                        CLASS_PARTY[int(h.argmax()) + 1]])
    p, n, area, lab_of, main = pieces()
    ys, xs = np.nonzero(p)
    pv = p[ys, xs]
    bb = np.zeros((n, 4), np.int64)
    bb[:, 0] = W; bb[:, 1] = H
    np.minimum.at(bb[:, 0], pv, xs); np.minimum.at(bb[:, 1], pv, ys)
    np.maximum.at(bb[:, 2], pv, xs + 1); np.maximum.at(bb[:, 3], pv, ys + 1)
    cx = np.bincount(pv, weights=xs, minlength=n) / np.maximum(area, 1)
    cy = np.bincount(pv, weights=ys, minlength=n) / np.maximum(area, 1)
    main_of = {int(lab_of[i]): i for i in np.nonzero(main)[0]}
    ridings = {}
    hist = np.zeros((len(rid_list) + 1, 5), np.int64)
    np.add.at(hist, (out[landcls], cls[landcls]), 1)
    # other parties' fill is counted where it is solid (2 px clear of any other class), not anti-aliased edges
    solid = np.zeros((H, W), bool)
    for c in (1, 2, 3, 4):
        solid |= depth[c] >= 3
    solid &= landcls
    hist_solid = np.zeros((len(rid_list) + 1, 5), np.int64)
    np.add.at(hist_solid, (out[solid], cls[solid]), 1)
    for L in range(1, len(rid_list) + 1):
        tot = int(area[lab_of == L].sum())
        if not tot:
            continue
        h = hist[L, 1:5]
        dom = int(h.argmax()) + 1 if h.sum() else 0
        c = num_cls[L]
        hs = hist_solid[L, 1:5]
        other = float(hs.sum() - hs[c - 1]) / max(1, h.sum()) if c else 0.0
        far = []
        mi = main_of[L]
        mx0, my0, mx1, my1 = bb[mi]
        others = [i for i in np.nonzero((lab_of == L) & ~main)[0] if area[i] >= 20]
        if others:
            # true gap: nearest pixel of the part to the nearest pixel of the main body
            mm = p[my0:my1, mx0:mx1] == mi
            my, mxs = np.nonzero(mm & ~cv2.erode(mm.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool))
            tree = cKDTree(np.c_[mxs + mx0, my + my0])
            for i in others:
                px0, py0, px1, py1 = bb[i]
                pm = p[py0:py1, px0:px1] == i
                qy, qx = np.nonzero(pm)
                d = float(tree.query(np.c_[qx + px0, qy + py0])[0].min())
                if d > FAR_PART_PX:
                    far.append([int(cx[i] + x0), int(cy[i] + y0), int(area[i]), round(d)])
        ridings[ids[L]] = {'area': tot, 'fill': CLASS_PARTY.get(dom), 'expected': CLASS_PARTY.get(int(c)),
                           'otherPct': round(100 * other, 2), 'parts': int((lab_of == L).sum()), 'far': far}
    rep = {'ridings': ridings, 'missing': missing, 'problems': problems, 'unlabelled_land': unl}
    return out, ids, feats, rep, cls, valid, x0, y0


def main():
    args = [a for a in sys.argv[1:]]
    sheet, frames_f, seeds_f, out_dir = args[:4]
    debug = '--debug' in args
    only = args[args.index('--only') + 1].split(',') if '--only' in args else None
    here = os.path.dirname(os.path.abspath(__file__))
    data_dir = args[args.index('--data') + 1] if '--data' in args else os.path.join(here, '..', '..', 'data')
    frames = json.load(open(frames_f))['frames']
    seeds = json.load(open(seeds_f))['seeds']
    want = load_winners(data_dir)
    if not want:
        print('warning: no 1979 winners found; seeds are not checked against colours', flush=True)
    os.makedirs(out_dir, exist_ok=True)
    full = np.asarray(Image.open(sheet).convert('RGB'))
    report = {}
    for name, F in frames.items():
        if only and name not in only:
            continue
        out, ids, feats, rep, cls, valid, x0, y0 = trace_frame(name, F, frames, full, seeds, want)
        report[name] = rep
        json.dump({'type': 'FeatureCollection', 'features': feats}, open(os.path.join(out_dir, name + '.geojson'), 'w'))
        # foreign land base layer
        fmask = ((cls == 9) & valid).astype(np.uint8)
        fmask = cv2.morphologyEx(fmask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(fmask, connectivity=4)
        big = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] >= 600])
        fl = big.astype(np.int32)
        fpolys = [g['coordinates'] for g, v in rasterio.features.shapes(fl, mask=fl > 0, connectivity=4,
                                                                         transform=Affine.translation(x0, y0))]
        json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {'id': 'foreign', 'frame': name},
                   'geometry': {'type': 'MultiPolygon', 'coordinates': fpolys}}] if fpolys else []},
                  open(os.path.join(out_dir, name + '-foreign.geojson'), 'w'))
        if debug:
            np.save(os.path.join(out_dir, name + '-labels.npy'), out)
            json.dump(ids, open(os.path.join(out_dir, name + '-labels.json'), 'w'))
        wrong = [r for r, v in rep['ridings'].items() if v['fill'] != v['expected'] or v['otherPct'] > 3]
        print(f"{name}: {len(rep['ridings'])} ridings, {len(rep['unlabelled_land'])} unlabelled land blobs, "
              f"{len(rep['problems'])} problems, colour flags {wrong}", flush=True)
    json.dump(report, open(os.path.join(out_dir, 'report.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
