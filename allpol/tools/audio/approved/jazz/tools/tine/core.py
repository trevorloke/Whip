"""Shared signal tools for the 1979 studio band. numpy and scipy, plus three per-sample loops in core.c."""
import ctypes, os, subprocess, sys
import numpy as np
from scipy import signal

sys.dont_write_bytecode = True
SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))


def _lib():
    so = os.path.join(HERE, 'libcore.so'); src = os.path.join(HERE, 'core.c')
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
        subprocess.check_call(['gcc', '-O2', '-shared', '-fPIC', src, '-o', so, '-lm'])
    lib = ctypes.CDLL(so)
    P = ctypes.POINTER(ctypes.c_double); D = ctypes.c_double; N = ctypes.c_long
    lib.ladder.argtypes = [P, P, D, D, P, N, D]
    lib.plate.argtypes = [P, P, P, N, D, D, D, D, D, D]
    lib.comp.argtypes = [P, P, P, P, N, D, D, D, D, D, D]
    return lib


LIB = _lib()
_p = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_double))
_c = lambda a: np.ascontiguousarray(a, dtype=np.float64)


def hz(m): return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)
def db(x): return 10.0 ** (x / 20.0)
def cents(c): return 2.0 ** (np.asarray(c, dtype=float) / 1200.0)


def ladder(x, fc, res=0.0, drive=1.0):
    x = _c(x); fc = _c(np.broadcast_to(fc, x.shape)); out = np.empty_like(x)
    LIB.ladder(_p(x), _p(fc), float(res), float(drive), _p(out), len(x), float(SR)); return out


def plate(x, decay=0.6, damping=0.25, bandwidth=0.7, predelay=0.02, mod=8.0):
    x = _c(x); l = np.empty_like(x); r = np.empty_like(x)
    LIB.plate(_p(x), _p(l), _p(r), len(x), float(SR), decay, damping, bandwidth, predelay, mod); return l, r


def comp(st, thresh_db=-16, ratio=2.0, att=0.03, rel=0.3, knee=6.0):
    l = _c(st[:, 0]); r = _c(st[:, 1]); ol = np.empty_like(l); orr = np.empty_like(r)
    LIB.comp(_p(l), _p(r), _p(ol), _p(orr), len(l), float(SR), thresh_db, ratio, att, rel, knee)
    return np.stack([ol, orr], 1)


# ---- band-limited oscillators from a phase ramp (polyBLEP: a two-sample polynomial correction at each edge) ----
def _blep(ph, dt):
    out = np.zeros_like(ph)
    a = ph < dt; t = ph[a] / dt[a]; out[a] = t + t - t * t - 1.0
    b = ph > 1.0 - dt; t = (ph[b] - 1.0) / dt[b]; out[b] = t * t + t + t + 1.0
    return out


def saw_from_phase(phase, dt):
    """phase: unwrapped phase in cycles; dt: cycles per sample (array)."""
    ph = phase % 1.0
    return 2.0 * ph - 1.0 - _blep(ph, dt)


def pulse_from_phase(phase, dt, width=0.5):
    ph = phase % 1.0; ph2 = (ph + (1.0 - width)) % 1.0
    return np.where(ph < width, 1.0, -1.0) + _blep(ph, dt) - _blep(ph2, dt) + (1.0 - 2.0 * width)


def env_adsr(n, gate_n, a, d, s, r, curve=4.0):
    """Analogue-style envelope: capacitor charge towards an overshoot target on the attack, exponential decay and release."""
    out = np.empty(n); lvl = 0.0
    ca = np.exp(-1.0 / (max(a, 1e-4) * SR / 1.2)); cd = np.exp(-1.0 / (max(d, 1e-4) * SR / curve)); cr = np.exp(-1.0 / (max(r, 1e-4) * SR / curve))
    # attack: closed form
    na = int(np.ceil(np.log(1 - 1 / 1.3) / np.log(ca)))    # samples to reach 1.0 charging towards 1.3
    na = min(na, gate_n)
    k = np.arange(na); out[:na] = 1.3 * (1 - ca ** (k + 1)); lvl = out[na - 1] if na else 0.0
    nd = max(0, gate_n - na); k = np.arange(nd); out[na:na + nd] = s + (lvl - s) * cd ** (k + 1)
    lvl = out[gate_n - 1] if gate_n else 0.0
    nr = n - gate_n; k = np.arange(nr); out[gate_n:] = lvl * cr ** (k + 1)
    return out


def drift(n, depth, rate_hz, rng):
    """A slow random wander (low-passed noise scaled to an rms of depth): oscillator drift, tape wow."""
    step = 64; m = n // step + 8
    x = rng.standard_normal(m); a = np.exp(-2 * np.pi * rate_hz * step / SR)
    y = signal.lfilter([1 - a], [1, -a], x); y = signal.lfilter([1 - a], [1, -a], y)
    y = y / (np.std(y) + 1e-12) * depth
    return np.interp(np.arange(n) / step, np.arange(m), y)


def moddelay(x, delay_samples):
    """Feed-forward delay line with a time-varying length (linear interpolation): a bucket-brigade line, tape flutter."""
    n = len(x); pos = np.arange(n) - delay_samples
    return np.interp(pos, np.arange(n), x, left=0.0)


def _sos(kind, f, q=0.7071, gain_db=0.0):
    w = 2 * np.pi * f / SR; cs, sn = np.cos(w), np.sin(w); al = sn / (2 * q); A = 10 ** (gain_db / 40)
    if kind == 'lp': b = [(1 - cs) / 2, 1 - cs, (1 - cs) / 2]; a = [1 + al, -2 * cs, 1 - al]
    elif kind == 'hp': b = [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2]; a = [1 + al, -2 * cs, 1 - al]
    elif kind == 'bp': b = [al, 0, -al]; a = [1 + al, -2 * cs, 1 - al]
    elif kind == 'peak': b = [1 + al * A, -2 * cs, 1 - al * A]; a = [1 + al / A, -2 * cs, 1 - al / A]
    elif kind == 'loshelf':
        s2 = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * cs + s2), 2 * A * ((A - 1) - (A + 1) * cs), A * ((A + 1) - (A - 1) * cs - s2)]
        a = [(A + 1) + (A - 1) * cs + s2, -2 * ((A - 1) + (A + 1) * cs), (A + 1) + (A - 1) * cs - s2]
    elif kind == 'hishelf':
        s2 = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * cs + s2), -2 * A * ((A - 1) + (A + 1) * cs), A * ((A + 1) + (A - 1) * cs - s2)]
        a = [(A + 1) - (A - 1) * cs + s2, 2 * ((A - 1) - (A + 1) * cs), (A + 1) - (A - 1) * cs - s2]
    else: raise ValueError(kind)
    return np.array([[b[0] / a[0], b[1] / a[0], b[2] / a[0], 1.0, a[1] / a[0], a[2] / a[0]]])


def eq(x, *bands):
    """bands: ('lp', f[, q]) ('hp', f[, q]) ('peak', f, q, dB) ('loshelf', f, q, dB) ('hishelf', f, q, dB). Works on mono or stereo."""
    sos = np.concatenate([_sos(*b) for b in bands])
    return signal.sosfilt(sos, x, axis=0)


def onepole_lp(x, f): a = np.exp(-2 * np.pi * f / SR); return signal.lfilter([1 - a], [1, -a], x, axis=0)


def pan(x, p):
    """Constant-power pan of a mono signal, p from -1 (left) to 1 (right)."""
    th = (p + 1) * np.pi / 4; return np.stack([x * np.cos(th), x * np.sin(th)], 1)


def place(buf, x, start):
    """Add x into buf at sample start."""
    s = int(start)
    if s < 0: x = x[-s:]; s = 0
    e = min(len(buf), s + len(x))
    if e > s: buf[s:e] += x[:e - s]
