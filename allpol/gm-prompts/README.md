# gm-prompts (temporary home)

The AllPol game master's prompts: the L0 world bible and the per-turn instructions for the M1a request kinds (`judge`, `qp_exchange`, `npc_turn`, `world_turn`, `compact`). Contract: `GM-CONTRACT.md` §2 and §5; design: `DESIGN.md` §12.4–§13.9.

**These belong on the server.** They live here only until the game and server branches merge. While they are here they are served statically and can be read by anyone. That is accepted for development and must be fixed before any public launch.

## Layout

| File | What |
|---|---|
| `index.js` | Exports `BIBLE_VERSION`, `BIBLE_TEXT`, `KIND_INSTRUCTIONS` and re-exports `OUTPUT_SCHEMAS`, `KIND_SETTINGS`, `SCHEMA_VERSION` from `../engine/gm-schemas.js` |
| `bible/01-role.js` … `06-exemplars.js` | Hand-written bible parts: role and data tags, rules digest, the real-people rules (verbatim, DESIGN §12.4), tone and lexicon, the news-feed guide, the rubric and base rate, and the calibration exemplars (3 per form per band) |
| `bible.generated.js` | **Generated** by `node tools/build-bible.mjs` from the parts above plus `data/` (fact pack, platforms, 62 core voice cards, the anchor digest, outlets and voices, cartoon scenes). Never edit it by hand. |
| `kinds/*.js` | One function per kind, `(d) => string`, where `d` is the request body's `data`. It may interpolate only closed-list values (`request.docKind` checked against `GAME_DOC_KINDS`, `doc_kind` against `SERVER_DOC_KINDS`, `request.stage`, `group === true`) and integers. Never free text. |

Rebuild after any change to `bible/*.js` or the data it reads, then run the content tests:

```
node tools/build-bible.mjs
node --test tests/content/
```

`tests/content` checks the following:
- the committed bible equals a fresh build;
- it stays at or under 28k estimated tokens (chars / 4);
- the §12.4 rules appear verbatim;
- `BIBLE_TEXT` is byte-identical across imports;
- every kind renders for the GM-CONTRACT examples within its fresh-input budget;
- no instruction echoes free text from the request.

Bump `BIBLE_VERSION` whenever the text changes, and re-run the judge evals (`evals/`, owner approval, costs money) on any change to the bible, rubric, effort or model.

## Merge recipe (server branch `allpol-api`)

1. Copy `gm-prompts/` into the server tree, for example as `functions/allpol/api/_lib/prompts/`, and copy `engine/gm-schemas.js` next to it. Fix the one relative import in `index.js` and in `kinds/*.js` (`../engine/gm-schemas.js` becomes `./gm-schemas.js` or equivalent).
2. Make `_lib/bible.js` a re-export:
   `export { BIBLE_VERSION, BIBLE_TEXT } from './prompts/index.js';`
3. In `_lib/kinds.js`, keep each kind's `effort`, `maxTokens`, `minTokens`, `fallbacks`, `liveText` and `submission`, and replace each `instructions` with `KIND_INSTRUCTIONS[kind]`. Point `schema` at `OUTPUT_SCHEMAS`.
   - `npc_turn` already handles `d.group`.
   - Kinds the server has that M1a does not (`narrate`, `bio_check`) keep their placeholders until CONTENT writes them.
4. Make `_lib/schemas.js` re-export from `gm-schemas.js` (GM-CONTRACT §10). Accept `GAME_DOC_KINDS` as the `doc_kind` list, or keep mapping with `DOC_KIND_TO_SERVER`.
5. Delete `allpol/gm-prompts/` from the static tree, and point `tests/content` at the server copy.
6. Re-run the token-count test with the real `count_tokens` endpoint (the chars / 4 estimate is only a guard).

## Rules for editing

- The bible is one string shared by every player and every request. Never put per-player or per-request content, dates or randomness into it.
- Player text never reaches an instruction. It arrives only as data inside `<player_document source="player">`, and the bible tells the model it is an in-world document.
- The real-people rules are copied from DESIGN §12.4 word for word. If they change there, change `bible/03-real-people.js` to match; the test compares the two.
- New outlets, voices or facts go in `data/` (through `tools/build-play.mjs` and `tools/build-history.mjs`), then rebuild the bible.
