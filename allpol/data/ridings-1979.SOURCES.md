# ridings-1979.json: sources and confidence

Rebuilt 2026-12-05 from English Wikipedia. The previous hand-built version is kept at
`scratchpad/allpol/ridings-1979.legacy.json`. Its notes are carried over as `notesLegacy` (unverified).

## Sources
| Data | Source (Wikipedia page) | Confidence |
|---|---|---|
| 282 ridings, names, province | "Results of the 1980 Canadian federal election", synopsis table (1976 Representation Order, same for 1979 and 1980) | verified |
| 1979 winner party | Each riding's article (1979 results box), checked against the 1980 synopsis's "1979" column: 282/282 agree | verified |
| 1979 candidates, votes, shares, margin | Each riding's article, or the "Template:1979 Canadian federal election/<riding>" page it includes (271 ridings); old-style tables in the article (11 ridings) | single-source per riding, but the party sums match the national totals in "1979 Canadian federal election" exactly: PC 4,111,606 / Lib 4,595,319 / NDP 2,048,988 / SC 527,604 |
| 1979 turnout, electors | Riding article boxes where given | single-source; available for **59 of 282** only |
| 1980 votes, shares, winner, margin | 1980 synopsis (votes for every party) | verified for 279: PC/Lib/NDP votes match the riding articles' 1980 boxes. Single-source for 3, which are marked as conflicts |
| 1980 winner name | Riding article 1980 box | single-source |
| setting, language, region | Legacy design estimates, plus new estimates for Nepean—Carleton and Sainte-Marie | unverified (judgment, not census) |

The `margin` band is now computed from the real 1979 margin: tossup under 5 points, lean 5–10, likely 10–20, safe 20 or more. The counts are 53 tossup, 28 lean, 60 likely and 141 safe.

## Totals check
- 1979: 136 PC, 114 Lib, 26 NDP, 6 SC. By province: QC 67 Lib, 2 PC, 6 SC; ON 57 PC, 32 Lib, 6 NDP. All match.
- 1980: 147 Lib, 103 PC, 32 NDP, 0 SC. 46 seats changed hands.
- The total valid vote from the riding sums is 11,457,217. The national page gives 11,457,008, so the riding sums are 209 votes high. The whole difference is in minor parties and independents.

## Per-province confidence
| Prov | Seats | 1979 votes | 1979 turnout | Notes |
|---|---|---|---|---|
| AB | 21 | high | 21/21 | "Results breakdown of the 1979..." page has Alberta Lib, NDP and SC figures that do not match the riding sums. The riding sums match the national totals, so the breakdown page is taken to be wrong |
| BC | 28 | high | 28/28 | matches the breakdown page exactly |
| MB | 14 | high | 1/14 | Winnipeg—St. James comes from an old-style table |
| SK | 14 | high | 0/14 | |
| ON | 95 | high | 3/95 | 7 old-style tables. Ottawa Centre's article gives a wrong valid-vote total. Hamilton Mountain may be missing a minor candidate (about 690 votes) |
| QC | 75 | high | 3/75 | Saint-Jean has a minor candidate labelled "BQ", stored as other (probably Union populaire). Frontenac's 1980 vote was deferred to 24 March 1980 |
| NB, NS, PE, NL | 32 | high | 0/32 | The breakdown page's NL PC figure does not match the riding sums. The riding sums are taken to be right |
| NT, YT | 3 | high | 3/3 | |

## Corrections to the legacy file
- Names: Brome–Missisquoi is now **Missisquoi**, Cariboo is now **Cariboo—Chilcotin**, Montmorency–Orléans is now **Montmorency**, and La Prairie is now **Laprairie**. Two legacy ridings did not exist and are replaced by real ones: Nicolet–Yamaska by **Sainte-Marie** (Montreal), and Frontenac–Lennox and Addington by **Nepean—Carleton** (Walter Baker, PC). All names now use Wikipedia's em-dash spelling. The old name is kept in `nameLegacy`.
- 1979 winners the legacy file had wrong (legacy → real):
  - Etobicoke—Lakeshore: PC → Lib
  - Hamilton Mountain: Lib → PC
  - Kitchener: Lib → PC
  - Ottawa Centre: PC → Lib
  - Ottawa West: Lib → PC
  - Parkdale—High Park: PC → Lib
  - Kamouraska—Rivière-du-Loup: SC → Lib
  - Rimouski: Lib → SC
  - Roberval: Lib → SC
  - Témiscamingue: SC → Lib
- DESIGN.md §3.3 says "Brome–Missisquoi". The riding is "Missisquoi" (Heward Grafftey, PC, won by 4.8 points).

## Gaps and things not verified
- Turnout is missing for 223 ridings. Neither Wikipedia nor elections.ca (whose results pages start in the 1990s) gives it. The Chief Electoral Officer's 1979 report would have it, but lop.parl.ca was skipped (it returns 403).
- The vote figures were not checked against Elections Canada or Library of Parliament primary records. Wikipedia is the only source, but the national-sum check is strong.
- By-elections during the 31st Parliament are not included (for example Prince Albert after Diefenbaker died in August 1979).
- Setting and language are still design estimates.
