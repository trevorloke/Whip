#!/usr/bin/python3.12
"""Measure a mix without ears. Usage: analyse.py FILE.(wav|mp3) [--loop SECONDS] [--sections "0,8,40,64"] [--json OUT]

Nobody hears anything here: every figure is a measurement. The figures the project's gates read are
defined once, in this file and again (in JavaScript, from the same definitions) in tests/audio/files.test.js:

  loudness, true peak   ffmpeg ebur128 (EBU R128 integrated loudness, 4x oversampled peak)
  spectrum              Welch on the mono sum (L+R)/2 at 44.1 kHz: Hann 8192, hop 4096, mean removed per segment
  centroid_hz           sum(f * P) / sum(P) over every bin
  presence_db           power in 2-8 kHz over power in 200 Hz-2 kHz, in dB
  silence               50 ms windows of the mono sum under -60 dBFS RMS; the longest run, anywhere in the file
  dc                    the mean of each channel
  clipped               samples at or over 0.999 of full scale
  seam step             the step a join adds. A file starts and ends in silence and the engine splices nothing
                        (the next pass starts exactly one period after the last while the tail of the last rings
                        on), so it is the larger of the file's first and last samples. The step between the two
                        samples either side of the seam in the summed steady state is kept beside it.
  stretches             centroid and presence again for every eight seconds that is not near-silent
"""
import sys, json, subprocess, re
sys.dont_write_bytecode = True
import numpy as np
from scipy import signal

GATES = dict(lufs=(-18.5, -17.5), true_peak_max=-1.5, centroid_hz=(1100, 2600), presence_db_min=-14.0,
             silence_max_s=1.5, dc_max=0.001, clipped_max=0, seam_step_max=0.01, bytes_max=1600000,
             stretch_centroid_min=900, stretch_presence_min=-14.0)       # our own, stricter than the plan: no dull eight seconds
BANDS = [('sub <60', 20, 60), ('bass 60-250', 60, 250), ('low-mid 250-500', 250, 500), ('mid 500-2k', 500, 2000),
         ('upper-mid 2-4k', 2000, 4000), ('presence 4-8k', 4000, 8000), ('air 8-16k', 8000, 16000)]

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', '44100', '-'], capture_output=True).stdout
    return 44100, np.frombuffer(raw, dtype='<f4').reshape(-1, 2).astype(np.float64)

def db(v): return float(10 * np.log10(v + 1e-20))

def ebur128(path):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    s = out[out.rfind('Summary:'):]
    g = lambda k: float(re.search(k + r':\s*(-?[\d.]+|-inf)', s).group(1).replace('-inf', '-99'))
    return dict(integrated_lufs=g('I'), lra_lu=g('LRA'), true_peak_dbtp=g('Peak'))

def analyse(path, loop=None, sections=None):
    sr, x = load(path); n = len(x); m = x.mean(1); s = (x[:, 0] - x[:, 1]) / 2
    r = dict(seconds=round(n / sr, 3), sample_rate=sr)
    r.update(ebur128(path))
    r['sample_peak_dbfs'] = round(db(np.abs(x).max() ** 2), 2)
    r['clipped_samples'] = int((np.abs(x) >= 0.999).sum())
    r['dc_offset'] = [float(f'{v:.2e}') for v in x.mean(0)]
    w = int(sr * 0.05); e = (m[:n // w * w].reshape(-1, w) ** 2).mean(1); quiet = 10 * np.log10(e + 1e-20) < -60
    runs = []; st = None
    for i, q in enumerate(list(quiet) + [False]):
        if q and st is None: st = i
        if not q and st is not None:
            if (i - st) * 0.05 >= 0.5: runs.append([round(st * 0.05, 2), round(i * 0.05, 2)])
            st = None
    r['silences_over_0.5s'] = runs
    r['longest_silence_s'] = round(max([b - a for a, b in runs], default=0.0), 2)
    f, p = signal.welch(m, sr, window='hann', nperseg=8192, noverlap=4096, detrend='constant'); tot = p[(f >= 20) & (f <= 16000)].sum()
    r['spectrum_db_rel_total'] = {name: round(db(p[(f >= lo) & (f < hi)].sum() / tot), 1) for name, lo, hi in BANDS}
    r['centroid_hz'] = round(float((f * p).sum() / p.sum()))
    r['presence_db'] = round(db(p[(f >= 2000) & (f < 8000)].sum()) - db(p[(f >= 200) & (f < 2000)].sum()), 1)
    r['rolloff_95_hz'] = round(float(f[np.searchsorted(np.cumsum(p) / p.sum(), 0.95)]))
    r['stereo'] = dict(correlation=round(float(np.corrcoef(x[:, 0], x[:, 1])[0, 1]), 3), side_minus_mid_db=round(db((s ** 2).mean()) - db((m ** 2).mean()), 1),
                       balance_l_minus_r_db=round(db((x[:, 0] ** 2).mean()) - db((x[:, 1] ** 2).mean()), 2),
                       mono_fold_loss_db=round(db(((x[:, 0] + x[:, 1]) ** 2 / 4).mean()) - db((x ** 2).mean()), 2))
    # tone by stretch: the gates above are for the whole file, and a bright ending can hide a dull opening. Every
    # eight-second stretch that is not near-silent is measured the same way.
    w8 = 8 * sr; st8 = []
    for i in range(0, n - w8 // 2, w8):
        seg = m[i:i + w8]; lvl = db((x[i:i + w8] ** 2).mean())
        if lvl < -40: continue
        f8, p8 = signal.welch(seg, sr, window='hann', nperseg=8192, noverlap=4096, detrend='constant')
        st8.append(dict(at_s=i // sr, level_dbfs=round(lvl, 1), centroid_hz=round(float((f8 * p8).sum() / p8.sum())),
                        presence_db=round(db(p8[(f8 >= 2000) & (f8 < 8000)].sum()) - db(p8[(f8 >= 200) & (f8 < 2000)].sum()), 1)))
    r['stretches_8s'] = st8
    r['dullest_stretch'] = dict(centroid_hz=min(v['centroid_hz'] for v in st8), presence_db=min(v['presence_db'] for v in st8))
    if sections:
        r['section_rms_dbfs'] = {f'{a:g}-{b:g}s': round(db((x[int(a * sr):int(b * sr)] ** 2).mean()), 1) for a, b in zip(sections[:-1], sections[1:])}
    w3 = int(sr * 3); hop = int(sr * 1)
    st = [db((x[i:i + w3] ** 2).mean()) for i in range(0, max(1, n - w3), hop)]
    r['short_term_rms_dbfs'] = dict(min=round(min(st), 1), max=round(max(st), 1), p10=round(float(np.percentile(st, 10)), 1), p90=round(float(np.percentile(st, 90)), 1))
    r['ends'] = dict(first_sample=round(float(np.abs(x[0]).max()), 5), last_sample=round(float(np.abs(x[-1]).max()), 5))
    if loop:
        L = int(round(loop * sr))
        tail = x[L:]; y = x[:L].copy(); y[:len(tail)] += tail[:L]          # steady state: every pass carries the last pass's tail
        w = int(sr * 0.1)
        ee = np.array([db((y[i:i + w] ** 2).mean()) for i in range(0, len(y) - w, w)])
        d_all = np.abs(np.diff(ee)); d_seam = abs(db((y[:w] ** 2).mean()) - db((y[-w:] ** 2).mean()))
        r['loop'] = dict(period_s=loop, tail_carried_s=round(len(tail) / sr, 2), tail_rms_dbfs=round(db((tail ** 2).mean()), 1),
                         overlapped_peak_dbfs=round(db(np.abs(y).max() ** 2), 2), level_step_at_seam_db=round(float(d_seam), 2),
                         level_step_elsewhere_median_db=round(float(np.median(d_all)), 2), level_step_elsewhere_p95_db=round(float(np.percentile(d_all, 95)), 2),
                         step_across_seam=round(float(np.abs(y[0] - y[-1]).max()), 5), largest_step_anywhere=round(float(np.abs(np.diff(y, axis=0)).max()), 5))
    # The step the join adds. A file starts and ends in silence; with the overlap method nothing is spliced, so the only
    # discontinuity a join can add is the file's first sample (the next pass entering) or its last (the tail leaving).
    # The step between the two samples either side of the seam is also kept (loop.step_across_seam): it is the music's
    # own slope there plus that added step, and must be no steeper than the steepest moment elsewhere in the piece.
    r['seam_step'] = max(r['ends'].values())
    return r

def gate(r, nbytes=None):
    """The list of gates this measurement fails (empty when it passes)."""
    g = GATES; bad = []
    if not g['lufs'][0] <= r['integrated_lufs'] <= g['lufs'][1]: bad.append(f"loudness {r['integrated_lufs']} LUFS")
    if r['true_peak_dbtp'] > g['true_peak_max']: bad.append(f"true peak {r['true_peak_dbtp']} dBTP")
    if not g['centroid_hz'][0] <= r['centroid_hz'] <= g['centroid_hz'][1]: bad.append(f"centroid {r['centroid_hz']} Hz")
    if r['presence_db'] < g['presence_db_min']: bad.append(f"2-8 kHz band {r['presence_db']} dB under the 200 Hz-2 kHz band")
    d = r['dullest_stretch']
    if d['centroid_hz'] < g['stretch_centroid_min']: bad.append(f"an eight-second stretch with its centroid at {d['centroid_hz']} Hz")
    if d['presence_db'] < g['stretch_presence_min']: bad.append(f"an eight-second stretch with its 2-8 kHz band {d['presence_db']} dB under")
    if r['longest_silence_s'] > g['silence_max_s']: bad.append(f"silence of {r['longest_silence_s']} s")
    if max(abs(v) for v in r['dc_offset']) > g['dc_max']: bad.append(f"DC offset {r['dc_offset']}")
    if r['clipped_samples'] > g['clipped_max']: bad.append(f"{r['clipped_samples']} clipped samples")
    if r['seam_step'] > g['seam_step_max']: bad.append(f"seam step {r['seam_step']}")
    if r.get('loop') and r['loop']['step_across_seam'] > r['loop']['largest_step_anywhere']:
        bad.append(f"the step across the seam {r['loop']['step_across_seam']} is steeper than anything else in the piece ({r['loop']['largest_step_anywhere']})")
    if nbytes is not None and nbytes > g['bytes_max']: bad.append(f"{nbytes} bytes")
    return bad

if __name__ == '__main__':
    a = sys.argv[1:]
    loop = float(a[a.index('--loop') + 1]) if '--loop' in a else None
    sec = [float(v) for v in a[a.index('--sections') + 1].split(',')] if '--sections' in a else None
    r = analyse(a[0], loop, sec); r['gates_failed'] = gate(r)
    if '--json' in a: json.dump(r, open(a[a.index('--json') + 1], 'w'), indent=1)
    print(json.dumps(r, indent=1))
