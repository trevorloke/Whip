// Hand-written validators for every GM kind (GM-CONTRACT §7), shared with the server: no Ajv, no eval.
// Steps: tolerate the server's placeholder shapes (§10) → shape check against OUTPUT_SCHEMAS → limits (truncate and
// warn) → ID membership against what was sent → fairness rules (§5.1) → lints (warnings).
// validate(kind, raw, payload) → { ok, value, errors: [], warnings: [], clamped: [] }
import { OUTPUT_SCHEMAS, LIMITS, RUBRIC_DIMS } from './gm-schemas.js';
import { metaLint, realPersonHits, anachronisms } from './lint.js';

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
  if (kind === 'world_turn') {
    for (const e of v.events || []) for (const p of e.params || []) if (p && 'name' in p && !('key' in p)) { p.key = p.name; delete p.name; notes.push('params name → key'); }
    if (!Array.isArray(v.gossip)) { v.gossip = []; notes.push('gossip filled'); }
    if (typeof v.doorstep !== 'string') { v.doorstep = ''; notes.push('doorstep filled'); }
    const slots = payload?.ctx?.inboxSlots || [];
    (v.inbox || []).forEach((m, i) => { if (m && !('slot_id' in m)) { m.slot_id = slots[i]?.slot_id ?? `S-auto-${i + 1}`; notes.push('inbox slot_id by order'); } });
    for (const k of ['anchor_narration', 'canon_updates', 'new_npcs', 'npc_moves', 'commentary', 'headlines', 'events']) if (!Array.isArray(v[k])) { v[k] = []; notes.push(`${k} filled`); }
    for (const k of ['world_desk', 'week_summary']) if (typeof v[k] !== 'string') { v[k] = ''; notes.push(`${k} filled`); }
    for (const m of v.npc_moves || []) if (m && !('target' in m)) m.target = null;
    // schema 1.2: older outputs (and the desk) may leave the long-form fields out
    for (const h of v.headlines || []) if (h && typeof h === 'object') { if (typeof h.deck !== 'string') h.deck = ''; if (typeof h.body !== 'string') h.body = ''; }
    for (const k of ['broadcasts', 'forum_posts', 'scene_lines']) if (!Array.isArray(v[k])) { v[k] = []; notes.push(`${k} filled`); }
    for (const l of v.scene_lines) if (l && typeof l === 'object' && typeof l.reply !== 'string') l.reply = null;
    for (const b of v.broadcasts || []) for (const g of (b && b.segments) || []) if (g && typeof g === 'object') { if (!('graphic_id' in g)) g.graphic_id = null; if (typeof g.speaker !== 'string') g.speaker = ''; if (typeof g.title !== 'string') g.title = ''; }
    if (typeof v.gm_advice !== 'string') v.gm_advice = null;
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
function worldRules(v, payload, out) {
  const ctx = payload?.ctx || {};
  const L = LIMITS.world_turn;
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
  for (const h of v.headlines) { truncField(h, 'text', L.headlineWords, out, 'headline'); truncField(h, 'deck', L.deckWords, out, 'deck'); truncParas(h, 'body', L.bodyWords, out, 'story body'); }
  const moves = new Set((ctx.npcMoves || []).map((m) => `${m.npc_id}|${m.action}`));
  { const b = v.npc_moves.length; v.npc_moves = v.npc_moves.filter((m) => moves.has(`${m.npc_id}|${m.action}`)); if (v.npc_moves.length < b) out.warnings.push('npc_moves: moves code did not choose were dropped'); }
  keepFirst(v.npc_moves, L.npcMoves, out, 'npc_moves');
  for (const m of v.npc_moves) truncField(m, 'public_text', L.npcMoveWords, out, 'npc move');
  const slots = new Set((ctx.inboxSlots || []).map((s) => s.slot_id));
  { const b = v.inbox.length; v.inbox = v.inbox.filter((m) => slots.has(m.slot_id)); if (v.inbox.length < b) out.warnings.push('inbox: unknown slot dropped'); }
  const slotFrom = Object.fromEntries((ctx.inboxSlots || []).map((s) => [s.slot_id, s.from_npc_id]));
  for (const m of v.inbox) { if (slotFrom[m.slot_id] && m.from_npc_id !== slotFrom[m.slot_id]) { m.from_npc_id = slotFrom[m.slot_id]; out.warnings.push('inbox: sender set by code'); } truncField(m, 'body', L.inboxBodyWords, out, 'inbox body'); }
  keepFirst(v.inbox, L.inbox, out, 'inbox');
  const gids = new Set((ctx.gossip || []).map((g) => g.gossip_id));
  v.gossip = v.gossip.filter((g) => gids.has(g.gossip_id));
  keepFirst(v.gossip, L.gossip, out, 'gossip');
  for (const g of v.gossip) truncField(g, 'text', L.gossipWords, out, 'gossip');
  const aids = new Set((ctx.anchorsDue || []).map((a) => a.id));
  v.anchor_narration = v.anchor_narration.filter((a) => aids.has(a.anchor_id));
  for (const a of v.anchor_narration) truncField(a, 'text', L.anchorNarrationWords, out, 'anchor narration');
  const vids = new Set((ctx.commentaryVoices || []).map((c) => c.voice_id));
  { const b = v.commentary.length; v.commentary = v.commentary.filter((c) => vids.has(c.voice_id)); if (v.commentary.length < b) out.warnings.push('commentary: unknown voice dropped'); }
  keepFirst(v.commentary, L.commentary[1], out, 'commentary');
  for (const c of v.commentary) truncParas(c, 'text', c.kind === 'cartoon' ? L.captionWords : L.commentaryWords, out, 'commentary');
  truncField(v, 'world_desk', L.worldDeskWords, out);
  truncField(v, 'doorstep', L.doorstepWords, out);
  truncField(v, 'week_summary', L.weekSummaryWords, out);
  const sources = new Set([...v.events.map((e) => e.candidate_id), ...aids]);
  { const b = v.canon_updates.length; v.canon_updates = v.canon_updates.filter((c) => sources.has(c.source_event) && !metaLint(c.fact).length); if (v.canon_updates.length < b) out.warnings.push('canon_updates: unsourced or meta facts dropped'); }
  keepFirst(v.canon_updates, L.canonUpdates, out, 'canon_updates');
  for (const c of v.canon_updates) truncField(c, 'fact', L.canonWords, out, 'canon fact');
  const nslots = new Set((ctx.newNpcSlots || []).map((s) => s.slot_id));
  v.new_npcs = v.new_npcs.filter((n) => nslots.has(n.slot_id));
  keepFirst(v.new_npcs, L.newNpcs, out, 'new_npcs');
  for (const n of v.new_npcs) truncField(n, 'hook', L.newNpcHookWords, out, 'new npc hook');
  // the newscasts: only the networks code sent; a graphic is one of code's (its numbers are code's)
  const tvIds = new Set((ctx.outlets || []).filter((o) => o.kind === 'tv').map((o) => o.outlet_id));
  const gids2 = new Set((ctx.tvGraphics || []).map((g) => g.id));
  v.broadcasts = v.broadcasts.filter((b) => tvIds.has(b.outlet_id));
  keepFirst(v.broadcasts, L.broadcasts, out, 'broadcasts');
  for (const b of v.broadcasts) {
    keepFirst(b.segments, L.segments, out, 'segments');
    for (const g of b.segments) { if (g.graphic_id && !gids2.has(g.graphic_id)) g.graphic_id = null; truncField(g, 'title', L.segmentTitleWords, out, 'segment title'); truncParas(g, 'text', L.segmentWords, out, 'segment'); }
    b.segments = b.segments.filter((g) => g.text || g.graphic_id);
  }
  v.broadcasts = v.broadcasts.filter((b) => b.segments.length);
  const fslots = new Set((ctx.forumSlots || []).map((f) => f.slot_id));
  { const seen = new Set(); v.forum_posts = v.forum_posts.filter((f) => fslots.has(f.slot_id) && String(f.text || '').trim() && !seen.has(f.slot_id) && seen.add(f.slot_id)); }
  keepFirst(v.forum_posts, L.forumPosts, out, 'forum_posts');
  for (const f of v.forum_posts) truncParas(f, 'text', L.forumPostWords, out, 'forum post');
  // a post that answers another names the poster it answers (the thread is a conversation, not a row of statements)
  { const by = new Map((ctx.forumSlots || []).map((f) => [f.slot_id, f])); for (const f of v.forum_posts) { const sl = by.get(f.slot_id); const sur = String(sl?.answers || '').split(' ').slice(-1)[0]; if (sur && !String(f.text).includes(sur)) { f.text = `${sl.answers}: ${f.text}`; out.warnings.push('forum answer named'); } } }
  if (v.gm_advice != null) { if (!String(v.gm_advice).trim()) v.gm_advice = null; else truncParas(v, 'gm_advice', L.adviceWords, out, 'advice'); }
  // the live scenes' lines: only slots code sent; a Question Period slot needs both the question and the answer
  const sslots = new Map((ctx.sceneSlots || []).map((x) => [x.slot_id, x]));
  { const seen = new Set(); v.scene_lines = v.scene_lines.filter((l) => sslots.has(l.slot_id) && String(l.text || '').trim() && (sslots.get(l.slot_id).kind !== 'qp' || String(l.reply || '').trim()) && !seen.has(l.slot_id) && seen.add(l.slot_id)); }
  keepFirst(v.scene_lines, L.sceneLines, out, 'scene_lines');
  for (const l of v.scene_lines) { truncField(l, 'text', L.sceneTextWords, out, 'scene line'); if (sslots.get(l.slot_id).kind !== 'qp') l.reply = null; else truncField(l, 'reply', L.sceneReplyWords, out, 'scene reply'); }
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
  else if (kind === 'world_turn') worldRules(v, payload, out);
  else if (kind === 'compact') compactRules(v, payload, out);
  else if (kind === 'gm_answer') answerRules(v, payload, out);
  // lints → warnings
  if (world) {
    const texts = kind === 'npc_turn' ? [v.reply] : kind === 'gm_answer' ? [v.answer] : kind === 'qp_exchange' ? [v.minister_reply] : kind === 'world_turn' ? [...v.headlines.map((h) => h.text), ...v.gossip.map((g) => g.text), ...v.commentary.map((c) => c.text), ...v.scene_lines.flatMap((l) => [l.text, l.reply || ''])] : [];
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
