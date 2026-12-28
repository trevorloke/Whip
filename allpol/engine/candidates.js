// Candidates are people (owner feedback 7 Dec). Every party's candidate in every riding is a named person who
// persists: nominated before a contest, on the ballot under one name, and still there afterwards. A candidate who
// loses may run again; one who wins is the member (the same person, not a fresh stand-in); a member who is beaten
// becomes the party's candidate-in-waiting for the seat. Any of them can be met, interviewed and written about.
//
// To keep the save small the roster holds a compact entry per riding and party,
//   state.cands[ridingId][party] = { n: name, g: 'm'|'f', since: week, runs: [[week, kind, pct, won]], id?: personId }
// and a full person record (state.generated, through npc.generateNpc) is made only when someone is needed as a person:
// the winner of a seat, the candidates of a by-election, the rivals in the player's own riding, anyone the player
// looks up. `kind` in a run is 'g' (general), 'b' (by-election) or 'n' (nomination).
import { rngFrom } from './rng.js';
import { generateNpc, card, dyn } from './npc.js';
import { partyOf, partyIds } from './parties.js';
import { round } from './util.js';

const PN = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit', OTH: 'Independent' };
const pname = (state, k) => PN[k] || state.parties?.[k]?.name || k;
const roster = (state) => (state.cands ||= {});
const bench = (state) => (state.candsPast ||= []);
const langOf = (r) => (r?.language === 'francophone' ? 'fr' : 'en');
const FAMOUS = /^(Pierre Trudeau|Joe Clark|John Turner|Brian Mulroney|Jean Chrétien|Ed Broadbent|René Lévesque|John Diefenbaker|Lester Pearson|Robert Stanfield|Peter Lougheed|Bill Davis|Tommy Douglas|David Lewis|Wayne Gretzky|Bobby Orr|Gordie Howe|Terry Fox|Margaret Atwood|Anne Murray|Paul Anka|Neil Young|John Smith)$/;

function newName(state, world, rid, party, slot) {
  const r = world.ridingById[rid];
  const N = world.names || {};
  const lang = langOf(r);
  const rng = rngFrom(state.seed, 'cand', rid, party, slot);
  const g = rng.chance(0.22) ? 'f' : 'm';
  const firsts = Object.values(N.first?.[lang]?.[g] || N.first?.en?.[g] || {}).flat();
  const lasts = N.last?.[r?.region]?.[lang] || N.last?.[r?.region]?.en || N.last?.Ontario?.en || [];
  const taken = new Set([...Object.values(roster(state)[rid] || {}).map((e) => e.n), ...(world._realNames ||= new Set(Object.values(world.npcs || {}).filter((x) => x.real).map((x) => x.name)))]);
  let name = `${pname(state, party)} candidate`;
  if (firsts.length && lasts.length) for (let i = 0; i < 12; i++) { name = `${rng.pick(firsts)} ${rng.pick(lasts)}`; if (!taken.has(name) && !FAMOUS.test(name)) break; }
  return { n: name, g };
}

/** The sitting member's party in a riding (null when vacant). */
const holderOf = (state, world, rid) => { const mp = state.ridings?.[rid]?.mp || null; return mp ? { id: mp, party: mp === state.player?.id ? state.player.party : partyOf(state, world, mp) } : null; };
const playerRunsHere = (state, rid, party) => { const p = state.player; return !!p && p.party === party && p.ridingId === rid && !p.ridingDeferred && ((p.position || 'mp') === 'candidate' ? p.contest?.kind !== 'lost' && p.contest?.kind !== 'nomination' : false); };

/**
 * The roster entry of a party's standing candidate in a riding, nominated on demand (a past candidate of the party
 * in that riding who has not stepped aside comes back first; otherwise a new person). Never an incumbent or the player:
 * see whoRuns for the name on the ballot.
 */
export function entryOf(state, world, rid, party, { create = true } = {}) {
  const R = (roster(state)[rid] ||= {});
  if (R[party]) return R[party];
  if (!create) return null;
  const B = bench(state);
  const i = B.findIndex((e) => e.rid === rid && e.party === party && !e.out && (!e.id || !['dead', 'retired', 'absent_from_world'].includes(state.npcs?.[e.id]?.status)));
  if (i >= 0) { const [e] = B.splice(i, 1); delete e.rid; delete e.party; e.since = state.week; R[party] = e; return e; }
  // a real person the record shows as this party's candidate here (Hovdebo in Prince Albert) is the candidate
  const real = realCandidate(state, world, rid, party);
  if (real && !Object.values(R).some((e) => e.id === real.id)) { R[party] = { n: real.name, g: real.gender === 'f' ? 'f' : 'm', since: state.week, runs: [], id: real.id }; return R[party]; }
  const slot = (state.candSlots ||= {})[`${rid}|${party}`] = ((state.candSlots || {})[`${rid}|${party}`] || 0) + 1;
  R[party] = { ...newName(state, world, rid, party, slot), since: state.week, runs: [] };
  return R[party];
}

/** The real candidate the data names for a party in a riding (alive, not sitting elsewhere), or null. */
export function realCandidate(state, world, rid, party) {
  const M = (world._realCands ||= (() => { const m = {}; for (const n of Object.values(world.npcs || {})) if (n.status === 'candidate') for (const x of n.roles || []) if (x.office === 'candidate' && x.file) m[`${x.file}|${n.party}`] = n.id; return m; })());
  const id = M[`${world.ridingById[rid]?.name}|${party}`];
  if (!id || ['dead', 'retired', 'absent_from_world'].includes(state.npcs?.[id]?.status)) return null;
  if (Object.values(state.ridings || {}).some((r) => r.mp === id)) return null;
  return world.npcs[id];
}
/** Put a named person on the ballot for a party (a scripted or chosen candidate): whoever held the nomination steps back. */
export function nominate(state, world, rid, party, id) {
  if (!id || id === state.player?.id) return null;
  const R = (roster(state)[rid] ||= {});
  if (R[party]?.id === id) return R[party];
  const n = card(state, world, id);
  if (!n) return null;
  if (R[party]) bench(state).push({ ...R[party], rid, party });
  R[party] = { n: n.name, g: n.gender === 'f' ? 'f' : 'm', since: state.week, runs: [], id };
  return R[party];
}
/** Does a party field a candidate here at all? (A party with no vote in the riding puts up nobody.) */
export function runsHere(state, world, rid, party) {
  const r = world.ridingById[rid];
  const h = holderOf(state, world, rid);
  if (h?.party === party || playerRunsHere(state, rid, party)) return true;
  if (roster(state)[rid]?.[party]?.id) return true;
  const last = state.ridings?.[rid]?.lastShares?.[party];
  return ((last ?? r?.baseShares?.[party]) || 0) >= 0.01;
}
/**
 * Who carries a party's colours in a riding: {id, name, incumbent, player, entry, runs}. The sitting member runs
 * again for their party; the player is their own candidate; otherwise the party's standing candidate (`id` is null
 * until that person has been made a full record: see meetCandidate).
 */
export function whoRuns(state, world, rid, party, { create = true } = {}) {
  // the player first: whoever beat the sitting member at the nomination meeting is the party's name on the ballot
  if (playerRunsHere(state, rid, party)) return { id: state.player.id, name: state.player.name, incumbent: false, player: true, entry: null, runs: [] };
  const h = holderOf(state, world, rid);
  if (h && h.party === party) return { id: h.id, name: h.id === state.player.id ? state.player.name : card(state, world, h.id)?.name || 'The member', incumbent: true, player: h.id === state.player.id, entry: null, runs: [] };
  const e = entryOf(state, world, rid, party, { create });
  if (!e) return null;
  return { id: e.id || null, name: e.id ? card(state, world, e.id)?.name || e.n : e.n, incumbent: false, player: false, entry: e, runs: e.runs || [] };
}
/** The name on the ballot. */
export const candName = (state, world, rid, party) => whoRuns(state, world, rid, party)?.name || `${pname(state, party)} candidate`;

/** Nominate every party's candidate in a riding (names only). Returns {party: whoRuns}. */
export function ensureSlate(state, world, rid, parties = null) {
  const out = {};
  for (const k of parties || partyIds(state, { includeOther: false })) out[k] = whoRuns(state, world, rid, k);
  return out;
}

function roleLabel(state, world, rid, party, e, { past = false } = {}) {
  const r = world.ridingById[rid];
  return `${past ? 'Former ' : ''}${party} candidate, ${r?.name || rid}`.slice(0, 60);
}
/**
 * Make the party's standing candidate in a riding a full person (so they can be met, called, interviewed and written
 * about) and return their id. Incumbents and the player are returned as they are.
 */
export function meetCandidate(state, world, rid, party) {
  const w = whoRuns(state, world, rid, party);
  if (!w) return null;
  if (w.id) return w.id;
  const e = w.entry, r = world.ridingById[rid];
  const id = generateNpc(state, world, { role: 'candidate', kind: 'candidate', region: r?.region, lang: langOf(r), gender: e.g || null, party, tier: 'C', traits: null, extra: { name: e.n, ridingId: rid, prov: r?.prov, roleLabel: roleLabel(state, world, rid, party, e), candidate: { rid, party } } });
  e.id = id;
  return id;
}

/**
 * The winner takes the seat: the party's candidate becomes the member (the same person). Returns the member's id.
 * A beaten member who wins the seat back is simply active again.
 */
export function seatWinner(state, world, rid, party, { tier = 'C' } = {}) {
  const w = whoRuns(state, world, rid, party);
  if (w.incumbent || w.player) return w.id;
  const id = meetCandidate(state, world, rid, party);
  const g = state.generated?.[id];
  if (g) { g.kind = 'mp'; g.role = 'mp'; g.standIn = true; g.ridingId = rid; delete g.roleLabel; g.elected = state.date; g.runs = w.entry?.runs || g.runs || []; }
  const d = dyn(state, id);
  d.status = 'active'; d.tier = d.tier === 'S' || d.tier === 'A' ? d.tier : tier;
  if (roster(state)[rid]) delete roster(state)[rid][party];
  state.ridings[rid].mp = id;
  return id;
}
/** A member beaten at the polls stays in public life as the party's candidate-in-waiting for the seat. */
export function unseat(state, world, rid, mpId, party, { pct = null, kind = 'g' } = {}) {
  if (!mpId || mpId === state.player?.id || !party) return;
  const R = (roster(state)[rid] ||= {});
  const n = card(state, world, mpId);
  if (!n) return;
  if (R[party] && R[party].id !== mpId) bench(state).push({ ...R[party], rid, party, out: true });
  const e = { n: n.name, g: n.gender || 'm', since: state.week, runs: pct == null ? [] : [[state.week, kind, round(pct, 1), 0]], id: mpId, was: 'mp' };
  // about half of beaten members stay on to fight the seat again; the rest leave it to someone new
  if (rngFrom(state.seed, 'unseat', rid, mpId, state.week).chance(0.55)) R[party] = e;
  else { delete R[party]; bench(state).push({ ...e, rid, party, out: true }); }
}
/** The slate as it stood on polling day, for the ballot: {party: {name, id, incumbent, player, ran}}. */
export function slateSnapshot(state, world, rid, parties) {
  const out = {};
  for (const k of parties) { const w = whoRuns(state, world, rid, k); if (w) out[k] = { name: w.name, id: w.id || null, incumbent: !!w.incumbent, player: !!w.player, ran: (w.runs || []).length }; }
  return out;
}
/**
 * Make a person of someone who stood in a riding, by name: the standing candidate, or one who has since stepped
 * aside (the bench). Returns their id, or null if nobody of that name stood there for that party.
 */
export function meetByName(state, world, rid, party, name) {
  const h = holderOf(state, world, rid);
  if (h && card(state, world, h.id)?.name === name) return h.id;
  const cur = roster(state)[rid]?.[party];
  let e = cur && (cur.n === name || (cur.id && card(state, world, cur.id)?.name === name)) ? cur : null;
  if (!e) e = bench(state).find((x) => x.rid === rid && x.party === party && x.n === name) || null;
  if (!e) return null;
  if (e.id) return e.id;
  const r = world.ridingById[rid];
  e.id = generateNpc(state, world, { role: 'candidate', kind: 'candidate', region: r?.region, lang: langOf(r), gender: e.g || null, party, tier: 'C', extra: { name: e.n, ridingId: rid, prov: r?.prov, roleLabel: roleLabel(state, world, rid, party, e, { past: e !== cur }), candidate: { rid, party }, lastRun: e.runs?.length ? { week: e.runs[e.runs.length - 1][0], kind: e.runs[e.runs.length - 1][1], pct: e.runs[e.runs.length - 1][2], won: !!e.runs[e.runs.length - 1][3] } : undefined } });
  return e.id;
}

/**
 * After a contest: every candidate's run is on their record; some of the beaten step aside (the party will nominate
 * someone new next time), the rest stay on as the candidate-in-waiting and may run again.
 */
export function recordContest(state, world, rid, shares, winner, kind = 'g') {
  const R = roster(state)[rid] || {};
  for (const [party, e] of Object.entries(R)) {
    const pct = round((shares?.[party] || 0) * 100, 1);
    if (!(pct > 0)) continue;
    (e.runs ||= []).push([state.week, kind, pct, party === winner ? 1 : 0]);
    if (e.runs.length > 6) e.runs.splice(0, e.runs.length - 6);
    if (e.id && state.generated?.[e.id]) state.generated[e.id].lastRun = { week: state.week, kind, pct, won: party === winner };
    if (party === winner) continue;
    const losses = e.runs.filter((x) => !x[3]).length;
    const quits = rngFrom(state.seed, 'cand-quit', rid, party, state.week).chance(losses >= 2 ? 0.65 : e.was === 'mp' ? 0.45 : 0.35);
    if (quits) {
      delete R[party];
      if (e.id) { bench(state).push({ ...e, rid, party, out: true }); const g = state.generated?.[e.id]; if (g && g.kind === 'candidate') g.roleLabel = roleLabel(state, world, rid, party, e, { past: true }); }
    }
  }
  const B = bench(state);
  if (B.length > 120) B.splice(0, B.length - 120);
}

/** The player takes a party's nomination in a riding: the person who held it steps back to the bench (still a person). */
export function yieldTo(state, world, rid, party, { lostNomination = false } = {}) {
  const R = roster(state)[rid];
  const e = R?.[party];
  if (!e) return null;
  if (lostNomination) (e.runs ||= []).push([state.week, 'n', 0, 0]);
  delete R[party];
  bench(state).push({ ...e, rid, party });
  return e;
}

const RUN_WORD = { g: 'general election', b: 'by-election', n: 'nomination' };
/** A candidate's record in words: "ran here in the 1980 general election (31.2%, lost)". */
export function runsText(runs = [], yearOf = () => null) {
  return runs.map(([wk, k, pct, won]) => `${yearOf(wk) || `week ${wk}`}: ${RUN_WORD[k] || 'election'}${k === 'n' ? (won ? ', won' : ', lost') : ` (${pct}%, ${won ? 'won' : 'lost'})`}`);
}

/**
 * The candidates the UI can show and act on: the player's riding, ridings with a by-election called, and (in a
 * general campaign) nothing more unless `rids` is given. Each row: {rid, riding, prov, party, name, id, incumbent,
 * player, runs}.
 */
export function candidatesView(state, world, { rids = null, create = true } = {}) {
  const p = state.player;
  const list = new Set(rids || []);
  if (!rids) {
    if (p.ridingId && !p.ridingDeferred) list.add(p.ridingId);
    for (const [rid, b] of Object.entries(state.house?.byElections || {})) if (b.status === 'called') list.add(rid);
  }
  const out = [];
  for (const rid of list) {
    const r = world.ridingById[rid];
    if (!r) continue;
    for (const k of partyIds(state, { includeOther: false })) {
      if (!runsHere(state, world, rid, k)) continue;
      const w = whoRuns(state, world, rid, k, { create });
      if (!w) continue;
      out.push({ rid, riding: r.name, prov: r.prov, party: k, name: w.name, id: w.id, incumbent: w.incumbent, player: w.player, runs: w.runs || [] });
    }
  }
  return out;
}
/** Everyone who has been made a person as a candidate and is still about (for the people directory and interviews). */
export function knownCandidates(state, world) {
  return Object.values(state.generated || {}).filter((g) => g.candidate && g.status !== 'dead' && !['dead', 'retired', 'absent_from_world'].includes(state.npcs?.[g.id]?.status)).map((g) => ({ id: g.id, name: g.name, party: g.party, rid: g.candidate.rid, riding: world.ridingById[g.candidate.rid]?.name || '', sitting: state.ridings?.[g.candidate.rid]?.mp === g.id }));
}
