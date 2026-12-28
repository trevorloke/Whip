// What differs from one of the eleven positions to the next (GAME-DIRECTION.md B10, B11 and Appendix 2). One file for
// each, one shape for all: a rule asks here and never asks which position it is.
//
//   claims   the seven claims, by id, with what each is called on the page and which side it is on (home or work)
//   chairs   how many of the twelve keep each claim, and who they are
//   lever    what this position can do about a close vote in the House
//   count    the kind of count that is its own
//   five     the five who choose, and what each of them looks at
//   lose     what is lost first, in order
//   rival    who the one at home and the one at work are
//   next     the steps up
//   words    what the seven promises are called here (Appendix 2, first table)
//   folders  who keeps the two folders; the first also rings in the opening
//   rooms    the rooms this position has: {id, name, binds}
import { MP } from './mp.js';

/** A position whose own file has not been written yet: the right shape, and nothing in it that would be said. */
const bare = (id) => Object.freeze({ id, claims: MP.claims, chairs: [], lever: null, count: null, five: [], lose: [], rival: {}, next: [], words: {}, folders: [], rooms: [] });
const OF = { mp: MP };
/** The eleven, by the ids that the engine uses everywhere (player.position). */
export const POSITIONS = Object.freeze(['mp', 'candidate', 'senator', 'staffer', 'organiser', 'media', 'mla', 'mayor', 'lobbyist', 'union', 'business']);
export function rulesFor(position) { const id = POSITIONS.includes(position) ? position : 'mp'; return (OF[id] ||= bare(id)); }
