// Live art provider adapters with a stubbed fetch (plain node, nothing leaves the machine): the three answer
// shapes, every failure reason, the walk order and what the upstream request carries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TABLE, availableRows, buildRequest, callRow, generate, sniff, parseAnswer, USER_AGENT, keyStatus } from "../functions/allpol/api/_lib/art/providers.js";

const KEYS = { GEMINI_API_KEY: "fake-gemini-key-SECRET-1", OPENAI_API_KEY: "fake-openai-key-SECRET-2", XAI_API_KEY: "fake-xai-key-SECRET-3" };
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 8, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const b64 = (u8) => Buffer.from(u8).toString("base64");
const PROMPT = "A composed prompt.";

const answer = (provider, bytes, extra = {}) => {
  if (provider === "gemini") return { candidates: [{ content: { parts: [{ text: "here" }, { inlineData: { mimeType: "image/jpeg", data: b64(bytes) } }] } }], usageMetadata: { candidatesTokenCount: 1120 }, ...extra };
  return { created: 1, data: [{ b64_json: b64(bytes) }], ...extra };
};
const providerOf = (url) => (url.includes("generateContent") ? "gemini" : url.includes("openai") ? "openai" : "xai");
const ENV = { ...KEYS, GEMINI_BASE_URL: "http://mock.test/gemini", OPENAI_BASE_URL: "http://mock.test/openai", XAI_BASE_URL: "http://mock.test/xai" };

function stub(modes = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const p = providerOf(url);
    calls.push({ p, url, init, body: JSON.parse(init.body) });
    const mode = modes[p] || "success";
    if (mode === "timeout") { const e = new Error("t"); e.name = "TimeoutError"; throw e; }
    if (mode === "network") throw new TypeError("fetch failed");
    if (mode === "refusal") return new Response(JSON.stringify({ error: { message: "policy" } }), { status: 400 });
    if (mode === "error") return new Response("oops", { status: 500 });
    if (mode === "noimage") return new Response(JSON.stringify(p === "gemini" ? { candidates: [{ finishReason: "SAFETY" }] } : { data: [] }), { status: 200 });
    if (mode === "html") return new Response("<html>", { status: 200 });
    if (mode === "notimage") return new Response(JSON.stringify(answer(p, new TextEncoder().encode("GIF89a, not one we take"))), { status: 200 });
    if (mode === "oversize") return new Response(JSON.stringify(answer(p, new Uint8Array(1024 * 1024 + 10).fill(0xff))), { status: 200 });
    return new Response(JSON.stringify(answer(p, p === "openai" ? WEBP : JPEG)), { status: 200 });
  };
  return { calls, fetchImpl };
}

test("sniff takes WebP, JPEG and PNG only", () => {
  assert.equal(sniff(JPEG), "image/jpeg");
  assert.equal(sniff(PNG), "image/png");
  assert.equal(sniff(WEBP), "image/webp");
  assert.equal(sniff(new TextEncoder().encode("GIF89a.........")), null);
  assert.equal(sniff(new TextEncoder().encode("<svg xmlns=...>")), null);
  assert.equal(sniff(new Uint8Array(3)), null);
});

test("the three parsers, including the Interactions shape", () => {
  assert.equal(parseAnswer("openai", answer("openai", WEBP)).b64, b64(WEBP));
  assert.equal(parseAnswer("xai", answer("xai", JPEG)).b64, b64(JPEG));
  assert.equal(parseAnswer("gemini", answer("gemini", JPEG)).b64, b64(JPEG));
  assert.equal(parseAnswer("gemini", { steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: "x" }, { type: "image", mime_type: "image/png", data: b64(PNG) }] }] }).b64, b64(PNG));
  assert.equal(parseAnswer("gemini", { candidates: [{ finishReason: "SAFETY" }] }).b64, null);
  assert.equal(parseAnswer("openai", { data: [{ url: "https://example.invalid/x.png" }] }).b64, null, "a URL answer is not fetched");
  assert.equal(parseAnswer("openai", answer("openai", WEBP, { usage: { output_tokens: 4000, input_tokens: 100 } })).usageMicros, 4000 * 30 + 500);
});

test("rows are chosen by which keys are set", () => {
  assert.deepEqual(availableRows("wire_scene", {}).map((r) => r.provider), []);
  assert.deepEqual(availableRows("wire_scene", KEYS).map((r) => r.provider), ["openai", "gemini", "xai"]);
  assert.deepEqual(availableRows("riding_plate", KEYS).map((r) => r.provider), ["gemini", "openai", "xai"]);
  assert.deepEqual(availableRows("venue_plate", { XAI_API_KEY: "k", OPENAI_API_KEY: "" }).map((r) => r.provider), ["xai"]);
  assert.deepEqual(availableRows("portrait", KEYS), []);
  assert.deepEqual(keyStatus({ GEMINI_API_KEY: "k" }), { gemini: true, openai: false, xai: false });
  for (const rows of Object.values(TABLE)) for (const r of rows) assert.ok(r.priceMicros >= 50000);
});

test("the upstream request carries the prompt and size only, with a generic User-Agent", () => {
  for (const r of [...TABLE.wire_scene, ...TABLE.venue_plate]) {
    const req = buildRequest(r, PROMPT, ENV);
    assert.equal(req.headers["user-agent"], USER_AGENT);
    for (const h of Object.keys(req.headers)) assert.ok(!/^(origin|referer|cookie)$/i.test(h), h);
    const body = JSON.stringify(req.body);
    assert.ok(body.includes(PROMPT));
    for (const k of Object.values(KEYS)) assert.ok(!body.includes(k), "no key in the body");
    assert.ok(!/whip|allpol|pages\.dev|player|pid/i.test(body + req.url));
    if (r.provider === "gemini") {
      assert.equal(req.headers["x-goog-api-key"], KEYS.GEMINI_API_KEY);
      assert.equal(req.body.generationConfig.imageConfig.personGeneration, "ALLOW_NONE");
      assert.equal(req.body.generationConfig.imageConfig.prominentPeople, "BLOCK");
    } else {
      assert.equal(req.headers.authorization, `Bearer ${r.provider === "openai" ? KEYS.OPENAI_API_KEY : KEYS.XAI_API_KEY}`);
      assert.equal(req.body.n, 1);
    }
  }
  assert.ok(buildRequest(TABLE.wire_scene[0], PROMPT, KEYS).url.startsWith("https://api.openai.com/"));
});

test("each failure reason", async () => {
  const r = TABLE.wire_scene[0];
  for (const [mode, reason] of [["refusal", "refused"], ["noimage", "refused"], ["error", "error"], ["network", "error"], ["timeout", "timeout"], ["html", "not_image"], ["notimage", "not_image"], ["oversize", "too_big"]]) {
    const s = stub({ openai: mode });
    const out = await callRow(r, PROMPT, ENV, s.fetchImpl);
    assert.deepEqual(out, { ok: false, reason }, mode);
  }
  const big = await callRow(r, PROMPT, ENV, async () => new Response("{}", { status: 200, headers: { "content-length": String(5 * 1024 * 1024) } }));
  assert.equal(big.reason, "too_big");
  const ok = await callRow(r, PROMPT, ENV, stub().fetchImpl);
  assert.equal(ok.ok, true);
  assert.equal(ok.contentType, "image/webp");
  assert.equal(ok.micros, 60000);
});

test("generate walks the rows in order, reserving before and settling after each", async () => {
  const s = stub({ openai: "refusal", gemini: "timeout" });
  const log = [];
  const out = await generate("wire_scene", PROMPT, ENV, {
    fetchImpl: s.fetchImpl,
    before: async (r) => { log.push(`reserve ${r.provider} ${r.priceMicros}`); return r.provider; },
    after: async (h, res) => { log.push(`settle ${h} ${res.ok ? res.micros : 0}`); },
  });
  assert.equal(out.ok, true);
  assert.equal(out.provider, "xai");
  assert.deepEqual(s.calls.map((c) => c.p), ["openai", "gemini", "xai"]);
  assert.deepEqual(log, ["reserve openai 60000", "settle openai 0", "reserve gemini 50000", "settle gemini 0", "reserve xai 60000", "settle xai 60000"]);
  const plates = stub();
  const p = await generate("riding_plate", PROMPT, ENV, { fetchImpl: plates.fetchImpl });
  assert.equal(p.provider, "gemini");
  assert.equal(p.contentType, "image/jpeg");
  assert.equal(p.micros, 1120 * 30 > 50000 ? 1120 * 30 : 50000);
  assert.equal(plates.calls.length, 1);
  const all = stub({ openai: "error", gemini: "error", xai: "refusal" });
  const none = await generate("wire_scene", PROMPT, ENV, { fetchImpl: all.fetchImpl });
  assert.deepEqual({ ok: none.ok, reason: none.reason }, { ok: false, reason: "refused" });
  const nokey = await generate("wire_scene", PROMPT, {}, { fetchImpl: all.fetchImpl });
  assert.equal(nokey.reason, "no_provider");
  assert.equal(all.calls.length, 3);
});
