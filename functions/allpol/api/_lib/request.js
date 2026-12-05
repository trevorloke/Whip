// Checking what the client sends and building the Claude request from it.
// The client sends only game data (DESIGN §14.1: "never a prompt"); every piece of
// it travels in a user turn, inside tags, as escaped JSON (§13.6). The rule book
// and the per-turn instructions are server-side text.
import { HttpError } from "./http.js";
import { KINDS, DOC_KINDS } from "./kinds.js";
import { BIBLE_TEXT } from "./bible.js";

const DATA_KEYS = new Set(["campaign_record", "recent", "request", "submission", "doc_kind", "group", "lang"]);
const TOP_KEYS = new Set(["v", "data"]);

/** JSON with sorted keys, so the same data always produces the same bytes (cache-friendly). */
export function stableStringify(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + stableStringify(v[k])).join(",") + "}";
}

/** Escape characters that could close or open a tag, so data can never leave its tags. */
function escapeForTags(jsonText) {
  return jsonText.replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

/** §13.6: strip tag-like and role-like tokens from player text before it is contained. */
export function sanitizePlayerText(text) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<\/?[A-Za-z!?/][^<>]{0,300}>/g, " ")
    .replace(/^[ \t]*(human|assistant|system|user|developer|tool)[ \t]*:/gim, "$1 -");
}

/** §13.6 pre-filters on a player document. Returns an error code or null. */
export function prefilterSubmission(text, maxChars) {
  if (typeof text !== "string") return "submission_not_text";
  const chars = [...text];
  if (chars.length === 0) return "submission_empty";
  if (chars.length > maxChars) return "submission_too_long";
  const visible = chars.filter((c) => !/\s/u.test(c));
  const letters = visible.filter((c) => /\p{L}/u.test(c)).length;
  if (visible.length === 0 || letters / visible.length < 0.4) return "submission_not_enough_letters";
  if (/(.)\1{19,}/su.test(text)) return "submission_repeated_characters";
  if (/(\S{2,12})(?:\s*\1){15,}/su.test(text)) return "submission_repeated_text";
  return null;
}

/** Validate the client's body for a kind. Throws HttpError(4xx) with a fixed message. */
export function parseGmBody(kind, body) {
  const k = KINDS[kind];
  for (const key of Object.keys(body)) {
    if (!TOP_KEYS.has(key)) throw new HttpError(400, "unknown_field", "The body may contain only `v` and `data`.");
  }
  if (body.v !== undefined && body.v !== 1) throw new HttpError(400, "unsupported_version", "Only v: 1 is supported.");
  const data = body.data;
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new HttpError(400, "missing_data", "`data` must be an object.");
  }
  for (const key of Object.keys(data)) {
    if (!DATA_KEYS.has(key)) throw new HttpError(400, "unknown_field", "`data` has a field this endpoint does not accept.");
  }
  for (const key of ["campaign_record", "recent", "request"]) {
    const v = data[key];
    if (v !== undefined && (v === null || (typeof v !== "object" && typeof v !== "string"))) {
      throw new HttpError(400, "invalid_field", `\`data.${key}\` must be an object or a string.`);
    }
  }
  if (data.lang !== undefined && data.lang !== "en" && data.lang !== "fr") {
    throw new HttpError(400, "invalid_field", "`data.lang` must be \"en\" or \"fr\".");
  }
  if (data.group !== undefined && typeof data.group !== "boolean") {
    throw new HttpError(400, "invalid_field", "`data.group` must be true or false.");
  }
  if (data.doc_kind !== undefined) {
    if (kind !== "judge" || !DOC_KINDS.includes(data.doc_kind)) {
      throw new HttpError(400, "invalid_field", "`data.doc_kind` is not one of the document kinds.");
    }
  }
  if (k.submission > 0) {
    if (data.submission === undefined) throw new HttpError(422, "submission_missing", "This request needs `data.submission`.");
    const err = prefilterSubmission(data.submission, k.submission);
    if (err) {
      throw new HttpError(422, err, "The document was not sent to the game master. Check its length and that it is readable text.", {
        max_chars: k.submission,
      });
    }
  } else if (data.submission !== undefined) {
    throw new HttpError(400, "unknown_field", "This request does not take a submission.");
  }
  return data;
}

function tagged(tag, attrs, value) {
  const json = value === undefined ? "null" : stableStringify(value);
  return `<${tag}${attrs}>\n${escapeForTags(json)}\n</${tag}>`;
}

/**
 * Build the Messages API request (DESIGN §13.7 order):
 *   system  = L0 bible only (1-hour cache breakpoint; byte-identical for all players)
 *   user    = L1 campaign record as data (1-hour breakpoint; per player)
 *   system  = effort-only message, when the kind's effort is not the pinned "medium"
 *   user    = L2 recent state + L3 request data + the player's document, as data
 *   system  = this turn's instructions (server-side text; the operator channel)
 */
export function buildRequest(kind, data, { model, maxTokens }) {
  const k = KINDS[kind];
  const schema = k.schema(data);
  const l1 = tagged("campaign_record", ' source="player+model"', data.campaign_record ?? {});
  const parts = [tagged("recent_state", "", data.recent ?? {}), tagged("request_data", ` kind="${kind}"`, data.request ?? {})];
  if (k.submission > 0) {
    parts.push(tagged("player_document", ' source="player"', sanitizePlayerText(data.submission)));
  }
  const messages = [
    { role: "user", content: [{ type: "text", text: l1, cache_control: { type: "ephemeral", ttl: "1h" } }] },
  ];
  if (k.effort !== "medium") {
    messages.push({ role: "system", content: [], output_config: { effort: k.effort } });
  }
  messages.push({ role: "user", content: [{ type: "text", text: parts.join("\n") }] });
  messages.push({ role: "system", content: k.instructions(data) });

  const betas = ["mid-conversation-output-config-2026-07-01"];
  const params = {
    model,
    max_tokens: maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", ...(schema ? { format: { type: "json_schema", schema } } : {}) },
    system: [{ type: "text", text: BIBLE_TEXT, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages,
    betas,
  };
  if (k.fallbacks) {
    betas.push("server-side-fallback-2026-07-01");
    params.fallbacks = "default";
  }
  const variableText = l1 + parts.join("\n") + k.instructions(data) + (schema ? stableStringify(schema) : "");
  return { params, schema, stableText: BIBLE_TEXT, variableText };
}
