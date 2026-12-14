// Events (DESIGN §10, §12; ARCH §3 events.js, §6.6): anchors (hard, soft with p_hist × (1 − δ), set pieces,
// preconditions, branch cards), the pool of event candidates the world turn picks from, arcs (phases, gatekeepers,
// competitors, pitch-a-project), the M1a set pieces (Diefenbaker's seat, Prince Albert, the December vote, the
// chapter end) and the fast-forward stop conditions.
import { hasRiding, homeBase } from './home.js';
import { conventionStops } from './conventions.js';
import { fitAnchor } from './history.js';
import { ARCS } from './rules/balance.js';
import { rngFor } from './rng.js';
import { applyDelta } from './effects.js';
import { addDriver } from './world.js';
import { dyn, regard, card, isActive, addMemory } from './npc.js';
import { partyOf, recountSeats } from './parties.js';
import { byElection } from './seats.js';
import { byReport } from './elections.js';
import { confidenceVote } from './house.js';
import { clamp, round, truncWords, partyTag } from './util.js';
import { isSitting } from './time.js';
import { partyStops } from './party.js';
import { writableKinds } from './ladders.js';
import { movePatron } from './careers.js';
import { sitsOutside } from './parties.js';

// ------------------------------------------------------------------------------------------------ anchors
/** δ by anchor domain: how far the world has drifted from history on that front (§12.3). */
function deltaFor(state, domain) {
  const d = state.divergence || {};
  switch (domain) {
    case 'leadership': return Math.max(d['leaders.LIB'] || 0, d['leaders.PC'] || 0);
    case 'budget': case 'confidence': case 'election': case 'government': return d.govt || 0;
    case 'quebec': return d.quebec || 0;
    case 'energy': return d.energy || 0;
    default: return 0;
  }
}
/** Preconditions: names are flags, with a few computed ones. */
export function preconditionHolds(state, world, name) {
  switch (name) {
    case 'historicalDeaths': return state.settings.historicalDeaths !== false;
    case 'govt_standing': return !state.flags.govt_defeated;
    case 'embassy_promise_open': return !state.flags.embassy_closed;
    case 'house_sitting': return !!state.flags.house_sitting || isSitting(world, state.week);
    default: return !!state.flags[name];
  }
}
/** Anchors due this week (all kinds), in date order. */
export function anchorsDue(state, world, week = state.week) {
  return (world.anchorsByWeek?.[week] || []).filter((a) => !state.anchors[a.id]).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * Fire (or roll) one anchor and apply its code effects. Returns {id, fired, outcome, branch, facts}.
 * Soft anchors fire with p_hist × (1 − δ); when they do not, their branch card (if any) applies instead.
 */
export function fireAnchor(state, world, a, { halfVariance = false } = {}) {
  const rec = { id: a.id, week: state.week, title: a.title, fired: false, outcome: null, branch: null, facts: [] };
  state.anchors[a.id] = rec;
  // scripted history is let through only while the game still fits it (history.js): the same government, the same
  // leader, the people it names still in their offices. Otherwise it is skipped, or told with the game's own names.
  const fit = fitAnchor(state, world, a);
  if (!fit.ok) {
    rec.outcome = fit.replaced ? 'left to the game' : `did not happen: ${fit.why}`; rec.skipped = true; rec.diverged = true;
    state.log.push({ week: state.week, type: 'history_skipped', ref: a.id, why: fit.why });
    (state.history ||= { fired: [], skipped: [] }).skipped.push({ id: a.id, week: state.week, why: fit.why, replaced: !!fit.replaced });
    return rec;
  }
  if (fit.anchor !== a) { a = fit.anchor; rec.title = a.title; if (a.adapted) { rec.adapted = true; if (a.npcId) rec.npcId = a.npcId; if (a.vars) rec.vars = a.vars; } }
  const pre = (a.preconditions || []).every((n) => preconditionHolds(state, world, n));
  if (!pre) { rec.outcome = 'preconditions not met'; rec.skipped = true; if (a.branchCard) rec.branch = applyBranch(state, world, a.branchCard, a); return rec; }
  const soft = a.kind === 'soft';
  const p = soft ? (a.p_hist ?? 1) * (1 - clamp(deltaFor(state, a.domain), 0, 1)) : 1;
  if (soft && !rngFor(state, 'anchor', a.id).chance(p)) {
    rec.outcome = 'did not happen';
    if (a.branchCard) rec.branch = applyBranch(state, world, a.branchCard, a);
    return rec;
  }
  rec.fired = true;
  rec.outcome = a.realOutcome || 'as history records';
  applyAnchorEffects(state, world, a, rec);
  // set pieces and computed anchors
  if (a.domain === 'death' && a.npcId) deathOf(state, world, a.npcId, rec);
  if (a.domain === 'byelection' && a.kind === 'setpiece') princeAlbert(state, world, a, rec);
  else if (a.domain === 'byelection' && a.ridingId) historyByElection(state, world, a, rec);
  if (a.domain === 'confidence') {
    const onPaper = state.house.pendingVotes.find((v) => v.confidence && v.week === state.week);
    const res = confidenceVote(state, world, onPaper ? { voteId: onPaper.id } : {});
    if (res.cast) { rec.vars = res.cast; if (!res.cast.hist) { rec.adapted = true; rec.title = res.cast.kind === 'budget' ? `The vote on the ${res.cast.finSur} budget` : 'The vote of confidence'; } }
    rec.outcome = `${res.survived ? 'The government survives' : 'The government is defeated'} ${Math.max(res.yeas, res.nays)}–${Math.min(res.yeas, res.nays)}${res.socred === 'government' ? ', the Créditistes voting with it' : ', the Créditistes abstaining'}`;
    rec.vote = { yeas: res.yeas, nays: res.nays, survived: res.survived, delayed: res.delayed, socred: res.socred };
    rec.facts.push(`Yeas ${res.yeas}, nays ${res.nays}`);
    if (res.survived && a.branchCard) rec.branch = applyBranch(state, world, a.branchCard, a);
  }
  if (a.domain === 'budget') state.flags.budget_tabled = true;
  if (a.arcId || a.kind === 'setpiece') openArcForAnchor(state, world, a);
  state.log.push({ week: state.week, type: 'anchor', ref: a.id, fired: true });
  return rec;
}
function applyAnchorEffects(state, world, a, rec) {
  const e = a.effects || {};
  for (const g of e.gallup || []) addDriver(state, { party: g.party === 'GOVT' ? state.government.party : g.party, amount: g.amount, label: g.label || a.title, decayWeeks: g.decayWeeks || 8, source: 'anchor' });
  const rng = rngFor(state, 'anchor-fx', a.id);
  for (const m of e.meters || []) {
    const amt = Array.isArray(m.amount) ? rng.range(m.amount[0], m.amount[1]) : m.amount;
    if (amt) applyDelta(state, { path: m.meter, amount: amt, reason: a.title, kind: 'event' });
  }
  for (const f of e.flags || []) state.flags[f] = true;
  rec.facts.push(...(a.factIds || []));
}
function applyBranch(state, world, branchId, a) {
  const b = (world.branchCards || []).find((x) => x.id === branchId) || world.branchById?.[branchId];
  if (!b?.options?.length) return null;
  const rng = rngFor(state, 'branch', branchId);
  const w = (o) => (o.weightBy === 'deal.score' ? 0.5 + (state.house.deal.SC.score || 0) / 50 : o.weightBy === 'deal.terms' ? 0.3 + state.house.deal.SC.terms.length : o.weightBy === 'trudeau_resigns' ? (state.flags.lib_leadership_open ? 2 : 0.1) : 1);
  const opt = rng.weighted(b.options, w);
  for (const g of opt.effects?.gallup || []) addDriver(state, { party: g.party, amount: g.amount, label: g.label || b.id, decayWeeks: g.decayWeeks || 8, source: 'branch' });
  for (const f of opt.effects?.flags || []) state.flags[f] = true;
  state.flags[`branch_${branchId}`] = opt.id;
  state.log.push({ week: state.week, type: 'branch', ref: branchId, option: opt.id, anchor: a.id });
  return { id: branchId, option: opt.id, summary: opt.summary };
}
/** A death: the person leaves the world; a member's seat falls vacant (a by-election is called later). */
function deathOf(state, world, npcId, rec) {
  dyn(state, npcId).status = 'dead';
  const rid = Object.keys(state.ridings).find((k) => state.ridings[k].mp === npcId);
  if (rid) {
    state.ridings[rid].mp = null;
    state.house.byElections[rid] = { ridingId: rid, vacantWeek: state.week, status: 'vacant', cause: 'death', formerMp: npcId };
    recountSeats(state, world);
    rec.facts.push(`${world.ridingById[rid].name} is vacant`);
  }
}
/** A by-election history records without a set piece: the sitting member leaves (as they did), and the vote is held. */
function historyByElection(state, world, a, rec) {
  const rid = a.ridingId;
  if (!state.ridings?.[rid] || state.house.byElections?.[rid]?.status === 'held') { rec.outcome = 'no vacancy'; return; }
  if (!state.house.byElections?.[rid]) {
    const old = state.ridings[rid].mp;
    if (old && old === state.player?.id) { rec.outcome = 'no vacancy'; return; }
    if (old) { const d = dyn(state, old); d.status = 'retired'; d.office = { kind: 'provincial', since: state.week }; }
    state.ridings[rid].mp = null;
    (state.house.byElections ||= {})[rid] = { ridingId: rid, vacantWeek: state.week, status: 'vacant', cause: 'resignation', formerMp: old || null };
    recountSeats(state, world);
  }
  princeAlbert(state, world, a, rec);
}
/** The Prince Albert by-election (polling day week 25): the seat model decides, with the player's help hours. */
function princeAlbert(state, world, a, rec) {
  const rid = a.ridingId || Object.keys(state.house.byElections).find((k) => state.house.byElections[k].status !== 'held');
  if (rid && state.house.byElections[rid] && state.arcs) {
    const arc = Object.values(state.arcs).find((x) => x.anchorId === a.id);
    if (arc) state.house.byElections[rid].playerHours = Math.max(state.house.byElections[rid].playerHours || 0, arc.hoursSpent || 0);
  }
  const be = state.house.byElections[rid];
  if (!rid || !be || state.ridings[rid].mp) { rec.outcome = 'no vacancy'; return; }
  const res = byElection(state, world, rid, { playerHours: be.playerHours || 0, candidates: realWinnerFor(world, a) });
  be.status = 'held'; be.result = { winner: res.winner, shares: res.shares, margin: res.margin, mp: res.mp, help: res.help };
  byReport(state, world, rid, res, { formerParty: partyOf(state, world, be.formerMp) || null, holders: { [res.winner]: res.mp } });
  const loser = partyOf(state, world, be.formerMp) || 'PC';
  const last = state.log[state.log.length - 1];
  if (last?.type === 'byelection' && res.winner !== loser) last.loser = loser;
  rec.outcome = `${card(state, world, res.mp)?.name || 'The new member'} (${partyTag(res.winner)}) wins ${world.ridingById[rid].name} by ${round(res.margin, 1)} points`;
  rec.byElection = be.result;
  rec.result = { name: card(state, world, res.mp)?.name || null, party: res.winner };
  const arc = Object.values(state.arcs).find((x) => x.anchorId === a.id && x.status === 'open');
  if (arc) closeArc(state, world, arc, res.winner === state.player.party, 'by-election result');
  if (res.winner === state.player.party && (be.playerHours || 0) > 0) applyDelta(state, { path: 'partyBase', amount: 3, reason: 'Helped hold Prince Albert', kind: 'event' });
  else if ((be.playerHours || 0) >= 6) applyDelta(state, { path: 'caucus', amount: 1, reason: 'Went to Prince Albert for the party', kind: 'event' });
}
/** The historical winner as the candidate when the real winner's party wins (Hovdebo for the NDP). */
function realWinnerFor(world, a) {
  const r = world.ridingById[a.ridingId];
  const id = a.winnerNpcId || Object.values(world.npcs).find((n) => n.status === 'candidate' && (n.roles || []).some((x) => x.office === 'candidate' && r && x.file === r.name))?.id;
  return id ? { [world.npcs[id].party]: id } : {};
}

/**
 * Set-piece arcs that open before their anchor (Prince Albert: weeks 22–25, so the player can go and help) and the
 * by-election call that makes `byelection_help` hours count. Called at beginWeek.
 */
export function openSetPieces(state, world) {
  const out = [];
  for (const t of world.arcTemplates || []) {
    if (t.kind !== 'setpiece' || !t.weeks || t.weeks[0] !== state.week || state.arcs[t.id]) continue;
    const a = (world.anchors || []).find((x) => x.id === t.eligibility?.anchor);
    if (!a || !(a.preconditions || []).every((n) => preconditionHolds(state, world, n))) continue;
    // the by-election is called whoever the player is; the arc is the player's only when it fits them (a reporter covers it)
    if (arcEligible(state, world, t)) openArc(state, world, t.id, { anchorId: a.id });
    if (a.domain === 'byelection' && a.ridingId && state.house.byElections[a.ridingId]) {
      Object.assign(state.house.byElections[a.ridingId], { status: 'called', calledWeek: state.week, pollingWeek: a.week });
    }
    out.push(t.id);
  }
  return out;
}

/** A crossing written by history: Richard Janelle (SoCred) to the PCs during 1979 (date uncertain, DESIGN §7.3). */
export function historicalCrossings(state, world) {
  const out = [];
  const id = 'npc_richard_janelle';
  if (state.week === 21 && world.npcs[id] && !state.flags.janelle_crossed && partyOf(state, world, id) === 'SC' && isActive(state, world, id) && (state.divergence.govt || 0) < 0.5
    // he crossed to the government of the day, which in history was Conservative: no such crossing if another party governs
    && (state.government?.party || 'PC') === 'PC' && Object.values(state.ridings).some((r) => r.mp === id)) {
    dyn(state, id).party = 'PC';
    state.flags.janelle_crossed = true;
    recountSeats(state, world);
    out.push({ npc: id, from: 'SC', to: 'PC', text: `${world.npcs[id].name} crosses the floor to sit as a Progressive Conservative`, conf: '?' });
    state.log.push({ week: state.week, type: 'crossing', ref: id, from: 'SC', to: 'PC' });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ who an arc or an event is for
// Batch 7: arcs and event templates say whose they are. `positions` lists the positions they fit; `needsRiding` wants a
// riding chosen; `party` is a party key, 'government' (the governing party's members) or 'partisan' (anyone in a party
// room: not the Gallery, not an independent). An arc whose writing the position cannot do is not theirs either.
const posOf = (state) => state.player.position || 'mp';
function partyFits(state, want) {
  const p = state.player;
  if (!want) return true;
  if (want === 'government') return !!p.party && p.party === state.government?.party && !sitsOutside(state);
  if (want === 'partisan') return posOf(state) !== 'media' && !!p.party && !['IND', 'OTH'].includes(p.party) && !sitsOutside(state);
  return p.party === want;
}
export function arcEligible(state, world, t) {
  if (!t) return false;
  const P = posOf(state);
  if (t.positions && !t.positions.includes(P)) return false;
  if (t.needsRiding && !hasRiding(state.player)) return false;
  if (!partyFits(state, t.party)) return false;
  if (P !== 'mp') { const can = writableKinds(state); if ((t.phases || []).some((ph) => ph.writing && !can.includes(ph.writing))) return false; }
  return true;
}
/** Is an event template one that could happen to this player (position, riding, party, date)? */
export function templateEligible(state, world, t) {
  const e = t.eligibility || {};
  const P = posOf(state);
  if (t.positions && !t.positions.includes(P)) return false;
  if (t.needsRiding && !hasRiding(state.player)) return false;
  if (!partyFits(state, t.party || e.party)) return false;
  if (e.anchorOnly || e.baggageOnly) return false;
  if (e.weeks && (state.week < e.weeks[0] || state.week > e.weeks[1])) return false;
  if (e.months && !e.months.includes(String(state.date || '').slice(5, 7))) return false;
  if (e.minDate && String(state.date || '') < e.minDate) return false;
  return true;
}

// ------------------------------------------------------------------------------------------------ pool events
/** 3–6 eligible pool candidates for the world turn (Resolve step 15). */
export function candidates(state, world) {
  const p = state.player;
  // the riding, or (with none chosen) home: region and province from home, no rural/urban setting
  const hb = homeBase(state, world), r = hb.riding || { setting: null, region: hb.region, prov: hb.prov };
  const rng = rngFor(state, 'candidates');
  const cd = state.events.cooldowns || {};
  const pool = (world.eventTemplates || []).filter((t) => {
    const e = t.eligibility || {};
    if (e.settings && !(r.setting && e.settings.includes(r.setting))) return false;
    if (e.regions && !e.regions.includes(r.region)) return false;
    if (e.provinces && !e.provinces.includes(r.prov)) return false;
    if (e.sitting != null && e.sitting !== isSitting(world, state.week)) return false;
    if (cd[t.id] && state.week - cd[t.id] < (t.cooldownWeeks || 6)) return false;
    return templateEligible(state, world, t);
  });
  const n = Math.min(pool.length, rng.int(3, 6));
  const picked = [];
  const left = [...pool];
  for (let i = 0; i < n && left.length; i++) {
    const t = rng.weighted(left, (x) => x.weight ?? 1);
    left.splice(left.indexOf(t), 1);
    picked.push({ id: `EV-${t.id}#${state.week}-${i + 1}`, template: t.id, title: t.title, region: r.prov, params: t.params || [], summary: truncWords(t.text || t.title, 40) });
  }
  state.events.candidates = picked;
  return picked;
}
/**
 * Apply a pool event the GM picked (step 17). Effects are code: ranges rolled by seed; params must be allowed.
 * The effects go into next week's opening ledger (queued) unless `now`.
 */
export function applyEvent(state, world, candidateId, params = [], { now = false } = {}) {
  const c = state.events.candidates.find((x) => x.id === candidateId);
  if (!c) return null;
  const t = (world.eventTemplates || []).find((x) => x.id === c.template);
  const okParams = {};
  for (const pdef of t.params || []) {
    const got = params.find((x) => x.key === pdef.key)?.value;
    okParams[pdef.key] = pdef.allowed?.includes(got) ? got : pdef.allowed?.[0];
  }
  const ev = { id: candidateId, template: t.id, title: t.title, params: okParams, week: state.week };
  state.events.fired.push(ev);
  (state.events.cooldowns ||= {})[t.id] = state.week;
  if (now) applyEventEffects(state, world, ev); else state.events.pending.push(ev);
  return ev;
}
export function applyEventEffects(state, world, ev) {
  const t = (world.eventTemplates || []).find((x) => x.id === ev.template);
  if (!t) return;
  const rng = rngFor(state, 'event-fx', ev.id);
  const sev = ev.params?.severity === 'major' ? 1.5 : 1;
  for (const [k, v] of Object.entries(t.effects || {})) {
    const amt = Array.isArray(v) ? rng.range(v[0], v[1]) * sev : v * sev;
    if (k === 'caseQueue') { for (let i = 0; i < Math.round(amt); i++) state.player.caseQueue.push({ id: `case_ev_${ev.id}_${i}`, week: state.week, kind: 'event' }); continue; }
    if (k === 'gallupGov') { addDriver(state, { party: state.government.party, amount: amt, label: t.title.toLowerCase(), decayWeeks: 6, source: 'event' }); continue; }
    if (typeof amt === 'number' && amt) applyDelta(state, { path: k, amount: amt, reason: t.title, kind: 'event' });
  }
}
/** Apply pool events queued last week (beginWeek). */
export function applyPendingEvents(state, world) {
  const list = state.events.pending.splice(0);
  for (const ev of list) applyEventEffects(state, world, ev);
  return list;
}

// ------------------------------------------------------------------------------------------------ arcs (§10.1)
function gatekeeperId(state, world, g) {
  if (!g) return null;
  if (g.startsWith('role:')) {
    const role = g.slice(5);
    if (role === 'regional_minister') return world.regionalMinisters?.[homeBase(state, world).prov] || null;
    return state.player.people[role] || state.player.staff[role] || null;
  }
  return g;
}
/** Templates the player may pitch now (§10.1 "pitch a project"); at least one is always on offer. */
export function pitchable(state, world) {
  // a project at home needs a riding to build it in; each position has projects of its own (batch 7)
  const r = hasRiding(state.player) ? world.ridingById[state.player.ridingId] : null;
  const open = Object.values(state.arcs).filter((a) => a.status === 'open');
  if (open.length >= ARCS.maxOpen) return [];
  return (world.arcTemplates || []).filter((a) => a.kind === 'pitch' && !state.arcs[a.id] && arcEligible(state, world, a) && (!a.needsRiding || (r && (!a.eligibility?.settings || a.eligibility.settings.includes(r.setting)) && (!a.eligibility?.provinces || a.eligibility.provinces.includes(r.prov)))));
}
/** Open an arc (pitch-a-project or a set piece). Returns {ok, arcId} or {ok:false, error}. */
export function openArc(state, world, templateId, { anchorId = null } = {}) {
  const t = world.arcById?.[templateId] || (world.arcTemplates || []).find((a) => a.id === templateId);
  if (!t) return { ok: false, error: 'No such project.' };
  if (state.arcs[t.id]) return { ok: false, error: 'Already under way.' };
  if (!arcEligible(state, world, t)) return { ok: false, error: 'Not a project for someone in your position.' };
  const open = Object.values(state.arcs).filter((a) => a.status === 'open');
  if (open.length >= ARCS.maxOpen) return { ok: false, error: `At most ${ARCS.maxOpen} projects at once.` };
  state.arcs[t.id] = {
    id: t.id, title: t.title, kind: t.kind, startWeek: state.week, phase: 0, status: 'open', hoursSpent: 0, quality: [], anchorId,
    gatekeepers: (t.gatekeepers || []).map((g) => gatekeeperId(state, world, g)).filter(Boolean), phaseResults: [],
    deadlineWeek: t.deadlineWeeks ? state.week + t.deadlineWeeks : t.weeks ? t.weeks[1] : state.week + 30,
  };
  state.log.push({ week: state.week, type: 'arc_open', ref: t.id });
  return { ok: true, arcId: t.id };
}
function openArcForAnchor(state, world, a) {
  const t = (world.arcTemplates || []).find((x) => x.id === a.arcId || x.eligibility?.anchor === a.id || (x.kind === 'prologue' && a.kind === 'setpiece' && x.eligibility?.weeks && state.week >= x.eligibility.weeks[0] && state.week <= x.eligibility.weeks[1]));
  if (t && !state.arcs[t.id] && arcEligible(state, world, t)) openArc(state, world, t.id, { anchorId: a.id });
}
/** Phase success P = 0.15 + 0.35·hoursRatio + 0.25·avgQ + 0.25·gatekeeperSupport (§10.1). */
export function phaseChance(state, world, arc, phase) {
  const hoursRatio = Math.min(1, arc.hoursSpent / Math.max(1, phase.hoursNeeded || 1));
  const q = arc.quality.length ? arc.quality.reduce((s, x) => s + x, 0) / arc.quality.length : phase.writing ? 0 : 0.5;
  const gk = arc.gatekeepers.length ? arc.gatekeepers.reduce((s, id) => s + clamp(regard(state, world, id) / 100, 0, 1), 0) / arc.gatekeepers.length : 0.5;
  return { P: round(0.15 + 0.35 * hoursRatio + 0.25 * q + 0.25 * gk, 3), hoursRatio: round(hoursRatio, 2), q: round(q, 2), gk: round(gk, 2) };
}
/** Weekly arc progress (Resolve step 5 follow-up): resolve phases whose window closed or whose work is done. */
export function tickArcs(state, world) {
  const out = [];
  for (const arc of Object.values(state.arcs).filter((a) => a.status === 'open')) {
    const t = world.arcById?.[arc.id] || (world.arcTemplates || []).find((a) => a.id === arc.id);
    if (!t || t.kind === 'setpiece') continue;      // set pieces close on their anchor
    const ph = t.phases[arc.phase];
    if (!ph) { closeArc(state, world, arc, true, 'all phases'); continue; }
    const rel = state.week - arc.startWeek + 1;
    const ch = phaseChance(state, world, arc, ph);
    const ready = ch.hoursRatio >= 1 && (!ph.writing || arc.quality.length > 0) && rel >= (ph.weeks?.[0] || 1);
    const due = rel >= (ph.weeks?.[1] || 1) || state.week >= arc.deadlineWeek;
    if (!ready && !due) continue;
    const rng = rngFor(state, 'arc', arc.id, arc.phase);
    let ok = rng.chance(ch.P);
    const comp = t.competitors?.length ? Math.max(...t.competitors.map((c) => c.strength)) : 0;
    if (ok && comp && arc.phase === t.phases.length - 1) {
      const gov = state.player.party === state.government?.party ? ARCS.govtBonus : 1;
      ok = 60 * ch.P * gov + rng.normal(0, 10) >= comp;
    }
    arc.phaseResults.push({ phase: ph.key, week: state.week, ok, ...ch });
    out.push({ arc: arc.id, phase: ph.key, ok });
    if (!ok) { closeArc(state, world, arc, false, ph.key); continue; }
    arc.phase++; arc.hoursSpent = 0; arc.quality = [];
    if (arc.phase >= t.phases.length) closeArc(state, world, arc, true, 'all phases');
  }
  return out;
}
/** Close an arc with its reward (accomplishments are the only gate currency, §4.6). */
export function closeArc(state, world, arc, success, why) {
  arc.status = success ? 'done' : 'failed';
  arc.closedWeek = state.week;
  arc.why = why;
  const t = world.arcById?.[arc.id] || (world.arcTemplates || []).find((a) => a.id === arc.id) || {};
  if (success) {
    const rw = t.reward || {};
    for (const [k, v] of Object.entries(rw)) {
      if (k === 'accomplishment' && v) { state.player.accomplishments.push({ kind: v.type || 'constituency', weight: v.weight || 1, week: state.week, via: arc.id }); continue; }
      if (k === 'groups' && v) { for (const [g, amt] of Object.entries(v)) applyDelta(state, { path: `groups.${g}`, amount: amt, reason: t.title, kind: 'event' }); continue; }
      if (k.startsWith('patron.') && typeof v === 'number') { movePatron(state, k.slice(7), v, `${t.title}: success`); continue; }
      if (typeof v === 'number') applyDelta(state, { path: k, amount: v, reason: `${t.title}: success`, kind: 'event' });
    }
    for (const id of arc.gatekeepers) addMemory(state, world, id, { what: `worked with you on ${t.title}`, effect: 3, salience: 3, tags: ['arc'] });
  } else {
    for (const [k, v] of Object.entries(t.failCost || { local: -1 })) { if (k.startsWith('patron.')) movePatron(state, k.slice(7), v, `${t.title}: fell through`); else applyDelta(state, { path: k, amount: v, reason: `${t.title}: fell through`, kind: 'event' }); }
  }
  state.log.push({ week: state.week, type: success ? 'arc_done' : 'arc_failed', ref: arc.id });
  return arc;
}

// ------------------------------------------------------------------------------------------------ fast-forward stops
/**
 * Tier-1 stops before week `w` (§2.4): an anchor due (fastForwardStop), a by-election called in the player's region,
 * a scandal surfacing or a threshold crossing (last resolve), an arc deadline, an urgent card, a death within one
 * connection, or a watch condition.
 */
export function stopConditions(state, world, w = state.week + 1, lastResolve = null) {
  const reasons = [];
  // only news the player must act on stops the clock: a death in the news, however big, is read in the wrap (player review)
  const readOnly = (a) => /dies$/.test(a.title || '') || /boat-people|embassy-dropped|mississauga/.test(a.id);
  for (const a of world.anchorsByWeek?.[w] || []) if (a.fastForwardStop && !readOnly(a) && !state.anchors[a.id] && (a.preconditions || []).every((n) => preconditionHolds(state, world, n) || n === 'budget_tabled' || n === 'govt_defeated' || n === 'prince_albert_vacant')) reasons.push({ kind: 'anchor', ref: a.id, text: a.title });
  if (lastResolve?.menaces?.surfaced?.length) reasons.push({ kind: 'scandal', text: 'Something from your past has surfaced.' });
  if (lastResolve?.menaces?.crossings?.length) reasons.push({ kind: 'threshold', text: 'A rumour has crossed a line.' });
  for (const arc of Object.values(state.arcs)) if (arc.status === 'open' && arc.deadlineWeek === w) reasons.push({ kind: 'arc', ref: arc.id, text: `${arc.title}: deadline` });
  // an urgent card no longer blocks the recess: fast-forward lets it lapse and says so (turn.js fastForward)
  const region = homeBase(state, world).region;
  for (const be of Object.values(state.house.byElections)) if (be.status === 'vacant' && be.vacantWeek === state.week && world.ridingById[be.ridingId].region === region) reasons.push({ kind: 'byelection', ref: be.ridingId, text: `A by-election in ${world.ridingById[be.ridingId].name}` });
  if (hasRiding(state.player) && (state.player.hours.watch || []).includes('my_riding') && (lastResolve?.riding?.big || false)) reasons.push({ kind: 'watch', text: 'Something happened in your riding.' });
  if (state.inbox.slips.some((s) => s.kind === 'opener' && s.openerKind === 'leader' && !s.answered && !s.aide?.held)) reasons.push({ kind: 'leader', text: 'The leader is calling.' });
  // party membership: a hearing, a decision on an application, an invitation, a case or an applicant waiting on a
  // leader are never settled in the player's absence
  reasons.push(...partyStops(state, world, w));
  // a policy convention: the player's own party's weekend, and the steps of it the player has a part in (conventions.js)
  for (const r of conventionStops(state, world, w)) reasons.push(r);
  return reasons;
}
