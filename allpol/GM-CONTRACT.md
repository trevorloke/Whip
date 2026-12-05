# AllPol: the game-master contract (client ⇄ server ⇄ model)

Status: **v1, written in Stage 1 (architect).** Owner from Stage 2: ENGINE (`engine/gm.js`, `engine/gmreq.js`, `engine/validate.js`, `engine/gm-schemas.js`). CONTENT writes the prompts against it (`gm-prompts/`). The server effort (branch `allpol-api`) implements the endpoints. No `allpol/API.md` existed on that branch when this was written; **if one appears, it wins on transport details (URLs, auth, SSE framing), and this file is updated to match.** Payload and result shapes below are the game's side and should be kept.

Sources: DESIGN.md §11A, §13 (split, kinds, schemas, scores to effects, fairness, injection, memory, cost), §14.1–14.6 (shape, endpoints, limits, request shape, saves, desk mode).

## 1. The rule

**Code owns every number. The GM returns judged scores and chosen fields; code validates them and turns them into effects.** The client never sends a prompt, a model name or a key. It sends `{kind, payload}`; the server assembles the prompt from `gm-prompts/`, calls Claude, validates with `engine/validate.js`, and returns the validated result. The client validates again (same module, same menus), so a forged or broken server reply cannot move a number outside its range.

## 2. Where the prompts live (temporary)

The GM system prompt (the L0 "world bible") and per-kind instructions are ES modules in `allpol/gm-prompts/`. **They belong on the server** (§14.1: "the Worker owns the prompts"). They sit in the game folder only until the server branch is merged; then they move to the server's source tree and are deleted from `allpol/`. Rules until then:
- `engine/*` and `ui/*` must **never import** `gm-prompts/` (a test enforces this). Only the server and `tests/content/` import it.
- Because the folder is served statically, the prompts are publicly readable during development. That is accepted for now and must be fixed before any public launch (move or exclude from the Pages build).
- Do not create `allpol/api/` in the static tree: `/allpol/api/*` is reserved for Pages Functions.

## 3. Transport

Base URL: **`/allpol/api/v1`** (same origin; Cloudflare Pages Functions). The DESIGN's `/v1/...` Worker paths map one to one.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/allpol/api/v1/session` | `{deviceId}` | `{token, expiresAt, tier: "new"\|"established"}` |
| GET | `/allpol/api/v1/quota` | — | `{tier, dailyCentsCap, dailyCentsLeft, requestsLeftHour, requestsLeftDay, week: {n, judgeLeft, qpLeft, exchangesLeft, worldLeft}}` |
| POST | `/allpol/api/v1/gm/judge` | envelope, kind `judge` or `qp_exchange` | SSE, then result |
| POST | `/allpol/api/v1/gm/npc` | envelope, kind `npc_turn` | SSE (`delta` on `reply`), then result |
| POST | `/allpol/api/v1/gm/week` | envelope, kind `world_turn` | SSE (`progress`), then result |
| POST | `/allpol/api/v1/gm/compact` | envelope, kind `compact` | JSON |
| POST | `/allpol/api/v1/feedback` | `{requestId, note}` | `{ok}` (opt-in eval corpus) |

Headers: `Authorization: Bearer <token>`, `Content-Type: application/json`, `Accept: text/event-stream` (or `application/json` for a non-streamed reply with the same final object).

### 3.1 Request envelope

```json
{
  "v": 1,
  "kind": "judge",
  "requestId": "r_7f3c…",
  "schema": "allpol-gm-schemas@1.0.0",
  "bible": "allpol-bible@0.1.0",
  "week": 20,
  "date": "1979-10-15",
  "hash": "sha256 hex of normalize(submission text) + kind + week; null for world_turn",
  "lang": "en",
  "dials": {"satire": "sharp", "corruption": "full", "adult": true, "onScreenDeath": false, "director": "front_page"},
  "record": { "…L1 campaign record, §4.1" },
  "recent": { "…L2 recent context, §4.2" },
  "ctx":    { "…L3 kind-specific context, §5" }
}
```

- `hash` keys the server's 30-day result store (§13.5 rule 7): an identical resubmission returns the stored result free.
- Player text appears only in `ctx.submission.text`, `ctx.playerMessage` and transcript lines, each **tag-stripped by the client** (`engine/lint.js: stripTags`) and again by the server, and rendered by the prompt inside `<player_document>` as a JSON string (§13.6).
- Total body ≤ 64 KB; `ctx.submission.text` ≤ 8,000 characters with ≥ 40% letters (`LIMITS.submission`).

### 3.2 SSE stream

```
event: meta      data: {"requestId":"r_…","model":"claude-opus-5-5","cache":"hit|miss"}
event: delta     data: {"field":"reply","text":"…next chunk…"}        (npc_turn: reply; qp_exchange: minister_reply)
event: progress  data: {"line":"The night editor is reading the wire…"} (world_turn)
: hb                                                                    (heartbeat comment every 15 s)
event: result    data: {"ok":true,"result":{…validated…},"model":"…","fallbackModel":null,"bible":"…","usage":{"in":…,"out":…,"cacheRead":…},"costCents":7,"stored":false}
event: error     data: {"ok":false,"code":"quota|rate|refusal|schema|max_tokens|upstream|bad_request|auth","message":"…","desk":true}
```

The client shows `delta` text live (in-world wait card, the minister's voice, the NPC's voice). If the final `result` fails client validation, the streamed text stays on screen as flavour with no mechanical effect (§13.2).

### 3.3 Errors and desk mode

Any of these switches that request to **desk mode** (`MockGM`, §14.6) and records why: network failure; `error` with `desk:true`; codes `quota`, `rate`, `refusal`, `schema` (after the server's own retry), `max_tokens`; a client validation failure twice in a row; no session. Judge refusals never fall back to another model (§13.2); they go to desk mode plus "Hold for GM". When the daily cap is hit the Desk's GM ink reads empty and play continues in desk mode.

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
  "fictionalNpcs": [{"id":"npc_f_012","name":"Doreen Tasse","role":"constituency secretary"}]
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
  "docKind": "press_release|caucus_speech|caucus_submission|so43|maiden_speech|debate_speech|pitch_letter|statement",
  "rubricColumn": "press|speech|qp|convention|news|memo",
  "weights": {"clarity":0.20,"message":0.20,"relevance":0.20,"persuasion":0.20,"audience_fit":0.15,"authenticity":0.05},
  "brief": {"title":"Press release","audience":"riding weeklies","issue":"boat-people sponsorship","wordBand":[150,400],"cap":450,
            "partyLine":"≤60 words: the party's position, used ONLY to score `message`","newsHook":"≤30 words or null"},
  "submission": {"title":"≤120 chars","text":"…","lang":"en|fr"},
  "factPackIds": ["F001","F017"],
  "reactionVoices": ["short NPC cards, ≤8"],
  "weekIssues": ["energy","embassy"]
}
```
Result: `JUDGE_SCHEMA` (engine/gm-schemas.js). The judge never sees stats or traits (§13.5 rule 4). Code applies: evidence-substring rule (quote not found after whitespace normalization ⇒ that dimension capped at 2); no `standout_reason` ⇒ any 4 becomes 3; `too_short` or `plagiarised_or_generic` ⇒ Q capped at 0.35; flags only cost; `reactions[].npc_id` ∈ `reactionVoices`; `factual_errors[].fact_pack_id` ∈ `factPackIds` or null; lengths per `LIMITS.judge`.

### 5.2 `qp_exchange` — Question Period (two calls)

Call 1 `ctx.stage = "question"`: judge ctx (rubricColumn `qp`, cap 90 words) plus `{minister: fullCard, file: "Energy", maidenQuestion: true|false}`. Result: `QP_SCHEMA`; `minister_reply` is streamed.
Call 2 `ctx.stage = "supplementary"`: same plus `{previous: {question, minister_reply}}` and the supplementary as `submission`. Its `exchange_edge`, `speaker_intervention` and `clip_worthy` are the exchange's. Code: Q = 0.5·Q(question) + 0.5·Q(supplementary). Validation: `minister_npc_id` must equal `ctx.minister.id`.

### 5.3 `npc_turn` — one exchange in a one-to-one thread

`ctx`:
```json
{
  "thread": {"id":"t_0042","channel":"phone|note|meeting|letter","privacy":"private","topic":"≤12 words","summary":"≤80 words or null",
             "last": [{"who":"player|npc_id","text":"…"}]},
  "npc": "full card (§4.3)",
  "playerMessage": "≤120 words (≤40 for a note), tag-stripped",
  "menus": {
    "intents": ["no_change","warmer","cooler","wants_something","offers_deal","refuses","ends_meeting"],
    "deals": [{"id":"D-04","label":"Support you for regional caucus deputy chair","terms":"≤30 words"}],
    "asks":  [{"id":"A-02","label":"Appear at my fall fair"}]
  },
  "exchangeNo": 3, "exchangeCap": 6
}
```
`menus.intents` is code-filtered: `will_leak` only for fictional NPCs with Leaker/Gossip; `warmer` only once per meeting (§13.3). Deals are pre-filtered to ones the NPC's utility already accepts; an `offers_deal` triggers code's acceptance roll. Result: `NPC_SCHEMA`; `reply` streamed; `perception` stored as what the NPC believes, never as fact (§11.3). Validation: `intent` ∈ `menus.intents`, `deal.menu_id` ∈ `menus.deals`, `asks.menu_id` ∈ `menus.asks`; reply ≤ 180 words (≤ 40 for a note); the real-person lint (§13.6) on `reply`.
Group rounds (`NPC_GROUP_SCHEMA`, `ctx.allowedSpeakers`) are fixed now and ship in M1b.

### 5.4 `world_turn` — end of week (or a bundle of fast-forwarded weeks)

`ctx`:
```json
{
  "weeks": [20],
  "ledgerDigest": ["Local 56→61: fall fair, casework", "Whip 24→22: S.O. 43 on a busy day"],
  "candidates": [{"id":"EV-B14#3","template":"B14","title":"Plant layoffs at Outboard Marine","region":"ON","params":[{"key":"severity","allowed":["minor","major"]}],"summary":"≤40 words"}],
  "maxEvents": 2,
  "anchorsDue": [{"id":"H-1979-12-13","title":"The budget subamendment vote","outcome":"code-computed: defeated 139–133","facts":["…"]}],
  "npcMoves": [{"npc_id":"npc_stevens","action":"policy_crusade","target":null,"note":"≤20 words"}],
  "gossip": [{"gossip_id":"G-20-3","about":"npc_x|pc_0","angle":"≤25 words (truth flag NOT sent)"}],
  "inboxSlots": [{"slot_id":"S-20-1","from_npc_id":"npc_f_whip_on","purpose":"≤20 words","reply_options":["R-call","R-ignore"]}],
  "commentaryVoices": [{"voice_id":"V-ledger-ed","outlet":"The National Ledger","stance":"Bay Street broadsheet","kind":"column"}],
  "outlets": ["O-ledger","O-reveil","O-local-ON-071"],
  "newNpcSlots": [{"slot_id":"N-20-1","role":"riding weekly reporter","constraints":"fictional; anglophone; Peterborough"}],
  "headlineBand": [5,8],
  "doorstepHint": "≤25 words of code facts for the one-line doorstep read"
}
```
Result: `WORLD_SCHEMA`. Code chooses NPC actions, gossip truth, inbox senders and anchor outcomes; the GM only picks events from `candidates` (at most `maxEvents`, params within `allowed`) and writes the words. Validation: every `candidate_id`, `npc_id`+`action`, `gossip_id`, `slot_id`, `anchor_id`, `voice_id`, `outlet_id` and `new_npcs.slot_id` must be in what was sent; counts and lengths per `LIMITS.world_turn`; `canon_updates` kept only if `source_event` names an event or anchor that happened this turn and the fact passes the imperative/meta lint. A missing item is filled from templates (`data/templates-text.json`).

### 5.5 `compact` — thread summary (M1a use only)

`ctx`: `{mode: "thread", thread: {id, channel, participants, transcript: [{who, text}]}}`. Result: `COMPACT_SCHEMA` with `chronicle` ≤ 80 words (the thread summary), `npc_impressions` for participants only, `dropped_note_ids` empty. Threads under 4 exchanges get a code template and no call (§11A.5).

## 6. The adapter (`engine/gm.js`)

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
- `RemoteGM`: fetch + SSE parse (`ReadableStream`, no library), heartbeat-tolerant, abortable; incremental extraction of the first string field (`reply` / `minister_reply`) for `onDelta`; final `validate(kind, result, payload)`; on any §3.3 trigger returns the `MockGM` answer with `desk: true`.
- `MockGM` (deterministic, offline): seeded by `hash`; the desk heuristic judge (length band, readability, keyword hits on `weekIssues`, riding name and `partyLine`, the anachronism list) returns a valid `JudgeResult` with `desk: true`, which code resolves at a fixed 0.5× that can never Flop or Backfire (§14.6); canned NPC lines from `data/canned-lines.json` by archetype, mood and intent; world turns from `data/templates-text.json`. Options for tests and sims: `{judgePolicy: (payload) => scoreVector | null, desk: false}` makes it return full (non-desk) results with those scores so personas can be simulated.
- Mode switch at runtime (Settings, or `?gm=desk|remote|mock` in the URL). `auto` = remote if `/session` and `/quota` answer, else desk.
- **Hold for GM:** the full envelope is snapshotted into `state.held[]` with the hours reserved; `gm.flushHeld()` judges held items when the ink returns, against the state they were written in (§14.6).

## 7. Validation (`engine/validate.js`)

`validate(kind, raw, payload) → { ok, value, errors: [], warnings: [], clamped: [] }` — hand-written (no Ajv, no `eval`; Workers forbid it). Steps: shape check against `OUTPUT_SCHEMAS[kind]` (types, enums, required, no extra keys); string/count limits from `LIMITS` (truncate and warn, never reject for length); ID membership against the payload's menus and lists (reject the item, or the whole result when a required ID is wrong); kind-specific fairness rules (§5.1); lints (`engine/lint.js`: anachronism by game date, real-person-near-misconduct) → warnings, and for remote results the server regenerates once before returning. `ok:false` only when the result cannot be used at all.

## 8. Effort, tokens and caching (server notes)

From `KIND_SETTINGS` in `engine/gm-schemas.js`: effort pinned at `medium` at the top level; kinds needing `low`/`high` set it with an effort-only mid-conversation system message (beta `mid-conversation-output-config-2026-07-01`). Model `claude-opus-5-5`, `thinking: {type: "adaptive"}`, structured outputs via `output_config.format` (no forced `tool_choice`; it 400s on Opus 5.5). `npc_turn` and `world_turn` enable the server-side refusal fallback (`server-side-fallback-2026-07-01`, `fallbacks: "default"`); `judge`/`qp_exchange` never fall back. Order: `system` = bible only (1-hour cache) → first user turn = `record` (1-hour cache breakpoint) → `recent` + `ctx` → mid-conversation `role:"system"` per-turn instructions. Fresh-input token budgets (estimated in `tests/content` at 4 chars per token; measured with `count_tokens` on the server): judge 4k, qp 5k, npc 4k, world 16k, compact 1.5k; bible ≤ 28k.

## 9. Change control

Any change to a shape here: bump `SCHEMA_VERSION` in `engine/gm-schemas.js`, update this file and the fixtures (`tests/fixtures/gm/`), and tell the server effort. The server rejects an envelope whose `schema` major version it does not know.
