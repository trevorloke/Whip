Status: done

# G1a: The seams in the engine

## What the player has
Nothing that can be seen, as the batch asks. Every game plays exactly as it did. Behind it, a game can now be started by the new rules
(`newGame(world, choices, { rules: 'new' })`): its desk opens, a fortnight ends as one, and nothing is asked of anybody yet.

## What landed
- **The one question**: `engine/rules/claims.js` `newWeek(state)`, true when `state.player.claims` exists. Also there: the bar of each claim
  (`BAR`, `CLAIM_BARS`), the list of rules that may move one (`RULES`), the nine that are retired (`RETIRED`), `ruleOf(d)`. In a new game
  `applyDelta` lets a retired rule move nothing, keeps 35 per cent of the objectives, and writes the rule's name in the ledger.
- **`engine/steps.js`**: `place(1..7)`, `endOfFortnight`, `ensureAll`, `begin`, `startOver` (a successor), `firstDay`, `keeperOf(id)`,
  `pauseFor`. In a week the places come in the order 1, 2, 5, 3, 4, 6, 7, where the tested week had them.
- **`engine/acts.js`** (`act`, `because`, `actsOn`, `KINDS`), in new games only. `deeds.js` takes its reasons from it: `weekActs` writes down
  promises and calls left waiting, and a deed carries `act {week, k, n, ref}`. Talks and letters to a person are recorded in `api.js`.
- **`engine/word.js`** (`give, dayFor, due, answer, settle, openTurn, closeTurn, book`), complete, with its numbers in `rules/asks.js`. A word with
  a `src` is judged here; one without is judged in `conversations.js`, as before.
- **`engine/forward.js`** `fastForward(state, world, { weeks, stops, keeper, gm, onProgress, onDesk })`. The old button passes today's values.
- **The other modules of Appendix 3**, each with its functions, a harmless answer and `ensure`; `positions/index.js` `rulesFor(position)` and
  `positions/mp.js`, filled. The ten other positions have the right shape and nothing in it (G26 to G28). `memberOf` already answers.
- **`Game`**: every method of Appendix 3, and three more: `bells(id)` (S2 calls it), `paused()` (what a fortnight that stands still waits for,
  for whoever opens the save there) and `runOn`. `view('sheet')` has S1's keys. `view('desk')` is untouched.
- **`endFortnight()`** always plays two weeks and gives back the morning page, or `{pause, kind: 'count' or 'day', line, week}`. After a pause it is
  called again and goes on. The diary stays; no second desk is dealt; `state.desk.half` holds the middle, and it survives a save.
- **`engine/data.js`** `loadGameData(world)` fills `world.game` (matters, things, december, voices, opening, markedDays, countIssues, keepSeats,
  missing) only when a new game opens. The files inside `matters/` are named by its own index. Four data files of this batch are there, empty.
- State added: `count, desk, contests, acts, settings.level`, in every game when it is opened: 302 bytes. `SAVE_VERSION` is 1.
- Tests: `seams.test.js` (31), `ledger.test.js` (7), a real save from before (`tests/fixtures/saves/before-g1a.allpol`, 83 kB, week 5).
  `_helpers.js`: `game({ rules: 'new' })`, `asPosition(pos, seed, { rules })`, `fortnights(g, n, each)`.

## Files of others that I changed, each by a line or two
- `effects.js`: the rule names, and `setBar(state, path, value, reason, rule)` for a bar that is set and not moved. Twelve direct writes in
  `membership, recordplay, aftermath, defection, elections, office, conventions` go through it, or the ledger would not have seen them.
- `press.js`: the paper of a turn prints what surfaced in either of its weeks. `activities.js` (stress cuts and the repeat penalty stand behind `newWeek`), `conversations.js` (one filter), `ARCH.md` (two rows).
- `tests/engine/aides.test.js`: two calls ask `forward.js`, because the run lives there now. What it does is unchanged.
- `tests/ui/budget.test.mjs` (G2's): the first load has 28 more requests and 75 kB more, the new files. I raised the allowance by exactly
  that and one for `rules/count.js`, by name. G2 must open the title without the engine; until then the title is that much heavier.

## What I measured
|Check|Result|
|---|---|
|Old engine and new, side by side, new keys left out: a member, seeds 44, 7, 101, 2024, 555, 60 fortnights each|the same state after every fortnight|
|The same for the ten other positions, 12 fortnights each; and five seeds with nine weeks run on|the same|
|Target 24, first half: processor time of a turn, five seeds, two runs each, the two engines by turns; at the start|107.5 ms before, 106.6 ms now (0.99; by seed 0.96 to 1.04)|
|The same after twenty game-years|125.9 ms before, 125.4 ms now (1.00; by seed 0.94 to 1.05)|
|Save after twenty game-years|2,199 to 2,638 kB before, 1 kB more now|
|Both full suites on the rebased tree (S1, S2, S3 in it)|engine, content, art and audio 1,081 of 1,081; browser 215 of 215|
|Ledger, new rules: two members for 26 fortnights, ten other positions for 5|every line of a claim's bar names a rule on the list, and the lines add up to what the bar moved|

## What I played
Today's game and this one in the browser, the same clicks for three fortnights at 1280x800 and at 390x844, 52 pages each: every word
is the same, but for the front page's "Most applauded this week" at 1280. That one is not of this batch: both versions give both answers, by how
often a board was drawn before it was read (`ui/forum/boards.js`, the page counter in a post's id decides its applause). Somebody should mend it. The new
desk and morning of S1 on the engine's own answers: they open, and a fortnight can be ended. With no notice the desk shows an empty card (S1).

## For the next batches
- **G1b**: nothing is left over for you from this batch. `turn.js` and `continuity.js` need no more edits: fill in your module.
- **G4**: set `HOLDS_VOTES` in `count.js` to true when `waits()` answers for votes; until then a vote of confidence stops a fortnight as a
  `day`. `ready()` runs just before the House. `count.word`, `standing` and `shut` are already kept by `word.js`.
- **G5**: put the hours' work in `claims.resolve`, and name the rule (`rule: 'claims'` or `'tired'`) in each `applyDelta`. `SPENT_ON` in `claimsmodel.js` has the
  activities of each claim. What the player writes still moves the riding's bar (rule `writing`): the tested week had it silent. Decide it.
  The paper keeps the old career rounds for other positions; Appendix 3 ends them for any player with claims, and so does the code.
- **G6**: `asks.deal(state, world, { week })` is told the week that opens. It runs at the end of the fortnight, and on the first day after `twelve.make`.
  `argue.rooms` names only rooms with something in them. A game that begins again after a death makes a new twelve (`startOver`, `firstDay`).
- **G9a**: a new rule that moves a claim's bar adds its name to `RULES`, or the ledger test stops it. A by-election does not pass place 6.
- **G10**: a story from the past that surfaces in the first week no longer cuts the turn. The papers print it (`press.js`, one word), and it is in
  `state.log` (`baggage_surfaced`): a loss for the page.
- **The bytes of the first load are 6,400 under the cap.** Whoever fills a module before G2 has landed will reach it; G2 first, if it can be.
- While the second suite ran, S1's check and A21 landed: S1's own pages, and pictures. After the last rebase I ran the 143 tests of those files
  and of this batch: all passed. A new game reads S3's files. Hours: about two of building, one and a half of testing and waiting in the queue.

## Checked
By somebody who did not build it, on seeds of his own. The batch does what its entry asks. Five small things were wrong, all in games with the new rules only.
- **Tried**: the two engines side by side by the old rules, with a restless player (five members for 60 turns, the ten other positions for 24, one game of one-week turns):
  the same state after every step. Four saves of the old engine opened in both: the same game on. A turn takes 101 ms before and 102 now at the start, 166 and 173 after thirteen years (1.04). By the new rules:
  all eleven positions, 20 years, an election in either week, a retirement and a successor in the middle, a reload at a pause, and most older engine tests with the new
  rules forced on: no bar moves without a named rule. S1's desk and morning on the engine, and today's game, three turns each at both sizes.
- **Mended**, each with a test that failed before: a chapter of the past told in the middle of a game moved bars past the ledger (new rule `past`); the desk in the middle
  of a fortnight, and the morning page once the next desk was open, were dated a week late; two presses on the end of a fortnight ran it twice and asked the game master
  twice; `runsOn()` answered for the old turn, so the player's question in the second week was refused; a word to somebody who then died counted as broken.
- **Left**: `state.acts` and the closed words of `player.promises` are never folded (93 and 132 kB after 20 busy years): G4 and G6, see `compact.js`. An arc's deadline, a party's
  decision and a step of a convention cut the old turn and pass in the new one: the desk (G6) must say so beforehand. A fortnight still stops for another party's convention.
