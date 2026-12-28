#!/bin/bash
# The country and abroad, and the first newspaper pictures (batch A10): a plate for each region, two for trips, the
# Hill in spring, the energy cover, and the archive's halftones. This is the whole recipe: which photograph,
# which part of it, which grade, which slot.
#
#   tools/art/recipes/a10-country.sh DOWNLOADS WORK [slot id ...]
#
# DOWNLOADS  where the photographs were put, one new directory a run, outside the repository
# WORK       a scratch directory for the graded PNGs, outside the repository
# With no slot id, every slot of the batch is made.
#
# The photographs are fetched first, through the shared lock, as Wikimedia's own scaled copies (it refuses
# originals to a shared address):
#   with-commons-lock python3 -I tools/art/commons_import.py LIST DOWNLOADS/a10-full-1920 --max-mb 0 --width 1920
#       File:4 Photos from Canada from Roger Puta (27480781006).jpg                       Roger Puta / Marty Bernard, public domain
#       File:Another Roger Puta Cab Ride -- Western Canada This Time -- 13 Photos (35562015990).jpg   the same, public domain
#       File:CN Tower at Twlight (35328084621).jpg                                        the same, public domain
#       File:31 Pumpjack in oil well - oil industry in Alberta, Canada.jpg                Marek Ślusarczyk, CC BY 3.0
#       File:Flag at half mast on the Peace Tower for Jack Layton.jpg                     Shawn Dearn, CC BY 2.0
#       File:Centre Block March 2012.jpg                                                  Brent Eades, CC BY 2.0
#       File:Wharves, Three Fathom Harbour, Nova Scotia, Canada.jpg                       Tunamackeral, CC BY-SA 4.0
#   ... DOWNLOADS/a10-full-1920b --max-mb 0 --width 1920
#       File:North Van, 1974.jpg                                                          Miranda.Kopetzky, CC BY-SA 4.0
#   ... DOWNLOADS/a10-full-1920c --max-mb 0 --width 1920
#       File:Centre Block Peace Tower.jpg                                                 EgorovaSvetlana, CC BY-SA 4.0
#       File:Perth Town Hall, Ontario.jpg                                                 Dwong33, CC BY-SA 4.0
#       File:South East Bight, NL Fishing Stage.jpg                                       KKKNL1488, CC0
#   ... DOWNLOADS/a10-full-1280 --max-mb 0 --width 1280     (originals narrower than 1920 must be asked for at 1280)
#       File:Vintage Greyhound coaches in BC.jpg                                          Robert Rynerson, CC BY 2.0
#   ... DOWNLOADS/a10-full-1280b --max-mb 0 --width 1280
#       File:St-Arsène.JPG                                                                Nicogag, public domain
#       File:C-FGYN Adlair Aviation de Havilland Beaver (DHC2) 01.jpg                     CambridgeBayWeather, public domain
# Already fetched for earlier batches (their recipes give the commands):
#   a2-cand-1920    File:The Parliament of Canada (27249878088).jpg                          Michel Rathwell, CC BY 2.0
#   a4-full5-3840   File:Centre Block Parliament of Canada.jpg                               Robyn Gibbard, CC BY-SA 3.0
#   a8-full-1920    File:Bank of Canada.jpg                                                  Colin Rose, CC BY 2.0
#   a8-full-1920c   File:Air Canada Douglas DC-9, Edmonton Airport, May 1979.jpg             Barry Lewis, CC BY 2.0
#
# From the United States National Archives, use unrestricted, the TIFF (or JPG) offered on each catalogue page:
#   a10-nara/412-DA-4250.tif        https://catalog.archives.gov/id/546737
#   a10-nara2/412-DA-05459.tif      https://catalog.archives.gov/id/547946
#   a10-nara2/412-DA-12303.tif      https://catalog.archives.gov/id/554755
#   a10-nara-prev2/176247000.jpg    https://catalog.archives.gov/id/176247000
#
# Every crop below is in pixels of the fetched copy. What each crop leaves out, and what it could not, is in the
# record under "changes" and so in the credits. A halftone is baked twice, at 1200x800 and at 716x478, from the
# photograph itself, and never resized after.
set -euo pipefail
DL=${1:?give the downloads directory}; WORK=${2:?give a scratch directory}; shift 2
ONLY=("$@")
HERE=$(cd "$(dirname "$0")/../../.." && pwd)        # allpol/
TREAT="python3 -I $HERE/tools/art/treat.py"
IMPORT="node $HERE/tools/art/import.mjs"
WHO="Art builder, batch A10"
Q=60
mkdir -p "$WORK"
want() { [ ${#ONLY[@]} -eq 0 ] && return 0; local s; for s in "${ONLY[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
scaled() { python3 -I -c "import json,sys; print(json.load(open(sys.argv[1])).get('changes') or '')" "$1"; }
SLIDE="graded as a colour slide of the period (tools/art/treat.py grade"
SLIDE_END=": levels, halation, the stock's curves, a slight fall-off of light)"

# nara NAME ID TITLE AUTHOR DATE: a credit for a photograph of the United States National Archives
nara() {
  python3 -I - "$WORK/$1.json" "$2" "$3" "$4" "$5" <<'P'
import json, sys
out, nid, title, author, date = sys.argv[1:]
json.dump({'title': title, 'author': author, 'source': 'https://catalog.archives.gov/id/' + nid, 'licence': 'public domain',
           'licence_name': 'Public domain (United States National Archives, use unrestricted)', 'licence_url': None,
           'date': date, 'how': 'archival'}, open(out, 'w'), indent=2)
P
  echo "$WORK/$1.json"
}
commons() { echo "$DL/$(dirname "$1")/records/$(basename "$1").json"; }

# plate SLOT PHOTO CREDIT CROP GRADE_OPTIONS FOCAL SAID [import options]
plate() {
  local id="$1" photo="$2" rec="$3" crop="$4" opts="$5" focal="$6" said="$7"; shift 7
  want "$id" || return 0
  local x y w h; IFS=, read -r x y w h <<<"$crop"
  # shellcheck disable=SC2086
  $TREAT grade "$DL/$photo" "$WORK/$id.png" --crop "$crop" $opts
  local from; from="$(scaled "$rec")"
  $IMPORT "$WORK/$id.png" --id "$id" --quality $Q --focal "$focal" --credit "$rec" --reviewed-by "$WHO" \
    --changes "${from:+$from }Cut to ${w}x${h} px of that copy (from $x,$y); $SLIDE $opts$SLIDE_END. $said" "$@"
}

# wire SLOT PHOTO CREDIT CROP SUBJECTS SAID      (HEAL: marks to cover, as treat.py's --heal)
wire() {
  local id="$1" photo="$2" rec="$3" crop="$4" subjects="$5" said="$6"; shift 6
  want "$id" || return 0
  local x y w h; IFS=, read -r x y w h <<<"$crop"
  # shellcheck disable=SC2086
  $TREAT halftone "$DL/$photo" "$WORK/$id-1200.png" --width 1200 --height 800 --crop "$crop" ${HEAL:-}
  $TREAT halftone "$DL/$photo" "$WORK/$id-716.png" --width 716 --height 478 --crop "$crop" ${HEAL:-}
  local from; from="$(scaled "$rec")"
  $IMPORT "$WORK/$id-1200.png" "$WORK/$id-716.png" --id "$id" --exact --grey --subjects "$subjects" --credit "$rec" --reviewed-by "$WHO" \
    --changes "${from:+$from }Cut to ${w}x${h} px of that copy (from $x,$y); printed in black and white through a 45-degree halftone screen, as a newspaper cut (tools/art/treat.py halftone). $said" "$@"
}

# ================================================================ the regions
# Grain elevator, station and railcar at Wakaw, Saskatchewan: a slide by Roger Puta, given to
# the public domain.
plate region-prairie a10-full-1920/4-photos-from-canada-from-roger-puta-27480781006.jpg "$(commons a10-full-1920/4-photos-from-canada-from-roger-puta-27480781006)" \
  400,130,1520,855 "--balance 0.2" 0.763,0.65 \
  "Wakaw, Saskatchewan: the station's own name board, outside the cut, names the place. Cut above the snow on the ground, so it serves in any season; a little is left on the roof. The lettering on the elevator is real." --hour day \
  --author "Roger Puta (photograph); railfan 44 (the account that shared it)" --date "not stated; shared 2016-06-06"

# A fishing stage and two boats at South East Bight, Newfoundland, 2018 or 2019: grey boards, a pole wharf.
plate region-atlantic a10-full-1920c/south-east-bight-nl-fishing-stage.jpg "$(commons a10-full-1920c/south-east-bight-nl-fishing-stage)" \
  0,180,1920,1080 "--balance 0.4" 0.45,0.80 \
  "South East Bight, Newfoundland. Left in, small: plastic barrels and an outboard motor." --hour day

# The town hall of Perth, Ontario (1863), under a grey November sky. Cut above the street, its cars and signs, and
# left of a newer bank.
plate region-ontario-town a10-full-1920c/perth-town-hall-ontario.jpg "$(commons a10-full-1920c/perth-town-hall-ontario)" \
  24,60,1716,965 "--balance 0.4" 0.52,0.122 \
  "The town hall of Perth, Ontario. The cut leaves out the street, a parked car, street signs and a newer building." --hour day

# A pumping oil well among hay bales in Alberta, 2007. The type of unit is the one in use in 1979.
PUMP=a10-full-1920/31-pumpjack-in-oil-well-oil-industry-in-alberta-canada
plate region-alberta $PUMP.jpg "$(commons $PUMP)" 0,110,1920,1080 "--balance 0.4" 0.36,0.45 \
  "Left in, small: the maker's plate on the beam and notices on the fence, none of which can be read." --hour day

# Toronto from the rail yards at dusk, about 1979. Cut at the right before a cigarette sign.
plate region-toronto a10-full-1920/cn-tower-at-twlight-35328084621.jpg "$(commons a10-full-1920/cn-tower-at-twlight-35328084621)" \
  0,30,1568,882 "--balance 0.2" 0.58,0.93 \
  "The cut leaves out a lit cigarette sign at the right." --author "Roger Puta (photograph); Marty Bernard (who shared it)"

# A Quebec village church, its spire and its graveyard over a ploughed field, in evening light: Saint-Arsène, near
# Rivière-du-Loup. 1459 px at the source, so no 1920 file.
plate region-quebec a10-full-1280b/st-ars-ne.jpg "$(commons a10-full-1280b/st-ars-ne)" 0,100,1280,720 "--balance 0.2" 0.72,0.22 \
  "Saint-Arsène, Quebec. No car, sign or person is in the frame." --hour day

# North Vancouver across Burrard Inlet, August 1974: a freighter at the bulk terminal, the mountains behind.
plate region-bc a10-full-1920b/north-van-1974.jpg "$(commons a10-full-1920b/north-van-1974)" 0,200,1680,945 "--balance 0.2 --halation 0.3" 0.42,0.62 \
  "A slide of August 1974." --hour day

# A float plane at the dock at Cambridge Bay, in the Northwest Territories of 1979: a Beaver, a type built from 1947.
# The operator's name, which carried a later year, is made blank.
plate region-north a10-full-1280b/c-fgyn-adlair-aviation-de-havilland-beaver-dhc2-01.jpg "$(commons a10-full-1280b/c-fgyn-adlair-aviation-de-havilland-beaver-dhc2-01)" \
  15,0,1159,652 "--balance 0.2 --heal 438,268,140,38 --heal 432,286,140,48" 0.5,0.45 \
  "The operator's painted name on the side, which carried a year after 1979, was made blank. The aircraft's own registration is left." --hour day \
  --widths 1120,640 --caps 70000,24000 --webp 1120

# ================================================================ trips and the trail
# Two highway coaches at a gas stop in the mountains of British Columbia, early 1970s, the driver carrying a bag. The
# route names on the two blinds are made blank, and the slide's black edge is covered.
COACH=a10-full-1280/vintage-greyhound-coaches-in-bc
COACH_SAID="The route names on the two coaches' blinds were made blank. The bus line's emblem on the side is left. The people are strangers. The source gives no date for the slide: the coaches, pumps and clothes are of the early 1970s."
plate event-campaign-bus $COACH.jpg "$(commons $COACH)" 0,215,1280,720 "--balance 0.4 --heal 548,381,202,34 --heal 1018,378,120,28 --heal 0,0,8,1025,8,0" 0.5,0.34 \
  "$COACH_SAID" --hour day --date "not stated; shared 2020-05-18"

# The Capitol, the Mall and the Washington Monument from the air, May 1973, the haze of a hot day. The black mount is
# outside the cut; five hairs and dust spots on the slide are covered with the picture beside them.
plate trip-washington a10-nara/412-DA-4250.tif "$(nara washington 546737 'DOCUMERICA 412-DA-4250: the Capitol, looking west to the Washington Monument' 'Yoichi R. Okamoto, for the United States Environmental Protection Agency' 1973-05)" \
  60,120,2880,1620 "--balance 1 --halation 0.2 --heal 1938,342,134,98,142,0 --heal 1052,484,40,36,-48,0 --heal 1152,449,16,16,20,0 --heal 612,90,44,58,60,0 --heal 812,169,16,16,20,0" 0.46,0.42 \
  "A hair and four dust spots on the slide were covered with the picture beside them; nothing in the scene was changed." --hour day

# A DC-9 at the gate, a van that carries passenger stairs, an empty apron: Edmonton, May 1979. The terminal's name is
# above the cut, so the picture stands for leaving, not for a place.
plate trip-abroad a8-full-1920c/air-canada-douglas-dc-9-edmonton-airport-may-1979.jpg "$(commons a8-full-1920c/air-canada-douglas-dc-9-edmonton-airport-may-1979)" \
  440,575,1290,726 "--balance 0.3 --halation 0.3" 0.55,0.18 \
  "The terminal's name is above the cut. The airline's and the fuel company's own names are on the aircraft and the vehicles." --hour day

# ================================================================ the Hill in spring
# The Centre Block on an evening in March: bare trees, a lawn just turning green, no snow. Two cuts of one photograph.
SPRING=a10-full-1920/centre-block-march-2012
SPRING_SAID="Seen in small, at the right and by the lamp at the left: passers-by, none of whom can be recognised."
plate hill-spring $SPRING.jpg "$(commons $SPRING)" 0,192,1920,1080 "--balance 0" 0.55,0.66 "$SPRING_SAID" --season spring --hour day \
  --aspect 16:9 --widths 1920,1280,640 --caps 140000,70000,24000 --webp 1280 --tall-size 780x975 --tall-cap 60000 --tall-crop 630,0,864,1080 --tall-focal 0.553,0.66
plate title-hill-spring $SPRING.jpg "$(commons $SPRING)" 0,30,1920,1080 "--balance 0" 0.553,0.36 "$SPRING_SAID" --season spring --hour day \
  --aspect 16:9 --widths 1920,1280,640 --caps 140000,70000,24000 --webp 1280 --tall-size 780x975 --tall-cap 60000 --tall-crop 630,0,864,1080 --tall-focal 0.553,0.36

# The Centre Block in winter daylight: snow on the lawns, a swept walk. Two pale screens stand on the terrace; they are left, for
# nothing on the real building is painted over.
WINTER=a10-full-1920c/centre-block-peace-tower
plate hill-winter-day $WINTER.jpg "$(commons $WINTER)" 0,0,1920,1440 "--balance 0" 0.503,0.935 \
  "Snow on the lawns by daylight. Left in, small: two pale screens on the terrace and a few visitors on the steps, none of whom can be recognised." --season winter --hour day \
  --crop 0,280,1920,1080 --aspect 16:9 --widths 1920,1280,640 --caps 140000,70000,24000 --webp 1280 --tall-size 780x975 --tall-cap 60000 --tall-crop 391,0,1152,1440 --tall-focal 0.503,0.55

# ================================================================ the cover
plate cover-energy $PUMP.jpg "$(commons $PUMP)" 480,80,848,1130 "--balance 0.2 --vignette 0.4" 0.5,0.5 \
  "Left in: the maker's name on the beam." --hour day

# ================================================================ newspaper pictures
wire wire-pumpjacks $PUMP.jpg "$(commons $PUMP)" 340,150,1560,1040 petro_can,oil_pricing,oil,energy,alberta \
  "Alberta. Nothing on the fence can be read."
wire wire-housing-street a10-nara2/412-DA-05459.tif "$(nara houses 547946 'DOCUMERICA 412-DA-5459: recently built houses' 'Arthur Tress, for the United States Environmental Protection Agency' 1973-05)" \
  40,320,2400,1600 mortgage_deductibility,housing,interest_rates "New houses in the New York suburbs. The people at the door are strangers, and none can be recognised."
wire wire-bank-front a8-full-1920/bank-of-canada.jpg "$(commons a8-full-1920/bank-of-canada)" 217,75,1502,1001 inflation_rates,interest_rates,deficit,economy,budget \
  "The Bank of Canada's stone front."
wire wire-grain-train a10-full-1920/another-roger-puta-cab-ride-western-canada-this-time-13-photos-3556201.jpg "$(commons a10-full-1920/another-roger-puta-cab-ride-western-canada-this-time-13-photos-3556201)" \
  120,130,1700,1133 west_alienation,crow_rate,agriculture,west "Elevators beside the railway at Chauvin, Alberta: the companies' names are on the walls. No train is in the frame." \
  --author "Roger Puta (photograph); Marty Bernard (who shared it)" --date "not stated; shared 2017-07-12"
wire wire-wharf a10-full-1920/wharves-three-fathom-harbour-nova-scotia-canada.jpg "$(commons a10-full-1920/wharves-three-fathom-harbour-nova-scotia-canada)" \
  30,60,1830,1220 fisheries,atlantic "Three Fathom Harbour, Nova Scotia, July 1972. The specks are on the slide."
wire wire-dead-lake a10-nara2/412-DA-12303.tif "$(nara lake 554755 'DOCUMERICA 412-DA-12303: misty morning on Twitchell Lake' 'Anne LaBastille, for the United States Environmental Protection Agency' 1973-10)" \
  30,110,1800,1200 acid_rain,environment "A lake in the Adirondacks, on the southern edge of the Canadian Shield."
wire wire-airfield a10-nara-prev2/176247000.jpg "$(nara cf104 176247000 '342-C-KE-63687: Canadian Armed Forces CF-104 and ground crew' 'United States Air Force' 1971-06)" \
  568,300,7200,4800 cruise,defence "Ground crew at work beside a CF-104 Starfighter. The archive does not say where; no face can be recognised."
HEAL="--heal 548,381,202,34 --heal 1018,378,120,28" \
wire wire-campaign-bus $COACH.jpg "$(commons $COACH)" 8,140,1266,844 campaign,tour,election "$COACH_SAID" --date "not stated; shared 2020-05-18"
wire wire-hill-lawn a2-cand-1920/the-parliament-of-canada-27249878088.jpg "$(commons a2-cand-1920/the-parliament-of-canada-27249878088)" \
  100,50,1760,1173 parliament,commons,house,government,confidence,freedom_of_information,summer "The same photograph as the title page, cut to 3:2."
wire wire-hill-snow a4-full5-3840/centre-block-parliament-of-canada.jpg "$(commons a4-full5-3840/centre-block-parliament-of-canada)" \
  60,50,3738,2492 parliament,commons,house,government,confidence,freedom_of_information,winter "Left in, a few dots each: later buildings at both edges."
wire wire-half-mast a10-full-1920/flag-at-half-mast-on-the-peace-tower-for-jack-layton.jpg "$(commons a10-full-1920/flag-at-half-mast-on-the-peace-tower-for-jack-layton)" \
  270,0,1650,1100 death,obituary "The flag of the Peace Tower at half-mast; nothing in the picture shows for whom."
