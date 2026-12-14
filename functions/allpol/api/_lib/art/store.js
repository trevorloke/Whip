// Live art storage and spend in the existing KV namespace (binding ALLPOL_LIMITS), beside the game master's ledger
// and under prefixes of its own, so the GM's caps and the budget view are untouched. An image is paid for once and
// served to every player. Like _lib/ledger.js, nothing does read-modify-write on a shared counter: every request
// writes its own ledger entries (single writer), and totals are sums over list() of a prefix. Listing can lag a
// write by up to 60 s, so this isolate also remembers its own recent writes and merges them over the listing; the
// remaining lag can overshoot a cap by a few images at most (allpol/API.md, "Bounds").
//
// Keys (all times UTC):
//   art:i:<key>                       the picture's bytes        metadata {ct, p, t, b}  (content type, provider, ms, bytes)
//   art:m:<key>                       marker, read on every POST JSON {ct, t, b}
//   art:x:<key>                       in-flight lock             value <rid>            (expires after 120 s)
//   art:n:<key>                       every provider failed      "1"                    (expires after 6 h)
//   art:d:<key>                       retired by the owner       any value              (the POST answers drawn)
//   as:<YYYY-MM-DD>:<ts>-<rid>        site-wide art spend entry  metadata {u, s}        (expires after 40 days)
//   ap:<pid>:<YYYY-MM-DD>:<ts>-<rid>  the player's art entry     metadata {u, s}        (expires after 2 days)
// u = microdollars; s = "r" (reserved, call in flight) or "f" (final). No prompt or player text is ever stored.

export const LOCK_TTL_S = 120;
export const NEGATIVE_TTL_S = 6 * 3600;
const SITE_TTL_S = 40 * 24 * 3600;
const PLAYER_TTL_S = 2 * 24 * 3600;
const RECENT_KEEP_MS = 3 * 60 * 1000;

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
export const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const suffix = (now, rid) => `${String(now).padStart(13, "0")}-${rid}`;

async function withRetry(fn, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) { last = e; await sleep(1100 * (i + 1)); }
  }
  throw last;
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

// ------------------------------------------------------------------------------------------------ pictures

/** The marker for a key ({ct, t, b}) or null. */
export async function getMarker(kv, key) {
  try {
    const raw = await kv.get(`art:m:${key}`);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
}

/** Store the bytes with their metadata, then the marker (so a marker never points at missing bytes). */
export async function putImage(kv, key, bytes, { ct, p, t }) {
  const meta = { ct, p, t, b: bytes.byteLength };
  await withRetry(() => kv.put(`art:i:${key}`, bytes, { metadata: meta }));
  await withRetry(() => kv.put(`art:m:${key}`, JSON.stringify({ ct, t, b: meta.b })));
  return meta;
}

/** {bytes: ArrayBuffer, ct} or null. */
export async function getImage(kv, key) {
  const r = await kv.getWithMetadata(`art:i:${key}`, { type: "arrayBuffer" });
  if (!r || !r.value) return null;
  return { bytes: r.value, ct: r.metadata?.ct || null };
}

/** Has the owner retired this picture? */
export async function isDenied(kv, key) {
  return (await kv.get(`art:d:${key}`)) !== null;
}

/** Remove a retired picture's bytes and marker (the deny key stays). */
export async function dropImage(kv, key) {
  try { await kv.delete(`art:m:${key}`); } catch { /* retried next time */ }
  try { await kv.delete(`art:i:${key}`); } catch { /* retried next time */ }
}

export async function hasNegative(kv, key) {
  return (await kv.get(`art:n:${key}`)) !== null;
}

/** Every provider failed for this key: do not try it again for a while. */
export async function putNegative(kv, key) {
  try { await kv.put(`art:n:${key}`, "1", { expirationTtl: NEGATIVE_TTL_S }); } catch { /* best effort */ }
}

// ------------------------------------------------------------------------------------------------ lock

/**
 * One generation per picture at a time, write-then-verify like ledger.acquireLock: write our id, wait, read it
 * back. Two racing requests at one location both read the last writer's id, so only one proceeds.
 */
export async function lock(kv, key, rid, verifyMs = 150) {
  const k = `art:x:${key}`;
  const cur = await kv.get(k);
  if (cur && cur !== rid) return false;
  try {
    await kv.put(k, rid, { expirationTtl: LOCK_TTL_S });
  } catch {
    return false;
  }
  if (verifyMs > 0) await sleep(verifyMs);
  return (await kv.get(k)) === rid;
}

export async function unlock(kv, key, rid) {
  const k = `art:x:${key}`;
  try {
    if ((await kv.get(k)) === rid) await withRetry(() => kv.delete(k), 2);
  } catch { /* expires on its own */ }
}

export async function lockHeld(kv, key) {
  return (await kv.get(`art:x:${key}`)) !== null;
}

// ------------------------------------------------------------------------------------------------ spend

// This isolate's own ledger writes of the last few minutes, merged over listings (which can lag a minute).
const recentByKv = new WeakMap();
function recent(kv, now) {
  let m = recentByKv.get(kv);
  if (!m) { m = new Map(); recentByKv.set(kv, m); }
  for (const [k, v] of m) if (!(v.w > now - RECENT_KEEP_MS)) m.delete(k);
  return m;
}

async function entries(kv, prefix, now) {
  const out = new Map();
  for await (const k of listAll(kv, prefix)) out.set(k.name, k.metadata || {});
  for (const [k, v] of recent(kv, now)) if (k.startsWith(prefix)) out.set(k, v);
  return out;
}

/** Site-wide art spend today and this month, and today's pictures (entries with money on them). */
export async function artSpent(kv, now) {
  const day = dayOf(now);
  let dayMicros = 0, monthMicros = 0, dayImages = 0;
  for (const [name, m] of await entries(kv, `as:${monthOf(now)}`, now)) {
    const u = Number(m.u) || 0;
    monthMicros += u;
    if (name.startsWith(`as:${day}:`)) { dayMicros += u; if (u > 0) dayImages += 1; }
  }
  return { dayMicros, monthMicros, dayImages };
}

/** Pictures this player has caused to be made (or in flight) today. */
export async function playerImagesToday(kv, pid, now) {
  let n = 0;
  for (const m of (await entries(kv, `ap:${pid}:${dayOf(now)}:`, now)).values()) if ((Number(m.u) || 0) > 0) n += 1;
  return n;
}

/** Reserve one call's flat price in the site and player ledgers. Returns the handle settleArt takes. */
export async function reserveArt(kv, { pid, rid, now, micros }) {
  const s = suffix(now, rid);
  const h = { siteKey: `as:${dayOf(now)}:${s}`, playerKey: `ap:${pid}:${dayOf(now)}:${s}`, reserved: micros };
  const meta = { u: micros, s: "r" };
  await kv.put(h.siteKey, "", { metadata: meta, expirationTtl: SITE_TTL_S });
  await kv.put(h.playerKey, "", { metadata: meta, expirationTtl: PLAYER_TTL_S });
  const r = recent(kv, now);
  r.set(h.siteKey, { ...meta, w: now });
  r.set(h.playerKey, { ...meta, w: now });
  return h;
}

/** Replace the reservation with what was spent (zero after a refusal or an error). */
export async function settleArt(kv, h, micros, now = Date.now()) {
  const u = Math.max(0, Math.ceil(Number(micros) || 0));
  const meta = { u, s: "f" };
  const r = recent(kv, now);
  r.set(h.siteKey, { ...meta, w: now });
  r.set(h.playerKey, { ...meta, w: now });
  await withRetry(() => kv.put(h.siteKey, "", { metadata: meta, expirationTtl: SITE_TTL_S }));
  await withRetry(() => kv.put(h.playerKey, "", { metadata: meta, expirationTtl: PLAYER_TTL_S }));
  return u;
}

/** Is there room under every cap for one more picture at `micros`? */
export function artRoom(cfgArt, spent, playerImages, micros) {
  return spent.dayMicros + micros <= cfgArt.dailyMicros
    && spent.monthMicros + micros <= cfgArt.monthlyMicros
    && spent.dayImages < cfgArt.dailyImages
    && playerImages < cfgArt.playerDailyImages;
}
