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
    events: [{ candidate_id: "EV-T12#3", params: [{ name: "severity", value: "minor" }], text: "A minor scandal." }],
    headlines: [{ outlet_id: "globe", text: "Clark government steadies", topic: "government" }],
    npc_moves: [],
    inbox: [],
    anchor_narration: [],
    world_desk: "Quiet week.",
    commentary: [],
    week_summary: "A quiet week on the Hill.",
    canon_updates: [],
    new_npcs: [],
  },
  compact: { chronicle: "The summer passed.", npc_impressions: [], dropped_note_ids: ["n1"] },
  bio: { flags: [] },
};

function fixtureFor(params) {
  const schema = params.output_config?.format?.schema;
  if (!schema) return null;
  const p = schema.properties || {};
  if (p.minister_reply) return { minister_npc_id: "npc_minister", minister_reply: "The member opposite knows better.", ...FIXTURES.judge, exchange_edge: "even", speaker_intervention: "none", clip_worthy: false };
  if (p.scores) return FIXTURES.judge;
  if (p.replies) return { replies: [{ npc_id: "npc_a", reply: "Hm.", intent: "no_change", mood: "neutral" }], deal: null, asks: null, perceptions: [] };
  if (p.reply) return FIXTURES.npc;
  if (p.events) return FIXTURES.world;
  if (p.chronicle) return FIXTURES.compact;
  if (p.flags) return FIXTURES.bio;
  return {};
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

    const fixture = fixtureFor(params);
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
