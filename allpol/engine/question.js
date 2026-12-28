// A Question before a room (GAME-DIRECTION.md B6): five people, argument only, and one written piece. What a room decides
// becomes its line. An open Question stands among the small counts, in state.contests. G9a makes it.
export function ensure() { /* a Question is kept with the small counts (contests.js) */ }
const NONE = { ok: false, error: 'There is no such question.' };
export const holds = (state, id) => (state.contests?.live || []).some((x) => x.id === id && x.kind === 'question');
export function open(state, world, o) { void state; void world; void o; return null; }
export function view(state, world, id) { void state; void world; void id; return null; }
export function move(state, world, id, who, m) { void state; void world; void id; void who; void m; return NONE; }
export function night(state, world, id) { void state; void world; void id; return NONE; }
export function decide(state, world) { void state; void world; return []; }
export function bells(state, world, id) { void state; void world; void id; return null; }
export function without(state, world, id) { void state; void world; void id; return null; }
