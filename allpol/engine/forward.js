// Running on (GAME-DIRECTION.md B15; design section 6.4): weeks that pass while somebody else keeps the diary. The limit,
// what stops the run and who answers meanwhile are arguments; the old button passes what it has always meant.
import { isSitting } from './time.js';
import { stopConditions } from './events.js';
import { sweep as aidesSweep, beginAway, endAway, aideStop } from './aides.js';
import { beginWeek, resolveWeek, playerNeeded } from './turn.js';
import { tellTurn } from './turnwords.js';
import { endOfFortnight } from './steps.js';

/**
 * What ends the old run before week `w` begins: the House sits, a stop of the calendar, a day the player has a part in,
 * or something only the player can answer. Each stop is (state, world, w, last) => {kind, text} or null.
 */
export const RECESS_STOPS = Object.freeze([
  (state, world, w) => (isSitting(world, w) ? { kind: 'sitting', text: 'The House sits.' } : null),
  (state, world, w, last) => stopConditions(state, world, w, last)[0] || null,
  // a week the player has a part in (election day, a convention, a nomination meeting) is never slept through
  (state, world, w) => { const part = playerNeeded(state, world, w); return part ? { kind: 'needed', text: part } : null; },
  // something only the player can answer, of a kind the player asked to be stopped for
  (state, world) => aideStop(state, world) || null,
]);
/** What ends it after a week has been written: something that the player must read. */
const scandal = (r) => (r.menaces.surfaced.length || r.menaces.crossings.length ? { kind: 'scandal', text: r.menaces.surfaced.length ? 'Something from your past has surfaced in the papers. Read the wrap.' : 'A rumour about you has crossed a line.' } : null);

/** Who can keep the diary meanwhile. 'office': the player's aides, by their standing orders. null: nobody, and nothing is answered. */
const KEEPERS = Object.freeze({
  office: { begin: (state, world, weeks) => beginAway(state, world, { maxWeeks: weeks }), week: (state, world) => aidesSweep(state, world, { mode: 'ff' }), end: (state, world, o) => endAway(state, world, o) },
});

/** Can the coming weeks run on? Recess, no stop due. */
export function canFastForward(state, world) {
  return !isSitting(world, state.week + 1) && !stopConditions(state, world, state.week + 1).length && !state.ending && !aideStop(state, world) && !playerNeeded(state, world, state.week + 1);
}

/**
 * Run up to `weeks` weeks from the wrap of the current week: each with the Standing Plan and halved variance, written at
 * the desk; then the one request of a turn, about all of the weeks together (turnwords.js).
 * @param o {weeks, stops, keeper, gm, onProgress, onDesk}
 * @returns {Promise<{state, weeks: number[], stopReason, wraps, wrap, lapsed}>}
 */
export async function fastForward(state0, world, { weeks: most = 12, stops = RECESS_STOPS, keeper = 'office', gm = null, onProgress = null, onDesk = null } = {}) {
  let state = state0;
  const weeks = [], wraps = [];
  let stopReason = null, last = null;
  const lapsedCards = [];
  const stopAt = (w) => { for (const f of stops) { const s = f(state, world, w, last); if (s) return s; } return null; };
  // the player's aides keep the office going: everything that was waiting, and everything that arrives, is answered,
  // accepted, declined or held in the player's name (aides.js); nothing is left on read
  const K = KEEPERS[keeper] || null;
  K?.begin(state, world, most);
  for (let i = 0; i < most; i++) {
    const w = state.week + 1;
    stopReason = stopAt(w);
    if (stopReason) break;
    if (i === 0) K?.week(state, world);
    beginWeek(state, world, { autoPlan: true });
    K?.week(state, world);
    // the papers of the week the batch is expected to end on, which are the ones the player reads, carry its earlier
    // weeks' stories too
    const lastOne = i === most - 1 || isSitting(world, w + 1) || stopConditions(state, world, w + 1).length > 0;
    const r = await resolveWeek(state, world, { halfVariance: true, onProgress, bundle: lastOne ? weeks.slice() : null, half: i % 2 === 0 ? 1 : 2 });
    state = r.state;
    last = r.resolve;
    weeks.push(w); wraps.push(r.wrap);
    if (i % 2 === 1) endOfFortnight(state, world);
    if (state.ending) break;
    stopReason = scandal(r.resolve);
    if (stopReason) break;
  }
  if (weeks.length % 2 === 1) endOfFortnight(state, world);
  K?.end(state, world, { weeks, stop: stopReason });
  if (weeks.length) await tellTurn(state, world, gm, { wraps, away: true, onDesk, onProgress });
  return { state, weeks, stopReason, wraps, wrap: wraps[wraps.length - 1] || null, lapsed: lapsedCards };
}
