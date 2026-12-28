# AllPol: build architecture for M0 + M1a

Stage 1 (architect) output, **revision 2**. It turns DESIGN.md (revision 4) and the owner's latest request into a module map, data schemas, a state shape, the weekly pipeline, the visual layer, the screen list, the test and simulation plans, and **four** work packages (ENGINE, CONTENT, ART, CLIENT) that separate builders run in parallel without touching each other's files. Where DESIGN leaves a question open, §15 picks a default; builders follow it and do not reopen it.

**What changed in revision 2.**
1. **Fun and visuals are a first-class requirement** (owner: "make the game fun, add visual elements including photos/caricatures for each character in the game, party logos, news story things, etc… very interactive and fun"). A new **ART** package (§9) owns faces (licensed photos and a procedural caricature for everyone, including the player's own), original party emblems, the Canada map and the Commons chamber, the news kit (front pages, TV and radio cards, ticker, poll charts, editorial cartoons, Hansard, the gossip column), badges, stamps and the animation kit. ENGINE exposes the data those need (§8.2), CLIENT turns them into lively screens (§10).
2. **The server contract now exists** (`allpol-api/allpol/API.md`): `GM-CONTRACT.md` v1.1 matches its transport (`POST /allpol/api/v1/gm/<kind>`, `{v:1, data:{…}}`, its SSE events), and `engine/gm-schemas.js` is `1.1.0` (adds the `callin` commentary kind, the server endpoint paths and the doc-kind mapping).
3. **One id scheme for people and ridings**, in the new binding module `engine/ids.js` (real people `npc_<slug>`, fictional `fic_<slug>`, generated `gen_NNNN`, player `pc_0`; ridings `ON-071`). It replaces revision 1's `mp_ON-071`.
4. **Economy module name** follows `design/BUDGET-ECONOMY.md` §9: `engine/econ.js` (not `economy.js`).

**Revision 3 (integration after the owner's M1a review; owner answers 25–30 in `owner-answers-2.md`). Where this note and older text below disagree, this note wins.**
1. **Drawings only, never photos** (answer 26). `assets/portraits/`, the portrait fetch and the photo toggle are gone; `face()` always draws the poster portrait. D26 and D27 and the photo rows in §4 and §9 are superseded.
2. **Real 1979 press** (answer 27). `data/outlets.json` lists real outlets (Globe and Mail, Le Devoir, Toronto Sun, CBC's The National, The Canadian Press, a real paper for every riding through `ridingPapers` and the `O-local-<riding>` aliases). Every story, headline, byline and quote is invented; mastheads are original period-style drawings, never copied logos; the alternate-history notice stays. D29 and the fictional names in §4, §8.2 and §9 ("The Nightly", "DBC", "The National Ledger") are superseded.
3. **Each paper leads with its own story** (`engine/press.js`): `weekStories` (fired anchors, then live issues rotated by week) and `leadPlan` (each outlet's beat and slant against CONTENT's `leadTopics` and `leadAngles`; never a headline or a lead face another outlet already used). The MockGM and `assembleFeed` share the plan; French papers print French. Outlets publish only between their `start`/`end` dates; `mediaCalendar` closures run on the Wire in their week.
4. **The House is a Westminster chamber** (answer 25): `art.chamber` draws the Speaker, the Table, the Mace, the Bar and facing benches; the House hub, the chamber page and vote night use it (portrait orientation on phones).
5. **The game books no hours** (answer 30): `beginWeek` opens the week empty, keeps a preset in `player.hours.suggested` (shown as the aide's suggestion; `Game.useSuggestion()` books it) and carries over only a Standing Plan the player set. Fast-forward books the suggestion, since the player chose to skip ahead.

**Scope.** M0 (engine with no AI, data, tests, headless sims) plus M1a (the first playable slice: a PC backbencher from 4 June 1979 to the 13 December 1979 vote and its chapter end). Everything else in DESIGN is out of scope except where the **data model** must already carry it (§14.5 "the data model supports every track from v1").

**Companion files written in Stage 1 and binding:** `GM-CONTRACT.md` (client ⇄ server ⇄ model shapes), `engine/gm-schemas.js` (structured-output schemas, limits, kind settings), `engine/ids.js` (ids).

---

## 0. Ground rules for every builder

1. **Static ES modules, no build, no runtime dependencies.** The game is served as plain files at `/allpol/` (Cloudflare Pages, repo root served). `import` paths are relative and end in `.js`. No bundler, no npm packages at runtime. Node 22 is used only for tests, sims and dev-time scripts (`tools/`, `art/build/`). Playwright is preinstalled: `createRequire(import.meta.url)('playwright')` resolves to `/opt/node-tools/node_modules/playwright`; **never run `playwright install`**.
2. **Determinism.** All randomness goes through `engine/rng.js` (§3). `Math.random`, `Date.now()` and `new Date()` without arguments are forbidden in `engine/` (a test greps for them). Game time comes from the state. ART's generators are seeded too (from the person's id), so a face never changes between loads.
3. **Code owns every number** (DESIGN pillar 1). The GM returns scores, choices from menus and words. `engine/validate.js` checks every result. **Visual juice never moves a number**: milestones, the heckle meter, cartoons, the ticker and animations are presentation of code results.
4. **Engine purity.** `engine/*` never touches the DOM, `window`, `fetch` (except `gm.js` and `data.js`, which take an injectable `fetchImpl`), `localStorage` or IndexedDB (except `save.js`, behind an adapter). Every engine module runs unchanged in Node, the browser and a Worker. **`engine/` never imports `art/`, `ui/` or `gm-prompts/`.**
5. **Realism** (owner answer 14: "as realistic as possible"). Real 1979 people, dates, seats and procedure come from `data/` with a confidence tag (`firm | fairly_sure | ? | est`). Nothing marked `?`/`est` is ever *stated as history* in UI text or prompts; it is phrased vaguely or replaced by a fictional stand-in, and the data says so. The real-people rules (DESIGN §12.4) are absolute and apply to art too (§9.1).
6. **No runtime hotlinking.** Every image, font fallback and SVG ships in the repo (`assets/`, `art/`). The only external requests the game may make are Google Fonts and its own `/allpol/api/`. A Playwright test fails on any other request.
7. **Phone first.** Every screen works at **390 px** with a 16 px side gutter, 44 px touch targets and no horizontal scroll, and at desktop widths. Animations respect `prefers-reduced-motion` (and a Settings toggle): reduced means instant end states, no scrolling ticker, no shakes.
8. **Never edit `/home/user/whip`** (its working tree, `main`, or `allpol-api`). Work only in this worktree on branch `allpol-game`. SOURCE data produced by other processes lives in `/home/user/whip/allpol/data` and `/home/user/whip/allpol/design`: read it there, **re-copy the latest version into this worktree at the end of every stage**, never edit those files here (§4.1).
9. **Stay in your directories** (§2). If you need something from another package that does not exist yet, code against the interface in this file and stub it inside your own directory; report the gap in your handback.
10. Commit at the end of your stage on `allpol-game` with a clear message, a blank line, then the two attribution lines from the task.

---

## 1. Shape

```
browser ─────────────────────────────────────────────────────────────────────────────────────
  index.html ─► ui/app.js (router, screens, interactions; vanilla DOM)
                   │ imports engine/api.js (game state and view models)
                   │ imports art/index.js  (faces, emblems, maps, chamber, news kit, badges, anim)
                   ▼
  engine/api.js  (facade: Game object, view models)
     ├─ ids, rng, time, data, rules/*, state, effects, creation, activities, writing, riding,
     │  npc, conversations, deck, menaces, careers, world, econ, press, events, house, seats,
     │  milestones, turn, views, save, lint
     ├─ gmreq.js   builds GM payloads (L1/L2/L3) from state
     ├─ gm.js      RemoteGM (fetch + SSE) | MockGM (desk mode, tests, sims)
     └─ validate.js + gm-schemas.js   (shared with the server)
                   │  POST /allpol/api/v1/gm/<kind>   {v:1, data:{campaign_record, recent, request, submission, doc_kind, group, lang}}
                   ▼
server (branch allpol-api; Pages Functions) — at merge imports gm-prompts/*, engine/validate.js, engine/gm-schemas.js
                   ▼
Claude API (claude-opus-5-5)

art/ is pure presentation: functions from plain view-model JSON to HTML/SVG strings, plus a small
DOM animation kit that only touches elements it is handed. It imports nothing from engine/ except ids.js.
```

---

## 2. Directory map and ownership

All paths are under `allpol/` in the worktree. **Ownership is exclusive**: only the owning package creates or edits files there.

| Path | Owner | Contents |
|---|---|---|
| `DESIGN.md`, `SETUP.md`, `design/**`, SOURCE files in `data/` (§4.1) | — (read-only here) | Copies from `/home/user/whip/allpol/`; re-copied at the end of each stage, never edited |
| `ARCH.md`, `GM-CONTRACT.md` | Architect; later INTEGRATION only, except GM-CONTRACT.md which ENGINE may amend (§16) | This file; the GM contract |
| `package.json` | Architect, then ENGINE | `"type":"module"`, test scripts. No dependencies, ever |
| `engine/**` (incl. `engine/ids.js`, `engine/gm-schemas.js`) | **ENGINE** | All game logic (§3), including `engine/rules/**` |
| `sim/**` | **ENGINE** | Headless persona sims (§14) |
| `tests/engine/**`, `tests/fixtures/**` | **ENGINE** | `node --test` engine tests; fixture mini-world; GM fixtures |
| `data/**` (except SOURCE files) | **CONTENT** | World data and text (§4.2) |
| `gm-prompts/**` | **CONTENT** | GM bible and per-kind instructions as ES modules (GM-CONTRACT §2) |
| `tools/**` | **CONTENT** | Dev-time Node scripts that build `data/*.json` and the bible from SOURCE files and research caches |
| `evals/**` | **CONTENT** | Judge starter corpus (40) and real-person safety set (50) |
| `tests/content/**` | **CONTENT** | Data integrity, cross-reference, prompt render and token-budget tests |
| `art/**` | **ART** | Render modules, `art.css`, the animation kit, hand-tuned looks, `gallery.html`, dev scripts in `art/build/` (§9) |
| `assets/**` | **ART** | `assets/portraits/*.jpg`, `assets/CREDITS.md`, `assets/cartoon-scenes.json`, `assets/icons/` if any |
| `tests/art/**` | **ART** | Node tests of the render functions and asset policy; a Playwright gallery screenshot test |
| `index.html`, `ui/**` | **CLIENT** | App shell, screens, components, styles, UI strings |
| `tests/ui/**` | **CLIENT** | Playwright flows, `serve.mjs` static server, screenshots (`shots/` gitignored) |
| repo root (`/index.html` hub, `/README.md`) | INTEGRATION only | The hub card links to `allpol/` only when the slice ships; **no real person's photo or caricature on the hub card** (§9.1) |

**Allowed imports across packages** (test-enforced where marked ✓):
- CLIENT imports `engine/api.js` (and through it what it needs) and `art/index.js`. It reads no `data/` file directly. ✓
- ART imports only `engine/ids.js` from `engine/`. ✓ It never imports `ui/` or `gm-prompts/`. ✓
- ENGINE imports nothing from `art/`, `ui/` or `gm-prompts/`. ✓ Its `data.js` loads `data/*.json` **and** `assets/cartoon-scenes.json` (the scene catalogue is data the engine picks from, §9.7).
- CONTENT's `gm-prompts/` imports `engine/gm-schemas.js` only. `tools/` may import `engine/ids.js`.

---

## 3. Engine module map (`engine/`)

DESIGN §16 M0 names `state, rng, time, effects, validate, house, seats, npc, events, careers`. The rest are needed for M1a. Each module exports pure functions `f(state, world, ...args)` that **mutate the working state passed in** and return a small result; `turn.js` clones the state (`structuredClone`) at each commit boundary so a failed resolve never corrupts the live game. `world` is the immutable data loaded once by `data.js`.

| Module | Responsibility | Key exports (indicative; ENGINE finalizes names in JSDoc) |
|---|---|---|
| `ids.js` | **Written in Stage 1, binding.** `slug`, `realId(name, prov?)`, `fictionalId`, `generatedId`, `playerId`, `ridingIds(ridings)`, `personKind(id)`, `PROVINCES`, `PARTIES` | as listed |
| `rng.js` | Seeded randomness, **order-independent**: every roll derives its own stream from `(seed, week, ...keys)` so modules can be built and reordered without changing each other's results | `hashSeed(...parts) → uint32`, `rngFor(state, ...keys) → {next(), int(a,b), pick(arr), chance(p), normal(mu, sd), shuffle(arr)}` (mulberry32 over an FNV-1a hash) |
| `time.js` | Calendar and eras. Week n starts on **1979-06-04 + 7(n−1)** (Monday). Dates are ISO strings; arithmetic on UTC days only | `weekStart(n)`, `weekOf(isoDate)`, `weekLabel(n)`, `weeksInHouse(state)` = floor((weekStart − 1979-05-22)/7), `era(n)`, `isSitting(state, n)` (from `data/calendar-1979.json`), `quarterOf(n)`, `isFirstWeekOfMonth(n)`, `diary(state, n)` (the seven days with fixed blocks, holidays and dated events, for the desk diary) |
| `data.js` | Loads the world: `fetch` in the browser (relative to `import.meta.url`), `fs` in Node. Derives indexes (ridings by id/province, NPCs by id/party/riding, anchors by week). Light schema checks; reports missing files instead of crashing | `loadWorld({base, fetchImpl}) → World` |
| `rules/*.js` | **All numeric rule tables from DESIGN**, frozen: `activities.js` (§5, §2.3), `writing.js` (kinds, word bands, rubric weights §13.3, bands §13.4), `creation.js` (§3), `npcTraits.js` (§11.3), `thresholds.js` (§4.4, §4.5 bars, §10A.2, §6.2), `balance.js` (every tunable: caps, dampeners, attendance, deck odds, heckle weights) | Plain objects keyed by the §4.4 ids |
| `state.js` | The state shape (§5): `newState`, `migrate` chain, invariants | `newState`, `migrate`, `checkInvariants(state) → errors[]`, `SAVE_VERSION` |
| `creation.js` | Session zero and character creation: BP ledger and caps (§3.8, §3.11), archetypes, riding price and modifiers, locked ridings, displacement of the real 1979 MP, the player's people, **the player's look** (an opaque object from the avatar builder, §9.3, stored as `player.look`) | `catalog(world)`, `bpPreview(world, choices)`, `applyArchetype(world, id)`, `ridingsForPicker(world, party)`, `finalize(world, choices, seed) → state` |
| `effects.js` | The one way meters move: deltas with reasons, the stat curve `(1 − stat/100)^0.7`, weekly caps, bio cap ±15%, repeat dampeners; **ledger entries** naming every dampener | `applyDelta(state, {path, amount, reason, source, kind})`, `ledgerFor(state, week)`, `DAMPENERS` |
| `activities.js` | Hours budget (§2.3), fixed blocks, presets, Standing Plan, plan validation, expected-effect ranges, resolution of hours-only activities, the 4-week repeat window | `hoursBudget`, `fixedBlocks`, `validatePlan`, `expected`, `resolveActivities` |
| `writing.js` | Briefs, the aide's pre-read, aide drafts (0.5×), Q and Score (§13.4), bands, reach and pickup (§13.4), Triumph tracking; **the player's story** for the front page when a pickup roll succeeds (outlet by reach channel, headline from `headline_if_picked_up` or a template, `quotable`) | `briefFor`, `preRead`, `scoreJudgement`, `applyDocument`, `pickupStory` |
| `riding.js` | Casework queue, association, donors and money pots (§4.1), local notables, doorstep facts | `tickRiding`, `doorstepFacts` |
| `npc.js` | NPC records (static card from data + dynamic state), regard (§4.5), trust, favours, memories, perceptions, impressions, tiers and promotion, the utility action chooser (§11.5) with pacing caps, cast storylines, rivals' quarterly drift, generation of fictional people (names, gender, birth year; **no look**: ART derives faces from the id, §9.3) | `initNpcs`, `regard`, `label → {label, range, band5}`, `addMemory`, `chooseActions`, `resolveMoves`, `generateNpc` |
| `conversations.js` | Threads and channels (§11A): open (reachability roll), allowance (24/week; note free), hours per channel, code-built menus, deal acceptance, promises ledger and the Unreliable tag, leak rolls and "seen together", NPC openers, lapses, close-and-summarize; **scrums** (2–3 reporters present, the asker rotates, 3 exchanges, on the record) | `openThread`, `buildMenus`, `applyReply`, `openers`, `leakRolls`, `closeIdle`, `openScrum` |
| `deck.js` | Opportunity deck (§2.5): draw 3, hold 5, expire after 4 weeks. **No temptations in M1a** | `drawCards`, `playCard` |
| `menaces.js` | Rumour, Evidence, Nerve, Stigma and baggage (§3.8, §10A.2 thresholds) | `tickMenaces`, `thresholdEffects`, `surface` |
| `careers.js` | Track interface (federal implemented; provincial, municipal, media stubs with schemas), posts and tiers, gates, Merit and slates for tier-0.5 rounds, confidence bars and their 30/15 thresholds, quarterly objectives, "next door", debriefs | `TRACKS`, `bars`, `objectives`, `gates`, `nextDoor`, `selectionRound` |
| `world.js` | Weekly world tick: Gallup drift with named drivers and decay, the monthly published poll with its **inputs footnote** (§9.3), discontent (§11.6), honeymoon, divergence (§12.3) | `tickWorld`, `publishPoll`, `discontent` |
| `econ.js` | Indicators from `data/economy-1979.json` (CPI, unemployment, Bank rate, prime, oil, C$). **M1a:** the hands-off path interpolated weekly from the quarterly model plus anchor shocks. The `design/BUDGET-ECONOMY.md` §2 model is ported from `design/calibration/econ-sim.mjs` behind `stepQuarter(state, world, policy)` (pure, seeded); its hands-off run must match the prototype to 0.05 points per series; the §10 tolerance gates are **reported** by `sim/econ.js` in this stage. `fiscal.js`, `measures.js`, `bank.js`, `budget.js`, `regulation.js`, `regions.js` are reserved names for M2 | `tickEconomy`, `stepQuarter`, `indicators(state)` |
| `press.js` | **The news feed** (§8.2): Gallery Gossip selection (truth flag, about 2 true in 3), Commentariat and phone-in voices, the **cartoon pick** (scene from `assets/cartoon-scenes.json` by topic and satire dial, cast from the week's newsmakers, real-person-safe scenes only), front pages per outlet, the TV bulletin, the radio Open Line, the ticker, Hansard records, the player's story, the doorstep read | `pickGossip`, `commentaryVoices`, `pickCartoon`, `assembleFeed(state, world, worldTurn) → Feed`, `hansardEntry` |
| `events.js` | Anchors (hard/soft, preconditions, p_hist × (1 − δ), branch cards), pool candidates (3–6), arcs (§10.1, pitch-a-project), set pieces (prologue, Prince Albert, the December vote), fast-forward stops | `anchorsDue`, `fireAnchor`, `candidates`, `applyEvent`, `openArc`, `tickArcs`, `stopConditions` |
| `house.js` | QP roster (maiden question guaranteed in the first sitting month), S.O. 43, maiden speech, committees, **divisions** (attendance × whip compliance per MP, pairs, the SoCred `Deal`), missed-vote risk; **seat plan** of the chamber (every MP's bench and seat, §9.5) and the **division sequence** (who stands, in what order, for the vote animation); the **heckle meter** for QP (0–100, cosmetic) | `qpRoster`, `division → {yeas, nays, abstain, absent, byParty, byMp, sequence}`, `seatPlan(state)`, `dealScore`, `confidenceVote`, `heckle(result)` |
| `seats.js` | The seat model (§9.3) on all 282 ridings, by-elections (swing × 1.5 against the government), the 1980 replay harness | `baseShares`, `projectRiding`, `projectAll`, `byElection` |
| `milestones.js` | **Cosmetic milestones** (badges): checks the `data/milestones.json` tests after each judged document and at each wrap; records `{id, week}`; never moves a meter and is never an Accomplishment (§4.6 stays the only gate currency) | `checkMilestones(state, world, trigger) → newlyEarned[]` |
| `turn.js` | The weekly pipeline (§6): `beginWeek`, `resolveWeek` (code order) → the desk's words → feed → wrap; NMR; the slice ending | `beginWeek`, `resolveWeek` |
| `steps.js` | The seams of the new rules: seven places in a week and the end of the fortnight (design/GAME-DIRECTION.md Appendix 3); nothing runs there in a game with the old rules | `newWeek`, `place`, `endOfFortnight`, `ensureAll` |
| `forward.js` | Running on: weeks that pass while somebody else keeps the diary | `fastForward`, `canFastForward` |
| `turnwords.js`, `deeds.js` | The words about a finished turn (§6.3, step 19): the desk's summary, what people did about the player and why, then the one small `world_turn` request, and each text of its reply laid over the desk's | `tellTurn`, `askTurn`, `layTurn`, `tellPeople` |
| `aides.js` | The aides (owner feedback 7 Dec): during a fast-forward, or on request, the player's staff (or the position's equivalent) answer everything waiting in the player's name by standing instructions: answered, accepted, declined with a reason, or held with a holding reply; the "While you were away" report; worth by who answered; the stops | `sweep`, `beginAway`, `endAway`, `aideStop`, `awayView`, `instructionsView`, `setInstructions`, `answerLetter` |
| `post.js` | The post: the week's letters, fitted to the position and written from the live issues and the riding | `deliverPost`, `writeLetter`, `letterOptions`, `LETTERS` |
| `views.js` | Pure selectors that turn state into the view models the CLIENT renders (§8). The **only** state reader the UI uses. Every person in every view is a **`Who`** (§8.2) | `deskView`, `composerView`, `threadsView`, `threadView`, `intrayView`, `houseView`, `chamberView`, `caucusView`, `ridingView`, `rolodexView`, `npcCardView`, `pulseView`, `mapView`, `careerView`, `feedView`, `papersView`, `gossipView`, `hansardView`, `wrapView`, `ffView`, `voteView`, `endingView`, `creationCatalog`, `bpPreview` |
| `gmreq.js` | Builds GM payloads from state (GM-CONTRACT §4–5); tag-strips player text | `buildPayload(state, world, kind, args)` |
| `gm.js` | The adapter: `RemoteGM` (API.md transport, SSE, live-text extraction, desk fallback) and `MockGM` (deterministic desk heuristics, canned lines, templates; `judgePolicy` for sims); hold queue | `createGM(opts)` (GM-CONTRACT §6) |
| `validate.js` | Hand-written validators for every GM kind (GM-CONTRACT §7, tolerant of the server's placeholder shapes, §10), shared with the server | `validate(kind, raw, payload)` |
| `gm-schemas.js` | Output schemas, enums, limits, kind settings, doc-kind mapping (**1.1.0**, Stage 1) | see file |
| `lint.js` | Tag stripping; anachronism lint by game date (`data/lexicon.json`); real-person-near-misconduct lint; meta lint | `stripTags`, `anachronisms`, `realPersonHits`, `metaLint` |
| `save.js` | Snapshot + append-only log, `migrate()`, gzip via `CompressionStream` when present, IndexedDB adapter (browser) / memory adapter (Node), export/import, autosave, pruning of `aiResults` | `createStore`, `serialize`, `deserialize`, `exportBlob`, `importBlob` |
| `api.js` | **The facade the CLIENT uses** (§8) | `loadWorld`, `newGame`, `loadGame`, `Game` |

---

### 3.x The backstory (owner, 7 Dec: character creation and backstory)

Creation is a life told in five questions; the old Bio Point ledger survives only as `creation.bpPreview`, the validator for choices made the old way (archetypes, tests).

| Module | What |
|---|---|
| `life.js` | The cards (positions, trades, temperaments, catches, ambitions, the question that fits each position) and the sheet they give: `attrsFromLife` (every path has the same number of attribute steps), `lifeToChoices`, `lifeErrors`, fine-tuning (`tuneMove`). |
| `rules/offices.js` | Offices held (mayor to Premier, union hall to pulpit), the governments and premiers of each province 1945–79, the provincial and civic banners, big-city mayors, the towns of the period with their papers, the "known for" cards. |
| `record.js` | Pure: an entry's title, weight and banners; `newEntry` (pre-filled suggestions); `checkRecord`/`applyFix` (a possible life, with fixes instead of errors); `neighbours` (real figures as predecessors, successors, colleagues, opponents); `recordEffects` (standings, files, expectations, with the reasons in plain words); `presentOffice`. |
| `biography.js` | Pure and seeded: `compose` (the life story, the press kit, the signature, the hometown paper, the timeline) and the player's edits (`syncBio`, `editBio`, `resolvePending`: an edited paragraph is never overwritten; an update is offered beside it). |
| `backstory.js` | In the state: `applyBackstory` (called by `finalize`), `settlePeople` (the people a record implies, canon, what real figures remember), `writeBio`, `backstoryView`, after the start `setBiography`, `addToRecord`, `amendRecord`, `answerLater`, and `adoptOldSave`. |
| `recordplay.js` | In play: `tickRecord` (weekly: the record's people ring, a change of colours, a present office's election), `recordQuests`, `raceSupport`, `presentLean`, `recordReach`, `homecoming`, and what the game master and the desk read (`recordBrief`, `recordHints`, `recordAdvice`, `recordAnswers`, `recordTopic`). |

Player fields: `life` (the answers), `record[]`, `recordPeople[]`, `styledAs`, `stature`, `expect {level, label}`, `bannerMismatch`, `present` (a sitting mayor's or provincial member's office), `cityStanding`, `bio` (text) with `bioMeta {paras: [{key, auto, text, mine, pending}]}`, `bioKit`, `bioSig`, `paper`. Client: `ui/screens/create.js` (the builder), `ui/kit/officeform.js` (an office as a sentence with tappable blanks), `ui/screens/story.js` (the Career page's story panels), `ui/forum/recordposts.js`, `ui/styles/life.css`.

## 4. Data files and schemas

### 4.1 SOURCE files (produced elsewhere; copied in, never edited here)

| File | From | Notes |
|---|---|---|
| `ridings-1979.json` | `/home/user/whip/allpol/data/` (rebuilt 2026-12-05 from Wikipedia; see `ridings-1979.SOURCES.md`) | 282 records: `name, province, provinceCode, region, setting, language, margin, margin1979Pct, winner1979, winner1979Name, secondPlace1979, candidates1979[], votes1979, shares1979 {PC,LIB,NDP,SC,OTH}, electors1979, turnout1979Pct, totalValidVotes1979, result1980 {winner, winnerName, shares, votes, marginPct, heldOrGained}, confidence{}, sources{}`. **Real 1979 and 1980 vote shares are present**, which settles §9.3's base shares (no estimate needed) and the 1980 replay test |
| `ridings-1979.SOURCES.md` | same | Provenance and gaps |
| `machinery-1979.json` | same | The Clark ministry on 4 June 1979: `portfolios[]` (minister, seat, department, units, budgets [est]), `cabinetStructure` (inner cabinet, committees, PEMS envelopes), `legalMechanisms`, `reorganizationHistory`. M1a uses it for the ministry roster, regional ministers, "lobby a minister" targets and the QP minister for a file. Machinery editing (owner answer 15) is a PM feature (M7) |
| `economy-1979.json` | same | Macro baseline, provinces, fiscal, the Crosbie budget measures, energy, monetary, model parameters [est] (owner answer 16). The quarterly WORLD input series live in `design/calibration/econ-sim.mjs`; CONTENT extracts them to `data/world-1979-1984.json` (the name BUDGET-ECONOMY §9 uses) so the engine never imports from `design/` |
| `design/MACHINERY.md` | `/home/user/whip/allpol/design/` (owner answer 15 companion) | Machinery of government design. Its §12.3 puts **M0**: schema split into Posts/Departments/Units with derived W and H (headless), and **M1a**: read-only Portfolio card and unit risk feeding event candidates. M1a here takes only the read-only parts (§15 D20); `engine/machinery.js`, `levers.js`, `npc_pm.js` are reserved names for M2+ |
| `design/BUDGET-ECONOMY.md`, `design/calibration/econ-sim.mjs`, `design/calibration/counterfactuals.mjs` | same (owner answer 16 companion) | The quarterly macro model and fiscal block. `econ-sim.mjs` is the reference prototype; ENGINE ports it into `engine/econ.js` (the companion's name). Its §10 M0 tolerance gates are **reported** by `sim/econ.js`, not gated, in this stage. M1a shows the read-only Economy card (BUDGET-ECONOMY §12.1 item 8) on the Pulse and the riding cork board |

### 4.2 CONTENT-built and CONTENT-authored files

Every record that states history carries `conf` (`firm` \| `fairly_sure` \| `?` \| `est`, matching `machinery-1979.json`) and, where the fact came from a cached source, `src`. Research caches the builders may read (never ship): `/tmp/claude-0/-home-user/0ef9c887-c1c9-5f5d-9b90-38da68fdd499/scratchpad/allpol/` (research-*.md, design-npcs-narrative.md, MECHANICS-CATALOGUE.md, owner-answers-2.md, and `src/` with `mps31.json` (284 MPs of the 31st Parliament with first-elected year), `people.json` (260 Wikipedia articles), `Clark_ministry.txt`, budget and economy pages).

| File | Built from / by | Schema (all ids are stable strings) |
|---|---|---|
| `ridings.json` | `tools/build-ridings.mjs` from `ridings-1979.json` + `machinery-1979.json` + `npcs-core.json` | `[{id: "ON-071" (`engine/ids.js ridingIds`; never renumbered), name, prov, region, setting, language, margin, marginPct, electors, baseShares: {PC,LIB,NDP,SC,OTH} (= shares1979 / 100, sum 1), winner1979, mpNpcId, locked: bool, heldBy: npcId|null, lockReason: "leader|minister|speaker|house_officer|anchor"|null, travelBand: 0|4|8|10|12|16, personalVote: {party, pts, conf:"est"}|null (Prince Albert: Diefenbaker), shares1980, winner1980, conf}]` |
| `npcs-mps.json` | `tools/build-mps.mjs` from `ridings-1979.json` (winner names) + `src/mps31.json` (first-elected year, Wikipedia page title) + `src/people.json` | One minimal record per sitting MP (282): `{id: realId(name) (`engine/ids.js`; collisions get `_<prov>`), name, real: true, verified: "wikipedia", wiki: "Gordon Taylor (politician)", party, ridingId, prov, firstElected, born (if in people.json, else null), gender (`m`/`f`; the 10 women of 1979 named explicitly; `?` when unsure), tier: "B"}`. Core figures below override these by id |
| `npcs-core.json` | Hand-authored from research-parliament.md, design-npcs-narrative.md §5.4, `people.json`, `Clark_ministry.txt`, `machinery-1979.json` | ~60–80 real figures (DESIGN §11.3 schema): `{id: "npc_joe_clark" (realId), name, real: true, verified, wiki: "Joe Clark", gender, born, anchor: "fixed|soft|free", deathDate?, tier: "S|A", status, party, prov, ridingId|null, offstage: bool, roles: [{office, file?, since, conf}], bio: {born, hometown, career, languages: {en, fr}}, stats: {debate, organization, media, policy, fundraising, integrity, profile, health}, ideology: {econ, fed, quebec, energy, social, continental}, traits: [], ambition: {target, drive, horizonWeeks}, fear, loyalties: [], factions: [], voice: {register, tics: [], sample}, guardrails: "Play as the 1979 public figure; never invent private misconduct, health or family events.", realQuotes: [{text, src, conf}], conf: {}}`. Must include: the PC Tier S cast (Clark, Crosbie, Baker, MacDonald F., Stevens, Nielsen, Mazankowski, Hnatyshyn, Mulroney offstage, the regional ministers), the rest of the ministry as Tier A, Roy + the other five SoCred MPs, Trudeau, MacEachen, Chrétien, Lalonde, Broadbent, Knowles, Rae, Jerome (Speaker), Schreyer (GG), Diefenbaker (deathDate 1979-08-16), Wagner (senator, deathDate 1979-07-11), Stanfield, Turner (offstage), the ten premiers (Tier B with cards), Hovdebo (Prince Albert). **Chief Government Whip only if verified** (§15 D2) |
| `npcs-fictional.json` | Authored | Ids `fic_<slug>`. Each has `gender`, `born` and an optional `lookHints` (`{hair, glasses, facial, outfit}` words from §9.3's lists; ART fills the rest from the id seed). The 12 Press Gallery reporters (§11.2 names and outlets; each with a `beat` and a byline style), the fictional **Ontario/regional deputy whip** per region (the player's day-to-day whip contact), the PMO "confidant" slot, fictional lobbyists, the riding-people templates (association president, treasurer/agent, executive, LA, secretary, constituency staff, notables, local rival, local editor, phone-in host) as generator templates with `{role, archetype, traitsPool, voiceRegister, storylineIds}`. Fictional people may hold secrets (§11.4) |
| `names.json` | Authored | Name pools by region × language × gender × birth decade (first, last), for generated people |
| `archetypes.json` | Authored | 12 quick-start archetypes (schema), **3 enabled for M1a** (PC: Peterborough schoolteacher; Calgary oilpatch lawyer; Nova Scotia fisheries Tory) as full creation `choices` objects (§8 `Choices`), each on an **unlocked** PC-won riding |
| `calendar-1979.json` | Authored from research-procedure.md §1–2 | `{sittings: [{from: "1979-10-09", to: "1979-12-14", session: 1}], recessWeeks, holidays: [{date, name}] (Dominion Day 1 Jul; Thanksgiving 8 Oct 1979; Remembrance Day), supplyPeriodEnds: ["12-10","03-26","06-30"], caucusDay: "Wed", provincialElections: [{prov:"NL", date:"1979-06-18", conf:"firm"}, …schema for the rest], conf}` |
| `anchors-1979.json` | Authored from DESIGN §12.2 + research-events.md §1.1 | June 1979 → Feb 1980: `[{id: "H-1979-07-11-wagner", date, week, kind: "hard|soft|setpiece|provincial", title, preconditions: [], p_hist, domain, weight, realOutcome, levers: [], effects: {gallup: [{party, amount, decayWeeks, label}], meters: [], flags: []}, fastForwardStop: bool, branchCard?: id, factIds: [], conf}]`. Includes: swearing-in (wk 1), NL election (wk 3), Wagner (wk 6, toggle), Dominion Day, Diefenbaker (wk 11, toggle) and the Prince Albert vacancy, the by-election call and polling day 19 Nov (wk 25), the Throne Speech 9 Oct (wk 19), Jerusalem embassy dropped 29 Oct (wk 22), Mississauga derailment 10 Nov (wk 23, regional), Trudeau's resignation 21 Nov (wk 25, soft, p≈0.85), the Crosbie budget 11 Dec and the subamendment vote 13 Dec (wk 28), dissolution 14 Dec, Trudeau's return 18 Dec (if dissolved), Afghanistan (late Dec), the Canadian Caper 28 Jan 1980, the 18 Feb 1980 election (computed) |
| `branch-cards.json` | Authored from design-npcs-narrative.md §4.2 | `[{id: "B1-clark-survives", trigger, options: [{id, weightBy, summary, effects}], gmNotes}]`; card 1 is required for the M1a epilogue |
| `event-templates.json` | Authored from research-events.md Part 2 | All 55 templates as schema (id, family A–F, title, eligibility, params with allowed values, effects ranges, text seeds); **M1a pool enabled**: a backbench-scale subset (B14, B15, B20, C24–C26, C29 as the real Mississauga anchor, D33, D36, D37, E39, E46, E55) |
| `arcs.json` | Authored (§10.1 schema) | Pitch-a-project templates a PC backbencher can start (A2 Canada Games, A5 agency office, A7 wharf/federal building/airport, A12 highway or bridge), the prologue boat-people sponsorship drive (wk 2), the Prince Albert by-election set piece (wk 22–25) |
| `cards.json` | Authored | Opportunity cards (§2.5): constituency cases, committee openings, a reporter's tip, an invitation abroad, NPC asks; `{id, kind, weight, eligibility, urgent, expiresAfter, text, choices: [{id, label, hours, effects, opens?}]}`. Temptation kind exists in the schema, **zero temptation cards in M1a** |
| `storylets.json` | Authored | For the 8 M1a baggage items (§15 D9): 1–2 private storylets each (`{id, baggageId, trigger, text, choices: [{id, label, exposure, money?, regard?, opens?}]}`) and the D32 surfacing frames; plus cast storylines (3–5 steps) for fictional Tier S people |
| `outlets.json` | Authored | Fictional outlets only (§11.2, §12.7: never a real paper, station or network rendered): `{id: "O-ledger", name, kind: "broadsheet|tabloid|french_daily|weekly|hebdo|wire|monthly|union_weekly|tv|radio", lang, city, stance, mastheadStyle (one of §4.4's list), motto (≤ 8 words, period-flavoured), anchorNpcId? (tv), hostNpcId? (radio)}`; per-riding local weekly, hebdo and AM phone-in **name patterns** (fictional call letters checked against a list of real 1979 call signs in `tools/`, which must not match); Commentariat voices `{voice_id, outlet, stance, kind: column|mp_statement|letter|cartoon|callin, register, bylineNpcId?}`; the **fictional pollster's name** for rendered poll boxes; the TV bulletin's name ("The Nightly", DBC) |
| `templates-text.json` | Authored | Desk-mode and fallback text: TV bulletin lead-ins and sign-offs, Open Line host patter, ticker fillers, front-page kickers ("EXTRA", "LATE CITY"), ledger reason phrases, doorstep reads, pink-slip and letter templates, Hansard boilerplate (EN/FR), front-page fallbacks, gossip fallbacks, world-desk fallbacks, thread-summary templates, the opening disclaimer and privacy notice text |
| `canned-lines.json` | Authored | ≥ 150 NPC lines for M1a desk mode (600 by M1b) tagged `{archetype, mood, intent, channel, lang}` with `{player}`/`{topic}` slots, including scrum questions (reporters) and phone-in callers |
| `factpack-1979.json` | Authored from research + SOURCE files | `[{id: "F001", text, conf, src, topics: []}]`; only `firm` items are stated as fact in the bible; `?` items are phrased vaguely |
| `lexicon.json` | Authored | `{anachronisms: [{term, from?: iso, until?: iso, suggest}], periodWords: [], misconductTerms: [], partyLines: {PC: {topic: "≤60 words"}}}` |
| `issues-1979.json` | Authored | Live issues with topic keys (embassy, boat_people, petro_can, mortgage_deductibility, oil_pricing, referendum, …), party lines per party, weights by region |
| `provinces.json`, `cities.json` | Authored | Schema and start state only (premiers, next election dates, temperature) — M3/M6 consume them |
| `milestones.json` | Authored | 30–40 cosmetic milestones (§8.2): `{id, title (≤ 5 words, period voice), text (≤ 20 words), icon (one of §4.4's badge icons), tier: bronze|silver|gold, test: {id: <one of the engine's test ids, §4.4>, n?}, hidden: bool}`. Examples: Maiden Speech, First Ink (first pickup), Front Page, Triumph, Clip-worthy, Casework Clear, Kept My Word (5 promises kept), Back-Bench Whisperer (an Ally), Survived the Scrum, Order! (a Speaker's intervention, hidden), Iron Bottom (every vote attended), Bilingual Débutant (a judged French document) |
| `cartoon-captions.json` | Authored | Desk-mode caption templates per scene id and satire dial (`dry|sharp|savage`), with `{cast0}`/`{label}` slots; used when the GM is offline |

### 4.3 ART-built assets (`assets/`, ART)

| File | Schema |
|---|---|
| `assets/portraits/<npcId>.jpg` | One licensed photo per real person who has a free image on Wikimedia Commons: about 200 px wide, JPEG quality about 70, ≤ 20 KB (re-encoded with Python PIL, installed; ImageMagick `convert` also exists). Greyscale is applied in CSS where a newsprint look is wanted, never baked in |
| `assets/portraits/index.json` and the generated module `art/portrait-index.js` (same content, so `art/` looks it up synchronously) | `{ "<npcId>": {file, w, h, title: "File:…", author (plain text), licence: "Public domain"|"CC BY 2.0"|…, licenceUrl, sourceUrl (the Commons file page), credit: "Photo: <author>, <licence>, via Wikimedia Commons", year?: 1979, conf: "firm" (the person is the one named on Commons) } }` |
| `assets/CREDITS.md` | Every photo: person, file page URL, author, licence, changes made ("resized, re-encoded"). Plus a statement that all other art (caricatures, emblems, maps, mastheads, cartoons) is original to AllPol and that the party emblems are not the parties' marks |
| `assets/cartoon-scenes.json` | The cartoon scene catalogue the engine picks from (§9.7): `[{id, title, castSlots: 1–3, labelSlots: ["rope", …], propSlots: [], topics: ["budget", "confidence", …], satire: ["dry","sharp","savage"] (dials it may appear under), realSafe: true (a political metaphor only)}]` |

### 4.4 Stable id lists (ENGINE `rules/`, CONTENT data, ART and CLIENT must agree)

- **People:** `engine/ids.js` (`npc_<slug>` real, `fic_<slug>` authored fictional, `gen_NNNN` generated, `pc_N` player). **Ridings:** `ridingIds()` → `ON-071`.
- **Parties:** `PC`, `LIB`, `NDP`, `SC`, `OTH`. **Provinces:** `NL PE NS NB QC ON MB SK AB BC YT NT` (1979: the NWT includes today's Nunavut; the map draws it whole). **Regions:** `Atlantic`, `Quebec`, `Ontario`, `Prairies`, `BC`, `North` (as in `ridings-1979.json`).
- **Meters:** `local caucus whip leader.loyalty leader.competence leader.liability press profile fav partyBase intl stress health family`; **menaces:** `rumour evidence nerve`.
- **Writing kinds (M1a):** `GAME_DOC_KINDS` in `engine/gm-schemas.js` (`press_release caucus_speech caucus_submission so43 maiden_speech qp_question qp_supplementary pitch_letter statement town_hall`; `debate_speech op_ed cabinet_memo` exist for later). Rubric columns: `press|speech|qp|memo`.
- **Activities (M1a):** riding `casework clinic events_circuit town_hall riding_exec membership_drive fundraising_calls door_knock take_credit`; Ottawa `house_duty_extra whip_duty so43 qp petition written_question committee_work caucus_speech caucus_committee lobby_minister social_circuit`; press `press_release scrum cultivate_journalist`; party/self `file_study language_lessons arc_work byelection_help rest family_time`.
- **Channels (M1a):** `phone note meeting dinner letter` (private); `caucus` (party); `scrum town_hall house` (public).
- **Baggage (M1a, 8):** `impaired_driving bankruptcy padded_cv radical_record nepotism failed_business expense_padding lightweight`.
- **Posts (M1a):** tier 0.5 `caucus_committee_secretary special_committee_seat deputy_regional_chair bill_lead`; tier 1 (gated, rare) `prized_committee regional_chair parl_secretary`; not a tier: `committee_member`.
- **Patrons (bars):** `leader whip caucus association constituents donors`.
- **Masthead styles** (outlets → ART): `broadsheet_classic broadsheet_modern tabloid french_daily weekly_local hebdo_local wire_telex monthly_magazine union_weekly tv_bulletin radio_open_line`.
- **Badge icons** (milestones → ART): `quill microphone gavel scroll handshake telephone typewriter maple_leaf ballot_box mace rosette newspaper camera key lamp bridge wharf train tractor fish hard_hat church pipe coffee`.
- **Expressions** (moods → ART faces): `neutral smile grin frown shout worried smug`. Mapping from NPC moods: friendly→smile, neutral→neutral, guarded→worried, hostile→frown; heckling→shout; Triumph→grin; a minister with the edge→smug.
- **Milestone test ids** (CONTENT data → ENGINE checks): `doc_judged{kind}`, `band_at_least{band}`, `pickup{channel}`, `front_page`, `clip_worthy`, `maiden_speech`, `maiden_question`, `casework_cleared{n}`, `promises_kept{n}`, `regard_label{label}`, `scrum_survived`, `speaker_intervention`, `votes_attended_all{n}`, `french_doc`, `objective_set_done`, `post_won{tier}`, `week_reached{n}`, `arc_done`, `deal_struck`, `thread_count{n}`.
---

## 5. State shape (save version 1)

Follows DESIGN §14.5, extended for M1a. Static facts stay in `World`; the state holds only what changes, keyed by ids. Everything is JSON (no Maps, no class instances, no functions), so `structuredClone`, saving and diffing just work.

```jsonc
{
  "version": 1, "dataVersion": "…", "schema": "allpol-gm-schemas@1.0.0",
  "seed": 918273, "week": 20, "date": "1979-10-15", "era": "A",
  "phase": "open",                  // creation | open | resolving | wrap | ff | ended
  "settings": {
    "historicalDeaths": true, "playerDeath": false, "director": "front_page",
    "content": {"corruption": "full", "adult": false, "onScreenDeath": false, "satire": "sharp"},
    "uiLang": "en", "gmMode": "auto", "realBackbenchers": true
    // viewer preferences (art mode Photos/Caricatures, reduced motion, theme) are NOT in the save: CLIENT keeps them in localStorage
  },
  "circle": {"active": "pc_0", "members": ["pc_0"], "legacy": [], "hallOfFame": []},
  "player": {
    "id": "pc_0", "track": "federal", "startMode": "backbench", "name": "…", "gender": "f", "age": 41,
    "party": "PC", "ridingId": "ON-071", "displacedNpcId": "npc_<the real 1979 member>",
    "lang": {"en": 3, "fr": 1}, "attrs": {"oratory": 4, "media": 3, "retail": 5, "organization": 3, "policy": 4, "backroom": 3, "stamina": 5},
    "background": ["teacher"], "traits": ["networker"], "skills": [], "ambitions": ["bring_home"],
    "look": {"v": 1, "…": "the avatar builder's choices (§9.3 LOOK); opaque to the engine, ≤ 2 KB, validated by shape only"},
    "priorService": "first", "family": "married_children", "gmNote": "…", "bio": "…",
    "liabilities": [{"id": "failed_business", "exposure": 22, "evidence": 0, "surfaced": false, "storyletsSeen": []}],
    "menaces": {"rumour": 0, "rumourFloor": 0, "evidence": 0, "nerve": 1, "stigma": []},
    "meters": {"local": 56, "caucus": 41, "whip": 24, "leader": {"loyalty": 50, "competence": 35, "liability": 10},
               "press": 30, "profile": 8, "fav": 0, "partyBase": 25, "intl": 0, "stress": 38, "health": 85, "family": 60},
    "groups": {"labour": 0, "business": 1},
    "provincialStanding": {"ON": 20},
    "money": {"personal": 21400, "riding": 8300, "warChest": 0, "company": null, "donors": {"count": 140, "avgGift": 40}},
    "association": {"health": 55, "members": 900, "presidentNpcId": "gen_…"},
    "staff": {"la": "gen_…", "secretary": "gen_…", "constituency": ["gen_…"]},
    "caseQueue": [{"id": "case_…", "week": 18, "kind": "immigration", "story": false}],
    "fileMastery": {"transport": 10},
    "accomplishments": [], "triumphs": [{"week": 21, "file": "energy", "docId": "…"}],
    "posts": [{"post": "committee_member", "detail": "Transport and Communications", "since": 20}],
    "objectives": [{"patron": "whip", "quarter": "1979Q4", "items": [{"id": "obj_…", "text": "…", "test": "casework_lt_10", "done": false}], "status": "open"}],
    "tags": [], "promises": [{"id": "p1", "to": "npc_don_mazankowski", "byPlayer": true, "text": "…", "dueWeek": 24, "status": "open"}],
    "hours": {"budget": 61, "plan": [{"activityId": "casework", "hours": 6}], "standing": [], "watch": ["my_riding"], "lastPreset": "ottawa"},
    "docs": {"doc_20_1": {"kind": "press_release", "week": 20, "status": "draft|submitted|judged|held|aide|applied", "text": "…", "lang": "en",
                          "brief": {}, "preRead": {}, "result": {"Q": 0.62, "score": 71, "band": "success"}, "aiHash": "…"}},
    "maiden": {"speech": false, "question": false},
    "repeatWindow": {"town_hall": [17, 19]},
    "weekCaps": {"week": 20, "profileNat": 0, "profileRiding": 0, "regard": {"npc_sinclair_stevens": 4}},
    "nmr": {"missed": 0}, "protectedUntil": 6, "weeksInHouse": 21, "slate": [], "debriefs": []
  },
  "parties": {"PC": {"seats": 136, "cohesion": 64, "leaderSecurity": 70, "discontent": 18, "sleaze": 0,
                     "strength": {"QC": 12}, "factions": ["red_tory", "western_populist", "quebec_nationalist", "bay_street"]}},
  "polls": {"latest": {"week": 18, "national": {"PC": 33, "LIB": 43, "NDP": 18, "OTH": 6}, "regions": {}, "footnote": ["Tories −1.5: …"]},
            "history": [], "drivers": [{"id": "d_embassy", "party": "PC", "amount": -1.5, "decayPerWeek": 0.1, "label": "Jerusalem embassy"}],
            "doorstep": [{"week": 20, "text": "…"}]},
  "economy": {"month": "1979-10", "cpi": 9.2, "unemployment": 7.2, "bankRate": 13.0, "prime": 14.0, "oil": 24, "cad": 85.5},
  "npcs": {"npc_don_mazankowski": {"status": "active", "tier": "S", "posts": [], "attendance": 0.98, "storyStep": 0, "lastActionWeek": 19,
                       "rel": {"regardMemo": null, "trust": 40, "owedToPlayer": 0, "owedByPlayer": 1, "memory": [], "perceptions": [], "impression": "", "lastContact": 20}}},
  "generated": {"gen_0012": {"…full fictional NPC record (same schema as data)…"}},
  "ridings": {"ON-071": {"mp": "pc_0"}, "SK-008": {"mp": "mp_SK-008", "vacantSince": 11}},
  "house": {"session": 1, "sitting": true, "qpRoster": {"pc_0": [21]}, "committees": {"transport": ["pc_0"]},
            "orderPaper": [], "pendingVotes": [{"id": "V-1979-12-13", "kind": "confidence", "week": 28, "playerChoice": null}],
            "divisions": [], "deal": {"SC": {"terms": [], "score": 0, "partyStatusCountdown": 6, "publicity": 0}}},
  "provinces": {"NL": {"premier": "npc_brian_peckford", "nextElection": "1979-06-18"}}, "cities": {}, "outlets": {},
  "arcs": {"arc_ON-071_A7": {"template": "A7", "phase": 0, "hoursSpent": 6, "quality": [0.62], "status": "open", "deadlineWeek": 40}},
  "anchors": {"H-1979-08-16-dief": {"status": "fired", "week": 11}},
  "events": {"fired": [{"id": "EV-B14#3", "week": 20}], "cooldowns": {}},
  "divergence": {"govt": 0, "leaders.PC": 0, "leaders.LIB": 0, "leaders.NDP": 0, "leaders.SC": 0, "quebec": 0, "energy": 0, "constitution": 0, "economy": 0},
  "threads": {"t_0042": {"id": "t_0042", "channel": "phone", "participants": ["pc_0", "npc_don_mazankowski"], "privacy": "private", "openedBy": "pc_0",
                         "openedWeek": 20, "topic": "…", "status": "open|closed|lapsed", "exchanges": [{"week": 20, "who": "pc_0", "text": "…"}],
                         "summary": null, "leakRisk": 0.05, "pinned": false, "menusUsed": []}},
  "allowance": {"week": 20, "used": 7, "cap": 24},
  "inbox": {"slips": [{"id": "s_…", "from": "fic_ontario_deputy_whip", "week": 20, "text": "…", "options": ["R-call", "R-ignore"], "lapseWeek": 22, "urgent": true}],
            "letters": [], "invitations": []},
  "hand": [{"cardId": "card_…", "drawnWeek": 19, "urgent": false}], "deck": {"discards": []},
  "press": {"frontPages": {"20": {}}, "gossip": {"20": [{"id": "G-20-3", "about": "npc_sinclair_stevens", "truth": true, "status": "rumour", "text": "…"}]},
            "commentary": {"20": []}, "hansard": [], "clips": [],
            "feed": {"20": {"…the week's Feed (§8.2): front pages, tv, radio, ticker, cartoon, gossip column, hansard excerpts, poll; pruned to the last 8 weeks plus pinned pages"}},
            "scrapbook": [{"week": 20, "outlet": "O-ledger", "headline": "…", "pinned": true}]},
  "milestones": [{"id": "ms_maiden_speech", "week": 19}],
  "briefing": {"week": 20, "narrative": {"digest": [], "worldDesk": "", "houseBusiness": []}, "hooks": [], "bigCall": null},
  "ledger": {"20": [{"path": "player.meters.local", "before": 56, "after": 61, "reasons": [{"label": "Fall fair", "amount": 2}], "dampeners": [{"name": "stat curve", "factor": 0.71}]}]},
  "wraps": {"20": {"summary": "…", "doorstep": "…"}},
  "canon": [], "chronicles": [], "log": [{"week": 20, "type": "doc_judged", "ref": "doc_20_1"}],
  "aiResults": {"<hash>": {"kind": "judge", "week": 20, "model": "…", "bible": "…", "usage": {}, "effects": {}, "text": null}},
  "held": [], "precedents": [], "adBank": [],
  "ending": null                    // {kind: "fell"|"survived", week, epilogueId} once the slice ends
}
```

Invariants (checked by `state.checkInvariants` in tests): meters within their ranges; seats sum to 282 with one MP per riding; exactly one riding has `mp: "pc_0"`; the displaced real MP has `status: "absent_from_world"`; every id referenced exists; `allowance.used ≤ cap + 0` (the office takes a message past the cap in M1a); hours plan ≤ budget.

---

## 6. The weekly turn pipeline (`engine/turn.js`)

A week is **open** while the player plans, writes and talks, and **resolves** once on "End week". Week n always has the same seed stream, so replaying a save is exact.

### 6.1 `beginWeek(state, world)` (code only, instant)
1. Advance `week`, `date`, `era`; `sitting` from the calendar; reset `allowance`, `weekCaps`.
2. Fixed blocks (§2.3): national caucus 3 h (Wednesday, sitting) / 1.5 h by phone (recess, optional); regional caucus 1.5 h; House duty 12 h (minority, sitting); travel = riding travel band (sitting only). Hours budget H = 60 + (Stamina − 5) + trait mods, stress penalty ×0.9 > 70, ×0.8 > 85.
3. Standing Plan copied into `hours.plan` (the player edits it).
4. Deck: draw 3 (hold 5; expire after 4 weeks).
5. Inbox: openers chosen last week by code and worded by the desk arrive (one of them by the last `world_turn`); code adds templated slips (patron warnings below 30, favours falling due, promises due, objective reminders). At least one NPC-initiated thread a week (§11A.4).
6. House business: QP roster entry, maiden speech/question offers (first sitting month, weeks 19–22), S.O. 43, caucus agenda, pending votes with their deadlines.
7. Briefing: the code-rendered state block (`views.deskView`), the line from the wire that closed the last turn, and 2–4 **hooks** built by code from open arcs, cards and NPC asks, plus the week's **big call**.
8. Quarterly objectives issued at quarter start (first week; for the prologue, week 1 covers to 30 Sept = week 17; Q4 1979 = weeks 18–31).

### 6.2 Open phase (player actions; each is a `Game` method, §8)
- **Plan** hours (validated live; expected-effect ranges shown).
- **Write**: open a composer from an activity or hook; aide's pre-read is free; "Give to my LA" makes an aide draft (0.5×, LA hours, no AI); "Submit" calls the judge **immediately** (§2.2 "judged as they are submitted") and shows the grade and result band; **numeric effects are applied at Resolve**, in code order. Desk mode offers "Aide's read (GM offline)" (0.5×) or "Hold for GM".
- **Talk**: open threads (phone, note, meeting, dinner, letter; scrums from the press activity), send messages (`npc_turn` per exchange; reply streamed); code applies the intent's bookkeeping (deal acceptance roll, promises, favours) immediately so the player knows where they stand; regard changes queue for Resolve under the weekly cap. Past the allowance the other side's office takes a message until next week (M1a rule).
- **In-tray**: answer slips, play/hold/discard cards, start an arc (pitch-a-project), respond to storylets.
- **Commit**: set votes (`setVote`), confirm the plan. "End week" = commit.

### 6.3 Resolve (strict code order; DESIGN §2.2 step 6 and §11.5)
1. World tick: economy month step, Gallup drift (drivers decay; honeymoon), calendar flags.
2. Anchors due this week: fire (hard), roll p_hist × (1 − δ) (soft) or mutate via branch card; apply their code effects.
3. Discontent per party (§11.6).
4. NPC action choice for Tier S/A (utility, pacing caps: ≤ 1 plot step per party, ≤ 2 actions targeting the player, ≤ 6 gossip items).
5. Player hours-only activities (`activities.resolveActivities`), with repeat dampeners and the stat curve.
6. Player documents judged this week (`writing.applyDocument`): Q → Score → band → base effects × multiplier; reach/pickup rolls (a success makes a **player story** for the front page: outlet by channel, headline, quote, the player's face); Triumph tracking.
7. Conversations: queued regard/trust deltas (cap +6 per NPC per week), leak rolls and "seen together", lapse of ignored openers (regard −2, gatekeeper −5), idle threads closed and summarized (`compact` for ≥ 4 exchanges, template otherwise).
8. NPC actions resolved (including those targeting the player).
9. Menaces: Exposure growth, storylets, surfacing; Rumour/Evidence threshold effects (§10A.2); protected start.
10. House: divisions due this week (`house.confidenceVote` for the 13 December vote, with its standing `sequence` for the chamber animation); QP and S.O. 43 outcomes already in step 6 (with the heckle meter); committee assignments (week 20).
11. Vacancies, by-elections (Prince Albert: polling day week 25 via `seats.byElection`), selection rounds for tier-0.5 posts (weeks 19 and 24) with debriefs.
12. Careers: confidence bars and 30/15 thresholds, objective checks at quarter end, NMR counter, the "next door" panel.
13. Riding tick: casework ageing, association, donors; the doorstep facts.
14. Ledger finalized (every delta with reasons and dampeners).
15. Gossip picked by code (truth flags), Commentariat and Open Line voices chosen, **the cartoon picked** (`press.pickCartoon`: scene, cast, labels), openers for next week chosen, pool event candidates (3–6) built, new-NPC slots opened (≤ 2).
16. **The desk's words** (`desk_turn`, inside the game): picks an event from the candidates, words headlines, gossip, commentary, the doorstep, the wire and the week's summary. Validate.
17. Apply the desk's pick: the chosen event's code effects (into next week's opening ledger).
18. **Feed and wrap:** `press.assembleFeed` builds the week's Feed (front pages per outlet, the TV bulletin, the Open Line, the ticker, the cartoon with its caption, the gossip column, Hansard excerpts, the poll chart if published) from code facts plus the desk's words; `milestones.checkMilestones(…, 'wrap')`; `wraps[week]`; autosave; `phase = "wrap"`. The CLIENT opens the wrap with the **front-page reveal**, then the ledger (counting up), then new badges. "Next week" → `beginWeek`.
19. **One `world_turn` call for the whole turn** (`turnwords.js tellTurn`; two weeks, or all the weeks of a fast-forward), after its last week is finished and saved. Each text that comes back whole is laid over the desk's; nothing waits for one that does not (GM-CONTRACT §5.4).

### 6.4 Fast-forward (recesses)
`fastForward(state, world, {weeks: 4, stops, keeper: 'office', gm})` (forward.js): for each week, `beginWeek` with the Standing Plan, resolve steps 1–15 with halved variance and **no AI call per week**; stop before any week with a Tier-1 stop (§2.4: anchor due, a by-election in your area called, scandal surfacing or a Rumour/Evidence threshold, arc deadline, the leader calls, an NPC within one connection dies, an urgent card, or a player watch condition). After the batch, **one** `world_turn` call about all of its weeks, the same request as for any turn (step 19). M1a schedule: prologue weeks 1–3 played; the arc offer lands at the end of week 3; batches 4–5, (play 6 if historical deaths on), 7–10, (play 11), 12–15, 16–18; weeks 19–28 played; 29 is the chapter end.

### 6.5 NMR (no moves received)
"Hold this week" resolves with the Standing Plan at 0.5×, no documents, party-line votes, full attendance. After 4 consecutive holds, Local −2 a week and the absentee storyline starts.

### 6.6 The M1a set pieces
- **Prologue** (weeks 1–3): week 1 swearing-in, first national caucus (by phone or in Ottawa), the whip's call (opener), hiring the LA and secretary (in-tray choice among generated candidates), riding office setup; week 2 the boat-people sponsorship drive (a 1-week arc: hours, a press release, a church-group meeting); week 3 the Newfoundland election (help: phone canvass hours if Atlantic, otherwise watch; result is history).
- **Prince Albert by-election** (vacancy week 11 if historical deaths on; call and polling day 19 Nov = week 25): weeks 22–25 offer `byelection_help` hours; the seat model decides with swing × 1.5 against the government and Diefenbaker's personal vote removed; real outcome Hovdebo (NDP). If historical deaths are off, no vacancy and no set piece.
- **The December vote** (week 28): the subamendment is a confidence division computed by `house.confidenceVote`. Default (no player levers): opposition full attendance (Liberal 113 voting, Speaker excluded; NDP 26), PC attendance 0.98 per MP, SoCred abstains unless the Deal score clears the bar → reproduces 139–133 in most runs. Player levers (§7.3): own attendance and vote; extra House duty and `whip_duty` hours (each hour across weeks 26–28 lowers PC absence odds); conversations with SoCred MPs (deal menu items: party status by rule change, softened excise, Quebec projects; each needs code acceptance and raises `deal.score`); a caucus speech or submission making the case to delay the vote (feeds a delay chance the PMO decides by code; historical default: no delay). The live tally is a band (exact only with a whip post, which M1a players will not have). Missing the vote by your own margin: Leader Ledger −50 and the "member who brought down the government" storyline.
- **Chapter end** (week 29): government fell → dissolution 14 Dec, election called for 18 Feb 1980 ("Election called" chapter screen; the campaign is M1b). Survived → divergence `govt = 1`, branch card 1 → the alt-1980 epilogue. Both end the slice: `state.ending` set, Career summary and scorecard shown, save kept (M1b continues from it).

---

## 7. Rules and formulas

`engine/rules/*.js` transcribes DESIGN §2–§13 numbers verbatim, one table per section, with a comment naming the section. Balance-only values that DESIGN does not give (e.g. confidence-vote attendance 0.98, opener counts, objective menus) live in `rules/balance.js` with a `// design value` comment so the sims can tune them in one place. Key formulas the tests pin: Score (§13.4), result bands, reach and pickup, the stat curve, regard (§4.5), trust moves, Exposure growth and surfacing odds (§3.8), phase success for arcs (§10.1), Merit (§6.3), discontent (§11.6), seat shares (§9.3), missed-vote risk (§7.3), hours budget (§2.3), diminishing returns (§5).

---

## 8. The engine API the client uses (`engine/api.js`)

### 8.1 Methods

```js
import { loadWorld, newGame, loadGame, listSaves, importSave } from './engine/api.js';

const world = await loadWorld();                       // fetches data/*.json
const cat   = creationCatalog(world);                  // from api.js: archetypes, parties, ridings, BP tables
const prev  = bpPreview(world, choices);               // {spent, budget, remaining, lines[], errors[], sheet}
const game  = await newGame(world, choices, { seed, gmMode: 'auto' });   // or loadGame(world, slotId|saveObj)

game.on('change', () => render());                     // also 'wire', 'gm', 'delta', 'milestone'
game.view('desk')           // → DeskView; also 'intray','threads','thread:<id>','composer:<docId>','house','caucus',
                            //   'riding','rolodex','npc:<id>','pulse','map','chamber','career','feed:<week>','papers:<week>',
                            //   'gossip','hansard','wrap:<week>','ff','vote:<voteId>','ending','settings'
game.setPlan(allocs)        // → {ok, errors[], budget, fixed, free, expected}
game.applyPreset('ottawa'|'riding'|'campaign');  game.setStanding(allocs, watch[])
game.newDocument(kind, {target})                        // → docId (brief prepared)
game.preRead(docId, text)                               // free, code-only
game.submitDocument(docId, {text, title, lang}, {onDelta})   // → Promise<DocResult>
game.delegateToAide(docId);  game.holdDocument(docId)
game.openThread({npcId, channel, topic})                // → {threadId} | {refused, reason}
game.sendMessage(threadId, text, {onDelta})             // → Promise<ExchangeResult>
game.proposeMenu(threadId, menuId);  game.closeThread(threadId);  game.pinThread(threadId)
game.answerSlip(slipId, optionId);  game.playCard(cardId, choiceId);  game.discardCard(cardId)
game.startArc(templateId, opts);  game.respondStorylet(id, choiceId)
game.setVote(voteId, 'yea'|'nay'|'abstain'|'absent')
game.openScrum({topic})                                 // → {threadId, reporters: [Who]}
game.pinPage(week, outletId)                            // keep a front page in the scrapbook
game.endWeek({onProgress})                              // → Promise<WrapView>
game.holdWeek()                                         // NMR
game.nextWeek()                                         // after reading the wrap
game.fastForward({onProgress})                          // → Promise<{weeks, stopReason, wrap}>
game.aideInstructions() / game.setAideInstructions(patch) // the standing instructions panel; patch {classes, switches, reset}
game.aideRoutine()                                      // "Have my aide answer the routine ones" → the report
game.awayReport()                                       // the last "While you were away" report, or null
game.answerLetter(id, 'L-self'|'L-go'|'L-aide'|'L-decline') // a letter from the in-tray
game.save(slot?);  game.exportFile() → Blob;  game.setGmMode(m);  game.gmStatus();  game.settings(patch)
game.setLook(look)                                      // the player's avatar (also part of creation choices)
```

**View models** are plain JSON produced by `engine/views.js`; ENGINE documents each with a JSDoc `@typedef` there (that file is the binding reference). The Desk view, as the model for the rest:

```js
DeskView = {
  week, dateLabel: "Mon 15 – Sun 21 October 1979", era, sitting, phase, sessionLabel,
  hours: { budget, fixed: [{id, label, hours}], plan: [{activityId, label, hours, min, max, step, writes: docKind|null,
           expected: [{meter, lo, hi}], dampener: "Repeat ×0.7"|null}], free, warnings: [] },
  bars: [{ id: "riding|party|press|purse|heat", label, value, band: "low|ok|high", parts: [{label, value}] }],
  stateBlock: { gallup: {published: true|false, week, national: {PC, LIB, NDP, OTH}, footnote: []} | null,
                rumour, nerve, evidenceBand: "cold|warm|hot", arcs: [{id, title, due, progress}],
                promises: [{to, text, due}], confidence: [{patron, value, band}] },
  briefing: { digest: [{text, tag}], gossip: [{id, text, status}], houseBusiness: [], worldDesk, intray: {slips, letters, cards} },
  hooks: [{ id, label, action: {type: "compose|thread|activity|card|screen", ref} }],
  bigCall: { label, action } | null,
  allowance: { used, cap }, gm: { mode, online, inkCents, capCents }, wire: [{id, text, urgent}],
  canEndWeek, canFastForward, ending: null
}
```

`DocResult = {docId, band, score, Q, scores: {dim: {score, evidence}}, flags, weakest, strongest, desk: bool, held: bool, preview: [{meter, delta}], pickup: {outlet: OutletRef, headline, quote} | null, hansard?, heckle?: 0–100, minister?: Who, edge?, milestones: [Milestone]}`; `ExchangeResult = {threadId, speaker: Who, reply, mood, expression, intent, deal: {menuId, accepted} | null, promise?, allowance: {used, cap}, closed: bool}`; `WrapView = {week, reveal: FrontPage (the lead outlet), feed: Feed, ledger: [{label, before, after, reasons, dampeners}], commentary, doorstep, gossip, worldDesk, events, milestones: [Milestone], nextWeekTeaser, ending}`.

### 8.2 Visual view models (ENGINE produces, ART renders, CLIENT composes)

These shapes are the seam between the three packages. ENGINE documents them as `@typedef`s in `views.js`; ART's render functions accept exactly these (plus options); CLIENT never reshapes them. All plain JSON.

```js
Who = {                       // every person in every view
  id, name, kind: 'real'|'fictional'|'generated'|'player',     // from ids.personKind
  party: 'PC'|'LIB'|'NDP'|'SC'|'OTH'|null, role: '≤ 40 chars, e.g. "Minister of Transport"', ridingName?: string,
  gender: 'm'|'f'|'?', born: 1931|null, real: bool,
  look: LOOK|null,            // the player's look; for NPCs: data lookHints merged by ART, usually null here
  mood?: 'friendly'|'neutral'|'guarded'|'hostile', expression?: 'neutral'|'smile'|'grin'|'frown'|'shout'|'worried'|'smug',
  regard?: {label, range: [lo, hi] | null, band5: 0–4},        // Rolodex/thread views only; band5 drives the relationship meter
}
OutletRef = { id, name, kind, mastheadStyle, lang, motto }
FrontPage = { outlet: OutletRef, date: '1979-10-20', dateLine: 'Saturday, October 20, 1979', edition: 'LATE CITY'|null, price: '25¢',
              lead: { headline, deck?: string, byline: Who|null, body: [para], photo: Who|null, kicker?: 'EXTRA'|… },
              stories: [{ headline, body: [para], byline: Who|null, photo: Who|null, tag: 'player'|'world'|'riding' }],
              poll: Poll|null, cartoon: Cartoon|null, columns: [{ voice: Who, outletName, text }],
              letters: [{ from: '≤ 40 chars', text }], weather?: string, watermark: 'AllPol: alternate-history fiction' }
Feed = { week, ticker: [{text, outletId}], pages: [FrontPage],          // national broadsheet, French daily, tabloid, the riding weekly
         tv: { show: 'The Nightly', network, anchor: Who, lead: {headline, text}, items: [{headline, text, who: Who|null}] },
         radio: { show: 'Open Line', station, host: Who, callers: [{from, text}] },
         cartoon: Cartoon|null, gossip: { columnist: Who, items: [{id, text, status: 'rumour'|'confirmed'|'denied'}] },
         hansard: [HansardEntry], poll: Poll|null, wire: [{text, urgent, at: 'Tue 16 Oct 14:05'}] }
Cartoon = { sceneId, cast: [{ who: Who, label: string|null }], props: { [slot]: string }, caption, outletName, signature: 'by "Kip"' }
Poll = { pollster: '<fictional name>', published: '1979-10-06', national: {PC, LIB, NDP, OTH}, series: [{date, PC, LIB, NDP, OTH}], footnote: [string] }
HansardEntry = { date, speaker: Who, riding, lang, text, translation: bool, interjections: [string], kind: 'qp'|'so43'|'speech'|'vote' }
ChamberView = { seats: [{ seatNo, side: 'government'|'opposition'|'speaker'|'table', row, col, mpId, party, isPlayer }],   // 282 + Speaker
                division?: { motion, sequence: [{ phase: 'yeas'|'nays', rows: [[mpId…]…] }], result: {yeas, nays}, band: 'exact'|'band', bandText? } }
MapView = { provinces: { [code]: { seats: {PC, LIB, NDP, SC, OTH}, leader: party, playerHere: bool, label } }, hemicycle: {PC, LIB, NDP, SC, OTH, vacant} }
Milestone = { id, title, text, icon, tier: 'bronze'|'silver'|'gold', week, hidden: bool }
DiaryDay = { date, dow: 'Mon', entries: [{ time?: '14:00', label, kind: 'fixed'|'house'|'event'|'holiday'|'deadline'|'player', ref? }] }
```

**Rules.** Every view that shows a person carries a `Who` (Desk hooks, slips, threads, Rolodex, House, Caucus, Papers, Wrap, Career rivals, the vote). Every party mention carries the party id so CLIENT can show the emblem. Views never carry image URLs: ART resolves photos from its own index, so the engine stays art-free.
---

## 9. The visual layer (`art/`, `assets/`: ART)

The owner's latest request makes this as important as realism: **every character has a face, parties have emblems, the news is a visual feed, and the game feels tactile.** Text-first writing stays the core loop; the art makes each result land.

### 9.1 Policies (binding; tests enforce what they can)

1. **Real people.** Photos only from Wikimedia Commons under a free licence (§9.4); never a non-free or "fair use" file, never an en.wikipedia-local file. Caricatures of real people are **affectionate editorial-cartoon likenesses**: recognisable by hair, glasses, jaw, eyebrows, famous props, never demeaning.
2. **Exaggeration is restricted to neutral features**: head size, chin and jaw, ears, eyebrows, hairline and hair volume, glasses, smile width, jowls, cheek roundness. **Never** exaggerate skin tone, eye shape, nose width, lips or any feature tied to ethnicity; skin tone comes from a natural palette and is never shifted for effect. Women are drawn with the same restraint as men (no sexualised features); age is shown, not mocked. `exaggerate` is capped at 0.6 for real people and 0.8 for fictional ones.
3. **Cartoons** use real people only in political metaphors (§9.7). No misconduct, illness, injury, death, intimacy or crime imagery for real people (DESIGN §12.4), whatever the satire dial.
4. **No real person's photo or caricature in titles, marketing, the hub card, Open Graph images or store copy** (DESIGN §12.7). The title screen uses party emblems, the Peace Tower silhouette and the player's own caricature.
5. **Party emblems are original**: a badge in the party's period colour with the party's name as text (PC blue, Liberal red, NDP orange, Social Credit green, Other grey). Do **not** copy or trace the parties' real logos or wordmarks (no Liberal maple-leaf-in-a-box, no NDP arrow, no PC wordmark).
6. **Mastheads, networks, stations and the pollster are fictional** (DESIGN §12.7, §17 Q4), with the watermark "AllPol: alternate-history fiction" on every front page and Hansard render.
7. **Everything ships in the repo.** No hotlinking; no remote fonts beyond Google Fonts; SVG generated in code or inline; photos as small JPEGs. Budget: `assets/` ≤ 8 MB, `art/` code ≤ 400 KB.
8. **Accessibility.** Every face has `alt`/`aria-label` = the person's name (and role); every SVG chart has a text equivalent; colour is never the only carrier (party emblems carry the name; maps carry labels and a table).
9. **Motion.** All animation is CSS or `requestAnimationFrame`, sound-free, and has a reduced-motion path (instant end state) chosen by `matchMedia('(prefers-reduced-motion: reduce)')` or the Settings override.

### 9.2 The art API (`art/index.js`)

Pure functions return **HTML or SVG strings** (testable in Node, injected by CLIENT with `innerHTML` into elements it owns; every text value is HTML-escaped inside ART). The animation kit (`art/anim.js`) works on elements CLIENT passes in.

```js
// faces
face(who, { size: 'xs'|'sm'|'md'|'lg'|'xl', mode: 'photo'|'caricature', frame: 'round'|'card'|'news'|'tv'|'polaroid'|'none',
            expression?, caption?: bool, credit?: bool }) → html   // photo mode falls back to caricature when no licensed photo exists
caricature(who|look, { size, expression, background?: party|null }) → svg
lookFor(who) → LOOK                       // deterministic: hand-tuned (real) ⊕ data lookHints ⊕ seeded from who.id, gender, born
lookOptions() → { field: [{value, label}] }    // what the avatar builder offers
randomLook(seed, { gender, born }) → LOOK      // "shuffle" in the builder
portraitCredit(npcId) → { credit, licence, sourceUrl } | null
// party and place
emblem(party, { size, variant: 'badge'|'rosette'|'flat'|'mono' }) → svg
partyChip(party) → html                   // emblem + short name, for lists
provinceMap(mapView, { highlight?: code, interactive?: bool, labels?: bool }) → svg   // data-prov attributes for CLIENT clicks
hemicycle(seats, { highlightParty?, size }) → svg      // seat-count chart (summary widget)
chamber(chamberView, { highlight?: mpId, showStanding?: bool }) → svg   // the real Commons layout: facing benches
// news kit
masthead(outletRef, { date, edition }) → html
frontPage(frontPage, { size: 'full'|'card'|'thumb', mode }) → html
tvCard(feed.tv, { mode }) → html          // "The Nightly" bulletin with the anchor's face and a lower-third
radioCard(feed.radio) → html              // Open Line: the host, a dial, caller lines
ticker(items) → html                      // static list under reduced motion
pollChart(poll, { width }) → svg          // line chart, party colours + labels, fictional pollster footnote
gossipColumn(feed.gossip) → html          // "Gallery Gossip", columnist byline face, rumour/confirmed stamps
hansard(entries, { lang }) → html         // typeset record, [Translation], "Some hon. Members: Oh, oh!", watermark
cartoon(cartoonView, { mode: 'caricature' }) → svg   // always caricatures, even in photo mode
wireStrip(wireItems) → html               // telex paper strip for The Wire
// juice
badge(milestone, { size, earned: bool }) → svg
stamp(text, { tone: 'red'|'blue'|'black', angle?, kind: 'rubber'|'seal'|'embossed' }) → svg   // FILED, SENT, PASSED, DEFEATED, SECRET, CONFIRMED, DENIED
meter(value01, { kind: 'regard5'|'bar'|'thermo'|'dial', label, band? }) → html   // relationship meter shows band5 segments, never a number
diary(days, { today }) → html             // the desk diary page for the week
channelChrome(channel, { who, title }) → html   // rotary-phone header, folded note, menu card (Château Laurier / Parliamentary Restaurant), letterhead, telex, scrum mics
envelope(slip) → html                     // pink message slip / letter / invitation card
// animation kit (art/anim.js), all respect reduced motion and resolve a Promise when finished
animateDivision(svgEl, division, { pace }) → Promise   // rows rise for the yeas, the clerk's count ticks, then the nays; result banner
revealFrontPage(el) → Promise              // the spinning-newspaper drop (or a fade under reduced motion)
stampOn(el, stampSvg) → Promise            // thump + slight rotation + ink spread
countUp(el, from, to, { ms }) → Promise    // ledger numbers
typeOut(el, textSoFar)                     // typewriter-style streaming of GM text (called on every delta)
pulse(el), shake(el), flipCard(el), slideIn(el, from)
```

### 9.3 Faces: the caricature generator (`art/caricature.js`, `art/looks.js`)

**LOOK** (version 1; the avatar builder edits exactly these; unknown keys ignored; the engine stores it opaquely):

```js
LOOK = { v: 1,
  skin: 0–7,                       // natural palette index only; never exaggerated
  face: 'oval'|'round'|'long'|'square'|'heart', jaw: -1..1, chin: -1..1, cheeks: 0..1, jowls: 0..1,
  brow: 0..1 (heaviness), browShape: 'straight'|'arched'|'bushy', eyes: 'round'|'narrow'|'heavy'|'bright', ears: 0..1,
  nose: 'small'|'straight'|'long'|'rounded'|'aquiline',             // shape only; size not exaggerated
  mouth: 'thin'|'wide'|'grin'|'pursed', teeth: bool,
  hair: 'bald'|'receding'|'side_part'|'combover'|'bouffant'|'feathered'|'shag'|'afro'|'long_straight'|'curly'|'bob'|'beehive'|'perm'|'pompadour'|'brush_cut'|'wavy_swept',
  hairColor: 'black'|'dark_brown'|'brown'|'auburn'|'blond'|'red'|'grey'|'white'|'salt_pepper', hairVolume: 0..1,
  sideburns: 0..2, facial: 'none'|'moustache'|'walrus'|'pencil'|'beard'|'goatee'|'mutton_chops', stubble: bool,
  glasses: 'none'|'aviator'|'horn_rim'|'wire'|'half_moon'|'big_square'|'cat_eye',
  outfit: 'suit'|'three_piece'|'tweed'|'turtleneck'|'blouse'|'dress'|'twinset'|'clerical'|'plaid_shirt'|'cardigan'|'safari',
  outfitColor: 'navy'|'brown'|'grey'|'tan'|'green'|'burgundy'|'black'|'cream',
  tie: 'none'|'wide'|'narrow'|'bow'|'ascot', tieColor: string (palette), lapels: 'wide'|'normal', collar: 'wide'|'normal',
  pearls: bool, earrings: bool, brooch: bool, prop: 'none'|'pipe'|'cigar'|'cigarette'|'rose'|'hard_hat'|'mukluks_badge'|'reading_glasses_on_chain',
  age: 25..90 (lines, greying), exaggerate: 0..0.8, signature: 'chin'|'jaw'|'ears'|'brow'|'hair'|'glasses'|'smile'|'jowls'|'none' }
```

- **Style.** Late-1970s editorial cartoon: big head, small shoulders, ink outline (2 px, rounded joins), flat fills with one cross-hatch shadow, a paper-tone background disc in the party colour (or none). Rendered in a 200×240 viewBox; sizes scale the SVG. Expressions change brows, mouth and eyes only.
- **Determinism.** `lookFor(who)` = hand-tuned entry in `art/looks.js` (real people, keyed by npc id) ⊕ CONTENT's `lookHints` ⊕ a seeded draw from `who.id` with period-appropriate distributions by gender and birth decade (more sideburns and wide ties for men born 1930–1950; bouffants, perms and twinsets for women; greyer with age). Same id → same face, always.
- **Hand-tuned looks.** For every real person with a photo, ART looks at the downloaded photo (the builder can view JPEGs) and writes a LOOK in `art/looks.js` with a one-line note of the cues used ("Clark: high forehead, swept dark hair, strong chin → signature chin, exaggerate 0.45"). The Tier S/A cast (about 60–80) is done by hand; for other real MPs with photos, at least hair, glasses, facial hair and age are set from the photo. Real people without a photo get a neutral seeded look (no invented distinctive features) and their note says "no photo".
- **The player's avatar builder** (creation step "Your likeness", CLIENT screen using `lookOptions()`, `randomLook()`, `caricature()`): pick each field with live preview, "shuffle", period presets ("Bay Street", "Prairie populist", "Union hall", "Notaire", "Schoolteacher", "Oilpatch"), saved as `choices.look` → `state.player.look`. Archetypes ship with a preset look.

### 9.4 Photos (`art/build/fetch-portraits.mjs`, `assets/portraits/`)

1. **Who.** Every real person in the data (`npcs-core.json` and `npcs-mps.json`, using their `wiki` titles). Until CONTENT's files land, ART builds the list itself from `scratchpad/allpol/src/mps31.json` (`page` titles), `src/people.json` (355 cached articles whose infobox `image =` gives the file name offline) and the names in DESIGN §11.2, computing ids with `engine/ids.js`; it reconciles with CONTENT's ids at the sync point (§16).
2. **Licence check** through the API, never by guessing: `https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=250&titles=File:A|File:B|…` (up to 50 titles per request) with the header `User-Agent: AllPolResearch/0.1 (game history research)`. For people whose infobox image is unknown, `en.wikipedia.org/w/api.php?action=query&prop=pageimages&piprop=name&titles=…` (50 per request). **Accept** only files on Commons (`imagerepository: "shared"`) whose `LicenseShortName` is Public domain (any PD-* template, incl. PD-Canada / PD-Crown-expired / Library and Archives Canada no-restrictions), CC0, CC BY (any version) or CC BY-SA (any version). **Reject** everything else (non-free, fair use, NC, ND, "no licence", local files, unclear). Record `Artist` (stripped of HTML), `LicenseShortName`, `LicenseUrl`, the file page URL.
3. **Be gentle.** The API rate-limits (it answered "too many requests" during Stage 1): one request at a time, at least 1.5 s apart, `maxlag=5`, exponential back-off on 429/503 up to 5 minutes, and a **disk cache of every API response and download** in the scratchpad (`…/scratchpad/allpol/portrait-cache/`) so re-runs cost nothing. Thumbnails come from the `thumburl` the API returns at width **250** (a standard step, so it is served from cache); download them one at a time, 1 s apart.
4. **Process.** Crop to a 4:5 head-and-shoulders box (centre-top heuristic; hand-adjust the core cast), resize to 200 px wide, JPEG quality ~70, strip metadata, ≤ 20 KB. Write `assets/portraits/<npcId>.jpg`, `assets/portraits/index.json`, `art/portrait-index.js` and `assets/CREDITS.md`.
5. **Display.** `face(who, {mode: 'photo'})` shows the photo (with a subtle period treatment in CSS: slight sepia on cards, greyscale halftone in newspapers) and a credit on hover (`title`) and on tap (a small ⓘ that opens the credit). Settings → "Faces: Photos / Caricatures" (CLIENT stores it in `localStorage['allpol.prefs']`); default **Caricatures** (the cartoon look is the game's identity, works for everyone, and keeps real-photo exposure to players who choose it). Cartoons are always caricatures.
6. **If the network is unavailable** at build time, ship caricatures only; nothing else changes. The game never needs a photo to work.

### 9.5 Party emblems, maps, the chamber (`art/emblems.js`, `art/maps.js`, `art/chamber.js`)

- **Emblems:** five original period badges (PC, LIB, NDP, SC, OTH) in four variants. Colours as tokens: `--pc #1f4e9c`, `--lib #c8202f`, `--ndp #f08a1c`, `--sc #2e8b3d`, `--oth #7d8696` (shared with CLIENT through `art/art.css`).
- **Canada map (1979):** a hand-simplified SVG of the ten provinces and two territories (the **undivided NWT**), ≤ 40 KB, with `data-prov` hooks, label positions, and callouts for PE, NS, NB. Fills by seat leader with intensity by share; labels show seat counts. Used on the Pulse ("the Map" tab), the riding picker (province filter) and the wrap when a by-election lands.
- **The Commons chamber:** the real layout, **government benches on the Speaker's right facing the opposition**, the Table and Mace between, 282 seats in rows, the Speaker's chair at the head. Seats per side follow the party counts; where a side's benches run out, the surplus sits at the far end across the aisle, as the House did when needed (the exact 1979 seating chart is **[?]**: draw it as a plausible layout and say so in the gallery caption). `chamberView.seats` comes from `house.seatPlan`. In a recorded division members **rise in their places** to be counted, yeas first, row by row, then the nays (the Canadian practice): `animateDivision` lifts each seat glyph in sequence while the clerk's count ticks up, then stamps PASSED or DEFEATED. The player's seat glows.
- **Hemicycle:** a compact seat-count widget (the owner asked for one) for the Pulse, the wrap and the chapter end, labelled "seats" (it is a chart, not the chamber).

### 9.6 The news kit (`art/news/*.js`)

Mastheads in the §4.4 styles, built in CSS and SVG with Google Fonts: **UnifrakturMaguntia** (broadsheet_classic nameplate only), **Old Standard TT** (body, Hansard), **Oswald** (tabloid and headlines), **Courier Prime** (wire, slips, telex), **Playfair Display** and **Inter** (chrome, as on the Whip hub). Components:
- **Front page** (full, card, thumb): nameplate, ears (price, edition, weather), the lead with a photo or caricature in a halftone frame, a deck, bylines with the columnist's face, two or three stories, the poll box under the fictional pollster, the cartoon, the watermark. French dailies get French furniture ("Le Réveil — Montréal, le samedi 20 octobre 1979"). The riding weekly is cosier (a church-supper notice, the Legion's euchre night as filler from templates).
- **TV bulletin card:** "The Nightly" lower-third, the anchor's face in a CRT-rounded frame with scanlines, a slide of the newsmaker, the item headline.
- **Radio Open Line card:** a dial with the fictional call letters, the host's face, caller lines as transcript bubbles.
- **Ticker**, **wire strip** (telex paper with sprocket holes and a typing reveal), **poll chart**, **gossip column** (with rumour/confirmed/denied stamps), **Hansard excerpt** (two-column typeset record).

### 9.7 Editorial cartoons (`art/cartoons.js`, `assets/cartoon-scenes.json`)

About **14 scenes** drawn as SVG compositions with slots for 1–3 caricature heads on small bodies, label tags and props: `tightrope` (the minority), `seesaw` (the balance of power), `lifeboat`, `tug_of_war`, `boxing_ring`, `budget_axe` (an axe labelled by the cut), `house_of_cards`, `hot_potato`, `ship_of_state`, `snakes_and_ladders`, `the_long_wait` (a bench outside the PMO), `calendar_countdown`, `hockey_faceoff`, `canoe_one_paddle`. Each scene declares its topics and the satire dials it may appear under; all are political metaphors and `realSafe`. The engine picks scene and cast (§3 `press.pickCartoon`), the GM writes the caption (GM-CONTRACT §5.4), CONTENT supplies desk-mode captions. Signed by a fictional cartoonist ("Kip") of the outlet.

### 9.8 The juice kit (`art/anim.js`, `art/juice.js`, `art/art.css`)

Stamps and seals (FILED on submit, SENT on a letter, PASSED/DEFEATED on votes, SECRET in caucus, CONFIRMED/DENIED on gossip), badges for milestones (round brass medallions with the §4.4 icons, bronze/silver/gold), the relationship meter (five segments Enemy · Cold · Neutral · Warm · Ally; an uncertain range shows two lit ends and a hatched middle, never a number), the heckle meter (a needle on a brass dial: Quiet · Murmurs · Uproar · Order!), confidence bars as typewriter-ribbon gauges, the desk diary (a Hilroy-style week page with inked fixed blocks), the channel chrome for conversations, pink message slips that flutter in, card flips for the opportunity hand, counting-up ledger numbers, the front-page reveal, and the division animation. All motion is short (≤ 900 ms except the division, ≤ 8 s with a Skip), never blocks input, and has a reduced-motion end state.

### 9.9 Styles

`art/art.css` holds the art components' styles under the `ap-` class prefix and the shared tokens (party colours, paper tones `--newsprint #efe7d4`, `--manila #e8d3a3`, `--pink-slip #f7c6cf`, `--ink #1c1a17`, `--carbon #2b3a67`). CLIENT links it after its own tokens and never overrides `ap-` internals.

**The print look (added after revision 3).** `ui/styles/print.css` and `ui/styles/shell.css` are linked after every older sheet and win. `print.css` holds the tokens and the grounds: every component stands on exactly one ground and takes both its background and its text from it. Chrome (`--p-*`, `.g-chrome`) is the sheet; stock (`--a-*`, `.g-stock` and `.stock--newsprint|bond|pink|manila|canary|carbon`) is an artefact, always dark ink on light paper in both looks; studio (`--s-*`, `.g-studio`) is the broadcast ground, the same in both looks; an ink fill (`--i-*`, `.g-ink`) is the selected state. The old `--u-*` and `--ap-*` names are aliases of these. `art/tokens.js` mirrors the party values and derives the four values of a party founded in play (`partyTokens`). Four families only: Archivo, Newsreader, Courier Prime, UnifrakturMaguntia. `shell.css` styles the furniture around a page: the nameplate (`.pr-plate`, every page but the index, which keeps the poster header), the Wire (one stepping teletype line, `ui/kit/wire.js` `mountWire`), the section index, the margin (`.ui-side`; under 1000px a strip `.pr-strip` and a drawer `#pr-drawer` on every page but the index), and the test card shown before the game has loaded. `ui/styles/desk.css` (linked after `shell.css`) holds the things handled at the desk, each a sheet on its own stock: Rolodex cards, the regard meter (five pips in the ground's ink, the word once), the desk diary, conversations (every kind of meeting is a light sheet; the player's own lines are on manila), the suggested week (a typed memo with a red stamp) and the likeness builder. Later sheets keep this order: print, shell, plates, studio, papers, boards, desk, motion. One dialog (`ui/kit/dialog.js` `confirmDialog`) replaces every native confirm; toasts are telegram strips, one at a time. `tests/ui/contrast.test.mjs` walks the routes at 390 and 1280 in both looks and fails on any text under WCAG AA or any sideways scroll, with no list of exceptions; `tests/art/tokens.test.js` holds the token pairs to their ratios.

### 9.10 The gallery (`art/gallery.html`)

A dev page (served, not linked) showing every emblem variant, 40 seeded caricatures at every size and expression, every hand-tuned real look beside its photo, the map, the chamber with a test division, every news component with fixture data, every scene, badge and stamp, in both light and dark backgrounds and at 390 px. `tests/ui/gallery.test.mjs` screenshots it (Playwright) for review.
---

## 10. M1a screens and navigation (CLIENT)

**Look.** The Whip hub's chrome (`/index.html`): background `#12151c`, panels `#1b2029`/`#232a35`, lines `#323b4a`, ink `#ece6d8`, dim `#9aa3b2`, gold `#e3b54a`/`#f6d27a`, Playfair Display headings, Inter body. That is the default "night sitting" theme; a "day sitting" theme swaps the chrome to manila. In-world documents render as **paper inserts** (pink slips, memos, letters, newspapers, Hansard) using ART's components. All colours are CSS tokens on `:root`, redefined per theme. Fonts from Google Fonts only.

**Feel.** It must play like a lively game, not a form: faces everywhere, a reaction to every action (a stamp, a count-up, a face changing expression, a headline), short animations, and the next interesting thing always one tap away. The writing composer stays calm and roomy: the fun is around the writing, never in its way.

**Navigation.** Hash router (`#/desk`, …). Phone: a bottom tab bar **Desk · In-tray · Talk · House · Papers** with a **More** sheet (Riding, Rolodex, Pulse & Map, Career, Settings). Desktop (≥ 900 px): a left sidebar with the same items and badges (unread slips, open threads, a pending vote, new papers). A **ticker** of headlines runs under the top bar on every in-game screen (static under reduced motion). Modal routes: composer, thread, wrap, vote night, milestone toast.

| Route | Screen | M1a content and the fun in it |
|---|---|---|
| `#/` | Title | The Peace Tower at night (original SVG), party emblems, **opening disclaimer** (§12.7: alternate-history fiction; takedown contact; privacy notice), Continue / New / Import. No real person's face here |
| `#/new/zero` | Session zero | Content dials, historical deaths, own death, director, satire dial (with a sample cartoon caption at each setting), UI language (EN only in M1a) |
| `#/new` … `#/new/9` | Creation | Quick start: three PC archetype cards with their caricatures, riding and a one-line pitch (editable). Full route: 1 start mode (Backbench; the other four shown as real options, disabled, "arrives in M2/M3/M4/M6") and party (PC enabled, emblems for all four; others "arrive in M1b"); 2 riding (province map filter + searchable list by margin and price; locked seats show the holder's face and "held by …"); 3 identity, age, family, prior service, bio, GM note; **4 "Your likeness": the avatar builder** (§9.3); 5 attributes and languages; 6 background and skills; 7 traits; 8 baggage (8 items, stacking warning); 9 ambitions and review: a **campaign-poster** preview of the new MP (caricature, emblem, riding, slogan). Running BP total and live sheet preview on every step |
| `#/desk` | The Desk | The **desk diary** for the week; the five bars as ribbon gauges; the state block; the briefing with faces on every digest item and slip; hooks as index cards; the **big call** highlighted; the hours allocator (typewriter-ribbon bar, +/− steppers, drag on desktop, locked fixed blocks, presets, expected ranges); allowance and **GM ink** (an ink bottle that empties); the Wire (telex strip, urgent items flash); End week (a FILED stamp) / Hold week / Fast-forward |
| `#/intray` | In-tray | Pink slips and letters as envelopes that open, invitations, favours and promises due, the **card hand** (flip to play; temptations absent in M1a), storylets |
| `#/compose/:docId` | Composer | Brief, word band and live count, audience, FR toggle, the published rubric, aide's pre-read, Give to my LA, Submit (stamp) / Hold for GM; the **in-world wait card** while judging (the night editor reading, a typewriter clacking visually); the **result card**: band as a big rubber stamp (TRIUMPH, SUCCESS, MUDDLE, FLOP, BACKFIRE), six scores as gauge needles with the evidence quotes, weakest/strongest point, NPC reactions with faces, the effect preview, and — if picked up — **the headline your piece made**, on that outlet's masthead, with your face |
| `#/talk`, `#/talk/:id`, `#/talk/new` | Conversations | Thread list like a chat app, each dressed by channel (rotary-phone header, folded note, menu card, letterhead, scrum microphones) with the other person's face; thread view with the reply typing out live (`typeOut`), the face changing **expression** with mood, deal/ask buttons from code menus, promise chips, leak-risk and allowance meters, the relationship meter moving at the end of the call; new thread (Rolodex search with faces + channel + topic; refusals by the gatekeeper's office shown as a curt slip); **scrums**: 2–3 reporters' faces round you, one asks at a time |
| `#/house` | The House | Order Paper; the **QP flow** as a visual exchange: your face and the minister's across the floor, your question typed in, the minister's reply streaming, the **heckle meter** swinging, a Speaker's "Order!" banner when called, then the supplementary and the result (edge, clip-worthy) with a Hansard snippet; S.O. 43 (always refused, with the chorus of "No!"); maiden speech; committee; votes |
| `#/house/chamber` | The chamber | The seat plan with faces on hover/tap (every MP), party blocks, your seat; on vote night the division animation |
| `#/caucus` | Caucus room | Wednesday agenda, speakers' list as faces in a row, your speech, murmurs (discontent as a crowd-noise bar and overheard lines) |
| `#/riding` | Riding office | Cork board: casework index cards, association mood, notables (faces pinned up), nomination watch (the local rival's face, dimmed until awake), money and donors (a thermometer), the read-only **Economy card** for the riding |
| `#/rolodex`, `#/rolodex/:id` | Rolodex | A spinning card file: one card per person met, with face, emblem, role, the **relationship meter**, what they believe, memories, favours, promises; unknown fields "—"; photo credit under the face in photo mode |
| `#/pulse` | The Pulse & Map | The last published poll as a line chart with the footnote, regional polls, top issues, the doorstep history, discontent murmurs, the **Canada map** coloured by seats (tap a province for its seats and polls) and the **hemicycle**; the national Economy card |
| `#/papers`, `#/papers/:week` | Papers (the news feed) | A swipeable stack for the week: the national broadsheet, the French daily, the tabloid and your riding weekly as **front pages**; **The Nightly** TV card; **Open Line** radio card; the **editorial cartoon**; **Gallery Gossip**; **Hansard** excerpts; the poll; older weeks below; pin a page to your **scrapbook** |
| `#/career` | Career | A campaign-poster header; bio and tags; posts; the **next door** panel; gates (doors open/closed with reasons); confidence bars and quarterly objectives; Accomplishments; Rumour/Evidence/Stigma; slate debriefs; **the milestone shelf** (badges, unearned ones as embossed blanks, hidden ones as "?"); the scrapbook |
| `#/wrap/:week` | Week wrap | The **front-page reveal** (the lead outlet's page drops in, headline about you when you made news), then the ledger counting up with named dampeners, the doorstep read, the Commentariat with faces, new badges with a seal stamp, the cartoon, Next week |
| `#/ff` | Fast-forward | Standing Plan, watch conditions, the diary pages flipping week by week, stop reason |
| `#/vote/:id` | Vote night | The 13 December division: the live band before, then the **chamber animation** (members rise, the clerk counts, PASSED/DEFEATED), the count by party, your vote, the narration, the next morning's front page |
| `#/end` | Chapter end | Fell (writ issued, "Election called" poster) or survived (the alt-1980 epilogue); scorecard; milestones earned; "Continues in M1b" |
| `#/settings` | Settings | GM mode (Auto/Remote/Desk), **Faces: Caricatures / Photos**, motion (System / Reduced / Full), theme, saves (slots, export, import, delete), content dials (read-only after creation), disclaimer, privacy, **photo credits** (from `assets/CREDITS.md`), about |

Out of M1a (not built): Cabinet (beyond nothing), Wilderness, Newsroom, Boardroom, Legislature/City Hall, Election night, Convention floor, Legends, Clip of the Week. The riding-level map of 282 ridings is not built (the province map stands in).

---

## 11. GM contract (summary)

See `GM-CONTRACT.md` v1.1. M1a kinds: `judge`, `qp_exchange` (two calls), `npc_turn` (one-to-one, scrums included), `world_turn` (once for a turn or a fast-forward, after the desk has written it), `compact` (thread summaries only). Transport is API.md's: `POST /allpol/api/v1/gm/<kind>` with `{v:1, data:{campaign_record, recent, request, submission, doc_kind, group, lang}}`, SSE `meta/heartbeat/progress/fallback/delta/result|refusal|error/done`, `POST /session`, `GET /budget` (GM ink), `GET /health`. `engine/gm.js` provides `RemoteGM` and `MockGM`, switchable at runtime; `engine/validate.js` validates on both sides with `engine/gm-schemas.js` (1.1.0) and tolerates the server's placeholder shapes until the merge (GM-CONTRACT §10). Prompts are ES modules in `gm-prompts/` (CONTENT), shaped to drop into the server's `_lib/bible.js` and `_lib/kinds.js`:

```
gm-prompts/
  index.js        BIBLE_VERSION, BIBLE_TEXT (byte-stable), KIND_INSTRUCTIONS {judge, qp_exchange, npc_turn, world_turn, compact},
                  re-exports OUTPUT_SCHEMAS, KIND_SETTINGS, SCHEMA_VERSION from ../engine/gm-schemas.js
  bible/*.js      L0 parts: role; rules digest; the §12.4 real-people rules verbatim; tone and period lexicon (§12.5);
                  the published rubric and base-rate instruction (§13.5); calibration exemplars (3 per kind per band);
                  the anti-injection rule (§13.6); the data-tag guide (<campaign_record>, <recent_state>, <request_data>,
                  <player_document>); news-feed and cartoon-caption guidance (satire dial, political metaphor only)
  bible.generated.js   built by tools/build-bible.mjs from data: the fact pack ([firm] as fact), platforms, core voice cards,
                  the event catalogue digest, the outlets and their voices
  kinds/judge.js, kinds/qp_exchange.js, kinds/npc_turn.js, kinds/world_turn.js, kinds/compact.js
  README.md       how the server uses it; the move-to-server note
```
---

## 12. Saves

`save.js`: a snapshot of the state plus the append-only `log`, `version` + `migrate()` chain, gzip with `CompressionStream` (fallback: plain JSON), IndexedDB database `allpol` with stores `saves` (slot → blob) and `meta`; `localStorage` holds only settings and the last slot id (wrapped in try/catch). Autosave at each wrap and after each judged document. Export/import one `.allpol` file (gzip JSON). Pruning at each wrap: `aiResults` keep effects, hash, model, bible and usage; text only if pinned (Hansard and front pages the player keeps; starred threads). Loading never calls the AI. The feed keeps the last 8 weeks plus pinned pages (scrapbook); older feeds keep only the lead headline per outlet.

---

## 13. Test plan

### 13.1 Engine (`tests/engine/*.test.js`, `node --test`, ENGINE)
- **Data and totals:** 282 ridings; per-province counts (NL 7, PE 4, NS 11, NB 10, QC 75, ON 95, MB 14, SK 14, AB 21, BC 28, YT 1, NT 2); 1979 winners PC 136, LIB 114, NDP 26, SC 6; base shares sum to 1 per riding (run on fixtures and, when present, on the real data).
- **Calendar:** week 1 = 1979-06-04; week 19 contains 9 Oct; week 28 contains 11 and 13 Dec; weeksInHouse(week 8) = 8; sitting weeks 19–28 only.
- **rng:** same seed and keys ⇒ same sequence; different key order ⇒ independent streams; no `Math.random`/`Date.now` in `engine/` (grep test).
- **Formulas** (one test per §7 formula, with the DESIGN worked examples: all 2s + attr 3 ≈ 50 Muddle; all 3s + attr 5 + file ≈ 79 Success; all 4s + attr 7 ≈ 88 Triumph; all 1s ≈ 36 Flop).
- **Property tests on caps** (seeded loops, no library): no sequence of all-4 judgements breaks +3 national / +6 riding Profile per week or +6 regard per NPC per week; meters stay in range; bio terms ≤ +15 on any composite; desk and aide items never Flop or Backfire; no single judgement awards an Accomplishment.
- **13 December replay:** with historical attendance (opposition full, Speaker excluded, 3 PC absent, SoCred abstaining) `division()` returns 139–133 against the government; with SoCred voting yea and full PC attendance it survives 142–139; documented divergences flip it.
- **Seat model:** replaying 1979 with zero swing returns the 1979 winners (sanity); feeding the real 1980 provincial swings (computed from `shares1980` vs `shares1979` aggregates) returns LIB 147, PC 103, NDP 32, SC 0 within ±5 per party (noise off, then averaged over 50 seeds).
- **Creation:** BP arithmetic on each archetype; caps (baggage ≤ 15 BP, ≤ 1 grave, ≤ 4 positive and ≤ 3 negative traits, ≤ 2 lowered stats); locked ridings unpickable; the displaced MP is absent.
- **Validator:** accepts the GM-CONTRACT examples; rejects malformed fixtures (wrong enum, extra key, unknown menu id, event not in candidates, too many headlines → truncated with a warning, evidence not a substring → capped at 2, 4 without standout_reason → 3, `will_leak` for a real NPC → rejected).
- **Lint:** "email" flagged in 1979; "the Charter" flagged before April 1982; a real name within 6 words of "affair" flagged.
- **Pipeline:** `beginWeek`/`resolveWeek` keep invariants for 30 weeks with MockGM; save → load round-trip is exact (deep equal); fast-forward stops on each listed anchor; NMR after 4 holds triggers Local −2.
- **Ids:** `ridingIds` gives 282 unique ids; every 1979 winner's `realId` is unique (true on the current data; the builder resolves future collisions); the player's displaced MP id resolves.
- **Views:** every view's people are `Who` objects with a valid `personKind`; every party reference is a known party id; no view contains a URL.
- **Feed:** `assembleFeed` returns a Feed with at least the national broadsheet, the riding weekly, the TV card and the ticker in both desk and GM modes; a pickup success puts a player story on the chosen outlet; the cartoon cast contains only people in the scene's slots and no real person in a non-`realSafe` scene; the watermark is present.
- **Milestones:** each test id fires on a constructed state and never changes a meter (snapshot the meters before and after).
- **House visuals:** `seatPlan` places 282 MPs plus the Speaker with one seat each and the player once; the division `sequence` lists every voting MP exactly once and matches the count; `heckle` stays in 0–100 and rises with `speaker_intervention`.
- **Server tolerance:** `validate` accepts the server's placeholder shapes (GM-CONTRACT §10) and normalizes them.
- **Import guard:** no file under `engine/`, `ui/` or `art/` imports `gm-prompts/`; nothing in `engine/` imports `art/` or `ui/`; `art/` imports only `engine/ids.js` from `engine/`.

### 13.2 Content (`tests/content/*.test.js`, CONTENT)
JSON parses; every file matches its §4.2 schema; every real person's id equals `realId(name)` (or the recorded collision form) and carries `wiki`, `gender`, `born` (or null with a note); every outlet uses a §4.4 masthead style and no outlet, station, network or pollster name equals a real 1979 one (checked against a list in `tools/`); every milestone uses a known icon and test id; every scene id in `cartoon-captions.json` exists in `assets/cartoon-scenes.json` (skipped until ART lands it) (hand-written checks); ids unique; every cross-reference resolves (riding ids, npc ids, template ids, card choices, anchor weeks match their dates); every real NPC has `guardrails`, no `secrets`, no `hiddenRole`; no fictional masthead equals a real newspaper name; `conf` present on historical claims; at least 150 canned lines covering every mood × intent; `gm-prompts` renders every GM-CONTRACT example for every kind; estimated tokens (chars / 4) within budget (bible ≤ 28k; judge 4k; qp 5k; npc 4k; world 16k; compact 1.5k of fresh input); the real-people rules appear verbatim in the bible; `systemPrompt()` is byte-identical across calls.

### 13.3 Art (`tests/art/*.test.js`, ART; `node --test`, plus one Playwright gallery test)
- Every exported render function returns a well-formed string for its fixture (an XML parse of SVG output; balanced tags for HTML), escapes HTML in every text field (a `<script>` name renders as text), and contains **no `http:`/`https:` URL** and no `url(` to anything but in-document `#ids`.
- Determinism: `lookFor(who)` and `caricature(who)` are byte-identical across calls and processes for the same id.
- Caricature policy: `exaggerate` clamps to 0.6 for `real:true`; skin index is never changed by expression, exaggeration or age; `signature` is never a forbidden feature (the LOOK enum makes it impossible; the test asserts the enum).
- Photos: every entry in `assets/portraits/index.json` has a file on disk ≤ 20 KB, a licence in the allowlist, author, file-page URL and credit; every file on disk is in the index; `CREDITS.md` lists every entry; no portrait id is fictional or generated.
- Emblems: the five parties render in four variants with the party name as text; colours match the tokens.
- Map: 12 provinces/territories with `data-prov`, the NWT as one shape; labels for all; the text table equivalent matches.
- Chamber: 282 seats + Speaker; government on the Speaker's right; `animateDivision` resolves under reduced motion immediately.
- Size budget: `assets/` ≤ 8 MB, `art/` ≤ 400 KB.
- `gallery.test.mjs`: loads `art/gallery.html` at 390 and 1280 px, no console errors, no horizontal scroll, screenshots into `tests/ui/shots/gallery/` (gitignored); it lives in `tests/ui/` and runs with `npm run test:ui`.

### 13.4 UI (`tests/ui/*.test.mjs`, CLIENT; Playwright)
- `const require = createRequire(import.meta.url); const { chromium } = require('playwright');` then `chromium.launch()`. **Never run `playwright install`.**
- `tests/ui/serve.mjs`: a tiny `node:http` static server rooted at the worktree root so the game loads at `http://127.0.0.1:<port>/allpol/` (correct MIME types for `.js`, `.json`, `.css`, `.svg`, `.jpg`). `/allpol/api/*` returns 404, which forces desk mode; tests also pass `?gm=mock&seed=42`.
- Viewports 390×844 and 1280×800. Every test fails on any console error or page error, on **any request to a host other than 127.0.0.1, fonts.googleapis.com and fonts.gstatic.com** (the no-hotlinking rule), and checks `document.documentElement.scrollWidth <= innerWidth`.
- Flows: title → quick start (Peterborough) → Desk; full creation route with BP limits **and the avatar builder** (shuffle, a preset, the poster preview); plan hours and End week → wrap (front-page reveal, ledger count-up) → Next week; write and submit a press release (desk read) → result card with a stamp; open a phone thread, send two messages (canned replies, the face's expression changes) → allowance moves; a scrum; QP flow with the heckle meter; the Papers stack (front pages, TV, radio, cartoon, gossip, Hansard) swipes on phone; Faces toggle Photos ⇄ Caricatures changes every face on the Rolodex and a credit shows on tap; reduced motion (emulated) → no ticker animation and instant reveals; fast-forward from week 4 stops at week 6 (deaths on) and week 11; jump (debug `?week=27` save fixture) to the December vote → chamber animation (Skip works) → chapter end; save, reload, continue; export/import.
- Screenshots of every screen at both widths into `tests/ui/shots/` (gitignored) for review.

---

## 14. Headless persona sims (`sim/`, ENGINE)
`node sim/run.js --persona grinder,loyalist,idle --runs 500 --to 29 [--seed 1] [--json out.json]`. Each run: `newGame` from a fixed archetype (rotating the three), `MockGM({desk:false, judgePolicy})`, then per week the persona's policy picks a plan, documents, threads and votes through the same `Game` API the UI uses (so sims exercise the real code paths).

| Persona | Policy | Judge scores (MockGM `judgePolicy`) |
|---|---|---|
| **Grinder** | Uses every free hour: riding preset in recess, Ottawa preset when sitting, casework to keep the queue under 10, 2 judged items a week (press release + caucus speech or S.O. 43), maiden speech and question, works the whip and one SoCred MP in December, rests 6 h | All dimensions 2–3 (seeded) |
| **Loyalist** | Party-line everything, attends every caucus, extra House duty and whip duty, objectives first, 1 judged item a week, never speaks against the line | All 2s |
| **Idle** | Holds every week (NMR) | — |
| *(informational)* **Maxer** | Grinder with 0 h rest | All 3s |

**M1a gates** (DESIGN §16 M1a item 12 and §1): Grinder and Loyalist median week has net-positive deltas (`net = ΔLocal + ΔCaucus + ΔWhip/2 + ΔPress + ΔProfile + ΔPartyBase − max(0, ΔStress)/2 > 0`); Grinder and Loyalist reach a tier-0.5 role **or** a completed patron objective set by week 26 in ≥ 80% of runs; Idle promoted to anything < 1%; every dampener that fired appears in the ledger; **every week of every run produces a Feed with a front page and at least one face-bearing item, and Grinder earns ≥ 5 milestones by week 29 in the median run (fun check, reported)**. **Reported, not gated** in M1a: Maxer burnout week (target 8–12), government survival rate on 13 Dec for Idle (target: falls in ≥ 85%) and for Grinder with levers (target band 25–55%), PC Gallup in December vs the historical track, the Prince Albert result distribution (NDP win ≥ 50% with no player help). **Extended M0 run** (`--to 135 --continue`): after week 29 a code-only continuation (instant seat-model election on 18 Feb 1980, generic weeks, no anchors) reports first tier-1 timing against §1 (9–18 months) as information for M1b/M2 tuning. CI uses `--runs 50`; the gate run uses 500.

---

## 15. Decisions on open questions (defaults; builders do not reopen these)

| # | Question | Decision |
|---|---|---|
| D1 | Real names for ordinary MPs? (§17 Q3 assumed ~140 real, rest generated) | The ridings data is now Wikipedia-verified with national sums matching, so **all 282 sitting MPs use their real names** (Tier B, `real:true`, real-person rules: no secrets, no hidden roles, lawful moves only, no invented private life). The player's riding's real winner is silently absent. The stand-in generator still exists for by-elections and new candidates, and `settings.realBackbenchers:false` swaps non-core MPs for stand-ins. Owner may revisit |
| D2 | Chief Government Whip unverified | Named only if CONTENT verifies him from the caches (else referred to by title). The player's day-to-day whip is a **fictional regional deputy whip** (Tier S, can carry a storyline) |
| D3 | Rivals (§11.2) when every seat holds a real MP | 2–3 real PC backbenchers from the player's region are the slate rivals (lawful, professional rivalry only); the **local rival** (wants your nomination) and the "fictional friend" are fictional riding/party people |
| D4 | Theme and fonts | Whip hub dark gold/serif chrome as the default "night sitting" theme (a manila "day sitting" theme too); in-world paper inserts in §15's 1979 fonts. Google Fonts: Playfair Display, Inter (chrome, instead of IBM Plex Sans), Old Standard TT (newspapers, Hansard), Oswald (headlines), Courier Prime (slips, wire), UnifrakturMaguntia (one broadsheet nameplate). Nothing else |
| D5 | Endpoints | API.md's: `/allpol/api/v1/{session, gm/<kind>, budget, health}` (Pages Functions). No `allpol/api/` directory in the static tree |
| D6 | Prompts location and shape | `allpol/gm-prompts/` ES modules exporting `BIBLE_VERSION`, `BIBLE_TEXT`, `KIND_INSTRUCTIONS` (GM-CONTRACT §2), never imported by engine/ui/art; moved server-side at merge (they replace the server's `_lib/bible.js` and `_lib/kinds.js` placeholders); public during development (accepted, fix before launch). **Done at M1a:** now `functions/allpol/api/_lib/prompts/`, never served |
| D7 | World-turn NPC moves | Code picks every NPC action; the GM only narrates them (stricter than §13.3's wording, consistent with §11.5) |
| D8 | QP | Two `qp_exchange` calls (question, supplementary); Q = mean of both |
| D9 | The 8 M1a baggage items | impaired driving, bankruptcy, padded CV, youthful radical record, nepotism, failed business, expense padding, "Lightweight" — no adult or grave items in M1a |
| D10 | Desk mode in M1a | Both "Aide's read (GM offline)" at 0.5× and "Hold for GM", plus a ≥ 150-line canned bank, because tests, sims and offline play need them (DESIGN put the full desk mode in M1b) |
| D11 | `bio_check` | Code-only lint in M1a (anachronism, real-person misconduct, length); the AI kind arrives later |
| D12 | `narrate` | Not used in M1a; the December vote night uses a code ticker |
| D13 | When effects apply | Judgement shown at once; numeric effects at Resolve. Deal acceptance and promises at once; regard at Resolve under the weekly cap |
| D14 | One world turn per turn | Made after the desk has written the turn; it words the summary, what people did about the player and why, the private word, one letter of the next inbox, up to three stories, a column and the line from the wire |
| D15 | Base shares | The real 1979 riding shares (`shares1979`); §9.3's margin-band estimate is not used. The 1980 replay uses real 1980 provincial swings |
| D16 | Gallup | Starts from the real 1979 popular vote (computed from the riding sums); drifts by named drivers from anchors and play; published in the first week of each month with a footnote; rendered under the fictional pollster's name |
| D17 | December vote defaults | Opposition all present (Speaker excluded), PC attendance 0.98 per MP on confidence votes, SoCred abstains unless `deal.score ≥ 60` (design value); replay test uses exact historical attendance |
| D18 | Objectives cadence | Calendar quarters; the first set runs weeks 1–17 so the §1 "objective set by week 26" target is reachable |
| D19 | Tier-0.5 selection | Rounds in week 19 (session opening) and week 24; about 1 role per 4 PC backbenchers; gates §6.2 |
| D20 | Economy and the budget (owner answers 15–16) | M1a carries the economy state and indicators from `economy-1979.json`, the Crosbie budget measures as anchor data, and the ministry from `machinery-1979.json`; the reduced-form model is ported into `engine/econ.js` (`stepQuarter`; BUDGET-ECONOMY §9's name), its §10 gates reported by `sim/econ.js`; the read-only Economy card ships in M1a (BUDGET-ECONOMY §12.1 item 8); `fiscal.js`/`measures.js` and the Budget Builder are M2 (implemented if time allows, required before M2). Budget-making and machinery editing are cabinet/PM features (M2/M7). Not dropped |
| D21 | Map | A simplified **province-level** 1979 map (NWT undivided) on the Pulse, in the riding picker and in by-election news; no 282-riding map in M1a. The chamber seat plan doubles as the "who sits where" view |
| D22 | Data loading | `fetch` of JSON (no JSON import attributes, for browser compatibility) |
| D23 | Player death and adult content defaults | Random own death off, adult baggage off by default in session zero (owner can change) |
| D24 | Week numbers | Week n starts 1979-06-04 + 7(n−1): NL election wk 3, Wagner wk 6, Diefenbaker wk 11, Throne Speech wk 19, embassy dropped wk 22, Mississauga wk 23, Prince Albert and Trudeau's resignation wk 25, budget and vote wk 28, chapter end wk 29, Caper wk 35, election wk 38 |
| D25 | Ids | `engine/ids.js` (Stage 1): real `npc_<slug>`, authored fictional `fic_<slug>`, generated `gen_NNNN`, player `pc_N`; ridings `ON-071` by `ridingIds()`. Replaces revision 1's `mp_ON-071` |
| D26 | Default face mode | **Caricatures** (consistent for every character, the game's look); Photos is a Settings toggle stored per viewer in localStorage; in Photos mode people without a licensed photo keep their caricature; cartoons are always caricatures |
| D27 | Which photos | Real people only; Wikimedia Commons files with PD, CC0, CC BY or CC BY-SA licences, verified through the API; credit on hover/tap and in Settings → Photo credits and `assets/CREDITS.md`. Nothing else, ever |
| D28 | Party emblems | Original badges in the party colour with the party's name; never the real logos. Provincial parties reuse the same generator in M3 |
| D29 | News outlets | All fictional (DESIGN §11.2 list, plus a tabloid "The Courier" as the populist voice, "Le Réveil" as the French daily, "The Nightly" on DBC as TV, a per-riding AM "Open Line"). Every rendered page carries the watermark |
| D30 | Cartoons | Code picks scene and cast from `assets/cartoon-scenes.json` by topic and satire dial; the GM writes only the caption; desk mode uses CONTENT's caption templates; real people appear only in `realSafe` political scenes |
| D31 | Milestones | Cosmetic badges from `data/milestones.json`, checked by `engine/milestones.js`; they never move a number and are never Accomplishments (§4.6 stays the only gate currency) |
| D32 | Commentary kinds | `callin` added (schema 1.1.0) for the radio phone-in; TV lines come from the `tv` outlet's headline, so no `tv` kind |
| D33 | Scrums | One-to-one `npc_turn` exchanges with a rotating reporter among 2–3 present; 3 exchanges; on the record; no new GM kind |
| D34 | Heckle meter | Code-derived from the QP result (`house.heckle`), cosmetic only |
| D35 | The chamber | The real facing-benches layout for divisions (members rise to be counted, yeas then nays); the owner's "hemicycle" is a seat-count chart used as a summary widget |
| D36 | doc_kind | The client sends the server's closed `doc_kind` via `DOC_KIND_TO_SERVER` and its own kind in `request.docKind` until the server adopts `GAME_DOC_KINDS` at merge |
| D37 | Server schema differences | `engine/gm-schemas.js` is the source; the validator tolerates the server placeholders until the merge (GM-CONTRACT §10) |
| D38 | Viewer prefs | Face mode, motion and theme are viewer preferences in `localStorage['allpol.prefs']` (try/catch, defaults when unavailable); they are not in the save |
| D39 | Art in the save | Only `player.look` (≤ 2 KB). NPC faces are derived from ids at render time, so saves stay small and art can improve without migrations |

---

## 16. Work packages and ordered tasks

Four builders run in parallel. Each owns disjoint directories (§2). **Interfaces between them are fixed by this file (§3, §4, §8, §9.2–9.3), `GM-CONTRACT.md`, `engine/gm-schemas.js` and `engine/ids.js`.** If a builder must deviate, it records the deviation at the top of its handback and, for ENGINE only, amends GM-CONTRACT.md.

| Package | Owns | Consumes | Delivers to |
|---|---|---|---|
| **ENGINE** | `engine/`, `sim/`, `tests/engine/`, `tests/fixtures/`, `package.json` | `data/*.json`, `assets/cartoon-scenes.json`, `engine/ids.js`, `engine/gm-schemas.js` | CLIENT (`api.js`, view models §8), CONTENT (GM fixtures), server (validate, schemas) |
| **CONTENT** | `data/` (non-SOURCE), `gm-prompts/`, `tools/`, `evals/`, `tests/content/` | SOURCE files, research caches, `engine/ids.js`, `engine/gm-schemas.js` | ENGINE (world data), ART (ids, `wiki`, `lookHints`), server (prompts) |
| **ART** | `art/`, `assets/`, `tests/art/` | `engine/ids.js`, the view-model shapes in §8.2, research caches, Wikimedia Commons (build time only) | CLIENT (`art/index.js`, `art/art.css`), ENGINE (`assets/cartoon-scenes.json`) |
| **CLIENT** | `index.html`, `ui/`, `tests/ui/` | `engine/api.js`, `art/index.js`, `art/art.css` | the player |

### ENGINE

Order matters: E1 unblocks CLIENT and CONTENT tests.
1. **E1 Skeleton and facade.** `rng`, `time`, `data` (with `tests/fixtures/data/`: 12 ridings, 25 NPCs with `Who` fields, 4 anchors, 3 cards, 1 arc, 1 archetype with a look, 3 outlets, 4 milestones, 3 cartoon scenes), `state` (+ invariants), `api.js` with **every method in §8.1 present** (simple but shape-correct), `views.js` typedefs for every view **including §8.2's visual shapes** with fixture-backed values, `save.js` memory adapter. Deliver early and commit-ready.
2. **E2 Rules and creation.** `rules/*` from DESIGN; `creation.js` (catalog, bpPreview, archetypes, riding picker with province grouping, finalize, the player's people, `look` passthrough); `effects.js` + ledger.
3. **E3 Hours and writing.** `activities.js`, `writing.js` (incl. `pickupStory`), `riding.js`; the aide pre-read and aide drafts.
4. **E4 People.** `npc.js` (with `band5`), `conversations.js` (incl. scrums), `deck.js`, `milestones.js`.
5. **E5 World.** `world.js`, `econ.js` (indicators; the `econ-sim.mjs` port behind `stepQuarter` with `sim/econ.js` reporting the BUDGET-ECONOMY §10 tolerances), `press.js` (gossip, voices, `pickCartoon`, `assembleFeed`, Hansard), `events.js`, `menaces.js`, `careers.js`.
6. **E6 Parliament.** `house.js` (QP + heckle, S.O. 43, committees, `seatPlan`, divisions with `sequence`, SoCred deal, the December vote), `seats.js` (+ by-election, 1980 replay), `mapView`/`chamberView`.
7. **E7 GM.** `lint.js`, `validate.js` (incl. server-shape tolerance), `gmreq.js` (the API.md body), `gm.js` (RemoteGM per API.md: session, budget, SSE, live-text extractor; MockGM: desk judge, canned lines, templated world turn **including the feed words and a cartoon caption**; `judgePolicy`; hold queue), `tests/fixtures/gm/*.json` (one request and one result per kind, in the game's and the server's shapes).
8. **E8 Pipeline.** `turn.js` (begin, resolve order, feed, wrap, fast-forward, NMR, prologue, set pieces, chapter end), IndexedDB + gzip in `save.js`, export/import.
9. **E9 Tests and sims.** §13.1 suite; `sim/` personas and the M1a gates (§14); balance passes in `rules/balance.js` until the gates hold; switch tests to the real `data/` when CONTENT's files are present.

### CONTENT

1. **C1 Ridings and MPs.** Re-copy SOURCE files; `tools/build-ridings.mjs` → `ridings.json` (ids from `engine/ids.js`, base shares, travel bands, locks from the ministry and leaders, Prince Albert personal vote [est]); `tools/build-mps.mjs` → `npcs-mps.json` (ids, `wiki`, gender, born).
2. **C2 Cast.** `npcs-core.json` (verify each real figure against `people.json`, `Clark_ministry.txt`, `machinery-1979.json`, `mps31.json`; `conf` tags; `wiki`, gender, born; the six SoCred MPs; the chief whip question, D2), `npcs-fictional.json` (with `lookHints`, beats), `names.json`, voice cards.
3. **C3 Time and history.** `calendar-1979.json`, `anchors-1979.json`, `branch-cards.json`, `world-1979-1984.json` (the WORLD series from `design/calibration/econ-sim.mjs`, verbatim, conf-tagged), `issues-1979.json`, `factpack-1979.json`, `provinces.json`, `cities.json`; `data/VERIFICATION.md` (every `?` still open and every item confirmed, with the cache file it came from: the §16 M0 verification pass as far as the offline caches allow).
4. **C4 Play content.** `archetypes.json` (3 PC enabled on unlocked ridings, each with a preset look name from §9.3's presets), `storylets.json`, `cards.json`, `arcs.json`, `event-templates.json`, `outlets.json` (fictional mastheads with styles, mottos, TV and radio, the pollster; a real-name blocklist in `tools/`), `templates-text.json` (incl. TV, radio, ticker and weekly-paper filler), `canned-lines.json` (≥ 150, incl. reporters and callers), `lexicon.json`, `milestones.json`, `cartoon-captions.json`.
5. **C5 Prompts.** `gm-prompts/` per §11 and GM-CONTRACT §2: real-people rules verbatim, anti-injection, anti-flattery base rate, calibration exemplars (3 per kind per band for press release, speech, S.O. 43, caucus speech, caucus submission, QP), period voice and lexicon, the news-feed and caption guidance, the per-kind instructions mirroring GM-CONTRACT §5; `README.md` with the move-to-server note and the merge recipe (replace `_lib/bible.js`, `_lib/kinds.js` instructions, `_lib/schemas.js`).
6. **C6 Evals.** `evals/judge-starter.json` (40 items) with expected bands; `evals/real-person-safety.json` (50 adversarial items across npc_turn and world_turn, **including cartoon captions and scrum questions**). Running them costs money and needs owner approval: **do not run them**.
7. **C7 Tests.** §13.2.

### ART

1. **A1 Kit skeleton (deliver first).** `art/index.js` exporting **every §9.2 function with its final signature**, returning simple but valid placeholder output; `art/art.css` with tokens; `art/gallery.html` with fixture data (`art/fixtures.js`, built from §8.2 shapes). This unblocks CLIENT within the first hours.
2. **A2 Emblems** (five parties × four variants, original, §9.1 rule 5).
3. **A3 Caricature generator.** LOOK v1, the seeded `lookFor`, seven expressions, five frames, five sizes, period distributions, the policy clamps, `lookOptions`, `randomLook`, six presets; at least 40 seeded faces that look distinct and 1979 in the gallery.
4. **A4 Photos and real likenesses.** `art/build/fetch-portraits.mjs` (§9.4: batched, cached, gentle, licence allowlist), processing, `assets/portraits/`, `index.json`, `art/portrait-index.js`, `assets/CREDITS.md`; then hand-tuned LOOKs in `art/looks.js` for the Tier S/A real cast from their photos, and photo-guided basics for the other real MPs.
5. **A5 Maps and the chamber.** `provinceMap` (1979, NWT whole), `hemicycle`, `chamber` (facing benches, 282 + Speaker), `animateDivision`.
6. **A6 News kit.** Mastheads for all eleven styles, `frontPage` (full/card/thumb), `tvCard`, `radioCard`, `ticker`, `pollChart`, `gossipColumn`, `hansard`, `wireStrip`.
7. **A7 Cartoons.** The ~14 scenes, `assets/cartoon-scenes.json`, `cartoon()`.
8. **A8 Juice kit.** `badge` (all §4.4 icons, three tiers), `stamp`, `meter` (regard5, bar, thermo, dial), `diary`, `channelChrome`, `envelope`, and `anim.js` (reveal, stamp, count-up, typeOut, pulse, shake, flip, slide) with reduced-motion paths.
9. **A9 Tests and gallery screenshots** (§13.3).

### CLIENT

1. **U1 Shell.** `index.html` (fonts per D4, `<script type="module" src="ui/app.js">`, `art/art.css`), `ui/styles/tokens.css` (night/day themes, paper tokens), `base.css`, `ui/lib/h.js` (tiny DOM helper), `ui/router.js`, nav (tab bar / sidebar, badges), the headline ticker slot, `ui/prefs.js` (face mode, motion, theme in localStorage), `ui/strings/en.js` (every UI string; FR in M1b), `ui/dev/fake-api.js` implementing the §8 API with canned view models **until E1 lands** (then kept behind `?fake=1`). Use ART's placeholders until A1+ land.
2. **U2 Title, settings, saves** (disclaimer, privacy, photo credits, Faces toggle, motion, export/import).
3. **U3 Session zero and creation** (quick start cards with faces; the full steps; **the avatar builder**; the campaign-poster review).
4. **U4 Desk** (diary, bars, state block, briefing with faces, hooks as index cards, big call, hours allocator, GM ink bottle, the Wire, End/Hold/FF with stamps).
5. **U5 Composer** (brief, rubric, pre-read, LA, submit/hold, the streamed wait card, the result card with the stamp, gauges, reactions and the picked-up headline).
6. **U6 Conversations** (list dressed by channel with faces, the thread with live typing and expressions, menus, promises, meters, new thread, scrums).
7. **U7 In-tray, Riding office, Rolodex, Career (with the milestone shelf and scrapbook), the Pulse & Map.**
8. **U8 House** (the QP exchange with the heckle meter, S.O. 43, maiden speech, committee, votes), **the chamber**, **Caucus room**, **Papers** (the swipeable feed: front pages, TV, radio, cartoon, gossip, Hansard).
9. **U9 Wrap (the reveal and count-up), fast-forward, vote night (the division), chapter end, milestone toasts.**
10. **U10 Tests** (§13.4) and screenshots at both widths; accessibility basics (labels, focus order, contrast, reduced motion).

### Sync points
- **S1 (early):** ENGINE E1 and ART A1 committed → CLIENT switches from the fake API to `engine/api.js` and renders with `art/index.js`; CONTENT runs its prompt-render tests against ENGINE's GM fixtures (until then, against the GM-CONTRACT examples copied into `tests/content/fixtures/`).
- **S2:** CONTENT C1–C2 committed → ART reconciles portrait and look ids with the data (`tests/art` checks every real id in the data that has a photo); CONTENT C1–C4 → ENGINE switches tests and sims to the real data and tunes balance.
- **S3 (integration stage):** run all four suites, the 500-run gates, the Playwright flows and the gallery; fix cross-package issues; re-copy SOURCE data; owner checkpoint ◆ (judge eval and safety eval runs need owner approval and the server).

### Definition of done for M1a (from DESIGN §16 plus the owner's latest request)
A PC backbencher can play from swearing-in to the 13 December 1979 vote and its chapter end, in desk mode with no server and with the server when it is merged; **every character on screen has a face** (caricature always; licensed photo in Photos mode where one exists, credited); party emblems, the province map, the chamber with its division animation, and the weekly news feed (front pages, TV, radio, cartoon, gossip, Hansard, ticker, poll) all work; milestones, stamps and the reveal give every action a visible reaction; `node --test tests/engine tests/content tests/art` passes; the persona gates hold at 500 runs; the Playwright flows pass at 390 px and desktop with no console errors, no horizontal scroll and no external requests beyond Google Fonts; every historical claim in data has a confidence tag and no `?` claim is stated as history; the disclaimer, watermarks, fictional mastheads and photo credits are in place.

---

## Party membership (owner, 7 Dec; added after revision 3)

`state.membership` (made on first use by `membership.mem`, so old saves load) says where the player stands with parties: `member`, `suspended` (outside the caucus, card kept, a stated way back) or `independent`. An independent and a suspended member sit under party id `OTH`, so the seat count, the chamber and the divisions follow at once; `parties.sitsOutside(state)` is the leaf reader for modules that only need the answer. Four modules, one door:

- `engine/membership.js`: the record and its dated history, `leaveParty` / `becomeIndependent` / `joinParty` (the one machinery for every move), `refreshArithmetic` (recount; the government's minority flag and a confidence test follow), an independent's personal vote at home (`indepVote`, read by `seats.projectRiding`), `readStatement`, the side quests.
- `engine/discipline.js`: the whip's file (`noteOffence`, `noteVote`), the lines (`LINES`: private warning, formal warning, hearing; never more than one step a week), the hearing as a scene (`hearingScene` / `hearingAct`), `suspend` and the way back, NPC discipline, cases a leader brings and decides.
- `engine/defection.js`: applications (`applyToParty`, `assess`, `pressCase`, the decision held for the player, `takeOffer`), invitations, free votes courted when the count is close, NPC moves by the same process (`npcMoves`), applicants who wait on a leader.
- `engine/aftermath.js`: the first days after a move (the lobby, the riding meeting, a first caucus).
- `engine/party.js`: `partyView` (the Party page; `null` for the Gallery), `partyAct` (every action), `tickParty` (weekly, from `continuity.tickContinuity`), `partyStops` (added to `events.stopConditions`: a hearing, an answer from a party, an invitation, a case or applicant waiting on a leader are never settled in the player's absence), `partyLines` (the GM's context, through `live.liveStatus`; a line marked `(private plan, not public)` is not public knowledge).

Client: `ui/screens/party.js` (`#party`, `#party/leave`, `#party/hearing`, `#party/apply`; `partyPanel()` on Career and My Office), `ui/forum/corner.js` (the independents' corner; the notice on a suspended member's locked party rooms). Nobody is moved to another party directly any more: `continuity.crossFloor(to)` only sits a member as an independent.
