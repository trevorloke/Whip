"""Common parts of the round-two French-Canadian pieces: a small tune notation, the clock, MIDI stems through
fluidsynth, the mixing desk, the room and the master.

Tunes are written the way fiddle tunes are written down (a subset of ABC notation), because that is the notation the
idiom lives in:  C D E F G A B c d e f g a b c' ...  (C = middle C, c = the C above, c' the next), a number after a
note multiplies its length, /2 halves it, z is a rest, "D" sets the chord from here on, {g} is a cut (a grace note
flicked before the next note), ~ asks for a roll, (3abc is a triplet, ( ... ) is a slur (one bow, one bellows),
! marks an accent on the next note, ^ sharp, = natural, _ flat. Bar lines are for the reader only.
The unit length and the key signature are given to parse().

numpy and scipy; fluidsynth for the sampled instruments.
"""
import sys, os, re, math, random, struct, subprocess, hashlib, json, wave
sys.dont_write_bytecode = True
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SF = dict(
    musescore='/usr/share/sounds/sf2/MuseScore_General_Full.sf2',
    fluid='/usr/share/sounds/sf2/FluidR3_GM.sf2',
    upright=os.path.join(ROOT, 'dl/fp-upright/UprightPianoKW-SF2-20220221/UprightPianoKW-20220221.sf2'),
    nylon=os.path.join(ROOT, 'dl/fp-guitar/SpanishClassicalGuitar-SF2-20190618/SpanishClassicalGuitar-20190618.sf2'),
)

# ---------------------------------------------------------------------------------------------- notation
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
KEYSIG = {'C': {}, 'Am': {}, 'G': {'F': 1}, 'Em': {'F': 1}, 'D': {'F': 1, 'C': 1}, 'Bm': {'F': 1, 'C': 1},
          'A': {'F': 1, 'C': 1, 'G': 1}, 'F': {'B': -1}, 'Dm': {'B': -1}}

def name_to_midi(p):
    """'F#4', 'Bb2' -> MIDI number (C4 = 60)."""
    if isinstance(p, int): return p
    n = NOTE[p[0]]; i = 1
    while p[i] in '#b': n += 1 if p[i] == '#' else -1; i += 1
    return 12 * (int(p[i:]) + 1) + n

TOKEN = re.compile(r'''
    (?P<chord>"[^"]*") | (?P<grace>\{[^}]*\}) | (?P<trip>\(3) | (?P<so>\() | (?P<sc>\)) | (?P<roll>~) | (?P<acc>!) |
    (?P<note>[\^=_]?[A-Ga-gz][,']*\d*(?:/\d*)?) | (?P<bar>[|:\]\[]+) | (?P<ws>\s+)''', re.X)
NOTE_RE = re.compile(r"([\^=_]?)([A-Ga-gz])([,']*)(\d*)(/\d*)?")

def _pitch(tok, sig, bar_acc):
    acc, letter, octs = tok
    up = letter.upper(); p = 60 + NOTE[up] + (12 if letter.islower() else 0) + 12 * octs.count("'") - 12 * octs.count(',')
    if acc: bar_acc[(up, p // 12)] = {'^': 1, '_': -1, '=': 0}[acc]
    a = bar_acc.get((up, p // 12), sig.get(up, 0))
    return p + a

def parse(abc, key='D', unit=0.5, start=0.0):
    """-> (notes, chords, end). notes: dicts with b (beat), d (beats), p (MIDI), grace [MIDI], slur (joined to the
    note before), roll, accent, trip. chords: [(beat, name)]. `unit` is the length of an unmarked note in beats."""
    sig = KEYSIG[key]; notes = []; chords = []; t = float(start)
    slur = False; first_in_slur = False; trip = 0; grace = []; roll = False; accent = False; bar_acc = {}
    pos = 0
    while pos < len(abc):
        m = TOKEN.match(abc, pos)
        if not m: raise ValueError(f'cannot read tune at: {abc[pos:pos + 20]!r}')
        pos = m.end(); k = m.lastgroup; s = m.group(k)
        if k == 'chord': chords.append((t, s[1:-1]))
        elif k == 'grace':
            grace = [_pitch(g.groups()[:3], sig, bar_acc) for g in NOTE_RE.finditer(s[1:-1])]
        elif k == 'trip': trip = 3
        elif k == 'so': slur = True; first_in_slur = True
        elif k == 'sc': slur = False
        elif k == 'roll': roll = True
        elif k == 'acc': accent = True
        elif k == 'bar': bar_acc = {}
        elif k == 'note':
            g = NOTE_RE.match(s).groups()
            d = unit * (int(g[3]) if g[3] else 1)
            if g[4]: d /= (int(g[4][1:]) if len(g[4]) > 1 else 2)
            if trip: d *= 2.0 / 3.0; trip -= 1; tr = True
            else: tr = False
            if g[1] != 'z':
                notes.append(dict(b=t, d=d, p=_pitch(g[:3], sig, bar_acc), grace=grace, slur=(slur and not first_in_slur),
                                  roll=roll, accent=accent, trip=tr))
                first_in_slur = False
            grace = []; roll = False; accent = False
            t += d
    return notes, chords, t

def shift(notes, beats=0.0, semis=0):
    return [dict(n, b=n['b'] + beats, p=n['p'] + semis, grace=[g + semis for g in n['grace']]) for n in notes]

# ---------------------------------------------------------------------------------------------- the clock
class Clock:
    """Beats to seconds through a tempo map [(beat, bpm), ...] (linear between points), plus a slow wander of the
    kind a band's time has (1/f-like, a fraction of a per cent), fixed by the seed."""
    def __init__(self, tempo, preroll=0.3, wander=0.004, seed=1, grid=0.25, end=2000.0):
        self.tempo = sorted(tempo); self.preroll = preroll
        rng = np.random.default_rng(seed); n = int(end / grid) + 2
        w = np.zeros(n)
        for tau in (8, 32, 128):                       # three slow random walks pulled back to zero
            a = math.exp(-grid / tau); x = 0.0; e = rng.standard_normal(n) * math.sqrt(1 - a * a)
            for i in range(n): x = a * x + e[i]; w[i] += x
        self.w = wander * w / 1.7; self.grid = grid
        bpm = np.array([self._bpm(i * grid) for i in range(n)]) * (1 + self.w)
        self.cum = np.concatenate([[0.0], np.cumsum(grid * 60.0 / bpm)])
    def _bpm(self, b):
        pts = self.tempo
        if b <= pts[0][0]: return pts[0][1]
        for (b0, v0), (b1, v1) in zip(pts, pts[1:]):
            if b0 <= b <= b1: return v0 if b1 == b0 else v0 + (v1 - v0) * (b - b0) / (b1 - b0)
        return pts[-1][1]
    def __call__(self, beat):
        x = max(0.0, beat) / self.grid; i = int(x); f = x - i
        return self.preroll + self.cum[i] + f * (self.cum[i + 1] - self.cum[i]) + min(0.0, beat) * 60.0 / self.tempo[0][1]

# ---------------------------------------------------------------------------------------------- MIDI stems
def _vlq(n):
    out = [n & 0x7F]; n >>= 7
    while n: out.append((n & 0x7F) | 0x80); n >>= 7
    return bytes(reversed(out))

def write_midi(path, events):
    """events: [(seconds, bytes)]. One tick is one millisecond."""
    order = lambda e: (round(e[0] * 1000), 0 if e[1][0] & 0xF0 in (0xB0, 0xC0, 0xE0) else (1 if e[1][0] & 0xF0 == 0x80 else 2))
    trk = bytearray(b'\x00\xff\x51\x03' + (1000000).to_bytes(3, 'big')); last = 0
    for t, data in sorted(events, key=order):
        tick = max(last, int(round(t * 1000))); trk += _vlq(tick - last) + data; last = tick
    trk += b'\x00\xff\x2f\x00'
    with open(path, 'wb') as f:
        f.write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 1000) + b'MTrk' + struct.pack('>I', len(trk)) + bytes(trk))

def fluid_stem(work, name, sf, played, total_s, program=0, bank=0, pedal=(), gain=0.5):
    """played: [(on_s, off_s, midi, velocity)] already humanised. A key has one string: a note that is struck again
    while it sounds is lifted first. -> stereo float array of total_s seconds (dry: no soundfont reverb or chorus)."""
    os.makedirs(work, exist_ok=True)
    ev = [(0.0, bytes([0xB0, 0, bank])), (0.0, bytes([0xC0, program])), (0.0, bytes([0xB0, 7, 100])), (0.0, bytes([0xB0, 10, 64]))]
    last = {}
    notes = sorted([list(n) for n in played])
    for n in notes:
        prev = last.get(n[2])
        if prev is not None and prev[1] > n[0] - 0.012: prev[1] = max(prev[0] + 0.03, n[0] - 0.012)
        last[n[2]] = n
    for on, off, p, v in notes:
        ev.append((max(0.0, on), bytes([0x90, int(p), int(max(1, min(127, round(v))))])))
        ev.append((max(on + 0.03, off), bytes([0x80, int(p), 0])))
    for t, down in pedal: ev.append((max(0.0, t), bytes([0xB0, 64, 127 if down else 0])))
    ev.append((total_s, bytes([0xB0, 123, 0])))
    mid = os.path.join(work, name + '.mid'); wav = os.path.join(work, name + '.wav'); write_midi(mid, ev)
    tag = hashlib.sha256(open(mid, 'rb').read() + f'|{sf}|{os.path.getsize(sf)}|{gain}'.encode()).hexdigest()
    if not (os.path.exists(wav) and os.path.exists(wav + '.tag') and open(wav + '.tag').read() == tag):
        r = subprocess.run(['fluidsynth', '-ni', '-q', '-g', str(gain), '-R', '0', '-C', '0', '-r', str(SR), '-O', 'float', '-T', 'wav',
                            '-o', 'synth.polyphony=256', '-o', f'synth.sample-rate={SR}', '-F', wav, sf, mid], capture_output=True, text=True)
        if r.returncode != 0: raise RuntimeError('fluidsynth: ' + r.stderr[-400:])
        open(wav + '.tag', 'w').write(tag)
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter('ignore'); sr, x = wavfile.read(wav)
    x = x.astype(np.float64); n = int(total_s * SR)
    if x.ndim == 1: x = np.stack([x, x], 1)
    x = x[:n]; return np.vstack([x, np.zeros((n - len(x), 2))])

# ---------------------------------------------------------------------------------------------- desk, room, master
def stereo(x):
    return x if x.ndim == 2 else np.stack([x, x], 1)

def place(x, pan=0.0, width=1.0):
    """Mid/side width, then constant-power balance. pan -1 (left) .. +1 (right)."""
    x = stereo(x); m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2 * width
    l, r = m + s, m - s; a = (pan + 1) * np.pi / 4
    return np.stack([l * np.cos(a) * np.sqrt(2), r * np.sin(a) * np.sqrt(2)], 1)

def eq(x, lowcut=0, highcut=0, shelves=(), bells=()):
    """shelves: [(hz, db)] first-order, positive hz lifts above, negative hz below. bells: [(hz, db, q)]."""
    if lowcut: x = signal.sosfilt(signal.butter(2, lowcut, 'high', fs=SR, output='sos'), x, axis=0)
    if highcut: x = signal.sosfilt(signal.butter(2, highcut, 'low', fs=SR, output='sos'), x, axis=0)
    for hz, db in shelves:
        part = signal.sosfilt(signal.butter(1, abs(hz), 'high' if hz > 0 else 'low', fs=SR, output='sos'), x, axis=0)
        x = x + (10 ** (db / 20) - 1) * part
    for hz, db, q in bells:
        b, a = signal.iirpeak(hz, q, fs=SR); x = x + (10 ** (db / 20) - 1) * signal.lfilter(b, a, x, axis=0)
    return x

def room_ir(rt60=0.7, predelay_ms=6, seed=11, bright=0.6, early=14, early_span_ms=45, size=1.0):
    """A small wooden room (a kitchen, a parish hall, a café), made from noise: many early reflections close together,
    then a short tail that loses its treble faster. Each side has its own reflections."""
    rng = np.random.default_rng(seed); n = int(SR * rt60 * 1.8); t = np.arange(n) / SR
    bands = [(None, 250, rt60 * 1.15, 0.8), (250, 1000, rt60, 1.0), (1000, 4000, rt60 * 0.85, 0.9), (4000, None, rt60 * bright, 0.55)]
    ir = np.zeros((n, 2))
    for ch in range(2):
        noise = rng.standard_normal(n)
        for lo, hi, rt, g in bands:
            if lo is None: sos = signal.butter(2, hi, 'low', fs=SR, output='sos')
            elif hi is None: sos = signal.butter(2, lo, 'high', fs=SR, output='sos')
            else: sos = signal.butter(2, [lo, hi], 'band', fs=SR, output='sos')
            ir[:, ch] += g * signal.sosfilt(sos, noise) * np.exp(-6.908 * t / rt)
    ir *= (1 - np.exp(-t / (0.012 * size)))[:, None]
    for ch in range(2):
        for k in range(early):
            d = int(SR * (0.003 + early_span_ms / 1000 * size * (k + rng.uniform(0, 0.9)) / early))
            ir[d, ch] += (0.7 * (0.86 ** k)) * rng.choice([-1, 1]) * 7.0
    pd = int(SR * predelay_ms / 1000); ir = np.vstack([np.zeros((pd, 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))[None, :]

def ebur128(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    out = r.stderr; s = out[out.rfind('Summary:'):]
    g = lambda k: float(re.search(k + r':\s*(-?[\d.]+|-inf)', s).group(1).replace('-inf', '-99'))
    return dict(I=g(r'I'), LRA=g(r'LRA'), TP=g(r'Peak'))

def limiter(x, ceiling_db, lookahead_ms=5.0, release_ms=120.0):
    """Look-ahead peak limiter on the 4x oversampled peak envelope; one gain for both channels."""
    from scipy.ndimage import minimum_filter1d
    ceil = 10 ** (ceiling_db / 20)
    up = signal.resample_poly(x, 4, 1, axis=0)
    pk = np.abs(up).max(1)[:len(x) * 4].reshape(-1, 4).max(1)
    want = np.minimum(1.0, ceil / np.maximum(pk, 1e-9)); la = int(SR * lookahead_ms / 1000)
    g = minimum_filter1d(want, size=2 * la + 1)
    a = math.exp(-1.0 / (SR * release_ms / 1000)); out = np.empty_like(g); cur = 1.0
    for i in range(len(g)):
        cur = g[i] if g[i] < cur else a * cur + (1 - a) * g[i]
        out[i] = cur
    out = np.minimum(signal.filtfilt(np.ones(la) / la, [1.0], out), g)
    return x * out[:, None], float(20 * np.log10(out.min()))

def write_wav(path, x, bits=24):
    x = np.clip(x, -1, 1)
    if bits == 24:
        i = np.round(x * (2 ** 23 - 1)).astype('<i4'); a = np.frombuffer(i.tobytes(), dtype=np.uint8).reshape(-1, 4)[:, :3].tobytes()
        with wave.open(path, 'wb') as w: w.setnchannels(x.shape[1]); w.setsampwidth(3); w.setframerate(SR); w.writeframes(a)
    else:
        wavfile.write(path, SR, (x * 32767).astype('<i2'))

class Desk:
    """Every instrument arrives dry. The desk places it, sends some of it to the one room, and keeps the stems so
    that each can be looked at alone."""
    def __init__(self, total_s):
        self.n = int(total_s * SR); self.dry = np.zeros((self.n, 2)); self.bus = np.zeros((self.n, 2)); self.levels = {}; self.stems = {}
    def add(self, name, x, gain_db=0.0, pan=0.0, width=1.0, send_db=-10.0, keep=True, **eqargs):
        x = stereo(np.asarray(x, dtype=np.float64))[:self.n]; x = np.vstack([x, np.zeros((self.n - len(x), 2))])
        x = eq(x, **eqargs) if eqargs else x
        x = place(x, pan, width) * 10 ** (gain_db / 20)
        self.levels[name] = round(float(10 * np.log10(np.mean(x ** 2) + 1e-12)), 1)
        if keep: self.stems[name] = x
        self.dry += x; self.bus += x * 10 ** (send_db / 20)
    def mix(self, room=None, wet_db=-3.0, shelves=(), glue=None):
        room = room if room is not None else room_ir()
        wet = np.stack([signal.fftconvolve(self.bus[:, c], room[:, c])[:self.n] for c in range(2)], 1) * 10 ** (wet_db / 20)
        mix = self.dry + wet
        self.wet_minus_dry = float(10 * np.log10((wet ** 2).mean() / ((self.dry ** 2).mean() + 1e-20) + 1e-20))
        mix = eq(mix, lowcut=30, shelves=shelves)
        if glue:                                        # a gentle bus compressor: slow, a couple of dB at the loud spots
            thr, ratio = glue; env = np.sqrt(signal.sosfiltfilt(signal.butter(1, 6, 'low', fs=SR, output='sos'), (mix ** 2).mean(1)).clip(1e-12))
            live = env[env > env.max() * 0.02]; ref = np.percentile(live, 90) * 10 ** (thr / 20); over = np.maximum(env / ref, 1.0); mix = mix * (over ** (1 / ratio - 1))[:, None]
        return mix

def master(mix, path, lufs=-16.0, ceiling=-1.6, tail_fade=0.25):
    """Loudness target, look-ahead limiter, trim to where the room has finished, short fades. -> measurements."""
    f = int(0.008 * SR); mix = mix.copy(); mix[:f] *= np.linspace(0, 1, f)[:, None]
    tmp = path + '.pre.wav'; pk = np.abs(mix).max(); write_wav(tmp, mix / max(1.0, pk * 1.02))
    m0 = ebur128(tmp); m0['I'] += 20 * np.log10(max(1.0, pk * 1.02)); os.remove(tmp)
    gain = lufs - m0['I']; red = 0.0
    out = mix * 10 ** (gain / 20)
    for _ in range(3):                                  # the limiter takes a little loudness away: make it up and go again
        lim, red = limiter(out, ceiling)
        w = int(SR * 0.05); e = (lim[:len(lim) // w * w].reshape(-1, w, 2) ** 2).mean((1, 2)); live = np.nonzero(e > 10 ** -7.0)[0]
        cut = min(len(lim), (live[-1] + 1) * w + int(0.25 * SR)) if len(live) else len(lim)
        fin = lim[:cut].copy(); fo = int(tail_fade * SR); fin[-fo:] *= np.linspace(1, 0, fo)[:, None]
        write_wav(path, fin, 24); m1 = ebur128(path)
        if abs(m1['I'] - lufs) < 0.15: break
        out = out * 10 ** ((lufs - m1['I']) / 20)
    return dict(premaster=m0, gain_db=round(gain, 2), limiter_max_reduction_db=round(red, 2), master=m1, seconds=round(len(fin) / SR, 3))

# ---------------------------------------------------------------------------------------------- small helpers
def env_ad(n, a_s, r_s):
    """A plain attack / release window over n samples (raised cosine at both ends)."""
    e = np.ones(n); a = min(n // 2, max(2, int(a_s * SR))); r = min(n - a, max(2, int(r_s * SR)))
    e[:a] = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, a)); e[n - r:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, r))
    return e

def addto(out, x, t):
    """Mix x into out starting at t seconds."""
    i = int(round(t * SR))
    if i < 0: x = x[-i:]; i = 0
    j = min(len(out), i + len(x))
    if j > i: out[i:j] += x[:j - i]

# ---------------------------------------------------------------------------------------------- sampled strings
_KEYMAPS = {}
def key_fix(name, p):
    """Velocity steps that bring key p of a measured sample set to the set's median loudness (tools/data/<name>_keymap.json,
    made by keymap.py). The FreePats guitar was recorded a note at a time and some notes came out 5 dB apart."""
    if name not in _KEYMAPS:
        d = json.load(open(os.path.join(HERE, 'data', name + '_keymap.json'))); lv = {int(k): v[0] for k, v in d.items()}
        med = float(np.median(list(lv.values()))); _KEYMAPS[name] = {k: max(-6.0, min(6.0, med - v)) for k, v in lv.items()}
    return _KEYMAPS[name].get(int(p), 0.0) / 0.26

def nylon_stem(work, name, played, total_s, split=58):
    """A nylon-string guitar from the FreePats Spanish guitar (one recording per note, one loudness). The player's
    touch is put back: every key is first evened, then soft notes go through a darker path than loud ones, as a
    softer pluck with the flesh of the finger is darker than a hard one with the nail."""
    fixed = [(on, off, p, max(8, min(127, v + key_fix('nylon', p)))) for on, off, p, v in played]
    soft = [n for n in fixed if n[3] < split]; loud = [n for n in fixed if n[3] >= split]
    out = np.zeros((int(total_s * SR), 2))
    if soft: out += eq(fluid_stem(work, name + '_soft', SF['nylon'], soft, total_s, gain=0.8), highcut=5500)
    if loud: out += eq(fluid_stem(work, name + '_loud', SF['nylon'], loud, total_s, gain=0.8), shelves=[(1800, 4.0)], highcut=10000)
    return out

def steel_stem(work, name, played, total_s):
    """A steel-string acoustic guitar from MuseScore General (it has soft and hard plucks of its own). Keys evened first."""
    fixed = [(on, off, p, max(8, min(127, v + key_fix('steel', p)))) for on, off, p, v in played]
    return fluid_stem(work, name, SF['musescore'], fixed, total_s, program=25, gain=0.8)
