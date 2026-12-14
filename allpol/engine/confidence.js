// The confidence of the House (owner feedback 7 Dec: minority governments live and die by play, not by a fixed clock).
//
// A minority meets the House's confidence when Parliament's own calendar puts it to the test: the address in reply to
// a Speech from the Throne, the spring budget, the estimates at the end of each supply period, and the opposition's
// own motions of non-confidence once it smells an election. Whether it survives is each opposition party's decision:
// its appetite for an election (its own poll standing against its last result and its trend, its money, how soon
// the voters would be asked again, whether it has a leader) sets its stance, so a party facing losses sits on its
// hands. Any opposition party can be brought into a supply-and-confidence agreement (the 1979 Créditiste Deal is the
// first of the kind): the government seeks one when it is about to fall, and the player can broker one as the party's
// leader, as a parliamentary secretary for a minister, or as the member the Chief Government Whip trusts to carry a
// message. An opposition leader can offer one. A government beaten soon after an election may find the Governor
// General asking the second party to try (continuity.tickElections).
import { rngFor, rngFrom } from './rng.js';
import { clamp, round } from './util.js';
import { partyIds, partyOf } from './parties.js';
import { isSitting, weekStart } from './time.js';
import { CONFIDENCE } from './rules/balance.js';
import { legState, sittingAfter, supplyDue, currentSession, accordTerms, pledgeBill } from './legislation.js';
import { ministerFor } from './ministry.js';
import { applyDelta } from './effects.js';
import { isActive, addMemory, regard, card } from './npc.js';
import { activeRace } from './continuity.js';
import { leaderSince } from './conventions.js';

const ADJ = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
const SHORT = { PC: 'Conservatives', LIB: 'Liberals', NDP: 'New Democrats', SC: 'Créditistes' };
const adj = (state, k) => ADJ[k] || String(state.parties?.[k]?.name || k).replace(/\s+Party( of Canada)?$/i, '');
const plural = (state, k) => SHORT[k] || `${adj(state, k)} members`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthYear = (week) => { const d = weekStart(week); return `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`; };
const nameOf = (state, world, id) => (id === state.player?.id ? state.player.name : card(state, world, id)?.name || id);
const govOf = (state) => state.government?.party || 'PC';
const seatsOf = (state, k) => state.parties?.[k]?.seats || 0;
const oppParties = (state) => partyIds(state, { includeOther: false }).filter((k) => k !== govOf(state) && seatsOf(state, k) > 0);
const parl = (state) => state.parliament || 31;
/** The 31st Parliament before the December 1979 budget vote: that vote is the test, and history's Deal is the only one. */
const before1979Vote = (state) => parl(state) === 31 && !state.flags?.december_vote_held;

/** The confidence record: {budgets: [{tabled, vote}], throne: {session: week}, motions: [week], talks: {party: week}, decided: {week: true}}. */
export function confState(state) {
  const C = (state.house.conf ||= { budgets: [], throne: {}, motions: [], talks: {}, decided: {}, history: [] });
  C.history ||= [];
  return C;
}
export const accordsOf = (state) => (state.house.accords ||= {});
const signed = (state, k) => accordsOf(state)[k]?.status === 'signed';

// ------------------------------------------------------------------------------------------------ party money
const CHEST0 = { PC: 70, LIB: 62, NDP: 38, SC: 14 };
/** A party's war chest, 0-100: what it could spend on a campaign starting now. */
export function chestOf(state, k) {
  const P = state.parties?.[k];
  if (!P) return 0;
  if (P.chest == null) P.chest = CHEST0[k] ?? 20;
  return P.chest;
}
/** Each week the parties raise money in proportion to their support; a campaign spends most of it. */
export function tickChests(state) {
  const avg = state.polls?.latest?.avg || {};
  for (const k of partyIds(state, { includeOther: false })) {
    const c = chestOf(state, k);
    const raise = CONFIDENCE.chestRaise * Math.max(0, avg[k] || 0) / 30;
    state.parties[k].chest = round(clamp(c + (state.flags?.campaign ? -CONFIDENCE.chestBurn : raise), 0, 100), 1);
  }
}

// ------------------------------------------------------------------------------------------------ appetite
const lastShare = (state, world, k) => state.lastVote?.[k] ?? (world.vote1979?.[k] != null ? world.vote1979[k] * 100 : null);
/**
 * How much an opposition party wants an election now: {score, stance, reasons: [{key, text, w}]}. score > 0: it votes
 * to bring the government down; below: it abstains (a party facing losses does not force an election). A signed
 * accord puts it behind the government whatever its appetite.
 */
export function appetite(state, world, k) {
  const C = CONFIDENCE;
  const avg = state.polls?.latest?.avg || {};
  const gov = govOf(state);
  const now = avg[k] || 0;
  const was = lastShare(state, world, k) ?? now;
  const govNow = avg[gov] || 0, govWas = lastShare(state, world, gov) ?? govNow;
  const hist = state.polls?.history || [];
  const ago = hist.filter((h) => h.week <= state.week - 8).slice(-1)[0];
  const trend = ago && ago[k] != null ? now - ago[k] : 0;
  const E = state.week - (state.lastElectionWeek ?? -2);
  const chest = chestOf(state, k);
  const race = !!activeRace(state, k) || !!state.flags?.[`${k.toLowerCase()}_leadership_open`];
  const since = state.parties?.[k]?.leaderId ? state.week - leaderSince(state, k) : 999;
  const reasons = [];
  const add = (key, w, text) => { if (Math.abs(w) >= 0.02) reasons.push({ key, w: round(w, 2), text }); return w; };
  let s = 0;
  const gain = now - was;
  s += add('polls', clamp(gain * C.pollGain, -1, 1), gain >= 0 ? `${round(gain, 0) ? `${round(gain, 0)} points up on` : 'level with'} its result at the last election` : `${round(-gain, 0)} points down on its result at the last election`);
  const slide = govWas - govNow;
  s += add('slide', clamp(slide * C.govSlide, -0.4, 0.6), slide >= 0 ? `the government ${round(slide, 0) ? `${round(slide, 0)} points down` : 'where it was'} since the election` : 'the government up since the election');
  s += add('trend', clamp(trend * C.trend, -0.4, 0.4), trend >= 0 ? `gaining in the last two months (${trend >= 0.5 ? '+' : ''}${round(trend, 1)})` : `slipping in the last two months (${round(trend, 1)})`);
  s += add('money', clamp((chest - 45) / 55 * C.money, -0.4, 0.4), chest >= 60 ? 'money in the bank for a campaign' : chest >= 35 ? 'enough money for a campaign, just' : 'no money for a campaign');
  s += add('fatigue', clamp(C.fatigueFloor + E / C.fatigueWeeks, C.fatigueFloor, C.fatigueCap), E < 40 ? `the voters were asked ${E < 9 ? 'weeks' : `${round(E / 4.33, 0)} months`} ago and would punish a party that asked them again` : E < 75 ? `${round(E / 4.33, 0)} months since the last election` : `the Parliament is ${round(E / 52, 1)} years old`);
  if (race) s += add('leader', C.race, 'no leader: its leadership race is open');
  else if (since < C.newLeaderWeeks) s += add('leader', C.newLeader, 'a new leader who wants time to be known');
  // the mood moves: a drift redrawn every six weeks (the caucus, the backroom, the leader's nerve)
  const drift = rngFrom(state.seed, 'appetite', k, Math.floor(state.week / 6)).normal(0, C.drift);
  s += drift;
  const score = round(s, 3);
  const stance = signed(state, k) ? 'government' : score > 0 ? 'opposition' : 'abstain';
  return { party: k, score, stance, reasons: reasons.sort((a, b) => Math.abs(b.w) - Math.abs(a.w)) };
}

/** Each opposition party's stance on a confidence vote going on the Order Paper now. The Créditistes of 1979 keep history's Deal (house.confidenceStance). */
export function stancesFor(state, world) {
  const out = {};
  for (const k of oppParties(state)) {
    if (k === 'SC' && parl(state) === 31) continue;
    out[k] = appetite(state, world, k).stance;
  }
  return out;
}

/** The House leader's sum on a confidence vote: seats behind the government (its own, less the Speaker, and its partners) against seats to bring it down. */
export function confidenceCount(state, world, stances = null) {
  const gov = govOf(state);
  let forGov = Math.max(0, seatsOf(state, gov) - 1), against = 0, sitting = 0;
  const rows = [];
  for (const k of oppParties(state)) {
    let st = stances?.[k] || (signed(state, k) ? 'government' : null);
    if (!st) st = k === 'SC' && parl(state) === 31 ? ((state.house?.deal?.SC?.score || 0) >= 60 ? 'government' : 'abstain') : appetite(state, world, k).stance;
    if (signed(state, k)) st = 'government';
    const n = seatsOf(state, k);
    if (st === 'government') forGov += n; else if (st === 'opposition') against += n; else sitting += n;
    rows.push({ party: k, seats: n, stance: st });
  }
  return { forGov, against, sitting, margin: forGov - against, survives: forGov > against, rows };
}

// ------------------------------------------------------------------------------------------------ the calendar
/** Is week `w` one on which a minority can be tested at all? */
function testable(state, world, w) {
  const g = state.government;
  if (!g?.minority || state.flags?.campaign || state.flags?.govt_defeated || g.confidenceLost || state.electionDue) return false;
  if (!isSitting(world, w) || before1979Vote(state)) return false;
  return true;
}
/** The year's budget: tabled on a Tuesday between late February and late March, its vote the week after. */
function budgetPlan(state, world, year) {
  const C = confState(state);
  const have = C.budgets.find((b) => b.year === year);
  if (have) return have;
  const rng = rngFrom(state.seed, 'budget-plan', year);
  const from = `${year}-${['02-19', '02-26', '03-05', '03-12', '03-19'][rng.int(0, 4)]}`;
  let tabled = null;
  for (let w = 1; w < 2000; w++) if (weekStart(w) >= from) { tabled = w; break; }
  while (tabled && !isSitting(world, tabled) && weekStart(tabled) < `${year}-05-01`) tabled++;
  const plan = { year, tabled, vote: tabled ? sittingAfter(world, tabled, 1) : null };
  C.budgets.push(plan);
  if (C.budgets.length > 12) C.budgets.shift();
  return plan;
}
const lastBudgetWeek = (state) => {
  const C = confState(state);
  const held = C.history.filter((h) => h.kind === 'budget').map((h) => h.week);
  if (state.flags?.december_vote_held) held.push(28);
  return held.length ? Math.max(...held) : -999;
};
/** A mover from the party: its leader if in the House, else its best-known member. */
function moverFrom(state, world, k) {
  const l = state.parties?.[k]?.leaderId;
  const sits = (id) => Object.values(state.ridings || {}).some((r) => r.mp === id);
  if (l && l !== state.player?.id && sits(l) && isActive(state, world, l)) return l;
  const prof = (id) => card(state, world, id)?.stats?.profile || 0;
  return Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player?.id && isActive(state, world, id) && partyOf(state, world, id) === k).sort((a, b) => prof(b) - prof(a) || (a < b ? -1 : 1))[0] || null;
}

/**
 * The confidence business that falls in week `w`, if any, put on the Order Paper once (beginWeek, for this week and a
 * turn ahead): the address in reply to a new session's Throne Speech, the budget, the estimates at the end of a supply
 * period, or an opposition motion of non-confidence once the cooling-off after the last test is over. Each opposition
 * party's stance is set as the vote goes on the paper (stancesFor); an accord signed before the vote changes it.
 */
export function confidenceBusiness(state, world, w = state.week) {
  if (!testable(state, world, w)) return null;
  if (state.house.pendingVotes.some((v) => v.confidence && v.week === w)) return null;
  const C = confState(state);
  if (C.decided[w] && state.house.nextConfidenceForced !== w) return null;
  const L = currentSession(state, world);
  const opened = L.opened;
  const gov = govOf(state);
  const fin = ministerFor(state, world, 'Finance');
  const opp = oppParties(state).sort((a, b) => seatsOf(state, b) - seatsOf(state, a));
  const lead = opp[0] || null;
  const d = weekStart(w), year = +d.slice(0, 4);
  let v = null;
  const sessionKey = `${parl(state)}-${L.session || 1}`;
  // 1. the Speech from the Throne: the address in reply, amended by the Official Opposition, the week after it is read
  if (parl(state) > 31 || (L.session || 1) > 1) {
    const due = opened ? sittingAfter(world, opened, 1) : null;
    if (due && w >= due && C.throne[sessionKey] == null && lead) {
      const mv = moverFrom(state, world, lead);
      v = { kind: 'throne', sponsor: 'opposition', day: 3, moverId: mv, party: lead,
        motion: `${mv ? `${nameOf(state, world, mv)}'s` : `The ${adj(state, lead)}`} amendment to the Address in Reply to the Speech from the Throne`,
        short: 'the amendment to the Address in Reply', text: 'That the following be added to the Address: "but this House regrets that the Speech from the Throne offers the country no plan it can believe in, and that the government has lost the confidence of this House."' };
      C.throne[sessionKey] = w;
    }
  }
  // 2. the budget: brought down in the spring (none within thirty weeks of the last); the vote on the subamendment the week after
  if (!v) {
    const plan = budgetPlan(state, world, year);
    if (plan.vote === w && plan.tabled - lastBudgetWeek(state) >= CONFIDENCE.budgetGap && (!opened || plan.tabled - opened >= 4) && !plan.held) {
      const mover = opp[1] || lead;
      const mv = mover ? moverFrom(state, world, mover) : null;
      v = { kind: 'budget', sponsor: 'opposition', day: 2, moverId: mv, party: mover,
        motion: `${mv ? `${nameOf(state, world, mv)}'s` : 'The opposition\'s'} subamendment to the motion on ${fin ? `${fin.name}'s budget` : 'the budget'}`,
        short: 'the subamendment to the budget motion', text: 'That the amendment be amended by adding: "and that this House, having considered the budget, has lost confidence in the government."', tabled: plan.tabled };
      plan.held = w;
      (state.continuityWire ||= []).push({ week: state.week, text: `${fin ? `${fin.name}, the Minister of Finance,` : 'The Minister of Finance'} brings down the budget; the vote on the opposition's subamendment, a vote of confidence, is set for ${monthYear(w).split(' ')[0]}.` });
    }
  }
  // 3. supply: the estimates for the period are concurred in on its last allotted day, and in a minority that is confidence
  if (!v) {
    const sup = supplyDue(world, w);
    if (sup && !(parl(state) === 31 && w <= 28)) {
      v = { kind: 'supply', sponsor: 'government', day: sup.day, supply: sup.key, period: sup.kind, fy: sup.fy,
        motion: `Concurrence in ${sup.title}`, short: sup.title.replace(/^the /, ''), text: `That ${sup.title}, be concurred in, and that the appropriation bill based on them be read and passed at all stages. (In this Parliament the government has made it a matter of confidence.)`, titleFr: sup.titleFr };
    }
  }
  // 4. a motion of non-confidence on an allotted day: the opposition party that most wants the election moves it, once
  // the cooling-off after the last test is over and when it believes it can win (or a defeat has just shown the way)
  if (!v && state.house.nextConfidenceWeek != null && w >= state.house.nextConfidenceWeek) {
    const eager = opp.map((k) => ({ k, a: appetite(state, world, k) })).filter((x) => x.a.stance === 'opposition' && seatsOf(state, x.k) >= 12).sort((a, b) => b.a.score - a.a.score)[0];
    const count = confidenceCount(state, world);
    const forced = state.house.nextConfidenceForced === w;
    if (eager && (forced || !count.survives || eager.a.score > CONFIDENCE.motionScore) && rngFrom(state.seed, 'nc-motion', w).chance(forced ? 1 : CONFIDENCE.motionChance)) {
      const mv = moverFrom(state, world, eager.k);
      v = { kind: 'motion', sponsor: 'opposition', day: 2, moverId: mv, party: eager.k,
        motion: `${mv ? `${nameOf(state, world, mv)}'s` : `The ${adj(state, eager.k)}`} motion of non-confidence in the government`,
        short: 'the motion of non-confidence', text: `That this House has lost confidence in the government.` };
      C.motions.push(w);
    } else if (!eager) state.house.nextConfidenceWeek = w + rngFrom(state.seed, 'nc-wait', w).int(3, 6);
  }
  C.decided[w] = true;
  for (const k of Object.keys(C.decided)) if (+k < state.week - 8) delete C.decided[k];
  if (!v) return null;
  const vote = { id: `V-conf-${w}`, week: w, deadline: w, line: v.sponsor === 'opposition' ? 'nay' : 'yea', confidence: true, playerVote: null, ...v, stances: stancesFor(state, world), party: v.party || undefined };
  if (!vote.titleFr) vote.titleFr = { throne: 'l\'amendement à l\'Adresse en réponse au discours du Trône', budget: 'le sous-amendement à la motion budgétaire', motion: 'la motion de censure' }[v.kind];
  // an opposition motion on an allotted day takes the day: the ordinary allotted-day motion that week gives way
  if (v.sponsor === 'opposition') state.house.pendingVotes = state.house.pendingVotes.filter((x) => !(x.week === w && x.kind === 'opposition'));
  state.house.pendingVotes.push(vote);
  state.log.push({ week: state.week, type: 'confidence_scheduled', ref: vote.id, kind: v.kind, week_of: w });
  return vote;
}

/** After a confidence vote: the record, and the cooling-off before the opposition can move non-confidence again. */
export function afterConfidenceVote(state, world, v, res) {
  const C = confState(state);
  C.history.push({ week: state.week, id: v.id, kind: v.kind || 'motion', survived: !!res.survived, yeas: res.yeas, nays: res.nays });
  if (C.history.length > 40) C.history.shift();
  if (state.house.nextConfidenceForced) delete state.house.nextConfidenceForced;
  if (res.survived && state.government?.minority) {
    const [lo, hi] = CONFIDENCE.gapAfterSurvive;
    state.house.nextConfidenceWeek = state.week + rngFor(state, 'conf-gap-survived', v.id).int(lo, hi);
  }
}

// ------------------------------------------------------------------------------------------------ accords
/** A supply-and-confidence agreement: the party keeps the government in office until `until`, for a bill it wants. */
function sign(state, world, k, { term, by, broker = null }) {
  const C = CONFIDENCE;
  const weeks = rngFor(state, 'accord-length', k).int(...C.accordWeeks);
  const a = { party: k, status: 'signed', since: state.week, until: state.week + weeks, term: term?.key || null, termTitle: term?.title || null, by, broker, parl: parl(state) };
  accordsOf(state)[k] = a;
  if (term) pledgeBill(state, world, term, k);
  // the votes already on the Order Paper: the party is now behind the government
  for (const v of state.house.pendingVotes) if (v.confidence && v.stances) v.stances[k] = 'government';
  state.log.push({ week: state.week, type: 'accord_signed', party: k, by, until: a.until, term: a.term });
  const pm = state.government?.pm ? nameOf(state, world, state.government.pm) : 'The Prime Minister';
  (state.continuityWire ||= []).push({ week: state.week, text: `${by === 'player' ? `${state.player.name} has brokered` : by === 'offer' ? `${nameOf(state, world, state.parties[k]?.leaderId)} has offered, and ${pm} has accepted,` : `${pm} has reached`} a supply-and-confidence agreement with the ${adj(state, k)} party: its ${seatsOf(state, k)} members will keep the government in office until ${monthYear(a.until)}${term ? `, and the government will bring in ${term.title}` : ''}.` });
  return a;
}
/** End an accord: lapsed (its term ran out), broken (the partner walked out), or ended (Parliament dissolved). */
export function endAccord(state, world, k, status = 'lapsed') {
  const a = accordsOf(state)[k];
  if (!a || a.status !== 'signed') return null;
  a.status = status; a.ended = state.week;
  for (const v of state.house.pendingVotes) if (v.confidence && v.stances && v.week > state.week) v.stances[k] = status === 'ended' ? v.stances[k] : appetite(state, world, k).stance;
  if (status !== 'ended') (state.continuityWire ||= []).push({ week: state.week, text: status === 'broken' ? `The ${adj(state, k)} party walks out of its agreement with the government: its members will vote on confidence as they see fit.` : `The supply-and-confidence agreement with the ${adj(state, k)} party has run its term.` });
  state.log.push({ week: state.week, type: 'accord_ended', party: k, status });
  return a;
}
/** Each week: money raised, accords that run out or break. Parliament dissolved: every accord ends. */
export function tickConfidence(state, world) {
  tickChests(state);
  for (const [k, a] of Object.entries(accordsOf(state))) {
    if (a.status !== 'signed') continue;
    if (a.parl !== parl(state) || state.flags?.campaign || govOf(state) === k) { endAccord(state, world, k, 'ended'); continue; }
    if (state.week >= a.until) { endAccord(state, world, k, 'lapsed'); continue; }
    const ap = appetite(state, world, k);
    if (ap.score > CONFIDENCE.breakScore && rngFor(state, 'accord-break', k).chance(CONFIDENCE.breakChance)) endAccord(state, world, k, 'broken');
  }
}

/** The odds that talks with party k end in an agreement. */
function talkOdds(state, world, k, { as = null } = {}) {
  const C = CONFIDENCE;
  const ap = appetite(state, world, k);
  let p = C.talkBase - ap.score * C.talkAppetite;
  if (as === 'leader') p += 0.12; else if (as === 'minister') p += 0.06;
  const l = state.parties?.[k]?.leaderId;
  if (as && l && l !== state.player?.id) p += clamp(regard(state, world, l) / 100, -0.5, 0.5) * 0.25;
  const count = confidenceCount(state, world);
  if (count.survives) p -= 0.12;   // a government that does not need them has less to offer
  return round(clamp(p, 0.03, 0.85), 2);
}

/** The government, about to lose a confidence vote, seeks an agreement (a Prime Minister who is not the player). */
export function governmentSeeksAccord(state, world, v) {
  if (!state.government?.minority || before1979Vote(state) || state.government?.pm === state.player?.id) return null;
  const C = confState(state);
  const count = confidenceCount(state, world, v.stances);
  if (count.survives) return null;
  const cands = oppParties(state).filter((k) => !signed(state, k) && seatsOf(state, k) >= 1 && !(k === 'SC' && parl(state) === 31) && (C.talks[k] ?? -99) <= state.week - CONFIDENCE.talkCooldown)
    .map((k) => ({ k, a: appetite(state, world, k) })).filter((x) => count.forGov + seatsOf(state, x.k) > count.against - (count.rows.find((r) => r.party === x.k)?.stance === 'opposition' ? seatsOf(state, x.k) : 0))
    .sort((a, b) => a.a.score - b.a.score);
  const x = cands[0];
  if (!x) return null;
  C.talks[x.k] = state.week;
  const ok = rngFor(state, 'gov-accord', x.k, v.id).chance(talkOdds(state, world, x.k) * CONFIDENCE.governmentTalkMult);
  if (!ok) { state.log.push({ week: state.week, type: 'accord_refused', party: x.k, by: 'pm' }); return null; }
  const term = accordTerms(state, world, x.k)[0] || null;
  return sign(state, world, x.k, { term, by: 'pm' });
}

// ------------------------------------------------------------------------------------------------ the player
/** May the player broker an agreement? {ok, as: 'leader'|'minister'|'whip'|'offer', why}. */
export function brokerRole(state, world) {
  const p = state.player, g = state.government;
  if (!g?.minority) return { ok: false, as: null, why: 'The government has a majority: it needs nobody\'s votes.' };
  if (state.flags?.campaign) return { ok: false, as: null, why: 'Parliament is dissolved.' };
  if (p.position && p.position !== 'mp') return { ok: false, as: null, why: 'Only a member of the House can carry these talks.' };
  if (!p.party || p.party === 'OTH') return { ok: false, as: null, why: 'An independent speaks for no party.' };
  const leads = state.parties?.[p.party]?.leaderId === p.id;
  if (p.party !== govOf(state)) return leads ? { ok: true, as: 'offer', why: `As leader of the ${adj(state, p.party)} party you can offer the government your members' votes on confidence.` } : { ok: false, as: null, why: 'Only your leader can put your party behind the government.' };
  if (leads) return { ok: true, as: 'leader', why: 'As Prime Minister you can open talks with any party in the House.' };
  if ((p.posts || []).some((x) => x.post === 'parl_secretary')) return { ok: true, as: 'minister', why: 'As a parliamentary secretary you can carry the minister\'s offer.' };
  if ((p.meters?.whip ?? 0) >= CONFIDENCE.whipTrust) return { ok: true, as: 'whip', why: 'The Chief Government Whip trusts you to carry a message across the floor.' };
  return { ok: false, as: null, why: `The whip sends members it trusts (your standing with the whip needs to be ${CONFIDENCE.whipTrust} or more), a parliamentary secretary, or the Prime Minister.` };
}

/** The view: where every party stands on confidence, and the agreements the player could seek. */
export function confidenceView(state, world) {
  const g = state.government;
  if (!g) return null;
  const gov = govOf(state);
  const C = confState(state);
  const role = brokerRole(state, world);
  const count = g.minority ? confidenceCount(state, world) : null;
  const rows = oppParties(state).map((k) => {
    const ap = appetite(state, world, k);
    const a = accordsOf(state)[k];
    const legacy = k === 'SC' && parl(state) === 31;
    const st = count?.rows.find((r) => r.party === k)?.stance || ap.stance;
    const cool = (C.talks[k] ?? -99) > state.week - CONFIDENCE.talkCooldown;
    const canTalk = role.ok && role.as !== 'offer' && !legacy && !signed(state, k) && !cool;
    return {
      party: k, name: adj(state, k), seats: seatsOf(state, k), stance: st, score: ap.score,
      reasons: ap.reasons.slice(0, 3).map((r) => r.text), chest: round(chestOf(state, k), 0),
      accord: a && a.status === 'signed' ? { until: a.until, untilLabel: monthYear(a.until), term: a.termTitle, by: a.by } : null,
      legacy, cool, canTalk, odds: canTalk ? talkOdds(state, world, k, { as: role.as }) : null,
      terms: canTalk ? accordTerms(state, world, k).slice(0, 3).map((t) => ({ id: t.key, title: t.title })) : [],
    };
  });
  const own = role.as === 'offer' ? { party: state.player.party, signed: signed(state, state.player.party), cool: (C.talks[state.player.party] ?? -99) > state.week - CONFIDENCE.talkCooldown, odds: signed(state, state.player.party) ? null : round(clamp(0.5 + (count && !count.survives ? 0.35 : 0), 0, 0.9), 2) } : null;
  const next = state.house.pendingVotes.filter((v) => v.confidence && v.week >= state.week).sort((a, b) => a.week - b.week)[0] || null;
  return {
    minority: !!g.minority, gov, govName: adj(state, gov), govSeats: seatsOf(state, gov), total: partyIds(state).reduce((t, k) => t + seatsOf(state, k), 0),
    count, rows, role, own, nextVote: next ? { id: next.id, week: next.week, motion: next.motion, kind: next.kind || null } : null,
    nextTest: state.house.nextConfidenceWeek ?? null,
    history: C.history.slice(-6).map((h) => ({ ...h })),
  };
}

/** The player's talks with party k on a term (an accordTerms key). */
export function seekAccord(state, world, k, termId = null) {
  const role = brokerRole(state, world);
  if (!role.ok) return { ok: false, error: role.why };
  const C = confState(state);
  const p = state.player;
  if (role.as === 'offer') {
    // an opposition leader offers the party's votes: the government takes them if it needs them, usually even if not
    k = p.party;
    if (signed(state, k)) return { ok: false, error: 'Your party already keeps the government in office.' };
    if ((C.talks[k] ?? -99) > state.week - CONFIDENCE.talkCooldown) return { ok: false, error: 'You made the offer lately; the Prime Minister\'s office has not called back.' };
    C.talks[k] = state.week;
    const count = confidenceCount(state, world);
    if (!rngFor(state, 'offer-accord', k).chance(count.survives ? 0.5 : 0.85)) return { ok: true, signed: false, text: 'The Prime Minister\'s office thanks you for the offer and says it will think about it. It does not need your votes this month.' };
    const term = accordTerms(state, world, k)[0] || null;
    const a = sign(state, world, k, { term, by: 'offer', broker: p.id });
    applyDelta(state, { path: 'profile', amount: 4, reason: 'Put your party behind the government', kind: 'event', noCurve: true });
    return { ok: true, signed: true, accord: a, text: `The Prime Minister accepts. Your members keep the government in office until ${monthYear(a.until)}${term ? `, and the government will bring in ${term.title}` : ''}.` };
  }
  if (!oppParties(state).includes(k)) return { ok: false, error: 'No such party sits in opposition.' };
  if (k === 'SC' && parl(state) === 31) return { ok: false, error: 'The Créditistes deal one member at a time: talk to them in the lobby.' };
  if (signed(state, k)) return { ok: false, error: 'That party already keeps the government in office.' };
  if ((C.talks[k] ?? -99) > state.week - CONFIDENCE.talkCooldown) return { ok: false, error: 'Talks with that party broke off lately. Give it a few weeks.' };
  const terms = accordTerms(state, world, k);
  const term = terms.find((t) => t.key === termId) || terms[0] || null;
  const odds = talkOdds(state, world, k, { as: role.as });
  C.talks[k] = state.week;
  const l = state.parties?.[k]?.leaderId;
  const ok = rngFor(state, 'player-accord', k, termId || '').chance(odds);
  if (!ok) {
    if (l) addMemory(state, world, l, { what: 'turned down your offer of an agreement', effect: -1, salience: 2, tags: ['deal', 'accord'] });
    state.log.push({ week: state.week, type: 'accord_refused', party: k, by: 'player' });
    return { ok: true, signed: false, odds, text: `The ${adj(state, k)} House leader hears you out and takes it to the leader. The answer comes back the same evening: not now, not for ${term ? term.title : 'that'}.` };
  }
  const a = sign(state, world, k, { term, by: 'player', broker: p.id });
  if (l) addMemory(state, world, l, { what: 'made a supply-and-confidence agreement with you', effect: 4, salience: 4, tags: ['deal', 'accord'] });
  applyDelta(state, { path: 'leader.loyalty', amount: 6, reason: 'Brokered an agreement that keeps the government in office', kind: 'event', noCurve: true });
  applyDelta(state, { path: 'profile', amount: 3, reason: 'Brokered a supply-and-confidence agreement', kind: 'event', noCurve: true });
  applyDelta(state, { path: 'caucus', amount: -2, reason: 'Some of caucus dislike the price of the agreement', kind: 'event', noCurve: true });
  return { ok: true, signed: true, odds, accord: a, text: `Agreed. The ${plural(state, k)} will keep the government in office until ${monthYear(a.until)}${term ? `; in return the government brings in ${term.title}` : ''}.` };
}
