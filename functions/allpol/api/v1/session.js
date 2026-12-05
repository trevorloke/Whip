// POST /allpol/api/v1/session — issue or renew an anonymous player token.
// With a valid (or recently expired) token in Authorization, the same player gets
// a fresh 7-day token. Without one, a new anonymous player is created, limited
// per IP per day (SESSIONS_PER_IP_DAILY). New players start on the new-player cap.
import { readConfig, configStatus } from "../_lib/config.js";
import { bearerToken, clientIp, errorJson, json, readBodyText } from "../_lib/http.js";
import { signToken, verifyToken, newPlayerId, shortHash, TOKEN_TTL_MS, RENEW_GRACE_MS } from "../_lib/token.js";
import { ipSessionsToday, recordIpSession, startOfNextDayIso } from "../_lib/ledger.js";
import { tierOf } from "../_lib/limits.js";

export async function onRequestPost({ request, env }) {
  const status = configStatus(env);
  if (!status.token_secret || !status.kv) {
    return errorJson(503, "not_configured", "The game master is not set up on this deployment.", { desk_mode: true });
  }
  const cfg = readConfig(env);
  const now = Date.now();
  await readBodyText(request, 1024); // no body is needed; refuse large ones

  const old = bearerToken(request);
  if (old) {
    const v = await verifyToken(old, env.TOKEN_SECRET, now);
    if (v.ok && now < v.payload.e + RENEW_GRACE_MS) {
      const payload = { p: v.payload.p, c: v.payload.c, i: now, e: now + TOKEN_TTL_MS };
      return json(200, sessionBody(await signToken(payload, env.TOKEN_SECRET), payload, cfg, now, true));
    }
  }

  const ipHash = await shortHash(clientIp(request), env.TOKEN_SECRET);
  if ((await ipSessionsToday(env.ALLPOL_LIMITS, ipHash, now)) >= cfg.sessionsPerIpDaily) {
    const retry = Math.max(1, Math.ceil((Date.parse(startOfNextDayIso(now)) - now) / 1000));
    return errorJson(429, "too_many_sessions", "Too many new sessions from this network today. Keep using your existing session.", { desk_mode: true, retry_after_s: retry }, { "retry-after": String(retry) });
  }
  const rid = crypto.randomUUID();
  await recordIpSession(env.ALLPOL_LIMITS, ipHash, now, rid);
  const payload = { p: newPlayerId(), c: now, i: now, e: now + TOKEN_TTL_MS };
  return json(201, sessionBody(await signToken(payload, env.TOKEN_SECRET), payload, cfg, now, false));
}

function sessionBody(token, payload, cfg, now, renewed) {
  return {
    token,
    player_id: payload.p,
    renewed,
    tier: tierOf(cfg, payload.c, now),
    expires_at: new Date(payload.e).toISOString(),
  };
}
