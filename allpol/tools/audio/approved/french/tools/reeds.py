"""A free-reed instrument built from sine waves: an accordion as a set of reed banks fed by one bellows.

Nothing is sampled. What is modelled, and why it matters to the ear:
  the reed          a buzzing, pulse-like wave: every harmonic present, all starting in step, the upper ones weaker.
                    A harder squeeze makes the reed brighter and a few cents flatter, as real reeds do.
  several reeds     one key opens two to four reeds. The two middle reeds are tuned a little apart, which makes
                    the slow beat (the "wet" or musette sound); a low and a high octave reed give the bite of the
                    Quebec one-row box. Each note gets its own tiny mistuning, so no two notes beat alike.
  the start         a reed takes 15 to 50 ms to speak, the low ones longer, the fundamental first; the valve under
                    the key clacks as it opens and again as it shuts.
  the bellows       one pressure curve for every sounding note. On a one-row button box each button gives one note
                    on the push and another on the pull, so the bellows turns with the tune and every turn is a
                    tiny gap: that pumping is most of what makes the instrument sound played. On a chromatic
                    (musette) box the bellows turns at the ends of phrases.
numpy only.
"""
import math
import numpy as np
from scipy import signal
from band import SR, addto

PUSH_D = {2, 6, 9}                      # pitch classes on the push of a one-row box in D (D F# A); the rest are on the pull

VOICES = dict(
    # (octave shift, cents, level dB, speak ms)
    melodeon=[(-12, -1.5, -7.0, 42), (0, 0.0, 0.0, 24), (0, 7.5, -1.0, 26), (12, 2.0, -11.0, 14)],
    musette=[(0, -11.0, -2.5, 26), (0, 0.0, 0.0, 24), (0, 13.0, -2.0, 25)],
    left=[(0, 0.0, 0.0, 45), (12, 3.0, -5.0, 30)],
)

def _reed(f0, n, press, rng, speak_ms, tilt=1.15, top=7000.0):
    """One reed for n samples. press: the bellows pressure over the note (0..1.3), an array of n."""
    t = np.arange(n) / SR
    cents = -6.0 * press + rng.normal(0, 1.2)                               # flatter under pressure, plus this reed's own error
    cents = cents + rng.uniform(0.6, 1.8) * np.sin(2 * np.pi * rng.uniform(0.6, 2.6) * t + rng.uniform(0, 6.28))   # and it is never quite still
    ph = 2 * np.pi * np.cumsum(f0 * 2 ** (cents / 1200.0)) / SR + rng.uniform(0, 2 * np.pi)
    K = max(1, int(min(top * 1.6, SR * 0.45) / f0)); out = np.zeros(n)
    bright = 0.55 + 0.45 * np.clip(press, 0, 1.3)                           # harder squeeze, more upper harmonics
    for k in range(1, K + 1):
        fk = f0 * k
        a = k ** -tilt * (1.0 + 0.8 * math.exp(-((math.log2(fk / 1900.0)) ** 2) / 1.2))       # reed-block bump round 2 kHz
        a *= 1.0 / (1.0 + (fk / top) ** 4)
        if k % 2 == 0: a *= 0.9
        rise = 1.0 - np.exp(-t / (speak_ms / 1000.0 * (0.45 + 0.25 * math.sqrt(k)) / 2.2))     # the fundamental first
        out += a * rise * bright ** (0.6 * math.log2(k) if k > 1 else 0.0) * np.cos(k * ph)
    return out

def _click(rng, level, hz=(1800, 6500), ms=4.0):
    n = int(SR * 0.02); x = rng.standard_normal(n) * np.exp(-np.arange(n) / (SR * ms / 1000.0))
    return level * signal.sosfilt(signal.butter(2, hz, 'band', fs=SR, output='sos'), x)

def bellows(total_s, turns, base=1.0, dip=0.3, dip_ms=26.0):
    """The pressure curve: `base` with a short dip at each turn of the bellows (seconds)."""
    n = int(total_s * SR); p = np.full(n, float(base)); w = int(SR * dip_ms / 1000.0); h = np.hanning(2 * w + 1)
    for t in turns:
        i = int(t * SR)
        a, b = max(0, i - w), min(n, i + w + 1)
        if b > a: p[a:b] = np.minimum(p[a:b], 1 - (1 - dip) * h[a - (i - w):b - (i - w)])
    return p

def render(notes, total_s, voice='melodeon', pressure=None, seed=3, release_ms=45.0, click_db=-27.0, air_db=-37.0):
    """notes: [(on_s, off_s, midi, level 0..1)] -> mono array. `pressure` is the bellows curve (array over total_s);
    each note is also scaled by its own level (how far the key is... in truth how hard the player leans at that moment)."""
    rng = np.random.default_rng(seed); n_out = int(total_s * SR); out = np.zeros(n_out)
    if pressure is None: pressure = np.ones(n_out)
    rel = int(SR * release_ms / 1000.0)
    for on, off, p, lv in notes:
        i0 = max(0, int(on * SR)); i1 = min(n_out - rel - 1, int(off * SR))
        if i1 <= i0 + 64: continue
        n = i1 - i0 + rel
        pr = pressure[i0:i0 + n] * (0.55 + 0.75 * lv)
        gate = np.ones(n); gate[n - rel:] = np.exp(-np.arange(rel) / (rel / 4.5))        # the reed rings on a moment
        x = np.zeros(n)
        for octv, cents, db, speak in VOICES[voice]:
            f0 = 440.0 * 2 ** ((p + octv - 69) / 12.0 + cents / 1200.0)
            if f0 > 7000: continue
            x += 10 ** (db / 20) * _reed(f0, n, pr, rng, speak * (1.0 + max(0.0, (62 - p - octv)) * 0.02))
        x *= gate * pr ** 1.3
        k = 10 ** (click_db / 20) * (0.6 + 0.8 * lv)
        c = _click(rng, k * rng.uniform(0.6, 1.3)); x[:len(c)] += c[:n]
        c2 = _click(rng, k * 0.5 * rng.uniform(0.5, 1.2), hz=(900, 4000), ms=6.0); a = n - rel
        x[a:a + len(c2)] += c2[:n - a]
        addto(out, x, i0 / SR)
    # the breath of the bellows through the reed plates, following the pressure
    air = signal.sosfilt(signal.butter(1, [500, 6000], 'band', fs=SR, output='sos'), rng.standard_normal(n_out))
    active = np.clip(signal.sosfiltfilt(signal.butter(1, 12, 'low', fs=SR, output='sos'), np.abs(out)) * 40, 0, 1)
    out += 10 ** (air_db / 20) * air * active * pressure
    # the box itself: a small wooden cabinet behind a grille (two mild resonances), then nothing above 9 kHz
    b, a = signal.iirpeak(620, 2.5, fs=SR); out = out + 0.35 * signal.lfilter(b, a, out)
    b, a = signal.iirpeak(2600, 3.0, fs=SR); out = out + 0.25 * signal.lfilter(b, a, out)
    out = signal.sosfilt(signal.butter(2, 9000, 'low', fs=SR, output='sos'), out)
    return out / 12.0
