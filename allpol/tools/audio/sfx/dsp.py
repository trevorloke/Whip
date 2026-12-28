"""Small signal tools for the effects: read, cut, clean, filter, join, make a loop, measure, write. numpy and scipy only.
Everything is mono float at 44.1 kHz until it is written."""
import subprocess, re, os
import numpy as np
from scipy import signal, ndimage
SR = 44100

def read(path, rate=SR):
    """The left and right of a file averaged, decoded by ffmpeg."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(rate), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype='<f4').astype(np.float64)

def db(v): return 20 * np.log10(np.abs(v) + 1e-12)
def gain(d): return 10 ** (d / 20)
def rms(x): return float(np.sqrt(np.mean(x ** 2) + 1e-20))
def t(n): return np.arange(n) / SR
def _f(x, f, kind, order): return signal.sosfiltfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x)
def hp(x, f, order=2): return _f(x, f, 'high', order)
def lp(x, f, order=2): return _f(x, f, 'low', order)
def bp(x, lo, hi, order=2): return _f(x, [lo, hi], 'band', order)

def cut(x, a, b, fi=0.004, fo=0.03):
    """Seconds a to b, faded in over fi and out over fo so that it starts and ends in silence."""
    y = x[int(a * SR):int(b * SR)].copy()
    i, o = max(2, int(fi * SR)), max(2, int(fo * SR))
    y[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2
    y[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return y

def clean(x, noise, depth=14, n=1024):
    """Takes the hiss of an old optical track down by at most `depth` dB: a spectral gate whose floor is measured on
    `noise`, a stretch of the same track with nothing on it. Gains are smoothed over time and pitch, so that what is
    left of the hiss does not chirp."""
    win = dict(window='hann', nperseg=n, noverlap=n * 3 // 4, fs=SR)
    N = np.abs(signal.stft(noise, **win)[2]); floor = np.sqrt((N ** 2).mean(1, keepdims=True)) * 1.6
    Z = signal.stft(x, **win)[2]; low = gain(-depth)
    P = signal.convolve2d(np.abs(Z) ** 2, np.ones((3, 3)) / 9, mode='same', boundary='symm')
    G = np.clip(1 - floor ** 2 / (P + 1e-20), low ** 2, 1) ** 0.5
    G = np.maximum(G, low)
    G = signal.convolve2d(G, np.outer(np.hanning(5) / np.hanning(5).sum(), np.hanning(7) / np.hanning(7).sum()), mode='same', boundary='symm')
    return signal.istft(Z * G, **win)[1][:len(x)]

def place(buf, x, at, g=1.0):
    i = int(at * SR); n = min(len(x), len(buf) - i)
    if n > 0: buf[i:i + n] += g * x[:n]
    return buf

def join(a, b, secs):
    """a runs into b over `secs`, at equal power."""
    n = int(secs * SR); w = np.linspace(0, np.pi / 2, n); y = np.zeros(len(a) + len(b) - n)
    y[:len(a) - n] = a[:-n]; y[len(a) - n:len(a)] = a[-n:] * np.cos(w) + b[:n] * np.sin(w); y[len(a):] = b[n:]
    return y

def varispeed(x, k):
    """As a tape run k times as fast: shorter and higher (k over 1) or longer and lower."""
    return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)

def smooth(x, n):
    return np.maximum(ndimage.uniform_filter1d(x, n), 0)

def steady(x, secs=1.5, most=6):
    """Evens the slow swells of a bed, by `most` dB at the outside: a loop must not have a landmark in it."""
    n = int(secs * SR); e = np.sqrt(np.maximum(ndimage.uniform_filter1d(x ** 2, n), 0) + 1e-12)
    g = np.clip(np.median(e) / e, gain(-most), gain(most))
    return x * lp(g, 0.5)

def bed(x, period, over=2.0):
    """A loop of `period` seconds. The file is period + over long, coming in and going out over `over` seconds at equal
    power; the engine starts the next pass one period after the last, so the end of one pass and the start of the next
    lie over each other and nothing is spliced."""
    n, o = int(round(period * SR)), int(over * SR)
    assert len(x) >= n + o, f'the source is {len(x) / SR:.1f} s and the loop needs {period + over:.1f}'
    y = x[:n + o].copy(); w = np.linspace(0, np.pi / 2, o); y[:o] *= np.sin(w); y[-o:] *= np.cos(w)
    return y

def loudness(path, loop=None):
    """(LUFS, dBTP) as it is played: a mono file is heard from both speakers, so it is measured on two channels.
    A one-shot: the loudest 400 ms (EBU R128 momentary), with silence either side, since an effect of 30 ms has no
    integrated loudness. A bed: the integrated loudness of one period."""
    pre = 'aformat=channel_layouts=mono,pan=stereo|c0=c0|c1=c0,'
    f = pre + ('ebur128=peak=true' if loop else 'adelay=600:all=1,apad=pad_dur=0.6,ebur128=peak=true:metadata=1,ametadata=mode=print:key=lavfi.r128.M:file=-')
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', f, '-f', 'null', '-'], capture_output=True, text=True)
    tail = r.stderr[r.stderr.rfind('Summary:'):]
    peak = float(re.search(r'Peak:\s*(-?[\d.]+|-inf)', tail).group(1))
    if loop: return float(re.search(r'I:\s*(-?[\d.]+)', tail).group(1)), peak
    return max(float(v) for v in re.findall(r'lavfi\.r128\.M=(-?[\d.]+)', r.stdout)), peak

def write_wav(path, x, rate=SR):
    if rate != SR: x = signal.resample_poly(x, rate, SR) if rate != 32000 else signal.resample_poly(x, 320, 441)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f64le', '-ac', '1', '-ar', str(rate), '-i', '-', '-c:a', 'pcm_s24le', path], input=np.asarray(x, dtype='<f8').tobytes(), check=True)
