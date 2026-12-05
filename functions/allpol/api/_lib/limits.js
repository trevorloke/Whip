// Turning ledger totals into caps, remaining budget and "desk mode" replies.
import { microsToUsd } from "./config.js";
import { startOfNextDayIso, startOfNextMonthIso } from "./ledger.js";

const DAY_MS = 24 * 3600 * 1000;

/**
 * DESIGN §14.3: a new anonymous session stays on the new-player cap "until it has
 * 3 days of history": at least NEW_PLAYER_DAYS since the token was first issued
 * AND spending on at least NEW_PLAYER_DAYS distinct (UTC) days. Age alone is not
 * enough, or idle tokens could be stockpiled and aged into the $10 tier.
 */
export function tierOf(cfg, createdMs, now, activeDays = 0) {
  const days = cfg.caps.newPlayerDays;
  const aged = now - createdMs >= days * DAY_MS;
  const active = (Number(activeDays) || 0) >= days;
  return aged && active ? "established" : "new";
}

/**
 * Remaining budget under each cap. `binding` names the cap with the least room.
 * Caps (SETUP.md §4): the new-player daily cap until the player is established
 * (tierOf), then the daily cap; the monthly and lifetime player caps; and the
 * site-wide caps: the daily total, the new-player pool (new players only, so
 * sessions rotated by an abuser exhaust it first and alone, DESIGN §14.3), and
 * the monthly total (kept under the Anthropic workspace spend limit).
 * `global` is {day, dayNew, month} from globalSpent.
 */
export function evaluateCaps(cfg, state, global, createdMs, now) {
  const tier = tierOf(cfg, createdMs, now, state.activeDays);
  const dailyCap = tier === "new" ? cfg.caps.newPlayerDaily : cfg.caps.playerDaily;
  const rows = [
    { cap: tier === "new" ? "new_player_daily" : "player_daily", limit: dailyCap, spent: state.dayU, resets_at: startOfNextDayIso(now) },
    { cap: "player_monthly", limit: cfg.caps.playerMonthly, spent: state.monthU, resets_at: startOfNextMonthIso(now) },
    { cap: "player_lifetime", limit: cfg.caps.playerLifetime, spent: state.lifeU, resets_at: null },
    { cap: "global_daily", limit: cfg.caps.globalDaily, spent: global.day, resets_at: startOfNextDayIso(now) },
    { cap: "global_monthly", limit: cfg.caps.globalMonthly, spent: global.month, resets_at: startOfNextMonthIso(now) },
  ];
  if (tier === "new") {
    rows.push({ cap: "global_new_daily", limit: cfg.caps.globalNewDaily, spent: global.dayNew, resets_at: startOfNextDayIso(now) });
  }
  for (const r of rows) r.remaining = Math.max(0, r.limit - r.spent);
  const binding = rows.reduce((a, b) => (b.remaining < a.remaining ? b : a));
  return { tier, rows, remaining: binding.remaining, binding };
}

/** The player-facing budget object ("GM ink" on the Desk). The global total is not disclosed. */
export function budgetView(cfg, evald, state) {
  const player = evald.rows.filter((r) => !r.cap.startsWith("global_"));
  const global = evald.rows.filter((r) => r.cap.startsWith("global_"));
  const playerRemaining = Math.min(...player.map((r) => r.remaining));
  const globalRemaining = Math.min(...global.map((r) => r.remaining));
  const remaining = Math.min(playerRemaining, globalRemaining);
  return {
    tier: evald.tier,
    remaining_usd: microsToUsd(remaining),
    remaining_cents: Math.floor(remaining / 10000),
    caps: Object.fromEntries(
      player.map((r) => [r.cap, { limit_usd: microsToUsd(r.limit), spent_usd: microsToUsd(r.spent), remaining_usd: microsToUsd(r.remaining), resets_at: r.resets_at }]),
    ),
    global_available: globalRemaining > 0,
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
    global_new_daily: "The game master is resting for today. The week goes on at your desk.",
    global_monthly: "The game master is resting until next month. The game continues at your desk.",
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
