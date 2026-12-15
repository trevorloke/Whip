// Live art slots (style bible, "Live art on the server"): the game's places reduced to the closed words the art
// route takes. A riding becomes a region, a setting, a season and a variant; a venue a kind of hall, a city size, the
// light and a season; a trip a destination id. No name of a riding, a person, a party or a place the player typed is
// ever part of the result, and a party colour is never sent. The word lists mirror functions/allpol/api/_lib/art/
// vocab.js (tests/engine/artslots.test.js checks them against it).

const PROV_REGION = { NL: 'atlantic', PE: 'atlantic', NS: 'atlantic', NB: 'atlantic', QC: 'quebec', ON: 'ontario', MB: 'prairie', SK: 'prairie', AB: 'alberta', BC: 'bc', YT: 'north', NT: 'north', NU: 'north' };
export const RIDING_SETTINGS = ['port', 'farm', 'mill_town', 'mining_town', 'suburb', 'downtown', 'northern', 'resort'];
// The rural settings that suit each region, so a stable hash picks a likely one.
const RURAL = {
  atlantic: ['port', 'port', 'farm', 'mill_town', 'resort'], quebec: ['farm', 'farm', 'mill_town', 'mining_town', 'port', 'resort'], ontario: ['farm', 'farm', 'mill_town', 'mining_town', 'resort'],
  toronto: ['suburb'], prairie: ['farm', 'farm', 'farm', 'mining_town'], alberta: ['farm', 'farm', 'mining_town', 'resort'], bc: ['port', 'mill_town', 'mill_town', 'mining_town', 'resort', 'farm'],
  north: ['northern', 'northern', 'mining_town'],
};

/** FNV-1a over a string: a small stable hash, the same on every machine. */
export function stableHash(s) {
  let h = 0x811c9dc5;
  for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** 'spring' | 'summer' | 'autumn' | 'winter' from a month 1..12 (December to March is winter, as the hill plates). */
export function seasonOf(month) {
  const m = Number(month) || 6;
  return m === 12 || m <= 3 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
}

// Ontario's big-city ridings (Toronto, Ottawa, Hamilton and their inner suburbs), shown as the 'toronto' region.
const BIG_CITY = new Set(['ON-002', 'ON-005', 'ON-010', 'ON-014', 'ON-027', 'ON-030', 'ON-054', 'ON-055', 'ON-058', 'ON-064', 'ON-072', 'ON-074', 'ON-081', 'ON-094',
  'ON-011', 'ON-012', 'ON-019', 'ON-020', 'ON-021', 'ON-028', 'ON-044', 'ON-045', 'ON-056', 'ON-067', 'ON-068', 'ON-069', 'ON-086', 'ON-089', 'ON-090', 'ON-093', 'ON-095']);

/** A riding's region: its province's, with Ontario's big-city ridings as 'toronto'. riding: {id, prov}. */
export function regionOf(riding) {
  const r = PROV_REGION[String(riding?.prov || '').toUpperCase()] || 'ontario';
  return r === 'ontario' && BIG_CITY.has(riding?.id) ? 'toronto' : r;
}

/**
 * ridingSlots(riding, month) → {region, setting, season, variant} for kind 'riding_plate', or null without a riding.
 * riding: a world riding ({id, prov, setting: 'urban' | 'suburban' | 'rural'}).
 */
export function ridingSlots(riding, month) {
  if (!riding || !riding.id) return null;
  const region = regionOf(riding);
  const h = stableHash(riding.id);
  let setting;
  if (region === 'north') setting = RURAL.north[h % RURAL.north.length];
  else if (riding.setting === 'urban') setting = 'downtown';
  else if (riding.setting === 'suburban') setting = 'suburb';
  else if (riding.setting === 'rural') setting = RURAL[region][h % RURAL[region].length];
  else setting = RIDING_SETTINGS[h % RIDING_SETTINGS.length];
  return { region, setting, season: seasonOf(month), variant: String(1 + ((h >>> 8) % 2)) };
}

/**
 * ridingCut(riding) → the drawn cut that stands for a riding until a picture lands (art/cuts.js names), chosen from its
 * region and setting with the same stable hash, so ridings look like the kind of place they are: a prairie elevator,
 * an outport wharf, a Quebec village church, a mill town, a mine, a suburb, a downtown, a main street, a lake, the
 * bush. Never the riding's name: the same kind of riding draws the same kinds of place.
 */
export function ridingCut(riding) {
  const sl = ridingSlots(riding, 6);
  if (!sl) return 'town-hall';
  const { region, setting, variant } = sl;
  const two = variant === '2';
  switch (setting) {
    case 'port': return region === 'bc' ? 'port' : 'wharf';
    case 'farm': return region === 'prairie' || region === 'alberta' ? (two && region === 'alberta' ? 'farm' : 'elevator') : region === 'quebec' ? 'spire' : region === 'ontario' && two ? 'town-hall' : 'farm';
    case 'mill_town': return 'mill';
    case 'mining_town': return region === 'alberta' ? 'pumpjack' : 'headframe';
    case 'suburb': return 'suburb';
    case 'downtown': return region === 'toronto' ? (two ? 'downtown' : 'streetcar') : region === 'alberta' || region === 'bc' || region === 'quebec' ? 'downtown' : 'mainstreet';
    case 'northern': return 'bush-plane';
    case 'resort': return 'lakeside';
    default: return 'town-hall';
  }
}

/** The committed region plate for a riding (manifest ids region-*). */
export function ridingPlateId(riding) {
  const r = riding ? regionOf(riding) : 'ontario';
  return r === 'ontario' ? 'region-ontario-town' : r === 'prairie' ? 'region-prairie' : `region-${r}`;
}

export const VENUES = ['arena', 'ballroom', 'legion_hall', 'school_gym', 'hotel_suite', 'conference_hall'];
/** venueSlots({venue, size, night, month}) → slots for kind 'venue_plate'. size: 'town' | 'city' | 'metropolis'. */
export function venueSlots({ venue = 'conference_hall', size = 'city', night = true, month = 6 } = {}) {
  return { venue: VENUES.includes(venue) ? venue : 'conference_hall', city_size: ['town', 'city', 'metropolis'].includes(size) ? size : 'city', light: night ? 'night' : 'day', season: seasonOf(month) };
}

// The cities of the Uplands departures board (engine/airport.js) → destination ids.
const PLACE_DEST = {
  Washington: 'washington', 'New York': 'new_york', Boston: 'boston', Hartford: 'hartford', 'Portland, Maine': 'portland_maine', Seattle: 'seattle', Minneapolis: 'minneapolis',
  Detroit: 'detroit', Pittsburgh: 'pittsburgh', 'Atlantic City': 'atlantic_city', 'Miami Beach': 'miami_beach', 'New Orleans': 'new_orleans', 'San Diego': 'san_diego', 'Santa Fe': 'santa_fe',
  'Williamsburg, Virginia': 'williamsburg', 'Mexico City': 'mexico_city', Nassau: 'nassau', Caracas: 'caracas', 'São Paulo': 'sao_paulo', London: 'london', Blackpool: 'blackpool',
  Brighton: 'brighton', Aberdeen: 'aberdeen', Paris: 'paris', Versailles: 'versailles', Lyon: 'lyon', Brussels: 'brussels', 'The Hague': 'the_hague', Haarlem: 'haarlem', Bonn: 'bonn',
  'Düsseldorf': 'dusseldorf', Munich: 'munich', Kiel: 'kiel', 'West Berlin': 'west_berlin', Vienna: 'vienna', Geneva: 'geneva', Davos: 'davos', Venice: 'venice', Rome: 'rome',
  Padua: 'padua', Madrid: 'madrid', Lisbon: 'lisbon', Oslo: 'oslo', Stockholm: 'stockholm', Helsinki: 'helsinki', Prague: 'prague', Tokyo: 'tokyo', Sapporo: 'sapporo',
  Peking: 'peking', Manila: 'manila', 'Kuala Lumpur': 'kuala_lumpur', Riyadh: 'riyadh', Lagos: 'lagos', Nairobi: 'nairobi', Lusaka: 'lusaka', Wellington: 'wellington', Suva: 'suva',
};
const US = new Set(['washington', 'new_york', 'boston', 'hartford', 'portland_maine', 'seattle', 'minneapolis', 'detroit', 'pittsburgh', 'atlantic_city', 'miami_beach', 'new_orleans', 'san_diego', 'santa_fe', 'williamsburg']);
export const TRIP_PLACES = Object.keys(PLACE_DEST);

/** A departures-board place → destination id ('abroad' for anywhere not on the list). */
export const tripDestination = (place) => PLACE_DEST[place] || 'abroad';
/** tripSlots(place, month) → slots for kind 'trip_postcard'. */
export const tripSlots = (place, month) => ({ destination: tripDestination(place), season: seasonOf(month) });
/** The committed postcard for a place: trip-washington for the United States, trip-abroad for the rest. */
export const tripPlateId = (place) => (US.has(tripDestination(place)) ? 'trip-washington' : 'trip-abroad');
