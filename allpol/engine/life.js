// A life told in a few taps (owner, 7 Dec: "keep simplifying the biography process and make character creation
// and backstory fun"). The builder asks a short run of plain questions; each answer is a card. This module holds the
// cards and turns the answers (`choices.life`, with the offices in `choices.record`) into the sheet the game plays
// on: attributes, traits, skills, languages. Every path gives the same number of attribute steps by construction,
// so there is no arithmetic for the player and no path is simply better. Nothing is answered for the player: a
// question left open stays open (its steps are spread evenly) and can be answered later from the Career page.
import { ATTRS, AGE, AMBITIONS, FILES, NOMINATION_OPEN, PARTY_INFO } from './rules/creation.js';
import { PROV_REGION, PLACES, placeOf } from './rules/offices.js';
import { stature, BORN_DEFAULT } from './record.js';

const F = (o) => Object.freeze(o);
import { GAME_YEAR, START_YEAR } from './gameyear.js';
export { GAME_YEAR };

// ------------------------------------------------------------------------------------------------ the cards
export const STYLED = F({
  mr: { label: 'Mr.', gender: 'm', family: 'married' }, mrs: { label: 'Mrs.', gender: 'f', family: 'married' },
  miss: { label: 'Miss', gender: 'f', family: 'single' }, ms: { label: 'Ms.', gender: 'f', family: 'single' },
});

/** The eleven positions as cards: two to four words and one line. `party`: asks for a banner; `outlet`: asks for a paper. */
export const POSITION_CARDS = F({
  mp: { label: 'Member of Parliament', line: 'You sit in the Commons: votes, Question Period, the whip.', party: true },
  candidate: { label: 'Candidate', line: 'No seat yet. A nomination to win, then a riding.', party: true },
  senator: { label: 'Senator', line: 'The Red Chamber: committees, sober second thought, no voters.', party: true },
  staffer: { label: 'Party strategist', line: 'You work for the party in Ottawa: briefs, speeches, the back room.', party: true },
  organiser: { label: 'Party organiser', line: 'You build it on the ground: members, nominations, money.', party: true },
  media: { label: 'Press Gallery', line: 'Reporter, columnist or broadcaster. You cover them all.', outlet: true },
  mla: { label: 'Provincial member', line: 'A seat in the legislature back home, and an eye on Ottawa.', party: true },
  mayor: { label: 'Mayor or reeve', line: 'You run the town. Ottawa has the money.', party: true },
  lobbyist: { label: 'Lobbyist', line: 'Clients, briefs and lunches. You know who decides.', party: true },
  union: { label: 'Labour leader', line: 'Your members pay your salary and watch what you do with it.', party: true },
  business: { label: 'Business leader', line: 'A payroll to meet, and a party that likes your cheques.', party: true },
});

/**
 * What you did before politics (or before the Gallery). Each trade is two attribute steps, one skill or file and
 * one background of the engine. `as`: what the card is called in each part of the country.
 */
export const TRADES = F({
  farmer: { label: 'Farmer', line: 'Land, weather and the price of everything.', bg: 'farmer', attrs: { retail: 1, stamina: 1 }, file: 'agriculture', as: { Prairies: 'Grain farmer', Quebec: 'Dairy farmer', BC: 'Orchardist', AB: 'Rancher', PE: 'Potato farmer' } },
  fisher: { label: 'Fisherman', line: 'The boat, the plant and the season.', bg: 'fisher', attrs: { stamina: 1, retail: 1 }, file: 'fisheries', as: { BC: 'Troller or logger', Ontario: 'Miner or mill hand', Prairies: 'Miner or rig hand', Quebec: 'Woods or mill worker', North: 'Trapper or miner', NL: 'Inshore fisherman' }, female: 'Fish plant worker' },
  lawyer: { label: 'Lawyer', line: 'Wills, deeds and the occasional jury.', bg: 'lawyer', attrs: { policy: 1, backroom: 1 }, skill: 'negotiation' },
  notaire: { label: 'Notary or caisse manager', line: 'Every family\'s papers pass your desk.', bg: 'notaire', attrs: { organization: 1, policy: 1 }, file: 'finance', as: { Quebec: 'Notaire', Prairies: 'Credit union manager', Atlantic: 'Credit union manager', Ontario: 'Bank manager', BC: 'Credit union manager', North: 'Co-op manager' } },
  teacher: { label: 'Teacher', line: 'Thirty children and a chalkboard, or a lecture hall.', bg: 'teacher', attrs: { policy: 1, oratory: 1 }, skill: 'debating' },
  union: { label: 'Union organiser', line: 'The plant floor, the hall and the picket line.', bg: 'union', attrs: { organization: 1, oratory: 1 }, file: 'labour' },
  small_business: { label: 'Shopkeeper', line: 'Your name over the door and a line of credit.', bg: 'small_business', attrs: { organization: 1, retail: 1 }, skill: 'direct_mail', as: { Prairies: 'Implement dealer', Atlantic: 'Merchant', Quebec: 'Marchand général', North: 'Outfitter' } },
  executive: { label: 'Company executive', line: 'A corner office and a board to answer to.', bg: 'executive', attrs: { backroom: 1, organization: 1 }, skill: 'negotiation', file: 'finance' },
  journalist: { label: 'Reporter', line: 'Deadlines, bylines and other people\'s business.', bg: 'journalist', attrs: { media: 2 }, skill: 'tv_training' },
  physician: { label: 'Doctor or nurse', line: 'You have delivered half the town.', bg: 'physician', attrs: { policy: 1, retail: 1 }, file: 'health' },
  clergy: { label: 'Clergy', line: 'A pulpit, a parish and a great many funerals.', bg: 'clergy', attrs: { oratory: 2 }, skill: 'debating' },
  veteran: { label: 'Soldier', line: 'The service, then home again.', bg: 'veteran', attrs: { stamina: 1, organization: 1 }, file: 'defence' },
  staffer: { label: 'Party worker', line: 'You have never had a job that was not politics.', bg: 'staffer', attrs: { backroom: 2 }, skill: 'polling' },
  activist: { label: 'Community organiser', line: 'Tenants, co-ops and meetings in church basements.', bg: 'activist', attrs: { retail: 1, organization: 1 }, skill: 'campaign_mgmt' },
  oilpatch: { label: 'Oilman', line: 'Rigs, leases and Calgary lunches.', bg: 'oilpatch', attrs: { backroom: 1, organization: 1 }, file: 'energy', as: { BC: 'Forestry or mining man', Ontario: 'Mining man', Quebec: 'Hydro or mining engineer', Atlantic: 'Shipping or coal man', North: 'Mining man' }, female: 'Oil company landman' },
  indigenous_leader: { label: 'Band or community leader', line: 'You speak for people Ottawa hears last.', bg: 'indigenous_leader', attrs: { oratory: 1, retail: 1 }, file: 'indian_affairs' },
});
const TRADE_ORDER = F({
  Atlantic: ['fisher', 'small_business', 'lawyer', 'teacher', 'clergy', 'farmer'], Quebec: ['notaire', 'lawyer', 'farmer', 'teacher', 'union', 'journalist'],
  Ontario: ['lawyer', 'teacher', 'small_business', 'union', 'executive', 'farmer'], Prairies: ['farmer', 'small_business', 'teacher', 'oilpatch', 'lawyer', 'clergy'],
  BC: ['fisher', 'union', 'small_business', 'lawyer', 'oilpatch', 'teacher'], North: ['indigenous_leader', 'fisher', 'small_business', 'oilpatch', 'teacher', 'clergy'],
});
/** Trade cards in the order that fits the part of the country, each with the name it goes by there. */
export function tradeCards(prov = null, gender = null) {
  const region = PROV_REGION[prov] || 'Ontario';
  const first = TRADE_ORDER[region] || [];
  const ids = [...first, ...Object.keys(TRADES).filter((k) => !first.includes(k))];
  return ids.map((id) => ({ id, ...TRADES[id], label: tradeLabel(id, prov, gender), line: tradeLine(id, prov, gender) }));
}
// a card's line follows its label: a miner is not told about the boat
const AS_LINE = { 'Troller or logger': 'The boat or the woods, and the price of both.', 'Miner or mill hand': 'The shift, the shaft and the union hall.', 'Miner or rig hand': 'The shift, the rig and the price of oil.', 'Woods or mill worker': 'The camp, the mill and the cheque from the company.', 'Trapper or miner': 'The line, the shaft and the long winter.', 'Fish plant worker': 'The line at the plant, the season and the stamps.' };
export function tradeLine(id, prov = null, gender = null) {
  const t = TRADES[id];
  if (!t) return '';
  return AS_LINE[tradeLabel(id, prov, gender)] || t.line;
}
export function tradeLabel(id, prov = null, gender = null) {
  const t = TRADES[id];
  if (!t) return '';
  if (gender === 'f' && t.female) return t.female;
  return t.as?.[prov] || t.as?.[PROV_REGION[prov]] || t.label;
}

/** What you are like: two cards. Each is two attribute steps and one strength; `catch` is the price of it. */
export const TEMPERS = F({
  hall: { kit: 'a speaker who can hold a hall', label: 'Can hold a hall', says: 'They say you can hold a hall.', attr: 'oratory', trait: 'silver_tongue', catch: 'People expect a speech every time.' },
  camera: { kit: 'good on television', label: 'The camera likes you', says: 'They say the camera likes you.', attr: 'media', trait: 'telegenic', catch: 'So do the people who think you are all teeth.' },
  names: { kit: 'someone who never forgets a name', label: 'Never forgets a name', says: 'They say you never forget a name.', attr: 'retail', trait: 'networker', catch: 'Everyone you have met thinks you owe them a call.' },
  brief: { kit: 'a reader of the whole brief', label: 'Reads the whole brief', says: 'They say you read the whole brief.', attr: 'policy', trait: 'policy_wonk', catch: 'You will be asked to explain it. At length.' },
  counts: { kit: 'a careful counter of votes', label: 'Counts votes before breakfast', says: 'They say you know the count before the vote.', attr: 'backroom', trait: 'steady_hand', catch: 'Nobody thinks you do anything by accident.' },
  early: { kit: 'a worker of long hours', label: 'First in, last out', says: 'They say the light in your office is the last one off.', attr: 'stamina', trait: 'workhorse', catch: 'Home sees less of you than the office does.' },
  hide: { kit: 'thick-skinned', label: 'A thick hide', says: 'They say nothing gets under your skin.', attr: 'media', trait: 'thick_skin', catch: 'Some take it for not listening.' },
  doors: { kit: 'known on every doorstep at home', label: 'Knows every doorstep', says: 'They say you know every doorstep at home.', attr: 'retail', trait: 'local_legend', catch: 'Home notices the weeks you are away.' },
  room: { kit: 'a fundraiser', label: 'Fills a room and pays for it', says: 'They say you can fill a room and pay for it.', attr: 'organization', trait: 'fundraisers_touch', catch: 'Donors remember what they gave, and why.', not: ['media'] },
  own: { kit: 'independent-minded', label: 'Goes your own way', says: 'They say nobody tells you what to think.', attr: 'oratory', trait: 'maverick', catch: 'The whip has heard that too.' },
  loyal: { kit: 'loyal to the leader', label: 'Stands by the leader', says: 'They say you stand by your leader.', attr: 'organization', trait: 'party_loyalist', catch: 'When the leader falls, you are standing right there.', not: ['media', 'lobbyist'] },
  quick: { kit: 'a quick study', label: 'Picks things up fast', says: 'They say you pick things up fast.', attr: 'policy', trait: 'quick_study', catch: 'You are handed every file nobody else wants.' },
});
/** One optional catch of temperament. Each gives back one attribute step. Nothing here is a scandal or an illness. */
export const FLAWS = F({
  stubborn: { label: 'Digs in', says: 'and that you do not back down, even when you should', attr: 'stamina' },
  short_fuse: { label: 'A temper', says: 'and that you have a temper', attr: 'oratory' },
  aloof: { label: 'Keeps apart', says: 'and that you keep to yourself', attr: 'policy' },
  indecisive: { label: 'Takes a long time to decide', says: 'and that you take your time making up your mind', attr: 'policy' },
  vain: { label: 'Likes the mirror', says: 'and that you never pass a mirror', attr: 'media' },
  homebody: { label: 'Hates to leave home', says: 'and that you would rather be home', attr: 'retail' },
  loose_lips: { label: 'Talks too freely', says: 'and that you tell a good story to whoever is listening', attr: 'media' },
  gaffe_prone: { label: 'Speaks first, thinks second', says: 'and that you say it first and think about it after', attr: 'retail' },
  abrasive: { label: 'A sharp tongue', says: 'and that your tongue is sharper than it needs to be', attr: 'backroom' },
});
/** French (or, for a francophone, English): how much of the other language. */
export const SECOND_LANGUAGE = F([{ v: 0, label: 'None' }, { v: 1, label: 'Gets by' }, { v: 2, label: 'Works in it' }, { v: 3, label: 'At home in both' }]);
/** One more thing about you (optional): a line of colour, and a little standing where it counts. */
export const COLOURS = F({
  curling: { label: 'Skips a curling rink', fx: { local: 1 }, region: ['Prairies', 'Ontario', 'Atlantic'] },
  fiddle: { label: 'Plays the fiddle', fx: { local: 1 }, region: ['Atlantic', 'Quebec', 'Prairies'] },
  pilot: { label: 'Holds a bush pilot\'s licence', fx: { profile: 1 }, region: ['North', 'BC', 'Prairies', 'Ontario'] },
  choir: { label: 'Sings in the church choir', fx: { 'groups.churches': 1 } },
  hockey: { label: 'Coaches peewee hockey', fx: { local: 1 } },
  legion: { label: 'Never misses the Legion on Friday', fx: { 'groups.veterans': 1 } },
  crossword: { label: 'Does the crossword in ink', fx: { press: 1 } },
  bees: { label: 'Keeps bees', fx: { 'groups.farm': 1 } },
  boat: { label: 'Built a boat in the garage', fx: { local: 1 }, region: ['Atlantic', 'BC', 'Ontario'] },
  bridge: { label: 'Plays bridge for money', fx: { caucus: 1 } },
  snowshoes: { label: 'Runs the winter carnival', fx: { local: 1 }, region: ['Quebec', 'North', 'Prairies'] },
  horses: { label: 'Shows horses at the fall fair', fx: { 'groups.farm': 1 }, region: ['Prairies', 'Ontario', 'BC'] },
});
/** What you are after: one card (two more can be added later). `for`: the positions it fits; none = all in politics. */
export const WANTS = F({
  pm: { line: 'The top of the greasy pole.', not: ['media', 'lobbyist', 'union', 'business'] },
  leader: { line: 'Your party, with you at the front of it.', not: ['media', 'lobbyist', 'union', 'business'] },
  finance_external: { line: 'One of the two great ministries.', not: ['media', 'lobbyist', 'union', 'business', 'organiser', 'staffer'] },
  win_seat: { line: 'First the nomination, then the riding.', for: ['candidate', 'organiser', 'staffer', 'mayor', 'mla', 'union', 'business', 'lobbyist'] },
  bring_home: { line: 'A wharf, a plant, an agency: something they can see.', not: ['media'] },
  pass_bill: { line: 'One law with your name in the debates.', for: ['mp', 'senator', 'candidate', 'mla'] },
  constitution: { line: 'The country\'s rule book, rewritten at home.', not: [] },
  speaker: { line: 'The chair, the robes and the last word.', for: ['mp', 'candidate'] },
  premier: { line: 'Ottawa is a detour. The province is the prize.', for: ['mp', 'candidate', 'mla', 'mayor', 'organiser', 'staffer'] },
  mayor: { line: 'The chain of office, in your own city.', for: ['mp', 'candidate', 'organiser', 'mla', 'business', 'union'] },
  build_party: { line: 'Seats where the party has never had any.', not: ['media', 'lobbyist'] },
  socred_national: { line: 'Social Credit, from coast to coast.', party: 'SC' },
  kingmaker: { line: 'You would rather choose the leader than be one.', not: ['media'] },
  serve_25: { line: 'Outlast them all.', not: ['media', 'lobbyist'] },
  run_paper: { line: 'The paper everyone reads before breakfast.', for: ['media'] },
  scoop: { line: 'One story that is still quoted in twenty years.', for: ['media'] },
  first_call: { line: 'When it matters, they telephone you first.', for: ['media', 'lobbyist', 'staffer', 'organiser', 'business', 'union'] },
  better_deal: { line: 'A better deal for the people you speak for.', for: ['union', 'business', 'lobbyist', 'mayor', 'mla'] },
});
export function wantCards(position, party = null) {
  return Object.entries(WANTS).filter(([, w]) => (w.party ? w.party === party : w.for ? w.for.includes(position) : !(w.not || []).includes(position)))
    .map(([id, w]) => ({ id, label: AMBITIONS[id], line: w.line }));
}

// The question that fits the position (asked with "what have you held"). `fx`: quiet effects of the answer.
export const JOB = F({
  mp: { ask: 'When were you first elected to the House?', opts: { first: { label: 'This May, 1979', line: 'A rookie. The seating plan is still a mystery.' }, second: { label: '1974', line: 'One Parliament behind you; colleagues know your face.' }, veteran: { label: '1968 or earlier', line: 'Three Parliaments or more. You have been passed over before.' } } },
  candidate: { ask: 'Have you been on a ballot before?', opts: { never: { label: 'Never', line: 'A first run. Everything is still possible.' }, lost79: { label: 'Ran this May and lost', line: 'They know your name, and how close it was.', fx: { local: 3, association: 2 } }, lost_before: { label: 'Ran years ago and lost', line: 'An old campaign, a few old signs in a garage.', fx: { local: 1, partyBase: 2 } } } },
  senator: { ask: 'When were you summoned to the Senate?', opts: { new: { label: 'This year', line: 'The newest name on the roll.' }, seventies: { label: 'In the seventies', line: 'You know the committees and the dining room.', fx: { caucus: 3 } }, long: { label: 'In the sixties or before', line: 'An institution within the institution.', fx: { caucus: 5, profile: 2 } } } },
  staffer: { ask: 'Whose office do you work in?', opts: { leader: { label: 'The leader\'s office', line: 'You see everything, and are blamed for most of it.', fx: { 'leader.loyalty': 6, caucus: -2 } }, minister: { label: 'A minister\'s or critic\'s office', line: 'One principal, one file, one telephone.', fx: { caucus: 4, 'leader.competence': 2 } }, hq: { label: 'Party headquarters', line: 'Lists, money and the next campaign.', fx: { partyBase: 6 } }, research: { label: 'The caucus research bureau', line: 'You write what members say they thought of.', fx: { caucus: 3, 'leader.competence': 3 } } } },
  organiser: { ask: 'Where do you organise?', opts: { riding: { label: 'One riding', line: 'You know every poll captain by first name.', fx: { association: 6, local: 3 } }, region: { label: 'A region', line: 'A dozen ridings and a great deal of driving.', fx: { partyBase: 5, association: 2 } }, province: { label: 'The whole province', line: 'The leader\'s tour depends on your telephone.', fx: { partyBase: 6, caucus: 2 } } } },
  media: { ask: 'What is your beat?', opts: { hill: { label: 'The Hill', line: 'Parliament, the parties and who is up or down.', file: 'constitution' }, money: { label: 'Money', line: 'The budget, the dollar, the Bank and Bay Street.', file: 'finance' }, west: { label: 'The West and energy', line: 'Oil, the provinces and who gets the revenue.', file: 'energy' }, quebec: { label: 'Quebec', line: 'The referendum everyone is waiting for.', file: 'constitution' }, labour: { label: 'Labour', line: 'Strikes, settlements and the people in them.', file: 'labour' }, world: { label: 'The world', line: 'External Affairs, summits and the boat people.', file: 'external' } } },
  mla: null, mayor: null, // the present office is asked as an office (record.js)
  lobbyist: { ask: 'Whose case do you put?', opts: { energy: { label: 'Oil and gas', line: 'The producers, and sometimes the pipelines.', file: 'energy', fx: { 'groups.energy': 2 } }, resources: { label: 'Mines and forests', line: 'Royalties, stumpage and freight rates.', file: 'regional_development', fx: { 'groups.business': 1 } }, banks: { label: 'Banks and insurers', line: 'The Bank Act comes up for revision. So do you.', file: 'finance', fx: { 'groups.business': 2 } }, farm: { label: 'Farm and food', line: 'Quotas, marketing boards and the Crow.', file: 'agriculture', fx: { 'groups.farm': 2 } }, makers: { label: 'Manufacturers', line: 'Tariffs, and the plants that live behind them.', file: 'finance', fx: { 'groups.business': 2 } }, transport: { label: 'Railways and airlines', line: 'Routes, rates and regulators.', file: 'transport', fx: { 'groups.business': 1 } } } },
  union: { ask: 'Which workers are yours?', opts: { steel: { label: 'Steel and mines', line: 'Sudbury, Hamilton, Trail, Sydney.', fx: { 'groups.labour': 2 } }, auto: { label: 'Auto and machines', line: 'Windsor, Oshawa and the Auto Pact.', fx: { 'groups.labour': 2 } }, public: { label: 'The public service', line: 'The employer is the government. That is the trouble.', fx: { 'groups.labour': 1, caucus: 1 } }, post: { label: 'The Post Office', line: 'Everybody has an opinion about your members.', fx: { 'groups.labour': 2, press: -1 } }, woods: { label: 'Woods and mills', line: 'Pulp, paper and the camps.', fx: { 'groups.labour': 2 } }, fish: { label: 'Fishermen and plant workers', line: 'The boats, the plants and the price per pound.', fx: { 'groups.labour': 1, 'groups.fisheries': 2 } } } },
  business: { ask: 'What is the business?', opts: { retail: { label: 'Stores', line: 'A chain that started with one counter.', fx: { 'groups.business': 2 } }, making: { label: 'A factory', line: 'A payroll of four hundred and a tariff to thank.', fx: { 'groups.business': 2, 'groups.labour': -1 } }, oil: { label: 'Oil and gas', line: 'Leases, rigs and an opinion of Ottawa.', file: 'energy', fx: { 'groups.energy': 2 } }, building: { label: 'Building and land', line: 'Subdivisions, towers and zoning hearings.', file: 'urban_affairs', fx: { 'groups.business': 2 } }, money: { label: 'Finance', line: 'Other people\'s money, carefully.', file: 'finance', fx: { 'groups.business': 2 } }, food: { label: 'Farm and food', line: 'Elevators, packing plants, feed.', file: 'agriculture', fx: { 'groups.farm': 1, 'groups.business': 1 } } } },
});

// One attribute step and one skill that come with the position; a step for the stage of life.
const POSITION_LEAN = F({ mp: ['oratory', 'procedure'], candidate: ['retail', 'campaign_mgmt'], senator: ['policy', 'procedure'], staffer: ['backroom', 'polling'], organiser: ['organization', 'campaign_mgmt'], media: ['media', 'tv_training'], mla: ['oratory', 'procedure'], mayor: ['retail', 'negotiation'], lobbyist: ['backroom', 'negotiation'], union: ['organization', 'negotiation'], business: ['backroom', 'direct_mail'] });
const SPREAD = ['retail', 'organization', 'oratory', 'policy', 'media', 'backroom', 'stamina'];
export const TUNE = F({ moves: 3, min: 2, max: 9 });
export const BASE_ATTR = 4;

const clampN = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const ageOf = (life) => GAME_YEAR - (+life?.born || GAME_YEAR - 40);
/** A default year of birth for the position, as old as in 1979 relative to the year the story stands in. */
export const bornDefault = (position) => (BORN_DEFAULT[position] || 1939) + (GAME_YEAR - START_YEAR);
const ageBand = (age) => AGE.bands.find((b) => age >= b.from && age <= b.to) || AGE.bands[1];

/** A blank life: nothing answered. */
export function blankLife(seed = 1) {
  return { seed: seed >>> 0, styled: null, born: null, homeProv: null, hometown: '', trade: null, trade2: null, job: null, temper: [], flaw: null, second: null, native: null, colour: null, want: null, tune: {} };
}
/** Which of the five questions have an answer (the quick path answers only the first). */
export function answered(c) {
  const l = c.life || {};
  return { who: !!(String(c.name || '').trim() && c.position && (c.position === 'media' ? c.outlet : c.party) && (c.position === 'senator' ? c.division || c.ridingId : c.ridingId || c.ridingDeferred)), before: !!l.trade, held: (c.record || []).length > 0 || !!l.job || l.fresh === true, like: (l.temper || []).length > 0, want: !!l.want };
}

/** The native language a place suggests (the player can change it): French in francophone ridings and Quebec towns. */
export function nativeFor(world, c) {
  const l = c.life || {};
  if (l.native) return l.native;
  const r = world?.ridingById?.[c.ridingId];
  if (r) return r.language === 'francophone' ? 'fr' : 'en';
  return l.homeProv === 'QC' && !/^(Montreal|Hull)$/i.test(l.hometown || '') ? 'fr' : 'en';
}

/**
 * The attribute sheet from the answers: 4 across the board, two steps from the trade, two from each temperament
 * card, one from the position, one from the stage of life, one for a catch of temperament, and the freshness or
 * weight of the record (a newcomer has two spare steps; a long record has spent one). An unanswered question's steps
 * are spread evenly. The Fine-tune drawer may then move up to three steps.
 * @returns {{attrs: object, total: number, spare: number, notes: string[]}}
 */
export function attrsFromLife(world, c) {
  const l = c.life || {};
  const a = Object.fromEntries(ATTRS.map((k) => [k, BASE_ATTR]));
  let spare = 0;
  const add = (k, n = 1) => { if (ATTRS.includes(k)) a[k] += n; else spare += n; };
  const trades = [l.trade, l.trade2].filter((t) => TRADES[t]);
  if (trades.length === 1) for (const [k, n] of Object.entries(TRADES[trades[0]].attrs)) add(k, n);
  else if (trades.length === 2) { add(Object.keys(TRADES[trades[0]].attrs)[0]); add(Object.keys(TRADES[trades[1]].attrs)[0]); }
  else spare += 2;
  const tempers = (l.temper || []).filter((t) => TEMPERS[t]).slice(0, 2);
  for (const t of tempers) add(TEMPERS[t].attr, 2);
  spare += (2 - tempers.length) * 2;
  add(POSITION_LEAN[c.position || 'mp']?.[0] || null);
  const age = ageOf(l);
  add(age <= 34 ? 'stamina' : age >= 55 ? 'backroom' : 'organization');
  if (FLAWS[l.flaw]) add(FLAWS[l.flaw].attr);
  // freshness against weight: a newcomer's two spare steps; a middling record none; a long one has spent a step
  const st = stature(c.record || []);
  spare += st === 0 ? 2 : st < 15 ? 1 : st < 40 ? 0 : -1;
  // spread what is spare, evenly, lowest first; take a spent step from the highest
  const order = () => SPREAD.slice().sort((x, y) => a[x] - a[y] || SPREAD.indexOf(x) - SPREAD.indexOf(y));
  // nobody starts above 8 before fine-tuning: a step past that goes where it is needed more
  for (const k of ATTRS) if (a[k] > 8) { spare += a[k] - 8; a[k] = 8; }
  while (spare > 0) { a[order()[0]]++; spare--; }
  while (spare < 0) { a[order().reverse().find((k) => k !== 'stamina') || 'retail']--; spare++; }
  // fine-tuning: at most three steps moved, none below 2 or above 9
  const tune = cleanTune(l.tune);
  for (const [k, n] of Object.entries(tune)) a[k] += n;
  for (const k of ATTRS) a[k] = clampN(a[k], 1, 10);
  // age caps stamina; the step is not lost, it goes where experience shows
  const cap = ageBand(age).staminaCap;
  if (a.stamina > cap) { const over = a.stamina - cap; a.stamina = cap; a.backroom = clampN(a.backroom + over, 1, 10); }
  return { attrs: a, total: ATTRS.reduce((s, k) => s + a[k], 0) };
}
/** A tune kept honest: whole steps, summing to zero, at most TUNE.moves moved. */
export function cleanTune(tune) {
  const out = {};
  let up = 0, down = 0;
  for (const k of ATTRS) { const n = Math.trunc(+tune?.[k] || 0); if (n > 0) { const take = Math.min(n, TUNE.moves - up); if (take > 0) { out[k] = take; up += take; } } }
  for (const k of ATTRS) { const n = Math.trunc(+tune?.[k] || 0); if (n < 0 && down < up) { const take = Math.min(-n, up - down); out[k] = -take; down += take; } }
  // an unmatched raise is dropped (steps are moved, never made)
  if (down < up) { let extra = up - down; for (const k of ATTRS) { while (extra > 0 && out[k] > 0) { out[k]--; extra--; } if (!out[k]) delete out[k]; } }
  return out;
}
/** Move one step from one attribute to another, if the limits allow. Returns the new tune or null. */
export function tuneMove(world, c, from, to) {
  if (from === to || !ATTRS.includes(from) || !ATTRS.includes(to)) return null;
  const cur = attrsFromLife(world, c).attrs;
  const t = { ...cleanTune(c.life?.tune) };
  t[from] = (t[from] || 0) - 1; t[to] = (t[to] || 0) + 1;
  for (const k of Object.keys(t)) if (!t[k]) delete t[k];
  const moved = Object.values(t).filter((n) => n > 0).reduce((s, n) => s + n, 0);
  if (moved > TUNE.moves) return null;
  if (cur[from] - 1 < TUNE.min || cur[to] + 1 > TUNE.max) return null;
  if (to === 'stamina' && cur.stamina + 1 > ageBand(ageOf(c.life)).staminaCap) return null;
  return t;
}

/** Skills that come with the answers: the position's, the trade's, and file mastery from the trade, beat and offices. */
function skillsFromLife(c) {
  const l = c.life || {};
  const out = [], files = new Set();
  const push = (id) => { if (id && !out.some((s) => s.id === id)) out.push({ id }); };
  push(POSITION_LEAN[c.position || 'mp']?.[1]);
  for (const t of [l.trade, l.trade2]) { const d = TRADES[t]; if (!d) continue; push(d.skill); if (d.file) files.add(d.file); }
  const job = JOB[c.position]?.opts?.[l.job];
  if (job?.file) files.add(job.file);
  for (const f of [...files].filter((x) => FILES.includes(x)).slice(0, 3)) out.push({ id: 'file', file: f });
  return out;
}

/**
 * The answers as the engine's creation choices (attrs, traits, skills, languages and the rest). Explicit choices
 * already on `c` that the builder does not ask about (look, slogan, gmNote) pass through.
 */
export function lifeToChoices(world, c) {
  const l = c.life || {};
  const st = STYLED[l.styled] || null;
  const born = clampN(+l.born || bornDefault(c.position), GAME_YEAR - AGE.max, GAME_YEAR - AGE.min);
  const native = nativeFor(world, c);
  const other = native === 'fr' ? 'en' : 'fr';
  const tempers = (l.temper || []).filter((t) => TEMPERS[t]).slice(0, 2);
  const traits = [...new Set([...tempers.map((t) => TEMPERS[t].trait), ...(FLAWS[l.flaw] ? [l.flaw] : [])])];
  const r = world?.ridingById?.[c.ridingId];
  const second = clampN(+l.second || 0, 0, 3);
  // a reporter carries no banner; privately they lean somewhere (asked, optionally; otherwise it falls where it falls)
  const party = c.party || (c.position === 'media' ? (['PC', 'LIB', 'NDP'].includes(l.lean) ? l.lean : ['PC', 'LIB', 'NDP'][(l.seed >>> 0) % 3]) : c.party);
  return {
    ...c, party, startMode: 'backbench', gender: st?.gender || c.gender || '?', family: st?.family || c.family || 'married', age: GAME_YEAR - born,
    hometown: String(l.hometown || c.hometown || (r ? r.name.split(/[—–]/)[0].trim() : '')).slice(0, 60), native, lang: { [native]: 3, [other]: second },
    attrs: attrsFromLife(world, { ...c, life: { ...l, born } }).attrs,
    background: [l.trade, l.trade2].filter((t) => TRADES[t]).map((t) => TRADES[t].bg), traits, skills: skillsFromLife(c),
    ambitions: [l.want, ...(c.ambitions || [])].filter((a, i, arr) => AMBITIONS[a] && arr.indexOf(a) === i).slice(0, 3),
    priorService: c.position === 'mp' || !c.position ? (['first', 'second', 'veteran'].includes(l.job) ? l.job : 'first') : 'first',
    life: { ...l, born }, fromLife: true,
    // a senator sits for a province, not a riding
    ...(c.position === 'senator' ? { ridingId: null, ridingDeferred: true, division: c.division || world?.ridingById?.[c.ridingId]?.prov || null } : {}),
  };
}

/** The quiet effects of the position's own answer and the line of colour: {path: amount} for the engine's ledger. */
export function lifeEffects(c) {
  const l = c.life || {};
  const fx = {};
  const add = (o) => { for (const [k, v] of Object.entries(o || {})) fx[k] = (fx[k] || 0) + v; };
  add(JOB[c.position]?.opts?.[l.job]?.fx);
  add(COLOURS[l.colour]?.fx);
  return fx;
}

/** The NDP sits no one in the Senate: it stands for abolishing it (and no Prime Minister has summoned a New Democrat). */
export const SENATE_CLOSED = F({ NDP: 'The NDP has never sat in the Senate: the party stands for abolishing it, and no Prime Minister summons a New Democrat.' });
/** The Senate's divisions: a senator is summoned for a province (Quebec's by division, the rest province-wide). */
export const SENATE_DIVISIONS = F(['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT']);

/**
 * Who holds a riding today, as the builder needs it: the party, whether the seat is vacant and whether it is locked
 * (a minister's or an officer's). Without a state it is the world as it stands at the start (the May 1979 result);
 * with one (a successor) it is the live House, where the departing character's own seat counts as vacant.
 */
export function seatNow(world, r, state = null) {
  if (!r) return null;
  if (!state) return { party: r.winner1979 || null, vacant: false, locked: !!r.locked, holder: r.mpNpcId || null, holderName: world.npcs?.[r.heldBy || r.mpNpcId]?.name || r.winner1979Name || null };
  const id = state.ridings?.[r.id]?.mp || null;
  const gone = !id || id === state.player?.id;
  const party = gone ? null : (state.generated?.[id]?.party ?? state.npcs?.[id]?.party ?? world.npcs?.[id]?.party ?? null);
  const name = gone ? null : (state.generated?.[id]?.name || world.npcs?.[id]?.name || null);
  return { party, vacant: gone, locked: false, holder: gone ? null : id, holderName: name };
}
/**
 * Can this position take this riding? {ok, closed, contest, line}. `closed`: the choice cannot start a game as asked;
 * `contest`: an MP's pick that would start as a candidate contesting the nomination or the seat (shown as its own group).
 */
export function ridingFit(world, c, r, state = null) {
  const pos = c.position || 'mp', party = c.party;
  const seat = seatNow(world, r, state);
  if (!seat) return { ok: false, closed: true, line: 'No such riding.' };
  const pl = PARTY_INFO[party]?.short || party || 'your party';
  const held = seat.holderName ? `${seat.holderName} (${PARTY_INFO[seat.party]?.short || seat.party || 'another party'})` : 'the sitting member';
  if (pos === 'mp') {
    if (state) {
      if (seat.vacant) return { ok: true, line: 'Vacant now: you are the party\'s candidate in its by-election.' };
      const shut = seat.party === party && !NOMINATION_OPEN[party];
      return { ok: false, closed: shut, contest: !shut, line: `Held by ${held}: a new member can only take a seat that is vacant now.` };
    }
    if (seat.party === party && !seat.locked) return { ok: true, line: seat.holderName ? `You take ${seat.holderName}'s place.` : '' };
    if (seat.party === party) return { ok: false, closed: !NOMINATION_OPEN[party], contest: !!NOMINATION_OPEN[party], line: `Held by ${held}, a minister or officer of the House.` };
    return { ok: false, closed: false, contest: true, line: `Held by ${held}.` };
  }
  if (pos === 'candidate') {
    if (!seat.vacant && seat.party === party && !NOMINATION_OPEN[party]) return { ok: false, closed: true, line: `The ${pl} rules protect a sitting member's nomination.` };
    if (seat.vacant) return { ok: true, line: 'Vacant now: a by-election is coming.' };
    return { ok: true, line: seat.party === party ? `Contest the nomination against ${held}.` : `Challenge ${held}.` };
  }
  return { ok: true, line: seat.vacant ? 'Vacant now.' : `Held by ${held}.` };
}
/** The riding error for a builder's answers, in plain words (null when the riding is fine). */
function ridingError(world, c, state) {
  const pos = c.position;
  if (pos === 'senator') return c.division || world?.ridingById?.[c.ridingId] ? null : 'Choose the province you were summoned for.';
  if (!c.ridingId && !c.ridingDeferred) return pos === 'mp' ? 'Choose your riding.' : 'Choose a riding, or decide later.';
  if (c.ridingDeferred) return pos === 'mp' ? 'Choose your riding.' : null;
  const r = world?.ridingById?.[c.ridingId];
  if (!r) return 'Choose your riding again: that one is not on the map.';
  if (pos === 'media' || !c.party) return null;
  const fit = ridingFit(world, c, r, state);
  if (fit.ok) return null;
  const pl = PARTY_INFO[c.party]?.label || c.party;
  if (pos === 'candidate') return `${r.name}: the ${pl} party protects its sitting member's nomination there. Choose a seat another party holds.`;
  if (state) return `${r.name} has a sitting member. A new Member of Parliament can only take a seat that is vacant now: choose a vacant seat, or start as a candidate.`;
  if (fit.closed) return `${r.name} is held by a minister or officer of your own party, and the ${pl} party protects the nomination. Choose another seat.`;
  return `${r.name} is not a seat your party holds. Choose one of your party's seats, or contest this one as a candidate.`;
}

/**
 * What still stops a start, in plain words (never arithmetic). Empty when the quick path is complete, and then the
 * game always starts: the riding is checked here exactly as the engine checks it. `state`: the live world, for a successor.
 */
export function lifeErrors(world, c, state = null) {
  const errs = [];
  const name = String(c.name || '').trim();
  if (!name) errs.push('Give yourself a name.');
  // the player is never a real person (owner feedback 7 Dec)
  else if (world?.npcs) { const real = world._realNameSet ||= new Set(Object.values(world.npcs).filter((n) => n.real).map((n) => String(n.name).toLowerCase())); if (real.has(name.toLowerCase())) errs.push('That name belongs to someone already in public life. Choose another.'); }
  if (!c.position || !POSITION_CARDS[c.position]) errs.push('Choose what you do.');
  else if (c.position === 'media') { if (!c.outlet) errs.push('Choose your paper or network.'); }
  else if (!c.party) errs.push('Choose a banner.');
  else if (!PARTY_INFO[c.party]?.enabled) errs.push('Choose another banner: that one is not open yet.');
  else if (c.position === 'senator' && SENATE_CLOSED[c.party]) errs.push(SENATE_CLOSED[c.party]);
  const re = ridingError(world, c, state);
  if (re) errs.push(re);
  return errs;
}

/** Places to offer for a province: the player's riding town first, then the towns of the period. */
export function placesFor(world, c, prov) {
  const out = [];
  const r = world?.ridingById?.[c.ridingId];
  if (r && r.prov === prov) for (const part of r.name.split(/[—–]/)) { const n = part.trim(); if (n && !/^(North|South|East|West|Centre|Nord|Sud|Est|Ouest)$/i.test(n)) out.push(placeOf(prov, n)); }
  const home = String(c.life?.hometown || '').trim();
  if (home && c.life?.homeProv === prov && !out.some((x) => x.name === home)) out.unshift(placeOf(prov, home));
  for (const p of PLACES[prov] || []) if (!out.some((x) => x.name === p.name)) out.push(p);
  return out;
}
