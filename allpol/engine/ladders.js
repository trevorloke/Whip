// Ladders for the positions outside the House (careers batch 6). Every position has its own posts, its own gates,
// its own merit and its own patrons: a reporter climbs to a column and a bureau, a staffer to chief of staff, an
// organiser to national director, a labour leader to the CLC, a mayor or a provincial member through re-election
// to higher office, a lobbyist to a firm of their own, a business leader to the board and the party's purse, a
// senator to a committee chair and the Senate leadership. Rounds are held with the caucus rounds (careers.js
// careerRounds); the patrons move every week with the position's own work (tickLadder).
import { rngFor } from './rng.js';
import { clamp, round } from './util.js';
import { patronValue, movePatron, bars, hasPatron, POSITION_PATRONS, BAR_LABELS, roundInfo, accomplishmentWeight } from './careers.js';
import { SELECTION, HOUSE } from './rules/balance.js';
import { weekStart } from './time.js';
import { applyDelta } from './effects.js';
import { availableActivities } from './activities.js';
import { sitsOutside } from './parties.js';

const F = Object.freeze;
const pos = (state) => state.player.position || 'mp';

/**
 * The rungs of each ladder, lowest first. need: the own patron and a second standing (a bar id or a meter), weeks on
 * the rung below, the record (the position's own work counted by recordFor), merit, and for an elected office a won
 * election. The first rung is where the position starts.
 */
export const LADDERS = F({
  media: [
    { id: 'reporter', label: 'Gallery reporter' },
    { id: 'columnist', label: 'Columnist', unlocks: 'your own column', need: { patron: ['editor', 52], second: ['readers', 42], weeks: 10, record: 4, merit: 38 } },
    { id: 'bureau_chief', label: 'Ottawa bureau chief', need: { patron: ['editor', 60], second: ['readers', 52], weeks: 24, record: 12, merit: 48 } },
    { id: 'national', label: 'National columnist or anchor', need: { patron: ['readers', 66], second: ['editor', 58], weeks: 36, record: 22, merit: 56 } },
  ],
  staffer: [
    { id: 'adviser', label: 'Policy adviser' },
    { id: 'senior_adviser', label: 'Senior adviser', need: { patron: ['principal', 55], second: ['caucus', 40], weeks: 12, record: 20, merit: 38 } },
    { id: 'chief_of_staff', label: 'Chief of staff', need: { patron: ['principal', 64], second: ['caucus', 50], weeks: 26, record: 50, merit: 48 } },
  ],
  organiser: [
    { id: 'field_organiser', label: 'Field organiser' },
    { id: 'regional_organiser', label: 'Regional organiser', need: { patron: ['director', 55], second: ['caucus', 40], weeks: 12, record: 20, merit: 38 } },
    { id: 'national_director', label: 'National director of the party', need: { patron: ['director', 64], second: ['partyBase', 30], weeks: 26, record: 50, merit: 48 } },
  ],
  union: [
    { id: 'local_president', label: 'President of the local' },
    { id: 'national_president', label: 'National president of the union', need: { patron: ['members', 56], second: ['profile', 30], weeks: 13, record: 5, merit: 40 } },
    { id: 'clc_president', label: 'President of the Canadian Labour Congress', need: { patron: ['members', 65], second: ['press', 45], weeks: 30, record: 14, merit: 50 } },
  ],
  mayor: [
    { id: 'mayor', label: 'Mayor' },
    { id: 're_elected', label: 'Mayor, re-elected', need: { patron: ['council', 45], election: 'municipal' } },
    { id: 'fcm_president', label: 'President of the Federation of Canadian Municipalities', need: { patron: ['council', 60], second: ['profile', 35], weeks: 13, record: 10, merit: 46 } },
  ],
  mla: [
    { id: 'mla', label: 'Member of the legislature' },
    { id: 're_elected', label: 'Re-elected to the legislature', need: { patron: ['legislature', 45], election: 'provincial' } },
    { id: 'prov_minister', label: 'A seat in the provincial cabinet', need: { patron: ['legislature', 60], second: ['caucus', 40], weeks: 13, record: 10, merit: 46 } },
  ],
  lobbyist: [
    { id: 'associate', label: 'Associate at the firm' },
    { id: 'partner', label: 'Partner', need: { patron: ['clients', 55], second: ['caucus', 40], weeks: 13, record: 6, merit: 40 } },
    { id: 'own_firm', label: 'Founding partner of a firm of your own', need: { patron: ['clients', 64], second: ['profile', 35], weeks: 30, record: 14, merit: 50 } },
  ],
  business: [
    { id: 'executive', label: 'Executive' },
    { id: 'board_seat', label: 'A seat on the board', need: { patron: ['board', 55], second: ['donors', 45], weeks: 13, record: 5, merit: 40 } },
    { id: 'finance_chair', label: "The party's chief fundraiser", need: { patron: ['donors', 62], second: ['board', 55], weeks: 26, record: 12, merit: 48 } },
  ],
  senator: [
    { id: 'senator', label: 'Senator' },
    { id: 'committee_chair', label: 'Chair of a Senate committee', need: { patron: ['whip', 55], second: ['caucus', 45], weeks: 13, record: 30, merit: 40 } },
    { id: 'senate_leader', label: 'Leader in the Senate', need: { patron: ['leader', 55], second: ['caucus', 55], weeks: 30, record: 70, merit: 50 } },
  ],
  candidate: [
    { id: 'candidate', label: 'Nominated candidate' },
    { id: 'elected', label: 'Member of Parliament', need: { patron: ['association', 40], election: 'federal' } },
  ],
});

/** The position's own work, by week: what moves its first patron (office.js POSITION_WORK ids and activities). */
const OWN_WORK = F({
  media: { acts: ['write_story', 'work_sources'], docs: ['news_story', 'column'] },
  staffer: { acts: ['brief_principal', 'speechwrite'] },
  organiser: { acts: ['nomination_work', 'membership_drive'], work: ['org_field', 'org_recruit', 'org_list'] },
  senator: { acts: ['senate_sitting'] },
  union: { work: ['union_bargain', 'union_rally', 'union_endorse'] },
  mayor: { work: ['mayor_council', 'mayor_ottawa', 'mayor_ribbon'] },
  mla: { work: ['mla_question', 'mla_file', 'mla_organise'] },
  lobbyist: { work: ['lob_client', 'lob_brief', 'lob_reception'] },
  business: { work: ['biz_dinner', 'biz_chamber', 'biz_minister'] },
  candidate: { work: ['cand_team', 'cand_chest', 'cand_captains', 'cand_members', 'cand_radio', 'cand_casework', 'cand_byhelp'] },
});

/** The player's place on the ladder ({rung, since, history}); read-only (a position not yet on it starts at the first rung). */
export function ladderOf(state) {
  const p = state.player, L = LADDERS[pos(state)];
  if (!L) return null;
  if (p.ladder?.position === pos(state) && L.some((r) => r.id === p.ladder.rung)) return p.ladder;
  return { position: pos(state), rung: L[0].id, since: p.ladder?.position === pos(state) ? p.ladder.since : (p.positionSince ?? 1), history: [], terms: 0 };
}
/** The ladder, kept in the state (the week's tick and a promotion write it). */
export function ensureLadder(state) {
  const p = state.player, l = ladderOf(state);
  if (l && p.ladder !== l) { p.ladder = l; l.history.push({ week: l.since, rung: l.rung }); }
  return p.ladder;
}
export const rungIndex = (state) => { const L = LADDERS[pos(state)] || []; const l = ladderOf(state); return l ? Math.max(0, L.findIndex((r) => r.id === l.rung)) : 0; };
export const rungLabel = (state) => (LADDERS[pos(state)] || [])[rungIndex(state)]?.label || null;
/** True when a reporter has risen to a column of their own. */
export const hasColumn = (state) => pos(state) === 'media' && rungIndex(state) >= 1;

const sum = (xs) => xs.reduce((s, x) => s + x, 0);
/** Hours on the given activities over the whole career so far (objCounters keeps them by quarter). */
function hoursOn(state, acts) {
  return sum(Object.values(state.player.objCounters || {}).map((c) => sum(acts.map((a) => c?.hours?.[a] || 0))));
}
/** The record the deciders read: a number and the words for it. */
export function recordFor(state) {
  const p = state.player, P = pos(state), W = OWN_WORK[P] || {};
  const work = (p.office?.work || []);
  if (P === 'media') {
    const stories = Object.values(p.docs || {}).filter((d) => d && ['news_story', 'column'].includes(d.kind) && ['applied', 'judged'].includes(d.status)).length;
    const covered = work.filter((w) => w.kind === 'cover' && w.band !== 'rough').length;
    const interviews = work.filter((w) => w.kind === 'interview').length;
    return { value: stories * 2 + covered + interviews, words: [`Stories and columns that ran: ${stories}`, `Events covered: ${covered}`, `Interviews done: ${interviews}`] };
  }
  if (W.acts && !W.work) { const h = round(hoursOn(state, W.acts), 1); return { value: h, words: [`Hours on the job's own work: ${h}`] }; }
  if (W.acts) { const h = round(hoursOn(state, W.acts), 1), d = work.filter((w) => W.work.includes(w.id) && w.band !== 'rough').length; return { value: h + 4 * d, words: [`Hours on the job's own work: ${h}`, `Field work done well: ${d} time${d === 1 ? '' : 's'}`] }; }
  const done = work.filter((w) => (W.work || []).includes(w.id) && w.band !== 'rough').length;
  const words = [`The job's own work done well: ${done} time${done === 1 ? '' : 's'}`];
  let value = done;
  if (P === 'lobbyist') { const cl = p.office?.book?.clients || []; const delivered = cl.filter((c) => c.status === 'delivered').length; value += 3 * delivered; words.push(`Clients delivered for: ${delivered}; on the books: ${cl.filter((c) => c.status === 'active').length}`); }
  if (P === 'business') { const d = Math.round(p.money?.donors?.count || 0); value += Math.floor(d / 40); words.push(`Donors who answer your calls: ${d}`); }
  return { value, words };
}

/** A standing by id: a bar (patrons included) or a meter. */
function standing(state, id) {
  const b = bars(state).find((x) => x.id === id);
  if (b) return b.value;
  const m = state.player.meters;
  if (id === 'partyBase') return state.player.partyBase ?? m.partyBase ?? 0;
  return m[id] ?? 0;
}
const LABEL = (id) => BAR_LABELS[id] || { press: 'Press', profile: 'Profile', partyBase: 'Party base', local: 'Local standing' }[id] || id;

/** Merit for the position's own ladder, with named terms (the Career page shows them as for an MP). */
export function ladderMerit(state) {
  const P = pos(state), p = state.player, m = p.meters;
  const own = (POSITION_PATRONS[P] || [])[0];
  const second = (POSITION_PATRONS[P] || []).find((x, i) => i > 0 && hasPatron(state, x));
  const rec = recordFor(state);
  const next = (LADDERS[P] || [])[rungIndex(state) + 1];
  const recNeed = next?.need?.record || 10;
  const l = ladderOf(state);
  const scandal = 15 * (p.liabilities || []).filter((x) => x.surfaced && x.severity === 'major' && state.week - (x.surfacedWeek || 0) < 52).length + 4 * (p.menaces?.rumour || 0);
  const terms = [
    own ? { id: 'own', label: `${LABEL(own)}: their confidence`, value: 0.3 * standing(state, own), max: 30 } : null,
    second ? { id: 'second', label: `${LABEL(second)}: their view`, value: 0.15 * standing(state, second), max: 15 } : null,
    { id: 'press', label: P === 'media' ? 'Standing in the Gallery' : 'Press', value: 0.12 * m.press, max: 12 },
    { id: 'profile', label: 'Profile', value: 0.08 * m.profile, max: 8 },
    { id: 'record', label: 'The record (the job\'s own work)', value: 15 * Math.min(1, rec.value / Math.max(1, recNeed)), max: 15 },
    { id: 'seniority', label: 'Time in the job', value: Math.min(10, (state.week - (l?.since ?? state.week)) / 4), max: 10 },
    { id: 'objectives', label: 'Objectives met', value: SELECTION.objectiveSetBonus * Math.min(2, p.objectiveSetsDone || 0), max: 12 },
    { id: 'accomplishments', label: 'What you have done', value: Math.min(8, 4 * accomplishmentWeight(p, state.week)), max: 8 },
    { id: 'scandal', label: 'Scandal drag', value: -scandal, max: 0 },
  ].filter(Boolean).map((t) => ({ ...t, value: round(t.value, 2) }));
  return { merit: round(sum(terms.map((t) => t.value)), 2), terms };
}

// ------------------------------------------------------------------------------------------------ elections for office
/** The next municipal, provincial or federal election week the ladder knows of (null when none is scheduled). */
export function electionWeek(state, kind) {
  const w = state.week;
  // a sitting mayor or member has a date of their own (the council panel's and the staff's): one date everywhere
  const due = state.player?.files?.civic?.dueWeek;
  if (due && due >= w && state.player.files.civic.kind === kind) return due;
  if (kind === 'municipal') { const first = 70; return w <= first ? first : first + Math.ceil((w - first) / 156) * 156; }
  if (kind === 'provincial') { const first = 88; return w <= first ? first : first + Math.ceil((w - first) / 208) * 208; }
  return null;   // federal: the general election decides (continuity.js)
}

/** Gate check for the next rung: {ok, unmet:[{req, have, need, how}]}. */
export function ladderGates(state, world, rung) {
  const p = state.player, unmet = [];
  const need = rung?.need;
  if (!need) return { ok: false, unmet: [{ req: 'No higher post', have: '-', need: '-', how: [] }] };
  const l = ladderOf(state);
  const how = HOW[pos(state)] || [];
  if (need.patron) { const [id, n] = need.patron; const v = round(standing(state, id), 1); if (v < n) unmet.push({ req: `${LABEL(id)}: confidence`, have: v, need: n, how: [...how.slice(0, 2), 'objectives'] }); }
  if (need.second) { const [id, n] = need.second; const v = round(standing(state, id), 1); if (v < n) unmet.push({ req: LABEL(id), have: v, need: n, how: SECOND_HOW[id] || how.slice(0, 2) }); }
  if (need.weeks) { const h = state.week - (l.since ?? state.week); if (h < need.weeks) unmet.push({ req: `Time as ${(LADDERS[pos(state)][rungIndex(state)]?.label || '').toLowerCase()}`, have: `${h} weeks`, need: `${need.weeks} weeks`, how: ['time'] }); }
  if (need.record) { const r = recordFor(state); if (r.value < need.record) unmet.push({ req: 'The record', have: round(r.value, 1), need: need.record, how }); }
  if (need.merit) { const M = ladderMerit(state).merit; if (M < need.merit) unmet.push({ req: 'Merit', have: round(M, 1), need: need.merit, how: ['objectives', ...how.slice(0, 1)] }); }
  if (need.election) {
    const e = need.election;
    if (e === 'federal') unmet.push({ req: 'Win the seat at the next general election', have: 'not yet', need: 'elected', how: ['candidate work', 'the association', 'the doors'] });
    else unmet.push({ req: `Win the ${e} election`, have: `held ${weekLabel(electionWeek(state, e))}`, need: 'won', how: [...how.slice(0, 2), 'local standing'] });
  }
  if ((p.menaces?.rumour || 0) >= 5) unmet.push({ req: 'Rumour below 5', have: p.menaces.rumour, need: '< 5', how: ['wait it out', 'stay clean'] });
  return { ok: unmet.length === 0, unmet };
}
const weekLabel = (w) => (w ? weekStart(w) : 'when called');
const HOW = F({
  media: ['write_story', 'cover an event', 'work_sources'], staffer: ['brief_principal', 'speechwrite'], organiser: ['org_field', 'org_recruit', 'org_list'],
  union: ['union_bargain', 'union_rally', 'union_endorse'], mayor: ['mayor_council', 'mayor_ottawa', 'mayor_ribbon'], mla: ['mla_question', 'mla_file', 'mla_organise'],
  lobbyist: ['lob_client', 'deliver for a client', 'lob_brief'], business: ['biz_dinner', 'biz_chamber', 'biz_minister'], senator: ['senate_sitting', 'attend caucus'], candidate: ['candidate work', 'the doors'],
});
const SECOND_HOW = F({ readers: ['write_story', 'a column readers talk about'], editor: ['file on time', 'cover an event'], caucus: ['social_circuit', 'caucus'], profile: ['public appearances', 'the press'], press: ['press_conference', 'scrum'], donors: ['fundraising_calls', 'biz_dinner'], board: ['biz_minister', 'biz_chamber'], partyBase: ['membership_drive', 'nomination_work'], whip: ['senate_sitting', 'attend caucus'], leader: ['caucus', 'stay on the line'] });

const COUNTS = (state) => recordFor(state).words;

/** The Career page's next door for a position outside the House. */
export function ladderDoor(state, world) {
  const P = pos(state), L = LADDERS[P];
  if (!L) return null;
  const i = rungIndex(state);
  const here = L[i], next = L[i + 1];
  const base = { position: P, rung: here.id, rungLabel: here.label, ladder: L.map((r, k) => ({ id: r.id, label: r.label, held: k <= i, current: k === i })), ...roundInfo(state), counts: COUNTS(state), offers: (state.player.offers || []).filter((o) => o.status === 'open') };
  if (!next) return { ...base, post: here.id, label: here.label, ok: true, unmet: [], note: TOP_NOTE[P] || 'The top of this ladder. The next door is another career: Change careers on this page.' };
  const g = ladderGates(state, world, next);
  const el = next.need?.election;
  const note = el === 'federal' ? 'The general election decides: nothing else does.' : el ? `The ${el} election, ${weekLabel(electionWeek(state, el))}, decides. Keep ${LABEL(next.need.patron[0])} with you until then.` : next.unlocks ? `It unlocks ${next.unlocks}.` : null;
  return { ...base, post: next.id, label: next.label, tier: 'ladder', ok: g.ok, unmet: g.unmet.slice(0, 3), note };
}
const TOP_NOTE = F({
  media: 'You are at the top of the trade. Rival outlets will still call; so will the parties, if you ever want to run.',
  staffer: 'Chief of staff: the next door is a nomination of your own (Seek the nomination) or the leader\'s office.',
  organiser: 'National director: the next door is a seat of your own (Seek the nomination).',
  union: 'President of the CLC: the next door is Parliament (Seek the nomination).',
  mayor: 'Higher office: seek the federal nomination for your riding.',
  mla: 'Higher office: seek the federal nomination; Ottawa is watching.',
  lobbyist: 'A firm with your name on the door. The next door is government itself (Seek the nomination).',
  business: 'The party\'s purse is yours. The next door is a seat (Seek the nomination) or the Senate.',
  senator: 'Leader in the Senate: you sit at the cabinet table when your party governs.',
});

// ------------------------------------------------------------------------------------------------ the round
/** A ladder round (careers.js careerRounds): the next rung if its gates are met and the deciders agree; offers. */
export function ladderRound(state, world, causes = []) {
  const P = pos(state), L = LADDERS[P];
  if (!L) return null;
  const p = state.player, i = rungIndex(state), next = L[i + 1];
  const rng = rngFor(state, 'ladder', `${P}_${state.week}`);
  const out = { week: state.week, tier: 'ladder', position: P, post: null, won: false, causes };
  if (P === 'media') mediaOffer(state, world, rng);
  if (!next || next.need?.election) { out.text = out.line = next?.need?.election ? `No round for ${next.label.toLowerCase()}: the voters decide that.` : `No post above ${L[i].label.toLowerCase()} on this ladder.`; return out; }
  const g = ladderGates(state, world, next);
  const M = ladderMerit(state);
  const weakest = [...M.terms].filter((t) => t.max > 0).sort((a, b) => a.value / a.max - b.value / b.max)[0];
  if (!g.ok) { Object.assign(out, { gated: true, unmet: g.unmet, text: `Not this time: ${g.unmet.slice(0, 2).map((u) => u.req.toLowerCase()).join('; ')}.` }); out.line = out.text; p.debriefs.push(out); return out; }
  const chance = clamp(0.55 + (M.merit - (next.need.merit || 40)) / 20, 0.3, 0.95);
  if (rng.next() < chance) {
    promote(state, next, 'round');
    Object.assign(out, { won: true, post: next.id, label: next.label, text: `You got it: ${next.label}.${next.unlocks ? ` It brings ${next.unlocks}.` : ''}` });
  } else Object.assign(out, { text: `Passed over for ${next.label.toLowerCase()} this round. What they said: ${weakest ? weakest.label.toLowerCase() : 'not yet'}.`, weakest: weakest?.label || null });
  out.line = out.text;
  p.debriefs.push(out);
  return out;
}
function promote(state, rung, how) {
  const l = ensureLadder(state);
  l.rung = rung.id; l.since = state.week;
  (l.history ||= []).push({ week: state.week, rung: rung.id, how });
  state.log.push({ week: state.week, type: 'ladder_promoted', ref: rung.id, position: pos(state) });
  applyDelta(state, { path: 'profile', amount: 2, reason: `Named ${rung.label.toLowerCase()}`, kind: 'event' });
  state.inbox?.slips?.push({ id: `s_ladder_${rung.id}_${state.week}`, from: null, week: state.week, text: `You have been named ${rung.label.toLowerCase()}.${rung.unlocks ? ` It brings ${rung.unlocks}.` : ''}`, options: ['R-noted'], lapseWeek: state.week + 2, urgent: false, kind: 'ladder' });
}

// ------------------------------------------------------------------------------------------------ rival outlets
/** A rival outlet's offer to a reporter the readers know (at most one open at a time). */
function mediaOffer(state, world, rng) {
  const p = state.player;
  p.offers ||= [];
  for (const o of p.offers) if (o.status === 'open' && state.week > o.expires) o.status = 'lapsed';
  if (p.offers.some((o) => o.status === 'open')) return null;
  if (patronValue(state, 'readers') < 50 || rng.next() > 0.45) return null;
  const outlets = (world.outletsRaw?.outlets || []).filter((o) => o.real && o.id !== p.outlet && !/radio|tv|cbc|ctv/i.test(o.kind || '') && (!o.closed || o.closed > weekStart(state.week)));
  if (!outlets.length) return null;
  const o = rng.pick(outlets);
  const L = LADDERS.media, i = rungIndex(state);
  const rung = L[Math.min(L.length - 1, Math.max(1, i + (patronValue(state, 'readers') >= 62 ? 1 : 0)))];
  const offer = { id: `offer_${state.week}`, outlet: o.id, outletName: o.name, rung: rung.id, rungLabel: rung.label, week: state.week, expires: state.week + 4, status: 'open' };
  p.offers.push(offer);
  state.inbox?.slips?.push({ id: `s_offer_${state.week}`, from: null, week: state.week, text: `${o.name} wants you: ${rung.label.toLowerCase()}, if you come over. The offer stands four weeks (Career page).`, options: ['R-noted'], lapseWeek: state.week + 4, urgent: false, kind: 'offer' });
  return offer;
}
/** Accept or decline a rival outlet's offer. Accepting moves the byline and the rung; the old editor remembers. */
export function answerOffer(state, world, id, how) {
  const p = state.player, o = (p.offers || []).find((x) => x.id === id && x.status === 'open');
  if (!o) return { ok: false, error: 'No such offer open.' };
  if (how === 'decline') { o.status = 'declined'; movePatron(state, 'editor', 4, `You turned down ${o.outletName}`); return { ok: true, text: `You turned ${o.outletName} down. Your editor heard, and is grateful in the way editors are.` }; }
  if (how !== 'accept') return { ok: false, error: 'Accept or decline.' };
  o.status = 'accepted';
  const was = world.outletById?.[p.outlet]?.name || 'your old paper';
  (p.formerOutlets ||= []).push({ outlet: p.outlet, until: state.week, left: 'for a rival' });
  p.outlet = o.outlet;
  (p.patrons ||= {}).editor = 50;   // a new editor, who has read you but not worked with you
  movePatron(state, 'readers', -3, `Readers of ${was} lose your byline`);
  const L = LADDERS.media;
  if (L.findIndex((r) => r.id === o.rung) > rungIndex(state)) promote(state, L.find((r) => r.id === o.rung), 'offer');
  state.log.push({ week: state.week, type: 'outlet_changed', ref: o.outlet });
  return { ok: true, text: `You are ${o.rungLabel.toLowerCase()} at ${o.outletName} now. ${was} ran a paragraph on page two.` };
}

// ------------------------------------------------------------------------------------------------ the week
/**
 * The week's patrons (Resolve, after the career rounds): the position's own work this week moves its own patron up,
 * a week without it lets that patron cool; an elected office meets its voters on election week.
 */
export function tickLadder(state, world) {
  const P = pos(state);
  if (!LADDERS[P] || P === 'mp') return null;
  ensureLadder(state);
  const p = state.player, W = OWN_WORK[P] || {}, own = (POSITION_PATRONS[P] || [])[0];
  const wk = state.week;
  let lift = 0;
  const work = (p.office?.work || []).filter((x) => x.week === wk);
  for (const x of work) {
    if ((W.work || []).includes(x.id) || (P === 'media' && ['cover', 'interview'].includes(x.kind))) lift += x.band === 'strong' ? 2.5 : x.band === 'fine' ? 1.2 : -1.5;
  }
  const plan = p.hours?.plan || [];
  const hrs = sum(plan.filter((a) => (W.acts || []).includes(a.activityId)).map((a) => a.hours || 0));
  lift += Math.min(3, hrs * 0.3);
  if (P === 'media') {
    const ran = Object.values(p.docs || {}).filter((d) => d && d.week === wk && ['news_story', 'column'].includes(d.kind) && ['applied', 'judged'].includes(d.status));
    lift += Math.min(4, ran.length * 2);
    if (ran.length) movePatron(state, 'readers', Math.min(4, ran.reduce((s, d) => s + (d.kind === 'column' ? 2 : 1.2), 0)), 'Readers read you this week');
  }
  if (P === 'lobbyist') {
    const cl = p.office?.book?.clients || [];
    const delivered = cl.filter((c) => c.status === 'delivered' && c.doneWeek === wk).length, lost = cl.filter((c) => c.status === 'lost' && (c.lostWeek ?? c.due) === wk).length;
    lift += 6 * delivered - 8 * lost;
  }
  if (own && hasPatron(state, own) && LADDERS[P] && !['whip', 'association', 'leader'].includes(own)) {
    if (lift > 0) movePatron(state, own, round(lift, 1), 'The week\'s work');
    else if (lift < 0) movePatron(state, own, round(lift, 1), 'A bad week at the job');
    else movePatron(state, own, -0.4, `Nothing for ${LABEL(own).toLowerCase()} this week`);
  }
  return officeElection(state, world);
}
/** A mayor's or a provincial member's election, on its week: won from the patron and local standing, or lost. */
function officeElection(state, world) {
  const P = pos(state), L = LADDERS[P], i = rungIndex(state);
  const kind = { mayor: 'municipal', mla: 'provincial' }[P];
  if (!kind || electionWeek(state, kind) !== state.week) return null;
  const p = state.player, l = ensureLadder(state), own = POSITION_PATRONS[P][0];
  const rng = rngFor(state, 'office-election', `${P}_${state.week}`);
  const score = 0.5 * patronValue(state, own) + 0.3 * p.meters.local + 0.2 * p.meters.profile + rng.range(-10, 10);
  const won = score >= 40;
  l.terms = (l.terms || 0) + (won ? 1 : 0);
  (l.elections ||= []).push({ week: state.week, kind, won, score: round(score, 1) });
  state.log.push({ week: state.week, type: 'office_election', ref: kind, won });
  if (won) { if (L[i + 1]?.need?.election === kind) promote(state, L[i + 1], 'election'); movePatron(state, own, 5, 'Re-elected'); }
  else { l.defeated = state.week; movePatron(state, own, -15, 'Defeated at the polls'); applyDelta(state, { path: 'local', amount: -5, reason: `Lost the ${kind} election`, kind: 'event' }); }
  state.inbox?.slips?.push({ id: `s_office_el_${state.week}`, from: null, week: state.week, text: won ? `Re-elected. The ${kind} election went your way.` : `Defeated in the ${kind} election. The next door is federal: Seek the nomination.`, options: ['R-noted'], lapseWeek: state.week + 2, urgent: !won, kind: 'office_election' });
  return { kind, won };
}

// ------------------------------------------------------------------------------------------------ objectives that can be done
/** The documents a position may write from the Office page and the boards (ui/screens/office.js writeLinks). */
export function writableKinds(state) {
  const P = pos(state), p = state.player;
  if (P === 'media') return ['news_story', ...(hasColumn(state) ? ['column'] : [])];
  const out = ['press_release', 'pitch_letter', 'statement'];
  const inCaucus = !sitsOutsideSafe(state);
  if ((P === 'mp' || P === 'senator') && inCaucus) { out.push('caucus_speech'); if (p.party === state.government?.party) out.push('caucus_submission'); }
  if (P === 'mp') out.push('so43', 'qp_question');
  else out.push('op_ed');
  return out;
}
function sitsOutsideSafe(state) { try { return sitsOutside(state); } catch { return false; } }
/**
 * Can the position do this objective this quarter? Each test is checked against what the game offers the position:
 * activities it may book (availableActivities; a sitting-only one counts when the quarter sits), documents it may
 * write, its own work (POSITION_WORK) and public appearances (appearancesFor).
 */
export function objectiveDoable(state, world, def, sittingWeeks = 0) {
  const P = pos(state), p = state.player;
  let acts = null;
  const actOk = (id) => {
    acts ||= availableActivities(state, world);
    const a = acts.find((x) => x.id === id);
    return !!a && (a.available || (a.why === 'the House is not sitting' && sittingWeeks >= 3) || (a.why === 'no committee seat yet' && P === 'mp' && state.week <= HOUSE.committeeWeek && sittingWeeks >= 3));
  };
  // the position's own work (office.js POSITION_WORK; OWN_WORK names the same ids) and its public appearances (all but
  // the Gallery: office.js appearancesFor). Imported by name, not from office.js, to keep careers.js free of a cycle.
  const workOk = (id) => P !== 'candidate' && (OWN_WORK[P]?.work || []).includes(id);
  switch (def.test) {
    case 'hours': return def.acts.some(actOk);
    case 'docs': return def.kinds.some((k) => writableKinds(state).includes(k));
    case 'work': return def.ids.some(workOk);
    case 'kind': return P === 'media';
    case 'appear': return P !== 'media';
    case 'clients_signed': return P === 'lobbyist' && workOk('lob_client');
    case 'patron_at_least': return hasPatron(state, def.patron);
    case 'raised': return actOk('fundraising_calls') && !!p.ridingId && !p.ridingDeferred;
    case 'members': return actOk('membership_drive');
    case 'exec': return actOk('riding_exec');
    case 'caucus_all': case 'confidence_all': case 'casework_lt': return P === 'mp' && !p.seatless;
    case 'off_line_zero': return P === 'mp' || P === 'senator';
    case 'local_at_least': case 'local_gain': return hasPatron(state, 'constituents');
    case 'donors_kept': return actOk('fundraising_calls');
    default: return false;
  }
}
