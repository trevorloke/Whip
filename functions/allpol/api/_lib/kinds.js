// The GM request kinds of DESIGN §13.2, with their API settings and per-turn instructions.
//
// effort:      per-kind effort. The top-level effort is pinned at "medium" for every
//              kind (a top-level change invalidates the cache); other levels are set
//              by an effort-only mid-conversation system message (§13.2).
// maxTokens:   §14.3. minTokens: the smallest output budget worth calling with when
//              the remaining budget forces max_tokens down; below it the request is
//              refused with a desk-mode reply instead.
// fallbacks:   server-side refusal fallback. Never for the judge (§13.2, §13.8): another
//              model would silently change its calibration.
// liveText:    forward text deltas to the client (fields shown as they parse).
// submission:  max characters of player-written text the kind accepts (0 = none).
// checkData:   optional; extra checks on the client's data for this kind (throws HttpError).
// prepare:     optional; returns the data as it will be sent (e.g. the judged-length cut).
// postprocess: optional; code checks on a schema-valid output (DESIGN §13.5), returned
//              to the client beside the model's output.
import { checkJudgeData, cutToJudgedLength, judgeInstructions, checkJudgeOutput } from "./judge.js";
import { JUDGE_SCHEMA, QP_SCHEMA, NPC_SCHEMA, NPC_GROUP_SCHEMA, WORLD_SCHEMA, COMPACT_SCHEMA, BIO_SCHEMA } from "./schemas.js";

export const DOC_KINDS = [
  "press_release", "speech", "caucus_remark", "letter", "op_ed", "memo", "news_story", "column",
  "convention_speech", "eulogy", "trial_defence", "cabinet_memo",
];

// ============================================================================
// The judge's instructions are real (judge.js, with the rubric and anchors in
// the bible). The other kinds' instructions are still placeholders: REAL PROMPTS
// GO HERE. All are fixed server-side text: nothing the client sends is
// interpolated into them except values checked against a closed list (doc_kind)
// or plain integers.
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
    instructions: () =>
      "This is a Question Period exchange. The player_document is the player's question. " +
      "Write minister_reply first (at most 120 words, in the voice of the minister named in the request data), then judge the question as a JudgeResult " +
      "and set exchange_edge, speaker_intervention and clip_worthy.",
  },
  npc_turn: {
    effort: "low",
    maxTokens: 3000,
    minTokens: 1000,
    fallbacks: true,
    liveText: true,
    submission: 2000,
    schema: (d) => (d.group ? NPC_GROUP_SCHEMA : NPC_SCHEMA),
    instructions: (d) =>
      d.group
        ? "Play one round of the group conversation in the request data. Only NPCs in its speakers list may speak, at most 4, each reply at most 100 words. " +
          "Choose intents from the schema and deals or asks only from the menus in the request data. Perceptions at most 140 characters, written as what that NPC believes."
        : "Reply in character as the NPC in the request data (at most 180 words). The player_document is what the player just said or wrote. " +
          "Choose the intent from the schema and any deal or ask only from the menus in the request data. perception: at most 140 characters, what this NPC now believes.",
  },
  world_turn: {
    effort: "high",
    maxTokens: 24000,
    minTokens: 6000,
    fallbacks: true,
    liveText: false,
    submission: 0,
    schema: () => WORLD_SCHEMA,
    instructions: () =>
      "Run the end of the week described in the request data. Pick events only from its candidates (no more than its max_events) and set their parameters inside the ranges given. " +
      "5-8 headlines; at most 12 NPC moves, each from that NPC's menu; 3 inbox items; 3-6 commentary pieces from the voices listed; at most 5 canon updates, each citing an event id that happened; " +
      "at most 2 new NPCs, only for the open slots listed. week_summary at most 150 words.",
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
    instructions: () =>
      "Compact the notes in the request data into a chronicle of at most 400 words and NPC impressions of at most 200 characters each. " +
      "List the ids of notes the chronicle now covers in dropped_note_ids.",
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
