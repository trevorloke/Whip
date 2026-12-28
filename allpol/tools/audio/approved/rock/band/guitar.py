"""Electric guitar, amplifier and speaker cabinet. No samples.

The guitar is six strings, each a travelling wave on a delay line (gtr.c `string`). A player's hands are written
as what they do to a string: pick it (how hard, upstroke or downstroke), rest the heel of the hand on the bridge
(palm mute), let it ring or stop it, bend it, slide along it, hammer on to it, shake it (vibrato). A chord is six
of those a few milliseconds apart. Because every one of these acts on the same vibrating string, a bend really is
the note rising, and a note that is picked again while it rings is cut off by the pick first, as on the instrument.

The amplifier is a chain, as built: pickup (a resonant coil) -> cable -> input stage -> valve stage -> coupling
-> valve stage -> tone controls -> power stage (push-pull, with a supply that sags) -> speaker cabinet -> microphone.
The valve stages are computed at four times the sample rate so that the clipping does not fold back as aliasing.
The cabinet is an impulse response made here from the published shape of a twelve-inch guitar speaker in a closed
box (a bass resonance near 100 Hz, a broad rise from 2 to 4 kHz, a steep fall above 5 kHz) with the fine, irregular
ripple a real cone has; every cabinet made (by seed) is a different one.

Nobody on the build can hear. tests/chain_test.py measures the chain alone: tuning, envelope, spectrum, how the
tone answers picking strength, and what the amplifier does to a chord.
"""
import ctypes, os, subprocess, sys
import numpy as np
from scipy import signal

sys.dont_write_bytecode = True
SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OPEN = [40, 45, 50, 55, 59, 64]            # E2 A2 D3 G3 B3 E4: strings 0 (low) to 5 (high)
WOUND = [True, True, True, False, False, False]


def _lib():
    so = os.path.join(HERE, 'libgtr.so'); src = os.path.join(HERE, 'gtr.c')
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
        subprocess.check_call(['gcc', '-O2', '-shared', '-fPIC', src, '-o', so, '-lm'])
    lib = ctypes.CDLL(so)
    P = ctypes.POINTER(ctypes.c_double); D = ctypes.c_double; N = ctypes.c_long
    lib.string.argtypes = [P, P, P, P, P, P, N, D, D, D]
    lib.valve.argtypes = [P, P, N, D, D, D, D, D]
    lib.power.argtypes = [P, P, N, D, D, D, D, D]
    lib.rotary.argtypes = [P, P, P, P, P, P, N, D]
    return lib


LIB = _lib()
_p = lambda a: a.ctypes.data_as(ctypes.POINTER(ctypes.c_double))
_c = lambda a: np.ascontiguousarray(a, dtype=np.float64)


def hz(m): return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)


def biquad(kind, f, q=0.7071, gain_db=0.0, sr=SR):
    w = 2 * np.pi * f / sr; cs, sn = np.cos(w), np.sin(w); al = sn / (2 * q); A = 10 ** (gain_db / 40)
    if kind == 'lp': b = [(1 - cs) / 2, 1 - cs, (1 - cs) / 2]; a = [1 + al, -2 * cs, 1 - al]
    elif kind == 'hp': b = [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2]; a = [1 + al, -2 * cs, 1 - al]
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


def eq(x, *bands, sr=SR):
    sos = np.concatenate([biquad(*b, sr=sr) for b in bands])
    return signal.sosfilt(sos, x, axis=0)


def _lp_coef(f0, t_hi, f_ref=2500.0):
    """One-pole coefficient that makes a partial at f_ref die in t_hi seconds (60 dB) on a string at f0."""
    M = 10.0 ** (-3.0 / (f0 * t_hi)); c = np.cos(2 * np.pi * min(f_ref, 0.45 * SR) / SR)
    M2 = M * M
    if 1 - M2 < 1e-12: return 0.0
    q = 1 - M2 * c
    return float(np.clip((q - np.sqrt(max(0.0, q * q - (1 - M2) ** 2))) / (1 - M2), 0.0, 0.97))


class Guitar:
    """pickup: place of the pickup as a fraction of the scale length from the bridge (0.065 bridge, 0.24 neck).
    Events (see render): dictionaries with
      t      seconds, the moment of the pick
      s      string 0..5
      p      MIDI pitch (may be fractional)
      v      0..1 picking strength
      d      seconds the note is held before the hand stops it (None: let it ring until the string is next used)
      pm     0..1 palm mute
      up     True for an upstroke
      curve  [(seconds after t, semitones above p), ...] bends and slides, straight lines between the points
      vib    (cents, hertz, seconds before it starts)  finger vibrato (it only ever raises the pitch)
      tie    True: no pick; the string that is already sounding moves to this pitch (hammer-on, pull-off, slide)
    """
    def __init__(self, seed=1, pickup=0.065, pick_at=0.12, scale_detune_cents=1.5, ring=1.0, open_notes=None, wound=None):
        self.rng = np.random.default_rng(seed); self.pickup = pickup; self.pick_at = pick_at; self.ring = ring
        self.open = list(open_notes or OPEN); self.wound = list(wound or WOUND)
        # no guitar is perfectly in tune with itself: each string a cent or so out, fixed for the take
        self.string_cents = self.rng.normal(0, scale_detune_cents, 6)

    def _string(self, s, evs, n):
        rng = self.rng
        f0 = np.full(n, float(hz(self.open[s]))); t60 = np.full(n, 0.05); alp = np.full(n, 0.5); exc = np.zeros(n); pu = np.full(n, self.pickup)
        evs = sorted(evs, key=lambda e: e['t'])
        fopen = float(hz(self.open[s])); tune = 2 ** (self.string_cents[s] / 1200.0)
        for i, e in enumerate(evs):
            k0 = int(e['t'] * SR)
            if k0 >= n: continue
            nxt = int(evs[i + 1]['t'] * SR) if i + 1 < len(evs) else n
            k1 = min(n, nxt)
            p = float(e['p']); v = float(np.clip(e.get('v', 0.7), 0.02, 1.0)); pm = float(e.get('pm', 0.0))
            f = float(hz(p)) * tune
            # pitch through the note
            seg = np.full(k1 - k0, f); tt = np.arange(k1 - k0) / SR
            if e.get('curve'):
                pts = sorted(e['curve']); seg = seg * 2 ** (np.interp(tt, [q[0] for q in pts], [q[1] for q in pts]) / 12.0)
            if e.get('vib'):
                c, r, dl = e['vib']; r = r * (1 + rng.normal(0, 0.03))
                dep = c * np.clip((tt - dl) / 0.25, 0, 1) * (1 + 0.15 * np.sin(2 * np.pi * 0.6 * tt + rng.uniform(0, 6)))
                seg = seg * 2 ** (dep * 0.5 * (1 - np.cos(2 * np.pi * r * np.maximum(0, tt - dl))) / 1200.0)
            # a hard pick pulls the string a few cents sharp for a moment
            if not e.get('tie'): seg = seg * (1 + 0.0025 * v * v * np.exp(-tt / 0.05))
            if e.get('tie') and k0 > 0:
                # the finger lands: the pitch moves over a few milliseconds from where the string was
                g = int(min(len(seg), SR * e.get('glide', 0.006)))
                if g > 1: w = np.linspace(0, 1, g); seg[:g] = f0[k0 - 1] ** (1 - w) * seg[:g] ** w
            f0[k0:k1] = seg
            # how long it rings: fundamental and top
            fret = max(0.0, p - self.open[s])
            T0 = self.ring * (11.0 if self.wound[s] else 9.0) * 2 ** (-fret / 20.0)
            Thi = self.ring * (3.6 if self.wound[s] else 4.2) * 2 ** (-fret / 24.0) * (0.75 + 0.5 * v)
            if pm > 0:
                T0 = T0 * (1 - pm) ** 2 + pm * (0.40 + 0.12 * rng.random()); Thi = Thi * (1 - pm) ** 2 + pm * 0.05
            t60[k0:k1] = T0; alp[k0:k1] = _lp_coef(f, Thi)
            d = e.get('d')
            if d is not None:
                ks = min(k1, k0 + int(max(0.02, d) * SR))
                if ks < k1: t60[ks:k1] = 0.045; alp[ks:k1] = max(alp[k0], 0.35)        # the hand stops the string
            # where the pickup and the pick are, as fractions of the sounding length at this fret
            rel = seg / fopen
            pu[k0:k1] = np.clip(self.pickup * rel, 0.01, 0.48)
            if e.get('tie'):
                # a hammer-on gives the string a small knock of its own
                m = int(0.002 * SR); kn = rng.standard_normal(m) * np.hanning(m) * 0.05 * v
                exc[k0:k0 + m] += kn[:max(0, min(m, n - k0))]
                continue
            # the pick touches the ringing string just before it lets go: the old note is choked for a few milliseconds
            c0 = max(0, k0 - int(0.004 * SR)); t60[c0:k0] = np.minimum(t60[c0:k0], 0.02)
            # the pick's push: a short pulse, narrower and stronger the harder the stroke, plus the scrape of the pick
            P = SR / f; width = (0.00022 - 0.00015 * v) * (1.25 if e.get('up') else 1.0) * (1 + 0.6 * pm)
            m = int(max(6, width * SR * 4)); x = np.arange(m) / SR
            pulse = np.exp(-0.5 * ((x - 2 * width) / (width * 0.5)) ** 2)
            scr = rng.standard_normal(m) * np.exp(-x / 0.0012) * (0.10 + 0.25 * v) * (0.5 if pm else 1.0)
            # the push is scaled by its width so that a soft stroke is quieter all the way down, not only duller
            pulse = (pulse + scr) * (0.12 + 0.88 * v ** 1.5) * (0.0001 / width) * (1 + 0.4 * pm) * (-1.0 if e.get('up') else 1.0)
            at = float(np.clip(self.pick_at * (f / fopen) * (1 + rng.normal(0, 0.08)) * (1.15 if e.get('up') else 1.0), 0.03, 0.45))
            dl = at * P; di = int(dl); fr = dl - di
            ex = np.zeros(m + di + 2); ex[:m] += pulse; ex[di:di + m] -= pulse * (1 - fr); ex[di + 1:di + 1 + m] -= pulse * fr
            # a plucked string's travelling wave is a flat-topped pulse as long as the trip from the pick to the bridge and back
            # (strong low harmonics); the pick's edge adds the sharp part. Below about 450 Hz the first shapes the tone, above it the second.
            ex = ex + (2 * np.pi * 450.0 / SR) * np.cumsum(ex)
            e1 = min(n, k0 + len(ex)); exc[k0:e1] += ex[:e1 - k0]
        out = np.empty(n)
        LIB.string(_p(_c(f0)), _p(_c(t60)), _p(_c(alp)), _p(_c(exc)), _p(_c(pu)), _p(out), n, float(SR), 0.5 + 0.4 * rng.random(), 0.3)
        return out

    def render(self, events, seconds):
        n = int(seconds * SR); out = np.zeros(n)
        for s in range(6):
            ev = [e for e in events if e['s'] == s]
            if ev: out += self._string(s, ev, n) * (1.0 if self.wound[s] else 1.12)
        return out


# ---------------------------------------------------------------- amplifier and cabinet
IN_CAL = 0.64          # a hard-picked single string drives the first valve to its knee at drive_db = 0

def cab_ir(seed=1, low_res=100.0, low_q=1.3, peak_hz=2700.0, peak_db=3.0, top_hz=4800.0, ripple_db=2.2, mic_ms=0.0, n=2048):
    """Impulse response of a guitar speaker in a box, as heard by a close microphone. Minimum phase from a drawn curve."""
    rng = np.random.default_rng(seed); nfft = 16384
    f = np.fft.rfftfreq(nfft, 1 / SR); ff = np.maximum(f, 1.0)
    def bq(kind, fc, q=0.7071, g=0.0):
        sos = biquad(kind, fc, q, g); _, h = signal.sosfreqz(sos, worN=f, fs=SR); return 20 * np.log10(np.abs(h) + 1e-12)
    mag = bq('hp', low_res, low_q) + bq('peak', peak_hz, 0.9, peak_db) + bq('peak', 420.0, 1.0, -2.5) + bq('peak', 1150.0, 2.2, -2.0)
    mag += bq('lp', top_hz, 1.0) + bq('lp', top_hz * 1.25, 0.7) + bq('peak', 3900.0, 3.0, 1.0) + bq('peak', 180.0, 0.8, 2.5)
    # cone break-up: irregular ripple above about 900 Hz, a third of an octave wide and finer
    lg = np.log2(ff / 900.0); grid = np.arange(-1, 6, 1 / 9.0); rip = np.interp(lg, grid, rng.normal(0, ripple_db, len(grid)))
    grid2 = np.arange(-1, 6, 1 / 24.0); rip += np.interp(lg, grid2, rng.normal(0, ripple_db * 0.5, len(grid2)))
    mag += rip * np.clip(lg + 0.5, 0, 1)
    mag = np.maximum(mag, mag.max() - 70.0)
    # minimum phase by the cepstrum
    c = np.fft.irfft(mag / 20 * np.log(10)); w = np.zeros(nfft); w[0] = 1; w[1:nfft // 2] = 2; w[nfft // 2] = 1
    h = np.fft.irfft(np.exp(np.fft.rfft(c * w)))[:n].copy()
    # the floor and the back of the room: two faint, late copies at the microphone
    for ms, g in ((1.9 + mic_ms, -0.16), (4.7 + mic_ms * 1.7, 0.10)):
        k = int(ms * SR / 1000)
        if k < n: h[k:] += g * h[:n - k]
    h *= np.hanning(2 * n)[n:]
    return h / np.sqrt(np.sum(h ** 2))


def amp(x, drive_db=10.0, pickup_hz=3000.0, pickup_q=2.0, tight_hz=250.0, tight_db=-3.0, bias=0.18, low_db=7.0, mid_db=0.0, presence_db=3.0,
        power_drive_db=0.0, cab=None, os=4):
    """Guitar signal (mono) -> microphone signal (mono). drive_db: 0 = a hard chord only just bends the valves (clean),
    10 = crunch that cleans up as the chord dies, 20 = a singing lead, 30 = flat out."""
    x = eq(x, ('hp', 60, 0.7), ('peak', pickup_hz, pickup_q, 5.0), ('lp', pickup_hz * 1.5, 0.8))      # the coil, the cable
    x = x * IN_CAL                                         # the guitar's output level into the input: fixed, so drive_db means the same for every take
    x = eq(x, ('loshelf', tight_hz, 0.7, tight_db), ('hp', 80, 0.7))                                   # the bright channel: bass kept out of the valves
    sr = SR * os; y = signal.resample_poly(x, os, 1)
    out = np.empty_like(y)
    g = 10 ** (drive_db / 20)
    LIB.valve(_p(_c(y)), _p(out), len(y), float(sr), g ** 0.5, bias, -0.25, 0.012)
    y = eq(out, ('hp', 120, 0.7), ('lp', 7500, 0.7), sr=sr)                                           # coupling capacitor and stray capacitance
    out = np.empty_like(y)
    LIB.valve(_p(_c(-y)), _p(out), len(y), float(sr), g ** 0.5, bias * 0.7, -0.2, 0.012)
    y = eq(out, ('loshelf', 220, 0.7, low_db), ('peak', 650, 0.8, mid_db), ('hishelf', 3500, 0.7, presence_db), ('hp', 70, 0.7), sr=sr)   # tone controls
    out = np.empty_like(y)
    LIB.power(_p(_c(y)), _p(out), len(y), float(sr), 10 ** (power_drive_db / 20), 0.4, 0.004, 0.12)
    y = signal.resample_poly(out, 1, os)[:len(x)]
    if cab is not None: y = signal.fftconvolve(y, cab)[:len(x)]
    return y


def clean_amp(x, pickup_hz=3600.0, drive_db=0.0, cab=None, bright_db=3.0):
    """A clean combo: the same chain barely driven, an open-backed box."""
    return amp(x, drive_db=drive_db, pickup_hz=pickup_hz, pickup_q=2.4, tight_hz=200.0, tight_db=-2.0, bias=0.1, low_db=5.0, mid_db=-2.0, presence_db=bright_db,
               power_drive_db=-3.0, cab=cab)
