#!/usr/bin/env bash
# One candidate from its score to everything delivered:  tools/make.sh SCORE.py [quick]
#   stems (fluidsynth and the modelled tine piano) -> room -> master WAV (-16 LUFS) -> MP3 (LAME V4)
#   -> level of each instrument (stems_report.py; the stems are then deleted) -> measurements (analyse.py),
#   spectrogram, machine ears (ears.py; skipped with 'quick')
# Heavy: run it as  /home/user/realism-work/bin/with-render-lock tools/make.sh scores/NAME.py
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(dirname "$here")"; score="$1"; quick="${2:-}"
PY=/usr/bin/python3.12; VPY=/home/user/realism-work/music/venv/bin/python; export PYTHONDONTWRITEBYTECODE=1
id="$($PY -c 'import sys,importlib.util; s=importlib.util.spec_from_file_location("c",sys.argv[1]); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(m.ID)' "$score")"
mkdir -p "$root/work" "$root/out"
RENDER_THREADS="${RENDER_THREADS:-1}" $PY "$here/render.py" "$score" "$root/work" --lufs -16 --tp "${TP:--2.0}" > "$root/work/$id.render.log"
mv "$root/work/$id.wav" "$root/out/$id.wav"; cp "$root/work/$id.render.json" "$root/out/$id.render.json"
$PY "$here/stems_report.py" "$score" "$root/work" > "$root/out/$id.stems.txt" 2>&1 || true
rm -rf "$root/work/stems/$id"      # the stems of one piece are about a gigabyte: measured, then removed (disk budget)
lame --quiet -V 4 "$root/out/$id.wav" "$root/out/$id.mp3"
$PY "$here/analyse.py" "$root/out/$id.mp3" --json "$root/out/$id.analysis.mp3.json" > "$root/out/$id.analysis.txt" 2>&1 || true
$PY "$here/analyse.py" "$root/out/$id.wav" --json "$root/out/$id.analysis.wav.json" >> "$root/out/$id.analysis.txt" 2>&1 || true
if [ "$quick" != quick ]; then
  $VPY "$here/spectrogram.py" "$root/out/$id.wav" "$root/out/$id.spectrogram.png" "$id" 2> "$root/work/$id.spec.err" || echo "spectrogram failed" >&2
  $VPY /home/user/realism-work/music/ears/ears.py --json "$root/out/$id.mp3" > "$root/out/$id.ears.json" 2> "$root/work/$id.ears.err" || echo "ears failed" >&2
  $VPY /home/user/realism-work/music/ears/ears.py "$root/out/$id.mp3" > "$root/out/$id.ears.txt" 2>> "$root/work/$id.ears.err" || true
fi
echo "done $id"
