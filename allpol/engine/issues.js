// Which issues are live, by the game and not only by the calendar (owner feedback 7 Dec: not a simulation of history).
// An issue's dates say when it arose in 1979; an issue that history's own events created (the 18-cent excise of the
// December budget) is only live if that event has really happened in this game.
const NEEDS = {
  // the excise exists only if the budget of history was brought down: by that government, by that Minister of Finance
  gas_tax: (state) => state.flags?.budget_tabled === true && !!state.anchors?.['S-1979-12-11-budget']?.fired && !state.anchors['S-1979-12-11-budget'].adapted,
};
/** Is this issue live now? */
export function issueLive(state, i, date = state.date) {
  if (!i) return false;
  if ((i.live && i.live > date) || (i.until && i.until < date)) return false;
  const need = NEEDS[i.id];
  return need ? !!need(state) : true;
}
/** The live issues of the game, in the data's order. */
export const liveIssues = (state, world, date = state.date) => (world.issues || []).filter((i) => issueLive(state, i, date));
