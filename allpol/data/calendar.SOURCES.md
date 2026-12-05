# calendar-1979-1990.json: sources and confidence

Built 2026-12-05 from English and French Wikipedia (raw wikitext, 270 pages cached under
`scratchpad/allpol/src/cal/pages/`). Build scripts: `scratchpad/allpol/tools/cal*.py`, `datecheck.py`, `wikiparse.py`.
lop.parl.ca (Parlinfo) was not used: it blocks scripts.

## Format
One flat `events` list, sorted by date. Each event has `id`, `date` (ISO), optional `end`, `type`, `scope`
(federal / provincial / municipal / national / world), `title`, `confidence` and `sources` (Wikipedia page titles;
`fr:` = French Wikipedia). Elections also carry `seats` (by party code), `votePct`, `seatsTotal` and `premierAfter` or `pmAfter`.
By-elections carry `result`. Municipal events carry `city`, `mayorElected`. Events before the game start (4 June 1979) carry `preStart: true`.
`eras` repeats the design doc's sitting rules; they were not re-verified here.

## Confidence
| Level | Meaning |
|---|---|
| verified | The date is in the cited page and in at least one other cached page, near a matching keyword (province, riding, winner's surname, city). Or it was cross-checked against other data (1979/1980 federal seats against `ridings-1979.json`) |
| single-source | The date is in one cited page only |
| unverified | Not found in any fetched page: from memory, derived, or generated. The `note` field says which |

Seat counts are always single-source (the election page's infobox). `seatConfidence` says whether the infobox parties sum to the seat total. Where they do not, the remainder is stored as `OTH` with a `seatsNote`.

## Coverage (285 events)
| Type | Count | verified / single / unverified | Source pages |
|---|---|---|---|
| Federal general elections (1979, 1980, 1984, 1988) | 4 | 4 / 0 / 0 | "YYYY Canadian federal election" |
| Federal by-elections | 26 | 10 / 16 / 0 | "By-elections to the 31st–34th Canadian Parliament" (tables); single by-election pages for 1989–90 |
| Sessions (opening to prorogation/dissolution) | 8 | 0 / 8 / 0 | "31st"–"34th Canadian Parliament" infoboxes |
| Throne Speeches, prorogations, dissolutions | 13 | 0 / 12 / 1 | Same pages; 1986-10-01 Throne Speech day is from memory (the session start, 30 Sep 1986, is sourced) |
| Budgets | 12 (one a year, 1979–1990) | 3 / 9 / 0 | "YYYY Canadian federal budget" infoboxes |
| Confidence vote | 1 (13 Dec 1979, 139–133) | verified | "1979 Canadian federal budget", "31st Canadian Parliament", "Joe Clark" |
| Ministries sworn in (Clark, Trudeau, Turner, Mulroney) | 4 | 4 / 0 / 0 | "21st"–"24th Canadian Ministry" and the PMs' pages |
| Provincial general elections, all ten provinces | 33 | 18 / 15 / 0 | "YYYY <Province> general election" infoboxes |
| Territorial elections (Yukon 3, NWT 3) | 6 | 0 / 6 / 0 | Same pattern; NWT pages have no infobox (date from text, non-partisan, no seats) |
| Quebec referendum 1980 | 1 | verified | "1980 Quebec referendum" |
| Leadership conventions, reviews and announcements | 58 | 28 / 29 / 1 | Party "... leadership elections" pages plus single-convention pages and leaders' bios |
| Municipal elections, 16 §9B cities | 64 | 28 / 13 / 23 | Provincial "YYYY <Province> municipal elections" pages, city election pages, "List of mayors of <city>", "Municipal elections in Calgary", fr pages for Quebec City and Montreal |
| National and world events | 32 | 1 / 26 / 5 | One page per event (titles in the file) |
| Other federal events (constitution, trade, scandals, Bloc, GST) | 21 | 4 / 12 / 5 | One or two pages per event |
| Leaders' debates (1984, 1988) | 2 | 0 / 1 / 1 | "1988 Canadian federal election" (24–25 Oct 1988); the 1984 day is from memory |

Provincial elections by province (1979–1990): NL 4 (1979\*, 1982, 1985, 1989), PE 4 (1979\*, 1982, 1986, 1989), NS 3 (1981, 1984, 1988),
NB 2 (1982, 1987), QC 3 (1981, 1985, 1989), ON 4 (1981, 1985, 1987, 1990), MB 4 (1981, 1986, 1988, 1990), SK 2 (1982, 1986),
AB 4 (1979\*, 1982, 1986, 1989), BC 3 (1979\*, 1983, 1986). \* = before the game start, kept as background.

## Seat-total notes
- ON 1981: the infobox shows Lib 33; the page's seat bar shows Liberal/Liberal-Labour 34. Stored as LIB 33 + OTH 1 (Liberal-Labour).
- NS 1981, NS 1988: the infobox is 1 seat short of 52; stored as OTH 1. That it was Paul MacEwan is from memory (unverified).
- AB 1982: the infobox is 2 short of 79; stored as OTH 2 (two Independents, names from memory).
- Federal 1984: 281 in the infobox, OTH 1 (Independent Tony Roman, from memory).

## Conflicts found
- Montreal 1990: the English page's body says 4 Nov 1990, its infobox says 5 Nov. The French page says 4 Nov (a Sunday). 4 Nov is used.
- Ontario Liberal leadership 1982: the party's leadership page says 21 Feb, the convention page says 22 Feb (a Monday). 21 Feb is used.
- Lucien Bouchard's resignation: his infobox gives the end of his ministerial term as 21 May 1990; it is often dated 22 May. 21 May is used.
- 1983 PC Winnipeg review: the sources give "January 1983" only. 29 Jan (the vote) is from memory.
- 1981 PC review: the design notes and memory had 27 Feb; the "Joe Clark" page says 28 Feb 1981 (33.5% for a review). 28 Feb is used.
- The 1980 Liberal "convention" was cancelled when the Clark government fell; it is not stored as a convention. The design's date for Trudeau's resignation announcement (21 Nov 1979) is confirmed; his reversal (18 Dec 1979) is not.

## Not verified (36 events; each has a `note`)
- **Municipal polling days generated (23):** Vancouver 1980–1988 (the 1990 date is sourced), Victoria 1979–1990, Regina and Saskatoon 1982/85/88,
  Halifax 1980/82/85/88, St. John's 1985. The mayors come from each city's list of mayors (term years); the election years and days follow a guessed
  statutory pattern (BC: third Saturday in November; SK: fourth Wednesday in October; NS: third Saturday in October). Check these against city archives before treating them as real.
- **Federal:** Trudeau's reversal (18 Dec 1979), 1984 English debate (25 Jul; no page fetched), Sinclair Stevens's resignation day (12 May 1986; the page gives only the year),
  the 1986 Throne Speech day, FTA Royal Assent (30 Dec 1988), Bloc formed (15 Jun 1990), the eight GST senators (27 Sep 1990; the page gives no date),
  Broadbent's resignation announcement (4 Mar 1989).
- **World/national:** Canada's formal Olympic boycott announcement (22 Apr 1980; the source gives only the 20 Feb deadline), the Pope's visit (9–20 Sep 1984),
  the Atlantic Accord (11 Feb 1985; the page gives only the year), the Western Accord (28 Mar 1985), Ben Johnson stripped (27 Sep 1988).

## Gaps (not built)
- **Daily sitting calendar.** Sessions, Throne Speeches, prorogations and dissolutions are in. Day-by-day sittings and adjournments (the House Journals and the Parlinfo sitting calendar) were not reachable, so the game should keep generating sitting weeks from the era rules.
- **Opposition-day and supply-day votes** and other confidence motions after 1979 are not listed. Majority governments 1980–1990 lost none.
- **Provincial by-elections** and the sitting calendars of provincial legislatures are not included.
- **Regina, Saskatoon, Halifax, Victoria, St. John's** have no municipal results beyond the mayor's name.
- **Calgary** election days come from the "Municipal elections in Calgary" table, which gives the day and month in a separate column (marked single-source). They match the sourced Edmonton dates.
