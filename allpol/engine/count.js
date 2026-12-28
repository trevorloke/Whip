// The count in the House (GAME-DIRECTION.md B5): who stands where, five names, three evenings, the bells, and the same
// vote counted once more without the player. G4 ports the tested rules here. Until then the House votes as it does today
// (house.js), and no count is ever open.
import { newWeek } from './rules/claims.js';

/** `word` and `standing` are the worth of the player's word, and his credit with his own whip, everywhere in the game. */
const fresh = () => ({ v: 1, word: 50, standing: 50, shut: {}, watch: {}, met: {}, known: {}, rival: null, mate: null, work: {} });
export function ensure(state) {
  const C = (state.count ||= fresh()), f = fresh();
  for (const k of Object.keys(f)) if (!(k in C)) C[k] = f[k];
}

/** Does this file decide which votes need the player? Until G4 says so, a vote of confidence stops a fortnight by itself. */
export const HOLDS_VOTES = false;

const NONE = { ok: false, error: 'There is no such count.' };
/** Open the evenings before a vote in the House. */
export function open(state, world, voteId) { void state; void world; void voteId; return null; }
/** The whip's card: the shape `count` of Appendix 3, ready to print; null when there is no such vote to work on. */
export function view(state, world, id) { void state; void world; void id; return null; }
/** One thing said to one of the five. m: {k, kind} */
export function move(state, world, id, who, m) { void state; void world; void id; void who; void m; return NONE; }
/** The evening is over: the other side's fixer has had his, and the card is drawn again. */
export function night(state, world, id) { void state; void world; void id; return NONE; }
/** The player's own vote: 'side', 'away' or 'against'. It can be changed until the bells. */
export function declare(state, world, voteId, how) { void state; void world; void voteId; void how; return NONE; }
/** The answer to a last call, once in a Parliament or so. */
export function lastCall(state, world, how) { void state; void world; void how; return { ok: false, error: 'Nobody is on the line.' }; }
/** The roll as it will be called, for the screen of the bells; null when there is none. It decides nothing. */
export function bells(state, world, id) { void state; void world; void id; return null; }
/** The same vote with every push of the player's taken out: what would have been. */
export function without(state, world, id) { void state; void world; void id; return null; }

/** The count that needs the player before this week is written: its id, or null (steps.js pauseFor). */
export function waits(state, world, week) { void state; void world; void week; return null; }
/** Before the bells (place 5): the words given for this week's votes, the evenings nobody played, the player's own vote. */
export function ready(state, world, o = {}) { void world; void o; if (!newWeek(state)) return; }
