# AllPol game-master API

The server between the game and Claude (DESIGN §14). It is Cloudflare Pages
Functions in `functions/allpol/api/`, deployed with the site by the `whip` Pages
project; setup is in [`SETUP.md`](SETUP.md) §2–§3.

Base URL: `https://whip-4wt.pages.dev/allpol/api/v1`

The client sends **only game data**, never a prompt. The rule book ("bible") and
every per-turn instruction live on the server (`_lib/bible.js`, `_lib/kinds.js`;
both are placeholders today, marked `REAL PROMPTS GO HERE`). Client data is put
in user turns inside tags (`<campaign_record>`, `<recent_state>`,
`<request_data>`, `<player_document source="player">`) as escaped JSON, so it can
never close its tag or pose as an instruction.

## Endpoints

| Method and path | Auth | Purpose |
|---|---|---|
| `POST /session` | optional Bearer | Issue an anonymous player token, or renew the one sent |
| `POST /gm/<kind>` | Bearer | One game-master call, streamed as Server-Sent Events |
| `GET /budget` | Bearer | The player's remaining caps ("GM ink") |
| `GET /health` | none | Deployed and configured? Booleans only |

Anything else under `/allpol/api/` is `404 not_found`.

### POST /session

No body. Without a token, creates a new anonymous player (`201`); with a valid or
recently expired (under 30 days) token, renews it for the same player (`200`).

```json
{ "token": "v1.<payload>.<hmac>", "player_id": "p_…", "renewed": false,
  "tier": "new", "expires_at": "2026-12-12T…Z" }
```

Tokens are HMAC-SHA256 signed with `TOKEN_SECRET`, last 7 days, and carry only the
player id and timestamps. Send them as `Authorization: Bearer <token>`. New
players are limited to `SESSIONS_PER_IP_DAILY` per network address per day
(`429 too_many_sessions`); the address is stored only as a keyed hash.

### POST /gm/&lt;kind&gt;

Kinds (DESIGN §13.2):

| Kind | Output | Effort | Max output tokens | Live text | Fallback model |
|---|---|---|---|---|---|
| `judge` | JSON (judge schema) | medium | 6000 | no | never |
| `qp_exchange` | JSON (QP schema) | medium | 6000 | yes | never |
| `npc_turn` | JSON (NPC, or NPC group if `group: true`) | low | 3000 | yes | yes |
| `world_turn` | JSON (world schema) | high | 24000 | no | yes |
| `narrate` | plain text | low | 16000 | yes | yes |
| `compact` | JSON (compaction schema) | low | 4000 | no | never |
| `bio_check` | JSON (`{flags}`) | low | 2000 | no | never |

Body (`Content-Type: application/json`, at most 64 KB):

```json
{ "v": 1,
  "data": {
    "campaign_record": { },
    "recent": { },
    "request": { },
    "submission": "the player's document",
    "doc_kind": "press_release",
    "group": false,
    "lang": "en"
  } }
```

Only these fields are accepted (`400 unknown_field` otherwise). `submission` is
required for `judge` (8000 characters), `qp_exchange` (1500), `npc_turn` (2000)
and `bio_check` (4000), and refused for the others. Before anything is sent to
Claude it must pass the DESIGN §13.6 pre-filters, else `422` with one of
`submission_empty`, `submission_too_long`, `submission_not_enough_letters`,
`submission_repeated_characters`, `submission_repeated_text`. `doc_kind` is for
`judge` only.

The model is `claude-opus-5-5` (setting `MODEL`) with adaptive thinking, effort
pinned at `medium` at the top level and changed per kind by a mid-conversation
effort message, the bible and the campaign record behind 1-hour cache
breakpoints, and structured outputs (`output_config.format`) for the JSON kinds.

**The response is `200 text/event-stream`.** Events, in order:

| Event | Data |
|---|---|
| `meta` | `{request_id, kind, max_tokens, reserved_usd}` |
| `heartbeat` | `{t}` every 15 s (`HEARTBEAT_SECONDS`) until `done` |
| `progress` | `{phase: "thinking" \| "writing"}` |
| `fallback` | `{from, to}` when the platform switched model mid-request |
| `delta` | `{text}`: live text, for the "live text" kinds only |
| `result` | `{request_id, kind, stop_reason, valid, errors?, output, served_by, fallback_used, usage}` |
| `refusal` | `{request_id, category, fallback_used, discard_partial: true, desk_mode: true, hold_for_gm, message}` |
| `error` | `{request_id, error, desk_mode: true, message, …}` (see below) |
| `done` | `{request_id, cost_usd, remaining_usd}`, always last |

Exactly one of `result`, `refusal` or `error` comes before `done`. For JSON kinds
`output` is the parsed object; `valid: false` (with `errors`) means it failed the
server's schema check and the client should treat it like a refusal. On
`refusal` the client discards any `delta` text it showed. `hold_for_gm: true`
(judge, QP) means the document should wait for the next GM window rather than be
scored at the desk.

Stream `error` codes: `max_tokens` (with `refund_hours: true`),
`upstream_unavailable`, `upstream_busy` (Anthropic 429/503/529),
`upstream_error`, `internal`. All carry `desk_mode: true`.

### GET /budget

```json
{ "tier": "established", "remaining_usd": 9.42, "remaining_cents": 942,
  "caps": { "player_daily": {"limit_usd":10,"spent_usd":0.58,"remaining_usd":9.42,"resets_at":"…"},
            "player_monthly": {…}, "player_lifetime": {…} },
  "global_available": true,
  "requests": {"this_hour":3,"per_hour":120,"today":17,"per_day":400,"in_flight":false},
  "desk_mode": false }
```

New players see `new_player_daily` instead of `player_daily`. The site-wide
total is not disclosed, only whether any of it is left.

### GET /health

`{ok, service, api_version, bible_version, configured: {anthropic_key, token_secret, kv}}`;
`503` when anything is missing (for example on preview deployments, which have no
secrets).

## Errors (JSON responses)

Every error is `{"error": "<code>", "message": "…", …}`. A `429` carries
`Retry-After`.

| Status | Codes |
|---|---|
| 400 | `invalid_json`, `missing_data`, `unknown_field`, `invalid_field`, `unsupported_version` |
| 401 | `missing_token`, `invalid_token`, `expired_token` |
| 403 | `origin_not_allowed` |
| 404 | `not_found`, `unknown_kind` |
| 413 | `body_too_large` |
| 415 | `unsupported_media_type` |
| 422 | `submission_missing` and the `submission_*` pre-filter codes |
| 429 | `budget_exhausted`, `rate_limited`, `request_in_flight`, `too_many_sessions` |
| 503 | `not_configured` |
| 500 | `internal` (no details) |

`budget_exhausted` is the cap reply (DESIGN §14.6):

```json
{ "error": "budget_exhausted", "cap": "player_daily", "message": "Today's GM ink is used up. The week goes on at your desk.",
  "desk_mode": true, "hold_for_gm": false, "resets_at": "2026-12-06T00:00:00.000Z" }
```

`cap` is one of `new_player_daily`, `player_daily`, `player_monthly`,
`player_lifetime`, `global_daily`. The game keeps running in desk mode.

## Spend accounting

Every call is admitted in this order: the per-player in-flight lock (one GM call
at a time per player), the rate limits (`REQUESTS_PER_HOUR`, `REQUESTS_PER_DAY`),
then the caps. The server estimates the request's maximum cost at
`claude-opus-5-5` prices (input $4/M on the cache-read rate for the bible and the
1-hour cache-write rate for the rest, output $20/M on the full `max_tokens`). If
that does not fit in the smallest remaining cap, `max_tokens` is cut to what
fits; below the kind's floor the call is refused with `budget_exhausted`. The
reservation is written to KV before Claude is called and replaced with the actual
cost from `usage` (per attempt from `usage.iterations` when a fallback ran) when
the call ends. An upstream HTTP error before the stream starts costs nothing;
anything else unexplained, including a player closing the tab mid-stream, keeps
the reservation.

Caps: the new-player daily cap for the first `NEW_PLAYER_DAYS` days, then the
player daily cap; the player monthly and lifetime caps; and the site-wide daily
cap. Days and months are UTC.

### Bounds (how far the caps can be overshot)

KV has no atomic counters and is eventually consistent, so the design avoids
shared counters altogether: each request writes its own ledger key and totals are
sums over a prefix listing. Consequences:

- **No lost updates.** Two requests can never overwrite each other's spend.
- **Per player:** the in-flight lock makes requests from one player sequential
  within a Cloudflare location. A player hitting several locations at once (a
  deliberate attack; KV propagation takes up to about 60 s) could run up to *k*
  requests in parallel, overshooting a cap by at most (*k* − 1) × the largest
  single request (about $0.50 for `world_turn`) once per cap window.
- **Site-wide:** a location sees other locations' spend up to about 60 s late,
  plus up to 10 s of in-memory caching (`GLOBAL_CACHE_SECONDS`). The global cap
  can be overshot by the spend admitted elsewhere in that window.
- **Estimates:** input size is estimated at 3 bytes per token, which can
  undercount scripts other than Latin; the 64 KB body cap limits the error. A
  cold bible cache costs one extra cache write (about $0.22 for a 28k-token
  bible) beyond the reservation. A refusal fallback on another model is not
  reserved separately.
- **Crashes:** a call that dies before settling leaves its reservation in the
  ledger (over-counts, never under-counts); a stale lock blocks that player for
  at most 10 minutes.

The Anthropic workspace spend limit is the hard backstop above all of this.

## Abuse controls and privacy

- **Origin:** non-GET requests must come from `ALLOWED_ORIGINS` or (while
  `ALLOW_LOCALHOST` is true) `http://localhost`/`127.0.0.1`; any other `Origin`
  is refused on every method. CORS headers are sent only to allowed origins.
- **Size:** 64 KB per body, per-kind submission limits, pre-filters.
- **Rate:** one call in flight per player, per-hour and per-day request limits,
  new sessions per network address per day.
- **No leakage:** the API key is only in the Anthropic client; error messages
  from Anthropic are never passed through (the tests check that a key echoed
  back by the upstream never reaches the player). Prompts, the bible and the
  JSON schemas are not returned by any endpoint.
- **Logging:** one JSON log line per GM call: request id, kind, a keyed hash of
  the player id, outcome, stop reason, model, token usage, cost, duration, and
  for `judge` the six scores and the number of flags. No player text, prompt or
  model output is logged or stored in KV.
- **Static site:** `functions/` and `node_modules/` are never served; nothing the
  site serves contains a key or a prompt (SETUP.md §3).

## Local development and tests

```bash
npm install
npm run test:api          # unit tests + end-to-end against a mock Anthropic server
```

The end-to-end tests start `wrangler pages dev` twice (ports 8791 and 8792) with a
fake key and a local mock of the Messages API (`functions-test/mock-anthropic.mjs`);
no real key or network is used.

To run the server by hand, create `.dev.vars` (gitignored) in an editor with two
lines, `TOKEN_SECRET=<output of openssl rand -hex 32>` and
`ANTHROPIC_API_KEY=<a development key>`, then run `npx wrangler pages dev .`.
Only ever use a development key there, never the production key, and never
commit the file.
