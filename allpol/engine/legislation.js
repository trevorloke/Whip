// The legislative calendar (owner feedback, batch 4: votes tell the truth, and both weeks of a turn have House business
// the member can act on). The House's ordinary business as the Standing Orders of 1979 arrange it:
//  - government bills, each with its own number for the life of the Parliament (C-1 is the pro forma bill read at every
//    opening, so the government's own begin at C-2), moving through the stages in order: first reading, second reading,
//    committee, report stage, third reading, the Senate and Royal Assent. A stage is never taken twice; a bill the
//    House defeats stops where it fell, and dissolution kills whatever is on the Order Paper. The Government House
//    Leader calls a bill for a division when the government can carry it, or, ahead in the polls, dares the House to
//    defeat it; a bill the House would defeat waits on the paper.
//  - the business of supply in its seasons: the three supply periods end on 10 December, 26 March and 30 June (the
//    supplementary estimates in December, interim supply in March, the Main Estimates, tabled by 1 March, in June).
//  - the opposition's allotted days: a recognised party's motion on the issue leading the polls that it can best use.
// A week's paper is drawn once, a turn ahead with the rest of the Order Paper, and what it says is what happens: the
// divisions go on the pending list for the member to settle; the rest is applied when the week is resolved.
import { rngFrom } from './rng.js';
import { isSitting, weekStart, weekOf, addDays, dowOf, weekdayIndex, dayLabel } from './time.js';
import { issueLive } from './issues.js';
import { partyIds } from './parties.js';
import { issueStandings } from './elections.js';
import { ministerFor } from './ministry.js';
import { partyLine } from './house.js';
import { HOUSE } from './rules/balance.js';

export const STAGES = ['first', 'second', 'committee', 'report', 'third', 'senate', 'assent'];
const NEXT = { first: 'second', second: 'committee', committee: 'report', report: 'third', third: 'senate', senate: 'assent' };
export const STAGE_WORDS = { first: 'first reading', second: 'second reading', committee: 'committee', report: 'report stage', third: 'third reading', senate: 'the Senate', assent: 'Royal Assent' };
const DIVIDES = new Set(['second', 'third']);

// The government's measures on the live files (one bill a file, introduced once a Parliament and never again once it is
// law). `support`: how the opposition stands on the bill in principle ('all': every party votes for it; or the parties
// that do); every other opposition party votes against it. Files that are not bills (the constitutional resolution,
// the defence estimates, the embassy) and the money bills the calendar brings anyway are left out.
const ISSUE_BILLS = {
  oil_pricing: { title: 'the Petroleum Administration Act amendments', file: 'Energy' },
  petro_can: { title: 'the Petro-Canada bill', file: 'Energy' },
  mortgage_deductibility: { title: 'the mortgage interest and property tax credit bill', file: 'Finance', support: { SC: 'yea' } },
  gas_tax: { title: 'the Excise Tax Act amendments', file: 'Finance', money: true },
  freedom_of_information: { title: 'the Freedom of Information bill', file: 'Justice', support: 'all' },
  unemployment: { title: 'the Unemployment Insurance Act amendments', file: 'Employment' },
  fisheries: { title: 'the Fisheries Act amendments', file: 'Fisheries', support: 'all' },
  boat_people: { title: 'the Immigration Act amendments', file: 'Immigration', support: 'all' },
  referendum: { title: 'the federal-provincial fiscal arrangements bill', file: 'Finance' },
  auto_industry: { title: 'the automotive assistance bill', file: 'Industry', support: { NDP: 'yea' } },
  acid_rain: { title: 'the Clean Air Act amendments', file: 'Environment', support: 'all' },
  energy_security: { title: 'the Canada Oil and Gas bill', file: 'Energy', support: { NDP: 'yea' } },
  farm_debt: { title: 'the Farm Credit Act amendments', file: 'Agriculture', support: 'all' },
  recession: { title: 'the job creation bill', file: 'Employment', support: { NDP: 'yea' } },
  crow_rate: { title: 'the Western Grain Transportation bill', file: 'Transport' },
  wage_restraint: { title: 'the Public Sector Compensation Restraint bill', file: 'Treasury Board', support: { PC: 'yea' } },
  pensions: { title: 'the Old Age Security Act amendments', file: 'Health', support: 'all' },
  medicare: { title: 'the Canada Health bill', file: 'Health', support: 'all' },
};
const NOT_BILLS = new Set(['constitution', 'deficit', 'cruise', 'embassy', 'west_alienation', 'inflation_rates']);
// Every government needs money and housekeeping: the borrowing authority for the fiscal year (first, always), and the
// bills every session carries, one of each a calendar year ('once': until it is law).
const STANDING = [
  { key: 'income_tax', title: (y) => `the Income Tax Act amendments, ${y}`, file: 'Finance', money: true },
  { key: 'statute_law', title: (y) => `the Statute Law (Miscellaneous Provisions) bill, ${y}`, file: 'Justice', support: 'all' },
  { key: 'criminal_law', title: (y) => `the Criminal Law Amendment bill, ${y}`, file: 'Justice' },
  { key: 'labour_code', title: (y) => `the Canada Labour Code amendments, ${y}`, file: 'Labour', support: { NDP: 'yea' } },
  { key: 'customs', title: (y) => `the Customs Tariff amendments, ${y}`, file: 'Finance', money: true },
  { key: 'housing', title: (y) => `the National Housing Act amendments, ${y}`, file: 'Housing', support: 'all' },
  { key: 'shipping', title: (y) => `the Canada Shipping Act amendments, ${y}`, file: 'Transport', support: 'all' },
  { key: 'small_business', title: (y) => `the Small Businesses Loans Act amendments, ${y}`, file: 'Small Business', support: 'all' },
  { key: 'bank_act', title: () => 'the Bank Act revision', file: 'Finance', per: 'once', support: 'all' },
  { key: 'pension_plan', title: (y) => `the Canada Pension Plan amendments, ${y}`, file: 'Health' },
  { key: 'elections_act', title: (y) => `the Canada Elections Act amendments, ${y}`, file: 'Privy Council', support: 'all' },
];
// The standing committees of 1979-80 a department's bills went to (money bills go to the Committee of the Whole).
const COMMITTEE = {
  Justice: 'Justice and Legal Affairs', Finance: 'Finance, Trade and Economic Affairs', Energy: 'National Resources and Public Works', Fisheries: 'Fisheries and Forestry',
  Environment: 'Fisheries and Forestry', Transport: 'Transport and Communications', Agriculture: 'Agriculture', Health: 'Health, Welfare and Social Affairs',
  Employment: 'Labour, Manpower and Immigration', Immigration: 'Labour, Manpower and Immigration', Labour: 'Labour, Manpower and Immigration', Industry: 'Finance, Trade and Economic Affairs',
  'Small Business': 'Finance, Trade and Economic Affairs', 'Treasury Board': 'Miscellaneous Estimates', Housing: 'Health, Welfare and Social Affairs', 'Privy Council': 'Privileges and Elections',
};
export const committeeOf = (b) => (b?.money ? 'the Committee of the Whole' : `the Standing Committee on ${COMMITTEE[b?.file] || 'Miscellaneous Estimates'}`);
// The ministers a bill's file belongs to (ministry.ministerFor matches portfolio words).
const MINISTER_WORD = { Employment: 'Employment', Immigration: 'Immigration', Labour: 'Labour', Industry: 'Industry', 'Small Business': 'Small Business', Housing: 'Housing', 'Privy Council': 'Privy Council', Environment: 'Environment', 'Treasury Board': 'Treasury Board' };
// What an opposition day is about: the perennial worries and the live files they stand for (a party does not move on
// inflation one week and on interest rates the next).
const FAMILY = { inflation_rates: 'inflation', deficit: 'inflation', unemployment: 'jobs', recession: 'jobs', referendum: 'unity', constitution: 'unity', oil_pricing: 'energy', energy_security: 'energy', gas_tax: 'energy' };
const ISSUE_OF = { inflation: 'inflation_rates', jobs: 'unemployment', unity: 'referendum', energy: 'oil_pricing' };
const ADJ = { PC: 'Progressive Conservative', LIB: 'Liberal', NDP: 'New Democratic', SC: 'Social Credit' };
const ADJ_FR = { PC: 'progressiste-conservatrice', LIB: 'libérale', NDP: 'néo-démocrate', SC: 'créditiste' };
const MOTIONS = [
  (say) => `That this House condemns the government for its handling of ${say}.`,
  (say) => `That this House calls upon the government to change course on ${say}.`,
  (say) => `That this House regrets the failure of the government to act on ${say}.`,
  (say) => `That, in the opinion of this House, the government has failed the country on ${say}.`,
];

const parlOf = (state) => state.parliament || 31;
/** The fiscal year an ISO date falls in: '1979-80' (1 April to 31 March). */
export const fiscalYear = (iso) => { const y = +iso.slice(0, 4), a = +iso.slice(5, 7) >= 4 ? y : y - 1; return `${a}-${String(a + 1).slice(2)}`; };
const nextFy = (fy) => { const a = +fy.slice(0, 4) + 1; return `${a}-${String(a + 1).slice(2)}`; };
/** The k-th sitting week after `week` (k ≥ 1); week + k when no sitting is in reach. */
export function sittingAfter(world, week, k = 1) {
  let n = week, left = Math.max(1, k);
  for (let guard = 0; guard < 80; guard++) { n++; if (isSitting(world, n) && --left === 0) return n; }
  return week + k;
}

/** The legislative state: {parl, next, opened, bills, paper, oppDays, mains, divNo}. */
export function legState(state) {
  return (state.house.leg ||= { parl: null, next: 2, opened: null, bills: [], paper: {}, oppDays: [], mains: {}, divNo: 0 });
}
/** The first sitting week after the last general election: the week of the Speech from the Throne. */
function openingWeek(state, world) {
  const from = state.lastElectionWeek ?? 0;
  for (let n = from + 1; n < from + 80; n++) if (isSitting(world, n)) return n;
  return from + 1;
}
/** A new Parliament: what stood on the old one's Order Paper died with it, and the numbering starts again at C-2. */
function syncParliament(state, world) {
  const L = legState(state);
  const parl = parlOf(state);
  if (L.parl === parl) return L;
  for (const b of L.bills) if (b.status === 'active' || b.status === 'notice') { b.status = 'died'; b.died = state.week; b.onPaper = null; }
  L.parl = parl; L.next = 2; L.opened = openingWeek(state, world); L.divNo = 0;
  return L;
}
/** The session as it stands (a new Parliament synced): the legislative state. */
export const currentSession = (state, world) => syncParliament(state, world);
/**
 * A new session of the same Parliament (a change of government without an election: the Governor General has asked
 * another party to govern). The old government's bills die on prorogation; the new ministry reads its own Speech from
 * the Throne at the next sitting. Numbering carries on in the Parliament's list.
 */
export function newSession(state, world) {
  const L = syncParliament(state, world);
  for (const b of L.bills) if (b.parl === L.parl && (b.status === 'active' || b.status === 'notice')) { b.status = 'died'; b.died = state.week; b.onPaper = null; b.prorogued = true; }
  for (const w of Object.keys(L.paper)) if (+w > state.week) delete L.paper[w];
  L.session = (L.session || 1) + 1;
  L.opened = sittingAfter(world, state.week, 1);
  L.pledged = [];
  return L;
}
/** The next number in this Parliament's list of recorded divisions (Division No. 1, 2, ...). */
export function divisionNo(state) {
  const L = legState(state);
  if (L.parl !== parlOf(state)) return null;
  return ++L.divNo;
}
/** Parliament is dissolved: every bill not yet law dies on the Order Paper, and the paper for the weeks to come goes. */
export function dissolveBills(state) {
  const L = state.house?.leg;
  if (!L) return;
  for (const b of L.bills) if (b.status === 'active' || b.status === 'notice') { b.status = 'died'; b.died = state.week; b.onPaper = null; }
  for (const w of Object.keys(L.paper)) if (+w > state.week) delete L.paper[w];
}
const live = (L) => L.bills.filter((b) => b.parl === L.parl && (b.status === 'active' || b.status === 'notice'));

// ------------------------------------------------------------------------------------------------ supply
/**
 * The day the House concurs in the estimates for a supply period ending `endIso`: the last sitting day before it,
 * deferred divisions being taken Tuesday to Thursday. {week, day} or null.
 */
function supplyDay(world, endIso) {
  const t = addDays(endIso, -1);
  let wk = weekOf(t), day = weekdayIndex(dowOf(t));
  if (day === 0) { wk -= 1; day = 3; } else day = Math.min(3, Math.max(1, day));
  for (let guard = 0; guard < 10 && !isSitting(world, wk); guard++) { wk -= 1; day = 3; }
  return isSitting(world, wk) ? { week: wk, day } : null;
}
/** The business of supply that falls in `week`, if any: {key, kind, fy, title, titleFr, day, ends}. */
export function supplyDue(world, week) {
  const ends = world.calendar?.supplyPeriodEnds || ['12-10', '03-26', '06-30'];
  const y0 = +weekStart(week).slice(0, 4);
  for (const y of [y0, y0 + 1]) for (const md of ends) {
    const end = `${y}-${md}`;
    const at = supplyDay(world, end);
    if (!at || at.week !== week) continue;
    const fy = fiscalYear(end);
    const kind = md.startsWith('12') ? 'B' : md.startsWith('03') ? 'interim' : 'mains';
    const title = kind === 'B' ? `Supplementary Estimates (B), ${fy}` : kind === 'interim' ? `the final Supplementary Estimates for ${fy} and interim supply for ${nextFy(fy)}` : `the Main Estimates, ${fy}`;
    const titleFr = kind === 'B' ? `le budget supplémentaire des dépenses (B), ${fy}` : kind === 'interim' ? `les crédits provisoires pour ${nextFy(fy)}` : `le budget principal des dépenses, ${fy}`;
    return { key: `${kind}-${fy}`, kind, fy, title, titleFr, day: at.day, ends: end };
  }
  return null;
}
/** The Main Estimates for the coming fiscal year are tabled in the last weeks of February. */
function mainsDue(state, week) {
  const d = weekStart(week), md = d.slice(5);
  if (md < '02-15' || md > '03-20') return null;
  const fy = nextFy(fiscalYear(d));
  return legState(state).mains[fy] ? null : fy;
}

// ------------------------------------------------------------------------------------------------ bills
/** The opposition's lines on a bill in principle, as the division carries them: {party: 'yea'} for each that supports it. */
function supportLines(state, b) {
  const gov = state.government?.party || 'PC';
  if (!b.support) return null;
  const parties = partyIds(state, { includeOther: false }).filter((k) => k !== gov);
  const out = {};
  if (b.support === 'all') for (const k of parties) out[k] = 'yea';
  else for (const [k, l] of Object.entries(b.support)) if (k !== gov && parties.includes(k)) out[k] = l;
  return Object.keys(out).length ? out : null;
}
function billVote(state, b, week, day) {
  const st = b.at;
  return {
    id: `V-${week}-${b.id}-${st}`, week, deadline: week, day, motion: `${st === 'second' ? 'Second' : 'Third'} reading of Bill ${b.id}, ${b.title}`, short: `Bill ${b.id}, ${b.title}`,
    sponsor: 'government', line: 'yea', confidence: false, playerVote: null, kind: 'bill', bill: b.id, billTitle: b.title, stage: st, parl: b.parl,
    issue: b.issue || undefined, file: b.file, lines: supportLines(state, b) || undefined, titleFr: `la ${st === 'second' ? 'deuxième' : 'troisième'} lecture du projet de loi ${b.id}`,
  };
}
/** The House leader's count: the seats behind each party's line if every member came (yea minus nay). */
export function houseCount(state, vote) {
  let m = 0;
  for (const k of partyIds(state, { includeOther: false })) {
    const n = state.parties[k]?.seats || 0, l = partyLine(state, vote, { party: k });
    m += l === 'yea' ? n : l === 'nay' ? -n : 0;
  }
  return m;
}
const pollLead = (state) => {
  const avg = state.polls?.latest?.avg || {}, gov = state.government?.party || 'PC';
  return (avg[gov] || 0) - Math.max(0, ...Object.entries(avg).filter(([k]) => k !== gov).map(([, x]) => x || 0));
};
/**
 * The bill the Government House Leader calls for a division this week: third readings before second, oldest first,
 * among those it can carry. A minority ahead in the polls may call one it would lose (an election would suit it); a
 * bill it cannot carry otherwise waits, and is marked as held.
 */
function callBill(state, L, week, rng) {
  const due = live(L).filter((b) => b.status === 'active' && b.onPaper == null && DIVIDES.has(b.at) && b.due != null && b.due <= week)
    .sort((a, b) => (a.at === 'third' ? 0 : 1) - (b.at === 'third' ? 0 : 1) || a.no - b.no);
  if (!due.length) return null;
  const short = [];
  for (const b of due) {
    if (houseCount(state, billVote(state, b, week, 1)) >= HOUSE.callMargin) { for (const x of short) x.held = (x.held || 0) + 1; return b; }
    short.push(b);
  }
  const age = week - (state.lastElectionWeek ?? 0);
  if (state.government?.minority && pollLead(state) >= 6 && age >= 20 && rng.chance(0.25)) { due[0].dared = week; return due[0]; }
  for (const x of short) x.held = (x.held || 0) + 1;
  return null;
}
/**
 * What a party could ask for in a supply-and-confidence agreement: the government bills it supports in principle on
 * the files that lead the polls, not yet law nor already before the House. [{key, issue, title, file, support}]
 */
export function accordTerms(state, world, party) {
  const L = legState(state);
  const date = weekStart(state.week);
  const taken = new Set(L.bills.filter((b) => b.status === 'law' || (b.parl === L.parl && (b.status === 'active' || b.status === 'notice'))).map((b) => b.key));
  for (const x of L.pledged || []) taken.add(x.key);
  const rank = Object.fromEntries(issueStandings(state, world).flatMap((i, n) => (i.ids || [i.id]).map((id) => [id, n])));
  const out = [];
  for (const i of world.issues || []) {
    const def = ISSUE_BILLS[i.id];
    if (!def || !issueLive(state, i, date)) continue;
    const key = `issue-${i.id}`;
    if (taken.has(key)) continue;
    const backs = def.support === 'all' || def.support?.[party] === 'yea';
    if (!backs) continue;
    out.push({ key, issue: i.id, title: def.title, file: def.file || i.file, support: def.support, own: def.support !== 'all', rank: rank[i.id] ?? 99 });
  }
  return out.sort((a, b) => (b.own - a.own) || a.rank - b.rank);
}
/** An agreement's price: the bill goes on notice at the next sitting, with the partner party behind it. */
export function pledgeBill(state, world, term, party) {
  const L = legState(state);
  const live = L.bills.find((b) => b.key === term.key && b.parl === L.parl && (b.status === 'active' || b.status === 'notice'));
  if (live) { live.support = live.support === 'all' ? 'all' : { ...(live.support || {}), [party]: 'yea' }; live.accord = party; return live; }
  (L.pledged ||= []).push({ key: term.key, issue: term.issue || null, title: term.title, file: term.file, support: term.support === 'all' ? 'all' : { ...(term.support || {}), [party]: 'yea' }, party });
  return null;
}
/** A new government bill on notice for first reading: the year's borrowing authority first, then the live files the polls rank highest, then the year's housekeeping. */
function newBill(state, world, L, week, rng) {
  const date = weekStart(week), y = +date.slice(0, 4), fy = fiscalYear(date);
  const had = new Set(L.bills.filter((b) => b.parl === L.parl).map((b) => b.key));
  const law = new Set(L.bills.filter((b) => b.status === 'law').map((b) => b.key));
  const fresh = (k) => !had.has(k) && !law.has(k);
  const cands = [];
  // a bill promised to a partner in a supply-and-confidence agreement comes first
  const owed = (L.pledged || []).find((x) => fresh(x.key));
  if (owed) {
    L.pledged = L.pledged.filter((x) => x !== owed);
    const b = { no: L.next, id: `C-${L.next}`, parl: L.parl, key: owed.key, title: owed.title, file: owed.file, issue: owed.issue, support: owed.support, money: false, status: 'notice', at: 'first', due: week, onPaper: null, held: 0, history: [], noticed: week, accord: owed.party };
    L.next++;
    L.bills.push(b);
    return b;
  }
  const bk = `borrowing-${fy}`;
  if (fresh(bk)) cands.push({ key: bk, title: `the Borrowing Authority bill, ${fy}`, file: 'Finance', money: true, w: 1000 });
  const rank = Object.fromEntries(issueStandings(state, world).flatMap((i) => (i.ids || [i.id]).map((id) => [id, i.important])));
  for (const i of world.issues || []) {
    if (!issueLive(state, i, date)) continue;
    const def = ISSUE_BILLS[i.id] || (i.bill && !NOT_BILLS.has(i.id) && !/estimates|resolution/i.test(i.bill) ? { title: i.bill, file: i.file } : null);
    if (!def || NOT_BILLS.has(i.id)) continue;
    const key = `issue-${i.id}`;
    if (fresh(key)) cands.push({ key, title: def.title, file: def.file || i.file, issue: i.id, support: def.support || null, money: !!def.money, w: 10 + (rank[i.id] || 4) });
  }
  for (const s of STANDING) {
    const key = s.per === 'once' ? s.key : `${s.key}-${y}`;
    if (fresh(key)) cands.push({ key, title: s.title(y), file: s.file, support: s.support || null, money: !!s.money, w: 5 });
  }
  if (!cands.length) return null;
  const c = rng.weighted(cands);
  const b = { no: L.next, id: `C-${L.next}`, parl: L.parl, key: c.key, title: c.title, file: c.file, issue: c.issue || null, support: c.support || null, money: !!c.money, status: 'notice', at: 'first', due: week, onPaper: null, held: 0, history: [], noticed: week };
  L.next++;
  L.bills.push(b);
  return b;
}
/** A stage reached, once: false if the bill has already been through it (never twice). */
function reach(b, stage, week, extra = {}) {
  if (b.history.some((h) => h.stage === stage)) return false;
  b.history.push({ stage, week, ...extra });
  return true;
}

// ------------------------------------------------------------------------------------------------ allotted days
/** The opposition's allotted day: who moves, on what, in what words. */
function oppositionDay(state, world, L, week, rng, day) {
  const gov = state.government?.party || 'PC';
  const seats = (k) => state.parties[k]?.seats || 0;
  const parties = partyIds(state, { includeOther: false }).filter((k) => k !== gov && seats(k) >= HOUSE.recognisedParty).sort((a, b) => seats(b) - seats(a));
  if (!parties.length) return null;
  // the Official Opposition has most of the days; the other recognised parties share the rest by size
  let party = parties[0];
  if (parties.length > 1 && rng.chance(0.35)) party = rng.weighted(parties.slice(1), (k) => seats(k)) || parties[1];
  // the subject: of the issues leading the polls, the one this party can best use (its own ground, the government's
  // weak ground), not the one it moved on last time nor the House's subject of the last few weeks
  const fam = (id) => FAMILY[id] || id;
  const recent = L.oppDays.filter((d) => d.week >= week - 3 && d.week < week).map((d) => fam(d.issue));
  const mine = L.oppDays.filter((d) => d.party === party).slice(-3).map((d) => fam(d.issue));
  const top = issueStandings(state, world).slice(0, 5);
  const scored = top.map((i) => ({ i, s: i.important + (i.owner === party ? 6 : 0) + (i.owner !== gov ? 3 : 0) - (mine.includes(fam(i.id)) ? 40 : 0) - (recent.includes(fam(i.id)) ? 25 : 0) + rng.int(0, 4) }));
  let pick = scored.sort((a, b) => b.s - a.s)[0]?.i;
  // the player leads an opposition party and has picked the subject (leader.pickOppositionDay): the party takes the
  // day when it is the Official Opposition, or on its turn among the smaller parties, and moves on that subject
  const me = state.player, lo = state.leaderOffice;
  if (lo?.oppDay && lo.since != null && state.parties[me?.party]?.leaderId === me.id && parties.includes(me.party) && (party === me.party || me.party === parties[0])) {
    const want = issueStandings(state, world).find((i) => i.id === lo.oppDay.issue);
    if (want) { party = me.party; pick = want; lo.lastOppDay = { issue: want.id, week }; lo.oppDay = null; }
  }
  if (!pick) return null;
  const adj = ADJ[party] || String(state.parties[party]?.name || party).replace(/\s+Party( of Canada)?$/i, '');
  const vote = {
    id: `V-${week}-opp`, week, deadline: week, day, motion: `Opposition day: the ${adj} motion on ${pick.say}`, short: `the ${adj} motion on ${pick.say}`, text: rng.pick(MOTIONS)(pick.say),
    sponsor: 'opposition', line: 'nay', confidence: false, playerVote: null, kind: 'opposition', party, issue: ISSUE_OF[pick.id] || pick.id, subject: pick.id,
    titleFr: `une motion de l'opposition ${ADJ_FR[party] || ''}`.trim(),
  };
  return { vote, party, issue: pick.id, rank: top.findIndex((x) => x.id === pick.id) + 1 };
}

// ------------------------------------------------------------------------------------------------ the paper
/**
 * Draw the Order Paper for a sitting week, once (house.scheduleVotes calls it for this week and, a turn ahead, for
 * next week): the Speech from the Throne when a Parliament opens; bills reported from committee, through report stage
 * and passed by the Senate; the government's division (a bill called for second or third reading); an allotted day
 * (always when the government has no division to offer, otherwise about one week in two, and on the last allotted day
 * of a supply period); the estimates; and new bills on notice. Divisions go on state.house.pendingVotes.
 */
export function drawPaper(state, world, week) {
  const L = legState(state);
  if (L.paper[week]) return L.paper[week];
  if (!isSitting(world, week) || state.flags?.campaign) return null;
  syncParliament(state, world);
  const P = { week, parl: L.parl, items: [] };
  L.paper[week] = P;
  const rng = rngFrom(state.seed, week, 'order-paper', L.parl);
  const throne = week === L.opened;
  // an old save's division already on the paper for this week stands for the week's business
  const legacy = state.house.pendingVotes.some((v) => v.week === week && /-routine$/.test(v.id));
  // the week of the December 1979 budget: the House debates it and votes on it (house.scheduleVotes)
  const budgetWeek = L.parl === 31 && week === 28;
  const divide = !throne && !legacy && !budgetWeek;
  if (throne) P.items.push({ kind: 'throne', day: 1 });
  const sup = throne ? null : supplyDue(world, week);
  // in a minority the estimates are a vote of confidence (confidence.js has put it on the paper): the vote stands for them
  const supConf = sup ? state.house.pendingVotes.find((v) => v.week === week && v.confidence && v.supply === sup.key) : null;
  if (sup) P.items.push({ ...sup, kind: 'supply', period: sup.kind, ...(supConf ? { confidence: supConf.id } : {}) });
  // an opposition motion of confidence takes that week's allotted day
  const oppConf = state.house.pendingVotes.some((v) => v.week === week && v.confidence && v.sponsor === 'opposition');
  const mains = throne ? null : mainsDue(state, week);
  if (mains) { L.mains[mains] = week; P.items.push({ kind: 'mains', fy: mains, day: 1 }); }
  // what the committees, the report stage and the Senate finish this week
  for (const b of live(L)) {
    if (b.status !== 'active' || b.onPaper != null || b.due == null || b.due > week || DIVIDES.has(b.at)) continue;
    P.items.push({ kind: 'step', bill: b.id, stage: b.at, day: b.at === 'senate' ? rng.int(1, 3) : b.at === 'report' ? rng.int(0, 2) : rng.int(0, 4) });
    b.onPaper = week;
  }
  const votes = [];
  const gDay = rng.int(1, 2);
  if (divide) {
    const b = callBill(state, L, week, rng);
    if (b) { const v = billVote(state, b, week, gDay); votes.push(v); P.items.push({ kind: 'vote', vote: v.id, bill: b.id, stage: b.at, day: gDay }); b.onPaper = week; }
  }
  if (divide && !oppConf && (!votes.length || sup || rng.chance(HOUSE.oppositionDayChance))) {
    const days = [1, 2, 3].filter((d) => d !== gDay || !votes.length);
    const oDay = sup ? sup.day : rng.pick(days);
    const od = oppositionDay(state, world, L, week, rng, oDay);
    if (od) {
      votes.push(od.vote);
      P.items.push({ kind: 'vote', vote: od.vote.id, opp: true, party: od.party, issue: od.issue, day: oDay, last: !!sup });
      L.oppDays.push({ week, party: od.party, issue: od.issue, rank: od.rank, vote: od.vote.id });
      if (L.oppDays.length > 24) L.oppDays.splice(0, L.oppDays.length - 24);
    }
  }
  // new bills: a Parliament's first come in its first week; after that the government keeps three to five moving
  const [lo, hi] = HOUSE.billsInPlay;
  const want = lo + rngFrom(state.seed, L.parl, 'bills-in-play').int(0, hi - lo);
  const moving = live(L).filter((b) => (b.held || 0) < 3).length;
  let n = throne ? 2 : moving < want || (L.pledged || []).length ? 1 : 0;
  for (; n > 0; n--) {
    const b = newBill(state, world, L, week, rng);
    if (!b) break;
    b.onPaper = week;
    P.items.push({ kind: 'first', bill: b.id, day: throne ? 3 : rng.int(0, 1) });
  }
  for (const v of votes) state.house.pendingVotes.push(v);
  // keep the paper of the weeks still to come and a few past ones; and the bills of this Parliament and the last
  for (const w of Object.keys(L.paper)) if (+w < state.week - 6) delete L.paper[w];
  if (L.bills.length > 80) {
    const old = L.bills.filter((b) => b.parl < L.parl - 1 || (b.parl < L.parl && !['active', 'notice'].includes(b.status)));
    for (const b of old.slice(0, L.bills.length - 80)) L.bills.splice(L.bills.indexOf(b), 1);
  }
  return P;
}

/**
 * The week is over (resolveWeek step 10, after its divisions): what the paper said would happen, happens. A bill
 * read a first time goes to second reading; a division carried moves it on (to committee after second reading, to
 * the Senate after third), a division lost ends it; committees report, report stage is concluded and the Senate passes
 * what is due, with Royal Assent the same day. A division the House did not reach leaves the bill where it was.
 * Returns the events for the wrap: [{kind, bill, title, stage, carried}].
 */
export function resolvePaper(state, world, week) {
  const L = state.house?.leg;
  const P = L?.paper?.[week];
  if (!P || P.resolved) return [];
  P.resolved = true;
  const out = [];
  const rng = rngFrom(state.seed, week, 'order-paper-resolve', P.parl);
  const dissolved = !!state.flags?.campaign || P.parl !== parlOf(state);
  for (const it of P.items) {
    const b = it.bill ? L.bills.find((x) => x.id === it.bill && x.parl === P.parl) : null;
    if (b) b.onPaper = null;
    if (it.kind === 'first' && b) {
      if (b.status !== 'notice') continue;
      if (dissolved) { b.status = 'died'; b.died = week; continue; }
      b.status = 'active';
      reach(b, 'first', week);
      b.at = 'second';
      b.due = sittingAfter(world, week, rng.int(...HOUSE.billSecondAfter));
      out.push({ kind: 'first', bill: b.id, title: b.title });
    } else if (it.kind === 'step' && b) {
      if (b.status !== 'active' || b.at !== it.stage || dissolved) continue;
      // the Senate amended it (back to the Commons) or adjourned its debate (senate.js): it waits for its new day
      if (it.stage === 'senate' && (b.senateHold ?? 0) > week) { b.due = b.senateHold; continue; }
      if (!reach(b, it.stage, week)) continue;
      if (it.stage === 'senate') { reach(b, 'assent', week); b.status = 'law'; b.at = null; b.due = null; out.push({ kind: 'assent', bill: b.id, title: b.title }); }
      else { b.at = NEXT[it.stage]; b.due = sittingAfter(world, week, 1); out.push({ kind: it.stage, bill: b.id, title: b.title }); }
    } else if (it.kind === 'vote' && b) {
      if (b.status !== 'active' || b.at !== it.stage) continue;
      const d = (state.house.divisions || []).find((x) => x.id === it.vote);
      if (!d) { b.due = sittingAfter(world, week, 1); continue; }
      if (d.carried) {
        reach(b, it.stage, week, { vote: d.id, yeas: d.yeas, nays: d.nays });
        b.at = NEXT[it.stage];
        b.due = sittingAfter(world, week, it.stage === 'second' ? rng.int(...HOUSE.billCommittee) : rng.int(...HOUSE.billSenate));
        b.held = 0;
      } else {
        b.history.push({ stage: it.stage, week, vote: d.id, yeas: d.yeas, nays: d.nays, lost: true });
        b.status = 'defeated'; b.at = null; b.due = null;
      }
      out.push({ kind: it.stage, bill: b.id, title: b.title, carried: !!d.carried, yeas: d.yeas, nays: d.nays });
    } else if (it.kind === 'vote' && it.opp) {
      const d = (state.house.divisions || []).find((x) => x.id === it.vote);
      const od = L.oppDays.find((x) => x.vote === it.vote);
      if (od && d) od.carried = !!d.carried;
    } else if (it.kind === 'supply' && !dissolved) {
      if (it.confidence && !(state.house.divisions || []).some((d) => d.id === it.confidence && d.survived)) continue;
      (L.supplied ||= {})[it.key] = week;
      out.push({ kind: 'supply', title: it.title });
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ views
const minister = (state, world, b) => { try { return ministerFor(state, world, MINISTER_WORD[b.file] || b.file); } catch { return null; } };
/** The words of one item on the paper, as the House screen and the forum print them. */
export function paperText(state, world, it, P) {
  const L = legState(state);
  const b = it.bill ? L.bills.find((x) => x.id === it.bill && x.parl === (P?.parl ?? L.parl)) : null;
  if (it.kind === 'throne') return `The Speech from the Throne opens the ${ordinal(P?.parl ?? L.parl)} Parliament; the debate on the Address in Reply begins`;
  if (it.kind === 'supply') return `The last allotted day of the supply period: concurrence in ${it.title}, and the appropriation bill at all stages`;
  if (it.kind === 'mains') return `The President of the Treasury Board tables the Main Estimates, ${it.fy}, and they go to the standing committees`;
  if (!b) return '';
  if (it.kind === 'first') { const m = minister(state, world, b); return `First reading of Bill ${b.id}, ${b.title}${m ? `, introduced by ${m.name}` : ''}`; }
  if (it.kind === 'step') {
    if (it.stage === 'committee') return `Bill ${b.id}, ${b.title}, reported from ${committeeOf(b)}`;
    if (it.stage === 'report') return `Report stage of Bill ${b.id}, ${b.title}: the motions in amendment are disposed of`;
    if (it.stage === 'senate') return `The Senate passes Bill ${b.id}, ${b.title}; Royal Assent`;
  }
  return '';
}
const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; };
/** A bill for the House screen: where it stands, what has happened to it, what comes next and when. */
export function billView(state, world, b) {
  const m = minister(state, world, b);
  const P = b.onPaper != null ? state.house.leg?.paper?.[b.onPaper] : null;
  const next = b.at ? { stage: b.at, words: STAGE_WORDS[b.at], week: b.onPaper ?? b.due ?? null, onPaper: b.onPaper != null, dateLabel: P ? (() => { const it = P.items.find((x) => x.bill === b.id); return it ? dayLabel(P.week, it.day ?? 2) : null; })() : null } : null;
  return {
    id: b.id, no: b.no, parl: b.parl, title: b.title, file: b.file, issue: b.issue, status: b.status, at: b.at, atWords: b.at ? STAGE_WORDS[b.at] : null,
    minister: m ? { id: m.npcId, name: m.name, title: m.title } : null, committee: committeeOf(b), held: (b.held || 0) >= 2 && b.status === 'active' && DIVIDES.has(b.at), dared: b.dared || null,
    support: b.support === 'all' ? 'all' : b.support ? Object.keys(b.support) : [],
    stages: STAGES.map((st) => { const h = b.history.find((x) => x.stage === st); return { stage: st, words: STAGE_WORDS[st], done: !!h && !h.lost, lost: !!h?.lost, week: h?.week ?? null, yeas: h?.yeas ?? null, nays: h?.nays ?? null, vote: h?.vote || null, current: st === b.at }; }),
    next, noticed: b.noticed, died: b.died ?? null,
  };
}
/** The bills of this Parliament: those before the House or the Senate, then the ones finished lately. */
export function billsView(state, world) {
  const L = state.house?.leg;
  if (!L) return { parliament: parlOf(state), active: [], recent: [] };
  const mine = L.bills.filter((b) => b.parl === L.parl);
  const active = mine.filter((b) => b.status === 'active' || b.status === 'notice').map((b) => billView(state, world, b));
  const ended = (b) => Math.max(b.noticed || 0, ...b.history.map((h) => h.week), b.died || 0);
  const recent = L.bills.filter((b) => ['law', 'defeated', 'died'].includes(b.status) && ended(b) >= state.week - 26).sort((a, b) => ended(b) - ended(a)).slice(0, 6).map((b) => billView(state, world, b));
  return { parliament: L.parl, active, recent, oppDays: L.oppDays.slice(-6) };
}
/** The paper for a week in words, day by day (the House screen's Order Paper): [{kind, day, text, bill}]. */
export function paperView(state, world, week) {
  const P = state.house?.leg?.paper?.[week];
  if (!P) return [];
  return P.items.filter((it) => it.kind !== 'vote' && !it.confidence).map((it) => ({ kind: it.kind === 'step' ? it.stage : it.kind, day: it.day ?? 2, text: paperText(state, world, it, P), bill: it.bill || null })).filter((x) => x.text);
}
