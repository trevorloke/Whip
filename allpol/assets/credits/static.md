<!--
The hand-written part of the credits. tools/credits/build.mjs joins it with the item records
(assets/gen/items, assets/tex/items, assets/portraits/items, assets/audio/items) and writes assets/CREDITS.md and
assets/credits.json. Edit this file and the records, never those two.
The line with the word RECORDS between comment marks is where the generated sections go.
The tables under "Party logos" and "Fonts" are read as data: keep their six columns.
-->
# AllPol credits

Every picture and sound in AllPol is listed here with who made it, where it came from, its licence and what was changed. The list is written by a tool from one record kept beside each file, so nothing ships without an entry.

## What the game is made of

- **Photographs of real places** come from archives and libraries under open licences. Only four kinds are accepted, as the source's own record states them: public domain, CC0, CC BY and CC BY-SA. Each entry names the author, the source page, the licence, the licence our own cropped and graded file is offered under, and what we changed. A graded crop of a share-alike photograph is offered under that same licence.
- **Renders and textures** are made for the game by the scripts in `allpol/tools/`: the paper, leather, wood, brass and film-grain tiles from noise alone, and the desk and window plates in Blender. They are original to the project. Where a render contains an outside photograph (the view behind the office window), that photograph has its own line.
- **Generated pictures** of invented people and generic scenes are made on our own machine by an open model, from fixed prompts in the repository. They depict no real person and no real building, and carry no lettering. Each entry names the model, its licence, the checkpoint, the prompt and the seed, and the two people who looked at it.
- **Music and sound** are composed and rendered for the game. Each entry names the sample sets used and their licences. A recording from outside is listed like a photograph.
- **Drawing made in code** under `allpol/art/` (the printed maps, the seating plan of the House, newspaper nameplates, broadcast title cards and the older drawn pictures still in use) is original to the project.

No real person is ever generated, drawn or altered. A real building is only ever shown by a real photograph.

## Real names, original pictures

The game names real 1979 newspapers, magazines and broadcasters. Their nameplates and title cards in AllPol are our own period-style lettering and ornaments: no outlet's logo, wordmark, typeface artwork or emblem is copied or traced. The four 1979 parties are shown with their real logos of the period (see "Party logos" below). Every newspaper page carries the line "AllPol: a work of fiction", and the stories and quotes in them are game inventions, not those outlets' work. Poll numbers are simulated; when the game shows a real polling firm's name, the figures are still game inventions.

<!-- RECORDS -->

## Party logos

The game identifies the four 1979 federal parties by their real logos of the period, in `allpol/assets/logos/`. They are the parties' marks, used only to identify the parties; AllPol is not affiliated with or endorsed by any party. Trademark rights, where they still exist, belong to the parties or their successors.

| File | What | Author | Source | Licence | Changes |
|---|---|---|---|---|---|
| `pc.png` | Progressive Conservative Party of Canada logo, 1968–1988 | The party's mark; drawn by Fer1997 | Wikimedia Commons, `File:PC Party logo, 1968-1988.svg` | CC BY-SA 4.0 | Wikimedia's 500-pixel rendering of the drawing, unaltered |
| `lib.png` | Liberal Party of Canada logo, 1968 | The party's mark; the drawing's uploader is named on the source page | Wikimedia Commons, `File:Liberal Party logo 1968.svg` | Public domain (simple text and shapes) | Wikimedia's 500-pixel rendering of the drawing, unaltered |
| `ndp.png` | New Democratic Party logo, 1974–1984 | The party's mark; the drawing's uploader is named on the source page | Wikimedia Commons, `File:NDP logo, 1974-1984.svg` | Public domain (simple text and shapes) | Wikimedia's 500-pixel rendering of the drawing, unaltered |
| `sc.png` | Social Credit Party of Canada logo, 1979–80 elections | The party's mark; the drawing's uploader is named on the source page | English Wikipedia, `File:Social Credit fed logo 79-80.svg` | Copyrighted logo, shown on Wikipedia as fair use for identification | Wikimedia's 500-pixel rendering of the drawing, unaltered |

## Fonts

Web fonts are loaded from Google Fonts in one request. Every use has a system-font fallback.

| Family | Used for | Author | Source | Licence | Changes |
|---|---|---|---|---|---|
| Archivo | Labels, keys, numerals, brass and broadcast graphics | Omnibus-Type | Google Fonts, https://fonts.google.com/specimen/Archivo | SIL Open Font License 1.1 | None |
| Newsreader | Everything meant to be read | Production Type | Google Fonts, https://fonts.google.com/specimen/Newsreader | SIL Open Font License 1.1 | None |
| Courier Prime | Everything typed: memoranda, slips, telex, card tabs | Alan Dague-Greene | Google Fonts, https://fonts.google.com/specimen/Courier+Prime | SIL Open Font License 1.1 | None |
| UnifrakturMaguntia | Blackletter nameplates of the classic broadsheets | j. 'mach' wust | Google Fonts, https://fonts.google.com/specimen/UnifrakturMaguntia | SIL Open Font License 1.1 | None |
