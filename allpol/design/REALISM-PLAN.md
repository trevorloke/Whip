# AllPol realism: the direction and the plan

> **28 December:** `GAME-DIRECTION.md` is the direction of the game now. The screen batches V4 to V15 below are folded into it (its section D). The look, the art batches, the sound batches and `STYLE-2.md` stand as they are.

Written by the lead art director on 27 December and revised on 28 December after two independent reviews (51 findings), the news that pictures can be generated on this machine without a key, and the note on how the build machine is shared. Companion files: `STYLE-2.md` (the rules), `realism/assets.json` (every picture, portrait, cue and effect), `realism/batches.json` (the build, with a lane and a test line for every batch), `realism/FINDINGS.md` (each finding and what was done about it).

## 1. The direction: "On the Record"

Everything the player sees is a record of a real thing.

- **A place is a photograph.** A real, credited photograph of the real place, at every hour the archive can supply. The office at dusk and at night looks out through a window at the real Hill.
- **Work is paper on a desk.** Memoranda, slips, files, newspapers and Hansard are live type on real stocks, lying on green leather, with one light from the upper left: daylight by day, a lamp from dusk.
- **Anything broadcast is a television picture.** The live page seen through a 1979 colour tube.
- **A person is a file.** Everyone is the same typed card in a list. A file holds a photograph when the person's role would put one there: your own, your staff's, the press gallery's. Members and ministers, real or invented, have a typed Guide entry.
- **The light follows the story.** Morning, afternoon, dusk as the fortnight's hours are planned; night when the turn ends; morning when the paper lands.
- **It has a score.** Original music, piano and strings, that states itself and then gives way to the sound of the room.

Nothing is drawn, except things that are drawn in the real world: the four party logos, a printed map, the printed seating plan of the House and, if a trial passes, an ink cartoon in a newspaper.

## 2. What this rests on, and what I looked at

I read the owner's notes (27 December, 14 December, rules 30 to 36), the current style bible, the six research reports, the three proposals, the two reviews, and the two new notes (`localgen.md`, `machine.md`) in full.

Looked at for this revision:

- **The two local-generation sheets.** The four faces pass as photographs. Two of four miss their brief (the "52-year-old man" is a young long-haired person; a hair bow nobody asked for), and they look modern until treated. Usable only with a shorter recipe, the file-print treatment and a strict reject pass.
- **The lit-desk demonstration** (`proto/render/shots/demo_light_1280.png`): green leather with white sheets reads as objects on a desk; the wood and the glass paperweight do not convince.
- **A new mock-up of the day surface**, made for this revision: the index at 1280 and 390 on four surfaces (`direction/mock/sheet-1280.png`, `sheet-390.png`). The buff blotter of the first plan looks like today's cream page with boxes. Green leather is the surface chosen. Oak reads as a pattern.
- **The code**, to check the reviewers' claims: the look preference, the contrast walker, the importers of `juice.js` and the cartoon catalogue, the asset test, the deploy settings and headers. Every claim I checked was right.

Not done: I did not run the game or its tests. Nobody has heard a note of the music. The four mock-ups of what ships by default that the review asked for (a real person's file, an invented aide's file, the index by day in the game itself, Question Period) are not made yet; batch V1b makes them from the real game. Only Chromium has been used anywhere.

## 3. One direction from three proposals

**The spine is the cinema proposal ("On Location, On Air").** `render()` replaces the whole page on every action, so anything that must persist (a backdrop, a transition, sound) lives outside it: a `#stage` layer, a director that listens to one event seam, a story clock, and shot lists for the big moments.

**Grafted from the material proposal ("Under the Lamp"):** one light and three shadow stacks; two registers never mixed (a shot with no words, a sheet with words); the lamp in the surface, never over text; controls that belong to objects; margins of real material either side of the column.

**Grafted from the photograph proposal ("The Photographed World"):** real, credited photographs for places; text never on a photograph; one file-print treatment for portraits; baked halftones; the card-file system for people; music that states itself and then yields.

**Rejected, with the reason:**

| Rejected | Why |
|---|---|
| No outside pictures at all | The rendered Hill in daylight does not convince; the real photograph does. |
| Rendered or graded night exteriors | A night grade of a day photograph is an underexposed day. Real dusk and night photographs are searched for; the office looks through a window. |
| A buff blotter as the day surface (my first plan) | Sheet against surface was 1.27 to 1: today's page with a texture. Green leather gives 11.7 to 1. |
| A material mount where a picture is missing (my first plan) | A band of linen or limestone is a placeholder. A slot now shows a picture or nothing. |
| Thirty-nine scripted Blender scenes (my first plan) | Only the lamp-lit desk nearly passes. Blender is kept for close still lifes and the window; about a dozen plates. |
| Brass door plates for boards and a brass header on every screen | Theme-park kitsch, and a rendering risk on iPhone. Brass once a screen at most. |
| "No photograph on file" | It reads as a missing asset on nine files in ten. A file with no print is complete and says nothing. |
| Faces by whether a person is invented | It tells the player who is invented. Faces go by role. |
| Photograph thumbnails in lists | Lists treat everyone alike: one typed tab. |
| Waiting for a provider key | Not needed: the local model makes portraits and newspaper pictures now. |
| Live art made by the server during play | Nobody reviews a live picture. It is off. |
| A lamp or vignette layer over the page; CSS glass; WebGL television; baked grain; the View Transitions API | Each failed in a prototype or a measurement. |
| A code-drawn editorial cartoon | It caricatured real people. It returns only as an ink drawing of objects, if a one-hour trial passes. |
| The 13 wire-service portraits | Their public-domain status holds in the United States only. |
| Twenty-two cues with exposed solo horn | The one finished theme measures muffled. Twelve cues, piano-led; synthesisers where 1979 used them. |
| Music under Question Period | The room carries that scene. |

## 4. The decisions

1. **Three cameras:** Location, Desk, Tube. A screen is a shot above a sheet; the shot's height is a pixel value set at boot.
2. **A persistent stage.** `#stage` and `#curtain` outside `#ui-root`; `render()` is untouched.
3. **One event seam.** `ui/kit/stage.js` dispatches `allpol:scene` (27 names, a route table, de-duplicated) and `allpol:moment` (42 names). The director and the audio engine listen to it and to nothing else.
4. **Paper on green leather.** The main column of every screen is a sheet by default, so all words sit on light paper in both looks. The desk is dark in both looks: lit leather by day, leather in shadow with a lamp pool by night.
5. **The light follows the story.** Four phases; morning and afternoon differ by grade. The look flips only on a scene change or at End the turn. Tests can force either look, and the readable-text guard asserts which look it measured.
6. **Lists treat everyone alike.** One typed card tab, never a face.
7. **Faces by role.** The player, staff, press and local people hold file prints, made on this machine. Office-holders, real or invented, hold none by default.
8. **Real people.** No generated, drawn or altered likeness, ever. Genuine archive photographs are a separate layer, built and off; the photographs stay outside the repository because every branch is publicly previewed. A census of all 307 goes to the owner.
9. **A slot shows a picture or nothing.** File, then a fallback of the same place, then no shot. No mount, no drawing, no empty box, no wrong building.
10. **A real building is only ever a real photograph.** That includes the Commons chamber: finding its photograph is the archive lane's first job.
11. **Television:** captions, stills and supers; an invented newsreader's still where the library holds one; a readable-type floor and a "Clear picture" setting.
12. **Big moments are staged in a fixed frame** with Pause, Next and Skip always in reach, and stills under reduced motion. Five are acceptance scenes (section 6).
13. **Five kinds of control,** the fifth being inputs as objects: nothing looks like a web form.
14. **Sound** is silent until the first tap or key, starts inside that gesture so it works on an iPhone, has a sound key from the first paint, and ships quiet (35 per cent) until a person has heard the score.
15. **Live art is off.** Credits are generated from one record per asset, in six licence classes, and shown in the game.

## 5. Screen by screen

Route names are those in `ui/app.js`. The last column is the batch.

| Screen (route) | Camera | Becomes | Batch |
|---|---|---|---|
| Title (`#title`), home menu and saves | Location | The Hill photograph full bleed with a slow push-in, chosen by the season and hour of the last save where the archive has it; a solid rail with the wordmark, the keys and a sound key. | V2 |
| Builder (`#zero`, `#new`) | Desk | A personnel file whose tabbed pages are the steps. The brass plate takes your name as you type. Typed position cards. "Your photograph": a contact sheet of forty prints. A typeset poster. | V5 |
| The Hill (`#index`), unread, search | Location | The Hill by season and hour; the order of the day as a typed memorandum; boards as a printed lobby directory; under 2,500 nodes. | V4 |
| Board, thread, compose | Location (small), Desk | The board's photograph; posts as sheets with a Hansard author line and card tab; compose is a sheet in a typewriter. | V4 |
| Office (`#office`), end-of-turn review | Desk | The desk plate; a diary pencilled in by the player only; typed figures; the red tab. | V7 |
| In-tray, staff, aides | Desk | A stack of sheets; an establishment list; personnel files with prints; standing instructions ringed in pencil. | V7 |
| Messages (`#pm`, `#talk`), new message | Desk | Pink slips and typed letters; the telephone rings. | V7 |
| A person (`#person`) | Desk | A manila dossier: plate, Guide entry, riding map, seat on the plan, clippings; a print by role. | V8 |
| Rolodex, career, cabinet, leader, party, party application | Desk | Typed cards, record sheets, seat cards in order of precedence; real logos; no prints in lists. | V8 |
| Newsstand (`#news`), Wire page, Gallery gossip, Hansard page | Location or none | Folded papers on the desk; a telex roll; a typed carbon; Hansard as printed. | V9 |
| Newspaper page, magazine | Desk, no shot | Newsprint; a halftone on the lead by subject; byline cuts; all-type only as the fallback; the paper lands with a drop and a thump. | V9 |
| Newscast, radio, live hub (`#live`) | Tube | The live page under the television filter; a fixed transport; never plays by itself; a typed schedule. | V10 |
| Polls (`#polls`, `#pulse`) | Desk | A pollster's report: ink on ruled graph paper. | V10 |
| The House (`#house`, `#chamber`) | Location | The chamber photograph; Hansard and the order paper; the printed seating plan. | V11 |
| Question Period (`#qp`) | Location, fixed frame | The shot cuts between government side, opposition side and the Chair as speakers change; Hansard set as it is spoken. | V11 |
| A division (`#vote`) | fixed frame | Bells, the plan filling, a tellers' count, a stamped result. A government falling: two seconds of stillness and silence. | V11 |
| End of turn, the wait, the whip's count, fast-forward (`#ff`) | Desk | Feedback in 100 ms; the curtain; the night window; the telex roll printing real progress; a tellers' sheet for the count. | V12 |
| The morning and the turn report (`#wrap`) | Desk | The paper lands; a typed brief of at most three sheets with a typed ledger, in place of a 6,000 px page. | V12 |
| Election night (`#night`), by-election night | Tube, fixed frame | One broadcast frame on a clock, a split-flap board, your riding as a cut-in, then a pull-back into the room. | V13 |
| Leaders' debate | Tube | Supers and a running order; the verdict in the next morning's paper. | V13 |
| Campaign, nomination, seat, by-election, race | Location | Region photographs; a typed itinerary; a two-colour printed map. | V13 |
| Results (`#results`) | Desk | A newspaper extra. | V13 |
| Convention (`#convention`): calendar, bidding, resolutions, attending, the floor, the plenary, the count | Location, fixed frame | A circular; sealed bids as cards; a resolutions book; a delegate's pass; the hall; ballots counted on a sheet. | V14a |
| Swearing-in | Location then Desk | Five frames: Rideau Hall, the register, the oath card, the signature, the shutters. | V14b |
| Institutions, Senate, their reference threads | Location | Photographs; letterheads; typed reference sheets. | V14b |
| Obituary, ending (`#end`) | Desk | The obituary page; a last front page; the credits. | V14b |
| Settings, dialogs, toasts, the More menu | keeps the last plate | Light, Sound, Clear picture, Credits; sheets laid on top; pink slips; an index card. | V2, V3 |

## 6. Five acceptance scenes

These are the moments the owner named or will judge first. Each gets one named plate proven before its batch starts, and stills at 390 and 1280 in both looks in that batch's report and in the final one.

| Scene | What makes it land | Plate | Batches |
|---|---|---|---|
| 1. The first ten seconds | A real photograph, a push-in, the theme on the first tap, a focus pull to the desk | title-hill (in hand as a preview) | V2, A2, AU1 |
| 2. End of turn to the morning paper | The curtain, the lamp, the wire through the night, a front page with a picture landing with a thump | the window, remade; a halftone pool | V12, V9, A9, A13 |
| 3. Election night | One fixed frame, a split-flap board, your riding cut in, the pull-back | the television in its room | V13, V10, A15 |
| 4. The House | A photograph of the chamber; Question Period that cuts between sides; a division that plays out | the chamber photograph, to find | V11, A4 |
| 5. A convention ballot and a swearing-in | A counted ballot; five frames at Rideau Hall | a hall; Rideau Hall, to find | V14a, V14b, A4, A17 |

If a plate is not found or does not convince, the scene still works: it has no shot and the staging carries it. The report will say so.

## 7. Pictures: what is made on this machine now, and what a key would add

Nothing waits for a key.

| | On this machine now | Better with a key later |
|---|---|---|
| Places (58 slots) | Real photographs. Seven are in hand as previews, cut from three photographs. The rest are licence-checked candidates or still to find, at ten requests a minute. | no change: a real building is only a real photograph |
| Desk and window plates (12) | Blender: the proven desk, the window remade with a real photograph behind the glass, one new scene (the television room), still lifes | |
| Portraits (161) | Local model: 25 bespoke, a player set of 40, a pool of 96. About 350 generations at 35 to 42 seconds: about four hours of the render lock over three batches. Two reviews of every face. | cleaner re-runs from the same prompts |
| Newspaper and television pictures (up to 52) | Local model at 512 px, then the halftone screen or the television filter, which hide its flaws | the same |
| Generic rooms (16 slots) | A trial: generated at 512 px for small use, or one Blender scene. Kept only if it convinces. Wide generated plates only if a trial of a wider model passes. | wide 1920 px plates |
| Ink drawings (7) | A one-hour trial; all seven or none | the better route for these |
| Materials | nine procedural tiles | |
| Real people | no photograph in the repository; a census of 307 for the owner | no change: never generated |

**What each scene shows as the build goes on:**

| Scene | After V1b and A2 | After A4 and A9 | At the end |
|---|---|---|---|
| Title | the Hill, summer day | plus dusk, night, autumn, winter if found | by season and hour of the save |
| Hill by day | the summer photograph | by season if found | by season |
| Hill, office from dusk | the day photograph under the lamp grade | a real dusk or night photograph, or the window | the same |
| Office by day | no shot (sheets on leather) | the desk plate | the desk plate |
| The House | the Centre Block | the chamber if found, else the foyer | the same |
| Senate | the Senate photograph | | |
| Institutions, regions | no shot | no shot | photographs where found (A8, A10) |
| Newspapers | all-type | all-type | a halftone on most leads (A10, A13) |
| People | card tabs and name objects | prints for authored press and the player (A5, A7) | prints for all who hold one by role (A11) |

The generation recipe (short prompt, age and sex first and twice, a negative prompt, safetensors only, bfloat16) is in `assets.json`; batch A3 picks the model and settings by measurement before any library is built.

**With no generated picture at all the game still works:** photographs, plates and materials carry it. People are card tabs and complete files without prints, the builder has no photograph step, and newspapers set themselves all-type. **With a key** the same prompt list is ready to run in the provider's form (`tools/art/prompts.json`, written in A14), for wide rooms and cleaner re-runs.

## 8. Faces: the answer, and its limit

All 307 real people in the game are politicians or officials. Every invented person who is not one is staff, press, a lobbyist or a local notable. So one rule gives faces without revealing who is invented: **a role decides whether a file holds a print.**

- The player chooses a photograph in the builder.
- Your staff and aides have prints in their personnel files; reporters and broadcasters have press-pass prints, byline cuts and on-air stills; local people have clippings.
- Members, ministers, leaders and premiers, real or invented, have a complete file with no photograph and no mention of one.
- No list shows a print.

The limit, plainly: the Prime Minister, every party leader and every member in the House has no face in the default game. Under the owner's rules that cannot be otherwise: a real person is never generated, and open photographs exist for few. The earlier search was a rate-limited sample of 60. Batches A6 and A12 run a census of all 307 and put a count and a contact sheet in front of the owner. One switch, "members' photographs", then turns on genuine prints for real office-holders and library prints for invented ones together.

## 9. Music and sound

- **Score:** 12 cues in 18 files, about 21 minutes of files. Written for the samples that are good: the 16-layer piano leads, strings carry, brass only inside chords. The news ident, the division bells and the election count are honest synthesisers.
- **The first theme is re-voiced.** As rendered it is on level and muffled (centroid 743 Hz). Every cue must now pass a tonal check as well as loudness, and a check that its tune does not follow a well-known one.
- **A listening gate.** After three cues a page (`design/realism/listen.html`) plays them with ten questions. The remaining orchestral cues (AU6, AU7) are not written until a person has listened. Until then the game ships music at 35 per cent.
- **Effects:** 47. Machines and paper are synthesised, which works. A room of people is a recording or is absent: the search for applause, a crowd, a murmur and footsteps is in the first effects batch, not the last.
- **Engine:** the context is made inside the first gesture and resumed on later ones until it runs, so an iPhone is not left silent. A sound key is on screen from the first paint. Decoded audio is capped at 60 MB.
- **Honest limits:** nobody has heard any of it. Safari and iPhone are untested unless WebKit can be installed for one smoke run.

## 10. Budgets

- First load: measured and pinned in the first batch; a counted allowance of 14 files until the drawing code is deleted; then under today's. First-load raster 150 kB at any width. No audio before the first gesture.
- Pictures load per screen: 250 kB ordinary, 1 MB for a staged moment.
- Library: 58 MB (pictures 30, textures 0.7, music 23, effects 3).
- Repository: no tracked file over 2 MB outside assets; no model, soundfont, master or scene file tracked; a binary is committed once.
- Speed on a phone at 4x throttle: feedback in 100 ms, a screen in 250 ms, the index in 350 ms.
- Browser tests: 20 minutes at most; the realism checks ride on the contrast walk.

## 11. Three chains, five lanes, and their seams

| Chain | Lanes | Batches |
|---|---|---|
| Visual | alone; then A and B side by side in two checkouts | V0, V1a, V1b, V2, V3 alone; V4 (A) beside V5 (B); V6 alone; A: V9, V10, V12, V13; B: V7, V8, V11, V14a, V14b; V15 alone |
| Art | A1 alone; then an archive lane (bound by the photograph source's ten requests a minute) beside a render-and-generation lane (bound by the render lock); A20 alone | archive: A2, A4, A6, A8, A10, A12, A14. render: A3, A5, A7, A9, A11, A13, A15, A17, A19 |
| Audio | one | AU1 to AU8 |

Lane A and lane B never share a file: each batch has its own screen modules and its own style sheet, and the solo batches make every shared edit first (V0 the page nodes and seams, V3 the kit and the sheets, V6 the split of the live screen and the newspaper test). The art split is safe because records are one file per picture and the generated index and credits are rebuilt, never merged by hand; it needs a second art checkout.

- **Pictures seam.** Visual owns the slot list. Art owns the file index. `plate()` joins them by id. Visual commits the three empty index files in V0 so nothing is ever a failed request.
- **Sound seam.** Visual dispatches two events and owns the stored preference and the unlock; audio listens. Neither imports the other.
- **Credits.** One generator, owned by art, reads every chain's records.
- **Nobody** edits the engine, the content data or the server, except one art batch that rewrites the server's prompt style.

**The shared machine.** Four processors, one test suite at a time, one render at a time. Twenty batches change game code and run both suites once before pushing (about 6.5 hours of test lock in all); the other 24 run only the tests that cover them and one smoke. Portrait generation and Blender renders are long queued jobs: the pool of 96 alone is about two and a half hours of the render lock. The plan's "two hours a batch" is working time, not a promise that the queue is empty.

## 12. Tests

- **Retired:** the caricature and poster tests.
- **The readable-text guard is changed, not left alone:** it asserts which look it measured at every stop, freezes the stage before it measures, holds running text to 7 to 1, and is updated when the look preference, the sunburst and election night change.
- **Changed:** the tests that forbid photographs and pin cuts, tokens, icons, seals, meters, charts, the board, the chamber, the gouache prompt style, the old motion rules, the cartoon heading; selector updates, including `gaps-b.test.mjs`. Each builder greps the tests for what the batch removes before starting.
- **Kept as they are:** party codes; every engine and content test. The cartoon scene catalogue stays as engine data.
- **New guards:** a ratchet of drawn things still allowed, empty by the end; a slot shows a picture or nothing; no page errors, failed requests or sideways scroll; no native-looking form control; first-load budget; no forbidden binary; the event vocabularies and route table; the role rule, nobody real gets a library portrait, the people layer off and empty; credits complete, in six classes, share-alike counted; picture files valid; the generation recipe (safetensors, token limit, no names); audio files on level and in tone; tunes unlike known ones; silence before a gesture and unlock on a later one; motion rules; focus kept; 44 px targets; one test per staged moment.

## 13. Build order

Forty-four batches: 18 visual, 18 art, 8 audio.

1. **V0** (an hour and a half): seams only. Nothing looks different; all three chains can start.
2. **V1a with A1:** the desk. Every screen becomes paper on green leather.
3. **V1b with A2:** no drawn cut in any picture slot, no drawn face from `face()`; the title and the Hill are photographs.
4. **From the first hour, the render lane:** the portrait recipe (A3), the authored faces (A5), the player's contact sheet (A7).
5. **V2, AU1, AU2:** the first ten seconds with the focus pull; music from the first tap.
6. **V3:** controls and inputs as objects.
7. **V4 beside V5:** the Hill and the builder. **V6:** the drawing code deleted.
8. **Two lanes:** newspapers, tube, the turn, election night beside desk, people, the House, the convention, the oath.
9. **V15, A20, AU8:** verification, the review pass, the mix.

## 14. Risks

1. **Faces.** The default game shows no face for any real politician. The role rule is honest but may still disappoint; the census and the owner's switch are the way forward.
2. **Local portraits.** The test sheet missed two briefs in four and was made with a file format now ruled out. If the recipe cannot reach eleven of sixteen on age and sex, the library is smaller and later.
3. **Archive supply.** Most photographs are not yet viewed. The chamber, dusk, night, winter and Rideau Hall are still to find. A slot without one has no shot, which is honest and plainer.
4. **Share-alike.** Every Hill photograph in hand is CC BY-SA. If the owner says no and no other frame convinces, the title needs a new photograph.
5. **The window render** failed its first look and is remade. If it fails again, dusk and night use a real photograph or the graded day.
6. **Nobody has heard the score.** The gate holds most of it back until someone does.
7. **iPhone.** Sound unlock, the brass filter and the television filter were only ever run in desktop Chromium. Each now has a plain fallback.
8. **The queue.** One test lock and one render lock for five lanes. A late lane waits.
9. **Realism raises expectations.** A few weak pictures among good ones read worse than a consistent cartoon. A20 withdraws anything that does not convince; no shot is better than a bad one.

## 15. Questions for the owner

Each has the default I will use without an answer.

1. **Members' photographs.** Show genuine archive photographs of real politicians where one can be found (and, with them, library faces for invented office-holders)? You will get a census of all 307 and two versions of the same cabinet page. It involves a living person's image, Quebec image rights, faces cropped from group photographs, and real photographs beside invented news; take advice before saying yes. *Default: no. The layer is built, off, and its photographs stay out of the repository.*
2. **The portrait library.** Invented staff, press and the player get generated faces, each reviewed twice. *Default: on in the review build; you see a contact sheet of every face before anything goes to main, and one word turns it off.*
3. **Share-alike photographs.** Your note allows "attribution-style" licences. CC BY-SA also requires our graded crop to be offered under the same licence. *Default: avoid where another frame convinces; otherwise use, count and list them for you.*
4. **Will someone listen to three cues (four minutes) and answer ten questions?** *Default: the rest of the orchestral score is not written; the game ships three cues, the synthesiser pieces and all effects, at 35 per cent.*
5. **Default light: Follow the day?** *Default: yes.*
6. **A contact address for archive requests**, so collection is faster? *Default: no; requests stay anonymous and slow.*
7. **The editorial cartoon** as ink drawings of objects, if the trial passes? *Default: yes, objects only; otherwise the letters column.*
8. **Live art during play.** *Default: off, for good, because nobody reviews a live picture.*
9. **An image key** is no longer needed. It would add wide generated rooms and cleaner re-runs. *Default: none.*
10. **The Library of Parliament** (members' portraits) and the 13 wire-service portraits. *Default: neither is pursued.*

## 16. What is not proven

- No part of this has been built in the game. The stage, the director and the clock exist only as plans; the television filter, the lit paper, the desk render, the grade, the halftone, the audio engine and local generation exist as prototypes outside the game.
- The day surface was chosen from a mock-up, not from the game.
- The portrait recipe is unproven with a safetensors file; wide generated plates are untested.
- No photograph of the Commons chamber, of the Hill at dusk, at night or in snow, or of Rideau Hall is in hand.
- Two of twelve cues exist, in an earlier voicing; 13 of 47 effects exist; nobody has listened.
- Only Chromium has been used. No real phone.
