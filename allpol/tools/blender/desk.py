"""The member's desk from the chair: by day, with the light of a window across it, and by lamp.

blender -b -P tools/blender/desk.py -- frame=day|day-2|lamp|lamp-2 photo=VIEW.png src=ASSETS prints=PRINTS out=OUT.png \
        w=1920 h=1440 spp=64 oidn=PATH/oidnDenoise

day and lamp are one view (the nameplate, the files, the lamp, the window behind); day-2 and lamp-2 another, nearer the
papers. The front layer is the desk and what stands on it, the back layer the wall, the window and the view.
The middle 16:9 of the frame is the plate; the rest is there for the phone's upright crop.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import room as R  # noqa: E402

A = R.start(sys.argv)
frame = A.get('frame', 'day')
lamp, near = frame.startswith('lamp'), frame.endswith('-2')
K = R.Kit()
Y = 1.12
front, back = [], []

front += R.desk(K, w=2.3, d=1.35, back=0.80)
back += R.window(K, Y, -0.68, 0.46, 0.055, 1.75, meet=-0.33)
back += R.curtain(0.47, 0.92, Y - 0.17, -0.75, 2.3, col='#33452F', seed=4, folds=6)
front += R.pad(K, (0.02, -0.05, 0))
front += R.nameplate(K, (-0.03, 0.235, 0.0), rz=0.07)
front += R.lamp(K, (-0.40, 0.33, 0), rz=0.16, lit=lamp, power=46.0)
names = [f'book_encyclopedia_set_01_book{n:02d}' for n in range(8, 15)]
front += R.books(names, (0.16, 0.62, 0.0))
front += R.clear_glass(R.clock((-0.02, 0.62, 0.0), 0.12, *((9, 40) if lamp else (10, 22))))
front += R.files(K, (0.415, 0.17, 0), rz=-0.24, n=4, seed=3)
cup = R.bring('stationery_supplies', ['stationery_supplies_pencilcup'], loc=(-0.097 + 0.245, 0.375, 0.074))
for n, (nm, tilt, turn) in enumerate((('stationery_supplies_pencil_used', 0.16, 0.4), ('stationery_supplies_pencil_old', 0.20, 2.2), ('stationery_supplies_pen_blue', 0.14, 4.1), ('stationery_supplies_pencil_new_a', 0.17, 5.4))):
    p = R.bring('stationery_supplies', [nm], recentre=True)
    for o in p:
        q = R.Euler((0, math.pi / 2 + tilt, turn)).to_matrix().to_4x4()
        q.translation = (0.245 + 0.012 * math.cos(turn), 0.375 + 0.012 * math.sin(turn), 0.088 + 0.008 * n)
        o.matrix_world = q
    cup += p
front += cup

if near:                                                                   # a carbon copy: lines of typing, no letters
    for n in K.typed.node_tree.nodes:
        if n.type == 'TEX_IMAGE':
            n.image.scale(300, 388)
# on the pad: a typed letter half drawn from its folder, the pen laid down on it, the glasses taken off
z = 0.0062
front.append(R.sheet('open-folder', 0.242, 0.300, K.manila, (0.075, -0.045, z), -0.13, curl=0.001, wave=0.0003, seed=11, thick=0.0005))
for n, (dx, dy, a) in enumerate(((0.004, 0.003, -0.10), (-0.005, -0.004, -0.17), (0.003, 0.006, -0.12))):
    front.append(R.sheet(f'under{n}', 0.216, 0.279, K.bond2 if n == 1 else K.bond, (0.072 + dx, -0.047 + dy, z + 0.0010 + 0.0005 * n), a, curl=0.0002, wave=0.00015, seed=20 + n))
front.append(R.sheet('letter', 0.216, 0.279, K.typed, (0.055, -0.052, z + 0.0027), -0.085, curl=0.0010, wave=0.0002, seed=31))
front += R.pen(K, (0.115, -0.045, z + 0.0100), rz=2.35 if near else 2.2)
front += R.clear_glass(R.bring('round_spectacles', None, loc=(-0.150, 0.030, 0.0262), rot=(0.06, 0, 0.55)))

if near:
    # sharp on the spectacles and the nameplate; the letter is near the lens and soft, so nobody tries to read it
    cam, look, lens, focus, f = (0.27, -0.56, 0.36), (-0.045, 0.16, 0.055), 45.0, (-0.150, 0.045, 0.03), 2.2
else:
    cam, look, lens, focus, f = (0.05, -0.74, 0.325), (-0.035, 0.26, 0.150), 42.0, (-0.03, 0.21, 0.03), 3.5
R.camera(cam, look, lens, focus, float(A.get('f', f)))
W = 60.8 * 36.0 / 40.0
# the photograph's place behind the glass, in shares of the frame: the clock near the top of the pane, the roofs on the sill
back += R.view(A['photo'], (-0.01 * W, 0.275 + (-0.030 if lamp else -0.0085) * W), 0.80 * W, 60.0, 1.6 if lamp else 1.7, (1, 1, 1) if lamp else (1.0, 0.98, 0.95))

out_of = (-0.2, Y + 0.45, 0.9)
if lamp:
    R.ambient(0.11, (1.0, 0.8, 0.6), rot=2.6)
    R.area('sky', out_of, (0, 0.2, 0.2), (1.3, 1.6), 1.2, (0.50, 0.62, 1.0))
    ev = 0.1
else:
    R.ambient(0.55, (1.0, 0.97, 0.92), rot=2.6)
    R.area('sky', out_of, (0, 0.2, 0.1), (1.3, 1.6), 40, (0.80, 0.90, 1.0))
    R.area('side-window', (1.9, -0.2, 1.0), (0, 0.1, 0.0), (1.5, 1.6), 125, (1.0, 0.95, 0.86), seen=True)
    ev = 0.0
R.shoot(front, back, exposure=ev + float(A.get('ev', 0)))
