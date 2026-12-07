// A local stand-in for the Anthropic Messages API, for tests only.
// It speaks the streaming SSE wire format of POST /v1/messages and records every
// request so tests can check what the server sent. Behaviour is chosen by marker
// strings that tests place in the game data (they travel inside the user turn):
//   MOCK_REFUSE      stop_reason "refusal" after some partial text
//   MOCK_FALLBACK    a server-side fallback: a `fallback` block, then the answer
//                    from claude-opus-5, with per-attempt usage.iterations
//   MOCK_COST_<n>    report <n> output tokens (to drive spend up)
//   MOCK_SLOW_<ms>   wait <ms> before finishing the stream
//   MOCK_MAXTOKENS   stop_reason "max_tokens"
//   MOCK_BADJSON     text that is not valid JSON
//   MOCK_INVALID     valid JSON that fails the schema (a judge result without scores)
//   MOCK_JUNKQUOTES  a judge result with 4s everywhere backed by junk quotations ("e ... o")
//   MOCK_SPIKED      a judge result flagged fabrication (spiked by the party's lawyer)
//   MOCK_GENEROUS    a judge result that over-scores: 4s without a standout_reason,
//                    a quotation that is not in the document, an unknown reactor
//   MOCK_401_ECHO    a 401 whose error message echoes the credentials it received
// It also stands in for Turnstile's siteverify (POST /turnstile/v0/siteverify):
// the token "good-token" passes, anything else fails.
import http from "node:http";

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

function fixtureFor(params) {
  const schema = params.output_config?.format?.schema;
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
  const p = params.output_config?.format?.schema?.properties || {};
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function startMockAnthropic() {
  const requests = [];
  const turnstile = [];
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
    if (raw.includes("MOCK_401_ECHO")) {
      const creds = `${req.headers["x-api-key"] || ""} ${req.headers.authorization || ""}`;
      res.writeHead(401, { "content-type": "application/json", "request-id": "req_mock" });
      res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: `invalid x-api-key: ${creds}` } }));
      return;
    }

    const model = params.model;
    const slow = /MOCK_SLOW_(\d+)/.exec(raw);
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
      resolve({ url: `http://127.0.0.1:${port}`, requests, turnstile, close: () => new Promise((r) => server.close(r)) });
    });
  });
}
