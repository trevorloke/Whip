// Live art prompts: a request is {kind, slots}; every slot value must be a word of its enum in vocab.js. The prompt
// is the family prefix + a sentence built only from vocab.js tables + the family suffix (style.js), so no text from
// the request, the player or a model can ever reach an image provider.
import { HttpError } from "../http.js";
import { STYLE_VERSION, composeFamilyPrompt } from "./style.js";
import { KINDS } from "./vocab.js";

/** JSON with object keys sorted, so equal slots always give the same key. */
export function stableStringify(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(v[k])).join(",") + "}";
}

const bad = () => new HttpError(400, "bad_request", "Ask for a picture as {kind, slots} with values from the published lists.");
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * The slots, checked and normalised (every value a string from its enum, keys in the kind's order), or a 400.
 * Unknown kind, a missing or extra slot, a value outside its enum or of the wrong type: 400 bad_request.
 */
export function validate(kind, slots) {
  if (typeof kind !== "string" || kind.length > 40 || !own(KINDS, kind)) throw bad();
  if (!slots || typeof slots !== "object" || Array.isArray(slots)) throw bad();
  const k = KINDS[kind];
  const names = Object.keys(k.slots);
  const given = Object.keys(slots);
  if (given.length !== names.length || given.some((n) => !own(k.slots, n))) throw bad();
  const out = {};
  for (const n of names) {
    let v = slots[n];
    if (typeof v === "number" && Number.isInteger(v)) v = String(v);
    if (typeof v !== "string" || v.length > 40 || !k.slots[n].includes(v)) throw bad();
    out[n] = v;
  }
  return out;
}

/** Prefix + sentence + suffix for a validated request. */
export function composePrompt(kind, slots) {
  const s = validate(kind, slots);
  const k = KINDS[kind];
  return composeFamilyPrompt(k.family, k.sentence(s));
}

/** The aspect a kind is made at ('3:2', '2:1'). */
export const aspectOf = (kind) => KINDS[kind]?.aspect || "3:2";

/** First 32 hex characters of SHA-256 over the kind, the stably stringified slots and STYLE_VERSION. */
export async function cacheKey(kind, slots) {
  const s = validate(kind, slots);
  const text = `${kind}\n${stableStringify(s)}\n${STYLE_VERSION}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/** Is this a well-formed cache key (as GET /art/<key> takes)? */
export const isCacheKey = (s) => typeof s === "string" && /^[0-9a-f]{32}$/.test(s);
