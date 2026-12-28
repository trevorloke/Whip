#!/usr/bin/env python3
"""Builds the effects: recordings in, encoded files and their records out.

    build.py WORK_DIR [--sources DIR] [--only ID,ID] [--ears FILE]

WORK_DIR holds the masters (never committed). DIR holds the recordings of sources.json: one that is missing is
downloaded, and one whose sha256 is not the one written there stops the build. For each effect of effects.py: make it, set its
loudness (dsp.loudness; a peak over -3 dBTP holds it lower, and the record says so), encode it (LAME VBR quality 5,
mono; a bed at 32 kHz where that will do), measure the MP3 as shipped and write assets/audio/items/<id>.json. Then
run ../build_index.py and tools/credits/build.mjs.
--ears: a JSON file {id: {...}} of what the machine tagger and the speech recogniser said (ears.py), kept in the record.

Nobody can hear on the build machine. The figures say that a file is whole, as loud as planned and joins cleanly;
they do not say that it is good. An effect plays quietly (QUIET) until a person has heard it: write who and when into
HEARD below and build again."""
import sys, os, json, hashlib, subprocess, datetime
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
import numpy as np
from dsp import *
from effects import E, SYN, REC

audio = os.path.normpath(os.path.join(here, '..', '..', '..', 'assets', 'audio'))
S = json.load(open(os.path.join(here, 'sources.json'), encoding='utf-8'))
CEILING = -3.0
QUIET = dict(foreground=-6, touch=-3, bed=-3)       # decibels the player takes off a file that nobody has heard
# id → who has heard it, and when. One that is missing here is new: it plays quietly until somebody has listened.
HEARD = {**{k: dict(by='the owner', on='2026-12-28', note='Kept, on the listening page.') for k in (
    'key-press paper-slide paper-settle page-turn pencil-tick pencil-rub rubber-stamp denied newspaper-thump telephone-ring handset-lift handset-down '
    'typewriter-key typewriter-return teletype-loop teletype-bells tv-switch-on tv-switch-off room-tube top-of-the-hour room-newsroom division-bell-loop '
    'count-tick flap-board pen-scratch camera-shutters bell-toll room-hill-outdoor room-north room-office-day room-office-night bed-clock bed-radiator '
    'bed-street rain-on-glass lamp-switch file-drawer hired-handshake-chair').split()},
         **{k: dict(by='the owner', on='2026-12-28', note='Kept, on the listening page, which asked to listen for words and to say so if any can be made out.') for k in (
    'applause-hall crowd-cheer crowd-groan murmur-approve murmur-shame desk-thump room-chamber room-hall footsteps-corridor').split()}}

def mark_heard():
    """build.py --heard: write who has heard what (HEARD) into the records, with the level that follows from it. No sound is made."""
    n = 0
    for id in E:
        path = os.path.join(audio, 'items', id + '.json'); r = json.load(open(path, encoding='utf-8')); heard = HEARD.get(id)
        if not heard: continue
        r['gain_db'] = 0; r['heard'] = heard; n += 1
        open(path, 'w', encoding='utf-8').write(json.dumps(r, indent=1, ensure_ascii=False) + '\n')
    print(f'{n} of {len(E)} effects have been heard')

def main(args):
    if args == ['--heard']: return mark_heard()
    opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
    work = args[0]; os.makedirs(work, exist_ok=True); store = opt('--sources', os.path.join(work, 'sources')); os.makedirs(store, exist_ok=True)
    only = opt('--only'); only = only.split(',') if only else list(E); ears = json.load(open(opt('--ears'))) if opt('--ears') else {}
    os.makedirs(os.path.join(audio, 'sfx'), exist_ok=True); cache = {}; total = 0
    def src(name):
        if name not in cache:
            f = S['files'][name]; p = os.path.join(store, f['save_as'])
            if not os.path.exists(p): subprocess.run(['curl', '-sL', '--fail', '--retry', '3', '-A', 'Mozilla/5.0 (compatible; asset-research/1.0)', '-o', p, f['file']], check=True)
            assert hashlib.sha256(open(p, 'rb').read()).hexdigest() == f['sha256'], f'{p} is not the file the effects were cut from'
            cache[name] = read(p)
        return cache[name]
    for id in only:
        e = E[id]; used = set(); got = e['make'](lambda n: (used.add(n), src(n))[1]); loop = None
        assert used == set(e['sources']), f'{id}: reads {used}, and says {e["sources"]}'
        if isinstance(got, tuple): got, loop = got
        takes = got if isinstance(got, list) else [got]; files = []; shown = []
        for k, x in enumerate(takes):
            name = id if len(takes) == 1 else f'{id}-{k + 1}'; wav = os.path.join(work, name + '.wav'); mp3 = os.path.join(audio, 'sfx', name + '.mp3')
            x = x if loop else np.concatenate([np.zeros(int(0.004 * SR)), x - x.mean(), np.zeros(int(0.03 * SR))]); x = x / np.abs(x).max() * 0.5
            held = False
            for _ in range(3):                                                      # the loudness is set on the file as encoded
                write_wav(wav, x, e['rate']); encode(wav, mp3); lufs, peak = loudness(mp3, loop); g = e['level'] - lufs
                if peak + g > CEILING: g = CEILING - peak; held = True
                x = x * gain(g)
                if abs(g) < 0.05: break
            write_wav(wav, x, e['rate']); encode(wav, mp3); files.append(f'sfx/{name}.mp3'); shown.append(measure(mp3, loop, e['level'], held))
        total += record(e, files, shown, loop, {n: ears[n] for n in (f[4:-4] for f in files) if n in ears} or None)
        for f, m in zip(files, shown): print(f"{f[4:-4]:24} {m['seconds']:6.2f} s {m['bytes']:7d} B {m['lufs']:6.1f} LUFS (asked {e['level']}) {m['true_peak_dbtp']:6.1f} dBTP  centroid {m['centroid_hz']:5d} Hz  ends {m['ends']}" + (f"  loop {loop:.3f} s, level step at the join {m['join_step_db']} dB" if loop else '') + ('  held by its peak' if m['held_by_peak'] else ''), flush=True)
    print(f'{total} bytes in this build; {sum(os.path.getsize(os.path.join(audio, "sfx", f)) for f in os.listdir(os.path.join(audio, "sfx")))} in assets/audio/sfx')

def encode(wav, mp3): subprocess.run(['lame', '--quiet', '-V', '5', '-m', 'm', wav, mp3], check=True)

def measure(mp3, loop, want, held):
    lufs, peak = loudness(mp3, loop); x = read(mp3); f, p = signal.welch(x, SR, nperseg=min(8192, len(x)))
    m = dict(bytes=os.path.getsize(mp3), sha256=hashlib.sha256(open(mp3, 'rb').read()).hexdigest(), seconds=round(len(x) / SR, 3), lufs=round(lufs, 1), true_peak_dbtp=round(peak, 1),
             centroid_hz=int(round((f * p).sum() / p.sum())), clipped_samples=int((np.abs(x) >= 0.999).sum()), dc=float(f'{abs(x.mean()):.1e}'), ends=round(float(max(np.abs(x[:3]).max(), np.abs(x[-3:]).max())), 5),
             held_by_peak=bool(held and lufs < want - 0.5))
    if loop:                                                                        # two passes as the engine lays them: is the join louder or softer than the bed's own swells?
        n = int(round(loop * SR)); y = np.zeros(3 * n + len(x)); [place(y, x, k * loop) for k in range(3)]
        w = int(0.4 * SR); e = np.array([db(rms(y[i:i + w])) for i in range(n, 2 * n, w // 4)]); o = len(x) - n
        over = np.array([db(rms(y[i:i + w])) for i in range(2 * n - w // 2, 2 * n + max(o, w) - w // 2, w // 4)])
        m['join_step_db'] = round(float(np.median(over) - np.median(e)), 1); m['swell_db'] = round(float(np.percentile(e, 95) - np.percentile(e, 5)), 1)
    return m

def record(e, files, shown, loop, ears):
    path = os.path.join(audio, 'items', e['id'] + '.json'); old = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    same = old.get('sha256') == shown[0]['sha256']; heard = HEARD.get(e['id'])
    r = dict(v=1, id=e['id'], kind='sfx', title=e['title'], moment=e['moment'], files=files, bytes=shown[0]['bytes'], sha256=shown[0]['sha256'], seconds=shown[0]['seconds'],
             loop=dict(period_s=loop, tail_s=round(shown[0]['seconds'] - loop, 3), method='start the next pass exactly one period after the last and let the end of the last lie over its beginning') if loop else None,
             ch=1, rate=e['rate'] if loop else None, gain_db=0 if heard else QUIET[e['kind']], level_class=e['kind'],
             format=f"MP3, LAME VBR quality 5, {e['rate'] / 1000:g} kHz mono", made_by=e['by'], what=e['says'],
             measured=dict(integrated_lufs=shown[0]['lufs'], asked_lufs=e['level'], how='integrated over the file' if loop else 'the loudest 400 ms', played='from two speakers', **{k: v for k, v in shown[0].items() if k not in ('bytes', 'sha256', 'seconds', 'lufs')}),
             takes=[dict(file=f, bytes=m['bytes'], sha256=m['sha256'], seconds=m['seconds'], lufs=m['lufs'], true_peak_dbtp=m['true_peak_dbtp']) for f, m in zip(files, shown)] if len(files) > 1 else None,
             machine_ears=ears or (old.get('machine_ears') if same else None),
             heard=heard or dict(by=None, note='No person has listened to this file yet. It plays %d dB under its level until one has.' % -QUIET[e['kind']]),
             tool='tools/audio/sfx/build.py', made=old.get('made') if same else datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d'))
    parts = [{**{f: S[f] for f in ('author', 'licence', 'licence_name', 'licence_url')}, **S['files'][k]} for k in e['sources']]
    if e['by'] == REC:
        a = parts[0]
        r.update(author=a['author'], source=a['page'], source_file=a['file'], source_title=a['title'], source_sha256=a['sha256'], licence=a['licence'], licence_name=a['licence_name'], licence_url=a['licence_url'], licence_of_our_file=a['licence_name'] if a['licence'] == 'CC0' else a['licence'],
                 how='recorded', changes=f'Cut from "{a["title"]}"' + (' and ' + ' and '.join(f'"{p["title"]}" (' + p['page'] + ')' for p in parts[1:]) if parts[1:] else '') + '; hiss reduced where there was some, faded, level set. ' + e['says'])
        parts = parts[1:]
    else:
        r.update(author='Made for the project', source=e['script'], licence='original to the project', licence_of_our_file='original to the project', how=e['by'], changes='none: made by our own script' if e['by'] == SYN else 'Made by our own script over the recording "' + parts[0]['title'] + f'" ({parts[0]["author"]}; {parts[0]["licence_name"]}; ' + parts[0]['page'] + '). ' + e['says'])
    if parts: r['includes'] = [dict(title=p['title'], author=p['author'], source=p['page'], source_file=p['file'], source_sha256=p['sha256'], licence=p['licence'], licence_name=p['licence_name'], licence_url=p['licence_url'], changes='Cut, cleaned, filtered and laid into the effect.') for p in parts]
    r = {k: v for k, v in r.items() if v is not None or k == 'loop'}; text = json.dumps(r, indent=1, ensure_ascii=False) + '\n'
    if not os.path.exists(path) or open(path, encoding='utf-8').read() != text: open(path, 'w', encoding='utf-8').write(text)
    return sum(m['bytes'] for m in shown)

if __name__ == '__main__': main(sys.argv[1:])
