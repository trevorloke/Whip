// POST /allpol/api/v1/session — issue or renew an anonymous player token.
// With a valid (or recently expired) token in Authorization, the same player gets
// a fresh 7-day token. Without one, a new anonymous player is created: limited per
// network per day (SESSIONS_PER_IP_DAILY; an IPv6 address counts as its /64), and,
// once the TURNSTILE_SECRET secret is set, only after a Turnstile check
// (DESIGN §14.2). New players start on the new-player cap.
import { readConfig, configStatus } from "../_lib/config.js";
import { bearerToken, clientIp, clientNet, errorJson, json, readBodyText, HttpError } from "../_lib/http.js";
import { signToken, verifyToken, newPlayerId, shortHash, TOKEN_TTL_MS, RENEW_GRACE_MS } from "../_lib/token.js";
import { ipSessionsToday, recordIpSession, startOfNextDayIso, dayOf, playerState } from "../_lib/ledger.js";
import { tierOf } from "../_lib/limits.js";

// Per-isolate count of sessions issued per network today, so a network over its
// limit is refused without touching KV. KV is still the shared count.
const issued = new Map(); // netHash -> {day, n}

function tooMany(now) {
  const retry = Math.max(1, Math.ceil((Date.parse(startOfNextDayIso(now)) - now) / 1000));
  return errorJson(429, "too_many_sessions", "Too many new sessions from this network today. Keep using your existing session.", { desk_mode: true, retry_after_s: retry }, { "retry-after": String(retry) });
}

/** The optional JSON body: {"turnstile_token": "..."} (a Turnstile token is at most 2048 characters). */
function parseBody(text) {
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
  } catch { /* fall through */ }
  throw new HttpError(400, "invalid_json", "The body must be empty or a JSON object.");
}

async function turnstileOk(cfg, token, ip) {
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return false;
  try {
    const res = await fetch(cfg.turnstileVerifyUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: cfg.turnstileSecret, response: token, remoteip: ip }),
    });
    if (!res.ok) return false;
    const out = await res.json();
    return out && out.success === true;
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  const status = configStatus(env);
  if (!status.token_secret || !status.kv) {
    return errorJson(503, "not_configured", "The game master is not set up on this deployment.", { desk_mode: true });
  }
  const cfg = readConfig(env);
  const kv = env.ALLPOL_LIMITS;
  const now = Date.now();
  const body = parseBody(await readBodyText(request, 4096)); // refuse large bodies

  const old = bearerToken(request);
  if (old) {
    const v = await verifyToken(old, env.TOKEN_SECRET, now);
    if (v.ok && now < v.payload.e + RENEW_GRACE_MS) {
      const payload = { p: v.payload.p, c: v.payload.c, i: now, e: now + TOKEN_TTL_MS };
      const state = await playerState(kv, payload.p, payload.c, now);
      return json(200, sessionBody(await signToken(payload, env.TOKEN_SECRET), payload, tierOf(cfg, payload.c, now, state.activeDays), true));
    }
  }

  // A new player. Cheapest refusals first: memory, then KV, then Turnstile.
  const netHash = await shortHash(clientNet(request), env.TOKEN_SECRET);
  const today = dayOf(now);
  let mem = issued.get(netHash);
  if (!mem || mem.day !== today) mem = { day: today, n: 0 };
  if (mem.n >= cfg.sessionsPerIpDaily) return tooMany(now);
  const n = Math.max(mem.n, await ipSessionsToday(kv, netHash, now));
  if (n >= cfg.sessionsPerIpDaily) {
    if (issued.size > 10000) issued.clear();
    issued.set(netHash, { day: today, n });
    return tooMany(now);
  }
  if (cfg.turnstileSecret && !(await turnstileOk(cfg, body.turnstile_token, clientIp(request)))) {
    return errorJson(403, "turnstile_failed", "The browser check did not pass. Reload the page and try again.", { desk_mode: true });
  }
  if (issued.size > 10000) issued.clear();
  issued.set(netHash, { day: today, n: n + 1 });
  const rid = crypto.randomUUID();
  await recordIpSession(kv, netHash, now, rid);
  const payload = { p: newPlayerId(), c: now, i: now, e: now + TOKEN_TTL_MS };
  return json(201, sessionBody(await signToken(payload, env.TOKEN_SECRET), payload, tierOf(cfg, payload.c, now, 0), false));
}

function sessionBody(token, payload, tier, renewed) {
  return {
    token,
    player_id: payload.p,
    renewed,
    tier,
    expires_at: new Date(payload.e).toISOString(),
  };
}
