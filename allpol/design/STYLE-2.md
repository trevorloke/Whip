# AllPol style bible 2: "On the Record"

This replaces `allpol/design/STYLE.md` ("Period Print"). It is the rule book for everything the player sees and hears. Where a rule can be checked by a machine, the test that checks it is named. Section 15 is the reviewer's checklist. Revised on 28 December after two independent reviews; `realism/FINDINGS.md` says what changed and why.

## 0. The idea in four sentences

Everything on screen is a record of a real thing: a photograph of a place, a sheet of paper on a desk, or a television picture. Nothing is drawn unless the drawing is itself a real artefact (a party logo, a printed map, a seating plan, an ink cartoon in a newspaper). Words are always live type on paper, card, brass, leather or a television caption, never on a photograph. The light follows the story: day while the fortnight is planned, the desk lamp from dusk, night while the turn is written, morning when the paper lands.

## 1. Three cameras, four layers

Every screen is seen by exactly one camera.

| Camera | What it is | Where |
|---|---|---|
| Location | A graded photograph of a real place (or a proven plate), with no words | The shot at the top of a screen; the title |
| Desk | The player's desk seen from the chair: sheets, cards and one brass plate lying on green leather | Every screen where the player reads or decides |
| Tube | The live page seen through a 1979 colour television | Newscasts, election night, debates |

Four layers, from the back:

| Layer | Class or node | Tokens |
|---|---|---|
| The stage | `#stage`, `#curtain` (outside `#ui-root`, `aria-hidden`, no pointer events, never touched by `render()`) | none |
| The desk | the page background | `--d-*` (new) |
| The sheet | `.g-chrome`: the page a screen's words sit on. By default the main column of every screen is one bond sheet | `--p-*` |
| Special stocks and the tube | `.g-stock` (newsprint, pink, manila and the rest); `.g-studio` inside `.tube` | `--a-*`, `--s-*` |

Two registers, never mixed: the shot (a photograph with no words) and the sheet (a flat working surface with words). The shot is fixed behind the page in `#stage`; the sheet scrolls over it.

**Shot height** comes from one custom property, `--shot`, set in px at boot and on resize, never from raw `vh` in a style sheet: `min(34svh, 320px)` at 1000 px wide and over, `min(26svh, 220px)` under it, half that on reading screens (thread, person, in-tray), none on long reading (a newspaper page, Hansard). `svh` is used where the browser has it, `vh` otherwise. When a screen's slot has no picture anywhere in its chain, there is no shot at all and the sheet starts at the rail (section 6.3).

The edge between shot and sheet is a solid rail in `#17140F`; a place name or a date may sit on it.

**Margins.** At 1280 the column is at most 760 px and the leather shows either side; above 1500 px a walnut band under 160 px closes each far edge. At 390 the leather is a 10 px border and 14 px between sheets.

## 2. Tokens

Custom-property names of the existing grounds are unchanged (`--p-*`, `--a-*`, `--s-*`); the desk adds `--d-*`. `art/tokens.js` and `ui/styles/print.css` stay equal (`tests/art/tokens.test.js`). `data-look` keeps its two values: `poster` means Daylight, `night` means Lamplight. All ratios below were computed for this document.

### 2.1 The desk

The day surface was chosen by looking at four mock-ups at 1280 and 390 (`realism-work/direction/mock/sheet-1280.png`, `sheet-390.png`): a buff blotter left the page looking like today's cream layout with boxes (sheet against surface 1.27 to 1); green leather made the sheets read as objects.

| Role | Daylight | Lamplight | Contrast on the desk (day / lamp) |
|---|---|---|---|
| desk (green leather; the same leather in shadow by lamp, with a warm pool behind the sheets) | `#1E3A2B` | `#12100C` | |
| label ink | `#F0EADC` | `#F0EADC` | 10.3 / 15.8 |
| gilt label | `#E8CF8A` | `#E2B13C` | 8.1 / 9.6 |
| dim label | `#C9C2B0` | `#BDB5A4` | 7.0 / 9.3 |
| red on the desk | `#FF9086` | `#FF9086` | 5.7 / 8.7 |
| link on the desk | `#A3C0F5` | `#A3C0F5` | 6.7 / 10.3 |

The desk carries labels of at most two lines, never running text. A sheet against the desk is 11.7 to 1 by day and 14.4 by lamp; the floor is 2.5 to 1, measured by pixel.

### 2.2 The sheet (`.g-chrome`) and the stocks (`.g-stock`)

Paper stays light in both looks: a sheet under a lamp is still a light sheet. Ink is always `#1B1A17`.

| Role | Daylight | Lamplight | Ink on it (day / lamp) |
|---|---|---|---|
| sheet (bond) | `#FBF8EF` | `#E6E0D0` | 16.4 / 13.2 |
| sunk well on a sheet | `#EFE9DA` | `#D9D2C0` | 14.4 / 11.5 |
| second ink `#4A453D` | | | 8.9 / 7.2 on the sheet; 7.8 / 6.3 in a well |
| rule `#7A715E` (lines only, never text) | | | 4.5 |
| red `#8F1712` | | | 8.6 / 6.9 on the sheet; 7.5 / 6.1 in a well |
| blue (links) `#1D3F8F` | | | 9.2 / 7.4 |
| green `#1E5B3A` | | | 7.6 / 6.1 |
| gold `#D9A62B` | | | as a fill under ink: 7.8 |

| Stock | Daylight | Lamplight | Ink (day / lamp) | Used for |
|---|---|---|---|---|
| newsprint | `#E9E2CF` | `#DCD4BF` | 13.5 / 11.8 | newspapers, telex roll |
| pink | `#F4C5CC` | `#E8B5BD` | 11.4 / 9.8 | telephone slips, toasts |
| manila | `#E6CF9C` | `#D8C08C` | 11.4 / 9.8 | dossiers, folders |
| canary | `#F1E6A8` | `#E3D896` | 13.8 / 12.0 | second sheets, drafts |
| card | `#EFE6D0` | `#DDD4BE` | 14.0 / 11.8 | card tabs, seat cards, Rolodex, the seating plan |
| carbon | `#2B3A67` with `#FBF8EF` type | same | 10.4 | carbon copies |

**Floors.** Any text: 4.5 to 1 (3 for large type). Running text (the selectors `.ui-prose p`, `.np-body p`, `.hs-body p`, `.ui-letter p`): 7 to 1, enforced by the walker (`tests/ui/_contrast.mjs`). Second ink is not used for running text on pink or manila or in a well by lamplight (5.3, 5.4, 6.3). Red and green are for labels and figures, 16 px or more on pink and manila.

### 2.3 The tube (`.g-studio` inside `.tube`)

The existing `--s-*` values are kept: field `#0F1830`, caption slab `#14246B` with white type (14.1), accent `#F6D64A` (9.8 on the slab). The studio ground exists only inside a `.tube`. The House, the polls and the results leave it.

### 2.4 Materials with words on them

| Material | Face | Words | Contrast | Rule |
|---|---|---|---|---|
| Brass plate | `#C9A24A` to `#B8923F` | cut letters `#1F1606` | 7.4 to 6.1 | Archivo 600, capitals, 13 px or more; at most one on a screen |
| Desk key (ivorine cap) | `#EFE6D0` | `#1B1A17` | 14.0 | every ordinary control |
| Rail | `#17140F` | `#F0EADC`, dim `#B9B09D`, gold `#E2B13C` | 15.3, 8.5, 9.3 | the rail under a shot; the title |

No words are ever set on wood or on a photograph.

### 2.5 Parties

Party tokens are unchanged: Progressive Conservative `#1F4AA0`, Liberal `#CF2A2F`, New Democratic `#EF8B1D`, Social Credit `#26753F`, other `#5D6675`, with their existing on-colours and night variants. A party is shown by its full name, a colour bar and its real logo on a white square. Letter codes are never shown (`tests/ui/partycodes.test.mjs`).

## 3. Light

1. One light, from the upper left. Every shadow falls down and to the right. Declared once: `--lx: -0.42; --ly: -0.91`.
2. Three shadow stacks and no others: `--sh-1` (a sheet lying flat: four stacked shadows, 1 to 12 px), `--sh-2` (a sheet lifted or a stack), `--sh-3` (an object held above the desk, a dialog).
3. The lamp is in the desk, not over it. By lamplight the desk carries a warm radial pool behind the sheets. Nothing lays a gradient, a multiply layer, a vignette or a blend mode over text.
   **The one exception is the tube.** Inside `.tube` the television filter and its three layers do lie over type. There: type is 16 px bold or larger; under 600 px wide the blur is halved; `text-shadow` is allowed on captions (and on `.m-typed` ink) and nowhere else; a pixel check screenshots the filtered frame and compares glyph against ground at 4.5 to 1 on the result; and the setting "Clear picture" removes the filter and layers, on by default under reduced motion (`tests/ui/tube.test.mjs`).
4. Paper texture has an amplitude of at most 3 per cent of luminance (4 for newsprint).
5. The story clock, `storyClock(state)` in `ui/kit/clock.js`, gives `phase` (morning under one third of the fortnight's hours planned, afternoon under two thirds, dusk above, night from End the turn to the morning report), `season` and `weather` (a seeded draw each turn). It reads the state and writes nothing; it books nothing.
6. Four phases, four lights. Morning and afternoon are both Daylight but are not one picture: the stage's grade layer is cool and low in the morning and warm in the afternoon. Dusk and night are Lamplight. The player's setting "Follow the day" (default), "Always daylight" or "Always lamplight" overrides the look; `setPref('light', 'day' | 'lamp')` is also the path tests use to force a look.
7. The light never changes under a page being read: the look flips only on a scene change or at End the turn, with a 400 ms cross-fade (a cut under reduced motion). One exception, confirmed by the lead on 28 December: the player's own desk. When an hour he has just given or taken back moves the story clock into another part of the day, the light on the desk dissolves with it, because he sees what caused it. No other page does this.
8. Outdoors is always a real photograph, at any hour: the Hill by season in daylight, and real dusk, night and winter photographs where the archive has them. The office at dusk and at night looks out through the rendered window, whose view is a real photograph behind the glass. A rendered daylight exterior and a night grade of a day photograph were both tested and both failed.
9. Weather is a live canvas layer and is drawn only when the seeded weather calls for it and the plate on screen carries a matching season tag. Snow is never drawn over a summer photograph.
10. The desk from straight above (batch A23, 28 December). The player's own desk is one modelled scene in four rendered lights, never a layer of colour over one picture: a low cool sun through the bars of a window in the morning, a higher warm one in the afternoon, the lamp and the blue window meeting on the leather at dusk, the lamp alone at night. The light on paper is a second render of the same scene, with a sheet of matt white over the whole desk, so a shadow that crosses the leather goes on across a note. It is the one picture that may lie under type besides the tube, because it is the paper's own ground and not a layer over it, and it is developed for reading: ink on its darkest place keeps 7 to 1 by day and 5 to 1 by lamp (`tests/ui/deskset.test.mjs` measures it). Things on the desk are cut-outs with their own shadow in the alpha, by day and by lamp; a page adds no CSS shadow to them. All of it goes through `ui/kit/deskset.js`; `design/DESK.md` holds its names and measures.

## 4. Materials

Nine procedural tiles, 512 px, tileable, in `assets/tex/`: paper-fine, paper-newsprint, paper-card, paper-kraft, paper-carbon, leather-green, wood-walnut, metal-brass, film-grain. Marble, limestone, oak, baize, book cloth, blotter and the linen mount are not made: paper, type, photographs and plates carry the look, and stone and wood were the least convincing materials in the study.

- Leather is the desk. Wood is only an edge band under 160 px. The tile bands when stretched across a wide field.
- Brass at most once on a screen: the player's plate (title rail aside, in the builder and on the office desk) or the plate on an open file. Boards, headers and lists are typed, not brass.
- Brass reads correctly flat: cut letters in the tested colours. The `#engrave` SVG lighting filter is an enhancement added by the class `html.can-engrave`, which the boot code sets only after a capability and device-scale check. The plate is looked at at device scale 1, 2 and 3.
- Glass is never made in CSS. Three-dimensional objects exist only inside rendered plates.
- Flat sprites are limited to things that lie on paper: a paper clip, a bulldog clip, a staple, a pin, tape, one coffee ring. They never overlap words.
- A stamp impression is live type clipped by an ink mask. It lands in a margin or a reserved box, never across words.

## 5. Type

The four families stay, in one font request: Archivo (labels, keys, brass, television supers), Newsreader (everything meant to be read), Courier Prime (everything typed: memoranda, slips, telex, card tabs, directories), UnifrakturMaguntia (blackletter nameplates of the classic broadsheets only).

- Reading text: 17 px on 27 px; 18 on 28 from 1000 px wide; measure at most 66 characters. Nothing under 12 px anywhere; nothing under 16 px bold inside the tube.
- Running text sits only on a sheet or a stock.
- No text-shadow, no outline, no gradient fill on type, except as section 3 rule 3 allows inside the tube and on typed ink.
- Canadian dates (16 July 1979). English only. Party names written out.

## 6. Pictures

### 6.1 Four treatments and no others

| Treatment | For | How |
|---|---|---|
| Colour slide | places in the shot | one grade for every source: faded blacks, warm highlights, slate-blue shadows; film grain as a live layer at 8 per cent, never baked |
| File print | people | black-and-white, one tone curve, white border; 4:5; 512x640 and 256x320 |
| Halftone | newspaper pictures and byline cuts | baked 85-line screen at exactly twice the column width, shipped as AVIF, never resized by the browser |
| Television | anything on air | the live page under the `#ntsc` filter and three CSS layers; never WebGL |

### 6.2 Sources, in order of preference

1. A real photograph that is public domain, CC0 or CC BY, licence read from the source and recorded. CC BY-SA only where nothing else convinces, counted, and subject to the owner's answer on share-alike; our graded crop of a share-alike photograph is itself offered under that licence, and the record says so.
2. A Blender render, for what it proved: close still lifes under a lamp, and the office window with a real photograph behind the glass.
3. A photograph generated on this machine by an open model, for invented people, generic newspaper scenes, television stills and generic rooms that are not real buildings. No key is needed. Two people look at every one before it ships.

Never: a generated or rendered real, recognisable building; a generated, drawn, retouched or composited real person; a picture made live during play (live art is off for this direction).

A provider key, if the owner ever gives one, would add wide generated plates and cleaner re-runs from the same prompt list. Nothing waits for it.

### 6.3 The slot

`plate(id, opts)` is the only way a picture reaches a screen. The slot list (`assets/plates/manifest.json`, visual) says what each slot is; the file index (`assets/gen/index.json`, art, generated) says which slots have a picture. File names carry a content hash.

- With a file: a `<picture>` with AVIF and one WebP fallback, width and height set, the slot's tint behind it while it loads.
- Without a file: the slot's `fallback`, which may only name the same place or the place the player is truly in; then that slot's own fallback.
- With nothing in the chain: an optional slot (newspaper, ink, cover) shows nothing and the layout sets itself without a picture; a stage slot is not drawn, and the sheet starts at the rail.
- **There is no mount.** A band of texture where a picture should be is a placeholder, and is not allowed. Never a drawing. Never an empty box. Never the wrong building.
- No words made for the game inside a picture. Captions, cutlines and credits are type beneath it.
- Every outside picture carries its credit in type beneath it or on the credits screen, and is in `assets/CREDITS.md`.
- `tests/ui/realism.test.mjs` counts the screens on a fallback or with no shot; the art chain's last batch lists them for the owner.

### 6.4 Which plate a scene shows

The director picks the first plate in the chain that has a file and whose season and hour tags match the story clock.

| Scene | Camera | Plate chain |
|---|---|---|
| title | Location | title-hill-(season or hour of the last save), title-hill (the 4:5 crop under 600 px) |
| builder | Desk | room-mp-office, place-peace-tower |
| hill | Location | by day hill-(season), place-centre-block, place-peace-tower; from dusk hill-dusk or hill-night, else win-dusk or win-night |
| board, thread | Location, small | the board's place plate; none |
| office, messages, people | Desk | by day room-mp-office; from dusk win-dusk or win-night; none |
| newsstand | Location | newsstand-kiosk; none |
| paper | none | no shot |
| broadcast, studio | Tube | the story's still, a tube still, the colour slab |
| house | Location | place-commons, place-foyer, place-centre-block; none |
| question-period | Location, fixed frame | place-commons-gov, -opp, -chair by speaker; place-commons; none (the Hansard sheet alone) |
| division | Location | event-division-lobby, place-foyer, place-commons |
| campaign, travel | Location | region-(region), event-campaign-bus; none |
| election-night | Tube | event-election-night (the room, for the pull-back); the frame alone |
| convention | Location | event-convention-hall; none |
| institution | Location | the institution's photograph; none |
| oath | Location, then Desk | oath-rideau-hall, inst-rideau-hall; oath-register |
| wait | Desk | win-night, win-dusk, hill-night |
| review | Desk | win-morning, room-mp-office, hill-(season) |
| ending | Location | place-peace-tower |
| settings | keeps the plate of the scene before it | |

## 7. People

1. A face is shown only as a photographic print the game truly holds, at 96 px or larger.
2. **Lists treat everyone alike.** In every list, thread and row a person is the same typed card tab (initials in Courier Prime on card stock, a 4 px party edge). No list shows a print, so a person with a print and a person without are never side by side.
3. **A role decides whether a file holds a print; being real or invented never does.**
   - Hold a print: the player; staff, aides, organisers and riding officers (a personnel file); press and broadcasters (a press pass, a byline cut, an on-air still); lobbyists and local notables (a clipping).
   - Hold none by default: holders of and candidates for public office, real or invented. Members, senators, ministers, leaders, premiers, mayors, officials.
   - This works because every real person in the game is a politician or an official, and every invented person who is not one is staff, press, a lobbyist or a notable. An invented member has no print for the same reason a real one has none.
4. A print appears in six places only: the person's own file, the builder, the campaign poster, a newspaper cut, a television still, an obituary.
5. **A file with no print is complete.** It has the name on a brass plate, the typed Guide entry (riding or office, party bar and logo, first elected, offices held), the riding on a small printed map, the seat ringed on the printed seating plan, and clippings from the game's own papers. Nothing marks a missing photograph: no frame, no line. The words "No photograph on file" appear nowhere.
6. **The player** chooses "Your photograph" in the builder from a contact sheet of forty prints. If the library is absent or switched off, that step is not there.
7. **Real people** (every `npc_` id): never generated, drawn, retouched or composited. Genuine archive photographs are a separate layer, `assets/people/index.json`, built and off. The photographs are held outside the repository until the owner says yes, because every branch is publicly previewed.
8. **One owner switch, "members' photographs", off by default.** On: a real office-holder shows a genuine archive print where one is held, and an invented office-holder shows a library print.
9. Matching is fixed in `art/people.js`: never a library portrait for an `npc_` id; a bespoke portrait for each authored invented person; for generated people, by sex and age band, then a stable hash of seed and id, unique within a game; the assignment is stored once in the save. Gender "?" gives no print; an empty cell gives no print; a failed load gives the name object. A print never ages: it is the photograph taken when the file was opened.
10. The library has its own flag. It is on only when every portrait carries two recorded reviews, and the owner sees the contact sheet of all faces before anything goes to main.
11. In a newspaper a person without a print gets no head shot. On television a real person is a lower-third super (name, office, party bar) or a "VOICE OF" card; the newsreader is an invented broadcaster's still where the library holds one. There is no drawn anchor.
12. In a thread the author line is the Hansard form: name, riding, party bar and logo.
13. Nothing in the game says a person is invented, generated or historical.

**The limit, stated plainly:** under the owner's rules most real figures cannot have a face. All 307 real people are office-holders; there is no generated likeness, and open photographs exist for few. The census (art batches A6 and A12) will say for how many. That is the owner's decision to revisit.

## 8. Controls, inputs and objects

Every control is one of five kinds.

| Kind | Looks like | Used for |
|---|---|---|
| Desk key | an ivorine key cap with a 1 px bezel and `--sh-1` | every ordinary action |
| Paper action | typed, underlined words on the sheet | links and actions inside a document |
| Stamp | a rubber-stamp impression in a reserved box | acts that commit a paper: file, sign, hire |
| The red act | one red leather tab | End the turn, and nothing else on any screen |
| Input object | see below | anything the player enters or chooses |

**Inputs are objects, not form fields.** Each keeps its native element, its label, its keyboard behaviour and a 44 px target; only its look is an object.

| Input | Object |
|---|---|
| text | a typed entry on a ruled line of the sheet (Courier Prime, no box) |
| one of several | an option ringed in pencil, or a card laid on the desk |
| on or off | a pencilled tick in a printed square |
| several steps | the tabbed pages of one file |
| a range | a thumbwheel |

No native-looking select, radio, check box or range control is visible on any screen (`tests/ui/realism.test.mjs`, `inputs.test.mjs`).

- Every target is at least 44 by 44 px at 390. No control is a picture alone. No icon stands for a word.
- Press: within 100 ms the control moves 1 px down and its shadow collapses. Focus: a 2 px ring, visible in both looks.
- A control that cannot be used is absent or says why in type beside it. There are no dead buttons.
- Keyboard focus survives a same-page redraw.
- The object vocabulary: memorandum, pink slip, press release, telex roll, Hansard, dossier, Rolodex, flap board, diary, newspaper, television, seating plan, nameplate, lobby directory.
- Forums are entries in a printed lobby directory. A board the player's position cannot enter is listed with the reason typed beneath and no link.
- Dialogs are sheets laid on top (`--sh-3`); toasts are pink slips on the rail.

## 9. Data graphics

Each kind is modelled on one real printed thing, mocked and looked at before it is built.

- A chart is ink on ruled graph paper with hand-set labels (or a television graphic inside a tube).
- A map is a two-colour litho map with registration marks.
- A meter is a typed figure with pencil ticks.
- The results board is a split-flap board.
- The seating plan is ink on card, the player's seat ringed in pencil.

No gradient fills, no glows, no rounded pill bars.

## 10. Motion

The old rules "nothing loops", "nothing rises or slides" and "one reveal per screen" are withdrawn. These replace them (`tests/ui/motion.test.mjs`, `tests/art/motion.test.js`):

1. Only `transform`, `opacity` and (inside `#stage` and `.tube`) `filter` animate. Nothing animates layout. Session layout shift stays under 0.05.
2. Looping or ambient motion exists only inside `#stage` and `.tube`: the push-in (1.00 to 1.03 over 20 s, once), weather, grain, television flicker. It pauses when the tab is hidden. `window.__allpolFreeze()` stops it for tests.
3. Objects answer in 100 ms and settle within 240 ms.
4. Five scene transitions, by class, with no View Transitions API. They are built with the screens that use them, not at the end: Stay (same place: none) and Focus pull (a new place) with the director; Carry (an object opens into its page) with the Hill; Cut to air with the tube; the Curtain (End the turn, up to 900 ms) with the turn.
5. Arriving at a new place: the plate is full-bleed for the 400 ms pull, then the sheet rises over it and the shot settles to its strip. As the sheet scrolls over the shot, the shot dims and blurs slightly. Plates rendered in two layers move a few pixels apart on scroll.
6. A staged moment (Question Period, a division, election night, a ballot, the oath, the end of a turn) has a fixed frame that never scrolls by itself and a transport bar with Pause, Next and Skip, always inside the viewport and within thumb reach at 390. Space pauses, the right arrow is Next, Escape is Skip.
7. Motion never takes a click away and never moves a control from under a finger.
8. `once()` is kept: a one-time reveal is not replayed on a redraw.
9. The newscast never starts by itself.
10. At most 40 split-flap cells turn at once.
11. Reduced motion (`html.is-reduced`): every transition is a cut or a 120 ms cross-fade; no push-in, weather, grain drift, flicker, parallax or flip; staged moments become stills advanced with Next. `document.getAnimations()` is empty.

## 11. Sound

### 11.1 Rules

1. Nothing sounds before the first tap or key. Before it there is no audio context and no request for audio code or audio files (`tests/ui/audio.test.mjs`).
2. The player controls it from the first paint: a sound key on the title rail and in the header, and in Settings a volume thumbwheel, a Music switch and a Sound switch. They write the stored preference (`localStorage`, key `allpol.audio.v1` = `{volume, music, sound}`) through `ui/kit/soundpref.js`, which needs no engine. If both switches are off, no context is ever made.
3. Defaults: music and sound on, volume 0.35, under the room tone. It rises to 0.6 only after a person has heard the score and passed it.
4. The unlock happens inside the gesture. `stage.js` creates the context in the handler of pointerup, click, touchend or keydown, sets `navigator.audioSession.type = "playback"` where it exists, calls `resume()`, and keeps listening until the context runs. The engine module is fetched on that first gesture.
5. If audio is blocked or a file is missing, the game carries on with no error. A hidden tab suspends sound.
6. Levels: music -18 LUFS integrated, true peak at or under -1.5 dBTP; stings -16; foreground effects -20; touch effects -26; room tones -30 or lower. Music ducks 6 dB under a foreground effect and 9 dB under a sting, and returns within 1.5 s.
7. Tone: every cue's spectral centroid lies between 1,100 and 2,600 Hz and its 2 to 8 kHz band is no more than 14 dB under its 200 Hz to 2 kHz band; no gap, DC offset, clipping or audible loop seam (`tests/audio/files.test.js`).
8. Statement, then room. A cue states itself once on arrival and then gives way to the room tone. It returns after four minutes in the same scene, or on the next arrival. The title's statement carries through the pull into the builder.
9. Silence is used on purpose: Question Period, the newsstand, newspaper pages and the count of a division have no music; a government's fall is two seconds with every bus muted.
10. Sound never carries information the screen does not show. There is no speech, recorded or synthesised.
11. The score is original to the project, built from source in `tools/audio/`, and written for the samples that are good: piano and strings lead, no exposed solo wind. Cues that were synthesisers in 1979 (a news ident, a results bed) are honest synthesisers. `tests/audio/tune.test.js` checks each tune against a table of well-known openings.
12. A room of people (applause, a crowd, a murmur) is a recording under an accepted licence, or it is absent. Never synthetic voices or clap grains.
13. At most 60 MB of decoded audio is held; the buffers of the scene left are released; stems are mono at 32 kHz.
14. Reduced motion does not change sound. The typewriter sounds on a line break and on send, never on each key.

### 11.2 The event seam

`ui/kit/stage.js` dispatches two document events and nothing else connects the game to its sound or to its plates.

**`allpol:scene`, 27 names:** title, builder, hill, board, thread, office, messages, people, newsstand, paper, broadcast, polls, house, question-period, division, campaign, travel, election-night, results, convention, institution, studio, oath, wait, review, ending, settings.

**Route to scene** (every key of `ROUTES` must map; `tests/art/stage.test.js`):

| Routes | Scene |
|---|---|
| title | title |
| zero, new | builder (dispatched only once a name is typed; until then the scene stays title) |
| index, unread, search | hill |
| board | board |
| thread, compose | thread |
| office, intray | office |
| pm, talk | messages |
| person, rolodex, career, cabinet, leader, party | people |
| news | newsstand; paper when a page is open; broadcast when the set is on |
| papers | paper |
| polls, pulse | polls |
| house, chamber | house |
| qp | question-period |
| vote | division |
| campaign, nomination, seat, by, race | campaign (travel when a trip abroad is open) |
| night | election-night |
| results | results |
| convention | convention |
| civic, senate | institution |
| live | broadcast (the hub); studio for a debate |
| wrap | review |
| ff | wait |
| end | ending |
| settings | settings |
| any other key of `ROUTES` | must be added here in the same commit |

The swearing-in dispatches `oath` from its own sequence; the wait dispatches `wait` from End the turn.

**Detail schema.** `{route, place, phase, season, weather, region, progress, own, won}`. `place` is the board or institution id. `stage.js` fills `phase`, `season` and `weather` from the story clock; screens fill the rest.

**Scene identity.** `render()` calls `stage.scene()` on every redraw. An event is dispatched only when name + place + phase differ from the last one sent.

**`allpol:moment`, 42 names:** press, open-sheet, close-sheet, page-turn, denied, post-sent, draft-saved, aide-read, message-sent, message-in, call-pickup, call-end, typing, hear, shame, plan-set, plan-cleared, stamp, filed, hired, turn-commit, turn-stage, turn-ready, turn-next, paper-lands, wire-urgent, on-air, bells, count-tick, division-result, order, seat-called, declared, sworn, leader, government-falls, milestone, death, lamp-on, lamp-off, cut-to-air, cut-from-air.

**Audio interface.** `stage.registerAudio({state(): {volume, music, sound, running}, setVolume, setMusic, setSound})`; `stage` then dispatches `allpol:audio-ready`, and a change of preference dispatches `allpol:audio-pref`.

Names are added only in `stage.js` and its two vocabulary tests, in one commit.

### 11.3 What plays where

Twelve cues. Those marked * wait for the listening gate.

| Scene | Music | Room |
|---|---|---|
| title | hill-1979, once | hill outdoor |
| builder | wellington-street, once a name is typed | office by day |
| hill, board, thread, office, messages, people, polls, institution | wellington-street by day; desk-at-night from lamp-on | hill outdoor, or the office bed by `place` and season (clock, radiator, street through glass, rain) |
| newsstand, paper | none | newsroom |
| broadcast, studio | top-of-the-hour (ident), then its bed under the headlines | tube |
| house | order* | chamber |
| question-period | none | chamber; a desk knock and, if a recording was found, a murmur on hear and shame |
| division | the-bells until the first count-tick; then none; then the sting of victory* or defeat* | chamber |
| campaign, travel | wellington-street | hall at rallies, if recorded |
| election-night | the-count, stems rising with seats called; a sting for the player's riding | tube and hall |
| results | victory* or defeat* | office |
| convention | the-count's low stem under the ballot; a sting on the result | hall |
| oath | none; pen, shutters | a quiet room |
| wait | night-shift*, stems joining with progress | office by night and the teletype |
| review | first-light*, then wellington-street | office by day |
| ending | victory*, defeat* or in-memoriam* | office by night |

Every cue and effect is listed in `assets.json`.

## 12. Layout and phones

- Phones are designed first at 390 by 844; 1280 by 800 is the second target. No sideways scroll at either.
- At 390 the shot is at most 220 px and the first control of the sheet is inside the first viewport.
- Sticky bars (the transport, the live keys) never cover content: the page reserves their height.
- A newspaper page at 390 is one clipped column under its nameplate.
- Hover is never the only way to anything.

## 13. Budgets

| What | Limit |
|---|---|
| First load (title, cold) | measured in V0 and pinned; V0 to V5 may add at most the 14 counted files; from V6 under today's figure |
| First-load raster | 150 kB at any viewport (the 1280 plate and three tiles; the 1920 plate comes after load) |
| Audio before the first gesture | 0 bytes |
| New pictures on an ordinary screen | 250 kB |
| A newspaper page | 200 kB |
| A staged moment | 1 MB, fetched during the beat before it |
| A stage plate | 140 kB at 1920, 70 kB at 1280, 24 kB at 640 |
| A file print | 14 kB at 512, 6 kB at 256 |
| A music cue | 1.6 MB; one fetched at a time |
| Decoded audio in memory | 60 MB |
| Library | assets 58 MB: pictures 30, textures 0.7, music 23, effects 3 |
| Repository | no tracked file over 2 MB outside assets, none over 20 MB; no wav, sf2, blend, safetensors, bin, ckpt |
| Art code | 480 kB from V6 |
| Tap to feedback | 100 ms |
| Route change to drawn (390, 4x throttle) | 250 ms; index 350 ms and under 2,500 nodes |
| Browser test suite | 20 minutes; over that, per-family tests move to a nightly run |

## 14. Files and seams

- Two new sheets load after `motion.css`: `stage.css`, `material.css` (with the input kit). Eleven family sheets are loaded on demand by `ui/kit/sheets.js`: hill, builder, deskwork, file, newsprint, tube, bench, turn, night, hall, oath. Class prefixes: `st-` stage, `m-` material, `k-` controls and inputs, `tube` television; the old `pr-`, `pl-`, `sb-`, `np-` stay.
- `app.css` and `art.css` are never rewritten wholesale.
- The slot list belongs to the visual chain; the file index, textures, portraits, people layer and credits belong to the art chain; `ui/audio/` and `assets/audio/` belong to the audio chain. Nobody edits `engine/` or `functions/` except the one art batch that rewrites the server's prompt style. The seams are in `batches.json`.
- Every asset has one item record beside it; `assets/CREDITS.md` and `assets/credits.json` are generated from the records, in groups, with share-alike counted and generated pictures named as what they are.
- Live art is off (`ART_LIVE = "off"`; `plate()` ignores the live resolver).
- Fonts come from Google Fonts in one request; every other byte is served from the game's own host.

## 15. The reviewer's checklist

A change fails review if any answer is no.

1. Is every picture a photograph, a proven plate or a real printed artefact, with no drawn cut, poster face, caricature or sticker icon? (`realism.test.mjs`)
2. Does every picture slot show a picture or nothing, with no mount, no empty box and no wrong building?
3. Is every word live type on paper, card, brass, leather, a key or a television caption, and none on a photograph?
4. Does all text pass 4.5 to 1, and running text 7 to 1, at 390 and 1280 in both looks, with the look asserted at every stop? (`contrast.test.mjs`)
5. Does a sheet stand off the desk by at least 2.5 to 1 in both looks?
6. Is reading text 17 px or more with a measure of at most 66 characters, nothing under 12 px, nothing under 16 px bold in the tube?
7. Do all shadows fall down and to the right, from one of the three stacks, with nothing laid over text outside the tube?
8. Is there at most one brass plate on the screen, and does it read without its filter?
9. Does every list show the same card tab for everyone, with no print in any list? (`people.test.js`, `people.test.mjs`)
10. Does a print appear only where the role rule allows, never a library portrait on a real person, and is a file without a print complete with no mention of a photograph?
11. Is the people layer off and empty in the repository, and has every library portrait two recorded reviews?
12. Does every outside picture and sound have author, source, licence, the licence of our file and changes in `assets/CREDITS.md` and on the credits screen? (`credits.test.js`, `credits.test.mjs`)
13. Is every control one of the five kinds, at least 44 px, with press feedback and a focus ring, not dead, and is no native-looking form control visible?
14. Is there exactly one red control on the screen, and is it End the turn?
15. Does motion use only transform, opacity and stage filters; loop only in the stage and the tube; and stop entirely under reduced motion? (`motion.test.mjs`)
16. Does every staged moment have Pause, Next and Skip inside the viewport at 390?
17. Is the game silent, with no audio context and no audio request, until the first tap or key? Is the sound key there from the first paint, working and remembered? (`audio.test.mjs`)
18. Do audio files meet their loudness, peak, tone, length and size targets? (`tests/audio/files.test.js`)
19. Is the first load no heavier than the budget, with no page error, no failed request and no sideways scroll? (`budget.test.mjs`)
20. Are the words LIVE, ONLINE, AI and any party letter code absent? Are dates Canadian and the text English?
21. Does nothing remind the player that the story is invented, and does the game book nothing for the player?
22. Are forums shown only where the player's position may enter?
23. Is no forbidden binary tracked, and is the commit on the branch `realism`, with nothing on main? (`hygiene.test.js`)
