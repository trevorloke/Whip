// The seven claims on the player's hours (GAME-DIRECTION.md B9): what they ask, what they were given, and what is lost
// when they are starved. A game has them, or it does not: the record `state.player.claims` is the switch between the old
// rules and the new (rules/claims.js newWeek), so ensure() never makes one for a game that is without.
//
// G5 ports the tested week into this file and claimsmodel.js. Until then a game with the new rules stands still on the
// seven bars, except for what happens to the player: nothing asks for hours, nothing is lost and nobody is behind it.
import { newWeek, CLAIMS, WORK_CLAIMS } from './rules/claims.js';
import { newRecord, fromActivities as feed, VERSION } from './claimsmodel.js';

/** Start the new rules in a game (steps.js begin). Nothing else makes this record. */
export function begin(state, world) { if (!state.player.claims) state.player.claims = newRecord(); ensure(state, world); }
export function ensure(state) {
  if (!newWeek(state)) return;
  const C = state.player.claims, fresh = newRecord();
  for (const k of Object.keys(fresh)) if (!(k in C)) C[k] = fresh[k];
  C.v = VERSION;
}

/** The fortnight begins (place 1): the desk's hours, and the two marked days, are taken into its weeks. */
export function openTurn(state, world) { void world; if (newWeek(state)) state.player.claims.give = fromActivities(state.player.hours?.plan); }
/** The week's hours do their work (place 2). o: {hold, half} */
export function resolve(state, world, o = {}) { void state; void world; void o; }
/**
 * What has stayed under its line for six weeks is lost, by name and with its reason (place 3).
 * @returns {{assign: boolean}} assign: the whip gives out seats on committees this week
 */
export function settle(state, world) { void world; const C = state.player.claims, assign = !!C?.assign; if (assign) C.assign = false; return { assign }; }
/** What the campaign was worth at home, for the count of an election (place 6): {ridingId: {party: points}} or null. */
export function beforeElection(state, world) { void state; void world; return null; }
/** The seat, the posts and the rivals follow the result (place 7). */
export function afterElection(state, world, result) { void state; void world; void result; }

/** The folders of the two aides, each a whole fortnight: the desk's `folders`. */
export function folders(state, world) { void state; void world; return []; }
/** What the player holds, with its line and its clock: the desk's `plates`. */
export function standing(state, world) { void state; void world; return []; }
/** Why a claim went down, in one sentence of what it asked and what it was given; '' when there is nothing to tell. */
export function because(state, claim) { void state; void claim; return ''; }
/** Hours pencilled in by hand feed the same claims, so that the page of hours is never a trap. */
export const fromActivities = (plan) => feed(plan);

/** The diary of the fortnight, as the desk prints it. Hours are for both weeks. */
export function diary(state) {
  const h = state.player.hours || {}, plan = h.plan || [];
  const weeks = (state.settings?.turnWeeks ?? 2) >= 2 && !state.desk?.half ? 2 : 1;
  return { open: Math.round((h.budget || 0) * weeks), planned: Math.round(plan.reduce((t, a) => t + (a.hours || 0), 0) * weeks), evenings: null, tired: null, over: null, lines: [] };
}
const NO_CLAIMS = { ok: false, error: 'There is nothing to pencil in yet.' };
/** Hours for one claim in this fortnight, by hand. */
export function give(state, world, claim, hours) {
  if (!newWeek(state)) return NO_CLAIMS;
  if (!WORK_CLAIMS.includes(claim) || !(Number(hours) >= 0)) return { ok: false, error: 'Not something you can give hours to.' };
  state.player.claims.give[claim] = Number(hours);
  return { ok: true, claim, hours: Number(hours) };
}
/** Take an aide's folder, whole: hours, yeses and polite noes. */
export function takeFolder(state, world, id) { void state; void world; void id; return { ok: false, error: 'There is no such folder on the desk.' }; }
/** Rub out the fortnight. */
export function clearDiary(state) {
  state.player.hours.plan = [];
  if (newWeek(state)) for (const c of WORK_CLAIMS) state.player.claims.give[c] = 0;
  return { ok: true };
}
export { CLAIMS };
