// What the server does when a player leaves in the middle of a call (a reload, a closed page). Plain Node: the handler
// itself, a map for KV, and a stand-in for the AI service. No server, no network, no key.
//
// A heartbeat is due once an hour here. So nothing is written to the player after the first event, and only the closed
// stream can tell the server that they have left. The host lets a call run on for 30 seconds at most after its player
// has gone. A call that has not stopped by then leaves its lock behind for ten minutes.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleGm } from "../functions/allpol/api/_lib/gm.js";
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
const START = event("message_start", { message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, usage: { input_tokens: 1000, output_tokens: 1 } } });

/** A service that never finishes. `begins`: whether its reply has started when the player leaves. */
function endlessService({ begins }) {
  const calls = [];
  const enders = [];
  let over = false;
  globalThis.fetch = (url, { signal }) => {
    if (over) return Promise.resolve(new Response("{}", { status: 401 }));
    calls.push(signal);
    return new Promise((resolve, reject) => {
      let stop = reject;
      if (begins) resolve(new Response(new ReadableStream({ start(c) { c.enqueue(START); stop = (e) => c.error(e); } }), { status: 200, headers: { "content-type": "text/event-stream" } }));
      signal.addEventListener("abort", () => stop(signal.reason));
      enders.push(() => { try { stop(new Error("the test is over")); } catch { /* stopped already */ } });
    });
  };
  return { calls, end() { over = true; for (const e of enders) e(); } };
}

for (const begins of [true, false]) {
  test(`a player who leaves ${begins ? "in the middle of the reply" : "before the reply starts"} stops the call and frees the lock, with no heartbeat to notice it`, { timeout: 10000 }, async (t) => {
    const service = endlessService({ begins });
    const { calls } = service;
    t.after(() => service.end()); // a call that did not stop must not keep the test alive
    const kv = kvMap();
    const now = Date.now();
    const pid = `p_${"0".repeat(31)}${begins ? 1 : 2}`;
    const token = await signToken({ p: pid, c: now, i: now, e: now + 1e7 }, SECRET);
    const jobs = [];
    const res = await handleGm({
      request: new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, data: { request: { week: 1 } } }) }),
      env: { ANTHROPIC_API_KEY: "not-a-real-key", TOKEN_SECRET: SECRET, ALLPOL_LIMITS: kv, NEW_PLAYER_DAILY_USD: "10.00", LOCK_VERIFY_MS: "0", GLOBAL_CACHE_SECONDS: "0", HEARTBEAT_SECONDS: "3600" },
      params: { kind: "world_turn" },
      waitUntil: (p) => jobs.push(p),
    });
    assert.equal(res.status, 200);
    const reader = res.body.getReader();
    const meta = JSON.parse(new TextDecoder().decode((await reader.read()).value).split("data: ")[1]);
    while (!calls.length) await new Promise((r) => setTimeout(r, 5));
    await new Promise((r) => setTimeout(r, 50)); // the service is thinking, or writing
    assert.ok(kv.m.has(`lock:${pid}`), "the lock is held while the call runs");

    await reader.cancel();
    const stopped = await Promise.race([Promise.all(jobs).then(() => true), new Promise((r) => setTimeout(() => r(false), 3000))]);
    assert.ok(stopped, "the call stopped by itself");
    assert.ok(!kv.m.has(`lock:${pid}`), "the lock is free");
    assert.equal(calls.length, 1, "nothing is asked again for nobody");
    assert.equal(calls[0].aborted, true, "the service is told to stop writing");
    const kept = [...kv.m].filter(([k]) => k.startsWith("g:")).map(([, x]) => x.metadata);
    assert.deepEqual(kept.map((x) => x.u / 1e6), [meta.reserved_usd], "the cost is not known: the reservation stands");
  });
}
