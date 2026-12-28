Status: done

# AU4: the desk, the crowds and the rooms

35 effects in 49 files, 1.65 MB of the 3 MB for effects. **Nobody has heard any of them.** Every statement below is a measurement.
Each plays under its planned level (6 dB in front, 3 dB for a touch or a bed) until a person has listened.

## For the lead: send the owner this page

`design/realism/listen-effects.html`: all 35 with players, "Keep / Change / Leave out", and a button that copies the answers. Ask first about the
crowds: can any word be made out? A yes goes into `HEARD` in `tools/audio/sfx/build.py`, then build again: the effect comes up to its level.

## What was found for each sound of people

All but the page from the USC Optical Sound Effects Library on archive.org (Hollywood optical and magnetic effects, 1930s to 1980s, digitised by Craig Smith; every
item page used carries CC0 1.0, read on 28 December 2026). Page, file and sha256 of each: `tools/audio/sfx/sources.json`.

| Sound | Recording | In the game |
|---|---|---|
| applause | R02-04 Steady Applause (it stops by itself) | `applause-hall` |
| hall crowd | R08-48 Crowd in Reverberant Space | `room-hall` |
| chamber murmur | R08-37 Large Group Murmur | `room-chamber` |
| approval, shame | R07-45 Low Murmurs; R07-33 Angry Large Group | `murmur-approve`, `murmur-shame` |
| win, loss | R08-54 Large Crowd Cheering; R25-05 Crowd Murmurs and Gasps | `crowd-cheer`, `crowd-groan` |
| desks thumped | none of a chamber. Real blows on a wooden table (R22-36), twelve to a take, three takes | `desk-thump` |
| footsteps | R10-51 Interior Footsteps | `footsteps-corridor` |
| page turning | "Turning a page" by planish, Wikimedia Commons, public domain (not the library above) | `page-turn` |

No voice, crowd or clap is synthesised. Left out: R25-06, R25-08, G28-12, R27-20 and R05-14 (words can be made out); everything from
commercial effects libraries on archive.org, where the free licence was added by an uploader who does not appear to own them; `GOLD_TAPE_25_Clocks` (its page states no licence).
**Commons:** searched twice through the lock, 28 December. The server refused many queries (error 429, or "too busy"): "applause", "parliament",
"knock", "typewriter", clock, radiator, drawer, paper and pencil were never answered, so they are open, not empty. What was answered gave the page turn and a few to compare if the
owner turns one of ours down: `277021 sandermotions applause-2.wav` (CC0), `360703 eguobyte large-crowd-medium-distance-stereo.wav` (CC0),
`Clapping hurray.ogg` (public domain), `Model 500 Telephone British ring.ogg` (CC BY-SA 3.0; the right telephone, the wrong ring). No desks thumped, no stone corridor.

**For the rights file:** the CC0 claim rests on Mr. Smith's own statement that the sounds were never treated as separate property. It is the best found, not proof:
US law still protects sound recordings from before 1972 where somebody owns them.

## Synthesised, because no recording was found or because the machine made the sound itself

Whole: `pencil-tick`, `pencil-rub`, `tv-switch-on` (the 15.7 kHz whistle of the prototype is gone), `division-bell-loop` (from -11.6 to -22 LUFS).
In part: `rubber-stamp` (real blow), `typewriter-return` (real carriage, synthesised bell), `bed-radiator` (real steam, synthesised ticks),
`room-office-day` and `-night` (real air of a large building, 120 Hz of the lights added). Every record says which in `made_by` and `what`.

The prototype's 13: the bell, the stamp and the television are made again from its recipes; the telephone, typewriter, teletype, desk thump, applause, murmur,
newspaper and room beds are replaced by recordings. The gavel is cut (the plan). `house-hush` and `silence-2s` are rules in the engine, not files.

## What was built

- `tools/audio/sfx/`: `effects.py` (the table and recipes), `build.py`, `dsp.py`, `sources.json`, `ears.py`, `page.py`. README section added. A second full build gave the same bytes.
- `index.json`: an effect may carry `takes: [{file, v, bytes, seconds}]`. The engine goes round them. `gain_db` now works for effects and beds.
- `cues.js`: a scene row may carry `step`, an effect heard once on arrival, at most every three minutes. The House has `footsteps-corridor`.
- Beds, period in seconds: office day 17.000, office night 17.000, clock 12.128, radiator 16.000, street 25.000, rain 9.600, chamber 31.000,
  hall 31.000, wire machine 10.839, division bells 6.000. The machine's and the clock's are fitted to their own beat, so they differ from the plan's round figures.

## Measured

- Level: within 0.5 dB of the plan's figure for every take (one-shots by their loudest 400 ms, beds integrated). True peak at most -4 dBTP. No clipped sample.
- Joins of the beds: the overlap is within 1 dB of the bed's own level; the division bells are 1.8 dB under, inside their own 6.5 dB swell.
- Speech recogniser (whisper-small.en) on every people sound, in shifted windows: only stock phrases that do not repeat. It read "All right" twice in the first second of
  the approval murmur, so that second was cut. A machine's opinion: the owner's ear decides.
- Tagger (AudioSet): applause, telephone, clock, rain, knocks and the two room murmurs are taken for what they are. It is unsure of the murmur of approval, the cheer,
  the loss, and the short paper, pencil and key sounds; it calls the wire machine a sewing machine and the office air a distant aircraft (it is a low fan). Listen to those first.
- Suites, on the rebased tree through the lock: `test:audio` 53 of 53, `tests/ui/audio.test.mjs` 11 of 11 (headless Chromium; the desk with the real files holds 14.2 MB decoded), `test:art` 392 of 392.
  The engine and content suites and the rest of the browser suite were not run: nothing of theirs changed.
- Looked at: spectrograms of every source and most results; the listening page at 390x844 and 1280x800.

## Not done

- **Day-to-night swap (lead's note):** V2 has no progress note on `realism` yet, so there is nothing to test it in. It waits. No music was written, rendered or changed.
- `room-hill-outdoor`, `room-newsroom`, `room-tube`, `tv-switch-off`, `teletype-bells`, `count-tick`, `flap-board`, `camera-shutters`, `pen-scratch`, `bell-toll`
  and the top of the hour are AU5's; the table names them and stays silent until the files exist. Real bells for the division are downloaded (G19-08, G19-06, G20-18).

## Asked of others

- AU5, in `tools/credits`: the music and sound table says "nothing from outside" for effects that hold a recording. `credits.json` has their `includes`; print them. Until
  then the recording is named with its page in the "Changes" column.
- V chains: only `press` is raised by name in the screens today. The desk needs `open-sheet`, `close-sheet`, `page-turn`, `denied`, `post-sent`, `message-sent`, `draft-saved`,
  `typing`, `hear`, `shame`, `plan-set`, `plan-cleared`, `filed`, `hired`, `stamp`, `lamp-on` and `lamp-off` at the moment each happens, or its sound is never heard. "Hear, hear" in
  `forum.js` is ready for `moment('hear')`.
