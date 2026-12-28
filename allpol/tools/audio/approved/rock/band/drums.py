"""Drum kit. A drum kit cannot be rebuilt honestly from equations, so this one is recorded hits: the kits inside
MuseScore_General_Full.sf2 (MIT licence), pulled out one hit at a time through fluidsynth (dry) at eight strengths,
then played by our own sampler so that the playing, not the sample set, carries the feel: ghost notes, a pocket
(the snare a few milliseconds late, the hat a little early), no two hits the same level, tuning or length, and the
damped, close, dead sound of a late-1970s studio kit (short tails, tuned down, tea-towel snare, no room).

The sample set has one recording per drum: strength changes its level and filter, not its recording. That is the
limit of this kit and it is stated in the report.
"""
import os, struct, subprocess, tempfile
import numpy as np
import soundfile as sf
from scipy import signal
from core import SR, eq, place, pan, HERE

SF2 = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
CACHE = os.path.join(os.path.dirname(HERE), 'cache', 'drumhits')
KEYS = dict(kick=36, snare=38, stick=37, hat=42, pedal=44, open=46, ride=51, bell=53, crash=49, tom1=48, tom2=45, tom3=41, tamb=54, shaker=70)
BRUSH = dict(tap=38, slap=40, swirl=39)          # GM brush kit (program 40)
LEVELS = [18, 34, 50, 66, 82, 98, 112, 126]
# peak of a strong hit of each drum against the kick, in dB (a judgement, made from how such kits were balanced; nobody here can hear it)
BALANCE = dict(kick=0, snare=0, stick=-5, hat=-5, pedal=-9, open=-5, ride=-7, bell=-7, crash=-4, tom1=-4, tom2=-4, tom3=-4, tamb=-14, shaker=-16,
               btap=-8, bslap=-7, bswirl=-12)


def _vlq(v):
    out = [v & 0x7F]; v >>= 7
    while v: out.insert(0, (v & 0x7F) | 0x80); v >>= 7
    return bytes(out)


def _midi(events, program):
    """events: (tick, key, vel, len_ticks) on channel 10; 480 ticks a beat at 120 bpm (so 960 ticks a second)."""
    evs = []
    for (tk, key, vel, ln) in events:
        evs.append((tk, bytes([0x99, key, vel]))); evs.append((tk + ln, bytes([0x89, key, 0])))
    evs.sort(key=lambda e: e[0]); data = b'\x00\xff\x51\x03\x07\xa1\x20' + b'\x00' + bytes([0xC9, program]); last = 0
    for tk, msg in evs: data += _vlq(tk - last) + msg; last = tk
    data += b'\x00\xff\x2f\x00'
    return b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(data)) + data


def _extract(program, keys, gap=2.5):
    os.makedirs(CACHE, exist_ok=True); out = {}
    evs = []; i = 0; order = []
    for name, key in keys.items():
        for lv in LEVELS:
            evs.append((int(i * gap * 960), key, lv, 400)); order.append((name, lv)); i += 1
    with tempfile.TemporaryDirectory() as td:
        mid = os.path.join(td, 'k.mid'); wav = os.path.join(td, 'k.wav'); open(mid, 'wb').write(_midi(evs, program))
        subprocess.check_call(['fluidsynth', '-ni', '-q', '-r', str(SR), '-g', '0.6', '-R', '0', '-C', '0', '-o', 'synth.polyphony=64',
                               '-F', wav, SF2, mid], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        x, sr = sf.read(wav)
    x = x.mean(1) if x.ndim > 1 else x
    for j, (name, lv) in enumerate(order):
        seg = x[int(j * gap * SR):int((j + 1) * gap * SR) - 200].copy()
        seg[-400:] *= np.linspace(1, 0, 400)
        out[f'{name}_{lv}'] = seg
    return out


def hits():
    f = os.path.join(CACHE, 'hits.npz')
    if not os.path.exists(f):
        d = _extract(0, KEYS); d.update({'b' + k: v for k, v in _extract(40, BRUSH).items()})
        os.makedirs(CACHE, exist_ok=True); np.savez(f, **d)
    d = dict(np.load(f))
    # level every drum against its own strong hit, then set the balance of the kit here, in one place
    for name, rel in BALANCE.items():
        ref = np.max(np.abs(d[f'{name}_98'])) + 1e-9
        for lv in LEVELS: d[f'{name}_{lv}'] = d[f'{name}_{lv}'] / ref * 10 ** (rel / 20)
    return d


# how each drum is treated to become a dead, close, late-1970s studio drum: (tune ratio, tail time s, eq bands, pan, bus)
TREAT = {
    'kick':  (0.94, 0.16, [('hp', 38, 0.8), ('peak', 62, 1.0, 1.0), ('peak', 320, 1.0, -6.0), ('peak', 3000, 1.0, 4.0), ('lp', 8000, 0.7)], 0.0),
    'snare': (0.88, 0.14, [('hp', 110, 0.7), ('peak', 190, 1.0, 2.0), ('peak', 900, 1.2, -2.0), ('peak', 5000, 0.9, 3.5), ('lp', 10000, 0.7)], 0.04),
    'stick': (1.0, 0.10, [('hp', 250, 0.7), ('lp', 7000, 0.7)], 0.04),
    'hat':   (1.03, 0.07, [('hp', 500, 0.7), ('hishelf', 6000, 0.7, 3.0), ('lp', 14000, 0.7)], -0.28),
    'pedal': (1.03, 0.06, [('hp', 500, 0.7), ('lp', 10000, 0.7)], -0.28),
    'open':  (1.03, 0.35, [('hp', 500, 0.7), ('hishelf', 6000, 0.7, 3.0), ('lp', 14000, 0.7)], -0.28),
    'ride':  (1.0, 1.6, [('hp', 350, 0.7), ('lp', 13000, 0.7)], 0.35),
    'bell':  (1.0, 1.2, [('hp', 350, 0.7), ('lp', 10000, 0.7)], 0.35),
    'crash': (0.97, 1.4, [('hp', 300, 0.7), ('lp', 13000, 0.7)], -0.4),
    'tom1':  (0.92, 0.22, [('hp', 80, 0.7), ('peak', 400, 1.0, -4.0), ('lp', 6000, 0.7)], -0.3),
    'tom2':  (0.92, 0.26, [('hp', 70, 0.7), ('peak', 400, 1.0, -4.0), ('lp', 6000, 0.7)], 0.1),
    'tom3':  (0.92, 0.30, [('hp', 55, 0.7), ('peak', 350, 1.0, -4.0), ('lp', 5500, 0.7)], 0.4),
    'tamb':  (1.0, 0.15, [('hp', 1200, 0.7), ('lp', 11000, 0.7)], 0.5),
    'shaker': (1.0, 0.10, [('hp', 1500, 0.7), ('lp', 11000, 0.7)], 0.5),
    'btap':  (0.95, 0.20, [('hp', 150, 0.7), ('lp', 9000, 0.7)], 0.05),
    'bslap': (0.95, 0.25, [('hp', 150, 0.7), ('lp', 9000, 0.7)], 0.05),
    'bswirl': (0.95, 0.9, [('hp', 200, 0.7), ('lp', 8000, 0.7)], 0.05),
}
# the pocket: how many milliseconds each limb sits behind (+) or ahead of (-) the click, and how unsteady it is
POCKET = {'kick': (1.0, 2.5), 'snare': (9.0, 3.0), 'stick': (7.0, 3.0), 'hat': (-3.0, 3.5), 'pedal': (0.0, 3.0), 'open': (-3.0, 3.5),
          'ride': (-2.0, 3.5), 'bell': (-2.0, 3.5), 'crash': (0.0, 3.0), 'tom1': (4.0, 4.0), 'tom2': (5.0, 4.0), 'tom3': (6.0, 4.0),
          'tamb': (2.0, 5.0), 'shaker': (0.0, 5.0), 'btap': (4.0, 5.0), 'bslap': (8.0, 4.0), 'bswirl': (-10.0, 8.0)}


class DrumKit:
    def __init__(self, seed=41, dead=True, pocket=True):
        self.rng = np.random.default_rng(seed); self.h = hits(); self.dead = dead; self.pocket = pocket

    def _hit(self, name, vel):
        """vel 0..1. Blend the two nearest strengths, vary tuning and level slightly, shorten the tail."""
        rng = self.rng; v = float(np.clip(vel * (1 + rng.normal(0, 0.05)), 0.03, 1.0)) * 127
        lv = np.array(LEVELS); j = int(np.clip(np.searchsorted(lv, v), 1, len(lv) - 1)); a = float(np.clip((v - lv[j - 1]) / (lv[j] - lv[j - 1]), 0, 1))
        x = (1 - a) * self.h[f'{name}_{lv[j - 1]}'] + a * self.h[f'{name}_{lv[j]}']
        tune, tail, bands, _ = TREAT[name]
        if not self.dead: tune, tail = 1.0, 5.0
        r = tune * 2 ** (rng.normal(0, 4.0) / 1200.0)                      # each stroke lands on a slightly different spot of the head
        m = int(len(x) / r); x = np.interp(np.arange(m) * r, np.arange(len(x)), x)
        t = np.arange(len(x)) / SR
        x = x * np.exp(-np.maximum(0, t - 0.03) / (tail * (1 + rng.normal(0, 0.08))))
        if self.dead: x = eq(x, *bands)
        # brightness follows strength a little more than the sample set gives
        if name in ('hat', 'snare', 'ride', 'open', 'pedal', 'btap'): x = eq(x, ('hishelf', 4000, 0.7, -5.0 * (1 - vel)))
        return x

    def render(self, hits_, seconds):
        """hits_: (start_s, name, vel 0..1). Returns dict of stereo buses: kick, snare, cymbals (hats, ride, crash), toms."""
        n = int(seconds * SR)
        bus = {b: np.zeros((n, 2)) for b in ('kick', 'snare', 'hats', 'toms')}
        which = lambda nm: 'kick' if nm == 'kick' else 'snare' if nm in ('snare', 'stick', 'btap', 'bslap', 'bswirl') else 'toms' if nm.startswith('tom') else 'hats'
        last_hat_end = None
        for (t0, name, vel) in sorted(hits_):
            lag, jit = POCKET[name] if self.pocket else (0.0, 0.0)
            t1 = t0 + (lag + self.rng.normal(0, jit)) / 1000.0
            x = self._hit(name, vel)
            place(bus[which(name)], pan(x, TREAT[name][3]), t1 * SR)
        return bus
