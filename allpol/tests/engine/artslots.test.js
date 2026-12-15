// Live art slots: every riding and every Uplands city reduces to words the art route accepts, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ridingSlots, ridingPlateId, venueSlots, tripSlots, tripPlateId, tripDestination, seasonOf, stableHash, TRIP_PLACES } from '../../engine/artslots.js';
import { KINDS } from '../../../functions/allpol/api/_lib/art/vocab.js';
import { validate } from '../../../functions/allpol/api/_lib/art/prompts.js';

const ridings = JSON.parse(readFileSync(new URL('../../data/ridings.json', import.meta.url), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../../assets/plates/manifest.json', import.meta.url), 'utf8'));
const ids = new Set(manifest.map((e) => e.id));

test('every riding reduces to valid riding_plate words, stably, with no name in them', () => {
  assert.equal(ridings.length, 282);
  const regions = new Set();
  for (const r of ridings) {
    const s = ridingSlots(r, 7);
    assert.deepEqual(validate('riding_plate', s), s, r.id);
    assert.deepEqual(ridingSlots(r, 7), s, 'stable');
    // the words come from the fixed lists only (a riding called Ontario may still be in the 'ontario' region)
    for (const [k, v] of Object.entries(s)) assert.ok(KINDS.riding_plate.slots[k].includes(v) && v !== r.id, `${r.id} ${k}`);
    assert.ok(ids.has(ridingPlateId(r)), ridingPlateId(r));
    regions.add(s.region);
  }
  assert.equal(regions.size, 8, 'every region is reached, Toronto included');
  assert.equal(ridingSlots(null, 1), null);
  assert.equal(ridingSlots({ id: 'YT-001', prov: 'YT', setting: 'rural' }, 1).region, 'north');
  assert.deepEqual([ridingSlots({ id: 'ON-061', prov: 'ON', setting: 'urban' }, 1).region, ridingSlots({ id: 'ON-061', prov: 'ON', setting: 'urban' }, 1).setting], ['ontario', 'downtown'], 'Peterborough is a town, not the big city');
  assert.equal(ridingSlots({ id: 'ON-072', prov: 'ON', setting: 'urban' }, 1).region, 'toronto');
  assert.deepEqual(ridingSlots({ id: 'ON-019', prov: 'ON', setting: 'suburban' }, 1).setting, 'suburb');
});

test('seasons follow the month', () => {
  assert.deepEqual([1, 3, 4, 5, 6, 8, 9, 11, 12].map(seasonOf), ['winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn', 'winter']);
  assert.equal(stableHash('AB-001'), stableHash('AB-001'));
});

test('every Uplands city is a trip_postcard destination; anything else is abroad', () => {
  const airport = readFileSync(new URL('../../engine/airport.js', import.meta.url), 'utf8');
  const fly = /const FLY = F\(\{([^)]*)\}\)/.exec(airport)[1];
  const places = [...fly.matchAll(/(?:'([^']+)'|([A-Za-zÀ-ÿ]+)):\s*\d+/g)].map((m) => m[1] || m[2]);
  assert.ok(places.length > 50);
  for (const p of places) {
    assert.ok(TRIP_PLACES.includes(p), `${p} has no destination`);
    const s = tripSlots(p, 2);
    assert.deepEqual(validate('trip_postcard', s), s);
  }
  assert.equal(tripDestination('Somewhere new'), 'abroad');
  assert.ok(KINDS.trip_postcard.slots.destination.includes('abroad'));
  assert.equal(tripPlateId('Washington'), 'trip-washington');
  assert.equal(tripPlateId('Boston'), 'trip-washington');
  assert.equal(tripPlateId('Tokyo'), 'trip-abroad');
});

test('venues are valid venue_plate words', () => {
  for (const v of KINDS.venue_plate.slots.venue) for (const size of ['town', 'city', 'metropolis']) {
    const s = venueSlots({ venue: v, size, night: size !== 'town', month: 10 });
    assert.deepEqual(validate('venue_plate', s), s);
  }
  assert.deepEqual(venueSlots({ venue: 'a stadium named after someone', size: 'huge' }), { venue: 'conference_hall', city_size: 'city', light: 'night', season: 'summer' });
});
