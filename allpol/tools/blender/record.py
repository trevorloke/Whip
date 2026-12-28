#!/usr/bin/env python3
"""The credit of one rendered plate: ours, with every outside work inside it. Standard library only.

usage: python3 -I tools/blender/record.py PLATE_ID dusk|night|morning GEN_ITEMS DUSK_PHOTO OUT.json
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WHAT = {
    'win-dusk': 'The Centre Block at dusk through an office window, a lit desk lamp before it',
    'win-night': 'The Peace Tower at night through an office window, a lit desk lamp before it',
    'win-morning': 'The Centre Block in the morning through an office window, a folded newspaper and a cup on the desk',
    'room-mp-office': "A member's desk by day: a leather pad, a letter, a brass nameplate, a lamp, the window behind",
    'room-mp-office-day-2': "A member's desk by day, nearer the papers",
    'room-mp-office-lamp': "A member's desk by lamplight, the Peace Tower lit beyond the window",
    'room-mp-office-lamp-2': "A member's desk by lamplight, nearer the papers",
}
# what of the fetched set each scene shows
NOT_IN = {'win-dusk': ['leather', 'mantel', 'stationery', 'tea', 'spectacles'], 'win-night': ['leather', 'mantel', 'stationery', 'tea', 'spectacles'],
          'win-morning': ['leather', 'book', 'mantel', 'stationery', 'spectacles']}


def main(pid, view, items, dusk, out):
    keys = ('title', 'author', 'source', 'licence', 'licence_name', 'licence_url')
    if view == 'dusk':
        stem = os.path.splitext(os.path.basename(dusk))[0]
        with open(os.path.join(os.path.dirname(dusk), 'records', stem + '.json'), encoding='utf8') as f:
            photo = json.load(f)
        did = photo['changes'] + ' Its upper part, coloured back to the blue of the hour, stands behind the window glass and is thrown out of focus by the lens.'
    else:
        with open(os.path.join(items, {'night': 'title-hill-night', 'morning': 'title-hill'}[view] + '.json'), encoding='utf8') as f:
            photo = json.load(f)
        did = f"Our plate {photo['id']}, made from it, stands behind the window glass and is thrown out of focus by the lens."
    inc = [{**{k: photo[k] for k in keys}, 'changes': did}]
    with open(os.path.join(HERE, 'sources.json'), encoding='utf8') as f:
        assets = json.load(f)['assets']
    for a in assets:
        if any(w in a['id'] for w in NOT_IN.get(pid, ['tea'])):
            continue
        inc.append({**{k: a[k] for k in keys}, 'changes': f"Used in the scene as {a['used_for']}; lit, coloured and photographed there."})
    rec = {
        'title': WHAT[pid], 'author': 'AllPol project', 'how': 'rendered', 'licence': 'original to the project',
        'source': f"tools/blender/{'window' if pid.startswith('win-') else 'desk'}.py",
        'tool': 'Blender (Cycles), Intel Open Image Denoise, tools/blender/build.sh',
        'changes': 'A still life built and lit by script and rendered in two layers. The view through the window is a real photograph; the objects credited below were made by others.',
        'includes': inc,
    }
    with open(out, 'w', encoding='utf8') as f:
        json.dump(rec, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    if len(sys.argv) != 6:
        sys.exit(__doc__)
    main(*sys.argv[1:])
