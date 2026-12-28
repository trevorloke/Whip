#!/usr/bin/python3.12
"""Score module -> WAV master (24-bit, -16 LUFS, true peak under -1 dBFS) -> MP3 (LAME V4) -> measurements.

Usage: make.py SCORE.py OUT_DIR [--quick FROM_BEAT TO_BEAT] [--stems]
A quick render writes OUT_DIR/quick/<id>.wav only (for looking at a stretch while writing).
"""
import sys, os, json, subprocess, importlib.util, time
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import band
from band import SR

def load(path):
    spec = importlib.util.spec_from_file_location('cue_' + os.path.splitext(os.path.basename(path))[0], path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod

def spectrogram(wav, png, title):
    """A true log-frequency picture with the level curve under it (tools/spec.py; ffmpeg's own picture mislabels its axis)."""
    subprocess.run([os.path.join(HERE, 'spec.py'), wav, png, title], check=True)

if __name__ == '__main__':
    a = sys.argv[1:]; cue = load(a[0]); out = a[1]; os.makedirs(out, exist_ok=True)
    work = os.path.join(os.path.dirname(HERE), 'work')
    quick = (float(a[a.index('--quick') + 1]), float(a[a.index('--quick') + 2])) if '--quick' in a else None
    t0 = time.time()
    mix, info, stems = cue.perform(work, quick=quick)
    if quick:
        q = os.path.join(out, 'quick'); os.makedirs(q, exist_ok=True)
        m = band.master(mix, os.path.join(q, cue.ID + '.wav'))
        for k, v in stems.items(): band.write_wav(os.path.join(q, f'{cue.ID}.{k}.wav'), v / max(1.0, np.abs(v).max()), 16)
        print(json.dumps(dict(info=info, master=m, seconds=round(time.time() - t0, 1)), indent=1)); sys.exit(0)
    wav = os.path.join(out, cue.ID + '.wav'); mp3 = os.path.join(out, cue.ID + '.mp3')
    m = band.master(mix, wav)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                    '-c:a', 'libmp3lame', '-q:a', '4', mp3], check=True)
    mm = band.ebur128(mp3)
    if mm['TP'] > -1.05:                               # the encoder's overshoot: pull the ceiling down and encode again
        m = band.master(mix, wav, ceiling=-1.6 - (mm['TP'] + 1.3))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                        '-c:a', 'libmp3lame', '-q:a', '4', mp3], check=True)
        mm = band.ebur128(mp3)
    spectrogram(wav, os.path.join(out, cue.ID + '.spectrogram.png'), cue.TITLE)
    if '--stems' in a:
        sd = os.path.join(work, 'stems', cue.ID); os.makedirs(sd, exist_ok=True)
        for k, v in stems.items(): band.write_wav(os.path.join(sd, k + '.wav'), v / max(1.0, np.abs(v).max()), 16)
    rec = dict(id=cue.ID, title=cue.TITLE, info=info, master=m, mp3=dict(loudness=mm, bytes=os.path.getsize(mp3)),
               render_seconds=round(time.time() - t0, 1))
    json.dump(rec, open(os.path.join(out, cue.ID + '.render.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(rec, indent=1, ensure_ascii=False))
