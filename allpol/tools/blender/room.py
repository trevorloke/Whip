"""The member's office, as a set: one room, one desk and the things on it, one lamp, one window. desk.py and window.py
put the camera in it. Runs inside Blender 4.0 or later (Cycles, processor only); nothing here opens a .blend file.

Every picture is rendered in two layers from one scene: the back (what is behind) and the front (what is before it),
each lit by everything. They are cleaned in linear light with Intel's Open Image Denoise (the albedo and the normals
guide it, so grain and paper fibre survive), laid together, and only then given the film's response. So:

  OUT.png         the picture
  OUT-back.png    the back alone, whole behind the front
  OUT-front.png   the front with an alpha channel, such that front over back is the picture

Units are metres. x runs right, y away from the chair, z up; the desk top is z = 0.
"""
import math
import os
import random
import subprocess
import sys
import tempfile
import time

import addon_utils
import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector

ARG = {}
SC = None


def start(argv):
    """KEY=VALUE arguments after '--'. src= the fetched assets, prints= prints.py's output, out=, w=, h=, spp=, oidn="""
    global SC
    ARG.update(dict(a.split('=', 1) for a in argv[argv.index('--') + 1:]))
    addon_utils.enable('cycles', default_set=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable('cycles', default_set=True)
    addon_utils.enable('io_scene_gltf2', default_set=True)
    SC = bpy.context.scene
    SC.render.engine = 'CYCLES'
    cy = SC.cycles
    cy.device = 'CPU'
    cy.samples = int(ARG.get('spp', 96))
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = float(ARG.get('noise', 0.035))
    cy.seed = 1979
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces, cy.transparent_max_bounces = 7, 3, 4, 6, 12
    cy.caustics_reflective = cy.caustics_refractive = False
    cy.sample_clamp_indirect, cy.sample_clamp_direct = 4.0, 40.0
    cy.use_denoising = False
    SC.render.resolution_x, SC.render.resolution_y = int(ARG['w']), int(ARG['h'])
    SC.render.resolution_percentage = 100
    SC.render.film_transparent = True
    SC.view_settings.view_transform = 'AgX'
    SC.view_settings.look = 'AgX - Medium High Contrast'
    return ARG


# ---------------------------------------------------------------- materials
def hexc(h):
    c = [int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def nd(nt, kind, inputs=None, **props):
    n = nt.nodes.new('ShaderNode' + kind)
    for k, v in props.items():
        setattr(n, k, v)
    for k, v in (inputs or {}).items():
        n.inputs[k].default_value = v
    return n


def mat(name, col='#808080', **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexc(col), 1)
    for k, v in inputs.items():
        b.inputs[k.replace('_', ' ')].default_value = v
    return m, nt, b


def img(nt, path, data=False, extension='REPEAT'):
    n = nd(nt, 'TexImage')
    n.image = bpy.data.images.load(path, check_existing=True)
    n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    n.extension = extension
    return n


def src(asset, tail):
    d = os.path.join(ARG['src'], asset)
    for root, _, files in os.walk(d):
        for f in sorted(files):
            if f.endswith(tail):
                return os.path.join(root, f)
    raise SystemExit(f'{asset}: no file {tail}; run tools/blender/fetch.py first')


def ramp(nt, stops):
    r = nd(nt, 'ValToRGB')
    e = r.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (p, c) in zip(e, stops):
        el.position = p
        el.color = (c, c, c, 1) if isinstance(c, (int, float)) else (*c, 1)
    return r


def scanned(name, asset, res, scale, tint=None, value=1.0, sat=1.0, rough=(0.0, 1.0), bump=1.0, coat=0.0, dust=0.0, rot=0.0, offset=(0, 0, 0), extension='REPEAT', boxmap=True, smudge=0.0):
    """A photographed surface on an object, by its own coordinates in metres (scale = tiles a metre)."""
    m, nt, b = mat(name)
    L = nt.links.new
    tc = nd(nt, 'TexCoord')
    mp = nd(nt, 'Mapping')
    mp.inputs['Scale'].default_value = (scale,) * 3
    mp.inputs['Rotation'].default_value = (0, 0, rot)
    mp.inputs['Location'].default_value = offset
    L(tc.outputs['Object'], mp.inputs['Vector'])
    t = {}
    for k in ('diff', 'nor_gl', 'arm'):
        n = img(nt, src(asset, f'_{k}_{res}.jpg'), data=k != 'diff', extension=extension)
        if boxmap:
            n.projection, n.projection_blend = 'BOX', 0.2
        L(mp.outputs['Vector'], n.inputs['Vector'])
        t[k] = n
    hsv = nd(nt, 'HueSaturation', {'Saturation': sat, 'Value': value})
    L(t['diff'].outputs['Color'], hsv.inputs['Color'])
    col = hsv.outputs['Color']
    if tint:                                                               # keep the skin of it, change the dye
        bw = nd(nt, 'RGBToBW')
        L(col, bw.inputs[0])
        mul = nd(nt, 'MixRGB', {'Fac': 1.0, 'Color2': (*hexc(tint), 1)}, blend_type='MULTIPLY')
        L(bw.outputs[0], mul.inputs['Color1'])
        col = mul.outputs[0]
    sep = nd(nt, 'SeparateColor')
    L(t['arm'].outputs['Color'], sep.inputs[0])
    rr = nd(nt, 'MapRange', {'To Min': rough[0], 'To Max': rough[1]})
    L(sep.outputs['Green'], rr.inputs['Value'])
    r_out = rr.outputs[0]
    if smudge:                                                             # where hands have been: soft patches of grease
        n = nd(nt, 'TexNoise', {'Scale': 11.0, 'Detail': 5.0, 'Roughness': 0.6, 'Distortion': 0.8})
        L(tc.outputs['Object'], n.inputs['Vector'])
        s = ramp(nt, [(0.45, 0.0), (0.62, 1.0)])
        L(n.outputs['Fac'], s.inputs['Fac'])
        a = nd(nt, 'Math', operation='MULTIPLY_ADD')
        L(s.outputs['Color'], a.inputs[0])
        a.inputs[1].default_value = smudge
        L(r_out, a.inputs[2])
        r_out = a.outputs[0]
    if dust:                                                               # specks and a thin film, on what faces up
        v = nd(nt, 'TexVoronoi', {'Scale': 420.0, 'Randomness': 1.0})
        L(tc.outputs['Object'], v.inputs['Vector'])
        sp = ramp(nt, [(0.0, 1.0), (0.10, 1.0), (0.16, 0.0)])
        L(v.outputs['Distance'], sp.inputs['Fac'])
        pick = nd(nt, 'SeparateColor')
        L(v.outputs['Color'], pick.inputs[0])
        few = nd(nt, 'Math', operation='GREATER_THAN')
        few.inputs[1].default_value = 0.86
        L(pick.outputs['Red'], few.inputs[0])
        k = nd(nt, 'Math', operation='MULTIPLY')
        L(sp.outputs['Color'], k.inputs[0])
        L(few.outputs[0], k.inputs[1])
        film = nd(nt, 'TexNoise', {'Scale': 3.0, 'Detail': 7.0})
        L(tc.outputs['Object'], film.inputs['Vector'])
        kk = nd(nt, 'Math', operation='MULTIPLY_ADD')
        L(film.outputs['Fac'], kk.inputs[0])
        kk.inputs[1].default_value = 0.10
        L(k.outputs[0], kk.inputs[2])
        g = nd(nt, 'Math', operation='MULTIPLY')
        L(kk.outputs[0], g.inputs[0])
        g.inputs[1].default_value = dust
        g.use_clamp = True
        dm = nd(nt, 'MixRGB', {'Color2': (0.42, 0.40, 0.36, 1)})
        L(g.outputs[0], dm.inputs['Fac'])
        L(col, dm.inputs['Color1'])
        col = dm.outputs[0]
        rm = nd(nt, 'MixRGB', {'Color2': (0.9, 0.9, 0.9, 1)})
        L(g.outputs[0], rm.inputs['Fac'])
        L(r_out, rm.inputs['Color1'])
        r_out = rm.outputs[0]
    L(col, b.inputs['Base Color'])
    L(r_out, b.inputs['Roughness'])
    if boxmap:                                                             # no tangents on a box map: the light and dark of the scan is the height
        bp = nd(nt, 'Bump', {'Strength': 0.5 * bump, 'Distance': 0.0006})
        L(t['diff'].outputs['Color'], bp.inputs['Height'])
        L(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.14
    return m


def paper(name, tint='#F2EDE0', image=None, rough=0.75):
    m, nt, b = mat(name, tint, Roughness=rough, Specular_IOR_Level=0.3)
    tc = nd(nt, 'TexCoord')
    if image:
        t = img(nt, image, extension='EXTEND')
        nt.links.new(tc.outputs['UV'], t.inputs['Vector'])
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    n = nd(nt, 'TexNoise', {'Scale': 900.0, 'Detail': 4.0})
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    bp = nd(nt, 'Bump', {'Strength': 0.15, 'Distance': 0.0002})
    nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m


def brass(name='brass', col='#B98F45', brushed=False, rough=0.2, tarnish=0.55, wear=(0.75, 1.9)):
    """Lacquered brass that has been handled: the shine comes and goes."""
    m, nt, b = mat(name, col, Metallic=1.0)
    L = nt.links.new
    tc = nd(nt, 'TexCoord')
    n = nd(nt, 'TexNoise', {'Scale': 38.0, 'Detail': 6.0, 'Roughness': 0.65, 'Distortion': 0.6})
    L(tc.outputs['Object'], n.inputs['Vector'])
    rr = nd(nt, 'MapRange', {'From Min': 0.35, 'From Max': 0.7, 'To Min': rough * wear[0], 'To Max': rough * wear[1]})
    L(n.outputs['Fac'], rr.inputs['Value'])
    L(rr.outputs[0], b.inputs['Roughness'])
    tn = nd(nt, 'MixRGB', {'Color1': (*hexc(col), 1), 'Color2': (*hexc('#7E5A28'), 1)})
    t2 = nd(nt, 'TexNoise', {'Scale': 9.0, 'Detail': 8.0})
    L(tc.outputs['Object'], t2.inputs['Vector'])
    tr = ramp(nt, [(0.52, 0.0), (0.80, tarnish)])
    L(t2.outputs['Fac'], tr.inputs['Fac'])
    L(tr.outputs['Color'], tn.inputs['Fac'])
    L(tn.outputs[0], b.inputs['Base Color'])
    if brushed:
        mp = nd(nt, 'Mapping')
        mp.inputs['Scale'].default_value = (6, 1400, 1400)
        L(tc.outputs['Object'], mp.inputs['Vector'])
        h = nd(nt, 'TexNoise', {'Scale': 1.0, 'Detail': 3.0})
        L(mp.outputs[0], h.inputs['Vector'])
        bp = nd(nt, 'Bump', {'Strength': 0.10, 'Distance': 0.0002})
        L(h.outputs['Fac'], bp.inputs['Height'])
        L(bp.outputs[0], b.inputs['Normal'])
    return m


# ---------------------------------------------------------------- shapes
def put(name, me, material, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False, bevel=0.0):
    o = bpy.data.objects.new(name, me)
    SC.collection.objects.link(o)
    o.location, o.rotation_euler = loc, Euler(rot)
    for m in material if isinstance(material, (list, tuple)) else [material]:
        me.materials.append(m)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if bevel:
        md = o.modifiers.new('bevel', 'BEVEL')
        md.width, md.segments, md.limit_method = bevel, 3, 'ANGLE'
        md.harden_normals = False
    return o


def mesh(name, verts, faces, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uvs:
        uv = me.uv_layers.new(name='UVMap')
        for lp in me.loops:
            uv.data[lp.index].uv = uvs[lp.vertex_index]
    me.update()
    return me


def box(name, size, material, loc, rot=(0, 0, 0), bevel=0.0):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for c in (-z, z) for b in (-y, y) for a in (-x, x)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return put(name, mesh(name, v, f), material, loc, rot, bevel=bevel)


def lathe(name, profile, material, loc, sx=1.0, seg=96, rot=(0, 0, 0)):
    """profile: (radius, z) from the bottom up."""
    v, f, n = [], [], len(profile)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        v += [(r * math.cos(a) * sx, r * math.sin(a), z) for r, z in profile]
    for i in range(seg):
        j = (i + 1) % seg
        f += [(i * n + k, j * n + k, j * n + k + 1, i * n + k + 1) for k in range(n - 1)]
    o = put(name, mesh(name, v, f), material, loc, rot, smooth=True)
    md = o.modifiers.new('edge', 'EDGE_SPLIT')
    md.split_angle = math.radians(42)
    return o


def tube(name, pts, r, material, loc=(0, 0, 0), rot=(0, 0, 0), cyclic=False, smooth=True):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u, cu.use_fill_caps = '3D', r, 8, 16, True
    sp = cu.splines.new('BEZIER' if smooth else 'POLY')
    P = sp.bezier_points if smooth else sp.points
    P.add(len(pts) - 1)
    for p, c in zip(P, pts):
        if smooth:
            p.co, p.handle_left_type, p.handle_right_type = c, 'AUTO', 'AUTO'
        else:
            p.co = (*c, 1)
    sp.use_cyclic_u = cyclic
    o = bpy.data.objects.new(name, cu)
    SC.collection.objects.link(o)
    o.location, o.rotation_euler = loc, Euler(rot)
    cu.materials.append(material)
    return o


def sheet(name, w, h, material, loc, rz=0.0, curl=0.004, wave=0.0006, seed=0, thick=0.00012):
    """Paper: a lifted corner and a little cockle, so its edge catches the light."""
    r = random.Random(seed)
    nx, ny, ph, c = 40, 50, [r.uniform(0, 6.28) for _ in range(4)], r.choice([(1, -1), (-1, -1), (1, 1)])
    v, uv = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = 2 * i / nx - 1, 2 * j / ny - 1
            d = max(0.0, x * c[0] + y * c[1] - 1.0)
            z = curl * 2.4 * d * d + wave * (1.6 + math.sin(x * 2.3 + ph[0]) * math.sin(y * 1.7 + ph[1]) + 0.5 * math.sin(x * 4.1 + ph[2] + y * 3))
            v.append((x * w / 2, y * h / 2, z))
            uv.append((i / nx, j / ny))
    k = nx + 1
    f = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(ny) for i in range(nx)]
    o = put(name, mesh(name, v, f, uv), material, loc, (0, 0, rz), smooth=True)
    md = o.modifiers.new('thick', 'SOLIDIFY')
    md.thickness, md.offset = thick, 1
    return o


def bring(asset, want=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, recentre=False):
    """Import a fetched model and stand it somewhere. want: a list of object names to keep. Returns the objects."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=src(asset, '.gltf'))
    new = [o for o in bpy.data.objects if o not in before]
    keep = []
    for o in new:
        if o.type != 'MESH' or (want is not None and o.name.split('.')[0] not in want):
            bpy.data.objects.remove(o, do_unlink=True)
        else:
            keep.append(o)
    bpy.context.view_layer.update()
    M = Euler(rot).to_matrix().to_4x4()
    for o in keep:
        w = o.matrix_world.copy()
        o.parent = None
        if recentre:
            bb = [w @ Vector(c) for c in o.bound_box]
            mid = Vector([(min(b[i] for b in bb) + max(b[i] for b in bb)) / 2 for i in range(3)])
            w.translation = w.translation - mid
        w = M @ w
        w.translation = w.translation * scale + Vector(loc)
        o.matrix_world = w @ __import__('mathutils').Matrix.Scale(scale, 4)
    return keep


def pieces(bm):
    """The separate pieces of a mesh, each a list of its vertices."""
    seen, out = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        seen.add(v)
        todo, piece = [v], []
        while todo:
            a = todo.pop()
            piece.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    todo.append(b)
        out.append(piece)
    return out


def clock(loc, rz, hour, minute):
    """The mantel clock, its two hands set. The model stands at three o'clock; its hands turn about (0, 0.0915)."""
    objs = bring('mantel_clock_01')
    for o in objs:
        if o.name.startswith('mantel_clock_01') and 'glass' not in o.name:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            for p in pieces(bm):
                lo = [min(v.co[i] for v in p) for i in range(3)]
                hi = [max(v.co[i] for v in p) for i in range(3)]
                if not (-0.0486 < lo[1] and hi[1] < -0.0462 and lo[0] > -0.0050 and lo[2] > 0.0865 and hi[2] < 0.1385 and hi[0] < 0.037):
                    continue
                turn = minute * 6 if hi[2] > 0.125 else hour % 12 * 30 + minute * 0.5 - 90 if hi[0] > 0.028 else None
                if turn is None:
                    continue
                c, k = math.cos(math.radians(turn)), math.sin(math.radians(turn))
                for v in p:
                    x, z = v.co.x, v.co.z - 0.0915
                    v.co.x, v.co.z = x * c + z * k, 0.0915 + z * c - x * k
            bm.to_mesh(o.data)
            bm.free()
        o.matrix_world = Euler((0, 0, rz)).to_matrix().to_4x4()
        o.location = loc
    return objs


def books(names, loc):
    """Bound volumes with their gilt worn down: the lettering on the spines is there and cannot be read."""
    objs = bring('book_encyclopedia_set_01', names, loc=loc)
    for m in {s.material for o in objs for s in o.material_slots if s.material}:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > 256:
                n.image.scale(256, 256)
    return objs


def clear_glass(objs, tint=(0.97, 0.98, 0.97)):
    """Thin clear glass for the lenses of a model whose own glass renders black."""
    m = bpy.data.materials.get('thin-glass')
    if not m:
        m = bpy.data.materials.new('thin-glass')
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        fr, mul = nd(nt, 'Fresnel', {'IOR': 1.5}), nd(nt, 'Math', operation='MULTIPLY')
        mul.inputs[1].default_value = 1.2
        tr, gl, mx = nd(nt, 'BsdfTransparent', {'Color': (*tint, 1)}), nd(nt, 'BsdfGlossy', {'Roughness': 0.02}), nd(nt, 'MixShader')
        nt.links.new(fr.outputs[0], mul.inputs[0])
        nt.links.new(mul.outputs[0], mx.inputs['Fac'])
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(gl.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nd(nt, 'OutputMaterial').inputs['Surface'])
    for o in objs:
        for s in o.material_slots:
            if s.material and 'glass' in s.material.name.lower():
                s.material = m
    return objs


# ---------------------------------------------------------------- the things
class Kit:
    """The materials, made once."""
    def __init__(self):
        P = ARG['prints']
        self.desk = scanned('walnut', 'wood_table_worn', '2k', 0.62, value=0.62, sat=0.92, rough=(0.10, 0.62), bump=0.35, coat=0.22, dust=0.42, smudge=0.10, offset=(0.31, 0.12, 0))
        self.wood = scanned('walnut-small', 'wood_table_worn', '2k', 1.6, value=0.55, sat=0.9, rough=(0.14, 0.6), bump=0.25, coat=0.25, dust=0.10)
        self.oak = scanned('window-oak', 'wood_table_worn', '2k', 0.9, value=0.75, sat=0.75, rough=(0.2, 0.7), bump=0.3, coat=0.15, dust=0.1, rot=math.pi / 2)
        self.leather = scanned('leather', 'fabric_leather_02', '1k', 1.1, tint='#2C5A40', value=1.5, rough=(0.22, 0.80), bump=0.9, offset=(0.72, 0.1, 0), extension='MIRROR', dust=0.10, smudge=0.08)
        self.wall = scanned('plaster', 'painted_plaster_wall', '1k', 0.5, tint='#C9C1A6', value=1.05, rough=(0.5, 1.0), bump=0.4)
        self.bond = paper('bond')
        self.bond2 = paper('bond2', '#E9E1CE')
        self.manila = paper('manila', '#CFAF74', rough=0.82)
        self.buff = paper('buff', '#B9824F', rough=0.85)
        self.typed = paper('typed', image=os.path.join(P, 'typed.png'))
        self.news = paper('news', image=os.path.join(P, 'news.png'), rough=0.9)
        self.newsback = paper('newsback', '#D8CFBA', rough=0.9)
        self.brass = brass()
        self.plate = brass('plate', '#C39A4C', brushed=True, rough=0.30, tarnish=0.10, wear=(0.92, 1.12))
        self.black = mat('resin', '#0A0A0C', Roughness=0.14, Coat_Weight=0.6)[0]
        self.felt = mat('felt', '#10231A', Roughness=1.0)[0]
        self.white = mat('enamel', '#E8E2D2', Roughness=0.35)[0]


def desk(K, w=1.75, d=0.95, back=0.72):
    t = 0.036
    o = [box('desk-top', (w, d, t), K.desk, (0, back - d / 2, -t / 2), bevel=0.006)]
    return o


def pad(K, loc=(0, -0.02, 0), w=0.60, h=0.42, rz=0.0):
    """A leather desk pad: a board, a skin turned over it, two end strips."""
    c, s = math.cos(rz), math.sin(rz)
    at = lambda x, y, z: (loc[0] + x * c - y * s, loc[1] + x * s + y * c, loc[2] + z)
    return [box('pad', (w, h, 0.005), K.leather, at(0, 0, 0.0025), (0, 0, rz), bevel=0.0018),
            box('pad-l', (0.055, h + 0.003, 0.0026), K.leather, at(-w / 2 + 0.027, 0, 0.0060), (0, 0, rz), bevel=0.0010),
            box('pad-r', (0.055, h + 0.003, 0.0026), K.leather, at(w / 2 - 0.027, 0, 0.0060), (0, 0, rz), bevel=0.0010)]


def files(K, loc, rz=0.0, n=3, seed=1, top=None, flat=False):
    """n folders with papers standing out of them, squared up by hand and so not square."""
    r, out, z = random.Random(seed), [], loc[2]
    for i in range(n):
        a = rz + r.uniform(-0.06, 0.06)
        m = K.buff if i == 1 and n > 2 else K.manila
        x, y = loc[0] + r.uniform(-0.006, 0.006), loc[1] + r.uniform(-0.006, 0.006)
        out.append(sheet(f'folder{seed}-{i}a', 0.242, 0.300, m, (x, y, z), a, curl=0.0, wave=0.0002, seed=seed + i, thick=0.0005))
        z += 0.0010
        for j in range(r.randint(3, 6)):
            out.append(sheet(f'paper{seed}-{i}-{j}', 0.216, 0.279, r.choice([K.bond, K.bond, K.bond2]), (x + r.uniform(-0.005, 0.007), y + r.uniform(-0.007, 0.006), z), a + r.uniform(-0.03, 0.03), curl=r.uniform(0, 0.002), wave=0.0003, seed=seed * 9 + j, thick=0.0004))
            z += 0.0011
        if i < n - 1 or flat:
            out.append(sheet(f'folder{seed}-{i}b', 0.238, 0.296, m, (x + 0.002, y - 0.001, z), a + 0.008, curl=0.0012, wave=0.0006, seed=seed + 40 + i, thick=0.0005))
            z += 0.0022
    if top:
        out.append(sheet(f'top{seed}', 0.216, 0.279, top, (loc[0] - 0.004, loc[1] - 0.003, z), rz + 0.05, curl=0.004, wave=0.0007, seed=seed + 77, thick=0.00012))
    return out


def nameplate(K, loc, rz=0.0):
    """A walnut bar with a blank brass plate let into its sloping face."""
    L, prof = 0.235, [(-0.026, 0.0), (0.026, 0.0), (0.021, 0.043), (0.007, 0.046)]
    v = [(x, y, z) for x in (-L / 2, L / 2) for y, z in prof]
    f = [(i, i + 4, (i + 1) % 4 + 4, (i + 1) % 4) for i in range(4)] + [(0, 1, 2, 3), (7, 6, 5, 4)]
    bar = put('name-bar', mesh('name-bar', v, f), K.wood, loc, (0, 0, rz), bevel=0.0016)
    a, b = Vector((0, -0.026, 0.0)), Vector((0, 0.007, 0.046))
    ang, ln = math.atan2(b.z - a.z, b.y - a.y), (b - a).length
    p = box('name-plate', (0.212, ln * 0.70, 0.0016), K.plate, (0, 0, 0), (ang, 0, 0), bevel=0.0005)
    p.location = (a + b) / 2 + Vector((0, -math.sin(ang), math.cos(ang))) * 0.0006
    p.parent = bar
    out = [bar, p]
    for sx in (-1, 1):                                                     # a round-headed screw at each end
        s = lathe('screw', [(0.0022, 0), (0.0020, 0.0006), (0.0012, 0.0010), (0.0, 0.0011)], K.brass, (sx * 0.099, 0, 0.0008), seg=20)
        s.parent = p
        out.append(s)
    return out


def pen(K, loc, rz):
    """A fountain pen, capped: black resin, brass bands, a clip."""
    prof = [(0.0, -0.068), (0.0032, -0.0675), (0.0042, -0.064), (0.0056, -0.030), (0.0060, 0.000), (0.0060, 0.004), (0.0067, 0.0042), (0.0068, 0.030), (0.0063, 0.058), (0.0050, 0.066), (0.0, 0.0675)]
    b = lathe('pen', prof, K.black, loc, rot=(math.pi / 2, 0, rz), seg=48)
    out = [b]
    for z, r in ((0.0055, 0.0070), (0.0085, 0.00695)):
        g = lathe('band', [(r - 0.0006, z - 0.0009), (r, z - 0.0007), (r, z + 0.0007), (r - 0.0006, z + 0.0009)], K.brass, (0, 0, 0), seg=48)
        g.parent = b
        out.append(g)
    c = tube('clip', [(0, 0.0064, 0.060), (0, 0.0098, 0.056), (0, 0.0086, 0.036), (0, 0.0074, 0.022)], 0.0009, K.brass)
    c.parent = b
    out.append(c)
    return out


def newspaper(K, loc, rz=0.0, w=0.37, h=0.285, leaves=7):
    """A broadsheet folded in half and in half again, the fold towards the reader."""
    out = []
    for n in range(leaves):
        gap = 0.0075 * (1 - n / leaves) + 0.0006
        r = random.Random(n + 5)
        off, slip = r.uniform(-0.003, 0.003), r.uniform(-0.005, 0.002) * (n > 0)
        path = [(h - 0.0 + slip, gap * 0.1)]
        for i in range(1, 9):
            path.append((h * (1 - i / 9) + 0.002, 0.0006))
        for i in range(9):
            a = -math.pi / 2 - math.pi * i / 8
            path.append((gap * 0.55 + gap * 0.55 * math.cos(a) + n * 0.0004, gap / 2 + 0.0004 + gap / 2 * math.sin(a)))
        for i in range(1, 25):
            t = i / 24
            path.append((h * t + slip * t, gap + 0.0004 + 0.0016 * math.sin(t * 3.0 + n) * t + (0.004 * max(0, t - 0.82) / 0.18 if n == 0 else 0)))
        nx, v, uv, f = 24, [], [], []
        for j, (y, z) in enumerate(path):
            tv = max(0.0, (j - 17) / (len(path) - 18))
            for i in range(nx + 1):
                x = i / nx
                v.append(((x - 0.5) * w + off, y - h / 2, z + 0.0007 * math.sin(x * 9 + n) * (j > 18) + 0.0004 + leaves * 0.0001))
                uv.append((x, 0.02 + 0.95 * tv))
        k = nx + 1
        f = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(len(path) - 1) for i in range(nx)]
        out.append(put(f'news{n}', mesh(f'news{n}', v, f, uv), K.news if n == 0 else K.newsback, loc, (0, 0, rz), smooth=True))
    return out


def lamp(K, loc, rz=0.0, lit=True, power=9.0, height=0.30):
    """A banker's lamp: a stepped brass foot, a stem, a yoke, and a cased-glass shade, green without and white within."""
    out = []
    x0, y0, z0 = loc
    H = height
    foot = [(0.0, 0.0), (0.082, 0.0), (0.084, 0.002), (0.084, 0.008), (0.081, 0.011), (0.074, 0.012), (0.072, 0.014), (0.070, 0.019), (0.060, 0.023), (0.040, 0.026), (0.022, 0.030), (0.015, 0.036), (0.0115, 0.046), (0.0125, 0.052), (0.0125, 0.055), (0.0095, 0.060)]
    root = bpy.data.objects.new('lamp', None)
    SC.collection.objects.link(root)
    root.location, root.rotation_euler = loc, (0, 0, rz)
    def own(o):
        o.parent = root
        out.append(o)
        return o
    own(lathe('lamp-foot', foot, K.brass, (0, 0, 0), sx=1.22))
    zy = H - 0.058
    own(lathe('lamp-stem', [(0.0062, 0.055), (0.0058, zy * 0.5), (0.0085, zy * 0.52), (0.0085, zy * 0.55), (0.0058, zy * 0.57), (0.0058, zy - 0.012), (0.010, zy - 0.008), (0.011, zy), (0.008, zy + 0.008), (0.0, zy + 0.010)], K.brass, (0, 0.0, 0), seg=48))
    L = 0.128
    own(tube('lamp-yoke', [(-L - 0.011, 0, H), (-L - 0.012, 0, H - 0.030), (-L + 0.012, 0, zy + 0.001), (-0.05, 0, zy), (0.05, 0, zy), (L - 0.012, 0, zy + 0.001), (L + 0.012, 0, H - 0.030), (L + 0.011, 0, H)], 0.0036, K.brass))
    for s in (-1, 1):
        own(lathe('lamp-knob', [(0.0, 0.0), (0.0062, 0.0004), (0.0078, 0.004), (0.0066, 0.009), (0.0036, 0.011), (0.0036, 0.018), (0.0, 0.018)], K.brass, (s * (L + 0.019), 0, H), seg=32, rot=(0, -s * math.pi / 2, 0)))
    # the shade: half an ellipse in section, its ends rounded off, tipped towards the reader
    A, B, skirt, nx, na = 0.066, 0.056, 0.012, 72, 40
    v, f = [], []
    for i in range(nx + 1):
        t = math.sin((i / nx - 0.5) * math.pi)
        t = max(-0.9995, min(0.9995, t))
        sy, sz = (1 - abs(t) ** 9) ** (1 / 3.0), (1 - abs(t) ** 5) ** (1 / 2.3)
        for j in range(na + 1):
            a = math.pi * j / na
            v.append((t * L, A * math.cos(a) * sy, -skirt + (skirt * (1 - (1 - min(1, math.sin(a) * 6)) ** 2) + (B) * math.sin(a) ** 0.92) * sz))
    k = na + 1
    f = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(nx) for j in range(na)]
    green, nt, b = mat('shade-green', '#04331A', Roughness=0.07, Coat_Weight=1.0, Coat_Roughness=0.03)
    # brightest over the bulb, falling off along the glass; the casing is hand-blown and not quite even
    tc, sx, nz = nd(nt, 'TexCoord'), nd(nt, 'SeparateXYZ'), nd(nt, 'TexNoise', {'Scale': 16.0, 'Detail': 3.0})
    nt.links.new(tc.outputs['Object'], sx.inputs[0])
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    wob = nd(nt, 'Math', operation='MULTIPLY_ADD')
    wob.inputs[1].default_value, wob.inputs[2].default_value = 0.05, -0.047
    nt.links.new(nz.outputs['Fac'], wob.inputs[0])
    off = nd(nt, 'Math', operation='ADD')
    nt.links.new(sx.outputs['X'], off.inputs[0])
    nt.links.new(wob.outputs[0], off.inputs[1])
    dist = nd(nt, 'Math', operation='ABSOLUTE')
    nt.links.new(off.outputs[0], dist.inputs[0])
    mr = nd(nt, 'MapRange', {'From Min': 0.0, 'From Max': 0.125})
    nt.links.new(dist.outputs[0], mr.inputs['Value'])
    gl = ramp(nt, [(0.0, hexc('#8FD07A')), (0.35, hexc('#4FA865')), (0.70, hexc('#25714A')), (1.0, hexc('#12482F'))])
    gl.color_ramp.interpolation = 'B_SPLINE'
    nt.links.new(mr.outputs[0], gl.inputs['Fac'])
    tl = nd(nt, 'BsdfTranslucent')
    nt.links.new(gl.outputs['Color'], tl.inputs['Color'])
    mx = nd(nt, 'MixShader', {'Fac': 0.085})
    nt.links.new(b.outputs[0], mx.inputs[1])
    nt.links.new(tl.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    milk, nt, b = mat('shade-milk', '#F3EEE0', Roughness=0.25)
    tl = nd(nt, 'BsdfTranslucent', {'Color': (*hexc('#F6EFDC'), 1)})
    mx = nd(nt, 'MixShader', {'Fac': 0.24})
    nt.links.new(b.outputs[0], mx.inputs[1])
    nt.links.new(tl.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    sh = own(put('lamp-shade', mesh('lamp-shade', v, f), [green, milk], (0, 0, H), (math.radians(14), 0, 0), smooth=True))
    bm = bmesh.new()
    bm.from_mesh(sh.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    up = sum((fc.normal.z for fc in bm.faces if abs(fc.calc_center_median().x) < 0.05), 0.0)
    if up < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(sh.data)
    bm.free()
    md = sh.modifiers.new('glass', 'SOLIDIFY')
    md.thickness, md.offset, md.material_offset, md.material_offset_rim = 0.0032, -1, 1, 1
    # the socket, the lamp in it, the pull chain
    own(lathe('lamp-socket', [(0.0, 0.0), (0.012, 0.0), (0.013, 0.004), (0.013, 0.034), (0.010, 0.038), (0.0, 0.038)], K.brass, (-0.052, 0, H + 0.012), seg=32, rot=(0, math.pi / 2, 0)))
    em = bpy.data.materials.new('filament')
    em.use_nodes = True
    n = em.node_tree
    n.nodes.clear()
    e = nd(n, 'Emission', {'Color': (1.0, 0.70, 0.42, 1) if lit else (0.6, 0.6, 0.6, 1), 'Strength': power * 60 if lit else 0.02})
    n.links.new(e.outputs[0], nd(n, 'OutputMaterial').inputs['Surface'])
    own(lathe('lamp-bulb', [(0.0, -0.030), (0.007, -0.029), (0.0115, -0.024), (0.013, -0.015), (0.013, 0.015), (0.0115, 0.024), (0.007, 0.029), (0.0, 0.030)], em, (0.022, 0, H + 0.012), seg=32, rot=(0, math.pi / 2, 0)))
    r = random.Random(3)
    for i in range(27):
        own(lathe('bead', [(0.0, -0.0013), (0.0011, -0.0007), (0.0011, 0.0007), (0.0, 0.0013)], K.brass, (0.052 + 0.0002 * r.uniform(-1, 1), -0.012, H - 0.004 - i * 0.0031), seg=10))
    own(lathe('chain-end', [(0.0, -0.006), (0.0030, -0.005), (0.0036, 0.0), (0.0018, 0.005), (0.0, 0.006)], K.brass, (0.052, -0.012, H - 0.004 - 27 * 0.0031 - 0.005), seg=20))
    return out


def curtain(x0, x1, y, z0, z1, col='#2B3A2C', seed=1, folds=7):
    """A lined wool curtain hanging in folds that are not all alike."""
    r = random.Random(seed)
    ph = [r.uniform(0, 6.28) for _ in range(5)]
    nx, nz, v = 220, 40, []
    for j in range(nz + 1):
        z = z0 + (z1 - z0) * j / nz
        open_ = 1.0 - 0.25 * j / nz
        for i in range(nx + 1):
            t = i / nx
            a = 2 * math.pi * folds * (t + 0.035 * math.sin(6.3 * t + ph[0]) + 0.02 * math.sin(17 * t + ph[1]))
            d = 0.030 * open_ * (math.sin(a) + 0.22 * math.sin(2 * a + ph[2])) * (0.75 + 0.35 * math.sin(4 * t + ph[3]))
            v.append((x0 + (x1 - x0) * t + 0.006 * math.sin(3 * z + 9 * t), y + d + 0.006 * math.sin(2.2 * z + ph[4] + 5 * t), z))
    k = nx + 1
    f = [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(nz) for i in range(nx)]
    m, nt, b = mat('curtain', col, Roughness=0.95, Sheen_Weight=0.35, Sheen_Roughness=0.5)
    tc = nd(nt, 'TexCoord')
    mp = nd(nt, 'Mapping')
    mp.inputs['Scale'].default_value = (900, 900, 900)
    nt.links.new(tc.outputs['Object'], mp.inputs[0])
    w = nd(nt, 'TexNoise', {'Scale': 1.0, 'Detail': 2.0})
    nt.links.new(mp.outputs[0], w.inputs['Vector'])
    bp = nd(nt, 'Bump', {'Strength': 0.5, 'Distance': 0.0008})
    nt.links.new(w.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return [put('curtain', mesh('curtain', v, f), m, smooth=True)]


def bar(name, a, b, w, d, material):
    """A moulded bar of a window, from a to b: flat behind, a rounded nose towards the room. w across, d deep."""
    a, b = Vector(a), Vector(b)
    ax = (b - a).normalized()
    side = Vector((0, 0, 1)) if abs(ax.x) > 0.5 else Vector((1, 0, 0))
    prof = [(-0.5, 0.5), (-0.5, -0.1), (-0.36, -0.28), (-0.2, -0.34), (-0.16, -0.5), (0.16, -0.5), (0.2, -0.34), (0.36, -0.28), (0.5, -0.1), (0.5, 0.5)]
    n = len(prof)
    v = [p + side * (s * w) + Vector((0, q * d, 0)) for p in (a, b) for s, q in prof]
    f = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    o = put(name, mesh(name, v, f), material)
    bpy.context.view_layer.objects.active = o
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def window(K, y, xl, xr, zb, zt, meet=None, transom=None, depth=0.22, room=3.2, glass=True):
    """An oak casement in a plaster wall: architrave, sill, two leaves meeting at `meet`, a transom bar."""
    out = []
    hw = room / 2
    for nme, sx, sz, cx, cz in (('l', hw + xl, 3.4, (-hw + xl) / 2, 0.9), ('r', hw - xr, 3.4, (hw + xr) / 2, 0.9), ('t', xr - xl, 2.6 - zt, (xl + xr) / 2, (2.6 + zt) / 2), ('b', xr - xl, zb + 0.8, (xl + xr) / 2, (zb - 0.8) / 2)):
        out.append(box('wall-' + nme, (sx, depth, sz), K.wall, (cx, y + depth / 2, cz)))
    a = 0.085
    for p, q in (((xl - a / 2, y, zb), (xl - a / 2, y, zt + a)), ((xr + a / 2, y, zb), (xr + a / 2, y, zt + a)), ((xl - a, y, zt + a / 2), (xr + a, y, zt + a / 2))):
        out.append(bar('architrave', p, q, a, 0.034, K.oak))
    out.append(box('sill', (xr - xl + 0.26, depth + 0.085, 0.030), K.oak, ((xl + xr) / 2, y + depth / 2 - 0.055, zb - 0.015), bevel=0.008))
    out.append(box('apron', (xr - xl + 0.18, 0.02, 0.09), K.oak, ((xl + xr) / 2, y - 0.008, zb - 0.075), bevel=0.004))
    yf = y + depth * 0.62
    st = 0.048
    for x in (xl + st / 2, xr - st / 2):
        out.append(bar('stile', (x, yf, zb), (x, yf, zt), st, 0.046, K.oak))
    out.append(bar('rail-b', (xl, yf, zb + 0.032), (xr, yf, zb + 0.032), 0.064, 0.046, K.oak))
    out.append(bar('rail-t', (xl, yf, zt - st / 2), (xr, yf, zt - st / 2), st, 0.046, K.oak))
    if meet is not None:
        out.append(bar('meet', (meet, yf - 0.004, zb), (meet, yf - 0.004, zt), 0.078, 0.054, K.oak))
        c = lathe('catch', [(0.0, 0), (0.010, 0), (0.011, 0.003), (0.007, 0.006), (0.005, 0.016), (0.0, 0.017)], K.brass, (meet, yf - 0.030, zb + 0.34), seg=24, rot=(math.pi / 2, 0, 0))
        out += [c, tube('catch-arm', [(meet, yf - 0.044, zb + 0.34), (meet + 0.018, yf - 0.047, zb + 0.352), (meet + 0.050, yf - 0.045, zb + 0.350)], 0.0042, K.brass)]
    if transom is not None:
        out.append(bar('transom', (xl, yf - 0.002, transom), (xr, yf - 0.002, transom), 0.034, 0.048, K.oak))
    if glass:                                                              # old drawn glass: clear, a little uneven, reflecting at a glance
        m = bpy.data.materials.new('pane')
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        tc = nd(nt, 'TexCoord')
        nz = nd(nt, 'TexNoise', {'Scale': 5.0, 'Detail': 1.5})
        nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        bp = nd(nt, 'Bump', {'Strength': 0.25, 'Distance': 0.004})
        nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
        fr = nd(nt, 'Fresnel', {'IOR': 1.45})
        nt.links.new(bp.outputs[0], fr.inputs['Normal'])
        gl = nd(nt, 'BsdfGlossy', {'Roughness': 0.015, 'Color': (0.95, 0.97, 0.96, 1)})
        nt.links.new(bp.outputs[0], gl.inputs['Normal'])
        tr = nd(nt, 'BsdfTransparent', {'Color': (0.93, 0.96, 0.95, 1)})
        mx = nd(nt, 'MixShader')
        dbl = nd(nt, 'Math', operation='MULTIPLY')                          # two faces of the pane, two reflections
        dbl.inputs[1].default_value = 1.8
        nt.links.new(fr.outputs[0], dbl.inputs[0])
        nt.links.new(dbl.outputs[0], mx.inputs['Fac'])
        nt.links.new(tr.outputs[0], mx.inputs[1])
        nt.links.new(gl.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nd(nt, 'OutputMaterial').inputs['Surface'])
        yg = yf + 0.012
        out.append(put('pane', mesh('pane', [(xl, yg, zb), (xr, yg, zb), (xr, yg, zt), (xl, yg, zt)], [(0, 1, 2, 3)]), m))
    return out


# ---------------------------------------------------------------- light
def area(name, loc, look, size, power, col, seen=False, shape=None):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy, l.color, l.shape, l.size, l.size_y = power, col, 'RECTANGLE', size[0], size[1]
    o = bpy.data.objects.new(name, l)
    SC.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
    o.visible_glossy = seen
    return o


def sun(direction, power, col, angle=0.53):
    l = bpy.data.lights.new('sun', 'SUN')
    l.energy, l.color, l.angle = power, col, math.radians(angle)
    o = bpy.data.objects.new('sun', l)
    SC.collection.objects.link(o)
    o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return o


def ambient(strength, tint=(1, 1, 1), rot=0.0):
    """The rest of the room: a photographed one, seen only by what shines."""
    wd = bpy.data.worlds.new('room')
    SC.world = wd
    wd.use_nodes = True
    nt = wd.node_tree
    nt.nodes.clear()
    tc = nd(nt, 'TexCoord')
    mp = nd(nt, 'Mapping')
    mp.inputs['Rotation'].default_value = (0, 0, rot)
    e = nd(nt, 'TexEnvironment')
    e.image = bpy.data.images.load(src('old_room', '.hdr'))
    mul = nd(nt, 'MixRGB', {'Fac': 1.0, 'Color2': (*tint, 1)}, blend_type='MULTIPLY')
    bg = nd(nt, 'Background', {'Strength': strength})
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], e.inputs['Vector'])
    nt.links.new(e.outputs[0], mul.inputs['Color1'])
    nt.links.new(mul.outputs[0], bg.inputs['Color'])
    nt.links.new(bg.outputs[0], nd(nt, 'OutputWorld').inputs['Surface'])


def view(photo, centre, width, dist, power, tint=(1, 1, 1), sky=0.35):
    """The photograph behind the glass: upright at dist, its middle at centre (x, z), width metres wide. It lights nothing.
    sky: how far its own top row of sky is carried on above it (a share of its height), for the upright crop."""
    im = bpy.data.images.load(photo)
    h = width * im.size[1] / im.size[0]
    x, z = centre
    me = mesh('view', [(x - width / 2, dist, z - h / 2), (x + width / 2, dist, z - h / 2), (x + width / 2, dist, z + h * (0.5 + sky)), (x - width / 2, dist, z + h * (0.5 + sky))], [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1 + sky), (0, 1 + sky)])
    m = bpy.data.materials.new('view')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    t = nd(nt, 'TexImage')
    t.image, t.extension = im, 'EXTEND'
    mul = nd(nt, 'MixRGB', {'Fac': 1.0, 'Color2': (*tint, 1)}, blend_type='MULTIPLY')
    e = nd(nt, 'Emission', {'Strength': power})
    nt.links.new(t.outputs[0], mul.inputs['Color1'])
    nt.links.new(mul.outputs[0], e.inputs['Color'])
    nt.links.new(e.outputs[0], nd(nt, 'OutputMaterial').inputs['Surface'])
    o = put('view', me, m)
    o.visible_diffuse = o.visible_shadow = o.visible_glossy = False
    return [o]


def camera(loc, look, lens, focus, fstop, shift=(0, 0)):
    c = bpy.data.cameras.new('camera')
    o = bpy.data.objects.new('camera', c)
    SC.collection.objects.link(o)
    SC.camera = o
    c.lens, c.sensor_width, c.sensor_fit = lens, 36, 'HORIZONTAL'
    c.shift_x, c.shift_y = shift
    c.clip_end = 500
    o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    c.dof.use_dof = True
    ax = (Vector(look) - Vector(loc)).normalized()
    c.dof.focus_distance = (Vector(focus) - Vector(loc)).dot(ax)            # the plane of focus is square to the lens
    c.dof.aperture_fstop, c.dof.aperture_blades, c.dof.aperture_rotation = fstop, 7, 0.3
    return o


# ---------------------------------------------------------------- the two layers and the darkroom
def _pfm(path, a):
    with open(path, 'wb') as f:
        f.write(b'PF\n%d %d\n-1.0\n' % (a.shape[1], a.shape[0]))
        f.write(a.astype('<f4').tobytes())                                  # both Blender and PFM run from the bottom row up


def _unpfm(path):
    with open(path, 'rb') as f:
        f.readline()
        w, h = map(int, f.readline().split())
        f.readline()
        return np.frombuffer(f.read(), '<f4').reshape(h, w, 3).copy()


def _denoise(col, alb, nrm, tmp):
    exe = ARG.get('oidn')
    if not exe:
        print('no denoiser given (oidn=): the picture keeps its render noise')
        return col
    _pfm(tmp + '/c.pfm', col)
    cmd = [exe, '--hdr', tmp + '/c.pfm', '-o', tmp + '/o.pfm']
    if alb is not None:
        # the guides are noisy too where the lens blurs: clean them first, or their grain comes through
        _pfm(tmp + '/a.pfm', np.clip(alb, 0, 1))
        _pfm(tmp + '/n.pfm', nrm)
        for flag, f in (('--alb', 'a'), ('--nrm', 'n')):
            r = subprocess.run([exe, flag, f'{tmp}/{f}.pfm', '-o', f'{tmp}/{f}c.pfm'], capture_output=True, text=True)
            if r.returncode or not os.path.exists(f'{tmp}/{f}c.pfm'):
                raise SystemExit('the denoiser failed on a guide: ' + r.stdout[-400:] + r.stderr[-400:])
        cmd += ['--alb', tmp + '/ac.pfm', '--nrm', tmp + '/nc.pfm', '--clean_aux']
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode or not os.path.exists(tmp + '/o.pfm'):
        raise SystemExit('the denoiser failed: ' + r.stdout[-400:] + r.stderr[-400:])
    out = _unpfm(tmp + '/o.pfm')
    os.unlink(tmp + '/o.pfm')
    return out


def _render(tmp, tag):
    """Render what the camera now sees. Returns linear colour (premultiplied), alpha, albedo and normals."""
    vl = bpy.context.view_layer
    vl.cycles.denoising_store_passes = True
    SC.use_nodes = True
    nt = SC.node_tree
    nt.nodes.clear()
    rl = nt.nodes.new('CompositorNodeRLayers')
    fo = nt.nodes.new('CompositorNodeOutputFile')
    fo.base_path = tmp
    fo.format.file_format, fo.format.color_mode, fo.format.color_depth = 'OPEN_EXR', 'RGBA', '32'
    fo.file_slots.clear()
    for s in ('Image', 'Denoising Albedo', 'Denoising Normal'):
        fo.file_slots.new(tag + '-' + s.split()[-1] + '-')
        nt.links.new(rl.outputs[s], fo.inputs[len(fo.inputs) - 1])
    nt.links.new(rl.outputs['Image'], nt.nodes.new('CompositorNodeComposite').inputs[0])
    t0 = time.time()
    bpy.ops.render.render()
    print(f'RENDER {tag} {time.time() - t0:.0f} s')
    got = {}
    for s in ('Image', 'Albedo', 'Normal'):
        im = bpy.data.images.load(f'{tmp}/{tag}-{s}-0001.exr')
        im.colorspace_settings.name = 'Non-Color'
        im.alpha_mode = 'CHANNEL_PACKED'
        w, h = im.size
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        got[s] = a.reshape(h, w, 4)
        bpy.data.images.remove(im)
    return got['Image'][..., :3], got['Image'][..., 3], got['Albedo'][..., :3], got['Normal'][..., :3]


def _develop(lin, tmp, exposure):
    """Linear light to display values, by the scene's own film response."""
    h, w = lin.shape[:2]
    im = bpy.data.images.new('dev', w, h, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Linear Rec.709'
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = np.maximum(lin, 0)
    im.pixels.foreach_set(a.ravel())
    im.update()
    SC.view_settings.exposure = exposure
    s = SC.render.image_settings
    s.file_format, s.color_mode, s.color_depth = 'PNG', 'RGB', '16'
    p = tmp + '/dev.png'
    im.save_render(p, scene=SC)
    bpy.data.images.remove(im)
    im = bpy.data.images.load(p)
    im.colorspace_settings.name = 'Non-Color'
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[..., :3].copy()


def _save(path, rgb, alpha=None):
    h, w = rgb.shape[:2]
    im = bpy.data.images.new('out', w, h, alpha=alpha is not None, float_buffer=False)
    im.colorspace_settings.name = 'sRGB'
    im.alpha_mode = 'STRAIGHT'
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = np.clip(rgb, 0, 1)
    if alpha is not None:
        a[..., 3] = np.clip(alpha, 0, 1)
    im.pixels.foreach_set(a.ravel())
    im.file_format = 'PNG'
    im.filepath_raw = path
    im.save()
    bpy.data.images.remove(im)


def shoot(front, back, exposure=0.0, vignette=0.22, halation=0.05):
    """Render the two layers, clean them, lay them together, develop them."""
    out = ARG['out']
    root = out[:-4] if out.endswith('.png') else out
    with tempfile.TemporaryDirectory() as tmp:
        shown = {o: o.visible_camera for o in front + back}
        for o in front:
            o.visible_camera = False
        bc, ba, balb, bn = _render(tmp, 'back')
        for o in back:
            o.visible_camera = False
        for o in front:
            o.visible_camera = shown[o]
        fc, fa, falb, fn = _render(tmp, 'front')
        bc = _denoise(bc, balb, bn, tmp)
        fc = _denoise(fc, falb, fn, tmp)
        fa = np.clip(_denoise(np.repeat(fa[..., None], 3, 2), None, None, tmp)[..., 0], 0, 1)
        fa[fa > 0.996] = 1.0
        fa[fa < 0.004] = 0.0
        flat = fc + bc * (1 - fa[..., None])
        h, w = fa.shape
        yy, xx = np.mgrid[0:h, 0:w]
        # the fall-off of a real lens towards the corners, on both layers alike
        r2 = ((xx - w / 2) ** 2 + (yy - h / 2) ** 2) / (w / 2) ** 2
        fall = (1 / (1 + vignette * r2) ** 2)[..., None]
        flat, bc = flat * fall, bc * fall
        if halation:                                                         # light scattered in the film round what is brightest
            def glow(a):
                hot = np.maximum(a - 1.2, 0)
                sig = w * 0.012
                ky, kx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None, :]
                g = np.exp(-2 * (np.pi * sig) ** 2 * (kx * kx + ky * ky))
                b = np.stack([np.fft.ifft2(np.fft.fft2(np.minimum(hot[..., i], 8)) * g).real for i in range(3)], -1)
                return a + halation * b * np.array([1.0, 0.55, 0.30])
            flat, bc = glow(flat), glow(bc)
        F, B = _develop(flat, tmp, exposure), _develop(bc, tmp, exposure)
        # the front's own colour and the least alpha that still gives the picture exactly when laid on the back
        a = fa.copy()
        # (three levels in 255 are let go, or a channel near black or white would ask for a solid patch)
        d = np.maximum(np.abs(F - B) - 3 / 255, 0)
        need = (d / np.maximum(np.where(F > B, 1 - B, B), 1 / 255)).max(-1)
        a = np.maximum(a, np.where(need > 0.02, need, 0))
        col = np.where(a[..., None] > 0.004, B + (F - B) / np.maximum(a[..., None], 0.004), 0)
        _save(root + '.png', F)
        _save(root + '-back.png', B)
        _save(root + '-front.png', col, a)
    print('SAVED', root + '.png')
