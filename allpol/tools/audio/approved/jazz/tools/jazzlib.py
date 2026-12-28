"""Writing helpers for a small jazz group, on top of score.py. Standard library only.

  parse()      a line of music as text, on a grid of eighth notes, with accents, ghosts, scoops, falls, grace notes
  play()       puts a parsed line on a Part: swing, how long each note is held, how loud (the shape of the line,
               the off-beat lean of a jazz line, accents)
  Chart        chord symbols by the bar -> the chord on every beat
  walk()       a walking bass line from the chart (root on the change, a chord or scale note, a leading note into
               the next chord), with the odd skipped note
  voicing()    left-hand voicings without the root, led by the nearest movement from the last one
  comp()       chords placed in a bar the way an accompanist places them (pushes, answers, gaps), slightly rolled
  Kit          a drum kit on three slightly differently tuned copies, so that no two neighbouring strokes on the
               same cymbal or drum are the same recording at the same pitch
  swing_time() ride cymbal, hi-hat on two and four, a feathered bass drum, snare and bass-drum comments, set-ups
Every random choice comes from a seed written in the score, so a score always gives the same performance.
"""
import random, re, math
from score import pitch, NOTE

# ------------------------------------------------------------------ time
def sw(b, r=0.62):
    """Swing: the middle of each beat moves from 0.5 to r of the way through it (0.667 is a full triplet)."""
    f = math.floor(b + 1e-9); x = b - f
    if x < 0: x = 0.0
    return f + (x / 0.5 * r if x <= 0.5 else r + (x - 0.5) / 0.5 * (1 - r))

# ------------------------------------------------------------------ a line as text
_TOK = re.compile(r"^([A-G][#b]*-?\d(?:\+[A-G][#b]*-?\d)*)([!^,'_~\\/]*)(?::([\d.]+))?$")

def parse(text, unit=0.5, bar_units=8):
    """-> [dict(b=offset in beats, d=beats, p=[midi] or None, m=modifiers, raw=inside a triplet)].
    '.' rest, '-' hold, 'C5:3' three units long, '(a b c)' three in the time of two units, '[a b]' any number in
    one unit, '<a b c>' three in four units, '|' bar line (checked). After a note: ! accent, ^ strong accent,
    , ghost, ' short, _ full length, ~ scooped from below, \\ falls away, / crushed grace note from below."""
    out = []; pos = 0.0; group = None
    for tok in text.replace('|', ' | ').replace('(', ' ( ').replace(')', ' ) ').replace('[', ' [ ').replace(']', ' ] ').replace('<', ' < ').replace('>', ' > ').split():
        if tok == '|':
            if abs(pos / bar_units - round(pos / bar_units)) > 1e-6: raise ValueError(f'bar line at unit {pos:g} in: {text[:60]}...')
            continue
        if tok in '([<': group = dict(kind=tok, items=[]); continue
        if tok in ')]>':
            span = {'(': 2.0, '[': 1.0, '<': 4.0}[group['kind']]; k = len(group['items']); step = span / k; lastn = None
            for i, it in enumerate(group['items']):
                if it == 'HOLD':
                    if lastn is not None: lastn['d'] += step * unit
                elif it is None: lastn = None
                else:
                    lastn = dict(b=(pos + i * step) * unit, d=step * unit, p=it[0], m=it[1], raw=group['kind'] != '['); out.append(lastn)
            pos += span; group = None; continue
        if tok == '-':
            if group is not None: group['items'].append('HOLD'); continue
            if out and abs(out[-1]['b'] + out[-1]['d'] - pos * unit) < 1e-6: out[-1]['d'] += unit
            pos += 1; continue
        if tok == '.':
            if group is not None: group['items'].append(None)
            else: pos += 1
            continue
        m = _TOK.match(tok)
        if not m: raise ValueError(f'cannot read {tok!r}')
        ps = [pitch(x) for x in m.group(1).split('+')]; mods = m.group(2) or ''
        if group is not None: group['items'].append((ps, mods)); continue
        d = float(m.group(3)) if m.group(3) else 1.0
        out.append(dict(b=pos * unit, d=d * unit, p=ps, m=mods, raw=False)); pos += d
    return out, pos * unit

def units(text, unit=0.5):
    return parse(text, unit)[1]

def play(part, start, text, vel=78, swing=0.62, unit=0.5, bar_units=8, lean=4, shape=0.5, gate=0.93, short=0.62, last_short=True,
         transpose=0, vel_scale=1.0, lay=0.0, ring=None, bends=True, rng=None, grace_ms=38, floor=8):
    """Put a line on a part. Returns (end_beat, [(from, to, midi)] straight-time notes for the checkers).
    lean: extra loudness on an off-beat eighth that leads to a note on the beat (how a jazz line is tongued or struck).
    shape: loudness per semitone above or below the middle of the line. ring: hold every note at least this many beats
    (vibraphone with the pedal down). lay: beats late (a soloist lying back)."""
    notes, length = parse(text, unit, bar_units)
    rng = rng or random.Random(f'{part.name}:{start}:{text[:20]}')
    ps = [n['p'][-1] for n in notes]
    mid = sorted(ps)[len(ps) // 2] if ps else 60
    written = []
    T = (lambda b: sw(b, swing)) if swing else (lambda b: b)
    for i, n in enumerate(notes):
        b0, b1 = n['b'], n['b'] + n['d']
        on = start + (b0 if n['raw'] else T(b0)) + lay
        end = start + (b1 if n['raw'] else T(b1)) + lay
        nxt = notes[i + 1]['b'] if i + 1 < len(notes) else None
        followed = nxt is not None and abs(nxt - b1) < 1e-6
        m = n['m']
        if "'" in m: dur = min(end - on, 0.30)
        elif '_' in m: dur = (end - on) * 0.99
        elif not followed and n['d'] <= unit * 1.01 and last_short: dur = (end - on) * short     # the last eighth of a phrase is clipped
        elif not followed: dur = (end - on) * 0.90
        else: dur = (end - on) * gate
        if ring: dur = max(dur, ring)
        v = vel + shape * max(-12, min(12, n['p'][-1] - mid))
        offbeat = abs((b0 / unit) % 2 - 1) < 1e-6 and not n['raw']
        if offbeat and followed and n['d'] <= unit * 1.01: v += lean
        if not offbeat and followed and n['d'] <= unit * 1.01 and lean: v -= lean * 0.5
        if '!' in m: v += 13
        if '^' in m: v += 22
        if ',' in m: v -= 24
        v = max(floor, min(126, v * vel_scale + rng.gauss(0, 1.5)))
        for k, p in enumerate(n['p']):
            part.n(on, dur, p + transpose, v - 3 * (len(n['p']) - 1 - k), dt=(k * 7.0 if len(n['p']) > 1 else 0.0))
        if '/' in m:
            part.n(on, 0.10, n['p'][-1] + transpose - 1, v - 14, dt=-grace_ms)
        if bends and '~' in m:
            sec = 0.16; part.glide(on - 0.02, on + sec, -70, 0, 8)
        if bends and '\\' in m:
            part.glide(on + dur * 0.45, on + dur, 0, -260, 10); part.bend(on + dur + 0.08, 0)
            part.expr += [(on + dur * 0.45, 118), (on + dur, 40), (on + dur + 0.08, 118)]
        written.append((start + b0, start + b1, n['p'][-1] + transpose))
    return start + length, written

# ------------------------------------------------------------------ harmony
QUAL = {   # chord tones, scale (for passing notes), two rootless voicings (semitones above the root)
    '6':    ((0, 4, 7, 9),   (0, 2, 4, 5, 7, 9, 11),   ((4, 7, 9, 14), (9, 14, 16, 19))),
    'maj7': ((0, 4, 7, 11),  (0, 2, 4, 5, 7, 9, 11),   ((4, 7, 11, 14), (11, 14, 16, 19))),
    '69':   ((0, 4, 7, 9),   (0, 2, 4, 5, 7, 9, 11),   ((4, 9, 14, 19), (9, 14, 16, 19))),
    '7':    ((0, 4, 7, 10),  (0, 2, 4, 5, 7, 9, 10),   ((10, 14, 16, 21), (4, 9, 10, 14))),
    '9':    ((0, 4, 7, 10),  (0, 2, 4, 5, 7, 9, 10),   ((10, 14, 16, 19), (4, 7, 10, 14))),
    '13':   ((0, 4, 7, 10),  (0, 2, 4, 5, 7, 9, 10),   ((10, 14, 16, 21), (4, 9, 10, 14))),
    '7b9':  ((0, 4, 7, 10),  (0, 1, 4, 5, 7, 8, 10),   ((10, 13, 16, 21), (4, 9, 10, 13))),
    '7#9':  ((0, 4, 7, 10),  (0, 1, 3, 4, 6, 8, 10),   ((10, 15, 16, 20), (4, 10, 15, 20))),
    '7#11': ((0, 4, 7, 10),  (0, 2, 4, 6, 7, 9, 10),   ((10, 14, 16, 18), (4, 6, 10, 14))),
    'm7':   ((0, 3, 7, 10),  (0, 2, 3, 5, 7, 9, 10),   ((3, 7, 10, 14), (10, 14, 15, 19))),
    'm9':   ((0, 3, 7, 10),  (0, 2, 3, 5, 7, 9, 10),   ((3, 7, 10, 14), (10, 14, 15, 19))),
    'm6':   ((0, 3, 7, 9),   (0, 2, 3, 5, 7, 9, 11),   ((3, 7, 9, 14), (9, 14, 15, 19))),
    'm7b5': ((0, 3, 6, 10),  (0, 1, 3, 5, 6, 8, 10),   ((3, 6, 10, 12), (10, 12, 15, 18))),
    'dim7': ((0, 3, 6, 9),   (0, 2, 3, 5, 6, 8, 9, 11), ((0, 3, 6, 9), (6, 9, 12, 15))),
    'sus':  ((0, 5, 7, 10),  (0, 2, 5, 7, 9, 10),      ((10, 14, 17, 21), (5, 10, 14, 19))),
}
_CH = re.compile(r'^([A-G][#b]?)(.*)$')

def chord(sym):
    m = _CH.match(sym); root = NOTE[m.group(1)[0]] + (1 if '#' in m.group(1) else -1 if 'b' in m.group(1) else 0)
    q = m.group(2) or '6'
    if q not in QUAL: raise ValueError(f'unknown chord {sym}')
    return root % 12, q

class Chart:
    """'F6 | Gm7 C7 | F6 / / C7 |' -> .beats: the (root, quality) on every beat; .syms: the symbol on every beat."""
    def __init__(self, text, bpb=4):
        self.beats = []; self.syms = []; self.bpb = bpb
        for bar in [b.strip() for b in text.replace('\n', ' ').split('|') if b.strip()]:
            t = bar.split()
            if len(t) == 1: seq = t * bpb
            elif len(t) == 2: seq = [t[0]] * (bpb // 2) + [t[1]] * (bpb - bpb // 2)
            elif len(t) == bpb:
                seq = []
                for x in t: seq.append(seq[-1] if x == '/' else x)
            else: raise ValueError(f'bar {bar!r}')
            for s in seq: self.syms.append(s); self.beats.append(chord(s))
        self.bars = len(self.beats) // bpb
    def at(self, beat):
        return self.beats[int(beat) % len(self.beats)]
    def sym(self, beat):
        return self.syms[int(beat) % len(self.syms)]
    def spans(self):
        """[(first_beat, beats, (root, quality))]: a new span at each change and at each bar line."""
        out = []
        for i, c in enumerate(self.beats):
            if out and out[-1][2] == c and i % self.bpb != 0: out[-1][1] += 1
            else: out.append([i, 1, c])
        return [tuple(x) for x in out]
    def pcs(self):
        return [(float(a), float(n), {(c[0] + x) % 12 for x in QUAL[c[1]][0]}) for a, n, c in self.spans()]

def _near(pc, ref, lo, hi, centre=None):
    """The note of pitch class pc nearest to ref inside lo..hi (pulled a little towards centre)."""
    c = [p for p in range(lo, hi + 1) if p % 12 == pc % 12]
    return min(c, key=lambda p: abs(p - ref) + (0.25 * abs(p - centre) if centre is not None else 0))

def walk(chart, seed, lo=29, hi=55, centre=41, first=None, next_root=None):
    """A walking line, one note a beat: [(beat, midi)]. The root sounds when the chord arrives; the last beat of each
    chord leads by a half step or a step into the next root; the notes between come from the chord and its scale."""
    rng = random.Random(seed); spans = chart.spans(); out = []
    cur = first if first is not None else _near(spans[0][2][0], centre, lo, hi)
    plan = spans[0][2][0]                       # the pitch class the coming chord will be entered on
    for i, (b0, n, (root, q)) in enumerate(spans):
        tones, scale, _ = QUAL[q]
        nroot = spans[i + 1][2][0] if i + 1 < len(spans) else (next_root if next_root is not None else spans[0][2][0])
        r = _near(plan, cur, lo, hi, centre)
        if i + 1 < len(spans) and spans[i + 1][2] == (root, q) and rng.random() < 0.4:   # the chord goes on over the bar line: enter the next bar on its fifth or third
            nroot = (root + rng.choice([7, tones[1]])) % 12
        plan = nroot
        line = [r]
        target = _near(nroot, r, lo, hi, centre)
        if n >= 2:
            if n >= 3:
                up = target > r or (target == r and rng.random() < 0.5)
                if r > centre + 9: up = False
                if r < lo + 4: up = True
                kind = rng.random()
                sc = sorted({(root + s) % 12 for s in scale}); ch = sorted({(root + s) % 12 for s in tones})
                def step(p, d, pool):
                    q2 = p + d
                    while q2 % 12 not in pool: q2 += d
                    return q2
                for k in range(n - 2):
                    p = line[-1]
                    if kind < 0.45: p2 = step(p, 1 if up else -1, sc)                 # by step along the scale
                    elif kind < 0.85: p2 = step(p, 1 if up else -1, ch)               # up or down the chord
                    else: p2 = step(p, -1 if up else 1, ch) if k == 0 else step(p, 1 if up else -1, sc)   # a turn back first
                    if p2 > hi or p2 < lo: p2 = step(p, -1 if up else 1, ch)
                    line.append(p2)
            # the leading note into the next root: half step from below or above, or a scale step; not the note just played
            target = _near(nroot, line[-1], lo, hi, centre)
            cands = [target - 1, target + 1, target + 2, target - 2, target + 7, target - 5]
            wts = [5, 5, 2, 2, 1.5, 1.5]
            ok = [(c, w / (1 + 0.35 * abs(c - line[-1]))) for c, w in zip(cands, wts) if lo <= c <= hi and c != line[-1] and abs(c - line[-1]) <= 9]
            if not ok: ok = [(target + 1, 1)]
            x = rng.random() * sum(w for _, w in ok); acc = 0
            for c, w in ok:
                acc += w
                if x <= acc: line.append(c); break
        for k, p in enumerate(line): out.append((b0 + k, p))
        cur = line[-1]
        # where the next root will be taken from
    return out

def play_walk(part, start, line, seed, swing=0.62, vel=92, skips=0.10, gate=0.9, two_feel=False):
    rng = random.Random(seed); written = []
    for i, (b, p) in enumerate(line):
        beat = b % 4
        v = vel + (4 if beat in (1, 3) else 0) + rng.gauss(0, 3.5)
        d = gate
        if two_feel:
            if beat in (1, 3): continue
            d = 1.7
        part.n(start + b, d, p, v)
        written.append((start + b, start + b + 1, p))
        nxt = line[i + 1][1] if i + 1 < len(line) else None
        if nxt is not None and not two_feel and rng.random() < skips:
            # a skipped note before the next beat: a soft dead note on the same string, or the open string
            g = rng.choice([p, nxt, min(nxt, p) - (min(nxt, p) - 28) % 5])
            part.n(start + b + swing, 0.28, max(28, g), v - 34)
    return written

def voicing(c, prev=None, lo=52, hi=69, n=4):
    """A rootless voicing for the chord, the form whose lowest note is in lo..hi and nearest to where the hand was."""
    root, q = c; best = None
    for form in QUAL[q][2]:
        for base in range(24, 72):
            if base % 12 != root: continue
            v = [base + x for x in form]
            if not (lo <= v[0] <= hi): continue
            cost = abs(v[0] - (prev[0] if prev else (lo + hi) / 2)) + (abs(v[-1] - prev[-1]) if prev else 0)
            if best is None or cost < best[0]: best = (cost, v)
    v = best[1]
    return v if n >= 4 else ([v[0], v[2], v[3]] if n == 3 else [v[0], v[2]])

# accompanist's rhythms for one bar of four, on the eighth-note grid: (unit, length in units, weight of the stroke)
COMP_SWING = [
    [(0, 1.2, 1.0), (3, 2.0, 0.9)],              # the Charleston
    [(3, 1.0, 1.0), (7, 2.5, 0.9)],              # and-of-two, then a push into the next bar
    [(1, 1.0, 0.9), (5, 1.6, 1.0)],
    [(7, 3.0, 1.0)],                             # only the push
    [(2, 1.0, 0.9), (5, 1.0, 1.0)],
    [(3, 0.9, 1.0), (5, 0.9, 0.9)],              # an answer: two short ones
    [(0, 3.0, 0.9)],
    [(4, 1.0, 0.9), (7, 2.0, 1.0)],
    [],                                          # leave the bar alone
    [(1, 1.0, 1.0), (3, 0.9, 0.85), (7, 2.0, 0.95)],
]

def comp(part, start, chart, seed, patterns=COMP_SWING, swing=0.62, vel=62, lo=52, hi=66, n=4, density=1.0, roll_ms=7.0, bars=None,
         skip_bars=(), top=None, stab=None, unit=0.5, vel_wave=6):
    """Chords for a run of bars. A stroke on the last eighth of a bar takes the NEXT bar's chord (a push).
    stab: {bar_index: pattern} forces a rhythm in that bar (for hits written with the tune)."""
    rng = random.Random(seed); prev = None; last = None; nb = bars if bars is not None else chart.bars; held_to = -1
    for bar in range(nb):
        if bar in skip_bars: continue
        if stab and bar in stab: pat = stab[bar]
        else:
            choices = [p for p in patterns if p is not last or len(patterns) < 3]
            pat = rng.choice(choices)
            if rng.random() > density: pat = []
        last = pat
        for (u, ln, w) in pat:
            b = bar * 4 + u * unit
            if b < held_to - 1e-6: continue
            cb = b + (0.5 if (u * unit) % 1 > 0.4 else 0)                  # a stroke on an off-beat belongs to the chord it leads to
            c = chart.at(min(cb, nb * 4 - 0.01) if bar < nb - 1 or u < 7 else cb)
            v = voicing(c, prev, lo, hi, n); prev = v
            on = bar * 4 + sw(u * unit, swing) if swing else b
            dur = ln * unit * 0.9
            held_to = b + ln * unit * 0.5
            vv = (vel + vel_wave * math.sin(bar * 0.9) + rng.gauss(0, 3)) * w
            order = list(range(len(v)))
            for k in order:
                part.n(start + on, dur, v[k], vv - 5 + 2.0 * k + rng.gauss(0, 2), dt=k * roll_ms + rng.uniform(-2, 2))
    return prev

# ------------------------------------------------------------------ drums
GM = dict(kick=36, kick2=35, rim=37, snare=38, snare2=40, clap=39, hat=42, pedal=44, open=46, ride=51, bell=53, ride2=59, crash=49, crash2=57,
          china=52, splash=55, tom1=50, tom2=48, tom3=47, tom4=45, tom5=43, tom6=41, tamb=54, cowbell=56, bongo_hi=60, bongo_lo=61,
          conga_mute=62, conga_hi=63, conga_lo=64, timb_hi=65, timb_lo=66, agogo_hi=67, agogo_lo=68, cabasa=69, maracas=70, claves=75,
          block_hi=76, block_lo=77, shaker=82, tri_mute=80, tri_open=81, guiro_s=73, guiro_l=74)
METAL = {'hat', 'pedal', 'open', 'ride', 'bell', 'ride2', 'crash', 'crash2', 'china', 'splash', 'tamb', 'cabasa', 'maracas', 'shaker',
         'tri_mute', 'tri_open', 'cowbell', 'agogo_hi', 'agogo_lo'}

class Kit:
    """One drummer, written once, sounding from 2 groups x 3 copies of the kit tuned a few cents apart. Strokes on one
    instrument take the copies in turn (with the odd repeat), so neighbouring strokes are never the same recording at
    the same pitch; loudness is written for every stroke."""
    def __init__(self, S, name, program, sf='musescore', seed=1, cents=(-13, 0, 11), skins=None, metal=None, trim=None):
        self.rng = random.Random(seed); self.parts = {}; self.turn = {}
        # trim: {instrument: factor on the written loudness}. Measured in audition/: at the same key velocity the bass
        # drum of these kits is 10 to 15 dB louder than the cymbals, and the hi-hat foot is very quiet.
        self.trim = dict(trim or {})
        skins = dict(dict(pan=0.0, gain_db=0.0, send_db=-12, jitter_ms=4, vel_jitter=3), **(skins or {}))
        metal = dict(dict(pan=0.0, gain_db=0.0, send_db=-12, jitter_ms=4, vel_jitter=3), **(metal or {}))
        for grp, kw in (('skins', skins), ('metal', metal)):
            for i, c in enumerate(cents):
                p = S.part(f'{name}_{grp}{i + 1}', program, sf=sf, channel=9, accent=False, legato=1.0, **kw)
                p.bend(0, c); self.parts[(grp, i)] = p
        self.k = len(cents)
    def hit(self, beat, what, vel=80, dt=0.0, dur=0.3):
        grp = 'metal' if what in METAL else 'skins'
        i = self.turn.get(what, self.rng.randrange(self.k)); i = (i + (1 if self.rng.random() < 0.85 else 2)) % self.k; self.turn[what] = i
        v = int(max(1, min(127, vel * self.trim.get(what, 1.0))))
        key = (what, round(float(beat), 2), round(dt)); seen = self.__dict__.setdefault('seen', {})
        if key in seen:
            # the same drum written twice for the same instant (time-keeping plus a punch): one stroke, the louder one
            part, j = seen[key]; n0 = part.notes[j]
            if v > n0[3]: part.notes[j] = (n0[0], n0[1], n0[2], v, n0[4])
            return
        part = self.parts[(grp, i)]; part.n(beat, dur, GM[what], v, dt=dt); seen[key] = (part, len(part.notes) - 1)
    def flam(self, beat, what, vel=90, gap_ms=28):
        self.hit(beat, what, vel * 0.55, dt=-gap_ms); self.hit(beat, what, vel)
    def drag(self, beat, what, vel=80, gap=0.085):
        """Two soft bounces before the stroke."""
        self.hit(beat - 2 * gap, what, vel * 0.42); self.hit(beat - gap, what, vel * 0.5); self.hit(beat, what, vel)

def swing_time(kit, start, bars, seed, swing=0.62, level=1.0, hits=(), fills=(), crash_at=(), ride='ride', comments=0.5, feather=True,
               hat=True, setups=()):
    """Time on the ride for `bars` bars of four from `start`.
    hits: beats (absolute) where the band punches: the snare and the bass drum catch them.
    fills: bar indices (0-based) whose last two beats are a fill into the next bar; crash_at: bar indices that open
    with a crash and bass drum. comments: how often the left hand and right foot speak between the beats."""
    rng = random.Random(seed); hits = sorted(hits)
    for bar in range(bars):
        b0 = start + bar * 4
        filling = bar in fills
        # the ride: ding, ding-a, ding, ding-a, with the skip note sometimes left out or moved
        r = rng.random()
        pat = [0, 1, 1.5, 2, 3, 3.5]
        if r < 0.14: pat = [0, 1, 1.5, 2, 3]
        elif r < 0.24: pat = [0, 1, 2, 2.5, 3, 3.5]
        elif r < 0.30: pat = [0, 0.5, 1, 1.5, 2, 3, 3.5]
        elif r < 0.36: pat = [0, 1, 2, 3]
        for x in pat:
            if filling and x >= 2: continue
            on = b0 + sw(x, swing)
            if x % 1 == 0: v = (78 if x in (1, 3) else 70) + rng.gauss(0, 4.5)
            else: v = 50 + rng.gauss(0, 5)
            kit.hit(on, ride, v * level, dt=rng.gauss(0, 3))
        if bar in crash_at:
            kit.hit(b0, 'crash' if rng.random() < 0.6 else 'crash2', 96 * level); kit.hit(b0, 'kick', 88 * level)
        if hat:
            for x in (1, 3):
                if filling and x == 3: continue
                kit.hit(b0 + x, 'pedal', (64 + rng.gauss(0, 4)) * level)
        if feather:
            for x in range(4):
                if bar in crash_at and x == 0: continue
                kit.hit(b0 + x, 'kick', (33 + rng.gauss(0, 3)) * level)
        # written punches
        caught = [h for h in hits if b0 - 1e-6 <= h < b0 + 4 - 1e-6]
        for h in caught:
            x = h - b0; on = b0 + sw(x, swing)
            kit.hit(on, 'snare' if rng.random() < 0.7 else 'snare2', (84 + rng.gauss(0, 4)) * level)
            if rng.random() < 0.6: kit.hit(on, 'kick', (80 + rng.gauss(0, 4)) * level)
        # comments between the beats
        if not caught and not filling:
            for x in (0.5, 1.5, 2.5, 3.5, 2, 1):
                p = comments * (0.20 if x % 1 else 0.05)
                if rng.random() < p:
                    on = b0 + sw(x, swing)
                    if rng.random() < 0.72: kit.hit(on, 'snare', (46 + rng.gauss(0, 8)) * level)
                    else: kit.hit(on, 'kick', (72 + rng.gauss(0, 6)) * level)
        if bar in setups:       # a three-stroke set-up on the snare into the next bar's push
            for x, v in ((2.5, 60), (3, 52), (3.5, 86)):
                kit.hit(b0 + sw(x, swing), 'snare', v * level)
        if filling:
            kind = rng.randrange(4)
            if kind == 0:      # triplets down the drums
                seq = ['snare', 'snare', 'tom2', 'tom2', 'tom4', 'tom6']
                for k, w in enumerate(seq): kit.hit(b0 + 2 + k / 3.0, w, (66 + 6 * k + rng.gauss(0, 4)) * level)
            elif kind == 1:    # eighths, snare with accents
                for k, (x, v) in enumerate(((2, 84), (2.5, 52), (3, 60), (3.5, 92))): kit.hit(b0 + sw(x, swing), 'snare' if k != 2 else 'tom2', v * level)
            elif kind == 2:    # a drag and two strokes
                kit.drag(b0 + 2, 'snare', 82 * level); kit.hit(b0 + sw(2.5, swing), 'tom2', 70 * level); kit.hit(b0 + 3, 'tom4', 78 * level); kit.hit(b0 + sw(3.5, swing), 'snare', 94 * level)
            else:              # bass drum and snare talking
                for x, w, v in ((2, 'kick', 84), (2 + 1 / 3.0, 'snare', 62), (2 + 2 / 3.0, 'snare', 70), (3, 'kick', 86), (3 + 1 / 3.0, 'snare', 68), (3 + 2 / 3.0, 'snare', 96)):
                    kit.hit(b0 + x, w, v * level)

def vibrato(part, b0, b1, score, depth=14, rate_hz=5.4, delay=0.35, seed=0):
    """Pitch-wheel vibrato that starts late and grows, a little uneven, between two beats."""
    rng = random.Random(seed); t0, t1 = score.seconds(b0), score.seconds(b1)
    if t1 - t0 < delay + 0.15: return
    n = int((t1 - t0) * 60); ph = rng.uniform(0, 6.28)
    for i in range(n + 1):
        t = (t1 - t0) * i / n
        g = 0 if t < delay else min(1.0, (t - delay) / 0.5)
        ph += 2 * math.pi * rate_hz * (1 + 0.06 * math.sin(t * 1.7)) * ((t1 - t0) / n)
        beat = b0 + (b1 - b0) * i / n
        part.bend(beat, depth * g * math.sin(ph))
    part.bend(b1 + 0.01, 0)
