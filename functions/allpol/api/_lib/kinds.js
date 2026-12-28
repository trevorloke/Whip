// The GM request kinds of DESIGN §13.2, with their API settings and per-turn instructions.
//
// effort:      per-kind effort. The top-level effort is pinned at "medium" for every
//              kind (a top-level change invalidates the cache); other levels are set
//              by an effort-only mid-conversation system message (§13.2). Today only
//              "low" is set that way: no kind raises the effort above the top level.
// maxTokens:   §14.3. minTokens: the smallest output budget worth calling with when
//              the remaining budget forces max_tokens down; below it the request is
//              refused with a desk-mode reply instead.
// fallbacks:   server-side refusal fallback. Never for the judge (§13.2, §13.8): another
//              model would silently change its calibration.
// liveText:    forward text deltas to the client (fields shown as they parse).
// submission:  max characters of player-written text the kind accepts (0 = none).
// rules:       optional; a rule book of the kind's own in place of BIBLE_TEXT (request.js).
// parts:       optional; the reply is made of texts that stand by themselves, so one that is
//              cut off, or that goes wrong in the middle, is used as far as it is whole (gm.js).
// checkData:   optional; extra checks on the client's data for this kind (throws HttpError).
// prepare:     optional; returns the data as it will be sent (e.g. the judged-length cut).
// postprocess: optional; code checks on a schema-valid output (DESIGN §13.5), returned
//              to the client beside the model's output.
import { checkJudgeData, cutToJudgedLength, judgeInstructions, checkJudgeOutput } from "./judge.js";
import { qp_exchange as qpInstructions } from "./prompts/kinds/qp_exchange.js";
import { npc_turn as npcInstructions } from "./prompts/kinds/npc_turn.js";
import { world_turn as worldInstructions } from "./prompts/kinds/world_turn.js";
import { compact as compactInstructions } from "./prompts/kinds/compact.js";
import { gm_answer as answerInstructions } from "./prompts/kinds/gm_answer.js";
import { TURN_BOOK } from "./turnbook.js";
import { JUDGE_SCHEMA, QP_SCHEMA, NPC_SCHEMA, NPC_GROUP_SCHEMA, WORLD_SCHEMA, COMPACT_SCHEMA, BIO_SCHEMA, GM_ANSWER_SCHEMA } from "./schemas.js";

export const DOC_KINDS = [
  "press_release", "speech", "caucus_remark", "letter", "op_ed", "memo", "news_story", "column",
  "convention_speech", "eulogy", "trial_defence", "cabinet_memo",
];

// ============================================================================
// The judge's instructions are the smoke slice's (judge.js, with the rubric and
// anchors in the bible). Question Period, conversations, the end of the week and
// compaction use the game's instructions (prompts/kinds/*.js, GM-CONTRACT §5).
// narrate and bio_check are not used by the M1a game and keep short drafts. All
// are fixed server-side text: nothing the client sends is interpolated into them
// except values checked against a closed list (doc_kind, stage, group) or plain
// integers.
// ============================================================================
export const KINDS = {
  judge: {
    effort: "medium",
    maxTokens: 6000,
    minTokens: 2500,
    fallbacks: false,
    liveText: false,
    submission: 8000,
    schema: () => JUDGE_SCHEMA,
    instructions: (d) => judgeInstructions(d),
    checkData: (data) => checkJudgeData(data),
    prepare: (data) => {
      // §13.5 #4: the judge never sees stats, traits or the biography, so its L1 is always empty.
      const { campaign_record, ...rest } = data;
      const docKind = rest.doc_kind || "press_release";
      const cut = cutToJudgedLength(rest.submission, docKind);
      return cut.cut ? { ...rest, submission: cut.text, judged_cut: cut.cap } : rest;
    },
    postprocess: (output, data, seen) => {
      const npcs = data.request && Array.isArray(data.request.npcs) ? data.request.npcs : [];
      const npcIds = npcs.map((n) => (n && typeof n === "object" ? n.id : n)).filter((x) => typeof x === "string");
      return checkJudgeOutput(output, { docKind: data.doc_kind || "press_release", lang: data.lang === "fr" ? "fr" : "en", seen, npcIds });
    },
  },
  qp_exchange: {
    effort: "medium",
    maxTokens: 6000,
    minTokens: 2500,
    fallbacks: false,
    liveText: true,
    submission: 1500,
    schema: () => QP_SCHEMA,
    instructions: (d) => qpInstructions(d),
  },
  npc_turn: {
    effort: "low",
    maxTokens: 3000,
    minTokens: 1000,
    fallbacks: true,
    liveText: true,
    submission: 2000,
    schema: (d) => (d.group ? NPC_GROUP_SCHEMA : NPC_SCHEMA),
    instructions: (d) => npcInstructions(d),
  },
  world_turn: {
    // The player waits for the whole of this reply. Low effort, sent as npc_turn sends it:
    // at medium the one live reply thought for two and a half minutes before its first word.
    effort: "low",
    // The reply at every word limit, with thinking, is about 5,700 tokens (WORLD_WORDS, 1,829
    // words). 10,000 are written in about 105 seconds, so nobody waits longer than two minutes.
    maxTokens: 10000,
    minTokens: 4500,
    // No second model: no live request has carried one, and the desk is ready with its own words.
    fallbacks: false,
    liveText: false,
    submission: 0,
    rules: TURN_BOOK,
    parts: true,
    schema: () => WORLD_SCHEMA,
    instructions: (d) => worldInstructions(d),
  },
  narrate: {
    effort: "low",
    maxTokens: 16000,
    minTokens: 2000,
    fallbacks: true,
    liveText: true,
    submission: 0,
    schema: () => null,
    instructions: () =>
      "Narrate the set piece in the request data. The outcome is already computed: report it, do not change it. " +
      "Write plain prose with [[RIDING:id]] markers for ridings named in the request data.",
  },
  compact: {
    effort: "low",
    maxTokens: 4000,
    minTokens: 1000,
    fallbacks: false,
    liveText: false,
    submission: 0,
    schema: () => COMPACT_SCHEMA,
    instructions: (d) => compactInstructions(d),
  },
  // Ask the GM: the player's question about their own game, answered from the state of
  // that game (the request data). Low effort and a small output keep it cheap; the
  // client allows a few a week and falls back to the desk's own answer.
  gm_answer: {
    effort: "low",
    maxTokens: 3000,
    minTokens: 900,
    fallbacks: true,
    liveText: true,
    submission: 1200,
    schema: () => GM_ANSWER_SCHEMA,
    instructions: (d) => answerInstructions(d),
  },
  bio_check: {
    effort: "low",
    maxTokens: 2000,
    minTokens: 800,
    fallbacks: false,
    liveText: false,
    submission: 4000,
    schema: () => BIO_SCHEMA,
    instructions: () =>
      "The player_document is the player's character biography. Return only flags for problems with it; return an empty list if there are none.",
  },
};

export const KIND_NAMES = Object.keys(KINDS);
