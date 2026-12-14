// The people around Parliament who are not members of the House (owner feedback 7 Dec: lobbyists, reporters and
// everyone else deal with every position): senators, ministers' executive assistants, the parties' organisers,
// provincial members and mayors. Each is a named, fictional person made once and kept (npc.generateNpc), so they can
// be lobbied, called, interviewed and remembered like anyone else. Made on demand, a few dozen at most.
import { generateNpc, card, isActive, bornNow } from './npc.js';
import { partyIds } from './parties.js';
import { ministersNow } from './ministry.js';

const store = (state) => (state.notables ||= { senators: [], organisers: {}, staff: {}, mlas: {}, mayors: {} });
const alive = (state, world, id) => !!id && !!card(state, world, id) && isActive(state, world, id);
const PROV_REGION = { NL: 'Atlantic', PE: 'Atlantic', NS: 'Atlantic', NB: 'Atlantic', QC: 'Quebec', ON: 'Ontario', MB: 'Prairies', SK: 'Prairies', AB: 'Prairies', BC: 'BC', YT: 'North', NT: 'North' };
const PROV_NAME = { ON: 'Ontario', QC: 'Quebec', NS: 'Nova Scotia', NB: 'New Brunswick', PE: 'Prince Edward Island', NL: 'Newfoundland', MB: 'Manitoba', SK: 'Saskatchewan', AB: 'Alberta', BC: 'British Columbia' };
const SENATE = [['LIB', 'Quebec', 'fr'], ['LIB', 'Ontario', 'en'], ['LIB', 'Atlantic', 'en'], ['PC', 'Prairies', 'en'], ['PC', 'Ontario', 'en'], ['LIB', 'BC', 'en']];
export const TOWNS = [['Moncton', 'NB'], ['Sudbury', 'ON'], ['Brandon', 'MB'], ['Kamloops', 'BC'], ['Sherbrooke', 'QC'], ['Red Deer', 'AB'], ['Kitchener', 'ON'], ['Thunder Bay', 'ON'], ['Chicoutimi', 'QC'], ['Lethbridge', 'AB'], ['Sydney', 'NS'], ['Saskatoon', 'SK']];
const make = (state, world, o) => generateNpc(state, world, { tier: 'B', ...o });

/** Six senators who sit on the committees that see the bills: made once. */
export function senators(state, world) {
  const N = store(state);
  if (!N.senators.length) N.senators = SENATE.map(([party, region, lang]) => make(state, world, { role: 'senator', kind: 'senator', region, lang, party: state.parties?.[party] ? party : null, born: bornNow(state, 45 + (state.nextGenId % 16)), extra: { roleLabel: `Senator (${region})`, notable: 'senator' } }));
  return N.senators.filter((id) => alive(state, world, id));
}
/** The party's national organiser (its national director): made once per party. */
export function organiserOf(state, world, party) {
  const N = store(state);
  if (!alive(state, world, N.organisers[party])) N.organisers[party] = make(state, world, { role: 'party_organiser', kind: 'organiser', region: 'Ontario', party, extra: { roleLabel: `National director, ${party}`, notable: 'organiser' } });
  return N.organisers[party];
}
/** A minister's executive assistant: made once per minister, and follows the office, not the portfolio. */
export function staffOf(state, world, ministerId) {
  const N = store(state);
  const m = ministersNow(state, world).find((x) => x.npcId === ministerId);
  if (!m) return null;
  if (!alive(state, world, N.staff[ministerId])) N.staff[ministerId] = make(state, world, { role: 'executive_assistant', kind: 'staff', region: 'Ontario', party: null, born: bornNow(state, 28 + (state.nextGenId % 14)), extra: { roleLabel: `Executive assistant to ${m.name}`.slice(0, 60), notable: 'staff', principal: ministerId } });
  else { const g = state.generated[N.staff[ministerId]]; if (g) g.roleLabel = `Executive assistant to ${m.name}`.slice(0, 60); }
  return N.staff[ministerId];
}
/** A member of a provincial legislature: one per province, made when first needed. */
export function mlaOf(state, world, prov) {
  const N = store(state);
  if (!PROV_NAME[prov]) return null;
  if (!alive(state, world, N.mlas[prov])) N.mlas[prov] = make(state, world, { role: 'provincial_member', kind: 'mla', region: PROV_REGION[prov], lang: prov === 'QC' ? 'fr' : 'en', party: null, extra: { roleLabel: `Provincial member, ${PROV_NAME[prov]}`, notable: 'mla', prov } });
  return N.mlas[prov];
}
/** The mayor of a mid-sized town: made when first needed. */
export function mayorOf(state, world, town) {
  const N = store(state);
  const t = TOWNS.find((x) => x[0] === town);
  if (!t) return null;
  if (!alive(state, world, N.mayors[town])) N.mayors[town] = make(state, world, { role: 'mayor', kind: 'mayor', region: PROV_REGION[t[1]], lang: t[1] === 'QC' ? 'fr' : 'en', party: null, extra: { roleLabel: `Mayor of ${town}`, notable: 'mayor', prov: t[1], town } });
  return N.mayors[town];
}
/** The organisers of every party in the House. */
export const organisers = (state, world) => partyIds(state, { includeOther: false }).map((k) => organiserOf(state, world, k));
/** Everyone made so far: [{id, name, role, kind}] (for interviews and the people pages). */
export function knownNotables(state, world) {
  return Object.values(state.generated || {}).filter((g) => g.notable && alive(state, world, g.id)).map((g) => ({ id: g.id, name: g.name, party: g.party || null, kind: g.notable, role: g.roleLabel }));
}
