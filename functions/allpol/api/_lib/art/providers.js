// Live art providers: one table (kind -> ordered rows) and three small fetch adapters, no SDK. A row is used only
// when its provider's key is set (GEMINI_API_KEY, OPENAI_API_KEY, XAI_API_KEY, Pages secrets), so the owner picks
// providers by which secrets exist. The upstream request carries the composed prompt and size parameters only, a
// generic User-Agent, and no Origin, Referer, cookie or player id. Nothing here logs a prompt, a key or a response
// body. Provider facts (model ids, field names, prices) come from documentation summaries that were not verified;
// the owner's 12-image trial (allpol/SETUP.md) confirms them, and a row that fails simply falls to the next.

export const USER_AGENT = "image-client/1.0";
export const TIMEOUT_MS = 45000;
export const MAX_IMAGE_BYTES = 1024 * 1024;
// A JSON answer carrying a 1 MB image in base64 is about 1.4 MB; anything far larger is refused unread.
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export const PROVIDERS = Object.freeze({
  gemini: { key: "GEMINI_API_KEY", baseVar: "GEMINI_BASE_URL", base: "https://generativelanguage.googleapis.com" },
  openai: { key: "OPENAI_API_KEY", baseVar: "OPENAI_BASE_URL", base: "https://api.openai.com" },
  xai: { key: "XAI_API_KEY", baseVar: "XAI_BASE_URL", base: "https://api.x.ai" },
});

// Flat, conservative prices per image in microdollars (the reservation and the minimum settled).
export const PRICE = Object.freeze({ openai: 60000, gemini: 50000, xai: 60000 });

const row = (provider, model, opts) => Object.freeze({ provider, model, priceMicros: PRICE[provider], ...opts });
const plateRows = (aspect, openaiSize) => Object.freeze([
  row("gemini", "gemini-nano-banana-3", { aspect, size: "1K", format: "image/jpeg", personControls: true }),
  row("openai", "gpt-image-2.6-flare", { size: openaiSize, quality: "medium", format: "webp", compression: 75 }),
  row("xai", "grok-imagine-image-2.0", { aspect, size: "1k", quality: "low", format: "b64_json" }),
]);

/** kind -> rows in the order they are tried. */
export const TABLE = Object.freeze({
  wire_scene: Object.freeze([
    row("openai", "gpt-image-2.6-flare", { size: "1536x1024", quality: "low", format: "webp", compression: 70 }),
    row("gemini", "gemini-3.1-flash-lite-image", { aspect: "3:2", size: "1K", format: "image/jpeg", personControls: true }),
    row("xai", "grok-imagine-image-2.0", { aspect: "3:2", size: "1k", quality: "low", format: "b64_json" }),
  ]),
  riding_plate: plateRows("3:2", "1536x1024"),
  trip_postcard: plateRows("3:2", "1536x1024"),
  // 2:1 is not offered by every provider: ask for 16:9 and let the slot crop (object-fit: cover).
  venue_plate: plateRows("16:9", "1536x864"),
});

const hasKey = (env, provider) => typeof env?.[PROVIDERS[provider].key] === "string" && env[PROVIDERS[provider].key].length > 0;

/** The rows of a kind whose provider has a key in this environment. */
export function availableRows(kind, env) {
  return (TABLE[kind] || []).filter((r) => hasKey(env, r.provider));
}

/** Which providers have keys (booleans only). */
export const keyStatus = (env) => ({ gemini: hasKey(env, "gemini"), openai: hasKey(env, "openai"), xai: hasKey(env, "xai") });

/** The type of an image from its first bytes: WebP, JPEG or PNG; anything else is null. */
export function sniff(bytes) {
  const b = bytes;
  if (!b || b.length < 12) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

function b64ToBytes(b64) {
  const clean = String(b64).replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(clean)) return null;
  const bin = atob(clean.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The request for one row: {url, headers, body}. Pure; the tests compare it with what reached the mock. */
export function buildRequest(r, prompt, env) {
  const P = PROVIDERS[r.provider];
  const root = String(env?.[P.baseVar] || P.base).replace(/\/+$/, "");
  const key = env[P.key];
  const headers = { "content-type": "application/json", accept: "application/json", "user-agent": USER_AGENT };
  if (r.provider === "gemini") {
    // JPEG, because a 1K PNG can pass the 1 MB limit.
    const imageConfig = { aspectRatio: r.aspect, imageSize: r.size };
    // Strictest person controls the API is documented to take (unverified field names; see SETUP.md).
    if (r.personControls) Object.assign(imageConfig, { personGeneration: "ALLOW_NONE", prominentPeople: "BLOCK" });
    return {
      url: `${root}/v1beta/models/${encodeURIComponent(r.model)}:generateContent`,
      headers: { ...headers, "x-goog-api-key": key },
      body: { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { ...imageConfig, imageOutputOptions: { mimeType: r.format } } } },
    };
  }
  if (r.provider === "openai") {
    return {
      url: `${root}/v1/images/generations`,
      headers: { ...headers, authorization: `Bearer ${key}` },
      body: { model: r.model, prompt, n: 1, size: r.size, quality: r.quality, output_format: r.format, output_compression: r.compression, moderation: "auto" },
    };
  }
  return {
    url: `${root}/v1/images/generations`,
    headers: { ...headers, authorization: `Bearer ${key}` },
    body: { model: r.model, prompt, n: 1, aspect_ratio: r.aspect, resolution: r.size, quality: r.quality, response_format: "b64_json" },
  };
}

/** The base64 image and the reported usage in a provider's answer. */
export function parseAnswer(provider, json) {
  if (!json || typeof json !== "object") return { b64: null, usageMicros: 0 };
  if (provider === "gemini") {
    let b64 = null;
    for (const c of Array.isArray(json.candidates) ? json.candidates : []) {
      for (const p of Array.isArray(c?.content?.parts) ? c.content.parts : []) {
        const d = p?.inlineData || p?.inline_data;
        if (!b64 && d && typeof d.data === "string") b64 = d.data;
      }
    }
    // The Interactions API shape: steps[].content[] with {type: "image", data}.
    if (!b64) {
      for (const s of Array.isArray(json.steps) ? json.steps : []) {
        for (const c of Array.isArray(s?.content) ? s.content : []) if (!b64 && c?.type === "image" && typeof c.data === "string") b64 = c.data;
      }
    }
    if (!b64 && json.output_image && typeof json.output_image.data === "string") b64 = json.output_image.data;
    const u = json.usageMetadata || json.usage || {};
    const out = Number(u.candidatesTokenCount ?? u.output_tokens ?? u.total_output_tokens) || 0;
    const inp = Number(u.promptTokenCount ?? u.input_tokens) || 0;
    return { b64, usageMicros: out * 30 + Math.ceil(inp * 1.5) };
  }
  const b64 = Array.isArray(json.data) && typeof json.data[0]?.b64_json === "string" ? json.data[0].b64_json : null;
  if (provider === "openai") {
    const u = json.usage || {};
    return { b64, usageMicros: (Number(u.output_tokens) || 0) * 30 + (Number(u.input_tokens) || 0) * 5 };
  }
  return { b64, usageMicros: 0 };
}

/**
 * Ask one row for one picture. {ok: true, bytes, contentType, micros} or {ok: false, reason} with reason
 * 'refused' | 'error' | 'timeout' | 'too_big' | 'not_image'. Never throws; never logs.
 */
export async function callRow(r, prompt, env, fetchImpl = fetch) {
  const req = buildRequest(r, prompt, env);
  let res;
  try {
    res = await fetchImpl(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body), redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    return { ok: false, reason: e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "error" };
  }
  const drain = async () => { try { await res.body?.cancel(); } catch { /* ignore */ } };
  if (res.status === 400 || res.status === 403 || res.status === 422 || res.status === 451) { await drain(); return { ok: false, reason: "refused" }; }
  if (!res.ok) { await drain(); return { ok: false, reason: "error" }; }
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) { await drain(); return { ok: false, reason: "too_big" }; }
  let text;
  try { text = await res.text(); } catch (e) { return { ok: false, reason: e?.name === "TimeoutError" || e?.name === "AbortError" ? "timeout" : "error" }; }
  if (text.length > MAX_RESPONSE_BYTES) return { ok: false, reason: "too_big" };
  let json;
  try { json = JSON.parse(text); } catch { return { ok: false, reason: "not_image" }; }
  const { b64, usageMicros } = parseAnswer(r.provider, json);
  if (!b64) return { ok: false, reason: "refused" };
  if (b64.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8) return { ok: false, reason: "too_big" };
  let bytes;
  try { bytes = b64ToBytes(b64); } catch { bytes = null; }
  if (!bytes) return { ok: false, reason: "not_image" };
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, reason: "too_big" };
  const contentType = sniff(bytes);
  if (!contentType) return { ok: false, reason: "not_image" };
  return { ok: true, bytes, contentType, micros: Math.max(r.priceMicros, Math.ceil(usageMicros)) };
}

/**
 * Walk the kind's available rows until one gives a picture. hooks.before(row) runs before each call (the route
 * reserves the row's price there) and hooks.after(handle, result) after it (settles). Returns the winning result
 * with {provider, model}, or {ok: false, reason, tried} after the last row (or when no row has a key).
 */
export async function generate(kind, prompt, env, { fetchImpl = fetch, before, after } = {}) {
  const rows = availableRows(kind, env);
  const tried = [];
  for (const r of rows) {
    const handle = before ? await before(r) : null;
    const out = await callRow(r, prompt, env, fetchImpl);
    if (after) { try { await after(handle, out, r); } catch { /* the ledger lags at worst */ } }
    tried.push({ provider: r.provider, reason: out.ok ? "ok" : out.reason });
    if (out.ok) return { ...out, provider: r.provider, model: r.model, tried };
  }
  return { ok: false, reason: rows.length ? tried[tried.length - 1].reason : "no_provider", tried };
}
