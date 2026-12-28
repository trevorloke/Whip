// Who comes to the desk this fortnight, what each of them wants, and what the player's answer costs (GAME-DIRECTION.md
// B4). G6 ports the tested deal here. Until then nobody asks.
import { newWeek } from './rules/claims.js';
import * as word from './word.js';

export function ensure() { /* what is asked lives in state.desk (twelve.js) */ }
const NOBODY = { ok: false, error: 'Nobody on the desk asked that.' };
/** Deal the desk of the fortnight that opens with `week`: ids of asks, in state.desk.six. */
export function deal(state, world, { week = state.week } = {}) { void world; if (!newWeek(state)) return []; state.desk.opened = week; return state.desk.six; }
/** The cards of the desk: the sheet's `six`. */
export function view(state, world) { void state; void world; return []; }
/** An answer: 'yes', 'word', 'no' or 'leave'; null rubs it out. Nothing moves until the fortnight ends. */
export function answer(state, world, id, how) { void state; void world; void id; void how; return NOBODY; }
/** Who pays for a yes: {who, line}, worked out from the desk and never written by hand. */
export function whoPays(state, world, id) { void state; void world; void id; return null; }
/** Whom he can reach in a vote that is due: {name, line} or null. */
export function reaches(state, world, id) { void state; void world; void id; return null; }

/** The fortnight begins (place 1): the answers given at the desk are taken into the week. */
export function openTurn(state, world) { return word.openTurn(state, world); }
/** The fortnight is over: what nobody answered is an answer too. */
export function closeTurn(state, world) { return word.closeTurn(state, world); }
