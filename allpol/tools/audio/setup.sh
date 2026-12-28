#!/usr/bin/env bash
# Installs what the audio pipeline needs on a fresh build machine. Run as root. Safe to run twice.
# The GAME needs none of this: the encoded cues are committed (allpol/assets/audio/) and the browser only plays files.
# Nothing this script fetches or installs is ever committed: soundfonts stay on the machine.
set -euo pipefail
PKGS="fluidsynth fluid-soundfont-gm musescore-general-soundfont-lossless ffmpeg lame python3.12 python3-numpy python3-scipy xz-utils curl"
need=""; for p in $PKGS; do dpkg -s "$p" >/dev/null 2>&1 || need="$need $p"; done
if [ -n "$need" ]; then
  for try in 1 2 3 4 5; do
    if apt-get install -y --no-install-recommends $need; then break; fi
    echo "apt busy or failed (try $try); waiting"; sleep 15; [ "$try" = 2 ] && apt-get update || true
  done
fi
# The pipeline runs under the system Python that owns python3-numpy and python3-scipy (3.12 on the build image).
# If "python3" is a newer Python with its own numpy, the packaged scipy may not load under it.
PY=/usr/bin/python3.12
$PY -c "import numpy, scipy.signal; print('python ok: numpy', numpy.__version__, 'scipy', scipy.__version__)"
for f in /usr/share/sounds/sf2/FluidR3_GM.sf2 /usr/share/sounds/sf2/MuseScore_General_Full.sf2; do [ -s "$f" ] && echo "soundfont ok: $f" || { echo "MISSING $f"; exit 1; }; done
encoders="$(ffmpeg -hide_banner -encoders 2>/dev/null || true)"
case "$encoders" in *libmp3lame*) echo "ffmpeg ok: libmp3lame";; *) echo "ffmpeg has no libmp3lame"; exit 1;; esac
# Salamander Grand Piano V3 (Alexander Holm, CC BY 3.0): the piano that leads every cue. 310 MB to fetch, 1.2 GB unpacked.
# Without it render.py falls back to the MuseScore piano and says so; the records would then name that soundfont.
SAL_DIR="${SALAMANDER_DIR:-/opt/soundfonts/salamander}"
SAL="$SAL_DIR/SalamanderGrandPiano-SF2-V3+20200602/SalamanderGrandPiano-V3+20200602.sf2"
if [ "${WITH_SALAMANDER:-1}" = 1 ] && [ ! -s "$SAL" ]; then
  mkdir -p "$SAL_DIR"
  curl -fsSL -A "Mozilla/5.0 (compatible; asset-research/1.0)" -o "$SAL_DIR/salamander.tar.xz" \
    "https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPiano-SF2-V3+20200602.tar.xz" \
    && tar -xJf "$SAL_DIR/salamander.tar.xz" -C "$SAL_DIR" && rm -f "$SAL_DIR/salamander.tar.xz" || echo "Salamander not fetched"
fi
echo "export SALAMANDER_SF2=\"$SAL\""
echo "setup done"
