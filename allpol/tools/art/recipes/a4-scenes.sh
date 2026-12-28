#!/bin/bash
# The acceptance scenes (batch A4): the House of Commons chamber and its three cuts, the vault of Confederation
# Hall, the door of the chamber, the Hill at dusk and at night, Rideau Hall and its ballroom. This is the whole
# recipe: which photograph, which part of it, which grade, which slot. Run it again and the same files come out.
#
#   tools/art/recipes/a4-scenes.sh DOWNLOADS WORK [slot id ...]
#
# DOWNLOADS  where tools/art/commons_import.py put the photographs, one new directory a run, outside the repository
# WORK       a scratch directory for the graded PNGs, outside the repository
# With no slot id, every slot of the batch is made.
#
# The photographs are fetched first, through the shared lock, as Wikimedia's own scaled copies (it refuses
# originals to a shared address): --max-mb 0 --width 1920, or 3840 where the original is at least that wide.
#
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a4-full-1920 --max-mb 0 --width 1920
#       File:Commons-chamber.jpg                                                     Makaristos, public domain
#       File:Commons-doorway.jpg                                                     Makaristos, public domain
#       File:Parliament of Canada, Wellington St, Ottawa (491685) (9450216916).jpg   Robert Linsdell, CC BY 2.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a4-full-3840 --max-mb 0 --width 3840
#       File:Commons-seats.jpg                                                       Makaristos, public domain
#       File:House of Commons in the Canadian Parliament - panoramio.jpg             Jiaqian AirplaneFan, CC BY 3.0
#       File:Among the Trees.jpg                                                     Owen Byrne, CC BY 2.0
#       File:Parliament Hill, Wellington St, Ottawa (491985) (9447715451).jpg        Robert Linsdell, CC BY 2.0
#       File:Ottawa - ON - Parlamentshügel nachts.jpg                                Wladyslaw, CC BY-SA 3.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a4-full2-1920 --max-mb 0 --width 1920
#       File:Rideau Hall (8924873686).jpg                                            rhdouglas, CC BY 2.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a4-full4-3840 --max-mb 0 --width 3840
#       File:Inside Rideau Hall in 2026 - 21.jpg                                     Hayden Soloviev, CC BY 4.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a4-full5-1920 --max-mb 0 --width 1920
#       File:Peace Tower in fog Ottawa 2010.jpg                                      Richard Penn, CC BY 2.0
#       File:Ottawa Nightscape (79596033).jpeg                                       Georgios Tzanakis, CC BY 3.0
#
# The licence of each is read from Wikimedia's record by the importer and is in the slot's record. Every crop
# below is in pixels of the fetched copy. What each crop leaves out, and what it could not, is in the record under
# "changes" and so in the credits. --quality 60, as in A2: every file is brought under its cap by the importer.
#
# One share-alike source: the Hill at dusk (hill-dusk and title-hill-dusk). No frame under a plainer licence
# showed the Hill in the blue hour without a light show; our two files are offered under CC BY-SA 3.0.
#
# The Ballroom of Rideau Hall is not here: both photographs of it carry stage lamps along the cornice, a security
# camera and a work on the far wall later than 1979, and no cut at plate size leaves them out.
set -euo pipefail
DL=${1:?give the downloads directory}; WORK=${2:?give a scratch directory}; shift 2
ONLY=("$@")
HERE=$(cd "$(dirname "$0")/../../.." && pwd)        # allpol/
TREAT="python3 -I $HERE/tools/art/treat.py"
IMPORT="node $HERE/tools/art/import.mjs"
WHO="Art builder, batch A4"
Q=60
mkdir -p "$WORK"
want() { [ ${#ONLY[@]} -eq 0 ] && return 0; local s; for s in "${ONLY[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
grade() { local dst="$2"; [ -f "$dst" ] && { echo "kept $dst"; return 0; }; $TREAT grade "$@"; }   # a graded PNG already in WORK is kept: empty WORK to grade again
scaled() { python3 -I -c "import json,sys; print(json.load(open(sys.argv[1]))['changes'])" "$1"; }
SLIDE="graded as a colour slide of the period (tools/art/treat.py grade"
SLIDE_END=": levels, halation, the stock's curves, a slight fall-off of light)"

CHAMBER="$DL/a4-full-1920/commons-chamber.jpg"                                               # 1920x1424, Makaristos
CHAMBER_REC="$DL/a4-full-1920/records/commons-chamber.json"
SEATS="$DL/a4-full-3840/commons-seats.jpg"                                                   # 3840x2560, Makaristos
SEATS_REC="$DL/a4-full-3840/records/commons-seats.json"
CHAIR="$DL/a4-full-1920/parliament-of-canada-wellington-st-ottawa-491685-9450216916.jpg"     # 1920x1079, Robert Linsdell
CHAIR_REC="$DL/a4-full-1920/records/parliament-of-canada-wellington-st-ottawa-491685-9450216916.json"
WIDE="$DL/a4-full-3840/house-of-commons-in-the-canadian-parliament-panoramio.jpg"            # 3840x2552, Jiaqian AirplaneFan
WIDE_REC="$DL/a4-full-3840/records/house-of-commons-in-the-canadian-parliament-panoramio.json"
DOOR="$DL/a4-full-1920/commons-doorway.jpg"                                                  # 1920x2572, Makaristos
DOOR_REC="$DL/a4-full-1920/records/commons-doorway.json"
VAULT="$DL/a4-full-3840/among-the-trees.jpg"                                                 # 3840x2560, Owen Byrne
VAULT_REC="$DL/a4-full-3840/records/among-the-trees.json"
NIGHT="$DL/a4-full-3840/parliament-hill-wellington-st-ottawa-491985-9447715451.jpg"          # 3840x2880, Robert Linsdell
NIGHT_REC="$DL/a4-full-3840/records/parliament-hill-wellington-st-ottawa-491985-9447715451.json"
DUSK="$DL/a4-full-3840/ottawa-on-parlamentsh-gel-nachts.jpg"                                 # 3840x2028, Wladyslaw
DUSK_REC="$DL/a4-full-3840/records/ottawa-on-parlamentsh-gel-nachts.json"
FRONT="$DL/a4-full2-1920/rideau-hall-8924873686.jpg"                                         # 1920x1440, rhdouglas
FRONT_REC="$DL/a4-full2-1920/records/rideau-hall-8924873686.json"
DRIVE="$DL/a4-full4-3840/inside-rideau-hall-in-2026-21.jpg"                                  # 3840x2880, Hayden Soloviev
DRIVE_REC="$DL/a4-full4-3840/records/inside-rideau-hall-in-2026-21.json"
FOG="$DL/a4-full5-1920/peace-tower-in-fog-ottawa-2010.jpg"                                   # 1920x1462, Richard Penn
FOG_REC="$DL/a4-full5-1920/records/peace-tower-in-fog-ottawa-2010.json"
SNOW="$DL/a4-full5-1920/ottawa-nightscape-79596033.jpeg"                                     # 1920x1280, Georgios Tzanakis
SNOW_REC="$DL/a4-full5-1920/records/ottawa-nightscape-79596033.json"

# ---------------------------------------------------------------- the House of Commons chamber, from the bar
# The empty chamber looking up the aisle to the Speaker's chair: the clerks' table, the benches on both sides, the
# gallery above the chair. A photograph of 2008 of a room whose fabric is as it was in 1979. --balance 0.2: the room
# is oak and green by nature. Later than 1979 and left in, each under 30 px at 1280: two broadcast cameras on the
# stone door heads beside the chair, one under each side gallery at the edges of the frame, and two castor chairs
# behind the table. (The House has been televised since October 1977, so cameras belong; these are later models.)
# The wide plate is rows 140 to 1220: the chandeliers and the west window are above the cut.
if want place-commons; then
  grade "$CHAMBER" "$WORK/chamber.png" --balance 0.2
  $IMPORT "$WORK/chamber.png" --id place-commons --quality $Q --crop 0,140,1920,1080 --focal 0.5,0.45 \
    --tall-crop 390,0,1139,1424 --tall-focal 0.5,0.45 \
    --hour day --credit "$CHAMBER_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$CHAMBER_REC") Cut to 1920x1080 px of that copy (from 0,140); the phone crop is 1139x1424 px (from 390,0); $SLIDE --balance 0.2$SLIDE_END. Later than 1979 and left in, each under 30 px at 1280: broadcast cameras on the door heads beside the chair and under the side galleries, and two castor chairs behind the table."
fi

# ---------------------------------------------------------------- the benches to the Speaker's left (the opposition's)
# The right-hand benches of a wider photograph of the whole chamber, taken from the bar in 2012: desks, green
# chairs, the curtains behind. Only this corner of that frame is used: scaffolding stood in its galleries, lamps and
# cameras hang higher up, and a monitor stands in its foreground. 1578 px of the copy, so no 1920 file.
if want place-commons-opp; then
  grade "$WIDE" "$WORK/opp.png" --crop 2262,1540,1578,888 --balance 0.2
  $IMPORT "$WORK/opp.png" --id place-commons-opp --quality $Q --focal 0.55,0.42 \
    --hour day --credit "$WIDE_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$WIDE_REC") Cut to 1578x888 px of that copy (from 2262,1540): the benches to the Speaker's left and nothing else of the frame; $SLIDE --balance 0.2$SLIDE_END. Nobody is in the cut; the small white tabs on the desks are later than 1979, a few pixels each."
fi

# ---------------------------------------------------------------- the benches to the Speaker's right (the government's)
# Another photograph by the same hand on the same day, along the rows from the back bench: desks, green chairs,
# curtains under the gallery. From row 400, which leaves the television lamps on the upper wall above the cut.
# Left in, small: one camera in the shadow under the gallery and an exit lamp at the far end.
if want place-commons-gov; then
  grade "$SEATS" "$WORK/seats.png" --balance 0.2
  $IMPORT "$WORK/seats.png" --id place-commons-gov --quality $Q --crop 0,400,3840,2160 --focal 0.45,0.66 \
    --hour day --credit "$SEATS_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$SEATS_REC") Cut to the lower 3840x2160 px of that copy (from 0,400), which leaves out the television lamps on the upper wall; $SLIDE --balance 0.2$SLIDE_END. Left in, a few pixels each: a camera in the shadow under the gallery and an exit lamp at the far end."
fi

# ---------------------------------------------------------------- the Speaker's chair
# A long lens from the bar: the chair, the flag, the table with its calendar stand, the two doors behind. Cut below
# row 290, under the two broadcast cameras that sit on the door heads; the carved canopy goes with them. 1403 px of
# the copy, so no 1920 file.
if want place-commons-chair; then
  grade "$CHAIR" "$WORK/chair.png" --balance 0.2
  $IMPORT "$WORK/chair.png" --id place-commons-chair --quality $Q --crop 258,290,1403,789 --focal 0.446,0.50 \
    --hour day --credit "$CHAIR_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$CHAIR_REC") Cut to 1403x789 px of that copy (from 258,290), which leaves out the two broadcast cameras above the doors and, with them, the canopy of the chair; $SLIDE --balance 0.2$SLIDE_END. The calendar stand on the table shows the month the photograph was taken, too small to read."
fi

# ---------------------------------------------------------------- the door of the chamber (the division lobby, the caucus door)
# The carved oak doors of the Commons chamber, closed, in their stone arch, a lantern lit above and a flag each
# side. One tall photograph, two cuts: the lantern, the arch and the head of the doors; and the doors themselves
# with their iron handles between the flags. Nobody and nothing later than 1979 is in the frame.
if want event-division-lobby || want place-caucus-door; then
  grade "$DOOR" "$WORK/door.png" --balance 0.2
  D_SAID="$(scaled "$DOOR_REC")"
fi
if want event-division-lobby; then
  $IMPORT "$WORK/door.png" --id event-division-lobby --quality $Q --crop 0,0,1920,1080 --focal 0.5,0.105 \
    --credit "$DOOR_REC" --reviewed-by "$WHO" \
    --changes "$D_SAID Cut to the upper 1920x1080 px of that copy: the lantern, the arch and the head of the doors; $SLIDE --balance 0.2$SLIDE_END. Nobody and nothing later than 1979 is in the frame."
fi
if want place-caucus-door; then
  $IMPORT "$WORK/door.png" --id place-caucus-door --quality $Q --crop 0,1060,1920,1080 --focal 0.5,0.66 \
    --credit "$DOOR_REC" --reviewed-by "$WHO" \
    --changes "$D_SAID Cut to 1920x1080 px of that copy (from 0,1060): the doors and their handles between the two flags; $SLIDE --balance 0.2$SLIDE_END. Nobody and nothing later than 1979 is in the frame."
fi

# ---------------------------------------------------------------- Confederation Hall (the foyer)
# The stone fan vault of the entrance hall of the Centre Block and its one column, looking up: no floor, so no
# visitor, rope or sign. Rows 250 to 2410.
if want place-foyer; then
  grade "$VAULT" "$WORK/vault.png" --balance 0.3
  $IMPORT "$WORK/vault.png" --id place-foyer --quality $Q --crop 0,250,3840,2160 --focal 0.5,0.72 \
    --credit "$VAULT_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$VAULT_REC") Cut to 3840x2160 px of that copy (from 0,250); $SLIDE --balance 0.3$SLIDE_END. Stone only: nobody and nothing later than 1979 is in the frame."
fi

# ---------------------------------------------------------------- the Hill at night
# The Centre Block from the walk on a May night: the tower lit, the globe lamps along the front, a black sky. The
# ordinary lighting of the building, no show. --balance 0: a night frame has no grey to find. Rows 230 to 2390 for
# the header (the steps, and two people on them, are below the cut); 120 rows higher for the title. Left in, a few
# pixels each: a canopy at each side door.
if want hill-night || want title-hill-night; then
  grade "$NIGHT" "$WORK/night.png" --balance 0
  N_SAID="$(scaled "$NIGHT_REC")"
  N_LEFT="The ordinary lighting of the building; the steps and the two people on them are below the wide cut. Left in, a few pixels each: a canopy at each side door."
fi
if want hill-night; then
  $IMPORT "$WORK/night.png" --id hill-night --quality $Q --crop 0,230,3840,2160 --focal 0.494,0.72 \
    --tall-crop 746,0,2304,2880 --tall-focal 0.494,0.40 \
    --hour night --credit "$NIGHT_REC" --reviewed-by "$WHO" \
    --changes "$N_SAID Cut to 3840x2160 px of that copy (from 0,230); the phone crop is 2304x2880 px (from 746,0) and keeps the walk and the steps, with those two figures a few pixels high; $SLIDE --balance 0$SLIDE_END. $N_LEFT"
fi
if want title-hill-night; then
  $IMPORT "$WORK/night.png" --id title-hill-night --quality $Q --crop 0,110,3840,2160 --focal 0.494,0.33 \
    --hour night --credit "$NIGHT_REC" --reviewed-by "$WHO" \
    --changes "$N_SAID Cut to 3840x2160 px of that copy (from 0,110); $SLIDE --balance 0$SLIDE_END. $N_LEFT"
fi

# ---------------------------------------------------------------- the Hill at dusk (share-alike)
# The Library and the Peace Tower from across the river in the blue hour, the windows lit. Cut at column 3430: a
# lit office block of later years stands at the right edge of the photograph. --balance 0 keeps the blue.
if want hill-dusk || want title-hill-dusk; then
  grade "$DUSK" "$WORK/dusk.png" --crop 0,80,3430,1929 --balance 0
  K_SAID="$(scaled "$DUSK_REC") Cut to 3430x1929 px of that copy (from 0,80), which leaves out a lit office block of later years at the right edge; $SLIDE --balance 0$SLIDE_END. Nobody and nothing later than 1979 is in the frame."
fi
if want hill-dusk; then
  $IMPORT "$WORK/dusk.png" --id hill-dusk --quality $Q --focal 0.64,0.52 \
    --hour dusk --credit "$DUSK_REC" --changes "$K_SAID" --reviewed-by "$WHO"
fi
if want title-hill-dusk; then       # a little closer: the far-left turret is outside the cut
  $IMPORT "$WORK/dusk.png" --id title-hill-dusk --quality $Q --crop 430,0,3000,1688 --focal 0.64,0.36 \
    --hour dusk --credit "$DUSK_REC" --changes "$K_SAID" --reviewed-by "$WHO"
fi

# ---------------------------------------------------------------- the Hill in autumn
# The Peace Tower in a November fog, through red oak and yellow maple leaves. Nothing but the tower, a roof and the
# trees is in the frame. --balance 0 keeps the sky. The header is rows 100 to 1180; the title sits 40 rows higher.
if want hill-autumn || want title-hill-autumn; then
  grade "$FOG" "$WORK/autumn.png" --balance 0
  A_SAID="$(scaled "$FOG_REC")"
  A_END="$SLIDE --balance 0$SLIDE_END. Nobody and nothing later than 1979 is in the frame."
fi
if want hill-autumn; then
  $IMPORT "$WORK/autumn.png" --id hill-autumn --quality $Q --crop 0,100,1920,1080 --focal 0.38,0.50 \
    --tall-crop 150,0,1170,1462 --tall-focal 0.5,0.46 \
    --season autumn --hour day --credit "$FOG_REC" --reviewed-by "$WHO" \
    --changes "$A_SAID Cut to 1920x1080 px of that copy (from 0,100); the phone crop is 1170x1462 px (from 150,0); $A_END"
fi
if want title-hill-autumn; then
  $IMPORT "$WORK/autumn.png" --id title-hill-autumn --quality $Q --crop 0,60,1920,1080 --focal 0.38,0.45 \
    --season autumn --hour day --credit "$FOG_REC" --reviewed-by "$WHO" \
    --changes "$A_SAID Cut to 1920x1080 px of that copy (from 0,60); $A_END"
fi

# ---------------------------------------------------------------- the Hill in snow
# The Library and the Peace Tower on their cliff above the frozen river at a March dusk: snow on the roofs and the
# rock, the stone lit, a rose sky. Only the right two thirds of the photograph is used: a hotel with a lit sign of
# later years stands at its left. 1280 px of the copy, so no 1920 file. --balance 0 keeps the sky. The plan asked
# for daylight; no daylight frame of the Hill in snow passed (see the progress note), and this one convinces.
if want hill-winter || want title-hill-winter; then
  grade "$SNOW" "$WORK/snow.png" --crop 640,0,1280,1280 --balance 0
  W_SAID="$(scaled "$SNOW_REC")"
  W_END="which leaves out a hotel with a lit sign of later years at the left of the photograph; $SLIDE --balance 0$SLIDE_END. Nobody and nothing later than 1979 can be made out in the frame."
fi
if want hill-winter; then
  $IMPORT "$WORK/snow.png" --id hill-winter --quality $Q --crop 0,141,1280,720 --focal 0.68,0.53 \
    --tall-crop 256,0,1024,1280 --tall-focal 0.59,0.50 \
    --season winter --hour dusk --credit "$SNOW_REC" --reviewed-by "$WHO" \
    --changes "$W_SAID Cut to 1280x720 px of that copy (from 640,141), and to 1024x1280 px (from 896,0) for the phone crop, $W_END"
fi
if want title-hill-winter; then
  $IMPORT "$WORK/snow.png" --id title-hill-winter --quality $Q --crop 0,110,1280,720 --focal 0.68,0.50 \
    --season winter --hour dusk --credit "$SNOW_REC" --reviewed-by "$WHO" \
    --changes "$W_SAID Cut to 1280x720 px of that copy (from 640,110), $W_END"
fi

# ---------------------------------------------------------------- Rideau Hall, the entrance front (the board banner)
# The pediment with the royal arms, the flag above it, the upper floors and the wings. Cut at row 1100: the
# fountain in the forecourt (taken to be later than 1979; not checked against a source) and the summer visitors
# around it are below the cut.
if want inst-rideau-hall; then
  grade "$FRONT" "$WORK/front.png" --crop 0,20,1920,1080 --balance 0
  $IMPORT "$WORK/front.png" --id inst-rideau-hall --quality $Q --focal 0.47,0.64 \
    --credit "$FRONT_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$FRONT_REC") Cut to the upper 1920x1080 px of that copy (from 0,20), which leaves out the forecourt fountain and the visitors around it; $SLIDE --balance 0$SLIDE_END. Nobody is in the cut."
fi

# ---------------------------------------------------------------- Rideau Hall from the drive (the oath's first frame)
# The same front from farther off on a summer afternoon, between the trees of the drive, under a high sky. Cut at
# row 1760 for the same reason: the fountain, a group of walkers, a parked vehicle and two flags of later years.
if want oath-rideau-hall; then
  grade "$DRIVE" "$WORK/drive.png" --crop 355,0,3129,1760 --balance 0
  $IMPORT "$WORK/drive.png" --id oath-rideau-hall --quality $Q --focal 0.52,0.76 \
    --credit "$DRIVE_REC" --reviewed-by "$WHO" \
    --changes "$(scaled "$DRIVE_REC") Cut to 3129x1760 px of that copy (from 355,0), which leaves out the forecourt fountain, the people on the drive and a parked vehicle; $SLIDE --balance 0$SLIDE_END. Nobody is in the cut."
fi

echo "now run: node tools/credits/build.mjs  and  node tools/art/import.mjs check"
