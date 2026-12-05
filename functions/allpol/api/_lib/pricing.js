// Token prices in microdollars per token ($ per MTok == µ$ per token).
// Source: the claude-api skill (cached 2026-11): Claude Opus 5.5 $4 in / $20 out,
// cache reads $0.20, 5-minute cache writes $5, 1-hour cache writes $8 per MTok.
// Refusal fallbacks are served by Claude Opus 5 (the only fallback this server
// names; Opus 4.8 is listed in case a sticky route serves it) at $5 / $25,
// cache reads 0.1x, writes 1.25x / 2x. Any model not listed is priced
// conservatively so an unexpected fallback can only over-count, never under-count.

export const PRICES = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8 },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5, cacheWrite5m: 6.25, cacheWrite1h: 10 },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5, cacheWrite5m: 6.25, cacheWrite1h: 10 },
};
const UNKNOWN = { input: 10, output: 50, cacheRead: 1, cacheWrite5m: 12.5, cacheWrite1h: 20 };

export function priceFor(model) {
  return PRICES[model] || UNKNOWN;
}

/**
 * Token estimate for text we send: UTF-8 bytes / 3. Claude Opus 5.5 uses the
 * Opus 4.7+ tokenizer, which produces about 1–1.35x more tokens than older
 * models for the same text (claude-api skill, model-migration.md), so this is
 * not a guaranteed over-estimate: dense JSON, French and non-Latin text can come
 * out above it. The reservation still covers the real cost in practice, because
 * all variable input is reserved at the 1-hour cache-write rate ($8/M, twice the
 * $4/M base rate) and output at the full max_tokens; the settle step charges the
 * real usage either way, and the 64 KB body cap bounds the error.
 */
export function estimateTokens(text) {
  const bytes = new TextEncoder().encode(text).byteLength;
  return Math.ceil(bytes / 3);
}

/**
 * The amount reserved before a call: the most this request can cost on the
 * requested model.
 *  - stableTokens: the site-wide rule book (L0). It is byte-identical for every
 *    player and cached for an hour, so it is reserved at the cache-read price.
 *    When the cache happens to be cold the real charge is higher; see API.md
 *    "Bounds" for how much.
 *  - variableTokens: everything else, reserved at the 1-hour cache-write price,
 *    the dearest input rate.
 *  - maxTokens: the output ceiling (thinking counts as output), at the output price.
 *  - fallback: the refusal-fallback model, when the request names one. A decline
 *    mid-stream is billed at normal rates and the fallback attempt is billed again
 *    at its own model's rates, with its own max_tokens (claude-api skill,
 *    model-migration.md, refusal section). So both attempts are reserved: the
 *    fallback's whole prompt at its 1-hour cache-write rate (its cache may be
 *    cold), the declined attempt's partial text (at most maxTokens) as plain
 *    input, and maxTokens of output.
 */
function parts(model, { stableTokens, variableTokens, fallback }) {
  const p = priceFor(model);
  let input = stableTokens * p.cacheRead + variableTokens * p.cacheWrite1h;
  let perOutputToken = p.output;
  if (fallback) {
    const f = priceFor(fallback);
    input += (stableTokens + variableTokens) * f.cacheWrite1h;
    perOutputToken += f.output + f.input;
  }
  return { input, perOutputToken };
}

export function reservationMicros(model, { stableTokens, variableTokens, maxTokens, fallback = null }) {
  const { input, perOutputToken } = parts(model, { stableTokens, variableTokens, fallback });
  return Math.ceil(input + maxTokens * perOutputToken);
}

/** Output tokens (per attempt) that fit in `budgetMicros` after the input part of the reservation. */
export function maxTokensWithin(model, budgetMicros, { stableTokens, variableTokens, fallback = null }) {
  const { input, perOutputToken } = parts(model, { stableTokens, variableTokens, fallback });
  return Math.floor((budgetMicros - input) / perOutputToken);
}

function usageCost(u, model) {
  const p = priceFor(model);
  const n = (x) => (Number.isFinite(x) && x > 0 ? x : 0);
  let cost = n(u.input_tokens) * p.input + n(u.output_tokens) * p.output + n(u.cache_read_input_tokens) * p.cacheRead;
  const created = n(u.cache_creation_input_tokens);
  const b = u.cache_creation || null;
  if (b) {
    const t5 = n(b.ephemeral_5m_input_tokens);
    const t1 = n(b.ephemeral_1h_input_tokens);
    cost += t5 * p.cacheWrite5m + t1 * p.cacheWrite1h;
    const rest = Math.max(0, created - t5 - t1);
    cost += rest * p.cacheWrite1h;
  } else {
    cost += created * p.cacheWrite1h;
  }
  return cost;
}

/**
 * Actual cost of a finished message in microdollars.
 * With refusal fallbacks, top-level `usage` covers only the attempt that produced
 * the returned message; `usage.iterations` is the per-attempt source of truth
 * (claude-api skill, model-migration.md, refusal section), so every iteration is
 * priced at its own model's rates.
 */
export function messageCostMicros(message, requestedModel) {
  const usage = message && message.usage;
  if (!usage) return null;
  const its = Array.isArray(usage.iterations) ? usage.iterations : null;
  if (its && its.length > 0) {
    let total = 0;
    for (const it of its) total += usageCost(it, it.model || requestedModel);
    return Math.ceil(total);
  }
  return Math.ceil(usageCost(usage, message.model || requestedModel));
}

/** Token totals for logs and the client's ledger (no text). */
export function usageSummary(message) {
  const u = (message && message.usage) || {};
  const its = Array.isArray(u.iterations) ? u.iterations : [];
  return {
    input_tokens: u.input_tokens ?? null,
    output_tokens: u.output_tokens ?? null,
    cache_read_input_tokens: u.cache_read_input_tokens ?? null,
    cache_creation_input_tokens: u.cache_creation_input_tokens ?? null,
    iterations: its.length ? its.map((i) => ({ type: i.type, model: i.model ?? null, input_tokens: i.input_tokens, output_tokens: i.output_tokens })) : undefined,
  };
}
