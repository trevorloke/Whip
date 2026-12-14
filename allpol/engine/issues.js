// Which issues are live, by the game and not only by the calendar (owner feedback 7 Dec: not a simulation of history).
// An issue's dates say when it arose in 1979; an issue that history's own events created (the 18-cent excise of the
// December budget) is only live if that event has really happened in this game.
import { genIssues } from './issuegen.js';
const NEEDS = {
  // the excise exists only if the budget of history was brought down: by that government, by that Minister of Finance
  gas_tax: (state) => state.flags?.budget_tabled === true && !!state.anchors?.['S-1979-12-11-budget']?.fired && !state.anchors['S-1979-12-11-budget'].adapted,
};
/** Is this issue live now? */
export function issueLive(state, i, date = state.date) {
  if (!i) return false;
  if ((i.live && i.live > date) || (i.until && i.until < date)) return false;
  const need = NEEDS[i.id];
  if (need && !need(state)) return false;
  // what the data says the file depends on: who governs, whether Quebec has voted
  for (const n of String(i.needs || '').split(',').map((x) => x.trim()).filter(Boolean)) {
    if (n.startsWith('gov:') && (state.government?.party || 'PC') !== n.slice(4)) return false;
    if (n === 'referendum_pending' && (state.flags?.referendum_no != null || date >= '1980-06-01')) return false;
    if (n === 'referendum_done' && state.flags?.referendum_no == null) return false;
  }
  return true;
}
/** The live issues of the game: the data's files in order, then the files this game has generated (issuegen.js). */
export const liveIssues = (state, world, date = state.date) => [...(world.issues || []), ...genIssues(state, world)].filter((i) => issueLive(state, i, date));
/** An issue's record by id: the world's own files, or a file this game has generated (issuegen.js registers those). */
export function issueRec(world, id) {
  if (!id) return null;
  return world?.issueById?.[id] || (world?.issues || []).find((i) => i.id === id) || null;
}
