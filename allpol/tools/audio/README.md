# The music

The game plays thirteen pieces (`design/realism/MUSIC-DIRECTION.md`). Twelve were chosen by the owner by ear on 28 December
2026 and are shipped as they were heard, byte for byte: nothing here encodes, trims or levels them again. `approved.py`
checks their sha256, measures them and writes their records (maker, source, licence, what was changed). The five of
them that were written on this build keep their scores and instrument code in `approved/`, as they stood when the
approved files were made; `build.sh` does not touch them.

The thirteenth, the title theme, is built here from written notes. One command rebuilds it:

    allpol/tools/audio/build.sh WORK_DIR

On the shared build machine, run it through the render lock and name the piano:

    SALAMANDER_SF2=/path/to/SalamanderGrandPiano-V3+20200602.sf2 \
      /home/user/realism-work/bin/with-render-lock allpol/tools/audio/build.sh /home/user/realism-work/build/audio/out

Nobody can hear on the build machine. Every claim these tools make about sound is a measurement or a statement
about the written notes. A person has to listen.

## What is here

| File | What it does |
|---|---|
| `scores/*.py` | One cue each, as data: chords, tune, who plays what, the seating and the hall. Original compositions. |
| `score.py` | Notes in beats, a tempo map, humanised timing and dynamics with fixed seeds, one MIDI file per part. Standard library only. |
| `check_harmony.py` | Reads the written notes: parallel fifths and octaves between independent voices are problems and stop the build. Doublings of the tune and non-chord tones are listed as notes. Standard library only. |
| `render.py` | Each part alone through fluidsynth, dry; seating; one synthesised hall for everyone; bus shelves; loudness target; look-ahead true-peak limiter. Stems are cached in the work directory. |
| `analyse.py` | The measurements and the gates: loudness, true peak, spectral centroid, the 2 to 8 kHz band against 200 Hz to 2 kHz, silence, DC, clipping, tone by eight-second stretch, the loop seam. |
| `write_items.py` | Measures each encoded cue, refuses one that fails a gate, and writes its record in `assets/audio/items/`. |
| `approved.py` | The records of the twelve pieces chosen by ear. The tonal gates below do not apply to them. |
| `build_index.py` | Writes `assets/audio/index.json` from the records. Never edit the index by hand: after a merge conflict, run this. |
| `build.sh` | All of the above in order, and the MP3 encode (LAME VBR quality 4, 44.1 kHz stereo). |
| `setup.sh` | What a fresh machine needs. |

## What is committed and what is not

Committed: the scores, these scripts, the encoded cues (`assets/audio/music/*.mp3`), their records and the index.
Never committed: soundfonts, masters, stems, MIDI files. They live in the work directory and on the machine.
Tests (`tests/audio/`) check properties of the shipped files (loudness, tone, seams, credits), not bytes, because
the soundfonts are system packages. Each record carries the sha256 of every soundfont it was rendered with and the
versions of the tools, so a rebuild elsewhere can tell whether it had the same ingredients.

## Writing a cue

- The piano (Salamander, sixteen velocity layers) leads. MuseScore strings carry pads and lines; pizzicato and tine
  piano accompany. Brass only inside chords, low and soft. No exposed solo wind: those samples are single-layer.
- A score module gives `ID`, `TITLE`, `KEY`, `TEMPO`, `KIND`, `build()` and `voices()`. `voices()` lists the independent
  lines for the checker (bass, each voice of the harmony, the tune). Figuration made from the notes of the harmony
  is not a voice.
- A loop is a whole number of bars at a fixed tempo and carries its tail in the file. The engine starts the next
  pass exactly one period after the last and lets the tail ring on, so the seam is a performance, not a splice.
- Every cue must pass the gates in `analyse.py` (STYLE-2 section 11.1): -18 LUFS within 0.5, true peak at or under
  -1.5 dBTP, centroid 1,100 to 2,600 Hz, the 2 to 8 kHz band no more than 14 dB under the 200 Hz to 2 kHz band,
  no silence over 1.5 s, no DC, no clipping, a seam step under 1 per cent of full scale, under 1,600,000 bytes.
  Two of these are read strictly. Tone is also held for every eight-second stretch (centroid at least 900 Hz, the
  same 14 dB band rule), so a bright ending cannot hide a dull opening. The seam step is the step a join adds: a
  file starts and ends in silence and nothing is spliced, so that is its first or last sample; the step between
  the two samples either side of the seam is recorded too and must be no steeper than the piece's steepest moment.
- A part that overlaps its notes (legato over 1) holds a repeated pitch as one tied note; any other part lifts just
  before it strikes the same key again. A key has one voice: without this the old note's release silences the new
  one. `check_harmony.py` also checks that no key is struck while it is still held.
- It quotes no existing tune. `tests/audio/tune.test.js` compares the first twelve notes of each tune with a table
  of well-known openings; that is a guard, not a proof.

## The effects and the rooms (`sfx/`)

Some sixty small files cut from real recordings where one was found, and synthesised where none was. Each record says which.
The news ident is written in `synth/ident.py`: a sound, not a tune, made from oscillators and a filter.

```
P=python3.12                                   # numpy and scipy; ffmpeg and lame on the path
$P tools/audio/sfx/build.py WORK_DIR           # recordings (downloaded and checked by sha256) -> assets/audio/sfx and items
$P tools/audio/sfx/ears.py MODELS OUT.json assets/audio/sfx/*.mp3      # optional: what a tagger and a speech recogniser make of them
$P tools/audio/sfx/build.py WORK_DIR --ears OUT.json                   # the same files again, with that opinion kept in the records
$P tools/audio/build_index.py && node tools/credits/build.mjs && $P tools/audio/sfx/page.py
```

- `effects.py`: the table. One entry an effect: what it is, when it is heard, its level, the recording and the seconds used. `dsp.py`: the tools it uses. `sources.json`: every recording, with its page, file, licence and sha256.
- Level: a one-shot is set by its loudest 400 ms (EBU R128 momentary), a bed by its integrated loudness, both as heard from two speakers: -20 LUFS in front, -26 for a touch, -30 for a bed; the true peak stays under -3 dBTP.
- A bed is a period (`loop.period_s`, to the millisecond) plus an end that fades while the next pass comes in under it. Nothing is spliced.
- Several takes: `takes` in the record and in `index.json`. The engine goes round them.
- **Heard.** `gain_db` turns an effect down (6 dB in front, 3 dB otherwise) until a person has listened. `design/realism/listen-effects.html` is the page for that. When the owner says yes, write it into `HEARD` in `build.py`, run `build.py --heard` (it changes the records and no sound), then the index and the page; the figures never say that a sound is good. All 47 effects were heard and kept on 28 December 2026.
