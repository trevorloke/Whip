// The party system as data (owner answers 17–18). Any number of parties; emergence from slow regional
// pressures; decline (status lost at 12 seats, folding after two years at nothing); mergers that need a
// supermajority at BOTH parties' conventions, counted delegate by delegate.
//
// Riding shares for parties that did not exist in 1979 are produced by `shareTransforms` (an ordered list in
// state.partySystem) applied to the immutable 1979 base shares by seats.js, so saves stay small.
import { DEFAULT_PARTIES, PARTY_STATUS_SEATS, PRESSURE, EMERGENT_TEMPLATES, MERGER } from './rules/parties.js';
import { distance, clamp, normalize, round, partyTag } from './util.js';
import { rngFor } from './rng.js';
import { personKind } from './ids.js';

/** Party definitions: defaults overlaid with data/parties.json (if CONTENT ships one). */
export function partyDefs(world) {
  const out = {};
  for (const [k, v] of Object.entries(DEFAULT_PARTIES)) out[k] = { ...v, ideology: { ...v.ideology } };
  for (const p of world?.partiesData || []) if (p?.id) out[p.id] = { ...(out[p.id] || {}), ...p };
  return out;
}

export function initParties(state, world) {
  const defs = partyDefs(world);
  state.parties = {};
  for (const d of Object.values(defs)) {
    state.parties[d.id] = {
      id: d.id, name: d.name, short: d.short, nickname: d.nickname, colour: d.colour, founded: d.founded, real: !!d.real,
      status: d.status, seats: 0, cohesion: 64, leaderSecurity: 70, discontent: 0, sleaze: 0, strength: {},
      leaderId: world?.partyLeaders?.[d.id] || null, delegates: d.delegates, supermajority: d.supermajority,
      ideology: { ...d.ideology }, emergent: false, foundedWeek: null, zeroSince: null,
      factions: d.id === 'PC' ? ['red_tory', 'western_populist', 'quebec_nationalist', 'bay_street'] : [],
    };
  }
  // §7.6 Party Strength: SoCred near 15 in Quebec and under 10 elsewhere [design values]; the big three ~60.
  for (const p of Object.values(state.parties)) {
    for (const prov of ['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT']) {
      p.strength[prov] = p.id === 'SC' ? (prov === 'QC' ? 15 : 6) : p.id === 'OTH' ? 0 : p.id === 'PC' && prov === 'QC' ? 30 : p.id === 'NDP' && ['QC', 'PE'].includes(prov) ? 20 : 55;
    }
  }
  state.partySystem = { pressures: {}, lastMajorWeek: null, mergers: {}, shareTransforms: [], log: [], nextMergerId: 1 };
}

/** Party ids in the state (default: every party not defunct or merged; OTH included). */
export function partyIds(state, { includeOther = true, includeGone = false } = {}) {
  return Object.values(state.parties || {})
    .filter((p) => (includeGone || !['defunct', 'merged'].includes(p.status)) && (includeOther || p.id !== 'OTH'))
    .map((p) => p.id);
}

/** A person's current party: the player, generated people, then any state override, then the world record. */
// ------------------------------------------------------------------------------------------------ names
// One way to name any party, the four of 1979 and any that emerge or merge later (state.parties): 'long' the full
// name as a label ("Progressive Conservative", "Western Reform Movement"), 'short' as a paper's shorthand ("PC",
// "Western Reform"), 'plural' its people ("Liberals", "the Western Reform Movement" as a collective). Never "undefined".
const PN_LONG = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit', OTH: 'Independent' };
const PN_SHORT = { PC: 'PC', LIB: 'Liberal', NDP: 'NDP', SC: 'Social Credit', OTH: 'Independent' };
const PN_PLURAL = { PC: 'Progressive Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes', OTH: 'Independents' };
export function partyName(state, k, form = 'long') {
  if (!k) return form === 'plural' ? 'others' : 'Other';
  const p = state?.parties?.[k];
  const known = form === 'plural' ? PN_PLURAL[k] : form === 'short' ? PN_SHORT[k] : PN_LONG[k];
  // a party that kept a founding code but took a new name (a merger) is called by its name
  if (known && (!p || !p.emergent)) return known;
  if (p) return form === 'short' ? p.short || p.name || String(k) : p.name || p.short || String(k);
  return known || String(k);
}
/** The word before "candidate", or in brackets after a name: "Conservative", "New Democrat", "Western Reform". */
export const partyWord = (state, k) => (state?.parties?.[k]?.emergent || partyTag(k) === k ? partyName(state, k, 'short') : partyTag(k));
export function partyOf(state, world, id) {
  if (!id) return null;
  if (id === state.player?.id) return state.player.party;
  const k = personKind(id);
  if (k === 'generated') return state.generated?.[id]?.party ?? null;
  return state.npcs?.[id]?.party ?? world?.npcs?.[id]?.party ?? null;
}

/**
 * Does the player sit outside every caucus (an independent, or a member suspended from caucus: membership.js)? A leaf
 * reader for modules that only need the answer.
 */
export const sitsOutside = (state) => (state?.membership ? ['independent', 'suspended'].includes(state.membership.status) : state?.player?.party === 'OTH') && state?.player?.position !== 'media';

/** Recount seats from the ridings and refresh official status. */
export function recountSeats(state, world) {
  const seats = {};
  for (const r of Object.values(state.ridings || {})) {
    if (!r.mp) continue;
    const p = partyOf(state, world, r.mp) || 'OTH';
    seats[p] = (seats[p] || 0) + 1;
  }
  for (const p of Object.values(state.parties)) {
    p.seats = seats[p.id] || 0;
    if (['defunct', 'merged', 'bloc'].includes(p.status)) continue;
    p.status = p.seats >= PARTY_STATUS_SEATS ? 'active' : 'no_status';
  }
  for (const [pid, n] of Object.entries(seats)) if (!state.parties[pid]) state.parties.OTH.seats += n;
  return seats;
}

// ------------------------------------------------------------------------------------------------ emergence
const REGION_OF_PROV = { NL: 'Atlantic', PE: 'Atlantic', NS: 'Atlantic', NB: 'Atlantic', QC: 'Quebec', ON: 'Ontario', MB: 'Prairies', SK: 'Prairies', AB: 'Prairies', BC: 'BC', YT: 'North', NT: 'North' };
export const regionOfProv = (p) => REGION_OF_PROV[p] || null;

/**
 * Monthly tick (first week of each month). Pressures rise from world conditions and decay otherwise; a party forms
 * only at the cap, by a seeded roll, and never within a decade of the last major change.
 */
export function tickPartySystem(state, world, inputs = {}) {
  const ps = state.partySystem;
  if (!ps) return [];
  const out = [];
  const govt = state.government?.party || 'PC';
  const op = state.polls?.opinion || {};
  // inputs from conditions [design values]; callers may pass extra pushes (events, player actions)
  const push = { ...inputs };
  const westSeatsGov = Object.values(state.ridings || {}).filter((r) => r.mp && ['Prairies', 'BC'].includes(world.ridingById?.[r.id]?.region) && partyOf(state, world, r.mp) === govt).length;
  if (govt !== 'PC' && westSeatsGov <= 2) push.western_alienation = (push.western_alienation || 0) + 6;
  if (state.flags?.nep) push.western_alienation = (push.western_alienation || 0) + 4;
  if (state.flags?.referendum_lost_by_yes || (state.divergence?.quebec || 0) > 0.5) push.quebec_split = (push.quebec_split || 0) + 4;
  if (state.flags?.constitution_without_quebec) push.quebec_split = (push.quebec_split || 0) + 8;
  for (const p of Object.values(state.parties)) if (p.id !== 'OTH' && p.status !== 'defunct' && p.status !== 'merged' && (op[p.id] ?? 10) < 8 && p.seats > 20) push.collapse = (push.collapse || 0) + 5;
  push.single_issue = (push.single_issue || 0) + (state.week > 200 ? 1 : 0);
  // the long run (batch 9): the country's own files feed the movements (issuegen.js)
  const liveTpl = new Set((state.issuesGen?.list || []).filter((i) => i.live <= state.date && (!i.until || i.until >= state.date)).map((i) => i.template));
  // the 1979 files that never close count too, from 1984 (a movement takes years to organise)
  if (state.date >= '1984-01-01') for (const i of world.issues || []) if ((!i.live || i.live <= state.date) && (!i.until || i.until >= state.date)) liveTpl.add({ west_alienation: 'west', fisheries: 'atlantic', acid_rain: 'climate' }[i.id] || i.id);
  const lp = (cause, n) => { push[cause] = (push[cause] || 0) + n; };
  if (liveTpl.has('west') || liveTpl.has('pipelines')) lp('western_alienation', 4);
  if (state.issuesGen?.prov?.QC?.gov === 'PQ' || liveTpl.has('sovereignty')) lp('quebec_split', 4);
  if (liveTpl.has('climate') || liveTpl.has('coasts') || liveTpl.has('wildfire')) lp('single_issue', 3.5);
  if (liveTpl.has('atlantic') || liveTpl.has('coasts')) lp('maritime_rights', 3.5);
  if (liveTpl.has('reform_vote')) lp('collapse', 2);
  for (const cause of Object.keys(PRESSURE.causes)) {
    const cur = ps.pressures[cause] || { value: 0, since: state.week };
    cur.value = clamp(cur.value + (push[cause] || 0) - PRESSURE.decayPerMonth, 0, 100);
    ps.pressures[cause] = cur;
  }
  // decline: fold a party with no seats and < 1% for two years
  for (const p of Object.values(state.parties)) {
    if (['defunct', 'merged', 'bloc'].includes(p.status)) continue;
    if (p.seats === 0 && (op[p.id] ?? 0) < PRESSURE.defunctPollBelow) {
      if (p.zeroSince == null) p.zeroSince = state.week;
      if (state.week - p.zeroSince >= PRESSURE.defunctAfterWeeks && canMajorChange(state)) { foldParty(state, world, p.id); out.push({ kind: 'fold', party: p.id }); }
    } else p.zeroSince = null;
  }
  // emergence
  if (canMajorChange(state)) {
    for (const [cause, pr] of Object.entries(ps.pressures)) {
      if (pr.value < PRESSURE.formAt) continue;
      const rng = rngFor(state, 'party-emerge', cause);
      if (!rng.chance(PRESSURE.formChancePerMonth)) continue;
      const id = foundParty(state, world, PRESSURE.causes[cause].template, { cause });
      pr.value = 30;
      if (!id) continue;
      out.push({ kind: 'emerge', party: id, cause });
      break;
    }
  }
  return out;
}
const canMajorChange = (state) => state.partySystem.lastMajorWeek == null || state.week - state.partySystem.lastMajorWeek >= PRESSURE.minWeeksBetween;

/** Found a new party from a template (or a custom definition). Returns its id. */
export function foundParty(state, world, templateId, { cause = null, def = null, founderId = null, region = null } = {}) {
  const t = def || EMERGENT_TEMPLATES[templateId] || EMERGENT_TEMPLATES.successor;
  const tpl = def ? null : (EMERGENT_TEMPLATES[templateId] ? templateId : 'successor');
  // a template is a movement, not a brand: while a party born of it is alive, nobody founds it again (batch 9)
  if (tpl && tpl !== 'successor' && Object.values(state.parties).some((p) => p.template === tpl && !['defunct', 'merged'].includes(p.status))) return null;
  let id = (t.id || t.short || templateId).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'NEW';
  // a party of the same initials that has gone takes a number, never a string of X's
  if (state.parties[id]) { const base = id.slice(0, 3); let n = 2; while (state.parties[`${base}${n}`]) n++; id = `${base}${n}`; }
  state.parties[id] = {
    id, name: t.name, short: t.short, nickname: t.short, colour: t.colour, founded: +String(state.date || '1979').slice(0, 4), real: false,
    status: 'no_status', seats: 0, cohesion: 70, leaderSecurity: 80, discontent: 0, sleaze: 0, strength: {}, leaderId: founderId,
    delegates: t.delegates || 500, supermajority: MERGER.defaultThreshold, ideology: { ...t.ideology }, emergent: true, foundedWeek: state.week, zeroSince: null, cause, factions: [], template: tpl,
  };
  // where it is strong: the template's own regional start (a founder's home region for a party with none)
  const start = { ...(t.startShare || {}) };
  if (!Object.keys(start).length && region) start[region] = 0.04;
  for (const prov of Object.keys(REGION_OF_PROV)) { const sh = start[REGION_OF_PROV[prov]] || 0; state.parties[id].strength[prov] = Math.round(sh > 0 ? clamp(12 + sh * 220, 12, 45) : (t.regions || []).includes(REGION_OF_PROV[prov]) ? 18 : 4); }
  state.partySystem.shareTransforms.push({ kind: 'emerge', party: id, week: state.week, startShare: start, ideology: { ...t.ideology } });
  // national opinion: take the new party's weighted start share from ideologically close parties
  const op = state.polls?.opinion;
  if (op) {
    const nat = Object.entries(start).reduce((s, [reg, v]) => s + v * (REGION_WEIGHT[reg] || 0), 0) * 100;
    takeShare(op, id, nat, state.parties);
  }
  state.partySystem.lastMajorWeek = state.week;
  state.partySystem.log.push({ week: state.week, kind: 'emerge', party: id, cause });
  return id;
}
// approximate share of the national vote by region (1979 electors) [est]
const REGION_WEIGHT = { Atlantic: 0.09, Quebec: 0.27, Ontario: 0.36, Prairies: 0.16, BC: 0.115, North: 0.005 };

function takeShare(op, newId, pts, parties) {
  const others = Object.keys(op).filter((k) => k !== newId && k !== 'OTH' && parties[k]);
  const ideo = parties[newId].ideology;
  const w = Object.fromEntries(others.map((k) => [k, Math.max(0.05, 1 - distance(ideo, parties[k].ideology))]));
  const tot = Object.values(w).reduce((s, x) => s + x, 0);
  for (const k of others) op[k] = Math.max(0, op[k] - pts * (w[k] / tot));
  op[newId] = (op[newId] || 0) + pts;
}

/** A party folds: it stops running candidates; its MPs sit as independents; its vote spreads by ideology. */
export function foldParty(state, world, id, into = null) {
  const p = state.parties[id];
  if (!p) return;
  p.status = 'defunct';
  state.partySystem.shareTransforms.push({ kind: 'fold', party: id, into, week: state.week });
  const op = state.polls?.opinion;
  if (op && op[id] != null) {
    const pts = op[id];
    delete op[id];
    if (into && op[into] != null) op[into] += pts;
    else spreadShare(op, pts, p.ideology, state.parties);
  }
  for (const n of Object.values(state.npcs || {})) if (n.party === id) n.party = into || 'OTH';
  for (const g of Object.values(state.generated || {})) if (g.party === id) g.party = into || 'OTH';
  if (state.player?.party === id) state.player.party = into || 'OTH';
  state.partySystem.lastMajorWeek = state.week;
  state.partySystem.log.push({ week: state.week, kind: 'fold', party: id, into });
}
function spreadShare(op, pts, ideo, parties) {
  const ks = Object.keys(op).filter((k) => k !== 'OTH' && parties[k]);
  const w = Object.fromEntries(ks.map((k) => [k, Math.max(0.05, 1 - distance(ideo, parties[k].ideology))]));
  const tot = Object.values(w).reduce((s, x) => s + x, 0) || 1;
  for (const k of ks) op[k] += pts * (w[k] / tot);
}

// ------------------------------------------------------------------------------------------------ mergers
/**
 * Open a merger negotiation. terms: {name, leader_rules, constitution, policy, assets_debts, ridings, sitting_mps}
 * each a quality 0–1 for party a's delegates (1 − q is how party b's see it, unless given as {a, b}).
 */
export function proposeMerger(state, world, { a, b, name, short, terms = {}, endorsedBy = [] }) {
  if (!state.parties[a] || !state.parties[b] || a === b) throw new Error('bad merger parties');
  const id = `M-${state.partySystem.nextMergerId++}`;
  state.partySystem.mergers[id] = {
    id, parties: [a, b], name: name || `${state.parties[a].short}–${state.parties[b].short} Alliance`, short: short || `${a}${b}`.slice(0, 4),
    terms, endorsedBy, status: 'negotiating', openedWeek: state.week, votes: {}, whip: {},
  };
  return id;
}

/** Support for a merger among one party's delegates, before noise (0–1). */
export function mergerSupport(state, world, merger, party, whipUnits = 0) {
  const [a, b] = merger.parties;
  const other = party === a ? b : a;
  const d = distance(state.parties[a].ideology, state.parties[b].ideology);
  let termsScore = 0, wsum = 0;
  for (const [k, def] of Object.entries(MERGER.terms)) {
    const t = merger.terms[k];
    const q = t == null ? 0.5 : typeof t === 'object' ? (t[party === a ? 'a' : 'b'] ?? 0.5) : party === a ? t : 1 - t;
    termsScore += def.weight * q; wsum += def.weight;
  }
  termsScore = termsScore / wsum;            // 0.5 = even
  const seatsRatio = (state.parties[other].seats + 1) / (state.parties[party].seats + 1);
  let s = MERGER.baseSupport - MERGER.distancePenalty * d + 0.5 * (termsScore - 0.5) + 0.04 * Math.log(seatsRatio);
  if (merger.endorsedBy.includes(party)) s += MERGER.leaderEndorse;
  s += Math.min(MERGER.whipCap, MERGER.whipPerUnit * whipUnits);
  return clamp(s, 0.02, 0.98);
}

/**
 * Hold both ratification votes. Each delegate votes yes with the party's support plus a per-delegate shift; the
 * merger passes only if BOTH reach their party's supermajority. Returns the tallies (with a delegate-by-delegate
 * running count every 10% for live tallies).
 */
export function ratifyMerger(state, world, mergerId, { whip = {} } = {}) {
  const m = state.partySystem.mergers[mergerId];
  if (!m || m.status !== 'negotiating') throw new Error('merger not open');
  m.status = 'ratifying';
  const votes = {};
  for (const party of m.parties) {
    const P = state.parties[party];
    const n = Math.max(50, P.delegates || 500);
    const s = mergerSupport(state, world, m, party, whip[party] || 0);
    const rng = rngFor(state, 'merger', mergerId, party);
    const mood = rng.normal(0, 0.04);   // convention-floor mood swing
    let yes = 0, no = 0;
    const running = [];
    for (let i = 0; i < n; i++) {
      const p = clamp(s + mood + rng.normal(0, 0.15), 0, 1);
      if (rng.chance(p)) yes++; else no++;
      if ((i + 1) % Math.ceil(n / 10) === 0 || i === n - 1) running.push({ counted: i + 1, yes, no });
    }
    const threshold = P.supermajority || MERGER.defaultThreshold;
    votes[party] = { yes, no, share: round(yes / n, 4), threshold: round(threshold, 4), passed: yes / n >= threshold, running, support: round(s, 3) };
  }
  m.votes = votes;
  m.status = m.parties.every((p) => votes[p].passed) ? 'passed' : 'failed';
  if (m.status === 'passed') applyMerger(state, world, mergerId);
  else {
    for (const party of m.parties) {
      state.parties[party].discontent += MERGER.failFallout.discontent;
      if (!votes[party].passed) state.partySystem.pressures.collapse = { value: clamp((state.partySystem.pressures.collapse?.value || 0) + MERGER.failFallout.splinterPressure, 0, 100), since: state.week };
    }
    state.partySystem.log.push({ week: state.week, kind: 'merger_failed', merger: mergerId });
  }
  return { status: m.status, votes };
}

/** Apply a passed merger: a new party; members join unless far from it (holdouts sit as a rump/independents). */
export function applyMerger(state, world, mergerId) {
  const m = state.partySystem.mergers[mergerId];
  const [a, b] = m.parties;
  const A = state.parties[a], B = state.parties[b];
  const wa = Math.max(1, A.seats), wb = Math.max(1, B.seats);
  const ideology = Object.fromEntries(Object.keys(A.ideology).map((k) => [k, Math.round((A.ideology[k] * wa + B.ideology[k] * wb) / (wa + wb))]));
  let id = String(m.short || 'MRG').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'MRG';
  while (state.parties[id]) id += 'X';
  state.parties[id] = {
    id, name: m.name, short: m.short, nickname: m.short, colour: A.seats >= B.seats ? A.colour : B.colour, founded: +String(state.date).slice(0, 4), real: false,
    status: 'no_status', seats: 0, cohesion: 55, leaderSecurity: 60, discontent: 10, sleaze: Math.max(A.sleaze, B.sleaze), strength: {},
    leaderId: A.seats >= B.seats ? A.leaderId : B.leaderId, delegates: (A.delegates || 0) + (B.delegates || 0), supermajority: MERGER.defaultThreshold,
    ideology, emergent: true, foundedWeek: state.week, mergedFrom: [a, b], zeroSince: null, factions: [],
  };
  for (const prov of Object.keys(A.strength)) state.parties[id].strength[prov] = Math.max(A.strength[prov] || 0, B.strength[prov] || 0);
  A.status = 'merged'; B.status = 'merged'; A.mergedInto = id; B.mergedInto = id;
  const holdouts = [];
  const move = (rec, rid) => {
    if (rec.party !== a && rec.party !== b) return;
    const d = distance(rec.ideology || state.parties[rec.party].ideology, ideology);
    if (d > MERGER.holdoutDistance && !rec.real) { holdouts.push(rid); rec.party = 'OTH'; } else rec.party = id;
  };
  for (const [nid, rec] of Object.entries(world.npcs || {})) {
    if (rec.party !== a && rec.party !== b) continue;
    const s = (state.npcs[nid] ||= {});
    const tmp = { party: s.party ?? rec.party, ideology: rec.ideology, real: false };
    move(tmp, nid);
    s.party = tmp.party;
  }
  for (const [gid, g] of Object.entries(state.generated || {})) move(g, gid);
  if (state.player && (state.player.party === a || state.player.party === b)) { state.player.partyBefore = state.player.party; state.player.party = id; }
  state.partySystem.shareTransforms.push({ kind: 'merge', from: [a, b], into: id, retention: MERGER.shareRetention, week: state.week });
  const op = state.polls?.opinion;
  if (op) {
    const tot = (op[a] || 0) + (op[b] || 0);
    delete op[a]; delete op[b];
    op[id] = tot * MERGER.shareRetention;
    spreadShare(op, tot * (1 - MERGER.shareRetention), ideology, state.parties);
    delete op[id + '_tmp'];
  }
  if (state.government?.party === a || state.government?.party === b) state.government.party = id;
  state.partySystem.lastMajorWeek = state.week;
  state.partySystem.log.push({ week: state.week, kind: 'merge', from: [a, b], into: id, holdouts: holdouts.length });
  recountSeats(state, world);
  return id;
}

/**
 * Apply the party-system share transforms to a riding's 1979 base shares (used by seats.js).
 * @param {Record<string, number>} base   shares summing to 1
 * @param {string} region
 */
export function transformShares(state, base, region) {
  let s = { ...base };
  for (const t of state.partySystem?.shareTransforms || []) {
    if (t.kind === 'emerge') {
      const pts = t.startShare?.[region] || 0;
      if (pts > 0) {
        const ks = Object.keys(s).filter((k) => k !== 'OTH' && state.parties[k] && s[k] > 0);
        const w = Object.fromEntries(ks.map((k) => [k, Math.max(0.05, 1 - distance(t.ideology, state.parties[k].ideology))]));
        const tot = Object.values(w).reduce((x, y) => x + y, 0) || 1;
        for (const k of ks) s[k] = Math.max(0, s[k] - pts * (w[k] / tot));
      }
      s[t.party] = (s[t.party] || 0) + pts;
    } else if (t.kind === 'merge') {
      const tot = t.from.reduce((x, k) => x + (s[k] || 0), 0);
      for (const k of t.from) delete s[k];
      s[t.into] = tot * t.retention;
      s.OTH = (s.OTH || 0) + tot * (1 - t.retention) * 0.3;
      const rest = Object.keys(s).filter((k) => k !== t.into && k !== 'OTH');
      for (const k of rest) s[k] += (tot * (1 - t.retention) * 0.7) / Math.max(1, rest.length);
    } else if (t.kind === 'fold') {
      const pts = s[t.party] || 0;
      delete s[t.party];
      if (t.into && s[t.into] != null) s[t.into] += pts;
      else s.OTH = (s.OTH || 0) + pts;
    }
  }
  return normalize(s);
}
