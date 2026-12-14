// The House (DESIGN §7.3, §7.5, §8; ARCH §3 house.js, §6.6): the QP roster (maiden question guaranteed in the first
// sitting month), S.O. 43 offers, divisions (attendance × whip compliance per MP, the SoCred Deal), the December
// confidence vote with its standing sequence, the chamber seat plan, and the cosmetic heckle meter.
import { homeBase } from './home.js';
import { im } from './issuemeta.js';
import { issueLive } from './issues.js';
import { ministersNow, pmNow, ministerFor } from './ministry.js';
import { voteCast, confidenceMover, fitAnchor } from './history.js';
import { HOUSE, SOCRED_DEAL } from './rules/balance.js';
import { rngFor, rngFrom } from './rng.js';
import { isSitting, qpDaysIn } from './time.js';
import { applyDelta } from './effects.js';
import { partyOf, partyIds } from './parties.js';
import { isActive, addMemory } from './npc.js';
import { objCounters, houseDutyShortfall, MISS_PER_SHORT_HOUR } from './activities.js';
import { clamp, round, lowerKeep } from './util.js';
import { oppositionAppetite } from './continuity.js';
import { outsideCaucus, noteVote, afterConfidence } from './party.js';
import { hashSeed } from './rng.js';
import { drawPaper, divisionNo } from './legislation.js';
import { governmentSeeksAccord, afterConfidenceVote } from './confidence.js';
const nameOf = (state, world, id) => (id === state.player?.id ? state.player.name : state.generated?.[id]?.name || world.npcs?.[id]?.name || null);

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

// ------------------------------------------------------------------------------------------------ the whip's line
/** The government's own vote on a motion: Yea on its own business, Nay on the opposition's. */
export const govLineOf = (vote) => ((vote?.sponsor || 'government') === 'opposition' ? 'nay' : 'yea');
const flipLine = (l) => (l === 'yea' ? 'nay' : l === 'nay' ? 'yea' : l);
/**
 * Where a party stands on a matter of confidence: 'government' (it keeps the government in office: an accord, the
 * Créditiste Deal), 'abstain' (its members stay in their seats), or 'opposition' (it votes to bring the government
 * down). The stance the party took when the vote went on the Order Paper wins; then a signed accord; then the
 * party's standing default (the Créditistes sit it out unless the Deal is made).
 */
export function confidenceStance(state, party, vote = null) {
  const gov = state.government?.party || 'PC';
  if (party === gov) return 'government';
  const set = vote?.stances?.[party];
  if (set) return set;
  if (state.house?.accords?.[party]?.status === 'signed') return 'government';
  if (party === 'SC') return (state.house?.deal?.SC?.score || 0) >= HOUSE.socredDealBar ? 'government' : 'abstain';
  return 'opposition';
}
/**
 * The whip's line on a vote, for the player (no `party`) or for any party. A government member gets the government's
 * line, the opposition the inverse; on a matter of confidence each opposition party votes its stance (above); a vote
 * the House leaves free, and every vote of a member outside any caucus (an independent, a suspended member), is
 * 'free'. Returns 'yea' | 'nay' | 'abstain' | 'free'. One source for the vote card, the whip's notices, the desk's
 * warnings, the division itself and the discipline that follows it.
 */
export function partyLine(state, vote, { party = null } = {}) {
  const forPlayer = party == null;
  const k = forPlayer ? state.player?.party : party;
  if (!vote || vote.free) return 'free';
  if (!k || k === 'OTH') return 'free';
  if (forPlayer && outsideCaucus(state)) return 'free';
  const gov = state.government?.party || 'PC';
  // a bill's own lines (legislation.js: the opposition parties that support it in principle); never the government's
  if (vote.lines?.[k] && k !== gov) return vote.lines[k];
  const gl = govLineOf(vote);
  if (k === gov) return gl;
  // a party always votes for its own motion: whatever its appetite for an election, it does not abstain on itself
  if (vote.confidence && vote.party && vote.party === k && vote.sponsor !== 'government') return flipLine(gl);
  if (vote.confidence) { const st = confidenceStance(state, k, vote); return st === 'government' ? gl : st === 'abstain' ? 'abstain' : flipLine(gl); }
  // the government's own business (its bills, its estimates): a party that keeps the government in office (an
  // accord, the Créditiste Deal) carries it, the Créditistes without a Deal sit on their hands, and the rest of the
  // opposition votes against it. An opposition motion has the whole opposition behind it.
  if (gl === 'yea') { const st = confidenceStance(state, k, null); if (st === 'government') return gl; if (st === 'abstain') return 'abstain'; }
  return flipLine(gl);
}

/** The line in words, as a whip says it: {short, long}. */
export function lineWords(line) {
  return { yea: { short: 'Yea', long: 'vote Yea' }, nay: { short: 'Nay', long: 'vote Nay' }, abstain: { short: 'Abstain', long: 'stay in your seat and abstain' }, free: { short: 'Free vote', long: 'vote as you see fit: no whip instructs you' } }[line] || { short: String(line || ''), long: String(line || '') };
}

// ------------------------------------------------------------------------------------------------ divisions
/**
 * A division. `motion.sponsor` is the moving side ('opposition' or 'government'); every party votes its line
 * (partyLine, with any `motion.stances` on confidence). Options:
 *  - confidence: true for a confidence vote (government attendance HOUSE.confidenceAttendancePC per MP, cut by whip hours)
 *  - historical: { absent: [mpId], socred: 'abstain' } forces the record (the replay test)
 *  - socred: 'abstain' | 'government' | 'opposition' | null (null: the Créditistes' stance as the party line has it)
 *  - playerVote: 'yea' | 'nay' | 'abstain' | 'absent' | null (null: the party line)
 * Returns {yeas, nays, abstain, absent, byParty, byMp, sequence, carried, survived, margin}.
 */
export function division(state, world, motion = {}, opts = {}) {
  const { confidence = true, historical = null, socred = null, playerVote = null, rngKey = 'division', pcAttendance = null, oppAttendance = null, oppBy = null } = opts;
  if (state.house?.deal?.SC) dealScore(state, world);
  const gov = governmentSide(state);
  const ms = members(state, world);
  const byMp = {};
  const absentSet = new Set(historical?.absent || []);
  const whipCut = whipAbsenceCut(state);
  const pAtt = pcAttendance ?? (confidence ? 1 - (1 - HOUSE.confidenceAttendancePC) * (1 - whipCut) : HOUSE.npcAttendanceBase);
  const oAtt = oppAttendance ?? (confidence ? HOUSE.confidenceAttendanceOpp : HOUSE.npcAttendanceBase);
  const sponsorYea = motion.sponsor !== 'government';
  // the question as each party's whip reads it; a forced Créditiste stance (the replay, the Deal) overrides theirs
  const scForce = historical?.socred || socred || null;
  const vote = { id: motion.id, sponsor: motion.sponsor || 'government', confidence, free: !!motion.free, lines: motion.lines || null, stances: { ...(motion.stances || {}), ...(scForce ? { SC: scForce } : {}) } };
  const lines = {};
  const lineOf = (party) => (lines[party] ??= partyLine(state, vote, { party }));
  const scMode = (() => { const l = lineOf('SC'); return l === 'abstain' ? 'abstain' : l === govLineOf(vote) ? 'government' : 'opposition'; })();
  const myLine = partyLine(state, vote);
  for (const m of ms) {
    if (m.speaker) { byMp[m.mpId] = 'speaker'; continue; }
    const isPlayer = m.mpId === state.player?.id;
    const onGov = gov.has(m.party);
    // vote by party line
    let line = lineOf(m.party);
    if (isPlayer) {
      // an independent (or a member suspended from caucus) has no line: a vote not declared is an abstention, and no
      // whip takes attendance
      const free = myLine === 'free';
      // a vote the member cast is a vote the member was there for: only an undeclared vote can be missed
      const miss = !playerVote && !historical && !free && rngFor(state, 'player-miss', motion.id || 'm').chance(MISS_PER_SHORT_HOUR * houseDutyShortfall(state, world));
      byMp[m.mpId] = miss ? 'absent' : (playerVote || (free ? 'abstain' : myLine));
      continue;
    }
    // a free vote: each member as they see it, most of them with their own side
    if (line === 'free' && m.party !== 'OTH') { const own = onGov ? govLineOf(vote) : flipLine(govLineOf(vote)); line = hashSeed(state.seed, 'free-vote', motion.id || 'm', m.mpId) % 100 < 70 ? own : flipLine(own); }
    // independents vote as they see it, each for themselves; those who sit in the player's group vote with the player
    if (m.party === 'OTH' && !historical) {
      const grp = (state.membership?.group || []).includes(m.mpId) && outsideCaucus(state) && ['yea', 'nay'].includes(playerVote);
      line = grp ? playerVote : hashSeed(state.seed, 'ind-vote', motion.id || 'm', m.mpId) % 100 < 45 ? (sponsorYea ? 'nay' : 'yea') : (sponsorYea ? 'yea' : 'nay');
    }
    if (m.party === 'OTH' && historical) line = sponsorYea ? 'yea' : 'nay';
    if (line === 'free') line = 'abstain';
    let present;
    if (historical) present = !absentSet.has(m.mpId);
    else {
      const base = onGov ? pAtt : (oppBy?.[m.party] ?? oAtt);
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
  const sequence = divisionSequence(state, world, byMp, { sponsor: motion.sponsor || 'government', moverId: motion.moverId || (motion.id === 'V-1979-12-13' ? 'npc_bob_rae' : null) });
  return { motion, yeas: tally.yea, nays: tally.nay, abstain: tally.abstain, absent: tally.absent, byParty, byMp, sequence, carried, survived, tie: tally.yea === tally.nay, margin: tally.yea - tally.nay, socred: scMode };
}

/** PC absence odds are cut 6% per whip/extra-duty hour across weeks 26–28 (cap 60%). */
export function whipAbsenceCut(state) {
  const h = [26, 27, 28].reduce((s, w) => s + (state.house.whipHours?.[w] || 0), 0);
  return Math.min(HOUSE.whipHourCap, h * HOUSE.whipHourAbsenceCut);
}

/** Standing order for the animation: yeas then nays, by bench rows (each voting MP exactly once). */
// How the Commons divides (Westminster, no lobbies): the members in favour rise in their places, the mover first,
// then the mover's side row by row from the front, then the other side; then those opposed, the same way, the
// side that opposes beginning with its front bench. Rows are numbered; never sorted as strings (facts review).
export function divisionSequence(state, world, byMp, { sponsor = 'government', moverId = null } = {}) {
  const plan = seatPlan(state, world);
  const opp = (side) => (side === 'government' ? 'opposition' : 'government');
  const phase = (v, firstSide, first) => {
    const rows = new Map();
    for (const s of plan.seats) {
      if (!s.mpId || s.side === 'speaker' || byMp[s.mpId] !== v || s.mpId === first) continue;
      const key = `${s.side}|${s.row}`;
      if (!rows.has(key)) rows.set(key, { side: s.side, row: s.row, ids: [] });
      rows.get(key).ids.push({ id: s.mpId, col: s.col ?? 0 });
    }
    const order = [...rows.values()].sort((a, b) => (a.side === b.side ? a.row - b.row : a.side === firstSide ? -1 : 1));
    const out = order.map((r) => r.ids.sort((a, b) => a.col - b.col).map((x) => x.id));
    if (first && byMp[first] === v) out.unshift([first]);
    return out;
  };
  const moverSide = sponsor === 'opposition' ? 'opposition' : 'government';
  return [{ phase: 'yeas', rows: phase('yea', moverSide, moverId) }, { phase: 'nays', rows: phase('nay', opp(moverSide), null) }];
}

/**
 * The 13 December confidence vote (week 28). Applies the result: the player's discipline (§7.5), missed-vote
 * blame (Leader −50 when the margin was the player's), the government's fate, flags and the log.
 */
export function confidenceVote(state, world, { voteId = 'V-1979-12-13', historical = null } = {}) {
  const p = state.player;
  let v = state.house.pendingVotes.find((x) => x.id === voteId);
  if (!v) {
    // no division was on the Order Paper under that name: the motion is whatever this House would really be voting on
    const mv = confidenceMover(state, world, state.flags.budget_tabled ? 'budget' : 'motion');
    const who = mv ? nameOf(state, world, mv.id) : null;
    v = { id: voteId, motion: state.flags.budget_tabled ? `${who ? `${who}'s` : 'The opposition\'s'} subamendment to the budget motion` : `${who ? `${who}'s` : 'An opposition'} motion of non-confidence in the government`, sponsor: 'opposition', confidence: true, moverId: mv?.id || null };
  }
  // the delay case: a caucus speech or submission making it raises the PMO's chance to delay (default: no delay)
  const delayChance = Math.min(HOUSE.delayMax, (state.house.delayCase || 0) * 0.08);
  const delayed = !historical && rngFor(state, 'vote-delay').chance(delayChance);
  if (delayed) { state.house.deal.SC.delayBonus = 15; state.log.push({ week: state.week, type: 'vote_delayed' }); }
  dealScore(state, world);
  const playerVote = v.playerVote || null;
  // owner feedback 7 Dec: not a replay of history. Each opposition party's appetite for an election (polls, a
  // leaderless party, a fresh mandate) sets how many of its members turn up; a government ahead in the polls
  // also finds the Créditistes easier to hold.
  // the government, about to lose, makes a last offer to a party that does not want an election (confidence.js)
  const accord = historical || voteId === 'V-1979-12-13' ? null : governmentSeeksAccord(state, world, v);
  const oppBy = historical ? null : oppositionAppetite(state, world, { legacy: voteId === 'V-1979-12-13' });
  const avg = state.polls?.latest?.avg || {};
  const gov = state.government?.party || 'PC';
  const rival = Math.max(0, ...Object.entries(avg).filter(([k]) => k !== gov).map(([, x]) => x));
  const scLean = !historical && (state.parliament || 31) === 31 && (dealScore(state, world) + Math.max(0, (avg[gov] || 0) - rival) * 2) >= HOUSE.socredDealBar ? 'government' : null;
  const res = division(state, world, { id: voteId, title: v.motion, sponsor: v.sponsor || 'opposition', moverId: v.moverId || null, stances: v.stances || null }, { confidence: true, historical, playerVote, rngKey: voteId === 'V-1979-12-13' ? 'confidence' : `confidence-${voteId}`, pcAttendance: delayed ? 0.995 : null, oppBy, socred: scLean });
  res.delayed = delayed;
  res.accord = accord || null;
  res.dealScore = state.house.deal.SC.score;
  const mine = res.byMp[p.id];
  const ctr = objCounters(state);
  if (mine === 'absent') { p.votes.missed++; p.votes.confidenceMissed++; ctr.confidenceVotes.missed++; state.stats.votes.missed++; }
  else { p.votes.attended++; ctr.confidenceVotes.attended++; state.stats.votes.attended++; }
  // the whip's file (discipline.js): a member who breaks the line on confidence has given grounds; an independent's
  // free vote may be the one that decides it (defection.afterConfidence). The line is the player's own party's
  // (partyLine): the government side sustains, each opposition party votes its stance.
  const myLine = partyLine(state, v);
  if (mine && !historical) {
    noteVote(state, world, { vote: v, mine, line: myLine, confidence: true });
    afterConfidence(state, world, { voteId, mine, yeas: res.yeas, nays: res.nays, survived: res.survived });
  }
  // discipline (§7.5): abstaining on confidence Whip −40, Leader −40; voting against −100
  const onGovSide = p.party === (state.government?.party || 'PC');
  const leads = state.parties?.[p.party]?.leaderId === p.id;
  if (myLine !== 'free' && mine && mine !== 'absent' && (!p.position || p.position === 'mp') && !leads) {
    const broke = mine !== myLine;
    const hard = broke && mine !== 'abstain' && myLine !== 'abstain';
    if (broke) {
      const why = onGovSide ? (hard ? 'Voted against the government on confidence' : 'Abstained on a confidence vote') : hard ? 'Voted against your party on confidence' : mine === 'abstain' ? 'Abstained against your party on confidence' : 'Broke your party\'s abstention on confidence';
      applyDelta(state, { path: 'whip', amount: hard ? -100 : -40, reason: why, kind: 'event', noCurve: true });
      applyDelta(state, { path: 'leader.loyalty', amount: hard ? -100 : -40, reason: why, kind: 'event', noCurve: true });
    } else applyDelta(state, { path: 'whip', amount: 4, reason: 'In your seat for the vote', kind: 'event' });
  }
  if (onGovSide) {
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
  const rec = { id: voteId, no: divisionNo(state) ?? undefined, week: state.week, day: v.day ?? undefined, title: v.motion, confidence: true, sponsor: v.sponsor || 'opposition', line: myLine === 'free' ? null : myLine, free: myLine === 'free' || undefined, stances: v.stances || undefined, kind: v.kind || undefined, short: v.short || undefined, text: v.text || undefined, party: v.party || undefined, supply: v.supply || undefined, accord: res.accord?.party || undefined, yeas: res.yeas, nays: res.nays, abstain: res.abstain, absent: res.absent, byParty: res.byParty, survived: res.survived, playerVote: mine, delayed, dealScore: res.dealScore, socred: res.socred };
  // the cast as this game has it (history.voteCast): the papers, the newscast and the vote-night screen tell it from this
  rec.cast = res.cast = voteCast(state, world, v, res);
  rec.moverId = rec.cast.moverId; rec.moverName = rec.cast.moverName;
  state.house.divisions.push(rec);
  state.house.pendingVotes = state.house.pendingVotes.filter((x) => x.id !== voteId);
  state.house.lastDivision = { ...rec, sequence: res.sequence };
  state.log.push({ week: state.week, type: 'confidence_vote', ref: voteId, yeas: res.yeas, nays: res.nays, survived: res.survived, playerVote: mine });
  afterConfidenceVote(state, world, v, res);
  return res;
}

/** An ordinary (non-confidence) division with the player's vote recorded (weekly business). */
export function routineDivision(state, world, vote) {
  const res = division(state, world, { id: vote.id, title: vote.motion, sponsor: vote.sponsor || 'government', stances: vote.stances || null, lines: vote.lines || null, free: !!vote.free }, { confidence: !!vote.confidence, playerVote: vote.playerVote || null, rngKey: 'routine' });
  const p = state.player;
  const seated = !p.position || p.position === 'mp';
  const mine = seated ? res.byMp[p.id] : null;
  if (!seated) { /* not in the House: no vote, no whip */ }
  else if (mine === 'absent') { p.votes.missed++; state.stats.votes.missed++; applyDelta(state, { path: 'whip', amount: -3, reason: 'Missed a recorded division', kind: 'system' }); }
  else { p.votes.attended++; state.stats.votes.attended++; }
  // the line the member was shown (partyLine): the same one the vote card, the whip's notice and the desk gave
  const line = partyLine(state, vote);
  const free = line === 'free';
  const leads = state.parties?.[p.party]?.leaderId === p.id;
  if (seated && !free && !leads && mine && mine !== 'absent' && mine !== line) { applyDelta(state, { path: 'whip', amount: mine === 'abstain' || line === 'abstain' ? -10 : -20, reason: 'Broke the party line on a division', kind: 'event' }); noteVote(state, world, { vote, mine, line, confidence: !!vote.confidence }); }
  state.house.divisions.push({ id: vote.id, no: divisionNo(state) ?? undefined, week: state.week, day: vote.day ?? undefined, title: vote.motion, short: vote.short || undefined, text: vote.text || undefined, titleFr: vote.titleFr || undefined, sponsor: vote.sponsor || 'government', line: free ? null : line, free: free || undefined, yeas: res.yeas, nays: res.nays, carried: res.carried, survived: res.survived, playerVote: mine, confidence: !!vote.confidence, byParty: res.byParty, bill: vote.bill || undefined, stage: vote.stage || undefined, kind: vote.kind || undefined, party: vote.party || undefined, issue: vote.issue || undefined });
  if (state.house.divisions.length > 400) state.house.divisions.splice(0, state.house.divisions.length - 400);
  state.house.pendingVotes = state.house.pendingVotes.filter((x) => x.id !== vote.id);
  return res;
}

// ------------------------------------------------------------------------------------------------ QP and S.O. 43
/**
 * This week's QP roster entry for the player (beginWeek step 6). A government backbencher gets a slot every 8–12
 * sitting weeks; the maiden question is guaranteed once in weeks 19–22.
 */
export function qpRoster(state, world, week = state.week) {
  const p = state.player;
  const R = (state.house.qpRoster ||= {});
  // the whip's list is drawn once: a week already on the paper keeps its slot (or its lack of one)
  if (R[week]) return R[week];
  if (!isSitting(world, week) || state.flags?.campaign || (p.position && p.position !== 'mp')) return null;
  const [a, b] = HOUSE.maidenQuestionWeeks;
  let slot = false, maiden = false;
  if (!p.maiden.question && week >= a && week <= b) {
    // the maiden question is guaranteed in the first sitting month; one slot at a time: a turn that has it this week
    // does not offer it again next week
    const target = state.house.maidenQPWeek ||= a + rngFrom(state.seed, a, 'maiden-qp').int(0, b - a);
    slot = week >= target && !(R[week - 1]?.maiden && week - 1 >= state.week);
    maiden = slot;
  } else {
    // after that month (or for a member who arrives later) the party's list: the first question put is still the maiden one
    const last = Math.max(0, ...(p.house.qpWeeks || []));
    // the parties share out the questions: an opposition backbencher is on the list every few weeks, a government
    // backbencher (whose questions are the friendly ones) every couple of months
    const gov = p.party === (state.government?.party || 'PC');
    const every = gov ? HOUSE.qpGovBackbenchEvery : HOUSE.qpOppBackbenchEvery || HOUSE.qpGovBackbenchEvery;
    let gap = every[0] + rngFrom(state.seed, week, 'qp-gap', last).int(0, every[1] - every[0]);
    // an independent has no party list to be on: the Speaker finds room when there is room (a recognised group does better)
    if (outsideCaucus(state)) gap = Math.round(gap * (state.membership?.groupRecognised ? 1.1 : 1.8));
    slot = week - last >= gap;
    // the first Question Period as an independent: the Speaker calls the new independent once, by courtesy
    if (state.membership?.status === 'independent' && !state.membership.firstQp) { slot = true; state.membership.firstQp = week; }
    maiden = slot && !p.maiden.question;
  }
  if (!slot) return null;
  const pickd = pickMinister(state, world, week);
  const minister = pickd?.m;
  const entry = { week, maiden, ministerId: minister?.npcId || null, file: pickd?.file || 'the government', day: (() => { const ds = qpDaysIn(world, week); const all = ds.length ? ds : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']; return all[rngFrom(state.seed, week, 'qp-day').int(0, all.length - 1)]; })() };
  R[week] = entry;
  const qw = (p.house.qpWeeks ||= []);
  if (!qw.includes(week)) { qw.push(week); if (qw.length > 24) qw.splice(0, qw.length - 24); }
  return entry;
}
// The question goes to the minister whose file it is: the player's own file first, then the week's live issue,
// and never the same minister twice running (player review: the same minister every time).
const FILE_WORDS = {
  transport: ['Transport'], agriculture: ['Agriculture', 'Wheat Board'], energy: ['Energy'], finance: ['Finance'], fisheries: ['Fisheries'],
  health: ['Health'], labour: ['Labour'], immigration: ['Immigration'], justice: ['Justice'], environment: ['Environment'], housing: ['Mortgage and Housing'],
  external: ['External Affairs'], defence: ['Defence'], indian: ['Indian Affairs'], communications: ['Communications'], trade: ['International Trade'], small_business: ['Small Businesses'],
  oil_pricing: ['Energy'], petro_can: ['Energy'], gas_tax: ['Finance'], mortgage_deductibility: ['Finance'], boat_people: ['Immigration'], embassy: ['External Affairs'],
  interest_rates: ['Finance'], budget: ['Finance'], unemployment: ['Employment'], referendum: ['Federal-Provincial'], unity: ['Federal-Provincial'],
};
const ISSUE_LABEL = { embassy: 'the Jerusalem embassy', boat_people: 'the Indochinese refugees', petro_can: 'Petro-Canada', mortgage_deductibility: 'the mortgage interest credit', oil_pricing: 'the price of oil', gas_tax: 'the 18-cent excise', referendum: 'the Quebec referendum', inflation_rates: 'interest rates', freedom_of_information: 'freedom of information', unemployment: 'unemployment', fisheries: 'the Atlantic fishery', west_alienation: 'the West' };
const FILE_LABEL = { 'Minister of Energy, Mines, and Resources': 'energy', 'Minister of Finance': 'the economy', 'Minister of Employment and Immigration': 'immigration and jobs', 'Secretary of State for External Affairs': 'foreign affairs' };
function pickMinister(state, world, week = state.week) {
  const r = { prov: homeBase(state, world).prov };
  // the ministry as it stands in this game (ministry.js), never the 1979 list taken on trust
  const ministry = ministersNow(state, world).filter((m) => m.house !== 'Senate' && m.title !== 'Prime Minister' && m.npcId !== state.player.id && isActive(state, world, m.npcId));
  if (!ministry.length) return null;
  const last = Object.values(state.house.qpRoster || {}).filter((x) => x.week < week).sort((a, b) => b.week - a.week)[0]?.ministerId;
  const holds = (m, key) => (FILE_WORDS[key] || (im(key)?.file ? [im(key).file] : null) || [key]).some((w) => (m.portfolios || [m.title || '']).some((p) => String(p).toLowerCase().includes(String(w).toLowerCase())));
  const keys = [...Object.entries(state.player.fileMastery || {}).sort((x, y) => y[1] - x[1]).map(([k]) => k), ...(world.issues || []).filter((i) => issueLive(state, i)).map((i) => i.id)];
  const rot = rngFrom(state.seed, week, 'qp-minister', week).int(0, 9);
  for (const key of rot % 3 === 0 ? keys.slice(1).concat(keys.slice(0, 1)) : keys) {
    const m = ministry.find((x) => holds(x, key) && x.npcId !== last);
    if (m) { const iss = (world.issues || []).find((i) => i.id === key); return { m, file: ISSUE_LABEL[key] || im(key)?.say || (iss ? iss.title.replace(/^The /, 'the ') : null) || FILE_LABEL[m.title] || String(key).replace(/_/g, ' ') }; }
  }
  const near = ministry.filter((m) => m.prov === r.prov && m.npcId !== last);
  const pool = near.length ? near : ministry.filter((m) => m.npcId !== last);
  const m = pool[rot % pool.length] || ministry[0];
  return { m, file: lowerKeep(String(m.title || '').replace(/^Minister (of|for|responsible for) /, '').replace(/^the /, '')) };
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
  const ministers = new Set(ministersNow(state, world).map((m) => m.npcId));
  const leaders = new Set(Object.values(state.parties || {}).map((x) => x.leaderId).filter(Boolean));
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

/** Pending votes for the week (beginWeek step 6): the week's Order Paper, and the December subamendment and its budget in week 28. */
export function scheduleVotes(state, world, week = state.week) {
  if (week === state.week && state.week === 28 && !state.flags.december_vote_held && state.flags.budget_tabled !== false && !state.house.pendingVotes.some((v) => v.confidence && v.week === 28)) {
    // the budget comes down this week and the House votes on it this week, so the division goes on the Order Paper
    // now, where the member can decide how to vote. The vote history remembers (Bob Rae's subamendment to John
    // Crosbie's budget) is that vote only while this is still that House: the same government, the same Minister of
    // Finance, the same mover in his seat. Otherwise it is the budget this game's minister brings down, and the
    // subamendment of whoever leads the attack on it now.
    const BUDGET = 'S-1979-12-11-budget';
    const def = (world.anchors || []).find((a) => a.id === BUDGET);
    const done = state.anchors?.[BUDGET];
    const fit = !done && def ? fitAnchor(state, world, def) : null;
    const coming = state.flags.budget_tabled === true || (!!fit?.ok && isSitting(world, state.week));
    const adapted = done ? !!done.adapted : !!fit?.anchor?.adapted;
    const rae = 'npc_bob_rae';
    const asHistory = coming && !adapted && (state.government?.party || 'PC') === 'PC' && pmNow(state) === world.partyLeaders?.PC && isActive(state, world, rae) && partyOf(state, world, rae) === 'NDP' && Object.values(state.ridings).some((r) => r.mp === rae);
    if (asHistory) state.house.pendingVotes.push({ id: 'V-1979-12-13', week: 28, deadline: 28, motion: "Bob Rae's NDP subamendment to the budget motion (non-confidence)", sponsor: 'opposition', confidence: true, line: 'nay', playerVote: null, setPiece: true, moverId: rae, day: 3 });
    else if (coming) {
      const mv = confidenceMover(state, world, 'budget'), who = mv ? nameOf(state, world, mv.id) : null;
      const fin = ministerFor(state, world, 'Finance');
      state.house.pendingVotes.push({ id: `V-w${state.week}-budget`, week: 28, deadline: 28, motion: `${who ? `${who}'s` : 'The opposition\'s'} subamendment to the motion on ${fin ? `${fin.name}'s budget` : 'the budget'} (non-confidence)`, sponsor: 'opposition', confidence: true, line: 'nay', playerVote: null, setPiece: true, moverId: mv?.id || null, day: 3 });
    }
  }
  // the week's Order Paper (legislation.js), drawn a turn ahead (owner: both weeks of a turn have House business the
  // player can act on): the government's bills by stage, the estimates in their season, the opposition's allotted days
  drawPaper(state, world, week);
  return state.house.pendingVotes;
}

/** The live tally band for the December vote (exact only with a whip post, which M1a players do not have). */
export function tallyBand(state, world) {
  const score = dealScore(state, world);
  const sc = score >= HOUSE.socredDealBar ? 'leaning to the government' : 'abstaining';
  const cut = whipAbsenceCut(state);
  // members are whole people: a count, not a decimal (player review: "about 2.7 Tory absences")
  const expAbsent = Math.max(0, Math.round(136 * (1 - HOUSE.confidenceAttendancePC) * (1 - cut)));
  return { exact: false, text: `Créditistes ${sc}; expect ${expAbsent === 0 ? 'no' : expAbsent === 1 ? 'one' : `about ${expAbsent}`} Tory absence${expAbsent === 1 ? '' : 's'}`, dealScore: score, whipCut: round(cut, 2) };
}
