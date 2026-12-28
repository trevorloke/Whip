"""Backbench Boogaloo. A soul-jazz groove with a backbeat: electric piano, organ, guitar, electric bass, drums, congas,
tambourine. An original twelve-bar tune on a two-bar riff, with an eight-bar middle section.

Form (bars of four, about 128 to the minute, straight eighths):
  1-4     intro: drums and congas, then the bass riff and the guitar; two stabs from everybody
  5-16    the tune (electric piano), twelve bars
  17-28   the tune again: guitar doubles it an octave down, organ holds chords, tambourine on two and four
  29-36   middle section: the organ sings long notes over new chords; a stop on the last bar
  37-48   electric piano solo, twelve bars
  49-56   middle section again, the guitar answering the organ
  57-68   the tune, everybody
  69-73   the last two bars three times over, then the last chord
Everything is written out, the solo too.
"""
import os, sys, random
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from score import Score, pitch
import jazzlib as J

ID = 'backbench-boogaloo'; TITLE = 'Backbench Boogaloo'; KEY = 'F (blues)'; TEMPO = 128; KIND = 'theme'
MOTIF_NOTES = 5

BLUES = 'F7 | F7 | F7 | F7 | Bb7 | Bb7 | F7 | F7 | C7 | Bb7 | F7 | F7 / C7#9 C7#9'
MIDDLE = 'Ab7 | Ab7 | Bb7 | Bb7 | Ab7 | Ab7 | Db9 | C7#9'

TUNE = ("F4! . F4 Ab4 A4 . C5 . | Eb5! - D5 . C5 A4 . . | F4! . F4 Ab4 A4 . C5 . | Eb5! - D5 . C5 A4 F4 - |"
        "F4! . F4 Ab4 Bb4 . D5 . | F5! - D5 . Bb4 Ab4 . . | F4! . F4 Ab4 A4 . C5 . | Eb5! - D5 . C5 A4 F4 - |"
        "G5! - . G5 . E5 C5 - | F5! - . F5 . D5 Bb4 - | F4 Ab4 A4 C5 Eb5 - F5^ . | . . . . . . . .")
ORGAN_SONG = ("Eb5:3 Gb5:3 Eb5 - | C5:3 Eb5:5 | F5:3 Ab5:3 F5 - | D5:3 F5:5 |"
              "Eb5:3 Gb5:3 Eb5 - | C5 - Eb5 - Gb5 - Ab5 - | Ab5:8 | G5^:2 . . . . . .")
GTR_ANSWER = (". . . . . . . . | . . . . [Eb4 Gb4] Ab4 C5 Eb5' | . . . . . . . . | . . . . [F4 Ab4] Bb4 D5 F5' |"
              ". . . . . . . . | C4 - Eb4 - Gb4 - Ab4 - | . . . . . . . . | G4^:2 . . . . . .")
EP_SOLO = (". . C5 D5 F5 - D5 C5 | A4/ - F4 . . . C5 D5 | F5! F5 . Eb5 . D5 C5 A4/ | C5 - . . . [C5 D5] [F5 D5] C5 |"
           "Ab4! - Bb4 D5 - F5 . Ab5! | - G5 F5 D5 Bb4 - . . | [F5 Ab5] A5! . F5 . D5 C5 . | A4/ C5 D5 F5 D5 C5 A4/ F4 |"
           "G4 Bb4 C5 E5 G5! - E5 C5 | D5 - Bb4 Ab4 F4 - . . | . F4 Ab4 A4 C5 D5 F5 Ab5 | A5^ - . . . . . .")
TAG = "F4 Ab4 A4 C5 Eb5 - F5^ . | . . . . . . . . | F4 Ab4 A4 C5 Eb5 - F5^ . | . . . . . . . ."

# the bass: one bar for each chord, on the eighth-note grid; ',' is a dead note
BASS = {
    'F7a': "F2! . . F2 . Ab2 A2 . ", 'F7b': "C3! . C3, D3 . F3 D3 C3",
    'Bb7a': "Bb1! . . Bb1 . Db2 D2 . ", 'Bb7b': "F2! . F2, G2 . Bb2 G2 F2",
    'C7': "C2! . . C2 . E2 G2 Bb2", 'Bb7': "Bb1! . . Bb1 . D2 F2 Ab2", 'F7t': "F2! . . . C2! . C2! .",
    'Ab7a': "Ab1! . . Ab1 . B1 C2 . ", 'Ab7b': "Eb2! . Eb2, F2 . Ab2 F2 Eb2", 'Db9': "Db2! . . Db2 . F2 Ab2 B2", 'stop': "C2^ . . . . . . . ",
}
BLUES_BASS = ['F7a', 'F7b', 'F7a', 'F7b', 'Bb7a', 'Bb7b', 'F7a', 'F7b', 'C7', 'Bb7', 'F7a', 'F7t']
MIDDLE_BASS = ['Ab7a', 'Ab7b', 'Bb7a', 'Bb7b', 'Ab7a', 'Ab7b', 'Db9', 'stop']

COMP_BOOG = [
    [(0, 0.8, 1.0), (3, 1.6, 0.9)],
    [(3, 0.8, 1.0), (5, 0.8, 0.85)],
    [(0, 0.8, 0.9), (3, 0.8, 1.0), (6, 0.8, 0.85)],
    [(1, 0.8, 0.9), (3, 1.6, 1.0)],
    [(3, 1.8, 1.0), (7, 0.8, 0.8)],
    [(0, 0.8, 1.0), (5, 1.8, 0.9)],
]


def build():
    S = Score(TITLE, TEMPO, seed=1979)
    S.set_tempo([(0, 127), (16, 128), (144, 129), (224, 130), (272, 130), (290, 128)])
    S.preroll = 0.30
    bar = S.bar
    ep = S.part('ep', 4, synth='tine', pan=-0.10, gain_db=7.0, send_db=-13, jitter_ms=6, lead_ms=-3, vel_jitter=3, legato=1.0, accent=False, width=0.9)
    ep.synth_args = dict(tremolo_hz=5.4, tremolo_depth=0.30, drive=1.9, bright_db=7.0)
    epl = S.part('ep_left', 4, synth='tine', pan=-0.10, gain_db=4.5, send_db=-13, jitter_ms=7, lead_ms=-3, vel_jitter=3, legato=1.0, accent=False, width=0.9)
    epl.synth_args = dict(seed=12, tremolo_hz=5.4, tremolo_depth=0.30, drive=1.9, bright_db=7.0)
    org = S.part('organ', 16, pan=0.30, gain_db=7.0, send_db=-10, jitter_ms=8, lead_ms=4, vel_jitter=2, legato=1.0, accent=False)
    gtr = S.part('guitar', 26, pan=0.42, gain_db=3.0, send_db=-12, jitter_ms=6, lead_ms=3, vel_jitter=4, legato=1.0, accent=False, width=0.3, fx=('amp', dict(drive=1.6, cut=4600)))
    bass = S.part('bass', 33, pan=0.0, gain_db=6.0, send_db=-24, jitter_ms=5, lead_ms=-2, vel_jitter=3, legato=1.0, accent=False, width=0.0, highcut=2600)
    kit = J.Kit(S, 'kit', 0, seed=3, skins=dict(pan=-0.05, gain_db=0.0, send_db=-12, jitter_ms=3), metal=dict(pan=-0.10, gain_db=10.0, send_db=-13, jitter_ms=3),
                trim=dict(hat=1.3, open=1.15, pedal=1.4, bell=1.25, ride=1.3))
    perc = J.Kit(S, 'congas', 0, seed=9, skins=dict(pan=-0.42, gain_db=7.5, send_db=-9, jitter_ms=5), metal=dict(pan=0.25, gain_db=6.0, send_db=-10, jitter_ms=5))
    rng = random.Random(128)
    tune = []; bl = []

    # ---------------- rhythm section
    def groove(b0, nbars, level=1.0, crash=True, fill=True, tamb=False, bell=False, open_hat=0.25, stop_last=False, until=4):
        for b in range(nbars):
            t = b0 + b * 4; even = b % 2 == 0; last = b == nbars - 1
            if last and stop_last:
                kit.hit(t, 'kick', 88 * level); kit.hit(t, 'crash', 100 * level); kit.hit(t, 'snare', 86 * level)
                # the break: a run round the drums into the next section
                for k, (x, w, v) in enumerate(((2, 'snare', 70), (2.5, 'snare', 54), (2.75, 'snare', 62), (3, 'snare', 90), (3.25, 'tom2', 76), (3.5, 'tom2', 84), (3.75, 'tom4', 88))):
                    kit.hit(t + x, w, (v + rng.gauss(0, 3)) * level)
                continue
            kicks = (0, 1.5, 2.5) if even else (0, 2, 2.5)
            filling = (last and fill) or until < 4            # until=2: only the first half of the bar (the stabs take the rest)
            for x in kicks:
                if filling and x >= 2: continue
                kit.hit(t + x, 'kick', ((96 if x == 0 else 84) + rng.gauss(0, 3)) * level)
            for x in (1, 3):
                if filling and x == 3: continue
                kit.hit(t + x, 'snare', (98 + rng.gauss(0, 3)) * level)
            for x in ((1.75, 3.75) if even else (0.75, 2.25, 3.75)):          # ghost strokes between the beats
                if filling and x >= 2: continue
                if rng.random() < 0.75: kit.hit(t + x, 'snare', (30 + rng.gauss(0, 4)) * level)
            for k in range(8):
                x = k * 0.5
                if filling and x >= 2: continue
                if bell:
                    if k % 2 == 0: kit.hit(t + x, 'bell', (90 + rng.gauss(0, 4)) * level)
                    elif rng.random() < 0.7: kit.hit(t + x, 'ride', (62 + rng.gauss(0, 4)) * level)
                    if k in (2, 6): kit.hit(t + x, 'pedal', 60 * level)
                else:
                    if k == 7 and rng.random() < open_hat: kit.hit(t + x, 'open', (72 + rng.gauss(0, 4)) * level)
                    else: kit.hit(t + x, 'hat', ((80 if k % 2 == 0 else 58) + rng.gauss(0, 5)) * level, dt=-2 if k % 2 else 0)
            if tamb:
                for x in (1, 3):
                    if x < until: perc.hit(t + x, 'tamb', (78 + rng.gauss(0, 4)) * level)
                for x in (0.5, 2.5, 3.5):
                    if rng.random() < 0.5: perc.hit(t + x, 'tamb', (44 + rng.gauss(0, 4)) * level)
            if b == 0 and crash: kit.hit(t, 'crash', 96 * level)
            if filling and until == 4:
                seq = [(2, 'snare', 88), (2.25, 'snare', 50), (2.5, 'snare', 78), (2.75, 'snare2', 58), (3, 'tom2', 88), (3.25, 'tom2', 66), (3.5, 'tom4', 90), (3.75, 'tom6', 94)]
                if rng.random() < 0.5: seq = [(2, 'snare', 90), (2.5, 'tom2', 84), (3, 'snare', 66), (3.25, 'snare', 74), (3.5, 'snare', 94), (3.75, 'kick', 88)]
                for x, w, v in seq: kit.hit(t + x, w, (v + rng.gauss(0, 3)) * level)

    def congas(b0, nbars, level=1.0):
        for b in range(nbars):
            t = b0 + b * 4
            pat = [(0, 'conga_mute', 42), (0.5, 'conga_mute', 38), (1, 'conga_mute', 92), (1.5, 'conga_mute', 40), (2, 'conga_mute', 44), (2.5, 'conga_mute', 40), (3, 'conga_hi', 84), (3.5, 'conga_hi', 78)]
            if b % 2 == 1: pat = pat[:6] + [(3, 'conga_lo', 86), (3.5, 'conga_lo', 76)]
            if b % 4 == 3: pat = pat[:5] + [(2.5, 'conga_hi', 74), (3, 'conga_lo', 86), (3.25, 'conga_hi', 60), (3.5, 'conga_lo', 80)]
            for x, w, v in pat: perc.hit(t + x, w, (v + rng.gauss(0, 4)) * level)

    def bassline(b0, names, level=1.0):
        for i, nm in enumerate(names):
            _, w = J.play(bass, b0 + i * 4, BASS[nm], vel=92 * level, swing=None, lean=0, shape=0.15, gate=0.85, short=0.8)
            bl.extend(w)

    def stabs(b0, level=1.0, who=('ep', 'gtr', 'org')):
        """Two stabs of C7 sharp nine on beats three and four."""
        for x in (2, 3):
            if 'ep' in who:
                for k, q in enumerate(('E3', 'Bb3', 'Eb4', 'G4')): epl.n(b0 + x, 0.4, q, (98 + 2 * k) * level, dt=4.0 * k)
            if 'gtr' in who:
                for k, q in enumerate(('E3', 'Bb3', 'Eb4')): gtr.n(b0 + x, 0.3, q, (100 + 2 * k) * level, dt=9.0 * k)
            if 'org' in who:
                for q in ('Bb3', 'E4', 'Eb5'): org.n(b0 + x, 0.4, q, 96 * level)
            kit.hit(b0 + x, 'snare', 95 * level); kit.hit(b0 + x, 'kick', 84 * level); kit.hit(b0 + x, 'crash' if x == 3 else 'open', (84 if x == 3 else 92) * level)

    def chank(b0, chart, nbars, level=1.0, seed=0, skip_last_half=()):
        """Guitar: short chords on two and four, now and then a muted stroke before them."""
        r2 = random.Random(f'chank{seed}'); prev = None
        for b in range(nbars):
            for x in (1, 3):
                if b in skip_last_half and x == 3: continue
                t = b0 + b * 4 + x
                v = J.voicing(chart.at(b * 4 + x), prev, 52, 60, n=3); prev = v
                for k, q in enumerate(v): gtr.n(t, 0.22, q, (84 + 3 * k + r2.gauss(0, 3)) * level, dt=8.0 * k)
                if r2.random() < 0.4:
                    for k, q in enumerate(v): gtr.n(t - 0.25, 0.07, q, (44 + r2.gauss(0, 3)) * level, dt=6.0 * k)      # the up-stroke scratch
                if r2.random() < 0.25:
                    for k, q in enumerate(v): gtr.n(t + 0.5, 0.12, q, (58 + r2.gauss(0, 3)) * level, dt=6.0 * (2 - k))  # a light answer on the 'and'

    def pad(b0, chart, nbars, level=1.0, swell=True):
        """Organ: the third, seventh and ninth held through each chord."""
        prev = None; b = 0
        spans = [s for s in chart.spans() if s[0] < nbars * 4]
        for a, n, c in spans:
            v = J.voicing(c, prev, 55, 63, n=3); prev = v
            org.n(b0 + a, n * 0.97, v, 70 * level)
        if swell: org.expr += [(b0, 70), (b0 + nbars * 2, 96), (b0 + nbars * 4 - 0.5, 104)]

    blues = J.Chart(BLUES); middle = J.Chart(MIDDLE)

    # ---------------- intro
    groove(bar(1), 2, level=0.92, crash=False, fill=False)
    congas(bar(1), 4, 0.95)
    groove(bar(3), 1, level=0.98, crash=True, fill=False); groove(bar(4), 1, level=0.98, crash=False, fill=False, until=2)
    bassline(bar(3), ['F7a', 'F7t'])
    chank(bar(3), J.Chart('F7 | F7'), 2, 0.95, seed='i', skip_last_half=(1,))
    stabs(bar(4), 0.95, who=('ep', 'gtr'))
    org.expr += [(0, 90)]

    # ---------------- the tune, twice
    for rep, b1 in ((0, 5), (1, 17)):
        b0 = bar(b1)
        _, w = J.play(ep, b0, TUNE, vel=96 + 3 * rep, swing=None, lean=2, shape=0.5, gate=0.9, short=0.8)
        if rep == 0: tune += w
        J.comp(epl, b0, blues, f'epc{rep}', patterns=COMP_BOOG, swing=None, vel=70, lo=50, hi=58, n=3, bars=11, density=0.85, roll_ms=5)
        if rep == 1:
            J.play(gtr, b0, TUNE, vel=92, swing=None, lean=2, shape=0.5, gate=0.85, short=0.7, transpose=-12)
            pad(b0, blues, 11, 0.9)
            org.expr += [(b0 + 44, 100)]
        else:
            chank(b0, blues, 11, 1.0, seed=rep)
        groove(b0, 11, level=1.0 + 0.04 * rep, tamb=rep == 1, fill=False)
        groove(b0 + 44, 1, level=1.0, crash=False, fill=False, until=2)
        congas(b0, 12, 1.0)
        bassline(b0, BLUES_BASS, 1.0)
        stabs(b0 + 44, 1.0 + 0.04 * rep)

    # ---------------- middle section (and again after the solo, with the guitar answering)
    for rep, b1 in ((0, 29), (1, 49)):
        b0 = bar(b1)
        J.play(org, b0, ORGAN_SONG, vel=104, swing=None, lean=0, shape=0.2, gate=0.99, short=0.95, last_short=False)
        J.play(org, b0, ORGAN_SONG, vel=72, swing=None, lean=0, shape=0.2, gate=0.99, short=0.95, last_short=False, transpose=-12)
        org.expr += [(b0 - 0.1, 104), (b0, 96), (b0 + 20, 104), (b0 + 26, 118), (b0 + 28.5, 122), (b0 + 30, 96), (b0 + 32, 100)]
        J.comp(epl, b0, middle, f'epm{rep}', patterns=COMP_BOOG, swing=None, vel=74, lo=50, hi=58, n=3, bars=7, density=1.0, roll_ms=5)
        J.comp(ep, b0, middle, f'epm{rep}h', patterns=[COMP_BOOG[1], COMP_BOOG[4], []], swing=None, vel=72, lo=62, hi=70, n=3, bars=7, density=0.7, roll_ms=5)
        if rep == 1: J.play(gtr, b0, GTR_ANSWER, vel=96, swing=None, lean=2, shape=0.5, gate=0.9, short=0.7)
        else: chank(b0, middle, 7, 1.0, seed='m')
        groove(b0, 8, level=1.06, bell=True, stop_last=True, tamb=rep == 1)
        congas(b0, 7, 1.05)
        bassline(b0, MIDDLE_BASS, 1.04)
        for k, q in enumerate(('E3', 'Bb3', 'Eb4', 'G4')): epl.n(b0 + 28, 0.5, q, 104, dt=4.0 * k)
        for k, q in enumerate(('E3', 'Bb3', 'Eb4')): gtr.n(b0 + 28, 0.4, q, 104, dt=9.0 * k)

    # ---------------- electric piano solo
    b0 = bar(37)
    J.play(ep, b0, EP_SOLO, vel=98, swing=None, lean=3, shape=0.7, gate=0.9, short=0.75, lay=0.01)
    J.comp(epl, b0, blues, 'eps', patterns=COMP_BOOG, swing=None, vel=66, lo=50, hi=58, n=3, bars=11, density=0.75, roll_ms=5)
    chank(b0, blues, 11, 0.95, seed='s')
    pad(b0 + 16, J.Chart('Bb7 | Bb7 | F7 | F7 | C7 | Bb7 | F7'), 7, 0.8, swell=False)
    org.expr += [(b0 + 16, 78), (b0 + 44, 100)]
    groove(b0, 11, level=1.0, fill=False); groove(b0 + 44, 1, level=1.0, crash=False, fill=False, until=2)
    congas(b0, 12, 1.0)
    bassline(b0, BLUES_BASS, 1.0)
    stabs(b0 + 44, 1.04)

    # ---------------- the tune, everybody
    b0 = bar(57)
    J.play(ep, b0, TUNE, vel=102, swing=None, lean=2, shape=0.5, gate=0.9, short=0.8)
    J.play(ep, b0, TUNE, vel=90, swing=None, lean=2, shape=0.5, gate=0.9, short=0.8, transpose=12)
    J.play(gtr, b0, TUNE, vel=96, swing=None, lean=2, shape=0.5, gate=0.85, short=0.7, transpose=-12)
    J.comp(epl, b0, blues, 'epo', patterns=COMP_BOOG, swing=None, vel=74, lo=50, hi=58, n=3, bars=11, density=0.9, roll_ms=5)
    pad(b0, blues, 11, 1.0)
    groove(b0, 11, level=1.1, tamb=True, fill=False); groove(b0 + 44, 1, level=1.1, crash=False, fill=False, until=2)
    congas(b0, 12, 1.08)
    bassline(b0, BLUES_BASS, 1.05)
    stabs(b0 + 44, 1.1)
    # ---------------- tag: the run up and the two stabs, twice more, then the last chord
    b0 = bar(69)
    J.play(ep, b0, TAG, vel=104, swing=None, lean=2, gate=0.9, short=0.8)
    J.play(gtr, b0, TAG, vel=98, swing=None, lean=2, gate=0.85, short=0.7, transpose=-12)
    for k in (0, 2):
        groove(b0 + k * 4, 1, level=1.12, tamb=True, crash=k == 0, fill=False); groove(b0 + k * 4 + 4, 1, level=1.12, tamb=True, crash=False, fill=False, until=2)
        bassline(b0 + k * 4, ['F7a', 'F7t'], 1.08)
        stabs(b0 + k * 4 + 4, 1.12)
    congas(b0, 4, 1.1)
    pad(b0, J.Chart('F7 | F7 | F7 | F7'), 4, 1.0, swell=False)
    e = bar(73)
    # last chord: F9 with the sharp nine on top, everybody, the organ's speaker spinning up
    for k, q in enumerate(('A3', 'Eb4', 'G4', 'C5')): epl.n(e, 6.0, q, 104, dt=6.0 * k)
    for k, q in enumerate(('F4', 'A4', 'Eb5', 'Ab5')): ep.n(e, 6.0, q, 106, dt=24.0 + 8.0 * k)
    for k, q in enumerate(('F3', 'A3', 'Eb4', 'G4')): gtr.n(e, 5.0, q, 104, dt=14.0 * k)
    for q in ('F3', 'Eb4', 'A4', 'C5', 'F5'): org.n(e, 6.5, q, 100)
    org.expr += [(e - 0.2, 100), (e, 104), (e + 3, 122), (e + 6.5, 70)]
    J.play(bass, e, "F1^:8 |", vel=104, swing=None, gate=1.0); bass.n(e + 4, 2.5, 'F1', 60)
    kit.hit(e, 'kick', 108); kit.hit(e, 'crash', 112); kit.hit(e, 'crash2', 100, dt=10); kit.hit(e, 'snare', 100)
    perc.hit(e, 'conga_lo', 96); perc.hit(e, 'tamb', 90)
    for k in range(10): perc.hit(e + 0.25 * k + 0.25, 'tamb', 70 - 5 * k)          # the tambourine shakes out
    lesl = [(S.seconds(bar(29)), 'fast'), (S.seconds(bar(37)), 'slow'), (S.seconds(bar(49)), 'fast'), (S.seconds(bar(57)), 'slow'), (S.seconds(bar(67)), 'fast')]
    org.fx = ('leslie', dict(switch=lesl, drive=2.2))

    end = bar(75)
    build.tune = tune; build.bass = bl
    return S, end, dict(loop_beats=None, tail_s=4.0, hall=dict(rt60=0.6, wet_db=-2.0, predelay_ms=7, bright=0.5, seed=5),
                        shelves=[(-110, 1.5), (4500, 2.0)])


def voices():
    build()
    chords = []
    for first, text in ((5, BLUES), (17, BLUES)):
        for a, n, pcs in J.Chart(text).pcs(): chords.append(((first - 1) * 4 + a, n, pcs))
    return dict(lines=dict(tune=sorted(build.tune), bass=sorted(build.bass)), loop_beats=None, tune='tune', chords=chords)
