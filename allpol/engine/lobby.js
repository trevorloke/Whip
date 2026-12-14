// Lobbying, both ways and for every position (owner feedback 7 Dec).
//  - Lobbyists come to whoever can help their client: a backbencher, a minister, a minister's or leader's staff, a
//    senator, a candidate, a party organiser, a reporter (as a source), a provincial member, a mayor, a labour or
//    business leader. What they ask and what they offer fits the position; saying yes is a promise to keep.
//  - A lobbyist player keeps a book of clients, each with something it wants, and takes the case to named people:
//    ministers and their executive assistants, senators, members, candidates, the parties' organisers, reporters,
//    provincial members and mayors. They say yes, hear you out or show you the door; and they come to the lobbyist
//    with asks of their own. Every dealing is in the influence ledger with what it moved.
import { applyDelta, accruesLocally } from './effects.js';
import { rngFor, rngFrom } from './rng.js';
import { generateNpc, card, isActive, regard, queueRegard, addFavour, relOf, addMemory } from './npc.js';
import { partyOf, partyIds } from './parties.js';
import { ministersNow } from './ministry.js';
import { senators, organiserOf, staffOf, mlaOf, mayorOf, TOWNS } from './notables.js';
import { candidatesView, meetCandidate } from './candidates.js';
import { freeHours } from './conversations.js';
import { fresh } from './lines.js';
import { clamp, round, lowerKeep, poss } from './util.js';

const F = (o) => Object.freeze(o);
const posOf = (state) => state.player.position || 'mp';
const nameOf = (state, world, id) => (id === state.player.id ? state.player.name : card(state, world, id)?.name || null);

// The lobbyists of the game: the six who work the Hill for a client, and the three the world already names.
export const LOBBYISTS = F([
  { id: 'lob_rail', name: 'Gerald Ashworth', firm: 'Ashworth Public Affairs', client: 'the railway car builders', group: 'business', file: 'transport', word: 'Transport', ask: 'Ask a question about rolling-stock contracts in committee', offer: 'their plant manager will host your next riding event' },
  { id: 'lob_banks', name: 'Hélène Marchand', firm: 'Government Consultants Ltd.', client: 'the chartered banks', group: 'business', file: 'finance', word: 'Finance', ask: 'Go easy on the Bank Act amendments in caucus', offer: 'a quiet word to a few donors' },
  { id: 'lob_farm', name: 'Ray Olafson', firm: 'the Federation of Agriculture', client: 'grain farmers', group: 'farm', file: 'agriculture', word: 'Agriculture', ask: 'Speak up for the Crow rate in caucus', offer: 'the farm vote in your riding hears your name' },
  { id: 'lob_union', name: 'Dennis Kerrigan', firm: 'the Canadian Labour Congress', client: 'organised labour', group: 'labour', file: 'labour', word: 'Labour', ask: 'Oppose back-to-work legislation if it comes', offer: 'volunteers on the doorsteps next campaign' },
  { id: 'lob_oil', name: 'Bruce Tate', firm: 'the Petroleum Association', client: 'the oil producers', group: 'business', file: 'energy', word: 'Energy', ask: 'Talk up world prices for oil in a speech', offer: 'a corporate table at your fundraiser' },
  { id: 'lob_env', name: 'Ann Whitfield', firm: 'Pollution Probe', client: 'the environmental groups', group: 'education', file: 'environment', word: 'Environment', ask: 'Write to the minister about acid rain', offer: 'a good word in the Toronto papers' },
  { id: 'lob_west', npcId: 'fic_bryce_halloran', name: 'Bryce Halloran', firm: 'the Western Petroleum Producers Council', client: 'the independent oil men of Calgary', group: 'business', file: 'energy', word: 'Energy', ask: 'Say in public that the wellhead price must rise', offer: 'a tour of the oil patch for you and a reporter' },
  { id: 'lob_trust', npcId: 'fic_evelyn_stroud', name: 'Evelyn Stroud', firm: 'the trust companies', client: 'the trust and loan companies', group: 'business', file: 'finance', word: 'Finance', ask: 'Press for the trust companies to be heard on the Bank Act', offer: 'an introduction on Bay Street' },
  { id: 'lob_fish', npcId: 'fic_leo_fitzpatrick', name: 'Leo Fitzpatrick', firm: 'the Atlantic fish processors', client: 'the fish plants of the Atlantic coast', group: 'business', file: 'fisheries', word: 'Fisheries', ask: 'Push for a bigger groundfish quota for the plants', offer: 'a hearing in every plant town on the coast' },
]);

/** The player's position as a lobbyist sees it: a member in cabinet is a minister. */
export function lobbyRole(state) {
  const p = state.player, pos = posOf(state);
  if ((pos === 'mp' || pos === 'senator') && (state.government?.pm === p.id || (p.posts || []).some((x) => /minister|cabinet/i.test(x.post || '')) || !!p.minister)) return 'minister';
  return pos;
}

// What a lobbyist asks of each position, and how the promise is kept. `step` is an activity of that position (or a
// piece of the position's own work); `gain` is what saying yes brings at once; `kind` shapes the wording.
const T = (ask, offer, step, gain = {}, extra = {}) => ({ ask, offer, step, gain, ...extra });
const ASKS = F({
  mp: (L) => [T(L.ask, L.offer, /question/.test(L.ask) ? 'committee_work' : /letter|Write/.test(L.ask) ? 'lobby_minister' : 'caucus_speech', /donor|fundraiser|table|Bay Street/.test(L.offer) ? { 'money.riding': 1500 } : { local: 1 })],
  minister: (L) => [
    T(`See ${L.client} for half an hour before the ${L.file} regulation is gazetted`, 'their own figures, a week before the department has them', 'briefing_books', { [`file.${L.file}`]: 2 }, { rumour: 0.8 }),
    T(`Take ${poss(L.client)} case to the cabinet committee on economic development`, 'a public word of support when the announcement comes', 'file_study', { press: 0.5 }, { rumour: 0.8 }),
  ],
  senator: (L) => [
    T(`Move an amendment to the ${L.file} bill in the Senate committee`, 'the research their lawyers have already done', 'senate_sitting', { caucus: 0.5, [`file.${L.file}`]: 1 }),
    T(`Ask the government leader in the Senate what is planned for ${L.client}`, 'a seat on the head table at their annual dinner', 'senate_sitting', { profile: 0.5 }),
  ],
  candidate: (L) => [
    T(`Put ${poss(L.client)} position on ${L.file} in your campaign literature`, 'a cheque for the campaign and twenty lawn-sign locations', 'fundraising_calls', { 'money.riding': 1200 }),
    T(`Meet ${poss(L.client)} local members before polling day`, 'their endorsement in the weekly', 'coffee_row', { local: 1 }),
  ],
  organiser: (L) => [
    T(`Get a resolution on ${L.file} to the floor of the party's next policy convention`, 'three tables bought at the leader\'s dinner', 'regional_tour', { partyBase: 1.5 }),
    T(`Seat ${poss(L.client)} people beside the leader at the next fundraiser`, 'a list of two hundred new donors', 'fundraising_calls', { donors: 20, partyBase: 0.5 }),
  ],
  staffer: (L, W = {}) => [
    T(`Put ${poss(L.client)} two-page brief on ${L.file} in ${W.principalName ? poss(W.principalName) : 'your principal\'s'} weekend reading`, 'early warning of what the industry will say in public', 'brief_principal', { 'leader.competence': 0.5 }, { rumour: 0.6 }),
    T(`Find ${L.client} fifteen minutes on ${W.principalName ? poss(W.principalName) : 'your principal\'s'} calendar`, 'a friendly audience for the next speech', 'brief_principal', { caucus: 0.5 }, { rumour: 0.6 }),
  ],
  media: (L) => [
    T(`Look at a document on ${L.file} before anyone else in the Gallery sees it`, 'the document, on background: a story nobody else has', 'write_story', { press: 0.5 }, { tip: true, rumour: 0 }),
    T(`Hear ${poss(L.client)} side on ${L.file} before you write about it`, 'an interview with their president, on the record', 'work_sources', { press: 0.3 }, { tip: true, rumour: 0 }),
  ],
  mla: (L) => [
    T(`Raise ${L.file} and ${L.client} in the legislature`, 'their members in your constituency hear who spoke for them', 'mla_question', { local: 1 }, { work: true }),
    T(`Carry ${poss(L.client)} case on ${L.file} to the provincial cabinet`, 'a plant tour with the cameras along', 'mla_file', { profile: 0.5 }, { work: true }),
  ],
  mayor: (L) => [
    T(`Write to Ottawa, on town letterhead, in support of ${L.client} on ${L.file}`, 'a promise to keep the local payroll where it is', 'mayor_ottawa', { local: 1 }, { work: true }),
    T(`Receive a delegation from ${L.client} at city hall`, 'a cheque for the arena fund', 'mayor_council', { local: 0.8 }, { work: true }),
  ],
  union: (L, W = {}) => [
    T(`Sign a joint letter with ${L.client} on ${L.file}`, 'their support the next time your members are on a picket line', 'union_rally', { profile: 0.5 }, { work: true }),
    ...(W.employer ? [T(`Keep ${L.file} out of the talks with ${W.employer} and say a good word for ${L.client} to your locals`, `their help when ${W.employer} next pleads poverty at the table`, 'union_bargain', { profile: 0.4 }, { work: true })] : []),
  ],
  business: (L, W = {}) => [
    T(`Join ${poss(L.client)} coalition on ${L.file} and lend it your name`, 'a seat on the delegation that sees the minister', 'biz_minister', { profile: 0.5 }, { work: true }),
    ...(W.company ? [T(`Put ${W.company} on ${poss(L.client)} brief on ${L.file} to the minister`, `a word for ${W.company} with the trade officials in Ottawa`, 'biz_minister', { profile: 0.4 }, { work: true })] : []),
  ],
});
const STEP_LABEL = F({ mla_question: 'Question in the legislature', mla_file: 'Carry a federal-provincial file', mayor_ottawa: 'Take the town\'s case to Ottawa', mayor_council: 'Chair council', union_rally: 'Call a rally', biz_minister: 'A word with the minister', write_story: 'Write a story', work_sources: 'Work your sources', senate_sitting: 'Sit in the Senate', brief_principal: 'Brief your principal', briefing_books: 'Read the briefing books', file_study: 'Study the file', coffee_row: 'Coffee row and main street', fundraising_calls: 'Fundraising calls', regional_tour: 'Tour the neighbouring ridings' });
export const stepLabel = (id) => STEP_LABEL[id] || null;

const lobbyOf = (state) => { const p = state.player; p.office ||= {}; const o = p.office; o.lobby ||= { asks: [], ledger: [] }; o.lobby.asks ||= []; o.lobby.ledger ||= []; return o.lobby; };
/** A lobbyist as a person (so they can be called, interviewed and remembered): made once. */
export function lobbyistNpc(state, world, L) {
  if (L.npcId && world.npcs?.[L.npcId]) return L.npcId;
  const M = (state.lobbyNpcs ||= {});
  if (!M[L.id] || !state.generated?.[M[L.id]]) M[L.id] = generateNpc(state, world, { role: 'lobbyist', kind: 'lobbyist', region: 'Ontario', party: null, tier: 'B', extra: { name: L.name, roleLabel: `Lobbyist, ${L.firm}`.slice(0, 60), firm: L.firm, client: L.client } });
  return M[L.id];
}

// ------------------------------------------------------------------------------------------------ approaches to the player
/** The week's approach, if there is one: a lobbyist with an ask that fits the player's position. */
export function newApproach(state, world, rng) {
  const lob = lobbyOf(state);
  const role = lobbyRole(state);
  if (lob.asks.some((a) => a.status === 'open')) return null;
  if (role === 'lobbyist') return inbound(state, world, rng);
  const make = ASKS[role];
  if (!make || !rng.chance(role === 'minister' ? 0.7 : 0.55)) return null;
  const recent = new Set(lob.asks.filter((a) => a.week >= state.week - 6).map((a) => a.lobbyistId));
  const pool = LOBBYISTS.filter((L) => !recent.has(L.id) && !(L.group === 'labour' && role === 'business') && !(L.group === 'business' && role === 'union'));
  if (!pool.length) return null;
  const L = rng.pick(pool);
  const t = rng.pick(make(L, state.player.work || {}));
  const a = { id: `lob_${state.week}`, lobbyistId: L.id, npcId: lobbyistNpc(state, world, L), name: L.name, firm: L.firm, client: L.client, ask: t.ask, offer: t.offer, group: L.group, file: L.file, role, step: t.step, gain: t.gain, work: !!t.work, tip: !!t.tip, rumour: t.rumour ?? 0.5, week: state.week, status: 'open', dir: 'in' };
  lob.asks.push(a);
  return a;
}

const ROLE_WORD = { mp: 'the member', minister: 'the minister', senator: 'the senator', candidate: 'the candidate', organiser: 'the organiser', staffer: 'the office', media: 'the reporter', mla: 'the member', mayor: 'the mayor', union: 'the union', business: 'the firm', lobbyist: 'the firm' };
/**
 * Answer an approach: agree (a promise to keep), listen (promise nothing) or refuse. The ledger records it with what
 * it moved. For a lobbyist player the approach came from an NPC with an ask of their own (see inbound).
 */
export function answerApproach(state, world, id, how, { questFrom = null } = {}) {
  const lob = lobbyOf(state);
  const a = lob.asks.find((x) => x.id === id && x.status === 'open');
  if (!a) return { ok: false, error: 'That approach has lapsed.' };
  if (!['agree', 'listen', 'refuse'].includes(how)) return { ok: false, error: 'Agree, listen or refuse.' };
  if (a.kind === 'inbound') return answerInbound(state, world, a, how);
  a.status = how;
  const fx = [];
  const d = (path, amount, reason) => { if (!amount || !accruesLocally(state, path)) return; applyDelta(state, { path, amount, reason, kind: 'lobby' }); fx.push({ path, amount: round(amount, 1) }); };
  let text = '';
  if (how === 'agree') {
    d(`groups.${a.group}`, 1.5, `Did ${a.client} a favour`);
    for (const [k, v] of Object.entries(a.gain || {})) d(k, v, `${a.firm}: ${a.offer}`);
    if (a.rumour) d('rumour', a.rumour, a.role === 'minister' || a.role === 'staffer' ? 'A lobbyist with the run of the office' : 'Seen with a lobbyist');
    if (a.npcId) queueRegard(state, a.npcId, 2, `agreed to help ${a.client}`, { source: 'code', salience: 2, tags: ['lobby'] });
    if (a.tip) { const t = tipFor(state, world, a); if (t) fx.push({ path: 'notebook', amount: 1, label: 'a background quotation in your notebook' }); }
    const q = { id: `q_lob_${a.id}`, title: `Deliver for ${a.client}`, text: `You told ${a.name} you would: ${lowerKeep(a.ask)}.`, steps: [{ activity: a.step, times: 1, label: stepLabel(a.step) || undefined }], weeks: 4, reward: { [`groups.${a.group}`]: 1, ...(a.role === 'media' ? { press: 1 } : a.role === 'mp' ? { local: 0.5 } : { profile: 0.5 }) }, broken: { [`groups.${a.group}`]: -2, press: -1 }, commitment: true };
    if (questFrom) state.player.office.quests.push(questFrom(q));
    text = a.role === 'media' ? `${a.name} slides the envelope across the table. It is in your notebook, on background; ${a.client} will expect to read about it.` : `${a.name} shakes your hand. It is in your diary now, and in theirs.`;
  } else if (how === 'listen') {
    d(`groups.${a.group}`, 0.3, `Heard out ${a.client}`);
    if (a.npcId) queueRegard(state, a.npcId, 0.5, `heard out ${a.client}`, { source: 'code', salience: 1, tags: ['lobby'] });
    text = `You listen and promise nothing. ${a.name} leaves a card.`;
  } else {
    d(`groups.${a.group}`, -0.5, `Turned away ${a.client}`);
    if (a.npcId) queueRegard(state, a.npcId, -1, `would not see ${a.client}`, { source: 'code', salience: 1, tags: ['lobby'] });
    text = a.role === 'mp' || a.role === 'minister' ? `Your Hill staffer shows ${a.name} out.` : `You tell ${a.name} no. ${a.name.split(' ')[0]} thanks you for your time and means the opposite.`;
  }
  lob.ledger.push({ week: state.week, dir: 'in', name: a.name, firm: a.firm, role: `lobbyist for ${a.client}`, client: a.client, ask: a.ask, how, effects: fx.filter((e) => e.path !== 'notebook'), note: fx.find((e) => e.path === 'notebook')?.label || null });
  trim(lob);
  return { ok: true, text, effects: fx };
}
const trim = (lob) => { if (lob.ledger.length > 60) lob.ledger.splice(0, lob.ledger.length - 60); if (lob.asks.length > 40) lob.asks.splice(0, lob.asks.length - 40); };
const TIPS = [
  (a) => `The department's own figures show ${a.client} lose a third of their ${a.file} business if this goes through, and the minister has seen them.`,
  (a) => `There is a memorandum on ${a.file} going to cabinet within the month. ${a.client.charAt(0).toUpperCase()}${a.client.slice(1)} were never consulted, and two ministers are unhappy about it.`,
  (a) => `Ask the minister's office how many jobs the ${a.file} decision costs. They have the number and they have not released it.`,
];
function tipFor(state, world, a) {
  const p = state.player;
  if (posOf(state) !== 'media' || !a.npcId) return null;
  const press = ((p.office ||= {}).press ||= { notebook: [], editor: null, sourced: [] });
  const rng = rngFrom(state.seed, 'tip', a.id);
  const text = fresh(state, rng, 'lobby.tip', TIPS)(a);
  const q = { id: `nq_tip_${a.id}`, npcId: a.npcId, week: state.week, topic: `${a.file}: ${a.client}`, text, full: text, threadId: null, background: true, declined: false, used: [], tip: true };
  press.notebook.push(q);
  return q;
}

// ------------------------------------------------------------------------------------------------ the lobbyist's own book
export const CLIENTS = F([
  { key: 'rail', name: 'the railway car builders', group: 'business', file: 'transport', word: 'Transport', want: 'the next order of passenger cars built in Canada', region: 'Ontario', towns: ['Thunder Bay', 'Kitchener'], fee: 7000 },
  { key: 'pulp', name: 'the pulp and paper producers', group: 'business', file: 'environment', word: 'Environment', want: 'three more years to meet the effluent rules', region: 'Quebec', towns: ['Chicoutimi', 'Sherbrooke'], fee: 8000 },
  { key: 'grain', name: 'a prairie grain co-operative', group: 'farm', file: 'agriculture', word: 'Agriculture', want: 'the Crow rate left alone', region: 'Prairies', towns: ['Brandon', 'Saskatoon'], fee: 5000 },
  { key: 'pipe', name: 'an Alberta gas pipeline company', group: 'business', file: 'energy', word: 'Energy', want: 'approval of the line to the eastern market', region: 'Prairies', towns: ['Red Deer', 'Lethbridge'], fee: 9000 },
  { key: 'cable', name: 'the cable television operators', group: 'business', file: 'communications', word: 'Communications', want: 'pay television licensed without a Crown monopoly', region: 'Ontario', towns: ['Kitchener', 'Sudbury'], fee: 6500 },
  { key: 'fish', name: 'the inshore fishermen\'s co-operative', group: 'labour', file: 'fisheries', word: 'Fisheries', want: 'a larger inshore share of the groundfish quota', region: 'Atlantic', towns: ['Sydney', 'Moncton'], fee: 4500 },
  { key: 'drugs', name: 'the generic drug makers', group: 'business', file: 'health', word: 'Health', want: 'compulsory licensing of patents kept as it is', region: 'Ontario', towns: ['Kitchener'], fee: 7500 },
  { key: 'truck', name: 'a trucking association', group: 'business', file: 'transport', word: 'Transport', want: 'one set of weight rules from coast to coast', region: 'BC', towns: ['Kamloops'], fee: 5500 },
  { key: 'city', name: 'a mid-sized city\'s council', group: 'education', file: 'housing', word: 'Housing', want: 'the federal share of its sewage plant', region: 'Ontario', towns: ['Sudbury', 'Thunder Bay'], fee: 4000 },
]);
export const PITCHES = F({
  brief: { label: 'Leave a brief', hours: 2, attr: 'policy', base: 0.5, note: 'A two-page case on the merits, with the numbers.' },
  favour: { label: 'Offer help', hours: 2, attr: 'backroom', base: 0.55, note: 'Your client can be useful to them: a plant tour, a speaker, tables at a dinner. You will owe, or be owed.' },
  pressure: { label: 'Bring pressure', hours: 3, attr: 'organization', base: 0.42, note: 'Letters from home, a delegation, a word to the papers. It works, or it sours them.' },
  quiet: { label: 'A quiet word', hours: 1, attr: 'retail', base: 0.3, note: 'No paper and no witnesses. It needs a relationship to work.' },
});
const WEIGHT = { minister: 2, staff: 1.25, senator: 1, mp: 0.75, candidate: 0.5, organiser: 1, reporter: 1, mla: 0.5, mayor: 0.5 };
const KIND_WORD = { minister: 'Ministers', staff: 'Ministers\' staff', senator: 'Senators', mp: 'Members of the House', candidate: 'Candidates', organiser: 'Party organisers', reporter: 'Reporters (as sources)', mla: 'Provincial members', mayor: 'Mayors' };
const NEED = 3;

function book(state, world) {
  const p = state.player; p.office ||= {};
  const b = (p.office.book ||= { clients: [], n: 0, approaches: [] });
  if (!b.clients.length && !b.seeded && posOf(state) === 'lobbyist') { b.seeded = true; addClient(state, world, rngFrom(state.seed, 'client0')); }
  return b;
}
function addClient(state, world, rng) {
  const b = state.player.office.book;
  const have = new Set(b.clients.filter((c) => c.status === 'active').map((c) => c.key));
  const pool = CLIENTS.filter((c) => !have.has(c.key));
  if (!pool.length) return null;
  const C = rng.pick(pool);
  const c = { id: `cl_${++b.n}`, key: C.key, name: C.name, group: C.group, file: C.file, word: C.word, want: C.want, region: C.region, towns: C.towns, fee: C.fee, since: state.week, due: state.week + 12, progress: 0, status: 'active', log: [] };
  b.clients.push(c);
  return c;
}
/** Sign a client (from the lobbyist's own work when it lands). */
export function signClient(state, world, rng) {
  if (posOf(state) !== 'lobbyist') return null;
  book(state, world);
  if (state.player.office.book.clients.filter((c) => c.status === 'active').length >= 4) return null;
  return addClient(state, world, rng);
}

/** The people a client's case can be taken to, by kind. Lazy ones carry a key instead of an id until approached. */
export function lobbyTargets(state, world, client) {
  const p = state.player;
  const mins = ministersNow(state, world).filter((m) => m.npcId !== p.id);
  const fit = (m) => (m.portfolios || [m.title]).some((x) => String(x).includes(client.word));
  const minList = [...mins.filter(fit), ...mins.filter((m) => !fit(m) && m.title !== 'Prime Minister').slice(0, 5)].slice(0, 7);
  const G = [];
  G.push({ kind: 'minister', items: minList.map((m) => ({ key: m.npcId, name: m.name, role: m.title, fit: fit(m) })) });
  G.push({ kind: 'staff', items: minList.slice(0, 5).map((m) => ({ key: `staff:${m.npcId}`, name: nameOf(state, world, state.notables?.staff?.[m.npcId]) || `The executive assistant to ${m.name}`, role: `Executive assistant, ${m.title}`, fit: fit(m) })) });
  G.push({ kind: 'senator', items: senators(state, world).map((id) => ({ key: id, name: nameOf(state, world, id), role: `Senator, ${partyOf(state, world, id) || 'independent'}` })) });
  const region = client.region;
  const mps = Object.entries(state.ridings).filter(([rid, r]) => r.mp && r.mp !== p.id && world.ridingById[rid]?.region === region && isActive(state, world, r.mp)).map(([rid, r]) => ({ rid, id: r.mp })).sort((a, b) => (card(state, world, b.id)?.stats?.profile || 0) - (card(state, world, a.id)?.stats?.profile || 0) || (a.id < b.id ? -1 : 1)).slice(0, 6);
  G.push({ kind: 'mp', items: mps.map((m) => ({ key: m.id, name: nameOf(state, world, m.id), role: `MP for ${world.ridingById[m.rid].name} (${partyOf(state, world, m.id) || ''})` })) });
  const rids = [...new Set([...Object.entries(state.house?.byElections || {}).filter(([, b]) => b.status === 'called').map(([rid]) => rid), ...(state.flags?.campaign ? mps.slice(0, 2).map((m) => m.rid) : [])])].slice(0, 3);
  const cands = rids.length ? candidatesView(state, world, { rids }).filter((c) => !c.incumbent && !c.player) : [];
  G.push({ kind: 'candidate', items: cands.map((c) => ({ key: c.id || `cand:${c.rid}:${c.party}`, name: c.name, role: `${c.party} candidate, ${c.riding}` })) });
  G.push({ kind: 'organiser', items: partyIds(state, { includeOther: false }).map((k) => ({ key: `org:${k}`, name: nameOf(state, world, state.notables?.organisers?.[k]) || `The ${k} national director`, role: `National director, ${k}` })) });
  G.push({ kind: 'reporter', items: Object.values(world.npcs).filter((n) => n.kind === 'reporter' && isActive(state, world, n.id)).slice(0, 8).map((n) => ({ key: n.id, name: n.name, role: world.outletById?.[n.outlet || n.outletId]?.name || 'Press Gallery' })) });
  const provs = [...new Set((client.towns || []).map((t) => TOWNS.find((x) => x[0] === t)?.[1]).filter(Boolean))];
  G.push({ kind: 'mla', items: provs.map((pv) => ({ key: `mla:${pv}`, name: nameOf(state, world, state.notables?.mlas?.[pv]) || `A provincial member (${pv})`, role: `Provincial member, ${pv}` })) });
  G.push({ kind: 'mayor', items: (client.towns || []).map((t) => ({ key: `mayor:${t}`, name: nameOf(state, world, state.notables?.mayors?.[t]) || `The mayor of ${t}`, role: `Mayor of ${t}` })) });
  return G.filter((g) => g.items.length).map((g) => ({ ...g, label: KIND_WORD[g.kind] }));
}
function resolveTarget(state, world, key) {
  const k = String(key || '');
  let m;
  if ((m = /^staff:(.+)$/.exec(k))) return { id: staffOf(state, world, m[1]), kind: 'staff', principal: m[1] };
  if ((m = /^cand:([^:]+):(.+)$/.exec(k))) return { id: meetCandidate(state, world, m[1], m[2]), kind: 'candidate' };
  if ((m = /^org:(.+)$/.exec(k))) return { id: organiserOf(state, world, m[1]), kind: 'organiser' };
  if ((m = /^mla:(.+)$/.exec(k))) return { id: mlaOf(state, world, m[1]), kind: 'mla' };
  if ((m = /^mayor:(.+)$/.exec(k))) return { id: mayorOf(state, world, m[1]), kind: 'mayor' };
  const n = card(state, world, k);
  if (!n) return { id: null, kind: null };
  const kind = ministersNow(state, world).some((x) => x.npcId === k) ? 'minister' : n.notable === 'staff' ? 'staff' : n.notable === 'senator' || n.kind === 'senator' ? 'senator' : n.kind === 'reporter' ? 'reporter' : n.notable === 'organiser' ? 'organiser' : n.notable === 'mla' ? 'mla' : n.notable === 'mayor' ? 'mayor' : n.candidate && n.kind === 'candidate' ? 'candidate' : 'mp';
  return { id: k, kind, principal: n.principal || null };
}

const SAID = {
  office: {
    agreed: ['read the first page while you watched, then asked for a second copy for the deputy minister. "Leave it with me" is as close to yes as that office comes.', 'asked two hard questions, got two straight answers and said the file would be on the agenda before the month was out.'],
    heard: ['took the brief and gave nothing away. The file is on the desk; whether it is on the agenda is another matter.', 'listened, made a note and asked who else supports it. You will need a better answer to that next time.'],
    refused: ['was polite for four minutes and looked at the clock for the fifth. The answer, without the word being used, was no.', 'said the department has its own advice on the matter, and that it does not come from Sparks Street.'],
  },
  parliament: {
    agreed: ['will raise it in committee, and said so in front of a witness, which is how you know it will happen.', 'liked the argument and liked more that nobody else had brought it. A question is promised.'],
    heard: ['heard you out over a coffee in the West Block cafeteria and promised to read the brief on the train home.', 'said the case was a fair one and that the timing was not. Come back after the estimates.'],
    refused: ['said, kindly, that this was not a fight for this session. The kindness was real; so was the refusal.', 'does not carry water for clients, and said so loudly enough for the next table to hear.'],
  },
  party: {
    agreed: ['saw the use of it at once: a resolution, a plank or a line in the literature, and your client in the room when it is written.', 'counted what your client could do for the campaign, then agreed. It was that order, and nobody pretended otherwise.'],
    heard: ['took the brief and your card, and said the platform committee meets next month.', 'wanted to know what it would cost in votes somewhere else. You did not have that answer ready.'],
    refused: ['said the party cannot be seen to be for sale this year, of all years.', 'heard "client" and stopped listening.'],
  },
  press: {
    agreed: ['took the documents, checked two figures by telephone while you waited and said there was a story in it by the weekend.', 'has been looking for a way into that file for a month. Your client will be in print, for better and for worse.'],
    heard: ['took notes, on background, and promised nothing. A reporter who promises is not one you want.', 'said it was half a story. Find the other half, or find someone to say it on the record.'],
    refused: ['does not write stories that arrive by courier from Sparks Street.', 'asked who was paying you, wrote that down instead, and closed the notebook.'],
  },
  local: {
    agreed: ['will write to Ottawa on letterhead, and send a copy to the local paper, which is the part that counts.', 'saw the payroll in it for the town and agreed before you had finished.'],
    heard: ['wants to take it to council first, which is a way of saying not yet.', 'asked what Ottawa had said. "Nothing yet" was not the answer that would move it.'],
    refused: ['has an election of their own to think about, and your client is not popular on that main street.', 'said the town stays out of other people\'s arguments with Ottawa.'],
  },
};
const SCENE = { minister: 'office', staff: 'office', senator: 'parliament', mp: 'parliament', candidate: 'party', organiser: 'party', reporter: 'press', mla: 'local', mayor: 'local' };
const GROUP_FIT = (state, world, id, client) => { const k = partyOf(state, world, id); if (!k) return 0; if (client.group === 'business') return k === 'NDP' ? -0.15 : k === 'PC' ? 0.05 : 0; if (client.group === 'labour') return k === 'NDP' ? 0.12 : k === 'PC' ? -0.1 : 0; if (client.group === 'farm') return k === 'SC' || k === 'PC' ? 0.05 : 0; return 0; };

/**
 * Take a client's case to someone. Costs hours; three approaches a week; the same person once a week. The person
 * agrees, hears you out or refuses (pressure that fails sours them), the client's file moves accordingly, and the
 * ledger records it.
 */
export function lobbyApproach(state, world, { clientId, target, pitch = 'brief' } = {}) {
  if (posOf(state) !== 'lobbyist') return { ok: false, error: 'Not in your line of work.' };
  const b = book(state, world);
  const c = b.clients.find((x) => x.id === clientId && x.status === 'active');
  const P = PITCHES[pitch];
  if (!c) return { ok: false, error: 'No such client on your books.' };
  if (!P) return { ok: false, error: 'Not a way to make the case.' };
  const wk = b.approaches.filter((x) => x.week === state.week);
  if (wk.length >= 3) return { ok: false, error: 'Three approaches a week is all a file can bear.' };
  if (P.hours > freeHours(state) + 1e-9) return { ok: false, error: `Needs ${P.hours} free hours this week.` };
  const t = resolveTarget(state, world, target);
  if (!t.id || t.id === state.player.id) return { ok: false, error: 'Nobody by that name to see.' };
  if (wk.some((x) => x.targetId === t.id)) return { ok: false, error: 'You have already been to see them this week.' };
  const p = state.player;
  p.hours.cardHours = (p.hours.cardHours || 0) + P.hours;
  const rng = rngFor(state, 'lobby', c.id, t.id, pitch);
  const rel = relOf(state, t.id);
  let rg = 0; try { rg = regard(state, world, t.id); } catch { rg = 0; }
  const fitsFile = t.kind === 'minister' || t.kind === 'staff' ? ministersNow(state, world).some((m) => (m.npcId === t.id || m.npcId === t.principal) && (m.portfolios || [m.title]).some((x) => String(x).includes(c.word))) : true;
  let chance = P.base + ((p.attrs?.[P.attr] ?? 3) - 3) * 0.06 + clamp(rg, -60, 60) / 200 + GROUP_FIT(state, world, t.id, c) + (rel.owedToPlayer > 0 ? 0.1 : 0) - (t.kind === 'minister' ? 0.1 : 0) + (fitsFile ? 0.05 : -0.12);
  if (pitch === 'quiet') chance += rel.lastContact != null || rel.memory.length ? 0.25 : -0.05;
  chance = clamp(chance, 0.08, 0.9);
  const x = rng.next();
  const outcome = x < chance * 0.6 ? 'agreed' : x < chance + 0.22 ? 'heard' : 'refused';
  const soured = outcome === 'refused' && pitch === 'pressure';
  const fx = [];
  const d = (path, amount, reason) => { if (!amount) return; applyDelta(state, { path, amount, reason, kind: 'lobby' }); fx.push({ path, amount: round(amount, 1) }); };
  const name = nameOf(state, world, t.id) || 'They';
  const why = `${name} and ${c.name}`;
  const w = WEIGHT[t.kind] || 0.5;
  let gain = 0;
  if (outcome === 'agreed') {
    gain = w * (fitsFile ? 1 : 0.5);
    d(`groups.${c.group}`, 0.5, why); d('profile', 0.2, why);
    if (t.kind === 'reporter') { d('press', 0.5, `${name} runs the story`); d('rumour', 0.2, 'Lobbying in the papers'); }
    if (t.kind === 'minister' || t.kind === 'staff') d('caucus', 0.3, why);
    queueRegard(state, t.id, 1, `took up the case of ${c.name}`, { source: 'code', salience: 2, tags: ['lobby'] });
    if (pitch === 'favour') addFavour(state, t.id, 'owedByPlayer', 1); else if (rel.owedToPlayer > 0) rel.owedToPlayer -= 1;
  } else if (outcome === 'heard') {
    gain = 0.25 * w;
    queueRegard(state, t.id, 0.3, `heard the case for ${c.name}`, { source: 'code', salience: 1, tags: ['lobby'] });
  } else {
    queueRegard(state, t.id, soured ? -3 : -1, soured ? `was leaned on over ${c.name}` : `turned down ${c.name}`, { source: 'code', salience: soured ? 3 : 1, tags: ['lobby'] });
    if (soured) { d('rumour', 0.3, 'Heavy-handed lobbying'); gain = -0.25; }
  }
  try { addMemory(state, world, t.id, { what: `was lobbied by ${p.name} for ${c.name} (${outcome})`, effect: outcome === 'agreed' ? 1 : soured ? -2 : 0, salience: 2, tags: ['lobby'] }, { spread: false }); } catch { /* regard is queued either way */ }
  c.progress = round(clamp(c.progress + gain, 0, NEED + 1), 2);
  const said = fresh(state, rng, `lobby.${SCENE[t.kind] || 'parliament'}.${outcome}`, SAID[SCENE[t.kind] || 'parliament'][outcome]);
  let text = `${name} ${said}${soured ? ' The pressure was noticed, and resented.' : ''}`;
  c.log.push({ week: state.week, targetId: t.id, name, kind: t.kind, pitch, outcome });
  if (c.log.length > 12) c.log.shift();
  b.approaches.push({ week: state.week, clientId: c.id, targetId: t.id, pitch, outcome });
  if (b.approaches.length > 40) b.approaches.splice(0, b.approaches.length - 40);
  const lob = lobbyOf(state);
  const role = card(state, world, t.id)?.roleLabel || KIND_WORD[t.kind]?.replace(/s$/, '') || '';
  lob.ledger.push({ week: state.week, dir: 'out', name, role, client: c.name, ask: `${P.label}: ${c.want}`, how: soured ? 'soured' : outcome, effects: fx, progress: c.progress });
  let delivered = null;
  if (c.progress >= NEED) { delivered = deliver(state, world, c); text += ` ${delivered.text}`; }
  trim(lob);
  return { ok: true, outcome: soured ? 'soured' : outcome, targetId: t.id, name, effects: [...fx, ...(delivered?.effects || [])], progress: c.progress, need: NEED, delivered: !!delivered, text };
}
function deliver(state, world, c) {
  const fx = [];
  const d = (path, amount, reason) => { applyDelta(state, { path, amount, reason, kind: 'lobby' }); fx.push({ path, amount: round(amount, 1) }); };
  c.status = 'delivered'; c.doneWeek = state.week;
  d('money.personal', c.fee, `Success fee: ${c.name}`); d(`groups.${c.group}`, 1.5, `Delivered for ${c.name}`); d('profile', 1, `Delivered for ${c.name}`);
  lobbyOf(state).ledger.push({ week: state.week, dir: 'out', name: c.name, role: 'your client', client: c.name, ask: c.want, how: 'delivered', effects: fx, progress: c.progress });
  state.log.push({ week: state.week, type: 'lobby_delivered', ref: c.key });
  return { effects: fx, text: `That is enough: ${c.name} have ${c.want}, or as near as Ottawa gives. The success fee is $${c.fee.toLocaleString('en-CA')}.` };
}

// NPCs who come to the lobbyist with asks of their own.
const INBOUND = [
  { from: 'staff', ask: (c, n) => `${n.principalName || 'The minister'} goes to cabinet on ${c.file} next week and wants to know where ${c.name} really stand. Can you get the office their numbers by Friday?`, yes: { caucus: 0.8, profile: 0.3 }, progress: 0.75, no: -1.5, label: 'Get the minister\'s office the industry\'s numbers' },
  { from: 'candidate', ask: (c) => `I need an introduction to the people who give in this town, and ${c.name} know all of them. Will you make three telephone calls for me?`, yes: { partyBase: 1 }, progress: 0, owed: true, no: -1, label: 'Introduce a candidate to your client\'s donors' },
  { from: 'reporter', ask: (c) => `I hear ${c.name} are unhappy with what is coming on ${c.file}. Talk to me on background and I will keep your name out of it.`, yes: { press: 1 }, progress: 0.5, rumour: 0.3, no: -0.5, label: 'Talk to a reporter on background' },
  { from: 'senator', ask: (c) => `The committee needs a witness who knows ${c.file} from the inside before it reports. Will ${c.name} send someone, and will you prepare them?`, yes: { profile: 0.5 }, progress: 1, no: -1, label: 'Send a witness to the Senate committee' },
  { from: 'organiser', ask: (c) => `The party is short for the fall. If ${c.name} took two tables at the leader's dinner it would be remembered, by the people who do the remembering.`, yes: { partyBase: 1.5, 'money.personal': -600 }, progress: 0.25, owed: true, no: -1, label: 'Buy tables at the leader\'s dinner' },
  { from: 'mayor', ask: (c, n) => `${n.town || 'The town'} needs the federal share of its water works and nobody in Ottawa returns our calls. You know the building. What would it cost to have you make them?`, yes: { 'money.personal': 2500, profile: 0.3 }, progress: 0, client: true, no: -0.5, label: 'Take a town on as a client' },
  { from: 'mla', ask: (c) => `The province and Ottawa are about to fall out over ${c.file}, and ${c.name} are caught in the middle. If I give you the province's position early, will you tell me what Ottawa is thinking?`, yes: { profile: 0.4 }, progress: 0.5, owed: true, no: -0.5, label: 'Trade what you know with a provincial member' },
];
function inbound(state, world, rng) {
  const b = book(state, world);
  const lob = lobbyOf(state);
  const active = b.clients.filter((c) => c.status === 'active');
  if (!active.length || !rng.chance(0.6)) return null;
  const c = rng.pick(active);
  const recent = new Set(lob.asks.filter((a) => a.week >= state.week - 4).map((a) => a.from));
  const pool = INBOUND.filter((t) => !recent.has(t.from));
  const t = rng.pick(pool.length ? pool : INBOUND);
  let id = null; const extra = {};
  if (t.from === 'staff') { const mins = ministersNow(state, world).filter((m) => m.title !== 'Prime Minister' && m.npcId !== state.player.id); const m = mins.find((x) => (x.portfolios || [x.title]).some((y) => String(y).includes(c.word))) || mins[rng.int(0, Math.max(0, mins.length - 1))]; if (!m) return null; id = staffOf(state, world, m.npcId); extra.principalName = m.name; }
  else if (t.from === 'candidate') { const rids = Object.entries(state.house?.byElections || {}).filter(([, x]) => x.status === 'called').map(([rid]) => rid); const rid = rids[0] || Object.keys(state.ridings).filter((r) => world.ridingById[r]?.region === c.region).sort()[rng.int(0, 12)]; const parties = partyIds(state, { includeOther: false }); const row = candidatesView(state, world, { rids: [rid] }).filter((x) => !x.incumbent && !x.player && parties.includes(x.party)); const pick = row[rng.int(0, Math.max(0, row.length - 1))]; if (!pick) return null; id = pick.id || meetCandidate(state, world, pick.rid, pick.party); }
  else if (t.from === 'reporter') { const rs = Object.values(world.npcs).filter((n) => n.kind === 'reporter' && isActive(state, world, n.id)); id = rs.length ? rs[rng.int(0, rs.length - 1)].id : null; }
  else if (t.from === 'senator') { const ss = senators(state, world); id = ss[rng.int(0, Math.max(0, ss.length - 1))] || null; }
  else if (t.from === 'organiser') { const ks = partyIds(state, { includeOther: false }); id = organiserOf(state, world, state.player.party && ks.includes(state.player.party) ? state.player.party : ks[rng.int(0, ks.length - 1)]); }
  else if (t.from === 'mayor') { const town = c.towns?.[rng.int(0, Math.max(0, (c.towns?.length || 1) - 1))] || 'Sudbury'; id = mayorOf(state, world, town); extra.town = town; }
  else if (t.from === 'mla') { const pv = TOWNS.find((x) => x[0] === c.towns?.[0])?.[1] || 'ON'; id = mlaOf(state, world, pv); }
  if (!id) return null;
  const n = card(state, world, id) || {};
  const a = { id: `lob_${state.week}`, kind: 'inbound', dir: 'in', from: t.from, npcId: id, name: n.name, firm: n.roleLabel || KIND_WORD[t.from]?.replace(/s$/, '') || '', client: c.name, clientId: c.id, ask: t.ask(c, extra), label: t.label, offer: t.owed ? 'a favour owed to you' : t.client ? 'a retainer' : t.progress ? `a step forward for ${c.name}` : 'their goodwill', group: c.group, file: c.file, role: 'lobbyist', tpl: INBOUND.indexOf(t), week: state.week, status: 'open' };
  lob.asks.push(a);
  return a;
}
function answerInbound(state, world, a, how) {
  const lob = lobbyOf(state);
  const t = INBOUND[a.tpl] || INBOUND[0];
  const b = book(state, world);
  const c = b.clients.find((x) => x.id === a.clientId);
  a.status = how;
  const fx = [];
  const d = (path, amount, reason) => { if (!amount) return; applyDelta(state, { path, amount, reason, kind: 'lobby' }); fx.push({ path, amount: round(amount, 1) }); };
  let text = '';
  if (how === 'agree') {
    for (const [k, v] of Object.entries(t.yes || {})) d(k, v, `${a.name}: ${a.label}`);
    if (t.rumour) d('rumour', t.rumour, 'Talking to the press about a client');
    queueRegard(state, a.npcId, 2.5, `was helped by ${state.player.name}`, { source: 'code', salience: 2, tags: ['lobby'] });
    if (t.owed) addFavour(state, a.npcId, 'owedToPlayer', 1);
    if (c && c.status === 'active' && t.progress) c.progress = round(clamp(c.progress + t.progress, 0, NEED + 1), 2);
    if (t.client) signClient(state, world, rngFor(state, 'client-in', a.id));
    text = `You say yes to ${a.name}.${t.owed ? ' That is a favour owed to you, and it will be remembered.' : ''}${c && t.progress ? ` It moves ${poss(c.name)} file along.` : ''}`;
    if (c && c.status === 'active' && c.progress >= NEED) { const dl = deliver(state, world, c); fx.push(...dl.effects); text += ` ${dl.text}`; }
  } else if (how === 'listen') {
    queueRegard(state, a.npcId, 0.3, 'was heard out', { source: 'code', salience: 1, tags: ['lobby'] });
    text = `You tell ${a.name} you will think about it, which both of you know is not yes.`;
  } else {
    queueRegard(state, a.npcId, t.no || -1, `was turned down by ${state.player.name}`, { source: 'code', salience: 2, tags: ['lobby'] });
    text = `You tell ${a.name} no. Doors that close in this town are remembered.`;
  }
  lob.ledger.push({ week: state.week, dir: 'in', name: a.name, role: a.firm, client: a.client, ask: a.label, how, effects: fx, progress: c?.progress });
  trim(lob);
  return { ok: true, text, effects: fx };
}

/** The week's tick for a lobbyist: retainers come in each month; a client kept waiting too long walks. */
export function tickLobby(state, world) {
  if (posOf(state) !== 'lobbyist') return [];
  const b = book(state, world);
  const out = [];
  for (const c of b.clients.filter((x) => x.status === 'active')) {
    if ((state.week - c.since) % 4 === 0 && state.week > c.since) applyDelta(state, { path: 'money.personal', amount: 1500, reason: `Retainer: ${c.name}`, kind: 'lobby' });
    if (state.week > c.due) {
      c.status = 'lost';
      const fx = [];
      for (const [path, amount] of [[`groups.${c.group}`, -1], ['profile', -0.5]]) { applyDelta(state, { path, amount, reason: `${c.name} took their business elsewhere`, kind: 'lobby' }); fx.push({ path, amount }); }
      lobbyOf(state).ledger.push({ week: state.week, dir: 'out', name: c.name, role: 'your client', client: c.name, ask: c.want, how: 'lost', effects: fx, progress: c.progress });
      out.push({ text: `${c.name} have taken their file to another firm: twelve weeks and not enough to show for it.` });
    }
  }
  b.clients = b.clients.filter((c) => c.status === 'active' || (c.doneWeek ?? c.due) >= state.week - 12);
  // word travels: a firm with room on its books is approached (an empty book never stays empty for long), and a
  // result delivered brings the next client sooner
  const active = b.clients.filter((c) => c.status === 'active').length;
  const justDelivered = b.clients.some((c) => c.status === 'delivered' && (c.doneWeek ?? -9) >= state.week - 3);
  const idle = active === 0 ? state.week - Math.max(0, ...b.clients.map((c) => c.doneWeek ?? c.due ?? 0), b.lastInbound || 0) : 0;
  const chance = active === 0 ? (idle >= 2 ? 1 : 0.6) : active === 1 ? (justDelivered ? 0.5 : 0.22) : active < 4 ? (justDelivered ? 0.25 : 0.08) : 0;
  if (chance && rngFor(state, 'client-walkin', state.week).chance(chance)) {
    const c = addClient(state, world, rngFor(state, 'client-walkin-pick', state.week));
    if (c) {
      b.lastInbound = state.week;
      const why = justDelivered ? 'They heard what you delivered for your last client.' : active === 0 ? 'They were told your book has room.' : 'Somebody on the Hill gave them your name.';
      const text = `${c.name.charAt(0).toUpperCase()}${c.name.slice(1)} have retained you. ${why} They want ${c.want}, and they will give you twelve weeks.`;
      (b.news ||= []).push({ week: state.week, text });
      if (b.news.length > 6) b.news.splice(0, b.news.length - 6);
      lobbyOf(state).ledger.push({ week: state.week, dir: 'in', name: c.name, role: 'a new client', client: c.name, ask: c.want, how: 'retained', effects: [], progress: 0 });
      state.inbox.slips.push({ id: `S-client-${state.week}-${c.id}`, from: state.player.staff?.la || null, week: state.week, subject: `A new client: ${c.name}`, text: `${text} The file is open on your desk in My Office, under "Your clients".`, options: ['R-noted'], lapseWeek: state.week + 2, kind: 'note' });
      out.push({ text });
    }
  }
  return out;
}

/** The lobbyist's book for the UI: clients with progress and where each case can go, the pitches, this week's count. */
export function lobbyBook(state, world) {
  if (posOf(state) !== 'lobbyist') return null;
  const b = book(state, world);
  const used = b.approaches.filter((x) => x.week === state.week);
  return {
    clients: b.clients.filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name, want: c.want, file: c.file, fee: c.fee, progress: c.progress, need: NEED, weeksLeft: Math.max(0, c.due - state.week), log: c.log.slice(-4).reverse(), targets: lobbyTargets(state, world, c).map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, seen: used.some((u) => u.targetId === i.key) })) })) })),
    past: b.clients.filter((c) => c.status !== 'active').map((c) => ({ name: c.name, status: c.status, want: c.want })),
    pitches: Object.entries(PITCHES).map(([id, p]) => ({ id, ...p })), left: Math.max(0, 3 - used.length), news: (b.news || []).filter((x) => x.week >= state.week - 3).slice(-2).reverse(),
  };
}

/**
 * A lobbyist's public appearance for a client (batch 8: office.js holdAppearance): a press conference with the client,
 * or testimony before a Commons committee. The client's file moves by how it went; it is in the client's log.
 */
export function clientAppearance(state, world, kind, band, { topic = '' } = {}) {
  if (posOf(state) !== 'lobbyist') return null;
  const b = book(state, world);
  const active = b.clients.filter((c) => c.status === 'active');
  const c = active.find((x) => topic && new RegExp(String(x.file).split(/\s/)[0], 'i').test(topic)) || active.sort((x, y) => x.due - y.due)[0];
  if (!c) return null;
  const gain = band === 'strong' ? 0.8 : band === 'fine' ? 0.4 : -0.1;
  c.progress = round(clamp(c.progress + gain, 0, NEED + 1), 2);
  const name = kind === 'testimony' ? `the ${c.word || c.file} committee` : 'the press conference';
  c.log.push({ week: state.week, targetId: null, name: kind === 'testimony' ? `Testimony before ${name}` : `A press conference with ${c.name}`, kind, pitch: kind, outcome: band === 'rough' ? 'heard' : 'agreed' });
  if (c.log.length > 12) c.log.shift();
  return { client: c.name, file: c.file, word: c.word || null, gain, progress: c.progress, need: NEED };
}
