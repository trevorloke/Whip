// A local stand-in for the Anthropic Messages API, for tests only.
// It speaks the streaming SSE wire format of POST /v1/messages and records every
// request so tests can check what the server sent. Behaviour is chosen by marker
// strings that tests place in the game data (they travel inside the user turn):
//   MOCK_REFUSE      stop_reason "refusal" after some partial text
//   MOCK_FALLBACK    a server-side fallback: a `fallback` block, then the answer
//                    from claude-opus-5, with per-attempt usage.iterations
//   MOCK_COST_<n>    report <n> output tokens (to drive spend up)
//   MOCK_SLOW_<ms>   wait <ms> before finishing the stream (or before refusing)
//   MOCK_MAXTOKENS   stop_reason "max_tokens"
//   MOCK_BADJSON     text that is not valid JSON
//   MOCK_INVALID     valid JSON that fails the schema (a judge result without scores)
//   MOCK_JUNKQUOTES  a judge result with 4s everywhere backed by junk quotations ("e ... o")
//   MOCK_SPIKED      a judge result flagged fabrication (spiked by the party's lawyer)
//   MOCK_GENEROUS    a judge result that over-scores: 4s without a standout_reason,
//                    a quotation that is not in the document, an unknown reactor
//   MOCK_401_ECHO    a 401 whose error message echoes the credentials it received
// Refusals, as the documentation describes them (refusalFor below):
//   MOCK_400_SCHEMA     refuse any request that carries output_config.format
//   MOCK_400_FALLBACKS  refuse any request that carries a fallbacks list
//   MOCK_400_ALL        refuse every request
//   MOCK_400_ECHO       refuse every request, quoting the key, the rule book, the
//                       instructions, the game data and the player's text
//   MOCK_400_SPEND      refuse every request: a spend limit is reached (a 400 too)
//   MOCK_STATUS_<n>     answer with status 401, 403, 413, 429, 500 or 529
//   MOCK_STREAM_ERROR   an error event after the stream has begun
// Replies to a request without output_config.format (the plain form, whose instructions
// end with the schema). By default the mock answers with the object it would have sent:
//   MOCK_PLAIN_MESSY    a code fence and words around it, one list missing, one unknown
//                       key, one item that does not fit its list
//   MOCK_PLAIN_PROSE    words, not JSON
//   MOCK_PLAIN_EMPTY    a JSON object that holds nothing the schema knows
//   MOCK_PLAIN_WRAPPED  the reply inside one more object
//
// The mock is strict. Every request is first checked against the documented rules
// (api-rules.mjs). One that breaks a rule gets a 400 and is kept in `violations`. A test
// file must also check that `violations` is empty at its end: the server sends a refused
// request again in its plain form, so a fault in the first form would not show otherwise.
// Where a test cannot put a marker in the data (the game in a browser writes its own),
// it sets `markers` on the running mock, and they count for every request from then on.
// It also stands in for Turnstile's siteverify (POST /turnstile/v0/siteverify):
// the token "good-token" passes, anything else fails.
import http from "node:http";
import { brokenRules } from "./api-rules.mjs";

const FIXTURES = {
  judge: {
    kind_echo: "press_release",
    lang: "en",
    scores: {
      clarity: { score: 3, evidence: "Peterborough deserves a lift lock that works" },
      message: { score: 2, evidence: "none" },
      relevance: { score: 3, evidence: "fund the repairs before the next season" },
      persuasion: { score: 2, evidence: "none" },
      audience_fit: { score: 3, evidence: "the Peterborough Yacht Club on Saturday morning" },
      authenticity: { score: 2, evidence: "none" },
    },
    risk: 1,
    french_quality: null,
    flags: ["local_hook"],
    factual_errors: [],
    weakest_point: "No concrete ask of the minister.",
    strongest_point: "A clear local hook.",
    standout_reason: null,
    rewrite: { original: "Peterborough deserves a lift lock that works.", revised: "The Lift Lock has carried boats since 1904; Peterborough needs it working by the spring." },
    topics: ["infrastructure", "riding:ON-047"],
    reactions: [{ npc_id: "J-ledger-01", line: "Solid local copy." }],
    quotable: null,
    headline_if_picked_up: "MP backs lift lock repairs",
    advice: ["Name the minister and the sum you are asking for in the first paragraph."],
  },
  npc: {
    reply: "Well now, that depends on what you can do for me in caucus.",
    intent: "wants_something",
    deal: null,
    asks: { menu_id: "A-02" },
    perception: "Ambitious, but useful.",
    mood: "guarded",
  },
  world: {
    events: [{ candidate_id: "EV-T12#3", params: [{ key: "severity", value: "minor" }], text: "A minor scandal." }],
    headlines: [{ outlet_id: "globe", text: "Clark government steadies", topic: "government", deck: "", body: "" }],
    npc_moves: [],
    inbox: [],
    gossip: [],
    anchor_narration: [],
    world_desk: "Quiet week.",
    commentary: [],
    doorstep: "The furnace oil bill is what people talk about.",
    week_summary: "A quiet week on the Hill.",
    canon_updates: [],
    new_npcs: [],
    broadcasts: [],
    forum_posts: [],
    gm_advice: null,
    scene_lines: [],
  },
  compact: { chronicle: "The summer passed.", npc_impressions: [], dropped_note_ids: ["n1"] },
  bio: { flags: [] },
  answer: { answer: "Yes, as things stand. The whip counts heads before every division, and yours is one of them.", next_steps: ["Tell the deputy whip how you will vote before Wednesday."] },
};

/** The schema the reply must fit: from output_config.format, or from the end of the plain form's instructions. */
function schemaOf(params) {
  if (params.output_config?.format) return params.output_config.format.schema;
  const last = params.messages?.at(-1)?.content;
  const m = typeof last === "string" ? /JSON Schema:\n(\{.*\})$/.exec(last) : null;
  return m ? JSON.parse(m[1]) : null;
}

function fixtureFor(params) {
  const schema = schemaOf(params);
  if (!schema) return null;
  const p = schema.properties || {};
  if (p.minister_reply) return { minister_reply: "The member opposite knows better.", minister_npc_id: "npc_minister", ...FIXTURES.judge, exchange_edge: "even", speaker_intervention: "none", clip_worthy: false };
  if (p.scores) return FIXTURES.judge;
  if (p.replies) return { replies: [{ npc_id: "npc_a", reply: "Hm.", intent: "no_change", mood: "neutral" }], deal: null, asks: null, perceptions: [] };
  if (p.reply) return FIXTURES.npc;
  if (p.events) return FIXTURES.world;
  if (p.chronicle) return FIXTURES.compact;
  if (p.answer && p.next_steps) return FIXTURES.answer;
  if (p.flags) return FIXTURES.bio;
  return {};
}

// ------------------------------------------------------------------ request-aware answers
// When the request carries the game's own data (a minister card, NPC menus, the
// week's outlets and slots), answer with the ids the game sent, as the real model
// must, so the game's client-side validator accepts the result. Used by the
// game's end-to-end smoke test (allpol/tests/ui/online.test.mjs); requests
// without such data get the fixed fixtures above, which the API tests check.
function tagged(params, tag) {
  const texts = (params.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content.map((c) => c.text || "") : [String(m.content || "")]));
  for (const t of texts) {
    const m = new RegExp(`<${tag}[^>]*>\\n([\\s\\S]*?)\\n</${tag}>`).exec(t);
    if (m) { try { return JSON.parse(m[1]); } catch { return null; } }
  }
  return null;
}
function quoteOf(doc, from = 0, n = 6) {
  const w = String(doc || "").split(/\s+/).filter(Boolean);
  if (w.length < 3) return "none";
  const start = Math.min(from, Math.max(0, w.length - n));
  return w.slice(start, start + n).join(" ").replace(/[.,;:!?]+$/, "");
}
function smartFixture(params, fixture) {
  const req = tagged(params, "request_data");
  const doc = tagged(params, "player_document");
  // Only the game sends request.meta.schema; the API tests never do.
  if (!req || typeof req !== "object" || !fixture || !req.meta || typeof req.meta.schema !== "string") return fixture;
  const p = schemaOf(params)?.properties || {};
  const npcIds = Array.isArray(req.npcs) ? req.npcs.map((n) => (n && typeof n === "object" ? n.id : n)).filter(Boolean) : [];
  const judged = () => ({
    ...FIXTURES.judge,
    scores: {
      clarity: { score: 3, evidence: quoteOf(doc, 0) },
      message: { score: 2, evidence: "none" },
      relevance: { score: 3, evidence: quoteOf(doc, 6) },
      persuasion: { score: 2, evidence: "none" },
      audience_fit: { score: 2, evidence: "none" },
      authenticity: { score: 2, evidence: "none" },
    },
    flags: [],
    topics: ["riding"],
    rewrite: { original: quoteOf(doc, 0), revised: "Say what the riding gets, and when." },
    reactions: npcIds.slice(0, 1).map((id) => ({ npc_id: id, line: "That will play at home." })),
    quotable: quoteOf(doc, 0) === "none" ? null : quoteOf(doc, 0),
    headline_if_picked_up: "Member presses Ottawa for the riding",
  });
  if (p.minister_reply && req.minister && req.minister.id) {
    return { minister_reply: "Mr. Speaker, the honourable member raises a fair point, and the government is looking at it closely.", minister_npc_id: req.minister.id, ...judged(), kind_echo: "qp_question", exchange_edge: "even", speaker_intervention: "none", clip_worthy: false };
  }
  if (p.scores && !p.minister_reply && req.context) return { ...judged(), kind_echo: fixture.kind_echo };
  if (p.reply && req.menus && Array.isArray(req.menus.intents)) {
    const intent = ["warmer", "no_change"].find((i) => req.menus.intents.includes(i)) || req.menus.intents[0] || "no_change";
    return { reply: "Leave it with me. I will see what can be done before the House rises.", intent, deal: null, asks: null, perception: "Keen, and means it.", mood: "friendly" };
  }
  if (p.events && (Array.isArray(req.outlets) || Array.isArray(req.candidates))) {
    const outlets = Array.isArray(req.outlets) ? req.outlets : [];
    const cand = (req.candidates || []).find((c) => c && typeof c === "object");
    const headlines = outlets.map((o, i) => ({ outlet_id: o.outlet_id, text: ["Clark minority braces for a long autumn", "Ottawa counts heads", "Local member makes the rounds"][i % 3], topic: "politics", deck: "", body: "" }));
    while (headlines.length < 5 && outlets.length) headlines.push({ outlet_id: outlets[headlines.length % outlets.length].outlet_id, text: "The Hill waits on the numbers", topic: "politics", deck: "", body: "" });
    return {
      events: cand ? [{ candidate_id: cand.id, params: (cand.params || []).filter((x) => x && x.allowed && x.allowed.length).map((x) => ({ key: x.key, value: x.allowed[0] })), text: "It happened much as the wire said it would." }] : [],
      headlines: headlines.slice(0, 16),
      npc_moves: (req.npcMoves || []).map((m) => ({ npc_id: m.npc_id, action: m.action, target: m.target ?? null, public_text: "Seen working the phones on the Hill." })),
      inbox: (req.inboxSlots || []).map((s) => ({ slot_id: s.slot_id, from_npc_id: s.from_npc_id, subject: "A word, when you have one", body: "Can you call back this week? It will not take long.", reply_options: s.reply_options || [] })),
      gossip: (req.gossip || []).map((g) => ({ gossip_id: g.gossip_id, text: "Which backbencher was seen lingering by the whip's door this week?" })),
      anchor_narration: (req.anchorsDue || []).map((a) => ({ anchor_id: a.id, text: "It went as the record says it went." })),
      world_desk: "Ottawa: a working week. The government counts heads; the opposition counts days.",
      commentary: (req.commentaryVoices || []).slice(0, 6).map((v) => ({ voice_id: v.voice_id, kind: v.kind, text: v.kind === "callin" ? "Caller from Lakefield: they should fix the roads first." : "The government has a minority and a majority's habits." })),
      doorstep: "People ask about the price of furnace oil.",
      week_summary: "You put in the hours, in Ottawa and at home.",
      canon_updates: [],
      new_npcs: [],
    broadcasts: [],
    forum_posts: [],
    gm_advice: null,
      broadcasts: [],
      forum_posts: (req.forumSlots || []).slice(0, 4).map((f) => ({ slot_id: f.slot_id, text: "I read the member's statement twice. The second paragraph is the one the minister will have to answer." })),
      gm_advice: null,
      scene_lines: (req.sceneSlots || []).map((x) => (x.kind === "qp"
        ? { slot_id: x.slot_id, text: `Mr. Speaker, my question is for ${String(x.to || "the minister").split(",")[0]}. On ${x.topic}, what has the government done this week that it could not have done last week?`, reply: `Mr. Speaker, on ${x.topic} the honourable member has the government's answer, and it has not changed since Tuesday.` }
        : { slot_id: x.slot_id, text: `${x.speaker} takes the round on ${x.topic} at a walk: "I will tell you what it costs, and who pays."`, reply: null })),
    };
  }
  if (p.chronicle && req.thread) return { chronicle: "They spoke, and agreed to speak again.", npc_impressions: [], dropped_note_ids: [] };
  // Ask the GM: an answer built from the game's own data, so the game's smoke test can tell it from the desk's
  if (p.answer && p.next_steps && req.position) {
    return {
      answer: `You asked: "${quoteOf(doc, 0, 12)}". You are ${String(req.position).split(";")[0].toLowerCase()}, and the House stands at ${String(req.standings || "").split(";")[0]}.\nYour own standing: ${(req.sheet || []).slice(0, 3).join(", ") || "not yet measured"}. ${(req.liveScenes || []).length ? `This turn: ${String(req.liveScenes[req.liveScenes.length - 1]).slice(0, 200)}` : "You have not yet been seen in the House this turn."}`,
      next_steps: ["Put one short question to the minister who owns the file, with a figure in it.", "Call the deputy whip before Wednesday and say how you will vote."],
    };
  }
  return fixture;
}

// ------------------------------------------------------------------ refusals
// api/errors: "The API always returns errors as JSON, with a top-level `error` object that
// always includes a `type` and `message` value. The response also includes a `request_id` field".
const STATUS_ERRORS = {
  401: ["authentication_error", "invalid x-api-key"],
  403: ["permission_error", "Your API key does not have permission to use the specified resource."],
  413: ["request_too_large", "Request exceeds the maximum allowed number of bytes."],
  // api/rate-limits, "Reaching your spend cap"
  429: ["rate_limit_error", "You have reached your API usage limits: your organization has crossed its monthly API usage threshold, set based on your organization's API tier. You will regain access on 2026-09-01 at 00:00 UTC.", { error_code: "enforced_spend_limit_reached" }],
  500: ["api_error", "Internal server error"],
  529: ["overloaded_error", "Overloaded"],
};

const blockText = (content) => (Array.isArray(content) ? content.map((c) => c.text || "").join("\n") : String(content || ""));

/** The refusal a marker asks for, as [status, type, message, details], or null. */
function refusalFor(raw, params, headers) {
  const bad = (message) => [400, "invalid_request_error", message];
  // structured-outputs/schema-rules: "a 400 error with the message `Schema is too complex for compilation.`"
  if (raw.includes("MOCK_400_SCHEMA") && params.output_config?.format) return bad("Schema is too complex for compilation.");
  // server-side-fallback/troubleshooting, "Model isn't a permitted fallback"
  if (raw.includes("MOCK_400_FALLBACKS") && params.fallbacks) {
    return bad(`'${params.fallbacks[0].model}' is not a valid fallback target for '${params.model}'. See this model's \`allowed_fallback_models\` on GET /v1/models/${params.model}.`);
  }
  // effort-per-message, "The beta header is missing"
  if (raw.includes("MOCK_400_ALL")) return bad("messages.1.output_config: Extra inputs are not permitted");
  // api/rate-limits: "The message starts with `You have reached your specified API usage limits`"
  if (raw.includes("MOCK_400_SPEND")) return bad("You have reached your specified API usage limits. You will regain access on 2026-09-01 at 00:00 UTC.");
  if (raw.includes("MOCK_400_ECHO")) {
    const user = params.messages.filter((m) => m.role === "user").map((m) => blockText(m.content)).join("\n");
    const system = blockText(params.system);
    const instructions = String(params.messages.at(-1).content);
    // One of these pieces leads, by the request's number, so each is tried first.
    const pieces = [
      `near ${headers["x-api-key"]}`,
      `input 'Hollis' for "Whip 24" near Peterborough`,
      user.slice(-160, -20),
      system.slice(200, 340),
      instructions.slice(0, 140),
    ];
    const n = Number(/MOCK_400_ECHO_(\d)/.exec(raw)?.[1] || 0);
    return bad(`messages.2.content.0.text: Input should be valid. ${[...pieces.slice(n), ...pieces.slice(0, n)].join(" | ")}`);
  }
  const status = Number(/MOCK_STATUS_(\d+)/.exec(raw)?.[1]);
  return STATUS_ERRORS[status] ? [status, ...STATUS_ERRORS[status]] : null;
}

/** A plain reply as a careless writer might send it. */
function messyReply(fixture, schema) {
  const lists = Object.keys(schema.properties).filter((k) => schema.properties[k].type === "array");
  const full = lists.find((k) => fixture[k].length > 0);
  const { [lists.find((k) => k !== full)]: missing, ...rest } = fixture;
  const messy = { ...rest, not_in_the_schema: "x", [full]: [{ ...fixture[full][0], also_unknown: 1 }, { nothing: "that fits" }] };
  return "Here is the reply you asked for:\n```json\n" + JSON.stringify(messy, null, 1) + "\n```\nThat is all.";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function startMockAnthropic() {
  const requests = [];
  const violations = [];
  const turnstile = [];
  const running = { markers: "", requests, violations, turnstile };
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let params = {};
    try { params = JSON.parse(raw); } catch { /* recorded as-is */ }
    if (req.url.startsWith("/turnstile/v0/siteverify")) {
      turnstile.push(params);
      const ok = params.response === "good-token" && typeof params.secret === "string" && params.secret.length > 0;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(ok ? { success: true, "error-codes": [] } : { success: false, "error-codes": ["invalid-input-response"] }));
      return;
    }
    requests.push({ method: req.method, url: req.url, headers: req.headers, raw, params });

    if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: "not found" } }));
      return;
    }
    const refuseWith = (status, type, message, details) => {
      res.writeHead(status, { "content-type": "application/json", "request-id": `req_mock_${requests.length}` });
      res.end(JSON.stringify({ type: "error", error: { type, message, ...(details ? { details } : {}) }, request_id: `req_mock_${requests.length}` }));
    };
    raw += running.markers;
    const broken = brokenRules(params, req.headers);
    if (broken.length > 0) {
      violations.push(...broken);
      refuseWith(400, "invalid_request_error", broken[0]);
      return;
    }
    const slow = /MOCK_SLOW_(\d+)/.exec(raw);
    const refusal = refusalFor(raw, params, req.headers);
    if (refusal) {
      if (slow) await sleep(Number(slow[1]));
      refuseWith(...refusal);
      return;
    }
    if (raw.includes("MOCK_401_ECHO")) {
      const creds = `${req.headers["x-api-key"] || ""} ${req.headers.authorization || ""}`;
      res.writeHead(401, { "content-type": "application/json", "request-id": "req_mock" });
      res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: `invalid x-api-key: ${creds}` } }));
      return;
    }

    const model = params.model;
    const costMatch = /MOCK_COST_(\d+)/.exec(raw);
    const refuse = raw.includes("MOCK_REFUSE");
    const fallback = raw.includes("MOCK_FALLBACK");
    const maxTok = raw.includes("MOCK_MAXTOKENS");
    const badJson = raw.includes("MOCK_BADJSON");

    const fixture = smartFixture(params, fixtureFor(params));
    let text = fixture ? JSON.stringify(fixture) : "On election night the returns came in from [[RIDING:ON-047]] first.";
    if (badJson) text = '{"reply": "unterminated';
    if (raw.includes("MOCK_INVALID") && fixture) text = JSON.stringify({ ...fixture, scores: undefined, extra_field: true });
    if (raw.includes("MOCK_GENEROUS") && fixture && fixture.scores) {
      text = JSON.stringify({
        ...fixture,
        scores: {
          ...fixture.scores,
          clarity: { score: 4, evidence: "Peterborough deserves a lift lock that works" },
          persuasion: { score: 4, evidence: "a sentence the player never wrote" },
          message: { score: 3, evidence: "none" },
        },
        reactions: [{ npc_id: "J-ledger-01", line: "Solid local copy." }, { npc_id: "npc_not_sent", line: "Who asked me?" }],
        quotable: "words that are not in the release",
      });
    }
    if (raw.includes("MOCK_JUNKQUOTES") && fixture && fixture.scores) {
      // A lazy or steered judge: top marks backed by junk "quotations".
      const junk = ["e ... o", "the ... a", "e", "fund the repairs before ... Peterborough deserves a lift lock", "eterborough deserves a lift", "o"];
      const dims = Object.keys(fixture.scores);
      text = JSON.stringify({
        ...fixture,
        scores: Object.fromEntries(dims.map((d, i) => [d, { score: 4, evidence: junk[i % junk.length] }])),
        standout_reason: "Exceptional.",
        quotable: "e",
        rewrite: { original: "the ... a", revised: "Better." },
      });
    }
    if (raw.includes("MOCK_SPIKED") && fixture && fixture.scores) {
      text = JSON.stringify({ ...fixture, flags: [...fixture.flags, "fabrication"], risk: 3 });
    }
    if (fixture && !params.output_config?.format) {
      if (raw.includes("MOCK_PLAIN_MESSY")) text = messyReply(fixture, schemaOf(params));
      if (raw.includes("MOCK_PLAIN_EMPTY")) text = '{"error": "I cannot write this turn."}';
      if (raw.includes("MOCK_PLAIN_WRAPPED")) text = JSON.stringify({ reply_object: fixture });
      if (raw.includes("MOCK_PLAIN_PROSE")) text = "I am sorry, I would rather tell you about it in my own words {as it were}.";
    }
    const outputTokens = costMatch ? Number(costMatch[1]) : 800;
    const baseUsage = {
      input_tokens: 1200,
      cache_creation_input_tokens: 900,
      cache_read_input_tokens: 600,
      cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 900 },
    };

    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", "request-id": "req_mock" });
    const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);

    ev("message_start", {
      message: { id: "msg_mock", type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { ...baseUsage, output_tokens: 1 } },
    });
    let index = 0;
    ev("content_block_start", { index, content_block: { type: "thinking", thinking: "", signature: "" } });
    ev("content_block_delta", { index, delta: { type: "signature_delta", signature: "sig_mock" } });
    ev("content_block_stop", { index });
    index++;
    if (slow) await sleep(Number(slow[1]));
    if (raw.includes("MOCK_STREAM_ERROR")) {
      // build-with-claude/streaming, "Error events"
      ev("error", { error: { type: "overloaded_error", message: "Overloaded" } });
      res.end();
      return;
    }

    let stopReason = "end_turn";
    let stopDetails = null;
    let iterations = null;

    if (refuse) {
      ev("content_block_start", { index, content_block: { type: "text", text: "", citations: null } });
      ev("content_block_delta", { index, delta: { type: "text_delta", text: '{"reply": "I would ra' } });
      ev("content_block_stop", { index });
      stopReason = "refusal";
      stopDetails = { type: "refusal", category: "cyber", explanation: "Declined by a safety classifier." };
    } else {
      if (fallback) {
        ev("content_block_start", { index, content_block: { type: "fallback", from: { model }, to: { model: "claude-opus-5" } } });
        ev("content_block_stop", { index });
        index++;
        iterations = [
          { type: "message", model, input_tokens: 1200, output_tokens: 40, cache_read_input_tokens: 600, cache_creation_input_tokens: 900, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 900 } },
          { type: "fallback_message", model: "claude-opus-5", input_tokens: 2700, output_tokens: outputTokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
        ];
      }
      ev("content_block_start", { index, content_block: { type: "text", text: "", citations: null } });
      for (let i = 0; i < text.length; i += 24) {
        ev("content_block_delta", { index, delta: { type: "text_delta", text: text.slice(i, i + 24) } });
      }
      ev("content_block_stop", { index });
      if (maxTok) stopReason = "max_tokens";
    }
    ev("message_delta", {
      delta: { stop_reason: stopReason, stop_sequence: null, stop_details: stopDetails },
      usage: { ...baseUsage, output_tokens: outputTokens, ...(iterations ? { iterations } : {}) },
    });
    ev("message_stop", {});
    res.end();
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve(Object.assign(running, { url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) }));
    });
  });
}
