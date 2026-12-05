// The weekly world tick (DESIGN §9.3, §11.6, §12.3; ARCH §3 world.js): true opinion drifts by named drivers that
// decay (honeymoon, economy, time for a change, sleaze, events, noise with mean reversion); pollsters field their
// polls; the monthly published poll carries a footnote of its inputs; party discontent; the party-system tick.
import { GALLUP } from './rules/balance.js';
import { rngFor } from './rng.js';
import { isFirstWeekOfMonth, weekStart, isSitting } from './time.js';
import { fieldPolls, aggregate, pollsterName, POLL_DISCLAIMER } from './polls.js';
import { partyIds, tickPartySystem } from './parties.js';
import { tickEconomy } from './econ.js';
import { normalize, round, clamp } from './util.js';

const PARTY_WORDS = { PC: 'Tories', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes', OTH: 'Others' };

/**
 * Add a named driver to true opinion. `amount` is a level in national points; it decays over `decayWeeks`
 * (linearly to zero) unless `permanent`.
 */
export function addDriver(state, { party, amount, label, decayWeeks = 8, permanent = false, source = 'event' }) {
  if (!party || !amount || !state.polls?.opinion || state.polls.opinion[party] == null) return null;
  const d = { id: `drv_${state.week}_${state.polls.drivers.length}`, party, amount, level: 0, label: String(label || 'events').slice(0, 60), since: state.week, decayWeeks, permanent, source, applied: 0, sinceLast: 0, rampWeeks: 1 };
  state.polls.drivers.push(d);
  return d;
}

/** Walk the drivers one week: each driver's level is its ramped amount decayed by age. Returns the change by party. */
function stepDrivers(state) {
  const delta = {};
  for (const d of state.polls.drivers) {
    const age = state.week - d.since;
    const lvl = d.permanent ? d.amount : age >= d.decayWeeks ? 0 : d.amount * (1 - age / d.decayWeeks);
    const ch = lvl - d.level;
    d.level = lvl;
    d.applied += ch;
    d.sinceLast += ch;
    delta[d.party] = (delta[d.party] || 0) + ch;
  }
  state.polls.drivers = state.polls.drivers.filter((d) => d.permanent || state.week - d.since <= d.decayWeeks || Math.abs(d.sinceLast) > 0.01);
  return delta;
}

/** Weekly opinion drift (Resolve step 1). */
export function driftOpinion(state, world, { halfVariance = false } = {}) {
  const op = state.polls.opinion;
  const govt = state.government?.party || 'PC';
  const rng = rngFor(state, 'gallup');
  const econ = state.economy?.weekly;
  // standing drivers, added as weekly increments (named so the footnote can list them)
  if (state.week === 1 && !state.polls.drivers.some((d) => d.source === 'honeymoon')) {
    addDriver(state, { party: govt, amount: GALLUP.honeymoon.PC, label: 'honeymoon', decayWeeks: Math.round(GALLUP.honeymoon.PC / GALLUP.honeymoon.decayPerWeek), source: 'honeymoon' });
  }
  if (econ && econ.cpi > 8) addDriver(state, { party: govt, amount: -GALLUP.economyDrag * (econ.cpi - 8), label: 'prices', decayWeeks: 26, source: 'economy' });
  const yearsIn = Math.floor((state.week - (state.government?.sinceWeek ?? 1)) / 52);
  if (yearsIn >= 2 && state.week % 52 === (state.government?.sinceWeek ?? 1) % 52) addDriver(state, { party: govt, amount: -GALLUP.timeForChange, label: 'time for a change', permanent: true, source: 'time' });
  for (const k of partyIds(state)) {
    const sl = state.parties[k].sleaze || 0;
    if (sl > 0 && state.week % 4 === 0) addDriver(state, { party: k, amount: GALLUP.sleazePerPoint * sl / 4, label: 'sleaze', decayWeeks: 12, source: 'sleaze' });
  }
  const dd = stepDrivers(state);
  // noise with mean reversion toward the drivers' track
  const walk = (state.polls.walk ||= {});
  for (const k of Object.keys(op)) {
    const w = walk[k] || 0;
    const step = rng.normal(0, GALLUP.noise * (halfVariance ? 0.5 : 1)) - GALLUP.meanRevert * w;
    walk[k] = w + step;
    op[k] = Math.max(0.2, op[k] + (dd[k] || 0) + step);
  }
  const n = normalize(op, 100);
  for (const k of Object.keys(op)) op[k] = round(n[k], 3);
  return dd;
}

/**
 * The monthly published poll (first week of each month, §9.3): the latest national release from the senior national
 * pollster if one fielded this month, else the average; with a footnote naming its inputs since the last one.
 */
export function publishPoll(state, world) {
  if (!isFirstWeekOfMonth(state.week)) return null;
  const agg = aggregate(state, world);
  const recent = state.polls.releases.filter((r) => r.coverage === 'national' && state.week - r.week < 5).sort((a, b) => b.week - a.week);
  const lead = recent.find((r) => r.pollster === 'cipo') || recent[0] || null;
  const national = lead ? { ...lead.values } : Object.fromEntries(Object.entries(agg.avg).map(([k, v]) => [k, Math.round(v)]));
  const footnote = [];
  const byLabel = {};
  for (const d of state.polls.drivers) {
    if (Math.abs(d.sinceLast) < 0.05) continue;
    const key = `${d.party}|${d.label}`;
    byLabel[key] = (byLabel[key] || 0) + d.sinceLast;
  }
  for (const [key, v] of Object.entries(byLabel).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5)) {
    const [party, label] = key.split('|');
    footnote.push(`${PARTY_WORDS[party] || party} ${v > 0 ? '+' : '−'}${Math.abs(round(v, 1))}: ${label}`);
  }
  if (!footnote.length) footnote.push('No major movers this month; sampling noise only.');
  footnote.push(POLL_DISCLAIMER);
  for (const d of state.polls.drivers) d.sinceLast = 0;
  const poll = { week: state.week, published: weekStart(state.week), pollster: lead ? pollsterName(state, world, lead.pollster) : 'Polling average', pollsterId: lead?.pollster || null, national, average: agg.avg, band: agg.band, n: lead?.n || null, footnote };
  state.polls.published.push(poll);
  state.polls.lastPublishedWeek = state.week;
  return poll;
}

/**
 * Discontent per party (§11.6): gap to the leader in the polls, leader approval, by-election losses in 52 weeks,
 * lost/won the last election, lost government, shocks (decay 2 a week), honeymoon (20, decays 1 a week).
 */
export function discontent(state, world) {
  const op = state.polls.opinion;
  const top = Math.max(...Object.values(op));
  const govt = state.government?.party || 'PC';
  const out = {};
  for (const k of partyIds(state, { includeOther: false })) {
    const P = state.parties[k];
    const gap = top - (op[k] || 0);
    const approval = P.leaderApproval ?? clamp(35 + (op[k] || 0) - (k === govt ? 5 : 0), 0, 100);
    const bel = (state.log || []).filter((l) => l.type === 'byelection' && state.week - l.week < 52 && l.loser === k).length;
    P.shocks = Math.max(0, (P.shocks || 0) - 2);
    const honeymoon = k === govt ? Math.max(0, 20 - state.week) : 0;
    const won = k === govt ? 1 : 0;
    const lostLast = k === 'LIB' && state.week < 40 ? 1 : 0;
    const lostGov = k === 'LIB' && state.week < 40 ? 1 : 0;
    const D = 2 * Math.max(0, gap) + 0.6 * Math.max(0, 45 - approval) + 8 * bel + 15 * lostLast + 10 * lostGov + P.shocks - 10 * won - honeymoon;
    P.discontent = round(clamp(D, 0, 100), 1);
    out[k] = P.discontent;
  }
  return out;
}

/** The world tick (Resolve step 1). Returns {econ, drivers, releases, poll, partySystem}. */
export function tickWorld(state, world, { halfVariance = false } = {}) {
  const econ = tickEconomy(state, world);
  const drivers = driftOpinion(state, world, { halfVariance });
  const releases = fieldPolls(state, world, { halfVariance });
  const poll = publishPoll(state, world);
  const disc = discontent(state, world);
  const partySystem = isFirstWeekOfMonth(state.week) ? tickPartySystem(state, world) : [];
  state.house.sitting = isSitting(world, state.week);
  return { econ, drivers, releases, poll, discontent: disc, partySystem };
}
