// The GM endpoint: admission (rate limits, caps, lock, reservation), then the
// upstream Claude call streamed to the client as SSE, then settlement.
import Anthropic from "@anthropic-ai/sdk";
import { readConfig, configStatus, microsToUsd } from "./config.js";
import { errorJson, readJson, json } from "./http.js";
import { authenticate } from "./auth.js";
import { parseGmBody, buildRequest, plainForm, setMaxTokens, kindOf, sanitizePlayerText } from "./request.js";
import { validate, readPlain, readWhole } from "./schemas.js";
import { secretValues, upstreamDiagnostic } from "./upstream.js";
import { estimateTokens, reservationMicros, maxTokensWithin, messageCostMicros, usageSummary } from "./pricing.js";
import { acquireLock, releaseLock, playerState, globalSpent, reserve, settle, startOfNextDayIso } from "./ledger.js";
import { evaluateCaps, cappedBody, retryAfterSeconds } from "./limits.js";
import { shortHash } from "./token.js";

const SSE_HEADERS = {
  "content-type": "text/event-stream; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-accel-buffering": "no",
};

// Per-isolate memory of recent refusals, so a player who keeps calling after a
// rate limit or a cap costs no KV operations at all until it could have changed.
// Keys: "<pid>" for rate limits, "<pid>:<kind>" for caps (a cheaper kind may still fit).
const refusals = new Map();
const RATE_REFUSAL_MS = 2 * 60 * 1000;
const CAP_REFUSAL_MS = 10 * 60 * 1000;

function rememberRefusal(key, until, status, body) {
  if (refusals.size > 5000) refusals.clear();
  refusals.set(key, { until, status, body });
}

function recalledRefusal(pid, kind, now) {
  for (const key of [pid, `${pid}:${kind}`]) {
    const r = refusals.get(key);
    if (!r) continue;
    if (r.until <= now) { refusals.delete(key); continue; }
    const retry = Math.max(1, Math.ceil((r.until - now) / 1000));
    return json(r.status, { ...r.body, retry_after_s: retry }, { "retry-after": String(retry) });
  }
  return null;
}

function inFlightReply() {
  return errorJson(429, "request_in_flight", "Another game-master request for this player is still running.", { desk_mode: false, retry_after_s: 5 }, { "retry-after": "5" });
}

/**
 * Read-only admission: rate limits and caps, and the output budget that fits.
 * Returns {refusal} (a Response, already remembered) or the admitted request.
 * Does no KV writes, so a refused request costs only reads.
 */
async function admit({ kv, cfg, kind, k, data, pid, created, now }) {
  const state = await playerState(kv, pid, created, now);
  if (state.hourN >= cfg.requestsPerHour || state.dayN >= cfg.requestsPerDay) {
    const hourly = state.hourN >= cfg.requestsPerHour;
    const retry = hourly ? 600 : retryAfterSeconds(startOfNextDayIso(now), now);
    const body = { error: "rate_limited", message: hourly ? "Too many game-master requests this hour." : "Too many game-master requests today.", limit: hourly ? "per_hour" : "per_day", desk_mode: true, retry_after_s: retry };
    rememberRefusal(pid, now + Math.min(retry * 1000, RATE_REFUSAL_MS), 429, body);
    return { refusal: json(429, body, { "retry-after": String(retry) }) };
  }
  const global = await globalSpent(kv, now, cfg.globalCacheMs);
  const evald = evaluateCaps(cfg, state, global, created, now);

  const model = cfg.model;
  const built = buildRequest(kind, data, { model, tier: evald.tier });
  const est = { stableTokens: estimateTokens(built.stableText), variableTokens: estimateTokens(built.variableText), fallback: built.fallback };
  let maxTokens = k.maxTokens;
  if (reservationMicros(model, { ...est, maxTokens }) > evald.remaining) {
    // Shrink the output budget to what is left; below the kind's floor, refuse.
    maxTokens = Math.floor(maxTokensWithin(model, evald.remaining, est) / 100) * 100;
    if (maxTokens < k.minTokens) {
      if (state.inFlight > 0) {
        // Another call's reservation is still open and will likely settle lower:
        // answer as the lock would, and remember nothing.
        return { refusal: inFlightReply() };
      }
      const capped = cappedBody(evald.binding, kind);
      const retry = retryAfterSeconds(capped.resets_at, now);
      const until = now + Math.min(retry ? retry * 1000 : CAP_REFUSAL_MS, CAP_REFUSAL_MS);
      rememberRefusal(`${pid}:${kind}`, until, 429, capped);
      return { refusal: json(429, capped, retry ? { "retry-after": String(retry) } : {}) };
    }
  }
  setMaxTokens(built, maxTokens);
  return { built, maxTokens, reserved: reservationMicros(model, { ...est, maxTokens }), evald };
}

export async function handleGm(context) {
  const { request, env } = context;
  const kind = String(context.params.kind || "");
  const k = kindOf(kind);
  if (!k) return errorJson(404, "unknown_kind", "No such GM request kind.");

  const status = configStatus(env);
  if (!status.anthropic_key || !status.token_secret || !status.kv) {
    return errorJson(503, "not_configured", "The game master is not set up on this deployment.", { desk_mode: true });
  }
  const cfg = readConfig(env);
  const kv = env.ALLPOL_LIMITS;
  const now = Date.now();

  const { pid, created } = await authenticate(request, env, now);
  const body = await readJson(request);
  const data = parseGmBody(kind, body);

  const recalled = recalledRefusal(pid, kind, now);
  if (recalled) return recalled;

  // Check before taking the lock, so refused requests write nothing to KV.
  const pre = await admit({ kv, cfg, kind, k, data, pid, created, now });
  if (pre.refusal) return pre.refusal;

  const rid = crypto.randomUUID();
  if (!(await acquireLock(kv, pid, rid, cfg.lockVerifyMs))) return inFlightReply();

  let handed = false; // once the stream job owns the lock, it releases it
  try {
    // Check again under the lock: a request that just finished may have spent.
    const adm = await admit({ kv, cfg, kind, k, data, pid, created, now: Date.now() });
    if (adm.refusal) return adm.refusal;
    const { built, maxTokens, reserved, evald } = adm;
    const handle = await reserve(kv, { pid, rid, now, micros: reserved, kind, tier: evald.tier });

    const { readable, writable } = new TransformStream();
    const job = runStream({ env, cfg, kv, kind, k, data, built, handle, pid, rid, now, reserved, remainingBefore: evald.remaining, maxTokens });
    handed = true;
    const done = job(writable);
    if (typeof context.waitUntil === "function") context.waitUntil(done);
    return new Response(readable, { status: 200, headers: SSE_HEADERS });
  } finally {
    if (!handed) await releaseLock(kv, pid, rid);
  }
}

function runStream({ env, cfg, kv, kind, k, data, built, handle, pid, rid, now, reserved, remainingBefore, maxTokens }) {
  return async (writable) => {
    const writer = writable.getWriter();
    const enc = new TextEncoder();
    const ac = new AbortController();
    let clientGone = false;
    const send = async (event, payload) => {
      if (clientGone) return;
      try {
        await writer.write(enc.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
      } catch {
        clientGone = true;
        ac.abort(); // stop paying for output nobody will read
      }
    };
    const heartbeat = setInterval(() => { send("heartbeat", { t: Date.now() }); }, cfg.heartbeatMs);
    // The closed stream is the first sign that the player has left; a failed write comes one
    // heartbeat later. Stop here: the host lets a call run on for 30 seconds at most after its
    // player has gone, and a call that is cut off leaves its lock behind for ten minutes.
    writer.closed.catch(() => {
      clientGone = true;
      ac.abort();
    });

    // Nobody waits longer than this for the end of a turn. max_tokens sets that limit only while the service writes at
    // its usual speed; when it is slow, this clock stops the reply, and what is whole of it is used.
    let late = false;
    let heard = ""; // the text of the reply so far
    const clock = k.parts ? setTimeout(() => { late = true; ac.abort(); }, Math.max(0, cfg.replyMs - (Date.now() - now))) : null;

    let started = false;
    let charge = reserved; // unless we learn the real cost, the reservation stands
    let outcome = "error";
    let final = null;
    let logExtra = {};
    let sent = built.params;     // the form of the request that was sent last
    let refusedFirst = null;     // why the service refused the first form, when the plain form was sent
    const diagnose = (err) => {
      try {
        return upstreamDiagnostic(err, { secrets: secretValues(env), params: sent });
      } catch { // a fault in the cleaner must cost neither the retry nor the error event
        const bare = { status: err.status ?? null, type: "unknown" };
        return { log: bare, client: bare };
      }
    };
    // For the client's record; the game never shows it.
    const refusedNote = () => (refusedFirst ? { refused_first: refusedFirst.client } : {});
    try {
      await send("meta", { request_id: rid, kind, max_tokens: maxTokens, reserved_usd: microsToUsd(reserved) });
      const client = new Anthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        baseURL: cfg.anthropicBaseUrl,
        maxRetries: 2,
        timeout: 10 * 60 * 1000,
      });
      const attempt = async (params) => {
        sent = params;
        heard = "";
        const stream = client.beta.messages.stream(params, { signal: ac.signal });
        let phase = null;
        for await (const event of stream) {
          if (event.type === "message_start") {
            started = true;
          } else if (event.type === "content_block_start") {
            const t = event.content_block.type;
            if (t === "fallback") {
              await send("fallback", { from: event.content_block.from?.model ?? null, to: event.content_block.to?.model ?? null });
            } else if ((t === "thinking" || t === "redacted_thinking") && phase !== "thinking") {
              phase = "thinking";
              await send("progress", { phase });
            } else if (t === "text" && phase !== "writing") {
              phase = "writing";
              await send("progress", { phase });
            }
          } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            heard += event.delta.text;
            if (k.liveText) await send("delta", { text: event.delta.text });
          }
        }
        return stream.finalMessage();
      };
      try {
        final = await attempt(built.params);
      } catch (err) {
        // One plain retry. A 400 before the stream began means the service would not take
        // the request as it was written, and it costs nothing. The same request goes once
        // more in its plainest form, whatever the cause was. The reservation covers it: one
        // form is refused and free, and the estimate holds the longer of the two.
        const refused = err instanceof Anthropic.APIError && err.status === 400 && !started;
        if (!refused || clientGone || ac.signal.aborted) throw err;
        refusedFirst = diagnose(err);
        logExtra.form = "plain";
        logExtra.refused_first = refusedFirst.log;
        final = await attempt(plainForm(built));
      }
      const cost = messageCostMicros(final, built.params.model);
      if (cost !== null) charge = cost;

      const iterations = Array.isArray(final.usage?.iterations) ? final.usage.iterations : [];
      const fallbackUsed = iterations.some((i) => i.type === "fallback_message");
      const text = final.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      const servedBy = final.model;
      const cutOff = final.stop_reason === "max_tokens";
      // What is whole in a reply that broke off, for the kinds that can use it.
      const whole = () => (k.parts && built.schema ? readWhole(built.schema, text) : null);
      const partial = cutOff ? whole() : null;

      if (final.stop_reason === "refusal") {
        outcome = "refusal";
        logExtra.refusal_category = final.stop_details?.category ?? null;
        await send("refusal", {
          request_id: rid,
          category: final.stop_details?.category ?? null,
          fallback_used: fallbackUsed,
          discard_partial: true,
          desk_mode: true,
          hold_for_gm: kind === "judge" || kind === "qp_exchange",
          message: "The game master declined this one. Your aide will handle it at the desk.",
          ...refusedNote(),
        });
      } else if (cutOff && !partial) {
        outcome = "max_tokens";
        await send("error", { request_id: rid, error: "max_tokens", desk_mode: true, refund_hours: true, message: "The game master ran long. Your aide will handle this one at the desk.", ...refusedNote() });
      } else {
        let output = partial ? partial.output : text;
        let used = partial ? partial.used : null; // how many texts came whole, when not all did
        let valid = true;
        let errors = [];
        // A plain reply can be repaired. How much was filled in or dropped is kept, because a
        // thin answer that counts as "ok" would otherwise look like a good one.
        const repaired = refusedFirst && built.schema && !partial ? { filled: 0, dropped: 0 } : undefined;
        if (repaired) logExtra.repaired = repaired;
        if (built.schema && !partial) {
          try {
            output = repaired ? readPlain(built.schema, text, repaired) : JSON.parse(text);
            errors = validate(built.schema, output);
            valid = errors.length === 0;
          } catch {
            output = null;
            valid = false;
            errors = ["$: not valid JSON"];
          }
        }
        outcome = cutOff ? "max_tokens" : valid ? "ok" : "invalid_output"; // what came, whatever is used of it
        if (!valid) {
          const rest = whole();
          if (rest) {
            output = rest.output;
            used = rest.used;
            valid = true;
          }
        }
        if (used !== null) logExtra.used_fields = used;
        // Code checks on a schema-valid output (DESIGN §13.5): what the game would use.
        let checked;
        if (valid && k.postprocess) {
          try {
            checked = k.postprocess(output, data, typeof data.submission === "string" ? sanitizePlayerText(data.submission) : "");
          } catch {
            valid = false;
            outcome = "invalid_output";
            errors = ["$: failed the code checks"];
          }
        }
        if (kind === "judge" && valid) {
          logExtra.scores = Object.fromEntries(Object.entries(output.scores).map(([d, v]) => [d, v.score]));
          logExtra.flags = output.flags.length;
          if (checked) {
            logExtra.q = checked.effects_preview.q;
            logExtra.adjusted = checked.adjustments.length;
          }
        }
        await send("result", {
          request_id: rid,
          kind,
          stop_reason: final.stop_reason,
          valid,
          errors: valid ? undefined : errors.slice(0, 10),
          output,
          // Only a part of the reply came whole: the other texts are "", and the desk writes them.
          ...(used !== null ? { partial: true, used_fields: used } : {}),
          ...(checked ? { judgement: checked } : {}),
          served_by: servedBy,
          fallback_used: fallbackUsed,
          usage: usageSummary(final),
          ...(repaired ? { repaired } : {}),
          ...refusedNote(),
        });
      }
    } catch (err) {
      // An error before the stream began is not billed. What the service charges for a reply that broke off later, or for
      // a call that we stopped ourselves, is not known: the reservation stands.
      if (!started && !ac.signal.aborted) charge = 0;
      // Whatever ended the reply (our own clock, an error event, the line), what had come of it has been written. For the
      // kinds that can use a part, every text that is whole is used.
      const rest = !clientGone && k.parts && built.schema ? readWhole(built.schema, heard) : null;
      if (rest) logExtra.used_fields = rest.used;
      const end = (why, error) => (rest
        ? send("result", { request_id: rid, kind, stop_reason: why, valid: true, output: rest.output, partial: true, used_fields: rest.used, served_by: sent.model, fallback_used: false, usage: usageSummary(null), ...(error.upstream ? { upstream: error.upstream } : {}), ...refusedNote() })
        : send("error", { request_id: rid, desk_mode: true, ...error, ...refusedNote() }));
      if (late && !clientGone) {
        outcome = "too_slow";
        await end("too_slow", { error: "too_slow", refund_hours: true, message: "The game master ran long. Your aide will handle this one at the desk." });
      } else if (err instanceof Anthropic.APIUserAbortError || clientGone) {
        outcome = "client_gone";
      } else if (err instanceof Anthropic.APIConnectionError) {
        outcome = "upstream_connection";
        await end("broken_off", { error: "upstream_unavailable", message: "The game master could not be reached. The week goes on at your desk." });
      } else if (err instanceof Anthropic.APIError) {
        outcome = `upstream_${err.status ?? "stream_error"}`;
        const upstream = diagnose(err);
        logExtra.upstream = upstream.log;
        const overloaded = err.status === 429 || err.status === 529 || err.status === 503;
        await end("broken_off", {
          error: overloaded ? "upstream_busy" : "upstream_error",
          status: err.status ?? null,
          message: overloaded ? "The game master is busy. The week goes on at your desk." : "The game master hit a problem. The week goes on at your desk.",
          upstream: upstream.client,
        });
      } else {
        outcome = "internal_error";
        await end("broken_off", { error: "internal", message: "Something went wrong on our side. The week goes on at your desk." });
      }
    } finally {
      clearInterval(heartbeat);
      clearTimeout(clock);
      let settled = charge;
      try {
        settled = await settle(kv, handle, charge);
      } catch {
        logExtra.settle_failed = true; // the reservation stays in the ledger: over-counts, never under-counts
      }
      // Release before `done`, so a client that starts its next call on `done` finds the lock free.
      await releaseLock(kv, pid, rid);
      await send("done", {
        request_id: rid,
        cost_usd: microsToUsd(settled),
        remaining_usd: microsToUsd(Math.max(0, remainingBefore - settled)),
      });
      try { await writer.close(); } catch { /* client gone */ }
      // One log line per request: ids, numbers, the outcome and, after a refusal, the
      // service's own reason (upstream.js). No player text, prompt or output.
      console.log(JSON.stringify({
        evt: "allpol_gm",
        rid,
        kind,
        player: await shortHash(pid, env.TOKEN_SECRET),
        outcome,
        stop_reason: final?.stop_reason ?? null,
        served_by: final?.model ?? null,
        usage: final ? usageSummary(final) : null,
        reserved_micros: reserved,
        cost_micros: settled,
        ms: Date.now() - now,
        ...logExtra,
      }));
    }
  };
}

