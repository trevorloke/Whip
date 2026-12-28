#!/usr/bin/env python3
"""Voice-leading checks on the written notes (not the audio). Usage: check_harmony.py [--json] [SCORE.py ...]
With no score named, every score in scores/ is checked. Exit status 1 if any score has a problem.

Each score module gives voices() -> dict(lines={name: [(from_beat, to_beat, midi), ...]}, loop_beats=float or None,
tune=name of the line that carries the tune, or a list of names; chords=[(from_beat, beats, {pitch classes})]).

A line is one independent voice: the bass, each voice of the held harmony, the tune, a counter-line. Figuration
built from the notes of the harmony (broken chords, off-beat chords) is not a voice and is not listed.

Problem: at any instant where two lines both move to a new note, in the same direction, and stand a perfect
fifth or an octave (or unison) apart both before and after. For a loop the last notes lead back to the first.
Note, not a problem: a voice of the harmony moving in octaves or unison with the tune (a doubling, not an
independent part); a tune note of a beat or more that is not in the chord under it (check it is a seventh,
a ninth or a suspension). Standard library only.
"""
import sys, os, json, importlib.util
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
EPS = 1e-6

def load(path):
    spec = importlib.util.spec_from_file_location('cue_' + os.path.splitext(os.path.basename(path))[0], path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod

def moves(line, loop):
    """{beat: (pitch_before, pitch_after)} wherever the line goes from one note straight to another."""
    out = {}
    for (a0, a1, p0), (b0, b1, p1) in zip(line, line[1:]):
        if b0 - a1 < 0.26: out[round(b0, 4)] = (p0, p1)          # a gap of a quarter beat or more is a rest: a fresh entry, not a progression
    if loop and line and line[0][0] < EPS and loop - line[-1][1] < 0.26: out[round(loop, 4)] = (line[-1][2], line[0][2])
    return out

def check(mod):
    v = mod.voices(); lines = v['lines']; loop = v.get('loop_beats'); tune = v.get('tune') or []
    tune = [tune] if isinstance(tune, str) else list(tune)
    problems = []; notes = []
    mv = {k: moves(l, loop) for k, l in lines.items()}; names = list(lines)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if a in tune and b in tune: continue                   # the tune passing from one instrument to another is one voice
            for t in sorted(set(mv[a]) & set(mv[b])):
                (a0, a1), (b0, b1) = mv[a][t], mv[b][t]
                if a0 == a1 or b0 == b1: continue                  # one of them repeated its note
                if (a1 - a0) * (b1 - b0) <= 0: continue            # contrary motion
                if (a0 - b0) * (a1 - b1) < 0: continue             # the voices crossed
                up0 = abs(a0 - b0) % 12; up1 = abs(a1 - b1) % 12         # upper minus lower: 7 is a fifth (5 would be a fourth)
                if up0 == up1 and up0 in (0, 7):
                    what = 'octaves' if up0 == 0 else 'fifths'
                    msg = f'beat {t:g}{" (the loop seam)" if loop and abs(t - loop) < EPS else ""}: {a} and {b} in parallel {what} ({NAMES[a0 % 12]}/{NAMES[b0 % 12]} -> {NAMES[a1 % 12]}/{NAMES[b1 % 12]})'
                    doubling = up0 == 0 and (a in tune) != (b in tune) and 'bass' not in (a, b)
                    (notes if doubling else problems).append(msg + ('  <- a voice of the harmony doubling the tune, not an independent part' if doubling else ''))
    for name in tune:
        for a, b, p in lines[name]:
            if b - a < 1 or abs(a - round(a)) > EPS: continue
            ch = [c for c in v.get('chords', []) if c[0] - EPS <= a < c[0] + c[1] - EPS]
            if ch and p % 12 not in ch[0][2]:
                notes.append(f'beat {a:g}: {name} has {NAMES[p % 12]} for {b - a:g} beats over {sorted(NAMES[x] for x in ch[0][2])} (not a chord tone: check it is a seventh, ninth or suspension)')
    # the performance, as the synthesiser will receive it: a key has one voice, so a key struck again before it was
    # released loses the new note to the old note's release. Every key must be released before it is struck again.
    S, end, meta = mod.build(); struck = 0
    for part in S.parts:
        down = {}
        for t, data in S.events(part, end, meta.get('tail_s', 8.0)):
            kind = data[0] & 0xF0
            if kind == 0x90:
                struck += 1
                if down.get(data[1]): problems.append(f'{part.name}: key {data[1]} is struck at {t:.2f} s while it is still held (the note would be cut off)')
                down[data[1]] = True
            elif kind == 0x80:
                if not down.get(data[1]): problems.append(f'{part.name}: key {data[1]} is released at {t:.2f} s without being held')
                down[data[1]] = False
    first = [p for _, _, p in sorted(lines[tune[0]])][:12] if tune else []
    return dict(id=mod.ID, title=mod.TITLE, problems=problems, notes=notes, voices=names, parts=[q.name for q in S.parts], notes_struck=struck,
                pitch_classes=sorted({NAMES[p % 12] for l in lines.values() for _, _, p in l}),
                tune=first, intervals=[b - a for a, b in zip(first, first[1:])])

if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    if not a: a = sorted(os.path.join(here, 'scores', f) for f in os.listdir(os.path.join(here, 'scores')) if f.endswith('.py'))
    res = [check(load(p)) for p in a]
    if '--json' in sys.argv: print(json.dumps(res, indent=1))
    else:
        for r in res:
            print(f"{r['id']}: {len(r['voices'])} voices ({', '.join(r['voices'])})")
            print('  pitch classes:', ' '.join(r['pitch_classes']))
            print('  PROBLEMS:', len(r['problems'])); [print('    ', p) for p in r['problems']]
            print('  NOTES (not errors):', len(r['notes'])); [print('    ', n) for n in r['notes']]
    sys.exit(1 if any(r['problems'] for r in res) else 0)
