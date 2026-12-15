// Image providers for the build-time generator (tools/art/generate.mjs). Three small adapters, plain fetch, no SDK.
// The request carries the composed prompt and the size only, with a generic User-Agent; no Origin, Referer, cookie
// or anything that names the project. Keys come from the environment only and are never printed or written. Base
// URLs can be pointed at a local mock with *_BASE_URL (tests only). Provider facts (models, fields) were taken from
// documentation summaries and are not verified: a failed call names the provider and the HTTP status, never the key.

export const USER_AGENT = 'image-client/1.0';
export const TIMEOUT_MS = 120000;
export const MAX_BYTES = 12 * 1024 * 1024;

/** The providers in the order the generator tries them when --provider is not given. */
export const PROVIDERS = {
  gemini: { key: 'GEMINI_API_KEY', baseVar: 'GEMINI_BASE_URL', base: 'https://generativelanguage.googleapis.com', model: 'gemini-nano-banana-3' },
  openai: { key: 'OPENAI_API_KEY', baseVar: 'OPENAI_BASE_URL', base: 'https://api.openai.com', model: 'gpt-image-2.6-flare' },
  xai: { key: 'XAI_API_KEY', baseVar: 'XAI_BASE_URL', base: 'https://api.x.ai', model: 'grok-imagine-image-2.0' },
};

/** Which providers have a key in this environment (names only). */
export const available = (env = process.env) => Object.keys(PROVIDERS).filter((p) => typeof env[PROVIDERS[p].key] === 'string' && env[PROVIDERS[p].key].length > 0);

/** The aspect each provider is asked for (a slot's aspect, or the nearest the provider offers; import crops). */
export function sizeFor(provider, aspect) {
  if (provider === 'openai') return aspect === '4:5' || aspect === '3:4' ? '1024x1536' : aspect === '1:1' ? '1024x1024' : '1536x1024';
  if (provider === 'gemini') return { '2:1': '16:9', '3:1': '21:9', '4:1': '21:9' }[aspect] || aspect;
  return { '2:1': '16:9', '3:1': '21:9', '4:1': '21:9', '4:5': '3:4' }[aspect] || aspect;
}

/** The type of an image from its first bytes: WebP, JPEG or PNG; anything else is null. */
export function sniff(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: 'image/png', ext: 'png' };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  return null;
}

export class ArtError extends Error {
  constructor(kind, provider, detail = '') { super(`${provider}: ${kind}${detail ? ` (${detail})` : ''}`); this.kind = kind; this.provider = provider; }
}

/** The request each provider gets: { url, headers, body }. Pure: the tests compare it with what reached the mock. */
export function buildRequest(provider, { prompt, aspect }, { key, base }) {
  const P = PROVIDERS[provider];
  if (!P) throw new Error(`unknown provider: ${provider}`);
  const root = String(base || P.base).replace(/\/+$/, '');
  const headers = { 'content-type': 'application/json', 'user-agent': USER_AGENT };
  if (provider === 'gemini') {
    return { url: `${root}/v1beta/models/${P.model}:generateContent`, headers: { ...headers, 'x-goog-api-key': key },
      body: { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: sizeFor('gemini', aspect), imageSize: '1K' } } } };
  }
  if (provider === 'openai') {
    return { url: `${root}/v1/images/generations`, headers: { ...headers, authorization: `Bearer ${key}` },
      body: { model: P.model, prompt, n: 1, size: sizeFor('openai', aspect), output_format: 'webp' } };
  }
  return { url: `${root}/v1/images/generations`, headers: { ...headers, authorization: `Bearer ${key}` },
    body: { model: P.model, prompt, n: 1, aspect_ratio: sizeFor('xai', aspect), response_format: 'b64_json' } };
}

/** The base64 image in a provider's answer, or null. */
export function pickImage(provider, json) {
  if (!json || typeof json !== 'object') return null;
  if (provider === 'gemini') {
    for (const c of json.candidates || []) for (const p of c?.content?.parts || []) { const d = p.inlineData || p.inline_data; if (d?.data) return d.data; }
    for (const s of json.steps || []) for (const c of s?.content || []) if (c?.type === 'image' && c.data) return c.data;
    return null;
  }
  return json.data?.[0]?.b64_json || null;
}

/**
 * Ask one provider for one picture. Returns { bytes: Uint8Array, contentType, ext }; throws ArtError with kind
 * 'refused' | 'error' | 'timeout' | 'too_big' | 'not_image'. The key is used in the header only.
 */
export async function generateImage(provider, job, { env = process.env, fetchImpl = fetch } = {}) {
  const P = PROVIDERS[provider];
  const key = env[P.key];
  if (!key) throw new ArtError('error', provider, `no ${P.key} in the environment`);
  const req = buildRequest(provider, job, { key, base: env[P.baseVar] });
  let res;
  try {
    res = await fetchImpl(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body), signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error', referrerPolicy: 'no-referrer' });
  } catch (e) {
    throw new ArtError(e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'timeout' : 'error', provider, e?.name || 'network');
  }
  if (res.status === 400 || res.status === 403 || res.status === 422) throw new ArtError('refused', provider, `HTTP ${res.status}`);
  if (!res.ok) throw new ArtError('error', provider, `HTTP ${res.status}`);
  let json;
  try { json = await res.json(); } catch { throw new ArtError('not_image', provider, 'not JSON'); }
  const b64 = pickImage(provider, json);
  if (!b64) throw new ArtError('refused', provider, 'no image in the answer');
  if (b64.length > (MAX_BYTES * 4) / 3 + 4) throw new ArtError('too_big', provider);
  const bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  if (bytes.length > MAX_BYTES) throw new ArtError('too_big', provider);
  const kind = sniff(bytes);
  if (!kind) throw new ArtError('not_image', provider);
  return { bytes, contentType: kind.type, ext: kind.ext };
}
