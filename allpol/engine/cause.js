// A cause of the player's own (GAME-DIRECTION.md B8): a room takes it up, a committee keeps it alive, the House decides.
// G30 makes it.
export function ensure() { /* no cause has been taken up */ }
/** The step of the cause that is on the desk: {id, line, step} or null. */
export function view(state, world) { void state; void world; return null; }
/** The fortnight is over: the cause goes a step on, or waits. */
export function step(state, world) { void state; void world; return null; }
