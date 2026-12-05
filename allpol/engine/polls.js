// Polls from a roster of pollsters, and the polling average (FORUM-UX §7; DESIGN §9.3 footnote).
// "True" opinion lives in state.polls.opinion (national %, drifted weekly by world.js). Each pollster fields on its
// own schedule: true opinion (national or its regions) + its house effect + sampling noise + its own error, rounded
// as published. The average weights polls by recency, sample size and rating. Internal party polls are private to
// that party (the player sees their own party's in caucus).
import { POLLSTERS, COVERAGE_REGIONS, AGGREGATE, POLL_DISCLAIMER } from './rules/polls.js';
import { rngFor } from './rng.js';
import { partyIds } from './parties.js';
import { normalize, round, clamp } from './util.js';
import { weekStart } from './time.js';

export { POLL_DISCLAIMER };

/** The roster active in a given year (data/pollsters.json overrides the default table). */
export function roster(world, year = 1979) {
  const list = Array.isArray(world?.pollstersData) && world.pollstersData.length ? world.pollstersData : POLLSTERS;
  return list.filter((p) => p.founded == null || p.founded <= year);
}

export function initPolls(state, world) {
  const nat = world.vote1979 || { PC: 0.359, LIB: 0.401, NDP: 0.179, SC: 0.046, OTH: 0.015 };
  const opinion = {};
  for (const id of partyIds(state)) opinion[id] = round((nat[id] || 0) * 100, 2);
  state.polls = {
    opinion, drivers: [], releases: [], internal: [], history: [], latest: null, published: [], doorstep: [],
    ratings: Object.fromEntries(roster(world, 2100).map((p) => [p.id, p.rating])),
    footnoteBase: { ...opinion }, lastPublishedWeek: null,
  };
  state.polls.latest = aggregate(state, world);
}

/** Regional true opinion: the region's 1979 vote scaled by the national movement since 1979. */
export function regionalOpinion(state, world, region) {
  const base = world.regionVote1979?.[region];
  const nat79 = world.vote1979 || {};
  const op = state.polls.opinion;
  if (!base) return { ...op };
  const out = {};
  for (const k of Object.keys(op)) {
    const b = base[k] != null ? base[k] * 100 : op[k];
    const n = (nat79[k] || 0) * 100;
    out[k] = n > 0.5 ? b * (op[k] / n) : op[k];
  }
  return normalize(out, 100);
}

function sampleOf(state, world, p) {
  const regs = COVERAGE_REGIONS[p.coverage];
  if (!regs) return { ...state.polls.opinion };
  const acc = {};
  let w = 0;
  for (const r of regs) {
    const ro = regionalOpinion(state, world, r);
    const rw = world.regionWeight?.[r] || 1;
    for (const k of Object.keys(ro)) acc[k] = (acc[k] || 0) + ro[k] * rw;
    w += rw;
  }
  for (const k of Object.keys(acc)) acc[k] /= w;
  return acc;
}

/** Field this week's polls. Returns the new releases (public and internal). */
export function fieldPolls(state, world, { halfVariance = false } = {}) {
  const year = +state.date.slice(0, 4);
  const out = [];
  for (const p of roster(world, year)) {
    if ((state.week + (p.offset || 0)) % (p.everyWeeks || 4) !== 0) continue;
    const rng = rngFor(state, 'poll', p.id);
    const truth = sampleOf(state, world, p);
    const n = rng.int(p.sample[0], p.sample[1]);
    const res = {};
    for (const [k, v] of Object.entries(truth)) {
      const q = clamp(v / 100, 0.001, 0.999);
      const se = Math.sqrt((q * (1 - q) * AGGREGATE.designEffect) / n) * 100;
      const sd = Math.hypot(se, p.error || 0) * (halfVariance ? 0.7 : 1);
      res[k] = Math.max(0, v + (p.houseEffect?.[k] || 0) + rng.normal(0, sd));
    }
    const norm = normalize(res, 100);
    const rounded = Object.fromEntries(Object.entries(norm).map(([k, v]) => [k, Math.round(v)]));
    const rel = {
      id: `P-${state.week}-${p.id}`, pollster: p.id, week: state.week, published: weekStart(state.week), n, coverage: p.coverage,
      method: p.method, values: rounded, internalFor: p.internalFor || null, client: p.clients?.[0] || null,
    };
    if (p.internalFor) state.polls.internal.push(rel); else state.polls.releases.push(rel);
    out.push(rel);
  }
  // keep the last 60 public and 30 internal releases
  if (state.polls.releases.length > 60) state.polls.releases.splice(0, state.polls.releases.length - 60);
  if (state.polls.internal.length > 30) state.polls.internal.splice(0, state.polls.internal.length - 30);
  state.polls.latest = aggregate(state, world);
  state.polls.history.push({ week: state.week, ...state.polls.latest.avg });
  if (state.polls.history.length > 520) state.polls.history.shift();
  return out;
}

/**
 * The polling average over national public polls in the window: weights 0.5^(age/halfLife) × sqrt(n/1000) × rating/100.
 * Falls back to true opinion (rounded) before any poll exists. The band is a weighted spread plus sampling error.
 */
export function aggregate(state, world, week = state.week) {
  const rel = (state.polls?.releases || []).filter((r) => r.coverage === 'national' && week - r.week < AGGREGATE.windowWeeks && r.week <= week);
  const parties = Object.keys(state.polls?.opinion || {});
  if (!rel.length) {
    const avg = Object.fromEntries(parties.map((k) => [k, round(state.polls.opinion[k], 1)]));
    return { week, avg, band: Object.fromEntries(parties.map((k) => [k, [round(avg[k] - 3, 1), round(avg[k] + 3, 1)]])), polls: [], nPolls: 0, estimated: true };
  }
  let W = 0;
  const acc = {}, acc2 = {};
  let nEff = 0;
  for (const r of rel) {
    const w = Math.pow(0.5, (week - r.week) / AGGREGATE.halfLifeWeeks) * Math.sqrt(r.n / AGGREGATE.sampleRef) * ((state.polls.ratings?.[r.pollster] ?? 60) / 100);
    W += w; nEff += r.n * w;
    for (const k of parties) { const v = r.values[k] ?? 0; acc[k] = (acc[k] || 0) + w * v; acc2[k] = (acc2[k] || 0) + w * v * v; }
  }
  nEff = nEff / W;
  const avg = {}, band = {};
  for (const k of parties) {
    const m = acc[k] / W;
    const varSpread = Math.max(0, acc2[k] / W - m * m);
    const q = clamp(m / 100, 0.001, 0.999);
    const se = Math.sqrt((q * (1 - q) * AGGREGATE.designEffect) / Math.max(300, nEff * Math.min(rel.length, 4))) * 100;
    const half = AGGREGATE.bandZ * Math.sqrt(varSpread + se * se);
    avg[k] = round(m, 1);
    band[k] = [round(Math.max(0, m - half), 1), round(m + half, 1)];
  }
  return { week, avg, band, nPolls: rel.length, polls: rel.slice(-6).reverse().map((r) => ({ id: r.id, pollster: r.pollster, week: r.week, n: r.n, values: r.values })), estimated: false };
}

/** After an election: update each pollster's rating by how close its last national poll was. */
export function rateAfterElection(state, world, resultPct) {
  const out = {};
  const errs = {};
  for (const r of [...state.polls.releases, ...state.polls.internal].filter((x) => x.coverage === 'national')) errs[r.pollster] = r;
  const vals = Object.values(errs).map((r) => meanAbs(r.values, resultPct));
  const mean = vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : 0;
  for (const [id, r] of Object.entries(errs)) {
    const e = meanAbs(r.values, resultPct);
    const cur = state.polls.ratings[id] ?? 60;
    state.polls.ratings[id] = clamp(Math.round(cur + AGGREGATE.ratingStep * (mean - e)), 20, 95);
    out[id] = { error: round(e, 2), rating: state.polls.ratings[id] };
  }
  return out;
}
const meanAbs = (a, b) => { const ks = Object.keys(b); return ks.reduce((s, k) => s + Math.abs((a[k] || 0) - (b[k] || 0)), 0) / ks.length; };

/** Display name for a pollster (real names by default per the owner; fictional when settings.realPollsters is false). */
export function pollsterName(state, world, id) {
  const p = roster(world, 2100).find((x) => x.id === id);
  if (!p) return id;
  return state.settings?.realPollsters === false ? p.fictionalName : p.name;
}
