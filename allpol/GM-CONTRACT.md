# AllPol: the game-master contract (client ⇄ server ⇄ model)

Status: **v1.1, revised in Stage 1 (architect) to match `allpol-api/allpol/API.md`** (branch `allpol-api`, commit 4ca2235). Owner from Stage 2: ENGINE (`engine/gm.js`, `engine/gmreq.js`, `engine/validate.js`, `engine/gm-schemas.js`). CONTENT writes the prompts against it (`gm-prompts/`). **API.md wins on transport** (URLs, auth, body wrapper, SSE events, error codes); this file owns the **payload and result shapes**, which the server adopts at merge (§10 lists the differences today).

Sources: DESIGN.md §11A, §13 (split, kinds, schemas, scores to effects, fairness, injection, memory, cost), §14.1–14.6; API.md.

## 1. The rule

**Code owns every number. The GM returns judged scores and chosen fields; code validates them and turns them into effects.** The client never sends a prompt, a model name or a key. It sends game data; the server assembles the prompt from the bible and per-kind instructions, calls Claude, schema-checks the result and streams it back. The client validates again with `engine/validate.js` (same menus it sent), so a forged or broken reply cannot move a number outside its range.

## 2. Where the prompts live (temporary) and their module shape

**Done at the M1a checkpoint:** the prompts now live server-side in `functions/allpol/api/_lib/prompts/` (see its README); `allpol/gm-prompts/` is gone, the server's system prompt is `_lib/bible.js` (`bible@0.3`), and the client sends only game data. The rest of this section is the original plan, kept for history.

The GM system prompt (the L0 "world bible") and per-kind instructions are ES modules in `allpol/gm-prompts/`, written by CONTENT. **They belong on the server** (§14.1: "the Worker owns the prompts"; API.md: `_lib/bible.js` and `_lib/kinds.js` are placeholders marked `REAL PROMPTS GO HERE`). At merge they move into the server tree and are deleted from `allpol/`. The exports are shaped so the move is a re-export:

```js
// gm-prompts/index.js
export const BIBLE_VERSION = 'allpol-bible@0.2.0';          // → server _lib/bible.js BIBLE_VERSION
export const BIBLE_TEXT = '…';                              // → server _lib/bible.js BIBLE_TEXT (byte-stable, ≤ 28k tokens)
export const KIND_INSTRUCTIONS = {                          // → server _lib/kinds.js KINDS[kind].instructions
  judge: (d) => '…', qp_exchange: (d) => '…', npc_turn: (d) => '…', world_turn: (d) => '…', compact: (d) => '…',
};
export { OUTPUT_SCHEMAS, KIND_SETTINGS, SCHEMA_VERSION } from '../engine/gm-schemas.js';   // → server _lib/schemas.js
```
- `d` is the request body's `data` object. An instruction function may interpolate **only** closed-list values (`d.doc_kind`, `d.request.docKind` checked against `GAME_DOC_KINDS`, `d.request.stage` ∈ {question, supplementary}, integers). Never free text.
- The server wraps client data in tags itself: `<campaign_record>`, `<recent_state>`, `<request_data>`, `<player_document source="player">` (escaped JSON). Instructions and the bible refer to those tag names.
- `engine/*`, `ui/*` and `art/*` must **never import** `gm-prompts/` (test-enforced). Only `tests/content/` and, at merge, the server import it.
- The folder is served statically, so the prompts are publicly readable during development. Accepted for now; fix before any public launch (move, or exclude from the Pages build).
- Do not create `allpol/api/` in the static tree: `/allpol/api/*` is the Pages Functions namespace.

## 3. Transport (from API.md)

Base URL: **`/allpol/api/v1`** (same origin).

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/session` | none; `Authorization: Bearer <old token>` to renew | `{token, player_id, renewed, tier: "new"\|"established", expires_at}` |
| POST | `/gm/<kind>` | §3.1 | `200 text/event-stream`, §3.2 |
| GET | `/budget` | — | `{tier, remaining_usd, remaining_cents, caps: {...}, global_available, requests: {...}, desk_mode}` → the Desk's **GM ink** |
| GET | `/health` | — | `{ok, service, api_version, bible_version, configured}` (503 when unconfigured, e.g. previews) |

`<kind>` ∈ `judge`, `qp_exchange`, `npc_turn`, `world_turn`, `compact` in M1a (`narrate`, `bio_check` exist on the server, unused in M1a). The token is kept in `localStorage['allpol.token']` (try/catch; a missing token just means a new `/session`). There is no `/feedback` or `/quota` endpoint yet; the "this judgement was unfair" button stores the request id locally until one exists.

### 3.1 Request body

```json
{ "v": 1,
  "data": {
    "campaign_record": { "…L1, §4.1" },
    "recent":          { "…L2, §4.2" },
    "request":         { "meta": { "requestId": "r_7f3c…", "schema": "allpol-gm-schemas@1.2.0", "week": 20, "date": "1979-10-15",
                                   "hash": "sha256(normalize(text)+kind+week) or null",
                                   "dials": {"satire":"sharp","corruption":"full","adult":false,"onScreenDeath":false,"director":"front_page"} },
                         "…kind-specific ctx, §5": "…" },
    "submission": "the player's text for this call (judge, qp_exchange, npc_turn only)",
    "doc_kind": "server closed list (judge only): DOC_KIND_TO_SERVER[request.docKind]",
    "group": false,
    "lang": "en"
  } }
```
- Only those `data` keys (API.md: `400 unknown_field` otherwise). Everything else rides inside `request`.
- **Player text appears only in `submission`** (the document, the QP question or supplementary, the player's message) and in transcript lines inside `request` (thread `last`, compact transcripts). All of it is tag-stripped by the client (`engine/lint.js: stripTags`) and again by the server (`sanitizePlayerText`).
- Submission limits (server): judge 8,000 characters, qp_exchange 1,500, npc_turn 2,000; ≥ 40% letters; no repeated-character or repeated-text spam (`422 submission_*`). The client runs the same pre-filters first (`LIMITS.submission`) and shows the aide's message instead of calling.
- Body ≤ 64 KB. `world_turn` ctx is the big one: `gmreq.js` trims cards (short cards ≤ 40) to stay under 48 KB and tests assert it.
- `request.meta.hash` keys the **client-side** result store (`state.aiResults`): an identical resubmission in the same week returns the stored result with no call (DESIGN §13.5 rule 7; the server-side 30-day store is future work).

### 3.2 SSE stream (API.md)

Events, in order: `meta {request_id, kind, max_tokens, reserved_usd}` → `heartbeat {t}` every 15 s → `progress {phase: "thinking"|"writing"}` → optional `fallback {from, to}` → `delta {text}` (raw JSON text of the model's output, **live-text kinds only**: `qp_exchange`, `npc_turn`) → exactly one of `result` / `refusal` / `error` → `done {request_id, cost_usd, remaining_usd}`.
- `result {request_id, kind, stop_reason, valid, errors?, output, served_by, fallback_used, usage}`. `valid:false` ⇒ treat as a refusal.
- `result`, `refusal` and `error` may also carry `refused_first`, and `error` may carry `upstream`: why the AI service refused (API.md). They are for the owner to read in the browser's network record. The client ignores them and the game never shows them.
- **Live text.** `delta` carries raw JSON, not the field. `gm.js` runs an incremental extractor that finds the string value of `KIND_SETTINGS[kind].liveField` (`minister_reply`, `reply`) wherever it occurs in the stream, unescapes it as it arrives and calls `onDelta(textSoFar)`. Schemas put that field first, so it starts streaming at once.
- `refusal {category, discard_partial: true, desk_mode: true, hold_for_gm, message}` ⇒ discard shown delta text; judge/QP with `hold_for_gm` ⇒ offer "Hold for GM".
- `error {error, desk_mode: true, …}`; `max_tokens` carries `refund_hours: true`.

### 3.3 Errors and desk mode

Any of these switches that request to **desk mode** (`MockGM`, §14.6) and records why in `gm.status().lastError`: network failure; HTTP `401` after one `/session` renewal; `403`, `404 not_found`, `429 *` (`budget_exhausted` empties the GM ink until `resets_at`), `503 not_configured`; SSE `refusal`, `error`, or `result.valid:false`; client validation failing twice in a row for the same request. One exception: a `world_turn` answered `429 request_in_flight` waits `retry_after_s` and asks again, for 90 seconds in all, because the server holds the lock of a call that the player left (API.md). Judge refusals never fall back to another model (§13.2); they go to desk mode plus "Hold for GM". The game never shows a wall: the week goes on at the desk.

## 4. Shared context blocks (built by `engine/gmreq.js`)

### 4.1 `record` (L1: campaign record; cached per player)

```json
{
  "player": {"id":"pc_0","name":"Peg Hollis","party":"PC","riding":{"id":"ON-071","name":"Peterborough","province":"ON","language":"anglophone","setting":"urban"},
             "age":41,"gender":"f","languages":{"en":3,"fr":1},"background":["teacher"],"traits":["networker","local_legend","policy_wonk"],
             "posts":[],"ambitions":["bring_home"],"gmNote":"≤60 words, tag-stripped player text"},
  "divergence": {"govt":0,"leaders.LIB":0},
  "canon": [{"id":"C12","fact":"≤30 words","week":9}],
  "chronicle": "≤400 words: quarterly/yearly roll-up",
  "fictionalNpcs": [{"id":"gen_0012","name":"Doreen Tasse","role":"constituency secretary"}]
}
```
Numbers about the player (meters, regard) are **not** in `record`; code inserts fresh numbers per request in `ctx.facts` (§13.7).

### 4.2 `recent` (L2)

```json
{
  "weekSummaries": ["wk 19: …", "wk 18: …", "≤4 entries"],
  "headlines": ["last 8 front-page headlines, newest first"],
  "stateDigest": {"sitting":true,"gallup":{"PC":33,"LIB":43,"NDP":18,"OTH":6,"week":18},"issues":["energy","petro_can","embassy"],
                  "economy":{"cpi":9.2,"unemployment":7.2,"prime":13.0},"houseBusiness":["Address in Reply debate"]}
}
```

### 4.3 NPC cards

Short card (≈60 tokens; judge reactions, world_turn): `{id, name, real, party, role, region, voice: "≤20 words", stance: "≤15 words"}`.
Full card (npc_turn only): short card + `{traits, ideologyWords: "plain words, not numbers", ambition, fear, guardrails (real people: the fixed string), impression (≤200 chars), perceptions: ["Lapointe believes …"], facts: ["Regard: Warm; owes player 1 favour (D-07, wk 31)", "Player broke a promise wk 22"], memory: ["wk 20: you hedged on Petro-Can in caucus"], lang: "fr|en"}`.
Real people carry `real: true` and the guardrail string; the prompt adds the §12.4 rules verbatim.

## 5. Kinds (M1a: `judge`, `qp_exchange`, `npc_turn`, `world_turn`, `compact`)

### 5.1 `judge` — any player document

`ctx`:
```json
{
  "docKind": "one of GAME_DOC_KINDS (engine/gm-schemas.js); data.doc_kind carries DOC_KIND_TO_SERVER[docKind]",
  "rubricColumn": "press|speech|qp|convention|news|memo",
  "weights": {"clarity":0.20,"message":0.20,"relevance":0.20,"persuasion":0.20,"audience_fit":0.15,"authenticity":0.05},
  "brief": {"title":"Press release","audience":"riding weeklies","issue":"boat-people sponsorship","wordBand":[150,400],"cap":450,
            "partyLine":"≤60 words: the party's position, used ONLY to score `message`","newsHook":"≤30 words or null"},
  "submissionMeta": {"title":"≤120 chars","lang":"en|fr","words":312},   // the text itself is data.submission
  "factPackIds": ["F001","F017"],
  "reactionVoices": ["short NPC cards, ≤8"],
  "weekIssues": ["energy","embassy"]
}
```
Result: `JUDGE_SCHEMA` (engine/gm-schemas.js). Schema 1.2 adds `advice` (2–3 concrete next steps, ≤ 40 words each); `weakest_point` and `strongest_point` must quote or name a passage of THIS document (limits in `LIMITS.judge`). The judge never sees stats or traits (§13.5 rule 4). Code applies: evidence-substring rule (quote not found after whitespace normalization ⇒ that dimension capped at 2); no `standout_reason` ⇒ any 4 becomes 3; `too_short` or `plagiarised_or_generic` ⇒ Q capped at 0.35; flags only cost; `reactions[].npc_id` ∈ `reactionVoices`; `factual_errors[].fact_pack_id` ∈ `factPackIds` or null; lengths per `LIMITS.judge`.

### 5.2 `qp_exchange` — Question Period (two calls)

Call 1 `ctx.stage = "question"`: judge ctx (rubricColumn `qp`, cap 90 words) plus `{minister: fullCard, file: "Energy", maidenQuestion: true|false, heckleMood: "quiet|lively|rowdy"}`; the question is `data.submission`. Result: `QP_SCHEMA`; `minister_reply` is streamed.
Call 2 `ctx.stage = "supplementary"`: same plus `{previous: {question, minister_reply}}`; the supplementary is `data.submission`. Code also derives the **heckle meter** (0–100, cosmetic) from `exchange_edge`, `speaker_intervention`, `clip_worthy` and `risk`. Its `exchange_edge`, `speaker_intervention` and `clip_worthy` are the exchange's. Code: Q = 0.5·Q(question) + 0.5·Q(supplementary). Validation: `minister_npc_id` must equal `ctx.minister.id`.

### 5.3 `npc_turn` — one exchange in a one-to-one thread

`ctx`:
```json
{
  "thread": {"id":"t_0042","channel":"phone|note|meeting|dinner|letter|scrum","privacy":"private","topic":"≤12 words","summary":"≤80 words or null",
             "last": [{"who":"player|npc_id","text":"…"}]},
  "npc": "full card (§4.3)",
  "playerMessageWords": 64,
  "menus": {
    "intents": ["no_change","warmer","cooler","wants_something","offers_deal","refuses","ends_meeting"],
    "deals": [{"id":"D-04","label":"Support you for regional caucus deputy chair","terms":"≤30 words"}],
    "asks":  [{"id":"A-02","label":"Appear at my fall fair"}]
  },
  "exchangeNo": 3, "exchangeCap": 6
}
```
The player's message itself is `data.submission` (≤ 120 words, ≤ 40 for a note, tag-stripped). `menus.intents` is code-filtered: `will_leak` only for fictional NPCs with Leaker/Gossip; `warmer` only once per meeting (§13.3). Deals are pre-filtered to ones the NPC's utility already accepts; an `offers_deal` triggers code's acceptance roll. Result: `NPC_SCHEMA`; `reply` streamed; `perception` stored as what the NPC believes, never as fact (§11.3). Validation: `intent` ∈ `menus.intents`, `deal.menu_id` ∈ `menus.deals`, `asks.menu_id` ∈ `menus.asks`; reply ≤ 180 words (≤ 40 for a note); the real-person lint (§13.6) on `reply`.
**Scrums** (M1a public channel) are one-to-one exchanges in a `scrum` thread: 2–3 Gallery reporters are present, code picks which one asks each round (round-robin by regard and beat), and each exchange is an ordinary `npc_turn` with that reporter's full card; `ctx.thread.present` lists the others for colour. Up to 3 exchanges; `will_leak` is never offered (it is all on the record). The mood picks the reporter's caricature expression in the UI.
Group rounds (`NPC_GROUP_SCHEMA`, `ctx.allowedSpeakers`) are fixed now and ship in M1b.

### 5.4 `world_turn` — end of the turn (one week, or a bundle: a two-week turn, a fast-forward)

`ctx`:
```json
{
  "weeks": [20],
  "ledgerDigest": ["Local 56→61: fall fair, casework", "Whip 24→22: S.O. 43 on a busy day"],
  "candidates": [{"id":"EV-B14#3","template":"B14","title":"Plant layoffs at Outboard Marine","region":"ON","params":[{"key":"severity","allowed":["minor","major"]}],"summary":"≤40 words"}],
  "maxEvents": 2,
  "anchorsDue": [{"id":"H-1979-12-13","title":"The budget subamendment vote","outcome":"code-computed: defeated 139–133","facts":["…"]}],
  "npcMoves": [{"npc_id":"npc_sinclair_stevens","action":"policy_crusade","target":null,"note":"≤20 words"}],
  "gossip": [{"gossip_id":"G-20-3","about":"npc_x|pc_0","angle":"≤25 words (truth flag NOT sent)"}],
  "inboxSlots": [{"slot_id":"S-20-1","from_npc_id":"fic_ontario_deputy_whip","purpose":"≤20 words","reply_options":["R-call","R-ignore"]}],
  "commentaryVoices": [{"voice_id":"V-ledger-ed","outlet":"The National Ledger","stance":"Bay Street broadsheet","kind":"column"},
                       {"voice_id":"V-openline-ON-071","outlet":"Open Line, the riding's AM station (fictional)","stance":"riding callers","kind":"callin"},
                       {"voice_id":"V-cartoon-ledger","outlet":"The National Ledger","stance":"editorial cartoon","kind":"cartoon"}],
  "cartoon": {"scene_id":"tightrope","cast":[{"npc_id":"npc_joe_clark","name":"Joe Clark","label":"the Government"}],"props":{"rope":"the budget"},"topic":"budget"},
  "outlets": [{"outlet_id":"O-globe","kind":"broadsheet","lead_topic":"house","lead_story":"The vote on the budget subamendment","headline_hint":"Clark government defeated on the budget; Canadians vote Feb. 18"},{"outlet_id":"O-national","kind":"tv","lead_topic":"house","lead_story":"…","headline_hint":"…"},{"outlet_id":"O-local-ON-071","kind":"weekly"}],
  // lead_topic / lead_story / headline_hint: the code's news judgement for that outlet (press.js weekPlan). Write that
  // outlet's lead about that story; you may reword the hint in the outlet's own voice, never move to another story.
  "playerStory": {"picked_up": true, "outlet_id": "O-ledger", "headline_hint": "≤12 words from the judge's headline_if_picked_up", "quotable": "≤25 words"},
  "newNpcSlots": [{"slot_id":"N-20-1","role":"riding weekly reporter","constraints":"fictional; anglophone; Peterborough"}],
  "headlineBand": [6,16],
  "standings": "seats by party, the majority line, the latest poll",
  "playerActs": ["≤6 lines: what the player wrote and did this turn, with the judged band"],
  "tvGraphics": [{"id":"G-poll","title":"Polling average: voting intention","rows":"Liberals 40, Tories 36, …","foot":"…"}],
  "forumSlots": [{"slot_id":"F20-1","npc_id":"npc_x","name":"…","party":"PC","board":"caucus|commons|scrums|party_forum|bank|court|fmc|auditor","topic":"…","thread":"T0","reply_to":"≤28 words of the player's own text, or null","reply_to_slot":"the slot this post answers (same thread, earlier in order), or null","answers":"the name of that slot's poster, or null","minister":"true on a scrum thread's minister","fact":"only on an institution's board (slot_id F20-i1…): ≤40 words of what the institution did this week, in code's words"}],
  "playerPosts": [{"board":"party_forum","title":"…","text":"the first 40 words of the player's free post","addressed":["names"],"issue":"a live issue's title, or null"}],
  "coverage": [{"topic":"leadership|election|by-election|campaign","headline":"…","facts":"≤150 words of code facts"}],
  "adviceDue": true,
  "adviceHints": ["≤6 short lines: what the desk would raise with the player"],
  "liveScenes": ["≤13 lines (engine/live.js liveLines): where the player's nomination fight, leadership race, campaign or by-election stands, then what the player did in live scenes this turn, e.g. 'wk 20, Question Period: Jane Hollis asked John Crosbie, the Minister of Finance, about interest rates …: \"…\" The minister took the question as notice …'. A line marked '(private plan, not public)' is a plan nobody outside the player's office knows"],
  "institutions": ["≤12 lines (engine/institutions.js institutionLines): where the institutions around politics stand, e.g. 'Bank of Canada: Bank Rate 11.75 per cent (raised 0.5 this Thursday); Governor …; dollar 85.1 U.S. cents; CPI …', 'Before the Supreme Court: the wellhead tax (argued, judgment reserved), brought by the Government of Alberta', 'Supreme Court ruling wk 25, 6-3: …', 'First Ministers' Conference on … called for wk 31', 'The player went abroad wk 24: …'"],
  "sceneSlots": [{"slot_id":"qp-21-0","kind":"qp","speaker":"…","party":"LIB","role":"Leader of the Opposition","to":"Joe Clark, Prime Minister","topic":"interest rates","note":"a leader's round question"},
                 {"slot_id":"deb-33-0-LIB","kind":"debate","speaker":"…","party":"LIB","role":"Liberal leader","to":null,"topic":"The economy","note":"round 1 …; the best of this round"}],
  "doorstepHint": "≤25 words of code facts for the one-line doorstep read"
}
```
Result: `WORLD_SCHEMA`. **Schema 1.2 (owner feedback 7 Dec, writing quality):** everything is written in English (French outlets and francophone characters appear translated; names and mastheads stay French). `headlines[]` items carry `deck` and `body` (the lead for an outlet runs 220–420 words in 4–7 paragraphs; `LIMITS.world_turn.bodyWords`); `broadcasts[]` gives each `tv` outlet a rundown of `segments` (`open|report|graphic|interview|panel|close`; a `graphic` names a `graphic_id` from `ctx.tvGraphics`, whose figures are the code's); `forum_posts[]` fills `ctx.forumSlots` by `slot_id` (a slot with `reply_to` must answer that passage of the player's writing); `gm_advice` is the GM's private word to the player (written when `ctx.adviceDue`, or whenever the turn calls for it; ≤ `LIMITS.world_turn.adviceWords`). All four are tolerant: when a field is missing or fails validation the engine's copy desk (`engine/copydesk.js`) composes it from the game state, so desk mode and live mode produce the same shape (`feed.broadcasts`, `feed.graphics`, `state.press.forum[week]`, `wrap.advice`). The fast-forward bundle does not send the new ctx keys. News-feed rules: at least one headline per outlet listed; the `tv` outlet's headline is the bulletin's lead (rendered as The Nightly card); when `playerStory.picked_up` is true one headline must be about the player and may adapt `headline_hint`; commentary of kind `callin` is 1–3 phone-in callers in plain voices (≤ 60 words, "Caller from Lakefield: …"); kind `cartoon` is the **caption** for `ctx.cartoon` (code chose the scene and cast; ART draws it); real-person rules apply to every line, cartoons included (political metaphor only). Code chooses NPC actions, gossip truth, inbox senders and anchor outcomes; the GM only picks events from `candidates` (at most `maxEvents`, params within `allowed`) and writes the words. Validation: every `candidate_id`, `npc_id`+`action`, `gossip_id`, `slot_id`, `anchor_id`, `voice_id`, `outlet_id` and `new_npcs.slot_id` must be in what was sent; counts and lengths per `LIMITS.world_turn`; `canon_updates` kept only if `source_event` names an event or anchor that happened this turn and the fact passes the imperative/meta lint. A missing item is filled from templates (`data/templates-text.json`).

**Scene lines (schema 1.3):** `scene_lines[]` fills `ctx.sceneSlots` by `slot_id`: for a `qp` slot (one exchange of NEXT week's Question Period, from `live.js qpSlots`) `text` is the question and `reply` the minister's answer; for a `debate` slot (one leader in one round of a leaders' debate held this turn) `text` is that leader's part and `reply` is null. Code keeps them (`keepSceneLines`) and the scene speaks them only if the slot's member, minister and topic are unchanged when the scene opens; every other line comes from the line composer (`engine/lines.js`), which builds from the week's issues, figures, headlines and the player's record and keeps a no-repeat memory in `state.live.said`. Limits: `LIMITS.world_turn.sceneLines`, `sceneTextWords`, `sceneReplyWords`.

**Aide replies (no schema change):** at the end of a fast-forward the same `sceneSlots` carry up to five slots of kind `aide` (`slot_id` `aide:<n>`, from `aides.js aideSlots`): replies the player's staff sent in the player's name while the player was away. `note` gives the outcome (already decided), what the person wrote and the desk's reply; `text` is the reply rewritten in the aide's voice, `reply` is null. Code keeps them with `keepAideLines` (the report, the message thread and the item all show the same words); a line of fewer than twelve words is ignored. Still one world turn per batch.

**Live scenes (7 Dec gaps):** `liveScenes` also rides in the `judge`, `qp_exchange` and `npc_turn` ctx (≤ 6 lines; private plans are left out of `npc_turn`). A world turn that covers more than one week (the second week of a two-week turn, the last week of a fast-forward) is built by the same context builder as any turn (`turn.js worldCtx`): `weeks` lists every week covered, `ledgerDigest` carries the earlier weeks' lines first (`wk N: …`, including their anchors' outcomes), and `liveScenes` reaches back over all of them.

### 5.5 `compact` — thread summary (M1a use only)

`ctx`: `{mode: "thread", thread: {id, channel, participants, transcript: [{who, text}]}}`. Result: `COMPACT_SCHEMA` with `chronicle` ≤ 80 words (the thread summary), `npc_impressions` for participants only, `dropped_note_ids` empty. Threads under 4 exchanges get a code template and no call (§11A.5).

### 5.6 `gm_answer` — Ask the GM (live)

The player's question about their own game is `data.submission` (≤ 1200 characters). `ctx` (gmreq.js `answerCtx`): `{context, position, week, phase, sheet: ["Whip 24 of 100", …], hours, standings, poll, sitting, playerActs, liveScenes, institutions (≤ 8 of the same lines the world turn gets), races, campaign, byElections, votesDue, promises, hints, people: [short cards with a regard word, for people named in the question], deskNotes: [the desk's own answer lines: how the game works on the points the question touches]}`. Result: `GM_ANSWER_SCHEMA` `{answer, next_steps[]}` (`answer` streamed; ≤ 420 words; ≤ 4 steps of ≤ 45 words). The client allows `LIMITS.gm_answer.perWeek` live answers a week and falls back to the desk's answer (`engine/askgm.js`) when the GM is away, refuses or the allowance is used; `Game.askGm(text)` is the one entry point.

## 6. The adapter (`engine/gm.js`)

Transport details are §3; this section is the in-game interface. `RemoteGM` builds the §3.1 body from `gmreq.buildPayload()` (`{record, recent, ctx, submission}` → `{campaign_record, recent, request: {meta, ...ctx}, submission, doc_kind, group: false, lang}`), POSTs to `KIND_SETTINGS[kind].path`, parses SSE with a `ReadableStream` reader (no library), extracts live text (§3.2) and validates `result.output`.

```js
export function createGM({ mode = 'auto', fetchImpl, baseUrl = '/allpol/api/v1', mockOptions } = {})
// returns:
// {
//   mode,                                   // 'remote' | 'desk' | 'mock'
//   async call(kind, payload, { onDelta, onProgress, signal }) → { ok, result, source: 'remote'|'desk', desk: bool, meta }
//   async quota() → quota object or null
//   setMode(mode), status() → { mode, online, ink: {centsLeft, cap} | null, lastError }
// }
```
- `RemoteGM`: session handling (`POST /session`, renew once on 401), `GET /budget` for the GM ink (cached 60 s), fetch + SSE parse (`ReadableStream`, no library), heartbeat-tolerant, abortable; incremental extraction of the first string field (`reply` / `minister_reply`) for `onDelta`; final `validate(kind, result, payload)`; on any §3.3 trigger returns the `MockGM` answer with `desk: true`.
- `MockGM` (deterministic, offline): seeded by `hash`; the desk heuristic judge (length band, readability, keyword hits on `weekIssues`, riding name and `partyLine`, the anachronism list) returns a valid `JudgeResult` with `desk: true`, which code resolves at a fixed 0.5× that can never Flop or Backfire (§14.6); canned NPC lines from `data/canned-lines.json` by archetype, mood and intent; world turns from `data/templates-text.json`. Options for tests and sims: `{judgePolicy: (payload) => scoreVector | null, desk: false}` makes it return full (non-desk) results with those scores so personas can be simulated.
- Mode switch at runtime (Settings, or `?gm=desk|remote|mock` in the URL). `auto` = remote if `GET /health` says `ok` and `/session` answers, else desk (re-checked every 5 minutes while in desk mode).
- **Hold for GM:** the full envelope is snapshotted into `state.held[]` with the hours reserved; `gm.flushHeld()` judges held items when the ink returns, against the state they were written in (§14.6).

## 7. Validation (`engine/validate.js`)

`validate(kind, raw, payload) → { ok, value, errors: [], warnings: [], clamped: [] }` — hand-written (no Ajv, no `eval`; Workers forbid it). Steps: shape check against `OUTPUT_SCHEMAS[kind]` (types, enums, required, no extra keys); string/count limits from `LIMITS` (truncate and warn, never reject for length); ID membership against the payload's menus and lists (reject the item, or the whole result when a required ID is wrong); kind-specific fairness rules (§5.1); lints (`engine/lint.js`: anachronism by game date, real-person-near-misconduct) → warnings, and for remote results the server regenerates once before returning. `ok:false` only when the result cannot be used at all.

## 8. Effort, tokens and caching (server notes)

From `KIND_SETTINGS` in `engine/gm-schemas.js`: effort pinned at `medium` at the top level; kinds needing `low` set it with an effort-only mid-conversation system message (beta `mid-conversation-output-config-2026-07-01`); `world_turn` runs at `medium`, and no kind goes above it. Model `claude-opus-5-5`, `thinking: {type: "adaptive"}`, structured outputs via `output_config.format` (no forced `tool_choice`; it 400s on Opus 5.5). `npc_turn` and `world_turn` enable the server-side refusal fallback (`server-side-fallback-2026-07-01`, naming Claude Opus 5; established players only, API.md); `judge`/`qp_exchange` never fall back. A request refused with a 400 is sent once more in a plain form, without the schema, the fallback and the betas (API.md, "One plain retry"). Order: `system` = bible only (1-hour cache) → first user turn = `record` (1-hour cache breakpoint) → `recent` + `ctx` → mid-conversation `role:"system"` per-turn instructions. Fresh-input token budgets (estimated in `tests/content` at 4 chars per token; measured with `count_tokens` on the server): judge 4k, qp 5k, npc 4k, world 16k, compact 1.5k; bible ≤ 28k.

## 9. Change control

Any change to a shape here: bump `SCHEMA_VERSION` in `engine/gm-schemas.js`, update this file and the fixtures (`tests/fixtures/gm/`), and tell the server effort. The server rejects an envelope whose `schema` major version it does not know.

## 10. Alignment with the server branch (allpol-api @ 4ca2235), settled at merge

**Settled at the M1a checkpoint.** The server re-exports `NPC_SCHEMA`, `NPC_GROUP_SCHEMA`, `WORLD_SCHEMA` and `COMPACT_SCHEMA` from `engine/gm-schemas.js` and uses the game's instructions for those kinds. The judge keeps the server's calibrated schema and instructions (with `rewrite`, `risk` 0–4 and fact ids or `"none"`), and `qp_exchange` uses the judge's fields plus the exchange; the client validator accepts them (risk 4 is read as 3, `"none"` as null, `rewrite` is shown to the player). `DOC_KIND_TO_SERVER` maps the game's document kinds to the server's `doc_kind`. The table below is the state before the merge.

The server's `_lib/schemas.js` says it is a placeholder "to be generated from the same source as engine/validate.js". **`engine/gm-schemas.js` is that source.** Differences today, all resolved in the game's favour at merge (the server imports `engine/gm-schemas.js` and `gm-prompts/`):

| Item | Server today | Game (binding) |
|---|---|---|
| `QP_SCHEMA` order | `minister_npc_id` first | `minister_reply` first (it streams) |
| `WORLD_SCHEMA.events[].params` | `{name, value}` | `{key, value}` |
| `WORLD_SCHEMA` | no `gossip`, no `doorstep`, inbox without `slot_id` | `gossip[{gossip_id,text}]`, `doorstep`, inbox `slot_id` (code chose the senders) |
| `COMMENTARY_KINDS` | column, mp_statement, letter, cartoon | + `callin` |
| `NPC_SCHEMA.perception`, `deal.terms_text`, `factual_errors[].fact_pack_id` | non-null strings | nullable |
| `risk` | 0–4 | 0–3 |
| `DOC_KINDS` (closed `doc_kind` list) | 12 generic kinds | the client maps with `DOC_KIND_TO_SERVER`; at merge the server accepts `GAME_DOC_KINDS` |
| Prompts | `_lib/bible.js`, `_lib/kinds.js` placeholders | `gm-prompts/index.js` (§2) |

Until the merge a live server checks against its own placeholder schemas, so the client validator is **tolerant of the server shapes** above (maps `name`→`key`, fills a missing `gossip`/`doorstep` from templates, assigns a missing inbox `slot_id` by order, treats a 0–4 `risk` of 4 as 3). ENGINE tests both shapes with fixtures.

