"""Tine electric piano, built from how the instrument works.

A key throws a rubber-tipped hammer at a steel tine (a thin rod clamped at one end). The tine is screwed to a heavy
tone bar tuned to the same note, which keeps the fundamental ringing for seconds. The tine's own higher bending
modes (about 6.3 and 17.5 times the fundamental for a clamped rod) are what gives the short metallic "ting" of the
attack. The tip of the tine swings in front of a magnetic pickup. The pickup does not hear displacement: it hears
the rate of change of magnetic flux, and the flux falls off with the distance between tip and pole piece. That law
is strongly non-linear: played softly the tip barely moves and the output is nearly a sine; struck hard it swings
across the pole piece and the wave folds into a growl of harmonics that dies away as the swing dies. That is the
"bark", and it is why one recording per key cannot stand in for the instrument. Then: the passive volume and tone
network, the stereo tremolo of the built-in preamplifier (it moves the sound between the two speakers), and the
amplifier and its speakers.

Everything below is computed from those parts. No samples.
"""
import numpy as np
from scipy import signal
from core import SR, hz, cents, eq, place, drift

OS = 2          # the pickup non-linearity is computed at twice the sample rate


def _note(m, vel, dur, rng, voice):
    """One key: returns mono signal at SR. vel 0..1 is hammer speed."""
    f = float(hz(m)) * float(cents(voice['tune'][m]))
    sr = SR * OS
    tau1 = 5.5 * 2.0 ** (-(m - 36) / 20.0)                 # fundamental: about 5.5 s at C2, 2.4 s at C4, 1.0 s at C6
    n = int((dur + 0.35) * sr); t = np.arange(n) / sr
    hard = np.clip((m - 30) / 60.0, 0.0, 1.0)              # hammer tips get harder up the keyboard
    # no two strikes are alike: the hammer lands a little harder or softer, a little longer or shorter
    wob = rng.normal(0, 1, 4)
    A = (0.04 + 1.30 * vel ** 2.0) * (1 + 0.04 * wob[0])   # swing of the tine tip, in units of the pickup gap
    # the hammer stays on the tine for a few milliseconds: the swing builds over that time
    contact = 0.0045 * (1.0 - 0.55 * hard) * (1.25 - 0.5 * vel) * (1 + 0.10 * wob[1])
    rise = 1.0 - np.exp(-t / contact)
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / tau1)
    # the tone bar is never tuned exactly to the tine: a slow beat in the sustain
    y += 0.07 * np.sin(2 * np.pi * (f + voice['beat'][m]) * t + rng.uniform(0, 6.28)) * np.exp(-t / (tau1 * 1.3))
    # tine bending modes: short, and stronger the harder and the higher the hammer
    a2 = (0.020 + 0.110 * vel ** 2) * (0.5 + hard) * (1 + 0.25 * wob[2]); f2 = f * 6.27 * voice['m2'][m]
    a3 = (0.004 + 0.030 * vel ** 2.5) * (0.4 + hard) * (1 + 0.3 * wob[3]); f3 = f * 17.55 * voice['m3'][m]
    if f2 < 0.45 * SR: y += a2 * np.sin(2 * np.pi * f2 * t + rng.uniform(-0.6, 0.6)) * np.exp(-t / (0.060 + 0.5 / f2 * 40))
    if f3 < 0.45 * SR: y += a3 * np.sin(2 * np.pi * f3 * t) * np.exp(-t / 0.012)
    y *= rise * A
    # the damper felt comes down at key-up
    k0 = int(dur * sr)
    if k0 < n: y[k0:] *= np.exp(-((t[k0:] - t[k0]) / 0.045) ** 1.6)   # the felt lands softly, then grips
    # pickup: flux against tip position, then its rate of change
    y0 = voice['offset'][m]                                 # how far the tine sits off the axis of the pole piece
    flux = 1.0 / (1.0 + (y - y0) ** 2)
    v = np.gradient(flux) * sr / (2 * np.pi * f)            # divided by f so every key has the same level for the same swing
    # a little of the hammer and key mechanism reaches the pickup rail
    thump = rng.standard_normal(int(0.03 * sr)) * np.exp(-np.arange(int(0.03 * sr)) / (0.006 * sr))
    thump = signal.lfilter(*signal.butter(2, 500 / (sr / 2)), thump) * 0.02 * (0.3 + vel)
    v[:len(thump)] += thump
    return signal.resample_poly(v, 1, OS)


class TinePiano:
    def __init__(self, seed=11, tremolo_hz=5.2, tremolo_depth=0.45, drive=1.6, bright_db=6.0):
        rng = np.random.default_rng(seed)
        # every key of a real instrument is set up by hand: a tuning spring, a voicing screw, a pickup gap
        self.voice = dict(tune=rng.normal(0, 1.8, 128), beat=rng.uniform(0.15, 0.7, 128) * rng.choice([-1, 1], 128),
                          offset=np.clip(rng.normal(0.42, 0.05, 128), 0.25, 0.6),
                          m2=rng.normal(1.0, 0.012, 128), m3=rng.normal(1.0, 0.02, 128))
        self.rng = rng; self.tremolo_hz = tremolo_hz; self.tremolo_depth = tremolo_depth; self.drive = drive; self.bright_db = bright_db

    def render(self, notes, seconds):
        """notes: (start_s, dur_s, midi, vel 0..1). Returns stereo."""
        n = int(seconds * SR); buf = np.zeros(n)
        for (t0, d, m, v) in notes:
            place(buf, _note(int(m), float(v), float(d), self.rng, self.voice), t0 * SR)
        # passive volume/tone network and cable: a gentle roll-off; then the preamp's bass and treble
        x = eq(buf, ('lp', 8000, 0.6), ('hp', 35, 0.7), ('hishelf', 1800, 0.7, self.bright_db), ('peak', 250, 0.8, -2.5))
        # power amp and speakers: soft clipping, slightly asymmetric, then the box
        g = self.drive
        x = (np.tanh(g * x + 0.05) - np.tanh(0.05)) / g
        x = eq(x, ('hp', 60, 0.8), ('peak', 110, 1.0, 2.0), ('peak', 2200, 1.2, 2.5), ('lp', 7000, 0.8), ('lp', 11000, 0.7))
        # stereo tremolo: a rounded square wave swaps the two speakers
        t = np.arange(n) / SR
        lfo = np.tanh(2.5 * np.sin(2 * np.pi * self.tremolo_hz * t + 0.6 * np.sin(2 * np.pi * 0.07 * t))) / np.tanh(2.5)
        dpt = self.tremolo_depth
        return np.stack([x * (1 - dpt * 0.5 * (1 + lfo)), x * (1 - dpt * 0.5 * (1 - lfo))], 1)
