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
# The player's desk from straight above (batch A23) has targets of its own, which need no photograph (give - for it):
#   desk-above-morning|afternoon|dusk|night      the surface, wide and tall
#   desk-paper-morning|afternoon|dusk|night      the light on paper there, wide and tall
#   desk-<thing>-day|lamp                        telephone keys cup folder diary plate plate-cracked plate-gone
#                                                print-back drawer newspaper tag
#   desk                                         all of them
#
# Needs Blender 4 (Cycles, on the processor), python3 with numpy and Pillow (with AVIF), node with the repository's
# packages, and OIDN: the path of Open Image Denoise's oidnDenoise (without it the pictures keep their render noise).
# STEP=render makes the pictures only; STEP=import puts pictures already in WORK into the library, after they have been
# looked at. RUN names a wrapper for the heavy step (RUN=with-render-lock on a shared machine).
set -euo pipefail
SRC=${1:?give the fetched assets}; DUSK=${2:?give the dusk photograph}; WORK=${3:?give a scratch directory}; shift 3
ALL=(win-dusk win-night win-morning room-mp-office room-mp-office-day-2 room-mp-office-lamp room-mp-office-lamp-2)
[ $# -gt 0 ] && ALL=("$@")
DESK=(); ROOMS=()
for id in "${ALL[@]}"; do
  if [ "$id" = desk ]; then
    for l in morning afternoon dusk night; do DESK+=("desk-above-$l" "desk-paper-$l"); done
    for t in telephone keys cup folder diary plate plate-cracked plate-gone print-back drawer newspaper tag; do DESK+=("desk-$t-day" "desk-$t-lamp"); done
  elif [[ $id == desk-* ]]; then DESK+=("$id"); else ROOMS+=("$id"); fi
done
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd)
STEP=${STEP:-all}; RUN=${RUN:-}; OIDN=${OIDN:-}
SRC=$(realpath "$SRC"); [ "$DUSK" = - ] || DUSK=$(realpath "$DUSK"); mkdir -p "$WORK/out"; WORK=$(realpath "$WORK")

frame_of() { case $1 in win-*) echo "window ${1#win-}";; room-mp-office) echo "desk day";; *) echo "desk ${1#room-mp-office-}";; esac; }
view_of() { case $1 in win-dusk) echo dusk;; win-night|*lamp*) echo night;; *) echo morning;; esac; }

# one render of the desk from above: script, picture, width, height, samples, and the rest as KEY=VALUE
above() {
  local s=$1 o=$2 w=$3 h=$4 n=$5; shift 5
  $RUN blender -b --python-exit-code 1 -P "$HERE/$s.py" -- "src=$SRC" "prints=$WORK/prints" "out=$WORK/out/$o.png" ${OIDN:+"oidn=$OIDN"} "w=$w" "h=$h" "spp=${SPP:-$n}" "$@" > "$WORK/out/$o.log" 2>&1 || { tail -5 "$WORK/out/$o.log"; exit 1; }
  grep -E '^(RENDER|SAVED|PAPER|BOX|no denoiser)' "$WORK/out/$o.log"
}
# a frame's name in the library: the morning and the day are the slot's own picture, every other light a frame of it
desk_args() {
  local slot=${1%-*} light=${1##*-}
  case $light in morning|day) echo "--id $slot";; *) echo "--id $1 --frame-of $slot --frame $light";; esac
}

if [ "$STEP" != import ]; then
  python3 -I "$HERE/fetch.py" "$SRC" --check
  python3 -I "$HERE/prints.py" "$WORK/prints"
  for id in ${DESK[@]+"${DESK[@]}"}; do
    slot=${id%-*}; light=${id##*-}
    case $slot in
      desk-above) above above "$id" 2640 1200 48 "light=$light"; above above "$id-tall" 780 3000 40 "light=$light" shape=tall;;
      desk-paper) above above "$id" 1100 500 128 "light=$light" part=paper; above above "$id-tall" 390 1500 128 "light=$light" part=paper shape=tall;;
      *) above above_things "$id" 10 10 96 "thing=${slot#desk-}" "light=$light";;
    esac
  done
  [ ${#ROOMS[@]} -gt 0 ] && python3 -I "$HERE/views.py" "$ROOT/assets/gen" "$DUSK" "$WORK/views"
  for id in ${ROOMS[@]+"${ROOMS[@]}"}; do
    read -r scene frame <<<"$(frame_of "$id")"
    # the plate is the middle 16:9 of a 4:3 picture; the phone's crop is an upright cut of the same
    if [ "$scene" = window ]; then size="w=1304 h=978 spp=${SPP:-64}"; else size="w=1920 h=1440 spp=${SPP:-26}"; fi
    $RUN blender -b --python-exit-code 1 -P "$HERE/$scene.py" -- "frame=$frame" "photo=$WORK/views/$(view_of "$id").png" "src=$SRC" \
      "prints=$WORK/prints" "out=$WORK/out/$id.png" ${OIDN:+"oidn=$OIDN"} $size > "$WORK/out/$id.log" 2>&1 || { tail -5 "$WORK/out/$id.log"; exit 1; }
    grep -E '^(RENDER|SAVED|no denoiser)' "$WORK/out/$id.log"
  done
fi
[ "$STEP" = render ] && exit 0

for id in ${DESK[@]+"${DESK[@]}"}; do
  slot=${id%-*}; light=${id##*-}; png=$WORK/out/$id.png
  python3 -I "$HERE/record.py" --desk "$slot" "$light" "$WORK/out/$id.json"
  read -r -a args <<<"$(desk_args "$id")"
  args+=(--credit "$WORK/out/$id.json" --reviewed-by "Art builder, batch A23")
  size=$(python3 -I -c 'import sys; from PIL import Image; print(*Image.open(sys.argv[1]).size)' "$png"); W=${size% *}; H=${size#* }
  case $slot in
    desk-above) args+=(--hour "$light" --focal 0.2,0.2 --aspect 11:5 --widths 2640,1760,880 --caps 260000,60000,40000 --quality "${QUALITY:-54}" --webp 1760 --tall-source "$WORK/out/$id-tall.png" --tall-size 780x3000 --tall-cap 130000);;
    desk-paper) args+=(--hour "$light" --aspect 11:5 --widths 1100 --caps 15000 --quality 86 --webp 1100 --tall-source "$WORK/out/$id-tall.png" --tall-size 390x1500 --tall-cap 15000);;
    *) args+=(--hour "$light" --aspect "$W:$H" --widths "$W" --caps 40000 --quality 62 --webp "$((W / 2))");;
  esac
  node "$ROOT/tools/art/import.mjs" "$png" "${args[@]}"
done
for id in ${ROOMS[@]+"${ROOMS[@]}"}; do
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
