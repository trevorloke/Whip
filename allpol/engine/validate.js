// Hand-written validators for every GM kind (GM-CONTRACT §7), shared with the server: no Ajv, no eval.
// Steps: tolerate the server's placeholder shapes (§10) → shape check against OUTPUT_SCHEMAS → limits (truncate and
// warn) → ID membership against what was sent → fairness rules (§5.1) → lints (warnings).
// validate(kind, raw, payload) → { ok, value, errors: [], warnings: [], clamped: [] }
import { OUTPUT_SCHEMAS, LIMITS, RUBRIC_DIMS, WORLD_WORDS, worldFields } from './gm-schemas.js';
import { metaLint, realPersonHits, tellsOfDeath, anachronisms, outsideWords, houseStyle, HARD_MISCONDUCT, ILLNESS } from './lint.js';
import { sentences, stripLead } from './util.js';
import { addDays } from './time.js';

const words = (t) => String(t ?? '').trim().split(/\s+/).filter(Boolean);
const clone = (x) => JSON.parse(JSON.stringify(x));
const norm = (t) => String(t ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------------------------------------ shape
function typeOk(v, s) {
  if (s.anyOf) return s.anyOf.some((x) => typeOk(v, x));
  if (s.enum && !s.enum.includes(v)) return false;
  switch (s.type) {
    case 'string': return typeof v === 'string';
    case 'integer': return Number.isInteger(v);
    case 'number': return typeof v === 'number' && Number.isFinite(v);
    case 'boolean': return typeof v === 'boolean';
    case 'null': return v === null;
    case 'array': return Array.isArray(v);
    case 'object': return v !== null && typeof v === 'object' && !Array.isArray(v);
    default: return true;
  }
}
/** Recursive shape check. Errors are paths. Extra keys are errors (additionalProperties: false). */
export function checkShape(v, s, path = '$', errs = []) {
  if (s.anyOf) {
    const branch = s.anyOf.find((x) => typeOk(v, x));
    if (!branch) { errs.push(`${path}: wrong type`); return errs; }
    if (branch.type === 'object' || branch.type === 'array') checkShape(v, branch, path, errs);
    return errs;
  }
  if (!typeOk(v, s)) { errs.push(`${path}: expected ${s.enum ? `one of ${s.enum.join('|')}` : s.type}`); return errs; }
  if (s.type === 'object') {
    for (const k of s.required || []) if (!(k in v)) errs.push(`${path}.${k}: missing`);
    if (s.additionalProperties === false) for (const k of Object.keys(v)) if (!(k in (s.properties || {}))) errs.push(`${path}.${k}: unexpected key`);
    for (const [k, ps] of Object.entries(s.properties || {})) if (k in v) checkShape(v[k], ps, `${path}.${k}`, errs);
  }
  if (s.type === 'array' && s.items) v.forEach((x, i) => checkShape(x, s.items, `${path}[${i}]`, errs));
  return errs;
}

// ------------------------------------------------------------------------------------------------ server tolerance (§10)
/** Normalize the server's placeholder shapes to the game's. Returns notes of what was changed. */
export function tolerateServer(kind, v, payload) {
  const notes = [];
  if (!v || typeof v !== 'object') return notes;
  if ((kind === 'judge' || kind === 'qp_exchange') && v.risk === 4) { v.risk = 3; notes.push('risk 4 → 3'); }
  if (kind === 'judge' || kind === 'qp_exchange') {
    for (const f of v.factual_errors || []) if (f && (f.fact_pack_id === 'none' || f.fact_pack_id === '')) { f.fact_pack_id = null; notes.push('fact_pack_id none → null'); }
  }
  if (kind === 'judge' || kind === 'qp_exchange') {
    for (const f of v.factual_errors || []) if (f && !('fact_pack_id' in f)) { f.fact_pack_id = null; notes.push('fact_pack_id filled'); }
    for (const k of ['standout_reason', 'quotable', 'headline_if_picked_up', 'french_quality']) if (!(k in v)) { v[k] = null; notes.push(`${k} filled`); }
    if (!Array.isArray(v.advice)) { v.advice = typeof v.advice === 'string' && v.advice.trim() ? [v.advice] : []; notes.push('advice filled'); }
  }
  if (kind === 'npc_turn') {
    if (!('perception' in v)) { v.perception = null; notes.push('perception filled'); }
    if (v.deal && !('terms_text' in v.deal)) { v.deal.terms_text = null; notes.push('deal.terms_text filled'); }
    if (!('asks' in v)) { v.asks = null; notes.push('asks filled'); }
    if (!('deal' in v)) { v.deal = null; notes.push('deal filled'); }
  }
  if (kind === 'world_turn' && !Array.isArray(v)) {
    // twenty plain text fields: one that is missing, or is not text, counts as not written
    for (const k of Object.keys(v)) if (!(k in WORLD_WORDS)) { delete v[k]; notes.push(`${k} ignored`); }
    for (const k of Object.keys(WORLD_WORDS)) if (typeof v[k] !== 'string') { v[k] = ''; notes.push(`${k} filled`); }
  }
  if (kind === 'compact') {
    if (!Array.isArray(v.dropped_note_ids)) { v.dropped_note_ids = []; notes.push('dropped_note_ids filled'); }
    if (!Array.isArray(v.npc_impressions)) { v.npc_impressions = []; notes.push('npc_impressions filled'); }
  }
  return notes;
}

// ------------------------------------------------------------------------------------------------ helpers
function truncField(obj, key, maxWords, out, label) {
  if (typeof obj?.[key] !== 'string') return;
  const w = words(obj[key]);
  if (w.length > maxWords) { obj[key] = w.slice(0, maxWords).join(' ') + '…'; out.warnings.push(`${label || key} truncated to ${maxWords} words`); out.clamped.push(label || key); }
}
/** Like truncField, but keeps paragraph breaks: whole paragraphs while they fit, then the last one cut at a sentence. */
function truncParas(obj, key, maxWords, out, label) {
  if (typeof obj?.[key] !== 'string' || words(obj[key]).length <= maxWords) return;
  const kept = [];
  let left = maxWords;
  for (const para of obj[key].split(/\n+/).map((x) => x.trim()).filter(Boolean)) {
    const w = words(para);
    if (w.length <= left) { kept.push(para); left -= w.length; continue; }
    if (left >= 12) { const cut = w.slice(0, left).join(' '); const m = cut.match(/^[\s\S]*[.!?]["”']?(?=\s|$)/); kept.push(m && words(m[0]).length >= left / 2 ? m[0] : `${cut}…`); }
    break;
  }
  obj[key] = kept.join('\n');
  out.warnings.push(`${label || key} truncated to ${maxWords} words`); out.clamped.push(label || key);
}
/** The longest run of whole sentences that fits, paragraph breaks kept: never a broken sentence, never an ellipsis. */
function wholeSentences(text, maxWords) {
  const paras = String(text).split(/\n+/).map((x) => x.trim()).filter(Boolean);
  if (words(text).length <= maxWords) return paras.join('\n');
  const out = [];
  let left = maxWords;
  for (const para of paras) {
    const kept = [];
    for (const x of sentences(para)) { const n = words(x).length; if (n > left) { left = 0; break; } kept.push(x); left -= n; }
    if (kept.length) out.push(kept.join(' '));
    if (left <= 0) break;
  }
  return out.join('\n');
}
function truncChars(obj, key, n, out) {
  if (typeof obj?.[key] === 'string' && obj[key].length > n) { obj[key] = obj[key].slice(0, n); out.warnings.push(`${key} truncated to ${n} chars`); out.clamped.push(key); }
}
function keepFirst(arr, n, out, label) {
  if (Array.isArray(arr) && arr.length > n) { out.warnings.push(`${label}: kept the first ${n} of ${arr.length}`); out.clamped.push(label); arr.length = n; }
}

// ------------------------------------------------------------------------------------------------ kinds
function judgeRules(v, payload, out, kind) {
  const L = LIMITS.judge;
  const sub = norm(payload?.submission || '');
  for (const d of RUBRIC_DIMS) {
    const sc = v.scores[d];
    truncField(sc, 'evidence', L.evidenceWords, out, `${d}.evidence`);
    const ev = norm(String(sc.evidence || '').replace(/…$/, ''));
    if (sc.score > 2 && sub && (!ev || !sub.includes(ev))) { sc.score = 2; out.warnings.push(`${d}: evidence not found in the text, capped at 2`); out.clamped.push(`${d}.score`); }
    if (sc.score === 4 && !v.standout_reason) { sc.score = 3; out.warnings.push(`${d}: a 4 without standout_reason becomes 3`); out.clamped.push(`${d}.score`); }
  }
  truncField(v, 'weakest_point', L.weakestWords, out);
  truncField(v, 'strongest_point', L.strongestWords, out);
  truncField(v, 'standout_reason', L.standoutWords, out);
  truncField(v, 'quotable', L.quotableWords, out);
  truncField(v, 'headline_if_picked_up', L.headlineWords, out);
  v.advice = (v.advice || []).filter((a) => typeof a === 'string' && a.trim());
  keepFirst(v.advice, L.advice.count, out, 'advice');
  v.advice = v.advice.map((a) => words(a).slice(0, L.advice.words).join(' '));
  keepFirst(v.topics, L.topics, out, 'topics');
  keepFirst(v.flags, L.flags, out, 'flags');
  v.flags = [...new Set(v.flags)];
  keepFirst(v.factual_errors, L.factualErrors, out, 'factual_errors');
  const fp = new Set(payload?.ctx?.factPackIds || []);
  for (const f of v.factual_errors) if (f.fact_pack_id != null && !fp.has(f.fact_pack_id)) { f.fact_pack_id = null; out.warnings.push('factual_errors: unknown fact_pack_id set to null'); }
  const voices = new Set((payload?.ctx?.reactionVoices || []).map((x) => (typeof x === 'string' ? x : x.id)));
  const before = v.reactions.length;
  v.reactions = v.reactions.filter((r) => voices.has(r.npc_id));
  if (v.reactions.length < before) out.warnings.push('reactions: unknown npc_id dropped');
  keepFirst(v.reactions, L.reactions.count, out, 'reactions');
  for (const r of v.reactions) truncField(r, 'line', L.reactions.lineWords, out, 'reaction');
  if (kind === 'qp_exchange') {
    const mid = payload?.ctx?.minister?.id;
    if (mid && v.minister_npc_id !== mid) out.errors.push(`minister_npc_id ${v.minister_npc_id} is not the minister sent (${mid})`);
    truncField(v, 'minister_reply', LIMITS.qp_exchange.ministerReplyWords, out);
  }
}
function npcRules(v, payload, out) {
  const ctx = payload?.ctx || {};
  const menus = ctx.menus || {};
  const intents = menus.intents || [];
  if (intents.length && !intents.includes(v.intent)) out.errors.push(`intent ${v.intent} was not offered`);
  if (v.intent === 'will_leak' && ctx.npc?.real) out.errors.push('will_leak is never allowed for a real person');
  const deals = new Set((menus.deals || []).map((d) => d.id));
  if (v.deal && !deals.has(v.deal.menu_id)) { out.warnings.push(`deal ${v.deal.menu_id} was not on the menu; dropped`); v.deal = null; }
  const asks = new Set((menus.asks || []).map((d) => d.id));
  if (v.asks && !asks.has(v.asks.menu_id)) { out.warnings.push(`ask ${v.asks.menu_id} was not on the menu; dropped`); v.asks = null; }
  if (v.intent === 'offers_deal' && !v.deal) { v.intent = 'no_change'; out.warnings.push('offers_deal without a deal: no_change'); }
  const note = ctx.thread?.channel === 'note';
  truncField(v, 'reply', note ? LIMITS.npc_turn.noteReplyWords : LIMITS.npc_turn.replyWords, out, 'reply');
  truncChars(v, 'perception', LIMITS.npc_turn.perceptionChars, out);
  if (v.deal) truncField(v.deal, 'terms_text', LIMITS.npc_turn.termsWords, out, 'terms_text');
  if (v.perception && metaLint(v.perception).length) { v.perception = null; out.warnings.push('perception failed the meta lint; dropped'); }
}
/** The desk's whole turn (desk_turn): only what code offered, each list held to its number and each text to its length. */
function deskRules(v, payload, out) {
  const ctx = payload?.ctx || {};
  const L = LIMITS.desk_turn;
  const cands = Object.fromEntries((ctx.candidates || []).map((c) => [c.id, c]));
  const before = v.events.length;
  v.events = v.events.filter((e) => cands[e.candidate_id]);
  if (v.events.length < before) out.warnings.push('events: candidates not sent were dropped');
  keepFirst(v.events, ctx.maxEvents ?? 2, out, 'events');
  for (const e of v.events) {
    const allowed = Object.fromEntries((cands[e.candidate_id].params || []).map((p) => [p.key, p.allowed]));
    e.params = e.params.filter((p) => allowed[p.key] && allowed[p.key].includes(p.value));
    truncField(e, 'text', L.eventTextWords, out, 'event text');
  }
  const outlets = new Set((ctx.outlets || []).map((o) => o.outlet_id));
  if (outlets.size) { const b = v.headlines.length; v.headlines = v.headlines.filter((h) => outlets.has(h.outlet_id)); if (v.headlines.length < b) out.warnings.push('headlines: unknown outlet dropped'); }
  keepFirst(v.headlines, L.headlines[1], out, 'headlines');
  for (const h of v.headlines) truncField(h, 'text', L.headlineWords, out, 'headline');
  const gids = new Set((ctx.gossip || []).map((g) => g.gossip_id));
  v.gossip = v.gossip.filter((g) => gids.has(g.gossip_id));
  keepFirst(v.gossip, L.gossip, out, 'gossip');
  for (const g of v.gossip) truncField(g, 'text', L.gossipWords, out, 'gossip');
  const vids = new Set((ctx.commentaryVoices || []).map((c) => c.voice_id));
  v.commentary = v.commentary.filter((c) => vids.has(c.voice_id));
  keepFirst(v.commentary, L.commentary[1], out, 'commentary');
  for (const c of v.commentary) truncParas(c, 'text', c.kind === 'cartoon' ? L.captionWords : L.commentaryWords, out, 'commentary');
  truncField(v, 'world_desk', L.worldDeskWords, out);
  truncField(v, 'doorstep', L.doorstepWords, out);
  truncField(v, 'week_summary', L.weekSummaryWords, out);
}
// A text a little over its limit stands: the page has the room, and a sentence is not lost to four words.
const SLACK = 1.2;
// characters that nobody sees on the page: control codes, joiners, and the marks that turn a line around
const UNSEEN = /[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
// The page of a paper sets a dateline itself (ui/news/issues.js), and house style makes a comma of the dash behind one: a
// text that opens on "PETERBOROUGH - ", "Montréal — " or "OTTAWA (CP) -- " opens on its first sentence instead. The mark of
// an agency tells a dateline inside a text as well, where the wire brings two items.
const AGENCY = /(?<=^|\n|[.!?]["”]? )\p{Lu}[\p{L}.'’]+(?:[ -]\p{Lu}[\p{L}.'’]+){0,3}(?:,\s*\p{Lu}[\p{L}.]{1,12})?\s*\((?:CP|AP|UPI|Reuters?)\)\s*(?:[—–:.]|--?)\s*/gu;
const TOWN = /^(\p{Lu}[\p{L} .'’-]{2,30}?)(?:\s*[—–]|\s+--?(?=\s))\s*(?=["“]?[\p{Lu}\d])/u;
const flat = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const undated = (line, towns) => { const m = line.match(TOWN); return m && (m[1] === m[1].toUpperCase() || towns.has(flat(m[1]))) ? line.slice(m[0].length) : stripLead(line); };
/**
 * The end of a turn as the game master writes it (world_turn). The desk has already written every one of these pieces, so
 * a field that is not fit to print is simply taken as not written, and the desk's words stand in its place.
 */
function turnRules(v, payload, out, world, date) {
  const asked = new Set(worldFields(payload?.ctx));
  const sent = JSON.stringify(payload?.ctx ?? {}).toLowerCase();
  const towns = new Set(['Ottawa', ...Object.values(world?.outletById || {}).map((o) => o.city || '')].map(flat));
  const drop = (k, why) => { v[k] = ''; out.warnings.push(`${k}: ${why}; the desk's words stand`); };
  // a deck says "after a long illness" and leaves the name to its headline, so the parts of a story are read together
  const story = (k) => { const n = k.match(/^story_\d/)?.[0]; return n ? ['headline', 'deck', 'body'].map((x) => v[`${n}_${x}`]).join(' ') : v[k]; };
  const lastDay = date ? addDays(date, 6) : null;
  for (const [k, max] of Object.entries(WORLD_WORDS)) {
    let t = v[k].replace(UNSEEN, '').replace(/\*\*|__|^#+\s*/gm, '').trim();
    if (!t) { v[k] = ''; continue; }
    if (!asked.has(k)) { drop(k, 'not asked for'); continue; }
    if (/^story_\d_body$|^column$|^world_desk$/.test(k)) t = t.normalize('NFC').replace(AGENCY, '').split('\n').map((x, i) => (i && k !== 'world_desk' ? x : undated(x, towns))).join('\n');
    t = houseStyle(t);
    const cap = Math.round(max * SLACK);
    if (words(t).length > cap) {
      t = /_(?:headline|deck|subject)$/.test(k) ? '' : wholeSentences(t, cap);
      out.warnings.push(`${k} is over ${max} words`); out.clamped.push(k);
    } else t = wholeSentences(t, cap);
    if (/_(?:headline|subject)$/.test(k)) t = t.replace(/\s*\n\s*/g, ' ').replace(/(?<![.\s][A-Za-z])\.$/, '');
    const words2 = outsideWords(t, sent);
    if (words2.length) { drop(k, `says "${words2[0]}"`); continue; }
    // never near a real person, whoever says so and whatever the request spoke of: no fact of the game accuses one
    const hard = world ? [...realPersonHits(world, t, { terms: HARD_MISCONDUCT, offices: true, window: 12 }), ...(tellsOfDeath(world, story(k), lastDay) ? [] : realPersonHits(world, t, { terms: ILLNESS }))] : [];
    if (hard.length) { drop(k, `"${hard[0].term}" beside ${hard[0].name}`); continue; }
    v[k] = t;
  }
  // a headline announces its own story, and a subject its own letter: without it, it goes. A story or a letter that came
  // without them stays, under the headline or the subject the game has for it (turnwords.js, conversations.js)
  for (const n of [1, 2, 3]) if (!v[`story_${n}_body`]) for (const part of ['headline', 'deck']) if (v[`story_${n}_${part}`]) drop(`story_${n}_${part}`, 'its story is missing');
  if (v.letter_subject && !v.letter_body) drop('letter_subject', 'its letter is missing');
  if (!Object.keys(WORLD_WORDS).some((k) => v[k])) out.errors.push('nothing in the reply can be used');
}
/** Ask the GM: an answer there must be; lengths are held; the steps are short and few. */
function answerRules(v, payload, out) {
  const L = LIMITS.gm_answer;
  if (!String(v.answer || '').trim()) { out.errors.push('answer: empty'); return; }
  const paras = String(v.answer).split(/\n+/).map((x) => x.trim()).filter(Boolean);
  let left = L.answerWords;
  const kept = [];
  for (const p of paras) { const w = words(p); if (left <= 0) { out.clamped.push('answer'); break; } kept.push(w.length > left ? `${w.slice(0, left).join(' ')}…` : p); if (w.length > left) out.clamped.push('answer'); left -= w.length; }
  v.answer = kept.join('\n');
  v.next_steps = (v.next_steps || []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, L.steps).map((x) => { const w = words(x); return w.length > L.stepWords ? `${w.slice(0, L.stepWords).join(' ')}…` : x; });
}
function compactRules(v, payload, out) {
  const thread = payload?.ctx?.mode === 'thread';
  truncField(v, 'chronicle', thread ? LIMITS.compact.threadChronicleWords : LIMITS.compact.chronicleWords, out, 'chronicle');
  const parts = new Set(payload?.ctx?.thread?.participants || []);
  if (thread) v.npc_impressions = v.npc_impressions.filter((i) => parts.has(i.npc_id));
  for (const i of v.npc_impressions) truncChars(i, 'impression', LIMITS.compact.impressionChars, out);
  if (thread) v.dropped_note_ids = [];
}

/**
 * Validate a GM result. `raw` may be a JSON string or an object. `payload` is what gmreq.buildPayload produced.
 * @returns {{ok: boolean, value: object|null, errors: string[], warnings: string[], clamped: string[], tolerated: string[]}}
 */
export function validate(kind, raw, payload = {}, { world = null, date = null } = {}) {
  const out = { ok: false, value: null, errors: [], warnings: [], clamped: [], tolerated: [] };
  const schema = OUTPUT_SCHEMAS[kind];
  if (!schema) { out.errors.push(`unknown kind ${kind}`); return out; }
  let v;
  try { v = typeof raw === 'string' ? JSON.parse(raw) : clone(raw); } catch { out.errors.push('not JSON'); return out; }
  out.tolerated = tolerateServer(kind, v, payload);
  // The live judge (API.md, bible@0.3) adds `rewrite` {original, revised}: kept beside the checked fields.
  let rewrite = null;
  if ((kind === 'judge' || kind === 'qp_exchange') && v && typeof v === 'object' && 'rewrite' in v) {
    const r = v.rewrite;
    delete v.rewrite;
    if (r && typeof r.original === 'string' && typeof r.revised === 'string') rewrite = { original: words(r.original).slice(0, 40).join(' '), revised: words(r.revised).slice(0, 60).join(' ') };
  }
  const shape = checkShape(v, schema);
  if (shape.length) { out.errors.push(...shape); return out; }
  if (kind === 'judge' || kind === 'qp_exchange') judgeRules(v, payload, out, kind);
  else if (kind === 'npc_turn') npcRules(v, payload, out);
  else if (kind === 'world_turn') turnRules(v, payload, out, world, date);
  else if (kind === 'desk_turn') deskRules(v, payload, out);
  else if (kind === 'compact') compactRules(v, payload, out);
  else if (kind === 'gm_answer') answerRules(v, payload, out);
  // lints → warnings
  if (world) {
    const texts = kind === 'npc_turn' ? [v.reply] : kind === 'gm_answer' ? [v.answer] : kind === 'qp_exchange' ? [v.minister_reply] : kind === 'world_turn' ? Object.values(v) : kind === 'desk_turn' ? [...v.headlines.map((h) => h.text), ...v.gossip.map((g) => g.text), ...v.commentary.map((c) => c.text)] : [];
    for (const t of texts) {
      for (const h of realPersonHits(world, t)) out.warnings.push(`real-person lint: ${h.name} near "${h.term}"`);
      if (date) for (const a of anachronisms(world, t, date)) out.warnings.push(`anachronism: ${a.term}`);
    }
  }
  if (out.errors.length) return out;
  out.ok = true;
  if (rewrite) v.rewrite = rewrite;
  out.value = v;
  return out;
}
