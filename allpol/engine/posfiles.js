// A game of its own for each position (batch 8). The running files a position keeps from week to week, modelled on
// the lobbyist's book of clients (lobby.js): a mayor's council, agenda, grant and budget; a provincial member's
// legislature, bills and the government's survival; a labour leader's locals, contracts, bargaining rounds and strike
// votes; a business leader's company, board, fundraising tables and trade file; the staffer's principal and the
// organiser's nominations, members and machines. Each piece of work offers two or three ways to do it, each with a
// plain preview; what happens stays in the file for later weeks, and the big moments go to the papers.
//
// p.work holds the builder's answers as the game uses them: {sector, employer, company, principalNpcId, scope}.
// p.files holds the running files. Nothing here books hours: office.doWork does that.
import { card, isActive, regard, addMemory } from './npc.js';
import { partyOf } from './parties.js';
import { ministersNow, leaderNow, govParty } from './ministry.js';
import { organiserOf } from './notables.js';
import { homeBase } from './home.js';
import { rngFor, rngFrom } from './rng.js';
import { weekOf, weekStart } from './time.js';
import { clamp, round, lowerKeep, poss, cap1 } from './util.js';
import { movePatron, patronValue } from './careers.js';
import { applyDelta } from './effects.js';
import { presentDefault } from './record.js';
import { logLive } from './liverecord.js';

const F = (o) => Object.freeze(o);
const posOf = (state) => state.player.position || 'mp';
const wire = (state, text) => { (state.continuityWire ||= []).push({ week: state.week, text }); state.log.push({ week: state.week, type: 'pos_file', text }); };
const nameOf = (state, world, id) => (id ? card(state, world, id)?.name || null : null);
const surname = (n) => String(n || '').trim().split(/\s+/).slice(-1)[0] || 'Smith';
const PROV_REGION = F({ NL: 'Atlantic', PE: 'Atlantic', NS: 'Atlantic', NB: 'Atlantic', QC: 'Quebec', ON: 'Ontario', MB: 'Prairies', SK: 'Prairies', AB: 'Prairies', BC: 'BC', YT: 'North', NT: 'North' });
const PROV_NAME = F({ ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'the Yukon', NT: 'the Northwest Territories' });
export const LEGISLATURES = F({
  ON: 'Queen\'s Park', QC: 'the National Assembly', NS: 'Province House', NB: 'the Legislative Assembly in Fredericton', PE: 'Province House', NL: 'the Confederation Building',
  MB: 'the Legislature on Broadway', SK: 'the Legislature in Regina', AB: 'the Legislature in Edmonton', BC: 'the Legislature in Victoria', YT: 'the Territorial Council', NT: 'the Territorial Council',
});

/** A plausible name for a person of the region (names data; no real person). */
export function personName(world, rng, region = 'Ontario', lang = 'en', used = new Set()) {
  const L = lang === 'fr' ? 'fr' : 'en';
  for (let i = 0; i < 20; i++) {
    const g = rng.chance(0.3) ? 'f' : 'm';
    const dec = rng.pick(['1920s', '1930s', '1940s']);
    const first = world.names?.first?.[L]?.[g]?.[dec] || world.names?.first?.en?.[g]?.[dec] || ['Pat', 'Bill', 'Jean'];
    const last = world.names?.last?.[region]?.[L] || world.names?.last?.[region]?.en || world.names?.last?.Ontario?.en || ['Martin', 'Wilson'];
    const n = `${rng.pick(first)} ${rng.pick(last)}`;
    if (!used.has(n)) { used.add(n); return n; }
  }
  return `${rng.pick(['Pat', 'Bill', 'Anne'])} ${rng.pick(['Wilson', 'Côté', 'Martin'])}`;
}

// ------------------------------------------------------------------------------------------------ the builder's answers
// The sectors a labour or business leader can have (life.js JOB), each with the employers and towns that go with it.
export const UNION_SECTORS = F({
  steel: { union: 'the United Steelworkers', employers: [['Hamilton', 'Stelco'], ['Sudbury', 'Inco'], ['Sault Ste. Marie', 'Algoma Steel'], ['Hamilton', 'Dofasco'], ['Trail', 'Cominco'], ['Sydney', 'Sydney Steel']], word: 'steelworkers and miners' },
  auto: { union: 'the United Auto Workers, Canadian region', employers: [['Oshawa', 'General Motors of Canada'], ['Windsor', 'Chrysler Canada'], ['Oakville', 'Ford of Canada'], ['Brantford', 'Massey-Ferguson'], ['St. Catharines', 'General Motors of Canada']], word: 'auto workers' },
  public: { union: 'the Public Service Alliance of Canada', employers: [['Ottawa', 'the Treasury Board'], ['Hull', 'the Treasury Board'], ['Moncton', 'the Treasury Board'], ['Winnipeg', 'the Treasury Board']], word: 'federal public servants' },
  post: { union: 'the Canadian Union of Postal Workers', employers: [['Montreal', 'the Post Office Department'], ['Toronto', 'the Post Office Department'], ['Winnipeg', 'the Post Office Department'], ['Vancouver', 'the Post Office Department']], word: 'inside postal workers' },
  woods: { union: 'the Canadian Paperworkers Union', employers: [['Kapuskasing', 'Spruce Falls Power and Paper'], ['Port Alberni', 'MacMillan Bloedel'], ['Iroquois Falls', 'Abitibi-Price'], ['Corner Brook', 'Bowater'], ['Trois-Rivières', 'Consolidated-Bathurst']], word: 'mill and woods workers' },
  fish: { union: 'the Fishermen, Food and Allied Workers', employers: [['Burin', 'Fishery Products'], ['Lunenburg', 'National Sea Products'], ['Prince Rupert', 'B.C. Packers'], ['Caraquet', 'the Caraquet fish plant co-op']], word: 'fishermen and plant workers' },
});
export const BIZ_SECTORS = F({
  retail: { company: (s) => `${s}'s Stores Limited`, employees: 600, trade: 'the sales tax on clothing and shoes', word: 'a chain of stores' },
  making: { company: (s) => `${s} Manufacturing Limited`, employees: 400, trade: 'the tariff on imported machinery', word: 'a factory' },
  oil: { company: (s) => `${s} Resources Limited`, employees: 150, trade: 'the wellhead price of Alberta oil', word: 'an oil and gas company' },
  building: { company: (s) => `${s} Developments Limited`, employees: 250, trade: 'the capital cost allowance on rental housing', word: 'a building company' },
  money: { company: (s) => `${s} Trust Company`, employees: 300, trade: 'the revision of the Bank Act', word: 'a trust company' },
  food: { company: (s) => `${s} Foods Limited`, employees: 350, trade: 'the Crow rate and the freight on feed grain', word: 'a food company' },
});
const UNION_BY_REGION = F({ Ontario: 'steel', Quebec: 'public', BC: 'woods', Atlantic: 'fish', Prairies: 'public', North: 'steel' });
const STAFFER_SCOPE = F({ leader: 'the leader\'s office', minister: 'a minister\'s or critic\'s office', hq: 'party headquarters', research: 'the caucus research bureau' });

/** The principal a staffer works for, from the builder's answer: the leader, a minister or critic, the national director, the caucus chair. */
function pickPrincipal(state, world, scope) {
  const p = state.player, party = p.party;
  const live = (id) => id && id !== p.id && isActive(state, world, id);
  if (scope === 'leader' && live(leaderNow(state, party))) return { id: leaderNow(state, party), title: 'the leader' };
  if (scope === 'hq') { const d = organiserOf(state, world, party); if (live(d)) return { id: d, title: 'the national director' }; }
  if (scope === 'minister' && party === govParty(state)) {
    const ms = ministersNow(state, world).filter((m) => live(m.npcId) && m.title !== 'Prime Minister');
    if (ms.length) { const m = ms[(state.seed >>> 0) % ms.length]; return { id: m.npcId, title: m.title }; }
  }
  // a critic, or (research bureau) the caucus chair: a sitting member of the party
  const mps = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => live(id) && partyOf(state, world, id) === party && id !== leaderNow(state, party));
  if (mps.length) { const id = mps.slice().sort()[(state.seed >>> 0) % mps.length]; return { id, title: scope === 'research' ? 'the caucus chair' : 'the critic' }; }
  return live(leaderNow(state, party)) ? { id: leaderNow(state, party), title: 'the leader' } : { id: null, title: 'your principal' };
}

/** The builder's answers as the game uses them (made once, kept in p.work; the principal follows a vacancy). */
export function workProfile(state, world) {
  const p = state.player, P = posOf(state);
  const job = p.life?.job || null;
  const hb = homeBase(state, world);
  const rng = rngFrom(state.seed, 'work-profile', p.id);
  if (!p.work || p.work.position !== P) {
    const w = { position: P, sector: null, employer: null, company: null, principalNpcId: null, principalTitle: null, scope: null };
    const sur = surname(p.name);
    if (P === 'union') {
      w.sector = UNION_SECTORS[job] ? job : UNION_BY_REGION[PROV_REGION[hb.prov] || 'Ontario'] || 'steel';
      const S = UNION_SECTORS[w.sector];
      w.company = S.union; w.employer = S.employers[0][1]; w.scope = S.word;
    } else if (P === 'business') {
      w.sector = BIZ_SECTORS[job] ? job : 'making';
      w.company = BIZ_SECTORS[w.sector].company(sur); w.employer = w.company; w.scope = BIZ_SECTORS[w.sector].word;
    } else if (P === 'lobbyist') {
      w.sector = job || 'makers'; w.company = `${sur} and Associates`; w.employer = w.company; w.scope = 'government relations';
    } else if (P === 'staffer') {
      w.scope = STAFFER_SCOPE[job] ? job : 'minister';
      w.sector = 'politics';
    } else if (P === 'organiser') {
      w.scope = ['riding', 'region', 'province'].includes(job) ? job : 'region';
      w.sector = 'politics'; w.employer = 'the party\'s national office';
    } else if (P === 'mayor') { w.sector = 'municipal'; w.employer = `the ${p.present?.place || hb.town} City Hall`; w.scope = p.present?.place || hb.town; }
    else if (P === 'mla') { w.sector = 'provincial'; w.employer = LEGISLATURES[p.present?.prov || hb.prov] || 'the legislature'; w.scope = PROV_NAME[p.present?.prov || hb.prov]; }
    else if (P === 'media') { w.sector = 'press'; w.employer = world.outletById?.[p.outlet]?.name || 'the paper'; w.scope = job || 'hill'; }
    else if (P === 'senator') { w.sector = 'senate'; w.employer = 'the Senate'; w.scope = PROV_NAME[p.division] || 'the region'; }
    void rng;
    p.work = w;
  }
  const w = p.work;
  if (P === 'staffer' || P === 'organiser') {
    if (!w.principalNpcId || !isActive(state, world, w.principalNpcId)) {
      const pr = P === 'organiser' ? { id: organiserOf(state, world, p.party), title: 'the national director' } : pickPrincipal(state, world, w.scope);
      w.principalNpcId = pr.id; w.principalTitle = pr.title; w.principalName = nameOf(state, world, pr.id);
      if (P === 'staffer') w.employer = w.scope === 'leader' ? `the office of ${nameOf(state, world, pr.id) || 'the leader'}` : w.scope === 'hq' ? 'party headquarters' : w.scope === 'research' ? 'the caucus research bureau' : `the office of ${nameOf(state, world, pr.id) || 'your principal'}, ${pr.title}`;
    }
  }
  return w;
}
/** The principal's name and title (staffer, organiser), or null. */
export function principalOf(state, world) {
  const w = workProfile(state, world);
  if (!w.principalNpcId) return null;
  return { id: w.principalNpcId, name: nameOf(state, world, w.principalNpcId) || 'your principal', title: w.principalTitle || 'your principal', regard: round(regard(state, world, w.principalNpcId), 1) };
}
/** Move the principal's regard (an immediate memory) and keep the principal bar in step with it. */
export function movePrincipal(state, world, amount, what) {
  const pr = principalOf(state, world);
  if (!pr || !amount) return 0;
  addMemory(state, world, pr.id, { what: String(what).slice(0, 110), effect: amount, salience: 2, tags: ['principal'] }, { spread: false });
  const patron = posOf(state) === 'organiser' ? 'director' : 'principal';
  movePatron(state, patron, amount * 0.8, what);
  return amount;
}

// ------------------------------------------------------------------------------------------------ the files
const BYLAWS = ['the downtown parking by-law', 'the east-end zoning by-law', 'the arena levy', 'the transit fare by-law', 'the sign by-law', 'the water-meter by-law', 'the snow-clearing contract', 'the heritage designation of the old post office', 'the industrial park servicing by-law', 'the dog-licence by-law', 'the sidewalk-repair levy', 'the library expansion by-law'];
const GRANTS = [['the new arena roof', 'the Community Services Contribution Program', 1.4], ['the sewage treatment plant', 'the Municipal Infrastructure Program', 3.2], ['the airport terminal', 'Transport Canada\'s small airports fund', 2.1], ['the harbour front', 'the Department of Regional Economic Expansion', 2.6], ['the seniors\' housing on the old school lot', 'CMHC\'s non-profit housing program', 1.8]];
export const GRANT_STAGES = F(['drafting the application', 'filed with the province', 'at the federal department', 'on the minister\'s desk', 'approved', 'refused']);
const PROV_BILLS = ['a bill on rent review', 'a bill to amend the Highway Traffic Act', 'a bill on French-language services', 'a bill to merge two school boards', 'a bill on farm credit', 'a bill on occupational health and safety', 'a bill to regulate condominium sales', 'a bill on the provincial hydro rates', 'a bill on mining royalties', 'a bill on day care standards'];
export const BILL_STAGES = F(['first reading', 'second reading', 'committee', 'third reading', 'royal assent', 'died on the order paper']);
export const TRADE_STAGES = F(['a brief at the department', 'on the minister\'s desk', 'before the cabinet committee', 'decided in your favour', 'decided against you']);
const COUNCIL_WORDS = F({ with: 'with you', swing: 'undecided', against: 'against you' });

const civicDue = (state, po) => {
  const iso = String(po?.nextElection || '').match(/^(\d{4}-\d{2})(-\d{2})?/);
  const w = iso ? weekOf(`${iso[1]}${iso[2] || '-15'}`) : state.week + 52;
  return w > state.week + 1 ? w : state.week + 52;
};

function makeMayorFiles(state, world, rng) {
  const p = state.player, po = p.present || {};
  { const due = civicDue(state, po); if (p.present && Number.isFinite(due)) p.present.nextElection = weekStart(due); }
  const region = PROV_REGION[po.prov] || 'Ontario', lang = po.prov === 'QC' ? 'fr' : 'en';
  const used = new Set([p.name]);
  const n = 6;
  const withN = po.council === 'with' ? 4 : po.council === 'against' ? 1 : 2;
  const againstN = po.council === 'against' ? 4 : po.council === 'with' ? 1 : 2;
  const members = Array.from({ length: n }, (_, i) => ({ id: `cl${i + 1}`, name: personName(world, rng, region, lang, used), ward: i + 1, lean: i < withN ? 'with' : i >= n - againstN ? 'against' : 'swing', since: 1970 + rng.int(0, 8) }));
  const grant = rng.pick(GRANTS);
  return {
    kind: 'council', place: po.place || homeBase(state, world).town, prov: po.prov || homeBase(state, world).prov,
    council: { members, nextMeeting: state.week + 1, minutes: [] },
    agenda: rng.shuffle(BYLAWS.slice()).slice(0, 3).map((t, i) => ({ id: `bl${state.week}_${i}`, title: t, stage: 0, num: 1979 + 0, no: 40 + i * 7 + rng.int(0, 6) })),
    grant: { project: grant[0], program: grant[1], amount: grant[2], stage: 0, log: [] },
    budget: { year: 1980, millRate: round(48 + rng.next() * 12, 1), shortfall: rng.int(3, 9) * 100000, stage: 'draft' },
    civic: { kind: 'municipal', dueWeek: civicDue(state, po), acts: {}, momentum: 0, rival: personName(world, rng, region, lang, used), held: [] },
  };
}
function makeMlaFiles(state, world, rng) {
  const p = state.player, po = p.present || {};
  const prov = po.prov || homeBase(state, world).prov;
  const pv = (world.provincesData || []).find((x) => x.code === prov) || {};
  const region = PROV_REGION[prov] || 'Ontario', lang = prov === 'QC' ? 'fr' : 'en';
  const used = new Set([p.name]);
  const total = po.total || pv.seatsLegislature || 100;
  const govSeats = (() => { const st = pv.standings || {}; const gp = pv.premier?.party; return st[gp] || Math.round(total * 0.55); })();
  const side = po.side || (pv.premier?.party === p.party ? 'government' : 'opposition');
  const members = [
    { id: 'm1', name: pv.premier?.name || personName(world, rng, region, lang, used), role: 'Premier', side: 'government', real: !!pv.premier?.name },
    { id: 'm2', name: personName(world, rng, region, lang, used), role: 'Treasurer', side: 'government' },
    { id: 'm3', name: personName(world, rng, region, lang, used), role: 'Minister of Health', side: 'government' },
    { id: 'm4', name: pv.oppositionLeader?.name || personName(world, rng, region, lang, used), role: 'Leader of the Opposition', side: 'opposition', real: !!pv.oppositionLeader?.name },
    { id: 'm5', name: personName(world, rng, region, lang, used), role: side === 'government' ? 'the government House leader' : 'your party\'s House leader', side },
    { id: 'm6', name: personName(world, rng, region, lang, used), role: 'Speaker', side: 'chair' },
  ];
  const minority = govSeats * 2 <= total;
  return {
    kind: 'legislature', prov, name: LEGISLATURES[prov] || 'the legislature', side,
    leg: { members, seats: { gov: govSeats, opp: total - govSeats }, total, minority, survival: minority ? 55 : 85, sitting: true, qp: [] },
    bills: rng.shuffle(PROV_BILLS.slice()).slice(0, 3).map((t, i) => ({ id: `pb${i}`, title: t, stage: i === 0 ? 1 : 0, mine: i === 0, sponsor: i === 0 ? 'you' : side === 'government' ? 'the government' : 'the government' })),
    questions: [],
    civic: { kind: 'provincial', dueWeek: civicDue(state, po), acts: {}, momentum: 0, rival: personName(world, rng, region, lang, used), held: [] },
  };
}
function makeUnionFiles(state, world, rng) {
  const w = workProfile(state, world);
  const S = UNION_SECTORS[w.sector] || UNION_SECTORS.steel;
  const emps = rng.shuffle(S.employers.slice(1)).slice(0, 2);
  const list = [S.employers[0], ...emps];
  return {
    kind: 'union', union: S.union, sector: w.sector, strikeFund: 1800000,
    locals: list.map(([town, employer], i) => ({ id: `loc${i}`, no: 100 + rng.int(1, 899), town, employer, members: rng.int(4, 30) * 100, expires: state.week + (i === 0 ? 3 : 14 + i * 9 + rng.int(0, 6)), status: i === 0 ? 'bargaining' : 'contract', ask: round(11 + rng.next() * 3, 1), offer: round(5 + rng.next() * 2, 1), round: 0, log: [] })),
    clc: { week: Math.max(state.week + 6, weekOf('1980-05-12')), delegates: 0, done: false },
  };
}
function makeBizFiles(state, world, rng) {
  const w = workProfile(state, world);
  const B = BIZ_SECTORS[w.sector] || BIZ_SECTORS.making;
  const used = new Set([state.player.name]);
  const region = PROV_REGION[homeBase(state, world).prov] || 'Ontario';
  const emp = Math.round(B.employees * (0.8 + rng.next() * 0.5));
  return {
    kind: 'firm', company: { name: w.company, sector: w.sector, employees: emp, payroll: emp * 14500, mood: 55, board: [0, 1, 2].map(() => personName(world, rng, region, 'en', used)), quarters: [] },
    fundraising: { party: state.player.party, target: 30, sold: 0, dinnerWeek: state.week + 8, raised: 0, held: [] },
    trade: { title: B.trade, stage: 0, log: [] },
  };
}
function makeOrgFiles(state, world, rng) {
  return { kind: 'national', signed: 0, captains: 0, nominations: [], machines: {}, delegates: 0, target: 300, log: [] , seed: rng.int(1, 9) };
}
function makeStafferFiles(state, world) {
  return { kind: 'war_room', qpBooks: 0, leaks: [], lines: [], log: [] };
}

/** The position's running files (made once; a change of career starts new ones). */
export function ensureFiles(state, world) {
  const p = state.player, P = posOf(state);
  workProfile(state, world);
  if (p.files?.position === P) return p.files;
  const rng = rngFor(state, 'files', P);
  // a mayor or a provincial member always holds a present office (a career change, an older save)
  if ((P === 'mayor' || P === 'mla') && !p.present) p.present = presentDefault(world, { position: P, party: p.party, hometown: p.home?.town || p.hometown, life: p.life }, p.home || homeBase(state, world));
  const make = { mayor: makeMayorFiles, mla: makeMlaFiles, union: makeUnionFiles, business: makeBizFiles, organiser: makeOrgFiles, staffer: makeStafferFiles }[P];
  p.files = { position: P, ...(make ? make(state, world, rng) : {}) };
  return p.files;
}

// ------------------------------------------------------------------------------------------------ what each piece of work offers
const O = (id, label, preview) => ({ id, label, preview });
const leadLocal = (f) => (f.locals || []).find((l) => ['bargaining', 'vote', 'mandate', 'strike', 'impasse'].includes(l.status)) || null;
const nextBylaw = (f) => (f.agenda || []).find((b) => b.stage < 3) || null;
const myBill = (f) => (f.bills || []).find((b) => b.stage < 4) || null;
const vacantNominations = (state, world) => {
  const party = state.player.party;
  return (world.ridings || []).filter((r) => !state.cands?.[r.id]?.[party] && state.ridings?.[r.id]?.mp && partyOf(state, world, state.ridings[r.id].mp) !== party).slice(0, 40);
};
const calledBy = (state) => Object.values(state.house?.byElections || {}).filter((b) => b.status === 'called').sort((a, b) => a.pollingWeek - b.pollingWeek)[0] || null;
const openRaceOf = (state) => (state.races || []).find((r) => r.status === 'open' && r.party === state.player.party) || null;

/**
 * Decorate one piece of a position's own work with this week's file: the label with the names in it, whether it is
 * open (and why not), and the 2–3 ways to do it, each with a plain preview.
 */
export function fileWork(state, world, W) {
  const f = ensureFiles(state, world), P = posOf(state);
  const x = { ...W };
  const out = () => x;
  const pr = (P === 'staffer' || P === 'organiser') ? principalOf(state, world) : null;
  const prN = pr?.name || 'your principal';
  const lost = f.civic?.lost && state.week < f.civic.dueWeek;
  switch (W.id) {
    // ---- the staffer: everything is for a named principal
    case 'staff_qpbook': x.label = `Draft ${poss(prN)} Question Period book`; x.options = [O('safe', 'Lines that cannot go wrong', 'Fewer surprises; your principal is grateful rather than impressed.'), O('sharp', 'Lines with an edge', 'A clip on the news if it lands; your principal takes the blame, and so do you, if it does not.')]; if (!state.house?.sitting) { x.available = false; x.why = 'The House is not sitting: no Question Period to prepare.'; } return out();
    case 'staff_scrum': x.label = `Prepare ${prN} for the scrum`; x.options = [O('drill', 'Drill the three hard questions', 'Steady answers; little news.'), O('line', 'One memorable line', 'The line leads the newscast if it works.')]; return out();
    case 'staff_throne': x.label = `Write ${poss(prN)} reply to the Speech from the Throne`; x.options = [O('broad', 'The broad case', 'A speech for the record; the caucus likes it.'), O('attack', 'Take the speech apart', 'The Gallery quotes it; the other side remembers it.')]; return out();
    case 'staff_warroom': x.label = 'Run the war room this week'; x.options = [O('rebut', 'Rebut every story by noon', 'The caucus is armed; the papers find you tiresome.'), O('pick', 'Pick one fight and win it', 'One story turned; the rest left alone.')]; return out();
    case 'staff_research': x.label = 'Brief the research bureau'; x.options = [O('numbers', 'Ask for the numbers', 'A briefing book with figures your principal will use for a month.'), O('angle', 'Ask for an angle', 'Something nobody else has; it may not stand up.')]; return out();
    case 'staff_leak': x.label = 'Leak a story, or kill one'; x.options = [O('leak', 'Leak it to a friendly reporter', 'The other side is wrong-footed for a week. If it is traced to you, your principal pays.'), O('kill', 'Kill the story about your side', 'A call to the desk and a better story offered in its place.')]; return out();
    // ---- the organiser
    case 'org_members': x.label = 'Sign up members'; x.note = `${f.signed || 0} signed toward the national director's ${f.target || 300}. ${x.note}`; x.options = [O('kitchen', 'Kitchen-table drive', 'Slow and solid: members who stay.'), O('instant', 'Instant members at a church supper', 'Big numbers; half will not renew.')]; return out();
    case 'org_recruit': {
      const v = vacantNominations(state, world); const r = v[(state.week + (f.seed || 0)) % Math.max(1, v.length)];
      if (!r) { x.available = false; x.why = 'Every riding has a candidate of yours.'; return out(); }
      x.label = `Find a candidate for ${r.name}`; x.ridingId = r.id; x.note = `The party has nobody nominated in ${r.name}. ${x.note}`;
      x.options = [O('local', 'The local name everyone knows', 'Wins the nomination easily; may not win the seat.'), O('star', 'A star from outside', 'Headlines, and a fight with the local association.')]; return out();
    }
    case 'org_nomination': {
      const nom = (f.nominations || []).find((n) => n.status === 'found');
      if (!nom) { x.available = false; x.why = 'Find a candidate first: then the meeting can be called.'; return out(); }
      x.label = `Run the nomination meeting in ${world.ridingById[nom.ridingId]?.name || 'the riding'}`; x.nomId = nom.ridingId;
      x.options = [O('open', 'An open meeting', 'A contest if anyone wants one; the winner has a real association.'), O('fix', 'Make sure your candidate wins', 'Done by ten o\'clock; the losers write to the leader.')]; return out();
    }
    case 'org_bymachine': { const be = calledBy(state); if (!be) { x.available = false; x.why = 'No by-election is called just now.'; return out(); } x.label = `Build the by-election machine in ${world.ridingById[be.ridingId]?.name || 'the riding'}`; x.byRid = be.ridingId; x.options = [O('phones', 'Phone banks and lists', 'Steady gains on the count.'), O('bus', 'Bus in volunteers from the region', 'A big push; the locals feel shoved aside.')]; return out(); }
    case 'org_field': x.label = 'Train poll captains'; x.note = `${f.captains || 0} trained so far. ${x.note}`; x.options = [O('school', 'A Saturday field school', 'Thirty captains who know the drill.'), O('ride', 'Ride along on the old hands\' canvass', 'Fewer, but the best of them.')]; return out();
    case 'org_delegates': { const r = openRaceOf(state); x.label = r ? `Deliver delegates for the ${state.player.party} leadership convention` : 'Deliver delegates to the next convention'; x.note = `${f.delegates || 0} delegates pledged through you. ${x.note}`; x.options = [O('slate', 'Run a slate at the delegate meetings', 'More delegates; the losing camp remembers.'), O('fair', 'Keep the meetings fair', 'Fewer delegates; the party trusts you after.')]; return out(); }
    // ---- the mayor
    case 'mayor_council': { if (lost) { x.available = false; x.why = 'You lost City Hall: the next municipal election is your way back.'; return out(); } const b = nextBylaw(f); if (!b) { x.available = false; x.why = 'Nothing on the agenda: council meets on routine business.'; return out(); } x.label = `Chair council: ${b.title} at ${['first', 'second', 'third'][Math.min(2, b.stage)]} reading`; x.bylaw = b.id; x.topicAuto = b.title; x.options = mayorVoteOpts(f); return out(); }
    case 'mayor_ottawa': { if (lost) { x.available = false; x.why = 'You lost City Hall.'; return out(); } const g = f.grant; if (!g || g.stage >= 4) { x.label = 'Take the town\'s case to Ottawa'; x.options = [O('new', 'Start a new application', 'Another project, another year of letters.')]; return out(); } x.label = `Take ${g.project} to Ottawa (${GRANT_STAGES[g.stage]})`; x.topicAuto = g.project; x.options = [O('delegation', 'Bring a delegation of council', 'Council shares the credit and stays with you; slower.'), O('mp', 'Go through the local MP', 'Quiet and quick if the MP is on side.'), O('public', 'Go public with it', 'The papers carry it; Ottawa may dig in.')]; return out(); }
    case 'mayor_budget': { if (lost) { x.available = false; x.why = 'You lost City Hall.'; return out(); } const bu = f.budget; if (bu.stage === 'adopted') { x.available = false; x.why = `The ${bu.year - 1} budget is adopted; the ${bu.year} budget comes forward in the new year.`; return out(); } x.label = `Bring down the ${bu.year} municipal budget`; x.note = `A shortfall of $${bu.shortfall.toLocaleString('en-CA')} at a mill rate of ${bu.millRate}. ${x.note}`; x.options = [O('hold', 'Hold the mill rate', 'Ratepayers pleased; the shortfall comes back next year with interest.'), O('raise', 'Raise the mill rate', 'Services kept; the ratepayers\' association is at the next meeting.'), O('cut', 'Cut services to balance it', 'Taxes held; the cuts have names and addresses.')]; return out(); }
    case 'mayor_ribbon': x.options = [O('short', 'Keep it short', 'Pictures and goodwill.'), O('announce', 'Announce something with it', 'News, if you have something to announce.')]; return out();
    // ---- the provincial member
    case 'mla_question': { if (lost) { x.available = false; x.why = 'You lost your seat.'; return out(); } x.options = [O('minister', 'Go after the minister', f.side === 'opposition' ? 'The press gallery carries it; the government is shaken.' : 'From your own side: the minister will not thank you.'), O('local', 'A constituent\'s case', 'Good at home; less in the capital.'), O('ottawa', 'Ask what Ottawa owes the province', 'Both governments notice.')]; return out(); }
    case 'mla_bill': { if (lost) { x.available = false; x.why = 'You lost your seat.'; return out(); } const b = myBill(f); if (!b) { x.available = false; x.why = 'No bill of yours before the House.'; return out(); } x.label = `Move ${b.title} (${BILL_STAGES[b.stage]})`; x.bill = b.id; x.topicAuto = b.title; x.options = [O('push', 'Push it through this stage', 'Progress if the House is with you.'), O('amend', 'Accept amendments to win votes', 'Slower and smaller, but surer.'), O('delay', 'Hold it back for a better week', 'Nothing lost; nothing gained.')]; return out(); }
    case 'mla_file': if (lost) { x.available = false; x.why = 'You lost your seat.'; } x.options = [O('officials', 'Work it with the officials', 'Slow, and it holds.'), O('minister', 'Go straight to the federal minister', 'Faster if it works; the officials remember being skipped.')]; return out();
    case 'mla_organise': if (lost) { x.available = false; x.why = 'You lost your seat.'; } x.options = [O('lists', 'Lend the lists', 'Names and numbers; little risk.'), O('people', 'Lend your people for a weekend', 'More done; your own captains are tired for your own fight.')]; return out();
    case 'union_rally': x.options = [O('steps', 'On the legislature steps', 'The cameras come; the government notices.'), O('gate', 'At the plant gate', 'The members come; the employer notices.')]; return out();
    case 'union_endorse': x.options = [O('party', 'Endorse the party', 'Volunteers and a cheque; the members who vote otherwise grumble.'), O('candidates', 'Endorse candidates one by one', 'Fewer enemies; less weight.')]; return out();
    case 'biz_chamber': x.options = [O('numbers', 'Give them the numbers', 'The business page quotes you.'), O('ottawa', 'Take on Ottawa', 'The room applauds; a minister reads it.')]; return out();
    case 'org_list': x.options = [O('purge', 'Strike the dead and the moved', 'Clean lists; fewer names.'), O('call', 'Call every name before striking it', 'Slower; some come back as members.')]; return out();
    // ---- labour
    case 'union_bargain': {
      const L = leadLocal(f);
      if (!L) { x.available = false; x.why = 'Every contract is signed: the next one opens in a few weeks.'; return out(); }
      x.local = L.id; x.label = `${L.status === 'strike' ? 'The strike at' : L.status === 'vote' ? 'The strike vote at' : 'Bargain with'} ${L.employer} (Local ${L.no}, ${L.town})`;
      x.note = `Offer on the table: ${L.offer}% a year; the members want ${L.ask}%. ${L.status === 'mandate' ? 'You have a strike mandate.' : L.status === 'strike' ? `On strike for ${state.week - L.strikeWeek} week(s); the strike fund pays out every week.` : ''}`.trim();
      x.options = L.status === 'strike' ? [O('hold', 'Hold the line', 'The employer moves a little more; the fund goes down.'), O('settle', 'Take the offer back to the members', 'The strike ends at what is on the table.')]
        : L.status === 'mandate' ? [O('strike', 'Call the strike', 'Pickets at the gate; the papers, the minister and the members all watching.'), O('hold', 'Use the mandate at the table', 'The offer moves; no one walks out yet.'), O('settle', 'Settle now', 'A contract at what is on the table.')]
        : L.status === 'vote' ? [O('campaign', 'Campaign for a strong vote', 'A bigger yes.'), O('settle', 'Call off the vote and settle', 'The members may not thank you.')]
        : [O('hold', 'Press for the members\' figure', 'The offer creeps up; the deadline comes closer.'), O('vote', 'Call a strike vote', 'The result comes in next week; a strong yes moves the employer.'), O('settle', 'Take the offer', 'A contract now, at less than they asked.')];
      return out();
    }
    case 'union_clc': { const c = f.clc; if (!c || c.done || c.week - state.week > 8) { x.available = false; x.why = c && !c.done ? `The CLC convention is in ${Math.max(0, c.week - state.week)} weeks.` : 'The CLC convention has met.'; return out(); } x.label = 'Take your delegates to the CLC convention'; x.options = [O('resolution', 'Move a resolution on the floor', 'Your union\'s cause in the papers.'), O('slate', 'Run for the executive council', 'A seat at the top of the labour movement if you win.')]; return out(); }
    // ---- business
    case 'biz_dinner': { const fr = f.fundraising; x.label = `Sell tables for the ${fr.party} dinner (${fr.sold} of ${fr.target})`; x.note = `The dinner is in week ${fr.dinnerWeek}. ${x.note}`; x.options = [O('phone', 'Telephone the list yourself', 'Steady sales; your evenings gone.'), O('board', 'Ask the board to buy tables', 'Quick sales; the board notices it is being asked.'), O('leader', 'Book the leader as the speaker', 'A full room if the leader comes; nothing if the leader cancels.')]; return out(); }
    case 'biz_board': { const c = f.company; x.label = `Meet the board of ${c.name}`; x.note = `${c.employees} on the payroll ($${Math.round(c.payroll / 1000).toLocaleString('en-CA')} thousand a year). The board's mood: ${c.mood >= 65 ? 'content' : c.mood >= 40 ? 'watchful' : 'restless'}.`; x.options = [O('expand', 'Propose an expansion', 'Jobs at home; the board wants to see the money first.'), O('hold', 'Hold steady', 'The board is reassured; nothing happens.'), O('cut', 'Lay off a shift', 'The board approves; the town and the papers do not.')]; return out(); }
    case 'biz_minister': { const t = f.trade; x.label = `A word with the minister about ${t.title}`; x.topicAuto = t.title; x.note = `Where it stands: ${TRADE_STAGES[t.stage]}.`; if (t.stage >= 3) { x.available = false; x.why = `Decided: ${TRADE_STAGES[t.stage]}.`; } x.options = [O('quiet', 'Ask quietly', 'Nothing in the papers; progress if the minister likes you.'), O('coalition', 'Bring the industry with you', 'Weight in numbers; slower.'), O('public', 'Make the case in public', 'Pressure, and a minister who resents it.')]; return out(); }
    default: return out();
  }
}
function mayorVoteOpts(f) {
  const swing = f.council.members.filter((m) => m.lean === 'swing').length;
  return [O('count', 'Count the votes first', `See the ${swing} undecided councillor${swing === 1 ? '' : 's'} one by one; the vote waits until you have them.`), O('amend', 'Accept an amendment', 'Surer to pass, but a weaker by-law.'), O('call', 'Call the question', 'It passes or fails on the count as it stands.')];
}

// ------------------------------------------------------------------------------------------------ doing it
/**
 * The file's part of a piece of work, after the roll: changes the file and says what happened.
 * @returns {{lines: string[], fx: {path, amount}[], wire: string|null}}
 */
export function fileAct(state, world, W, { band = 'fine', option = null, rng } = {}) {
  const f = ensureFiles(state, world), p = state.player;
  const D = fileWork(state, world, W);
  const opt = (D.options || []).find((o) => o.id === option)?.id || (D.options || [])[0]?.id || null;
  const lines = [], fx = [];
  let wireText = null;
  const good = band !== 'rough', great = band === 'strong';
  const d = (path, amount, reason) => { if (!amount) return; if (path.startsWith('patron.')) { const got = movePatron(state, path.slice(7), amount, reason); if (got) fx.push({ path, amount: round(got, 1) }); return; } applyDelta(state, { path, amount, reason, kind: 'office' }); fx.push({ path, amount: round(amount, 1) }); };
  const pr = principalOf(state, world);
  const prN = pr?.name || 'your principal';
  const reg = (amt, what) => { if (pr) { movePrincipal(state, world, amt, what); fx.push({ path: `regard.${pr.id}`, amount: amt, label: `${prN}'s regard` }); } };
  switch (W.id) {
    case 'staff_qpbook':
      f.qpBooks = (f.qpBooks || 0) + 1;
      if (opt === 'sharp') { if (great) { reg(3, 'the QP book with the line that led the news'); lines.push(`${prN} used your line, and it led the late news. ${prN} said so in front of the whole office.`); } else if (good) { reg(1, 'a sound QP book'); lines.push(`The sharp line went unused: ${prN} read the book and chose the safe one.`); } else { reg(-2, 'a QP line that went wrong'); lines.push(`${prN} used your line and the other side had the answer ready. Both of you wear it.`); } }
      else { reg(good ? 1.5 : 0.5, 'a careful QP book'); lines.push(`The book was ready by eleven: tabs for every likely question, and ${prN} needed only two of them.`); }
      break;
    case 'staff_scrum':
      if (opt === 'line' && great) { reg(2.5, 'the line in the scrum'); d('profile', 0.5, 'Your line in the scrum'); lines.push(`${prN} delivered your line in the scrum; the clip ran on both networks.`); }
      else if (good) { reg(1.2, 'prepared for the scrum'); lines.push(`${prN} walked into the scrum knowing the three questions that came.`); }
      else { reg(-1.5, 'caught out in the scrum'); lines.push(`The fourth question was the one you had not drilled. ${prN} looked at you afterwards and said nothing.`); }
      break;
    case 'staff_throne':
      reg(good ? (opt === 'attack' && great ? 3 : 1.5) : -1, 'the reply to the Throne Speech'); if (opt === 'attack' && good) d('press', 0.5, 'The reply was quoted');
      lines.push(good ? `${prN} gave your reply to the Throne Speech with two changes and one ad-lib, ${opt === 'attack' ? 'and the Gallery quoted the paragraph that took the speech apart' : 'and the caucus thumped its desks'}.` : `${prN} cut your draft by half in the car, and the half that was left was not the better half.`);
      break;
    case 'staff_warroom':
      f.lines = [...(f.lines || []), state.week].slice(-12);
      reg(good ? 1 : -0.5, 'the war room'); d('caucus', good ? 0.8 : -0.3, 'The morning line from the war room');
      lines.push(opt === 'pick' ? (good ? 'You picked one story and turned it: by the evening the other side was answering your question.' : 'The one fight you picked was the one you lost.') : (good ? 'Every story had a rebuttal by noon, and every member had it in a pocket.' : 'The rebuttals went out late and read like it.'));
      break;
    case 'staff_research':
      reg(good ? 1 : 0, 'a research briefing'); d('leader.competence', good ? 0.5 : 0, 'A research briefing');
      lines.push(opt === 'angle' ? (great ? 'The bureau found a figure nobody else had: the department\'s own projection, buried in an annex.' : good ? 'The angle was thin, but it was an angle.' : 'The angle fell apart when a second researcher checked it.') : 'The bureau delivered a briefing book with the numbers, and the numbers were right.');
      break;
    case 'staff_leak': {
      if (opt === 'leak') {
        const traced = !good && rng.chance(0.6);
        f.leaks = [...(f.leaks || []), { week: state.week, traced }];
        if (traced) { reg(-3, 'a leak traced back to the office'); d('rumour', 0.6, 'A leak traced to you'); lines.push('The leak was traced to the office by the weekend. Your principal took the question in the scrum and you took the blame in the office.'); }
        else { reg(good ? 1.5 : 0.5, 'a well-placed leak'); d('press', 0.6, 'A story placed with a friendly reporter'); lines.push('The story ran under someone else\'s byline on Thursday, and the other side spent Friday answering it.'); wireText = good ? `A ${lowerKeep(['confidential memorandum', 'cabinet document', 'draft report'][state.week % 3])} reaches the press; the government is asked to explain it.` : null; }
      } else { reg(good ? 1.5 : -0.5, good ? 'a story killed' : 'a story that ran anyway'); lines.push(good ? 'You offered the desk a better story by the deadline, and the one about your side ran on page fourteen, if at all.' : 'The story ran anyway, with a line saying the office had tried to stop it.'); }
      break;
    }
    case 'org_members': {
      const n = Math.round((opt === 'instant' ? 70 : 40) * (great ? 1.4 : good ? 1 : 0.4));
      f.signed = (f.signed || 0) + n; d('partyBase', n / 40, 'New members'); reg(good ? 1 : -0.5, `${n} new members`);
      lines.push(`${n} new members signed${opt === 'instant' ? ', half of them at one church supper' : ', at kitchen tables'}: ${f.signed} toward the director's ${f.target}.`);
      if (f.signed >= f.target && !f.targetMet) { f.targetMet = state.week; reg(3, 'met the membership target'); lines.push(`The national director's target of ${f.target} is met.`); }
      break;
    }
    case 'org_recruit': {
      const r = world.ridingById[D.ridingId];
      if (r && good) { f.nominations = [...(f.nominations || []), { ridingId: r.id, status: 'found', who: personName(world, rng, r.region || 'Ontario', r.language === 'francophone' ? 'fr' : 'en'), kind: opt, week: state.week }]; reg(1.5, `found a candidate for ${r.name}`); lines.push(`${f.nominations.slice(-1)[0].who} will stand for the nomination in ${r.name}. The meeting is yours to call.`); }
      else { reg(-0.5, `no candidate for ${r?.name || 'the riding'}`); lines.push(`Nobody in ${r?.name || 'the riding'} would say yes this week.`); }
      break;
    }
    case 'org_nomination': {
      const nom = (f.nominations || []).find((n) => n.ridingId === D.nomId && n.status === 'found');
      if (nom) {
        nom.status = 'nominated'; nom.week = state.week;
        const row = (state.cands ||= {})[nom.ridingId] ||= {};
        row[p.party] = { n: nom.who, by: 'organiser', week: state.week };
        reg(opt === 'fix' ? 1 : 2, `ran the nomination meeting in ${world.ridingById[nom.ridingId]?.name}`);
        if (opt === 'fix') d('partyBase', -0.5, 'A nomination meeting with one possible result');
        wireText = `${nom.who} is nominated as the ${p.party} candidate in ${world.ridingById[nom.ridingId]?.name}${opt === 'open' ? ' after a contested meeting' : ''}.`;
        lines.push(wireText);
      }
      break;
    }
    case 'org_bymachine': {
      const be = state.house?.byElections?.[D.byRid];
      if (be) { be.playerHours = (be.playerHours || 0) + (opt === 'bus' ? 8 : 5) * (good ? 1 : 0.4); (be.log ||= []).push({ week: state.week, text: `The ${p.party} machine in ${world.ridingById[be.ridingId]?.name} has a new organiser: ${p.name}.` }); }
      f.machines = { ...(f.machines || {}), [D.byRid]: ((f.machines || {})[D.byRid] || 0) + 1 };
      reg(good ? 1.5 : 0, 'the by-election machine');
      lines.push(opt === 'bus' ? 'Three busloads came in from the region on Saturday; the local organisers watched them take over the committee room.' : 'Phone banks in two church basements, and lists that were right for once.');
      break;
    }
    case 'org_field': f.captains = (f.captains || 0) + (good ? (opt === 'school' ? 30 : 12) : 6); lines.push(`${f.captains} poll captains trained so far.`); reg(good ? 1 : 0, 'trained poll captains'); break;
    case 'org_delegates': { const n = Math.round((opt === 'slate' ? 40 : 22) * (good ? 1 : 0.4)); f.delegates = (f.delegates || 0) + n; reg(opt === 'fair' ? 1.5 : 1, 'delivered delegates'); if (opt === 'slate') d('caucus', -0.4, 'A slate at the delegate meetings'); lines.push(`${n} more delegates pledged through you: ${f.delegates} in all.`); break; }
    case 'mayor_council': {
      const b = (f.agenda || []).find((x) => x.id === D.bylaw);
      if (!b) break;
      const swing = f.council.members.filter((m) => m.lean === 'swing');
      if (opt === 'count') for (const m of swing) if (rng.chance(good ? 0.6 : 0.25)) m.lean = 'with';
      // the mayor sits and votes with council: six councillors and the chair, so a vote is never tied
      const yesC = f.council.members.filter((m) => m.lean === 'with').length + f.council.members.filter((m) => m.lean === 'swing').filter(() => rng.chance(opt === 'amend' ? 0.8 : good ? 0.55 : 0.3)).length;
      const yes = yesC + 1, no = f.council.members.length - yesC;
      const pass = yes > no;
      const stageName = ['first', 'second', 'third'][Math.min(2, b.stage)];
      const tie = pass && yes - no === 1 ? ', your own vote deciding it' : '';
      if (pass) { b.stage += 1; if (opt === 'amend') b.amended = true; if (b.stage >= 3) { b.stage = 3; b.passed = state.week; } }
      else { b.stage = 4; b.defeated = state.week; const ag = f.council.members.find((m) => m.lean === 'against'); if (ag) lines.push(`Councillor ${ag.name} led the vote against.`); }
      const minute = `${cap1(b.title)}, ${stageName} reading: ${pass ? 'carried' : 'lost'} ${Math.max(yes, no)} to ${Math.min(yes, no)}${tie}${opt === 'amend' && pass ? ', as amended' : ''}.`;
      f.council.minutes = [...f.council.minutes, { week: state.week, text: minute }].slice(-20);
      lines.unshift(`${minute}`);
      d('patron.council', pass ? (opt === 'amend' ? 1.5 : 3) : -2.5, `Council: ${b.title}`);
      d('profile', pass && b.passed === state.week ? 0.5 : 0, 'A by-law passed');
      if (b.passed === state.week || b.defeated === state.week) wireText = `${f.place} council ${b.passed ? 'adopts' : 'defeats'} ${b.title}${b.passed && opt === 'amend' ? ', as amended' : ''}, ${Math.max(yes, no)} to ${Math.min(yes, no)}.`;
      // the agenda refills: a new by-law comes forward when one is done
      if (b.stage >= 3) { const used = new Set(f.agenda.map((x) => x.title)); const t = BYLAWS.find((x) => !used.has(x)); if (t) f.agenda.push({ id: `bl${state.week}_n`, title: t, stage: 0, no: 60 + state.week % 40 }); f.agenda = f.agenda.filter((x) => x.stage < 3 || (x.passed || x.defeated || 0) >= state.week - 12); }
      // the undecided drift after a vote: a lost one costs a friend, a won one makes one
      const drift = f.council.members.find((m) => m.lean === (pass ? 'swing' : 'with'));
      if (drift && rng.chance(0.4)) drift.lean = pass ? 'with' : 'swing';
      break;
    }
    case 'mayor_ottawa': {
      const g = f.grant;
      if (g.stage >= 4) { const used = g.project; const pick = GRANTS.find((x) => x[0] !== used) || GRANTS[0]; Object.assign(g, { project: pick[0], program: pick[1], amount: pick[2], stage: 0, log: [] }); lines.push(`A new application: ${g.project}, under ${g.program}.`); break; }
      const step = good ? (opt === 'mp' && great ? 2 : 1) : opt === 'public' ? 0 : rng.chance(0.3) ? 1 : 0;
      const was = g.stage;
      g.stage = Math.min(4, g.stage + step);
      if (opt === 'public' && !good && g.stage === 3 && rng.chance(0.4)) g.stage = 5;
      if (opt === 'delegation') for (const m of f.council.members.filter((x) => x.lean === 'swing').slice(0, 1)) m.lean = 'with';
      g.log.push({ week: state.week, stage: g.stage });
      lines.push(g.stage === 4 ? `${cap1(g.project)} is approved: $${g.amount} million under ${g.program}. The town will have it by spring.` : g.stage === 5 ? `Ottawa says no to ${g.project}. The department let you read it in the papers first.` : g.stage > was ? `The application for ${g.project} moved: it is ${GRANT_STAGES[g.stage]}.` : `The application for ${g.project} did not move this week; it is still ${GRANT_STAGES[g.stage]}.`);
      if (g.stage === 4) { d('local', 3, `Federal money for ${g.project}`); d('patron.council', 4, `The grant for ${g.project}`); wireText = `${f.place} wins $${g.amount} million from Ottawa for ${g.project}.`; }
      if (g.stage === 5) { d('patron.council', -3, `No grant for ${g.project}`); wireText = `Ottawa turns down ${f.place}'s application for ${g.project}.`; }
      break;
    }
    case 'mayor_budget': {
      const bu = f.budget;
      const pass = good || f.council.members.filter((m) => m.lean === 'with').length >= 3;
      if (!pass) { lines.push(`Council sent the ${bu.year} budget back. You will have to bring it again.`); d('patron.council', -2, 'The budget sent back'); break; }
      if (opt === 'hold') { bu.shortfall = Math.round(bu.shortfall * 1.6); d('local', 1.5, 'No tax increase'); lines.push(`The ${bu.year} budget holds the mill rate at ${bu.millRate}. The shortfall, $${bu.shortfall.toLocaleString('en-CA')}, rolls into next year.`); }
      if (opt === 'raise') { bu.millRate = round(bu.millRate + bu.shortfall / 150000, 1); bu.shortfall = 0; d('local', -1, 'A tax increase'); d('patron.council', 1.5, 'A balanced budget'); lines.push(`The mill rate goes to ${bu.millRate}. The ratepayers' association will be at the next meeting.`); }
      if (opt === 'cut') { const cut = ['the Sunday library hours', 'the second snowplough route', 'the summer pool staff', 'the transit night service'][state.week % 4]; bu.shortfall = 0; d('patron.council', 2, 'A balanced budget'); d('local', -0.5, `Cut ${cut}`); lines.push(`The budget balances by cutting ${cut}. Expect letters.`); }
      bu.stage = 'adopted'; bu.adoptedWeek = state.week; bu.adoptedYear = bu.year;
      wireText = `${f.place} adopts its ${bu.year} budget: the mill rate ${opt === 'raise' ? `rises to ${bu.millRate}` : `stays at ${bu.millRate}`}${opt === 'cut' ? ', with cuts to services' : ''}.`;
      bu.year += 1;
      break;
    }
    case 'mayor_ribbon': if (opt === 'announce' && f.grant?.stage === 4) { d('local', 1, `Announced ${f.grant.project}`); lines.push(`You announced ${f.grant.project} at the same time, which doubled the crowd.`); } break;
    case 'mla_question': {
      const topic = rng.pick(['hydro rates', 'the hospital wait lists', 'rent review', 'the mining royalties', 'the farm credit corporation', 'the school closings']);
      f.questions = [...(f.questions || []), { week: state.week, topic, how: opt }].slice(-12);
      if (opt === 'minister' && f.side === 'opposition' && good) { f.leg.survival = clamp(f.leg.survival - (great ? 6 : 3), 0, 100); lines.push(`The question on ${topic} shook the minister; the government's footing in ${f.name} is weaker for it.`); }
      if (opt === 'minister' && f.side === 'government') d('patron.legislature', -1, 'A hard question for your own minister');
      if (opt === 'local') d('local', good ? 1 : 0, 'A constituent\'s case in the legislature');
      if (opt === 'ottawa') d('caucus', good ? 0.6 : 0, 'Ottawa\'s share, asked in the province');
      f.leg.qp = [...(f.leg.qp || []), { week: state.week, text: `${p.name} on ${topic}` }].slice(-10);
      break;
    }
    case 'mla_bill': {
      const b = (f.bills || []).find((x) => x.id === D.bill);
      if (!b || opt === 'delay') { lines.push('You held the bill back for a better week.'); break; }
      const ok = opt === 'amend' ? rng.chance(good ? 0.9 : 0.6) : good;
      if (ok) { b.stage += 1; if (opt === 'amend') b.amended = true; }
      else if (rng.chance(0.3)) b.stage = 5;
      lines.push(ok ? `${cap1(b.title)} passes ${BILL_STAGES[b.stage - 1]}${b.amended ? ', amended' : ''}: it is now at ${BILL_STAGES[b.stage]}.` : b.stage === 5 ? `${cap1(b.title)} dies on the order paper.` : `${cap1(b.title)} did not move this week.`);
      if (b.stage === 4) { d('patron.legislature', 4, `${b.title} receives royal assent`); d('profile', 1, 'A bill of your own becomes law'); wireText = `In ${PROV_NAME[f.prov] || 'the province'}, ${b.title} sponsored by ${p.name} receives royal assent.`; const used = new Set(f.bills.map((x) => x.title)); const t = PROV_BILLS.find((x) => !used.has(x)); if (t) f.bills.push({ id: `pb${state.week}`, title: t, stage: 0, mine: true, sponsor: 'you' }); }
      break;
    }
    case 'mla_file': f.leg.survival = clamp(f.leg.survival + (f.side === 'government' && good ? 2 : 0), 0, 100); break;
    case 'union_bargain': {
      const L = (f.locals || []).find((x) => x.id === D.local);
      if (!L) break;
      L.round = (L.round || 0) + 1;
      if (opt === 'settle') { settleLocal(state, f, L, 'table'); lines.push(`Local ${L.no} settles with ${L.employer} at ${L.offer}% a year, against an ask of ${L.ask}%.`); d('patron.members', L.offer >= L.ask - 2 ? 2 : -2, `Settled at ${L.employer}`); wireText = `${L.employer} and ${f.union} Local ${L.no} in ${L.town} reach a settlement: ${L.offer}% a year.`; break; }
      if (opt === 'vote') { L.status = 'vote'; L.voteWeek = state.week + 1; lines.push(`A strike vote is called at ${L.employer}; the ballots will be counted next week.`); d('patron.members', 1, 'A strike vote called'); wireText = `${cap1(f.union)} calls a strike vote at ${L.employer} in ${L.town}.`; break; }
      if (opt === 'campaign') { L.campaign = (L.campaign || 0) + (good ? 8 : 3); lines.push('You toured the shifts at the gate: the vote will be stronger for it.'); break; }
      if (opt === 'strike') { L.status = 'strike'; L.strikeWeek = state.week; d('press', 1, 'A strike called'); d('groups.business', -0.5, 'A strike called'); lines.push(`Local ${L.no} walks out at ${L.employer}. The pickets were up at six.`); wireText = `Strike at ${L.employer}: ${L.members.toLocaleString('en-CA')} members of ${f.union} Local ${L.no} walk out in ${L.town}.`; break; }
      // hold: the employer moves on a good day
      const move = good ? (great ? 1.2 : 0.7) : 0.2;
      L.offer = round(Math.min(L.ask, L.offer + move * (L.status === 'mandate' || L.status === 'strike' ? 1.5 : 1)), 1);
      lines.push(`${L.employer} moved to ${L.offer}% a year. ${L.offer >= L.ask ? 'That is the members\' own figure.' : `The gap is ${round(L.ask - L.offer, 1)} points.`}`);
      break;
    }
    case 'union_clc': { const c = f.clc; c.done = true; c.result = opt === 'slate' ? (good ? 'elected' : 'beaten') : good ? 'carried' : 'lost'; d('profile', good ? 1.5 : 0.3, 'The CLC convention'); d('patron.members', good ? 2 : 0, 'The CLC convention'); wireText = opt === 'slate' ? `${p.name} of ${f.union} is ${c.result === 'elected' ? 'elected to' : 'beaten for'} the executive council of the Canadian Labour Congress.` : `The CLC convention ${c.result === 'carried' ? 'adopts' : 'rejects'} a resolution moved by ${f.union}.`; lines.push(wireText); break; }
    case 'biz_dinner': {
      const fr = f.fundraising;
      const n = opt === 'leader' ? (great ? 10 : good ? 6 : 0) : opt === 'board' ? (good ? 5 : 3) : (good ? 4 : 1);
      fr.sold = Math.min(fr.target + 10, fr.sold + n);
      if (opt === 'board') f.company.mood = clamp(f.company.mood - 3, 0, 100);
      if (opt === 'leader' && !good) fr.leaderCancelled = state.week;
      lines.push(`${n} table${n === 1 ? '' : 's'} sold this week: ${fr.sold} of ${fr.target}.${opt === 'leader' && !good ? ' The leader\'s office would not commit to the date.' : ''}`);
      break;
    }
    case 'biz_board': {
      const c = f.company;
      if (opt === 'expand') { const ok = good && c.mood >= 40; if (ok) { const add = Math.round(c.employees * 0.08); c.employees += add; c.payroll = c.employees * 14500; c.mood = clamp(c.mood - 4, 0, 100); d('local', 1, `${c.name} hires`); wireText = `${c.name} will hire ${add} more people.`; lines.push(`The board approved the expansion: ${add} new jobs.`); } else { c.mood = clamp(c.mood - 2, 0, 100); lines.push('The board asked for another quarter\'s figures before it decides.'); } }
      if (opt === 'hold') { c.mood = clamp(c.mood + 4, 0, 100); lines.push('The board was reassured. Nothing changed, which is what boards like.'); }
      if (opt === 'cut') { const cut = Math.round(c.employees * 0.1); c.employees -= cut; c.payroll = c.employees * 14500; c.mood = clamp(c.mood + 8, 0, 100); d('groups.labour', -1, 'Layoffs'); d('press', -0.5, 'Layoffs'); wireText = `${c.name} lays off ${cut} workers.`; lines.push(`A shift laid off: ${cut} people. The board was pleased; the town was not.`); }
      d('patron.board', opt === 'cut' ? 3 : opt === 'hold' ? 1 : good ? 2 : -1, 'The board meeting');
      c.quarters = [...(c.quarters || []), { week: state.week, mood: c.mood, employees: c.employees }].slice(-8);
      break;
    }
    case 'biz_minister': {
      const t = f.trade;
      const step = good ? (opt === 'coalition' ? 1 : opt === 'public' && great ? 2 : 1) : 0;
      if (opt === 'public' && !good && rng.chance(0.4)) t.stage = 4;
      else t.stage = Math.min(3, t.stage + step);
      t.log.push({ week: state.week, stage: t.stage });
      lines.push(`On ${t.title}: ${TRADE_STAGES[t.stage]}.`);
      if (t.stage === 3) { d('patron.board', 4, `Won on ${t.title}`); d('groups.business', 1, `Won on ${t.title}`); wireText = `Ottawa moves on ${t.title}, as ${f.company.name} had asked.`; }
      if (t.stage === 4) { d('patron.board', -3, `Lost on ${t.title}`); wireText = `Ottawa says no to the business case on ${t.title}.`; }
      break;
    }
    case 'org_list': reg(good ? 0.8 : 0, 'clean membership lists'); lines.push(opt === 'call' ? 'You called every name before you struck it; forty came back as members.' : 'The dead and the moved are off the lists, which are shorter and true.'); break;
    default: break;
  }
  if (wireText) { wire(state, wireText); logLive(state, { kind: 'press', what: `made the news: ${wireText.replace(/\.$/, '')}` }); }
  return { lines, fx, wire: wireText, option: opt };
}
function settleLocal(state, f, L, how) {
  L.status = 'settled'; L.settled = { week: state.week, at: L.offer, ask: L.ask, how };
  L.log.push({ week: state.week, text: `Settled at ${L.offer}%` });
  L.expires = state.week + 104 + (L.no % 52);
}

// ------------------------------------------------------------------------------------------------ the week
/** Once a week (office.openOfficeWeek): votes counted, strikes run, contracts open, councils meet, dinners held. */
export function tickFiles(state, world) {
  const f = ensureFiles(state, world), p = state.player, P = posOf(state);
  const rng = rngFor(state, 'files-tick', state.week);
  const out = [];
  if (P === 'staffer') {
    // the principal notices a week of nothing as well as a week of work
    const pr = principalOf(state, world);
    const did = (p.office?.work || []).some((w) => w.week === state.week - 1 && /^staff_/.test(w.id));
    if (pr && !did && state.week > 2 && rng.chance(0.35)) movePrincipal(state, world, -0.5, 'a quiet week from the office');
    const pv = principalOf(state, world);
    if (pv) { const P0 = (p.patrons ||= {}); P0.principal = round(clamp(50 + pv.regard / 2, 0, 100), 1); }
  }
  if (P === 'union') {
    for (const L of f.locals) {
      if (L.status === 'contract' && L.expires - state.week <= 4) { L.status = 'bargaining'; L.offer = round(L.ask * 0.45 + rng.next() * 1.5, 1); out.push(`Bargaining opens at ${L.employer} for Local ${L.no}.`); }
      else if (L.status === 'bargaining' && state.week > L.expires + 2) { L.status = 'impasse'; out.push(`Talks at ${L.employer} stall: the contract for Local ${L.no} has expired.`); wire(state, `Talks break off between ${L.employer} and ${f.union} Local ${L.no} in ${L.town}.`); }
      else if (L.status === 'impasse') { L.status = 'bargaining'; L.expires = state.week + 2; }
      else if (L.status === 'vote' && state.week >= L.voteWeek) {
        const gap = L.ask - L.offer;
        const yes = clamp(Math.round(58 + gap * 3 + (L.campaign || 0) + (patronValue(state, 'members') - 50) / 5 + rng.int(-6, 6)), 20, 98);
        L.vote = { week: state.week, yes };
        if (yes > 50) { L.status = 'mandate'; L.offer = round(Math.min(L.ask, L.offer + 1 + gap * 0.15), 1); }
        else L.status = 'bargaining';
        const t = `${cap1(f.union)} Local ${L.no} votes ${yes} per cent ${yes > 50 ? 'in favour of a strike' : 'for a strike, short of a mandate'} at ${L.employer} in ${L.town}.${yes > 50 ? ` ${L.employer} improves its offer to ${L.offer}%.` : ''}`;
        wire(state, t); out.push(t);
        movePatron(state, 'members', yes > 50 ? 2 : -2, `The strike vote at ${L.employer}`);
      } else if (L.status === 'strike') {
        const weeks = state.week - L.strikeWeek;
        f.strikeFund = Math.max(0, f.strikeFund - L.members * 60);
        L.offer = round(Math.min(L.ask, L.offer + 0.4 + rng.next() * 0.4), 1);
        movePatron(state, 'members', weeks > 4 ? -1 : 0.5, `Week ${weeks} of the strike at ${L.employer}`);
        if (weeks >= 3 && (L.offer >= L.ask - 1.5 || f.strikeFund <= 0 || weeks >= 8)) {
          settleLocal(state, f, L, 'strike');
          const t = `The strike at ${L.employer} ends after ${weeks} weeks: ${f.union} Local ${L.no} settles at ${L.offer}% a year.`;
          wire(state, t); out.push(t);
          applyDelta(state, { path: 'profile', amount: 1, reason: `Settled the strike at ${L.employer}`, kind: 'office' });
        } else if (weeks === 1 || weeks % 3 === 0) wire(state, `The strike at ${L.employer} in ${L.town} goes into its ${weeks === 1 ? 'second' : `${weeks + 1}th`} week.`);
      }
    }
  }
  if (P === 'business') {
    const fr = f.fundraising;
    if (state.week >= fr.dinnerWeek) {
      const raised = fr.sold * 10 * 100;
      fr.held = [...(fr.held || []), { week: state.week, sold: fr.sold, target: fr.target, raised }];
      const full = fr.sold >= fr.target;
      const t = `${p.name}'s dinner for the ${fr.party} at the ${['Royal York', 'Château Laurier', 'Queen Elizabeth', 'Palliser'][state.week % 4]}: ${fr.sold} tables of ten, $${raised.toLocaleString('en-CA')} raised.`;
      wire(state, t); out.push(t);
      applyDelta(state, { path: 'partyBase', amount: full ? 3 : fr.sold / 15, reason: 'The fundraising dinner', kind: 'office' });
      applyDelta(state, { path: 'donors', amount: Math.round(fr.sold * 1.5), reason: 'The fundraising dinner', kind: 'office' });
      Object.assign(fr, { sold: 0, dinnerWeek: state.week + 16, target: full ? fr.target + 5 : fr.target });
    }
    // the quarter's figures: a mood the board remembers
    if (state.week % 13 === 0) { const c = f.company; c.mood = clamp(c.mood + rng.int(-6, 6), 0, 100); c.quarters = [...(c.quarters || []), { week: state.week, mood: c.mood, employees: c.employees }].slice(-8); }
  }
  if (P === 'mayor') {
    // council meets every second week whether or not the mayor brings anything: the minutes show it
    if (state.week >= f.council.nextMeeting) { f.council.minutes = [...f.council.minutes, { week: state.week, text: `Regular meeting: ${rng.pick(['accounts passed', 'a delegation from the ratepayers heard', 'tenders opened for the snow-clearing contract', 'the clerk\'s report received', 'a petition on the east-end crosswalk referred to committee'])}.` }].slice(-20); f.council.nextMeeting = state.week + 2; }
    if (f.budget.stage === 'adopted' && state.week - (f.budget.adoptedWeek || 0) > 40) f.budget.stage = 'draft';
  }
  if (P === 'mla') {
    const L = f.leg;
    // a minority government's footing: questions and bad weeks wear it down; a good week mends it
    if (L.minority) L.survival = clamp(L.survival + rng.int(-4, 3), 0, 100);
    if (L.minority && L.survival < 15 && !f.civic.called && f.civic.dueWeek - state.week > 6) {
      f.civic.dueWeek = state.week + 5; f.civic.called = state.week; f.civic.snap = true;
      const t = `The government of ${PROV_NAME[f.prov]} is defeated in ${f.name}; the province goes to the polls in five weeks.`;
      wire(state, t); out.push(t);
    }
  }
  if ((P === 'mayor' || P === 'mla') && f.civic) out.push(...tickCivic(state, world, f, rng));
  return out;
}

// ------------------------------------------------------------------------------------------------ the municipal or provincial election
const CIVIC_ACTS = F({
  doors: { label: 'Knock on doors', hours: 6, note: 'The ward you are weakest in, street by street.', gain: 2 },
  debate: { label: 'The all-candidates meeting', hours: 3, note: 'A school gym, your opponent and the questions from the floor.', gain: 3, risky: true },
  ads: { label: 'Radio and the weekly', hours: 2, cost: 1500, note: 'Your face on the bus shelters and your voice at breakfast.', gain: 1.5 },
  slate: { label: 'Bring council candidates onto your slate', hours: 3, note: 'Run with friends: a council with you after the vote.', gain: 1, mayorOnly: true },
});
const weeksTo = (state, f) => f.civic.dueWeek - state.week;
/** The election as the player sees it (live scene 'civic'): null when it is not near. */
export function civicScene(state, world) {
  const P = posOf(state);
  if (P !== 'mayor' && P !== 'mla') return null;
  const f = ensureFiles(state, world), c = f.civic;
  if (!c) return null;
  const last = (c.held || []).slice(-1)[0];
  const left = weeksTo(state, f);
  const mayor = P === 'mayor';
  const what = mayor ? `The ${f.place} municipal election` : `The ${PROV_NAME[f.prov] || 'provincial'} election`;
  if (last && last.week >= state.week - 2 && left > 5) return { kind: 'night', mayor, title: what, place: mayor ? f.place : f.name, result: last, council: mayor ? f.council.members.map((m) => ({ name: m.name, ward: m.ward, lean: COUNCIL_WORDS[m.lean], fresh: m.since === last.year })) : null };
  if (left > 5) return { kind: 'ahead', mayor, title: what, weeksLeft: left, week: c.dueWeek };
  const used = c.acts?.[state.week] || [];
  const est = civicEstimate(state, world, f);
  return {
    kind: 'campaign', mayor, title: what, place: mayor ? f.place : f.name, weeksLeft: Math.max(0, left), rival: c.rival, tonight: left <= 0, estimate: est, momentum: c.momentum,
    actions: Object.entries(CIVIC_ACTS).filter(([, a]) => mayor || !a.mayorOnly).map(([id, a]) => ({ id, ...a, done: used.includes(id) })),
    council: mayor ? f.council.members.map((m) => ({ name: m.name, ward: m.ward, lean: COUNCIL_WORDS[m.lean] })) : null, log: (c.log || []).slice(-6),
  };
}
function civicEstimate(state, world, f) {
  const p = state.player;
  const base = (f.kind === 'council' ? (p.patrons?.council ?? patronValue(state, 'council')) : (p.patrons?.legislature ?? patronValue(state, 'legislature'))) * 0.4 + 30;
  const mine = clamp(round(base + (f.civic.momentum || 0) * 1.5 + (f.kind === 'legislature' && f.side === 'government' ? (f.leg.survival - 50) / 10 : 0), 0), 20, 80);
  return { mine, theirs: 100 - mine };
}
/** The player's move in the election (once per kind of act a week). */
export function civicAct(state, world, act) {
  const sc = civicScene(state, world);
  if (!sc || sc.kind !== 'campaign') return { ok: false, error: 'No election under way.' };
  const A = CIVIC_ACTS[act];
  if (!A || (A.mayorOnly && !sc.mayor)) return { ok: false, error: 'Not something you can do in this campaign.' };
  const f = ensureFiles(state, world), c = f.civic;
  const used = (c.acts ||= {})[state.week] ||= [];
  if (used.includes(act)) return { ok: false, error: 'Done this week.' };
  const p = state.player;
  const free = (p.hours?.budget || 100) - (p.hours?.cardHours || 0) - (p.hours?.talkHours || 0);
  if (A.hours > free + 1e-9) return { ok: false, error: `Needs ${A.hours} free hours this week.` };
  p.hours.cardHours = (p.hours.cardHours || 0) + A.hours;
  if (A.cost) applyDelta(state, { path: 'money.personal', amount: -A.cost, reason: A.label, kind: 'office' });
  used.push(act);
  const rng = rngFor(state, 'civic-act', state.week, act);
  const roll = rng.next() * 6 + (p.attrs?.[act === 'debate' ? 'oratory' : act === 'ads' ? 'media' : 'retail'] ?? 3);
  const gain = roll >= 7.5 ? A.gain * 1.5 : roll >= 4.2 ? A.gain : A.risky ? -A.gain * 0.6 : A.gain * 0.3;
  c.momentum = round((c.momentum || 0) + gain, 1);
  if (act === 'slate' && gain > 0) { const m = f.council.members.find((x) => x.lean !== 'with'); if (m) m.slate = true; }
  const text = gain >= A.gain * 1.4 ? `${A.label}: it went very well. ${c.rival} had nothing to match it.` : gain > 0 ? `${A.label}: a good day's work.` : `${A.label}: ${c.rival} had the better of it.`;
  (c.log ||= []).push({ week: state.week, text });
  logLive(state, { kind: 'campaign', what: `${lowerKeep(A.label)} in the ${sc.mayor ? 'municipal' : 'provincial'} campaign` });
  return { ok: true, text, momentum: c.momentum };
}
function tickCivic(state, world, f, rng) {
  const c = f.civic, p = state.player, out = [];
  if (state.week < c.dueWeek) { if (c.dueWeek - state.week === 5) { const t = f.kind === 'council' ? `${f.place} goes to the polls in five weeks: ${p.name} against ${c.rival} for the mayor's chair.` : `The campaign for ${f.name} begins: ${p.name} is opposed by ${c.rival}.`; wire(state, t); out.push(t); } return out; }
  // polling day
  const est = civicEstimate(state, world, f);
  const share = clamp(round(est.mine + rng.int(-6, 6), 1), 15, 85);
  const won = share > 50;
  const year = +weekStart(state.week).slice(0, 4);
  const res = { week: state.week, year, share, rival: c.rival, won };
  if (f.kind === 'council') {
    // the new council: incumbents mostly return; the slate and the result decide who comes in with you
    const used = new Set(f.council.members.map((m) => m.name).concat([p.name]));
    for (const m of f.council.members) {
      if (m.slate && won) { m.lean = 'with'; m.slate = false; continue; }
      if (rng.chance(0.3)) { m.name = personName(world, rng, PROV_REGION[f.prov] || 'Ontario', f.prov === 'QC' ? 'fr' : 'en', used); m.since = year; m.lean = won ? rng.pick(['with', 'swing', 'with', 'against']) : rng.pick(['against', 'swing', 'against', 'with']); }
    }
    const withN = f.council.members.filter((m) => m.lean === 'with').length;
    res.council = `${withN} of ${f.council.members.length} councillors with you`;
    if (p.present) p.present.council = withN >= 4 ? 'with' : withN <= 2 ? 'against' : 'split';
  } else {
    // the province's government after the vote: the player's side gains or loses with the player's own result
    const swing = round((share - 50) / 2, 0);
    const L = f.leg; const govWins = f.side === 'government' ? won : !won;
    L.seats.gov = clamp(L.seats.gov + (f.side === 'government' ? swing : -swing), 1, L.total - 1); L.seats.opp = L.total - L.seats.gov;
    L.minority = L.seats.gov * 2 <= L.total; L.survival = L.minority ? 55 : 85;
    res.government = govWins ? 'returned' : 'defeated';
    if (!govWins && won) { f.side = f.side === 'government' ? 'opposition' : 'government'; if (p.present) p.present.side = f.side; }
    res.seats = `${L.seats.gov} of ${L.total} seats for the government`;
  }
  c.held = [...(c.held || []), res];
  c.lost = !won;
  c.momentum = 0; c.acts = {}; c.called = null; c.snap = false;
  c.dueWeek = state.week + (f.kind === 'council' ? (['ON', 'MB'].includes(f.prov) ? 104 : 156) : 208);
  c.rival = personName(world, rng, PROV_REGION[f.prov] || 'Ontario', f.prov === 'QC' ? 'fr' : 'en', new Set([c.rival, p.name]));
  if (p.present) { p.present.voted = state.week; p.present.nextElection = weekStart(c.dueWeek); }
  const t = f.kind === 'council' ? `${p.name} is ${won ? 're-elected' : 'defeated as'} mayor of ${f.place} with ${share} per cent against ${res.rival}; ${res.council}.` : `${PROV_NAME[f.prov] || 'The province'} votes: ${p.name} ${won ? 'holds' : 'loses'} the seat with ${share} per cent; the government is ${res.government} (${res.seats}).`;
  wire(state, t); out.push(t);
  applyDelta(state, { path: 'profile', amount: won ? 2 : -2, reason: won ? 'Re-elected' : 'Defeated', kind: 'office' });
  logLive(state, { kind: 'campaign', won, what: won ? `won the ${f.kind === 'council' ? 'municipal' : 'provincial'} election` : `lost the ${f.kind === 'council' ? 'municipal' : 'provincial'} election` });
  return out;
}

// ------------------------------------------------------------------------------------------------ what the player sees
/** The files as the office page shows them. */
export function filesView(state, world) {
  const P = posOf(state);
  if (!['mayor', 'mla', 'union', 'business', 'staffer', 'organiser'].includes(P)) return null;
  const f = ensureFiles(state, world), w = workProfile(state, world);
  const v = { position: P, work: { ...w } };
  if (P === 'staffer' || P === 'organiser') v.principal = principalOf(state, world);
  if (P === 'staffer') Object.assign(v, { qpBooks: f.qpBooks || 0, leaks: (f.leaks || []).length });
  if (P === 'organiser') Object.assign(v, { signed: f.signed || 0, target: f.target, captains: f.captains || 0, delegates: f.delegates || 0, nominations: (f.nominations || []).map((n) => ({ riding: world.ridingById[n.ridingId]?.name, who: n.who, status: n.status })) });
  if (P === 'mayor') Object.assign(v, { place: f.place, council: f.council.members.map((m) => ({ name: m.name, ward: m.ward, lean: COUNCIL_WORDS[m.lean] })), nextMeeting: f.council.nextMeeting, minutes: f.council.minutes.slice(-5).reverse(), agenda: f.agenda.map((b) => ({ title: b.title, stage: b.stage >= 4 ? 'defeated' : b.stage >= 3 ? 'passed' : `${['first', 'second', 'third'][b.stage]} reading next` })), grant: { ...f.grant, stageWord: GRANT_STAGES[f.grant.stage] }, budget: { ...f.budget }, election: { week: f.civic.dueWeek, rival: f.civic.rival, weeksLeft: f.civic.dueWeek - state.week, lost: !!f.civic.lost } });
  if (P === 'mla') Object.assign(v, { legislature: f.name, side: f.side, members: f.leg.members, seats: f.leg.seats, total: f.leg.total, minority: f.leg.minority, survival: f.leg.survival, bills: f.bills.map((b) => ({ title: b.title, stage: BILL_STAGES[b.stage], mine: b.mine })), questions: (f.questions || []).slice(-5).reverse(), election: { week: f.civic.dueWeek, rival: f.civic.rival, weeksLeft: f.civic.dueWeek - state.week, lost: !!f.civic.lost } });
  if (P === 'union') Object.assign(v, { union: f.union, strikeFund: f.strikeFund, locals: f.locals.map((l) => ({ no: l.no, town: l.town, employer: l.employer, members: l.members, status: l.status, offer: l.offer, ask: l.ask, expires: l.expires, vote: l.vote || null, settled: l.settled || null })), clc: f.clc });
  if (P === 'business') Object.assign(v, { company: f.company, fundraising: f.fundraising, trade: { ...f.trade, stageWord: TRADE_STAGES[f.trade.stage] } });
  return v;
}

/** Quests that grow out of the files (offered beside the office's own; same shape). */
export function fileQuests(state, world) {
  const P = posOf(state);
  if (!['mayor', 'mla', 'union', 'business', 'staffer', 'organiser'].includes(P)) return [];
  const f = ensureFiles(state, world), out = [];
  if (P === 'union') { const L = leadLocal(f); if (L) out.push({ id: `qf_contract_${L.id}_${L.expires}`, title: `A contract for Local ${L.no} at ${L.employer}`, text: `The members at ${L.employer} in ${L.town} want ${L.ask}% a year. Bargain twice, walk the shop floor and make the case in public.`, steps: [{ activity: 'union_bargain', times: 2 }, { activity: 'shop_floor', times: 1 }, { activity: 'speech', times: 1 }], weeks: 8, reward: { 'patron.members': 5 }, broken: { 'patron.members': -2 }, generated: true }); }
  if (P === 'business') out.push({ id: `qf_tables_${f.fundraising.dinnerWeek}`, title: `Sell out the ${f.fundraising.party} dinner`, text: `${f.company.name} has promised the party ${f.fundraising.target} tables. Sell them, and see the board about the company's own table.`, steps: [{ activity: 'biz_dinner', times: 2 }, { activity: 'biz_board', times: 1 }], weeks: 7, reward: { 'patron.board': 3, partyBase: 2 }, generated: true });
  if (P === 'mayor') { const b = nextBylaw(f); if (b) out.push({ id: `qf_bylaw_${b.id}`, title: `Get ${b.title} through council`, text: `${cap1(b.title)} is at ${['first', 'second', 'third'][Math.min(2, b.stage)]} reading in ${f.place}. Chair council on it twice and walk main street to explain it.`, steps: [{ activity: 'mayor_council', times: 2 }, { activity: 'town_rounds', times: 1 }], weeks: 6, reward: { 'patron.council': 4 }, generated: true }); }
  if (P === 'mla') { const b = myBill(f); if (b) out.push({ id: `qf_bill_${b.id}_${b.stage}`, title: `Carry ${b.title}`, text: `Your bill is at ${BILL_STAGES[b.stage]} in ${f.name}. Move it, ask about it in question period, and sit through the debate.`, steps: [{ activity: 'mla_bill', times: 1 }, { activity: 'mla_question', times: 1 }, { activity: 'mla_house', times: 1 }], weeks: 6, reward: { 'patron.legislature': 4 }, generated: true }); }
  if (P === 'staffer') { const pr = principalOf(state, world); if (pr) out.push({ id: `qf_principal_${state.week >> 3}`, title: `A good month for ${pr.name}`, text: `${pr.name} has a hard month ahead. Prepare the scrums, run the war room and brief the research bureau.`, steps: [{ activity: 'staff_scrum', times: 1 }, { activity: 'staff_warroom', times: 1 }, { activity: 'staff_research', times: 1 }], weeks: 6, reward: { 'patron.principal': 4 }, generated: true }); }
  if (P === 'organiser') out.push({ id: `qf_noms_${state.week >> 3}`, title: 'Fill an empty nomination', text: 'Find a candidate where the party has none, and run the meeting that nominates them.', steps: [{ activity: 'org_recruit', times: 1 }, { activity: 'org_nomination', times: 1 }], weeks: 6, reward: { 'patron.director': 4 }, generated: true });
  return out;
}

/** The builder's answers as words for a card or a line: {employer}, {company}, {principal}, {union}, {town}. */
export function workVars(state, world) {
  const p = state.player, w = p.work || {};
  const f = p.files || {};
  const lead = (f.locals || []).find((l) => l.status !== 'settled') || (f.locals || [])[0];
  return {
    employer: lead?.employer || w.employer || 'the company', company: w.company || 'the company', union: w.company && p.position === 'union' ? w.company : 'the union',
    principal: w.principalName || 'Your principal', town: lead?.town || p.present?.place || p.home?.town || 'town',
  };
}
/** Fill a text's {placeholders} from workVars (a sentence that starts with one gets a capital). */
export function fillWork(state, world, text) {
  if (!text || !/\{(employer|company|principal|union|town)\}/.test(text)) return text;
  const v = workVars(state, world);
  return String(text).replace(/\{(employer|company|principal|union|town)\}/g, (m, k) => v[k]).replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
}
