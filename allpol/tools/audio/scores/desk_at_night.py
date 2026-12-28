"""desk-at-night, "The Desk at Night": the working screens once the lamp is on. Original composition written for this game.

D minor without a leading tone (no C sharp anywhere), 4/4 at 60: 16 bars, exactly 64.000 s, and it loops.
Eight chords of two bars each; the last (A minor seventh) falls back to the first without a cadence, so there
is no arrival to tire of. Nothing is loud and the piano never states a tune twice inside the loop.

Voicing (second version). The first had a tine piano under everything and measured dull (almost nothing above
4 kHz). Now: the piano alone carries the fragments and, in its left hand, the seventh and third of each chord;
low strings hold three voices and the bass; a quiet violin line sits above everything, one note to a chord.
The piano fragments are doubled softly an octave up and the violin line has a second desk an octave above it,
far back: without them the cue still measured dull. They are the first thing to pull back if a listener finds
the top thin or shrill.
"""
from score import Score, pitch as P, chord_lines

ID = 'desk-at-night'
TITLE = 'The Desk at Night'
KEY = 'D minor with no leading tone'
TEMPO = 60
KIND = 'loop'
END = 64.0

#        bar  bass   piano left hand   low strings (common tones kept)   violin line
CH = [  (1,  'D2',  ['C4', 'F4'],     ['A3', 'C4', 'E4'],               'A5'),    # Dm9
        (3,  'Bb2', ['A3', 'D4'],     ['A3', 'D4', 'F4'],               'F5'),    # Bbmaj7
        (5,  'A2',  ['C4', 'E4'],     ['A3', 'C4', 'F4'],               'C6'),    # Fmaj7/A
        (7,  'G2',  ['F3', 'Bb3'],    ['A3', 'D4', 'F4'],               'Bb5'),   # Gm9
        (9,  'D2',  ['C4', 'F4'],     ['A3', 'C4', 'E4'],               'A5'),    # Dm9
        (11, 'Bb2', ['A3', 'D4'],     ['A3', 'D4', 'F4'],               'F5'),    # Bbmaj7
        (13, 'C2',  ['A3', 'E4'],     ['G3', 'D4', 'E4'],               'G5'),    # C6/9
        (15, 'A2',  ['G3', 'C4'],     ['G3', 'C4', 'E4'],               'C6') ]   # Am7
# piano right hand: (bar, beat, pitch, beats). Fragments only; every note belongs to the chord under it.
PNO = [ (1, 3, 'A4', 2), (2, 1, 'C5', 1.5), (2, 2.5, 'D5', 2.5),
        (3, 2, 'F4', 2), (3, 4, 'A4', 3),
        (5, 3, 'E5', 1), (5, 4, 'C5', 2), (6, 2, 'A4', 3),
        (7, 3.5, 'D5', 1.5), (8, 1, 'Bb4', 1), (8, 2, 'A4', 3),
        (9, 2, 'F5', 2), (9, 4, 'E5', 1), (10, 1, 'D5', 3),
        (12, 1, 'A4', 1), (12, 2, 'D5', 3),
        (13, 3, 'E5', 2), (14, 1, 'G4', 1), (14, 2, 'A4', 3),
        (15, 2, 'C5', 2), (16, 1, 'E4', 2), (16, 3, 'G4', 2) ]

def _bar(bar, beat=1.0): return (bar - 1) * 4 + (beat - 1)

def voices():
    lines = chord_lines([(_bar(bar), 8, b, strs) for bar, b, lh, strs, top in CH])
    for i in range(2): lines[f'left{i + 1}'] = [(_bar(bar), _bar(bar) + 8, P(lh[i])) for bar, b, lh, strs, top in CH]
    lines['violins'] = [(_bar(bar), _bar(bar) + 8, P(top)) for bar, b, lh, strs, top in CH]
    lines['piano'] = [(_bar(bar, beat), _bar(bar, beat) + d, P(p)) for bar, beat, p, d in PNO]
    chords = [(_bar(bar), 8, {P(x) % 12 for x in [b] + lh + strs}) for bar, b, lh, strs, top in CH]
    return dict(lines=lines, loop_beats=END, tune='piano', chords=chords)

def build():
    S = Score(TITLE, TEMPO)
    pno = S.part('piano', 0, sf='salamander', pan=-0.22, gain_db=4.0, send_db=-8, jitter_ms=14, vel_jitter=4, legato=1.0, width=0.6)
    lh = S.part('piano_left', 0, sf='salamander', pan=-0.10, gain_db=0.0, send_db=-9, jitter_ms=12, vel_jitter=3, legato=1.0, width=0.6)
    low = S.part('strings_low', 49, pan=0.22, gain_db=-8.0, send_db=-5, jitter_ms=16, lead_ms=60, vel_jitter=2, legato=1.04, width=1.0, highcut=7000)
    bs = S.part('strings_bass', 49, pan=0.26, gain_db=-14.0, send_db=-9, jitter_ms=14, lead_ms=50, vel_jitter=2, legato=1.02, width=0.4, lowcut=40, highcut=1500)
    top = S.part('violins', 48, pan=-0.20, gain_db=-3.0, send_db=-3, jitter_ms=16, lead_ms=55, vel_jitter=3, legato=1.03, width=0.9, lowcut=250)
    for i, (bar, b, left, strs, line) in enumerate(CH):
        t = S.bar(bar)
        for k, q in enumerate(left): lh.n(t + 0.5 + k * 0.09, 7.0, q, 50 - 3 * k)          # the shell of the chord, after the beat, the lower note first
        if i % 2 == 1: lh.n(S.bar(bar + 1, 3), 1.8, left, 40)                               # a quiet answer every other chord
        low.n(t, 8, strs, 50); low.swell(t, t + 8, 58, 88, .5, 58)
        bs.n(t, 8, b, 54); bs.swell(t, t + 8, 60, 84, .35, 56)
        top.n(t, 8, line, 52); top.swell(t, t + 8, 44, 84, .55, 46)
    p8 = S.part('piano_8va', 0, sf='salamander', pan=-0.16, gain_db=3.0, send_db=-7, jitter_ms=14, vel_jitter=4, legato=1.0, width=0.5)
    v8 = S.part('violins_8va', 48, pan=-0.24, gain_db=-6.0, send_db=-2, jitter_ms=16, lead_ms=55, vel_jitter=3, legato=1.03, width=0.8, lowcut=500)
    for i, (bar, b, left, strs, line) in enumerate(CH):
        v8.n(S.bar(bar), 8, P(line) + 12, 46); v8.swell(S.bar(bar), S.bar(bar) + 8, 40, 76, .55, 42)
    for (bar, beat, p, d) in PNO: pno.n(S.bar(bar, beat), d, p, 66); p8.n(S.bar(bar, beat) + 0.012, d, P(p) + 12, 50)
    p8.pedal = [(b, on) for bar in range(1, 17, 2) for (b, on) in ((S.bar(bar) + 0.15, True), (S.bar(bar) + 7.9, False))]
    ped = [(b, on) for bar in range(1, 17, 2) for (b, on) in ((S.bar(bar) + 0.15, True), (S.bar(bar) + 7.9, False))]
    pno.pedal = list(ped); lh.pedal = list(ped)
    return S, END, dict(loop_beats=END, tail_s=8.0, shelves=[(2500, 4.0), (6000, 2.0)], hall=dict(rt60=1.7, wet_db=1.0, bright=0.5))
