// Fixture view models for the gallery and tests (ARCH §8.2 shapes plus the forum shapes in forum.js).
// Real people appear only in neutral, documented roles of 1979. Event facts used here are tagged:
// the Crosbie budget of 11 Dec 1979 with its 18-cent excise tax on gasoline, and its defeat on 13 Dec 1979
// by 139 to 133 on Bob Rae's subamendment [firm]. Quotes attributed to real people are invented placeholders
// for layout only and are marked as such where they appear; the game never presents them as history.

const W = (id, name, party, role, extra = {}) => ({ id, name, kind: id.startsWith('npc_') ? 'real' : id.startsWith('pc_') ? 'player' : id.startsWith('gen_') ? 'generated' : 'fictional', party, role, real: id.startsWith('npc_'), gender: 'm', born: null, look: null, ...extra });

export const PLAYER_LOOK = { v: 1, skin: 1, face: 'oval', jaw: 0.2, chin: 0.2, cheeks: 0.4, hair: 'feathered', hairColor: 'brown', hairVolume: 0.7, sideburns: 1, glasses: 'aviator', outfit: 'suit', outfitColor: 'brown', tie: 'wide', tieColor: 'rust', lapels: 'wide', collar: 'wide', age: 36, exaggerate: 0.4, signature: 'hair', eyes: 'bright', mouth: 'grin' };

export const CAST = {
  player: W('pc_0', 'Alex Morrow', 'PC', 'PC backbench · Peterborough', { kind: 'player', real: false, born: 1943, look: PLAYER_LOOK, ridingName: 'Peterborough, Ont.' }),
  clark: W('npc_joe_clark', 'Joe Clark', 'PC', 'Prime Minister', { born: 1939, ridingName: 'Yellowhead, Alta.' }),
  trudeau: W('npc_pierre_trudeau', 'Pierre Trudeau', 'LIB', 'Leader of the Opposition', { born: 1919, ridingName: 'Mount Royal, Que.' }),
  broadbent: W('npc_ed_broadbent', 'Ed Broadbent', 'NDP', 'Leader, New Democratic Party', { born: 1936, ridingName: 'Oshawa, Ont.' }),
  roy: W('npc_fabien_roy', 'Fabien Roy', 'SC', 'Leader, Social Credit', { born: 1928, ridingName: 'Beauce, Que.' }),
  crosbie: W('npc_john_crosbie', 'John Crosbie', 'PC', 'Minister of Finance', { born: 1931, ridingName: "St. John's West, Nfld." }),
  flora: W('npc_flora_macdonald', 'Flora MacDonald', 'PC', 'Secretary of State for External Affairs', { gender: 'f', born: 1926, ridingName: 'Kingston and the Islands, Ont.' }),
  knowles: W('npc_stanley_knowles', 'Stanley Knowles', 'NDP', 'NDP House Leader', { born: 1908, ridingName: 'Winnipeg North Centre, Man.' }),
  jerome: W('npc_james_jerome', 'James Jerome', 'LIB', 'Speaker of the House', { born: 1933, ridingName: 'Sudbury, Ont.', title: 'Mr. Speaker' }),
  rae: W('npc_bob_rae', 'Bob Rae', 'NDP', 'NDP Finance critic', { born: 1948, ridingName: 'Broadview—Greenwood, Ont.' }),
  maceachen: W('npc_allan_maceachen', 'Allan MacEachen', 'LIB', 'Opposition House Leader', { born: 1921 }),
  nielsen: W('npc_erik_nielsen', 'Erik Nielsen', 'PC', 'Minister of Public Works', { born: 1924, ridingName: 'Yukon' }),
  baker: W('npc_walter_baker', 'Walter Baker', 'PC', 'Government House Leader', { born: 1930 }),
  sauve: W('npc_jeanne_sauve', 'Jeanne Sauvé', 'LIB', 'Liberal MP', { gender: 'f', born: 1922 }),
  jewett: W('npc_pauline_jewett', 'Pauline Jewett', 'NDP', 'NDP MP', { gender: 'f', born: 1922 }),
  chretien: W('npc_jean_chretien', 'Jean Chrétien', 'LIB', 'Liberal MP', { born: 1934 }),
  diefenbaker: W('npc_john_diefenbaker', 'John Diefenbaker', 'PC', 'MP for Prince Albert', { born: 1895 }),
  // fictional press and back rooms (data/npcs-fictional.json)
  fennimore: W('fic_murray_fennimore', 'Murray Fennimore', null, 'The Globe and Mail', { born: 1926 }),
  vachon: W('fic_claudette_vachon', 'Claudette Vachon', null, 'Le Devoir', { gender: 'f', born: 1944 }),
  thibodeau: W('fic_gilles_thibodeau', 'Gilles Thibodeau', null, 'Le Journal de Montréal', { born: 1941 }),
  tolliver: W('fic_bev_tolliver', 'Bev Tolliver', null, 'CBC · The National', { gender: 'f', born: 1947 }),
  rennick: W('fic_gordon_rennick', 'Gordon Rennick', null, 'Anchor, The National', { born: 1929 }),
  garneau: W('fic_phil_garneau', 'Phil Garneau', null, 'Gallery Gossip, The Ottawa Journal', { born: 1931 }),
  banfield: W('fic_rusty_banfield', 'Rusty Banfield', null, 'Columnist, Toronto Sun', { born: 1935 }),
  kostecki: W('fic_anne_marie_kostecki', 'Anne-Marie Kostecki', null, 'Toronto Sun', { gender: 'f', born: 1950 }),
  whip: W('fic_ontario_deputy_whip', 'Harold Breen', 'PC', 'Deputy whip (Ontario)', { born: 1930 }),
  whitcombe: W('fic_nora_whitcombe', 'Nora Whitcombe', null, 'PMO, issues desk', { gender: 'f', born: 1949 }),
  halloran: W('fic_bryce_halloran', 'Bryce Halloran', null, 'Government relations', { born: 1940 }),
  host: W('gen_0412', 'Dale McKinnon', null, 'Host, Morning open line', { born: 1937 }),
  constituent: W('gen_0907', 'Edna Pilkey', null, 'Constituent, Lakefield', { gender: 'f', born: 1921 }),
};
const C = CAST;
CAST.trudeau.regard = { label: 'Cold', range: null, band5: 1 };
CAST.broadbent.regard = { label: 'Neutral', range: [1, 3], band5: 2 };
CAST.whip.regard = { label: 'Warm', range: null, band5: 3 };
CAST.fennimore.regard = { label: 'Neutral', range: null, band5: 2 };

export const OUTLETS = {
  ledger: { id: 'O-ledger', name: 'The Globe and Mail', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', lang: 'en', motto: 'Without fear, without favour', city: 'Toronto' },
  capjournal: { id: 'O-capjournal', name: 'The Ottawa Journal', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', lang: 'en', motto: "Ottawa's newspaper since 1885", city: 'Ottawa' },
  courier: { id: 'O-courier', name: 'Toronto Sun', kind: 'tabloid', mastheadStyle: 'tabloid', lang: 'en', motto: '', city: 'Toronto' },
  boussole: { id: 'O-reveil', name: 'Le Devoir', kind: 'broadsheet', mastheadStyle: 'french_daily', lang: 'fr', motto: 'Le Nord, toujours', city: 'Montréal' },
  chinook: { id: 'O-chinook', name: 'Calgary Herald', kind: 'broadsheet', mastheadStyle: 'broadsheet_modern', lang: 'en', motto: 'The West wants in', city: 'Calgary' },
  beacon: { id: 'O-beacon', name: 'The Chronicle-Herald', kind: 'broadsheet', mastheadStyle: 'broadsheet_classic', lang: 'en', motto: 'A light on the Maritimes', city: 'Halifax' },
  weekly: { id: 'O-kawartha', name: 'The Kawartha Examiner', kind: 'weekly', mastheadStyle: 'weekly_local', lang: 'en', motto: 'Serving Peterborough County', city: 'Peterborough' },
  hebdo: { id: 'O-hebdo', name: "L'Écho de la Beauce", kind: 'weekly', mastheadStyle: 'hebdo_local', lang: 'fr', motto: 'Hebdo régional', city: 'Saint-Georges' },
  wire: { id: 'O-cws', name: 'The Canadian Press', kind: 'wire', mastheadStyle: 'wire_telex', lang: 'en', motto: '', city: 'Ottawa' },
  monthly: { id: 'O-monthly', name: "Maclean's", kind: 'magazine', mastheadStyle: 'monthly_magazine', lang: 'en', motto: 'Affairs of the nation', city: 'Toronto' },
  shopfloor: { id: 'O-labourvoice', name: 'The union weekly', kind: 'union', mastheadStyle: 'union_weekly', lang: 'en', motto: 'An injury to one is an injury to all', city: 'Hamilton' },
  tv: { id: 'O-nightly', name: 'CBC Television', kind: 'tv', mastheadStyle: 'tv_bulletin', lang: 'en', motto: 'The National', city: 'Toronto' },
  radio: { id: 'O-ckot', name: 'Peterborough AM radio', kind: 'radio', mastheadStyle: 'radio_open_line', lang: 'en', motto: 'Morning open line', city: 'Peterborough' },
};

export const POLL = {
  kind: 'aggregate', pollster: 'Polling average', published: '1979-12-08',
  series: [
    { date: '1979-06-02', PC: 36, LIB: 40, NDP: 18, OTH: 6, band: { PC: [33, 39], LIB: [37, 43], NDP: [16, 20] } },
    { date: '1979-07-14', PC: 35, LIB: 41, NDP: 18, OTH: 6, band: { PC: [32, 38], LIB: [38, 44], NDP: [16, 20] } },
    { date: '1979-08-25', PC: 33, LIB: 42, NDP: 19, OTH: 6, band: { PC: [30, 36], LIB: [39, 45], NDP: [17, 21] } },
    { date: '1979-10-06', PC: 31, LIB: 44, NDP: 19, OTH: 6, band: { PC: [28, 34], LIB: [41, 47], NDP: [17, 22] } },
    { date: '1979-11-10', PC: 28, LIB: 47, NDP: 20, OTH: 5, band: { PC: [25, 31], LIB: [44, 50], NDP: [18, 23] } },
    { date: '1979-12-08', PC: 28, LIB: 47, NDP: 20, OTH: 5, band: { PC: [25, 31], LIB: [44, 50], NDP: [18, 23] } },
  ],
  polls: [
    { pollster: 'Gallup Canada', date: 'Dec. 1', client: 'The Globe and Mail', n: 1046, method: 'in-person', PC: 28, LIB: 47, NDP: 20, OTH: 5 },
    { pollster: 'CROP', date: 'Nov. 24', client: 'Le Devoir', n: 1002, method: 'telephone', PC: 25, LIB: 50, NDP: 18, OTH: 7 },
    { pollster: 'Decima Research', date: 'Nov. 20', client: 'PC caucus (internal)', n: 1500, internal: true, PC: 31, LIB: 44, NDP: 20, OTH: 5 },
  ],
  footnote: ['Simulated polls. House effects and ratings are game inventions, not claims about the real firms.'],
};

export const CARTOON = { sceneId: 'tightrope', cast: [{ who: C.crosbie, label: 'BUDGET' }], props: { rope: 'MINORITY', pole: '18¢' }, labels: { rope: 'THE MINORITY' }, caption: '"Short-term pain, long-term gain — assuming there IS a long term."', outletName: 'The Globe and Mail', signature: 'by "Kip"' };

const LEAD_BODY = [
  'Finance Minister John Crosbie last night asked Canadians to swallow an 18-cent-a-gallon increase in the federal excise tax on gasoline, the centrepiece of a budget he called "short-term pain for long-term gain."',
  'The tax, which takes effect at midnight, will push the pump price of regular gasoline in most of the country well past a dollar a gallon by spring. Opposition members were on their feet before Mr. Crosbie had finished reading.',
  'With 136 seats in a House of 282, the government needs either the six Social Credit members or the absence of enough opposition members to survive a confidence vote. Social Credit leader Fabien Roy said his caucus would decide "after we have read every page."',
  'Liberal and New Democratic members spent the evening in their lobbies counting heads. A vote on the NDP subamendment is expected Thursday night.',
];

export const FRONT = {
  outlet: OUTLETS.ledger, date: '1979-12-12', dateLine: 'Wednesday, December 12, 1979', edition: 'LATE CITY', price: '25¢', weather: 'Cloudy, flurries. High −4',
  lead: { id: 'a-budget', kicker: 'THE BUDGET', headline: "Crosbie's 18-cent gas tax: 'Short-term pain'", deck: 'Excise jump at midnight; minority government counts on six Créditistes', byline: C.fennimore, body: LEAD_BODY.slice(0, 2), photo: C.crosbie, photoCaption: 'John Crosbie in the Commons' },
  stories: [
    { id: 'a-player', headline: 'Peterborough MP breaks ranks on heating oil', body: ['Alex Morrow, the Progressive Conservative member for Peterborough, told reporters he would "carry the budget home and read it to the people who heat with oil" before saying how he felt about it.'], byline: C.kostecki, photo: C.player, tag: 'player' },
    { headline: 'Roy: Créditistes "not for sale"', body: ['Social Credit leader Fabien Roy said his six members would not be bought with promises to Quebec.'], byline: C.vachon, photo: C.roy, tag: 'world' },
    { headline: 'Lakefield arena fund short $40,000', body: ['Organizers say the new roof will wait until spring.'], byline: null, photo: null, tag: 'riding' },
  ],
  poll: POLL, cartoon: CARTOON,
  columns: [{ voice: C.banfield, outletName: 'Toronto Sun', text: 'A government that taxes gasoline in December has either great courage or no calendar.' }],
  letters: [{ from: 'R. Hughes, Lindsay', text: 'Mr. Clark promised lower taxes. I heat my house with oil. Explain the difference to my furnace.' }],
  inside: [{ label: 'The budget in full', page: 'A6' }, { label: 'Editorial', page: 'A8' }, { label: 'Sports', page: 'C1' }],
};
export const FRONT_FR = {
  outlet: OUTLETS.boussole, date: '1979-12-12', edition: null, price: '20¢',
  lead: { headline: 'Essence : 18 cents de plus le gallon', deck: 'Le budget Crosbie divise la Chambre; les créditistes tiennent la clé', byline: C.vachon, body: ['Le ministre des Finances, John Crosbie, a annoncé hier soir une hausse de 18 cents le gallon de la taxe d’accise sur l’essence.'], photo: C.roy },
  stories: [{ headline: 'Fabien Roy prendra « tout son temps »', body: ['Le chef créditiste promet de lire le budget page par page.'], byline: null, photo: null, tag: 'world' }],
  poll: null, cartoon: null, columns: [], letters: [],
};
export const FRONT_TABLOID = {
  outlet: OUTLETS.courier, date: '1979-12-12', edition: 'FINAL', price: '20¢',
  lead: { kicker: 'EXCLUSIVE', headline: 'PUMP SHOCK!', deck: '18¢ a gallon — and Joe wants your vote Thursday', byline: C.kostecki, body: ['Motorists lined up at Toronto stations last night to fill up before midnight.'], photo: C.clark },
  stories: [{ headline: 'Leafs blow 3-goal lead', body: ['Again.'], byline: null, photo: null, tag: 'world' }],
  poll: null, cartoon: null, columns: [], letters: [],
};
export const FRONT_WEEKLY = {
  outlet: OUTLETS.weekly, date: '1979-12-12', price: '15¢',
  lead: { headline: 'Morrow: "I will read every page"', body: ['Our MP spent Wednesday on the telephone with oil dealers from Lakefield to Norwood.'], byline: null, photo: C.player },
  stories: [{ headline: 'St. Paul’s Anglican turkey supper Saturday', body: ['Tickets $3.50 at the door; the Legion’s euchre night moves to Tuesday.'], byline: null, photo: null, tag: 'riding' }],
  poll: null, cartoon: null, columns: [], letters: [],
};

export const ARTICLE = {
  id: 'a-budget', section: 'National', kicker: 'THE BUDGET', headline: "Crosbie's 18-cent gas tax: 'Short-term pain'", deck: 'Excise jump at midnight; minority government counts on six Créditistes',
  byline: C.fennimore, dateline: 'Ottawa', date: '1979-12-12', body: LEAD_BODY.concat([
    'In the government lobby, ministers insisted the arithmetic would hold. "Nobody wants a winter election," one said, asking not to be named.',
    'Back-bench Conservatives from Ontario and the Atlantic provinces, where homes heat with oil, were less sure. At least one, Peterborough\'s Alex Morrow, declined to say how he would vote.',
  ]),
  pullQuote: { text: 'I will carry this budget home and read it to the people who heat with oil.', who: C.player },
  quotes: [{ who: C.player, text: 'My constituents will want to know who pays, and when.' }, { who: C.whip, text: 'Every member knows what Thursday means. [fixture placeholder]' }],
  photo: C.crosbie, photoCaption: 'The Minister of Finance', threads: [{ id: 't-budget', title: 'Budget debate: the subamendment (Mr. Rae)' }, { id: 't-peterborough', title: 'Your riding: heating oil calls' }],
};

export const ISSUE = {
  outlet: OUTLETS.ledger, front: FRONT,
  sections: [{ id: 'national', title: 'National', articles: [ARTICLE] }],
  editorial: { headline: 'A brave budget, a fragile House', body: ['Mr. Crosbie has told the country an unwelcome truth about the price of oil. Whether a government with 136 seats can afford to tell it is another matter.', 'If the House falls on Thursday, Canadians will vote in the dead of winter on a budget most of them have not read. That would be a pity.'] },
  columns: [{ voice: C.banfield, title: 'The pump and the polls', body: ['A government that taxes gasoline in December has either great courage or no calendar.', 'I have checked the calendar.'] }],
  letters: [{ from: 'R. Hughes, Lindsay', headline: 'My furnace', text: 'Mr. Clark promised lower taxes. I heat my house with oil.' }, { from: 'M. Tremblay, Hull', text: 'Finally, a budget that treats us like adults.' }],
  cartoon: CARTOON, poll: POLL,
  obituaries: [{ who: { id: 'gen_0101', name: 'Walter Ingram', kind: 'generated', gender: 'm', born: 1902, party: null, role: 'Former reeve of Smith Township' }, born: 1902, died: 1979, text: 'Reeve for 22 years; founded the township fire brigade.' }],
};

/** The election Extra (batch 5): the figures of a general election, a few ridings per region. */
export const EXTRA = {
  seats: { LIB: 147, PC: 103, NDP: 32, SC: 0 }, prevSeats: { PC: 136, LIB: 114, NDP: 26, SC: 6 }, total: 282, majority: 142, isMajority: true, government: 'LIB',
  leaders: { PC: C.clark, LIB: C.trudeau, NDP: C.broadbent },
  ridings: [['r1', 'St. John\'s West', 'NL', 'PC'], ['r2', 'Halifax', 'NS', 'LIB'], ['r3', 'Mount Royal', 'QC', 'LIB'], ['r4', 'Beauce', 'QC', 'LIB'], ['r5', 'Peterborough', 'ON', 'PC'], ['r6', 'Oshawa', 'ON', 'NDP'], ['r7', 'Sudbury', 'ON', 'LIB'], ['r8', 'Yellowhead', 'AB', 'PC'], ['r9', 'Winnipeg North Centre', 'MB', 'NDP'], ['r10', 'Vancouver Centre', 'BC', 'PC'], ['r11', 'Yukon', 'YT', 'PC']].map(([id, name, prov, party]) => ({ id, name, prov, party })),
  mine: 'r5', href: '#results/0',
};

/** A newscast with every kind of segment (the newscast player in the gallery and the render tests). */
export const NEWSCAST = {
  show: 'The National', network: 'CBC Television', outletId: 'O-nightly', anchor: CAST.rennick, headline: 'Budget night in Ottawa',
  segments: [
    { kind: 'open', title: 'Tonight', speaker: 'Gordon Rennick', text: 'Good evening. Tonight: an eighteen-cent budget, and a House that may not survive it.' },
    { kind: 'report', title: 'Lines at the pumps', speaker: 'Elaine Prowse, in Calgary', text: 'In Calgary the oil men call it a start. At the pumps they call it something else.' },
    { kind: 'graphic', title: 'Where the parties stand', graphicId: 'g-poll', text: 'Here is how that looks in numbers.' },
    { kind: 'interview', title: 'The minister', speaker: 'Peter Vanstone', text: 'Gordon Rennick: Will the House pass it?\nPeter Vanstone: The government expects every member to read it first.' },
    { kind: 'panel', title: 'At Issue', speaker: '', text: 'Marg Tolliver (Journal): The Créditistes hold the cards.\nPhil Garneau (Gossip): And they know it.' },
    { kind: 'close', title: 'Good night', speaker: 'Gordon Rennick', text: 'That is The National. Good night.' },
  ],
};
export const NEWSCAST_GRAPHICS = [{ id: 'g-poll', kind: 'bars', title: 'Voting intention', unit: '%', rows: [{ label: 'Liberal', value: 40, party: 'LIB' }, { label: 'Progressive Conservative', value: 37, party: 'PC' }, { label: 'New Democratic', value: 18, party: 'NDP' }, { label: 'Social Credit', value: 4, party: 'SC' }] }];

export const FEED = {
  week: 28,
  ticker: [{ text: 'BUDGET: 18¢ gas tax at midnight' }, { text: 'Roy: Créditistes will "read every page"', urgent: false }, { text: 'Gallup: Liberals 47, PC 28, NDP 20' }, { text: 'Vote on NDP subamendment Thursday', urgent: true }, { text: 'Leafs fall 5-4 to Montreal' }],
  pages: [FRONT, FRONT_FR, FRONT_TABLOID, FRONT_WEEKLY],
  tv: { show: 'The National', network: 'CBC Television', anchor: C.rennick, lead: { headline: 'Budget night in Ottawa', text: 'Good evening. Finance Minister John Crosbie tonight asked Canadians to pay eighteen cents more for every gallon of gasoline.', who: C.crosbie }, items: [{ headline: 'Opposition counts heads', text: 'Liberals and New Democrats huddle.', who: C.trudeau }, { headline: 'At the pumps', text: 'Lines in Toronto before midnight.', who: C.tolliver }] },
  radio: { show: 'Morning open line', station: 'Peterborough AM radio', freq: 1150, host: C.host, topic: 'Is 18 cents too much?', callers: [{ from: 'Ernie, Lakefield', text: 'I drive forty miles a day to the plant. Who in Ottawa thought of that?' }, { from: 'Marg, Norwood', text: 'Somebody has to pay for the oil. I just wish it wasn\'t me.' }, { from: 'Ken, downtown', text: 'Where does our MP stand? That\'s all I want to know.' }] },
  cartoon: CARTOON,
  gossip: { columnist: C.garneau, title: 'Gallery Gossip', outletName: 'The Ottawa Journal', items: [{ id: 'g1', text: 'Which Ontario Tory was seen leaving the whip\'s office looking like he had swallowed a gallon of the stuff himself?', status: 'rumour' }, { id: 'g2', text: 'The Créditistes held their caucus in a hotel room with the curtains drawn.', status: 'confirmed' }, { id: 'g3', text: 'No, the Prime Minister has not cancelled his Christmas plans.', status: 'denied' }] },
  hansard: [
    { date: '1979-12-12', speaker: C.trudeau, riding: 'Mount Royal', lang: 'en', kind: 'qp', text: 'Mr. Speaker, will the Prime Minister tell the House why he promised Canadians lower taxes and is now giving them the largest tax increase on energy in our history? [fixture placeholder]', translation: false, interjections: ['Some hon. Members: Hear, hear!'] },
    { date: '1979-12-12', speaker: C.clark, riding: 'Yellowhead', lang: 'en', kind: 'qp', text: 'Mr. Speaker, the government is asking Canadians to face the energy realities that the previous government ignored for eleven years. [fixture placeholder]', translation: false, interjections: ['Some hon. Members: Oh, oh!'] },
    { date: '1979-12-12', speaker: C.jerome, riding: 'Sudbury', lang: 'en', kind: 'speech', text: 'Order, please. Order.', translation: false, interjections: [] },
  ],
  poll: POLL,
  wire: [{ at: 'Wed 12 Dec 09:14', text: 'Excise on gasoline up 18 cents a gallon effective 00:01 EST', urgent: true }, { at: 'Wed 12 Dec 10:02', text: 'Social Credit caucus to meet at noon, Roy says' }, { at: 'Wed 12 Dec 11:30', text: 'Ontario Premier Davis to comment after cabinet' }],
};

// The House: 282 seats (PC 136, LIB 114, NDP 26, SC 6 in May 1979) [firm]. Seat positions are a plausible layout [?].
export function chamberFixture() {
  const seats = [];
  const parties = [['PC', 136, 'government'], ['LIB', 113, 'opposition'], ['NDP', 26, 'opposition'], ['SC', 6, 'opposition']];
  const perSide = { government: 0, opposition: 0 };
  let no = 1;
  for (const [party, count, side] of parties) {
    for (let i = 0; i < count; i++) {
      const k = perSide[side]++;
      const row = (k % 5) + 1, col = Math.floor(k / 5) + 1;
      seats.push({ seatNo: no++, side, row, col, mpId: `seat-${party}-${i}`, party, isPlayer: party === 'PC' && i === 61 });
    }
  }
  seats.push({ seatNo: 0, side: 'speaker', row: 0, col: 0, mpId: 'npc_james_jerome', party: 'LIB', isPlayer: false });
  // 13 Dec 1979: the subamendment carried 139–133 [firm]; members not voting are illustrative.
  const yeaIds = seats.filter((s) => (s.party === 'LIB' || s.party === 'NDP') && s.side === 'opposition').map((s) => s.mpId).slice(0, 139);
  const nayIds = seats.filter((s) => s.party === 'PC').map((s) => s.mpId).slice(0, 133);
  const rowsOf = (ids) => { const by = new Map(); for (const id of ids) { const s = seats.find((x) => x.mpId === id); const k = s.side + s.row; if (!by.has(k)) by.set(k, []); by.get(k).push(id); } return [...by.values()].flatMap((r) => { const out = []; for (let i = 0; i < r.length; i += 10) out.push(r.slice(i, i + 10)); return out; }); };
  const speaker = { id: 'npc_james_jerome', name: 'James Jerome', gender: 'm', born: 1933, real: true, kind: 'real', party: 'LIB', role: 'Speaker' };
  return { seats, speaker, division: { motion: 'Subamendment (Mr. Rae) to the budget motion', sequence: [{ phase: 'yeas', rows: rowsOf(yeaIds) }, { phase: 'nays', rows: rowsOf(nayIds) }], result: { yeas: 139, nays: 133 }, band: 'exact' } };
}

export const MAPVIEW = {
  provinces: {
    NL: { seats: { PC: 2, LIB: 4, NDP: 1 } }, PE: { seats: { PC: 4 } }, NS: { seats: { PC: 8, LIB: 2, NDP: 1 } }, NB: { seats: { PC: 4, LIB: 6 } },
    QC: { seats: { PC: 2, LIB: 67, SC: 6 } }, ON: { seats: { PC: 57, LIB: 32, NDP: 6 }, playerHere: true }, MB: { seats: { PC: 7, LIB: 2, NDP: 5 } },
    SK: { seats: { PC: 10, NDP: 4 } }, AB: { seats: { PC: 21 } }, BC: { seats: { PC: 19, LIB: 1, NDP: 8 } }, YT: { seats: { PC: 1 } }, NT: { seats: { PC: 1, NDP: 1 } },
  },
  hemicycle: { PC: 136, LIB: 114, NDP: 26, SC: 6, OTH: 0, vacant: 0 },
};

export const MILESTONES = [
  { id: 'ms_first_doc', title: 'First Draft', text: 'Your first piece of writing was judged.', icon: 'typewriter', tier: 'bronze', week: 2, hidden: false },
  { id: 'ms_maiden', title: 'Maiden Speech', text: 'You rose for the first time.', icon: 'microphone', tier: 'bronze', week: 3, hidden: false },
  { id: 'ms_front', title: 'Front Page', text: 'Your words led a front page.', icon: 'newspaper', tier: 'silver', week: 9, hidden: false },
  { id: 'ms_order', title: 'Order!', text: 'The Speaker called you to order.', icon: 'gavel', tier: 'silver', week: 11, hidden: true },
  { id: 'ms_ally', title: 'Back-Bench Whisperer', text: 'A colleague became an ally.', icon: 'handshake', tier: 'gold', week: 20, hidden: false },
  { id: 'ms_iron', title: 'Iron Bottom', text: 'Present for every recorded vote.', icon: 'mace', tier: 'gold', week: 28, hidden: false },
];

export const DIARY = [
  { date: '1979-12-10', dow: 'Mon', entries: [{ time: '11:00', label: 'House sits', kind: 'house' }, { time: '14:00', label: 'Question Period', kind: 'house' }] },
  { date: '1979-12-11', dow: 'Tue', entries: [{ time: '20:00', label: 'Budget speech', kind: 'event' }, { label: 'Lock-up for reporters', kind: 'fixed' }] },
  { date: '1979-12-12', dow: 'Wed', entries: [{ time: '10:00', label: 'National caucus', kind: 'fixed' }, { time: '14:15', label: 'Your QP slot', kind: 'player' }] },
  { date: '1979-12-13', dow: 'Thu', entries: [{ time: '21:45', label: 'Vote: NDP subamendment', kind: 'deadline' }] },
  { date: '1979-12-14', dow: 'Fri', entries: [{ label: 'Flight home (Peterborough)', kind: 'player' }] },
  { date: '1979-12-15', dow: 'Sat', entries: [{ label: 'Lakefield Legion supper', kind: 'event' }] },
  { date: '1979-12-16', dow: 'Sun', entries: [] },
];

// ---------------------------------------------------------------- forum fixtures
export const FORUM_HEADER = { site: 'AllPol', dateLine: 'Ottawa — Week of 10 December 1979', player: C.player, hoursLeft: 23, hoursTotal: 60, unread: 7 };

export const CATEGORIES = [
  { id: 'parl', title: 'Parliament', desc: 'The floor, Question Period, bills and committees', boards: [
    { id: 'b-commons', name: 'House of Commons', desc: 'Government bills and motions; one thread per item on the Order Paper.', icon: 'mace', threads: 41, posts: 1288, unread: true, sub: [{ id: 'b-2r', name: 'Second reading', unread: true }, { id: 'b-3r', name: 'Third reading' }, { id: 'b-div', name: 'The Division (Yeas and Nays)' }], latest: { who: C.rae, threadId: 't-budget', threadTitle: 'Budget debate: the subamendment (Mr. Rae)', at: 'Wed 15:42' } },
    { id: 'b-qp', name: 'Question Period', desc: 'One thread per sitting day. Request a slot from your whip.', icon: 'microphone', threads: 112, posts: 3921, unread: true, latest: { who: C.trudeau, threadId: 't-qp-1212', threadTitle: 'Oral Questions — Wednesday, 12 December', at: 'Wed 14:58' } },
    { id: 'b-so43', name: 'Statements by Members (S.O. 43)', desc: 'Sixty seconds on anything that matters at home.', icon: 'speech', threads: 64, posts: 64, unread: false, latest: { who: C.player, threadId: 't-so43', threadTitle: 'Peterborough: the Quaker Oats plant', at: 'Tue 14:03' } },
    { id: 'b-cttee', name: 'Committees', desc: 'Finance, Transport, Agriculture, External Affairs, Justice…', icon: 'people', threads: 23, posts: 402, unread: false, latest: { who: C.jewett, threadId: 't-cttee', threadTitle: 'External Affairs: refugees from Indochina', at: 'Mon 11:20' } },
    { id: 'b-senate', name: 'The Senate', desc: 'Read-mostly. Senators post here.', icon: 'scroll', threads: 9, posts: 77, unread: false, latest: null },
  ] },
  { id: 'party', title: 'Your party: Progressive Conservative', desc: 'Private to members', boards: [
    { id: 'b-caucus', name: 'National caucus', desc: 'Wednesday mornings, Room 237-C. What is said here stays here (mostly).', icon: 'key', threads: 18, posts: 344, unread: true, private: true, latest: { who: C.whip, threadId: 't-whip', threadTitle: 'Three-line whip: Thursday 13 December', at: 'Wed 10:41' } },
    { id: 'b-whip', name: "The Whip's office", desc: 'Whip notices, pairing, discipline.', icon: 'gavel', threads: 31, posts: 96, unread: true, private: true, latest: { who: C.whip, threadId: 't-whip', threadTitle: 'Three-line whip: Thursday 13 December', at: 'Wed 10:41' } },
  ] },
  { id: 'gov', title: 'Government', boards: [
    { id: 'b-cabinet', name: 'Cabinet room', desc: 'Ministers only.', icon: 'lock', threads: 0, posts: 0, unread: false, locked: { reason: 'You need to be a minister.' } },
  ] },
  { id: 'press', title: 'Press Gallery and media', boards: [
    { id: 'b-newsstand', name: 'The Newsstand', desc: 'Six papers, morning and evening. Editorials and polls — note they might be biased.', icon: 'newspaper', threads: 210, posts: 210, unread: true, latest: { who: C.fennimore, threadId: 't-ledger', threadTitle: "Crosbie's 18-cent gas tax: 'Short-term pain'", at: 'Wed 06:00' } },
    { id: 'b-gossip', name: 'Gallery Gossip', desc: 'Anonymous items. Some are even true.', icon: 'eye', threads: 44, posts: 131, unread: false, latest: { who: C.garneau, threadId: 't-gossip', threadTitle: 'This week in the Gallery', at: 'Tue 18:00' } },
  ] },
  { id: 'around', title: 'Around Ottawa', desc: 'In-character venues where being seen together matters', collapsed: true, boards: [
    { id: 'b-chateau', name: 'Château Laurier bar', desc: 'Where the deals are not made.', icon: 'glass', threads: 12, posts: 88, unread: false, latest: { who: C.halloran, threadId: 't-bar', threadTitle: 'A quiet word, if you have a minute', at: 'Tue 22:10' } },
  ] },
  { id: 'gm', title: "The Game Master's Desk", desc: 'The only out-of-character board', boards: [
    { id: 'b-askgm', name: 'Ask the GM', desc: 'Questions about the rules, procedure and the game.', icon: 'question', threads: 3, posts: 9, unread: false, latest: null },
  ] },
];

export const THREADS = {
  board: CATEGORIES[0].boards[0], page: 1, pages: 3,
  threads: [
    { id: 't-whip-sticky', title: 'Business of the House: the week of 10 December', starter: C.baker, replies: 4, views: 310, unread: false, sticky: true, tags: ['Government bill'], last: { who: C.maceachen, at: 'Mon 15:10' } },
    { id: 't-budget', title: 'Budget debate: the subamendment (Mr. Rae)', starter: C.crosbie, replies: 87, views: 2140, unread: true, hot: true, tags: ['Government bill', 'Breaking'], stage: 'Budget debate, day 2', pages: 6, last: { who: C.rae, at: 'Wed 15:42' } },
    { id: 't-borrow', title: 'Borrowing authority bill (fixture)', starter: C.nielsen, replies: 23, views: 512, unread: false, tags: ['Government bill'], stage: 'Second reading', last: { who: C.sauve, at: 'Tue 17:05' } },
    { id: 't-pmb', title: 'Motion M-112: a national heating-oil rebate (Mr. Morrow)', starter: C.player, replies: 6, views: 140, unread: true, tags: ['Private member'], last: { who: C.knowles, at: 'Wed 09:30' } },
  ],
};

export const THREAD = {
  id: 't-budget', title: 'Budget debate: the subamendment (Mr. Rae)', board: { id: 'b-commons', name: 'House of Commons' },
  crumbs: [{ label: 'AllPol', href: '#index' }, { label: 'Parliament', href: '#cat/parl' }, { label: 'House of Commons', href: '#board/b-commons' }, { label: 'Budget debate' }],
  tags: ['Government bill', 'Breaking'], stage: 'Budget debate, day 2', floor: C.rae, page: 1, pages: 6,
  posts: [
    { id: 'p1', kind: 'speaker', author: C.jerome, at: 'Wed 15:02', body: ['Order, please. The Hon. Member for Broadview—Greenwood has the floor on the subamendment.'] },
    { id: 'p2', kind: 'post', author: C.rae, at: 'Wed 15:04', body: ['Mr. Speaker, I move, seconded by the Hon. Member for Winnipeg North Centre, that the amendment be amended by adding thereto the following words: "and this House unreservedly condemns the government for its betrayal of its election promises…" [fixture placeholder]'], interjections: ['Some hon. Members: Hear, hear!'], reactions: { hear: 31, heckle: 12 } },
    { id: 'p3', kind: 'post', author: C.player, at: 'Wed 15:20', body: ['Mr. Speaker, the people of Peterborough heat their homes with oil. I will vote with my party on Thursday, but I want the Minister to hear this: we need a rebate for those who cannot pay.'], quote: { who: C.rae, text: 'this House unreservedly condemns the government…' }, reactions: { hear: 9 } },
    { id: 'p4', kind: 'gm', at: 'Wed 15:25', title: 'The House reacts', body: ['The Conservative benches go quiet for a moment, then a few thump their desks. Across the aisle, Stanley Knowles makes a note. In the gallery, Murray Fennimore underlines something twice.'], result: { band: 'B+', preview: [{ meter: 'Profile', delta: 2 }, { meter: 'Riding', delta: 3 }, { meter: 'Whip regard', delta: -1 }], strongest: 'Specific and local', weakest: 'Hedged on the vote' } },
    { id: 'p5', kind: 'whip', author: C.whip, at: 'Wed 10:41', title: 'Three-line whip', whipLines: 3, body: ['All members are to be in the House from 20:00 Thursday until the vote on the subamendment. No pairs. No exceptions.'] },
    { id: 'p6', kind: 'division', at: 'Thu 22:12', division: { number: 47, motion: 'Subamendment (Mr. Rae) to the budget motion', yeas: 139, nays: 133, byParty: [{ party: 'PC', yeas: 0, nays: 133, absent: 3 }, { party: 'LIB', yeas: 113, nays: 0, absent: 0 }, { party: 'NDP', yeas: 26, nays: 0, absent: 0 }, { party: 'SC', yeas: 0, nays: 0, absent: 6 }], names: { yeas: ['Axworthy', 'Blaikie', 'Broadbent', 'Chrétien', 'Gray', 'Jewett', 'Knowles', 'Rae', 'Sauvé', 'Trudeau', '…'], nays: ['Baker', 'Clark', 'Crosbie', 'Hnatyshyn', 'MacDonald', 'Mazankowski', 'Morrow', 'Nielsen', '…'] } } },
    { id: 'p7', kind: 'system', at: 'Thu 22:15', body: 'The Speaker has left the chair. The House stands adjourned.' },
  ],
};

export const COMPOSER = { id: 'c1', newThread: false, kinds: [{ id: 'speech', label: 'Speech', hours: 4 }, { id: 'question', label: 'Supplementary', hours: 1 }, { id: 'heckle', label: 'Heckle', hours: 0 }, { id: 'note', label: 'Private note', hours: 0.5 }], kind: 'speech', text: 'Mr. Speaker, the people of Peterborough', hoursLeft: 23, words: { min: 150, max: 600 }, aide: true };

export const ACTIVITY = [
  { who: C.rae, text: 'replied in', threadId: 't-budget', threadTitle: 'Budget debate', at: '15:42' },
  { who: C.whip, text: 'posted a whip notice in', threadId: 't-whip', threadTitle: "The Whip's office", at: '10:41' },
  { who: C.fennimore, text: 'filed for The Globe and Mail', threadId: 't-ledger', threadTitle: "Crosbie's gas tax", at: '06:00' },
];
export const NOTES = [
  { kind: 'whip', text: 'Three-line whip: Thursday 20:00', ref: 'thread/t-whip', unread: true },
  { kind: 'reply', text: 'Bob Rae quoted your speech', ref: 'thread/t-budget', unread: true, who: C.rae },
  { kind: 'invite', text: 'Bryce Halloran: drinks at the Château?', ref: 'pm/pm-3', unread: false, who: C.halloran },
];
export const PMS = [
  { id: 'pm-1', channel: 'phone', with: [C.whip], title: 'Harold Breen (deputy whip)', last: { text: 'Can I count on you Thursday?', at: 'Wed 11:02' }, unread: true },
  { id: 'pm-2', channel: 'note', with: [C.knowles], title: 'A note along the bench', last: { text: 'Your rebate idea is not a bad one.', at: 'Wed 15:31' }, unread: false },
  { id: 'pm-3', channel: 'drinks', with: [C.halloran], title: 'Château Laurier bar', last: { text: 'Ten minutes of your time.', at: 'Tue 22:10' }, unread: false },
  { id: 'pm-4', channel: 'group', with: [C.whip, C.player, CAST.flora], title: 'Ontario Tories (group)', last: { text: 'Numbers look tight.', at: 'Wed 12:40' }, unread: true },
];
export const CONVO = {
  id: 'pm-1', channel: 'phone', with: [C.whip], title: 'On the line from the whip\'s office',
  messages: [
    { id: 'm1', kind: 'chat', author: C.whip, at: '11:00', body: 'Alex. Harold Breen. Thursday night — I need to know you will be in your seat.', expression: 'worried' },
    { id: 'm2', kind: 'chat', author: C.player, at: '11:01', body: 'I will be there, Harold. But my riding wants a rebate and I will keep saying so.' },
    { id: 'm3', kind: 'chat', author: C.whip, at: '11:02', body: 'Say it all you like on Friday. Thursday, you stand when we stand.', expression: 'smug' },
  ],
};
