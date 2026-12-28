# The game master's prompts (server side)

The AllPol game master's per-turn instructions for the M1a request kinds, and the game-side bible parts. Contract: `allpol/GM-CONTRACT.md` §2 and §5; design: `allpol/DESIGN.md` §12.4–§13.9. Everything under `functions/` is compiled into the server (`_worker.js/index.js`) and is never uploaded as a static file, so no prompt text reaches a player's browser. The game client (`allpol/engine/gmreq.js`) sends only game data.

## What the server sends the model

- **System prompt (L0):** `../bible.js` `BIBLE_TEXT`, version `bible@0.5` (7 Dec writing-quality pass: three standing orders in section 1 (specific to what the player wrote, grounded in the state of play, English only), concrete feedback with `advice` in section 8.7, and the long-form newsroom rules in the tone part). It is the judge's rule book (sections 1–10) followed by four world sections that `allpol/tools/build-bible.mjs` generates from the bible parts here and `allpol/data/` (11. the newsroom, 12. the press, 13. the voices, 14. the cartoons; `world-sections.generated.js`). One string for every player and every kind but `world_turn`, so its 1-hour cache entries serve the whole site.
- **The rule book of the end of a turn:** `../turnbook.js` `TURN_BOOK`, version `turnbook@1.0`, for `world_turn` only: about 12 KB, and one string for every player too. It takes the rules that must never differ (real people, period and tone, the real newspapers) from `BIBLE_TEXT` as they stand there, and adds how a finished turn is written. It holds no fact pack: every fact that call may use is in its data.
- **Per-turn instruction:** a mid-conversation system message from `../kinds.js`. `judge` uses `../judge.js` `judgeInstructions`; `qp_exchange`, `npc_turn`, `world_turn` and `compact` use `kinds/*.js` here (re-exported as `KIND_INSTRUCTIONS` from `index.js`). `narrate` and `bio_check` are not used by M1a and keep short drafts in `../kinds.js`.
- **Output schemas:** `../schemas.js`. The judge's and Question Period's are the server's own (`QP_SCHEMA` is the judge's fields plus the exchange); the others are re-exported from `allpol/engine/gm-schemas.js`, the source the client validator also uses.

## Layout

| File | What |
|---|---|
| `index.js` | `BIBLE_VERSION`/`BIBLE_TEXT` (the server bible), `GAME_BIBLE_VERSION`/`GAME_BIBLE_TEXT` (the game-side bible, tests only), `KIND_INSTRUCTIONS`, and the schemas from `engine/gm-schemas.js` |
| `bible/01-role.js` … `06-exemplars.js` | Game-side bible parts: role and data tags, rules digest, the real-people rules (verbatim, DESIGN §12.4), tone and lexicon, the news-feed guide, the rubric and base rate, the calibration exemplars |
| `bible.generated.js` | **Generated** game-side bible (the content tests check it; the server does not send it, because its fact ids would clash with the judge's) |
| `world-sections.generated.js` | **Generated** sections 11–14 appended to the server bible |
| `kinds/*.js` | One function per kind, `(d) => string`, where `d` is the request body's `data`. It may interpolate only closed-list values (`request.docKind` checked against `GAME_DOC_KINDS`, `doc_kind` against `SERVER_DOC_KINDS`, `request.stage`, `group === true`) and integers. Never free text. |

Rebuild after any change to `bible/*.js` or the data it reads, then run the tests and rebuild the server bundle (from the repository root):

```
node allpol/tools/build-bible.mjs
(cd allpol && npm run test:content)
npm ci && npm run build:worker && npm test
```

Bump `BIBLE_VERSION` in `../bible.js` whenever the server bible's text changes (and `TURN_BOOK_VERSION` in `../turnbook.js` when the short one's does), and re-run the judge evals (owner approval; costs money) on any change to the bible, rubric, effort or model.

## Rules for editing

- The bible is one string shared by every player and every request. Never put per-player or per-request content, dates or randomness into it.
- Player text never reaches an instruction. It arrives only as data inside `<player_document source="player">`, and the bible tells the model it is an in-world document.
- The real-people rules are copied from DESIGN §12.4 word for word. If they change there, change `bible/03-real-people.js` to match; the test compares the two.
- New outlets, voices or facts go in `allpol/data/` (through `allpol/tools/build-play.mjs` and `allpol/tools/build-history.mjs`), then rebuild.
