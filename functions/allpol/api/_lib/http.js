// HTTP helpers: JSON replies, origin policy, bounded body reading.
// Error replies carry a short code and a fixed message. They never echo request
// bodies, upstream error text, prompts or secrets.

export const MAX_BODY_BYTES = 64 * 1024; // DESIGN §13.6 pre-filter: body ≤ 64 KB

const BASE_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};

export function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...BASE_HEADERS, ...extraHeaders },
  });
}

export function errorJson(status, code, message, extra = {}, headers = {}) {
  return json(status, { error: code, message, ...extra }, headers);
}

/** True when the Origin is the site itself or (if allowed) a localhost dev server. */
export function originAllowed(origin, cfg) {
  if (!origin) return false;
  const o = origin.replace(/\/+$/, "");
  if (cfg.allowedOrigins.includes(o)) return true;
  if (cfg.allowLocalhost) {
    return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(o);
  }
  return false;
}

export function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "600",
    vary: "Origin",
  };
}

export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/** Read the request body as UTF-8 text, refusing anything over `limit` bytes. */
export async function readBodyText(request, limit = MAX_BODY_BYTES) {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) {
    throw new HttpError(413, "body_too_large", `Request body is limited to ${limit} bytes.`);
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      try { await reader.cancel(); } catch { /* ignore */ }
      throw new HttpError(413, "body_too_large", `Request body is limited to ${limit} bytes.`);
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

export async function readJson(request, limit = MAX_BODY_BYTES) {
  const ct = request.headers.get("content-type") || "";
  if (!/^application\/json\b/i.test(ct)) {
    throw new HttpError(415, "unsupported_media_type", "Send the body as application/json.");
  }
  const text = await readBodyText(request, limit);
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("not an object");
    return v;
  } catch {
    throw new HttpError(400, "invalid_json", "The body must be a JSON object.");
  }
}

export function bearerToken(request) {
  const h = request.headers.get("authorization") || "";
  const m = /^Bearer\s+([A-Za-z0-9._~-]{10,2048})$/.exec(h.trim());
  return m ? m[1] : null;
}

/** Best-effort client IP (Cloudflare sets CF-Connecting-IP in production). */
export function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || "unknown";
}

/**
 * The client's network, for per-network limits: an IPv4 address as is, an IPv6
 * address cut to its /64. One home line or server gets a whole /64 (2^64
 * addresses), so counting full IPv6 addresses would limit nothing.
 * IPv4-mapped IPv6 (::ffff:1.2.3.4) counts as the IPv4 address.
 */
export function clientNet(request) {
  return networkOf(clientIp(request));
}

export function networkOf(ip) {
  const addr = String(ip).trim().toLowerCase().replace(/%.*$/, ""); // drop a zone id
  if (!addr.includes(":")) return addr;
  const mapped = /^(?:0{0,4}:){0,5}:?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(addr);
  if (mapped) return mapped[1];
  const halves = addr.split("::");
  if (halves.length > 2) return addr;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  // An embedded IPv4 tail (a:b::1.2.3.4) is two groups; it lies outside the /64 either way.
  const tailGroups = tail.reduce((n, g) => n + (g.includes(".") ? 2 : 1), 0);
  const fill = halves.length === 2 ? 8 - head.length - tailGroups : 0;
  if (fill < 0) return addr;
  const groups = [...head, ...Array(fill).fill("0"), ...tail];
  const first4 = groups.slice(0, 4);
  if (first4.length < 4 || first4.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return addr;
  return first4.map((g) => parseInt(g, 16).toString(16)).join(":") + "::/64";
}

/** The Cloudflare location serving this request, used to shard nothing but logs. */
export function colo(request) {
  return (request.cf && request.cf.colo) || "local";
}
