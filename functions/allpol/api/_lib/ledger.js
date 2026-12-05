// Spend accounting and rate limits in Workers KV (binding ALLPOL_LIMITS).
//
// KV is eventually consistent and has no atomic increment, so nothing here does
// read-modify-write on a counter shared between players. Every request instead
// writes its OWN ledger entries (one key per request, single writer), first with
// the amount reserved, later overwritten with the actual cost. Totals are sums over
// `list()` of a prefix, reading each entry's metadata. A lost update is therefore
// impossible; the only error is staleness, which is bounded (see allpol/API.md, "Bounds").
//
// `list()` results can lag writes by up to 60 s even where the write was made
// (Cloudflare KV docs, "List keys"). So each player also has one small "recent
// writes" key, read with `get()`, which sees same-location writes at once. It is
// written only while the player's in-flight lock is held (one writer at a time),
// and the player's totals merge it over the listing.
//
// Keys (all times UTC):
//   l:<pid>:<YYYY-MM>:<ts>-<rid>        player ledger entry   metadata {u, s, t, d, k}
//   pr:<pid>                            the player's ledger writes of the last few minutes  JSON {e: {<ledger key>: {u, s, t, d, w}}}
//   life:<pid>                          closed-month totals   JSON {u, days, through: "YYYY-MM"}
//   g:<YYYY-MM-DD>:<tier>:<ts>-<rid>    global ledger entry   metadata {u, s}   tier "new" | "est" (expires after 40 days)
//   gsum:<YYYY-MM-DD>                   a closed day's global total  JSON {u, nu}  (expires after 40 days)
//   lock:<pid>                          request in flight     value <rid>       (expires after 10 min)
//   ip:<hash>:<YYYY-MM-DD>:<ts>-<rid>   session issued from a network (hashed)  (expires after 2 days)
// u = microdollars; s = "r" (reserved, call in flight or crashed) or "f" (final).
// No player text, prompt or model output is ever written to KV.

const LOCK_TTL_S = 600;
const GLOBAL_TTL_S = 40 * 24 * 3600; // long enough to roll every day of a month up
const IN_FLIGHT_MS = 15 * 60 * 1000; // > the 10-minute upstream timeout
const RECENT_KEEP_MS = 3 * 60 * 1000; // > the 60 s list lag, with room
const ROLLUP_AFTER_MS = 15 * 60 * 1000; // a day's global total is final this long after it ends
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
  const days = new Set();
  for await (const k of listAll(kv, `l:${pid}:${ym}:`)) {
    const m = k.metadata || {};
    const v = Number(m.u) || 0;
    u += v;
    if (m.s === "f" && v > 0 && m.d) days.add(m.d);
  }
  return { u, days: days.size };
}

/**
 * Lifetime spend and active days in closed months. Rolled up lazily from the
 * ledger, which is never deleted, so a rollup is idempotent and a lost write only
 * costs a recount.
 */
async function closedMonths(kv, pid, createdMs, now) {
  const thisMonth = monthOf(now);
  const lastClosed = prevMonth(thisMonth);
  const createdMonth = monthOf(createdMs);
  if (createdMonth > lastClosed) return { u: 0, days: 0 }; // the player's first month is still open
  const raw = await kv.get(`life:${pid}`);
  let life = null;
  try { life = raw ? JSON.parse(raw) : null; } catch { life = null; }
  if (life && !Number.isFinite(Number(life.days))) life = null; // older record: recount
  if (life && life.through >= lastClosed) return { u: Number(life.u) || 0, days: Number(life.days) || 0 };
  let u = life ? Number(life.u) || 0 : 0;
  let days = life ? Number(life.days) || 0 : 0;
  let ym = life ? nextMonth(life.through) : createdMonth;
  for (let guard = 0; ym <= lastClosed && guard < 240; guard++, ym = nextMonth(ym)) {
    const t = await monthTotals(kv, pid, ym);
    u += t.u;
    days += t.days;
  }
  try {
    await kv.put(`life:${pid}`, JSON.stringify({ u, days, through: lastClosed }));
  } catch { /* recomputed next time */ }
  return { u, days };
}

async function readRecent(kv, pid) {
  try {
    const raw = await kv.get(`pr:${pid}`);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v.e === "object" && v.e !== null ? v : { e: {} };
  } catch {
    return { e: {} };
  }
}

/** Record one ledger write in the player's recent-writes key. Called with the player's lock held. */
async function noteRecent(kv, pid, key, meta, now) {
  const r = await readRecent(kv, pid);
  for (const [k, v] of Object.entries(r.e)) if (!(Number(v.w) > now - RECENT_KEEP_MS)) delete r.e[k];
  r.e[key] = { u: meta.u, s: meta.s, t: meta.t, d: meta.d, w: now };
  await withRetry(() => kv.put(`pr:${pid}`, JSON.stringify(r), { expirationTtl: 3600 }));
}

/**
 * The player's spend, request counts and active days, from their ledger plus the
 * recent-writes key. Entries still marked "r" (reserved) count at the reserved amount.
 */
export async function playerState(kv, pid, createdMs, now) {
  const ym = monthOf(now);
  const today = dayOf(now);
  const hourAgo = now - 3600 * 1000;
  const prefix = `l:${pid}:${ym}:`;
  const entries = new Map();
  for await (const k of listAll(kv, prefix)) entries.set(k.name, k.metadata || {});
  const recent = await readRecent(kv, pid);
  for (const [k, v] of Object.entries(recent.e)) {
    if (k.startsWith(prefix)) entries.set(k, v); // fresher than the listing
  }
  let monthU = 0, dayU = 0, hourN = 0, dayN = 0, inFlight = 0;
  const days = new Set();
  for (const m of entries.values()) {
    const u = Number(m.u) || 0;
    monthU += u;
    if (m.d === today) { dayU += u; dayN += 1; }
    if (Number(m.t) > hourAgo) hourN += 1;
    if (m.s === "r" && Number(m.t) > now - IN_FLIGHT_MS) inFlight += 1; // older: a crashed call
    if (m.s === "f" && u > 0 && m.d) days.add(m.d);
  }
  const closed = await closedMonths(kv, pid, createdMs, now);
  return { dayU, monthU, lifeU: closed.u + monthU, hourN, dayN, inFlight, activeDays: closed.days + days.size };
}

// ---------------------------------------------------------------- global state

// Per-isolate cache of the site-wide totals. Writes made by this isolate are
// applied to the cache immediately; other isolates' writes appear on refresh.
const globalCache = { day: null, at: 0, total: null };
// Closed days' totals, which no longer change: per namespace, day -> {u, nu}.
const closedByKv = new WeakMap();

const tierOfGlobalKey = (name) => name.split(":")[2];

async function dayTotals(kv, day) {
  let u = 0, nu = 0;
  for await (const k of listAll(kv, `g:${day}:`)) {
    const v = (k.metadata && Number(k.metadata.u)) || 0;
    u += v;
    if (tierOfGlobalKey(k.name) === "new") nu += v;
  }
  return { u, nu };
}

/** A past day's global total, rolled up once (and stored) when it is final. */
async function closedDayTotal(kv, day, now) {
  let closedDays = closedByKv.get(kv);
  if (!closedDays || closedDays.size > 100) {
    closedDays = new Map();
    closedByKv.set(kv, closedDays);
  }
  const hit = closedDays.get(day);
  if (hit) return hit;
  try {
    const raw = await kv.get(`gsum:${day}`);
    if (raw) {
      const v = JSON.parse(raw);
      const t = { u: Number(v.u) || 0, nu: Number(v.nu) || 0 };
      closedDays.set(day, t);
      return t;
    }
  } catch { /* recount */ }
  const t = await dayTotals(kv, day);
  if (now >= Date.parse(startOfNextDayIso(Date.parse(day + "T00:00:00Z"))) + ROLLUP_AFTER_MS) {
    closedDays.set(day, t);
    try { await kv.put(`gsum:${day}`, JSON.stringify(t), { expirationTtl: GLOBAL_TTL_S }); } catch { /* recounted */ }
  }
  return t;
}

/**
 * Site-wide spend: today in total (`day`), today by new players (`dayNew`, the
 * new-player pool of DESIGN §14.3) and this month (`month`). Cached per isolate
 * for `cacheMs`.
 */
export async function globalSpent(kv, now, cacheMs) {
  const today = dayOf(now);
  if (globalCache.day === today && globalCache.total && now - globalCache.at < cacheMs) return { ...globalCache.total };
  const t = await dayTotals(kv, today);
  let month = t.u;
  const first = Date.parse(monthOf(now) + "-01T00:00:00Z");
  for (let d = first; dayOf(d) < today; d += 24 * 3600 * 1000) {
    month += (await closedDayTotal(kv, dayOf(d), now)).u;
  }
  globalCache.day = today;
  globalCache.at = now;
  globalCache.total = { day: t.u, dayNew: t.nu, month };
  return { ...globalCache.total };
}

function bumpGlobalCache(day, tier, delta) {
  if (globalCache.day === day && globalCache.total) {
    globalCache.total.day += delta;
    globalCache.total.month += delta;
    if (tier === "new") globalCache.total.dayNew += delta;
  }
}

// ---------------------------------------------------------------- reservations

/**
 * Write the reservation to the player's and the global ledger.
 * `tier` ("new" or "established") picks the global pool. Returns a handle used to settle it.
 */
export async function reserve(kv, { pid, rid, now, micros, kind, tier }) {
  const suffix = entryKeySuffix(now, rid);
  const day = dayOf(now);
  const pool = tier === "new" ? "new" : "est";
  const handle = {
    pid,
    playerKey: `l:${pid}:${monthOf(now)}:${suffix}`,
    globalKey: `g:${day}:${pool}:${suffix}`,
    day,
    pool,
    t: now,
    kind,
    reserved: micros,
  };
  const meta = { u: micros, s: "r", t: now, d: day, k: kind };
  await kv.put(handle.playerKey, "", { metadata: meta });
  await kv.put(handle.globalKey, "", { metadata: { u: micros, s: "r" }, expirationTtl: GLOBAL_TTL_S });
  bumpGlobalCache(day, pool, micros);
  try {
    await noteRecent(kv, pid, handle.playerKey, meta, now);
  } catch { /* the listing catches up within a minute */ }
  return handle;
}

/** Replace the reservation with the actual cost (or keep it, if the cost is unknown). */
export async function settle(kv, handle, actualMicros, now = Date.now()) {
  const u = Math.max(0, Math.ceil(actualMicros));
  const meta = { u, s: "f", t: handle.t, d: handle.day, k: handle.kind };
  await withRetry(() => kv.put(handle.playerKey, "", { metadata: meta }));
  await withRetry(() => kv.put(handle.globalKey, "", { metadata: { u, s: "f" }, expirationTtl: GLOBAL_TTL_S }));
  bumpGlobalCache(handle.day, handle.pool, u - handle.reserved);
  try {
    await noteRecent(kv, handle.pid, handle.playerKey, meta, now);
  } catch { /* the listing catches up within a minute */ }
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
    // KV refuses a second write to one key within a second, and the release
    // (a delete) counts. Wait that out once, then try again if the key is free.
    await sleep(1100);
    const again = await kv.get(key);
    if (again && again !== rid) return false;
    try {
      await kv.put(key, rid, { expirationTtl: LOCK_TTL_S });
    } catch {
      return false;
    }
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
