"""The loose things on the player's desk, each by itself from straight above, with its own shadow (batch A23).
Runs inside Blender, on room.py's set and above.py's surfaces.

  blender -b -P above_things.py -- thing=telephone light=day|lamp src=ASSETS prints=PRINTS out=OUT.png spp=96 oidn=OIDN

The picture is twice the thing's size on the stage (1280 by 800 units, 0.75 mm to a unit) with room for its shadow; SIZE and SPILL are
those of ui/kit/deskset.js. Three renders make it: the thing alone with its own outline, and a sheet of white with and without the
thing over it, whose quotient is the shadow. The shadow goes into the alpha channel under the thing, so it falls on whatever
the page lays it on.
"""
import math
import os
import random
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import above as AB
import room as R

MM = AB.MM
NAMES = ('telephone', 'keys', 'cup', 'folder', 'diary', 'plate', 'plate-cracked', 'plate-gone', 'print-back', 'drawer')


def sizes():
    """SIZE and SPILL out of the module that hands the things out, so there is one list."""
    js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../ui/kit/deskset.js'), encoding='utf8').read()
    def table(head):
        body = js[js.index(head):]
        body = body[:body.index('})')]
        return {a or b: [int(x) for x in c.split(',')] for a, b, c in re.findall(r"(?:'([a-z-]+)'|([a-z]+)): \[([\d, ]+)\]", body)}
    return table('export const THINGS'), table('export const SPILL')


# ---------------------------------------------------------------- shapes seen from above
def field(name, x0, x1, y0, y1, step, dist, height, m, base=0.0):
    """A solid given by its outline and its height: dist(x, y) is how far inside the outline a point lies (minus outside), and
    height(x, y, d) its top. The rim is drawn exactly on the outline, so the edge is a curve and not a staircase."""
    nx, ny = int(round((x1 - x0) / step)) + 1, int(round((y1 - y0) / step)) + 1
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny))
    D = dist(X, Y)
    e = step * 0.25
    gx, gy = (dist(X + e, Y) - dist(X - e, Y)) / (2 * e), (dist(X, Y + e) - dist(X, Y - e)) / (2 * e)
    n = np.maximum(np.hypot(gx, gy), 1e-3)
    rim = (D < 0) & (D > -1.6 * step * n)
    X, Y = np.where(rim, X - D * gx / n ** 2, X), np.where(rim, Y - D * gy / n ** 2, Y)
    keep = (D >= 0) | rim
    Z = np.where(D >= 0, height(X, Y, np.maximum(D, 0)), height(X, Y, np.zeros_like(D)))
    idx = -np.ones(X.shape, int)
    idx[keep] = np.arange(keep.sum())
    v = [(float(a), float(b), float(c)) for a, b, c in zip(X[keep], Y[keep], Z[keep])]
    f, edge = [], {}
    for j in range(ny - 1):
        for i in range(nx - 1):
            q = [k for k in (idx[j, i], idx[j, i + 1], idx[j + 1, i + 1], idx[j + 1, i]) if k >= 0]
            if len(q) >= 3:
                f.append(tuple(int(k) for k in q))
                for a, b in zip(q, q[1:] + q[:1]):
                    edge[(a, b)] = 1
    out = [(a, b) for (a, b) in edge if (b, a) not in edge]                  # the open rim goes straight down to the table
    low = {}
    for a, b in out:
        for k in (a, b):
            if k not in low:
                low[k] = len(v)
                v.append((v[k][0], v[k][1], base))
        f.append((int(b), int(a), low[a], low[b]))
    o = R.put(name, R.mesh(name, v, f), m, smooth=True)
    md = o.modifiers.new('edge', 'EDGE_SPLIT')
    md.split_angle = math.radians(60)
    return o


def rrect(X, Y, w, h, r, cx=0.0, cy=0.0):
    """How far inside a rounded rectangle."""
    qx, qy = np.abs(X - cx) - w / 2 + r, np.abs(Y - cy) - h / 2 + r
    return r - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)


def smax(a, b, k):
    t = np.clip(0.5 + 0.5 * (a - b) / k, 0, 1)
    return b * (1 - t) + a * t + k * t * (1 - t)


def roundover(d, r, h):
    """The height of a rounded edge: h at r inside the outline and beyond."""
    t = np.clip(d / r, 0, 1)
    return h * np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))


def plate2d(name, outline, holes, thick, bevel, m, loc=(0, 0, 0), rot=(0, 0, 0)):
    """A flat shape with holes in it, cut from sheet: outline and holes are lists of points."""
    cu = R.bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.fill_mode, cu.extrude, cu.bevel_depth, cu.bevel_resolution = '2D', 'BOTH', max(0.0, thick / 2 - bevel), bevel, 3
    for pts in [outline] + holes:
        sp = cu.splines.new('POLY')
        sp.points.add(len(pts) - 1)
        for p, c in zip(sp.points, pts):
            p.co = (c[0], c[1], 0, 1)
        sp.use_cyclic_u = True
    o = R.bpy.data.objects.new(name, cu)
    R.SC.collection.objects.link(o)
    cu.materials.append(m)
    o.location, o.rotation_euler = (loc[0], loc[1], loc[2] + thick / 2), R.Euler(rot)
    return o


def circle(cx, cy, r, n=48, r2=None):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + (r2 or r) * math.sin(2 * math.pi * i / n)) for i in range(n)]


def smooth_outline(pts, r=0.004, n=6):
    """A polygon with its corners rounded."""
    out, k = [], len(pts)
    for i in range(k):
        p, a, b = R.Vector(pts[i]), R.Vector(pts[i - 1]), R.Vector(pts[(i + 1) % k])
        ra = min(r, (a - p).length * 0.45, (b - p).length * 0.45)
        s, e = p + (a - p).normalized() * ra, p + (b - p).normalized() * ra
        out += [tuple((s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t)) for t in [j / n for j in range(n + 1)]]
    return out


def tex(nt):
    return R.nd(nt, 'TexCoord').outputs['Object']


def plastic(name, col, rough=0.10, coat=0.5, grime=0.22):
    """Moulded plastic that has been handled for years: gloss with fingers and dust in it."""
    m, nt, b = R.mat(name, col, Coat_Weight=coat, Coat_Roughness=0.06)
    xyz = tex(nt)
    smear = AB.curve(nt, AB.noise(nt, xyz, 42.0, 6.0, 0.62, 1.2), [(0.42, rough), (0.68, rough + grime)])
    c, ro = AB.dust(nt, xyz, AB.mix(nt, 0.0, (*R.hexc(col), 1), (0, 0, 0, 1)), smear, 0.40)
    nt.links.new(c, b.inputs['Base Color'])
    nt.links.new(ro, b.inputs['Roughness'])
    return m


def worn(name, col, dirt, rough):
    """Metal out of a pocket: bright where it rubs, dull and brown where it does not, scratched every way."""
    m, nt, b = R.mat(name, col, Metallic=1.0)
    xyz = tex(nt)
    cloud = AB.curve(nt, AB.noise(nt, xyz, 210.0, 7.0, 0.66, 0.8), [(0.40, 0.0), (0.66, 1.0)])
    fine = AB.curve(nt, AB.noise(nt, xyz, 1500.0, 3.0), [(0.44, 0.0), (0.74, 0.35)])
    dull = AB.mix(nt, 0.5, cloud, fine, 'ADD')
    nt.links.new(AB.mix(nt, dull, (*R.hexc(col), 1), (*R.hexc(dirt), 1)), b.inputs['Base Color'])
    nt.links.new(AB.curve(nt, dull, [(0.0, rough), (1.0, rough + 0.30)]), b.inputs['Roughness'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.35, 'Distance': 0.00012})
    nt.links.new(AB.noise(nt, xyz, 420.0, 5.0), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


def steel(name='steel', col='#A9A6A0', rough=0.28):
    return R.brass(name, col, rough=rough, tarnish=0.35, wear=(0.7, 1.6))


# ---------------------------------------------------------------- the things
def telephone(K, r):
    """A black desk set: the body a heightfield, its face sloping to the front, the dial on the slope, the handset across the back."""
    black = plastic('phone-black', '#08090B')
    W, D = 0.206, 0.214
    cx, cy = 0.007, 0.0037
    y0 = cy - D / 2
    def body_d(X, Y):
        # wider at the front than at the back, its sides a little full
        t = (Y - y0) / D
        half = W / 2 * (1.0 - 0.10 * t - 0.03 * (2 * t - 1) ** 2)
        return rrect((X - cx) / half * (W / 2), Y, W, D, 0.040, 0.0, cy) * 0.93
    def body_h(X, Y, d):
        t = np.clip((Y - y0) / D, 0, 1)
        slope = 0.030 + 0.066 * np.clip((t - 0.02) / 0.66, 0, 1)
        top = -smax(-slope, -np.full_like(slope, 0.090), 0.010)
        # the trough the handset lies in
        top = top - 0.012 * np.exp(-((Y - (cy + 0.066)) / 0.021) ** 2)
        return np.maximum(0.008, top * (roundover(d, 0.030, 0.72) + 0.28 * np.clip(d / 0.030, 0, 1) ** 0.5))
    out = [field('body', cx - 0.12, cx + 0.12, y0 - 0.006, y0 + D + 0.006, 0.0013, body_d, body_h, black)]
    # the dial, lying on the slope
    tilt = math.atan2(0.066, 0.66 * D)
    dy = -0.034
    dz = 0.030 + 0.066 * ((dy - y0) / D - 0.02) / 0.66
    root = R.bpy.data.objects.new('dial', None)
    R.SC.collection.objects.link(root)
    root.location, root.rotation_euler = (cx, dy, dz + 0.0006), (tilt, 0, 0)
    chrome, ivory = steel('chrome', '#C9C8C4', 0.12), R.mat('ivory', '#D9D2BE', Roughness=0.5)[0]
    dark = plastic('dial-black', '#0E0E0F', rough=0.20)
    bits = [R.lathe('well', [(0.0, 0.0022), (0.0475, 0.0022), (0.0530, 0.0030), (0.0555, 0.0044), (0.0572, 0.0040), (0.0585, 0.0010), (0.0585, -0.012)], black, (0, 0, 0), seg=128),
            R.lathe('number-ring', [(0.0400, 0.0030), (0.0520, 0.0036)], dark, (0, 0, 0), seg=128)]
    A = [math.radians(58 + 27.6 * i) for i in range(10)]
    rr = random.Random(11)
    for a in A:                                                            # the figure at each hole and the letters round it: marks, and only marks
        for k in range(4):
            aa = a + (k - 1.5) * 0.085 + rr.uniform(-0.01, 0.01)
            rad = 0.0463
            big = k == 0
            for j in range(3 if big else 2):
                w, l = (0.0006, rr.uniform(0.0016, 0.0032)) if big else (0.0005, rr.uniform(0.0010, 0.0019))
                p = (rad + rr.uniform(-0.0007, 0.0007)) * math.cos(aa) + (j - 0.7) * 0.0008, (rad + rr.uniform(-0.0007, 0.0007)) * math.sin(aa)
                bits.append(R.box('mark', (w, l, 0.0002), ivory, (p[0], p[1], 0.0036), (0, 0, rr.choice((0.0, 0.0, 1.57, 0.5)))))
    wheel = plate2d('wheel', circle(0, 0, 0.0415, 128), [circle(0.0305 * math.cos(a), 0.0305 * math.sin(a), 0.0070, 40) for a in A], 0.0024, 0.0007, dark, (0, 0, 0.0052))
    card = R.lathe('card', [(0.0, 0.0086), (0.0150, 0.0086)], R.paper('card', '#B9AE92'), (0, 0, 0), seg=64)
    rim = R.lathe('card-rim', [(0.0148, 0.0078), (0.0152, 0.0094), (0.0168, 0.0094), (0.0176, 0.0076)], chrome, (0, 0, 0), seg=64)
    floor = R.lathe('floor', [(0.0, 0.0029), (0.0400, 0.0029)], R.mat('floor', '#2B2B2C', Roughness=0.4)[0], (0, 0, 0), seg=64)
    st = math.radians(329)
    c, s = math.cos(st), math.sin(st)
    stop = R.tube('stop', [(0.0545 * c, 0.0545 * s, 0.003), (0.0520 * c, 0.0520 * s, 0.0098), (0.0420 * c - 0.002 * s, 0.0420 * s + 0.002 * c, 0.0104), (0.0310 * c - 0.007 * s, 0.0310 * s + 0.007 * c, 0.0092)], 0.0015, chrome)
    for o in bits + [wheel, card, rim, floor, stop]:
        o.parent = root
        out.append(o)
    # the handset: two caps and a grip, one outline
    hy, hz, L = cy + 0.066, 0.083, 0.0880
    ang = -0.022
    def hand_d(X, Y):
        a, b = (X - cx) * math.cos(ang) + (Y - hy) * math.sin(ang), -(X - cx) * math.sin(ang) + (Y - hy) * math.cos(ang)
        caps = 0.0290 - np.hypot(np.abs(a) - L, b)
        grip = np.minimum(0.0162 + 0.0015 * (a / L) ** 2 - np.abs(b), L - np.abs(a) + 0.010)
        return smax(caps, grip, 0.012)
    def hand_h(X, Y, d):
        a = np.abs(X - cx) / L
        bow = 0.0300 + 0.0085 * (1 - np.clip(a, 0, 1.3) ** 2)
        return hz - 0.004 + bow * 0.45 + roundover(d, 0.0165, 1.0) * bow * 0.55
    out.append(field('handset', cx - 0.123, cx + 0.123, hy - 0.036, hy + 0.036, 0.0011, hand_d, hand_h, black, base=hz - 0.022))
    # its coiled cord: from the left cap, out over the side, down to the desk, forward, and back into the body
    path = [R.Vector(p) for p in ((cx - L - 0.012, hy - 0.018, 0.086), (cx - 0.112, hy - 0.052, 0.070), (cx - 0.1235, 0.010, 0.030), (cx - 0.1290, -0.032, 0.0075), (cx - 0.1270, -0.072, 0.0068), (cx - 0.1180, -0.104, 0.0068), (cx - 0.0975, -0.1100, 0.0068), (cx - 0.0800, -0.0960, 0.0100))]
    out.append(coil('cord', path, 0.0047, 0.0017, 0.0039, black))
    return out


def coil(name, path, radius, wire, pitch, m):
    """A helix along a smooth path."""
    P = []
    ext = [path[0] * 2 - path[1]] + path + [path[-1] * 2 - path[-2]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for j in range(60):
            t = j / 60
            P.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    P.append(path[-1])
    pts, turn, up = [], 0.0, R.Vector((0, 0, 1))
    for a, b in zip(P, P[1:]):
        d = b - a
        T = d.normalized()
        s = T.cross(up if abs(T.z) < 0.9 else R.Vector((1, 0, 0))).normalized()
        n = s.cross(T)
        k = max(1, int(d.length / pitch * 16))
        for j in range(k):
            q = a + d * (j / k)
            pts.append(tuple(q + (s * math.cos(turn) + n * math.sin(turn)) * radius))
            turn += 2 * math.pi * d.length / k / pitch
    o = R.tube(name, pts, wire, m, smooth=False)
    o.data.bevel_resolution, o.data.resolution_u = 3, 1
    return o


def keys(K, r):
    """A ring, two flat brass keys and an old steel one with a round shank, and a worn leather tab with nothing on it."""
    out = []
    old = worn('key-brass', '#A08C62', '#4E4128', 0.30)
    old2 = worn('key-brass-2', '#948159', '#3F3521', 0.36)
    st = worn('key-steel', '#7F7C76', '#3E3831', 0.40)
    cx, cy = -0.001, 0.021
    ring = steel('ring', '#B5B2AB', 0.20)
    out.append(R.tube('ring', [(cx + 0.0150 * math.cos(a), cy + 0.0150 * math.sin(a), 0.0040 + 0.0006 * math.sin(a)) for a in [2 * math.pi * i / 24 for i in range(24)]], 0.00105, ring, cyclic=True))
    out.append(R.tube('ring2', [(cx + 0.0006 + 0.0149 * math.cos(a), cy + 0.0147 * math.sin(a), 0.0058 + 0.0006 * math.cos(a)) for a in [2 * math.pi * i / 24 for i in range(24)]], 0.00105, ring, cyclic=True))
    def flat_key(a, z, m, seed, L=0.034, bow=0.0128, sq=False):
        q = random.Random(seed)
        n = 40
        if sq:
            head = [(-bow * 2 + 0.002, -bow * 0.82), (-0.002, -bow * 0.92), (0.0, -0.0046)], [(0.0, 0.0046), (-0.002, bow * 0.92), (-bow * 2 + 0.002, bow * 0.82)]
            head = smooth_outline(head[0] + head[1], 0.004)
            low, high = [], []
            body = head
        else:
            body = [(-bow + bow * 1.02 * math.cos(t), bow * math.sin(t)) for t in [math.pi * 2 * i / n for i in range(n)]]
            body = [p for p in body if not (p[0] > -0.0022 and abs(p[1]) < 0.0044)]
            i0 = max(range(len(body)), key=lambda i: math.atan2(body[i][1], body[i][0] + bow) if body[i][1] < 0 else -9)
            body = body[i0 + 1:] + body[:i0 + 1]
        cut = [(0.0, 0.0044), (0.0030, 0.0044)]                             # the blade: straight on one side, cut on the other
        x = 0.0050
        while x < L - 0.006:
            d = q.uniform(0.0004, 0.0032)
            cut += [(x, 0.0042), (x + 0.0013, 0.0042 - d), (x + 0.0024, 0.0042 - d)]
            x += 0.0043
        cut += [(L - 0.004, 0.0038), (L, 0.0004), (L - 0.003, -0.0036), (0.0, -0.0036)]
        if sq:
            k = next(i for i, p in enumerate(body) if p[1] > 0.0 and p[0] > -0.003)
            outline = body[:k][::1] + cut[::-1] + body[k:]
        else:
            outline = cut[::-1] + body
        hole = circle(-bow * 1.55, 0, 0.0030, 28)
        ob = plate2d('key', outline, [hole], 0.0021, 0.00035, m)
        reach = bow * 1.55
        ob.rotation_euler = (0.0, 0.0, a)
        # the hole hangs on the ring's far side from the middle, along the key
        ob.location = (cx + 0.0150 * math.cos(a) + reach * math.cos(a), cy + 0.0150 * math.sin(a) + reach * math.sin(a), z)
        g = R.box('groove', (L * 0.80, 0.0011, 0.0003), R.mat('groove-dark', '#3A2A12', Roughness=0.6)[0], (L * 0.42, -0.0006, 0.00105))
        g.parent = ob
        return [ob, g]
    out += flat_key(math.radians(-28), 0.0062, old, 3)
    out += flat_key(math.radians(-62), 0.0034, old2, 8, L=0.031, bow=0.0120)
    # the old key: a round shank, an oval bow, a bit with two notches
    a = math.radians(-96)
    root = R.bpy.data.objects.new('old-key', None)
    R.SC.collection.objects.link(root)
    root.location, root.rotation_euler = (cx + 0.0150 * math.cos(a) + 0.0022 * math.cos(a), cy + 0.0150 * math.sin(a) + 0.0022 * math.sin(a), 0.0030), (0, 0, a)
    bits = [R.tube('bow', [(0.0095 - 0.0105 * math.cos(t), 0.0105 * math.sin(t), 0) for t in [2 * math.pi * i / 20 for i in range(20)]], 0.0019, st, cyclic=True),
            R.lathe('shank', [(0.0, 0.0195), (0.0036, 0.0197), (0.0038, 0.0215), (0.0029, 0.0225), (0.0027, 0.0550), (0.0030, 0.0556), (0.0030, 0.0580), (0.0022, 0.0590), (0.0, 0.0592)], st, (0, 0, 0), seg=32, rot=(0, math.pi / 2, 0)),
            plate2d('bit', [(0.0455, 0.0), (0.0455, 0.0112), (0.0480, 0.0112), (0.0480, 0.0075), (0.0498, 0.0075), (0.0498, 0.0112), (0.0535, 0.0112), (0.0535, 0.0)], [], 0.0024, 0.0003, st, (0, 0, -0.0012))]
    for o in bits:
        o.parent = root
    out += bits
    # the tab, on a short brass link
    ta = math.radians(168)
    hide = AB.leather('tab-hide', dye='#54301C', scale=1 / 0.16, value=1.05)
    w, l = 0.0270, 0.0560
    end = smooth_outline([(0.0, -0.0062), (0.0120, -w / 2), (l, -w / 2), (l, w / 2), (0.0120, w / 2), (0.0, 0.0062)], 0.0055)
    tx, ty = cx + 0.0125 * math.cos(ta), cy + 0.0125 * math.sin(ta)
    tab = plate2d('tab', end, [circle(0.0062, 0, 0.0021, 24)], 0.0030, 0.0009, hide, (tx, ty, 0.0006), (0, -0.030, ta))
    eye = R.lathe('eyelet', [(0.0020, -0.0004), (0.0022, 0.0004), (0.0034, 0.0004), (0.0036, -0.0002)], old, (0.0062, 0, 0.0016), seg=32)
    thread = R.mat('thread', '#8F7A5C', Roughness=0.95)[0]
    eye.parent = tab
    out += [tab, eye]
    inner = smooth_outline([(0.0115, -w / 2 + 0.0026), (l - 0.0026, -w / 2 + 0.0026), (l - 0.0026, w / 2 - 0.0026), (0.0115, w / 2 - 0.0026)], 0.0040)
    run = []
    for (ax, ay), (bx, by) in zip(inner, inner[1:]):
        k = max(1, int(math.hypot(bx - ax, by - ay) / 0.0004))
        run += [(ax + (bx - ax) * i / k, ay + (by - ay) * i / k) for i in range(k)]
    for i in range(0, len(run) - 5, 8):                                    # stitches
        s = R.tube('stitch', [(run[i][0], run[i][1], 0.00135), (run[i + 2][0], run[i + 2][1], 0.00175), (run[i + 5][0], run[i + 5][1], 0.00135)], 0.00030, thread)
        s.parent = tab
        out.append(s)
    return out


def cup(K, r):
    """White institutional china with a green line, on its saucer, two thirds full of black coffee."""
    china, nt, b = R.mat('china', '#E4E0D4', Roughness=0.13, Coat_Weight=0.35, Coat_Roughness=0.04)
    xyz = tex(nt)
    d = R.nd(nt, 'VectorMath', operation='LENGTH')
    fl = R.nd(nt, 'VectorMath', operation='MULTIPLY')
    fl.inputs[1].default_value = (1, 1, 0)
    nt.links.new(xyz, fl.inputs[0])
    nt.links.new(fl.outputs[0], d.inputs[0])
    line = AB.curve(nt, AB.scale01(nt, d.outputs['Value'], 0.0600, 0.0660), [(0.0, 0.0), (0.18, 0.0), (0.22, 1.0), (0.52, 1.0), (0.56, 0.0), (0.70, 0.0), (0.73, 0.85), (0.80, 0.85), (0.83, 0.0)])
    wear = AB.curve(nt, AB.noise(nt, xyz, 45.0, 6.0), [(0.30, 0.55), (0.46, 0.94)])
    nt.links.new(AB.mix(nt, AB.mix(nt, 1.0, line, wear, 'MULTIPLY'), (*R.hexc('#E4E0D4'), 1), (*R.hexc('#1F4A34'), 1)), b.inputs['Base Color'])
    plain = R.mat('china-plain', '#E4E0D4', Roughness=0.12, Coat_Weight=0.35, Coat_Roughness=0.04)[0]
    out = [R.lathe('saucer', [(0.0, 0.0050), (0.024, 0.0050), (0.0262, 0.0064), (0.0280, 0.0066), (0.0300, 0.0056), (0.036, 0.0060), (0.048, 0.0095), (0.060, 0.0150), (0.0690, 0.0192), (0.0728, 0.0204), (0.0742, 0.0200), (0.0745, 0.0188), (0.0700, 0.0160), (0.056, 0.0100), (0.040, 0.0040), (0.034, 0.0), (0.030, 0.0)], china, (0, 0, 0), seg=160)]
    cx, cy, cz = -0.0012, 0.0010, 0.0056
    out.append(R.lathe('cup', [(0.0215, 0.0), (0.0235, 0.0), (0.0245, 0.004), (0.0290, 0.012), (0.0345, 0.024), (0.0385, 0.040), (0.0412, 0.056), (0.0420, 0.0605), (0.0416, 0.0622), (0.0400, 0.0626), (0.0386, 0.0612), (0.0376, 0.054), (0.0350, 0.040), (0.0310, 0.025), (0.0240, 0.012), (0.0, 0.009)], plain, (cx, cy, cz), seg=160))
    # coffee, with the thin bright ring where it climbs the wall, and a few bubbles there
    drink, nt, b = R.mat('coffee', '#1A0B04', Roughness=0.02, Specular_IOR_Level=0.5)
    d2 = R.nd(nt, 'VectorMath', operation='LENGTH')
    nt.links.new(tex(nt), d2.inputs[0])
    nt.links.new(AB.curve(nt, AB.scale01(nt, d2.outputs['Value'], 0.030, 0.0368), [(0.0, R.hexc('#1A0B04')), (0.70, R.hexc('#241006')), (0.95, R.hexc('#6B3714')), (1.0, R.hexc('#8A5223'))]), b.inputs['Base Color'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.10, 'Distance': 0.0001})
    nt.links.new(AB.noise(nt, tex(nt), 40.0, 2.0), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    ceiling([(-0.130, -0.020, 0.006, 0.120)], 1.5)
    lev = 0.0480
    out.append(R.lathe('coffee', [(0.0, 0.0), (0.020, 0.0), (0.0330, 0.0), (0.0338, 0.0), (0.0344, 0.0), (0.0356, 0.0003), (0.0364, 0.0010)], drink, (cx, cy, cz + lev), seg=128))
    q = random.Random(4)
    foam = R.mat('foam', '#7A4A22', Roughness=0.1, Alpha=0.55)[0]
    for i in range(16):
        a, s = q.gauss(2.4, 0.5), q.uniform(0.0004, 0.0010)
        rad = 0.0352 - s - q.uniform(0, 0.0012)
        out.append(R.lathe('bubble', [(s, 0.0), (s * 0.8, s * 0.5), (0.0, s * 0.8)], foam, (cx + rad * math.cos(a), cy + rad * math.sin(a), cz + lev + 0.0002), seg=14))
    ha = math.radians(-24)
    def h(rad, z):
        return (cx + rad * math.cos(ha), cy + rad * math.sin(ha), cz + z)
    grip = R.tube('handle', [h(0.0385, 0.0500), h(0.0500, 0.0530), h(0.0625, 0.0490), h(0.0660, 0.0370), h(0.0590, 0.0240), h(0.0440, 0.0190), h(0.0320, 0.0190)], 0.0042, plain)
    out.append(grip)
    return out


def card(name, dist, w, h, z, lift, m, step=0.0016, wear=0.0060, thick=0.0006):
    """A flat piece of card of any outline, lifted here and there (lift(x, y) above z), its edge worn."""
    o = field(name, -w / 2 - 0.004, w / 2 + 0.004, -h / 2 - 0.004, h / 2 + 0.004, step, dist, lambda X, Y, d: z + thick + lift(X, Y), m, base=z)
    # the skirt follows the lift, so a raised corner is a sheet and not a block
    me = o.data
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    low = co[:, 2] == z
    low |= np.abs(co[:, 2] - z) < 1e-9
    co[low, 2] = z + lift(co[low, 0], co[low, 1])
    me.vertices.foreach_set('co', co.ravel())
    d = dist(co[:, 0], co[:, 1])
    a = me.color_attributes.new('wear', 'FLOAT_COLOR', 'POINT')
    corner = np.clip((np.abs(co[:, 0]) / (w / 2)) * (np.abs(co[:, 1]) / (h / 2)), 0, 1) ** 8
    k = np.clip(1 - d / (wear * (0.5 + 2.2 * corner)), 0, 1) ** 1.6 * (0.35 + 0.65 * corner)
    a.data.foreach_set('color', np.stack([k, k, k, np.ones_like(k)], 1).ravel())
    me.update()
    return o


def folder(K, r):
    """A closed manila folder on its side, its tab at the top left, papers in it, the corners soft."""
    w, h = 0.2975, 0.2300
    top = -0.0060
    a, b = AB.manila('folder-back', '#C0A36E', 3.0), AB.manila('folder-front', '#CBB07B', 0.0, used=1.0)
    def back(X, Y):
        body = rrect(X, Y, w, h, 0.0055, 0, top)
        tab = rrect(X, Y, 0.094, 0.032, 0.0060, -w / 2 + 0.062, top + h / 2 - 0.002)
        return smax(body, tab, 0.0030)
    def front(X, Y):
        return rrect(X + 0.0010, Y, w - 0.0012, h - 0.0035, 0.0070, 0, top - 0.0020)
    curl = lambda X, Y: 0.0055 * np.clip((X / (w / 2) * 0.62 + (top - Y) / (h / 2) * 0.62) - 0.86, 0, 1) ** 2 * 9 + 0.0009 * (1 + np.sin(X * 17 + 1) * np.sin(Y * 13))
    out = [card('folder-back', back, w + 0.01, h + 0.045, 0.0, lambda X, Y: 0.0003 * (1 + np.sin(X * 11)), a)]
    q = random.Random(2)
    for i in range(5):
        dx, dy, t = q.uniform(-0.001, 0.0045), q.uniform(-0.002, 0.0015), q.uniform(-0.006, 0.006)
        out.append(R.sheet(f'in{i}', 0.2790 + 0.012 * (i % 2), 0.2160, K.bond if i % 3 else K.bond2, (0.0035 + dx, top - 0.0020 + dy, 0.0010 + i * 0.0006), t, curl=0.0, wave=0.0002, seed=i + 60, thick=0.0003))
    out.append(card('folder-front', front, w + 0.004, h, 0.0046, curl, b))
    # the scores along the folded edge, where a folder is creased to take more paper
    dark = R.mat('score', '#9C7F4E', Roughness=0.9)[0]
    for i, y in enumerate((0.0050, 0.0085)):
        out.append(R.tube('score', [(-w / 2 + 0.0015, top - h / 2 + y + 0.001, 0.0068), (0, top - h / 2 + y + 0.0012, 0.0069), (w / 2 - 0.004, top - h / 2 + y + 0.001, 0.0075)], 0.00018, dark))
    return out


def ruled(name, side):
    """A diary page: cream, ruled in faint blue with a red line under the head, a little brown towards its edges. Nothing written."""
    m, nt, b = R.mat(name, '#E9E1CB', Roughness=0.80, Specular_IOR_Level=0.25)
    xyz = tex(nt)
    s = R.nd(nt, 'SeparateXYZ')
    nt.links.new(xyz, s.inputs[0])
    fade = AB.curve(nt, AB.noise(nt, xyz, 30.0, 6.0), [(0.25, 0.45), (0.60, 0.80)])
    def rule(sock, lo, hi):
        a, z = R.nd(nt, 'Math', operation='GREATER_THAN'), R.nd(nt, 'Math', operation='LESS_THAN')
        a.inputs[1].default_value, z.inputs[1].default_value = lo, hi
        nt.links.new(sock, a.inputs[0]); nt.links.new(sock, z.inputs[0])
        k = R.nd(nt, 'Math', operation='MULTIPLY')
        nt.links.new(a.outputs[0], k.inputs[0]); nt.links.new(z.outputs[0], k.inputs[1])
        return k.outputs[0]
    # 22 units of the stage from line to line, the first 44 under the top of the page
    y_top = PAGE_H / 2
    pm = R.nd(nt, 'Math', operation='PINGPONG')
    pm.inputs[1].default_value = 11 * MM
    sh = R.nd(nt, 'Math', operation='ADD')
    sh.inputs[1].default_value = -(y_top - 44 * MM) + 22 * MM * 20
    nt.links.new(s.outputs['Y'], sh.inputs[0]); nt.links.new(sh.outputs[0], pm.inputs[0])
    lines = AB.mix(nt, 1.0, rule(pm.outputs[0], -1, 0.00016), rule(s.outputs['Y'], -y_top + 0.010, y_top - 43 * MM), 'MULTIPLY')
    xa = PAGE_W * 0.5
    inside = rule(s.outputs['X'], *((-PAGE_W + 0.006, -0.004) if side < 0 else (0.004, PAGE_W - 0.006)))
    lines = AB.mix(nt, 1.0, lines, inside, 'MULTIPLY')
    head = AB.mix(nt, 1.0, rule(s.outputs['Y'], y_top - 30 * MM - 0.00022, y_top - 30 * MM + 0.00022), inside, 'MULTIPLY')
    c = (*R.hexc('#E9E1CB'), 1)
    c = AB.mix(nt, AB.curve(nt, AB.noise(nt, xyz, 6.0, 7.0), [(0.40, 0.0), (0.75, 0.35)]), c, (*R.hexc('#D9CBA6'), 1))
    c = AB.mix(nt, AB.mix(nt, 1.0, lines, fade, 'MULTIPLY'), c, (*R.hexc('#7E95AA'), 1))
    c = AB.mix(nt, AB.mix(nt, 1.0, head, fade, 'MULTIPLY'), c, (*R.hexc('#A8483C'), 1))
    away = R.nd(nt, 'Math', operation='ABSOLUTE')                          # leaves brown towards the fold and the fore-edge
    nt.links.new(s.outputs['X'], away.inputs[0])
    tone = AB.curve(nt, AB.scale01(nt, away.outputs[0], 0.0, PAGE_W), [(0.0, 0.55), (0.10, 0.16), (0.30, 0.0), (0.90, 0.0), (1.0, 0.30)])
    c = AB.mix(nt, tone, c, (*R.hexc('#B09A6C'), 1))
    nt.links.new(c, b.inputs['Base Color'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.18, 'Distance': 0.0002})
    nt.links.new(AB.noise(nt, xyz, 900.0, 4.0), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


PAGE_W, PAGE_H = 0.1445, 0.1950


def diary(K, r):
    """A stitched desk diary, open in the middle: a dark red cloth cover, two blocks of leaves that rise from the gutter and fall
    to the fore-edge, the edges of the leaves beneath, and a ribbon."""
    cloth, nt, b = R.mat('cloth', '#3E1714', Roughness=0.9, Sheen_Weight=0.15)
    xyz = tex(nt)
    bp = R.nd(nt, 'Bump', {'Strength': 0.5, 'Distance': 0.0003})
    wv = R.nd(nt, 'TexWave', {'Scale': 420.0, 'Distortion': 1.0})
    nt.links.new(xyz, wv.inputs['Vector'])
    nt.links.new(wv.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    out = [field('cover', -0.153, 0.153, -0.104, 0.104, 0.0014, lambda X, Y: rrect(X, Y, 0.3010, 0.2030, 0.0035), lambda X, Y, d: 0.0012 + roundover(d, 0.0014, 0.0012), cloth)]
    hgt = {-1: 0.0165, 1: 0.0135}
    def top(side, x, scale=1.0):
        t = np.clip(np.abs(x) / PAGE_W, 0, 1)
        rise = np.sqrt(np.clip(1 - (1 - np.clip(t / 0.25, 0, 1)) ** 2, 0, 1))
        return 0.0022 + hgt[side] * scale * (rise * (1 - 0.20 * t ** 2) + 0.03 * np.sin(t * 6))
    edge = R.mat('leaf-edge', '#CFC3A2', Roughness=0.9)[0]
    for side in (-1, 1):
        nx, ny, v, f = 90, 60, [], []
        page = ruled(f'page{side}', side)
        for lay in range(7):                                               # leaves lying under the top one, each a hair wider at the fore-edge
            grow = 0.00038 * lay
            sc = 1 - lay * 0.125
            v, f = [], []
            for j in range(ny + 1):
                for i in range(nx + 1):
                    x = (PAGE_W + grow - (0.0004 * math.sin(j * 0.21 + lay) if lay else 0)) * i / nx
                    y = PAGE_H * (j / ny - 0.5)
                    lift = 0.0016 * max(0.0, i / nx * 0.9 + (0.5 - j / ny) * 0.9 - 0.95) ** 2 * 9 * (lay == 0 and side > 0)
                    v.append((side * x, y, float(top(side, np.array(x), sc)) + lift + 0.00025 * math.sin(3 * j / ny + 5 * i / nx) * (lay == 0)))
            k = nx + 1
            f = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i)[::side] for j in range(ny) for i in range(nx)]
            out.append(R.put('leaf', R.mesh('leaf', v, f), page if lay == 0 else edge, smooth=True))
    # the ribbon lies beside the gutter and ends short of the bottom edge
    rib = R.mat('ribbon', '#541817', Roughness=0.55, Sheen_Weight=0.3)[0]
    pts = [(x, y, float(top(1, np.array(x))) + 0.0010) for x, y in ((0.0100, 0.0972), (0.0104, 0.070), (0.0098, 0.030), (0.0104, -0.015), (0.0126, -0.060), (0.0146, -0.0905))]
    vs, fs = [], []
    for i, p in enumerate(pts):
        vs += [(p[0] - 0.0021, p[1], p[2]), (p[0] + 0.0021, p[1], p[2] + 0.0006)]
    fs = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(pts) - 1)]
    o = R.put('ribbon', R.mesh('ribbon', vs, fs), rib, smooth=True)
    sb = o.modifiers.new('sub', 'SUBSURF')
    sb.levels = sb.render_levels = 3
    out.append(o)
    return out


def screw(x, y, z, turn, m, rad=0.0036):
    s = R.lathe('screw', [(rad, 0.0), (rad * 0.98, rad * 0.16), (rad * 0.80, rad * 0.42), (rad * 0.45, rad * 0.60), (0.0, rad * 0.66)], m, (x, y, z), seg=40)
    slot = R.box('slot', (rad * 1.86, rad * 0.24, rad * 0.5), R.mat('slot', '#1A1006', Roughness=0.9)[0], (0, 0, rad * 0.50), (0, 0, turn))
    slot.parent = s
    return [s, slot]


PW, PH = 0.1485, 0.0435


def engraved(name):
    """Name-plate brass: drawn along its length, wiped for years, the polish dried brown along its edges."""
    m, nt, b = R.mat(name, '#B7A06C', Metallic=1.0)
    xyz = tex(nt)
    grain = R.nd(nt, 'Mapping')
    grain.inputs['Scale'].default_value = (14, 2600, 1)
    nt.links.new(xyz, grain.inputs[0])
    drawn = AB.noise(nt, grain.outputs[0], 1.0, 4.0)
    s = R.nd(nt, 'SeparateXYZ')
    nt.links.new(xyz, s.inputs[0])
    def near(sock, half):                                                  # 0 in the middle, 1 at the edge
        a = R.nd(nt, 'Math', operation='ABSOLUTE')
        nt.links.new(sock, a.inputs[0])
        return AB.curve(nt, AB.scale01(nt, a.outputs[0], half - 0.0075, half), [(0.0, 0.0), (1.0, 1.0)])
    rim = AB.mix(nt, 1.0, near(s.outputs['X'], PW / 2), near(s.outputs['Y'], PH / 2), 'LIGHTEN')
    patchy = AB.curve(nt, AB.noise(nt, xyz, 130.0, 7.0, 0.68), [(0.36, 0.0), (0.64, 1.0)])
    dirt = AB.mix(nt, 1.0, rim, patchy, 'MULTIPLY')
    c = AB.mix(nt, AB.curve(nt, drawn, [(0.35, 0.0), (0.70, 0.28)]), (*R.hexc('#B7A06C'), 1), (*R.hexc('#86703F'), 1))
    c = AB.mix(nt, AB.curve(nt, AB.noise(nt, xyz, 26.0, 6.0), [(0.46, 0.0), (0.72, 0.30)]), c, (*R.hexc('#8C7440'), 1))
    c = AB.mix(nt, AB.mix(nt, 1.0, dirt, (0.75, 0.75, 0.75, 1), 'MULTIPLY'), c, (*R.hexc('#4C3A1C'), 1))
    nt.links.new(c, b.inputs['Base Color'])
    nt.links.new(AB.mix(nt, 1.0, AB.curve(nt, AB.noise(nt, xyz, 60.0, 6.0, 0.6, 1.0), [(0.35, 0.27), (0.70, 0.42)]), AB.mix(nt, 1.0, dirt, (0.2, 0.2, 0.2, 1), 'MULTIPLY'), 'ADD'), b.inputs['Roughness'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.22, 'Distance': 0.0001})
    nt.links.new(drawn, bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


def ceiling(patches, power, z=1.95, lamp=0.5):
    """What a thing lying flat sees over itself: pale patches of ceiling where the window's light lands. Seen in gloss alone."""
    k = 1.0 if LIGHT == 'day' else lamp
    m = R.bpy.data.materials.new('ceiling')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = R.nd(nt, 'Emission', {'Color': (0.92, 0.96, 1.0, 1) if LIGHT == 'day' else (1.0, 0.84, 0.64, 1), 'Strength': power * k})
    nt.links.new(e.outputs[0], R.nd(nt, 'OutputMaterial').inputs['Surface'])
    for x0, x1, y0, y1 in patches:
        o = R.put('pane', R.mesh('pane', [(x0, y0, z), (x1, y0 + 0.006, z), (x1 + 0.004, y1 + 0.004, z), (x0 + 0.004, y1, z)], [(0, 3, 2, 1)]), m)
        o.visible_camera = o.visible_diffuse = o.visible_shadow = o.visible_transmission = False


def plate(K, r, cracked=False):
    """A small brass plate with nothing on it, held by two round-headed screws. Cracked: broken across, one half slipped."""
    b = engraved('nameplate')
    hd = worn('screw-brass', '#A8935F', '#4A3A1E', 0.24)
    ceiling([(-0.95, 0.02, -0.10, 0.90)], 1.25, lamp=1.05)               # a label is cut in the plate: by lamp too it must be read
    sx = PW / 2 - 0.0085
    if not cracked:
        out = [plate2d('plate', smooth_outline([(-PW / 2, -PH / 2), (PW / 2, -PH / 2), (PW / 2, PH / 2), (-PW / 2, PH / 2)], 0.0030), [], 0.0018, 0.00055, b)]
        turns = (0.5, 1.9)
    else:
        q = random.Random(9)
        # from edge to edge where x is 175 down to 148 of the plate's 200: the name is cut to the left of it
        line = [(0.0555 - 0.0200 * t + 0.0050 * math.sin(t * 9.0) * (1 - t) * t * 4 + q.uniform(-0.0014, 0.0014) * (0 < i < 9), PH / 2 - PH * t) for i, t in enumerate([j / 9 for j in range(10)])]
        left = [(-PW / 2, PH / 2), (-PW / 2, -PH / 2)] + line[::-1]
        right = line + [(PW / 2, -PH / 2), (PW / 2, PH / 2)]
        L = plate2d('plate-l', left, [], 0.0018, 0.00035, b)
        Rr = plate2d('plate-r', right, [], 0.0018, 0.00035, b, (0.0016, -0.0010, 0.0002), (0.0, 0.020, -0.040))
        # two hairs running off the break
        dark = R.mat('hair', '#1C1206', Roughness=0.9)[0]
        hairs = [[(0.0500, 0.0085), (0.0560, 0.0060), (0.0600, 0.0072)], [(0.0405, -0.0080), (0.0372, -0.0125), (0.0378, -0.0165)]]
        out = [L, Rr] + [R.tube('hair', [(x, y, 0.00185) for x, y in p], 0.00022, dark, smooth=False) for p in hairs]
        turns = (0.5, 2.6)
    return out + screw(-sx, 0, 0.0017, turns[0], hd) + screw(sx, 0, 0.0017, turns[1], hd)


def print_back(K, r):
    """A photograph lying on its face: the ivory back of fibre paper, its corners lifting, four spots of old glue."""
    m, nt, b = R.mat('print-back', '#DED6C2', Roughness=0.62, Specular_IOR_Level=0.3)
    xyz = tex(nt)
    c = AB.mix(nt, AB.curve(nt, AB.noise(nt, xyz, 11.0, 7.0), [(0.38, 0.40), (0.72, 0.0)]), (*R.hexc('#E2DBC8'), 1), (*R.hexc('#CDBE9C'), 1))
    for x, y, k in ((-0.033, 0.042, 0.0075), (0.031, 0.045, 0.0068), (-0.030, -0.043, 0.0070), (0.034, -0.040, 0.0080)):
        d = R.nd(nt, 'VectorMath', operation='DISTANCE')
        d.inputs[1].default_value = (x, y, 0)
        fl = R.nd(nt, 'VectorMath', operation='MULTIPLY')
        fl.inputs[1].default_value = (1, 1, 0)
        nt.links.new(xyz, fl.inputs[0]); nt.links.new(fl.outputs[0], d.inputs[0])
        wob = AB.add(nt, AB.noise(nt, xyz, 130.0, 4.0), d.outputs['Value'], 0.0060)
        spot = AB.curve(nt, AB.scale01(nt, wob, 0.0, k + 0.004), [(0.0, 0.30), (0.62, 0.34), (0.80, 0.55), (0.88, 0.0)])
        c = AB.mix(nt, spot, c, (*R.hexc('#A47F4E'), 1))
    nt.links.new(c, b.inputs['Base Color'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.12, 'Distance': 0.0002})
    nt.links.new(AB.noise(nt, xyz, 1100.0, 3.0), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    w, h = 0.0955, 0.1195
    def lift(X, Y):
        a, c2 = X / (w / 2), Y / (h / 2)
        return 0.0004 + 0.0042 * np.clip(a * c2 * 0.5 + 0.5 * a * a - 0.25, 0, 1) ** 1.5 + 0.0030 * np.clip(-a - c2 - 1.1, 0, 1) ** 1.6 * 3 + 0.0014 * a * a
    o = card('print', lambda X, Y: rrect(X, Y, w, h, 0.0008), w, h, 0.0, lift, m, step=0.0012, thick=0.00035)
    return [o]


def drawer(K, r):
    """The middle drawer in the desk's front edge, pulled out by a finger's breadth: the dark of it, the walnut front leaning back
    towards the eye, a brass bail pull on two roses. Its lower end is the lower end of the stage."""
    w = 0.3270
    wood = AB.walnut()
    out = []
    root = R.bpy.data.objects.new('front', None)
    R.SC.collection.objects.link(root)
    root.location, root.rotation_euler = (0, 0.0215, 0.0), (math.radians(-38), 0, 0)
    # the front, 20 mm thick, its face 92 mm high; local y runs down the face
    pan = R.box('panel', (w, 0.200, 0.020), wood, (0, -0.100, 0.0), bevel=0.0028)
    out.append(pan)
    br = worn('pull', '#AE9866', '#74603A', 0.22)
    y = -0.036
    for s in (-1, 1):
        out.append(R.lathe('rose', [(0.0, 0.0065), (0.0050, 0.0062), (0.0062, 0.0045), (0.0100, 0.0036), (0.0118, 0.0022), (0.0128, 0.0018), (0.0132, 0.0)], br, (s * 0.0420, y, 0.0121), seg=64))
        out.append(R.lathe('post', [(0.0040, 0.0), (0.0038, 0.0100), (0.0052, 0.0115), (0.0050, 0.0150), (0.0, 0.0165)], br, (s * 0.0420, y, 0.0121), seg=40))
    out.append(R.tube('bail', [(-0.0420, y + 0.001, 0.0235), (-0.0422, y - 0.0100, 0.0265), (-0.0370, y - 0.0205, 0.0270), (-0.0250, y - 0.0252, 0.0266), (0.0, y - 0.0262, 0.0264), (0.0250, y - 0.0252, 0.0266), (0.0370, y - 0.0205, 0.0270), (0.0422, y - 0.0100, 0.0265), (0.0420, y + 0.001, 0.0235)], 0.0027, br))
    for o in out:
        o.parent = root
    pit = R.mat('pit', '#0F0A07', Roughness=1.0)[0]
    out.append(R.box('pit', (w - 0.007, 0.024, 0.004), pit, (0, 0.0205, -0.012), bevel=0.0015))
    return out


def newsprint(w, h):
    """The upper half of a front page: two thirds of it empty, for the screen sets the paper's name and a headline of up to three
    lines there in type; below, columns of marks that are not letters and the head of a grey picture that the fold cuts."""
    S = 6
    W, H = int(w / MM * S), int(h / MM * S)
    g = np.random.default_rng(1979)
    ink = np.zeros((H, W))
    def bar(x0, y0, x1, y1, k):
        ink[int(y0 * S):int(y1 * S), int(x0 * S):int(x1 * S)] = np.maximum(ink[int(y0 * S):int(y1 * S), int(x0 * S):int(x1 * S)], k)
    U, V = w / MM, h / MM
    top, cols, gut = 99.0, 5, 5.0
    cw = (U - 18 - gut * (cols - 1)) / cols
    bar(9, top - 3.0, U - 9, top - 2.7, 0.55)
    px, pw, ph = 9 + (cw + gut) * 3, cw * 2 + gut, V - top
    yy, xx = np.mgrid[0:int(ph * S), 0:int(pw * S)] / S
    tone = 0.42 + 0.20 * np.sin(xx / 17 + 1) * np.cos(yy / 13) + 0.18 * (yy / ph) + 0.20 * np.exp(-((xx - pw * 0.42) / 9) ** 2 - ((yy - ph * 0.75) / 15) ** 2)
    ink[int(top * S):int(top * S) + yy.shape[0], int(px * S):int(px * S) + yy.shape[1]] = np.clip(tone, 0.1, 0.85)
    for c in range(cols):
        x0 = 9 + c * (cw + gut)
        if c:
            bar(x0 - gut / 2 - 0.12, top, x0 - gut / 2 + 0.12, V, 0.35 if c != 4 else 0.0)
        y = top + (ph + 5 if c in (3, 4) else 0)
        while y < V - 1.5:
            x, end = x0 + (2.5 if g.random() < 0.16 else 0), x0 + cw * (1 if g.random() > 0.16 else g.uniform(0.3, 0.9))
            while x < end - 1:
                n = min(end - x, g.uniform(1.6, 6.8))
                bar(x, y + 0.35, x + n, y + 1.55, g.uniform(0.55, 0.78))
                x += n + 0.75
            y += 2.75
    k = np.ones(5) / 5
    ink = np.apply_along_axis(lambda a: np.convolve(a, k, 'same'), 0, np.apply_along_axis(lambda a: np.convolve(a, k, 'same'), 1, ink))
    ink = np.clip(ink * 1.5, 0, 0.92) * (0.82 + 0.18 * g.random(ink.shape))
    im = R.bpy.data.images.new('newsprint', W, H, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    a = np.ones((H, W, 4), np.float32)
    a[..., :3] = ink[::-1, :, None]
    im.pixels.foreach_set(a.ravel())
    im.pack()
    return im


def newspaper(K, r):
    """A newspaper folded and folded again, lying flat, its head up."""
    w, h = 234 * MM, 148 * MM
    m, nt, b = R.mat('newsprint', '#C2BAA5', Roughness=0.95, Specular_IOR_Level=0.1)
    xyz = tex(nt)
    mp = R.nd(nt, 'Mapping')
    mp.inputs['Scale'].default_value, mp.inputs['Location'].default_value = (1 / w, 1 / h, 1), (0.5, 0.5, 0)
    nt.links.new(xyz, mp.inputs[0])
    im = R.nd(nt, 'TexImage')
    im.image, im.extension = newsprint(w, h), 'CLIP'
    nt.links.new(mp.outputs[0], im.inputs[0])
    fib = R.nd(nt, 'Mapping')
    fib.inputs['Scale'].default_value = (500, 1500, 1)
    nt.links.new(xyz, fib.inputs[0])
    c = AB.mix(nt, AB.curve(nt, AB.noise(nt, fib.outputs[0], 1.0, 4.0), [(0.40, 0.0), (0.72, 0.30)]), (*R.hexc('#C4BCA7'), 1), (*R.hexc('#A0977F'), 1))
    c = AB.mix(nt, AB.curve(nt, AB.noise(nt, xyz, 12.0, 6.0), [(0.45, 0.0), (0.75, 0.25)]), c, (*R.hexc('#BFB08C'), 1))
    c = AB.mix(nt, im.outputs[0], c, (*R.hexc('#12110F'), 1))
    nt.links.new(c, b.inputs['Base Color'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.30, 'Distance': 0.0004})
    nt.links.new(AB.noise(nt, xyz, 60.0, 5.0), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    plain = R.paper('newsprint-plain', '#B4AB95', rough=0.95)
    out = []
    for i, (dx, dy, t) in enumerate(((0.0022, 0.0016, 0.006), (-0.0012, 0.0022, -0.004), (0.0014, 0.0008, 0.002))):   # the leaves under it, not quite square
        o = card(f'leaf{i}', lambda X, Y: rrect(X, Y, w, h, 0.0008), w, h, 0.0003 + i * 0.0011, lambda X, Y: 0.0004 * (1 + np.sin(X * 31 + i)), plain, step=0.0024, thick=0.0008)
        o.location, o.rotation_euler = (dx, dy, 0), (0, 0, t)
        out.append(o)
    def swell(X, Y):                                                       # it is fattest along the fold, at the foot, and its head lifts a little
        y = Y / h + 0.5
        return 0.0042 * np.exp(-(y / 0.22) ** 2) * np.clip(y / 0.03, 0.25, 1) ** 0.5 + 0.0016 * np.clip((X / w + 0.5) * y - 0.62, 0, 1) * 6 * y + 0.0006 * (1 + np.sin(X * 43) * np.cos(Y * 37))
    out.append(card('front-page', lambda X, Y: rrect(X, Y, w, h, 0.0012), w, h, 0.0036, swell, m, step=0.0014, thick=0.0006))
    return out


def tag(K, r):
    """A small manila tag with a stiffened hole and its loop of string. Nothing is written on it."""
    m = AB.manila('tag', '#CDB27C', 1.7, used=0.8)
    x0, x1, hh = -33 * MM, 58 * MM, 20 * MM
    cut = 9 * MM
    out = [plate2d('tag', [(x0, -hh + cut), (x0 + cut, -hh), (x1, -hh), (x1, hh), (x0 + cut, hh), (x0, hh - cut)], [circle(x0 + 8.5 * MM, 0, 0.0021, 28)], 0.0007, 0.00012, m, (0, 0, 0.0008), (0, -0.012, 0))]
    out.append(R.lathe('washer', [(0.0021, 0.0), (0.0021, 0.0003), (0.0046, 0.0003), (0.0047, 0.0)], R.paper('washer', '#8C4A34', rough=0.9), (x0 + 8.5 * MM, 0, 0.0019), seg=40))
    cotton = R.mat('string', '#C9BFA4', Roughness=1.0, Sheen_Weight=0.3)[0]
    hx = x0 + 8.5 * MM
    path = [R.Vector(p) for p in ((hx, 0.0004, 0.0008), (hx - 0.0030, 0.0010, 0.0028), (hx - 0.010, 0.0046, 0.0014), (hx - 0.0185, 0.0100, 0.0012), (hx - 0.0232, 0.0062, 0.0012), (hx - 0.0205, -0.0010, 0.0012), (hx - 0.012, -0.0026, 0.0013), (hx - 0.0034, -0.0012, 0.0028), (hx, -0.0004, 0.0008))]
    out.append(coil('string', path, 0.00035, 0.00042, 0.0022, cotton))
    return out


MAKE = {'newspaper': newspaper, 'tag': tag, 'telephone': telephone, 'keys': keys, 'cup': cup, 'folder': folder, 'diary': diary, 'plate': plate,
        'plate-cracked': lambda K, r: plate(K, r, True), 'print-back': print_back, 'drawer': drawer}


# ---------------------------------------------------------------- light and the darkroom
LIGHT = 'day'


def light_it(light):
    if light == 'day':
        R.ambient(0.66, (0.95, 0.98, 1.0), rot=1.2)
        R.area('sky', (-1.5, 1.1, 1.5), (0, 0, 0), (1.3, 1.7), 26, (0.86, 0.93, 1.0))
        AB.reflected_window((0.92, 0.96, 1.0), 3.2, loc=(-1.7, 1.3, 1.9))
        R.sun((0.56, -0.52, -0.95), 5.4, (1.0, 0.92, 0.80), angle=3.6)
        return 0.22
    R.ambient(0.12, (0.92, 0.90, 0.95), rot=1.2)
    AB.reflected_window((0.10, 0.14, 0.26), 0.7, loc=(-1.7, 1.3, 1.9))
    R.area('lamp', (-0.50, 0.42, 0.68), (0, 0, 0.02), (0.22, 0.13), 10.5, (1.0, 0.80, 0.57), seen=True)
    return 0.12


def gone(w, h, spill, light, rnd):
    """Where the plate was: a paler patch with a line of dirt round it, and two screw holes. Made in the darkroom, not on the set."""
    S = 2
    W, H = (w + spill[0] + spill[2]) * S, (h + spill[1] + spill[3]) * S
    X, Y = np.meshgrid((np.arange(W) + 0.5) / S - spill[0] - w / 2, h / 2 + spill[1] - (np.arange(H) + 0.5) / S)
    g = np.random.default_rng(5)
    def cloud(k):
        n = g.random((H // k + 3, W // k + 3))
        yy, xx = np.arange(H) / k, np.arange(W) / k
        i, j = yy.astype(int), xx.astype(int)
        fy, fx = (yy - i)[:, None], (xx - j)[None, :]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a = lambda p, q: n[np.ix_(i + p, j + q)]
        return (a(0, 0) * (1 - fy) + a(1, 0) * fy) * (1 - fx) + (a(0, 1) * (1 - fy) + a(1, 1) * fy) * fx
    n = 0.5 * cloud(46) + 0.3 * cloud(17) + 0.2 * cloud(5)
    d = rrect(X, Y, w - 1.5, h - 1.5, 4.0) + (n - 0.5) * 1.6
    day = light == 'day'
    pale, dirt = np.array([0.80, 0.70, 0.54] if day else [0.72, 0.55, 0.34]), np.array([0.035, 0.025, 0.018])
    a = np.clip(d / 1.4, 0, 1) * (0.07 + 0.12 * n) * (1 if day else 0.62)
    col = np.broadcast_to(pale, (H, W, 3)).copy()
    def over(col, a, c2, a2):
        o = a2 + a * (1 - a2)
        c = (c2 * a2[..., None] + col * (a * (1 - a2))[..., None]) / np.maximum(o, 1e-5)[..., None]
        return c, o
    grime = np.exp(-(d / 1.3) ** 2) * (0.12 + 0.40 * cloud(9)) + np.exp(-(np.minimum(d, 0) / 5.0) ** 2) * (d < 0) * 0.13
    col, a = over(col, a, dirt, np.clip(grime, 0, 0.9))
    for s in (-1, 1):
        hx, hy = s * (w / 2 - 11.3), 0.0
        q = np.hypot(X - hx, Y - hy)
        ring = np.exp(-((q - 5.0) / 1.0) ** 2) * 0.28 * (0.5 + n)          # the mark of the screw's head
        col, a = over(col, a, dirt, np.clip(ring, 0, 1))
        lip = np.clip(1 - np.abs(np.hypot(X - hx - 0.35, Y - hy + 0.35) - 2.5) / 0.7, 0, 1) * np.clip((X - hx - (Y - hy)) / 3.0, 0, 1)
        col, a = over(col, a, np.array([0.86, 0.74, 0.56]) * (1 if day else 0.8), lip * 0.55)
        col, a = over(col, a, np.array([0.02, 0.012, 0.008]), np.clip((2.35 - q) / 0.7, 0, 1) * 0.96)
    return col[::-1], a[::-1]                                              # Blender's pictures run from the bottom row up


def main():
    A = R.start(sys.argv)
    name, light = A['thing'], A.get('light', 'day')
    size, spill = sizes()
    (w, h), sp = size[name], spill[name]
    k = float(A.get('scale', 2))
    W, H = int(round((w + sp[0] + sp[2]) * k)), int(round((h + sp[1] + sp[3]) * k))
    if name == 'plate-gone':
        col, a = gone(w, h, sp, light, None)
        R._save(A['out'], col, a)
        return print('SAVED', A['out'])
    global LIGHT
    LIGHT = light
    K = R.Kit()
    things = MAKE[name](K, random.Random(1))
    ev = light_it(light) + float(A.get('ev', 0))
    c = R.bpy.data.cameras.new('camera')
    cam = R.bpy.data.objects.new('camera', c)
    R.SC.collection.objects.link(cam)
    R.SC.camera = cam
    full = w + sp[0] + sp[2]
    c.sensor_width, c.sensor_fit, c.lens, c.clip_end = 36, 'HORIZONTAL', 36 * AB.H / (full * MM), 50
    cam.location = (0, 0, AB.H)
    c.shift_x, c.shift_y = (sp[2] - sp[0]) / 2 / full, (sp[1] - sp[3]) / 2 / full
    R.SC.render.resolution_x, R.SC.render.resolution_y = W, H
    bed = [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)]
    hide = R.put('bed', R.mesh('bed', bed, [(0, 1, 2, 3)]), R.mat('bed', '#24402F', Roughness=0.8)[0])
    white = R.put('white', R.mesh('white', bed, [(0, 1, 2, 3)]), R.mat('white', '#DDDDDD', Roughness=1.0, Specular_IOR_Level=0.0)[0])
    everything = [o for o in R.bpy.data.objects if o.type in ('MESH', 'CURVE') and o not in (hide, white) and o.name.split('.')[0] != 'pane']
    with tempfile.TemporaryDirectory() as tmp:
        # 1. the thing, lit by the room and by the leather it lies on, which is not seen
        hide.visible_camera, white.hide_render = False, True
        c1, a1, alb, nrm = R._render(tmp, 'thing')
        c1 = R._denoise(c1, alb, nrm, tmp)
        # 2. and 3. a white sheet with the thing's shadow on it, and without
        hide.hide_render, white.hide_render = True, False
        for o in everything:
            o.visible_camera = o.visible_diffuse = False
        R.SC.cycles.samples = max(48, R.SC.cycles.samples)
        low = 2
        R.SC.render.resolution_x, R.SC.render.resolution_y = W // low, H // low
        s1 = R._denoise(R._render(tmp, 'shadow')[0], None, None, tmp)
        for o in everything:
            o.hide_render = True
        s0 = R._denoise(R._render(tmp, 'bare')[0], None, None, tmp)
        q = np.clip(AB.lum(s1) / np.maximum(AB.lum(s0), 1e-6), 0, 1)
        q = resize(q, W, H)
        shade = 1 - q ** 0.62                                               # as the film would show it, for a page that mixes display values
        shade = np.clip((shade - 0.012) / 0.988, 0, 1) * (0.92 if light == 'day' else 0.80)
        a1 = np.clip(a1, 0, 1)
        edge = np.minimum(np.minimum.outer(np.arange(H), np.full(W, 10 ** 6)), np.minimum(np.minimum.outer(np.full(H, 10 ** 6), np.arange(W)), 10 ** 6))
        gap = 16 * k                                                        # nothing may be cut off by the picture's own edge
        rx, ry = np.minimum(np.arange(W), W - 1 - np.arange(W)), np.minimum(np.arange(H), H - 1 - np.arange(H))
        soft = np.clip(np.minimum(rx[None, :], ry[:, None]) / gap, 0, 1)
        shade = shade * soft * soft * (3 - 2 * soft)
        F = R._develop(np.where(a1[..., None] > 0.003, c1 / np.maximum(a1, 0.003)[..., None], 0), tmp, ev)
        dark = np.array([0.030, 0.034, 0.040] if light == 'day' else [0.035, 0.022, 0.012])
        out = a1 + (1 - a1) * shade
        col = (F * a1[..., None] + dark * ((1 - a1) * shade)[..., None]) / np.maximum(out, 1e-4)[..., None]
        R._save(A['out'], np.where(out[..., None] > 0.002, col, dark), out)
        ys, xs = np.nonzero(a1 > 0.5)
        print(f'BOX {name}: the thing stands {xs.min() / k:.0f} to {xs.max() / k:.0f} across and {(H - ys.max()) / k:.0f} to {(H - ys.min()) / k:.0f} down, of {W / k:.0f} by {H / k:.0f}; its shadow at the edge {shade[:, -3].max():.3f} {shade[2].max():.3f}')
    print('SAVED', A['out'])


def resize(a, W, H):
    h, w = a.shape
    y, x = np.clip((np.arange(H) + 0.5) * h / H - 0.5, 0, h - 1), np.clip((np.arange(W) + 0.5) * w / W - 0.5, 0, w - 1)
    y0, x0 = np.minimum(y.astype(int), h - 2), np.minimum(x.astype(int), w - 2)
    fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    return (a[np.ix_(y0, x0)] * (1 - fx) + a[np.ix_(y0, x0 + 1)] * fx) * (1 - fy) + (a[np.ix_(y0 + 1, x0)] * (1 - fx) + a[np.ix_(y0 + 1, x0 + 1)] * fx) * fy


if __name__ == '__main__':
    main()
