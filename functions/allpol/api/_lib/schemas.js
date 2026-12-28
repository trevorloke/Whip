// JSON schemas for structured outputs (output_config.format), DESIGN §13.3.
// Rules followed: every object has additionalProperties:false and lists every
// property in `required` (optional values are nullable instead); scores are enum
// integers; no length or range keywords (lengths are enforced in code, in the
// shared engine/validate.js still to be written). Fields shown live to the player
// (reply, minister_reply) come first so the client can parse them incrementally.
//
// The judge schema is real (bible@0.2): evidence comes before score in each
// dimension so the model quotes before it grades (§13.5), `rewrite` gives one
// concrete improvement, and fact_pack_id is limited to the bible's fact ids.
// Question Period reuses the judge's fields; the other kinds' shapes come from
// the game (allpol/engine/gm-schemas.js).
import { FACT_IDS } from "./bible.js";

const str = { type: "string" };
const nullable = (s) => ({ anyOf: [s, { type: "null" }] });
const arr = (items) => ({ type: "array", items });
const obj = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const score = { type: "integer", enum: [0, 1, 2, 3, 4] };
const dim = obj({ evidence: str, score });

export const JUDGE_FLAGS = [
  "off_party_line", "attacks_own_leader", "factual_error", "anachronism", "unparliamentary",
  "defamatory_real_person", "offensive", "meta_tampering", "too_short", "plagiarised_or_generic",
  "local_hook", "crosses_floor_signal", "fabrication", "burns_source",
];

const judgeProps = {
  kind_echo: str,
  lang: { type: "string", enum: ["en", "fr"] },
  scores: obj({
    clarity: dim,
    message: dim,
    relevance: dim,
    persuasion: dim,
    audience_fit: dim,
    authenticity: dim,
  }),
  risk: score,
  french_quality: nullable(score),
  flags: arr({ type: "string", enum: JUDGE_FLAGS }),
  factual_errors: arr(obj({ claim: str, fact_pack_id: { type: "string", enum: [...FACT_IDS, "none"] } })),
  weakest_point: str,
  strongest_point: str,
  standout_reason: nullable(str),
  rewrite: obj({ original: str, revised: str }),
  topics: arr(str),
  reactions: arr(obj({ npc_id: str, line: str })),
  quotable: nullable(str),
  headline_if_picked_up: nullable(str),
  advice: arr(str),
};

export const JUDGE_SCHEMA = obj(judgeProps);

// Question Period: the judge's fields (this file's, so the rubric, risk 0-4, the
// fact ids and the rewrite match the judge) plus the exchange. minister_reply comes
// first so it streams to the player as it is written.
export const QP_SCHEMA = obj({
  minister_reply: str,
  minister_npc_id: str,
  ...judgeProps,
  exchange_edge: { type: "string", enum: ["player", "even", "minister"] },
  speaker_intervention: { type: "string", enum: ["none", "order", "withdraw"] },
  clip_worthy: { type: "boolean" },
});

// The conversation, end-of-week and compaction shapes are the game's own
// (allpol/engine/gm-schemas.js, GM-CONTRACT.md §5), imported so the server and the
// client's validator (allpol/engine/validate.js) can never disagree.
export { NPC_SCHEMA, NPC_GROUP_SCHEMA, WORLD_SCHEMA, COMPACT_SCHEMA, GM_ANSWER_SCHEMA } from "../../../../allpol/engine/gm-schemas.js";

// §13.2 says "flags only"; the flag list is a placeholder until §3's bio rules are written up.
export const BIO_FLAGS = ["real_person_allegation", "offensive", "meta_tampering", "anachronism", "implausible", "too_powerful"];
export const BIO_SCHEMA = obj({ flags: arr({ type: "string", enum: BIO_FLAGS }) });

// ------------------------------------------------------------------ validation
// A small validator for the subset used above. Workers forbid eval/new Function,
// so schema compilers like Ajv's runtime compile cannot run here (DESIGN §13.3).

export function validate(schema, value, path = "$", errors = [], depth = 0) {
  if (errors.length > 20 || depth > 32) return errors;
  if (schema.anyOf) {
    const ok = schema.anyOf.some((s) => validate(s, value, path, [], depth + 1).length === 0);
    if (!ok) errors.push(`${path}: matches no allowed shape`);
    return errors;
  }
  const t = schema.type;
  const typeOk =
    (t === "string" && typeof value === "string") ||
    (t === "integer" && Number.isInteger(value)) ||
    (t === "number" && typeof value === "number" && Number.isFinite(value)) ||
    (t === "boolean" && typeof value === "boolean") ||
    (t === "null" && value === null) ||
    (t === "array" && Array.isArray(value)) ||
    (t === "object" && value !== null && typeof value === "object" && !Array.isArray(value));
  if (!typeOk) {
    errors.push(`${path}: expected ${t}`);
    return errors;
  }
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: not an allowed value`);
  if (t === "array" && schema.items) value.forEach((v, i) => validate(schema.items, v, `${path}[${i}]`, errors, depth + 1));
  if (t === "object") {
    const props = schema.properties || {};
    for (const k of schema.required || []) if (!(k in value)) errors.push(`${path}.${k}: missing`);
    for (const k of Object.keys(value)) {
      if (k in props) validate(props[k], value[k], `${path}.${k}`, errors, depth + 1);
      else if (schema.additionalProperties === false) errors.push(`${path}.${k}: not allowed`);
    }
  }
  return errors;
}

// ------------------------------------------------------------------ plain replies
// The one retry after a 400 is sent without output_config.format (request.js, plainForm),
// so the service no longer guarantees the shape of the reply. These functions make a
// plain reply fit the schema where that is safe; validate() then decides, as for any reply.

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Where the object of a reply begins: the first brace with a key after it. A plain reply may put words, even with a brace, before it. */
const objectStart = (s) => /\{\s*"/.exec(s)?.index ?? s.indexOf("{");

// The fields that are the reply itself, over all kinds. The other fields go with them. A
// reply whose main fields are all missing or empty is no reply: filling the gaps would give
// the player an empty fortnight, where the desk can write a full one.
const MAIN_FIELDS = ["world_desk", "week_summary", "person_1", "story_1_body", "reply", "replies", "minister_reply", "answer", "chronicle"];
const isEmpty = (v) => v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length);

/**
 * Keys the schema does not know are dropped. A missing list becomes [], a missing nullable
 * field null, a missing text at the top level "" (null counts as missing). So does the deck
 * or the body of a headline, because the game's papers write a story that has none. In a
 * list, an item that still does not fit is dropped. Anything else is left for validate() to
 * refuse. `repairs` counts the fields filled and the items dropped. What was done inside an
 * item that is dropped in the end does not count.
 */
export function conform(schema, value, repairs = { filled: 0, dropped: 0 }, top = true) {
  const attempt = (s, v) => {
    const inside = { filled: 0, dropped: 0 };
    const out = conform(s, v, inside, false);
    if (validate(s, out).length) return null;
    repairs.filled += inside.filled;
    repairs.dropped += inside.dropped;
    return { out };
  };
  const fill = (v) => {
    repairs.filled++;
    return v;
  };
  if (schema.anyOf) {
    if (value === undefined || value === null) {
      if (!schema.anyOf.some((s) => s.type === "null")) return value;
      return value === null ? null : fill(null);
    }
    for (const s of schema.anyOf) {
      const fits = attempt(s, value);
      if (fits) return fits.out;
    }
    return value;
  }
  if (schema.type === "array") {
    if (value === undefined || value === null) return fill([]);
    if (!Array.isArray(value)) return value;
    const kept = value.map((v) => attempt(schema.items, v)).filter(Boolean);
    repairs.dropped += value.length - kept.length;
    return kept.map((k) => k.out);
  }
  if (schema.type === "object") {
    if (!isObject(value)) return value;
    const isHeadline = "deck" in schema.properties;
    const out = {};
    for (const [key, s] of Object.entries(schema.properties)) {
      let v = conform(s, Object.hasOwn(value, key) ? value[key] : undefined, repairs, false);
      const mayBeEmpty = top || (isHeadline && (key === "deck" || key === "body"));
      if (mayBeEmpty && s.type === "string" && !s.enum && (v === undefined || v === null)) v = fill("");
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  return value;
}

/**
 * A plain reply as an object that fits the schema where possible. The whole text is tried
 * first, then from the start of the object to the last } (a code fence, or words around it).
 * Throws when neither is JSON. An object whose one key is not the schema's, and holds an
 * object with keys that are, is a wrapped reply: the inner object is used. A reply with none
 * of the schema's keys, or with nothing in its main fields, is not repaired at all: what is
 * empty is left out, so validate() refuses it and the desk writes the answer.
 */
export function readPlain(schema, text, repairs) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    value = JSON.parse(text.slice(Math.max(0, objectStart(text)), text.lastIndexOf("}") + 1));
  }
  const known = (v) => isObject(v) && Object.keys(v).some((k) => Object.hasOwn(schema.properties, k));
  if (isObject(value) && !known(value)) {
    const inner = Object.values(value);
    if (inner.length !== 1 || !known(inner[0])) return value;
    value = inner[0];
  }
  const main = MAIN_FIELDS.filter((k) => Object.hasOwn(schema.properties, k));
  if (isObject(value) && main.length && main.every((k) => !Object.hasOwn(value, k) || isEmpty(value[k]))) {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !main.includes(k)));
  }
  return conform(schema, value, repairs);
}

// ------------------------------------------------------------------ replies that are cut
// A reply can end in the middle (stop_reason "max_tokens"), and a plain one can go wrong in the middle: one quotation
// mark that was not escaped is enough. It has been written and paid for, so for a kind whose fields stand by themselves
// (kinds.js, `parts`) every field that is whole is used.

const LITERAL = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/;
const MAX_DEPTH = 8;

/**
 * The whole parts of a JSON text that may end, or go wrong, in the middle: { value, cut }, or null when nothing is whole.
 * `cut` is false when the text was complete.
 *
 * It never builds a value itself. It finds how far the text is good JSON, goes back to the last point where a part was
 * whole, closes the open brackets, and lets JSON.parse read the result. A part is whole when it is a field of the reply
 * with its value, or an item of a list of the reply, and the comma or bracket after it has come. That mark must be there
 * because a number can go on (12 of 1234), and because a quotation mark that was not escaped ends a text too early; what
 * follows it is then no comma. An item that is cut anywhere is left out altogether.
 */
export function wholeParts(text) {
  const s = String(text);
  const from = objectStart(s);
  if (from < 0) return null;
  const stack = []; // "{" or "[" of every open container
  let i = from;
  let best = null;  // the last whole point: { end, open } (open: the containers to close)
  const parse = (t) => { try { return JSON.parse(t); } catch { return undefined; } };
  const string = () => { // from an opening quotation mark to the one that ends it; false when there is none, or it is no JSON
    const at = i;
    for (i++; i < s.length; i++) {
      if (s[i] === "\\") i++;
      else if (s[i] === '"') { i++; return parse(s.slice(at, i)) !== undefined; }
    }
    return false;
  };
  // Only the reply's own fields and lists may be cut short, never something inside an item of a list.
  const mark = (end) => {
    const list = stack.indexOf("[");
    if (list < 0 || list === stack.length - 1) best = { end, open: stack.slice() };
  };
  let want = "value"; // what may come next
  for (;;) {
    while (i < s.length && /[\s\uFEFF]/.test(s[i])) i++;
    if (i >= s.length) break;
    const c = s[i];
    const top = stack[stack.length - 1];
    if (want.startsWith("value")) {
      if (c === "]" && want === "value-or-end") { stack.pop(); i++; want = "after"; continue; }
      if (c === "{" || c === "[") {
        if (stack.length >= MAX_DEPTH) break;
        stack.push(c);
        i++;
        want = c === "{" ? "key-or-end" : "value-or-end";
        mark(i);
        continue;
      }
      if (c === '"') { if (!string()) break; want = "after"; continue; }
      const at = i;
      while (i < s.length && /[-+.\w]/.test(s[i])) i++;
      if (i >= s.length || !LITERAL.test(s.slice(at, i))) break;
      want = "after";
    } else if (want.startsWith("key")) {
      if (c === "}" && want === "key-or-end") {
        stack.pop();
        i++;
        if (!stack.length) { want = "done"; break; }
        want = "after";
        continue;
      }
      if (c !== '"' || !string()) break;
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s[i] !== ":") break;
      i++;
      want = "value";
    } else if (c === ",") {
      mark(i);
      i++;
      want = top === "{" ? "key" : "value";
    } else if (c === (top === "{" ? "}" : "]")) {
      mark(i);
      stack.pop();
      i++;
      if (!stack.length) { want = "done"; break; }
    } else break; // the text went wrong here; what was whole before it still counts
  }
  if (want === "done") {
    const value = parse(s.slice(from, i));
    if (value !== undefined) return { value, cut: false };
  }
  if (!best) return null;
  const value = parse(s.slice(from, best.end) + best.open.reverse().map((c) => (c === "{" ? "}" : "]")).join(""));
  return value === undefined ? null : { value, cut: true };
}

/**
 * What can be used of a reply made of plain text fields: { output, used }, where `output` fits the schema and holds every
 * text that came whole, "" for the others, and `used` counts them. Null when no text is whole.
 */
export function readWhole(schema, text) {
  let value = wholeParts(text)?.value;
  const known = (v) => isObject(v) && Object.keys(v).some((k) => Object.hasOwn(schema.properties, k));
  if (isObject(value) && !known(value)) value = Object.values(value).find(known); // the reply inside one more object
  if (!isObject(value)) return null;
  const whole = (k) => (Object.hasOwn(value, k) && typeof value[k] === "string" && value[k].trim() ? value[k] : "");
  const output = Object.fromEntries(Object.keys(schema.properties).map((k) => [k, whole(k)]));
  const used = Object.values(output).filter(Boolean).length;
  return used ? { output, used } : null;
}
