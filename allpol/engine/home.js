// Where the player lives and works (owner feedback 7 Dec: a player who is not in Parliament may put off choosing a
// riding). A player with no riding has player.ridingId = null and a home {prov, town}: the builder's hometown, or the
// present office (an MLA's legislature, a mayor's city), or a senator's division. Nothing reads the federal riding
// of a player who has none: every reader asks hasRiding(p) or homeBase(state, world).
import { PROV_REGION, PROV_NAME, LEGISLATURE, CAPITAL } from './rules/offices.js';

/** Does the player (or a state's player) have a federal riding? False while the choice is put off. */
export function hasRiding(x) {
  const p = x && 'player' in x && x.player && typeof x.player === 'object' ? x.player : x;
  return !!p && !p.ridingDeferred && !!p.ridingId;
}
/** The player's riding object, or null. */
export const ridingOfPlayer = (state, world) => (hasRiding(state?.player) ? world?.ridingById?.[state.player.ridingId] || null : null);

const townOfRiding = (r) => String(r?.name || '').split(/[—–]/)[0].trim();

/**
 * Home as creation records it, for a player with no riding: the present office's place (a mayor's city, an MLA's
 * seat in its province), else the builder's hometown and province, else a senator's division, else the capital.
 * @returns {{prov: string, town: string}}
 */
export function homeFromChoices(world, c, present = null) {
  const l = c?.life || {};
  if (present?.prov) {
    if (['mayor', 'reeve'].includes(present.kind)) return { prov: present.prov, town: present.place || l.hometown || CAPITAL[present.prov] };
    return { prov: present.prov, town: l.homeProv === present.prov && l.hometown ? l.hometown : (c.hometown && l.homeProv === present.prov ? c.hometown : present.place || CAPITAL[present.prov]) };
  }
  const prov = l.homeProv || (c.position === 'senator' ? c.division : null) || null;
  const town = String(l.hometown || c.hometown || '').trim();
  if (prov) return { prov, town: town || CAPITAL[prov] || 'Ottawa' };
  if (c.position === 'senator' && c.division) return { prov: c.division, town: CAPITAL[c.division] };
  return { prov: 'ON', town: town || 'Ottawa' };
}

/**
 * The player's base. With a riding: the riding itself (its town, province, region, travel band). Without one:
 * travel is from Ottawa (band 0, nobody to fly home to) and the region is home.prov's.
 * An MLA's legislature and a mayor's city come from player.present, else from home, never from a federal riding.
 * @returns {{riding: object|null, prov: string, town: string, region: string, lang: 'en'|'fr', travelBand: number,
 *   travelFrom: string, provName: string, legislature: string|null, city: string|null}}
 */
export function homeBase(state, world) {
  const p = state?.player || {};
  const r = ridingOfPlayer(state, world);
  const present = p.present || null;
  const legislature = present && !['mayor', 'reeve'].includes(present.kind) ? LEGISLATURE[present.prov] || null : null;
  const city = present && ['mayor', 'reeve'].includes(present.kind) ? present.place || null : null;
  if (r) {
    return { riding: r, prov: r.prov, town: city || townOfRiding(r), region: r.region, lang: r.language === 'francophone' ? 'fr' : 'en', travelBand: r.travelBand || 0, travelFrom: townOfRiding(r), provName: PROV_NAME[r.prov], legislature, city };
  }
  const home = p.home || { prov: p.division || 'ON', town: p.hometown || 'Ottawa' };
  const prov = home.prov || 'ON';
  const lang = p.native === 'fr' ? 'fr' : 'en';
  return { riding: null, prov, town: home.town || CAPITAL[prov] || 'Ottawa', region: PROV_REGION[prov] || 'Ontario', lang, travelBand: 0, travelFrom: 'Ottawa', provName: PROV_NAME[prov], legislature, city };
}
/** The player's town (riding town or home town). */
export const homeTown = (state, world) => homeBase(state, world).town;
/** The player's province (riding's or home's). */
export const homeProv = (state, world) => homeBase(state, world).prov;
