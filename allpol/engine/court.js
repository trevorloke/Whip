// The Supreme Court of Canada, Wellington Street (owner feedback 7 Dec). The docket is made of the game's own live
// files: a province, a litigant or the government itself brings a question that an issue now before the country has
// raised; the Court hears it and, some weeks later, rules. Nothing on the docket is history's: no case appears unless
// its issue is live in this game, and every ruling is decided here, by the judges who sit in this game (their known
// reading of the division of powers, the case itself, and what interveners made of it). A ruling settles what Ottawa
// may do on the file, moves the government's standing and trust on the issue, and can send the government back to
// the House. Seats fall vacant by law at seventy-five and by retirement; a Prime Minister or Minister of Justice who
// plays chooses among named candidates, and everyone else can press, comment, intervene or cover it.
import { inst, F, fileKey, roleOf, facts, blocked, spend, roll, applyFx, moveIssue, tell, news, movedLine, fixedRng, rngFor, fresh, round, clamp, num, money, dayOf, yearOf, surname, nameOf, ministerBy, pmBy, criticOf, addDriver, PARTY_PLURAL, lowerKeep } from './instcore.js';
import { issueLive, liveIssues, issueRec } from './issues.js';
import { eraPerson } from './names.js';
import { isSitting } from './time.js';

// The bench the game opens with: the Court as it sat in June 1979. `lean` is each judge's public record on the
// division of powers (above zero reads the constitution for Ottawa, below for the provinces); `born` sets the
// seventy-fifth birthday on which the Supreme Court Act retires a judge.
const BENCH_1979 = F([
  { id: 'j_laskin', name: 'Bora Laskin', cj: true, born: '1912-10-05', seat: 'ON', lean: 0.8, since: 1970 },
  { id: 'j_martland', name: 'Ronald Martland', born: '1907-02-10', seat: 'West', lean: -0.5, since: 1958 },
  { id: 'j_ritchie', name: 'Roland Ritchie', born: '1910-06-19', seat: 'Atlantic', lean: -0.3, since: 1959 },
  { id: 'j_pigeon', name: 'Louis-Philippe Pigeon', born: '1905-02-08', seat: 'QC', lean: -0.7, since: 1967 },
  { id: 'j_dickson', name: 'Brian Dickson', born: '1916-05-25', seat: 'West', lean: 0.2, since: 1973 },
  { id: 'j_beetz', name: 'Jean Beetz', born: '1927-03-27', seat: 'QC', lean: -0.8, since: 1974 },
  { id: 'j_estey', name: 'Willard Estey', born: '1919-10-10', seat: 'ON', lean: 0.3, since: 1977 },
  { id: 'j_pratte', name: 'Yves Pratte', born: '1925-03-07', seat: 'QC', lean: -0.2, since: 1977 },
  { id: 'j_mcintyre', name: 'William McIntyre', born: '1918-03-15', seat: 'West', lean: 0, since: 1979 },
]);
export const SEAT_NAME = F({ QC: 'Quebec', ON: 'Ontario', West: 'the West', Atlantic: 'the Atlantic provinces' });
// Candidates for a vacancy are fictional: judges of the courts below and one or two from the law schools and the bar.
const NAMES = F({
  QC: [['Marc-André Thibodeau', 'm'], ['Hélène Courtemanche', 'f'], ['Jean-Guy Rochette', 'm'], ['Pierre Lachapelle', 'm'], ['Madeleine Ouimet', 'f'], ['Roger Beaulac', 'm'], ['Claire Desrosiers', 'f'], ['Yvon Tessereau', 'm'], ['Gilles Archambeault', 'm'], ['Louise Vaillancourt', 'f']],
  ON: [['Margaret Ashdown', 'f'], ['Gordon Pettifer', 'm'], ['Douglas Kerwin', 'm'], ['Eleanor Whitcombe', 'f'], ['Arthur Penhale', 'm'], ['Ruth Abernathy', 'f'], ['Walter Sedgewick', 'm'], ['Samuel Rothenberg', 'm'], ['Kenneth Ogilvy', 'm'], ['Patricia Halloway', 'f']],
  West: [['Ian Mackelvie', 'm'], ['Dorothy Rasmussen', 'f'], ['Peter Hrynchuk', 'm'], ['Allan Forsgren', 'm'], ['Elizabeth Torrance', 'f'], ['Harvey Lindqvist', 'm'], ['Joan Ketchum', 'f'], ['Stan Dubrowski', 'm'], ['Russell Okafor-Mills', 'm'], ['Marjorie Tanaka', 'f']],
  Atlantic: [['Angus MacGillivray', 'm'], ['Mary Ellen Chisholm', 'f'], ['Leonard Comeau', 'm'], ['Frank Penney', 'm'], ['Constance Burchell', 'f'], ['Hugh Pettipas', 'm'], ['Sheila Gallant', 'f'], ['Wilfred Noseworthy', 'm']],
});
const COURTS = F({
  QC: ['the Quebec Court of Appeal', 'the Superior Court of Quebec', 'the Quebec Court of Appeal', 'the Faculty of Law at Laval', 'the Montreal bar'],
  ON: ['the Ontario Court of Appeal', 'the High Court of Justice of Ontario', 'the Ontario Court of Appeal', 'Osgoode Hall Law School', 'the Toronto bar'],
  West: ['the Court of Appeal of Alberta', 'the British Columbia Court of Appeal', 'the Manitoba Court of Queen\'s Bench', 'the Saskatchewan Court of Appeal', 'the Faculty of Law at the University of British Columbia'],
  Atlantic: ['the Appeal Division of the Supreme Court of Nova Scotia', 'the New Brunswick Court of Appeal', 'the Supreme Court of Newfoundland', 'Dalhousie Law School'],
});
const SCHOOL = F({
  centralist: { lean: [0.4, 0.9], word: 'a centralist', note: 'reads the federal trade and peace-order powers broadly; Ottawa\'s lawyers would be content' },
  provincial: { lean: [-0.9, -0.4], word: 'a provincial-rights judge', note: 'reads property and civil rights as the provinces\' own; the premiers would be content' },
  libertarian: { lean: [-0.1, 0.4], word: 'a civil libertarian', note: 'known for judgments on the rights of the accused and of the press; unpredictable on federal-provincial questions' },
  restraint: { lean: [-0.3, 0.2], word: 'a black-letter lawyer', note: 'decides the case in front of the court and no more; neither side can count on the vote' },
});
// The questions the live files raise. `q` is what the Court is asked; `fed` what follows if Ottawa's reading wins and
// `prov` if it loses; `by` who brings it.
const CASES = F({
  oil_pricing: { kind: 'reference', by: 'the Government of Alberta', short: 'the wellhead tax', title: 'Reference re the taxation of provincially owned oil and gas', q: 'whether Parliament may tax oil and natural gas that a province itself owns, at the wellhead', fed: 'Ottawa may tax oil and gas at the wellhead, whoever owns it, and may set the price it leaves the province at', prov: 'Ottawa may not tax oil and gas a province owns: any new price or revenue arrangement must be negotiated with the producing provinces' },
  petro_can: { kind: 'appeal', by: 'a group of Petro-Canada employees', short: 'the sale of Petro-Canada', title: 'Appeal on the disposal of a Crown corporation without an Act of Parliament', q: 'whether cabinet may sell or wind up a Crown corporation that Parliament created by statute, without a new statute', fed: 'cabinet may dispose of a Crown corporation\'s shares by order in council', prov: 'a Crown corporation made by Parliament can be sold or wound up only by Parliament: the government needs a bill, and the votes for it' },
  referendum: { kind: 'reference', by: 'the Government of Quebec', short: 'federal spending in the referendum', title: 'Reference re federal advertising in a provincial referendum', q: 'whether a province\'s referendum law binds what the federal government may spend on advertising during the campaign', fed: 'Ottawa may spend what it likes to put its case in a provincial referendum', prov: 'federal spending in a provincial referendum is bound by the province\'s limits' },
  constitution: { kind: 'reference', by: 'three provinces', short: 'patriation without the provinces', title: 'Reference re a resolution to amend the constitution', q: 'whether the two Houses may ask Westminster to amend the constitution in ways that touch provincial powers, without the provinces\' consent', fed: 'Parliament may send a constitutional resolution to Westminster on its own authority', prov: 'a constitutional resolution that touches provincial powers needs the agreement of the provinces before it goes to Westminster' },
  fisheries: { kind: 'reference', by: 'the Government of Newfoundland', short: 'the fish plants', title: 'Reference re the licensing of fish processing', q: 'whether a province may license and limit the plants that process fish caught under federal quota', fed: 'the fishery is Ottawa\'s from the net to the plant door: federal quotas decide which plants get fish', prov: 'the plants are the provinces\' to license: a federal quota cannot be tied to a named plant without the province' },
  inflation_rates: { kind: 'reference', by: 'the Government of Ontario', short: 'a cap on mortgage rates', title: 'Reference re the federal interest power and provincial lenders', q: 'whether Parliament\'s power over interest lets it cap the mortgage rates of provincially chartered trust companies and credit unions', fed: 'Parliament may cap what any lender in Canada charges on a mortgage', prov: 'Parliament may not reach the lending terms of provincially chartered institutions: a cap on mortgage rates would need the provinces' },
  mortgage_deductibility: { kind: 'reference', by: 'the Government of Quebec', short: 'the property tax credit', title: 'Reference re a federal credit for municipal property tax', q: 'whether a federal income-tax credit measured by municipal property tax intrudes on provincial taxation', fed: 'Ottawa may give a tax credit measured by property tax', prov: 'a federal credit measured by municipal property tax needs the provinces\' agreement to administer' },
  unemployment: { kind: 'reference', by: 'the Government of Quebec', short: 'job grants with strings', title: 'Reference re conditions on federal job-creation grants', q: 'whether Ottawa may attach conditions to job-creation grants paid in fields the constitution gives to the provinces', fed: 'Ottawa may spend in provincial fields and set the conditions', prov: 'Ottawa may spend in provincial fields but may not set conditions there without the province' },
  boat_people: { kind: 'appeal', by: 'a refugee claimant, backed by three churches,', short: 'hearings for refugee claimants', title: 'Appeal on the right of a refugee claimant to be heard', q: 'whether a person who claims refugee status at the border is entitled to an oral hearing before being sent back', fed: 'the minister may decide refugee claims on paper', prov: 'every refugee claimant is entitled to an oral hearing: the department must find the adjudicators and the money' },
  freedom_of_information: { kind: 'appeal', by: 'a newspaper', short: 'cabinet secrecy', title: 'Appeal on a minister\'s certificate to withhold documents from a court', q: 'whether a minister\'s certificate is the last word on keeping government papers from a court', fed: 'a minister\'s certificate keeps cabinet papers from the courts', prov: 'a judge, not the minister, decides whether government papers are produced: the certificate is no longer the last word' },
  west_alienation: { kind: 'reference', by: 'the Government of Saskatchewan', short: 'the grain freight rate', title: 'Reference re the statutory freight rate on grain', q: 'whether the railways may be relieved of the statutory rate on grain by regulation', fed: 'cabinet may vary the grain rate by regulation', prov: 'the statutory grain rate can be changed only by Parliament' },
  gas_tax: { kind: 'appeal', by: 'an Alberta trucking firm', short: 'collecting the excise before it is law', title: 'Appeal on the collection of a budget tax before enactment', q: 'whether an excise announced in a budget may be collected at the pump before the bill has passed', fed: 'a budget tax may be collected from budget night', prov: 'a tax may be collected only once Parliament has passed it: money taken before then must be accounted for' },
  acid_rain: { kind: 'reference', by: 'the Government of Ontario', short: 'smelter emissions', title: 'Reference re federal limits on emissions that cross provincial lines', q: 'whether Parliament may set limits on smelter and power-plant emissions that fall as acid rain in another province', fed: 'Ottawa may set national limits on emissions that cross provincial lines', prov: 'emission limits are the provinces\' to set: Ottawa needs agreements, plant by plant' },
  auto_industry: { kind: 'appeal', by: 'an importers\' association', short: 'import quotas by order', title: 'Appeal on quotas imposed under the Export and Import Permits Act', q: 'whether cabinet may limit car imports by order, without a finding of injury', fed: 'cabinet may limit imports by order', prov: 'import quotas need a finding of injury by the tribunal first' },
  energy_security: { kind: 'reference', by: 'the Government of British Columbia', short: 'the export tax on gas and power', title: 'Reference re a federal tax on exports of natural gas and electricity', q: 'whether Parliament may tax exports of natural gas and electricity produced by provincial Crown corporations', fed: 'Ottawa may tax energy exports, a provincial Crown corporation\'s included', prov: 'Ottawa may not tax the exports of a provincial Crown corporation' },
  farm_debt: { kind: 'reference', by: 'the chartered banks', short: 'a moratorium on farm foreclosures', title: 'Reference re a federal stay of farm foreclosures', q: 'whether Parliament may stay foreclosures on farm land held under provincial mortgage law', fed: 'Parliament may stay farm foreclosures under its bankruptcy power', prov: 'a stay of foreclosures on farm land needs provincial legislation' },
  recession: { kind: 'appeal', by: 'the public service unions', short: 'wage rollbacks', title: 'Appeal on the rollback of bargained wages in the federal service', q: 'whether Parliament may roll back wage increases already signed in collective agreements', fed: 'Parliament may override a signed collective agreement by statute', prov: 'signed agreements stand: restraint may bind only the next round of bargaining' },
  wage_restraint: { kind: 'appeal', by: 'the public service unions', short: 'six and five', title: 'Appeal on statutory limits on public-sector wages', q: 'whether statutory wage limits may extend existing agreements and remove the right to strike while they last', fed: 'Parliament may extend agreements and suspend the right to strike during restraint', prov: 'restraint may limit wages but may not remove the right to bargain' },
  deficit: { kind: 'reference', by: 'the Government of Manitoba', short: 'cuts to transfers', title: 'Reference re the unilateral reduction of transfers to the provinces', q: 'whether Ottawa may reduce established transfers to the provinces in mid-agreement', fed: 'Ottawa may reduce its transfers on notice', prov: 'transfers under a signed agreement cannot be cut until it expires' },
  crow_rate: { kind: 'reference', by: 'the Government of Saskatchewan', short: 'the Crow rate', title: 'Reference re payments in place of the statutory grain rate', q: 'whether the Crow benefit may be paid to the railways rather than to producers without amending the statute', fed: 'the Crow benefit may be paid as cabinet directs', prov: 'the Crow rate is the producers\' by statute: changing who is paid needs an Act' },
  pensions: { kind: 'reference', by: 'the Government of Ontario', short: 'the pension plan', title: 'Reference re amendments to the Canada Pension Plan', q: 'whether Parliament may raise contribution rates without the consent of two-thirds of the provinces', fed: 'Parliament may set contribution rates itself', prov: 'changes to the pension plan need two-thirds of the provinces with two-thirds of the people' },
  cruise: { kind: 'appeal', by: 'a coalition of peace groups', short: 'weapons testing', title: 'Appeal on the review of a cabinet decision to allow weapons tests', q: 'whether a cabinet decision on defence and foreign affairs can be reviewed by the courts at all', fed: 'cabinet\'s decisions on defence are beyond the courts', prov: 'even cabinet\'s defence decisions can be reviewed by a court' },
  medicare: { kind: 'reference', by: 'the Government of Alberta', short: 'extra billing', title: 'Reference re penalties on provinces that permit extra billing', q: 'whether Ottawa may withhold health transfers from a province that allows doctors to bill patients above the schedule', fed: 'Ottawa may withhold health money from provinces that allow extra billing', prov: 'Ottawa may not attach new conditions to health transfers already agreed' },
});
const REGISTRAR = F({ key: 'scc_registrar', name: 'Office of the Registrar', role: 'Supreme Court of Canada' });
const COUNSEL = F([{ key: 'bar_fernie', name: 'J. Stuart Fernie, Q.C.', role: 'Counsel, Ottawa' }, { key: 'bar_lussier', name: 'Maître Odette Lussier', role: 'Avocate, Montreal' }, { key: 'bar_wozniak', name: 'T. R. Wozniak, Q.C.', role: 'Counsel, Edmonton' }, { key: 'bar_pike', name: 'Rosalind Pike', role: 'Professor of constitutional law' }]);
const LAWPROF = F({ key: 'law_gazette', name: 'The Court Reporter', role: 'Law reports' });

function C(state) {
  const I = inst(state);
  if (!I.court) {
    const r = fixedRng(state, 'scc-early');
    const pool = BENCH_1979.filter((j) => !j.cj);
    I.court = { bench: BENCH_1979.map((j) => ({ ...j })), vacancies: [], docket: [], law: {}, appointed: [], seq: 0, used: [], early: { id: pool[r.int(0, pool.length - 1)].id, week: r.int(6, 20) } };
  }
  return I.court;
}
const ageAt = (j, iso) => +iso.slice(0, 4) - +j.born.slice(0, 4) - (iso.slice(5) < j.born.slice(5) ? 1 : 0);
const leanWord = (l) => (l >= 0.4 ? 'for Ottawa' : l <= -0.4 ? 'for the provinces' : 'down the middle');
const J = (j) => `${j.cj ? 'Chief Justice' : j.gender === 'f' ? 'Madam Justice' : 'Mr. Justice'} ${surname(j.name)}`;

const SEAT_REGION = F({ QC: ['Quebec'], ON: ['Ontario'], West: ['Prairies', 'BC'], Atlantic: ['Atlantic'] });
/** Names on the open vacancies' lists now: nobody is on two lists at once. */
const listed = (c) => new Set((c.vacancies || []).flatMap((v) => v.shortlist.map((x) => x.name)));
function shortlist(state, world, c, seat, seq) {
  const r = fixedRng(state, 'scc-list', seq);
  const onBench = new Set(c.bench.map((j) => j.name));
  const busy = listed(c);
  // the names only an appointment consumes (c.used): someone passed over can be on the next list for the seat
  const pool = NAMES[seat].filter(([n]) => !c.used.includes(n) && !busy.has(n) && !onBench.has(n));
  let picks = r.shuffle([...pool]).slice(0, 4).map(([name, gender]) => ({ name, gender }));
  // a short pool is topped up with judges of the generation now on the courts below (born 52 to 64 years ago)
  for (let i = 0; picks.length < 4 && i < 12; i++) {
    const regs = SEAT_REGION[seat];
    const pp = eraPerson(state, world, `scc-gen-${seq}-${i}`, { region: regs[i % regs.length], lang: seat === 'QC' ? 'fr' : 'en', age: 52 + ((seq + i * 5) % 13), avoid: [...c.used, ...busy, ...onBench, ...picks.map((x) => x.name)] });
    if (!c.used.includes(pp.name) && !busy.has(pp.name) && !onBench.has(pp.name) && !picks.some((x) => x.name === pp.name)) picks.push({ name: pp.name, gender: pp.gender, born: pp.born });
  }
  if (!picks.some((x) => x.gender === 'f')) { const w = pool.find(([n, g]) => g === 'f' && !picks.some((x) => x.name === n)); if (w) picks[3] = { name: w[0], gender: 'f' }; }
  const schools = r.shuffle(['centralist', 'provincial', 'libertarian', 'restraint']);
  const yr = +state.date.slice(0, 4);
  return picks.map(({ name, gender, born }, i) => {
    const sc = schools[i % 4], S = SCHOOL[sc];
    const from = COURTS[seat][(seq + i * 2 + r.int(0, 1)) % COURTS[seat].length];
    const age = born ? yr - born : 52 + r.int(0, 12);
    return { id: `cand_${seq}_${i}`, name, gender, from, age, school: sc, lean: round(S.lean[0] + r.next() * (S.lean[1] - S.lean[0]), 2), note: `${name}, of ${from}: ${S.word}; ${S.note}.` };
  });
}
function vacate(state, world, c, j, cause) {
  c.bench = c.bench.filter((x) => x.id !== j.id);
  const seq = ++c.seq;
  const r = fixedRng(state, 'scc-vac', seq);
  const v = { id: `v${seq}`, seat: j.seat, from: j.name, cj: !!j.cj, cause, week: state.week, shortlist: shortlist(state, world, c, j.seat, seq), press: {}, decideBy: state.week + r.int(6, 10) };
  c.vacancies.push(v);
  if (j.cj) { const senior = [...c.bench].sort((a, b) => a.since - b.since)[0]; if (senior) senior.cj = true; }
  news(state, 'court', `${J({ ...j })} ${cause === 'age' ? 'has reached seventy-five and retired from the Supreme Court of Canada, as the Supreme Court Act requires' : `has given notice of retirement from the Supreme Court of Canada`}. The seat is ${SEAT_NAME[j.seat]}'s by ${j.seat === 'QC' ? 'law' : 'custom'}; the Prime Minister names the successor.${j.cj ? ` ${J(c.bench.find((x) => x.cj) || {})} becomes Chief Justice.` : ''}`, { urgent: true });
  return v;
}
function appoint(state, world, c, v, cand, { byPlayer = false } = {}) {
  if (!v || !cand) return null;   // nothing to appoint from: the seat waits for a list
  c.vacancies = c.vacancies.filter((x) => x.id !== v.id);
  if (!c.used.includes(cand.name)) c.used.push(cand.name);
  if (c.used.length > 120) c.used.splice(0, c.used.length - 120);
  const j = { id: `j_${cand.id}`, name: cand.name, gender: cand.gender, born: `${+state.date.slice(0, 4) - cand.age}-06-01`, seat: v.seat, lean: cand.lean, since: +state.date.slice(0, 4), school: cand.school, fictional: true };
  c.bench.push(j);
  c.appointed.push({ week: state.week, name: cand.name, seat: v.seat, school: cand.school, byPlayer, replaced: v.from });
  const fa = facts(state, world);
  news(state, 'court', `${cand.name}, of ${cand.from}, has been appointed to the Supreme Court of Canada in place of ${v.from}. ${cand.gender === 'f' && c.bench.filter((x) => x.gender === 'f').length === 1 ? 'She is the first woman to sit on the Court. ' : ''}The ${fa.govLong} government made the appointment; the bench now leans ${benchWord(c)}.`, { urgent: true });
  (state.canon ||= []).push({ id: `C${state.canon.length + 1}`, fact: `${cand.name} was appointed to the Supreme Court of Canada, replacing ${v.from}.`, week: state.week });
  return j;
}
const benchLean = (c) => round(c.bench.reduce((n, j) => n + j.lean, 0), 2);
const benchWord = (c) => { const l = benchLean(c); return l >= 0.8 ? 'toward Ottawa' : l <= -0.8 ? 'toward the provinces' : 'neither way'; };

// ------------------------------------------------------------------------------------------------ the docket in the long run
// (batch 9) A case comes from a live file or from a law this game's Parliament has passed. The 1979 files keep their
// own questions; any other file, and a file whose own case has been heard in the last ten years, is brought by a named
// litigant on the question the era asks (the division of powers, and from 1982 the Charter). No title comes back
// within ten years.
const ORGS = F([['the Canadian Civil Liberties Association', 'Canadian Civil Liberties Association'], ['a coalition of farm groups', 'National Farmers Union'], ['the Canadian Labour Congress', 'Canadian Labour Congress'], ['the Canadian Federation of Independent Business', 'Canadian Federation of Independent Business'], ['an association of municipalities', 'Federation of Canadian Municipalities'], ['a council of First Nations', 'Assembly of First Nations'], ['the Consumers\' Association of Canada', 'Consumers\' Association of Canada'], ['a national association of retired people', 'Canadian Association of Retired Persons'], ['a group of physicians', 'Canadian Medical Association'], ['an environmental law association', 'Canadian Environmental Law Association'], ['a teachers\' federation', 'Canadian Teachers\' Federation'], ['the trucking industry', 'Canadian Trucking Alliance']]);
const PROVS = F(['Alberta', 'Quebec', 'Ontario', 'Saskatchewan', 'British Columbia', 'Manitoba', 'Newfoundland', 'Nova Scotia', 'New Brunswick', 'Prince Edward Island']);
export const caseOf = (k) => k.T || caseOf(k) || { q: 'the question before the Court', fed: 'the government\'s reading stands', prov: 'the government\'s reading fails', title: k.title, short: k.short, by: k.by, kind: k.kind };
const recentTitle = (state, c, t) => (c.titles || []).some((x) => x.t === t && state.week - x.week < 520);
/** The case a source raises now: {T, issueId}. src is {issue} or {bill}. */
function caseFrom(state, world, c, src, seq) {
  for (let n = 0; n < 6; n++) { const m = caseTry(state, world, c, src, seq, n); if (m && !recentTitle(state, c, m.T.title)) return m; }
  return null;
}
function caseTry(state, world, c, src, seq, n) {
  const r = fixedRng(state, 'scc-src', seq, n);
  const charter = state.date >= '1982-04-17';
  if (src.issue && CASES[src.issue.id] && !recentTitle(state, c, CASES[src.issue.id].title)) return { T: CASES[src.issue.id], issueId: src.issue.id };
  const noun = src.bill ? `the ${String(src.bill.title).replace(/^(An Act|Bill C-\d+:?)\s*/i, '').replace(/^to /, '').replace(/^the /i, '') || 'Act'}` : lowerKeep(src.issue.noun || src.issue.say || src.issue.title);
  const short = src.bill ? String(src.bill.title) : noun;
  const ref = !src.bill && r.chance(0.4);
  if (ref) {
    const prov = PROVS[r.int(0, PROVS.length - 1)];
    const title = `Reference re ${noun} (${prov})`;
    return { issueId: src.issue.id, T: { kind: 'reference', by: `the Government of ${prov}`, short, title, q: `whether Ottawa may act on ${noun} without the agreement of the provinces`, fed: `Ottawa may act on ${noun} under its own powers`, prov: `Ottawa may act on ${noun} only with the provinces' agreement: the federal plan must be negotiated` } };
  }
  const person = r.chance(0.5) ? eraPerson(state, world, `scc-lit-${seq}`, { region: ['Ontario', 'Quebec', 'Prairies', 'BC', 'Atlantic'][r.int(0, 4)], age: 30 + r.int(0, 35) }) : null;
  const [org, orgName] = ORGS[r.int(0, ORGS.length - 1)];
  const party = person ? surname(person.name) : orgName;
  const title = `${party} v. Attorney General of Canada (${src.bill ? 'the ' + short : noun})`;
  const T = charter
    ? { kind: 'appeal', by: person ? `${person.name}, backed by ${org}` : org, short, title, q: `whether the government's measures on ${noun} infringe the Charter of Rights and Freedoms`, fed: `the measures on ${noun} stand: any limit they put on rights is reasonable and demonstrably justified`, prov: `the measures on ${noun} infringe the Charter and are of no force or effect: Parliament must try again` }
    : { kind: 'appeal', by: person ? person.name : org, short, title, q: `whether Parliament had the power to act as it did on ${noun}`, fed: `Parliament acted within its powers on ${noun}`, prov: `Parliament reached into provincial jurisdiction on ${noun}: the measure must be redrawn` };
  return { T, issueId: src.issue?.id || null, billId: src.bill?.id || null };
}
/** The sources a new case can come from now: live files and recent laws, none with a case open or just decided. */
function sources(state, world, c) {
  const busy = (id) => c.docket.some((k) => (k.issueId === id || k.billId === id) && (k.status !== 'decided' || state.week - k.decidedWeek < 60));
  const issues = liveIssues(state, world).filter((i) => !busy(i.id)).map((issue) => ({ issue }));
  const laws = (state.house?.leg?.bills || []).filter((b) => b.status === 'law' && !busy(b.id) && !(c.lawsHeard || []).includes(b.id)).slice(-6).map((bill) => ({ bill }));
  return [...issues, ...laws];
}
function fileCase(state, world, c, src0, { by = null, referred = false } = {}) {
  const src = src0?.issue || src0?.bill ? src0 : { issue: src0 };
  const seq = ++c.seq;
  const made = caseFrom(state, world, c, src, seq);
  if (!made) return null;
  const T = { ...made.T };
  if (referred) { T.kind = 'reference'; T.title = recentTitle(state, c, T.title.replace(/^Appeal on/, 'Reference re')) ? `Reference re ${T.short} (${state.date.slice(0, 4)})` : T.title.replace(/^Appeal on/, 'Reference re'); }
  const r = fixedRng(state, 'scc-case', seq);
  const k = { id: `c${seq}`, issueId: made.issueId, billId: made.billId || undefined, T, kind: T.kind, by: by || T.by, title: T.title, short: T.short, filedWeek: state.week, hearWeek: state.week + r.int(3, 5), ruleWeek: 0, status: 'filed', tilt: round(r.next() * 2 - 1, 2), sway: 0, interveners: [], referred: referred || undefined };
  (c.titles ||= []).push({ t: k.title, week: state.week });
  c.titles = c.titles.filter((x) => state.week - x.week < 520);
  if (made.billId) (c.lawsHeard ||= []).push(made.billId);
  k.ruleWeek = k.hearWeek + r.int(4, 7);
  c.docket.push(k);
  news(state, 'court', `${referred ? 'The government has referred a question to the Supreme Court of Canada' : `${cap(k.by)} ${T.kind === 'reference' ? 'has put a constitutional question before the Supreme Court of Canada' : 'has been given leave to appeal to the Supreme Court of Canada'}`}: ${T.q}. The hearing is set for the week of ${dayOf(k.hearWeek, 0).replace(/^Monday, /, '')}.`);
  return k;
}
const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
const splitWord = (k) => (k.split[1] === 0 ? 'unanimously' : `${num(k.split[0])} to ${num(k.split[1])}`);
function decide(state, world, c, k) {
  const T = caseOf(k);
  const votes = c.bench.map((j) => { const r = fixedRng(state, 'scc-vote', k.id, j.id); return { j, v: j.lean + k.tilt * 0.9 + k.sway + (r.next() - 0.5) * 0.9 }; });
  const yes = votes.filter((x) => x.v > 0), noes = votes.filter((x) => x.v <= 0);
  const side = yes.length > noes.length ? 'fed' : 'prov';
  const maj = side === 'fed' ? yes : noes, min = side === 'fed' ? noes : yes;
  const writer = [...maj].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0]?.j;
  const dissent = [...min].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0]?.j || null;
  Object.assign(k, { status: 'decided', decidedWeek: state.week, side, split: [maj.length, min.length], writer: writer ? J(writer) : 'the Court', dissent: dissent ? J(dissent) : null, law: T[side] });
  c.law[k.issueId || `law:${k.billId}`] = { side, week: state.week, text: T[side], split: k.split, title: k.title };
  const fa = facts(state, world);
  const opp = Object.keys(state.parties || {}).filter((x) => x !== fa.gov && x !== 'OTH').sort((a, b) => (state.parties[b].seats || 0) - (state.parties[a].seats || 0))[0];
  addDriver(state, { party: fa.gov, amount: side === 'fed' ? 0.35 : -0.45, label: side === 'fed' ? 'won at the Supreme Court' : 'lost at the Supreme Court', decayWeeks: 8, source: 'court' });
  if (k.issueId) moveIssue(state, k.issueId, fa.gov, side === 'fed' ? 0.5 : -0.6);
  if (opp && k.issueId) moveIssue(state, k.issueId, opp, side === 'fed' ? -0.2 : 0.4);
  // a government that loses must come back to the House with a bill, if the House is sitting to receive one: it is
  // drafted this week and put on next week's Order Paper, where every member sees it before the division is taken
  let bill = null;
  const wk = isSitting(world, state.week) && isSitting(world, state.week + 1) ? state.week + 1 : null;
  if (side === 'prov' && wk && !state.flags?.campaign && state.house?.pendingVotes && !state.house.pendingVotes.some((v) => v.id === `V-${wk}-court`)) {
    bill = { id: `V-${wk}-court`, week: wk, deadline: wk, day: 3, motion: `The government's bill in answer to the Supreme Court on ${k.short}`, sponsor: 'government', line: 'yea', confidence: false, playerVote: null };
    state.house.pendingVotes.push(bill);
  }
  news(state, 'court', `The Supreme Court of Canada has ruled, ${splitWord(k)}, on ${k.short}: ${T[side]}. ${k.writer} wrote for the majority${k.dissent ? `; ${k.dissent} dissented` : ''}.${bill ? ' The government will bring a bill to the House next week.' : ''}`, { urgent: true });
  (state.canon ||= []).push({ id: `C${state.canon.length + 1}`, fact: `The Supreme Court ruled ${k.split[0]}-${k.split[1]} that ${T[side]}.`, week: state.week });
  // those who put their names to a side are remembered for it
  const p = state.player;
  for (const iv of k.interveners.filter((x) => x.player)) {
    const won = iv.side === side;
    const fx = applyFx(state, world, won ? { profile: 1.5, press: 1 } : { press: -0.5, profile: 0.3 }, 1, `The Court's ruling on ${k.short}`);
    (p.office ||= {}).work ||= [];
    p.office.work.push({ week: state.week, id: `court_ruling_${k.id}`, kind: 'work', board: 'court', label: `The ruling on ${k.short}`, band: won ? 'strong' : 'rough', narration: `The Court ruled ${splitWord(k)} that ${T[side]}. You had intervened ${iv.side === 'fed' ? 'for Ottawa\'s reading' : 'for the provinces\' reading'}: ${won ? `${k.writer} adopted the argument of your factum in two paragraphs, and the reporters who had ignored the hearing rang for comment.` : 'the majority dealt with your argument in a sentence, and the other side\'s counsel were on the steps for the cameras.'} ${movedLine(fx)}`, facts: { work: 'Supreme Court ruling', band: won ? 'strong' : 'rough', place: 'court' }, effects: fx });
  }
  if (k.referred === 'player') { const fx = applyFx(state, world, side === 'fed' ? { 'leader.competence': 2, profile: 1.5, caucus: 1 } : { 'leader.competence': -2, caucus: -1, press: -1 }, 1, `The Court's answer to your reference on ${k.short}`); (p.office ||= {}).work ||= []; p.office.work.push({ week: state.week, id: `court_ref_${k.id}`, kind: 'work', board: 'court', label: `The answer to your reference on ${k.short}`, band: side === 'fed' ? 'strong' : 'rough', narration: `You sent the question to the Court, and the Court has answered, ${splitWord(k)}: ${T[side]}. ${side === 'fed' ? 'The government has what it asked for, in the Court\'s own words, and the premiers have a judgment to read.' : 'It is the answer you did not want, in language that leaves no room: the file goes back to cabinet, and the opposition has the judgment in its hands.'} ${movedLine(fx)}`, facts: { work: 'Supreme Court reference', band: side === 'fed' ? 'strong' : 'rough', place: 'court' }, effects: fx }); }
  return k;
}
/** The Court's week: retirements, new questions, hearings, rulings, and appointments the cabinet makes on its own. */
export function openCourt(state, world) {
  const c = C(state);
  if (c.week === state.week) return c;
  c.week = state.week;
  const R = roleOf(state, world);
  // seats fall vacant: seventy-five by law; one judge who chooses to go; later, the odd early retirement
  for (const j of [...c.bench]) {
    if (ageAt(j, state.date) >= 75) vacate(state, world, c, j, 'age');
    else if (c.early && c.early.id === j.id && state.week >= c.early.week) { c.early = null; vacate(state, world, c, j, 'notice'); }
    else if (state.week > 30 && state.week % 52 === 14 && ageAt(j, state.date) >= 68 && fixedRng(state, 'scc-retire', j.id, state.week).chance(0.14)) vacate(state, world, c, j, 'notice');
  }
  // the cabinet fills a seat itself unless the player is the one who chooses
  for (const v of [...c.vacancies]) {
    if (R.just || state.week < v.decideBy) continue;
    const gp = facts(state, world).gov;
    const r = fixedRng(state, 'scc-pick', v.id);
    if (!v.shortlist?.length) v.shortlist = shortlist(state, world, c, v.seat, ++c.seq);
    const pref = (x) => (gp === 'LIB' ? x.lean : gp === 'PC' || gp === 'SC' ? -x.lean : x.school === 'libertarian' ? 0.8 : 0) * 0.5;
    const best = [...v.shortlist].sort((a, b) => (pref(b) + (v.press[b.id] || 0) + r.next() * 0.6) - (pref(a) + (v.press[a.id] || 0) + r.next() * 0.6))[0];
    appoint(state, world, c, v, best);
  }
  // rulings and hearings due
  for (const k of c.docket) {
    if (k.status === 'filed' && state.week >= k.hearWeek) { k.status = 'heard'; news(state, 'court', `The Supreme Court heard argument on ${k.short} this week and reserved judgment.`); }
    else if (k.status === 'heard' && state.week >= k.ruleWeek) decide(state, world, c, k);
  }
  // a new question from a live file
  const open = c.docket.filter((k) => k.status !== 'decided');
  const r = rngFor(state, 'scc-new');
  if (open.length < 3 && r.chance(open.length ? 0.22 : 0.6)) {
    const pool = sources(state, world, c);
    if (pool.length) fileCase(state, world, c, pool[r.int(0, pool.length - 1)]);
  }
  if (c.docket.length > 30) c.docket.splice(0, c.docket.length - 30);
  return c;
}

// ------------------------------------------------------------------------------------------------ the threads
function caseThread(state, world, c, k, fa) {
  const T = caseOf(k);
  const r = fixedRng(state, 'scc-th', k.id);
  const i0 = Math.max(0, c.docket.indexOf(k));
  const forFed = COUNSEL[i0 % 3], forProv = COUNSEL[(i0 + 1 + r.int(0, 1)) % 3 === i0 % 3 ? (i0 + 1) % 3 : (i0 + 1 + r.int(0, 0)) % 3];
  const just = ministerBy(state, world, 'Justice', 'Office of the Minister of Justice');
  const crit = criticOf(state, world, 5);
  const posts = [{ by: REGISTRAR, day: 1, time: '10:00', week: k.filedWeek, kind: 'system', paras: [`${k.title}. ${k.referred ? 'By order of the Governor in Council the following question is referred to the Court' : `${cap(k.by)} ${T.kind === 'reference' ? 'asks the Court' : 'appeals, by leave, on the question'}`}: ${T.q}. Argument will be heard in the week of ${dayOf(k.hearWeek, 0).replace(/^Monday, /, '')}. Applications for leave to intervene are to be filed with the Registrar before then.`] }];
  posts.push({ by: just, day: 2, time: '11:30', week: k.filedWeek, paras: [[`The government welcomes the chance to have this settled. Our position is that ${T.fed}; counsel for the Attorney General will say so to the Court, and I will say nothing more while it is before them.`, `I am advised that ${T.fed}. ${cap(k.by)} takes another view, as is their right, and nine judges will now tell us which of us can read.`, `The question is a fair one and the government did not seek it. We will argue that ${T.fed}, and we will live with the answer.`][r.int(0, 2)]] });
  if (crit) posts.push({ by: { id: crit }, day: 2, time: '15:10', week: k.filedWeek, paras: [[`A government sure of its ground does not end up in the Supreme Court on ${k.short}. If the Court finds that ${T.prov}, the minister will have spent a year on a policy he had no power to carry out.`, `The House should not have to wait for nine judges to learn whether the government's plan for ${k.short} is legal. The minister has an opinion from his own department. Let him table it.`, `We take no side between the lawyers. We observe that ${fa.minority ? 'a minority government' : 'this government'} is in court because it would not negotiate.`][r.int(0, 2)]] });
  for (const iv of k.interveners) posts.push({ by: iv.player ? { id: state.player.id } : { key: `iv_${iv.name.replace(/\W+/g, '_').toLowerCase()}`, name: iv.name, role: 'Intervener' }, day: 3, time: '10:20', week: iv.week, paras: [iv.player ? `I have asked leave to intervene, ${iv.side === 'fed' ? 'in support of the federal position' : 'against the federal position'}. ${iv.side === 'fed' ? `The case is simple: ${T.fed}.` : `The case is simple: ${T.prov}.`} The factum is filed.` : `${iv.name} has been granted leave to intervene.`] });
  if (k.status !== 'filed') posts.push({ by: LAWPROF, day: 2, time: '17:00', week: k.hearWeek, paras: [[`Two days of argument. ${forFed.name} opened for the Attorney General of Canada and was not ten minutes in before ${J(c.bench.find((j) => j.lean <= -0.4) || c.bench[0])} asked where in the constitution he found it. ${forProv.name}, for ${k.by}, had the easier morning and the harder afternoon: ${J(c.bench.find((j) => j.lean >= 0.3) || c.bench[c.bench.length - 1])} wanted to know what would be left of the federal power if that were right. Judgment reserved.`, `The courtroom was full by a quarter to ten. ${forProv.name} argued that ${T.prov}; the bench heard it out without a question, which is not always a good sign. ${forFed.name} replied that ${T.fed}, and took questions from ${num(Math.min(5, c.bench.length))} of the ${num(c.bench.length)} judges. ${c.bench.length < 9 ? `The Court sat ${num(c.bench.length)}: a seat is vacant, and an even bench can divide evenly.` : 'A full bench of nine sat.'} Judgment reserved.`][r.int(0, 1)]] });
  if (k.status === 'decided') {
    posts.push({ by: REGISTRAR, day: 3, time: '10:00', week: k.decidedWeek, kind: 'system', paras: [`Judgment. ${k.title}. Held, ${splitWord(k)}: ${k.law}. ${k.writer} for the majority${k.dissent ? `; ${k.dissent}, dissenting, would have held that ${T[k.side === 'fed' ? 'prov' : 'fed']}` : '; no dissent'}.`] });
    posts.push({ by: just, day: 3, time: '14:00', week: k.decidedWeek, paras: [k.side === 'fed' ? [`The Court has confirmed what the government has said from the start. We will now get on with it.`, `I thank the Court. The law is settled: ${T.fed}. The government intends to use the power carefully, and to use it.`][r.int(0, 1)] : [`The government accepts the judgment, as it must. ${fa.sitting ? 'A bill will be before the House this week.' : 'A bill will be ready when the House returns.'} The policy does not change; the means will.`, `The Court has spoken and the government will comply. I will not pretend it is the answer we argued for. ${fa.minority ? 'We will need the House, and we will ask it.' : 'The House will have a bill within days.'}`][r.int(0, 1)]] });
    if (crit) posts.push({ by: { id: crit }, day: 3, time: '15:30', week: k.decidedWeek, paras: [k.side === 'fed' ? `The Court has said the government may. It has not said the government should, and that argument moves back to this House, where it belonged all along.` : `${k.split[1] === 0 ? 'A unanimous Court' : `${cap(num(k.split[0]))} judges to ${num(k.split[1])}`}. The government was told this would happen, in this House, by this party. Who gave the Prime Minister the advice that it would not?`] });
  }
  const stage = k.status === 'decided' ? 'Judgment' : k.status === 'heard' ? 'Judgment reserved' : 'Awaiting hearing';
  return { id: `scc-${k.id}`, title: `${k.title}`, week: k.decidedWeek || (k.status === 'heard' ? k.hearWeek : k.filedWeek), stage, tags: k.status === 'decided' && k.decidedWeek >= state.week - 1 ? ['Breaking'] : [], by: REGISTRAR, posts };
}
function vacancyThread(state, world, c, v) {
  const r = fixedRng(state, 'scc-vth', v.id);
  const pm = pmBy(state, world);
  const posts = [
    { by: REGISTRAR, day: 1, time: '10:00', week: v.week, kind: 'system', paras: [`A seat on the Court is vacant: ${v.from} ${v.cause === 'age' ? 'has retired at seventy-five' : 'has retired'}. It is ${SEAT_NAME[v.seat]}'s seat ${v.seat === 'QC' ? '(three judges must come from the bar or bench of Quebec, by the Supreme Court Act)' : 'by long custom'}. The Governor in Council appoints; in practice the Prime Minister chooses, on the advice of the Minister of Justice.`, `Names being spoken of: ${v.shortlist.map((x) => x.note).join(' ')}`] },
    { by: COUNSEL[3], day: 2, time: '16:00', week: v.week, paras: [`The bench without ${surname(v.from)} leans ${benchWord(c)} on the division of powers${c.bench.length % 2 === 0 ? `, and sits ${num(c.bench.length)}, which means it can tie` : ''}. ${c.docket.filter((k) => k.status !== 'decided').length ? `With ${c.docket.filter((k) => k.status !== 'decided').map((k) => k.short).join(' and ')} waiting, whoever is appointed may cast the deciding vote before learning where the robing room is.` : 'With a quiet docket the government can take its time, and will be told to hurry anyway.'} ${v.shortlist.some((x) => x.gender === 'f') && !c.bench.some((x) => x.gender === 'f') ? `No woman has ever sat on this Court. ${v.shortlist.find((x) => x.gender === 'f').name} is on every list I have seen.` : ''}`] },
    { by: pm, day: 3, time: '12:00', week: v.week, paras: [[`The government will make the appointment in good time and on merit. I have nothing to add to the names in the newspapers, none of which came from me.`, `I will consult the Minister of Justice, the Chief Justice and the bar of ${SEAT_NAME[v.seat]}, in that order, and then I will decide.`][r.int(0, 1)]] },
  ];
  return { id: `scc-${v.id}`, title: `A vacancy on the Court: who succeeds ${v.from}?`, week: v.week, tags: ['Breaking'], by: REGISTRAR, posts, vacancy: true };
}
function reference(state, world, c, fa) {
  const open = c.docket.filter((k) => k.status !== 'decided');
  const settled = Object.entries(c.law).sort((a, b) => b[1].week - a[1].week).slice(0, 6);
  return { id: 'scc-ref', title: 'The Court at a glance: the bench, the docket and what has been settled', week: state.week, sticky: true, locked: true, tags: [], by: REGISTRAR, posts: [{ by: REGISTRAR, day: 0, time: '09:00', paras: [
    `The Supreme Court of Canada sits on Wellington Street, west of Parliament, above the river. Nine judges: three from Quebec by law, and by custom three from Ontario, two from the West and one from the Atlantic provinces. They retire at seventy-five. The Court hears appeals by leave and answers questions referred to it by the federal cabinet; a province's reference reaches it by appeal from that province's own court.`,
    `The bench today: ${c.bench.length} of nine${c.vacancies.length ? `, with ${num(c.vacancies.length)} seat${c.vacancies.length === 1 ? '' : 's'} vacant (${c.vacancies.map((v) => SEAT_NAME[v.seat]).join(', ')})` : ''}. On the division of powers it leans ${benchWord(c)}.`,
    open.length ? `On the docket: ${open.map((k) => `${k.short} (${k.status === 'heard' ? 'argued; judgment reserved' : `to be argued the week of ${dayOf(k.hearWeek, 0).replace(/^Monday, /, '')}`})`).join('; ')}.` : 'Nothing touching the live files of government is on the docket this week.',
    settled.length ? `What the Court has settled: ${settled.map(([, l]) => `${l.text} (${l.split[0]}-${l.split[1]}, ${yearOf(l.week)})`).join('; ')}.` : 'The Court has not yet ruled on any of the files now before the country.',
  ], fig: { kind: 'court', bench: [...c.bench].sort((a, b) => (b.cj ? 1 : 0) - (a.cj ? 1 : 0) || a.since - b.since).map((j) => ({ name: j.name, title: J(j), seat: SEAT_NAME[j.seat], since: j.since, age: ageAt(j, state.date), lean: j.lean, leanWord: leanWord(j.lean), cj: !!j.cj, retires: +j.born.slice(0, 4) + 75 })), vacancies: c.vacancies.map((v) => ({ seat: SEAT_NAME[v.seat], from: v.from })), docket: c.docket.slice(-8).reverse().map((k) => ({ title: k.short, by: k.by, status: k.status, when: k.status === 'decided' ? `${k.split[0]}-${k.split[1]}: ${k.side === 'fed' ? 'for Ottawa' : 'against Ottawa'}` : k.status === 'heard' ? 'judgment reserved' : `hearing ${dayOf(k.hearWeek, 0).replace(/^Monday, /, '')}` })) } }] };
}

// ------------------------------------------------------------------------------------------------ what you can do
const A = (id, label, hours, attr, note, extra = {}) => ({ id, label, hours, attr, note, ...extra });
const WATCH = (open) => A('court_watch', 'Sit in the public gallery', 2, 'policy', open.length ? `Hear the argument on ${open[0].short} for yourself. You will know the file better than anyone who read about it.` : 'An afternoon in the courtroom: a criminal appeal, and a lesson in how the nine work.');
function actsFor(state, world, R) {
  const c = openCourt(state, world);
  const out = [];
  const v = c.vacancies[0] || null;
  const open = c.docket.filter((k) => k.status !== 'decided');
  const toHear = open.filter((k) => k.status === 'filed');
  const candOpts = v ? v.shortlist.map((x) => ({ id: x.id, label: x.name, note: x.note })) : [];
  const caseOpts = (list, sides) => list.flatMap((k) => sides.map((s) => ({ id: `${k.id}:${s}`, label: `${cap(k.short)}: ${s === 'fed' ? 'for Ottawa' : 'for the provinces'}`, note: caseOf(k)[s] })));
  if (R.just) {
    out.push(A('court_appoint', 'Appoint a judge', 3, 'backroom', v ? `${v.from}'s seat (${SEAT_NAME[v.seat]}) is yours to fill. The judge you choose will sit for years and vote on every file on the docket.` : 'No seat is vacant.', { why: v ? null : 'No seat is vacant.', opts: candOpts }));
    const pool = sources(state, world, c).filter((x) => x.issue).map((x) => x.issue);
    out.push(A('court_refer', 'Refer a question to the Court', 3, 'policy', pool.length ? 'Ask the Court to settle a live file before the government acts on it. It takes the heat off for two months; then the answer binds you.' : 'Every live file is before the Court already or has been answered.', { why: pool.length ? null : 'No live file is waiting for an answer.', opts: pool.slice(0, 5).map((i) => ({ id: i.id, label: cap(CASES[i.id]?.short || lowerKeep(i.noun || i.say || i.title)), note: `The question: ${CASES[i.id]?.q || `whether Ottawa may act on ${lowerKeep(i.noun || i.say || i.title)} without the provinces`}.` })) }));
    out.push(WATCH(open));
    return out;
  }
  if (R.media) {
    out.push(A('court_cover', 'Cover the Court from the press bench', 3, 'media', open.length ? `Two days in the courtroom on ${open[0].short}: the argument, the questions from the bench, and what they suggest.` : v ? 'No argument this week: write the vacancy instead.' : 'A quiet week at the Court: a feature on the nine and how they vote.'));
    out.push(A('court_profile', v ? 'Profile the candidates for the vacancy' : 'Profile the bench', 3, 'backroom', v ? 'Ring the bars of four cities about the four names. What you print about each weighs with the people choosing.' : 'Who the nine are, who appointed them and how they have voted.', v ? { opts: candOpts.map((o) => ({ ...o, note: `Lead with ${o.label}. ${o.note}` })) } : {}));
    return out;
  }
  if (R.pos !== 'staffer' && R.pos !== 'organiser' && R.pos !== 'candidate') out.push(A('court_intervene', 'Intervene in a case', 5, 'policy', toHear.length ? 'Seek leave to intervene and file a factum before the hearing. A good one moves a judge or two; your name is on the side you chose when the ruling comes.' : open.length ? 'Argument has been heard: it is too late to intervene. A new case will be filed before long.' : 'Nothing is before the Court to intervene in.', { cost: 800, why: toHear.length ? null : 'No case is awaiting its hearing.', opts: caseOpts(toHear, ['fed', 'prov']) }));
  if (R.cabinet) out.push(A('court_colleague', 'Have a word with the Minister of Justice', 2, 'backroom', v ? 'Tell the minister who you think should have the seat. Ministers are listened to.' : 'No seat is vacant.', { why: v ? null : 'No seat is vacant.', opts: candOpts }));
  else out.push(A('court_press', R.pos === 'union' || R.pos === 'business' || R.pos === 'lobbyist' ? 'Write to the Prime Minister about the vacancy' : 'Press for a candidate', 2, 'backroom', v ? `Put your name behind one of the four being spoken of for ${v.from}'s seat. The cabinet weighs who is pressing for whom.` : 'No seat is vacant.', { why: v ? null : 'No seat is vacant.', opts: candOpts }));
  out.push(A('court_comment', R.pos === 'staffer' ? 'Draft the party\'s line on the Court' : 'Comment on the Court', 1, 'media', open.length || v || Object.keys(c.law).length ? 'A statement on the case before the Court, the last ruling or the vacancy.' : 'A statement on the Court and the files that may reach it.', { opts: [...(v ? [{ id: 'woman', label: 'It is time a woman sat on the Court', note: 'Popular, and ahead of the government.' }, { id: 'region', label: `The seat belongs to ${SEAT_NAME[v.seat]}`, note: 'Speaks for the region; safe.' }] : []), ...(open[0] ? [{ id: `case:${open[0].id}:fed`, label: `Ottawa is right on ${open[0].short}`, note: caseOf(open[0]).fed }, { id: `case:${open[0].id}:prov`, label: `Ottawa is wrong on ${open[0].short}`, note: CASES[open[0].issueId].prov }] : []), { id: 'respect', label: 'Leave the judges to judge', note: 'Dull and unimpeachable.' }] }));
  out.push(WATCH(open));
  return out;
}
export function actCourt(state, world, id, arg = null) {
  const R = roleOf(state, world);
  const a = actsFor(state, world, R).find((x) => x.id === id);
  if (!a) return { ok: false, error: 'Not something your position does at the Court.' };
  if (a.why) return { ok: false, error: a.why };
  if (a.opts && !a.opts.length) return { ok: false, error: 'Nothing to choose from this week.' };
  const no = blocked(state, a);
  if (no) return { ok: false, error: no };
  const opt = a.opts ? a.opts.find((o) => o.id === arg) || a.opts[0] : null;
  const c = C(state), fa = facts(state, world), p = state.player;
  const v = c.vacancies[0] || null;
  spend(state, a);
  const { rng, band, mult } = roll(state, `${id}_${opt?.id || ''}`, a.attr);
  const good = band !== 'rough';
  const pick = (k, pool) => fresh(state, rng, `court.${id}.${k}`, pool);
  let fx = [], text = '', what = '', isPrivate = false, extra = [];
  const issue = (iid, party, amt) => { const d = moveIssue(state, iid, party, amt); if (d) extra.push(`trust in the ${PARTY_PLURAL[party] || party} on ${lowerKeep((world.issues || []).find((i) => i.id === iid)?.say || 'the file')} ${d > 0 ? 'up' : 'down'} ${Math.abs(d)}`); };
  switch (id) {
    case 'court_appoint': {
      const cand = v.shortlist.find((x) => x.id === opt.id);
      const firstWoman = cand.gender === 'f' && !c.bench.some((x) => x.gender === 'f');
      const pressed = Object.entries(v.press).sort((x, y) => y[1] - x[1])[0];
      appoint(state, world, c, v, cand, { byPlayer: true });
      fx = applyFx(state, world, { profile: firstWoman ? 2.5 : 1, press: firstWoman ? 2 : 0.5, 'leader.competence': R.pm ? 0 : 1, [`groups.${cand.school === 'libertarian' ? 'education' : 'business'}`]: 0.5 }, 1, `Appointed ${cand.name} to the Supreme Court`);
      if (firstWoman) addDriver(state, { party: fa.gov, amount: 0.3, label: 'the first woman on the Supreme Court', decayWeeks: 8, source: 'court' });
      text = `You read the four files over a weekend and rang ${num(3)} people whose judgment you trust: the Chief Justice, the president of the bar in ${SEAT_NAME[v.seat]}, and one retired judge who owes nobody anything. Then you telephoned ${cand.name} at ${cand.from}. ${cand.gender === 'f' ? 'She' : 'He'} asked for an hour and took ten minutes. ${firstWoman ? 'The announcement led every newscast in the country: the first woman on the Supreme Court of Canada, and your name beside hers in the first paragraph.' : pick('ann', ['The announcement was four lines from the Prime Minister\'s Office and a photograph.', 'The bar approved in the careful way the bar approves.', 'The premiers were told an hour before the press, which they counted as consultation.'])} ${cand.name} is ${SCHOOL[cand.school].word}: ${SCHOOL[cand.school].note}. The bench now leans ${benchWord(c)}${c.docket.some((k) => k.status !== 'decided') ? `, with ${c.docket.filter((k) => k.status !== 'decided').map((k) => k.short).join(' and ')} still to be decided` : ''}.${pressed && pressed[0] !== cand.id ? ' Those who pressed for another name have noticed.' : ''} ${movedLine(fx, [firstWoman ? 'the government up a little in the polls' : null])}`;
      what = `appointed ${cand.name} to the Supreme Court of Canada`;
      break;
    }
    case 'court_refer': {
      const iss = liveIssues(state, world).find((i) => i.id === opt.id) || issueRec(world, opt.id);
      const k = fileCase(state, world, c, iss, { by: 'the Governor in Council', referred: 'player' });
      if (!k) return { ok: false, error: 'The Court has answered that question within the decade; the Department of Justice advises against asking again.' };
      fx = applyFx(state, world, { 'file.justice': 1.5, 'leader.competence': 0.5 }, 1, `Referred ${k.short} to the Supreme Court`);
      issue(iss.id, fa.gov, -0.15);
      text = `The order in council went through on Thursday: the question of ${k.short} is referred to the Supreme Court of Canada. In the House the answer to every question on the file is now six words long, "the matter is before the Court," and will be until the judgment, which the Registrar expects ${num(Math.max(1, k.ruleWeek - state.week))} weeks from now. ${pick('ref', ['The opposition called it hiding behind the judges, and was half right.', 'Two premiers said they would be at the hearing with their own counsel.', 'The department had wanted the reference for a year; the political staff had not.'])} When the Court answers, the answer binds you: ${k.T.fed}, or ${k.T.prov}. ${movedLine(fx, extra)}`;
      what = `referred the question of ${k.short} to the Supreme Court`;
      break;
    }
    case 'court_cover': {
      const k = c.docket.find((x) => x.status !== 'decided') || null;
      fx = applyFx(state, world, { press: 1.5, profile: 1, 'file.justice': 1 }, mult, 'Covered the Supreme Court');
      const outlet = world.outletById?.[p.outlet]?.name || 'the paper';
      text = k ? `Two days on the press bench, left of the lectern, for ${k.short}. You watched the judges and not the lawyers: ${J(c.bench.find((j) => j.lean <= -0.4) || c.bench[0])} asked the federal counsel where his power stopped, twice; ${J(c.bench.find((j) => j.lean >= 0.3) || c.bench[1])} asked the other side what would be left of the country. ${good ? `Your piece said the Court was divided and named the two votes to watch, and ${outlet} gave it the top of page three.` : `You wrote the argument faithfully, and ${outlet} cut it to nine inches under a headline about something else.`} ${movedLine(fx)}` : `No constitutional argument this week, so you wrote the Court itself: ${c.bench.length} judges, ${c.vacancies.length ? `${num(c.vacancies.length)} empty chair${c.vacancies.length === 1 ? '' : 's'}, ` : ''}a bench that leans ${benchWord(c)}, and the files that will reach it. ${good ? `${outlet} ran it on the weekend with drawings of all nine.` : `${outlet} held it for a slow day that has not come.`} ${movedLine(fx)}`;
      what = k ? `covered the Supreme Court hearing on ${k.short}` : 'wrote about the Supreme Court bench';
      break;
    }
    case 'court_profile': {
      fx = applyFx(state, world, { press: 1.2, profile: 1.2 }, mult, 'Profiled the Court');
      if (v && opt) { const cand = v.shortlist.find((x) => x.id === opt.id); v.press[cand.id] = round((v.press[cand.id] || 0) + (good ? 0.35 : 0.1), 2); text = `Three days on the telephone to ${SEAT_NAME[v.seat]}: law partners, former clerks, a dean, two judges who would not be quoted. Your piece led with ${cand.name}, of ${cand.from}: ${SCHOOL[cand.school].word}, ${cand.age}, ${pick('trait', ['a writer of short judgments', 'never reversed on a constitutional point', 'feared by unprepared counsel', 'a teacher before the bench and still one on it'])}. The other three got four paragraphs each. ${good ? 'It was read in the Langevin Block; you know, because somebody there rang to dispute one adjective.' : 'A rival paper had the same four names a day earlier.'} ${movedLine(fx, [`${cand.name} a little more likely to be chosen`])}`; what = `profiled ${cand.name} and the other candidates for the Supreme Court`; }
      else { text = `A long read on the nine: who appointed each, where each comes from, and how each has voted when Ottawa and a province disagreed. ${c.bench.slice(0, 3).map((j) => `${J(j)}, ${leanWord(j.lean)}`).join('; ')}; and so on down the bench. ${good ? 'Lawyers clipped it. So did two premiers\' offices.' : 'It ran on a Saturday beside the church notices.'} ${movedLine(fx)}`; what = 'profiled the Supreme Court bench'; }
      break;
    }
    case 'court_intervene': {
      const [kid, side] = String(opt.id).split(':');
      const k = c.docket.find((x) => x.id === kid);
      const T = caseOf(k);
      const sway = (side === 'fed' ? 1 : -1) * (band === 'strong' ? 0.35 : band === 'fine' ? 0.15 : 0);
      k.sway = round(clamp(k.sway + sway, -0.6, 0.6), 2);
      k.interveners.push({ name: p.name, player: true, side, week: state.week });
      fx = applyFx(state, world, { profile: 1, press: 0.8, [`file.${fileKey(issueRec(world, k.issueId)?.file)}`]: 1.5 }, Math.max(mult, 0.4), `Intervened at the Supreme Court on ${k.short}`);
      const who = R.pos === 'mla' ? 'for your constituents and, in effect, for the province' : R.pos === 'mayor' ? 'for the town' : R.pos === 'union' ? 'for the union' : R.pos === 'business' ? 'for your members' : R.pos === 'lobbyist' ? 'for a client' : 'in your own name as a parliamentarian';
      text = `Leave to intervene was granted on Tuesday, ${who}. Counsel cost ${money(800)} and earned it: a factum of twenty pages arguing that ${T[side]}. ${band === 'strong' ? `It is the best thing filed in the case. ${pick('strong', ['Two of the judges\' clerks have asked for extra copies.', 'The other side has asked for time to reply to it, which is a compliment.', 'A law professor rang to ask who wrote it.'])}` : band === 'fine' ? 'It is sound, it is short, and it will be read.' : 'It repeats the main party\'s argument with less authority; the Court will note it and move on.'} The hearing is in the week of ${dayOf(k.hearWeek, 0).replace(/^Monday, /, '')}. Your name is now on ${side === 'fed' ? 'Ottawa\'s' : 'the provinces\''} side of ${k.short}, and it will be there on the day of the judgment. ${movedLine(fx, [sway ? 'the case tilted a little your way' : null])}`;
      what = `intervened at the Supreme Court on ${k.short}, ${side === 'fed' ? 'for the federal position' : 'against the federal position'}`;
      break;
    }
    case 'court_press': case 'court_colleague': {
      const cand = v.shortlist.find((x) => x.id === opt.id);
      const w = (id === 'court_colleague' ? 0.5 : R.sits ? 0.3 : 0.2) * (band === 'strong' ? 1.5 : band === 'fine' ? 1 : 0.3);
      v.press[cand.id] = round((v.press[cand.id] || 0) + w, 2);
      isPrivate = id === 'court_colleague';
      fx = applyFx(state, world, id === 'court_colleague' ? { caucus: 0.6, 'leader.competence': 0.4 } : { profile: 0.6, press: 0.4, partyBase: R.partisan ? 0.4 : 0 }, Math.max(mult, 0.3), `Pressed for ${cand.name}`);
      const just = ministerBy(state, world, 'Justice', 'the Minister of Justice');
      const jn = just.id ? nameOf(state, world, just.id) : 'the Minister of Justice';
      text = id === 'court_colleague' ? `Ten minutes with ${jn} behind the curtain after Question Period. You said ${cand.name}, and why: ${SCHOOL[cand.school].word}, from ${cand.from}, and a name the ${SEAT_NAME[v.seat].replace(/^the /, '')} bar would not quarrel with. ${good ? `${surname(jn)} wrote it down. "You are the third to say so, and the first with a reason."` : `${surname(jn)} said the list was long and the Prime Minister\'s own.`} ${movedLine(fx, [`${cand.name} a little more likely to be chosen`])}` : `${R.pos === 'union' || R.pos === 'business' || R.pos === 'lobbyist' ? `Your letter to the Prime Minister, copied to the Minister of Justice, made the case for ${cand.name}` : `You said it in public and in a letter to the Minister of Justice: the seat should go to ${cand.name}`}, of ${cand.from}, ${SCHOOL[cand.school].word}. ${good ? pick('good', ['The Canadian Press moved four paragraphs, and the name is now on every list.', `The ${SEAT_NAME[v.seat].replace(/^the /, '')} papers took it up on their editorial pages.`, 'Two other members said the same within the day.']) : pick('rough', ['It was acknowledged by a form letter.', 'The minister\'s office said the Prime Minister does not appoint judges by petition.'])} ${fa.pmName} decides by the week of ${dayOf(v.decideBy, 0).replace(/^Monday, /, '')}. ${movedLine(fx, [`${cand.name} a little more likely to be chosen`])}`;
      what = `pressed for ${cand.name} to be appointed to the Supreme Court`;
      break;
    }
    case 'court_comment': {
      const [kind, kid, side] = String(opt.id).split(':');
      if (kind === 'case') {
        const k = c.docket.find((x) => x.id === kid); const T = caseOf(k);
        const onLine = R.gov ? side === 'fed' : side === 'prov';
        fx = applyFx(state, world, onLine ? { press: 0.6, profile: 0.4, caucus: R.sits ? 0.3 : 0 } : { press: 1, profile: 0.6, whip: R.sits ? -0.8 : 0, caucus: R.sits ? -0.3 : 0 }, mult, `Commented on ${k.short}`);
        if (R.partisan) issue(k.issueId, p.party, (onLine ? 0.2 : 0.1) * mult);
        text = `${R.pos === 'staffer' ? 'The line you drafted' : 'Your statement'} on ${k.short}, the day the papers were full of it: "${cap(T[side])}. ${side === 'fed' ? 'The country needs one answer, not ten.' : 'A government that wants this should sit down with the provinces, not stand up in a courtroom.'}" ${good ? pick('good', ['It was quoted beside the minister\'s.', 'The wire carried it under the Registrar\'s notice.', 'A constitutional lawyer on the radio said it was the clearest thing anyone had said all week.']) : 'It was one of a dozen statements, and not the one used.'}${onLine ? '' : R.sits ? ' It is not your party\'s position, and the whip knows it.' : ''} ${movedLine(fx, extra)}`;
        what = `said in public that ${side === 'fed' ? 'Ottawa is right' : 'Ottawa is wrong'} on ${k.short}, now before the Supreme Court`;
      } else if (opt.id === 'woman' || opt.id === 'region') {
        if (opt.id === 'woman') for (const x of v.shortlist.filter((y) => y.gender === 'f')) v.press[x.id] = round((v.press[x.id] || 0) + (good ? 0.25 : 0.05), 2);
        fx = applyFx(state, world, opt.id === 'woman' ? { profile: 1, press: 0.8, 'groups.education': 0.5 } : { local: 0.6, profile: 0.4, caucus: 0.3 }, mult, 'Commented on the vacancy');
        text = opt.id === 'woman' ? `You said what the government has not: that in ${yearOf(state.week)} there is no reason left why nine men should be the whole of the Supreme Court, and that ${v.shortlist.filter((x) => x.gender === 'f').map((x) => x.name).join(' and ')} ${v.shortlist.filter((x) => x.gender === 'f').length > 1 ? 'are' : 'is'} on the list on merit. ${good ? 'Three women\'s organizations wired their thanks, and an editorial page agreed.' : 'It was reported as a demand, which you had been careful not to make.'} ${movedLine(fx, ['the women on the list a little more likely to be chosen'])}` : `You reminded the Prime Minister, on the record, that the seat is ${SEAT_NAME[v.seat]}'s and that ${SEAT_NAME[v.seat]} will notice if it is treated as anything else. ${good ? 'The regional papers ran it gratefully.' : 'Nobody had suggested otherwise, and one columnist said so.'} ${movedLine(fx)}`;
        what = opt.id === 'woman' ? 'called for a woman to be appointed to the Supreme Court' : `said the vacant Supreme Court seat belongs to ${SEAT_NAME[v.seat]}`;
      } else {
        fx = applyFx(state, world, { press: 0.3, 'groups.business': 0.2 }, Math.max(mult, 0.5), 'Commented on the Court');
        text = `"The judges will judge, and the rest of us will wait." It is not a statement to change anyone's mind and was not meant to be. The bar, at least, approved. ${movedLine(fx)}`;
        what = 'said the Supreme Court should be left to decide';
      }
      break;
    }
    default: { // court_watch
      const k = c.docket.find((x) => x.status !== 'decided') || null;
      const file = k ? fileKey(issueRec(world, k.issueId)?.file) : 'justice';
      fx = applyFx(state, world, { [`file.${file}`]: 1.5, 'file.justice': k ? 0.5 : 1 }, Math.max(mult, 0.6), 'An afternoon at the Supreme Court');
      isPrivate = true;
      text = k ? `A seat in the public benches at the back, coat on your knee, for the argument on ${k.short}. The question is ${caseOf(k).q}. You came away knowing what the newspapers will not print: which judge is worried about what. ${J(c.bench.find((j) => j.lean <= -0.4) || c.bench[0])} is not persuaded by Ottawa; ${J(c.bench.find((j) => j.lean >= 0.3) || c.bench[1])} is; the rest kept their own counsel. ${good ? 'In the corridor one of the junior counsel explained the point you had missed, for the price of a cigarette.' : 'The acoustics are poor and the lawyers face the bench, not you.'} ${movedLine(fx)}` : `No great case this week: a criminal appeal from the Prairies, argued for two hours before seven judges. You watched how they work: who asks, who writes, who looks at the clock. It will be worth having seen when one of your own files arrives here. ${movedLine(fx)}`;
      what = k ? `sat in on the Supreme Court hearing on ${k.short}` : 'spent an afternoon at the Supreme Court';
    }
  }
  return tell(state, world, { id, board: 'court', label: opt && id !== 'court_comment' ? `${a.label}: ${opt.label}` : a.label, band: id === 'court_appoint' || id === 'court_refer' ? 'fine' : band, text, fx, what, isPrivate, topic: 'the Supreme Court' });
}
export function viewCourt(state, world) {
  const c = openCourt(state, world);
  const R = roleOf(state, world), fa = facts(state, world);
  const cases = c.docket.filter((k) => k.status !== 'decided' || state.week - k.decidedWeek <= 12).slice(-6).reverse();
  const appointed = c.appointed.slice(-3).reverse().map((x) => ({ id: `scc-app-${x.week}`, title: `Appointed: ${x.name} succeeds ${x.replaced}`, week: x.week, by: REGISTRAR, posts: [{ by: REGISTRAR, day: 2, time: '11:00', kind: 'system', paras: [`${x.name} has been sworn as a judge of the Supreme Court of Canada, in place of ${x.replaced}, for ${SEAT_NAME[x.seat]}. ${cap(SCHOOL[x.school].word)}: ${SCHOOL[x.school].note}. The Court sits ${num(c.bench.length)}.`] }] }));
  const topic = c.vacancies[0] ? 'the vacancy on the Supreme Court' : cases[0] ? `the Supreme Court and ${cases[0].short}` : null;
  return { id: 'court', threads: [reference(state, world, c, fa), ...c.vacancies.map((v) => vacancyThread(state, world, c, v)), ...cases.map((k) => caseThread(state, world, c, k, fa)), ...appointed], actions: actsFor(state, world, R).map((a) => ({ ...a, why: a.why || (a.opts && !a.opts.length ? 'Nothing to choose from this week.' : null) || blocked(state, a) })), topic };
}
export function courtLines(state) {
  const c = inst(state).court;
  if (!c) return [];
  const out = [`Supreme Court: ${c.bench.length} of 9 judges sitting, leaning ${benchWord(c)} on the division of powers`];
  for (const v of c.vacancies) out.push(`Supreme Court vacancy (${SEAT_NAME[v.seat]}, succeeding ${v.from}); names spoken of: ${v.shortlist.map((x) => x.name).join(', ')}`);
  for (const k of c.docket.filter((x) => x.status !== 'decided')) out.push(`Before the Supreme Court: ${k.short} (${k.status === 'heard' ? 'argued, judgment reserved' : 'awaiting hearing'}), brought by ${k.by}`);
  for (const k of c.docket.filter((x) => x.status === 'decided' && state.week - x.decidedWeek <= 4)) out.push(`Supreme Court ruling wk ${k.decidedWeek}, ${k.split[0]}-${k.split[1]}: ${k.law}`);
  for (const x of c.appointed.filter((y) => state.week - y.week <= 4)) out.push(`Appointed to the Supreme Court wk ${x.week}: ${x.name}, replacing ${x.replaced}`);
  return out;
}
/** The law as the Court has left it on a file, or null. */
export const lawOn = (state, issueId) => inst(state).court?.law?.[issueId] || null;
void rngFor;
