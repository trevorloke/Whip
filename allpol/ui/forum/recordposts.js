// The player's record on the boards: the hometown paper's profile in the welcome thread, a word in the thread of a
// province or a city the player once led or sat for, and the player's own name on City Hall when they are its
// mayor. Presentation only: built from the save's record (engine/record.js), never moving a number.
import { st, W, extra, who } from '../core.js';
import { titleOf, spanLong } from '../../engine/record.js';
import { OFFICES } from '../../engine/rules/offices.js';

const rec = () => (st()?.player?.record || []).filter((e) => OFFICES[e.kind]);
/** Provinces where the player has held provincial office (their thread is kept on the board). */
export const recordProvinces = () => new Set(rec().filter((e) => OFFICES[e.kind].group === 'prov').map((e) => e.prov));
/** The player's tie to a city: {present, entry} when they are or were its mayor, reeve or on its council. */
export function recordCity(name) {
  const e = rec().filter((x) => OFFICES[x.kind].group === 'local' && x.place === name).sort((a, b) => OFFICES[b.kind].weight - OFFICES[a.kind].weight)[0];
  return e ? { present: e.to == null && ['mayor', 'reeve'].includes(e.kind), entry: e } : null;
}
/** The hometown paper's profile of the newcomer, for the welcome thread: [masthead Who, body lines] or null. */
export function hometownClipping() {
  const p = st()?.player;
  if (!p?.paper?.headline || !p.life || p.life.fromSheet) return null;
  return { who: extra('fic_paper_back_home', p.paper.masthead, 'The paper back home', {}), body: [p.paper.headline, ...p.paper.paras] };
}
/** What a Premier says, in the province's thread, of someone who sat in that legislature. */
export function provinceLine(pv) {
  const p = st().player;
  const e = rec().filter((x) => OFFICES[x.kind].group === 'prov' && x.prov === pv.code).sort((a, b) => OFFICES[b.kind].weight - OFFICES[a.kind].weight)[0];
  if (!e) return null;
  const was = titleOf(e), yrs = spanLong(e);
  const same = pv.premier?.party && (e.banner === pv.premier.party || (e.banner === 'CCF' && pv.premier.party === 'NDP'));
  if (e.to == null) return `${p.name} sits in this legislature still, as ${was}, and has been seen in Ottawa a good deal lately. ${same ? 'We have discussed it. The province\'s interests come first, wherever they are argued.' : 'The government wishes the member well in whichever House the member finally chooses.'}`;
  return same ? `${p.name} was ${was} ${yrs}, on this side of the House, and knows this province's case as well as anyone in Ottawa. I expect to hear it made there.`
    : `${p.name} was ${was} ${yrs}. We were not on the same side then and are not now, but ${W().provincesData ? pv.name : 'the province'} has one more person in Ottawa who knows where it is on the map, and I will take that.`;
}
/** What the sitting mayor says of a predecessor now in Ottawa. */
export function cityLine(ct, tie) {
  const p = st().player, e = tie.entry;
  return `${p.name} was ${titleOf(e)} ${spanLong(e)} and knows exactly what ${ct.name} is asking for, because some of it was asked for then. I expect our old ${OFFICES[e.kind].was} to say so in Ottawa, loudly.`;
}
export { who };
