// The closed vocabulary of live art (API.md, "POST /art"; the look is design/STYLE-2.md). Every live picture is asked
// for as {kind, slots}; each slot value must be one of the words below, and the prompt is built only from the
// sentences written here and the fixed blocks of style.js. No riding name, character name, party, slogan, headline,
// post or model output is ever an input. Nobody reviews a live picture, so three things are never asked for: a person
// in the foreground, anything that carries lettering (shop fronts, kiosks, placards, clocks, licence plates), and a
// real, recognisable building. A real building is only ever a real photograph: the parliament buildings and their
// rooms, the courts, the bank and the residences are not on the list of scenes at all, and a trip is a street, a shore
// or a harbour of the kind the city has, with neither the city's name nor its landmarks in the prompt
// (functions-test/art-prompts.test.mjs checks every sentence against allpol/tools/art/real-buildings.mjs).
//
// Pure module, no imports. Changing a sentence here changes the picture but not the cache key; bump STYLE_VERSION
// in style.js when a change should replace pictures already made.

const F = Object.freeze;

export const SEASONS = F(['spring', 'summer', 'autumn', 'winter']);

// --------------------------------------------------------------------------------------------- riding_plate

export const REGION_TEXT = F({
  atlantic: 'a small place on the Atlantic coast of Canada, rocky shore, spruce on the headlands, painted clapboard houses, a plain white wooden church.',
  quebec: 'a small place in rural Quebec, steep tin roofs, stone houses with dormer windows, long narrow fields running back from a wide river.',
  ontario: 'a small place in southern Ontario, red-brick houses with wooden porches, maple trees, a plain steel water tower, a line of lake in the distance.',
  toronto: 'a large Canadian city on a lake, rows of older brick houses, streetcar wires, a few plain office blocks in haze behind them.',
  prairie: 'a place on the Canadian prairie, flat land to a very wide horizon, wooden grain elevators by a railway line, shelterbelts of poplar.',
  alberta: 'a place in the Alberta foothills, rolling grass, ranch fences, a pumpjack in a far field, mountains pale on the western horizon.',
  bc: 'a place in coastal British Columbia, dark forested mountains dropping to a deep inlet, cedar and fir, low cloud on the peaks.',
  north: 'a place in the Canadian North, bare rock and black spruce, a wide lake, low wooden buildings on posts, a gravel airstrip.',
});

export const SETTING_TEXT = F({
  port: 'A working harbour: fishing boats tied up at a wharf, weathered sheds on pilings, stacked traps and nets, a breakwater.',
  farm: 'Farm country: a barn and a silo, a farmhouse with a porch, a gravel concession road running straight away.',
  mill_town: 'A mill town: a pulp or paper mill by the river, one tall chimney, drifting steam, rows of company houses up the slope.',
  mining_town: 'A mining town: a steel headframe over the mine, slag heaps, small houses on bare rock, a railway spur.',
  suburb: 'A new suburb: a curving street of split-level houses and bungalows, thin young trees, station wagons in the driveways.',
  downtown: 'The centre of town: older stone and brick blocks, a wide main street with parked cars, overhead wires, wet pavement.',
  northern: 'A small northern settlement: a few houses among the trees, a float plane at a dock, a canoe pulled up on the shore, woodsmoke.',
  resort: 'Cottage country: a lake with cottages and docks, a wooden boathouse, a rowboat, pine trees on rocky points.',
});

export const SEASON_PLATE_TEXT = F({
  spring: 'Spring thaw, puddles on the road, the first green, a pale sky.',
  summer: 'High summer, warm late-afternoon light, long shadows.',
  autumn: 'Autumn, maples turning, a low sun, a few bare branches.',
  winter: 'Winter, deep snow on roofs and fields, smoke from chimneys, a cold flat sky.',
});

export const VARIANT_TEXT = F({
  1: 'Seen from a rise above the town, looking across it.',
  2: 'Seen at ground level from the edge of town, looking along the road.',
});

// --------------------------------------------------------------------------------------------- venue_plate

export const VENUE_TEXT = F({
  arena: 'an empty hockey arena made ready for a political rally, a plain stage at one end, folding chairs on boards over the ice, tiers of empty seats, steel roof trusses.',
  ballroom: 'an empty hotel ballroom made ready for an election-night party, a low stage with a lectern, round tables with white cloths, paper streamers, patterned carpet.',
  legion_hall: 'an empty community hall made ready for a nomination meeting, a small stage, rows of wooden folding chairs, a coffee urn on a trestle table, a linoleum floor.',
  school_gym: 'an empty high-school gymnasium made ready for a riding meeting, folding chairs on the polished floor, climbing bars on the walls, a microphone on a stand.',
  hotel_suite: 'an empty hotel suite used as a campaign headquarters for the night, a television on a cart, telephones on a long table, coffee cups, an armchair by the window.',
  conference_hall: 'an empty convention hall made ready for a party convention, a long raised stage, delegate chairs in blocks, heavy curtains, microphones on stands.',
});

export const CITY_SIZE_TEXT = F({
  town: 'In a small town: a modest, slightly worn building.',
  city: 'In a mid-sized city: a solid, well-kept building.',
  metropolis: 'In one of the largest cities in the country: a very large room with a high ceiling.',
});

export const LIGHT_TEXT = F({
  day: 'Daylight through high windows.',
  night: 'Night: tungsten stage lights, dark corners, black windows.',
});

export const SEASON_VENUE_TEXT = F({
  spring: 'Damp coats on a rack by the door.',
  summer: 'The doors propped open to a summer evening.',
  autumn: 'A few fallen leaves blown in at the door.',
  winter: 'Snow melting off boots lined up by the door.',
});

// --------------------------------------------------------------------------------------------- trip_postcard

// One id for each city of the Uplands departures board (allpol/engine/airport.js; tripDestination() in
// allpol/engine/artslots.js maps a place to its id). The id never reaches a prompt, and neither does the city's name: a
// name alone brings its landmarks with it. Each line is an ordinary view of the kind of country the city stands in.
export const DESTINATION_TEXT = F({
  washington: 'a broad avenue of elms and lawns in an American city, plain limestone office blocks, yellow taxis far off.',
  new_york: 'a deep street of brick apartment houses with fire escapes in a big American city, steam rising from the pavement.',
  boston: 'a steep street of red-brick rowhouses in an old American seaport, iron railings, gas lamps, wet cobbles.',
  hartford: 'plain office blocks along a broad river in a New England city, a road bridge, bare embankments.',
  portland_maine: 'a working New England waterfront, brick warehouses, fishing piers, lobster boats in grey light.',
  seattle: 'a hilly American port city in light rain, ferries on a grey sound, container cranes, fir trees.',
  minneapolis: 'old stone flour mills beside the falls of a wide river in the American Midwest, a railway bridge.',
  detroit: 'a long lake freighter passing on a wide industrial river, warehouses and smokestacks on the far bank.',
  pittsburgh: 'steel bridges and riverside mills between steep green hills in an American steel city, smoke along the banks.',
  atlantic_city: 'a long wooden boardwalk beside a grey sea, old seaside hotels behind it, gulls, rolling chairs.',
  miami_beach: 'low pastel hotels behind a white beach, palm trees, a turquoise sea, empty deck chairs.',
  new_orleans: 'a narrow street of old two-storey houses with iron balconies, ferns in baskets, shutters, heavy warm air.',
  san_diego: 'a bay of sailboats under dry hills, palm trees, white stucco houses with red tile roofs.',
  santa_fe: 'low adobe houses in warm earth colours on an unpaved street, strings of dried peppers, blue mountains behind.',
  williamsburg: 'a village street of white clapboard and red-brick houses in Virginia, picket fences, a green with old trees.',
  mexico_city: 'a wide avenue of jacaranda trees and low colonial houses on a high plateau, volcanoes faint on the horizon.',
  nassau: 'pastel wooden houses on a harbour of clear turquoise water, sloops at a stone quay, palms.',
  caracas: 'white apartment blocks in a steep green mountain valley, cloud on the ridge above.',
  sao_paulo: 'concrete apartment towers to the horizon under a hazy tropical sky, a crowded viaduct far below.',
  london: 'a street of tall brick terraces with black railings in an old English city, plane trees, wet pavement, a black taxi far off.',
  blackpool: 'a long seaside promenade in the north of England, boarding houses, a pier running out into a grey sea.',
  brighton: 'white seafront terraces above a pebble beach on the English Channel, striped deck chairs, a pier far off.',
  aberdeen: 'grey granite tenements by a harbour full of supply ships for the North Sea oil rigs.',
  paris: 'a boulevard of pale stone apartment houses with grey mansard roofs, chestnut trees, empty cafe tables.',
  versailles: 'a long gravel walk between clipped hedges in a French formal garden, a still pool, bare sky.',
  lyon: 'old houses in ochre and rose along a river quay in France, plane trees, moored barges.',
  brussels: 'a narrow cobbled street of tall gabled houses in a Belgian town, rain, a tram far off.',
  the_hague: 'a quiet Dutch street of plain brick houses beside a tree-lined pond, bicycles against a rail.',
  haarlem: 'a Dutch canal with tall gabled brick houses, small boats, a lifting bridge.',
  bonn: 'a quiet town on the Rhine, plain modern office buildings among trees, barges on the river.',
  dusseldorf: 'a riverside promenade on the Rhine, an old quarter of steep roofs, plane trees, a coal barge.',
  munich: 'a Bavarian street of tall painted houses with steep red roofs, the Alps pale on the horizon.',
  kiel: 'a long Baltic fjord with sailing boats and ferries, shipyard cranes on the far shore.',
  west_berlin: 'a wide tree-lined avenue of post-war apartment blocks in a German city, a yellow double-decker bus far off.',
  vienna: 'a street of heavy grey stone apartment houses in central Europe, tram rails, a park behind railings.',
  geneva: 'a lakeside quay in Switzerland, white paddle steamers, mountains behind haze.',
  davos: 'an alpine town in a high valley, plain flat-roofed hotels, steep forested slopes, a funicular line.',
  venice: 'a narrow canal between crumbling plaster houses, mooring posts, a small stone bridge, green water.',
  rome: 'terracotta roofs and umbrella pines at sunset over an Italian city, washing on a terrace.',
  padua: 'a long arcaded street in northern Italy, worn stone floors, bicycles, soft light.',
  madrid: 'a wide Spanish boulevard of heavy stone apartment houses, a dry fountain, a hot white sky.',
  lisbon: 'a steep street of pastel tiled houses falling to a wide river estuary, a yellow tram, red roofs.',
  oslo: 'a Norwegian fjord with small islands, wooden boats at a quay, plain brick warehouses.',
  stockholm: 'ochre and rust-coloured houses along a stone quay in a Swedish city, water on every side, small ferries.',
  helsinki: 'a northern harbour of ferries and icebreakers, pale stone buildings, market stalls under canvas.',
  prague: 'a cobbled street of plaster houses with steep tile roofs in central Europe, a single gas lamp, coal smoke.',
  tokyo: 'a narrow street of low wooden houses and plain concrete blocks in a Japanese city, tangled wires, bicycles.',
  sapporo: 'a wide straight street in a snowy Japanese city, plain modern blocks, mountains behind.',
  peking: 'a wide avenue in north China with hundreds of bicycles far off, low grey brick houses, poplars.',
  manila: 'a long bay at sunset, a palm-lined boulevard, fishing boats with outriggers.',
  kuala_lumpur: 'two-storey shophouses with shuttered windows beside a brown river, palms, a green hill, storm light.',
  riyadh: 'low mud-brick and new white houses in a desert city, dust in the air, a wide empty road.',
  lagos: 'a tropical lagoon with a long low bridge, wooden canoes, palms, plain concrete blocks on the far shore.',
  nairobi: 'a few modern office blocks rising from a green plateau in East Africa, acacia trees, open plain beyond.',
  lusaka: 'a wide avenue of jacaranda trees in purple bloom in southern Africa, low modern buildings, red earth.',
  wellington: 'a windy harbour ringed by steep green hills of wooden houses in New Zealand.',
  suva: 'a harbour on a tropical island, wooden colonial buildings with verandas, palms, green mountains in cloud.',
  abroad: 'old stone roofs and a river seen from a hotel window in a foreign city, an airliner climbing far off.',
});

export const SEASON_TRIP_TEXT = F({
  spring: 'Spring, soft light.',
  summer: 'Summer, bright and clear.',
  autumn: 'Autumn, low soft light.',
  winter: 'Winter, cold and clear; where the climate is warm, a dry bright day.',
});

// --------------------------------------------------------------------------------------------- wire_scene

// Figureless subjects for news pictures: landscapes, plants, empty rooms, vehicles at a distance. No parliament
// building, chamber, court, bank or residence: those are real places, and real places are photographs.
export const SCENE_TEXT = F({
  press_room: 'an empty newsroom, rows of steel desks with typewriters under hooded lamps, telephones, scattered blank paper.',
  oil_refinery: 'an oil refinery at dusk, tanks, towers and pipework, a flare burning.',
  pumpjacks: 'pumpjacks in a flat wheat field, a gravel lease road, a wide sky.',
  oil_rig: 'an offshore drilling rig in a grey heaving sea, a supply ship alongside.',
  gas_pumps: 'an empty rural gas station, two old pumps under a flat canopy with their dials in shadow, a puddle on the concrete.',
  car_plant: 'a car assembly plant from the outside, long low sheds, a yard full of identical sedans, rail cars loaded with new cars.',
  steel_mill: 'a steel mill by a bay, blast furnaces and smokestacks, an ore boat at the dock.',
  factory_gate: 'a closed factory gate, chain-link fence, an empty guard hut, a car park with a few cars.',
  housing_street: 'a street of new tract houses under construction, timber frames, plywood, mud, a parked pickup truck.',
  apartment_towers: 'concrete apartment slabs on the edge of a city, a bare playground, a parking lot.',
  grain_elevators: 'a row of wooden prairie grain elevators beside the tracks, a long train of hopper cars.',
  grain_ship: 'a lake freighter loading grain at a terminal elevator, gulls, a breakwater.',
  wheat_field: 'a combine harvester at work far off in an endless wheat field, a cloud of dust.',
  farm_yard: 'an empty farmyard, a barn, a silo, old machinery lined up in rows for an auction.',
  fishing_wharf: 'a fishing wharf in an Atlantic outport, boats tied up, stacked traps, a fish plant on pilings.',
  pacific_harbour: 'a Pacific coast harbour, seiners and gillnetters at a float, forested mountains behind.',
  pulp_mill: 'a pulp mill by a river, steam pouring from it, log booms on the water.',
  lake_acid: 'a still northern lake, unnaturally clear, dead trees along the shore, a smelter chimney far away.',
  hospital: 'a plain concrete hospital of the 1960s, a curved driveway, an ambulance parked at the doors.',
  church_basement: 'an empty church basement, folding chairs set out in rows, a coffee urn, a piano against the wall.',
  school_gym: 'an empty school gymnasium set up as a polling station, cardboard voting screens on tables, a metal ballot box.',
  ballot_boxes: 'metal ballot boxes stacked on a table in an empty hall, seals on their lids, under bare bulbs.',
  convention_floor: 'an empty convention floor after the vote, scattered paper, fallen balloons, rows of chairs out of line.',
  campaign_bus: 'a plain highway coach parked on a small-town street in the evening, its windows dark.',
  campaign_plane: 'a chartered propeller airliner on a small-town airstrip, steps down, a fuel truck.',
  airfield: 'a military airfield in flat country, a long runway, hangars, a bomber far off on the apron.',
  embassy_gate: 'a closed iron gate in a high wall on a hot foreign street, a guard post, palm trees.',
  conference_table: 'an empty conference table set for a meeting, bare cards at each place, water glasses, microphones.',
  podium_empty: 'an empty lectern with a cluster of microphones in a hotel meeting room, television lights on stands.',
  flag_half_mast: 'a flag on a tall pole lowered to half mast against a grey sky, bare branches.',
  border_crossing: 'a quiet road crossing on a long land border, a low inspection booth, a barrier arm, flat farmland.',
  rail_yard: 'a railway yard, freight cars, a diesel locomotive, a signal gantry, steam rising.',
  highway_winter: 'a two-lane highway through spruce forest, a transport truck far away.',
});

export const SEASON_WIRE_TEXT = F({
  spring: 'Early spring, old snow melting, bare trees.',
  summer: 'Summer, hard sun and dark shadows.',
  autumn: 'Autumn, overcast, wet leaves on the ground.',
  winter: 'Deep winter, snow, frost, low grey light.',
});

/** The year each decade is shown in (the exclusions of style.js speak of "the year given"). */
export const DECADE_TEXT = F({
  '1970s': 'The year is 1979.',
  '1980s': 'The year is 1985.',
  '1990s': 'The year is 1993.',
  '2000s': 'The year is 2003.',
});

const YEAR = DECADE_TEXT['1970s'];
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());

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
    sentence: (s) => [cap(REGION_TEXT[s.region]), SETTING_TEXT[s.setting], SEASON_PLATE_TEXT[s.season], VARIANT_TEXT[s.variant], YEAR].join(' '),
  }),
  venue_plate: F({
    family: 'plate',
    aspect: '2:1',
    slots: F({ venue: F(Object.keys(VENUE_TEXT)), city_size: F(Object.keys(CITY_SIZE_TEXT)), light: F(Object.keys(LIGHT_TEXT)), season: SEASONS }),
    sentence: (s) => [cap(VENUE_TEXT[s.venue]), CITY_SIZE_TEXT[s.city_size], LIGHT_TEXT[s.light], SEASON_VENUE_TEXT[s.season], 'Nobody is in the room yet.', 'Canada.', YEAR].join(' '),
  }),
  trip_postcard: F({
    family: 'plate',
    aspect: '3:2',
    slots: F({ destination: F(Object.keys(DESTINATION_TEXT)), season: SEASONS }),
    sentence: (s) => [cap(DESTINATION_TEXT[s.destination]), SEASON_TRIP_TEXT[s.season], YEAR].join(' '),
  }),
  wire_scene: F({
    family: 'wire',
    aspect: '3:2',
    slots: F({ scene: F(Object.keys(SCENE_TEXT)), season: SEASONS, decade: F(Object.keys(DECADE_TEXT)) }),
    sentence: (s) => [cap(SCENE_TEXT[s.scene]), SEASON_WIRE_TEXT[s.season], DECADE_TEXT[s.decade], 'Nobody is in the picture.'].join(' '),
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
