// Who holds what, as the game stands (owner feedback 7 Dec: not a simulation of history). The data lists the ministry
// sworn on 4 June 1979 and the House officers and leaders of that day. Those lists are only true while the same party
// governs and the same people still sit; after a change of government, a defeat, a retirement or a leadership race
// the game's own state decides. Everything here is read-only and derived from the state.
import { partyOf, partyIds } from './parties.js';
import { card, isActive } from './npc.js';

const CORE = [
  'Minister of Finance', 'Secretary of State for External Affairs', 'Minister of Energy, Mines, and Resources', 'Minister of Justice and Attorney General',
  'Minister of Employment and Immigration', 'Minister of Agriculture', 'Minister of Transport', 'Minister of National Health and Welfare', 'Minister of National Defence',
  'Minister of Fisheries and Oceans', 'Minister of Labour', 'Minister of the Environment', 'President of the Treasury Board', 'Minister of Indian Affairs and Northern Development',
  'Minister of Communications', 'Minister of Industry, Trade and Commerce', 'Leader of the Government in the House of Commons', 'Minister of Consumer and Corporate Affairs',
  'Minister of State (Federal-Provincial Relations)', 'Minister of Regional Economic Expansion', 'Minister of Veterans Affairs', 'Minister of Supply and Services',
];
const cache = new WeakMap();
const sits = (state, id) => !!id && Object.values(state.ridings || {}).some((r) => r.mp === id);
const profileOf = (state, world, id) => card(state, world, id)?.stats?.profile ?? 0;

/** The governing party now. */
export const govParty = (state) => state.government?.party || 'PC';
/** A party's leader now (the state's, never the 1979 list). */
export const leaderNow = (state, party) => state.parties?.[party]?.leaderId || null;
/** The Prime Minister now. */
export const pmNow = (state) => state.government?.pm || leaderNow(state, govParty(state));

/**
 * The ministry as it stands: [{npcId, name, title, portfolios, house, original}]. While the party that formed the 1979
 * ministry governs, its ministers keep their portfolios for as long as they are active and in the party; a portfolio
 * whose minister is gone, and every portfolio after a change of government, goes to the best-known members of the
 * governing caucus (stable for a given House).
 */
export function ministersNow(state, world) {
  const gov = govParty(state);
  const key = `${gov}|${state.government?.since || ''}|${state.week}|${state.phase}|${pmNow(state)}`;
  const hit = cache.get(state);
  if (hit && hit.key === key) return hit.list;
  const pm = pmNow(state);
  const list = [];
  const taken = new Set([pm]);
  const original = gov === 'PC' && !state.government?.reshuffled;
  const vacant = [];
  if (original) {
    for (const m of world.ministry || []) {
      if (/^Prime Minister$/i.test(m.title || '')) continue;
      const ok = m.npcId && m.npcId !== pm && isActive(state, world, m.npcId) && partyOf(state, world, m.npcId) === gov && (m.house === 'Senate' || sits(state, m.npcId));
      if (ok && !taken.has(m.npcId)) { taken.add(m.npcId); list.push({ npcId: m.npcId, name: card(state, world, m.npcId)?.name || m.name, title: m.title, portfolios: m.portfolios || [m.title], house: m.house || 'Commons', original: true }); }
      else if (!ok) vacant.push(m.title);
    }
  }
  const titles = original ? vacant : CORE;
  if (titles.length) {
    const bench = Object.values(state.ridings || {}).map((r) => r.mp).filter((id) => id && id !== state.player?.id && !taken.has(id) && isActive(state, world, id) && partyOf(state, world, id) === gov)
      .sort((a, b) => profileOf(state, world, b) - profileOf(state, world, a) || (a < b ? -1 : 1));
    titles.forEach((title, i) => { const id = bench[i]; if (!id) return; taken.add(id); list.push({ npcId: id, name: card(state, world, id)?.name || id, title, portfolios: [title], house: 'Commons', original: false }); });
  }
  if (pm) list.unshift({ npcId: pm, name: pm === state.player?.id ? state.player.name : card(state, world, pm)?.name || 'The Prime Minister', title: 'Prime Minister', portfolios: ['Prime Minister'], house: 'Commons', original: gov === 'PC' && pm === world.partyLeaders?.PC });
  cache.set(state, { key, list });
  return list;
}
/** The minister's entry for a person, or null. */
export const ministerEntry = (state, world, id) => ministersNow(state, world).find((m) => m.npcId === id) || null;
export const isMinister = (state, world, id) => !!ministerEntry(state, world, id);
/** The minister who holds a file now (a word from the portfolio: "Finance", "Energy"), or null. */
export function ministerFor(state, world, word) {
  const re = new RegExp(String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  return ministersNow(state, world).find((m) => m.title !== 'Prime Minister' && (m.portfolios || [m.title]).some((p) => re.test(p))) || null;
}

/** Is this person still what the 1979 data says they were: a leader, a House officer, a minister? */
export function stillHolds(state, world, id, role) {
  if (!id || !isActive(state, world, id)) return false;
  if (role === 'pm') return pmNow(state) === id;
  if (role === 'leader') return partyIds(state).some((k) => leaderNow(state, k) === id);
  if (role === 'minister') return isMinister(state, world, id);
  if (role === 'mp') return sits(state, id);
  if (role === 'speaker') return world.houseOfficers?.speaker === id && sits(state, id) && !state.house?.speakerChanged;
  return true;
}
/** The roles a real person holds now, in order of rank: used to check that scripted history still fits. */
export function rolesNow(state, world, id) {
  const out = [];
  if (!id || !isActive(state, world, id)) return out;
  if (pmNow(state) === id) out.push('pm');
  if (partyIds(state).some((k) => leaderNow(state, k) === id)) out.push('leader');
  if (isMinister(state, world, id)) out.push('minister');
  if (sits(state, id)) out.push('mp');
  return out;
}
