// An argument that counts (GAME-DIRECTION.md B11): a room, the people in it, one reason each, and a piece that answers
// three of them at most. G15 makes it.
import { rulesFor } from './positions/index.js';

export function ensure() { /* what is argued stands in state.contests (contests.js) */ }
/** The rooms of the player's position that have something in them today: [{id, name, binds}]. An empty room has no door. */
export function rooms(state, world) { return rulesFor(state.player.position || 'mp').rooms.filter((x) => room(state, world, x.id)).map((x) => ({ ...x })); }
/** One room: the shape `room` of Appendix 3; null while nothing is argued there. */
export function room(state, world, id) { void state; void world; void id; return null; }
/** The one reason that each named person in a room has. */
export function reasons(state, world, id) { void state; void world; void id; return []; }
/** The player speaks. o: {text, answers (at most three people), line} */
export function argue(state, world, id, o) { void state; void world; void id; void o; return { ok: false, error: 'Nothing is being argued in that room.' }; }
/** A line of the player's that somebody used again: {who, line, week} or null. */
export function quote(state, world, id) { void state; void world; void id; return null; }
