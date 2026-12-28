// Unit tests for what the server does when the AI service refuses a request: the plain
// form (request.js), reading a plain reply (schemas.js), and the reason that is kept
// (upstream.js). Also for the strict mock's rules (api-rules.mjs). No server, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { brokenRules } from "./api-rules.mjs";
import * as request from "../functions/allpol/api/_lib/request.js";
import * as schemas from "../functions/allpol/api/_lib/schemas.js";
import { KINDS } from "../functions/allpol/api/_lib/kinds.js";
import { KIND_SETTINGS } from "../allpol/engine/gm-schemas.js";
import { estimateTokens } from "../functions/allpol/api/_lib/pricing.js";
import { readFileSync } from "node:fs";

const upstream = () => import("../functions/allpol/api/_lib/upstream.js");
const MODEL = "claude-opus-5-5";
// The old end-of-turn schema, which the live service refused. It is the only one with many lists, so it stays here to
// test how lists are read.
const OLD_WORLD = JSON.parse(readFileSync(new URL("./fixtures/old-world-schema.json", import.meta.url), "utf8"));
const RECORD = { player: { name: "Peg Hollis", sheet: ["Whip 24 of 100"] }, npcs: { npc_kempling: "Bill Kempling, deputy whip" } };
const SAID = "The marina owners on the Otonabee told me in confidence that they will sell by Christmas.";

function build(kind, tier = "established", lang = "en") {
  const body = { v: 1, data: { campaign_record: RECORD, recent: {}, request: kind === "judge" ? { context: { speaker: "Peg Hollis" } } : { candidates: [] }, lang } };
  if (KINDS[kind].submission > 0) body.data.submission = SAID;
  if (kind === "judge") delete body.data.request;
  const built = request.buildRequest(kind, request.parseGmBody(kind, body), { model: MODEL, tier });
  request.setMaxTokens(built, KINDS[kind].maxTokens);
  return built;
}

/** The body and headers as the SDK puts them on the wire (betas travel in a header). */
function wire({ betas, ...params }) {
  return [{ ...JSON.parse(JSON.stringify(params)), stream: true }, { "anthropic-version": "2026-10-21", ...(betas ? { "anthropic-beta": betas.join(",") } : {}) }];
}

// ------------------------------------------------------------------ the two forms

test("both forms of every request keep the documented rules, for every kind, tier and language", () => {
  for (const kind of Object.keys(KINDS)) {
    for (const tier of ["new", "established"]) {
      for (const lang of ["en", "fr"]) {
        const built = build(kind, tier, lang);
        assert.deepEqual(brokenRules(...wire(built.params)), [], `${kind} ${tier} ${lang}`);
        assert.deepEqual(brokenRules(...wire(request.plainForm(built))), [], `${kind} ${tier} ${lang}, plain`);
      }
    }
  }
});

test("the game and the server agree on effort and max_tokens, and no kind raises the effort", () => {
  for (const [kind, s] of Object.entries(KIND_SETTINGS)) {
    assert.equal(KINDS[kind].effort, s.effort, kind);
    assert.equal(KINDS[kind].maxTokens, s.maxTokens, kind);
  }
  assert.equal(KINDS.world_turn.effort, "low");
  assert.equal(KINDS.world_turn.maxTokens, 10000);
  for (const [kind, k] of Object.entries(KINDS)) assert.ok(["low", "medium"].includes(k.effort), kind);
});

test("the plain form follows the reserved max_tokens and leaves the first form as it was", () => {
  const built = build("npc_turn");
  request.setMaxTokens(built, 1200);
  const before = structuredClone(built.params);
  const plain = request.plainForm(built);
  assert.deepEqual(built.params, before);
  assert.equal(plain.max_tokens, 1200);
  assert.ok(!("betas" in plain) && !("fallbacks" in plain));
  assert.deepEqual(plain.output_config, { effort: "low" });
});

test("the estimate that is reserved covers the text of both forms", () => {
  for (const kind of Object.keys(KINDS)) {
    const built = build(kind);
    const est = estimateTokens(built.variableText);
    for (const p of [built.params, request.plainForm(built)]) {
      const text = p.messages.map((m) => (typeof m.content === "string" ? m.content : m.content.map((b) => b.text).join("\n"))).join("");
      const schema = p.output_config.format ? JSON.stringify(p.output_config.format.schema) : "";
      assert.ok(est >= estimateTokens(text + schema) - 1, `${kind}: ${est} < ${estimateTokens(text + schema)}`);
    }
  }
});

// ------------------------------------------------------------------ reading a plain reply

const NPC = { reply: "Well now.", intent: "warmer", deal: null, asks: { menu_id: "A-02" }, perception: null, mood: "guarded" };
const read = (schema, value) => schemas.readPlain(schema, typeof value === "string" ? value : JSON.stringify(value));
const errorsOf = (schema, value) => schemas.validate(schema, value);

test("readPlain: a clean reply comes back unchanged", () => {
  assert.deepEqual(read(schemas.NPC_SCHEMA, NPC), NPC);
});

test("readPlain: a code fence and words around the object are ignored", () => {
  const json = JSON.stringify(NPC, null, 2);
  for (const text of ["```json\n" + json + "\n```", "```\n" + json + "\n```\n", `Here it is:\n${json}\nThat is all.`, `Here it is {as you asked}:\n${json}`, `\uFEFF${json}`]) {
    assert.deepEqual(read(schemas.NPC_SCHEMA, text), NPC);
  }
});

test("readPlain: text that holds no JSON object throws", () => {
  for (const text of ["", "I would rather not.", "{as it were}", '{"reply": "cut off', "}{", "```json\n```"]) {
    assert.throws(() => read(schemas.NPC_SCHEMA, text), SyntaxError, text);
  }
});

test("conform: unknown keys go, a missing or null list is [], a missing nullable is null, a missing top-level text is empty", () => {
  const out = read(OLD_WORLD, { world_desk: "Quiet.", headlines: null, extra: 1, gossip: [{ gossip_id: "g1", text: "Who?", why: "x" }] });
  assert.deepEqual(errorsOf(OLD_WORLD, out), []);
  assert.deepEqual(Object.keys(out), Object.keys(OLD_WORLD.properties), "every field, in the schema's order");
  assert.deepEqual([out.world_desk, out.week_summary, out.gm_advice, out.headlines, out.events], ["Quiet.", "", null, [], []]);
  assert.deepEqual(out.gossip, [{ gossip_id: "g1", text: "Who?" }]);
});

test("conform: in a list, what can be repaired is kept and what cannot is dropped", () => {
  const seg = { kind: "report", title: "Budget", speaker: "Knowlton Nash", text: "Tonight." };
  const out = read(OLD_WORLD, {
    world_desk: "Quiet.",
    events: [{ candidate_id: "EV-1", text: "It happened." }, { candidate_id: 7, params: [], text: "x" }, "words", null],
    npc_moves: [{ npc_id: "n1", action: "speech", public_text: "Hm." }],
    commentary: [{ voice_id: "v1", kind: "sermon", text: "x" }, { voice_id: "v2", kind: "column", text: "y" }],
    broadcasts: [{ outlet_id: "cbc", segments: [seg, { ...seg, kind: "weather" }] }],
    forum_posts: "none",
  });
  assert.deepEqual(out.events, [{ candidate_id: "EV-1", params: [], text: "It happened." }]);
  assert.deepEqual(out.npc_moves, [{ npc_id: "n1", action: "speech", target: null, public_text: "Hm." }]);
  assert.deepEqual(out.commentary.map((c) => c.voice_id), ["v2"]);
  assert.deepEqual(out.broadcasts, [{ outlet_id: "cbc", segments: [{ ...seg, graphic_id: null }] }]);
  assert.deepEqual(errorsOf(OLD_WORLD, out), ["$.forum_posts: expected array"], "words in place of a list are not repaired");
});

test("readPlain: a reply with nothing the game can use is not filled in, so it stays invalid", () => {
  const W = OLD_WORLD;
  const empty = Object.fromEntries(Object.entries(W.properties).map(([k, s]) => [k, s.type === "array" ? [] : s.anyOf ? null : ""]));
  assert.deepEqual(errorsOf(W, empty), [], "the check alone would let this one pass");
  const story = { outlet_id: "globe", text: "Clark steadies", topic: "politics", deck: "", body: "" };
  for (const value of [{}, { error: "I cannot write this turn." }, { note: { error: "Sorry." } }, { headlines: [story], doorstep: "Oil." }, { world_desk: null, week_summary: " \n" }, empty]) {
    const repairs = { filled: 0, dropped: 0 };
    const errors = errorsOf(W, schemas.readPlain(W, JSON.stringify(value), repairs));
    for (const k of ["world_desk", "week_summary"]) assert.ok(errors.includes(`$.${k}: missing`), `${JSON.stringify(value)}: ${errors}`);
    assert.deepEqual(repairs, { filled: 0, dropped: 0 });
  }
  for (const [schema, value] of [
    [schemas.NPC_SCHEMA, { ...NPC, reply: null }], [schemas.NPC_GROUP_SCHEMA, {}], [schemas.NPC_GROUP_SCHEMA, { deal: null }],
    [schemas.GM_ANSWER_SCHEMA, { next_steps: [] }], [schemas.COMPACT_SCHEMA, { dropped_note_ids: [] }], [schemas.BIO_SCHEMA, {}], [schemas.JUDGE_SCHEMA, {}],
  ]) assert.notDeepEqual(errorsOf(schema, read(schema, value)), [], JSON.stringify(value));
  // One of the two texts is enough for a turn, and a list that may be empty is no reply by itself but no fault either.
  assert.deepEqual(errorsOf(W, read(W, { week_summary: "A week." })), []);
  assert.deepEqual(read(schemas.BIO_SCHEMA, { flags: [] }), { flags: [] });
});

test("readPlain: a reply inside one more object is taken out of it", () => {
  for (const key of ["world_turn", "response", "properties"]) {
    const turn = { world_desk: "Quiet.", week_summary: "A week.", gossip: [{ gossip_id: "g1", text: "Who?" }] };
    assert.deepEqual(read(OLD_WORLD, { [key]: turn }), read(OLD_WORLD, turn));
    assert.deepEqual(read(schemas.NPC_SCHEMA, { [key]: NPC }), NPC);
  }
  // Not when the key is the schema's own, when there is another key, or when it is the schema itself that came back.
  for (const value of [{ deal: NPC }, { npc_turn: NPC, note: "x" }, { npc_turn: [NPC] }, { npc_turn: { npc_turn: NPC } }, schemas.NPC_SCHEMA, { schema: schemas.NPC_SCHEMA }, { properties: schemas.NPC_SCHEMA.properties }]) {
    assert.notDeepEqual(errorsOf(schemas.NPC_SCHEMA, read(schemas.NPC_SCHEMA, value)), [], JSON.stringify(value).slice(0, 80));
  }
});

test("readPlain: a headline without its deck or its body is kept, and what was filled or dropped is counted", () => {
  const { events, npc_moves, inbox, anchor_narration, commentary, canon_updates, new_npcs, broadcasts, forum_posts, scene_lines } = Object.fromEntries(Object.keys(OLD_WORLD.properties).map((k) => [k, []]));
  const full = { events, headlines: [], npc_moves, inbox, gossip: [], anchor_narration, world_desk: "Quiet.", commentary, doorstep: "Oil.", week_summary: "A week.", canon_updates, new_npcs, broadcasts, forum_posts, gm_advice: null, scene_lines };
  const readCounted = (value) => { const repairs = { filled: 0, dropped: 0 }; return [schemas.readPlain(OLD_WORLD, JSON.stringify(value), repairs), repairs]; };
  assert.deepEqual(readCounted(full), [full, { filled: 0, dropped: 0 }]);

  const story = { outlet_id: "globe", text: "A", topic: "p" };
  const [out, repairs] = readCounted({ ...full, headlines: [story, { ...story, deck: null, body: "Told." }, { outlet_id: "star", topic: "p" }] });
  assert.deepEqual(out.headlines, [{ ...story, deck: "", body: "" }, { ...story, deck: "", body: "Told." }]);
  assert.deepEqual(repairs, { filled: 3, dropped: 1 }, "what was filled in a dropped item does not count");

  const { doorstep, gossip, gm_advice, ...less } = full;
  assert.deepEqual(readCounted({ ...less, inbox: [{ slot_id: "s1", from_npc_id: "n1", subject: "A word" }] }), [{ ...full, doorstep: "" }, { filled: 3, dropped: 1 }], "a letter without its text goes: the game has its own");
});

test("the end of a turn: a missing or null text is empty, and an empty reply is no reply", () => {
  const W = schemas.WORLD_SCHEMA;
  const out = read(W, { week_summary: "You spoke.", story_1_body: null, extra: 1 });
  assert.deepEqual(errorsOf(W, out), []);
  assert.deepEqual(Object.keys(out), Object.keys(W.properties), "every field, in the schema's order");
  assert.deepEqual(Object.entries(out).filter(([, v]) => v), [["week_summary", "You spoke."]]);
  for (const main of ["week_summary", "person_1", "story_1_body", "world_desk"]) assert.deepEqual(errorsOf(W, read(W, { [main]: "Told." })), [], main);
  for (const value of [{}, { error: "I cannot write this turn." }, { week_summary: " ", story_1_body: null }, { story_1_deck: "A deck alone" }, Object.fromEntries(Object.keys(W.properties).map((k) => [k, ""]))]) {
    assert.ok(errorsOf(W, read(W, value)).includes("$.week_summary: missing"), JSON.stringify(value));
  }
});

test("conform: nothing is made up where the game needs a value", () => {
  // A choice, a number or a nested text that is missing or wrong still fails.
  assert.deepEqual(errorsOf(schemas.NPC_SCHEMA, read(schemas.NPC_SCHEMA, { reply: "Hm." })), ["$.intent: missing", "$.mood: missing"]);
  assert.notDeepEqual(errorsOf(schemas.NPC_SCHEMA, read(schemas.NPC_SCHEMA, { ...NPC, mood: "sunny" })), []);
  assert.notDeepEqual(errorsOf(schemas.NPC_SCHEMA, read(schemas.NPC_SCHEMA, { ...NPC, deal: { terms_text: "x" } })), []);
  const judged = read(schemas.JUDGE_SCHEMA, { scores: { clarity: { score: "3", evidence: "x" } } });
  assert.ok(errorsOf(schemas.JUDGE_SCHEMA, judged).some((e) => e.startsWith("$.scores")));
  for (const v of [null, [], [NPC], "text", 5]) assert.deepEqual(errorsOf(schemas.NPC_SCHEMA, read(schemas.NPC_SCHEMA, JSON.stringify(v))), ["$: expected object"]);
});

test("conform: a key named __proto__ or constructor does nothing", () => {
  const out = read(schemas.NPC_SCHEMA, `{"__proto__": {"mood": "hostile", "polluted": 1}, "constructor": 1, ${JSON.stringify(NPC).slice(1)}`);
  assert.deepEqual(out, NPC);
  assert.equal({}.polluted, undefined);
});

// ------------------------------------------------------------------ the reason that is kept

const SECRETS = ["fake-key-0123456789", "token-secret-abcdef"];
const errorOf = (status, message, { type = "invalid_request_error", code = null } = {}) => ({ status, type, apiMessage: message, errorCode: code, requestID: "req_011CSHoEeqs5C35K2UUqR7Fy" });
async function reason(status, message, opts) {
  const { upstreamDiagnostic } = await upstream();
  return upstreamDiagnostic(errorOf(status, message, opts), { secrets: SECRETS, params: build("npc_turn").params });
}

test("the documented messages about the shape of a request are kept word for word", async () => {
  for (const message of [
    "Schema is too complex for compilation.",
    "messages.1.output_config: Extra inputs are not permitted",
    "fallbacks: Extra inputs are not permitted",
    "fallbacks: List should have at most 3 items after validation, not 4",
    "'claude-opus-5' is not a valid fallback target for 'claude-opus-5-5'. See this model's `allowed_fallback_models` on GET /v1/models/claude-opus-5-5.",
    "'claude-opus-5-5' does not support the `fallbacks` parameter.",
    "fallbacks.0: 'betas' is not a supported field. Supported: model, max_tokens, output_config, speed, thinking.",
    "output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false",
    "output_config.effort requires a model that supports per-turn effort; this model does not",
    "Unexpected value(s) `mid-conversation-output-config-2026-07-01` for the `anthropic-beta` header. Please consult our documentation at platform.claude.com/docs or try again without the header.",
    "This model does not support assistant message prefill. The conversation must end with a user message.",
  ]) {
    const { client, log } = await reason(400, message);
    assert.equal(log.message, message);
    assert.ok(client.message === message || (message.length > 200 && client.message.length === 200), client.message);
    assert.deepEqual(Object.keys(client), ["status", "type", "code", "request_id", "message"]);
  }
});

test("an account matter: the client gets the status and the type, the log no text", async () => {
  for (const [status, message, type] of [
    [400, "You have reached your specified API usage limits. You will regain access on 2026-09-01 at 00:00 UTC."],
    [400, "You have reached your specified workspace API usage limits. You will regain access on 2026-09-01 at 00:00 UTC."],
    [400, "Your credit balance is too low to access the API. Please go to Plans & Billing."],
    [400, "In order to access this model, your organization or workspace must have data retention enabled."],
    [401, "invalid x-api-key", "authentication_error"],
    [402, "There is an issue with billing.", "billing_error"],
    [403, "Not allowed.", "permission_error"],
    [429, "Slow down.", "rate_limit_error"],
  ]) {
    const { client, log } = await reason(status, message, { type });
    assert.deepEqual(client, { status, type: type ?? "invalid_request_error" });
    assert.deepEqual(log, { ...client, code: null, request_id: "req_011CSHoEeqs5C35K2UUqR7Fy", about: "account" });
  }
});

test("a message that is not about the shape of the request stays in the log", async () => {
  const { client, log } = await reason(500, "Internal server error", { type: "api_error" });
  assert.equal("message" in client, false);
  assert.equal(client.request_id, "req_011CSHoEeqs5C35K2UUqR7Fy");
  assert.equal(log.message, "Internal server error");
});

test("secrets, quotations of the request, and names and ids from the game are cut", async () => {
  const p = build("npc_turn").params;
  const cases = [
    [`invalid value ${SECRETS[0]} in header`, "invalid value [removed] in header"],
    ["unexpected sk-ant-api03-abcDEF123456 in header", "unexpected [removed] in header"],
    [`messages.2.content.0.text: too long: ${SAID}`, "messages.2.content.0.text: too long: [removed]"],
    [`system.0.text: near ${p.system[0].text.slice(500, 560)}`, "system.0.text: near [removed]"],
    [`messages.3.content: near ${p.messages.at(-1).content.slice(40, 90).trim()}`, "messages.3.content: near [removed]"],
    ['messages.0: bad value "Whip 24 of 100" here', "messages.0: bad value [removed]"],
    ["messages.0: bad name Hollis and id npc_kempling here", "messages.0: bad name [removed] and id [removed] here"],
    ["messages.2: unexpected word 'marina' here", "messages.2: unexpected word '[removed]' here"],
  ];
  for (const [message, kept] of cases) {
    const { client, log } = await reason(400, message);
    assert.equal(log.message, kept);
    assert.equal(client.message, kept);
  }
  // Nothing of substance left, no message at all, or one that is not text.
  for (const message of [SAID, "", null, { a: 1 }]) assert.equal((await reason(400, message)).client.message, null);
});

test("an answer that is not in the service's error shape is still a record", async () => {
  const { upstreamDiagnostic } = await upstream();
  assert.deepEqual(upstreamDiagnostic({ status: 400 }).client, { status: 400, type: "unknown", code: null, request_id: null, message: null });
  assert.deepEqual(upstreamDiagnostic({ status: 400, type: "<html>", requestID: "a b", errorCode: "X Y" }).log, { status: 400, type: "unknown", code: null, request_id: null, message: null });
});

// ------------------------------------------------------------------ the strict mock

test("the mock's rules catch a request that breaks one", () => {
  const broken = (kind, change) => {
    const { params } = build(kind);
    const p = structuredClone(params);
    change(p);
    return brokenRules(...wire(p));
  };
  const schema = (p) => p.output_config.format.schema;
  const cases = {
    "an unknown field": ["judge", (p) => { p.temperature = 1; }],
    "max_tokens over the model's maximum": ["judge", (p) => { p.max_tokens = 128001; }],
    "thinking turned off": ["judge", (p) => { p.thinking = { type: "disabled" }; }],
    "an unknown effort": ["judge", (p) => { p.output_config.effort = "highest"; }],
    "an effort message without its beta flag": ["npc_turn", (p) => { p.betas = p.betas.slice(1); }],
    "an unknown beta flag": ["npc_turn", (p) => { p.betas.push("made-up-2026-01-01"); }],
    "fallbacks without their beta flag": ["npc_turn", (p) => { p.betas.pop(); }],
    "a fallback that is not permitted": ["npc_turn", (p) => { p.fallbacks[0].model = "claude-sonnet-5"; }],
    "four fallbacks": ["npc_turn", (p) => { p.fallbacks = Array(4).fill(p.fallbacks[0]); }],
    "an unknown key in a fallback": ["npc_turn", (p) => { p.fallbacks[0].messages = []; }],
    "instructions before the data": ["judge", (p) => { p.messages.splice(1, 0, p.messages.pop()); }],
    "a system message first": ["judge", (p) => { p.messages.unshift(p.messages.pop()); }],
    "a prefilled answer": ["judge", (p) => { p.messages.push({ role: "assistant", content: "{" }); }],
    "an empty text block": ["judge", (p) => { p.messages[0].content[0].text = ""; }],
    "five cache marks": ["judge", (p) => { p.system = Array(4).fill(p.system[0]); }],
    "a 1h cache entry after a 5m one": ["judge", (p) => { p.system[0].cache_control = { type: "ephemeral" }; }],
    "an optional parameter too many": ["judge", (p) => { schema(p).properties = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`p${i}`, { type: "string" }])); schema(p).required = []; }],
    "a length limit on a list": ["judge", (p) => { schema(p).properties.flags.maxItems = 3; }],
    "an open object": ["judge", (p) => { schema(p).additionalProperties = true; }],
    "a union type too many": ["judge", (p) => { for (let i = 0; i < 17; i++) { schema(p).properties[`u${i}`] = { type: ["string", "null"] }; schema(p).required.push(`u${i}`); } }],
  };
  for (const [name, [kind, change]] of Object.entries(cases)) assert.ok(broken(kind, change).length > 0, name);
  assert.deepEqual(broken("npc_turn", () => {}), []);
});
