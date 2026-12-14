// Keeping the save in check over decades (batch 9). Once a quarter the stores that only ever grow are folded: old
// weeks of the papers' desks, the wraps and the ledgers go (the scrapbook keeps what the player kept); the House keeps
// its recent divisions; the player's finished objective sets, lapsed lobby asks and year-old casework are cleared;
// old leadership races keep their ballots and the last of their news; the week-by-week stats fold into a running
// total; and the people who have left public life keep their name, dates, party, seat and record (every archive that
// names them still reads) while their working parts (voice, traits, hooks, secrets, stats, ideology) fold into a summarized
// history (state.archive.departed; old races in state.archive.races). Compatible with the frozen threads (ui, bounded there) and the election archive
// (kept as elections.js trims it), and with every save from before: a store that is missing is skipped.

import { summarize as summarizeConvention } from './conventions.js';

export const KEEP = Object.freeze({
  weeks: 52, divisions: 150, objectivesWeeks: 104, casesWeeks: 52, asksWeeks: 52, races: 6, racesKept: 12, raceNews: 8,
  log: 2000, liveLog: 600, wire: 60, canon: 300, leads: 104, published: 104, fired: 260, history: 200, statWeeks: 260,
  goneWeeks: 208, hopefulWeeks: 416,
});
// what a person who has left public life no longer needs (name, dates, party, seat and record stay)
const WORKING = ['voice', 'hook', 'secrets', 'hiddenRole', 'archetype', 'stats', 'ideology', 'storyline', 'traits', 'tier'];
const LEFT = ['retired', 'absent_from_world', 'defeated'];
const DEFAULTS = { real: false, standIn: false, rising: false, lang: 'en' };

/** A dynamic record that no longer acts: its relationship goes unless the player is remembered in it (npc.dyn restores
 *  a fresh one if the person is ever needed again), and the default fields go. */
function foldDyn(d) {
  const r = d.rel;
  if (r && !(r.memory || []).length && !r.owedToPlayer && !r.owedByPlayer && r.lastContact == null && !r.impression) delete d.rel;
  else if (r) { r.memory = (r.memory || []).slice(-3); r.perceptions = []; r.scenes = []; }
  if (Array.isArray(d.posts) && !d.posts.length) delete d.posts;
  if (!d.storyStep) delete d.storyStep;
  if (d.lastActionWeek == null) delete d.lastActionWeek;
  delete d.attendance;
  d.folded = true;
}

/** Delete the week-keyed entries of an object older than `keep` weeks (keys are week numbers). */
function byWeek(obj, week, keep, spare = null) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
  let n = 0;
  for (const k of Object.keys(obj)) {
    const w = +k;
    if (!Number.isFinite(w) || week - w < keep || spare?.has(w)) continue;
    delete obj[k]; n++;
  }
  return n;
}
const weekKeyed = (o) => o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length > 0 && Object.keys(o).every((k) => /^\d+$/.test(k));
const trimFront = (arr, n) => (Array.isArray(arr) && arr.length > n ? arr.splice(0, arr.length - n).length : 0);

/** Who is still in the story whatever their status says: a seat, a party's leadership, an open race, a candidacy. */
function inPlay(state) {
  const keep = new Set();
  for (const r of Object.values(state.ridings || {})) if (r?.mp) keep.add(r.mp);
  for (const p of Object.values(state.parties || {})) if (p?.leaderId) keep.add(p.leaderId);
  for (const r of state.races || []) if (r.status === 'open') for (const c of r.candidates || []) keep.add(c.id);
  for (const R of Object.values(state.cands || {})) for (const e of Object.values(R || {})) if (e?.id && !e.out) keep.add(e.id);
  if (state.government?.pm) keep.add(state.government.pm);
  if (state.player?.id) keep.add(state.player.id);
  return keep;
}

/** Fold the long tail of the save. Cheap enough to run every quarter; returns what it folded (null when not due). */
export function compactState(state, world, { force = false } = {}) {
  if (!force && (state.week % 13 !== 0 || state.week < 52)) return null;
  const wk = state.week, out = {};
  // the papers: week-keyed desks keep a year (the feed keeps its eight weeks, in turn.js); the scrapbook is spared
  const P = state.press || {};
  const spare = new Set((P.scrapbook || []).map((x) => x.week));
  out.press = 0;
  for (const [k, v] of Object.entries(P)) if (k !== 'feed' && weekKeyed(v)) out.press += byWeek(v, wk, KEEP.weeks, spare);
  trimFront(P.recentLeads, KEEP.leads);
  // the weekly records
  out.ledger = byWeek(state.ledger, wk, KEEP.weeks);
  out.wraps = byWeek(state.wraps, wk, KEEP.weeks, spare);
  // the House keeps its recent divisions
  out.divisions = trimFront(state.house?.divisions, KEEP.divisions);
  // the player's desk
  const p = state.player || {};
  if (Array.isArray(p.objectives)) { const n = p.objectives.length; p.objectives = p.objectives.filter((o) => o.status === 'open' || (o.toWeek ?? wk) >= wk - KEEP.objectivesWeeks); out.objectives = n - p.objectives.length; }
  if (Array.isArray(p.caseQueue)) {
    // a constituent who has waited a year has given up, or gone to someone else: the file lapses
    const n = p.caseQueue.length;
    p.caseQueue = p.caseQueue.filter((c) => c.week == null || wk - c.week < KEEP.casesWeeks);
    if (n > p.caseQueue.length) { (state.stats ||= {}).casesLapsed = (state.stats.casesLapsed || 0) + n - p.caseQueue.length; out.cases = n - p.caseQueue.length; }
  }
  trimFront(p.debriefs, 26);
  const lob = p.office?.lobby;
  if (Array.isArray(lob?.asks)) { const n = lob.asks.length; lob.asks = lob.asks.filter((a) => a.status === 'open' || wk - (a.week ?? wk) < KEEP.asksWeeks); out.asks = n - lob.asks.length; }
  // the record of the week, the wire, the canon, the polls and the events
  trimFront(state.log, KEEP.log);
  trimFront(state.live?.log, KEEP.liveLog);
  trimFront(state.canon, KEEP.canon);
  trimFront(state.continuityWire, KEEP.wire);
  trimFront(state.polls?.published, KEEP.published);
  trimFront(state.events?.fired, KEEP.fired);
  trimFront(state.history?.fired, KEEP.history);
  trimFront(state.history?.skipped, KEEP.history);
  // a party's latest convention keeps its working papers for a year, then a summary like the ones before it
  for (const c of state.conventions?.list || []) if (c.status === 'held' && !c.trimmed && wk - (c.week ?? wk) > KEEP.weeks) { summarizeConvention(c); out.conventions = (out.conventions || 0) + 1; }
  // the week-by-week stats fold into a running total (the scorecard's average reads both)
  const S = state.stats;
  if (Array.isArray(S?.weeks) && S.weeks.length > KEEP.statWeeks) {
    const gone = S.weeks.splice(0, S.weeks.length - KEEP.statWeeks);
    const F = (S.folded ||= { weeks: 0, net: 0, hours: 0 });
    for (const x of gone) { F.weeks++; F.net += x.net || 0; F.hours += x.hours || 0; }
    F.net = Math.round(F.net * 100) / 100;
  }
  // old leadership races keep the field, the final ballot and the last of their news
  const decided = (state.races || []).filter((r) => r.status !== 'open');
  for (const r of decided.slice(0, Math.max(0, decided.length - KEEP.races))) {
    if (r.folded) continue;
    trimFront(r.events, KEEP.raceNews);
    if (r.debates?.length > 2) r.debates = r.debates.slice(-2);
    if (r.ballots?.length > 1) r.ballots = r.ballots.slice(-1);
    r.folded = true;
  }
  // beyond the last dozen (and each party's latest), a race is a line in the history: who won, and when
  const lastOf = new Set(Object.values(Object.fromEntries(decided.map((r) => [r.party, r.id]))));
  const drop = new Set(decided.slice(0, Math.max(0, decided.length - KEEP.racesKept)).filter((r) => !lastOf.has(r.id)).map((r) => r.id));
  if (drop.size) {
    const R = ((state.archive ||= {}).races ||= []);
    for (const r of state.races.filter((x) => drop.has(x.id))) R.push({ id: r.id, party: r.party, week: r.conventionWeek ?? r.openedWeek, winner: r.winner || null, field: (r.candidates || []).length });
    state.races = state.races.filter((x) => !drop.has(x.id));
    out.races = drop.size;
  }
  // people who have left public life: dead, or gone ten years (retired, out of the world, beaten and not running again)
  const keep = inPlay(state);
  // a beaten leadership hopeful with no seat, eight years on and in no race since, has gone back to private life
  for (const [id, g] of Object.entries(state.generated || {})) {
    const d = state.npcs?.[id];
    if (!g || g.folded || keep.has(id) || !d || d.status !== 'active' || d.lostRace == null || wk - d.lostRace < KEEP.hopefulWeeks || g.role !== 'leadership_candidate') continue;
    d.status = 'retired'; d.office = { kind: 'private', since: wk };
  }
  const H = ((state.archive ||= {}).departed ||= { count: 0, byKind: {}, byDecade: {} });
  out.people = 0;
  for (const [id, g] of Object.entries(state.generated || {})) {
    if (!g || g.folded || keep.has(id)) continue;
    const d = state.npcs?.[id];
    const dead = g.status === 'dead' || d?.status === 'dead';
    if (!dead) {
      if (!d || !LEFT.includes(d.status)) { if (d?.goneSince != null) delete d.goneSince; continue; }
      d.goneSince ??= d.office?.since ?? wk;
      if (wk - d.goneSince < KEEP.goneWeeks) continue;
    }
    for (const k of WORKING) delete g[k];
    for (const [k, v] of Object.entries(DEFAULTS)) if (g[k] === v) delete g[k];
    g.folded = dead ? 'dead' : d.status;
    if (d) foldDyn(d);
    H.count++;
    H.byKind[g.folded] = (H.byKind[g.folded] || 0) + 1;
    const dec = `${Math.floor((+g.born || 1900) / 10) * 10}s`;
    H.byDecade[dec] = (H.byDecade[dec] || 0) + 1;
    out.people++;
  }
  // the data's own cast who have left the stage keep only their status and office
  for (const [id, d] of Object.entries(state.npcs || {})) {
    if (!d || d.folded || state.generated?.[id] || keep.has(id)) continue;
    if (d.status === 'dead') { foldDyn(d); continue; }
    if (!LEFT.includes(d.status)) { if (d.goneSince != null) delete d.goneSince; continue; }
    d.goneSince ??= d.office?.since ?? wk;
    if (wk - d.goneSince >= KEEP.goneWeeks) foldDyn(d);
  }
  H.lastWeek = wk;
  return out;
}

/** The scorecard's average net across every week played, folded and recent. */
export function netAverage(stats) {
  const F = stats?.folded || { weeks: 0, net: 0 };
  const W = stats?.weeks || [];
  return (W.reduce((s, x) => s + (x.net || 0), F.net)) / Math.max(1, W.length + F.weeks);
}
