# AllPol art-system and code audit (for the realism overhaul)

Date: 27 December 2026. Worktree: `/home/user/whip-realism` (branch `realism`). Nothing in the repository was edited.
Machine-readable copy: `/home/user/realism-work/audit/artcode.json`. Scripts and raw measurements: `/home/user/realism-work/audit/scripts/` and `*-raw.json` beside this file. Screenshots I took: `/home/user/realism-work/audit/artcode-shots/`.

All paths below are relative to `/home/user/whip-realism/allpol/` unless they start with `functions/`.

## 0. The ten findings that shape a build plan

1. **The game ships no pictures at all today.** `assets/plates/manifest.json` lists 93 picture slots and every one has `file: null`. `assets/gen/` does not exist. Every "picture" on screen is the drawn two-colour cut underneath (`art/cuts.js`). The title screen at 1280 loads 0 raster images (measured).
2. **Every face is an SVG caricature drawn in code.** `art/faces.js` -> `art/caricature.js` -> `art/portrait.js` (74.8 KB, the largest art module). The gallery page shows 310 of them. A test (`tests/art/assets.test.js`, "no photographs ship") forbids an `<img>` inside any face and forbids raster files outside `assets/logos`, `assets/tex` and `assets/gen`.
3. **307 of the 332 people in the world are real 1979 figures** (297 men and 10 women; see section 3). Only 25 are authored fictional people; about 14 more are generated when a game starts. The owner's rules say a generated face is never given to a real person and no generated image may resemble one. So the photographic-face question for 92 per cent of the cast can only be answered by real archive photographs with an acceptable licence, or by a non-face treatment. This is the largest open design decision in the project.
4. **The slot pipeline is sound and reusable.** `plate(id, opts)` (`art/plates.js`) already emits a fixed-ratio `<figure>` with a lazy `<img srcset>` when the manifest has a file; `ui/kit/plate.js` loads the manifest at boot; `tools/art/import.mjs` crops, sizes and checks. Putting photographs into existing slots needs no client code change, but it does need the changes listed in section 2.5 (style prompts, budgets, the cut flashing under the picture, the credits schema).
5. **Most in-game slots are thin strips.** Board banners, category bands, the office head, stage heads and the end-turn band are 4:1 (one is 6:1) and capped at `max-height: 200px` (`ui/styles/plates.css` line 106). A photograph in those is a letterbox sliver. "Visually stunning" needs new, larger slot geometry (backdrops), not only new files.
6. **About 264 KB of the 550 KB of art JavaScript is purely cartoon** (faces, caricature, portrait, looks, builder, cuts x4, cartoons, icons, seals), plus `ui/kit/scene.js` and `ui/kit/delight.js` (poster rays, sunburst, poster tiles). The data graphics (Big Board, charts, maps, chamber seats, polls) and the typographic print kit (mastheads, front pages, Hansard) are not cartoon and should be kept and reskinned.
7. **Art code is 622,660 bytes against a tested budget of 655,360** (640 KB). New art modules will break `tests/art/assets.test.js` unless the cartoon modules are removed in the same change or the budget is re-set. The assets budget (8 MB) and the picture-library budget (8 MB) are also tested and too small for a photographic library with portraits and audio.
8. **There is no sound code of any kind.** No `AudioContext`, no `<audio>`, no audio file, no volume preference. `ui/kit/radio.js` only lights a lamp. `art/anim.js` says "Sound-free" in its header. The test server (`tests/ui/serve.mjs`) has no audio MIME types.
9. **First load is heavy before any picture is added:** 249 requests, 8.27 MB uncompressed (about 2.43 MB gzipped), because the whole engine (107 modules, 3.56 MB) and 31 data files (2.27 MB) load on the title screen. Pictures and music must be lazy and must not be added to this critical path.
10. **Two art tests already fail in this worktree** (`tests/art/artgen.test.mjs`, `tests/art/grain.test.js`): `sharp` is not installed because `/home/user/whip-realism` has no `node_modules` (329 of 331 art tests pass). `tools/art/import.mjs` and `tools/art/grain.mjs` cannot run until `npm ci` is run at the repository root. `sharp` is only a transitive dependency of `wrangler`, not a declared one.

## 1. Inventory of drawing code

Class key: **CARTOON** = a drawn figure or scene of the kind the owner calls cartoony; **MIXED** = part cartoon, part worth keeping; **DATA** = numbers drawn as graphics; **TYPE** = typographic print; **INFRA** = no pixels of its own.

Where a module is used: screens call the kit as `art.X(...)` (the `art` object in `ui/core.js` wraps `art/index.js`). Call counts are from `scripts/acalls.mjs`.

### 1.1 `art/` (33 shipped files, 622.7 KB including `art.css`; plus gallery, fixtures, build)

| Module | Bytes | Class | What it draws | Used on | Realism plan |
|---|---|---|---|---|---|
| `faces.js` | 8,247 | CARTOON (entry) | `face()`, `caricature()`, `faceStack()`, `lookFor()`, `expressionFor()`. Chooses the LOOK and the rendering by size. Stubs `hasPhoto`, `portraitCredit`, `portraitInfo`, `portraitCount` remain from a retired photo mode. | Everywhere a person appears (section 3.4). `art.face` is called in 14 UI files and 9 art modules. | Keep the signature, replace the body with a portrait resolver. This is the single seam for faces. |
| `caricature.js` | 22,418 | CARTOON | LOOK v1 schema (16 enums, 17 ranges, 8 flags), `randomLook()`, 13 presets, exaggeration policy. | `faces.js`, `builder.js`, `cartoons.js`, `chamber.js`, `screens/create.js`. | Retire from display. Keep as read-only data so saves load, and as hints to choose a photograph. |
| `portrait.js` | 74,818 | CARTOON | LOOK -> flat SVG poster head in three frames (`poster`, `cut`, `sig`), seven expressions, `silhouette()`. | Through `caricature.js` only. | Retire. Frees 75 KB of the art-code budget. |
| `looks.js` | 29,527 | CARTOON (data) | 53 hand-tuned real looks (27 checked against a photo), 25 fictional looks, 26 small-size signature marks. | `faces.js`. | Replace with a portrait manifest. The `note` strings are good alt text. |
| `builder.js` | 13,400 | CARTOON | Avatar builder (DOM component) and `posterPreview()`: the two-ink screenprint campaign poster, press pass and card. | `screens/create.js` (likeness step), `screens/people.js` (career page). | Replace with a casting sheet of photographs and a photographic poster, pass and card. |
| `emblems.js` | 13,010 | MIXED | `logo()` (four real 1979 party logos, PNG), `emblem()` (invented poster badges, 4 variants x 5 parties), `partyChip`, `partyTag`. | 9 screens; `kit/board.js`, `kit/forum.js`. | Keep logos, chips and tags. Retire or re-make the invented badges as physical objects. |
| `seals.js` | 5,935 | CARTOON | Nine flat one-ink office seals; typed letterheads. | `kit/forum.js` (thread rows, author strip), `screens/forum.js`. | Embossed, wax or brass seals; letterheads stay. |
| `cuts.js` | 35,964 | CARTOON | 67 two-colour drawings of places on a 300x200 board; `cut()`, `cutTile()` (28px), dot screens. | Under every `plate()`; `kit/scene.js` tiles; `screens/forum.js` (5 direct calls). | Retire as the visible picture. |
| `cutparts.js` | 4,110 | CARTOON | Shape helpers (windows, crowds, trees). | cuts only. | Retire with cuts. |
| `cutplaces.js` | 13,496 | CARTOON | More places and kinds of riding. | cuts only. | Retire with cuts. |
| `cutwide.js` | 18,992 | CARTOON | How each cut extends to fill 2:1 to 8:1 bands. | cuts only. | Retire with cuts. |
| `cartoons.js` | 25,035 | CARTOON | 21 editorial-cartoon scenes with caricature heads, labels, sunburst sky; INK backdrop slots. | `screens/news.js`, newspapers (`news/frontpage.js`), wrap. | Decision needed: a newspaper cartoon is a real period object and may stay as a drawing inside a photographed paper, in a true pen-and-ink hand and without likenesses; or retire. |
| `icons.js` | 11,698 | CARTOON | 63 solid pictograms (24 badge icons, 12 broadcast glyphs). | `art.icon` is called 114 times in 12 UI files (office 28, party 17, app shell 15, live 15, house 11, forum 10). | Split: plain interface glyphs stay; destination and badge pictograms become object photographs. |
| `juice.js` | 23,610 | MIXED | Badges and shelf, milestone toast, rubber stamps, meters, desk diary, conversation chrome (phone, note, letter, telex, menu card, scrum), envelopes, result box. | `stamp` 16 calls in 8 files; `meter` 15 in 7; `envelope` 8 in 4; `badgeShelf` 3. | Keep structure. Paper and ink become real; badges become objects; meters stay data. |
| `chamber.js` | 22,605 | MIXED | Top-down plan of the Commons: 282 seats, a 52px caricature Speaker, Table, Mace; division tally. | `screens/house.js` (4 calls). | Keep the seat layer; set it in a rendered or photographed chamber; drop the drawn Speaker. |
| `board.js` | 33,339 | DATA | Big Board: `lowerThird`, `bigNumber`, `seatBoard/Grid/Arc/Stack`, `raceBar`, `ridingCard`, `swingometer`, `declared`, `callStrip`, `flapBoard`, `stageStrip`, `statTile`, `provinceBars`. | `screens/live.js`, `elections.js`, `week.js`, `house.js`, `kit/division.js`, `kit/econ.js`. | Keep data and tables; reskin as 1979 broadcast graphics and a physical tally board. |
| `charts.js` | 17,860 | DATA | `trend`, `smallMultiples`, `diverging`, `stepLine`, `ranked`, `spark`. | elections, pulse, instruments. | Keep; restyle. |
| `maps.js` + `canada-1979.js` | 7,197 + 17,288 | DATA | Province map (Natural Earth, public domain), table, hemicycle. | `screens/live.js`, `convention.js`. | Keep geometry; restyle. |
| `plates.js` | 5,541 | INFRA | `plate()`: the one picture slot. | 12 UI files, 5 art modules (section 2.3). | Keep and extend. |
| `forum.js` | 30,451 | INFRA | Forum string builders; calls `face()` at xs, sm, md, lg. | The forum, messages, Rolodex. | Keep. |
| `anim.js` | 11,322 | INFRA | `animateDivision`, `revealFrontPage`, `stampOn`, `countUp`, `typeOut`, `flipCard`, `cascade`, `setMotion`. | house, week, news, create, forum, elections. | Keep and extend; natural hook points for sound cues. |
| `tokens.js` | 5,849 | INFRA | Colours as numbers, `contrast()`, `partyTokens()`. Held equal to `print.css` by a test. | app shell (party variables). | Keep; change with `print.css`. |
| `util.js` | 6,213 | INFRA | `esc`, hash, rng, colour maths, `FACE_SIZES` (40, 56, 96, 128, 200). | All. | Keep. |
| `index.js` | 4,147 | INFRA | Barrel export; the client's single import. | `ui/core.js`. | Collision file. |
| `news/masthead.js` | 16,837 | TYPE | 11 masthead styles, 13 own-lettering nameplates for real papers. | Newsstand, papers. | Keep; add ink and paper. |
| `news/frontpage.js` | 20,302 | TYPE | Front pages, articles, columns, letters, obituaries, issues, the rack. Wire picture slot; news-frame faces. | `screens/news.js`, wrap, person page. | Keep; photographs in the slot; halftoned photographs for heads. |
| `news/extra.js` | 8,209 | TYPE | Election Extra; 4:5 newsmagazine cover. | news. | Keep; cover takes a photograph. |
| `news/pictures.js` | 6,840 | INFRA | Chooses one of 27 wire picture ids for a story. | `frontpage.js`. | Keep. |
| `news/broadcast.js` | 11,950 | MIXED | A drawn radio set with lamps, ticker, wire strip, gossip column, Hansard, programme title cards. | news, office, the Wire. | Radio and teletype become real objects. |
| `news/newscast.js` | 11,958 | MIXED | A drawn television set, three channel dresses, slides, studio graphics; the anchor is a `lg` face on a desk plate. | `screens/news.js`, party. | A real 1979 television picture. |
| `news/poll.js` | 11,651 | DATA | Poll trend, list and box. | news, house, side. | Keep. |
| `art.css` | 72,841 | STYLE | 954 `ap-` selectors, 34 gradients, 36 shadows. | Linked first. | Leave; skin in new sheets. |
| `fixtures.js` | 35,606 | INFRA | Gallery and test fixtures (not shipped to the game). | gallery, tests. | Keep; extend. |
| `gallery.html` | 57,714 | INFRA | Review surface: 26 sections, 955 SVGs, 310 faces, 73,217 DOM nodes at 1280. | dev only. | Rebuild as the realism review surface. |
| `build/build-map.py`, `build/build-scenes.mjs` | 5,286 + 688 | BUILD | Map shapes; `assets/cartoon-scenes.json`. | build time. | Keep. |

Cartoon total in `art/`: 263,640 bytes of JavaScript (faces 8.2, caricature 22.4, portrait 74.8, looks 29.5, builder 13.4, seals 5.9, cuts 36.0 + 4.1 + 13.5 + 19.0, cartoons 25.0, icons 11.7 KB).

### 1.2 `ui/kit/` (22 files, 138.6 KB)

| Piece | Bytes | Class | What it does | Used by | Plan |
|---|---|---|---|---|---|
| `scene.js` | 9,642 | CARTOON | `heroScene` (index hero by season or night), `titlePoster`, `burstSvg` (sunburst), `rays`, `leafRoundel`, `boardCut`/`boardTile` (a poster tile per board), `partyField`. | `app.js` shell, `screens/forum.js`, `kit/forum.js`, `kit/delight.js`. | Replace. |
| `delight.js` | 4,020 | CARTOON | `sunburst()` for four big moments, `cheer`, `stampsIn`, `enter` (page fade). | `app.js`, create, house, live, week, forum. | Replace the burst with staged moments; keep `once()` and Skip. |
| `plate.js` | 1,645 | INFRA | Loads the manifest once; removes a failed picture. | `app.js` boot. | Extend. |
| `liveart.js` | 3,566 | INFRA | Client of `POST /art`; 8 asks a session; only with a GM token. | `app.js`. | Keep. |
| `liveslots.js` | 1,739 | INFRA | `ridingPicture`, `venuePicture`, `tripPicture`. | forum, office, convention, elections, institutions. | Keep; add kinds. |
| `motion.js` | 2,106 | INFRA | `MOTION` durations, `once(key)`, `BURST_MOMENTS`. | many. | Extend. |
| `newscast.js` | 3,718 | INFRA | Steps newscast slides; never autoplays. | news. | Sound hook. |
| `radio.js` | 1,185 | INFRA | Lights the on-air lamp. No audio. | news. | Sound hook. |
| `wire.js` | 7,885 | INFRA | The Wire: one stepping teletype line. | shell, institutions. | Sound hook. |
| `waiting.js` | 15,502 | MIXED | Waiting screen while a turn resolves (`event-press-hall` plate, faces, stamps). | office, week. | A staged scene; score. |
| `forum.js` | 31,395 | INFRA | Rows with a 40px face or seal, author strip, posts, seat bar. | forum and most screens. | Restyle. |
| `board.js`, `division.js`, `econ.js`, `pollhero.js`, `charts.js`, `ridingmap.js` | 4,805 / 5,318 / 1,713 / 2,697 / 1,527 / 5,666 | DATA | House board, vote sheet, economy strip, poll hero, chart slot, lazy riding map. | house, live, elections, news. | Keep. |
| `dialog.js`, `away.js`, `daytimer.js`, `officeform.js`, `frontpage.js` | 4,407 / 12,832 / 3,145 / 9,188 / 4,867 | INFRA | The one dialog; aides panels; desk diary; office entry form; column balancing. | several. | Keep; `officeform.js` and creation are the prime "web form" targets. |

## 2. Pictures

### 2.1 What is in `assets/` (93,460 bytes in all)

- `assets/tex/`: five 256x256 lossless WebP paper-grain tiles made by `tools/art/grain.mjs` (bond 4,682; canary 6,414; manila 6,964; newsprint 7,404; pink 5,940 bytes). Gaussian noise, capped at 3 per cent darkening, multiplied over each stock in `ui/styles/plates.css`. Not photographic.
- `assets/logos/`: `pc.png`, `lib.png`, `ndp.png`, `sc.png` (500px, 7.6 to 9.6 KB), Wikimedia renderings of the real 1979 party logos.
- `assets/plates/manifest.json` (32,092 bytes): 93 slot entries, none with a file.
- `assets/cartoon-scenes.json` (5,556 bytes): catalogue of the 21 cartoon scenes for the engine.
- `assets/CREDITS.md`: says "The game ships no photographs", credits the four logos (one, Social Credit, is recorded as a copyrighted logo used as fair use) and the Google fonts. It has no table for outside pictures or sounds.
- `design/STYLE.md` says the manifest is at `assets/gen/manifest.json`; the code reads `assets/plates/manifest.json`. Files go in `assets/gen/`.

### 2.2 The manifest and its prompts

Each entry: `id, family, aspect, cut, alt, use, file, file2, w, h, focal, avg, tool, made, promptHash, reviewed`.

- Families: 59 `plate` (colour gouache), 27 `wire` (greyscale news photograph), 7 `ink` (cartoon backdrop).
- Aspects: 55 at 3:2, 17 at 4:1, 12 at 2:1, 4 at 4:5, 3 at 16:9, 1 at 1:1, 1 at 3:1.
- Groups: title (2), hill by season and night (4), places on the Hill (9), institutions (8), rooms by position (11), regions (8), events (9), TV sets (3), trips (2), magazine covers (3), wire (27), cartoon backdrops (7). The full list with each entry's `use` is in `artcode.json` under `slots`.
- `tools/art/prompts.json` (83,202 bytes): 93 prompts, one per slot, each the family's fixed prefix + a subject + the fixed suffix. The PLATE prefix begins "Flat gouache poster illustration ... no gradients, no photographic detail". The WIRE prefix is already photographic ("Black-and-white Canadian newspaper wire photograph from 1979, fast 35 mm film").
- The fixed blocks live in one place: `functions/allpol/api/_lib/art/style.js` (`STYLE_VERSION = 1`), shared by the build tools and the live server.

### 2.3 From a manifest entry to the screen

1. Boot: `ui/app.js` `boot()` calls `loadPlates()` (`ui/kit/plate.js`), which fetches `assets/plates/manifest.json` once and calls `setPlateManifest(list, { base: 'assets/' })`. `installPlateErrors()` adds one capture-phase `error` listener that removes any failed `img.pl-img` and remembers the URL.
2. A screen calls `art.plate(id, { ratio, treatment, party, sizes, live, cut, className, eager })`.
3. `plate()` (`art/plates.js`) looks up the entry, draws the cut inline (`cut(opts.cut || e.cut || 'hill')`), and, if `e.file` exists or the live resolver returns a URL matching `/allpol/api/v1/art/<32 hex>`, appends `<img class="pl-img" src srcset(file2, file) sizes width height loading decoding alt style="object-position: focal">`.
4. CSS (`ui/styles/plates.css`): `.pl` is a fixed `aspect-ratio` box; `.pl-img` is absolutely placed, `object-fit: cover`, fades in over 320 ms. Treatments: `plate` as is; `wire` = `grayscale(1) contrast(1.25)` multiplied on newsprint under a dot screen; `ink` = greyscale multiplied on white; `duotone` = greyscale multiplied over a party tint.
5. Live art: with `live: {kind, slots}` the resolver in `ui/kit/liveart.js` posts once per slot per session (at most 8, only while the game master holds a session token; never in desk mode) to `POST /allpol/api/v1/art`. On `ready` the URL is remembered and faded into any figure still on screen.
6. Server: `functions/allpol/api/v1/art/[[key]].js`. Validates `{kind, slots}` against closed word lists (`_lib/art/vocab.js`; four kinds: `riding_plate`, `venue_plate`, `trip_postcard`, `wire_scene`), composes the prompt from `style.js` blocks, tries the providers in `_lib/art/providers.js` `TABLE` (Gemini, OpenAI, xAI rows per kind), stores bytes in KV (`ALLPOL_LIMITS`), at most 1 MB an image, under caps in `wrangler.toml` (`ART_DAILY_USD 2.00`, `ART_MONTHLY_USD 20.00`, 60 images a day, 6 per player a day). `GET /art/<key>` serves with a one-year immutable cache. Answers are `ready`, `pending` or `drawn`.
7. Build time: `tools/art/generate.mjs` (writes only outside the repository) -> a person reviews -> `tools/art/import.mjs <folder>` crops to the slot's aspect at the focal point, writes two WebP widths into `assets/gen/` under the byte budget, fills the manifest entry with `reviewed: false` -> a person sets `reviewed: true` -> `import.mjs check` (also run by `tests/art/artgen.test.mjs`).

Where slots are placed today (all show a cut):

| Screen | Slot(s) | Shape |
|---|---|---|
| Title (`screens/title.js`) | `title-hill-dusk` 1:1 (wide), `title-hill-dusk-tall` 4:5 (phone), `hill-night` at night | Half the screen at 1280: the one large picture in the game |
| Forum index hero (`kit/scene.js` via `app.js`) | `hill-summer`, `hill-autumn`, `hill-winter`, `hill-night` by month | 4:1 band, max 200px high |
| Board banner (`forum/boardhead.js`: 53 board ids -> 26 slots; 11 category bands) | `place-*`, `inst-*`, `room-*`, `event-*` | 4:1, max 200px |
| Category band (`screens/forum.js`) | `place-*` | 4:1, max 200px |
| My Office (`screens/office.js`) | `room-<position>` head 4:1; `hill-night` end-turn band; the riding 3:2 at 200px (live) | |
| Creation (`screens/create.js`) | region plate, room plate | 3:2 |
| House division, debate, by-election, election night, convention (`screens/house.js`, `live.js`, `elections.js`, `convention.js`) | `event-division-lobby`, `event-debate-studio`, `inst-elections`, `event-election-night` (6:1), venue (live, 3:1) | Strips |
| Wrap (`screens/week.js`) | event plate, duotone in party tint | 4:1 |
| Waiting (`kit/waiting.js`) | `event-press-hall` | 4:1 |
| Person page (`screens/people.js`) | a place plate | 3:2 at 200px |
| Trips (`forum/institutions.js`) | `trip-washington`, `trip-abroad` (live) | 3:2 postcard, max 360px |
| Newspapers (`art/news/frontpage.js`) | 27 `wire-*` | 3:2 |
| Magazine cover (`art/news/extra.js`) | `cover-*` | 4:5 |
| Newscast (`art/news/newscast.js`) | `set-*` 16:9 and a place plate | inside a 560px television |
| Cartoons (`art/cartoons.js`) | `toon-*` ink backdrop | 3:2 |

### 2.4 Budgets that are enforced by tests

| Budget | Value | Where | Now |
|---|---|---|---|
| Art code (`art/` less gallery, fixtures, build) | 640 KB | `tests/art/assets.test.js` | 622,660 bytes (32 KB to spare) |
| `assets/` total | 8 MB | same | 93 KB |
| Picture library (`assets/gen/`) | 8 MB | `tools/art/import.mjs` `LIBRARY_MAX` | empty |
| PLATE file | 150 KB at 1500 or 1600px; 50 KB at 750 or 800px | `import.mjs` `targets()` | |
| WIRE file | 70 KB at 1200px; 25 KB at 600px | same | |
| INK file | 50 KB at 1200px; 20 KB at 600px | same | |
| Raster folders allowed | `logos`, `tex`, `gen` only | `assets.test.js` | |
| Live image | 1 MB | `functions/.../providers.js` | |
| First paint raster | 250 KB a screen | `STYLE.md` 10 (not tested) | 0 |

If all 93 slots were filled at their maximum budgets the library would be about 14.9 MB (59 x 200 KB + 27 x 95 KB + 7 x 70 KB), so the 8 MB cap is already inconsistent with the per-file budgets.

### 2.5 (a) What must change for photographic files to appear in the existing slots

No client code has to change for a file to show. These things do have to change for the result to be photographic and to pass the tests:

1. **Install the image tool.** Run `npm ci` in `/home/user/whip-realism` (or re-write the importer on `cwebp`/`ffmpeg`, which are installed). Declare `sharp` as a dev dependency if it stays.
2. **Style blocks.** Rewrite `PLATE_PREFIX`/`PLATE_SUFFIX` in `functions/allpol/api/_lib/art/style.js` (today "Flat gouache ... no photographic detail"), bump `STYLE_VERSION` (this changes every live cache key), regenerate `tools/art/prompts.json`, and update `tests/art/prompts.test.js` (asserts `STYLE_VERSION === 1`), `functions-test/art-prompts.test.mjs` and the log probe in `functions-test/art.test.mjs` (looks for the string "Flat gouache"). WIRE needs little change. INK is not photographic by definition.
3. **Importer processing.** `import.mjs` `encode()` forces WIRE to greyscale with normalised levels and INK to a hard two-level threshold. Colour photographs go in as `plate`. Decide whether WIRE keeps its CSS dot screen (it suits a printed news photograph).
4. **Budgets.** Raise `LIBRARY_MAX` and the 8 MB assets test; consider AVIF beside WebP (`avifenc` is installed; `plate()` emits a plain `<img>`, so AVIF needs `<picture>` or a single AVIF `srcset` with a WebP `src`); 150 KB for a grainy 1600px photograph is tight (the importer walks quality down to 34).
5. **The fallback under the picture.** `plate()` always inlines the cut SVG and the picture fades in over it for 320 ms, so a cartoon flashes before every photograph and stays if the file fails. Use the entry's `avg` colour (already recorded by the importer and never read by `plate()`) or a tiny blurred placeholder instead, and skip the cut when a file exists. This also removes a large amount of inline SVG.
6. **Credits schema.** The manifest has `tool`, `made`, `promptHash`, `reviewed` but nothing for an outside picture. Add `author`, `source`, `sourceUrl`, `licence` (and make `import.mjs check` fail without them when `tool` is not a generator), and add a pictures table to `assets/CREDITS.md`. Remove "The game ships no photographs" there and in `tests/art/assets.test.js` (which also asserts `CREDITS.md` does not match `/portrait photo|photo credit/`), and reword the Settings credits line (`ui/screens/settings.js`).
7. **`import.mjs check` usage rule.** A file whose slot "no code shows" is a failure, and code ids are found only as literal `plate('id'` calls or in constants named `...PLATES`. New code must follow that naming or the checker must change.
8. **Slot geometry.** Raise or remove `max-height: 200px` on the banner classes and give the big screens real hero or backdrop slots (section 2.6).
9. **Text near pictures.** `STYLE.md` forbids text over a picture and `tests/ui/contrast.test.mjs` samples screenshot pixels under any text that overlaps an image or a background image (85 per cent of sampled pixels must reach AA). Text on a photograph therefore needs a solid band or a strong scrim.
10. **Caching.** `/_headers` sets `Cache-Control: no-cache, must-revalidate` on all of `/allpol/*`. Large pictures and audio will revalidate on every load (a 304 each). Add a rule for content-hashed asset paths.
11. **Live art.** `vocab.js` sentences and the provider `TABLE` (quality `low`/`medium`, 1K) are tuned for flat illustration; photographic output wants higher quality rows, which raises the per-image price against the caps.

### 2.5 (b) What must change for new slots

- **Portraits.** A second manifest (for example `assets/people/manifest.json`) with two kinds of record: a real person's own photograph keyed by person id, with author, source and licence; and a pool of fictional portraits keyed by attributes (sex, age band, hair, glasses, dress, region). `art/faces.js` `face()` emits `<img>` at the five face sizes (40, 56, 96, 128, 200px; two files, about 96px and 256px square, cover them at 1x and 2x). Assignment from the pool must be deterministic from the person id (the same face in every session and save), unique within one game, and never used for an `npc_` id. `ui/kit/plate.js` (or a sibling) loads it at boot; `ui/core.js` `art.face` wrapper is unchanged. `tests/art/assets.test.js` test 1 and `tests/art/caricature.test.js` must be replaced.
- **The player's portrait.** `state.player.look` is an opaque object of at most 2 KB (`engine/creation.js` line 237 only checks type and size) and is copied into the save summary (`engine/save.js` line 125). A `{v: 2, portrait: '<pool id>'}` value needs no engine change. `art/builder.js` and its two mounts (`screens/create.js` line 407, `screens/people.js` line 241) are replaced by a chooser.
- **Backdrops.** A full-bleed layer per scene. `ui/app.js` `render()` replaces `#ui-root.innerHTML` on every route change, so a backdrop that cross-fades between scenes must live outside `#ui-root` (a sibling element in `index.html`) or be diffed, not re-created. Season and time of day already exist as `heroMood()` in `ui/kit/scene.js` (month -> summer, autumn, winter, night) and `seasonOf()` in `engine/artslots.js`. Add a `backdrop` family to `FAMILIES` in `art/plates.js`, larger targets in `import.mjs`, and new sheets after `motion.css`.
- **Objects.** Cut-out pictures with transparency (telephone, Rolodex, typewriter, stamp, mace, microphone). `plate()` assumes `object-fit: cover` in a fixed-ratio box; objects need `contain`, alpha (WebP or AVIF with alpha) and no crop. A new function (`object(id)`) or a family flag; `RATIOS` and `targets()` need entries; the raster-folder whitelist in `assets.test.js` needs the new folder.
- **Audio.** `assets/audio/` with its own manifest and credits; MIME types in `tests/ui/serve.mjs` (`.mp3`, `.ogg`, `.opus`, `.m4a`, also `.avif`); the allowed-hosts rule in `tests/ui/slice.test.mjs`, `online.test.mjs`, `gallery.test.mjs` and `ridingmap.test.mjs` means everything is self-hosted.

## 3. People and faces

### 3.1 How a face is chosen and drawn today

1. A screen has a `Who` from the engine (`engine/who.js` `whoOf()`): `{id, name, kind, party, role, ridingName?, gender, born, real, look, mood?, expression?, press?, styled?, regard?}`. `look` is set for the player only.
2. `ui/core.js` `art.face(w, o)` passes it through `fixWho` and adds `mode: 'caricature'` (the only mode).
3. `art/faces.js` `face()`: size -> pixels (`xs 40, sm 56, md 96, lg 128, xl 200`); rendering by `renderFor()`: `sig` under 56px, `cut` in a newspaper (`frame: 'news'`), else `poster`; container frame `round | card | news | tv | polaroid | none`; background = party colour.
4. `lookFor(who)`: the player's own `look` wins. Otherwise `randomLook(id, {gender, born, real})` seeded from the id, then `who.lookHints`, then the hand-tuned entry (`REAL_LOOKS[id]` or `FICTIONAL_LOOKS[id]`), with `age = game year - born` (faces age as the game runs: `setGameYear`). Real people without an entry get a plain seeded look with no invented distinctive features.
5. `expressionFor()`: explicit option, else context (`floor` -> shout, `winner` -> grin, `defeat` -> frown), else `who.expression`, else `who.mood`, else neutral. Seven expressions.
6. `renderCaricature()` -> `drawPortrait()` -> an inline SVG. A person flagged `silhouette` gets a neutral silhouette.

The output is `<figure class="ap-face ap-face--<size> ap-frame--<frame> ap-render--<render> ap-party--<id>" data-person="<id>" style="--ap-face:<px>px"><span class="ap-face-img">SVG</span>[figcaption]</figure>`. Keeping that wrapper keeps most CSS and tests working.

### 3.2 What the data knows about each person

| Source | People | Fields useful for choosing a portrait |
|---|---|---|
| `data/npcs-mps.json` | 282 real MPs | `id`, `name`, `party`, `prov`, `ridingId`, `riding`, `gender`, `born`, `bornDate`, `died`, `firstElected`, `tier` (all B), `roles1979`, `wiki` (the Wikipedia title) |
| `data/npcs-core.json` | 78 real (54 are also MPs) | the above plus `tier` S/A/B (19/43/16), `status` (active, provincial, senator, governor_general, official, municipal, candidate, offstage), `roles[]`, `bio` (hometown, career), `voice`, `traits`, `stats`, `deathDate` |
| `data/people-1979.json` | 337 records | names, exact birth and death dates with sources, `living` flag, cabinet, House officers, premiers, mayors |
| `data/npcs-fictional.json` | 25 fictional | `gender`, `born`, `kind` (12 reporters, 4 media, 5 deputy whips, 3 lobbyists, 1 staff), `role`, `outlet`, `prov`/`region`, and `lookHints` on all 25 (hair, glasses, outfit and so on) |
| same file, `ridingTemplates` | 15 roles for generated riding people | `lookHintsPool` (hair and outfit lists per role) |
| `engine/npc.js` `generateNpc()` | generated in play (`gen_NNNN`) | `gender` (20 per cent women by default, 60 for secretaries and constituency staff, 35 for legislative assistants), `born` (game year less 30 to 60), `role`, `archetype`, `party`, `region`, `lang` (en/fr), `tier`. No look. |
| `engine/press.js` line 808 | bylines `gen_byline_<outlet>_<0..2>` | name and outlet only; `gender: '?'`, no birth year |
| the player | `pc_0` (successors `pc_1`...) | `gender`, `born`, `position`, `party`, `look`, `lookPreset` |

Every one of the 332 world people has `gender`, `born`, `prov` and `real`. The `Who` view model does not carry `prov` or `region`; a portrait chooser that wants them must read the card or `whoOf()` must add them (`engine/who.js` line 69).

### 3.3 Counts (measured with `scripts/peoplecount.mjs` and `scripts/worldpeople.mjs`)

- World at load: **332 people = 307 real (`npc_`) + 25 authored fictional (`fic_`)**. Men 314, women 18.
- Real: 306 distinct in the two data files (282 MPs + 24 others), 307 in the loaded world: 297 men and 10 women. The extra one is `npc_ed_schreyer`, made by the loader beside `npc_edward_schreyer` (the Governor General in `npcs-core.json`); it looks like the same man under two ids, which matters once each id is given a portrait. Birth decades: 1890s 1, 1900s 4, 1910s 33, 1920s 100, 1930s 102, 1940s 57, 1950s 9 (so most are 40 to 60 years old in 1979).
- Hand-tuned likenesses: 53 real (27 marked `photoChecked`), 25 fictional, 26 signature marks. The other 254 real people get a seeded generic drawing.
- Generated at the start of an MP game: 14 (riding executive, staff, six local notables, a rival, an editor, a phone-in host: 8 men, 6 women in the seeded run). After 12 weeks: 15. Long games add by-election candidates, successors and new members after elections; I did not measure a long run.
- So at the start of a game roughly 307 of about 350 people the player can meet are real.

Consequence under the owner's rules: generated portraits are allowed only for the 25 fictional people, the generated people, the bylines and the player. For the real 307, the options are a real photograph each (author, source and licence recorded; the `wiki` title on every record is a build-time lead for finding one), or no face (a nameplate, an engraved card, initials on brass). A mixed cast (some with photographs, some without) has to look deliberate. This needs a decision before the face work is planned.

### 3.4 Where faces appear

| Place | Code | Size and frame |
|---|---|---|
| Forum posts: author strip | `kit/forum.js` `authorCard`, `art/forum.js` | 96 (md) card; seal instead for offices |
| Thread rows, board rows "latest" | `kit/forum.js` `threadRow` (40px sig), `art/forum.js` `boardRow` | 40 |
| Margin: who is around, activity, on your desk | `kit/forum.js` | 40 to 56 |
| On the floor (speaker of the moment) | `kit/forum.js` | 56, shouting |
| Messages and conversations | `art/forum.js` `chatMessage`, `conversation`, `pmList`; `screens/talk.js` | 40 to 56 |
| Rolodex and person page | `art/forum.js` `personCard`; `screens/people.js` | 128 card |
| Cabinet, leader, party pages | `screens/people.js`, `screens/party.js` | 56 to 96 |
| My Office | `screens/office.js` (3 calls) | 40 to 96 |
| Newspapers: bylines, lead inset, photo block, quotes, columnists, obituaries, gossip, Extra leaders | `art/news/frontpage.js`, `extra.js`, `broadcast.js` | 40 to 128, `news` frame (the two-ink cut) |
| Television: anchor, guest boxes, rundown | `art/news/newscast.js` | 128, 96, 40, no frame |
| Radio host | `art/news/broadcast.js` | 56 |
| Big Board: party leaders on the seat board, faces riding the race bars | `art/board.js` `faceOf` | 40 to 56 round |
| Election night, by-elections, debates, nomination | `screens/live.js`, `elections.js` | mixed |
| Convention | `screens/convention.js` | mixed |
| Division sheet: members who broke ranks | `kit/division.js` | 40 |
| Turn in review | `screens/week.js` (3 calls) | mixed |
| Waiting screen | `kit/waiting.js` | 96 |
| Premiers table | `forum/boards.js` line 546 | 40 |
| Title: saved games | `screens/title.js` | small |
| Creation: mini face, press pass, campaign poster, builder preview | `screens/create.js`, `art/builder.js` | 40, 120, 220 to 320 |
| Editorial cartoons: heads on bodies | `art/cartoons.js` | in SVG |
| The Speaker in the chamber | `art/chamber.js` | 52 in SVG |

Faces at 40px are the most common case. A photograph at 40px in a round or card frame reads well only if it is tightly cropped on the face and consistently lit.

## 4. Styles

### 4.1 Stylesheets (12 files, 514,381 bytes, 110,863 gzipped), in load order

| File | Bytes (gzip) | Rules | Role |
|---|---|---|---|
| `art/art.css` | 72,841 (15,391) | 736 | The art kit's `ap-*` classes. Oldest layer; dark "night sitting" defaults that `print.css` re-points. |
| `ui/styles/app.css` | 109,707 (21,293) | 1,190 | Client chrome `ui-*` in the retired poster look. Its own header says it is superseded in part: it now supplies layout. 67 box-shadows. |
| `ui/styles/life.css` | 14,662 (3,713) | 166 | The character builder and career panels. |
| `ui/styles/convention.css` | 8,641 (2,174) | 112 | Policy conventions. |
| `ui/styles/print.css` | 69,411 (16,163) | 482 | **The token sheet of record.** 56 custom properties: three grounds, party tokens, type, space, elevation. Re-points the old variable names. Holds the 10 night-look blocks. |
| `ui/styles/shell.css` | 20,186 (5,040) | 180 | Nameplate, Wire, section index, margin, strip and drawer, footer, the test card. |
| `ui/styles/plates.css` | 12,634 (3,382) | 94 | Picture slots, treatments, grain tiles (the only sheet that references raster files). |
| `ui/styles/studio.css` | 72,849 (14,844) | 740 | The studio ground and the Big Board (`sb-*`, `ch-*`). |
| `ui/styles/papers.css` | 33,163 (7,999) | 287 | Newspapers (`np-*`): six house styles. |
| `ui/styles/boards.css` | 40,495 (7,977) | 382 | Board pages and banners. |
| `ui/styles/desk.css` | 56,641 (11,658) | 534 | Desk artefacts: Rolodex, diary, conversations, memo, likeness builder. |
| `ui/styles/motion.css` | 3,151 (1,229) | 30 | Motion tokens `--m-*`, three keyframes, reduced-motion overrides. Loaded last. |

Class prefixes: `ap-` art kit, `ui-` chrome, `pr-` print, `pl-` plates, `sb-` studio and board, `np-` newspapers, `ch-` chamber, `is-` states. The cascade is layered by load order and by matching specificity, not by `@layer`. `STYLE.md` 13 tells builders to add new sheets after `convention.css` and not to rewrite `app.css` or `art.css`; a realism skin fits that rule as new sheets after `motion.css` or in place of the print layer.

### 4.2 Grounds and tokens (`ui/styles/print.css` lines 14 to 82)

- **Chrome** `.g-chrome`, `--p-*`: paper `#EEE7D6`, bond `#FBF8EF`, sunk `#E3DAC4`, ink `#1B1A17`, ink2, rule, red, redfill, blue, green, gold. Switches by look.
- **Ink fill** `--i-*`: a selected state as a ground of its own.
- **Stock** `.g-stock` + `.stock--newsprint | bond | pink | manila | canary | carbon`, `--a-*`: always dark ink on light paper in both looks (night values are slightly darker "lamp-lit" papers).
- **Studio** `.g-studio`, `--s-*`: `#0F1830` stage, the same in both looks.
- **Party**: `--party-<id>-fill`, `-on`, `-text`, `-mark` (day and night variants), injected for parties founded in play by `ui/app.js` `syncParties()` from `art.partyTokens()`.
- Type: `--f-sans` Archivo, `--f-read` Newsreader, `--f-typed` Courier Prime, `--f-black` UnifrakturMaguntia. Space `--sp-1..8` (4 to 64px). `--r-key: 2px`. Elevation `--lift-1`, `--lift-2`. `--ease`.
- `art/tokens.js` repeats the grounds as numbers and `tests/art/tokens.test.js` holds the two files equal and every text pair at AA.

The three-ground model maps well onto realism (a desk surface, paper objects on it, a television picture), so the ground classes and token names can stay while their values, textures and lighting change.

### 4.3 Day and night

`html[data-look]` is `poster` (label "Day edition", the default) or `night` ("Night desk"); `html[data-theme]` is `day` or `night` for `art.css`. Set by `ui/core.js` `applyPrefs()` from `localStorage['allpol.ui.prefs']` (`{motion, theme, gm, gmChosen, collapsed, lastSlot, seenIntro, look}`); chosen in Settings (`ui/screens/settings.js` line 30). Night changes only the chrome tokens and the stock papers; the studio is the same in both. The look is a viewer preference, not the game's time of day. Season is used only to pick the hill plate. There is no sound or volume key in the preferences.

### 4.4 Fonts

One Google Fonts stylesheet request in `index.html` for four families (Archivo variable width 62 to 125 and weight 400 to 900; Newsreader with optical size, 400 to 800 and italics; Courier Prime 400 and 700; UnifrakturMaguntia), `display=swap`, with `preconnect` to both Google hosts and a `preload` of one Archivo woff2 by its versioned URL. `tests/art/tokens.test.js` asserts exactly one font request with exactly those four families. On the title screen two font files load (Archivo 90 KB, Newsreader 132 KB); the gallery loads six (433 KB). The fonts are the game's only third-party requests.

### 4.5 First-load weight (measured: `scripts/firstload.mjs`, title screen, Chromium, deviceScaleFactor 1; identical at 1280x800 and 390x844)

| Type | Requests | Bytes | Gzip estimate |
|---|---|---|---|
| JavaScript | 199 | 5,212,548 | 1,730,326 |
| JSON | 34 | 2,308,084 | 363,493 |
| CSS | 12 | 514,381 | 110,863 |
| Fonts (Google, woff2) | 2 | 222,104 | 222,104 |
| Font CSS (Google) | 1 | 6,075 | 756 |
| HTML | 1 | 4,241 | 1,724 |
| Raster images | 0 | 0 | 0 |
| **Total** | **249** | **8,267,433** | **2,429,266** |

By area: `engine/` 107 files 3,560,574 bytes; `data/` 31 files 2,270,406; `art/` 33 files 622,660; `ui/screens/` 16 files 557,367; `ui/styles/` 11 files 441,540; `ui/forum/` 16 files 327,021; `ui/kit/` 22 files 138,568. One request to `/allpol/api/` (the health check, a 404 locally). Network idle after about 1.2 s on localhost. The local server does not compress; the gzip column is computed per file. The live site's `_headers` makes every file revalidate on each load.

The title screen's DOM is 190 nodes with 2 SVGs. Everything is loaded up front: there is no code splitting except the riding map (`map/map.js`, loaded on `#results`).

## 5. Tests that pin the look

Run: `npm run test:art` in `allpol/` (27 s; 331 tests; 329 pass here, 2 fail for want of `sharp`), `npm run test:ui` (Playwright, serial, slow), and `npm run test:api` at the repository root for the server art tests.

| Test | Protects | Verdict |
|---|---|---|
| `tests/art/assets.test.js` (15 tests) | No photographs ship; no `<img>` in a face; raster only in `logos`, `tex`, `gen`; assets 8 MB; art code 640 KB; emblems; map; chamber; nameplates | **Change.** Test 1 forbids what realism needs; budgets re-set; the rest keeps |
| `tests/art/caricature.test.js` (17) | Caricature determinism, skin palette, exaggeration caps, three frames, sig marks | **Retire**, replaced by portrait-assignment tests (deterministic, unique in a game, no generated face on a real id, every file credited) |
| `tests/art/poster.test.js` (2) | Two-ink screenprint poster | **Change** (keep the text-contrast checks) |
| `tests/art/plates.test.js` (11) | Slot mechanics; "the real manifest has no files yet"; every cut draws; wide cuts; night hill | **Change.** Mechanics keep; cut tests retire |
| `tests/art/prompts.test.js` (4) | Prompts = prefix + subject + suffix; `STYLE_VERSION === 1`; no real names; no lettering | **Change** the blocks; the rules keep |
| `tests/art/artgen.test.mjs` (5) | Generator and importer with mock providers; nothing written into the repository; no key printed | **Keep** (new budgets and families). Fails here today |
| `tests/art/grain.test.js` (3) | Grain tiles: size, 3 per cent limit, seamless | **Change.** Fails here today |
| `tests/art/tokens.test.js` (7) | AA for every token pair; `tokens.js` = `print.css`; one font request, four families; no text-shadow | **Change** values; the AA guard keeps |
| `tests/art/partytokens.test.js` (3) | Party colours readable on every ground | **Keep** |
| `tests/art/render.test.js` (20) | Well-formed, escaped markup for every render function; papers, newscast, radio, Hansard | **Change** in places (cartoons, backdrops) |
| `tests/art/board.test.js` (11), `charts.test.js` (7), `meter.test.js` (3), `nameplates.test.js` (5) | Data graphics and nameplates at markup level | **Keep** |
| `tests/art/icons.test.js` (2), `seals.test.js` (2) | One-ink pictograms and seals | **Change** |
| `tests/art/motion.test.js` (4) | `once()`, four sunburst moments, durations, cascade cap | **Change** the burst and durations; `once()` keeps |
| `tests/art/liveart.test.mjs` (3) | Live art client rules | **Keep** |
| `tests/art/gallery.test.mjs` (1) | Gallery at 390 and 1280, both looks: no errors, AA by pixel sampling | **Keep.** The best single guard |
| `tests/ui/contrast.test.mjs` + `_contrast.mjs` | Every screen at AA at 390 and 1280, day and night; no sideways scroll | **Keep** (owner rule). Pixel-samples under images |
| `tests/ui/gallery.test.mjs` | No console errors; no requests beyond Google Fonts | **Keep** |
| `tests/ui/liveart.test.mjs` | Live picture over the drawn cut; silent; never in desk mode | **Change** the fallback assertion |
| `tests/ui/motion.test.mjs` | Reduced motion shows final states; the sunburst never takes a click | **Change** selectors; the guarantee keeps |
| `tests/ui/kit.test.mjs` (13) | One test: "every board has an illustrated poster tile, and the scenes draw" | **Change** that one |
| `tests/ui/papers.test.mjs` (6) | Nameplates fit; columns to the foot; one cartoon at most twice; the newscast never plays by itself | **Keep** (cartoon line follows the decision) |
| `tests/ui/shell.test.mjs` (3) | Test card; nameplate, index, margin, strip; the Wire | **Change** lightly |
| `tests/ui/slice.test.mjs`, `online.test.mjs`, `start.test.mjs`, `backstory.test.mjs` | Whole-game walks, including the likeness step; allowed hosts | **Keep**; builder selectors change |
| `tests/ui/wrap.test.mjs`, `waiting.test.mjs` | Turn in review (uses `.ap-face`); waiting screen | **Change** if restaged |
| `tests/ui/seatbar`, `charts`, `ridingmap`, `partycodes`, `dialog`, `newparty` | Colours, label sizes, map loading, no party codes, the dialog | **Keep** |
| `tests/engine/artslots.test.js` | Engine slot words mirror the server vocabulary | **Keep** |
| `functions-test/art-prompts.test.mjs`, `art.test.mjs`, `art-providers.test.mjs`, `art-store.test.mjs` | Server prompt composition, route, providers, store | **Change** the style strings; the rest keeps |

Each row with its reason is in `artcode.json` under `tests` (42 entries).

## 6. Sound

None. Searched `allpol/` and `functions/` for `AudioContext`, `new Audio(`, `<audio`, `.play()`, `speechSynthesis`, oscillators, vibration and audio file extensions: no match. No audio asset exists. `ui/kit/radio.js` (1,185 bytes) only toggles the on-air lamp and `aria-current` on the caller in focus. `ui/kit/newscast.js` steps slides by keyboard and never autoplays (a test holds this). `art/anim.js` is "Sound-free" by its own header. Preferences have no sound key; Settings has no sound section.

What a sound layer can attach to without new plumbing:

- Route changes: `ui/app.js` `render()` knows the previous and next route name (scene music and ambience).
- The game does not reload between screens (hash routing), so one module-level audio engine survives every render.
- Staged moments: `ui/kit/delight.js` `sunburst()`, `art/anim.js` `animateDivision`, `stampOn`, `revealFrontPage`, `countUp`, `typeOut`; `ui/kit/wire.js` steps; `ui/kit/newscast.js` slides; toasts in `ui/core.js`.
- First gesture: the single delegated `click` listener in `ui/app.js` line 227 and the `keydown` listener at line 274 are the places to unlock audio ("nothing plays before the first tap or key press").
- Preferences: `ui/core.js` `DEFAULT_PREFS` / `setPref` (remembered choice); Settings column "The look" (`ui/screens/settings.js` line 29) for the controls; a mute control also belongs in the shell header tools (`ui/app.js` `shell()`).

## 7. The seams

### 7.1 The smallest set of files a realism overhaul has to change

Faces
- `art/faces.js`: `face()`, `caricature()`, `lookFor()`, the four photo stubs. One function body changes every face in the game.
- `art/builder.js`: `avatarBuilder`, `avatarBuilderHtml`, `posterPreview`. Called from `ui/screens/create.js` (lines 117 to 143, 407, 500) and `ui/screens/people.js` (80 to 83, 241).
- `art/cartoons.js` (heads), `art/chamber.js` line 134 (Speaker), `ui/screens/create.js` (direct `renderCaricature` and `silhouette` calls): the only callers that bypass `face()`.
- `engine/who.js` `whoOf()`: add `prov`/`region` if the chooser needs them (optional).

Pictures
- `art/plates.js` `plate()`: placeholder, formats, families.
- `ui/kit/plate.js` `loadPlates()`: more manifests.
- `assets/plates/manifest.json`, `assets/CREDITS.md`, `tools/art/import.mjs` (`targets`, `encode`, `check`, `LIBRARY_MAX`), `tools/art/prompts.json`.
- `functions/allpol/api/_lib/art/style.js` (and `vocab.js`, `providers.js` `TABLE` for live art).
- `ui/styles/plates.css` (treatments, the 200px cap).

Scene, light and staging
- `ui/kit/scene.js` (`heroScene`, `titlePoster`, `boardTile`, `burstSvg`), `ui/kit/delight.js` (`sunburst`, `enter`), `ui/kit/motion.js` and `ui/styles/motion.css`.
- `ui/app.js`: `boot()` (load manifests, set up audio), `render()` (scene change instead of an `innerHTML` swap with a 160 ms fade), `shell()` (header, backdrop, sound control).
- `index.html`: new stylesheet links, the font link, `theme-color`, the test card, any element that must outlive `#ui-root`.
- New sheets after `ui/styles/motion.css`; token values in `ui/styles/print.css` with `art/tokens.js`.

Sound
- New modules only (for example `ui/kit/sound.js`), plus `ui/core.js` (`DEFAULT_PREFS`), `ui/screens/settings.js`, `ui/app.js` (unlock on first gesture, route hook), `tests/ui/serve.mjs` (MIME types), `assets/CREDITS.md`.

Rules and guards
- `design/STYLE.md` (the rulebook builders are told to read first), `tests/art/assets.test.js`, `tests/art/caricature.test.js`, `tests/art/prompts.test.js`, `tests/art/plates.test.js`, `tests/art/tokens.test.js`.

Screens need few edits for a first pass because they already call `art.face`, `art.plate`, `art.icon`, `art.stamp` and the kit; per-screen staging (election night in `screens/live.js`, 74 KB; the House in `screens/house.js`; convention; swearing-in in the wrap `screens/week.js`; creation in `screens/create.js`) is where the larger edits come later.

### 7.2 Files several builders would collide on

Ranked by how many commits have touched them in this repository (299 commits in all) and by how many strands of this work need them:

| File | Commits | Why it collides |
|---|---|---|
| `ui/app.js` (28 KB) | 44 | boot, render, shell, global listeners: pictures, scenes, sound and the header all land here |
| `index.html` | 16 | stylesheet order, fonts, persistent elements |
| `art/index.js` | 19 | every new art export |
| `ui/core.js` | 12 | preferences, the `art` wrapper, toasts |
| `ui/styles/print.css` + `art/tokens.js` | | the tokens of record, held equal by a test |
| `ui/styles/app.css`, `art/art.css` | 34, 15 | old layers every restyle is tempted to edit; `STYLE.md` says do not |
| `art/gallery.html`, `art/fixtures.js` | 19 | every strand wants a gallery section |
| `assets/plates/manifest.json`, `assets/CREDITS.md` | | every picture and sound adds lines |
| `tests/art/assets.test.js` | 13 | budgets and the no-photograph rule |
| `ui/screens/settings.js` | 13 | look, motion, sound, credits |
| `ui/screens/office.js` (72 KB), `ui/forum/boards.js` (121 KB), `ui/screens/forum.js` (62 KB), `ui/kit/forum.js` | 51, 46, 37, 22 | the busiest screens; any per-screen staging touches them |
| `design/STYLE.md` | | the new direction must be written here once |

A practical split that avoids most collisions: one owner each for (1) `ui/app.js` + `index.html` + `ui/core.js` (the shell integrator), (2) `art/faces.js` + people manifest + builder, (3) `art/plates.js` + picture manifest + tools + server style, (4) new skin sheets + tokens, (5) sound modules, (6) tests and `STYLE.md`. Everyone else adds new files and hands the integrator a short list of lines for the shared files. Manifests and `CREDITS.md` should be generated from per-item files to avoid merge conflicts.

## 8. What did not work, and what was not covered

- `tests/art/artgen.test.mjs` and `tests/art/grain.test.js` fail in this worktree (`Cannot find module 'sharp'`). I did not install anything in the repository.
- I did not run `npm run test:ui` or the server tests; verdicts for those are from reading them.
- I looked at the game in the browser only on the title screen and the art gallery (faces, cartoons). I did not walk the in-game screens; per-screen notes come from the code.
- The count of people generated in a long game (after elections and successions) was not measured; only the start and week 13.
- The usage columns come from static search (`art.X` calls and imports); a few very common names may be over-counted in `usage-raw.json`. The call counts quoted in this report are from the stricter `acalls-raw.json`.
- The gzip figures are per-file estimates, not what the live host serves.
- No port was named in my task; I used an in-process server on a free port and it is closed.
