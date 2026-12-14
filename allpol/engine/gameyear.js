// The year the story stands in. The builder, the record and the biography count ages and spans to "now": 1979 for a
// new game, the current game year for a character who takes up the story later (owner, 7 Dec: the game continues
// indefinitely). A live binding: importers see the year that is set while their code runs.
export let GAME_YEAR = 1979;
export const START_YEAR = 1979;
/** Set the year (returns the one it replaces). */
export function setGameYear(y) { const prev = GAME_YEAR; GAME_YEAR = Math.round(+y) || START_YEAR; return prev; }
/** Run fn with the year set, then put the old one back. */
export function withGameYear(y, fn) {
  const prev = setGameYear(y);
  let out;
  try { out = fn(); } catch (e) { setGameYear(prev); throw e; }
  if (out && typeof out.then === 'function') return out.finally(() => setGameYear(prev));
  setGameYear(prev);
  return out;
}
/** The year of a state's date (or of an ISO date). */
export const yearOf = (x) => +String((typeof x === 'string' ? x : x?.date) || START_YEAR).slice(0, 4) || START_YEAR;
