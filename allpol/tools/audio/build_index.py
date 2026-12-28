#!/usr/bin/env python3
"""Writes assets/audio/index.json from assets/audio/items/*.json. Usage: build_index.py
The index is generated, never edited by hand: after a merge conflict in it, run this again.
Sorted and stable: a second run changes nothing. Standard library only."""
import sys, os, json
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__)); audio = os.path.normpath(os.path.join(here, '..', '..', 'assets', 'audio'))

def build():
    out = dict(v=1, music={}, sfx={})
    d = os.path.join(audio, 'items')
    for name in sorted(os.listdir(d)):
        if not name.endswith('.json'): continue
        r = json.load(open(os.path.join(d, name), encoding='utf-8'))
        e = dict(file=r['files'][0], v=r['sha256'][:8], bytes=r['bytes'], seconds=r['seconds'],
                 loop_s=(r['loop']['period_s'] if r.get('loop') else None), lufs=r['measured']['integrated_lufs'], title=r['title'])
        # gain_db: how much the player turns the file; ch and rate: how a bed is held once decoded (engine.js)
        for k in ('gain_db', 'ch', 'rate'):
            if r.get(k) is not None: e[k] = r[k]
        # the other takes of an effect: the engine goes round them
        if r.get('takes'): e['takes'] = [dict(file=t['file'], v=t['sha256'][:8], bytes=t['bytes'], seconds=t['seconds']) for t in r['takes'][1:]]
        out['music' if r['kind'] == 'music' else 'sfx'][r['id']] = e
    return out

if __name__ == '__main__':
    path = os.path.join(audio, 'index.json'); text = json.dumps(build(), indent=1, ensure_ascii=False) + '\n'
    old = open(path, encoding='utf-8').read() if os.path.exists(path) else None
    if old != text: open(path, 'w', encoding='utf-8').write(text)
    print(('wrote ' if old != text else 'unchanged ') + os.path.relpath(path))
