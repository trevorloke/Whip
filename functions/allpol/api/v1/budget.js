// GET /allpol/api/v1/budget — the player's remaining caps ("GM ink" on the Desk).
import { readConfig, configStatus } from "../_lib/config.js";
import { errorJson, json } from "../_lib/http.js";
import { authenticate } from "../_lib/auth.js";
import { playerState, globalSpent } from "../_lib/ledger.js";
import { evaluateCaps, budgetView } from "../_lib/limits.js";

export async function onRequestGet({ request, env }) {
  const status = configStatus(env);
  if (!status.token_secret || !status.kv) {
    return errorJson(503, "not_configured", "The game master is not set up on this deployment.", { desk_mode: true });
  }
  const cfg = readConfig(env);
  const now = Date.now();
  const { pid, created } = await authenticate(request, env, now);
  const state = await playerState(env.ALLPOL_LIMITS, pid, created, now);
  const globalU = await globalSpent(env.ALLPOL_LIMITS, now, cfg.globalCacheMs);
  const evald = evaluateCaps(cfg, state, globalU, created, now);
  return json(200, budgetView(cfg, evald, state));
}
