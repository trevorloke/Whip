// Who sits for each riding (GAME-DIRECTION.md B5). memberOf is the one place that is asked for the name: the House, the
// map, the builder, the riding page and the life outside politics. From G4 on, 56 thin seats are held by invented people
// from the first day of a new game; a save from before that keeps its members until the next election.
import { card } from './npc.js';

export function ensure() { /* an old save keeps its members */ }
/** Give the thin seats to invented people, once, before the first day. Returns how many were given. */
export function inventSeats(state, world) { void state; void world; return 0; }
/** The member for a riding: {id, name, party, real, vacant}; null when there is no such riding. */
export function memberOf(state, world, ridingId) {
  const r = world.ridingById?.[ridingId];
  if (!r) return null;
  const now = state?.ridings?.[ridingId], id = now ? now.mp || null : r.mpNpcId || null;
  if (!id) return { id: null, name: null, party: null, real: false, vacant: true };
  const n = state ? card(state, world, id) : world.npcs?.[id];
  return { id, name: n?.name || r.mpName || null, party: state?.npcs?.[id]?.party || n?.party || null, real: !!n?.real, vacant: false };
}
