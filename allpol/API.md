# AllPol game-master API

The server between the game and Claude (DESIGN §14). It is Cloudflare Pages
Functions in `functions/allpol/api/`, deployed with the site by the `whip` Pages
project; setup is in [`SETUP.md`](SETUP.md) §2–§3.

Base URL: `https://whip-4wt.pages.dev/allpol/api/v1`

The client sends **only game data**, never a prompt. The rule book ("bible") and
every per-turn instruction live on the server (`_lib/bible.js`, `_lib/turnbook.js`,
`_lib/kinds.js`, `_lib/judge.js`, `_lib/prompts/`). The bible (`bible@0.5`, about 81 KB:
the judge's rule book, sections 1–10, plus the world sections 11–14) and
the instructions for `judge`, `qp_exchange`, `npc_turn`, `world_turn` and
`compact` are real; `narrate` and `bio_check` (not used by the M1a game) keep
short drafts. `world_turn` is sent with a short rule book of its own
(`turnbook@1.0`, about 12 KB) in place of the bible. Client data is put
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
| `POST /art` | Bearer | Ask for a live picture of a place by enums ("Live art" below) |
| `GET /art/<key>` | none | The picture's bytes, cached for a year |

Anything else under `/allpol/api/` is `404 not_found`.

### POST /session

Body: empty, or `{"turnstile_token": "<token from the Turnstile widget>"}` (at
most 4 KB). Without a token in `Authorization`, creates a new anonymous player
(`201`); with a valid or recently expired (under 30 days) token, renews it for the
same player (`200`, no Turnstile check).

```json
{ "token": "v1.<payload>.<hmac>", "player_id": "p_…", "renewed": false,
  "tier": "new", "expires_at": "2026-12-12T…Z" }
```

Tokens are HMAC-SHA256 signed with `TOKEN_SECRET`, last 7 days, and carry only the
player id and timestamps. Send them as `Authorization: Bearer <token>`. New
players are limited to `SESSIONS_PER_IP_DAILY` per network per day
(`429 too_many_sessions`); a network is an IPv4 address or an IPv6 /64, stored
only as a keyed hash. Once the `TURNSTILE_SECRET` secret is set (SETUP.md §2.4),
a new player also needs a valid `turnstile_token`, checked with Cloudflare's
siteverify (`403 turnstile_failed` otherwise).

`tier` is `new` until the player's first session is `NEW_PLAYER_DAYS` days old
**and** the player has spent on `NEW_PLAYER_DAYS` different days; then
`established`.

### POST /gm/&lt;kind&gt;

Kinds (DESIGN §13.2):

| Kind | Output | Effort | Max output tokens | Live text | Fallback model |
|---|---|---|---|---|---|
| `judge` | JSON (judge schema) | medium | 6000 | no | never |
| `qp_exchange` | JSON (QP schema) | medium | 6000 | yes | never |
| `npc_turn` | JSON (NPC, or NPC group if `group: true`) | low | 3000 | yes | Opus 5* |
| `world_turn` | JSON (world schema: 20 plain texts) | low | 10000 | no | never |
| `narrate` | plain text | low | 16000 | yes | Opus 5* |
| `compact` | JSON (compaction schema) | low | 4000 | no | never |
| `bio_check` | JSON (`{flags}`) | low | 2000 | no | never |
| `gm_answer` | JSON (`{answer, next_steps}`): Ask the GM, a question about the player's own game | low | 3000 | yes | Opus 5* |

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

\* Established players only: `fallbacks: [{model: "claude-opus-5", max_tokens}]`
under the `server-side-fallback-2026-07-01` beta. DESIGN §13.2 names
`fallbacks: "default"`; the server names Claude Opus 5 instead, because "default"
may route a decline to Claude Opus 4.8, which does not accept the effort-only
mid-conversation system message these requests carry. New players get no
fallback (it would need a second attempt reserved out of $0.30): a refusal sends
them to desk mode.

Only these fields are accepted (`400 unknown_field` otherwise). `submission` is
required for `judge` (8000 characters), `qp_exchange` (1500), `npc_turn` (2000),
`bio_check` (4000) and `gm_answer` (1200), and refused for the others. Before anything is sent to
Claude it must pass the DESIGN §13.6 pre-filters, else `422` with one of
`submission_empty`, `submission_too_long`, `submission_not_enough_letters`,
`submission_repeated_characters`, `submission_repeated_text`. `doc_kind` is for
`judge` only. `lang` (`en` by default) is passed to the model: a French document
is graded in French.

**The judge** (`judge`, `bible@0.5`): `doc_kind` is one of `press_release`,
`speech`, `caucus_remark`, `letter`, `op_ed`, `memo`, `news_story`, `column`,
`convention_speech`, `eulogy`, `trial_defence`, `cabinet_memo` (default
`press_release`). The speaker goes in `request.context`, which the server checks
(`400 invalid_field` otherwise):

```json
"request": { "context": { "speaker": "Peg Hollis", "party": "PC", "riding": "Peterborough",
                          "province": "ON", "date": "1979-10-16", "role": "backbencher" } }
```

All fields optional; strings at most 80 characters; `party` one of `PC`, `LIB`,
`NDP`, `SC`; `date` a real date from 1979-05-22 to 1990-12-31. It travels to the
model as data, like everything else; the rubric (six dimensions 0–4, risk 0–4,
flags, band anchors and graded examples) is in the bible. A document longer than
its kind's judged length (press release 450 words; DESIGN §13.5 #5) is cut there
before it is sent. `request.npcs` (`[{id}]`) lists who may react; with none,
reactions are dropped.

**The end of a turn** (`world_turn`): the desk has written the whole turn before this
call is made, and the reply is laid over the desk's words, piece by piece. The reply
is one flat object of 20 plain texts, in the order of their worth to the player:
`week_summary`, `person_1` to `person_5`, `gm_advice`, `letter_subject`,
`letter_body`, `reply_1`, `story_1_headline`, `story_1_deck`, `story_1_body`,
`column`, `story_2_headline`, `story_2_deck`, `story_2_body`, `story_3_headline`,
`story_3_body`, `world_desk`. The names are slots: `request` says which person, paper,
letter or subject each one is for, and the server asks only for the slots it finds
there; the others come back as `""`. At its word limits (`WORLD_WORDS` in
`engine/gm-schemas.js`) the reply is 1,829 words. The schema has no list and no
object inside it, because the live service refuses a schema that is too large
("The compiled grammar is too large"): `functions-test/schema-guard.mjs` holds the
sizes it has accepted. Fast-forward (up to 12 weeks) uses the same request.

`campaign_record`, `recent` and `request` are free-form for now (the closed
schema per kind belongs in the shared `engine/validate.js`, not written yet), but
bounded: keys must be identifiers (`[A-Za-z0-9_.:#@-]`, at most 64 characters),
nesting at most 8 levels, at most 4000 values per field, and every string at most
4000 characters in `campaign_record` and 1500 in `recent` and `request`
(`422 data_string_too_long`, else `400 invalid_field`). For `narrate`, whose data
is an outcome the engine computed, strings in `recent` and `request` are at most
160 characters: ids, numbers and short labels. Every string has tag-like and
role-like tokens stripped, like the player's document.

The model is `claude-opus-5-5` (setting `MODEL`) with adaptive thinking, effort
pinned at `medium` at the top level and lowered for the `low` kinds by a
mid-conversation effort message, the bible (for `world_turn`, its own rule book) and
the campaign record behind 1-hour cache breakpoints, and structured outputs
(`output_config.format`) for the JSON kinds.

**One plain retry.** When Anthropic answers with HTTP 400 before the stream has
begun, the server sends the request once more in its plainest form. The model, the
bible, the campaign record, the data, the player's document, the instructions,
`max_tokens` and adaptive thinking stay. It goes without `output_config.format`,
without the fallback model, without the effort message and without any beta flag;
the kind's own effort goes to the top level. For the JSON kinds the instructions
end with a request for one JSON object and the schema. There is at most one such
retry, only for a 400, never once a message has started and never when the player
has left. A refused request costs nothing, and the reservation covers the retry.
Nothing guarantees the shape of a plain reply, so the server repairs it before the
usual schema check (`readPlain` in `_lib/schemas.js`): it reads past a code fence,
takes a reply out of an object that only wraps it, drops keys the schema does not
know and list items that do not fit, and fills a missing list with `[]`, a missing
nullable field with `null`, and a missing top-level text, or the deck or body of a
headline, with `""`. The `result` event and the log line carry
`repaired: {filled, dropped}`: how many fields were filled and how many list items
were dropped. Nothing is filled in when the reply has none of the schema's keys, or
when its main text is missing or empty (for `world_turn`, all four of `week_summary`,
`person_1`, `story_1_body` and `world_desk`): an empty turn would hide the desk's
fuller one. A reply that still fails is `valid: false`, as always.

**A reply that is cut.** The texts of `world_turn` stand by themselves, so a reply that
breaks off is used as far as it is whole, in both forms (`readWhole` in
`_lib/schemas.js`). That is so when it reaches `max_tokens`; when it goes wrong in the
middle (a quotation mark in a plain reply that was not escaped); when the stream itself
breaks in the middle (an error event such as `overloaded_error`, or a dropped line); and
when the service is slow and the server's own clock stops it, `REPLY_SECONDS` (115) after
the request came, so that nobody waits two minutes. A text counts as whole when its end
has come and the comma or bracket after it; every other text is `""`, and the desk's words
stand there. The `result` event is then `valid: true` with `partial: true` and
`used_fields` (how many texts came whole), and its `stop_reason` is `max_tokens`,
`end_turn`, `broken_off` or `too_slow`. The log line keeps what came (`max_tokens`,
`invalid_output`, `upstream_stream_error`, `upstream_connection`, `too_slow`). The call is
charged at its true cost; only when the stream broke, or the clock stopped it, is that
cost not known, and the reservation stands. When nothing is whole, the call ends as it
does for the other kinds.

**The response is `200 text/event-stream`.** Events, in order:

| Event | Data |
|---|---|
| `meta` | `{request_id, kind, max_tokens, reserved_usd}` |
| `heartbeat` | `{t}` every 5 s (`HEARTBEAT_SECONDS`) until `done` |
| `progress` | `{phase: "thinking" \| "writing"}` |
| `fallback` | `{from, to}` when the platform switched to the fallback model |
| `delta` | `{text}`: live text, for the "live text" kinds only |
| `result` | `{request_id, kind, stop_reason, valid, errors?, output, partial?, used_fields?, judgement?, served_by, fallback_used, usage, repaired?, upstream?, refused_first?}` |
| `refusal` | `{request_id, category, fallback_used, discard_partial: true, desk_mode: true, hold_for_gm, message, refused_first?}` |
| `error` | `{request_id, error, desk_mode: true, message, upstream?, refused_first?, …}` (see below) |
| `done` | `{request_id, cost_usd, remaining_usd}`, always last |

For a valid `judge` result, `judgement` is what the game would use: the code
checks of DESIGN §13.5 applied to `output` (which is passed through untouched).
A score above 2 whose evidence is `"none"` or not a quotation from the document
is capped at 2. A quotation is 3 to 25 words (40 for `rewrite.original`) found in
the document on word boundaries, with case, whitespace, curly quotes and dashes
normalised; parts joined by an ellipsis must each be at least 3 words or 12
characters and appear in document order, so a letter or scattered words never
count; a 4 with no
`standout_reason` becomes 3; reactions from people not in `request.npcs`, and a
`quotable` that is not a quotation, are dropped; `too_short` is added below the
kind's floor (press release 60 words); text fields are clipped to their word
limits. Each change is listed in `judgement.adjustments`. `judgement.scores` holds
`{score, model_score, evidence, quote_found}` per dimension, and
`judgement.effects_preview` the §13.4 mapping (Q with the press-release weights,
the flag caps, the outcome score for a starting attribute of 3 with no modifiers
or dice, the result band, multiplier and pickup chance; a release flagged
`defamatory_real_person` or `fabrication` is `spiked: true`, result `"Spiked"`,
multiplier 0 and pickup chance 0, since the party's lawyer stops it). It is a
preview: the engine (M0) computes real effects. The judge is never sent
`campaign_record` (DESIGN §13.5 #4: no stats, traits or biography); it is
dropped server-side for `judge`.

Exactly one of `result`, `refusal` or `error` comes before `done`. For JSON kinds
`output` is the parsed object; `valid: false` (with `errors`) means it failed the
server's schema check and the client should treat it like a refusal. On
`refusal` the client discards any `delta` text it showed. `hold_for_gm: true`
(judge, QP) means the document should wait for the next GM window rather than be
scored at the desk.

Stream `error` codes: `max_tokens` (with `refund_hours: true`), `too_slow` (the same,
from the server's clock, for `world_turn` only), `upstream_unavailable`,
`upstream_busy` (Anthropic 429/503/529), `upstream_error`, `internal`. All carry
`desk_mode: true`.

**Why Anthropic refused.** Two fields are for whoever reads the browser's network
record. The game never shows them. `refused_first` is there only when the first
form of the request was refused with a 400 and the plain form was sent: on
`result` it means that the plain form answered. `upstream` is on `error` when
Anthropic answered with an error, and on a `result` that an error event cut short; it is
about the last request sent. Each is
`{status, type, code, request_id, message?}`: the HTTP status, Anthropic's error
type, error code and request id, and its message with secrets and pieces of the
request cut out (see "No leakage"). `message` is there only for a refusal about the shape or
size of the request (400, 413). When the refusal is about the account (credit,
billing, usage or spend limits, an organization, a workspace, a key), only
`{status, type}` is sent.

### GET /budget

```json
{ "tier": "established", "remaining_usd": 9.42, "remaining_cents": 942,
  "caps": { "player_daily": {"limit_usd":10,"spent_usd":0.58,"remaining_usd":9.42,"resets_at":"…"},
            "player_monthly": {…}, "player_lifetime": {…} },
  "global_available": true,
  "requests": {"this_hour":3,"per_hour":120,"today":17,"per_day":400,"in_flight":0},
  "desk_mode": false }
```

New players see `new_player_daily` instead of `player_daily`. The site-wide
totals (daily, monthly, and the new-player pool) are not disclosed, only whether
any of them is used up (`global_available`).

### GET /health

`{ok, service, api_version, bible_version, configured: {anthropic_key, token_secret, kv, turnstile}}`;
`503` when the key, the token secret or KV is missing (for example on preview
deployments, which have no secrets). `turnstile` only reports whether new
sessions are checked; it does not affect `ok`. Beside `configured`,
`art: {live, gemini, openai, xai}` says whether live art is switched on and which
image provider keys are set; it does not affect `ok` either.

### POST /art and GET /art/&lt;key&gt; (live art)

Pictures that cannot be made ahead: the player's riding as a place, a host
venue, a trip destination, a news scene. Each is made once and served to every
player. Code: `functions/allpol/api/v1/art/[[key]].js` and `_lib/art/`.

**Request.** `POST /allpol/api/v1/art`, `Authorization: Bearer <token>`, body
exactly `{"kind": ..., "slots": {...}}` (at most 2 KB). Every slot value must be
one of the words in `_lib/art/vocab.js`; anything else (an unknown kind, a
missing or extra slot or top-level field, a value outside its list, a non-string)
is `400 bad_request`, and nothing is sent anywhere.

| kind | slots | made at |
|---|---|---|
| `riding_plate` | `region` (atlantic, quebec, ontario, toronto, prairie, alberta, bc, north) × `setting` (port, farm, mill_town, mining_town, suburb, downtown, northern, resort) × `season` (spring, summer, autumn, winter) × `variant` (1, 2) | 3:2, colour plate |
| `venue_plate` | `venue` (arena, ballroom, legion_hall, school_gym, hotel_suite, conference_hall) × `city_size` (town, city, metropolis) × `light` (day, night) × `season` | 2:1 (16:9 asked), empty of people, shown as a party duotone |
| `trip_postcard` | `destination` (one id per city on the Uplands board, plus `abroad`) × `season` | 3:2, colour plate |
| `wire_scene` | `scene` (33 figureless subjects) × `season` × `decade` (1970s, 1980s, 1990s, 2000s) | 3:2, greyscale wire photo |

About 1,400 pictures in all. No kind has a person in the foreground, because
nobody reviews a live picture. The prompt is the family's fixed prefix
(`_lib/art/style.js`) + sentences written in `vocab.js` + the fixed suffix:
no riding name, character name, party, slogan, headline, post or model output is
ever an input, and the client sends no party colour.

**Answer** (always `200` once the body is valid):

- `{"status": "ready", "url": "/allpol/api/v1/art/<key>"}`: the picture exists,
  or was made during this request.
- `{"status": "pending"}`: another request is making it now. Ask again later.
- `{"status": "drawn"}`: use the committed or drawn picture. The answer never
  says why (switched off, no key, a cap, every provider refused, retired).

`401` without a valid token: the client then makes no request at all.

**Flow.** key = first 32 hex of SHA-256 over the kind, the stably stringified
slots and `STYLE_VERSION`. Retired key → drawn (and the bytes are deleted).
Marker present → ready. `ART_LIVE` not `on`, a negative marker, no provider key,
or no room under a cap → drawn. Lock held → pending. Otherwise take the lock,
and for each provider row in turn reserve its flat price, call it, settle (to the
price or the reported usage if higher on success, to zero on a refusal or error).
The first picture is stored, then its marker; if every row fails, a 6-hour
negative marker stops retries. The generation is awaited in the request and also
passed to `waitUntil`, so a dropped connection does not lose a paid picture.

**Providers.** `_lib/art/providers.js` has one table, kind → ordered rows
`{provider, model, size or aspect, quality, format, priceMicros}`; a row is used
only when its key is set. Wire scenes: OpenAI, Gemini, xAI. Plates: Gemini,
OpenAI, xAI. Adapters are plain `fetch` with a 45 s timeout; the answer is decoded
from base64, sniffed (WebP, JPEG or PNG only) and refused over 1 MB. Model ids and
field names were taken from documentation summaries and are confirmed by the
owner's trial (SETUP.md §7).

**GET /allpol/api/v1/art/&lt;key&gt;.** The bytes with the sniffed
`Content-Type`, `X-Content-Type-Options: nosniff` and `Cache-Control: public,
max-age=31536000, immutable`. Unknown, malformed or retired keys are `404`.
Same origin as the game, so no third-party host is ever loaded by the page.

**KV keys** (namespace `ALLPOL_LIMITS`, beside the GM ledger, untouched by it):

| key | value | expiry |
|---|---|---|
| `art:i:<key>` | the bytes, metadata `{ct, p, t, b}` (type, provider, time, size) | none |
| `art:m:<key>` | marker `{ct, t, b}`, read on every POST | none |
| `art:x:<key>` | in-flight lock (request id) | 120 s |
| `art:n:<key>` | every provider failed | 6 h |
| `art:d:<key>` | retired by the owner | none |
| `as:<YYYY-MM-DD>:<ts>-<rid>` | site art spend entry, metadata `{u, s}` | 40 days |
| `ap:<pid>:<YYYY-MM-DD>:<ts>-<rid>` | the player's art entry, metadata `{u, s}` | 2 days |

**Caps** (wrangler.toml `[vars]`): `ART_DAILY_USD` (2.00), `ART_MONTHLY_USD`
(20.00), `ART_DAILY_IMAGES` (60, site-wide), `ART_PLAYER_DAILY_IMAGES` (6).
A request is admitted only if the most expensive available row still fits every
cap. Flat prices: OpenAI $0.06, Gemini $0.05, xAI $0.06 per picture.

## Errors (JSON responses)

Every error is `{"error": "<code>", "message": "…", …}`. A `429` carries
`Retry-After`, except `budget_exhausted` with `cap: "player_lifetime"`, which
never resets (`resets_at: null`).

| Status | Codes |
|---|---|
| 400 | `invalid_json`, `missing_data`, `unknown_field`, `invalid_field`, `unsupported_version` |
| 401 | `missing_token`, `invalid_token`, `expired_token` |
| 403 | `origin_not_allowed`, `turnstile_failed` |
| 404 | `not_found`, `unknown_kind` |
| 413 | `body_too_large` |
| 415 | `unsupported_media_type` |
| 422 | `submission_missing`, the `submission_*` pre-filter codes, `data_string_too_long` |
| 429 | `budget_exhausted`, `rate_limited`, `request_in_flight`, `too_many_sessions` |
| 503 | `not_configured` |
| 500 | `internal` (no details) |

`budget_exhausted` is the cap reply (DESIGN §14.6):

```json
{ "error": "budget_exhausted", "cap": "player_daily", "message": "Today's GM ink is used up. The week goes on at your desk.",
  "desk_mode": true, "hold_for_gm": false, "resets_at": "2026-12-06T00:00:00.000Z" }
```

`cap` is one of `new_player_daily`, `player_daily`, `player_monthly`,
`player_lifetime`, `global_daily`, `global_new_daily` (the new-player pool),
`global_monthly`. The game keeps running in desk mode. A refusal is remembered by
the server instance for a few minutes (rate limits up to 2, caps up to 10, never
past the reset), so repeating the call gets the same `429` without any storage
being touched.

`request_in_flight` means that this player's last call still runs. It carries
`retry_after_s: 5` and the `retry-after` header, and it is not remembered. The
server sees that a player has left when their stream closes, which takes a
heartbeat or two to show. It then stops the call and frees the lock (after 6 to
10 s in local runs), and the reservation of the lost call stays in the ledger.
For `world_turn` the game waits as told and asks again, for 45 s in all. Every
other kind goes to the desk at once.

The game has a clock of its own for `world_turn`: two minutes after it first asked, it
stops waiting, whatever holds the answer up (the last call, a slow service, a line that
went dead without a word), and the desk's words stand.

## Spend accounting

Every call is admitted in this order: the rate limits (`REQUESTS_PER_HOUR`,
`REQUESTS_PER_DAY`) and the caps, read-only, so a refused call writes nothing;
then the per-player in-flight lock (one GM call at a time per player); then the
same checks again under the lock. The server estimates the request's maximum
cost at `claude-opus-5-5` prices (input on the cache-read rate for the bible and
the 1-hour cache-write rate for the rest, output on the full `max_tokens`). For a
call with a refusal fallback the Claude Opus 5 attempt is reserved too: its whole
prompt at Opus 5's 1-hour cache-write rate ($10/M), the declined attempt's
partial text as input ($5/M) and its own `max_tokens` of output ($25/M). If that
does not fit in the smallest remaining cap, `max_tokens` (of both attempts) is
cut to what fits; below the kind's floor the call is refused with
`budget_exhausted`. The
reservation is written to KV before Claude is called and replaced with the actual
cost from `usage` (per attempt from `usage.iterations` when a fallback ran) when
the call ends. An upstream HTTP error before the stream starts costs nothing, so
a request that was refused and answered in its plain form is charged once;
anything else unexplained, including a player closing the tab mid-stream, keeps
the reservation.

Caps: the new-player daily cap until the player is established (see
`POST /session`), then the player daily cap; the player monthly and lifetime
caps; and three site-wide caps: the daily total (`GLOBAL_DAILY_USD`), the monthly
total (`GLOBAL_MONTHLY_USD`), and, for new players only, the new-player pool
(`GLOBAL_NEW_DAILY_USD`). Days and months are UTC.

### Bounds (how far the caps can be overshot)

KV has no atomic counters and is eventually consistent, so the design avoids
shared counters altogether: each request writes its own ledger key and totals are
sums over a prefix listing. Consequences:

- **No lost updates.** Two requests can never overwrite each other's spend.
- **Per player:** the in-flight lock makes requests from one player sequential
  within a Cloudflare location. A KV `list()` can lag writes by up to 60 s even
  where they were made, so each player also has a small "recent writes" key, read
  with `get()`, which the location that wrote it normally sees at once
  (Cloudflare says "usually", not always). A player hitting several locations at
  once (a deliberate attack; KV propagation takes up to about 60 s) could run up
  to *k* requests in parallel, overshooting a cap by at most (*k* − 1) × the
  largest single reservation (about $0.27 for `world_turn`, about $0.55 for `npc_turn`
  with its fallback; at most about $1.45, for `narrate` with its fallback and a full
  body of data) once per cap window.
- **Site-wide:** a location sees other locations' spend up to about 60 s late,
  plus up to 10 s of in-memory caching (`GLOBAL_CACHE_SECONDS`). The site-wide
  caps can be overshot by the spend admitted elsewhere in that window. Past days
  of the month are summed once, 15 minutes after midnight, and stored.
- **New sessions per network:** counted in KV and in each server instance's
  memory. Parallel requests that reach different instances or locations within
  about a minute can each pass, so a burst can create a few more players than
  `SESSIONS_PER_IP_DAILY`; Turnstile (once set) makes each one cost a solved
  challenge. An exact count needs a Durable Object.
- **Estimates:** input size is estimated at 3 bytes per token. Opus 5.5's
  tokenizer can give more tokens than that for dense JSON, French or non-Latin
  text; the reservation still covers it in practice, because all variable input is
  reserved at the 1-hour cache-write rate (twice the base rate) and output at the
  full `max_tokens`, and the 64 KB body cap limits the error. A cold bible cache
  costs one extra cache write (about $0.22 for a 28k-token bible, $0.04 for the rule
  book of `world_turn`) beyond the reservation. The plain form of a retried request
  does not share the cache of the first form, so its bible cache is cold more often.
- **Crashes:** a call that dies before settling leaves its reservation in the
  ledger (over-counts, never under-counts); a stale lock blocks that player for
  at most 10 minutes.

- **Live art:** the art caps use the same single-writer entries, summed over a
  `list()` that can lag up to 60 s; each server instance also merges its own
  writes of the last three minutes. Requests reaching other instances or
  locations inside that window can each pass, so a cap can be overshot by a few
  pictures (a few times $0.06) at most. Two requests for the same picture at
  different locations can both pass the write-then-verify lock and pay twice for
  one key; the second simply overwrites the first.

The Anthropic workspace spend limit is the hard backstop above all of this.

## Abuse controls and privacy

- **Origin:** non-GET requests (`POST /session`, `POST /gm/<kind>`) must carry
  an `Origin` of `ALLOWED_ORIGINS` (production: `https://whip-4wt.pages.dev`
  only; `ALLOW_LOCALHOST` is `"false"` in `wrangler.toml`). A foreign `Origin`,
  `Origin: null`, a preview subdomain, `localhost`, or **no `Origin` at all** is
  `403 origin_not_allowed`. Browsers always send `Origin` on a POST, including
  same-origin ones, so the site works. A `GET` with a foreign `Origin` is refused
  too; a `GET` with no `Origin` (`/health`, or `/budget` with a valid token) is
  answered, because it only reads. CORS headers are sent only to allowed
  origins. The origin lock stops other web pages from using a visitor's browser
  to call the API; it is not authentication, since a non-browser client can set
  any `Origin` header. Spending is bounded by the token, the per-network session
  limit, the caps and (before launch) Turnstile. For local development set
  `ALLOW_LOCALHOST=true` (in `.dev.vars`, or `--binding` as the tests do).
- **Size:** 64 KB per body, per-kind submission limits, pre-filters.
- **Rate:** one call in flight per player, per-hour and per-day request limits,
  new sessions per network per day (IPv6 counted per /64), Turnstile on new
  sessions once `TURNSTILE_SECRET` is set. Refused calls are checked with reads
  only and then answered from memory, so they cost almost no KV operations.
- **Data:** the free-form data fields are bounded and stripped (see
  `POST /gm/<kind>`), so the API can't be used as a general-purpose Claude
  endpoint by sending a task as "data".
- **No leakage:** the API key is only in the Anthropic client. An error message
  from Anthropic is never passed through as it came: `_lib/upstream.js` cuts out
  every secret, every stretch of the request of 20 characters or more, everything
  after a quotation that is not a single name, and every name or id from the
  game's data, and sends no message at all about the account (the tests check
  that a key, a piece of the prompt or a player's text echoed back by the upstream
  reaches neither the player nor the log). Prompts, the bible and the JSON schemas
  are not returned by any endpoint.
- **Live art upstream:** an image provider gets the composed prompt (fixed
  blocks and server-written sentences only) and size parameters, with
  `User-Agent: image-client/1.0` and no `Origin`, `Referer`, cookie or player id.
  Keys are read from secrets only and never logged or returned. One header is
  outside our control: Cloudflare adds `CF-Worker` (the zone's name) to every
  request a Worker makes, and a Worker cannot remove it; the Anthropic calls carry
  it too. Live art never calls the Anthropic API. Log lines are
  `{"evt":"allpol_art", kind, status, provider, tries}`: no prompt, no key.
- **Logging:** one JSON log line per GM call: request id, kind, a keyed hash of
  the player id, outcome, stop reason, model, token usage, cost, duration, and
  for `judge` the six scores and the number of flags. After a refusal by
  Anthropic: `upstream` and `refused_first` as above, with the cleaned message or,
  for an account matter, `about: "account"`; `form: "plain"` when the plain
  form was sent; and, when a JSON kind was answered in it, `repaired`. No player
  text, prompt or model output is logged or stored in KV.
- **Static site:** `functions/` and `node_modules/` are never served; nothing the
  site serves contains a key or a prompt (SETUP.md §3).

## Local development and tests

```bash
npm install
npm run test:api          # unit tests + end-to-end against a mock Anthropic server
```

The end-to-end tests start `wrangler pages dev` three times (ports 8791–8793)
with a fake key and a local mock of the Messages API and of Turnstile's siteverify
(`functions-test/mock-anthropic.mjs`); no real key or network is used. While
`_worker.js/` exists, `wrangler pages dev` runs the **bundle**, not
`functions/`: run `npm run build:worker` before testing a change, and commit
the bundle with it. `functions-test/bundle.test.mjs` fails when the bundle is out
of date.

The mock is strict: it checks every request against the documented rules of the
Messages API (`functions-test/api-rules.mjs`, each with its source) and answers
400 when one is broken. It also refuses, in the live service's own words, a reply
schema that is larger than those the live service has accepted
(`functions-test/schema-guard.mjs`; `schema-guard.test.mjs` checks every kind's schema
and the time its reply can take, without any call). Each test file ends by checking that
nothing was refused, because the plain retry would hide it. Marker words in the data make
the mock refuse (`MOCK_400_SCHEMA`, `MOCK_400_FALLBACKS`, `MOCK_400_ALL` and more) or cut
its reply (`MOCK_CUT_<n>` after n characters, `MOCK_CUT_IN_<field>` inside a field); see
the top of the file.

`npm run test:page` drives the unlinked smoke page (`/allpol/smoke/`) in
Chromium at 390 px against the same mock (port 8794): session, GM ink, one
judged release, and desk mode on a refusal, an invalid answer and an exhausted
budget. It needs Playwright (a local or global install) and Chromium or Chrome.
`npm test` runs both.

To run the server by hand, create `.dev.vars` (gitignored) in an editor with two
lines, `TOKEN_SECRET=<output of openssl rand -hex 32>`,
`ANTHROPIC_API_KEY=<a development key>` and `ALLOW_LOCALHOST=true`, then run
`npx wrangler pages dev .`.
Only ever use a development key there, never the production key, and never
commit the file.
