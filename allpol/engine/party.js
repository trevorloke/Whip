// The Party page's engine side: one view of where the player stands with parties (membership.js), with discipline
// (discipline.js) and with any move between parties (defection.js); the one weekly step continuity calls; the lines
// the game master reads; and the one door the API uses for every action.
import { SEAT_MODEL, projectRiding, regionalTargets, swingOf } from './seats.js';
import { transformShares, partyOf, foundParty, regionOfProv } from './parties.js';
import { EMERGENT_TEMPLATES, PRESSURE } from './rules/parties.js';
import { leaderNow } from './ministry.js';
import { card, isActive } from './npc.js';
import { freeHours } from './conversations.js';
import { weekStart } from './time.js';
import * as M from './membership.js';
import * as D from './discipline.js';
import * as X from './defection.js';
import { aftermathView, aftermathAct } from './aftermath.js';
import { liveRecord, liveSentence } from './liverecord.js';

const { mem, statusOf, hasParty, cardParty, formerParty, partyAdj, partyNick, nameOf, num, IND } = M;
const posOf = (state) => state.player?.position || 'mp';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const weekOf = (w) => { const [y, mo, d] = String(weekStart(w)).split('-'); return `the week of ${+d} ${MONTHS[+mo - 1]} ${y}`; };

/** The riding as it would vote today (no noise): the same projection an election uses. */
function projectHome(state, world, rid) {
  const r = world.ridingById[rid];
  const t = regionalTargets(state, world)[r.region] || {};
  return projectRiding(state, world, rid, swingOf(t, transformShares(state, world.regionVote1979[r.region] || {}, r.region)), { noise: false });
}

// ------------------------------------------------------------------------------------------------ the weekly step
/**
 * Everything party membership does in a week (continuity.tickContinuity calls it at Resolve, after the House has
 * voted). Returns {news: string[], moves: object[], stories: anchor[]}; the stories are full pieces for the papers.
 */
export function tickParty(state, world) {
  const news = [];
  const moves = [];
  mem(state);
  // NPCs: applications answered, members on probation seated, new moves, discipline in every caucus
  for (const x of [...X.npcProbations(state, world), ...X.npcMoves(state, world), ...D.npcDiscipline(state, world)]) { moves.push(x); news.push(x.text); }
  if (hasParty(state)) {
    news.push(...D.tickHearing(state, world));
    news.push(...D.tickDiscipline(state, world));
    news.push(...X.tickDefection(state, world));
    const base = M.tickMembershipBase(state, world);
    for (const t of base.news) (state.inbox.slips ||= []) && state.log.push({ week: state.week, type: 'party_quest', text: t });
  }
  // an NPC move is a story too when it changes the count
  for (const x of moves.filter((y) => ['expelled', 'welcomed', 'left', 'applied'].includes(y.kind)).slice(0, 2)) {
    const name = nameOf(state, world, x.id);
    M.tell(state, { id: `npc-${x.kind}-${x.id}`, title: { expelled: `${name} is expelled from the ${partyNick(state, x.from)}`, welcomed: `${name} joins the ${partyNick(state, x.to)}`, left: `${name} quits the ${partyNick(state, x.from)} to sit as an independent`, applied: `${name} asks to join the ${partyNick(state, x.to)}` }[x.kind], outcome: x.text.split('. ')[0], paras: [x.text] });
  }
  return { news, moves, stories: M.drainStories(state) };
}
/** Drop held items whose matter is settled (a hearing decided, an invitation answered, a new character). */
export function sweep(state) {
  if (!state.membership) return;
  const m = state.membership, p = state.player;
  const leads = statusOf(state) === 'member' && state.parties[p.party]?.leaderId === p.id;
  m.pending = (m.pending || []).filter((x) => {
    if (x.id === 'hearing') return !!m.case && !m.case.decided && !m.case.closed;
    if (x.id === 'application') return !!m.application && ['accepted', 'conditional', 'refused', 'deferred'].includes(m.application.status);
    if (x.id === 'courting') return !!m.courting && !m.courting.taken;
    if (x.id === 'reinstate') return m.status === 'suspended';
    if (x.id.startsWith('invite-')) return m.invitations.some((i) => `invite-${i.id}` === x.id && i.status === 'open');
    if (x.id.startsWith('npc-case-')) return leads && m.npcCases.some((c) => `npc-case-${c.npc}` === x.id && c.status === 'open');
    if (x.id.startsWith('npc-app-')) return leads && m.npcApps.some((a) => `npc-app-${a.id}` === x.id && a.status === 'pending');
    return true;
  });
}
/** What must stop a fast-forward (events.stopConditions adds these). */
export const partyStops = (state, world, w) => { try { if (!hasParty(state)) return []; sweep(state); return M.membershipStops(state, world, w); } catch { return []; } };

// ------------------------------------------------------------------------------------------------ the page
const HOW = { member: 'A member of', joined: 'Joined', returned: 'Returned to', left: 'Left to sit as an independent', walked: 'Walked out to sit as an independent', expelled: 'Expelled; sits as an independent', suspended: 'Suspended from caucus by', reinstated: 'Readmitted to' };
/** The dated party history for the Career record. */
export function historyView(state, world) {
  if (!hasParty(state)) return [];
  void world;
  return mem(state).history.map((h) => ({ week: h.week, when: h.week ? `In ${weekOf(h.week)}` : 'From the start', party: h.party, text: `${HOW[h.how] || h.how}${['left', 'walked', 'expelled'].includes(h.how) ? (h.from ? ` (from the ${partyAdj(state, h.from)} party)` : '') : ` the ${partyAdj(state, h.party === IND ? h.from : h.party)} party`}` }));
}
/** Other members who sit as independents (the independents' corner). */
export function corner(state, world) {
  const g = mem(state).group || [];
  return Object.entries(state.ridings || {}).filter(([, r]) => r.mp && r.mp !== state.player.id && isActive(state, world, r.mp) && partyOf(state, world, r.mp) === IND)
    .map(([rid, r]) => ({ id: r.mp, name: nameOf(state, world, r.mp), riding: world.ridingById[rid]?.name || '', inGroup: g.includes(r.mp), suspended: state.npcs[r.mp]?.suspended?.party || null }));
}
/** Members an independent might sound out about sitting together: those who think well of the player, the restless first. */
function prospects(state, world) {
  const g = mem(state).group || [];
  const rows = [];
  for (const [rid, r] of Object.entries(state.ridings || {})) {
    const id = r.mp;
    if (!id || id === state.player.id || g.includes(id) || !isActive(state, world, id)) continue;
    const k = partyOf(state, world, id);
    if (leaderNow(state, k) === id) continue;
    const rel = state.npcs[id]?.rel;
    if (k !== IND && !(rel?.memory || []).length) continue; // only people who know the player
    const rg = M.regardOf(state, world, id);
    if (rg < 15 && k !== IND) continue;
    rows.push({ id, name: nameOf(state, world, id), party: k, partyName: k === IND ? 'Independent' : partyAdj(state, k), riding: world.ridingById[rid]?.name || '', regard: rg >= 40 ? 'a friend' : rg >= 15 ? 'well disposed' : 'barely knows you', score: rg + (state.parties[k]?.discontent || 0) / 2 });
  }
  return rows.sort((a, b) => b.score - a.score).slice(0, 6).map(({ score, ...x }) => x);
}
/**
 * Everything the Party page shows. null for a position with no party (the Gallery): it never sees any of this.
 */
export function partyView(state, world) {
  if (!hasParty(state)) return null;
  const m = mem(state), p = state.player, st = statusOf(state), pos = posOf(state);
  const party = cardParty(state), former = formerParty(state);
  const A = M.arithmetic(state);
  const leader = party ? leaderNow(state, party) : null;
  const leads = !!party && state.parties[party]?.leaderId === p.id;
  let odds = null;
  if (st === 'independent') { M.setIndepVote(state, world); try { odds = M.indepOdds(state, world, projectHome); } catch { odds = null; } }
  const court = X.courting(state, world);
  sweep(state);
  const seat = M.holdsSeat(state);
  const statusLine = st === 'member' ? `You are a member of the ${partyAdj(state, party)} ${M.caucusPos(state) ? 'caucus' : 'party'}${leads ? ', and its leader' : ''}.`
    : st === 'suspended' ? `You are suspended from the ${partyAdj(state, party)} caucus. You keep your party card; you sit apart, outside its rooms and its whip.`
      : `You sit as an independent${former ? `, having ${m.left?.how === 'expelled' ? 'been expelled from' : 'left'} the ${partyAdj(state, former)} party ${m.left ? `in ${weekOf(m.left.week)}` : ''}` : ''}.`;
  return {
    status: st, statusLine, party, partyName: party ? partyAdj(state, party) : null, former, formerName: former ? partyAdj(state, former) : null, position: pos, seat, leads,
    leader: leader && leader !== p.id ? { id: leader, name: nameOf(state, world, leader) } : null,
    footing: p.footing || null,
    arithmetic: { ...A, line: M.arithmeticLine(state, world, null), mineDecides: seat && A.minority && A.short <= 3 },
    leave: M.leavePreview(state, world),
    discipline: D.disciplineView(state, world),
    hearing: m.case && !m.case.closed && !(m.case.decided && state.week - m.case.decided.week > 2) ? D.hearingScene(state, world) : null,
    application: X.applicationView(state, world),
    applyTo: st !== 'member' || !leads ? X.applyOptions(state, world) : [],
    found: foundOptions(state, world),
    approaches: Object.entries(X.APPROACH).map(([id, a]) => ({ id, ...a })),
    terms: { post: M.caucusPos(state) ? Object.entries(X.TERMS.post).map(([id, t]) => ({ id, label: t.label })) : [], nomination: !p.ridingDeferred && ['mp', 'candidate', 'mla', 'mayor'].includes(pos) ? Object.entries(X.TERMS.nomination).filter(([id]) => id !== 'other' || pos === 'candidate').map(([id, t]) => ({ id, label: t.label })) : [], debts: true },
    invitations: X.invitationsView(state, world),
    cases: D.casesView(state, world),
    applicants: X.applicantsView(state, world),
    courting: court ? { motion: court.motion, margin: court.margin, taken: court.taken, offers: court.offers.map((o) => ({ side: o.side, party: o.party, partyName: partyAdj(state, o.party), from: nameOf(state, world, o.from), vote: o.vote, text: o.text })) } : null,
    aftermath: aftermathView(state, world),
    quests: st === 'independent' ? M.questsView(state) : [],
    prospects: st === 'independent' && pos === 'mp' && seat ? prospects(state, world) : [],
    corner: st !== 'member' && pos === 'mp' ? corner(state, world) : [],
    group: (m.group || []).map((id) => ({ id, name: nameOf(state, world, id) })), groupRecognised: !!m.groupRecognised,
    odds, fallout: m.fallout && state.week - m.fallout.week <= 8 ? { ...m.fallout, stayed: m.fallout.stayed.map((id) => ({ id, name: nameOf(state, world, id) })), turned: m.fallout.turned.map((id) => ({ id, name: nameOf(state, world, id) })) } : null,
    left: m.left || null, history: historyView(state, world), pending: m.pending.slice(), cooling: Object.entries(m.cooling || {}).filter(([, w]) => w > state.week).map(([k, w]) => ({ party: k, name: partyAdj(state, k), weeks: w - state.week })),
    past: (m.pastApplications || []).slice(-4).reverse().map((x) => ({ ...x, name: partyAdj(state, x.party) })),
    nominationVote: m.nominationVote && m.nominationVote.party === party ? { ...m.nominationVote, weeksLeft: Math.max(0, m.nominationVote.week - state.week), riding: world.ridingById[m.nominationVote.riding]?.name || '' } : null,
    nominationGuarantee: m.nominationGuarantee?.party === party ? m.nominationGuarantee.kind : null,
    probation: m.probation ? { party: m.probation.party, name: partyAdj(state, m.probation.party), weeksLeft: Math.max(0, m.probation.until - state.week) } : null,
    freeHours: freeHours(state),
  };
}
/** What happened this turn between the player and the parties, for the turn report (the player's own, private items included). */
export function partyTurn(state, world, weeks = null) {
  if (!hasParty(state)) return null;
  const span = weeks?.length ? weeks : [state.week];
  const from = Math.min(...span);
  let rec = [];
  try { rec = liveRecord(state, world, { weeks: state.week - from + 1 }).filter((e) => e.kind === 'party' && e.what); } catch { rec = []; }
  const m = mem(state);
  const lines = rec.slice(-6).map((e) => liveSentence(state, e, { name: 'You' }).replace(/^You (was|is|has|sits)\b/, (x, v) => `You ${{ was: 'were', is: 'are', has: 'have', sits: 'sit' }[v]}`));
  if (!lines.length && !m.pending.length) return null;
  return { status: statusOf(state), lines, pending: m.pending.map((x) => ({ text: x.text, href: x.href || '#party' })) };
}
/** A short label for the player's standing (signatures, name tags, the Career head). */
export function membershipTag(state, world) {
  if (!hasParty(state)) return null;
  const st = statusOf(state), m = mem(state);
  void world;
  if (st === 'member') return null;
  if (st === 'suspended') return `Suspended from the ${partyAdj(state, m.home)} caucus`;
  return 'Independent';
}

// ------------------------------------------------------------------------------------------------ for the game master
/**
 * Where the player stands with parties, as short fact lines for every GM context (world_turn, npc_turn, judge,
 * gm_answer and the live scenes read them through live.liveStatus). A line that is not public knowledge says so.
 */
export function partyLines(state, world) {
  if (!hasParty(state)) return [];
  const m = mem(state), p = state.player, st = statusOf(state), out = [];
  const party = cardParty(state), former = formerParty(state);
  const A = M.arithmetic(state);
  if (st === 'independent') out.push(`Party membership: ${p.name} sits as an INDEPENDENT (no caucus, no whip, free votes)${former ? `, having ${m.left?.how === 'expelled' ? 'been expelled from' : m.left?.how === 'walked' ? 'walked out of a hearing and left' : 'left'} the ${partyAdj(state, former)} party in week ${m.left?.week ?? m.since}${m.left?.reason && m.left.how !== 'expelled' ? ` (${M.REASONS[m.left.reason]?.label.toLowerCase()})` : ''}${m.left?.quote ? `, saying: "${m.left.quote}"` : ''}` : ''}. ${M.holdsSeat(state) ? M.arithmeticLine(state, world, null) : ''}`.trim());
  else if (st === 'suspended') out.push(`Party membership: ${p.name} is SUSPENDED from the ${partyAdj(state, party)} caucus (since week ${m.suspension?.week}; sits apart, no whip, free votes; still a party member). The way back: ${m.suspension?.way || 'the whip decides'}.`);
  else if (m.stage > 0 || m.heat >= 15) out.push(`Party discipline (private plan, not public): the ${partyAdj(state, party)} ${D.roomOf(state).officer.replace(/^the /, '')} has ${['a note on', 'privately warned', 'formally warned', 'called to a hearing'][m.stage] || 'a note on'} ${p.name}; on file: ${m.offences.slice(-3).map((o) => o.text).join('; ') || 'nothing yet'}.`);
  const c = m.case;
  if (c && !c.decided && !c.closed) out.push(`Party hearing: ${p.name} is called before ${D.roomOf(state).body} of the ${partyAdj(state, c.party)} party ${c.hearingWeek - state.week <= 0 ? 'this week' : `in ${num(c.hearingWeek - state.week)} week(s)`}; charges: ${c.charges.slice(-3).map((o) => o.text).join('; ')}; possible outcomes: cleared, suspended, expelled. The leader and named colleagues decide.`);
  if (c?.decided && state.week - c.decided.week <= 2) out.push(`Party hearing decided in week ${c.decided.week}: ${c.decided.outcome}; reasons: ${c.decided.reasons.join('; ')}.`);
  const app = m.application;
  if (app) {
    const pub = app.approach === 'public' || !!app.leaked;
    const who = app.who ? `; the leader was ${app.who.leader}, the caucus ${app.who.caucus}${app.who.riding ? `, the riding association ${app.who.riding}` : ''}` : '';
    out.push(`Party application${pub ? '' : ' (private plan, not public)'}: ${p.name} has asked ${app.approach === 'quiet' ? `quietly, through ${nameOf(state, world, app.goBetween) || 'a go-between'},` : app.approach === 'direct' ? 'the leader directly' : 'in public'} to join the ${partyAdj(state, app.party)} party; status: ${app.status}${['pending', 'deferred'].includes(app.status) ? `, decision due in ${num(Math.max(0, app.decisionWeek - state.week))} week(s)` : ''}${who}${app.conditions?.length ? `; conditions: ${app.conditions.map((x) => x.text).join('; ')}` : ''}${app.reasons?.length ? `; reasons given: ${app.reasons.join('; ')}` : ''}${app.leaked ? '; it has leaked' : ''}.`);
  }
  if (m.probation) out.push(`Party understanding (private plan, not public): the ${partyNick(state, m.probation.party)} will take ${p.name} after ${num(Math.max(0, m.probation.until - state.week))} more week(s) as an independent.`);
  for (const inv of m.invitations.filter((x) => x.status === 'open')) out.push(`Party invitation (private plan, not public): ${nameOf(state, world, inv.from) || 'a leader'} has invited ${p.name} to join the ${partyAdj(state, inv.party)} party; unanswered.`);
  if (m.courting && !m.courting.taken) out.push(`Free vote (private plan, not public): government and opposition are both courting ${p.name}'s vote on the confidence motion; by the whips' count it stands within ${num(Math.abs(m.courting.margin))}.`);
  const open = m.npcCases.filter((x) => x.status === 'open');
  if (open.length) out.push(`As leader, ${p.name} has a discipline case to decide against ${open.map((x) => nameOf(state, world, x.npc)).join(', ')}.`);
  const wait = m.npcApps.filter((x) => x.status === 'pending' && x.held && x.to === p.party);
  if (wait.length) out.push(`As leader, ${p.name} must decide whether to admit ${wait.map((x) => nameOf(state, world, x.npc)).join(', ')} to the caucus.`);
  const moves = (state.log || []).filter((l) => l.week >= state.week - 1 && ['npc_crossed', 'npc_expelled', 'npc_suspended', 'npc_applied', 'npc_refused'].includes(l.type)).slice(-2);
  for (const l of moves) out.push(`Members on the move (week ${l.week}): ${nameOf(state, world, l.id)} ${{ npc_crossed: l.to === IND ? `left the ${partyNick(state, l.from)} to sit as an independent` : `joined the ${partyNick(state, l.to)}`, npc_expelled: `was expelled by the ${partyNick(state, l.from)}`, npc_suspended: `was suspended by the ${partyNick(state, l.from)}`, npc_applied: `applied to join the ${partyNick(state, l.to)}`, npc_refused: `was refused by the ${partyNick(state, l.to)}` }[l.type]}.`);
  void A; void card;
  return out.slice(0, 6);
}
/** What the desk would raise with the player about their party standing (advice hints; short). */
export function partyHints(state, world) {
  if (!hasParty(state)) return [];
  const m = mem(state), st = statusOf(state), out = [];
  void world;
  if (m.case && !m.case.decided && !m.case.closed) out.push('a caucus hearing is called: line up friends in the room and prepare a defence before it meets');
  else if (st === 'member' && m.stage === 2) out.push('formally warned by the whip: one more breach goes to a hearing; answer the warning or hold the line');
  else if (st === 'member' && m.stage === 1) out.push('privately warned by the whip: answer it on the Party page');
  if (st === 'suspended') out.push('suspended from caucus: walk the way back shown on the Party page');
  if (st === 'independent') out.push(m.application ? 'an independent with an application pending: press the case with the leader, the caucus and the riding' : 'sits as an independent: build the personal vote at home, or apply to a party');
  if (m.application?.status === 'accepted' || m.application?.status === 'conditional') out.push('a party has said yes: answer the offer before it lapses');
  if (m.invitations.some((x) => x.status === 'open')) out.push('an invitation from another party is unanswered');
  if (m.courting && !m.courting.taken) out.push('both sides want the player\'s free vote on confidence: decide, and name a price');
  return out.slice(0, 3);
}

/** The desk's private word on the player's party standing: what it is costing, and what to do next (full sentences). */
export function partyAdvice(state, world) {
  if (!hasParty(state)) return { cost: null, next: [] };
  const m = mem(state), p = state.player, st = statusOf(state);
  const next = [];
  let cost = null;
  const R = D.roomOf(state);
  const c = m.case && !m.case.decided && !m.case.closed ? m.case : null;
  if (c) {
    const friends = M.caucusPos(state) ? M.voicesIn(state, world, c.party, 8).filter((v) => v.regard >= 15) : [];
    cost = `You are called before ${R.body}. The file says that ${c.charges.slice(-2).map((o) => D.youDid(o)).join(', and that ')}. Nothing else this turn matters as much.`;
    next.push(friends.length ? `Before the hearing, speak to ${friends.slice(0, 2).map((f) => f.name).join(' and ')}: a colleague who rises for you is worth more than anything you can say for yourself.` : 'You have no friend in that room who will rise for you. Make one before the hearing: a favour done this week is remembered next week.');
    next.push('Write your defence before you walk in: answer the charges by name, speak to the riding, and say what you will do next. The room reads it the way the press would.');
  } else if (st === 'member' && m.stage >= 1) {
    cost = m.stage === 2 ? `You have a formal warning on file with ${R.officer}. One more breach goes to ${R.body}, and the whip has the heat at ${Math.round(m.heat)} with the hearing line at ${D.LINES.hearing}.` : `${R.officer === 'the whip' ? 'The whip' : 'The party'} has had a private word with you. It stays private only if it stops.`;
    next.push('Answer the warning on your Party page: an apology cools the file most, a good reason in your own words cools it and costs nothing, and defiance plays well at home and badly upstairs.');
  } else if (st === 'suspended') {
    cost = `You are outside the ${partyAdj(state, m.home)} caucus. The seat counts against the party while you are out, and both sides know your vote is loose.`;
    next.push(`The way back: ${D.wayBack(state, world).filter((r) => !r.met).map((r) => r.text).join(' ') || 'it is walked: ask the whip to lift the suspension.'}`);
  } else if (st === 'independent') {
    const app = m.application;
    if (app && ['pending', 'deferred'].includes(app.status)) next.push(`Your application to the ${partyNick(state, app.party)} is decided in ${num(Math.max(0, app.decisionWeek - state.week))} week${app.decisionWeek - state.week === 1 ? '' : 's'}. Three sets of people decide: the leader, the caucus and the riding association. Press whichever is against you.`);
    else if (M.holdsSeat(state)) next.push(`You answer to nobody now, which means nobody campaigns for you. Your personal vote at home is what re-elects you: riding events, casework and your own association count for more than anything said in Ottawa.${M.arithmetic(state).minority ? ' In this Parliament your vote can decide a division: let both whips know it is not given away.' : ''}`);
    else next.push('Without a party there is no nomination, no lists and no money but your own. Decide soon whether you are building an independent campaign or looking for a new home.');
  }
  if (m.application && ['accepted', 'conditional'].includes(m.application.status)) next.unshift(`The ${partyNick(state, m.application.party)} have said yes. The offer lapses if you leave it: answer it on your Party page.`);
  if (m.invitations.some((x) => x.status === 'open')) { const inv = m.invitations.find((x) => x.status === 'open'); next.unshift(`${nameOf(state, world, inv.from) || 'A leader'} is waiting for an answer to the invitation. Accept, decline or ask for more, but answer: an invitation left on the desk is an insult by the fourth week.`); }
  if (m.courting && !m.courting.taken) next.unshift('Both sides want your vote on the confidence motion. Decide what you want for it before the bells ring; after them it is worth nothing.');
  void p;
  return { cost, next: next.slice(0, 2) };
}

// ------------------------------------------------------------------------------------------------ the one door for actions
/**
 * Every party action the player can take. act → args:
 *  leave {reason, text} · answer-warning {how, text} · hearing {act, arg} · ask-return ·
 *  apply {party, approach, goBetween, sponsors, terms, letter} · press {act, text} · withdraw · take-offer {style, reason, text} ·
 *  decline-offer · ack-application · invitation {id, how, style, ask} · court {side} · sound-out {npcId} ·
 *  aftermath {id, choice, text} · open-case {npcId, why} · decide-case {id, decision} · decide-applicant {id, decision}
 */
export function partyAct(state, world, act, a = {}) {
  if (!hasParty(state)) return { ok: false, error: 'A Press Gallery reporter belongs to no party.' };
  switch (act) {
    case 'leave': return M.leaveParty(state, world, a);
    case 'answer-warning': return D.answerWarning(state, world, a.how, a.text || '');
    case 'hearing': return D.hearingAct(state, world, a.act, a.arg ?? null);
    case 'ask-return': { const r = D.askReturn(state, world); if (r.ok) M.release(state, 'reinstate'); return r; }
    case 'apply': return X.applyToParty(state, world, a);
    case 'found': return foundNewParty(state, world, a);
    case 'press': return X.pressCase(state, world, a.act, a.text || '');
    case 'withdraw': return X.withdrawApplication(state, world);
    case 'take-offer': return X.takeOffer(state, world, a);
    case 'decline-offer': return X.declineOffer(state, world);
    case 'ack-application': return X.ackApplication(state);
    case 'invitation': return X.answerInvitation(state, world, a.id, a.how, a);
    case 'court': return X.answerCourting(state, world, a.side);
    case 'sound-out': return M.soundOut(state, world, a.npcId, freeHours(state));
    case 'open-case': return D.openNpcCase(state, world, a.npcId, a.why || '');
    case 'decide-case': return D.decideNpcCase(state, world, a.id, a.decision);
    case 'decide-applicant': return X.decideNpcApp(state, world, a.id, a.decision);
    case 'aftermath': return aftermathAct(state, world, a.id, a.choice, a.text || '', freeHours(state));
    case 'ack': M.release(state, a.id); return { ok: true };
    default: return { ok: false, error: 'No such action.' };
  }
}
export { mem, statusOf, hasParty, cardParty, formerParty, IND };
export const outsideCaucus = M.outsideCaucus;
export const noteVote = D.noteVote;
export const afterConfidence = X.afterConfidence;
void SEAT_MODEL;

// ------------------------------------------------------------------------------------------------ a party of your own (batch 9)
/**
 * The movements the player could found a party on: every cause whose template has no living party, with how ready the
 * country is (its pressure), plus a party of the player's own naming. Ready means members will come: below that, the
 * founding is a lonely press conference.
 */
export function foundOptions(state, world) {
  const p = state.player;
  if (!hasParty(state) || posOf(state) === 'media') return [];
  const alive = new Set(Object.values(state.parties).filter((x) => !['defunct', 'merged'].includes(x.status)).map((x) => x.template).filter(Boolean));
  const ps = state.partySystem?.pressures || {};
  const out = Object.entries(PRESSURE.causes).filter(([, c]) => c.template !== 'successor' && !alive.has(c.template)).map(([cause, c]) => {
    const t = EMERGENT_TEMPLATES[c.template];
    const pr = Math.round(ps[cause]?.value || 0);
    return { id: c.template, cause, name: t.name, short: t.short, label: c.label, readiness: pr, note: `${c.label}: ${pr >= 60 ? 'the country is ready; members and money will come' : pr >= 30 ? 'a real following, not yet a wave' : 'a handful of believers so far'}. Strong in ${(t.regions || []).join(' and ') || 'no region yet'}.` };
  });
  out.push({ id: 'own', cause: 'own', name: 'A party of your own naming', short: null, label: 'Your own cause', readiness: Math.round(Math.min(60, (p.meters?.profile || 0))), note: 'Your name and your platform: strong where you are known, nowhere else at first.' });
  return out;
}
/** Found a new party and lead it: the old party is left behind (its leadership too), the new one starts in your region. */
export function foundNewParty(state, world, { template = 'own', name = '', short = '' } = {}) {
  const p = state.player;
  if (!hasParty(state) || posOf(state) === 'media') return { ok: false, error: 'The Press Gallery founds no parties.' };
  if (state.flags?.campaign) return { ok: false, error: 'Not in the middle of a general election: found it when the writ is over.' };
  if ((p.meters?.profile || 0) < 20) return { ok: false, error: 'Nobody would come yet: build a public profile first (Profile 20).' };
  const opt = foundOptions(state, world).find((o) => o.id === template);
  if (!opt) return { ok: false, error: 'That movement already has a party. You can apply to join it instead.' };
  const region = regionOfProv(world.ridingById?.[p.ridingId]?.prov) || 'Ontario';
  const nm = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const def = template === 'own' ? { ...EMERGENT_TEMPLATES.successor, name: nm || `${region} Reform Party`, short: String(short || '').trim().slice(0, 16) || (nm ? nm.split(' ')[0] : region), colour: '#6b4fa0', ideology: { ...(state.parties[cardParty(state)]?.ideology || EMERGENT_TEMPLATES.successor.ideology) }, startShare: { [region]: 0.05 } } : null;
  const id = foundParty(state, world, template === 'own' ? 'successor' : template, { cause: opt.cause, def, founderId: p.id, region });
  if (!id) return { ok: false, error: 'That movement already has a party.' };
  const r = M.joinParty(state, world, id, { via: 'founded', style: 'walk' });
  if (r && r.ok === false) { state.parties[id].status = 'defunct'; return r; }
  state.parties[id].leaderId = p.id;
  const P = state.parties[id];
  (state.continuityWire ||= []).push({ week: state.week, text: `${p.name} founds the ${P.name} and will lead it${opt.readiness >= 60 ? '; the founding meeting fills the hall' : ''}.` });
  state.log.push({ week: state.week, type: 'party_founded', party: id, by: 'player' });
  M.tell(state, { id: `found-${id}`, title: `You found the ${P.name}`, outcome: `${p.name} has founded the ${P.name} and leads it`, paras: [`The founding meeting is in a rented hall with a borrowed sound system and more reporters than anyone expected. You are the leader of the ${P.name}: its platform is yours to write, its candidates yours to find, and its first convention a year away.`] });
  return { ok: true, party: id, name: P.name, text: `You have founded the ${P.name}, and you lead it.` };
}
