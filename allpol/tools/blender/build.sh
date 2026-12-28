#!/bin/bash
# The desk and the window, from the scripts to the picture slots (batch A9).
#
#   tools/blender/build.sh ASSETS DUSK_PHOTO WORK [frame ...]
#
# ASSETS      where tools/blender/fetch.py put the outside models and surfaces:  python3 -I tools/blender/fetch.py ASSETS
# DUSK_PHOTO  the photograph behind the dusk window (tools/blender/views.py says which), with its record beside it in
#             records/, as tools/art/commons_import.py leaves them
# WORK        a scratch directory outside the repository: prints, views, renders
# frames      win-dusk win-night win-morning room-mp-office room-mp-office-day-2 room-mp-office-lamp
#             room-mp-office-lamp-2; all seven when none is named
#
# Needs Blender 4 (Cycles, on the processor), python3 with numpy and Pillow (with AVIF), node with the repository's
# packages, and OIDN: the path of Open Image Denoise's oidnDenoise (without it the pictures keep their render noise).
# STEP=render makes the pictures only; STEP=import puts pictures already in WORK into the library, after they have been
# looked at. RUN names a wrapper for the heavy step (RUN=with-render-lock on a shared machine).
set -euo pipefail
SRC=${1:?give the fetched assets}; DUSK=${2:?give the dusk photograph}; WORK=${3:?give a scratch directory}; shift 3
ALL=(win-dusk win-night win-morning room-mp-office room-mp-office-day-2 room-mp-office-lamp room-mp-office-lamp-2)
[ $# -gt 0 ] && ALL=("$@")
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
STEP=${STEP:-all}; RUN=${RUN:-}; OIDN=${OIDN:-}
SRC=$(realpath "$SRC"); DUSK=$(realpath "$DUSK"); mkdir -p "$WORK/out"; WORK=$(realpath "$WORK")

frame_of() { case $1 in win-*) echo "window ${1#win-}";; room-mp-office) echo "desk day";; *) echo "desk ${1#room-mp-office-}";; esac; }
view_of() { case $1 in win-dusk) echo dusk;; win-night|*lamp*) echo night;; *) echo morning;; esac; }

if [ "$STEP" != import ]; then
  python3 -I "$HERE/fetch.py" "$SRC" --check
  python3 -I "$HERE/prints.py" "$WORK/prints"
  python3 -I "$HERE/views.py" "$ROOT/assets/gen" "$DUSK" "$WORK/views"
  for id in "${ALL[@]}"; do
    read -r scene frame <<<"$(frame_of "$id")"
    # the plate is the middle 16:9 of a 4:3 picture; the phone's crop is an upright cut of the same
    if [ "$scene" = window ]; then size="w=1304 h=978 spp=${SPP:-64}"; else size="w=1920 h=1440 spp=${SPP:-26}"; fi
    $RUN blender -b --python-exit-code 1 -P "$HERE/$scene.py" -- "frame=$frame" "photo=$WORK/views/$(view_of "$id").png" "src=$SRC" \
      "prints=$WORK/prints" "out=$WORK/out/$id.png" ${OIDN:+"oidn=$OIDN"} $size > "$WORK/out/$id.log" 2>&1 || { tail -5 "$WORK/out/$id.log"; exit 1; }
    grep -E '^(RENDER|SAVED|no denoiser)' "$WORK/out/$id.log"
  done
fi
[ "$STEP" = render ] && exit 0

for id in "${ALL[@]}"; do
  read -r scene frame <<<"$(frame_of "$id")"
  python3 -I "$HERE/record.py" "$id" "$(view_of "$id")" "$ROOT/assets/gen/items" "$DUSK" "$WORK/out/$id.json"
  args=(--credit "$WORK/out/$id.json" --back "$WORK/out/$id-back.png" --front "$WORK/out/$id-front.png" --reviewed-by "Art builder, batch A9")
  case $id in
    win-dusk)    args+=(--hour dusk    --focal 0.40,0.30 --tall-crop 40,0,783,978  --tall-focal 0.40,0.47);;
    win-night)   args+=(--hour night   --focal 0.40,0.30 --tall-crop 40,0,783,978  --tall-focal 0.40,0.47);;
    win-morning) args+=(--hour morning --focal 0.50,0.30 --tall-crop 60,0,783,978 --tall-focal 0.45,0.47);;
    room-mp-office)        args+=(--hour day   --focal 0.50,0.125 --tall-crop 90,0,1152,1440 --tall-focal 0.42,0.50);;
    room-mp-office-day-2)  args+=(--hour day   --focal 0.45,0.58 --tall-crop 240,0,1152,1440 --tall-focal 0.45,0.50 --frame-of room-mp-office --frame day-2);;
    room-mp-office-lamp)   args+=(--hour night --focal 0.50,0.125 --tall-crop 90,0,1152,1440 --tall-focal 0.42,0.50 --frame-of room-mp-office --frame lamp);;
    room-mp-office-lamp-2) args+=(--hour night --focal 0.45,0.58 --tall-crop 240,0,1152,1440 --tall-focal 0.45,0.50 --frame-of room-mp-office --frame lamp-2);;
  esac
  if [ "$scene" = window ]; then args+=(--crop 0,122,1304,734 --quality 58 --widths 1280,640 --caps 30000,12000 --tall-size 780x975 --tall-cap 24000 --layer-cap 30000)
  else args+=(--crop 0,180,1920,1080 --quality 58 --layer-cap 70000); fi
  node "$ROOT/tools/art/import.mjs" "$WORK/out/$id.png" --id "$id" "${args[@]}"
done
node "$ROOT/tools/credits/build.mjs"
