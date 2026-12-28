// The first twenty minutes (GAME-DIRECTION.md B12): the telephone and the card for the door, one Saturday in June, and
// straight on to October. G11 makes it. Until then a new life begins with the builder, as it does today.
export function ensure() { /* the opening leaves nothing behind but the player */ }
/** The card for the door, as far as it is filled in; null when no life is being begun here. */
export function card(state, world) { void state; void world; return null; }
/** The one Saturday, and the two people who want it; null when there is none. */
export function saturday(state, world) { void state; void world; return null; }
/** The summer in the hands of whoever keeps the diary, up to the first count. */
export function goToOctober(state, world, o) { void state; void world; void o; return null; }
/** An answer on the card, on the Saturday, or at the fork of the two roads. */
export function choose(state, world, choice) { void state; void world; void choice; return { ok: false, error: 'Nothing is being asked.' }; }
