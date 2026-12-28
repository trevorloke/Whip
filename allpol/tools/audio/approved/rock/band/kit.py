"""A rock kit of the 1970s, played. The hits are recordings: single drum strokes pulled one at a time out of
MuseScore_General_Full.sf2 (MIT licence) through fluidsynth, dry, at eight strengths (drums.py does the pulling).
Kick and snare come from its "Power" kit (a deeper snare with real difference between soft and hard strokes, a kick
with a beater in it), toms and cymbals from its "Standard" kit (measured in tests/kits.py). Everything that makes
it a drummer is done here: the pocket, ghost notes, a weaker left hand, no two strokes alike (level, tuning, tone,
and for the snare a fresh burst of wire noise on every stroke), hats that close on an open hat, and the microphones:
close on each drum, plus the whole kit heard again from across a small live room.

The sample set has one recording per drum for most drums. That is the limit of this kit.
"""
import os
import numpy as np
from scipy import signal
import drums
from core import SR, eq, place, pan

LEVELS = drums.LEVELS
BALANCE = dict(kick=-4, snare=0, stick=-5, hat=-6, pedal=-11, open=-4, ride=-6, bell=-6, crash=-1, tom1=-3, tom2=-3, tom3=-3, tamb=-14, cowbell=-8)
KEYS = dict(drums.KEYS); KEYS['cowbell'] = 56
# (tune ratio, tail seconds, eq, pan)
TREAT = {
    'kick':  (0.96, 0.20, [('hp', 46, 0.8), ('peak', 80, 1.0, 1.0), ('peak', 300, 1.0, -5.0), ('peak', 2800, 1.0, 7.0), ('lp', 9000, 0.7)], 0.0),
    'snare': (0.94, 0.32, [('hp', 100, 0.7), ('peak', 200, 1.0, 3.0), ('peak', 800, 1.2, -2.0), ('peak', 4500, 0.9, 2.5), ('lp', 12000, 0.7)], 0.05),
    'stick': (1.0, 0.12, [('hp', 250, 0.7), ('lp', 8000, 0.7)], 0.05),
    'hat':   (1.0, 0.10, [('hp', 450, 0.7), ('lp', 14000, 0.7)], -0.35),
    'pedal': (1.0, 0.07, [('hp', 450, 0.7), ('lp', 11000, 0.7)], -0.35),
    'open':  (1.0, 0.60, [('hp', 450, 0.7), ('lp', 14000, 0.7)], -0.35),
    'ride':  (1.0, 2.2, [('hp', 300, 0.7), ('lp', 13000, 0.7)], 0.40),
    'bell':  (1.0, 1.6, [('hp', 300, 0.7), ('lp', 11000, 0.7)], 0.40),
    'crash': (0.98, 2.4, [('hp', 250, 0.7), ('lp', 13000, 0.7)], -0.45),
    'crash2': (1.07, 2.0, [('hp', 280, 0.7), ('lp', 13000, 0.7)], 0.5),
    'tom1':  (0.95, 0.55, [('hp', 75, 0.7), ('peak', 400, 1.0, -4.0), ('peak', 3500, 1.0, 4.0), ('lp', 8000, 0.7)], -0.30),
    'tom2':  (0.93, 0.65, [('hp', 60, 0.7), ('peak', 400, 1.0, -4.0), ('peak', 3200, 1.0, 4.0), ('lp', 8000, 0.7)], 0.15),
    'tom3':  (0.90, 0.80, [('hp', 48, 0.7), ('peak', 350, 1.0, -4.0), ('peak', 3000, 1.0, 4.0), ('lp', 7000, 0.7)], 0.45),
    'tamb':  (1.0, 0.18, [('hp', 1500, 0.7), ('lp', 12000, 0.7)], 0.55),
    'cowbell': (0.97, 0.25, [('hp', 350, 0.7), ('lp', 9000, 0.7)], 0.25),
}
POCKET = dict(drums.POCKET); POCKET.update(crash2=(0.0, 3.0), cowbell=(1.0, 3.5))
BUS = dict(kick='kick', snare='snare', stick='snare', tom1='toms', tom2='toms', tom3='toms')


def _hits():
    f = os.path.join(drums.CACHE, 'rockkit.npz')
    if not os.path.exists(f):
        std = drums._extract(0, KEYS); pw = drums._extract(16, dict(kick=36, snare=38))
        d = dict(std); d.update(pw); os.makedirs(drums.CACHE, exist_ok=True); np.savez(f, **d)
    d = dict(np.load(f))
    for lv in LEVELS: d[f'crash2_{lv}'] = d[f'crash_{lv}']
    for name, rel in list(BALANCE.items()) + [('crash2', BALANCE['crash'] - 1)]:
        ref = np.max(np.abs(d[f'{name}_98'])) + 1e-9
        for lv in LEVELS: d[f'{name}_{lv}'] = d[f'{name}_{lv}'] / ref * 10 ** (rel / 20)
    return d


def room_ir(rt60=0.55, seed=3, n=None):
    """A small live room heard by a pair of microphones a few metres from the kit."""
    rng = np.random.default_rng(seed); n = n or int(rt60 * 1.5 * SR); t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for c in range(2):
        z = rng.standard_normal(n)
        lo = signal.sosfilt(signal.butter(2, 1500, 'low', fs=SR, output='sos'), z) * np.exp(-6.9 * t / rt60)
        hi = signal.sosfilt(signal.butter(2, 1500, 'high', fs=SR, output='sos'), z) * np.exp(-6.9 * t / (rt60 * 0.6))
        ir[:, c] = (lo + hi) * (1 - np.exp(-t / 0.008))
        for k in range(7):
            dly = int(SR * (0.006 + 0.007 * k + rng.uniform(0, 0.004))); ir[dly, c] += rng.choice([-1, 1]) * 5.0 * 0.75 ** k
    ir = np.vstack([np.zeros((int(0.009 * SR), 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))[None, :]


class RockKit:
    def __init__(self, seed=41, tight=1.0):
        self.rng = np.random.default_rng(seed); self.h = _hits(); self.tight = tight

    def _hit(self, name, vel):
        rng = self.rng; v = float(np.clip(vel * (1 + rng.normal(0, 0.05)), 0.03, 1.0)) * 127
        lv = np.array(LEVELS); j = int(np.clip(np.searchsorted(lv, v), 1, len(lv) - 1)); a = float(np.clip((v - lv[j - 1]) / (lv[j] - lv[j - 1]), 0, 1))
        h0, h1 = self.h[f'{name}_{lv[j - 1]}'], self.h[f'{name}_{lv[j]}']; m = min(len(h0), len(h1)); x = (1 - a) * h0[:m] + a * h1[:m]
        tune, tail, bands, _ = TREAT[name]
        r = tune * 2 ** (rng.normal(0, 5.0) / 1200.0)                     # each stroke lands on a slightly different part of the head
        m = int(len(x) / r); x = np.interp(np.arange(m) * r, np.arange(len(x)), x)
        t = np.arange(len(x)) / SR
        x = x * np.exp(-np.maximum(0, t - 0.04) / (tail * self.tight * (1 + rng.normal(0, 0.08))))
        x = eq(x, *bands)
        vv = v / 127.0
        if name in ('hat', 'snare', 'ride', 'open', 'pedal', 'crash', 'crash2', 'tom1', 'tom2', 'tom3'):
            x = eq(x, ('hishelf', 3500, 0.7, -6.0 * (1 - vv) + rng.normal(0, 0.8)))            # a soft stroke is a duller stroke
        if name == 'snare':
            # the wires under the drum never rattle the same way twice
            m = int(0.22 * SR); w = rng.standard_normal(m) * np.exp(-np.arange(m) / (0.045 * SR * (0.6 + 0.8 * vv)))
            w = eq(w, ('hp', 1800, 0.7), ('peak', 5200, 0.8, 4.0), ('lp', 11000, 0.7)); k = int(0.002 * SR)
            x[k:k + m] += w[:len(x[k:k + m])] * 0.05 * np.max(np.abs(x))
        if name == 'kick':
            m = int(0.012 * SR); c = rng.standard_normal(m) * np.exp(-np.arange(m) / (0.0025 * SR))            # the beater on the head
            x[:m] += eq(c, ('hp', 1500, 0.7), ('lp', 6000, 0.7)) * 0.06 * np.max(np.abs(x)) * (0.4 + vv)
        return x

    def render(self, hits_, seconds):
        """hits_: (start_s, name, vel 0..1). Returns stereo buses: kick, snare, toms, cymbals."""
        n = int(seconds * SR); bus = {b: np.zeros((n, 2)) for b in ('kick', 'snare', 'toms', 'cymbals')}
        hat_open_until = None
        for (t0, name, vel) in sorted(hits_):
            lag, jit = POCKET[name]
            t1 = t0 + (lag + self.rng.normal(0, jit)) / 1000.0
            x = self._hit(name, vel); b = BUS.get(name, 'cymbals'); k = int(t1 * SR)
            if name in ('hat', 'pedal') and hat_open_until is not None and k < hat_open_until[1]:
                # the foot closes the hats: the open hat that was ringing is choked
                a0 = max(0, k - 200); seg = bus['cymbals'][a0:hat_open_until[1]]
                env = np.exp(-np.maximum(0, np.arange(len(seg)) - 200) / (0.012 * SR))
                ring = hat_open_until[2]; lo = a0 - hat_open_until[0]
                if 0 <= lo < len(ring): cut = ring[lo:lo + len(seg)] * (1 - env[:len(ring[lo:lo + len(seg)])])[:, None]; seg[:len(cut)] -= cut
                hat_open_until = None
            st = pan(x, TREAT[name][3]); place(bus[b], st, k)
            if name == 'open': hat_open_until = (max(0, k), min(n, k + len(x)), st[max(0, -k):])
        return bus
