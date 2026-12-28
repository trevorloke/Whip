"""A band session: parts written in beats, played by the instruments in this folder, mixed on a desk, printed to tape.

A score is a Python file with ID, TITLE, KEY, TEMPO, KIND, song() -> Song, and voices() (the tune and bass as plain
notes, for the checkers in ../tools). See ../scores/.

Players are not machines and are not written as machines here. Every track has its own slow wander around the beat
and its own small miss on every stroke; a strummed chord is one stroke, so its strings share the miss and then
follow one another across a few milliseconds, low to high on a downstroke and high to low on an upstroke; an
upstroke is lighter and catches mostly the upper strings. The two rhythm guitars read the same part but are two
players with two guitars, two amplifiers and two cabinets.
"""
import sys
import numpy as np
from scipy import signal
import core, studio, guitar as G
from core import SR, db, eq, pan as _pan

sys.dont_write_bytecode = True
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def P(p):
    if isinstance(p, (int, float, np.integer, np.floating)): return p
    k = NAMES[p[0]]; i = 1
    while p[i] in '#b': k += 1 if p[i] == '#' else -1; i += 1
    return k + 12 * (int(p[i:]) + 1)


class Track:
    kind = 'notes'
    def __init__(self, name, level=-22.0, pan=0.0, plate_db=-99.0, room_db=-99.0, bands=None, jitter_ms=5.0, wander_ms=5.0, lead_ms=0.0,
                 vel_jitter=0.06, seed=0, width=1.0, slap_db=-99.0):
        self.name = name; self.level = level; self.pan = pan; self.plate_db = plate_db; self.room_db = room_db; self.bands = bands
        self.jitter_ms = jitter_ms; self.wander_ms = wander_ms; self.lead_ms = lead_ms; self.vel_jitter = vel_jitter
        self.rng = np.random.default_rng(7000 + seed); self.width = width; self.slap_db = slap_db; self.ev = []; self._w = None

    def _time(self, song, beat, shared=None):
        """Seconds for a stroke written at `beat`: the tempo map, this player's wander, and one small miss."""
        if self._w is None:
            wb = np.arange(0, song.beats + 17, 2.0); wv = np.cumsum(self.rng.normal(0, 1, len(wb))); wv = wv - np.linspace(wv[0], wv[-1], len(wv))
            self._w = (wb, wv / (np.std(wv) + 1e-9) * self.wander_ms / 1000.0)
        miss = self.rng.normal(0, self.jitter_ms / 1000.0) if shared is None else shared
        return song.lead_in + song.sec(beat) + float(np.interp(beat, *self._w)) + miss - self.lead_ms / 1000.0

    def _vel(self, v): return float(np.clip(v * (1 + self.rng.normal(0, self.vel_jitter)), 0.03, 1.0))


class Part:
    """What is written for a guitar: strokes in beats. Two tracks can read one part."""
    def __init__(self): self.ev = []

    def pick(self, beat, string, pitch, vel=0.7, dur=None, **kw):
        self.ev.append(dict(kind='pick', b=float(beat), s=string, p=P(pitch), v=vel, d=dur, **kw)); return self

    def strum(self, beat, shape, vel=0.7, dur=None, down=True, pm=0.0, strings=None, spread_ms=None, **kw):
        """shape: six frets, low string first, None for a string not played. strings: (lowest, highest) to catch."""
        self.ev.append(dict(kind='strum', b=float(beat), shape=list(shape), v=vel, d=dur, down=down, pm=pm, strings=strings, spread=spread_ms, **kw)); return self

    def note(self, beat, dur, pitch, vel=0.7, string=None, bend=None, slide=None, tie=False, vib=None, pm=0.0, ring=False, **kw):
        """A melody note. bend: (semitones below to start, beats to arrive) or (from, beats, 'release') to go up and come back;
        slide: (semitones away to start from, beats); tie: no pick (hammer-on, pull-off or slide from the last note);
        vib: True for a player's vibrato on a long note, or (cents, hertz, delay seconds)."""
        self.ev.append(dict(kind='note', b=float(beat), d=float(dur), p=P(pitch), v=vel, s=string, bend=bend, slide=slide, tie=tie, vib=vib, pm=pm, ring=ring, **kw)); return self

    def line(self, beat, items, vel=0.7, **kw):
        """items: (pitch or None, beats[, dict of options])"""
        t = beat
        for it in items:
            if it[0] is not None:
                o = dict(kw); o.update(it[2] if len(it) > 2 else {}); v = o.pop('v', 1.0)
                self.note(t, it[1], it[0], vel * v, **o)
            t += it[1]
        return t


class GuitarTrack(Track):
    def __init__(self, name, part=None, guitar=None, amp=None, cab=None, clean=False, strum_ms=16.0, position=7, twelve=False, **kw):
        super().__init__(name, **kw)
        self.part = part or Part(); self.guitar = guitar or G.Guitar(seed=1); self.amp = amp or {}; self.cab = cab; self.clean = clean
        # a twelve-string: every string has a partner beside it, an octave up on the four low courses and in unison on the two high ones,
        # never quite in tune with it and struck a few milliseconds apart
        self.twelve = G.Guitar(seed=kw.get('seed', 0) + 500, pickup=self.guitar.pickup, scale_detune_cents=4.0, open_notes=[52, 57, 62, 67, 59, 64],
                               wound=[True, False, False, False, False, False]) if twelve else None
        self.strum_ms = strum_ms; self.position = position

    def _string_for(self, p, prefer=None):
        if prefer is not None and 0 <= p - G.OPEN[prefer] <= 22: return prefer
        best = None
        for s in range(6):
            f = p - G.OPEN[s]
            if 0 <= f <= 21:
                cost = abs(f - self.position) + (1.5 if f == 0 else 0)
                if best is None or cost < best[0]: best = (cost, s)
        return best[1] if best else (5 if p > 64 else 0)

    def events(self, song):
        rng = self.rng; out = []; last_s = None
        # when the fretting hand moves to another chord, the strings it was holding down stop; an open string rings on
        # only if its note belongs to the new chord (a player damps the others). Without this a low note of the last
        # chord hums on under a chord that does not use that string.
        marks = []; cur = None
        for e in sorted(self.part.ev, key=lambda e: e['b']):
            if e['kind'] == 'strum': cur = tuple(e['shape']); marks.append((e['b'], cur, cur))
            elif e['kind'] == 'pick' and cur is not None and cur[e['s']] is not None and G.OPEN[e['s']] + cur[e['s']] == e['p']: marks.append((e['b'], cur, cur))
            elif e['kind'] == 'pick': marks.append((e['b'], ('pick', e['b']), None)); cur = None
        moves = {}; nxt = None
        for i in range(len(marks) - 1, -1, -1):
            if i + 1 < len(marks) and marks[i + 1][1] != marks[i][1]: nxt = (marks[i + 1][0], marks[i + 1][2])
            moves[(marks[i][0], marks[i][1])] = nxt
        for e in sorted(self.part.ev, key=lambda e: e['b']):
            if e['kind'] == 'strum':
                miss = rng.normal(0, self.jitter_ms / 1000.0); t0 = self._time(song, e['b'], miss)
                lo, hi = e['strings'] or (0, 5)
                idx = [s for s in range(6) if e['shape'][s] is not None and lo <= s <= hi]
                if not e['down']: idx = idx[::-1]
                spread = (e['spread'] if e['spread'] is not None else self.strum_ms * (1.25 - 0.6 * e['v'])) * (1 + rng.normal(0, 0.2)) / 1000.0
                v0 = self._vel(e['v']) * (1.0 if e['down'] else 0.85)
                dsec = None if e['d'] is None else song.sec(e['b'] + e['d']) - song.sec(e['b'])
                mv = moves.get((e['b'], tuple(e['shape']))); lift = None if mv is None else max(0.05, song.sec(mv[0]) - song.sec(e['b']) - 0.035)
                stay = set() if mv is None or mv[1] is None else {(G.OPEN[q] + f) % 12 for q, f in enumerate(mv[1]) if f is not None}
                for j, s in enumerate(idx):
                    # the pick slows a little as it crosses the strings, and the strings it reaches last get less of it
                    frac = j / max(1, len(idx) - 1) if len(idx) > 1 else 0.0
                    out.append(dict(t=t0 + spread * frac ** 0.9, s=s, p=G.OPEN[s] + e['shape'][s], v=float(np.clip(v0 * (1 - 0.22 * frac) * (1 + rng.normal(0, 0.07)), 0.03, 1)),
                                    d=dsec if dsec is not None else (lift if (e['shape'][s] > 0 or (mv is not None and mv[1] is not None and G.OPEN[s] % 12 not in stay)) else None),
                                    pm=e['pm'], up=not e['down']))
            elif e['kind'] == 'pick':
                t0 = self._time(song, e['b']); dsec = None if e['d'] is None else song.sec(e['b'] + e['d']) - song.sec(e['b'])
                o = dict(t=t0, s=e['s'], p=e['p'], v=self._vel(e['v']), d=dsec, pm=e.get('pm', 0.0), up=e.get('up', False))
                out.append(o)
            else:
                b = e['b']; sec = lambda x: song.sec(b + x) - song.sec(b)
                s = e['s'] if e['s'] is not None else self._string_for(e['p'], last_s if e['tie'] else None)
                if e['tie'] and last_s is not None and 0 <= e['p'] - G.OPEN[last_s] <= 22: s = last_s
                o = dict(t=self._time(song, b), s=s, p=e['p'], v=self._vel(e['v']), d=None if e['ring'] else sec(e['d']) * 0.97, pm=e['pm'], tie=bool(e['tie']) and last_s == s)
                curve = []
                if e['bend']:
                    frm, beats = e['bend'][0], e['bend'][1]; tb = sec(beats)
                    if len(e['bend']) > 2 and e['bend'][2] == 'release':
                        # up from the written note by `frm`, hold, and back down
                        hold = sec(e['d']) * 0.55; curve = [(0, 0), (tb, frm), (hold, frm), (hold + tb * 1.2, 0)]
                    else:
                        # the finger starts below and pushes the string up to the note: slow to start, quick to arrive
                        curve = [(0, -frm), (tb * 0.35, -frm * 0.85), (tb * 0.8, -frm * 0.12), (tb, 0)]
                if e['slide']:
                    frm, beats = e['slide']; tb = sec(beats); steps = int(abs(frm)); curve = [(0, frm)]
                    for k in range(steps):      # a slide crosses the frets one at a time
                        curve += [(tb * (k + 0.9) / steps, frm - np.sign(frm) * k), (tb * (k + 1) / steps, frm - np.sign(frm) * (k + 1))]
                if curve: o['curve'] = curve
                if e['tie'] and e.get('glide'): o['glide'] = sec(e['glide'])
                if e['vib']:
                    o['vib'] = (28 + 10 * rng.random(), 5.3 + 0.5 * rng.random(), min(0.28, sec(e['d']) * 0.35)) if e['vib'] is True else e['vib']
                out.append(o); last_s = s
        return out

    def render(self, song, seconds):
        ev = self.events(song); x = self.guitar.render(ev, seconds)
        if self.twelve is not None:
            ev2 = []
            for e in ev:
                o = dict(e); o['p'] = e['p'] + (12 if e['s'] < 4 else 0); o['t'] = e['t'] + (-0.005 if e.get('up') else 0.005) * (1 + self.rng.normal(0, 0.3)) + 0.006
                o['v'] = float(np.clip(e['v'] * (0.8 + 0.1 * self.rng.random()), 0.03, 1)); ev2.append(o)
            x = x + 0.8 * self.twelve.render(ev2, seconds)
        y = G.clean_amp(x, cab=self.cab, **self.amp) if self.clean else G.amp(x, cab=self.cab, **self.amp)
        return y


class BassTrack(Track):
    def __init__(self, name, bass, **kw): super().__init__(name, **kw); self.inst = bass
    def n(self, beat, dur, pitch, vel=0.7, mute=False): self.ev.append((float(beat), float(dur), P(pitch), vel, mute)); return self
    def line(self, beat, items, vel=0.7):
        t = beat
        for it in items:
            if it[0] is not None: self.n(t, it[1] * (it[3] if len(it) > 3 else 0.92), it[0], vel * (it[2] if len(it) > 2 else 1.0))
            t += it[1]
        return t
    def render(self, song, seconds):
        ev = []
        for (b, d, p, v, mute) in sorted(self.ev):
            t0 = self._time(song, b); dd = song.sec(b + d) - song.sec(b)
            ev.append((t0, max(0.04, dd), p, self._vel(v)) + (('mute',) if mute else ()))
        x = self.inst.render(ev, seconds)
        return x


class KeysTrack(Track):
    """Organ or electric piano: anything whose render takes (start_s, dur_s, midi, vel)."""
    def __init__(self, name, inst, strum_ms=0.0, kwargs=None, **kw): super().__init__(name, **kw); self.inst = inst; self.strum_ms = strum_ms; self.kwargs = kwargs or {}
    def n(self, beat, dur, pitch, vel=0.7):
        ps = pitch if isinstance(pitch, (list, tuple)) else [pitch]
        self.ev.append((float(beat), float(dur), [P(p) for p in ps], vel)); return self
    def line(self, beat, items, vel=0.7, legato=1.0):
        t = beat
        for it in items:
            if it[0] is not None: self.n(t, it[1] * legato, it[0], vel * (it[2] if len(it) > 2 else 1.0))
            t += it[1]
        return t
    def render(self, song, seconds):
        ev = []
        for (b, d, ps, v) in sorted(self.ev, key=lambda e: e[0]):
            miss = self.rng.normal(0, self.jitter_ms / 1000.0); t0 = self._time(song, b, miss); dd = song.sec(b + d) - song.sec(b)
            for i, p in enumerate(ps):
                ev.append((t0 + i * self.strum_ms / 1000.0 * (1 + self.rng.normal(0, 0.3)) + self.rng.normal(0, 0.002), max(0.04, dd), p, self._vel(v)))
        kw = {k: (v(song) if callable(v) else v) for k, v in self.kwargs.items()}
        return self.inst.render(ev, seconds, **kw)


VEL = {'X': 0.97, 'x': 0.80, 'o': 0.58, 'g': 0.20, '-': 0.36}


class DrumTrack(Track):
    kind = 'drums'
    def __init__(self, name, kit, sends=None, bus_bands=None, bus_gain=None, **kw):
        super().__init__(name, **kw); self.kit = kit; self.sends = sends or {}; self.bus_bands = bus_bands or {}; self.bus_gain = bus_gain or {}
    def hit(self, beat, drum, vel=0.8): self.ev.append((float(beat), drum, vel)); return self
    def bar(self, song, bar, grid=16, **rows):
        """One bar on a grid of `grid` equal steps. Each row is a string: X accent, x stroke, o lighter, - light, g ghost, . rest."""
        b0 = song.B(bar); step = song.bpb / grid
        for drum, row in rows.items():
            row = row.replace(' ', '').replace('|', '')
            assert len(row) == grid, (bar, drum, len(row), grid)
            for i, ch in enumerate(row):
                if ch != '.': self.hit(b0 + i * step, drum, VEL[ch])
        return self
    def render(self, song, seconds):
        ev = [(song.lead_in + song.sec(b), name, self._vel(v)) for (b, name, v) in self.ev]
        return self.kit.render(ev, seconds)


def limiter(x, ceiling_db=-1.2, lookahead_ms=4.0, release_ms=90.0):
    """Look-ahead peak limiter on the 4x oversampled peak; one gain for both channels."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    ceil = 10 ** (ceiling_db / 20)
    up = signal.resample_poly(x, 4, 1, axis=0); pk = np.abs(up).max(1); pk = pk[:len(x) * 4].reshape(-1, 4).max(1)
    want = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    la = int(SR * lookahead_ms / 1000); g = minimum_filter1d(want, size=2 * la + 1)
    # release: the gain recovers no faster than a one-pole would let it (done on a decimated copy, then held to the floor)
    step = 16; gd = np.minimum.reduceat(g, np.arange(0, len(g), step)); a = np.exp(-step / (SR * release_ms / 1000)); cur = 1.0; out = np.empty_like(gd)
    for i, v in enumerate(gd):
        cur = v if v < cur else a * cur + (1 - a) * v; out[i] = cur
    sm = np.interp(np.arange(len(g)), np.arange(len(gd)) * step, out)
    sm = np.minimum(uniform_filter1d(sm, size=la), g)
    return x * sm[:, None], float(20 * np.log10(sm.min()))


class Song:
    def __init__(self, title, bpm, bars, bpb=4, tail_s=5.0, tempo=None, lead_in=0.35, seed=1979):
        self.title = title; self.bpm = bpm; self.bpb = bpb; self.bars = bars; self.beats = bars * bpb; self.tail_s = tail_s; self.lead_in = lead_in
        tm = tempo or [(0.0, float(bpm))]; tm = [(float(b), float(v)) for b, v in tm]; tm.append((max(tm[-1][0], self.beats) + 64.0, tm[-1][1]))
        g = np.arange(0, tm[-1][0] + 1e-9, 1 / 96.0); v = np.interp(g, [p[0] for p in tm], [p[1] for p in tm])
        self._g = g; self._s = np.concatenate([[0], np.cumsum(60.0 / v[:-1] / 96.0)])
        self.tracks = []; self.seed = seed
        self.plate = dict(decay=0.55, damping=0.35, predelay=0.03); self.room = dict(rt60=0.5); self.tape = dict(level_db=-2.0, hiss_db=-76.0)
        # the mastering desk: a little less low-mid and a lift above 3 kHz, set by measurement of the finished mix (see REPORT.md)
        self.mix_eq = [('peak', 220, 0.8, -1.5), ('hishelf', 3000, 0.7, 2.5)]
        self.master = dict(); self.bus_comp = dict(thresh_db=-14.0, ratio=2.0, att=0.03, rel=0.25, knee=8.0)

    def sec(self, beat): return float(np.interp(beat, self._g, self._s))
    def B(self, bar, beat=1.0): return (bar - 1) * self.bpb + (beat - 1.0)
    def add(self, tr): self.tracks.append(tr); return tr

    def render(self, log=print, stems=False):
        import kit as K
        total = self.lead_in + self.sec(self.beats) + self.tail_s; n = int(total * SR)
        dry = np.zeros((n, 2)); plate = np.zeros(n); room = np.zeros((n, 2)); out_stems = {}
        for tr in self.tracks:
            if not (tr.part.ev if hasattr(tr, 'part') else tr.ev): continue          # nothing written for this player
            if tr.kind == 'drums':
                buses = tr.render(self, total); x = np.zeros((n, 2)); psend = np.zeros(n)
                for bname, sig in buses.items():
                    if bname in tr.bus_bands: sig = eq(sig, *tr.bus_bands[bname])
                    sig = sig[:n] * db(tr.bus_gain.get(bname, 0.0)); x += sig
                    sd = tr.sends.get(bname, -99.0)
                    if sd > -90: psend += sig.mean(1) * db(sd)
            else:
                x = tr.render(self, total); psend = None
                if x.ndim == 1: x = _pan(x[:n], tr.pan)
                else:
                    x = x[:n]; mid = x.mean(1); side = (x[:, 0] - x[:, 1]) / 2 * tr.width; th = (tr.pan + 1) * np.pi / 4
                    x = np.stack([mid * np.cos(th) * 1.4142 + side, mid * np.sin(th) * 1.4142 - side], 1)
            if len(x) < n: x = np.vstack([x, np.zeros((n - len(x), 2))])
            if tr.bands: x = eq(x, *tr.bands)
            # the fader is set by measurement: the level of the part while it is playing goes to `level` dBFS
            pw = np.mean(x ** 2, 1); fr = np.lib.stride_tricks.sliding_window_view(pw, 2048)[::1024]; e = np.mean(fr, 1)
            act = e[e > e.max() * 1e-3]; g = db(tr.level - 10 * np.log10(np.mean(act) + 1e-20))
            x = x * g
            if tr.slap_db > -90:        # a single tape echo, about a tenth of a second behind, a little duller
                k = int(0.115 * SR); ech = np.zeros_like(x); ech[k:] = eq(x[:-k], ('lp', 3500, 0.7), ('hp', 200, 0.7))[:, ::-1] * db(tr.slap_db); x = x + ech
            dry += x
            if psend is not None: plate += psend * g
            elif tr.plate_db > -90: plate += x.mean(1) * db(tr.plate_db)
            if tr.room_db > -90: room += x * db(tr.room_db)
            if stems: out_stems[tr.name] = x.astype(np.float32)
            log(f'  {tr.name:10s} peak {20 * np.log10(np.max(np.abs(x)) + 1e-9):6.1f} dBFS   level while playing {tr.level:6.1f}   whole-file rms {10 * np.log10(np.mean(x ** 2) + 1e-12):6.1f}')
        wet = studio.plate_return(plate, **self.plate)
        ir = K.room_ir(**self.room); rm = np.stack([signal.fftconvolve(room[:, c], ir[:, c])[:n] for c in range(2)], 1) * 0.5
        pre = dry + wet + rm
        pre = core.comp(pre, **self.bus_comp)
        if self.mix_eq: pre = eq(pre, *self.mix_eq)
        mix = studio.master(studio.tape(pre, **self.tape), bus=False, **self.master)
        k = int(0.02 * SR); mix[:k] *= np.linspace(0, 1, k)[:, None]
        return mix, out_stems

    def finish(self, mix, lufs=-16.0, ceiling_db=-1.3):
        """Level to the target, limit, and trim the file to where the sound has died away."""
        g = db(lufs - studio.loudness(mix)); out, gr = limiter(mix * g, ceiling_db)
        for _ in range(2):                                   # the limiter takes a little loudness off: put it back once
            d = lufs - studio.loudness(out)
            if abs(d) < 0.1: break
            g *= db(d); out, gr = limiter(mix * g, ceiling_db)
        w = int(SR * 0.05); e = (out[:len(out) // w * w].reshape(-1, w, 2) ** 2).mean((1, 2)); live = np.nonzero(e > 10 ** -5.6)[0]
        cut = min(len(out), (live[-1] + 1) * w + int(0.4 * SR)) if len(live) else len(out)
        out = out[:cut].copy(); fo = min(len(out), int(max(0.35, getattr(self, 'fade_s', 0.35)) * SR)); out[-fo:] *= (np.cos(np.linspace(0, np.pi / 2, fo)) ** 2)[:, None]
        return out, gr
