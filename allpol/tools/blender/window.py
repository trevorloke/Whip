"""The Hill through the office window, a lamp on the desk before it: dusk, night, morning.

blender -b -P tools/blender/window.py -- frame=dusk|night|morning photo=VIEW.png src=ASSETS prints=PRINTS out=OUT.png \
        w=1600 h=1200 spp=96 oidn=PATH/oidnDenoise

The view is a real photograph (photo=) standing upright behind the glass; the lens throws it out of focus. Nothing of
the Hill is modelled or drawn. The middle 16:9 of the frame is the plate; the rest is there for the phone's upright crop.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import room as R  # noqa: E402

A = R.start(sys.argv)
frame = A.get('frame', 'dusk')
K = R.Kit()
Y = 1.12                                                                   # the wall
front, back = [], []

front += R.desk(K, w=2.3, d=1.1, back=0.80)
front += R.window(K, Y, -0.68, 0.46, 0.055, 1.75, meet=-0.33)
front += R.curtain(0.47, 0.92, Y - 0.17, -0.75, 2.3, col='#33452F', seed=4, folds=6)
front += R.lamp(K, (-0.255, 0.20, 0), rz=0.10, lit=frame != 'morning', power=46.0)
front += R.files(K, (0.43, 0.42, 0), rz=-0.18, n=4, seed=3, top=K.typed)
if frame != 'morning':                                                     # they would stand in the low sun
    names = [f'book_encyclopedia_set_01_book{n:02d}' for n in range(9, 16)]
    front += R.bring('book_encyclopedia_set_01', names, loc=(0.40, 0.66, 0.0), rot=(0, 0, 0.0))
if frame == 'morning':
    front += R.newspaper(K, (0.10, 0.36, 0.0), rz=0.22)
    front += R.bring('tea_set_01', ['tea_set_01_saucer_circular_04'], loc=(-0.153 + 0.02, -0.188 + 0.50, 0))
    front += R.bring('tea_set_01', ['tea_set_01_cup_small_01'], loc=(-0.153 + 0.02, 0.048 + 0.50, 0.004))

# where the photograph stands: its pixels are square to the lens; ground is hidden by the sill
P = {   # photograph width as a share of the frame's width at that distance, and where its middle falls (shares of the frame, from the centre)
    'dusk': dict(share=0.735, at=(-0.050, 0.115), power=0.75, tint=(1, 1, 1)),
    'night': dict(share=0.86, at=(-0.010, 0.085), power=1.6, tint=(1, 1, 1)),
    'morning': dict(share=0.94, at=(0.050, 0.060), power=3.0, tint=(1.06, 1.0, 0.90)),
}[frame]
cam = (0.0, -0.76, 0.275)
lens, dist = 40.0, 60.0
R.camera(cam, (0.0, 1.0, 0.275), lens, (-0.255, 0.14, 0.30), float(A.get('f', 4.0)))
W = (dist - cam[1]) * 36.0 / lens
back += R.view(A['photo'], (cam[0] + P['at'][0] * W, cam[2] + P['at'][1] * W), P['share'] * W, dist, P['power'], P['tint'])

out_of = (-0.2, Y + 0.45, 0.9)
if frame == 'dusk':
    R.ambient(0.10, (1.0, 0.85, 0.7), rot=2.6)
    R.area('sky', out_of, (0, 0.2, 0.2), (1.3, 1.6), 9, (0.36, 0.55, 1.0))
    ev = 0.0
elif frame == 'night':
    R.ambient(0.08, (1.0, 0.8, 0.6), rot=2.6)
    R.area('sky', out_of, (0, 0.2, 0.2), (1.3, 1.6), 1.0, (0.55, 0.65, 1.0))
    ev = 0.1
else:
    R.ambient(0.9, (1.0, 0.97, 0.92), rot=2.6)
    R.area('sky', out_of, (0, 0.2, 0.2), (1.3, 1.6), 45, (0.78, 0.88, 1.0))
    # the sun, low, through the room's other window on the right: its bars fall across the desk
    R.sun((-1.0, 0.30, -0.42), 16.0, (1.0, 0.74, 0.46))
    m = K.oak
    gx = 1.9
    for n, (s, c) in enumerate((((0.1, 4, 1.45), (gx, 0, -0.45)), ((0.1, 4, 2.0), (gx, 0, 2.05)), ((0.1, 2.0, 4), (gx, -1.62, 0.5)), ((0.1, 2.0, 4), (gx, 1.72, 0.5)), ((0.06, 0.05, 3), (gx, 0.05, 0.5)), ((0.06, 3, 0.04), (gx, 0, 0.66)))):
        g = R.box(f'other-window-{n}', s, m, c)
        g.visible_camera = g.visible_glossy = g.visible_diffuse = False
    ev = -0.2
R.shoot(front, back, exposure=ev + float(A.get('ev', 0)))
