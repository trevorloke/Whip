// Ottawa International Airport, at Uplands (owner feedback 7 Dec): the departures board of trips abroad open to the
// player's position this turn and in the coming weeks, and the arrivals: foreign visitors to Ottawa the player can
// meet. The trips are the standing calendar of the period (the economic summit, NATO, the Commonwealth and
// Inter-Parliamentary conferences, the United Nations, trade missions, the parties' internationals, the labour and
// business congresses, a reporter's foreign assignments, and Washington, always). The game never books one: the
// player presses the button, the flying time and the days on the ground come out of the 112-hour week, and the trip
// is played in two choices whose results come home: standing, press, the people travelled with, trust on a live
// file, a story filed from abroad.
import { inst, F, roleOf, facts, blocked, spend, roll, applyFx, moveIssue, tell, movedLine, fixedRng, fresh, round, num, money, dayOf, dateOf, monthNo, yearOf, nameOf, ministerNow, addDriver, PARTY_PLURAL, lowerKeep, rate } from './instcore.js';
import { issueLive } from './issues.js';
import { queueRegard } from './npc.js';
import { logLive } from './liverecord.js';
import { stopped } from './util.js';

const SECRETARIAT = F({ key: 'parl_relations', name: 'Parliamentary Relations Secretariat', role: 'House of Commons and Senate' });
const PROTOCOL = F({ key: 'protocol_office', name: 'Office of Protocol', role: 'Department of External Affairs' });
const TOWER = F({ key: 'yow_desk', name: 'Uplands information desk', role: 'Ottawa International Airport' });
const TRAVEL = F({ key: 'travel_office', name: 'Hélène Pronovost', role: 'Government Travel Service, Sparks Street' });

// What the country is arguing about, as it looks from abroad: the live file a trip is "about".
const ABROAD = F({ oil_pricing: 'oil and what Canada charges for it', energy_security: 'energy and who owns it', fisheries: 'fish and the two-hundred-mile limit', auto_industry: 'cars, imports and the Auto Pact', acid_rain: 'acid rain', inflation_rates: 'interest rates and the dollar', boat_people: 'the refugees from Indochina', cruise: 'cruise missile testing', west_alienation: 'grain sales', farm_debt: 'grain sales and farm credit', unemployment: 'jobs and trade', recession: 'the recession and trade', constitution: 'the constitution and Westminster', referendum: 'Quebec and the referendum', embassy: 'the Middle East and the embassy' });
function topicOf(state, world, prefer = []) {
  const live = (world.issues || []).filter((i) => ABROAD[i.id] && issueLive(state, i));
  const hit = prefer.map((id) => live.find((i) => i.id === id)).find(Boolean) || live[(state.week + (state.seed || 0)) % Math.max(1, live.length)] || null;
  return hit ? { id: hit.id, say: ABROAD[hit.id] } : { id: null, say: 'trade and the dollar' };
}
const CITY = F({
  summit: ['Tokyo', 'Venice', 'Versailles', 'Williamsburg, Virginia', 'London', 'Bonn'], naa: ['Brussels', 'Lisbon', 'Munich', 'London', 'The Hague', 'Oslo'], cpa: ['Wellington', 'Lusaka', 'Suva', 'Nassau', 'Nairobi', 'Kuala Lumpur'],
  ipu: ['Prague', 'Caracas', 'Oslo', 'Manila', 'Rome', 'Helsinki', 'Lagos', 'Geneva'], canus: ['New Orleans', 'San Diego', 'Williamsburg, Virginia', 'Santa Fe'], trade: ['Tokyo', 'Düsseldorf', 'Mexico City', 'Riyadh', 'São Paulo', 'Peking', 'Caracas'],
  si: ['Madrid', 'Vienna', 'Lisbon', 'Oslo', 'Paris'], li: ['Rome', 'The Hague', 'Stockholm', 'West Berlin'], tory: ['Blackpool', 'Brighton'], union: ['Detroit', 'Pittsburgh', 'Atlantic City', 'Miami Beach'], twin: ['Lyon', 'Aberdeen', 'Sapporo', 'Kiel', 'Padua', 'Haarlem'], govs: ['Boston', 'Hartford', 'Portland, Maine', 'Seattle', 'Minneapolis'],
  assign: ['London', 'Vienna', 'Brussels', 'Tokyo', 'New York', 'Paris'],
});
const FLY = F({ Tokyo: 30, Venice: 18, Versailles: 16, 'Williamsburg, Virginia': 5, London: 14, Bonn: 16, Brussels: 16, Lisbon: 16, Munich: 17, 'The Hague': 16, Oslo: 18, Wellington: 44, Lusaka: 40, Suva: 40, Nassau: 9, Nairobi: 36, 'Kuala Lumpur': 44, Prague: 18, Caracas: 14, Manila: 40, Rome: 18, Helsinki: 19, Lagos: 30, Geneva: 16, 'New Orleans': 8, 'San Diego': 12, 'Santa Fe': 11, 'Düsseldorf': 16, 'Mexico City': 11, Riyadh: 30, 'São Paulo': 24, Peking: 36, Madrid: 16, Vienna: 18, Paris: 15, Stockholm: 18, 'West Berlin': 18, Blackpool: 16, Brighton: 15, Detroit: 4, Pittsburgh: 4, 'Atlantic City': 5, 'Miami Beach': 8, Lyon: 17, Aberdeen: 16, Sapporo: 34, Kiel: 18, Padua: 19, Haarlem: 16, Boston: 3, Hartford: 4, 'Portland, Maine': 4, Seattle: 12, Minneapolis: 6, 'New York': 3, Washington: 4, Davos: 18 });
const cityOf = (state, list, salt, week) => { const L = CITY[list]; return L[(yearOf(week) * 7 + monthNo(week) + fixedRng(state, 'yow-city', list, salt).int(0, L.length - 1)) % L.length]; };
/** Is this the week of the month (1..4) a yearly fixture falls in? Fixed for a game by its seed. */
const inWeek = (state, key, week, months, wom = null) => { const m = monthNo(week); if (!months.includes(m)) return false; const d = +dateOf(week).slice(8, 10); const w = Math.floor((d - 1) / 7); return w === (wom ?? fixedRng(state, 'yow-wom', key, yearOf(week), m).int(0, 3)); };

// ------------------------------------------------------------------------------------------------ the trips
// who(R) → may this position go; open(state, week) → does it leave that week; make(state, world, week, R) → the particulars.
const TRIPS = F([
  { id: 'washington', fam: 'washington', kind: 'Any week', who: () => true, open: () => true, make: (state, world, week, R) => ({ place: 'Washington', event: R.media ? 'A week on the Washington beat' : R.cabinet ? 'A working visit to Washington' : R.pos === 'union' ? 'The AFL-CIO, Sixteenth Street' : R.pos === 'business' || R.pos === 'lobbyist' ? 'Calls in Washington' : 'A visit to Capitol Hill', ground: 14, cost: R.sits || R.cabinet || R.media ? 0 : 450, paid: R.cabinet ? 'the department' : R.sits ? 'your parliamentary travel points' : R.media ? 'the paper' : 'the fare and the hotel are yours', topic: topicOf(state, world, ['inflation_rates', 'acid_rain', 'auto_industry', 'fisheries', 'oil_pricing']) }) },
  { id: 'summit', fam: 'summit', kind: 'Summit', who: (R) => R.pm || R.fin || R.ext || R.staffGov || R.media, open: (state, week) => inWeek(state, 'summit', week, [6], 3), make: (state, world, week, R) => { const place = CITY.summit[(yearOf(week) - 1979) % CITY.summit.length]; return { place, event: `The economic summit of the seven, ${place}`, ground: 30, cost: 0, paid: R.media ? 'the paper' : 'the government', topic: topicOf(state, world, ['oil_pricing', 'energy_security', 'inflation_rates']) }; } },
  { id: 'nato', fam: 'summit', kind: 'NATO', who: (R) => R.pm || R.ext || R.staffGov || R.media, open: (state, week) => inWeek(state, 'nato', week, [5, 12], 1), make: (state, world, week, R) => ({ place: 'Brussels', event: 'The North Atlantic Council, ministerial session, Brussels', ground: 22, cost: 0, paid: R.media ? 'the paper' : 'the government', topic: topicOf(state, world, ['cruise', 'fisheries', 'oil_pricing']) }) },
  { id: 'un', fam: 'parl', kind: 'United Nations', who: (R) => R.sits || R.media || R.staffGov, open: (state, week) => inWeek(state, 'un', week, [10]), make: (state, world, week, R) => ({ place: 'New York', event: R.media ? 'The General Assembly, from the UN press gallery' : R.ext ? 'Canada\'s speech to the General Assembly' : 'Parliamentary observer, Canadian delegation to the General Assembly', ground: 26, cost: 0, paid: R.media ? 'the paper' : 'External Affairs', topic: topicOf(state, world, ['boat_people', 'embassy', 'cruise']) }) },
  { id: 'naa', fam: 'parl', kind: 'Delegation', who: (R) => R.sits && !R.cabinet, open: (state, week) => inWeek(state, 'naa', week, [11]), make: (state, world, week) => { const place = cityOf(state, 'naa', 0, week); return { place, event: `The North Atlantic Assembly, autumn session, ${place}`, ground: 26, cost: 0, paid: 'Parliament', topic: topicOf(state, world, ['cruise', 'oil_pricing', 'fisheries']) }; } },
  { id: 'cpa', fam: 'parl', kind: 'Delegation', who: (R) => (R.sits && !R.cabinet) || R.pos === 'mla', open: (state, week) => inWeek(state, 'cpa', week, [9]), make: (state, world, week, R) => { const place = cityOf(state, 'cpa', 1, week); return { place, event: `The Commonwealth Parliamentary Conference, ${place}`, ground: 30, cost: 0, paid: R.pos === 'mla' ? 'the legislature' : 'Parliament', topic: topicOf(state, world, ['boat_people', 'constitution', 'unemployment']) }; } },
  { id: 'ipu', fam: 'parl', kind: 'Delegation', who: (R) => R.sits && !R.cabinet, open: (state, week) => inWeek(state, 'ipu', week, [4, 9]), make: (state, world, week) => { const place = cityOf(state, 'ipu', 2, week); return { place, event: `The Inter-Parliamentary Union conference, ${place}`, ground: 28, cost: 0, paid: 'Parliament', topic: topicOf(state, world, ['boat_people', 'cruise', 'acid_rain']) }; } },
  { id: 'canus', fam: 'parl', kind: 'Delegation', who: (R) => R.sits && !R.cabinet, open: (state, week) => inWeek(state, 'canus', week, [5]), make: (state, world, week) => { const place = cityOf(state, 'canus', 3, week); return { place, event: `The Canada-United States Interparliamentary Group, ${place}`, ground: 20, cost: 0, paid: 'Parliament', topic: topicOf(state, world, ['acid_rain', 'fisheries', 'auto_industry', 'oil_pricing']) }; } },
  { id: 'trade', fam: 'trade', kind: 'Trade mission', who: (R) => R.cabinet || ['business', 'lobbyist', 'mla', 'mayor', 'media'].includes(R.pos), open: (state, week) => inWeek(state, 'trade', week, [2, 5, 10]), make: (state, world, week, R) => { const place = cityOf(state, 'trade', 4, week); return { place, event: `The Canadian trade mission to ${place}`, ground: 30, cost: R.cabinet || R.media ? 0 : 1200, paid: R.cabinet ? 'the department' : R.media ? 'the paper' : 'the mission fee; the trade commissioner arranges the rest', topic: topicOf(state, world, ['auto_industry', 'west_alienation', 'farm_debt', 'oil_pricing', 'unemployment']) }; } },
  { id: 'davos', fam: 'trade', kind: 'Congress', who: (R) => R.fin || R.pos === 'business' || R.pos === 'lobbyist', open: (state, week) => inWeek(state, 'davos', week, [2], 0), make: (state, world, week, R) => ({ place: 'Davos', event: 'The European Management Symposium, Davos', ground: 26, cost: R.fin ? 0 : 1800, paid: R.fin ? 'the department' : 'the fee, the fare and a Swiss hotel in February', topic: topicOf(state, world, ['inflation_rates', 'energy_security', 'oil_pricing']) }) },
  { id: 'party', fam: 'party', kind: 'Party', who: (R) => R.partisan && !R.cabinet && ['mp', 'senator', 'candidate', 'staffer', 'organiser'].includes(R.pos) && ['NDP', 'LIB', 'PC'].includes(R.party), open: (state, week) => { const pa = state.player.party; return inWeek(state, `party-${pa}`, week, pa === 'NDP' ? [4, 11] : pa === 'LIB' ? [9] : [10], pa === 'PC' ? 1 : null); }, make: (state, world, week, R) => { const pa = R.party; const place = pa === 'NDP' ? cityOf(state, 'si', 5, week) : pa === 'LIB' ? cityOf(state, 'li', 6, week) : CITY.tory[yearOf(week) % 2]; return { place, event: pa === 'NDP' ? `The Socialist International, bureau meeting, ${place}` : pa === 'LIB' ? `The Liberal International congress, ${place}` : `The British Conservative Party conference, ${place}, as fraternal delegate`, ground: 24, cost: 300, paid: 'your hotel; the party pays the fare', host: pa === 'NDP' ? 'the Socialist International' : pa === 'LIB' ? 'the Liberal International' : 'the British Conservatives', topic: topicOf(state, world, ['unemployment', 'inflation_rates', 'energy_security']) }; } },
  { id: 'uscampaign', fam: 'party', kind: 'Party', who: (R) => R.partisan && ['candidate', 'organiser', 'staffer'].includes(R.pos), open: (state, week) => yearOf(week) % 2 === 0 && inWeek(state, 'uscamp', week, [2, 3, 9, 10]), make: (state, world, week) => { const place = cityOf(state, 'govs', 7, week); return { place, event: `A week inside an American campaign, ${place}`, ground: 30, cost: 400, paid: 'your keep for the week; the party pays the fare', host: monthNo(week) < 6 ? 'a primary campaign' : 'a Senate campaign', topic: topicOf(state, world, ['unemployment', 'inflation_rates']) }; } },
  { id: 'ilo', fam: 'labour', kind: 'Congress', who: (R) => R.pos === 'union', open: (state, week) => inWeek(state, 'ilo', week, [6], 1), make: (state, world, week) => ({ place: 'Geneva', event: 'The International Labour Conference, Geneva, as a workers\' delegate', ground: 30, cost: 0, paid: 'the Congress', topic: topicOf(state, world, ['unemployment', 'wage_restraint', 'recession']) }) },
  { id: 'intl', fam: 'labour', kind: 'Congress', who: (R) => R.pos === 'union', open: (state, week) => inWeek(state, 'intl', week, [5, 9]), make: (state, world, week) => { const place = cityOf(state, 'union', 8, week); return { place, event: `Your international union's convention, ${place}`, ground: 30, cost: 0, paid: 'the union', topic: topicOf(state, world, ['unemployment', 'auto_industry', 'wage_restraint']) }; } },
  { id: 'govs', fam: 'trade', kind: 'Conference', who: (R) => R.pos === 'mla' || R.pos === 'mayor', open: (state, week) => inWeek(state, 'govs', week, [6, 8, 12]), make: (state, world, week, R) => { const place = cityOf(state, 'govs', 9, week); return { place, event: R.pos === 'mayor' ? `The mayors' conference on cities and energy, ${place}` : `The conference of governors and premiers' legislators, ${place}`, ground: 18, cost: 250, paid: R.pos === 'mayor' ? 'your meals; the town pays the rest' : 'your meals; the legislature pays the rest', topic: topicOf(state, world, ['acid_rain', 'fisheries', 'energy_security', 'oil_pricing']) }; } },
  { id: 'twin', fam: 'trade', kind: 'Twinning', who: (R) => R.pos === 'mayor', open: (state, week) => inWeek(state, 'twin', week, [4, 7, 10]), make: (state, world, week) => { const place = cityOf(state, 'twin', 10, week); return { place, event: `A twinning visit to ${place}`, ground: 28, cost: 600, paid: 'half the fare; the Chamber of Commerce pays the other half', topic: topicOf(state, world, ['unemployment', 'auto_industry']) }; } },
  { id: 'assign', fam: 'press', kind: 'Assignment', who: (R) => R.media, open: (state, week) => week % 3 === (state.seed || 0) % 3, make: (state, world, week) => { const place = cityOf(state, 'assign', 11, week); const why = { London: ['oil_pricing', 'constitution'], Vienna: ['oil_pricing', 'energy_security'], Brussels: ['cruise', 'fisheries'], Tokyo: ['auto_industry'], 'New York': ['inflation_rates', 'boat_people'], Paris: ['referendum', 'energy_security'] }[place] || []; return { place, event: `Foreign assignment: ${place}`, ground: 26, cost: 0, paid: 'the paper', topic: topicOf(state, world, why) }; } },
]);
const hoursOf = (t) => (FLY[t.place] ?? 16) + t.ground;
const keyOf = (id, week) => `${id}@${week}`;
function tripsFor(state, world, R, week) {
  return TRIPS.filter((T) => T.who(R) && T.open(state, week)).map((T) => { const m = T.make(state, world, week, R); return { key: keyOf(T.id, week), id: T.id, fam: R.media ? 'press' : T.fam, kind: T.kind, week, ...m, fly: FLY[m.place] ?? 16, hours: hoursOf(m), flight: flightNo(state, T.id, week) }; });
}
const flightNo = (state, id, week) => { const r = fixedRng(state, 'yow-flt', id, week); return `${['AC', 'CP', 'AC', 'EA', 'NA'][r.int(0, 4)]} ${r.int(101, 899)}`; };

// ------------------------------------------------------------------------------------------------ the play of a trip
// Each family of trip is two choices. An option: what you do (label, note for the preview), the attribute it leans
// on, what it moves at home when it works (fx; `issue` moves trust on the trip's file for your side; `gov` moves the
// government's standing when a minister travels), and how it is told (did, with good/bad endings from the family).
const O = (id, label, note, attr, fx, did, extra = {}) => ({ id, label, note, attr, fx, did, ...extra });
const FAMILY = F({
  washington: {
    steps: [
      { q: 'Three days in Washington. Who do you see?', opts: [
        O('hill', 'Capitol Hill', 'Senators\' and congressmen\'s offices: slow, but they remember who came.', 'backroom', { profile: 0.5, 'file.external': 1.5 }, (c) => `You worked the Hill: two senators' offices in the Russell Building and a subcommittee counsel who knows more about ${c.say} than either of them`),
        O('admin', 'The administration', 'The desk officers at State, Treasury and Energy: the people who write the cables.', 'policy', { 'file.external': 2, 'file.finance': 0.5 }, (c) => `You saw the people who write the memoranda: the Canada desk at State, and a deputy assistant secretary who drew you the administration's position on ${c.say} on a yellow pad`),
        O('embassy', 'The Embassy and the correspondents', 'Massachusetts Avenue, and lunch at the National Press Building with the Canadians who file from here.', 'media', { press: 1.2, profile: 0.6 }, (c) => `You started at the Embassy on Massachusetts Avenue and ended at the National Press Building, where the Canadian correspondents wanted to know what Ottawa really thinks about ${c.say}`),
      ] },
      { q: 'You have one request to make before the flight home. What is it?', opts: [
        O('read', 'Their reading of rates and the dollar', 'What the Americans expect the Federal Reserve to do: worth having before Thursday.', 'policy', { 'file.finance': 1.5, caucus: 0.6 }, (c) => `You asked what the Federal Reserve does next. The answer, from a man who lunches with the governors: American rates are near ${rate(c.us)} and ${c.us > c.bank ? 'not coming down before Canada has followed them up' : 'no higher than Canada\'s for once, which will not last'}`),
        O('file', 'Your own file', 'Put the one thing your people need in front of someone who can do it.', 'backroom', { local: 1, caucus: 0.8 }, (c) => `You put ${c.say} on the table, as it looks from ${c.home}: one page, three figures, and a request small enough to grant`, { issue: 0.25 }),
        O('guest', 'An invitation', 'A senator, an economist or a union president to speak at home: a platform and a headline.', 'retail', { profile: 1, partyBase: 0.6, press: 0.4 }, (c) => `You asked for a speaker: someone Americans listen to, to say in ${c.home} what you have been saying about ${c.say}`),
      ] },
    ],
    good: ['It was remembered: a note arrived at your office before you did.', 'The Embassy cabled Ottawa that your visit had been "useful", which from the Embassy is applause.', 'You were given forty minutes where twenty had been promised.', 'A staffer walked you to the elevator and gave you a direct line.'],
    bad: ['The meeting was cut to ten minutes by a roll-call vote, and the staffer who took over had not read the file.', 'You were received politely by people who will not remember your name.', 'It rained, the shuttle was late, and the one person who mattered had been called to the White House.'],
  },
  parl: {
    steps: [
      { q: (c) => `${c.event}: forty delegations and a week of sessions. Where do you put yourself?`, opts: [
        O('plenary', 'Speak in the plenary', 'Five minutes at the rostrum for Canada. The press at home may carry it.', 'oratory', { profile: 1.2, press: 0.8 }, (c) => `You took Canada's five minutes in the plenary and spent them on ${c.say}, without notes after the first page`, { issue: 0.2 }),
        O('committee', 'Draft in committee', 'Work the resolution clause by clause: no headlines, but your name is on the text.', 'policy', { 'file.external': 2.5, caucus: 0.6 }, (c) => `You sat on the drafting committee for three days and came out with a Canadian clause on ${c.say} in the final text`),
        O('corridors', 'Work the receptions', 'The other delegations, and your own: a week abroad is the only time members of four parties eat together.', 'backroom', { caucus: 1, 'file.external': 1 }, (c) => `You did the receptions: the British, the Australians, the Germans, and every evening the Canadian delegation's own table, where the whips are four thousand miles away`, { mates: 2 }),
      ] },
      { q: 'The conference closes on Friday. What do you bring home?', opts: [
        O('report', 'A report and a statement', 'Table the delegation\'s report and say something about it in public.', 'media', { press: 1, profile: 0.6, caucus: 0.4 }, (c) => `You wrote the delegation's report on the flight and gave the wire a statement on ${c.say} at Uplands`),
        O('contact', 'A contact for home', 'A buyer, a twin legislature, a scholarship: something with your riding\'s name on it.', 'retail', { local: 1.5, 'groups.business': 0.4 }, (c) => `You came back with a name and a telephone number: someone in ${c.place} who wants what ${c.home} makes`),
        O('minister', 'A quiet word for the minister', 'What you heard that the cables will not say.', 'backroom', { 'leader.competence': 1, 'file.external': 1 }, (c) => `You asked for ten minutes with the Secretary of State for External Affairs and told ${c.min} what three delegations said about ${c.say} when the microphones were off`),
      ] },
    ],
    good: ['The delegation leader mentioned it in his own report.', 'A foreign delegate crossed the hall to say so.', 'The clerk who travels with the delegation, and has seen thirty of these, said it was well done.', 'It made the Canadian Press budget for Saturday.'],
    bad: ['Half the hall had gone to lunch.', 'The interpreters lost the thread and so did the room.', 'Another delegation had done the same thing a day earlier, and better.'],
  },
  summit: {
    steps: [
      { q: (c) => `${c.event}. ${c.pm ? 'You are at the table' : c.staff ? 'Your principal is at the table and you are behind the chair' : 'Canada has a seat at the table and you are in it'}. What is the line?`, opts: [
        O('case', 'Press Canada\'s own case', 'Say plainly what Canada needs on the file that matters at home.', 'policy', { profile: 1, 'file.external': 1.5 }, (c) => `${c.staff ? 'The note you wrote put Canada\'s case' : 'You put Canada\'s case'} on ${c.say} in the first session, with the figures`, { issue: 0.35, gov: 0.2 }),
        O('broker', 'Broker between the big delegations', 'Carry messages between the Americans and the Europeans: the old Canadian trade.', 'backroom', { 'file.external': 2, 'leader.competence': 0.8 }, (c) => `${c.staff ? 'You spent two nights carrying paper' : 'You spent two nights going'} between the American and German delegations until there was a sentence on ${c.say} both could sign`, { gov: 0.25 }),
        O('cameras', 'Play to the cameras at home', 'A walk in the garden with the President for the six o\'clock news.', 'media', { press: 1.2, profile: 1.2 }, (c) => `${c.staff ? 'You arranged' : 'You arranged for'} the photograph that mattered: Canada beside the President on the terrace, in time for the evening news in every time zone at home`, { gov: 0.15 }),
      ] },
      { q: 'The communiqué is being drafted tonight. What do you want from it?', opts: [
        O('paragraph', 'A Canadian paragraph', 'Words in the final text you can quote in the House.', 'policy', { 'file.external': 1.5, caucus: 0.8 }, (c) => `The communiqué carries a paragraph on ${c.say} in words Canada drafted`, { issue: 0.3, gov: 0.15 }),
        O('bilateral', 'A bilateral with the Americans', 'Twenty minutes alone on the one file that is really between the two countries.', 'backroom', { 'file.external': 1.5, 'leader.competence': 0.8 }, (c) => `The bilateral with the Americans ran forty minutes, all of it on ${c.say}`, { issue: 0.4 }),
        O('gallery', 'A briefing for the travelling Gallery', 'Tell the Canadian reporters what happened before the Americans tell them.', 'media', { press: 1.5 }, (c) => `The Canadian reporters who had flown out with the delegation got their briefing an hour before the Americans gave theirs`, { gov: 0.1 }),
      ] },
    ],
    good: ['The other delegations quoted it back in their own briefings.', 'The sherpas, who notice everything, noticed.', 'It was in the first paragraph of every Canadian story filed that night.', 'The host said so in his closing remarks.'],
    bad: ['The Americans briefed first and the story was theirs.', 'Jet lag won: the point was made at two in the morning to a room that wanted its bed.', 'The French objected on principle, and the principle took the afternoon.'],
  },
  press: {
    steps: [
      { q: (c) => `${c.event}. Your editor wants a thousand words a day. What is the story?`, opts: [
        O('news', 'The hard news', 'What was decided, by whom, and what it costs: page one if it stands up.', 'media', { press: 1.5, profile: 0.8 }, (c) => `You filed the news straight from ${c.place}: what was decided on ${c.say}, who gave way, and what the communiqué leaves out`),
        O('canada', 'The Canadian angle', 'What it means at home, for one file and the people who live by it.', 'policy', { profile: 1.5, press: 0.8 }, (c) => `You wrote it for the reader at home: what ${c.place} means for ${c.say}, and for the people in ${c.home} who will pay or be paid`),
        O('colour', 'The colour piece', 'The hotel bar, the motorcades, the minister who got lost: readers love it and editors remember it.', 'retail', { profile: 1.8 }, (c) => `You wrote the piece nobody else did: the delegation hotel at one in the morning, the interpreters' strike, and a Canadian official explaining ${c.say} to a taxi driver`),
      ] },
      { q: 'And your sources, four thousand miles from the Gallery?', opts: [
        O('brief', 'The Canadian briefings', 'Safe, accurate and the same as everyone else has.', 'policy', { press: 0.8, caucus: 0.5 }, () => 'You took the Canadian briefings twice a day and checked every figure with the delegation'),
        O('foreign', 'The foreign delegations', 'What the Germans and the Americans say about Canada when no Canadian is in the room.', 'backroom', { press: 1.5, profile: 0.6 }, (c) => `You worked the other delegations' press rooms and learned what they say about Canada on ${c.say} when the Canadians have left`),
        O('plane', 'The minister, on the plane home', 'Forty minutes over the Atlantic, on the record.', 'backroom', { press: 1, caucus: 1 }, (c) => `You waited for the flight home, when ${c.min} had nowhere to go, and got forty minutes on the record over the Atlantic`),
      ] },
    ],
    good: ['The desk ran it across the top with your name and the dateline.', 'The wire picked it up and credited the paper.', 'Your editor cabled two words: "More tomorrow."', 'A rival\'s desk rang their own correspondent to ask why they did not have it.'],
    bad: ['The telex operator went home at six and the story missed the first edition.', 'The desk cut it to nine inches and ran the wire copy above it.', 'The line to Canada dropped twice; the version that ran was the one you dictated from memory.'],
  },
  trade: {
    steps: [
      { q: (c) => `${c.event}: a week of ministries, factories and banquets. What are you selling?`, opts: [
        O('own', 'Your own people\'s goods', 'The product, the price and the delivery date: for your sector, province or town.', 'retail', { local: 1.2, 'groups.business': 1 }, (c) => `You sold what ${c.home} makes: samples in a suitcase, a price list in two languages, and a delivery date you could stand behind`),
        O('country', 'The country', 'Stability, resources, a dollar at a discount: the speech at the chamber of commerce.', 'oratory', { profile: 1.2, 'groups.business': 0.6 }, (c) => `You gave the Canada speech to the chamber of commerce in ${c.place}: resources, stability, and a dollar at ${c.cad} U.S. cents that makes everything Canadian a bargain`),
        O('listen', 'Listen first', 'Find out what they want to buy before you say what you have.', 'policy', { 'file.regional_development': 2, 'groups.business': 0.5 }, (c) => `You spent the first three days asking questions and came to understand what ${c.place} wants from Canada on ${c.say}, which is not what the mission's brochure offered`),
      ] },
      { q: 'The last day. How do you close?', opts: [
        O('sign', 'Sign something in front of the cameras', 'A letter of intent, a photograph, a headline at home. It may come to nothing later.', 'media', { press: 1.5, profile: 1, local: 0.6 }, () => 'You signed a letter of intent under two flags, with the photographers called for eleven'),
        O('visit', 'A quiet visit to one buyer', 'Skip the banquet. See one plant, one purchasing manager.', 'backroom', { 'groups.business': 1.5, local: 0.8, 'money.riding': 0 }, () => 'You skipped the closing banquet and took a taxi to one plant, to see one purchasing manager who had asked a good question on Tuesday'),
        O('bring', 'Bring a delegation back', 'Invite the buyers to Canada: your province, your town, your members\' plants.', 'organization', { local: 1.5, association: 0.5, profile: 0.5 }, (c) => `You invited them to come and see for themselves: a buying delegation to ${c.home}, dates to be fixed by telex`),
      ] },
    ],
    good: ['The trade commissioner, who has seen missions come and go, said this one might actually sell something.', 'An order followed by telex within the month.', 'The local paper at home ran the photograph on page one.', 'Your hosts asked when you were coming back.'],
    bad: ['The interpreter softened every number.', 'The ministry sent a deputy\'s deputy, and tea.', 'A competitor from Australia had been through the week before, with lower prices.'],
  },
  labour: {
    steps: [
      { q: (c) => `${c.event}. Two thousand delegates and one microphone. How do you use the week?`, opts: [
        O('resolution', 'Move a resolution', 'On the floor, in your own name, on the question your members care about.', 'oratory', { 'groups.labour': 1.5, profile: 1 }, (c) => `You moved the resolution on ${c.say} from the floor, and had the seconders lined up before you stood`, { issue: 0.25, issueParty: 'NDP' }),
        O('officers', 'The officers\' corridor', 'The people who control the strike fund and the organizing budget.', 'backroom', { 'groups.labour': 1, 'money.riding': 0, caucus: 0.6 }, () => 'You spent the week in the officers\' corridor: the secretary-treasurer, two regional directors, and the man who signs the cheques from the strike fund'),
        O('caucus', 'The Canadian caucus', 'Canadian delegates meeting on their own: autonomy, dues and who speaks for Canada.', 'organization', { 'groups.labour': 1.2, partyBase: 0.6 }, () => 'You called the Canadian delegates together in a hotel meeting room and got them to agree, for once, on what Canada wants from the organization'),
      ] },
      { q: 'What do you take home to the members?', opts: [
        O('pledge', 'A pledge of support', 'Money and solidarity for the next Canadian dispute.', 'backroom', { 'groups.labour': 1.5 }, () => 'You came home with a pledge in writing: strike support for the next Canadian dispute, on the same terms as an American one'),
        O('statement', 'A statement on jobs', 'What the world\'s unions say about unemployment, in time for the evening news at home.', 'media', { press: 1.2, profile: 0.8 }, (c) => `You wired a statement home on ${c.say}, with the conference's own figures, in time for the Friday papers`, { issue: 0.2, issueParty: 'NDP' }),
        O('speaker', 'A speaker for your convention', 'A name from abroad for the platform at home.', 'retail', { 'groups.labour': 1, profile: 0.6 }, () => 'You booked the speaker for your own convention: a name the members will come to hear'),
      ] },
    ],
    good: ['The floor gave it a standing vote.', 'The international\'s president used your first name from the podium.', 'The Canadian delegates carried it home as their own.', 'The labour reporters had it in their Monday columns.'],
    bad: ['The chair ruled it out of order on a technicality and the hall let him.', 'The Americans had the votes and used them.', 'It was the last day, and the buses were waiting.'],
  },
  party: {
    steps: [
      { q: (c) => `${c.event}. You are a guest of ${c.host}. What are you there to learn?`, opts: [
        O('machine', 'How they organize', 'Direct mail, telephone banks, polling: bring the method home.', 'organization', { partyBase: 1.5, association: 1 }, (c) => `You spent your days with the organizers of ${c.host}, not the speakers: how the mailing lists are built, who makes the telephone calls, what the polling costs`),
        O('name', 'Who would come to Canada', 'A name for your own party\'s platform.', 'backroom', { partyBase: 1, profile: 0.8 }, (c) => `You went looking for a speaker for the next convention at home and found one in the bar of the conference hotel in ${c.place}`),
        O('speech', 'Speak as fraternal delegate', 'Three minutes of greetings from Canada, if they will give them to you.', 'oratory', { profile: 1.2, partyBase: 0.8 }, (c) => `You brought fraternal greetings from Canada in three minutes, one joke and a paragraph on ${c.say}`),
      ] },
      { q: 'And when you are home?', opts: [
        O('memo', 'A memorandum for the leader\'s office', 'What they do that we do not, in four pages.', 'policy', { 'leader.competence': 1.2, caucus: 0.6 }, () => 'You wrote four pages for the leader\'s office on the flight: what they do that your party does not, and what it would cost'),
        O('talk', 'Talk it up at home', 'The riding association, the party press, a service club.', 'media', { partyBase: 1, local: 0.8, press: 0.4 }, (c) => `You told the story at home three times in a week: the association, the party paper, and a service club that wanted to hear about ${c.place}`),
        O('try', 'Try the method in one riding', 'A direct-mail appeal or a telephone canvass, done their way.', 'organization', { association: 1.5, 'money.riding': 900, partyBase: 0.6 }, () => 'You tried it at home the week you landed: one riding, one mailing, done their way'),
      ] },
    ],
    good: ['Headquarters asked for a copy.', 'It worked better than anyone at home expected.', 'The party\'s national director rang to ask what else you had seen.', 'You were asked back.'],
    bad: ['Their methods assume a budget your party does not have.', 'The fraternal delegates were seated behind a pillar.', 'It rained on the conference and on your notes.'],
  },
});
const tripRecord = (state) => { const I = inst(state); return (I.airport ||= { trip: null, log: [], met: {} }); };
const homeOf = (state, world, R) => { const p = state.player; const r = world.ridingById?.[p.ridingId]; return p.ridingDeferred || R.media || !r ? (R.pos === 'union' ? 'your locals' : R.pos === 'business' ? 'your members\' plants' : 'the country') : r.name; };
function ctxOf(state, world, R, t) {
  const fa = facts(state, world);
  const ext = ministerNow(state, world, 'External');
  return { ...t, say: t.topic.say, home: homeOf(state, world, R), cad: fa.cad, bank: fa.bank, us: inst(state).bank?.hist?.slice(-1)[0]?.us ?? 10.5, pm: R.pm, staff: R.pos === 'staffer', min: ext && ext.npcId !== state.player.id ? ext.name : 'the minister', host: t.host || 'your hosts' };
}
/** The step now waiting for a choice, or null. */
function stepView(state, world, R, tr) {
  const fam = FAMILY[tr.fam];
  const st = fam.steps[tr.step];
  if (!st) return null;
  const c = ctxOf(state, world, R, tr);
  return { n: tr.step + 1, of: fam.steps.length, q: typeof st.q === 'function' ? st.q(c) : st.q, opts: st.opts.map((o) => ({ id: o.id, label: o.label, note: o.note })) };
}
const ARRIVE = [(c) => `${c.flight} out of Uplands at ${c.fly > 12 ? 'seven in the evening' : 'eight in the morning'}, ${c.fly > 20 ? 'two changes of aircraft' : c.fly > 8 ? 'a change at Mirabel' : 'a change at Toronto'}, and ${c.place} ${c.fly > 12 ? 'a day later by the calendar' : 'by lunch'}.`, (c) => `Uplands in the dark, the ${c.flight} boarding card, and ${num(Math.round(c.fly / 2))} hours each way to think about what you were going to ${c.place} to do.`, (c) => `The flight to ${c.place} left Uplands on time, which was the last simple thing about the week: ${c.fly} hours in the air there and back, and ${c.ground} on the ground.`, (c) => `You flew out of Uplands on ${c.flight} with one suitcase and the briefing book; ${c.place} was ${c.fly > 12 ? 'an ocean and a night away' : 'three hours and a customs hall away'}.`];
function delegates(state, world, n) {
  const p = state.player;
  const pool = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== p.id && world.npcs?.[id]).sort();
  const r = fixedRng(state, 'yow-mates', state.week);
  return r.shuffle(pool).slice(0, n);
}
/** Board a trip: the hours leave the week now. */
export function tripGo(state, world, key) {
  const R = roleOf(state, world);
  const A0 = tripRecord(state);
  const t = tripsFor(state, world, R, state.week).find((x) => x.key === key);
  if (!t) return { ok: false, error: 'That flight is not on the board for you this week.' };
  if (A0.went === state.week) return { ok: false, error: 'One trip abroad a week: you are only one person.' };
  const a = { id: 'trip', label: t.event, hours: t.hours, cost: t.cost };
  const no = blocked(state, a);
  if (no) return { ok: false, error: no };
  spend(state, a);
  A0.went = state.week;
  const c = ctxOf(state, world, R, t);
  const r = fixedRng(state, 'yow-arr', key);
  const open = `${ARRIVE[r.int(0, ARRIVE.length - 1)](c)} ${t.cost ? `Your own share came to ${money(t.cost)}.` : `The cost was carried by ${t.paid}.`}`;
  A0.trip = { ...t, step: 0, picks: [], parts: [open], fx: [], score: 0, workId: `trip_${key}` };
  const o = (state.player.office ||= {}); o.work ||= [];
  o.work.push({ week: state.week, id: A0.trip.workId, kind: 'work', board: 'airport', label: t.event, band: 'fine', narration: `${open} (The trip is under way: your choices are waiting at the airport.)`, facts: { work: t.event, band: 'fine', place: t.place }, effects: [] });
  if (t.fly >= 20) applyFx(state, world, { stress: 1 }, 1, `The flight to ${t.place}`);
  return { ok: true, trip: tripView(state, world), text: open };
}
/** Make the choice now waiting on a trip. */
export function tripPick(state, world, optId) {
  const R = roleOf(state, world);
  const A0 = tripRecord(state);
  const tr = A0.trip;
  if (!tr || tr.done) return { ok: false, error: 'You are not abroad.' };
  const fam = FAMILY[tr.fam];
  const st = fam.steps[tr.step];
  const o = st.opts.find((x) => x.id === optId);
  if (!o) return { ok: false, error: 'Not one of the choices.' };
  const c = ctxOf(state, world, R, tr);
  const { rng, band, mult } = roll(state, `${tr.key}_${tr.step}_${o.id}`, o.attr);
  const good = band !== 'rough';
  const p = state.player;
  const fx = applyFx(state, world, o.fx, mult, `${tr.event}: ${o.label.toLowerCase()}`);
  const extra = [];
  if (o.issue && tr.topic.id && good) { const party = o.issueParty || (R.partisan ? p.party : null); if (party) { const d = moveIssue(state, tr.topic.id, party, o.issue * mult); if (d) extra.push(`trust in the ${PARTY_PLURAL[party] || party} on ${tr.topic.say} up ${d}`); } }
  if (o.gov && R.cabinet && good) { addDriver(state, { party: facts(state, world).gov, amount: o.gov * mult, label: `abroad: ${tr.place}`, decayWeeks: 6, source: 'travel' }); extra.push('the government up a little in the polls'); }
  if (o.mates && good) { const ids = delegates(state, world, o.mates); for (const id of ids) queueRegard(state, id, 1, `shared a delegation to ${tr.place}`, { source: 'code', salience: 2, tags: ['travel'] }); if (ids.length) extra.push(`${ids.map((id) => nameOf(state, world, id)).filter(Boolean).join(' and ')} think better of you`); }
  const tail = fresh(state, rng, `trip.${tr.fam}.${good ? 'good' : 'bad'}`, good ? fam.good : fam.bad);
  tr.parts.push(`${o.did(c)}. ${band === 'strong' ? `${tail} ${fresh(state, rng, 'trip.strong', ['It could not have gone better.', 'You got more than you came for.', 'People will be told about it by those who were there.'])}` : tail}`);
  tr.fx.push(...fx); tr.picks.push({ id: o.id, label: o.label, band }); tr.extra = [...(tr.extra || []), ...extra];
  tr.score += band === 'strong' ? 2 : band === 'fine' ? 1 : -1;
  tr.step += 1;
  const done = tr.step >= fam.steps.length;
  const w = (p.office.work || []).find((x) => x.id === tr.workId && x.week === tr.week);
  const merged = Object.values(tr.fx.reduce((m, f) => { (m[f.path] ||= { path: f.path, amount: 0 }).amount = round(m[f.path].amount + f.amount, 1); return m; }, {})).filter((f) => f.amount);
  let text = tr.parts.join(' ');
  if (done) {
    tr.done = true;
    const home = tr.score >= 3 ? fresh(state, rng, 'trip.home.good', ['You landed at Uplands on Sunday night with more than you left with.', 'Customs at Uplands, a taxi, and a week that was worth the flying.', 'Home on the Sunday flight, tired and ahead.']) : tr.score >= 1 ? fresh(state, rng, 'trip.home.ok', ['You landed at Uplands on Sunday night; it was a week\'s work and it will stand.', 'Home through Uplands, with something to show for the hours.', 'The Sunday flight home; nothing wasted, nothing won outright.']) : fresh(state, rng, 'trip.home.bad', ['You landed at Uplands on Sunday night wondering what you would say it had been for.', 'Home through Uplands with a suitcase of brochures and not much else.']);
    text = `${text} ${home} ${R.media ? `Your copy ran in ${world.outletById?.[p.outlet]?.name || 'the paper'} under a ${tr.place} dateline. ` : ''}${movedLine(merged, tr.extra)}`;
    A0.log.push({ week: tr.week, key: tr.key, event: tr.event, place: tr.place, text, score: tr.score });
    if (A0.log.length > 12) A0.log.shift();
    logLive(state, { kind: 'airport', won: tr.score >= 3 ? true : tr.score < 1 ? false : null, topic: tr.topic.say, what: R.media ? `filed from ${tr.place} on ${tr.event.replace(/^Foreign assignment: /, 'assignment in ')}` : `went abroad: ${lowerKeep(tr.event)}`, how: `${tr.picks.map((x) => x.label.toLowerCase()).join('; then ')}. ${tr.score >= 3 ? 'It went well.' : tr.score >= 1 ? 'It went well enough.' : 'It did not come off.'}` });
  }
  if (w) { w.narration = done ? text : `${text} (The trip is under way: your next choice is waiting at the airport.)`; w.effects = merged; w.band = tr.score >= 3 ? 'strong' : tr.score >= 1 || !done ? 'fine' : 'rough'; w.facts.band = w.band; }
  return { ok: true, band, text: tr.parts[tr.parts.length - 1], effects: fx, done, trip: tripView(state, world) };
}
/** The trip under way, for the panel: what has happened and the choice now waiting. */
export function tripView(state, world) {
  const A0 = tripRecord(state);
  const tr = A0.trip;
  if (!tr || tr.week !== state.week) return null;
  const R = roleOf(state, world);
  return { key: tr.key, event: tr.event, place: tr.place, parts: tr.parts, done: !!tr.done, step: tr.done ? null : stepView(state, world, R, tr) };
}

// ------------------------------------------------------------------------------------------------ arrivals
const V = (id, who, head, from, topics, forPos, ask, give) => ({ id, who, head, from, topics, forPos, ask, give });
const VISITORS = F([
  V('bundestag', 'a delegation of the Bundestag\'s economic committee', 'Dieter Vollmer, chairman', 'Bonn', ['inflation_rates', 'energy_security'], ['mp', 'senator', 'minister', 'business', 'media', 'staffer'], 'how a country keeps inflation at four per cent', { 'file.finance': 1.5, profile: 0.4 }),
  V('miti', 'a mission from Japan\'s trade ministry', 'Kenji Morishita, director-general', 'Tokyo', ['auto_industry', 'west_alienation'], ['business', 'lobbyist', 'minister', 'mla', 'mayor', 'media', 'union'], 'coal, canola and how many cars Japan may sell here', { 'groups.business': 1, 'file.regional_development': 1.2 }),
  V('westminster', 'six members of the British House of Commons', 'Sir Julian Fairweather, M.P.', 'London', ['constitution', 'oil_pricing'], ['mp', 'senator', 'media', 'staffer', 'organiser', 'candidate'], 'what Westminster would do with a request from Ottawa', { 'file.external': 1.2, caucus: 0.5 }),
  V('unhcr', 'the representative of the United Nations High Commissioner for Refugees', 'Astrid Lindqvist-Roy', 'Geneva', ['boat_people'], ['mp', 'senator', 'mayor', 'union', 'media', 'mla', 'candidate', 'organiser'], 'how many refugees Canadian church basements can take, and how fast', { local: 0.8, profile: 0.6, 'groups.education': 0.5 }),
  V('aflcio', 'a vice-president of the AFL-CIO', 'Frank Delvecchio', 'Washington', ['unemployment', 'auto_industry'], ['union', 'mp', 'senator', 'media', 'candidate', 'organiser', 'staffer'], 'jobs that cross the border and the unions that do too', { 'groups.labour': 1.2, profile: 0.4 }),
  V('imf', 'the International Monetary Fund\'s annual mission', 'Pieter van Houten, mission chief', 'Washington', ['inflation_rates', 'deficit'], ['minister', 'staffer', 'media', 'business', 'lobbyist', 'senator', 'mp'], 'the deficit, the dollar and what the Fund will write about both', { 'file.finance': 2 }),
  V('assemblee', 'the France-Canada friendship group of the National Assembly', 'Jean-Loup Garnier, député', 'Paris', ['referendum', 'energy_security'], ['mp', 'senator', 'mla', 'media', 'mayor', 'staffer'], 'Quebec, and what Paris will and will not say about it', { 'file.external': 1, profile: 0.5 }),
  V('china', 'a grain-buying delegation from the People\'s Republic of China', 'Wu Zhenhua, deputy director', 'Peking', ['west_alienation', 'farm_debt'], ['business', 'mla', 'mayor', 'minister', 'lobbyist', 'media', 'mp', 'senator'], 'wheat: how much, at what price, and on what credit', { 'groups.farm': 1.2, 'groups.business': 0.6 }),
  V('senators', 'three United States senators from the energy committee', 'Senator Calvin Brodeur of Montana', 'Washington', ['oil_pricing', 'energy_security', 'acid_rain'], ['mp', 'senator', 'minister', 'lobbyist', 'business', 'media', 'mla'], 'the northern gas pipeline and who pays for it', { 'file.energy': 1.5, profile: 0.5 }),
  V('maine', 'the Governor of Maine and his fisheries commissioner', 'Commissioner Elwood Tibbetts', 'Augusta', ['fisheries', 'acid_rain'], ['mla', 'mp', 'senator', 'mayor', 'business', 'media', 'union'], 'the boundary in the Gulf of Maine and who fishes Georges Bank', { 'file.fisheries': 1.5, local: 0.5 }),
  V('caricom', 'the trade ministers of four Commonwealth Caribbean countries', 'Desmond Braithwaite, Minister of Trade', 'Bridgetown', ['unemployment'], ['mp', 'senator', 'business', 'minister', 'media', 'union', 'organiser', 'candidate'], 'rum, bauxite, and farm workers for the Ontario harvest', { 'file.external': 1, 'groups.business': 0.5 }),
  V('pemex', 'a delegation from Mexico\'s state oil company', 'Ing. Rodolfo Castañeda', 'Mexico City', ['oil_pricing', 'energy_security'], ['business', 'lobbyist', 'minister', 'media', 'union', 'mla'], 'heavy oil for eastern refineries, outside OPEC', { 'file.energy': 1.5, 'groups.business': 0.6 }),
  V('nordic', 'the Nordic Council\'s environment committee', 'Liv Hagerup, rapporteur', 'Oslo', ['acid_rain', 'fisheries'], ['mp', 'senator', 'mla', 'mayor', 'media', 'candidate', 'organiser', 'lobbyist'], 'dead lakes, and whose smokestacks killed them', { 'file.environment': 1.5, profile: 0.4 }),
  V('ecosoc', 'a mission of European Community officials', 'Marco Bellandi, director for external relations', 'Brussels', ['fisheries', 'auto_industry', 'unemployment'], ['minister', 'business', 'lobbyist', 'media', 'mp', 'senator', 'union', 'staffer'], 'the framework agreement with the Community and why it has sold so little', { 'file.external': 1.2, 'groups.business': 0.5 }),
]);
const posKey = (R) => (R.cabinet ? 'minister' : R.pos);
function arrivalsFor(state, world, R, week = state.week) {
  const r = fixedRng(state, 'yow-vis', week);
  const live = new Set((world.issues || []).filter((i) => issueLive(state, i, dateOf(week))).map((i) => i.id));
  const order = r.shuffle([...VISITORS]).sort((a, b) => (b.topics.some((t) => live.has(t)) ? 1 : 0) - (a.topics.some((t) => live.has(t)) ? 1 : 0));
  const mine = order.filter((v) => v.forPos.includes(posKey(R))).slice(0, 2);
  const other = order.find((v) => !mine.includes(v));
  return [...mine.map((v) => ({ ...v, meet: true })), ...(other ? [{ ...other, meet: false }] : [])].map((v) => ({ ...v, topic: v.topics.find((t) => live.has(t)) || null }));
}
/** Meet a visitor who is in Ottawa this week. */
export function meetVisitor(state, world, vid) {
  const R = roleOf(state, world);
  const v = arrivalsFor(state, world, R).find((x) => x.id === vid && x.meet);
  if (!v) return { ok: false, error: 'They are not in Ottawa this week, or not seeing people in your position.' };
  const a = { id: `meet_${vid}`, label: `Met ${v.who}`, hours: 2 };
  const no = blocked(state, a);
  if (no) return { ok: false, error: no };
  spend(state, a);
  const attr = R.media ? 'media' : R.cabinet ? 'policy' : 'backroom';
  const { rng, band, mult } = roll(state, a.id, attr);
  const good = band !== 'rough';
  const fx = applyFx(state, world, R.media ? { press: 1, profile: 0.6 } : v.give, Math.max(mult, 0.3), a.label);
  const extra = [];
  if (v.topic && R.partisan && good) { const d = moveIssue(state, v.topic, state.player.party, 0.15 * mult); if (d) extra.push(`trust in the ${PARTY_PLURAL[state.player.party] || state.player.party} on the file up ${d}`); }
  const where = fresh(state, rng, 'meet.where', ['a salon of the Château Laurier', 'the Parliamentary Restaurant', 'the Lester B. Pearson Building, eighth floor', 'the Rideau Club', 'a reception at the embassy on Sussex Drive', 'the National Press Club, at the back']);
  const text = `${v.head}, with ${v.who}, in ${where}, for most of two hours. ${R.media ? `You had asked for an interview and got one, on the record: ${v.ask}.` : `The subject was ${v.ask}.`} ${good ? fresh(state, rng, 'meet.good', [`You asked the question the briefing note had not thought of, and the answer changed what you will say about it.`, `They had been in Ottawa three days and you were the first person to ask what they wanted rather than tell them what Canada wanted.`, `By the second coffee the interpreter was no longer needed, and the official note-taker had put down his pen.`, `You left with a figure nobody in Ottawa has, and a card with a home telephone number written on the back.`]) : fresh(state, rng, 'meet.bad', ['The visit was running forty minutes late and you had the last twenty.', 'It was courteous, it was on the program, and nothing was said that is not in the communiqué.', 'An official from External Affairs sat between you and answered half the questions himself.'])} ${movedLine(fx, extra)}`;
  return tell(state, world, { id: a.id, board: 'airport', label: `Met ${v.who}`, band, text, fx, what: R.media ? `interviewed ${v.head}, with ${v.who}, visiting Ottawa from ${v.from}` : `met ${v.who}, visiting Ottawa from ${v.from}`, topic: v.ask });
}

// ------------------------------------------------------------------------------------------------ the room
export function viewAirport(state, world) {
  const R = roleOf(state, world);
  const A0 = tripRecord(state);
  const fa = facts(state, world);
  const now = tripsFor(state, world, R, state.week);
  const coming = [];
  for (let w = state.week + 1; w <= state.week + 8; w++) for (const t of tripsFor(state, world, R, w)) if (t.id !== 'washington') coming.push(t);
  const arr = arrivalsFor(state, world, R);
  const went = A0.went === state.week;
  const board = [...now.map((t) => ({ ...t, status: went ? (A0.trip?.key === t.key ? 'boarded' : 'closed') : 'open' })), ...coming.map((t) => ({ ...t, status: 'coming' }))];
  const figRows = board.map((t) => ({ when: t.status === 'coming' ? dayOf(t.week, 0).replace(/^Monday, /, '').replace(/, \d+$/, '') : 'This week', flight: t.flight, dest: t.place, event: t.event, hours: t.hours, status: t.status === 'open' ? 'Boarding' : t.status === 'boarded' ? 'Departed' : t.status === 'closed' ? 'Closed' : 'Scheduled', kind: t.kind }));
  const ref = { id: 'yow-ref', title: 'Uplands at a glance: departures open to you, and who is arriving', week: state.week, sticky: true, locked: true, tags: [], by: TOWER, posts: [{ by: TOWER, day: 0, time: '06:00', paras: [
    `Ottawa International Airport, at Uplands, twenty minutes south of the Hill by the Airport Parkway. Nobody flies direct from here to anywhere far: you change at Toronto or Mirabel, and the hours on the board are the whole of it, there and back, with the days on the ground. They come out of your week of 112 hours like anything else you do. Nothing here is booked for you. You choose a flight, you go, and what you do there is yours to decide.`,
    now.length ? `Open to you this week: ${now.map((t) => `${t.event} (${t.hours} hours: ${t.fly} flying, ${t.ground} on the ground${t.cost ? `; ${money(t.cost)} of your own` : ''})`).join('; ')}.` : 'Nothing leaves for you this week.',
    coming.length ? `In the coming weeks: ${coming.slice(0, 6).map((t) => `${t.event}, the week of ${dayOf(t.week, 0).replace(/^Monday, /, '')}`).join('; ')}.` : 'The calendar of the coming two months has nothing more for your position; Washington is always there.',
    `Arriving in Ottawa this week: ${arr.map((v) => `${v.who} (${v.head}), from ${v.from}`).join('; ')}.`,
  ], fig: { kind: 'airport', rows: figRows, arrivals: arr.map((v) => ({ who: v.who, head: v.head, from: v.from, meet: v.meet })) } }] };
  const threads = [ref];
  for (const t of now) {
    const c = ctxOf(state, world, R, t);
    threads.push({ id: `yow-t-${t.id}-${t.week}`, title: `Departure: ${t.event}`, week: state.week, tags: [t.kind], by: t.fam === 'parl' ? SECRETARIAT : TRAVEL, trip: t.key, posts: [{ by: t.fam === 'parl' ? SECRETARIAT : TRAVEL, day: 0, time: '09:30', paras: [
      t.id === 'washington' ? `Somebody from Ottawa is on the Washington flight every week of the year, and with the dollar at ${fa.cad} American cents the hotel bill is noticed. If you go this week it is ${t.hours} hours of yours: ${t.fly} in the air there and back (${t.flight}, by way of Toronto), ${t.ground} on the ground. ${t.cost ? `Your own share is ${money(t.cost)}: ${t.paid}.` : `The cost is carried by ${t.paid}.`} The subject everyone there will raise with a Canadian is ${c.say}.` : `${t.event}. ${t.fam === 'parl' ? `The delegation is all-party, chosen by the whips, and there is a place on it if you want one; the whips pair every member who travels, so no vote is lost by going.` : t.fam === 'summit' ? 'The delegation list closes on Wednesday.' : t.fam === 'press' ? 'The desk will send you if you say you want to go.' : 'There is a place for you if you take it.'} It is ${t.hours} hours of your week: ${t.fly} flying there and back from Uplands (${t.flight}), ${t.ground} on the ground in ${t.place}. ${t.cost ? `Your own share is ${money(t.cost)}: ${t.paid}.` : `The cost is carried by ${t.paid}.`} What ${t.place} will want to talk about with a Canadian: ${c.say}.`,
      `How it works: you go, and at ${t.place} you make two choices. What you choose, and how well you carry it off, comes home with you: your standing, the press, the people you travelled with, and where the country stands on the file. It is told in full in the turn report.`,
    ] }] });
  }
  if (arr.length) threads.push({ id: `yow-arr-w${state.week}`, title: `Arrivals: ${arr.filter((v) => v.meet).map((v) => v.who.replace(/^(a|an|the) /, '')).join('; ') || 'this week\'s visitors'}`, week: state.week, by: PROTOCOL, arrivals: arr.filter((v) => v.meet).map((v) => ({ id: v.id, who: v.who, head: v.head, from: v.from, ask: v.ask, why: blocked(state, { id: `meet_${v.id}`, hours: 2 }) })), posts: arr.map((v, i) => ({ by: PROTOCOL, day: i, time: '10:00', paras: [`Arriving at Uplands from ${v.from}: ${v.who}, led by ${stopped(v.head)} They are in Ottawa to talk about ${v.ask}. ${v.meet ? 'Their program has two hours open for someone in your position: ask this office.' : 'Their program is closed to all but ministers and officials.'}`] })) });
  for (const l of [...A0.log].reverse().slice(0, 4)) threads.push({ id: `yow-log-${l.key.replace(/[^a-z0-9]/gi, '-')}`, title: `Back from ${l.place}: ${l.event}`, week: l.week, by: TOWER, posts: [{ by: { id: state.player.id }, day: 6, time: '21:00', paras: [l.text.replace(/ What moved:.*$/, '')] }] });
  return { id: 'airport', threads, trips: board, trip: tripView(state, world), went, actions: [], topic: null };
}
export function airportLines(state) {
  const A0 = inst(state).airport;
  if (!A0) return [];
  return A0.log.filter((l) => state.week - l.week <= 2).map((l) => `The player went abroad wk ${l.week}: ${l.event}; ${l.score >= 3 ? 'it went well' : l.score >= 1 ? 'it went well enough' : 'it did not come off'}`);
}
