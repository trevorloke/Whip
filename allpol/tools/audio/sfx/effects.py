"""The effects of the desk, the crowds and the office's beds, each made by a few lines from real recordings, or, where no
recording was found, from what the object does.

Each entry: id → dict(title, moment, level, make, loop, notes...). make(src) returns one array, or a list of takes
(the engine goes round them, so that a key pressed twice is not the same click twice). src(name) reads a recording
listed in sources.json. Times are seconds into the recording. Levels are the plan's: a foreground sound -20 LUFS, a
touch -26, a bed -30 (assets.json gives each its own). dsp.loudness says how that is measured."""
import os, sys
import numpy as np
from dsp import *
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'synth'))
from ident import ident

# ------------------------------------------------------------------------------------- what no recording was found of
def pencil_tick():
    """A soft pencil making one short stroke on paper: graphite catching on the grain (noise between 1.5 and 6 kHz, in
    grains of a few milliseconds), under the hand's arc of speed, after the point touches down."""
    out = []
    for seed, secs in ((3, 0.13), (5, 0.16), (9, 0.11)):
        r = np.random.default_rng(seed); n = int(secs * SR); y = np.zeros(int((secs + 0.12) * SR))
        speed = np.sin(np.pi * np.linspace(0, 1, n) ** 0.8) ** 1.3
        grain = lp(np.maximum(0, r.standard_normal(n)) ** 1.5, 420); grain /= grain.max()
        place(y, bp(r.standard_normal(n), 1500, 6000) * speed * (0.35 + grain), 0.02)
        m = int(0.03 * SR); place(y, 0.6 * bp(r.standard_normal(m), 500, 2500) * np.exp(-t(m) / 0.004), 0.016)   # the point touches down
        place(y, 0.25 * np.sin(2 * np.pi * 210 * t(m)) * np.exp(-t(m) / 0.008), 0.016)                             # and the desk under it
        out.append(cut(y, 0, len(y) / SR, 0.004, 0.05))
    return out

def pencil_rub():
    """An eraser going four times over a line: a lower, softer noise than the pencil's, swelling with each stroke, a
    little quieter on the way back."""
    r = np.random.default_rng(21); y = np.zeros(int(0.85 * SR)); at = 0.02
    for k in range(4):
        secs = 0.15 + r.normal(0, 0.012); n = int(secs * SR); arc = np.sin(np.pi * np.linspace(0, 1, n)) ** 1.6
        place(y, (1.0 if k % 2 == 0 else 0.7) * arc * (bp(r.standard_normal(n), 450, 2400) + 0.35 * bp(r.standard_normal(n), 2400, 5200)) * (0.8 + 0.2 * np.sin(2 * np.pi * 85 * t(n))), at)
        at += secs + 0.025
    return cut(y, 0, 0.82, 0.01, 0.08)

def tube_on():
    """A 1979 colour set switched on: the switch, the falling hum of the degaussing coil, hiss before a picture is
    found. The 15.7 kHz line whistle of the prototype is left out: many people hear it as pain, and the rest not at all."""
    r = np.random.default_rng(1979); n = int(2.2 * SR); x = np.zeros(n); tt = t(n)
    place(x, 0.9 * bp(r.standard_normal(1800), 700, 5000) * np.exp(-t(1800) / 0.003), 0.02)
    place(x, 0.8 * np.sin(2 * np.pi * 140 * t(4000)) * np.exp(-t(4000) / 0.02), 0.02)
    hum = sum(a * np.sin(2 * np.pi * f * tt) for f, a in ((60, 1.0), (120, 0.7), (180, 0.45), (300, 0.2), (420, 0.1)))
    x += 0.4 * hum * np.exp(-np.maximum(tt - 0.08, 0) / 0.33) * np.clip((tt - 0.08) / 0.02, 0, 1)
    warm = np.clip((tt - 0.35) / 0.8, 0, 1) ** 2 * np.clip((2.2 - tt) / 0.7, 0, 1)
    x += 0.10 * warm * bp(r.standard_normal(n), 900, 6500, 1) * (0.85 + 0.15 * np.sin(2 * np.pi * 59.94 * tt))
    for _ in range(12):                                                         # static crackling off the glass
        k = 200; place(x, r.uniform(0.05, 0.16) * hp(r.standard_normal(k), 3000) * np.exp(-t(k) / 0.0005), r.uniform(0.3, 1.2))
    return cut(x, 0, 2.2, 0.004, 0.3)

def tube_off(src):
    """The same set switched off: a real switch, the hum stopping dead, and the static of the glass letting go of its
    charge. A falling whistle was tried and left out: it made a toy of it."""
    r = np.random.default_rng(1980); n = int(1.4 * SR); x = np.zeros(n); tt = t(n)
    hum = sum(a * np.sin(2 * np.pi * f * tt) for f, a in ((60, 1.0), (120, 0.6), (180, 0.35), (300, 0.15)))
    x += 0.07 * hum * np.where(tt < 0.16, np.clip(tt / 0.06, 0, 1), np.exp(-(tt - 0.16) / 0.03))
    s = pick(src, 'switch', 2.27, 2.62, None, 0.002, 0.2); s = varispeed(s / np.abs(s).max(), 0.8); place(x, s, 0.15)
    for at in 0.20 + 1.0 * r.random(34) ** 2.1:                                # thick at first and then thinning
        k = 160; place(x, r.uniform(0.03, 0.13) * np.exp(-(at - 0.2) / 0.5) * bp(r.standard_normal(k), 2200, 9000) * np.exp(-t(k) / 0.0004), at)
    return cut(x, 0, 1.35, 0.004, 0.2)

def tube_room():
    """A set left on in a quiet room: the 60 Hz of the mains and what its transformer adds, and the faint hiss of the
    channel, beating at the field rate. Twelve seconds holds a whole number of cycles of every tone."""
    r = np.random.default_rng(60); over = 1.5; n = int((12.0 + over) * SR); tt = t(n)
    hum = sum(a * np.sin(2 * np.pi * f * tt + p) for f, a, p in ((60, 0.55, 0), (120, 1.0, 1.1), (180, 0.35, 2.0), (240, 0.4, 0.4), (360, 0.16, 2.6), (480, 0.08, 1.7)))
    hiss = bp(r.standard_normal(n), 700, 5200, 1); return bed(0.5 * hum / rms(hum) + 0.62 * hiss / rms(hiss) * (0.9 + 0.1 * np.sin(2 * np.pi * 60 * tt)), 12.0, over), 12.0

def pipe_ticks(secs, seed, over):
    """A cast-iron radiator taking up heat: single ticks of the metal, uneven, each a few damped modes and gone."""
    r = np.random.default_rng(seed); x = np.zeros(int((secs + over) * SR)); at = 0.7 + over / 2
    while at < secs - 0.6:
        f = r.uniform(0.92, 1.08); m = int(0.12 * SR)
        tick = sum(a * np.sin(2 * np.pi * q * f * t(m)) * np.exp(-t(m) / d) for q, a, d in ((640, 1.0, 0.018), (1490, 0.6, 0.010), (2380, 0.35, 0.007), (3710, 0.2, 0.004)))
        place(x, r.uniform(0.3, 1.0) * tick * np.minimum(1, t(m) / 0.0006), at); at += r.choice([r.uniform(0.35, 0.7), r.uniform(1.4, 3.2)])
    return x

# ------------------------------------------------------------------------------------- helpers over the recordings
def pick(src, name, a, b, noise=None, fi=0.004, fo=0.05, depth=14, low=None, high=70):
    x = src(name); y = x[max(0, int((a - 0.3) * SR)):int((b + 0.3) * SR)]; off = min(a, 0.3)
    if noise: y = clean(y, x[int(noise[0] * SR):int(noise[1] * SR)], depth)
    if high: y = hp(y, high)
    if low: y = lp(y, low)
    return cut(y, off, off + b - a, fi, fo)

def aligned(x, near, over, slack):
    """The loop period within `slack` of `near` at which the end of the pass lies best on its beginning: the beats of a
    machine or a clock fall together where two passes overlap."""
    e = np.sqrt(smooth(x ** 2, 200)); o = int(over * SR); best = (-2, near)
    head = e[:o] - e[:o].mean()
    for n in range(int((near - slack) * SR), int((near + slack) * SR), 22):
        tail = e[n:n + o]
        if len(tail) < o: break
        c = float((head * (tail - tail.mean())).sum() / (np.sqrt((head ** 2).sum() * ((tail - tail.mean()) ** 2).sum()) + 1e-12))
        if c > best[0]: best = (c, n / SR)
    return round(best[1], 3), best[0]

def clock(src):
    x = hp(src('clock')[int(4.0 * SR):int(38 * SR)], 60)
    q = np.sqrt(smooth(x[:int(0.6 * SR)] ** 2, 900)); start = int(np.argmin(q[900:-900])) + 900   # begin between two ticks
    x = x[start:]; period, fit = aligned(x, 12.13, 0.3, 0.2)
    return bed(lp(x, 5200), period, 0.1), period

def teletype(src):
    x = hp(src('teletype')[int(29.3 * SR):int(42.3 * SR)], 60); period, fit = aligned(x, 11.0, 1.5, 0.35)
    return bed(steady(x, 1.0, 4), period, 1.5), period

def thumps(src):
    """Members bringing their hands down on their desks: single blows on a real wooden table, laid over one another 
    four people near and far would, twelve blows in just over a second. Three takes."""
    x = clean(hp(src('table')[int(48 * SR):int(126 * SR)], 45), src('table')[int(97.3 * SR):int(98.5 * SR)], 10)
    e = np.sqrt(smooth(x ** 2, 441)); pk, _ = signal.find_peaks(e, height=0.25 * e.max(), distance=int(0.35 * SR))
    hits = []
    for p in pk:
        a = max(0, p - int(0.02 * SR)); y = x[a:a + int(0.42 * SR)].copy()
        if len(y) < int(0.42 * SR): continue
        y *= np.exp(-np.maximum(0, t(len(y)) - 0.04) / 0.055); y /= np.abs(y).max(); hits.append(cut(y, 0, 0.42, 0.003, 0.2))   # the blow without the room it was struck in
    out = []
    for seed in (11, 23, 37):
        r = np.random.default_rng(seed); y = np.zeros(int(2.3 * SR))
        blows = [(at + r.normal(0, 0.012) + k * pace, far, bright) for at, pace, far, bright in
                 ((0.02, 0.36, 1.0, 1.0), (0.11, 0.41, 0.7, 0.93), (0.21, 0.38, 0.5, 1.08), (0.30, 0.44, 0.35, 0.97)) for k in range(3)]   # four hands, three blows each, near and far
        for at, far, bright in blows:
            h = varispeed(hits[r.integers(len(hits))], bright * r.uniform(0.98, 1.02))
            place(y, lp(h, 900 + 3600 * far), max(0.005, at), far * r.uniform(0.75, 1.0) * (1 - 0.35 * at / 1.1))
        k = int(1.0 * SR); ir = lp(r.standard_normal(k), 2600) * np.exp(-6.9 * t(k) / 0.9); ir /= np.sqrt((ir ** 2).sum())
        y = y + 0.16 * signal.fftconvolve(y, ir)[:len(y)]
        out.append(cut(y, 0, 2.3, 0.003, 0.5))
    return out

def stamp(src):
    """A rubber stamp on a blotter: the blow is a real one on a wooden table, dulled as a blotter dulls it; the slap of
    the rubber and the small tear as the ink lets go are made here."""
    r = np.random.default_rng(15); y = np.zeros(int(0.6 * SR))
    blow = pick(src, 'hollow', 9.17, 9.6, (10.2, 11.4), 0.002, 0.2, 14, 1500, 45); blow /= np.abs(blow).max()
    place(y, blow, 0.01); m = 1400
    place(y, 0.45 * bp(r.standard_normal(m), 700, 3200) * np.exp(-t(m) / 0.005) * np.minimum(1, t(m) / 0.0008), 0.03)
    m = int(0.07 * SR); place(y, 0.05 * bp(r.standard_normal(m), 900, 4000) * np.sin(np.pi * np.linspace(0, 1, m)) ** 2, 0.21)
    return cut(y, 0, 0.55, 0.002, 0.15)

def newspaper(src):
    """The morning paper dropped on the desk: a real blow on hollow wood, dulled by the thickness of the paper, and real
    paper opening as it lands."""
    y = np.zeros(int(0.95 * SR)); blow = pick(src, 'hollow', 12.02, 12.6, (10.2, 11.4), 0.002, 0.25, 14, 620, 40); blow /= np.abs(blow).max()
    leaf = pick(src, 'newspaper', 0.97, 1.29, (0.3, 0.9), 0.006, 0.12, 12); leaf /= np.abs(leaf).max()
    after = pick(src, 'pull', 2.28, 2.74, (3.2, 3.6), 0.01, 0.2, 12); after /= np.abs(after).max()
    place(y, 0.30 * leaf, 0.0); place(y, blow, 0.045); place(y, 0.32 * leaf, 0.05); place(y, 0.13 * after, 0.26)
    return cut(y, 0, 0.9, 0.004, 0.2)

def carriage(src):
    """The end of a line: the margin bell, the carriage thrown back on its ratchet, and one key."""
    y = np.zeros(int(1.55 * SR))
    m = int(1.1 * SR); bell = sum(a * np.sin(2 * np.pi * f * t(m)) * np.exp(-t(m) / d) for f, a, d in ((2890, 1.0, 0.32), (2897, 0.5, 0.30), (5790, 0.5, 0.16), (8260, 0.25, 0.08)))   # one tap of a small steel cup
    bell *= np.minimum(1, t(m) / 0.0006); bell /= np.abs(bell).max()
    roll = pick(src, 'roller', 5.36, 5.95, (6.2, 7.3), 0.006, 0.08); roll /= np.abs(roll).max()
    stop = pick(src, 'roller', 3.5, 3.72, (6.2, 7.3), 0.002, 0.1); stop /= np.abs(stop).max()
    place(y, 0.16 * bell, 0.004); place(y, roll, 0.42); place(y, 0.55 * stop, 1.02)
    return cut(y, 0, 1.4, 0.003, 0.15)

def radiator(src):
    x = src('steam'); hiss = x[int(4.0 * SR):int(9.3 * SR)]; hiss = steady(hiss / rms(hiss), 0.6, 8); y = hiss
    while len(y) < 18.5 * SR: y = join(y, hiss, 1.2)                              # one valve, breathing: the same steam laid end to end
    slow = 0.55 + 0.45 * np.sin(2 * np.pi * t(len(y)) / 8.0) ** 2; y = lp(y, 2600) * slow
    b = bed(y, 16.0, 2.0); k = pipe_ticks(16.0, 77, 2.0)
    return 0.022 * hp(b, 250) / rms(b) + 0.42 * k, 16.0

def office(src, night):
    x = src('fan')[int(0.4 * SR):int(20.0 * SR)]; x = steady(lp(hp(x, 45), 360 if night else 700, 1), 1.0, 4); x /= rms(x)
    if night: x = x[::-1].copy()                                                   # the same air run backwards, so that night is not day turned down
    n = len(x); hum = (0.05 if night else 0.04) * (np.sin(2 * np.pi * 120 * t(n)) + 0.4 * np.sin(2 * np.pi * 240 * t(n)))   # the ballast of the lights
    return bed(x + hum, 17.0, 2.0), 17.0

def murmur(src, name, a, b, period, over=2.0, low=None, high=80):
    x = hp(src(name)[int(a * SR):int(b * SR)], high)
    if low: x = lp(x, low)
    return bed(steady(x, 1.2, 5), period, over), period

def steps(src):
    """Leather on the floor of a hard corridor, four paces, going away."""
    y = pick(src, 'corridor', 25.0, 28.75, (22.9, 23.2), 0.01, 0.5, 8)
    return y * np.linspace(1, 0.42, len(y))

def approve(src):
    """A room of men agreeing under their breath: it rises, holds a moment and dies away. The long middle is taken out."""
    x = hp(src('approve'), 80); return cut(thicken(join(x[int(12.55 * SR):int(15.0 * SR)], x[int(18.2 * SR):int(21.3 * SR)], 0.8), 1), 0, 4.7, 0.45, 0.9)   # its first second is left out: the speech recogniser made "All right" of it twice

def thicken(x, copies=2):
    """The same crowd two or three times over, a little faster and a little slower and out of step: more people, and no one
    voice that can be followed. Used on the short crowds, so that a stray word in the recording is not heard as one."""
    out = x.copy()
    for k, at, g in ((0.94, 0.09, 0.8), (1.07, 0.19, 0.7))[:copies]:
        y = varispeed(x, k); y = np.pad(y, (int(at * SR), len(x)))[:len(x)]; out += g * y
    return out

def far(x, cutoff, secs, wet, seed=8):
    r = np.random.default_rng(seed); k = int(secs * SR); ir = lp(r.standard_normal(k), cutoff) * np.exp(-6.9 * t(k) / secs); ir /= np.sqrt((ir ** 2).sum())
    return x + wet * signal.fftconvolve(x, ir)[:len(x)]

def stone(x, secs, cutoff, seed=1867):
    """What a stone building gives back: the sound itself, blurred over `secs` and dulled over `cutoff`, at the same energy."""
    r = np.random.default_rng(seed); k = int(secs * SR); ir = lp(r.standard_normal(k), cutoff) * np.exp(-6.9 * t(k) / secs) * np.minimum(1, t(k) / 0.012); ir /= np.sqrt((ir ** 2).sum())
    return signal.fftconvolve(x, ir)[:len(x)]

def division_bells(src):
    """The bells of a division: a real bell rung without a break at the end of the corridor, and behind it a real electric
    bell on another floor, both with the stone around them. The echo is kept low enough that the strokes stay strokes."""
    a = hp(src('bell-near')[int(45.0 * SR):int(61.6 * SR)], 300); a = a / rms(a)
    b = hp(src('bell-far')[int(2.62 * SR):int(8.72 * SR)], 300); b = varispeed(b / rms(b), 0.7); b = join(b, b, 0.5)[:len(a)]
    y = lp(a, 5000, 1) + 0.35 * stone(a, 1.8, 2600) + 0.26 * stone(lp(b, 3500), 1.8, 2200)
    y = steady(y[int(0.9 * SR):], 0.8, 3); period, fit = aligned(y, 14.0, 0.8, 0.5)
    return bed(y, period, 0.8), period

def bulletin(src):
    """A bulletin on the wire: five strokes of a small gong over the machine, as its bell key rings them. The stroke is
    one real blow on a real gong; no two of the five are quite alike in force or time."""
    r = np.random.default_rng(5); m = steady(hp(src('teletype')[int(31.2 * SR):int(34.6 * SR)], 60), 0.6, 4); m = 0.15 * m / np.abs(m).max()
    g = pick(src, 'gong', 11.045, 13.2, (8.5, 10.5), 0.002, 0.9, 12); g = lp(g / np.abs(g).max(), 6000); y = np.zeros(int(3.1 * SR)); place(y, cut(m, 0, 3.0, 0.12, 1.2), 0)
    for k in range(5): place(y, g[:int(0.176 * SR)] * np.minimum(1, t(int(0.176 * SR))[::-1] / 0.006) if k < 4 else g, 0.30 + 0.17 * k + r.normal(0, 0.003), r.uniform(0.86, 1.0))
    return cut(y, 0, 3.05, 0.01, 0.4)

def tally(src):
    """A hand counter: the lever down and the lever let go, two real clicks of small metal parts."""
    a = [pick(src, 'click', at, at + 0.10, None, 0.002, 0.05) for at in (4.372, 8.21, 15.79)]; a = [x / np.abs(x).max() for x in a]; out = []
    for k, gap in ((0, 0.085), (1, 0.094), (2, 0.078)):
        y = np.zeros(int(0.26 * SR)); place(y, a[k], 0.002); place(y, 0.45 * varispeed(a[(k + 1) % 3], 1.12), gap); out.append(lp(cut(y, 0, 0.24, 0.002, 0.06), 4600))
    return out

def flaps(src):
    """The results board turning over: the leaves of two of its places falling, each a real click of a small metal part
    made shorter and duller, quick at first and slowing until the last leaf finds its place."""
    a = [pick(src, 'click', at, at + 0.022, None, 0.0008, 0.014) for at in (4.373, 6.492, 8.213, 10.492, 12.692)]; a = [x / np.abs(x).max() for x in a]; out = []
    for seed in (4, 8, 15):
        r = np.random.default_rng(seed); y = np.zeros(int(0.75 * SR))
        for start, far_, bright in ((0.0, 1.0, 0.82), (0.055, 0.42, 0.68)):
            at = 0.004 + start; step = r.uniform(0.026, 0.030)
            while at < 0.40 + start: place(y, varispeed(a[r.integers(len(a))], bright * r.uniform(0.95, 1.05)), at, far_ * r.uniform(0.55, 0.8)); at += step * r.uniform(0.95, 1.05); step *= 1.05
            place(y, varispeed(a[r.integers(len(a))], bright * 0.66), at + 0.01, far_)                # the leaf that stays
        y = bp(y, 220, 5600, 1); out.append(cut(y + 0.06 * stone(y, 0.6, 3000), 0, 0.75, 0.002, 0.15))
    return out

def shutters(src):
    """Five or six frames from three photographers near and far, each with the film wound on after it."""
    x = hp(src('shutter'), 90); a = [cut(x, s - 0.035, s + 0.30, 0.004, 0.06) for s in (1.222, 1.570, 2.255, 4.085, 6.390)]; a = [v / np.abs(v).max() for v in a]; y = np.zeros(int(2.7 * SR))
    for k, (at, far_, pace) in enumerate(((0.01, 1.0, 0.90), (0.30, 0.45, 0.80), (0.71, 0.95, 0.90), (0.93, 0.55, 0.97), (1.52, 0.4, 0.80), (1.86, 0.8, 0.90))):
        place(y, lp(varispeed(a[k % 5], pace), 2200 + 5200 * far_), at, far_)
    return cut(y + 0.14 * stone(y, 0.8, 3200), 0, 2.65, 0.003, 0.4)

def toll(src):
    """One stroke of a church bell, run slower so that it is a bigger bell, and left to die away."""
    x = src('church'); y = clean(hp(x[int(18.2 * SR):int(27.6 * SR)], 60), x[int(25.6 * SR):int(27.2 * SR)], 10); y = varispeed(y, 0.72)
    e = np.abs(y); on = int(np.argmax(e > 0.3 * e.max())) - int(0.012 * SR)
    return cut(lp(y, 3800, 1), max(0, on) / SR, max(0, on) / SR + 8.8, 0.004, 3.0)

def hill(src):
    """The terrace behind the Hill by day: the city a long way below, and a lighter wind in the trees over it. With the wind
    in front the machine tagger took it for the sea."""
    w = src('trees'); w = steady(hp(join(w[int(34.0 * SR):int(59.0 * SR)], w[int(61.0 * SR):int(71.0 * SR)], 1.0), 70), 2.0, 8); c = steady(lp(hp(src('city')[int(56.0 * SR):int(96.0 * SR)], 45), 1400), 2.0, 6)[:len(w)]
    return bed(0.45 * lp(w, 2600, 1) / rms(w) + c / rms(c), 31.0, 2.5), 31.0

def newsroom(src):
    """A press room through an open door: two typists, one near and one far, the wire machine, and the air of the building.
    Nobody speaks."""
    r = np.random.default_rng(613); n = int(28.0 * SR)
    def typist(at, pace, seed):
        x = hp(src('fast-typing')[int(0.6 * SR):int(20.1 * SR)], 90); x = varispeed(x, pace); x = np.concatenate([x, x])[int(at * SR):int(at * SR) + n]; x = x / rms(x)
        q = np.random.default_rng(seed); k = q.uniform(0, 1, 16); k = np.where(k < 0.36, 0.05, 0.6 + 0.4 * k)                 # a line, a stop to think, another line
        return x * lp(np.repeat(k, n // 16 + 1)[:n], 1.4)
    m = steady(hp(src('teletype')[int(29.3 * SR):int(42.3 * SR)], 60), 1.0, 4); m = join(join(m, m, 0.4), m, 0.4)[:n]; m /= rms(m)
    a = lp(hp(src('fan')[int(0.4 * SR):int(20.0 * SR)], 45), 420, 1); a = join(a, a, 1.5)[:n]; a /= rms(a)
    y = 0.75 * lp(typist(0, 1.0, 5), 2600) + 0.55 * stone(lp(typist(7.3, 0.91, 9), 1700), 0.9, 1500) + 0.40 * stone(lp(m, 1300), 0.7, 1200) + 0.6 * a
    return bed(steady(y, 2.5, 3), 25.0, 2.5), 25.0

# ------------------------------------------------------------------------------------- the table
FORE, TOUCH, BED = 'foreground', 'touch', 'bed'
E = {}
def add(id, title, moment, kind, level, make, by, says, sources=(), rate=SR, words=False, script='tools/audio/sfx/effects.py'):
    E[id] = dict(script=script, id=id, title=title, moment=moment, kind=kind, level=level, make=make, by=by, says=says, sources=list(sources), rate=rate, people=words)
REC, SYN, MIX = 'recorded', 'synthesised', 'recorded and synthesised'

add('key-press', 'A desk key', 'any key on the desk', TOUCH, -26, lambda s: [lp(pick(s, 'click', a, a + 0.09, None, 0.002, 0.05), 3800) for a in (6.49, 10.49, 12.69)], REC, 'Three clicks of a small metal part, softened over 3.8 kHz.', ['click'])
add('paper-slide', 'A sheet slides out', 'a sheet or a file opens', TOUCH, -26, lambda s: [pick(s, 'pull', 1.04, 1.63, (0.85, 1.0), 0.02, 0.18), pick(s, 'newspaper', 0.95, 1.31, (0.3, 0.9), 0.02, 0.12)], REC, 'A sheet pulled from a typewriter, and a newspaper opened: the swish of each alone.', ['pull', 'newspaper'])
add('paper-settle', 'A sheet is put down', 'a sheet or a file closes', TOUCH, -26, lambda s: pick(s, 'sheet', 21.75, 22.3, (15.6, 17.4), 0.015, 0.2, 14, 3800), REC, 'A sheet of paper moved and let go, softened over 3.8 kHz.', ['sheet'])
add('page-turn', 'A page turns', 'newspaper and Hansard pages', TOUCH, -24, lambda s: [cut(varispeed(pick(s, 'page', 1.36, 2.56, None, 0.08, 0.2), k), 0, 1.15 / k, 0.03, 0.12) for k in (1.0, 1.05, 0.96)], REC, 'One page of a hard-cover book turned by hand; the second and third takes are the same one a little faster and a little slower.', ['page'])
add('denied', 'A knuckle on the desk', 'an action that cannot be taken', TOUCH, -24, lambda s: pick(s, 'knock', 1.24, 1.62, (3.4, 4.6), 0.002, 0.2, 14, 1400), REC, 'One knock on wood, dulled.', ['knock'])
add('typewriter-key', 'A typewriter key', 'typing: on a line break, at most twice a second', TOUCH, -24, lambda s: [pick(s, 'typewriter', a, b, (11.5, 12.05), 0.003, 0.14) for a, b in ((8.33, 8.8), (10.59, 11.05), (12.16, 12.6), (13.34, 13.75), (5.5, 5.95))], REC, 'Five strokes on a manual typewriter in an office.', ['typewriter'])
add('typewriter-return', 'The carriage goes back', 'a post, a message or a draft is sent', TOUCH, -22, carriage, MIX, 'The roller and ratchet are a real typewriter\'s; the one stroke of the margin bell is synthesised.', ['roller'])
add('pencil-tick', 'A pencil stroke', 'an hour or an appearance is pencilled into the diary', TOUCH, -26, lambda s: pencil_tick(), SYN, 'No recording of a pencil was found. Noise shaped by the grain of the paper and the speed of the hand.')
add('pencil-rub', 'An eraser', 'an hour is rubbed out', TOUCH, -26, lambda s: pencil_rub(), SYN, 'No recording of an eraser was found. Noise shaped by four strokes of the hand.')
add('rubber-stamp', 'A rubber stamp', 'a decision is stamped; the fortnight is committed', FORE, -20, stamp, MIX, 'The blow is a real one on hollow wood, dulled; the slap of the rubber and the ink letting go are synthesised.', ['hollow'])
add('file-drawer', 'A file drawer', 'a file goes into the drawer', TOUCH, -22, lambda s: pick(s, 'drawer', 15.45, 17.35, (14.95, 15.3), 0.01, 0.4), REC, 'A drawer run home and shut.', ['drawer'])
add('hired-handshake-chair', 'A chair pulled up', 'somebody joins the staff', TOUCH, -24, lambda s: pick(s, 'chair', 3.0, 5.35, (5.62, 5.85), 0.08, 0.35, 12), REC, 'A wooden chair moved and sat on.', ['chair'])
add('telephone-ring', 'The telephone rings', 'a call comes in', FORE, -20, lambda s: pick(s, 'telephone', 11.35, 15.4, (56.0, 56.4), 0.004, 1.6, 10), REC, 'One ring, about two seconds, of a telephone with a metal bell, and the bell dying away.', ['telephone'])
add('handset-lift', 'The handset is lifted', 'a call is taken', TOUCH, -24, lambda s: pick(s, 'handset', 7.49, 7.95, (6.8, 7.4), 0.003, 0.2), REC, 'A telephone receiver lifted from its cradle.', ['handset'])
add('handset-down', 'The handset is put down', 'a call ends', TOUCH, -24, lambda s: pick(s, 'hangup', 0.22, 0.72, None, 0.003, 0.15), REC, 'A telephone receiver hung up.', ['hangup'])
add('lamp-switch', 'The desk lamp', 'the lamp is lit or put out', TOUCH, -22, lambda s: [pick(s, 'switch', a, a + 0.55, None, 0.002, 0.25) for a in (2.27, 3.08)], REC, 'Two of several light switches turned off in a room.', ['switch'])
add('tv-switch-on', 'The television comes on', 'the picture cuts to air', FORE, -20, lambda s: tube_on(), SYN, 'The switch, the falling hum of the degaussing coil and the hiss of an empty channel, made from the known mains and field rates.')
add('newspaper-thump', 'The morning paper lands', 'the paper drops on the desk', FORE, -20, newspaper, REC, 'A blow on hollow wood, dulled, with a newspaper opening over it, put together here.', ['hollow', 'newspaper', 'pull'])
add('footsteps-corridor', 'Footsteps in a corridor', 'arriving at the House', TOUCH, -30, steps, REC, 'Paces on a hard floor in a room that answers, getting quieter as if going away.', ['corridor'], words=True)
add('desk-thump', 'Members thump their desks', 'the House approves', FORE, -22, thumps, REC, 'Single blows of a hand on a wooden table, twelve to a take, as four people near and far would. No recording of a chamber was used.', ['table'], words=True)
add('murmur-approve', 'A murmur of approval', 'hear, hear: wordless, under the thumps', FORE, -26, approve, REC, 'A crowd murmuring low: its rise and its fall, with the middle taken out; laid over itself once, out of step.', ['approve'], words=True)
add('murmur-shame', 'A murmur against', 'shame: wordless', FORE, -26, lambda s: cut(far(thicken(pick(s, 'angry', 16.6, 21.4, None, 0.12, 1.6, 0, 2600, 80)), 2000, 1.0, 0.35), 0, 4.8, 0.05, 0.8), REC, 'A large group, angry: one swell and its fall, softened over 2.6 kHz and set back in a room; laid over itself three times, out of step.', ['angry'], words=True)
add('crowd-cheer', 'A hall cheers', 'the player\'s side wins', FORE, -20, lambda s: pick(s, 'cheer', 8.0, 14.4, None, 0.3, 2.6, 0), REC, 'A large crowd cheering, brought up quickly and let die away.', ['cheer'], words=True)
add('crowd-groan', 'A hall takes it badly', 'the player\'s side loses', FORE, -24, lambda s: cut(thicken(pick(s, 'groan', 5.62, 11.4, None, 0.03, 2.4, 0, 3200, 80)), 0, 5.75, 0.01, 1.2), REC, 'A crowd\'s sudden breath and the murmur after it, softened over 3.2 kHz; laid over itself three times, out of step.', ['groan'], words=True)
add('applause-hall', 'Applause in a hall', 'an oath, a new leader, a convention speech', FORE, -22, lambda s: pick(s, 'applause', 17.2, 25.7, None, 0.9, 0.8, 0), REC, 'A hall clapping steadily and then stopping by itself.', ['applause'], words=True)
add('teletype-loop', 'The wire machine', 'the wait between turns', BED, -30, teletype, REC, 'A teletype printing.', ['teletype'], 32000)
add('division-bell-loop', 'The division bells', 'the bells ring to call the members in; they stop dead when the count begins', BED, -22, division_bells, REC, 'A real bell rung without a break, with a real electric bell behind it on another floor, run slower; softened, and set in the echo of a stone building made here. No recording of the bells of the House itself was used.', ['bell-near', 'bell-far'], 32000)
add('room-chamber', 'The chamber', 'the House, Question Period, a division', BED, -30, lambda s: murmur(s, 'chamber', 3.0, 37.2, 31.0, 2.5, 4500), REC, 'A large group murmuring in a room, evened and softened over 4.5 kHz.', ['chamber'], 32000, True)
add('room-hall', 'The hall', 'conventions, headquarters, rallies', BED, -30, lambda s: murmur(s, 'hall', 2.0, 36.8, 31.0, 2.5), REC, 'A crowd in a hall that echoes, evened.', ['hall'], 32000, True)
add('room-office-day', 'The office by day', 'the office and the in-tray by day', BED, -30, lambda s: office(s, False), MIX, 'The air of a building with its fans running (recorded inside a large building), softened, with the faint 120 Hz of the lights added.', ['fan'], 32000)
add('room-office-night', 'The office by lamplight', 'the same by night; the wait', BED, -32, lambda s: office(s, True), MIX, 'The same air, darker and quieter, with the 120 Hz of the lights added.', ['fan'], 32000)
add('bed-clock', 'The clock on the wall', 'the office', BED, -32, clock, REC, 'A mechanical clock.', ['clock'], 32000)
add('bed-radiator', 'The radiator', 'the office in winter', BED, -32, radiator, MIX, 'Real steam escaping, softened to a valve\'s breath; the ticks of the iron are synthesised.', ['steam'], 32000)
add('bed-street', 'The street through the glass', 'the office by day', BED, -32, lambda s: murmur(s, 'street', 2.0, 30.0, 25.0, 2.5, 1600, 90), REC, 'Light traffic on a city boulevard, everything over 1.6 kHz taken down as a closed window does.', ['street'], 32000)
add('rain-on-glass', 'Rain on the window', 'rain, at the office', BED, -32, lambda s: murmur(s, 'rain', 0.2, 11.9, 9.6, 2.0), REC, 'Rain heard from inside a room.', ['rain'], 32000)
add('tv-switch-off', 'The television goes off', 'the picture cuts away from air', FORE, -22, tube_off, MIX, 'The switch is a real one; the hum that stops and the static on the glass are synthesised.', ['switch'])
add('teletype-bells', 'A bulletin on the wire', 'an urgent story comes in', FORE, -20, bulletin, REC, 'Five strokes made from one blow on a small gong, laid over a teletype printing.', ['teletype', 'gong'])
add('count-tick', 'A hand counter', 'each block of votes or ballots counted', TOUCH, -26, tally, REC, 'Clicks of a small metal part, two at a time: the lever down, the lever up.', ['click'])
add('flap-board', 'The results board turns', 'a seat is called', TOUCH, -24, flaps, REC, 'No recording of a flap board was found. Real clicks of a small metal part, shortened and dulled, some thirty to a take, falling as the leaves of two places would.', ['click'])
add('camera-shutters', 'The photographers', 'an oath; a scrum', FORE, -24, shutters, REC, 'Six frames of one real reflex camera, near and far, run a little slower so that the mirror is a heavier one. The camera recorded is a later, digital one with the same mirror and shutter.', ['shutter'])
add('pen-scratch', 'Signing the register', 'an oath is signed', TOUCH, -24, lambda s: lp(pick(s, 'pen', 0.96, 2.76, (0.1, 0.55), 0.01, 0.06, 10), 6200, 1), REC, 'Strokes of a pen, softened over 6 kHz. The library\'s own title is not sure whether it is a pen or tape.', ['pen'])
add('bell-toll', 'One stroke of a bell', 'a death', FORE, -22, toll, REC, 'One stroke of a church bell, run at seven tenths of its speed: a deeper bell and a longer dying away.', ['church'])
add('room-hill-outdoor', 'The Hill out of doors', 'the title and the Hill by day', BED, -30, hill, REC, 'The traffic of a city, evened and softened until it is far off, under a light wind in trees.', ['trees', 'city'], 32000)
add('room-north', 'The wind in the North', 'travel in the North, where there is no music', BED, -30, lambda s: murmur(s, 'winter', 4.0, 38.5, 31.0, 3.0, 3400, 50), REC, 'A winter wind, evened and softened over 3.4 kHz.', ['winter'], 32000)
add('room-newsroom', 'The newsroom', 'the newsstand and the newspaper', BED, -32, newsroom, REC, 'Two typists and a teletype behind a door, over the air of a building, put together here. No voices.', ['fast-typing', 'teletype', 'fan'], 32000)
add('room-tube', 'A television left on', 'any television scene', BED, -36, lambda s: tube_room(), SYN, 'The hum of the mains and the faint hiss of a channel, made from the rates a set of 1979 ran at.', (), 32000)
add('top-of-the-hour', 'The news ident', 'the television news begins', FORE, -20, lambda s: cut(ident(), 0, 7.2, 0.004, 0.05), SYN, 'An original sound for the game: a low note pulsing under an opening filter, one struck chord of open fifths, and its dying away. No tune, and no voice changes its note.', script='tools/audio/synth/ident.py')
