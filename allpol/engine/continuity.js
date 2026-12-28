// Continuity (owner feedback 7 Dec): the game never ends at an election call or a government defeat. Elections are
// run when they fall due and play continues into new Parliaments; minority governments face fresh confidence
// tests; parties choose new leaders in races the player can join or shape; members (the player included) cross the
// floor; and a retired or dead character hands the same world on to a new one.
import { endCharacter } from './obituary.js';
import { rngFor } from './rng.js';
import { applyDelta } from './effects.js';
import { generalElection } from './seats.js';
import { generalReport, tickCampaign, tickByElections } from './elections.js';
import { partyOf, partyIds, recountSeats, proposeMerger, ratifyMerger, regionOfProv } from './parties.js';
import { generateNpc, isActive, dyn, bornNow, tickLifecycle, retireAtDissolution, freshRoleOk, ageOf } from './npc.js';
import { clamp, round, distance } from './util.js';
import { raceWeek, conventionSpeech, tickNomination } from './live.js';
import { logLive } from './liverecord.js';
import { tickParty } from './party.js';
import { leaveParty } from './membership.js';
import { npcMoves } from './defection.js';
import { tickConventions, onElectionCalled, onRaceOpened } from './convfloor.js';
import { raceSupport } from './recordplay.js';
import { dissolveBills, newSession } from './legislation.js';
import { confidenceBusiness, appetite, tickConfidence, accordsOf, endAccord } from './confidence.js';
import { CONFIDENCE } from './rules/balance.js';
import { place } from './steps.js';

const PARTY_NAMES = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit', OTH: 'Independent' };
const pname = (state, id) => state.parties?.[id]?.name || PARTY_NAMES[id] || id;
const padj = (state, id) => PARTY_NAMES[id] && id !== 'OTH' ? PARTY_NAMES[id] : String(state.parties?.[id]?.name || id).replace(/\s+Party( of Canada)?$/i, '');
const nameOf = (state, world, id) => (id === state.player?.id ? state.player.name : state.generated?.[id]?.name || world.npcs?.[id]?.name || id);
const wire = (state, text) => (state.continuityWire ||= []).push({ week: state.week, text });

// ------------------------------------------------------------------------------------------------ elections
/** Dissolution: the campaign runs `weeks` weeks (a 1979-style 9-10 week writ). */
export function callElection(state, world, { cause = 'defeat', weeks = 10 } = {}) {
  if (state.electionDue && state.electionDue.week > state.week) return state.electionDue;
  state.electionDue = { week: state.week + weeks, cause, calledWeek: state.week };
  state.flags.campaign = true;
  state.flags.election_called = true;
  // the weeks Parliament stands dissolved (the writ and the weeks before the new House meets): no sittings, no QP
  ((state.house ||= {}).dissolutions ||= []).push({ from: state.week, to: state.week + weeks + 3 });
  if (state.house.dissolutions.length > 12) state.house.dissolutions.splice(0, state.house.dissolutions.length - 12);
  // Parliament is dissolved: the business on the Order Paper for the weeks to come dies with it
  state.house.pendingVotes = (state.house.pendingVotes || []).filter((v) => v.week <= state.week);
  for (const w of Object.keys(state.house.qpRoster || {})) if (+w > state.week) delete state.house.qpRoster[w];
  dissolveBills(state);   // every bill not yet law dies on the Order Paper
  state.log.push({ week: state.week, type: 'election_called', cause, week_due: state.electionDue.week });
  wire(state, `Parliament is dissolved. Canadians vote in ${weeks} weeks.`);
  // a party with no settled leader does not fight an election under the one who is going: the convention is brought
  // forward so that whoever wins leads the campaign, and takes office at once if the party wins
  for (const race of (state.races || []).filter((r) => r.status === 'open')) hurryRace(state, world, race);
  onElectionCalled(state, world);   // a party convention that would fall in the campaign is put back
  // members decide at the dissolution whether to run again (npc.retireAtDissolution): their seats are open seats
  const going = retireAtDissolution(state, world);
  if (going.length) wire(state, `${going.length === 1 ? 'One member is' : `${going.length} members are`} not running again${going.length ? `, among them ${going.slice(0, 4).map((id) => nameOf(state, world, id)).join(', ')}` : ''}.`);
  return state.electionDue;
}

/** The government's own timing: a majority goes to the country near the end of its mandate; a minority sooner. */
function maybeGovernmentCallsElection(state, world) {
  const g = state.government;
  if (!g || state.electionDue || state.flags.campaign || g.caretaker) return;   // a caretaker Prime Minister advises no election
  const since = state.lastElectionWeek ?? 0;
  const age = state.week - since;
  const avg = state.polls?.latest?.avg || {};
  const lead = (avg[g.party] || 0) - Math.max(...Object.entries(avg).filter(([k]) => k !== g.party).map(([, v]) => v), 0);
  const rng = rngFor(state, 'snap-election', state.week);
  if (age >= CONFIDENCE.mandateWeeks) return callElection(state, world, { cause: 'mandate' });   // five years is the limit (and the campaign runs inside it)
  if (age >= 180 && rng.chance(0.03 + Math.max(0, lead) * 0.004)) return callElection(state, world, { cause: 'timing' });
  if (g.minority && age >= 40 && lead > 8 && rng.chance(0.04)) return callElection(state, world, { cause: 'snap' });
}

/** Called once a week from resolveWeek. Returns the election result when one was held this week. */
export function tickElections(state, world) {
  // a government beaten on confidence asks for a dissolution; soon after an election the Governor General may instead
  // ask the second party whether it can command the House
  if (state.flags.govt_defeated && !state.electionDue && !state.flags.campaign && !invitation(state, world)) callElection(state, world, { cause: 'defeat', weeks: state.week >= 28 && state.week <= 29 ? 38 - state.week : 10 });
  maybeGovernmentCallsElection(state, world);
  const due = state.electionDue;
  if (!due || state.week < due.week) return null;
  const p = state.player;
  const oldGov = state.government?.party;
  const oldSeats = Object.fromEntries(partyIds(state).map((k) => [k, state.parties[k].seats || 0]));
  const extraPts = place(6, state, world);   // what the campaign was worth at home (steps.js; nothing under the old rules)
  const wasMp = !p.position || p.position === 'mp';
  if (wasMp || p.position === 'candidate') p.candidateLost = false;
  const full = generalElection(state, world, { seedKey: `election-w${state.week}`, extraPts });
  const report = generalReport(state, world, full, { prevSeats: oldSeats, oldGov });
  const { byRiding, prev, ...res } = full; void byRiding; void prev;
  for (const [rid, be] of Object.entries(state.house.byElections || {})) if (be.status !== 'held') delete state.house.byElections[rid]; // the general election fills every vacancy
  state.campaign = null;
  state.flags.election_1980_held = state.flags.election_1980_held || state.week <= 40;
  state.electionDue = null;
  state.flags.campaign = false;
  state.flags.govt_defeated = false;
  state.flags.election_called = false;
  state.lastElectionWeek = state.week;
  state.parliament = (state.parliament || 31) + 1;
  state.house.pendingVotes = state.house.pendingVotes.filter((v) => !v.confidence);
  // the player's fate is never an ending: a beaten member is a candidate for the next time
  const night = report.mine ? { winner: report.mine.winner, margin: report.mine.margin, mp: report.mine.ballot?.[0]?.name || null } : null;
  if (wasMp && !res.playerWon) { p.position = 'candidate'; p.candidateLost = false; p.contest = { kind: 'general', ridingId: p.ridingId, nominated: true, stayed: true, againstParty: night?.winner || null }; }
  // a candidate who was not a member before: beaten, never stranded (elections.afterLossOptions: here again, another
  // riding, or back to the old work)
  else if (p.position === 'candidate' && p.candidateLost) { p.candidateLost = false; p.contest = { ...(p.contest || {}), kind: 'lost', election: 'general', ridingId: p.ridingId, heldWeek: state.week, result: night, from: p.contest?.from || p.formerPosition || null }; }
  place(7, state, world, { result: full });   // the seat, the posts and the rivals follow it
  // the government: the largest party's leader
  const g = state.government;
  // a party that wins while it is still choosing its leader settles it that night: the delegates' choice, not the
  // leader who is going, drives to Rideau Hall
  const unsettled = activeRace(state, g.party);
  if (unsettled && (g.party !== oldGov || state.parties[g.party].leaderId !== g.pm || (state.parties[g.party].formerLeaders || []).includes(g.pm))) { unsettled.conventionWeek = state.week; unsettled.hurried = state.week; convention(state, world, unsettled); }
  g.pm = state.parties[g.party]?.leaderId || g.pm || null;
  g.confidenceLost = false;
  syncPrimeMinister(state, world, { cause: 'election' });
  state.house.nextConfidenceWeek = g.minority ? state.week + rngFor(state, 'conf-gap', state.week).int(...CONFIDENCE.gapAfterElection) : null;
  for (const k of Object.keys(accordsOf(state))) endAccord(state, world, k, 'ended');
  // leaders who lose pay for it: their parties open races
  // (never the party that has just formed the government, however many seats it gave up: its leader is Prime
  // Minister tonight). Power lost is a 'defeat'; a party that only lost ground has 'losses'.
  for (const k of partyIds(state, { includeOther: false })) {
    if (k === g.party) continue;
    const ousted = k === oldGov && g.party !== oldGov;
    const lost = (state.parties[k].seats || 0) < (oldSeats[k] || 0) - 5 || ousted;
    if (lost && !activeRace(state, k) && rngFor(state, 'leader-quits', state.week, k).chance(ousted ? 0.7 : 0.45)) openRace(state, world, k, { cause: ousted ? 'defeat' : 'losses' });
  }
  wire(state, `${pname(state, g.party)} ${g.minority ? 'minority' : 'majority'}: ${Object.entries(res.seats).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')}.`);
  return { ...res, parliament: state.parliament, headline: report.headline };
}

/**
 * A minority faces the House's confidence on Parliament's own calendar (confidence.js): the Throne Speech, the budget,
 * the estimates, and the opposition's motions once the cooling-off after the last test is over.
 */
export function scheduleConfidence(state, world, week = state.week) {
  return confidenceBusiness(state, world, week);
}

/**
 * How badly each opposition party wants an election (owner: outcomes follow play, not history): the polls against
 * the government, a party with no settled leader, money and fatigue. Returns per-party attendance on confidence.
 */
export function oppositionAppetite(state, world, { legacy = false } = {}) {
  const avg = state.polls?.latest?.avg || {};
  const gov = state.government?.party || 'PC';
  const out = {};
  for (const k of partyIds(state)) {
    if (k === gov) continue;
    if (legacy) {
      // the December 1979 vote keeps the attendance its set piece was tuned on
      const lead = (avg[k] || 0) - (avg[gov] || 0);
      let a = 0.95 + 0.004 * lead;
      if (activeRace(state, k) || state.flags[`${k.toLowerCase()}_leadership_open`]) a -= 0.04;
      if (state.lastElectionWeek != null && state.week - state.lastElectionWeek < 30) a -= 0.05;
      out[k] = clamp(round(a, 3), 0.7, 1);
      continue;
    }
    // the stance (vote it down, or sit it out) is the party's decision (confidence.appetite); how many turn up follows
    // how badly it wants the election
    out[k] = k === 'OTH' ? 0.94 : clamp(round(0.95 + 0.05 * appetite(state, world, k).score, 3), 0.9, 1);
  }
  return out;
}

/**
 * The Governor General's discretion (King-Byng, 1926): a government beaten on confidence within a year of an election
 * may be refused its dissolution if the second party, with a leader in place, can command the House with the others'
 * forbearance. That party forms a minority government in the same Parliament, and meets the House with a Throne Speech.
 */
export function invitation(state, world) {
  const g = state.government;
  if (!g || (state.parliament || 31) <= 31 || state.lastElectionWeek == null) return null;
  if (state.week - state.lastElectionWeek >= CONFIDENCE.inviteWithin || g.invited?.week >= state.lastElectionWeek) return null;
  const old = g.party, seats = (k) => state.parties[k]?.seats || 0;
  const opp = partyIds(state, { includeOther: false }).filter((k) => k !== old && seats(k) > 0).sort((a, b) => seats(b) - seats(a));
  const k2 = opp[0];
  const leader = k2 && state.parties[k2].leaderId;
  if (!k2 || !leader || activeRace(state, k2) || leader === state.player?.id && state.player.position !== 'mp') return null;
  if (!Object.values(state.ridings || {}).some((r) => r.mp === leader)) return null;
  // the others would let it govern if an election is the last thing they want
  const friends = opp.slice(1).filter((k) => appetite(state, world, k).score < 0.3).reduce((t, k) => t + seats(k), 0);
  if (seats(k2) + friends <= seats(old)) return null;
  if (!rngFor(state, 'invitation', state.week).chance(CONFIDENCE.inviteChance)) return null;
  const oldPm = g.pm;
  const months = Math.max(1, Math.round((state.week - state.lastElectionWeek) / 4.33));
  g.party = k2; g.pm = leader; g.minority = true; g.since = state.date; g.confidenceLost = false; g.reshuffled = true;
  g.invited = { week: state.week, from: old, prevPm: oldPm };
  state.flags.govt_defeated = false;
  state.divergence.govt = 1;
  // the old government's business dies on prorogation; the new one opens a session with its own Speech
  state.house.pendingVotes = (state.house.pendingVotes || []).filter((v) => v.week <= state.week && !v.confidence);
  for (const w of Object.keys(state.house.qpRoster || {})) if (+w > state.week) delete state.house.qpRoster[w];
  newSession(state, world);
  for (const k of Object.keys(accordsOf(state))) endAccord(state, world, k, 'ended');
  state.house.nextConfidenceWeek = state.week + rngFor(state, 'conf-gap-invited', state.week).int(10, 18);
  const p = state.player;
  if (p.party === old && (p.posts || []).some((x) => x.post === 'parl_secretary')) { p.posts = p.posts.filter((x) => x.post !== 'parl_secretary'); wire(state, `${p.name} is no longer a parliamentary secretary: the ministry has gone.`); }
  state.log.push({ week: state.week, type: 'invitation', party: k2, pm: leader, from: old, prevPm: oldPm });
  wire(state, `The Governor General declines ${nameOf(state, world, oldPm)}'s request for a dissolution, ${months} month${months === 1 ? '' : 's'} after the election, and sends for ${nameOf(state, world, leader)}, who says the ${padj(state, k2)} party can command the confidence of the House. There will be no election: a new ministry meets the House with a Speech from the Throne.`);
  syncPrimeMinister(state, world, { cause: 'invitation' });
  return g.invited;
}

// ------------------------------------------------------------------------------------------------ leadership races
/** With an election on, a leadership convention is held well before polling day (never later than three weeks before). */
function hurryRace(state, world, race) {
  const due = state.electionDue;
  if (!due || due.week <= state.week) return false;
  const by = Math.max(state.week + 1, Math.min(state.week + 4, due.week - 3));
  if (race.conventionWeek <= by) return false;
  race.conventionWeek = by; race.hurried = state.week;
  const n = by - state.week;
  wire(state, `With the country voting in ${due.week - state.week} weeks, the ${padj(state, race.party)} party brings its leadership convention forward: the delegates choose ${n <= 1 ? 'next week' : `in ${n} weeks`}, and the winner leads the campaign.`);
  return true;
}

// ------------------------------------------------------------------------------------------------ the Prime Minister's office
/**
 * The Prime Minister's office follows the leadership as it actually stands. Whoever leads the governing party is sworn
 * at Rideau Hall the week it becomes true: after an election, after a convention, after a death or a departure. The one
 * exception is a Prime Minister in office whose party is choosing a successor: that one stays (as a caretaker if the
 * party voted them out) until the convention, and hands over the same week. Returns the swearing-in, if there was one.
 */
export function syncPrimeMinister(state, world, { cause = null } = {}) {
  const g = state.government;
  if (!g) return null;
  const P = state.parties?.[g.party];
  if (!P) return null;
  if (g.swornPm === undefined) { g.swornPm = g.pm || P.leaderId || null; g.swornParty = g.party; g.pm = g.swornPm; return null; }   // a game begun before the record was kept
  const p = state.player;
  const serving = (id) => !!id && (id === p.id ? p.party === g.party && p.position !== 'media' : isActive(state, world, id) && partyOf(state, world, id) === g.party);
  const race = activeRace(state, g.party);
  let rightful = serving(P.leaderId) ? P.leaderId : null;
  // in office already, same government, successor not yet chosen: stays until the convention
  if (race && g.swornParty === g.party && serving(g.swornPm)) rightful = g.swornPm;
  if (!rightful) {
    // nobody holds the office (a death, a departure): the caucus names one of its own that day, who serves until the party has chosen
    const running = new Set((race?.candidates || []).map((c) => c.id));
    const prof = (id) => (state.generated?.[id]?.stats || world.npcs?.[id]?.stats || {}).profile || 0;
    const pool = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && !running.has(id) && !(P.formerLeaders || []).includes(id) && serving(id)).sort((a, b) => freshRoleOk(state, world, b) - freshRoleOk(state, world, a) || prof(b) - prof(a) || (a < b ? -1 : 1));
    rightful = pool[0] || null;
    if (!rightful) return null;
    if (!race && !state.flags.campaign) openRace(state, world, g.party, { cause: 'vacancy' });
    P.leaderId = rightful; P.interimLeaderId = rightful; P.leaderSince = state.week;
    cause = cause || 'vacancy';
  }
  g.pm = rightful;
  if (g.swornPm === rightful && g.swornParty === g.party) return null;
  const prev = g.swornPm, prevParty = g.swornParty;
  const interim = P.interimLeaderId === rightful;
  const why = cause || (prevParty !== g.party ? 'election' : interim ? 'vacancy' : 'leadership');
  g.swornPm = rightful; g.swornParty = g.party; g.pmSince = state.week;
  if (g.caretaker) delete g.caretaker;
  const rec = { week: state.week, pm: rightful, prev: prev || null, party: g.party, prevParty: prevParty || null, cause: why, interim, minority: !!g.minority, seats: P.seats || 0 };
  (g.swearings ||= []).push(rec);
  if (g.swearings.length > 6) g.swearings.splice(0, g.swearings.length - 6);
  state.log.push({ week: state.week, type: 'sworn_in', pm: rightful, party: g.party, cause: why });
  const who = nameOf(state, world, rightful), was = prev && prev !== rightful ? nameOf(state, world, prev) : null;
  wire(state, `${who} is sworn in as Prime Minister at Rideau Hall${interim ? `, to serve until the ${padj(state, g.party)} party has chosen a leader` : why === 'election' ? `, at the head of a ${padj(state, g.party)} ${g.minority ? 'minority' : 'majority'}` : ''}${was ? `; ${was} ${why === 'election' ? 'resigned the office that morning' : 'has handed over the seals'}` : ''}.`);
  if (rightful === p.id) {
    applyDelta(state, { path: 'profile', amount: 20, reason: 'Sworn in as Prime Minister', kind: 'event', noCurve: true });
    logLive(state, { kind: 'office', won: true, what: 'was sworn in as Prime Minister at Rideau Hall', how: why === 'election' ? `The ${padj(state, g.party)} party won ${rec.seats} seats${g.minority ? ', short of a majority' : ''}.` : why === 'invitation' ? `The government of the day was beaten in the House, and the Governor General sent for you rather than dissolve Parliament.` : `The ${padj(state, g.party)} party was already in office, and its new leader took the Prime Minister's oath the week of the convention.` });
  }
  return rec;
}

export const activeRace = (state, party) => (state.races || []).find((r) => r.party === party && r.status === 'open') || null;

function realContenders(state, world, party, n) {
  const leader = state.parties[party]?.leaderId;
  // a leader who has stepped down stays stepped down (owner feedback 7 Dec): no former leader comes back for the crown
  const former = new Set([...(state.parties[party]?.formerLeaders || []), ...Object.keys(state.npcs || {}).filter((id) => state.npcs[id]?.leaderEmeritus)]);
  // real people take no new leadership roles ten years after 1979 or past seventy (npc.freshRoleOk): the game's own cast takes over
  return Object.values(world.npcs || {}).filter((x) => x.real && x.party === party && x.id !== leader && !former.has(x.id) && x.ridingId && state.ridings[x.ridingId]?.mp === x.id && isActive(state, world, x.id) && freshRoleOk(state, world, x.id))
    .sort((a, b) => (b.stats?.profile || 0) - (a.stats?.profile || 0)).slice(0, n);
}

/** Open a leadership race: a convention in 14-20 weeks; one established name and two or three new faces. */
export function openRace(state, world, party, { cause = 'resignation', weeks = null } = {}) {
  if (!state.parties[party] || activeRace(state, party)) return null;
  const rng = rngFor(state, 'race', party, state.week);
  const region = () => rng.pick(['Ontario', 'Quebec', 'Atlantic', 'Prairies', 'BC']);
  const cands = [];
  // the first race in a party has two established names; later ones belong more and more to new faces
  const nth = (state.races || []).filter((r) => r.party === party).length + (state.archive?.races || []).filter((r) => r.party === party).length;
  // over the years the established names count for less and the new faces for more (batch 9); nobody past seventy runs
  const yrs = Math.max(0, +String(state.date).slice(0, 4) - 1979);
  const oldW = clamp(1 - yrs / 22, 0.3, 1), newB = Math.min(9, yrs * 0.45);
  for (const x of realContenders(state, world, party, nth === 0 ? 2 : 1).filter((x) => (ageOf(state, world, x.id) || 0) <= 70)) cands.push({ id: x.id, support: ((nth === 0 ? 18 : 15) + (x.stats?.profile || 30) / 6) * oldW });
  // the leader who is going is out of it for good
  const going = state.parties[party].leaderId;
  if (going) { const fl = (state.parties[party].formerLeaders ||= []); if (!fl.includes(going)) fl.push(going); }
  const nNew = rng.int(2, 3) + (nth > 0 ? 1 : 0);
  for (let i = 0; i < nNew; i++) {
    const reg = region();
    const id = generateNpc(state, world, { role: 'leadership_candidate', kind: 'mp', region: reg, lang: reg === 'Quebec' ? 'fr' : 'en', party, tier: 'S', born: bornNow(state, rng, 36, 58) });
    const g = state.generated[id];
    g.stats.profile = rng.int(25, 55); g.stats.debate = rng.int(50, 85); g.stats.organization = rng.int(45, 85); g.stats.media = rng.int(45, 80);
    g.rising = true;
    cands.push({ id, support: 14 + rng.int(0, 14) + newB });
  }
  const race = { id: `race_${party}_${state.week}`, party, cause, openedWeek: state.week, conventionWeek: state.week + (weeks || rng.int(14, 20)), status: 'open', candidates: cands, endorsements: {}, ballots: [], winner: null };
  (state.races ||= []).push(race);
  if (state.flags.campaign) hurryRace(state, world, race);
  state.parties[party].leadershipOpen = true;
  state.log.push({ week: state.week, type: 'race_opened', party, cause });
  wire(state, `The ${pname(state, party)} leadership is open: ${cands.map((c) => nameOf(state, world, c.id)).join(', ')} are in.`);
  onRaceOpened(state, world, race);   // the policy convention waits for the new leader
  return race;
}

/** The player declares (an MP or Senator of the party, with some standing in caucus). */
export function enterRace(state, world, party = state.player.party) {
  const p = state.player, race = activeRace(state, party);
  if (!race) return { ok: false, error: 'No race is open in your party.' };
  if (p.party !== party) return { ok: false, error: 'You can only run for your own party\'s leadership.' };
  if (p.position === 'media') return { ok: false, error: 'The Gallery covers leadership races; it does not run in them.' };
  if (race.candidates.some((c) => c.id === p.id)) return { ok: false, error: 'You are already a candidate.' };
  if (state.week > race.conventionWeek - 3) return { ok: false, error: 'Nominations have closed.' };
  if ((p.meters.caucus || 0) < 35) return { ok: false, error: 'You need more friends in caucus first (Caucus 35).' };
  // a record brings delegates: the province once led, the people who will sign them up
  const rs = raceSupport(state, world);
  race.candidates.push({ id: p.id, support: 6 + (p.meters.caucus - 35) / 3 + (p.meters.profile || 0) / 8 + rs.bonus });
  if (rs.line) wire(state, rs.line);
  applyDelta(state, { path: 'stress', amount: 8, reason: 'Running for the leadership', kind: 'event' });
  state.log.push({ week: state.week, type: 'race_entered', party });
  logLive(state, { kind: 'race', what: `entered the race for the ${pname(state, party)} leadership` });
  return { ok: true };
}

/** The player endorses a candidate: delegates follow a member with friends in caucus. */
export function endorse(state, world, candidateId) {
  const p = state.player, race = activeRace(state, p.party);
  if (!race) return { ok: false, error: 'No race is open in your party.' };
  if (p.position === 'media') return { ok: false, error: 'A Gallery reporter endorses no one. Cover the race instead.' };
  const c = race.candidates.find((x) => x.id === candidateId);
  if (!c) return { ok: false, error: 'Not a candidate.' };
  if (race.endorsements[p.id]) return { ok: false, error: 'You have already endorsed.' };
  race.endorsements[p.id] = candidateId;
  c.support += 1.5 + (p.meters.caucus || 0) / 25 + (p.meters.profile || 0) / 40;
  state.log.push({ week: state.week, type: 'endorsed', ref: candidateId });
  logLive(state, { kind: 'race', vs: nameOf(state, world, candidateId), what: `endorsed ${nameOf(state, world, candidateId)} for the ${pname(state, p.party)} leadership` });
  return { ok: true, boost: round(c.support, 1) };
}

/** A weekly tick: momentum and the convention, ballot by ballot. Returns news lines. */
export function tickRaces(state, world) {
  const out = [];
  for (const race of (state.races || []).filter((r) => r.status === 'open')) {
    const rng = rngFor(state, 'race-tick', race.id, state.week);
    raceWeek(state, world, race);
    for (const c of race.candidates) {
      const st = c.id === state.player.id ? { debate: 50 + (state.player.attrs?.oratory || 3) * 6, organization: 50 + (state.player.association?.health || 50) / 5, media: 40 + (state.player.meters.press || 30) / 3 } : (state.generated?.[c.id]?.stats || world.npcs?.[c.id]?.stats || {});
      const skill = ((st.debate || 50) + (st.organization || 50) + (st.media || 50)) / 150;
      c.support = Math.max(1, c.support + rng.normal(0.3 * (skill - 0.5) * 4, 1.2));
    }
    if (state.week >= race.conventionWeek) out.push(convention(state, world, race));
  }
  // leaders are reviewed by the members at the party's policy convention, every two years (conventions.js): the
  // delegates' secret ballot, not a quarterly roll, decides whether a leader goes
  return out;
}

function convention(state, world, race) {
  const rng = rngFor(state, 'convention', race.id);
  let alive = race.candidates.map((c) => ({ ...c }));
  const D = state.parties[race.party]?.delegates || 3000;
  conventionSpeech(state, world, race, alive);
  for (let b = 1; b <= 6; b++) {
    const tot = alive.reduce((s, c) => s + c.support, 0);
    const shares = alive.map((c) => ({ id: c.id, share: clamp(c.support / tot + rng.normal(0, 0.02), 0.005, 1) }));
    const t2 = shares.reduce((s, x) => s + x.share, 0);
    for (const x of shares) { x.share = round((x.share / t2) * 100, 1); x.votes = Math.round((x.share / 100) * D); }
    shares.sort((a, b2) => b2.share - a.share);
    const rec = { ballot: b, results: shares };
    race.ballots.push(rec);
    if (shares[0].share > 50 || alive.length <= 2) { race.winner = shares[0].id; break; }
    // the last candidate is dropped; their delegates are free (a candidate can walk to a rival and take most with them)
    const last = shares[shares.length - 1].id;
    const lost = alive.find((c) => c.id === last);
    alive = alive.filter((c) => c.id !== last);
    const walk = last === state.player.id && alive.some((c) => c.id === race.plan?.ifOut) ? race.plan.ifOut : null;
    let best = null, bestAmt = -1;
    for (const c of alive) {
      const amt = walk ? (c.id === walk ? lost.support * 0.75 : lost.support * 0.25 / Math.max(1, alive.length - 1)) : lost.support / alive.length * (0.6 + rng.next() * 0.8) * (1 + (c.second || 0));
      c.support += amt;
      if (amt > bestAmt) { bestAmt = amt; best = c.id; }
    }
    rec.dropped = last; rec.to = best;
    if (walk) rec.note = `${nameOf(state, world, last)} walks across the floor to ${nameOf(state, world, walk)}'s box, and most of the delegation follows.`;
  }
  race.status = 'decided';
  const party = state.parties[race.party];
  const prev = party.leaderId;
  party.leaderId = race.winner;
  party.leadershipOpen = false;
  party.leaderSecurity = 85;
  party.leaderSince = state.week;
  party.discontent = Math.min(party.discontent || 0, 20);
  if (prev && prev !== race.winner) { const fl = (party.formerLeaders ||= []); if (!fl.includes(prev)) fl.push(prev); }
  state.flags[`${race.party.toLowerCase()}_leadership_open`] = false;
  if (prev && prev !== race.winner && prev !== state.player.id && state.npcs[prev] !== undefined) dyn(state, prev).leaderEmeritus = true;
  if (state.government?.party === race.party) state.government.pm = race.winner;
  const p = state.player;
  if (race.winner === p.id) applyDelta(state, { path: 'profile', amount: 30, reason: 'Elected party leader', kind: 'event', noCurve: true });
  else if (race.endorsements[p.id] === race.winner) applyDelta(state, { path: 'leader.loyalty', amount: 15, reason: 'Backed the winner', kind: 'event', noCurve: true });
  else if (race.plan?.ifOut === race.winner && race.candidates.some((c) => c.id === p.id)) applyDelta(state, { path: 'leader.loyalty', amount: 18, reason: 'Made the new leader on the convention floor', kind: 'event', noCurve: true });
  else if (race.endorsements[p.id] && p.party === race.party) applyDelta(state, { path: 'leader.loyalty', amount: -8, reason: 'Backed another candidate', kind: 'event', noCurve: true });
  state.log.push({ week: state.week, type: 'race_decided', party: race.party, winner: race.winner, ballots: race.ballots.length });
  {
    const nth = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][race.ballots.length - 1];
    const ran = race.candidates.some((c) => c.id === p.id), backed = race.endorsements[p.id];
    if (race.winner === p.id) logLive(state, { kind: 'race', won: true, what: `won the ${pname(state, race.party)} leadership on the ${nth} ballot`, how: race.speechNote ? race.speechNote.replace(/\bYour speech\b/g, 'The speech') : null });
    else if (ran) { const out = race.ballots.find((b) => b.dropped === p.id); logLive(state, { kind: 'race', won: false, vs: nameOf(state, world, race.winner), what: `lost the ${pname(state, race.party)} leadership to ${nameOf(state, world, race.winner)}, who won on the ${nth} ballot`, how: out ? `${p.name} was dropped after the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][out.ballot - 1]} ballot${race.plan?.ifOut && out.to ? ` and walked to ${nameOf(state, world, race.plan.ifOut)}'s box` : ''}.` : `${p.name} was on the last ballot.` }); }
    else if (backed) logLive(state, { kind: 'race', won: backed === race.winner, vs: nameOf(state, world, race.winner), what: backed === race.winner ? `backed the winner: ${nameOf(state, world, race.winner)} took the ${pname(state, race.party)} leadership on the ${nth} ballot` : `backed ${nameOf(state, world, backed)}, who lost the ${pname(state, race.party)} leadership to ${nameOf(state, world, race.winner)} on the ${nth} ballot` });
  }
  const text = `${nameOf(state, world, race.winner)} wins the ${pname(state, race.party)} leadership on the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][race.ballots.length - 1]} ballot.`;
  wire(state, text);
  return { text, race };
}

export function racesView(state, world) {
  return (state.races || []).slice(-6).map((r) => ({
    id: r.id, party: r.party, partyName: pname(state, r.party), status: r.status, conventionWeek: r.conventionWeek, weeksLeft: Math.max(0, r.conventionWeek - state.week),
    candidates: r.candidates.map((c) => ({ id: c.id, name: nameOf(state, world, c.id), support: round(c.support, 1), rising: !!state.generated?.[c.id]?.rising, player: c.id === state.player.id })).sort((a, b) => b.support - a.support),
    endorsed: r.endorsements[state.player.id] || null, ballots: r.ballots, winner: r.winner ? nameOf(state, world, r.winner) : null,
    canRun: r.status === 'open' && r.party === state.player.party && !r.candidates.some((c) => c.id === state.player.id) && state.week <= r.conventionWeek - 3,
  }));
}

// ------------------------------------------------------------------------------------------------ crossing the floor
/**
 * Owner, 7 Dec (party membership): nobody walks into another caucus any more. Sitting as an independent ('OTH') is
 * still immediate (membership.leaveParty); joining a party is an application that party decides (defection.js).
 */
export function crossFloor(state, world, to) {
  if (to === 'OTH') return leaveParty(state, world, { reason: 'quiet' });
  if (!state.parties[to] || ['defunct', 'merged'].includes(state.parties[to].status)) return { ok: false, error: 'No such party.' };
  if (to === state.player.party) return { ok: false, error: 'You are already there.' };
  return { ok: false, error: `A party chooses its own members. Apply to the ${pname(state, to)} party from your Party page; its leader, its caucus and the riding association decide.`, apply: true };
}

/** NPC moves between parties, checked each quarter: now a process (applied, welcomed, refused), see defection.npcMoves. */
export function npcDefections(state, world) { return npcMoves(state, world); }

/** A leader dies or announces retirement: an interim leader where the chair is empty, and a race. */
function leaderGoes(state, world, { party, id, cause }) {
  const P = state.parties[party];
  if (!P || P.leaderId !== id) return;
  if (cause === 'death') {
    // the caucus names an interim leader from its own (the governing party's is the Prime Minister: syncPrimeMinister)
    const prof = (x) => (state.generated?.[x]?.stats || world.npcs?.[x]?.stats || {}).profile || 0;
    const pool = Object.values(state.ridings || {}).map((r) => r.mp).filter((x) => x && x !== state.player.id && isActive(state, world, x) && partyOf(state, world, x) === party).sort((a, b) => freshRoleOk(state, world, b) - freshRoleOk(state, world, a) || prof(b) - prof(a) || (a < b ? -1 : 1));
    const fl = (P.formerLeaders ||= []); if (!fl.includes(id)) fl.push(id);
    if (state.government?.party !== party && pool[0]) { P.leaderId = pool[0]; P.interimLeaderId = pool[0]; P.leaderSince = state.week; }
  }
  if (!activeRace(state, party)) openRace(state, world, party, { cause: cause === 'death' ? 'death' : 'retirement' });
}

// ------------------------------------------------------------------------------------------------ the weekly hook
/** Everything continuity does in a week (Resolve, after the House). Returns {election, news}. */
export function tickContinuity(state, world) {
  tickNewParties(state, world);
  tickConventions(state, world);
  const races = tickRaces(state, world);
  // party membership (owner, 7 Dec): discipline, applications and invitations for the player, and the same process for NPCs
  const party = tickParty(state, world);
  const defections = party.moves;
  for (const t of party.news) wire(state, t);
  tickConfidence(state, world);   // the parties' money; supply-and-confidence agreements that run out or break
  const campaign = tickCampaign(state, world);
  const nomination = tickNomination(state, world);
  const election = tickElections(state, world);
  // the NPC lifecycle: deaths, appointments, retirements, leaders who go (npc.tickLifecycle); vacancies feed by-elections
  const life = tickLifecycle(state, world);
  for (const t of life.news) wire(state, t);
  for (const x of life.leadersGoing) leaderGoes(state, world, x);
  const byes = tickByElections(state, world);
  for (const x of [...campaign, ...nomination, ...byes]) wire(state, x.text);
  // Trudeau's resignation (or any leader's) opens a race the moment the flag is up
  for (const k of partyIds(state, { includeOther: false })) if (state.flags[`${k.toLowerCase()}_leadership_open`] && !activeRace(state, k) && !(state.races || []).some((r) => r.party === k && r.openedWeek >= state.week - 30)) openRace(state, world, k, { cause: 'resignation' });
  // a character dies only of old age here (no up-front death choices); a death hands the story to a new character
  const p = state.player, age = +state.date.slice(0, 4) - (p.born || 1939);
  if (age >= 80 && !state.ending && rngFor(state, 'mortality', state.week).chance(0.002 * (age - 79))) {
    endCharacter(state, world, 'death');   // the obituary, from the record; the story goes on with a new character
    wire(state, state.ending.title);
    state.log.push({ week: state.week, type: 'player_died_natural' });
  }
  syncPrimeMinister(state, world);
  const news = (state.continuityWire || []).filter((x) => x.week === state.week).map((x) => x.text);
  if (state.continuityWire?.length > 60) state.continuityWire.splice(0, state.continuityWire.length - 60);
  return { election, races, defections, news, stories: party.stories, byElections: byes.filter((x) => x.report).map((x) => x.report) };
}

// ------------------------------------------------------------------------------------------------ new parties (batch 9)
const MERGE = { dist: 0.3, per: 6, decay: 3, at: 100, ratifyAfter: 20 };
const MERGED_NAMES = { right: ['Conservative Alliance', 'National Conservative Party', 'United Reform and Conservative Party'], left: ['Democratic Alliance', 'Progressive Alliance', 'Social Democratic Union'], centre: ['National Unity Party', 'Canadian Union Party', 'Party of the Centre'] };
/**
 * Weekly: a new party that has no leader opens a founding race (its first leader is chosen within months, from MPs who
 * cross to it and the notables who founded it); parties that split the same vote feel pressure to merge, negotiate,
 * and put the merger to both conventions.
 */
export function tickNewParties(state, world) {
  for (const P of Object.values(state.parties || {})) {
    if (!P.emergent || P.leaderId || ['defunct', 'merged'].includes(P.status) || activeRace(state, P.id)) continue;
    if ((state.races || []).some((r) => r.party === P.id && state.week - r.openedWeek < 30)) continue;
    foundingRace(state, world, P.id);
  }
  if (state.week % 4 !== 0 || !state.partySystem) return;
  const ps = state.partySystem;
  const op = state.polls?.latest?.avg || state.polls?.opinion || {};
  const live = partyIds(state, { includeOther: false }).filter((k) => state.parties[k].status !== 'bloc');
  const top = Math.max(0, ...live.map((k) => op[k] || 0));
  const M = (ps.mergePressure ||= {});
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j], key = [a, b].sort().join('+');
    const near = distance(state.parties[a].ideology, state.parties[b].ideology) < MERGE.dist;
    const split = near && Math.max(op[a] || 0, op[b] || 0) < top && (op[a] || 0) + (op[b] || 0) > top && Math.min(op[a] || 0, op[b] || 0) >= 4;
    M[key] = (ps.mergeCool?.[key] || 0) > state.week ? 0 : clamp((M[key] || 0) + (split ? MERGE.per : -MERGE.decay), 0, 100);
  }
  // a negotiation under way goes to both conventions after twenty weeks
  for (const m of Object.values(ps.mergers || {})) if (m.status === 'negotiating' && state.week - m.openedWeek >= MERGE.ratifyAfter) {
    const res = ratifyMerger(state, world, m.id, { whip: Object.fromEntries(m.parties.map((k) => [k, 2])) });
    // a merger that fails is not tried again by the same two parties for a decade
    if (res.status !== 'passed') (ps.mergeCool ||= {})[[...m.parties].sort().join('+')] = state.week + 520;
    wire(state, res.status === 'passed' ? `The ${pname(state, m.parties[0])} and the ${pname(state, m.parties[1])} have voted to merge: the ${m.name} is born.` : `The merger of the ${pname(state, m.parties[0])} and the ${pname(state, m.parties[1])} has failed on the convention floor.`);
  }
  const busy = Object.values(ps.mergers || {}).some((m) => m.status === 'negotiating');
  const canChange = ps.lastMajorWeek == null || state.week - ps.lastMajorWeek >= 260;
  if (busy || !canChange || state.flags?.campaign) return;
  const [key, v] = Object.entries(M).sort((x, y) => y[1] - x[1])[0] || [];
  if (!key || v < MERGE.at) return;
  const [a, b] = key.split('+').sort((x, y) => (op[y] || 0) - (op[x] || 0));
  if (!state.parties[a] || !state.parties[b]) return;
  const econ = (state.parties[a].ideology.econ + state.parties[b].ideology.econ) / 2;
  const pool = MERGED_NAMES[econ > 15 ? 'right' : econ < -15 ? 'left' : 'centre'];
  const name = pool.find((n) => !Object.values(state.parties).some((p) => p.name === n)) || `${state.parties[a].short}–${state.parties[b].short} Alliance`;
  const short = name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join('').slice(0, 4);
  const id = proposeMerger(state, world, { a, b, name, short, terms: {}, endorsedBy: [a, b] });
  M[key] = 40;
  wire(state, `The ${pname(state, a)} and the ${pname(state, b)} open talks on a merger: one party, the ${name}, to stop splitting the vote. Both conventions must agree.`);
  state.log.push({ week: state.week, type: 'merger_talks', merger: id, parties: [a, b] });
}
/** A new party's first leadership race: members of other caucuses who cross to it, and the notables who founded it. */
export function foundingRace(state, world, k) {
  const P = state.parties[k];
  if (!P) return null;
  const rng = rngFor(state, 'founding', k, state.week);
  const strongIn = new Set(Object.entries(P.strength || {}).filter(([, v]) => v >= 12).map(([prov]) => regionOfProv(prov)));
  // the members who cross: close to the new party in their ideas, from where it is strong, not leaders, not the player
  const leaders = new Set(Object.values(state.parties).map((x) => x.leaderId).filter(Boolean));
  const pool = Object.values(state.ridings || {}).filter((r) => r.mp && r.mp !== state.player?.id && !leaders.has(r.mp) && isActive(state, world, r.mp) && strongIn.has(world.ridingById?.[r.id]?.region))
    .map((r) => ({ id: r.mp, from: partyOf(state, world, r.mp) })).filter((x) => x.from && x.from !== k && x.from !== 'OTH' && state.parties[x.from] && distance(state.parties[x.from].ideology, P.ideology) < 0.45 && state.government?.pm !== x.id);
  const crossing = rng.shuffle(pool).slice(0, rng.int(0, 2)).filter(() => rng.chance(0.7));
  for (const x of crossing) {
    if (state.generated?.[x.id]) state.generated[x.id].party = k; else dyn(state, x.id).party = k;
    wire(state, `${nameOf(state, world, x.id)} leaves the ${pname(state, x.from)} caucus to sit for the ${pname(state, k)}.`);
  }
  if (crossing.length) recountSeats(state, world);
  const race = openRace(state, world, k, { cause: 'founding', weeks: rng.int(12, 18) });
  if (!race) return null;
  for (const x of crossing) race.candidates.unshift({ id: x.id, support: 22 + rng.int(0, 10), defector: x.from });
  wire(state, `The ${pname(state, k)} will choose its first leader at a founding convention${crossing.length ? `; ${crossing.map((x) => nameOf(state, world, x.id)).join(' and ')} ${crossing.length === 1 ? 'is' : 'are'} in` : ''}.`);
  return race;
}
