// The small counts (GAME-DIRECTION.md B6): five who choose a person for a post, a hall that nominates, a council. One
// arithmetic for all of them, two fortnights each, the names on a card like the whip's. G9a ports the tested form here,
// with the numbers of rules/contests.js. Until then nothing small is counted.
import { CONTEST } from './rules/contests.js';

/** live: the counts that are open; next: the one that has been called; past: the last forty, for the record. */
const fresh = () => ({ v: 1, live: [], next: null, past: [] });
export function ensure(state) {
  const S = (state.contests ||= fresh()), f = fresh();
  for (const k of Object.keys(f)) if (!(k in S)) S[k] = f[k];
  if (S.past.length > CONTEST.past) S.past.splice(0, S.past.length - CONTEST.past);
}
const NONE = { ok: false, error: 'There is no such count.' };
/** Is this one of the small counts that are open? A Question stands among them, and question.js keeps it. */
export const holds = (state, id) => (state.contests?.live || []).some((x) => x.id === id && x.kind !== 'question');
export function open(state, world, o) { void state; void world; void o; return null; }
/** The same shape as a vote in the House (`count` in Appendix 3), so that one screen shows them all. */
export function view(state, world, id) { void state; void world; void id; return null; }
export function move(state, world, id, who, m) { void state; void world; void id; void who; void m; return NONE; }
export function night(state, world, id) { void state; void world; void id; return NONE; }
/** The five choose, for every count whose day this week is (place 3). Returns what was decided, for the turn's report. */
export function decide(state, world) { void state; void world; return []; }
/** The day itself, for the screen: the answers as they will be given; null when there is none. It decides nothing. */
export function bells(state, world, id) { void state; void world; void id; return null; }
export function without(state, world, id) { void state; void world; void id; return null; }
/** The small count that needs the player before this week is written: its id, or null. */
export function waits(state, world, week) { void state; void world; void week; return null; }
