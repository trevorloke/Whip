// View models (ARCH §8.1–§8.2). Plain JSON, no URLs, every person a `Who`, every party an id. CLIENT renders these
// without reshaping; ART's render functions accept the §8.2 shapes. This file is the binding reference.
//
// @typedef {{id:string, name:string, kind:'real'|'fictional'|'generated'|'player', party:string|null, role:string,
//   ridingName?:string, gender:'m'|'f'|'?', born:number|null, real:boolean, look:object|null, mood?:string,
//   expression?:string, regard?:{label:string, range:[number,number]|null, band5:number}}} Who
// @typedef {{id, name, kind, mastheadStyle, lang, motto}} OutletRef
// @typedef {{outlet:OutletRef, date, dateLine, edition, price, lead:object, stories:object[], poll:Poll|null,
//   cartoon:Cartoon|null, columns:object[], letters:object[], weather?:string}} FrontPage
// @typedef {{week, ticker, pages:FrontPage[], tv, radio, cartoon:Cartoon|null, gossip, hansard:HansardEntry[], poll:Poll|null, wire}} Feed
// @typedef {{sceneId, cast:{who:Who, label:string|null}[], props, caption, outletName, signature}} Cartoon
// @typedef {{pollster, published, national, series, footnote:string[]}} Poll
// @typedef {{date, speaker:Who, riding, lang, text, translation:boolean, interjections:string[], kind}} HansardEntry
// @typedef {{seats:object[], division?:object}} ChamberView
// @typedef {{provinces:object, hemicycle:object}} MapView
// @typedef {{id, title, text, icon, tier, week, hidden}} Milestone
// @typedef {{date, dow, entries:{time?, label, kind, ref?}[]}} DiaryDay
// @typedef {object} DeskView  see ARCH §8.1
// @typedef {{docId, band, score, Q, scores, flags, weakest, strongest, desk, held, preview, pickup, hansard?, heckle?, minister?, edge?, milestones}} DocResult
// @typedef {{threadId, speaker:Who, reply, mood, expression, intent, deal, promise?, allowance, closed}} ExchangeResult
// @typedef {{week, reveal:FrontPage|null, feed:Feed|null, ledger, commentary, doorstep, gossip, worldDesk, events, milestones, nextWeekTeaser, ending}} WrapView
import { fillWork } from './posfiles.js';
import { confidenceView } from './confidence.js';
import { partyWhip, officersNow } from './ministry.js';
import { whipOf } from './membership.js';
import { homeBase } from './home.js';
import { conventionDiary } from './conventions.js';
import { racesView } from './continuity.js';
import { awayView, instructionsView, aideStop } from './aides.js';
import { letterOptions } from './post.js';
import { pollingBrief, campaignView, electionsView } from './elections.js';
import { whoOf, outletRef, MOOD_EXPRESSION, roleOf } from './who.js';
import { weekLabel, turnLabel, era as eraOf, diary, sittingInfo, longDate, weekStart, addDays, isSitting as isSittingWeek, dayLabel, weekdayIndex } from './time.js';
import { ACTIVITIES, FIXED_SITTING, FIXED_RECESS } from './rules/activities.js';
const FIXED_BLOCKS = { ...FIXED_SITTING, ...FIXED_RECESS };
import { METER_LABELS, POSTS } from './rules/thresholds.js';
import { DOC_KINDS } from './rules/writing.js';
import { validatePlan, expected, repeatFactor, availableActivities, fixedBlocks } from './activities.js';
import { bars as patronBars, shownBars, gates, nextDoor, merit, BAR_LABELS } from './careers.js';
import { ladderMerit, ladderOf, rungLabel } from './ladders.js';
import { ministerOf } from './cabinet.js';
import { partyIds, partyOf } from './parties.js';
import { seatPlan, tallyBand, members, partyLine } from './house.js';
import { qpDay, qpDone } from './live.js';
import { billsView, billView, paperView } from './legislation.js';
import { pollView, cartoonView, hansardEntry } from './press.js';
import { POLL_DISCLAIMER, aggregate, pollsterName } from './polls.js';
import { regardView, card, relOf } from './npc.js';
import { allowance as allowanceOf, inRolodex } from './conversations.js';
import { indicatorsAt } from './econ.js';
import { pitchable } from './events.js';
import { round, clamp } from './util.js';
import { historyView, membershipTag, partyTurn } from './party.js';
import { sitsOutside } from './parties.js';
import { netAverage } from './compact.js';
import { view as asksView } from './asks.js';
import { folders, standing, diary as fortnight } from './claims.js';
import { nextMove } from './rivals.js';
import { notice, step as nextStep, quiet } from './next.js';
import { book } from './word.js';

const PARTY_SET = ['PC', 'LIB', 'NDP', 'SC', 'OTH'];
const band3 = (v) => (v < 30 ? 'low' : v >= 70 ? 'high' : 'ok');
const evidenceBand = (e) => (e >= 6 ? 'hot' : e >= 3 ? 'warm' : 'cold');
const who = (s, w, id, o) => whoOf(s, w, id, o);

// ------------------------------------------------------------------------------------------------ the Desk
/** @returns {DeskView} */
export function deskView(state, world, { gm = null, canFF = false } = {}) {
  const p = state.player;
  const m = p.meters;
  const v = validatePlan(state, world, p.hours.plan || []);
  const plan = (p.hours.plan || []).map((a) => {
    const A = ACTIVITIES[a.activityId] || {};
    const rf = repeatFactor(state, a.activityId);
    return { activityId: a.activityId, label: A.label || a.activityId, hours: a.hours, min: A.hours?.[0] ?? 0, max: A.hours?.[1] ?? 0, step: A.step ?? 1, writes: A.writes || null,
      expected: safe(() => expected(state, world, a), []), dampener: rf < 0.999 ? `Repeat ×${round(rf, 2)}` : null };
  });
  const latest = state.polls.published.slice(-1)[0] || null;
  const gmS = gm?.status ? gm.status() : { mode: 'desk', online: false, ink: null };
  const sinfo = safe(() => sittingInfo(world, state.week), null);
  return {
    week: state.week, dateLabel: (state.settings.turnWeeks ?? 2) >= 2 ? turnLabel(state.week) : weekLabel(state.week), weekDates: weekLabel(state.week), era: state.era || eraOf(state.week), sitting: !!state.house.sitting, phase: state.phase,
    sessionLabel: state.flags.campaign && state.electionDue ? (() => { const n = Math.max(0, state.electionDue.week - state.week); return n === 0 ? 'Election campaign: polling day is this week' : `Election campaign: polling day in ${n} week${n === 1 ? '' : 's'}`; })() : sinfo?.label || (state.house.sitting ? 'The House sits' : 'Recess'),
    turnWeeks: state.phase === 'open' && (state.settings.turnWeeks ?? 2) >= 2 ? 2 : 1, parliament: state.parliament || 31, electionDue: state.electionDue || null,
    races: safe(() => racesView(state, world), []),
    campaign: safe(() => campaignView(state, world), null),
    hours: { budget: p.hours.budget, fixed: fixedBlocks(state, world).map((f) => ({ id: f.id, label: f.label || FIXED_BLOCKS[f.id]?.label || f.id, hours: f.hours, accepted: !!f.accepted, declined: !!f.declined, withDuty: f.id === 'travel' })), plan, free: v.free, suggested: (p.hours.suggested || []).map((a) => ({ activityId: a.activityId, label: ACTIVITIES[a.activityId]?.label || a.activityId, hours: a.hours })), warnings: [...(v.errors || []), ...(v.warnings || [])] },
    bars: summaryBars(state, world),
    stateBlock: {
      gallup: latest ? { published: true, week: latest.week, national: latest.national, footnote: latest.footnote || [] } : null,
      rumour: round(p.menaces.rumour, 1), nerve: round(p.menaces.nerve, 1), evidenceBand: evidenceBand(p.menaces.evidence),
      arcs: Object.values(state.arcs).filter((a) => a.status === 'open').map((a) => ({ id: a.id, title: a.title, due: a.dueWeek ?? null, progress: round(a.progress ?? (a.phase || 0) / Math.max(1, a.phases || 1), 2) })),
      promises: p.promises.filter((x) => x.status === 'open').map((x) => ({ to: who(state, world, x.to), text: x.text, due: x.dueWeek })),
      confidence: shownBars(state).map((b) => ({ patron: b.id, label: b.label, value: b.value, band: b.band })),
    },
    briefing: {
      digest: (state.lastWrap?.anchors || []).filter((a) => a.fired).map((a) => ({ text: a.outcome || a.title, tag: 'history' })),
      gossip: (state.press.gossip[state.week - 1] || []).map((g) => ({ id: g.gossip_id, text: g.text || g.angle, status: g.status || 'rumour' })),
      houseBusiness: state.house.pendingVotes.map((x) => ({ id: x.id, motion: x.motion, week: x.week, dateLabel: x.day != null ? dayLabel(x.week, x.day) : null, confidence: !!x.confidence, vote: x.playerVote || null, line: partyLine(state, x) })),
      worldDesk: state.briefing?.narrative || null,
      intray: { slips: openSlips(state).length, letters: state.inbox.letters.filter((l) => !l.answered).length, cards: state.hand.length },
    },
    hooks: (state.briefing?.hooks || []), bigCall: state.briefing?.bigCall || null,
    allowance: { used: state.allowance.used, cap: state.allowance.cap },
    gm: { mode: gmS.mode, online: !!gmS.online, inkCents: gmS.ink?.usedCents ?? null, capCents: gmS.ink?.capCents ?? null },
    wire: (state.lastWrap?.anchors || []).filter((a) => a.fired).slice(0, 4).map((a) => ({ id: a.id, text: a.outcome || a.title, urgent: true })),
    canEndWeek: state.phase === 'open' && v.ok !== false && !state.ending, canFastForward: !!canFF, ending: state.ending,
  };
}
/** The five summary bars (riding, party, press, purse, heat). */
export function summaryBars(state, world) {
  const p = state.player, m = p.meters;
  const pb = Object.fromEntries(patronBars(state).map((b) => [b.id, b.value]));
  const party = (pb.caucus + pb.whip + pb.leader) / 3;
  const mp = (p.position || 'mp') === 'mp', media = p.position === 'media', home = !p.ridingDeferred && !media;
  const purse = clamp((home ? p.money.riding / 400 : 0) + (p.money.personal / (home ? 1000 : 600)), 0, 100);
  const heat = clamp(p.menaces.rumour * 8 + p.menaces.evidence * 5 + Math.max(0, m.stress - 50) / 2, 0, 100);
  const B = (id, label, value, parts) => ({ id, label, value: round(value, 1), band: id === 'heat' ? (value >= 60 ? 'high' : value >= 30 ? 'ok' : 'low') : band3(value), parts });
  return [
    // a reporter has no riding: the bar is the readers (how far the by-line carries)
    media ? B('readers', 'Readers', (m.profile + m.press) / 2, [{ label: world.outletById?.[p.outlet]?.name || 'The paper', value: 'your by-line' }, { label: 'Profile', value: round(m.profile, 1) }])
    : p.ridingDeferred ? { id: 'riding', label: 'Riding', value: 0, band: 'low', none: true, noneText: p.position === 'senator' ? 'A senator sits for a province, not a riding.' : 'No riding chosen: nothing accrues at home until you choose one in My Office.', parts: [{ label: 'No riding chosen', value: 'nothing accrues at home' }] } : B('riding', 'Riding', m.local, [{ label: 'Local', value: round(m.local, 1) }, { label: 'Association', value: round(p.association.health, 1) }, { label: 'Open cases', value: p.caseQueue.length }]),
    media ? { id: 'party', label: 'Party', value: 0, band: 'low', none: true, noneText: 'The Gallery belongs to no party room.', parts: [] }
      : B('party', 'Party', mp ? party : (pb.caucus + pb.leader) / 2, [{ label: mp ? 'Caucus' : 'The party', value: round(m.caucus, 1) }, ...(mp ? [{ label: 'Whip', value: m.whip >= 0 ? `${Math.round(m.whip)} in credit` : `${Math.round(-m.whip)} owed` }] : []), { label: 'Leader', value: round(pb.leader, 1) }]),
    B('press', 'Press', m.press, [{ label: 'Press', value: round(m.press, 1) }, { label: 'Profile', value: round(m.profile, 1) }]),
    B('purse', 'Purse', purse, [...(home ? [{ label: 'Riding $', value: Math.round(p.money.riding) }] : []), { label: 'Personal $', value: Math.round(p.money.personal) }, ...(media || !home ? [] : [{ label: 'Donors', value: Math.round(p.money.donors.count) }])]),
    B('heat', 'Heat', heat, [{ label: 'Rumour', value: round(p.menaces.rumour, 1) }, { label: 'Evidence', value: evidenceBand(p.menaces.evidence) }, { label: 'Stress', value: round(m.stress, 1) }]),
  ];
}
const openSlips = (state) => state.inbox.slips.filter((s) => !s.answered && (s.lapseWeek == null || s.lapseWeek >= state.week));

// ------------------------------------------------------------------------------------------------ in-tray, threads, composer
export function intrayView(state, world) {
  return {
    week: state.week,
    slips: openSlips(state).map((s) => ({ id: s.id, kind: s.kind || 'slip', from: who(state, world, s.from), subject: s.subject, text: s.text || s.body || '', options: (s.options || []).map((o) => (typeof o === 'string' ? { id: o, label: o.replace(/^R-/, '').replace(/[-_]/g, ' ') } : o)), lapseWeek: s.lapseWeek ?? null,
      // a holding reply the player's aide sent: shown with the slip, which still waits for the player
      held: s.aide?.held ? { by: s.aide.name, title: s.aide.title, text: s.aide.text, week: s.aide.week } : null })),
    letters: state.inbox.letters.filter((l) => !l.answered).map((l) => ({ id: l.id, subject: l.subject, text: l.text, week: l.week, lapseWeek: l.lapseWeek, invite: l.invite || null, from: typeof l.from === 'string' ? who(state, world, l.from) || { name: l.from } : l.from, options: letterOptions(state, l), held: l.aide?.held ? { by: l.aide.name, title: l.aide.title, text: l.aide.text, week: l.aide.week } : null })),
    // what the aides answered lately, so the record of a letter shows the reply that went out
    answered: state.inbox.letters.filter((l) => l.answered && l.aide?.text && state.week - (l.answeredWeek ?? 0) <= 3).slice(-6).reverse().map((l) => ({ id: l.id, subject: l.subject, text: l.text, from: typeof l.from === 'string' ? who(state, world, l.from) || { name: l.from } : l.from, by: l.aide.name, title: l.aide.title, reply: l.aide.text, week: l.aide.week, declined: l.answered === 'aide-declined' })),
    cards: state.hand.map((h) => { const c = world.cardById?.[h.cardId] || {}; return { cardId: h.cardId, title: fillWork(state, world, c.title || ''), text: fillWork(state, world, c.text || ''), choices: (c.choices || []).map((x) => ({ id: x.id, label: String(x.label || '').replace(/\s*\(\d+(?:\.\d+)? h\)\s*$/, ''), hours: x.hours || 0 })), expires: h.expires ?? null, npc: c.npcId ? who(state, world, c.npcId) : null, held: h.aide?.held ? { by: h.aide.name, title: h.aide.title, text: h.aide.text || null } : null }; }),
    storylets: state.inbox.storylets.filter((x) => !x.answered).map((x) => ({ id: x.id, title: x.title, text: x.text, choices: x.choices || [] })),
    arcs: { open: Object.values(state.arcs).filter((a) => a.status === 'open').map((a) => ({ id: a.id, title: a.title, status: a.status })), pitchable: safe(() => pitchable(state, world), []).map((t) => ({ id: t.id, title: t.title })) },
  };
}
export function threadsView(state, world) {
  return {
    allowance: { used: state.allowance.used, cap: state.allowance.cap },
    threads: Object.values(state.threads).sort((a, b) => (b.lastWeek || 0) - (a.lastWeek || 0)).map((t) => ({ id: t.id, channel: t.channel, topic: t.topic, open: t.status !== 'closed', pinned: !!t.pinned, with: who(state, world, t.npcId, { withRegard: true }), exchanges: t.exchanges.length, lastWeek: t.lastWeek ?? null })),
  };
}
export function threadView(state, world, id) {
  const t = state.threads[id];
  if (!t) return null;
  return {
    id: t.id, channel: t.channel, topic: t.topic, privacy: t.privacy, status: t.status, pinned: !!t.pinned, summary: t.summary || null,
    with: who(state, world, t.npcId, { withRegard: true }), participants: t.participants.map((x) => who(state, world, x)),
    exchanges: t.exchanges.map((e) => ({ who: who(state, world, e.who, { mood: e.mood || null, expression: e.mood ? MOOD_EXPRESSION[e.mood] : null }), text: e.text, week: e.week, intent: e.intent || null, via: e.aide ? { name: e.aide.name, title: e.aide.title } : null })),
    byAide: !!t.byAide,
    menus: t.menusOffered || [], deals: t.dealsAccepted || [], promises: t.promises || [], allowance: { used: state.allowance.used, cap: state.allowance.cap },
  };
}
export function composerView(state, world, docId) {
  const d = state.player.docs[docId];
  if (!d) return null;
  const k = DOC_KINDS[d.kind] || {};
  return { docId: d.id, kind: d.kind, label: k.label || d.kind, status: d.status, brief: d.brief, text: d.text, title: d.title, lang: d.lang, preRead: d.preRead, result: d.result ? docResultView(state, world, d) : null };
}
/** @returns {DocResult} */
export function docResultView(state, world, d, { milestones = [] } = {}) {
  const r = d.result || {};
  const ps = (state.press.playerStories[d.week] || []).find((x) => x.docId === d.id);
  return {
    docId: d.id, band: r.band || null, score: r.score ?? null, Q: r.Q ?? null, scores: r.scores || {}, flags: r.flags || [], weakest: r.weakest || null, strongest: r.strongest || null, advice: r.advice || [], rewrite: r.rewrite || null,
    desk: !!r.desk, held: d.status === 'held', sourcing: r.sourcing || null, preview: previewOf(d), pickup: ps ? { outlet: outletRef(state, world, ps.outletId), headline: ps.headline, quote: ps.quote } : r.headline ? { outlet: null, headline: r.headline, quote: r.quotable || null } : null,
    hansard: d.hansard || undefined, heckle: d.heckle ?? undefined, minister: d.qp?.ministerId ? who(state, world, d.qp.ministerId) : undefined, edge: d.qp?.edge || undefined, milestones,
  };
}
function previewOf(d) {
  const k = DOC_KINDS[d.kind] || {};
  const mult = d.result?.mult ?? 0.5;
  return Object.entries(k.base || {}).filter(([path]) => !['arcQuality'].includes(path)).map(([meter, base]) => ({ meter, delta: round(base * mult, 2) }));
}

// ------------------------------------------------------------------------------------------------ House, caucus, riding
export function houseView(state, world, { runsOn = null } = {}) {
  const p = state.player;
  const qp = state.house.qpRoster[state.week];
  return {
    week: state.week, sitting: !!state.house.sitting,
    qp: qp ? { maiden: !!qp.maiden, minister: who(state, world, qp.ministerId), file: qp.file, day: qp.day } : null,
    maidenSpeechOffered: !!state.house.maidenSpeechOffered && !p.maiden.speech, maiden: { ...p.maiden },
    votes: state.house.pendingVotes.map((v) => voteSummary(state, world, v)),
    orderPaper: orderPaperView(state, world, runsOn),
    // the bills before Parliament (legislation.js): each with its number, its stage, its history and what comes next
    bills: safe(() => billsView(state, world), { parliament: state.parliament || 31, active: [], recent: [] }),
    divisions: state.house.divisions.slice(-6).map((d) => ({ id: d.id, no: d.no ?? null, motion: d.title || d.motion, week: d.week, yeas: d.yeas, nays: d.nays, carried: d.carried ?? (d.yeas > d.nays), confidence: !!d.confidence, playerVote: d.playerVote || null, line: d.line || (d.free ? 'free' : null), kind: d.kind || null, bill: d.bill || null, stage: d.stage || null })),
    committee: p.house.committee, seats: seatCounts(state, world), government: { party: state.government.party, pm: who(state, world, state.government.pm), minority: !!state.government.minority },
  };
}
function voteSummary(state, world, v) {
  // a division already taken keeps the line the member was shown; a pending one reads it from the party (partyLine)
  const taken = !state.house.pendingVotes.includes(v);
  const line = taken ? v.line || (v.free ? 'free' : null) : partyLine(state, v);
  return { id: v.id, motion: v.motion || v.title, week: v.week, day: v.day ?? null, dateLabel: v.day != null ? dayLabel(v.week, v.day, { year: true }) : null, ahead: v.week > state.week, confidence: !!v.confidence, playerVote: v.playerVote || null, line, tally: safe(() => tallyBand(state, world, v), null),
    kind: v.kind || (v.confidence ? 'confidence' : null), bill: v.bill || null, stage: v.stage || null, text: v.text || null, party: v.party || null, no: v.no ?? null };
}
const CONF_STAKES = {
  throne: 'The address in reply to the Speech from the Throne: the House\'s first word on the new government\'s program. ',
  budget: 'The budget: the government\'s money, and its first test. ',
  supply: 'The estimates: without supply the government cannot pay its bills. ',
  motion: 'The opposition says in so many words that it has no confidence in the government. ',
};
const STAKES = {
  second: 'Second reading is the vote on the principle of the bill. If it is defeated, the bill is dead for this Parliament.',
  third: 'Third reading is the House\'s last word on the bill. Carried, it goes to the Senate; defeated, it is dead.',
  opposition: 'An opposition motion on an allotted day. It binds no one, but a government that loses it has lost the House for a day, and the papers will say so.',
};
/** Who signs the player's whip notice: the party's own whip, by name and office. */
function whipSignature(state, world) {
  const p = state.player, k = p.party;
  if (!k || k === 'OTH') return null;
  const id = partyWhip(state, world, k);
  const gov = state.government?.party || 'PC';
  const office = k === gov ? 'Chief Government Whip' : k === officersNow(state, world).opposition ? 'Chief Opposition Whip' : `${{ NDP: 'New Democratic', SC: 'Social Credit' }[k] || String(state.parties[k]?.name || k).replace(/\s+Party( of Canada)?$/i, '')} Party Whip`;
  const name = id && id !== p.id ? who(state, world, id)?.name : null;
  return name ? `${name}, ${office}` : `The ${office}`;
}
/** How the House stands on a pending vote, party by party, if every member came: the House leader's count. */
function houseArithmetic(state, world, v) {
  const parties = partyIds(state, { includeOther: false }).filter((k) => (state.parties[k]?.seats || 0) > 0);
  const rows = parties.map((k) => ({ party: k, seats: state.parties[k].seats || 0, line: partyLine(state, v, { party: k }) })).sort((a, b) => b.seats - a.seats);
  const sum = (l) => rows.filter((r) => r.line === l).reduce((t, r) => t + r.seats, 0);
  const yea = sum('yea'), nay = sum('nay'), abstain = sum('abstain');
  const close = Math.abs(yea - nay) <= 6;
  const verdict = yea === nay ? `On party lines it is a tie, ${yea} to ${nay}: the Speaker's casting vote would keep things as they are, and the motion would fail.`
    : `On party lines the motion ${yea > nay ? 'carries' : 'fails'}, ${Math.max(yea, nay)} to ${Math.min(yea, nay)}${abstain ? `, with ${abstain} sitting it out` : ''}.${close ? ' A handful of absences on either side decides it.' : ''}`;
  return { rows, yea, nay, abstain, verdict };
}
/**
 * The Order Paper for the weeks of this turn (owner feedback: both weeks' House business up front): each sitting day's
 * recorded divisions and the player's Question Period, in order, for this week and, in a two-week turn, next week.
 */
function orderPaperView(state, world, runsOn = null) {
  const p = state.player;
  const mp = !p.position || p.position === 'mp';
  const weeks = [state.week, ...((state.settings?.turnWeeks ?? 2) >= 2 && !state.ending ? [state.week + 1] : [])];
  // runsOn: whether this turn also runs next week (the API's pairsNext); the paper for next week is out either way
  const inTurn = (wk) => wk === state.week || runsOn !== false;
  return weeks.map((wk) => {
    const sitting = isSittingWeek(world, wk) && !state.flags?.campaign;
    const items = [];
    for (const v of state.house.pendingVotes.filter((x) => x.week === wk)) items.push({ ...voteSummary(state, world, v), kind: 'vote', voteKind: v.kind || (v.confidence ? 'confidence' : null), at: weekdayIndex(v.day ?? 2), dateLabel: dayLabel(wk, v.day ?? 2) });
    // the rest of the day's business (legislation.js): first readings, committee reports, the Senate, the estimates
    for (const x of safe(() => paperView(state, world, wk), [])) items.push({ kind: 'business', sub: x.kind, at: weekdayIndex(x.day), dateLabel: dayLabel(wk, x.day), text: x.text, bill: x.bill, week: wk });
    if (sitting) {
      const qd = qpDay(state, wk, world), slot = state.house.qpRoster?.[wk] || null;
      const written = Object.values(p.docs || {}).some((d) => d.week === wk && d.kind === 'qp_question' && d.status !== 'draft');
      items.push({ kind: 'qp', at: weekdayIndex(qd), dateLabel: dayLabel(wk, qd), week: wk, done: !!qpDone(state, wk), href: wk === state.week ? '#qp' : inTurn(wk) ? `#qp/${wk}` : null,
        slot: slot && mp ? { maiden: !!slot.maiden, minister: who(state, world, slot.ministerId), file: slot.file, written, writeHref: `#thread/qp-${wk}` } : null });
    }
    items.sort((a, b) => a.at - b.at);
    return { week: wk, ahead: wk > state.week, inTurn: inTurn(wk), sitting, items };
  });
}
export function voteView(state, world, voteId) {
  const v = state.house.pendingVotes.find((x) => x.id === voteId) || state.house.divisions.find((x) => x.id === voteId);
  if (!v) return null;
  const deal = state.house.deal?.SC || { terms: [], score: 0 };
  const sc = members(state, world).filter((x) => x.party === 'SC').map((x) => who(state, world, x.mpId, { withRegard: true }));
  const div = state.house.divisions.find((x) => x.id === voteId);
  const L = state.house.leg;
  const b = v.bill && L ? L.bills.find((x) => x.id === v.bill && x.parl === (v.parl ?? L.parl)) : null;
  const pending = state.house.pendingVotes.includes(v);
  return {
    ...voteSummary(state, world, v), stakes: v.confidence ? `${CONF_STAKES[v.kind] || ''}A confidence vote: if the government loses, it resigns or asks for a dissolution${(state.parliament || 31) > 31 ? ' (soon after an election the Governor General may send for the second party instead)' : ''}.` : STAKES[v.kind === 'opposition' ? 'opposition' : v.stage] || null,
    bill: b ? safe(() => billView(state, world, b), null) : null,
    arithmetic: pending ? safe(() => houseArithmetic(state, world, v), null) : null,
    socred: { members: sc, terms: deal.terms, scoreBand: deal.score >= 60 ? 'likely' : deal.score >= 35 ? 'possible' : 'unlikely' },
    free: sitsOutside(state),
    // the whip's line for this member (partyLine): the same line the whip's notice, the desk and the division use
    whip: { line: voteSummary(state, world, v).line || 'free', hours: [26, 27, 28].reduce((s, w) => s + (state.house.whipHours?.[w] || 0), 0), from: whipSignature(state, world) },
    result: div ? { yeas: div.yeas, nays: div.nays, carried: div.carried, survived: div.survived ?? null, margin: div.margin ?? null } : null,
    chamber: div ? chamberView(state, world, div) : null,
  };
}
/** @returns {ChamberView} */
export function chamberView(state, world, division = state.house.lastDivision || null) {
  const plan = seatPlan(state, world);
  const out = { seats: plan.seats, speaker: plan.speaker ? who(state, world, plan.speaker) : null };
  if (division?.sequence) out.division = { motion: division.motion || division.title || null, title: division.title || division.motion || null, sequence: division.sequence, result: { yeas: division.yeas, nays: division.nays }, band: 'exact' };
  return out;
}
function seatCounts(state, world) {
  const out = Object.fromEntries(PARTY_SET.map((x) => [x, 0]));
  let vacant = 0;
  for (const [rid, r] of Object.entries(state.ridings)) {
    if (!r.mp) { vacant++; continue; }
    const pt = partyOf(state, world, r.mp) || 'OTH';
    out[PARTY_SET.includes(pt) ? pt : 'OTH']++;
    void rid;
  }
  return { ...out, vacant };
}
export function caucusView(state, world) {
  const p = state.player;
  const mates = Object.entries(state.ridings).filter(([, r]) => r.mp && r.mp !== p.id && partyOf(state, world, r.mp) === p.party).map(([, r]) => r.mp);
  const known = mates.filter((id) => relOf(state, id).memory?.length).slice(0, 40);
  return {
    party: p.party, size: mates.length + 1, leader: who(state, world, state.parties?.[p.party]?.leaderId || world.partyLeaders?.[p.party]), whip: (() => { const id = p.party && p.party !== 'OTH' ? whipOf(state, world, p.party) : null; return id && id !== p.id ? who(state, world, id, { withRegard: true }) : null; })(), chiefWhip: (() => { const id = partyWhip(state, world, p.party); return id && id !== p.id ? who(state, world, id) : null; })(),
    rivals: (p.rivals || []).map((id) => who(state, world, id, { withRegard: true })), known: known.map((id) => who(state, world, id, { withRegard: true })),
    bars: patronBars(state).filter((b) => ['leader', 'whip', 'caucus'].includes(b.id)), objectives: objectivesView(state),
  };
}
function objectivesView(state) {
  return state.player.objectives.filter((o) => o.status === 'open' || o.quarter === state.player.objectiveQuarter).map((o) => ({ patron: o.patron, label: o.patron === 'caucus' && !['mp', 'senator'].includes(state.player.position || 'mp') ? 'The party' : BAR_LABELS[o.patron] || o.patron, quarter: o.quarter, status: o.status, toWeek: o.toWeek, items: o.items.map((i) => ({ id: i.id, text: i.text, done: !!i.done })) }));
}
export function ridingView(state, world) {
  const p = state.player;
  const r = world.ridingById[p.ridingId];
  const ind = safe(() => indicatorsAt(state, world), null);
  // a mayor or an MLA keeps a federal riding only as an address: their home is City Hall or the provincial office
  if (p.ridingDeferred || ['mayor', 'mla'].includes(p.position)) { const hb = homeBase(state, world), pos = p.position || 'mp'; return {
    none: true, riding: !p.ridingDeferred && r ? { id: r.id, name: r.name, prov: r.prov, region: r.region, setting: r.setting, language: r.language, margin1979: r.marginPct ?? r.margin ?? null } : { id: null, name: 'No riding chosen', prov: null, region: null, setting: null, language: null, margin1979: null },
    // home, as the position has it: a mayor's City Hall, an MLA's provincial office, or the home town (optional)
    home: { town: hb.town, prov: hb.prov, provName: hb.provName, kind: pos === 'mayor' ? 'city' : pos === 'mla' ? 'mla' : pos === 'media' ? null : 'town',
      label: pos === 'mayor' ? `${p.present?.place || hb.town}: City Hall` : pos === 'mla' ? `${p.present?.place || hb.town}: the provincial constituency office` : pos === 'media' ? null : 'Home town (optional)' },
    local: null, association: { health: null, members: 0, president: null },
    money: { riding: Math.round(p.money.riding), personal: Math.round(p.money.personal), warChest: Math.round(p.money.warChest), donors: { count: Math.round(p.money.donors.count), avgGift: p.money.donors.avgGift, confidence: round(p.money.donors.confidence, 1) } },
    cases: { open: 0, oldest: 0, cleared: state.stats.casesCleared },
    people: Object.entries(p.people).filter(([k, id]) => id && k !== 'deputy_whip').map(([role, id]) => ({ role, who: who(state, world, id, { withRegard: true }) })).filter((x) => x.who),
    staff: [p.staff.la].filter(Boolean).map((id) => who(state, world, id)), doorstep: null, economy: ind,
  }; }
  return {
    riding: { id: r.id, name: r.name, prov: r.prov, region: r.region, setting: r.setting, language: r.language, margin1979: r.marginPct ?? r.margin ?? null },
    local: round(p.meters.local, 1), association: { health: round(p.association.health, 1), members: p.association.members, president: who(state, world, p.association.presidentNpcId) },
    money: { riding: Math.round(p.money.riding), personal: Math.round(p.money.personal), warChest: Math.round(p.money.warChest), donors: { count: Math.round(p.money.donors.count), avgGift: p.money.donors.avgGift, confidence: round(p.money.donors.confidence, 1) } },
    cases: { open: p.caseQueue.length, oldest: p.caseQueue.reduce((m, c) => Math.max(m, state.week - (c.week ?? state.week)), 0), cleared: state.stats.casesCleared },
    people: Object.entries(p.people).filter(([, id]) => id).map(([role, id]) => ({ role, who: who(state, world, id, { withRegard: true }) })),
    staff: [p.staff.la, p.staff.secretary, ...(p.staff.constituency || [])].filter(Boolean).map((id) => who(state, world, id)),
    doorstep: state.polls.doorstep?.slice(-1)[0] || null, economy: ind,
  };
}

// ------------------------------------------------------------------------------------------------ Rolodex, NPC
export function rolodexView(state, world) {
  const p = state.player;
  const ids = new Set([...Object.values(p.people), p.staff.la, p.staff.secretary, ...(p.rivals || []), ...Object.keys(state.npcs).filter((id) => relOf(state, id).memory?.length)]);
  const rows = [...ids].filter(Boolean).filter((id) => id !== p.id && safe(() => inRolodex(state, world, id), true)).map((id) => who(state, world, id, { withRegard: true })).filter(Boolean);
  rows.sort((a, b) => (b.regard?.band5 ?? 2) - (a.regard?.band5 ?? 2) || a.name.localeCompare(b.name));
  return { count: rows.length, people: rows };
}
export function npcView(state, world, id) {
  const n = card(state, world, id);
  if (!n) return null;
  const rel = relOf(state, id);
  return {
    who: who(state, world, id, { withRegard: true }), role: roleOf(state, world, id), memory: (rel.memory || []).slice(-8).map((m) => ({ week: m.wk, what: m.what })),
    owed: { toYou: rel.owedToPlayer || 0, byYou: rel.owedByPlayer || 0 }, promises: state.player.promises.filter((x) => x.to === id).map((x) => ({ text: x.text, status: x.status, due: x.dueWeek })),
    threads: Object.values(state.threads).filter((t) => t.npcId === id).map((t) => ({ id: t.id, channel: t.channel, topic: t.topic, status: t.status })),
  };
}

// ------------------------------------------------------------------------------------------------ Pulse, map, career
export function pulseView(state, world) {
  const latest = state.polls.published.slice(-1)[0];
  const avg = safe(() => aggregate(state, world), null);
  return {
    week: state.week, poll: latest ? pollView(state, world, latest) : null, disclaimer: POLL_DISCLAIMER,
    average: avg ? { national: avg.national || avg, pollsters: (avg.pollsters || []).map((x) => ({ id: x.id, name: pollsterName(state, world, x.id), weight: x.weight })) } : null,
    parties: partyIds(state).map((id) => ({ id, name: state.parties[id]?.name || id, short: state.parties[id]?.short || id, seats: state.parties[id]?.seats || 0, leader: state.parties[id]?.leaderId ? who(state, world, state.parties[id].leaderId) : null, status: state.parties[id]?.status || 'active' })),
    economy: state.economy?.weekly || (state.economy?.series?.length ? safe(() => indicatorsAt(state.economy, state.date), null) : null), map: mapView(state, world),
    drivers: (state.polls.drivers || []).filter((d) => d.permanent || (d.decayWeeks && state.week - d.week < d.decayWeeks)).slice(-8).map((d) => ({ party: d.party, label: d.label, amount: round(d.amount, 1) })),
  };
}
/** @returns {MapView} */
export function mapView(state, world) {
  const provinces = {};
  const p = state.player;
  for (const r of world.ridings) {
    const pv = (provinces[r.prov] ||= { seats: Object.fromEntries(PARTY_SET.map((x) => [x, 0])), leader: null, playerHere: false, label: r.prov });
    const mp = state.ridings[r.id]?.mp;
    if (!mp) continue;
    const pt = partyOf(state, world, mp) || 'OTH';
    pv.seats[PARTY_SET.includes(pt) ? pt : 'OTH']++;
    if (r.id === p.ridingId && !p.ridingDeferred) pv.playerHere = true;
  }
  for (const pv of Object.values(provinces)) pv.leader = Object.entries(pv.seats).sort((a, b) => b[1] - a[1])[0][0];
  return { provinces, hemicycle: seatCounts(state, world) };
}
export function careerView(state, world) {
  const p = state.player;
  const nd = safe(() => nextDoor(state, world), null);
  return {
    who: who(state, world, p.id), track: p.track, posts: p.posts.map((x) => ({ post: x.post, label: POSTS[x.post]?.label || x.post, tier: x.tier ?? POSTS[x.post]?.tier ?? 0, since: x.week })),
    bars: shownBars(state), objectives: objectivesView(state), nextDoor: nd, merit: (p.position || 'mp') === 'mp' ? safe(() => merit(state, world), null) : safe(() => ladderMerit(state), null), ladder: safe(() => ladderOf(state) && { rung: ladderOf(state).rung, label: rungLabel(state), since: ladderOf(state).since, history: ladderOf(state).history || [] }, null), offers: (p.offers || []).filter((o) => o.status === 'open'),
    accomplishments: p.accomplishments.map((a) => ({ id: a.id, title: a.title || a.id, week: a.week, weight: a.weight })), tags: p.tags,
    rivals: (p.rivals || []).map((id) => who(state, world, id, { withRegard: true })), debriefs: p.debriefs.slice(-4),
    meters: Object.fromEntries(Object.keys(METER_LABELS).filter((k) => k in p.meters || k.startsWith('leader.')).map((k) => [k, round(k.startsWith('leader.') ? p.meters.leader[k.slice(7)] : p.meters[k], 1)])),
    milestones: state.milestones.map((x) => milestoneView(world, x)).filter(Boolean),
    // the dated party history (membership.js): member, suspended, independent, joined
    partyHistory: safe(() => historyView(state, world), []), membership: safe(() => membershipTag(state, world), null),
    leads: state.parties?.[p.party]?.leaderId === p.id, minister: safe(() => ministerOf(state), null), cabinet: safe(() => (ministerOf(state) || state.government?.pm === p.id ? { href: '#cabinet' } : null), null),
  };
}
/** @returns {Milestone|null} */
export function milestoneView(world, rec) {
  const m = (world.milestones || []).find((x) => x.id === rec.id);
  return m ? { id: m.id, title: m.title, text: m.text, icon: m.icon, tier: m.tier, week: rec.week, hidden: !!m.hidden } : null;
}

// ------------------------------------------------------------------------------------------------ the papers
/** @returns {Feed|null} */
export function feedView(state, world, week = state.week) { return state.press.feed[week] || null; }
export function papersView(state, world, week = state.week) {
  const f = state.press.feed[week];
  const pinned = state.press.scrapbook.filter((s) => s.week === week).map((s) => s.outletId);
  return f ? { week, pages: f.pages, pinned } : { week, pages: [], pinned, headlines: state.wraps[week]?.headlines || [] };
}
export function gossipView(state, world) {
  const out = [];
  for (const w of Object.keys(state.press.gossip).map(Number).sort((a, b) => b - a).slice(0, 4)) for (const g of state.press.gossip[w]) out.push({ id: g.gossip_id, week: w, about: who(state, world, g.about), text: g.text || g.angle, status: g.status || 'rumour' });
  return { items: out };
}
export function hansardView(state, world) {
  const docs = state.player.docs;
  return { entries: state.press.hansard.slice(-20).map((h) => (h.docId && docs[h.docId] ? safe(() => hansardEntry(state, world, docs[h.docId]), null) : null)).filter(Boolean) };
}
const round1 = (x) => Math.round(x * 10) / 10;
/** The ledger of the whole turn: a two-week turn's first week is counted with its second (each meter from where it stood). */
function turnLedger(w) {
  const second = w.ledger || [];
  const first = w.firstWeek?.ledger || [];
  if (!first.length) return second;
  const by = new Map();
  for (const l of first) by.set(l.path, { ...l, reasons: [...(l.reasons || [])] });
  for (const l of second) {
    const a = by.get(l.path);
    if (!a) { by.set(l.path, { ...l, reasons: [...(l.reasons || [])] }); continue; }
    by.set(l.path, { ...l, before: a.before, reasons: [...a.reasons, ...(l.reasons || [])] });
  }
  return [...by.values()];
}
/** @returns {WrapView|null} */
export function wrapView(state, world, week = state.week) {
  const w = state.lastWrap && state.lastWrap.week === week ? state.lastWrap : null;
  if (!w) return state.wraps[week] ? { week, reveal: null, feed: feedView(state, world, week), ledger: [], commentary: [], doorstep: null, gossip: [], worldDesk: state.wraps[week].nextBriefing, events: [], milestones: [], nextWeekTeaser: null, ending: state.ending, summary: state.wraps[week].summary, advice: state.wraps[week].advice || null } : null;
  return {
    week, reveal: w.reveal, feed: feedView(state, world, week), ledger: turnLedger(w), commentary: w.commentary, doorstep: w.doorstep, gossip: w.gossip, worldDesk: w.worldDesk, events: w.events,
    party: safe(() => partyTurn(state, world, w.turnWeeks), null),
    milestones: (w.milestones || []), nextWeekTeaser: w.nextWeekTeaser, ending: w.ending || state.ending, net: round1((w.net || 0) + (w.firstWeek?.net || 0)), people: turnPeople(state, world, w), summary: w.summary, advice: w.advice || state.wraps[week]?.advice || null, debrief: w.debrief || null, applause: w.applause || null, playerPosts: w.playerPosts || [], sources: w.sources || [], work: w.work || [], institutions: w.institutions || [], objectives: w.objectives || [], chapter: w.chapter || null, turnWeeks: w.turnWeeks || null, election: w.election || null, elections: (state.elections || []).filter((e) => e.week === week || (w.turnWeeks || []).includes(e.week)).map((e) => ({ kind: e.kind, week: e.week, headline: e.headline })),
  };
}
/** Who did something about the player in the turn, with a face where one is known (engine/deeds.js). */
const turnPeople = (state, world, w) => (w?.people || []).map((x) => ({ ...x, face: x.id ? whoOf(state, world, x.id) : null }));
export function ffView(state, world, last = null, needed = null) {
  const next = state.week + 1;
  const sitsNext = isSittingWeek(world, next);
  // where the clock would stop and why (player review: fast-forward was silently blocked)
  let until = null;
  for (let w = next; w < next + 12; w++) { if (isSittingWeek(world, w)) { until = { week: w, why: w === 19 ? 'the Speech from the Throne' : 'the House sits' }; break; } }
  return { week: state.week, weeks: last?.weeks || [], stopReason: last?.stopReason || null, digest: last?.weeks?.length ? state.wraps[last.weeks[last.weeks.length - 1]]?.digest || null : null,
    people: last?.weeks?.length && state.lastWrap?.week === last.weeks[last.weeks.length - 1] ? turnPeople(state, world, state.lastWrap) : [],
    until, blocked: sitsNext ? 'The House sits next week.' : needed || aideStop(state, world)?.text || null, lapsed: last?.lapsed || [],
    // what the aides did in the player's name while the weeks ran (aides.js), and the instructions they follow
    away: awayView(state, world), instructions: instructionsView(state, world) };
}
export function endingView(state, world) {
  if (!state.ending) return null;
  const p = state.player;
  return {
    ...state.ending, who: who(state, world, p.id), seats: seatCounts(state, world), bars: patronBars(state),
    tributes: (state.ending.obituary?.tributes || []).map((t) => ({ ...t, who: who(state, world, t.id) })), before: (state.circle?.legacy || []).slice().reverse().map((l) => ({ name: l.name, how: l.how, week: l.week, party: l.party, position: l.position, headline: l.obit?.headline || null, years: l.obit?.years || null })),
    vacates: { seat: state.ridings?.[p.ridingId]?.mp === p.id ? world.ridingById[p.ridingId]?.name : null, leader: state.parties?.[p.party]?.leaderId === p.id, pm: state.government?.pm === p.id }, milestones: state.milestones.map((x) => milestoneView(world, x)).filter(Boolean),
    scorecard: { weeks: state.week, netAvg: round(netAverage(state.stats), 2), docs: Object.values(p.docs).filter((d) => d.result && !d.result.desk).length, threads: state.stats.threadsOpened, deals: state.stats.deals, promisesKept: state.stats.promisesKept, posts: p.posts.length },
  };
}
export function settingsView(state) { return { ...state.settings }; }
export function diaryView(state, world) {
  const p = state.player;
  const posn = p.position || 'mp';
  return safe(() => diary(world, state.week, { sitting: !!state.house.sitting, member: posn === 'mp', caucus: (posn === 'mp' || posn === 'senator') && !sitsOutside(state) && !state.flags?.campaign, travel: world.ridingById[p.ridingId]?.travelBand || 0, extra: safe(() => conventionDiary(state, world), []) }), []);
}

/**
 * The desk of a fortnight: the shape `sheet` of GAME-DIRECTION.md Appendix 3, every string ready to print. It is put
 * together from what the modules answer, and a part that a later batch builds is empty until then. (view('desk') above is
 * the old desk, with another shape, and ten files read it.)
 */
export function sheetView(state, world) {
  // the dates are those of the whole fortnight, also while it stands still in its middle (steps.js pauseFor)
  const p = state.player, day = (iso) => longDate(iso, false), first = state.desk?.half?.week ?? state.week;
  return {
    you: { name: p.name, office: roleOf(state, world, p.id), room: p.position === 'mp' ? 'room-mp-office' : null },
    when: { line: datesLine(first, 2), from: day(weekStart(first)) },
    notice: notice(state, world), next: nextStep(state, world), quiet: quiet(state, world),
    six: asksView(state, world), shadow: nextMove(state, world), diary: fortnight(state, world), folders: folders(state, world), plates: standing(state, world),
    owed: book(state, world), rooms: null, news: safe(() => newsOf(state), null),
  };
}
/** The dates of a fortnight as the desk prints them: "3 to 16 December 1979". */
export function datesLine(week, weeks = 2) {
  const a = longDate(weekStart(week), false).split(' '), b = longDate(addDays(weekStart(week + weeks - 1), 6), false).split(' ');
  return `${a.filter((x, i) => i === 0 || a.slice(i).join() !== b.slice(i).join()).join(' ')} to ${b.join(' ')}`;
}
/** The paper that lies on the desk: the front page of the last fortnight, in one line. */
function newsOf(state) {
  const page = [state.week - 1, state.week - 2].map((w) => state.press.feed[w]?.pages?.[0]).find(Boolean);
  return page?.lead?.headline ? { paper: page.outlet?.name || '', line: page.lead.headline } : null;
}

/** Dispatch by name: 'desk', 'thread:<id>', 'feed:<week>', … (ARCH §8.1). */
export function view(state, world, name, opts = {}) {
  const [k, arg] = String(name).split(/:(.*)/s);
  switch (k) {
    case 'desk': return deskView(state, world, opts);
    case 'sheet': return sheetView(state, world);
    case 'intray': return intrayView(state, world);
    case 'threads': return threadsView(state, world);
    case 'thread': return threadView(state, world, arg);
    case 'composer': return composerView(state, world, arg);
    case 'house': return houseView(state, world, opts);
    case 'caucus': return caucusView(state, world);
    case 'riding': return ridingView(state, world);
    case 'rolodex': return rolodexView(state, world);
    case 'npc': return npcView(state, world, arg);
    case 'pulse': return pulseView(state, world);
    case 'map': return mapView(state, world);
    case 'chamber': return chamberView(state, world);
    case 'career': return careerView(state, world);
    case 'feed': return feedView(state, world, arg ? +arg : state.week);
    case 'papers': return papersView(state, world, arg ? +arg : state.week);
    case 'gossip': return gossipView(state, world);
    case 'hansard': return hansardView(state, world);
    case 'wrap': return wrapView(state, world, arg ? +arg : state.week);
    case 'ff': return ffView(state, world, opts.lastFF, opts.needed || null);
    case 'away': return awayView(state, world);
    case 'aides': return instructionsView(state, world);
    case 'vote': return voteView(state, world, arg);
    case 'bills': return billsView(state, world);
    case 'confidence': return confidenceView(state, world);
    case 'ending': return endingView(state, world);
    case 'settings': return settingsView(state);
    case 'diary': return diaryView(state, world);
    case 'polls': return pollingBrief(state, world);
    case 'elections': return electionsView(state);
    default: throw new Error(`unknown view ${name}`);
  }
}
export const VIEW_NAMES = ['polls', 'elections', 'desk', 'intray', 'threads', 'house', 'caucus', 'riding', 'rolodex', 'pulse', 'map', 'chamber', 'career', 'feed', 'papers', 'gossip', 'hansard', 'wrap', 'ff', 'ending', 'settings', 'diary', 'bills', 'confidence'];
function safe(f, dflt) { try { return f(); } catch { return dflt; } }
void longDate; void availableActivities; void gates; void cartoonView;
