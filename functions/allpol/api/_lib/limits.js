// Turning ledger totals into caps, remaining budget and "desk mode" replies.
import { microsToUsd } from "./config.js";
import { startOfNextDayIso, startOfNextMonthIso } from "./ledger.js";

const DAY_MS = 24 * 3600 * 1000;

export function tierOf(cfg, createdMs, now) {
  return now - createdMs < cfg.caps.newPlayerDays * DAY_MS ? "new" : "established";
}

/**
 * Remaining budget under each cap. `binding` names the cap with the least room.
 * Caps (SETUP.md §4): new players' daily cap for their first NEW_PLAYER_DAYS days,
 * then the daily, monthly and lifetime player caps, and the site-wide daily cap.
 */
export function evaluateCaps(cfg, state, globalU, createdMs, now) {
  const tier = tierOf(cfg, createdMs, now);
  const dailyCap = tier === "new" ? cfg.caps.newPlayerDaily : cfg.caps.playerDaily;
  const rows = [
    { cap: tier === "new" ? "new_player_daily" : "player_daily", limit: dailyCap, spent: state.dayU, resets_at: startOfNextDayIso(now) },
    { cap: "player_monthly", limit: cfg.caps.playerMonthly, spent: state.monthU, resets_at: startOfNextMonthIso(now) },
    { cap: "player_lifetime", limit: cfg.caps.playerLifetime, spent: state.lifeU, resets_at: null },
    { cap: "global_daily", limit: cfg.caps.globalDaily, spent: globalU, resets_at: startOfNextDayIso(now) },
  ];
  for (const r of rows) r.remaining = Math.max(0, r.limit - r.spent);
  const binding = rows.reduce((a, b) => (b.remaining < a.remaining ? b : a));
  return { tier, rows, remaining: binding.remaining, binding };
}

/** The player-facing budget object ("GM ink" on the Desk). The global total is not disclosed. */
export function budgetView(cfg, evald, state) {
  const player = evald.rows.filter((r) => r.cap !== "global_daily");
  const global = evald.rows.find((r) => r.cap === "global_daily");
  const playerRemaining = Math.min(...player.map((r) => r.remaining));
  const remaining = Math.min(playerRemaining, global.remaining);
  return {
    tier: evald.tier,
    remaining_usd: microsToUsd(remaining),
    remaining_cents: Math.floor(remaining / 10000),
    caps: Object.fromEntries(
      player.map((r) => [r.cap, { limit_usd: microsToUsd(r.limit), spent_usd: microsToUsd(r.spent), remaining_usd: microsToUsd(r.remaining), resets_at: r.resets_at }]),
    ),
    global_available: global.remaining > 0,
    requests: {
      this_hour: state.hourN,
      per_hour: cfg.requestsPerHour,
      today: state.dayN,
      per_day: cfg.requestsPerDay,
      in_flight: state.inFlight,
    },
    desk_mode: remaining <= 0,
  };
}

/** 429 body when a cap stops a request: the game continues in desk mode (DESIGN §14.6). */
export function cappedBody(binding, kind) {
  const messages = {
    new_player_daily: "Today's GM ink for new players is used up. The week goes on at your desk.",
    player_daily: "Today's GM ink is used up. The week goes on at your desk.",
    player_monthly: "This month's GM ink is used up. The week goes on at your desk.",
    player_lifetime: "This career's GM ink is used up. The game continues at your desk.",
    global_daily: "The game master is resting for today. The week goes on at your desk.",
  };
  return {
    error: "budget_exhausted",
    cap: binding.cap,
    message: messages[binding.cap] || messages.player_daily,
    desk_mode: true,
    hold_for_gm: kind === "judge" || kind === "qp_exchange",
    resets_at: binding.resets_at,
  };
}

export function retryAfterSeconds(iso, now) {
  if (!iso) return null;
  return Math.max(1, Math.ceil((Date.parse(iso) - now) / 1000));
}
