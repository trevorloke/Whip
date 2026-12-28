// Elections and polling as major events (owner feedback 7 Dec): full results for general and by-elections (seat by
// seat, national and provincial totals, swing, notable wins and losses), a multi-week campaign with national events
// (tours, ads, the platform, the leaders' debate) and many local opportunities for the player, by-elections that are
// called on a schedule and contestable by a seatless player, and a detailed polling brief every turn with advice for
// every party.
import { issueLive, liveIssues } from './issues.js';
import { rngFor, rngFrom } from './rng.js';
import { partyOf, partyIds, partyName } from './parties.js';
import { regionalOpinion } from './polls.js';
import { byElection, projectNow, SEAT_MODEL, prepPts } from './seats.js';
import { normalize, round, clamp, lowerKeep, partyTag, seatsWord } from './util.js';
import { logLive } from './liverecord.js';
import { issueTrust } from './applause.js';
import { candName, candidatesView, meetCandidate } from './candidates.js';
import { setBar } from './effects.js';

// creation.settleLocalPeople, registered by office.js (importing creation.js here would close an import cycle)
let settleLocalPeople = null;
export const useSettler = (f) => { settleLocalPeople = f; };

const REGIONS = ['Atlantic', 'Quebec', 'Ontario', 'Prairies', 'BC', 'North'];
const nameOf = (state, world, id) => (!id ? null : id === state.player?.id ? state.player.name : state.generated?.[id]?.name || world.npcs?.[id]?.name || null);
const majorParties = (state) => partyIds(state, { includeOther: false });

// ------------------------------------------------------------------------------------------------ candidate names
/** The name of a party's candidate in a riding: a named person on the roster who persists (candidates.js). */
export function candidateName(state, world, ridingId, party) {
  return candName(state, world, ridingId, party);
}

/** The ballot in a riding: every party with a candidate, its votes and share, winner first. */
export function ballot(state, world, ridingId, shares, holders = {}, cands = null) {
  const r = world.ridingById[ridingId];
  const turnout = (r?.turnoutPct || 70) / 100;
  const cast = Math.round((r?.electors || 40000) * turnout);
  return Object.entries(shares).filter(([, v]) => v >= 0.004).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
    // the slate as it stood on polling day (`cands`) names every candidate; `holders` covers older callers
    const c = cands?.[k] || null;
    const id = c?.id || holders[k] || null;
    const name = c?.name || (holders[k] ? nameOf(state, world, holders[k]) : null) || candidateName(state, world, ridingId, k);
    return { party: k, name, id, rid: ridingId, ran: c?.ran || 0, votes: Math.round(cast * v), pct: round(v * 100, 1), incumbent: c ? !!c.incumbent : !!holders[k] && holders.incumbent === k };
  });
}

// ------------------------------------------------------------------------------------------------ results
function weightedVote(world, byRiding, filter = () => true) {
  const acc = {}; let tot = 0;
  for (const r of world.ridings) {
    if (!filter(r) || !byRiding[r.id]) continue;
    const w = (r.electors || 40000) * (r.turnoutPct || 70) / 100;
    for (const [k, v] of Object.entries(byRiding[r.id].shares)) acc[k] = (acc[k] || 0) + v * w;
    tot += w;
  }
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, round((v / (tot || 1)) * 100, 1)]));
}

/**
 * The full general-election report from generalElection's {byRiding, prev}: national and provincial seats and vote,
 * swing, gains and losses, notable results, the player's riding ballot and a debrief for every party. Compact enough
 * to keep in the save (the last few elections).
 */
export function generalReport(state, world, res, { prevSeats = {}, prevVote = null, oldGov = null } = {}) {
  const { byRiding, prev } = res;
  const vote = weightedVote(world, byRiding);
  const pv = prevVote || state.lastVote || Object.fromEntries(Object.entries(world.vote1979 || {}).map(([k, v]) => [k, round(v * 100, 1)]));
  const swing = Object.fromEntries(Object.keys(vote).map((k) => [k, round((vote[k] || 0) - (pv[k] || 0), 1)]));
  const provs = {};
  for (const r of world.ridings) {
    const P = (provs[r.prov] ||= { seats: {}, region: r.region });
    P.seats[byRiding[r.id].winner] = (P.seats[byRiding[r.id].winner] || 0) + 1;
  }
  for (const [pv2, P] of Object.entries(provs)) { P.vote = weightedVote(world, byRiding, (r) => r.prov === pv2); P.leader = Object.entries(P.seats).sort((a, b) => b[1] - a[1])[0][0]; }
  const changes = [];
  const ridings = {};
  for (const r of world.ridings) {
    const b = byRiding[r.id], was = prev[r.id]?.party || r.winner1979;
    ridings[r.id] = [b.winner, was, round(b.margin, 1)];
    if (was && was !== b.winner) changes.push({ id: r.id, name: r.name, prov: r.prov, from: was, to: b.winner, margin: round(b.margin, 1), loser: prev[r.id]?.retired ? null : nameOf(state, world, prev[r.id]?.mp) });
  }
  const gains = {};
  for (const c of changes) { gains[c.to] = (gains[c.to] || 0) + 1; gains[c.from] = (gains[c.from] || 0) - 1; }
  // notable: leaders' seats, ministers and big names beaten, the closest races, the landslides
  const notable = [];
  const leaders = Object.fromEntries(majorParties(state).map((k) => [state.parties[k]?.leaderId, k]));
  for (const r of world.ridings) {
    const m = prev[r.id]?.mp; const b = byRiding[r.id];
    if (!m || prev[r.id].retired) continue;
    const isLeader = leaders[m]; const card = world.npcs?.[m];
    const big = isLeader || card?.real && /minister|leader|house leader|whip/i.test(`${card?.role || ''} ${card?.kind || ''}`);
    if (!big) continue;
    const held = b.winner === prev[r.id].party;
    notable.push({ id: r.id, name: r.name, who: nameOf(state, world, m), party: prev[r.id].party, held, margin: round(b.margin, 1), text: `${nameOf(state, world, m)} ${held ? 'holds' : 'loses'} ${r.name}${held ? ` by ${round(b.margin, 1)} points` : ` to the ${partyName(state, b.winner, 'plural')}`}${isLeader ? ' (party leader)' : ''}.` });
  }
  notable.sort((a, b) => (a.held - b.held) || a.margin - b.margin);
  const close = world.ridings.map((r) => ({ id: r.id, name: r.name, prov: r.prov, winner: byRiding[r.id].winner, margin: round(byRiding[r.id].margin, 1) })).sort((a, b) => a.margin - b.margin).slice(0, 8);
  const p = state.player;
  const pr = p.ridingId && byRiding[p.ridingId];
  const holders = {};
  if (pr) { if (prev[p.ridingId]?.mp && prev[p.ridingId].party) { holders[prev[p.ridingId].party] = prev[p.ridingId].mp; holders.incumbent = prev[p.ridingId].party; } if (['mp', 'candidate'].includes(p.position || 'mp')) holders[p.party] = p.id; }
  const mine = pr ? { id: p.ridingId, name: world.ridingById[p.ridingId].name, winner: pr.winner, margin: round(pr.margin, 1), ballot: ballot(state, world, p.ridingId, pr.shares, holders, pr.cands), was: prev[p.ridingId]?.party || null } : null;
  const debrief = partyDebriefs(state, world, { seats: res.seats, prevSeats, vote, swing, provs, gov: res.government, majority: res.majority, oldGov });
  const rep = {
    kind: 'general', week: state.week, date: state.date, parliament: (state.parliament || 31) + 1, seats: res.seats, prevSeats, vote, prevVote: pv, swing, government: res.government, majority: res.majority, oldGov,
    turnout: round(world.ridings.reduce((t, r) => t + (r.turnoutPct || 70), 0) / world.ridings.length, 1), provs, changes: changes.sort((a, b) => a.margin - b.margin), gains, notable: notable.slice(0, 12), close, mine, debrief, ridings,
    // every riding's ballot, compactly: [[party, candidate, per cent, votes], ...] (kept for the latest general only);
    // the votes are counted once, here, so 'Your riding' and 'Riding by riding' show the same numbers
    ballots: Object.fromEntries(world.ridings.map((r) => { const cast = castIn(r); return [r.id, Object.entries(byRiding[r.id].shares).filter(([, v]) => v >= 0.004).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, byRiding[r.id].cands?.[k]?.name || candidateName(state, world, r.id, k), round(v * 100, 1), Math.round(cast * v)])]; })),
    headline: `${partyName(state, res.government, 'plural')} ${res.majority ? 'win a majority' : 'form a minority'}: ${Object.entries(res.seats).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${partyTag(k)} ${n}`).join(', ')}`,
  };
  if (mine) mine.marginVotes = marginVotes(mine.ballot);
  state.lastVote = vote;
  (state.elections ||= []).push(rep);
  archiveReports(state);
  return rep;
}

/** Votes cast in a riding (the electors at its turnout): one count for every ballot the game shows. */
const castIn = (r) => Math.round((r?.electors || 40000) * ((r?.turnoutPct || 70) / 100));
/** The winner's margin in votes, from a ballot (objects or compact rows [party, name, pct, votes]). */
export function marginVotes(b) {
  const v = (x) => (Array.isArray(x) ? x[3] : x?.votes) || 0;
  return b && b.length > 1 ? v(b[0]) - v(b[1]) : b?.length ? v(b[0]) : 0;
}
/**
 * The archive (owner: results must last). Every election ever held keeps a compact summary for good: the seats, the
 * vote, the headline, the provinces and the player's riding (a by-election its ballot). Only the latest few keep the
 * full detail (debriefs, notable results, the closest races); the latest general keeps every riding's ballot and
 * the latest two the seat-by-seat map.
 */
export const DETAIL_KEEP = 8;
export function archiveReports(state) {
  const L = state.elections || [];
  const gens = L.map((e, i) => (e.kind === 'general' ? i : -1)).filter((i) => i >= 0);
  const lastGen = gens[gens.length - 1] ?? -1;
  L.forEach((e, i) => {
    if (e.kind === 'general' && i !== lastGen) delete e.ballots;
    if (e.kind === 'general' && !gens.slice(-2).includes(i)) delete e.ridings;
    if (e.summary || i >= L.length - DETAIL_KEEP || i === lastGen) return;
    e.summary = true;
    delete e.debrief; delete e.close;
    if (e.kind === 'general') { e.notable = (e.notable || []).slice(0, 5); e.changed = (e.changes || []).length; e.changes = (e.changes || []).slice(0, 10); }
  });
}
/** A riding's shares at the last general election (per cent), or null before the first one. */
export function lastGeneralShares(state, rid) {
  const e = (state.elections || []).filter((x) => x.kind === 'general' && x.ballots).slice(-1)[0];
  const rows = e?.ballots?.[rid];
  return rows ? Object.fromEntries(rows.map(([k, , pct]) => [k, pct / 100])) : null;
}

/** One paragraph of feedback and one of advice per party, from its seats, vote, swing and regions. */
function partyDebriefs(state, world, { seats, prevSeats, vote, swing, provs, gov, majority, oldGov }) {
  const out = {};
  for (const k of majorParties(state)) {
    const n = seats[k] || 0, d = n - (prevSeats[k] || 0), sw = swing[k] || 0;
    const strong = Object.entries(provs).filter(([, P]) => P.leader === k).map(([pv]) => pv);
    const weak = Object.entries(provs).filter(([, P]) => (P.vote[k] || 0) < (vote[k] || 0) * 0.6 && (P.seats[k] || 0) === 0).map(([pv]) => pv);
    const verdict = k === gov ? (majority ? 'A majority: four years to govern without asking anyone.' : 'Government, but a minority: every confidence vote is a negotiation.') : k === oldGov ? 'Power lost. The post-mortem starts tonight and the leader\'s future with it.' : d > 0 ? 'A good night that grows the caucus.' : d < 0 ? 'A bad night: seats lost and questions to answer.' : 'Standing still.';
    const fb = `${partyName(state, k, 'plural')}: ${seatsWord(n)} (${d >= 0 ? '+' : ''}${d}), ${vote[k] ?? 0}% of the vote (${sw >= 0 ? '+' : ''}${sw}). ${verdict}${strong.length ? ` First in ${strong.join(', ')}.` : ''}`;
    const adv = [];
    if (weak.length) adv.push(`Rebuild in ${weak.slice(0, 3).join(', ')}, where the party took no seats and ran well below its national vote.`);
    const near = Object.entries(provs).filter(([, P]) => P.leader !== k && (P.vote[k] || 0) >= (P.vote[P.leader] || 0) - 6).map(([pv]) => pv);
    if (near.length) adv.push(`Target ${near.slice(0, 3).join(', ')}: within six points of first.`);
    if (k === gov && !majority) adv.push('Keep the confidence of at least one other party; time the next election for a polling lead.');
    if (k !== gov && sw < 0) adv.push('Leadership and message both need review before the next campaign.');
    if (!adv.length) adv.push('Hold the gains: nominate early, keep the riding associations funded.');
    out[k] = { feedback: fb, advice: adv.join(' ') };
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ by-elections
/**
 * By-elections within the legal window (the Parliament of Canada Act and the Canada Elections Act): the writ goes out
 * between eleven and 180 days after a seat falls vacant, on a day the government chooses, and the campaign runs at
 * least 36 days. Governments like to call several at once, so the vacancies waiting are called together, with one
 * polling day five to eight weeks on. A general election fills every vacancy (none is called during a campaign).
 */
export const BY_WINDOW = Object.freeze({ minWeeks: 2, maxWeeks: 25, batchAfter: 2, campaignWeeks: [5, 8] });
export function tickByElections(state, world) {
  const out = [];
  const bes = state.house?.byElections || {};
  if (state.flags.campaign) return out;
  const anchored = new Set((world.anchors || []).map((a) => a.ridingId).filter(Boolean));
  const vacant = Object.entries(bes).filter(([rid, be]) => be.status === 'vacant' && !(anchored.has(rid) && state.week < 40)).sort((a, b) => (a[1].vacantWeek ?? 0) - (b[1].vacantWeek ?? 0) || (a[0] < b[0] ? -1 : 1));
  const age = (be) => state.week - (be.vacantWeek ?? state.week);
  // the government's own day for each seat (decided once), never later than the 180 days the law allows
  for (const [rid, be] of vacant) if (be.callAfter == null) be.callAfter = BY_WINDOW.minWeeks + rngFrom(state.seed, 'be-call', rid, be.vacantWeek ?? 0).int(0, 16);
  if (vacant.some(([, be]) => age(be) >= Math.min(be.callAfter, BY_WINDOW.maxWeeks))) {
    const batch = vacant.filter(([, be]) => age(be) >= BY_WINDOW.batchAfter);
    const left = rngFrom(state.seed, 'be-polling', state.week).int(...BY_WINDOW.campaignWeeks);
    for (const [, be] of batch) Object.assign(be, { status: 'called', calledWeek: state.week, pollingWeek: state.week + left, auto: true });
    const names = batch.map(([rid]) => world.ridingById[rid].name);
    out.push({ text: batch.length === 1 ? `A by-election is called in ${names[0]}: polling day in ${left} weeks.` : `By-elections are called in ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}: one polling day for all ${batch.length}, in ${left} weeks.` });
  }
  for (const [rid, be] of Object.entries(bes)) {
    if (be.status === 'called' && be.auto && state.week >= be.pollingWeek) {
      const rep = holdByElection(state, world, rid);
      out.push({ text: rep.headline, report: rep });
    }
  }
  return out;
}

/**
 * A seatless player (candidate, organiser, staffer, deferred or not) runs in a called by-election for their own party.
 * Moving from a riding already chosen drops the candidacy there: the call returns {ok: false, confirm} with the
 * warning until `confirm` is passed. The new riding becomes home: its people are settled and standing starts afresh.
 */
export function contestByElection(state, world, ridingId, { confirm = false } = {}) {
  const be = state.house.byElections?.[ridingId];
  const p = state.player, R = world.ridingById[ridingId];
  if (!be || be.status !== 'called') return { ok: false, why: 'no by-election called there' };
  if (['mp', 'senator'].includes(p.position || 'mp')) return { ok: false, why: 'you already hold a seat' };
  if ((p.position || 'mp') === 'media') return { ok: false, why: 'the paper would need your resignation first' };
  if (!p.party || p.party === 'OTH') return { ok: false, why: 'a by-election candidate needs a party behind them' };
  const old = !p.ridingDeferred && p.ridingId && p.ridingId !== ridingId ? world.ridingById[p.ridingId] : null;
  if (old && !confirm) return { ok: false, confirm: true, why: `You would leave ${old.name}${p.position === 'candidate' && p.contest ? ' and drop your candidacy there' : ''}: ${R.name} becomes your riding. Confirm to go ahead.` };
  be.playerCandidate = true;
  const from = p.position === 'candidate' ? p.formerPosition || p.contest?.from || null : p.position;
  p.contest = { kind: 'by', ridingId, from, prevRidingId: old ? old.id : p.ridingDeferred ? null : p.formerRidingId || null, prevContest: old && p.contest ? { ...p.contest } : null, deferred: !!p.ridingDeferred };
  if (p.position !== 'candidate') { p.formerPosition = p.position; p.formerPresent = p.present ? { ...p.present } : null; }
  p.position = 'candidate';
  if (p.ridingId !== ridingId || p.ridingDeferred) {
    // a new riding: the place, its people and standing that starts from nothing
    p.ridingId = ridingId; p.ridingDeferred = false; p.chosenRidingWeek = state.week;
    setBar(state, 'local', Math.min(p.meters.local ?? 30, 30), 'A riding that does not know you yet');
    if (p.association) { setBar(state, 'association', Math.min(p.association.health ?? 50, 50), 'An association that has only just met you'); p.association.presidentNpcId = null; }
    if (p.caseQueue) p.caseQueue.length = 0;
    p.people = {};
    try { settleLocalPeople?.(state, world, R); } catch { /* the riding's people come with the first visit */ }
  }
  state.log.push({ week: state.week, type: 'byelection_contest', ref: ridingId });
  return { ok: true };
}
/** What a beaten candidate can do next (the nomination scene's choices). */
export function afterLossOptions(state, world) {
  const p = state.player, c = p.contest;
  if (p.position !== 'candidate' || c?.kind !== 'lost' || !c.election) return [];
  const R = world.ridingById[c.ridingId], prev = c.prevRidingId ? world.ridingById[c.prevRidingId] : null;
  const POS = { staffer: 'party headquarters', organiser: 'organising for the party', lobbyist: 'lobbying', union: 'the union', business: 'the firm', mla: 'the provincial legislature', mayor: 'City Hall', senator: 'the Senate', media: 'the paper' };
  const back = c.from && c.from !== 'candidate' && c.from !== 'mp' && !(['mla', 'senator'].includes(c.from) && p.formerLeft === 'resigned');
  return [
    { id: 'here', label: `Run in ${R?.name || 'this riding'} again at the general election`, preview: 'Stay on as the candidate: the organisation you built is the start of the next campaign.' },
    ...(prev ? [{ id: 'home', label: `Go back to ${prev.name}`, preview: `Your old riding${c.prevContest ? ' and the candidacy you left there, if the party will have you back' : ''}.` }] : []),
    { id: 'another', label: 'Look for another riding', preview: 'Give this one up and choose a new riding from your office when you are ready.' },
    ...(back ? [{ id: 'return', label: `Go back to ${POS[c.from] || 'what you did before'}`, preview: 'Leave candidacy behind for now. The door to a nomination stays open on your Career page.' }] : []),
  ];
}
/** The player's choice after a lost election (by-election or general): see afterLossOptions. */
export function afterLoss(state, world, choice) {
  const p = state.player, c = p.contest;
  if (!afterLossOptions(state, world).some((o) => o.id === choice)) return { ok: false, error: 'Not one of the choices.' };
  const R = world.ridingById[c.ridingId];
  if (choice === 'here') { p.contest = { kind: 'general', ridingId: c.ridingId, nominated: true, stayed: true, againstParty: c.result?.winner || null, from: c.from || null, heldWeek: state.week }; return { ok: true, text: `You stay on in ${R.name}. The next campaign starts at the next door.` }; }
  if (choice === 'home') { p.ridingId = c.prevRidingId; p.ridingDeferred = false; p.contest = c.prevContest ? { ...c.prevContest } : { kind: 'general', ridingId: c.prevRidingId, from: c.from || null }; return { ok: true, text: `Back to ${world.ridingById[c.prevRidingId].name}.` }; }
  if (choice === 'another') { p.ridingDeferred = true; p.contest = null; return { ok: true, text: 'You are looking for another riding. Choose one from your office when you are ready.' }; }
  // back to the old position (an MLA who resigned, or a senator, has nothing to go back to: not offered)
  p.position = c.from; p.contest = null;
  if (p.formerPresent && p.formerLeft !== 'resigned') p.present = { ...p.formerPresent };
  p.formerLeft = null; p.formerPosition = null; p.candidateLost = false;
  state.log.push({ week: state.week, type: 'returned_to', ref: p.position });
  return { ok: true, text: `You go back to ${{ staffer: 'party headquarters', organiser: 'organising for the party', lobbyist: 'your clients', union: 'the union', business: 'the firm', mayor: 'City Hall' }[p.position] || 'your old work'}. The door to a nomination stays open.` };
}

/** The points the player's own candidacy adds in a by-election: standing in the riding, hours, and the campaign fought. */
export function playerByPts(state, be) {
  const p = state.player;
  return clamp((p.meters.local - 50) / SEAT_MODEL.playerLocalDiv, -SEAT_MODEL.playerLocalCap, SEAT_MODEL.playerLocalCap) + (be.ridingId === p.ridingId ? prepPts(state) : 0) + (be.playerHours || 0) * 0.1 + (be.push || 0) + (be.mood === 'courtesy' ? 3 : be.mood === 'fight' ? -2 : 0);
}
/** Hold an auto-called by-election and report it (the player may be a candidate). */
export function holdByElection(state, world, rid) {
  const be = state.house.byElections[rid];
  const p = state.player;
  const extra = {};
  if (be.playerCandidate) extra[p.party] = playerByPts(state, be);
  const formerParty = be.formerMp ? partyOf(state, world, be.formerMp) : null;
  const res = byElection(state, world, rid, { playerHours: be.playerCandidate ? 0 : be.playerHours || 0, candidates: be.playerCandidate ? { [p.party]: p.id } : {}, extraPts: extra });
  be.status = 'held'; be.heldWeek = state.week;
  (be.log ||= []).push({ week: state.week, text: `Polling day. ${nameOf(state, world, res.mp) || 'The winner'} (${partyTag(res.winner)}) takes ${world.ridingById[rid].name} by ${round(res.margin, 1)} points.` });
  let playerWon = null;
  if (be.playerCandidate) {
    playerWon = res.winner === p.party;
    if (playerWon) { p.position = 'mp'; p.electedOn = state.date; p.contest = null; p.formerPosition = null; }
    else { p.candidateLost = false; p.contest = { ...p.contest, kind: 'lost', election: 'by', ridingId: rid, heldWeek: state.week, result: { winner: res.winner, margin: round(res.margin, 1), mp: nameOf(state, world, res.mp) } }; }
    const R = world.ridingById[rid];
    logLive(state, { kind: 'seat', won: playerWon, what: `${playerWon ? 'won' : 'lost'} the ${R.name} by-election${be.leaderSeat ? `, the seat ${nameOf(state, world, be.formerMp) || 'a colleague'} gave up so that the leader could enter the House` : ''}`, how: `${playerWon ? `The margin was ${round(res.margin, 1)} points.` : `${nameOf(state, world, res.mp) || 'The winner'} (${partyTag(res.winner)}) took it by ${round(res.margin, 1)} points.`}${be.leaderSeat ? (playerWon ? ' The party has its leader on the floor of the House at last.' : ' The leader is still outside the House, and the party has lost a seat it held.') : ''}` });
  }
  const holders = { [res.winner]: res.mp };
  if (be.playerCandidate) holders[p.party] = p.id;
  const rep = byReport(state, world, rid, res, { formerParty, holders, playerWon });
  be.result = { winner: res.winner, shares: res.shares, margin: res.margin, mp: res.mp, report: true };
  return rep;
}

/** Feedback and advice after a by-election, for the parties that ran, each from its own night. */
function byDebriefs(state, r, res, swing, formerParty, since = '1979') {
  const ran = majorParties(state).filter((k) => (res.shares[k] || 0) >= 0.004).sort((a, b) => (res.shares[b] || 0) - (res.shares[a] || 0));
  const gov = state.government?.party;
  const out = {};
  ran.forEach((k, i) => {
    const pct = round((res.shares[k] || 0) * 100, 1), sw = swing[k] || 0;
    const behind = round(((res.shares[res.winner] || 0) - (res.shares[k] || 0)) * 100, 1);
    const west = r.region === 'Prairies' || r.region === 'BC' ? 'the West' : r.region;
    let advice;
    if (k === res.winner) advice = formerParty && formerParty !== k ? `A seat taken from the ${partyName(state, formerParty, 'plural')}: put the new member in front of the cameras this week, and take the same message to the neighbouring ridings.` : 'A hold. Bank it quietly; the margin, not the win, is what the other war rooms will study.';
    else if (k === formerParty) advice = `The seat is gone. Find out before the next general election whether ${r.name} left the party or only left this candidate.`;
    else if (i === 1 && behind <= 8) advice = `${behind} points short. The nomination should stay with a candidate who can start again tomorrow; this is now a target seat.`;
    else if (sw >= 2) advice = `Up ${sw} points: not a win, but the organisation built here is worth keeping together for the general election.`;
    else if (sw <= -4) advice = k === gov ? `Down ${Math.abs(sw)} points while in office. ${west[0].toUpperCase()}${west.slice(1)} is sending the government a message, and it will be read in caucus on Wednesday.` : `Down ${Math.abs(sw)} points with a government to run against. The message did not travel to ${r.name}.`;
    else if (pct < 10) advice = `A token showing. Decide whether ${r.prov} is worth a real campaign next time or only a name on the ballot.`;
    else advice = `Little moved for the party in ${r.name}; nothing here changes the plan for ${west}.`;
    out[k] = { feedback: `${partyName(state, k, 'plural')}: ${pct}% (${sw >= 0 ? '+' : ''}${sw} since ${since}).`, advice };
  });
  return out;
}
/** A by-election report (also used by the scripted Prince Albert by-election). */
export function byReport(state, world, rid, res, { formerParty = null, holders = {}, playerWon = null } = {}) {
  const r = world.ridingById[rid];
  // the swing is measured from the riding's last general election; before the first one, from 1979
  const last = lastGeneralShares(state, rid);
  const base = last || r.baseShares || {};
  const since = last ? 'the last election' : '1979';
  const swing = Object.fromEntries(Object.keys(res.shares).map((k) => [k, round(((res.shares[k] || 0) - (base[k] || 0)) * 100, 1)]));
  const gained = formerParty && formerParty !== res.winner;
  const b = ballot(state, world, rid, res.shares, holders, res.cands || null);
  const mv = marginVotes(b);
  const rep = {
    kind: 'by', week: state.week, date: state.date, parliament: state.parliament || 31, ridingId: rid, name: r.name, prov: r.prov, region: r.region, winner: res.winner, formerParty, margin: round(res.margin, 1), marginVotes: mv, swing, swingSince: since, playerWon,
    ballot: b,
    headline: `${r.name} by-election: ${nameOf(state, world, res.mp) || 'the'} (${partyTag(res.winner)}) ${gained ? `takes the seat from the ${partyName(state, formerParty, 'plural')}` : formerParty ? 'holds the seat' : 'wins'} by ${round(res.margin, 1).toFixed(1)} points (${mv.toLocaleString('en-CA')} votes)`,
    reading: gained ? `A gain for the ${partyName(state, res.winner, 'plural')}: national commentators will read it as a verdict on the ${(state.government?.party ? partyName(state, state.government?.party) : null) || 'present'} government.` : `A hold: no upset, though the swing of ${swing[state.government?.party] ?? 0} points for the government party will be studied in every war room.`,
    debrief: byDebriefs(state, r, res, swing, formerParty, since),
  };
  (state.elections ||= []).push(rep);
  archiveReports(state);
  return rep;
}

// ------------------------------------------------------------------------------------------------ the campaign
/** The national campaign calendar of a general election, by weeks to polling day. */
const CAMPAIGN_BEATS = [
  { left: 9, id: 'launch', text: (L) => `The leaders launch their campaigns: ${L}.` },
  { left: 7, id: 'platform', text: () => 'Platform week: each party releases its costed program.' },
  { left: 5, id: 'tour', text: () => 'The leaders\' tours cross the country: buses, planes and the evening news.' },
  { left: 4, id: 'ads', text: () => 'The national advertising campaigns hit the air.' },
  { left: 3, id: 'debate', text: () => 'The televised leaders\' debate.' },
  { left: 1, id: 'final', text: () => 'The final push: get out the vote.' },
];

/** One week of the national campaign: each party's campaign moves opinion a little; events are recorded. */
export function tickCampaign(state, world) {
  const due = state.electionDue;
  if (!state.flags.campaign || !due) return [];
  const left = due.week - state.week;
  const C = (state.campaign ||= { week0: state.week, events: [], push: {}, quality: {} });
  const out = [];
  const leaders = majorParties(state).map((k) => `${nameOf(state, world, state.parties[k]?.leaderId) || partyName(state, k, 'plural')} (${k})`).join(', ');
  for (const b of CAMPAIGN_BEATS) {
    if (b.left !== left || C.events.some((e) => e.id === b.id && e.week === state.week)) continue;
    const rng = rngFor(state, 'campaign-beat', b.id, state.week);
    const ev = { id: b.id, week: state.week, text: b.text(leaders), effects: {} };
    for (const k of majorParties(state)) {
      const prof = leaderProfile(state, world, state.parties[k]?.leaderId, 40);
      let q = round(rng.normal(0, b.id === 'debate' ? 1.4 : 0.6) + (prof - 45) / 60 + (C.push[k] || 0) * 0.3, 2);
      // a player who leads a party fights the debate to their own plan (the campaign scene)
      if (b.id === 'debate' && state.parties[k]?.leaderId === state.player.id) {
        const A = state.player.attrs || {}, style = C.playerDebate || 'statesman';
        q = round(q + (style === 'attack' ? rng.normal(0.3, 1.2) + ((A.oratory ?? 5) - 5) * 0.2 : style === 'kitchen' ? 0.2 + ((A.retail ?? 5) - 5) * 0.15 : 0.3 + ((A.media ?? 5) - 5) * 0.1), 2);
        ev.playerStyle = style;
      }
      ev.effects[k] = q;
      C.quality[k] = round((C.quality[k] || 0) + q, 2);
      if (state.polls?.opinion?.[k] != null) state.polls.opinion[k] = Math.max(0.5, state.polls.opinion[k] + q * 0.5);
    }
    if (b.id === 'debate') {
      const best = Object.entries(ev.effects).sort((a, c) => c[1] - a[1])[0][0];
      ev.text += ` The consensus: ${nameOf(state, world, state.parties[best]?.leaderId) || partyName(state, best, 'plural')} won it.`;
      const mine = state.player.party;
      if (state.parties[mine]?.leaderId === state.player.id && ev.effects[mine] != null) {
        const order = Object.entries(ev.effects).sort((a, c) => c[1] - a[1]).map(([k]) => k), at = order.indexOf(mine);
        const PLAN = { attack: 'putting the Prime Minister on trial', statesman: 'looking like a Prime Minister', kitchen: 'talking past the others to the kitchen table' };
        logLive(state, { kind: 'campaign', won: at === 0 ? true : at === order.length - 1 ? false : null, what: `fought the televised leaders' debate by ${PLAN[ev.playerStyle] || PLAN.statesman}`, how: at === 0 ? 'The consensus of the pundits: it was the winning performance.' : `The consensus: ${nameOf(state, world, state.parties[best]?.leaderId) || partyName(state, best, 'plural')} won it; ${state.player.name} placed ${['first', 'second', 'third', 'fourth', 'fifth'][at] || 'last'} of ${order.length}.` });
      }
    }
    C.events.push(ev);
    out.push({ text: ev.text });
  }
  return out;
}

/** The player's campaign push: a share of national points for their party (bounded per campaign). */
export function campaignPush(state, pts) {
  const C = (state.campaign ||= { week0: state.week, events: [], push: {}, quality: {} });
  const k = state.player.party;
  const room = Math.max(0, 1.5 - (C.push[k] || 0));
  const d = Math.min(room, pts);
  C.push[k] = round((C.push[k] || 0) + d, 3);
  if (state.polls?.opinion?.[k] != null) state.polls.opinion[k] += d;
  return d;
}

/** Campaign state for the UI: weeks left, the national calendar, the player's own campaign and per-party advice. */
export function campaignView(state, world) {
  const due = state.electionDue;
  const be = Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called');
  if (!state.flags.campaign && !be.length) return null;
  const C = state.campaign || { events: [], push: {}, quality: {} };
  const left = due ? due.week - state.week : null;
  return {
    general: !!state.flags.campaign, weeksLeft: left,
    calendar: CAMPAIGN_BEATS.map((b) => ({ id: b.id, label: b.id === 'launch' ? 'Launch' : b.id === 'platform' ? 'Platforms' : b.id === 'tour' ? 'Leaders\' tours' : b.id === 'ads' ? 'Ad campaigns' : b.id === 'debate' ? 'TV debate' : 'Get out the vote', weeksLeft: b.left, done: left != null && left < b.left, now: left === b.left, text: C.events.find((e) => e.id === b.id)?.text || null })),
    quality: C.quality, push: C.push[state.player.party] || 0,
    byElections: be.map((b) => ({ ridingId: b.ridingId, name: world.ridingById[b.ridingId]?.name, pollingWeek: b.pollingWeek, playerCandidate: !!b.playerCandidate, playerHours: b.playerHours || 0, canContest: !['mp', 'senator', 'media'].includes(state.player.position || 'mp') && !b.playerCandidate, candidates: candidatesView(state, world, { rids: [b.ridingId] }) })),
    // the named candidates in the player's own riding (a general campaign): people to meet, interview and beat
    candidates: state.flags.campaign && state.player.ridingId && !state.player.ridingDeferred ? candidatesView(state, world, { rids: [state.player.ridingId] }) : [],
  };
}

// ------------------------------------------------------------------------------------------------ the issues
// The four perennial worries, in words a motion can use; each live issue speaks for itself (its `say`).
const POOL_SAY = { inflation: 'inflation and interest rates', jobs: 'unemployment', unity: 'national unity', energy: 'energy prices' };
// The pollster's question is about topics, not files: a live issue joins the perennial worry it belongs to (the
// referendum is the unity question; the recession is the jobs question), so the brief never lists one worry twice.
const TOPIC_OF = { inflation_rates: 'prices', mortgage_deductibility: 'prices', wage_restraint: 'prices', unemployment: 'jobs', recession: 'jobs', auto_industry: 'jobs', deficit: 'deficit' };
export const issueTopic = (i) => TOPIC_OF[i.id] || ({ inflation: 'prices', jobs: 'jobs', unity: 'unity', energy: 'energy' })[i.id] || i.topic || i.id;
/**
 * What voters call the most important problem, and whom they trust on it: one entry per topic, most important first
 * (the polling brief shows the top six; the opposition chooses its allotted days from the top). The weights come from
 * the game: inflation and the prime rate, unemployment and the output gap, the live issues and how fresh they are, a
 * campaign's focus on the government's record. Each entry: {id, ids (every issue merged into it), topic, title, say,
 * important (per cent), owner (the party most trusted), trust {party: per cent}}.
 */
export function issueStandings(state, world) {
  const avg = (state.polls?.latest || { avg: state.polls?.opinion || {} }).avg || {};
  const parties = majorParties(state);
  const live = liveIssues(state, world);   // the data's files and the game's own (issuegen.js)
  const E = state.economy?.weekly || state.economy || {};
  const cpi = E.cpi ?? E.inflation ?? 9, u = E.unemployment ?? 7.5, prime = E.prime ?? 12, gap = E.gap ?? 0;
  const campaign = !!state.flags?.campaign;
  const fixed = [
    { id: 'inflation', title: 'Inflation and interest rates', w: 8 + cpi * 1.4 + Math.max(0, prime - 10) * 0.9 },
    { id: 'jobs', title: 'Unemployment', w: 4 + u * 1.8 + Math.max(0, -gap) * 1.5 },
    { id: 'unity', title: 'National unity and Quebec', w: 9 },
    { id: 'energy', title: 'Energy prices', w: 8 },
  ];
  const groups = new Map();
  for (const f of fixed) groups.set(issueTopic(f), { topic: issueTopic(f), fixed: f, live: [], w: f.w * (campaign && ['prices', 'jobs'].includes(issueTopic(f)) ? 1.2 : 1) });
  for (const i of live) {
    const t = issueTopic(i);
    const hot = (i.liveWeek != null && state.week - i.liveWeek < 8) || (i.generated && i.live && Date.parse(state.date) - Date.parse(i.live) < 56 * 86400000) ? 4 : 0;   // a new issue is on every front page
    const w = 6 + hot + (t === 'unity' && i.id === 'referendum' ? 12 : 0);
    if (!groups.has(t)) groups.set(t, { topic: t, fixed: null, live: [], w: 0 });
    const G = groups.get(t);
    G.live.push({ ...i, w });
    G.w += G.fixed ? w * 0.6 : w;
  }
  const pool = [...groups.values()].map((G) => {
    // the pollster's own wording for a perennial worry, unless one live issue has become the worry (the referendum)
    const lead = G.live.slice().sort((a, b) => b.w - a.w)[0] || null;
    const shown = lead && (!G.fixed || lead.w >= 18) ? lead : G.fixed;
    return { id: shown.id, ids: [...new Set([...(G.fixed ? [G.fixed.id] : []), ...G.live.map((x) => x.id)])], topic: G.topic, title: shown.title, say: shown.say || null, w: G.w };
  });
  const tw = pool.reduce((t, i) => t + i.w, 0);
  return pool.map((i) => {
    const r2 = rngFor(state, 'issue-poll', i.topic, Math.floor(state.week / 2));
    const moved = i.ids.reduce((acc, id) => { for (const [k, v] of Object.entries(issueTrust(state, id))) acc[k] = (acc[k] || 0) + v; return acc; }, {});   // applause for a side on this topic (applause.js)
    const trust = normalize(Object.fromEntries(parties.map((k) => [k, Math.max(0.5, (avg[k] || 0) + r2.normal(0, 4) + (moved[k] || 0))])), 100);
    const owner = parties.slice().sort((a, b) => trust[b] - trust[a])[0];
    return { id: i.id, ids: i.ids, topic: i.topic, title: i.title, say: i.say || POOL_SAY[i.id] || lowerKeep(i.title), important: round((i.w / tw) * 100, 0), owner, trust: Object.fromEntries(Object.entries(trust).map(([k, v]) => [k, round(v, 0)])) };
  }).sort((a, b) => b.important - a.important);
}

// ------------------------------------------------------------------------------------------------ the polling brief
/** A leader's public profile wherever their numbers live: the real cast, a generated leader (state.generated), or the player. */
function leaderProfile(state, world, id, dflt = 40) {
  if (!id) return dflt;
  if (id === state.player?.id) return state.player.meters?.profile ?? dflt;
  return state.generated?.[id]?.stats?.profile ?? world.npcs?.[id]?.stats?.profile ?? dflt;
}
/** The advice opens on the trend, read over a month and over a quarter: a bounce is not a climb, a wobble not a slide. */
function trendOpening(m, q) {
  const up = (x, t) => x > t, dn = (x, t) => x < -t;
  if (up(m, 0.8) && up(q, 2)) return `A steady climb: up ${m} in a month and ${q} in a quarter. Spend it on the seats that were out of reach.`;
  if (up(m, 0.8)) return `A bounce, not yet a trend: up ${m} in a month${q < 0 ? ` but still ${Math.abs(q)} down on the quarter` : ''}. Give it something to stand on before it fades.`;
  if (dn(m, 0.8) && dn(q, 2)) return `A long slide: down ${Math.abs(m)} in a month and ${Math.abs(q)} in a quarter. Stop the bleeding before it becomes the story.`;
  if (dn(m, 0.8)) return `A wobble: down ${Math.abs(m)} in a month${q > 0 ? `, after a good quarter (+${q})` : ''}. Find what moved it before the press does.`;
  if (up(q, 2)) return `Holding the gains: flat this month, up ${q} over the quarter.`;
  if (dn(q, 2)) return `The slide has stopped, for now: flat this month, down ${Math.abs(q)} over the quarter.`;
  return 'Flat: nothing is moving the numbers.';
}

/** The polling brief: national with trend, regions, leaders, issues, the seat projection and advice per party. */
export function pollingBrief(state, world) {
  const L = state.polls?.latest || { avg: state.polls?.opinion || {} };
  const avg = L.avg || {};
  const hist = state.polls?.history || [];
  const ago = hist.filter((h) => h.week <= state.week - 4).slice(-1)[0] || hist[0] || avg;
  const parties = majorParties(state);
  const national = parties.map((k) => ({ party: k, pct: round(avg[k] || 0, 1), change: round((avg[k] || 0) - (ago[k] ?? avg[k] ?? 0), 1), band: L.band?.[k] || null }));
  const regions = REGIONS.filter((r) => world.regionVote1979?.[r]).map((r) => { const o = regionalOpinion(state, world, r); return { region: r, shares: Object.fromEntries(parties.map((k) => [k, round(o[k] || 0, 1)])), leader: parties.slice().sort((a, b) => (o[b] || 0) - (o[a] || 0))[0] }; });
  // leaders: approval tracks the party's standing and the leader's profile; "best PM" is the normalized pull
  const rng = rngFor(state, 'leader-poll', state.week);
  const leaders = parties.map((k) => {
    const id = state.parties[k]?.leaderId;
    const prof = leaderProfile(state, world, id, 35);
    const approve = clamp(round(18 + (avg[k] || 0) * 0.7 + (prof - 40) / 4 + rng.normal(0, 1.5), 0), 8, 72);
    return { party: k, id, name: nameOf(state, world, id) || 'Leader vacant', approve, disapprove: clamp(round(78 - approve + rng.normal(0, 3), 0), 10, 80), pull: Math.max(0.1, (avg[k] || 0) * (0.6 + prof / 100)) };
  });
  const tp = leaders.reduce((t, x) => t + x.pull, 0) || 1;
  for (const x of leaders) { x.bestPm = round((x.pull / tp) * 85, 0); delete x.pull; }
  // issues: what voters call the most important problem, and which party they trust on it
  const issues = issueStandings(state, world).slice(0, 6);
  let seats = {};
  try { seats = projectNow(state, world); } catch { seats = {}; }
  const advice = {};
  // the longer window: a quarter ago (or the first poll on file)
  const quarter = hist.filter((h) => h.week <= state.week - 12).slice(-1)[0] || hist[0] || avg;
  for (const k of parties) {
    const n = national.find((x) => x.party === k);
    const q = round((avg[k] || 0) - (quarter[k] ?? avg[k] ?? 0), 1);
    const best = regions.filter((r) => r.leader === k).map((r) => r.region);
    const close = regions.filter((r) => r.leader !== k && (r.shares[r.leader] - (r.shares[k] || 0)) < 7).map((r) => r.region);
    const ownIssue = issues.find((i) => i.owner === k);
    const weakIssue = issues.find((i) => i.owner !== k && i.important >= 15);
    const lines = [trendOpening(n.change, q)];
    // what has happened to the party lately: a by-election lost, a leadership race, a new leader, the writ
    const byLost = (state.elections || []).filter((e) => e.kind === 'by' && state.week - e.week <= 26 && e.formerParty === k && e.winner !== k).slice(-1)[0];
    const race = (state.races || []).find((r) => r.party === k && r.status === 'open');
    const crowned = (state.races || []).filter((r) => r.party === k && r.status !== 'open' && r.winner && state.week - (r.conventionWeek ?? -99) <= 12).slice(-1)[0];
    if (byLost) lines.push(`Losing ${byLost.name} in the by-election is still the story${byLost.winner ? ` the ${partyName(state, byLost.winner, 'plural')} tell` : ''}: show the seat was the candidate's loss, not the party's.`);
    if (race) lines.push(`Nothing sticks while the leadership race is open; the numbers that matter come after the convention${race.conventionWeek ? ` in week ${race.conventionWeek}` : ''}.`);
    else if (crowned) lines.push(`${nameOf(state, world, crowned.winner) || 'The new leader'} has a honeymoon to spend: name the two or three things the party now stands for before the other side names them.`);
    if (state.flags?.campaign) lines.push(n.change < 0 ? 'With the writ out, a slide this late is hard to stop: fight on the ground you already hold.' : 'With the writ out, protect the lead in the seats you need, not the national number.');
    if (close.length) lines.push(`Competitive in ${close.join(', ')}: that is where seats change hands.`);
    if (best.length) lines.push(`Protect the lead in ${best.join(', ')}.`);
    if (ownIssue) lines.push(`Talk about ${lowerKeep(ownIssue.title)}: voters trust you most on it.`);
    else if (weakIssue) lines.push(`You trail on ${lowerKeep(weakIssue.title)}, the issue voters rank ${issues.indexOf(weakIssue) + 1 === 1 ? 'first' : 'high'}; find a credible answer.`);
    advice[k] = { seats: seats[k] || 0, text: lines.join(' ') };
  }
  return { week: state.week, nPolls: L.nPolls || 0, estimated: !!L.estimated, national, regions, leaders, issues, seats, advice, mine: state.player.party, trend: hist.slice(-16) };
}

/** The elections archive for the UI (most recent first). */
export const electionsView = (state) => (state.elections || []).slice().reverse();
