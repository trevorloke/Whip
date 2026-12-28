#!/usr/bin/env python
"""Render a rock score:   python tools/make.py scores/NAME.py [--stems] [--lufs -16] [--bars A B]

Writes out/ID.wav (24-bit 44.1 kHz master), out/ID.mp3 (LAME VBR quality 4), out/ID.png (spectrogram) and
out/ID.render.json (what was measured and what it was made with). Run it through the render lock on the shared machine.
"""
import sys, os, json, time, importlib.util, subprocess, hashlib
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'band'))
import numpy as np, soundfile as sf
import studio
from core import SR
STEMS_DB = -8.0


def load(path):
    spec = importlib.util.spec_from_file_location('score_' + os.path.splitext(os.path.basename(path))[0], path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod


def main():
    flags = sys.argv[1:]; args = [a for a in flags if a.endswith('.py')]
    lufs = float(flags[flags.index('--lufs') + 1]) if '--lufs' in flags else -16.0
    out_dir = flags[flags.index('--out') + 1] if '--out' in flags else os.path.join(ROOT, 'out')
    mod = load(args[0]); t0 = time.time(); S = mod.song()
    if '--bars' in flags:        # a short excerpt, for working on the mix: bars A to B inclusive (tempo changes are ignored)
        a, b = int(flags[flags.index('--bars') + 1]), int(flags[flags.index('--bars') + 2]); b0, b1 = S.B(a), S.B(b + 1); seen = set()
        for tr in S.tracks:
            if hasattr(tr, 'part'):
                if id(tr.part) not in seen: seen.add(id(tr.part)); tr.part.ev = [dict(e, b=e['b'] - b0) for e in tr.part.ev if b0 <= e['b'] < b1]
            else: tr.ev = [(e[0] - b0,) + tuple(e[1:]) for e in tr.ev if b0 <= e[0] < b1]
        S.beats = b1 - b0; S.bars = b - a + 1; S.tail_s = 2.5; mod.ID = f'{mod.ID}-bars{a}-{b}'
    print(f'{mod.ID}: {S.title}: {S.bars} bars at {S.bpm}, {S.sec(S.beats):.1f} s of music')
    mix, stems = S.render(stems='--stems' in flags)
    out, gr = S.finish(mix, lufs)
    os.makedirs(out_dir, exist_ok=True); base = os.path.join(out_dir, mod.ID)
    sf.write(base + '.wav', out, SR, subtype='PCM_24')
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', base + '.wav', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '4', base + '.mp3'])
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', base + '.wav', '-lavfi', 'showspectrumpic=s=1600x720:legend=1:scale=log:fscale=log:start=30:stop=16000', base + '.png'])
    if stems:
        d = base + '-stems'; os.makedirs(d, exist_ok=True)
        for k, v in stems.items(): sf.write(os.path.join(d, k + '.flac'), v * 10 ** (STEMS_DB / 20), SR, subtype='PCM_24')      # turned down so that no stem clips
    sf2 = '/usr/share/sounds/sf2/MuseScore_General_Full.sf2'
    info = dict(id=mod.ID, title=S.title, key=mod.KEY, tempo=mod.TEMPO, bars=S.bars, seconds_music=round(S.sec(S.beats), 2), file_seconds=round(len(out) / SR, 2),
                lufs=round(float(studio.loudness(out)), 2), true_peak_db=round(float(studio.true_peak_db(out)), 2), limiter_max_reduction_db=round(gr, 2),
                clipped_samples=int((np.abs(out) >= 0.999).sum()), mp3_bytes=os.path.getsize(base + '.mp3'), render_seconds=round(time.time() - t0, 1),
                tracks=[dict(name=t.name, level=t.level, pan=t.pan) for t in S.tracks],
                stems_gain_db=STEMS_DB if stems else None,
                drum_hits=dict(file=os.path.basename(sf2), bytes=os.path.getsize(sf2)),
                source_sha256={f: hashlib.sha256(open(os.path.join(ROOT, 'band', f), 'rb').read()).hexdigest()[:16] for f in sorted(os.listdir(os.path.join(ROOT, 'band'))) if f.endswith(('.py', '.c'))},
                score_sha256=hashlib.sha256(open(args[0], 'rb').read()).hexdigest()[:16])
    json.dump(info, open(base + '.render.json', 'w'), indent=1); print(json.dumps({k: info[k] for k in ('file_seconds', 'lufs', 'true_peak_db', 'limiter_max_reduction_db', 'clipped_samples', 'mp3_bytes', 'render_seconds')}))


if __name__ == '__main__': main()
