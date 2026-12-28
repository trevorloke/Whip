#!/bin/bash
# The newspaper's pool of cuts and the television's pool of stills (batch A13). This is the whole recipe: which
# photograph, which part of it, which slot.
#
#   tools/art/recipes/a13-news.sh DOWNLOADS WORK [slot id ...]
#
# DOWNLOADS  where the photographs were put, outside the repository
# WORK       a scratch directory for the baked PNGs, outside the repository
# With no slot id, every slot of the batch is made.
#
# All of them are staff photographs of the U.S. News & World Report Magazine Photograph Collection at the Library of
# Congress. By the deed of gift the magazine dedicated to the public all its rights in the photographs of its staff
# (Warren K. Leffler, Thomas J. O'Halloran, Marion S. Trikosko and others); each item's record says "No known
# restrictions on publication". Black and white negatives, the Library's own scaled copy of its scan, about 3600 px on
# the long side:
#   a13-loc/<item number>.jpg     https://www.loc.gov/item/<item number>/
#       (the image service named in the item's record, .../full/pct:N/0/default.jpg; two wide negatives, 2017646297 and
#        2018654096, at .../full/full/0/default.jpg)
#
# The subjects and the alternative texts are in design/realism/assets.json, under wire-pool and tube-stills.
set -euo pipefail
DL=${1:?give the downloads directory}; WORK=${2:?give a scratch directory}; shift 2
ONLY=("$@")
HERE=$(cd "$(dirname "$0")/../../.." && pwd)        # allpol/
TREAT="python3 -I $HERE/tools/art/treat.py"
IMPORT="node $HERE/tools/art/import.mjs"
WHO="Art builder, batch A13"
mkdir -p "$WORK"
want() { [ ${#ONLY[@]} -eq 0 ] && return 0; local s; for s in "${ONLY[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
subjects() { python3 -I -c "import json,sys; print(next(','.join(m['subjects']) for p in json.load(open(sys.argv[1]))['pictures'] for m in p.get('pictures',[]) if m['id']==sys.argv[2]))" "$HERE/design/realism/assets.json" "$1"; }

# usn ITEM PHOTOGRAPHER TITLE DATE: a credit for a staff photograph of U.S. News & World Report
usn() {
  python3 -I - "$WORK/usn$1.json" "$1" "$2" "$3" "$4" <<'P'
import json, sys
out, item, who, title, date = sys.argv[1:]
json.dump({'title': title, 'author': '%s, for U.S. News & World Report (Library of Congress, Prints and Photographs Division)' % who,
           'source': 'https://www.loc.gov/item/%s/' % item, 'licence': 'public domain',
           'licence_name': 'Public domain (rights dedicated to the public by U.S. News & World Report on giving the collection; no known restrictions on publication)', 'licence_url': None,
           'date': date, 'how': 'archival', 'changes': ''}, open(out, 'w'), indent=2)
P
  echo "$WORK/usn$1.json"
}
FROM="The Library's own scaled copy of its scan, not the original file."
FULL="The Library's JPEG of its scan at full size."     # the two wide negatives, which its image service would not scale
from() { case "$1" in 2017646297|2018654096) echo "$FULL";; *) echo "$FROM";; esac; }

# cut SLOT ITEM CROP PHOTOGRAPHER TITLE DATE SAID [SUBJECTS]: a halftone in the two sizes of a newspaper column
cut() {
  want "$1" || return 0
  local x y w h rec; IFS=, read -r x y w h <<<"$3"; rec="$(usn "$2" "$4" "$5" "$6")"
  $TREAT halftone "$DL/a13-loc/$2.jpg" "$WORK/$1-1200.png" --width 1200 --height 800 --crop "$3"
  $TREAT halftone "$DL/a13-loc/$2.jpg" "$WORK/$1-716.png" --width 716 --height 478 --crop "$3"
  $IMPORT "$WORK/$1-1200.png" "$WORK/$1-716.png" --id "$1" --exact --grey --subjects "${8:-$(subjects "$1")}" --credit "$rec" --reviewed-by "$WHO" \
    --changes "$(from "$2") Cut to ${w}x${h} px of that copy (from $x,$y); printed in black and white through a 45-degree halftone screen, as a newspaper cut (tools/art/treat.py halftone). $7"
}
# still SLOT ITEM CROP PHOTOGRAPHER TITLE DATE SAID: a 640x480 frame in black and white for the television
still() {
  want "$1" || return 0
  local x y w h rec; IFS=, read -r x y w h <<<"$3"; rec="$(usn "$2" "$4" "$5" "$6")"
  $TREAT grade "$DL/a13-loc/$2.jpg" "$WORK/$1.png" --crop "$3" --width 640 --balance 0 --halation 0.35 --vignette 0
  $IMPORT "$WORK/$1.png" --id "$1" --exact --grey --quality 50 --subjects "$(subjects "$1")" --credit "$rec" --reviewed-by "$WHO" \
    --changes "$(from "$2") Cut to ${w}x${h} px of that copy (from $x,$y), scaled to 640x480; levels and a slight halation (tools/art/treat.py grade). $7"
}
L='Warren K. Leffler' O="Thomas J. O'Halloran" T='Marion S. Trikosko'

# ================================================================ the newspaper
cut wire-canal-ships 2023630589 143,146,3300,2200 "$T" 'Ships, including the Beaverburn, on the St. Lawrence Seaway passing under the Jacques Cartier bridge, Montreal, Canada' '22 August 1958' 'Montreal, August 1958.'
cut wire-imported-cars 2019636763 72,72,3420,2280 "$L" 'MD: Volkswagens Unloaded From Ship, Marine Terminal' '23 September 1969' 'A marine terminal in Maryland, September 1969.'
cut wire-nuclear-site 2019636756 540,850,2160,1440 "$L" 'Clavert Cliffs Nuclear Power Plant' '9 September 1969' 'A power station being built in Maryland, September 1969; it stands for any such site.'
cut wire-coal-pile 2026160312 144,147,3324,2216 "$O" 'Potomac Electric Power plant and coal supply, Alexandria, Virginia' '1 December 1980' 'It stands for a coal yard at any power station.'
cut wire-furnace 2021641117 96,1149,2184,1456 "$L" 'Workers inside a steel factory Pittsburgh, Pennsylvania' '6 May 1959' ''
cut wire-shut-plant 2022887112 179,144,3216,2144 "$L" 'Exterior view of the Packard Motor Co. factory with smokestacks, Detroit, Michigan' '23 January 1958' ''
cut wire-tractor 2017646297 1646,295,4764,3176 "$O" 'ILL. FARM STORY' '29 April 1971' ''
cut wire-railway 2013651421 217,72,3324,2216 "$L" 'Trains at Union Station, Washington, D.C.' '11 October 1962' ''
cut wire-parcels 2023630498 143,121,3300,2200 "$T" 'Packages on a conveyor belt at the Sears & Roebuck Chicago Mail Order Branch, Chicago, Illinois' '21 November 1958' ''
cut wire-classroom 2019636701 217,248,3216,2144 "$O" 'Prince George Comm. College Night & Day' '22-23 April 1969' ''
cut wire-inquiry-room 2025164449 214,145,3180,2120 "$L" 'New Senate Office Building, Washington, D.C. Government Operations Committee hearing room' '27 February 1959' 'It stands for a hearing room, not for a room in Ottawa.'
cut wire-cell-door 2024640652 445,1190,1896,1264 "$T" 'Prison guard standing by door leading to cells in the D.C. Jail (D.C. Central Detention Facility), Washington, D.C.' '26 July 1967' ''

# The press side of a presidential news conference: the cut ends before the lectern and the speaker.
cut wire-podium 2018654096 465,440,4536,3024 "$L" "President Nixon's Press Conf." '25 February 1974' 'Washington, February 1974: the cameras and the reporters only; the speaker is outside the cut.' announcement,resignation,appointment,cabinet,press

# ================================================================ the television
still tube-gallery 2019636791 362,97,2896,2172 "$L" 'WETA - TV' '25 November 1969' 'The control room of a public station in Washington, November 1969.'
still tube-studio 2017647533 359,123,1968,1476 "$O" 'Joint Congressional TV, Facilities on Capitol Hill' 'July 1955' ''
still tube-city-night 2016649936 148,724,1232,924 "$T" 'Skyscrapers at night [New York City]' '1967' 'New York, 1967; the lettering on the towers is outside the cut.'
still tube-street-night 2019636800 143,288,1744,1308 "$T" 'Philadelphia Police: at night' '6 December 1969' 'Philadelphia, December 1969; the police officer of the title is outside the cut.'
still tube-committee-room 2025164448 107,196,2864,2148 "$L" 'New Senate Office Building, Washington, D.C. Government and operations committee hearing room' '26 February 1959' 'It stands for a committee room, not for a room in Ottawa.'
still tube-computers 2017658328 506,126,2848,2136 "$L" 'IRS Computer Center, Martinsburg, WV' '16 February 1977' ''
still tube-steel 2021644068 719,193,2720,2040 "$O" 'Worker inside a steel factory Pittsburgh, Pennsylvania' '14 July 1959' ''
still tube-control-panel 2026167865 107,96,2864,2148 "$O" 'Man in hard hat seated at a large control panel in the Baltimore solid waste disposal plant' '7 October 1975' ''
still tube-cattle 2026166631 144,247,2752,2064 "$O" 'Cattle standing at a feeding trough on the Reynolds ranch, North Platte, Nebraska' '25 January 1975' ''
still tube-ship-canal 2023630621 358,121,2864,2148 "$T" 'The Fort Henry cargo ship carrying grain in the Welland Canal, St. Lawrence Seaway, Ontario, Canada' '25 August 1958' 'The Welland Canal, August 1958.'
still tube-airfield 2024640651 180,245,2704,2028 "$O" 'Private and commercial airplanes on the ground at National Airport, Arlington County, Virginia' '25 July 1967' ''
still tube-suburb 2024640662 288,148,2880,2160 "$O" 'Cars driving down a street lined with houses, Sterling Park, Virginia' '29 July 1967' ''
