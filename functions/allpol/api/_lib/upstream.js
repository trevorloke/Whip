// What the AI service said when it refused a call, cut down to what is safe to keep.
//
// The service answers an error status with JSON: "The API always returns errors as
// JSON, with a top-level `error` object that always includes a `type` and `message`
// value. The response also includes a `request_id` field" and "Some errors also have
// an error code in `error.details.error_code`."
// (https://platform.claude.com/docs/en/api/errors). The SDK puts these on the error
// as `type`, `apiMessage`, `errorCode` and `requestID`.
//
// The type and the code are fixed words of the service. The message is free text for
// a person to read, and its wording can change, so the server never decides what to
// do next from it. It is only cleaned and kept.
//
// The message may quote part of the request. Before it is kept it loses:
//   - every secret the server holds, and anything shaped like a key;
//   - everything from the first run of 20 characters that is also in the request
//     (the rule book, the instructions, the game data, the player's text, the schema);
//   - everything from the first quotation that is not one bare name (a field, a
//     model id, a level);
//   - every name, id or quoted word that is also in the game data or the player's text.
// It is then cut to its limit. If too little is left, no message is kept.
//
// A refusal about the account (credit, billing, usage or spend limits, an organization,
// a workspace, a key) keeps no message at all. The log says `about: "account"` in its
// place; the client gets the status and the type only.

const REMOVED = "[removed]";
const NAME_RE = /^[A-Za-z0-9_.#$*\[\]{}-]{1,48}$/; // one bare name: a field path, a model id, a beta name, a level
const WORD_RE = /^[a-z][a-z0-9_]{0,63}$/;
const ECHO_RUN = 20;
const CLIENT_CHARS = 200;
const LOG_CHARS = 600;

// "The API also returns a 400 when usage reaches an organization or workspace spend limit
// you set" (https://platform.claude.com/docs/en/api/errors), so a 400 can be about the
// account too. These words mark one. When in doubt the message is dropped, not sent.
const ACCOUNT_STATUS = new Set([401, 402, 403, 429]);
const ACCOUNT_RE = /\b(credits?|billing|billed|balance|payments?|purchas\w*|plans?|usage|spend\w*|quotas?|subscriptions?|invoices?|organi[sz]ations?|workspaces?|accounts?|retention|credentials?|api[-_ ]?keys?)\b|(?<!\.)\borgs?\b/i;
// Statuses whose message is about the shape or the size of the request.
const SHAPE_STATUS = new Set([400, 413]);

// The service's own words, which the game data may also hold ("Input", "High", "Model").
const SERVICE_WORDS = new Set((
  "adaptive an anthropic any api array assistant at block body boolean cache claude consult content conversation default " +
  "disabled effort enabled enum error errors every expected extra fallback fallbacks field fields for format found get high http if in " +
  "input inputs instead integer invalid is it json list low max maximum medium message messages missing model models name no " +
  "not null number object one only opus output parameter please prompt properties property remove request requests required " +
  "role schema schemas see set some string supported system text that the there these this thinking to token tokens too " +
  "total type unexpected unknown unsupported use user value values when xhigh you your"
).split(" "));

/** Values of the server's secrets (keys, token secrets), to strip from anything kept. */
export function secretValues(env) {
  const out = [];
  for (const [k, v] of Object.entries(env || {})) {
    if (typeof v === "string" && v.length >= 8 && /KEY|SECRET|TOKEN|PASSWORD/i.test(k)) out.push(v);
  }
  return out;
}

function textOf(content) {
  if (typeof content === "string") return [content];
  return Array.isArray(content) ? content.filter((b) => b && typeof b.text === "string").map((b) => b.text) : [];
}

/** The server's own text in the request (the rule book, the instructions, the schema) and the data of the user turns. */
function requestTexts(params) {
  const messages = params?.messages || [];
  const schema = params?.output_config?.format?.schema;
  const of = (roles) => messages.filter((m) => roles === (m?.role === "user")).flatMap((m) => textOf(m?.content));
  return { own: [...textOf(params?.system), ...of(false), ...(schema ? [JSON.stringify(schema)] : [])], data: of(true) };
}

/** Every word of the campaign record, the game data and the player's text. */
function wordsOf(texts) {
  const words = new Set();
  for (const t of texts) {
    // The data travels as JSON: drop its escapes, so a word after a line break is whole.
    for (const w of t.replace(/\\(u[0-9a-fA-F]{4}|.)/g, " ").match(/[\p{L}\p{N}_-]+/gu) || []) {
      words.add(w);
      if (w.includes("-")) for (const part of w.split("-")) words.add(part);
    }
  }
  return words;
}

const isWordChar = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Keep quoted bare names; cut the text at the first quotation of anything else. */
function cutAtFreeQuotation(s, isData) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const q = s[i];
    out += q;
    if (q !== '"' && q !== "'" && q !== "`") continue;
    if (q === "'" && isWordChar(s[i - 1]) && isWordChar(s[i + 1])) continue; // inside a word: doesn't, model's
    const end = s.indexOf(q, i + 1);
    const name = end > i ? s.slice(i + 1, end) : "";
    if (!NAME_RE.test(name)) return out.slice(0, -1) + REMOVED;
    out += (isData(name) ? REMOVED : name) + q;
    i = end;
  }
  return out;
}

const looksLikeKey = (run) => /[a-z]/.test(run) && /[A-Z]/.test(run) && /[0-9]/.test(run);
const looksLikeName = (w) => /^\p{Lu}/u.test(w) || (/\p{L}/u.test(w) && /[\p{N}_-]/u.test(w));

/** The service's message, safe to keep, or null when nothing safe is left. */
export function cleanUpstreamMessage(message, { secrets = [], params = null, max = LOG_CHARS } = {}) {
  if (typeof message !== "string" || !message) return null;
  let s = message;

  // 1. Secrets, by value and by shape.
  for (const secret of secrets) if (secret) s = s.split(secret).join(REMOVED);
  s = s
    .slice(0, 1200)
    .replace(/\bsk-[A-Za-z0-9_-]{6,}/g, REMOVED)
    .replace(/\bBearer\s+\S+/gi, REMOVED)
    .replace(/\b(x-api-key|authorization|api[-_ ]?key)\b(\s*[:=]\s*)\S+/gi, `$1$2${REMOVED}`)
    .replace(/[A-Za-z0-9_+/=-]{24,}/g, (run) => (looksLikeKey(run) ? REMOVED : run));

  // 2. The request quoted back. Keep what comes before it: those are the service's own words.
  // One long word of the server's own text is a field name or a schema keyword
  // ("additionalProperties"), which the owner needs to read; it is not a quotation.
  const { own, data } = requestTexts(params);
  for (let i = 0; i + ECHO_RUN <= s.length; i++) {
    const run = s.slice(i, i + ECHO_RUN);
    if (run.includes(REMOVED)) continue;
    const oneWord = /^\w+$/.test(run);
    if (!data.some((t) => t.includes(run)) && (oneWord || !own.some((t) => t.includes(run)))) continue;
    s = `${s.slice(0, i)}${/^\s/.test(run) ? " " : ""}${REMOVED}`;
    break;
  }

  // 3. Quotations and names. Anything quoted that is not a bare name ends the message.
  const words = wordsOf(data);
  const isData = (w) => w.length > 1 && words.has(w) && !SERVICE_WORDS.has(w.toLowerCase());
  s = cutAtFreeQuotation(s, isData);
  s = s.replace(/[\p{L}\p{N}_-]+/gu, (w) => (looksLikeName(w) && isData(w) ? REMOVED : w));

  // 4. One line, plain characters, within the limit.
  s = s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  s = s.replaceAll("[[removed]]", REMOVED).replace(/(\[removed\]\s*){2,}/g, `${REMOVED} `).trim();
  if (s.length > max) s = `${s.slice(0, max - 1).trimEnd()}\u2026`;

  // 5. The last check. If a secret is still there, or nothing of substance is left, keep nothing.
  if (secrets.some((secret) => secret && s.includes(secret))) return null;
  if (s.split(REMOVED).join("").replace(/[^A-Za-z0-9]/g, "").length < 6) return null;
  return s;
}

/**
 * The record of one refusal, from the SDK's error and the request it answered.
 *   log     for the server's log line: status, type, code, request_id, and the cleaned
 *           message or, for an account matter, `about: "account"`
 *   client  for the browser's record; the game never shows it. For an account matter the
 *           status and the type only. The message goes only when it is about the shape of
 *           the request, and is at most 200 characters.
 */
export function upstreamDiagnostic(err, { secrets = [], params = null } = {}) {
  const status = Number.isInteger(err?.status) ? err.status : null;
  // "unknown": the answer was not in the service's error shape (a gateway, an HTML page).
  const type = typeof err?.type === "string" && WORD_RE.test(err.type) ? err.type : "unknown";
  const code = typeof err?.errorCode === "string" && WORD_RE.test(err.errorCode) ? err.errorCode : null;
  const id = err?.requestID ?? err?.error?.request_id;
  const requestId = typeof id === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null;

  const log = { status, type, code, request_id: requestId };
  if (ACCOUNT_STATUS.has(status) || type === "billing_error" || ACCOUNT_RE.test(`${code ?? ""} ${err?.apiMessage ?? ""}`)) {
    return { log: { ...log, about: "account" }, client: { status, type } };
  }
  const client = { ...log };
  if (SHAPE_STATUS.has(status)) client.message = cleanUpstreamMessage(err?.apiMessage, { secrets, params, max: CLIENT_CHARS });
  return { log: { ...log, message: cleanUpstreamMessage(err?.apiMessage, { secrets, params }) }, client };
}
