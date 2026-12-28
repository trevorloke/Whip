// How long a player waits at most for the end of a turn. max_tokens holds the wait only while the service writes at
// its usual speed; when it is slow, the server's own clock stops the reply and what is whole of it is used. Plain
// Node: the handler itself, a map for KV, and a stand-in for the AI service. No server, no network, no key.
// A stream that breaks in the middle is tested here too, because the same rule holds for it.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleGm } from "../functions/allpol/api/_lib/gm.js";
import { readConfig } from "../functions/allpol/api/_lib/config.js";
import { signToken } from "../functions/allpol/api/_lib/token.js";

const SECRET = "x".repeat(48);
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function kvMap() {
  const m = new Map();
  return {
    m,
    async get(k) { return m.get(k)?.v ?? null; },
    async put(k, v, o = {}) { m.set(k, { v, metadata: o.metadata }); },
    async delete(k) { m.delete(k); },
    async list({ prefix }) { return { keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, x]) => ({ name, metadata: x.metadata })), list_complete: true }; },
  };
}
const event = (type, data = {}) => new TextEncoder().encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
const said = (text) => event("content_block_delta", { index: 0, delta: { type: "text_delta", text } });

/** A service that writes the pieces at once and then nothing more, without ever ending by itself, unless `end` ends it. */
function stuckService(t, pieces, end = null) {
  const calls = [], enders = [];
  globalThis.fetch = (url, { signal }) => {
    calls.push(signal);
    return Promise.resolve(new Response(new ReadableStream({ start(c) {
      c.enqueue(event("message_start", { message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, usage: { input_tokens: 1000, output_tokens: 1 } } }));
      if (pieces.length) c.enqueue(event("content_block_start", { index: 0, content_block: { type: "text", text: "" } }));
      for (const x of pieces) c.enqueue(said(x));
      const stop = (e) => { try { c.error(e); } catch { /* stopped already */ } };
      signal.addEventListener("abort", () => stop(signal.reason));
      enders.push(() => stop(new Error("the test is over")));
      if (end) setTimeout(() => { try { end(c); } catch { /* stopped already */ } }, 20);
    } }), { status: 200, headers: { "content-type": "text/event-stream" } }));
  };
  // a call that was not stopped must not keep the test alive
  const timer = setTimeout(() => enders.forEach((f) => f()), 2500);
  t.after(() => { clearTimeout(timer); enders.forEach((f) => f()); });
  return calls;
}
/** One call from start to end, with a clock of a third of a second: its events, and what was charged. */
async function call(kind, data, n, seconds = "0.3") {
  const kv = kvMap(), now = Date.now(), pid = `p_${String(n).padStart(32, "0")}`, jobs = [];
  const token = await signToken({ p: pid, c: now, i: now, e: now + 1e7 }, SECRET);
  const res = await handleGm({
    request: new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, data }) }),
    env: { ANTHROPIC_API_KEY: "not-a-real-key", TOKEN_SECRET: SECRET, ALLPOL_LIMITS: kv, NEW_PLAYER_DAILY_USD: "10.00", LOCK_VERIFY_MS: "0", GLOBAL_CACHE_SECONDS: "0", HEARTBEAT_SECONDS: "3600", REPLY_SECONDS: seconds },
    params: { kind },
    waitUntil: (p) => jobs.push(p),
  });
  assert.equal(res.status, 200);
  const text = await res.text();
  await Promise.all(jobs);
  const events = [...text.matchAll(/event: (\w+)\ndata: (.*)\n/g)].map(([, name, d]) => ({ name, data: JSON.parse(d) }));
  return { events, get: (name) => events.find((e) => e.name === name)?.data, locked: kv.m.has(`lock:${pid}`), charged: [...kv.m].filter(([k]) => k.startsWith("g:")).map(([, x]) => x.metadata.u / 1e6) };
}
const TURN = { request: { turn: { weeks: [1, 2] }, you: { name: "Peg Hollis" } } };

test("the wait for the end of a turn is under two minutes, whatever the speed of the service", () => {
  assert.ok(readConfig({}).replyMs <= 115000 && readConfig({}).replyMs >= 60000);
});

test("a reply that takes too long is stopped, and every text that is whole is used", { timeout: 10000 }, async (t) => {
  const calls = stuckService(t, ['{"week_summary":"You asked for a date and got none.",', '"person_1":"Ray Hnatyshyn put you off. He has', " no date to give"]);
  const r = await call("world_turn", TURN, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].aborted, true, "the service is told to stop writing");
  const out = r.get("result");
  assert.ok(out, JSON.stringify(r.events.map((e) => e.name)));
  assert.deepEqual([out.valid, out.partial, out.used_fields, out.stop_reason], [true, true, 1, "too_slow"]);
  assert.equal(out.output.week_summary, "You asked for a date and got none.");
  assert.equal(out.output.person_1, "", "a text that was not finished is left to the desk");
  // what the service charges for a reply that was stopped is not known: the reservation stands
  assert.deepEqual(r.charged, [r.get("meta").reserved_usd]);
  assert.equal(r.get("done").cost_usd, r.get("meta").reserved_usd);
  assert.equal(r.locked, false);
});

test("when nothing is whole yet, the desk's turn stands", { timeout: 10000 }, async (t) => {
  for (const [i, pieces] of [[], ['{"week_summary":"You asked']].entries()) {
    stuckService(t, pieces);
    const r = await call("world_turn", TURN, 2 + i);
    assert.equal(r.get("result"), undefined);
    assert.deepEqual([r.get("error").error, r.get("error").desk_mode], ["too_slow", true]);
    assert.equal(r.events.at(-1).name, "done");
    assert.equal(r.locked, false);
  }
});

test("a kind whose reply is one piece keeps its own time", { timeout: 10000 }, async (t) => {
  const calls = stuckService(t, ['{"reply":"Leave it with me."']);
  const job = call("npc_turn", { request: { npc: { id: "x" } }, submission: "Will you look at the file before Friday, and tell me what you find in it?" }, 5);
  while (!calls.length) await new Promise((r) => setTimeout(r, 5));
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(calls[0].aborted, false, "more than twice the time has gone, and it still runs");
  const r = await job; // the stand-in ends by itself
  assert.equal(r.get("result"), undefined);
});

// The line to the service can break in the middle as well. What had come has been written, and may be billed.
const BREAKS = [
  ["an error event", (c) => { c.enqueue(event("error", { error: { type: "overloaded_error", message: "Overloaded" } })); c.close(); }, "upstream_error"],
  ["a dropped line", (c) => c.error(new TypeError("terminated")), "upstream_unavailable"],
  ["a stream that ends too early", (c) => c.close(), "internal"],
];
for (const [i, [what, end, error]] of BREAKS.entries()) {
  test(`after ${what}, every text that had come whole is used`, { timeout: 10000 }, async (t) => {
    const calls = stuckService(t, ['{"week_summary":"You asked for a date and got none.",', '"person_1":"Ray Hnatyshyn put you off. He has', " no date to give"], end);
    const r = await call("world_turn", TURN, 10 + i, "60");
    assert.equal(calls.length, 1, "it is not asked for twice");
    const out = r.get("result");
    assert.ok(out, JSON.stringify(r.events.map((e) => [e.name, e.data.error])));
    assert.deepEqual([out.valid, out.partial, out.used_fields, out.stop_reason], [true, true, 1, "broken_off"]);
    assert.equal(out.output.week_summary, "You asked for a date and got none.");
    assert.equal(out.output.person_1, "", "a text that was not finished is left to the desk");
    assert.equal(r.get("error"), undefined);
    assert.deepEqual(r.charged, [r.get("meta").reserved_usd], "what the service charges for it is not known");
    assert.equal(r.locked, false);
  });

  test(`after ${what} with nothing whole, the desk's turn stands`, { timeout: 10000 }, async (t) => {
    stuckService(t, ['{"week_summary":"You asked'], end);
    const r = await call("world_turn", TURN, 20 + i, "60");
    assert.equal(r.get("result"), undefined);
    assert.deepEqual([r.get("error").error, r.get("error").desk_mode], [error, true]);
    assert.equal(r.events.at(-1).name, "done");
    assert.equal(r.locked, false);
  });
}

test("a kind whose reply is one piece is not used in part when the line breaks", { timeout: 10000 }, async (t) => {
  stuckService(t, ['{"reply":"Leave it with me.",', '"mood":"warm'], BREAKS[0][1]);
  const r = await call("npc_turn", { request: { npc: { id: "x" } }, submission: "Will you look at the file before Friday, and tell me what you find in it?" }, 30, "60");
  assert.equal(r.get("result"), undefined);
  assert.equal(r.get("error").error, "upstream_error");
});
