# people-1979.json: sources and confidence

Built December 2026 from Wikipedia wikitext (English, plus French for cross-checks). The raw pages are cached under the session scratchpad (`allpol/src/`). The build script is `allpol/bin/build.py` there. Every record has a `sources` list (or `dateSources` for people) that names the page titles, plus a `confidence` field:

| Value | Meaning |
|---|---|
| verified | Two pages agree. For example, the 31st Parliament member list and the MP's own article; en and fr Wikipedia for a date; or en and fr ministry pages. |
| single-source | Only one page states it. |
| single-source (conflict) | The sources disagree. The value shown is the en.wikipedia infobox value. The conflict is listed in `discrepancies`. |
| unverified | Not found, or inferred. Treat it as generated. |

Caveat: en and fr Wikipedia are not fully independent (both often draw on the Library of Parliament's ParlInfo). lop.parl.ca refuses scripted access, so it was not consulted directly.

## Sections and their sources

| Section | Coverage | Main sources | Confidence |
|---|---|---|---|
| `mps` (282 elected 22 May 1979) | 282/282: PC 136, LIB 114, NDP 26, SC 6 | en: *31st Canadian Parliament* (member tables); each MP's article; party check against `data/ridings-1979.json` (281/281 riding-party matches plus Burin) | 277 verified (the MP's article names the riding and covers 1979), 5 single-source (McCain, Corbin, Geoffrey Scott, Paul Dick, William C. Scott: the article names the riding but has no date that covers 1979) |
| `mps[].roles1979` | cabinet posts; 19 parliamentary secretaries (flagged on the list, department not given); Speaker; leaders | *21st Canadian Ministry*, *31st Canadian Parliament* | as tagged |
| `mps[].laterRoles` | 100 MPs | each article's infobox `office`/`term_start` fields from 1979 on, up to 6 per MP | single-source |
| `byElections1979` | Burin–St. George's (19 Sep 1979), Prince Albert (19 Nov 1979) | *By-elections to the 31st Canadian Parliament* | verified |
| `cabinet` (sworn in 4 June 1979) | 30 ministers (27 in the Commons, 3 senators: Flynn, Asselin, de Cotret), every portfolio with start and end dates | en *21st Canadian Ministry*; fr *21e conseil des ministres du Canada* | verified |
| `houseOfficers` | Speaker Jerome; Government House Leader Baker; Chief Government Whip Kempling; Opposition House Leader MacEachen; Opposition Whip Lefebvre; NDP House Leader Knowles | *Opposition House Leader*, *Party whip (Canada)*, *31st Canadian Parliament*, *Stanley Knowles* | mixed; see each record |
| `oppositionCritics` | only 2 (NDP: Rae for finance, Fulton for small business) | the MPs' articles | single-source |
| `partyLeaders` | Clark, Trudeau, Broadbent, Roy | *31st Canadian Parliament*, *Social Credit Party of Canada* | verified or single-source |
| `partyPresidents` | PC: Robert Coates (1977–81). LIB: Alasdair Graham (1976–80). NDP federal secretary: Robin Sears (from 1974) | the party pages' president lists; *Alasdair Graham* | single-source |
| `provinces` | all 10: premier, Opposition leader, other leaders, seat standings, total seats | the last provincial election page before June 1979 for each province, plus the leaders' articles | 6 verified, 4 single-source |
| `cities` | all 16 mayors in §9B, plus next elections | *List of mayors of …* for each city, plus the mayors' articles | 10 verified, 6 single-source |
| `people` (mortality index) | 337 real people. Birth dates: 309 full, 25 year-only, 3 missing. 255 dead (254 of them after June 1979), 80 living, 2 unknown | infobox `birth_date`/`death_date`, the "YYYY births/deaths" categories, the lead sentence; fr infobox or categories for cross-checks | birth: 160 verified, 172 single-source, 2 conflict, 3 unverified. Death: 119 verified, 135 single-source, 1 conflict |

## Corrections to DESIGN.md and ridings-1979.json

- **Burin–St. George's:** Don Jamieson (LIB) won the seat on 22 May 1979. He then resigned to lead the Newfoundland Liberals in the 18 June 1979 provincial election. Roger Simmons won the by-election on 19 Sep 1979. The ridings file's note "Roger Simmons succeeded Don Jamieson" implies Simmons won the general election, and Simmons' own article also says he was elected "in 1979". The by-election page and Jamieson's infobox both support Jamieson.
- **Prince Albert:** Diefenbaker died on 16 Aug 1979. Stan Hovdebo (NDP) gained the seat on 19 Nov 1979. The House sits at 281 from August.
- **Heward Grafftey:** confirmed as Minister of State. He held Social Programs from 4 June 1979, then Science and Technology from 9 Oct 1979. His riding is listed as "Missisquoi" (the design says Brome–Missisquoi).
- **Speaker:** James Jerome, a Liberal, was kept on as Speaker by Clark. The *31st Canadian Parliament* page wrongly lists Walter Baker as Speaker. Baker was Government House Leader.
- **Mayors:** the design's firm and fairly-sure entries are all confirmed. Winnipeg: Robert Steen died in office on 10 May 1979 and Bill Norrie succeeded him later in 1979, but who was acting mayor on 1 June is unverified. The seven missing mayors are now filled: Hamilton, Jack MacDonald; Halifax, Edmund Morris; Regina, Henry Baker (Larry Schneider from late 1979); Saskatoon, Cliff Wright; Victoria, Michael Young (William Tindall from late 1979); London, Al Gleeson; Windsor, Bert Weeks.
- **Provinces at game start:** Newfoundland is in a campaign (election 18 June 1979; result PC 33, LIB 19 of 52). PEI changed government on 23 April 1979, and MacLean was sworn in on 3 May. In Manitoba, Pawley has been interim NDP leader since 22 Jan 1979. Saskatchewan PC leader Collver resigned later in 1979.

## Not verified, or not found

- The Liberal shadow cabinet (Oct–Dec 1979) and almost all NDP critic files. No reachable source lists them.
- The federal NDP whip, the NDP federal president in 1979, and the Social Credit party president.
- Pre-dissolution standings for Newfoundland and Quebec after floor-crossings and by-elections. The 1975 and 1976 election results are given instead.
- Some premiers' swearing-in dates (Buchanan, Lyon) come from memory. Hatfield's was corrected to 11 Nov 1970 in the Dec 2026 audit (Richard Hatfield; List of premiers of New Brunswick).
- Exact municipal election dates for Halifax, Regina, Saskatoon, Victoria and Quebec City (1981 is inferred), and for Calgary (15 Oct 1980). For Ontario cities, Nov 1980 is well established, but the exact day is inferred.
- No dates at all for Al Gleeson, Henry Baker or Robin Sears.
- Conflicts to resolve by hand: Thomas Cossitt's birth (infobox says 1923, category says 1927; 1927 is likely); Peter Lougheed's birth (en says 1928, fr says 1926; 1928 is correct); John McDermid's death (en says 2024-12-06, fr says 2012).
- Year-only dates (25 births, 14 deaths) are flagged with `bornPrecision`/`diedPrecision`. The mortality rule should pick a random day within the year.
