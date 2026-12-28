// The Bank of Canada, 234 Wellington Street (owner feedback 7 Dec). Every Thursday the Bank Rate is announced: the
// figure is the economy model's own (engine/econ.js), set in quarter points, with the dollar, prices and jobs beside
// it. The record of each Thursday is kept, so the threads of past weeks never change. What people do here moves the
// game: a critic's questions and a statement move trust on the cost-of-living file; a Minister of Finance or a Prime
// Minister who leans on the Governor moves the model itself (econ.nudgeEconomy), with the dollar, confidence and the
// polls paying for it; a directive under the Bank Act costs the Governor.
import { inst, F, roleOf, facts, blocked, spend, roll, applyFx, moveIssue, tell, news, movedLine, fixedRng, rngFor, fresh, round, clamp, rate, pct, money, dayOf, monthName, yearOf, dateOf, surname, nameOf, ministerNow, ministerBy, criticOf, addDriver, applyDelta, PARTY_PLURAL } from './instcore.js';
import { indicatorsAt, nudgeEconomy, outlook, WORLD_INPUTS } from './econ.js';
import { issueLive } from './issues.js';
import { isSitting, isFirstWeekOfMonth } from './time.js';
import { eraPerson } from './names.js';

export const GOVERNOR_ID = 'npc_gerald_bouey';
// The Bank's own people below the Governor, the Street and the statisticians: all fictional.
const SENIOR = F({ key: 'boc_senior_deputy', name: 'Alastair Crewe', role: 'Senior Deputy Governor, Bank of Canada' });
const RESEARCH = F({ key: 'boc_research', name: 'Marguerite Tessier', role: 'Deputy Governor (research), Bank of Canada' });
const STREET = F([{ key: 'bay_pym', name: 'Harold Pym', role: 'Chief economist, a Bay Street bond house' }, { key: 'mtl_laramee', name: 'Sylvie Laramée', role: 'Economist, a Montreal trust company' }, { key: 'van_oshiro', name: 'Ken Oshiro', role: 'Bond trader, Vancouver' }, { key: 'bay_dunmore', name: 'Catherine Dunmore', role: 'Economist, a chartered bank' }]);
const DEALER = F({ key: 'fx_dealer', name: 'Leo Vandersteen', role: 'Foreign-exchange dealer, King Street' });
const STATCAN = F({ key: 'statcan_prices', name: 'Statistics Canada', role: 'The Daily, Tunney\'s Pasture' });
const BANK = F({ key: 'boc_office', name: 'Bank of Canada', role: '234 Wellington Street' });

function B(state) {
  const I = inst(state);
  const b = (I.bank ||= { hist: [], governor: { id: GOVERNOR_ID, name: 'Gerald Bouey', since: 1973, termEnd: '1980-02-01' }, credibility: 70, leans: [], directive: null });
  // the people below the Governor (batch 9): a roster that ages, moves up and is refilled; the Governor's birth year
  // and terms served, so that nobody stays at 234 Wellington past seventy or beyond two terms
  b.governor.born ??= b.governor.id === GOVERNOR_ID ? 1920 : 1928;
  b.governor.terms ??= 1;
  b.governor.gender ??= 'm';
  b.deputies ||= [{ key: SENIOR.key, name: SENIOR.name, role: 'Senior Deputy Governor', born: 1928, gender: 'm' }, { key: RESEARCH.key, name: RESEARCH.name, role: 'Deputy Governor (research)', born: 1933, gender: 'f' }];
  b.governors ||= [{ name: b.governor.name, since: b.governor.since }];
  return b;
}
/** The Governor's pronouns, for the threads (a generated Governor may be a woman). */
const pro = (b) => (b.governor.gender === 'f' ? { he: 'she', He: 'She', his: 'her', him: 'her', man: 'woman' } : { he: 'he', He: 'He', his: 'his', him: 'him', man: 'man' });
const yearNow = (state) => +String(state.date).slice(0, 4);
const ageNow = (state, born) => yearNow(state) - born;
/** May this Governor be given another seven years? Not past two terms, and not to serve beyond seventy. */
export const renewable = (state, b) => (b.governor.terms || 1) < 2 && ageNow(state, b.governor.born || 1930) + 7 <= 70;
/** Keep the deputies' bench full: anyone past sixty-five retires, and the gaps are filled from the Bank's own economists. */
function refreshDeputies(state, world, b) {
  b.deputies = b.deputies.filter((d) => ageNow(state, d.born) < 66 && d.name !== b.governor.name);
  const roles = ['Senior Deputy Governor', 'Deputy Governor (research)', 'Deputy Governor (markets)'];
  for (let i = 0; b.deputies.length < 3 && i < 6; i++) {
    const role = roles.find((r) => !b.deputies.some((d) => d.role === r)) || 'Deputy Governor';
    const pp = eraPerson(state, world, `boc-dep-${yearNow(state)}-${b.deputies.length}-${i}`, { age: 44 + ((yearNow(state) + i) % 9), avoid: [b.governor.name, ...b.deputies.map((d) => d.name)], region: ['Ontario', 'Quebec', 'BC', 'Prairies', 'Atlantic'][(yearNow(state) + i) % 5], lang: (yearNow(state) + i) % 4 === 1 ? 'fr' : 'en' });
    if (pp.name === b.governor.name || b.deputies.some((d) => d.name === pp.name)) continue;
    b.deputies.push({ key: `boc_dep_${pp.name.replace(/\W+/g, '_').toLowerCase()}`, name: pp.name, role, born: pp.born, gender: pp.gender });
  }
  // the senior deputy is the longest-serving one
  b.deputies.sort((x, y) => (x.role === 'Senior Deputy Governor' ? -1 : y.role === 'Senior Deputy Governor' ? 1 : 0));
  if (b.deputies[0] && b.deputies[0].role !== 'Senior Deputy Governor' && !b.deputies.some((d) => d.role === 'Senior Deputy Governor')) b.deputies[0].role = 'Senior Deputy Governor';
}
/** Who could be the next Governor: the deputies, an economist from outside, and someone from the Street or a university. */
export function governorShortlist(state, world, b = B(state)) {
  refreshDeputies(state, world, b);
  const yr = yearNow(state);
  const out = b.deputies.filter((d) => ageNow(state, d.born) <= 62).slice(0, 2).map((d) => ({ id: d.key, name: d.name, born: d.born, gender: d.gender, from: d.role, note: `${d.role}: continuity, and the market knows ${d.gender === 'f' ? 'her' : 'him'}.` }));
  const outside = [['an economist', 'Chief economist of a chartered bank', 'The Street\'s choice: the bond market would cheer'], ['a professor', 'Professor of economics, Queen\'s University', 'An outsider with a reputation and no friends to repay']];
  outside.forEach(([what, from, note], i) => {
    const pp = eraPerson(state, world, `boc-out-${yr}-${i}`, { age: 50 + ((yr + i * 3) % 8), avoid: [b.governor.name, ...out.map((x) => x.name)], region: i ? 'Ontario' : ['Ontario', 'Quebec', 'BC'][yr % 3], lang: !i && yr % 3 === 1 ? 'fr' : 'en' });
    if (out.some((x) => x.name === pp.name) || pp.name === b.governor.name) return;
    out.push({ id: `boc_out_${yr}_${i}`, name: pp.name, born: pp.born, gender: pp.gender, from, note: `${from}: ${note}.`, what });
  });
  return out;
}
const govBy = (b) => (b.governor.id ? { id: b.governor.id } : { key: `boc_gov_${b.governor.name.replace(/\W+/g, '_').toLowerCase()}`, name: b.governor.name, role: 'Governor of the Bank of Canada' });
// New York's rate: the recalled series, then the generated one the economy model carries (econ.inputsAt)
const usRate = (state) => { const S = state.economy?.series; const v = S?.[S.length - 1]?.usFF; if (Number.isFinite(v)) return round(v, 2); const q = Math.max(0, state.economy?.q ?? 1); return WORLD_INPUTS.usFF[Math.min(q, WORLD_INPUTS.usFF.length - 1)]; };
/** The monthly payment on a mortgage of $50,000 over 25 years at a point above prime. */
export const mortgagePayment = (prime, principal = 50000) => { const r = (prime + 1) / 1200; return Math.round((principal * r) / (1 - Math.pow(1 + r, -300))); };

/** The Bank Rate as it was last announced, for whoever prints it: the economy's own figure moves between Thursdays. */
export const announcedRate = (state) => state.inst?.bank?.hist?.at(-1)?.rate ?? state.economy?.weekly?.bankRate ?? null;
/** Thursday's announcement for the week now open (once a week; the game's own figures, in quarter points). */
export function openBank(state, world) {
  const b = B(state);
  if (b.hist.some((h) => h.week === state.week) || !state.economy?.series?.length) return b;
  const w = indicatorsAt(state.economy, state.date);
  if (!b.hist.length) {
    // the Thursdays before the game began: the same figures, walked back to the quarter before
    const S = state.economy.series, cur = S[S.length - 1], prev = S[S.length - 2] || cur;
    for (let k = 6; k >= 1; k--) { const f = 1 - k / 7; const mix = (key) => prev[key] + (cur[key] - prev[key]) * f; b.hist.push({ week: state.week - k, rate: Math.round(mix('i') * 4) / 4, cad: round(mix('e'), 1), cpi: round(mix('pi'), 1), u: round(mix('u'), 1), move: 0, us: usRate(state), before: true }); }
  }
  const prev = b.hist[b.hist.length - 1];
  const r = Math.round(w.bankRate * 4) / 4;
  const move = round(r - prev.rate, 2);
  b.hist.push({ week: state.week, rate: r, cad: w.cad, cpi: w.cpi, u: w.unemployment, oil: w.oilWorldUsd, us: usRate(state), move, dCad: round(w.cad - prev.cad, 1), dCpi: round(w.cpi - prev.cpi, 1), dU: round(w.unemployment - prev.u, 1) });
  if (b.hist.length > 130) b.hist.splice(0, b.hist.length - 130);
  if (move) news(state, 'bank', `The Bank of Canada ${move > 0 ? 'raised' : 'lowered'} the Bank Rate to ${rate(r)} on Thursday, ${move > 0 ? 'up' : 'down'} ${round(Math.abs(move), 2)} of a point; the dollar is at ${w.cad} U.S. cents.`, { urgent: Math.abs(move) >= 0.5 });
  b.credibility = round(clamp(b.credibility + (b.credibility < 70 ? 0.5 : 0), 20, 90), 1);
  // the Governor's seven-year term: the government of the day renews it or names a successor (a minister who plays
  // decides it at the Bank; otherwise the cabinet does, on how the Bank and the government have got on)
  if (world && state.date >= b.governor.termEnd) settleTerm(state, world, b.credibility >= 45 ? 'renew' : 'replace', { byPlayer: false });
  else if (world && state.week % 52 === 0) refreshDeputies(state, world, b);
  return b;
}
function settleTerm(state, world, how, { byPlayer, pick = null }) {
  const b = B(state);
  const old = b.governor.name;
  const end = `${yearNow(state) + 7}${state.date.slice(4)}`;
  // a Governor past two terms, or who would serve beyond seventy, retires whatever anyone wants
  if (how === 'renew' && renewable(state, b)) { b.governor.termEnd = end; b.governor.terms = (b.governor.terms || 1) + 1; news(state, 'bank', `${old} has been appointed to a further seven-year term as Governor of the Bank of Canada.`); return b.governor; }
  const list = governorShortlist(state, world, b).filter((c) => c.name !== old);
  const next = (pick && list.find((c) => c.id === pick || c.name === pick)) || list[0];
  if (!next) { b.governor.termEnd = `${yearNow(state) + 1}${state.date.slice(4)}`; return b.governor; }   // never an empty office: an acting year
  const why = !renewable(state, b) && how === 'renew' ? ((b.governor.terms || 1) >= 2 ? ' after two terms' : ' at the end of his term, at the age the Bank\'s governors retire'.replace('his', pro(b).his)) : '';
  b.governor = { id: null, name: next.name, since: yearNow(state), termEnd: end, was: old, born: next.born, gender: next.gender || 'm', terms: 1, from: next.from };
  b.governors.push({ name: next.name, since: yearNow(state) });
  if (b.governors.length > 20) b.governors.splice(0, b.governors.length - 20);
  b.deputies = b.deputies.filter((d) => d.name !== next.name);
  refreshDeputies(state, world, b);
  b.credibility = clamp(b.credibility - (byPlayer ? 6 : 2), 20, 90);
  news(state, 'bank', `${next.name}, ${next.from ? next.from.replace(/^./, (c) => c.toLowerCase()) : 'of the Bank'}, has been named Governor of the Bank of Canada; ${old} leaves 234 Wellington Street${why || ' at the end of the term'}.`, { urgent: true });
  return b.governor;
}
const last = (state) => { const b = openBank(state); return b.hist[b.hist.length - 1]; };
/** After the economy is pushed from outside, this Thursday's record follows it. */
function refresh(state) {
  const b = B(state), h = b.hist[b.hist.length - 1], prev = b.hist[b.hist.length - 2];
  const w = state.economy?.weekly;
  if (!h || !w || h.week !== state.week) return;
  h.rate = Math.round(w.bankRate * 4) / 4; h.cad = w.cad;
  if (prev) { h.move = round(h.rate - prev.rate, 2); h.dCad = round(h.cad - prev.cad, 1); }
}
const liveRates = (state, world) => (world.issues || []).find((i) => i.id === 'inflation_rates' && issueLive(state, i)) || null;

// ------------------------------------------------------------------------------------------------ the threads
const OPEN_UP = [(c) => `The Bank Rate is raised to ${rate(c.h.rate)}, effective today.`, (c) => `Effective today the Bank of Canada has raised the Bank Rate by ${c.step}, to ${rate(c.h.rate)}.`, (c) => `The Bank has moved the Bank Rate up to ${rate(c.h.rate)} from ${rate(c.h.rate - c.h.move)}.`, (c) => `The Bank Rate goes to ${rate(c.h.rate)} this afternoon, an increase of ${c.step}.`];
const OPEN_DOWN = [(c) => `The Bank Rate is lowered to ${rate(c.h.rate)}, effective today.`, (c) => `Effective today the Bank of Canada has reduced the Bank Rate by ${c.step}, to ${rate(c.h.rate)}.`, (c) => `The Bank has brought the Bank Rate down to ${rate(c.h.rate)} from ${rate(c.h.rate - c.h.move)}.`, (c) => `The Bank Rate comes down ${c.step} this afternoon, to ${rate(c.h.rate)}.`];
const OPEN_HOLD = [(c) => `The Bank Rate remains at ${rate(c.h.rate)}.`, (c) => `The Bank of Canada has left the Bank Rate unchanged at ${rate(c.h.rate)} this week.`, (c) => `There is no change in the Bank Rate, which stands at ${rate(c.h.rate)}.`, (c) => `The Bank Rate stays where it was last Thursday, at ${rate(c.h.rate)}.`, (c) => `No announcement of a change accompanies this week's statement: the Bank Rate is ${rate(c.h.rate)}.`];
const WHY = {
  dollarWeak: [(c) => `The Canadian dollar closed at ${c.h.cad} U.S. cents, and a lower dollar is itself a source of rising prices: every cent it loses is paid for at the grocery store within the year.`, (c) => `With the dollar at ${c.h.cad} U.S. cents the Bank cannot be indifferent to the exchange rate; what Canadians import, they pay for in dollars worth less.`, (c) => `The exchange value of the dollar, ${c.h.cad} U.S. cents this afternoon, has been under pressure, and the Bank has leaned against it.`],
  usHigh: [(c) => `Short-term rates in the United States are near ${rate(c.h.us)}, and money moves across this border by telephone. Canada cannot hold its own rates far below New York's without watching its dollar go.`, (c) => `The Federal Reserve has rates in New York near ${rate(c.h.us)}. The Bank takes no pleasure in following them and less in the alternative.`, (c) => `Canadian rates have to be read beside American ones, now about ${rate(c.h.us)}; the spread is what holds the dollar where it is.`],
  pricesUp: [(c) => `Consumer prices are ${pct(c.h.cpi)} above a year ago and the rate of increase is not yet turning. The Bank's task is to see that the growth of money does not ratify it.`, (c) => `Inflation at ${pct(c.h.cpi)} is not a figure any central bank can live with, and the public is right to say so.`, (c) => `Prices are rising at ${pct(c.h.cpi)} a year. Until that figure is coming down and is seen to be, the cost of credit will reflect it.`],
  pricesEasing: [(c) => `The rise in consumer prices has eased to ${pct(c.h.cpi)} over twelve months. That is some way from where it must go, and it is the right direction.`, (c) => `At ${pct(c.h.cpi)}, inflation is lower than it was. The Bank would be foolish to declare victory and equally foolish to deny progress.`],
  jobs: [(c) => `The Bank is aware that ${pct(c.h.u)} of the labour force is without work, and that a high Bank Rate is felt first by the builder, the farmer and the family with a mortgage to renew.`, (c) => `Unemployment is ${pct(c.h.u)}. The Bank does not regard that as the price of anything; it regards inflation as its cause in the longer run.`, (c) => `No one at the Bank mistakes ${pct(c.h.u)} unemployment for success. The lasting remedy is a currency people can trust.`],
  steady: [(c) => `Conditions in the money market have been orderly, the dollar is at ${c.h.cad} U.S. cents, and the Bank sees no reason this week to do other than hold its course.`, (c) => `The growth of the money supply is inside the Bank's target range and the exchange market has been calm at about ${c.h.cad} U.S. cents.`, (c) => `With the dollar steady near ${c.h.cad} U.S. cents and credit growing within the range the Bank has set, there is nothing this Thursday to add.`],
};
const CLOSE = ['The Bank will continue to be guided by the growth of the money supply and not by the calendar of anyone\'s convenience.', 'Monetary policy cannot do everything. It can do one thing, and the Bank intends to keep doing it.', 'The Bank will report again next Thursday.', 'The Governor is at the disposal of the Standing Committee on Finance, Trade and Economic Affairs, as always.', 'The Bank repeats that the gradual reduction of money growth remains its policy, and that the word gradual was chosen with care.', 'Those who ask the Bank to wait for a better moment should say when, in the last ten years, that moment was.', 'It is not for the Bank to say what governments should spend. It is for the Bank to say what follows when they borrow.'];
const stepWord = (m) => ({ 0.25: 'a quarter of a point', 0.5: 'half a point', 0.75: 'three quarters of a point', 1: 'a full point' }[round(Math.abs(m), 2)] || `${round(Math.abs(m), 2)} points`);
function reasons(h) {
  const out = [];
  if (h.cad < 85 || (h.dCad || 0) <= -0.3) out.push('dollarWeak');
  if (h.us > h.rate + 0.3) out.push('usHigh');
  if ((h.dCpi || 0) < -0.05) out.push('pricesEasing'); else if (h.cpi >= 8.5) out.push('pricesUp');
  if (h.u >= 8 || (h.dU || 0) >= 0.1 || h.move > 0) out.push('jobs');
  if (!out.length || (h.move === 0 && out.length < 2)) out.push('steady');
  return out;
}
/** The Governor's statement for one Thursday, from that week's record. */
export function governorStatement(state, h) {
  const r = fixedRng(state, 'boc-st', h.week);
  const c = { h, step: stepWord(h.move) };
  const open = (h.move > 0 ? OPEN_UP : h.move < 0 ? OPEN_DOWN : OPEN_HOLD);
  const why = reasons(h).slice(0, 3).map((k, i) => WHY[k][(h.week + i * 2 + r.int(0, 5)) % WHY[k].length](c));
  return [`${dayOf(h.week, 3)}. ${open[(h.week + r.int(0, 3)) % open.length](c)}`, ...why, CLOSE[(h.week * 3 + r.int(0, 1)) % CLOSE.length]];
}
const STREET_UP = [(c) => `The Street had ${stepWord(c.h.move)} in the price by Tuesday. What it had not priced is that the statement reads like a ${c.man || 'man'} who expects to do it again. Prime goes to ${rate(c.prime)} at the chartered banks by Monday, and a ${money(50000)} mortgage now costs ${money(c.pay)} a month.`, (c) => `Bonds sold off on the announcement and came half-way back. At ${rate(c.h.rate)} the Bank is ${c.h.rate >= c.h.us ? 'above' : 'still below'} New York, and that spread is the whole story: my desk thinks the next move is ${c.h.rate >= c.h.us ? 'a pause' : 'up again'}.`, (c) => `Every builder who rings me asks when it ends. With prices at ${pct(c.h.cpi)} and the dollar at ${c.h.cad} cents, the honest answer is not this quarter. The five-year mortgage is the number to watch, and it is going to ${rate(c.prime + 1)}.`];
const STREET_DOWN = [(c) => `A cut of ${stepWord(c.h.move)}, and the dollar held at ${c.h.cad} cents: that is the test passed. If it holds through next Thursday the banks will take prime to ${rate(c.prime)}, and somebody in this country may build a house.`, (c) => `The Bank blinked, or the Americans did; it comes to the same thing for a family renewing at ${rate(c.prime + 1)}. On a ${money(50000)} mortgage the payment falls to ${money(c.pay)} a month.`, (c) => `Do not read a turn into one Thursday. Prices are still rising ${pct(c.h.cpi)} a year. What the cut says is that the Bank thinks the dollar can stand it at ${c.h.cad} cents.`];
const STREET_HOLD = [(c) => `No change, and no surprise. The statement is the news: read the paragraph about ${c.h.cad < 85 ? 'the dollar' : c.h.cpi >= 9 ? 'prices' : 'the money supply'} twice. Prime stays at ${rate(c.prime)}.`, (c) => `A quiet Thursday. At ${rate(c.h.rate)} against ${rate(c.h.us)} in New York, the Bank has ${c.h.rate >= c.h.us ? 'room it has not had for some time' : 'no room at all'}; the next move depends on Washington more than on Wellington Street.`, (c) => `Unchanged at ${rate(c.h.rate)}. My clients have stopped asking when rates come down and started asking how long they can carry inventory at ${rate(c.prime)}. The answer is in the unemployment figure, which is ${pct(c.h.u)}.`, (c) => `The auction went quietly and so did the announcement. A ${money(50000)} mortgage still costs ${money(c.pay)} a month, which is ${money(Math.abs(c.pay - c.pay0))} ${c.pay >= c.pay0 ? 'more' : 'less'} than it would cost at a prime of ten and a quarter.`];
const FX = [(c) => `The dollar closed at ${c.h.cad} U.S. cents${c.h.dCad ? `, ${c.h.dCad > 0 ? 'up' : 'down'} ${Math.abs(c.h.dCad)} on the week` : ', unchanged on the week'}. ${c.h.dCad < 0 ? 'The selling came out of New York after lunch, and the Bank was in the market: you can always tell, because the bids appear from nowhere at the round number.' : c.h.dCad > 0 ? 'Commercial buying, mostly; the Bank let it run and took the chance to rebuild reserves.' : 'Two-way business and thin. The Bank was not seen.'}`, (c) => `${c.h.cad} cents at the close. ${c.h.cad < 84 ? 'Under eighty-four the telephone calls come from Ottawa, not just from clients.' : c.h.cad > 87 ? 'Above eighty-seven the exporters start to ring, and they are not ringing to say thank you.' : 'In this range nobody rings anybody.'} World oil at ${money(c.h.oil || 20)} U.S. a barrel is doing the currency no harm.`, (c) => `For the tourists: a U.S. dollar costs $${(100 / c.h.cad).toFixed(2)} Canadian. For the trade: ${c.h.cad} bid, the spread to New York ${round(c.h.rate - c.h.us, 2)} points ${c.h.rate >= c.h.us ? 'in our favour' : 'against us'}, and nobody willing to be long Canada over a weekend ${c.minority ? 'with a minority government counting votes' : 'on a hunch'}.`];
function weekThread(state, world, h, fa) {
  const r = fixedRng(state, 'boc-th', h.week);
  const b = B(state);
  const c = { man: pro(b).man, h, prime: round(h.rate + 1.25, 2), pay: mortgagePayment(h.rate + 1.25), pay0: mortgagePayment(10.25), minority: fa.minority };
  const st = STREET[(h.week + r.int(0, 1)) % STREET.length];
  const pool = h.move > 0 ? STREET_UP : h.move < 0 ? STREET_DOWN : STREET_HOLD;
  const crit = criticOf(state, world, 2);
  const fin = ministerBy(state, world, 'Finance', 'Office of the Minister of Finance');
  const posts = [
    { by: govBy(b), day: 3, time: '14:00', kind: 'release', from: 'Bank of Canada, Ottawa', paras: governorStatement(state, h) },
    { by: st, day: 3, time: '16:30', paras: [pool[(h.week + r.int(0, 2)) % pool.length](c)] },
    { by: DEALER, day: 4, time: '09:10', paras: [FX[(h.week + r.int(0, 1)) % FX.length](c)] },
  ];
  if (crit) posts.push({ by: { id: crit }, day: 4, time: '11:00', paras: [[`${rate(h.rate)} at the Bank means ${rate(c.prime + 1)} on a mortgage, and ${money(c.pay)} a month on a ${money(50000)} house. The Governor answers to nobody's constituents. The Minister of Finance does, and the minister has said nothing.`, `The government ${fa.gov === 'PC' ? 'campaigned on mortgage relief and has delivered' : 'promised action on the cost of living and has delivered'} a Bank Rate of ${rate(h.rate)}. Unemployment is ${pct(h.u)}. I would like the minister to tell the House which of those two numbers is the policy.`, `I do not blame the Governor for the weather. I blame a government that has left him to fight inflation of ${pct(h.cpi)} alone, with interest rates as the only tool in the box.`, `When the Bank Rate ${h.move > 0 ? 'goes up' : h.move < 0 ? 'comes down a quarter after going up three' : 'sits at ' + rate(h.rate)}, the people who pay are farmers at seeding, builders in October and anyone renewing a mortgage this month. We will put their case in the House ${fa.sitting ? 'tomorrow' : 'the day it meets'}.`][(h.week + r.int(0, 1)) % 4]] });
  posts.push({ by: fin, day: 4, time: '11:40', paras: [[`The Bank of Canada is independent and this government intends to keep it so. The best help Ottawa can give the Governor is to borrow less, and ${fa.minority ? 'if this House allows it, ' : ''}that is what the government will do.`, `Nobody in this government welcomes a Bank Rate of ${rate(h.rate)}. The remedy is not to shout at the Bank; it is to bring inflation down from ${pct(h.cpi)}, and that is the purpose of everything in the fiscal plan.`, `I spoke with the Governor this week, as I do every week. He told me what he will tell the committee: rates follow inflation and the American market, in that order. The government's job is the first of those.`, `The honourable member wants lower rates, a firmer dollar and more spending, all by next Thursday. I will take advice on interest rates from many people; not from someone who will not choose among those three.`][(h.week * 3 + r.int(0, 1)) % 4]] });
  if (isFirstWeekOfMonth(h.week)) posts.push({ by: STATCAN, day: 4, time: '08:30', kind: 'system', paras: [`Statistics Canada, ${monthName(h.week)} ${yearOf(h.week)}: the consumer price index stands ${pct(h.cpi)} above its level of twelve months ago${h.dCpi ? ` (${h.dCpi > 0 ? 'up' : 'down'} ${Math.abs(h.dCpi)} from the last reading)` : ''}; the seasonally adjusted unemployment rate is ${pct(h.u)}. The Bank Rate is ${rate(h.rate)}; the chartered banks' prime lending rate is ${rate(c.prime)}.`] });
  const title = h.move > 0 ? `Thursday: the Bank Rate goes up to ${rate(h.rate)}` : h.move < 0 ? `Thursday: the Bank Rate comes down to ${rate(h.rate)}` : `Thursday: the Bank Rate holds at ${rate(h.rate)}`;
  return { id: `boc-w${h.week}`, title: `${title} (${dayOf(h.week, 3).replace(/^Thursday, /, '')})`, week: h.week, by: govBy(b), tags: h.move ? ['Breaking'] : [], posts };
}
function reference(state, world, fa) {
  const b = B(state), h = b.hist[b.hist.length - 1];
  const prime = round(h.rate + 1.25, 2);
  const moves = b.hist.filter((x) => !x.before && x.move).slice(-4).reverse();
  return { id: 'boc-ref', title: 'The Bank at a glance: the Bank Rate, the dollar, prices and jobs', week: state.week, sticky: true, locked: true, tags: [], by: BANK, posts: [{ by: BANK, day: 0, time: '09:00', paras: [
    `The Bank of Canada stands at 234 Wellington Street, across from the Confederation Building. Its Governor, ${b.governor.name} (appointed ${b.governor.since}; the present term runs to ${MONTHS_LONG(b.governor.termEnd)}), answers to Parliament through the Minister of Finance but sets the Bank Rate himself. The Bank Rate is what the Bank charges the chartered banks; they set their prime rate about a point and a quarter above it, and mortgages follow within the week. It is announced on Thursday afternoons.`,
    `This week: the Bank Rate is ${rate(h.rate)}${h.move ? `, ${h.move > 0 ? 'up' : 'down'} ${stepWord(h.move)} on Thursday` : ', unchanged on Thursday'}; prime is ${rate(prime)}; the dollar is worth ${h.cad} U.S. cents; consumer prices are ${pct(h.cpi)} higher than a year ago; ${pct(h.u)} of the labour force is out of work. A ${money(50000)} mortgage over twenty-five years costs about ${money(mortgagePayment(prime))} a month. Rates in New York are near ${rate(h.us)}.`,
    moves.length ? `The last moves: ${moves.map((x) => `${dayOf(x.week, 3).replace(/^Thursday, /, '')}, ${x.move > 0 ? 'up' : 'down'} to ${rate(x.rate)}`).join('; ')}.` : 'The Bank Rate has not moved since the game\'s first Thursday.',
    `How the Bank and the government get on: ${b.credibility >= 65 ? 'correctly. The Minister of Finance and the Governor meet on Fridays, and neither tells the other his business in public.' : b.credibility >= 45 ? 'coolly. The market has noticed ministers talking about interest rates, and prices that talk into the dollar.' : 'badly, and the exchange market knows it: every remark from a minister about the Bank now costs the dollar something.'}${b.directive ? ` A directive under the Bank Act was issued in the week of ${dayOf(b.directive, 0).replace(/^Monday, /, '')}, the first in the Bank's history.` : ''}`,
  ], fig: { kind: 'bank', hist: b.hist.slice(-26).map((x) => ({ week: x.week, rate: x.rate, cad: x.cad, cpi: x.cpi, u: x.u })), now: { rate: h.rate, prime, cad: h.cad, cpi: h.cpi, u: h.u, us: h.us, move: h.move, payment: mortgagePayment(prime) }, governor: b.governor.name } }] };
}
const MONTHS_LONG = (iso) => `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;

// ------------------------------------------------------------------------------------------------ what you can do
const A = (id, label, hours, attr, note, extra = {}) => ({ id, label, hours, attr, note, ...extra });
function actsFor(state, world, R) {
  const h = last(state), b = B(state);
  const sitting = isSitting(world, state.week) && !state.flags?.campaign;
  const out = [];
  const moveWord = h.move > 0 ? 'the increase' : h.move < 0 ? 'the cut' : 'Thursday\'s statement';
  if (R.fin) {
    out.push(A('bank_consult', 'Sit down with the Governor on Friday', 2, 'policy', `The regular meeting of the Minister of Finance and the Governor. You hear where the Bank thinks rates, prices and the dollar are heading before anyone else does. Nothing leaves the room.`));
    out.push(A('bank_lean', 'Lean on the Governor', 2, 'backroom', `Ask for easier money. A quiet word may work or may leak; a public quarrel moves the dollar, not the rate; a directive under the Bank Act gets the cut and costs you the Governor.`, { opts: [{ id: 'private', label: 'A private word', note: `${pro(b).He} may shade the rate down half a point, or decline. Either way it may leak.` }, { id: 'public', label: 'Say it in public', note: 'Popular with borrowers and the party. The dollar and business confidence fall; the rate does not.' }, ...(b.directive ? [] : [{ id: 'directive', label: 'Issue a directive', note: 'The rate comes down a full point by order. The Governor resigns; the dollar, confidence and your government\'s standing all pay.' }])] }));
    if (state.date >= addDays(b.governor.termEnd, -70)) {
      const can = renewable(state, b);
      const list = governorShortlist(state, world, b).filter((c) => c.name !== b.governor.name);
      out.push(A('bank_term', 'Decide the Governor\'s next term', 2, 'backroom', `${b.governor.name}'s term ends on ${MONTHS_LONG(b.governor.termEnd)}. ${can ? 'Renew it, or name a successor.' : `${surname(b.governor.name)} ${(b.governor.terms || 1) >= 2 ? 'has served two terms' : 'would serve past seventy'} and goes: name the successor.`}`, { opts: [...(can ? [{ id: 'renew', label: `Renew ${surname(b.governor.name)}`, note: 'Continuity: the market shrugs, and so does the Bank.' }] : []), ...list.map((c) => ({ id: c.id, label: `Name ${c.name}`, note: c.note }))] }));
    }
    return out;
  }
  if (R.cabinet) {
    out.push(A('bank_cabinet', 'Raise the Bank Rate at cabinet', 2, 'backroom', 'Speak up on interest rates at the cabinet table.', { opts: [{ id: 'back', label: 'Back the Minister of Finance', note: 'Solidarity: the leader and the minister remember it.' }, { id: 'relief', label: 'Ask for relief for borrowers', note: 'Your caucus colleagues cheer; the Minister of Finance does not.' }] }));
    out.push(A('bank_home', 'Explain the rate at home', 2, 'retail', 'A coffee-row afternoon on why rates are where they are and what the government is doing. Lifts you at home if you carry it off.'));
    return out;
  }
  if (R.media) {
    out.push(A('bank_lockup', 'File from the Thursday lock-up', 3, 'media', `The Bank's reading room at two o'clock, the statement under embargo, the telephones at two-thirty. Choose your lead on ${moveWord}.`, { opts: [{ id: 'straight', label: 'The news', note: 'The rate, the dollar, the reaction: a clean front-page story.' }, { id: 'kitchen', label: 'The kitchen table', note: 'What it costs a family with a mortgage: readers remember it.' }, { id: 'politics', label: 'Who wears it', note: 'The minister, the critic and the count in the House: the Gallery reads it.' }] }));
    out.push(A('bank_background', 'Lunch with a deputy governor, on background', 2, 'backroom', 'Not for attribution. You come away knowing which way the Bank is leaning, and the Bank knows your name.'));
    return out;
  }
  if (R.sits) out.push(A('bank_committee', R.pos === 'senator' ? 'Question the Governor at the Senate Banking committee' : 'Question the Governor at the Finance committee', 3, 'policy', sitting ? `${b.governor.name} is a witness this week. Pick your line of questioning; the Gallery covers the exchange and the file is yours afterwards.` : 'The Governor appears when Parliament sits.', { why: sitting ? null : 'The committee meets when Parliament sits.', opts: [{ id: 'jobs', label: 'Jobs and mortgages', note: 'Speak for the people paying the rate.' }, { id: 'dollar', label: 'The dollar and New York', note: 'Technical, and the Street notices.' }, { id: 'independence', label: 'The Bank\'s independence', note: 'Ask who really decides: the Governor or the minister.' }] }));
  if (R.pos === 'union') {
    out.push(A('bank_members', 'Speak for your members on the rate', 2, 'oratory', `A statement from the union on ${moveWord}: what ${rate(h.rate)} does to jobs and to the people who hold them.`, { opts: [{ id: 'jobs', label: 'Jobs first', note: 'Unemployment is the scandal; your members agree.' }, { id: 'wages', label: 'Wages are not the cause', note: 'Answer the Governor on wage settlements; the press picks it up.' }] }));
    out.push(A('bank_picket', 'Picket 234 Wellington', 4, 'organization', 'Placards on the sidewalk outside the Bank on Thursday afternoon, in time for the cameras.'));
    return out;
  }
  if (R.pos === 'business') {
    out.push(A('bank_members', 'Tell your members what the rate means', 2, 'policy', `A bulletin to the membership on ${moveWord}: inventory, credit lines and what to expect next.`, { opts: [{ id: 'credit', label: 'The cost of credit', note: 'The small firms in your membership are hurting; say so.' }, { id: 'sound', label: 'Sound money', note: 'Back the Governor: inflation is the enemy.' }] }));
    out.push(A('bank_brief', 'Take a brief to the Governor', 3, 'backroom', 'Half an hour at 234 Wellington with your figures on orders, payrolls and credit. The Bank listens to people who meet payrolls.'));
    return out;
  }
  if (R.pos === 'lobbyist') {
    out.push(A('bank_tealeaves', 'Read the tea leaves for a client', 3, 'policy', 'Thursday\'s statement, parsed line by line, with your own reading of where rates go next. Clients pay for this.'));
    out.push(A('bank_brief', 'Take a client\'s brief to the Bank', 3, 'backroom', 'The trust companies, the builders or the car dealers: their figures, in front of a deputy governor.'));
    return out;
  }
  out.push(A('bank_respond', R.pos === 'staffer' ? 'Draft the party\'s line on the rate' : 'Respond to Thursday\'s rate', 1, 'media', `A statement on ${moveWord}, for the wire and the weeklies.`, { opts: R.gov ? [{ id: 'back', label: 'Back the Bank and the minister', note: 'On the government\'s line.' }, { id: 'relief', label: 'Call for relief for borrowers', note: 'Popular at home; the whip notices you are ahead of the government.' }] : [{ id: 'blame', label: 'Blame the government', note: 'The opposition\'s line: the minister has left the Bank to do it alone.' }, { id: 'relief', label: 'Call for relief for borrowers', note: 'A proposal, not just a complaint.' }, { id: 'back', label: 'Back the Bank\'s independence', note: 'Statesmanlike; your own side would rather you attacked.' }] }));
  if (R.pos === 'mla' || R.pos === 'mayor') out.push(A('bank_local', R.pos === 'mayor' ? 'Put the cost to the town on the record' : 'Raise the rate in the legislature', 2, 'oratory', R.pos === 'mayor' ? 'A council resolution on what the Bank Rate adds to the town\'s borrowing for the arena and the sewers.' : 'A member\'s statement on what the rate is doing to farms, builders and small business in the province.'));
  else if (!R.sits) out.push(A('bank_leaflet', R.pos === 'staffer' ? 'Write the note on the rate for your principal' : 'Turn Thursday\'s rate into a doorstep leaflet', 2, R.pos === 'staffer' ? 'policy' : 'organization', R.pos === 'staffer' ? 'Two pages: what moved, why, and what to say when asked.' : 'One sheet: the rate, the payment on a mortgage, and who is to blame or to thank.'));
  else out.push(A('bank_home', 'Explain the rate at home', 2, 'retail', 'A coffee-row afternoon on what the Bank did and what you are doing about it.'));
  return out;
}
const addDays = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);
const readAhead = (state, h) => { const o = outlook(state); if (!o) return 'The staff projection was not on the table.'; const d = o.bankRate - h.rate; return `The staff projection, which does not leave the building: the Bank Rate ${Math.abs(d) < 0.2 ? `about where it is, near ${rate(Math.round(o.bankRate * 4) / 4)},` : `${d > 0 ? 'higher' : 'lower'}, near ${rate(Math.round(o.bankRate * 4) / 4)},`} by the next quarter; inflation at ${pct(o.cpi)}; unemployment at ${pct(o.unemployment)}; the dollar near ${o.cad} U.S. cents.`; };

export function actBank(state, world, id, arg = null) {
  const R = roleOf(state, world);
  const a = actsFor(state, world, R).find((x) => x.id === id);
  if (!a) return { ok: false, error: 'Not something your position does at the Bank.' };
  if (a.why) return { ok: false, error: a.why };
  const no = blocked(state, a);
  if (no) return { ok: false, error: no };
  const opt = a.opts ? a.opts.find((o) => o.id === arg) || a.opts[0] : null;
  const b = B(state), h = last(state), fa = facts(state, world), p = state.player;
  const G = b.governor.name, Gs = surname(G), P0 = pro(b);
  spend(state, a);
  const { rng, band, mult } = roll(state, `${id}_${opt?.id || ''}`, a.attr);
  const live = liveRates(state, world);
  const fin = ministerNow(state, world, 'Finance');
  const finName = fin && fin.npcId !== p.id ? fin.name : 'the Minister of Finance';
  const pick = (k, pool) => fresh(state, rng, `bank.${id}.${k}`, pool);
  const good = band !== 'rough';
  let fx = [], text = '', what = '', extra = [], isPrivate = false;
  const issue = (party, amt) => { if (!live) return; const d = moveIssue(state, 'inflation_rates', party, amt); if (d) extra.push(`trust in the ${PARTY_PLURAL[party] || party} on inflation and interest rates ${d > 0 ? 'up' : 'down'} ${Math.abs(d)}`); };
  switch (id) {
    case 'bank_consult': {
      isPrivate = true;
      fx = applyFx(state, world, { 'file.finance': 2, 'leader.competence': R.pm ? 0 : 0.8 }, Math.max(mult, 0.5), 'The Friday meeting with the Governor');
      text = `${pick('open', [`Friday, four o'clock, the Governor's office on the fifth floor of 234 Wellington: tea, no officials, and the week's charts on the table.`, `${Gs} came to you this time, by the side door of the Confederation Building, with one folder.`, `You and ${Gs} walked the length of the Bank's atrium before either of you said anything that mattered.`])} ${readAhead(state, h)} ${good ? pick('good', [`You asked what would change it, and ${Gs} said: New York, and the deficit, in that order.`, `${Gs} said the thing ${P0.he} would deny saying: that the Bank can live with this government's borrowing for two more quarters, not four.`, `${P0.He} asked for nothing but warning before the budget, and you gave your word.`]) : pick('rough', [`You pressed him on timing and he closed the folder. The projection you heard; the reasoning you will read in the annual report.`, `It was a correct meeting. ${Gs} told you what the charts said and nothing of what ${P0.he} thinks.`])} ${movedLine(fx)}`;
      what = `met the Governor of the Bank of Canada, ${G}, for the Friday meeting`;
      break;
    }
    case 'bank_lean': {
      const how = opt.id;
      b.leans.push({ week: state.week, how });
      if (how === 'private') {
        const chance = clamp(0.35 + ((p.attrs?.backroom ?? 3) - 3) * 0.06 + (b.credibility - 70) / 200, 0.1, 0.75);
        const yes = rng.next() < chance, leak = rng.next() < 0.28;
        b.credibility = clamp(b.credibility - (leak ? 8 : 3), 20, 90);
        if (yes) { nudgeEconomy(state, 'i', -0.5, 2); nudgeEconomy(state, 'e', -0.3, 1); }
        if (leak) { nudgeEconomy(state, 'e', -0.3, 1); news(state, 'bank', `Reports from Bay Street say the ${R.pm ? 'Prime Minister' : 'Minister of Finance'} asked the Governor privately for a lower Bank Rate; the dollar slipped on the story.`, { urgent: true }); addDriver(state, { party: fa.gov, amount: -0.15, label: 'leaning on the Bank', decayWeeks: 5, source: 'bank' }); }
        fx = applyFx(state, world, leak ? { press: -1, 'groups.business': -0.8 } : { 'file.finance': 0.5 }, 1, 'A private word with the Governor');
        text = `You asked ${Gs} for room: half a point, for the people renewing mortgages this autumn, and you asked it with nobody else in the room. ${yes ? `He did not say yes. He said the money market might find the Bank a little less in evidence over the next few Thursdays, and you both knew what had been agreed. The Bank Rate will run about half a point lower than it would have for the next two quarters; the dollar gives up a little for it.` : `He heard you out and declined. "Minister, if I shade the rate because you asked, I must do it every time you ask, and then you may as well set it yourself." The rate stays where the Bank puts it.`} ${leak ? 'By Tuesday a version of the conversation was on the bond desks, and by Wednesday in the papers: somebody at the Bank, or somebody in your own office, talked. The dollar lost a third of a cent on it.' : 'Nothing of it has reached the Street.'} ${movedLine(fx, [yes ? 'the Bank Rate about half a point lower for two quarters' : null, leak ? 'the dollar down about a third of a cent' : null, leak ? 'the government down a little in the polls' : null])}`;
        isPrivate = !leak;
      } else if (how === 'public') {
        b.credibility = clamp(b.credibility - 10, 20, 90);
        nudgeEconomy(state, 'e', -0.7, 1); nudgeEconomy(state, 'conf', -2, 1);
        addDriver(state, { party: fa.gov, amount: -0.3, label: 'a quarrel with the Bank', decayWeeks: 6, source: 'bank' });
        fx = applyFx(state, world, { partyBase: 1, 'groups.labour': 0.5, 'groups.business': -1, press: -0.5, profile: 1 }, 1, 'Said in public that rates are too high');
        issue(fa.gov, 0.3);
        text = `You said it where it would be heard: ${rate(h.rate)} is too high, the Bank has done enough, and ${Gs} should say when it ends. ${pick('pub', ['The clip led both newscasts.', 'It was the first question in every scrum for three days.', 'Open-line radio from Halifax to Kamloops agreed with you for an afternoon.'])} The Governor's reply was one sentence long, issued at five o'clock: the Bank Rate is set by the Bank. The rate has not moved. The dollar has: seven tenths of a cent, as traders priced in a government at odds with its own central bank, and the business surveys will show it next quarter. ${movedLine(fx, ['the dollar down about 0.7 of a cent', 'business confidence down', 'the government down a little in the polls', ...extra])}`;
        extra = [];
      } else {
        b.directive = state.week; b.credibility = 40;
        const old = b.governor.name;
        const nx = governorShortlist(state, world, b).find((c) => c.name !== old) || { name: SENIOR.name, born: 1930, gender: 'm' };
        b.governor = { id: null, name: nx.name, since: yearNow(state), termEnd: `${yearNow(state) + 7}${state.date.slice(4)}`, was: old, born: nx.born, gender: nx.gender || 'm', terms: 1, from: nx.from };
        b.governors.push({ name: nx.name, since: yearNow(state) });
        refreshDeputies(state, world, b);
        nudgeEconomy(state, 'i', -1, 3); nudgeEconomy(state, 'e', -1.5, 2); nudgeEconomy(state, 'conf', -5, 2);
        addDriver(state, { party: fa.gov, amount: -0.8, label: 'forced out the Governor', decayWeeks: 12, source: 'bank' });
        fx = applyFx(state, world, { press: -3, 'groups.business': -3, 'groups.labour': 1.5, profile: 3, partyBase: 1 }, 1, 'A directive to the Bank of Canada');
        issue(fa.gov, 0.6);
        news(state, 'bank', `The government has issued a written directive to the Bank of Canada under the Bank Act, ordering the Bank Rate down a full point. ${old} has resigned as Governor; ${nx.name} succeeds. The dollar fell a cent and a half.`, { urgent: true });
        text = `The directive went to the Governor in Council on Tuesday and was tabled on Wednesday: specific, in writing, as the Bank Act has allowed since the Coyne affair and as no government had ever dared. The Bank Rate comes down a full point, by order. ${old} read it standing, said that the Act left ${P0.him} one honourable course, and took it; ${P0.his} letter of resignation was on the wire within the hour. ${SENIOR.name}, the Senior Deputy Governor, is Governor now. The dollar lost a cent and a half before the Bank's own dealers steadied it; the bond market wants a higher yield to hold anything Canadian; and every editorial page in the country has the same subject. Borrowers will feel the cut within the month, and nobody will forget who gave it to them or how. ${movedLine(fx, ['the Bank Rate a full point lower for three quarters', 'the dollar down about a cent and a half', 'business confidence down sharply', 'the government down in the polls', ...extra])}`;
        extra = [];
      }
      what = how === 'directive' ? `issued a directive to the Bank of Canada ordering the Bank Rate down; the Governor resigned` : how === 'public' ? `said in public that the Bank Rate of ${rate(h.rate)} is too high and the Governor should say when it ends` : `asked the Governor privately for a lower Bank Rate`;
      refresh(state);
      const r2 = tell(state, world, { id, board: 'bank', label: `${a.label}: ${opt.label.toLowerCase()}`, band: how === 'directive' ? 'fine' : band, text, fx, what, isPrivate, topic: 'the Bank Rate' });
      return { ...r2, option: how };
    }
    case 'bank_term': {
      const was = { ...b.governor }, P0 = pro(b);
      const gv = settleTerm(state, world, opt.id === 'renew' ? 'renew' : 'replace', { byPlayer: true, pick: opt.id });
      const kept = gv.name === was.name;
      fx = applyFx(state, world, kept ? { 'groups.business': 0.5, press: 0.3 } : { profile: 1, 'groups.business': -0.5 }, 1, 'The Governor\'s term');
      const P1 = pro(b);
      text = kept ? `You signed the recommendation on Thursday: ${G} for seven more years. The announcement took four lines and moved nothing, which was the point. ${movedLine(fx)}` : `You told ${Gs} yourself, in ${P0.his} own office, that the government would not be asking ${P0.him} to stay. ${gv.name} comes to the fifth floor from ${gv.from ? gv.from.replace(/^./, (c) => c.toLowerCase()) : 'the Bank'}; the Street spent the week reading everything ${P1.he} has ever said in public, and the dollar waited to be introduced. ${movedLine(fx)}`;
      what = kept ? `renewed ${G} as Governor of the Bank of Canada` : `named ${gv.name} Governor of the Bank of Canada in place of ${G}`;
      break;
    }
    case 'bank_cabinet': {
      isPrivate = true;
      fx = applyFx(state, world, opt.id === 'back' ? { 'leader.loyalty': 1, 'leader.competence': 0.5 } : { caucus: 1.2, 'leader.loyalty': -0.8 }, Math.max(mult, 0.5), 'Spoke on interest rates at cabinet');
      text = opt.id === 'back' ? `Thursday's cabinet, item four. When two colleagues began on the Bank Rate you said what ${finName} could not say for himself: that a government seen to quarrel with ${Gs} pays for it in the dollar by Monday. ${good ? 'The Prime Minister moved to the next item, which is how a point is won in that room.' : 'It was true, and it was heard as a lecture.'} ${movedLine(fx)}` : `Thursday's cabinet, item four. You said that ${rate(h.rate)} is being paid in your province by people who voted for this government, and that "the Bank is independent" is not an answer you can take home. ${good ? `Three ministers nodded. ${finName} wrote something down and did not look up.` : `${finName} asked which program you would cut to pay for relief, and you did not have one ready.`} ${movedLine(fx)}`;
      what = `spoke on the Bank Rate at cabinet`;
      break;
    }
    case 'bank_home': case 'bank_local': case 'bank_leaflet': {
      const base = id === 'bank_local' ? (R.pos === 'mayor' ? { local: 2, profile: 0.5 } : { [`prov.${world.ridingById?.[p.ridingId]?.prov || 'ON'}`]: 2, profile: 0.8, press: 0.5 }) : id === 'bank_leaflet' ? (R.pos === 'staffer' ? { caucus: 1.2, 'file.finance': 1.5 } : { local: 1.2, partyBase: 1, association: 0.8 }) : { local: 1.5, 'groups.business': 0.3 };
      fx = applyFx(state, world, base, mult, a.label);
      issue(p.party, (R.gov ? 0.1 : 0.2) * mult);
      const pay = mortgagePayment(h.rate + 1.25);
      text = id === 'bank_local'
        ? (R.pos === 'mayor' ? `Council chamber, Monday night. Your resolution put a figure on it: at ${rate(h.rate + 1.25)} prime, the debenture for the arena and the sewer extension costs the town ${money(Math.round(h.rate * 4200))} a year more than it did when council approved them. ${good ? 'It carried without a recorded vote, and the weekly ran the figure in its headline.' : 'Two councillors called it grandstanding and one asked what a town council was doing debating the Bank of Canada.'} ${movedLine(fx, extra)}` : `In the legislature on Tuesday you used your member's statement on one number: ${rate(h.rate)} at the Bank of Canada, and what it is doing to ${pick('who', ['the builders who have laid off their crews', 'the farmers carrying operating loans into seeding', 'the car dealers with a lot full of stock they are paying interest on'])}. ${good ? 'The capital press ran it; the Treasurer was asked about it in the corridor.' : 'The Speaker cut you off at ninety seconds and the gallery was nearly empty.'} ${movedLine(fx, extra)}`)
        : id === 'bank_leaflet'
          ? (R.pos === 'staffer' ? `Two pages, on your principal's desk by eight on Friday: the Bank Rate at ${rate(h.rate)}, the dollar at ${h.cad} cents, what the Governor's statement said between its lines, and three answers for the scrum. ${good ? 'They were used word for word, and you heard your own sentence on the radio.' : 'It came back with a question mark beside the second page; somebody else\'s line was used.'} ${movedLine(fx, extra)}` : `One sheet, both sides: ${rate(h.rate)} at the Bank, ${money(pay)} a month on a ${money(50000)} mortgage, and ${R.gov ? 'what the government is doing to bring it down' : 'who has been in charge while it happened'}. ${pick('leaf', ['The association ran off two thousand on the Gestetner in the church basement.', 'A printer who owes the party a favour did three thousand overnight.', 'The volunteers had them folded by Saturday noon.'])} ${good ? 'People read it at the door, which is rarer than it sounds.' : 'Half of them went out in the rain, and the ink ran.'} ${movedLine(fx, extra)}`)
          : `${pick('where', ['The back table of the coffee shop on the main street', 'The Legion on Friday afternoon', 'The curling club lounge', 'The Co-op coffee counter'])}, two hours, and one subject: a Bank Rate of ${rate(h.rate)}. You brought the arithmetic (${money(pay)} a month on a ${money(50000)} mortgage) and ${R.gov ? 'the government\'s answer: borrow less, and the rate follows' : 'the question the government has not answered'}. ${good ? pick('good', ['A man who renews in March shook your hand on the way out.', 'They argued with you, which means they were listening.', 'The implement dealer said it was the first time anyone from Ottawa had done the sum in front of him.']) : pick('bad', ['A woman asked what you, personally, had done about it, and the table waited.', 'They were polite. Polite is not what you came for.'])} ${movedLine(fx, extra)}`;
      what = id === 'bank_local' ? `raised the cost of the Bank Rate ${R.pos === 'mayor' ? 'at council' : 'in the legislature'}` : id === 'bank_leaflet' ? (R.pos === 'staffer' ? 'wrote the note on the Bank Rate for their principal' : 'put the Bank Rate on a doorstep leaflet') : 'explained the Bank Rate at home';
      isPrivate = id === 'bank_leaflet' && R.pos === 'staffer';
      break;
    }
    case 'bank_lockup': {
      fx = applyFx(state, world, opt.id === 'straight' ? { press: 1.5, profile: 1 } : opt.id === 'kitchen' ? { profile: 2, press: 0.8 } : { press: 2, profile: 0.8 }, mult, 'Filed from the Bank\'s lock-up');
      const outlet = world.outletById?.[p.outlet]?.name || 'the paper';
      text = `Two o'clock in the Bank's reading room: the statement face down, an official by the door, thirty minutes to read ${Gs}'s three paragraphs and write. ${opt.id === 'straight' ? `You led with the number: the Bank Rate ${h.move ? `${h.move > 0 ? 'up' : 'down'} to` : 'unchanged at'} ${rate(h.rate)}, the dollar at ${h.cad} U.S. cents, prime at ${rate(h.rate + 1.25)} by Monday.` : opt.id === 'kitchen' ? `You led with a family: ${money(mortgagePayment(h.rate + 1.25))} a month on a ${money(50000)} house, renewing in the spring, and a Governor who says ${pct(h.cpi)} inflation leaves him no choice.` : `You led with the politics: ${finName} silent, the opposition's critic at the microphone by three, and a ${fa.minority ? `government ${fa.short} votes short of a majority` : 'majority government'} that owns the number now.`} ${good ? `${outlet} ran it ${band === 'strong' ? 'across the top of page one' : 'on the front of the business section'}, and the desk changed nothing.` : `The wire moved the same story four minutes before yours; ${outlet} ran theirs and put your name on the sidebar.`} ${movedLine(fx)}`;
      what = `filed the Bank Rate story from the Bank of Canada's lock-up`;
      break;
    }
    case 'bank_background': {
      isPrivate = true;
      fx = applyFx(state, world, { press: 1, caucus: 0.8, 'file.finance': 1 }, Math.max(mult, 0.4), 'Lunch with a deputy governor');
      text = `Lunch with ${(b.deputies.find((d) => /research/.test(d.role)) || b.deputies[0] || RESEARCH).name} at a table by the window, not for attribution and understood to be so. ${good ? `She would not say where the rate goes. She said where the Bank is looking: ${h.us > h.rate ? `New York, where rates are near ${rate(h.us)}` : h.cad < 85 ? `the dollar, which the Bank does not want below ${Math.floor(h.cad)} cents` : `the money supply, which is inside its range for once`}. ${readAhead(state, h).replace('The staff projection, which does not leave the building:', 'Reading between her sentences:')}` : 'She was charming for an hour and told you nothing that is not in the annual report. The lunch was the point: the next time you ring, the call will be returned.'} ${movedLine(fx)}`;
      what = 'had a background lunch with a deputy governor of the Bank of Canada';
      break;
    }
    case 'bank_committee': {
      const com = R.pos === 'senator' ? 'the Senate Committee on Banking, Trade and Commerce' : 'the Standing Committee on Finance, Trade and Economic Affairs';
      fx = applyFx(state, world, opt.id === 'jobs' ? { 'file.finance': 1.5, press: 1.2, profile: 0.8 } : opt.id === 'dollar' ? { 'file.finance': 2.5, press: 0.5, 'groups.business': 0.5 } : { 'file.finance': 1.5, press: 1, caucus: R.gov ? -0.3 : 0.8 }, mult, `Questioned the Governor at committee`);
      issue(p.party, (opt.id === 'jobs' ? 0.3 : 0.15) * mult);
      const q = opt.id === 'jobs' ? `how many jobs a point on the Bank Rate costs, and whether the Bank keeps the figure` : opt.id === 'dollar' ? `whether the Bank is defending ${Math.floor(h.cad)} cents on the dollar, and what it has spent doing it` : `how often ${P0.he} speaks to ${finName}, and whether ${P0.he} has ever been asked to hold a rate back`;
      text = `Room 209, West Block, ${com}. ${G} had ${P0.his} statement, two officials and a glass of water. On your round you asked ${q}. ${good ? pick('good', [`${P0.He} answered for six minutes without notes, and the answer was news: the Bank's own estimate, on the record for the first time.`, `"The honourable ${R.pos === 'senator' ? 'senator' : 'member'} has asked the question I would ask in ${P0.his} place," ${Gs} said, and then answered it. The Gallery's pens moved.`, `${P0.He} tried the annual report on you. You had read it, and quoted page forty back to ${P0.him}. The second answer was better than the first.`]) : pick('rough', [`${P0.He} gave you the annual report, slowly, until the chairman called time.`, `You ran long on the preamble and the chairman gave your second question to the next member.`, `${Gs} answered a question you had not quite asked, and you did not catch it until the transcript.`])} With the Bank Rate at ${rate(h.rate)} and unemployment at ${pct(h.u)}, ${good ? 'it will be quoted' : 'somebody else\'s exchange will be quoted'}. ${movedLine(fx, extra)}`;
      what = `questioned the Governor of the Bank of Canada at committee on ${opt.id === 'jobs' ? 'jobs and mortgages' : opt.id === 'dollar' ? 'the dollar' : 'the Bank\'s independence'}`;
      break;
    }
    case 'bank_members': {
      const grp = R.pos === 'union' ? 'labour' : 'business';
      fx = applyFx(state, world, { [`groups.${grp}`]: 1.5, profile: 0.8, press: opt.id === 'wages' || opt.id === 'credit' ? 0.8 : 0.3 }, mult, a.label);
      if (R.pos === 'union') issue('NDP', 0.2 * mult);
      text = R.pos === 'union'
        ? `The statement went out over your name on Thursday at four, an hour after the Bank's. ${opt.id === 'jobs' ? `"${pct(h.u)} of this country is out of work and the Governor has just made it more expensive to hire one of them."` : `"The Governor says wage settlements feed inflation. Our members' settlements are running behind prices of ${pct(h.cpi)}. Somebody is feeding inflation and it is not the people on the line."`} ${good ? 'The locals posted it; two papers quoted it beside the Governor\'s; the stewards had something to say on Monday.' : 'It was accurate and it was the fourth statement on the wire that hour.'} ${movedLine(fx, extra)}`
        : `The bulletin reached the membership on Friday. ${opt.id === 'credit' ? `You did the sum for a firm with a ${money(200000)} line of credit: at prime of ${rate(h.rate + 1.25)}, ${money(Math.round(2000 * (h.rate + 1.25)))} a year in interest before a single order ships, and you said Ottawa should hear it.` : `You wrote that ${pct(h.cpi)} inflation destroys a business more surely than ${rate(h.rate + 1.25)} prime, and that the Governor deserves support from the people who meet payrolls.`} ${good ? 'Forty members wrote back, and one of them sent it to the minister.' : 'The members with loans coming due did not thank you for the analysis.'} ${movedLine(fx, extra)}`;
      what = R.pos === 'union' ? 'put out the union\'s statement on the Bank Rate' : 'told the membership what the Bank Rate means for them';
      break;
    }
    case 'bank_picket': {
      fx = applyFx(state, world, { 'groups.labour': 1.5, press: 1.2, profile: 1.2, 'groups.business': -0.5 }, mult, 'Picketed the Bank of Canada');
      issue('NDP', 0.25 * mult);
      text = `Thursday, half past one, the Wellington Street sidewalk outside the Bank: ${good ? pick('n', ['two hundred', 'a hundred and fifty', 'nearly three hundred']) : pick('n2', ['thirty', 'forty'])} members with placards reading ${pick('sign', ['"12% MORTGAGES, 0% JOBS"', '"THE GOVERNOR\'S RATE, OUR LAYOFFS"', '"LOWER THE RATE, NOT THE BOOM"'])}, and the cameras that were there for the announcement anyway. ${good ? 'The National used eleven seconds of it under the Governor\'s voice, which is what a picket is for.' : 'It rained. The cameras stayed inside for the lock-up, and the commissionaire asked you to keep the door clear.'} ${movedLine(fx, extra)}`;
      what = 'led a picket outside the Bank of Canada on the day of the rate announcement';
      break;
    }
    case 'bank_brief': {
      isPrivate = true;
      fx = applyFx(state, world, { 'groups.business': 1.2, caucus: 0.5, profile: 0.5, ...(R.pos === 'lobbyist' ? { 'money.personal': 1200 } : {}) }, mult, a.label);
      b.credibility = clamp(b.credibility + (good ? 1 : 0), 20, 90);
      text = `Half an hour at 234 Wellington with ${(b.deputies[0] || SENIOR).name}, the Senior Deputy Governor, and a young economist taking notes. You brought ${R.pos === 'lobbyist' ? 'the client\'s' : 'your members\''} figures: orders, payrolls, and what ${rate(h.rate + 1.25)} prime is doing to both. ${good ? `${surname(SENIOR.name)} asked for the tables and kept them. "We see the banks' numbers every week. We do not often see yours."` : `${surname(SENIOR.name)} was courteous and brief: the Bank has heard the same case from six associations this month.`} ${movedLine(fx)}`;
      what = 'took a brief to the Bank of Canada';
      break;
    }
    case 'bank_tealeaves': {
      fx = applyFx(state, world, { 'money.personal': 1500, 'groups.business': 0.8, 'file.finance': 1 }, mult, 'Read the Bank for a client');
      const o = outlook(state);
      const call = o ? (o.bankRate > h.rate + 0.2 ? 'higher by the next quarter' : o.bankRate < h.rate - 0.2 ? 'lower by the next quarter' : 'about where it is through the next quarter') : 'about where it is';
      text = `Four pages for the client by Friday noon. Thursday's statement, line by line: what ${Gs} said about ${h.cad < 85 ? 'the dollar' : 'prices'}, what ${P0.he} left out, and the sentence that was not in last week's. Your call: the Bank Rate ${good ? call : pick('wrong', ['unchanged for a month, then down', 'at its peak'])}; the dollar ${h.cad < 85 ? 'defended at about this level' : 'left alone'}; and ${fa.minority ? 'a minority government that will not risk a fight with the Bank before it has to face the House' : 'a government with the votes to ignore the complaints'}. ${good ? 'The client moved a bond issue on the strength of it and renewed the retainer.' : 'The client had read the same thing in the Globe on Friday morning, and said so.'} ${movedLine(fx)}`;
      what = 'read the Bank of Canada\'s statement for a client';
      isPrivate = true;
      break;
    }
    default: { // bank_respond
      const off = R.gov && opt.id === 'relief', soft = !R.gov && opt.id === 'back';
      fx = applyFx(state, world, off ? { local: 1, press: 1, profile: 0.6, whip: R.sits ? -1 : 0, caucus: R.sits ? -0.4 : 0 } : soft ? { press: 0.8, 'groups.business': 0.5, caucus: -0.4 } : { press: 0.8, profile: 0.5, caucus: 0.4, partyBase: 0.4 }, mult, 'A statement on the Bank Rate');
      issue(p.party, (opt.id === 'relief' ? 0.25 : opt.id === 'blame' ? 0.2 : 0.1) * mult);
      const line = opt.id === 'back' ? `"The Bank of Canada sets the Bank Rate, and it should. ${R.gov ? 'This government will do its part by borrowing less.' : 'I will not join those who want politicians setting interest rates; I will hold the government to its own part of the job.'}"` : opt.id === 'blame' ? `"A Bank Rate of ${rate(h.rate)} is what a government gets when it leaves the Governor to fight ${pct(h.cpi)} inflation by himself. ${finName} owns this number."` : `"At ${rate(h.rate + 2.25)} a family renewing a ${money(50000)} mortgage pays ${money(mortgagePayment(h.rate + 1.25))} a month. They need relief ${R.gov ? 'and I have told my own government so' : 'and they need it in this budget'}."`;
      text = `${R.pos === 'staffer' ? 'The line you drafted went out under the party\'s name' : 'Your statement went to the wire'} within the hour of the Bank's: ${line} ${good ? pick('good', ['The Canadian Press carried two sentences of it, and the riding weekly all of it.', 'It made the six o\'clock radio news in three provinces.', 'A columnist used it as his second paragraph.']) : pick('rough', ['Eleven other statements moved that afternoon; yours was not the one quoted.', 'It ran, cut to a clause, in the roundup.'])}${off ? ' The whip\'s office rang to ask whether you had cleared it. You had not.' : soft ? ' Your own side wondered aloud whose side you were on.' : ''} ${movedLine(fx, extra)}`;
      what = `put out a statement on the Bank Rate of ${rate(h.rate)}: ${opt.label.toLowerCase()}`;
    }
  }
  return tell(state, world, { id, board: 'bank', label: opt ? `${a.label}: ${opt.label.toLowerCase()}` : a.label, band, text, fx, what, isPrivate, topic: 'the Bank Rate' });
}

/** The Bank's room: the reference sheet, the last Thursdays, and what this position can do. */
export function viewBank(state, world) {
  const b = openBank(state, world);
  const R = roleOf(state, world), fa = facts(state, world);
  const weeks = b.hist.filter((h) => !h.before).slice(-5).reverse();
  return { id: 'bank', threads: [reference(state, world, fa), ...weeks.map((h) => weekThread(state, world, h, fa))], actions: actsFor(state, world, R).map((a) => ({ ...a, why: a.why || blocked(state, a) })), topic: weeks[0] ? `the Bank Rate at ${rate(weeks[0].rate)}` : null };
}
/** One line for the game master and the desk. */
export function bankLine(state) {
  const b = inst(state).bank; const h = b?.hist?.[b.hist.length - 1];
  if (!h) return null;
  return `Bank of Canada: Bank Rate ${rate(h.rate)} (${h.move ? `${h.move > 0 ? 'raised' : 'cut'} ${round(Math.abs(h.move), 2)} this Thursday` : 'unchanged this Thursday'}); Governor ${b.governor.name}; dollar ${h.cad} U.S. cents; CPI ${pct(h.cpi)}; unemployment ${pct(h.u)}${b.directive ? '; a Bank Act directive was issued and the previous Governor resigned' : ''}`;
}
void GOVERNOR_ID; void dateOf; void applyDelta;
