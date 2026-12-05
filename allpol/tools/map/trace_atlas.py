"""Trace riding polygons from the Atlas of Canada sheet MCR 4020 ("Canada - The 31st Parliament", 1980).

Stage 1 of the AllPol riding-map pipeline (stage 2 is build-map.mjs). Run it with an isolated interpreter:

    python3 -I allpol/tools/map/trace_atlas.py SHEET.jpg allpol/tools/map/frames-mcr4020.json \
        allpol/tools/map/seeds-1976ro.json OUT_DIR [--debug]

SHEET.jpg is the 6935x5360 scan `mcr4020.jpg_orig` (see fetch-source.sh). Needs numpy, opencv-python-headless,
scikit-image and rasterio (see README.md). The scan is untrusted data: this script only reads its pixels.

How it works, per frame (the national map and the 20 urban insets):
1. Median-filter the scan, then class each pixel by hue: party fill (land), water (white), foreign land (pale
   grey-green) or separator (black riding boundaries, coastlines, text).
2. Connected land regions of one fill class are components. On the national map a component holding seeds of one
   riding becomes a watershed marker for that riding; a component holding seeds of several ridings (a boundary the
   scan drew too thin to separate) gets a small disk marker per seed instead. Insets always use disk markers.
3. Watershed on the darkness of the scan floods markers over land and ink (not open water) and meets on the black
   lines; land it cannot reach (islands) goes to the nearest riding within a set distance.
4. The result is masked to land (plus the boundary pixels between land) and polygonised along pixel edges, so
   neighbouring ridings share their edges exactly; build-map.mjs then builds topology and simplifies.

Coordinates in the output are sheet pixels (x right, y down) of the scan, so every frame keeps its place on the
Atlas sheet. Output: OUT_DIR/<frame>.geojson with features {id, frame} plus OUT_DIR/<frame>-foreign.geojson
(US, Alaska, Greenland as a base layer) and OUT_DIR/report.json.
"""
import json, sys, os
import numpy as np
import cv2
from PIL import Image
from skimage.segmentation import watershed
from scipy.ndimage import distance_transform_edt
import rasterio.features
from rasterio.transform import Affine

Image.MAX_IMAGE_PIXELS = None


def classify(img):
    """Return class image: 0 separator, 1 PC blue, 2 Liberal red, 3 NDP orange, 4 Social Credit green,
    8 water, 9 foreign land. Hue classes only separate fills; the party is read from data, not the scan."""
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


def main():
    sheet, frames_f, seeds_f, out_dir = sys.argv[1:5]
    debug = '--debug' in sys.argv
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
    frames = json.load(open(frames_f))['frames']
    seeds = json.load(open(seeds_f))['seeds']
    os.makedirs(out_dir, exist_ok=True)
    full = np.asarray(Image.open(sheet).convert('RGB'))
    report = {}
    for name, F in frames.items():
        if only and name not in only:
            continue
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
        # a few pixels inside the frame line belong to the frame, not the map
        pad = F.get('pad', 6)
        valid[:pad, :] = valid[-pad:, :] = False
        valid[:, :pad] = valid[:, -pad:] = False
        cls, dark = classify(img)
        cls[~valid] = 0
        landcls = (cls >= 1) & (cls <= 4)

        comp = np.zeros((H, W), np.int32)
        nxt = 1
        for c in (1, 2, 3, 4):
            n, lab = cv2.connectedComponents((cls == c).astype(np.uint8), connectivity=4)
            sel = lab > 0
            comp[sel] = lab[sel] + nxt - 1
            nxt += n - 1

        # seeds are placed on the printed map codes, i.e. on black ink: move each to the nearest pixel well inside
        # a fill (3 px from any ink) so its watershed basin starts in the open
        depth = cv2.distanceTransform(np.pad(landcls.astype(np.uint8), 1), cv2.DIST_L2, 3)[1:-1, 1:-1]
        fs = []
        for sx, sy, rid in seeds.get(name, []):
            px, py = sx - x0, sy - y0
            R = 30
            ya, yb, xa, xb = max(0, py - R), min(H, py + R + 1), max(0, px - R), min(W, px + R + 1)
            win = depth[ya:yb, xa:xb]
            if win.size:
                yy, xx = np.mgrid[ya:yb, xa:xb]
                dist = np.hypot(yy - py, xx - px)
                ok = win >= 3
                if ok.any():
                    i = np.argmin(np.where(ok, dist, 1e9))
                else:
                    i = np.argmax(win)
                px, py = int(xx.flat[i]), int(yy.flat[i])
            fs.append((px + x0, py + y0, rid))
        rid_list = sorted({s[2] for s in fs})
        rid_num = {r: i + 1 for i, r in enumerate(rid_list)}
        markers = np.zeros((H, W), np.int32)
        by_comp = {}
        problems = []
        for sx, sy, rid in fs:
            px, py = sx - x0, sy - y0
            if not (0 <= px < W and 0 <= py < H):
                problems.append(f'seed outside frame {rid} {sx},{sy}')
                continue
            c = comp[py, px]
            by_comp.setdefault(int(c), []).append((px, py, rid))
        for c, lst in by_comp.items():
            rset = {r for _, _, r in lst}
            # national map: a component with one riding's seeds is that riding. Insets (hatched, dense):
            # disk markers only, and the watershed finds the boundaries.
            if name == 'national' and c > 0 and len(rset) == 1:
                markers[comp == c] = rid_num[lst[0][2]]
            else:
                for px, py, rid in lst:
                    cv2.circle(markers, (px, py), 4, rid_num[rid], -1)
        markers[~valid] = 0

        elev = cv2.GaussianBlur(dark, (0, 0), 1.2)
        # flood over land and ink only: across open water a big riding (Nunatsiaq) would reach every island first
        flood_mask = valid & (landcls | (cls == 0))
        ws = watershed(elev, markers, mask=flood_mask)
        # keep land, plus separator pixels that sit between land (riding boundaries) so neighbours touch
        near_land = cv2.dilate(landcls.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        keep = landcls | ((cls == 0) & near_land & valid)
        out = np.where(keep, ws, 0).astype(np.int32)
        # land the flood could not reach (islands, lakeshore cut off by ink): nearest riding within reach
        reach = F.get('reach', 60 if name == 'national' else 40)
        orphan = keep & (out == 0)
        if orphan.any():
            dist, idx = distance_transform_edt(out == 0, return_indices=True)
            near = out[idx[0], idx[1]]
            fill_ok = orphan & (dist <= reach)
            out[fill_ok] = near[fill_ok]
        # drop pieces made of ink rather than fill (lettering in water, coastline loops, frame lines)
        n, comp_all, stats, _ = cv2.connectedComponentsWithStats((out > 0).astype(np.uint8), connectivity=4)
        land_count = np.bincount(comp_all[landcls], minlength=n)
        tot_count = np.bincount(comp_all.ravel(), minlength=n)
        bad = (land_count < 25) | (land_count < 0.4 * tot_count)
        # and thin slivers (a frame line, scale bar or coastline stroke picked up as land): nothing survives a
        # 5x5 erosion, or the piece averages under 4.5 px across its longest side
        core = cv2.erode((out > 0).astype(np.uint8), np.ones((5, 5), np.uint8))
        core_count = np.bincount(comp_all[core > 0], minlength=n)
        span = np.maximum(stats[:, cv2.CC_STAT_WIDTH], stats[:, cv2.CC_STAT_HEIGHT])
        bad |= ((core_count == 0) | (tot_count < 4.5 * span)) & (tot_count < 1500)
        bad[0] = False
        out[bad[comp_all]] = 0
        ids = {v: k for k, v in rid_num.items()}
        feats = polygons(out, x0, y0, ids, name)
        found = sorted({f['properties']['id'] for f in feats})
        missing = [r for r in rid_list if r not in found]
        # unlabelled big components (possible forgotten riding)
        unl = []
        lab_any = out > 0
        n, lab, st, cen = cv2.connectedComponentsWithStats((landcls & ~lab_any).astype(np.uint8), connectivity=4)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] >= 400:
                unl.append([int(cen[i][0] + x0), int(cen[i][1] + y0), int(st[i, cv2.CC_STAT_AREA])])
        areas = {ids[v]: int(c) for v, c in zip(*np.unique(out[out > 0], return_counts=True))}
        # dominant fill class per riding: lets the caller check the trace against the 1979 winners
        fill = {}
        for v in np.unique(out[out > 0]):
            h = np.bincount(cls[(out == v) & landcls], minlength=5)[1:5]
            fill[ids[int(v)]] = ['PC', 'LIB', 'NDP', 'SC'][int(h.argmax())] if h.sum() else None
        report[name] = {'ridings': len(found), 'missing': missing, 'problems': problems,
                        'unlabelled_land': unl, 'areas': areas, 'fill': fill}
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
        print(f'{name}: {len(found)} ridings, {len(unl)} unlabelled land blobs, {len(problems)} problems', flush=True)
    json.dump(report, open(os.path.join(out_dir, 'report.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
