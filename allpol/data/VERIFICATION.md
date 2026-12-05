# AllPol content: what is verified and what is still open

This file covers CONTENT's M0/M1a data in `data/`. It lists what has been confirmed and where from, and every item still tagged `?` or `fairly_sure`. The tags mean:

| Tag | Meaning |
|---|---|
| `firm` | Confirmed from a source named here or in the item's `src` |
| `fairly_sure` | Believed true, but from a single source or from memory |
| `?` | Unverified |
| `est` | A design estimate |
| `design` or `template` | A game invention |

**Sources used:**
- the SOURCE files `ridings-1979.json` and `people-1979.json`, with their `.SOURCES.md` files;
- `calendar-1979-1990.json` and `calendar.SOURCES.md`, copied from the source tree at the end of this stage;
- DESIGN.md, research-events.md and research-npcs.md;
- Wikipedia summaries cached in `tools/cache/wiki-facts.json`.

Wikipedia was fetched with a gentle rate-limited client and was heavily throttled during this stage, so several checks below fall back to memory and are tagged that way.

## Confirmed (`firm`)

- **Seats and members:** the 1979 seat totals (PC 136, Liberal 114, NDP 26, Social Credit 6, of 282) and all 282 riding winners, from `ridings-1979.json`. 1980 winners and shares are from the same file.
- **The Clark ministry** as sworn in on 4 June 1979, from `people-1979.json`. This covers Crosbie at Finance, MacDonald at External Affairs, Hnatyshyn at Energy, Baker as House Leader (F018 stays `fairly_sure` on the President of the Privy Council title) and Kempling as Chief Whip.
- **Anchor dates** (`anchors-1979.json`), all `firm`:
  - swearing-in, 4 Jun 1979;
  - Newfoundland election, 18 Jun;
  - Wagner's death, 11 Jul;
  - Diefenbaker's death, 16 Aug;
  - Burin–St. George's by-election, 19 Sep;
  - Parliament opens, 9 Oct;
  - embassy move dropped, 29 Oct;
  - Mississauga derailment, 10 Nov;
  - Prince Albert by-election, 19 Nov (won by Stan Hovdebo, NDP);
  - Trudeau's resignation announcement, 21 Nov;
  - the budget, 11 Dec;
  - defeat 139–133, 13 Dec;
  - dissolution, 14 Dec;
  - the election, 18 Feb 1980.
- **Fact pack:** 42 of 55 facts are `firm` (`factpack-1979.json`, each with `src`).
- **Real NPCs:** all 78 core NPCs (`npcs-core.json`) have identity, birth year and Wikipedia title confirmed against `people-1979.json` or the wiki cache. Their characterisation, stats, ideology and sample lines are `est`, and every sample line is marked `sampleInvented: true`.
- **Pollsters** (`pollsters.json`):
  - Gallup's Canadian affiliate (CIPO) published the 1979–80 national polls in `historicalReleases`. Source: the opinion-poll table of the 1980 federal election article, citing the contemporary Citizen and Globe and Mail.
  - CROP was founded in 1965 by Yvan Corbeil in Montréal (Wikipedia, "CROP (polling firm)"). This is a single source, so it is kept at `fairly_sure`.
  - SORECOM was active by 1980 (the referendum polling table).
  - Decima and Allan Gregg pages exist; Gregg is a Canadian pollster and political adviser (Wikipedia summary, fetched this stage).

## Still open (`?`), with what would settle it

| Item | Where | Status and what to check |
|---|---|---|
| Freedom-of-information bill "autumn 1979" | F041 | `?`. Was Bill C-15 introduced in October 1979, and when? The FOI issue goes live in week 19 on this assumption. |
| Inflation about 9% in 1979 | F101 | `?`. The 1979 CPI average was around 9%. The econ model reads `economy-1979.json` (SOURCE), not this fact. |
| IQOP: the firm's exact name | pollsters `iqop` | `?`. The 1980 election page lists "QIPO", poll of 22 Dec 1979 for The Gazette. The name "Institut québécois d'opinion publique" is unconfirmed. |
| Environics founding year (1970) | pollsters | `?`, from memory. It existed in 1979; whether it published federal vote intention then is unverified. |
| Angus Reid founding year (1979, Winnipeg) | pollsters | `?`, from memory. Its Wikipedia page redirects to Ipsos. `activeFrom: 1979-09-01` is a design guess. |
| Decima founding year (1979) | pollsters | `?`. The Wikipedia intro gives no year. Gregg as the PC pollster is `fairly_sure`. |
| Goldfarb founding year (1966) | pollsters | `?`, from memory. Goldfarb as the Liberal pollster in the Trudeau years is `fairly_sure`. |
| Pollster house effects, error, ratings | pollsters | `design`: game inventions, stated in the disclaimer shown with every poll. They are not claims about the real firms. |
| The NDP's real 1979 pollster | pollsters `ndp_internal` | `design`. Not named on purpose. |
| Provincial next-election dates | provinces.json | `fairly_sure` for all ten provinces. |
| NS, NB, AB, BC identity rows | provinces.json | `fairly_sure` (standings as of June 1979). |
| Mayors of Winnipeg, Halifax, Regina, Saskatoon, Victoria, London | cities.json | `fairly_sure`. |
| Non-PC archetype ridings | archetypes.json | These archetypes are disabled. Their BP totals (25–39 of 40) are under-spent, and their ridings are not checked for locks until M1b. |

## Single-source or memory dates (`fairly_sure`), and how play handles them

- **Trudeau returns (18 Dec 1979).** The return itself is firm (F061); the day is not confirmed in `calendar-1979-1990.json`. The anchor fires in week 29 and is narrated as "the week before Christmas", with no day named.
- **The Canadian Caper.** The six left Tehran on 27 Jan 1980 (single source: `calendar-1979-1990.json`). The news broke on about 29 Jan, from memory. The anchor `H-1980-01-29-canadian-caper` sits in week 35 and is narrated without a day. The anchor `H-1979-11-04-tehran-embassy` (F092) says nothing about the sheltered Americans until the Caper fires.
- **Afghanistan.** The Soviet intervention is firm. Its start date of 25 Dec 1979 comes from a single source (`calendar-1979-1990.json`) and is corrected from the earlier 27 Dec. F090 says "the last week of December".
- **Boat people.** The sponsorship and matching anchor `S-1979-06-11-boat-people` and F010 are `fairly_sure` on the exact date of the matching announcement; the policy itself is firm.
- **The referendum question.** Publication in December 1979 (`S-1979-12-20-referendum-question`, F080) is `fairly_sure` on the day.
- **Other `fairly_sure` facts:**
  - F013 and F014: the wording of the Petro-Canada and mortgage-credit promises;
  - F015: Hnatyshyn's role in the oil-price talks;
  - F029: the place of S.O. 43 statements before Question Period;
  - F032: the burial in Saskatoon;
  - F082: the timing of the white paper;
  - F103: gallons and miles.
- **Real NPC roles** tagged `fairly_sure`:
  - MacEachen as Opposition House Leader;
  - Rae as Finance critic;
  - Knowles as NDP House Leader;
  - Lefebvre as Chief Opposition Whip;
  - Coates as PC national president;
  - Stanfield's embassy mission;
  - Mulroney and Turner as private citizens (Iron Ore Company; Toronto law);
  - Douglas as party elder;
  - Wagner as senator;
  - premiers Bennett, Buchanan, Lougheed and Hatfield (their offices are firm; the role rows are tagged `fairly_sure` because of the date they were last checked).

## The press: real outlets, invented words (owner rule 27)

The owner's rule 27 (owner-answers-2.md, 5 Dec 2026) supersedes the "fictional papers" rule (DESIGN §12.7, ARCH D29). `data/outlets.json` now lists 62 REAL newspapers, magazines, networks, shows and wire services of the period, built by `tools/build-play.mjs` from `tools/content/media.mjs`, whose facts come from the media research (`data/media-1979.SOURCES.md`; machine twin `tools/content/media-1979.json`).

- **Facts and their confidence.** Each outlet carries `sourceId` (the research id), `conf` (verified = two sources, single-source, ?) and the research's `sourceTags`. Names, cities, languages, 1979 owners, founding years, closures (`end`), renames and successors are the research's. Dated closures and launches are also in `mediaCalendar` (calendar-event shape, `type: 'mediaEvent'`): the Montreal Star (25 Sep 1979, verified), the Ottawa Journal and the Winnipeg Tribune (27 Aug 1980, verified), L'Évangéline (27 Sep 1982, verified), and others tagged single-source.
- **Design values.** `lean` (party and strength 0–1, plus the Quebec-question stance), `reach` (0–1 by province and nationally), `slant`, `beat` and `mastheadStyle` are design readings of each outlet's period reputation, listed in `designValues`. They set tone and story choice, never a claim. Open research questions (1979 endorsements, circulation) are listed at the end of the research file.
- **Invented, always.** Every story, headline, column, editorial and broadcast line is invented. Every byline, anchor, host, columnist and cartoonist is an invented person (`npcs-fictional.json`; no real journalist is voiced, per the research's journalistPolicy). Gordon Rennick is CBC's Hill correspondent, not the anchor of The National. Mastheads are ORIGINAL period-style typography drawn by ART, never the real nameplates (`mastheadNote`). The GM bible's press section carries the real-organisation rules: no invented wrongdoing by a real outlet or its owners; closures only on documented dates.
- **Riding papers.** `ridingPapers` maps every riding to the real paper it reads (research `ridingMedia` where listed, otherwise the nearest daily by city and language; design). The quick starts: Peterborough → The Peterborough Examiner; Calgary South → Calgary Herald; South Shore → The Bridgewater Bulletin (the Chronicle-Herald as the provincial daily). The territories have no researched paper and use the generic "The {town} community paper".
- **Radio phone-in.** No verified 1979 open-line show exists in the research for the playable markets, so the phone-in is generic: the riding's local AM station's morning open-line show, with an invented host and no call letters.
- **Invented names still guarded.** `tools/real-names.mjs` remains the blocklist for the few INVENTED names: the column title "Gallery Gossip", the generic local fallbacks and the fictional pollster name.
- **Residual risks.** The leaning readings and in-game pollster clients are design (marked `clientsConf`). A lawyer's read before launch (DESIGN §17 Q24) should cover the use of real mastheads' names with invented content; the alternate-history notice and the watermark stay on every page.

## Pollster display

The owner's follow-up (FORUM-UX §7) asks for the real 1979 roster. DESIGN §12.7 and D29 say rendered poll boxes carry a fictional pollster's name.

- `pollsters.json` carries both names: `name` is the real one and `fictionalName` the fictional one.
- The ENGINE defaults to real names, and `settings.realPollsters = false` shows the fictional ones.
- This needs an owner decision and a lawyer's read before a public launch.
- "Gallup" in dialogue and prose is period voice and is allowed either way.
