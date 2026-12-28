"""Westbound, Day Three. Driving, mid-tempo road music in A: two rhythm guitars on a three-three-two riff, bass,
drums, tonewheel organ, and a lead guitar that carries the tune. An original composition; it quotes nothing.

Form (126 beats a minute, 65 bars):
   1- 8  the riff: one guitar alone, then the other, then the band
   9-16  the tune (lead guitar) over A | A | G | D | A | A | G D | A
  17-24  the tune again, a little higher at its turn, organ under it
  25-32  the chorus: open chords D | A | G | A | D | A | G | E, the tune in the riff's own three-three-two rhythm
  33-36  the riff
  37-44  the middle: half time in F sharp minor, guitars picking, the organ takes the tune; the last two bars build
  45-52  the tune with a second lead guitar in harmony above it
  53-60  the chorus
  61-65  the riff, slowing in its last bar to one held chord
"""
import sys; sys.dont_write_bytecode = True
import guitar as G, rock as R
from shapes import SH, chug, strum_bar, fill
from bass import ElectricBass
from kit import RockKit
from organ import Organ

ID = 'rock-westbound'; TITLE = 'Westbound, Day Three'; KEY = 'A major (Mixolydian: the flat seventh chord, G, in place of the leading note)'; TEMPO = 126; KIND = 'cue'
BARS = 65

# ---------------------------------------------------------------- the tune (beats inside the bar, pitch, length, options)
BEND1 = dict(bend=(1, 0.3)); BEND2 = dict(bend=(2, 0.35)); V = dict(vib=True); T = dict(tie=True)
TUNE = [   # eight bars; each bar a list of (pitch or None, beats, options)
    [('A4', 1.5, BEND1), ('B4', 0.5), ('C#5', 1.0, T), ('B4', 0.5), ('A4', 0.5, T)],
    [('E4', 2.5, V), (None, 0.5), ('E4', 0.5), ('F#4', 0.5)],
    [('G4', 1.5), ('A4', 0.5), ('B4', 1.0, T), ('A4', 0.5), ('G4', 0.5, T)],
    [('F#4', 2.5, V), (None, 0.5), ('E4', 0.5), ('F#4', 0.5)],
    [('A4', 1.5, BEND1), ('B4', 0.5), ('C#5', 1.0, T), ('E5', 1.0, BEND2)],
    [('E5', 1.5, V), ('F#5', 0.5), ('E5', 1.0, T), ('C#5', 1.0)],
    [('B4', 1.5), ('A4', 0.5, T), ('F#4', 1.0), ('E4', 0.5), ('F#4', 0.5, T)],
    [('A4', 3.0, dict(vib=True, bend=(2, 0.25))), (None, 1.0)],
]
TUNE2_BAR6 = [('E5', 1.0), ('F#5', 0.5), ('A5', 1.5, dict(vib=True, bend=(2, 0.3))), ('F#5', 0.5), ('E5', 0.5, T)]
TUNE2_BAR8 = [('A4', 2.5, dict(vib=True, bend=(2, 0.25))), ('A4', 0.5), ('C#5', 0.5, T), ('E5', 0.5)]
HARMONY = [   # the second lead, above the tune
    [('C#5', 1.5, BEND1), ('D5', 0.5), ('E5', 1.0, T), ('D5', 0.5), ('C#5', 0.5, T)],
    [('C#5', 2.5, V), (None, 0.5), ('G4', 0.5), ('A4', 0.5)],
    [('B4', 1.5), ('D5', 0.5), ('D5', 1.0), ('D5', 0.5), ('B4', 0.5, T)],
    [('A4', 2.5, V), (None, 0.5), ('G4', 0.5), ('A4', 0.5)],
    [('C#5', 1.5, BEND1), ('D5', 0.5), ('E5', 1.0, T), ('A5', 1.0, BEND2)],
    [('A5', 1.5, V), ('A5', 0.5), ('G5', 1.0, T), ('E5', 1.0)],
    [('D5', 2.0), ('A4', 1.0), ('G4', 0.5), ('A4', 0.5, T)],
    [('C#5', 3.0, dict(vib=True, bend=(1, 0.25))), (None, 1.0)],
]
CHORUS = [
    [('F#5', 1.5), ('E5', 1.5), ('D5', 1.0)],
    [('E5', 2.5, V), (None, 0.5), ('C#5', 0.5), ('D5', 0.5)],
    [('D5', 1.5), ('B4', 1.5), ('G4', 1.0)],
    [('A4', 1.5), ('C#5', 1.5), ('E5', 1.0)],
    [('F#5', 1.5), ('E5', 1.5), ('D5', 1.0)],
    [('E5', 1.5), ('A5', 2.5, dict(vib=True, bend=(2, 0.4)))],
    [('G5', 1.5), ('D5', 1.5), ('B4', 1.0)],
    [('B4', 1.5, V), ('G#4', 1.5), ('B4', 1.0)],
]
CHORUS2_END = [('B4', 1.5, V), ('G#4', 1.0), ('B4', 0.5), ('E5', 1.0, BEND2)]
ORGAN_TUNE = [   # the middle, in F sharp minor
    [('C#5', 1.5), ('D5', 0.5), ('E5', 1.0), ('D5', 0.5), ('C#5', 0.5)],
    [('A4', 3.0), (None, 1.0)],
    [('F#5', 1.5), ('E5', 0.5), ('D5', 1.0), ('E5', 0.5), ('D5', 0.5)],
    [('A4', 3.0), (None, 0.5), ('B4', 0.5)],
    [('D5', 1.5), ('E5', 0.5), ('F#5', 1.0), ('A5', 1.0)],
    [('F#5', 2.0), ('E5', 1.0), ('D5', 1.0)],
    [('E5', 2.0), ('G#5', 2.0)],
    [('B5', 4.0)],
]
VERSE_CH = ['A', 'A', 'G', 'D', 'A', 'A', 'GD', 'A']
CHORUS_CH = ['D', 'A', 'G', 'A', 'D', 'A', 'G', 'E']
MIDDLE_CH = ['F#m', 'F#m', 'D', 'D', 'Bm', 'Bm', 'E', 'E']
P5 = {'A': 'A5', 'G': 'G5', 'D': 'D5', 'E': 'E5'}
ROOT = {'A': 33, 'G': 31, 'D': 38, 'E': 28, 'F#m': 30, 'Bm': 35}


def song():
    S = R.Song(TITLE, TEMPO, BARS, tail_s=3.5, tempo=[(0, TEMPO), (63 * 4, TEMPO), (64 * 4, 96.0)])
    B = S.B
    riff = R.Part(); gr2 = R.Part()          # the left guitar's part; the right guitar's where it differs
    gL = S.add(R.GuitarTrack('guitar-left', riff, G.Guitar(seed=11, pickup=0.075), dict(drive_db=17.0), G.cab_ir(1), pan=-0.78, level=-20.5, room_db=-15, seed=1, strum_ms=15))
    gR = S.add(R.GuitarTrack('guitar-right', gr2, G.Guitar(seed=12, pickup=0.10), dict(drive_db=15.0, pickup_hz=3400), G.cab_ir(2, peak_hz=3100, low_res=92), pan=0.78,
                             level=-20.5, room_db=-15, seed=2, strum_ms=19, wander_ms=6))
    lead = S.add(R.GuitarTrack('lead', None, G.Guitar(seed=13, pickup=0.17, ring=1.3), dict(drive_db=25.0, mid_db=4.0, presence_db=1.0, tight_db=-6.0),
                               G.cab_ir(3, top_hz=4400), pan=0.12, level=-17.5, plate_db=-13, slap_db=-17, room_db=-18, seed=3, position=8, jitter_ms=7, wander_ms=8))
    lead2 = S.add(R.GuitarTrack('lead-harmony', None, G.Guitar(seed=14, pickup=0.13, ring=1.3), dict(drive_db=24.0, mid_db=3.0, presence_db=2.0, tight_db=-6.0),
                                G.cab_ir(4, top_hz=4700, peak_hz=2900), pan=-0.30, level=-20.0, plate_db=-13, slap_db=-18, room_db=-18, seed=4, position=9, jitter_ms=7, wander_ms=8))
    bs = S.add(R.BassTrack('bass', ElectricBass(strings=0.45, pick=0.7, tone_hz=2900, drive=2.2), level=-22.5, seed=5, jitter_ms=4, wander_ms=4,
                           bands=[('hp', 45, 0.7), ('loshelf', 120, 0.7, -3.0), ('peak', 800, 0.9, 6.0), ('peak', 1700, 1.0, 4.0)]))
    dr = S.add(R.DrumTrack('drums', RockKit(seed=41), sends=dict(snare=-13, toms=-17), bus_gain=dict(cymbals=3.0), level=-17.5, room_db=-9, seed=6))
    org = S.add(R.KeysTrack('organ', Organ('888644020', drive=3.5), level=-25.0, plate_db=-16, seed=7, jitter_ms=6, width=1.0,
                            kwargs=dict(speed=lambda s: [(0, 0), (s.sec(B(25)), 1), (s.sec(B(33)), 0), (s.sec(B(43)), 1), (s.sec(B(45)), 0), (s.sec(B(53)), 1), (s.sec(B(61)), 0), (s.sec(B(64, 3)), 1)])))
    # the organ's turn with the tune (the middle) has its own fader and a brighter setting, so that it leads as the guitar does elsewhere
    orgl = S.add(R.KeysTrack('organ-tune', Organ('008846004', drive=3.0, percussion=3, seed=9), level=-19.0, plate_db=-12, seed=8, jitter_ms=7, width=1.0, pan=0.1,
                             kwargs=dict(speed=lambda s: [(0, 0), (s.sec(B(41)), 1)])))

    # ------------------------------------------------------------ rhythm guitars
    def riff_bar(part, bar, ch, second=False, last='D', vel=1.0):
        """Eighth notes: the chord on 1, on the and of 2, and on 4 (three, three, two); the heel of the hand on the strings between."""
        b = B(bar); a = SH[P5[ch]]
        for i in range(8):
            t = b + i / 2
            if i in (0, 3): part.strum(t, a, 0.92 * vel, dur=0.46, spread_ms=7)
            elif i == 6 and not second: part.strum(t, SH[P5[last]], 0.9 * vel, dur=0.95, spread_ms=8)
            elif second and i == 5: part.strum(t, SH[P5[last]], 0.9 * vel, dur=1.4, spread_ms=8)
            elif second and i in (6, 7): pass
            elif i == 7: chug(part, t, a, 0.78 * vel)
            else: chug(part, t, a, (0.9 if i % 2 == 0 else 0.82) * vel)

    def riff2(part, bar, vel=1.0):
        riff_bar(part, bar, 'A', False, 'D', vel); riff_bar(part, bar + 1, 'A', True, 'G', vel)

    for bar in (1, 3, 5, 7, 33, 35, 61, 63): riff2(riff, bar, 0.9 if bar == 1 else 1.0)
    for bar in (3, 5, 7, 33, 35, 61, 63): riff2(gr2, bar)

    def verse_guitars(bar0):
        for k, ch in enumerate(VERSE_CH):
            bar = bar0 + k; b = B(bar)
            if ch == 'GD':
                # two chords in the bar
                riff.strum(b, SH['G5'], 0.9, dur=0.46, spread_ms=7); chug(riff, b + 0.5, SH['G5'], 0.88); chug(riff, b + 1, SH['G5'], 0.82); riff.strum(b + 1.5, SH['G5'], 0.9, dur=0.46)
                riff.strum(b + 2, SH['D5'], 0.92, dur=0.46); chug(riff, b + 2.5, SH['D5'], 0.88); riff.strum(b + 3, SH['D5'], 0.9, dur=0.9)
                gr2.strum(b, SH['G'], 0.8, dur=1.9); gr2.strum(b + 2, SH['D'], 0.82, dur=1.9)
                continue
            nxt = VERSE_CH[(k + 1) % 8]; nxt = 'G' if nxt == 'GD' else nxt
            riff_bar(riff, bar, ch, False, ch)
            # the right guitar leaves the chugging to the left one: open chords on the three accents, left to ring
            sh = SH[{'A': 'A', 'G': 'G', 'D': 'D'}[ch]]
            gr2.strum(b, sh, 0.82, dur=1.4); gr2.strum(b + 1.5, sh, 0.74, dur=1.4, down=False, strings=(2, 5)); gr2.strum(b + 3, sh, 0.8, dur=0.95)

    for bar0 in (9, 17, 45): verse_guitars(bar0)

    def chorus_guitars(bar0):
        alt = {'D': 'D/hi', 'A': 'A/hi', 'G': 'G/hi', 'E': 'E/hi'}; full = {'D': 'D', 'A': 'A', 'G': 'G', 'E': 'E'}
        for k, ch in enumerate(CHORUS_CH):
            b = B(bar0 + k); pat = 'D..D..DU' if k % 2 == 0 else 'D.DU.UDU'
            strum_bar(riff, b, SH[full[ch]], pat, 0.8, accent=(0, 3, 6)); strum_bar(gr2, b, SH[alt[ch]], 'D..D..D.' if k % 2 == 0 else 'D.DU.UD.', 0.76, accent=(0, 3, 6))

    chorus_guitars(25); chorus_guitars(53)

    # the middle: the left guitar picks through the chord, lightly muted; the right lets one soft chord ring per bar
    ARP = {'F#m': [(0, 2), (2, 4), (3, 2), (4, 2), (3, 2), (2, 4), (3, 2), (4, 2)], 'D': [(2, 0), (3, 2), (4, 3), (5, 2), (4, 3), (3, 2), (4, 3), (3, 2)],
           'Bm': [(1, 2), (2, 4), (3, 4), (4, 3), (3, 4), (2, 4), (3, 4), (4, 3)], 'E': [(0, 0), (2, 2), (3, 1), (4, 0), (3, 1), (2, 2), (3, 1), (4, 0)]}
    for k, ch in enumerate(MIDDLE_CH):
        b = B(37 + k); grow = 0.42 + 0.06 * k
        if k < 7:
            for i, (s, f) in enumerate(ARP[ch]):
                riff.pick(b + i / 2, s, G.OPEN[s] + f, grow * (1.1 if i in (0, 3, 6) else 0.9), pm=0.45 if k < 6 else 0.2, up=(i % 2 == 1))
        else:
            for i in range(8): riff.strum(b + i / 2, SH['E5'], 0.7 + 0.035 * i, dur=0.46)      # the build into the tune's return
        if k < 6: gr2.strum(b, SH[ch], 0.4 + 0.035 * k, dur=3.8, spread_ms=45)
        else: strum_bar(gr2, b, SH['E'], 'D.D.D.D.' if k == 6 else 'DDDDDDDD', 0.7 + 0.12 * (k - 6), accent=(0, 2, 4, 6))

    # the ending: one chord, held
    for p in (riff, gr2): p.strum(B(65), SH['A'], 0.98, dur=3.7, spread_ms=38); p.strum(B(65) + 3.75, SH['A5'], 0.98, dur=0.35, spread_ms=6)

    # ------------------------------------------------------------ lead guitar
    def play(track, bar0, bars, vel):
        for k, items in enumerate(bars): track.part.line(B(bar0 + k), items, vel)
    lead.part.note(B(8, 4.5), 0.5, 'E4', 0.7, slide=(-2, 0.2))
    play(lead, 9, TUNE, 0.8)
    t2 = [list(x) for x in TUNE]; t2[5] = TUNE2_BAR6; t2[7] = TUNE2_BAR8
    play(lead, 17, t2, 0.84)
    play(lead, 25, CHORUS, 0.9)
    play(lead, 45, t2[:5] + [TUNE[5]] + t2[6:], 0.86); play(lead2, 45, HARMONY, 0.8)
    c2 = [list(x) for x in CHORUS]; c2[7] = CHORUS2_END
    play(lead, 53, c2, 0.94)
    lead.part.note(B(65), 3.7, 'A5', 0.92, bend=(2, 0.5), vib=(34, 5.4, 0.5))
    lead2.part.note(B(65), 3.7, 'E5', 0.85, bend=(2, 0.5), vib=(28, 5.1, 0.6))

    # ------------------------------------------------------------ bass
    def bass_riff(bar, ch='A', last='D', second=False, vel=0.85):
        b = B(bar); r = ROOT[ch]
        for i in range(8):
            p = r; v = vel * (1.0 if i in (0, 3) else 0.74)
            if (not second and i >= 6) or (second and i >= 5): p = ROOT[last]; v = vel * (0.98 if i in (5, 6) else 0.7)
            if second and i == 7: p = ROOT[last] + 1; v = vel * 0.8         # G sharp: the step back up to A
            bs.n(b + i / 2, 0.44, p, v)
    for bar in (5, 7, 33, 35, 61, 63): bass_riff(bar, 'A', 'D', False); bass_riff(bar + 1, 'A', 'G', True)
    bs.n(B(3), 3.5, 'A1', 0.7); bs.n(B(4), 2.0, 'A1', 0.7); bs.line(B(4, 3), [('E1', 0.5), ('F#1', 0.5), ('G1', 0.5), ('G#1', 0.5)], 0.82)

    def bass_verse(bar0, vel=0.84):
        for k, ch in enumerate(VERSE_CH):
            b = B(bar0 + k)
            if ch == 'GD':
                bs.line(b, [(31, 0.5), (31, 0.5, 0.7), (31, 0.5, 0.75), (31, 0.5), (38, 0.5), (38, 0.5, 0.7), (38, 0.5, 0.9), (37, 0.5, 0.8)], vel); continue
            r = ROOT[ch]; nxt = VERSE_CH[(k + 1) % 8]; nr = ROOT['G' if nxt == 'GD' else nxt]
            appr = nr - 1 if nr > r else nr + 2 if nr < r else r + 12            # the last eighth leans into the next bar
            seq = [r, r, r, r, r, r + 12 if k % 2 else r, r + 7 if k % 4 == 1 else r, appr if k % 2 else r]
            for i, p in enumerate(seq): bs.n(b + i / 2, 0.44, p, vel * (1.0 if i in (0, 3, 6) else 0.72))
    for bar0 in (9, 17, 45): bass_verse(bar0)

    def bass_chorus(bar0, vel=0.9):
        walk = {('D', 'A'): [38, 38, 42, 45], ('A', 'G'): [33, 33, 37, 32], ('G', 'A'): [31, 31, 35, 32], ('A', 'D'): [33, 33, 35, 37], ('G', 'E'): [31, 31, 30, 29], ('E', 'A'): [28, 28, 30, 32]}
        for k, ch in enumerate(CHORUS_CH):
            b = B(bar0 + k); r = ROOT[ch]; nxt = CHORUS_CH[k + 1] if k < 7 else 'A'
            w = walk.get((ch, nxt), [r, r, r + 7, r + 12])
            bs.n(b, 1.4, w[0], vel); bs.n(b + 1.5, 1.35, w[1], vel * 0.92); bs.n(b + 3, 0.46, w[2], vel * 0.9); bs.n(b + 3.5, 0.46, w[3], vel * 0.86)
    bass_chorus(25); bass_chorus(53)
    for k, ch in enumerate(MIDDLE_CH):
        b = B(37 + k); r = ROOT[ch] if ch != 'E' else 40
        if k < 6: bs.n(b, 2.4, r, 0.72); bs.n(b + 2.5, 0.5, r, 0.55); bs.n(b + 3, 0.9, r + (7 if k % 2 else 12) - (12 if r > 36 else 0), 0.62)
        else:
            for i in range(8): bs.n(b + i / 2, 0.45, 28, 0.6 + 0.04 * i + 0.1 * (k - 6))
    bs.n(B(65), 3.7, 'A1', 0.95); bs.n(B(65) + 3.75, 0.4, 'A1', 0.98)

    # ------------------------------------------------------------ drums
    VERSE = dict(kick='x.....x...x.....', snare='....X..g.g..X...', hat='x.o.x.o.x.o.x.o.')
    VERSE_B = dict(kick='x.....x...x...x.', snare='....X..g....X..g', hat='x.o.x.o.x.o.x...', open='..............o.')
    CH_A = dict(kick='x.....x...x.....', snare='....X.......X...', ride='x.o.x.o.x.o.x.o.', bell='x.......x.......')
    CH_B = dict(kick='x.....x.x.....x.', snare='....X.......X..g', ride='x.o.x.o.x.o.x.o.', bell='....x.......x...')
    dr.bar(S, 3, hat='x...x...x...x...'); dr.bar(S, 4, hat='x...x...x.......', kick='x.......x.......'); fill(dr, B(4, 3), 'toms', 0.8)
    def groove(bar0, n, kind, crash=True, fill_at=None):
        for k in range(n):
            bar = bar0 + k; pat = dict((VERSE if k % 2 == 0 else VERSE_B) if kind == 'v' else (CH_A if k % 2 == 0 else CH_B))
            if fill_at and bar in fill_at:
                kind_f = fill_at[bar]; cut = 8 if kind_f in ('toms', 'down', 'snare') else 12
                pat = {d: (row[:cut] + '.' * (16 - cut)) for d, row in pat.items()}
                fill(dr, B(bar) + cut / 4, kind_f, 0.9)
            dr.bar(S, bar, **pat)
            if k == 0 and crash: dr.hit(B(bar), 'crash', 0.9)
    groove(5, 4, 'v', fill_at={8: 'short'})
    groove(9, 8, 'v', fill_at={12: 'flam4', 16: 'short'}); groove(17, 8, 'v', fill_at={20: 'flam4', 24: 'toms'})
    groove(25, 8, 'c', fill_at={28: 'short', 32: 'toms'}); dr.hit(B(29), 'crash2', 0.85)
    groove(33, 4, 'v', fill_at={36: 'short'})
    for k in range(6):                                           # half time: the backbeat moves to beat 3, a stick across the rim
        dr.bar(S, 37 + k, kick='x.........x.....' if k % 2 == 0 else 'x.......o.x.....', stick='........x.......', hat='x...o...x...o...' if k < 4 else 'x.o.o.o.x.o.o.o.')
    dr.hit(B(37), 'crash2', 0.6)
    dr.bar(S, 43, kick='x...x...x...x...', snare='..o...o...o...o.', tom3='x...x...x...x...')
    dr.bar(S, 44, kick='x...x...x...x...', snare='o.o.o.x.x.x.xxxx', tom3='x...x...........'); dr.hit(B(44, 4.5), 'tom2', 0.9); dr.hit(B(44, 4.75), 'tom3', 0.95)
    groove(45, 8, 'v', fill_at={48: 'flam4', 52: 'toms'})
    groove(53, 8, 'c', fill_at={56: 'short', 60: 'down'}); dr.hit(B(57), 'crash2', 0.9)
    groove(61, 3, 'v')
    dr.bar(S, 64, kick='x.....x...x.....', snare='....X.....x.x.xx', hat='x.o.x.o.x.......', tom1='..........x.....', tom2='............x...', tom3='..............x.')
    for d, v in (('crash', 0.98), ('crash2', 0.9), ('kick', 0.98), ('tom3', 0.8)): dr.hit(B(65), d, v)
    for i, v in enumerate((0.35, 0.3, 0.3, 0.28, 0.3, 0.32, 0.36, 0.4, 0.5)): dr.hit(B(65) + 2.2 + i * 0.16, 'ride', v)      # the cymbal shimmers on
    dr.hit(B(65) + 3.75, 'kick', 0.8); dr.hit(B(65) + 3.75, 'crash', 0.7)

    # ------------------------------------------------------------ organ
    PAD = {'A': ['A3', 'C#4', 'E4'], 'G': ['G3', 'B3', 'D4'], 'D': ['F#3', 'A3', 'D4'], 'E': ['G#3', 'B3', 'E4'], 'F#m': ['F#3', 'A3', 'C#4'], 'Bm': ['F#3', 'B3', 'D4']}
    for k, ch in enumerate(VERSE_CH):
        for bar0 in (17, 45):
            b = B(bar0 + k)
            if ch == 'GD': org.n(b, 1.95, PAD['G'], 0.6); org.n(b + 2, 1.95, PAD['D'], 0.6)
            else: org.n(b, 3.95, PAD[ch], 0.6)
    for bar0 in (25, 53):
        for k, ch in enumerate(CHORUS_CH):
            b = B(bar0 + k); hi = [R.P(p) + 12 for p in PAD[ch][:2]]
            org.n(b, 1.45, PAD[ch] + hi, 0.8); org.n(b + 1.5, 1.45, PAD[ch] + hi, 0.7); org.n(b + 3, 0.95, PAD[ch] + hi, 0.75)
    for k, items in enumerate(ORGAN_TUNE):
        orgl.line(B(37 + k), [(p if p is None else [p, R.P(p) - 12], d) for p, d in items], 0.8, legato=0.96)
        if k < 6: org.n(B(37 + k), 3.9, PAD[MIDDLE_CH[k]][0], 0.5)
    org.n(B(65), 3.7, ['A2', 'A3', 'C#4', 'E4', 'A4'], 0.9); org.n(B(65) + 3.75, 0.35, ['A2', 'A3', 'C#4', 'E4', 'A4'], 0.9)
    return S


def build():
    S = song(); return S, S.beats, {}


def voices():
    """The tune and the bass as plain notes (from_beat, to_beat, midi), for the checkers."""
    out = []
    def put(bar0, bars):
        for k, items in enumerate(bars):
            t = (bar0 - 1 + k) * 4.0
            for it in items:
                if it[0] is not None: out.append((t, t + it[1], int(R.P(it[0]))))
                t += it[1]
    put(9, TUNE); put(25, CHORUS)
    return dict(tune='tune', lines=dict(tune=out), harmony=[])
