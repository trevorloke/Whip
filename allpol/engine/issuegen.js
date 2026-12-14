// The country's files in the long run (batch 9). The 1979 data runs out; the country does not. Files are spawned and
// retired from what is happening in this game: the economy (jobs, prices, rates, oil, an American recession), the
// regions, the party system (a party that wins votes but no seats, a new party's cause) and events (a sovereigntist
// government in Quebec, a crisis abroad), with templates for each era from 1990 to 2079. A generated file is a
// function of its id (template, place, year), so it reads the same in every save and on every screen; it is kept on
// state.issuesGen, registered with the world's lookups (issueById, issuemeta) and joins liveIssues like any other.
//
// After the recalled calendar ends (1991), the world's own events are generated here too: provincial elections with
// their results, and events abroad, at least a few every year.
import { rngFrom } from './rng.js';
import { registerIssues } from './issuemeta.js';
import { eraPerson } from './names.js';
import { clamp, round } from './util.js';

const RW = (o) => ({ Ontario: 1, Quebec: 1, Atlantic: 1, Prairies: 1, BC: 1, North: 0.6, ...o });
// id, from, to, topic, file, axis, title, noun, a (the interventionist/federal pole), b (the market/provincial pole),
// whyA, whyB, region weights, driver (what makes it likelier now)
const T = (id, from, to, topic, file, axis, title, noun, a, b, whyA, whyB, rw = {}, driver = null) => ({ id, from, to, topic, file, axis, title, noun, a, b, whyA, whyB, rw: RW(rw), driver });
export const TEMPLATES = Object.freeze([
  // the economy, any era
  T('jobs', 1985, 2079, 'economy', 'Employment and Immigration', 'econ', 'Jobs and the jobless rate', 'unemployment', 'a national jobs plan with public works and training money', 'tax relief for employers who hire, and no new programs', 'a jobless rate this high is a policy choice', 'governments do not create jobs; they create the conditions or they destroy them', { Atlantic: 1.4, Quebec: 1.2 }, 'jobs'),
  T('prices', 1985, 2079, 'economy', 'Finance', 'econ', 'The cost of living', 'the cost of living', 'relief for families: a rebate on the necessities and indexed benefits', 'hold spending and let the Bank of Canada finish the job', 'people cannot eat a monetary policy', 'every relief cheque is paid for in next year\'s prices', { Ontario: 1.2, BC: 1.2 }, 'prices'),
  T('rates', 1985, 2079, 'economy', 'Finance', 'econ', 'Mortgage rates', 'mortgage rates', 'protection for homeowners renewing at the new rates', 'leave interest rates to the Bank and keep Ottawa\'s hands off', 'a family that did everything right should not lose the house', 'a politician who sets interest rates sets them for the next election', { Ontario: 1.3, BC: 1.3 }, 'rates'),
  T('debt', 1986, 2079, 'economy', 'Finance', 'econ', 'The national debt', 'the debt', 'protect the programs and close the gap with fair taxes', 'balance the budget on a fixed timetable, spending cuts first', 'a country that cuts its way to balance cuts its own future', 'the interest on the debt is the fastest-growing program in the budget', { Prairies: 1.2, Ontario: 1.1 }, 'debt'),
  T('gas', 1985, 2079, 'energy', 'Energy, Mines and Resources', 'energy', 'Gasoline prices', 'gasoline prices', 'a windfall tax on the oil companies and relief at the pump', 'cut the federal tax on fuel and let the market settle the price', 'the companies are making money on the backs of commuters', 'half the price at the pump is tax, and Ottawa takes the biggest bite', { Prairies: 1.2, Atlantic: 1.2 }, 'oil'),
  T('trade_war', 1985, 2079, 'world', 'International Trade', 'continental', 'American protectionism', 'trade with the United States', 'defend Canadian industry and retaliate where we must', 'deeper access to the American market, signed and enforceable', 'a country that will not stand up for its mills will not keep them', 'one in five Canadian jobs depends on that border staying open', { Ontario: 1.3, BC: 1.2 }, 'usRecession'),
  // the regions
  T('west', 1985, 2079, 'west', 'Federal-Provincial Relations', 'fed', 'The West\'s place in Confederation', 'Western grievances', 'national programs that treat every province alike', 'an elected Senate and a stronger voice for the West', 'a country is more than a bargain between provinces', 'the West pays in and is outvoted every time', { Prairies: 1.8, BC: 1.4, Quebec: 0.6 }, 'west'),
  T('atlantic', 1985, 2079, 'atlantic', 'Regional Economic Expansion', 'econ', 'Atlantic Canada\'s economy', 'the Atlantic economy', 'a regional development fund with real money and a minister to spend it', 'lower taxes and fewer subsidies, so private investment comes back', 'equalization is a promise in the constitution', 'forty years of grants have built more offices than plants', { Atlantic: 2, Quebec: 0.8 }, 'jobs'),
  T('quebec_lang', 1985, 2079, 'unity', 'Federal-Provincial Relations', 'quebec', 'Language rights in Quebec', 'language rights', 'defend minority-language rights everywhere, in Quebec too', 'leave language to Quebec and respect its National Assembly', 'rights do not depend on which province you live in', 'Quebec is the only home French has in North America', { Quebec: 2, Ontario: 1.1, Prairies: 0.6 }),
  T('manufacturing', 1985, 2079, 'economy', 'Industry', 'econ', 'Factory closings in {place}', 'the plant closings', 'a national industrial strategy and help to keep the plants open', 'retraining and lower business taxes, not subsidies to failing firms', 'a country that makes nothing will soon be able to afford nothing', 'the government that picks winners mostly picks losers', { Ontario: 1.8, Quebec: 1.3 }, 'jobs'),
  T('forests', 1985, 2079, 'economy', 'Forestry', 'energy', 'The forest industry', 'the forest industry', 'protect the old forests and pay the towns to change', 'keep the mills running and the cutting rights secure', 'a clear-cut is forever', 'a mill town without its mill is a ghost town', { BC: 2, Quebec: 1.2, Atlantic: 1.2 }),
  T('arctic', 1988, 2079, 'world', 'Indian Affairs and Northern Development', 'continental', 'Sovereignty in the Arctic', 'Arctic sovereignty', 'icebreakers, northern bases and a permanent presence', 'agreements with the Americans and the northern peoples', 'a country that cannot patrol its waters does not own them', 'the North is defended best by the people who live there', { North: 2.5, BC: 1.1 }),
  T('farm', 1985, 2079, 'economy', 'Agriculture', 'econ', 'Farm incomes', 'farm incomes', 'income support and supply management, defended at every table', 'open markets and an end to subsidies, here and abroad', 'the family farm is not a business like any other', 'our farmers can beat anyone on a level field', { Prairies: 2, Quebec: 1.2, Ontario: 1.1 }),
  // the party system
  T('reform_vote', 1985, 2079, 'house', 'Privy Council Office', 'fed', 'Electoral reform', 'electoral reform', 'proportional representation, put to the people in a referendum', 'keep first past the post and the local member it gives every riding', 'a party with one vote in seven should not sit with a handful of seats', 'every Canadian should know who their member is', { BC: 1.2, Quebec: 1.1 }, 'partySystem'),
  T('new_party', 1985, 2079, 'house', 'Privy Council Office', 'econ', 'The {place} and its cause', 'the new party\'s cause', 'meet the new party\'s grievance with a national answer', 'take the new party\'s cause seriously and give its region a voice', 'the old parties exist to hold the country together', 'when the old parties stop listening, people build new ones', { Prairies: 1.3, Quebec: 1.2 }, 'newParty'),
  // events
  T('sovereignty', 1985, 2079, 'unity', 'Federal-Provincial Relations', 'quebec', 'Quebec sovereignty', 'sovereignty', 'make the case for Canada in Quebec, plainly and in person', 'a renewed federation that gives Quebec what it asks', 'a country that will not argue for itself has already conceded', 'every lecture from Ottawa is worth a thousand votes for the other side', { Quebec: 2.5, Ontario: 1.1, Atlantic: 1.1 }, 'sovereigntists'),
  T('peacekeeping', 1988, 2079, 'world', 'National Defence', 'continental', 'Canadian troops abroad', 'the mission abroad', 'send the troops under a United Nations flag, with the money to do it properly', 'stay home unless our allies ask and the mission is clear', 'Canada keeps its seat at the table by doing the hard jobs', 'a mission without an end is a mission without a purpose', { Quebec: 0.8 }, 'crisis'),
  // the 1990s
  T('gst', 1989, 1999, 'economy', 'Finance', 'econ', 'The goods and services tax', 'the GST', 'scrap the GST and close the loopholes instead', 'keep the tax and cut the rate as the books allow', 'it taxes the kitchen table and spares the boardroom', 'a tax on spending is fairer than a tax on work', { Ontario: 1.1, Atlantic: 1.2 }),
  T('accord', 1987, 2000, 'unity', 'Federal-Provincial Relations', 'quebec', 'A constitutional accord', 'the constitutional accord', 'an accord that brings Quebec in with a distinct-society clause', 'equal provinces and a Triple-E Senate before any special status', 'the constitution was patriated without Quebec, and that wound is open', 'no province is more equal than another', { Quebec: 2, Prairies: 1.4 }),
  T('guns', 1990, 2005, 'social', 'Justice', 'social', 'Gun control', 'the gun registry', 'register every firearm in the country', 'go after criminals, not hunters and farmers', 'a registry the police can check saves lives', 'a duck hunter is not a criminal', { Prairies: 1.6, North: 1.4, Quebec: 1.2 }),
  T('health_cuts', 1993, 2010, 'social', 'National Health and Welfare', 'fed', 'Health transfers', 'health transfers', 'restore the transfers and enforce the Canada Health Act', 'give the provinces the money and the freedom to run their own systems', 'medicare is the one program every Canadian owns', 'the provinces run the hospitals and should run the rules', { Atlantic: 1.3, Quebec: 1.2 }),
  // the 2000s
  T('border', 2000, 2015, 'world', 'Solicitor General', 'continental', 'Security at the border', 'border security', 'a shared perimeter with the Americans and the trucks still moving', 'our own rules, our own lists, and no American agents on our soil', 'if the border closes, the auto industry closes with it', 'sovereignty is not a bargaining chip', { Ontario: 1.4, BC: 1.2 }),
  T('climate', 1997, 2079, 'energy', 'Environment', 'energy', 'Climate change', 'the climate plan', 'a national price on carbon with the money returned to households', 'technology and incentives, not a tax that drives industry away', 'the cost of doing nothing is already in the insurance bills', 'a carbon tax exports the jobs and keeps the emissions', { BC: 1.3, Quebec: 1.3, Prairies: 0.7 }),
  T('childcare', 1998, 2040, 'social', 'National Health and Welfare', 'social', 'Child care', 'child care', 'a national child-care system at a fixed daily fee', 'cheques to parents, to spend as they choose', 'a mother who wants to work should not need a second mortgage to do it', 'parents, not Ottawa, know what their children need', { Quebec: 1.4, Ontario: 1.2 }),
  T('marriage', 2001, 2010, 'social', 'Justice', 'social', 'Same-sex marriage', 'same-sex marriage', 'equal marriage in law, with protection for religious freedom', 'leave marriage as it is and put the question to a free vote', 'the courts have spoken and equality is not optional', 'Parliament, not the courts, should decide a question this large', { Prairies: 0.8, Quebec: 1.2 }),
  T('softwood', 1996, 2030, 'world', 'International Trade', 'continental', 'The softwood lumber dispute', 'softwood lumber', 'fight the duties at every tribunal and pay the mills meanwhile', 'a negotiated quota that ends the litigation', 'a deal on their terms is a surrender', 'ten years of lawyers have closed more mills than any quota', { BC: 2, Quebec: 1.3 }),
  // the 2010s and 2020s
  T('pipelines', 2008, 2050, 'energy', 'Natural Resources', 'energy', 'Pipelines to the coast', 'the pipeline', 'build it, with the provinces and the First Nations as partners', 'no new pipelines while the climate plan is unmet', 'oil sold at a discount to one customer is wealth thrown away', 'a pipeline is a forty-year bet on a fuel the world is leaving', { Prairies: 1.8, BC: 1.6 }),
  T('housing', 2010, 2079, 'economy', 'Finance', 'econ', 'Housing affordability', 'housing affordability', 'a federal building program on the scale of the postwar years', 'clear the zoning and let the builders build', 'a generation is locked out of owning anything', 'Ottawa does not build houses; it makes them expensive', { Ontario: 1.5, BC: 1.6 }),
  T('cannabis', 2012, 2022, 'social', 'Justice', 'social', 'Cannabis', 'cannabis', 'legalize and regulate it, and clear the old records', 'keep the law and spend the money on treatment', 'prohibition has failed for fifty years', 'a government should not go into business selling intoxicants', { BC: 1.3 }),
  T('dying', 2013, 2030, 'social', 'Justice', 'social', 'Medical assistance in dying', 'assisted dying', 'a clear law with safeguards, as the courts have asked', 'palliative care first, and a narrow law if any', 'a person in pain should decide how the end comes', 'a law that starts narrow never stays that way', { Quebec: 1.4 }),
  T('privacy', 2015, 2060, 'social', 'Justice', 'social', 'Privacy and the platforms', 'online privacy', 'a privacy law with teeth and a regulator with power to fine', 'light rules that keep the firms here and the services free', 'the companies know more about Canadians than the government ever did', 'heavy rules mean the services go elsewhere', { Ontario: 1.1 }),
  T('pandemic', 2019, 2079, 'social', 'Health', 'fed', 'Pandemic preparedness', 'pandemic preparedness', 'a national stockpile and the power to act fast across provinces', 'let the provinces run their own health response', 'the virus does not stop at a provincial border', 'the people closest to the hospitals know best', { Quebec: 1.1, Ontario: 1.2 }),
  T('ai_jobs', 2022, 2079, 'economy', 'Industry', 'econ', 'Automation and work', 'automation', 'a transition fund and a tax on automated profits', 'let the technology come and train people for what it creates', 'a machine that takes a job should pay something toward the next one', 'every wave of machines has made the country richer', { Ontario: 1.3, Quebec: 1.2 }),
  T('minerals', 2020, 2079, 'energy', 'Natural Resources', 'continental', 'Critical minerals', 'critical minerals', 'keep the mines and the refineries Canadian, with public money if need be', 'open the North to investment from any ally', 'the batteries of the century are in our ground', 'capital that is turned away goes to a competitor', { North: 2, Prairies: 1.2, Quebec: 1.3 }),
  // the 2030s to the 2070s
  T('wildfire', 2025, 2079, 'energy', 'Public Safety', 'fed', 'Wildfires and evacuations', 'wildfire seasons', 'a national firefighting service and federal money to rebuild', 'leave it to the provinces, with Ottawa paying when asked', 'a fire that burns three provinces is a national emergency', 'the provinces know their forests', { BC: 2, Prairies: 1.4, North: 1.5 }),
  T('pension_age', 2030, 2079, 'social', 'Employment and Social Development', 'econ', 'The pension age', 'the pension age', 'keep the pension age where it is and raise contributions', 'raise the pension age as people live longer', 'a promise made to workers is a promise', 'people live twenty years longer than when the plan began', { Atlantic: 1.2 }),
  T('coasts', 2035, 2079, 'energy', 'Environment', 'fed', 'Rising seas on the coasts', 'coastal flooding', 'a national adaptation fund to move and protect communities', 'local plans paid for locally, with tax credits to help', 'no single town can build a seawall against an ocean', 'Ottawa cannot decide which towns survive', { Atlantic: 2.2, BC: 1.6 }),
  T('climate_migration', 2040, 2079, 'world', 'Immigration', 'social', 'Climate migration', 'climate migration', 'open the doors to people displaced by the climate, with the money to settle them', 'a controlled intake the country can house and employ', 'a cold, rich country has a duty in a warming world', 'a welcome that outruns the housing helps nobody', { Ontario: 1.2, BC: 1.2 }),
  T('basic_income', 2030, 2079, 'social', 'Employment and Social Development', 'econ', 'A basic income', 'a basic income', 'a guaranteed basic income in place of the patchwork of programs', 'targeted help for those who cannot work, and work for those who can', 'the jobs are going and the safety net was built for another century', 'a cheque for everyone is a cheque nobody can afford', { Atlantic: 1.2, Quebec: 1.1 }),
  T('water', 2035, 2079, 'world', 'Environment', 'continental', 'Water exports', 'water exports', 'ban bulk water exports in law, forever', 'sell water under licence, as we sell everything else', 'the water is the country\'s inheritance', 'a resource we refuse to sell is a resource someone will take', { Prairies: 1.3, Quebec: 1.3 }),
  T('genetics', 2040, 2079, 'social', 'Health', 'social', 'Gene editing', 'gene editing', 'strict national rules and a ban on editing human embryos', 'permit the therapies and let doctors and patients decide', 'some doors should stay shut', 'the cure for a child\'s disease should not wait for Ottawa', {}),
  T('north_settlement', 2045, 2079, 'world', 'Northern Affairs', 'fed', 'Building the North', 'northern development', 'a federal plan for new towns, ports and roads in the North', 'leave the North to its own governments and its own pace', 'the habitable country is moving north whether we plan for it or not', 'the people of the North did not ask to be settled', { North: 2.5, Prairies: 1.2 }),
  T('space', 2045, 2079, 'economy', 'Industry', 'continental', 'A Canadian space industry', 'the space program', 'a national launch program and the jobs that come with it', 'partnerships with allies, and private firms leading', 'a country that builds rockets keeps its engineers', 'the market will build what is worth building', { Quebec: 1.3, Ontario: 1.2 }),
  T('fusion', 2055, 2079, 'energy', 'Natural Resources', 'energy', 'The end of oil revenues', 'the end of oil revenues', 'a national fund to carry the oil provinces through the change', 'let the producing provinces plan their own future', 'a province that powered the country deserves the country\'s help', 'Ottawa\'s help comes with Ottawa\'s rules', { Prairies: 2.2, Atlantic: 1.2 }),
]);
const TPL = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));
const PLACES = { manufacturing: ['Windsor', 'Oshawa', 'Hamilton', 'Sherbrooke', 'Trois-Rivières', 'Sault Ste. Marie', 'Brantford', 'Cornwall'] };
const LIVE_TARGET = [9, 14];

/** The generated file for an id `g-<template>-<place>-<year>`: the same id gives the same file, always. */
export function makeIssue(id) {
  const m = /^g-([a-z_]+)-([^-]*)-(\d{4})$/.exec(id);
  const t = m && TPL[m[1]];
  if (!t) return null;
  const place = m[2] ? m[2].replace(/_/g, ' ') : '';
  const year = +m[3];
  const r = rngFrom(year, 'issue-life', id);
  const years = r.int(2, 6);
  const fill = (x) => String(x).replace('{place}', place || 'the country');
  const title = fill(t.title), noun = fill(t.noun);
  return {
    id, generated: true, template: t.id, place: place || null, title, noun, say: noun, topic: t.topic, file: t.file,
    live: `${year}-${String(1 + r.int(0, 10)).padStart(2, '0')}-01`, until: `${year + years}-${String(1 + r.int(0, 10)).padStart(2, '0')}-28`,
    regionWeights: { ...t.rw }, conf: 'game',
    poles: { axis: t.axis, a: t.a, b: t.b, whyA: t.whyA, whyB: t.whyB },
    lede: `${title} is before the country: the argument is between those who would ${t.a} and those who would ${t.b}.`,
  };
}
/** Put generated files where every desk can find them by id (deterministic, so sharing the world is harmless). */
function register(world, list) {
  const fresh = list.filter((i) => i && !world?.issueById?.[i.id]);
  if (!fresh.length) return;
  if (world) { world.issueById ||= {}; for (const i of fresh) world.issueById[i.id] = i; }
  registerIssues(fresh);
}
function G(state) {
  return (state.issuesGen ||= { list: [], seq: 0, retired: [], events: [], prov: null, checked: -1 });
}
/** The game's generated files that are still on record (live, coming or recently retired), registered for lookups. */
export function genIssues(state, world) {
  const g = state.issuesGen;
  if (!g?.list?.length) return [];
  if (world && g._reg !== world) { register(world, g.list); Object.defineProperty(g, '_reg', { value: world, enumerable: false, writable: true, configurable: true }); }
  return g.list;
}

// ------------------------------------------------------------------------------------------------ what drives a file
function drivers(state, world) {
  const e = state.economy?.weekly || {};
  const ext = state.economy?.ext?.shocks || [];
  const q = state.economy?.q ?? 0;
  const recent = (kind) => ext.some((x) => x.kind === kind && q - x.q <= 4);
  const parties = Object.values(state.parties || {}).filter((p) => p.id !== 'OTH' && !['defunct', 'merged'].includes(p.status));
  const vote = state.lastVote || {};
  const total = Object.values(state.ridings || {}).filter((r) => r.mp).length || 282;
  const shut = parties.some((p) => (vote[p.id] || 0) >= 12 && (p.seats || 0) / total < 0.05);
  const emergent = parties.filter((p) => p.emergent && state.week - (p.foundedWeek ?? -999) < 260);
  const prov = state.issuesGen?.prov || {};
  const sov = prov.QC?.gov === 'PQ';
  const crisis = (state.issuesGen?.events || []).some((x) => x.kind === 'crisis' && state.week - x.week < 52);
  return {
    jobs: (e.unemployment ?? 7) >= 8.5 ? 3 : (e.unemployment ?? 7) >= 7 ? 1.2 : 0.3,
    prices: (e.cpi ?? 2) >= 5 ? 3 : (e.cpi ?? 2) >= 3.5 ? 1.2 : 0.2,
    rates: (e.bankRate ?? 5) >= 9 ? 3 : (e.bankRate ?? 5) >= 6.5 ? 1 : 0.2,
    debt: (state.economy?.pol ? Object.values(state.economy.pol).slice(-1)[0]?.fiscalImpulse ?? 0 : 0) > 0.4 ? 2.5 : 0.8,
    oil: recent('oil_spike') ? 4 : (e.oilWorldUsd ?? 30) > 60 ? 1.2 : 0.3,
    usRecession: recent('us_recession') ? 4 : 0.4,
    west: (state.government?.party && (state.parties?.[state.government.party]?.strength?.AB ?? 30) < 20) ? 1.8 : 0.7,
    partySystem: shut ? 3 : 0.2,
    newParty: emergent.length ? 4 : 0,
    sovereigntists: sov ? 5 : 0.15,
    crisis: crisis ? 4 : 0.3,
    _emergent: emergent,
  };
}

/** Is this template eligible now, and with what weight? */
const TWIN = { jobs: 'unemployment', west: 'west_alienation', debt: 'deficit', rates: 'inflation_rates', prices: 'inflation_rates', sovereignty: 'referendum', health_cuts: 'medicare' };
function weightOf(state, t, year, D, liveTpl, recentTpl, worldLive) {
  if (year < t.from || year > t.to) return 0;
  if (TWIN[t.id] && worldLive.has(TWIN[t.id])) return 0;
  if (liveTpl.has(t.id) || recentTpl.has(t.id)) return 0;
  const base = t.driver ? D[t.driver] ?? 0.5 : 1;
  return base;
}
/** Spawn and retire files once a quarter; returns the new files. Called weekly (cheap between quarters). */
export function tickIssues(state, world) {
  const g = G(state);
  genIssues(state, world);
  const year = +state.date.slice(0, 4);
  const out = { spawned: [], retired: [], events: [] };
  // the world's events after the calendar ends
  if (state.date >= '1991-01-01') out.events = tickWorldEvents(state, world);
  if (year < 1985 || state.week % 13 !== 0 || g.checked === state.week) return out;
  g.checked = state.week;
  const D = drivers(state, world);
  const live = g.list.filter((i) => i.live <= state.date && (!i.until || i.until >= state.date));
  // a file whose cause has gone fades early (after a year at least)
  for (const i of live) {
    const t = TPL[i.template];
    if (t?.driver && (D[t.driver] ?? 1) < 0.5 && state.date >= addYears(i.live, 1) && rngFrom(state.seed, 'retire', i.id, state.week).chance(0.25)) { i.until = state.date; out.retired.push(i.id); }
  }
  const liveNow = g.list.filter((i) => i.live <= state.date && (!i.until || i.until >= state.date));
  const coming = g.list.filter((i) => i.live > state.date);
  const liveTpl = new Set([...liveNow, ...coming].map((i) => i.template));
  const recentTpl = new Set(g.list.filter((i) => i.until && i.until < state.date && i.until >= addYears(state.date, -5)).map((i) => i.template));
  const worldLiveL = (world.issues || []).filter((i) => (!i.live || i.live <= state.date) && (!i.until || i.until >= state.date));
  const worldLive = worldLiveL.length, worldIds = new Set(worldLiveL.map((i) => i.id));
  const r = rngFrom(state.seed, 'issuegen', state.week);
  const want = clamp(LIVE_TARGET[0] + r.int(0, LIVE_TARGET[1] - LIVE_TARGET[0]) - Math.floor(worldLive / 2) - liveNow.length, 0, 3);
  for (let n = 0; n < want; n++) {
    const pool = TEMPLATES.map((t) => ({ t, w: weightOf(state, t, year, D, liveTpl, recentTpl, worldIds) })).filter((x) => x.w > 0);
    if (!pool.length) break;
    const { t } = r.weighted(pool, (x) => x.w);
    let place = '';
    if (t.id === 'manufacturing') place = r.pick(PLACES.manufacturing);
    if (t.id === 'new_party') { const p = D._emergent[0]; if (!p) continue; place = String(p.name).replace(/\s+Party( of Canada)?$/i, ''); }
    const id = `g-${t.id}-${place.replace(/[\s-]+/g, '_')}-${year}`;
    if (g.list.some((i) => i.id === id)) continue;
    const iss = makeIssue(id);
    if (!iss) continue;
    // a file spawned now goes live now: its dates run from this quarter
    const span = Math.max(365, (Date.parse(iss.until) - Date.parse(iss.live)) / 86400000);
    iss.live = state.date; iss.until = new Date(Date.parse(state.date) + span * 86400000).toISOString().slice(0, 10);
    g.list.push(iss);
    register(world, [iss]);
    liveTpl.add(t.id);
    out.spawned.push(iss.id);
    (state.continuityWire ||= []).push({ week: state.week, text: `A new file before the country: ${iss.title.toLowerCase().replace(/^./, (c) => c)}.` });
  }
  // the record keeps files retired within ten years (the convention archive and the Court's docket may name them)
  const keepFrom = addYears(state.date, -10);
  for (const i of g.list.filter((x) => x.until && x.until < keepFrom)) g.retired.push(i.id);
  g.list = g.list.filter((x) => !x.until || x.until >= keepFrom);
  if (g.retired.length > 200) g.retired.splice(0, g.retired.length - 200);
  return out;
}
const addYears = (iso, n) => `${+iso.slice(0, 4) + n}${iso.slice(4)}`;

// ------------------------------------------------------------------------------------------------ the world's events after 1990
// Provincial elections every three to five years in every province, with seats and a winner; events abroad several
// times a year, from a table of the kinds of things that happen (none naming a real person).
const PROVS = Object.freeze([
  ['NL', 'Newfoundland', 48, 'Atlantic'], ['PE', 'Prince Edward Island', 27, 'Atlantic'], ['NS', 'Nova Scotia', 52, 'Atlantic'], ['NB', 'New Brunswick', 55, 'Atlantic'],
  ['QC', 'Quebec', 125, 'Quebec'], ['ON', 'Ontario', 124, 'Ontario'], ['MB', 'Manitoba', 57, 'Prairies'], ['SK', 'Saskatchewan', 61, 'Prairies'], ['AB', 'Alberta', 87, 'Prairies'], ['BC', 'British Columbia', 87, 'BC'],
]);
const PROV_PARTIES = { QC: ['LIB', 'PQ', 'ADQ'], BC: ['NDP', 'LIB', 'GRN'], AB: ['PC', 'NDP', 'WR'], SK: ['NDP', 'SP', 'LIB'], MB: ['NDP', 'PC', 'LIB'], ON: ['PC', 'LIB', 'NDP'], NL: ['PC', 'LIB', 'NDP'], PE: ['PC', 'LIB', 'GRN'], NS: ['PC', 'LIB', 'NDP'], NB: ['PC', 'LIB', 'NDP'] };
const PROV_PARTY_NAME = { PC: 'Progressive Conservatives', LIB: 'Liberals', NDP: 'New Democrats', PQ: 'Parti Québécois', ADQ: 'Action démocratique', GRN: 'Greens', WR: 'Wildrose', SP: 'Saskatchewan Party' };
const ABROAD = Object.freeze([
  ['summit', 'The leaders of the seven largest industrial democracies meet for their annual summit in {city}; trade and the world economy top the communiqué.'],
  ['summit', 'Commonwealth heads of government gather in {city}; Canada\'s delegation presses for sanctions and aid in the same breath.'],
  ['crisis', 'Fighting breaks out in {region}; the United Nations Secretary-General asks member states for peacekeepers.'],
  ['crisis', 'A coup in {region} topples an elected government; Ottawa suspends aid and calls in the ambassador.'],
  ['trade', 'Trade talks in {city} end without agreement; farm subsidies again the sticking point.'],
  ['trade', 'A new round of world trade talks opens in {city}, with Canadian softwood, wheat and dairy all on the table.'],
  ['election', 'The United States elects a new president; the winning party promises to look hard at every trade agreement.'],
  ['election', 'A general election in Britain returns a new government; the Commonwealth desk at External Affairs rewrites its briefing books.'],
  ['disaster', 'An earthquake in {region} kills thousands; Canadian relief flights leave from Trenton within the day.'],
  ['disaster', 'Famine in {region}; church groups and the Red Cross ask Ottawa to match private donations.'],
  ['markets', 'Stock markets fall sharply in New York, London and Tokyo; the Bank of Canada says the banking system is sound.'],
  ['markets', 'The price of oil swings ten dollars in a week on news from the Gulf; the provinces that produce it count the royalties.'],
  ['climate', 'A world climate conference in {city} ends with a new target; Canada signs, and the provinces argue over who pays.'],
]);
const CITIES = ['Geneva', 'London', 'Tokyo', 'Bonn', 'Paris', 'Rome', 'Washington', 'Brussels', 'Nairobi', 'Singapore', 'Buenos Aires', 'Seoul', 'Delhi', 'Cape Town', 'Oslo'];
const REGIONS = ['the Balkans', 'the Horn of Africa', 'Central America', 'the Gulf', 'West Africa', 'the Caucasus', 'Southeast Asia', 'the Great Lakes region of Africa', 'the Andes'];

function provState(state, world) {
  const g = G(state);
  if (g.prov) return g.prov;
  g.prov = {};
  const r = rngFrom(state.seed, 'prov-init');
  for (const [id] of PROVS) {
    const ps = PROV_PARTIES[id];
    g.prov[id] = { gov: r.pick(ps.slice(0, 2)), premier: null, next: `${1991 + r.int(0, 3)}-${String(r.int(3, 10)).padStart(2, '0')}-${String(r.int(1, 27)).padStart(2, '0')}`, history: [] };
  }
  return g.prov;
}
/** A provincial election: seats for every party, a premier's name, a result on the wire. */
function provElection(state, world, [id, name, seats, region], P) {
  const r = rngFrom(state.seed, 'prov-el', id, state.week);
  const ps = PROV_PARTIES[id];
  // the government is worn by time: a second term is likelier than a third
  const terms = (P.history.slice(-3).filter((h) => h.winner === P.gov).length);
  const keep = clamp(0.62 - 0.14 * terms + r.normal(0, 0.1), 0.15, 0.8);
  const winner = r.chance(keep) ? P.gov : r.pick(ps.filter((x) => x !== P.gov));
  const share = { [winner]: r.range(0.38, 0.52) };
  let left = 1 - share[winner];
  for (const k of ps.filter((x) => x !== winner)) { share[k] = round(left * r.range(0.35, 0.65), 3); left -= share[k]; }
  const tot = Object.values(share).reduce((a, b) => a + b, 0);
  const seatOf = {}; let rem = seats;
  const sorted = Object.entries(share).sort((a, b) => b[1] - a[1]);
  sorted.forEach(([k, v], i) => { const n = i === sorted.length - 1 ? rem : Math.min(rem, Math.round(seats * Math.pow(v / tot, 1.6) / sorted.reduce((a, [, w]) => a + Math.pow(w / tot, 1.6), 0))); seatOf[k] = n; rem -= n; });
  const changed = winner !== P.gov;
  const premier = changed || !P.premier ? eraPerson(state, world, `premier-${id}-${state.week}`, { region, lang: id === 'QC' ? 'fr' : 'en', age: 42 + r.int(0, 16) }).name : P.premier;
  const majority = seatOf[winner] > seats / 2;
  const rec = { week: state.week, year: +state.date.slice(0, 4), winner, seats: seatOf, vote: Object.fromEntries(Object.entries(share).map(([k, v]) => [k, round((100 * v) / tot, 1)])), premier, changed, majority };
  P.history.push(rec); if (P.history.length > 6) P.history.shift();
  P.gov = winner; P.premier = premier;
  P.next = `${+state.date.slice(0, 4) + r.int(3, 5)}${state.date.slice(4)}`;
  const text = `${name} votes: the ${PROV_PARTY_NAME[winner]} ${changed ? 'take power' : 'are returned'} with ${seatOf[winner]} of ${seats} seats${majority ? '' : ', short of a majority'}; ${premier} ${changed ? 'will be premier' : 'stays premier'}. ${sorted.filter(([k]) => k !== winner).map(([k]) => `${PROV_PARTY_NAME[k]} ${seatOf[k]}`).join(', ')}.`;
  return { kind: 'provincial', prov: id, text, result: rec };
}
/** Every week after 1990: provincial elections that fall due, and something abroad most months. */
export function tickWorldEvents(state, world) {
  const g = G(state);
  const P = provState(state, world);
  const out = [];
  for (const pr of PROVS) if (state.date >= P[pr[0]].next) out.push(provElection(state, world, pr, P[pr[0]]));
  const r = rngFrom(state.seed, 'abroad', state.week);
  if (r.chance(0.09)) {
    const recentT = new Set(g.events.filter((x) => state.week - x.week < 52).map((x) => x.tpl));
    const fresh = ABROAD.map((x, i) => [x, i]).filter(([, i]) => !recentT.has(i));
    if (fresh.length) { const [[kind, t], tpl] = r.pick(fresh); out.push({ kind, tpl, text: t.replace('{city}', r.pick(CITIES)).replace('{region}', r.pick(REGIONS)) }); }
  }
  for (const e of out) {
    e.week = state.week;
    g.events.push({ week: state.week, kind: e.kind, text: e.text, prov: e.prov, tpl: e.tpl });
    (state.log ||= []).push({ week: state.week, type: 'world_event', ref: `gen-${e.kind}-${state.week}`, text: e.text });
    (state.continuityWire ||= []).push({ week: state.week, text: e.text });
  }
  if (g.events.length > 80) g.events.splice(0, g.events.length - 80);
  return out;
}
