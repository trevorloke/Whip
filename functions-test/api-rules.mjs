// The Messages API's documented rules that can be checked without calling it, for the
// mock service (mock-anthropic.mjs) and for tests that build requests.
//
// Every rule quotes its page under https://platform.claude.com/docs/en/ (read in
// December 2026). A request that passes is valid by the documentation. That is not
// proof that the service takes it: some limits are not published ("Additional internal
// limits apply to the size of the compiled schemas", structured-outputs/schema-rules).
//
// When a rule here is wrong or out of date, change it with the new sentence and its
// source. Do not take the check away to make a test pass.

// models/opus-5-5: "Max output | 128K tokens"; effort: "Claude 4.7 and later models support
// both levels" (max and xhigh). thinking/reference/configuration, row Opus 5.5: "Adaptive |
// Adaptive | 400 error | 400 error"; row Opus 5: "Adaptive | Adaptive | Off, at `high` or
// lower | 400 error". Both models are on the lists of supported models of
// effort-per-message and mid-conversation-system-messages.
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];
const MODELS = {
  "claude-opus-5-5": { maxOutput: 128000, thinking: ["adaptive"], fallbacks: ["claude-opus-5", "claude-opus-4-8"] },
  "claude-opus-5": { maxOutput: 128000, thinking: ["adaptive", "disabled"], fallbacks: ["claude-opus-4-8"] },
};
// refusals-and-fallback/reference/fallback-models: "Claude Opus 5.5 | `claude-opus-5`,
// `claude-opus-4-8`"; "Claude Opus 5 | `claude-opus-4-8`".

// The fields this server sends (api/messages/create). A field that is not on the list is
// not always refused by the service, but it is new here: add it with its own rules.
const TOP_FIELDS = ["model", "max_tokens", "messages", "system", "thinking", "output_config", "fallbacks", "stream"];

const EFFORT_BETA = "mid-conversation-output-config-2026-07-01";
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

// structured-outputs/schema-rules, "Supported features" and "Unsupported features".
const SCHEMA_KEYWORDS = new Set(["type", "properties", "required", "additionalProperties", "items", "anyOf", "allOf", "enum", "const", "$ref", "$defs", "definitions", "default", "format", "pattern", "minItems", "title", "description", "minLength", "maxLength"]);
const SCHEMA_TYPES = new Set(["object", "array", "string", "integer", "number", "boolean", "null"]);
const STRING_FORMATS = new Set(["date-time", "time", "date", "duration", "email", "hostname", "uri", "ipv4", "ipv6", "uuid"]);

function checkSchema(schema, at, out) {
  let optional = 0;
  let unions = 0;
  const walk = (n, path) => {
    if (n === null || typeof n !== "object" || Array.isArray(n)) { out.push(`${path}: a schema must be an object`); return; }
    // "Most keywords that aren't part of JSON Schema return a 400 error that names the keyword";
    // `oneOf`, `not` and "Numerical constraints" are unsupported and "return a 400 error".
    for (const k of Object.keys(n)) if (!SCHEMA_KEYWORDS.has(k)) out.push(`${path}: keyword '${k}' is not supported`);
    // "All basic types: object, array, string, integer, number, boolean, null"
    for (const t of [n.type].flat()) if (t !== undefined && !SCHEMA_TYPES.has(t)) out.push(`${path}: type '${t}' is not supported`);
    if (Array.isArray(n.type)) unions++;
    if (n.anyOf) {
      unions++;
      // Unsupported: "`anyOf` in the same schema object as keywords such as `type` or `properties`"
      if (n.type !== undefined || n.properties !== undefined) out.push(`${path}: anyOf beside type or properties`);
      n.anyOf.forEach((x, i) => walk(x, `${path}.anyOf[${i}]`));
    }
    // Unsupported: "`allOf` with two or more schemas when one of them directly contains `$ref`, `anyOf`, or `allOf`"
    if (n.allOf) {
      if (n.allOf.length > 1 && n.allOf.some((x) => x.$ref || x.anyOf || x.allOf)) out.push(`${path}: allOf over $ref, anyOf or allOf`);
      n.allOf.forEach((x, i) => walk(x, `${path}.allOf[${i}]`));
    }
    // "`enum` and `const` (strings, numbers, booleans, or nulls only)"
    for (const v of [...(n.enum || []), ...("const" in n ? [n.const] : [])]) {
      if (v !== null && !["string", "number", "boolean"].includes(typeof v)) out.push(`${path}: complex value in enum or const`);
    }
    if (n.format !== undefined && !STRING_FORMATS.has(n.format)) out.push(`${path}: string format '${n.format}' is not supported`);
    // "Array `minItems` (only values 0 and 1 supported)"
    if (n.minItems !== undefined && ![0, 1].includes(n.minItems)) out.push(`${path}: minItems may be 0 or 1`);
    // Unsupported: "External `$ref`"
    if (n.$ref !== undefined && !String(n.$ref).startsWith("#")) out.push(`${path}: external $ref`);
    if (n.type === "object") {
      // "`required` and `additionalProperties` (must be set to `false` for objects)"
      if (n.additionalProperties !== false) out.push(`${path}: additionalProperties must be false`);
      const names = Object.keys(n.properties || {});
      const required = new Set(n.required || []);
      for (const r of required) if (!names.includes(r)) out.push(`${path}: required '${r}' is not a property`);
      for (const name of names) {
        if (!required.has(name)) optional++;
        walk(n.properties[name], `${path}.${name}`);
      }
    }
    if (n.type === "array") {
      if (n.items) walk(n.items, `${path}[]`);
      else out.push(`${path}: array without items`);
    }
  };
  walk(schema, at);
  // structured-outputs/earlier-models (Claude 5.5 and earlier), "Complexity limits":
  // "Optional parameters | 24" and "Parameters with union types | 16".
  if (optional > 24) out.push(`${at}: ${optional} optional parameters (limit 24)`);
  if (unions > 16) out.push(`${at}: ${unions} parameters with union types (limit 16)`);
}

const hasContent = (m) => (typeof m.content === "string" || Array.isArray(m.content)) && m.content.length > 0;

function checkMessages(p, betas, out) {
  const msgs = Array.isArray(p.messages) ? p.messages : [];
  if (msgs.length === 0) { out.push("messages: at least one message is required"); return; }
  msgs.forEach((m, i) => {
    const at = `messages.${i}`;
    if (!["user", "assistant", "system"].includes(m.role)) out.push(`${at}: role '${m.role}'`);
    for (const k of Object.keys(m)) if (!["role", "content", "output_config"].includes(k)) out.push(`${at}.${k}: Extra inputs are not permitted`);
    if (m.role !== "system") {
      if (m.output_config !== undefined) out.push(`${at}.output_config: Extra inputs are not permitted`);
      if (!hasContent(m)) out.push(`${at}: a ${m.role} message without content`);
      return;
    }
    if (m.output_config !== undefined) {
      // effort-per-message: "The beta header is missing. The error is `messages.N.output_config:
      // Extra inputs are not permitted`"
      if (!betas.includes(EFFORT_BETA)) out.push(`${at}.output_config: Extra inputs are not permitted`);
      // "Add a `role: "system"` message to `messages`, with empty `content` and the new effort level in `output_config.effort`."
      if (Object.keys(m.output_config).join() !== "effort") out.push(`${at}.output_config: may hold effort only`);
      if (!EFFORTS.includes(m.output_config.effort)) out.push(`${at}.output_config.effort: '${m.output_config.effort}'`);
      // "Thinking is off. The error says that effort cannot change when thinking is disabled"
      if (p.thinking && p.thinking.type !== "adaptive") out.push(`${at}.output_config.effort: cannot change when thinking is disabled`);
    } else if (!hasContent(m)) {
      out.push(`${at}: a system message with neither content nor output_config`);
    }
  });
  // mid-conversation-system-messages: a system message that carries content "must immediately
  // follow a `user` turn (or an `assistant` turn ending in a server tool result). It must then end
  // `messages` or be immediately followed by an `assistant` turn." "Consecutive `system` messages
  // are judged together". One with "empty `content` that only sets `output_config.effort` can
  // follow any turn". This server never sends assistant turns, so the server-tool case is left out.
  for (let i = 0; i < msgs.length; i++) {
    if (msgs[i].role !== "system" || msgs[i - 1]?.role === "system") continue;
    let j = i;
    while (msgs[j + 1]?.role === "system") j++;
    if (!msgs.slice(i, j + 1).some(hasContent)) continue;
    // "A `system` message that carries content cannot be the first entry in `messages`."
    if (msgs[i - 1]?.role !== "user") out.push(`messages.${i}: a system message must immediately follow a user turn`);
    if (msgs[j + 1] && msgs[j + 1].role !== "assistant") out.push(`messages.${j}: a system message must end messages or be followed by an assistant turn`);
  }
  // api/errors, "Prefill not supported": "The conversation must end with a user message."
  if (msgs.at(-1).role === "assistant") out.push("This model does not support assistant message prefill. The conversation must end with a user message.");
}

function checkBlocks(p, out) {
  const blocks = [];
  if (Array.isArray(p.system)) p.system.forEach((b, i) => blocks.push([`system.${i}`, b]));
  else if (p.system !== undefined && (typeof p.system !== "string" || !p.system)) out.push("system: must be text or a list of text blocks");
  (p.messages || []).forEach((m, i) => { if (Array.isArray(m.content)) m.content.forEach((b, j) => blocks.push([`messages.${i}.content.${j}`, b])); });
  let marks = 0;
  let short = false;
  for (const [at, b] of blocks) {
    // This server sends text blocks only. api/messages/create, TextBlockParam: `text` has "minLength: 1".
    if (b.type !== "text") out.push(`${at}: block type '${b.type}'`);
    else if (typeof b.text !== "string" || b.text.length < 1) out.push(`${at}: text content blocks must be non-empty`);
    else if (!b.text.isWellFormed()) out.push(`${at}: the text holds half of a surrogate pair`);
    for (const k of Object.keys(b)) if (!["type", "text", "cache_control"].includes(k)) out.push(`${at}.${k}: Extra inputs are not permitted`);
    if (!b.cache_control) continue;
    marks++;
    const ttl = b.cache_control.ttl ?? "5m";
    if (b.cache_control.type !== "ephemeral" || !["5m", "1h"].includes(ttl)) out.push(`${at}.cache_control: not a known cache mark`);
    // prompt-caching: "a 1-hour cache entry must appear before any 5-minute cache entries"
    if (ttl === "5m") short = true;
    else if (short) out.push(`${at}.cache_control: a 1h entry after a 5m entry`);
  }
  // prompt-caching: "You can define up to 4 cache breakpoints"
  if (marks > 4) out.push(`cache_control: ${marks} breakpoints (limit 4)`);
}

function checkFallbacks(p, betas, out) {
  if (p.fallbacks === undefined) return;
  // server-side-fallback/troubleshooting: "The request has no accepted `server-side-fallback` beta."
  if (!betas.includes(FALLBACK_BETA)) out.push("fallbacks: Extra inputs are not permitted");
  if (p.fallbacks === "default") return;
  // server-side-fallback/requests: "Entries | 1-3 | 400 error"
  if (!Array.isArray(p.fallbacks) || p.fallbacks.length < 1 || p.fallbacks.length > 3) { out.push("fallbacks: must hold 1 to 3 entries"); return; }
  const used = new Set([p.model]);
  p.fallbacks.forEach((e, i) => {
    // "An entry takes `model`, `max_tokens`, `thinking`, `output_config`, and `speed`. Any other key returns a 400 error."
    for (const k of Object.keys(e)) if (!["model", "max_tokens", "thinking", "output_config", "speed"].includes(k)) out.push(`fallbacks.${i}: '${k}' is not a supported field`);
    // "Each must differ from the requested model and from the other entries" and "must be one of the
    // requested model's permitted fallback models".
    if (used.has(e.model) || !MODELS[p.model]?.fallbacks.includes(e.model)) out.push(`'${e.model}' is not a valid fallback target for '${p.model}'`);
    used.add(e.model);
    // "The request must be valid as a direct request to each, after the settings resolve."
    const max = e.max_tokens ?? p.max_tokens;
    const facts = MODELS[e.model];
    if (!facts) out.push(`fallbacks.${i}: no documented facts for '${e.model}' in api-rules.mjs`);
    else if (!Number.isInteger(max) || max < 1 || max > facts.maxOutput) out.push(`fallbacks.${i}: max_tokens ${max}`);
  });
}

/**
 * The documented rules this request breaks, as short messages; empty when it breaks none.
 * `params` is the JSON body, `headers` the lower-case request headers.
 */
export function brokenRules(params, headers = {}) {
  const out = [];
  const p = params && typeof params === "object" ? params : {};
  // api/versioning: the `anthropic-version` header is required. The rules here are those of 2026-10-21.
  if (headers["anthropic-version"] !== "2026-10-21") out.push(`anthropic-version: '${headers["anthropic-version"]}' (these rules are for 2026-10-21)`);
  // api/beta-headers: "Unexpected value(s) `invalid-beta-name` for the `anthropic-beta` header."
  const header = headers["anthropic-beta"];
  const betas = header === undefined ? [] : String(header).split(",").map((b) => b.trim());
  for (const b of betas) if (b !== EFFORT_BETA && b !== FALLBACK_BETA) out.push(`Unexpected value(s) \`${b}\` for the \`anthropic-beta\` header.`);

  // Among others: `temperature`, `top_p` and `top_k` ("a request that sends `temperature`, `top_p`, or
  // `top_k` returns a 400 error", api/migration-2026-10-21) and the deprecated `output_format`.
  for (const k of Object.keys(p)) if (!TOP_FIELDS.includes(k)) out.push(`${k}: Extra inputs are not permitted`);
  const facts = MODELS[p.model];
  if (!facts) { out.push(`model: no documented facts for '${p.model}' in api-rules.mjs`); return out; }
  if (!Number.isInteger(p.max_tokens) || p.max_tokens < 1 || p.max_tokens > facts.maxOutput) out.push(`max_tokens: ${p.max_tokens} (1 to ${facts.maxOutput} on ${p.model})`);
  if (p.thinking !== undefined) {
    if (!facts.thinking.includes(p.thinking?.type)) out.push(`"thinking.type.${p.thinking?.type}" is not supported for this model.`);
    // thinking/reference/configuration: `budget_tokens` goes with "enabled", which these models refuse.
    if (p.thinking && "budget_tokens" in p.thinking) out.push("thinking.budget_tokens: Extra inputs are not permitted");
  }
  if (p.output_config !== undefined) {
    for (const k of Object.keys(p.output_config)) if (!["effort", "format"].includes(k)) out.push(`output_config.${k}: Extra inputs are not permitted`);
    if (p.output_config.effort !== undefined && !EFFORTS.includes(p.output_config.effort)) out.push(`output_config.effort: '${p.output_config.effort}'`);
    const format = p.output_config.format;
    if (format !== undefined) {
      if (format?.type !== "json_schema") out.push(`output_config.format.type: '${format?.type}'`);
      if (format?.schema?.type !== "object") out.push("output_config.format.schema: the root must be an object");
      checkSchema(format?.schema, "output_config.format.schema", out);
    }
  }
  checkMessages(p, betas, out);
  checkBlocks(p, out);
  checkFallbacks(p, betas, out);
  return out;
}
