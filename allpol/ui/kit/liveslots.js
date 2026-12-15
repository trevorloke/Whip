// The live picture slots of the player's own world (style bible, "Live art on the server"): the riding as a place,
// a hall for a convention or an election night, a trip's destination. Each gives the committed plate id (whose
// drawn cut shows until a picture lands) and the live words; no name is ever part of the words.
import { st, W } from '../core.js';
import { monthNo } from '../../engine/instcore.js';
import { ridingSlots, ridingPlateId, ridingCut, venueSlots, tripSlots, tripPlateId } from '../../engine/artslots.js';

const month = () => { try { return monthNo(st().week); } catch { return 6; } };

/** The player's riding, or null (none chosen yet, or a position without one). */
export function myRiding() {
  const p = st()?.player;
  if (!p || p.ridingDeferred || !p.ridingId) return null;
  return W()?.ridingById?.[p.ridingId] || null;
}

/** {id, live, name, cut} for the player's riding as a place, or null (cut: the drawing for its kind of place). */
export function ridingPicture() {
  const r = myRiding();
  if (!r) return null;
  return { id: ridingPlateId(r), live: { kind: 'riding_plate', slots: ridingSlots(r, month()) }, name: r.name, cut: ridingCut(r) };
}

/** {id, live} for a hall: venue 'conference_hall' | 'ballroom' | 'arena' …, size 'town' | 'city' | 'metropolis'. */
export function venuePicture(id, { venue, size, night = true } = {}) {
  return { id, live: { kind: 'venue_plate', slots: venueSlots({ venue, size, night, month: month() }) } };
}

/** {id, live} for a trip's postcard: trip-washington for the United States, trip-abroad for the rest. */
export function tripPicture(place) {
  return { id: tripPlateId(place), live: { kind: 'trip_postcard', slots: tripSlots(place, month()) } };
}
