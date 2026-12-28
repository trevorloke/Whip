"""hill-1979, "The Hill, 1979": the title theme. Original composition written for this game.

E flat major, 4/4, 72 beats a minute with a tempo map; 18 bars and a held last chord:
intro (2 bars), strain A (8 bars), strain B (6 bars), close (2 bars, plagal over a tonic pedal).

Voicing (second version). The first version gave the tune to a solo horn and measured muffled (centroid 743 Hz):
the horn is a single-layer sample. Here the piano leads, which is the best-sampled instrument we have
(sixteen velocity layers), with strings:
  strain A   the tune on the piano in octaves (and touched in two octaves up) over its own rolling left hand,
             a string pad, soft tine-piano chords, and quiet violins holding the top voice of the harmony one
             and two octaves up (a doubling of the pad, not a part of their own);
  strain B   the tune an octave higher on the violins with the piano ringing it at the octave above, the piano's
             left hand in wider motion, and horns only inside the chords, low and soft;
  close      the piano's four-note call again and a held chord.
No solo wind, no timpani, no guitar.
"""
import math
from score import Score, pitch as P, timeline, chord_lines

ID = 'hill-1979'
TITLE = 'The Hill, 1979'
KEY = 'E flat major'
TEMPO = 72
KIND = 'statement'

# one chord per bar unless split: (bar, beat, beats, bass, [pad voicing, tenor register])
CH = [
    (1, 1, 8, 'Eb2', ['Bb3', 'Eb4', 'F4']),        # intro: Eb(add9), still
    (3, 1, 4, 'Eb2', ['G3', 'Bb3', 'Eb4']),        # I
    (4, 1, 4, 'C2',  ['G3', 'Bb3', 'Eb4']),        # vi7   (same three notes over a new bass)
    (5, 1, 4, 'Ab2', ['G3', 'C4', 'Eb4']),         # IVmaj7
    (6, 1, 2, 'Bb2', ['F3', 'Bb3', 'Eb4']),        # Vsus4
    (6, 3, 2, 'Bb2', ['F3', 'Bb3', 'D4']),         # V      (4-3 in the top voice, with the melody)
    (7, 1, 4, 'G2',  ['Eb3', 'Bb3', 'Eb4']),       # I6     (the third is in the bass only)
    (8, 1, 4, 'Ab2', ['Ab3', 'C4', 'Eb4']),        # IV
    (9, 1, 4, 'F2',  ['Ab3', 'C4', 'Eb4']),        # ii7
    (10, 1, 2, 'Bb2', ['F3', 'Ab3', 'Eb4']),       # V7sus4  (root in the bass only, so nothing moves in octaves with it)
    (10, 3, 2, 'Bb2', ['F3', 'Ab3', 'D4']),        # V7
    (11, 1, 4, 'C3', ['Eb3', 'G3', 'Eb4']),        # vi     (deceptive; third doubled, the textbook V7-vi: F-Eb, Ab-G, D-Eb)
    (12, 1, 4, 'Ab2', ['Eb3', 'Ab3', 'C4']),       # IV
    (13, 1, 4, 'Bb2', ['Eb3', 'G3', 'Bb3']),       # I6/4
    (14, 1, 4, 'Bb2', ['D3', 'F3', 'Bb3']),        # V
    (15, 1, 2, 'Ab2', ['Eb3', 'Ab3', 'C4']),       # IV     (upper voices rise against the falling bass)
    (15, 3, 2, 'Ab2', ['Eb3', 'Ab3', 'Cb4']),      # iv     (borrowed: the one bittersweet bar)
    (16, 1, 2, 'Bb2', ['Eb3', 'G3', 'Bb3']),       # I6/4
    (16, 3, 2, 'Bb2', ['D3', 'F3', 'Ab3']),        # V7     (all three fall a step while the tune climbs)
    (17, 1, 4, 'Eb2', ['Eb3', 'G3']),              # I      (D-Eb, F-G, Ab-G: seventh down, leading tone up)
    (18, 1, 2, 'Eb2', ['Eb3', 'Ab3', 'C4']),       # IV over a tonic pedal
    (18, 3, 4, 'Eb2', ['Eb3', 'G3', 'Bb3']),       # I, held
]
MEL_A = [  # bars 3-10, as written; the piano plays it in octaves, this and the octave above
    ('Eb4', 1.5), ('F4', .5), ('G4', 2),
    ('Bb4', 1.5), ('G4', .5), ('Eb4', 2),
    ('C4', 1), ('Eb4', 1), ('G4', 1.5), ('F4', .5),
    ('Eb4', 2), ('D4', 2),
    ('Eb4', 1.5), ('F4', .5), ('G4', 1), ('Bb4', 1),
    ('C5', 2), ('Bb4', 1), ('Ab4', 1),
    ('Ab4', 1.5), ('G4', .5), ('F4', 1), ('Eb4', 1),
    ('F4', 3), (None, 1),
]
MEL_B = [  # bars 11-18: violins; the piano rings it an octave above
    ('Eb5', 1.5), ('F5', .5), ('G5', 2),
    ('Ab5', 1.5), ('G5', .5), ('Eb5', 2),
    ('Bb4', 1), ('Eb5', 1), ('G5', 2),
    ('F5', 1.5), ('Eb5', .5), ('D5', 2),
    ('C5', 1), ('Eb5', 1), ('Cb5', 2),
    ('Bb4', 2), ('C5', 1), ('D5', 1),
    ('Eb5', 10),
]
END = 74.0

def _bar(bar, beat=1.0): return (bar - 1) * 4 + (beat - 1)
def _chords(): return [(_bar(c[0], c[1]), c[2], c[3], c[4]) for c in CH]

def voices():
    lines = chord_lines(_chords())
    lines['tune_a'] = timeline(MEL_A, _bar(3)); lines['tune_b'] = timeline(MEL_B, _bar(11))
    chords = [(t, d, {P(b) % 12} | {P(x) % 12 for x in v}) for t, d, b, v in _chords()]
    return dict(lines=lines, loop_beats=None, tune=['tune_a', 'tune_b'], chords=chords)

def build():
    S = Score(TITLE, TEMPO)
    S.set_tempo([(0, 69), (8, 72), (36, 72), (39.5, 68), (40, 73), (56, 74), (60, 72), (64, 66), (68, 58), (72, 50), (74, 46)])

    pad = S.part('strings_pad', 49, pan=0.18, gain_db=-8.0, send_db=-7, jitter_ms=14, lead_ms=45, vel_jitter=3, legato=1.02, width=1.0, lowcut=110)
    bass = S.part('strings_bass', 49, pan=0.30, gain_db=-10.0, send_db=-10, jitter_ms=12, lead_ms=40, vel_jitter=3, legato=1.0, width=0.6, highcut=1800)
    for (bar, beat, d, b, v) in CH:
        t = S.bar(bar, beat); loud = bar >= 11
        pad.n(t, d, v, 62 if not loud else 66)
        bass.n(t, d, b, 70 if not loud else 72)
        if loud and bar < 17: bass.n(t, d, P(b) - 12, 66)
    pad.swell(0, 8, 62, 96, .85, 86).swell(8, 24, 86, 104, .5, 90).swell(24, 40, 90, 110, .55, 94).swell(40, 56, 96, 112, .6, 104).swell(56, 64, 104, 116, .45, 100).swell(64, END, 100, 104, .2, 48)
    bass.swell(0, 8, 66, 96, .9, 92).swell(8, 40, 92, 108, .6, 96).swell(40, 64, 100, 116, .6, 104).swell(64, END, 104, 104, .2, 52)

    # violins: a quiet pedal an octave over the pad's top voice in the intro and strain A (it follows that voice,
    # so it is a doubling, not a new part), then the tune in strain B
    vln = S.part('violins', 48, pan=-0.22, gain_db=-1.0, send_db=-6, jitter_ms=13, lead_ms=40, vel_jitter=4, legato=1.02, width=0.9)
    for (bar, beat, d, b, v) in CH:
        if bar <= 10: vln.n(S.bar(bar, beat), d, P(v[-1]) + 12, 56)
    vln.line(S.bar(11), MEL_B, 86)
    vln.swell(0, 8, 54, 80, .8, 74).swell(8, 24, 74, 88, .5, 78).swell(24, 40, 78, 98, .6, 92)
    vln.swell(40, 48, 96, 120, .6, 106).swell(48, 56, 102, 127, .55, 110).swell(56, 64, 106, 124, .7, 116).swell(64, END, 116, 118, .15, 40)
    air = S.part('violins_air', 48, pan=-0.30, gain_db=1.0, send_db=-3, jitter_ms=15, lead_ms=45, vel_jitter=3, legato=1.02, width=0.8, lowcut=400)
    for (bar, beat, d, b, v) in CH:
        if 3 <= bar <= 10: air.n(S.bar(bar, beat), d, P(v[-1]) + 24, 60)
    air.swell(8, 24, 66, 94, .5, 74).swell(24, 40, 74, 104, .6, 84)
    # a second desk an octave above the tune in strain B, far back: sheen, not a line of its own
    v8 = S.part('violins_8va', 48, pan=-0.26, gain_db=-6.0, send_db=-3, jitter_ms=15, lead_ms=45, vel_jitter=4, legato=1.0, width=0.8, lowcut=300)
    v8.line(S.bar(11), [(None if p is None else P(p) + 12, d) for p, d in MEL_B[:-1]] + [('Eb6', 8)], 70)
    v8.swell(40, 56, 84, 116, .6, 100).swell(56, 64, 100, 120, .6, 108).swell(64, 72, 108, 108, .1, 36)

    # horns only inside the chords of strain B, low and soft
    horns = S.part('horns', 60, pan=-0.15, gain_db=-14.0, send_db=-4, jitter_ms=12, lead_ms=30, vel_jitter=3, legato=0.96, width=0.7)
    for (bar, beat, d, b, v) in CH:
        if 11 <= bar <= 17: horns.n(S.bar(bar, beat), d, v, 62)
    horns.swell(40, 56, 80, 108, .7, 100).swell(56, 64, 100, 116, .5, 100).swell(64, 68, 100, 100, .1, 36)

    ep = S.part('tine_piano', 4, pan=-0.20, gain_db=-15.0, send_db=-12, jitter_ms=7, vel_jitter=5, legato=0.9, width=0.8)
    for (bar, beat, d, b, v) in CH:
        if bar <= 10 or bar >= 17:
            for i, q in enumerate(v): ep.n(S.bar(bar, beat) + i * 0.035, d - i * 0.035, q, 54 - 2 * i)

    pno = S.part('piano', 0, sf='salamander', pan=-0.06, gain_db=5.0, send_db=-9, jitter_ms=8, vel_jitter=4, legato=1.0, width=0.7)
    lh = S.part('piano_left', 0, sf='salamander', pan=0.10, gain_db=-1.0, send_db=-10, jitter_ms=8, vel_jitter=5, legato=1.0, width=0.6)
    # strain A: the tune in octaves, shaped phrase by phrase (two bars rise and fall)
    tune = S.part('piano_tune', 0, sf='salamander', pan=-0.06, gain_db=5.0, send_db=-9, jitter_ms=8, vel_jitter=4, legato=1.0, width=0.7)
    top = S.part('piano_top', 0, sf='salamander', pan=0.0, gain_db=7.0, send_db=-8, jitter_ms=8, vel_jitter=4, legato=1.0, width=0.6)
    t = S.bar(3)
    for p, d in MEL_A:
        if p is not None:
            ph = ((t - S.bar(3)) % 8) / 8.0; v = int(round(84 + 12 * math.sin(math.pi * ph)))
            tune.n(t, d, P(p) + 12, v); tune.n(t + 0.012, d, P(p), v - 12)
            top.n(t + 0.006, d, P(p) + 24, v - 14)
        t += d
    # strain B: the piano rings the violins' tune an octave above them
    t = S.bar(11)
    for p, d in MEL_B[:-1]:
        ph = ((t - S.bar(11)) % 8) / 8.0; pno.n(t, d, P(p) + 12, int(round(88 + 12 * math.sin(math.pi * ph)))); t += d
    for bar in range(3, 17):
        for e in range(8):      # the harmony sounding on each eighth of this bar
            t = S.bar(bar) + e * 0.5
            b, v = [(c[3], c[4]) for c in CH if S.bar(c[0], c[1]) <= t < S.bar(c[0], c[1]) + c[2]][0]
            tones = [P(b) + 12, P(v[0]), P(v[1]), P(v[2]), P(v[0]) + 12]
            if bar <= 10:      # a rolling figure, the low note first, each note left to ring under the pedal
                lh.n(t, 1.6, tones[[0, 2, 3, 2, 1, 2, 3, 2][e]], [60, 48, 54, 46, 52, 46, 54, 48][e])
            else:              # wider and firmer under the violins
                idx = [0, 2, 3, 4, 3, 2, 3, 1][e]
                lh.n(t, 1.4, tones[idx] + (12 if idx else 0), [66, 54, 58, 62, 56, 52, 58, 52][e])
    for bar in (11, 13, 15):      # the bass struck in octaves with the strings: the weight a drum would have given
        b = [c[3] for c in CH if c[0] == bar][0]; lh.n(S.bar(bar), 3.5, [P(b) - 12, P(b)], 64)
    # the call: four notes in octaves, before the tune enters and again as the last word
    for t0, vel in ((S.bar(1, 3), 74), (S.bar(17, 1), 70)):
        pno.line(t0, [(['Bb4', 'Bb5'], 1), (['Eb5', 'Eb6'], 1), (['F5', 'F6'], 1), (['Bb5', 'Bb6'], 3)], vel)
    lh.n(S.bar(1), 7.5, ['Eb2', 'Eb3'], 50)
    lh.n(S.bar(17), 3.5, ['Eb2', 'Eb3'], 66)
    pno.n(S.bar(18, 3), 4, ['G4', 'Bb4', 'Eb5', 'Eb6'], 56); lh.n(S.bar(18, 3), 4, ['Eb2', 'Eb3'], 52)
    ped = [(b, on) for bar in range(1, 19) for (b, on) in ((S.bar(bar) + 0.1, True), (S.bar(bar) + 3.95, False))] + [(S.bar(18, 3), True), (END + 3, False)]
    pno.pedal = list(ped); lh.pedal = list(ped); top.pedal = list(ped); tune.pedal = list(ped)

    return S, END, dict(loop_beats=None, tail_s=7.0, shelves=[(2500, 4.0), (6000, 2.0)], hall=dict(rt60=2.3, wet_db=1.0, bright=0.55))
