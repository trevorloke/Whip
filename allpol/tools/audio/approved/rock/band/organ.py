"""Tonewheel organ through a rotating-speaker cabinet. No samples.

The organ makes every note from the same set of spinning wheels, one per pitch, each giving a near-pure tone. A key
closes nine contacts, one per drawbar: the note an octave down, a fifth up, the note itself, and its harmonics 2, 3,
4, 5, 6 and 8, each at the level its drawbar is pulled to (0 to 8, three decibels a step). Because the wheels never
stop, a note begins wherever its wheels happen to be in their swing, and the nine contacts do not close at the same
instant: that is the click at the front of every note. The same wheel serves every key that wants its pitch, so
notes in a chord share partials exactly in phase. The top wheels run out and the highest harmonics fold back an
octave. An optional short "percussion" tone speaks only on a note played from silence.

Then the valve preamplifier (pushed, it growls on chords) and the cabinet: treble into a spinning horn, bass into a
spinning drum (gtr.c `rotary`). The cabinet takes about a second to get the horn up to speed and several for the
drum, and that change of speed is half of how the instrument is played.
"""
import numpy as np
from scipy import signal
from guitar import LIB, _p, _c, eq, SR

RATIOS = [(-12, 0.5), (7, 1.5), (0, 1), (12, 2), (19, 3), (24, 4), (28, 5), (31, 6), (36, 8)]   # semitones above the key (the wheels are tempered)


def wheel_hz(m):
    # 91 wheels, C1's sub-octave wheel (MIDI 24) to F#7 (MIDI 114); above that the harmonics fold back an octave, below they fold up
    while m > 114: m -= 12
    while m < 24: m += 12
    return 440.0 * 2 ** ((m - 69) / 12.0), m


class Organ:
    def __init__(self, drawbars='888000000', percussion=None, click=1.0, drive=1.6, leak=0.004, seed=5, level=0.08):
        """drawbars: nine digits. percussion: None, 2 or 3 (which harmonic). drive: how hard the preamp is pushed."""
        self.bars = [int(c) for c in drawbars]; self.perc = percussion; self.click = click; self.drive = drive; self.leak = leak
        self.rng = np.random.default_rng(seed); self.level = level
        self.phase = self.rng.uniform(0, 2 * np.pi, 128)       # where each wheel is in its turn at time zero

    def render(self, notes, seconds, speed=((0.0, 0),), swell=None):
        """notes: (start_s, dur_s, midi, vel). vel is ignored for level (an organ key is a switch) except that it
        staggers the contacts less when struck hard. speed: [(seconds, 0 slow | 1 fast)] the cabinet's switch.
        swell: [(seconds, 0..1)] the volume pedal, straight lines between points."""
        n = int(seconds * SR); t = np.arange(n) / SR; rng = self.rng
        gate = {}                                               # wheel -> amplitude envelope summed over the keys using it
        notes = sorted(notes)
        for i, (t0, d, m, v) in enumerate(notes):
            k0 = int(t0 * SR); k1 = min(n, int((t0 + d) * SR))
            if k1 <= k0: continue
            for bar, (st, _) in zip(self.bars, RATIOS):
                if not bar: continue
                f, w = wheel_hz(m + st); a = 10 ** ((bar - 8) * 3.0 / 20)
                on = k0 + int(rng.uniform(0, 0.004 * (1.3 - v)) * SR); off = k1 + int(rng.uniform(0, 0.003) * SR)
                env = gate.setdefault(w, np.zeros(n))
                r = int(0.0004 * SR / max(self.click, 0.05))    # a contact closes in a fraction of a millisecond
                e = np.ones(max(1, min(n, off) - on)); e[:r] = np.linspace(0, 1, r)[:len(e[:r])]; e[-r:] *= np.linspace(1, 0, r)[-len(e[-r:]):]
                env[on:on + len(e)] += a * e[:max(0, n - on)]
        x = np.zeros(n)
        for w, env in gate.items():
            f = 440.0 * 2 ** ((w - 69) / 12.0)
            tone = np.sin(2 * np.pi * f * t + self.phase[w])
            # the wheels are not perfect sines: a trace of the second harmonic, more on the low ones
            tone += (0.06 if w < 48 else 0.02) * np.sin(4 * np.pi * f * t + 2 * self.phase[w])
            # wheels above about 2 kHz come out weaker through the filters on the generator
            x += env * tone * (1.0 if f < 2000 else (2000.0 / f) ** 0.5)
        if self.perc:
            st = {2: 12, 3: 19}[self.perc]; last_end = -1.0
            for (t0, d, m, v) in notes:
                if t0 > last_end + 0.02:                        # only a note played from silence speaks
                    f, w = wheel_hz(m + st); k0 = int(t0 * SR); ln = min(n - k0, int(0.6 * SR))
                    if ln > 0: tt = np.arange(ln) / SR; x[k0:k0 + ln] += 1.4 * np.exp(-tt / 0.11) * np.sin(2 * np.pi * f * (tt + t0) + self.phase[w])
                last_end = max(last_end, t0 + d)
        # every wheel leaks a little into every output: the faint whistle and hum that says "this machine is running"
        if self.leak:
            active = signal.lfilter([1 - 0.9995], [1, -0.9995], (np.abs(x) > 1e-4).astype(float))
            lk = np.zeros(n)
            for w in range(60, 100, 3): lk += np.sin(2 * np.pi * 440.0 * 2 ** ((w - 69) / 12.0) * t + self.phase[w])
            x += self.leak * lk * (0.3 + 0.7 * active)
        x *= self.level
        if swell is not None:
            pts = sorted(swell); x *= 0.15 + 0.85 * np.interp(t, [p[0] for p in pts], [p[1] for p in pts]) ** 1.5
        # preamp: one valve, pushed
        g = self.drive
        x = eq(x, ('hp', 45, 0.7), ('peak', 1200, 0.7, 3.0))
        x = (np.tanh(g * x + 0.12) - np.tanh(0.12)) / g
        x = eq(x, ('hp', 50, 0.7), ('lp', 6500, 0.7))
        # cabinet
        pts = sorted(speed); target = np.zeros(n)
        for i, (ts, val) in enumerate(pts):
            te = pts[i + 1][0] if i + 1 < len(pts) else seconds + 1
            target[int(max(0, ts) * SR):int(min(seconds, te) * SR)] = val
        def follow(tg, up, down, slow, fast):
            # the motor: a first-order approach to the wanted speed, quicker up than down
            step = 64; tgs = tg[::step]; out = np.empty(len(tgs)); cur = tgs[0]
            au, ad = np.exp(-step / (up * SR)), np.exp(-step / (down * SR))
            for i, v in enumerate(tgs):
                a = au if v > cur else ad; cur = a * cur + (1 - a) * v; out[i] = cur
            return np.interp(np.arange(n) / step, np.arange(len(out)), slow + (fast - slow) * out)
        hrate = follow(target, 0.7, 1.1, 0.80, 6.7); drate = follow(target, 3.5, 4.5, 0.68, 5.9)
        sos_l = signal.butter(2, 800, 'low', fs=SR, output='sos'); sos_h = signal.butter(2, 800, 'high', fs=SR, output='sos')
        hi = signal.sosfilt(sos_h, x); lo = signal.sosfilt(sos_l, x)
        ol = np.empty(n); orr = np.empty(n)
        LIB.rotary(_p(_c(hi)), _p(_c(lo)), _p(_c(hrate)), _p(_c(drate)), _p(ol), _p(orr), n, float(SR))
        y = np.stack([ol, orr], 1)
        return eq(y, ('hp', 55, 0.7), ('peak', 2500, 1.0, 2.0), ('lp', 7000, 0.7))
