// Builds the fixture mini-world in tests/fixtures/data/ (ENGINE, ARCH §16 E1).
// The ridings and MPs come from the real SOURCE data (so ids and numbers are real); everything else is a
// hand-written stand-in for CONTENT's files, used by unit tests and, until CONTENT lands, as the fallback
// the engine loads for any missing data/ file. Every historical claim carries `conf`.
// Run: node tests/fixtures/build-fixtures.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../../engine/data.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'data');
fs.mkdirSync(out, { recursive: true });
const write = (f, j) => fs.writeFileSync(path.join(out, f), JSON.stringify(j, null, 1) + '\n');

const real = await loadWorld({ base: new URL('../../data/', import.meta.url).href, fallbackBase: null });
const RIDINGS = ['AB-006', 'AB-021', 'NL-007', 'NS-010', 'ON-007', 'ON-052', 'ON-061', 'ON-076', 'QC-003', 'QC-039', 'QC-047', 'SK-006'];
const strip = (r) => { const { ...x } = r; return x; };
write('ridings.json', RIDINGS.map((id) => strip(real.ridingById[id])));
const mpIds = RIDINGS.map((id) => real.ridingById[id].mpNpcId);
write('npcs-mps.json', mpIds.map((id) => { const n = { ...real.npcs[id] }; delete n.derived; n.tier = 'B'; return n; }));
// Core: tiers and roles for the fixture's real figures (others ignored); ridingId null where the riding is not in the fixture.
const coreIds = ['npc_joe_clark', 'npc_john_crosbie', 'npc_bill_kempling', 'npc_fabien_roy', 'npc_pierre_trudeau', 'npc_ed_broadbent', 'npc_james_jerome', 'npc_richard_janelle', 'npc_john_diefenbaker'];
write('npcs-core.json', coreIds.map((id) => {
  const n = { ...real.npcs[id] }; delete n.derived;
  n.tier = ['npc_james_jerome', 'npc_john_diefenbaker'].includes(id) ? 'A' : 'S';
  n.anchor = id === 'npc_john_diefenbaker' ? 'fixed' : 'soft';
  return n;
}));

// ---------------------------------------------------------------- fictional people (DESIGN §11.2; design-npcs-narrative §1.4)
const reporter = (id, name, gender, born, outlet, beat, traits, lookHints) => ({ id, name, real: false, tier: 'A', gender, born, party: null, role: `${beat} reporter`, outletId: outlet, beat, traits, lookHints, archetype: 'reporter', status: 'active' });
const fictional = [
  reporter('fic_mack_fennimore', 'Murray "Mack" Fennimore', 'm', 1924, 'O-ledger', 'columnist', ['gossip'], { hair: 'receding', glasses: 'horn_rim', facial: 'none', outfit: 'tweed' }),
  reporter('fic_claudette_vachon', 'Claudette Vachon', 'f', 1941, 'O-reveil', 'constitution', ['honest_broker'], { hair: 'bob', glasses: 'big_square', outfit: 'blouse' }),
  reporter('fic_gilles_thibodeau', 'Gilles Thibodeau', 'm', 1938, 'O-tapageur', 'scandal', ['gossip'], { hair: 'shag', facial: 'moustache', outfit: 'suit' }),
  reporter('fic_ray_dubchak', 'Ray Dubchak', 'm', 1935, 'O-northam', 'western', [], { hair: 'brush_cut', outfit: 'plaid_shirt' }),
  reporter('fic_bev_tolliver', 'Bev Tolliver', 'f', 1944, 'O-nightly', 'television', [], { hair: 'feathered', outfit: 'blouse' }),
  reporter('fic_hal_pruett', 'Hal Pruett', 'm', 1932, 'O-tctv', 'panel host', [], { hair: 'pompadour', outfit: 'suit' }),
  reporter('fic_anne_marie_kostash', 'Anne-Marie Kostash', 'f', 1946, 'O-courier', 'social policy', [], { hair: 'long_straight', glasses: 'wire', outfit: 'turtleneck' }),
  reporter('fic_doug_inkster', 'Doug "Ink" Inkster', 'm', 1940, 'O-cws', 'general', ['leaker'], { hair: 'side_part', glasses: 'wire', outfit: 'cardigan' }),
  reporter('fic_phil_garneau', 'Phil Garneau', 'm', 1929, 'O-capjournal', 'Hill gossip', ['gossip'], { hair: 'combover', outfit: 'three_piece' }),
  reporter('fic_sandy_macrury', 'Sandy MacRury', 'm', 1937, 'O-atlanticwire', 'fisheries', [], { hair: 'wavy_swept', facial: 'beard', outfit: 'tweed' }),
  reporter('fic_ted_wozniak', 'Ted Wozniak', 'm', 1933, 'O-labourvoice', 'labour', [], { hair: 'brush_cut', outfit: 'plaid_shirt' }),
  reporter('fic_dorothy_ames', 'Dorothy Ames', 'f', 1930, 'O-monthly', 'profiles', [], { hair: 'perm', glasses: 'cat_eye', outfit: 'twinset' }),
  // The player's day-to-day whip contacts: fictional regional deputy whips (ARCH D2). Tier S, can carry a storyline.
  { id: 'fic_ontario_deputy_whip', name: 'Gord McTeer', real: false, tier: 'S', gender: 'm', born: 1934, party: 'PC', role: 'Ontario deputy whip', regionKey: 'Ontario', archetype: 'whip', traits: ['loyalist', 'machine_pol'], lookHints: { hair: 'brush_cut', glasses: 'horn_rim', outfit: 'suit' }, status: 'active', fictionalMp: false },
  { id: 'fic_atlantic_deputy_whip', name: 'Alma Rousseau', real: false, tier: 'S', gender: 'f', born: 1931, party: 'PC', role: 'Atlantic deputy whip', regionKey: 'Atlantic', archetype: 'whip', traits: ['loyalist', 'forgiving'], lookHints: { hair: 'perm', outfit: 'twinset', pearls: true }, status: 'active' },
  { id: 'fic_prairies_deputy_whip', name: 'Hank Brodeur', real: false, tier: 'S', gender: 'm', born: 1929, party: 'PC', role: 'Western deputy whip', regionKey: 'Prairies', archetype: 'whip', traits: ['loyalist', 'grudge_holder'], lookHints: { hair: 'receding', facial: 'moustache', outfit: 'tweed' }, status: 'active' },
  { id: 'fic_quebec_deputy_whip', name: 'Lise Tanguay', real: false, tier: 'S', gender: 'f', born: 1940, party: 'PC', role: 'Quebec and BC deputy whip', regionKey: 'Quebec', archetype: 'whip', traits: ['honest_broker'], lookHints: { hair: 'bouffant', outfit: 'dress' }, status: 'active' },
  // PMO confidant slot and lobbyists
  { id: 'fic_bryce_holloway', name: 'Bryce Holloway', real: false, tier: 'A', gender: 'm', born: 1946, party: 'PC', role: "PMO staffer (the confidant)", archetype: 'staff', traits: ['gossip', 'ambitious'], lookHints: { hair: 'feathered', glasses: 'aviator', outfit: 'suit' }, status: 'active' },
  { id: 'fic_deirdre_vance', name: 'Deirdre Vance', real: false, tier: 'A', gender: 'f', born: 1938, party: null, role: 'Lobbyist, Bay Street firm', archetype: 'lobbyist', traits: ['fixer'], lookHints: { hair: 'bouffant', outfit: 'dress', pearls: true }, status: 'active' },
  // Riding-people templates (the generator fills names per riding).
  ...['association_president', 'treasurer', 'legislative_assistant', 'secretary', 'constituency_staff', 'notable_employer', 'notable_union', 'notable_clergy', 'notable_mayor', 'local_rival', 'local_editor', 'phone_in_host'].map((role) => ({ template: true, role, archetype: role.startsWith('notable') ? 'notable' : role === 'local_rival' ? 'rival' : role === 'local_editor' || role === 'phone_in_host' ? 'reporter' : 'staff', traitsPool: ['gossip', 'loyalist', 'ambitious', 'forgiving', 'cautious', 'clubbable', 'vain'], voiceRegister: 'plain small-town' })),
];
// CONTENT's shape: {meta, people, ridingTemplates}; kind/outlet/region field names.
write('npcs-fictional.json', {
  meta: { note: 'fixture stand-in for CONTENT', conf: 'fictional' },
  people: fictional.filter((f) => !f.template).map(({ archetype, outletId, regionKey, ...f }) => ({ ...f, kind: archetype === 'whip' ? 'deputy_whip' : archetype, role: archetype === 'whip' ? 'regional_deputy_whip' : f.role, outlet: outletId || null, region: regionKey || null })),
  ridingTemplates: fictional.filter((f) => f.template).map(({ template, ...t }) => ({ ...t, count: 1, idPattern: 'gen_NNNN', secretsAllowed: false })),
});

const NAMES = {
  first: {
    m: { en: ['Doug', 'Gord', 'Bill', 'Ron', 'Ken', 'Murray', 'Don', 'Bob', 'Jim', 'Wayne', 'Larry', 'Dave', 'Ted', 'Al', 'Harold', 'Ross', 'Cliff', 'Stan', 'Earl', 'Norm', 'Walt', 'Glen'],
         fr: ['Réjean', 'Gaston', 'Marcel', 'Yvon', 'Jean-Guy', 'Normand', 'Gilles', 'Claude', 'André', 'Roger', 'Denis', 'Pierre-Paul'] },
    f: { en: ['Marg', 'Doreen', 'Shirley', 'Joan', 'Bev', 'Linda', 'Carol', 'Elaine', 'Myrna', 'Pat', 'Gail', 'Donna', 'Irene', 'Lois', 'Peggy'],
         fr: ['Ghislaine', 'Lise', 'Huguette', 'Thérèse', 'Francine', 'Monique', 'Diane', 'Nicole', 'Jocelyne'] },
  },
  last: {
    Ontario: ['McTavish', 'Henderson', 'Brennan', 'Kowalski', 'Doyle', 'Fraser', 'Lockhart', 'Pettigrew', 'Varga', 'Thompson', 'Ruddick', 'Kerr'],
    Atlantic: ['MacIsaac', 'Doucette', 'LeBlanc', 'Fitzgerald', 'Hynes', 'Murphy', 'Chiasson', 'Rafuse', 'Zinck', 'Publicover'],
    Prairies: ['Hrynchuk', 'Olson', 'Lindgren', 'Schmidt', 'Pawlak', 'MacLeod', 'Wiebe', 'Kowalchuk', 'Sigurdson'],
    BC: ['Lum', 'Gill', 'Harrington', 'Nakamura', 'Sorensen', 'Bowie'],
    Quebec: ['Tremblay', 'Gagnon', 'Bouchard', 'Lavoie', 'Côté', 'Pelletier', 'Morin', 'Fortin', 'Gauthier', 'Bélanger'],
    North: ['Kuptana', 'Lafferty', 'Erasmus', 'McLeod'],
  },
};
// CONTENT's shape: first[lang][gender][decade], last[region][lang].
const decades = ['1910s', '1920s', '1930s', '1940s', '1950s'];
write('names.json', {
  meta: { composition: 'first = first[lang][gender][birthDecade]; last = last[region][lang]', conf: 'fictional' },
  first: Object.fromEntries(['en', 'fr'].map((l) => [l, Object.fromEntries(['m', 'f'].map((g) => [g, Object.fromEntries(decades.map((d) => [d, NAMES.first[g][l]]))]))])),
  last: Object.fromEntries(Object.entries(NAMES.last).map(([r, list]) => [r, { en: r === 'Quebec' ? ['Smith', 'MacDonald'] : list, fr: r === 'Quebec' ? list : ['Leblanc', 'Gagnon'] }])),
});

write('archetypes.json', [
  { id: 'pc_peterborough_teacher', party: 'PC', enabled: true, title: 'Peterborough schoolteacher', pitch: 'A history teacher and alderman who won a lean seat on the Lift Lock and the fall fair.', lookPreset: 'schoolteacher',
    choices: { startMode: 'backbench', party: 'PC', ridingId: 'ON-061', name: 'Peg Hollis', gender: 'f', age: 41, family: 'married_children', priorService: 'first', hometown: 'Peterborough',
      attrs: { oratory: 5, media: 4, retail: 6, organization: 4, policy: 5, backroom: 4, stamina: 5 }, lang: { en: 3, fr: 1 }, native: 'en', background: ['teacher'],
      traits: ['networker', 'local_legend', 'policy_wonk'], baggage: ['failed_business'], skills: [{ id: 'file', file: 'transport' }], ambitions: ['bring_home'],
      gmNote: 'Former alderman and history teacher; owes her start to the Lift Lock crowd; the old hardware store went under in 1975.', bio: '', look: null, lookPreset: 'schoolteacher' } },
  { id: 'pc_calgary_lawyer', party: 'PC', enabled: true, title: 'Calgary oilpatch lawyer', pitch: 'A sharp oil-and-gas lawyer in a safe Calgary seat who wants the world price and a seat at the table.', lookPreset: 'oilpatch',
    choices: { startMode: 'backbench', party: 'PC', ridingId: 'AB-006', name: 'Wes Kincaid', gender: 'm', age: 46, family: 'married', priorService: 'first', hometown: 'Calgary',
      attrs: { oratory: 5, media: 5, retail: 4, organization: 6, policy: 5, backroom: 5, stamina: 4 }, lang: { en: 3, fr: 0 }, native: 'en', background: ['lawyer'],
      traits: ['fundraisers_touch', 'telegenic', 'stubborn'], baggage: ['expense_padding'], skills: [{ id: 'file', file: 'energy' }, { id: 'negotiation' }], ambitions: ['finance_external'],
      gmNote: 'Oil-and-gas lawyer; Petro-Canada sceptic; believes in the world price; a little too fond of the firm\'s expense account once.', bio: '', look: null, lookPreset: 'oilpatch' } },
  { id: 'pc_south_shore_fisheries', party: 'PC', enabled: true, title: 'Nova Scotia fisheries Tory', pitch: 'A fish-plant foreman turned MP for the South Shore, at home on any wharf from Lunenburg to Liverpool.', lookPreset: 'prairie_populist',
    choices: { startMode: 'backbench', party: 'PC', ridingId: 'NS-010', name: 'Angus Rafuse', gender: 'm', age: 52, family: 'married_children', priorService: 'first', hometown: 'Lunenburg',
      attrs: { oratory: 4, media: 3, retail: 6, organization: 5, policy: 4, backroom: 4, stamina: 6 }, lang: { en: 3, fr: 0 }, native: 'en', background: ['fisher'],
      traits: ['workhorse', 'humble_origins'], baggage: ['impaired_driving'], skills: [{ id: 'file', file: 'fisheries' }], ambitions: ['bring_home', 'serve_25'],
      gmNote: 'Fish-plant foreman, Legion member, plain speaker; a 1966 impaired-driving conviction the riding mostly forgot.', bio: '', look: null, lookPreset: 'union_hall' } },
]);

// ---------------------------------------------------------------- anchors, June 1979 to Feb 1980 (DESIGN §12.2; research-events §1.1)
const A = (id, date, week, kind, title, extra = {}) => ({ id, date, week, kind, title, preconditions: [], p_hist: 1, domain: 'govt', weight: 0.3, realOutcome: '', levers: [], effects: { gallup: [], meters: [], flags: [] }, fastForwardStop: false, factIds: [], conf: 'firm', ...extra });
write('anchors-1979.json', [
  A('H-1979-06-04-swearing-in', '1979-06-04', 1, 'setpiece', 'The Clark ministry is sworn in at Rideau Hall', { realOutcome: 'Joe Clark, 39, becomes the youngest Prime Minister.', effects: { gallup: [{ party: 'PC', amount: 1.0, decayWeeks: 8, label: 'new-government honeymoon' }], meters: [], flags: [] } }),
  A('S-1979-06-embassy-backlash', '1979-06-06', 1, 'soft', 'The Jerusalem embassy promise draws Arab-world protests and business alarm', { p_hist: 0.95, domain: 'govt', conf: 'fairly_sure', effects: { gallup: [{ party: 'PC', amount: -1.5, decayWeeks: 30, label: 'Jerusalem embassy row' }], meters: [], flags: [] } }),
  A('P-1979-06-18-nl', '1979-06-18', 3, 'provincial', "Newfoundland election: Peckford's PCs win 33 of 52 seats", { realOutcome: 'PC 33, LIB 19', domain: 'provinces', effects: { gallup: [{ party: 'PC', amount: 0.3, decayWeeks: 4, label: 'Peckford win in Newfoundland' }], meters: [], flags: ['provincial_election:NL'] } }),
  A('H-1979-07-01-dominion-day', '1979-07-01', 4, 'hard', 'Dominion Day', { effects: { gallup: [], meters: [], flags: ['holiday'] } }),
  A('H-1979-07-11-wagner', '1979-07-11', 6, 'hard', 'Senator Claude Wagner dies', { realOutcome: 'A Quebec Tory voice lost.', fastForwardStop: true, preconditions: ['setting:historicalDeaths'], effects: { gallup: [], meters: [], flags: ['death_toggle'] } }),
  A('H-1979-08-16-dief', '1979-08-16', 11, 'hard', 'John Diefenbaker dies; Prince Albert is vacant', { realOutcome: 'State funeral; burial in Saskatoon.', fastForwardStop: true, preconditions: ['setting:historicalDeaths'], effects: { gallup: [{ party: 'PC', amount: 0.4, decayWeeks: 4, label: 'mourning the Chief' }], meters: [], flags: ['death_toggle'] } }),
  A('S-1979-petrocan', '1979-09-04', 14, 'soft', 'The Petro-Canada privatization plan draws fire', { p_hist: 0.9, domain: 'energy', conf: 'fairly_sure', effects: { gallup: [{ party: 'PC', amount: -1.5, decayWeeks: 40, label: 'Petro-Canada sell-off' }, { party: 'LIB', amount: 0.8, decayWeeks: 30, label: 'Petro-Canada sell-off' }], meters: [], flags: [] } }),
  A('H-1979-09-19-burin', '1979-09-19', 16, 'setpiece', "By-election in Burin—St. George's", { realOutcome: 'Roger Simmons (LIB) holds the seat vacated by Don Jamieson.', effects: { gallup: [], meters: [], flags: ['byelection_poll:NL-002'] } }),
  A('H-1979-10-06-rates', '1979-10-06', 18, 'hard', 'The US Federal Reserve tightens; Canadian rates follow', { domain: 'economy', conf: 'fairly_sure', effects: { gallup: [{ party: 'PC', amount: -1.2, decayWeeks: 26, label: 'interest rates climbing' }], meters: [], flags: [] } }),
  A('H-1979-10-09-throne', '1979-10-09', 19, 'hard', 'The Speech from the Throne opens the 31st Parliament', { fastForwardStop: true, effects: { gallup: [], meters: [], flags: ['sitting_start'] } }),
  A('S-1979-10-29-embassy', '1979-10-29', 22, 'soft', 'The government drops the Jerusalem embassy move', { p_hist: 0.9, realOutcome: 'Stanfield report; promise abandoned.', effects: { gallup: [{ party: 'PC', amount: 0.3, decayWeeks: 6, label: 'embassy dropped' }], meters: [], flags: [] } }),
  A('H-1979-11-10-mississauga', '1979-11-10', 23, 'hard', 'Mississauga train derailment forces a mass evacuation', { realOutcome: 'About 220,000 evacuated; no deaths.', domain: 'regional', conf: 'firm', effects: { gallup: [], meters: [], flags: ['region:ON'] } }),
  A('S-1979-11-19-prince-albert', '1979-11-19', 25, 'setpiece', 'Prince Albert by-election', { realOutcome: 'Stan Hovdebo (NDP) gains the seat.', preconditions: ['setting:historicalDeaths'], effects: { gallup: [], meters: [], flags: ['byelection_poll:SK-006'] } }),
  A('S-1979-11-21-trudeau', '1979-11-21', 25, 'soft', 'Pierre Trudeau announces he will resign as Liberal leader', { p_hist: 0.85, domain: 'leaders.LIB', weight: 0.5, branchCard: 'B2-trudeau-stays', effects: { gallup: [{ party: 'LIB', amount: -0.8, decayWeeks: 6, label: 'Liberals leaderless' }], meters: [], flags: ['trudeau_resigns'] } }),
  A('S-1979-12-11-budget', '1979-12-11', 28, 'soft', 'Crosbie budget: 18 cents a gallon on transportation fuel', { p_hist: 0.95, domain: 'economy', effects: { gallup: [{ party: 'PC', amount: -2.0, decayWeeks: 20, label: 'the 18-cent excise' }], meters: [], flags: ['budget'] }, fastForwardStop: true }),
  A('S-1979-12-13-vote', '1979-12-13', 28, 'setpiece', 'The budget subamendment vote', { realOutcome: 'Defeated 139–133; the government falls.', domain: 'govt', weight: 0.6, branchCard: 'B1-clark-survives', effects: { gallup: [], meters: [], flags: ['confidence_vote:V-1979-12-13'] } }),
  A('S-1979-12-14-dissolution', '1979-12-14', 28, 'setpiece', 'Parliament dissolved; election called for 18 February 1980', { preconditions: ['govt_fell'], effects: { gallup: [], meters: [], flags: ['dissolution'] } }),
  A('S-1979-12-18-trudeau-returns', '1979-12-18', 29, 'soft', 'Trudeau withdraws his resignation and leads the Liberals into the election', { p_hist: 0.9, preconditions: ['govt_fell', 'trudeau_resigns'], domain: 'leaders.LIB', effects: { gallup: [{ party: 'LIB', amount: 1.0, decayWeeks: 10, label: 'Trudeau is back' }], meters: [], flags: [] } }),
  A('H-1979-12-27-afghanistan', '1979-12-27', 30, 'hard', 'Soviet forces enter Afghanistan', { domain: 'world', effects: { gallup: [], meters: [], flags: [] } }),
  A('H-1980-01-28-caper', '1980-01-28', 35, 'hard', 'Six Americans smuggled out of Tehran with Canadian help', { domain: 'world', effects: { gallup: [{ party: 'PC', amount: 1.0, decayWeeks: 6, label: 'the Canadian Caper' }], meters: [], flags: [] } }),
  A('S-1980-02-18-election', '1980-02-18', 38, 'setpiece', 'General election', { realOutcome: 'LIB 147, PC 103, NDP 32, SC 0 (computed by the seat model in play).', preconditions: ['govt_fell'], effects: { gallup: [], meters: [], flags: ['general_election'] } }),
]);
write('branch-cards.json', [
  { id: 'B1-clark-survives', trigger: 'S-1979-12-13-vote not defeated', options: [
    { id: 'amended_budget', weightBy: 'deal.score', summary: 'Crosbie amends the excise; the budget passes with Créditiste votes.', effects: { gallup: [{ party: 'PC', amount: 1.5, decayWeeks: 10, label: 'survived the budget' }] } },
    { id: 'socred_deal', weightBy: 'deal.terms', summary: 'A formal understanding with Fabien Roy keeps the government alive into 1980.', effects: { gallup: [{ party: 'PC', amount: 1.0, decayWeeks: 10, label: 'Roy deal' }] } },
    { id: 'liberal_convention', weightBy: 'trudeau_resigns', summary: 'The Liberals call a leadership convention for March 1980.', effects: { gallup: [{ party: 'LIB', amount: -1.0, decayWeeks: 12, label: 'Liberal race' }] } } ],
    gmNotes: 'The government survives December 1979. Divergence govt = 1, leaders.LIB +0.5.' },
  { id: 'B2-trudeau-stays', trigger: 'S-1979-11-21-trudeau not fired', options: [{ id: 'stays', summary: 'Trudeau stays on as Liberal leader.', effects: {} }], gmNotes: '' },
]);

// ---------------------------------------------------------------- pool events (research-events Part 2; M1a backbench subset)
const T = (id, family, title, extra) => ({ id, family, title, weight: 1, eligibility: {}, params: [], effects: {}, text: '', conf: 'template', ...extra });
write('event-templates.json', [
  T('B14', 'B', 'Plant layoffs in the region', { eligibility: { settings: ['urban', 'suburban'] }, params: [{ key: 'severity', allowed: ['minor', 'major'] }], effects: { local: [-2, -1], caseQueue: [2, 5], gallupGov: [-0.2, 0] }, text: 'A branch plant announces layoffs; the union local calls the MP.' }),
  T('B15', 'B', 'Resource-industry layoffs', { eligibility: { settings: ['rural'] }, params: [{ key: 'industry', allowed: ['mining', 'forestry', 'fishery'] }], effects: { local: [-2, 0], caseQueue: [1, 4] }, text: 'A mill or mine cuts a shift.' }),
  T('B20', 'B', 'Fishery quota cut', { eligibility: { regions: ['Atlantic', 'BC'] }, params: [{ key: 'species', allowed: ['cod', 'herring', 'lobster', 'salmon'] }], effects: { local: [-3, -1], caseQueue: [2, 4] }, text: 'Fisheries and Oceans trims a quota; the wharf is angry.' }),
  T('C24', 'C', 'Spring flood or high water', { eligibility: { months: ['04', '05', '06'] }, params: [{ key: 'river', allowed: ['the river', 'the creek'] }], effects: { caseQueue: [2, 6], local: [-1, 1] }, text: 'High water threatens homes.' }),
  T('C25', 'C', 'Forest fire forces an evacuation', { eligibility: { months: ['06', '07', '08'], settings: ['rural'] }, effects: { caseQueue: [1, 3] }, text: 'A northern fire jumps a firebreak.' }),
  T('C26', 'C', 'Early-winter storm', { eligibility: { months: ['11', '12', '01', '02'] }, effects: { caseQueue: [1, 3] }, text: 'A storm closes the highway for two days.' }),
  T('D33', 'D', 'Patronage story in the party', { effects: { gallupGov: [-0.4, -0.1] }, text: 'A Tory organizer lands a board appointment; the Grits cry patronage.' }),
  T('D36', 'D', 'Junket controversy', { effects: { gallupGov: [-0.3, 0] }, text: 'An MP\'s trip to a sunny conference draws a tabloid headline.' }),
  T('D37', 'D', 'A gaffe in the media', { effects: { gallupGov: [-0.3, 0] }, text: 'A minister\'s hot-mic remark runs on the evening news.' }),
  T('E39', 'E', 'Capital punishment motion stirs the backbench', { effects: {}, text: 'A Tory backbencher gives notice of a motion to restore the death penalty; the whip calls it a free vote.' }),
  T('E46', 'E', 'Shuffle rumours', { effects: {}, text: 'Gallery talk of a spring shuffle sends backbenchers to the phones.' }),
  T('E55', 'E', 'Tributes in the House', { eligibility: { sitting: true }, effects: {}, text: 'The House pauses for tributes to a former member.' }),
]);

// ---------------------------------------------------------------- arcs (§10.1)
const phase = (key, hoursNeeded, writing, success, weeks) => ({ key, hoursNeeded, writing, success, weeks });
write('arcs.json', [
  { id: 'P-boat-people', title: 'Sponsor a boat-people family', kind: 'prologue', weeks: [2, 2], gatekeepers: ['role:notable_clergy'], phases: [phase('drive', 6, 'press_release', 'church group regard ≥ 20 and hours', [1, 1])], reward: { local: 3, groups: { churches: 1 }, accomplishment: null }, conf: 'firm (the 1979 sponsorship drive)', eligibility: { weeks: [2, 3] } },
  { id: 'S-prince-albert', title: 'Help in the Prince Albert by-election', kind: 'setpiece', weeks: [22, 25], gatekeepers: [], phases: [phase('campaign', 12, null, 'by-election result', [1, 4])], reward: { partyBase: 3 }, eligibility: { anchor: 'S-1979-11-19-prince-albert' } },
  { id: 'A7', title: 'A small-craft harbour, post office or airport terminal', kind: 'pitch', template: 'A7', competitors: [{ name: 'a neighbouring riding', strength: 45 }], gatekeepers: ['role:regional_minister'], eligibility: { settings: ['rural', 'urban', 'suburban'] },
    phases: [phase('local_case', 10, 'pitch_letter', 'regional minister regard ≥ 20', [1, 8]), phase('department', 14, 'caucus_submission', 'department decision', [6, 20])], reward: { accomplishment: { type: 'constituency', weight: 1 }, local: 6, project: true }, deadlineWeeks: 30 },
  { id: 'A12', title: 'A highway, bridge or ferry project', kind: 'pitch', template: 'A12', competitors: [{ name: 'the province\'s own list', strength: 55 }], gatekeepers: ['role:regional_minister'], eligibility: { settings: ['rural', 'suburban'] },
    phases: [phase('coalition', 12, 'pitch_letter', 'mayors on side', [1, 10]), phase('cost_share', 20, 'caucus_submission', 'federal-provincial share', [8, 30])], reward: { accomplishment: { type: 'constituency', weight: 2 }, local: 8, project: true }, deadlineWeeks: 40 },
  { id: 'A5', title: 'A federal agency office for the riding', kind: 'pitch', template: 'A5', competitors: [{ name: 'two other ridings', strength: 55 }], gatekeepers: ['role:regional_minister'], eligibility: { settings: ['urban', 'suburban', 'rural'] },
    phases: [phase('dossier', 12, 'pitch_letter', 'a credible dossier', [1, 10]), phase('cabinet_case', 18, 'caucus_submission', 'Treasury Board approval', [8, 26])], reward: { accomplishment: { type: 'constituency', weight: 2 }, local: 8, project: true }, deadlineWeeks: 36 },
  { id: 'A2', title: 'Bring the Canada Games to town', kind: 'pitch', template: 'A2', competitors: [{ name: 'a rival city', strength: 60 }], gatekeepers: ['role:notable_mayor', 'role:regional_minister'], eligibility: { settings: ['urban', 'suburban'] },
    phases: [phase('committee', 10, 'pitch_letter', 'local committee formed', [1, 8]), phase('sport_canada', 16, 'caucus_submission', 'Sport Canada share', [6, 24]), phase('bid', 10, 'press_release', 'score vs competitor', [20, 34])], reward: { accomplishment: { type: 'constituency', weight: 3 }, local: 10, profile: 4, project: true }, deadlineWeeks: 40 },
]);

// ---------------------------------------------------------------- cards (§2.5; no temptations in M1a)
const C = (id, kind, text, choices, extra = {}) => ({ id, kind, weight: 1, eligibility: {}, urgent: false, expiresAfter: 4, text, choices, ...extra });
write('cards.json', [
  C('card_immigration_case', 'constituency', 'A family facing deportation asks for a ministerial permit.', [{ id: 'take', label: 'Take it on (2 h)', hours: 2, effects: { local: 2, caseQueue: -1 } }, { id: 'pass', label: 'Pass it to the office', hours: 0, effects: { caseQueue: 1 } }]),
  C('card_pension_cheque', 'constituency', 'A widow\'s pension cheque has not come for three months.', [{ id: 'call', label: 'Call the department (1 h)', hours: 1, effects: { local: 1, caseQueue: -1 } }]),
  C('card_committee_opening', 'committee', 'A seat opens on a special committee; the whip is taking names.', [{ id: 'ask', label: 'Ask the whip (1 h)', hours: 1, effects: { whip: 1 }, opens: { thread: 'whip' } }, { id: 'skip', label: 'Not now', hours: 0, effects: {} }], { eligibility: { sitting: true } }),
  C('card_reporter_tip', 'tip', 'A Gallery reporter says a story about your region is coming and wants a comment.', [{ id: 'comment', label: 'Give a comment (1 h)', hours: 1, effects: { press: 1 }, opens: { thread: 'reporter' } }, { id: 'decline', label: 'No comment', hours: 0, effects: { press: -1 } }]),
  C('card_legion_dinner', 'invitation', 'The Legion branch invites you to speak at its Remembrance dinner.', [{ id: 'go', label: 'Go and speak (3 h)', hours: 3, effects: { local: 2, groups: { veterans: 1 } } }, { id: 'regret', label: 'Send regrets', hours: 0, effects: { local: -1 } }], { eligibility: { months: ['10', '11'] } }),
  C('card_fall_fair', 'invitation', 'The fall fair board wants you to judge the pie contest.', [{ id: 'judge', label: 'Judge the pies (3 h)', hours: 3, effects: { local: 2 } }, { id: 'regret', label: 'Send regrets', hours: 0, effects: {} }], { eligibility: { months: ['08', '09', '10'] } }),
  C('card_colleague_shift', 'npc_ask', 'A caucus colleague asks you to cover his House duty Thursday night.', [{ id: 'cover', label: 'Cover it (3 h)', hours: 3, effects: { whip: 1, caucus: 1, favourOwedToPlayer: 1 } }, { id: 'refuse', label: 'Can\'t do it', hours: 0, effects: { caucus: -1 } }], { eligibility: { sitting: true } }),
  C('card_project_idea', 'project', 'The town council wants federal money for its harbour. Pitch a project?', [{ id: 'pitch', label: 'Start the bid', hours: 1, effects: {}, opens: { arc: 'A7' } }, { id: 'later', label: 'Later', hours: 0, effects: {} }]),
  C('card_school_visit', 'invitation', 'A grade-eight civics class wants the MP to visit.', [{ id: 'visit', label: 'Visit (2 h)', hours: 2, effects: { local: 1 } }]),
  C('card_union_meeting', 'invitation', 'The union local asks you to hear its members on plant safety.', [{ id: 'attend', label: 'Attend (2 h)', hours: 2, effects: { local: 1, groups: { labour: 1 } } }, { id: 'decline', label: 'Decline', hours: 0, effects: { groups: { labour: -1 } } }]),
  C('card_trip_abroad', 'invitation', 'A parliamentary association trip to Europe has a spare seat.', [{ id: 'go', label: 'Take the trip (the whole week)', hours: 20, effects: { stress: -15, profile: 1, local: -2 } }, { id: 'no', label: 'Stay home', hours: 0, effects: {} }], { eligibility: { recess: true } }),
  C('card_donor_lunch', 'npc_ask', 'A local developer offers lunch and a cheque for the association.', [{ id: 'lunch', label: 'Have lunch (2 h)', hours: 2, effects: { money: { riding: 1000 }, donors: 3 } }, { id: 'no', label: 'Decline politely', hours: 0, effects: {} }]),
]);

// ---------------------------------------------------------------- storylets for the 8 baggage items (§3.8)
const S = (baggageId, text, choices) => ({ id: `st_${baggageId}_1`, baggageId, trigger: 'exposure', text, choices });
write('storylets.json', [
  S('impaired_driving', 'A Legion regular mentions he remembers "that business in \'66" over a beer.', [{ id: 'own', label: 'Laugh and own it', exposure: -5 }, { id: 'change', label: 'Change the subject', exposure: 4 }]),
  S('bankruptcy', 'A trustee\'s letter about the old bankruptcy arrives at the riding office.', [{ id: 'file', label: 'File it quietly', exposure: 3 }, { id: 'disclose', label: 'Tell your president', exposure: -8, regard: { role: 'association_president', amount: 2 } }]),
  S('padded_cv', 'A university registrar\'s office calls to "confirm a degree".', [{ id: 'correct', label: 'Correct the record', exposure: -10, press: -2 }, { id: 'stall', label: 'Stall', exposure: 6 }]),
  S('radical_record', 'An old classmate turns up at the fall fair with a 1969 leaflet.', [{ id: 'joke', label: 'Joke about it', exposure: -3 }, { id: 'buy', label: 'Buy him a drink and ask for the leaflet', exposure: 2, money: -50 }]),
  S('nepotism', 'Your nephew on the riding staff is late again; the secretary notices.', [{ id: 'move', label: 'Move him off staff', exposure: -12, regard: { role: 'secretary', amount: 2 } }, { id: 'keep', label: 'Keep him on', exposure: 5 }]),
  S('failed_business', 'A creditor from the old store calls the riding office about the unpaid account.', [{ id: 'pay', label: 'Pay something on it', exposure: -10, money: -1500 }, { id: 'ignore', label: 'Ignore him', exposure: 8 }, { id: 'lie', label: 'Say it was settled', exposure: 4, nerve: 1 }]),
  S('expense_padding', 'Your old firm\'s accountant asks a pointed question at a reception.', [{ id: 'repay', label: 'Offer to repay quietly', exposure: -10, money: -2000 }, { id: 'deny', label: 'Deny everything', exposure: 6 }]),
  S('lightweight', 'A columnist calls you "a nice person with nothing to say".', [{ id: 'study', label: 'Hit the books', exposure: 0 }, { id: 'shrug', label: 'Shrug', exposure: 0 }]),
]);

// ---------------------------------------------------------------- outlets (fictional; DESIGN §11.2, §12.7)
write('outlets.json', {
  conf: 'fictional',
  outlets: [
    { id: 'O-ledger', name: 'The National Ledger', kind: 'broadsheet', lang: 'en', city: 'Toronto', stance: 'Bay Street establishment', mastheadStyle: 'broadsheet_classic', motto: 'Canada\'s paper of record since 1871', reporterId: 'fic_mack_fennimore' },
    { id: 'O-reveil', name: 'Le Réveil', kind: 'french_daily', lang: 'fr', city: 'Montréal', stance: 'nationalist-curious elite daily', mastheadStyle: 'french_daily', motto: 'Fais ce que dois', reporterId: 'fic_claudette_vachon' },
    { id: 'O-courier', name: 'The Courier', kind: 'tabloid', lang: 'en', city: 'Toronto', stance: 'populist, Liberal-leaning', mastheadStyle: 'tabloid', motto: 'The people\'s paper', reporterId: 'fic_anne_marie_kostash' },
    { id: 'O-tapageur', name: "La Voix de l'Est", kind: 'french_daily', lang: 'fr', city: 'Sherbrooke', stance: 'popular French chain', mastheadStyle: 'french_daily', motto: 'Le monde chez vous', reporterId: 'fic_gilles_thibodeau' },
    { id: 'O-capjournal', name: 'The Capital Journal', kind: 'broadsheet', lang: 'en', city: 'Ottawa', stance: 'Hill insiders\' paper', mastheadStyle: 'broadsheet_modern', motto: 'Ottawa\'s own', reporterId: 'fic_phil_garneau' },
    { id: 'O-northam', name: 'Northam News Service', kind: 'wire', lang: 'en', city: 'Winnipeg', stance: 'Western chain', mastheadStyle: 'wire_telex', motto: 'From the West, for the West', reporterId: 'fic_ray_dubchak' },
    { id: 'O-cws', name: 'Canadian Wire Service', kind: 'wire', lang: 'en', city: 'Ottawa', stance: 'neutral wire', mastheadStyle: 'wire_telex', motto: 'First, fast, fair', reporterId: 'fic_doug_inkster' },
    { id: 'O-atlanticwire', name: 'Atlantic Wire', kind: 'wire', lang: 'en', city: 'Halifax', stance: 'Atlantic slights', mastheadStyle: 'wire_telex', motto: 'Down home, up to date', reporterId: 'fic_sandy_macrury' },
    { id: 'O-labourvoice', name: 'The Union Weekly', kind: 'union_weekly', lang: 'en', city: 'Hamilton', stance: 'labour', mastheadStyle: 'union_weekly', motto: 'An injury to one is an injury to all', reporterId: 'fic_ted_wozniak' },
    { id: 'O-monthly', name: 'The Dominion Monthly', kind: 'monthly', lang: 'en', city: 'Toronto', stance: 'long profiles', mastheadStyle: 'monthly_magazine', motto: 'Long reads for long winters', reporterId: 'fic_dorothy_ames' },
    { id: 'O-nightly', name: 'DBC Television', kind: 'tv', lang: 'en', city: 'Ottawa', stance: 'public broadcaster', mastheadStyle: 'tv_bulletin', motto: 'The Nightly', show: 'The Nightly', network: 'DBC', anchorNpcId: 'fic_bev_tolliver' },
    { id: 'O-tctv', name: 'TransCanada Television', kind: 'tv', lang: 'en', city: 'Toronto', stance: 'private network', mastheadStyle: 'tv_bulletin', motto: 'Panorama', show: 'Panorama', network: 'TCTV', anchorNpcId: 'fic_hal_pruett' },
  ],
  localPatterns: { weekly: 'The {town} Lantern', hebdo: 'Le Fanal de {town}', mastheadStyle: 'weekly_local', hebdoStyle: 'hebdo_local', motto: 'Your town, your news' },
  radioPattern: { name: 'Radio {town} 1340', show: 'Open Line', mastheadStyle: 'radio_open_line', conf: 'fictional (no call letters, to avoid real 1979 call signs)' },
  pollster: { name: 'The Northcote Poll', conf: 'fictional' },
  voices: [
    { voice_id: 'V-ledger-ed', outlet: 'O-ledger', stance: 'Bay Street broadsheet', kind: 'column', register: 'dry, establishment', bylineNpcId: 'fic_mack_fennimore' },
    { voice_id: 'V-courier-col', outlet: 'O-courier', stance: 'populist tabloid', kind: 'column', register: 'punchy', bylineNpcId: 'fic_anne_marie_kostash' },
    { voice_id: 'V-reveil-ed', outlet: 'O-reveil', stance: 'Quebec nationalist-curious', kind: 'column', register: 'elegant, sceptical', bylineNpcId: 'fic_claudette_vachon' },
    { voice_id: 'V-letter-riding', outlet: 'local', stance: 'a reader in the riding', kind: 'letter', register: 'plain' },
    { voice_id: 'V-openline', outlet: 'radio', stance: 'riding callers', kind: 'callin', register: 'plain, local' },
    { voice_id: 'V-cartoon', outlet: 'O-ledger', stance: 'editorial cartoon', kind: 'cartoon', register: 'satire dial' },
    { voice_id: 'V-rival-mp', outlet: 'Hansard', stance: 'an opposition MP', kind: 'mp_statement', register: 'partisan' },
  ],
});

// ---------------------------------------------------------------- text templates (desk mode and fallbacks)
write('templates-text.json', {
  conf: 'fictional',
  tvLeadIns: ['Good evening. Tonight on The Nightly:', 'Good evening. Our top story:', 'From Parliament Hill tonight:'],
  tvSignOffs: ['That is The Nightly. Good night.', 'And that is the way it is on the Hill tonight.'],
  radioPatter: ['You\'re on Open Line. Go ahead, caller.', 'Lines are full tonight, folks. Next caller.', 'We\'ll take one more before the farm report.'],
  callers: ['Caller from {town}: I don\'t care who\'s in Ottawa, my gas bill is too high.', 'Caller from {town}: Our MP was at the Legion Saturday. That\'s more than the last fella did.', 'Caller from {town}: Interest rates are killing the young families on my street.', 'Caller from {town}: Somebody tell Ottawa the wharf is falling into the harbour.'],
  tickerFillers: ['DOLLAR CLOSES AT {cad} U.S. CENTS', 'PRIME RATE {prime} PER CENT', 'GALLERY: CAUCUS MEETS WEDNESDAY', 'WEATHER: COOLER WITH FLURRIES IN THE NORTH'],
  kickers: ['LATE CITY', 'FINAL', 'EXTRA', 'HOME EDITION'],
  doorstep: ['At the Legion they say you\'re working.', 'The coffee shop crowd didn\'t mention you this week.', 'Your name came up at the hockey rink. Mostly kindly.', 'The fall fair crowd thinks you\'re working.', 'A lady at the post office says she wrote you twice.'],
  slips: {
    whip_warning: 'The whip wants a word. Your numbers are slipping.',
    association_cool: 'Your riding president called. Cooler than usual.',
    donors_quiet: 'Two regular donors have stopped returning calls.',
    promise_due: 'Reminder: you promised {npc} — due this week.',
    favour_due: '{npc} is calling in the favour you owe.',
    objectives: 'New quarter: {patron} has set objectives.',
    caucus_revolt: 'Murmurs in caucus about you. Watch your back Wednesday.',
  },
  hansard: { interjection: 'Some hon. Members: Oh, oh!', hear: 'Some hon. Members: Hear, hear!', order: 'Mr. Speaker: Order, please.', translation: '[Translation]', so43Refused: 'Mr. Speaker: Is there unanimous consent? Some hon. Members: No.' },
  frontPageFallbacks: ['House returns to a minority knife edge', 'Tories count heads as budget nears', 'Interest rates climb again', 'Ottawa waits on the Créditistes'],
  gossipFallbacks: ['Which Tory backbencher was seen leaving the Château bar at two in the morning, humming the Maple Leaf Forever?', 'A Grit front-bencher is telling friends the party will be back "by spring".', 'Créditiste whispers: Roy wants something in writing.'],
  worldDesk: ['Elsewhere this week: the dollar wobbled, the price of oil went up again, and Ottawa argued about both.'],
  threadSummary: '{channel} with {npc} on {topic}: {n} exchanges. {outcome}',
  weeklySummary: 'Week {week}: {lead}',
  disclaimer: 'AllPol is alternate-history fiction. Real people appear as their 1979 public selves; every private life, secret and scandal in the game is invented and belongs to fictional characters or to you.',
  privacy: 'The game stores your saves on this device. When the game master is online, your documents are sent to the server to be judged and are not kept.',
});

// ---------------------------------------------------------------- canned NPC lines (desk mode; ≥150 by CONTENT, fixture covers every mood × intent)
const moods = ['friendly', 'neutral', 'guarded', 'hostile'];
const lines = [];
const add = (archetype, mood, intent, text, channel = 'any') => lines.push({ archetype, mood, intent, channel, lang: 'en', text });
for (const m of moods) {
  add('any', m, 'no_change', { friendly: 'Good to hear from you, {player}. Let me think on {topic}.', neutral: 'I hear you on {topic}. Leave it with me.', guarded: 'I\'m not sure where you\'re going with {topic}, {player}.', hostile: 'You\'ve got some nerve calling me about {topic}.' }[m]);
  add('any', m, 'warmer', { friendly: 'That\'s just what I needed to hear. Count me in on {topic}.', neutral: 'Fair enough. You make a decent case on {topic}.', guarded: 'All right. Maybe I had you wrong.', hostile: 'Well. That\'s more sense than I expected from you.' }[m]);
  add('any', m, 'cooler', { friendly: 'Hm. I thought you\'d be on side for this one.', neutral: 'That\'s not going to go over well, {player}.', guarded: 'I\'ll remember you said that.', hostile: 'Then we\'ve nothing more to say about {topic}.' }[m]);
  add('any', m, 'wants_something', { friendly: 'Tell you what, {player}: help me with something and I\'ll help you.', neutral: 'I might help on {topic}, but I\'d need something in return.', guarded: 'What\'s in it for me?', hostile: 'You want a favour? Earn it.' }[m]);
  add('any', m, 'offers_deal', { friendly: 'Here\'s what I can do for you, if you\'ll do one thing for me.', neutral: 'I could see a trade here.', guarded: 'Maybe there\'s a deal. Maybe.', hostile: 'Fine. One deal, and then we\'re square.' }[m]);
  add('any', m, 'refuses', { friendly: 'I\'d like to, {player}, but I can\'t this time.', neutral: 'No. Not on {topic}.', guarded: 'I don\'t think so.', hostile: 'Not a chance.' }[m]);
  add('any', m, 'ends_meeting', { friendly: 'I\'ve got to run. Let\'s talk again soon.', neutral: 'I have another meeting. We\'ll be in touch.', guarded: 'I think we\'re done here.', hostile: 'Get out of my office.' }[m]);
}
for (const m of moods) {
  add('whip', m, 'no_change', { friendly: 'Just be in your seat when the bells ring, {player}. That\'s all I ask.', neutral: 'Be there Thursday. No pairs. Don\'t book the 6:15.', guarded: 'I\'ve noticed some empty seats with your name on them.', hostile: 'One more missed vote and you can forget committees.' }[m]);
  add('whip', m, 'wants_something', { friendly: 'I need bodies for House duty Tuesday night. Can I count on you?', neutral: 'I could use you on duty this week.', guarded: 'Do me a favour and show up for the late sitting.', hostile: 'You owe the whip\'s office a few nights.' }[m]);
  add('reporter', m, 'no_change', { friendly: 'Off the record, {player}, what\'s really going on with {topic}?', neutral: 'Can I quote you on {topic}?', guarded: 'Your office isn\'t returning calls. Care to comment on {topic}?', hostile: 'Is it true you\'re ducking the question on {topic}?' }[m], 'scrum');
  add('reporter', m, 'cooler', { friendly: 'That\'s not much of a quote.', neutral: 'You\'re dodging.', guarded: 'Readers will notice that answer.', hostile: 'So that\'s a no comment, then.' }[m], 'scrum');
  add('reporter', m, 'warmer', { friendly: 'Now that\'s a line. Thanks, {player}.', neutral: 'Good. That\'ll run.', guarded: 'Fair answer.', hostile: 'Huh. All right, that\'s straight.' }[m], 'scrum');
  add('socred', m, 'no_change', { friendly: 'Écoutez, {player}, the Créditistes are listening. We want respect for rural Quebec.', neutral: 'We have not decided how we vote. Party status matters to us.', guarded: 'Your government taxes gasoline and calls it a plan.', hostile: 'Eighteen cents a gallon on our farmers? Non.' }[m]);
  add('socred', m, 'offers_deal', { friendly: 'Give us party status and we can talk about the budget.', neutral: 'Something for rural Quebec, and maybe we abstain differently.', guarded: 'Put it in writing.', hostile: 'Your minister must come himself.' }[m]);
  add('constituent', m, 'wants_something', { friendly: 'We\'d love you at the fall supper, {player}.', neutral: 'My cheque still hasn\'t come. Can your office help?', guarded: 'I wrote you twice about {topic}.', hostile: 'You people only come around at election time.' }[m]);
  add('minister', m, 'no_change', { friendly: 'My door\'s open, {player}. Send me something in writing on {topic}.', neutral: 'The department is looking at {topic}.', guarded: 'These things take time, {player}.', hostile: 'You\'ll hear from my office.' }[m]);
}
write('canned-lines.json', lines);

write('milestones.json', [
  { id: 'ms_first_doc', title: 'First Draft', text: 'Your first piece of writing was judged.', icon: 'typewriter', tier: 'bronze', test: { id: 'doc_judged' }, hidden: false },
  { id: 'ms_maiden_speech', title: 'Maiden Speech', text: 'You rose in the House for the first time.', icon: 'mace', tier: 'silver', test: { id: 'maiden_speech' }, hidden: false },
  { id: 'ms_maiden_question', title: 'First Question', text: 'Your first question in Question Period.', icon: 'microphone', tier: 'bronze', test: { id: 'maiden_question' }, hidden: false },
  { id: 'ms_first_ink', title: 'First Ink', text: 'A paper picked up your words.', icon: 'newspaper', tier: 'bronze', test: { id: 'pickup' }, hidden: false },
  { id: 'ms_front_page', title: 'Front Page', text: 'Your story led a front page.', icon: 'newspaper', tier: 'silver', test: { id: 'front_page' }, hidden: false },
  { id: 'ms_triumph', title: 'Triumph', text: 'A piece of writing rated a Triumph.', icon: 'quill', tier: 'gold', test: { id: 'band_at_least', band: 'triumph' }, hidden: false },
  { id: 'ms_success', title: 'Well Said', text: 'A piece of writing rated a Success.', icon: 'quill', tier: 'bronze', test: { id: 'band_at_least', band: 'success' }, hidden: false },
  { id: 'ms_clip', title: 'Clip-Worthy', text: 'Your exchange made the evening news.', icon: 'camera', tier: 'silver', test: { id: 'clip_worthy' }, hidden: false },
  { id: 'ms_casework', title: 'Casework Clear', text: 'Fifty cases closed for constituents.', icon: 'scroll', tier: 'bronze', test: { id: 'casework_cleared', n: 50 }, hidden: false },
  { id: 'ms_kept_word', title: 'Kept My Word', text: 'Three promises kept.', icon: 'handshake', tier: 'silver', test: { id: 'promises_kept', n: 3 }, hidden: false },
  { id: 'ms_whisperer', title: 'Back-Bench Whisperer', text: 'Someone in Ottawa counts you an ally.', icon: 'telephone', tier: 'silver', test: { id: 'regard_label', label: 'Ally' }, hidden: false },
  { id: 'ms_scrum', title: 'Survived the Scrum', text: 'You faced the Gallery and lived.', icon: 'microphone', tier: 'bronze', test: { id: 'scrum_survived' }, hidden: false },
  { id: 'ms_order', title: 'Order!', text: 'The Speaker had to call the House to order.', icon: 'gavel', tier: 'bronze', test: { id: 'speaker_intervention' }, hidden: true },
  { id: 'ms_iron_bottom', title: 'Iron Bottom', text: 'Present for every recorded division.', icon: 'ballot_box', tier: 'silver', test: { id: 'votes_attended_all', n: 1 }, hidden: false },
  { id: 'ms_bilingual', title: 'Bilingual Débutant', text: 'A judged document in French.', icon: 'maple_leaf', tier: 'silver', test: { id: 'french_doc' }, hidden: false },
  { id: 'ms_objectives', title: 'Report Card', text: 'A patron\'s objectives met in full.', icon: 'key', tier: 'silver', test: { id: 'objective_set_done' }, hidden: false },
  { id: 'ms_post', title: 'A Small Title', text: 'Your first party role.', icon: 'rosette', tier: 'gold', test: { id: 'post_won', tier: 0.5 }, hidden: false },
  { id: 'ms_throne', title: 'The House Sits', text: 'You were there for the Throne Speech.', icon: 'mace', tier: 'bronze', test: { id: 'week_reached', n: 19 }, hidden: false },
  { id: 'ms_arc_done', title: 'Delivered', text: 'A project finished.', icon: 'bridge', tier: 'gold', test: { id: 'arc_done' }, hidden: false },
  { id: 'ms_deal', title: 'Dealmaker', text: 'A deal struck across the table.', icon: 'handshake', tier: 'silver', test: { id: 'deal_struck' }, hidden: false },
  { id: 'ms_rolodex', title: 'Full Rolodex', text: 'Ten conversations opened.', icon: 'telephone', tier: 'bronze', test: { id: 'thread_count', n: 10 }, hidden: false },
]);

write('cartoon-scenes.json', [
  { id: 'tightrope', title: 'The tightrope', castSlots: 1, labelSlots: ['rope'], propSlots: ['pole'], topics: ['confidence', 'budget', 'minority'], satire: ['dry', 'sharp', 'savage'], realSafe: true },
  { id: 'seesaw', title: 'The seesaw', castSlots: 2, labelSlots: ['left', 'right'], propSlots: ['fulcrum'], topics: ['confidence', 'socred', 'balance'], satire: ['dry', 'sharp', 'savage'], realSafe: true },
  { id: 'budget_axe', title: 'The budget axe', castSlots: 1, labelSlots: ['axe'], propSlots: ['tree'], topics: ['budget', 'economy'], satire: ['sharp', 'savage'], realSafe: true },
  { id: 'the_long_wait', title: 'The long wait', castSlots: 1, labelSlots: ['door'], propSlots: ['bench'], topics: ['backbench', 'promotion', 'quiet'], satire: ['dry', 'sharp'], realSafe: true },
  { id: 'hot_potato', title: 'Hot potato', castSlots: 2, labelSlots: ['potato'], propSlots: [], topics: ['energy', 'embassy', 'scandal'], satire: ['dry', 'sharp', 'savage'], realSafe: true },
  { id: 'calendar_countdown', title: 'Calendar countdown', castSlots: 1, labelSlots: ['date'], propSlots: ['calendar'], topics: ['confidence', 'byelection', 'election'], satire: ['dry', 'sharp'], realSafe: true },
]);
write('cartoon-captions.json', {
  conf: 'fictional',
  tightrope: { dry: '"Steady as she goes," says {cast0}.', sharp: '{cast0} discovers the net was sold to pay for {label}.', savage: '{cast0}, halfway across {label}, asks who cut the rope.' },
  seesaw: { dry: '{cast0} and {cast1}: a delicate balance.', sharp: 'Six Créditistes, one plank.', savage: 'Whoever sits last wins.' },
  budget_axe: { dry: 'A trim, not a cut.', sharp: '"It\'s short-term pain," says {cast0}, holding {label}.', savage: '{cast0} sharpens {label} on the taxpayer.' },
  the_long_wait: { dry: 'The backbench, waiting.', sharp: '"He said he\'d see me after the shuffle."', savage: 'Still waiting.' },
  hot_potato: { dry: '{cast0} passes {label} to {cast1}.', sharp: 'Nobody wants {label}.', savage: '{label}: now with extra butter.' },
  calendar_countdown: { dry: 'Days to {label}.', sharp: '{cast0} counts the days to {label}.', savage: '{cast0} counts heads instead.' },
});

write('lexicon.json', {
  conf: 'design',
  anachronisms: [
    { term: 'email', suggest: 'telex or letter' }, { term: 'e-mail', suggest: 'telex or letter' }, { term: 'internet', suggest: 'the wire' },
    { term: 'cell phone', suggest: 'phone' }, { term: 'cellphone', suggest: 'phone' }, { term: 'website', suggest: 'pamphlet' },
    { term: 'the Charter', until: '1982-04-17', suggest: 'a charter of rights' }, { term: 'GST', until: '1991-01-01', suggest: 'the manufacturers\' sales tax' },
    { term: 'NAFTA', until: '1994-01-01', suggest: 'the Auto Pact' }, { term: 'Nunavut', until: '1999-04-01', suggest: 'the Northwest Territories' },
    { term: 'social media', suggest: 'the papers' }, { term: 'tweet', suggest: 'press release' }, { term: 'PMO staffer texted', suggest: 'PMO staffer phoned' },
    { term: 'Reform Party', until: '1987-11-01', suggest: 'Western Canada Concept' }, { term: 'Bloc Québécois', until: '1991-06-15', suggest: 'the Créditistes' },
  ],
  periodWords: ['telex', 'Gallup', 'pink slip', 'Dominion Day', 'gallon', 'Grits', 'Tories', 'Dippers', 'Créditistes'],
  misconductTerms: ['affair', 'bribe', 'kickback', 'drunk', 'arrested', 'fraud', 'embezzle', 'mistress', 'cocaine', 'charged', 'crooked', 'adultery', 'illness', 'cancer'],
  partyLines: {
    PC: { energy: 'A made-in-Canada price moving toward the world price; Petro-Canada to be returned to private hands.', budget: 'Short-term pain for long-term gain: the deficit must come down.', embassy: 'The government is reviewing the embassy question through Mr. Stanfield.', boat_people: 'Canada will welcome its share of the refugees from Indochina, with private sponsors leading the way.' },
  },
});

write('issues-1979.json', [
  { id: 'embassy', label: 'The Jerusalem embassy', conf: 'firm', weightByRegion: { Ontario: 1, Quebec: 0.6 } },
  { id: 'boat_people', label: 'Boat-people sponsorship', conf: 'firm', weightByRegion: {} },
  { id: 'petro_can', label: 'Petro-Canada privatization', conf: 'firm', weightByRegion: { Prairies: 1.2, Ontario: 1 } },
  { id: 'mortgage_deductibility', label: 'Mortgage-interest deductibility', conf: 'firm', weightByRegion: { Ontario: 1.2 } },
  { id: 'oil_pricing', label: 'Oil pricing with Alberta', conf: 'firm', weightByRegion: { Prairies: 1.5, Atlantic: 1, Quebec: 1 } },
  { id: 'interest_rates', label: 'Interest rates', conf: 'firm', weightByRegion: {} },
  { id: 'referendum', label: 'The Quebec referendum white paper', conf: 'firm', weightByRegion: { Quebec: 2 } },
  { id: 'budget', label: 'The budget', conf: 'firm', weightByRegion: {} },
]);
write('factpack-1979.json', [
  { id: 'F001', text: 'The 22 May 1979 election returned PC 136, Liberal 114, NDP 26, Social Credit 6.', conf: 'firm', src: 'ridings-1979.json', topics: ['election'] },
  { id: 'F002', text: 'Joe Clark was sworn in as Prime Minister on 4 June 1979, the day before he turned 40.', conf: 'firm', src: 'people-1979.json', topics: ['govt'] },
  { id: 'F003', text: 'The Throne Speech opening the 31st Parliament was read on 9 October 1979.', conf: 'firm', src: 'DESIGN §2.1', topics: ['house'] },
  { id: 'F004', text: 'The Crosbie budget of 11 December 1979 proposed an 18-cent-a-gallon excise on transportation fuel.', conf: 'firm', src: 'economy-1979.json', topics: ['budget', 'energy'] },
  { id: 'F005', text: 'Stan Hovdebo (NDP) won the Prince Albert by-election on 19 November 1979.', conf: 'firm', src: 'people-1979.json', topics: ['byelection'] },
]);
console.log('fixtures written to', out);
