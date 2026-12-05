# AllPol media landscape, 1979–1984

Research for owner requirement 27 (*"use real newspapers and media like CBC"*). Machine-readable twin: `media-1979.json` (same folder). Built 2026-12-05.

**Method.** Wikipedia articles (en and fr) fetched as raw wikitext with User-Agent 'AllPolResearch/0.1 (game history research)', about 1.3 s apart; facts cross-checked between articles where possible; facts-check.md row numbers cited where AllPol already verified a fact. Raw pages kept in scratchpad/look-v2/media-dl/.

**Tags.** `[verified: A; B]` two independent sources agree (two different articles, the en and fr articles, or an article plus an AllPol facts-check row); `[single-source: A]` one source only; fine for flavour, re-check before a date drives a hard event; `[?]` unchecked recollection; must be checked before it is shown as fact; `[design value]` a game value (lean, reach, tone), not a historical claim.

## At a glance

- **The game opens in the middle of the biggest newspaper shake-up in Canadian history.** FP Publications still owns the Globe and Mail, the Winnipeg Free Press, the Ottawa Journal and the Montreal Star on 4 June 1979. The Star closes on 25 Sep 1979; Thomson buys FP in January 1980; the Ottawa Journal and Winnipeg Tribune close on the same day, 27 Aug 1980; the Kent Commission is appointed on 3 Sep 1980. These are ready-made hard events, and the player's media empire (§9C.4) can intervene in them.

- **Chains:** Southam (Citizen, Gazette, Herald, Journal, Spectator, Vancouver papers), Thomson (dozens of small dailies including the Peterborough Examiner; the Globe from 1980), Torstar (Toronto Star), the Sun group (Toronto, Edmonton, Calgary from Aug 1980), Power/Gesca (La Presse), Quebecor (Journal de Montréal), UniMédia (Le Soleil), Irving (New Brunswick), Armadale (Regina, Saskatoon), the Dennis family (Halifax).

- **Broadcast:** CBC The National (Knowlton Nash) and from 11 Jan 1982 The Journal; CBC Radio's As It Happens and Morningside (Gzowski only from Sept 1982; *This Country in the Morning* ended in 1974); Radio-Canada's Téléjournal (Bernard Derome) and from 1983 Le Point; CTV National News, W5 and Question Period; Global is a southern-Ontario regional network; CKO is the all-news radio network (1977–89); CBC begins live TV of the Commons in 1979.

- **Wires:** Canadian Press (with Broadcast News), United Press Canada (Sun-owned from 1979), Southam News.

- **Journalists:** recommendation is *real outlets, invented bylines*. No real journalist becomes a character (see the last section).

## Rules for using real outlets

- Mastheads are ORIGINAL period-style typography (owner item 27): never trace or copy a real logo or nameplate. Use the outlet's real name in a typeface family suggested by mastheadStyle, with original ornaments.
- Every article, column, editorial, cartoon and broadcast line in the game is invented fiction under DESIGN.md §12.4 (real-people rules) and the alternate-history disclaimer. Bylines are invented people unless this file says otherwise.
- A real outlet may endorse, criticise or scoop in play, but it never fabricates misconduct by a real person (§12.4 rules 2, 6, 7); the libel lint applies to outlet copy as to everything else.
- Real ownership events listed under events[] fire on their dates while history is on rails; the player's media empire (§9C.4) can buy, fold or rescue outlets and so change them after the player touches that market.
- No real cartoonist's style is imitated. Editorial cartoons are drawn in the game's own illustration style by invented cartoonists.
- This supersedes the 'fictional papers' rule and the Sparks Street Newsstand papers, and the 'Capital Journal' design echo in §9C.4 becomes the real Ottawa Journal.

**Masthead direction (owner item 28 'much more fun').** Each paper gets an original nameplate in a period-appropriate family: blackletter or engraved roman for the old broadsheets (Globe, Gazette, Citizen, Journal), Didone capitals for the big French dailies (La Presse, Le Soleil), austere serif with a motto ribbon for Le Devoir, fat condensed slabs in a coloured box for the Sun tabloids and the Journal de Montréal, and small-town Scotch romans for the Examiner, Chronicle-Herald and weeklies. Ornaments (a lift lock, a derrick, an anchor, a sun) are our own drawings. Never trace a real logo. The `mastheadStyle` field holds per-paper hints.

## Owner groups (June 1979, with the 1979–84 arc)

| Group | Controller | Holdings at game start | 1979–84 arc | Tags |
|---|---|---|---|---|
| **Southam Inc.** | Southam family | Ottawa Citizen; The Gazette (Montreal); Hamilton Spectator; Calgary Herald; Edmonton Journal; Winnipeg Tribune; Vancouver Province and Vancouver Sun (50% of Pacific Press, with FP); Windsor Star [?]; smaller dailies [?]; Southam News (Ottawa and foreign bureau service) | 1980: buys FP's half of Pacific Press and Thomson's minority stake in The Gazette ($57.25M), closes the Winnipeg Tribune on 27 Aug 1980; left with monopolies in Ottawa, Montreal (English), Vancouver, Calgary and Edmonton (morning broadsheet). Combines charges April 1981, dismissed 9 Dec 1983. 1982 combines search of the Edmonton Journal leads to Hunter v Southam (SCC 1984). | [verified: enwiki Southam Inc.; enwiki Royal Commission on Newspapers] [verified: enwiki Southam Inc.; enwiki Royal Commission on Newspapers] [single-source: enwiki Ottawa Journal (charges and dismissal date)] [single-source: enwiki Edmonton Journal (1982 search)] |
| **Thomson Newspapers (International Thomson Organisation from 1978)** | Kenneth Thomson (took over from Roy Thomson in 1976) | Peterborough Examiner (since 1967); Sudbury Star (since 1955); Cape Breton Post (since Dec 1971); St. John's Evening Telegram (since 1970); Charlottetown Guardian (since the 1950s); dozens of small-city dailies [?] | January 1980: buys FP Publications (Globe and Mail, Winnipeg Free Press, Ottawa Journal, Victoria papers, Lethbridge Herald, The Albertan, half of Pacific Press); FP brand retired in April 1980; closes the Ottawa Journal 27 Aug 1980; sells The Albertan to the Sun group (31 Jul 1980) and its Pacific Press half to Southam. | [single-source: enwiki The Peterborough Examiner] [single-source: enwiki The Sudbury Star] [single-source: enwiki Cape Breton Post] [single-source: enwiki The Telegram] [single-source: enwiki Charlottetown Guardian] [verified: enwiki Royal Commission on Newspapers; enwiki Thomson Corporation; enwiki The Globe and Mail] |
| **FP Publications Ltd. (the 'Free Press' chain)** | Winnipeg-founded chain (Sifton/Bell legacy) [?] | The Globe and Mail (since 1965); Winnipeg Free Press; Ottawa Journal (since 1959); Montreal Star (closed 25 Sep 1979); Victoria Daily Times and Daily Colonist; The Albertan (Calgary) [single-source: enwiki Royal Commission on Newspapers 'two Alberta papers']; Lethbridge Herald; 50% of Pacific Press (Vancouver Sun, Province) | Exists at game start; sold to Thomson in January 1980 and gone as a brand by April 1980. A player tycoon with enough capital could, in an off-rails world, bid for it before Thomson (an E52 acquisition card). | [verified: enwiki Royal Commission on Newspapers; enwiki The Montreal Star] [verified: enwiki Royal Commission on Newspapers; enwiki Southam Inc.] |
| **Torstar Corporation** | Beland Honderich (president 1966-88, chair and CEO from 1976) | Toronto Star; Harlequin Books [?] | Toronto Star adds a morning edition in 1981. | [single-source: enwiki Torstar] [single-source: enwiki Toronto Star] |
| **Sun Publishing (Toronto Sun Publishing Corp.; later Sun Media)** | Doug Creighton and partners [?] | Toronto Sun (founded 1 Nov 1971); Edmonton Sun (2 Apr 1978); 80% of United Press Canada (bought 1979) | Buys The Albertan 31 Jul 1980 for $1.3M and relaunches it days later as the Calgary Sun; buys the rest of the Edmonton Sun 1981; Maclean-Hunter takes 50% in 1983 ($55M); sells United Press Canada to CP in 1985. | [verified: enwiki Sun Media; enwiki Toronto Sun] [single-source: enwiki United Press International] [single-source: enwiki Sun Media] [verified: enwiki Calgary Sun; enwiki Sun Media] |
| **Power Corporation of Canada / Gesca** | Paul Desmarais | La Presse (Montreal); Le Nouvelliste (Trois-Rivieres); La Tribune (Sherbrooke); La Voix de l'Est (Granby) [?] | Stable through 1984. Its 1973 bid for Le Soleil was blocked by controversy; Le Soleil went to UniMédia instead. | [verified: frwiki La Presse (Montreal); frwiki La Tribune (Sherbrooke)] [single-source: enwiki Le Soleil (Quebec)] |
| **Quebecor** | Pierre Péladeau | Le Journal de Montréal (1964); Le Journal de Québec (1967); weeklies and printing [?] | Tabloid war with La Presse; La Presse bought Montréal-Matin (1973) as a shield against Péladeau and closed it 27 Dec 1978. | [verified: enwiki Le Journal de Montréal; enwiki Quebecor] [single-source: frwiki Montréal-Matin] |
| **UniMédia** | Jacques Francœur (founded the group in 1973) | Le Soleil (Quebec City); Le Quotidien (Chicoutimi, founded 1 Oct 1973); Dimanche-Matin (Sunday) | Buys Le Droit (Ottawa) from the Oblates in the early 1980s; Dimanche-Matin closes 17 Nov 1985; group sold to Conrad Black's Hollinger in 1987. | [single-source: frwiki Jacques Francœur] [single-source: frwiki Le Droit] [verified: enwiki Le Droit; frwiki Le Droit] [single-source: frwiki Dimanche-Matin] |
| **Irving family (New Brunswick Publishing)** | K. C. Irving family | Telegraph-Journal (Saint John); Evening Times-Globe (Saint John); Moncton Times and Moncton Transcript [?]; Daily Gleaner (Fredericton) [?]; CHSJ radio and TV [?] | Moncton Times and Transcript merge (announced 22 Oct 1982, first issue 3 Jan 1983). Irving ownership of every English daily in NB is a ready-made media-concentration storyline. | [single-source: enwiki Telegraph-Journal] [single-source: enwiki Times & Transcript] |
| **Armadale (Sifton family)** | Sifton family | Regina Leader-Post; Saskatoon StarPhoenix; CKCK-TV Regina (to the mid-1980s) | Stable through 1984. | [verified: enwiki Regina Leader-Post; enwiki The StarPhoenix] |
| **Halifax Herald Ltd. (Dennis family)** | Graham Dennis (publisher from 1954) | The Chronicle-Herald (morning); The Mail-Star (evening) | Proudly independent; refuses offers to buy it. | [single-source: enwiki The Chronicle Herald] [single-source: enwiki The Chronicle Herald] |
| **Blackburn family** | Blackburn family | London Free Press; CFPL radio and TV [?] | Evening edition retired 1981. | [single-source: enwiki The London Free Press] [single-source: enwiki The London Free Press] |
| **Sterling Newspapers** | Conrad Black, David Radler, Peter White [?] | small BC and Atlantic dailies and weeklies [?] | Black's Argus takeover (1978) makes him a business-page figure; his big newspaper buying (Southam, Le Soleil via Hollinger) is after 1985 and outside this window. | [?] [single-source: enwiki Power Corporation of Canada (Argus sold 1978 to a Black-controlled firm)] |
| **Maclean-Hunter** | public company [?] | Maclean's; Chatelaine; L'actualité; Financial Post (weekly); trade papers; cable [?] | Buys 50% of the Sun group in 1983. | [single-source: enwiki Financial Post] [single-source: enwiki L'actualité] [single-source: enwiki Sun Media] |
| **Canadian Broadcasting Corporation / Société Radio-Canada** | Crown corporation (Parliament votes its budget) | CBC Television; CBC Radio; Radio-Canada télévision; Radio-Canada radio; CBC Parliamentary Television Network (from 1979) | The August 1978 Trudeau cuts took $71M from the CBC (research-economy.md). Summer 1981 NABET technicians' strike disrupts programming. A Crown broadcaster is a budget target for any government in play. | [single-source: enwiki CPAC (TV channel)] [single-source: enwiki Canadian Broadcasting Corporation (1981 strike)] [single-source: enwiki November 1978 budget via research-economy.md] |
| **CTV Television Network** | co-operative owned by its affiliate stations [?] | CTV National News; W5; Question Period; Canada AM |  | [?] |
| **Global Television Network** | Global Communications (Ontario); Izzy Asper's CanWest takes control in 1985 | CKGN-TV and its southern-Ontario transmitters (regional, launched 6 Jan 1974) | 1979: Dave Mintz becomes president; 1984 CKGN becomes CIII; 1985 Asper takes control. | [single-source: enwiki Global Television Network] [single-source: enwiki Global Television Network] |
| **CHUM Limited** | Allan Waters [?] | CHUM radio; 45% of CITY-TV (bought 1978) | Buys the rest of CITY-TV in 1981. | [single-source: enwiki Citytv] [single-source: enwiki Citytv] |
| **TVA network (Télé-Métropole flagship CFTM Montreal)** | Télé-Métropole and affiliates (a co-operative until 1982) | CFTM-TV Montreal; affiliates across Quebec | 1981: TCTV cable feed; 1982 the co-operative becomes a corporation. | [single-source: frwiki TVA (réseau de télévision)] [single-source: enwiki TVA (Canadian TV network)] |
| **Canada All-News Radio Ltd. (CKO)** | David Ruskin's company [single-source: enwiki CKO] | CKO all-news FM stations in Ottawa, Toronto and Montreal (more added later) | Network 1977-1989. | [single-source: enwiki CKO] [single-source: enwiki CKO] |
| **The Canadian Press (co-operative owned by member newspapers)** | member dailies | CP wire (English); Presse Canadienne (French); Broadcast News (CP's broadcast wire) | 1985: buys United Press Canada from the Sun group. | [single-source: enwiki The Canadian Press] [single-source: enwiki The Canadian Press] |

## Daily and weekly newspapers

`lean` is a **[design value]** reputation for the GM and the opinion model, not a historical finding; `leanBasis` gives any sourced endorsement. Riding hooks name the quick-start or archetype ridings each paper serves.

### Ontario

| Paper | City · lang | Founded → closed | Owner 1979 → arc | Lean [design value] | Notes | Tags |
|---|---|---|---|---|---|---|
| **The Globe and Mail** (broadsheet, morning) | Toronto · en | 1844 (The Globe); merged as The Globe and Mail 1936 → publishing | FP Publications (since 1965) → Thomson Newspapers from January 1980 | establishment, Bay Street, moderately PC-leaning. Endorsed Mulroney's PCs in 1984 and 1988 [single-source: enwiki The Globe and Mail]; its 1979 and 1980 endorsements are [?] | Editor-in-chief Richard Doyle 1978-1983, Norman Webster 1983-1989 [single-source: enwiki The Globe and Mail]. Ottawa bureau chief from about 1978: Jeffrey Simpson [single-source: enwiki Jeffrey Simpson]. First Guild strike vote 1982. | [verified: enwiki The Globe and Mail; enwiki Royal Commission on Newspapers] |
| **Toronto Star** (broadsheet, evening (morning edition from 1981)) | Toronto · en | 1892 (Evening Star); Toronto Star from 1971 → publishing | Torstar (Honderich) → unchanged; first morning edition 1981 | Liberal-leaning, progressive, nationalist ('Canada's largest daily'). Endorsed the Liberals in every federal election for 50 years to 1972; PC in 1972 and 1974; NDP in 1979 [single-source: enwiki Toronto Star] (re-check the 1979 claim before an in-game endorsement repeats it) | George Bain was its Ottawa columnist 1977-81 [single-source: enwiki George Bain (journalist)]; Pamela Wallin in its Ottawa bureau 1978-80 [single-source: enwiki Pamela Wallin]. Sunday edition since 1977. | [single-source: enwiki Toronto Star] [single-source: enwiki Torstar] |
| **Toronto Sun** (tabloid, morning) | Toronto · en | 1 Nov 1971 (after the Toronto Telegram folded) → publishing | Sun Publishing → Maclean-Hunter takes 50% of the parent in 1983 | right-wing populist tabloid, anti-Trudeau, tough on crime. Editorial conservatism and the Sunshine Girl are part of the Sun formula [single-source: enwiki Edmonton Sun]; a 1985 race-relations study criticised its 1978-85 columns [single-source: enwiki Toronto Sun] | Ottawa columnist: Douglas Fisher (former CCF MP) since 1971 [single-source: enwiki Douglas Fisher (politician)]. Dalton Camp also wrote for it [single-source: enwiki Dalton Camp]. | [verified: enwiki Toronto Sun; enwiki Sun Media] |
| **The Financial Post** (weekly broadsheet (daily only from 1988)) | Toronto · en | 1907 → publishing | Maclean-Hunter → bought by Sun Media 1987; daily from 1 Feb 1988 | pro-business, free-market.  | A weekly in 1979: a business scoop lands on Saturday, not overnight. | [single-source: enwiki Financial Post] |
| **Ottawa Citizen** (broadsheet, evening [?]) | Ottawa · en | 1845 (Bytown Packet); Citizen from 1851 → publishing | Southam (since 1897) → monopoly English daily after 27 Aug 1980 | centrist, civil-service town paper, Liberal-tolerant.  | Editor-in-chief Russell Mills 1976-1984, then publisher [single-source: enwiki Ottawa Citizen]. | [verified: enwiki Ottawa Citizen; enwiki Southam Inc.] |
| **Ottawa Journal** (broadsheet, afternoon [?]) | Ottawa · en | 10 Dec 1885 → 27 Aug 1980 | FP Publications (since 1959) → Thomson from January 1980; closed by Thomson 27 Aug 1980 | Conservative tradition (Grattan O'Leary's paper), the Hill's second voice. Long Conservative association through editor and senator Grattan O'Leary [?] | The paper GM tone is modelled on (§12.5). Its closure is a hard event; the player's media empire can try to buy it first (see events). | [verified: enwiki Ottawa Journal; facts-check.md #80] |
| **Le Droit** (broadsheet (tabloid only from Oct 1987)) | Ottawa · fr | 27 Mar 1913 → publishing | Missionary Oblates of Mary Immaculate → sold to UniMédia (Francœur) in the early 1980s | Franco-Ontarian, Catholic roots, federalist-leaning.  | The only French daily in Ontario. Strike in 1982. Cartoonist from 1981: an invented successor in-game (do not imitate the real one). | [verified: enwiki Le Droit; frwiki Le Droit] |
| **The Peterborough Examiner** (broadsheet, evening [?]) | Peterborough · en | 1847 → publishing | Thomson (sold by the Davies family in 1967) → unchanged | small-city paper with a literary past (Robertson Davies edited it 1942-55).  | Peg Hollis's home paper (§2.6). The Lift Lock op-ed lands here. Ridings: Peterborough. | [single-source: enwiki The Peterborough Examiner] |
| **The Hamilton Spectator** (broadsheet) | Hamilton · en | 1846 → publishing | Southam (the chain's first paper, 1877) → unchanged | steel-town paper.  |  | [single-source: enwiki The Hamilton Spectator] |
| **The London Free Press** (broadsheet) | London · en | 2 Jan 1849 → publishing | Blackburn family → evening edition dropped 1981 | .  |  | [single-source: enwiki The London Free Press] |
| **The Sudbury Star** (broadsheet) | Sudbury · en | 1909 → publishing | Thomson (since 1955) → unchanged | Inco-town paper.  | Home paper for the Nickel Belt steelworker archetype. Ridings: Nickel Belt. | [single-source: enwiki The Sudbury Star] |
| **Sault Star** (broadsheet) | Sault Ste. Marie · en | [?] → publishing | Southam [?] →  | steel-town paper.  | Home paper for the Algoma Steel archetype. All fields unchecked. Ridings: Sault Ste. Marie. | [?] |
| **The Kingston Whig-Standard** (broadsheet) | Kingston · en | 1834 (British Whig) → publishing | Davies family [?] →  | .  |  Ridings: Kingston and the Islands. | [single-source: enwiki The Kingston Whig-Standard] |
| **The Windsor Star** (broadsheet) | Windsor · en | 1888 → publishing | Southam [?] →  | auto-town paper.  |  | [single-source: enwiki Windsor Star (founding)] |

### Quebec

| Paper | City · lang | Founded → closed | Owner 1979 → arc | Lean [design value] | Notes | Tags |
|---|---|---|---|---|---|---|
| **La Presse** (broadsheet, afternoon [?]) | Montreal · fr | 1884 → publishing | Power Corporation / Gesca (Desmarais) → unchanged | federalist, centrist, the big Saturday paper. Editorialised for the No in the 1980 referendum [verified: enwiki La Presse; frwiki La Presse (Montréal)] | Strike 7 Oct 1977 - 8 May 1978 (pre-game). Roger Lemelin president and publisher 1972-1980 [single-source: frwiki La Presse]. Michel Roy chief editorialist from 1982 [single-source: frwiki Michel Roy (journaliste)]. Lysiane Gagnon writes for it from 1980 [single-source: enwiki Lysiane Gagnon]. | [verified: enwiki La Presse; frwiki La Presse (Montréal)] |
| **Le Devoir** (broadsheet, morning) | Montreal · fr | January 1910 → publishing | Independent (L'Imprimerie populaire) → unchanged | independent nationalist intellectual paper, small but read by every elite. 1979 federal: no explicit endorsement but wanted the Liberals in opposition (Michel Roy, 14 May 1979); 1980 federal: NDP plus some Liberal and PC candidates; 1984: PC plus some others; 1980 referendum: editor Michel Roy wrote for the No on 12 May 1980 while other editorialists differed [single-source: frwiki Le Devoir (table of endorsements, citing the editorials)] | Claude Ryan director to 1978 (then Quebec Liberal leader); Michel Roy acting director 1978-1981; Jean-Louis Roy director 1981-1986 [verified: frwiki Le Devoir; frwiki Michel Roy (journaliste)]. Lise Bissonnette editor-in-chief from 1982 [single-source: enwiki Lise Bissonnette]. | [verified: enwiki Le Devoir; frwiki Le Devoir] |
| **The Gazette** (broadsheet, morning) | Montreal · en | 3 Jun 1778 → publishing | Southam (since 22 Oct 1968) → sole English daily in Montreal after the Star's closure; Southam buys out Thomson's option stake 27 Aug 1980 | anglophone Montreal, federalist, Liberal-leaning.  | Gains the Star's readers and advertisers after the 1978-79 strike. | [verified: enwiki The Gazette (Montreal); enwiki Royal Commission on Newspapers] |
| **The Montreal Star** (broadsheet, afternoon) | Montreal · en | 16 Jan 1869 → 25 Sep 1979 | FP Publications (since 1963) → closed by FP 25 Sep 1979 | old-money anglophone afternoon paper.  | Eight-month pressmen's strike 1978 to February 1979; reopens, loses readers to The Gazette and closes 25 Sep 1979, three and a half months into the game. | [verified: enwiki The Montreal Star; enwiki Royal Commission on Newspapers] |
| **Le Journal de Montréal** (tabloid, morning) | Montreal · fr | 1964 → publishing | Quebecor (Péladeau) → unchanged | populist tabloid: crime, sport, showbiz; nationalist-tolerant.  | Gérard Cellier director 1964-1985 [single-source: enwiki Le Journal de Montréal]. | [verified: enwiki Le Journal de Montréal; enwiki Quebecor] |
| **Dimanche-Matin** (tabloid, Sunday) | Montreal · fr | 1954 → 17 Nov 1985 | UniMédia → closed 1985 when La Presse and the Journal began Sunday editions | popular Sunday paper.  |  | [single-source: frwiki Dimanche-Matin] |
| **Le Soleil** (broadsheet, evening (morning from 1984)) | Quebec City · fr | 1896 → publishing | UniMédia (Francœur), after the Gilbert family sold it (sale announced 1973) [?] on the exact year of the UniMédia purchase → becomes a morning paper in 1984; Hollinger 1987 | the capital's paper; Liberal origins, now neutral-federalist. Born from the Liberal L'Électeur; cut its Liberal ties in 1957 [single-source: enwiki Le Soleil (Quebec)] | Newsroom strike 30 Aug 1977 - 8 Jul 1978 (pre-game) [single-source: frwiki Le Soleil (Québec)]. Serves Lotbinière (Socred archetype). Ridings: Lotbinière. | [verified: enwiki Le Soleil (Quebec); frwiki Le Soleil (Québec)] |
| **Le Journal de Québec** (tabloid, morning) | Quebec City · fr | 1967 → publishing | Quebecor → unchanged | populist tabloid.  | Ran a Saguenay-Lac-Saint-Jean edition 1973-1981. Ridings: Lotbinière. | [single-source: enwiki Le Journal de Québec] |
| **Le Nouvelliste** (broadsheet) | Trois-Rivières · fr | 1920 [?] → publishing | Power Corporation / Gesca (bought from the Dansereau family about 1972) [single-source: frwiki La Presse (Montréal)] → unchanged | regional, federalist.  |  | [single-source: frwiki La Presse (Montréal)] |
| **La Tribune** (broadsheet) | Sherbrooke · fr | 1910 [?] → publishing | Power Corporation / Gesca (Desmarais bought it in 1955) → unchanged | regional, federalist.  | About 40,000 copies in the 1970s, 50,000 in the 1980s [single-source: frwiki La Tribune (Sherbrooke)]. | [single-source: frwiki La Tribune (Sherbrooke)] |
| **Le Quotidien** (broadsheet) | Chicoutimi · fr | 1 Oct 1973 → publishing | UniMédia → unchanged | regional; the Saguenay's own voice.  | About 26,000 copies in 1980 [single-source: enwiki Le Quotidien (Quebec)]. | [single-source: enwiki Le Quotidien (Quebec)] [single-source: frwiki Le Quotidien (Saguenay)] |

### Atlantic

| Paper | City · lang | Founded → closed | Owner 1979 → arc | Lean [design value] | Notes | Tags |
|---|---|---|---|---|---|---|
| **The Chronicle-Herald / The Mail-Star** (broadsheet; Chronicle-Herald morning, Mail-Star evening) | Halifax · en | 1874 (Herald); combined titles from 1949 → publishing | Halifax Herald Ltd. (Dennis family) → unchanged | provincial institution, small-c conservative, PC-friendly.  | The daily the South Shore reads. Two titles, one newsroom. Ridings: South Shore, Halifax, Halifax West, Dartmouth—Halifax East. | [single-source: enwiki The Chronicle Herald] |
| **The Daily News (Dartmouth/Halifax)** (tabloid) | Halifax · en | 1974 → publishing | Bentley family [single-source: enwiki The Daily News (Halifax)] → renamed The Daily News and moved downtown in 1981 | scrappy local tabloid.  |  Ridings: Halifax, Dartmouth—Halifax East. | [single-source: enwiki The Daily News (Halifax)] |
| **The Bridgewater Bulletin** (weekly tabloid) | Bridgewater · en | 1888 → 2011 (merged into LighthouseNOW) | Lighthouse Publishing (family) [?] for 1979 ownership → unchanged | community weekly.  | Weekly: a riding event lands on Wednesday [?]. Ridings: South Shore. | [single-source: enwiki The Bridgewater Bulletin] |
| **Lunenburg Progress Enterprise** (weekly) | Lunenburg · en | 1876 → 2011 (merged into LighthouseNOW) | Lighthouse Publishing (family) [?] → unchanged | community weekly; fishing and shipbuilding town.  |  Ridings: South Shore. | [single-source: enwiki Lunenburg Progress Enterprise] |
| **Cape Breton Post** (broadsheet) | Sydney · en | 1901 (Post); Post-Record 1933-56 → publishing | Thomson (since Dec 1971) → unchanged | industrial Cape Breton, Liberal-tolerant.  |  | [single-source: enwiki Cape Breton Post] |
| **The Evening Telegram** (broadsheet, evening) | St. John's · en | 1879 → publishing | Thomson (since 1970) → unchanged | Newfoundland's main daily.  |  | [single-source: enwiki The Telegram] |
| **The Guardian** (broadsheet) | Charlottetown · en | 1870s → publishing | Thomson (since the 1950s) → unchanged | island paper.  |  | [single-source: enwiki Charlottetown Guardian] |
| **Telegraph-Journal** (broadsheet, morning) | Saint John · en | 1862 → publishing | Irving family (since 1944) → unchanged | Irving-owned provincial paper.  |  Ridings: Madawaska—Victoria. | [single-source: enwiki Telegraph-Journal] |
| **L'Évangéline** (daily) | Moncton · fr | 23 Nov 1887 → 27 Sep 1982 | Les Œuvres de presse acadiennes (non-profit, since 1974) → closed 27 Sep 1982 with a $800,000 deficit | the Acadian voice.  | Circulation about 21,000 in 1980. Successor L'Acadie Nouvelle launches 6 Jun 1984 in Caraquet. Natural home paper of the Acadian Grit archetype (Madawaska—Victoria). Ridings: Madawaska—Victoria. | [verified: enwiki L'Évangéline; frwiki L'Évangéline] |
| **Moncton Times / Moncton Transcript** (two dailies) | Moncton · en | 1868 / 1882 → merged into the Times & Transcript, first issue 3 Jan 1983 | Irving [?] → merged 1983 | .  |  | [single-source: enwiki Times & Transcript] |

### Prairies

| Paper | City · lang | Founded → closed | Owner 1979 → arc | Lean [design value] | Notes | Tags |
|---|---|---|---|---|---|---|
| **Winnipeg Free Press** (broadsheet) | Winnipeg · en | 30 Nov 1872 → publishing | FP Publications (flagship) → Thomson from January 1980; monopoly after 27 Aug 1980 | Liberal tradition (Dafoe's paper), free-trade West. Historic Liberal voice under J. W. Dafoe [?] |  | [verified: enwiki Winnipeg Free Press; enwiki Royal Commission on Newspapers] |
| **The Winnipeg Tribune** (broadsheet, afternoon [?]) | Winnipeg · en | 1890 → 27 Aug 1980 | Southam → closed by Southam 27 Aug 1980 without warning; 375 jobs | the scrappier No. 2 paper.  | Launched the local Trib Magazine on 24 Nov 1979. Laid-off staff help start the Winnipeg Sun, first edition 5 Nov 1980. | [verified: enwiki The Winnipeg Tribune; facts-check.md #80] [single-source: enwiki Winnipeg Sun] |
| **Winnipeg Sun** (tabloid) | Winnipeg · en | 5 Nov 1980 → publishing | local founders [?] → morning home delivery from 4 Aug 1981 | populist tabloid.  | A launch event the player can join or bankroll. | [single-source: enwiki Winnipeg Sun] |
| **Regina Leader-Post** (broadsheet) | Regina · en | 1883 → publishing | Armadale (Sifton) → unchanged | Liberal-leaning in a CCF-NDP province [?].  |  Ridings: Yorkton—Melville. | [verified: enwiki Regina Leader-Post; enwiki The StarPhoenix] |
| **Saskatoon StarPhoenix** (broadsheet) | Saskatoon · en | 1902 (amalgamated 1928) → publishing | Armadale (Sifton, since 1928) → unchanged | .  |  | [single-source: enwiki The StarPhoenix] |
| **The Western Producer** (weekly tabloid) | Saskatoon · en | 24 Aug 1923 → publishing | Saskatchewan Wheat Pool [?] → unchanged | farm weekly; co-op, pro-Crow-rate.  | The farm-gate paper for the Saskatchewan co-op archetype; Crow-rate fights (1982-83) are its front page. Ridings: Yorkton—Melville. | [single-source: enwiki The Western Producer] |
| **Calgary Herald** (broadsheet) | Calgary · en | 31 Aug 1883 → publishing | Southam (majority since 1908) → unchanged | oil-town establishment, PC, anti-NEP from Oct 1980.  | Publisher Frank Swanson until July 1982, then Patrick O'Callaghan 1982-89 [single-source: enwiki Calgary Herald]. Ridings: Calgary South, Calgary Centre, Calgary West, Calgary North, Calgary East. | [single-source: enwiki Calgary Herald] |
| **The Albertan** (tabloid-size, morning) | Calgary · en | 1899 (as Albertan) → Aug 1980 (relaunched as the Calgary Sun) | FP Publications → Thomson Jan 1980; sold to the Sun group 31 Jul 1980 ($1.3M) and relaunched days later as the Calgary Sun | Calgary's No. 2 paper, a morning tabloid-size.  |  Ridings: Calgary South. | [verified: enwiki Calgary Sun; enwiki Sun Media] |
| **Calgary Sun** (tabloid) | Calgary · en | Aug 1980 → publishing | Sun Publishing → from launch | conservative populist tabloid, loud anti-NEP voice.  |  Ridings: Calgary South. | [verified: enwiki Calgary Sun; enwiki Sun Media] |
| **Edmonton Journal** (broadsheet) | Edmonton · en | 1903 → publishing | Southam (since 1912) → 1982 combines search; Hunter v Southam | establishment, Conservative since founding. Founded with a pro-Conservative editorial policy [single-source: enwiki Edmonton Journal] |  | [single-source: enwiki Edmonton Journal] |
| **Edmonton Sun** (tabloid) | Edmonton · en | 2 Apr 1978 → publishing | Sun Publishing (partnership; full ownership 1981) →  | conservative tabloid.  |  | [verified: enwiki Edmonton Sun; enwiki Sun Media] |
| **Lethbridge Herald** (broadsheet) | Lethbridge · en | 1905 → publishing | FP Publications → Thomson from 1980 | .  |  | [single-source: enwiki Lethbridge Herald] |

### British Columbia

| Paper | City · lang | Founded → closed | Owner 1979 → arc | Lean [design value] | Notes | Tags |
|---|---|---|---|---|---|---|
| **The Vancouver Sun** (broadsheet, afternoon [?]) | Vancouver · en | 12 Feb 1912 → publishing | Pacific Press (FP 50%, Southam 50%) → Southam 100% of Pacific Press from 27 Aug 1980 | Liberal-leaning broadsheet, west-coast establishment.  | Marjorie Nichols wrote for it (Victoria bureau from 1972, later Ottawa) [single-source: enwiki Marjorie Nichols]. | [verified: enwiki Vancouver Sun; enwiki Royal Commission on Newspapers] |
| **The Province** (broadsheet in 1979 [?] (tabloid later)) | Vancouver · en | 1898 → publishing | Pacific Press (Southam side; Southam owned it since 1923) → Southam outright control via Pacific Press from 1980 | populist morning paper.  | Pacific Press strike precedent: 1970 three-month shutdown. | [single-source: enwiki The Province] |
| **Victoria Daily Times / Daily Colonist** (two dailies) | Victoria · en | 1884 / 1858 → merged 2 Sep 1980 as the Times Colonist | FP Publications (Victoria Press) → Thomson from 1980; merger 2 Sep 1980 | provincial capital papers.  |  Ridings: Nanaimo—Alberni. | [single-source: enwiki Times Colonist] |

## Magazines

| Magazine | Lang | Frequency | Owner | Lean | Notes | Tags |
|---|---|---|---|---|---|---|
| **Maclean's** | en | weekly news magazine from 1978 (fortnightly 1975-78) | Maclean-Hunter | centrist national magazine; Ottawa bureau since 1975 | Editor Peter C. Newman to 1982, then Kevin Doyle. Ottawa bureau chief Robert Lewis from 1975, managing editor 1982. Allan Fotheringham's back-page column from October 1975. | [verified: enwiki Maclean's (infobox and text); enwiki Robert Lewis (journalist)] [single-source: enwiki Allan Fotheringham] |
| **L'actualité** | fr | monthly [?] | Maclean-Hunter | federalist-leaning Quebec news magazine [design value] | Maclean-Hunter merged a defunct Actualité with Le Magazine Maclean (1961-) in 1976. Editor-in-chief Jean Paré, to 1998. | [verified: enwiki L'actualité; enwiki Maclean's] |
| **Saturday Night** | en | monthly [?] | investor group led by Murray Frum (rescued 1974) [?] | liberal literary-political monthly | Editor Robert Fulford 1968-1987. | [single-source: enwiki Saturday Night (magazine)] |
| **Alberta Report** | en | weekly | Ted Byfield | western-alienation social-conservative weekly | Byfield's St. John's Edmonton Report began in 1973; the Alberta Report title dates from 1979 [single-source: enwiki Alberta Report]. Circulation peaked at about 53,000 a week by 1987. The Western separatist mood of 1980-82 is its story. | [single-source: enwiki Alberta Report] |
| **Chatelaine** | en | monthly | Maclean-Hunter | mass women's magazine with a feminist streak [design value] |  | [?] |
| **This Magazine** | en | bimonthly [?] | independent | left nationalist |  | [?] |
| **The Canadian Forum** | en | monthly [?] | independent | social-democratic intellectual |  | [?] |
| **Canadian Business** | en | monthly [?] | [?] | business | Founded 1927, first issue Feb 1928. | [single-source: enwiki Canadian Business] |

## Broadcasters and shows

| Show / outlet | Network | Kind | Run | Hosts (reference only) | Game use | Tags |
|---|---|---|---|---|---|---|
| **The National** | CBC Television (en) | nightly newscast | 1954 [?] → running | Knowlton Nash, chief anchor 1978-1988 (Lloyd Robertson 1970-76 before he went to CTV) | Relaunched on 11 Jan 1982 at 10:00 p.m., followed by The Journal. Peter Mansbridge (Hill correspondent from 1976) and Mike Duffy (on The National from 1977) report from Parliament. | [verified: enwiki The National (TV program); enwiki Knowlton Nash] |
| **The Journal** | CBC Television (en) | nightly current-affairs magazine | 11 Jan 1982 → 30 Oct 1992 | Barbara Frum and Mary Lou Finlay | The big long-form interview set piece of the early 1980s; a player-MP grilled on The Journal is an event. | [verified: enwiki The Journal (Canadian TV program); enwiki Barbara Frum] |
| **the fifth estate** | CBC Television (en) | investigative magazine | 15 Sep 1975 → running | Adrienne Clarkson among others (1975-82) [?] | The natural engine for the §9C story pipeline when it points at institutions (never at a real person's private life). | [single-source: enwiki The Fifth Estate (TV program)] |
| **Front Page Challenge** | CBC Television (en) | current-events panel game | 24 Jun 1957 → 1 Feb 1995 | Fred Davis; panel Gordon Sinclair (to his death, 17 May 1984), Pierre Berton, Betty Kennedy; Allan Fotheringham from 1984 | A celebrity-guest slot: a famous player character can be a mystery guest. | [single-source: enwiki Front Page Challenge] [single-source: enwiki Allan Fotheringham] [single-source: enwiki Gordon Sinclair] |
| **CBC Parliamentary Television Network** | CBC (en/fr) | live House of Commons coverage | 1979 (live; taped broadcasts from October 1977) → 1992 (succeeded by CPAC) [?] |  | Makes Question Period a television event in 1979. The QP theatre in the forum can carry a 'live on CBC' bug. | [single-source: enwiki CPAC (TV channel)] facts-check.md #39 (Commons televised from October 1977) [single-source] |
| **This Week in Parliament** | CBC Television (en) | weekly parliamentary round-up | 1981 → 1993 | Don Newman (host), Peter Mansbridge (announcer) |  | [single-source: enwiki Peter Mansbridge] |
| **As It Happens** | CBC Radio (en) | evening phone-interview current affairs | 1968 → running | Barbara Frum and Alan Maitland 1974-1981; Elizabeth Gray and Alan Maitland 1981-1985 | The phone call from As It Happens is a classic MP set piece: a 7-minute live grilling. | [verified: enwiki As It Happens; enwiki Barbara Frum] |
| **Morningside** | CBC Radio (en) | weekday morning magazine | 20 Sep 1976 (renamed from the This Country in the Morning slot) → 1997 | Don Harron 1977-1982 (his own article: 1977-82; the This Country in the Morning article says he hosted from 20 Sep 1976); Peter Gzowski from 6 Sep 1982 | Gzowski's Morningside political panel is a soft-power slot. This Country in the Morning (Gzowski 1971-74) had ENDED in 1974; it does not exist in the game. | [verified: enwiki Morningside (radio program); enwiki This Country in the Morning; enwiki Peter Gzowski] conflict on Harron's start year: 1976 vs 1977 |
| **The House** | CBC Radio (en) | Saturday-morning politics show | 22 Oct 1977 → running | [?] | Launched when the Commons was opened to broadcasting. | [single-source: enwiki The House (radio program)] |
| **Sunday Morning** | CBC Radio (en) | weekly news magazine | 7 Nov 1976 → 15 Jun 1997 | Bronwyn Drainie with Warner Troyer (to 1979), then Patrick Martin (1979-81) |  | [single-source: enwiki Sunday Morning (radio program)] |
| **Royal Canadian Air Farce** | CBC Radio (en) | political satire | 1973 → running | the troupe | Model for the in-game satire channel; NEVER quote or imitate real sketches. A player MP lampooned on 'the radio comedy show' is a Profile event. | [single-source: enwiki Royal Canadian Air Farce] |
| **Le Téléjournal** | Radio-Canada (fr) | nightly newscast | 22 Mar 1954 → running | Bernard Derome, late-evening anchor (back from Ce soir in autumn 1978) | Moves to 10 p.m. in autumn 1983, followed by Le Point. Derome anchors referendum night 1980. | [verified: enwiki Le Téléjournal; frwiki Le Téléjournal] [single-source: enwiki Bernard Derome] |
| **Ce soir** | Radio-Canada (fr) | 6 p.m. supper-hour news | autumn 1975 → running | Gabi Blouin (regional) and Gérard-Marie Boivin (national) to 1981, then Pierre Maisonneuve |  | [single-source: frwiki Le Téléjournal] |
| **Le Point** | Radio-Canada (fr) | nightly current-affairs magazine | 1983 → 2006 | Simon Durivage, Denise Bombardier, Pierre Nadeau, then Madeleine Poulin (1984) | French counterpart to The Journal. | [verified: enwiki Le Point (TV program); frwiki Le Point (émission de télévision)] |
| **Noir sur blanc** | Radio-Canada (fr) | Saturday interview programme | autumn 1979 → [?] | Denise Bombardier |  | [single-source: frwiki Le Téléjournal] |
| **CTV National News** | CTV (en) | nightly newscast (about 21 minutes until 1988) | 24 Sep 1962 → running | Harvey Kirck and Lloyd Robertson, co-anchors 1976-1984; Robertson alone from 1984 |  | [verified: enwiki CTV National News; enwiki Lloyd Robertson] |
| **W5** | CTV (en) | investigative magazine | 11 Sep 1966 → 23 Mar 2024 | Henry Champ, Helen Hutchinson, Jim Reed (1970s) | Its 1979 'Campus Giveaways' segment (late 1970s) drew protests over its portrayal of Chinese-Canadian students; treat as context only, never as an in-game punchline. | [single-source: enwiki W5 (TV program)] [?] exact air date of 'Campus Giveaways' (30 Sep 1979 by recollection) |
| **Question Period** | CTV (en) | Sunday political interview | 1967 → running | Bruce Phillips 1968-1985 (also CTV Parliament Hill bureau chief); Pamela Wallin 1985-1992 | The Sunday hot seat. | [verified: enwiki Question Period (TV program); enwiki Bruce Phillips (journalist)] |
| **Canada AM** | CTV (en) | breakfast show | 1972 [?] → [?] | Norm Perry and Pamela Wallin from 1980 |  | [single-source: enwiki Pamela Wallin] |
| **Global News (Global Television, Ontario)** | Global (en) | regional network news | 6 Jan 1974 → running | Peter Desbarats was Global's co-anchor and Ottawa bureau chief in the 1970s | Regional (southern Ontario) in 1979-84, not national until 1997. | [single-source: enwiki Global Television Network] [single-source: enwiki Peter Desbarats] |
| **CityPulse (CITY-TV Toronto)** | CITY-TV (CHUM 45% from 1978, 100% from 1981) (en) | street-level local news | 1977 → running | Bill Cameron, anchor 1978 - Sept 1983 | Moses Znaimer's informal, walking-camera style: the 'new media' flavour. | [single-source: enwiki Citytv] [single-source: enwiki Bill Cameron (journalist)] |
| **TVA news (Télé-Métropole, CFTM-TV)** | TVA (fr) | commercial French network news | CFTM 19 Feb 1961; TVA network 1971 [?] → running | [?] | Popular rival to Radio-Canada. | [single-source: enwiki CFTM-DT] |
| **Radio-Québec** | Quebec provincial educational TV (fr) | educational and public affairs | 22 Feb 1968 (agency) → renamed Télé-Québec 1996 | Pierre Nadeau joins after leaving Radio-Canada in 1979 | Off the air most of 1978 (lockout); restructured as a provincial Crown corporation in 1979. | [single-source: enwiki Télé-Québec] [single-source: enwiki Pierre Nadeau] |
| **TVOntario** | Ontario provincial educational TV (en) | educational; Realities interview show 1982-89 (Robert Fulford and Richard Gwyn) | 1970 [?] → running |  |  | [single-source: enwiki Robert Fulford (journalist)] |
| **Webster!** | BCTV (CHAN) and CHEK (en) | weekday 9 a.m. TV interview/phone-in | 1978 → April 1987 | Jack Webster | The BC open-line institution moved to TV in 1978. Use an invented BC host in play. | [single-source: enwiki Jack Webster (journalist)] |
| **CKO all-news radio** | CKO (Canada All-News Radio) (en) | national all-news FM network | 1 Jul 1977 (Ottawa, Toronto; Montreal later in 1977) → 1989 |  | Carried Question Period live on radio from late 1977. The 'top of the hour' headline ticker. | [single-source: enwiki CKO] |
| **Open-line (phone-in) radio** | private AM stations (en/fr) | talk and phone-in | pre-1979 → running | Toronto CFRB (Gordon Sinclair's commentaries until his last on 15 May 1984); Vancouver CKNW and CJOR; Montreal CKAC (over a million listeners from 1970 to the late 1980s) and CJMS (Gilles Proulx's Journal du midi from 1984); Calgary and Halifax stations [?] | Every riding market gets an invented open-line host. A call-in appearance is a cheap Local/Profile activity with a gaffe risk. | [single-source: enwiki CFRB] [single-source: enwiki Gordon Sinclair] [single-source: enwiki CKNW] [single-source: frwiki CKAC] [single-source: frwiki Gilles Proulx] |
| **CBC Newsworld** | CBC (en) | 24-hour news channel | 31 Jul 1989 → running |  | Outside the 1979-84 window; licensed 1 Dec 1987. A §12.9 later-era anchor. | [verified: enwiki CBC News Network; enwiki Front Page Challenge] |

## Wire services

- **The Canadian Press / La Presse Canadienne** (national co-operative wire; 1917). Owned by member dailies. Broadcast News (BN) is its wire for radio and TV. Every outlet's 'with files from CP' tag. [single-source: enwiki The Canadian Press]
- **United Press Canada** (rival wire; 1979 (as UPC; formerly British United Press / UPI Canada); sold to CP in 1985). 80% bought by the Toronto Sun group in 1979. [verified: enwiki United Press International; enwiki Sun Media]
- **Southam News** (chain news service (Ottawa and foreign bureaus); [?]). Charles Lynch, its long-time chief and columnist, retired in 1984. Feeds every Southam paper's national pages. [single-source: enwiki Southam Inc. (key people)] [single-source: enwiki Charles Lynch (journalist)]
- **FP News Service** (chain news service; [?]; folded into Thomson in 1980 [?]).  [?]

## Institutions

- **Canadian Parliamentary Press Gallery / Tribune de la presse parlementaire** (1866 (Thomas White)). Headquarters in the National Press Building, 150 Wellington Street. Membership set by the Gallery, final say with the Speaker of the House. The annual Press Gallery Dinner, attended by most prime ministers, is a set-piece event (roast speeches). The 'Hot Room' working space in Centre Block is a GM location [?]. [single-source: enwiki Canadian Parliamentary Press Gallery]
- **Royal Commission on Newspapers (Kent Commission)** (3 Sep 1980; final report 1981). Created after the same-day closures of 27 Aug 1980; its recommendations were never meaningfully implemented (the Davey committee of 1970 had warned too). [verified: enwiki Royal Commission on Newspapers; facts-check.md #81] [single-source: enwiki Concentration of media ownership in Canada]
- **CRTC (Canadian Radio-television and Telecommunications Commission)** (1968 (as Radio and Television Commission; telecom added 1976)). Licences every station the player wants to own (§9C.4 tiers 3-5). Chair 1983-1989: André Bureau. [single-source: enwiki Canadian Radio-television and Telecommunications Commission]
- **Combines Investigation Act (Competition Bureau's predecessor)** (). Charges against Southam and Thomson, April 1981, dismissed 9 Dec 1983; 1982 Edmonton Journal search led to Hunter v Southam. Model for the §9C.4 'combines charges' card. [single-source: enwiki Ottawa Journal] [single-source: enwiki Edmonton Journal]
- **Access to Information Act** (in force 1983 (1 Jul 1983 [?])). DESIGN already gates the ATI request on 1983 [firm]. [?]

## Dated events (launches, closures, sales)

`kind`: **pre** = context before the 4 June 1979 start; **anchor** = fires on its date while history is on rails; **soft** = flavour that may shift; **later** = after 1984. 'In game' says whether it should be a forum event.

| Date | Event | Kind | In game | Tags |
|---|---|---|---|---|
| 1977-10 | Commons proceedings first broadcast (taped) | pre | context | facts-check.md #39 [single-source: enwiki CPAC (TV channel)] |
| 1977-10-07/1978-05-08 | La Presse strike (seven months) | pre | context | [single-source: frwiki La Presse (Montréal)] |
| 1977-08-30/1978-07-08 | Le Soleil newsroom strike | pre | context | [single-source: frwiki Le Soleil (Québec)] |
| 1978-04-02 | Edmonton Sun launches | pre | context | [verified: enwiki Edmonton Sun; enwiki Sun Media] |
| 1978 | Maclean's goes weekly | pre | context | [verified: enwiki Maclean's (infobox); enwiki Maclean's (text)] |
| 1978-12-27 | Montréal-Matin closes | pre | context | [verified: enwiki Montréal-Matin; frwiki Montréal-Matin] |
| 1979-02 | Montreal Star pressmen's strike settled after eight months; paper reopens weakened | pre | context | [single-source: enwiki The Montreal Star] |
| 1979 | Toronto Sun group buys 80% of UPI Canada, renamed United Press Canada | anchor | flavour (new wire credit line) | [verified: enwiki United Press International; enwiki Sun Media] |
| 1979 | CBC begins live television coverage of the Commons (CBC Parliamentary Television Network) | anchor | QP becomes a live-TV stage; Profile gains from QP rise | [single-source: enwiki CPAC (TV channel)] |
| 1979-09-25 | The Montreal Star ceases publication (FP Publications) | anchor | YES: first media-closure event; anglophone Montreal down to one daily; player tycoon may try to buy it first (E52 card) | [verified: enwiki The Montreal Star; enwiki Royal Commission on Newspapers] |
| 1979-11-24 | Winnipeg Tribune launches Trib Magazine | soft | flavour | [single-source: enwiki The Winnipeg Tribune] |
| 1979-autumn | Radio-Canada's Noir sur blanc (Denise Bombardier) begins | soft | flavour | [single-source: frwiki Le Téléjournal] |
| 1980-01 | Thomson Newspapers buys FP Publications (Globe and Mail, Winnipeg Free Press, Ottawa Journal, Victoria papers, Albertan, Lethbridge Herald, half of Pacific Press) | anchor | YES: business-page event; ownership changes on mastheads' 'published by' lines | [verified: enwiki Royal Commission on Newspapers; enwiki Thomson Corporation; enwiki The Globe and Mail] |
| 1980-04 | FP Publications brand retired; Thomson buys remaining FP shares from Newsco | anchor | flavour | [single-source: enwiki Royal Commission on Newspapers] |
| 1980-05-20 | Quebec referendum: La Presse editorialises No; Le Devoir's editor Michel Roy writes for No (12 May) while other editorialists differ | anchor | YES: endorsement pieces in the referendum week | [verified: enwiki La Presse; frwiki La Presse (Montréal)] [single-source: frwiki Le Devoir] |
| 1980-06-12 | Thomson exercises its option on one-third of The Gazette | anchor | flavour | [single-source: enwiki Royal Commission on Newspapers] |
| 1980-07-31 | Sun group buys The Albertan for $1.3M; relaunched days later as the Calgary Sun | anchor | YES: Calgary South gets a new loud tabloid | [verified: enwiki Sun Media; enwiki Calgary Sun] |
| 1980-08-27 | Same-day closures: Ottawa Journal (Thomson) and Winnipeg Tribune (Southam, 375 jobs); Southam buys Thomson's Gazette stake and FP's half of Pacific Press for $57.25M | anchor | YES, the big one: Ottawa down to one English daily; Gallery colleagues out of work; opens the Kent Commission arc. The §9C.4 'Capital Journal' becomes the real Ottawa Journal. | [verified: enwiki Ottawa Journal; enwiki The Winnipeg Tribune; enwiki Royal Commission on Newspapers; facts-check.md #80] |
| 1980-09-02 | Victoria Daily Times and Daily Colonist merge as the Times Colonist | anchor | flavour | [single-source: enwiki Times Colonist] |
| 1980-09-03 | Royal Commission on Newspapers (Kent) appointed | anchor | YES: a policy arc; MPs can testify; player owners face scrutiny | [verified: enwiki Royal Commission on Newspapers; facts-check.md #81] |
| 1980-11-05 | Winnipeg Sun first edition (Tribune veterans) | soft | YES: launch event the player can invest in | [single-source: enwiki Winnipeg Sun] |
| 1981 | Kent Commission final report | anchor | YES: a bill to limit concentration can be pushed by a player; historically never implemented | [verified: enwiki Royal Commission on Newspapers; enwiki Concentration of media ownership in Canada] |
| 1981-04 | Combines charges against Southam and Thomson over the 1980 closures | anchor | flavour; dismissed 1983-12-09 | [single-source: enwiki Ottawa Journal] |
| 1981 | Toronto Star launches a morning edition; London Free Press drops its evening edition | soft | flavour | [single-source: enwiki Toronto Star] [single-source: enwiki The London Free Press] |
| 1981 | CHUM buys the rest of CITY-TV | soft | flavour | [single-source: enwiki Citytv] |
| 1981-summer | CBC technicians' (NABET) strike disrupts CBC programming | anchor | YES: CBC shows go dark for weeks; Profile from CBC drops | [verified: enwiki Canadian Broadcasting Corporation; enwiki As It Happens] |
| 1981 | Barbara Frum leaves As It Happens (Elizabeth Gray succeeds) | soft | flavour (names not used in play) | [verified: enwiki As It Happens; enwiki Barbara Frum] |
| 1982-01-11 | The Journal premieres; The National moves to 10 p.m. | anchor | YES: new long-interview venue for players | [verified: enwiki The Journal (Canadian TV program); enwiki The National (TV program)] |
| 1982 | Combines officers search the Edmonton Journal (leads to Hunter v Southam, 1984) | anchor | flavour; Charter test case | [single-source: enwiki Edmonton Journal] |
| 1982 | Peter C. Newman retires as Maclean's editor; Kevin Doyle succeeds | soft | flavour | [single-source: enwiki Maclean's] |
| 1982-09-06 | Peter Gzowski takes over Morningside | soft | flavour (Morningside becomes the prime soft-interview slot) | [verified: enwiki Peter Gzowski; enwiki This Country in the Morning] |
| 1982-09-27 | L'Évangéline ceases publication | anchor | YES: Acadian community loses its daily; a cause for Acadian MPs | [verified: enwiki L'Évangéline; frwiki L'Évangéline] |
| 1983 | Le Point launches; Le Téléjournal moves to 10 p.m. | anchor | flavour; new French interview venue | [verified: enwiki Le Point (TV program); frwiki Le Téléjournal] |
| 1983 | Maclean-Hunter buys 50% of the Sun group ($55M) | soft | flavour | [single-source: enwiki Sun Media] |
| 1983 | Ottawa Sunday Herald begins (later the Ottawa Sun, 1988) | soft | YES: an Ottawa launch a player can back | [single-source: enwiki Ottawa Sun] |
| 1983-01-03 | Moncton Times and Transcript merge | soft | flavour | [single-source: enwiki Times & Transcript] |
| 1983-12-09 | Combines charges against Southam and Thomson dismissed | anchor | flavour | [single-source: enwiki Ottawa Journal] |
| 1984 | Le Soleil becomes a morning paper | soft | flavour | [single-source: frwiki Le Soleil (Québec)] |
| 1984 | Harvey Kirck retires; Lloyd Robertson sole CTV anchor | soft | flavour | [verified: enwiki CTV National News; enwiki Lloyd Robertson] |
| 1984-05-17 | Gordon Sinclair dies (documented date; he was 83) | anchor | only as a neutral news item under §12.4 rule 9 | [single-source: enwiki Gordon Sinclair] |
| 1984-06-06 | L'Acadie Nouvelle begins (Caraquet) | soft | YES: Acadian launch; a player could found it earlier | [single-source: frwiki L'Acadie Nouvelle] |
| 1984 | Globe and Mail endorses Mulroney's PCs; Le Devoir backs the PCs plus some others | anchor | YES if the 1984 election happens as in history; otherwise the GM derives endorsements from leanings | [single-source: enwiki The Globe and Mail] [single-source: frwiki Le Devoir] |
| 1985 | CP buys United Press Canada; Dimanche-Matin closes (17 Nov 1985); Asper takes control of Global | later | flavour | [single-source: enwiki The Canadian Press] [single-source: frwiki Dimanche-Matin] [single-source: enwiki Global Television Network] |
| 1989-07-31 | CBC Newsworld launches (Canada's first all-news channel) | later | later-era anchor (§12.9) | [verified: enwiki CBC News Network; enwiki Canadian Radio-television and Telecommunications Commission] |

**Player hooks built on these.** (1) A tycoon with tier-1 media and capital can bid for the Montreal Star (before 25 Sep 1979), the Ottawa Journal or the Winnipeg Tribune (before 27 Aug 1980), or The Albertan (before 31 Jul 1980) through the E52 acquisition card; a rescue removes that closure from the timeline. (2) The Kent Commission (3 Sep 1980 – 1981) is a testimony and private-member's-bill arc for MPs. (3) Launches (Winnipeg Sun 1980, Ottawa Sunday Herald 1983, L'Acadie Nouvelle 1984) are investable startups. (4) The 1981 CBC strike silences CBC venues for weeks. (5) The Journal (1982) and Le Point (1983) add long-interview set pieces.

## Media by quick-start and archetype riding

- **Peterborough.** daily: The Peterborough Examiner; provincial/national read: Toronto Star, The Globe and Mail, Toronto Sun; tv: CHEX-TV Peterborough (CBC affiliate) [?]; radio: CHEX radio [?]; invented open-line host. Small-city Thomson paper plus Toronto dailies. The Examiner is where the Lift Lock op-ed (§2.6) runs.
- **Calgary South.** daily: Calgary Herald, The Albertan, Calgary Sun; provincial/national read: The Globe and Mail, albertareport; tv: CFCN-TV (CTV affiliate) [single-source: enwiki CFCN-DT for affiliation]; CBC Calgary [?]; radio: invented Calgary open-line host. The Albertan becomes the Calgary Sun in Aug 1980; the NEP (Oct 1980) makes every local outlet anti-Ottawa: a Liberal MP here is in a hostile press market.
- **South Shore.** daily: The Chronicle-Herald / The Mail-Star; weekly: The Bridgewater Bulletin, Lunenburg Progress Enterprise; tv: CBC Halifax and the CTV/ATV Halifax station [?]; radio: invented Bridgewater station host [?]. A weekly-paper riding: Wednesday-cycle news, fisheries front pages; Halifax paper for provincial reach.
- **Lotbinière (Socred archetype).** daily: Le Soleil, Le Journal de Québec; tv: Radio-Canada and TVA Quebec City stations [?]
- **Madawaska—Victoria (Acadian Grit archetype).** daily: L'Évangéline, Telegraph-Journal. L'Évangéline closes 27 Sep 1982; L'Acadie Nouvelle from 6 Jun 1984.
- **Nickel Belt / Sault Ste. Marie (steelworker archetype).** daily: The Sudbury Star, Sault Star
- **Yorkton—Melville (co-op farmer archetype).** daily: Regina Leader-Post; weekly: The Western Producer
- **Nanaimo—Alberni (Island teacher archetype).** daily: Victoria Daily Times / Daily Colonist, The Vancouver Sun, The Province. Nanaimo had its own daily (Nanaimo Daily Free Press) [?].
- **Montreal ridings.** daily: La Presse, Le Devoir, The Gazette, Le Journal de Montréal, The Montreal Star. Montreal Star closes 25 Sep 1979.
- **Ottawa / the Hill.** daily: Ottawa Citizen, Ottawa Journal, Le Droit; wire: cp, southamnews, upc. The Gallery reads everything; the Journal closes 27 Aug 1980.

## Real journalists: reference list and recommendation

**Recommendation.** Do NOT make real journalists into characters. Their in-game words would be invented opinions attributed to identifiable people, many still alive; columns and interviews are exactly where §12.4's 'documented public register' rule breaks down, and research-parliament.md reached the same conclusion. Use real OUTLETS and SHOWS with INVENTED bylines, anchors and hosts.

- **show-name only:** The person's show may be named (e.g. 'The National', 'Morningside') and a fact pack may state who anchored it, but no line of dialogue, column or on-air question is ever attributed to them; the in-game anchor or host is an unnamed 'the anchor' or an invented colleague.
- **do not use:** Never named in play. Invent a counterpart at the same outlet (an invented Globe Ottawa bureau chief, an invented Maclean's back-page columnist).
- **never imitate:** Cartoonists: no character, no imitation of style or recurring motifs. In-game cartoons are drawn by invented cartoonists in AllPol's own illustration style.

Build the Press Gallery from invented journalists tied to real outlets, one archetype per seat: the Globe's dry bureau chief, the Star's crusading Ottawa columnist, the Sun's cranky ex-MP columnist (a type, not Douglas Fisher), Southam News's genial dean, Le Devoir's austere editorialist, La Presse's sharp chroniqueuse, CBC's Hill radio reporter, CTV's Sunday interviewer, CP's overworked night man, a Maclean's satirist. Names and faces generated by the portrait system; bios never borrowed from a real person's life events.

**Exceptions.** Journalists who are in politics in 1979 (Claude Ryan, Quebec Liberal leader; Lise Payette, PQ minister; Gérard Pelletier, ambassador; Dalton Camp, PC strategist) appear, if at all, as political figures under the ordinary real-people rules, never in their former press role.

| Name | Outlet and role, 1979–84 | Status (2026) | Use | Tags |
|---|---|---|---|---|
| Knowlton Nash | Chief anchor, CBC The National 1978-88 | died 2014 | show-name only | [verified: enwiki Knowlton Nash; enwiki The National (TV program)] |
| Barbara Frum | As It Happens to 1981; The Journal from 1982 | died 1992 | show-name only | [verified: enwiki Barbara Frum; enwiki The Journal (Canadian TV program)] |
| Mary Lou Finlay | The Journal co-host from 1981/82 | alive [?] | do not use | [single-source: enwiki Mary Lou Finlay] |
| Peter Gzowski | Morningside host from 6 Sep 1982 | died 2002 | show-name only | [verified: enwiki Peter Gzowski; enwiki This Country in the Morning] |
| Don Harron | Morningside host 1977-82 | died 2015 | show-name only | [single-source: enwiki Don Harron] |
| Alan Maitland | As It Happens co-host 1974-93 | died | show-name only | [verified: enwiki Alan Maitland; enwiki As It Happens] |
| Lloyd Robertson | CTV National News co-anchor 1976-84, sole 1984-2011 | died 2026 per enwiki | show-name only | [verified: enwiki Lloyd Robertson; enwiki CTV National News] |
| Harvey Kirck | CTV National News co-anchor to 1984 | died [?] | show-name only | [single-source: enwiki CTV National News] |
| Bruce Phillips | CTV Hill bureau chief and Question Period host 1968-85 | died 2015 [?] | show-name only | [verified: enwiki Bruce Phillips (journalist); enwiki Question Period (TV program)] |
| Bernard Derome | Le Téléjournal anchor | alive | do not use | [verified: enwiki Bernard Derome; frwiki Le Téléjournal] |
| Peter Mansbridge | CBC parliamentary correspondent from 1976 | alive | do not use | [single-source: enwiki Peter Mansbridge] |
| Mike Duffy | CBC Radio Hill bureau 1974; The National reporter from 1977 | alive | do not use (later senator; his later public controversies must never be alluded to) | [single-source: enwiki Mike Duffy] |
| Pamela Wallin | Toronto Star Ottawa bureau 1978-80; CTV Canada AM from 1980 | alive | do not use (later senator) | [single-source: enwiki Pamela Wallin] |
| Don Newman | CBC; host of This Week in Parliament from 1981 | alive [?] | do not use | [single-source: enwiki Peter Mansbridge] |
| Jeffrey Simpson | Globe and Mail Ottawa bureau chief from about 1978-79; Europe 1981-83; national-affairs columnist from Jan 1984 | alive | do not use | [single-source: enwiki Jeffrey Simpson] |
| Allan Fotheringham | Maclean's back-page columnist from Oct 1975; Southam columnist [?]; Front Page Challenge from 1984 | died 2020 | do not use as a character (a satirist's voice is the hardest to imitate fairly) | [single-source: enwiki Allan Fotheringham] |
| Charles Lynch | Southam News chief and columnist; retired 1984 | died 1994 | do not use | [single-source: enwiki Charles Lynch (journalist)] |
| Douglas Fisher | Toronto Sun Ottawa columnist from 1971; former CCF MP | died 2009 | do not use as columnist; may be named in a fact pack as an ex-MP | [single-source: enwiki Douglas Fisher (politician)] |
| George Bain | Toronto Star Ottawa columnist 1977-81; Globe weekly column 1981-87 | died 2006 | do not use | [single-source: enwiki George Bain (journalist)] |
| Richard Gwyn | Toronto Star Ottawa columnist [?]; TVO Realities 1982-89 | died 2020 [?] | do not use | [single-source: enwiki Robert Fulford (journalist)] |
| Geoffrey Stevens | Globe and Mail Ottawa columnist [?] | alive [?] | do not use | [?] |
| Dalton Camp | Columnist (Toronto Star bi-weekly, Toronto Sun, Telegraph-Journal); PC strategist | died 2002 | as a PC-world figure under §12.4 only; never as a columnist voice | [single-source: enwiki Dalton Camp] |
| Marjorie Nichols | Vancouver Sun (Victoria bureau from 1972; later Ottawa) | died 1991 [?] | do not use | [single-source: enwiki Marjorie Nichols] |
| Robert Lewis | Maclean's Ottawa bureau chief 1975-82, managing editor 1982 | alive [?] | do not use | [single-source: enwiki Robert Lewis (journalist)] |
| Peter C. Newman | Maclean's editor to 1982; author of The Canadian Establishment | died 2023 | do not use | [single-source: enwiki Peter C. Newman] |
| Robert Fulford | Saturday Night editor 1968-87 | died 2024 | do not use | [single-source: enwiki Robert Fulford (journalist)] |
| Lysiane Gagnon | Parliamentary correspondent 1975-80; La Presse columnist from 1980 | alive | do not use | [single-source: enwiki Lysiane Gagnon] |
| Michel Roy | Le Devoir acting director 1978-81; La Presse chief editorialist 1982, editor 1983 | died | do not use; his editorials may be cited neutrally as historical fact (e.g. 12 May 1980) | [verified: frwiki Michel Roy (journaliste); frwiki Le Devoir] |
| Jean-Louis Roy | Le Devoir director 1981-86 | alive | do not use | [single-source: frwiki Le Devoir] |
| Lise Bissonnette | Le Devoir correspondent, editorialist, editor-in-chief from 1982 | alive | do not use | [single-source: enwiki Lise Bissonnette] |
| Gordon Sinclair | CFRB commentator; Front Page Challenge panellist; died 17 May 1984 | died 1984 | show-name only; death only as neutral news | [single-source: enwiki Gordon Sinclair] |
| Jack Webster | Webster! on BCTV 1978-87 | died 1999 | do not use; invent a BC open-line host | [single-source: enwiki Jack Webster (journalist)] |
| Bill Cameron | CITY-TV CityPulse anchor 1978-83 | died 2001 [?] | do not use | [single-source: enwiki Bill Cameron (journalist)] |
| Patrick Watson | The Watson Report 1975-81 | died 2022 | do not use | [single-source: enwiki Patrick Watson (producer)] |
| Adrienne Clarkson | the fifth estate host [?] | alive (later Governor General) | do not use | [single-source: enwiki Adrienne Clarkson] |
| Larry Zolf | CBC political reporter and satirist | died 2011 [?] | do not use | [single-source: enwiki Larry Zolf] |
| Pierre Nadeau | Radio-Canada to 1979, then Radio-Québec; Le Point from 1983 | died 2019 | do not use | [single-source: enwiki Pierre Nadeau] |
| Denise Bombardier | Noir sur blanc (1979), Le Point | died 2023 [?] | do not use | [single-source: frwiki Le Téléjournal] |
| Duncan Macpherson (cartoonist) | Toronto Star editorial cartoonist; first retired 1980 | died 1993 | never imitate | [single-source: enwiki Duncan Macpherson] |
| Terry Mosher, 'Aislin' (cartoonist) | The Gazette | alive | never imitate | [single-source: enwiki Terry Mosher] |
| Roy Peterson (cartoonist) | Vancouver Sun | died 2013 | never imitate | [single-source: enwiki Roy Peterson] |
| Len Norris (cartoonist) | Vancouver Sun 1950-88 | died 1997 | never imitate | [single-source: enwiki Len Norris] |

## Source conflicts

- Morningside: Don Harron's start is 20 Sep 1976 in enwiki 'This Country in the Morning' but 1977 in enwiki 'Don Harron' and 'Morningside'. Use 1977 (two articles).
- Peterborough Examiner sale to Thomson: 1967 per enwiki; often remembered as 1968. Use 1967 [single-source].
- Ottawa Journal/Winnipeg Tribune: enwiki Royal Commission article says closures on 26-27 Aug 1980; both paper articles say 27 Aug. Use 27 Aug (facts-check.md #80).
- Toronto Star 1979 endorsement of the NDP: single-source and surprising; re-check against a 1979 Star editorial or a published endorsement list before an in-game event cites it.
- Vancouver Sun: enwiki says FP 'sold the newspaper to Southam in 1980'; the Kent article clarifies Southam bought FP's 50% of Pacific Press. Use the Pacific Press wording.

## Open questions (check before shipping)

- 1979 and 1980 federal endorsements of the Globe, Gazette, Citizen, Free Press, Herald and Sun papers (no table found on Wikipedia; Library and Archives or the papers' own archives would settle it).
- Exact Le Soleil sale year to UniMédia (1973 or 1974) and Le Droit sale year (1983?).
- 1979 circulation by paper (the Audit Bureau / Kent Commission tables would give real numbers; reach values here are bands).
- Peterborough, Calgary and South Shore TV and radio call signs and affiliations in 1979.
- Who owned the Bridgewater Bulletin and Progress Enterprise in 1979 (Lighthouse Publishing's founding date).
