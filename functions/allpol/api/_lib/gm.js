// The GM endpoint: admission (lock, rate limits, caps, reservation), then the
// upstream Claude call streamed to the client as SSE, then settlement.
import Anthropic from "@anthropic-ai/sdk";
import { readConfig, configStatus, microsToUsd } from "./config.js";
import { errorJson, readJson, json } from "./http.js";
import { authenticate } from "./auth.js";
import { KINDS } from "./kinds.js";
import { parseGmBody, buildRequest } from "./request.js";
import { validate } from "./schemas.js";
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

export async function handleGm(context) {
  const { request, env } = context;
  const kind = String(context.params.kind || "");
  const k = KINDS[kind];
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

  const rid = crypto.randomUUID();
  if (!(await acquireLock(kv, pid, rid, cfg.lockVerifyMs))) {
    return errorJson(429, "request_in_flight", "Another game-master request for this player is still running.", { desk_mode: false, retry_after_s: 5 }, { "retry-after": "5" });
  }

  let handed = false; // once the stream job owns the lock, it releases it
  try {
    const state = await playerState(kv, pid, created, now);
    if (state.hourN >= cfg.requestsPerHour || state.dayN >= cfg.requestsPerDay) {
      const hourly = state.hourN >= cfg.requestsPerHour;
      const retry = hourly ? 600 : retryAfterSeconds(startOfNextDayIso(now), now);
      return errorJson(429, "rate_limited", hourly ? "Too many game-master requests this hour." : "Too many game-master requests today.", { limit: hourly ? "per_hour" : "per_day", desk_mode: true, retry_after_s: retry }, { "retry-after": String(retry) });
    }
    const globalU = await globalSpent(kv, now, cfg.globalCacheMs);
    const evald = evaluateCaps(cfg, state, globalU, created, now);

    const model = cfg.model;
    let built = buildRequest(kind, data, { model, maxTokens: k.maxTokens });
    const est = { stableTokens: estimateTokens(built.stableText), variableTokens: estimateTokens(built.variableText) };
    let maxTokens = k.maxTokens;
    if (reservationMicros(model, { ...est, maxTokens }) > evald.remaining) {
      // Shrink the output budget to what is left; below the kind's floor, refuse.
      maxTokens = Math.floor(maxTokensWithin(model, evald.remaining, est) / 100) * 100;
      if (maxTokens < k.minTokens) {
        const capped = cappedBody(evald.binding, kind);
        const retry = retryAfterSeconds(capped.resets_at, now);
        return json(429, capped, retry ? { "retry-after": String(retry) } : {});
      }
      built.params.max_tokens = maxTokens;
    }
    const reserved = reservationMicros(model, { ...est, maxTokens });
    const handle = await reserve(kv, { pid, rid, now, micros: reserved, kind });

    const { readable, writable } = new TransformStream();
    const job = runStream({ env, cfg, kv, kind, k, built, handle, pid, rid, now, reserved, remainingBefore: evald.remaining, maxTokens });
    handed = true;
    const done = job(writable);
    if (typeof context.waitUntil === "function") context.waitUntil(done);
    return new Response(readable, { status: 200, headers: SSE_HEADERS });
  } finally {
    if (!handed) await releaseLock(kv, pid, rid);
  }
}

function runStream({ env, cfg, kv, kind, k, built, handle, pid, rid, now, reserved, remainingBefore, maxTokens }) {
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

    let started = false;
    let charge = reserved; // unless we learn the real cost, the reservation stands
    let outcome = "error";
    let final = null;
    let logExtra = {};
    try {
      await send("meta", { request_id: rid, kind, max_tokens: maxTokens, reserved_usd: microsToUsd(reserved) });
      const client = new Anthropic({
        apiKey: env.ANTHROPIC_API_KEY,
        baseURL: cfg.anthropicBaseUrl,
        maxRetries: 2,
        timeout: 10 * 60 * 1000,
      });
      const stream = client.beta.messages.stream(built.params, { signal: ac.signal });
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
        } else if (event.type === "content_block_delta" && event.delta.type === "text_delta" && k.liveText) {
          await send("delta", { text: event.delta.text });
        }
      }
      final = await stream.finalMessage();
      const cost = messageCostMicros(final, built.params.model);
      if (cost !== null) charge = cost;

      const iterations = Array.isArray(final.usage?.iterations) ? final.usage.iterations : [];
      const fallbackUsed = iterations.some((i) => i.type === "fallback_message");
      const text = final.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      const servedBy = final.model;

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
        });
      } else if (final.stop_reason === "max_tokens") {
        outcome = "max_tokens";
        await send("error", { request_id: rid, error: "max_tokens", desk_mode: true, refund_hours: true, message: "The game master ran long. Your aide will handle this one at the desk." });
      } else {
        let output = text;
        let valid = true;
        let errors = [];
        if (built.schema) {
          try {
            output = JSON.parse(text);
            errors = validate(built.schema, output);
            valid = errors.length === 0;
          } catch {
            output = null;
            valid = false;
            errors = ["$: not valid JSON"];
          }
        }
        outcome = valid ? "ok" : "invalid_output";
        if (kind === "judge" && valid) {
          logExtra.scores = Object.fromEntries(Object.entries(output.scores).map(([d, v]) => [d, v.score]));
          logExtra.flags = output.flags.length;
        }
        await send("result", {
          request_id: rid,
          kind,
          stop_reason: final.stop_reason,
          valid,
          errors: valid ? undefined : errors.slice(0, 10),
          output,
          served_by: servedBy,
          fallback_used: fallbackUsed,
          usage: usageSummary(final),
        });
      }
    } catch (err) {
      if (err instanceof Anthropic.APIUserAbortError || clientGone) {
        outcome = "client_gone";
      } else if (err instanceof Anthropic.APIConnectionError) {
        outcome = "upstream_connection";
        if (!started) charge = 0;
        await send("error", { request_id: rid, error: "upstream_unavailable", desk_mode: true, message: "The game master could not be reached. The week goes on at your desk." });
      } else if (err instanceof Anthropic.APIError) {
        // An HTTP error before the stream began is not billed; an error event
        // mid-stream keeps the reservation (the attempt may have been billed).
        outcome = `upstream_${err.status ?? "stream_error"}`;
        if (!started) charge = 0;
        const overloaded = err.status === 429 || err.status === 529 || err.status === 503;
        await send("error", {
          request_id: rid,
          error: overloaded ? "upstream_busy" : "upstream_error",
          status: err.status ?? null,
          desk_mode: true,
          message: overloaded ? "The game master is busy. The week goes on at your desk." : "The game master hit a problem. The week goes on at your desk.",
        });
      } else {
        outcome = "internal_error";
        if (!started) charge = 0;
        await send("error", { request_id: rid, error: "internal", desk_mode: true, message: "Something went wrong on our side. The week goes on at your desk." });
      }
    } finally {
      clearInterval(heartbeat);
      let settled = charge;
      try {
        settled = await settle(kv, handle, charge);
      } catch {
        logExtra.settle_failed = true; // the reservation stays in the ledger: over-counts, never under-counts
      }
      await send("done", {
        request_id: rid,
        cost_usd: microsToUsd(settled),
        remaining_usd: microsToUsd(Math.max(0, remainingBefore - settled)),
      });
      await releaseLock(kv, pid, rid);
      try { await writer.close(); } catch { /* client gone */ }
      // One log line per request: ids, numbers and outcome only. No player text, prompt or output.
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

