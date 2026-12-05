// GM payloads from state (GM-CONTRACT §4–§5): the campaign record (L1), the recent block (L2), NPC cards and the
// per-kind ctx. Player text is tag-stripped here (and again on the server). toBody() wraps a payload into the
// API.md request body {v:1, data:{campaign_record, recent, request:{meta,...ctx}, submission, doc_kind, group, lang}}.
import { SCHEMA_VERSION, DOC_KIND_TO_SERVER, LIMITS } from './gm-schemas.js';
import { stripTags } from './lint.js';
import { card, regard, regardView, relOf, traitsOf } from './npc.js';
import { partyOf } from './parties.js';
import { roleOf } from './who.js';
import { hashSeed } from './rng.js';
import { truncWords, wordCount } from './util.js';
import { POSTS } from './rules/thresholds.js';

const GUARDRAIL = 'Real person: public 1979 self only; no secrets, no private life, no crimes or scandals, lawful political moves only.';

/** Short NPC card (≈60 tokens). */
export function shortCard(state, world, id) {
  const n = card(state, world, id);
  if (!n) return null;
  return { id, name: n.name, real: !!n.real, party: partyOf(state, world, id), role: roleOf(state, world, id), region: n.region || world.ridingById?.[n.ridingId]?.region || null, voice: truncWords(n.voice?.register || n.voice?.sample || '', 20), stance: truncWords(n.stance || n.wants || '', 15) };
}
const AXIS_WORDS = { econ: ['left on the economy', 'right on the economy'], fed: ['centralist', 'provincialist'], quebec: ['federalist on Quebec', 'soft-nationalist on Quebec'], energy: ['for Ottawa on energy', 'for the producing provinces'], social: ['socially liberal', 'socially conservative'], continental: ['economic nationalist', 'continentalist'] };
/** Full NPC card (npc_turn only). Facts are code-written; perceptions are what the NPC believes. */
export function fullCard(state, world, id) {
  const n = card(state, world, id);
  const c = shortCard(state, world, id);
  if (!n || !c) return null;
  const rel = relOf(state, id);
  const ideo = Object.entries(n.ideology || {}).filter(([, v]) => Math.abs(v) >= 30).map(([k, v]) => AXIS_WORDS[k]?.[v > 0 ? 1 : 0]).filter(Boolean).join(', ');
  const rv = regardView(state, world, id);
  const facts = [`Regard: ${rv.label}`];
  if (rel.owedToPlayer) facts.push(`Owes the player ${rel.owedToPlayer} favour${rel.owedToPlayer > 1 ? 's' : ''}`);
  if (rel.owedByPlayer) facts.push(`The player owes ${rel.owedByPlayer} favour${rel.owedByPlayer > 1 ? 's' : ''}`);
  for (const pr of state.player.promises.filter((x) => x.to === id && x.status === 'broken').slice(-2)) facts.push(`Player broke a promise wk ${pr.closedWeek}`);
  return {
    ...c, traits: traitsOf(n), ideologyWords: ideo || 'a party moderate', ambition: n.ambition?.target || n.wants || null, fear: n.fear || null,
    guardrails: n.real ? GUARDRAIL : null, impression: String(rel.impression || '').slice(0, 200), perceptions: rel.perceptions.map((p) => `${n.name.split(' ').slice(-1)[0]} believes ${p.text}`).slice(-3),
    facts, memory: rel.memory.slice(-5).map((m) => `wk ${m.wk}: ${m.what}`), lang: n.lang || (world.ridingById?.[n.ridingId]?.language === 'francophone' ? 'fr' : 'en'),
  };
}

/** L1: the campaign record (cached per player server-side). No meters: numbers go in ctx.facts per request. */
export function record(state, world) {
  const p = state.player;
  const r = world.ridingById[p.ridingId];
  return {
    player: { id: p.id, name: p.name, party: p.party, riding: { id: r.id, name: r.name, province: r.prov, language: r.language, setting: r.setting }, age: p.age, gender: p.gender, languages: p.lang, background: p.background, traits: p.traits, posts: p.posts.map((x) => POSTS[x.post]?.label || x.post), ambitions: p.ambitions, gmNote: truncWords(stripTags(p.gmNote), 60) },
    divergence: Object.fromEntries(Object.entries(state.divergence).filter(([, v]) => v)),
    canon: state.canon.slice(-20),
    chronicle: truncWords(state.chronicles.slice(-1)[0]?.text || '', 400),
    fictionalNpcs: Object.values(state.generated).filter((g) => state.npcs[g.id]?.tier === 'S' || state.npcs[g.id]?.tier === 'A').slice(0, 20).map((g) => ({ id: g.id, name: g.name, role: roleOf(state, world, g.id) })),
  };
}
/** L2: recent state. */
export function recent(state, world) {
  const latest = state.polls.published.slice(-1)[0];
  const e = state.economy?.weekly;
  return {
    weekSummaries: Object.entries(state.wraps).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([w, x]) => `wk ${w}: ${truncWords(x.summary || '', 40)}`),
    headlines: Object.entries(state.press.frontPages).sort((a, b) => b[0] - a[0]).flatMap(([, pgs]) => pgs.map((x) => x.headline)).slice(0, 8),
    stateDigest: { sitting: !!state.house.sitting, gallup: latest ? { ...latest.national, week: latest.week } : null, issues: (world.issues || []).filter((i) => (!i.live || i.live <= state.date) && (!i.until || i.until >= state.date)).slice(0, 4).map((i) => i.id), economy: e ? { cpi: e.cpi, unemployment: e.unemployment, prime: e.prime } : null, houseBusiness: state.house.pendingVotes.map((v) => v.motion).slice(0, 3) },
  };
}
const dials = (state) => ({ satire: state.settings.content?.satire || 'sharp', corruption: state.settings.content?.corruption || 'full', adult: !!state.settings.content?.adult, onScreenDeath: !!state.settings.content?.onScreenDeath, director: state.settings.director || 'front_page' });

/** The hash keying the client result store: normalized text + kind + week (DESIGN §13.5 rule 7). */
export function payloadHash(kind, week, text) {
  if (!text) return null;
  const t = String(text).toLowerCase().replace(/\s+/g, ' ').trim();
  return `h${hashSeed(kind, week, t).toString(16)}${hashSeed(t, kind).toString(16)}`;
}

/**
 * Build the payload for a kind. args by kind:
 *  judge: {doc}; qp_exchange: {doc, stage, previous}; npc_turn: {thread, text, menus, exchangeNo, cap};
 *  world_turn: {ctx}; compact: {thread}
 * @returns {{kind, record, recent, ctx, submission, docKind, lang, group, meta}}
 */
export function buildPayload(state, world, kind, args = {}) {
  const base = { kind, record: record(state, world), recent: recent(state, world), group: false, lang: 'en', submission: null, docKind: null };
  let ctx = {};
  if (kind === 'judge' || kind === 'qp_exchange') {
    const d = args.doc;
    const b = d.brief;
    const text = stripTags(args.text ?? d.text).slice(0, LIMITS.submission.maxChars);
    const voices = [state.player.people.deputy_whip, state.player.people.local_editor, ...(state.player.rivals || []).slice(0, 2)].filter(Boolean).map((id) => shortCard(state, world, id)).filter(Boolean).slice(0, 8);
    ctx = {
      docKind: d.kind, rubricColumn: b.rubricColumn, weights: b.weights,
      brief: { title: b.title, audience: b.audience, issue: b.issue?.title || null, wordBand: b.wordBand, cap: b.cap, partyLine: b.partyLine, newsHook: b.newsHook },
      submissionMeta: { title: String(d.title || '').slice(0, 120), lang: d.lang || 'en', words: wordCount(text) },
      factPackIds: (world.factpack || []).slice(0, 40).map((f) => f.id).filter(Boolean), reactionVoices: voices,
      weekIssues: (world.issues || []).filter((i) => (!i.live || i.live <= state.date) && (!i.until || i.until >= state.date)).slice(0, 4).map((i) => i.id),
      riding: world.ridingById[state.player.ridingId].name,
    };
    if (kind === 'qp_exchange') {
      const q = state.house.qpRoster[state.week] || {};
      ctx = { ...ctx, stage: args.stage || 'question', minister: fullCard(state, world, args.ministerId || q.ministerId), file: q.file || 'the government', maidenQuestion: !!q.maiden, heckleMood: state.week >= 26 ? 'rowdy' : 'lively', previous: args.previous || null };
    }
    Object.assign(base, { submission: text, docKind: DOC_KIND_TO_SERVER[d.kind], lang: d.lang || 'en' });
  } else if (kind === 'npc_turn') {
    const t = args.thread;
    const text = stripTags(args.text);
    ctx = {
      thread: { id: t.id, channel: t.channel, privacy: t.privacy, topic: t.topic, summary: t.summary, last: t.exchanges.slice(-6).map((e) => ({ who: e.who === state.player.id ? 'player' : e.who, text: e.text })), present: t.present || undefined },
      npc: fullCard(state, world, t.npcId), playerMessageWords: wordCount(text), menus: args.menus, exchangeNo: args.exchangeNo, exchangeCap: args.cap,
      regardNow: Math.round(regard(state, world, t.npcId)),
    };
    if (!ctx.thread.present) delete ctx.thread.present;
    Object.assign(base, { submission: text, lang: ctx.npc?.lang || 'en' });
  } else if (kind === 'world_turn') {
    ctx = args.ctx;
  } else if (kind === 'compact') {
    const t = args.thread;
    ctx = { mode: 'thread', thread: { id: t.id, channel: t.channel, participants: t.participants.filter((x) => x !== state.player.id), transcript: t.exchanges.map((e) => ({ who: e.who === state.player.id ? 'player' : e.who, text: stripTags(e.text) })) } };
  }
  base.ctx = ctx;
  base.meta = { requestId: `r_${hashSeed(state.seed, state.week, kind, JSON.stringify(ctx).length, base.submission || '').toString(16)}`, schema: SCHEMA_VERSION, week: state.week, date: state.date, hash: payloadHash(kind, state.week, base.submission), dials: dials(state) };
  return base;
}

/** The API.md request body. Only the allowed `data` keys (the server answers 400 unknown_field otherwise). */
export function toBody(payload) {
  return { v: 1, data: { campaign_record: payload.record, recent: payload.recent, request: { meta: payload.meta, ...payload.ctx }, submission: payload.submission ?? null, doc_kind: payload.docKind ?? null, group: !!payload.group, lang: payload.lang || 'en' } };
}
