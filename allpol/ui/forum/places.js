// Which picture slot stands for which place (style bible 10, batch 6): the room each position works in, the region
// a player comes from, and the band over each category of the Hill index. Plain lookups, no DOM; the slot ids are
// manifest ids (assets/plates/manifest.json), so tools/art/import.mjs check can find them here.
import { ridingPlateId, ridingCut } from '../../engine/artslots.js';
import { PARTY_TINT } from './boardhead.js';

/** Position → the room it works in (My Office header, builder cards, the 'Where you work' band). */
export const ROOM_PLATES = {
  mp: 'room-mp-office', candidate: 'room-campaign-office', senator: 'room-senate-office',
  staffer: 'room-backroom', strategist: 'room-backroom', organiser: 'room-organiser', media: 'place-hot-room',
  mla: 'room-legislature', mayor: 'room-council-chamber', lobbyist: 'room-lobby-lunch', union: 'room-union-hall', business: 'room-boardroom',
};
export const roomPlateId = (position) => ROOM_PLATES[position] || ROOM_PLATES.mp;

/** Province (two letters) → its region's plate. */
export const PROV_PLATES = {
  NL: 'region-atlantic', NF: 'region-atlantic', PE: 'region-atlantic', NS: 'region-atlantic', NB: 'region-atlantic', QC: 'region-quebec', PQ: 'region-quebec',
  ON: 'region-ontario-town', MB: 'region-prairie', SK: 'region-prairie', AB: 'region-alberta', BC: 'region-bc', YT: 'region-north', NT: 'region-north', NU: 'region-north',
};
/** The region plate for a riding (Toronto's big-city ridings take region-toronto), else for a province. */
export function regionPlateId({ riding = null, prov = null } = {}) {
  if (riding) return ridingPlateId(riding);
  return PROV_PLATES[String(prov || '').toUpperCase()] || 'region-prairie';
}

/** Category id → its band's slot (party and country depend on the player; gmdesk has none). */
const CAT_BANDS = {
  hill: 'place-centre-block', parliament: 'place-commons', party: 'place-caucus-door', independents: 'place-centre-block', government: 'place-langevin',
  institutions: 'place-wellington', media: 'place-hot-room', world: 'inst-uplands', backrooms: 'place-backroom-booth', ottawa: 'place-sparks-street',
};
/**
 * catBand(catId, {position, riding, prov, party}) → {id, duo} | null: the plate over a category of the index.
 * duo is the party tint when the slot is shown as a duotone (the caucus door); cut, for the country band of a player
 * with a riding, the drawing of the riding's own kind of place.
 */
export function catBand(cat, o = {}) {
  if (cat === 'gmdesk') return null;
  if (cat === 'yours') return { id: roomPlateId(o.position), duo: null };
  if (cat === 'country') return { id: regionPlateId(o), duo: null, ...(o.riding ? { cut: ridingCut(o.riding) } : {}) };
  const id = CAT_BANDS[cat];
  if (!id) return null;
  return { id, duo: cat === 'party' ? PARTY_TINT[o.party] || null : null };
}
