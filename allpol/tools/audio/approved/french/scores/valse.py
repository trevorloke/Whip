"""Valse d'un soir de neige (Waltz for a Snowy Evening). An original chanson-style waltz.

Written here, tune first: a sixteen-bar tune in A minor (a falling call answered by a sighing dotted figure), played
twice, a brighter middle in C major whose bars lean two-against-three and which the guitar takes first, then the
first tune again, fuller, and a short close. Musette accordion on the tune, nylon-string guitar keeping the waltz,
plucked double bass. Nothing in it is taken from an existing tune.
"""
import os, sys, math, random
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'tools'))
import numpy as np
import band, reeds
from band import SR

ID = 'valse-soir-de-neige'
TITLE = "Valse d'un soir de neige"
KEY = 'A minor, with a middle section in C major'
BPM = 150.0
TEMPO = BPM; KIND = "piece"; MOTIF_NOTES = 5
META = dict(
    style='French chanson waltz (valse musette colour)',
    made_how='Written here as a tune and played by the computer: the accordion is built from scratch as sound, the guitar is a sampled nylon-string guitar strummed and picked note by note, and the bass is a sampled plucked double bass.',
    kind='written', tempo='150 beats a minute, in three (50 bars a minute)', key=KEY,
    line_up=['musette accordion', 'nylon-string guitar', 'plucked double bass'],
    where_in_game='Quieter scenes with a French colour: a riding office in the evening, a meeting in a Montreal café, the Quebec caucus, reading mail. Calm enough to sit under reading.',
)

# Unit = an eighth note (half a beat). Six to the bar.
A1 = '''"Am" e'4 c'2 | "Am" b3 a e2 | "Dm" f2 a2 d'2 | "Dm" e'3 d' a2 | "G7" d'4 b2 | "G7" a3 g d2 | "C" e2 g2 c'2 | "E7" b3 a ^g2 |
        "Am" e'4 c'2 | "Am" b3 a e2 | "Dm" f2 a2 d'2 | "Dm" f'4 e'd' | "Am/E" e'3 c' a2 | "E7" b3 a ^g2 | "Am" a6 | "Am" a2 z2 ^ga |'''
A2 = '''"Am" {^d'}e'4 c'2 | "Am" ~b3 a e2 | "Dm" f2 a2 d'2 | "Dm" ~e'3 d' a2 | "G7" {^c'}d'4 b2 | "G7" ~a3 g d2 | "C" e g c' e' d' c' | "E7" b3 a ^g2 |
        "Am" {^d'}e'4 c'2 | "Am" ~b3 a e2 | "Dm" f a d' f' e' d' | "Dm" f'4 e'd' | "Am/E" e'3 c' a2 | "E7" ~b3 a ^g2 | "Am" a6 | "Am" a2 z2 g2 |'''
B1 = '''"C" e'3 d'3 | "C" c'2 g2 e2 | "G7" d'3 c'3 | "G7" b2 g2 d2 | "Am" c'3 b3 | "D7" a2 ^f2 d2 | "G7" g4 a2 | "G7" b2 d'2 f'2 |'''
B2 = '''"C" e'3 d'3 | "C7" c'2 _b2 g2 | "F" a3 c'3 | "Dm" f'4 d'2 | "C" e'3 c'3 | "G7" d'2 b2 g2 | "C" c'6 | "E7" e2 ^g2 b2 |'''
A3 = '''"Am" {^d'}e'4 c'2 | "Am" ~b3 a e2 | "Dm" f2 a2 d'2 | "Dm" ~e'3 d' a2 | "G7" {^c'}d'4 b2 | "G7" ~a3 g d2 | "C" e g c' e' d' c' | "E7" b3 a ^g2 |
        "Am" {^d'}e'4 c'2 | "Am" ~b3 a e2 | "Dm" f a d' f' e' d' | "Dm" f'4 e'd' | "Am/E" e'3 c' a2 | "E7" ~b3 a ^g2 | "Am" a6 | "Am" a4 z2 |'''
CODA = '''"Dm" f2 a2 d'2 | "E7" e'3 d' b2 | "Am" a6 | "Am" a6 |'''
INTRO = '''"Am" z6 | "Am" z6 | "E7" z6 | "E7" z4 ^ga |'''

SECTIONS = [
    ('intro', INTRO, dict(box='lead', gtr='comp', bass='late', lh=False)),
    ('A1', A1, dict(box='lead', gtr='comp', bass=True, lh=False)),
    ('A2', A2, dict(box='lead', gtr='comp', bass='walk', lh=False)),
    ('B1', B1, dict(box=None, gtr='tune', bass=True, lh=True)),
    ('B2', B2, dict(box='lead', gtr='comp', bass='walk', lh=False)),
    ('A3', A3, dict(box='full', gtr='comp', bass='walk', lh=False)),
    ('coda', CODA, dict(box='full', gtr='end', bass='end', lh=False)),
]

# guitar shapes: (bass, other bass, [three or four notes on the top strings])
G = {'Am': (45, 40, [57, 60, 64]), 'Am/E': (40, 45, [57, 60, 64]), 'Dm': (50, 45, [57, 62, 65]), 'G7': (43, 50, [59, 62, 65]),
     'C': (48, 43, [55, 60, 64]), 'E7': (40, 47, [56, 62, 64]), 'F': (41, 48, [57, 60, 65]), 'D7': (50, 45, [57, 60, 66]),
     'C7': (48, 43, [58, 60, 64]), 'A7': (45, 40, [55, 61, 64])}
ROOT = {'Am': 9, 'Am/E': 4, 'Dm': 2, 'G7': 7, 'C': 0, 'E7': 4, 'F': 5, 'D7': 2, 'C7': 0, 'A7': 9}

def layout():
    out = []; t = 0.0
    for name, text, who in SECTIONS:
        notes, chords, end = band.parse(text, key='Am', unit=0.5, start=t)
        out.append(dict(name=name, at=t, end=end, notes=notes, chords=chords, who=who)); t = end
    return out, t

def chord_at(chords, b):
    cur = chords[0][1]
    for cb, cn in chords:
        if cb <= b + 1e-6: cur = cn
    return cur

def voices():
    secs, end = layout(); tune = []; bass = []
    for s in secs:
        tune += [(n['b'], n['b'] + n['d'], n['p']) for n in s['notes']]
        for i, (cb, cn) in enumerate(s['chords']):
            ce = s['chords'][i + 1][0] if i + 1 < len(s['chords']) else s['end']
            bass.append((cb, ce, 36 + ROOT[cn]))
    return dict(lines=dict(tune=tune, bass=bass), loop_beats=None, tune='tune', chords=[])

def build():
    class S: bpb = 3; bpm = BPM; title = TITLE; parts = []
    return S(), layout()[1], dict(loop_beats=None, tail_s=3.0)

def perform(work, quick=None):
    secs, end = layout(); rnd = random.Random(1979)
    # the time breathes: a little slower into the end of each sixteen bars, a held breath before the middle, a long close
    pts = [(0, BPM * 0.96), (9, BPM)]
    for s in secs:
        if s['name'] in ('A1', 'A2', 'B2', 'A3'):
            pts += [(s['end'] - 7.5, BPM), (s['end'] - 1.0, BPM * (0.90 if s['name'] != 'A3' else 0.84)), (s['end'] + 1.5, BPM * (1.0 if s['name'] != 'A3' else 0.9))]
    pts += [(end - 6, BPM * 0.8), (end - 3, BPM * 0.6), (end, BPM * 0.5)]
    clock = band.Clock(pts, preroll=0.35, wander=0.005, seed=8)
    lo, hi = quick if quick else (-1.0, end + 1); inq = lambda b: lo <= b < hi
    total = clock(end) + 4.5

    # ---- musette accordion, right hand
    box = []; turns = []; phrase_marks = []
    for s in secs:
        mode = s['who']['box']
        if not mode: continue
        ns = s['notes']
        for i, n in enumerate(ns):
            if not inq(n['b']): continue
            beat = (n['b'] - s['at']) % 3.0; bar = int((n['b'] - s['at']) // 3)
            lv = 0.74 + (0.1 if beat < 0.01 else 0.0) + 0.008 * (n['p'] - 80) + (0.06 if mode == 'full' else 0.0)
            lv *= rnd.uniform(0.95, 1.05)
            on = clock(n['b']) + rnd.gauss(0.006, 0.006)
            nxt = ns[i + 1] if i + 1 < len(ns) else None
            tied = nxt is not None and abs(nxt['b'] - (n['b'] + n['d'])) < 0.01
            # legato under the fingers, a small lift before a repeated note and at the end of a phrase
            length = n['d'] * (1.0 if tied else 0.9)
            if tied and nxt['p'] == n['p']: length = n['d'] - 0.12
            off = clock(n['b'] + length) + (0.012 if tied and nxt['p'] != n['p'] else 0.0)
            if s['name'] == 'coda' and n['b'] + n['d'] >= s['end'] - 0.01: off = clock(s['end']) + 1.6
            p = n['p'] - (12 if s['name'] in ('A1', 'intro') else 0)          # the first time through sits an octave down, close and warm
            if n['grace']:
                g = 0.06; box.append((on, on + g + 0.01, n['grace'][-1], lv * 0.8)); on += g
            if n['roll'] and n['d'] >= 1.4:            # a mordent: the note, the one above, the note
                up = p + (1 if (p + 1) % 12 in (0, 2, 4, 5, 7, 9, 11) else 2); m = 0.065
                box.append((on, on + m, p, lv)); box.append((on + m, on + 2 * m, up, lv * 0.85)); on += 2 * m
            box.append((on, off, p, min(1.0, lv)))
            if mode == 'full' and s['name'] == 'A3': box.append((on + 0.004, off, p - 12, min(1.0, lv * 0.8)))      # in octaves, the musette way
        # the bellows turn every two bars, in the breath of the tune
        for b in np.arange(s['at'], s['end'], 6.0):
            if inq(b) and b > s['at'] - 0.01: turns.append(clock(b) - 0.03)
    # ---- accordion left hand in the guitar's solo: bass button, chord button, chord button
    lh = []
    for s in secs:
        if not s['who']['lh']: continue
        for b in np.arange(s['at'], s['end'], 3.0):
            if not inq(b): continue
            name = chord_at(s['chords'], b); bass, alt, ch = G[name]
            lh.append((clock(b) + rnd.gauss(0, 0.005), clock(b + 0.8), bass, 0.6))
            for k in (1, 2):
                for p in ch: lh.append((clock(b + k) + rnd.gauss(0.004, 0.004), clock(b + k + 0.32), p, 0.42 if k == 1 else 0.36))
    press = reeds.bellows(total, turns, base=1.0, dip=0.55, dip_ms=45.0)
    # the phrase swells: each four bars rise to the third bar and fall away
    n = len(press); tt = np.arange(n) / SR; arch = np.ones(n)
    for s in secs:
        for b in np.arange(s['at'], s['end'], 12.0):
            i0, i1 = int(clock(b) * SR), min(n, int(clock(min(b + 12.0, s['end'])) * SR))
            if i1 > i0: arch[i0:i1] = 0.82 + 0.22 * np.sin(np.linspace(0, np.pi, i1 - i0)) ** 1.3
    press *= arch
    # the last chord: the bellows are let run out rather than stopped
    i0, i1 = int((clock(end) - 1.2) * SR), min(n, int((clock(end) + 1.7) * SR))
    press[i0:i1] *= np.linspace(1.0, 0.0, i1 - i0) ** 1.5 * 0.9 + 0.1; press[i1:] *= 0.1
    x_box = reeds.render(sorted(box), total, voice='musette', pressure=press, seed=13, release_ms=60.0, click_db=-33.0)
    x_lh = reeds.render(sorted(lh), total, voice='left', pressure=press, seed=14, release_ms=50.0, click_db=-36.0) if lh else np.zeros(n)

    # ---- guitar: bass string on one, the chord brushed on two and three; or the tune itself in the middle
    gtr = []
    def strum(t, notes, vel, length, spread=0.02, up=False):
        seq = list(reversed(notes)) if up else notes
        for k, p in enumerate(seq):
            gtr.append((t + spread * k / max(1, len(seq) - 1) * rnd.uniform(0.8, 1.2), t + length, p, vel + rnd.uniform(-4, 4) - (2 * k if not up else 0)))
    for s in secs:
        mode = s['who']['gtr']; nb = int(round((s['end'] - s['at']) / 3.0))
        for bar in range(nb):
            b0 = s['at'] + bar * 3.0
            if not inq(b0): continue
            name = chord_at(s['chords'], b0); bass, alt, ch = G[name]
            nxt = chord_at(s['chords'], b0 + 3.0) if b0 + 3.0 < s['end'] else name
            prev_same = bar > 0 and chord_at(s['chords'], b0 - 3.0) == name
            bn = alt if prev_same else bass
            beat = 60.0 / clock._bpm(b0)
            if mode == 'end':
                if bar < 2:
                    gtr.append((clock(b0), clock(b0 + 2.8), bn, 70)); strum(clock(b0 + 1) - 0.006, ch, 54, beat * 0.8); strum(clock(b0 + 2), ch, 48, beat * 0.8)
                elif bar == 2:                       # the last chord, rolled slowly from the bass up and left to ring
                    for k, p in enumerate([45, 52, 57, 60, 64, 69]): gtr.append((clock(b0) + 0.055 * k, clock(b0 + 6) + 2.5, p, 66 - 2 * k))
                continue
            if mode == 'tune':                      # the guitar sings the middle tune an octave down, over its own bass note
                gtr.append((clock(b0) + rnd.gauss(0, 0.004), clock(b0 + 2.9), bass, 62))
                continue
            vb = rnd.uniform(74, 84) - (6 if s['name'] == 'intro' else 0)
            gtr.append((clock(b0) + rnd.gauss(-0.002, 0.005), clock(b0 + (2.0 if nxt == name else 0.95)), bn, vb))
            t2 = clock(b0 + 1.0) - 0.008 + rnd.gauss(0, 0.005); t3 = clock(b0 + 2.0) + rnd.gauss(0.003, 0.005)
            strum(t2, ch, rnd.uniform(58, 66), beat * rnd.uniform(0.5, 0.62), spread=rnd.uniform(0.014, 0.024))
            strum(t3, ch, rnd.uniform(50, 58), beat * rnd.uniform(0.42, 0.55), spread=rnd.uniform(0.012, 0.02), up=rnd.random() < 0.18)
            # a bass walk into a new chord at the end of a phrase
            if nxt != name and s['who']['bass'] == 'walk' and bar % 4 == 3:
                target = G[nxt][0]; step = 1 if target > bn else -1
                scale = {9, 11, 0, 2, 4, 5, 7, 8}
                walk = [p for p in range(bn + step, target, step) if p % 12 in scale][-2:]
                for k, p in enumerate(walk): gtr.append((clock(b0 + 3 - (len(walk) - k)) + rnd.gauss(0, 0.004), clock(b0 + 3 - (len(walk) - k) + 0.9), p, vb - 8))
        if mode == 'tune':
            ns = s['notes']
            for i, n in enumerate(ns):
                if not inq(n['b']): continue
                beat = (n['b'] - s['at']) % 3.0
                nx = ns[i + 1]['b'] if i + 1 < len(ns) else s['end']
                gtr.append((clock(n['b']) + rnd.gauss(0.004, 0.006), clock(nx) + 0.04, n['p'] - 12, rnd.uniform(84, 94) + (5 if beat < 0.01 else 0)))
                if n['d'] >= 1.4 and rnd.random() < 0.7:     # a sixth or a third under the long notes, as a guitarist fills a tune out
                    ch = G[chord_at(s['chords'], n['b'])][2]; under = [p for p in ch if p < n['p'] - 12 - 2]
                    if under: gtr.append((clock(n['b']) - 0.012, clock(nx), under[-1], 66))
    x_gtr = band.nylon_stem(os.path.join(work, 'stems'), ID + '_guitar', gtr, total)

    # ---- plucked double bass
    bs = []
    for s in secs:
        mode = s['who']['bass']; nb = int(round((s['end'] - s['at']) / 3.0))
        for bar in range(nb):
            b0 = s['at'] + bar * 3.0
            if not inq(b0) or (mode == 'late' and bar < 2): continue
            name = chord_at(s['chords'], b0); root = ROOT[name]; p = 36 + root if 36 + root <= 43 else 24 + root
            nxt = chord_at(s['chords'], b0 + 3.0) if b0 + 3.0 < s['end'] else name
            if mode == 'end':
                if bar < 3: bs.append((clock(b0) + 0.01, clock(b0 + 2.7) + (2.5 if bar == 2 else 0), 33 if bar == 2 else p, 84))
                continue
            bs.append((clock(b0) + rnd.gauss(0.006, 0.006), clock(b0 + 2.3), p, rnd.uniform(84, 94)))
            if mode == 'walk' and bar % 2 == 1:
                q = p + 7 if p + 7 <= 45 else p - 5
                if nxt != name:
                    target = 36 + ROOT[nxt] if 36 + ROOT[nxt] <= 43 else 24 + ROOT[nxt]; q = target + (2 if target < p else -2) if abs(target - p) > 2 else q
                bs.append((clock(b0 + 2.0) + rnd.gauss(0.004, 0.006), clock(b0 + 2.9), q, rnd.uniform(70, 80)))
    x_bass = band.fluid_stem(os.path.join(work, 'stems'), ID + '_bass', band.SF['musescore'], bs, total, program=32, gain=0.7)

    # ---- the desk: a small café, the players close
    desk = band.Desk(total)
    desk.add('accordion', x_box, gain_db=-1.0, pan=-0.2, send_db=-8, lowcut=120, shelves=[(6000, -1.5)])
    desk.add('accordion left hand', x_lh, gain_db=-9.0, pan=-0.3, send_db=-9, lowcut=70, highcut=3500)
    desk.add('guitar', x_gtr, gain_db=5.0, pan=0.3, width=0.6, send_db=-10, lowcut=70, shelves=[(2200, 4.5)], bells=[(180, -2.0, 0.9)])
    desk.add('bass', x_bass, gain_db=-1.5, pan=0.0, width=0.3, send_db=-16, lowcut=45, highcut=2500)
    mix = desk.mix(room=band.room_ir(rt60=0.55, predelay_ms=8, bright=0.5, seed=21, early_span_ms=30), wet_db=-6.0, shelves=[(5000, 2.0)], glue=(-1.0, 1.8))
    if quick: a, b = int(max(0, clock(lo) - 0.3) * SR), int((clock(hi) + 1.5) * SR); mix = mix[a:b]; desk.stems = {k: v[a:b] for k, v in desk.stems.items()}
    info = dict(seconds_music=round(clock(end) - clock(0), 2), bars=end / 3, levels=desk.levels, wet_minus_dry_db=round(desk.wet_minus_dry, 1),
                notes=dict(accordion=len(box), left_hand=len(lh), guitar=len(gtr), bass=len(bs)), bellows_turns=len(turns),
                sections=[(s['name'], round(clock(s['at']), 2)) for s in secs])
    return mix, info, desk.stems
