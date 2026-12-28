#!/usr/bin/python3.12
"""Score -> stems (fluidsynth, dry) -> seating (pan, width, tone) -> one hall (convolution reverb with a
synthesised impulse response) -> bus tone -> loudness target -> true-peak limiter -> WAV master.

Usage: render.py SCORE_MODULE.py OUT_DIR [--lufs -18] [--tp -2.0] [--no-synth]

Stems are kept in OUT_DIR/stems/<id>/ and reused when the part's MIDI and soundfont have not changed, so a change
to the mix alone (levels, seating, hall, shelves) needs no synthesis. --no-synth refuses to run fluidsynth at all.

The score module defines ID, build() returning (Score, end_beat, meta) where meta has loop_beats (or None),
tail_s, an optional hall dict(rt60=..., wet_db=..., bright=...) and optional shelves [(hz, db), ...].
OUT_DIR receives <id>.wav (24-bit master) and <id>.render.json (the facts of this render: lengths, levels,
the soundfont files with their sha256, tool versions). Nothing here is committed: masters and stems stay
outside the repository, the encoded cue and its record are what ship (see build.sh).

Needs /usr/bin/python3.12 with numpy and scipy, fluidsynth, ffmpeg and the soundfonts named in SF below.
"""
import sys, os, subprocess, json, importlib.util, re, wave, hashlib
sys.dont_write_bytecode = True
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import scipy
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d

SR = 44100
SF = {
    'musescore': os.environ.get('ALLPOL_SF_MUSESCORE', '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'),
    'fluid': os.environ.get('ALLPOL_SF_FLUID', '/usr/share/sounds/sf2/FluidR3_GM.sf2'),
    'salamander': os.environ.get('SALAMANDER_SF2', '/home/user/realism-work/research/downloads/salamander-sf2/SalamanderGrandPiano-SF2-V3+20200602/SalamanderGrandPiano-V3+20200602.sf2'),
}
# What each sample set is, for the record. Licences are quoted from the files themselves (the INFO chunk
# of the two system soundfonts, the readme shipped with Salamander).
SAMPLE_SETS = {
    'musescore': dict(name='MuseScore General (MuseScore_General_Full.sf2, v0.2.1)', author='S. Christian Collins, Michael Cowgill, Frank Wen and others',
                      source='Debian package musescore-general-soundfont-lossless 0.2.1-1', licence='MIT',
                      licence_note='MIT; its ensemble strings are from Versilian Studios Chamber Orchestra 2 Community Edition (CC0) and some parts are public domain, as its own notes say'),
    'fluid': dict(name='Fluid R3 GM (FluidR3_GM.sf2)', author='Frank Wen', source='Debian package fluid-soundfont-gm 3.1', licence='MIT', licence_note='MIT'),
    'salamander': dict(name='Salamander Grand Piano V3+20200602 (SF2 by FreePats)', author='Alexander Holm',
                       source='https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPiano-SF2-V3+20200602.tar.xz', licence='CC BY',
                       licence_note='Creative Commons Attribution 3.0 (http://creativecommons.org/licenses/by/3.0/)'),
}

SAMPLE_SETS['tine'] = dict(name='Modelled tine electric piano (no samples)', author='made on this build (music/period/band/ep.py, copied to tools/tine/)',
                           source='tools/tine/ep.py', licence='own work', licence_note='computed from a description of the instrument; nothing outside is used')

def notes_from_events(ev, ch=0):
    """(start_s, dur_s, midi, vel 0..1) from a part's MIDI events."""
    on = {}; out = []
    for t, d in ev:
        st = d[0] & 0xF0
        if st == 0x90 and d[2] > 0: on[d[1]] = (t, d[2])
        elif st == 0x80 or (st == 0x90 and d[2] == 0):
            if d[1] in on: t0, v = on.pop(d[1]); out.append((t0, max(0.03, t - t0), d[1], v / 127.0))
    return sorted(out)

def tine_stem(score, part, end_beat, tail, wav):
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tine')
    if here not in sys.path: sys.path.insert(0, here)
    import ep
    kw = dict(seed=11, tremolo_hz=5.2, tremolo_depth=0.35, drive=1.6, bright_db=6.0); kw.update(getattr(part, 'synth_args', None) or {})
    notes = notes_from_events(score.events(part, end_beat, tail))
    x = ep.TinePiano(**kw).render(notes, score.seconds(end_beat) + tail)
    x = x / 6.0             # into the same range as the soundfont stems
    wavfile.write(wav, SR, x.astype(np.float32))

def leslie(x, slow_hz=0.75, fast_hz=6.6, switch=(), drive=1.4):
    """A rotating speaker: the treble horn and the bass rotor turn at slightly different speeds; each gives a
    wobble in loudness and in pitch (the horn moves towards and away from the listener), out of phase left and right.
    switch: [(second, 'fast' or 'slow')]; the rotors take a second or so to change speed."""
    n = len(x); m = x.mean(1); m = np.tanh(drive * m) / drive
    t = np.arange(n) / SR
    target = np.full(n, slow_hz)
    for sec, what in sorted(switch): target[int(sec * SR):] = fast_hz if what == 'fast' else slow_hz
    a = np.exp(-1.0 / (0.8 * SR)); rate = signal.lfilter([1 - a], [1, -a], target, zi=[target[0] * a])[0]
    ph = 2 * np.pi * np.cumsum(rate) / SR
    lo = signal.sosfilt(signal.butter(2, 800, 'low', fs=SR, output='sos'), m); hi = m - lo
    out = np.zeros((n, 2))
    for c, off in ((0, 0.0), (1, np.pi / 2)):
        d = 0.00035 * (1 + np.sin(ph + off)) * SR                      # horn: up to 0.7 ms of path change
        pos = np.arange(n) - d; h = np.interp(pos, np.arange(n), hi)
        out[:, c] = h * (1 + 0.38 * np.sin(ph + off + 1.2)) + lo * (1 + 0.16 * np.sin(0.86 * ph + off))
    return signal.sosfilt(signal.butter(2, 5200, 'low', fs=SR, output='sos'), out, axis=0)

def amp(x, drive=1.8, cut=4800, mid_db=3.0):
    """A small guitar amplifier: soft clipping, a mid hump, the speaker's roll-off."""
    y = np.tanh(drive * x * 4) / (drive * 4)
    b = signal.sosfilt(signal.butter(1, [500, 2200], 'band', fs=SR, output='sos'), y, axis=0)
    y = y + (10 ** (mid_db / 20) - 1) * b
    return signal.sosfilt(signal.butter(2, cut, 'low', fs=SR, output='sos'), signal.sosfilt(signal.butter(2, 85, 'high', fs=SR, output='sos'), y, axis=0), axis=0)

def motor(x, hz=4.6, depth=0.14):
    """Vibraphone motor: the discs in the resonators turn slowly; loudness wobbles, a little apart left and right."""
    t = np.arange(len(x)) / SR
    return np.stack([x[:, 0] * (1 - depth * 0.5 * (1 + np.sin(2 * np.pi * hz * t))), x[:, 1] * (1 - depth * 0.5 * (1 + np.sin(2 * np.pi * hz * t + 1.1)))], 1)

FX = dict(leslie=leslie, amp=amp, motor=motor)

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0: raise RuntimeError(f'{cmd[0]} failed: {r.stderr[-600:]}')
    return r.stderr + r.stdout

def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 22), b''): h.update(b)
    return h.hexdigest()

def versions():
    first = lambda cmd: (subprocess.run(cmd, capture_output=True, text=True).stdout or '').strip().splitlines()[0:1]
    v = dict(python='%d.%d.%d' % sys.version_info[:3], numpy=np.__version__, scipy=scipy.__version__)
    f = first(['fluidsynth', '--version']); v['fluidsynth'] = re.sub(r'^.*version\s+', '', f[0]) if f else None
    f = first(['ffmpeg', '-version']); v['ffmpeg'] = f[0].split()[2] if f else None
    f = first(['lame', '--version']); m = re.search(r'version\s+([\d.]+)', f[0]) if f else None; v['lame'] = m.group(1) if m else None
    return v

def fluid(sf2, mid, wav):
    # dry: the soundfont's own reverb and chorus are off, the hall is added once for everyone
    run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-R', '0', '-C', '0', '-r', str(SR), '-O', 'float', '-T', 'wav',
         '-o', 'synth.polyphony=512', '-o', 'synth.sample-rate=%d' % SR, '-F', wav, sf2, mid])

def load(path):
    sr, x = wavfile.read(path)
    assert sr == SR, sr
    if x.dtype != np.float32 and x.dtype != np.float64: x = x.astype(np.float64) / np.iinfo(x.dtype).max
    x = x.astype(np.float64)
    return x if x.ndim == 2 else np.stack([x, x], 1)

def hall_ir(rt60=2.1, predelay_ms=22, seed=7, length_s=None, bright=0.45):
    """A concert-hall impulse response made from noise: a few early reflections, then a diffuse tail whose
    decay is shorter in the treble (air and seats absorb it) and longer in the low mids."""
    rng = np.random.default_rng(seed)
    n = int(SR * (length_s or rt60 * 1.6))
    t = np.arange(n) / SR
    bands = [(None, 250, rt60 * 1.10, 0.9), (250, 1000, rt60, 1.0), (1000, 4000, rt60 * 0.78, 0.8), (4000, None, rt60 * bright, 0.5)]
    ir = np.zeros((n, 2))
    for ch in range(2):
        noise = rng.standard_normal(n)
        for lo, hi, rt, g in bands:
            if lo is None: sos = signal.butter(2, hi, 'low', fs=SR, output='sos')
            elif hi is None: sos = signal.butter(2, lo, 'high', fs=SR, output='sos')
            else: sos = signal.butter(2, [lo, hi], 'band', fs=SR, output='sos')
            ir[:, ch] += g * signal.sosfilt(sos, noise) * np.exp(-6.908 * t / rt)
    # the tail builds over the first 60 ms rather than starting at full density
    ir *= (1 - np.exp(-t / 0.035))[:, None]
    # early reflections: sparse, different on each side
    for ch in range(2):
        for k in range(9):
            d = int(SR * (0.007 + 0.011 * k + rng.uniform(0, 0.006)))
            ir[d, ch] += (0.55 * (0.78 ** k)) * rng.choice([-1, 1]) * 6.0
    pd = int(SR * predelay_ms / 1000)
    ir = np.vstack([np.zeros((pd, 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(0))[None, :]      # each side carries the same energy, so the hall does not lean

def seat(x, pan, width):
    """Mid/side width, then constant-power balance. pan -1 (left) .. +1 (right)."""
    m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2 * width
    l, r = m + s, m - s
    a = (pan + 1) * np.pi / 4
    return np.stack([l * np.cos(a) * np.sqrt(2), r * np.sin(a) * np.sqrt(2)], 1)

def ebur128(path):
    out = run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'])
    s = out[out.rfind('Summary:'):]
    g = lambda k: float(re.search(k + r':\s*(-?[\d.]+|-inf)', s).group(1).replace('-inf', '-99'))
    return dict(I=g(r'I'), LRA=g(r'LRA'), TP=g(r'Peak'))

def limiter(x, ceiling_db, lookahead_ms=5.0, release_ms=120.0):
    """Look-ahead peak limiter on the 4x oversampled peak envelope; gain is shared by both channels."""
    ceil = 10 ** (ceiling_db / 20)
    up = signal.resample_poly(x, 4, 1, axis=0)
    pk = np.abs(up).max(1).reshape(-1, 4).max(1) if len(up) % 4 == 0 else np.abs(x).max(1)
    pk = pk[:len(x)]
    want = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    la = int(SR * lookahead_ms / 1000)
    g = minimum_filter1d(want, size=2 * la + 1)
    # smooth: instant attack is already covered by the look-ahead window, release is a one-pole
    a = np.exp(-1.0 / (SR * release_ms / 1000)); out = np.empty_like(g); cur = 1.0
    for i in range(len(g)):
        cur = g[i] if g[i] < cur else a * cur + (1 - a) * g[i]
        out[i] = cur
    out = signal.filtfilt(np.ones(la) / la, [1.0], out) if la > 1 else out
    out = np.minimum(out, g)
    return x * out[:, None], float(20 * np.log10(out.min()))

def write_wav(path, x, bits=24):
    x = np.clip(x, -1, 1)
    i = np.round(x * (2 ** 23 - 1)).astype('<i4')
    b = i.astype('<i4').tobytes(); a = np.frombuffer(b, dtype=np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(a)

def centroid(x):
    f, p = signal.welch(x.mean(1), SR, nperseg=8192)
    return float((f * p).sum() / (p.sum() + 1e-30))

def load_score(path):
    here = os.path.dirname(os.path.abspath(__file__))
    if here not in sys.path: sys.path.insert(0, here)
    spec = importlib.util.spec_from_file_location('cue_' + os.path.splitext(os.path.basename(path))[0], path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    return mod

def cut_excerpt(score, b0, b1):
    """Keep only beats b0..b1 of every part and move them to the start (for a short check of balance and sound)."""
    t0 = score.seconds(b0) - score.preroll
    for p in score.parts:
        p.notes = [(b - b0, d, q, v, dt) for (b, d, q, v, dt) in p.notes if b0 - 1e-6 <= b < b1]
        keep0 = [x for x in p.bends if x[0] < b0]
        p.bends = ([(0.0, keep0[-1][1])] if keep0 else []) + [(b - b0, c) for (b, c) in p.bends if b0 <= b < b1]
        p.expr = [(max(0.0, b - b0), v) for (b, v) in p.expr if b < b1] or []
        p.cc = [(b - b0, c, v) for (b, c, v) in p.cc if b0 <= b < b1]
        p.pedal = [(b - b0, on) for (b, on) in p.pedal if b0 <= b < b1]
        if getattr(p, 'fx', None) and not isinstance(p.fx, str) and 'switch' in p.fx[1]:
            sw = [(max(0.0, s - t0), w) for s, w in p.fx[1]['switch'] if s - t0 < 1e9]
            p.fx = (p.fx[0], dict(p.fx[1], switch=sw))
    bpm = score.bpm
    for (b, v) in score.tempo:
        if b <= b0: bpm = v
    score.tempo = [(0.0, bpm)]
    return b1 - b0

def render(cue_path, out_dir, lufs=-18.0, tp=-2.0, synth=True, excerpt=None):
    cue = load_score(cue_path)
    score, end_beat, meta = cue.build()
    name = cue.ID
    if excerpt:
        end_beat = cut_excerpt(score, score.bar(excerpt[0]), score.bar(excerpt[1])); name = f'{cue.ID}-bars{excerpt[0]}-{excerpt[1]}'; meta = dict(meta, tail_s=2.5)
    work = os.path.join(out_dir, 'stems', name); os.makedirs(work, exist_ok=True)
    tail = meta.get('tail_s', 8.0)
    jobs = []; used = {}
    for p in score.parts:
        mid, wav = os.path.join(work, p.name + '.mid'), os.path.join(work, p.name + '.wav')
        score.write_midi(p, mid, end_beat, tail)
        key = p.sf
        if getattr(p, 'synth', 'fluid') == 'tine':
            used.setdefault('tine', []).append(p.name); jobs.append(('tine', mid, wav, p)); continue
        if not os.path.exists(SF[key]):
            if key != 'salamander': raise RuntimeError(f'soundfont missing: {SF[key]}')
            print(f'WARNING: Salamander not found at {SF[key]}; part {p.name} falls back to the MuseScore piano. Set SALAMANDER_SF2.', file=sys.stderr)
            key = 'musescore'
        used.setdefault(key, []).append(p.name)
        jobs.append((SF[key], mid, wav, p))
    def stem(job):          # a stem is reused while its MIDI, its soundfont and the synthesiser's settings are the same
        sf2, mid, wav, p = job
        if sf2 == 'tine':
            src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tine', 'ep.py'), 'rb').read()
            tag = hashlib.sha256(open(mid, 'rb').read() + src + repr(getattr(p, 'synth_args', None)).encode()).hexdigest()
            if os.path.exists(wav) and os.path.exists(wav + '.tag') and open(wav + '.tag').read() == tag: return False
            tine_stem(score, p, end_beat, tail, wav); open(wav + '.tag', 'w').write(tag); return True
        tag = hashlib.sha256(open(mid, 'rb').read() + f'|{sf2}|{os.path.getsize(sf2)}|{SR}|g0.5'.encode()).hexdigest()
        if os.path.exists(wav) and os.path.exists(wav + '.tag') and open(wav + '.tag').read() == tag: return False
        if not synth: raise RuntimeError(f'--no-synth, but {os.path.basename(wav)} is not in the stem cache')
        fluid(sf2, mid, wav); open(wav + '.tag', 'w').write(tag); return True
    with ThreadPoolExecutor(int(os.environ.get('RENDER_THREADS', '2'))) as ex: fresh = sum(ex.map(stem, jobs))
    n = int((score.seconds(end_beat) + tail) * SR)
    dry = np.zeros((n, 2)); bus = np.zeros((n, 2)); levels = {}; cents = {}
    for p, (_, _, wav, _p) in zip(score.parts, jobs):
        x = load(wav)[:n]; x = np.vstack([x, np.zeros((n - len(x), 2))])
        if getattr(p, 'fx', None):
            fxname, kw = (p.fx, {}) if isinstance(p.fx, str) else p.fx
            x = FX[fxname](x, **kw)
        if p.lowcut: x = signal.sosfilt(signal.butter(2, p.lowcut, 'high', fs=SR, output='sos'), x, axis=0)
        if p.highcut: x = signal.sosfilt(signal.butter(2, p.highcut, 'low', fs=SR, output='sos'), x, axis=0)
        x = seat(x, p.pan, p.width) * 10 ** (p.gain_db / 20)
        levels[p.name] = round(float(10 * np.log10(np.mean(x ** 2) + 1e-12)), 1); cents[p.name] = round(centroid(x))
        dry += x; bus += x * 10 ** (p.send_db / 20)
    hall = dict(rt60=2.1, wet_db=0.0, predelay_ms=22, bright=0.45, seed=7); hall.update(meta.get('hall', {}))
    ir = hall_ir(hall['rt60'], hall['predelay_ms'], seed=hall['seed'], bright=hall['bright'])
    wet = np.stack([signal.fftconvolve(bus[:, c], ir[:, c])[:n] for c in range(2)], 1) * 10 ** (hall['wet_db'] / 20) * 0.5
    mix = dry + wet
    wet_minus_dry_db = float(10 * np.log10((wet ** 2).mean() / (dry ** 2).mean()))
    # bus tone: first-order shelves the score asks for (positive lifts what lies above hz, negative hz means below)
    for hz, gdb in meta.get('shelves', []):
        kind = 'high' if hz > 0 else 'low'
        part = signal.sosfilt(signal.butter(1, abs(hz), kind, fs=SR, output='sos'), mix, axis=0)
        mix = mix + (10 ** (gdb / 20) - 1) * part
    mix = signal.sosfilt(signal.butter(2, 28, 'high', fs=SR, output='sos'), mix, axis=0)      # rumble
    # short fades at the very ends only (the tail has already died away)
    f = int(0.01 * SR); mix[:f] *= np.linspace(0, 1, f)[:, None]
    fo = int(min(1.5, tail / 3) * SR); mix[-fo:] *= (np.cos(np.linspace(0, np.pi / 2, fo)) ** 2)[:, None]
    tmp = os.path.join(work, '_premaster.wav'); peak = np.abs(mix).max(); write_wav(tmp, mix / max(1.0, peak * 1.02))
    m0 = ebur128(tmp); m0['I'] += 20 * np.log10(max(1.0, peak * 1.02))
    gain = lufs - m0['I']
    out, gr = limiter(mix * 10 ** (gain / 20), tp - 0.3)
    # cut the file where the hall has finished: last 50 ms window above -72 dBFS, plus 0.3 s, with a 0.25 s fade
    w = int(SR * 0.05); e = (out[:len(out) // w * w].reshape(-1, w, 2) ** 2).mean((1, 2)); live = np.nonzero(e > 10 ** -7.2)[0]
    cut = min(len(out), (live[-1] + 1) * w + int(0.3 * SR)) if len(live) else len(out)
    out = out[:cut].copy(); fo = int(0.25 * SR); out[-fo:] *= np.linspace(1, 0, fo)[:, None]; n = cut
    master = os.path.join(out_dir, name + '.wav'); write_wav(master, out, 24)
    m1 = ebur128(master)
    sets = []
    for key in sorted(used):
        d = dict(key=key, parts=used[key]) if key == 'tine' else dict(key=key, file=os.path.basename(SF[key]), bytes=os.path.getsize(SF[key]), sha256=sha256(SF[key]), parts=used[key])
        d.update(SAMPLE_SETS[key]); sets.append(d)
    info = dict(id=name, title=score.title, bpm=score.bpm, bars=end_beat / score.bpb, seconds_music=round(score.seconds(end_beat) - score.preroll, 4),
                preroll_s=score.preroll, tail_s=tail, file_seconds=round(n / SR, 3),
                loop_period_s=(round(score.seconds(meta['loop_beats']) - score.preroll, 6) if meta.get('loop_beats') else None),
                gain_to_target_db=round(gain, 2), limiter_max_reduction_db=round(gr, 2), premaster=m0, master=m1,
                stem_levels_db=levels, stem_centroid_hz=cents, wet_minus_dry_db=round(wet_minus_dry_db, 1), hall=hall, shelves=meta.get('shelves', []),
                parts=[dict(name=p.name, sf=('tine' if getattr(p, 'synth', 'fluid') == 'tine' else p.sf), bank=p.bank, program=p.program, notes=len(p.notes), pan=p.pan, gain_db=p.gain_db, send_db=p.send_db) for p in score.parts],
                sample_sets=sets, tools=versions())
    with open(os.path.join(out_dir, name + '.render.json'), 'w') as fh: json.dump(info, fh, indent=1); fh.write('\n')
    info_run = dict(info, stems_synthesised=fresh)
    os.remove(tmp)
    return master, info_run

if __name__ == '__main__':
    a = sys.argv[1:]
    opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
    ex = tuple(int(v) for v in a[a.index('--bars') + 1].split('-')) if '--bars' in a else None
    master, info = render(a[0], a[1], opt('--lufs', -18.0), opt('--tp', -2.0), '--no-synth' not in a, ex)
    print(master); print(json.dumps({k: info[k] for k in ('stems_synthesised', 'seconds_music', 'file_seconds', 'loop_period_s', 'gain_to_target_db', 'limiter_max_reduction_db', 'premaster', 'master', 'stem_levels_db', 'stem_centroid_hz', 'wet_minus_dry_db')}, indent=1))
