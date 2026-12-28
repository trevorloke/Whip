"""Electric bass and vibraphone: both are struck or plucked resonators whose physics is well known, so both are
computed as sums of their modes. No samples.

Electric bass: a stiff string fixed at both ends, plucked by a fingertip about a sixth of the way from the bridge
and heard by a magnetic pickup about a fifth of the way from the bridge. Where it is plucked and where it is heard
each remove every harmonic that has a still point there (two comb filters: the hollow, round tone of the
instrument). The fingertip is soft and wide, so high harmonics start weak; a harder pluck is brighter and starts a
few cents sharp. Old flat-wound strings lose their high harmonics fast. The note ends when the finger or the next
note stops the string. Then the instrument's tone control and the studio's direct box and a touch of valve warmth.

Vibraphone: an aluminium bar cut so that its second and third modes sit near 4 and 10 times the fundamental, over a
tube tuned to the fundamental. A motor turns a disc in the mouth of each tube, opening and closing it: the
fundamental swells and fades several times a second. A soft mallet excites little above the second mode.
"""
import numpy as np
from core import SR, hz, eq, place


class ElectricBass:
    def __init__(self, seed=21, pluck_pos=0.16, pickup_pos=0.21, tone_hz=2400.0, drive=1.4, strings=1.0, pick=0.0):
        """strings: 1.0 = old flat-wound strings (dull), 0.4 = round-wound (they ring and growl). pick: 0 = fingers, 1 = a plectrum."""
        self.rng = np.random.default_rng(seed); self.pp = pluck_pos; self.pk = pickup_pos; self.tone = tone_hz; self.drive = drive; self.strings = strings; self.pick = pick

    def _note(self, m, vel, dur, mute=False):
        rng = self.rng; f0 = float(hz(m)) * 2 ** (rng.normal(0, 2.0) / 1200.0)
        n = int((dur + 0.25) * SR); t = np.arange(n) / SR
        # a higher fret on the same string shortens it: the pluck and pickup points are further along the sounding length
        fret = (m - 28) % 5 + (2 if m >= 43 else 0)
        stretch = 2 ** (fret / 12.0); pp = min(0.45, self.pp * stretch * (1 + rng.normal(0, 0.06))); pk = min(0.48, self.pk * stretch)
        N = int(min(36, 0.45 * SR / f0)); k = np.arange(1, N + 1)
        B = 1.2e-4 * (f0 / 55.0) ** 0.6                                   # stiffness: partials run slightly sharp
        fk = k * f0 * np.sqrt(1 + B * k * k)
        width = (3.5 + 13.0 * vel) * (1 + 1.5 * self.pick)                                          # a harder pluck is a sharper corner in the string
        amp = np.sin(k * np.pi * pp) * np.sin(k * np.pi * pk) / k * np.exp(-k / width)
        tau = 1.0 / (0.45 + 0.055 * self.strings * k ** 1.7 * (2.4 if mute else 1.0) + (9.0 if mute else 0.0))   # flat-wound: highs die first
        # pitch starts a few cents sharp when the string is pulled hard, and settles
        bend = 1.0 + (0.004 * vel ** 2) * np.exp(-t / 0.09)
        ph = 2 * np.pi * np.cumsum(bend) / SR
        y = np.zeros(n)
        for a, f, tu, ph0 in zip(amp, fk, tau, rng.uniform(-0.2, 0.2, N)):
            y += a * np.exp(-t / tu) * np.sin(f * ph + ph0)
        y *= (1 - np.exp(-t / (0.0025 - 0.0017 * self.pick)))                                    # the finger lets go over a couple of milliseconds
        # finger noise: a short thud as the string leaves the fingertip
        th = rng.standard_normal(int(0.02 * SR)) * np.exp(-np.arange(int(0.02 * SR)) / (0.004 * SR))
        y[:len(th)] += eq(th, ('lp', 900, 0.7)) * 0.05 * vel
        k0 = int(dur * SR)
        if k0 < n: y[k0:] *= np.exp(-((t[k0:] - t[k0]) / 0.04) ** 1.5)             # stopped by the hand
        return y * (0.12 + 0.88 * vel ** 1.5)

    def render(self, notes, seconds):
        """notes: (start_s, dur_s, midi, vel) or (start_s, dur_s, midi, vel, 'mute') for a palm-damped note."""
        n = int(seconds * SR); buf = np.zeros(n)
        for ev in notes:
            place(buf, self._note(int(ev[2]), float(ev[3]), float(ev[1]), mute=len(ev) > 4 and ev[4] == 'mute'), ev[0] * SR)
        x = eq(buf, ('lp', self.tone, 1.1), ('hp', 32, 0.7))             # the tone control with the pickup's resonance
        g = self.drive; x = np.tanh(g * x) / g              # direct box and desk input: gentle squash
        return eq(x, ('hp', 40, 0.7), ('peak', 100, 0.9, 1.0), ('peak', 350, 1.2, -2.0), ('peak', 900, 1.0, 3.0), ('lp', 5000, 0.7))


class Vibraphone:
    def __init__(self, seed=31, motor_hz=4.6, motor_depth=0.45):
        self.rng = np.random.default_rng(seed); self.motor_hz = motor_hz; self.depth = motor_depth

    def render(self, notes, seconds, pedal=True):
        n = int(seconds * SR); buf = np.zeros(n); rng = self.rng; T = np.arange(n) / SR
        for (t0, d, m, v) in notes:
            f = float(hz(m)); tau1 = 7.0 * 2 ** (-(m - 53) / 16.0)
            ln = int(min(seconds - t0, (tau1 * 3 if pedal else d + 0.4)) * SR)
            if ln <= 0: continue
            t = np.arange(ln) / SR
            # the tube only strengthens the fundamental, so only the fundamental has the motor's swell
            trem = 1.0 - self.depth * 0.5 * (1 + np.sin(2 * np.pi * self.motor_hz * (t + t0) + m * 0.9))
            y = np.exp(-t / tau1) * np.sin(2 * np.pi * f * t) * trem
            y += (0.10 + 0.30 * v) * np.exp(-t / (tau1 * 0.16)) * np.sin(2 * np.pi * f * 3.98 * t + 0.5)
            if f * 9.9 < 0.45 * SR: y += (0.02 + 0.12 * v * v) * np.exp(-t / 0.05) * np.sin(2 * np.pi * f * 9.9 * t)
            y *= 1 - np.exp(-t / (0.0030 - 0.0015 * v))                    # yarn mallet: a soft landing
            tk = rng.standard_normal(int(0.012 * SR)) * np.exp(-np.arange(int(0.012 * SR)) / (0.003 * SR))
            y[:len(tk)] += eq(tk, ('lp', 2500, 0.7), ('hp', 300, 0.7)) * 0.03 * v
            if not pedal:
                k0 = int(d * SR)
                if k0 < ln: y[k0:] *= np.exp(-(t[k0:] - t[k0]) / 0.06)
            place(buf, y * (0.2 + 0.8 * v ** 1.3) * 0.5, t0 * SR)
        return eq(buf, ('hp', 90, 0.7), ('lp', 9000, 0.7))
