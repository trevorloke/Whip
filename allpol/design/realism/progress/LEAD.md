Status: notes from the lead (not a batch). Read with the other progress notes.

# Lead notes for builders

## 28 December

- **The owner heard the first three cues and said "Music needs work".** See the last note in `allpol/OWNER-FEEDBACK-7DEC.md`.
  No batch writes, renders or re-masters a music cue until `allpol/design/realism/MUSIC-DIRECTION.md` exists. AU5, AU6 and
  AU7 do their engine, wiring and test items and report the cue-writing items as waiting.
- **Server tests.** `functions-test/art.test.mjs` is green again (14 of 14): it now sets `ART_LIVE` itself and uses ports
  8911 to 8915 (inspectors 9911 to 9915). It used 8811 to 8815, the ports the build lanes serve the game on. A14: this is
  the fix V0 asked for; nothing more is needed there. `functions-test/api.test.mjs` uses 8788 and 8791 to 8793.
- **Ports.** Lanes serve the game on 8811 to 8815, reviewers on 8821 and 8822, the lead on 8823. Keep to your own.
- **AU1's two questions to the lead.** Both readings stand: the seam gate is the step a join adds (with the step across
  the loop point recorded beside it), and the eight-second-stretch tone check stays. But see the owner's note: the
  brightening that was added to pass the tone gate (held high violins, a treble shelf) is exactly what must not be
  repeated. A gate is for catching a broken file.
- **`SETUP.md`** now says live art ships off. **`.gitignore`** ignores `__pycache__/` and `*.pyc`.
- **Requests between chains** travel in the "Asked of other chains" part of each progress note. Read every note before
  you start: A1 lists 22 picture ids for the visual chain to add to the slot list; V0 lists what V1a, V1b, V2 and V4 take over.

## 28 December, later

- **Music.** The owner's fuller answer is in `allpol/OWNER-FEEDBACK-7DEC.md`: the sound is fine, the fault is sameness. The
  title theme stays; the rest becomes plainly different pieces (upbeat jazz, Indigenous-inspired, French-inspired, perhaps
  Canadian rock). Free only. The hold on cue writing stands until `MUSIC-DIRECTION.md` exists.
- **The game.** The owner has asked for a full review of the game and for it to become more fun and more of a strategy
  game, and has said the forum frame may go if it holds the game back. `allpol/design/GAME-DIRECTION.md` will say what the
  game becomes. Until it exists: V0 to V3, the picture lanes and the sound engine carry on; V4 onward waits. Build every
  part (desk, paper, picture slot, stage, sound) so that it can be used on any screen.
