// Offices and roles a character may have held before June 1979 (owner, 7 Dec: "If a player is a Mayor or former
// Mayor or Premier or whatever.... ask them for things like dates, geography, party, etc... so that it can factor in
// to the game more"). Three tables: the offices themselves, the public life of each province from 1945 to 1979
// (who governed, under which banner, who sat in the Premier's chair) and the places of the period (towns, their
// papers and what they lived on). One fixed rule keeps every life plausible: governments and their banners stay as
// they were; only the person in the chair changes.
//
// Sources: the Canadian Parliamentary Guide (premiers and governments by province, 1945–1979); municipal records
// for the mayors (only entries marked firm are ever named in play; the rest stand as "your predecessor");
// newspaper mastheads as published in 1979. Nothing here says anything about a real person beyond the office held.
const F = (o) => Object.freeze(o);

export const PROV_NAME = F({ NL: 'Newfoundland', PE: 'Prince Edward Island', NS: 'Nova Scotia', NB: 'New Brunswick', QC: 'Quebec', ON: 'Ontario', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'the Yukon', NT: 'the Northwest Territories' });
export const PROV_ADJ = F({ NL: 'Newfoundland', PE: 'Island', NS: 'Nova Scotia', NB: 'New Brunswick', QC: 'Quebec', ON: 'Ontario', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia', YT: 'Yukon', NT: 'Territorial' });
export const PROV_REGION = F({ NL: 'Atlantic', PE: 'Atlantic', NS: 'Atlantic', NB: 'Atlantic', QC: 'Quebec', ON: 'Ontario', MB: 'Prairies', SK: 'Prairies', AB: 'Prairies', BC: 'BC', YT: 'North', NT: 'North' });
export const PROV_ORDER = ['NL', 'PE', 'NS', 'NB', 'QC', 'ON', 'MB', 'SK', 'AB', 'BC', 'YT', 'NT'];
// What a provincial member is called, and where they sit.
export const MEMBER_ABBR = F({ ON: 'MPP', QC: 'MNA', NL: 'MHA', NS: 'MLA', NB: 'MLA', PE: 'MLA', MB: 'MLA', SK: 'MLA', AB: 'MLA', BC: 'MLA', YT: 'councillor', NT: 'councillor' });
export const LEGISLATURE = F({ ON: "Queen's Park", QC: 'the National Assembly', NL: 'the House of Assembly', NS: 'Province House', NB: 'the Legislative Assembly in Fredericton', PE: 'Province House in Charlottetown', MB: 'the Legislature on Broadway', SK: 'the Legislature in Regina', AB: 'the Legislature in Edmonton', BC: 'the Legislature in Victoria', YT: 'the Territorial Council in Whitehorse', NT: 'the Territorial Council in Yellowknife' });
export const CAPITAL = F({ ON: 'Toronto', QC: 'Quebec City', NL: "St. John's", NS: 'Halifax', NB: 'Fredericton', PE: 'Charlottetown', MB: 'Winnipeg', SK: 'Regina', AB: 'Edmonton', BC: 'Victoria', YT: 'Whitehorse', NT: 'Yellowknife' });
// Newfoundland joined in 1949: no provincial office there before it.
export const PROV_SINCE = F({ NL: 1949 });

// ------------------------------------------------------------------------------------------------ banners
// Every banner a provincial or municipal politician could run under. `fed` is the federal party it sits closest to
// (null: none; a federal career under any banner is then a change of colours people remember).
export const BANNERS = F({
  PC: { label: 'Progressive Conservative', short: 'PC', fed: 'PC', a: 'a Progressive Conservative' },
  LIB: { label: 'Liberal', short: 'Liberal', fed: 'LIB', a: 'a Liberal' },
  NDP: { label: 'New Democrat', short: 'NDP', fed: 'NDP', a: 'a New Democrat' },
  CCF: { label: 'CCF', short: 'CCF', fed: 'NDP', a: 'a CCFer' },
  SC: { label: 'Social Credit', short: 'Social Credit', fed: 'SC', a: 'a Social Crediter' },
  UN: { label: 'Union Nationale', short: 'Union Nationale', fed: null, a: 'a Union Nationale man', af: 'a Union Nationale woman' },
  PQ: { label: 'Parti Québécois', short: 'Parti Québécois', fed: null, a: 'a péquiste' },
  RC: { label: 'Ralliement créditiste', short: 'Ralliement créditiste', fed: 'SC', a: 'a créditiste' },
  LP: { label: 'Liberal-Progressive', short: 'Liberal-Progressive', fed: 'LIB', a: 'a Liberal-Progressive' },
  COAL: { label: 'the Coalition', short: 'Coalition', fed: null, a: 'a Coalition member' },
  CIVIC: { label: 'the Civic Party', short: 'Civic Party', fed: null, a: 'a Civic Party candidate' },
  RCM: { label: 'the Montreal Citizens\' Movement', short: 'RCM', fed: null, a: 'an RCM candidate' },
  NPA: { label: 'the Non-Partisan Association', short: 'NPA', fed: null, a: 'an NPA candidate' },
  TEAM: { label: 'TEAM', short: 'TEAM', fed: null, a: 'a TEAM candidate' },
  COPE: { label: 'COPE', short: 'COPE', fed: null, a: 'a COPE candidate' },
  ICEC: { label: 'the Independent Citizens\' Election Committee', short: 'ICEC', fed: null, a: 'an ICEC candidate' },
  NONE: { label: 'no party (non-partisan)', short: 'non-partisan', fed: null, a: 'an independent' },
  IND: { label: 'Independent', short: 'Independent', fed: null, a: 'an independent' },
});

// The parties that contested each province, and the years each existed there. [from, to] inclusive; null = open.
export const PROV_PARTIES = F({
  BC: [['SC', 1952, null], ['NDP', 1961, null], ['CCF', 1945, 1961], ['LIB', 1945, null], ['PC', 1945, null], ['COAL', 1945, 1952]],
  AB: [['SC', 1945, null], ['PC', 1945, null], ['LIB', 1945, null], ['NDP', 1961, null], ['CCF', 1945, 1961]],
  SK: [['CCF', 1945, 1961], ['NDP', 1961, null], ['LIB', 1945, null], ['PC', 1945, null], ['SC', 1945, 1967]],
  MB: [['LP', 1945, 1961], ['LIB', 1961, null], ['PC', 1945, null], ['CCF', 1945, 1961], ['NDP', 1961, null], ['SC', 1945, null]],
  ON: [['PC', 1945, null], ['LIB', 1945, null], ['CCF', 1945, 1961], ['NDP', 1961, null]],
  QC: [['UN', 1945, null], ['LIB', 1945, null], ['PQ', 1968, null], ['RC', 1970, null]],
  NB: [['LIB', 1945, null], ['PC', 1945, null], ['NDP', 1961, null]],
  NS: [['LIB', 1945, null], ['PC', 1945, null], ['CCF', 1945, 1961], ['NDP', 1961, null]],
  PE: [['LIB', 1945, null], ['PC', 1945, null]],
  NL: [['LIB', 1949, null], ['PC', 1949, null], ['NDP', 1961, null]],
  YT: [['NONE', 1945, null]], NT: [['NONE', 1945, null]],
});
// Cities whose councils ran on civic slates; everywhere else a municipal office is non-partisan.
export const CIVIC_BANNERS = F({ Montreal: [['CIVIC', 1960, null], ['RCM', 1974, null], ['NONE', 1945, null]], Vancouver: [['NPA', 1945, null], ['TEAM', 1968, null], ['COPE', 1968, null], ['NONE', 1945, null]], Winnipeg: [['ICEC', 1971, null], ['NDP', 1971, null], ['NONE', 1945, null]] });

// Who governed, and who sat in the chair. [name, from, to, party]; to is the year the next ministry took office.
export const PREMIERS = F({
  BC: [['John Hart', 1941, 1947, 'COAL'], ['Byron Johnson', 1947, 1952, 'COAL'], ['W.A.C. Bennett', 1952, 1972, 'SC'], ['Dave Barrett', 1972, 1975, 'NDP'], ['Bill Bennett', 1975, null, 'SC']],
  AB: [['Ernest Manning', 1943, 1968, 'SC'], ['Harry Strom', 1968, 1971, 'SC'], ['Peter Lougheed', 1971, null, 'PC']],
  SK: [['Tommy Douglas', 1944, 1961, 'CCF'], ['Woodrow Lloyd', 1961, 1964, 'CCF'], ['Ross Thatcher', 1964, 1971, 'LIB'], ['Allan Blakeney', 1971, null, 'NDP']],
  MB: [['Stuart Garson', 1943, 1948, 'LP'], ['Douglas Campbell', 1948, 1958, 'LP'], ['Duff Roblin', 1958, 1967, 'PC'], ['Walter Weir', 1967, 1969, 'PC'], ['Ed Schreyer', 1969, 1977, 'NDP'], ['Sterling Lyon', 1977, null, 'PC']],
  ON: [['George Drew', 1943, 1948, 'PC'], ['Thomas Kennedy', 1948, 1949, 'PC'], ['Leslie Frost', 1949, 1961, 'PC'], ['John Robarts', 1961, 1971, 'PC'], ['Bill Davis', 1971, null, 'PC']],
  QC: [['Maurice Duplessis', 1944, 1959, 'UN'], ['Paul Sauvé', 1959, 1960, 'UN'], ['Jean Lesage', 1960, 1966, 'LIB'], ['Daniel Johnson', 1966, 1968, 'UN'], ['Jean-Jacques Bertrand', 1968, 1970, 'UN'], ['Robert Bourassa', 1970, 1976, 'LIB'], ['René Lévesque', 1976, null, 'PQ']],
  NB: [['John McNair', 1940, 1952, 'LIB'], ['Hugh John Flemming', 1952, 1960, 'PC'], ['Louis Robichaud', 1960, 1970, 'LIB'], ['Richard Hatfield', 1970, null, 'PC']],
  NS: [['Angus L. Macdonald', 1945, 1954, 'LIB'], ['Henry Hicks', 1954, 1956, 'LIB'], ['Robert Stanfield', 1956, 1967, 'PC'], ['G.I. Smith', 1967, 1970, 'PC'], ['Gerald Regan', 1970, 1978, 'LIB'], ['John Buchanan', 1978, null, 'PC']],
  PE: [['J. Walter Jones', 1943, 1953, 'LIB'], ['Alex Matheson', 1953, 1959, 'LIB'], ['Walter Shaw', 1959, 1966, 'PC'], ['Alex Campbell', 1966, 1978, 'LIB'], ['Bennett Campbell', 1978, 1979, 'LIB'], ['Angus MacLean', 1979, null, 'PC']],
  NL: [['Joey Smallwood', 1949, 1972, 'LIB'], ['Frank Moores', 1972, 1979, 'PC'], ['Brian Peckford', 1979, null, 'PC']],
});
// Provincial general elections, 1945–1979 (the years a seat could change hands).
export const PROV_ELECTIONS = F({
  BC: [1945, 1949, 1952, 1953, 1956, 1960, 1963, 1966, 1969, 1972, 1975, 1979], AB: [1948, 1952, 1955, 1959, 1963, 1967, 1971, 1975, 1979],
  SK: [1948, 1952, 1956, 1960, 1964, 1967, 1971, 1975, 1978], MB: [1945, 1949, 1953, 1958, 1959, 1962, 1966, 1969, 1973, 1977],
  ON: [1945, 1948, 1951, 1955, 1959, 1963, 1967, 1971, 1975, 1977], QC: [1948, 1952, 1956, 1960, 1962, 1966, 1970, 1973, 1976],
  NB: [1948, 1952, 1956, 1960, 1963, 1967, 1970, 1974, 1978], NS: [1945, 1949, 1953, 1956, 1960, 1963, 1967, 1970, 1974, 1978],
  PE: [1947, 1951, 1955, 1959, 1962, 1966, 1970, 1974, 1978, 1979], NL: [1949, 1951, 1956, 1959, 1962, 1966, 1971, 1972, 1975, 1979],
});
// Federal ministries: a federal minister or parliamentary secretary served the government of the day.
export const FED_GOVERNMENTS = F([['LIB', 1945, 1948, 'Mackenzie King'], ['LIB', 1948, 1957, 'Louis St. Laurent'], ['PC', 1957, 1963, 'John Diefenbaker'], ['LIB', 1963, 1968, 'Lester Pearson'], ['LIB', 1968, 1979, 'Pierre Trudeau']]);
export const FED_ELECTIONS = F([1945, 1949, 1953, 1957, 1958, 1962, 1963, 1965, 1968, 1972, 1974, 1979]);
// Mayors of the sixteen big cities. [name, from, to, firm]. Only firm entries are ever named in play.
export const MAYORS = F({
  Toronto: [['Nathan Phillips', 1955, 1962, true], ['Donald Summerville', 1963, 1963, true], ['Philip Givens', 1963, 1966, true], ['William Dennison', 1967, 1972, true], ['David Crombie', 1973, 1978, true], ['John Sewell', 1978, null, true]],
  Montreal: [['Camillien Houde', 1944, 1954, true], ['Jean Drapeau', 1954, 1957, true], ['Sarto Fournier', 1957, 1960, true], ['Jean Drapeau', 1960, null, true]],
  Vancouver: [['Fred Hume', 1951, 1958, true], ['Tom Alsbury', 1959, 1962, true], ['Bill Rathie', 1963, 1966, true], ['Tom Campbell', 1967, 1972, true], ['Art Phillips', 1973, 1976, true], ['Jack Volrich', 1977, null, true]],
  Calgary: [['Don Mackay', 1950, 1959, true], ['Harry Hays', 1959, 1963, true], ['Grant MacEwan', 1963, 1965, true], ['Jack Leslie', 1965, 1969, true], ['Rod Sykes', 1969, 1977, true], ['Ross Alger', 1977, null, true]],
  Edmonton: [['Elmer Roper', 1959, 1963, true], ['Vincent Dantzer', 1965, 1968, true], ['Ivor Dent', 1968, 1974, true], ['Terry Cavanagh', 1975, 1977, true], ['Cec Purves', 1977, null, true]],
  Winnipeg: [['Garnet Coulter', 1943, 1954, true], ['George Sharpe', 1955, 1956, true], ['Stephen Juba', 1957, 1977, true], ['Robert Steen', 1977, 1979, true]],
  Ottawa: [['Charlotte Whitton', 1951, 1956, true], ['George Nelms', 1957, 1960, true], ['Charlotte Whitton', 1961, 1964, true], ['Don Reid', 1965, 1969, true], ['Kenneth Fogarty', 1970, 1972, true], ['Pierre Benoit', 1972, 1974, true], ['Lorry Greenberg', 1975, 1978, true], ['Marion Dewar', 1978, null, true]],
  Hamilton: [['Lloyd Jackson', 1950, 1962, true], ['Victor Copps', 1963, 1976, true], ['Jack MacDonald', 1977, null, true]],
  'Quebec City': [['Wilfrid Hamel', 1953, 1965, true], ['Gilles Lamontagne', 1965, 1977, true], ['Jean Pelletier', 1977, null, true]],
  Halifax: [['Allan O\'Brien', 1966, 1971, false], ['Walter Fitzgerald', 1971, 1974, false], ['Edmund Morris', 1974, null, true]],
  Regina: [['Henry Baker', 1959, 1970, true], ['Harry Walker', 1971, 1973, false], ['Henry Baker', 1973, 1979, true]],
  Saskatoon: [['Sid Buckwold', 1958, 1963, true], ['Sid Buckwold', 1967, 1971, true], ['Bert Sears', 1972, 1976, false], ['Cliff Wright', 1976, null, true]],
  "St. John's": [['Harry Mews', 1949, 1965, true], ['William Adams', 1966, 1973, true], ['Dorothy Wyatt', 1973, null, true]],
  Victoria: [['Peter Pollen', 1971, 1975, true], ['Michael Young', 1975, 1979, false]],
  London: [['Jane Bigelow', 1972, 1978, true], ['Al Gleeson', 1978, null, true]],
  Windsor: [['Michael Patrick', 1955, 1964, true], ['John Wheelton', 1965, 1969, false], ['Frank Wansbrough', 1970, 1974, false], ['Bert Weeks', 1975, null, true]],
});

// ------------------------------------------------------------------------------------------------ places
// Towns and cities of the period. kind: what the place lives on (drives the "known for" cards and the flavour of
// the biography). paper: the masthead that would profile a local who went to Ottawa. line: one line of the place.
// [name, kind, paper, line]
const P = (rows) => Object.freeze(rows.map(([name, kind, paper, line]) => Object.freeze({ name, kind, paper, line })));
export const PLACES = F({
  NL: P([["St. John's", 'capital', 'the Evening Telegram', 'the harbour, Water Street and the fog that comes up the Narrows'],
    ['Corner Brook', 'mill', 'the Western Star', 'the paper mill on the Humber and the hills behind it'],
    ['Gander', 'transport', 'the Gander Beacon', 'the airport that half the Atlantic once landed at'],
    ['Grand Falls', 'mill', 'the Advertiser', 'a company town built around newsprint'],
    ['Bonavista', 'port', 'the weekly in Clarenville', 'flakes, stages and a cod fishery four hundred years old'],
    ['Labrador City', 'mining', 'the Aurora', 'iron ore, shift whistles and nine months of winter'],
    ['Stephenville', 'transport', 'the Georgian', 'the old American base and the west-coast wind'],
    ['Marystown', 'port', 'the Southern Gazette', 'the shipyard and the Burin Peninsula boats']]),
  PE: P([['Charlottetown', 'capital', 'the Guardian', 'Province House, red sandstone and the harbour ferries'],
    ['Summerside', 'port', 'the Journal-Pioneer', 'the air base, the lobster carnival and Water Street'],
    ['Montague', 'farm', 'the Eastern Graphic', 'potato sheds and the two rivers'],
    ['Souris', 'port', 'the Eastern Graphic', 'the ferry to the Magdalens and the fish plant'],
    ['Alberton', 'farm', 'the Journal-Pioneer', 'fox farms once, potatoes and Irish moss now'],
    ['Kensington', 'farm', 'the Journal-Pioneer', 'the railway station and the red fields around it']]),
  NS: P([['Halifax', 'capital', 'the Chronicle-Herald', 'the harbour, the Citadel and the dockyard'],
    ['Dartmouth', 'city', 'the Chronicle-Herald', 'the refinery, the lakes and the ferry across'],
    ['Sydney', 'mill', 'the Cape Breton Post', 'the steel plant, the coke ovens and the pier'],
    ['Glace Bay', 'mining', 'the Cape Breton Post', 'coal, the Savoy Theatre and the wind off the Atlantic'],
    ['Truro', 'transport', 'the Truro Daily News', 'the railway junction they call the Hub'],
    ['New Glasgow', 'mill', 'the Evening News', 'Pictou County steel, coal and car works'],
    ['Yarmouth', 'port', 'the Vanguard', 'the ferry, the herring seiners and the Acadian shore beyond'],
    ['Lunenburg', 'port', 'the Progress-Enterprise', 'the fish plant, the schooner and the painted houses'],
    ['Antigonish', 'farm', 'the Casket', 'the university, the cathedral and the Highland games'],
    ['Kentville', 'farm', 'the Advertiser', 'the apple orchards of the Annapolis Valley']]),
  NB: P([['Saint John', 'port', 'the Telegraph-Journal', 'the dry dock, the refinery and the Reversing Falls'],
    ['Moncton', 'transport', 'the Moncton Times', 'the CN shops and two languages on Main Street'],
    ['Fredericton', 'capital', 'the Daily Gleaner', 'the Legislature, the university and the elms'],
    ['Bathurst', 'mining', 'the Northern Light', 'the mines, the mill and the Baie des Chaleurs'],
    ['Edmundston', 'mill', 'Le Madawaska', 'the pulp mill and the Republic of Madawaska'],
    ['Campbellton', 'mill', 'the Tribune', 'the Restigouche, the salmon and the sawmills'],
    ['Chatham', 'port', 'the Miramichi Leader', 'the Miramichi, the air base and the lumber wharves'],
    ['Caraquet', 'port', "L'Évangéline", 'the Acadian fishing fleet and the blessing of the boats'],
    ['Woodstock', 'farm', 'the Bugle', 'potato country along the Saint John River']]),
  QC: P([['Montreal', 'city', 'La Presse', 'the port, the mountain and the métro still smelling new'],
    ['Quebec City', 'capital', 'Le Soleil', 'the Grande Allée, the ramparts and the civil service'],
    ['Trois-Rivières', 'mill', 'Le Nouvelliste', 'newsprint, the rue des Forges and the river'],
    ['Sherbrooke', 'city', 'La Tribune', 'the textile mills and the two universities'],
    ['Chicoutimi', 'mill', 'Le Quotidien', 'aluminium, pulp and the Saguenay'],
    ['Hull', 'city', 'Le Droit', 'the E.B. Eddy plant and the federal towers going up'],
    ['Rimouski', 'port', 'Le Progrès-Écho', 'the Lower St. Lawrence and the pilots\' station'],
    ['Rouyn', 'mining', 'La Frontière', 'the Noranda smelter and the Abitibi bush'],
    ['Drummondville', 'mill', 'La Parole', 'textiles and the Saint-François'],
    ['Granby', 'mill', "La Voix de l'Est", 'rubber, tobacco and the zoo'],
    ['Saint-Hyacinthe', 'farm', 'Le Courrier de Saint-Hyacinthe', 'the dairy schools and the market square'],
    ['Thetford Mines', 'mining', 'the Courrier Frontenac', 'asbestos and the grey hills of tailings'],
    ['Gaspé', 'port', 'Le Pharillon', 'cod, the bay and the long road round the peninsula'],
    ['Sept-Îles', 'mining', "L'Avenir", 'the ore docks and the North Shore railway'],
    ['Saint-Georges', 'farm', "L'Éclaireur-Progrès", 'the Beauce, its maple bush and its small manufacturers'],
    ['Joliette', 'farm', "L'Action", 'tobacco fields and the seminary']]),
  ON: P([['Toronto', 'city', 'the Toronto Star', 'Bay Street, the streetcars and the new tower by the lake'],
    ['Ottawa', 'capital', 'the Ottawa Citizen', 'the Hill, the canal and the civil service at five o\'clock'],
    ['Hamilton', 'mill', 'the Hamilton Spectator', 'Stelco, Dofasco and the Mountain'],
    ['London', 'city', 'the London Free Press', 'insurance, the university and the Western Fair'],
    ['Windsor', 'mill', 'the Windsor Star', 'the auto plants and Detroit across the river'],
    ['Sudbury', 'mining', 'the Sudbury Star', 'nickel, the Superstack and the black rock'],
    ['Thunder Bay', 'port', 'the Chronicle-Journal', 'the grain elevators at the head of the lakes'],
    ['Sault Ste. Marie', 'mill', 'the Sault Star', 'Algoma Steel and the locks'],
    ['Kingston', 'city', 'the Whig-Standard', 'limestone, the university and the penitentiary'],
    ['Peterborough', 'mill', 'the Peterborough Examiner', 'General Electric, Quaker Oats and the Lift Lock'],
    ['Kitchener', 'mill', 'the Kitchener-Waterloo Record', 'the rubber plants, the market and Oktoberfest'],
    ['Oshawa', 'mill', 'the Oshawa Times', 'General Motors and the union hall'],
    ['St. Catharines', 'farm', 'the St. Catharines Standard', 'the canal, the vineyards and the peach orchards'],
    ['North Bay', 'transport', 'the North Bay Nugget', 'the railways, the air base and the lake'],
    ['Timmins', 'mining', 'the Daily Press', 'gold, the Hollinger and the hockey rink'],
    ['Sarnia', 'mill', 'the Sarnia Observer', 'Chemical Valley and the bridge to Port Huron'],
    ['Belleville', 'farm', 'the Intelligencer', 'cheddar country on the Bay of Quinte'],
    ['Cornwall', 'mill', 'the Standard-Freeholder', 'the cotton mills, Domtar and the Seaway'],
    ['Owen Sound', 'port', 'the Sun Times', 'the harbour, the grain boats and Grey County beef'],
    ['Chatham', 'farm', 'the Chatham Daily News', 'corn, tomatoes and the canneries of Kent County'],
    ['Brantford', 'mill', 'the Expositor', 'farm implements and the Grand River'],
    ['Kenora', 'mill', 'the Daily Miner and News', 'the paper mill and Lake of the Woods']]),
  MB: P([['Winnipeg', 'capital', 'the Winnipeg Free Press', 'Portage and Main, the rail yards and the North End'],
    ['Brandon', 'farm', 'the Brandon Sun', 'the wheat city, Rosser Avenue and the winter fair'],
    ['Portage la Prairie', 'farm', 'the Daily Graphic', 'the plains, the air base and the vegetable plants'],
    ['Thompson', 'mining', 'the Thompson Citizen', 'nickel, built from nothing in the bush'],
    ['Flin Flon', 'mining', 'the Reminder', 'the smelter stack and houses built on rock'],
    ['Dauphin', 'farm', 'the Dauphin Herald', 'the Ukrainian festival and the parkland farms'],
    ['Steinbach', 'farm', 'the Carillon', 'the Mennonite East Reserve and the car lots'],
    ['Selkirk', 'mill', 'the Selkirk Enterprise', 'the rolling mill and the Red River boats'],
    ['The Pas', 'transport', 'the Opasquia Times', 'the trappers\' festival and the line to Churchill'],
    ['St. Boniface', 'city', 'La Liberté', 'the cathedral, the stockyards and French Manitoba']]),
  SK: P([['Regina', 'capital', 'the Leader-Post', 'the Legislature, the Wheat Pool and the RCMP depot'],
    ['Saskatoon', 'city', 'the Star-Phoenix', 'the university, the bridges and potash money'],
    ['Moose Jaw', 'transport', 'the Times-Herald', 'the CPR yards and the air base'],
    ['Prince Albert', 'mill', 'the Daily Herald', 'the pulp mill, the penitentiary and the gateway north'],
    ['Swift Current', 'farm', 'the Swift Current Sun', 'ranch country and dryland wheat'],
    ['Yorkton', 'farm', 'the Yorkton Enterprise', 'mixed farms and the onion domes of the parkland'],
    ['North Battleford', 'farm', 'the News-Optimist', 'the river, the elevators and the hospital'],
    ['Estevan', 'mining', 'the Mercury', 'lignite coal, oil pumps and the power station'],
    ['Weyburn', 'farm', 'the Weyburn Review', 'wheat, and the town Tommy Douglas preached in'],
    ['Melfort', 'farm', 'the Melfort Journal', 'the Carrot River valley, black soil and rapeseed']]),
  AB: P([['Edmonton', 'capital', 'the Edmonton Journal', 'the Legislature, the refineries and the road north'],
    ['Calgary', 'city', 'the Calgary Herald', 'oil company towers, the Stampede and the foothills'],
    ['Lethbridge', 'farm', 'the Lethbridge Herald', 'irrigation, sugar beets and the high level bridge'],
    ['Red Deer', 'farm', 'the Red Deer Advocate', 'parkland farms halfway between the two cities'],
    ['Medicine Hat', 'mill', 'the Medicine Hat News', 'natural gas, clay works and greenhouses'],
    ['Grande Prairie', 'farm', 'the Daily Herald-Tribune', 'the Peace country, grain and the new gas plants'],
    ['Fort McMurray', 'mining', 'Fort McMurray Today', 'the tar sands and a town that doubles every few years'],
    ['Camrose', 'farm', 'the Camrose Canadian', 'the Lutheran college and the grain country'],
    ['Drumheller', 'mining', 'the Drumheller Mail', 'the old coal valley and the badlands'],
    ['Peace River', 'farm', 'the Record-Gazette', 'the river, the homesteads and the long drive south']]),
  BC: P([['Vancouver', 'city', 'the Vancouver Sun', 'the port, the mountains and the mills on the Fraser'],
    ['Victoria', 'capital', 'the Daily Colonist', 'the Legislature, the Empress and the naval base'],
    ['Kamloops', 'transport', 'the Kamloops Daily Sentinel', 'where the two rivers and the two railways meet'],
    ['Prince George', 'mill', 'the Prince George Citizen', 'three pulp mills and the smell of money'],
    ['Kelowna', 'farm', 'the Kelowna Daily Courier', 'the orchards, the lake and the packing houses'],
    ['Nanaimo', 'port', 'the Nanaimo Daily Free Press', 'the ferry, the old coal seams and the mill at Harmac'],
    ['Trail', 'mining', 'the Trail Daily Times', 'the Cominco smelter on the hill'],
    ['Prince Rupert', 'port', 'the Daily News', 'halibut, canneries and the rain'],
    ['Cranbrook', 'transport', 'the Daily Townsman', 'the Kootenays, the railway and the sawmills'],
    ['Port Alberni', 'mill', 'the Alberni Valley Times', 'the MacMillan Bloedel mills at the head of the inlet'],
    ['New Westminster', 'port', 'the Columbian', 'the Royal City, the river docks and the penitentiary'],
    ['Dawson Creek', 'farm', 'the Peace River Block News', 'Mile Zero and the grain of the Peace']]),
  YT: P([['Whitehorse', 'capital', 'the Whitehorse Star', 'the river, the highway and the territorial offices'],
    ['Dawson City', 'mining', 'the Whitehorse Star', 'the gold creeks and what the rush left behind'],
    ['Faro', 'mining', 'the Whitehorse Star', 'the lead-zinc mine and the road out']]),
  NT: P([['Yellowknife', 'capital', 'News of the North', 'gold mines, float planes and the new capital'],
    ['Hay River', 'transport', 'the Hub', 'the barge terminal and the end of the railway'],
    ['Inuvik', 'transport', 'the Drum', 'the Delta, the utilidors and the oil companies'],
    ['Frobisher Bay', 'transport', 'Nunatsiaq News', 'the airstrip, the bay ice and the Eastern Arctic']]),
});
export const BIG_CITIES = F(Object.keys(MAYORS));
/** What a place is, by name (typed names are plain towns). */
export function placeOf(prov, name) {
  const n = String(name || '').trim().toLowerCase();
  const hit = (PLACES[prov] || []).find((p) => p.name.toLowerCase() === n) || Object.values(PLACES).flat().find((p) => p.name.toLowerCase() === n);
  return hit || (n ? { name: String(name).trim(), kind: 'town', paper: null, line: null } : null);
}

// ------------------------------------------------------------------------------------------------ the offices
// where: 'town' (a municipality), 'seat' (a provincial constituency, named for its town), 'prov' (the province),
//        'riding' (a federal riding or its town), 'none'.
// banner: 'civic' | 'prov' | 'fed' | 'none'.   minAge: the youngest anyone held it.   term: usual years in it.
// weight: stature. files/groups: what the office taught and whom it reached. people: who it leaves behind.
// current: the positions for which this can be the office held today.
export const OFFICES = F({
  trustee: { label: 'School trustee', was: 'school trustee', group: 'local', where: 'town', banner: 'none', minAge: 21, term: 4, weight: 4, mastery: { }, groups: { education: 2 }, local: 3, people: ['old_opponent'] },
  councillor: { label: 'Alderman or councillor', was: 'alderman', group: 'local', where: 'town', banner: 'civic', minAge: 21, term: 4, weight: 6, mastery: { urban_affairs: 15 }, groups: { municipal: 1 }, local: 5, people: ['old_opponent', 'home_organiser'], current: ['candidate', 'organiser', 'business', 'union'] },
  reeve: { label: 'Reeve or warden', was: 'reeve', group: 'local', where: 'town', banner: 'none', minAge: 25, term: 4, weight: 8, mastery: { urban_affairs: 15, agriculture: 10 }, groups: { municipal: 2, farm: 1 }, local: 6, people: ['successor', 'old_opponent'], current: ['mayor'] },
  mayor: { label: 'Mayor', was: 'mayor', group: 'local', where: 'town', banner: 'civic', minAge: 25, term: 4, weight: 12, bigWeight: 26, cityWeight: 18, mastery: { urban_affairs: 30 }, groups: { municipal: 3, business: 1 }, local: 8, people: ['successor', 'old_opponent', 'home_reporter'], current: ['mayor'] },
  member: { label: 'Provincial member', was: 'provincial member', group: 'prov', where: 'seat', banner: 'prov', minAge: 21, term: 4, weight: 10, mastery: { }, groups: {}, local: 5, prov: 12, people: ['old_opponent', 'home_organiser'], current: ['mla'] },
  minister: { label: 'Provincial minister', was: 'provincial minister', group: 'prov', where: 'prov', banner: 'prov', minAge: 28, term: 4, weight: 20, governs: true, mastery: { }, groups: {}, local: 3, prov: 20, people: ['cabinet_colleague', 'old_opponent', 'home_reporter'], current: ['mla'], portfolio: true },
  opposition: { label: 'Leader of the Opposition in a province', was: 'Leader of the Opposition', group: 'prov', where: 'prov', banner: 'prov', minAge: 30, term: 4, weight: 26, opposes: true, mastery: { constitution: 15 }, groups: {}, prov: 24, people: ['cabinet_colleague', 'home_organiser', 'home_reporter'], current: ['mla'] },
  premier: { label: 'Premier', was: 'Premier', group: 'prov', where: 'prov', banner: 'prov', minAge: 32, term: 6, weight: 45, governs: true, chair: true, mastery: { constitution: 35, energy: 20, finance: 15 }, groups: { business: 1 }, prov: 38, people: ['successor', 'old_opponent', 'cabinet_colleague', 'home_organiser', 'home_reporter'] },
  party_leader: { label: 'Leader of a provincial party', was: 'provincial party leader', group: 'prov', where: 'prov', banner: 'prov', minAge: 28, term: 5, weight: 14, mastery: { }, groups: {}, prov: 15, people: ['successor', 'home_organiser'], current: ['mla', 'organiser'] },
  former_mp: { label: 'Member of Parliament, in an earlier Parliament', was: 'Member of Parliament', group: 'fed', where: 'riding', banner: 'fed', minAge: 21, term: 5, weight: 12, mastery: { }, groups: {}, local: 5, caucus: 6, people: ['old_opponent', 'home_organiser'] },
  parl_sec: { label: 'Parliamentary secretary', was: 'parliamentary secretary', group: 'fed', where: 'none', banner: 'fed', minAge: 25, term: 2, weight: 16, fedGov: true, mastery: { }, groups: {}, caucus: 8, people: ['cabinet_colleague'], portfolio: true },
  fed_minister: { label: 'Federal cabinet minister', was: 'minister of the Crown', group: 'fed', where: 'none', banner: 'fed', minAge: 30, term: 4, weight: 30, fedGov: true, mastery: { }, groups: {}, caucus: 10, people: ['cabinet_colleague', 'old_opponent', 'home_reporter'], portfolio: true },
  senator: { label: 'Senator', was: 'senator', group: 'fed', where: 'none', banner: 'fed', minAge: 30, term: 8, weight: 16, mastery: { }, groups: {}, caucus: 8, people: ['cabinet_colleague'] },
  riding_president: { label: 'Riding association president', was: 'riding association president', group: 'party', where: 'riding', banner: 'fed', minAge: 21, term: 4, weight: 5, mastery: {}, groups: {}, base: 6, people: ['home_organiser'], current: ['candidate', 'organiser', 'staffer', 'business', 'union', 'lobbyist'] },
  party_president: { label: 'President of the party in a province', was: 'provincial party president', group: 'party', where: 'prov', banner: 'fed', minAge: 28, term: 3, weight: 12, mastery: {}, groups: {}, base: 10, prov: 6, people: ['home_organiser', 'old_opponent'], current: ['organiser', 'staffer', 'business'] },
  national_president: { label: 'National president of the party', was: 'national party president', group: 'party', where: 'none', banner: 'fed', minAge: 32, term: 3, weight: 20, mastery: {}, groups: {}, base: 14, caucus: 5, people: ['home_organiser', 'old_opponent'] },
  union_head: { label: 'Union president', was: 'union president', group: 'outside', where: 'town', banner: 'none', minAge: 25, term: 6, weight: 10, mastery: { labour: 35 }, groups: { labour: 4, business: -2 }, people: ['old_opponent', 'home_organiser'], current: ['union'], scale: true },
  business_head: { label: 'President of a board of trade or business association', was: 'board of trade president', group: 'outside', where: 'town', banner: 'none', minAge: 28, term: 3, weight: 9, mastery: { finance: 20 }, groups: { business: 4, labour: -1 }, people: ['home_organiser'], current: ['business', 'lobbyist'], scale: true },
  farm_head: { label: 'Head of a farm organisation', was: 'farm organisation president', group: 'outside', where: 'prov', banner: 'none', minAge: 28, term: 5, weight: 10, mastery: { agriculture: 35, transport: 10 }, groups: { farm: 4 }, prov: 6, people: ['home_organiser', 'old_opponent'], current: ['lobbyist', 'candidate', 'organiser'] },
  officer: { label: 'Military officer', was: 'officer', group: 'outside', where: 'none', banner: 'none', minAge: 20, term: 12, weight: 7, mastery: { defence: 35, external: 10 }, groups: { veterans: 4 }, people: [] },
  broadcaster: { label: 'Broadcaster', was: 'broadcaster', group: 'outside', where: 'town', banner: 'none', minAge: 20, term: 8, weight: 9, mastery: { communications: 25 }, groups: {}, local: 5, profile: 4, press: 6, people: ['home_reporter'] },
  editor: { label: 'Newspaper editor or publisher', was: 'newspaper editor', group: 'outside', where: 'town', banner: 'none', minAge: 24, term: 8, weight: 9, mastery: { communications: 20 }, groups: {}, local: 4, press: 8, people: ['home_reporter'] },
  professor: { label: 'Professor', was: 'professor', group: 'outside', where: 'town', banner: 'none', minAge: 26, term: 10, weight: 6, mastery: { }, groups: { education: 2 }, people: [], pickFile: true },
  clergy: { label: 'Minister, priest or rabbi', was: 'clergyman', group: 'outside', where: 'town', banner: 'none', minAge: 24, term: 10, weight: 6, mastery: { }, groups: { churches: 3 }, local: 5, people: ['home_organiser'] },
  chief: { label: 'Band chief or councillor', was: 'band chief', group: 'outside', where: 'town', banner: 'none', minAge: 21, term: 6, weight: 10, mastery: { indian_affairs: 40 }, groups: { indigenous: 4 }, local: 6, people: ['successor', 'home_organiser'] },
  crown: { label: 'Crown prosecutor', was: 'Crown prosecutor', group: 'outside', where: 'town', banner: 'none', minAge: 26, term: 6, weight: 7, mastery: { justice: 35 }, groups: {}, local: 3, people: ['home_reporter'] },
  mandarin: { label: 'Senior civil servant', was: 'senior civil servant', group: 'outside', where: 'none', banner: 'none', minAge: 32, term: 8, weight: 9, mastery: { finance: 15 }, groups: {}, people: ['cabinet_colleague'], pickFile: true },
  coop: { label: 'Director of a co-operative, credit union or caisse populaire', was: 'co-operative director', group: 'outside', where: 'town', banner: 'none', minAge: 25, term: 6, weight: 6, mastery: { finance: 15, regional_development: 10 }, groups: { farm: 1, community: 2 }, local: 5, people: ['home_organiser'] },
  other: { label: 'Something else', was: 'office holder', group: 'outside', where: 'town', banner: 'none', minAge: 21, term: 5, weight: 6, mastery: {}, groups: {}, local: 3, people: ['home_organiser'], titled: true, pickFile: true },
});
export const OFFICE_GROUPS = F({ local: 'At home', prov: 'In the province', fed: 'In Ottawa', party: 'In the party', outside: 'Outside politics' });
export const BEGAN = F({ elected: 'elected', acclaimed: 'acclaimed', appointed: 'appointed' });
export const ENDED = F({ retired: 'stepped down', defeated: 'was defeated', resigned_federal: 'resigned to run federally', moved_on: 'moved on', still: 'still serving' });
// Titles a provincial or federal minister might have carried, each with the file it teaches.
export const PORTFOLIOS = F({
  prov: [['Agriculture', 'agriculture'], ['Education', null], ['Health', 'health'], ['Highways', 'transport'], ['Labour', 'labour'], ['Municipal Affairs', 'urban_affairs'], ['Natural Resources', 'energy'], ['the Attorney General\'s department', 'justice'], ['Finance', 'finance'], ['Fisheries', 'fisheries'], ['Intergovernmental Affairs', 'constitution'], ['Industry', 'regional_development'], ['the Environment', 'environment']],
  fed: [['Agriculture', 'agriculture'], ['Fisheries', 'fisheries'], ['Labour', 'labour'], ['Transport', 'transport'], ['National Defence', 'defence'], ['National Health and Welfare', 'health'], ['Justice', 'justice'], ['External Affairs', 'external'], ['Energy, Mines and Resources', 'energy'], ['Regional Economic Expansion', 'regional_development'], ['Indian Affairs and Northern Development', 'indian_affairs'], ['Communications', 'communications'], ['Urban Affairs', 'urban_affairs'], ['the Environment', 'environment']],
});
// Scale for a union, business or farm leadership: a local, a provincial body or a national one.
export const SCALES = F({ local: { label: 'a local', mult: 0.6 }, provincial: { label: 'a provincial body', mult: 1.5 }, national: { label: 'a national body', mult: 2.2 } });

// "Known for" cards: by office group, then by the kind of place. {place}, {prov} and {paper} are filled in.
export const KNOWN_FOR = F({
  mayor: {
    any: ['holding the mill rate three years running', 'the new arena', 'paving the last gravel streets', 'bringing the council to order', 'the fight with the province over the grants', 'a sewage plant nobody wanted to pay for', 'the new library', 'the industrial park on the edge of town'],
    port: ['the harbour redevelopment', 'the fishermen\'s wharf Ottawa finally paid for'], mill: ['keeping the mill open through the lay-offs', 'housing for the shift workers'], mining: ['the miners\' housing', 'a new hospital wing after the accident'],
    farm: ['the new grain terminal road', 'the winter fair'], capital: ['the fight over the downtown expressway', 'the new city hall'], city: ['stopping the expressway', 'the transit expansion', 'public housing downtown'], transport: ['the airport terminal', 'saving the rail shops'], town: ['the rink', 'the waterworks'],
  },
  councillor: { any: ['the crosswalk at the school', 'asking where the money went', 'the ward nobody else would knock on', 'a by-law on absentee landlords', 'the bus route to the plant', 'never missing a meeting', 'the park by the river'] },
  reeve: { any: ['the county road program', 'the drainage scheme', 'holding the line on taxes', 'the consolidated school', 'the bridge the province kept promising'] },
  trustee: { any: ['the new high school', 'keeping the country schools open', 'French classes from grade four', 'the teachers\' settlement', 'the school bus routes', 'the vocational wing'] },
  member: { any: ['the highway finally twinned', 'questions the minister could not answer', 'the hospital grant', 'the constituency clinic every Saturday', 'breaking ranks once, on principle', 'the bridge', 'a private member\'s bill on tenants'] },
  minister: { any: ['the department run without a scandal or a headline', 'a bill carried through a hostile House', 'the federal-provincial agreement', 'the estimates defended line by line', 'a reorganisation the civil service still grumbles about', 'the program everyone now takes for granted'] },
  opposition: { any: ['the filibuster on the budget', 'rebuilding a caucus of six', 'the question that brought down a minister\'s estimates', 'a campaign that came closer than anyone expected', 'holding the party together after the defeat'] },
  premier: { any: ['the First Ministers\' Conference where the province would not sign', 'the balanced budgets', 'the resource royalties fight with Ottawa', 'the hospital and school building years', 'the power corporation', 'bringing the province into medicare', 'the highways', 'the language settlement', 'the fight over the Crow rate'] },
  party_leader: { any: ['keeping the party alive between elections', 'the best result in a generation', 'a convention speech people still quote', 'candidates in every riding for the first time'] },
  former_mp: { any: ['the private member\'s bill', 'committee work nobody saw', 'the riding file that got the wharf built', 'a speech on the flag', 'the question on the pipeline', 'answering every letter'] },
  senator: { any: ['the committee report that changed a bill', 'sober second thought, exercised', 'the inquiry into poverty', 'never missing a sitting'] },
  parl_sec: { any: ['carrying the minister\'s bill through committee', 'answering in the House when the minister would not', 'the consultations across the country'] },
  fed_minister: { any: ['the bill that carries the department\'s name', 'the estimates fight', 'the federal-provincial conference', 'the white paper', 'a department turned around'] },
  riding_president: { any: ['signing up four hundred members in a winter', 'the nomination meeting that filled the arena', 'paying off the campaign debt', 'the best-organised polls in the province'] },
  party_president: { any: ['the convention', 'a fundraising drive that cleared the debt', 'finding candidates where the party had none', 'the leadership review that did not blow up'] },
  national_president: { any: ['the national convention', 'the party constitution', 'peace between the leader\'s office and the provinces', 'the membership drive'] },
  union_head: { any: ['the strike that held for eleven weeks', 'the first contract with a dental plan', 'the safety committee after the accident', 'the wildcat talked back to work', 'organising the plant nobody could organise', 'the pension fight'] },
  business_head: { any: ['the industrial park', 'the brief to the royal commission', 'the downtown revival', 'the trade mission', 'fighting the freight rates'] },
  farm_head: { any: ['the freight rates fight', 'the marketing board', 'the delegation to Ottawa over the quotas', 'the crop insurance plan', 'the tractor demonstration at the Legislature'] },
  officer: { any: ['Korea', 'the peacekeeping tour in Cyprus', 'the NATO brigade in Germany', 'the long patrols of the North Atlantic', 'the base that was home for six years', 'the flood relief'] },
  broadcaster: { any: ['the open-line show', 'the supper-hour news', 'the hockey broadcasts', 'the farm report', 'the interview the Premier walked out of'] },
  editor: { any: ['the editorial page', 'the series on the housing', 'a libel suit won', 'printing the council minutes in full', 'the campaign for the bridge'] },
  professor: { any: ['the book on federalism', 'the royal commission research', 'lectures students queued for', 'the report the government shelved'] },
  clergy: { any: ['the food bank', 'the refugee sponsorship', 'sermons that named names', 'the housing co-operative', 'the Sunday broadcast'] },
  chief: { any: ['the land claim', 'the band school', 'the brief on the White Paper', 'the fishing rights case', 'the housing program'] },
  crown: { any: ['the fraud trial', 'never losing a jury', 'the inquiry into the jail'] },
  mandarin: { any: ['the tax reform file', 'the federal-provincial fiscal arrangements', 'the department nobody else could manage', 'the royal commission secretariat'] },
  coop: { any: ['the new branch', 'the fishermen\'s co-operative', 'the housing loans', 'keeping the elevator in local hands'] },
  other: { any: ['the work itself', 'getting things done quietly', 'the campaign that put the town on the map'] },
});
