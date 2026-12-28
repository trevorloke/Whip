// GM payloads from state (GM-CONTRACT §4–§5): the campaign record (L1), the recent block (L2), NPC cards and the
// per-kind ctx. Player text is tag-stripped here (and again on the server). toBody() wraps a payload into the
// API.md request body {v:1, data:{campaign_record, recent, request:{meta,...ctx}, submission, doc_kind, group, lang}}.
import { issueLive } from './issues.js';
import { quotesForJudge, interviewBrief } from './gallery.js';
import { SCHEMA_VERSION, DOC_KIND_TO_SERVER, LIMITS } from './gm-schemas.js';
import { stripTags } from './lint.js';
import { card, regardView, relOf, traitsOf } from './npc.js';
import { partyOf } from './parties.js';
import { roleOf } from './who.js';
import { hashSeed } from './rng.js';
import { truncWords, wordCount } from './util.js';
import { POSTS } from './rules/thresholds.js';
import { POSITIONS } from './creation.js';
import { liveLines } from './live.js';
import { liveRecord } from './liverecord.js';
import { situation, adviceHints, landed } from './copydesk.js';
import { recordBrief, styledRole, recordTie } from './recordplay.js';
import { statusOf, mem, formerParty, partyAdj } from './membership.js';
import { institutionLines } from './institutions.js';
import { partyLine } from './house.js';
import { makesSense } from './conversations.js';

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
    facts, memory: rel.memory.slice(-5).map((m) => `wk ${m.wk}: ${m.what}`), ...(recordTie(state, world, id) ? { recordTie: recordTie(state, world, id) } : {}), lang: n.lang || (world.ridingById?.[n.ridingId]?.language === 'francophone' ? 'fr' : 'en'),
  };
}

/** L1: the campaign record (cached per player server-side). No meters: numbers go in ctx.facts per request. */
export function record(state, world) {
  const p = state.player;
  const r = world.ridingById[p.ridingId];
  return {
    player: { id: p.id, name: p.name, party: p.party, riding: p.ridingDeferred ? null : { id: r.id, name: r.name, province: r.prov, language: r.language, setting: r.setting }, ...(p.ridingDeferred ? { noRiding: 'has not chosen a riding: based in Ottawa, with no constituency, no association and no local standing' } : {}), age: p.age, gender: p.gender, languages: p.lang, background: p.background, traits: p.traits, posts: p.posts.map((x) => POSTS[x.post]?.label || x.post), ambitions: p.ambitions, gmNote: truncWords(stripTags(p.gmNote), 60), membership: membershipWord(state), ...backstoryOf(state, world) },
    divergence: Object.fromEntries(Object.entries(state.divergence).filter(([, v]) => v)),
    canon: state.canon.slice(-20),
    chronicle: truncWords(state.chronicles.slice(-1)[0]?.text || '', 400),
    fictionalNpcs: Object.values(state.generated).filter((g) => state.npcs[g.id]?.tier === 'S' || state.npcs[g.id]?.tier === 'A').slice(0, 20).map((g) => ({ id: g.id, name: g.name, role: roleOf(state, world, g.id) })),
  };
}
/** The player's standing with parties in a few words (member, suspended, independent, applicant). */
export function membershipWord(state) {
  const st = statusOf(state);
  if (st === 'none') return 'no party (Press Gallery)';
  const m = mem(state), p = state.player;
  const app = m.application && ['pending', 'deferred', 'accepted', 'conditional'].includes(m.application.status) ? `; applicant to the ${partyAdj(state, m.application.party)} party (${m.application.status}${m.application.approach !== 'public' && !m.application.leaked ? ', not public' : ''})` : '';
  if (st === 'member') return `member of the ${partyAdj(state, p.party)} party${m.stage >= 2 ? ' (formally warned by the whip)' : ''}${app}`;
  if (st === 'suspended') return `suspended from the ${partyAdj(state, m.home)} caucus; sits apart as an independent until readmitted${app}`;
  const f = formerParty(state);
  return `independent${f ? ` (formerly ${partyAdj(state, f)}; ${m.left?.how === 'expelled' ? 'expelled' : 'left'} in week ${m.left?.week ?? m.since})` : ''}: no caucus, no whip, free votes${app}`;
}
/** The player's backstory for the campaign record: the description, the record, its people, the press-kit biography. */
function backstoryOf(state, world) { try { const b = recordBrief(state, world); for (const k of Object.keys(b)) b[k] = Array.isArray(b[k]) ? b[k].map((x) => stripTags(String(x)).slice(0, 300)) : stripTags(String(b[k])).slice(0, 900); return b; } catch { return {}; } }
/** L2: recent state. `before`: only the summaries and front pages of earlier weeks (the end of a turn is told what came before it). */
export function recent(state, world, { before = Infinity } = {}) {
  const latest = state.polls.published.slice(-1)[0];
  const e = state.economy?.weekly;
  const past = (o) => Object.entries(o).filter(([w]) => +w < before).sort((a, b) => b[0] - a[0]);
  return {
    weekSummaries: past(state.wraps).slice(0, 4).map(([w, x]) => `wk ${w}: ${truncWords(x.summary || '', 40)}`),
    headlines: past(state.press.frontPages).flatMap(([, pgs]) => pgs.map((x) => x.headline)).slice(0, 8),
    stateDigest: { sitting: !!state.house.sitting, gallup: latest ? { ...latest.national, week: latest.week } : null, issues: (world.issues || []).filter((i) => issueLive(state, i)).slice(0, 4).map((i) => i.id), economy: e ? { cpi: e.cpi, unemployment: e.unemployment, prime: e.prime } : null, houseBusiness: state.house.pendingVotes.map((v) => v.motion).slice(0, 3) },
  };
}
/** The judge's request.context (API.md): six short strings the server checks. */
export function speakerContext(state, world) {
  const p = state.player;
  const r = world.ridingById[p.ridingId];
  const party = ['PC', 'LIB', 'NDP', 'SC'].includes(p.party) ? p.party : undefined;
  const post = p.posts?.slice(-1)[0];
  const st = statusOf(state);
  const role0 = p.minister?.title && p.party === state.government?.party ? `${p.minister.title} (a minister of the Crown)` : post ? (POSTS[post.post]?.label || post.post) : (!p.position || p.position === 'mp' ? 'backbencher' : (POSITIONS[p.position]?.label || p.position));
  const role = st === 'independent' ? (!p.position || p.position === 'mp' ? 'independent member' : `independent; ${p.footing || role0}`) : st === 'suspended' ? `${role0}; suspended from caucus` : role0;
  const noHome = p.ridingDeferred || p.position === 'media';
  const ctx = { speaker: p.name, party: p.position === 'media' ? undefined : party, riding: noHome ? undefined : r?.name, province: noHome ? undefined : r?.prov, date: state.date, role: p.position === 'media' ? `Press Gallery reporter, ${world.outletById?.[p.outlet]?.name || 'the Gallery'}` : role };
  // the record goes with the role ("backbencher; former mayor of Brandon"): the judge reads who is speaking
  const styled = styledRole(state);
  if (styled && ctx.role && `${ctx.role}; ${styled}`.length <= 80) ctx.role = `${ctx.role}; ${styled}`;
  return Object.fromEntries(Object.entries(ctx).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => [k, v.slice(0, 80)]));
}
const METER_LABEL = { local: 'Riding', whip: 'Whip', caucus: 'Caucus', press: 'Press', profile: 'Profile', stress: 'Stress', partyBase: 'Party base', family: 'Family', health: 'Health' };
/** The context of an Ask-the-GM question: the player's own game, in short lines. */
function answerCtx(state, world, text, desk) {
  const p = state.player, m = p.meters || {};
  const S = situation(state, world);
  const lower = text.toLowerCase();
  // people named in the question (surname and first name both present), with their regard for the player in words
  const named = Object.values(world.npcs || {}).filter((n) => n?.name && n.name.split(' ').length >= 2 && lower.includes(n.name.split(' ').slice(-1)[0].toLowerCase()) && lower.includes(n.name.split(' ')[0].toLowerCase())).slice(0, 3)
    .map((n) => { const c = shortCard(state, world, n.id); let rg = null; try { rg = regardView(state, world, n.id).label; } catch { rg = null; } return c ? { ...c, regard: rg } : null; }).filter(Boolean);
  const leader = state.parties?.[p.party]?.leaderId === p.id, pm = state.government?.pm === p.id;
  const seat = Object.values(state.ridings || {}).some((r) => r.mp === p.id);
  const poll = S.poll?.national ? Object.entries(S.poll.national).filter(([k, v]) => k !== 'OTH' && v >= 1).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ') : null;
  const plan = (p.hours?.plan || []).map((a) => `${String(a.activityId).replace(/_/g, ' ')} ${a.hours}h`).join(', ');
  const votes = (state.house?.pendingVotes || []).slice(0, 4).map((v) => truncWords(`wk ${v.week}: ${v.motion}${v.confidence ? ' (confidence)' : ''}${(() => { const l = partyLine(state, v); return l === 'free' ? '; a free vote for this member' : `; the party line is ${l}`; })()}${v.playerVote ? `; you have said ${v.playerVote}` : ''}`, 40));
  const promises = (p.promises || []).filter((x) => x.status === 'open').slice(0, 5).map((x) => truncWords(`to ${card(state, world, x.to)?.name || 'someone'}: ${x.text || x.what || x.kind || 'a promise'}${x.due != null ? ` (due wk ${x.due})` : ''}`, 30));
  return {
    context: speakerContext(state, world),
    position: `${POSITIONS[p.position || 'mp']?.label || p.position || 'Member of Parliament'}${pm ? '; Prime Minister' : leader ? '; party leader' : ''}${['mp', 'candidate'].includes(p.position || 'mp') || leader ? (seat ? '; holds a seat in the House' : '; holds no seat in the House') : ''}`,
    week: state.week, phase: state.phase,
    sheet: Object.keys(METER_LABEL).filter((k) => typeof m[k] === 'number' && !(k === 'local' && (p.ridingDeferred || p.position === 'media')) && !(k === 'whip' && !['mp', 'senator'].includes(p.position || 'mp')) && !(['caucus', 'partyBase'].includes(k) && p.position === 'media')).map((k) => `${METER_LABEL[k]} ${Math.round(m[k])} of 100`),
    ...(p.ridingDeferred ? { noRiding: 'The player has chosen no riding: nothing local exists for them (no association, no constituents, no local paper). Never name a riding as theirs.' } : {}),
    hours: `${Math.round(p.hours?.free ?? 0)} free hours this week${plan ? `; planned: ${plan}` : '; nothing planned yet'}`,
    standings: `${S.ids.map((k) => `${k} ${S.seats[k]}`).join(', ')}; ${S.majority} for a majority; government: ${S.gov}${S.minority ? ` (minority, ${S.short} short)` : ''}; Prime Minister: ${S.pm || 'none'}`,
    poll: poll ? `latest published poll: ${poll}` : null,
    sitting: S.sitting ? 'the House is sitting this week' : 'the House is not sitting this week',
    playerActs: S.docs.slice(0, 4).map((d) => `${String(d.kind).replace(/_/g, ' ')} (${landed(d) === 'good' ? 'landed well' : landed(d) === 'bad' ? 'went badly' : 'passable'}): "${truncWords(String(d.text || '').replace(/\s+/g, ' '), 24)}"`),
    liveScenes: liveLines(state, world, { max: 8 }),
    institutions: institutionLines(state, world, { max: 8 }),
    races: S.races.map((r) => truncWords(`${r.name} leadership: ${r.cands.slice(0, 4).map((c) => `${c.name} ${c.share}%`).join(', ')}; convention in ${r.weeksLeft} week(s)`, 40)),
    campaign: S.campaign ? `general election campaign, ${S.campaign.weeksLeft ?? '?'} weeks to polling day` : null,
    byElections: S.byCalled.map((b) => `${b.name}: polling wk ${b.week}${b.player ? ' (you are the candidate)' : ''}`),
    votesDue: votes, promises,
    hints: adviceHints(state, world, { S }),
    people: named,
    // how the game actually works on the points the question touches (the desk's own answer): never contradict it
    deskNotes: (desk || []).slice(1, 7).map((x) => truncWords(x, 110)),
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
 *  world_turn: {ctx} (turnwords.js askTurn); compact: {thread}; gm_answer: {text, desk} (the question, and the desk's own answer lines)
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
      weekIssues: (world.issues || []).filter((i) => issueLive(state, i)).slice(0, 4).map((i) => i.id),
      riding: state.player.ridingDeferred ? null : world.ridingById[state.player.ridingId].name,
      // API.md: the judge reads the speaker from request.context and lets only request.npcs react.
      context: speakerContext(state, world),
      npcs: voices.map((v) => ({ id: v.id })),
      // the speaker's live scenes this turn (Question Period, races, the campaign, scrums): context for relevance,
      // the reactions and the advice; never a reason to change a score
      liveScenes: liveLines(state, world, { max: 6 }),
      // what the speaker has been (the judge does not see the campaign record): for the reactions and the advice only
      ...(backstoryOf(state, world).record ? { speakerRecord: backstoryOf(state, world).record.slice(0, 4) } : {}),
    };
    // a reporter's piece: the notebook (who said what, on what terms) and how the piece used it
    const iq = quotesForJudge(state, world, d);
    if (iq) ctx.interviewQuotes = iq;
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
      // what the player has just done in public (Question Period, a debate, a tour stop, a scrum): people have seen it
      liveScenes: liveLines(state, world, { max: 6 }).filter((l) => !/\(private plan/.test(l)),
    };
    if (!ctx.thread.present) delete ctx.thread.present;
    // an interview given to a Gallery reporter: the live game master is told so in the record it already reads; the
    // desk gets the structured brief (never sent to the server)
    if (t.interview) { ctx.liveScenes = [`This thread is a press interview: the player is a reporter for ${world.outletById?.[state.player.outlet]?.name || 'a newspaper'}; answer the question asked, on the record, in sentences fit to quote; no bargaining.`, ...ctx.liveScenes].slice(0, 6); base.deskInterview = interviewBrief(state, world, t, text); }
    // desk mode reads the same record in its structured form (never sent to the server: toBody takes ctx only)
    // never this thread's own record read back to the player (a scrum is logged when it opens)
    base.deskLive = liveRecord(state, world, { publicOnly: true }).filter((e) => e.what && !/^(watched|sat through)/.test(e.what) && e.ref !== t.id && !(t.channel === 'scrum' && e.kind === 'press' && e.week === state.week)).slice(-2).map((e) => ({ what: e.what, how: e.how || null, won: e.won ?? null, kind: e.kind }));
    // whether the player sits with the government: only a government member is asked to choose between the PM and home
    base.deskPlayerGov = !!state.player.party && state.player.party === state.government?.party && ['mp', 'senator'].includes(state.player.position || 'mp');
    // what is on the menu and would make no sense between these two: the desk does not offer it or ask for it
    base.deskNot = [...(args.menus?.deals || []), ...(args.menus?.asks || [])].map((x) => x.id).filter((id) => !makesSense(state, world, t.npcId, id));
    Object.assign(base, { submission: text, lang: ctx.npc?.lang || 'en' });
  } else if (kind === 'gm_answer') {
    // Ask the GM: the player's question about their own game, with the state of that game as the game master may
    // know it (what the player can see on their own screens: their meters, the standings, the polls, their record)
    const text = stripTags(args.text).replace(/\s+/g, ' ').trim().slice(0, LIMITS.gm_answer.questionChars);
    ctx = answerCtx(state, world, text, args.desk || []);
    Object.assign(base, { submission: text, deskAnswer: args.desk || [] });
  } else if (kind === 'world_turn') {
    // the finished turn, as turnwords.js askTurn puts it: its own headlines and summary are not its past
    ctx = args.ctx;
    base.recent = recent(state, world, { before: ctx?.turn?.weeks?.[0] ?? Infinity });
  } else if (kind === 'compact') {
    const t = args.thread;
    ctx = { mode: 'thread', thread: { id: t.id, channel: t.channel, participants: t.participants.filter((x) => x !== state.player.id), transcript: t.exchanges.map((e) => ({ who: e.who === state.player.id ? 'player' : e.who, text: stripTags(e.text) })) } };
  }
  base.ctx = ctx;
  base.meta = { requestId: `r_${hashSeed(state.seed, state.week, kind, JSON.stringify(ctx).length, base.submission || '').toString(16)}`, schema: SCHEMA_VERSION, week: state.week, date: state.date, hash: payloadHash(kind, state.week, base.submission), dials: dials(state) };
  return base;
}

// API.md bounds on the free-form data fields: identifier keys, nesting at most 8 levels, at most 4000 values per
// field, strings at most 4000 characters in campaign_record and 1500 in recent and request. The server answers 400 or
// 422 when they are exceeded, so the client fits the data first (it never needs that much in practice).
const KEY_RE = /^[A-Za-z0-9_.:#@-]{1,64}$/;
const STRING_MAX = { campaign_record: 4000, recent: 1500, request: 1500 };
export function fitData(field, value) {
  const max = STRING_MAX[field] || 1500;
  let nodes = 0;
  const walk = (x, depth) => {
    if (x === undefined || typeof x === 'function') return undefined;
    if (++nodes > 3900 || depth > 8) return undefined;
    if (typeof x === 'string') { const ch = [...x]; return ch.length > max ? ch.slice(0, max - 1).join('') + '…' : x; }
    if (x === null || typeof x === 'boolean') return x;
    if (typeof x === 'number') return Number.isFinite(x) ? x : null;
    if (Array.isArray(x)) return x.map((y) => walk(y, depth + 1)).filter((y) => y !== undefined);
    const out = {};
    for (const [k, y] of Object.entries(x)) { if (!KEY_RE.test(k)) continue; const v = walk(y, depth + 1); if (v !== undefined) out[k] = v; }
    return out;
  };
  return walk(value, 0) ?? {};
}
// Kinds that take a submission (API.md): it is required for these and refused for the others.
const SUBMISSION_KINDS = new Set(['judge', 'qp_exchange', 'npc_turn', 'bio_check', 'gm_answer']);
const MAX_BODY = 60000; // under the server's 64 KB, with room for escaping

/** The API.md request body: only the allowed `data` keys, and only those the kind takes. */
export function toBody(payload) {
  const kind = payload.kind;
  const data = {
    campaign_record: fitData('campaign_record', payload.record ?? {}),
    recent: fitData('recent', payload.recent ?? {}),
    request: fitData('request', { meta: payload.meta, ...payload.ctx }),
    group: !!payload.group,
    lang: payload.lang === 'fr' ? 'fr' : 'en',
  };
  if (SUBMISSION_KINDS.has(kind) && payload.submission != null) data.submission = String(payload.submission);
  if (kind === 'judge' && payload.docKind) data.doc_kind = payload.docKind;
  const body = { v: 1, data };
  // Too big: drop the least useful context first (the judge never sees campaign_record anyway).
  const size = () => new TextEncoder().encode(JSON.stringify(body)).length;
  if (size() > MAX_BODY) data.recent = { stateDigest: data.recent?.stateDigest ?? null };
  if (size() > MAX_BODY) data.campaign_record = { player: data.campaign_record?.player ?? null };
  return body;
}
