Status: done

# AU1: the score pipeline, three cues re-voiced, a page to listen to them

Nobody has heard any of this. The build machine has no ears: every statement below is a measurement or a
statement about written notes. The listening gate stands: AU6 and AU7 wait for a person's answers from
`allpol/design/realism/listen.html` (served at `/allpol/design/realism/listen.html`).

## What landed

- `tools/audio/`: `build.sh WORK_DIR [ID ...]` rebuilds everything (checker, render, LAME, records, index). Parts:
  `score.py` (notes as data, fixed-seed humanising), `check_harmony.py`, `render.py` (one fluidsynth render per
  part, seating, synthesised hall, shelves, loudness, look-ahead limiter, stem cache, `--no-synth` for mix-only),
  `analyse.py` (`GATES`, `analyse()`, `gate()`), `write_items.py`, `build_index.py`, `setup.sh`, `README.md`.
  `/usr/bin/python3.12`; `SALAMANDER_SF2` names the piano. Same sources and soundfonts give the same bytes
  (checked: two builds, identical MP3s).
- `tools/audio/scores/`: `hill_1979.py` (tune moved from solo horn to piano with strings; horns only inside the
  chords of strain B), `wellington_street.py` (new: 24 bars, B flat, 80), `desk_at_night.py` (tine piano dropped).
  A score module exports `ID, TITLE, KEY, TEMPO, KIND, build(), voices()`.
- `assets/audio/music/<id>.mp3`, `assets/audio/items/<id>.json`, `assets/audio/index.json`
  (`{v, music: {id: {file, v, bytes, seconds, loop_s, lufs, title}}, sfx: {}}`; `v` is the first 8 hex of the sha256).
- `tests/audio/files.test.js`, `credits.test.js`, `tune.test.js` (16 tests), and `design/realism/listen.html`.

## Measured (the MP3s as shipped; ffmpeg ebur128 and our own Welch analysis)

| cue | seconds | loop | bytes | LUFS | dBTP | centroid | 2-8k vs 200-2k | dullest 8 s |
|---|---|---|---|---|---|---|---|---|
| hill-1979 | 66.00 | none | 1,302,671 | -18.0 | -2.3 | 1,280 Hz | -5.9 dB | 969 Hz, -8.7 dB |
| wellington-street | 73.55 | 72.000 | 1,401,136 | -17.9 | -2.4 | 1,318 Hz | -6.7 dB | 1,112 Hz, -10.2 dB |
| desk-at-night | 65.95 | 64.000 | 1,363,992 | -18.0 | -3.2 | 1,268 Hz | -5.9 dB | 1,144 Hz, -9.1 dB |

No clipped sample, DC under 0.00001, longest silence 0.75 s, limiter idle (0.0 dB), stereo balance within 0.6 dB,
mono fold loss about 2 dB. Harmony checker: 0 problems in all three (hill 7 doublings of the tune and 2 non-chord
tones listed as notes, wellington 3 notes, desk none); no key struck while still held.

## Things a reviewer should know

- First pass failed the tonal gate badly (centroids 690 to 944 Hz): the Salamander piano's middle register sits
  near 600 to 800 Hz. Bus shelves alone could not fix it. The cues now carry high violins holding the top voice of
  the harmony one or two octaves up, the tune doubled an octave up on the piano, and gentle shelves (+4 dB over
  2.5 kHz, +2 dB over 6 kHz). This met the gate; whether it is thin or shrill is listening question 4.
- I added a stricter gate of my own: every eight-second stretch must also pass (centroid at least 900 Hz, the same
  14 dB rule). Without it hill and wellington passed on their average with a dull first 24 seconds.
- The seam gate is read as "the step a join adds": files start and end in silence and the engine splices nothing,
  so that is the first or last sample (0.0 in all three). The step between the samples either side of the seam is
  recorded too (0.0096, 0.0093) and must be no steeper than the piece's steepest step (0.19, 0.17). The prototype's
  figure was this second number; it is the music's own slope, not a click. Say so if you read the gate differently.
- A real fault found and fixed in `score.py`: a part that overlapped its notes cut a repeated pitch off (the old
  note's release silenced the new one), so pads and pedals dropped out for whole bars. Repeats are now tied
  (legato over 1) or lifted, and the checker tests it. The prototype's two cues had this fault.
- Loop tails are short (1.55 s and 1.95 s after the period): the file is cut where the hall has died.
- `tune.test.js` is a guard, not a proof: 31 openings written from memory (anthems, hymns, concert and film
  themes, one broadcaster's chimes). It cannot hold every news theme.
- Fifteen-minute search for a CC0 orchestral set (Hugging Face, archive.org; no github.com): nothing usable.
  The one candidate (VSCO 2 CE on archive.org) is SFZ in a RAR with no licence on the item. Carried on with
  MuseScore General (MIT; its ensemble strings are VSCO 2 CE, CC0), FluidR3 (MIT, unused so far) and Salamander
  (CC BY 3.0, Alexander Holm). Each record carries the sha256 of the soundfonts it used.
- Render lock: the art lane's image model held it for 14 minutes at a time. Stems are cached so only changed parts
  go through fluidsynth; mixing from cached stems was done at nice 19 outside the lock, the builds inside it.

## Looked at

`listen.html` at 390x844 and 1280x800 in headless Chromium: no console error, no sideways scroll, no MP3 request
before a tap, every key at least 44 px, contrast 8.3:1 or better, the copy key fills the clipboard, the join key
plays and stops. Players load all three files (66.0, 73.55, 65.95 s) at volume 0.35.

## Asked of other chains

- ART (A1, `tools/credits/build.mjs`): read `assets/audio/items/*.json`. The record has the picture fields
  (`author`, `source`, `licence`, `licence_of_our_file`, `changes`) and `samples[]` (`name, author, source,
  licence, licence_note, file, sha256, used_for`). Please list each distinct sample set once; Salamander (CC BY)
  needs its credit line. Sample-set licences include `MIT`, which is not one of the six record values.
- VISUAL (V2 headers) and AU2: music files are not hash-named. Do not serve `/allpol/assets/audio/music/*` as
  immutable unless the engine asks for `<file>?v=<index v>`; AU2 will do that.
- VISUAL (`.gitignore`): `__pycache__/` is not ignored. The tools set `sys.dont_write_bytecode`; a rule would be safer.

## Not done

Nothing in the batch is left out. The cues are unheard, by design of the batch.
