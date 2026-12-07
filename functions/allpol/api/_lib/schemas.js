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
