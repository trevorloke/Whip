#!/usr/bin/env bash
# Rebuilds the score from source with one command:   tools/audio/build.sh [WORK_DIR] [ID ...]
#
#   1. the harmony checker reads every score (parallel fifths and octaves between independent voices stop the build)
#   2. each score is rendered instrument by instrument, seated in the hall and mastered  -> WORK_DIR/<id>.wav
#   3. the master is encoded                                                             -> assets/audio/music/<id>.mp3
#   4. the MP3 is measured, held to the gates and recorded                               -> assets/audio/items/<id>.json
#   5. the index is rewritten                                                            -> assets/audio/index.json
#
# WORK_DIR (default $ALLPOL_AUDIO_WORK, else a directory under $TMPDIR) holds masters and stems. They are never
# committed, and neither are soundfonts. On a shared machine run the whole command through the render lock.
# The same sources, soundfonts and tool versions give the same bytes: the humanising uses fixed seeds.
# Needs: /usr/bin/python3.12 with numpy and scipy, fluidsynth, ffmpeg with libmp3lame, and the soundfonts
# (see setup.sh; SALAMANDER_SF2 names the piano).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; audio="$(cd "$here/../../assets/audio" && pwd)"
work="${1:-${ALLPOL_AUDIO_WORK:-${TMPDIR:-/tmp}/allpol-audio}}"; shift || true
mkdir -p "$work" "$audio/music" "$audio/items"
PY="${ALLPOL_PYTHON:-/usr/bin/python3.12}"; export PYTHONDONTWRITEBYTECODE=1
"$PY" "$here/check_harmony.py"
for score in "$here"/scores/*.py; do
  id="$("$PY" -c 'import sys,os; sys.path.insert(0, sys.argv[2]); import check_harmony; print(check_harmony.load(sys.argv[1]).ID)' "$score" "$here")"
  if [ "$#" -gt 0 ] && ! printf '%s\n' "$@" | grep -qx "$id"; then continue; fi
  "$PY" "$here/render.py" "$score" "$work" --lufs -18 --tp "${ALLPOL_AUDIO_TP:--2.0}" >/dev/null
  ffmpeg -v error -y -i "$work/$id.wav" -map_metadata -1 -fflags +bitexact -flags:a +bitexact -c:a libmp3lame -q:a 4 "$audio/music/$id.mp3"
done
"$PY" "$here/write_items.py" "$work" "$@"
"$PY" "$here/build_index.py"
