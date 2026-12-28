"""Arena Lights. The hard one: a shuffle in E at a fast walk, a low riff played by both guitars and the bass together,
a cowbell in the chorus, stop-time hits, an organ break over drums and bass alone, and a big rock ending.
An original composition; it quotes nothing.

Everything swings: each beat is split in three and the players use the first and third parts (long-short).

Form (132 beats a minute, 52 bars):
   1- 4  the riff: one guitar, then the band
   5-12  the riff goes on under the lead guitar's tune (it answers the riff from the third beat of each bar)
  13-20  the chorus: A | A | E | E | B | A | E (the band stops, the guitar runs down alone) | B (three hits)
  21-24  the riff
  25-32  the break: guitars out, drums and bass and a growling organ; then the guitars climb back in over G, A, B
  33-40  the tune again, the organ shadowing it
  41-48  the chorus
  49-52  the riff once, a walk down in hits, and a last chord with the drums rolling under it
"""
import sys; sys.dont_write_bytecode = True
import guitar as G, rock as R
from shapes import SH
from bass import ElectricBass
from kit import RockKit
from organ import Organ

ID = 'rock-arena-lights'; TITLE = 'Arena Lights'; KEY = 'E (blues-rock: minor pentatonic riff under major chords)'; TEMPO = 132; KIND = 'cue'
BARS = 52
L, S_ = 2 / 3, 1 / 3                     # the long and the short part of a swung beat
V = dict(vib=True); T = dict(tie=True); B2 = dict(bend=(2, 0.3)); B1 = dict(bend=(1, 0.25))
TUNE = [
    [(None, 2.0), ('B4', 1.0, B2), ('A4', L), ('G4', S_, T)],
    [('E4', 2.0, V), (None, 1.0), ('B4', L), ('D5', S_)],
    [('E5', 1.0, B2), ('D5', L), ('B4', S_, T), ('A4', 1.0), ('G4', L), ('A4', S_, T)],
    [('B4', 2.0, V), (None, 2.0)],
    [(None, 2.0), ('B4', 1.0, B2), ('A4', L), ('G4', S_, T)],
    [('E4', 2.0, V), (None, 1.0), ('B4', L), ('D5', S_)],
    [('E5', 1.0, B2), ('G5', L), ('E5', S_, T), ('D5', L), ('E5', 1 + S_, dict(vib=True, bend=(2, 0.3)))],
    [('E5', 1.0), ('D5', L), ('B4', S_, T), ('A4', L), ('G4', S_, T), ('E4', 1.0)],
]
CHORUS = [
    [('A4', L), ('C#5', S_), ('E5', 1.0), ('F#5', L), ('E5', 1 + S_)],
    [('G5', 1.0, B1), ('E5', L), ('C#5', S_, T), ('A4', 2.0, V)],
    [('E4', L), ('G#4', S_), ('B4', 1.0), ('C#5', L), ('B4', 1 + S_)],
    [('D5', 1.0, B1), ('B4', L), ('G#4', S_, T), ('E4', 2.0, V)],
    [('F#5', 2.0, dict(vib=True, bend=(2, 0.35))), ('D#5', L), ('B4', S_), ('F#5', 1.0)],
    [('E5', 2.0, V), ('C#5', L), ('A4', S_), ('E5', 1.0)],
    [(None, 1.0), ('E5', L), ('D5', S_, T), ('B4', L), ('A4', S_, T), ('G4', L), ('E4', S_, T)],
    [('B4', 3.0, dict(vib=(40, 5.6, 0.3), bend=(2, 0.3))), (None, 1.0)],
]
ORGAN_BREAK = [
    [('E5', L), ('G5', S_), ('A5', 1.0), (None, 1.0), ('G5', L), ('E5', S_)],
    [('D5', L), ('E5', 1 + S_), (None, 2.0)],
    [('E5', L), ('G5', S_), ('A5', L), ('B5', 1 + S_), ('A5', L), ('G5', S_)],
    [('E5', 2.0), (None, 2.0)],
]
CH = ['A', 'A', 'E', 'E', 'B', 'A', 'E', 'B']
ROOT = {'E': 28, 'A': 33, 'B': 35, 'G': 31}
BOOGIE = [0, 4, 7, 9, 10, 9, 7, 4]       # root, third, fifth, sixth, flat seventh and back: the walking line of every shuffle


def song():
    S = R.Song(TITLE, TEMPO, BARS, tail_s=4.5)
    B = S.B
    S.plate = dict(decay=0.5, damping=0.4, predelay=0.02); S.room = dict(rt60=0.6)
    S.bus_comp = dict(thresh_db=-15.0, ratio=2.5, att=0.02, rel=0.2, knee=6.0)
    riff = R.Part(); right = R.Part()
    S.add(R.GuitarTrack('guitar-left', riff, G.Guitar(seed=31, pickup=0.07), dict(drive_db=22.0, mid_db=2.0, tight_db=-6.0), G.cab_ir(9), pan=-0.8, level=-21.0, room_db=-13, seed=1, strum_ms=12))
    S.add(R.GuitarTrack('guitar-right', right, G.Guitar(seed=32, pickup=0.09), dict(drive_db=20.0, pickup_hz=3300, mid_db=1.0, tight_db=-6.0), G.cab_ir(10, peak_hz=3000, low_res=92),
                        pan=0.8, level=-21.0, room_db=-13, seed=2, strum_ms=14, wander_ms=6))
    lead = S.add(R.GuitarTrack('lead', None, G.Guitar(seed=33, pickup=0.10, ring=1.3), dict(drive_db=28.0, mid_db=5.0, presence_db=2.0, tight_db=-7.0), G.cab_ir(11, top_hz=4600),
                               pan=0.1, level=-17.0, plate_db=-14, slap_db=-15, room_db=-15, seed=3, position=8, jitter_ms=8, wander_ms=8))
    bs = S.add(R.BassTrack('bass', ElectricBass(strings=0.4, pick=1.0, tone_hz=3200, drive=2.6), level=-20.5, seed=4, jitter_ms=4, wander_ms=4,
                           bands=[('hp', 45, 0.7), ('loshelf', 120, 0.7, -3.0), ('peak', 800, 0.9, 6.0), ('peak', 1700, 1.0, 4.0)]))
    dr = S.add(R.DrumTrack('drums', RockKit(seed=47, tight=1.1), sends=dict(snare=-11, toms=-15), bus_gain=dict(cymbals=2.5, kick=1.0), level=-16.5, room_db=-7, seed=5))
    org = S.add(R.KeysTrack('organ', Organ('888800008', drive=3.5, percussion=3, click=1.5), level=-22.5, plate_db=-15, seed=6, jitter_ms=7,
                            kwargs=dict(speed=lambda s: [(0, 1), (s.sec(B(13)), 0), (s.sec(B(25)), 1), (s.sec(B(33)), 0), (s.sec(B(41)), 1)])))
    # the break belongs to the organ: its own fader, as loud as the lead guitar
    orgl = S.add(R.KeysTrack('organ-break', Organ('888800008', drive=4.0, percussion=3, click=1.5, seed=12), level=-18.0, plate_db=-14, seed=10, jitter_ms=8, width=1.0, pan=-0.1,
                             kwargs=dict(speed=lambda s: [(0, 1), (s.sec(B(27)), 0), (s.sec(B(29)), 1)])))
    E_, A_ = 0, 1                         # strings

    # ------------------------------------------------------------ the riff (both guitars; the bass an octave under)
    def riff_bars(part, bar, vel=1.0, bass=False):
        """Two bars. Steps are thirds of a beat."""
        def chord(t, name, v, d): part.strum(t, SH[name], v * vel, dur=d, spread_ms=6)
        def mute(t, v=0.88): part.strum(t, SH['E5'], v * vel, dur=0.3, pm=1.0, strings=(0, 1), spread_ms=3)
        def one(t, s, fret, v, d=0.3, **kw): part.pick(t, s, G.OPEN[s] + fret, v * vel, dur=d, **kw)
        b = B(bar)
        chord(b, 'E5', 0.95, 0.6); mute(b + L); mute(b + 1, 0.9); one(b + 1 + L, E_, 3, 0.85)
        chord(b + 2, 'A5/E', 0.92, 0.6); mute(b + 2 + L); chord(b + 3, 'G5', 0.9, 0.6); mute(b + 3 + L, 0.8)
        b = B(bar + 1)
        chord(b, 'E5', 0.95, 0.6); mute(b + L); mute(b + 1, 0.9); one(b + 1 + L, E_, 3, 0.85)
        one(b + 2, A_, 0, 0.86, 0.6); one(b + 2 + L, A_, 1, 0.8, 0.3); chord(b + 3, 'B5', 0.95, 0.62); one(b + 3 + L, A_, 5, 0.8, 0.3)

    def bass_riff(bar, vel=0.9):
        seq1 = [(0, 28, L, 1.0), (L, 28, S_, .7), (1, 28, L, .8), (1 + L, 31, S_, .85), (2, 33, L, 1.0), (2 + L, 28, S_, .7), (3, 31, L, .95), (3 + L, 28, S_, .7)]
        seq2 = [(0, 28, L, 1.0), (L, 28, S_, .7), (1, 28, L, .8), (1 + L, 31, S_, .85), (2, 33, L, .95), (2 + L, 34, S_, .85), (3, 35, L, 1.0), (3 + L, 38, S_, .85)]
        for k, seq in enumerate((seq1, seq2)):
            for (t, p, d, v) in seq: bs.n(B(bar + k) + t, d * 0.9, p, vel * v)

    for bar in (1, 3, 5, 7, 9, 11, 21, 23, 33, 35, 37, 39, 49): riff_bars(riff, bar, 0.92 if bar == 1 else 1.0)
    for bar in (3, 5, 7, 9, 11, 21, 23, 33, 35, 37, 39, 49): riff_bars(right, bar); bass_riff(bar)
    for bar in (25, 27): bass_riff(bar, 0.95)

    # ------------------------------------------------------------ the chorus: boogie comping on the left, sevenths on the right
    def chorus(bar0):
        root_fret = {'A': (1, 0), 'E': (0, 0), 'B': (1, 2)}
        seven = {'A': 'A7', 'E': 'E7', 'B': 'B7'}
        for k, ch in enumerate(CH):
            b = B(bar0 + k); s, f = root_fret[ch]
            if k == 6:      # stop time: one hit and silence
                for p in (riff, right): p.strum(b, SH['E5'], 0.98, dur=0.5, spread_ms=6)
                bs.n(b, 0.5, 28, 0.98); continue
            if k == 7:      # three hits on B
                for t in (0, 1, 2):
                    for p in (riff, right): p.strum(b + t, SH['B5'], 0.96, dur=0.55, spread_ms=6)
                    bs.n(b + t, 0.55, 35, 0.96)
                continue
            for beat in range(4):
                up = 4 if beat % 2 else 2                                # fifth, fifth, sixth, sixth: the rocking shape
                for j, t in enumerate((0, L)):
                    v = 0.86 if j == 0 else 0.68
                    riff.pick(b + beat + t, s, G.OPEN[s] + f, v, dur=0.3 if j else 0.58, pm=0.35); riff.pick(b + beat + t + 0.004, s + 1, G.OPEN[s + 1] + f + up, v * 0.95, dur=0.3 if j else 0.58, pm=0.35)
            right.strum(b, SH[seven[ch]], 0.9, dur=1.5, spread_ms=14); right.strum(b + 1 + L, SH[seven[ch]], 0.8, dur=1.2, down=False, strings=(2, 5)); right.strum(b + 3, SH[seven[ch]], 0.84, dur=0.9, spread_ms=14)
            r = ROOT[ch]
            for i, st in enumerate(BOOGIE): bs.n(b + (i // 2) + (L if i % 2 else 0), (S_ if i % 2 else L) * 0.92, r + st, 0.88 if i % 2 == 0 else 0.7)
    chorus(13); chorus(41)

    # ------------------------------------------------------------ the break and the climb
    for k, name in enumerate(['G5', 'G5', 'A5/E', 'B5/E']):
        b = B(29 + k)
        for p in (riff, right):
            for beat in range(4):
                p.strum(b + beat, SH[name], 0.8 + 0.04 * k, dur=0.6, spread_ms=6)
                p.strum(b + beat + L, SH[name], 0.62 + 0.04 * k, dur=0.3, pm=0.8 if k < 3 else 0.0, spread_ms=4)
        r = {'G5': 31, 'A5/E': 33, 'B5/E': 35}[name]
        for beat in range(4): bs.n(b + beat, L * 0.9, r, 0.85 + 0.03 * k); bs.n(b + beat + L, S_ * 0.9, r, 0.68 + 0.03 * k)

    # ------------------------------------------------------------ the ending
    b = B(51)
    for t, name, root in ((0, 'E5', 28), (1, 'D5', 38), (2, 'B5', 35), (3, 'A5', 33)):
        for p in (riff, right): p.strum(b + t, SH[name], 0.97, dur=0.6, spread_ms=6)
        bs.n(b + t, 0.6, root, 0.96)
    b = B(52)
    for p in (riff, right):
        p.strum(b - S_, SH['G5'], 0.9, dur=0.3, spread_ms=5)
        p.strum(b, SH['E'], 1.0, dur=3.6, spread_ms=30); p.strum(b + 3.7, SH['E5'], 1.0, dur=0.5, spread_ms=5)
    bs.n(b - S_, 0.3, 31, 0.9); bs.n(b, 3.6, 28, 1.0); bs.n(b + 3.7, 0.5, 28, 1.0)

    # ------------------------------------------------------------ lead guitar
    def play(bar0, bars, vel):
        for k, items in enumerate(bars): lead.part.line(B(bar0 + k), items, vel)
    play(5, TUNE, 0.86); play(13, CHORUS, 0.9); play(33, TUNE, 0.9); play(41, CHORUS, 0.94)
    lead.part.line(B(50), [('E4', L), ('G4', S_), ('A4', L), ('B4', S_, T), ('D5', L), ('E5', S_), ('G5', 1.0, B2)], 0.9)
    lead.part.note(B(52), 3.6, 'E5', 0.95, bend=(2, 0.4), vib=(40, 5.8, 0.4))
    lead.part.note(B(52) + 3.7, 0.5, 'E5', 0.95)

    # ------------------------------------------------------------ organ
    PAD = {'A': ['G3', 'C#4', 'E4'], 'E': ['G#3', 'D4', 'E4'], 'B': ['A3', 'D#4', 'F#4']}
    for bar0 in (13, 41):
        for k, ch in enumerate(CH[:6]):
            b = B(bar0 + k); org.n(b, 0.5, PAD[ch], 0.8); org.n(b + 1 + L, 1.2, PAD[ch], 0.75); org.n(b + 3 + L, 0.3, PAD[ch], 0.7)
        org.n(B(bar0 + 6), 0.5, PAD['E'], 0.85)
        for t in (0, 1, 2): org.n(B(bar0 + 7) + t, 0.55, PAD['B'], 0.85)
    for rep in (0, 1):
        for k, items in enumerate(ORGAN_BREAK if rep == 0 else ORGAN_BREAK[:2]):
            orgl.line(B(25 + 4 * rep + k), [(p if p is None else [p, R.P(p) - 12], d) for p, d in items], 0.85, legato=0.9)
    org.n(B(31), 3.9, ['A3', 'C#4', 'E4', 'A4'], 0.8); org.n(B(32), 3.9, ['B3', 'D#4', 'F#4', 'B4'], 0.85)
    for k, items in enumerate(TUNE):         # shadowing the tune an octave down, only its long notes
        t = B(33 + k)
        for it in items:
            if it[0] is not None and it[1] >= 1.0: org.n(t, it[1] * 0.9, R.P(it[0]) - 12, 0.7)
            t += it[1]
    org.n(B(52), 3.6, ['E3', 'B3', 'E4', 'G#4', 'B4', 'D5'], 0.95); org.n(B(52) + 3.7, 0.5, ['E3', 'B3', 'E4', 'G#4'], 0.95)

    # ------------------------------------------------------------ drums (twelve steps to the bar)
    SH_A = dict(kick='x....xx.....', snare='...X.....X..', hat='x.ox.ox.ox.o')
    SH_B = dict(kick='x....xx....o', snare='...X.....X.g', hat='x.ox.ox.ox.o')
    CB_A = dict(kick='x....xx..x..', snare='...X.....X..', cowbell='x..x..x..x..', ride='x.ox.ox.ox.o')
    CB_B = dict(kick='x....xx..x.o', snare='...X.....X.g', cowbell='x..x..x..x..', ride='x.ox.ox.ox.o')
    dr.bar(S, 1, grid=12, hat='x..x..x..x..'); dr.bar(S, 2, grid=12, hat='x..x..x..x..', snare='.........xxx', tom3='......x.....', kick='x.....x.....')
    def groove(bar0, n, a, b_, crash=True, fills=()):
        for k in range(n):
            bar = bar0 + k; rows = dict(a if k % 2 == 0 else b_)
            if bar in fills:
                rows = {d: r[:6] + '......' for d, r in rows.items()}
                dr.bar(S, bar, grid=12, snare=rows.pop('snare')[:6] + 'xxx...', tom1='.........xx.', tom3='...........x', **rows)
            else: dr.bar(S, bar, grid=12, **rows)
            if crash and k == 0: dr.hit(B(bar), 'crash', 0.92)
    groove(3, 2, SH_A, SH_B); groove(5, 8, SH_A, SH_B, fills=(8, 12))
    groove(13, 6, CB_A, CB_B); dr.hit(B(17), 'crash2', 0.9)
    for d, v in (('kick', 0.98), ('crash', 0.95), ('snare', 0.9)): dr.hit(B(19), d, v)
    for t in (0, 1, 2):
        for d, v in (('kick', 0.97), ('snare', 0.95), ('crash2' if t % 2 else 'crash', 0.85)): dr.hit(B(20) + t, d, v)
    for i, d in enumerate(('snare', 'tom1', 'tom3')): dr.hit(B(20) + 3 + i / 3, d, 0.9)
    groove(21, 4, SH_A, SH_B, fills=(24,))
    for k in range(4):                    # the break: four on the floor, the cowbell, the snare cracking on two and four
        dr.bar(S, 25 + k, grid=12, kick='x..x..x..x..', snare='...X.....X..', cowbell='x.ox.ox.ox.o', pedal='...x.....x..')
    dr.hit(B(25), 'crash', 0.9)
    for k in range(4):
        dr.bar(S, 29 + k, grid=12, kick='x..x..x..x..', snare='...X.....X..' if k < 3 else 'x.xx.xx.xxxx', tom3='x.ox.ox.ox.o' if k < 3 else '............', tom2='............' if k < 3 else '.x..x..x....')
    groove(33, 8, SH_A, SH_B, fills=(36, 40))
    groove(41, 6, CB_A, CB_B); dr.hit(B(45), 'crash2', 0.9)
    for d, v in (('kick', 0.98), ('crash', 0.95), ('snare', 0.9)): dr.hit(B(47), d, v)
    for t in (0, 1, 2):
        for d, v in (('kick', 0.97), ('snare', 0.95), ('crash2' if t % 2 else 'crash', 0.85)): dr.hit(B(48) + t, d, v)
    for i, d in enumerate(('snare', 'tom1', 'tom3')): dr.hit(B(48) + 3 + i / 3, d, 0.9)
    groove(49, 2, SH_A, SH_B)
    for t in range(4):
        for d, v in (('kick', 0.97), ('snare', 0.93), ('crash' if t % 2 == 0 else 'crash2', 0.85)): dr.hit(B(51) + t, d, v)
    dr.hit(B(52) - S_, 'snare', 0.85)
    for d, v in (('kick', 1.0), ('crash', 1.0), ('crash2', 0.95)): dr.hit(B(52), d, v)
    n = 22                                 # the roll under the last chord: around the kit, swelling
    for i in range(n):
        t = B(52) + 0.5 + i * (3.0 / n); d = ('snare', 'snare', 'tom1', 'tom2', 'tom3', 'tom3')[(i // 2) % 6] if i > 5 else 'snare'
        dr.hit(t, d, 0.45 + 0.5 * i / n)
        if i % 4 == 0: dr.hit(t, 'crash' if i % 8 == 0 else 'crash2', 0.5 + 0.4 * i / n)
    for d, v in (('kick', 1.0), ('snare', 1.0), ('crash', 1.0), ('crash2', 1.0)): dr.hit(B(52) + 3.7, d, v)
    return S


def build():
    S = song(); return S, S.beats, {}


def voices():
    out = []
    def put(bar0, bars):
        for k, items in enumerate(bars):
            t = (bar0 - 1 + k) * 4.0
            for it in items:
                if it[0] is not None: out.append((t, t + it[1], int(R.P(it[0]))))
                t += it[1]
    put(5, TUNE); put(13, CHORUS)
    return dict(tune='tune', lines=dict(tune=out))
