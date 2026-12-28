"""wellington-street, "Wellington Street": the working screens by day. Original composition written for this game.

B flat major, 4/4, 80 beats a minute, 24 bars: exactly 72.000 s, and it loops (the last bar's dominant seventh
leads back to bar 1). Walking pace: a pizzicato bass on every beat, the tune on the piano with its octave above,
soft tine-piano chords, upper pizzicato strings off the beat, and high violins holding the top voice of the
harmony two octaves up (under the first strain, more open from the second).

  A   bars 1-8    Bb | Bb/D | Ebmaj7 | F7 | Gm7 | C7 | Cm7 | F7      the tune; a leap of a sixth is its signature
  A2  bars 9-16   Bb | Bb/D | Ebmaj7 | F7 | Gm7 | Cm7 | F7 | Bb      the tune again, an octave doubled, and home
  B   bars 17-24  Eb | Edim7 | Bb/F | D7/F# | Gm | C7 | Cm7/F | F7   the answer: falling sixths over a rising bass

The wry turns are written into the harmony: C7 slipping to C minor (E to E flat in the tune as well) and the
passing diminished chord with its chromatic bass in B.
"""
from score import Score, pitch as P, timeline

ID = 'wellington-street'
TITLE = 'Wellington Street'
KEY = 'B flat major'
TEMPO = 80
KIND = 'loop'
BARS = 24
END = BARS * 4.0

# bar: (three voices of the harmony, the walking bass on beats 1 2 3 4)
H = {
    1:  (['Bb3', 'D4', 'F4'],  ['Bb2', 'D3', 'F3', 'Eb3']),     # I
    2:  (['Bb3', 'D4', 'F4'],  ['D3', 'F3', 'Bb2', 'D3']),      # I6
    3:  (['Bb3', 'D4', 'G4'],  ['Eb3', 'G3', 'Bb3', 'Eb3']),     # IVmaj7 (the D is held over as the seventh)
    4:  (['A3', 'Eb4', 'F4'],  ['F3', 'A3', 'C4', 'A3']),       # V7
    5:  (['Bb3', 'D4', 'F4'],  ['G3', 'F3', 'Eb3', 'D3']),      # vi7 (the F is held over as the seventh)
    6:  (['Bb3', 'E4', 'G4'],  ['C3', 'E3', 'G3', 'D3']),       # V7 of V
    7:  (['Bb3', 'Eb4', 'G4'], ['C3', 'Bb2', 'G2', 'Gb2']),     # ii7: the major third gives way
    8:  (['A3', 'Eb4', 'F4'],  ['F2', 'C3', 'A2', 'C3']),       # V7
    9:  (['Bb3', 'D4', 'F4'],  ['Bb2', 'D3', 'F3', 'Eb3']),
    10: (['Bb3', 'D4', 'F4'],  ['D3', 'F3', 'Bb2', 'D3']),
    11: (['Bb3', 'D4', 'G4'],  ['Eb3', 'G3', 'Bb3', 'Eb3']),
    12: (['A3', 'Eb4', 'F4'],  ['F3', 'A3', 'C4', 'A3']),
    13: (['Bb3', 'D4', 'F4'],  ['G3', 'F3', 'Eb3', 'D3']),      # vi7
    14: (['Bb3', 'Eb4', 'G4'], ['C3', 'Eb3', 'G3', 'Gb3']),     # ii7
    15: (['A3', 'Eb4', 'F4'],  ['F3', 'C3', 'Eb3', 'F3']),      # V7
    16: (['Bb3', 'D4', 'F4'],  ['Bb2', 'D3', 'G3', 'F3']),      # I
    17: (['Bb3', 'Eb4', 'G4'], ['Eb3', 'G3', 'Bb3', 'Eb3']),    # IV
    18: (['Bb3', 'Db4', 'G4'], ['E3', 'G3', 'Bb3', 'E3']),      # passing diminished seventh
    19: (['Bb3', 'D4', 'F4'],  ['F3', 'D3', 'Bb2', 'F3']),      # I6/4
    20: (['C4', 'D4', 'A4'],   ['F#3', 'A3', 'D3', 'F#3']),     # V6/5 of vi
    21: (['Bb3', 'D4', 'G4'],  ['G3', 'D3', 'Bb2', 'D3']),      # vi
    22: (['Bb3', 'E4', 'G4'],  ['C3', 'G3', 'E3', 'G3']),       # V7 of V
    23: (['Bb3', 'Eb4', 'G4'], ['F3', 'Eb3', 'D3', 'C3']),      # ii7 over the dominant
    24: (['A3', 'Eb4', 'F4'],  ['F2', 'C3', 'A2', 'C3']),       # V7, and round again
}
A_HEAD = [
    ('F5', 1), ('D5', .5), ('F5', .5), ('Bb5', 1.5), ('A5', .5),
    ('G5', 1), ('F5', 1), ('D5', 1.5), ('Bb4', .5),
    ('G5', 1), ('Bb5', .5), ('G5', .5), ('D6', 2),
    ('A5', 1.5), ('C6', .5), ('F5', 2),
]
TUNE = A_HEAD + [
    ('D6', 1.5), ('Bb5', .5), ('G5', 1), ('F5', 1),
    ('E5', 1.5), ('G5', .5), ('C6', 1), ('Bb5', 1),
    ('Eb5', 1.5), ('G5', .5), ('C6', 1), ('G5', 1),
    ('A5', 1), ('F5', 1), (None, .5), ('C5', .5), ('D5', .5), ('Eb5', .5),
] + A_HEAD + [
    ('D6', 1.5), ('Bb5', .5), ('G5', 1), ('F5', 1),
    ('Eb5', 1), ('G5', .5), ('Bb5', .5), ('Eb6', 2),
    ('C6', 1), ('A5', 1), ('F5', .5), ('G5', .5), ('A5', .5), ('C6', .5),
    ('Bb5', 2.5), (None, 1.5),
    ('G5', 1.5), ('Bb5', .5), ('Eb6', 2),
    ('G5', 1.5), ('Bb5', .5), ('Db6', 2),
    ('F5', 1.5), ('Bb5', .5), ('D6', 2),
    ('D6', 1.5), ('C6', .5), ('A5', 2),
    ('Bb5', 1.5), ('G5', .5), ('D5', 1), ('G5', 1),
    ('E5', 1.5), ('G5', .5), ('C6', 1), ('Bb5', 1),
    ('Eb5', 1.5), ('G5', .5), ('C6', 1), ('G5', 1),
    ('A5', 1), ('F5', 1), (None, .5), ('C5', .5), ('D5', .5), ('Eb5', .5),
]
assert abs(sum(d for _, d in TUNE) - END) < 1e-9

def voices():
    lines = {'bass': [], 'pad1': [], 'pad2': [], 'pad3': []}; chords = []
    for bar in range(1, BARS + 1):
        v, walk = H[bar]; t = (bar - 1) * 4.0
        for i, b in enumerate(walk): lines['bass'].append((t + i, t + i + 1, P(b)))
        for i, q in enumerate(v): lines[f'pad{i + 1}'].append((t, t + 4, P(q)))
        chords.append((t, 4, {P(b) % 12 for b in walk[:3]} | {P(q) % 12 for q in v}))
    lines['tune'] = timeline(TUNE, 0)
    return dict(lines=lines, loop_beats=END, tune='tune', chords=chords)

def build():
    S = Score(TITLE, TEMPO)
    pno = S.part('piano', 0, sf='salamander', pan=-0.08, gain_db=1.0, send_db=-11, jitter_ms=9, vel_jitter=5, legato=0.96, width=0.7)
    bass = S.part('pizz_bass', 45, pan=0.22, gain_db=-6.0, send_db=-13, jitter_ms=8, vel_jitter=5, legato=0.9, width=0.5, highcut=2500)
    pizz = S.part('pizz_upper', 45, pan=-0.30, gain_db=-4.0, send_db=-9, jitter_ms=11, vel_jitter=6, legato=0.9, width=0.9, lowcut=180)
    ep = S.part('tine_piano', 4, pan=0.25, gain_db=-14.0, send_db=-12, jitter_ms=8, vel_jitter=4, legato=0.95, width=0.8)

    # the tune: firm, a little weight on the long notes; an octave is added under it the second time
    p8 = S.part('piano_8va', 0, sf='salamander', pan=0.02, gain_db=5.0, send_db=-9, jitter_ms=9, vel_jitter=5, legato=0.96, width=0.6)
    plo = S.part('piano_low', 0, sf='salamander', pan=-0.14, gain_db=-4.0, send_db=-11, jitter_ms=9, vel_jitter=5, legato=0.96, width=0.6)
    hi = S.part('violins_high', 48, pan=-0.40, gain_db=4.0, send_db=-3, jitter_ms=15, lead_ms=45, vel_jitter=3, legato=1.03, width=0.9, lowcut=400)
    pz8 = S.part('pizz_high', 45, pan=-0.20, gain_db=3.0, send_db=-8, jitter_ms=11, vel_jitter=6, legato=0.9, width=0.8, lowcut=300)
    t = 0.0
    for p, d in TUNE:
        if p is not None:
            bar = int(t // 4) + 1; v = 86 + (5 if d >= 1.5 else 0) + (3 if 9 <= bar <= 16 else 0) - (4 if bar >= 17 else 0)
            pno.n(t, min(d, 2.2), p, v)
            p8.n(t + 0.008, min(d, 2.2), P(p) + 12, v - 14)
            if 9 <= bar <= 16: plo.n(t + 0.01, min(d, 2.2), P(p) - 12, v - 16)
        t += d
    for bar in range(1, BARS + 1):          # a high violin line that is the top voice of the harmony two octaves up: a doubling, not a new part;
        lo, top = (46, 68) if bar <= 8 else (56, 84)        # it stays under the first strain and opens out from the second
        hi.n((bar - 1) * 4.0, 4, P(H[bar][0][2]) + 24, 50); hi.swell((bar - 1) * 4.0, bar * 4.0, lo, top, .5, lo + 2)
    for bar in range(1, BARS + 1):
        v, walk = H[bar]; t0 = (bar - 1) * 4.0; up = [P(q) + 12 for q in v]
        for i, b in enumerate(walk): bass.n(t0 + i, 0.9, b, [78, 66, 72, 64][i])
        if bar <= 8:                         # A: tine piano holds the chord; pizzicato chords on beats 2 and 4
            for i, q in enumerate(v): ep.n(t0 + i * 0.03, 3.6, q, 52 - 2 * i)
            for beat in (1, 3): pizz.n(t0 + beat, 0.5, up, 60 if beat == 1 else 56); pz8.n(t0 + beat, 0.5, [q + 12 for q in up[1:]], 56)
        elif bar <= 16:                      # A2: tine piano twice a bar; pizzicato on every off-beat
            for beat in (0, 2):
                for i, q in enumerate(v): ep.n(t0 + beat + i * 0.03, 1.7, q, 54 - 2 * i)
            for e in range(4): pizz.n(t0 + e + 0.5, 0.4, up[1:] if e % 2 == 0 else up, 54 + (4 if e % 2 else 0)); pz8.n(t0 + e + 0.5, 0.4, [q + 12 for q in up[1:]], 54)
        else:                                # B: the chord held; the pizzicato climbs through it in eighths
            for i, q in enumerate(v): ep.n(t0 + i * 0.03, 3.8, q, 50 - 2 * i)
            for e in range(8):
                q = up[[0, 1, 2, 1, 0, 1, 2, 1][e]] + (12 if e in (2, 6) else 0); v2 = [58, 50, 56, 50, 54, 50, 56, 50][e]
                pizz.n(t0 + e * 0.5, 0.45, q, v2); pz8.n(t0 + e * 0.5, 0.45, q + 12, v2 - 2)
    return S, END, dict(loop_beats=END, tail_s=6.0, shelves=[(2500, 4.0), (6000, 2.0)], hall=dict(rt60=1.5, wet_db=1.5, bright=0.6))
