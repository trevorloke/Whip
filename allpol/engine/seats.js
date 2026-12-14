// The seat model (DESIGN §9.3; ARCH §3 seats.js, D15) on all 282 ridings: the real 1979 riding shares as the base,
// uniform-plus-proportional swing by region (or province), incumbency, the player's Local and Rumour, noise, first past
// the post. By-elections run the same model on one riding with the national mood × 1.5 against the government.
import { slateSnapshot, recordContest, seatWinner, unseat, nominate } from './candidates.js';
import { rngFor, rngFrom } from './rng.js';
import { transformShares, partyOf, partyIds, recountSeats, regionOfProv } from './parties.js';
import { regionalOpinion } from './polls.js';
import { generateNpc, dyn } from './npc.js';
import { normalize, round, clamp, argmax } from './util.js';

export const SEAT_MODEL = Object.freeze({ rel: 0.5, abs: 0.5, incumbencyPts: 2, playerLocalDiv: 8, playerLocalCap: 6, rumourPts: -0.5, noiseSd: 2.2, byElectionSwingMult: 1.5, majority: 142, byElectionHelpPerHour: 0.08, byElectionHelpCap: 2 });

/** A riding's base shares (fractions) after the party-system transforms. */
export function baseShares(state, world, ridingId) {
  const r = world.ridingById[ridingId];
  return state ? transformShares(state, r.baseShares, r.region) : { ...r.baseShares };
}

/** Swing of one unit: target and base are fractions per party. Returns {rel, abs} per party. */
export function swingOf(target, base) {
  const out = {};
  for (const k of new Set([...Object.keys(target), ...Object.keys(base)])) {
    const t = target[k] || 0, b = base[k] || 0;
    out[k] = { rel: b > 0.005 ? t / b - 1 : 0, abs: t - b };
  }
  return out;
}

/**
 * Project one riding. `swing` maps party → {rel, abs} for the riding's unit. Options: noise (bool), rng, extra
 * points by party (events, campaign), playerLocal, incumbentParty.
 * @returns {{shares: Record<string, number>, winner: string, margin: number}}
 */
export function projectRiding(state, world, ridingId, swing, { noise = true, rng = null, extraPts = {}, base = null } = {}) {
  const r = world.ridingById[ridingId];
  const b = base || baseShares(state, world, ridingId);
  const s = {};
  for (const k of Object.keys({ ...b, ...swing })) {
    const sw = swing[k] || { rel: 0, abs: 0 };
    s[k] = (b[k] || 0) * (1 + SEAT_MODEL.rel * sw.rel) + SEAT_MODEL.abs * sw.abs;
  }
  const pts = { ...extraPts };
  if (state) {
    const mp = state.ridings[ridingId]?.mp;
    const mpParty = mp ? partyOf(state, world, mp) : null;
    if (mp && mp === state.player?.id) {
      pts[mpParty] = (pts[mpParty] || 0) + clamp((state.player.meters.local - 50) / SEAT_MODEL.playerLocalDiv, -SEAT_MODEL.playerLocalCap, SEAT_MODEL.playerLocalCap) + SEAT_MODEL.rumourPts * state.player.menaces.rumour;
    } else if (mp && mpParty && mpParty !== r.winner1979) {
      pts[mpParty] = (pts[mpParty] || 0) + SEAT_MODEL.incumbencyPts;           // a new incumbent (by-election, crossing)
    } else if (!mp && r.personalVote) {
      pts[r.personalVote.party] = (pts[r.personalVote.party] || 0) - r.personalVote.pts; // the personal vote leaves with the member
    }
  }
  // the player standing as an independent (membership.js): a personal vote, most of it taken from the party left behind
  const iv = state?.membership?.indepVote;
  if (iv && iv.ridingId === ridingId && state.player?.party === 'OTH') {
    pts.OTH = (pts.OTH || 0) + iv.pts;
    if (iv.from && s[iv.from] != null) pts[iv.from] = (pts[iv.from] || 0) - Math.min(iv.pts * iv.take, (s[iv.from] || 0) * 100 * 0.7);
  }
  for (const [k, v] of Object.entries(pts)) s[k] = (s[k] || 0) + v / 100;
  if (noise && rng) for (const k of Object.keys(s)) if (s[k] > 0.005) s[k] += rng.normal(0, SEAT_MODEL.noiseSd) / 100;
  for (const k of Object.keys(s)) s[k] = Math.max(0, s[k]);
  const shares = normalize(s);
  const sorted = Object.entries(shares).sort((a, b2) => b2[1] - a[1]);
  return { shares, winner: sorted[0][0], margin: round((sorted[0][1] - (sorted[1]?.[1] || 0)) * 100, 2) };
}

/**
 * Project all ridings. `targets` maps unit → party → fraction (unit = region or province per `unit`).
 * `baseUnits` maps unit → 1979 fractions (defaults: the world's regional or provincial 1979 vote).
 */
export function projectAll(state, world, targets, { unit = 'region', noise = true, seedKey = 'project', baseUnits = null, extraPts = null } = {}) {
  const bu = baseUnits || (unit === 'prov' ? world.provVote1979 : world.regionVote1979);
  const seats = {};
  const byRiding = {};
  const swings = {};
  for (const [u, t] of Object.entries(targets)) swings[u] = swingOf(t, state ? transformShares(state, bu[u] || {}, unit === 'prov' ? regionOfProv(u) : u) : bu[u] || {});
  for (const r of world.ridings) {
    const u = unit === 'prov' ? r.prov : r.region;
    const rng = noise ? (state ? rngFor(state, seedKey, r.id) : rngFrom(1, seedKey, r.id)) : null;
    const res = projectRiding(state, world, r.id, swings[u] || {}, { noise, rng, extraPts: extraPts?.[r.id] || {} });
    byRiding[r.id] = res;
    seats[res.winner] = (seats[res.winner] || 0) + 1;
  }
  return { seats, byRiding };
}

/** The 1980 replay harness (§9.3 calibration): real 1980 provincial swings on the 1979 base. */
export function replay1980(world, { noise = false, seed = 1, unit = 'prov' } = {}) {
  const targets = unit === 'prov' ? world.provVote1980 : world.regionVote1980;
  const bu = unit === 'prov' ? world.provVote1979 : world.regionVote1979;
  const seats = {};
  const byRiding = {};
  for (const r of world.ridings) {
    const u = unit === 'prov' ? r.prov : r.region;
    const sw = swingOf(targets[u] || {}, bu[u] || {});
    const rng = noise ? rngFrom(seed, 'replay1980', r.id) : null;
    const res = projectRiding(null, world, r.id, sw, { noise, rng });
    byRiding[r.id] = res;
    seats[res.winner] = (seats[res.winner] || 0) + 1;
  }
  const hits = world.ridings.filter((r) => r.winner1980 && byRiding[r.id].winner === r.winner1980).length;
  return { seats, byRiding, hits };
}

/** The current regional targets from true opinion (fractions), for elections and the Pulse projection. */
export function regionalTargets(state, world) {
  const out = {};
  for (const reg of Object.keys(world.regionVote1979 || {})) out[reg] = normalize(regionalOpinion(state, world, reg));
  return out;
}

/** A projection of the House now (no noise), for the Pulse. */
export function projectNow(state, world) {
  return projectAll(state, world, regionalTargets(state, world), { noise: false }).seats;
}

// ------------------------------------------------------------------------------------------------ by-elections
/**
 * Hold a by-election in one riding: the national movement since 1979 × 1.5 against the government, applied in the
 * riding's region; the personal vote of a departed member is removed; player help adds a few points to their party.
 * Sets the new MP (a generated stand-in candidate when the winner is not the player) and recounts seats.
 */
export function byElection(state, world, ridingId, { playerHours = 0, candidates = {}, extraPts = {} } = {}) {
  const r = world.ridingById[ridingId];
  const govt = state.government?.party || 'PC';
  const nat79 = world.vote1979 || {};
  const op = state.polls.opinion;
  const reg = regionalOpinion(state, world, r.region);
  const base = transformShares(state, world.regionVote1979[r.region] || {}, r.region);
  const target = {};
  for (const k of Object.keys(reg)) {
    const natMove = (op[k] || 0) / 100 - (nat79[k] || 0);
    const mult = k === govt && natMove < 0 ? SEAT_MODEL.byElectionSwingMult : natMove < 0 ? 1 : k !== govt ? SEAT_MODEL.byElectionSwingMult : 1;
    target[k] = Math.max(0, (base[k] || 0) + natMove * mult);
  }
  const help = Math.min(SEAT_MODEL.byElectionHelpCap, playerHours * SEAT_MODEL.byElectionHelpPerHour);
  const extra = { ...extraPts };
  extra[state.player.party] = (extra[state.player.party] || 0) + help;
  const prevParty = state.house.byElections?.[ridingId]?.formerMp ? partyOf(state, world, state.house.byElections[ridingId].formerMp) : null;
  const res = projectRiding(state, world, ridingId, swingOf(normalize(target), base), { noise: true, rng: rngFor(state, 'byelection', ridingId), extraPts: extra });
  // every candidate is a named person: the ballot is fixed before the count, the winner is that person, and the
  // beaten stay on the roster (or step aside) with the run on their record
  for (const [k, id] of Object.entries(candidates || {})) nominate(state, world, ridingId, k, id);
  const cands = slateSnapshot(state, world, ridingId, Object.keys(res.shares));
  recordContest(state, world, ridingId, res.shares, res.winner, 'b');
  let mp = candidates[res.winner] || null;
  if (!mp) mp = seatWinner(state, world, ridingId, res.winner, { tier: 'B' });
  state.ridings[ridingId].mp = mp;
  if (mp !== state.player.id) dyn(state, mp).status = 'active';
  recountSeats(state, world);
  state.log.push({ week: state.week, type: 'byelection', ref: ridingId, winner: res.winner, mp });
  return { ...res, mp, help: round(help, 2), prevParty, cands };
}

/**
 * How a by-election in a riding would go if it were held now, without the noise of the night: the same model as
 * byElection (national movement since 1979, 1.5 times against the government; the departed member's personal vote
 * gone), read only. Returns {shares, winner, margin}.
 */
export function byElectionOdds(state, world, ridingId, { extraPts = {}, vacant = true } = {}) {
  const r = world.ridingById[ridingId];
  const govt = state.government?.party || 'PC';
  const nat79 = world.vote1979 || {};
  const op = state.polls.opinion;
  const reg = regionalOpinion(state, world, r.region);
  const base = transformShares(state, world.regionVote1979[r.region] || {}, r.region);
  const target = {};
  for (const k of Object.keys(reg)) {
    const natMove = (op[k] || 0) / 100 - (nat79[k] || 0);
    const mult = k === govt && natMove < 0 ? SEAT_MODEL.byElectionSwingMult : natMove < 0 ? 1 : k !== govt ? SEAT_MODEL.byElectionSwingMult : 1;
    target[k] = Math.max(0, (base[k] || 0) + natMove * mult);
  }
  // a seat still held today is vacant at its by-election: the member's personal vote leaves with the member
  const held = state.ridings[ridingId]?.mp;
  const st = vacant && held ? { ...state, ridings: { ...state.ridings, [ridingId]: { ...state.ridings[ridingId], mp: null } } } : state;
  return projectRiding(st, world, ridingId, swingOf(normalize(target), base), { noise: false, extraPts });
}

/**
 * What a candidate's work leaves for the day: points on their own party's share in their riding, up to 2.5. Each kind
 * of preparation counts up to four good weeks; work for another riding (a by-election) does not count here.
 */
export function prepPts(state) {
  const p = state.player, c = p.candPrep;
  if (!c || c.ridingId !== p.ridingId) return 0;
  return Math.round(Math.min(2.5, Object.entries(c).filter(([k]) => k !== 'ridingId').reduce((s, [, v]) => s + Math.min(4, v || 0) * 0.12, 0)) * 100) / 100;
}
// ------------------------------------------------------------------------------------------------ general election
/**
 * An instant general election (the M0 continuation; M1b plays the campaign). Winners keep a sitting member of
 * the same party, else a generated stand-in; the player's riding is decided by the model with their Local.
 * Returns {seats, playerWon, government}.
 */
export function generalElection(state, world, { seedKey = 'general', targets = null, extraPts = null } = {}) {
  const t = targets || regionalTargets(state, world);
  const p = state.player;
  // a candidate's own campaign (Local) counts in their riding as a member's does
  const xp = { ...(extraPts || {}) };
  // a candidate is on the ballot only with a riding chosen and the nomination in hand
  const runs = p.position === 'candidate' && !!p.ridingId && !p.ridingDeferred && p.contest?.kind !== 'lost';
  if (runs) xp[p.ridingId] = { ...(xp[p.ridingId] || {}), [p.party]: (xp[p.ridingId]?.[p.party] || 0) + clamp((p.meters.local - 50) / SEAT_MODEL.playerLocalDiv, -SEAT_MODEL.playerLocalCap, SEAT_MODEL.playerLocalCap) + prepPts(state) };
  if (runs) p.candPrep = null;   // the machine was spent on the day; a candidate who stays on builds it again
  const prev = Object.fromEntries(world.ridings.map((r) => { const m = state.ridings[r.id].mp; return [r.id, { mp: m, party: m ? partyOf(state, world, m) : null, retired: !!(m && state.npcs?.[m]?.retiring) }]; }));
  // members who chose at the dissolution not to run again (npc.retireAtDissolution) leave open seats: no incumbent,
  // their personal vote gone, and their party's new candidate on the ballot
  for (const r of world.ridings) { const m = state.ridings[r.id].mp; if (m && m !== p.id && state.npcs?.[m]?.retiring) { state.ridings[r.id].mp = null; const d = state.npcs[m]; delete d.retiring; d.status = 'retired'; d.office = { kind: 'retired', since: state.week }; } }
  const { seats, byRiding } = projectAll(state, world, t, { noise: true, seedKey, extraPts: xp });
  let playerWon = true;
  // every candidate is a named person (candidates.js): the slate is fixed before the count, the winner of a seat that
  // changes hands is that party's candidate, and a beaten member stays in public life as the candidate-in-waiting
  for (const r of world.ridings) byRiding[r.id].cands = slateSnapshot(state, world, r.id, Object.keys(byRiding[r.id].shares).filter((k) => (byRiding[r.id].shares[k] || 0) >= 0.004));
  const beaten = (rid, id, party) => { if (!id || id === p.id) return; if (state.npcs[id]) state.npcs[id].status = 'defeated'; unseat(state, world, rid, id, party, { pct: (byRiding[rid].shares[party] || 0) * 100 }); };
  for (const r of world.ridings) {
    const res = byRiding[r.id];
    const cur = state.ridings[r.id].mp;
    const curParty = cur ? partyOf(state, world, cur) : null;
    recordContest(state, world, r.id, res.shares, res.winner, 'g');
    if (runs && r.id === p.ridingId) {
      if (res.winner === p.party) { state.ridings[r.id].mp = p.id; beaten(r.id, cur, curParty); p.position = 'mp'; p.electedOn = state.date; continue; }
      playerWon = false; p.candidateLost = true;
    }
    if (cur === p.id) { if (res.winner !== p.party) { playerWon = false; state.ridings[r.id].mp = null; } continue; }
    if (cur && curParty === res.winner) continue;
    seatWinner(state, world, r.id, res.winner, { tier: 'C' });
    beaten(r.id, cur, curParty);
  }
  if (!playerWon && !p.candidateLost) seatWinner(state, world, p.ridingId, byRiding[p.ridingId].winner, { tier: 'B' });
  recountSeats(state, world);
  const largest = argmax(seats);
  const prevGov = state.government?.party;
  const majority = (seats[largest] || 0) >= SEAT_MODEL.majority;
  state.government = { ...state.government, party: largest, minority: !majority, since: state.date, confidenceLost: false, pm: largest === prevGov ? state.government?.pm : null };
  state.log.push({ week: state.week, type: 'general_election', seats, playerWon, government: largest, majority });
  return { seats, playerWon, government: largest, majority, playerShare: byRiding[p.ridingId]?.shares[p.party], playerMargin: byRiding[p.ridingId]?.margin, byRiding, prev };
}

/** Seat totals by party (current House). */
export const seatTotals = (state) => Object.fromEntries(partyIds(state).map((k) => [k, state.parties[k].seats || 0]));
