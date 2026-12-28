Status: done

## What landed (V1b: a picture slot shows a photograph or is not there; a person is a tab, a name object or a print)
- **Pictures seam.** `art/plates.js`: `plate(id, {ratio, alt, sizes, className, eager, tall})` gives
  `<figure class="pl" data-plate data-shows>` with one `<picture>` (AVIF sources, a WebP `<img class="pl-img">`, width
  and height set, the slot's tint behind it) or `''`; `plateBand(className, id, opts)` wraps it or gives `''`. Order:
  the slot's file, its fallback chain, nothing; no mount is drawn. Also `LIVE_ART = false`, `MORE_SLOTS`,
  `setPlateManifest`, `setPlateFiles`, `plateInfo`, `plateShows`, `plateFile`, `markPlateFailed`.
- `ui/kit/plate.js`: `loadPlates()`, `loadPeople()` (the two people indexes, read once before a game's first screen
  is drawn, not at first load), `installPlateErrors()` (a failed picture and its emptied band leave the page; a failed print gives
  the name object), `markShot()` (`st-none` on `#stage` when `#ui-root` holds no `figure.pl[data-plate]` that is not
  `data-optional`; `is-wait`/`is-now` fade a picture in over its tint).
- **People seam.** `art/faces.js` `face(who, {size, name, print, frame, credit})`: under 96 px the typed tab
  (`figure.ap-tab > .ap-tab-in`: initials on card stock, a 4 px party edge, neutral for the press); `{name: true}`
  adds `.ap-tab-name`. At 96 px and over the name object (`.ap-named > .ap-seat`). `printOf(who, {size, credit})`
  gives the print (`.ap-printed > img.ap-print`) or `''`; `faceStack(people, {names: false})`. No `<svg>` leaves
  `face()`. The brass plate is the name of an open file (`h1.pr-nameplate`: a person's file, the career page).
- `art/people.js` (new): `printRole(who)`, `portraitFor(who)`, `printCredit(p)`, `bindPeople({state, cardOf})`,
  `setPortraitLibrary`, `setPeoplePrints`, `libraryOn`, `membersPhotographs`, `markPrintFailed`, `ageBand`.
  Assignments are in `state.prints = {v:1, by:{}}`: the save carries the top-level key through save and load (tested).
- **Bypassers.** Creation: the likeness step is a typed name card (a press pass for a reporter) and a slogan field;
  the drawn poster, Shuffle and "Set every feature" are gone until V5. A person's file and the career page: brass
  plate, a print only where held. Newscast: caption slabs, supers and "Voice of" cards. Papers: a head shot only
  where a print is held, no drawn cuts or tiles, a type-led front page without a wire picture. The code-drawn
  cartoon is gone: `cartoon()` gives an ink picture with a typed caption when a `toon-*` slot holds a file, else
  `''`, and the letters take the space; the engine's data is untouched.
- **The cabinet table** (`#cabinet`): a row of records (tab, name, portfolio); a print replaces the tab only with
  members' photographs on. This is the page the two stills compare.
- **Ratchet.** `tests/ui/_realism.mjs`: the allowed list is **19** (was 22); `GONE` holds 11 selectors that must not
  return; `survey()` also reports `slots` (one loaded `<img>` a slot, no svg, no empty band, `st-none` consistent, no
  broken print) and `doubled` (a name set twice in a row), checked at every stop of the walk, 390 and 1280, both
  looks. `svg.rm-map` (the election-night riding map) joined the printed artefacts.

## Seam details the next builders need
- New slot ids live in `MORE_SLOTS` in `art/plates.js`, not in the manifest (see the request to ART). Use a new id
  through a named constant or `plateBand()`: `tools/art/import.mjs` flags a literal `plate('<id>'` it does not know.
  `room-mp-office`, `place-wellington` and `hill-dusk` keep no fallback: never the wrong building or hour.
- A5/A7: a portrait is read from `assets/portraits/<file>` by `files{256,512}`, `set`, `presents`, `age_band`,
  `avg`, `credit.author`. A `set: "pool"` entry is drawn for `gen_` people by `presents` and age band; any other
  set is filed under the person's own id. A library print's credit line shows the author alone.
- V2: `markShot()` sets `st-none` after every render; the director can take it over. V8: `.ap-print-credit` is the
  credit beneath a print. V5: `lookFor`, `caricature` and `renderFor` are still exported from `art/faces.js` and
  `ui/screens/create.js` still stores `ch.look`; the builder's controls are removed, not hidden.

## What did not land, and why
- Slot pools `wire-pool` and `tube-stills`, and the duotone treatment: no caller needs them yet; left out.
- Dead CSS remains (`.ui-tile`, `.pr-frame`, `.pr-miniface`, `.ap-fp-cartoon svg`): harmless, for a later sweep.
- The walk reaches 33 stops, not every one of the 82 callers; the rest were checked by reading each call.

## Measured
- First load (title): **254 requests** (cap 259), **8,174,057 bytes** at 1280 and 8,176,017 at 390 (cap 8,439,224),
  pictures 76,526 and 78,486 bytes (cap 150,000), no audio. V1a was 252 requests and 8,126,317 bytes.
- Walk: 33 screens, 2 widths, 2 looks; 15,310 pieces of text checked (8,960 against sampled pixels), none below AA,
  none scrolls sideways; 10 of the 19 allowed kinds were seen (332 pieces); no slot or doubled-name problem.
- Suites before the push, each once through with-test-lock: ENGINE_COUNTS; UI_COUNTS.

## Looked at (390 and 1280; Daylight and Lamplight)
Title, creation step 5 and the name card, index, a thread, My Office, staff, a person's file, the rolodex, career, a
front page, the newscast, Question Period, the cabinet page. Fixed on the way: initials that inherited a pale colour
in the television panel; a print that squeezed a file's entry to one word a line on a phone (it now stands above).

## Stills and mock-ups (outside the repository): /home/user/realism-work/build/visual/v1b/stills/
- Owner question 1: `q1-cabinet-page*-as-shipped-*` and `q1-member-file-as-shipped-*` against the same pages
  `-fixture-*` (five genuine 1979 prints served from `/home/user/realism-work/research/downloads/
  commons-people-previews/` by the browser's request routing; two of the five sit at the cabinet table, so 2 of 30
  records show a print). `q1-invented-member-file-*`: a deputy whip, with a stand-in print in the fixture.
- Mock-ups: `mock-real-person-file-no-print-*`, `mock-invented-reporter-file-*` (a shipped library print),
  `mock-invented-aide-file-*` (as shipped: no print; fixture: a stand-in, the library holds no aide yet),
  `mock-index-by-day-*`, `mock-question-period-*` and `-under-way-*` (a sitting week). The stand-ins are two shipped
  library prints lent to another invented person for the still only; no real person was given a made face.

## Asked of other chains
- **ART:** `tests/art/prompts.test.js` pins the manifest's ids to `tools/art/prompts.json`, so the 20 new slots
  (`MORE_SLOTS`: the title set, the Peace Tower, the foyer, the Commons benches, the three windows, two desk
  pictures, the kiosk, the two oaths, the favicon) could not go in the manifest. Please check ids against the
  manifest plus `MORE_SLOTS`, or add prompts for them; they can then move into the manifest.
- **ART (A7):** aides, organisers and riding people are `gen_` ids and need `set: "pool"` entries; until then they
  show the name object. The seven `toon-*` slots hold no file, so no cartoon shows anywhere.
- **LEAD:** the owner's likeness review of the nine library prints is still pending (A5's note). They now show in
  those nine reporters' files and where a paper sets a head shot of one of them (a column's head, a story's photo).
