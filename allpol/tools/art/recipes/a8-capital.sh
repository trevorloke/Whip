#!/bin/bash
# The capital: institutions and streets (batch A8). Langevin Block, Wellington Street, Sparks Street, the Bank of
# Canada, the Supreme Court, the Government Conference Centre, the Library of Parliament, a provincial chamber, the
# government's aircraft for Uplands, and the newsstand. This is the whole recipe: which photograph, which part of
# it, which grade, which slot.
#
#   tools/art/recipes/a8-capital.sh DOWNLOADS WORK [slot id ...]
#
# DOWNLOADS  where the photographs were put, one new directory a run, outside the repository
# WORK       a scratch directory for the graded PNGs, outside the repository
# With no slot id, every slot of the batch is made.
#
# The photographs are fetched first, through the shared lock, as Wikimedia's own scaled copies (it refuses
# originals to a shared address): --max-mb 0 --width 1920, or 3840 where the original is at least that wide.
#
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a8-full-1920 --max-mb 0 --width 1920
#       File:Bank of Canada.jpg                                                      Colin Rose, CC BY 2.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a8-full-3840 --max-mb 0 --width 3840
#       File:Saskatchewan-Legislature-Chamber.jpg                                    Makaristos, public domain
#       File:Langevin Block (15730799338).jpg                                        Tony Webster, CC BY 2.0
#       File:Supreme court of Canada in summer.jpg                                   Dig deeper, CC BY 4.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a8-full-3840b --max-mb 0 --width 3840
#       File:Main Block 0756.jpg                                                     Chris Light, CC BY-SA 4.0
#       File:Ottawa 0757.jpg                                                         Chris Light, CC BY-SA 4.0
#       File:The Government Conference Centre (36541584336).jpg                      Michel Rathwell, CC BY 2.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a8-full-3840c --max-mb 0 --width 3840
#       File:Canadian Imperial Bank of Commerce Building - Ottawa (14766251972).jpg  Tony Webster, CC BY 2.0
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a8-full-1280 --max-mb 0 --width 1280
#       File:CFB Trenton Air Show 1970 - Boeing CC-137.jpg                           Rudolf Donninger, CC0
#
# The newsstand is from the United States National Archives, not Wikimedia: DOWNLOADS/a8-nara/412-DA-13756.tif is
# the TIFF offered on https://catalog.archives.gov/id/556208 (5462x8011).
#
# Every crop below is in pixels of the fetched copy. What each crop leaves out, and what it could not, is in the
# record under "changes" and so in the credits. --quality 60, as in A2: the importer brings every file under its cap.
#
# Two share-alike sources, both slides of 1983 by one photographer: Wellington Street, because no other open
# photograph of the street has the traffic of the period, and the Library, because its roof was green copper until it
# was renewed in 2006 and every photograph under a plainer licence shows the new brown one. Our files of those two
# are offered under CC BY-SA 4.0.
set -euo pipefail
DL=${1:?give the downloads directory}; WORK=${2:?give a scratch directory}; shift 2
ONLY=("$@")
HERE=$(cd "$(dirname "$0")/../../.." && pwd)        # allpol/
TREAT="python3 -I $HERE/tools/art/treat.py"
IMPORT="node $HERE/tools/art/import.mjs"
WHO="Art builder, batch A8"
Q=60
mkdir -p "$WORK"
want() { [ ${#ONLY[@]} -eq 0 ] && return 0; local s; for s in "${ONLY[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
grade() { local dst="$2"; [ -f "$dst" ] && { echo "kept $dst"; return 0; }; $TREAT grade "$@"; }   # a graded PNG already in WORK is kept: empty WORK to grade again
scaled() { python3 -I -c "import json,sys; print(json.load(open(sys.argv[1]))['changes'])" "$1"; }
SLIDE="graded as a colour slide of the period (tools/art/treat.py grade"
SLIDE_END=": levels, halation, the stock's curves, a slight fall-off of light)"

# put SLOT PHOTO(without extension, under DOWNLOADS) CROP GRADE_OPTIONS FOCAL SAID [import options]
put() {
  local id="$1" photo="$2" crop="$3" opts="$4" focal="$5" said="$6"; shift 6
  want "$id" || return 0
  local rec; rec="$(dirname "$DL/$photo")/records/$(basename "$photo").json"
  local x y w h; IFS=, read -r x y w h <<<"$crop"
  # shellcheck disable=SC2086
  grade "$DL/$photo.jpg" "$WORK/$id.png" --crop "$crop" $opts
  $IMPORT "$WORK/$id.png" --id "$id" --quality $Q --focal "$focal" --hour day --credit "$rec" --reviewed-by "$WHO" \
    --changes "$(scaled "$rec") Cut to ${w}x${h} px of that copy (from $x,$y); $SLIDE $opts$SLIDE_END. $said" "$@"
}

# The Langevin Block (the Prime Minister's office) from the street, 2014. Cut above the row of small flags and the
# street banners at the foot of the photograph.
put place-langevin a8-full-3840/langevin-block-15730799338 0,0,3520,1980 "--balance 0.6 --halation 0.35" 0.42,0.47 \
  "The cut leaves out the flags and banners along the street. Nobody and nothing later than 1979 is in the frame but a few small floodlights on the ledges."

# Wellington Street at the East Block, 1983: city buses, a coach, cyclists, the West Block's tower beyond. A slide of
# the time. --balance 0 keeps the sky.
put place-wellington a8-full-3840b/main-block-0756 0,400,3840,2160 "--balance 0 --halation 0.35" 0.5,0.95 \
  "A slide of 1983: the buses, bicycles and clothes are those of the time. The people crossing are strangers, and no face can be made out."

# Sparks Street in daylight: the front of the old Canadian Bank of Commerce, number 119, built in 1922. Every
# street-level photograph of the mall found shows shops, signs or furniture of recent years; this looks above them.
put place-sparks-street a8-full-3840c/canadian-imperial-bank-of-commerce-building-ottawa-14766251972 0,317,3840,2160 "--balance 0.2" 0.5,0.74 \
  "The street and its shops are below the frame. The lettering is the building's own, cut in the stone in 1922."

# The Bank of Canada, the stone front of 1937: the arms, the piers, the bronze and marble between the windows. Cut
# above the banner on the lamp post, the parking sign and the two people at the foot, and inside the glass towers.
put inst-bank a8-full-1920/bank-of-canada 217,130,1502,845 "--balance 0.3" 0.5,0.40 \
  "The cut leaves out a street banner, a parking sign and passers-by at the foot, and all but a sliver of the glass towers at each side. Nobody and nothing later than 1979 is in the frame."

# The Supreme Court from the lawn. Left in: a small notice board on the steps.
put inst-court a8-full-3840/supreme-court-of-canada-in-summer 0,40,3840,2160 "--balance 0.2" 0.5,0.66 \
  "Left in, a few pixels: a notice board on the steps. Nobody is in the frame."

# The Government Conference Centre, once Union Station, from across Rideau Street. The hotel to its left (1983), the
# glass kiosk to its right, the road and the passers-by are outside the cut.
put inst-conference-centre a8-full-3840b/the-government-conference-centre-36541584336 460,190,2800,1575 "--balance 0.3" 0.45,0.62 \
  "The cut leaves out the hotel of 1983 at the left, a glass kiosk at the right, the road and the passers-by. Left in, small: signs by the doors."

# The Library of Parliament in 1983, under its old green copper roof. The parked cars are below the cut.
put inst-library a8-full-3840b/ottawa-0757 0,0,3840,2160 "--balance 0 --halation 0.3" 0.38,0.60 \
  "A slide of 1983: the copper is the green of the years before the roof was renewed in 2006. The cars parked below are outside the cut."

# A provincial chamber, empty: the Speaker's chair of the Legislative Assembly of Saskatchewan. The table with its
# cloth and the waste basket are below the cut.
put room-legislature a8-full-3840/saskatchewan-legislature-chamber 72,0,3698,2080 "--balance 0.2" 0.5,0.66 \
  "The cut leaves out the clerks' table and a waste basket. Left in, small: desk microphones and the backs of two chairs later than 1979."

# Uplands, and the world: a Canadian Armed Forces Boeing 707 of Air Transport Command on a taxiway, 1970, the type that
# flew ministers abroad. The photograph was taken at Trenton, not Uplands: no open photograph of Uplands in the period
# was found, and nothing in this frame names or shows an airport building. The slide has turned blue with age, hence
# --balance 0.6. The original is 1531 px wide, so no 1920 file.
put inst-uplands a8-full-1280/cfb-trenton-air-show-1970-boeing-cc-137 0,30,1280,720 "--balance 0.6 --halation 0.3" 0.45,0.50 \
  "Taken at Trenton, Ontario: the aircraft, a taxiway and a field, with no airport building in the frame. The flecks are on the slide."

# The newsstand: folded newspapers and string-tied bundles on the pavement beside a kiosk, July 1973. The operator
# and his street are outside the cut. 1832 px, so no 1920 file. The archive's own title for the whole picture names
# the man by his colour; the credit describes the place instead and gives the archive's number.
if want newsstand-kiosk; then
  cat > "$WORK/newsstand-credit.json" <<'J'
{
  "title": "DOCUMERICA 412-DA-13756: a newsstand at 22nd and South State Street, Chicago",
  "author": "John H. White, for the United States Environmental Protection Agency",
  "source": "https://catalog.archives.gov/id/556208",
  "licence": "public domain",
  "licence_name": "Public domain (United States National Archives, use unrestricted)",
  "licence_url": null,
  "date": "1973-07",
  "how": "archival"
}
J
  grade "$DL/a8-nara/412-DA-13756.tif" "$WORK/newsstand-kiosk.png" --crop 1848,4640,1832,1030 --balance 0.3 --halation 0.25
  $IMPORT "$WORK/newsstand-kiosk.png" --id newsstand-kiosk --quality $Q --focal 0.45,0.55 --hour day --credit "$WORK/newsstand-credit.json" --reviewed-by "$WHO" \
    --changes "Cut to 1832x1030 px of the archive's 5462x8011 scan (from 1848,4640): the stacked papers only; the man at the stand and the street are outside the cut; $SLIDE --balance 0.3 --halation 0.25$SLIDE_END. No headline can be read."
fi
