Status: done

# AU3: the owner's music, chosen by the game to fit the scene

The brief that started this run was titled "Effects one"; the entry in `batches.json` and LEAD.md (06:45) make AU3 this
batch, so this is what was built. Effects are AU4 and AU5. The builder has not heard anything: every statement here is a
number or a rule. The owner heard the thirteen pieces on 28 December 2026 and chose them.

## What landed
- `assets/audio/music/`: the twelve approved files, byte for byte (sha256 table in `tests/audio/files.test.js`), and
  `hill-1979`. `wellington-street` and `desk-at-night` are gone from the files, index, cue table, scores and tests.
- `assets/audio/items/*.json`, written by `tools/audio/approved.py`: maker, year, page, licence with its link, what was
  changed, sha256, `gain_db: -2`, heard and approved. Share-alike cuts carry a notice naming the licence and the file; it is
  in `changes` too, so it prints in `assets/CREDITS.md` and `credits.json`. The index now carries `gain_db`, `ch`, `rate`.
- `tools/audio/approved/`: scores and instrument code of the five approved pieces written here, as they stood. Provenance:
  nothing in the build runs them.
- `ui/audio/music.js`: `createConductor()` (pure, told the time) and `createPlayer()` (two `<audio>` elements into the music
  bus). `RULES` holds every time. History under localStorage `allpol.audio.heard.v1`.
- `ui/audio/cues.js`: `POOLS`, `road(place, night)`, `SCENE`, `MOMENT`, `createCues(home)`. Rooms and effects stay. Stems,
  passes, stings and the ids that will never be written are out. A foreground effect dips the music 9 dB; `division-result`
  and `sworn` take it to nothing for four seconds.
- `ui/audio/engine.js` 16.2 KB; `index.js` reads the home province, riding language and month from the session (read only).
- Budgets as the direction says: piece 2.8 MB, music 23 MB, library 50 MB (`tests/art/assets.test.js`: audio 26 MB).
- `probe()` changed: `music: { on, front, plan, pending, quiet, count }`, `player: { id, at, paused, gain, fading, open, waiting }`.

## For AU4 and AU5
- A file sounds as soon as its id is in the index. Give beds `ch: 1, rate: 32000` in the record: they are then held at that
  rate. The news ident is the effect `top-of-the-hour` (played once on arrival at broadcast or studio, on the sting bus).
- The North plays `room-hill-outdoor`; when there is a wind bed, change the `road` room in `plan()` of `cues.js`.

## Measured
- Music 22,476,994 bytes; largest piece 2,673,798. The twelve: -15.9 to -16.1 LUFS, true peak -1.5 dBTP or lower, no clipped
  sample; every one decodes to its recorded length.
- In Chromium: nothing of sound asked for before a key; then the theme, 0.0 MB decoded. One piece ran on through seven screens
  without a restart. An approved piece under reading reaches the output within 0.1 dB of what it should. Stand-in beds
  pressed the cap: peak 56.5 MB of 60.
- Node walk, 200 changes of scene, three seeds: 45 to 49 pieces in about two and a half hours; no fitting piece cut; same picks again.
- Suites: browser suite 131 of 131. Engine, content, art and audio 931 of 932: the one failure is `tests/art/hygiene.test.js`,
  which was failing before this batch (files over 2 MB in `design/realism/listen2/`, see the last request).

## How the rules were read (say so if you want another reading)
- "Nothing repeats within 20 minutes unless its pool holds nothing else" is taken literally. The day pool has three pieces, so
  after about ten minutes of desk work the room is alone for some ten minutes. More pieces in the pool is the cure.
- A rest is kept across a change of scene, except where the direction says a scene acts at once, and on arrival at a stop.
- `won`, `floor` and the morning after a loss have one piece each, all share-alike. Each has a `spare` (Arena Lights, or
  the waltz), heard only if the recording has to come out.
- "Front on arrival" is 25 seconds in front, then 8 dB down over four.
- The oath waits the four seconds like any scene; the direction lists it under "front" but not among those that act at once.

## Rights
- Keep On Burning, read on 28 December 2026 in a headless browser at https://www.jamendo.com/track/1847159: the page is headed
  LowDown Brass Band; its track data says `licenseCC: ["by","sa"]`, `licenseCCUrl: http://creativecommons.org/licenses/by-sa/3.0`,
  "Written, performed, and produced by LowDown Brass Band". The page's own marks are cc-by and cc-sa. That agrees with the
  archive's copy. The site also advertises paid licences for commercial use: worth a look before the game is sold.
- Still open, and not mine to settle: a written yes from each share-alike act before sale; Dapper Dan's tune in Europe until
  the end of 2028; a shop's question about Prairie highway, which a model made (its record says so).

## Not done
- AU2's day-to-night swap in the real game: V2 has not landed, so no screen moves the light by itself. The swap is tested through
  the seam (`lamp-on`, `lamp-off`, a scene at dusk). Do it when `progress/V2.md` is there.
- No iPhone was tried. The refusal is imitated in Chromium: the first piece may wait for the second tap (see the first request).

## Requests
- VISUAL (`ui/kit/stage.js`): make two `<audio>` elements in the unlock gesture, `play()` and pause them there, and call
  `start(stage, ctx, media)`; the engine already takes them, and an iPhone then plays from the first tap. Send the scene again
  when `region`, `won` or `progress` changes (`same()` compares name, place and phase only).
- VISUAL (screens): `region` on travel and campaign (a province code; `NB-fr`, `ON-fr` for francophone ridings; until then the
  home province answers); `place: 'rally'` or `'tour'`; on a convention `'ballot'`, `'speech'`, `'count'`; `won` on results,
  `declared`, `leader`, `government-falls`; `place: 'call'` on `message-in` for a telephone call.
- ART (`tools/credits`): the music table's "nothing from outside" reads oddly beside a recording; say "recording". Link the
  file named in a share-alike notice. The records carry `credit_line` and `share_alike_notice` for this. The heading
  "Sample sets" now also lists the music model.
- V2 (credits screen): the thirteen with their makers come from `credits.json`, group `music-sound`.
- LEAD: `design/realism/listen2/` holds seven files over 2 MB, which `tests/art/hygiene.test.js` refuses; the approved ones now
  live in `assets/`. `design/realism/listen.html` (round one) links two files that are gone.
