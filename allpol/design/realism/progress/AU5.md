Status: done

# AU5: the machines, the chamber, the count, the division bells and the news ident

13 effects in 17 files: 12 new, and the division bells made again. The game now has 47 effects in 65 files, 2,543,076 bytes of the 3,000,000 allowed.
**Nobody has heard any of them.** I cannot hear: everything below is a measurement, a machine's label or a fact about the source. Each plays under its
planned level (6 dB in front, 3 dB for a touch or a bed) until the owner has listened.

## For the lead: one page to send

`design/realism/listen-effects.html` now holds all 47, AU4's and these, as you asked. Listen first to the ones marked * below.

## What each one is

| Id | Made from |
|---|---|
| `division-bell-loop` * | Real: a ship's bell rung without a break, and behind it an electric door bell run at 0.7 of its speed. The echo of the building is made here. Loops every 14.430 s |
| `top-of-the-hour` * | Synthesised, 7.2 s: a low D pulsing eight times a second under an opening filter, one chord of D, A and E struck once at 2.5 s, then its decay. No voice changes its note. Written from scratch in `tools/audio/synth/ident.py`; it was modelled on no broadcaster |
| `tv-switch-off` | A real switch; the hum that stops and the static are synthesised |
| `teletype-bells` | One real blow on a small gong, laid five times over AU4's real teletype |
| `count-tick` (3 takes), `flap-board` (3 takes) * | Real clicks of a small metal part. No free recording of a flap board was found, so its falling leaves are laid out by our script |
| `camera-shutters` | One real reflex camera, six frames. **It is a digital camera of the 2000s**, run a little slower; the record says so |
| `pen-scratch` | A real recording whose own title is "Pen or Tape Scratches" |
| `bell-toll` | One stroke of a church bell at 0.72 of its speed |
| `room-hill-outdoor` | Real city traffic far off, under a light wind in trees |
| `room-north` (not in the plan's list) | A real winter wind. The North played the Hill's bed until now |
| `room-newsroom` * | Put together from real typing (two typists), the teletype and a fan. No people: both newsroom recordings we found have speech in them |
| `room-tube` | Synthesised: 60 Hz hum and its harmonics, and faint hiss |

`desk-thump`, `rain-on-glass`, `room-chamber` and `room-hall` were AU4's. There is no gavel: no source was found that one was used, and "order" is the hush.
All recordings but the camera are from the USC Optical Sound Effects Library on archive.org; the camera is by "A Clock in the Kingdom", also on archive.org.
All are marked CC0 1.0 on their pages. AU4's caution for the rights file about the USC claim applies to these too. Pages and hashes: `tools/audio/sfx/sources.json`.

## What changed in the code

- `cues.js`: every one of the 27 scenes and 42 moments has a file, a rule or "silent", and every id named has its file. `bells` is now `{ room: 'division-bell-loop' }`.
  A plan may carry `dead`: the id of a bed that stops at once. The first `count-tick` after the bells sets it, once.
- `engine.js`: `setRooms(ids, dead)` ends that bed in 0.03 s; others still take 0.8 s. 16,861 bytes (cap 20,000).
- The hush (12 dB in 0.2 s, back over 3 s) and the two seconds of silence were already rules in the engine; their browser tests pass.
- `tools/credits` (the lead's request): the music and sound table says "recording", "recording and our own script" or "our own script"; each recording inside an effect
  has its own row; credit lines and share-alike notices are printed under the table, with a link to each file. `credits.json` rows have new keys: `recording`,
  `made_by`, `credit_line`, `share_alike_notice`.
- No music was written, rendered or changed. `MUSIC-DIRECTION.md` leaves no cue to this batch.

## Measured

- Every take within 0.5 dB of its planned level; highest true peak -5.6 dBTP; no clipped sample; both ends silent.
- Loops: level step at the join 0.3 dB or less, except `room-tube`, 1.1 dB at -36 LUFS.
- The bells stopping, in the browser: with stand-in tones, 0.0887 RMS while they ring, 0.0618 a fifth of a second after the first tick, 0.0619 later.
- Machine tagger (AudioSet), a weak witness. It gave the expected label for the toll (church bell 0.73), the teletype bells (ding 0.37), the tube (white noise 0.28,
  static 0.21) and, weakly, the division bells (bell 0.19). It did **not** recognise the flap board (coin dropping), the count tick (camera or coin), the
  shutters (0.06), the North (no label over 0.12) or the newsroom (typewriter 0.09).
- Changed because of it: the division bells (two electric bells alone were labelled tools and drills), the Hill (wind in front was labelled the sea at 0.79),
  the teletype bells (cash register), and a falling whistle at the television's switch-off, which was taken out.
- Speech recogniser: only the stock phrases it gives for noise. No words.

## Tests

On the tree rebased over V2 (70f4735), through the lock, all passing: `test:audio` 56 of 56; `audio`, `credits` and `title` in the browser 25 of 25; `test:art` 408 of 408.
New: every named id has its file on the disk and no file is left unheard; the ident holds only D, A and E; the bells stop dead; the desk test now also walks
the title, the North, the newsstand, the television and a division with the real files (peak 25.4 MB decoded of 60).

## Looked at

Spectrograms of the sources and of every result; the listening page at 390x844 and 1280x800, no sideways scroll. The rest of the browser suite, the engine and content
suites were not run: nothing of theirs changed.

## Not done

- Wikimedia Commons was not searched for these: the search waited behind the art jobs' lock for the whole batch and never ran. A flap board, a teletype's own bell or a film camera may be there.

## Asked of others

- **V chain (Settings):** the credits screen does not print `credit_line` or link the file in `share_alike_notice`. Both are now in `credits.json`; five credit lines
  are the wording the musicians or their licences ask for, so please print them there.
- **V chains:** these sounds are heard only when a screen raises the moment: `cut-from-air`, `wire-urgent`, `bells`, `count-tick`, `seat-called`, `sworn`, `death`, `order`.
  Raise `count-tick` once per block counted; the first one stops the bells.
