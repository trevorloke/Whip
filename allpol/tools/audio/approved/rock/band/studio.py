"""The room the band sat in, as equipment: a plate reverb, a tape machine, a mix bus and a 1979 master.

Plate: a steel sheet driven at one point and heard at two. Dense from the first instant, bright, no early echoes,
no sense of a hall. Used here through the published tank model in core.c, with the usual desk treatment: a short
pre-delay and the low end kept out of the send.

Tape: the mix is recorded on tape and played back. Tape rounds off loud peaks (more so in the treble), lifts the
low end slightly at the playback head, loses the very top, runs at a speed that is never perfectly steady, and adds
hiss. Each is modelled with a number taken from what such machines measured, not tuned by ear (nobody here can hear).

Master: the two channels are made mono in the deep bass (as a record cutter required) and nothing is kept above
about 15 kHz (the top of FM radio and of most records of the time).
"""
import numpy as np
from scipy import signal
from core import SR, eq, plate, comp, moddelay, drift, db


def plate_return(send, decay=0.62, damping=0.30, predelay=0.025, lowcut=220.0, highcut=8000.0):
    """send: mono. Returns stereo wet signal."""
    x = eq(send, ('hp', lowcut, 0.7))
    l, r = plate(x, decay=decay, damping=damping, bandwidth=0.75, predelay=predelay, mod=10.0)
    return eq(np.stack([l, r], 1), ('lp', highcut, 0.7), ('hp', 150, 0.7)) * 0.5


def tape(st, level_db=0.0, hiss_db=-64.0, wow=0.0006, flutter=0.0004, seed=77, period_s=None):
    """st: stereo. level_db: how hard the tape is hit (0 = peaks near the knee). hiss_db: rms hiss against full scale."""
    rng = np.random.default_rng(seed); n = len(st); t = np.arange(n) / SR
    # speed is never steady: a slow wander (wow, about 0.5 to 1 Hz) and a fast one (flutter, about 8 Hz)
    if period_s:      # a loop: whole numbers of cycles in one period, so the speed wander repeats with the music
        fw = round(0.7 * period_s) / period_s; ff = round(8.3 * period_s) / period_s
        dev = wow * np.sin(2 * np.pi * fw * t) + flutter * np.sin(2 * np.pi * ff * t)
    else:
        dev = wow * np.sin(2 * np.pi * 0.7 * t + drift(n, 1.5, 0.3, rng)) + flutter * np.sin(2 * np.pi * 8.3 * t + drift(n, 2.0, 1.0, rng))
    d = np.cumsum(dev) / SR; d = d - d.min() + 0.0005
    x = np.stack([moddelay(st[:, 0], d * SR), moddelay(st[:, 1], d * SR)], 1)
    # record: treble is recorded hotter than bass, so it saturates first; playback undoes the tilt
    g = db(level_db) * 1.4
    x = eq(x, ('hishelf', 3500, 0.7, 5.0))
    x = np.tanh(g * x) / g
    x = eq(x, ('hishelf', 3500, 0.7, -5.0))
    # playback head: a bump in the low end, a little loss at the very top
    x = eq(x, ('hp', 28, 0.7), ('peak', 75, 0.9, 1.0), ('hishelf', 11000, 0.7, -1.5))
    hiss = rng.standard_normal((n, 2)); hiss = eq(hiss, ('hp', 200, 0.7), ('hishelf', 5000, 0.7, 5.0))
    hiss *= db(hiss_db) / np.sqrt(np.mean(hiss ** 2))
    return x + hiss


def master(st, top_hz=15000.0, mono_below=110.0, bus=True):
    if bus: st = comp(st, thresh_db=-15.0, ratio=1.7, att=0.03, rel=0.35, knee=8.0)
    mid = st.mean(1); side = (st[:, 0] - st[:, 1]) / 2
    side = eq(side, ('hp', mono_below, 0.7))
    st = np.stack([mid + side, mid - side], 1)
    sos = signal.butter(6, top_hz / (SR / 2), output='sos')
    return signal.sosfilt(sos, st, axis=0)


def loudness(st):
    import pyloudnorm
    return pyloudnorm.Meter(SR).integrated_loudness(st)


def true_peak_db(st):
    up = signal.resample_poly(st, 4, 1, axis=0); return 20 * np.log10(np.max(np.abs(up)) + 1e-12)


def to_target(st, lufs=-18.0, ceiling_db=-1.5):
    g = db(lufs - loudness(st)); st = st * g
    tp = true_peak_db(st)
    if tp > ceiling_db:
        # rare at -18 LUFS: soften only the tops, then re-level once
        k = db(ceiling_db) * 0.98; over = np.abs(st) > k * 0.8
        st = np.where(over, np.sign(st) * (k * 0.8 + k * 0.2 * np.tanh((np.abs(st) - k * 0.8) / (k * 0.2))), st)
    return st
