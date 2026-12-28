#!/usr/bin/python3.12
"""The analysis writer. Usage: write_items.py WORK_DIR [ID ...]
For each cue rendered into WORK_DIR (by render.py) and encoded into assets/audio/music/<id>.mp3 (by build.sh):
measure the MP3 as shipped, refuse it if it fails a gate (analyse.py GATES), and write its record
assets/audio/items/<id>.json: what it is, how long, where it loops, its measured loudness, peak and tone, the first
notes of its tune, what the harmony checker said, the sample sets with their licences and the sha256 of each
soundfont file, and the tool versions. The record is in the form the credits tool reads (author, source, licence,
licence_of_our_file, changes), with the sample sets under "samples". Exit status 1 if any cue fails a gate."""
import sys, os, json, hashlib, datetime
sys.dont_write_bytecode = True
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
import analyse, check_harmony

audio = os.path.normpath(os.path.join(here, '..', '..', 'assets', 'audio'))

def main(work, only):
    failed = 0
    for f in sorted(os.listdir(os.path.join(here, 'scores'))):
        if not f.endswith('.py'): continue
        path = os.path.join(here, 'scores', f); mod = check_harmony.load(path)
        if only and mod.ID not in only: continue
        facts = json.load(open(os.path.join(work, mod.ID + '.render.json')))
        mp3 = os.path.join(audio, 'music', mod.ID + '.mp3'); nbytes = os.path.getsize(mp3)
        m = analyse.analyse(mp3, facts['loop_period_s']); bad = analyse.gate(m, nbytes)
        h = check_harmony.check(mod)
        if h['problems']: bad.append(f"{len(h['problems'])} voice-leading problems")
        digest = hashlib.sha256(open(mp3, 'rb').read()).hexdigest()
        rec_path = os.path.join(audio, 'items', mod.ID + '.json')
        old = json.load(open(rec_path, encoding='utf-8')) if os.path.exists(rec_path) else {}
        made = old.get('made') if old.get('sha256') == digest else datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
        rec = dict(
            v=1, id=mod.ID, kind='music', title=mod.TITLE, files=[f'music/{mod.ID}.mp3'], bytes=nbytes, sha256=digest,
            seconds=m['seconds'], loop=(dict(period_s=facts['loop_period_s'], tail_s=round(m['seconds'] - facts['loop_period_s'], 3),
                                             method='start the next pass exactly one period after the last and let the tail of the last ring on under it') if facts['loop_period_s'] else None),
            form=mod.KIND, key=mod.KEY, tempo_bpm=mod.TEMPO, bars=facts['bars'], format='MP3, LAME VBR quality 4, 44.1 kHz stereo',
            measured=dict(integrated_lufs=m['integrated_lufs'], true_peak_dbtp=m['true_peak_dbtp'], loudness_range_lu=m['lra_lu'],
                          centroid_hz=m['centroid_hz'], presence_db=m['presence_db'], spectrum_db_rel_total=m['spectrum_db_rel_total'],
                          longest_silence_s=m['longest_silence_s'], dc_offset=m['dc_offset'], clipped_samples=m['clipped_samples'],
                          dullest_stretch=m['dullest_stretch'], seam_step=m['seam_step'], step_across_seam=(m['loop']['step_across_seam'] if m.get('loop') else None),
                          largest_step_anywhere=(m['loop']['largest_step_anywhere'] if m.get('loop') else None),
                          loop_overlapped_peak_dbfs=(m['loop']['overlapped_peak_dbfs'] if m.get('loop') else None),
                          stereo=m['stereo'], limiter_max_reduction_db=facts['limiter_max_reduction_db'], reverb_minus_dry_db=facts['wet_minus_dry_db']),
            tune=dict(first_notes_midi=h['tune'], intervals=h['intervals']),
            harmony=dict(checked_voices=h['voices'], problems=len(h['problems']), notes=h['notes']),
            heard=(old['heard'] if old.get('sha256') == digest and old.get('heard') else   # the same bytes keep what a person said of them
                   dict(by=None, note='No person has listened to this file. Every figure in this record is a measurement or a statement about the written notes.')),
            how='Composed for the project. The score is data (tools/audio/scores); each instrument is rendered alone with fluidsynth, seated in one synthesised hall, mastered to -18 LUFS and encoded with LAME.',
            tool='tools/audio/build.sh', score='tools/audio/scores/' + f, made=made, tools=facts['tools'],
            instruments=[dict(part=p['name'], sample_set=next(s['key'] for s in facts['sample_sets'] if p['name'] in s['parts']), program=p['program']) for p in facts['parts']],
            samples=[dict(name=s['name'], author=s['author'], source=s['source'], licence=s['licence'], licence_note=s['licence_note'],
                          file=s['file'], bytes=s['bytes'], sha256=s['sha256'], used_for=s['parts']) for s in facts['sample_sets']],
            author='Composed for the project', source='tools/audio/scores/' + f, licence='original to the project',
            licence_of_our_file='original to the project', changes='none: rendered from our own score with the sample sets listed under samples')
        print(f"{mod.ID}: {m['seconds']} s, {nbytes} bytes, {m['integrated_lufs']} LUFS, {m['true_peak_dbtp']} dBTP, centroid {m['centroid_hz']} Hz, "
              f"2-8 kHz {m['presence_db']} dB, seam {rec['measured']['seam_step']}, harmony problems {len(h['problems'])}" + (('  FAILS: ' + '; '.join(bad)) if bad else '  passes'))
        if bad: failed += 1; continue
        text = json.dumps(rec, indent=1, ensure_ascii=False) + '\n'
        if not os.path.exists(rec_path) or open(rec_path, encoding='utf-8').read() != text: open(rec_path, 'w', encoding='utf-8').write(text)
    return failed

if __name__ == '__main__':
    sys.exit(1 if main(sys.argv[1], set(sys.argv[2:])) else 0)
