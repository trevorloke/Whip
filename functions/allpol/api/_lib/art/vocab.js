// The closed vocabulary of live art (style bible, "Live art on the server"). Every live picture is asked for as
// {kind, slots}; each slot value must be one of the words below, and the prompt is built only from the sentences
// written here and the fixed blocks of style.js. No riding name, character name, party, slogan, headline, post or
// model output is ever an input. None of the kinds has a person in the foreground: nobody reviews a live picture,
// so live pictures are figureless places, rooms and vehicles. Subjects avoid things that carry lettering (shop
// fronts, kiosks, placards, clocks, licence plates). No proper name of a person appears anywhere in this file.
//
// Pure module, no imports. Changing a sentence here changes the picture but not the cache key; bump STYLE_VERSION
// in style.js when a change should replace pictures already made.

const F = Object.freeze;

export const SEASONS = F(['spring', 'summer', 'autumn', 'winter']);

// --------------------------------------------------------------------------------------------- riding_plate

export const REGION_TEXT = F({
  atlantic: 'A small place on the Atlantic coast of Canada: rocky shore, spruce on the headlands, wooden houses painted in strong plain colours, a white church with a square tower.',
  quebec: 'A small place in Quebec: steep tin roofs, stone houses with dormer windows, a tall silver church steeple, long narrow fields running back from a wide river.',
  ontario: 'A small place in southern Ontario: red-brick houses with gingerbread trim, a limestone town hall, maple trees, a water tower, a stretch of lake in the distance.',
  toronto: 'A large Canadian city on a great lake: a cluster of plain new office towers behind rows of older brick houses, streetcar wires, a broad lake under a wide sky.',
  prairie: 'A place on the Canadian prairie: flat land to a very wide horizon, wooden grain elevators by a railway line, shelterbelts of poplar, an enormous sky.',
  alberta: 'A place in Alberta: rolling foothills, the Rocky Mountains pale on the western horizon, ranch fences, a pumpjack nodding in a far field.',
  bc: 'A place in British Columbia: dark forested mountains dropping to a deep inlet, cedar and fir, low cloud on the peaks.',
  north: 'A place in the Canadian North: bare rock and black spruce, a frozen or open lake, low wooden buildings on posts, a single gravel airstrip.',
});

export const SETTING_TEXT = F({
  port: 'The town is a working harbour: a long breakwater, fishing boats tied up at a wharf, plain sheds on pilings, stacked lobster traps and nets.',
  farm: 'The view is farm country: a barn and a silo, a farmhouse with a porch, fields in strips, a gravel concession road running straight away.',
  mill_town: 'The town is a mill town: a big pulp or paper mill by the river with a tall plain chimney and drifting steam, rows of company houses up the slope.',
  mining_town: 'The town is a mining town: a steel headframe over the mine, slag heaps, rows of small houses on bare rock, a railway spur.',
  suburb: 'The view is a new suburb: curving streets of split-level and bungalow houses, young trees, carports with plain station wagons, a shopping plaza roof in the distance.',
  downtown: 'The view is the centre of town: older stone and brick blocks with plain blank windows, a wide main street with parked cars, overhead wires, a domed public building.',
  northern: 'The place is a small northern settlement: a few houses among the trees, a float plane at a dock, a canoe pulled up on the shore, woodsmoke.',
  resort: 'The place is cottage country: a lake with cottages and docks, a wooden boathouse, a rowboat, pine trees on rocky points.',
});

export const SEASON_PLATE_TEXT = F({
  spring: 'Spring: thaw and fresh green, puddles on the road, a pale clear sky.',
  summer: 'High summer: deep greens, warm afternoon light, long shadows.',
  autumn: 'Autumn: maples in red and ochre, a low gold sun, a few bare branches.',
  winter: 'Winter: deep snow on roofs and fields, smoke from chimneys, a cold blue sky.',
});

export const VARIANT_TEXT = F({
  1: 'Seen from a rise above the town, looking across it.',
  2: 'Seen at ground level from the edge of town, looking along the road.',
});

// --------------------------------------------------------------------------------------------- venue_plate

export const VENUE_TEXT = F({
  arena: 'An empty hockey arena made ready for a political rally: a plain stage at one end, rows of folding chairs on boards over the ice, tiers of empty seats, bunting in cream and ochre.',
  ballroom: 'An empty hotel ballroom made ready for an election-night party: a low stage with a lectern, round tables with white cloths, chandeliers, plain cream and ochre streamers.',
  legion_hall: 'An empty community hall made ready for a nomination meeting: a small stage, rows of wooden folding chairs, a coffee urn on a trestle table, plain cream and ochre bunting.',
  school_gym: 'An empty high-school gymnasium made ready for a riding meeting: folding chairs on the polished floor, climbing bars on the walls, a portable stage with a microphone stand.',
  hotel_suite: 'An empty hotel suite used as a campaign headquarters for the night: a television on a cart, telephones on a long table, coffee cups, an armchair by the window.',
  conference_hall: 'An empty convention hall made ready for a party convention: a long raised stage, delegate chairs in blocks, plain standards on poles, plain cream, ochre and near-black hangings.',
});

export const CITY_SIZE_TEXT = F({
  town: 'It is in a small town, the building modest and a little worn.',
  city: 'It is in a mid-sized city, the building solid and well kept.',
  metropolis: 'It is in one of the largest cities in the country, the building big and grand.',
});

export const LIGHT_TEXT = F({
  day: 'Daylight comes through high windows.',
  night: 'It is night: warm stage lights, dark corners, the windows black.',
});

export const SEASON_VENUE_TEXT = F({
  spring: 'Coats hang on a rack by the door, damp from spring rain.',
  summer: 'The doors are propped open to a summer evening.',
  autumn: 'A few fallen leaves have blown in at the door.',
  winter: 'Snow is melting off the boots lined up by the door.',
});

// --------------------------------------------------------------------------------------------- trip_postcard

// The destinations of the Uplands departures board (allpol/engine/airport.js), each written as a view. The city is
// named; no person, flag, emblem or sign is. airport.js names the place in its trips; tripDestination() on the
// client maps that place to one of these ids.
export const DESTINATION_TEXT = F({
  washington: 'Washington, D.C.: a broad mall of lawns and elms, a white domed capitol at the far end, a tall plain obelisk.',
  new_york: 'New York: the towers of lower Manhattan seen across the harbour from the water, ferries in the foreground.',
  boston: 'Boston: red-brick rowhouses on a steep street, a gold dome on the hill, the river beyond.',
  hartford: 'Hartford, Connecticut: a gilded-domed state house among plain office blocks, a broad river.',
  portland_maine: 'Portland, Maine: a working waterfront of brick warehouses and fishing piers, a lighthouse on a rocky point.',
  seattle: 'Seattle: a tall needle-shaped tower over a hilly city, a snow-capped volcano far off, ferries on the sound.',
  minneapolis: 'Minneapolis: stone flour mills and a long stone arch bridge over the falls of a great river.',
  detroit: 'Detroit: a river with a city of tall towers on the far bank, a long freighter passing.',
  pittsburgh: 'Pittsburgh: steel bridges where two rivers meet, mills and smoke along the banks, steep green hills.',
  atlantic_city: 'Atlantic City: a long wooden boardwalk by the sea, old grand hotels behind it, a pier.',
  miami_beach: 'Miami Beach: pastel low hotels behind a white beach, palm trees, turquoise sea.',
  new_orleans: 'New Orleans: old two-storey houses with iron balconies, a broad brown river with a paddle steamer.',
  san_diego: 'San Diego: a bay of sailboats, palm trees, white stucco buildings with red tile roofs, dry hills.',
  santa_fe: 'Santa Fe: low adobe buildings in warm earth colours, a dirt plaza, blue mountains behind.',
  williamsburg: 'Williamsburg, Virginia: a restored colonial town of red brick and white wood, a green with old trees.',
  mexico_city: 'Mexico City: a vast stone square before a cathedral, volcanoes faint on the horizon.',
  nassau: 'Nassau: pastel colonial buildings on a harbour of clear turquoise water, a white cruise ship.',
  caracas: 'Caracas: a city of white towers in a green mountain valley, a high ridge above.',
  sao_paulo: 'São Paulo: a sea of tall concrete towers to the horizon under a hazy sky.',
  london: 'London: the Thames with a Gothic palace and its clock tower on the far bank, the clock dial a plain blank disc, low barges on the river.',
  blackpool: 'Blackpool: an iron tower over a seaside promenade, piers out into a grey sea, a long sandy beach.',
  brighton: 'Brighton: a white seafront of terraces and an onion-domed pavilion, a long pier on a pebble beach.',
  aberdeen: 'Aberdeen: grey granite buildings by a harbour full of supply ships for the North Sea oil rigs.',
  paris: 'Paris: grey stone boulevards with mansard roofs, an iron lattice tower beyond the river.',
  versailles: 'Versailles: an immense formal garden of clipped hedges and long pools before a golden palace.',
  lyon: 'Lyon: two rivers below a hill crowned by a white basilica, old houses in ochre and rose.',
  brussels: 'Brussels: a great square of gilded guildhalls with steep gables and a tall Gothic spire.',
  the_hague: 'The Hague: a medieval brick hall beside a still pond, plain gabled buildings around it.',
  haarlem: 'Haarlem: a canal with tall gabled brick houses, a windmill, a great church tower.',
  bonn: 'Bonn: a quiet town on the Rhine, plain modern government buildings among trees, barges on the river.',
  dusseldorf: 'Düsseldorf: a riverside promenade on the Rhine, an old town of steep roofs, a slender broadcasting tower.',
  munich: 'Munich: twin onion-domed church towers over steep red roofs, the Alps pale on the horizon.',
  kiel: 'Kiel: a long fjord full of sailing boats and ferries, cranes of a shipyard on the far shore.',
  west_berlin: 'West Berlin: a wide tree-lined avenue, a ruined church spire beside a modern bell tower.',
  vienna: 'Vienna: a ring of grand stone buildings and parks, a steep patterned cathedral roof.',
  geneva: 'Geneva: a lake with a tall jet of water, mountains behind, white steamers at a quay.',
  davos: 'Davos: an alpine town in deep snow, steep forested slopes, a funicular line up the mountain.',
  venice: 'Venice: a lagoon of gondolas and water buses before a domed church and a tall brick bell tower.',
  rome: 'Rome: domes and terracotta roofs at sunset, umbrella pines, an ancient ruined arena.',
  padua: 'Padua: arcaded streets, a great market hall with a curved roof, Byzantine domes.',
  madrid: 'Madrid: a wide boulevard of grand domed buildings, a fountain in a roundabout, a hot white sky.',
  lisbon: 'Lisbon: hills of pastel houses and red roofs falling to a wide river estuary, a yellow tram.',
  oslo: 'Oslo: a fjord with islands, a brick city hall with two square towers, wooden boats.',
  stockholm: 'Stockholm: an old town of ochre and rust buildings on islands, copper spires, water everywhere.',
  helsinki: 'Helsinki: a white neoclassical cathedral with green domes above a harbour of ferries.',
  prague: 'Prague: a castle and cathedral above a river, a stone bridge lined with dark statues, many spires.',
  tokyo: 'Tokyo: a dense city of plain modern towers, an orange lattice tower, a temple roof among trees.',
  sapporo: 'Sapporo: a snowy grid city with a white wooden clock-tower hall, the clock dial a plain blank disc, mountains behind.',
  peking: 'Peking: a vast open square before a red gate tower with golden roofs, many bicycles in the distance.',
  manila: 'Manila: a long bay at sunset, palm-lined boulevard, old stone walls of the walled city.',
  kuala_lumpur: 'Kuala Lumpur: domed Moorish buildings with arches beside a river, palms, a green hill.',
  riyadh: 'Riyadh: low mud-brick and new white buildings in a desert city, a water tower shaped like a mushroom.',
  lagos: 'Lagos: a lagoon with a long bridge, a cluster of towers, palms and wooden canoes.',
  nairobi: 'Nairobi: a city of modern towers rising from a green plateau, acacia trees, a game plain beyond.',
  lusaka: 'Lusaka: a wide avenue of jacaranda trees in purple bloom, low modern buildings, red earth.',
  wellington: 'Wellington: a harbour ringed by steep green hills of wooden houses, a cable car line.',
  suva: 'Suva: a harbour of a tropical island, colonial buildings, palms, green mountains in cloud.',
  abroad: 'A foreign capital seen from a hotel window: old stone roofs, a river, an airliner climbing far off.',
});

export const SEASON_TRIP_TEXT = F({
  spring: 'Spring, with blossom on the trees.',
  summer: 'Summer, bright and clear.',
  autumn: 'Autumn, with turning leaves and soft light.',
  winter: 'Winter, cold and clear; where the climate is warm, a dry bright day.',
});

// --------------------------------------------------------------------------------------------- wire_scene

// About forty figureless subjects for news pictures: buildings, landscapes, empty rooms, vehicles at a distance.
export const SCENE_TEXT = F({
  hill_centre_block: 'the Gothic Revival parliament buildings in Ottawa seen from across the river, the tall central tower, its clock dial a plain blank disc.',
  hill_lawn: 'the empty front lawn of the parliament buildings in Ottawa and the long walk up to the central tower.',
  commons_empty: 'an empty debating chamber of green benches in facing rows, carved wood panelling, a canopied chair at the far end.',
  senate_empty: 'an empty upper-house chamber of red benches and gilded ceiling, a throne on a dais.',
  committee_room: 'an empty parliamentary committee room: a long table with microphones, water jugs, tall leaded windows.',
  cabinet_room: 'an empty cabinet room: an oval table with leather chairs, a fireplace, heavy curtains.',
  supreme_court: 'a severe stone courthouse with a steep copper roof on a bluff over a river.',
  central_bank: 'the plain granite front of a central bank building on a wide street, heavy bronze doors closed.',
  governor_residence: 'a long stone vice-regal residence at the end of a curving drive through snowy parkland.',
  press_room: 'an empty press room: rows of desks with typewriters under hooded lamps, telephones, scattered blank papers.',
  oil_refinery: 'an oil refinery at dusk: tanks, towers and pipework, a flare burning.',
  pumpjacks: 'pumpjacks in a flat wheat field, a gravel lease road, a wide sky.',
  oil_rig: 'an offshore drilling rig in a grey heaving sea, a supply ship alongside.',
  gas_pumps: 'an empty rural gas station: two old pumps under a flat canopy, a puddle on the concrete, the price wheels hidden in shadow.',
  car_plant: 'a car assembly plant from the outside: long low factory sheds, a car park full of identical sedans, rail cars loaded with new cars.',
  steel_mill: 'a steel mill by a bay: blast furnaces and smokestacks, an ore boat at the dock.',
  factory_gate: 'a closed factory gate: chain-link fence, an empty guard hut, a car park with a few cars.',
  housing_street: 'a street of new tract houses under construction: frames, plywood, mud, a parked pickup truck.',
  apartment_towers: 'concrete apartment slabs on the edge of a city, a bare playground, a parking lot.',
  grain_elevators: 'a row of wooden prairie grain elevators beside the tracks, a long train of hopper cars.',
  grain_ship: 'a lake freighter loading grain at a terminal elevator, gulls, a breakwater.',
  wheat_field: 'a combine harvester at work far off in an endless wheat field, a cloud of dust.',
  farm_yard: 'an empty farmyard: a barn, a silo, old machinery lined up in rows for an auction.',
  fishing_wharf: 'a fishing wharf in an Atlantic outport: boats tied up, stacked traps, a fish plant on pilings.',
  pacific_harbour: 'a Pacific coast harbour: seiners and gillnetters at a float, forested mountains behind.',
  pulp_mill: 'a pulp mill by a river, steam pouring from it, log booms on the water.',
  lake_acid: 'a still northern lake, unnaturally clear, dead trees along the shore, a smelter chimney far away.',
  hospital: 'the front of a large hospital: a curved driveway, an ambulance parked at the doors.',
  church_basement: 'an empty church hall: folding chairs set out in rows, a coffee urn, a piano against the wall.',
  school_gym: 'an empty school gymnasium set up as a polling station: plain cardboard voting screens on tables, a ballot box.',
  ballot_boxes: 'ballot boxes stacked on a table in an empty hall, seals on their lids, under bare bulbs.',
  convention_floor: 'an empty convention floor after the vote: scattered paper, fallen balloons, rows of chairs out of line.',
  campaign_bus: 'a campaign bus parked on a small-town street in the evening, its windows dark.',
  campaign_plane: 'a chartered propeller airliner on a small-town airstrip, steps down, a fuel truck.',
  airfield: 'a military airfield in snow: a long runway, hangars, a bomber far off on the apron.',
  embassy_gate: 'a closed iron gate in a high wall on a hot foreign street, a guard post, palm trees.',
  conference_table: 'an empty conference table set for a meeting of first ministers: blank cards at each place, water glasses, microphones.',
  podium_empty: 'an empty podium with a cluster of microphones in a hotel meeting room, television lights on stands.',
  flag_half_mast: 'a plain flag on a tall pole lowered to half mast against a grey sky, bare trees.',
  border_crossing: 'a quiet road crossing on the long border: a low inspection booth, a barrier arm, flat farmland.',
  rail_yard: 'a railway yard in winter: freight cars, a diesel locomotive, a signal gantry, steam rising.',
  highway_winter: 'a two-lane highway through spruce forest in winter, a transport truck far away in the snow.',
});

export const SEASON_WIRE_TEXT = F({
  spring: 'Early spring: grey melting snow, bare trees.',
  summer: 'Summer: hard sun and dark shadows.',
  autumn: 'Autumn: overcast, wet leaves on the ground.',
  winter: 'Deep winter: snow, frost, low grey light.',
});

export const DECADE_TEXT = F({
  '1970s': 'Everything in view is of the late 1970s.',
  '1980s': 'The newest cars and buildings in view are of the 1980s.',
  '1990s': 'The newest cars and buildings in view are of the early 1990s.',
  '2000s': 'The newest cars and buildings in view are of the early 2000s.',
});

// --------------------------------------------------------------------------------------------- kinds

/**
 * Each kind: its picture family (the style.js blocks), the aspect it is made at, its slots in prompt order with the
 * values each may take, and how the sentence is put together from the tables above.
 */
export const KINDS = F({
  riding_plate: F({
    family: 'plate',
    aspect: '3:2',
    slots: F({ region: F(Object.keys(REGION_TEXT)), setting: F(Object.keys(SETTING_TEXT)), season: SEASONS, variant: F(['1', '2']) }),
    sentence: (s) => [REGION_TEXT[s.region], SETTING_TEXT[s.setting], SEASON_PLATE_TEXT[s.season], VARIANT_TEXT[s.variant]].join(' '),
  }),
  venue_plate: F({
    family: 'plate',
    aspect: '2:1',
    slots: F({ venue: F(Object.keys(VENUE_TEXT)), city_size: F(Object.keys(CITY_SIZE_TEXT)), light: F(Object.keys(LIGHT_TEXT)), season: SEASONS }),
    sentence: (s) => [VENUE_TEXT[s.venue], CITY_SIZE_TEXT[s.city_size], LIGHT_TEXT[s.light], SEASON_VENUE_TEXT[s.season], 'Nobody is in the room yet.'].join(' '),
  }),
  trip_postcard: F({
    family: 'plate',
    aspect: '3:2',
    slots: F({ destination: F(Object.keys(DESTINATION_TEXT)), season: SEASONS }),
    sentence: (s) => ['A travel postcard view.', DESTINATION_TEXT[s.destination], SEASON_TRIP_TEXT[s.season]].join(' '),
  }),
  wire_scene: F({
    family: 'wire',
    aspect: '3:2',
    slots: F({ scene: F(Object.keys(SCENE_TEXT)), season: SEASONS, decade: F(Object.keys(DECADE_TEXT)) }),
    sentence: (s) => [SCENE_TEXT[s.scene].replace(/^./, (c) => c.toUpperCase()), SEASON_WIRE_TEXT[s.season], DECADE_TEXT[s.decade], 'Nobody is in the picture.'].join(' '),
  }),
});

/** Every combination of a kind's slots (for tests and the owner's trial list). */
export function* combinations(kind) {
  const k = KINDS[kind];
  if (!k) return;
  const names = Object.keys(k.slots);
  const walk = function* (i, acc) {
    if (i === names.length) { yield { ...acc }; return; }
    for (const v of k.slots[names[i]]) yield* walk(i + 1, { ...acc, [names[i]]: v });
  };
  yield* walk(0, {});
}
