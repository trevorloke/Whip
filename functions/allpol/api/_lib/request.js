// Checking what the client sends and building the Claude request from it.
// The client sends only game data (DESIGN §14.1: "never a prompt"); every piece of
// it travels in a user turn, inside tags, as escaped JSON (§13.6). The rule book
// and the per-turn instructions are server-side text.
import { HttpError } from "./http.js";
import { KINDS, DOC_KINDS } from "./kinds.js";
import { BIBLE_TEXT } from "./bible.js";

const DATA_KEYS = new Set(["campaign_record", "recent", "request", "submission", "doc_kind", "group", "lang"]);
const TOP_KEYS = new Set(["v", "data"]);

/**
 * The refusal-fallback model for the kinds that use one. Named explicitly rather
 * than `fallbacks: "default"`: "default" may route a decline to Claude Opus 4.8,
 * which does not accept the effort-only mid-conversation system message these
 * requests carry, and a fallback request "must be valid as a direct request to
 * that entry's model" (claude-api skill, model-migration.md). Claude Opus 5
 * accepts every part of the request (mid-conversation system messages,
 * per-message effort, structured outputs, 1-hour caching).
 */
export const FALLBACK_MODEL = "claude-opus-5";

/** The kind's settings, for own kind names only ("constructor" and the like are not kinds). */
export function kindOf(kind) {
  return Object.hasOwn(KINDS, kind) ? KINDS[kind] : null;
}

// Bounds on the free-form data fields (DESIGN §13.6, §14.1: the server must not be
// a general-purpose Claude endpoint). Until the shared engine/validate.js defines a
// closed schema per kind, every field is held to a generic shape: identifier-like
// keys, bounded nesting and size, and short strings, each stripped of tag-like and
// role-like tokens like the player's document. `narrate` reports an outcome the
// engine computed, so its data may hold ids, numbers and short labels only.
const KEY_RE = /^[A-Za-z0-9_.:#@-]{1,64}$/;
const MAX_DEPTH = 8;
const MAX_NODES = 4000;
const STRING_LIMITS = {
  campaign_record: 4000, // the bio note (bio_check takes 4000), chronicles of at most 400 words
  recent: 1500,          // recent lines of dialogue, headlines
  request: 1500,         // menus, briefs, NPC cards
};
const NARRATE_STRING_LIMIT = 160;

function boundData(field, value, maxString) {
  let nodes = 0;
  const walk = (v, depth) => {
    if (++nodes > MAX_NODES) throw new HttpError(400, "invalid_field", `\`data.${field}\` is too large.`, { field });
    if (depth > MAX_DEPTH) throw new HttpError(400, "invalid_field", `\`data.${field}\` is nested too deeply.`, { field });
    if (typeof v === "string") {
      if ([...v].length > maxString) {
        throw new HttpError(422, "data_string_too_long", `A text value in \`data.${field}\` is longer than ${maxString} characters.`, { field, max_chars: maxString });
      }
      return sanitizePlayerText(v);
    }
    if (v === null || typeof v === "number" || typeof v === "boolean") return v;
    if (Array.isArray(v)) return v.map((x) => walk(x, depth + 1));
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (!KEY_RE.test(k)) throw new HttpError(400, "invalid_field", `\`data.${field}\` has a key that is not an identifier.`, { field });
      out[k] = walk(x, depth + 1);
    }
    return out;
  };
  return walk(value, 0);
}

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
  const k = kindOf(kind);
  if (!k) throw new HttpError(404, "unknown_kind", "No such GM request kind.");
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
  if (k.checkData) k.checkData(data);
  let out = { ...data };
  for (const key of ["campaign_record", "recent", "request"]) {
    if (data[key] === undefined) continue;
    const limit = kind === "narrate" && key !== "campaign_record" ? NARRATE_STRING_LIMIT : STRING_LIMITS[key];
    out[key] = boundData(key, data[key], limit);
  }
  if (k.prepare) out = k.prepare(out);
  return out;
}

/** The language line of the per-turn instructions. `lang` is checked against a closed list. */
function languageLine(kind, lang) {
  const judged = kind === "judge" || kind === "qp_exchange";
  if (lang === "fr") {
    return "Language: French (lang \"fr\"). The player writes in French; write in-world text (replies, quotes, reactions, headlines) in French." +
      (judged ? " Set lang to \"fr\", grade the document in French and score french_quality." : "");
  }
  return "Language: English (lang \"en\")." + (judged ? " Set lang to \"en\" and french_quality to null." : "");
}

function tagged(tag, attrs, value) {
  const json = value === undefined ? "null" : stableStringify(value);
  return `<${tag}${attrs}>\n${escapeForTags(json)}\n</${tag}>`;
}

/**
 * The end of the instructions when the reply format is not enforced (plainForm). It
 * asks in words for what output_config.format would have guaranteed, and gives the
 * schema in its own order: evidence is written before a score, and the text shown
 * live comes first (schemas.js).
 */
function plainEndingFor(schema) {
  return "\n\nReply with one JSON object and nothing else: no code fence, and no words before it or after it. " +
    "Write every field that the JSON Schema below names, in its order. Where there is nothing to give, write null if the " +
    "field allows null, or an empty list if the field is a list. The object must match this JSON Schema:\n" + JSON.stringify(schema);
}

/**
 * Build the Messages API request (DESIGN §13.7 order):
 *   system  = L0 rule book only (1-hour cache breakpoint; byte-identical for all players):
 *             BIBLE_TEXT, or the kind's own (kinds.js, `rules`)
 *   user    = L1 campaign record as data (1-hour breakpoint; per player)
 *   system  = effort-only message, when the kind's effort is not the pinned "medium"
 *   user    = L2 recent state + L3 request data + the player's document, as data
 *   system  = this turn's instructions (server-side text; the operator channel)
 */
export function buildRequest(kind, data, { model, tier }) {
  const k = kindOf(kind);
  const rules = k.rules || BIBLE_TEXT;
  const schema = k.schema(data);
  const lang = data.lang === "fr" ? "fr" : "en";
  const instructions = k.instructions(data) + " " + languageLine(kind, lang);
  const l1 = tagged("campaign_record", ' source="player+model"', data.campaign_record ?? {});
  const parts = [tagged("recent_state", "", data.recent ?? {}), tagged("request_data", ` kind="${kind}" lang="${lang}"`, data.request ?? {})];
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
  messages.push({ role: "system", content: instructions });

  const betas = ["mid-conversation-output-config-2026-07-01"];
  const params = {
    model,
    max_tokens: k.maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", ...(schema ? { format: { type: "json_schema", schema } } : {}) },
    system: [{ type: "text", text: rules, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages,
    betas,
  };
  // New players get no refusal fallback: it would need a second attempt reserved
  // out of a $0.30 day. A refusal sends them to desk mode instead.
  const fallback = k.fallbacks && tier !== "new" ? FALLBACK_MODEL : null;
  if (fallback) {
    betas.push("server-side-fallback-2026-07-01");
    // The entry's own max_tokens bounds the fallback attempt, which is reserved too.
    params.fallbacks = [{ model: fallback, max_tokens: k.maxTokens }];
  }
  // The estimate covers both forms of the request. The plain form's ending holds the
  // whole schema and a few more words, so it is never shorter than the enforced form.
  const plainEnding = schema ? plainEndingFor(schema) : "";
  const variableText = l1 + parts.join("\n") + instructions + plainEnding;
  return { params, schema, fallback, effort: k.effort, plainEnding, stableText: rules, variableText };
}

/**
 * The same request in its plainest form, for the one retry after a 400 (gm.js).
 *
 * It keeps the model, the rule book and the campaign record with their cache marks,
 * the data, the player's document, the instructions, max_tokens and adaptive thinking.
 * It leaves out every part the service could refuse for a reason of its own:
 *   - output_config.format. "A request that exceeds the internal limits returns a 400
 *     error with the message `Schema is too complex for compilation.`"
 *     (https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules).
 *     The instructions ask for the same JSON in words instead.
 *   - fallbacks and its beta flag. "The API validates the request against every named
 *     model before the first one runs."
 *     (https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback/server-side-fallback/requests)
 *   - the effort-only message and its beta flag. The kind's own effort goes to the top
 *     level: "The top-level `output_config.effort` applies to the whole request."
 *     (https://platform.claude.com/docs/en/build-with-claude/effort)
 * With both flags gone `betas` is left out altogether, so no anthropic-beta header is sent.
 * The instructions still go in a system message inside `messages`. That needs no flag:
 * its page lists "Claude API: stable", and claude-opus-5-5 among the supported models.
 * (https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages)
 * It is built from the request as it was sent, so max_tokens is the reserved one.
 */
export function plainForm(built) {
  const { betas, fallbacks, ...params } = built.params;
  const messages = params.messages.filter((m) => !m.output_config);
  const last = messages.length - 1; // this turn's instructions
  messages[last] = { ...messages[last], content: messages[last].content + built.plainEnding };
  return { ...params, output_config: { effort: built.effort }, messages };
}

/** Set the output ceiling of every attempt (the request and its fallback entry). */
export function setMaxTokens(built, maxTokens) {
  built.params.max_tokens = maxTokens;
  if (Array.isArray(built.params.fallbacks)) {
    built.params.fallbacks = built.params.fallbacks.map((f) => ({ ...f, max_tokens: maxTokens }));
  }
}
