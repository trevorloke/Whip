"""The news ident: a few seconds in front of the television news, made the way a station of 1979 made its own, on an
analogue synthesiser: sawtooth oscillators a little out of tune with one another, a resonant low-pass filter opened by
an envelope, a noise source, a bell tone from one oscillator bent by another, and a bucket-brigade chorus.

It is a sound and not a tune. Every pitch in it belongs to one held chord of open fifths (D, A, E); no voice ever moves
from one note to another, so there is no melody that could be taken for a real broadcaster's. The tension is the
filter's: it opens for two and a half seconds under a pulse on one low note, the chord is struck once, and it rings away.

Written from first principles for this game; no recording, sample or preset is used. ident() returns mono at 44.1 kHz."""
import numpy as np
from scipy import signal
SR = 44100
D1, D2, A2, D3, A3, E4, A4 = 36.708, 73.416, 110.0, 146.832, 220.0, 329.628, 440.0
HIT, END = 2.5, 7.2                                  # the chord is struck; the last of it is gone

def saw(f, n, phase=0.0, drift=0.0, r=None):
    """A sawtooth without the harsh folding of a digital one (polyBLEP), whose pitch wanders by `drift` as a voltage does."""
    wander = 1 + drift * np.interp(np.arange(n), np.linspace(0, n, 12), r.standard_normal(12)) if drift else np.ones(n)
    dt = f * wander / SR; p = (phase + np.cumsum(dt)) % 1.0; y = 2 * p - 1
    a = p < dt; q = p[a] / dt[a]; y[a] -= 2 * q - q * q - 1
    b = p > 1 - dt; q = (p[b] - 1) / dt[b]; y[b] -= q * q + 2 * q + 1
    return y

def ladder(x, cutoff, res):
    """Four one-pole low-pass stages in a ring with feedback: the filter of the instruments of those years. cutoff in hertz, sample by sample."""
    g = 1 - np.exp(-2 * np.pi * np.clip(cutoff, 20, 12000) / SR); s1 = s2 = s3 = s4 = 0.0; y = np.empty(len(x))
    for i in range(len(x)):
        u = np.tanh(x[i] - res * s4); k = g[i]
        s1 += k * (u - s1); s2 += k * (s1 - s2); s3 += k * (s2 - s3); s4 += k * (s3 - s4); y[i] = s4
    return y

def chorus(x):
    """Two short delays, slowly bent, over the dry signal."""
    n = np.arange(len(x)); t = n / SR; y = x.copy()
    for rate, base, depth, ph in ((0.51, 0.0105, 0.0021, 0.0), (0.83, 0.0148, 0.0017, 2.1)):
        y += 0.5 * np.interp(n - (base + depth * np.sin(2 * np.pi * rate * t + ph)) * SR, n, x, left=0)
    return y / 1.6

def ident():
    r = np.random.default_rng(1979); n = int(END * SR); t = np.arange(n) / SR; rise = np.clip(t / HIT, 0, 1); after = np.maximum(t - HIT, 0); on = (t >= HIT).astype(float)
    # the low note, pulsed eight times a second while the filter opens; it holds and dies under the chord
    low = sum(saw(f * c, n, r.random(), 0.0015, r) for f in (D1, D2) for c in (0.9965, 1.0035)) + 0.6 * sum(saw(A2 * c, n, r.random(), 0.0015, r) for c in (0.997, 1.003))
    beat = (t * 8) % 1.0; gate = np.where(t < HIT, 0.30 + 0.70 * np.exp(-beat * 3.2), 1.0); gate = signal.sosfiltfilt(signal.butter(2, 90, fs=SR, output='sos'), gate)
    amp = np.where(t < HIT, 0.28 + 0.72 * rise ** 1.3, np.exp(-after / 0.95))
    cut = np.where(t < HIT, 110 * (1700 / 110) ** (rise ** 1.4), 260 + 2600 * np.exp(-after / 0.55))
    y = 0.95 * ladder(0.22 * low, cut, 1.9) * gate * amp
    # the chord, struck once: open fifths, four oscillators to a note
    chord = sum(g * saw(f * c, n, r.random(), 0.001, r) for f, g in ((D3, 1.0), (A3, 0.9), (E4, 0.62), (A4, 0.34)) for c in (0.9955, 0.9988, 1.0014, 1.0049))
    y += 0.62 * ladder(0.09 * chord, 300 + 4600 * np.exp(-after / 0.62), 1.1) * on * np.minimum(1, after / 0.012) * np.exp(-after / 1.15)
    # a bell on the same notes: one oscillator bending another, bright at the stroke and plain a moment later
    for f, g in ((A3 * 2, 0.10), (E4 * 2, 0.075), (D3 * 4, 0.05)):
        y += g * on * np.minimum(1, after / 0.002) * np.exp(-after / 1.3) * np.sin(2 * np.pi * f * after + 2.4 * np.exp(-after / 0.16) * np.sin(2 * np.pi * f * 3.5 * after))
    # breath of the noise source, drawn up to the stroke
    y += 0.028 * signal.sosfilt(signal.butter(2, [900, 5200], 'band', fs=SR, output='sos'), r.standard_normal(n)) * np.where(t < HIT, rise ** 4, np.exp(-after / 0.10))
    y = chorus(y)
    # the plate every studio had
    k = int(1.8 * SR); ir = r.standard_normal(k) * np.exp(-6.9 * np.arange(k) / SR / 1.8); ir = signal.sosfilt(signal.butter(1, [220, 4200], 'band', fs=SR, output='sos'), ir); ir /= np.sqrt((ir ** 2).sum())
    y = y + 0.22 * signal.fftconvolve(y, ir)[:n]
    y *= np.minimum(1, t / 0.05) * np.where(t > END - 1.6, np.cos(np.clip((t - END + 1.6) / 1.6, 0, 1) * np.pi / 2) ** 2, 1)
    return signal.sosfiltfilt(signal.butter(2, 35, 'high', fs=SR, output='sos'), y)
