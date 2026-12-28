"""Late Sitting. Fast swing for vibraphone, piano, upright bass and drums. An original tune: thirty-two bars, AABA.

The band in the hotel lounge after the House has risen. Form (bars of four, about 208 to the minute):
  1-4     intro: two bars of drums, then bass and piano on the dominant
  5-36    the tune: vibraphone leads and the piano answers (A, A); the piano takes the middle eight in octaves and
          the vibraphone answers (B); vibraphone again (A)
  37-52   vibraphone solo (two A sections)
  53-68   piano solo (the middle eight and an A)
  69-84   fours: vibraphone, drums, piano, drums
  85-104  the middle eight and the last A again, everybody, then the last two bars three times over (a tag)
  105     the last chord
Everything is written out, the solos too. Swing eighths: the second eighth of a beat falls 60 per cent of the way
through it (at this pace players swing less than a full triplet).
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from score import Score
import jazzlib as J

ID = 'late-sitting'; TITLE = 'Late Sitting'; KEY = 'F major'; TEMPO = 208; KIND = 'theme'
SW = 0.60
MOTIF_NOTES = 5

A_CH = 'F6 | F6 | Gm7 | C7 | Am7 | D7b9 | Gm7 C7 | F6 C7'
A_END = 'F6 | F6 | Gm7 | C7 | Am7 | D7b9 | Gm7 C7 | F6'
B_CH = 'Cm7 | F7 | Bbmaj7 | Bbmaj7 | Dm7 | G7 | Gm7 | C7'
A_TAG = 'F6 | F6 | Gm7 | C7 | Am7 | D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | F6'

# ---- the tune (vibraphone in the A sections, piano in the middle eight)
PICKUP = '. . . . . . . Bb4'
HEAD_A = ("A4:3 F5! - E5 D5 - | C5:3 . . . . C5 | Bb4:3 G5! - F5 E5 - | D5:3 . . . . D5 |"
          "C5:3 A5! - G5 F5 - | Eb5 - D5 C5 A4 F#4 A4 C5 | Bb4 - D5 C5 - A4 G4 F4! | - - - . . . . Bb4")
HEAD_A2 = ("A4:3 F5! - E5 D5 - | C5:3 . . A4 B4 C5 | Bb4:3 G5! - F5 E5 - | D5:3 . . B4 C#5 D5 |"
           "C5:3 A5! - G5 F5 - | Eb5 - D5 C5 A4 F#4 A4 C5 | Bb4 - D5 C5 - A4 G4 F4! | - - - . . . . .")
HEAD_B = ("Eb5! . Eb5 D5 - C5 . Bb4 | A4:3 . . . . . | D5! . D5 C5 - Bb4 . G4 | A4:3 . . . . . |"
          "F5! . F5 E5 - D5 . C5 | B4:3 . . . . . | Bb4 A4 G4 A4 Bb4 C5 D5 E5 | G5! - - E5 - C5 . Bb4")
HEAD_A3 = ("A4:3 F5! - E5 D5 - | C5:3 . . . . C5 | Bb4:3 G5! - F5 E5 - | D5:3 . . . . D5 |"
           "C5:3 A5! - G5 F5 - | Eb5 - D5 C5 A4 F#4 A4 C5 | Bb4 - D5 C5 - A4 G4 A4! | - - - . . . . C5 |"
           "D5 - F5 E5 - C5 Bb4 C5! | - - - . . . . D5 | Bb4 - D5 C5 - A4 G4 F4! | - - - . . . . .")
# what answers the tune
VIB_ANSWER_B = (". . . . . . . . | . . . A4+Eb5' . A4+Eb5 - . | . . . . . . . . | . . . A4+D5' . A4+D5 - . |"
                ". . . . . . . . | . . . B4+F5' . B4+F5 - . | . . . . . . . . | . . . . . . . .")

# ---- the solos, written out
VIB_SOLO = (". . A4 C5 D5 F5 A5 G5 | F5 D5 C5 A4 - . . . | . G4 Bb4 D5 F5 A5 G5 F5 | E5 D5 C5 Bb4 A4 G4 E4 G4 |"
            "C5 - . E5! - C5 A4 - | . F#4 A4 C5 Eb5 D5 C5 A4 | Bb4 D5 F5 A5 G5 E5 C5 Bb4 | A4 - F4 A4 - . . C5 |"
            "F5! . F5 . F5 D5 F5 . | A5/! - F5 D5 C5 - . . | (Bb4 D5 F5) (A5 G5 F5) D5 Bb4 G4 - | . E5 G5 Bb5 A5 G5 E5 Db5 |"
            "C5 E5 G5 E5 C5 A4 G4 E4 | F#4 A4 C5 Eb5! - D5 . C5 | Bb4 - G4 Bb4 D5 C5 Bb4 G4 | A4 - - F4 - . . .")
PNO_SOLO = (". G4 Bb4 D5 Eb5 G5 F5 Eb5 | D5 C5 A4 F4 G4 A4 C5 Eb5 | D5 - - . F5 D5 Bb4 A4 | G4 - . . . D5 F5 A5 |"
            "C6! A5 F5 D5 E5 F5 A5 C6 | B5 A5 G5 F5 D5 B4 Ab4 G4 | Bb4! . Bb4 D5 - Bb4 G4 - | . E4 G4 Bb4 D5 Db5 C5 Bb4 |"
            "A4 C5 D5 F5! - D5 C5 A4 | A4/ - F4 . . . C5 D5 | F5! - . F5 - D5 Bb4 G4 | (E4 G4 Bb4) (D5 C5 Bb4) G4 E4 . . |"
            ". E5+E6! . E5+E6 . E5+E6 G5+G6 E5+E6 | Eb5+Eb6! - D5+D6 - C5+C6 A4+A5 F#4+F#5 - | G4+G5 - Bb4+Bb5 - A4+A5 G4+G5 E4+E5 - | F4+F5! - - . . . . .")
VIB_FOUR = ". C5 D5 F5 A5! - G5 F5 | D5 C5 A4 C5 D5 - . . | (G4 Bb4 D5) (F5 A5 G5) F5 D5 Bb4 G4 | E4 G4 Bb4 D5 C5! - . ."
PNO_FOUR = "F5+F6! . F5+F6 D5+D6 - C5+C6 . A4+A5 | C5 D5 F5 A5 C6 A5 F5 D5 | Bb5! - G5 Bb5 - A5 G5 F5 | E5 G5 Bb5 Db6 C6! - . ."
# the drummer's fours: (eighth-note unit across the four bars, what, how hard); 't' entries are triplets (beat, third)
DRUM_FOUR_1 = [(0, 'snare', 96, 'flam'), (1, 'snare', 44), (2, 'snare', 82), (3, 'tom2', 84), (5, 'tom4', 86), (6, 'kick', 88), (7, 'snare', 92),
               (8, 'tom2', 80), (9, 'tom2', 66), (10, 'snare', 94), (11, 'kick', 84), (12, 'snare', 74), (13, 'snare', 42), (14, 'tom4', 84), (15, 'tom6', 90),
               ('t', 8, 0, 'snare', 62), ('t', 8, 1, 'snare2', 70), ('t', 8, 2, 'snare', 84), ('t', 9, 0, 'tom2', 78), ('t', 9, 1, 'tom2', 70), ('t', 9, 2, 'tom2', 84),
               ('t', 10, 0, 'tom4', 80), ('t', 10, 1, 'tom4', 72), ('t', 10, 2, 'tom4', 88), ('t', 11, 0, 'tom6', 84), ('t', 11, 1, 'tom6', 78), ('t', 11, 2, 'kick', 92),
               (24, 'kick', 90), (26, 'snare', 96), (28, 'kick', 86), (29, 'snare', 70), (30, 'snare', 88, 'flam'), (31, 'snare', 104)]
DRUM_FOUR_2 = [(0, 'bell', 88), (0, 'kick', 90), (2, 'snare', 70), (3, 'bell', 80), (3, 'kick', 84), (5, 'snare', 76), (6, 'bell', 86), (6, 'kick', 88), (7, 'snare', 60),
               (8, 'snare', 92, 'flam'), (10, 'tom2', 82), (11, 'snare', 50), (12, 'tom4', 86), (13, 'kick', 82), (14, 'snare', 90), (15, 'kick', 86),
               (16, 'tom6', 90), (17, 'tom6', 70), (18, 'tom4', 88), (19, 'tom4', 68), (20, 'tom2', 90), (21, 'tom2', 70), (22, 'snare', 96), (23, 'kick', 88),
               (24, 'crash2', 92), (24, 'kick', 94), (26, 'snare', 84), (27, 'kick', 80),
               ('t', 14, 0, 'snare', 66), ('t', 14, 1, 'snare2', 74), ('t', 14, 2, 'snare', 82), ('t', 15, 0, 'snare2', 92), ('t', 15, 1, 'kick', 94), ('t', 15, 2, 'snare', 110)]
# plain entries are counted in eighth notes across the four bars (0..31); 't' entries are (beat 0..15, third of the beat)
DRUM_INTRO = [(0, 'snare', 94, 'flam'), (2, 'snare', 66), (3, 'snare', 86), (4, 'tom2', 82), (6, 'tom4', 86), (7, 'kick', 84),
              (8, 'snare', 90), (9, 'snare', 46), (10, 'tom2', 84), (11, 'snare', 92),
              ('t', 6, 0, 'snare', 70), ('t', 6, 1, 'snare2', 78), ('t', 6, 2, 'snare', 88), ('t', 7, 0, 'tom4', 90), ('t', 7, 1, 'tom6', 94), ('t', 7, 2, 'kick', 92)]


def _sections():
    """(name, first bar (1-based), chart text)."""
    return [('intro', 1, 'F6 | F6 | Gm7 | C7'), ('A1', 5, A_CH), ('A2', 13, A_END), ('B', 21, B_CH), ('A3', 29, A_CH),
            ('vib1', 37, A_CH), ('vib2', 45, A_END), ('pnoB', 53, B_CH), ('pnoA', 61, A_END),
            ('four1', 69, A_CH), ('four2', 77, A_END), ('outB', 85, B_CH), ('outA', 93, A_TAG), ('end', 105, 'F6 | F6')]


def build():
    S = Score(TITLE, TEMPO, seed=1979)
    S.set_tempo([(0, 205), (16, 207), (144, 209), (272, 211), (400, 212), (416, 210), (428, 200)])
    S.preroll = 0.30
    bar = S.bar
    vib = S.part('vibes', 11, pan=0.34, gain_db=10.0, send_db=-8, jitter_ms=7, lead_ms=-4, vel_jitter=3, legato=1.0, accent=False, width=0.5, fx=('motor', dict(hz=4.4, depth=0.12)))
    pno = S.part('piano', 0, sf='salamander', pan=-0.30, gain_db=8.0, send_db=-11, jitter_ms=7, lead_ms=-6, vel_jitter=3, legato=1.0, accent=False, width=0.7)
    lh = S.part('piano_left', 0, sf='salamander', pan=-0.34, gain_db=8.0, send_db=-11, jitter_ms=8, lead_ms=-8, vel_jitter=3, legato=1.0, accent=False, width=0.7)
    bass = S.part('bass', 32, pan=0.04, gain_db=4.0, send_db=-20, jitter_ms=6, lead_ms=24, vel_jitter=2, legato=1.0, accent=False, width=0.0, highcut=3200)
    kit = J.Kit(S, 'kit', 32, seed=7, skins=dict(pan=-0.08, gain_db=3.5, send_db=-11), metal=dict(pan=-0.12, gain_db=7.0, send_db=-12),
                trim=dict(kick=0.68, pedal=1.5, hat=1.3))

    secs = _sections()
    chart = {name: J.Chart(text) for name, _, text in secs}
    first = {name: b for name, b, _ in secs}
    tune = []

    # ---------------- intro: two bars of drums, then bass and piano on the dominant, vibraphone pickup
    import random
    rng = random.Random(42)
    def drum_phrase(b0, phrase, seed, beats=16, level=0.9):
        r2 = random.Random(seed)
        for e in phrase:
            if e[0] == 't': _, beat, third, what, v = e; on = b0 + beat + third / 3.0; kit.hit(on, what, level * v + r2.gauss(0, 3))
            else:
                u, what, v = e[0], e[1], e[2]; on = b0 + J.sw(u * 0.5, SW)
                if len(e) > 3 and e[3] == 'flam': kit.flam(on, what, level * v)
                else: kit.hit(on, what, level * v + r2.gauss(0, 3))
        for k in range(beats):
            if k % 2 == 1: kit.hit(b0 + k, 'pedal', 66 + r2.gauss(0, 3))        # the hi-hat foot keeps the time through the solo
    drum_phrase(bar(1), DRUM_INTRO, 'di', beats=8, level=0.86)
    J.swing_time(kit, bar(3), 2, 'intro', SW, level=0.9, crash_at=(), setups=(1,), comments=0.3)
    kit.hit(bar(3), 'crash2', 80); kit.hit(bar(3), 'kick', 84)
    for b, p in ((0, 'C2'), (1, 'C2'), (2, 'G2'), (3, 'C3'), (4, 'C2'), (5, 'D2'), (6, 'E2'), (7, 'G2')):
        bass.n(bar(3) + b, 0.9, p, 92 + rng.gauss(0, 3))
    for (u, ln, sym) in ((0, 1.2, 'Gm7'), (3, 2, 'Gm7'), (8, 1.2, 'C7'), (11, 1, 'C7'), (13, 1, 'C7')):
        v = J.voicing(J.chord(sym), None, 53, 62)
        for k, q in enumerate(v): pno.n(bar(3) + J.sw(u * 0.5, SW), ln * 0.45, q, 66 + 2 * k, dt=6.0 * k)
    _, w = J.play(vib, bar(4), PICKUP, vel=92, swing=SW, ring=0.5, floor=80); tune += w

    # ---------------- the tune
    def head_hits(b0, kind):
        """Beats where the whole band pushes with the tune."""
        if kind == 'A': return [b0 + 1.5, b0 + 8 + 1.5, b0 + 16 + 1.5, b0 + 24 + 3.5]
        return [b0 + 0, b0 + 8, b0 + 16, b0 + 28]

    for name, text in (('A1', HEAD_A), ('A2', HEAD_A2)):
        b0 = bar(first[name])
        _, w = J.play(vib, b0, text, vel=94, swing=SW, ring=0.75, lean=3, floor=80); tune += w
        # the piano: chords under the long notes, two short answers in the gaps (bars 2 and 4), the push with the tune at the end
        stab = {0: [(0, 2.4, 0.9)], 1: [(3, 0.8, 1.0), (5, 0.8, 0.95)], 2: [(0, 2.4, 0.9)], 3: [(3, 0.8, 1.0), (5, 0.8, 0.95)],
                4: [(0, 2.4, 0.95)], 5: [(0, 1.0, 0.8), (3, 1.0, 0.85)], 6: [(0, 1.2, 0.9), (7, 3.0, 1.1)], 7: [(5, 0.8, 0.8)] if name == 'A1' else []}
        J.comp(pno, b0, chart[name], f'{name}c', swing=SW, vel=84, stab=stab, lo=53, hi=64)
        J.swing_time(kit, b0, 8, f'{name}d', SW, level=0.95 if name == 'A1' else 1.0, hits=[b0 + 27.5], crash_at=(0,), fills=(7,) if name == 'A2' else (), comments=0.45)
    # middle eight: piano in octaves, vibraphone answers with two-note chords
    b0 = bar(first['B'])
    notes, _ = J.parse(HEAD_B)
    _, w = J.play(pno, b0, HEAD_B, vel=98, swing=SW, lean=2, gate=0.9); tune += w
    J.play(pno, b0, HEAD_B, vel=90, swing=SW, lean=2, gate=0.9, transpose=-12)
    J.play(vib, b0, VIB_ANSWER_B, vel=88, swing=SW, ring=0.4, floor=80)
    J.comp(lh, b0, chart['B'], 'Bc', swing=SW, vel=76, stab={0: [(0, 1, 1)], 1: [(0, 3, 0.9)], 2: [(0, 1, 1)], 3: [(0, 3, 0.9)], 4: [(0, 1, 1)], 5: [(0, 3, 0.9)], 6: [(0, 3, 0.8)], 7: [(0, 1.2, 1), (3, 2, 0.9)]}, lo=50, hi=58, n=3)
    J.swing_time(kit, b0, 8, 'Bd', SW, level=1.02, hits=head_hits(b0, 'B'), crash_at=(0,), fills=(7,), comments=0.35)
    b0 = bar(first['A3'])
    _, w = J.play(vib, b0, HEAD_A[:-3] + '.', vel=97, swing=SW, ring=0.75, lean=3, floor=80); tune += w
    J.play(pno, b0, "A4:3 F5 - E5 D5 - | C5:3 . . . . . | Bb4:3 G5 - F5 E5 - | D5:3 . . . . . | C5:3 A5 - G5 F5 - | . . . . . . . . | . . . . . . . . | . . . . . . . .",
           vel=80, swing=SW, gate=0.9, transpose=-12)            # the piano joins the tune an octave below for the last A
    J.comp(lh, b0, chart['A3'], 'A3c', swing=SW, vel=78, stab={0: [(0, 2.4, 0.9)], 1: [(3, 0.8, 1.0), (5, 0.8, 0.95)], 2: [(0, 2.4, 0.9)], 3: [(3, 0.8, 1.0), (5, 0.8, 0.95)], 4: [(0, 2.4, 0.95)]}, bars=5, lo=50, hi=58, n=3)
    ch_tail = J.Chart('D7b9 | Gm7 C7 | F6 C7')
    J.comp(pno, b0 + 20, ch_tail, 'A3t', swing=SW, vel=84, stab={0: [(0, 1.0, 0.8), (3, 1.0, 0.85)], 1: [(0, 1.2, 0.9), (7, 3.0, 1.1)], 2: [(5, 0.8, 0.8)]}, lo=53, hi=64)
    J.swing_time(kit, b0, 8, 'A3d', SW, level=1.03, hits=[b0 + 27.5], crash_at=(0,), fills=(7,), comments=0.45)

    # ---------------- vibraphone solo
    b0 = bar(37)
    J.play(vib, b0, VIB_SOLO, vel=92, swing=SW, ring=0.45, lean=5, shape=0.7, lay=0.01, floor=78)
    J.comp(pno, b0, chart['vib1'], 'v1c', swing=SW, vel=74, density=0.85, lo=52, hi=63)
    J.comp(pno, b0 + 32, chart['vib2'], 'v2c', swing=SW, vel=78, density=0.95, lo=52, hi=63)
    J.swing_time(kit, b0, 16, 'vd', SW, level=0.93, crash_at=(0,), fills=(15,), comments=0.6, setups=(7,))
    # ---------------- piano solo (right hand; the left hand drops chords in)
    b0 = bar(53)
    J.play(pno, b0, PNO_SOLO, vel=100, swing=SW, lean=6, shape=0.8, lay=0.012, gate=0.95)
    J.comp(lh, b0, chart['pnoB'], 'p1c', swing=SW, vel=77, density=0.8, lo=48, hi=57, n=3,
           patterns=[J.COMP_SWING[0], J.COMP_SWING[1], J.COMP_SWING[3], J.COMP_SWING[6], J.COMP_SWING[8], J.COMP_SWING[2]])
    J.comp(lh, b0 + 32, chart['pnoA'], 'p2c', swing=SW, vel=79, density=0.9, lo=48, hi=57, n=3,
           patterns=[J.COMP_SWING[0], J.COMP_SWING[1], J.COMP_SWING[3], J.COMP_SWING[6], J.COMP_SWING[2]])
    J.play(vib, b0, ". . . . . . . . | . . . . . . . . | A4+D5:6 . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . .",
           vel=62, swing=SW, ring=2.5, floor=58)                  # one soft held chord from the vibraphone, as a player would lay one in
    J.swing_time(kit, b0, 16, 'pd', SW, level=1.0, crash_at=(0, 8), fills=(7, 15), comments=0.7, setups=())
    # ---------------- fours
    b0 = bar(69)
    J.play(vib, b0, VIB_FOUR, vel=96, swing=SW, ring=0.45, lean=5, shape=0.7, floor=80)
    J.comp(pno, b0, chart['four1'], 'f1c', swing=SW, vel=78, bars=4, lo=52, hi=63)
    J.swing_time(kit, b0, 4, 'f1d', SW, level=1.02, crash_at=(0,), comments=0.6)

    drum_phrase(bar(73), DRUM_FOUR_1, 'df1', level=1.0)
    b0 = bar(77)
    J.play(pno, b0, PNO_FOUR, vel=102, swing=SW, lean=5, shape=0.7, gate=0.95)
    J.comp(lh, b0, chart['four2'], 'f2c', swing=SW, vel=72, bars=4, lo=48, hi=57, n=3, density=0.8)
    J.swing_time(kit, b0, 4, 'f2d', SW, level=1.05, crash_at=(0,), comments=0.6)
    drum_phrase(bar(81), DRUM_FOUR_2, 'df2', level=1.0)
    # ---------------- out: middle eight (vibraphone and piano together), the last A, the tag
    b0 = bar(85)
    J.play(pno, b0, HEAD_B, vel=102, swing=SW, lean=2, gate=0.9)
    J.play(pno, b0, HEAD_B, vel=94, swing=SW, lean=2, gate=0.9, transpose=-12)
    J.play(vib, b0, HEAD_B, vel=100, swing=SW, ring=0.6, lean=2, floor=82)
    J.comp(lh, b0, chart['outB'], 'oBc', swing=SW, vel=78, stab={0: [(0, 1, 1)], 1: [(0, 3, 0.9), (5, 0.8, 0.9)], 2: [(0, 1, 1)], 3: [(0, 3, 0.9), (5, 0.8, 0.9)], 4: [(0, 1, 1)], 5: [(0, 3, 0.9), (5, 0.8, 0.9)], 6: [(0, 3, 0.8)], 7: [(0, 1.2, 1), (3, 2, 0.9)]}, lo=50, hi=58, n=3)
    J.swing_time(kit, b0, 8, 'oBd', SW, level=1.08, hits=head_hits(b0, 'B'), crash_at=(0,), fills=(7,), comments=0.4)
    b0 = bar(93)
    J.play(vib, b0, HEAD_A3, vel=100, swing=SW, ring=0.75, lean=3, floor=82)
    J.play(pno, b0, "A4:3 F5 - E5 D5 - | C5:3 . . . . . | Bb4:3 G5 - F5 E5 - | D5:3 . . . . . | C5:3 A5 - G5 F5 - | . . . . . . . . | . . . . . . . . | . . . . . . . . |"
                    ". . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . .", vel=84, swing=SW, gate=0.9, transpose=-12)
    J.comp(lh, b0, chart['outA'], 'oAc', swing=SW, vel=80, stab={0: [(0, 2.4, 0.9)], 1: [(3, 0.8, 1.0), (5, 0.8, 0.95)], 2: [(0, 2.4, 0.9)], 3: [(3, 0.8, 1.0), (5, 0.8, 0.95)], 4: [(0, 2.4, 0.95)]}, bars=5, lo=50, hi=58, n=3)
    ch_tail = J.Chart('D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | Am7 D7b9 | Gm7 C7 | F6')
    J.comp(pno, b0 + 20, ch_tail, 'oAt', swing=SW, vel=88, stab={0: [(0, 1.0, 0.8), (3, 1.0, 0.85)], 1: [(0, 1.2, 0.9), (7, 3.0, 1.1)], 2: [(5, 0.8, 0.85)],
                                                                 3: [(0, 1.2, 0.9), (7, 3.0, 1.1)], 4: [(5, 0.8, 0.85)], 5: [(0, 1.2, 0.95), (7, 1.6, 1.15)], 6: []}, lo=53, hi=64)
    J.swing_time(kit, b0, 11, 'oAd', SW, level=1.1, hits=[b0 + 27.5, b0 + 35.5, b0 + 43.5], crash_at=(0,), comments=0.5, setups=(8,))
    # bar 104: the band stops on the push; the piano runs down alone; bar 105: low F and the last chord
    kit.hit(bar(103) + J.sw(3.5, SW), 'crash', 100); kit.hit(bar(103) + J.sw(3.5, SW), 'kick', 96)
    J.play(pno, bar(104), ". . C6 A5 F5 D5 C5 A4 | F4 . . . . . . .", vel=92, swing=SW, lean=4, gate=0.95)
    kit.hit(bar(104) + 3, 'pedal', 60)
    e = bar(105)
    lastb = e + J.sw(1.5, SW)
    bass.n(e, 0.9, 'F1', 100); bass.n(lastb, 9.0, 'F2', 104)
    kit.hit(e, 'kick', 96); kit.hit(e, 'snare', 80)
    kit.hit(lastb, 'crash', 108); kit.hit(lastb, 'crash2', 96, dt=8); kit.hit(lastb, 'kick', 100); kit.hit(lastb, 'snare', 96)
    for k, q in enumerate(('F2', 'C3', 'A3', 'D4', 'G4', 'C5', 'F5')): pno.n(lastb, 9.0, q, 96 + k, dt=5.0 * k)
    for k, q in enumerate(('A4', 'D5', 'G5', 'C6')): vib.n(lastb, 9.5, q, 100 + k, dt=14.0 * k)
    pno.pedal += [(lastb, True), (lastb + 9.5, False)]

    # ---------------- bass: walking from the tune to the tag
    def walk_section(name, nbars=None, first_note=None, seed=None, next_root=None):
        ch = chart[name]
        if nbars: ch = J.Chart(' | '.join(_text(name).split('|')[:nbars]))
        return J.walk(ch, seed or f'{name}b', first=first_note, next_root=next_root)
    def _text(name): return [t for n, _, t in secs if n == name][0]
    bl = []
    cur = 41
    order = [('A1', None), ('A2', None), ('B', None), ('A3', None), ('vib1', None), ('vib2', None), ('pnoB', None), ('pnoA', None),
             ('four1', 4), ('four2', 4), ('outB', None), ('outA', None)]
    for i, (name, nb) in enumerate(order):
        nxt_name = order[i + 1][0] if i + 1 < len(order) else None
        nroot = chart[nxt_name].beats[0][0] if nxt_name else 5
        if name == 'four1': nroot = 9      # the bass stops for the drums; it leads to where it would have gone
        line = walk_section(name, nb, cur, next_root=nroot)
        if name == 'outA': line = line[:43] + [(43, 40)]          # up to the push of bar 103
        # two places where the generated line ran in octaves with the tune (found by check_harmony.py): rewritten by hand
        fix = {'A2': {21: 42, 22: 45, 23: 42}, 'B': {25: 50}}.get(name, {})
        line = [(b, fix.get(b, p0)) for b, p0 in line]
        w = J.play_walk(bass, bar(first[name]), line, f'{name}pw', swing=SW, vel=94 if i < 4 else 96, skips=0.10 if i < 4 else 0.14)
        bl += w; cur = line[-1][1]
        if name in ('four1', 'four2'): cur = 41
    bass.n(bar(103) + J.sw(3.5, SW), 1.2, 'F2', 102)

    end = bar(107) + 2
    build.tune = tune; build.bass = bl
    return S, end, dict(loop_beats=None, tail_s=4.5, hall=dict(rt60=0.75, wet_db=-1.0, predelay_ms=9, bright=0.55, seed=11),
                        shelves=[(-120, 1.5), (5000, 1.5)])


def voices():
    build()
    chords = []
    for name, b, text in _sections():
        for a, n, pcs in J.Chart(text).pcs(): chords.append(((b - 1) * 4 + a, n, pcs))
    return dict(lines=dict(tune=sorted(build.tune), bass=sorted(build.bass)), loop_beats=None, tune='tune', chords=chords)
