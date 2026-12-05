// The GM adapter (GM-CONTRACT §6): RemoteGM (API.md transport: /session, /gm/<kind> with SSE, /budget, /health;
// live-text extraction; desk fallback) and MockGM (deterministic desk heuristics, canned lines, templates; a
// judgePolicy for tests and sims). Switchable at runtime. Never imports gm-prompts/.
import { KIND_SETTINGS, RUBRIC_DIMS, LIMITS } from './gm-schemas.js';
import { validate } from './validate.js';
import { toBody } from './gmreq.js';
import { makeRng, hashSeed } from './rng.js';
import { anachronisms } from './lint.js';
import { words, wordCount, truncWords, fill, clamp } from './util.js';
import { leadPlan, weekStories } from './press.js';
import { weekStart } from './time.js';

// ------------------------------------------------------------------------------------------------ MockGM
const pick = (rng, arr) => arr[Math.floor(rng.next() * arr.length)];
/** A phrase from the text to quote as evidence (always a substring after normalization). */
function quoteFrom(text, i = 0) {
  const w = words(text);
  if (!w.length) return '';
  const n = Math.min(6, w.length);
  const start = Math.min(Math.max(0, w.length - n), (i * 7) % Math.max(1, w.length - n + 1));
  return w.slice(start, start + n).join(' ');
}
/** The desk heuristic judge (§14.6): length band, keyword hits, riding name, party line, anachronisms. */
export function deskScores(payload, world) {
  const ctx = payload.ctx || {};
  const text = String(payload.submission || '');
  const lower = text.toLowerCase();
  const n = wordCount(text);
  const [lo, hi] = ctx.brief?.wordBand || [50, 400];
  const lenOk = n >= lo && n <= (ctx.brief?.cap || hi * 1.2);
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length || 1;
  const avgLen = n / sentences;
  const issueHits = (ctx.weekIssues || []).filter((i) => lower.includes(String(i).replace(/_/g, ' ').split(' ')[0])).length;
  const riding = ctx.riding && lower.includes(String(ctx.riding).toLowerCase().split(/[—–-]/)[0].trim());
  const lineWords = String(ctx.brief?.partyLine || '').toLowerCase().split(/\W+/).filter((w) => w.length > 5);
  const lineHits = lineWords.filter((w) => lower.includes(w)).length;
  const anach = world ? anachronisms(world, text, payload.meta?.date || '1979-06-04').length : 0;
  const base = lenOk ? 2 : n < lo / 2 ? 0 : 1;
  const s = {
    clarity: clamp(base + (avgLen < 25 ? 1 : 0) - (avgLen > 40 ? 1 : 0), 0, 3),
    message: clamp(base + (lineHits > 1 ? 1 : 0), 0, 3),
    relevance: clamp(base + (issueHits ? 1 : 0) + (riding ? 1 : 0) - 1, 0, 3),
    persuasion: clamp(base, 0, 3),
    audience_fit: clamp(base + (riding ? 1 : 0) - (anach ? 1 : 0), 0, 3),
    authenticity: clamp(base - (anach ? 1 : 0), 0, 3),
  };
  return { scores: s, flags: [...(n < lo / 2 ? ['too_short'] : []), ...(anach ? ['anachronism'] : []), ...(riding ? ['local_hook'] : [])] };
}
function judgeResult(payload, world, scores, flags, rng, kind) {
  const text = String(payload.submission || '');
  const any4 = Object.values(scores).some((x) => x === 4);
  const out = {
    kind_echo: payload.ctx?.docKind || 'document', lang: payload.lang === 'fr' ? 'fr' : 'en',
    scores: Object.fromEntries(RUBRIC_DIMS.map((d, i) => [d, { score: scores[d] ?? 2, evidence: quoteFrom(text, i) }])),
    risk: Math.min(3, Math.floor(rng.next() * 2)), french_quality: payload.lang === 'fr' ? 2 : null, flags,
    factual_errors: [], weakest_point: 'The aide thinks it could say more about the riding.', strongest_point: 'It is clear about what it wants.',
    standout_reason: any4 ? 'A line the Gallery will quote.' : null, topics: (payload.ctx?.weekIssues || []).slice(0, 2),
    reactions: (payload.ctx?.reactionVoices || []).slice(0, 1).map((v) => ({ npc_id: v.id, line: 'Not bad. Not bad at all.' })),
    quotable: truncWords(quoteFrom(text, 3), LIMITS.judge.quotableWords) || null, headline_if_picked_up: null,
  };
  if (kind === 'qp_exchange') {
    const m = payload.ctx?.minister;
    const avg = Object.values(scores).reduce((a, b) => a + b, 0) / 6;
    return {
      minister_reply: `${m?.name ? 'The minister' : 'The government'} thanks the honourable member and assures the House the matter is under active review.`,
      minister_npc_id: m?.id || 'npc_unknown', ...out,
      exchange_edge: avg >= 3 ? 'player' : avg >= 2 ? 'even' : 'minister', speaker_intervention: rng.next() < 0.08 ? 'order' : 'none', clip_worthy: avg >= 3 && rng.next() < 0.5,
    };
  }
  return out;
}
const INTENT_BY_MOOD = { friendly: ['warmer', 'no_change', 'wants_something', 'offers_deal'], neutral: ['no_change', 'wants_something', 'offers_deal', 'warmer'], guarded: ['no_change', 'cooler', 'refuses'], hostile: ['cooler', 'refuses', 'ends_meeting'] };
function npcResult(payload, world, rng) {
  const ctx = payload.ctx || {};
  // the card's code-written facts carry the regard label (GM-CONTRACT §4.3): "Regard: Warm"
  const label = String((ctx.npc?.facts || []).find((f) => String(f).startsWith('Regard:')) || '').toLowerCase();
  const mood = /ally|warm/.test(label) ? 'friendly' : /enemy/.test(label) ? 'hostile' : /cold/.test(label) ? 'guarded' : 'neutral';
  const menus = ctx.menus || { intents: ['no_change'], deals: [], asks: [] };
  let intents = INTENT_BY_MOOD[mood].filter((i) => menus.intents.includes(i));
  if (!menus.deals?.length) intents = intents.filter((i) => i !== 'offers_deal');
  const intent = intents.length ? pick(rng, intents) : menus.intents[0] || 'no_change';
  const deal = intent === 'offers_deal' && menus.deals?.length ? { menu_id: pick(rng, menus.deals).id, terms_text: null } : null;
  const asks = intent === 'wants_something' && menus.asks?.length ? { menu_id: pick(rng, menus.asks).id } : null;
  const lines = (world?.cannedLines || []).filter((l) => (l.mood === mood || l.mood === 'any') && l.intent === (deal ? 'offers_deal' : intent) && (l.lang || 'en') === (payload.lang === 'fr' ? 'fr' : 'en') && (l.channel === 'any' || l.channel === ctx.thread?.channel || !l.channel));
  const pool = lines.length ? lines : (world?.cannedLines || []).filter((l) => l.intent === intent);
  const tpl = pool.length ? pick(rng, pool).text : 'Leave it with me.';
  const reply = fill(tpl, { player: 'friend', topic: ctx.thread?.topic || 'that', riding: ctx.npc?.region || 'the riding' });
  return { reply: truncWords(reply, ctx.thread?.channel === 'note' ? 40 : 180), intent, deal, asks, perception: null, mood };
}
function worldResult(payload, world) {
  const ctx = payload.ctx || {};
  const T = world?.templates || {};
  const rng = makeRng(hashSeed('world', (ctx.weeks || [0]).join(','), JSON.stringify(ctx.candidates || []).length));
  const events = (ctx.candidates || []).slice(0, Math.min(ctx.maxEvents ?? 1, 1)).map((c) => ({ candidate_id: c.id, params: (c.params || []).map((p) => ({ key: p.key, value: p.allowed?.[0] })).filter((p) => p.value != null), text: c.summary || c.title }));
  const anchors = ctx.anchorsDue || [];
  const leadTitle = anchors.find((a) => a.outcome)?.title;
  const headlines = [];
  // each outlet its own lead and its own words (press.js leadPlan; the same plan assembleFeed uses)
  const week = (ctx.weeks || [1])[0] || 1;
  const national = (ctx.outlets || []).filter((o) => o.kind !== 'weekly');
  const plan = world ? leadPlan(world, { week, outlets: national, stories: weekStories(world, { week, date: weekStart(week), anchors: anchors.filter((a) => !/^(did not happen|preconditions not met)$/.test(a.outcome || '')).map((a) => ({ ...a, fired: true })) }) }) : {};
  for (const o of national) {
    const fb = (T.frontPageFallbacks || ['Ottawa watches and waits']);
    const pl = plan[o.outlet_id];
    headlines.push({ outlet_id: o.outlet_id, text: truncWords(pl?.headline || leadTitle || pick(rng, fb), 12), topic: pl?.topic || (anchors[0]?.id ? 'anchor' : 'politics') });
  }
  const weekly = (ctx.outlets || []).find((o) => o.kind === 'weekly');
  if (weekly) headlines.push({ outlet_id: weekly.outlet_id, text: ctx.playerStory?.picked_up ? truncWords(ctx.playerStory.headline_hint, 12) : ridingLead(T, week), topic: 'riding' });
  if (ctx.playerStory?.picked_up && ctx.playerStory.outlet_id && !headlines.some((h) => h.outlet_id === ctx.playerStory.outlet_id)) headlines.push({ outlet_id: ctx.playerStory.outlet_id, text: truncWords(ctx.playerStory.headline_hint, 12), topic: 'player' });
  const [hlo, hhi] = LIMITS.world_turn.headlines;
  while (headlines.length < hlo && (ctx.outlets || []).length) headlines.push({ outlet_id: ctx.outlets[headlines.length % ctx.outlets.length].outlet_id, text: pick(rng, T.frontPageFallbacks || ['Ottawa watches']), topic: 'politics' });
  headlines.length = Math.min(headlines.length, hhi);
  const town = String(ctx.doorstepHint || '').split(':')[0] || 'the riding';
  const doorProse = doorstepProse(ctx.doorstepHint);
  return {
    events, headlines,
    npc_moves: (ctx.npcMoves || []).map((m) => ({ npc_id: m.npc_id, action: m.action, target: m.target ?? null, public_text: truncWords(m.note || m.action, 40) })),
    inbox: (ctx.inboxSlots || []).map((s) => ({ slot_id: s.slot_id, from_npc_id: s.from_npc_id, subject: truncWords(s.purpose, 10), body: `${s.purpose}. Can you call back this week?`, reply_options: s.reply_options || ['R-call', 'R-ignore'] })),
    gossip: (ctx.gossip || []).map((g) => ({ gossip_id: g.gossip_id, text: `Overheard in the lobby: ${g.angle}.` })),
    anchor_narration: anchors.map((a) => ({ anchor_id: a.id, text: truncWords(`${a.title}. ${a.outcome || ''}`, 120) })),
    world_desk: pick(rng, T.worldDesk || ['Elsewhere this week, the world went on.']),
    commentary: (ctx.commentaryVoices || []).map((v) => ({ voice_id: v.voice_id, kind: v.kind, text: v.kind === 'callin' ? fill(pick(rng, T.callers || ['Caller from {town}: Ottawa should listen.']), { town }) : v.kind === 'cartoon' ? (ctx.cartoon?.caption || 'Ottawa, this week.') : v.kind === 'letter' ? 'Sir: our member should spend less time in Ottawa and more at home.' : truncWords(`${v.outlet}: the government counts heads and hopes.`, 60) })),
    doorstep: truncWords(doorProse || pick(rng, T.doorstep || ['Quiet week on the doorsteps.']), 25),
    week_summary: truncWords(`Week ${(ctx.weeks || []).join('–')}: ${leadTitle || 'a working week in Ottawa and the riding'}.`, 150),
    canon_updates: [], new_npcs: [],
  };
}
/** The riding paper's lead in desk mode: CONTENT's weekly leads, in season, rotated by week. */
function ridingLead(T, week) {
  const month = Number(String(weekStart(week)).slice(5, 7)) || 6;
  const leads = (T.riding?.weeklyLeads || []).filter((h) => !h.includes('{') && (!/fall fair/i.test(h) || (month >= 8 && month <= 10)));
  const extra = ['Member back from Ottawa, office swamped', 'Riding office hears from the town', 'MP makes the rounds at home'];
  const all = [...leads, ...extra];
  return all[(week * 5) % all.length];
}
/** "Town: A (+1.2); B (+0.4)" (the code's doorstep facts) as a sentence a paper would print. */
function doorstepProse(hint) {
  const m = String(hint || '').match(/^([^:]+):\s*(.+)$/);
  if (!m) return null;
  const parts = m[2].split(';').map((x) => x.trim()).filter(Boolean);
  const items = parts.map((x) => x.replace(/\s*\([^)]*\)\s*$/, '').replace(/:\s*\w+$/, '').trim().toLowerCase()).filter(Boolean);
  if (!items.length) return null;
  const up = parts.some((x) => /\(\+/.test(x)), down = parts.every((x) => /\(-|\(−/.test(x));
  return `Around ${m[1].trim()} this week, the talk was of the member's ${items.join(' and ')}. ${down ? 'Not everyone was pleased.' : up ? 'The riding noticed.' : 'A steady week.'}`;
}
function compactResult(payload) {
  const t = payload.ctx?.thread || {};
  return { chronicle: truncWords(`${t.channel || 'Conversation'} with ${(t.participants || []).join(', ')}: ${(t.transcript || []).length} lines, last: ${t.transcript?.slice(-1)[0]?.text || ''}`, 80), npc_impressions: [], dropped_note_ids: [] };
}

/**
 * MockGM. Options: {world, desk = true, judgePolicy(payload) → {dim: score} | number | null}.
 * With desk:true judge results are desk reads (code resolves them at 0.5×, never a Flop).
 */
export function createMockGM({ world = null, desk = true, judgePolicy = null } = {}) {
  return {
    mode: 'mock',
    async call(kind, payload, { onDelta } = {}) {
      const rng = makeRng(hashSeed('mock', kind, payload.meta?.requestId || '', payload.submission || ''));
      let raw;
      let isDesk = false;
      if (kind === 'judge' || kind === 'qp_exchange') {
        let scores, flags = [];
        const pol = judgePolicy ? judgePolicy(payload) : null;
        if (pol != null && !desk) {
          scores = typeof pol === 'number' ? Object.fromEntries(RUBRIC_DIMS.map((d) => [d, pol])) : pol;
        } else { const ds = deskScores(payload, world); scores = ds.scores; flags = ds.flags; isDesk = desk || pol == null; }
        raw = judgeResult(payload, world, scores, flags, rng, kind);
      } else if (kind === 'npc_turn') raw = npcResult(payload, world, rng);
      else if (kind === 'world_turn') raw = worldResult(payload, world);
      else if (kind === 'compact') raw = compactResult(payload);
      else return { ok: false, error: `unknown kind ${kind}`, source: 'desk', desk: true };
      const v = validate(kind, raw, payload, { world, date: payload.meta?.date });
      const live = KIND_SETTINGS[kind]?.liveField;
      if (live && onDelta && v.value?.[live]) onDelta(v.value[live]);
      return { ok: v.ok, result: v.value, errors: v.errors, warnings: v.warnings, source: 'desk', desk: isDesk, meta: { requestId: payload.meta?.requestId } };
    },
    async quota() { return null; },
    setMode() {},
    status() { return { mode: 'mock', online: false, ink: null, lastError: null }; },
  };
}

// ------------------------------------------------------------------------------------------------ RemoteGM
/** Incremental extractor for the first string value of `field` in streamed raw JSON. */
export function liveExtractor(field) {
  let buf = '';
  let start = -1;
  return (chunk) => {
    buf += chunk;
    if (start < 0) {
      const m = new RegExp(`"${field}"\\s*:\\s*"`).exec(buf);
      if (!m) return null;
      start = m.index + m[0].length;
    }
    let out = '', esc = false;
    for (let i = start; i < buf.length; i++) {
      const c = buf[i];
      if (esc) { out += c === 'n' ? '\n' : c === 't' ? '\t' : c === 'u' ? '' : c; esc = false; continue; }
      if (c === '\\') { esc = true; continue; }
      if (c === '"') break;
      out += c;
    }
    return out;
  };
}
/** Parse an SSE text stream into events [{event, data}]. */
export function parseSSE(text) {
  const out = [];
  for (const block of String(text).split(/\n\n/)) {
    let ev = 'message', data = '';
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) ev = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (data) { let d; try { d = JSON.parse(data); } catch { d = data; } out.push({ event: ev, data: d }); }
  }
  return out;
}
function storage() { try { return globalThis.localStorage || null; } catch { return null; } }

/** Friendly words for why a call went to the desk (shown once as a notice; the week never stops). */
const DESK_WORDS = {
  budget_exhausted: "Today's GM ink is used up. The week goes on at your desk.",
  rate_limited: 'The game master needs a breather. Your aide takes this one at the desk.',
  request_in_flight: 'The game master is still on your last piece. Your aide takes this one at the desk.',
  too_many_sessions: 'The game master is not taking new players from this network today. You are playing at your desk.',
  turnstile_failed: 'The game master could not check this browser. You are playing at your desk.',
  not_configured: 'The game master is not set up on this site yet. You are playing at your desk.',
  origin_not_allowed: 'The game master only answers on the game\'s own site. You are playing at your desk.',
  network: 'The game master could not be reached. The week goes on at your desk.',
  refusal: 'The game master declined this one. Your aide handles it at the desk.',
  invalid: 'The game master\'s answer did not add up. Your aide handles this one at the desk.',
  submission: 'Your aide could not send that to the game master (check its length). Read at the desk instead.',
  default: 'The game master hit a problem. The week goes on at your desk.',
};

/**
 * RemoteGM (API.md): POST /session for an anonymous token (renewed once on 401), POST /gm/<kind> streamed as SSE
 * (meta, heartbeat, progress, fallback, delta, then exactly one of result/refusal/error, then done), GET /budget for
 * the GM ink and GET /health. Every failure answers from `fallback` (the desk) with `desk: true` and a `notice`.
 */
export function createRemoteGM({ fetchImpl = globalThis.fetch, baseUrl = '/allpol/api/v1', world = null, fallback, clock = null } = {}) {
  // Wall-clock time (ms) comes from the caller: the engine never reads the clock itself. Without one, refusals are
  // not remembered between calls (each call simply asks the server again).
  const now = typeof clock === 'function' ? () => Number(clock()) || 0 : null;
  const until = (ms) => (now ? now() + ms : 0);
  const isBlocked = () => !!now && now() < st.blockedUntil;
  const st = { online: null, ink: null, inkAt: 0, lastError: null, failures: {}, blockedUntil: 0, blockedWhy: null, servedBy: null };
  let token = null;
  try { token = storage()?.getItem('allpol.token') || null; } catch { token = null; }
  const fetchJ = (url, init = {}) => fetchImpl(url, { credentials: 'same-origin', ...init });
  class ApiError extends Error { constructor(code, status, body) { super(code); this.code = code; this.status = status; this.body = body || {}; } }
  async function readErr(r) { let j = {}; try { j = await r.json(); } catch { /* not JSON */ } return new ApiError(j.error || `http_${r.status}`, r.status, j); }
  async function session(renew = false) {
    const r = await fetchJ(`${baseUrl}/session`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(renew && token ? { Authorization: `Bearer ${token}` } : {}) }, body: '{}' });
    if (!r.ok) {
      const e = await readErr(r);
      if (renew && (r.status === 401 || r.status === 400)) { token = null; return session(false); }
      throw e;
    }
    const j = await r.json();
    token = j.token;
    try { storage()?.setItem('allpol.token', token); } catch { /* private mode */ }
    return j;
  }
  async function post(kind, body, signal, renewed = false) {
    if (!token) await session();
    const r = await fetchJ(`${baseUrl}/${KIND_SETTINGS[kind].path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal });
    if (r.status === 401 && !renewed) { await session(true); return post(kind, body, signal, true); }
    return r;
  }
  async function readStream(r, kind, onDelta, onProgress) {
    const ex = KIND_SETTINGS[kind].liveField ? liveExtractor(KIND_SETTINGS[kind].liveField) : null;
    const events = [];
    const handle = (evs) => {
      for (const e of evs) {
        events.push(e);
        if (e.event === 'delta' && ex && onDelta) { const t = ex(e.data?.text || ''); if (t != null) onDelta(t); }
        if (e.event === 'progress' && onProgress) onProgress(e.data);
        if (e.event === 'fallback' && onProgress) onProgress({ phase: 'fallback', ...e.data });
        // heartbeats only keep the connection open
      }
    };
    if (r.body?.getReader) {
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let pending = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pending += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        const cut = pending.lastIndexOf('\n\n');
        if (cut >= 0) { handle(parseSSE(pending.slice(0, cut))); pending = pending.slice(cut + 2); }
      }
      pending += dec.decode();
      if (pending.trim()) handle(parseSSE(pending));
    } else handle(parseSSE((await r.text()).replace(/\r\n/g, '\n')));
    return events;
  }
  const inkFromBudget = (j) => {
    const caps = j?.caps || {};
    const daily = caps.player_daily || caps.new_player_daily || null;
    return { centsLeft: j?.remaining_cents ?? Math.round((j?.remaining_usd || 0) * 100), cap: daily ? Math.round(daily.limit_usd * 100) : null, resetsAt: daily?.resets_at || null, tier: j?.tier || null, globalAvailable: j?.global_available !== false };
  };
  const api = {
    mode: 'remote',
    async call(kind, payload, { onDelta, onProgress, signal } = {}) {
      const desk = async (code, extra = {}) => {
        const notice = extra.message || DESK_WORDS[code] || DESK_WORDS.default;
        st.lastError = code;
        const f = await fallback.call(kind, payload, { onDelta });
        return { ...f, source: 'desk', desk: true, why: code, notice, ...extra.keep };
      };
      if (isBlocked()) return desk(st.blockedWhy || 'budget_exhausted');
      for (let attempt = 0; attempt < 2; attempt++) {
        let r;
        try {
          r = await post(kind, toBody(payload), signal);
        } catch (e) {
          if (e instanceof ApiError) {
            if (e.status === 429) { st.blockedUntil = until(10 * 60 * 1000); st.blockedWhy = e.code; }
            return desk(e.code, { message: DESK_WORDS[e.code] ? undefined : e.body?.message });
          }
          if (e?.name === 'AbortError') return desk('network');
          st.online = false;
          return desk('network');
        }
        if (!r.ok) {
          const e = await readErr(r);
          if (e.code === 'budget_exhausted') {
            const reset = e.body.resets_at ? Date.parse(e.body.resets_at) : NaN;
            st.blockedUntil = now ? (Number.isFinite(reset) ? reset : until(3600 * 1000)) : 0; st.blockedWhy = e.code;
            st.ink = { ...(st.ink || {}), centsLeft: 0, resetsAt: e.body.resets_at || null };
            return desk('budget_exhausted', { message: e.body.message, keep: { holdForGm: !!e.body.hold_for_gm } });
          }
          if (e.code === 'rate_limited') { st.blockedUntil = until(Math.min(600, Number(e.body.retry_after_s) || 120) * 1000); st.blockedWhy = e.code; }
          if (r.status === 422) return desk('submission');
          if (r.status === 503) st.online = false;
          return desk(e.code);
        }
        let events;
        try { events = await readStream(r, kind, onDelta, onProgress); } catch { st.online = false; return desk('network'); }
        const end = events.find((e) => ['result', 'refusal', 'error'].includes(e.event));
        const done = events.find((e) => e.event === 'done');
        if (done?.data?.remaining_usd != null) st.ink = { ...(st.ink || {}), centsLeft: Math.round(done.data.remaining_usd * 100) };
        if (!end) return desk('network');
        if (end.event === 'refusal') return desk('refusal', { message: end.data?.message, keep: { refusal: end.data, holdForGm: !!end.data?.hold_for_gm } });
        if (end.event === 'error') return desk(end.data?.error || 'default', { message: end.data?.message, keep: { refundHours: !!end.data?.refund_hours } });
        if (end.data?.valid === false) return desk('invalid');
        const v = validate(kind, end.data.output, payload, { world, date: payload.meta?.date });
        if (!v.ok) {
          const key = payload.meta?.requestId || kind;
          st.failures[key] = (st.failures[key] || 0) + 1;
          if (st.failures[key] >= 2 || attempt === 1) return desk('invalid');
          continue; // one more try: the contract allows a second answer before the desk takes over
        }
        st.online = true;
        st.servedBy = end.data.served_by || null;
        return { ok: true, result: v.value, warnings: v.warnings, source: 'remote', desk: false, meta: { requestId: end.data.request_id, usage: end.data.usage, servedBy: end.data.served_by, fallbackUsed: !!end.data.fallback_used, costUsd: done?.data?.cost_usd ?? null, judgement: end.data.judgement || null } };
      }
      return desk('invalid');
    },
    async quota() {
      try {
        if (!token) await session();
        let r = await fetchJ(`${baseUrl}/budget`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.status === 401) { await session(true); r = await fetchJ(`${baseUrl}/budget`, { headers: { Authorization: `Bearer ${token}` } }); }
        if (!r.ok) return null;
        const j = await r.json();
        st.ink = inkFromBudget(j); st.inkAt = now ? now() : 0;
        if (j.desk_mode || j.remaining_cents === 0) { st.blockedUntil = now ? (Date.parse(st.ink.resetsAt || '') || until(3600e3)) : 0; st.blockedWhy = 'budget_exhausted'; }
        else if (st.blockedWhy === 'budget_exhausted') { st.blockedUntil = 0; st.blockedWhy = null; }
        return j;
      } catch { return null; }
    },
    /** GET /health: {ok, ...} or null. A 503 (not configured) answers {ok:false}. */
    async health() {
      try {
        const ctl = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
        const r = await fetchJ(`${baseUrl}/health`, { signal: ctl });
        let j = null;
        try { j = await r.json(); } catch { j = null; }
        st.online = !!(r.ok && j?.ok);
        if (!st.online) st.lastError = r.status === 503 ? 'not_configured' : r.status === 404 ? 'not_found' : 'network';
        return j ? { ...j, ok: st.online } : { ok: false, status: r.status };
      } catch { st.online = false; st.lastError = 'network'; return null; }
    },
    /** Make sure there is a session (POST /session); false if the server will not issue one. */
    async ensureSession() { try { if (!token) await session(); return true; } catch (e) { st.lastError = e?.code || 'network'; if (e?.status === 429) { st.blockedUntil = until(3600e3); st.blockedWhy = e.code; } return false; } },
    setMode() {},
    status() { return { mode: 'remote', online: st.online, ink: st.ink, lastError: st.lastError, blocked: isBlocked() ? st.blockedWhy : (st.blockedWhy === 'budget_exhausted' && !now ? st.blockedWhy : null), servedBy: st.servedBy }; },
  };
  return api;
}

const RECHECK_MS = 5 * 60 * 1000;
/**
 * createGM({mode: 'auto'|'remote'|'desk'|'mock', fetchImpl, baseUrl, mockOptions, world, onNotice}) → the adapter.
 * 'auto' (the default) = the AI game master when GET /health says ok and a session can be had, else the desk,
 * re-checked every 5 minutes. 'desk' = MockGM desk reads, never a fetch; 'mock' = MockGM with mockOptions.
 * onNotice(text, info) is called (at most once a minute for the same text) when a call falls back to the desk.
 */
export function createGM({ mode = 'auto', fetchImpl = globalThis.fetch, baseUrl = '/allpol/api/v1', mockOptions = {}, world = null, onNotice = null, clock = null } = {}) {
  const now = typeof clock === 'function' ? () => Number(clock()) || 0 : () => 0;
  const deskGM = createMockGM({ world, desk: true });
  const mockGM = createMockGM({ world, ...mockOptions });
  const remote = fetchImpl ? createRemoteGM({ fetchImpl, baseUrl, world, fallback: deskGM, clock }) : null;
  let cur = mode;
  let auto = { decided: null, at: 0, why: null }; // 'remote' | 'desk'
  const held = [];
  let lastNotice = { text: null, at: 0 };
  let noticeFn = onNotice;
  const notify = (text, info) => {
    if (!text || !noticeFn) return;
    if (lastNotice.text === text && (!clock || now() - lastNotice.at < 60000)) return;
    lastNotice = { text, at: now() };
    try { noticeFn(text, info); } catch { /* UI only */ }
  };
  async function decide(force = false) {
    if (!remote) { auto = { decided: 'desk', at: now(), why: 'offline' }; return auto; }
    if (!force && auto.decided && (auto.decided === 'remote' || !clock || now() - auto.at < RECHECK_MS)) return auto;
    const h = await remote.health();
    const ok = !!h?.ok && (await remote.ensureSession());
    auto = { decided: ok ? 'remote' : 'desk', at: now(), why: ok ? null : remote.status().lastError || 'network' };
    return auto;
  }
  const pickImpl = async () => {
    if (cur === 'mock') return mockGM;
    if (cur === 'desk' || !remote) return deskGM;
    if (cur === 'remote') return remote;
    const a = await decide();
    return a.decided === 'remote' ? remote : deskGM;
  };
  return {
    get mode() { return cur === 'auto' ? (auto.decided === 'desk' ? 'desk' : 'remote') : cur; },
    async call(kind, payload, opts = {}) {
      const impl = await pickImpl();
      const res = await impl.call(kind, payload, opts);
      if (impl === remote && res?.desk && res.notice) notify(res.notice, { why: res.why, kind });
      return res;
    },
    async quota() { return remote && cur !== 'desk' && cur !== 'mock' ? remote.quota() : null; },
    /** Check the server now (on load and when the player switches the AI on). Returns status(). */
    async probe() { if (cur === 'auto' || cur === 'remote') { await decide(true); if (auto.decided === 'remote') await remote.quota(); } return this.status(); },
    setMode(m) { cur = m; auto = { decided: null, at: 0, why: null }; },
    onNotice(fn) { noticeFn = fn; },
    status() {
      if (cur === 'mock') return { ...mockGM.status(), want: 'mock' };
      if (cur === 'desk' || !remote) return { mode: 'desk', want: 'desk', online: false, ink: null, lastError: null };
      const r = remote.status();
      if (cur === 'auto' && auto.decided === 'desk') return { ...r, mode: 'desk', want: 'auto', online: false, lastError: auto.why || r.lastError };
      return { ...r, mode: 'remote', want: cur, checked: !!auto.decided || cur === 'remote' };
    },
    hold(item) { held.push(item); return held.length; },
    async flushHeld(handler) { const out = []; while (held.length) { const it = held.shift(); out.push(await handler(it)); } return out; },
  };
}
