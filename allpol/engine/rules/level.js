// How hard the game plays: easy, normal or hard (GAME-DIRECTION.md B10). The choice is made on the first evening (G11);
// until then every game is normal. Every number that differs by level asks here.
export const LEVELS = Object.freeze(['easy', 'normal', 'hard']);
/** The level of this game. A save from before there was a choice, or one that holds something else, is normal. */
export const level = (state) => (LEVELS.includes(state?.settings?.level) ? state.settings.level : 'normal');
export function ensure(state) { if (state?.settings && !LEVELS.includes(state.settings.level)) state.settings.level = 'normal'; }
