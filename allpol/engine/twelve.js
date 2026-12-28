// The twelve invented people who make up the player's life in politics (GAME-DIRECTION.md B4; Appendix 2 has the chairs of
// every position). One of them is {id, claim, holds, manner, matter, step, since, last, gone}; his trust is the engine's
// own, state.npcs[id].rel.trust. G6 makes them. Until then the desk has nobody at it.
/**
 * The desk's own part of the state: the twelve, the six of this fortnight, the marked days, what the player is after.
 * opened: the week this desk opens with; half: a fortnight that stands still in its middle (api.js endFortnight).
 */
const fresh = () => ({ v: 1, twelve: [], six: [], marked: [], used: {}, aim: null, rivals: {}, folders: [], opened: null, half: null });
export function ensure(state) {
  const D = (state.desk ||= fresh()), f = fresh();
  for (const k of Object.keys(f)) if (!(k in D)) D[k] = f[k];
}
/** Make the twelve for this position, this riding and this party; the invented people the player knew best come first. */
export function make(state, world) { void state; void world; return []; }
/** The fortnight is over: trust drifts, somebody is going, somebody is gone. Returns what is to be told. */
export function settle(state, world) { void state; void world; return []; }
/** Somebody new in an empty chair. */
export function replace(state, world, id) { void state; void world; void id; return null; }
