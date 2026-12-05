// The House (DESIGN §7.3, §7.5, §8; ARCH §3 house.js, §6.6): the QP roster (maiden question guaranteed in the first
// sitting month), S.O. 43 offers, divisions (attendance × whip compliance per MP, the SoCred Deal), the December
// confidence vote with its standing sequence, the chamber seat plan, and the cosmetic heckle meter.
import { HOUSE, SOCRED_DEAL } from './rules/balance.js';
import { rngFor } from './rng.js';
import { isSitting } from './time.js';
import { applyDelta } from './effects.js';
import { partyOf, partyIds } from './parties.js';
import { isActive, addMemory } from './npc.js';
import { objCounters, houseDutyShortfall, MISS_PER_SHORT_HOUR } from './activities.js';
import { clamp, round } from './util.js';

// ------------------------------------------------------------------------------------------------ members
/** Every sitting member: [{mpId, ridingId, party}] (vacant seats skipped). The Speaker is flagged. */
export function members(state, world) {
  const speaker = world.houseOfficers?.speaker || null;
  return Object.entries(state.ridings).filter(([, r]) => r.mp && isActive(state, world, r.mp)).map(([rid, r]) => ({ mpId: r.mp, ridingId: rid, party: partyOf(state, world, r.mp) || 'OTH', speaker: r.mp === speaker }))
    .sort((a, b) => (a.ridingId < b.ridingId ? -1 : 1));
}
const governmentSide = (state) => new Set([state.government?.party || 'PC']);

// ------------------------------------------------------------------------------------------------ the SoCred deal
/**
 * The Deal score (§7.3): accepted terms, plus 5 for each SoCred member the player has worked (a deal accepted with
 * them; at most 10), plus the delay bonus. Reneging costs 20.
 */
export function dealScore(state, world) {
  const d = state.house.deal.SC;
  const terms = d.terms.reduce((s, id) => s + (SOCRED_DEAL.terms[id]?.score || 0), 0);
  const worked = Math.min(10, 5 * (d.brokers || []).length);
  const score = clamp(terms + worked + (d.delayBonus || 0) - (d.reneged ? 20 : 0), 0, 100);
  d.score = score;
  return score;
}

// ------------------------------------------------------------------------------------------------ divisions
/**
 * A division. `motion.sponsor` is the moving side ('opposition' or 'government'); government MPs vote against an
 * opposition motion. Options:
 *  - confidence: true for a confidence vote (PC attendance HOUSE.confidenceAttendancePC per MP, cut by whip hours)
 *  - historical: { absent: [mpId], socred: 'abstain' } forces the record (the replay test)
 *  - socred: 'abstain' | 'government' | 'opposition' | null (null: by the Deal score)
 *  - playerVote: 'yea' | 'nay' | 'abstain' | 'absent' | null (null: the party line)
 * Returns {yeas, nays, abstain, absent, byParty, byMp, sequence, carried, survived, margin}.
 */
export function division(state, world, motion = {}, opts = {}) {
  const { confidence = true, historical = null, socred = null, playerVote = null, rngKey = 'division', pcAttendance = null, oppAttendance = null } = opts;
  const gov = governmentSide(state);
  const ms = members(state, world);
  const byMp = {};
  const absentSet = new Set(historical?.absent || []);
  const scMode = historical?.socred || socred || (dealScore(state, world) >= HOUSE.socredDealBar ? 'government' : 'abstain');
  const whipCut = whipAbsenceCut(state);
  const pAtt = pcAttendance ?? (confidence ? 1 - (1 - HOUSE.confidenceAttendancePC) * (1 - whipCut) : HOUSE.npcAttendanceBase);
  const oAtt = oppAttendance ?? (confidence ? HOUSE.confidenceAttendanceOpp : HOUSE.npcAttendanceBase);
  const sponsorYea = motion.sponsor !== 'government';
  for (const m of ms) {
    if (m.speaker) { byMp[m.mpId] = 'speaker'; continue; }
    const isPlayer = m.mpId === state.player?.id;
    const onGov = gov.has(m.party);
    // vote by party line
    let line = onGov ? (sponsorYea ? 'nay' : 'yea') : (sponsorYea ? 'yea' : 'nay');
    if (m.party === 'SC') line = scMode === 'abstain' ? 'abstain' : scMode === 'government' ? (sponsorYea ? 'nay' : 'yea') : (sponsorYea ? 'yea' : 'nay');
    if (isPlayer) {
      const miss = !historical && rngFor(state, 'player-miss', motion.id || 'm').chance(MISS_PER_SHORT_HOUR * houseDutyShortfall(state, world));
      byMp[m.mpId] = miss ? 'absent' : (playerVote || line);
      continue;
    }
    let present;
    if (historical) present = !absentSet.has(m.mpId);
    else {
      const base = onGov ? pAtt : m.party === 'SC' ? oAtt : oAtt;
      const own = state.npcs[m.mpId]?.attendanceMult ?? 1;
      present = rngFor(state, rngKey, motion.id || 'm', m.mpId).chance(clamp(base * own, 0, 1));
    }
    byMp[m.mpId] = present ? line : 'absent';
  }
  const tally = { yea: 0, nay: 0, abstain: 0, absent: 0 };
  const byParty = {};
  for (const [id, v] of Object.entries(byMp)) {
    if (v === 'speaker') continue;
    tally[v]++;
    const party = ms.find((x) => x.mpId === id).party;
    const bp = (byParty[party] ||= { yea: 0, nay: 0, abstain: 0, absent: 0 });
    bp[v]++;
  }
  // the Speaker's casting vote on a tie keeps the status quo: the motion fails
  const carried = tally.yea > tally.nay;
  const survived = confidence ? (sponsorYea ? !carried : carried) : null;
  const sequence = divisionSequence(state, world, byMp);
  return { motion, yeas: tally.yea, nays: tally.nay, abstain: tally.abstain, absent: tally.absent, byParty, byMp, sequence, carried, survived, tie: tally.yea === tally.nay, margin: tally.yea - tally.nay, socred: scMode };
}

/** PC absence odds are cut 6% per whip/extra-duty hour across weeks 26–28 (cap 60%). */
export function whipAbsenceCut(state) {
  const h = [26, 27, 28].reduce((s, w) => s + (state.house.whipHours?.[w] || 0), 0);
  return Math.min(HOUSE.whipHourCap, h * HOUSE.whipHourAbsenceCut);
}

/** Standing order for the animation: yeas then nays, by bench rows (each voting MP exactly once). */
export function divisionSequence(state, world, byMp) {
  const plan = seatPlan(state, world);
  const phase = (v) => {
    const rows = {};
    for (const s of plan.seats) {
      if (!s.mpId || byMp[s.mpId] !== v) continue;
      const key = `${s.side}-${s.row}`;
      (rows[key] ||= []).push(s.mpId);
    }
    return Object.keys(rows).sort().map((k) => rows[k]);
  };
  return [{ phase: 'yeas', rows: phase('yea') }, { phase: 'nays', rows: phase('nay') }];
}

/**
 * The 13 December confidence vote (week 28). Applies the result: the player's discipline (§7.5), missed-vote
 * blame (Leader −50 when the margin was the player's), the government's fate, flags and the log.
 */
export function confidenceVote(state, world, { voteId = 'V-1979-12-13', historical = null } = {}) {
  const p = state.player;
  const v = state.house.pendingVotes.find((x) => x.id === voteId) || { id: voteId, motion: "Bob Rae's subamendment to the budget motion", sponsor: 'opposition', confidence: true };
  // the delay case: a caucus speech or submission making it raises the PMO's chance to delay (default: no delay)
  const delayChance = Math.min(HOUSE.delayMax, (state.house.delayCase || 0) * 0.08);
  const delayed = !historical && rngFor(state, 'vote-delay').chance(delayChance);
  if (delayed) { state.house.deal.SC.delayBonus = 15; state.log.push({ week: state.week, type: 'vote_delayed' }); }
  dealScore(state, world);
  const playerVote = v.playerVote || null;
  const res = division(state, world, { id: voteId, title: v.motion, sponsor: 'opposition' }, { confidence: true, historical, playerVote, rngKey: 'confidence', pcAttendance: delayed ? 0.995 : null });
  res.delayed = delayed;
  res.dealScore = state.house.deal.SC.score;
  const mine = res.byMp[p.id];
  const ctr = objCounters(state);
  if (mine === 'absent') { p.votes.missed++; p.votes.confidenceMissed++; ctr.confidenceVotes.missed++; state.stats.votes.missed++; }
  else { p.votes.attended++; ctr.confidenceVotes.attended++; state.stats.votes.attended++; }
  // discipline (§7.5): abstaining on confidence Whip −40, Leader −40; voting against −100
  const line = 'nay';
  if (p.party === (state.government?.party || 'PC')) {
    if (mine === 'abstain') { applyDelta(state, { path: 'whip', amount: -40, reason: 'Abstained on a confidence vote', kind: 'event', noCurve: true }); applyDelta(state, { path: 'leader.loyalty', amount: -40, reason: 'Abstained on a confidence vote', kind: 'event', noCurve: true }); }
    if (mine === 'yea') { applyDelta(state, { path: 'whip', amount: -100, reason: 'Voted against the government on confidence', kind: 'event', noCurve: true }); applyDelta(state, { path: 'leader.loyalty', amount: -100, reason: 'Voted against the government on confidence', kind: 'event', noCurve: true }); }
    if (mine === line) { applyDelta(state, { path: 'whip', amount: 4, reason: 'In your seat for the vote', kind: 'event' }); }
    // the member who brought down the government: had the player voted with the line, would it have survived?
    const flip = mine === 'absent' || mine === 'abstain' ? 1 : mine === 'yea' ? 2 : 0;
    if (!res.survived && flip && res.margin - flip <= 0) {
      applyDelta(state, { path: 'leader.loyalty', amount: -50, reason: 'The member who brought down the government', kind: 'event', noCurve: true });
      (state.flags ||= {}).broughtDownGovernment = true;
      state.log.push({ week: state.week, type: 'brought_down_government' });
    }
  }
  if (!res.survived) {
    state.government.confidenceLost = true;
    state.flags.govt_defeated = true;
    state.divergence.govt = 0;
  } else {
    state.flags.govt_survived = true;
    state.divergence.govt = 1;
  }
  state.flags.december_vote_held = true;
  // SoCred members remember the deal
  if (res.socred === 'government') for (const id of state.house.deal.SC.brokers || []) addMemory(state, world, id, { what: 'kept the government alive on your terms', effect: 5, salience: 4, tags: ['deal'] });
  const rec = { id: voteId, week: state.week, title: v.motion, confidence: true, yeas: res.yeas, nays: res.nays, abstain: res.abstain, absent: res.absent, byParty: res.byParty, survived: res.survived, playerVote: mine, delayed, dealScore: res.dealScore, socred: res.socred };
  state.house.divisions.push(rec);
  state.house.pendingVotes = state.house.pendingVotes.filter((x) => x.id !== voteId);
  state.house.lastDivision = { ...rec, sequence: res.sequence };
  state.log.push({ week: state.week, type: 'confidence_vote', ref: voteId, yeas: res.yeas, nays: res.nays, survived: res.survived, playerVote: mine });
  return res;
}

/** An ordinary (non-confidence) division with the player's vote recorded (weekly business). */
export function routineDivision(state, world, vote) {
  const res = division(state, world, { id: vote.id, title: vote.motion, sponsor: vote.sponsor || 'government' }, { confidence: !!vote.confidence, playerVote: vote.playerVote || null, rngKey: 'routine' });
  const p = state.player;
  const mine = res.byMp[p.id];
  if (mine === 'absent') { p.votes.missed++; state.stats.votes.missed++; applyDelta(state, { path: 'whip', amount: -3, reason: 'Missed a recorded division', kind: 'system' }); }
  else { p.votes.attended++; state.stats.votes.attended++; }
  const line = vote.sponsor === 'opposition' ? 'nay' : 'yea';
  if (mine !== 'absent' && mine !== line) applyDelta(state, { path: 'whip', amount: mine === 'abstain' ? -10 : -20, reason: 'Broke the party line on a division', kind: 'event' });
  state.house.divisions.push({ id: vote.id, week: state.week, title: vote.motion, yeas: res.yeas, nays: res.nays, survived: res.survived, playerVote: mine, confidence: !!vote.confidence });
  state.house.pendingVotes = state.house.pendingVotes.filter((x) => x.id !== vote.id);
  return res;
}

// ------------------------------------------------------------------------------------------------ QP and S.O. 43
/**
 * This week's QP roster entry for the player (beginWeek step 6). A government backbencher gets a slot every 8–12
 * sitting weeks; the maiden question is guaranteed once in weeks 19–22.
 */
export function qpRoster(state, world) {
  const p = state.player;
  if (!isSitting(world, state.week)) return null;
  const [a, b] = HOUSE.maidenQuestionWeeks;
  let slot = false, maiden = false;
  if (!p.maiden.question && state.week >= a && state.week <= b) {
    const target = state.house.maidenQPWeek ||= a + rngFor(state, 'maiden-qp').int(0, b - a);
    slot = state.week >= target; maiden = slot;
  } else if (p.maiden.question) {
    const last = Math.max(0, ...(p.house.qpWeeks || []));
    const every = HOUSE.qpGovBackbenchEvery;
    const gap = every[0] + rngFor(state, 'qp-gap', last).int(0, every[1] - every[0]);
    slot = state.week - last >= gap;
  }
  if (!slot) return null;
  const minister = pickMinister(state, world);
  const entry = { week: state.week, maiden, ministerId: minister?.npcId || null, file: minister?.portfolio || 'the government', day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][rngFor(state, 'qp-day').int(0, 4)] };
  state.house.qpRoster[state.week] = entry;
  return entry;
}
function pickMinister(state, world) {
  const r = world.ridingById[state.player.ridingId];
  const file = Object.entries(state.player.fileMastery).sort((x, y) => y[1] - x[1])[0]?.[0];
  const ministry = (world.ministry || []).filter((m) => m.house !== 'Senate' && isActive(state, world, m.npcId));
  const byFile = ministry.find((m) => file && String(m.portfolio || '').toLowerCase().includes(file));
  return byFile || ministry.find((m) => m.prov === r.prov) || ministry[0] || null;
}
/** S.O. 43 is open to the player on any sitting week (one a week). */
export const so43Open = (state, world) => isSitting(world, state.week) && !Object.values(state.player.docs).some((d) => d.kind === 'so43' && d.week === state.week && d.status !== 'draft');

/** The heckle meter (0–100, cosmetic, D34) from a QP result. */
export function heckle(result = {}, { mood = 'lively' } = {}) {
  const H = HOUSE.heckle;
  let v = H.base + H.risk * (result.risk || 0);
  if (result.exchange_edge === 'player') v += H.edgePlayer;
  if (result.exchange_edge === 'minister') v += H.edgeMinister;
  if (result.speaker_intervention === 'order') v += H.order;
  if (result.speaker_intervention === 'withdraw') v += H.withdraw;
  if (result.clip_worthy) v += H.clip;
  if (mood === 'rowdy') v += H.rowdy;
  return clamp(Math.round(v), 0, 100);
}

// ------------------------------------------------------------------------------------------------ the chamber
/**
 * The seat plan (§9.5, D35): facing benches. The government sits to the Speaker's right: the ministry on the front
 * bench, then the backbenches by region; the opposition opposite, the Official Opposition first. Every MP has one
 * seat; vacant ridings have no seat. Rows hold up to 30.
 */
export function seatPlan(state, world) {
  const ms = members(state, world).filter((m) => !m.speaker);
  const gov = governmentSide(state);
  const ministers = new Set((world.ministry || []).map((m) => m.npcId));
  const leaders = new Set(Object.values(world.partyLeaders || {}));
  const order = (m) => (leaders.has(m.mpId) ? 0 : ministers.has(m.mpId) ? 1 : 2);
  const partyRank = Object.fromEntries(partyIds(state).map((k) => [k, -(state.parties[k].seats || 0)]));
  const gSide = ms.filter((m) => gov.has(m.party)).sort((a, b) => order(a) - order(b) || (a.ridingId < b.ridingId ? -1 : 1));
  const oSide = ms.filter((m) => !gov.has(m.party)).sort((a, b) => partyRank[a.party] - partyRank[b.party] || a.party.localeCompare(b.party) || order(a) - order(b) || (a.ridingId < b.ridingId ? -1 : 1));
  const seats = [];
  let seatNo = 1;
  const place = (list, side) => list.forEach((m, i) => seats.push({ seatNo: seatNo++, side, row: Math.floor(i / 30) + 1, col: (i % 30) + 1, mpId: m.mpId, party: m.party, isPlayer: m.mpId === state.player?.id }));
  place(gSide, 'government');
  place(oSide, 'opposition');
  const sp = members(state, world).find((m) => m.speaker);
  if (sp) seats.push({ seatNo: 0, side: 'speaker', row: 0, col: 0, mpId: sp.mpId, party: sp.party, isPlayer: false });
  return { seats, government: gSide.length, opposition: oSide.length, speaker: sp?.mpId || null };
}

/** Pending votes for the week (beginWeek step 6): the December subamendment and its budget in week 28. */
export function scheduleVotes(state, world) {
  if (state.week === 28 && !state.flags.december_vote_held && state.flags.budget_tabled !== false && !state.house.pendingVotes.some((v) => v.id === 'V-1979-12-13')) {
    state.house.pendingVotes.push({ id: 'V-1979-12-13', week: 28, deadline: 28, motion: "Bob Rae's NDP subamendment to the budget motion (non-confidence)", sponsor: 'opposition', confidence: true, line: 'nay', playerVote: null, setPiece: true });
  }
  if (isSitting(world, state.week) && state.week >= 20 && state.week % 2 === 0 && state.week !== 28) {
    const id = `V-${state.week}-routine`;
    if (!state.house.pendingVotes.some((v) => v.id === id)) state.house.pendingVotes.push({ id, week: state.week, deadline: state.week, motion: rngFor(state, 'routine-motion').pick(['Second reading of a government bill', 'An opposition motion on energy prices', 'Concurrence in a committee report', 'Supplementary estimates (B)']), sponsor: 'government', confidence: false, line: 'yea', playerVote: null });
  }
  return state.house.pendingVotes;
}

/** The live tally band for the December vote (exact only with a whip post, which M1a players do not have). */
export function tallyBand(state, world) {
  const score = dealScore(state, world);
  const sc = score >= HOUSE.socredDealBar ? 'leaning to the government' : 'abstaining';
  const cut = whipAbsenceCut(state);
  const expAbsent = round(136 * (1 - HOUSE.confidenceAttendancePC) * (1 - cut), 1);
  return { exact: false, text: `Créditistes ${sc}; expect about ${expAbsent} Tory absences`, dealScore: score, whipCut: round(cut, 2) };
}
