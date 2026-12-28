"""The player's desk from straight above, in four lights (batch A23). Runs inside Blender, on room.py's set.

  blender -b -P above.py -- part=surface|paper light=morning|afternoon|dusk|night shape=wide|tall \\
      src=ASSETS prints=PRINTS out=OUT.png w=2640 h=1200 spp=48 oidn=OIDN

part=surface   the desk as it is seen
part=paper     the same light on a sheet of matt white paper that covers the whole desk: the lamp throws its shadow on it
               and is not seen. It lies under type, so it is developed for that: its shadows are lifted to a floor.

One unit of the game's stage (1280 by 800) is 0.75 mm of desk: at(u, v) turns a place on the stage into metres. The wide picture
runs on to 1760 units; u0= and u1= render a part of it. develop=LIGHT.npy skips the render and prints an earlier one again (every
render leaves its light beside the picture). The things that lie loose on the desk are in above_things.py.
"""
import math
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import room as R

MM = 0.00075                                                                # one unit of the stage, in metres
WIDE = 1760                                                                 # the wide picture runs on past the stage's 1280, for a wide window
H = 2.4                                                                     # the lens, above the desk


def at(u, v, z=0.0):
    return ((u - 640) * MM, (400 - v) * MM, z)


# ---------------------------------------------------------------- surfaces
def noise(nt, vec, scale, detail=4.0, rough=0.55, dist=0.0):
    n = R.nd(nt, 'TexNoise', {'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': dist})
    nt.links.new(vec, n.inputs['Vector'])
    return n.outputs['Fac']


def mix(nt, fac, a, b, mode='MIX'):
    m = R.nd(nt, 'MixRGB', blend_type=mode)
    for k, v in (('Fac', fac), ('Color1', a), ('Color2', b)):
        if hasattr(v, 'links'):
            nt.links.new(v, m.inputs[k])
        else:
            m.inputs[k].default_value = v
    return m.outputs[0]


def curve(nt, fac, stops):
    r = R.ramp(nt, stops)
    nt.links.new(fac, r.inputs['Fac'])
    return r.outputs['Color']


def add(nt, a, b, k=1.0):
    m = R.nd(nt, 'Math', operation='MULTIPLY_ADD')
    nt.links.new(a, m.inputs[0])
    m.inputs[1].default_value = k
    nt.links.new(b, m.inputs[2])
    return m.outputs[0]


def scan(nt, asset, tail, scale, rot=0.0, offset=(0, 0, 0), data=False):
    tc, mp = R.nd(nt, 'TexCoord'), R.nd(nt, 'Mapping')
    mp.inputs['Scale'].default_value, mp.inputs['Rotation'].default_value, mp.inputs['Location'].default_value = (scale,) * 3, (0, 0, rot), offset
    nt.links.new(tc.outputs['Object'], mp.inputs[0])
    n = R.img(nt, R.src(asset, tail), data=data)
    n.projection, n.projection_blend = 'BOX', 0.1
    nt.links.new(mp.outputs[0], n.inputs['Vector'])
    return n.outputs['Color']


def dust(nt, xyz, col, rough, amount):
    """Specks, a hair here and there and a thin uneven film, on what faces up."""
    v = R.nd(nt, 'TexVoronoi', {'Scale': 330.0, 'Randomness': 1.0})
    nt.links.new(xyz, v.inputs['Vector'])
    pick = R.nd(nt, 'SeparateColor')
    nt.links.new(v.outputs['Color'], pick.inputs[0])
    few = curve(nt, pick.outputs['Red'], [(0.905, 0.0), (0.93, 1.0)])
    size = curve(nt, v.outputs['Distance'], [(0.05, 1.0), (0.13, 0.0)])
    spots = mix(nt, 1.0, few, size, 'MULTIPLY')
    film = curve(nt, noise(nt, xyz, 4.0, 8.0, 0.65), [(0.42, 0.0), (0.80, 0.16)])
    k = mix(nt, 1.0, spots, film, 'ADD')
    k = mix(nt, 1.0, k, (amount,) * 3 + (1,), 'MULTIPLY')
    return mix(nt, k, col, (0.40, 0.38, 0.34, 1)), mix(nt, k, rough, (0.9, 0.9, 0.9, 1))


def walnut():
    """An old varnished walnut top: the figure of the veneer, a varnish worn thin where arms have lain, and one ring from a cup."""
    m, nt, b = R.mat('walnut-top')
    L = nt.links.new
    xyz = R.nd(nt, 'TexCoord').outputs['Object']
    col = scan(nt, 'walnut_veneer', '_diff_4k.jpg', 1 / 1.35, rot=math.pi / 2, offset=(0.13, 0.42, 0))
    hsv = R.nd(nt, 'HueSaturation', {'Hue': 0.496, 'Saturation': 0.94, 'Value': 0.52})
    L(col, hsv.inputs['Color'])
    col = mix(nt, 0.55, hsv.outputs[0], (*R.hexc('#A8754E'), 1), 'MULTIPLY')
    col = mix(nt, curve(nt, noise(nt, xyz, 2.2, 6.0), [(0.35, 0.0), (0.75, 0.55)]), col, mix(nt, 1.0, col, (0.52, 0.46, 0.42, 1), 'MULTIPLY'))
    # the pores of the wood, long and thin with the grain
    mp = R.nd(nt, 'Mapping')
    mp.inputs['Scale'].default_value = (70, 1500, 1500)
    L(xyz, mp.inputs[0])
    pores = curve(nt, noise(nt, mp.outputs[0], 1.0, 2.0), [(0.60, 0.0), (0.74, 0.5)])
    col = mix(nt, pores, col, mix(nt, 1.0, col, (0.40, 0.34, 0.30, 1), 'MULTIPLY'))
    sep = R.nd(nt, 'SeparateColor')
    L(scan(nt, 'walnut_veneer', '_arm_2k.jpg', 1 / 1.35, rot=math.pi / 2, offset=(0.13, 0.42, 0), data=True), sep.inputs[0])
    worn = curve(nt, noise(nt, xyz, 7.0, 7.0, 0.62, 0.7), [(0.42, 0.20), (0.70, 0.44)])
    rough = add(nt, sep.outputs['Green'], worn, 0.16)
    # the ring: the foot of a wet cup, darker at its edge, broken where the cup was dry
    cx, cy, _ = at(842, 47)
    for x, y, r0, k in ((cx, cy, 0.0362, 0.95), (cx + 0.013, cy - 0.006, 0.0360, 0.40)):
        d = R.nd(nt, 'VectorMath', operation='DISTANCE')
        flat = R.nd(nt, 'VectorMath', operation='MULTIPLY')
        flat.inputs[1].default_value = (1, 1, 0)
        L(xyz, flat.inputs[0])
        L(flat.outputs[0], d.inputs[0])
        d.inputs[1].default_value = (x + SHIFT[0], y + SHIFT[1], 0)
        wob = add(nt, noise(nt, xyz, 60.0, 3.0), d.outputs['Value'], 0.0011)
        band = curve(nt, scale01(nt, wob, r0 - 0.0040, r0 + 0.0022), [(0.0, 0.0), (0.30, 0.12), (0.72, 0.85), (0.86, 1.0), (1.0, 0.0)])
        gap = curve(nt, noise(nt, xyz, 24.0, 4.0), [(0.36, 0.05), (0.56, 1.0)])
        ring = mix(nt, 1.0, mix(nt, 1.0, band, gap, 'MULTIPLY'), (k,) * 3 + (1,), 'MULTIPLY')
        col = mix(nt, ring, col, mix(nt, 1.0, col, (0.30, 0.24, 0.20, 1), 'MULTIPLY'))
        rough = mix(nt, ring, rough, (0.62, 0.62, 0.62, 1))
    # short scratches in the varnish
    ms = R.nd(nt, 'Mapping')
    ms.inputs['Scale'].default_value, ms.inputs['Rotation'].default_value = (14, 700, 1), (0, 0, 0.5)
    L(xyz, ms.inputs[0])
    scr = curve(nt, noise(nt, ms.outputs[0], 1.0, 1.0), [(0.735, 0.0), (0.76, 0.35)])
    rough = mix(nt, scr, rough, (0.75, 0.75, 0.75, 1))
    col = mix(nt, scr, col, mix(nt, 1.0, col, (1.5, 1.4, 1.3, 1), 'MULTIPLY'))
    col, rough = dust(nt, xyz, col, rough, 0.55)
    L(col, b.inputs['Base Color'])
    L(rough, b.inputs['Roughness'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.20, 'Distance': 0.0002})
    bp.invert = True
    L(pores, bp.inputs['Height'])
    L(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = 0.25, 0.16
    return m


def scale01(nt, v, lo, hi):
    r = R.nd(nt, 'MapRange', {'From Min': lo, 'From Max': hi})
    nt.links.new(v, r.inputs['Value'])
    return r.outputs[0]


def leather(name='hide', dye='#273F2E', scale=1 / 0.42, rot=0.0, offset=(0, 0, 0), value=1.0):
    """Dyed hide with a pebbled grain: darker in the grain, paler and smoother where sleeves have polished it."""
    m, nt, b = R.mat(name)
    L = nt.links.new
    xyz = R.nd(nt, 'TexCoord').outputs['Object']
    bw = R.nd(nt, 'RGBToBW')
    L(scan(nt, 'leather_red_02', '_coll1_2k.jpg', scale, rot, offset), bw.inputs[0])
    lum = curve(nt, bw.outputs[0], [(0.0, 0.30 * value), (0.055, 0.80 * value), (0.16, min(1.0, 1.15 * value))])
    col = mix(nt, 1.0, lum, (*R.hexc(dye), 1), 'MULTIPLY')
    tone = noise(nt, xyz, 3.1, 7.0, 0.6, 0.4)
    col = mix(nt, curve(nt, tone, [(0.36, 0.42), (0.62, 0.0)]), col, mix(nt, 1.0, col, (0.60, 0.62, 0.60, 1), 'MULTIPLY'))
    rub = curve(nt, noise(nt, xyz, 5.3, 6.0, 0.62, 0.9), [(0.50, 0.0), (0.74, 0.5)])
    col = mix(nt, rub, col, mix(nt, 1.0, col, (1.27, 1.25, 1.18, 1), 'MULTIPLY'))
    sep = R.nd(nt, 'SeparateColor')
    L(scan(nt, 'leather_red_02', '_arm_2k.jpg', scale, rot, offset, data=True), sep.inputs[0])
    rough = add(nt, sep.outputs['Green'], curve(nt, noise(nt, xyz, 9.0, 6.0), [(0.3, 0.34), (0.7, 0.20)]), 0.42)
    # a few old scratches
    ms = R.nd(nt, 'Mapping')
    ms.inputs['Scale'].default_value, ms.inputs['Rotation'].default_value = (9, 420, 1), (0, 0, -0.9)
    L(xyz, ms.inputs[0])
    scr = curve(nt, noise(nt, ms.outputs[0], 1.0, 1.5), [(0.755, 0.0), (0.785, 0.30)])
    col = mix(nt, scr, col, mix(nt, 1.0, col, (1.9, 1.7, 1.45, 1), 'MULTIPLY'))
    col, rough = dust(nt, xyz, col, rough, 0.30)
    L(col, b.inputs['Base Color'])
    L(rough, b.inputs['Roughness'])
    b.inputs['Specular IOR Level'].default_value = 0.24
    bp = R.nd(nt, 'Bump', {'Strength': 0.55, 'Distance': 0.0006})
    L(scan(nt, 'leather_red_02', '_disp_2k.jpg', scale, rot, offset, data=True), bp.inputs['Height'])
    L(bp.outputs[0], b.inputs['Normal'])
    return m


def gilt():
    """Gold leaf tooled into leather a long time ago: it is whole in places and gone in others."""
    m, nt, b = R.mat('gilt', '#CDB074', Metallic=1.0, Roughness=0.36)
    xyz = R.nd(nt, 'TexCoord').outputs['Object']
    a = curve(nt, noise(nt, xyz, 55.0, 7.0, 0.7), [(0.30, 0.15), (0.46, 0.95)])
    nt.links.new(a, b.inputs['Alpha'])
    return m


def manila(name, col, seed=0.0, used=0.0):
    """Manila card: flecks of fibre, a rubbed and darkened edge, a soft crease or two."""
    m, nt, b = R.mat(name, col, Roughness=0.82, Specular_IOR_Level=0.25)
    xyz = R.nd(nt, 'TexCoord').outputs['Object']
    off = R.nd(nt, 'VectorMath', operation='ADD')
    off.inputs[1].default_value = (seed, seed * 0.7, 0)
    nt.links.new(xyz, off.inputs[0])
    p = off.outputs[0]
    c = mix(nt, curve(nt, noise(nt, p, 14.0, 8.0, 0.65), [(0.35, 0.34), (0.70, 0.0)]), (*R.hexc(col), 1), mix(nt, 1.0, (*R.hexc(col), 1), (0.80, 0.74, 0.62, 1), 'MULTIPLY'))
    fib = R.nd(nt, 'Mapping')
    fib.inputs['Scale'].default_value = (260, 1300, 1)
    nt.links.new(p, fib.inputs[0])
    c = mix(nt, curve(nt, noise(nt, fib.outputs[0], 1.0, 3.0), [(0.62, 0.0), (0.74, 0.22)]), c, (*R.hexc('#8A6636'), 1))
    c = mix(nt, curve(nt, noise(nt, p, 3.4, 5.0, 0.6, 1.0), [(0.56, 0.0), (0.72, 0.20)]), c, (*R.hexc('#9A7A48'), 1))
    if used:                                                               # hands, a stack above it, a cup that stood there once
        c = mix(nt, curve(nt, noise(nt, p, 9.0, 7.0, 0.62, 1.4), [(0.50, 0.0), (0.66, 0.34 * used)]), c, (*R.hexc('#8E6C40'), 1))
        scr = R.nd(nt, 'Mapping')
        scr.inputs['Scale'].default_value, scr.inputs['Rotation'].default_value = (22, 520, 1), (0, 0, 0.5)
        nt.links.new(p, scr.inputs[0])
        c = mix(nt, curve(nt, noise(nt, scr.outputs[0], 1.0, 4.0, 0.5, 0.6), [(0.69, 0.0), (0.76, 0.30 * used)]), c, (*R.hexc('#EBDDB8'), 1))
        ring = R.nd(nt, 'VectorMath', operation='LENGTH')
        away = R.nd(nt, 'VectorMath', operation='MULTIPLY_ADD')
        away.inputs[1].default_value, away.inputs[2].default_value = (1, 1, 0), (-0.066, 0.052, 0)
        nt.links.new(xyz, away.inputs[0])
        nt.links.new(away.outputs[0], ring.inputs[0])
        line = curve(nt, scale01(nt, ring.outputs['Value'], 0.030, 0.044), [(0.12, 0.0), (0.30, 0.35), (0.43, 1.0), (0.52, 0.0)])
        part = curve(nt, noise(nt, p, 17.0, 4.0), [(0.50, 0.0), (0.64, 0.46 * used)])
        c = mix(nt, mix(nt, 1.0, line, part, 'MULTIPLY'), c, (*R.hexc('#6B4526'), 1))
    wear = R.nd(nt, 'Attribute')
    wear.attribute_name = 'wear'
    rag = curve(nt, noise(nt, p, 90.0, 5.0), [(0.35, 0.25), (0.62, 1.0)])
    c = mix(nt, mix(nt, 1.0, wear.outputs['Color'], rag, 'MULTIPLY'), c, (*R.hexc('#7C5C34'), 1))
    c, ro = dust(nt, xyz, c, mix(nt, 0.0, (0.82,) * 3 + (1,), (0, 0, 0, 1)), 0.25)
    nt.links.new(c, b.inputs['Base Color'])
    bp = R.nd(nt, 'Bump', {'Strength': 0.25, 'Distance': 0.0003})
    nt.links.new(noise(nt, p, 700.0, 4.0), bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


# ---------------------------------------------------------------- the set
SHIFT = (0.0, 0.0)                                                          # the desk top's own middle, for the ring


def strip(name, path, w, m, z):
    """A flat ribbon along a path of points (x, y), mitred at its corners: a tooled line."""
    n, v, f = len(path), [], []
    for i in range(n):
        p, a, b = R.Vector(path[i]), R.Vector(path[i - 1]), R.Vector(path[(i + 1) % n])
        d1, d2 = (p - a).normalized(), (b - p).normalized()
        s = R.Vector((-(d1 + d2).y, (d1 + d2).x)).normalized() * (w / 2) / max(0.4, math.cos(d1.angle(d2) / 2))
        v += [(p.x - s.x, p.y - s.y, z), (p.x + s.x, p.y + s.y, z)]
    f = [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1) for i in range(n)]
    return R.put(name, R.mesh(name, v, f), m)


def desk_pad(cx, cy, w, h, rz):
    """The pad: a board under one hide, a strip turned over each end, a groove and a gilt line tooled inside them."""
    hide, ends = leather(offset=(0.11, 0.07, 0)), leather('hide-ends', dye='#243B2B', rot=0.5, offset=(0.4, 0.2, 0))
    root = R.bpy.data.objects.new('pad', None)
    R.SC.collection.objects.link(root)
    root.location, root.rotation_euler = (cx, cy, 0), (0, 0, rz)
    out = [R.box('pad-board', (w, h, 0.0052), hide, (0, 0, 0.0026), bevel=0.0021)]
    e = 0.052
    for s in (-1, 1):
        out.append(R.box('pad-end', (e, h + 0.0036, 0.0030), ends, (s * (w / 2 - e / 2 + 0.0012), 0, 0.0062 - 0.0006), bevel=0.0013))
    x, y = w / 2 - e - 0.0125, h / 2 - 0.0135
    gold, dark = gilt(), R.mat('groove', '#0A1710', Roughness=0.8)[0]
    out += [strip('groove', [(-x, -y), (x, -y), (x, y), (-x, y)], 0.0022, dark, 0.00530), strip('tooled', [(-x, -y), (x, -y), (x, y), (-x, y)], 0.0011, gold, 0.00536)]
    x, y = x - 0.0036, y - 0.0036
    out.append(strip('tooled-in', [(-x, -y), (x, -y), (x, y), (-x, y)], 0.0005, gold, 0.00536))
    for o in out:
        o.parent = root
    return out


def tape(p, rz):
    """The cotton tape a file is tied with: faded red, once round, lying flat on the folder and turned over its edge."""
    m, nt, b = R.mat('tape', '#8E3A34', Roughness=0.95, Sheen_Weight=0.2)
    mp = R.nd(nt, 'Mapping')
    mp.inputs['Scale'].default_value = (2600, 500, 1)
    nt.links.new(R.nd(nt, 'TexCoord').outputs['Object'], mp.inputs[0])
    nt.links.new(mix(nt, noise(nt, mp.outputs[0], 1.0, 2.0), (*R.hexc('#7A2E2A'), 1), (*R.hexc('#A85C52'), 1)), b.inputs['Base Color'])
    top, half, w = 0.0255, 0.1245, 0.0045
    prof = [(-half - 0.0022, 0.001), (-half - 0.0018, top * 0.6), (-half + 0.0004, top - 0.0008), (-half + 0.004, top), (-0.05, top + 0.0006), (0.03, top + 0.0002), (0.1195, top), (0.1222, top - 0.0010), (0.1230, top * 0.6), (0.1232, 0.001)]
    v = [(x, y + 0.0006 * math.sin(x * 60), z) for x, z in prof for y in (-w / 2, w / 2)]
    f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(prof) - 1)]
    o = R.put('tape', R.mesh('tape', v, f), m, p, (0, 0, rz), smooth=True)
    s = o.modifiers.new('thick', 'SOLIDIFY')
    s.thickness, s.offset = 0.0005, 1
    return [o]


def lamp_brass():
    return R.brass('lamp-brass', '#AB9058', rough=0.30, tarnish=0.14, wear=(0.92, 1.15))


def the_set(K, tall):
    """Everything on the desk. Returns (lamp pieces that can shade a sheet of paper, the rest)."""
    global SHIFT
    w, d, back = 3.0, 2.6, 0.62
    SHIFT = (0.0, -(back - d / 2))
    rest = [R.box('desk-top', (w, d, 0.036), walnut(), (0, back - d / 2, -0.018), bevel=0.006)]
    K.manila = manila('folders', '#CDB582')
    if tall:
        # the phone's own desk: a strip of walnut at its head, and more hide below than any page needs. No edge of the pad
        # runs down the picture, so its lower end can dissolve into the leather tile
        rest += desk_pad(*at(690, 1636)[:2], 0.90, 2.34, 0.006)
        lp, rz = at(462, 112), -0.16
    else:
        rest += desk_pad(*at(629, 498)[:2], 0.822, 0.596, -0.0045)
        lp, rz = at(247, 98), -0.13
        rest += R.pen(K, at(1118, 205, 0.0148), rz=0.36)
        rest += R.clear_glass(R.bring('round_spectacles', None, loc=at(985, 54, 0.0215), rot=(0.0, 0, 2.98)))
        rest += R.files(K, at(1352, 476), rz=0.075, n=3, seed=5, flat=True)
        for o in rest:
            if o.name.startswith('paper5'):                                 # pressed flat by what lies on them: no corner may come up through a folder
                o.scale.z = 0.3
        rest += tape(at(1352, 452), 0.092)
    K.brass = lamp_brass()
    lamp = R.lamp(K, lp, rz=rz, lit=LAMP, power=POWER)
    bottle_green()
    honest_glass()
    if LAMP:                                                               # the eye takes half the yellow out of a lamp it has sat under for an hour
        next(n for n in R.bpy.data.materials['filament'].node_tree.nodes if n.type == 'EMISSION').inputs['Color'].default_value = (1.0, 0.80, 0.57, 1)
    return lamp, rest


def bottle_green():
    """The shade, a little greyer than room.py has it: seen from above it fills a corner, and pure green there looks printed."""
    nt = R.bpy.data.materials['shade-green'].node_tree
    nt.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*R.hexc('#0B2F1D'), 1)
    for n in nt.nodes:
        if n.type == 'VALTORGB':
            for el, c in zip(n.color_ramp.elements, ('#93BE82', '#5C9468', '#33694C', '#1C4331')):
                el.color = (*R.hexc(c), 1)


def honest_glass():
    """Clear lenses let the light through: without this the back of a lens turns it away and its shadow is black."""
    m = R.bpy.data.materials.get('thin-glass')
    if m:
        nt = m.node_tree
        mx = next(n for n in nt.nodes if n.type == 'MIX_SHADER')
        old = mx.inputs['Fac'].links[0].from_socket
        lp, fr, k = R.nd(nt, 'LightPath'), R.nd(nt, 'Math', operation='MINIMUM'), R.nd(nt, 'Math', operation='MULTIPLY')
        fr.inputs[1].default_value = 0.22
        inv = R.nd(nt, 'Math', operation='SUBTRACT')
        inv.inputs[0].default_value = 0.94
        nt.links.new(lp.outputs['Is Shadow Ray'], inv.inputs[1])
        nt.links.new(old, fr.inputs[0])
        nt.links.new(fr.outputs[0], k.inputs[0])
        nt.links.new(inv.outputs[0], k.inputs[1])
        k.use_clamp = True
        nt.links.new(k.outputs[0], mx.inputs['Fac'])


# ---------------------------------------------------------------- light
def panes(d, us, vs, bar, dist=1.25, sky=(0, 0, 0)):
    """The window between the sun and the desk: its frame and its bars throw their shadows; nothing of it is seen.
    d: the sun's direction. us, vs: where the bars stand, across and up, in metres about the line to the middle of the desk."""
    dv = R.Vector(d).normalized()
    right = dv.cross(R.Vector((0, 0, 1))).normalized()
    up = right.cross(dv).normalized()
    mid = R.Vector((0, 0, 0)) - dv * dist
    m = R.mat('sash', '#4A3A28', Roughness=0.7)[0]
    def slab(u0, v0, u1, v1):
        me = R.mesh('sash', [mid + right * u + up * v for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))], [(0, 1, 2, 3)])
        o = R.put('sash', me, m)
        o.visible_camera = o.visible_glossy = o.visible_diffuse = False
    for i, u in enumerate(us):
        w = bar[0] if 0 < i < len(us) - 1 else 0.9
        a = u if i else u - w
        slab(a - (w / 2 if 0 < i < len(us) - 1 else 0), vs[0] - 1, a + (w / 2 if 0 < i < len(us) - 1 else w), vs[-1] + 1)
    for i, v in enumerate(vs):
        w = bar[1] if 0 < i < len(vs) - 1 else 0.9
        a = v if i else v - w
        slab(us[0] - 1, a - (w / 2 if 0 < i < len(vs) - 1 else 0), us[-1] + 1, a + (w / 2 if 0 < i < len(vs) - 1 else w))


def reflected_window(col, power, loc=(-2.2, 1.0, 1.7), size=(1.3, 1.7)):
    """What gloss sees of the window: six bright panes with bars between them. It lights nothing."""
    m = R.bpy.data.materials.new('panes')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = R.nd(nt, 'Emission', {'Color': (*col, 1), 'Strength': power})
    nt.links.new(e.outputs[0], R.nd(nt, 'OutputMaterial').inputs['Surface'])
    q = (R.Vector((0, 0, 0)) - R.Vector(loc)).to_track_quat('-Z', 'Y').to_matrix()
    for i in range(2):
        for j in range(3):
            x0, y0 = -size[0] / 2 + i * size[0] / 2 + 0.03, -size[1] / 2 + j * size[1] / 3 + 0.03
            x1, y1 = x0 + size[0] / 2 - 0.06, y0 + size[1] / 3 - 0.06
            o = R.put('pane', R.mesh('pane', [R.Vector(loc) + q @ R.Vector((x, y, 0)) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [(0, 1, 2, 3)]), m)
            o.visible_camera = o.visible_diffuse = o.visible_shadow = o.visible_transmission = False


LAMP, POWER = False, 34.0


def bars(first, step, tall):
    """Where the bars stand. The phone's desk is long, so its window goes on."""
    return [first + step * i for i in range(7 if tall else 4)]


def light_the_room(light, tall=False):
    """The four lights. Returns the exposure the picture is developed at."""
    if light == 'morning':
        R.ambient(0.62, (0.90, 0.96, 1.0), rot=1.2)
        R.area('sky', (-1.9, 0.9, 1.5), (0.1, 0, 0), (1.3, 1.7), 34, (0.80, 0.90, 1.0))
        reflected_window((0.86, 0.94, 1.0), 3.0)
        d = (0.86, -0.34, -0.56)
        R.sun(d, 7.8, (1.0, 0.95, 0.86), angle=2.7)
        panes(d, bars(-0.85, 0.49, tall) + ([] if tall else [1.11]), bars(-0.94, 0.38, True), (0.066, 0.050))
        return 0.42
    if light == 'afternoon':
        R.ambient(0.62, (1.0, 0.95, 0.87), rot=1.2)
        R.area('sky', (-1.9, 0.9, 1.5), (0.1, 0, 0), (1.3, 1.7), 20, (0.92, 0.94, 1.0))
        reflected_window((1.0, 0.94, 0.82), 3.0)
        d = (0.46, -0.44, -0.90)
        R.sun(d, 6.0, (1.0, 0.83, 0.61), angle=3.0)
        panes(d, bars(-0.85, 0.63, tall), bars(-0.75, 0.585, tall), (0.060, 0.046))
        return 0.22
    if light == 'dusk':
        R.ambient(0.26, (0.50, 0.68, 1.0), rot=1.2)
        R.area('sky', (-1.9, 0.9, 1.4), (0.15, -0.05, 0), (1.2, 1.7), 78, (0.34, 0.54, 1.0))
        reflected_window((0.42, 0.60, 1.0), 1.1)
        if tall:                                                           # the desk runs on past the window's reach: the rest of the room lights it
            R.area('room', (-0.5, -1.25, 1.9), (0.05, -0.95, 0), (1.6, 1.8), 20, (0.74, 0.80, 1.0))
        return 0.30
    R.ambient(0.030, (0.80, 0.86, 1.0), rot=1.2)
    reflected_window((0.10, 0.14, 0.26), 0.5)
    if tall:
        R.area('room', (-0.5, -1.0, 1.9), (0.0, -0.8, 0), (1.8, 2.0), 24, (1.0, 0.86, 0.68))
    return 0.02


def camera(shape, w, h):
    c = R.bpy.data.cameras.new('camera')
    o = R.bpy.data.objects.new('camera', c)
    R.SC.collection.objects.link(o)
    R.SC.camera = o
    c.sensor_width, c.sensor_fit, c.clip_end = 36, 'HORIZONTAL', 50
    if shape == 'wide':
        # the desk from u0 to u1 of the stage, 800 high; the lens stands over the middle of the first 1280 whatever the frame takes in
        u0, u1 = float(R.ARG.get('u0', 0)), float(R.ARG.get('u1', WIDE))
        c.lens = 36 * H / ((u1 - u0) * MM)
        c.shift_x = ((u0 + u1) / 2 - 640) / (u1 - u0)
        o.location, o.rotation_euler = (0, 0, H), (0.0, 0.0, 0.0022)
    else:
        # 0.42 m across; the lens stands over the head of the picture and is shifted down it, so the lamp is seen as it is on the wide one
        W = 0.42
        c.lens = 36 * H / W
        x, y, _ = at(360 + 280, 0)
        drop = W * h / w
        o.location = (x, y - 0.30, H)
        c.shift_y = -(drop / 2 - 0.30) / W
    f = float(R.ARG.get('f', 5.6))
    c.dof.use_dof, c.dof.focus_distance, c.dof.aperture_fstop, c.dof.aperture_blades, c.dof.aperture_rotation = True, H - 0.006, f * c.lens / 90, 7, 0.3
    return o


# ---------------------------------------------------------------- the darkroom
def lum(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


INK = lum(np.array([R.hexc('#1D1A16')]))[0]


# the paper's own colour where the light is full, and the colour it takes in that light's shadow
# (and, under the end of the phone's picture, the flat colour the page goes on in: ui/kit/deskset.js has the same)
BELOW = {'morning': '#F1EADA', 'afternoon': '#F0E7D1', 'dusk': '#B4B2B0', 'night': '#C1AE8A'}
PAPER = {'morning': ('#F4EDDD', '#BABAB8'), 'afternoon': ('#F4EBD6', '#BDB8AE'), 'dusk': ('#F0DDB4', '#9A9897'), 'night': ('#F0DDB4', '#9F8F74')}


def develop_paper(lin, light, tall=False):
    """Light on white paper, developed to lie under type: the brightest place has the paper's own colour, the darkest is held at
    a floor where ink still reads (over 7 to 1 by day, over 5 to 1 by lamp; a phone's page, most of which lies beyond the lamp, is
    lifted further), and between them the light keeps its order and
    its shapes."""
    lamp = light in ('dusk', 'night')
    hi, lo = (np.array(R.hexc(c)) for c in PAPER[light])
    top, floor = lum(hi), ((8.0 if tall else 5.8) if lamp else 8.8) * (INK + 0.05) - 0.05
    L = lum(lin)
    t = np.clip(L / np.percentile(L, 99.2), 0, 1.0) ** (0.50 if lamp else 0.80)
    least = np.percentile(t, 0.3)
    t = np.clip((t - least) / (1 - least), 0, 1)
    k = ((1 - t) ** 1.3)[..., None]
    rgb = hi / top * (1 - k) + lo / lum(lo) * k
    out = to_srgb(np.minimum(rgb * (floor + (top - floor) * t)[..., None], 1))
    if tall:                                                               # rows run from the bottom up: the last tenth goes over into the flat colour
        f = np.clip(np.arange(out.shape[0]) / (0.12 * out.shape[0]), 0, 1)
        f = (f * f * (3 - 2 * f))[:, None, None]
        out = to_srgb(np.array(R.hexc(BELOW[light]))) * (1 - f) + out * f
    return out


def dodge(lin, light, shape):
    """The phone's picture runs a metre past the lamp; its lower part is held back under the enlarger, so by lamp the leather there
    is still leather."""
    if shape != 'tall' or light not in ('dusk', 'night'):
        return lin
    y = 1 - np.arange(lin.shape[0]) / lin.shape[0]                          # rows run from the bottom up
    t = np.clip((y - 0.20) / 0.34, 0, 1)
    return lin * (1 + {'dusk': 0.7, 'night': 1.7}[light] * t * t * (3 - 2 * t))[:, None, None]


def contrast(srgb):
    a = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
    return (lum(a) + 0.05) / (INK + 0.05)


def main():
    global LAMP, POWER
    A = R.start(sys.argv)
    light, shape, part = A.get('light', 'morning'), A.get('shape', 'wide'), A.get('part', 'surface')
    LAMP = light in ('dusk', 'night')
    POWER = {'dusk': 13.0, 'night': 27.0}.get(light, 34.0)
    if A.get('develop'):                                                    # light already rendered (the .npy beside an earlier picture): the darkroom only
        lin = np.load(A['develop'])
        if part == 'paper':
            F = develop_paper(lin, light, shape == 'tall')
            print(f'PAPER {light} {shape}: ink {contrast(F).min():.2f} to {contrast(F).max():.2f} to 1')
        else:
            with tempfile.TemporaryDirectory() as tmp:
                F = R._develop(dodge(lin, light, shape), tmp, light_the_room(light, shape == 'tall') + float(A.get('ev', 0)))
        R._save(A['out'], F)
        return print('SAVED', A['out'])
    lamp, rest = the_set(R.Kit(), shape == 'tall')
    ev = light_the_room(light, shape == 'tall') + float(A.get('ev', 0))
    camera(shape, int(A['w']), int(A['h']))
    if part == 'paper':
        for o in rest:
            if not o.name.startswith(('desk', 'pad')):
                R.bpy.data.objects.remove(o, do_unlink=True)                 # a sheet lies over these: they have no shadow on it
        for o in lamp:
            o.visible_camera = False
            if o.name.startswith('lamp-foot'):
                o.visible_shadow = o.visible_diffuse = False                # no sheet lies under the foot
        white = R.mat('white', '#E9E6DF', Roughness=1.0, Specular_IOR_Level=0.0)[0]
        R.put('sheet', R.mesh('sheet', [(-1.5, -1.95, 0.0092), (1.5, -1.95, 0.0092), (1.5, 0.6, 0.0092), (-1.5, 0.6, 0.0092)], [(0, 1, 2, 3)]), white)
    R.SC.render.film_transparent = False
    with tempfile.TemporaryDirectory() as tmp:
        fc, _, alb, nrm = R._render(tmp, part)
        if part == 'paper':
            fc = R._denoise(fc, None, None, tmp)
            np.save(A['out'][:-4] + '.npy', fc.astype(np.float32))
            F = develop_paper(fc, light, shape == 'tall')
            k = contrast(F)
            print(f'PAPER {light} {shape}: ink {k.min():.2f} to {k.max():.2f} to 1')
        else:
            fc = R._denoise(fc, alb, nrm, tmp)
            np.save(A['out'][:-4] + '.npy', fc.astype(np.float32))
            F = R._develop(dodge(fc, light, shape), tmp, ev)
        R._save(A['out'], F)
    print('SAVED', A['out'])


if __name__ == '__main__':
    main()
