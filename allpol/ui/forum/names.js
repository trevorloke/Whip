// Canadian names for the forums and the parts of the game (owner feedback 7 Dec: "real Ottawa and Canadian places,
// institutions and expressions of the period instead of generic labels"). Every board keeps its id, its route and its
// threads; only what it is called changes. Each Canadian name carries a plain-language label, shown under the name
// on the index and at the head of the board, so a newcomer knows what the place is ("The Hot Room: the Press Gallery
// newsroom"), and search finds a board by either name. Names follow the player: a Liberal's headquarters is on Bank
// Street, a Conservative's on Queen Street; a reporter's rooms are the Gallery's.

/** board id → [Canadian name, plain label]. A function entry is given {party, media}. */
const HQ = { PC: ['178 Queen Street', 'Progressive Conservative headquarters: money, members, resolutions, the next convention'], LIB: ['102 Bank Street', 'Liberal Party headquarters: money, members, resolutions, the next convention'], NDP: ['Woodsworth House', 'the NDP federal office on Metcalfe Street: money, members, resolutions, the next convention'], SC: ['The Ralliement office', 'Social Credit party office: money, members, resolutions'] };
const CAUCUS = { PC: 'The Tory caucus room', LIB: 'The Liberal caucus room', NDP: 'The NDP caucus room', SC: 'The Créditiste caucus room' };
export const PLACES = {
  clerk: ['The Clerk\'s Table', 'start here: swearing-in, your file, how this place works'],
  library: ['The Library of Parliament', 'reference: procedure, the House in figures, the calendar'],
  archives: ['The Public Archives', 'your own record: past weeks, votes and your scrapbook'],
  commons: ['The Commons Chamber', 'the floor of the House: debates on government business'],
  business: ['The Thursday Statement', 'Business of the House: what the House will take up next'],
  qp: ['Question Period', 'oral questions at 2:15: one thread per sitting week'],
  so43: ['Standing Order 43', 'statements by members: sixty seconds before Question Period'],
  bills: ['The Order Paper', 'bills at first, second and third reading'],
  committees: ['The Committee Rooms, West Block', 'the standing committees'],
  division: ['The Division Bells', 'recorded votes (Votes and Proceedings): yeas and nays, and votes to come'],
  senate: ['The Red Chamber', 'the Senate'],
  hansard: ['Hansard', 'the official record: what you said in the House and what was said back'],
  caucus: [(c) => CAUCUS[c.party] || 'The caucus room', 'your party\'s national caucus: Wednesday mornings, in camera'],
  caucus_committees: ['The caucus committees', 'policy committees of the government caucus'],
  whip: ['The Whip\'s Office', 'vote instructions, pairing, duty and discipline'],
  pmo: ['The Langevin Block', 'the Prime Minister\'s Office: staff and ministers only'],
  hq: [(c) => (HQ[c.party] || ['Party headquarters'])[0], (c) => (HQ[c.party] || [null, 'party headquarters'])[1]],
  party_forum: ['The riding association hall', 'the party\'s grassroots: members across the country'],
  cabinet: ['The Cabinet Room', 'cabinet and its committees: ministers only'],
  department: ['The Deputy Minister\'s office', 'your department: briefing notes and memoranda to cabinet'],
  ministries: ['Tunney\'s Pasture and the departments', 'announcements from each minister\'s office'],
  newsstand: ['The Sparks Street newsstand', 'this week\'s newspapers, front page to back'],
  editorials: ['The editorial pages', 'editorials and polls: what the papers think and the pollsters say'],
  releases: ['The Gallery mail slots', 'press releases, one thread each'],
  scrums: ['The scrum', 'reporters outside the Chamber after Question Period, and press conferences in any week'],
  columns: ['The op-ed page', 'columns and opinion pieces, the commentators\' and your own'],
  letters: ['Letters to the editor', 'readers write in, and so can you'],
  broadcast: ['The National and the open line', 'radio and television: the newscasts and the phone-in show'],
  gossip: ['The Hot Room', 'the Press Gallery newsroom: what the Gallery hears in the corridors'],
  convention: ['The convention floor', 'your party\'s convention: the host city, the resolutions, the count on the leader'],
  conventions: ['The convention floor, from the Gallery', 'every party\'s policy convention as the Gallery had it'],
  riding: [(c) => (c.candidate ? 'The campaign office' : c.media ? 'Home' : 'The constituency office'), (c) => (c.candidate ? 'your campaign: the doorsteps, the association, the local weekly' : 'your riding: casework, the association, the local weekly, the in-tray')],
  provinces: ['The provincial capitals', 'the provinces and territories: premiers, legislatures, provincial elections'],
  cities: ['City Hall', 'the cities, from St. John\'s to Victoria'],
  byelections: ['The writs', 'by-elections: one campaign thread each'],
  lobbies: ['The lobbyists\' row', 'interest groups and lobbies: farmers, oil, labour, business, the fishery'],
  foreign: ['The Pearson Building', 'foreign affairs: External Affairs, embassies, summits and allies'],
  pm: ['The message centre', 'private messages: calls, notes passed in the House, letters, dinners'],
  groups: ['The corner tables', 'group conversations: tables and cliques'],
  venues: ['The Château Laurier and the Rideau Club', 'places on and off the Hill where being seen together matters'],
  gm_ask: ['Ask the GM', 'questions to the game master, out of character'],
  gm_suggest: ['Suggestions', 'ideas for the game, kept with your save'],
};
/** What each board was called before, and other plain words a newcomer might type into the search box. */
export const PLAIN_WORDS = {
  clerk: 'clerk\'s office orientation welcome start', archives: 'archives history record scrapbook', commons: 'house of commons the floor debate speeches', business: 'business of the house agenda', so43: 'statements by members s.o. 43', bills: 'bills first second third reading legislation', committees: 'standing committees committee', division: 'recorded divisions yeas and nays votes voting',
  senate: 'the senate senators upper house', caucus: 'national caucus party meeting', whip: 'whip discipline', pmo: 'prime minister\'s office pmo', hq: 'party headquarters fundraising membership', party_forum: 'party forum grassroots members', cabinet: 'cabinet room ministers', department: 'your department bureaucracy officials', ministries: 'the ministries departments announcements',
  newsstand: 'newsstand newspapers papers news', editorials: 'editorials and polls opinion polling', releases: 'press releases', scrums: 'scrums reporters', columns: 'columns and op-eds opinion', broadcast: 'radio and television tv news', gossip: 'gallery gossip rumours press gallery', provinces: 'the provinces and territories premiers', cities: 'the cities mayors',
  byelections: 'by-elections and elections canada', lobbies: 'interest groups and lobbies lobbyists', foreign: 'foreign affairs world embassies', pm: 'private messages pm phone calls letters', groups: 'group chats', venues: 'venues on and off the hill bars restaurants clubs', riding: 'your riding constituency office casework', regional_caucus: 'regional caucus province',
};
/** The headings of the index: category id → [Canadian heading, what it holds]. */
export const DISTRICTS = {
  hill: ['Centre Block', 'Arriving on the Hill: the Clerk, the Library and the Archives. Orientation, reference and your own record.'],
  parliament: ['Parliament Hill', 'The Commons Chamber, Question Period, the Order Paper, the committee rooms, the division bells, the Red Chamber and Hansard.'],
  government: ['The Langevin Block and the departments', 'The government: cabinet and the departments are for ministers; announcements are public.'],
  institutions: ['Wellington Street and Sussex Drive', 'The institutions around Parliament: the Bank, the Court, the airport, Rideau Hall, Elections Canada, the Auditor General. Each has things for you to do.'],
  media: ['The Hot Room and the papers', 'The Press Gallery and the media: newspapers, the wire, radio and television. They have their own views.'],
  country: ['From sea to sea', 'Across the country: your riding, the provincial capitals, the cities, the writs and the lobbies.'],
  world: ['Abroad', 'The world as Ottawa sees it: External Affairs and its dispatches.'],
  backrooms: ['Behind the curtains', 'Private conversations: by invitation only.'],
  ottawa: ['Sparks Street after six', 'Around Ottawa: where people meet when the House has risen.'],
};
const val = (x, c) => (typeof x === 'function' ? x(c) : x);
/** The Canadian name of a board for this player, or null when the board names itself. */
export const placeName = (id, c) => (PLACES[id] ? val(PLACES[id][0], c) : null);
/** The plain-language label that goes with it. */
export const plainName = (id, c) => (PLACES[id] ? val(PLACES[id][1], c) : null);
/** The table of names, for the docs and the tests: [{id, name, plain}] for a party's member. */
export const placeTable = (c = { party: 'PC' }) => Object.keys(PLACES).map((id) => ({ id, name: placeName(id, c), plain: plainName(id, c) }));
