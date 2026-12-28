"""A score as data. Parts hold notes in beats; a tempo map turns beats into seconds; events() moves
timing and velocity the way a section does (fixed seeds, so the same score gives the same performance);
write_midi() writes one Standard MIDI File per part so that each part is rendered to its own stem.
Standard library only, so the scores and the harmony checker load under any Python 3.

Pitches are note names ("Eb4", "C#3", "Cb5"; middle C is C4 = 60) or MIDI numbers.
"""
import sys, random, struct, math
sys.dont_write_bytecode = True

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

def pitch(p):
    if isinstance(p, int): return p
    n = NOTE[p[0]]; i = 1
    while p[i] in '#b':
        n += 1 if p[i] == '#' else -1; i += 1
    return 12 * (int(p[i:]) + 1) + n

def timeline(items, start):
    """[(pitch or None, beats), ...] played end to end from `start` -> [(from_beat, to_beat, midi)], rests left out."""
    out = []; t = float(start)
    for it in items:
        if it[0] is not None: out.append((t, t + it[1], pitch(it[0])))
        t += it[1]
    return out

def chord_lines(chords, names=('bass', 'pad')):
    """[(from_beat, beats, bass, [voice, ...]), ...] -> {'bass': line, 'pad1': line, ...} for the harmony checker.
    A chord with fewer voices than the widest repeats its top voice (two voices meeting on one note)."""
    k = max(len(c[3]) for c in chords); out = {names[0]: []}
    for i in range(k): out[f'{names[1]}{i + 1}'] = []
    for t, d, b, v in chords:
        v = list(v) + [v[-1]] * (k - len(v))
        out[names[0]].append((float(t), float(t + d), pitch(b)))
        for i in range(k): out[f'{names[1]}{i + 1}'].append((float(t), float(t + d), pitch(v[i])))
    return out


class Part:
    def __init__(self, name, program, bank=0, sf='musescore', pan=0.0, gain_db=0.0, send_db=-12.0,
                 jitter_ms=9.0, lead_ms=0.0, vel_jitter=5, legato=0.97, width=1.0, lowcut=0, highcut=0,
                 channel=0, accent=True, bend_range=2, fx=None, synth='fluid', drift=0.85):
        # channel 9 is the drum kit; accent=False leaves loudness to the writing (a jazz player does not lean on
        # beat one); bend_range in semitones for the pitch wheel; fx names an effect in render.py; synth names the
        # instrument engine ('fluid' = soundfont, 'tine' = the modelled tine piano)
        self.channel, self.accent, self.bend_range, self.fx, self.synth, self.drift = channel, accent, bend_range, fx, synth, drift
        self.bends = []       # (beat, cents) pitch-wheel breakpoints, stepped
        self.cc = []          # (beat, controller, value)
        self.name, self.program, self.bank, self.sf = name, program, bank, sf
        self.pan, self.gain_db, self.send_db, self.width = pan, gain_db, send_db, width
        self.jitter_ms, self.lead_ms, self.vel_jitter, self.legato = jitter_ms, lead_ms, vel_jitter, legato
        self.lowcut, self.highcut = lowcut, highcut
        self.notes = []       # (beat, dur_beats, midi_pitch, velocity)
        self.expr = []        # (beat, value 0..127) breakpoints for CC11, linearly interpolated
        self.pedal = []       # (beat, on)

    def n(self, beat, dur, p, vel=70, dt=0.0):
        """dt: milliseconds late (positive) or early, on top of the humanising: grace notes, rolled chords, flams."""
        for q in (p if isinstance(p, (list, tuple)) else [p]):
            self.notes.append((float(beat), float(dur), pitch(q), int(vel), float(dt)))
        return self

    def bend(self, beat, cents):
        self.bends.append((float(beat), float(cents))); return self

    def glide(self, b0, b1, c0, c1, steps=10):
        """Pitch wheel from c0 to c1 cents between two beats."""
        for i in range(steps + 1): self.bend(b0 + (b1 - b0) * i / steps, c0 + (c1 - c0) * i / steps)
        return self

    def line(self, beat, items, vel=70):
        """items: [(pitch or None for a rest, beats)] or [(pitch, beats, velocity)] played end to end."""
        for it in items:
            p, d = it[0], it[1]
            if p is not None: self.n(beat, d, p, it[2] if len(it) > 2 else vel)
            beat += d
        return beat

    def swell(self, b0, b1, lo, hi, peak=0.6, end=None):
        """CC11: rise from lo to hi by `peak` of the way through, then fall to `end` (default lo)."""
        end = lo if end is None else end
        self.expr += [(b0, lo), (b0 + (b1 - b0) * peak, hi), (b1, end)]
        return self


class Score:
    def __init__(self, title, bpm, beats_per_bar=4, seed=1979):
        self.title, self.bpm, self.bpb, self.seed = title, bpm, beats_per_bar, seed
        self.parts = []
        self.tempo = [(0.0, bpm)]        # (beat, bpm) breakpoints, linear between them
        self.preroll = 0.25              # seconds of silence before beat 0 (early notes and slow attacks need it)

    def part(self, *a, **k):
        p = Part(*a, **k); self.parts.append(p); return p

    def bar(self, bar, beat=1.0):
        """Beat position of (bar, beat), both counted from 1."""
        return (bar - 1) * self.bpb + (beat - 1)

    def set_tempo(self, points):
        self.tempo = sorted(points)

    def seconds(self, beat):
        """Integrate the tempo map (piecewise-linear bpm) from beat 0 to `beat`."""
        pts = self.tempo
        t = 0.0
        for i, (b0, v0) in enumerate(pts):
            b1, v1 = pts[i + 1] if i + 1 < len(pts) else (float('inf'), v0)
            if beat <= b0: break
            e = min(beat, b1)
            if b1 == float('inf') or abs(v1 - v0) < 1e-9:
                t += (e - b0) * 60.0 / v0
            else:
                k = (v1 - v0) / (b1 - b0)               # bpm per beat
                ve = v0 + k * (e - b0)
                t += 60.0 / k * math.log(ve / v0)
        return t + self.preroll

    def events(self, part, end_beat, tail_s):
        """Humanised (time_seconds, bytes) MIDI events for one part."""
        rng = random.Random(f'{self.seed}:{part.name}')
        ev = []
        ch = part.channel
        if ch != 9: ev.append((0.0, bytes([0xB0 | ch, 0, part.bank])))
        ev.append((0.0, bytes([0xC0 | ch, part.program])))
        ev.append((0.0, bytes([0xB0 | ch, 7, 100])))
        ev.append((0.0, bytes([0xB0 | ch, 10, 64])))
        ev.append((0.0, bytes([0xB0 | ch, 101, 0]))); ev.append((0.0, bytes([0xB0 | ch, 100, 0])))
        ev.append((0.0, bytes([0xB0 | ch, 6, part.bend_range]))); ev.append((0.0, bytes([0xB0 | ch, 38, 0])))
        ev.append((0.0, bytes([0xB0 | ch, 11, 127 if not part.expr else max(1, min(127, int(part.expr[0][1])))])))
        # notes: a slow drift shared by the whole section plus a small error per note
        drift = 0.0; played = []
        for (b, d, p, v, off) in sorted(part.notes):
            drift = part.drift * drift + rng.gauss(0, part.jitter_ms * 0.45)
            dt = (drift + rng.gauss(0, part.jitter_ms * 0.55) - part.lead_ms + off) / 1000.0
            on = max(0.01, self.seconds(b) + dt)
            off = max(on + 0.04, self.seconds(b + d * part.legato) + rng.gauss(0, part.jitter_ms) / 1000.0)
            # the strong beats weigh a touch more, then a random spread
            accent = 0 if not part.accent else (3 if abs(b % self.bpb) < 1e-6 else (1 if abs(b % 1) < 1e-6 else -2))
            vel = max(1, min(127, int(round(v + accent + rng.gauss(0, part.vel_jitter)))))
            played.append([on, off, p, vel, b, b + d])
        # The same pitch twice running in one part. A key has one voice: a note-off that arrives after the next note-on
        # of the same key silences the new note. So a part that overlaps its notes (legato over 1: bowed, slurred) holds
        # a repeated pitch as one tied note, the way a player holds a common tone; any other part lifts just before it
        # strikes the key again.
        last = {}; keep = []
        for nt in played:
            prev = last.get(nt[2])
            if prev is not None and part.legato > 1.0 and nt[4] <= prev[5] + 1e-6:
                prev[1] = max(prev[1], nt[1]); prev[5] = max(prev[5], nt[5]); continue          # tied
            if prev is not None and prev[1] > nt[0] - 0.03: prev[1] = max(prev[0] + 0.04, nt[0] - 0.03)
            last[nt[2]] = nt; keep.append(nt)
        for on, off, p, vel, _, _ in keep:
            ev.append((on, bytes([0x90 | ch, p, vel])))
            ev.append((off, bytes([0x80 | ch, p, 0])))
        for (b, c) in sorted(part.bends):
            v = max(0, min(16383, int(round(8192 + c / (100.0 * part.bend_range) * 8192))))
            ev.append((max(0.0, self.seconds(b)), bytes([0xE0 | ch, v & 0x7F, v >> 7])))
        for (b, c, v) in sorted(part.cc):
            ev.append((max(0.0, self.seconds(b)), bytes([0xB0 | ch, c, max(0, min(127, int(v)))])))
        # CC11 expression, sampled every twentieth of a second
        if part.expr:
            pts = sorted(part.expr); last = None
            t0, t1 = self.seconds(pts[0][0]), self.seconds(pts[-1][0])
            tt = t0
            secs = [(self.seconds(b), v) for b, v in pts]
            while tt <= t1 + 1e-6:
                for i in range(len(secs) - 1):
                    (a, va), (c, vc) = secs[i], secs[i + 1]
                    if a <= tt <= c + 1e-9:
                        val = va if c == a else va + (vc - va) * (tt - a) / (c - a); break
                else: val = secs[-1][1]
                val = max(1, min(127, int(round(val + rng.gauss(0, 0.8)))))
                if val != last: ev.append((max(0.0, tt - 0.001), bytes([0xB0 | ch, 11, val]))); last = val
                tt += 0.05
        for (b, on) in part.pedal:
            ev.append((max(0.0, self.seconds(b) + (0.03 if on else -0.02)), bytes([0xB0 | ch, 64, 127 if on else 0])))
        ev.append((self.seconds(end_beat) + tail_s, bytes([0xB0 | ch, 123, 0])))     # keeps the file open for the tail
        ev.sort(key=lambda e: (e[0], 0 if e[1][0] & 0xF0 in (0xB0, 0xC0, 0x80, 0xE0) else 1))
        return ev

    def write_midi(self, part, path, end_beat, tail_s=8.0):
        """SMF format 0 at 60 bpm and 1000 ticks per beat: one tick is one millisecond."""
        ev = self.events(part, end_beat, tail_s)
        trk = bytearray(b'\x00\xff\x51\x03' + (1000000).to_bytes(3, 'big'))
        last = 0
        def vlq(n):
            out = [n & 0x7F]; n >>= 7
            while n: out.append((n & 0x7F) | 0x80); n >>= 7
            return bytes(reversed(out))
        for t, data in ev:
            tick = int(round(t * 1000)); trk += vlq(max(0, tick - last)) + data; last = max(last, tick)
        trk += b'\x00\xff\x2f\x00'
        with open(path, 'wb') as f:
            f.write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 1000) + b'MTrk' + struct.pack('>I', len(trk)) + bytes(trk))
        return len(ev)
