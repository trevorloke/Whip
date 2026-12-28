// The rivals (GAME-DIRECTION.md B7): one at home, one on the Hill, and the other side's fixer. All three are invented
// people, always, and each shows the next move a fortnight before it is made. G9a gives them moves.
export function ensure(state) { if (state.desk && !state.desk.rivals) state.desk.rivals = {}; }
/** What a rival will do next, for the desk's `shadow`: {who, name, line, move, day} or null. */
export function nextMove(state, world) { void state; void world; return null; }
/** They make the moves that were shown. Returns what is to be told. */
export function act(state, world) { void state; void world; return []; }
