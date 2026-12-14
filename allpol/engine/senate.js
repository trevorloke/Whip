// The Red Chamber (batch 8): a senator's own game. Senate Question Period put to the Leader of the Government in
// the Senate; the Commons bills at third reading in the Senate, which a senator can pass, oppose, amend (back to the
// Commons) or delay (the bill's date on the legislative calendar moves: legislation.js); a seat on a standing
// committee whose study hears witnesses and tables a report; and the letters from the senator's province or
// division. Every piece of it books hours, counted week by week, beside the senate_* activities of the plan.
import { card, addMemory } from './npc.js';
import { senators } from './notables.js';
import { ministersNow, govParty } from './ministry.js';
import { liveIssues } from './issues.js';
import { sittingAfter } from './legislation.js';
import { applyDelta } from './effects.js';
import { rngFor } from './rng.js';
import { clamp, round, lowerKeep } from './util.js';
import { logLive } from './liverecord.js';
import { personName } from './posfiles.js';
import { fresh } from './lines.js';

const F = (o) => Object.freeze(o);
const isSenator = (state) => (state.player.position || 'mp') === 'senator';
const PROV_NAME = F({ ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'the Yukon', NT: 'the Northwest Territories' });
const PROV_REGION = F({ NL: 'Atlantic', PE: 'Atlantic', NS: 'Atlantic', NB: 'Atlantic', QC: 'Quebec', ON: 'Ontario', MB: 'Prairies', SK: 'Prairies', AB: 'Prairies', BC: 'BC', YT: 'North', NT: 'North' });
// Quebec's senators sit for the twenty-four divisions of the old Legislative Council
const QC_DIVISIONS = ['De Lanaudière', 'Shawinegan', 'Rigaud', 'Kennebec', 'De la Vallière', 'Grandville', 'Mille Isles', 'Inkerman', 'Wellington', 'Saurel', 'Repentigny', 'Bedford', 'De Salaberry', 'Lauzon', 'Stadacona', 'Alma', 'Victoria', 'Montarville'];

export const SENATE_COMMITTEES = F({
  banking: { name: 'Banking, Trade and Commerce', files: ['finance', 'industry', 'trade', 'consumer'], studies: ['the Bank Act revision', 'the trust and loan companies', 'the competition law amendments', 'foreign investment review'] },
  legal: { name: 'Legal and Constitutional Affairs', files: ['justice', 'solicitor', 'constitution', 'federal-provincial'], studies: ['the Canadian Charter of Rights in draft', 'the Official Secrets Act', 'the parole system', 'the young offenders proposals'] },
  finance: { name: 'National Finance', files: ['finance', 'treasury', 'revenue'], studies: ['the Main Estimates', 'Crown corporations and their borrowing', 'the cost of indexed pensions', 'federal-provincial transfer payments'] },
  foreign: { name: 'Foreign Affairs', files: ['external', 'defence', 'trade', 'cida'], studies: ['Canada\'s relations with the United States', 'the Middle East', 'the North-South dialogue', 'NORAD renewal'] },
  agriculture: { name: 'Agriculture, Fisheries and Forestry', files: ['agriculture', 'fisheries', 'forestry', 'environment'], studies: ['the Crow rate', 'the east coast groundfish quotas', 'soil erosion on the Prairies', 'the spruce budworm'] },
  social: { name: 'Health, Welfare and Science', files: ['health', 'welfare', 'labour', 'science', 'education'], studies: ['the aged and their pensions', 'child poverty', 'science policy', 'medicare and extra-billing'] },
  transport: { name: 'Transport and Communications', files: ['transport', 'communications', 'energy'], studies: ['VIA Rail and the passenger trains', 'the future of the Canadian Broadcasting Corporation', 'pay television', 'the Arctic pipelines'] },
});
const LETTERS = F({
  Atlantic: ['a fish plant manager about the quota', 'a widow in a fishing village about her pension cheque', 'the harbour commission about the wharf', 'a mill town council about the closure'],
  Quebec: ['a parish priest about the church roof grant', 'the caisse populaire about farm credit', 'a school board about French-language funding', 'a dairy farmer about the milk quota'],
  Ontario: ['a plant local about the layoffs', 'a township reeve about the county road', 'a hospital board about its beds', 'a war veteran about his allowance'],
  Prairies: ['a wheat pool delegate about the Crow rate', 'a rancher about the export price', 'a town council about the branch line', 'an oil field worker about the excise'],
  BC: ['a logger\'s wife about the camp closures', 'a fishermen\'s union about the salmon licences', 'a port about the grain terminal', 'a band council about the land claim'],
  North: ['a hamlet council about the airstrip', 'a co-op store about freight rates', 'a mine about the road', 'a trapper about the fur price'],
});
const QP_LINES = F({
  good: [
    (L, t) => `${L} had no answer on ${t} that the chamber believed, and said he would take the question as notice.`,
    (L, t) => `The question on ${t} was short and exact; ${L} read from a card and looked unhappy doing it.`,
    (L, t) => `On ${t}, ${L} promised a written answer. The Gallery's one reporter in the Senate wrote that down.`,
    (L, t) => `A supplementary on ${t} caught ${L} without a brief: "I shall inquire, honourable senators."`,
  ],
  fair: [
    (L, t) => `${L} answered on ${t} at length and said little; the question is on the record.`,
    (L, t) => `On ${t}, the government leader gave the departmental line. Two senators across the aisle nodded at your question.`,
    (L, t) => `${L} took the question on ${t} with courtesy and a promise to look into it.`,
  ],
  poor: [
    (L, t) => `${L} turned the question on ${t} back on you, and the chamber enjoyed it more than you did.`,
    (L, t) => `The question on ${t} ran long; the Speaker cut you off before the point.`,
  ],
});
const VOTE_ACTS = F({
  yea: { label: 'Vote for it at third reading', hours: 2, preview: 'The bill passes with your vote; the government leader will remember it.' },
  nay: { label: 'Speak and vote against it', hours: 3, preview: 'On the record against it. The bill is likely to pass all the same.' },
  amend: { label: 'Move an amendment', hours: 4, preview: 'If it carries, the bill goes back to the Commons with the Senate\'s change, two weeks or more.' },
  delay: { label: 'Move the adjournment of the debate', hours: 2, preview: 'Holds the bill a week or two. The House will call it obstruction.' },
});

// ------------------------------------------------------------------------------------------------ state
/** The senator's Senate: the committee, its study, the letters and the hours (made once; keeps across turns). */
export function ensureSenate(state, world) {
  const p = state.player;
  if (!isSenator(state)) return null;
  if (p.senate) return p.senate;
  const prov = p.present?.prov || p.home?.prov || p.life?.homeProv || 'ON';
  const rng = rngFor({ seed: state.seed, week: 0 }, 'senate', p.id);
  const fm = Object.entries(p.fileMastery || {}).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const key = Object.keys(SENATE_COMMITTEES).find((k) => fm.some((f) => SENATE_COMMITTEES[k].files.includes(f))) || rng.pick(Object.keys(SENATE_COMMITTEES));
  p.senate = {
    prov, division: prov === 'QC' ? rng.pick(QC_DIVISIONS) : null,
    committee: { key, name: SENATE_COMMITTEES[key].name, chair: personName(world, rng, 'Ontario', 'en', new Set([p.name])), study: newStudy(key, 0, state.week), reports: [] },
    votes: [], questions: [], letters: [], answered: 0, hours: {}, acts: {}, log: [],
  };
  return p.senate;
}
function newStudy(key, n, week) {
  const C = SENATE_COMMITTEES[key];
  return { title: C.studies[n % C.studies.length], n, began: week, hearings: 0, need: 3, witnesses: [] };
}
const book = (state, S, hours, what) => {
  const p = state.player;
  p.hours.cardHours = (p.hours.cardHours || 0) + hours;
  S.hours[state.week] = round((S.hours[state.week] || 0) + hours, 1);
  logLive(state, { kind: 'senate', what });
};
const freeHours = (state) => { const p = state.player; return (p.hours?.free ?? p.hours?.budget ?? 60) - (p.hours?.cardHours || 0) - (p.hours?.talkHours || 0); };
/** The Leader of the Government in the Senate: the minister who holds it, else a senator of the governing party. */
export function govLeaderSenate(state, world) {
  const m = ministersNow(state, world).find((x) => (x.portfolios || [x.title]).some((t) => /Senate/i.test(t)));
  if (m) return { id: m.npcId, name: m.name };
  const gov = govParty(state);
  const id = senators(state, world).find((x) => card(state, world, x)?.party === gov) || senators(state, world)[0];
  return id ? { id, name: card(state, world, id)?.name || 'the government leader' } : { id: null, name: 'the government leader' };
}
/** The Commons bills now before the Senate (third reading there), from the legislative calendar. */
export function senateBills(state) {
  const L = state.house?.leg;
  if (!L) return [];
  return (L.bills || []).filter((b) => b.parl === L.parl && b.status === 'active' && b.at === 'senate');
}
/** The Senate's composition as the senator counts it: the government's senators, the opposition's. */
function senateCount(state) {
  const gov = govParty(state);
  // the Senate of 1979: Liberal appointments over sixteen years; a party's share grows with its years in power
  const lib = gov === 'LIB' ? 74 : 68;
  return { LIB: lib, PC: 100 - lib - 4, other: 4, total: 100 };
}
const topics = (state, world) => {
  const out = [];
  for (const i of liveIssues(state, world).slice(0, 6)) out.push({ id: `iss_${i.id}`, title: i.title, file: i.file });
  for (const b of senateBills(state).slice(0, 2)) out.push({ id: `bill_${b.id}`, title: `Bill ${b.id}, ${b.title}`, file: null });
  return out.slice(0, 4);
};

// ------------------------------------------------------------------------------------------------ the scene
/** The chamber as the senator sees it this week (live scene 'senate'). */
export function senateScene(state, world) {
  const S = ensureSenate(state, world);
  if (!S) return null;
  const sitting = !!state.house?.sitting;
  const used = S.acts[state.week] || [];
  const leader = govLeaderSenate(state, world);
  const bills = senateBills(state).map((b) => {
    const mine = S.votes.find((v) => v.bill === b.id && v.parl === b.parl);
    return { id: b.id, title: b.title, due: b.due, held: b.senateHold || null, amended: !!b.senateAmended, mine: mine ? mine.how : null, options: mine ? [] : Object.entries(VOTE_ACTS).map(([id, a]) => ({ id, label: a.label, preview: `${a.preview} ${a.hours} h.`, hours: a.hours })) };
  });
  const st = S.committee.study;
  const lettersNow = lettersOf(state, world, S);
  return {
    kind: 'chamber', sitting, leader: leader.name, prov: PROV_NAME[S.prov] || S.prov, division: S.division,
    qp: { asked: used.includes('qp'), topics: topics(state, world) },
    bills,
    committee: { name: S.committee.name, chair: S.committee.chair, study: st.title, hearings: st.hearings, need: st.need, witnesses: st.witnesses.slice(-4), canReport: st.hearings >= st.need, done: used.includes('committee'), reports: S.committee.reports.slice(-3).reverse() },
    letters: { list: lettersNow, done: used.includes('letters'), answered: S.answered },
    hoursThisWeek: S.hours[state.week] || 0, hoursTotal: round(Object.values(S.hours).reduce((a, b) => a + b, 0), 1),
    log: S.log.slice(-6).reverse(),
  };
}
function lettersOf(state, world, S) {
  const region = PROV_REGION[S.prov] || 'Ontario';
  const rng = rngFor(state, 'senate-letters', state.week);
  const pool = LETTERS[region] || LETTERS.Ontario;
  const where = S.division ? `the division of ${S.division}` : PROV_NAME[S.prov];
  return [0, 1].map((i) => ({ from: pool[(state.week + i * 2 + rng.int(0, pool.length - 1)) % pool.length], where }));
}

/** The senator's move. act: 'qp' (arg: topic id), 'vote' (arg: bill id, how), 'hearing', 'report', 'letters'. */
export function senateAct(state, world, act, arg = null, how = null) {
  const S = ensureSenate(state, world);
  if (!S) return { ok: false, error: 'Only a senator sits in the Senate.' };
  const used = (S.acts[state.week] ||= []);
  const p = state.player;
  const rng = rngFor(state, 'senate-act', state.week, act, arg || '', how || '');
  const attr = (k) => p.attrs?.[k] ?? 3;
  const say = (text) => { S.log.push({ week: state.week, text }); return text; };
  if (act === 'qp') {
    if (!state.house?.sitting) return { ok: false, error: 'The Senate is not sitting this week.' };
    if (used.includes('qp')) return { ok: false, error: 'You have had your question this week.' };
    const T = topics(state, world).find((t) => t.id === arg) || topics(state, world)[0];
    if (!T) return { ok: false, error: 'Nothing on the order paper to ask about.' };
    if (freeHours(state) < 2) return { ok: false, error: 'Needs 2 free hours this week.' };
    used.push('qp'); book(state, S, 2, `asked the government leader in the Senate about ${lowerKeep(T.title)}`);
    const roll = rng.next() * 6 + attr('oratory');
    const band = roll >= 7.5 ? 'good' : roll >= 4.5 ? 'fair' : 'poor';
    const L = govLeaderSenate(state, world);
    const line = fresh(state, rng, `senate-qp-${band}`, QP_LINES[band])(L.name, T.title);
    applyDelta(state, { path: 'profile', amount: band === 'good' ? 1 : band === 'fair' ? 0.4 : -0.3, reason: `Senate question: ${T.title}`, kind: 'senate' });
    if (L.id) addMemory(state, world, L.id, { what: `was asked about ${T.title} in the Senate by ${p.name}`, effect: band === 'good' ? -1 : 0, salience: 1, tags: ['senate'] }, { spread: false });
    S.questions.push({ week: state.week, topic: T.title, band });
    return { ok: true, band, text: say(line) };
  }
  if (act === 'vote') {
    const b = senateBills(state).find((x) => x.id === arg);
    if (!b) return { ok: false, error: 'That bill is not before the Senate.' };
    const V = VOTE_ACTS[how];
    if (!V) return { ok: false, error: 'Vote for it, against it, amend it or delay it.' };
    if (S.votes.some((v) => v.bill === b.id && v.parl === b.parl)) return { ok: false, error: 'You have had your say on that bill.' };
    if (freeHours(state) < V.hours) return { ok: false, error: `Needs ${V.hours} free hours this week.` };
    book(state, S, V.hours, `${how === 'yea' ? 'voted for' : how === 'nay' ? 'voted against' : how === 'amend' ? 'moved an amendment to' : 'moved to adjourn the debate on'} Bill ${b.id} in the Senate`);
    const C = senateCount(state), gov = govParty(state), mineGov = p.party === gov;
    // the party with the Senate majority decides an amendment or an adjournment; the senator's own case tips it
    const majority = C.LIB > C.total / 2 ? 'LIB' : 'PC';
    const odds = clamp((p.party === majority ? 0.55 : 0.2) + (attr('backroom') - 3) * 0.05 + (mineGov ? -0.1 : 0.05), 0.05, 0.85);
    let text, result = 'passed';
    const week = state.week;
    if (how === 'amend' || how === 'delay') {
      const carried = rng.chance(odds);
      if (carried && how === 'amend') {
        b.senateAmended = { week, by: p.name };
        b.senateHold = sittingAfter(world, Math.max(week, b.due ?? week), 2);
        b.due = b.senateHold; b.onPaper = null;
        (b.history ||= []).push({ stage: 'senate', week, amended: true });
        result = 'amended';
        text = `Your amendment to Bill ${b.id} carried in the Senate. The bill goes back to the Commons with the Senate's change; it cannot become law until the House concurs.`;
        (state.continuityWire ||= []).push({ week, text: `The Senate amends Bill ${b.id}, ${b.title}, on the motion of Senator ${p.name.split(' ').slice(-1)[0]}; the bill returns to the Commons.` });
        applyDelta(state, { path: 'profile', amount: 1.5, reason: `Senate amendment to Bill ${b.id}`, kind: 'senate' });
      } else if (carried) {
        b.senateHold = sittingAfter(world, Math.max(week, b.due ?? week), rng.int(1, 2));
        b.due = b.senateHold; b.onPaper = null;
        result = 'delayed';
        text = `The adjournment carried: Bill ${b.id} waits in the Senate. The government House leader is not amused.`;
        (state.continuityWire ||= []).push({ week, text: `The Senate adjourns debate on Bill ${b.id}, ${b.title}; third reading is put off.` });
        applyDelta(state, { path: 'profile', amount: 0.6, reason: `Held up Bill ${b.id}`, kind: 'senate' });
      } else {
        result = 'lost';
        text = how === 'amend' ? `Your amendment to Bill ${b.id} was defeated; the bill goes on to third reading as the Commons sent it.` : `The motion to adjourn was defeated; third reading of Bill ${b.id} goes ahead.`;
      }
    } else {
      text = how === 'yea' ? `You voted for Bill ${b.id}, ${b.title}, at third reading in the Senate.` : `You spoke and voted against Bill ${b.id}, ${b.title}. The Senate Hansard has your speech.`;
      applyDelta(state, { path: 'profile', amount: how === 'nay' ? 0.5 : 0.2, reason: `Third reading of Bill ${b.id}`, kind: 'senate' });
    }
    const yeas = how === 'nay' ? C[gov] + rng.int(2, 8) : C[gov] + (mineGov ? 0 : 1) + rng.int(4, 12);
    S.votes.push({ week, bill: b.id, parl: b.parl, title: b.title, how, result, yeas: clamp(yeas, 20, 95), nays: clamp(C.total - yeas - rng.int(8, 20), 2, 70) });
    return { ok: true, result, text: say(text) };
  }
  if (act === 'hearing' || act === 'report') {
    if (used.includes('committee')) return { ok: false, error: 'The committee has met once this week.' };
    const st = S.committee.study;
    const H = act === 'report' ? 5 : 4;
    if (freeHours(state) < H) return { ok: false, error: `Needs ${H} free hours this week.` };
    if (act === 'report' && st.hearings < st.need) return { ok: false, error: `The committee has heard ${st.hearings} of the ${st.need} witnesses it wants.` };
    used.push('committee');
    if (act === 'hearing') {
      const w = { name: personName(world, rng, PROV_REGION[S.prov] || 'Ontario', S.prov === 'QC' ? 'fr' : 'en', new Set(st.witnesses.map((x) => x.name))), from: rng.pick(['a deputy minister', 'a university economist', 'the industry association', 'a provincial minister', 'a labour federation', 'a citizens\' group']) };
      st.witnesses.push(w); st.hearings += 1;
      book(state, S, H, `sat on the Senate committee on ${S.committee.name} hearing ${w.from}`);
      applyDelta(state, { path: 'profile', amount: 0.2, reason: `Senate committee: ${st.title}`, kind: 'senate' });
      return { ok: true, text: say(`The committee on ${S.committee.name} heard ${w.name}, ${w.from}, on ${st.title}. ${st.hearings} of ${st.need} hearings.`) };
    }
    const rep = { week: state.week, title: `Report on ${st.title}`, study: st.title, committee: S.committee.name, witnesses: st.witnesses.length };
    S.committee.reports.push(rep);
    S.committee.study = newStudy(S.committee.key, st.n + 1, state.week);
    book(state, S, H, `tabled the report of the Senate committee on ${S.committee.name}`);
    applyDelta(state, { path: 'profile', amount: 2, reason: `Senate report: ${st.title}`, kind: 'senate' });
    (state.continuityWire ||= []).push({ week: state.week, text: `The Senate Standing Committee on ${S.committee.name} tables its report on ${st.title}, with Senator ${p.name.split(' ').slice(-1)[0]} among its authors.` });
    return { ok: true, report: rep, text: say(`The report on ${st.title} is tabled. The committee moves on to ${S.committee.study.title}.`) };
  }
  if (act === 'letters') {
    if (used.includes('letters')) return { ok: false, error: 'The letters are answered for this week.' };
    if (freeHours(state) < 2) return { ok: false, error: 'Needs 2 free hours this week.' };
    used.push('letters');
    const L = lettersOf(state, world, S);
    book(state, S, 2, `answered the letters from ${L[0].where}`);
    S.answered += L.length;
    S.letters.push(...L.map((x) => ({ week: state.week, ...x })));
    if (S.letters.length > 20) S.letters.splice(0, S.letters.length - 20);
    applyDelta(state, { path: 'profile', amount: 0.3, reason: `Letters from ${L[0].where}`, kind: 'senate' });
    return { ok: true, text: say(`You answered ${L.map((x) => x.from).join(' and ')}. ${L[0].where} has a senator who writes back.`) };
  }
  return { ok: false, error: 'Not something a senator does.' };
}

/**
 * A week opens (office.js openOfficeWeek): last week's planned Senate work counts in the hours; hours of committee
 * work in the plan bring the study on; a bill the Senate amended goes back for the Commons' concurrence.
 */
export function tickSenate(state, world) {
  const S = ensureSenate(state, world);
  if (!S) return [];
  const p = state.player, out = [];
  const planned = (p.hours?.plan || []).filter((a) => /^senate_/.test(a.activityId));
  const prev = state.week - 1;
  if (planned.length && !S.planCounted?.[prev]) {
    (S.planCounted ||= {})[prev] = true;
    const h = planned.reduce((t, a) => t + (+a.hours || 0), 0);
    S.hours[prev] = round((S.hours[prev] || 0) + h, 1);
    const ch = planned.filter((a) => a.activityId === 'senate_committee').reduce((t, a) => t + (+a.hours || 0), 0);
    if (ch >= 4 && S.committee.study.hearings < S.committee.study.need) { S.committee.study.hearings += 1; out.push(`The committee on ${S.committee.name} sat on ${S.committee.study.title}.`); }
  }
  for (const b of senateBills(state)) {
    if (b.senateAmended && !b.senateAmended.concurred && b.due != null && b.due <= state.week) {
      b.senateAmended.concurred = state.week;
      const t = `The Commons concurs in the Senate's amendment to Bill ${b.id}, ${b.title}.`;
      (state.continuityWire ||= []).push({ week: state.week, text: t }); out.push(t);
    }
  }
  return out;
}
