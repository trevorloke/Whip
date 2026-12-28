// The weekly turn (ARCH §6): beginWeek (code only), the open phase (api.js), resolveWeek in strict code order
// (§6.3), the one world_turn call, the feed and the wrap; fast-forward batches; NMR holds; the M1a set pieces and
// the chapter end; and the code-only continuation (to 1981) for the M0 sims.
import * as CLAIMS_ from '/home/user/realism-work/direction/lead-work/wk/week.mjs';
import { fillWork } from './posfiles.js';
import { convSlots } from './convscene.js';
import { worldEventsDue, currentNamesDeep, fitAnchor } from './history.js';
import { tickIssues } from './issuegen.js';
import { CAUCUS_SKIP, HOUSE, WEEKLY, SOCIAL, NMR, STRESS } from './rules/balance.js';
import { DOC_KINDS, DESK_MULT } from './rules/writing.js';
import { ACTIVITIES } from './rules/activities.js';
import { weekStart, era, isSitting, quarterOf, isFirstWeekOfMonth } from './time.js';
import { rngFor } from './rng.js';
import { applyDelta, ledgerFor, netForWeek } from './effects.js';
import { hoursBudget, fixedBlocks, validatePlan, presetPlan, resolveActivities, objCounters, invitationIds } from './activities.js';
import { drawCards } from './deck.js';
import { chooseActions, resolveMoves, applyPendingRegard, driftRivals, advanceStorylines, queueRegard, dyn, card } from './npc.js';
import { checkPromises, leakRolls, closeIdle, chooseOpeners, deliverOpeners, scrumEffects } from './conversations.js';
import { settleCold } from './coldmail.js';
import { regionalOpinion } from './polls.js';
import { applyDocument, newDocument, scoreJudgement } from './writing.js';
import { applyDocApplause, settleApplause } from './applause.js';
import { digestPlayerPosts, settlePlayerPosts, answerPlayerPosts } from './playerposts.js';
import { freshText, markUsed, pruneUsed } from './phrases.js';
import { applyQuoted } from './gallery.js';
import { workSlots, keepWorkLines } from './worktold.js';
import { LIMITS } from './gm-schemas.js';
import { tickMenaces } from './menaces.js';
import { tickRiding, doorstepFacts, initRiding } from './riding.js';
import { tickWorld, addDriver } from './world.js';
import { initEconomy } from './econ.js';
import { anchorsDue, fireAnchor, historicalCrossings, candidates, applyEvent, applyPendingEvents, tickArcs, openSetPieces, stopConditions } from './events.js';
import { confidenceVote, routineDivision, scheduleVotes, qpRoster } from './house.js';
import { tickCabinet } from './cabinet.js';
import { tickLeaderOffice } from './leader.js';
import { tickLadder } from './ladders.js';
import { checkBars, checkObjectives, issueObjectives, assignCommittee, nextDoor, objectiveQuarter, careerRounds } from './careers.js';
import { pickGossip, commentaryVoices, pickCartoon, cartoonCaption, outletsForWeek, assembleFeed, weekPlan } from './press.js';
import { situation, tvGraphics, forumSlots, deskForumPost, DESK_THREAD_POSTS, adviceHints, adviceDue, deskAdvice, landed, specialStories } from './copydesk.js';
import { liveLines, qpSlots, debateSlots, keepSceneLines, raceDebateWeeks } from './live.js';
import { checkMilestones } from './milestones.js';
import { buildPayload } from './gmreq.js';
import { createMockGM } from './gm.js';
import { validate } from './validate.js';
import { tickContinuity, scheduleConfidence } from './continuity.js';
import { resolvePaper } from './legislation.js';
import { partyOf, sitsOutside } from './parties.js';
import { openInstitutions, institutionHooks, institutionNews, institutionLines } from './institutions.js';
import { openOfficeWeek, proposeSchedule } from './office.js';
import { tickRecord } from './recordplay.js';
import { availableActivities } from './activities.js';
import { clone, round, truncWords } from './util.js';
import { sweep as aidesSweep, beginAway, endAway, aideStop, aideSlots, keepAideLines, lapsePost } from './aides.js';
import { deliverPost } from './post.js';
import { compactState } from './compact.js';

export const CHAPTER_END_WEEK = 29;
export const CONTINUATION_ELECTION_WEEK = 38;

// ------------------------------------------------------------------------------------------------ start
/** Take a finalized creation state into week 1 (the prologue). */
export function startGame(state, world) {
  initRiding(state, world);
  initEconomy(state, world);
  state.phase = 'pre';
  state.week = 0;
  const p = state.player;
  // the prologue's in-tray: choose the LA (two generated candidates; the first is pre-hired)
  if ((p.position || 'mp') === 'mp') state.inbox.slips.push({ id: 'S-1-hire-la', from: p.staff.la, week: 1, subject: 'Your legislative assistant', text: 'Two candidates for your LA. The first has Hill experience; the second knows the riding.', options: ['R-keep', 'R-riding'], lapseWeek: 4, kind: 'hire', answered: false });
  return beginWeek(state, world);
}

// ------------------------------------------------------------------------------------------------ beginWeek (§6.1)
export function beginWeek(state, world, { autoPlan = false } = {}) {
  const p = state.player;
  state.week += 1;
  state.date = weekStart(state.week);
  state.era = era(state.week);
  state.house.sitting = isSitting(world, state.week) && !state.flags.campaign;
  state.allowance = { week: state.week, used: 0, cap: state.flags.campaign ? 30 : 24 };
  p.weekCaps = { week: state.week, profileNat: 0, localRiding: 0, regard: {} };
  p.hours.talkHours = 0; p.hours.cardHours = 0; p.hours.docHours = 0;
  p.skipBlocks = []; p.acceptBlocks = [];
  // 2. hours
  p.hours.budget = hoursBudget(state);
  p.hours.fixed = fixedBlocks(state, world);
  p.hours.free = validatePlan(state, world, []).free;
  // 8. objectives at quarter start (before the plan so objective-driven plans can see them)
  const Q = objectiveQuarter(state.week);
  if (Q.from === state.week || !p.objectives.some((o) => o.quarter === Q.id)) issueObjectives(state, world);
  p.objectiveQuarter = Q.id;
  // 6. House business
  if (state.house.sitting && state.week >= HOUSE.maidenQuestionWeeks[0] && state.week <= HOUSE.maidenQuestionWeeks[1] + 2 && !p.maiden.speech) state.house.maidenSpeechOffered = true;
  scheduleConfidence(state, world);   // first: a confidence vote takes its day (the estimates, an allotted day)
  scheduleVotes(state, world);
  qpRoster(state, world);
  // the Order Paper a turn ahead (owner feedback: both weeks of a turn have House business the player can act on):
  // next week's divisions, a confidence vote falling due and the Question Period list go on the paper now, so a
  // two-week turn shows, and lets the player settle, both weeks' business before it is written up
  if ((state.settings?.turnWeeks ?? 2) >= 2) { scheduleConfidence(state, world, state.week + 1); scheduleVotes(state, world, state.week + 1); qpRoster(state, world, state.week + 1); }
  openSetPieces(state, world);
  // 3. the plan (owner rule 30: the game books no hours for the player). The player's own Standing Plan carries
  // over; otherwise the week opens empty and a preset waits as the aide's suggestion (hours.suggested), which the
  // player confirms with one click. Nothing is auto-accepted; fast-forward runs only a Standing Plan the player saved.
  const standing = (p.hours.standing || []).filter((a) => validatePlan(state, world, [a]).ok);
  // the aide pencils in the preset at face value (no stretching to fill the week: balance review, meters saturated)
  // the office (owner feedback 7 Dec): requests, lobbyists and side quests, then the staff's optimised proposal
  openOfficeWeek(state, world);
  tickRecord(state, world);   // the record's people ring, a change of colours is raised, a present office's election nears
  const staffProp = proposeSchedule(state, world, Math.max(0, p.hours.free - 12), availableActivities(state, world));
  p.office.proposal = { week: state.week, plan: staffProp.plan, why: staffProp.why, hours: staffProp.hours, work: staffProp.work || [], workHours: staffProp.workHours || 0, label: staffProp.label, alts: staffProp.alts || [], chosen: 'staff', status: 'proposed' };
  let suggestion = standing.length ? standing : staffProp.plan.length ? staffProp.plan : presetPlan(state, world, state.house.sitting ? 'ottawa' : 'riding', { scaleMax: 1 });
  if (!validatePlan(state, world, suggestion).ok) suggestion = presetPlan(state, world, state.house.sitting ? 'ottawa' : 'riding', { scaleMax: 1 });
  // the aide's suggestion never books writing (the player writes; balance review) and leaves hours free
  if (!standing.length) suggestion = suggestion.filter((a) => !ACTIVITIES[a.activityId]?.writes);
  p.hours.suggested = suggestion.map((a) => ({ ...a }));
  p.hours.suggestedBlocks = invitationIds(state, world);
  const own = standing.length && validatePlan(state, world, standing).ok;
  p.hours.fixed = fixedBlocks(state, world);
  p.hours.plan = own ? standing.map((a) => ({ ...a })) : [];
  // 4. deck
  drawCards(state, world);
  // 5. inbox: openers worded by last week's world turn; pool events from last week's picks
  deliverOpeners(state, world, state.openerBodies || {});
  state.openerBodies = {};
  // the post: letters past their time are settled (nothing an aide answered or held counts as silence), then today's mail
  lapsePost(state, world);
  deliverPost(state, world);
  applyPendingEvents(state, world);
  // the institutions around politics do their week: the Bank's Thursday, the Court's docket, Rideau Hall, the rest
  openInstitutions(state, world);
  // 7. briefing hooks
  state.briefing = briefing(state, world);
  state.phase = 'open';
  return state;
}

/** Code-built hooks for the Desk (2–4) and the week's big call. */
export function briefing(state, world) {
  const p = state.player;
  const hooks = [];
  const qp = state.house.qpRoster[state.week];
  if (qp) hooks.push({ id: 'h_qp', label: qp.maiden ? 'Your maiden question in Question Period' : 'You have a QP slot this week', action: { type: 'compose', ref: 'qp_question' } });
  if (state.house.maidenSpeechOffered && !p.maiden.speech && (!p.position || p.position === 'mp')) hooks.push({ id: 'h_maiden', label: 'The whip offers you a slot for your maiden speech', action: { type: 'compose', ref: 'maiden_speech' } });
  for (const arc of Object.values(state.arcs).filter((a) => a.status === 'open').slice(0, 2)) hooks.push({ id: `h_arc_${arc.id}`, label: `${arc.title}: work on it`, action: { type: 'activity', ref: 'arc_work' } });
  const slip = state.inbox.slips.find((s) => !s.answered && s.kind === 'opener');
  if (slip) hooks.push({ id: `h_slip_${slip.id}`, label: slip.subject, action: { type: 'thread', ref: slip.id } });
  if (state.hand[0]) hooks.push({ id: `h_card_${state.hand[0].cardId}`, label: truncWords(fillWork(state, world, world.cardById[state.hand[0].cardId]?.text || ''), 14) || 'A card', action: { type: 'card', ref: state.hand[0].cardId } });
  const vote = state.house.pendingVotes.find((x) => x.confidence);
  const bigCall = vote ? { label: `The vote: ${vote.motion}`, action: { type: 'screen', ref: `vote:${vote.id}` } } : qp ? { label: 'Write your question', action: { type: 'compose', ref: 'qp_question' } } : null;
  const instHooks = (() => { try { return institutionHooks(state, world); } catch { return []; } })();
  return { week: state.week, hooks: [...hooks.slice(0, 4), ...instHooks].slice(0, 6), bigCall, narrative: state.wraps[state.week - 1]?.nextBriefing || null };
}

// ------------------------------------------------------------------------------------------------ resolveWeek (§6.3)
/**
 * Resolve the open week in strict code order and run the one world turn. Works on a clone so a failure never
 * corrupts the live game. Returns {state, wrap}.
 * @param {{hold?: boolean, halfVariance?: boolean, noAI?: boolean, onProgress?: function, bundle?: {weeks: number[], lines: string[]}}} opts
 *   bundle: the earlier weeks this world turn also covers (the first week of a two-week turn, the quiet weeks of a
 *   fast-forward): the GM gets the same context as any turn, with those weeks' digest in front
 */
export async function resolveWeek(state0, world, gm, opts = {}) {
  const { hold = false, halfVariance = false, noAI = false, onProgress = null, bundle = null } = opts;
  const state = clone(state0);
  const p = state.player;
  const wk = state.week;
  const step = (n, label) => onProgress && onProgress({ step: n, label });
  ledgerFor(state);
  const startMeters = clone(p.meters);
  // NMR bookkeeping
  if (hold) {
    p.nmr.missed++; p.nmr.consecutive++;
    // the Standing Plan only (none set: just the fixed blocks), at 0.5×, no writing
    p.hours.plan = (p.hours.standing || []).filter((a) => !ACTIVITIES[a.activityId]?.writes && validatePlan(state, world, [a]).ok).map((a) => ({ ...a }));
    for (const d of Object.values(p.docs)) if (d.week === wk && d.status !== 'applied') d.status = 'held_nmr';
    // the weeks being held lose the member's say; a choice already made for a later week on the paper stands
    for (const v of state.house.pendingVotes) if (v.week <= wk) v.playerVote = null;
    p.skipBlocks = []; p.acceptBlocks = [];
  } else p.nmr.consecutive = 0;
  // 1. world tick
  step(1, 'The world turns');
  const W = tickWorld(state, world, { halfVariance });
  // 2. anchors (and the historical crossing)
  step(2, 'Anchors');
  // the long calendar's events of the week, let through only where the game still fits them (history.js)
  const worldEvents = worldEventsDue(state, world);
  for (const e of worldEvents) state.log.push({ week: state.week, type: 'world_event', ref: e.id, text: e.text });
  // the country's files and the world's own events in the long run (issuegen.js): new files from the economy, the
  // regions and the party system; after 1990, provincial elections and events abroad
  const gen = tickIssues(state, world);
  for (const e of gen.events) worldEvents.push({ id: `gen-${e.kind}-${state.week}`, type: e.kind, text: e.text, urgent: e.kind === 'provincial' || e.kind === 'crisis' });
  const anchors = [];
  for (const a of anchorsDue(state, world)) anchors.push(fireAnchor(state, world, a, { halfVariance }));
  // a character who has just left the stage (died, or retired) is this week's news: the papers carry the obituary
  for (const l of state.circle?.legacy || []) {
    if (l.reported || !l.obit || state.week - l.week > 2) continue;
    l.reported = true;
    const tr = (l.obit.tributes || [])[0];
    anchors.push({ id: `obit-${l.id}-${l.week}`, title: l.obit.headline, fired: true, domain: l.how === 'died' ? 'death' : 'parliament', outcome: `${(l.obit.paragraphs || [])[0] || l.obit.dek || l.obit.headline}${tr ? ` "${tr.text}" said ${tr.name}.` : ''}`,
      // the paper prints the obituary itself, not a political story about it
      paras: [...(l.obit.paragraphs || []).slice(0, 4), ...(l.obit.tributes || []).slice(0, 3).map((t) => `${t.name}: "${t.text}"`)].filter(Boolean) });
  }
  const crossings = historicalCrossings(state, world);
  // 3. discontent (in the world tick)
  // 4. NPC action choice
  const moves = chooseActions(state, world);
  // 5. hours-only activities, fixed blocks, aide drafts
  step(5, 'Your week');
  const acts = resolveActivities(state, world, { mult: hold ? NMR.holdMult : 1, halfVariance, hold });
  fixedBlockEffects(state, world);
  if (CLAIMS_.on(state)) CLAIMS_.resolveClaims(state, world, { hold });
  if (!hold) aideDrafts(state, world);
  processSocial(state, world);
  tickArcs(state, world);
  // 6. documents judged this week
  step(6, 'Your words');
  const docs = [];
  const sources = [];   // the people a reporter quoted, and how they took it
  for (const d of Object.values(p.docs).filter((x) => x.week <= wk && (x.status === 'judged' || x.status === 'aide'))) {
    const r = applyDocument(state, world, d);
    applyDocApplause(state, world, d);
    sources.push(...applyQuoted(state, world, d));
    docs.push({ id: d.id, kind: d.kind, band: d.result?.band, pickup: r?.pickup || null });
  }
  // the player's free forum posts: a digest for the talk and the GM, and their small capped effects
  const postDigest = digestPlayerPosts(state, world);
  const postFx = settlePlayerPosts(state, world, postDigest);
  // "Hear, hear!": the week's applause, given and received, settles with small capped effects
  const applause = settleApplause(state, world);
  // 7. conversations
  step(7, 'Conversations');
  const promises = checkPromises(state, world);
  scrumEffects(state, world);
  applyPendingRegard(state, world);
  const leaks = leakRolls(state, world);
  const idle = closeIdle(state, world);
  // 8. NPC actions resolved
  const moved = resolveMoves(state, world, moves);
  // 9. menaces
  const menaces = tickMenaces(state, world, { halfVariance });
  // 10. House: divisions due this week (the December vote if no anchor carried it), committees
  step(10, 'The House');
  const divisions = [];
  // the week's divisions in the order the House takes them, day by day; once the government has lost the confidence of
  // the House, or Parliament is dissolved, the rest of the week's business dies on the Order Paper
  for (const v of [...state.house.pendingVotes].filter((x) => x.week === wk).sort((a, b) => (a.day ?? 2) - (b.day ?? 2))) {
    if (!v.confidence && (state.flags.campaign || state.flags.govt_defeated || state.government?.confidenceLost)) { state.house.pendingVotes = state.house.pendingVotes.filter((x) => x !== v); continue; }
    if (v.confidence && v.id !== 'V-1979-12-13') { const res = confidenceVote(state, world, { voteId: v.id }); anchors.push({ id: v.id, title: v.motion, fired: true, outcome: `${res.survived ? 'The government survives' : 'The government is defeated'} ${res.yeas}–${res.nays}`, vote: { yeas: res.yeas, nays: res.nays, survived: res.survived, socred: res.socred }, domain: 'confidence', adapted: true, vars: res.cast || null }); continue; }
    if (v.id === 'V-1979-12-13') { if (!state.flags.december_vote_held) { const res = confidenceVote(state, world, {}); anchors.push({ id: v.id, title: 'The vote on the budget subamendment', fired: true, outcome: `${res.survived ? 'Survives' : 'Defeated'} ${res.yeas}–${res.nays}`, vote: { yeas: res.yeas, nays: res.nays, survived: res.survived, socred: res.socred }, adapted: !!(res.cast && !res.cast.hist), vars: res.cast || null }); } continue; }
    if (hold) v.playerVote = null;
    const res = routineDivision(state, world, v);
    divisions.push({ id: v.id, yeas: res.yeas, nays: res.nays });
    // a division the government loses is not routine: it is news, it costs the government standing, and a lost
    // bill or lost supply is followed by a vote of confidence at the next sitting
    {
      const gov = state.government?.party || 'PC';
      const govSponsored = (v.sponsor || 'government') !== 'opposition';
      const lost = govSponsored ? res.yeas < res.nays : res.yeas > res.nays;
      if (lost && !hold) {
        const what = v.short || String(v.motion || 'the motion').replace(/^(Second|Third) reading of Bill (C-\d+), /, 'Bill $2, ').replace(/^Concurrence in /, '').replace(/^An opposition motion/, 'an opposition motion').replace(/^Supplementary estimates \(B\)/, 'the supplementary estimates');
        addDriver(state, { party: gov, amount: govSponsored ? -0.3 : -0.15, label: govSponsored ? 'Defeated in the House' : 'Lost a vote to the opposition', decayWeeks: 6, source: 'house' });
        if (state.parties?.[gov]) state.parties[gov].leaderSecurity = Math.max(0, (state.parties[gov].leaderSecurity ?? 70) - (govSponsored ? 3 : 1));
        (state.house.govDefeats ||= []).push({ week: wk, id: v.id, motion: v.motion, yeas: res.yeas, nays: res.nays });
        if (state.house.govDefeats.length > 12) state.house.govDefeats.shift();
        let next = null;
        for (let n = wk + 1; n <= wk + 8; n++) if (isSitting(world, n)) { next = n; break; }
        // the opposition's next motion of non-confidence comes at once (continuity.scheduleConfidence holds the vote);
        // before the December budget vote that vote is already the test
        const follows = !!(govSponsored && next && !state.flags.campaign && state.government?.minority && state.house.nextConfidenceWeek && !state.house.pendingVotes.some((x) => x.confidence));
        if (follows) { state.house.nextConfidenceWeek = Math.min(state.house.nextConfidenceWeek, next); state.house.nextConfidenceForced = next; }
        anchors.push({ id: `${v.id}-lost`, title: govSponsored ? `The government's defeat on ${what}` : `The government's loss on ${what}`, fired: true, outcome: `${govSponsored ? `The government lost the vote on ${what}, ${res.yeas} to ${res.nays}` : `The House passed ${what} against the government, ${res.yeas} to ${res.nays}`}${follows ? '; the opposition will move non-confidence when the House next sits' : ''}`, division: { yeas: res.yeas, nays: res.nays } });
      }
    }
  }
  // the rest of the week's Order Paper: first readings, committee reports, report stage, the Senate, the estimates
  const legislation = resolvePaper(state, world, wk);
  if (CLAIMS_.on(state)) { CLAIMS_.settle(state, world); if (p.claims.assign) { p.claims.assign = false; assignCommittee(state, world); } }
  else if (wk === HOUSE.committeeWeek) assignCommittee(state, world);
  // 11. vacancies and selection rounds
  let debrief = null;
  // the rounds run every quarter, at the session's selection weeks and on a vacancy, for every position (careers.js)
  { const ds = CLAIMS_.on(state) && (p.position || 'mp') === 'mp' ? [] : careerRounds(state, world, wk); if (ds.length) debrief = ds.find((d) => d.won) || ds[ds.length - 1]; }
  tickLadder(state, world);   // the position's own patrons, and a mayor's or a provincial member's election (ladders.js)
  // 12. careers: bars, objectives, NMR, next door
  const barSlips = checkBars(state, world);
  for (const s of barSlips) if (!state.inbox.slips.some((x) => x.id === s.id)) state.inbox.slips.push(s);
  const objectives = checkObjectives(state, world);
  const rivalNews = quarterOf(wk + 1) !== quarterOf(wk) ? driftRivals(state, world) : [];
  const beats = advanceStorylines(state, world);
  // 13. riding
  tickRiding(state, world, { halfVariance });
  const doorstep = doorstepFacts(state, world);
  // continuity (owner feedback 7 Dec): elections when due, leadership races, defections; nothing here ends the game
  const cont = tickContinuity(state, world);
  // the ministry (cabinet.js): a new Prime Minister's swearing-in, the periodic shuffle, a vacancy; the player's place
  tickCabinet(state, world);
  tickLeaderOffice(state, world);   // the leader's office (leader.js): critics, the caucus chair, the week's work
  const election = cont.election;
  for (const t of cont.news) crossings.push({ text: t });
  // party membership (membership.js): a departure, an expulsion, a crossing are full stories in the week's papers
  for (const a of cont.stories || []) anchors.push(a);
  // 14. ledger finalized (applyDelta wrote it as we went); a net-positive week relieves Stress (§4.4)
  const netNow = netForWeek(state, wk);
  if (!hold && netNow > 0) applyDelta(state, { path: 'stress', amount: STRESS.netPositiveRelief, reason: 'A good week', kind: 'system' });
  const ledger = ledgerFor(state);
  // 15. gossip, voices, cartoon, openers, candidates
  step(15, 'The Gallery');
  const seeds = [...leaks, ...moved.gossipSeeds];
  const gossip = pickGossip(state, world, seeds);
  const voices = commentaryVoices(state, world);
  const newsmakers = anchors.filter((a) => a.fired).map((a) => world.anchors.find((x) => x.id === a.id)?.npcId).filter(Boolean);
  // the week's news judgement, once: who leads with what (the world turn and the feed share it)
  const wp = weekPlan(state, world, anchors);
  const cartoon = pickCartoon(state, world, { newsmakers, story: wp.stories[0] || null });
  // cold messages the player left this turn: some get a call-back next turn (coldmail.js)
  const cold = settleCold(state, world);
  const openers = chooseOpeners(state, world, [...cold.callbacks, ...(moved.openers || [])]);
  const cands = candidates(state, world);
  // 16. the world turn (one call; MockGM in desk mode or when noAI)
  step(16, 'The papers');
  // the copy desk's facts (copydesk.js): the graphics a newscast may show, the forum slots NPCs fill, what the desk
  // would say to the player in private, and the races and campaigns that must be covered
  const S = situation(state, world);
  const slots = forumSlots(state, world, { S, stories: wp.stories, playerPosts: postDigest });
  const dueAdvice = adviceDue(state, world, { S });
  const ctx1 = worldCtx(state, world, { anchors, moves, gossip, openers, voices, cartoon, cands, doorstep, ledger, startMeters, wp, S, slots, dueAdvice, postDigest });
  const ctx = bundle?.weeks?.length ? bundleCtx(state, world, ctx1, bundle) : ctx1;
  const payload = buildPayload(state, world, 'world_turn', { ctx });
  let wt = null, wtSource = 'desk';
  const caller = noAI || !gm ? deskWorld(world) : gm;
  const res = await caller.call('world_turn', payload, {});
  if (res?.ok) { wt = res.result; wtSource = res.source || 'remote'; }
  else { const f = await deskWorld(world).call('world_turn', payload, {}); wt = f.result; }
  // 17. apply the GM's picks
  for (const e of wt.events || []) applyEvent(state, world, e.candidate_id, e.params);
  for (const c of wt.canon_updates || []) state.canon.push({ id: `C${state.canon.length + 1}`, fact: c.fact, week: wk });
  state.openerBodies = Object.fromEntries((wt.inbox || []).map((m) => [m.slot_id, { subject: m.subject, body: m.body }]));
  // the forums: every slot gets its post, the live GM's own words where it wrote them (owner feedback 7 Dec: NPCs post much more)
  const gmPosts = Object.fromEntries((wt.forum_posts || []).map((f) => [f.slot_id, f.text]));
  const forum = (state.press.forum ||= {});
  // within a thread every post answers the one before, by name (forumSlots sets slot.prev); the desk writes a thread's
  // opening and two answers where the GM wrote nothing, and a thread stops at its first unwritten post
  const lastText = {}, ended = new Set(), seenIn = {};
  forum[wk] = [];
  for (const sl of slots) {
    const tk = `${sl.board}|${sl.thread || sl.topic}`;
    if (ended.has(tk)) continue;
    const seen = (seenIn[tk] ||= new Set());
    // the desk never repeats itself: other wordings first, then a stale sentence is dropped (engine/phrases.js)
    const text = gmPosts[sl.slot_id] || ((sl.order || 0) < DESK_THREAD_POSTS ? freshText(state, (n) => deskForumPost(state, world, n ? { ...sl, slot_id: `${sl.slot_id}~${n}` } : sl, { S, prevText: lastText[tk] || null }), { seen }) : null);
    if (!text) { ended.add(tk); continue; }
    markUsed(state, text, seen);
    lastText[tk] = text;
    forum[wk].push({ slotId: sl.slot_id, npcId: sl.npc_id, role: sl.role, board: sl.board, topic: sl.topic, thread: sl.thread || null, order: sl.order || 0, prevNpcId: sl.prev_npc_id || null, replyToSlot: sl.reply_to_slot || null, replyTo: sl.reply_to || null, ...(sl.playerPost ? { playerPost: true, postId: sl.postId } : {}), ...(sl.minister ? { minister: true } : {}), text, gm: !!gmPosts[sl.slot_id] });
  }
  for (const k of Object.keys(forum)) if (wk - +k >= 8) delete forum[k];
  pruneUsed(state);
  answerPlayerPosts(state, world, postDigest, forum[wk]);
  // the House as it stood this week, for the forum's past weeks (ui/forum/rooms.js standing(week))
  const snap = (state.press.snap ||= {});
  // with that week's regional poll, so a past week's regional caucus quotes the numbers it had then
  const regions = [];
  for (const r of ['Atlantic', 'Quebec', 'Ontario', 'Prairies', 'BC', 'North']) { if (!world.regionVote1979?.[r]) continue; try { const o = regionalOpinion(state, world, r); const ks = Object.keys(o).filter((k) => k !== 'OTH'); regions.push({ region: r, shares: Object.fromEntries(ks.map((k) => [k, Math.round((o[k] || 0) * 10) / 10])), leader: ks.sort((a, b) => (o[b] || 0) - (o[a] || 0))[0] }); } catch { /* no poll */ } }
  snap[wk] = { gov: S.gov, opp: S.opp[0] || null, third: S.opp.slice(1), pm: state.government?.pm || null, seats: { ...S.seats }, regions };
  for (const k of Object.keys(snap)) if (wk - +k > 30) delete snap[k];
  // the live scenes the game master wrote (next week's Question Period, tonight's debate): kept for the scenes
  if ((wt.scene_lines || []).length) { keepSceneLines(state, wt.scene_lines, [...qpSlots(state, world, wk + 1), ...debateSlots(state, world), ...convSlots(state, world, wk + 1)]); keepWorkLines(state, wt.scene_lines); keepAideLines(state, wt.scene_lines); }
  // a private word from the GM's desk, now and then
  const advice = wt.gm_advice || (dueAdvice ? deskAdvice(state, world, { S, record: true }) : null);
  // 18. feed and wrap
  step(18, 'The wrap');
  const poll = W.poll;
  const feed = assembleFeed(state, world, wt, { anchors, poll, cartoon, cartoonCaption: (wt.commentary || []).find((c) => c.kind === 'cartoon')?.text || cartoonCaption(state, world, cartoon || { sceneId: null, cast: [], labels: {} }), voices, bundleWeeks: bundle?.weeks || [], doorstep: wt.doorstep || doorstep.prose || doorstep.text, wire: [...crossings.map((c) => ({ text: c.text, urgent: true })), ...anchors.filter((a) => a.fired).map((a) => ({ text: a.outcome || a.title, urgent: true })), ...worldEvents.map((e) => ({ text: e.text, urgent: !!e.urgent }))] });
  // ready-made copy names the government of 1979: when the game has another, the same lines name it instead
  currentNamesDeep(state, world, feed);
  const milestones = checkMilestones(state, world, 'wrap');
  const net = round(netForWeek(state, wk), 2);
  state.stats.weeks.push({ week: wk, net, hours: acts.worked, hold, stress: round(p.meters.stress, 1), local: round(p.meters.local, 1), whip: round(p.meters.whip, 1), caucus: round(p.meters.caucus, 1) });
  const wrap = {
    week: wk, reveal: feed.pages[0] || null, feedWeek: wk, ledger: ledger.filter((e) => e.before != null).map((e) => ({ label: e.label, path: e.path, before: round(e.before, 1), after: round(e.after, 1), reasons: e.reasons.map((r) => ({ label: r.label, amount: round(r.amount, 2) })), dampeners: e.dampeners })),
    commentary: wt.commentary || [], doorstep: wt.doorstep || doorstep.prose || doorstep.text, gossip: feed.gossip.items, worldDesk: wt.world_desk, events: (wt.events || []).map((e) => e.candidate_id),
    anchors: anchors.map((a) => ({ id: a.id, title: a.title, fired: a.fired, outcome: a.outcome })), milestones, net, summary: wt.week_summary, debrief, objectives, promises, divisions, legislation, crossings, rivalNews, beats, menaces: { surfaced: menaces.surfaced, crossings: menaces.crossings }, election, source: wtSource,
    nextWeekTeaser: teaser(state, world), nextBriefing: wt.world_desk, ending: null, idle, advice, applause, playerPosts: postFx, sources, institutions: institutionNews(state, wk).map((n) => ({ board: n.board, text: n.text, urgent: !!n.urgent })), work: (p.office?.work || []).filter((x) => x.week === wk && x.narration).map((x) => ({ week: x.week, id: x.id, label: x.label, band: x.band, narration: x.narration, gm: !!x.gm })),
  };
  // the old chapter end (week 29) is now a milestone in a game that goes on (owner feedback 7 Dec)
  if (wk === CHAPTER_END_WEEK) wrap.chapter = chapterEnding(state, world);
  if (state.ending) wrap.ending = state.ending;
  state.wraps[wk] = { summary: wt.week_summary, net, nextBriefing: wt.world_desk, headlines: feed.pages.map((x) => x.lead.headline), advice: advice || undefined };
  state.lastWrap = wrap;
  pruneFeeds(state);
  compactState(state, world);
  state.phase = 'wrap';
  return { state, wrap, resolve: { menaces, anchors, docs, ctx: ctx1 } };
}

function fixedBlockEffects(state, world) {
  const p = state.player;
  const ctr = objCounters(state);
  const sitting = isSitting(world, state.week);
  // an invitation not accepted is an absence (owner rule 30: the player books every hour, the aide only suggests)
  const acc = new Set(p.acceptBlocks || []);
  const skipped = { has: (id) => !acc.has(id) };
  const pos = p.position || 'mp';
  if (pos !== 'mp' && pos !== 'senator') { /* no caucus, no House duty */ }
  else if (sitsOutside(state)) { /* an independent, or suspended: no caucus to attend and no whip keeping the book */ }
  else if (sitting) {
    if (skipped.has('caucus')) { ctr.caucusSkipped++; applyDelta(state, { path: 'caucus', amount: CAUCUS_SKIP.caucus, reason: 'Not at national caucus', kind: 'system' }); applyDelta(state, { path: 'whip', amount: CAUCUS_SKIP.whip, reason: 'Not at national caucus', kind: 'system' }); }
    else { ctr.caucusAttended++; applyDelta(state, { path: 'whip', amount: WEEKLY.caucusWhip, reason: 'At national caucus', kind: 'hours' }); applyDelta(state, { path: 'caucus', amount: WEEKLY.caucusCaucus, reason: 'At national caucus', kind: 'hours' }); }
    if (pos === 'mp' && !skipped.has('house_duty')) applyDelta(state, { path: 'whip', amount: WEEKLY.dutyWhip, reason: 'House duty done', kind: 'hours' });
  } else if (!skipped.has('caucus_phone')) ctr.caucusAttended++;
  // the climb to the December vote: the minority's arithmetic weighs on every government member (balance review)
  if (sitting && state.week >= 26 && state.week <= 28 && !state.flags.december_vote_held && p.party === (state.government?.party || 'PC')) {
    applyDelta(state, { path: 'stress', amount: 3 + (state.week - 26) * 2, reason: 'The budget vote looms', kind: 'event' });
  }
}
/** Writing activities planned without a submitted document: the LA drafts it at 0.5× (never a Flop). */
function aideDrafts(state, world) {
  const p = state.player;
  for (const a of p.hours.plan) {
    const kind = ACTIVITIES[a.activityId]?.writes;
    if (!kind || !a.hours || ['qp_question', 'maiden_speech'].includes(kind)) continue;
    const done = Object.values(p.docs).some((d) => d.week === state.week && d.kind === kind && ['judged', 'aide', 'applied'].includes(d.status));
    if (done) continue;
    const id = newDocument(state, world, kind, { activityId: a.activityId });
    const d = p.docs[id];
    d.text = ''; d.status = 'aide'; d.aide = true;
    d.result = { Q: 0.5, score: null, band: 'desk', mult: DESK_MULT, desk: true, flags: [] };
  }
}
/** Social circuit hours spread a little regard over caucus colleagues (queued, capped). */
function processSocial(state, world) {
  const items = state.queue.filter((q) => q.kind === 'social');
  state.queue = state.queue.filter((q) => q.kind !== 'social' && q.kind !== 'opens');
  const p = state.player;
  if (!items.length) return;
  const rng = rngFor(state, 'social');
  const colleagues = Object.values(state.ridings).map((r) => r.mp).filter((id) => id && id !== p.id && partyOf(state, world, id) === p.party).sort();
  for (const it of items) {
    const who = rng.shuffle(colleagues).slice(0, SOCIAL.people);
    for (const id of who) queueRegard(state, id, Math.max(1, Math.round((SOCIAL.regardPerHour * it.hours) / SOCIAL.people)), 'a drink at the Château', { source: 'hours' });
    if (p.people.deputy_whip) queueRegard(state, p.people.deputy_whip, 1, 'seen around the Hill', { source: 'hours' });
  }
}
function worldCtx(state, world, { anchors, moves, gossip, openers, voices, cartoon, cands, doorstep, ledger, startMeters, wp = null, S = null, slots = [], dueAdvice = false, postDigest = [] }) {
  S = S || situation(state, world);
  const said = (d) => truncWords(String(d.text || '').replace(/\s+/g, ' '), 30);
  const p = state.player;
  const ps = (state.press.playerStories[state.week] || [])[0] || (state.press.playerStories[state.week - 1] || [])[0];
  return {
    weeks: [state.week],
    ledgerDigest: ledger.filter((e) => e.before != null && Math.abs(e.after - e.before) >= 0.5).slice(0, 8).map((e) => `${e.label} ${round(e.before, 0)}→${round(e.after, 0)}: ${e.reasons.slice(0, 2).map((r) => r.label).join(', ')}`),
    candidates: cands, maxEvents: 2,
    anchorsDue: anchors.filter((a) => a.fired || a.branch).map((a) => ({ id: a.id, title: a.title, outcome: a.outcome, facts: (a.facts || []).slice(0, 4) })),
    npcMoves: moves.map((m) => ({ npc_id: m.npc_id, action: m.action, target: m.target, note: truncWords(m.note, 20) })),
    gossip: gossip.map((g) => ({ gossip_id: g.gossip_id, about: g.about, angle: g.angle })),
    inboxSlots: openers.map((o) => ({ slot_id: o.slotId, from_npc_id: o.from, purpose: truncWords(o.purpose, 20), reply_options: ['R-call', 'R-ignore'] })),
    commentaryVoices: voices.map((v) => ({ voice_id: v.voice_id, outlet: v.outlet, outlet_id: v.outletId || null, stance: v.stance, kind: v.kind, lang: v.lang || 'en' })),
    cartoon: cartoon ? { scene_id: cartoon.sceneId, cast: cartoon.cast.map((c) => ({ npc_id: c.npcId, name: c.npcId === p.id ? p.name : world.npcs[c.npcId]?.name || '', label: c.label })), props: cartoon.props, topic: cartoon.topic, caption: cartoonCaption(state, world, cartoon) } : null,
    // each outlet's planned lead (facts review: send the live GM the same plan the desk uses)
    outlets: (wp?.outlets || outletsForWeek(state, world)).map((o) => { const pl = wp?.plan?.[o.outlet_id]; return pl ? { outlet_id: o.outlet_id, kind: o.kind, lead_topic: pl.topic, lead_story: pl.title || null, headline_hint: pl.headline } : { outlet_id: o.outlet_id, kind: o.kind }; }),
    playerStory: ps ? { picked_up: true, outlet_id: ps.outletId, headline_hint: truncWords(ps.headline, 12), quotable: ps.quote } : { picked_up: false, outlet_id: null, headline_hint: null, quotable: null },
    newNpcSlots: [], headlineBand: [6, 16], doorstepHint: truncWords(doorstep.prose || doorstep.text, 25),
    // schema 1.2 (owner feedback 7 Dec): what the long-form fields are built from
    standings: `${S.ids.map((k) => `${k} ${S.seats[k]}`).join(', ')}; ${S.majority} for a majority; government: ${S.gov}${S.minority ? ' (minority)' : ''}`,
    playerActs: S.docs.slice(0, 4).map((d) => `${String(d.kind).replace(/_/g, ' ')} (${landed(d) === 'good' ? 'landed well' : landed(d) === 'bad' ? 'went badly' : 'passable'}): "${said(d)}"`),
    tvGraphics: tvGraphics(state, world, { S }).map((g) => ({ id: g.id, title: g.title, rows: g.rows.map((r) => `${r.label} ${r.value}${g.unit === '%' ? '%' : ''}${r.note ? ` (${r.note})` : ''}`).join('; '), foot: g.foot || '' })),
    playerPosts: postDigest.map((d) => ({ board: d.board, title: d.title, text: d.text, addressed: d.addressed.map((id) => world.npcs[id]?.name).filter(Boolean), issue: d.issueTitle || null })),
    forumSlots: slots.map((f) => ({ slot_id: f.slot_id, npc_id: f.npc_id, name: world.npcs[f.npc_id]?.name || '', party: world.npcs[f.npc_id]?.party || null, board: f.board, thread: f.thread || null, topic: truncWords(f.topic, 14), reply_to: f.reply_to || null, reply_to_slot: f.reply_to_slot || null, answers: f.prev || null, ...(f.minister ? { minister: true } : {}), ...(f.inst ? { fact: truncWords(f.inst.fact, 40) } : {}) })),
    coverage: specialStories(state, world, { S, odef: { id: 'ctx' } }).slice(0, 4).map((x) => ({ topic: x.topic, headline: x.headline, facts: truncWords(x.body.slice(0, x.topic === 'election' ? 4 : 2).join(' '), 150) })),
    adviceDue: !!dueAdvice, adviceHints: adviceHints(state, world, { S }),
    // the player's live scenes this turn: where a nomination fight, a leadership race or a campaign stands, and what
    // the player asked or answered in Question Period, planned and did in debates, on tour, in scrums
    liveScenes: liveLines(state, world),
    // the institutions around politics as they stand (the Bank Rate, the Court's docket and rulings, Rideau Hall,
    // the Auditor General, the First Ministers): facts for stories, columns, newscasts and the forums
    institutions: institutionLines(state, world),
    // the live scenes the game master may write: next week's Question Period, exchange by exchange, and the lines
    // of a leaders' debate held this week (who did well in each round is already decided)
    // ... and this turn's own work and coverage (a provincial member's question, a reporter's day in the Gallery):
    // a few short accounts the game master may rewrite from the desk's, the result already decided
    // ... and, at the end of a fast-forward, the replies the player's aides sent while the player was away
    sceneSlots: sceneSlotsFor(state, world),
  };
}
/** The scene slots of a world turn, in order of need: the live scenes, the aides' replies of a fast-forward, the player's own work. */
function sceneSlotsFor(state, world) {
  const cap = LIMITS.world_turn?.sceneLines || 20;
  const aide = aideSlots(state, { max: 5 });
  // a convention that sits next week takes the first places; the Question Period slots give way within the same cap
  const live = [...convSlots(state, world, state.week + 1), ...debateSlots(state, world), ...qpSlots(state, world, state.week + 1)];
  return [...live.slice(0, cap - aide.length), ...aide, ...workSlots(state, { max: 3 })].slice(0, cap).map(({ speaker_id, to_id, topic_id, ...x }) => x);
}
/** What a later world turn needs to know of an earlier week it also covers (a two-week turn, a fast-forward). */
export function bundleLines(week, ctx) {
  return [...(ctx?.ledgerDigest || []).map((l) => `wk ${week}: ${l}`), ...(ctx?.anchorsDue || []).filter((a) => a.outcome).map((a) => truncWords(`wk ${week}: ${a.title}: ${a.outcome}`, 40))];
}
/** The context of a world turn that covers several weeks: the normal context, with the earlier weeks in front. */
function bundleCtx(state, world, ctx, bundle) {
  const weeks = [...new Set([...bundle.weeks, state.week])].sort((a, b) => a - b);
  return { ...ctx, weeks, ledgerDigest: [...(bundle.lines || []).slice(-10), ...ctx.ledgerDigest.map((l) => `wk ${state.week}: ${l}`)].slice(-16), liveScenes: liveLines(state, world, { weeks: Math.max(2, weeks.length) }) };
}
const deskCache = new WeakMap();
function deskWorld(world) { if (!deskCache.has(world)) deskCache.set(world, createMockGM({ world, desk: true })); return deskCache.get(world); }
function teaser(state, world) {
  let next = world.anchorsByWeek?.[state.week + 1]?.[0];
  // only what will really happen here, under the name it will have here
  if (next) { try { const fit = fitAnchor(state, world, next); next = fit.ok ? fit.anchor || next : null; } catch { /* keep the title */ } }
  return next ? `Next week: ${next.title}` : isSitting(world, state.week + 1) ? 'Next week: the House sits.' : 'Next week: the riding.';
}
/** The slice ending (§6.6): fell → election called for 18 Feb 1980; survived → the alt-1980 epilogue. */
export function chapterEnding(state, world) {
  const fell = !!state.flags.govt_defeated;
  const p0 = state.player;
  return {
    kind: fell ? 'government_fell' : state.flags.december_vote_held ? 'government_survived' : 'chapter_end', week: state.week,
    title: fell ? 'Election called' : 'The government survives',
    text: fell ? `Parliament is dissolved. The country votes in ${state.electionDue ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][(+weekStart(state.electionDue.week).slice(5, 7) || 2) - 1] : 'the new year'}, and the campaign starts now.` : `The ${String(card(state, world, state.government?.pm)?.name || (state.government?.pm === p0.id ? p0.name : 'Clark')).split(' ').slice(-1)[0]} government lives into 1980, and the ${state.government?.minority === false ? 'majority' : 'minority'} goes on.`,
    broughtDown: !!state.flags.broughtDownGovernment, nextDoor: nextDoor(state, world),
  };
}
function pruneFeeds(state) {
  const keep = 8;
  for (const w of Object.keys(state.press.feed)) if (state.week - +w >= keep && !state.press.scrapbook.some((s) => s.week === +w)) delete state.press.feed[w];
  if (state.log.length > 4000) state.log.splice(0, state.log.length - 4000);
}

// ------------------------------------------------------------------------------------------------ fast-forward (§6.4)
/**
 * Does week `n` hold something the player has a part in and must be there for: a vote in the House, election day,
 * their own party's convention, a debate they are in, their nomination meeting, a by-election they are contesting?
 * Returns a reason in words, or null. A two-week turn does not run such a week on its own, and a fast-forward stops
 * before it (a nomination challenge or a confidence matter is never slept through).
 */
export function playerNeeded(state, world, n = state.week + 1) {
  const s = state, p = s.player;
  // a routine division is on the Order Paper a turn ahead and the player settles it with this turn's business; a
  // confidence vote, or a set piece, is a night of its own
  const v = s.house.pendingVotes.find((x) => (x.week === n && (x.confidence || x.setPiece)) || (x.confidence && x.week <= n));
  if (v) return v.confidence ? 'A vote of confidence is due in the House.' : 'A vote is due in the House.';
  if (s.electionDue && s.electionDue.week === n) return 'The country votes.';
  if ((s.races || []).some((r) => r.status === 'open' && r.conventionWeek === n && r.party === p.party)) return 'Your party chooses its leader.';
  // scenes the player has a part in: their own debate in a leadership race, the leaders' debate, the nomination meeting
  if ((s.races || []).some((r) => r.status === 'open' && r.candidates.some((c) => c.id === p.id) && raceDebateWeeks(r).includes(n))) return 'Your debate in the leadership race.';
  if (s.electionDue && s.electionDue.week - n === 3 && s.parties[p.party]?.leaderId === p.id) return 'The leaders\' debate.';
  if (p.contest?.kind === 'nomination' && p.contest.meetingWeek === n) return 'Your nomination meeting.';
  if (Object.values(s.house.byElections || {}).some((b) => b.status === 'called' && b.playerCandidate && b.pollingWeek === n)) return 'Polling day in your by-election.';
  return null;
}
/** Can the coming weeks fast-forward? Recess, no stop due. */
export function canFastForward(state, world) {
  return !isSitting(world, state.week + 1) && !stopConditions(state, world, state.week + 1).length && !state.ending && !aideStop(state, world) && !playerNeeded(state, world, state.week + 1);
}
/**
 * Fast-forward up to `maxWeeks` recess weeks from the wrap of the current week: each with the Standing Plan, halved
 * variance and no AI call per week; one digest call after the batch. Returns {state, weeks, stopReason, wraps}.
 */
export async function fastForward(state0, world, gm, { maxWeeks = 12, onProgress = null } = {}) {
  let state = state0;
  const weeks = [];
  const wraps = [];
  let stopReason = null;
  let last = null;
  let written = false; // the last week's world turn went to the game master with the whole batch in its context
  const lines = [];
  const lapsedCards = [];
  const useGm = !!gm && !gm.noDigest;
  // the player's aides keep the office going: everything that was waiting, and everything that arrives, is answered,
  // accepted, declined or held in the player's name (aides.js); nothing is left on read
  beginAway(state, world, { maxWeeks });
  for (let i = 0; i < maxWeeks; i++) {
    const w = state.week + 1;
    if (isSitting(world, w)) { stopReason = { kind: 'sitting', text: 'The House sits.' }; break; }
    const stops = stopConditions(state, world, w, last);
    if (stops.length) { stopReason = stops[0]; break; }
    // a week the player has a part in (election day, a convention, a nomination meeting) is never slept through
    const part = playerNeeded(state, world, w);
    if (part) { stopReason = { kind: 'needed', text: part }; break; }
    // something only the player can answer, of a kind the player asked to be stopped for
    const need = aideStop(state, world);
    if (need) { stopReason = need; break; }
    if (i === 0) aidesSweep(state, world, { mode: 'ff' });
    beginWeek(state, world, { autoPlan: true });
    aidesSweep(state, world, { mode: 'ff' });
    // The quiet weeks run at the desk. The week the batch is expected to end on gets the one world turn, built by
    // the same context builder as any turn (every context key, the live-scene record included) and told which
    // weeks it covers; if the batch ends early instead, the digest call below does the same job.
    const lastOne = useGm && (i === maxWeeks - 1 || isSitting(world, w + 1) || stopConditions(state, world, w + 1).length > 0);
    const r = await resolveWeek(state, world, gm, { halfVariance: true, noAI: !lastOne, onProgress, bundle: lastOne ? { weeks: weeks.slice(), lines: lines.slice() } : null });
    state = r.state;
    last = r.resolve;
    written = lastOne;
    lines.push(...bundleLines(w, r.resolve.ctx));
    weeks.push(w); wraps.push(r.wrap);
    if (state.ending) break;
    if (r.resolve.menaces.surfaced.length || r.resolve.menaces.crossings.length) { stopReason = { kind: 'scandal', text: r.resolve.menaces.surfaced.length ? 'Something from your past has surfaced in the papers. Read the wrap.' : 'A rumour about you has crossed a line.' }; break; }
  }
  const end = weeks[weeks.length - 1];
  if (weeks.length && written) state.wraps[end].digest = state.wraps[end].summary;
  else if (weeks.length && useGm && last?.ctx) {
    // the batch stopped on a week the desk wrote: one digest call, with the full context of that week and nothing to pick or fill
    const ctx = { ...last.ctx, weeks, ledgerDigest: lines.slice(-16), candidates: [], maxEvents: 0, inboxSlots: [], newNpcSlots: [], forumSlots: [], sceneSlots: aideSlots(state, { max: 5 }), commentaryVoices: [], cartoon: null, npcMoves: [], gossip: [], headlineBand: [5, 8], adviceDue: true, liveScenes: liveLines(state, world, { weeks: Math.max(2, weeks.length) }) };
    const res = await gm.call('world_turn', buildPayload(state, world, 'world_turn', { ctx }), {});
    const v = res?.ok ? res.result : null;
    if (v) {
      state.wraps[end].digest = v.week_summary;
      if (v.gm_advice && !res.desk) { state.wraps[end].advice = v.gm_advice; if (state.lastWrap?.week === end) state.lastWrap.advice = v.gm_advice; }
      if (!res.desk) keepAideLines(state, v.scene_lines || []);
    }
  }
  endAway(state, world, { weeks, stop: stopReason });
  return { state, weeks, stopReason, wraps, wrap: wraps[wraps.length - 1] || null, lapsed: lapsedCards };
}

/** Score a judged document now (the judgement is shown at once; effects apply at Resolve, D13). */
export function judgeDocument(state, world, doc, gmResult, { desk = false, qpSecond = null } = {}) {
  const s = scoreJudgement(state, world, doc, gmResult, { desk, qpSecond });
  doc.result = { ...s, quotable: gmResult.quotable, headline: gmResult.headline_if_picked_up, scores: gmResult.scores, reactions: gmResult.reactions };
  doc.status = 'judged';
  return doc.result;
}
export { DOC_KINDS };
void dyn; void isFirstWeekOfMonth; void validate;
