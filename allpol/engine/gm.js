// The GM adapter (GM-CONTRACT §6): RemoteGM (API.md transport: /session, /gm/<kind> with SSE, /budget, /health;
// live-text extraction; desk fallback) and MockGM (deterministic desk heuristics, canned lines, templates; a
// judgePolicy for tests and sims). Switchable at runtime. Never imports gm-prompts/.
import { KIND_SETTINGS, RUBRIC_DIMS, LIMITS } from './gm-schemas.js';
import { validate } from './validate.js';
import { toBody } from './gmreq.js';
import { makeRng, hashSeed } from './rng.js';
import { anachronisms } from './lint.js';
import { words, wordCount, truncWords, fill, clamp } from './util.js';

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
  for (const o of ctx.outlets || []) {
    if (o.kind === 'weekly') continue;
    const fb = (T.frontPageFallbacks || ['Ottawa watches and waits']);
    headlines.push({ outlet_id: o.outlet_id, text: truncWords(leadTitle || pick(rng, fb), 12), topic: anchors[0]?.id ? 'anchor' : 'politics' });
  }
  const weekly = (ctx.outlets || []).find((o) => o.kind === 'weekly');
  if (weekly) headlines.push({ outlet_id: weekly.outlet_id, text: ctx.playerStory?.picked_up ? truncWords(ctx.playerStory.headline_hint, 12) : 'Member reports to the riding', topic: 'riding' });
  if (ctx.playerStory?.picked_up && ctx.playerStory.outlet_id && !headlines.some((h) => h.outlet_id === ctx.playerStory.outlet_id)) headlines.push({ outlet_id: ctx.playerStory.outlet_id, text: truncWords(ctx.playerStory.headline_hint, 12), topic: 'player' });
  const [hlo, hhi] = LIMITS.world_turn.headlines;
  while (headlines.length < hlo && (ctx.outlets || []).length) headlines.push({ outlet_id: ctx.outlets[headlines.length % ctx.outlets.length].outlet_id, text: pick(rng, T.frontPageFallbacks || ['Ottawa watches']), topic: 'politics' });
  headlines.length = Math.min(headlines.length, hhi);
  const town = String(ctx.doorstepHint || '').split(':')[0] || 'the riding';
  return {
    events, headlines,
    npc_moves: (ctx.npcMoves || []).map((m) => ({ npc_id: m.npc_id, action: m.action, target: m.target ?? null, public_text: truncWords(m.note || m.action, 40) })),
    inbox: (ctx.inboxSlots || []).map((s) => ({ slot_id: s.slot_id, from_npc_id: s.from_npc_id, subject: truncWords(s.purpose, 10), body: `${s.purpose}. Can you call back this week?`, reply_options: s.reply_options || ['R-call', 'R-ignore'] })),
    gossip: (ctx.gossip || []).map((g) => ({ gossip_id: g.gossip_id, text: `Overheard in the lobby: ${g.angle}.` })),
    anchor_narration: anchors.map((a) => ({ anchor_id: a.id, text: truncWords(`${a.title}. ${a.outcome || ''}`, 120) })),
    world_desk: pick(rng, T.worldDesk || ['Elsewhere this week, the world went on.']),
    commentary: (ctx.commentaryVoices || []).map((v) => ({ voice_id: v.voice_id, kind: v.kind, text: v.kind === 'callin' ? fill(pick(rng, T.callers || ['Caller from {town}: Ottawa should listen.']), { town }) : v.kind === 'cartoon' ? (ctx.cartoon?.caption || 'Ottawa, this week.') : v.kind === 'letter' ? 'Sir: our member should spend less time in Ottawa and more at home.' : truncWords(`${v.outlet}: the government counts heads and hopes.`, 60) })),
    doorstep: truncWords(ctx.doorstepHint || pick(rng, T.doorstep || ['Quiet week on the doorsteps.']), 25),
    week_summary: truncWords(`Week ${(ctx.weeks || []).join('–')}: ${leadTitle || 'a working week in Ottawa and the riding'}.`, 150),
    canon_updates: [], new_npcs: [],
  };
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

export function createRemoteGM({ fetchImpl = globalThis.fetch, baseUrl = '/allpol/api/v1', world = null, fallback } = {}) {
  const st = { online: null, ink: null, inkAt: null, lastError: null, failures: {} };
  let token = null;
  try { token = storage()?.getItem('allpol.token') || null; } catch { token = null; }
  async function session(renew = false) {
    const r = await fetchImpl(`${baseUrl}/session`, { method: 'POST', headers: renew && token ? { Authorization: `Bearer ${token}` } : {} });
    if (!r.ok) throw new Error(`session ${r.status}`);
    const j = await r.json();
    token = j.token;
    try { storage()?.setItem('allpol.token', token); } catch { /* private mode */ }
    return j;
  }
  async function post(kind, body, signal, renewed = false) {
    if (!token) await session();
    const r = await fetchImpl(`${baseUrl}/${KIND_SETTINGS[kind].path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal });
    if (r.status === 401 && !renewed) { await session(true); return post(kind, body, signal, true); }
    return r;
  }
  async function readStream(r, kind, onDelta, onProgress) {
    const ex = KIND_SETTINGS[kind].liveField ? liveExtractor(KIND_SETTINGS[kind].liveField) : null;
    let text = '';
    const handle = (events) => {
      for (const e of events) {
        if (e.event === 'delta' && ex && onDelta) { const t = ex(e.data?.text || ''); if (t != null) onDelta(t); }
        if (e.event === 'progress' && onProgress) onProgress(e.data);
      }
    };
    if (r.body?.getReader) {
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let pending = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = dec.decode(value, { stream: true });
        text += chunk; pending += chunk;
        const cut = pending.lastIndexOf('\n\n');
        if (cut >= 0) { handle(parseSSE(pending.slice(0, cut))); pending = pending.slice(cut + 2); }
      }
      if (pending) handle(parseSSE(pending));
    } else { text = await r.text(); handle(parseSSE(text)); }
    return parseSSE(text);
  }
  const api = {
    mode: 'remote',
    async call(kind, payload, { onDelta, onProgress, signal } = {}) {
      const desk = async (why) => { st.lastError = why; const f = await fallback.call(kind, payload, { onDelta }); return { ...f, source: 'desk', desk: true, why }; };
      try {
        const r = await post(kind, toBody(payload), signal);
        if (!r.ok) return desk(`http ${r.status}`);
        const events = await readStream(r, kind, onDelta, onProgress);
        const end = events.find((e) => ['result', 'refusal', 'error'].includes(e.event));
        const done = events.find((e) => e.event === 'done');
        if (done?.data?.remaining_usd != null) st.ink = { centsLeft: Math.round(done.data.remaining_usd * 100), cap: st.ink?.cap ?? null };
        if (!end) return desk('no result');
        if (end.event !== 'result' || end.data?.valid === false) { const f = await desk(end.event); return { ...f, refusal: end.event === 'refusal' ? end.data : null, holdForGm: !!end.data?.hold_for_gm }; }
        const v = validate(kind, end.data.output, payload, { world, date: payload.meta?.date });
        if (!v.ok) {
          const key = payload.meta?.requestId;
          st.failures[key] = (st.failures[key] || 0) + 1;
          if (st.failures[key] >= 2) return desk('validation failed twice');
          return { ok: false, retry: true, errors: v.errors, source: 'remote', desk: false };
        }
        st.online = true;
        return { ok: true, result: v.value, warnings: v.warnings, source: 'remote', desk: false, meta: { requestId: end.data.request_id, usage: end.data.usage, servedBy: end.data.served_by } };
      } catch (e) { st.online = false; return desk(`network: ${e?.message || e}`); }
    },
    async quota() {
      try { const r = await fetchImpl(`${baseUrl}/budget`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); if (!r.ok) return null; const j = await r.json(); st.ink = { centsLeft: j.remaining_cents, cap: j.caps?.daily_cents ?? null }; return j; } catch { return null; }
    },
    async health() { try { const r = await fetchImpl(`${baseUrl}/health`); const j = await r.json(); st.online = !!j.ok; return j; } catch { st.online = false; return null; } },
    setMode() {},
    status() { return { mode: 'remote', online: st.online, ink: st.ink, lastError: st.lastError }; },
  };
  return api;
}

/**
 * createGM({mode: 'auto'|'remote'|'desk'|'mock', fetchImpl, baseUrl, mockOptions, world}) → the adapter.
 * 'auto' = remote when /health is ok, else desk. 'desk' = MockGM desk reads; 'mock' = MockGM with mockOptions.
 */
export function createGM({ mode = 'auto', fetchImpl = globalThis.fetch, baseUrl = '/allpol/api/v1', mockOptions = {}, world = null } = {}) {
  const deskGM = createMockGM({ world, desk: true });
  const mockGM = createMockGM({ world, ...mockOptions });
  const remote = fetchImpl ? createRemoteGM({ fetchImpl, baseUrl, world, fallback: deskGM }) : null;
  let cur = mode;
  let checked = false;
  const held = [];
  const pickImpl = async () => {
    if (cur === 'mock') return mockGM;
    if (cur === 'desk' || !remote) return deskGM;
    if (cur === 'remote') return remote;
    if (!checked) { checked = true; const h = await remote.health(); if (!h?.ok) cur = 'desk'; }
    return cur === 'desk' ? deskGM : remote;
  };
  return {
    get mode() { return cur === 'auto' ? 'remote' : cur; },
    async call(kind, payload, opts = {}) { const impl = await pickImpl(); return impl.call(kind, payload, opts); },
    async quota() { return remote ? remote.quota() : null; },
    setMode(m) { cur = m; checked = false; },
    status() { return cur === 'mock' ? mockGM.status() : cur === 'desk' || !remote ? { mode: 'desk', online: false, ink: null, lastError: remote?.status().lastError || null } : remote.status(); },
    hold(item) { held.push(item); return held.length; },
    async flushHeld(handler) { const out = []; while (held.length) { const it = held.shift(); out.push(await handler(it)); } return out; },
  };
}
