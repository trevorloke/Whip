// What stands at the top of the desk (GAME-DIRECTION.md B2): the notice, which always has a line; the next step that the
// player is after; and the word for a fortnight with nothing at stake. G9a fills it.
export function ensure(state) { if (state.desk && !('aim' in state.desk)) state.desk.aim = null; }
/** What is counted next: {line, day, kind, id, lines} or null. */
export function notice(state, world) { void state; void world; return null; }
/** The next step up, and who else wants it: {line, day, who} or null. */
export function step(state, world) { void state; void world; return null; }
/** Nothing at stake: {line, run} or null. */
export function quiet(state, world) { void state; void world; return null; }
/** What the player says he is after. */
export function setAim(state, world, aim) { void world; state.desk.aim = aim == null ? null : typeof aim === 'string' ? { id: aim, week: state.week } : { ...aim, week: state.week }; return { ok: true, aim: state.desk.aim }; }
