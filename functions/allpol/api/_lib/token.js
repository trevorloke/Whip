// Anonymous player tokens: "v1.<payload>.<signature>", HMAC-SHA256 with TOKEN_SECRET.
// Payload: { p: player id, c: created (ms, survives renewals), i: issued (ms), e: expires (ms) }.
// The token carries no tier: "new player" is derived from `c`, which the client cannot forge.

export const TOKEN_TTL_MS = 7 * 24 * 3600 * 1000; // DESIGN §14.2: 7-day expiry
export const RENEW_GRACE_MS = 30 * 24 * 3600 * 1000; // an expired token can be renewed for 30 days

const enc = new TextEncoder();

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map();
async function hmacKey(secret) {
  let k = keyCache.get(secret);
  if (!k) {
    k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
      "verify",
    ]);
    keyCache.set(secret, k);
  }
  return k;
}

export async function signToken(payload, secret) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const data = enc.encode("v1." + body);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), data));
  return `v1.${body}.${b64url(sig)}`;
}

/**
 * Verify a token. Returns { ok, payload, expired } or { ok: false }.
 * crypto.subtle.verify compares in constant time.
 */
export async function verifyToken(token, secret, now = Date.now()) {
  if (typeof token !== "string") return { ok: false };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return { ok: false };
  let sig;
  try {
    sig = fromB64url(parts[2]);
  } catch {
    return { ok: false };
  }
  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), sig, enc.encode("v1." + parts[1]));
  if (!valid) return { ok: false };
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  } catch {
    return { ok: false };
  }
  if (!payload || typeof payload.p !== "string" || !/^p_[0-9a-f]{32}$/.test(payload.p)) return { ok: false };
  if (!Number.isFinite(payload.c) || !Number.isFinite(payload.e)) return { ok: false };
  return { ok: true, payload, expired: now >= payload.e };
}

export function newPlayerId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return "p_" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** A short keyed hash for logs and per-IP counters, so raw IPs and ids are never stored. */
export async function shortHash(value, secret) {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode("h:" + value)));
  return Array.from(sig.slice(0, 8), (x) => x.toString(16).padStart(2, "0")).join("");
}
