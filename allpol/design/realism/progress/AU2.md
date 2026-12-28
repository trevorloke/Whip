Status: partial

# AU2: the engine and the seam

Nobody has heard any of this. The build machine has no ears: every statement below is a number read from the engine
in headless Chromium (the state of the context, gains, the level at the output, bytes held, the time a source was
booked) or a statement about the cue table. It was built and tested before `MUSIC-DIRECTION.md` landed, against the
three cues of AU1, at the stored default volume of 0.35; the lead asked that it be pushed as it is for AU3 to build on.

## What landed
- `ui/audio/index.js`: `start(stage, ctx)`, called by `stage.js` in the gesture; called again with a new context later.
- `ui/audio/engine.js` (17,162 bytes): `createEngine(stage)` → `{ attach(ctx), api }`, `CAP` (60e6). It makes no context.
  Buses music (dipped), sting, effect, room → Music and Sound switches → master → limiter → out. Cross-fade 1.2 s, equal
  power. A loop is booked pass by pass, each exactly `loop_s` after the last, the tail ringing on under it.
  `stage.registerAudio({ state(): { volume, music, sound, running }, setVolume, setMusic, setSound, probe })`: the three
  setters write the stored preference through `soundpref.js`; the engine follows `allpol:audio-pref`. `probe()` is for
  tests (context, cue, asked, resting, plan, gains, stems, rooms, held, bytes, peak, cap, level, errors, counters).
- `ui/audio/cues.js`: `SCENE` (all 27), `MOMENT` (all 42), `CUES`, `SILENT`, `createCues()` → `scene(detail)` and
  `moment(detail)`. A plan is `{ music, passes, again, lead, level, room[] }`. It names 59 ids from `assets.json`; an id
  with no file in `assets/audio/index.json` is not fetched and not heard, so later batches add files and they sound.
- `tests/ui/audio.test.mjs` (10 tests) and `tests/audio/cues.test.js` (11 tests; AU4 was to add this file: extend it).

## How it behaves (what later audio batches build on)
- Statement, then room: `hill-1979` once, the working cues twice, then the room; back after 240 s under the same music.
  "Arrival" is read as a change of music: Hill to board to thread does not restart the cue.
- Day and night: `desk-at-night` when `detail.phase` is dusk or night; `lamp-on` and `lamp-off` override that until
  the phase next crosses between day and dark. Settings has no row of its own: what was playing goes on.
- Rooms by scene, hour, season and weather; `bells` adds `division-bell-loop` until the first `count-tick`, which also
  stops `the-bells`. `order` is the rule "hush" (room -12 dB in 0.2 s, back over 3 s). `government-falls` is the rule
  "fall" (master to zero for 2 s), then a sting. A sting dips the music 9 dB, a foreground effect 6 dB.
- Index fields the engine reads: `file, v, seconds, loop_s`, and optional `ch` (default 2, for the size estimate),
  `rate` (decode at this rate: stems and beds) and `stems: [files]` (started on one `when`; `level` 0 to 1 brings them
  in from the lowest). `build_index.py` does not write these yet.
- With both switches off the engine closes the context and holds nothing; the gesture after a switch goes on restarts it.

## Measured (headless Chromium, 44.1 kHz unless said)
- Before a gesture: 0 contexts, 0 audio requests. First key: 1 running context, the title cue at the output (0.006 RMS).
- The walk (15 routes of a started game): peak 49.2 MB of 60; at 48 kHz the same cross-fade is 53.6 MB.
  With three 150 s cues and five stereo beds the old cue stops first when both do not fit; peak 47.6 MB.
- A 0.25 sine at volume 0.35 reaches the output at 0.0620 RMS (0.0619 expected): the limiter's make-up is trimmed off.
- Ducking: music bus 0.501 under a stamp, 0.355 under a sting; back 1.42 s after a 0.8 s effect began.
- Suspended context stub: refused once, the second gesture starts the cue; refused twice, the third.
- Nine ways of breaking audio (404s, no index, broken files, no Web Audio and others): no page error, the game goes on.

## Not done, and why (no cue was written, rendered or re-mastered; the batch holds none)
- **The one item left: the day-to-night swap in play, which waits for V2** (the story clock's phases). `lamp-on`,
  `lamp-off` and a dusk or night phase do swap the working cues, tested through the real seam, but with phase and lamp
  set by the test. The stub clock always says morning and no screen sends the lamp moments, so in play the night cue is
  never heard. Once V2 is on the branch: walk the real game past dusk and press the real lamp in
  `tests/ui/audio.test.mjs`, with whatever pieces AU3 has put on the day and night screens.
- **WebKit:** `npx playwright install webkit` downloaded the browser (to `/opt/pw-browsers/webkit-2359`) but it cannot
  start here: system libraries are missing (libgtk-4, two of GStreamer, libGLESv2 and others) and I installed no system
  packages on the shared machine. **iPhone Safari is untested.**
- Budget: `engine.js` is under the 20,000 bytes; with the table (8,425) and `index.js` (914) it is 26,501 in all.

## Suites (through the test lock, this machine)
`npm --prefix allpol test`: 929 tests, 928 pass, 0 fail, 1 skipped (the portrait-matching test that waits for V1b).
`npm --prefix allpol run test:ui`: 129 of 129, 16.4 minutes on a busy machine. `tools/credits/build.mjs`: nothing to
write; the three cues and their sample sets were already in both credits files.
Both ran before the rebase onto the lead's music commits (documents and audition files only). After it, the audio, stage,
credits, assets and hygiene files: 73 of 74. **The one failure is not from this batch:** `tests/art/hygiene.test.js`
refuses seven files over 2 MB in `design/realism/listen2/` (commit 5b1921d). Lead: `npm test` is red until they go.

## For AU3 (`MUSIC-DIRECTION.md` differs from what is built here)
- Built here and to change: music is decoded, not streamed (`play`, `begin`, `load`); a cue loops for `passes` and
  returns after a fixed 240 s; cross-fade 1.2 s, not fade out 2.5 s then room; a scene acts at once, not after 4 s; a
  foreground effect dips 6 dB, not 9; no `gain_db`, no play history. `election-night` still names stems.
- Stays: the buses, switches, limiter trim, unlock and `rearm`, preference, hidden tab, rooms, effects, memory cap.
- Starting two `<audio>` elements inside the first gesture cannot be done from the engine as it stands: `stage.js`
  fetches it after that gesture. Either `stage.js` (VISUAL) makes and starts them beside the context, or they start on
  the next gesture through `rearm`. An untested guess: on an iPhone the second way loses the first tap.

## Asked of other chains
- VISUAL (`stage.js`): with both switches off, turning one on starts sound on the next tap, not this one, because the
  unlock runs before the click handler writes the preference. Running it on `allpol:audio-pref` too would mend that.
- VISUAL: `results` and `ending` need `detail.won`; `election-night` and `wait` need `detail.progress` (0 to 1) on the
  scene or on `seat-called` and `turn-stage`; `seat-called` needs `own` and `won` for the player's riding; a call
  arriving needs `place: 'call'` on `message-in`.
- AUDIO (AU4, AU5): give beds `rate: 32000` (and `ch: 1` where it will do) in the index: a 12 s stereo bed at 48 kHz
  is 4.6 MB.
