# AllPol: the game-master contract (client ⇄ server ⇄ model)

Status: **v1.1, revised in Stage 1 (architect) to match `allpol-api/allpol/API.md`** (branch `allpol-api`, commit 4ca2235). Owner from Stage 2: ENGINE (`engine/gm.js`, `engine/gmreq.js`, `engine/validate.js`, `engine/gm-schemas.js`). CONTENT writes the prompts against it (`gm-prompts/`). **API.md wins on transport** (URLs, auth, body wrapper, SSE events, error codes); this file owns the **payload and result shapes**, which the server adopts at merge (§10 lists the differences today).

Sources: DESIGN.md §11A, §13 (split, kinds, schemas, scores to effects, fairness, injection, memory, cost), §14.1–14.6; API.md.

## 1. The rule

**Code owns every number. The GM returns judged scores and chosen fields; code validates them and turns them into effects.** The client never sends a prompt, a model name or a key. It sends game data; the server assembles the prompt from the bible and per-kind instructions, calls Claude, schema-checks the result and streams it back. The client validates again with `engine/validate.js` (same menus it sent), so a forged or broken reply cannot move a number outside its range.

## 2. Where the prompts live (temporary) and their module shape

**Done at the M1a checkpoint:** the prompts now live server-side in `functions/allpol/api/_lib/prompts/` (see its README); `allpol/gm-prompts/` is gone, the server's system prompt is `_lib/bible.js` (`bible@0.5`; for `world_turn` a short one of its own, `_lib/turnbook.js`), and the client sends only game data. The rest of this section is the original plan, kept for history.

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
- Body ≤ 64 KB. The `world_turn` ctx is about 8 KB, for a fast-forward as well; with the longest writing it may carry (9,000 characters of the player's own text) it stays under 20 KB, and tests assert it.
- `request.meta.hash` keys the **client-side** result store (`state.aiResults`): an identical resubmission in the same week returns the stored result with no call (DESIGN §13.5 rule 7; the server-side 30-day store is future work).

### 3.2 SSE stream (API.md)

Events, in order: `meta {request_id, kind, max_tokens, reserved_usd}` → `heartbeat {t}` every 5 s → `progress {phase: "thinking"|"writing"}` → optional `fallback {from, to}` → `delta {text}` (raw JSON text of the model's output, **live-text kinds only**: `qp_exchange`, `npc_turn`) → exactly one of `result` / `refusal` / `error` → `done {request_id, cost_usd, remaining_usd}`.
- `result {request_id, kind, stop_reason, valid, errors?, output, served_by, fallback_used, usage}`. `valid:false` ⇒ treat as a refusal. A `world_turn` that was cut off comes as a `result` too, with `partial: true` and `used_fields`: the texts that are whole are in it, the others are `""` (API.md, "A reply that is cut").
- `result`, `refusal` and `error` may also carry `refused_first`, and `error`, or a `result` that was cut off, may carry `upstream`: why the AI service refused, or stopped (API.md). They are for the owner to read in the browser's network record. The client ignores them and the game never shows them.
- **Live text.** `delta` carries raw JSON, not the field. `gm.js` runs an incremental extractor that finds the string value of `KIND_SETTINGS[kind].liveField` (`minister_reply`, `reply`) wherever it occurs in the stream, unescapes it as it arrives and calls `onDelta(textSoFar)`. Schemas put that field first, so it starts streaming at once.
- `refusal {category, discard_partial: true, desk_mode: true, hold_for_gm, message}` ⇒ discard shown delta text; judge/QP with `hold_for_gm` ⇒ offer "Hold for GM".
- `error {error, desk_mode: true, …}`; `max_tokens` and `too_slow` carry `refund_hours: true`.

### 3.3 Errors and desk mode

Any of these switches that request to **desk mode** (`MockGM`, §14.6) and records why in `gm.status().lastError`: network failure; HTTP `401` after one `/session` renewal; `403`, `404 not_found`, `429 *` (`budget_exhausted` empties the GM ink until `resets_at`), `503 not_configured`; SSE `refusal`, `error`, or `result.valid:false`; client validation failing twice in a row for the same request. One exception: a `world_turn` answered `429 request_in_flight` waits `retry_after_s` and asks again, for 45 seconds in all, because the server holds the lock of a call that the player left (API.md). Two minutes after the first request the game stops waiting for a `world_turn`, whatever holds it up. And a `world_turn` is asked only once: when its reply fails the client's validation, the desk's turn stands, because the player has waited long enough. Judge refusals never fall back to another model (§13.2); they go to desk mode plus "Hold for GM". The game never shows a wall: the week goes on at the desk.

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

Short card (≈60 tokens; judge reactions): `{id, name, real, party, role, region, voice: "≤20 words", stance: "≤15 words"}`.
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
The player's message itself is `data.submission` (≤ 120 words, ≤ 40 for a note, tag-stripped). `menus.intents` is code-filtered: `will_leak` only for fictional NPCs with Leaker/Gossip; `warmer` only once per meeting (§13.3). Deals are pre-filtered to ones the NPC's utility already accepts; an `offers_deal` triggers code's acceptance roll. The menu is the same for every position. The desk picks from it only what makes sense between the two (`makesSense` in `conversations.js`: a division is for a member, and a point in caucus or a word with the whip is a matter among people of one party); the server is not told of this. The item that came with a reply stays on the exchange (`item`), and the turn in review says what was offered or asked when it makes sense, and otherwise quotes the person. Result: `NPC_SCHEMA`; `reply` streamed; `perception` stored as what the NPC believes, never as fact (§11.3). Validation: `intent` ∈ `menus.intents`, `deal.menu_id` ∈ `menus.deals`, `asks.menu_id` ∈ `menus.asks`; reply ≤ 180 words (≤ 40 for a note); the real-person lint (§13.6) on `reply`.
**Scrums** (M1a public channel) are one-to-one exchanges in a `scrum` thread: 2–3 Gallery reporters are present, code picks which one asks each round (round-robin by regard and beat), and each exchange is an ordinary `npc_turn` with that reporter's full card; `ctx.thread.present` lists the others for colour. Up to 3 exchanges; `will_leak` is never offered (it is all on the record). The mood picks the reporter's caricature expression in the UI.
Group rounds (`NPC_GROUP_SCHEMA`, `ctx.allowedSpeakers`) are fixed now and ship in M1b.

### 5.4 `world_turn` — end of the turn (a two-week turn, or a fast-forward of up to twelve weeks)

**The desk writes first, and whole.** `turn.js` resolves each week with the desk's words (kind `desk_turn` in `engine/gm.js`, `DESK_TURN_SCHEMA`: events, headlines, gossip, commentary, the summary, the wire; it never leaves the game), and `copydesk.js`, `newsdesk.js` and `press.js` make the papers, broadcasts, boards and letters of it. `engine/turnwords.js` then finishes the turn (`tellTurn`): what people did about the player and why (`state.lastWrap.people`, from `engine/deeds.js`), the summary, the private word. The game saves here. Only then is **one** request made, about all the weeks of the turn: `askTurn` builds it from the finished turn, and `layTurn` lays each text that comes back over the desk's, in its place. A text that does not come leaves the desk's words, so desk mode and live mode have the same shape and no screen has a gap; and no word that comes back changes what happened. A player who leaves while the request is running finds the desk's turn, whole.

`ctx` (built by `turnwords.js askTurn`; no id of the program's is in it):
```json
{
  "turn": {"weeks": [19, 20], "dates": "8 to 21 October 1979", "house": "sitting",
           "seats": "Progressive Conservative 136, Liberal 114, …; 142 for a majority; the government is Progressive Conservative, the Prime Minister Joe Clark"},
  "you": {"name": "Peg Hollis, the member for Peterborough", "called": "Mrs. Hollis", "he_or_she": "she",
          "turning_point": ["≤2, and only on a turn that changed where the player stands: 'You lost Peterborough in the general election, by 542 votes. …'"],
          "hours_went_to": ["≤6: 'the constituency clinic'"],
          "moved": ["≤5: 'your standing at home: 56 to 61 (your press release; the doors)'"],
          "wrote": [{"what": "press release", "title": "…", "text": ["the player's whole text, in paragraphs; ≤3 pieces and ≤9,000 characters in all"], "quotes": ["sentences of it that can be printed"],
                     "landed": "well; printed by The Globe and Mail", "strongest": "…", "weakest": "…", "private": "true for a piece no paper may print (a caucus speech, a letter)"}],
          "seen_doing": ["≤3 lines of the live record: 'asked the Minister of Finance in Question Period … The Minister had an answer ready.'"]},
  "people": [{"slot": "person_1", "name": "…", "he_or_she": "he", "who": "president of the union local at …", "card": "traits; voice; a sample of the voice", "wants": "…",
              "did": "code's words: what this person did about the player", "because": ["≤4 reasons, from the record: what this person said or wrote comes before what the player did"], "about": "the matter, or absent", "real": "true for a real person", "see": "story_2 when the deed is in that paper, reply_1 when it is that answer"}],
  "advice": {"due": true, "still_open": ["≤6, each still possible in the next turn: requests, promises, a vote that is coming"], "can_do": ["what the game offers next turn"]},
  "letter": {"from": "…", "he_or_she": "he", "who": "…", "card": "…", "purpose": "≤20 words", "facts": ["what he means to say: …", "he left word before, and you never called back (when it is so)", "≤3 things from the past"], "you_can": ["call back", "leave it"]},
  "replies": [{"slot": "reply_1", "name": "…", "he_or_she": "he", "who": "…", "card": "…", "title": "…", "post": "the player's own post on a board", "before": ["≤2: what others answered before, or absent"]}],
  "stories": [{"slot": "story_1", "paper": "The Globe and Mail", "slant": "…", "by": "…", "date": "Saturday 20 October 1979", "headline": "only when the paper took the player's piece up before and the player has read of it under this headline: it stays, and no headline is asked for", "subject": "…", "facts": ["≤8: the only facts the story may use"], "quotes": ["≤4 of the player's own sentences, when the story is about the player; first the line the paper chose"]}],
  "column": {"by": "…", "paper": "Le Devoir", "stance": "…", "voice": "…", "subject": "…", "facts": ["≤6"]},
  "world": {"facts": ["≤4: what the institutions and the calendar did this turn"]}
}
```
`people` holds at most five, `stories` at most three, `replies` at most one; `letter`, `replies`, `column` and `world` are absent when there is nothing to ask for. Code chooses the people, the pages, the subjects and every fact; the GM writes the words. `story_1` is the player's own act when a paper leads on it (behind only a very big event); the others are the turn's biggest events, never two on one subject. A matter that was written up in the last two turns (`state.press.told`) gives way to one that was not, and the riding paper's own small news comes last, never with a deed of the player's that the record does not hold. The column takes a matter that neither a story nor the desk's two other columnists have.

The answer on a board is the last one there, because each of them takes up the words of the one before; what "What they did about it" quotes from a board is what stands on that board. In the same way the line that a paper is said to have used is the one its story opens on.

What a piece of the player's is about is what its own words say (`applause.js issueInWords`), not the subject that the aide suggested for it. Its story gets the facts of that matter; when the words name none, it gets who the minister is that the piece calls on. A death brings no polls and no party lines.

Result: `WORLD_SCHEMA` (schema 1.4): one flat object of 20 plain texts, each a slot above, in the order of their worth to the player, with a word limit each (`WORLD_WORDS`):

| Field | Words | Where the player reads it |
|---|---|---|
| `week_summary` | 80 | the top of the turn in review |
| `person_1` … `person_5` | 60 each | "What they did about it" in the turn in review |
| `gm_advice` | 120 | the private word |
| `letter_subject`, `letter_body` | 8, 80 | the letter that opens the next turn's tray |
| `reply_1` | 50 | the last answer to the player's own post on a board |
| `story_1_headline`, `_deck`, `_body` | 12, 25, 400 | the first story: the front page of its paper |
| `column` | 200 | the columnist, in the paper and the Commentariat |
| `story_2_headline`, `_deck`, `_body` | 12, 25, 280 | the second story |
| `story_3_headline`, `_body` | 12, 180 | the third |
| `world_desk` | 45 | the line from the wire |

That is 1,829 words at most. The server asks only for the fields that `ctx` has a slot for (`worldFields(request)` in `engine/gm-schemas.js`, the same function the validator uses), and the others are `""`. There is no list and no object inside the reply, for two reasons. The live service refuses a schema whose compiled form is too large, and refused the old one every time; `functions-test/schema-guard.mjs` holds the sizes it has accepted. And a flat object that is cut off is still whole up to the last text that ended.

Validation (`validate.js turnRules`): a text is taken as not written, and the desk's words stand, when it was not asked for, when it speaks of things outside the game's world, when it puts a word of wrongdoing or private life within twelve words of a real person's name or of an office ("the minister"), or a word of illness within six words of a real name, except in the story of a death that the game knows (`lint.js HARD_MISCONDUCT`, `ILLNESS`; a word that the player used is no exception, and a list knows only the usual words, so the instructions remain the guard), when a headline has no story or a letter only a subject. A text over its limit is cut at the end of a sentence once it is a fifth over; a headline or a subject that long is dropped, and the story or the letter runs under the game's own. A person's text is used only when it opens with that person's name. A dateline at the head of a story, the column or the wire ("OTTAWA (CP) -- ") is taken off: the page of a paper sets one itself (`ui/news/issues.js`), and only where the piece has none. The reply fails as a whole only when nothing in it can be used.

**What the game master no longer writes at the end of a turn** is the desk's: the event of the week, the other headlines and stories, the broadcasts, the gossip, the letters to the editor and callers, the posts on the boards, the exchanges of the live scenes (`engine/lines.js` builds them from the week's issues, figures and the player's record, and keeps a no-repeat memory in `state.live.said`), the staff's replies sent while the player was away (`aides.js`), and the line at the doorstep.

**Live scenes (7 Dec gaps):** the `liveScenes` lines (`engine/live.js liveLines`) ride in the `judge`, `qp_exchange` and `npc_turn` ctx (≤ 6 lines; private plans are left out of `npc_turn`). The end of a turn takes what the player did in public from the same record (`you.seen_doing`, `you.turning_point`), over all the weeks it covers.

### 5.5 `compact` — thread summary (M1a use only)

`ctx`: `{mode: "thread", thread: {id, channel, participants, transcript: [{who, text}]}}`. Result: `COMPACT_SCHEMA` with `chronicle` ≤ 80 words (the thread summary), `npc_impressions` for participants only, `dropped_note_ids` empty. Threads under 4 exchanges get a code template and no call (§11A.5).

### 5.6 `gm_answer` — Ask the GM (live)

The player's question about their own game is `data.submission` (≤ 1200 characters). `ctx` (gmreq.js `answerCtx`): `{context, position, week, phase, sheet: ["Whip 24 of 100", …], hours, standings, poll, sitting, playerActs, liveScenes, institutions (≤ 8 lines, `engine/institutions.js institutionLines`), races, campaign, byElections, votesDue, promises, hints, people: [short cards with a regard word, for people named in the question], deskNotes: [the desk's own answer lines: how the game works on the points the question touches]}`. Result: `GM_ANSWER_SCHEMA` `{answer, next_steps[]}` (`answer` streamed; ≤ 420 words; ≤ 4 steps of ≤ 45 words). The client allows `LIMITS.gm_answer.perWeek` live answers a week and falls back to the desk's answer (`engine/askgm.js`) when the GM is away, refuses or the allowance is used; `Game.askGm(text)` is the one entry point.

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
- `MockGM` (deterministic, offline): seeded by `hash`; the desk heuristic judge (length band, readability, keyword hits on `weekIssues`, riding name and `partyLine`, the anachronism list) returns a valid `JudgeResult` with `desk: true`, which code resolves at a fixed 0.5× that can never Flop or Backfire (§14.6); canned NPC lines from `data/canned-lines.json` by archetype, mood and intent; the desk's whole end of a turn (`desk_turn`, §5.4) from `data/templates-text.json` and the week's facts; and `""` for every text of a `world_turn`, whose words the desk has already written. Options for tests and sims: `{judgePolicy: (payload) => scoreVector | null, desk: false}` makes it return full (non-desk) results with those scores so personas can be simulated.
- Mode switch at runtime (Settings, or `?gm=desk|remote|mock` in the URL). `auto` = remote if `GET /health` says `ok` and `/session` answers, else desk (re-checked every 5 minutes while in desk mode).
- **Hold for GM:** the full envelope is snapshotted into `state.held[]` with the hours reserved; `gm.flushHeld()` judges held items when the ink returns, against the state they were written in (§14.6).

## 7. Validation (`engine/validate.js`)

`validate(kind, raw, payload) → { ok, value, errors: [], warnings: [], clamped: [] }` — hand-written (no Ajv, no `eval`; Workers forbid it). Steps: shape check against `OUTPUT_SCHEMAS[kind]` (types, enums, required, no extra keys); string/count limits from `LIMITS` (truncate and warn, never reject for length); ID membership against the payload's menus and lists (reject the item, or the whole result when a required ID is wrong); kind-specific fairness rules (§5.1); lints (`engine/lint.js`: anachronism by game date, real-person-near-misconduct) → warnings, and for remote results the server regenerates once before returning. `ok:false` only when the result cannot be used at all.

## 8. Effort, tokens and caching (server notes)

From `KIND_SETTINGS` in `engine/gm-schemas.js`: effort pinned at `medium` at the top level; kinds needing `low` set it with an effort-only mid-conversation system message (beta `mid-conversation-output-config-2026-07-01`); `world_turn` runs at `low`, because the player waits for the whole of it, and no kind goes above `medium`. Model `claude-opus-5-5`, `thinking: {type: "adaptive"}`, structured outputs via `output_config.format` (no forced `tool_choice`; it 400s on Opus 5.5). `npc_turn` and `gm_answer` enable the server-side refusal fallback (`server-side-fallback-2026-07-01`, naming Claude Opus 5; established players only, API.md); `judge`, `qp_exchange` and `world_turn` never fall back. A request refused with a 400 is sent once more in a plain form, without the schema, the fallback and the betas (API.md, "One plain retry"). Order: `system` = bible only (1-hour cache; `world_turn` has its own short rule book there, about 4,500 tokens, because every fact it may use is in its data) → first user turn = `record` (1-hour cache breakpoint) → `recent` + `ctx` → mid-conversation `role:"system"` per-turn instructions. Fresh-input token budgets (estimated in `tests/content` at 4 chars per token; measured with `count_tokens` on the server): judge 4k, qp 5k, npc 4k, world 5.5k, compact 1.5k; bible ≤ 28k. `max_tokens` for `world_turn` is 10,000: at the measured 95 tokens a second the longest wait is about 113 seconds, and the server's own clock stops a slower reply at 115 (API.md).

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

