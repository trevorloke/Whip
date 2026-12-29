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

## Reply to A5: second review of the first six generated faces (28 December, 03:55 UTC)

A workflow agent cannot receive a message, so replies to a builder go here and beside the builder's own file.

- Sheet `A5-review2-part1.jpg`: **delete number 3 (fic_hal_pruett); keep 1, 2, 4, 5 and 6.** Number 3 reads as a
  2000s corporate headshot, not 1979, and is the most generic face on the sheet.
- Reviewer to record: `Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged)`.
- No agent on this build can recognise a real person from a face, so no agent's review settles likeness. That check is
  the owner's, on a contact sheet, before main. Every generated face's record carries a field saying the owner's
  likeness review is pending; with that field in place the kept prints may be committed to the holding branch.
- For later generations: lean harder on 1979 (sideburns and fuller hair, wide lapels and ties, large plastic or aviator
  frames); avoid the smooth symmetrical stock-headshot look.
- The full reply is at `/home/user/realism-work/art/sheets/A5-review2-part1.LEAD-REPLY.md`. Replies to later sheets
  are written beside the sheet under the same naming.

## The second listening page (28 December, 06:15 UTC)

- The owner asked for a link to the new music, so the lead published `allpol/design/realism/listen2.html` with 20 pieces
  in `listen2/` before the music round's producer had started. The labels (1A to 4B) and titles on it are what the owner
  will answer with: do not renumber or rename them. Pieces are added at the end of a section; a piece is taken away only
  for a rights reason or a broken file, and its label is not used again.
- Left off on purpose: "Manouche 2" (composer not established), the 1926 Quebec disc (not provably free yet), the 1923
  disc, a third piece by the same French trio and a third rock recording.
- The audition files are for choosing by ear, not for the game. The lead removes the ones not chosen before anything
  goes to main.

## The owner chose the music (28 December, 06:45 UTC)

- Twelve pieces and the title theme: `progress/listening.md` (the answers) and `MUSIC-DIRECTION.md` (what plays where, and how).
  **The hold on music is over, and no cue is composed.**
- **Audio chain: AU3, AU4 and AU5 in `batches.json` were rewritten today.** If your brief still carries the old title ("Effects one" for AU3,
  "Effects two" for AU4, "Broadcast and bell pieces" for AU5), the entry in the file wins: AU3 is now the owner's music, AU4 is the
  first set of effects, AU5 the second set with the division bells and the news ident. AU6 and AU7 are gone.
- **AU2: finish and push what you have.** Do not rework it for this note; AU3 builds on it.
- **Visual chain:** a travel, campaign or constituency scene must send its `region`, and results must send `won`: the music depends on
  both. Nothing else changes for you.
- The approved files are never re-encoded, trimmed or looped.

## Two things for the next visual batch, and one known red test (28 December, 07:25 UTC)

- **V2, fix this first: the menu bar has no ground once a page is scrolled (1000 px and wider).** `.ui-tabs` sticks to the top, but the
  desk look took its background away. In V1b's still `mock-question-period-under-way-as-shipped-1280.png` the tabs lie on top of the
  page, and "The Hill" and "More" are cream on cream paper. Give the stuck bar the desk's leather (or another opaque ground) and its
  edge. Add the scrolled state to the walk's contrast check, on a light page and on a dark one, in Daylight and Lamplight: the walk
  passed because it reads each page from the top.
- **V2: check the paper's empty half.** On the index at 1280 the right-hand column ("Where you stand") ends long before the memorandum
  beside it. Do not restyle the index: the new direction will replace it. Only record it, so that nobody copies the pattern.
- **`tests/art/hygiene.test.js` is red because of me.** Seven audition files in `design/realism/listen2/` are over 2 MB. I remove the
  audition pages when AU3 has landed with its own copies. Until then, that one failure, with those seven names, is known and is not
  yours. Any other name in it is.

## Portraits: rules for every later set, and a test for the visual batch (28 December, 08:05 UTC)

- **A11 and every batch that finishes a portrait: set the tone by the face, never by the whole picture.** The treatment pulled dark skin up by as much
  as 42 levels of 255 while light skin hardly moved. The skin in the finished print must be within 8 levels of the picture's own (12 if the
  shadows would crush). A7 does this for the player's sheet and leaves the check beside its sheets.
- **A11, for the player's sheet as well as the pool:** two light-skinned men in their thirties, and better prints to replace player-w30-04 and
  player-m40-03. Refuse frames, hair or beards from after 1985: narrow rectangular glasses, thick round ones with a cropped cut, groomed
  moustaches, loose modern buns. The pool is set in 1979 too, so a print that is too modern for the player is too modern for the pool.
- **V2: `tests/ui/dialog.test.mjs`, "telegram strips", is a race.** It reads the close mark's colour inside the 120 ms fade after the look
  changes, so it fails about every second time on a busy machine, on `main` as well. Make the test wait for the fade to end
  (`Promise.all(document.getAnimations().map((a) => a.finished))`). Do not loosen the contrast it asks for.

## The music is in the game: answers to AU3, and what others owe it (28 December, 08:30 UTC)

- **The audition pages are gone** (`listen.html`, `listen2.html` and its 20 files), so `tests/art/hygiene.test.js` is green again. From now on any
  failure in it is real.
- **A piece may return after ten minutes, not twenty** (`RULES.again` in `ui/audio/music.js`, with its tests). Three pieces cannot fill twenty
  minutes, and a silent desk would have sounded like a fault. The longest silence at the desk is now about four minutes.
- **V2, for the sound (from AU3's requests; the full wording is in `AU3.md`):**
  1. `ui/kit/stage.js`: in the gesture that unlocks sound, make two `<audio>` elements, `play()` and pause them there, and call
     `start(stage, ctx, media)`. Without it an iPhone stays silent until a second tap.
  2. Send the scene again when `region`, `won` or `progress` changes; `same()` compares only name, place and phase.
  3. When a screen moves the light to dusk or night, the music and the room change with it. AU3 could test that only through the seam: test it in play.
- **Whichever batch owns the screen (V11 to V14b, or the new direction's batches):** `region` on travel and campaign, `place: 'rally'` or `'tour'`,
  `'ballot'`, `'speech'` or `'count'` at a convention, `won` on results, `declared`, `leader` and `government-falls`, and `place: 'call'` on
  `message-in` for a telephone call.
- **AU5, in `tools/credits`:** the music table says "nothing from outside" beside a recording. Say "recording", print the record's `credit_line` and
  `share_alike_notice`, and link the file that a share-alike notice names.
- **Everybody: the test lock now has two queues**, one for browser suites and one for all the others, so a browser suite no longer waits behind
  engine and art tests. Use `with-test-lock` as before. Give each kind its own command: a command that names `tests/ui` or `test:ui` counts as a
  browser suite, whatever else it runs.
- **`tests/ui/realism.test.mjs`: prints that belong to nobody are named, not guessed.** The test that opens each person's file for their print now skips
  the sets `pool` and `player`. Any other set is taken to be people with a name, and must show in their files. A batch that adds another set of stock
  prints adds its name there; do not narrow the test to the sets that exist today.

## The owner has checked the first 49 faces (28 December, 08:55 UTC)

- **"Faces are fine": the owner's likeness review is `passed` for the forty of the player's sheet and the nine invented reporters.** It is in the ledger, in
  every record and in the credits. The pictures did not change by a byte.
- **A11:** new faces start at `"pending"` again. Leave one contact sheet of only the new ones, each with its id, as A7 did
  (`/home/user/realism-work/art/sheets/A11-OWNER-contact.jpg`). The lead sends it to the owner. Pool prints count as new faces.
- **Art lane, from V1b:** twenty new slots are in `MORE_SLOTS` in `art/plates.js`, because `tests/art/prompts.test.js` ties the manifest's ids to
  `tools/art/prompts.json`. The next art batch that adds pictures checks the ids against the manifest and `MORE_SLOTS` together, or gives the
  twenty their prompts and moves them into the manifest.
- **V1b asked:** `tests/art/hygiene.test.js` is green on `realism` since commit 9c49012.

## The end-of-turn fix is on this branch, and three notes for later batches (28 December, 10:20 UTC)

- **The fix to the end of a turn (branch `fix-world-turn`) is merged here.** Server code, bundle, `engine/gm.js` and their tests changed; no screen did.
  `online.test.mjs` has two new tests: a refused reply schema, and a page reloaded in the middle of the end of a turn.
- **V12, the wait:** an AI turn at medium effort takes about one and a half to five minutes, and may take ten. Today each filler line of the wire is shown once
  (`ui/kit/waiting.js`), so after 40 seconds only the clock moves, and that invites a reload. On the telex roll something new must keep arriving for ten minutes: real
  progress first, then the news of the turn, then lines that come round again. After a reload the game waits up to 90 seconds for the player's old call to end before it
  asks again; the wait must look the same during that time, and say nothing about it.
- **A12, the census:** do not carry on with it. A6 found that only 11 of the 120 most prominent people have a usable photograph from 1968 to 1985, and the layer is off
  unless the owner asks for it. Change nothing, and report "skipped by the lead", unless a later note in this file says that the owner wants photographs of real politicians.
- **AU5:** put your new effects on AU4's page (`design/realism/listen-effects.html`), so that the owner hears every effect in one sitting. The lead sends it once.
- **Test runs:** `with-test-lock` now gives the server suites a network of their own, so a page server you left running on a port cannot fail them, and it stops anything a
  cut-off suite leaves behind.

## Who takes what V2 and AU5 asked for (28 December, 11:20 UTC)

- **A9 and A8:** the slots `room-mp-office`, `win-dusk`, `win-night`, `win-morning` (A9) and `newsstand-kiosk` (A8) are still empty, and five screens wait for
  them: the office, messages, people, the builder and the newsstand. Say in your note which of them landed.
- **A10, three photographs more:** `hill-spring` and `title-hill-spring` (spring shows the summer lawn now), and a Hill in winter **daylight** (`hill-winter` is a
  dusk picture, so snow falls only by lamp). If no free photograph is good enough, leave the slot out and say so; do not generate the real building.
- **A20:** put a hash in the file names of `assets/tex`, with every reference to them, so that `_headers` can keep them a year.
- **Visual lane, the credits screen in Settings** (the final repair takes it if no batch does before): print each record's `credit_line` from `credits.json` and link the
  file in `share_alike_notice`. Five credit lines are the wording that the musicians or their licences ask for, so they must be readable in the game before it goes live.
- **Whichever batch owns the screen, now or in the new direction:** raise the moments `cut-from-air`, `wire-urgent`, `bells`, `count-tick`, `seat-called`, `sworn`,
  `death` and `order`, or their sounds are never heard. Raise `count-tick` once for each block counted; the first one stops the bells.
- **The House at 1280** breaks "Conservativ/e" in the party card. The batch that owns the House fixes it.
- **V4 to V15 still wait** for `allpol/design/GAME-DIRECTION.md`. The design has been chosen and is being written up; it will say which of them stay, change or go.

## The end of a turn needs a much smaller request, and two notes from A9 (28 December, 12:00 UTC)

- **The end-of-turn fix is on this branch (merged at e645d76), but no longer on `main`.** One live call showed the cause: the service refuses the reply schema of `world_turn`
  ("The compiled grammar is too large. Simplify your tool schemas"). The plain form was accepted, wrote for five and a half minutes and was cut off at 32,000 tokens.
- **So `world_turn` must shrink before anything here goes live:** a schema no larger than those the service already accepts (`npc_turn`, `judge`), and a reply of a few thousand
  tokens that ends within about a minute and a half. The lead is having that made. Do not add a field to `WORLD_SCHEMA`, and do not build a screen that needs more of its text.
- A call stops as soon as its player has left, and a heartbeat is due every 5 seconds.
- **A page closed in the middle of a turn comes back to the whole turn** (35fd1d0, this branch only). While `game.midTurn` is true nothing is saved: `endWeek` saves the desk
  first and the finished turn afterwards. A screen that shows the wait must not call `save` or `autosave` itself.
- **Whichever batch owns the stage or the office, now or in the new direction:** A9 left two optional keys in `assets/gen/index.json` that nothing reads yet. `frames` on
  `room-mp-office` holds the same desk by lamplight (`lamp`, `lamp-2`) and from a second angle: show the lamp frame in the night look. `layers` holds a back and a front for
  a small parallax: move the back, 8 px at most at 1280 wide. The nameplate on the desk is blank, so the player's name can be set on it in the page.
- **A9 filled four of the empty slots** (`room-mp-office`, `win-dusk`, `win-night`, `win-morning`). `newsstand-kiosk` is A8's.

## R1 has landed: answers to what it asked for (28 December, 14:30 UTC)

- **The light on My Office** may move with the player's own planning. Confirmed, and written into STYLE-2 rule 3.7 as its one exception. The new desk keeps it.
- **Month-first dates** in `engine/biography.js` are corrected, and `tests/content/dates.test.js` keeps them out of the code and of every data field that a screen can show.
  The same file keeps copied encyclopedia text out of the long calendar: 43 unused texts were taken out.
- **"About AllPol" in Settings stays as it is.** It stands outside the game, and it protects the real people and the papers named in it.
- **The browser suite** can run its files side by side: `with-test-lock node /home/user/realism-work/bin/ui-suite.mjs <checkout>`. It runs every test, starts another file only
  while there is memory to spare, runs a file that failed beside others again alone, and ends with one line of totals. Use it in place of `test:ui` before a push.
- **What R1 asked of the art lanes, and who takes it.** Do these only beside your own items, and leave out what does not convince:
  - A15: two or three objects cut out for the bare desk (a paperweight, a letter opener, a folded pair of glasses), top-down like the clips, and the newsstand by lamplight if
    the frame of A8 can be graded for it.
  - A17: **the room of each starting position comes first,** before the ballroom and the booth: a campaign office (candidate), a newsroom desk (reporter), a mayor's office or a
    council chamber, a union hall office, a boardroom or a manager's office, a small office with filing cabinets (staffer and organizer), a provincial member's office, a
    lobbyist's office. The new design opens every game at that desk. Each needs a clear lower third, because papers and photographs lie on it.
  - A20: cut `inst-library`, the `hill-*` and `place-*` plates and the desk frames for the two wide strips (about 4.7:1 and 9.4:1) with the subject whole, and mend the coloured
    edge on `place-centre-block`, the title sky and the halo round the tower.
- **AU8:** the first tap on the title has no key sound, because the sound has only just been unlocked. Play it once the context runs.
- **Drawn emblems (new design):** the Social Credit mark is the first that needs one ready.

## Real photographs first: batch A21, and what it changes for A13, A15 and A17 (28 December, 15:05 UTC)

- **A21 is new** (batches.json, chain art, lane art-archive). It looks in the open archives for the rooms, the great moments and the newspaper pictures that were down as "generated". A real room convinces where a made one does not, and it needs no note about a model.
- **A13** starts with the twelve television stills, then the subjects that A21 is not looking for. Before you make a picture for a slot that A21 names, read `/home/user/realism-work/build/art-archive/a21/found.md` (A21 keeps it up to date as it works) or its progress note. Make only what it has left empty.
- **A15 and A17** do the same: a room, a hall or a still life that A21 has filled is not made again. What A21 leaves empty, in the order of its first item, is what A17 makes first.
- **The four pictures that A10 held back are in the game**: spring on the Hill and on the title, the Hill in snow by day (no snow falls out of its blue sky), and Alberta. The alternative texts that A10 listed are corrected. `HELD` in `tools/art/build-index.mjs` is empty.
- **A12 stays skipped.** The owner has not said yes to photographs of real politicians.

## The direction of the game is out, and the first stage starts (28 December, 17:05 UTC)

- **Read `design/GAME-DIRECTION.md`.** It wins over the plan's list of screens and everything older; only the owner's notes win over it. With it: `design/game-batches.json` (50 batches in six stages),
  `design/PLAYED.md` (three fortnights and five counts, played by hand), `design/DESK.md` (the main screen), `design/rules/` (the two tested rule papers) and `tools/bench/lib/` (the models they were tested with).
- **The screen batches V4 to V15 of the realism plan do not start any more.** Section D of the direction says where each has gone. The art and sound batches go on as planned.
- **Stage 1, `december`, is being built now:** S1 (the desk and the morning after), S2 (three evenings and the bells), S3 (the words), S4 (the two fortnights together, at `#december`) and G1a (the seams in the
  engine). It ends there. Nobody starts a batch of the next stage before the owner has played it.
- **The desk is seen from straight above,** because everything that lies on it is flat. The art batch A23 makes its surface in four lights, the things on it and the light that falls on paper, and hands them out
  through `ui/kit/deskset.js`. The photograph from the chair (`room-mp-office`) shows for about a second when the player first sits down.
- **G1a waits for the small end-of-turn request** (`engine/deeds.js`, `engine/turnwords.js`). The lead brings it onto this branch as soon as its builder has finished.
- **For the art lanes, in the order in which the new game needs them:** the pool of prints for invented people (A11); the desk (A23); the room of each starting position (A21 has found some, A17 makes the rest);
  a campaign, an election night, a convention; the night window for the wait.
- **What the lead saw on the preview, and nobody owns yet, goes to the stage that owns the screen:** the newsstand is an empty sheet in the first fortnight (G3 writes the paper of 5 June 1979, G11 lays it out);
  the edge labels of the seating plan touch the frame at 1280 (G8); the photograph above My Office is cut to a strip (the desk takes the place of that page in G7).

## For S4, the two December fortnights together (28 December, 17:54 UTC)

- **The choice must be felt by somebody who never opens a folder.** The diary has 224 hours, so a player can say yes to all four and think that it cost nothing. The desk of S1 has the line for it
  (`diary.over`, and `over` on each person): fill both from the hours that people can have in this fortnight (`open` in S3's file: 30, 76 or 60), whether a folder is taken or not. The line names who pays:
  "That is 10 hours more than people can have. Miss Vail's file pays for it."
- **Ending the fortnight with most of it empty asks once,** as an empty diary does. If no folder is taken and more than half of the hours are free: "184 hours are not spoken for. Take Janet's, take Louise's,
  or leave them as rest?" Rest is an answer, and the morning says what it did.
- **The way back is an object with a line,** not a string. In S3's trial copy the morning page showed "[object Object]" after "The way back". Look at every loss once with your own eyes.
- **The surface of the desk is going to be 1760 by 800 units** at its widest (it was 1280). The first 1280 do not move. If A23's wide pictures are not in yet, the leather fills the rest.
- **One voice for the numbers.** The notice, the whip's card, the bells and the morning page say the same count in the same order: the side that wins first.
- **Faces that fit.** S1 has given every person of the two fortnights one print from the pool. Take that table; do not deal them again.

## The small end-of-turn request is on this branch, and the desk's picture grows (28 December, 18:38 UTC)

- **The end of a turn (commit 1b87659).** The desk writes the whole turn first and the game is saved; then the game master is asked once, for at most 20 short texts, and what comes back
  is laid over the desk's words. `engine/turnwords.js` (`tellTurn`, `askTurn`, `layTurn`) and `engine/deeds.js` are new; so are `ui/kit/people.js` and the panel "What they did about it" in the
  review of the turn. **G1a:** both modules you wait for are here. **S1, S2, S3:** rebase onto it before your last run of the suites; no file of yours is in it.
- `tests/ui/budget.test.mjs`: the byte cap of the first load is 90,000 higher, counted, because of those modules. A module that the title page can reach counts against it. Keep the new screens
  out of the first load: import them when their address is opened, as S1 does. G2 brings both caps down.
- `ui/screens/week.js`: the key to the next turn no longer pulls back a player who has gone elsewhere while the game saves.
- **The sound effects are heard**, all 47 kept (see the owner's notes). They play at their planned level now.
- **A23, S1, S2, S4: `design/DESK.md` has changed.** The wide pictures of the desk are 1760 by 800 units, the first 1280 as they are; `newspaper` and `tag` are new; the crack of the plate has its place.

## The lead has played the two December fortnights (28 December, 22:18 UTC; commit 90cf444 of S4)

Both fortnights to the end at 1280, and at 390 as far as the count. **It is very good, and it must stay what it is.** The last name was called at 135 to 134, and the player stood up: that moment is why
this game exists. Nothing below is a reason to rebuild anything. For S4's checker, the four players and the repair:

1. **After a question that is answered "as you were told", the forecast must not move.** Mr. Saindon said what the card had said already ("It is as you were told: leaning to you"), and the line above went from "it is a tie, and the
   government stands" to "falls by one". The next evening it was a tie again. Say what changed, or let the number stand.
2. **Between the last evening and the bells, somebody was lost, and nobody says it.** "Stands by two" on Wednesday night, "stands by one" on Thursday. The evenings have a line "Since last night"; the bells need one too.
3. **The same line about home twice on one desk.** The plate in the oven stood on two cards of the second desk, and the note on the refrigerator came back from the first. No line of a desk stands on it twice, and none of the
   first desk comes back on the second. If the words don't reach, write two or three more in the same manner (data/matters/december.json).
4. **"224 hours. None is spoken for."** stands in the diary when the evenings have been given to Mr. MacIsaac. Say it so that it is true: the evenings are his.
5. **On a phone, four people stand three and one,** with a hole beside the fourth. Two and two.
6. **The last page does not say that it is the last.** One line above "Begin again": that the two fortnights end here, and that what the player did is kept until somebody begins again.
7. For a screen reader: the line that was read out last at the count stays in its place when the page changes, with the old forecast in it ("stands by two" beside a card that says "by one"). Empty it when the page changes.
8. Look, and leave it if it is meant: the print of somebody who asks for the last time lies face down with the name on its back. I liked it very much. Does a newcomer understand that it can be turned?

## What three players found in the December piece, and what follows for everybody (29 December, 00:15 UTC)

**Read `design/GAME-DIRECTION.md` B18 before you go on.** It is new, it is short, and it goes before the older sections. Three players remembered the people by name; the game under the people has to become as good as they are. By batch:

- **G4 (now being built).** (a) The forecast: B18.2. The sample's whip was right for a careful player and far too hopeful for one who does nothing, because the sentence and the chance were two different sums. Yours is one sum, and the test runs a silent,
  a half-hearted and a careful player, band by band, also for the notice on the desk before the first evening. (b) Arguments wear out across members, by kind: B18.3. In the sample "argue the election" with everybody won more votes than careful play. Test one habit at a time:
  the same argument for all; the first promise on the list for all; pressing; asking and then promising. (c) `nearest` looks through the player's card first: B18.4. (d) `bells(id)` gives the end of the vote for all three ways the player can still choose, with the same draws: B18.5.
  (e) A line for each evening: who moved, by whom, and by how much the count changed.
- **G5 (now being built).** The hours must be felt by somebody who opens no folder: B18.6. Give the desk one number, the hours that people can have this fortnight, and one line for whoever goes over it, with the name of the one who pays. A folder's hours must do what the folder says they do
  ("the count goes up" was not true in the sample). A yes to everybody must leave the player short in at least two fortnights of three.
- **G6.** `scene` and `mark` (B18.1): choose whom to visit, keep the mark as the reason of trust. A folder fills only what is open (B18.8), and never one evening or one flat twice. `word` is refused where the thing ends on its day (B18.7): a flag on the step and a line. After a vote against his own side, the first card
  of the next desk is about that (B18.9).
- **G8.** The House: B18.5 and B18.11. **G9a, G9b:** B18.10. **G10:** the page of the hour is `ui/screens/hour.js`, built by the repair of the December piece; feed it from the engine, and lay it into the wait.
- **G11.** A stranger must know in ten seconds who he is: name, party and place on the brass plate, the first notice on the letterhead of whoever sent it, with the party's emblem.
- **A17 (pictures): these come first, before everything else on your list.** The House with people in it, because every picture we have shows bare benches while 270 members vote. Four pictures, 16:9 and a tall cut for the phone: `event-commons-full` (the chamber full in the evening, from the gallery or from behind the last row: backs, shoulders and
  heads, nobody's face), `event-commons-rising` (one bench getting to its feet, from behind or in silhouette against the lamps), `event-commons-watching` (rows across the floor, out of focus, all turned one way), `event-commons-papers` (paper in the air over the benches). Dark suits, a few dresses, 1979, the green of the benches, the carved oak. No face that
  could be recognized, no lettering, and never the picture of a real sitting. If the generator can't do the benches, light our own empty chamber darker and set rendered or generated figures into the foreground, out of focus. And two for the winter: `region-atlantic-winter` (a harbour town under snow at dusk) and `win-winter` (the office window with snow
  on the sill). Send me one sheet of proofs before you import.
- **A17, the second thing: the places of the hour.** "The hour you gave" (B18.1) is a photograph from edge to edge, with the words over it, and most of its evenings happen where we have no picture at all: in a house, a garage, a hall. Empty rooms and places, 1979, eastern
  Canada in December first, 16:9 with a tall cut, nobody in them, no lettering, each lit by one lamp or one window so that the lower third is dark enough for type: `hour-kitchen-night` (a cold kitchen, two good cups on an oilcloth, one lamp), `hour-lake-morning` (a small lake in a city park with a skin of ice, early light),
  `hour-street-sleet` (a steep street of wooden houses, porch lamps, sleet), `hour-flat-day` (an empty flat over a shop: bare floor, a radiator, odd chairs, a window), `hour-garage-night` (a repair shop with the big door down, a car on stands, one work lamp), `hour-ferry-dusk` (the rail of a ferry, a running sea, lights far off),
  `hour-press-desk` (an editor's desk by night: proofs, a pen, a green lamp), `hour-hall-night` (a small hall with stacking chairs and a microphone, before anybody has come), `hour-car-night` (from the back seat: a windshield, wipers, snow in the headlights), `hour-hospital` (a corridor at night, one door ajar),
  `hour-porch-summer`, `hour-farm-dusk` (a yard light, a grain truck). Generate four of each and keep one, or none: a picture that gives itself away is worse than the region's own. If time runs short, the first seven are the ones that December needs. File names begin with `hour-`, and the index needs nothing new.
- **A15's last three stills** (event-budget, oath-register, cover-election) are rendered at the end of A17 if A15 has left them.

## The repaired end-of-turn request is on this branch (29 December, 00:25 UTC)

Seventeen commits, from "A reply whose stream breaks in the middle is used as far as it is whole" to "The check of the turn's texts leaves honest stories alone", and a new bundle. Two independent checkers
had read and played the first version; one of them has read these repairs as well. What it means for whoever builds now:

- **A reply that breaks off is used as far as it is whole,** whatever broke it (`engine/turnwords.js`, `functions/allpol/api/_lib/schemas.js`). No page may assume that all twenty texts came.
- **The check of texts beside a real name is in one place** (`engine/lint.js`, used by `engine/validate.js`), with tests of its own. G13a builds on it; nobody else changes it. Whoever writes words that
  the desk prints beside a real person runs `tests/engine/lint.test.js` and `validate.test.js`.
- `engine/candidates.js`: only somebody who holds a seat, or seeks one, has a rival for the nomination.
- `engine/deeds.js`: every line of "What they did about it" names its matter. The first sentence stands alone (G10 prints it on the morning page).
- On election week the riding paper leads on its own count. The caption under a picture is its own, or else the headline.
- Still open, and noted for G10: the request after a fast-forward that stops early; blank paper beside a short lead story.
- **`tests/engine/longrun-save.test.js` measures the time of the processor now and not the clock on the wall.** On a full machine "fifty years held" failed for everybody: a year in the 2020s took 36 seconds by the wall and 7.6 of the processor. Measured before and after the repairs, year by year: no difference.
- `tests/ui/budget.test.mjs`: 10,000 bytes more are allowed for the first load, counted, until G2 brings both caps down.
- **The machine is full** (load 50). Run single test files while you work, one browser at a time, and no sweep of games with more than two processes. A long simulation goes at `nice -n 12`.
