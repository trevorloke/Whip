// Policy conventions (owner, 7 Dec): every party meets every two years, on its own calendar and in its own city.
// The numbers of the calendar, the bid, the floor and the vote on the leader live here; engine/conventions.js is the
// model and engine/convscene.js the three days as the player meets them.
const F = (o) => Object.freeze(o);

export const CYCLE = 104;                 // weeks between a party's conventions
export const SPACING = 4;                 // no two conventions within this many weeks of each other
export const DELEGATE_SHARE = 0.6;        // policy delegates as a share of a leadership convention's
export const SMALL_PARTY = 700;           // under this many delegates: three bids, a short order paper, a seven-member executive
/** Nominal first conventions (week of the game). The player's own party never takes the last slot. */
export const FIRST_SLOTS = F({ NDP: 25, SC: 46, LIB: 60, PC: 86 });
/** Milestones, in weeks before the convention. */
export const LEAD = F({ announce: 40, bids: 30, shortlist: 26, visit: 24, award: 20, call: 12, deadline: 6, order: 4, book: 2, follow: 12 });
export const HOURS = F({ day: 12, tv: 2, lobby: 4, bidTask: 3, visit: 6, organise: 4, pitch: 3, resolution: 3 });
/** A leadership race in the party puts the policy convention back to this many weeks after the leadership convention. */
export const AFTER_RACE = 26;
/** A general election puts back any convention from the call to eight weeks after polling day; it is held ten weeks after at the earliest. */
export const AFTER_ELECTION = F({ clear: 8, hold: 10 });

// The halls and hotels are those of the period. `hours` is the trip from Ottawa, door to door, one way.
export const CITIES = F([
  { id: 'stjohns', name: "St. John's", prov: 'NL', region: 'Atlantic', lang: 'en', hall: 'Memorial Stadium', cap: 4000, hotel: 'the Hotel Newfoundland', rooms: 700, hours: 6.5, paper: 'The Evening Telegram', road: 'the drive in from Torbay in the fog' },
  { id: 'halifax', name: 'Halifax', prov: 'NS', region: 'Atlantic', lang: 'en', hall: 'the Halifax Metro Centre', cap: 9000, hotel: 'the Hotel Nova Scotian', rooms: 1500, hours: 5, paper: 'The Chronicle-Herald', road: 'the long road in from the airport at Kelly Lake' },
  { id: 'charlottetown', name: 'Charlottetown', prov: 'PE', region: 'Atlantic', lang: 'en', hall: 'the Confederation Centre of the Arts', cap: 1100, hotel: 'the Hotel Charlottetown', rooms: 400, hours: 5.5, paper: 'The Guardian', road: 'the ferry timetable' },
  { id: 'moncton', name: 'Moncton', prov: 'NB', region: 'Atlantic', lang: 'bi', hall: 'the Moncton Coliseum', cap: 6500, hotel: 'the Hotel Beauséjour', rooms: 900, hours: 4.5, paper: 'The Moncton Times', road: 'the one daily flight that connects' },
  { id: 'quebec', name: 'Quebec City', prov: 'QC', region: 'Quebec', lang: 'fr', hall: 'the Centre municipal des congrès', cap: 5000, hotel: 'the Château Frontenac', rooms: 2500, hours: 3.5, paper: 'Le Soleil', road: 'the hill up from the station with the luggage' },
  { id: 'troisrivieres', name: 'Trois-Rivières', prov: 'QC', region: 'Quebec', lang: 'fr', hall: 'the Colisée de Trois-Rivières', cap: 3500, hotel: 'the Auberge des Gouverneurs', rooms: 450, hours: 4, paper: 'Le Nouvelliste', road: 'the two hours by bus from Dorval' },
  { id: 'sherbrooke', name: 'Sherbrooke', prov: 'QC', region: 'Quebec', lang: 'fr', hall: 'the Palais des sports', cap: 5000, hotel: 'the Hôtel Le Baron', rooms: 500, hours: 4.5, paper: 'La Tribune', road: 'the autoroute through the Townships' },
  { id: 'montreal', name: 'Montreal', prov: 'QC', region: 'Quebec', lang: 'bi', hall: 'the hall at Place Bonaventure', cap: 8000, hotel: 'the Queen Elizabeth Hotel', rooms: 6000, hours: 2.5, paper: 'The Gazette', road: 'the taxi line at Dorval' },
  { id: 'ottawa', name: 'Ottawa', prov: 'ON', region: 'Ontario', lang: 'bi', hall: 'the Ottawa Civic Centre', cap: 9500, hotel: 'the Château Laurier', rooms: 3500, hours: 0.5, paper: 'The Citizen', road: 'the Queensway at five o\'clock' },
  { id: 'toronto', name: 'Toronto', prov: 'ON', region: 'Ontario', lang: 'en', hall: 'the Canadian Room of the Royal York', cap: 3200, hotel: 'the Royal York Hotel', rooms: 8000, hours: 3, paper: 'the Toronto Star', road: 'the 427 from Malton' },
  { id: 'hamilton', name: 'Hamilton', prov: 'ON', region: 'Ontario', lang: 'en', hall: 'Hamilton Place', cap: 2200, hotel: 'the Royal Connaught Hotel', rooms: 900, hours: 4, paper: 'The Spectator', road: 'the bus down the Queen Elizabeth Way from Malton' },
  { id: 'london', name: 'London', prov: 'ON', region: 'Ontario', lang: 'en', hall: 'the London Gardens', cap: 5000, hotel: 'the Holiday Inn City Centre', rooms: 900, hours: 4, paper: 'The London Free Press', road: 'the 401 in a snow squall' },
  { id: 'sudbury', name: 'Sudbury', prov: 'ON', region: 'Ontario', lang: 'bi', hall: 'the Sudbury Arena', cap: 5000, hotel: 'the Sheraton-Caswell', rooms: 500, hours: 5.5, paper: 'The Sudbury Star', road: 'the connecting flight through Toronto' },
  { id: 'thunderbay', name: 'Thunder Bay', prov: 'ON', region: 'Ontario', lang: 'en', hall: 'the Fort William Gardens', cap: 4500, hotel: 'the Airlane Motor Hotel', rooms: 500, hours: 7, paper: 'The Chronicle-Journal', road: 'the two flights and the lake wind' },
  { id: 'winnipeg', name: 'Winnipeg', prov: 'MB', region: 'Prairies', lang: 'en', hall: 'the Winnipeg Convention Centre', cap: 6000, hotel: 'the Hotel Fort Garry', rooms: 2800, hours: 5.5, paper: 'the Winnipeg Free Press', road: 'Portage Avenue in a prairie winter' },
  { id: 'regina', name: 'Regina', prov: 'SK', region: 'Prairies', lang: 'en', hall: 'the Saskatchewan Centre of the Arts', cap: 2000, hotel: 'the Hotel Saskatchewan', rooms: 1100, hours: 6.5, paper: 'The Leader-Post', road: 'the change of planes in Winnipeg' },
  { id: 'saskatoon', name: 'Saskatoon', prov: 'SK', region: 'Prairies', lang: 'en', hall: 'the Centennial Auditorium', cap: 2000, hotel: 'the Bessborough', rooms: 1100, hours: 6.5, paper: 'The StarPhoenix', road: 'the change of planes in Winnipeg' },
  { id: 'calgary', name: 'Calgary', prov: 'AB', region: 'Prairies', lang: 'en', hall: 'the Calgary Convention Centre', cap: 4000, hotel: 'the Palliser', rooms: 3000, hours: 7, paper: 'the Calgary Herald', road: 'hotel rooms in Stampede country at oil-boom prices' },
  { id: 'edmonton', name: 'Edmonton', prov: 'AB', region: 'Prairies', lang: 'en', hall: 'the Northlands Coliseum', cap: 9000, hotel: 'the Hotel Macdonald', rooms: 2800, hours: 7, paper: 'The Edmonton Journal', road: 'the forty minutes in from the International' },
  { id: 'vancouver', name: 'Vancouver', prov: 'BC', region: 'BC', lang: 'en', hall: 'the Pacific Coliseum', cap: 9000, hotel: 'the Hotel Vancouver', rooms: 5000, hours: 8, paper: 'The Vancouver Sun', road: 'the fare for every delegate east of the Rockies' },
  { id: 'victoria', name: 'Victoria', prov: 'BC', region: 'BC', lang: 'en', hall: 'the Memorial Arena', cap: 5000, hotel: 'the Empress', rooms: 1500, hours: 9.5, paper: 'The Daily Colonist', road: 'the ferry from Tsawwassen after the flight' },
]);
export const CITY_BY_ID = F(Object.fromEntries(CITIES.map((c) => [c.id, c])));
export const REGIONS = F(['Atlantic', 'Quebec', 'Ontario', 'Prairies', 'BC']);
/** The share of a convention's delegates each region sends, before the host region's bonus (ridings, roughly). */
export const REGION_SHARE = F({ Atlantic: 0.115, Quebec: 0.265, Ontario: 0.335, Prairies: 0.175, BC: 0.11 });

/** The bid, scored out of 90 (plus the noise of a committee): how well it fits, the money, the politics, the pitch, the local machine. */
export const BID = F({
  fit: 20, money: 15, politics: 30, pitch: 15, machine: 10,
  guaranteePerDelegate: 60, mustWin: 14, mustWinGap: 15, granted: 6, language: 4, leaderHome: 4, leaderHomeWeak: -3,
  sameRegion: -8, runnerUp: 4, shortlistNoise: 4, visitNoise: 5,
  pitchBand: { triumph: 15, success: 12, desk: 9, muddle: 6, flop: 3, backfire: 2 },
  member: { region: 2.5, tipLoyal: 1.5, tipNot: -1, lobbyMax: 2.5, trade: 3, noise: 1 },
});

/** The floor: members and caucus are counted apart; the player's part on one resolution is capped. */
export const FLOOR = F({
  base: 50, lean: 12, leader: 6, caucusLean: 12, caucusLeader: 10, memberNoise: 4, caucusNoise: 5, caucusShare: 0.12,
  playerCap: 12, speech: { triumph: 5, success: 3.5, desk: 2, muddle: 0.5, flop: -1.5, backfire: -3 }, organise: [1, 2.5], bind: 60, twoThirds: 66.7,
  workshopSurvive: 0.75,
});

/** The vote on the leader. Approval = base + terms + noise; above `softAt` the excess counts at `soft`. */
export const VOTE = F({
  base: 70, noise: 5.5, softAt: 85, soft: 0.4, min: 12, max: 97,
  out: 50, safe: 70,                     // 50 per cent or less: out. Under 70: likely to resign. 70 or more: safe.
  polls: { k: 40, floorVote: 8, lo: -10, hi: 8, leading: 3, govTrailing: -3, trailBy: 5 },
  election: { wonGov: 5, gained: 3, lost: -4, lostGov: -8, fadeWeeks: 104, seed1979: { PC: 5, LIB: -8, NDP: 3, SC: -4 } },
  caucus: { mid: 64, per: 4, lo: -5, hi: 4, shocksPer: 4, shocksMax: 6, byLoss: 1.5, byMax: 4.5 },
  floor: { win: 1.5, winMax: 4, loss: -2.5, lossMax: -8, ignored: -2, ignoredMax: -6 },
  org: { discontentFrom: 35, per: 10, max: 4, weak: 2, weakBelow: 50, leaderOrg: 33 },
  tenure: { honeymoon: 8, honeymoonWeeks: 52, staleAfterYears: 6, stalePer2Years: -1, staleMax: -4 },
  homeCrowd: 1.5,
  // the long run (batch 9): a leader who keeps losing, a party long out of office, a leader getting old
  losses: { from: 2, per: -4, max: -12 }, wilderness: { afterYears: 4, perYear: -0.8, max: -6 }, age: { from: 64, perYear: -0.7, max: -7 },
  speech: { triumph: 6, success: 3, desk: 0, muddle: -3, flop: -6, backfire: -6, unheard: -4 },
  stance: { embrace: { add: 1, floor: 0.5, mult: 1 }, finesse: { add: 0, floor: 1, mult: 0.75 }, defy: { add: 0, floor: 1.5, mult: 1.5 } },
  playerCap: 8, playerCapSenior: 10, quiet: 0.6, exposure: 0.15,
  resign: { at50: 0.95, per: 0.02, pm: -0.15, newLeader: -0.10, electionSoon: -0.10, temperament: 0.10, min: 0.5, max: 0.97, tonight: 0.6, rerun: 0.3, rerunFrom: 60, safeCause: 0.03 },
  stay: { security: -25, shocks: 10, cohesion: -4, carry: -3, forced: 0.5 },
  safeFx: { securityBase: 60, per: 1.2, securityMax: 95, shocks: -10, cohesion: 3, cohesionBig: 5, bigAt: 85 },
  turnout: [0.88, 0.96],
});
/** 1979: when each leader took the job, as a week of the game (negative: before it began). */
export const LEADER_SINCE_1979 = F({ PC: -172, LIB: -582, NDP: -204, SC: -9 });

// ------------------------------------------------------------------------------------------------ the files
// Each file has two poles. `a` is the interventionist, federal or nationalist answer; `b` the market, provincial or
// continental one. `side` says where each 1979 party's line stands (a party not listed is placed by its ideology
// on `axis`). `whyA` and `whyB` finish the sentence "because ...".
export const POLES = F({
  embassy: { axis: 'continental', side: { PC: 'b', LIB: 'a', NDP: 'a', SC: 'a' }, a: 'leave the embassy in Tel Aviv and say so plainly', b: 'honour the pledge and move the embassy to Jerusalem', whyA: 'a promise made at one rally is costing contracts in every province', whyB: 'a party that drops its word under a trade threat will be threatened again' },
  boat_people: { axis: 'social', side: { PC: 'a', LIB: 'a', NDP: 'a', SC: 'b' }, a: 'raise the refugee target and match every church sponsorship with a government one', b: 'hold the refugee intake to what the settlement agencies and the job market can absorb', whyA: 'the church basements have already done more than the government asked of them', whyB: 'a welcome that outruns the jobs and the housing turns sour, and the newcomers pay for it' },
  petro_can: { axis: 'econ', a: 'keep Petro-Canada whole and in public hands', b: 'sell Petro-Canada\'s commercial assets to Canadians and get Ottawa out of the oil business', whyA: 'it is the one window this country has on its own oil industry', whyB: 'a government that drills for oil will neither drill well nor govern well' },
  mortgage_deductibility: { axis: 'econ', a: 'replace the mortgage interest credit with help aimed at renters and first-time buyers', b: 'bring in the mortgage interest and property tax credit in full, on the timetable promised', whyA: 'the credit gives most to those with the biggest houses and nothing to anyone who rents', whyB: 'it was promised on every doorstep and families have budgeted for it' },
  oil_pricing: { axis: 'energy', a: 'hold the domestic oil price well below the world price with a made-in-Canada price', b: 'move the wellhead price toward the world price by agreement with the producing provinces', whyA: 'cheap energy is the one advantage a factory in this country has', whyB: 'the resource belongs to the provinces and cheap oil is oil that gets wasted' },
  gas_tax: { axis: 'econ', a: 'scrap the 18-cent excise on gasoline', b: 'keep the excise on gasoline and put every cent of it against the deficit and conservation', whyA: 'it falls hardest on the people who have to drive to work', whyB: 'a deficit is a tax too, and it is paid by people who are not old enough to vote' },
  referendum: { axis: 'quebec', side: { PC: 'b', LIB: 'a', NDP: 'a', SC: 'b' }, a: 'campaign for the No in Quebec with every member and every dollar the party has', b: 'leave the referendum to Quebecers and promise a renewed federalism whatever the answer', whyA: 'a country that will not argue for itself has already conceded the argument', whyB: 'every federal politician who lectures Quebec is worth ten thousand votes to the Yes' },
  inflation_rates: { axis: 'econ', a: 'direct the Bank of Canada to bring interest rates down, and shield mortgages and small-business loans meanwhile', b: 'back the Bank of Canada against inflation, whatever the rate', whyA: 'nobody ever lost a house to inflation as fast as they are losing them to the prime rate', whyB: 'a politician who sets the bank rate sets it for the next election' },
  freedom_of_information: { axis: 'econ', side: { PC: 'a', LIB: 'a', NDP: 'a', SC: 'a' }, a: 'pass a freedom of information act with an independent commissioner and an appeal to the courts', b: 'narrow the access bill so that cabinet papers and advice to ministers stay closed', whyA: 'every government is for open government until the day it is sworn in', whyB: 'officials who expect to read their advice in the newspaper will stop writing it down' },
  unemployment: { axis: 'econ', a: 'a direct job-creation program aimed at the regions and at the young', b: 'create jobs through tax relief for the businesses that do the hiring, not through make-work', whyA: 'a twenty-year-old cannot eat an investment climate', whyB: 'a make-work job ends the day the grant does' },
  fisheries: { axis: 'fed', a: 'keep the fishery under federal management, with quotas set for the inshore boats first', b: 'give the Atlantic provinces a real share in managing the fishery and its licences', whyA: 'fish do not stop at provincial boundaries and neither do the foreign trawlers', whyB: 'the people who live beside the water have managed it longer than the department has existed' },
  west_alienation: { axis: 'fed', a: 'answer the West with seats at the cabinet table and federal investment, not constitutional change', b: 'an elected Senate and provincial control of resources, written into the constitution', whyA: 'the West wants in, and a seat at the table is worth more than a clause', whyB: 'the West has been promised attention by every government since the railway' },
  constitution: { axis: 'fed', a: 'bring the constitution home with a charter of rights, with or without every province', b: 'no patriation without the agreement of the provinces', whyA: 'fifty years of federal-provincial conferences have produced fifty communiqués', whyB: 'a constitution imposed on half the country is a quarrel with a seal on it' },
  auto_industry: { axis: 'continental', a: 'content rules and quotas on imported cars until the layoffs stop', b: 'keep the border open and help the plants retool instead of putting up walls', whyA: 'every car that comes off a boat is a shift that does not go in at Oshawa or Windsor', whyB: 'the Auto Pact is a wall with a door in it, and we live on the other side of the door' },
  acid_rain: { axis: 'econ', a: 'binding limits on sulphur emissions at home now, before asking the Americans for anything', b: 'press for a treaty with the United States first, and give the smelters time and help to comply', whyA: 'we cannot ask Ohio to clean up what Sudbury and Noranda still put in the air', whyB: 'a smelter that closes cleans nothing and employs no one' },
  energy_security: { axis: 'energy', a: 'a national energy policy: Canadian ownership, a federal share of the revenue and self-sufficiency by 1990', b: 'leave energy development to the provinces and the industry, and get the megaprojects built', whyA: 'an oil industry owned abroad will plan for somebody else\'s winter', whyB: 'the rigs are already leaving for Texas, and they do not come back for a speech' },
  farm_debt: { axis: 'econ', a: 'a moratorium on farm foreclosures and fixed-rate loans through the Farm Credit Corporation', b: 'relief through lower input taxes and better prices, not a moratorium the banks will answer by refusing every loan', whyA: 'a farm sold at auction is not farmed again by that family', whyB: 'no banker lends to a man he is forbidden to collect from' },
  recession: { axis: 'econ', a: 'an emergency public works and housing program, paid for now and argued about later', b: 'hold the line on spending and let lower rates and lower taxes bring the recovery', whyA: 'men are idle, the work is needed and the machines are parked', whyB: 'governments spent their way into this and cannot spend their way out' },
  deficit: { axis: 'econ', a: 'protect social programs first and close the deficit with a minimum tax on high incomes', b: 'a firm timetable to cut the deficit, starting with the government\'s own spending', whyA: 'the deficit was not run up by pensioners and it will not be paid down by them', whyB: 'a third of every tax dollar will soon go to interest, and interest builds nothing' },
  crow_rate: { axis: 'econ', a: 'keep the Crow rate in statute, with no change to what the farmer pays', b: 'replace the Crow with payments to producers and let the railways be paid what it costs to move grain', whyA: 'the Crow was the price of Confederation on the Prairies, and it was paid in full', whyB: 'the branch lines are rotting under a rate that pays nobody to fix them' },
  wage_restraint: { axis: 'econ', a: 'oppose wage controls and restore free collective bargaining in the public service', b: 'hold public-sector settlements to six and five per cent until inflation breaks', whyA: 'controls hold the wages they can see and miss the prices they cannot', whyB: 'the government cannot ask the country for restraint and sign for twelve per cent itself' },
  pensions: { axis: 'econ', a: 'raise the Canada Pension Plan and the supplement, and bring homemakers into the plan', b: 'fix private pensions with portability and vesting before touching the public plan', whyA: 'half the widows in this country live on less than the poverty line', whyB: 'a pension promise made with the next generation\'s payroll is not a promise, it is a bill' },
  cruise: { axis: 'continental', a: 'refuse the testing of the cruise missile over Canadian territory', b: 'honour the alliance and allow the cruise tests', whyA: 'this country gave up nuclear weapons and should not lend out its sky for someone else\'s', whyB: 'an ally who takes the shelter and refuses the chores is not an ally for long' },
  medicare: { axis: 'econ', a: 'ban extra billing and hospital user fees, and withhold transfers from any province that allows them', b: 'leave the delivery of health care to the provinces and negotiate, do not penalize', whyA: 'a fee at the door of the doctor\'s office is a means test with a stethoscope', whyB: 'Ottawa cut its share of the cost and now proposes to fine the provinces for coping' },
});
/** Files that are always open, for the years after the dated ones run out. */
export const EVERGREEN = F([
  { id: 'ev_housing', title: 'Housing', noun: 'housing', axis: 'econ', regionWeights: { Ontario: 1.2, BC: 1.2 }, a: 'a federal housing program: co-operatives, rental starts and a ceiling on mortgage renewals', b: 'leave housing to the market and the provinces, and take the federal sales tax off building materials', whyA: 'a generation is being told it will rent for life from a generation that bought for a song', whyB: 'every housing program Ottawa has run built fewer houses than its press releases' },
  { id: 'ev_trade', title: 'Trade and foreign ownership', noun: 'foreign ownership', axis: 'continental', regionWeights: { Ontario: 1.3 }, a: 'a Canadian ownership test for foreign takeovers, with a review agency that can say no', b: 'seek freer trade with the United States, sector by sector', whyA: 'a branch plant is the first thing closed and the last thing consulted', whyB: 'a market of twenty-four million cannot keep its factories busy by itself' },
  { id: 'ev_defence', title: 'Defence', noun: 'defence spending', axis: 'continental', regionWeights: { Atlantic: 1.2 }, a: 'hold defence spending and put peacekeeping first', b: 'raise defence spending by three per cent a year in real terms and re-equip the forces', whyA: 'the blue beret has done more for this country\'s name than any squadron', whyB: 'our sailors are going to sea in ships older than they are' },
  { id: 'ev_daycare', title: 'Child care', noun: 'child care', axis: 'social', regionWeights: { Ontario: 1.1, Quebec: 1.1 }, a: 'a national child care program, cost-shared with the provinces', b: 'a child care tax credit paid to parents, not a program run from Ottawa', whyA: 'half the mothers of young children are in the work force and the other half were not asked', whyB: 'a family knows who should mind its children better than a department does' },
  { id: 'ev_senate', title: 'The Senate', noun: 'Senate reform', axis: 'fed', regionWeights: { Prairies: 1.4, BC: 1.2, Atlantic: 1.1 }, a: 'abolish the Senate', b: 'an elected Senate with equal seats for every province', whyA: 'no one has yet explained what it is for, least of all the people in it', whyB: 'the small provinces need one chamber where numbers are not everything' },
  { id: 'ev_bilingual', title: 'Official languages', noun: 'official bilingualism', axis: 'fed', regionWeights: { Quebec: 1.4, Prairies: 1.1 }, a: 'extend federal services in both official languages wherever numbers warrant', b: 'review the cost of official bilingualism and leave the language of work to the provinces', whyA: 'a citizen should not need an interpreter to talk to his own government', whyB: 'a policy can be right in Ottawa and still be resented in Red Deer' },
  { id: 'ev_regional', title: 'Regional development', noun: 'regional development', axis: 'econ', regionWeights: { Atlantic: 1.5, Quebec: 1.1 }, a: 'a regional development fund with its offices and its decisions in the regions', b: 'end grants to industry and cut taxes in the slow-growth regions instead', whyA: 'the market left to itself has been moving our young people west for a century', whyB: 'the grants built factories that closed the year the grants ran out' },
  { id: 'ev_native', title: 'Aboriginal rights', noun: 'aboriginal rights', axis: 'social', regionWeights: { Prairies: 1.2, BC: 1.3 }, a: 'entrench aboriginal and treaty rights and settle the land claims', b: 'settle land claims one at a time by negotiation, without constitutional change', whyA: 'the treaties were signed by the Crown, and the Crown has been late for a hundred years', whyB: 'a clause nobody can define will be defined by the courts, at length' },
  { id: 'ev_tax', title: 'Tax reform', noun: 'the tax system', axis: 'econ', regionWeights: { Ontario: 1.1 }, a: 'a minimum tax on high incomes and an end to the shelters', b: 'lower and flatter income tax rates, paid for by ending subsidies to business', whyA: 'there are men in this country with accountants instead of tax bills', whyB: 'a tax form nobody can read is paid most faithfully by the people who cannot afford advice' },
  { id: 'ev_environment', title: 'The environment', noun: 'environmental assessment', axis: 'econ', regionWeights: { BC: 1.3, Ontario: 1.1 }, a: 'an environmental assessment law with teeth for every federal project', b: 'environmental standards set with industry and the provinces, project by project', whyA: 'a river does not care which level of government forgot to look', whyB: 'a project studied for ten years is a project built somewhere else' },
  { id: 'ev_nuclear', title: 'Nuclear weapons', noun: 'nuclear weapons', axis: 'continental', regionWeights: { BC: 1.2 }, a: 'declare Canada a nuclear-weapons-free zone', b: 'stay in NATO and NORAD with every obligation they carry', whyA: 'somebody has to be the first country to mean it', whyB: 'a free zone is defended by the alliance it refuses to help' },
  { id: 'ev_crown', title: 'Crown corporations', noun: 'the Crown corporations', axis: 'econ', regionWeights: { Prairies: 1.1 }, a: 'keep the Crown corporations and use them as instruments of national policy', b: 'sell the Crown corporations that compete with private business', whyA: 'the railway, the airline and the broadcaster were not accidents, they were how the country was built', whyB: 'a company that cannot go broke will never learn to count' },
]);
/** Ways a wing hardens a resolution beyond what the leadership would write. */
export const HARDEN = F(['and to make it a condition of the party\'s support for any budget', 'in law, within the first session of the next Parliament', 'with no exemptions and no phasing in', 'and to say so in the first paragraph of the next platform', 'and to instruct the caucus to vote accordingly']);
/** Resolutions about the party itself. `leader`: where the leader's office stands (−1 against, +1 for). */
export const PARTY_RES = F([
  { id: 'c_omov', title: 'One member, one vote', text: 'choose the leader by one member, one vote, in place of the delegated convention', leader: -1, member: 0.4, caucus: -0.5, why: 'the delegates in this room were chosen by forty people in a church hall, and we call it democracy', against: 'a mail ballot elects the best-known name; a convention can look a candidate in the eye' },
  { id: 'c_binding', title: 'Policy binding on caucus', text: 'make policy passed by this convention binding on the caucus and on the next platform', leader: -1, member: 0.6, caucus: -0.9, why: 'we pass resolutions on Sunday that are forgotten in caucus on Wednesday', against: 'no member can promise a vote in the House three years before the bill is written' },
  { id: 'c_youth', title: 'Youth delegates', text: 'guarantee the youth wing one delegate in five from every riding', leader: 0, member: 0.1, caucus: 0.1, why: 'the average age of this floor is a problem that arithmetic will solve for us if we do not', against: 'a riding with six young members should not send them all and leave its canvassers at home' },
  { id: 'c_nominations', title: 'Open nominations', text: 'open nominations in every riding: no candidate appointed or protected by the leader', leader: -1, member: 0.5, caucus: -0.4, why: 'a riding association that cannot choose its candidate is a fund-raising committee', against: 'a leader who cannot place one strong candidate cannot build a cabinet' },
  { id: 'c_money', title: 'Riding share of funds', text: 'leave half of every dollar raised in a riding with the riding association', leader: -1, member: 0.7, caucus: 0.2, why: 'headquarters sends us envelopes and keeps what comes back in them', against: 'a national campaign is paid for nationally, or it is not paid for' },
  { id: 'c_women', title: 'Women on the executive', text: 'elect equal numbers of women and men to the national executive', leader: 0, member: 0.2, caucus: 0, why: 'women lick the envelopes in this party and men sign the letters', against: 'the executive should be elected by this floor, not designed by a formula' },
  { id: 'c_quebec', title: 'A Quebec wing', text: 'create a Quebec wing with its own executive, its own organisers and its own annex to the platform', leader: 0, member: -0.1, caucus: 0.1, why: 'we will not win in Quebec with pamphlets translated in Ottawa', against: 'two platforms are two parties, and the other side will read both aloud' },
  { id: 'c_donors', title: 'Publishing donors', text: 'publish every donation over one hundred dollars, from a company, a union or a person', leader: 0, member: 0.5, caucus: -0.2, why: 'the public assumes the worst about our money, and we have never given it a reason not to', against: 'half our donors give on condition their employer never learns of it' },
  { id: 'c_president', title: 'Electing the president', text: 'elect the party president by the whole convention, not by the executive', leader: -1, member: 0.4, caucus: 0, why: 'the president should answer to this floor and not to the leader\'s office', against: 'a president elected against the leader is a second leader, and we have trouble enough with one' },
  { id: 'c_caucus', title: 'Consulting caucus', text: 'require the leader to consult caucus before the party\'s position on any confidence vote is announced', leader: -1, member: 0.3, caucus: 0.8, why: 'members learned our position on the budget from the radio in the car', against: 'the House does not wait for a caucus meeting, and the other side will not either' },
]);
/** The party's own troubles. `when(t)` reads the facts of the game (t: {lostElection, lostGov, sleaze, byLosses, discontent, inGov, govDefeats}). */
export const TROUBLE_RES = F([
  { id: 't_postmortem', title: 'The election defeat', text: 'strike a commission on the last election, reporting to the membership and not to the leader\'s office', kind: 'rebuke', leader: -1, member: 0.6, caucus: 0.1, when: (t) => t.lostElection, why: 'we lost {lostSeats} seats and the only people not asked why are the people who knocked on the doors', against: 'a party that spends a year examining its defeat spends that year losing the next one' },
  { id: 't_ethics', title: 'A code of conduct', text: 'adopt a code of conduct for members, candidates and their staff, with the party president as its keeper', kind: 'policy', leader: 0, member: 0.5, caucus: -0.3, when: (t) => t.sleaze > 1.5, why: 'we have spent this year explaining things that should never have needed explaining', against: 'a code will not stop one bad decision, and it will be quoted against every good one' },
  { id: 't_byelections', title: 'By-elections', text: 'set up a standing by-election fund, and put an organiser into every vacant riding within a week of the vacancy', kind: 'policy', leader: 1, member: 0.5, caucus: 0.5, when: (t) => t.byLosses > 0, why: 'we lost {byName} because the other side had an office open before we had a candidate', against: 'money held for by-elections is money not spent where the general election will be decided' },
  { id: 't_office', title: 'The leader\'s office', text: 'have appointments to the leader\'s office and the choice of campaign chairmen reported to the national executive', kind: 'rebuke', leader: -1, member: 0.3, caucus: 0.5, when: (t) => t.discontent > 40, why: 'this party is being run by six people none of us elected and most of us have never met', against: 'a leader is entitled to choose who answers the leader\'s telephone' },
  { id: 't_cabinet', title: 'The government\'s course', text: 'record this convention\'s regret at the government\'s handling of {noun} and ask the cabinet to think again', kind: 'rebuke', leader: -1, member: 0.2, caucus: -0.6, when: (t) => t.inGov && (t.govDefeats > 0 || t.pollGap < -3), why: 'we were elected to change the government, and the government has changed us', against: 'the cameras at the back of this hall are waiting for exactly this headline' },
]);
/** Who sponsors resolutions, and how the membership and the caucus lean when that wing brings one. */
export const WINGS = F({
  riding: { label: 'riding association', member: 0.2, caucus: 0, weight: 1 },
  caucus: { label: 'the caucus committee', member: -0.1, caucus: 0.7, weight: 1.6 },
  youth: { label: 'the youth wing', member: 0.1, caucus: -0.4, weight: 0.9 },
  women: { label: 'the women\'s commission', member: 0.2, caucus: 0, weight: 1 },
  quebec: { label: 'the Quebec wing', member: 0, caucus: 0.1, weight: 1.1 },
  labour: { label: 'the affiliated unions', member: 0.3, caucus: 0.1, weight: 1.5 },
  executive: { label: 'the national executive', member: 0.1, caucus: 0.4, weight: 1.8 },
  player: { label: 'you', member: 0, caucus: 0, weight: 1.2 },
});
/** Parties whose constitution gives affiliated unions a bloc of delegates. */
export const LABOUR_PARTIES = F(['NDP']);
export const WORKSHOPS = F({ economy: 'The economy and jobs', energy: 'Energy and resources', nation: 'The federation and the constitution', social: 'Social policy', world: 'Canada in the world', party: 'The party and its constitution' });
export const TOPIC_ROOM = F({ economy: 'economy', energy: 'energy', unity: 'nation', west: 'nation', atlantic: 'economy', social: 'social', world: 'world', house: 'party' });
