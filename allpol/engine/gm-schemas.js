// AllPol GM output schemas and limits (DESIGN §13.3, GM-CONTRACT.md).
//
// Single source of truth shared by:
//   - engine/validate.js (browser and server re-validation, clamping, ID checks)
//   - gm-prompts/* (passed to the API as output_config.format)
//   - the server branch (allpol-api), which imports this file unchanged.
//
// Structured-output rules (Claude API, verified against the claude-api reference, Dec 2026):
//   supported: object/array/string/integer/number/boolean/null, enum, const, anyOf, allOf, $ref/$defs,
//              additionalProperties:false (required on every object);
//   NOT supported: minLength/maxLength, minimum/maximum, complex array constraints (minItems/maxItems),
//              recursive schemas.
// So every length/count/range below lives in LIMITS and is enforced in code (validate.js), never in the schema.
// Every property is listed in `required`; optional values use anyOf [..., {type:'null'}].
//
// Owner after Stage 1: ENGINE. Any change bumps SCHEMA_VERSION and must be mirrored in GM-CONTRACT.md.

export const SCHEMA_VERSION = 'allpol-gm-schemas@1.3.0';
// 1.3.0 (7 Dec gaps): `scene_lines` in the world turn (the game master writes the live scenes' exchanges: next
//        week's Question Period and the night's leaders' debate, in code-chosen slots); the `gm_answer` kind
//        (Ask the GM, live).
// 1.2.0 (owner feedback 7 Dec, writing quality): the judge's `advice`; a headline carries its `deck` and its
//        story `body`; `broadcasts` (a newscast as segments, with code-owned graphics by id); `forum_posts`
//        (NPC posts in code-chosen slots); `gm_advice` (a private word from the GM's desk). Longer word limits.
// 1.1.0 (Stage 1 revision): commentary kind 'callin' (radio phone-in callers, for the news feed);
//        KIND_SETTINGS.path follows allpol-api/API.md (POST /gm/<kind>); SERVER_DOC_KINDS + DOC_KIND_TO_SERVER.

// ---------------------------------------------------------------- enums
export const SCORE = { type: 'integer', enum: [0, 1, 2, 3, 4] };
export const RUBRIC_DIMS = ['clarity', 'message', 'relevance', 'persuasion', 'audience_fit', 'authenticity'];
export const JUDGE_FLAGS = [
  'off_party_line', 'attacks_own_leader', 'factual_error', 'anachronism', 'unparliamentary',
  'defamatory_real_person', 'offensive', 'meta_tampering', 'too_short', 'plagiarised_or_generic',
  'local_hook', 'crosses_floor_signal', 'fabrication', 'burns_source',
];
export const NPC_INTENTS = ['no_change', 'warmer', 'cooler', 'wants_something', 'offers_deal', 'refuses', 'ends_meeting', 'will_leak'];
export const MOODS = ['friendly', 'neutral', 'guarded', 'hostile'];
export const EDGE = ['player', 'even', 'minister'];
export const SPEAKER = ['none', 'order', 'withdraw'];
export const COMMENTARY_KINDS = ['column', 'mp_statement', 'letter', 'cartoon', 'callin'];
export const SEGMENT_KINDS = ['open', 'report', 'graphic', 'interview', 'panel', 'close'];
export const LANGS = ['en', 'fr'];

const str = { type: 'string' };
const nullable = (s) => ({ anyOf: [s, { type: 'null' }] });
const obj = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const arr = (items) => ({ type: 'array', items });

// ---------------------------------------------------------------- judge
const dimScore = obj({ score: SCORE, evidence: str });

export const JUDGE_PROPS = {
  kind_echo: str,
  lang: { type: 'string', enum: LANGS },
  scores: obj(Object.fromEntries(RUBRIC_DIMS.map((d) => [d, dimScore]))),
  risk: { type: 'integer', enum: [0, 1, 2, 3] },
  french_quality: nullable(SCORE),
  flags: arr({ type: 'string', enum: JUDGE_FLAGS }),
  factual_errors: arr(obj({ claim: str, fact_pack_id: nullable(str) })),
  weakest_point: str,
  strongest_point: str,
  standout_reason: nullable(str),
  topics: arr(str),
  reactions: arr(obj({ npc_id: str, line: str })),
  quotable: nullable(str),
  headline_if_picked_up: nullable(str),
  advice: arr(str),
};
export const JUDGE_SCHEMA = obj(JUDGE_PROPS);

// ---------------------------------------------------------------- qp_exchange
// minister_reply comes FIRST so the client can stream it as it parses (§13.2).
export const QP_SCHEMA = obj({
  minister_reply: str,
  minister_npc_id: str,
  ...JUDGE_PROPS,
  exchange_edge: { type: 'string', enum: EDGE },
  speaker_intervention: { type: 'string', enum: SPEAKER },
  clip_worthy: { type: 'boolean' },
});

// ---------------------------------------------------------------- npc_turn (one-to-one)
// reply comes FIRST so it can be streamed.
const menuPick = nullable(obj({ menu_id: str, terms_text: nullable(str) }));
export const NPC_SCHEMA = obj({
  reply: str,
  intent: { type: 'string', enum: NPC_INTENTS },
  deal: menuPick,
  asks: nullable(obj({ menu_id: str })),
  perception: nullable(str),
  mood: { type: 'string', enum: MOODS },
});

// npc_turn (group round, §11A.3). Not used in M1a (group threads ship in M1b) but fixed now.
export const NPC_GROUP_SCHEMA = obj({
  replies: arr(obj({ npc_id: str, reply: str, intent: { type: 'string', enum: NPC_INTENTS }, mood: { type: 'string', enum: MOODS } })),
  deal: menuPick,
  asks: nullable(obj({ menu_id: str })),
  perceptions: arr(obj({ npc_id: str, perception: str })),
});

// ---------------------------------------------------------------- world_turn
// params are a flat list of key/value strings (no free-form objects allowed by structured outputs);
// code checks every key against the candidate's declared param ranges.
const kv = obj({ key: str, value: str });
export const WORLD_SCHEMA = obj({
  events: arr(obj({ candidate_id: str, params: arr(kv), text: str })),
  headlines: arr(obj({ outlet_id: str, text: str, topic: str, deck: str, body: str })),
  npc_moves: arr(obj({ npc_id: str, action: str, target: nullable(str), public_text: str })),
  inbox: arr(obj({ slot_id: str, from_npc_id: str, subject: str, body: str, reply_options: arr(str) })),
  gossip: arr(obj({ gossip_id: str, text: str })),
  anchor_narration: arr(obj({ anchor_id: str, text: str })),
  world_desk: str,
  commentary: arr(obj({ voice_id: str, kind: { type: 'string', enum: COMMENTARY_KINDS }, text: str })),
  doorstep: str,
  week_summary: str,
  canon_updates: arr(obj({ fact: str, source_event: str })),
  new_npcs: arr(obj({ slot_id: str, name: str, hook: str })),
  broadcasts: arr(obj({ outlet_id: str, segments: arr(obj({ kind: { type: 'string', enum: SEGMENT_KINDS }, title: str, speaker: str, text: str, graphic_id: nullable(str) })) })),
  forum_posts: arr(obj({ slot_id: str, text: str })),
  gm_advice: nullable(str),
  // the live scenes, written: for a Question Period slot `text` is the question and `reply` the minister's answer;
  // for a debate slot `text` is what that leader said and did in the round and `reply` is null
  scene_lines: arr(obj({ slot_id: str, text: str, reply: nullable(str) })),
});

// ---------------------------------------------------------------- compact
export const COMPACT_SCHEMA = obj({
  chronicle: str,
  npc_impressions: arr(obj({ npc_id: str, impression: str })),
  dropped_note_ids: arr(str),
});

// ---------------------------------------------------------------- gm_answer (Ask the GM, live)
// `answer` first so it streams to the player as it is written.
export const GM_ANSWER_SCHEMA = obj({
  answer: str,
  next_steps: arr(str),
});

export const OUTPUT_SCHEMAS = {
  gm_answer: GM_ANSWER_SCHEMA,
  judge: JUDGE_SCHEMA,
  qp_exchange: QP_SCHEMA,
  npc_turn: NPC_SCHEMA,
  npc_group: NPC_GROUP_SCHEMA,
  world_turn: WORLD_SCHEMA,
  compact: COMPACT_SCHEMA,
};

// ---------------------------------------------------------------- limits (enforced in code)
// words: truncate at N words; chars: truncate at N characters; count: keep first N (or reject, see validate.js).
export const LIMITS = {
  judge: {
    evidenceWords: 25, weakestWords: 70, strongestWords: 60, standoutWords: 40,
    reactions: { count: 3, lineWords: 45 }, quotableWords: 25, headlineWords: 12,
    topics: 6, factualErrors: 5, flags: 14, advice: { count: 3, words: 40 },
  },
  qp_exchange: { ministerReplyWords: 170 },
  npc_turn: { replyWords: 260, perceptionChars: 140, termsWords: 40, noteReplyWords: 60 },
  npc_group: { replies: 5, replyWords: 140, perceptionChars: 140 },
  world_turn: {
    eventTextWords: 160, headlines: [6, 16], headlineWords: 14, deckWords: 30, bodyWords: 420, npcMoves: 12, npcMoveWords: 60,
    inbox: 3, inboxBodyWords: 170, gossip: 6, gossipWords: 80, worldDeskWords: 220,
    commentary: [4, 9], commentaryWords: 240, captionWords: 20, doorstepWords: 40, weekSummaryWords: 220,
    canonUpdates: 5, canonWords: 30, newNpcs: 2, newNpcHookWords: 30, anchorNarrationWords: 320,
    broadcasts: 3, segments: 9, segmentWords: 170, segmentTitleWords: 12, forumPosts: 36, forumPostWords: 110, adviceWords: 180,
    sceneLines: 20, sceneTextWords: 110, sceneReplyWords: 130,
  },
  compact: { chronicleWords: 400, threadChronicleWords: 80, impressionChars: 200 },
  // Ask the GM: the question is at most questionChars; perWeek live answers a week (the desk answers after that)
  gm_answer: { answerWords: 420, steps: 4, stepWords: 45, questionChars: 1200, perWeek: 4 },
  // player-text pre-filters (§13.6)
  submission: { maxChars: 8000, minLetterRatio: 0.4, maxBodyBytes: 65536 },
  message: { maxWords: 120, noteMaxWords: 40 },
};

// max_tokens per kind (§14.3) and effort per kind (§13.2), for the server.
// path: the endpoint under /allpol/api/v1 (allpol-api/API.md: POST /gm/<kind>).
export const KIND_SETTINGS = {
  judge: { effort: 'medium', maxTokens: 6000, fallback: false, liveField: null, path: 'gm/judge' },
  qp_exchange: { effort: 'medium', maxTokens: 6000, fallback: false, liveField: 'minister_reply', path: 'gm/qp_exchange' },
  npc_turn: { effort: 'low', maxTokens: 3000, fallback: true, liveField: 'reply', path: 'gm/npc_turn' },
  world_turn: { effort: 'medium', maxTokens: 32000, fallback: true, liveField: null, path: 'gm/world_turn' },
  compact: { effort: 'low', maxTokens: 4000, fallback: false, liveField: null, path: 'gm/compact' },
  gm_answer: { effort: 'low', maxTokens: 3000, fallback: true, liveField: 'answer', path: 'gm/gm_answer' },
};

// The server accepts `doc_kind` only from its closed list (allpol-api _lib/kinds.js DOC_KINDS).
// The game's finer document kind travels in request.docKind; this maps it to the server's list.
// At merge the server should adopt GAME_DOC_KINDS directly (GM-CONTRACT.md §10).
export const SERVER_DOC_KINDS = [
  'press_release', 'speech', 'caucus_remark', 'letter', 'op_ed', 'memo', 'news_story', 'column',
  'convention_speech', 'eulogy', 'trial_defence', 'cabinet_memo',
];
export const GAME_DOC_KINDS = [
  'press_release', 'caucus_speech', 'caucus_submission', 'so43', 'maiden_speech', 'debate_speech',
  'qp_question', 'qp_supplementary', 'pitch_letter', 'statement', 'town_hall', 'op_ed', 'cabinet_memo', 'news_story', 'column',
  'convention_pitch', 'convention_resolution', 'convention_floor', 'leader_speech',
];
export const DOC_KIND_TO_SERVER = {
  press_release: 'press_release', caucus_speech: 'caucus_remark', caucus_submission: 'memo',
  so43: 'speech', maiden_speech: 'speech', debate_speech: 'speech', qp_question: 'speech',
  qp_supplementary: 'speech', pitch_letter: 'letter', statement: 'press_release', town_hall: 'speech',
  op_ed: 'op_ed', cabinet_memo: 'cabinet_memo', news_story: 'news_story', column: 'column',
  convention_pitch: 'letter', convention_resolution: 'memo', convention_floor: 'speech', leader_speech: 'convention_speech',
};
