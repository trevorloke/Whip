// Settings for the AllPol API, read from the Pages project's environment.
// Plain settings live in wrangler.toml [vars]; the two secrets (ANTHROPIC_API_KEY,
// TOKEN_SECRET) are set with `wrangler pages secret put` and never appear in the repo.
//
// This file is a helper module: it exports no onRequest* handler, so Pages does
// not turn it into a route. Nothing under functions/ is uploaded as a static asset.

const DEFAULTS = {
  MODEL: "claude-opus-5-5",
  NEW_PLAYER_DAILY_USD: "0.30",
  NEW_PLAYER_DAYS: "3",
  PLAYER_DAILY_USD: "10.00",
  PLAYER_MONTHLY_USD: "100.00",
  PLAYER_LIFETIME_USD: "300.00",
  GLOBAL_DAILY_USD: "100.00",
  GLOBAL_NEW_DAILY_USD: "10.00",
  GLOBAL_MONTHLY_USD: "90.00",
  ALLOWED_ORIGINS: "https://whip-4wt.pages.dev",
  ALLOW_LOCALHOST: "false", // production refuses localhost; local dev and tests pass ALLOW_LOCALHOST=true
  SESSIONS_PER_IP_DAILY: "5",
  REQUESTS_PER_HOUR: "120",
  REQUESTS_PER_DAY: "400",
  HEARTBEAT_SECONDS: "5",
  REPLY_SECONDS: "115", // the longest wait for a reply that can be used in part (kinds.js, `parts`); then it is stopped
  GLOBAL_CACHE_SECONDS: "10",
  LOCK_VERIFY_MS: "150",
  // Live art (API.md "Live art"). Inert until an image provider key is set; "off" is the kill switch.
  ART_LIVE: "on",
  ART_DAILY_USD: "2.00",
  ART_MONTHLY_USD: "20.00",
  ART_DAILY_IMAGES: "60",
  ART_PLAYER_DAILY_IMAGES: "6",
};

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : Number(fallback);
}

/** Dollars (as configured) to integer microdollars, the unit every ledger uses. */
export function usdToMicros(usd) {
  return Math.round(Number(usd) * 1e6);
}

export function microsToUsd(micros) {
  return Math.round(micros) / 1e6;
}

export function readConfig(env) {
  const get = (k) => (env[k] !== undefined && env[k] !== "" ? String(env[k]) : DEFAULTS[k]);
  return {
    model: get("MODEL"),
    caps: {
      newPlayerDaily: usdToMicros(num(get("NEW_PLAYER_DAILY_USD"), DEFAULTS.NEW_PLAYER_DAILY_USD)),
      newPlayerDays: num(get("NEW_PLAYER_DAYS"), DEFAULTS.NEW_PLAYER_DAYS),
      playerDaily: usdToMicros(num(get("PLAYER_DAILY_USD"), DEFAULTS.PLAYER_DAILY_USD)),
      playerMonthly: usdToMicros(num(get("PLAYER_MONTHLY_USD"), DEFAULTS.PLAYER_MONTHLY_USD)),
      playerLifetime: usdToMicros(num(get("PLAYER_LIFETIME_USD"), DEFAULTS.PLAYER_LIFETIME_USD)),
      globalDaily: usdToMicros(num(get("GLOBAL_DAILY_USD"), DEFAULTS.GLOBAL_DAILY_USD)),
      globalNewDaily: usdToMicros(num(get("GLOBAL_NEW_DAILY_USD"), DEFAULTS.GLOBAL_NEW_DAILY_USD)),
      globalMonthly: usdToMicros(num(get("GLOBAL_MONTHLY_USD"), DEFAULTS.GLOBAL_MONTHLY_USD)),
    },
    allowedOrigins: get("ALLOWED_ORIGINS")
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean),
    allowLocalhost: get("ALLOW_LOCALHOST") === "true",
    sessionsPerIpDaily: num(get("SESSIONS_PER_IP_DAILY"), DEFAULTS.SESSIONS_PER_IP_DAILY),
    requestsPerHour: num(get("REQUESTS_PER_HOUR"), DEFAULTS.REQUESTS_PER_HOUR),
    requestsPerDay: num(get("REQUESTS_PER_DAY"), DEFAULTS.REQUESTS_PER_DAY),
    heartbeatMs: Math.max(1, num(get("HEARTBEAT_SECONDS"), DEFAULTS.HEARTBEAT_SECONDS)) * 1000,
    replyMs: num(get("REPLY_SECONDS"), DEFAULTS.REPLY_SECONDS) * 1000,
    globalCacheMs: num(get("GLOBAL_CACHE_SECONDS"), DEFAULTS.GLOBAL_CACHE_SECONDS) * 1000,
    lockVerifyMs: num(get("LOCK_VERIFY_MS"), DEFAULTS.LOCK_VERIFY_MS),
    // Only for local tests against a mock upstream. Never set in wrangler.toml or the dashboard.
    anthropicBaseUrl: env.ANTHROPIC_BASE_URL ? String(env.ANTHROPIC_BASE_URL) : undefined,
    // Turnstile on new sessions (DESIGN §14.2): enforced once the TURNSTILE_SECRET secret is set.
    turnstileSecret: typeof env.TURNSTILE_SECRET === "string" && env.TURNSTILE_SECRET ? env.TURNSTILE_SECRET : null,
    // Only for local tests against a mock siteverify. Never set in wrangler.toml or the dashboard.
    turnstileVerifyUrl: env.TURNSTILE_VERIFY_URL ? String(env.TURNSTILE_VERIFY_URL) : "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    art: {
      live: get("ART_LIVE") === "on",
      dailyMicros: usdToMicros(num(get("ART_DAILY_USD"), DEFAULTS.ART_DAILY_USD)),
      monthlyMicros: usdToMicros(num(get("ART_MONTHLY_USD"), DEFAULTS.ART_MONTHLY_USD)),
      dailyImages: num(get("ART_DAILY_IMAGES"), DEFAULTS.ART_DAILY_IMAGES),
      playerDailyImages: num(get("ART_PLAYER_DAILY_IMAGES"), DEFAULTS.ART_PLAYER_DAILY_IMAGES),
      // Only for local tests against a mock provider. Never set in wrangler.toml or the dashboard.
      baseUrls: {
        gemini: env.GEMINI_BASE_URL ? String(env.GEMINI_BASE_URL) : undefined,
        openai: env.OPENAI_BASE_URL ? String(env.OPENAI_BASE_URL) : undefined,
        xai: env.XAI_BASE_URL ? String(env.XAI_BASE_URL) : undefined,
      },
    },
  };
}

const set = (v) => typeof v === "string" && v.length > 0;

/** Live art: is it switched on, and which image provider keys are set. Booleans only: never values. */
export function artStatus(env) {
  return { live: readConfig(env).art.live, gemini: set(env.GEMINI_API_KEY), openai: set(env.OPENAI_API_KEY), xai: set(env.XAI_API_KEY) };
}

/** What is missing for the GM endpoints to work. Booleans only: never values. */
export function configStatus(env) {
  return {
    anthropic_key: typeof env.ANTHROPIC_API_KEY === "string" && env.ANTHROPIC_API_KEY.length > 0,
    token_secret: typeof env.TOKEN_SECRET === "string" && env.TOKEN_SECRET.length >= 32,
    kv: !!(env.ALLPOL_LIMITS && typeof env.ALLPOL_LIMITS.get === "function"),
    turnstile: typeof env.TURNSTILE_SECRET === "string" && env.TURNSTILE_SECRET.length > 0,
  };
}
