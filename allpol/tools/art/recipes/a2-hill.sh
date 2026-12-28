#!/bin/bash
# The first photographs (batch A2): the title, the Hill, the Centre Block, the Peace Tower, the Senate, a magazine
# cover and the favicon. This is the whole recipe: which photograph, which part of it, which grade, which slot.
# Run it again and the same files come out (a name carries the hash of its bytes, so nothing changes unless a
# number here does).
#
#   tools/art/recipes/a2-hill.sh DOWNLOADS WORK [slot id ...]
#
# DOWNLOADS  where tools/art/commons_import.py put the photographs, one new directory a run, outside the repository
# WORK       a scratch directory for the graded PNGs, outside the repository
# With no slot id, every slot of the batch is made.
#
# The photographs are fetched first, through the shared lock. Wikimedia answers 429 to a request for an original
# file from a shared address and asks for its own scaled copies in its standard sizes instead, so those are what
# is taken (--max-mb 0 --width 1920, or 3840 where the original is at least that wide). LIST is one title a line:
#
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a2-cand-1920  --max-mb 0 --width 1920
#       File:The Parliament of Canada (27249878088).jpg
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a2-cand-3840  --max-mb 0 --width 3840
#       File:Centre Block - Canadian Parliament (14579970598).jpg
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a2-tower-1920 --max-mb 0 --width 1920
#       File:Tour de la Paix de l'édifice du parlement à Ottawa (3933997015).jpg
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a2-senate-3840 --max-mb 0 --width 3840
#       File:Senate Chamber, Canadian Parliament Centre Block (14579981888).jpg
#
# All four are CC BY 2.0 at the source. Every crop below is in pixels of the fetched copy. What each crop leaves
# out, and what it could not, is in the slot's record under "changes" (assets/gen/items/<id>.json) and so in the
# credits. --quality 60 (the plan says 42): every file stays far under its cap and the stone keeps its grain.
#
# Not used, kept for whoever needs it: File:Centre Block - Parliament Hill.jpg (Saffron Blaze, CC BY-SA 3.0), the
# frontal view the plan first named for the title. A2_TITLE=saffron makes the title, its phone crop and the favicon
# from it instead (fetch it to DOWNLOADS/a2-frontal-1920 at --width 1920); those three records are then share-alike.
set -euo pipefail
DL=${1:?give the downloads directory}; WORK=${2:?give a scratch directory}; shift 2
ONLY=("$@")
HERE=$(cd "$(dirname "$0")/../../.." && pwd)        # allpol/
TREAT="python3 -I $HERE/tools/art/treat.py"
IMPORT="node $HERE/tools/art/import.mjs"
WHO="Art builder, batch A2"
Q=60
mkdir -p "$WORK"
want() { [ ${#ONLY[@]} -eq 0 ] && return 0; local s; for s in "${ONLY[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
scaled() { python3 -I -c "import json,sys; print(json.load(open(sys.argv[1]))['changes'])" "$1"; }
SLIDE="graded as a colour slide of the period (tools/art/treat.py grade"
SLIDE_CAP="Graded as a colour slide of the period (tools/art/treat.py grade"
SLIDE_END=": levels, halation, the stock's curves, a slight fall-off of light)"

HILL="$DL/a2-cand-1920/the-parliament-of-canada-27249878088.jpg"                            # 1920x1280, Michel Rathwell
HILL_REC="$DL/a2-cand-1920/records/the-parliament-of-canada-27249878088.json"
WALK="$DL/a2-cand-3840/centre-block-canadian-parliament-14579970598.jpg"                    # 3840x2560, Tony Webster
WALK_REC="$DL/a2-cand-3840/records/centre-block-canadian-parliament-14579970598.json"
TOWER="$DL/a2-tower-1920/tour-de-la-paix-de-l-difice-du-parlement-ottawa-3933997015.jpg"    # 1920x2891, abdallahh
TOWER_REC="$DL/a2-tower-1920/records/tour-de-la-paix-de-l-difice-du-parlement-ottawa-3933997015.json"
SENATE="$DL/a2-senate-3840/senate-chamber-canadian-parliament-centre-block-14579981888.jpg" # 3840x2560, Tony Webster
SENATE_REC="$DL/a2-senate-3840/records/senate-chamber-canadian-parliament-centre-block-14579981888.json"
FRONTAL="$DL/a2-frontal-1920/centre-block-parliament-hill.jpg"                              # 1920x1443, Saffron Blaze (not used)
FRONTAL_REC="$DL/a2-frontal-1920/records/centre-block-parliament-hill.json"

# ---------------------------------------------------------------- the Hill from the front lawn (title, summer header, favicon)
# A summer morning with nobody on the lawn or the steps, no vehicle and no crane; the Centennial Flame (1967) is in
# front. The whole frame is graded once. --balance 0: the frame is mostly sky, and pulling its average to grey turns
# a blue sky teal and the stone pink. Left in, a few pixels each: a sign at each side door and the peak of a marquee
# behind the tree at the right edge.
if [ "${A2_TITLE:-}" != saffron ] && { want title-hill || want title-hill-tall || want hill-summer || want favicon-32; }; then
  $TREAT grade "$HILL" "$WORK/hill.png" --balance 0
  H_SAID="$(scaled "$HILL_REC") $SLIDE_CAP --balance 0$SLIDE_END. Nobody and no vehicle is in the frame; two small signs at the side doors and the peak of a tent at the right edge are, a few pixels each."
fi
if [ "${A2_TITLE:-}" != saffron ]; then
  if want title-hill; then          # the upper 1080 px: the flag to the rim of the flame's basin; the phone crop is the full height
    $IMPORT "$WORK/hill.png" --id title-hill --quality $Q --crop 0,0,1920,1080 --focal 0.508,0.322 \
      --tall-size 780x975 --tall-cap 60000 --tall-crop 463,0,1024,1280 --tall-focal 0.508,0.322 \
      --season summer --hour day --credit "$HILL_REC" --changes "$H_SAID" --reviewed-by "$WHO"
  fi
  if want title-hill-tall; then     # the same phone crop as a slot of its own, for a caller that asks for it by id
    $IMPORT "$WORK/hill.png" --id title-hill-tall --quality $Q --aspect 4:5 --widths 780 --caps 60000 --webp 780 \
      --crop 463,0,1024,1280 --focal 0.508,0.322 \
      --season summer --hour day --credit "$HILL_REC" --changes "$H_SAID" --reviewed-by "$WHO"
  fi
  if want favicon-32; then          # the spire and the clock of the title photograph
    $IMPORT "$WORK/hill.png" --id favicon-32 --crop 835,160,280,280 \
      --season summer --hour day --credit "$HILL_REC" --changes "$H_SAID" --reviewed-by "$WHO"
  fi
fi
if want hill-summer; then           # 140 px lower: more lawn and the whole basin; the flag is above the cut. The strip sits on the front and the lawn.
  [ -f "$WORK/hill.png" ] || $TREAT grade "$HILL" "$WORK/hill.png" --balance 0
  H_SAID="$(scaled "$HILL_REC") $SLIDE_CAP --balance 0$SLIDE_END. Nobody and no vehicle is in the frame; two small signs at the side doors and the peak of a tent at the right edge are, a few pixels each."
  $IMPORT "$WORK/hill.png" --id hill-summer --quality $Q --crop 0,140,1920,1080 --focal 0.508,0.70 \
    --tall-crop 463,0,1024,1280 --tall-focal 0.508,0.45 \
    --season summer --hour day --credit "$HILL_REC" --changes "$H_SAID" --reviewed-by "$WHO"
fi

# ---------------------------------------------------------------- the title from the share-alike frontal view (only when asked for)
# Cut at 1155 px, just above the heads at the main doors: the visitors on the steps, the crowd barriers and the
# vehicle parked at the left edge are all below the cut.
if [ "${A2_TITLE:-}" = saffron ] && { want title-hill || want title-hill-tall || want favicon-32; }; then
  $TREAT grade "$FRONTAL" "$WORK/frontal.png" --crop 0,60,1920,1095 --balance 0
  F_SAID="$(scaled "$FRONTAL_REC") Cut to the upper 1920x1095 px of that copy (from 0,60), which leaves out the visitors at the doors and on the steps, the crowd barriers and a parked vehicle; converted from Adobe RGB to sRGB; $SLIDE --balance 0$SLIDE_END."
  if want title-hill; then
    $IMPORT "$WORK/frontal.png" --id title-hill --quality $Q --crop 0,15,1920,1080 --focal 0.4984,0.4137 \
      --tall-size 780x975 --tall-cap 60000 --tall-crop 519,0,876,1095 --tall-focal 0.4984,0.4137 \
      --season summer --hour day --credit "$FRONTAL_REC" --changes "$F_SAID" --reviewed-by "$WHO"
  fi
  if want title-hill-tall; then
    $IMPORT "$WORK/frontal.png" --id title-hill-tall --quality $Q --aspect 4:5 --widths 780 --caps 60000 --webp 780 \
      --crop 519,0,876,1095 --focal 0.4984,0.4137 \
      --season summer --hour day --credit "$FRONTAL_REC" --changes "$F_SAID" --reviewed-by "$WHO"
  fi
  if want favicon-32; then
    $IMPORT "$WORK/frontal.png" --id favicon-32 --crop 777,170,360,360 \
      --season summer --hour day --credit "$FRONTAL_REC" --changes "$F_SAID" --reviewed-by "$WHO"
  fi
fi

# ---------------------------------------------------------------- the Centre Block from the walk
# Looking up at the tower and the front under a heavy sky: no leaf, no snow, nobody. The upper 2160 px; the doors
# and the wall beside them are below the cut. The strip of the stage sits on the stone: the foot of the tower, the roofs, the pavilion beside it.
if want place-centre-block; then
  $TREAT grade "$WALK" "$WORK/walk.png" --crop 0,0,3840,2160
  $IMPORT "$WORK/walk.png" --id place-centre-block --quality $Q --focal 0.36,0.92 --hour day --credit "$WALK_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$WALK_REC") Cut to the upper 3840x2160 px of that copy; $SLIDE$SLIDE_END. Nobody and nothing later than 1979 is in the frame."
fi

# ---------------------------------------------------------------- the Peace Tower against the sky (and the unity cover)
# A long lens on the top of the tower: the flag, the copper roof, the clock. The wide plate is the clock stage (a
# 16:9 band is all a tall frame gives at full width); the phone crop and the cover run from the flag to the clock.
if want place-peace-tower || want cover-unity; then
  $TREAT grade "$TOWER" "$WORK/tower.png" --balance 0
  P_SAID="$(scaled "$TOWER_REC") $SLIDE_CAP --balance 0$SLIDE_END. Nothing but the tower, the flag and the sky is in the frame."
fi
if want place-peace-tower; then
  $IMPORT "$WORK/tower.png" --id place-peace-tower --quality $Q --crop 0,1600,1920,1080 --focal 0.44,0.776 \
    --tall-crop 0,250,1920,2400 --tall-focal 0.44,0.776 \
    --hour day --credit "$TOWER_REC" --changes "$P_SAID" --reviewed-by "$WHO"
fi
if want cover-unity; then
  $IMPORT "$WORK/tower.png" --id cover-unity --quality $Q --crop 0,250,1920,2560 --focal 0.44,0.776 \
    --hour day --credit "$TOWER_REC" --changes "$P_SAID" --reviewed-by "$WHO"
fi

# ---------------------------------------------------------------- the Senate chamber
# Cut below the white moving-head lamps on the upper ledges and above the mesh office chairs at the clerks' table
# (both later than 1979); the chandelier's chains and the ceiling go with them. --balance 0.2: the room is gold and
# red by nature. Small lamps remain on the ledges.
if want place-senate; then
  $TREAT grade "$SENATE" "$WORK/senate.png" --crop 911,1130,2258,1270 --balance 0.2
  $IMPORT "$WORK/senate.png" --id place-senate --quality $Q --focal 0.52,0.72 --hour day --credit "$SENATE_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$SENATE_REC") Cut to 2258x1270 px of that copy (from 911,1130), which leaves out the modern stage lamps on the upper ledges and the modern office chairs at the table; $SLIDE --balance 0.2$SLIDE_END. Small lamps remain on the ledges."
fi

echo "now run: node tools/credits/build.mjs  and  node tools/art/import.mjs check"
