#!/bin/bash
# Real rooms and real moments from the open archives (batch A21). This is the whole recipe: which photograph, which part
# of it, which grade, which slot.
#
#   tools/art/recipes/a21-archives.sh DOWNLOADS WORK [slot id ...]
#
# DOWNLOADS  where the photographs were put, one new directory a run, outside the repository
# WORK       a scratch directory for the graded PNGs, outside the repository
# With no slot id, every slot of the batch is made.
#
# From the Library of Congress, the Carol M. Highsmith Archive (film transparencies of the 1980s). The Library's page
# about the collection says that she dedicated the rights to the American people for copyright free access; each item's
# record says "No known restrictions on publication". Each is the Library's own scaled copy, about 3600 px wide:
#   a21-loc/<item number>.jpg     https://www.loc.gov/item/<item number>/
#       (the image service named in the item's record, .../full/pct:N/0/default.jpg)
#
# From the Library of Congress, the U.S. News & World Report Magazine Photograph Collection. By the deed of gift the
# magazine dedicated to the public all its rights in the photographs of its staff (Warren K. Leffler, Thomas J.
# O'Halloran, Marion S. Trikosko, John T. Bledsoe, Chick Harrity); each item's record says "No known restrictions on
# publication". Black and white negatives, the Library's own scaled copy of its scan, about 3600 px wide:
#   a21-usn/<item number>.jpg     https://www.loc.gov/item/<item number>/
#
# From the Dutch National Archives (Nationaal Archief, The Hague), the press photographs of Anefo and the collection of
# Willem van de Poll. The rights line of each item's own page says "Nationaal Archief, CC0"; the original scan:
#   a21-na/<first eight letters of the item's number>.jpg     http://hdl.handle.net/10648/<item number>
#
# From Wikimedia Commons, by tools/art/commons_import.py, with the record it keeps beside each photograph:
#   a21-f1/, a21-f2/, a21-f3/
set -euo pipefail
DL=${1:?give the downloads directory}; WORK=${2:?give a scratch directory}; shift 2
ONLY=("$@")
HERE=$(cd "$(dirname "$0")/../../.." && pwd)        # allpol/
TREAT="python3 -I $HERE/tools/art/treat.py"
IMPORT="node $HERE/tools/art/import.mjs"
WHO="Art builder, batch A21"
Q=60
mkdir -p "$WORK"
want() { [ ${#ONLY[@]} -eq 0 ] && return 0; local s; for s in "${ONLY[@]}"; do [ "$s" = "$1" ] && return 0; done; return 1; }
scaled() { python3 -I -c "import json,sys; print(json.load(open(sys.argv[1])).get('changes') or '')" "$1"; }
SLIDE="graded as a colour slide of the period (tools/art/treat.py grade"
SLIDE_END=": levels, halation, the stock's curves, a slight fall-off of light)"

# loc ITEM TITLE DATE: a credit for a photograph of the Carol M. Highsmith Archive
loc() {
  python3 -I - "$WORK/loc$1.json" "$1" "$2" "$3" <<'P'
import json, sys
out, item, title, date = sys.argv[1:]
json.dump({'title': title, 'author': 'Carol M. Highsmith (Carol M. Highsmith Archive, Library of Congress, Prints and Photographs Division)',
           'source': 'https://www.loc.gov/item/%s/' % item, 'licence': 'public domain',
           'licence_name': 'Public domain (rights dedicated to the public by the photographer; no known restrictions on publication)', 'licence_url': None,
           'date': date, 'how': 'archival', 'changes': "The Library's own scaled copy, not the original file."}, open(out, 'w'), indent=2)
P
  echo "$WORK/loc$1.json"
}
# usn ITEM PHOTOGRAPHER TITLE DATE: a credit for a staff photograph of U.S. News & World Report
usn() {
  python3 -I - "$WORK/usn$1.json" "$1" "$2" "$3" "$4" <<'P'
import json, sys
out, item, who, title, date = sys.argv[1:]
json.dump({'title': title, 'author': '%s, for U.S. News & World Report (Library of Congress, Prints and Photographs Division)' % who,
           'source': 'https://www.loc.gov/item/%s/' % item, 'licence': 'public domain',
           'licence_name': 'Public domain (rights dedicated to the public by U.S. News & World Report on giving the collection; no known restrictions on publication)', 'licence_url': None,
           'date': date, 'how': 'archival', 'changes': "The Library's own scaled copy of its scan, not the original file."}, open(out, 'w'), indent=2)
P
  echo "$WORK/usn$1.json"
}
# anefo ITEM PHOTOGRAPHER TITLE DATE: a credit for a photograph of the Dutch National Archives
anefo() {
  python3 -I - "$WORK/na${1:0:8}.json" "$1" "$2" "$3" "$4" <<'P'
import json, sys
out, item, who, title, date = sys.argv[1:]
json.dump({'title': title, 'author': '%s (Nationaal Archief, The Hague)' % who, 'source': 'http://hdl.handle.net/10648/%s' % item, 'licence': 'CC0',
           'licence_name': 'CC0 1.0', 'licence_url': 'https://creativecommons.org/publicdomain/zero/1.0/', 'date': None if date == '-' else date,
           'how': 'archival', 'changes': ''}, open(out, 'w'), indent=2)
P
  echo "$WORK/na${1:0:8}.json"
}
# commons PHOTO: the credit tools/art/commons_import.py kept beside the photograph
commons() {
  python3 -I -c "import json,re,sys; r=json.load(open(sys.argv[1])); r['date']=re.sub(r'\s*date QS:.*$','',r.get('date') or '') or None; json.dump(r,open(sys.argv[2],'w'),indent=2)" \
    "$DL/$(dirname "$1")/records/$(basename "$1").json" "$WORK/$(basename "$1").json"
  echo "$WORK/$(basename "$1").json"
}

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
  # shellcheck disable=SC2086
  $TREAT halftone "$DL/$photo" "$WORK/$id-716.png" --width 716 --height 478 --crop "$crop" ${HEAL:-}
  local from; from="$(scaled "$rec")"
  $IMPORT "$WORK/$id-1200.png" "$WORK/$id-716.png" --id "$id" --exact --grey --subjects "$subjects" --credit "$rec" --reviewed-by "$WHO" \
    --changes "${from:+$from }Cut to ${w}x${h} px of that copy (from $x,$y); printed in black and white through a 45-degree halftone screen, as a newspaper cut (tools/art/treat.py halftone). $said" "$@"
}

# ================================================================ the rooms
# A company boardroom of the 1980s: a long marble table, tub chairs, a panelled wall. No name, no person.
plate room-boardroom a21-loc/2011635995.jpg "$(loc 2011635995 'Office building conference room' 'between 1980 and 1990')" \
  0,420,3583,2015 "--balance 0.3 --halation 0.3" 0.55,0.42 "The building is not named at the source."

# The dining room of a large hotel in Washington: dark panelling, shaded lamps, a table laid for lunch.
plate room-lobby-lunch a21-loc/2011631427.jpg "$(loc 2011631427 'Historic view of the Willard Room Restaurant located in the Willard Hotel, Washington, D.C.' 'between 1980 and 2006; the record says the 1980s')" \
  0,330,3579,2013 "--balance 0.1 --halation 0.4" 0.33,0.50 "The Willard Hotel in Washington, D.C. It stands for a good restaurant, not for a place in Ottawa."

# A black leather booth and a table set for lunch behind a low partition. The restaurant is not named.
plate place-backroom-booth a21-loc/2011635903.jpg "$(loc 2011635903 'Restaurant table setting' 'between 1980 and 1990')" \
  0,560,3573,2010 "--balance 0.3 --halation 0.3" 0.45,0.45 "The restaurant is not named at the source."

# A small panelled bar: round tables, a lattice screen, a dish of nuts. The bar is not named.
plate inst-press-club a21-loc/2011635616.jpg "$(loc 2011635616 'Upscale bar' 'between 1980 and 1990')" \
  0,700,3619,2036 "--balance 0.1 --halation 0.4" 0.70,0.42 "The bar is not named at the source."

# A panelled study by daylight: leaded windows, a big desk, a lamp, a fireplace.
plate room-senate-office a21-loc/2011631323.jpg "$(loc 2011631323 'Study in the residence of the Ambassador of Italy, Washington, D.C.' 'between 1980 and 2006')" \
  0,560,3641,2048 "--balance 0.2 --halation 0.3" 0.38,0.42 "The study of an ambassador's residence in Washington, D.C. It stands for a senator's office, not for a room on the Hill." --hour day

# The council chamber of Vancouver's city hall: a lamp of 1936, a panelled wall and the flags. The computer screens on
# the members' desks are outside the part used.
plate room-council-chamber a21-f1/vancouver-city-hall-15438767361.jpg "$(commons a21-f1/vancouver-city-hall-15438767361)" \
  262,380,1430,804 "--balance 0.2 --halation 0.4" 0.45,0.45 "The council chamber of Vancouver City Hall, British Columbia."

# Rows of folding chairs on a linoleum floor, a brick wall, a wooden desk: a union hall as a museum keeps it.
plate room-union-hall a21-f1/michigan-history-museum-july-2018-23-union-hall.jpg "$(commons a21-f1/michigan-history-museum-july-2018-23-union-hall)" \
  1920,1180,1920,1080 "--balance 0.35 --halation 0.4" 0.62,0.42 "A union hall rebuilt in the Michigan History Museum, Lansing; the wall panels and the screen are outside the part used."

# The press room at the first televised debate of 1976: long tables, typewriters, telephones, reporters from behind. The
# screens, with a politician on them, are outside the part used.
plate place-hot-room a21-usn/2005684043.jpg "$(usn 2005684043 'Marion S. Trikosko' 'Reporters in press room observe the first presidential debate on television, Philadelphia, Pennsylvania' 1976-09-23)" \
  520,1680,2690,1513 "--balance 0.3 --halation 0.2" 0.45,0.45 "A black and white photograph. A press room in Philadelphia; the screens in the room are outside the part used."

# A reporters' booth with a typewriter, a telephone on the wall and a steel cabinet, 1961. Nobody is in it.
plate room-backroom a21-usn/2026165526.jpg "$(usn 2026165526 'Warren K. Leffler' 'View of the U.S. News & World Report booth in the White House press room, showing partitioned area with desk, typewriter, camera, and telephone' 1961)" \
  30,380,3500,1969 "--balance 0.3 --halation 0.2" 0.48,0.45 "A black and white photograph. A magazine's booth in a press room in Washington, D.C.; it stands for a party's back room."

# A desk under a morning's mail: pigeonholes, racks of folders, piles of letters, 1974.
plate room-campaign-office a21-usn/2018654099.jpg "$(usn 2018654099 "Thomas J. O'Halloran" 'Congressional mail being opened' 1974-02-27)" \
  57,272,2130,1198 "--balance 0.3 --halation 0.2" 0.45,0.62 "A black and white photograph. A legislator's mail desk in Washington, D.C.; the person at the desk is outside the part used."

# The main street of a small farm town: brick fronts, an awning, a tractor at the kerb, 1968.
plate room-constituency-office a21-usn/2025170313.jpg "$(usn 2025170313 "Thomas J. O'Halloran" 'Street view in Russell, Iowa, showing cars and a tractor parked in front of store fronts' 1968)" \
  330,560,3184,1791 "--balance 0.3 --halation 0.2 --heal 573,1602,198,30 --heal 541,1693,48,30 --heal 1203,1370,122,42 --heal 2256,1388,152,62 --heal 2688,1598,162,40 --heal 2924,1513,104,26" 0.40,0.50 "The names on the shop signs, a van and a tractor are made blank. A black and white photograph. The street is in Russell, Iowa; it stands for the main street of a farm town, not for a named place in Canada."

# ================================================================ the great moments
# The control room of a small television station: three people from behind, the monitors, the studio floor through the glass.
plate event-debate-studio a21-usn/2019636791.jpg "$(usn 2019636791 'Warren K. Leffler' 'WETA - TV' 1969-11-25)" \
  40,250,3540,1991 "--balance 0.3 --halation 0.2 --heal 1256,714,177,142 --heal 1595,675,264,214,-382,0 --heal 480,724,280,186,731,0 --heal 3034,634,436,336,-605,15" 0.50,0.34 \
  "A black and white photograph. The station's sign on two monitors is made blank, and a man's face on two others is covered with the picture of the monitor beside it."

# A convention from the back of the hall: the floor and the stands full, the platform far away.
plate event-convention-hall a21-usn/2017657517.jpg "$(usn 2017657517 "Thomas J. O'Halloran" 'General views of convention hall' 1956-08)" \
  200,545,3200,1800 "--balance 0.3 --halation 0.2" 0.50,0.50 "A black and white photograph. An American party convention of 1956, cut so that no sign, portrait or flag of it is in the picture."

# ================================================================ the newspaper pictures
HEAL="--heal 1574,1257,134,84 --heal 3072,1336,143,82 --heal 3041,1280,192,34 --heal 2036,1620,250,122 --heal 2695,983,114,32 --heal 2752,586,92,78" \
wire wire-gas-queue a21-usn/2018654095.jpg "$(usn 2018654095 'Warren K. Leffler' 'Gas stations - line ups' 1974-02-26)" \
  100,140,3360,2240 "gas_tax,energy_security,energy" "The number plates, a maker's name and two small signs are made blank."

# A factory yard behind a chained gate, rails running under it.
wire wire-factory-gate a21-usn/2022887113.jpg "$(usn 2022887113 'Warren K. Leffler' 'View through a locked chain link fence and gate at the Hudson Motor Company factory, Detroit, Michigan' 1958-01-23)" \
  60,100,3360,2240 "unemployment,recession" "The place is Detroit; it stands for a closed plant, not for a named one."

wire wire-hospital a21-usn/2017645450.jpg "$(usn 2017645450 'Marion S. Trikosko' 'Washington Hospital Center' 1965)" \
  180,110,3300,2200 "medicare,health" "No patient is in the picture; two people stand far down the corridor."

# A waiting room of older people in winter coats and hats, all from behind.
wire wire-pensioners a21-usn/2017646220.jpg "$(usn 2017646220 "Thomas J. O'Halloran" 'D.C. Public Welfare Office waiting room' 1971-01-26)" \
  250,850,2250,1500 "pensions" "Cut to the backs of those who wait; no face is shown."

# Microphones held up to a dark coat. The faces are left out by the cut.
wire wire-scrum a21-usn/2022632583.jpg "$(usn 2022632583 'Marion S. Trikosko' 'Microphones at an interview after a committee hearing, Washington, D.C.' 1963-02-01)" \
  45,1360,1545,1030 "scrum,row,scandal" "Only the microphones and the dark cloth behind them are kept: no face, and nothing that says who is speaking. The title is ours: the record's names the speaker."

wire wire-polling-queue a21-usn/2016646602.jpg "$(usn 2016646602 'Marion S. Trikosko' 'Voting in Washington, D.C. (Cardozo High School)' 1964-11)" \
  100,600,2100,1400 "election_day,byelection,nomination" "The queue is seen from across the street."

# An empty committee room: a long curved table, small microphones, chairs pushed back.
wire wire-conference-table a21-usn/2025164449.jpg "$(usn 2025164449 'Warren K. Leffler' 'New Senate Office Building, Washington, D.C. Government Operations Committee hearing room' 1959-02-27)" \
  90,110,3360,2240 "constitution" "The room is empty. It stands for a committee or conference room, not for one in Canada."

wire wire-assembly-line a21-f2/installing-transmission-on-the-cadillac-assembly-line-nara-549720.jpg "$(commons a21-f2/installing-transmission-on-the-cadillac-assembly-line-nara-549720)" \
  60,40,1770,1180 "auto_industry" "The worker is seen from behind."

# The floor of the same convention hall, nearer.
wire wire-convention-floor a21-usn/2017657517.jpg "$(usn 2017657517 "Thomas J. O'Halloran" 'General views of convention hall' 1956-08)" \
  1690,1215,1695,1130 "convention,leadership" "Delegates stand among the long tables, seen from behind."

# An embassy behind its iron fence. The flag over the door is left out by the cut.
wire wire-embassy-gate a21-loc/2011635265.jpg "$(loc 2011635265 'Norwegian Embassy, Washington, D.C.' 'between 1980 and 2006')" \
  1190,1060,2400,1600 "embassy,foreign" "Cut to the fence and the side of the house, with no flag; it stands for an embassy, not for a named one."

# The chairs of the union hall once more, on their own.
wire wire-church-basement a21-f1/michigan-history-museum-july-2018-23-union-hall.jpg "$(commons a21-f1/michigan-history-museum-july-2018-23-union-hall)" \
  2144,1280,1695,1130 "boat_people,refugees,immigration" "It stands for a parish hall set out for a meeting."

# ================================================================ from the Dutch National Archives
# Votes of the European election counted in a hall in Amsterdam, 11 June 1979: some 1,500 people at tables. No face is near.
plate event-election-night a21-na/accbbdbc.jpg "$(anefo accbbdbc-d0b4-102d-bcf8-003048976d84 'Koen Suyk / Anefo' 'Overzicht tijdens het tellen in de Europahal (the count seen from above)' 1979-06-11)" \
  30,230,3600,2025 "--balance 0.3 --halation 0.2" 0.50,0.60 "A black and white photograph. It stands for a counting hall, not for a place in Canada." \
  --tall-crop 1400,0,1620,2025 --tall-focal 0.61,0.70

# A newspaper's rotary press: rollers, gears, the paper running through.
plate event-press-hall a21-na/aea69abc.jpg "$(anefo aea69abc-d0b4-102d-bcf8-003048976d84 'Willem van de Poll' 'Een krantenrotatiepers, het papier loopt over de rollen (a newspaper rotary press)' -)" \
  40,130,2560,1440 "--balance 0.3 --halation 0.2" 0.55,0.45 "A black and white photograph; the archive gives no date."

# A hall after a congress: rows of empty chairs, a few people leaving. The banner above the stage is left out by the cut.
plate event-hq-concession a21-na/aaf6aab0.jpg "$(anefo aaf6aab0-d0b4-102d-bcf8-003048976d84 'Joop van Bilsen / Anefo' 'Overzicht congreszaal, RAI, Amsterdam (the congress hall)' 1966-08-17)" \
  400,1400,4560,2565 "--balance 0.3 --halation 0.2" 0.50,0.55 "A black and white photograph. The banner of the congress held there is left out by the cut."

# A plain hall set out with chairs and small tables, morning light on the floor.
plate room-organiser a21-na/a91ecbf0.jpg "$(anefo a91ecbf0-d0b4-102d-bcf8-003048976d84 'Herbert F. Behrens / Anefo' 'Een zaal met lege stoelen en tafels, Laren (a hall with empty chairs and tables)' 1954-03-28)" \
  612,1590,1960,1102 "--balance 0.3 --halation 0.2" 0.50,0.50 "A black and white photograph. Cut to the chairs and tables; the people in the room are left out."

# Ballots sorted on the floor of the same counting hall.
wire wire-ballot-count a21-na/accbbf92.jpg "$(anefo accbbf92-d0b4-102d-bcf8-003048976d84 'Koen Suyk / Anefo' 'Overzicht tijdens het tellen in de Europahal (sorting ballots)' 1979-06-11)" \
  525,350,2960,1973 "results,recount,election" "The people bend over the papers; it stands for a count, not for one in Canada."

# Strikers before the gate of a shipyard in fog.
wire wire-picket a21-na/ac27464c.jpg "$(anefo ac27464c-d0b4-102d-bcf8-003048976d84 'Rob Mieremet / Anefo' 'Staking bij ADM, stakers voor de poort (strikers before the gate)' 1973-03-16)" \
  700,430,2700,1800 "wage_restraint,labour" "The men are far off; it stands for a strike, not for one in Canada."

# A full hall from above and behind, the platform far off.
wire wire-rally-hall a21-na/a918fcc0.jpg "$(anefo a918fcc0-d0b4-102d-bcf8-003048976d84 'G.W. van Duinen / Anefo' 'Overzicht congreszaal bij openingsrede, Den Bosch (a congress hall at the opening speech)' 1953-12-10)" \
  1052,900,2500,1667 "referendum,quebec" "Seen from above and behind."
