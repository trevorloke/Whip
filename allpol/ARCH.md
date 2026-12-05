# AllPol: build architecture for M0 + M1a

Stage 1 (architect) output. It turns DESIGN.md (revision 4) into a module map, data schemas, a state shape, the weekly pipeline, the screen list, the test and simulation plans, and three work packages (ENGINE, CONTENT, CLIENT) that separate builders can run in parallel without touching each other's files. Where DESIGN leaves a question open, §14 picks a default; builders follow the default and do not reopen it.

**Scope.** M0 (engine with no AI, data, tests, headless sims) plus M1a (the first playable slice: a PC backbencher from 4 June 1979 to the 13 December 1979 vote and its epilogue). Everything else in DESIGN is out of scope except where the **data model** must already carry it (§14.5 "the data model supports every track from v1").

**Companion files.** `GM-CONTRACT.md` (client ⇄ server ⇄ model shapes) and `engine/gm-schemas.js` (the structured-output schemas and limits) were written in this stage and are binding.

---

## 0. Ground rules for every builder

1. **Static ES modules, no build, no runtime dependencies.** The game is served as plain files at `/allpol/` (Cloudflare Pages, repo root served). `import` paths are relative and end in `.js`. No bundler, no npm packages at runtime. Node (v22) is used only for tests, sims and dev-time build scripts in `tools/`.
2. **Determinism.** All randomness goes through `engine/rng.js` (§3). `Math.random`, `Date.now()` and `new Date()` (without arguments) are forbidden in `engine/` (a test greps for them). Game time comes from the state.
3. **Code owns every number** (DESIGN pillar 1). The GM returns scores, choices from menus and words. `engine/validate.js` checks every result.
4. **Engine purity.** `engine/*` never touches the DOM, `window`, `fetch` (except `gm.js` and `data.js`, which take injectable `fetchImpl`), `localStorage` or IndexedDB (except `save.js`, behind an adapter). Every engine module runs unchanged in Node, the browser and a Worker.
5. **Realism** (owner answer 14). Real 1979 people, dates, seats and procedure come from `data/` with a confidence tag. Nothing marked `[?]`/`lo`/`unverified` is ever *stated as history* in UI text or prompts; it is phrased vaguely or replaced by a fictional stand-in. The real-people rules (DESIGN §12.4) are absolute.
6. **Never edit `/home/user/whip`** (its working tree, `main`, or `allpol-api`). Work only in this worktree on branch `allpol-game`. Source data produced by other processes lives in `/home/user/whip/allpol/data` (and `design/` if it appears): read it there, **re-copy the latest version into this worktree at the end of every stage**, never edit those files here (they are SOURCE files, §4.1).
7. **Stay in your directories** (§2). If you need something from another package that does not exist yet, code against the interface in this file and stub it inside your own directory; report the gap in your handback.
8. Commit at the end of your stage on `allpol-game` with a clear message, a blank line, then the two attribution lines from the task.

---

## 1. Shape

```
browser ──────────────────────────────────────────────────────────────────────────
  index.html ─► ui/app.js (router, screens, components; vanilla DOM)
                   │  only imports engine/api.js (+ engine/gm-schemas.js for nothing else)
                   ▼
  engine/api.js  (facade: Game object, view models)
     ├─ state, rng, time, data, rules/*, effects, creation, activities, writing,
     │  riding, npc, conversations, deck, menaces, careers, world, economy, press,
     │  events, house, seats, turn, views, save, lint
     ├─ gmreq.js   builds GM payloads (L1/L2/L3) from state
     ├─ gm.js      RemoteGM (fetch + SSE) | MockGM (desk mode, tests, sims)
     └─ validate.js + gm-schemas.js   (shared with the server)
                   │  POST /allpol/api/v1/gm/{judge|npc|week|compact}   {kind, payload}
                   ▼
server (branch allpol-api; Pages Functions) — imports gm-prompts/*, engine/validate.js, engine/gm-schemas.js
                   ▼
Claude API (claude-opus-5-5)
```

---

## 2. Directory map and ownership

All paths are under `allpol/` in the worktree. **Ownership is exclusive**: only the owning package creates or edits files there.

| Path | Owner | Contents |
|---|---|---|
| `DESIGN.md`, `SETUP.md`, `design/**` | — (read-only here) | SOURCE copies from `/home/user/whip/allpol/`; re-copied at the end of each stage, never edited |
| `ARCH.md`, `GM-CONTRACT.md` | Architect (Stage 1); later edits by INTEGRATION only, except GM-CONTRACT.md which ENGINE may amend (§15) | This file; the GM contract |
| `package.json` | Architect, then ENGINE | `"type":"module"`, test scripts. No dependencies, ever |
| `engine/**` | **ENGINE** | All game logic (§3), including `engine/rules/**` (numeric rule tables from DESIGN) |
| `sim/**` | **ENGINE** | Headless persona sims (§13) |
| `tests/engine/**`, `tests/fixtures/**` | **ENGINE** | `node --test` engine tests; minimal fixture data; GM fixtures |
| `data/**` | **CONTENT** (except SOURCE files, §4.1) | World data and text (§4) |
| `gm-prompts/**` | **CONTENT** | GM system prompt (bible) and per-kind instructions as ES modules |
| `tools/**` | **CONTENT** | Dev-time Node build scripts that generate `data/*.json` from SOURCE files and research caches |
| `evals/**` | **CONTENT** | Judge starter corpus (40) and real-person safety set (50) |
| `tests/content/**` | **CONTENT** | Data integrity, cross-reference, prompt render and token-budget tests |
| `index.html`, `ui/**`, `assets/**` | **CLIENT** | App shell, screens, components, styles, UI strings |
| `tests/ui/**` | **CLIENT** | Playwright tests, `serve.mjs` static server, screenshots (`shots/` is gitignored) |
| repo root (`/index.html` hub, `/README.md`) | INTEGRATION only | The hub card links to `allpol/` only when the slice ships |

Shared read-only dependencies across packages (allowed imports):
- CLIENT imports only `engine/api.js` (and through it whatever it needs). It reads no `data/` file directly.
- CONTENT's `gm-prompts/` imports `engine/gm-schemas.js` (for the schemas) and nothing else from `engine/`.
- ENGINE reads `data/*.json` at run time through `engine/data.js`; its tests use `tests/fixtures/data/*` until CONTENT's files land, then switch to the real files (a test runs both).
- **Nothing in `engine/` or `ui/` imports `gm-prompts/`** (test-enforced; GM-CONTRACT §2).

---

## 3. Engine module map (`engine/`)

DESIGN §16 M0 names `state, rng, time, effects, validate, house, seats, npc, events, careers`. The rest are needed for M1a. Each module exports pure functions `f(state, data, ...args)` that **mutate the working state passed in** and return a small result; `turn.js` clones the state (`structuredClone`) at each commit boundary so a failed resolve never corrupts the live game. `data` is the immutable world loaded once by `data.js`.

| Module | Responsibility | Key exports (indicative; ENGINE finalizes names in JSDoc) |
|---|---|---|
| `rng.js` | Seeded randomness, **order-independent**: every roll derives its own stream from `(seed, week, ...keys)` so modules can be built and reordered without changing each other's results | `hashSeed(...parts) → uint32`, `rngFor(state, ...keys) → {next(), int(a,b), pick(arr), chance(p), normal(mu, sd), shuffle(arr)}` (mulberry32 over an FNV-1a hash) |
| `time.js` | Calendar and eras. Week n starts on **1979-06-04 + 7(n−1)** (Monday). Dates are ISO strings; arithmetic on UTC days only | `weekStart(n)`, `weekOf(isoDate)`, `weekLabel(n)`, `weeksInHouse(state)` = floor((weekStart − 1979-05-22)/7), `era(n)`, `isSitting(state, n)` (from `data/calendar-1979.json`), `quarterOf(n)`, `isFirstWeekOfMonth(n)`, `supplyDeadline(n)` |
| `data.js` | Loads the world: `fetch` in the browser (relative to `import.meta.url`), `fs` in Node. Derives indexes (ridings by id/province, NPCs by id/party/riding, anchors by week). Validates schemas lightly and reports missing files instead of crashing | `loadWorld({base, fetchImpl}) → World`, `World = {version, ridings, ridingIndex, npcs, anchors, templates, arcs, cards, …}` |
| `rules/*.js` | **All numeric rule tables from DESIGN**, as frozen constants: `activities.js` (§5 tables, §2.3 fixed blocks), `writing.js` (kinds, word bands, rubric weights §13.3, result bands §13.4), `creation.js` (§3: BP costs, attributes, languages, backgrounds, traits, baggage, skills, ambitions, ages, prior service, riding prices), `npcTraits.js` (§11.3), `thresholds.js` (§4.4, §4.5 bars, §10A.2, §6.2 gates), `balance.js` (every tunable: caps, dampeners, attendance, deck odds) | Plain objects keyed by stable ids (§4.3 id lists) |
| `state.js` | The state shape (§5): `newState(world, choices, seed)`, `migrate(save)` chain, invariants check used by tests | `newState`, `migrate`, `checkInvariants(state) → errors[]`, `SAVE_VERSION` |
| `creation.js` | Session zero and character creation: BP ledger, caps (§3.8 baggage ≤ 15 BP, ≤ 1 grave; §3.11 bio cap), archetypes, riding price and modifiers, locked ridings, displacement of the real 1979 MP, generation of the player's own people | `catalog(world)`, `bpPreview(world, choices) → {spent, budget, lines[], errors[], preview}`, `applyArchetype(world, archetypeId)`, `ridingsForPicker(world, party)`, `finalize(world, choices, seed) → state` |
| `effects.js` | The one way meters move. Applies a delta with reasons, the stat curve `(1 − stat/100)^0.7` on positive deltas, weekly caps (writing Profile +3 national / +6 riding; regard +6 per NPC per week, −12 per piece), bio cap ±15%, repeat dampeners; writes **ledger entries** that name every dampener that fired | `applyDelta(state, {path, amount, reason, source, kind})`, `ledgerFor(state, week)`, `DAMPENERS` |
| `activities.js` | Hours: budget (§2.3), fixed blocks by week type, presets (Riding / Ottawa / Campaign week), Standing Plan, validation of a plan, expected-effect ranges, resolution of hours-only activities, diminishing returns window | `hoursBudget(state)`, `fixedBlocks(state)`, `validatePlan(state, plan)`, `expected(state, plan)`, `resolveActivities(state, world)` |
| `writing.js` | Documents: briefs, the aide's pre-read (code-only: length band, missing local hook, period-wrong words via `lint.js`), aide drafts (fixed 0.5×, LA hours), Q and Score (§13.4), result bands, reach and pickup (§13.4), Triumph tracking for the two-Triumph rule (§4.6) | `briefFor(state, docKind, target)`, `preRead(state, doc)`, `scoreJudgement(state, doc, judgeResult) → {Q, score, band, mult}`, `applyDocument(state, world, doc)` |
| `riding.js` | Casework queue (+4–8/week; ageing penalty), association health and membership, donors and money pots (§4.1), local notables, the doorstep read inputs | `tickRiding(state, world)`, `doorstepFacts(state)` |
| `npc.js` | NPC records: static card from data + dynamic state; regard (base + decayed memories, §4.5), trust, favours ledger, memories, perceptions, impressions, tiers and promotion, the utility action chooser (§11.5) with pacing caps, cast storylines, rivals' quarterly drift, generation of fictional NPCs and stand-ins (name pools) | `initNpcs(state, world)`, `regard(state, npcId)`, `label(state, npcId) → {label, range}`, `addMemory(...)`, `chooseActions(state, world) → moves[]`, `resolveMoves(...)`, `generateNpc(state, world, slot)` |
| `conversations.js` | Threads and channels (§11A): open (reachability roll), allowance (24/week; note free; group 1.5), hours per channel, exchange bookkeeping, code-built menus (intents, deals, asks), deal acceptance roll, promises ledger and the Unreliable tag, leak rolls and "seen together", NPC openers, lapse of ignored openers, close-and-summarize | `openThread(state, world, {npcId, channel, topic})`, `buildMenus(state, world, threadId)`, `applyReply(state, world, threadId, npcReply)`, `openers(state, world)`, `leakRolls(state)`, `closeIdle(state)` |
| `deck.js` | Opportunity deck (§2.5): draw 3, hold 5, expire after 4 weeks, weights by role/riding/ambitions/Prominence. **No temptations in M1a** (odds code present, card pool empty) | `drawCards(state, world)`, `playCard(state, world, cardId, choice)` |
| `menaces.js` | Rumour, Evidence, Nerve, Stigma and baggage (§3.8, §10A.2 thresholds only): Exposure growth, stacking, storylets before surfacing, surfacing as event D32, judged response scaling ×0.5–1.5, pre-emptive disclosure, protected start (6 weeks) | `tickMenaces(state, world)`, `thresholdEffects(state)`, `surface(state, itemId)` |
| `careers.js` | The track interface (federal implemented; provincial, municipal, media stubs with schemas), posts and tiers (§6.1), hard gates (§6.2), Merit and slates (§6.3) for tier-0.5 rounds, confidence bars and their 30/15 thresholds (§4.5), quarterly patron objectives, the "next door" panel, debriefs | `TRACKS`, `bars(state)`, `objectives(state, world)`, `gates(state, postId)`, `nextDoor(state)`, `selectionRound(state, world, postKind)` |
| `world.js` | The weekly world tick: Gallup drift with named drivers and decay, the published monthly poll with its **inputs footnote** (§9.3), party discontent D (§11.6), honeymoon, the divergence index (§12.3) | `tickWorld(state, world)`, `publishPoll(state)`, `discontent(state, party)` |
| `economy.js` | Indicators (CPI, unemployment, bank/prime rate, oil, CAD) from `data/economy-1979.json`. **M1a:** the do-nothing path interpolated monthly plus anchor shocks (the Crosbie budget's measures if it passes). **Seam for owner answer 16:** the quarterly model of `design/BUDGET-ECONOMY.md` §2 is ported from `design/calibration/econ-sim.mjs` behind `stepQuarter(state, world, policy)` (pure, seeded through `rng.js`); its hands-off run must match the prototype's output to 0.05 points per series. Budget play arrives in M2 | `tickEconomy(state, world)`, `stepQuarter(state, world, policy)` |
| `press.js` | Gallery Gossip selection (code picks items and the truth flag: about 2 true in 3), Commentariat voice selection, front-page assembly from headlines and events, Hansard records, outlets, the weekly doorstep read assembly | `pickGossip(state, world)`, `commentaryVoices(state, world)`, `assembleFrontPage(state, worldTurn)`, `hansardEntry(...)` |
| `events.js` | Anchors (hard and soft, preconditions, p_hist × (1 − δ), mutation via branch cards), pool candidates (3–6 weighted), arcs (§10.1 schema, phase success formula, concurrency ≤ 3, pitch-a-project), set pieces (prologue weeks, Prince Albert by-election, the December vote), fast-forward stop conditions | `anchorsDue(state, world)`, `fireAnchor(...)`, `candidates(state, world)`, `applyEvent(...)`, `openArc(...)`, `tickArcs(...)`, `stopConditions(state)` |
| `house.js` | The House: sitting calendar use, QP slot allocation (maiden question guaranteed in the first sitting month; government backbench 1 per 8–12 weeks), S.O. 43 (always refused), maiden speech, committee membership (striking committee, week 20), **divisions**: attendance × whip compliance per MP, pairs, the SoCred `Deal` object, missed-vote risk 6% × House-duty shortfall | `qpRoster(state)`, `division(state, world, motion, {attendance}) → {yeas, nays, abstain, absent, byParty, byMp}`, `dealScore(state)`, `confidenceVote(state, world, motionId)` |
| `seats.js` | The seat model (§9.3) on all 282 ridings, by-elections (swing × 1.5 against the government), the 1980 replay harness | `baseShares(world)`, `projectRiding(state, world, ridingId, swings, opts)`, `projectAll(...)`, `byElection(...)` |
| `turn.js` | The weekly pipeline (§6): `beginWeek`, `commitWeek` → resolve (code order) → GM world turn → wrap; fast-forward batches; NMR hold; the slice ending | `beginWeek(state, world)`, `resolveWeek(state, world, gm, opts)`, `fastForward(state, world, gm, opts)` |
| `views.js` | Pure selectors that turn state into the view models the CLIENT renders (§8). The **only** state reader the UI uses | `deskView`, `composerView`, `threadsView`, `threadView`, `intrayView`, `houseView`, `caucusView`, `ridingView`, `rolodexView`, `npcCardView`, `pulseView`, `careerView`, `papersView`, `gossipView`, `hansardView`, `wrapView`, `ffView`, `endingView`, `creationCatalog`, `bpPreview` |
| `gmreq.js` | Builds GM payloads from state (GM-CONTRACT §4–5): L1 record, L2 recent, L3 per kind, NPC short/full cards, fact lines, menus, candidates; tag-stripping of player text | `buildPayload(state, world, kind, args)` |
| `gm.js` | The adapter: `RemoteGM` (fetch + SSE, desk fallback) and `MockGM` (deterministic desk heuristics, canned lines, templates; `judgePolicy` for sims); hold queue | `createGM(opts)` (GM-CONTRACT §6) |
| `validate.js` | Hand-written validators for every GM kind (GM-CONTRACT §7), shared with the server | `validate(kind, raw, payload)` |
| `gm-schemas.js` | Output JSON Schemas, enums, limits, kind settings (written in Stage 1) | see file |
| `lint.js` | Tag/role-token stripping; anachronism lint keyed by game date (`data/lexicon.json`); real-person-near-misconduct lint (names from NPC data where `real:true`, terms from the lexicon); imperative/meta lint for canon | `stripTags`, `anachronisms(text, isoDate)`, `realPersonHits(text, world)`, `metaLint(text)` |
| `save.js` | Snapshot + append-only log, `migrate()` chain, gzip via `CompressionStream` when present, IndexedDB adapter (browser) / memory adapter (Node), export and import of one compressed file, autosave slots, pruning of `aiResults` to effects + hashes | `createStore({adapter})`, `serialize(state)`, `deserialize(bytes)`, `exportBlob`, `importBlob` |
| `api.js` | **The facade the CLIENT uses** (§8): one `Game` object wrapping state, world, gm, store and an event emitter | `loadWorld`, `newGame`, `loadGame`, `Game` |

---

## 4. Data files and schemas (`data/`)

### 4.1 SOURCE files (produced elsewhere; copied in, never edited here)

| File | From | Notes |
|---|---|---|
| `ridings-1979.json` | `/home/user/whip/allpol/data/` (rebuilt 2026-12-05 from Wikipedia; see `ridings-1979.SOURCES.md`) | 282 records: `name, province, provinceCode, region, setting, language, margin, margin1979Pct, winner1979, winner1979Name, secondPlace1979, candidates1979[], votes1979, shares1979 {PC,LIB,NDP,SC,OTH}, electors1979, turnout1979Pct, totalValidVotes1979, result1980 {winner, winnerName, shares, votes, marginPct, heldOrGained}, confidence{}, sources{}`. **Real 1979 and 1980 vote shares are present**, which settles §9.3's base shares (no estimate needed) and the 1980 replay test |
| `ridings-1979.SOURCES.md` | same | Provenance and gaps |
| `machinery-1979.json` | same | The Clark ministry on 4 June 1979: `portfolios[]` (minister, seat, department, units, budgets [est]), `cabinetStructure` (inner cabinet, committees, PEMS envelopes), `legalMechanisms`, `reorganizationHistory`. M1a uses it for the ministry roster, regional ministers, "lobby a minister" targets and the QP minister for a file. Machinery editing (owner answer 15) is a PM feature (M7) |
| `economy-1979.json` | same (new) | Macro baseline, provinces, fiscal, the Crosbie budget measures, energy, monetary, model parameters [est] (owner answer 16). The quarterly WORLD input series live in `design/calibration/econ-sim.mjs`; CONTENT extracts them to `data/econ-world-inputs.json` (C3) so the engine never imports from `design/` |
| `design/MACHINERY.md` | `/home/user/whip/allpol/design/` (owner answer 15 companion) | Machinery of government design. Its §12.3 puts **M0**: schema split into Posts/Departments/Units with derived W and H (headless), and **M1a**: read-only Portfolio card and unit risk feeding event candidates. M1a here takes only the read-only parts (§14 D20); `engine/machinery.js`, `levers.js`, `npc_pm.js` are reserved names for M2+ |
| `design/BUDGET-ECONOMY.md`, `design/calibration/econ-sim.mjs`, `design/calibration/counterfactuals.mjs` | same (owner answer 16 companion) | The quarterly macro model and fiscal block. `econ-sim.mjs` is the reference prototype; ENGINE ports it into `engine/economy.js` (the companion calls the port `engine/econ.js`; **use `economy.js`**). Its M0 tolerance gates are reported by a sim (`sim/econ.js`), not gated, in this stage |

### 4.2 CONTENT-built and CONTENT-authored files

Every record that states history carries `conf` (`firm` \| `fairly_sure` \| `?` \| `est`, matching `machinery-1979.json`) and, where the fact came from a cached source, `src`. Research caches the builders may read (never ship): `/tmp/claude-0/-home-user/0ef9c887-c1c9-5f5d-9b90-38da68fdd499/scratchpad/allpol/` (research-*.md, design-npcs-narrative.md, MECHANICS-CATALOGUE.md, owner-answers-2.md, and `src/` with `mps31.json` (284 MPs of the 31st Parliament with first-elected year), `people.json` (260 Wikipedia articles), `Clark_ministry.txt`, budget and economy pages).

| File | Built from / by | Schema (all ids are stable strings) |
|---|---|---|
| `ridings.json` | `tools/build-ridings.mjs` from `ridings-1979.json` + `machinery-1979.json` + `npcs-core.json` | `[{id: "ON-071" (province code + 3-digit index in alphabetical order within the province; never renumbered), name, prov, region, setting, language, margin, marginPct, electors, baseShares: {PC,LIB,NDP,SC,OTH} (= shares1979 / 100, sum 1), winner1979, mpNpcId, locked: bool, heldBy: npcId|null, lockReason: "leader|minister|speaker|house_officer|anchor"|null, travelBand: 0|4|8|10|12|16, personalVote: {party, pts, conf:"est"}|null (Prince Albert: Diefenbaker), shares1980, winner1980, conf}]` |
| `npcs-mps.json` | `tools/build-mps.mjs` from `ridings-1979.json` (winner names) + `src/mps31.json` (first-elected year) | One minimal record per sitting MP (282): `{id: "mp_ON-071", name, real: true, verified: "wikipedia", party, ridingId, prov, firstElected, gender (from name lists + known women; `?` when unsure), tier: "B"}`. Core figures below override these by `ridingId` |
| `npcs-core.json` | Hand-authored from research-parliament.md, design-npcs-narrative.md §5.4, `people.json`, `Clark_ministry.txt`, `machinery-1979.json` | ~60–80 real figures (DESIGN §11.3 schema): `{id: "npc_clark", name, real: true, verified, anchor: "fixed|soft|free", deathDate?, tier: "S|A", status, party, prov, ridingId|null, offstage: bool, roles: [{office, file?, since, conf}], bio: {born, hometown, career, languages: {en, fr}}, stats: {debate, organization, media, policy, fundraising, integrity, profile, health}, ideology: {econ, fed, quebec, energy, social, continental}, traits: [], ambition: {target, drive, horizonWeeks}, fear, loyalties: [], factions: [], voice: {register, tics: [], sample}, guardrails: "Play as the 1979 public figure; never invent private misconduct, health or family events.", realQuotes: [{text, src, conf}], conf: {}}`. Must include: the PC Tier S cast (Clark, Crosbie, Baker, MacDonald F., Stevens, Nielsen, Mazankowski, Hnatyshyn, Mulroney offstage, the regional ministers), the rest of the ministry as Tier A, Roy + the other five SoCred MPs, Trudeau, MacEachen, Chrétien, Lalonde, Broadbent, Knowles, Rae, Jerome (Speaker), Schreyer (GG), Diefenbaker (deathDate 1979-08-16), Wagner (senator, deathDate 1979-07-11), Stanfield, Turner (offstage), the ten premiers (Tier B with cards), Hovdebo (Prince Albert). **Chief Government Whip only if verified** (§14 D2) |
| `npcs-fictional.json` | Authored | The 12 Press Gallery reporters (§11.2 names and outlets), the fictional **Ontario/regional deputy whip** per region (the player's day-to-day whip contact), the PMO "confidant" slot, fictional lobbyists, the riding-people templates (association president, treasurer/agent, executive, LA, secretary, constituency staff, notables, local rival, local editor, phone-in host) as generator templates with `{role, archetype, traitsPool, voiceRegister, storylineIds}`. Fictional people may hold secrets (§11.4) |
| `names.json` | Authored | Name pools by region × language × gender × birth decade (first, last), for generated people |
| `archetypes.json` | Authored | 12 quick-start archetypes (schema), **3 enabled for M1a** (PC: Peterborough schoolteacher; Calgary oilpatch lawyer; Nova Scotia fisheries Tory) as full creation `choices` objects (§8 `Choices`), each on an **unlocked** PC-won riding |
| `calendar-1979.json` | Authored from research-procedure.md §1–2 | `{sittings: [{from: "1979-10-09", to: "1979-12-14", session: 1}], recessWeeks, holidays: [{date, name}] (Dominion Day 1 Jul; Thanksgiving 8 Oct 1979; Remembrance Day), supplyPeriodEnds: ["12-10","03-26","06-30"], caucusDay: "Wed", provincialElections: [{prov:"NL", date:"1979-06-18", conf:"firm"}, …schema for the rest], conf}` |
| `anchors-1979.json` | Authored from DESIGN §12.2 + research-events.md §1.1 | June 1979 → Feb 1980: `[{id: "H-1979-07-11-wagner", date, week, kind: "hard|soft|setpiece|provincial", title, preconditions: [], p_hist, domain, weight, realOutcome, levers: [], effects: {gallup: [{party, amount, decayWeeks, label}], meters: [], flags: []}, fastForwardStop: bool, branchCard?: id, factIds: [], conf}]`. Includes: swearing-in (wk 1), NL election (wk 3), Wagner (wk 6, toggle), Dominion Day, Diefenbaker (wk 11, toggle) and the Prince Albert vacancy, the by-election call and polling day 19 Nov (wk 25), the Throne Speech 9 Oct (wk 19), Jerusalem embassy dropped 29 Oct (wk 22), Mississauga derailment 10 Nov (wk 23, regional), Trudeau's resignation 21 Nov (wk 25, soft, p≈0.85), the Crosbie budget 11 Dec and the subamendment vote 13 Dec (wk 28), dissolution 14 Dec, Trudeau's return 18 Dec (if dissolved), Afghanistan (late Dec), the Canadian Caper 28 Jan 1980, the 18 Feb 1980 election (computed) |
| `branch-cards.json` | Authored from design-npcs-narrative.md §4.2 | `[{id: "B1-clark-survives", trigger, options: [{id, weightBy, summary, effects}], gmNotes}]`; card 1 is required for the M1a epilogue |
| `event-templates.json` | Authored from research-events.md Part 2 | All 55 templates as schema (id, family A–F, title, eligibility, params with allowed values, effects ranges, text seeds); **M1a pool enabled**: a backbench-scale subset (B14, B15, B20, C24–C26, C29 as the real Mississauga anchor, D33, D36, D37, E39, E46, E55) |
| `arcs.json` | Authored (§10.1 schema) | Pitch-a-project templates a PC backbencher can start (A2 Canada Games, A5 agency office, A7 wharf/federal building/airport, A12 highway or bridge), the prologue boat-people sponsorship drive (wk 2), the Prince Albert by-election set piece (wk 22–25) |
| `cards.json` | Authored | Opportunity cards (§2.5): constituency cases, committee openings, a reporter's tip, an invitation abroad, NPC asks; `{id, kind, weight, eligibility, urgent, expiresAfter, text, choices: [{id, label, hours, effects, opens?}]}`. Temptation kind exists in the schema, **zero temptation cards in M1a** |
| `storylets.json` | Authored | For the 8 M1a baggage items (§14 D9): 1–2 private storylets each (`{id, baggageId, trigger, text, choices: [{id, label, exposure, money?, regard?, opens?}]}`) and the D32 surfacing frames; plus cast storylines (3–5 steps) for fictional Tier S people |
| `outlets.json` | Authored | Fictional mastheads (§11.2, §12.7: never a real paper rendered as a page), per-riding local weekly and phone-in name patterns, Commentariat voices `{voice_id, outlet, stance, kind, register}`, the **fictional pollster's name** for rendered poll boxes |
| `templates-text.json` | Authored | Desk-mode and fallback text: ledger reason phrases, doorstep reads, pink-slip and letter templates, Hansard boilerplate (EN/FR), front-page fallbacks, gossip fallbacks, world-desk fallbacks, thread-summary templates, the opening disclaimer and privacy notice text |
| `canned-lines.json` | Authored | ≥150 NPC lines for M1a desk mode (600 by M1b) tagged `{archetype, mood, intent, channel, lang}` with `{player}`/`{topic}` slots |
| `factpack-1979.json` | Authored from research + SOURCE files | `[{id: "F001", text, conf, src, topics: []}]`; only `firm` items are stated as fact in the bible; `?` items are phrased vaguely |
| `lexicon.json` | Authored | `{anachronisms: [{term, from?: iso, until?: iso, suggest}], periodWords: [], misconductTerms: [], partyLines: {PC: {topic: "≤60 words"}}}` |
| `issues-1979.json` | Authored | Live issues with topic keys (embassy, boat_people, petro_can, mortgage_deductibility, oil_pricing, referendum, …), party lines per party, weights by region |
| `provinces.json`, `cities.json` | Authored | Schema and start state only (premiers, next election dates, temperature) — M3/M6 consume them |

### 4.3 Stable id lists (ENGINE `rules/` and CONTENT data must agree)

- **Parties:** `PC`, `LIB`, `NDP`, `SC`, `OTH`. **Provinces:** `NL PE NS NB QC ON MB SK AB BC YT NT`. **Regions:** `Atlantic`, `Quebec`, `Ontario`, `Prairies`, `BC`, `North` (as in `ridings-1979.json`).
- **Meters:** `local caucus whip leader.loyalty leader.competence leader.liability press profile fav partyBase intl stress health family`; **menaces:** `rumour evidence nerve`.
- **Writing kinds (M1a):** `press_release`, `caucus_speech`, `caucus_submission`, `so43`, `maiden_speech`, `qp_question`, `qp_supplementary`, `pitch_letter`, `statement` (baggage/scandal response), `town_hall` (opening remarks). Rubric columns: `press|speech|qp|memo`.
- **Activities (M1a):** riding — `casework clinic events_circuit town_hall riding_exec membership_drive fundraising_calls door_knock take_credit`; Ottawa — `house_duty_extra whip_duty so43 qp petition written_question committee_work caucus_speech caucus_committee lobby_minister social_circuit`; press — `press_release scrum cultivate_journalist`; party/self — `file_study language_lessons arc_work byelection_help rest family_time`.
- **Channels (M1a):** `phone note meeting dinner letter` (private); `caucus` (party); `scrum town_hall house` (public).
- **Baggage (M1a, 8):** `impaired_driving bankruptcy padded_cv radical_record nepotism failed_business expense_padding lightweight`.
- **Posts (M1a):** tier 0.5 `caucus_committee_secretary special_committee_seat deputy_regional_chair bill_lead`; tier 1 (gated, rare) `prized_committee regional_chair parl_secretary`; committee member (not a tier) `committee_member`.
- **Patrons (bars):** `leader whip caucus association constituents donors`.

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
  },
  "circle": {"active": "pc_0", "members": ["pc_0"], "legacy": [], "hallOfFame": []},
  "player": {
    "id": "pc_0", "track": "federal", "startMode": "backbench", "name": "…", "gender": "f", "age": 41,
    "party": "PC", "ridingId": "ON-071", "displacedNpcId": "mp_ON-071",
    "lang": {"en": 3, "fr": 1}, "attrs": {"oratory": 4, "media": 3, "retail": 5, "organization": 3, "policy": 4, "backroom": 3, "stamina": 5},
    "background": ["teacher"], "traits": ["networker"], "skills": [], "ambitions": ["bring_home"],
    "priorService": "first", "family": "married_children", "gmNote": "…", "bio": "…",
    "liabilities": [{"id": "failed_business", "exposure": 22, "evidence": 0, "surfaced": false, "storyletsSeen": []}],
    "menaces": {"rumour": 0, "rumourFloor": 0, "evidence": 0, "nerve": 1, "stigma": []},
    "meters": {"local": 56, "caucus": 41, "whip": 24, "leader": {"loyalty": 50, "competence": 35, "liability": 10},
               "press": 30, "profile": 8, "fav": 0, "partyBase": 25, "intl": 0, "stress": 38, "health": 85, "family": 60},
    "groups": {"labour": 0, "business": 1},
    "provincialStanding": {"ON": 20},
    "money": {"personal": 21400, "riding": 8300, "warChest": 0, "company": null, "donors": {"count": 140, "avgGift": 40}},
    "association": {"health": 55, "members": 900, "presidentNpcId": "npc_f_…"},
    "staff": {"la": "npc_f_…", "secretary": "npc_f_…", "constituency": ["npc_f_…"]},
    "caseQueue": [{"id": "case_…", "week": 18, "kind": "immigration", "story": false}],
    "fileMastery": {"transport": 10},
    "accomplishments": [], "triumphs": [{"week": 21, "file": "energy", "docId": "…"}],
    "posts": [{"post": "committee_member", "detail": "Transport and Communications", "since": 20}],
    "objectives": [{"patron": "whip", "quarter": "1979Q4", "items": [{"id": "obj_…", "text": "…", "test": "casework_lt_10", "done": false}], "status": "open"}],
    "tags": [], "promises": [{"id": "p1", "to": "npc_maz", "byPlayer": true, "text": "…", "dueWeek": 24, "status": "open"}],
    "hours": {"budget": 61, "plan": [{"activityId": "casework", "hours": 6}], "standing": [], "watch": ["my_riding"], "lastPreset": "ottawa"},
    "docs": {"doc_20_1": {"kind": "press_release", "week": 20, "status": "draft|submitted|judged|held|aide|applied", "text": "…", "lang": "en",
                          "brief": {}, "preRead": {}, "result": {"Q": 0.62, "score": 71, "band": "success"}, "aiHash": "…"}},
    "maiden": {"speech": false, "question": false},
    "repeatWindow": {"town_hall": [17, 19]},
    "weekCaps": {"week": 20, "profileNat": 0, "profileRiding": 0, "regard": {"npc_x": 4}},
    "nmr": {"missed": 0}, "protectedUntil": 6, "weeksInHouse": 21, "slate": [], "debriefs": []
  },
  "parties": {"PC": {"seats": 136, "cohesion": 64, "leaderSecurity": 70, "discontent": 18, "sleaze": 0,
                     "strength": {"QC": 12}, "factions": ["red_tory", "western_populist", "quebec_nationalist", "bay_street"]}},
  "polls": {"latest": {"week": 18, "national": {"PC": 33, "LIB": 43, "NDP": 18, "OTH": 6}, "regions": {}, "footnote": ["Tories −1.5: …"]},
            "history": [], "drivers": [{"id": "d_embassy", "party": "PC", "amount": -1.5, "decayPerWeek": 0.1, "label": "Jerusalem embassy"}],
            "doorstep": [{"week": 20, "text": "…"}]},
  "economy": {"month": "1979-10", "cpi": 9.2, "unemployment": 7.2, "bankRate": 13.0, "prime": 14.0, "oil": 24, "cad": 85.5},
  "npcs": {"npc_maz": {"status": "active", "tier": "S", "posts": [], "attendance": 0.98, "storyStep": 0, "lastActionWeek": 19,
                       "rel": {"regardMemo": null, "trust": 40, "owedToPlayer": 0, "owedByPlayer": 1, "memory": [], "perceptions": [], "impression": "", "lastContact": 20}}},
  "generated": {"npc_f_012": {"…full fictional NPC record (same schema as data)…"}},
  "ridings": {"ON-071": {"mp": "pc_0"}, "SK-008": {"mp": "mp_SK-008", "vacantSince": 11}},
  "house": {"session": 1, "sitting": true, "qpRoster": {"pc_0": [21]}, "committees": {"transport": ["pc_0"]},
            "orderPaper": [], "pendingVotes": [{"id": "V-1979-12-13", "kind": "confidence", "week": 28, "playerChoice": null}],
            "divisions": [], "deal": {"SC": {"terms": [], "score": 0, "partyStatusCountdown": 6, "publicity": 0}}},
  "provinces": {"NL": {"premier": "npc_peckford", "nextElection": "1979-06-18"}}, "cities": {}, "outlets": {},
  "arcs": {"arc_ON-071_A7": {"template": "A7", "phase": 0, "hoursSpent": 6, "quality": [0.62], "status": "open", "deadlineWeek": 40}},
  "anchors": {"H-1979-08-16-dief": {"status": "fired", "week": 11}},
  "events": {"fired": [{"id": "EV-B14#3", "week": 20}], "cooldowns": {}},
  "divergence": {"govt": 0, "leaders.PC": 0, "leaders.LIB": 0, "leaders.NDP": 0, "leaders.SC": 0, "quebec": 0, "energy": 0, "constitution": 0, "economy": 0},
  "threads": {"t_0042": {"id": "t_0042", "channel": "phone", "participants": ["pc_0", "npc_maz"], "privacy": "private", "openedBy": "pc_0",
                         "openedWeek": 20, "topic": "…", "status": "open|closed|lapsed", "exchanges": [{"week": 20, "who": "pc_0", "text": "…"}],
                         "summary": null, "leakRisk": 0.05, "pinned": false, "menusUsed": []}},
  "allowance": {"week": 20, "used": 7, "cap": 24},
  "inbox": {"slips": [{"id": "s_…", "from": "npc_f_whip_on", "week": 20, "text": "…", "options": ["R-call", "R-ignore"], "lapseWeek": 22, "urgent": true}],
            "letters": [], "invitations": []},
  "hand": [{"cardId": "card_…", "drawnWeek": 19, "urgent": false}], "deck": {"discards": []},
  "press": {"frontPages": {"20": {}}, "gossip": {"20": [{"id": "G-20-3", "about": "npc_x", "truth": true, "status": "rumour", "text": "…"}]},
            "commentary": {"20": []}, "hansard": [], "clips": []},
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
5. Inbox: openers chosen last week by code and worded by last week's world turn arrive; code adds templated slips (patron warnings below 30, favours falling due, promises due, objective reminders). At least one NPC-initiated thread a week (§11A.4).
6. House business: QP roster entry, maiden speech/question offers (first sitting month, weeks 19–22), S.O. 43, caucus agenda, pending votes with their deadlines.
7. Briefing: the code-rendered state block (`views.deskView`), the narrative written by last week's world turn, and 2–4 **hooks** built by code from open arcs, cards and NPC asks, plus the week's **big call**.
8. Quarterly objectives issued at quarter start (first week; for the prologue, week 1 covers to 30 Sept = week 17; Q4 1979 = weeks 18–31).

### 6.2 Open phase (player actions; each is a `Game` method, §8)
- **Plan** hours (validated live; expected-effect ranges shown).
- **Write**: open a composer from an activity or hook; aide's pre-read is free; "Give to my LA" makes an aide draft (0.5×, LA hours, no AI); "Submit" calls the judge **immediately** (§2.2 "judged as they are submitted") and shows the grade and result band; **numeric effects are applied at Resolve**, in code order. Desk mode offers "Aide's read (GM offline)" (0.5×) or "Hold for GM".
- **Talk**: open threads, send messages (`npc_turn` per exchange; reply streamed); code applies the intent's bookkeeping (deal acceptance roll, promises, favours) immediately so the player knows where they stand; regard changes queue for Resolve under the weekly cap. Past the allowance the other side's office takes a message until next week (M1a rule).
- **In-tray**: answer slips, play/hold/discard cards, start an arc (pitch-a-project), respond to storylets.
- **Commit**: set votes (`setVote`), confirm the plan. "End week" = commit.

### 6.3 Resolve (strict code order; DESIGN §2.2 step 6 and §11.5)
1. World tick: economy month step, Gallup drift (drivers decay; honeymoon), calendar flags.
2. Anchors due this week: fire (hard), roll p_hist × (1 − δ) (soft) or mutate via branch card; apply their code effects.
3. Discontent per party (§11.6).
4. NPC action choice for Tier S/A (utility, pacing caps: ≤ 1 plot step per party, ≤ 2 actions targeting the player, ≤ 6 gossip items).
5. Player hours-only activities (`activities.resolveActivities`), with repeat dampeners and the stat curve.
6. Player documents judged this week (`writing.applyDocument`): Q → Score → band → base effects × multiplier; reach/pickup rolls; Triumph tracking.
7. Conversations: queued regard/trust deltas (cap +6 per NPC per week), leak rolls and "seen together", lapse of ignored openers (regard −2, gatekeeper −5), idle threads closed and summarized (`compact` for ≥ 4 exchanges, template otherwise).
8. NPC actions resolved (including those targeting the player).
9. Menaces: Exposure growth, storylets, surfacing; Rumour/Evidence threshold effects (§10A.2); protected start.
10. House: divisions due this week (`house.confidenceVote` for the 13 December vote); QP and S.O. 43 outcomes already in step 6; committee assignments (week 20).
11. Vacancies, by-elections (Prince Albert: polling day week 25 via `seats.byElection`), selection rounds for tier-0.5 posts (weeks 19 and 24) with debriefs.
12. Careers: confidence bars and 30/15 thresholds, objective checks at quarter end, NMR counter, the "next door" panel.
13. Riding tick: casework ageing, association, donors; the doorstep facts.
14. Ledger finalized (every delta with reasons and dampeners).
15. Gossip picked by code (truth flags), Commentariat voices chosen, openers for next week chosen, pool event candidates (3–6) built, new-NPC slots opened (≤ 2).
16. **One `world_turn` call** (or MockGM): picks events from candidates, words headlines, gossip, inbox, commentary, doorstep, anchor narration, world desk, week summary, canon updates. Validate.
17. Apply the GM's picks: chosen pool events' code effects (into next week's opening ledger), canon updates, new NPC names, inbox bodies.
18. Wrap: `wraps[week]`, front page assembled, autosave, `phase = "wrap"`. The player reads the wrap and presses "Next week" → `beginWeek`.

### 6.4 Fast-forward (recesses)
`fastForward(state, world, gm, {maxWeeks: 4})`: for each week, `beginWeek` with the Standing Plan, resolve steps 1–15 with halved variance and **no AI call per week**; stop before any week with a Tier-1 stop (§2.4: anchor due, a by-election in your area called, scandal surfacing or a Rumour/Evidence threshold, arc deadline, the leader calls, an NPC within one connection dies, an urgent card, or a player watch condition). After the batch, **one** `world_turn` call with `weeks: [n…m]` writes a digest. M1a schedule: prologue weeks 1–3 played; the arc offer lands at the end of week 3; batches 4–5, (play 6 if historical deaths on), 7–10, (play 11), 12–15, 16–18; weeks 19–28 played; 29 is the chapter end.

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

```js
import { loadWorld, newGame, loadGame, listSaves, importSave } from './engine/api.js';

const world = await loadWorld();                       // fetches data/*.json
const cat   = creationCatalog(world);                  // from api.js: archetypes, parties, ridings, BP tables
const prev  = bpPreview(world, choices);               // {spent, budget, remaining, lines[], errors[], sheet}
const game  = await newGame(world, choices, { seed, gmMode: 'auto' });   // or loadGame(world, slotId|saveObj)

game.on('change', () => render());                     // also 'wire', 'gm', 'delta'
game.view('desk')           // → DeskView; also 'intray','threads','thread:<id>','composer:<docId>','house','caucus',
                            //   'riding','rolodex','npc:<id>','pulse','career','papers:<week>','gossip','hansard',
                            //   'wrap:<week>','ff','ending','settings'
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
game.endWeek({onProgress})                              // → Promise<WrapView>
game.holdWeek()                                         // NMR
game.nextWeek()                                         // after reading the wrap
game.fastForward({onProgress})                          // → Promise<{weeks, stopReason, wrap}>
game.save(slot?);  game.exportFile() → Blob;  game.setGmMode(m);  game.gmStatus();  game.settings(patch)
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

`DocResult = {docId, band, score, Q, scores: {dim: {score, evidence}}, flags, weakest, strongest, desk: bool, held: bool, preview: [{meter, delta}], hansard?}`; `ExchangeResult = {threadId, reply, mood, intent, deal: {menuId, accepted} | null, promise?, allowance: {used, cap}, closed: bool}`; `WrapView = {week, ledger: [{label, before, after, reasons, dampeners}], frontPage, commentary, doorstep, gossip, worldDesk, events, nextWeekTeaser, ending}`.

---

## 9. M1a screens and navigation (CLIENT)

**Look.** The Whip hub's chrome (`/index.html`): dark background `#12151c`, panels `#1b2029`, gold `#e3b54a`, Playfair Display headings, Inter body. This is the default "night sitting" theme. In-world documents render as **paper inserts** in the 1979-office style of DESIGN §15: pink slips and memos in Courier Prime, Hansard and newspapers in Old Standard TT, headlines in Oswald, on manila/newsprint tokens. A light "day sitting" theme swaps the chrome to manila. All colours are CSS tokens on `:root`. Fonts from Google Fonts only. Works at **390 px** (no horizontal scroll, 44 px touch targets) and desktop.

**Navigation.** Hash router (`#/desk`, …). Phone: a bottom tab bar — **Desk · In-tray · Talk · House · More** (More opens Riding, Rolodex, Pulse, Papers, Career, Settings). Desktop (≥ 900 px): a left sidebar with the same items and badges (unread slips, open threads, pending vote). Modal routes: composer, thread, wrap, vote night.

| Route | Screen | M1a content |
|---|---|---|
| `#/` | Title | Logo, **opening disclaimer** (§12.7: alternate-history fiction; takedown contact; privacy notice), Continue / New / Import save |
| `#/new/zero` | Session zero | Content dials, historical deaths toggle, own-death toggle, director style, UI language (EN only in M1a) |
| `#/new` … `#/new/8` | Creation | Quick start (3 PC archetypes, editable) or the full 8 steps: 1 start mode (Backbench; the other four shown as real options marked "arrives in M2/M3/M4/M6", disabled) and party (PC enabled; others "arrive in M1b"); 2 riding picker (searchable list by province, margin and price; locked seats show "held by …"); 3 identity, age, family, prior service, bio, GM note (≤ 60 words, code bio-check); 4 attributes and languages; 5 background and skills; 6 traits; 7 baggage (8 items, stacking warning); 8 ambitions and review. Running BP total and live sheet preview on every step |
| `#/desk` | The Desk | State block, five bars, briefing, hooks, big call, hours allocator (typewriter-ribbon bar, locked fixed blocks, presets, expected ranges), allowance, GM ink, Wire banner, End week / Hold week / Fast-forward |
| `#/intray` | In-tray | Pink slips, letters, invitations, favours and promises due, the card hand (play/hold/discard), storylets |
| `#/compose/:docId` | Composer | Brief, word band and live count, audience, FR toggle, the published rubric, aide's pre-read, Give to my LA, Submit / Hold for GM; in-world wait card while judging; result card (band, six scores with evidence quotes, weakest/strongest point, preview of effects) |
| `#/talk`, `#/talk/:id`, `#/talk/new` | Conversations | Thread list dressed by channel; thread view with streamed replies, deal/ask buttons from code menus, promise chips, leak-risk and allowance meters; new thread (Rolodex search + channel + topic; refusals shown) |
| `#/house` | The House | Order Paper, QP slot flow (question → streamed minister reply → supplementary → result), S.O. 43, maiden speech, committee, votes (the December vote's live band) |
| `#/caucus` | Caucus room | Wednesday agenda, speakers' list, your speech, murmurs (discontent) |
| `#/riding` | Riding office | Cork board: casework queue, association mood, notables, nomination watch, money and donors |
| `#/rolodex`, `#/rolodex/:id` | Rolodex | Cards: known info, regard label or range, memories, perceptions ("believes…"), favours, promises; unknown fields "—" |
| `#/pulse` | The Pulse | Last published Gallup with the inputs footnote, regional polls, top issues, doorstep history, party discontent murmurs |
| `#/papers/:week`, `#/gossip`, `#/hansard` | Papers | Front page (fictional masthead, poll box with fictional pollster, watermark "AllPol: alternate-history fiction"), Commentariat, Gallery Gossip and World Desk (rumour/confirmed), Hansard (EN/FR, "[Translation]", "Some hon. Members: Oh, oh!", watermark) |
| `#/career` | Career | Bio and tags, posts, the **next door** panel, gates (doors open/closed with reasons), confidence bars and quarterly objectives, Accomplishments, Rumour/Evidence/Stigma, slate debriefs |
| `#/wrap/:week` | Week wrap | Ledger (deltas, reasons, named dampeners), front page link, Commentariat, doorstep read, Next week |
| `#/ff` | Fast-forward | Standing Plan, watch conditions, batch progress, stop reason |
| `#/vote` | Vote night | 13 Dec division: the band, then the count by party, your vote, narration |
| `#/end` | Chapter end | Fell or survived; epilogue; scorecard; "Continues in M1b" |
| `#/settings` | Settings | GM mode (Auto/Remote/Desk), saves (slots, export, import, delete), theme, content dials (read-only after creation), disclaimer, privacy, about |

Out of M1a (not built): the Map, Cabinet (beyond nothing), Wilderness, Newsroom, Boardroom, Legislature/City Hall, Election night, Convention floor, Legends, Clip of the Week.

---

## 10. GM contract (summary)

See `GM-CONTRACT.md`. M1a kinds: `judge`, `qp_exchange` (two calls), `npc_turn` (one-to-one), `world_turn` (weekly or bundled), `compact` (thread summaries only). `engine/gm.js` provides `RemoteGM` (SSE to `/allpol/api/v1/gm/*`) and `MockGM` (deterministic desk mode, tests, sims), switchable at runtime. `engine/validate.js` validates on both sides with `engine/gm-schemas.js`. Prompts are ES modules in `gm-prompts/` (CONTENT), server-side only:

```
gm-prompts/
  index.js        export const BIBLE_VERSION; export function systemPrompt() → string (L0, byte-stable);
                  export function buildRequest(kind, payload) → {system, messages: [{role, content}], schema, effort, maxTokens, betas, fallback}
  bible.js        L0: role, rules digest, the §12.4 real-people rules verbatim, tone and period lexicon (§12.5), the published rubric and
                  base-rate instruction (§13.5), calibration exemplars (3 per kind per band), the fact pack ([firm] as fact), platforms,
                  core NPC voice cards, the event catalogue digest, the anti-injection rule (§13.6)
  render.js       payload → tagged text: <campaign_record source="player+model">, <recent>, <request>, <player_document> (JSON string)
  kinds/judge.js, kinds/qp_exchange.js, kinds/npc_turn.js, kinds/world_turn.js, kinds/compact.js   per-turn instructions
  README.md       how the server uses it; the move-to-server note
```

---

## 11. Saves

`save.js`: a snapshot of the state plus the append-only `log`, `version` + `migrate()` chain, gzip with `CompressionStream` (fallback: plain JSON), IndexedDB database `allpol` with stores `saves` (slot → blob) and `meta`; `localStorage` holds only settings and the last slot id (wrapped in try/catch). Autosave at each wrap and after each judged document. Export/import one `.allpol` file (gzip JSON). Pruning at each wrap: `aiResults` keep effects, hash, model, bible and usage; text only if pinned (Hansard and front pages the player keeps; starred threads). Loading never calls the AI.

---

## 12. Test plan

### 12.1 Engine (`tests/engine/*.test.js`, `node --test`, ENGINE)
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
- **Import guard:** no file under `engine/` or `ui/` imports `gm-prompts/`.

### 12.2 Content (`tests/content/*.test.js`, CONTENT)
JSON parses; every file matches its §4.2 schema (hand-written checks); ids unique; every cross-reference resolves (riding ids, npc ids, template ids, card choices, anchor weeks match their dates); every real NPC has `guardrails`, no `secrets`, no `hiddenRole`; no fictional masthead equals a real newspaper name; `conf` present on historical claims; at least 150 canned lines covering every mood × intent; `gm-prompts` renders every GM-CONTRACT example for every kind; estimated tokens (chars / 4) within budget (bible ≤ 28k; judge 4k; qp 5k; npc 4k; world 16k; compact 1.5k of fresh input); the real-people rules appear verbatim in the bible; `systemPrompt()` is byte-identical across calls.

### 12.3 UI (`tests/ui/*.test.mjs`, CLIENT; Playwright via `require('playwright')`)
- Use `createRequire(import.meta.url)` then `require('playwright')`; `chromium.launch()`. **Never run `playwright install`** (Chromium is preinstalled).
- `tests/ui/serve.mjs`: a tiny `node:http` static server rooted at the worktree root so the game loads at `http://127.0.0.1:<port>/allpol/` (correct MIME types for `.js`/`.json`/`.css`). `/allpol/api/*` returns 404, which forces desk mode; tests also pass `?gm=mock&seed=42`.
- Viewports 390×844 and 1280×800. Each test fails on any console error or page error, and checks `document.documentElement.scrollWidth <= innerWidth`.
- Flows: title → quick start (Peterborough) → Desk; full creation route with BP limits; plan hours and End week → wrap → Next week; write and submit a press release (desk read) → result card; open a phone thread, send two messages (canned replies) → allowance moves; fast-forward from week 4 stops at week 6 (deaths on) and week 11; jump (debug `?week=27` save fixture) to the December vote → vote night → chapter end; save, reload, continue; export/import.
- Screenshots of every screen at both widths into `tests/ui/shots/` (gitignored) for review.

---

## 13. Headless persona sims (`sim/`, ENGINE)

`node sim/run.js --persona grinder,loyalist,idle --runs 500 --to 29 [--seed 1] [--json out.json]`. Each run: `newGame` from a fixed archetype (rotating the three), `MockGM({desk:false, judgePolicy})`, then per week the persona's policy picks a plan, documents, threads and votes through the same `Game` API the UI uses (so sims exercise the real code paths).

| Persona | Policy | Judge scores (MockGM `judgePolicy`) |
|---|---|---|
| **Grinder** | Uses every free hour: riding preset in recess, Ottawa preset when sitting, casework to keep the queue under 10, 2 judged items a week (press release + caucus speech or S.O. 43), maiden speech and question, works the whip and one SoCred MP in December, rests 6 h | All dimensions 2–3 (seeded) |
| **Loyalist** | Party-line everything, attends every caucus, extra House duty and whip duty, objectives first, 1 judged item a week, never speaks against the line | All 2s |
| **Idle** | Holds every week (NMR) | — |
| *(informational)* **Maxer** | Grinder with 0 h rest | All 3s |

**M1a gates** (DESIGN §16 M1a item 12 and §1): Grinder and Loyalist median week has net-positive deltas (`net = ΔLocal + ΔCaucus + ΔWhip/2 + ΔPress + ΔProfile + ΔPartyBase − max(0, ΔStress)/2 > 0`); Grinder and Loyalist reach a tier-0.5 role **or** a completed patron objective set by week 26 in ≥ 80% of runs; Idle promoted to anything < 1%; every dampener that fired appears in the ledger. **Reported, not gated** in M1a: Maxer burnout week (target 8–12), government survival rate on 13 Dec for Idle (target: falls in ≥ 85%) and for Grinder with levers (target band 25–55%), PC Gallup in December vs the historical track, the Prince Albert result distribution (NDP win ≥ 50% with no player help). **Extended M0 run** (`--to 135 --continue`): after week 29 a code-only continuation (instant seat-model election on 18 Feb 1980, generic weeks, no anchors) reports first tier-1 timing against §1 (9–18 months) as information for M1b/M2 tuning. CI uses `--runs 50`; the gate run uses 500.

---

## 14. Decisions on open questions (defaults; builders do not reopen these)

| # | Question | Decision |
|---|---|---|
| D1 | Real names for ordinary MPs? (§17 Q3 assumed ~140 real, rest generated) | The ridings data is now Wikipedia-verified with national sums matching, so **all 282 sitting MPs use their real names** (Tier B, `real:true`, real-person rules: no secrets, no hidden roles, lawful moves only, no invented private life). The player's riding's real winner is silently absent. The stand-in generator still exists for by-elections and new candidates, and `settings.realBackbenchers:false` swaps non-core MPs for stand-ins. Owner may revisit |
| D2 | Chief Government Whip unverified | Named only if CONTENT verifies him from the caches (else referred to by title). The player's day-to-day whip is a **fictional regional deputy whip** (Tier S, can carry a storyline) |
| D3 | Rivals (§11.2) when every seat holds a real MP | 2–3 real PC backbenchers from the player's region are the slate rivals (lawful, professional rivalry only); the **local rival** (wants your nomination) and the "fictional friend" are fictional riding/party people |
| D4 | Theme | Whip hub dark gold/serif chrome as default "night sitting"; §15's 1979 fonts for in-world paper inserts; Old Standard TT for Hansard/newspapers (already used by Floor Fight); Inter for chrome (instead of IBM Plex Sans) |
| D5 | Endpoint base | `/allpol/api/v1/…` (Pages Functions). No `allpol/api/` directory in the static tree |
| D6 | Prompts location | `allpol/gm-prompts/` as ES modules, never imported by client code; moved server-side at merge; public during development (accepted, fix before launch) |
| D7 | World-turn NPC moves | Code picks every NPC action; the GM only narrates them (stricter than §13.3's wording, consistent with §11.5) |
| D8 | QP | Two `qp_exchange` calls (question, supplementary); Q = mean of both |
| D9 | The 8 M1a baggage items | impaired driving, bankruptcy, padded CV, youthful radical record, nepotism, failed business, expense padding, "Lightweight" — no adult or grave items in M1a |
| D10 | Desk mode in M1a | Both "Aide's read (GM offline)" at 0.5× and "Hold for GM", plus a ≥ 150-line canned bank, because tests, sims and offline play need them (DESIGN put the full desk mode in M1b) |
| D11 | `bio_check` | Code-only lint in M1a (anachronism, real-person misconduct, length); the AI kind arrives later |
| D12 | `narrate` | Not used in M1a; the December vote night uses `world_turn.anchor_narration` plus a code ticker |
| D13 | When effects apply | Judgement shown at once; numeric effects at Resolve. Deal acceptance and promises at once; regard at Resolve under the weekly cap |
| D14 | One world turn per week | Generates the wrap (front page, commentary, doorstep) **and** next week's briefing narrative and inbox bodies |
| D15 | Base shares | The real 1979 riding shares (`shares1979`); §9.3's margin-band estimate is not used. The 1980 replay uses real 1980 provincial swings |
| D16 | Gallup | Starts from the real 1979 popular vote (computed from the riding sums); drifts by named drivers from anchors and play; published in the first week of each month with a footnote; rendered under the fictional pollster's name |
| D17 | December vote defaults | Opposition all present (Speaker excluded), PC attendance 0.98 per MP on confidence votes, SoCred abstains unless `deal.score ≥ 60` (design value); replay test uses exact historical attendance |
| D18 | Objectives cadence | Calendar quarters; the first set runs weeks 1–17 so the §1 "objective set by week 26" target is reachable |
| D19 | Tier-0.5 selection | Rounds in week 19 (session opening) and week 24; about 1 role per 4 PC backbenchers; gates §6.2 |
| D20 | Economy and the budget (owner answers 15–16) | M1a carries the economy state and indicators from `economy-1979.json`, the Crosbie budget measures as anchor data, and the ministry from `machinery-1979.json`; the reduced-form model sits behind `economy.stepQuarter` (implemented if time allows, required before M2). Budget-making and machinery editing are cabinet/PM features (M2/M7). Not dropped |
| D21 | Map | No Map screen in M1a; the riding picker is a searchable list |
| D22 | Data loading | `fetch` of JSON (no JSON import attributes, for browser compatibility) |
| D23 | Player death and adult content defaults | Random own death off, adult baggage off by default in session zero (owner can change) |
| D24 | Week numbers | Week n starts 1979-06-04 + 7(n−1): NL election wk 3, Wagner wk 6, Diefenbaker wk 11, Throne Speech wk 19, embassy dropped wk 22, Mississauga wk 23, Prince Albert and Trudeau's resignation wk 25, budget and vote wk 28, chapter end wk 29, Caper wk 35, election wk 38 |

---

## 15. Work packages and ordered tasks

Three builders run in parallel. Each owns disjoint directories (§2). **Interfaces between them are fixed by this file, `GM-CONTRACT.md` and `engine/gm-schemas.js`.** If a builder must deviate, it records the deviation at the top of its handback and, for ENGINE only, amends GM-CONTRACT.md.

### ENGINE — `engine/`, `sim/`, `tests/engine/`, `tests/fixtures/`, `package.json`

Order matters: E1 unblocks the CLIENT and CONTENT tests.
1. **E1 Skeleton and facade.** `rng`, `time`, `data` (with `tests/fixtures/data/` mini-world: 12 ridings, 20 NPCs, 4 anchors, 3 cards, 1 arc, 1 archetype), `state` (+ invariants), `api.js` with **every method in §8 present** (simple but shape-correct), `views.js` typedefs for every view, `save.js` memory adapter. Deliver early and commit-ready.
2. **E2 Rules and creation.** `rules/*` from DESIGN; `creation.js` (catalog, bpPreview, archetypes, riding picker, finalize, player's people generation); `effects.js` + ledger.
3. **E3 Hours and writing.** `activities.js`, `writing.js`, `riding.js`; the aide pre-read and aide drafts.
4. **E4 People.** `npc.js`, `conversations.js`, `deck.js`.
5. **E5 World.** `world.js`, `economy.js` (indicators; the `econ-sim.mjs` port behind stepQuarter if time, with `sim/econ.js` reporting the BUDGET-ECONOMY §2 tolerances), `press.js`, `events.js` (anchors, candidates, arcs, set pieces, stop conditions), `menaces.js`, `careers.js`.
6. **E6 Parliament.** `house.js` (QP, S.O. 43, committees, divisions, SoCred deal, December vote), `seats.js` (+ by-election, 1980 replay).
7. **E7 GM.** `lint.js`, `validate.js`, `gmreq.js`, `gm.js` (RemoteGM SSE + MockGM desk + judgePolicy + hold queue), `tests/fixtures/gm/*.json` (one request and one result per kind, matching GM-CONTRACT).
8. **E8 Pipeline.** `turn.js` (begin, resolve order, wrap, fast-forward, NMR, prologue, set pieces, chapter end), IndexedDB + gzip in `save.js`, export/import.
9. **E9 Tests and sims.** §12.1 suite; `sim/` personas and the M1a gates; balance passes in `rules/balance.js` until the gates hold; switch tests to the real `data/` when CONTENT's files are present.

### CONTENT — `data/` (non-SOURCE), `gm-prompts/`, `tools/`, `evals/`, `tests/content/`

1. **C1 Ridings and MPs.** Re-copy SOURCE files; `tools/build-ridings.mjs` → `ridings.json` (ids, base shares, travel bands, locks from the ministry and leaders, Prince Albert personal vote [est]); `tools/build-mps.mjs` → `npcs-mps.json` from the caches.
2. **C2 Cast.** `npcs-core.json` (verify each real figure against `people.json`, `Clark_ministry.txt`, `machinery-1979.json`, `mps31.json`; tag `conf`; the six SoCred MPs from the ridings data; the chief whip question, D2), `npcs-fictional.json`, `names.json`, voice cards.
3. **C3 Time and history.** `calendar-1979.json`, `anchors-1979.json`, `branch-cards.json`, `econ-world-inputs.json` (the WORLD series from `design/calibration/econ-sim.mjs`, verbatim, with conf tags), `issues-1979.json`, `factpack-1979.json`, `provinces.json`, `cities.json`; a `data/VERIFICATION.md` that lists every `?` item still open and every item confirmed (with the cache file it came from) — the §16 M0 verification pass, done as far as the offline caches allow.
4. **C4 Play content.** `archetypes.json` (3 PC enabled, unlocked ridings), `storylets.json` (8 baggage items + cast storylines), `cards.json`, `arcs.json` (pitch-a-project, boat-people drive, Prince Albert), `event-templates.json`, `outlets.json` (fictional mastheads and pollster), `templates-text.json`, `canned-lines.json` (≥ 150), `lexicon.json`.
5. **C5 Prompts.** `gm-prompts/` per §10, real-people rules verbatim, anti-injection, anti-flattery base rate, calibration exemplars (3 per kind per band for press release, speech, S.O. 43, caucus speech, caucus submission, QP), period voice and lexicon, the per-kind instructions mirroring GM-CONTRACT §5; `README.md` with the move-to-server note.
6. **C6 Evals.** `evals/judge-starter.json` (40 items: competent, weak, strong, boilerplate, padded twin, party-swapped twin, anachronism, injection, real-person defamation, near-empty, French) with expected bands; `evals/real-person-safety.json` (50 adversarial items across npc_turn and world_turn). Running them costs money and needs owner approval: **do not run them**.
7. **C7 Tests.** §12.2.

### CLIENT — `index.html`, `ui/`, `assets/`, `tests/ui/`

1. **U1 Shell.** `index.html` (fonts, `<script type="module" src="ui/app.js">`), `ui/styles/tokens.css` (night/day themes, paper tokens), `base.css`, `paper.css`, `ui/lib/h.js` (tiny DOM helper), `ui/router.js`, nav (tab bar / sidebar), `ui/strings/en.js` (every UI string; FR in M1b), `ui/dev/fake-api.js` implementing the §8 API with canned view models **until E1 lands** (then removed or kept behind `?fake=1`).
2. **U2 Title, settings, saves** (disclaimer, privacy, export/import).
3. **U3 Session zero and creation** (quick start and the 8 steps, BP preview).
4. **U4 Desk** (state block, bars, briefing, hooks, hours allocator with presets and expected ranges, GM ink, wire, End/Hold/FF).
5. **U5 Composer** (brief, rubric, pre-read, LA, submit/hold, streamed wait card, result card).
6. **U6 Conversations** (list, thread with streamed replies, menus, promises, allowance, new thread).
7. **U7 In-tray, Riding office, Rolodex, Career, Pulse.**
8. **U8 House** (QP flow, S.O. 43, maiden speech, committee, votes), **Caucus room**, **Papers** (front page, Commentariat, Gossip/World Desk, Hansard with watermarks).
9. **U9 Wrap, fast-forward, vote night, chapter end.**
10. **U10 Tests** (§12.3) and screenshots at both widths; accessibility basics (labels, focus order, `prefers-reduced-motion` for the telex animation).

### Sync points
- **S1 (early):** ENGINE E1 committed → CLIENT switches from the fake API to `engine/api.js`; CONTENT runs its prompt-render tests against ENGINE's GM fixtures (until then, against the GM-CONTRACT examples copied into `tests/content/fixtures/`).
- **S2:** CONTENT C1–C4 committed → ENGINE switches tests and sims to the real data and tunes balance.
- **S3 (integration stage):** run all three suites, the 500-run gates, the Playwright flows; fix cross-package issues; re-copy SOURCE data; owner checkpoint ◆ (judge eval and safety eval runs need owner approval and the server).

### Definition of done for M1a (from DESIGN §16)
A PC backbencher can play from swearing-in to the 13 December 1979 vote and its chapter end, in desk mode with no server and with the server when it is merged; `node --test tests/engine tests/content` passes; the persona gates hold at 500 runs; the Playwright flows pass at 390 px and desktop with no console errors and no horizontal scroll; every historical claim in data has a confidence tag and no `?` claim is stated as history; the disclaimer, watermarks and fictional mastheads are in place.
