// Spend accounting and rate limits in Workers KV (binding ALLPOL_LIMITS).
//
// KV is eventually consistent and has no atomic increment, so nothing here does
// read-modify-write on a shared counter. Every request instead writes its OWN
// ledger entries (one key per request, single writer), first with the amount
// reserved, later overwritten with the actual cost. Totals are sums over
// `list()` of a prefix, reading each entry's metadata. A lost update is therefore
// impossible; the only error is staleness, which is bounded (see allpol/API.md, "Bounds").
//
// Keys (all times UTC):
//   l:<pid>:<YYYY-MM>:<ts>-<rid>   player ledger entry   metadata {u, s, t, d}
//   life:<pid>                     closed-month total    JSON {u, through: "YYYY-MM"}
//   g:<YYYY-MM-DD>:<ts>-<rid>      global ledger entry   metadata {u, s}   (expires after 3 days)
//   lock:<pid>                     request in flight     value <rid>       (expires after 10 min)
//   ip:<hash>:<YYYY-MM-DD>:<ts>-<rid>  session issued from an IP (hashed)  (expires after 2 days)
// u = microdollars; s = "r" (reserved, call in flight or crashed) or "f" (final).
// No player text, prompt or model output is ever written to KV.

const LOCK_TTL_S = 600;
const GLOBAL_TTL_S = 3 * 24 * 3600;
const IP_TTL_S = 2 * 24 * 3600;

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
export const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);

function nextMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
function prevMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function startOfNextDayIso(ms) {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString();
}
export function startOfNextMonthIso(ms) {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** KV allows one write per second to the same key; retry a put/delete that is refused. */
async function withRetry(fn, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      await sleep(1100 * (i + 1));
    }
  }
  throw lastErr;
}

async function* listAll(kv, prefix) {
  let cursor;
  for (let page = 0; page < 200; page++) {
    const res = await kv.list({ prefix, cursor });
    for (const k of res.keys) yield k;
    if (res.list_complete || !res.cursor) return;
    cursor = res.cursor;
  }
}

function entryKeySuffix(now, rid) {
  return `${String(now).padStart(13, "0")}-${rid}`;
}

// ---------------------------------------------------------------- player state

async function monthTotals(kv, pid, ym) {
  let u = 0;
  for await (const k of listAll(kv, `l:${pid}:${ym}:`)) u += (k.metadata && Number(k.metadata.u)) || 0;
  return u;
}

/**
 * Lifetime spend in closed months. Rolled up lazily from the ledger, which is
 * never deleted, so a rollup is idempotent and a lost write only costs a recount.
 */
async function closedMonthsTotal(kv, pid, createdMs, now) {
  const thisMonth = monthOf(now);
  const lastClosed = prevMonth(thisMonth);
  const raw = await kv.get(`life:${pid}`);
  let life = null;
  try { life = raw ? JSON.parse(raw) : null; } catch { life = null; }
  const createdMonth = monthOf(createdMs);
  if (createdMonth > lastClosed) return 0; // the player's first month is still open
  if (life && life.through >= lastClosed) return Number(life.u) || 0;
  let u = life ? Number(life.u) || 0 : 0;
  let ym = life ? nextMonth(life.through) : createdMonth;
  for (let guard = 0; ym <= lastClosed && guard < 240; guard++, ym = nextMonth(ym)) {
    u += await monthTotals(kv, pid, ym);
  }
  try {
    await kv.put(`life:${pid}`, JSON.stringify({ u, through: lastClosed }));
  } catch { /* recomputed next time */ }
  return u;
}

/**
 * The player's spend and request counts, from their ledger.
 * Entries still marked "r" (reserved) count at the reserved amount.
 */
export async function playerState(kv, pid, createdMs, now) {
  const ym = monthOf(now);
  const today = dayOf(now);
  const hourAgo = now - 3600 * 1000;
  let monthU = 0, dayU = 0, hourN = 0, dayN = 0, inFlight = 0;
  for await (const k of listAll(kv, `l:${pid}:${ym}:`)) {
    const m = k.metadata || {};
    const u = Number(m.u) || 0;
    monthU += u;
    if (m.d === today) { dayU += u; dayN += 1; }
    if (Number(m.t) > hourAgo) hourN += 1;
    if (m.s === "r") inFlight += 1;
  }
  const closed = await closedMonthsTotal(kv, pid, createdMs, now);
  return { dayU, monthU, lifeU: closed + monthU, hourN, dayN, inFlight };
}

// ---------------------------------------------------------------- global state

// Per-isolate cache of today's global total. Writes made by this isolate are
// applied to the cache immediately; other isolates' writes appear on refresh.
const globalCache = { day: null, u: 0, at: 0 };

export async function globalSpent(kv, now, cacheMs) {
  const today = dayOf(now);
  if (globalCache.day === today && now - globalCache.at < cacheMs) return globalCache.u;
  let u = 0;
  for await (const k of listAll(kv, `g:${today}:`)) u += (k.metadata && Number(k.metadata.u)) || 0;
  globalCache.day = today;
  globalCache.u = u;
  globalCache.at = now;
  return u;
}

function bumpGlobalCache(day, delta) {
  if (globalCache.day === day) globalCache.u += delta;
}

// ---------------------------------------------------------------- reservations

/**
 * Write the reservation to the player's and the global ledger.
 * Returns a handle used to settle it.
 */
export async function reserve(kv, { pid, rid, now, micros, kind }) {
  const suffix = entryKeySuffix(now, rid);
  const day = dayOf(now);
  const handle = {
    playerKey: `l:${pid}:${monthOf(now)}:${suffix}`,
    globalKey: `g:${day}:${suffix}`,
    day,
    t: now,
    kind,
    reserved: micros,
  };
  await kv.put(handle.playerKey, "", { metadata: { u: micros, s: "r", t: now, d: day, k: kind } });
  await kv.put(handle.globalKey, "", { metadata: { u: micros, s: "r" }, expirationTtl: GLOBAL_TTL_S });
  bumpGlobalCache(day, micros);
  return handle;
}

/** Replace the reservation with the actual cost (or keep it, if the cost is unknown). */
export async function settle(kv, handle, actualMicros) {
  const u = Math.max(0, Math.ceil(actualMicros));
  await withRetry(() =>
    kv.put(handle.playerKey, "", { metadata: { u, s: "f", t: handle.t, d: handle.day, k: handle.kind } }),
  );
  await withRetry(() => kv.put(handle.globalKey, "", { metadata: { u, s: "f" }, expirationTtl: GLOBAL_TTL_S }));
  bumpGlobalCache(handle.day, u - handle.reserved);
  return u;
}

// ---------------------------------------------------------------- in-flight lock

/**
 * One request in flight per player (DESIGN §14.3). KV has no compare-and-set,
 * so this is write-then-verify: write our id, wait briefly, read it back. Two
 * racing requests at the same location both read the last writer's id, so only
 * one proceeds. Requests racing from different Cloudflare locations can both
 * pass; the ledger still records both, so the cost is bounded (API.md, "Bounds").
 */
export async function acquireLock(kv, pid, rid, verifyMs) {
  const key = `lock:${pid}`;
  const current = await kv.get(key);
  if (current && current !== rid) return false;
  try {
    await kv.put(key, rid, { expirationTtl: LOCK_TTL_S });
  } catch {
    return false; // another request wrote this key within the last second
  }
  if (verifyMs > 0) await sleep(verifyMs);
  const check = await kv.get(key);
  return check === rid;
}

export async function releaseLock(kv, pid, rid) {
  const key = `lock:${pid}`;
  try {
    const current = await kv.get(key);
    if (current === rid) await withRetry(() => kv.delete(key), 3);
  } catch { /* expires on its own after LOCK_TTL_S */ }
}

export async function lockHeld(kv, pid) {
  return !!(await kv.get(`lock:${pid}`));
}

// ---------------------------------------------------------------- sessions per IP

export async function ipSessionsToday(kv, ipHash, now) {
  let n = 0;
  for await (const _ of listAll(kv, `ip:${ipHash}:${dayOf(now)}:`)) n += 1;
  return n;
}

export async function recordIpSession(kv, ipHash, now, rid) {
  await kv.put(`ip:${ipHash}:${dayOf(now)}:${entryKeySuffix(now, rid)}`, "", { expirationTtl: IP_TTL_S });
}
